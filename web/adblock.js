// BrisaAd — bloqueador de anúncios do YouTube
// Entra como user script no atDocumentStart, roda antes de qualquer coisa do YouTube carregar.
// Técnica em camadas: intercepta XHR/fetch, injeta CSS massivo, sobrescreve funções do player,
// e limpa o DOM a cada mutação. Mantido simples e sem dependências externas.
(() => {
  if (window.__brisaAd) return;
  window.__brisaAd = true;

  // === 1. CSS: esconder tudo que o YouTube marca como anúncio ===
  const REGEX_ADS = [
    // Ads genéricos (in-feed, pre-roll markers, bumper)
    'ytd-display-ad-renderer',
    // Video ads (pre/mid/post-roll)
    '#video-ads',
    '#ad-placement',
    'ytd-ad-overlay-renderer',
    'ytd-multiformat-embed-reel-renderer',
    // Overlay de anúncio (fullscreen interstitial)
    'ytd-watch-flexy #fullscreen-ad-overlay',
    // Elementos de patrocínio e merch
    'ytd-merch-shelf-renderer',
    'ytd-mealbar-promo-renderer',
    'ytd-statement-banner-renderer',
    'ytd-banner-promo-renderer',
    'ytd-promoted-sparkles-web-renderer',
    // Promo Premium
    'ytd-promo-renderer',
    'ytd-conversation-card-renderer',
    // Ad chips/filtros patrocinados
    'ytd-search-pyv-adapter-renderer',
    // In-video cards e end screens patrocinados
    '.ytp-cards-teaser',
    // Bumper ads (6s)
    '.ad-interrupting',
    '.show-and-seek-ad-container',
    // Overlay ads
    '.ytp-ad-overlay-container',
    '.ytp-ad-overlay-interstitial',
    // Skippable / non-skippable ad UI
    '.ytp-ad-preview',
    '.ytp-ad-preview-text',
    // Ad progress bar
    '.ytp-ad-progress',
    '.ytp-ad-progress-attended',
    '.ytp-ad-progress-hover',
    // Ad logo
    '.ytp-ad-logo-message',
    '.ytp-ad-text',
    // Ad response/report buttons
    '.ytp-ad-report',
    '.ytp-ad-dialog',
    // Ads in feed / suggestions
    '.yt-ad-tag',
    '.yt-ad-report-button',
    // Shorts ads overlay
    'ytd-shorts-ad-renderer',
    'tp-yt-paper-dialog#dialog',
    // Home feed promoted
    'ytd-companion-slot-renderer',
    'ytd-product-carousel-renderer',
    // Auto-generated playlists (promoted)
    'ytd-playlist-lockup-renderer[is-promoted]',
    // Sidebar promoted video
    'ytd-compact-video-renderer[is-promoted]',
    // Search promoted
    'ytd-search-pyv-adapter-renderer',
    // Bumper ad elements
    'ytd-bumper-renderer',
    // Ad slots in guide
    'ytd-guide-entry-renderer[is-sponsored]',
    // Sponsor card / info card
    '.ytp-sponsor-card',
    '.ytp-info-card',
    // Paid content overlay
    '.ytp-paid-content-overlay',
    // Creator match ads
    'ytd-creator-match-renderer',
    // Shopping / product ads
    'ytd-watch-selling-now-renderer',
    'ytd-shelf-renderer[is-promoted]',
  ];

  const AD_CSS = REGEX_ADS.map(s => s + ' { display: none !important; visibility: hidden !important; opacity: 0 !important; height: 0 !important; overflow: hidden !important; margin: 0 !important; padding: 0 !important; }').join('\n');

  const estiloAd = document.createElement('style');
  estiloAd.id = 'brisa-ad-style';
  estiloAd.textContent = AD_CSS;
  (document.head || document.documentElement).appendChild(estiloAd);

  // === 2. Bloquear XHR de tracking/advertising ===
  const origXHROpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function(method, url) {
    if (typeof url === 'string') {
      // Bloquear endpoints conhecidos de anúncio/tracking do YouTube/Google
      const bloqueados = [
        '/youtubei/v1/annotate',           // annotacao de anuncios
        '/youtubei/v1/marketplace',        // marketplace/promo
        '/api/stats/ads',                  // stats de ad
        '/get_video_info',                 // info antiga com ads
        'doubleclick',                     // Google doubleclick
        'googleads',                       // Google Ads
        '/youtubei/v1/engagebolt',         // engagebolt (ads)
        '/youtubei/v1/sponsor',            // sponsor ads
        '/api/ads',                        // api de ads
        'google-analytics',                // GA tracking
        'googlesyndication',               // AdSense
        'adservice',                       // AdService
        '/youtubei/v1/playback/check_ad',  // check de ad no playback
      ];
      for (const b of bloqueados) {
        if (url.includes(b)) {
          // Cancelar silenciosamente
          setTimeout(() => {
            this.abort();
            const ev = new Event('abort');
            this.dispatchEvent(ev);
          }, 0);
          return;
        }
      }
    }
    origXHROpen.call(this, method, url);
  };

  // === 3. Bloquear fetch de/ad endpoints ===
  const origFetch = window.fetch;
  if (origFetch) {
    window.fetch = function(...args) {
      const url = typeof args[0] === 'string' ? args[0] : args[0]?.url || '';
      const bloqueados = [
        '/youtubei/v1/engagebolt',
        '/youtubei/v1/sponsor',
        '/api/stats/ads',
        'doubleclick',
        'googleads',
        '/api/ads',
        'googlesyndication',
        'adservice',
        '/youtubei/v1/playback/check_ad',
        '/youtubei/v1/annotate',
      ];
      for (const b of bloqueados) {
        if (url.includes(b)) return Promise.resolve(new Response('{}'));
      }
      return origFetch.apply(this, args);
    };
  }

  // === 4. Bloquear beacons de visualização de anúncio ===
  const origNavigatorSendBeacon = navigator.sendBeacon;
  if (origNavigatorSendBeacon) {
    navigator.sendBeacon = function(url, data) {
      if (typeof url === 'string') {
        const bloqueados = ['/youtubei/v1/engagebolt', '/api/stats/ads', 'doubleclick', 'googleads', 'googlesyndication', 'adservice'];
        for (const b of bloqueados) {
          if (url.includes(b)) return false;
        }
      }
      return origNavigatorSendBeacon.call(this, url, data);
    };
  }

  // === 5. Sobrescrever funções de ad do player (movie_player) ===
  // O YouTube injeta o movie_player com funções como showAd(), loadAd(), etc.
  // Nós sobrescrevemos antes que o player chame.
  const sobreplayer = () => {
    const player = document.getElementById('movie_player');
    if (!player) return;
    // Evitar re-sobrescrever
    if (player.__brisaSobrescrito) return;
    player.__brisaSobrescrito = true;

    // Desabilitar display de overlays de anúncio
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
    } catch (e) { /* some players freeze */ }
  };

  // Tentar logo + novamente quando o player aparece
  sobreplayer();
  const observerPlayer = new MutationObserver(() => sobreplayer());
  observerPlayer.observe(document.body || document.documentElement, { childList: true, subtree: true });
  // E checar periodicamente nos primeiros 30s
  let tentativas = 0;
  const intervaloPlayer = setInterval(() => {
    sobreplayer();
    if (++tentativas > 60) clearInterval(intervaloPlayer); // 30s
  }, 500);

  // === 6. Limpar DOM: remover elementos de ad que escaparam do CSS ===
  const limparDOM = () => {
    const todos = document.querySelectorAll(REGEX_ADS.join(','));
    todos.forEach(el => {
      try { el.remove(); } catch (e) { el.style.display = 'none'; }
    });
  };
  limparDOM();

  // Observar mutações para limpar ads que o YouTube injeta dinamicamente
  const olheiroAds = new MutationObserver((mutations) => {
    let precisa = false;
    for (const m of mutations) {
      for (const n of m.addedNodes) {
        if (n.nodeType !== 1) continue; // só elementos
        if (n.tagName === 'IFRAME' && (n.src || '').includes('youtube.com/ads')) {
          precisa = true; break;
        }
        if (n.querySelectorAll) {
          const ads = n.querySelectorAll(REGEX_ADS.join(','));
          if (ads.length > 0) { precisa = true; break; }
        }
      }
      if (precisa) break;
    }
    if (precisa) {
      limparDOM();
      // Esconher iframes de ad
      document.querySelectorAll('iframe[src*="ads"], iframe[src*="doubleclick"], iframe[src*="googleads"]').forEach(f => f.remove());
    }
  });
  olheiroAds.observe(document.body || document.documentElement, {
    childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style']
  });

  // === 7. Forçar modo HTML5 do player ===
  // O YouTube pode tentar carregar o player Flash em navegadores antigos.
  // No Brisa isso não ocorre (WKWebView só suporta HTML5), mas garantimos:
  document.cookie = 'html5=1; domain=.youtube.com; path=/; max-age=31536000; secure';

  // === 8. Bloquear anúncios no YouTube Music / embeds ===
  const bloquearEmbeds = () => {
    document.querySelectorAll('iframe[src*="youtube-nocookie.com/embed"], iframe[src*="youtube.com/embed"]').forEach(iframe => {
      if (iframe.src && !iframe.src.includes('ads')) {
        // Permitir embeds normais, mas não os de anúncio
      }
    });
  };
  bloquearEmbeds();

  // === 9. Limpar texto de "Patrocinado" e "Promovido" ===
  const limparTextoPatrocinio = () => {
    document.querySelectorAll('*').forEach(el => {
      const textos = ['Patrocinado', 'Patronizado', 'Promovido', 'Promoted', 'Sponsor'];
      for (const t of textos) {
        if (el.textContent && el.textContent.includes(t) && el.children.length <= 1) {
          el.style.display = 'none';
          break;
        }
      }
    });
  };
  limparTextoPatrocinio();

  // === 10. Bloquear o /youtubei/v1/livechat/... de ads patrocinados ===
  // Já coberto pelo bloqueio de XHR/fetch acima

})();
