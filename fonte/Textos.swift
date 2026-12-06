// Textos do app em cada idioma. A chave é o texto em português; as traduções ficam ao lado.
// Pra acrescentar um idioma: um caso novo em Idioma, uma coluna nova em cada linha de TRADUCOES
// e um bloco novo em textosDaPagina().
//
// Qual idioma usar: o que a pessoa escolheu nos Ajustes do app (Idioma) ou, no Automático, o do Mac
// (Ajustes do Sistema > Geral > Idioma e Região). Mac em português mostra português, em espanhol mostra
// espanhol e, em qualquer outro idioma, inglês. O site do YouTube dentro do app segue o idioma da conta dele.
import Foundation

enum Idioma: String, CaseIterable {
  case pt, en, es
  var nome: String {
    switch self {
    case .pt: return "Português"
    case .en: return "English"
    case .es: return "Español"
    }
  }
}

// "auto", "pt", "en" ou "es", salvo nos ajustes
var escolhaDeIdioma: String { UserDefaults.standard.string(forKey: "idioma") ?? "auto" }

var idiomaAtual: Idioma {
  if let i = Idioma(rawValue: escolhaDeIdioma) { return i }
  let doMac = Locale.preferredLanguages.first?.lowercased() ?? "en"
  if doMac.hasPrefix("pt") { return .pt }
  if doMac.hasPrefix("es") { return .es }
  return .en
}

// tr("Inscrições") devolve o texto no idioma atual; sem tradução, devolve o próprio português
func tr(_ pt: String) -> String {
  switch idiomaAtual {
  case .pt: return pt
  case .en: return TRADUCOES[pt]?.en ?? pt
  case .es: return TRADUCOES[pt]?.es ?? pt
  }
}

let TRADUCOES: [String: (en: String, es: String)] = [
  // abas
  "Inscrições": ("Subscriptions", "Suscripciones"),
  "Assistir mais tarde": ("Watch later", "Ver más tarde"),
  "Indicações": ("Recommended", "Recomendados"),
  "Histórico": ("History", "Historial"),
  "Playlists": ("Playlists", "Listas"),
  "Canais": ("Channels", "Canales"),
  "Música": ("Music", "Música"),
  "Inscrições fica sempre na barra": ("Subscriptions always stays in the bar", "Suscripciones siempre queda en la barra"),

  // barra de cima
  "Voltar": ("Back", "Atrás"),
  "Avançar": ("Forward", "Adelante"),
  "Navegar": ("Navigate", "Navegar"),
  "Seções": ("Sections", "Secciones"),
  "Buscar no YouTube": ("Search YouTube", "Buscar en YouTube"),
  "Modo cinema": ("Cinema mode", "Modo cine"),
  "Modo cinema: só o vídeo na janela (⌘⇧C)": ("Cinema mode: just the video in the window (⌘⇧C)", "Modo cine: solo el video en la ventana (⌘⇧C)"),
  "Tema": ("Theme", "Tema"),
  "Alternar modo claro e escuro": ("Switch between light and dark mode", "Cambiar entre modo claro y oscuro"),
  "Conta": ("Account", "Cuenta"),

  // menu da conta
  "Conta do YouTube": ("YouTube account", "Cuenta de YouTube"),
  "Entrar na conta do Google": ("Sign in with Google", "Iniciar sesión con Google"),
  "Trocar de conta": ("Switch account", "Cambiar de cuenta"),
  "Notificações": ("Notifications", "Notificaciones"),
  "Configurações do YouTube": ("YouTube settings", "Configuración de YouTube"),
  "Sair da conta": ("Sign out", "Cerrar sesión"),

  // ajustes do app
  "Ajustes do app": ("App settings", "Ajustes de la app"),
  "Abas na barra": ("Tabs in the bar", "Pestañas en la barra"),
  "Escuro": ("Dark", "Oscuro"),
  "Claro": ("Light", "Claro"),
  "Recomendações ao lado dos comentários": ("Recommendations next to comments", "Recomendaciones junto a los comentarios"),
  "Tamanho: %d%%": ("Size: %d%%", "Tamaño: %d%%"),
  "Aumentar": ("Zoom In", "Ampliar"),
  "Diminuir": ("Zoom Out", "Reducir"),
  "Tamanho normal": ("Actual Size", "Tamaño real"),
  "Tamanho da interface": ("Interface size", "Tamaño de la interfaz"),
  "Desligado (carrega ao clicar)": ("Off (loads when clicked)", "Desactivado (carga al hacer clic)"),
  "Principais": ("Main tabs", "Principales"),
  "e": ("and", "y"),
  "Todas as abas": ("All tabs", "Todas las pestañas"),
  "Cada aba carregada usa uns 400 a 650 MB de memória": ("Each loaded tab uses about 400 to 650 MB of memory", "Cada pestaña cargada usa unos 400 a 650 MB de memoria"),
  "Pré-carregar abas": ("Preload tabs", "Precargar pestañas"),
  "Idioma": ("Language", "Idioma"),
  "Automático (do Mac)": ("Automatic (Mac language)", "Automático (idioma del Mac)"),

  // menus de cima
  "Sobre o Brisa": ("About Brisa", "Acerca de Brisa"),
  "Ocultar Brisa": ("Hide Brisa", "Ocultar Brisa"),
  "Ocultar Outros": ("Hide Others", "Ocultar otros"),
  "Encerrar Brisa": ("Quit Brisa", "Salir de Brisa"),
  "Editar": ("Edit", "Edición"),
  "Desfazer": ("Undo", "Deshacer"),
  "Refazer": ("Redo", "Rehacer"),
  "Recortar": ("Cut", "Cortar"),
  "Copiar": ("Copy", "Copiar"),
  "Colar": ("Paste", "Pegar"),
  "Selecionar Tudo": ("Select All", "Seleccionar todo"),
  "Visualizar": ("View", "Visualización"),
  "Abas na Barra": ("Tabs in Bar", "Pestañas en la barra"),
  "Modo Cinema": ("Cinema Mode", "Modo cine"),
  "Tamanho Real": ("Actual Size", "Tamaño real"),
  "Recarregar": ("Reload", "Volver a cargar"),
  "Tela Cheia": ("Enter Full Screen", "Pantalla completa"),
  "Janela": ("Window", "Ventana"),
  "Minimizar": ("Minimize", "Minimizar"),
  "Zoom": ("Zoom", "Zoom"),
]

// textos que aparecem dentro da página (modo cinema e "A seguir"), entregues ao tela.js
func textosDaPagina() -> [String: String] {
  switch idiomaAtual {
  case .pt: return [
    "aSeguir": "A seguir",
    "sair": "Sair do modo cinema (⌘⇧C)",
    "voltar": "Voltar 10 segundos (←)",
    "tocar": "Tocar ou pausar (espaço)",
    "avancar": "Avançar 10 segundos (→)",
  ]
  case .en: return [
    "aSeguir": "Up next",
    "sair": "Exit cinema mode (⌘⇧C)",
    "voltar": "Back 10 seconds (←)",
    "tocar": "Play or pause (space)",
    "avancar": "Forward 10 seconds (→)",
  ]
  case .es: return [
    "aSeguir": "A continuación",
    "sair": "Salir del modo cine (⌘⇧C)",
    "voltar": "Atrás 10 segundos (←)",
    "tocar": "Reproducir o pausar (espacio)",
    "avancar": "Adelante 10 segundos (→)",
  ]
  }
}
