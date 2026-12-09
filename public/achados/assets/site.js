/* Achados BR · comportamento da vitrine.
   Sem dependência: a página tem que abrir rápido no 4G (limiar de Doherty).
   Tudo aqui é melhoria. Sem JS, os links, filtros e botões continuam funcionando. */
(() => {
    // Foto tratada fora do ar: cai para a original da Shopee (ou para o pin).
  document.querySelectorAll('img[data-fallback]').forEach((img) => {
    const swap = () => {
      if (img.dataset.fallbackUsed) return;
      img.dataset.fallbackUsed = '1';
      img.src = img.dataset.fallback;
    };
    img.addEventListener('error', swap, { once: true });
    if (img.complete && img.naturalWidth === 0) swap();
  });

  // Capa: os destaques revezam a cada 6s. Para com o mouse ou o foco em cima,
  // com a aba escondida e para quem pediu menos movimento.
  const rotator = document.querySelector('[data-rotator]');
  const slides = rotator ? [...rotator.querySelectorAll('.spread__feature')] : [];
  if (slides.length > 1 && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    let current = 0;
    let paused = false;
    const pause = (on) => () => { paused = on; };
    rotator.addEventListener('mouseenter', pause(true));
    rotator.addEventListener('mouseleave', pause(false));
    rotator.addEventListener('focusin', pause(true));
    rotator.addEventListener('focusout', pause(false));
    setInterval(() => {
      if (paused || document.hidden) return;
      slides[current].hidden = true;
      current = (current + 1) % slides.length;
      slides[current].querySelector('img')?.setAttribute('loading', 'eager');
      slides[current].hidden = false;
    }, 6000);
  }

  // Catálogo: busca, ordenação, contagem e estado vazio.
  const grid = document.querySelector('[data-grid]');
  if (grid) {
    const cards = [...grid.children];
    const select = document.querySelector('[data-sort]');
    const search = document.querySelector('[data-search]');
    const results = document.querySelector('[data-results]');
    const empty = document.querySelector('[data-empty]');
    const clear = document.querySelector('[data-clear]');
    const total = cards.length;
    const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
    const original = new Map(cards.map((card, i) => [card, i]));
    const sorters = {
      mix: (a, b) => original.get(a) - original.get(b),
      popular: (a, b) => b.dataset.sold - a.dataset.sold,
      new: (a, b) => b.dataset.added - a.dataset.added,
      price: (a, b) => a.dataset.price - b.dataset.price,
    };

    const apply = () => {
      const terms = search ? norm(search.value).split(/[\s.]+/).filter((t) => t && t !== 'cod') : [];
      let shown = 0;
      cards.forEach((card) => {
        const hit = terms.every((t) => card.dataset.q.includes(t));
        card.hidden = !hit;
        if (hit) shown += 1;
      });
      if (results) {
        results.textContent = terms.length
          ? `${shown} de ${total} ${total === 1 ? 'achado' : 'achados'}`
          : `${total} ${total === 1 ? 'achado' : 'achados'}`;
      }
      if (empty) empty.hidden = shown > 0;
    };

    select?.addEventListener('change', () => {
      [...cards].sort(sorters[select.value] || sorters.mix).forEach((card) => grid.appendChild(card));
    });
    search?.addEventListener('input', apply);
    clear?.addEventListener('click', () => {
      search.value = '';
      apply();
      search.focus();
    });
  }

  // Voltar à busca: aparece depois de rolar uma tela.
  const totop = document.querySelector('[data-totop]');
  if (totop) {
    const toggle = () => totop.classList.toggle('is-on', scrollY > innerHeight);
    addEventListener('scroll', toggle, { passive: true });
    toggle();
  }

  // Barra de compra no celular: aparece sempre que o botão principal está fora da tela.
  const buybar = document.querySelector('[data-buybar]');
  const mainCta = document.querySelector('.product__info .btn--blue');
  if (buybar && mainCta && 'IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      buybar.classList.toggle('is-on', !entry.isIntersecting);
    }).observe(mainCta);
  } else if (buybar) {
    buybar.classList.add('is-on');
  }
})();
