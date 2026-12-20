(() => {
  const script = document.currentScript;
  const { key, sku, lang, target } = script.dataset;
  if (!/^pk_(live|test)_/.test(key) || !sku) return;
  const api = new URL('/api/embed', script.src);
  const session = Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) =>
    n.toString(16).padStart(2, '0'),
  ).join('');
  api.search = new URLSearchParams({
    key,
    sku,
    origin: location.origin,
    session,
    lang: lang || '',
  });
  function record(type) {
    fetch(api + '&event=' + type, {
      method: 'POST',
      credentials: 'omit',
      keepalive: true,
      referrerPolicy: 'no-referrer',
    }).catch(() => {});
  }
  async function mount() {
    const res = await fetch(api, {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    });
    if (!res.ok) return;
    const config = await res.json();
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = config.texto;
    Object.assign(button.style, {
      background: config.fundo,
      color: config.cor,
      border: 'none',
      borderRadius: '12px',
      padding: '14px 22px',
      font: '600 16px system-ui',
      cursor: 'pointer',
    });
    if (target) document.querySelector(target).append(button);
    else if (script.closest('head')) document.body.append(button);
    else script.after(button);
    record('visita');
    button.onclick = () => {
      const modal = document.createElement('dialog');
      modal.style.cssText =
        'padding:0;border:0;border-radius:20px;box-shadow:0 0 0 100vmax #07123199;width:min(500px,96vw);height:min(740px,94dvh)';
      const frame = document.createElement('iframe');
      frame.style.cssText = 'border:none;width:100%;height:100%;display:block';
      frame.allow = 'camera';
      frame.title = 'Provótica';
      frame.referrerPolicy = 'no-referrer';
      frame.src = api + '&frame=1';
      modal.append(frame);
      document.body.append(modal);
      function receive(e) {
        if (e.origin !== api.origin || e.source !== frame.contentWindow) return;
        const { type, mode } = e.data || {};
        if (type === 'close') return modal.close();
        if (
          type !== 'buy' &&
          !(type === 'tried' && ['camera', 'photo'].includes(mode))
        )
          return;
        record(type === 'buy' ? 'conversao' : 'prova');
        window.dispatchEvent(
          new CustomEvent('provotica:' + type, { detail: { sku, mode } }),
        );
        if (type === 'buy') modal.close();
      }
      window.addEventListener('message', receive);
      modal.onclose = () => {
        window.removeEventListener('message', receive);
        modal.remove();
      };
      modal.showModal();
      record('abertura');
    };
  }
  const init = () =>
    mount().catch(() =>
      console.warn('Provótica: confira o domínio e o destino do botão.'),
    );
  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
