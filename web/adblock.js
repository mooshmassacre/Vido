// BrisaAd — bloqueador de anúncios do YouTube (v2, estilo SmartTube)
// Injetado no atDocumentStart. Técnico em camadas: intercepta XHR/fetch/beacon,
// sobrescreve funções do player, detecta e pula anúncios em vídeo,
// e limpa o DOM de forma eficiente.
(() => {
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
  const AD_CSS = REGEX_ADS.map(s => s + '{display:none!important;visibility:hidden!important;opacity:0!important;height:0!important;overflow:hidden!important;padding:0!important;margin:0!important;border:0!important}').join('\n');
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

    // === SmartTube: detectar e pular anúncios em vídeo ===
    // Monitora o estado do player a cada 500ms
    setInterval(() => {
      try {
        // O YouTube marca o player com .ad-showing enquanto o anúncio está no ar
        const emAnuncio = document.querySelector('.ad-showing, .ytp-ad-player-overlay');
        if (!emAnuncio) return;

        // Botão "Pular anúncio" já disponível: clicar
        const botaoSkip = document.querySelector('.ytp-skip-ad-button, #skip-ad-button, .ytp-ad-skip-button');
        if (botaoSkip) { botaoSkip.click(); return; }

        // Sem botão: avançar o anúncio pelo próprio player
        const tempo = player.getCurrentTime ? player.getCurrentTime() : 0;
        if (tempo > 0.5) player.seekTo(tempo + 1, true);
      } catch (e) {}
    }, 500);

    // === Auto-click "Skip Ad" button ===
    // O YouTube mostra um botão "Pular anúncio" após ~5s de pre-roll
    const olheiroSkip = new MutationObserver(() => {
      const botaoSkip = document.querySelector('.ytp-skip-ad-button, #skip-ad-button, .ytp-ad-skip-button');
      if (botaoSkip) botaoSkip.click();
    });
    olheiroSkip.observe(document.documentElement, { childList: true, subtree: true });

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
  function limparDOM() {
    for (let i = 0; i < REGEX_ADS.length; i++) {
      const els = document.querySelectorAll(REGEX_ADS[i]);
      for (let j = 0; j < els.length; j++) {
        try { els[j].remove(); } catch (e) { els[j].style.display = 'none'; }
      }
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
    setTimeout(() => { limpezaAgendada = false; limparDOM(); }, 400);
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