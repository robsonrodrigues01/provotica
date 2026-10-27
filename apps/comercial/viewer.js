(() => {
  'use strict';
  const media = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : {matches:false};
  const viewers = Array.from(document.querySelectorAll('model-viewer'));
  const cleanups = [];
  const objectURLs = [];
  const updateButton = (viewer, paused) => {
    const button = document.querySelector(`[data-rotate="${viewer.id}"]`);
    button.textContent = paused ? 'Girar modelo' : 'Pausar giro';
    button.setAttribute('aria-pressed', String(paused));
    button.setAttribute('aria-label', `${paused ? 'Iniciar' : 'Pausar'} giro da armação ${viewer.id.startsWith('guess') ? 'Guess tartaruga' : 'NEXT redonda preta'}`);
  };
  const showFallback = (viewer, message) => {
    viewer.hidden = true;
    viewer.parentElement.querySelector('.model-fallback').hidden = false;
    const button = document.querySelector(`[data-rotate="${viewer.id}"]`);
    button.hidden = true;
    document.querySelector(`[data-status="${viewer.id}"]`).textContent = message;
  };
  viewers.forEach(viewer => {
    const button = document.querySelector(`[data-rotate="${viewer.id}"]`);
    if (media.matches) {
      viewer.removeAttribute('auto-rotate');
      updateButton(viewer, true);
    }
    button.addEventListener('click', () => {
      const paused = viewer.hasAttribute('auto-rotate');
      viewer.toggleAttribute('auto-rotate', !paused);
      updateButton(viewer, paused);
    });
    viewer.addEventListener('load', () => {
      viewer.hidden = false;
      viewer.parentElement.querySelector('.model-fallback').hidden = true;
      button.hidden = false;
      document.querySelector(`[data-status="${viewer.id}"]`).textContent = 'Arraste para girar. Aproxime para ver os detalhes.';
    });
    viewer.addEventListener('error', () => {
      showFallback(viewer, 'A visualização 3D não está disponível neste navegador. Veja a imagem da armação.');
    });
    const encoded = (window.PROVADOR_MODELS || {})[viewer.dataset.model];
    try {
      if (!encoded) throw new Error('Dados do modelo ausentes.');
      const decoded = window.atob(encoded);
      const bytes = new Uint8Array(decoded.length);
      for (let i = 0; i < decoded.length; i++) bytes[i] = decoded.charCodeAt(i);
      const url = window.URL.createObjectURL(new window.Blob([bytes], {type:'model/gltf-binary'}));
      objectURLs.push(url);
      viewer.src = url;
    } catch (error) {
      console.error('Falha ao preparar a armação 3D:', error);
      showFallback(viewer, 'Não foi possível preparar a visualização 3D. Reabra a página com todos os arquivos do pacote.');
    }
  });
  const onMotionChange = event => {
    if (event.matches) viewers.forEach(viewer => { viewer.removeAttribute('auto-rotate'); updateButton(viewer, true); });
  };
  if (media.addEventListener) {
    media.addEventListener('change', onMotionChange);
    cleanups.push(() => media.removeEventListener('change', onMotionChange));
  }
  const observer = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      observer.unobserve(entry.target);
      if (entry.target.loaded) return;
      const timer = window.setTimeout(() => {
        if (!entry.target.loaded) showFallback(entry.target, 'Não foi possível carregar o modelo 3D. Veja a imagem da armação.');
      }, 25000);
      const onLoaded = () => window.clearTimeout(timer);
      entry.target.addEventListener('load', onLoaded, {once:true});
      cleanups.push(() => { window.clearTimeout(timer); entry.target.removeEventListener('load', onLoaded); });
    });
  }, {threshold:0.05}) : null;
  if (observer) { viewers.forEach(viewer => observer.observe(viewer)); cleanups.push(() => observer.disconnect()); }
  const onDefinitionTimeout = window.setTimeout(() => {
    if (window.customElements && window.customElements.get('model-viewer')) return;
    viewers.forEach(viewer => showFallback(viewer, 'A visualização 3D está indisponível. Veja a imagem da armação.'));
  }, 15000);
  cleanups.push(() => window.clearTimeout(onDefinitionTimeout));
  window.addEventListener('pagehide', event => {
    if (event.persisted) return;
    cleanups.forEach(cleanup => cleanup());
    objectURLs.forEach(url => window.URL.revokeObjectURL(url));
  });
})();
