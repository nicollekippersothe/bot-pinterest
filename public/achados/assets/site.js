/* Achados BR · comportamento da vitrine.
   Sem dependência: a página tem que abrir rápido no 4G (limiar de Doherty).
   Tudo aqui é melhoria. Sem JS, os links, filtros e botões continuam funcionando. */
(() => {
  const root = document.documentElement;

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

  // O único momento animado: o título da abertura, depois que a fonte chega.
  const ready = () => requestAnimationFrame(() => root.classList.add('is-loaded'));
  if (document.fonts && document.fonts.ready) {
    Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 700))]).then(ready);
  } else ready();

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
    const sorters = {
      popular: (a, b) => b.dataset.sold - a.dataset.sold,
      new: (a, b) => b.dataset.added - a.dataset.added,
      price: (a, b) => a.dataset.price - b.dataset.price,
    };

    const apply = () => {
      const terms = search ? norm(search.value).split(/\s+/).filter(Boolean) : [];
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
      [...cards].sort(sorters[select.value] || sorters.popular).forEach((card) => grid.appendChild(card));
    });
    search?.addEventListener('input', apply);
    clear?.addEventListener('click', () => {
      search.value = '';
      apply();
      search.focus();
    });
  }

  // Trilho arrastável no mouse. No toque, o scroll nativo já resolve.
  document.querySelectorAll('[data-rail]').forEach((rail) => {
    let down = false, startX = 0, startScroll = 0, moved = 0;
    rail.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse') return;
      down = true; moved = 0; startX = e.clientX; startScroll = rail.scrollLeft;
    });
    rail.addEventListener('pointermove', (e) => {
      if (!down) return;
      const d = e.clientX - startX;
      moved = Math.abs(d);
      if (moved > 6 && !rail.classList.contains('is-dragging')) {
        rail.classList.add('is-dragging');
        rail.setPointerCapture(e.pointerId);
      }
      if (moved > 6) rail.scrollLeft = startScroll - d;
    });
    const end = (e) => {
      if (!down) return;
      down = false;
      rail.classList.remove('is-dragging');
      try { rail.releasePointerCapture(e.pointerId); } catch (_) {}
    };
    rail.addEventListener('pointerup', end);
    rail.addEventListener('pointercancel', end);
    rail.addEventListener('lostpointercapture', end);
    // Arrasto não pode terminar abrindo o produto.
    rail.addEventListener('click', (e) => { if (moved > 6) { e.preventDefault(); e.stopPropagation(); moved = 0; } }, true);
  });

  // Barra de compra no celular: aparece quando o botão principal sai da tela por cima.
  const buybar = document.querySelector('[data-buybar]');
  const mainCta = document.querySelector('.product__info .btn--cta');
  if (buybar && mainCta && 'IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      buybar.classList.toggle('is-on', !entry.isIntersecting && entry.boundingClientRect.top < 0);
    }).observe(mainCta);
  } else if (buybar) {
    buybar.classList.add('is-on');
  }
})();
