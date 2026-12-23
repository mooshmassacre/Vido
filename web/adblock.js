// BrisaAd — bloqueador de anúncios do YouTube (v3)
// Injetado no atDocumentStart. Duas camadas:
//   1) bloqueia os pedidos de rede de anúncio e rastreamento
//   2) se um anúncio vier, esconde e pula na hora
// Intercepta XHR/fetch/beacon, sobrescreve funções do player e limpa o DOM.
(() => {
  // A resposta do player NÃO é alterada. Apagar os anúncios dela (adPlacements etc.) fazia o
  // YouTube detectar o bloqueador, pausar o vídeo e atrasar o começo de 0,5 s pra mais de 5 s.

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
    // Esconde o anúncio só enquanto o laço confirma que há anúncio (atributo brisa-anuncio),
    // nunca pela classe .ad-showing sozinha: o YouTube deixa a classe grudada alguns segundos
    // DEPOIS que o vídeo de verdade já começou, e era isso que prendia a tela no preto. Como o
    // laço tira brisa-anuncio no instante em que o anúncio some (observer na classe do player),
    // o vídeo aparece assim que começa, sem espera.
    + '\nhtml[brisa-anuncio] #movie_player video{opacity:0!important}'
    + '\nhtml[brisa-anuncio] #movie_player.ad-showing .ytp-ad-module,'
    + 'html[brisa-anuncio] #movie_player.ad-showing [class*="ytp-ad-"],'
    + 'html[brisa-anuncio] #movie_player.ad-showing [class*="ad-player-overlay"]{opacity:0!important}'
    + '\nhtml[brisa-anuncio] #movie_player.ad-showing{background:#000!important}'
    // só o botão Pular recebe clique: o vídeo ficava por cima dele e o clique do app pausava o anúncio
    + '\nhtml[brisa-anuncio] #movie_player *{pointer-events:none!important}'
    + '\nhtml[brisa-anuncio] #movie_player [class*="skip-ad-button"],html[brisa-anuncio] #movie_player [class*="skip-ad-button"] *{pointer-events:auto!important}'
    + '\n[data-brisa-escondido]{display:none!important}'
    // muro "Ad blockers are not allowed": esconde o diálogo e o fundo escurecido antes de aparecer
    + '\ntp-yt-paper-dialog:has(ytd-enforcement-message-view-model),'
    + 'ytd-enforcement-message-view-model,'
    + 'ytd-app:has(ytd-enforcement-message-view-model) tp-yt-iron-overlay-backdrop{display:none!important}';
  const estiloAd = document.createElement('style');
  estiloAd.id = 'brisa-ad-style';
  estiloAd.textContent = AD_CSS;
  (document.head || document.documentElement).appendChild(estiloAd);

  // === 2-4. Bloqueio de rede (XHR, fetch e beacon) ===
  // A lista fica no escopo do IIFE: antes ela estava dentro do open() do XHR e
  // o fetch/sendBeacon referenciavam uma variável inexistente (ReferenceError),
  // o que derrubava todos os fetch da página.
  // ad_break: é por aqui que o player pede, uns 9 s antes, os anúncios do MEIO e do FIM do vídeo.
  // Sem a resposta o intervalo não existe: nada pra esconder, pular ou recarregar.
  const BLOQUEIOS = [
    'youtubei/v1/player/ad_break', '/get_midroll_info',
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
    let duracaoAnuncio = 0;
    const LIMITE_ESCONDER = 20000;
    let ultimoCliqueNativo = 0;
    const terminarAnuncio = (v) => {
      document.documentElement.removeAttribute('brisa-anuncio');
      document.documentElement.removeAttribute('brisa-anuncio-mostrar');
      if (!emAnuncio) return;
      emAnuncio = false;
      if (v) { try { v.playbackRate = 1; v.muted = mudoAntes; } catch (e) {} }
    };
    const cobrir = () => { if (window.telaCobrir) window.telaCobrir(); };
    const verificar = () => {
      try {
        const v = player.querySelector('video');
        if (!player.classList.contains('ad-showing')) { terminarAnuncio(v); return; }
        // .ytp-ad-module só aparece durante anúncio; depois do bloco some.
        // É a trava que impede pular o vídeo principal quando a classe
        // ad-showing fica grudada por alguns segundos.
        const anuncioNaTela = visivel('.ytp-ad-module') || visivel('.ytp-ad-player-overlay') || visivel('.ytp-skip-ad-button');
        if (!anuncioNaTela) { terminarAnuncio(v); return; }
        // o clique no Pular ajuda em qualquer anúncio (overlay ou vídeo)
        const botaoSkip = document.querySelector('.ytp-skip-ad-button, .ytp-ad-skip-button-modern, .ytp-ad-skip-button, #skip-ad-button');
        if (botaoSkip) {
          // o YouTube ignora clique de script (isTrusted = false): pede ao app um clique nativo no centro
          // do botão, e só se o botão estiver mesmo ali (o clique no vídeo pausaria)
          const r = botaoSkip.getBoundingClientRect();
          const x = r.left + r.width / 2, y = r.top + r.height / 2;
          const alvo = r.width > 0 && r.height > 0 && document.elementFromPoint(x, y);
          if (alvo && botaoSkip.contains(alvo) && Date.now() - ultimoCliqueNativo > 700) {
            ultimoCliqueNativo = Date.now();
            try { window.webkit.messageHandlers.tela.postMessage({ acao: 'clicar', x: x, y: y }); } catch (e) {}
          }
        }
        // Só escurece e pula um anúncio em VÍDEO de duração plausível (anúncios são curtos).
        // Se v.duration já é a do vídeo principal (longo), a classe ad-showing só ficou grudada
        // depois do anúncio: NÃO mexe — senão buscávamos o vídeo de verdade pro fim (o bug do
        // 15:35/15:35) e a tela ficava no preto até o timeout. Deixa o conteúdo tocar.
        let duracaoDoVideo = 0;
        try { duracaoDoVideo = Number(player.getPlayerResponse().videoDetails.lengthSeconds) || 0; } catch (e) {}
        // Há anúncios longos (vimos um de 663 s no fim de um vídeo): duração grande só conta como
        // "é o vídeo" se o player não estiver no modo de anúncio ou se não soubermos a duração real.
        const mesmaDuracao = duracaoDoVideo > 0 && v && Math.abs(v.duration - duracaoDoVideo) < 2;
        const anuncioLongo = duracaoDoVideo > 0 && player.classList.contains('ad-interrupting');
        const ehOVideo = v && isFinite(v.duration) && (mesmaDuracao || (v.duration >= 300 && !anuncioLongo));
        if (!v || ehOVideo) { terminarAnuncio(v); return; }
        // anúncio ainda carregando (sem duração): já esconde, senão os primeiros quadros piscam
        if (!(isFinite(v.duration) && v.duration > 0)) {
          if (!emAnuncio) { emAnuncio = true; inicioAnuncio = Date.now(); mudoAntes = v.muted; }
          if (Date.now() - inicioAnuncio < LIMITE_ESCONDER) { cobrir(); document.documentElement.setAttribute('brisa-anuncio', ''); }
          v.muted = true;
          return;
        }
        if (!emAnuncio) { emAnuncio = true; inicioAnuncio = Date.now(); mudoAntes = v.muted; }
        // anúncios em sequência: o limite abaixo vale pra cada um, não pro bloco inteiro
        if (Math.abs(v.duration - duracaoAnuncio) > 0.5) {
          duracaoAnuncio = v.duration;
          inicioAnuncio = Date.now();
          document.documentElement.removeAttribute('brisa-anuncio-mostrar');
        }
        // anúncio que não sai em 20 s: desiste de esconder, pra nunca ficar preso na capa
        if (Date.now() - inicioAnuncio > LIMITE_ESCONDER) {
          document.documentElement.removeAttribute('brisa-anuncio');
          document.documentElement.setAttribute('brisa-anuncio-mostrar', '');
        } else { document.documentElement.setAttribute('brisa-anuncio', ''); cobrir(); }
        // sem som de anúncio, e acelerado caso o seek não funcione (anúncio sem duração)
        v.muted = true;
        // Roda mudo atrás da capa até o YouTube liberar o Pular (5 s): com o clique, o vídeo entra em 0,2 s.
        // Saltar o anúncio pro fim faz o servidor segurar o vídeo por mais 7 a 10 s, então o salto só vale
        // quando não há botão Pular e o anúncio é mais comprido que essa espera, ou se o clique falhar.
        const passou = Date.now() - inicioAnuncio;
        const deixarRodar = botaoSkip ? passou < 8500 : (passou < 1000 || v.duration < 10);
        if (deixarRodar) { if (v.paused) v.play().catch(() => {}); return; }
        if (v.playbackRate < 16) { try { v.playbackRate = 16; } catch (e) {} }
        if (v.currentTime < v.duration - 0.2) v.currentTime = Math.max(0, v.duration - 0.15);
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

  // === 6b. SponsorBlock: pular merchan gravado pelo próprio criador ===
  // Os trechos vêm do app (o Swift busca em sponsor.ajay.app; a página não pode, por CSP).
  // Guardamos por videoID e, enquanto o vídeo toca, pulamos pro fim de cada trecho marcado.
  (() => {
    const idDoVideo = () => {
      const m = location.href.match(/[?&]v=([A-Za-z0-9_-]{11})/);
      if (m) return m[1];
      const s = location.pathname.match(/^\/shorts\/([A-Za-z0-9_-]{11})/);
      return s ? s[1] : '';
    };
    const trechosPorId = {};
    let idAtual = '', pedido = '';
    // o app devolve os trechos [ [início, fim], ... ] em segundos
    window.__brisaSponsor = (id, trechos) => {
      if (Array.isArray(trechos)) trechosPorId[id] = trechos.slice().sort((a, b) => a[0] - b[0]);
    };
    const pedir = () => {
      const id = idDoVideo();
      if (!id || id === pedido || trechosPorId[id]) return;
      pedido = id;
      try { window.webkit.messageHandlers.tela.postMessage({ acao: 'sponsor', id: id }); } catch (e) {}
    };
    const vigiar = () => {
      const id = idDoVideo();
      if (id !== idAtual) { idAtual = id; pedir(); }
      const trechos = trechosPorId[id];
      if (!trechos) return;
      const v = document.querySelector('#movie_player video.html5-main-video') || document.querySelector('video');
      if (!v || v.paused) return;
      const t = v.currentTime;
      for (let i = 0; i < trechos.length; i++) {
        const ini = trechos[i][0], fim = trechos[i][1];
        if (t >= ini - 0.2 && t < fim - 0.3) { try { v.currentTime = fim; } catch (e) {} break; }
      }
    };
    setInterval(vigiar, 300);
    window.addEventListener('yt-navigate-finish', pedir);
    pedir();
  })();

  // === 7. Forçar cookie html5 (o YouTube pode tentar desligar) ===
  // O cookie html5=1 garante que o player HTML5 seja sempre usado
  document.cookie = 'html5=1; domain=.youtube.com; path=/; max-age=31536000; secure';
  // Cookie anti-ad: ytd_block_ads
  document.cookie = 'ytd_block_ads=1; domain=.youtube.com; path=/; max-age=31536000; secure';
  // Cookie para desabilitar ads personalizados
  document.cookie = 'ADBLOCK=1; domain=.youtube.com; path=/; max-age=31536000; secure';

  // === 7b. Muro anti-adblock ("Ad blockers are not allowed on YouTube") ===
  // O YouTube detecta o bloqueio e abre um diálogo que pausa/para o vídeo. O CSS já esconde o
  // diálogo; aqui removemos o modal, o fundo e a trava de rolagem, e retomamos o vídeo.
  function removerMuro() {
    const muro = document.querySelector('ytd-enforcement-message-view-model');
    if (!muro) return;
    try { (muro.closest('tp-yt-paper-dialog') || muro).remove(); } catch (e) {}
    document.querySelectorAll('tp-yt-iron-overlay-backdrop').forEach((b) => { try { b.remove(); } catch (e) {} });
    document.documentElement.style.removeProperty('overflow');
    if (document.body) document.body.style.removeProperty('overflow');
    // o YouTube pausa/para o player ao mostrar o muro: retoma
    const p = document.getElementById('movie_player');
    try { if (p && p.playVideo) p.playVideo(); } catch (e) {}
    const v = document.querySelector('#movie_player video');
    try { if (v && v.paused) v.play().catch(() => {}); } catch (e) {}
  }
  removerMuro();
  setInterval(removerMuro, 500);
  new MutationObserver(removerMuro).observe(document.documentElement, { childList: true, subtree: true });

  // === 7c. Aviso "Experiencing interruptions?" ===
  // Só dá pra reconhecer pelo texto: esconder todos os avisos levaria junto os úteis
  // ("Salvo em Assistir mais tarde"). Se a caixa for reaproveitada com outro texto, ela volta.
  const AVISO_INTERRUPCAO = /experiencing interruptions|interrupções\?|interrupciones\?/i;
  const CAIXAS_DE_AVISO = 'snackbar-view-model, yt-snackbar-view-model, tp-yt-paper-toast, yt-notification-action-renderer, yt-toast-view-model, toast-view-model,'
    + ' #movie_player .ytp-popup:not(.ytp-settings-menu), #movie_player .ytp-tooltip, #movie_player .ytp-suggested-action';
  function esconderAvisoInterrupcao() {
    document.querySelectorAll(CAIXAS_DE_AVISO).forEach((c) => {
      const texto = c.textContent || '';
      if (texto.length < 200 && AVISO_INTERRUPCAO.test(texto)) {
        c.dataset.brisaEscondido = '1';   // a regra está no CSS: o style o YouTube reescreve ao abrir
      } else if (c.dataset.brisaEscondido) {
        delete c.dataset.brisaEscondido;
      }
    });
  }
  new MutationObserver(esconderAvisoInterrupcao)
    .observe(document.documentElement, { childList: true, subtree: true, characterData: true });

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