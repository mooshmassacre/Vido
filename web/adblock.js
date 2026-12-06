// BrisaAd — bloqueador de anúncios do YouTube (v3)
// Injetado no atDocumentStart. Duas camadas:
//   1) limpa os anúncios da resposta do player (não deixa o anúncio nem ser servido)
//   2) se algum escapar, pula o vídeo do anúncio na hora
// Intercepta XHR/fetch/beacon, sobrescreve funções do player e limpa o DOM.
(() => {
  // === 0. Limpar a resposta do player ANTES do YouTube usar ===
  // O anúncio de vídeo vem descrito em adPlacements/playerAds/adSlots dentro de
  // ytInitialPlayerResponse (carga inicial) e das respostas de /youtubei/v1/player
  // (navegação SPA). Removendo esses campos o player já nasce sem anúncio — sem
  // o flash de "anúncio apareceu e foi pulado".
  if (!window.__brisaLimpo) {
    window.__brisaLimpo = true;
    const CAMPOS_AD = [
      'adPlacements', 'playerAds', 'adSlots', 'adBreakHeartbeatParams',
      'adBreakParams', 'playerAdParams', 'adParams', 'adSignalsInfo',
    ];
    const limparAds = (raiz, nivel) => {
      if (!raiz || typeof raiz !== 'object' || (nivel || 0) > 6) return raiz;
      try {
        for (let i = 0; i < CAMPOS_AD.length; i++) delete raiz[CAMPOS_AD[i]];
        if (raiz.playerResponse) limparAds(raiz.playerResponse, (nivel || 0) + 1);
        if (raiz.playerConfig) limparAds(raiz.playerConfig, (nivel || 0) + 1);
      } catch (e) {}
      return raiz;
    };
    // carga inicial: ytInitialPlayerResponse = {...}
    let valorInicial;
    try {
      Object.defineProperty(window, 'ytInitialPlayerResponse', {
        configurable: true,
        get() { return valorInicial; },
        set(v) { valorInicial = limparAds(v, 0); },
      });
    } catch (e) {}
    // navegação SPA por fetch
    const fetchOriginal = window.fetch;
    if (fetchOriginal) {
      window.fetch = function(...args) {
        const url = typeof args[0] === 'string' ? args[0] : (args[0] && args[0].url) || '';
        const p = fetchOriginal.apply(this, args);
        if (url.indexOf('/youtubei/v1/player') === -1) return p;
        return p.then((resp) => resp.clone().json().then((j) => {
          limparAds(j, 0);
          const h = new Headers(resp.headers);
          h.delete('content-length');
          return new Response(JSON.stringify(j), { status: resp.status, statusText: resp.statusText, headers: h });
        }).catch(() => resp));
      };
    }
    // navegação SPA por XHR
    const XHR = window.XMLHttpRequest;
    if (XHR) {
      const abrirOriginal = XHR.prototype.open;
      const enviarOriginal = XHR.prototype.send;
      XHR.prototype.open = function(m, u) {
        this.__brisaPlayer = String(u).indexOf('/youtubei/v1/player') !== -1;
        return abrirOriginal.apply(this, arguments);
      };
      XHR.prototype.send = function() {
        if (this.__brisaPlayer) {
          this.addEventListener('load', function() {
            try {
              if (!this.responseType || this.responseType === 'text') {
                const txt = JSON.stringify(limparAds(JSON.parse(this.responseText), 0));
                Object.defineProperty(this, 'responseText', { value: txt, configurable: true });
                Object.defineProperty(this, 'response', { value: txt, configurable: true });
              } else if (this.responseType === 'json') {
                const j = limparAds(this.response, 0);
                Object.defineProperty(this, 'response', { value: j, configurable: true });
                Object.defineProperty(this, 'responseText', { value: JSON.stringify(j), configurable: true });
              }
            } catch (e) {}
          }, { once: true });
        }
        return enviarOriginal.apply(this, arguments);
      };
    }
  }

  // o YouTube Music tem DOM próprio; o bloqueador (e o CSS) não deve mexer nele
  if (location.hostname === 'music.youtube.com') return;
  if (window.__brisaAd) return;
  window.__brisaAd = true;

  // === 1. CSS mínimo e eficiente ===
  const REGEX_ADS = [
    'ytd-display-ad-renderer',
    '#video-ads', '#ad-placement', 'ytd-ad-overlay-renderer',
    'ytd-promoted-sparkles-web-renderer', 'ytd-promo-renderer',
    'ytd-conversation-card-renderer', 'ytd-merch-shelf-renderer',
    'ytd-mealbar-promo-renderer', 'ytd-statement-banner-renderer',
    'ytd-banner-promo-renderer', 'ytd-companion-slot-renderer',
    'ytd-product-carousel-renderer', 'ytd-playlist-lockup-renderer[is-promoted]',
    'ytd-compact-video-renderer[is-promoted]', 'ytd-search-pyv-adapter-renderer',
    'ytd-bumper-renderer', 'ytd-guide-entry-renderer[is-sponsored]',
    'ytd-watch-selling-now-renderer', 'ytd-shelf-renderer[is-promoted]',
    '#fullscreen-ad-overlay', '.ytp-ad-overlay-container', '.ytp-ad-overlay-interstitial',
    '.ytp-ad-preview', '.ytp-ad-preview-text', '.ytp-ad-logo-message',
    '.ytp-ad-text', '.ytp-ad-report', '.ytp-ad-dialog', '.yt-ad-tag',
    '.yt-ad-report-button', '.show-and-seek-ad-container',
    '.ytp-ad-progress', '.ytp-ad-progress-attended', '.ytp-ad-progress-hover',
    '.ytp-cards-teaser', '.ytp-sponsor-card', '.ytp-info-card',
    '.ytp-paid-content-overlay', 'ytd-creator-match-renderer',
    'ytd-shorts-ad-renderer',
  ];
  // CSS compacto: uma regra por linha, sem propriedades extras
  const AD_CSS = REGEX_ADS.map(s => s + '{display:none!important;visibility:hidden!important;opacity:0!important;height:0!important;overflow:hidden!important;padding:0!important;margin:0!important;border:0!important}').join('\n')
    // reserva: se um anúncio escapar da limpeza da resposta, esconde o quadro dele
    // até o pulo acontecer (evita o "flash" do anúncio)
    + '\nhtml[brisa-anuncio] #movie_player video{opacity:0!important}'
    // esconde o anúncio inteiro (vídeo, imagem, textos) no instante em que o player vira ad-showing,
    // sem esperar o laço. opacity (e não display) pra o botão Pular continuar clicável pelo clique nativo.
    // html[brisa-anuncio-mostrar] desliga isso se o anúncio não sair em 20 s (nunca fica tela preta).
    + '\nhtml:not([brisa-anuncio-mostrar]) #movie_player.ad-showing video,'
    + 'html:not([brisa-anuncio-mostrar]) #movie_player.ad-showing .ytp-ad-module,'
    + 'html:not([brisa-anuncio-mostrar]) #movie_player.ad-showing [class*="ytp-ad-"],'
    + 'html:not([brisa-anuncio-mostrar]) #movie_player.ad-showing [class*="ad-player-overlay"]{opacity:0!important}'
    + '\nhtml:not([brisa-anuncio-mostrar]) #movie_player.ad-showing{background:#000!important}';
  const estiloAd = document.createElement('style');
  estiloAd.id = 'brisa-ad-style';
  estiloAd.textContent = AD_CSS;
  (document.head || document.documentElement).appendChild(estiloAd);

  // === 2-4. Bloqueio de rede (XHR, fetch e beacon) ===
  // A lista fica no escopo do IIFE: antes ela estava dentro do open() do XHR e
  // o fetch/sendBeacon referenciavam uma variável inexistente (ReferenceError),
  // o que derrubava todos os fetch da página.
  const BLOQUEIOS = [
    'youtubei/v1/engagebolt','youtubei/v1/sponsor','/api/stats/ads','/api/ads',
    'doubleclick','googleads','googlesyndication','adservice',
    'youtubei/v1/playback/check_ad','youtubei/v1/annotate','/get_video_info',
    'google-analytics','/api/collaboration','/youtubei/v1/creator_club',
  ];
  function ehBloqueado(url) {
    return typeof url === 'string' && BLOQUEIOS.some(b => url.indexOf(b) !== -1);
  }

  const origXHROpen = XMLHttpRequest.prototype.open;
  const origXHRSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function(method, url) {
    this.__brisaBloqueado = ehBloqueado(url);
    return origXHROpen.apply(this, arguments);
  };
  XMLHttpRequest.prototype.send = function() {
    // abortar no send (estado OPENED) evita o InvalidStateError de abortar no open
    if (this.__brisaBloqueado) {
      try { this.abort(); } catch (e) {}
      return;
    }
    return origXHRSend.apply(this, arguments);
  };

  const origFetch = window.fetch;
  if (origFetch) {
    window.fetch = function(...args) {
      const url = typeof args[0] === 'string' ? args[0] : (args[0] && args[0].url) || '';
      if (ehBloqueado(url)) {
        return Promise.resolve(new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } }));
      }
      return origFetch.apply(this, args);
    };
  }

  const origSendBeacon = navigator.sendBeacon;
  if (origSendBeacon) {
    navigator.sendBeacon = function(url, data) {
      if (ehBloqueado(url)) return false;
      return origSendBeacon.call(this, url, data);
    };
  }

  // === 5. Sobrescrever funções do player (movie_player) ===
  // Sobrescreve ANTES que o player chame — bloqueia loadAd/playAd/showOverlayAd
  function sobreplayer() {
    const player = document.getElementById('movie_player');
    if (!player) return;
    if (player.__brisaSobrescrito) return;
    player.__brisaSobrescrito = true;

    // === Pular anúncios em vídeo (estilo SmartTube) ===
    // O YouTube marca o player com .ad-showing e mostra o módulo .ytp-ad-module
    // enquanto o anúncio está no ar. O clique sintético no botão "Pular" não
    // funciona no WKWebView (isTrusted = false), então pulamos o próprio vídeo:
    // levar o currentTime ao fim termina o anúncio na hora. O bloco de anúncios
    // emenda o próximo, e o laço repete até chegar ao vídeo de verdade.
    const visivel = (sel) => {
      const e = document.querySelector(sel);
      return !!(e && (e.offsetWidth || e.offsetHeight || e.getClientRects().length));
    };
    // estado do pulo: o vídeo é o mesmo <video> do conteúdo, então o que mexermos
    // (mudo, velocidade) precisa ser devolvido quando o anúncio acabar
    let emAnuncio = false, mudoAntes = false, inicioAnuncio = 0;
    let ultimoCliqueNativo = 0;
    const terminarAnuncio = (v) => {
      document.documentElement.removeAttribute('brisa-anuncio');
      document.documentElement.removeAttribute('brisa-anuncio-mostrar');
      if (!emAnuncio) return;
      emAnuncio = false;
      if (v) { try { v.playbackRate = 1; v.muted = mudoAntes; } catch (e) {} }
    };
    const verificar = () => {
      try {
        const v = player.querySelector('video');
        if (!player.classList.contains('ad-showing')) { terminarAnuncio(v); return; }
        // .ytp-ad-module só aparece durante anúncio; depois do bloco some.
        // É a trava que impede pular o vídeo principal quando a classe
        // ad-showing fica grudada por alguns segundos.
        const anuncioNaTela = visivel('.ytp-ad-module') || visivel('.ytp-ad-player-overlay') || visivel('.ytp-skip-ad-button');
        if (!anuncioNaTela) { terminarAnuncio(v); return; }
        if (!emAnuncio) { emAnuncio = true; inicioAnuncio = Date.now(); mudoAntes = v ? v.muted : false; }
        // anúncio que não sai em 20 s: desiste de esconder, pra nunca ficar tela preta
        if (Date.now() - inicioAnuncio > 20000) {
          document.documentElement.removeAttribute('brisa-anuncio');
          document.documentElement.setAttribute('brisa-anuncio-mostrar', '');
        } else document.documentElement.setAttribute('brisa-anuncio', '');
        // click ainda ajuda em anúncios de sobreposição; o pulo real é o seek
        const botaoSkip = document.querySelector('.ytp-skip-ad-button, .ytp-ad-skip-button-modern, .ytp-ad-skip-button, #skip-ad-button');
        if (botaoSkip) {
          try { botaoSkip.click(); } catch (e) {}
          // o clique de script é ignorado (isTrusted = false): pede ao app um clique nativo
          // no centro do botão, no máximo uma vez por segundo
          const r = botaoSkip.getBoundingClientRect();
          if (r.width > 0 && r.height > 0 && Date.now() - ultimoCliqueNativo > 1000) {
            ultimoCliqueNativo = Date.now();
            try { window.webkit.messageHandlers.tela.postMessage({ acao: 'clicar', x: r.left + r.width / 2, y: r.top + r.height / 2 }); } catch (e) {}
          }
        }
        if (!v) return;
        // sem som de anúncio, e acelerado caso o seek não funcione (anúncio longo, sem duração)
        v.muted = true;
        if (v.playbackRate < 16) { try { v.playbackRate = 16; } catch (e) {} }
        if (isFinite(v.duration) && v.duration > 0 && v.currentTime < v.duration - 0.2) {
          v.currentTime = Math.max(0, v.duration - 0.15);
        }
      } catch (e) {}
    };
    setInterval(verificar, 250);
    // reage no instante em que o YouTube marca o anúncio (só o atributo class do player: barato)
    new MutationObserver(verificar).observe(player, { attributes: true, attributeFilter: ['class'] });

    // (o botão Pular já é clicado pelo laço acima; um MutationObserver no documento
    //  inteiro rodava a cada mudança da página e pesava no carregamento)

    // === Sobrescrever funções de ad do player ===
    try {
      // Só bloqueia carregar/exibir anúncio; não mentimos sobre o estado do player
      // (getAdState/isAdPlaying falsos impediam o próprio loop de detectar o anúncio)
      if (player.showOverlayAd) player.showOverlayAd = () => {};
      if (player.loadAd) player.loadAd = () => {};
      if (player.playAd) player.playAd = () => {};
      if (player.pauseAd) player.pauseAd = () => {};
    } catch (e) {}
  }

  // Tentar logo + quando o player aparece (o interval cobre a criação tardia)
  sobreplayer();
  let tentPlayer = 0;
  const intPlayer = setInterval(() => { sobreplayer(); if (++tentPlayer > 60) clearInterval(intPlayer); }, 500);

  // === 6. Limpar DOM: remover elementos de ad que escaparam ===
  // Mais eficiente: apenas o necessary nodes, não todo o documento
  let olheiroDOM = null;
  // um seletor só: uma varredura do documento em vez de uma por item da lista
  const SELETOR_ADS = REGEX_ADS.join(',');
  function limparDOM() {
    const els = document.querySelectorAll(SELETOR_ADS);
    for (let j = 0; j < els.length; j++) {
      try { els[j].remove(); } catch (e) { els[j].style.display = 'none'; }
    }
  }
  // Executar uma vez na carga
  limparDOM();
  // Olheiro leve: o CSS já esconde os anúncios; aqui só removemos de fato, com
  // throttle, porque o YouTube muda o DOM o tempo todo e varrer o documento a
  // cada mutação travaria a página.
  let limpezaAgendada = false;
  olheiroDOM = new MutationObserver(() => {
    if (limpezaAgendada) return;
    limpezaAgendada = true;
    const rodar = () => { limpezaAgendada = false; limparDOM(); };
    setTimeout(() => (window.requestIdleCallback ? requestIdleCallback(rodar, { timeout: 1500 }) : rodar()), 1000);
  });
  olheiroDOM.observe(document.documentElement, { childList: true, subtree: true });

  // Esconder iframes de ad
  document.querySelectorAll('iframe[src*="ads"], iframe[src*="doubleclick"], iframe[src*="googleads"]').forEach(f => f.remove());

  // === 7. Forçar cookie html5 (o YouTube pode tentar desligar) ===
  // O cookie html5=1 garante que o player HTML5 seja sempre usado
  document.cookie = 'html5=1; domain=.youtube.com; path=/; max-age=31536000; secure';
  // Cookie anti-ad: ytd_block_ads
  document.cookie = 'ytd_block_ads=1; domain=.youtube.com; path=/; max-age=31536000; secure';
  // Cookie para desabilitar ads personalizados
  document.cookie = 'ADBLOCK=1; domain=.youtube.com; path=/; max-age=31536000; secure';

  // === 8. (?html5=1) já é injetado pelo main.swift no documentEnd ===

  // === 9. Forçar cookies de navegação (sem sugestões de ad) ===
  // Bloquear a API de recomendação de ads
  if (window.ytcfg) {
    const origGet = window.ytcfg.get;
    if (origGet) {
      window.ytcfg.get = function(key) {
        if (key === 'ADFORMS') return {};
        return origGet.apply(this, arguments);
      };
    }
  }

  // === 10. Overwrite ytd-player config para remover ads ===
  const obsConfig = new MutationObserver(() => {
    const elYtd = document.querySelector('ytd-player');
    const playerConfig = elYtd && elYtd.getAttribute('player-response');
    if (playerConfig) {
      try {
        const cfg = JSON.parse(playerConfig);
        if (cfg.playerAds) {
          cfg.playerAds.enabled = false;
          cfg.playerAds.onLoadAdBreak = function() { return Promise.resolve(); };
          const json = JSON.stringify(cfg);
          document.querySelector('ytd-player').setAttribute('player-response', json);
        }
      } catch (e) {}
    }
  });
  const ytdPlayer = document.querySelector('ytd-player');
  if (ytdPlayer) obsConfig.observe(ytdPlayer, { attributes: true, attributeFilter: ['player-response'] });

})();