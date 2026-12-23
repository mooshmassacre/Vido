// Tela: regras que rodam dentro do youtube.com no app.
// O Swift põe antes deste arquivo a linha `const TELA_CSS = "...";` com o estilo.css.
(() => {
  if (window.__tela) return;
  window.__tela = true;

  const INICIO = '/feed/subscriptions';
  let TESTE = ''; try { TESTE = localStorage.getItem('tela-teste') || ''; } catch (e) {}

  // ---------- caminhos: início vira Inscrições, Shorts vira vídeo normal ----------
  function destino(url) {
    let u;
    try { u = new URL(url, location.href); } catch (e) { return null; }
    if (!/(^|\.)youtube\.com$/.test(u.hostname)) return null;
    // a página inicial do YouTube é a aba Indicações: não redireciona mais
    const m = u.pathname.match(/^\/shorts\/([\w-]{6,})/);
    if (m) return '/watch?v=' + m[1];
    if (u.pathname === '/feed/shorts') return INICIO;
    return null;
  }
  const agora = destino(location.href);
  if (agora) { location.replace(agora); return; }

  // tema escuro sempre e modo teatro ligado (player em cima, duas colunas embaixo)
  document.cookie = 'wide=1; domain=.youtube.com; path=/; max-age=31536000; secure';
  // tema: escuro por padrão; o botão de sol/lua da barra nativa troca (o Swift põe TELA_CLARO antes deste arquivo)
  const html = document.documentElement;
  let claro = typeof TELA_CLARO !== 'undefined' && TELA_CLARO === true;
  const aplicarTema = () => {
    if (claro) {
      if (html.hasAttribute('dark')) html.removeAttribute('dark');
      if (!html.hasAttribute('tela-claro')) html.setAttribute('tela-claro', '');
    } else {
      if (!html.hasAttribute('dark')) html.setAttribute('dark', '');
      if (html.hasAttribute('tela-claro')) html.removeAttribute('tela-claro');
    }
  };
  aplicarTema();
  new MutationObserver(aplicarTema).observe(html, { attributes: true, attributeFilter: ['dark', 'tela-claro'] });
  window.telaTema = (c) => { claro = !!c; aplicarTema(); };

  // coluna "A seguir" na página do vídeo: o Swift põe TELA_SEM_REC; telaRecomendacoes(true/false) troca na hora
  let semRec = typeof TELA_SEM_REC !== 'undefined' && TELA_SEM_REC === true;
  const aplicarRec = () => { if (semRec) html.setAttribute('tela-sem-recomendacoes', ''); else html.removeAttribute('tela-sem-recomendacoes'); };
  aplicarRec();
  window.telaRecomendacoes = (mostrar) => { semRec = !mostrar; aplicarRec(); };

  // estilo
  function porEstilo() {
    if (TESTE.includes('semcss') || document.getElementById('tela-estilo')) return;
    const s = document.createElement('style');
    s.id = 'tela-estilo';
    let css = typeof TELA_CSS === 'string' ? TELA_CSS : '';
    const faixa = TESTE.match(/css(\d+)-(\d+)/);
    if (faixa) { // teste: só as regras de a até b
      const regras = []; let prof = 0, ini = 0;
      const limpo = css.replace(/\/\*[\s\S]*?\*\//g, '');
      for (let i = 0; i < limpo.length; i++) {
        if (limpo[i] === '{') prof++;
        else if (limpo[i] === '}') { prof--; if (prof === 0) { regras.push(limpo.slice(ini, i + 1)); ini = i + 1; } }
      }
      window.__telaRegras = regras;
      css = regras.slice(+faixa[1], +faixa[2]).join('\n');
    }
    s.textContent = css;
    (document.head || html).appendChild(s);
  }
  porEstilo();
  document.addEventListener('DOMContentLoaded', porEstilo);

  // cliques em link de Shorts ou no logo: desvia antes do YouTube navegar
  document.addEventListener('click', (ev) => {
    const a = ev.target.closest && ev.target.closest('a[href]');
    if (!a) return;
    const d = destino(a.href);
    if (!d) return;
    ev.preventDefault();
    ev.stopImmediatePropagation();
    ir(d);
  }, true);

  function ir(caminho) { location.assign(caminho); }
  window.telaIr = ir;

  // navegação interna do YouTube (sem recarregar a página)
  window.addEventListener('yt-navigate-start', (ev) => {
    // encadeamento opcional: o evento às vezes vem com commandMetadata sem webCommandMetadata
    const url = ev.detail?.url || ev.detail?.endpoint?.commandMetadata?.webCommandMetadata?.url;
    const d = url && destino(url);
    if (d) { location.replace(d); }
  });

  // ---------- arrumação de cada página ----------
  function teatro() {
    const flexy = document.querySelector('ytd-watch-flexy:not([hidden])');
    if (!flexy || location.pathname !== '/watch') return true;
    const cheia = document.fullscreenElement || document.webkitFullscreenElement;
    // o player tem que estar dentro da área de cima; o atributo sozinho às vezes fica velho
    const emCima = !!flexy.querySelector('#full-bleed-container #movie_player');
    if (cheia || (flexy.hasAttribute('theater') && emCima)) return true;
    const b = document.querySelector('.ytp-size-button');
    if (b) { b.click(); return flexy.hasAttribute('theater'); }
    return false;
  }
  // o YouTube desliga o teatro sozinho (Esc, sair da tela cheia, live com chat):
  // vigia o ytd-watch-flexy e religa, senão o player desce e sobra um vazio em cima
  let vigiado = null, religando = null;
  function vigiarTeatro() {
    const flexy = document.querySelector('ytd-watch-flexy');
    if (!flexy || flexy === vigiado) return;
    vigiado = flexy;
    new MutationObserver(() => {
      if (location.pathname !== '/watch' || flexy.hasAttribute('theater')) return;
      if (document.fullscreenElement || document.webkitFullscreenElement) return;
      clearTimeout(religando);
      religando = setTimeout(() => { let n = 0; const t = () => { if (!teatro() && n++ < 8) setTimeout(t, 250); }; t(); }, 0);
    }).observe(flexy, { attributes: true, attributeFilter: ['theater', 'fullscreen'] });
  }

  // capas em alta: no Assistir mais tarde o YouTube manda a capa pequena (feita pra lista estreita)
  function capaBoa(img) {
    const m = (img.getAttribute('src') || '').match(/^https:\/\/i\.ytimg\.com\/vi(?:_webp)?\/([\w-]{11})\/(?!hq720)/);
    if (!m || !img.closest('ytd-playlist-video-renderer')) return;
    const id = m[1];
    const baixa = () => { if (img.dataset.telaCapa === 'baixa') return; img.dataset.telaCapa = 'baixa'; img.src = 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg'; };
    // avisos ao lado dos do YouTube, nunca no lugar: ele usa o "carregou" pra mostrar a capa
    if (!img.dataset.telaOuve) {
      img.dataset.telaOuve = '1';
      img.addEventListener('error', baixa);
      // sem a versão em alta, às vezes o YouTube devolve uma imagem cinza de 120 px em vez de erro
      img.addEventListener('load', () => { if (img.naturalWidth && img.naturalWidth < 400 && /hq720/.test(img.src)) baixa(); });
    }
    if (img.dataset.telaCapa !== 'baixa') img.src = 'https://i.ytimg.com/vi/' + id + '/hq720.jpg';
  }
  const olheiroCapas = new MutationObserver((ms) => {
    for (const m of ms) {
      if (m.type === 'attributes' && m.target.tagName === 'IMG') capaBoa(m.target);
      else for (const n of m.addedNodes) if (n.nodeType === 1) {
        if (n.tagName === 'IMG') capaBoa(n); else if (n.querySelectorAll) n.querySelectorAll('ytd-playlist-video-renderer img').forEach(capaBoa);
      }
    }
  });

  // foto do canal nos cartões do Assistir mais tarde: o YouTube não manda nessa página,
  // então busca uma vez por canal e guarda no localStorage
  const AVATARES = 'tela-avatares';
  let avatares = {};
  try { avatares = JSON.parse(localStorage.getItem(AVATARES) || '{}'); } catch (e) {}
  const buscando = {};
  let gravar = null;
  function guardarAvatares() {
    clearTimeout(gravar);
    gravar = setTimeout(() => { try { localStorage.setItem(AVATARES, JSON.stringify(avatares)); } catch (e) {} }, 800);
  }
  let emCurso = 0; const fila = [];
  const vez = () => new Promise((ok) => { if (emCurso < 3) { emCurso++; ok(); } else fila.push(ok); });
  const liberar = () => { const prox = fila.shift(); if (prox) prox(); else emCurso--; };
  async function buscarAvatar(id) {
    if (buscando[id]) return buscando[id];
    buscando[id] = (async () => {
      await vez();
      try {
      const ctx = window.ytcfg && ytcfg.get && ytcfg.get('INNERTUBE_CONTEXT');
      if (!ctx) return null;
      const r = await fetch('/youtubei/v1/browse?prettyPrint=false', {
        method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ context: ctx, browseId: id }),
      });
      const t = await r.text();
      const m = t.match(/"avatar":\{(?:"avatarViewModel":\{"image":\{"sources"|"thumbnails"):\[\{"url":"([^"]+)"/);
      if (!m) return null;
      const url = m[1].replace(/=s\d+-/, '=s88-');
      avatares[id] = url; guardarAvatares();
      return url;
      } finally { liberar(); }
    })().catch(() => null);
    return buscando[id];
  }
  function canalDoCartao(el) {
    const d = el.data || (el.__data && el.__data.data);
    const run = d && d.shortBylineText && d.shortBylineText.runs && d.shortBylineText.runs[0];
    const id = run && run.navigationEndpoint && run.navigationEndpoint.browseEndpoint && run.navigationEndpoint.browseEndpoint.browseId;
    return id && /^UC[\w-]{22}$/.test(id) ? id : null;
  }
  function porAvatares() {
    if (location.pathname !== '/playlist') return;
    document.querySelectorAll('ytd-browse:not([hidden]) ytd-playlist-video-renderer').forEach((el) => {
      const id = canalDoCartao(el);
      const meta = el.querySelector('#meta');
      let a = el.querySelector('a.tela-avatar');
      if (!id || !meta) { if (a) a.remove(); return; }
      if (!a || a.parentElement !== meta) {
        if (a) a.remove();
        a = document.createElement('a'); a.className = 'tela-avatar';
        a.appendChild(document.createElement('img'));
        meta.prepend(a);
      }
      if (a.dataset.canal === id) return;   // o YouTube reaproveita o cartão pra outro vídeo: confere sempre
      a.dataset.canal = id;
      a.href = '/channel/' + id;
      const img = a.firstChild;
      img.removeAttribute('src');
      const usar = (url) => { if (url && a.dataset.canal === id) img.src = url; };
      if (avatares[id]) usar(avatares[id]); else buscarAvatar(id).then(usar);
    });
  }
  // capas em alta e fotos de canal só valem nas playlists: fora delas, nada fica ligado
  let relogioAvatares = null, olhandoCapas = false;
  function ligarPlaylist() {
    const naPlaylist = location.pathname === '/playlist';
    if (naPlaylist && !olhandoCapas) {
      olheiroCapas.observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['src'] });
      olhandoCapas = true;
      document.querySelectorAll('ytd-playlist-video-renderer img').forEach(capaBoa);
      porAvatares();
      relogioAvatares = setInterval(porAvatares, 1200);
    } else if (!naPlaylist && olhandoCapas) {
      olheiroCapas.disconnect(); olhandoCapas = false;
      clearInterval(relogioAvatares); relogioAvatares = null;
    }
  }
  window.addEventListener('yt-navigate-finish', ligarPlaylist);
  document.addEventListener('DOMContentLoaded', ligarPlaylist);

  // ---------- preencher a janela: o player ocupa a janela inteira, com os controles nativos do YouTube ----------
  // Ligado pelo Swift (botão na barra, ⌘⇧C) e automático ao abrir um vídeo. A página avisa o Swift pelo canal "tela".
  const avisar = (msg) => { try { window.webkit.messageHandlers.tela.postMessage(msg); } catch (e) {} };
  let preenchendo = false;

  // proporção REAL do vídeo. O tamanho do próprio <video> (videoWidth/Height) é a verdade da mídia;
  // as variáveis CSS do container quase sempre dizem 16:9 e deixavam tarja em vídeos de outra proporção.
  function proporcaoVideo() {
    const v = document.querySelector('#movie_player video.html5-main-video') || document.querySelector('#movie_player video');
    if (v && v.videoWidth > 0 && v.videoHeight > 0) return [v.videoWidth, v.videoHeight];
    const f = document.querySelector('ytd-watch-flexy');
    if (f) {
      const cs = getComputedStyle(f);
      const w = parseFloat(cs.getPropertyValue('--ytd-watch-flexy-width-ratio'));
      const h = parseFloat(cs.getPropertyValue('--ytd-watch-flexy-height-ratio'));
      if (w > 0 && h > 0) return [w, h];
    }
    return null;
  }
  window.telaProporcaoVideo = proporcaoVideo;
  // avisa o Swift quando a proporção é conhecida ou muda (troca de vídeo, metadados, começou a tocar)
  function avisarProporcao() {
    if (!preenchendo) return;
    const p = proporcaoVideo();
    if (p) avisar({ acao: 'proporcao', w: p[0], h: p[1] });
  }
  // o <video> dispara 'resize' quando o tamanho real fica conhecido/muda, e 'playing' ao tocar:
  // é aí que a janela deve casar com a proporção do vídeo (só no momento de tocar).
  ['loadedmetadata', 'resize', 'playing', 'canplay'].forEach((ev) => {
    document.addEventListener(ev, (e) => {
      if (e.target && e.target.closest && e.target.closest('#movie_player')) setTimeout(avisarProporcao, 60);
    }, true);
  });

  window.telaPreencher = (ligar) => {
    ligar = !!ligar && location.pathname === '/watch';
    if (ligar === preenchendo) return preenchendo;
    preenchendo = ligar;
    if (ligar) {
      html.setAttribute('tela-preencher', '');
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    } else {
      html.removeAttribute('tela-preencher');
    }
    // o player do YouTube recalcula o tamanho do vídeo no resize
    setTimeout(() => window.dispatchEvent(new Event('resize')), 30);
    setTimeout(() => { window.dispatchEvent(new Event('resize')); avisarProporcao(); }, 300);
    return preenchendo;
  };
  // avisa o Swift sobre a página atual: num vídeo preenche a janela (estilo embed), fora dele volta.
  // o YouTube navega por dentro (sem recarregar), então o web.url do WKWebView não é confiável — quem
  // manda é este evento, que conhece o location.pathname real.
  function avisarPagina() {
    const noVideo = location.pathname === '/watch';
    // preenche na HORA (sem esperar a volta do Swift), senão a página inteira do vídeo — com a
    // barra lateral e as recomendações — pisca antes de só o player aparecer.
    if (noVideo && window.telaPreencher) window.telaPreencher(true);
    avisar({ acao: noVideo ? 'abriuVideo' : 'saiuVideo' });
  }
  // ---------- capa do vídeo no lugar do preto ----------
  // Do clique até o primeiro quadro (e durante um anúncio sendo pulado) mostra a capa do vídeo.
  let capa = null, relogioCapa = null, capaDesde = 0, desdePronto = 0;
  const idDoVideo = () => new URLSearchParams(location.search).get('v');
  // o vídeo que está no player (o endereço da página muda antes dele)
  const idNoPlayer = () => { try { return document.getElementById('movie_player').getVideoData().video_id; } catch (e) { return null; } };
  function videoNaTela() {
    const p = document.getElementById('movie_player');
    const v = p && p.querySelector('video');
    if (!v || v.readyState < 2 || !preenchendo) return false;
    if (p.classList.contains('ad-showing')) {
      // a classe fica grudada um tempo depois do anúncio: vale a duração do vídeo de verdade
      let dur = 0;
      try { dur = Number(p.getPlayerResponse().videoDetails.lengthSeconds) || 0; } catch (e) {}
      if (!(dur > 0 && Math.abs(v.duration - dur) < 2)) return false;
    }
    return v.currentTime > 0.04 || v.paused;
  }
  function tirarCapa() {
    clearInterval(relogioCapa); relogioCapa = null;
    if (capa) capa.removeAttribute('visivel');
  }
  function porCapa(id) {
    if (!id) return;
    if (!capa) { capa = document.createElement('div'); capa.id = 'tela-capa'; }
    (document.fullscreenElement || document.webkitFullscreenElement || html).appendChild(capa);
    if (capa.dataset.video !== id) {
      capa.dataset.video = id;
      capa.style.backgroundImage = '';
      const usar = (nome) => { if (capa.dataset.video === id) capa.style.backgroundImage = 'url(https://i.ytimg.com/vi/' + id + '/' + nome + '.jpg)'; };
      const img = new Image();
      // sem a versão grande o YouTube devolve uma imagem cinza de 120 px
      img.onload = () => usar(img.naturalWidth > 400 ? 'hq720' : 'hqdefault');
      img.onerror = () => usar('hqdefault');
      img.src = 'https://i.ytimg.com/vi/' + id + '/hq720.jpg';
    }
    if (relogioCapa) return;
    capaDesde = Date.now(); desdePronto = 0;
    capa.setAttribute('visivel', '');
    relogioCapa = setInterval(() => {
      const ha = Date.now() - capaDesde;
      const erro = document.querySelector('#movie_player .ytp-error');
      // saiu do vídeo, deu erro ou demorou demais: nunca deixa a capa presa por cima
      const desistir = ha > 25000 || (ha > 1500 && (location.pathname !== '/watch' || (erro && erro.offsetParent !== null)));
      const pronto = () => idNoPlayer() === capa.dataset.video && videoNaTela();
      if (desistir) { tirarCapa(); return; }
      if (ha < 120 || !pronto()) { desdePronto = 0; return; }
      // só sai depois de um quadro do vídeo ser desenhado de verdade (400 ms é a reserva, pra vídeo pausado)
      if (!desdePronto) {
        desdePronto = Date.now();
        const v = document.querySelector('#movie_player video');
        if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(() => { if (relogioCapa && pronto()) tirarCapa(); });
      } else if (Date.now() - desdePronto > 400) tirarCapa();
    }, 40);
  }
  window.telaCobrir = () => { if (location.pathname === '/watch') porCapa(idDoVideo()); };
  window.telaCobrir();   // página aberta direto num vídeo

  // no clique: capa na hora e, assim que o endereço vira /watch, já preenche. Esperar o
  // yt-navigate-finish deixava a página inteira do vídeo aparecer por 0,5 a 1 s.
  window.addEventListener('yt-navigate-start', (ev) => {
    const url = ev.detail?.url || ev.detail?.endpoint?.commandMetadata?.webCommandMetadata?.url;
    let u; try { u = new URL(url, location.href); } catch (e) { return; }
    if (!url || u.pathname !== '/watch') { tirarCapa(); return; }
    const id = u.searchParams.get('v');
    if (id === idNoPlayer() && videoNaTela()) return;   // já é o vídeo que está tocando
    tirarCapa();
    porCapa(id);
    let n = 0;
    const esperar = setInterval(() => {
      if (location.pathname === '/watch') { clearInterval(esperar); avisarPagina(); }
      else if (++n > 150) clearInterval(esperar);
    }, 20);
  });
  window.addEventListener('yt-navigate-finish', () => {
    avisarPagina();
    if (location.pathname === '/watch') setTimeout(avisarProporcao, 400);
  });
  // avisa o Swift quando o PiP sai (inclusive fechado no próprio player flutuante), pra ele restaurar
  // a janela minimizada. 'webkitpresentationmodechanged' cobre o WebKit; os outros dois a API padrão.
  const avisarPIP = (modo) => avisar({ acao: 'pip', modo: modo });
  document.addEventListener('webkitpresentationmodechanged', (e) => {
    const v = e.target;
    if (v && v.closest && v.closest('#movie_player')) avisarPIP(v.webkitPresentationMode);
  }, true);
  document.addEventListener('leavepictureinpicture', (e) => {
    if (e.target && e.target.closest && e.target.closest('#movie_player')) avisarPIP('inline');
  }, true);
  document.addEventListener('enterpictureinpicture', (e) => {
    if (e.target && e.target.closest && e.target.closest('#movie_player')) avisarPIP('picture-in-picture');
  }, true);
  // ESC no modo preencher: volta pra home da aba. Capturado antes do YouTube (senão ele pisca a página
  // completa). Com um menu do player aberto, ou em tela cheia, o ESC segue o caminho normal e só fecha.
  const menuDoPlayerAberto = () => Array.from(document.querySelectorAll('#movie_player .ytp-popup'))
    .some((m) => !m.classList.contains('ytp-tooltip') && m.offsetParent !== null && getComputedStyle(m).opacity !== '0');
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' && e.keyCode !== 27) return;
    if (!preenchendo || document.fullscreenElement || document.webkitFullscreenElement || menuDoPlayerAberto()) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!e.repeat) avisar({ acao: 'voltarInicio' });
  }, true);

  function mostrarAviso(texto) {
    if (!avisoCurtida) {
      avisoCurtida = document.createElement('div');
      avisoCurtida.style.cssText = 'position:fixed;left:50%;top:32px;transform:translateX(-50%);z-index:2300;'
        + 'padding:10px 18px;border-radius:999px;background:rgba(20,20,24,.72);color:#fff;font:600 14px -apple-system;'
        + '-webkit-backdrop-filter:blur(20px);pointer-events:none;transition:opacity .25s';
    }
    avisoCurtida.textContent = texto;
    document.body.appendChild(avisoCurtida);
    avisoCurtida.style.opacity = '1';
    clearTimeout(relogioCurtida);
    relogioCurtida = setTimeout(() => { avisoCurtida.style.opacity = '0'; }, 1600);
  }

  // ⌘L (menu do app): curte ou descurte o vídeo pelo botão da própria página
  let avisoCurtida = null, relogioCurtida = null;
  window.telaCurtir = (curtiu, desfez) => {
    if (location.pathname !== '/watch') return false;
    const botao = document.querySelector('ytd-watch-metadata like-button-view-model button, #segmented-like-button button');
    if (!botao) return false;
    const estava = botao.getAttribute('aria-pressed') === 'true';
    botao.click();
    mostrarAviso(estava ? desfez : '👍 ' + curtiu);
    return true;
  };

  // ---------- Inscrições: no menu ⋮ do vídeo, "Cancelar inscrição" no lugar de "Ocultar" ----------
  const CARTOES = 'ytd-rich-item-renderer, ytd-video-renderer, ytd-grid-video-renderer';
  const ITEM_OCULTAR = /^(hide|ocultar)$/i;
  const LINK_CANAL = 'a[href^="/@"], a[href^="/channel/"]';
  let relogioMenu = null;

  function desfazerTrocaDoMenu() {
    clearInterval(relogioMenu);
    document.querySelectorAll('.tela-desinscrever').forEach((n) => n.remove());
    document.querySelectorAll('[data-tela-oculto]').forEach((n) => { n.style.display = ''; delete n.dataset.telaOculto; });
  }

  // assinatura que o próprio site usa nas chamadas autenticadas (cookie SAPISID + hora + origem)
  async function cabecalhosDaConta() {
    const sapisid = (document.cookie.match(/(?:^|; )(?:SAPISID|__Secure-3PAPISID)=([^;]+)/) || [])[1];
    if (!sapisid) return null;
    const hora = Math.floor(Date.now() / 1000);
    const bytes = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(hora + ' ' + sapisid + ' ' + location.origin));
    const hash = Array.from(new Uint8Array(bytes)).map((b) => b.toString(16).padStart(2, '0')).join('');
    const h = {
      'Content-Type': 'application/json', Authorization: 'SAPISIDHASH ' + hora + '_' + hash,
      'X-Origin': location.origin, 'X-Goog-AuthUser': String(ytcfg.get('SESSION_INDEX') || 0),
    };
    const pagina = ytcfg.get('DELEGATED_SESSION_ID');   // canal de marca: age como ele, não como a conta
    if (pagina) h['X-Goog-PageId'] = pagina;
    return h;
  }

  async function idDoCanal(href, context) {
    const direto = href.match(/^\/channel\/(UC[\w-]{22})/);
    if (direto) return direto[1];
    const r = await fetch('/youtubei/v1/navigation/resolve_url?prettyPrint=false', {
      method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ context, url: location.origin + href }),
    });
    const j = await r.json();
    const id = j.endpoint && j.endpoint.browseEndpoint && j.endpoint.browseEndpoint.browseId;
    return /^UC[\w-]{22}$/.test(id || '') ? id : null;
  }

  async function desinscrever(href) {
    try {
      const context = window.ytcfg && ytcfg.get('INNERTUBE_CONTEXT');
      const headers = context && await cabecalhosDaConta();
      const id = headers && await idDoCanal(href, context);
      if (!id) return false;
      const r = await fetch('/youtubei/v1/subscription/unsubscribe?prettyPrint=false', {
        method: 'POST', credentials: 'include', headers, body: JSON.stringify({ context, channelIds: [id] }),
      });
      return r.ok;
    } catch (e) { return false; }
  }

  // o item novo é uma cópia do "Ocultar" (mesmo visual), com outro texto e ícone
  function trocarOcultar(item, href, nome) {
    const miolo = item.firstElementChild;
    if (!miolo) return;
    const novo = document.createElement('div');
    novo.className = item.className + ' tela-desinscrever';
    novo.setAttribute('role', 'menuitem');
    novo.appendChild(miolo.cloneNode(true));
    const passos = document.createTreeWalker(novo, NodeFilter.SHOW_TEXT);
    let rotulo = null;
    while (passos.nextNode()) if (ITEM_OCULTAR.test(passos.currentNode.textContent.trim())) rotulo = passos.currentNode;
    if (!rotulo) return;
    rotulo.textContent = textos.desinscrever;
    // o mesmo ícone do "Ocultar", desenhado aqui: o original às vezes ainda não apareceu na hora da cópia
    const caixa = novo.querySelector('.yt-icon-shape') || novo.querySelector('.ytListItemViewModelImage');
    if (caixa) {
      const NS = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('width', '24');
      svg.setAttribute('height', '24');
      svg.setAttribute('fill', 'currentColor');
      const traco = document.createElementNS(NS, 'path');
      traco.setAttribute('d', 'M12 2a10 10 0 100 20 10 10 0 000-20Zm0 2c1.85 0 3.55.63 4.9 1.69L5.69 16.9A8 8 0 0112 4Zm0 16a7.96 7.96 0 01-4.9-1.69L18.31 7.1A8 8 0 0112 20Z');
      svg.appendChild(traco);
      caixa.replaceChildren(svg);
    }
    novo.addEventListener('click', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      // só fecha: o "Ocultar" volta no próximo clique (devolver agora o mostraria com o menu ainda aberto)
      const janela = novo.closest('tp-yt-iron-dropdown');
      if (janela && janela.close) janela.close(); else document.body.click();
      const ok = await desinscrever(href);
      mostrarAviso(ok ? textos.desinscrito + ' ' + nome : textos.falhou);
      if (!ok) return;
      document.querySelectorAll(CARTOES).forEach((c) => {
        if (Array.from(c.querySelectorAll(LINK_CANAL)).some((a) => a.getAttribute('href') === href)) c.style.display = 'none';
      });
    });
    item.style.display = 'none';
    item.dataset.telaOculto = '1';
    item.after(novo);
  }

  // o menu é um só e é reaproveitado: a cada clique desfaz a troca e, se veio de um vídeo, refaz
  window.addEventListener('click', (e) => {
    if (!e.target.closest || e.target.closest('.tela-desinscrever')) return;
    desfazerTrocaDoMenu();
    if (location.pathname !== '/feed/subscriptions') return;
    const botao = e.target.closest('button');
    const cartao = botao && botao.closest(CARTOES);
    if (!cartao) return;
    const link = Array.from(cartao.querySelectorAll(LINK_CANAL)).find((a) => a.textContent.trim());
    if (!link) return;
    let n = 0;
    relogioMenu = setInterval(() => {
      const item = Array.from(document.querySelectorAll('ytd-popup-container yt-list-item-view-model'))
        .find((i) => i.offsetParent !== null && ITEM_OCULTAR.test(i.textContent.trim()));
      if (item) { clearInterval(relogioMenu); trocarOcultar(item, link.getAttribute('href'), link.textContent.trim()); }
      else if (++n > 40) clearInterval(relogioMenu);
    }, 40);
  }, true);

  // mouse fora da janela: o estilo.css esconde os controles do player (senão ficam presos na tela)
  const raiz = document.documentElement;
  raiz.addEventListener('mouseleave', () => raiz.setAttribute('tela-mouse-fora', ''));
  window.addEventListener('mousemove', () => raiz.removeAttribute('tela-mouse-fora'), { passive: true });

  // carga inicial / recarga: o yt-navigate-finish pode não disparar, então avisa também aqui
  if (document.readyState === 'complete' || document.readyState === 'interactive') setTimeout(avisarPagina, 300);
  else document.addEventListener('DOMContentLoaded', () => setTimeout(avisarPagina, 300));
  window.addEventListener('load', () => setTimeout(avisarPagina, 300));

  // brilho colorido no hover: o YouTube escreve no cartão uma cor tirada da capa (pra pintar o fundo,
  // que o estilo anula). Aqui a cor vai pra --tela-brilho, e a sombra da capa usa ela.
  // O filtro de atributo faz o olheiro só acordar quando um cartão entra ou sai do hover.
  // o YouTube escreve a cor no cartão um instante depois do mouse entrar (por atributo ou classe,
  // conforme a versão), então lê quando o mouse entra no cartão, sem olheiro na página toda
  function lerBrilho(el) {
    const c = (el.style.backgroundColor || '').match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    if (c) el.style.setProperty('--tela-brilho', c[1] + ',' + c[2] + ',' + c[3]);
    return !!c;
  }
  let cartaoAtual = null;
  document.addEventListener('mouseover', (e) => {
    const el = e.target.closest && e.target.closest('ytd-rich-item-renderer');
    if (!el || el === cartaoAtual) return;
    cartaoAtual = el;
    if (!lerBrilho(el)) [80, 250, 600].forEach((t) => setTimeout(() => { if (cartaoAtual === el) lerBrilho(el); }, t));
  }, { passive: true, capture: true });

  // ---------- troca de aba por dentro do site (sem recarregar o YouTube inteiro) ----------
  // As abas da barra chamam telaNavegar(caminho). Ele pede a troca pro próprio YouTube, do mesmo jeito
  // que um clique num link do site, e espera o endereço mudar. Se não mudar em 2,5 s, devolve false
  // e o Swift recarrega a página como antes.
  const PAGINAS = {
    '/feed/subscriptions': { id: 'FEsubscriptions', tipo: 'WEB_PAGE_TYPE_BROWSE' },
    '/': { id: 'FEwhat_to_watch', tipo: 'WEB_PAGE_TYPE_BROWSE' },
    '/playlist?list=WL': { id: 'VLWL', tipo: 'WEB_PAGE_TYPE_PLAYLIST' },
    '/feed/history': { id: 'FEhistory', tipo: 'WEB_PAGE_TYPE_BROWSE' },
    '/feed/playlists': { id: 'FEplaylist_aggregation', tipo: 'WEB_PAGE_TYPE_BROWSE' },
    '/feed/channels': { id: 'FEchannels', tipo: 'WEB_PAGE_TYPE_CHANNELS' },
  };
  const aqui = () => location.pathname + location.search;
  // lembra a altura de rolagem de cada página de navegação, pra poder voltar pra onde o usuário estava
  const scrollSalvo = {};
  let relScroll;
  // o botão "voltar ao topo" (nativo) só aparece depois de rolar um pouco; avisa o Swift ao cruzar o limiar
  const LIMIAR_TOPO = 300;
  let topoVisivel = false;
  function avaliarTopo() {
    const mostrar = !!PAGINAS[aqui()] && window.scrollY > LIMIAR_TOPO;
    if (mostrar !== topoVisivel) { topoVisivel = mostrar; avisar({ acao: 'botaoTopo', mostrar }); }
  }
  window.telaAvaliarTopo = avaliarTopo;
  window.addEventListener('scroll', () => {
    const c = aqui();
    if (PAGINAS[c]) { clearTimeout(relScroll); relScroll = setTimeout(() => { scrollSalvo[c] = window.scrollY; }, 150); }
    avaliarTopo();
  }, { passive: true });

  // ---------- rolagem suave (só roda do mouse; trackpad já tem inércia do macOS) ----------
  // Intercepta a roda e anima o scroll da página com easing. Respeita reduce-motion, áreas
  // internas roláveis (comentários, menus) e não mexe no trackpad.
  (function rolagemSuave() {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const SUAVIDADE = 0.16;   // 0–1: menor = mais longo/suave
    const PASSO = 1.0;        // multiplicador da distância por "tiquinho" da roda
    let alvo = null, animando = false, quadro = 0;

    const rolavel = (el) => {
      for (let n = el; n && n !== document.body && n.nodeType === 1; n = n.parentNode) {
        const s = getComputedStyle(n);
        if (/(auto|scroll)/.test(s.overflowY) && n.scrollHeight > n.clientHeight + 1) return true;
      }
      return false;
    };
    const maxScroll = () => (document.scrollingElement || document.documentElement).scrollHeight - window.innerHeight;
    let ultimoY = null;   // o scrollY que NÓS escrevemos no último frame
    // cancela o quadro já agendado: sem isso ele rodava com alvo vazio (= 0) e puxava a página pro topo
    const parar = () => { cancelAnimationFrame(quadro); animando = false; alvo = null; ultimoY = null; };
    const passo = () => {
      const atual = window.scrollY;
      // algo de fora mexeu na rolagem (YouTube carregando mais itens, restauração, trackpad):
      // aborta em vez de puxar de volta pro alvo antigo — era o "trava e volta pro topo".
      if (ultimoY != null && Math.abs(atual - ultimoY) > 4) { parar(); return; }
      // o conteúdo pode ter encolhido desde o último tiquinho: não deixa o alvo passar do fim
      if (alvo > maxScroll()) alvo = maxScroll();
      const d = alvo - atual;
      if (Math.abs(d) < 0.5) { window.scrollTo(0, alvo); parar(); return; }
      window.scrollTo(0, atual + d * SUAVIDADE);
      ultimoY = window.scrollY;
      quadro = requestAnimationFrame(passo);
    };
    window.addEventListener('wheel', (e) => {
      if (e.ctrlKey || e.defaultPrevented) return;                 // zoom/gestos: deixa nativo
      // trackpad: deltas pequenos/fracionários e em rajada → deixa nativo (já tem inércia)
      const roda = e.deltaMode !== 0 || (Math.abs(e.deltaY) >= 48 && Number.isInteger(e.deltaY));
      if (!roda || e.deltaY === 0) { parar(); return; }
      if (rolavel(e.target)) return;                                // comentários/menus rolam nativo
      e.preventDefault();
      const base = animando && alvo != null ? alvo : window.scrollY;
      alvo = Math.max(0, Math.min(maxScroll(), base + e.deltaY * PASSO));
      ultimoY = null;   // começo de um novo gesto: não confunde com rolagem de fora
      if (!animando) { animando = true; quadro = requestAnimationFrame(passo); }
    }, { passive: false });
  })();

  window.telaNavegar = (caminho) => new Promise((pronto) => {
    const p = PAGINAS[caminho];
    const app = document.querySelector('ytd-app');
    if (!p || !app) return pronto(false);
    // clicou na aba em que já está: volta pro topo, como nos apps da Apple
    if (aqui() === caminho) { window.scrollTo({ top: 0, behavior: 'smooth' }); return pronto(true); }

    // navega "fresco" pedindo a troca pro próprio YouTube (igual a um clique num link do site)
    const navegarFresco = () => {
      const endpoint = {
        commandMetadata: { webCommandMetadata: { url: caminho, webPageType: p.tipo, rootVe: 0 } },
        browseEndpoint: { browseId: p.id },
      };
      try {
        app.dispatchEvent(new CustomEvent('yt-navigate', { bubbles: true, composed: true, detail: { endpoint } }));
      } catch (e) { return pronto(false); }
      const inicio = Date.now();
      const olhar = setInterval(() => {
        if (aqui() === caminho) {
          clearInterval(olhar);
          const y = scrollSalvo[caminho];
          if (y) setTimeout(() => window.scrollTo(0, y), 120);  // restaura a altura aproximada
          pronto(true);
        } else if (Date.now() - inicio > 2500) { clearInterval(olhar); pronto(false); }
      }, 50);
    };

    // saindo de um vídeo: tenta voltar pelo histórico (o YouTube restaura a rolagem exata da home);
    // se não cair na aba pedida (ex.: vídeos em sequência), navega fresco e restaura a altura salva
    if (location.pathname === '/watch') {
      history.back();
      const inicio = Date.now();
      const olhar = setInterval(() => {
        if (aqui() === caminho) { clearInterval(olhar); pronto(true); }
        else if (location.pathname !== '/watch' || Date.now() - inicio > 1200) { clearInterval(olhar); navegarFresco(); }
      }, 50);
      return;
    }
    navegarFresco();
  });

  // tela cheia do player: o navegador avisa quando entra e sai; o estilo usa html[tela-tela-cheia].
  // (dentro do app o YouTube não marca o ytd-watch-flexy com fullscreen, então não dá pra depender dele)
  function marcarTelaCheia() {
    const el = document.fullscreenElement || document.webkitFullscreenElement;
    if (el) html.setAttribute('tela-tela-cheia', ''); else html.removeAttribute('tela-tela-cheia');
    // pra conferir depois qual elemento foi pra tela cheia (modo de teste)
    window.__telaTelaCheia = el ? (el.tagName.toLowerCase() + (el.id ? '#' + el.id : '')) : null;
    setTimeout(() => window.dispatchEvent(new Event('resize')), 50);
  }
  document.addEventListener('fullscreenchange', marcarTelaCheia);
  document.addEventListener('webkitfullscreenchange', marcarTelaCheia);

  // ---------- idioma dos textos que o Vido põe na página ----------
  // O Swift entrega TELA_TEXTOS (Textos.swift) no idioma escolhido; telaIdioma() troca na hora.
  let textos = (typeof TELA_TEXTOS === 'object' && TELA_TEXTOS) || {};
  function aplicarTextos() {
    let st = document.getElementById('tela-textos');
    if (!st) { st = document.createElement('style'); st.id = 'tela-textos'; (document.head || html).appendChild(st); }
    st.textContent = ':root{--tela-a-seguir:' + JSON.stringify(textos.aSeguir || 'A seguir') + '}';
  }
  aplicarTextos();
  document.addEventListener('DOMContentLoaded', aplicarTextos);
  window.telaIdioma = (t) => { textos = t || {}; aplicarTextos(); };

  function arrumar() {
    porEstilo();
    let n = 0;
    const tentar = () => { vigiarTeatro(); if (!teatro() && n++ < 20) setTimeout(tentar, 250); };
    tentar();
  }
  // ao sair da tela cheia do player, confere de novo se o teatro continua
  const aoSairDaTelaCheia = () => { if (!(document.fullscreenElement || document.webkitFullscreenElement)) setTimeout(arrumar, 150); };
  document.addEventListener('fullscreenchange', aoSairDaTelaCheia);
  document.addEventListener('webkitfullscreenchange', aoSairDaTelaCheia);
  // ---------- qualidade: a mais alta, se a conexão aguentar (50 Mbps ou mais) ----------
  // O WebKit não tem navigator.connection; a velocidade é medida pelos próprios pedaços de vídeo
  // que o YouTube baixa (googlevideo.com), pela Resource Timing. Pedaço pequeno não serve
  // (o tempo é quase só latência), por isso só conta acima de 300 KB.
  const LIMITE_MBPS = 50;
  // fonte principal: a velocidade que o próprio player mede ("Connection Speed" das Estatísticas para nerds)
  function mbpsDoPlayer() {
    const p = document.getElementById('movie_player');
    try {
      const st = p && p.getStatsForNerds && p.getStatsForNerds();
      const kbps = st && parseFloat(String(st.bandwidth_kbps || '').replace(/[^\d.]/g, ''));
      return kbps > 0 ? kbps / 1000 : null;
    } catch (e) { return null; }
  }
  function medirMbps() {
    const doPlayer = mbpsDoPlayer();
    if (doPlayer) return doPlayer;
    const amostras = performance.getEntriesByType('resource')
      .filter((r) => r.name.indexOf('googlevideo.com/videoplayback') !== -1 && r.transferSize > 300000 && r.responseEnd > r.responseStart)
      .slice(-12)
      .map((r) => (r.transferSize * 8) / ((r.responseEnd - r.requestStart) / 1000) / 1e6);
    if (amostras.length < 3) return null;
    amostras.sort((x, y) => x - y);
    // percentil 75: o começo da conexão (TCP ainda acelerando) puxa a média pra baixo
    const mbps = amostras[Math.floor(amostras.length * 0.75)];
    return mbps;
  }
  performance.setResourceTimingBufferSize && performance.setResourceTimingBufferSize(1000);

  // A qualidade é escolhida ANTES de o vídeo carregar, pela preferência que o próprio player lê ao
  // nascer. Trocar com o vídeo já tocando esvazia e recarrega tudo (tela preta e volta pro 0:00).
  // Começa sempre na máxima. A velocidade medida sozinha não serve pra baixar: numa transmissão ao vivo os
  // dados chegam no ritmo dela e uma conexão de 476 Mbps "mede" 8. Só baixa se o vídeo travar de verdade
  // com a conexão abaixo de LIMITE_MBPS, e depois de 10 min tenta a máxima de novo.
  const PREF_QUALIDADE = 'yt-player-quality';
  const LENTA_DESDE = 'vido-lenta-desde';
  const conexaoLenta = () => { try { return Date.now() - (+localStorage.getItem(LENTA_DESDE) || 0) < 600000; } catch (e) { return false; } };
  function gravarPreferencia() {
    try {
      if (conexaoLenta()) { localStorage.removeItem(PREF_QUALIDADE); return; }
      const agora = Date.now();
      localStorage.setItem(PREF_QUALIDADE, JSON.stringify({
        data: JSON.stringify({ quality: 4320, previousQuality: 4320 }), expiration: agora + 31536e6, creation: agora,
      }));
    } catch (e) {}
  }
  gravarPreferencia();
  window.addEventListener('yt-navigate-start', gravarPreferencia);
  let travadas = 0, semContarAte = 0;
  const doPlayer = (e) => e.target && e.target.closest && e.target.closest('#movie_player');
  // começo do vídeo e salto na linha do tempo carregam mesmo: não são travada
  document.addEventListener('loadeddata', (e) => { if (doPlayer(e)) { travadas = 0; semContarAte = Date.now() + 4000; } }, true);
  document.addEventListener('seeking', (e) => { if (doPlayer(e)) semContarAte = Date.now() + 4000; }, true);
  document.addEventListener('waiting', (e) => {
    const p = doPlayer(e), v = e.target;
    if (!p || Date.now() < semContarAte || p.classList.contains('ad-showing') || conexaoLenta()) return;
    setTimeout(() => {
      if (v.readyState > 2 || v.paused || Date.now() < semContarAte) return;   // voltou logo
      try { if (p.getVideoData().isLive) return; } catch (err) {}
      const mbps = medirMbps();
      if (++travadas < 2 || mbps == null || mbps >= LIMITE_MBPS) return;
      try { localStorage.setItem(LENTA_DESDE, String(Date.now())); } catch (err) {}
      gravarPreferencia();
      try { p.setPlaybackQualityRange('auto', 'auto'); } catch (err) {}
    }, 700);
  }, true);

  // ---------- vigia de player travado (0:00 / 0:00, sem duração) ----------
  // Às vezes, ao abrir um vídeo ou passar pro próximo, o player fica parado sem carregar nada.
  // Se em 6 s o vídeo não tiver duração, destrava em degraus: play -> recarregar o vídeo -> recarregar a página.
  // Não mexe se tiver anúncio, se o vídeo já tocou ou se a aba estiver escondida.
  let vigiaPlayer = null;
  function vigiarPlayer() {
    clearTimeout(vigiaPlayer);
    if (location.pathname !== '/watch') return;
    const id = new URLSearchParams(location.search).get('v');
    let degrau = 0;
    const checar = () => {
      if (location.pathname !== '/watch' || new URLSearchParams(location.search).get('v') !== id) return;
      if (document.hidden) { vigiaPlayer = setTimeout(checar, 2000); return; }
      const p = document.getElementById('movie_player');
      const v = p && p.querySelector('video');
      if (p && p.classList.contains('ad-showing')) { vigiaPlayer = setTimeout(checar, 3000); return; }
      const carregou = v && isFinite(v.duration) && v.duration > 0;
      if (carregou) return;
      degrau++;
      try {
        if (degrau === 1 && p && p.playVideo) p.playVideo();
        else if (degrau === 2 && p && p.loadVideoById && id) p.loadVideoById(id, 0);
        else if (degrau >= 3) { location.reload(); return; }
      } catch (e) {}
      vigiaPlayer = setTimeout(checar, 5000);
    };
    vigiaPlayer = setTimeout(checar, 6000);
  }
  window.addEventListener('yt-navigate-finish', vigiarPlayer);
  document.addEventListener('DOMContentLoaded', vigiarPlayer);
  // próximo vídeo da fila: o <video> recomeça (emptied) sem a página mudar de endereço
  document.addEventListener('emptied', (e) => { if (e.target && e.target.closest && e.target.closest('#movie_player')) vigiarPlayer(); }, true);
  window.addEventListener('yt-navigate-finish', arrumar);
  document.addEventListener('DOMContentLoaded', arrumar);
})();
