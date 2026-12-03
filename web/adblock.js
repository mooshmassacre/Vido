// BrisaAd — bloqueador de anúncios do YouTube (v2, estilo SmartTube)
// Injetado no atDocumentStart. Técnico em camadas: intercepta XHR/fetch/beacon,
// sobrescreve funções do player, detecta e pula anúncios em vídeo,
// e limpa o DOM de forma eficiente.
(() => {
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
    '.yt-ad-report-button', '.ad-interrupting', '.show-and-seek-ad-container',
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

  // === 2. Bloquear XHR de ad/tracking ===
  const origXHROpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function(method, url) {
    if (typeof url !== 'string') { return origXHROpen.call(this, method, url); }
    // lista única e compacta
    const bloqueios = [
      'youtubei/v1/engagebolt','youtubei/v1/sponsor','/api/stats/ads','/api/ads',
      'doubleclick','googleads','googlesyndication','adservice',
      'youtubei/v1/playback/check_ad','youtubei/v1/annotate','/get_video_info',
      'google-analytics','/api/collaboration','/youtubei/v1/creator_club',
    ];
    for (let i = 0; i < bloqueios.length; i++) {
      if (url.indexOf(bloqueios[i]) !== -1) {
        setTimeout(() => { this.abort(); }, 0);
        return;
      }
    }
    origXHROpen.call(this, method, url);
  };

  // === 3. Bloquear fetch de/ad ===
  const origFetch = window.fetch;
  if (origFetch) {
    window.fetch = function(...args) {
      const url = typeof args[0] === 'string' ? args[0] : args[0]?.url || '';
      for (let i = 0; i < bloqueios.length; i++) {
        if (url.indexOf(bloqueios[i]) !== -1) return Promise.resolve(new Response('{}'));
      }
      return origFetch.apply(this, args);
    };
  }

  // === 4. Bloquear beacons ===
  const origSendBeacon = navigator.sendBeacon;
  if (origSendBeacon) {
    navigator.sendBeacon = function(url, data) {
      if (typeof url === 'string') {
        for (let i = 0; i < bloqueios.length; i++) {
          if (url.indexOf(bloqueios[i]) !== -1) return false;
        }
      }
      return origSendBeacon.call(this, url, data);
    };
  }

  // === 5. Sobrescrever funções do player (movie_player) ===
  // Sobrescreve ANTES que o player chame — o YouTube usa funções como
  // showOverlayAd, loadAd, playAd, getAdType, getAdState, etc.
  function sobreplayer() {
    const player = document.getElementById('movie_player');
    if (!player) return;
    if (player.__brisaSobrescrito) return;
    player.__brisaSobrescrito = true;

    // === SmartTube: detectar e pular anúncios em vídeo ===
    // Monitora o estado do player a cada 500ms
    let ultimoTempo = 0;
    let pulosConsecutivos = 0;
    setInterval(() => {
      try {
        const estado = player.getAdState ? player.getAdState() : 0;
        const tempo = player.getCurrentTime ? player.getCurrentTime() : 0;

        // Ad ativo (estado > 0): pular imediatamente
        if (estado > 0) {
          // Se o player tem skipAd, usar
          if (player.skipAd) { try { player.skipAd(); } catch (e) {} }
          // Senão, pular o tempo do ad (tipicamente 5-15s)
          else if (tempo > 0.5) {
            player.seekTo(tempo + 1, true);
          }
          // Detectar pulos consecutivos para evitar loops
          if (tempo > ultimoTempo) {
            ultimoTempo = tempo;
            pulosConsecutivos = 0;
          } else {
            pulosConsecutivos++;
            if (pulosConsecutivos > 5) {
              // Reset: o player pode estar travado
              player.seekTo(0, true);
              pulosConsecutivos = 0;
            }
          }
        } else {
          ultimoTempo = tempo;
          pulosConsecutivos = 0;
        }
      } catch (e) {}
    }, 500);

    // === Auto-click "Skip Ad" button ===
    // O YouTube mostra um botão "Pular anúncio" após ~5s de pre-roll
    const olheiroSkip = new MutationObserver(() => {
      const botaoSkip = document.querySelector('.ytp-skip-ad-button, #skip-ad-button, .ytp-ad-skip-button');
      if (botaoSkip) botaoSkip.click();
    });
    olheiroSkip.observe(document.body, { childList: true, subtree: true });

    // === Sobrescrever funções de ad do player ===
    try {
      if (player.showOverlayAd) player.showOverlayAd = () => {};
      if (player.loadAd) player.loadAd = () => {};
      if (player.playAd) player.playAd = () => {};
      if (player.pauseAd) player.pauseAd = () => {};
      if (player.skipAd) player.skipAd = () => {};
      if (player.getAd) player.getAd = () => ({ type: 'none' });
      if (player.getAdProgress) player.getAdProgress = () => 0;
      if (player.isAdPlaying) player.isAdPlaying = () => false;
      if (player.getAdType) player.getAdType = () => 'none';
      if (player.getAdSkippableState) player.getAdSkippableState = () => 1;
      if (player.getAdState) player.getAdState = () => 0;
      if (player.adBreakTime) player.adBreakTime = () => 0;
      if (player.getAdLabel) player.getAdLabel = () => '';
      if (player.isInteractiveAd) player.isInteractiveAd = () => false;
      if (player.getAdProgress) player.getAdProgress = () => 0;
      if (player.getAdSkippableState) player.getAdSkippableState = () => 1;
    } catch (e) {}
  }

  // Tentar logo + quando o player aparece
  sobreplayer();
  const obsPlayer = new MutationObserver(() => sobreplayer());
  obsPlayer.observe(document.body, { childList: true, subtree: true });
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
  // Olheiro leve: só verifica nós adicionados, não todas as mutações
  olheiroDOM = new MutationObserver((mutations) => {
    for (let i = 0; i < mutations.length; i++) {
      const m = mutations[i];
      if (m.type !== 'childList') continue;
      for (let j = 0; j < m.addedNodes.length; j++) {
        const n = m.addedNodes[j];
        if (n.nodeType !== 1) continue;
        // Se o nó adicionado é um ad, remover
        for (let k = 0; k < REGEX_ADS.length; k++) {
          if (n.matches && n.matches(REGEX_ADS[k])) { try { n.remove(); } catch (e) {} break; }
        }
        // Buscar ads dentro do nó adicionado
        if (n.querySelectorAll) {
          const ads = n.querySelectorAll(REGEX_ADS.join(','));
          if (ads.length) {
            for (let k = 0; k < ads.length; k++) {
              try { ads[k].remove(); } catch (e) {}
            }
          }
        }
      }
    }
  });
  olheiroDOM.observe(document.body, { childList: true, subtree: true });

  // Esconder iframes de ad
  document.querySelectorAll('iframe[src*="ads"], iframe[src*="doubleclick"], iframe[src*="googleads"]').forEach(f => f.remove());

  // === 7. Forçar cookie html5 (o YouTube pode tentar desligar) ===
  // O cookie html5=1 garante que o player HTML5 seja sempre usado
  document.cookie = 'html5=1; domain=.youtube.com; path=/; max-age=31536000; secure';
  // Cookie anti-ad: ytd_block_ads
  document.cookie = 'ytd_block_ads=1; domain=.youtube.com; path=/; max-age=31536000; secure';
  // Cookie para desabilitar ads personalizados
  document.cookie = 'ADBLOCK=1; domain=.youtube.com; path=/; max-age=31536000; secure';

  // === 8. Injetar ?html5=1 em todos os links de vídeo do YouTube ===
  document.addEventListener('click', function(ev) {
    var a = ev.target.closest && ev.target.closest('a[href]');
    if (!a || !a.href.includes('youtube')) return;
    if (a.href.indexOf('html5=1') === -1) {
      a.href += (a.href.indexOf('?') !== -1 ? '&' : '?') + 'html5=1';
    }
  });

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
    const playerConfig = document.querySelector('ytd-player')?.getAttribute('player-response');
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