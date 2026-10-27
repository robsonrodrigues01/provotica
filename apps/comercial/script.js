(() => {
  'use strict';
  const frames = {
    guess: {image:'assets/guess-frente.webp',name:'Guess GU2827 052',detail:'Acetato · Tartaruga',alt:'Armação Guess GU2827 052, tartaruga',counter:'01 / 02'},
    next: {image:'assets/next-frente.webp',name:'NEXT redondo preto',detail:'Acetato · Preto',alt:'Armação NEXT redonda preta',counter:'02 / 02'}
  };
  const image = document.querySelector('#frame-image');
  document.querySelectorAll('[data-frame]').forEach(button => {
    button.addEventListener('click', () => {
      const frame = frames[button.dataset.frame];
      image.src = frame.image;
      image.alt = frame.alt;
      document.querySelector('#frame-name').textContent = frame.name;
      document.querySelector('#frame-detail').textContent = frame.detail;
      document.querySelector('#frame-counter').textContent = frame.counter;
      document.querySelectorAll('[data-frame]').forEach(option => {
        const selected = option === button;
        option.classList.toggle('selected', selected);
        option.setAttribute('aria-pressed', String(selected));
      });
      document.querySelector('#frame-announcement').textContent = `Armação selecionada: ${frame.name}. ${frame.detail}.`;
    });
  });
  document.querySelectorAll('img').forEach(img => {
    img.addEventListener('error', () => {
      img.hidden = true;
      const fallback = img.parentElement.querySelector('.image-fallback');
      if (fallback) fallback.hidden = false;
    });
  });
  const config = window.PROVADOR_CONFIG || {};
  document.querySelectorAll('[data-tryon]').forEach(link => {
    link.setAttribute('href', 'provador.html');
    link.removeAttribute('target');
    link.removeAttribute('rel');
  });
  const cta = document.querySelector('#commercial-cta');
  const phone = String(config.whatsapp || '').replace(/\D/g, '');
  const email = String(config.email || '').trim();
  let destination = '';
  if (/^\d{10,15}$/.test(phone)) destination = `https://wa.me/${phone}?text=${encodeURIComponent(config.mensagem || '')}`;
  else if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) destination = `mailto:${email}?subject=${encodeURIComponent('Demonstração do Provador Ótica')}&body=${encodeURIComponent(config.mensagem || '')}`;
  if (destination) {
    cta.href = destination;
    cta.replaceChildren(document.createTextNode('Solicitar demonstração '));
    const arrow = document.createElement('span');
    arrow.setAttribute('aria-hidden', 'true');
    arrow.textContent = '↗';
    cta.append(arrow);
    document.querySelector('#closing-title').innerHTML = 'Vamos conversar<br>sobre a sua ótica?';
    document.querySelector('#closing-title').nextElementSibling.textContent = 'Teste a experiência e converse sobre o que uma implantação precisa incluir.';
    document.querySelector('#commercial-note').textContent = 'Escopo e condições definidos em conversa.';
    if (destination.startsWith('mailto:')) { cta.removeAttribute('target'); cta.removeAttribute('rel'); }
  }
})();
