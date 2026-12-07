// Brisa: um jeito calmo de assistir YouTube no Mac. Janela nativa (no macOS 26, barra em Liquid Glass)
// com o youtube.com por baixo, restilizado pelo web/estilo.css e com as regras do web/tela.js
// (início = Inscrições, sem Shorts, recomendações ao lado dos comentários). Montar com ./montar.sh.
// Não é afiliado ao YouTube nem ao Google.
import AppKit
import WebKit

let SITE = "https://www.youtube.com"
let ABA_INICIAL = "/feed/subscriptions"
let INICIO = URL(string: SITE + ABA_INICIAL)!
// a aba Música é outro site (o YouTube Music): o "caminho" dela já é o endereço completo
let ABA_MUSICA = "https://music.youtube.com/"
func enderecoDaAba(_ caminho: String) -> URL {
  URL(string: caminho.hasPrefix("https://") ? caminho : SITE + caminho)!
}
// Agente de Safari: o Google recusa login em navegador que ele não reconhece
let AGENTE = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15"

struct Secao { let nome: String; let simbolo: String; let caminho: String }
let SECOES: [Secao] = [
  Secao(nome: "Inscrições", simbolo: "play.square.stack", caminho: "/feed/subscriptions"),
  Secao(nome: "Assistir mais tarde", simbolo: "clock", caminho: "/playlist?list=WL"),
  Secao(nome: "Indicações", simbolo: "sparkles", caminho: "/"),
  Secao(nome: "Histórico", simbolo: "clock.arrow.circlepath", caminho: "/feed/history"),
  Secao(nome: "Playlists", simbolo: "list.bullet.rectangle", caminho: "/feed/playlists"),
  Secao(nome: "Canais", simbolo: "person.2", caminho: "/feed/channels"),
  Secao(nome: "Música", simbolo: "music.note", caminho: ABA_MUSICA),
]

// hosts que abrem dentro do app; o resto vai pro navegador padrão
func hostDeDentro(_ host: String?) -> Bool {
  guard let h = host?.lowercased() else { return false }
  let dentro = ["youtube.com", "google.com", "google.com.br", "gstatic.com", "googleusercontent.com",
                "youtube-nocookie.com", "ytimg.com", "googlevideo.com", "gg.google.com"]
  return dentro.contains { h == $0 || h.hasSuffix("." + $0) }
}

// Endereço que veio de link de página (descrição, comentário, janela nova) só sai do app se for da web
// ou de e-mail. Sem esse filtro, um link como youtube.com/redirect?q=file:///...app abria qualquer app
// ou arquivo do Mac sem perguntar. Falha apontada pelo vinicius1209 (PR #1), corrigida na 1.0.1.
func abrirForaDoApp(_ u: URL) {
  guard let esquema = u.scheme?.lowercased(), ["http", "https", "mailto"].contains(esquema) else { return }
  NSWorkspace.shared.open(u)
}

func recurso(_ nome: String, _ ext: String) -> String {
  guard let u = Bundle.main.url(forResource: nome, withExtension: ext),
        let s = try? String(contentsOf: u, encoding: .utf8) else { return "" }
  return s
}

func textoDaPaginaJSON() -> String {
  let d = try! JSONSerialization.data(withJSONObject: textosDaPagina(), options: [.sortedKeys])
  return String(data: d, encoding: .utf8)!
}

func textoJS(_ s: String) -> String {
  let d = try! JSONSerialization.data(withJSONObject: [s], options: [])
  let a = String(data: d, encoding: .utf8)!
  return String(a.dropFirst().dropLast())
}

// faixa invisível no topo pra arrastar a janela quando a barra some (modo cinema);
// clique duplo nela faz o zoom, como na barra de título normal
final class Alca: NSView {
  var aoMexer: (() -> Void)?
  override var mouseDownCanMoveWindow: Bool { true }
  override func mouseDown(with e: NSEvent) {
    if e.clickCount == 2 { window?.performZoom(nil) } else { window?.performDrag(with: e) }
  }
  override func updateTrackingAreas() {
    trackingAreas.forEach(removeTrackingArea)
    addTrackingArea(NSTrackingArea(rect: bounds, options: [.mouseMoved, .mouseEnteredAndExited, .activeAlways, .inVisibleRect], owner: self))
  }
  override func mouseMoved(with e: NSEvent) { aoMexer?() }
  override func mouseEntered(with e: NSEvent) { aoMexer?() }
}

final class Ponte: NSObject, WKScriptMessageHandler {
  weak var dono: Janela?
  func userContentController(_ uc: WKUserContentController, didReceive m: WKScriptMessage) { dono?.recebeu(m.body, de: m.webView, doFramePrincipal: m.frameInfo.isMainFrame) }
}

extension NSToolbarItem.Identifier {
  static let navegar = NSToolbarItem.Identifier("navegar")
  static let secoes = NSToolbarItem.Identifier("secoes")
  static let busca = NSToolbarItem.Identifier("busca")
  static let conta = NSToolbarItem.Identifier("conta")
  static let tema = NSToolbarItem.Identifier("tema")
  static let pip = NSToolbarItem.Identifier("pip")
  static let cinema = NSToolbarItem.Identifier("cinema")
}

final class Janela: NSWindowController, NSMenuDelegate, NSToolbarDelegate, WKNavigationDelegate, WKUIDelegate, NSWindowDelegate, NSSearchFieldDelegate {
  // uma página do YouTube por aba: trocar de aba só troca qual página está à vista.
  // web é sempre a página da aba à vista.
  var web: WKWebView
  var paginas: [String: WKWebView] = [:]
  var abaAtual = ABA_INICIAL
  let conteudo = WKUserContentController()
  let fundo = NSView()
  // observadores de cada página, liberados junto com ela (antes só cresciam)
  var olhos: [ObjectIdentifier: [NSKeyValueObservation]] = [:]
  // páginas de trás que o macOS fechou pra liberar memória: recarregam só quando voltarem à vista
  var caidas = Set<ObjectIdentifier>()
  var filaPre: [String] = []
  weak var carregandoPre: WKWebView?
  var comecouPre = false
  var relogioAtualizar: Timer?
  var relogioResize: Timer? // debounce do resize (50ms coalesce)
  let navegar = NSSegmentedControl()
  let secoes = NSSegmentedControl()
  var busca: NSSearchToolbarItem?
  var botaoTema: NSToolbarItem?
  var botaoPIP: NSToolbarItem?
  var botaoCinema: NSToolbarItem?
  var botaoConta: NSMenuToolbarItem?
  let menuConta = NSMenu()
  var fotoContaURL = ""
  var cinema = false
  let ponte = Ponte()
  let alca = Alca()

  static func porScript(_ uc: WKUserContentController, claro: Bool) {
    uc.removeAllUserScripts()
    let semRec = UserDefaults.standard.bool(forKey: "semRecomendacoes")
    // 1) Ad blocker — injetado primeiro para limpar a página antes do YouTube desenhar
    let adblock = recurso("adblock", "js")
    if !adblock.isEmpty {
      uc.addUserScript(WKUserScript(source: adblock, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    }
    // Diagnóstico opcional (defaults write app.brisa.mac diagnostico -bool true):
    // registra o layout da página a cada segundo em /tmp/brisa-diag.jsonl. Serve pra
    // achar bugs de posicionamento sem precisar de acesso à tela.
    if UserDefaults.standard.bool(forKey: "diagnostico") {
      let diag = """
      (function(){
        function medir(){ try {
          var c = document.querySelector('#full-bleed-container'), r = c && c.getBoundingClientRect();
          var f = document.querySelector('ytd-watch-flexy');
          var pl = document.getElementById('movie_player'), vd = pl && pl.querySelector('video');
          var am = document.querySelector('.ytp-ad-module');
          var vr = vd && vd.getBoundingClientRect(), pr = pl && pl.getBoundingClientRect();
          var caixa = function(q){ return q ? {x:Math.round(q.x), y:Math.round(q.y), w:Math.round(q.width), h:Math.round(q.height)} : null; };
          window.webkit.messageHandlers.tela.postMessage({acao:'diag',
            topo:getComputedStyle(document.documentElement).getPropertyValue('--tela-topo').trim(),
            attrs:document.documentElement.getAttributeNames().filter(function(a){return a.indexOf('tela')===0}).join(','),
            scrollY:Math.round(scrollY), vh:innerHeight, dpr:devicePixelRatio,
            y:r?Math.round(r.y):null, h:r?Math.round(r.height):null, w:r?Math.round(r.width):null,
            flexy:f?f.className:'', full:!!document.querySelector('ytd-watch-flexy[fullscreen]'),
            ad:pl?pl.classList.contains('ad-showing'):null,
            adMod:!!(am && (am.offsetWidth || am.offsetHeight)),
            ct:vd?Math.round(vd.currentTime*10)/10:null,
            dur:vd&&isFinite(vd.duration)?Math.round(vd.duration*10)/10:null,
            video:caixa(vr), player:caixa(pr), innerH:innerHeight,
            url:location.pathname});
        }catch(e){} }
        setInterval(medir, 1000); setTimeout(medir, 300);
      })();
      """
      uc.addUserScript(WKUserScript(source: diag, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    }
    // 2) Forçar tema + regras da tela (no YouTube Music o estilo do Brisa não entra)
    let fonte = "if (/(^|\\.)youtube\\.com$/.test(location.hostname) && location.hostname !== 'music.youtube.com') {\nconst TELA_CLARO = \(claro);\nconst TELA_SEM_REC = \(semRec);\nconst TELA_TEXTOS = \(textoDaPaginaJSON());\nconst TELA_CSS = \(textoJS(recurso("estilo", "css")));\n\(recurso("tela", "js"))\n}"
    uc.addUserScript(WKUserScript(source: fonte, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    // no YouTube Music o estilo do Brisa não entra (quebraria a página dele): só some a barra de rolagem,
    // como no resto do app. A rolagem continua pelo trackpad e pelo mouse.
    let musica = """
      if (location.hostname === 'music.youtube.com') {
        const s = document.createElement('style');
        s.textContent = 'html, body, * { scrollbar-width: none !important; } ::-webkit-scrollbar { display: none !important; width: 0 !important; height: 0 !important; }';
        (document.head || document.documentElement).appendChild(s);
      }
      """
    uc.addUserScript(WKUserScript(source: musica, injectionTime: .atDocumentStart, forMainFrameOnly: true))
  }

  var claro: Bool { UserDefaults.standard.bool(forKey: "temaClaro") }

  // todas as páginas dividem o mesmo script (estilo + tela.js) e os mesmos dados (login, cookies)
  static func novaPagina(_ uc: WKUserContentController) -> WKWebView {
    let cfg = WKWebViewConfiguration()
    cfg.userContentController = uc
    // dados separados por sessão: persistem cookies e cache entre aberturas
    cfg.websiteDataStore = WKWebsiteDataStore.default()
    cfg.preferences.isElementFullscreenEnabled = true
    // PiP vem desligado no WKWebView do macOS. A preferência é interna (SPI): só liga se o
    // método existir nesta versão do sistema, pra nunca cair no NSUnknownKeyException de antes.
    for (sel, chave) in [("_setAllowsPictureInPictureMediaPlayback:", "allowsPictureInPictureMediaPlayback"),
                         ("_setPictureInPictureAPIEnabled:", "pictureInPictureAPIEnabled")]
    where cfg.preferences.responds(to: Selector(sel)) {
      cfg.preferences.setValue(true, forKey: chave)
    }
    cfg.mediaTypesRequiringUserActionForPlayback = []
    cfg.allowsAirPlayForMediaPlayback = true
    let v = WKWebView(frame: .zero, configuration: cfg)
    v.customUserAgent = AGENTE
    v.allowsBackForwardNavigationGestures = true
    v.allowsMagnification = true
    if #available(macOS 13.3, *) { v.isInspectable = true }
    // zoom da interface (⌘+ ⌘− ⌘0), salvo entre aberturas
    let zoomSalvo = UserDefaults.standard.double(forKey: "zoom")
    v.pageZoom = zoomSalvo > 0 ? zoomSalvo : 1
    v.setValue(false, forKey: "drawsBackground")
    return v
  }

  init() {
    Janela.porScript(conteudo, claro: UserDefaults.standard.bool(forKey: "temaClaro"))
    conteudo.add(ponte, name: "tela")
    web = Janela.novaPagina(conteudo)

    let w = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1440, height: 900),
                     styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
                     backing: .buffered, defer: false)
    w.title = "Brisa"
    w.titleVisibility = .hidden
    w.titlebarAppearsTransparent = true
    w.titlebarSeparatorStyle = .none
    w.toolbarStyle = .unified

    w.minSize = NSSize(width: 820, height: 560)
    // a página ocupa tudo; a alça fica por cima, no topo: o vazio da barra de vidro deixa o clique
    // passar pra página, então sem ela não dá pra arrastar a janela (nem com a barra, nem no modo cinema)
    w.tabbingMode = .disallowed
    super.init(window: w)
    fundo.addSubview(alca)
    w.contentView = fundo
    w.delegate = self
    if !w.setFrameUsingName("JanelaBrisa") { w.center() }
    w.setFrameAutosaveName("JanelaBrisa")

    let barra = NSToolbar(identifier: "barra")
    barra.delegate = self
    barra.displayMode = .iconOnly
    barra.allowsUserCustomization = false
    // sem centralizar na janela: os dois espaços flexíveis põem o Menu no meio do vão entre os vizinhos
    w.toolbar = barra

    ponte.dono = self
    // mouse no topo só importa no modo cinema (mostra os controles), e no máximo a cada 0,15 s
    var ultimoMexer = Date.distantPast
    alca.aoMexer = { [weak self] in
      guard let self = self, self.cinema, Date().timeIntervalSince(ultimoMexer) > 0.15 else { return }
      ultimoMexer = Date()
      self.web.evaluateJavaScript("window.telaMostrarControles && window.telaMostrarControles()")
    }
    posicionarAlca()
    prepararPagina(web)
    paginas[ABA_INICIAL] = web
    mostrar(web)
    aplicarTemaNaJanela()
    avisarIdiomaAoYouTube { [weak self] in self?.web.load(URLRequest(url: INICIO)) }
    // a cada 10 min, as abas pré-carregadas que estão paradas na página inicial delas se atualizam por trás
    relogioAtualizar = Timer.scheduledTimer(withTimeInterval: 600, repeats: true) { [weak self] _ in self?.atualizarAbasPorTras() }
    ligarDepuracao()
  }

  // ---------- páginas por aba e pré-carregamento ----------
  func prepararPagina(_ v: WKWebView) {
    v.frame = fundo.bounds
    v.autoresizingMask = [.width, .height]
    if paginaDaMusica(v) { ajustarMolduraDaMusica() }
    v.navigationDelegate = self
    v.uiDelegate = self
    v.underPageBackgroundColor = corDeFundo
    v.appearance = aparenciaDaPagina(v)
    // as de trás ficam transparentes (não escondidas): assim o navegador continua desenhando
    // a página delas, e a troca de aba já mostra tudo pronto
    v.alphaValue = 0
    // página nova entra por baixo de todas: transparente, ela ainda recebe clique e rolagem se ficar na frente
    fundo.addSubview(v, positioned: .below, relativeTo: nil)
    olhos[ObjectIdentifier(v)] = [
      v.observe(\.url, options: [.new]) { [weak self, weak v] _, _ in
        guard let self = self, let v = v, v === self.web else { return }
        self.marcarSecao()
      },
      v.observe(\.canGoBack) { [weak self, weak v] _, _ in if let self = self, v === self.web { self.atualizarSetas() } },
      v.observe(\.canGoForward) { [weak self, weak v] _, _ in if let self = self, v === self.web { self.atualizarSetas() } },
    ]
  }
  // a página do YouTube Music fica abaixo da barra de vidro, em vez de por baixo dela
  var paginaMusica: WKWebView? { paginas[ABA_MUSICA] }
  func paginaDaMusica(_ v: WKWebView) -> Bool { v === paginaMusica }
  func ajustarMolduraDaMusica() {
    guard let v = paginaMusica, let w = window else { return }
    let barra = max(0, w.frame.height - w.contentLayoutRect.height)
    v.frame = NSRect(x: 0, y: 0, width: fundo.bounds.width, height: max(0, fundo.bounds.height - barra))
    v.autoresizingMask = [.width, .height]
  }
  func mostrar(_ v: WKWebView) {
    fundo.addSubview(v, positioned: .below, relativeTo: alca)   // vai pra frente das outras páginas
    for p in paginas.values where p !== v { p.alphaValue = 0 }
    v.alphaValue = 1
  }
  @discardableResult func criarPagina(_ caminho: String) -> WKWebView {
    if let v = paginas[caminho] { return v }
    let v = Janela.novaPagina(conteudo)
    paginas[caminho] = v
    prepararPagina(v)
    if web !== v { fundo.addSubview(web, positioned: .below, relativeTo: alca) }
    v.load(URLRequest(url: enderecoDaAba(caminho)))
    return v
  }
  // Desligado: só carrega ao clicar. Principais: as 4 primeiras abas. Todas: todas as abas visíveis.
  var modoPre: String { UserDefaults.standard.string(forKey: "preCarregar") ?? "desligado" }
  var abasParaPreCarregar: [String] {
    let visiveis = abasVisiveis.map { $0.caminho }
    switch modoPre {
    case "todas": return visiveis
    case "desligado": return [ABA_INICIAL]
    default: return visiveis.filter { Array(SECOES.prefix(4)).map { $0.caminho }.contains($0) }
    }
  }
  func comecarPreCarregamento() {
    filaPre = abasParaPreCarregar.filter { paginas[$0] == nil }
    if carregandoPre == nil { proximaPre() }
  }
  // uma de cada vez: a próxima só começa quando a anterior termina (ou depois de 15 s)
  func proximaPre() {
    while let c = filaPre.first {
      filaPre.removeFirst()
      if paginas[c] == nil {
        let v = criarPagina(c)
        carregandoPre = v
        DispatchQueue.main.asyncAfter(deadline: .now() + 15) { [weak self, weak v] in
          if let self = self, let v = v, self.carregandoPre === v { self.carregandoPre = nil; self.proximaPre() }
        }
        return
      }
    }
    carregandoPre = nil
  }
  @objc func escolherPre(_ m: NSMenuItem) {
    guard let modo = m.representedObject as? String else { return }
    UserDefaults.standard.set(modo, forKey: "preCarregar")
    // libera a memória das abas que saíram da lista (menos a que está à vista)
    let manter = Set(abasParaPreCarregar + [abaAtual, ABA_INICIAL])
    for (c, v) in paginas where !manter.contains(c) { descartarPagina(c, v) }
    comecarPreCarregamento()
  }
  func descartarPagina(_ caminho: String, _ v: WKWebView) {
    v.removeFromSuperview()
    olhos[ObjectIdentifier(v)] = nil
    caidas.remove(ObjectIdentifier(v))
    paginas[caminho] = nil
  }
  func atualizarAbasPorTras() {
    for (c, v) in paginas where v !== web && caminhoDe(v) == c && !v.isLoading && !caidas.contains(ObjectIdentifier(v)) { v.reload() }
  }
  func caminhoDe(_ v: WKWebView) -> String? {
    guard let u = v.url else { return nil }
    return u.path + (u.query.map { "?" + $0 } ?? "")
  }
  func pausarVideos(_ v: WKWebView) {
    v.evaluateJavaScript("(function(){var p=document.getElementById('movie_player');if(p&&p.pauseVideo)p.pauseVideo();document.querySelectorAll('video').forEach(function(x){if(!x.paused)x.pause();});})()")
  }
  required init?(coder: NSCoder) { fatalError() }

  // ---------- barra de ferramentas (o macOS 26 desenha cada grupo em vidro) ----------
  func toolbarDefaultItemIdentifiers(_ t: NSToolbar) -> [NSToolbarItem.Identifier] {
    [.navegar, .flexibleSpace, .secoes, .flexibleSpace, .pip, .cinema, .busca, .tema, .conta]
  }
  func toolbarAllowedItemIdentifiers(_ t: NSToolbar) -> [NSToolbarItem.Identifier] { toolbarDefaultItemIdentifiers(t) }

  func toolbar(_ t: NSToolbar, itemForItemIdentifier id: NSToolbarItem.Identifier, willBeInsertedIntoToolbar: Bool) -> NSToolbarItem? {
    switch id {
    case .navegar:
      navegar.segmentCount = 2
      navegar.trackingMode = .momentary
      navegar.segmentStyle = .separated
      navegar.setImage(NSImage(systemSymbolName: "chevron.left", accessibilityDescription: "Voltar"), forSegment: 0)
      navegar.setImage(NSImage(systemSymbolName: "chevron.right", accessibilityDescription: "Avançar"), forSegment: 1)
      navegar.setToolTip(tr("Voltar"), forSegment: 0)
      navegar.setToolTip(tr("Avançar"), forSegment: 1)
      navegar.target = self
      navegar.action = #selector(clicouNavegar(_:))
      let item = NSToolbarItem(itemIdentifier: id)
      item.view = navegar
      item.label = tr("Navegar")
      atualizarSetas()
      return item
    case .secoes:
      secoes.trackingMode = .selectOne
      secoes.segmentStyle = .automatic
      secoes.target = self
      secoes.action = #selector(clicouSecao(_:))
      montarAbas()
      let item = NSToolbarItem(itemIdentifier: id)
      item.view = secoes
      item.label = tr("Seções")
      return item
    case .busca:
      let item = NSSearchToolbarItem(itemIdentifier: id)
      item.searchField.placeholderString = tr("Buscar no YouTube")
      item.searchField.sendsWholeSearchString = true
      item.searchField.target = self
      item.searchField.action = #selector(buscou(_:))
      item.preferredWidthForSearchField = 260
      busca = item
      return item
    case .pip:
      let item = NSToolbarItem(itemIdentifier: id)
      item.label = "PIP"
      item.toolTip = "Picture-in-Picture: vídeo flutuante (⌘P)"
      // símbolo de PiP do próprio macOS (o mesmo do Safari/QuickTime)
      let img = NSImage(systemSymbolName: "pip.enter", accessibilityDescription: "Picture-in-Picture")
        ?? NSImage(systemSymbolName: "pip", accessibilityDescription: "Picture-in-Picture") ?? NSImage()
      img.isTemplate = true
      item.image = img
      item.target = self
      item.action = #selector(alternarPIP)
      item.isBordered = true
      botaoPIP = item
      item.isEnabled = web.url?.path == "/watch"
      return item
    case .cinema:
      let item = NSToolbarItem(itemIdentifier: id)
      item.label = tr("Modo cinema")
      item.toolTip = tr("Modo cinema: só o vídeo na janela (⌘⇧C)")
      let imgCinema = NSImage(systemSymbolName: "tv", accessibilityDescription: "Modo cinema") ?? NSImage()
      imgCinema.isTemplate = true
      item.image = imgCinema
      item.target = self
      item.action = #selector(alternarCinema)
      item.isBordered = true
      item.autovalidates = false
      botaoCinema = item
      item.isEnabled = web.url?.path == "/watch"
      return item
    case .tema:
      let item = NSToolbarItem(itemIdentifier: id)
      item.label = tr("Tema")
      item.toolTip = tr("Alternar modo claro e escuro")
      item.target = self
      item.action = #selector(alternarTema)
      item.isBordered = true
      botaoTema = item
      atualizarIconeTema()
      return item
    case .conta:
      let item = NSMenuToolbarItem(itemIdentifier: id)
      item.label = tr("Conta")
      item.showsIndicator = false
      menuConta.delegate = self
      item.menu = menuConta
      botaoConta = item
      // a última foto guardada aparece na hora; a página confirma depois
      if let d = UserDefaults.standard.data(forKey: "fotoConta"), let img = NSImage(data: d) {
        item.image = Janela.redonda(img)
      } else {
        item.image = NSImage(systemSymbolName: "person.crop.circle", accessibilityDescription: "Conta")
      }
      return item
    default:
      return nil
    }
  }

  // ---------- zoom da interface ----------
  @objc func aumentarZoom() { mudarZoom(web.pageZoom + 0.1) }
  @objc func diminuirZoom() { mudarZoom(web.pageZoom - 0.1) }
  @objc func zoomNormal() { mudarZoom(1) }
  func mudarZoom(_ z: CGFloat) {
    let novo = (min(2.0, max(0.5, z)) * 10).rounded() / 10
    for v in paginas.values { v.pageZoom = novo }
    UserDefaults.standard.set(Double(novo), forKey: "zoom")
    avisarAlturaDaBarra()
  }

  // ---------- menus que mudam: conta (com os ajustes do app) e abas ----------
  func menuNeedsUpdate(_ menu: NSMenu) {
    if menu === menuConta { montarMenuConta() }
    else if menu.identifier?.rawValue == "abas" { menu.removeAllItems(); itensDeAbas().forEach(menu.addItem) }
  }
  func montarMenuConta() {
    let m = menuConta
    m.removeAllItems()
    func add(_ t: String, _ a: Selector, _ simbolo: String? = nil) {
      let i = NSMenuItem(title: t, action: a, keyEquivalent: ""); i.target = self
      if let s = simbolo { i.image = NSImage(systemSymbolName: s, accessibilityDescription: nil) }
      m.addItem(i)
    }
    func sub(_ t: String, _ simbolo: String, _ itens: [NSMenuItem]) {
      let raiz = NSMenuItem(title: t, action: nil, keyEquivalent: "")
      raiz.image = NSImage(systemSymbolName: simbolo, accessibilityDescription: nil)
      let sm = NSMenu(title: t); itens.forEach(sm.addItem); raiz.submenu = sm
      m.addItem(raiz)
    }
    // conta do YouTube
    let titulo = NSMenuItem(title: tr("Conta do YouTube"), action: nil, keyEquivalent: ""); titulo.isEnabled = false
    m.addItem(titulo)
    add(tr("Entrar na conta do Google"), #selector(entrar), "person.badge.plus")
    add(tr("Trocar de conta"), #selector(trocarConta), "person.2")
    add(tr("Notificações"), #selector(notificacoes), "bell")
    add(tr("Configurações do YouTube"), #selector(configuracoes), "gearshape")
    add(tr("Sair da conta"), #selector(sairDaConta), "rectangle.portrait.and.arrow.right")
    m.addItem(.separator())
    // ajustes do app
    let ajustes = NSMenuItem(title: tr("Ajustes do app"), action: nil, keyEquivalent: ""); ajustes.isEnabled = false
    m.addItem(ajustes)
    sub(tr("Abas na barra"), "rectangle.split.3x1", itensDeAbas())
    let escuro = NSMenuItem(title: tr("Escuro"), action: #selector(escolherTema(_:)), keyEquivalent: ""); escuro.tag = 0
    let clarinho = NSMenuItem(title: tr("Claro"), action: #selector(escolherTema(_:)), keyEquivalent: ""); clarinho.tag = 1
    for i in [escuro, clarinho] { i.target = self; i.state = (i.tag == 1) == claro ? .on : .off }
    sub(tr("Tema"), "circle.lefthalf.filled", [escuro, clarinho])
    let auto = NSMenuItem(title: tr("Automático (do Mac)"), action: #selector(escolherIdioma(_:)), keyEquivalent: "")
    auto.representedObject = "auto"
    let idiomas = [auto, .separator()] + Idioma.allCases.map { i -> NSMenuItem in
      let item = NSMenuItem(title: i.nome, action: #selector(escolherIdioma(_:)), keyEquivalent: "")
      item.representedObject = i.rawValue
      return item
    }
    for i in idiomas where !i.isSeparatorItem {
      i.target = self
      i.state = (i.representedObject as? String) == escolhaDeIdioma ? .on : .off
    }
    sub(tr("Idioma"), "globe", idiomas)
    let rec = NSMenuItem(title: tr("Recomendações ao lado dos comentários"), action: #selector(alternarRecomendacoes), keyEquivalent: "")
    rec.target = self; rec.state = semRecomendacoes ? .off : .on
    rec.image = NSImage(systemSymbolName: "sidebar.right", accessibilityDescription: nil)
    m.addItem(rec)
    let zoom = NSMenuItem(title: String(format: tr("Tamanho: %d%%"), Int((web.pageZoom * 100).rounded())), action: nil, keyEquivalent: ""); zoom.isEnabled = false
    let mais = NSMenuItem(title: tr("Aumentar"), action: #selector(aumentarZoom), keyEquivalent: "")
    let menos = NSMenuItem(title: tr("Diminuir"), action: #selector(diminuirZoom), keyEquivalent: "")
    let normal = NSMenuItem(title: tr("Tamanho normal"), action: #selector(zoomNormal), keyEquivalent: "")
    for i in [mais, menos, normal] { i.target = self }
    sub(tr("Tamanho da interface"), "textformat.size", [zoom, .separator(), mais, menos, normal])
    let principais = SECOES.prefix(4).map { tr($0.nome) }
    let pre: [(String, String)] = [("desligado", tr("Desligado (carrega ao clicar)")),
                                   ("principais", tr("Principais") + " (" + principais.dropLast().joined(separator: ", ") + " " + tr("e") + " " + principais.last! + ")"),
                                   ("todas", tr("Todas as abas"))]
    let itensPre = pre.map { (modo, nome) -> NSMenuItem in
      let i = NSMenuItem(title: nome, action: #selector(escolherPre(_:)), keyEquivalent: "")
      i.target = self; i.representedObject = modo; i.state = modoPre == modo ? .on : .off
      return i
    }
    let nota = NSMenuItem(title: tr("Cada aba carregada usa uns 400 a 650 MB de memória"), action: nil, keyEquivalent: "")
    nota.isEnabled = false
    sub(tr("Pré-carregar abas"), "bolt.horizontal", itensPre + [.separator(), nota])
  }
  // coluna "A seguir" na página do vídeo: dá pra esconder e ficar só com o player e os comentários
  var semRecomendacoes: Bool { UserDefaults.standard.bool(forKey: "semRecomendacoes") }
  @objc func alternarRecomendacoes() {
    let sem = !semRecomendacoes
    UserDefaults.standard.set(sem, forKey: "semRecomendacoes")
    Janela.porScript(conteudo, claro: claro)
    for v in paginas.values { v.evaluateJavaScript("window.telaRecomendacoes && window.telaRecomendacoes(\(!sem))") }
  }
  // ---------- idioma ----------
  @objc func escolherIdioma(_ m: NSMenuItem) {
    guard let escolha = m.representedObject as? String, escolha != escolhaDeIdioma else { return }
    if escolha == "auto" {
      UserDefaults.standard.removeObject(forKey: "idioma")
      UserDefaults.standard.removeObject(forKey: "AppleLanguages")
    } else {
      UserDefaults.standard.set(escolha, forKey: "idioma")
      // os textos do próprio macOS (menu Janela, painel Sobre) seguem na próxima abertura do app
      UserDefaults.standard.set([escolha == "pt" ? "pt-BR" : escolha], forKey: "AppleLanguages")
    }
    aplicarIdioma()
  }
  // O YouTube guarda o idioma da interface dele no cookie PREF (hl=...). Com um idioma escolhido na mão,
  // o Brisa grava o mesmo ali, pra os botões e rótulos do YouTube e do YouTube Music seguirem o app.
  // No Automático, tira o hl: o YouTube volta a seguir o idioma do Mac ou o da conta.
  // O texto que as pessoas escrevem (descrição, comentários) continua como foi escrito.
  func codigoDoYouTube() -> String? {
    guard let escolhido = Idioma(rawValue: escolhaDeIdioma) else { return nil }
    switch escolhido {
    case .pt: return "pt"
    case .en: return Locale.current.region?.identifier == "GB" ? "en-GB" : "en"
    case .es: return Locale.current.region?.identifier == "ES" ? "es" : "es-419"
    }
  }
  func avisarIdiomaAoYouTube(_ depois: @escaping () -> Void) {
    let loja = WKWebsiteDataStore.default().httpCookieStore
    loja.getAllCookies { [weak self] cookies in
      guard let self = self else { return }
      let atual = cookies.first { $0.name == "PREF" && $0.domain.hasSuffix("youtube.com") }
      var partes = (atual?.value ?? "").split(separator: "&").map(String.init).filter { !$0.isEmpty && !$0.hasPrefix("hl=") }
      if let hl = self.codigoDoYouTube() { partes.append("hl=" + hl) }
      let valor = partes.joined(separator: "&")
      if (atual?.value ?? "") == valor { DispatchQueue.main.async(execute: depois); return }
      guard let novo = HTTPCookie(properties: [
        .domain: ".youtube.com", .path: "/", .name: "PREF", .value: valor, .secure: "TRUE",
        .expires: Date(timeIntervalSinceNow: 60 * 60 * 24 * 365 * 2),
      ]) else { DispatchQueue.main.async(execute: depois); return }
      loja.setCookie(novo) { DispatchQueue.main.async(execute: depois) }
    }
  }
  func aplicarIdioma() {
    Janela.porScript(conteudo, claro: claro)
    let js = "window.telaIdioma && window.telaIdioma(\(textoDaPaginaJSON()))"
    for v in paginas.values { v.evaluateJavaScript(js) }
    montarAbas()
    navegar.setToolTip(tr("Voltar"), forSegment: 0)
    navegar.setToolTip(tr("Avançar"), forSegment: 1)
    busca?.searchField.placeholderString = tr("Buscar no YouTube")
    botaoCinema?.label = tr("Modo cinema")
    botaoCinema?.toolTip = tr("Modo cinema: só o vídeo na janela (⌘⇧C)")
    botaoTema?.label = tr("Tema")
    botaoTema?.toolTip = tr("Alternar modo claro e escuro")
    botaoConta?.label = tr("Conta")
    (NSApp.delegate as? Delegado)?.montarMenu()
    avisarIdiomaAoYouTube { [weak self] in
      guard let self = self else { return }
      // a aba Música só recarrega se estiver à vista, pra não cortar a música tocando por trás
      for (c, v) in self.paginas where c != ABA_MUSICA || v === self.web { v.reload() }
    }
  }
  @objc func escolherTema(_ m: NSMenuItem) { if (m.tag == 1) != claro { alternarTema() } }

  // ---------- foto da conta no botão do canto ----------
  static func redonda(_ img: NSImage, lado: CGFloat = 22) -> NSImage {
    let r = NSImage(size: NSSize(width: lado, height: lado), flipped: false) { ret in
      NSBezierPath(ovalIn: ret).addClip()
      img.draw(in: ret, from: .zero, operation: .sourceOver, fraction: 1)
      return true
    }
    r.isTemplate = false
    return r
  }
  // a foto vem da própria página: os dados do botão de conta do cabeçalho do YouTube (escondido no app)
  func atualizarFotoConta() {
    let js = """
      (function(){var r=document.querySelector('ytd-topbar-menu-button-renderer');var t=r&&r.data&&r.data.avatar&&r.data.avatar.thumbnails;
      if(t&&t.length)return t[t.length-1].url;var i=document.querySelector('#avatar-btn img');if(i&&i.src)return i.src;
      return document.querySelector('ytd-masthead a[href*="ServiceLogin"], #buttons a[href*="ServiceLogin"]')?'SAIU':'';})()
      """
    web.evaluateJavaScript(js) { [weak self] r, _ in
      guard let self = self, var url = r as? String, !url.isEmpty else { return }
      if url == "SAIU" {   // sem conta: volta o ícone padrão
        self.fotoContaURL = ""
        UserDefaults.standard.removeObject(forKey: "fotoConta")
        self.botaoConta?.image = NSImage(systemSymbolName: "person.crop.circle", accessibilityDescription: "Conta")
        return
      }
      if url.hasPrefix("//") { url = "https:" + url }
      guard url != self.fotoContaURL, let u = URL(string: url) else { return }
      // a foto só fica marcada como baixada depois que chega: se a rede falhar, a próxima página tenta de novo
      URLSession.shared.dataTask(with: u) { [weak self] d, resp, _ in
        guard let d = d, (resp as? HTTPURLResponse)?.statusCode == 200, let img = NSImage(data: d) else { return }
        DispatchQueue.main.async {
          guard let self = self else { return }
          self.fotoContaURL = url
          self.botaoConta?.image = Janela.redonda(img)
          UserDefaults.standard.set(d, forKey: "fotoConta")
        }
      }.resume()
    }
  }

  // ---------- Picture-in-Picture: vídeo flutuante sobre as janelas ----------
  @objc func alternarPIP() {
    guard web.url?.path == "/watch" else { return }
    // evaluateJavaScript do WKWebView conta como gesto do usuário, então o WebKit aceita o pedido.
    // Prefere a API de apresentação do próprio WebKit (a padrão às vezes vem desligada no WKWebView)
    // e alterna: se já está flutuando, volta pra janela.
    web.evaluateJavaScript("""
      (function(){
        var v=document.querySelector('#movie_player video.html5-main-video')||document.querySelector('video');
        if(!v)return 'sem-video';
        v.removeAttribute('disablepictureinpicture'); v.disablePictureInPicture=false;
        if(typeof v.webkitSetPresentationMode==='function'){
          var pip=v.webkitPresentationMode==='picture-in-picture';
          v.webkitSetPresentationMode(pip?'inline':'picture-in-picture');
          return pip?'saiu':'entrou';
        }
        if(document.pictureInPictureElement){document.exitPictureInPicture();return 'saiu';}
        if(typeof v.requestPictureInPicture==='function'){v.requestPictureInPicture().catch(function(e){console.log('pip',e)});return 'entrou';}
        return 'sem-api';
      })()
    """) { r, e in
      let linha = "\(Date()) PIP: \(r ?? "nil") \(e.map { "\($0)" } ?? "")\n"
      if let h = FileHandle(forWritingAtPath: "/tmp/brisa-pip.log") { h.seekToEndOfFile(); h.write(linha.data(using: .utf8)!); h.closeFile() }
      else { try? linha.write(toFile: "/tmp/brisa-pip.log", atomically: true, encoding: .utf8) }
    }
  }

  // x/y em px CSS da página (viewport). Converte pro sistema da janela e manda mouseDown/mouseUp.
  func cliqueNativo(x: Double, y: Double) {
    guard let w = window, web.window === w else { return }
    let z = web.pageZoom
    let yView = web.isFlipped ? y * z : web.bounds.height - y * z
    let pontoNaView = NSPoint(x: x * z, y: yView)
    guard web.bounds.contains(pontoNaView) else { return }
    let p = web.convert(pontoNaView, to: nil)
    for tipo in [NSEvent.EventType.leftMouseDown, .leftMouseUp] {
      if let ev = NSEvent.mouseEvent(with: tipo, location: p, modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime,
                                     windowNumber: w.windowNumber, context: nil, eventNumber: 0, clickCount: 1, pressure: tipo == .leftMouseDown ? 1 : 0) {
        w.sendEvent(ev)
      }
    }
  }

  // ---------- modo cinema: só o vídeo na janela ----------
  @objc func alternarCinema() { cinema ? sairCinema() : entrarCinema() }
  func entrarCinema() {
    guard web.url?.path == "/watch", let w = window else { return }
    let pagina = web
    pagina.evaluateJavaScript("window.telaCinema ? window.telaCinema(true) : false") { [weak self] r, _ in
      guard let self = self, (r as? Bool) == true else { return }
      // trocou de aba enquanto a página respondia: desfaz lá e não esconde a barra na aba nova
      guard pagina === self.web else { pagina.evaluateJavaScript("window.telaCinema && window.telaCinema(false)"); return }
      self.cinema = true
      w.toolbar?.isVisible = false
      self.posicionarAlca()
      self.avisarAlturaDaBarra(forcar: true)
      self.reavisarLayout()
      w.makeFirstResponder(self.web)
    }
  }
  func sairCinema() {
    cinema = false
    window?.toolbar?.isVisible = true
    posicionarAlca()
    botoesDaJanela(ver: true)
    web.evaluateJavaScript("window.telaCinema && window.telaCinema(false)")
    avisarAlturaDaBarra(forcar: true)
    reavisarLayout()
  }
  func posicionarAlca() {
    guard let w = window, let v = w.contentView else { return }
    let altura = cinema ? 38 : max(38, alturaDaBarra())
    alca.frame = NSRect(x: 0, y: v.bounds.height - altura, width: v.bounds.width, height: altura)
    alca.autoresizingMask = [.width, .minYMargin]
    ajustarMolduraDaMusica()
  }
  func botoesDaJanela(ver: Bool) {
    for b in [NSWindow.ButtonType.closeButton, .miniaturizeButton, .zoomButton] {
      guard let v = window?.standardWindowButton(b) else { continue }
      NSAnimationContext.runAnimationGroup { c in c.duration = 0.3; v.animator().alphaValue = ver ? 1 : 0 }
    }
  }
  // avisos da página (tela.js): sair do cinema, tela cheia, mostrar/esconder controles
  func recebeu(_ corpo: Any, de origem: WKWebView?, doFramePrincipal: Bool = true) {
    guard origem == nil || origem === web else { return }
    // a ponte "tela" é exposta a todos os frames da webview; os scripts do Brisa só
    // rodam no frame principal, então ignora mensagens de iframes (anúncios, embeds)
    guard doFramePrincipal else { return }
    guard let d = corpo as? [String: Any], let acao = d["acao"] as? String else { return }
    switch acao {
    case "sairCinema": if cinema { sairCinema() }
    // Esc no cinema: sai só da tela cheia (se estiver), o cinema continua
    case "escCinema": if let w = window, w.styleMask.contains(.fullScreen) { w.toggleFullScreen(nil) }
    case "telaCheia": window?.toggleFullScreen(nil)
    // clique nativo (isTrusted) pedido pela página: o botão Pular do anúncio ignora clique de script
    case "clicar":
      if let x = d["x"] as? Double, let y = d["y"] as? Double { cliqueNativo(x: x, y: y) }
    case "controles": if cinema { botoesDaJanela(ver: (d["ver"] as? Bool) ?? true) }
    case "diag":
      guard UserDefaults.standard.bool(forKey: "diagnostico") else { break }
      let caminho = URL(fileURLWithPath: "/tmp/brisa-diag.jsonl")
      if let attrs = try? FileManager.default.attributesOfItem(atPath: caminho.path),
         let tam = attrs[.size] as? Int, tam > 2_000_000 {
        try? FileManager.default.removeItem(at: caminho)
      }
      var linha = d
      if let w = window {
        linha["nat"] = [
          "web": NSStringFromRect(web.frame),
          "fundo": NSStringFromRect(fundo.bounds),
          "janela": NSStringFromRect(w.frame),
          "conteudo": NSStringFromRect(w.contentLayoutRect),
          "barra": w.toolbar?.isVisible == true,
          "cinema": cinema,
          "zoom": web.pageZoom,
        ] as [String: Any]
      }
      guard let dados = try? JSONSerialization.data(withJSONObject: linha) else { break }
      if let f = FileHandle(forWritingAtPath: caminho.path) {
        f.seekToEndOfFile(); f.write(dados); f.write(Data("\n".utf8)); f.closeFile()
      } else {
        try? dados.write(to: caminho)
      }
    default: break
    }
  }

  // ---------- tema claro / escuro ----------
  @objc func alternarTema() {
    let novo = !claro
    UserDefaults.standard.set(novo, forKey: "temaClaro")
    Janela.porScript(conteudo, claro: novo)
    for v in paginas.values { v.evaluateJavaScript("window.telaTema && window.telaTema(\(novo))") }
    aplicarTemaNaJanela()
    atualizarIconeTema()
  }
  var corDeFundo: NSColor { claro ? NSColor(red: 0.96, green: 0.96, blue: 0.97, alpha: 1) : NSColor(red: 0.04, green: 0.04, blue: 0.05, alpha: 1) }
  func aplicarTemaNaJanela() {
    let escura = !claro || abaAtual == ABA_MUSICA
    window?.appearance = NSAppearance(named: escura ? .darkAqua : .aqua)
    window?.backgroundColor = abaAtual == ABA_MUSICA ? .black : corDeFundo
    for v in paginas.values {
      v.underPageBackgroundColor = corDeFundo
      v.appearance = aparenciaDaPagina(v)
    }
  }
  // Cada página tem o tema preso: a do Music sempre escura, as do YouTube no tema escolhido.
  // Sem isso, as páginas herdavam o escuro da janela quando a aba Música ficava à vista, e alguns textos
  // do YouTube (nome do canal, botão "Inscrito") ficavam com a cor clara do tema escuro no tema claro.
  func aparenciaDaPagina(_ v: WKWebView) -> NSAppearance? {
    NSAppearance(named: (paginaDaMusica(v) || !claro) ? .darkAqua : .aqua)
  }
  func atualizarIconeTema() {
    // mostra o que o clique vai fazer: lua no claro (vai pro escuro), sol no escuro (vai pro claro)
    botaoTema?.image = NSImage(systemSymbolName: claro ? "moon.fill" : "sun.max.fill", accessibilityDescription: "Tema")
  }

  func atualizarSetas() {
    navegar.setEnabled(web.canGoBack, forSegment: 0)
    navegar.setEnabled(web.canGoForward, forSegment: 1)
  }

  func marcarSecao() {
    guard let u = web.url else { return }
    botaoPIP?.isEnabled = u.path == "/watch"
    botaoCinema?.isEnabled = u.path == "/watch"
    if cinema && u.path != "/watch" { sairCinema() }
    secoes.selectedSegment = secoesAbertas ? (abasVisiveis.firstIndex(where: { $0.caminho == abaAtual }) ?? -1) : 0
  }

  // ---------- ações ----------
  @objc func clicouNavegar(_ s: NSSegmentedControl) { s.selectedSegment == 0 ? voltar() : avancar() }
  @objc func voltar() { web.goBack() }
  @objc func avancar() { web.goForward() }
  @objc func recarregar() { web.reload() }
  @objc func clicouSecao(_ s: NSSegmentedControl) {
    // recolhida: o clique só abre a lista
    guard secoesAbertas else { abrirSecoes(true); return }
    let abas = abasVisiveis
    guard abas.indices.contains(s.selectedSegment) else { return }
    let caminho = abas[s.selectedSegment].caminho
    navegarAba(caminho)
    abrirSecoes(false)
  }
  // menu Visualizar: o número segue a lista completa (⌘1 Inscrições, ⌘2 Assistir mais tarde...)
  @objc func irParaSecao(_ m: NSMenuItem) {
    guard SECOES.indices.contains(m.tag) else { return }
    navegarAba(SECOES[m.tag].caminho)
  }
  // cada aba tem a própria página: trocar de aba só mostra a página dela (já carregada, se pré-carregada).
  // Clicar na aba em que já está volta pra página inicial dela, por dentro do site (telaNavegar no tela.js).
  func navegarAba(_ caminho: String) {
    if cinema { sairCinema() }
    if caminho == abaAtual { voltarAoInicioDaAba(web, caminho); return }
    if abaAtual != ABA_MUSICA { pausarVideos(web) }
    let v = paginas[caminho] ?? criarPagina(caminho)
    if caidas.remove(ObjectIdentifier(v)) != nil { v.reload() }
    abaAtual = caminho
    web = v
    mostrar(v)
    aplicarTemaNaJanela()
    atualizarSetas()
    marcarSecao()
    avisarAlturaDaBarra(forcar: true, em: v)
    window?.makeFirstResponder(v)
  }
  func voltarAoInicioDaAba(_ v: WKWebView, _ caminho: String) {
    guard let host = v.url?.host?.lowercased(), host == "youtube.com" || host.hasSuffix(".youtube.com") else {
      v.load(URLRequest(url: enderecoDaAba(caminho))); return
    }
    v.callAsyncJavaScript("return window.telaNavegar ? await window.telaNavegar(c) : false",
                          arguments: ["c": caminho], in: nil, in: .page) { [weak v] r in
      if case .success(let ok) = r, (ok as? Bool) == true { return }
      v?.load(URLRequest(url: enderecoDaAba(caminho)))
    }
  }

  // ---------- abas na barra: Inscrições sempre; as outras dá pra esconder (fica salvo) ----------
  var abasOcultas: [String] { UserDefaults.standard.stringArray(forKey: "abasOcultas") ?? [] }
  var abasVisiveis: [Secao] { SECOES.filter { $0.caminho == "/feed/subscriptions" || !abasOcultas.contains($0.caminho) } }
  // barra retrátil: recolhida mostra só "Menu"; um clique abre todas
  // na mesma posição, escolher uma seção (ou ficar 6 s sem usar) recolhe de novo
  var secoesAbertas = false
  var relogioSecoes: Timer?
  func montarAbas() {
    if secoesAbertas {
      let abas = abasVisiveis
      secoes.segmentCount = abas.count
      for (i, s) in abas.enumerated() {
        secoes.setLabel(tr(s.nome), forSegment: i)
        secoes.setImage(nil, forSegment: i)
        secoes.setToolTip(tr(s.nome), forSegment: i)
        secoes.setWidth(0, forSegment: i)
      }
    } else {
      secoes.segmentCount = 1
      secoes.setLabel("Menu", forSegment: 0)
      secoes.setImage(nil, forSegment: 0)
      secoes.setToolTip(tr("Mostrar todas as seções"), forSegment: 0)
      secoes.setWidth(0, forSegment: 0)
    }
    secoes.invalidateIntrinsicContentSize()
    secoes.sizeToFit()
    marcarSecao()
  }
  func abrirSecoes(_ abrir: Bool) {
    relogioSecoes?.invalidate()
    if abrir {
      let t = Timer(timeInterval: 6, repeats: false) { [weak self] _ in self?.abrirSecoes(false) }
      RunLoop.main.add(t, forMode: .common); relogioSecoes = t
      vigiarCliqueFora()
    }
    guard abrir != secoesAbertas else { return }
    if abrir {
      secoesAbertas = true
      montarAbas()
      // expande: cada segmento cresce da largura mínima até a do texto
      let finais = largurasNaturais()
      animarLarguras(de: finais.map { _ in 4 }, para: finais) { [weak self] in
        guard let self = self else { return }
        for i in 0..<self.secoes.segmentCount { self.secoes.setWidth(0, forSegment: i) }
        self.secoes.sizeToFit()
      }
    } else {
      // recolhe: encolhe os segmentos e só então vira "Menu"
      let iniciais = largurasNaturais()
      animarLarguras(de: iniciais, para: iniciais.map { _ in 4 }) { [weak self] in
        guard let self = self else { return }
        self.secoesAbertas = false
        self.montarAbas()
      }
    }
  }
  // largura de cada segmento pelo texto (o NSSegmentedControl devolve 0 quando é automática)
  func largurasNaturais() -> [CGFloat] {
    let fonte = secoes.font ?? NSFont.systemFont(ofSize: NSFont.systemFontSize)
    return (0..<secoes.segmentCount).map { i in
      ceil(((secoes.label(forSegment: i) ?? "") as NSString).size(withAttributes: [.font: fonte]).width) + 18
    }
  }
  var animacaoSecoes: Timer?
  func animarLarguras(de: [CGFloat], para: [CGFloat], duracao: Double = 0.22, fim: @escaping () -> Void) {
    animacaoSecoes?.invalidate()
    let inicio = CACurrentMediaTime()
    let passo: (Double) -> Void = { [weak self] f in
      guard let self = self else { return }
      let e = 1 - pow(1 - f, 3) // ease-out
      for i in 0..<min(self.secoes.segmentCount, de.count) {
        self.secoes.setWidth(de[i] + (para[i] - de[i]) * CGFloat(e), forSegment: i)
      }
      self.secoes.alphaValue = CGFloat(0.35 + 0.65 * (para.reduce(0,+) >= de.reduce(0,+) ? e : 1 - e))
      self.secoes.sizeToFit()
    }
    passo(0)
    let t = Timer(timeInterval: 1.0 / 60, repeats: true) { [weak self] t in
      let f = min(1, (CACurrentMediaTime() - inicio) / duracao)
      passo(f)
      if f >= 1 { t.invalidate(); self?.secoes.alphaValue = 1; fim() }
    }
    RunLoop.main.add(t, forMode: .common)
    animacaoSecoes = t
  }
  // clique em qualquer lugar fora do menu aberto recolhe
  var monitorCliqueFora: Any?
  func vigiarCliqueFora() {
    guard monitorCliqueFora == nil else { return }
    monitorCliqueFora = NSEvent.addLocalMonitorForEvents(matching: [.leftMouseDown, .rightMouseDown]) { [weak self] ev in
      guard let self = self, self.secoesAbertas else { return ev }
      let dentro = ev.window === self.secoes.window &&
        self.secoes.bounds.contains(self.secoes.convert(ev.locationInWindow, from: nil))
      if !dentro { self.abrirSecoes(false) }
      return ev
    }
    // app perdeu o foco (clicou em outra janela/app): recolhe também
    NotificationCenter.default.addObserver(forName: NSApplication.didResignActiveNotification, object: nil, queue: .main) { [weak self] _ in
      if self?.secoesAbertas == true { self?.abrirSecoes(false) }
    }
  }
  @objc func alternarAba(_ m: NSMenuItem) {
    guard let caminho = m.representedObject as? String else { return }
    var ocultas = abasOcultas
    if let i = ocultas.firstIndex(of: caminho) { ocultas.remove(at: i) } else { ocultas.append(caminho) }
    UserDefaults.standard.set(ocultas, forKey: "abasOcultas")
    if ocultas.contains(abaAtual) { navegarAba(ABA_INICIAL) }   // escondeu a aba em que estava: vai pras Inscrições
    montarAbas()
    if comecouPre { comecarPreCarregamento() }
  }
  func itensDeAbas() -> [NSMenuItem] {
    SECOES.map { s in
      let i = NSMenuItem(title: tr(s.nome), action: #selector(alternarAba(_:)), keyEquivalent: "")
      i.target = self
      i.representedObject = s.caminho
      i.image = NSImage(systemSymbolName: s.simbolo, accessibilityDescription: nil)
      let fixa = s.caminho == "/feed/subscriptions"
      i.state = fixa || !abasOcultas.contains(s.caminho) ? .on : .off
      if fixa { i.action = nil; i.toolTip = tr("Inscrições fica sempre na barra") }
      return i
    }
  }
  // o menu Visualizar > Abas na Barra é montado na hora de abrir, pra mostrar o estado atual
  func menuDeAbas() -> NSMenu {
    let m = NSMenu(title: tr("Abas na Barra"))
    m.identifier = NSUserInterfaceItemIdentifier("abas")
    m.delegate = self
    return m
  }
  func abrir(_ endereco: String) {
    if let u = URL(string: endereco) { web.load(URLRequest(url: u)) }
  }
  @objc func buscou(_ campo: NSSearchField) {
    let t = campo.stringValue.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !t.isEmpty, let q = t.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) else { return }
    let termo = q.replacingOccurrences(of: "&", with: "%26").replacingOccurrences(of: "+", with: "%2B")
    abrir(abaAtual == ABA_MUSICA ? ABA_MUSICA + "search?q=" + termo : SITE + "/results?search_query=" + termo)
    window?.makeFirstResponder(web)
  }
  @objc func focarBusca() {
    guard let b = busca else { return }
    b.beginSearchInteraction()
  }
  @objc func entrar() { abrir("https://accounts.google.com/ServiceLogin?service=youtube&continue=" + "https://www.youtube.com/signin?action_handle_signin=true&next=%2Ffeed%2Fsubscriptions".addingPercentEncoding(withAllowedCharacters: .alphanumerics)!) }
  @objc func trocarConta() { abrir(SITE + "/channel_switcher") }
  @objc func notificacoes() { web.evaluateJavaScript("document.querySelector('ytd-notification-topbar-button-renderer button, #notification-button button')?.click()") }
  @objc func configuracoes() { abrir(SITE + "/account") }
  @objc func sairDaConta() { abrir(SITE + "/logout") }

  // ---------- altura da barra pro CSS ----------
  var ultimoAviso = ""
  // Altura real da barra nativa (título + toolbar), em pontos da página (desfaz o zoom).
  // Durante as transições de tela cheia/barra o contentLayoutRect pode vir zerado ou
  // atrasado; sem limite a conta devolvia a janela inteira e o --tela-topo gigante
  // empurrava o player pra fora da vista (sobrava um vazio enorme no topo depois do Esc).
  func alturaDaBarra() -> CGFloat {
    guard let w = window else { return 52 }
    let bruta = max(0, w.frame.height - w.contentLayoutRect.height) / max(0.3, web.pageZoom)
    return min(80, bruta)
  }
  // recoloca as páginas do tamanho exato da área de conteúdo (a de música fica
  // abaixo da barra). Depois de sair da tela cheia o WKWebView pode ficar com o
  // frame antigo e sobrar um vazio em cima do vídeo.
  func reenquadrarPaginas() {
    for v in paginas.values where !paginaDaMusica(v) {
      if v.frame != fundo.bounds { v.frame = fundo.bounds }
      v.autoresizingMask = [.width, .height]
    }
    ajustarMolduraDaMusica()
  }
  // reavisa depois que a janela termina de se ajeitar (fullscreen/cinema mexem no toolbar)
  func reavisarLayout() {
    for atraso in [0.15, 0.6] {
      DispatchQueue.main.asyncAfter(deadline: .now() + atraso) { [weak self] in
        guard let self = self else { return }
        self.avisarAlturaDaBarra(forcar: true)
        self.posicionarAlca()
        self.reenquadrarPaginas()
      }
    }
  }
  // forcar: página nova (não tem o estilo ainda). Sem forçar, só manda se o valor mudou:
  // redimensionar a janela chama isso a cada pixel e cada chamada atravessa pro processo da página
  func avisarAlturaDaBarra(forcar: Bool = false, em so: WKWebView? = nil) {
    let altura = alturaDaBarra()
    // colunas da grade pela largura: cartão de pelo menos 380 px, 40 px de vão, 56 px de margem de cada lado,
    // de 1 a 6 colunas. Com zoom, a conta é em px da página.
    let largura = web.bounds.width / max(0.3, web.pageZoom)
    let colunas = min(6, max(1, Int((largura - 112 + 40) / (380 + 40))))
    let aviso = "\(Int(altura.rounded()))/\(colunas)"
    if !forcar && aviso == ultimoAviso { return }
    if so == nil { ultimoAviso = aviso }
    let js = """
      (function(){var s=document.getElementById('tela-topo');if(!s){s=document.createElement('style');s.id='tela-topo';(document.head||document.documentElement).appendChild(s);}
      s.textContent=':root{--tela-topo:\(Int(altura.rounded()))px !important;--tela-colunas:\(colunas) !important}';})()
      """
    if let v = so { v.evaluateJavaScript(js) } else { for v in paginas.values { v.evaluateJavaScript(js) } }
  }
  func windowDidResize(_ n: Notification) {
    // debounce: coalesce resize events em 50ms. O timer precisa entrar no modo
    // .common; no modo default ele não dispara durante o arrasto da janela
    // (live resize roda em eventTracking).
    relogioResize?.invalidate()
    let t = Timer(timeInterval: 0.05, repeats: false) { [weak self] _ in
      self?.avisarAlturaDaBarra()
      self?.posicionarAlca()
    }
    RunLoop.main.add(t, forMode: .common)
    relogioResize = t
  }
  func windowDidEnterFullScreen(_ n: Notification) { avisarAlturaDaBarra(forcar: true); posicionarAlca(); reenquadrarPaginas(); reavisarLayout() }
  func windowDidExitFullScreen(_ n: Notification) {
    // no cinema a barra continua escondida depois de sair da tela cheia
    if cinema { window?.toolbar?.isVisible = false; botoesDaJanela(ver: false) }
    avisarAlturaDaBarra(forcar: true); posicionarAlca(); reenquadrarPaginas(); reavisarLayout()
  }

  // ---------- navegação ----------
  func webView(_ w: WKWebView, didCommit n: WKNavigation!) { avisarAlturaDaBarra(forcar: true, em: w) }
  func webView(_ w: WKWebView, didFinish n: WKNavigation!) {
    avisarAlturaDaBarra(forcar: true, em: w)
    if w === web {
      marcarSecao()
      for t in [1.5, 5.0] { DispatchQueue.main.asyncAfter(deadline: .now() + t) { [weak self] in self?.atualizarFotoConta() } }
    }
    // Inscrições terminou: começa a carregar as outras abas por trás
    if !comecouPre && w === paginas[ABA_INICIAL] { comecouPre = true; comecarPreCarregamento() }
    else if w === carregandoPre { proximaPre() }
  }

  func webView(_ w: WKWebView, decidePolicyFor acao: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
    guard let u = acao.request.url, acao.targetFrame?.isMainFrame ?? true else { decisionHandler(.allow); return }
    if u.scheme == "about" || u.scheme == "blob" || u.scheme == "data" { decisionHandler(.allow); return }
    // link de fora que passa pelo /redirect do YouTube: abre o destino direto no navegador
    if hostDeDentro(u.host), u.path == "/redirect",
       let q = URLComponents(url: u, resolvingAgainstBaseURL: false)?.queryItems?.first(where: { $0.name == "q" })?.value,
       let fora = URL(string: q) {
      abrirForaDoApp(fora); decisionHandler(.cancel); return
    }
    // Shorts abre como vídeo normal
    if hostDeDentro(u.host), u.path.hasPrefix("/shorts/") {
      let id = u.path.dropFirst("/shorts/".count).split(separator: "/").first.map(String.init) ?? ""
      let valido = !id.isEmpty && id.allSatisfy { $0.isASCII && ($0.isLetter || $0.isNumber || $0 == "-" || $0 == "_") }
      decisionHandler(.cancel)
      w.load(URLRequest(url: URL(string: SITE + (valido ? "/watch?v=" + id : ABA_INICIAL))!))
      return
    }
    if !hostDeDentro(u.host), u.scheme == "http" || u.scheme == "https" {
      abrirForaDoApp(u); decisionHandler(.cancel); return
    }
    decisionHandler(.allow)
  }

  // janelas novas (target=_blank): YouTube e Google ficam aqui, o resto vai pro navegador
  func webView(_ w: WKWebView, createWebViewWith c: WKWebViewConfiguration, for acao: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
    if let u = acao.request.url {
      if hostDeDentro(u.host) { w.load(URLRequest(url: u)) } else { abrirForaDoApp(u) }
    }
    return nil
  }

  // O macOS fecha o processo das páginas de trás quando falta memória (com pré-carregamento, cada aba pesa
  // centenas de MB). Recarregar todas na hora trazia a falta de memória de volta: só a da vista recarrega já.
  func webViewWebContentProcessDidTerminate(_ w: WKWebView) {
    if w === web { w.reload() } else { caidas.insert(ObjectIdentifier(w)) }
  }

  // ---------- modo de teste: só liga com YT_DEPURAR=<pasta> no ambiente ----------
  // <pasta>/comando.js é rodado na página e a resposta vai pra resultado.txt;
  // <pasta>/foto (arquivo vazio) vira foto.png da página; <pasta>/ir.txt abre o endereço dentro.
  var relogio: Timer?
  func ligarDepuracao() {
    guard let p = ProcessInfo.processInfo.environment["YT_DEPURAR"] else { return }
    let pasta = URL(fileURLWithPath: p)
    let fm = FileManager.default
    relogio = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in
      guard let self = self else { return }
      let ir = pasta.appendingPathComponent("ir.txt")
      if let s = try? String(contentsOf: ir, encoding: .utf8) {
        try? fm.removeItem(at: ir); self.abrir(s.trimmingCharacters(in: .whitespacesAndNewlines))
      }
      // aba.txt: troca de aba como um clique na barra; estado: lista as páginas abertas em estado.txt
      let aba = pasta.appendingPathComponent("aba.txt")
      if let c = try? String(contentsOf: aba, encoding: .utf8) {
        try? fm.removeItem(at: aba); self.navegarAba(c.trimmingCharacters(in: .whitespacesAndNewlines))
      }
      let est = pasta.appendingPathComponent("estado")
      if fm.fileExists(atPath: est.path) {
        try? fm.removeItem(at: est)
        let linhas = self.paginas.map { c, v in "\(c) | carregando=\(v.isLoading) | url=\(v.url?.absoluteString ?? "-") | vista=\(v === self.web) | tema=\(v.effectiveAppearance.bestMatch(from: [.aqua, .darkAqua]) == .darkAqua ? "escuro" : "claro")" }
        let frente = self.fundo.subviews.last(where: { $0 is WKWebView }) as? WKWebView
        let nomeFrente = self.paginas.first(where: { $0.value === frente })?.key ?? "?"
        let texto = "abaAtual=\(self.abaAtual) frente=\(nomeFrente) modo=\(self.modoPre) fila=\(self.filaPre)\n" + linhas.sorted().joined(separator: "\n")
        try? texto.write(to: pasta.appendingPathComponent("estado.txt"), atomically: true, encoding: .utf8)
      }
      let cmd = pasta.appendingPathComponent("comando.js")
      if let js = try? String(contentsOf: cmd, encoding: .utf8) {
        try? fm.removeItem(at: cmd)
        self.web.evaluateJavaScript(js) { r, e in
          let texto = e.map { "ERRO: \($0)" } ?? "\(r ?? "nil")"
          try? texto.write(to: pasta.appendingPathComponent("resultado.txt"), atomically: true, encoding: .utf8)
        }
      }
      let pedido = pasta.appendingPathComponent("foto")
      if fm.fileExists(atPath: pedido.path) {
        try? fm.removeItem(at: pedido)
        self.web.takeSnapshot(with: nil) { img, _ in
          guard let img = img, let tiff = img.tiffRepresentation, let rep = NSBitmapImageRep(data: tiff),
                let png = rep.representation(using: .png, properties: [:]) else { return }
          try? png.write(to: pasta.appendingPathComponent("foto.png"))
        }
      }
    }
  }

  // sincroniza cookies do sistema pro WKWebView (garante login sobrevive)
  func sincronizarCookiesParaWebView() {
    let store = HTTPCookieStorage.shared
    guard let cookies = store.cookies else { return }
    for cookie in cookies {
      var p: [HTTPCookiePropertyKey: Any] = [:]
      p[HTTPCookiePropertyKey(rawValue: "name")] = cookie.name
      p[HTTPCookiePropertyKey(rawValue: "value")] = cookie.value
      p[HTTPCookiePropertyKey(rawValue: "domain")] = cookie.domain
      p[HTTPCookiePropertyKey(rawValue: "path")] = cookie.path
      if let d = cookie.expiresDate { p[HTTPCookiePropertyKey(rawValue: "expires")] = d }
      p[HTTPCookiePropertyKey(rawValue: "secure")] = cookie.isSecure
      if let hc = HTTPCookie(properties: p) {
        web.configuration.websiteDataStore.httpCookieStore.setCookie(hc)
      }
    }
  }
}

final class Delegado: NSObject, NSApplicationDelegate {
  var janela: Janela!

  func applicationDidFinishLaunching(_ n: Notification) {
    janela = Janela()
    janela.sincronizarCookiesParaWebView()
    montarMenu()
    janela.showWindow(nil)
    NSApp.activate(ignoringOtherApps: true)
  }

  func salvarCookies() {
    // WKWebView .default() já persiste cookies no disk
  }
  func applicationShouldTerminateAfterLastWindowClosed(_ s: NSApplication) -> Bool { false }
  func applicationShouldHandleReopen(_ s: NSApplication, hasVisibleWindows: Bool) -> Bool {
    if !hasVisibleWindows { janela.showWindow(nil) }
    return true
  }
  func applicationWillTerminate(_ n: Notification) {}

  func montarMenu() {
    let barra = NSMenu()
    func menu(_ titulo: String, _ itens: [NSMenuItem]) {
      let raiz = NSMenuItem(); let m = NSMenu(title: tr(titulo))
      itens.forEach { m.addItem($0) }
      raiz.submenu = m; barra.addItem(raiz)
    }
    func item(_ t: String, _ a: Selector?, _ k: String = "", _ mods: NSEvent.ModifierFlags = .command, alvo: AnyObject? = nil, tag: Int = 0) -> NSMenuItem {
      let i = NSMenuItem(title: tr(t.trimmingCharacters(in: .whitespaces)), action: a, keyEquivalent: k)
      i.keyEquivalentModifierMask = mods; i.target = alvo; i.tag = tag
      return i
    }
    menu("Brisa", [
      item("Sobre o Brisa", #selector(NSApplication.orderFrontStandardAboutPanel(_:)), ""),
      .separator(),
      item("Ocultar Brisa", #selector(NSApplication.hide(_:)), "h"),
      item("Ocultar Outros", #selector(NSApplication.hideOtherApplications(_:)), "h", [.command, .option]),
      .separator(),
      item("Encerrar Brisa", #selector(NSApplication.terminate(_:)), "q"),
    ])
    menu("Editar", [
      item("Desfazer", Selector(("undo:")), "z"),
      item("Refazer", Selector(("redo:")), "z", [.command, .shift]),
      .separator(),
      item("Recortar", #selector(NSText.cut(_:)), "x"),
      item("Copiar", #selector(NSText.copy(_:)), "c"),
      item("Colar", #selector(NSText.paste(_:)), "v"),
      item("Selecionar Tudo", #selector(NSText.selectAll(_:)), "a"),
      .separator(),
      item("Buscar no YouTube", #selector(Janela.focarBusca), "f"),
      item("Buscar no YouTube ", #selector(Janela.focarBusca), "l"),
    ])
    var ver: [NSMenuItem] = SECOES.enumerated().map { i, s in
      item(s.nome, #selector(Janela.irParaSecao(_:)), "\(i + 1)", tag: i)
    }
    let abas = NSMenuItem(title: tr("Abas na Barra"), action: nil, keyEquivalent: "")
    abas.submenu = janela.menuDeAbas()
    ver += [abas]
    ver += [.separator(), item("Picture-in-Picture", #selector(Janela.alternarPIP), "p", [.command], alvo: janela),
            item("Modo Cinema", #selector(Janela.alternarCinema), "c", [.command, .shift]),
            item("Aumentar", #selector(Janela.aumentarZoom), "+"),
            { let i = item("Aumentar ", #selector(Janela.aumentarZoom), "="); i.isHidden = true; i.allowsKeyEquivalentWhenHidden = true; return i }(),
            item("Diminuir", #selector(Janela.diminuirZoom), "-"),
            item("Tamanho Real", #selector(Janela.zoomNormal), "0"),
            .separator(),
            item("Recarregar", #selector(Janela.recarregar), "r"),
            .separator(),
            item("Tela Cheia", #selector(NSWindow.toggleFullScreen(_:)), "f", [.command, .control])]
    menu("Visualizar", ver)
    menu("Navegar", [
      item("Voltar", #selector(Janela.voltar), "["),
      item("Avançar", #selector(Janela.avancar), "]"),
    ])
    let janelaMenu = NSMenu(title: tr("Janela"))
    janelaMenu.addItem(item("Minimizar", #selector(NSWindow.performMiniaturize(_:)), "m"))
    janelaMenu.addItem(item("Zoom", #selector(NSWindow.performZoom(_:))))
    let raizJanela = NSMenuItem(); raizJanela.submenu = janelaMenu; barra.addItem(raizJanela)
    NSApp.windowsMenu = janelaMenu
    NSApp.mainMenu = barra
  }
}

let app = NSApplication.shared
let delegado = Delegado()
app.delegate = delegado
app.setActivationPolicy(.regular)
app.run()
