/* Achados BR · comportamento da vitrine.
   Sem dependência: a página tem que abrir rápido no 4G (limiar de Doherty).
   Tudo aqui é melhoria. Sem JS, os links, filtros e botões continuam funcionando. */
(() => {
  const root = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Foto da Shopee fora do ar: cai para o pin hospedado aqui mesmo.
  document.querySelectorAll('img[data-fallback]').forEach((img) => {
    const swap = () => {
      if (img.dataset.fallbackUsed) return;
      img.dataset.fallbackUsed = '1';
      img.src = img.dataset.fallback;
    };
    img.addEventListener('error', swap, { once: true });
    if (img.complete && img.naturalWidth === 0) swap();
  });

  // Hero entra depois que as fontes carregam, senão a linha pula no meio da animação.
  const ready = () => requestAnimationFrame(() => root.classList.add('is-loaded'));
  if (document.fonts && document.fonts.ready) {
    Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 900))]).then(ready);
  } else ready();

  // Revelação no scroll, uma vez só.
  const targets = document.querySelectorAll('[data-reveal], .grid .card, .rail .card');
  if (reduced || !('IntersectionObserver' in window)) {
    targets.forEach((el) => el.classList.add('is-in'));
  } else {
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('is-in');
          io.unobserve(entry.target);
        });
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.05 },
    );
    targets.forEach((el) => io.observe(el));
  }

  // Ordenação do catálogo.
  const grid = document.querySelector('[data-grid]');
  const select = document.querySelector('[data-sort]');
  if (grid && select) {
    const cards = [...grid.children];
    const sorters = {
      popular: (a, b) => b.dataset.sold - a.dataset.sold,
      new: (a, b) => b.dataset.added - a.dataset.added,
      price: (a, b) => a.dataset.price - b.dataset.price,
    };
    select.addEventListener('change', () => {
      const sorted = [...cards].sort(sorters[select.value] || sorters.popular);
      sorted.forEach((card, i) => {
        card.style.setProperty('--i', i % 8);
        card.classList.add('is-in');
        grid.appendChild(card);
      });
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
    // Arrasto não pode terminar abrindo o produto.
    rail.addEventListener('click', (e) => { if (moved > 6) { e.preventDefault(); e.stopPropagation(); moved = 0; } }, true);
  });

  // Barra de compra no celular: aparece quando o botão principal sai da tela.
  const buybar = document.querySelector('[data-buybar]');
  const mainCta = document.querySelector('.product__info .btn--cta');
  if (buybar && mainCta) {
    if (!('IntersectionObserver' in window)) buybar.classList.add('is-static');
    else new IntersectionObserver(([entry]) => {
      buybar.classList.toggle('is-on', !entry.isIntersecting && entry.boundingClientRect.top < 0);
    }).observe(mainCta);
  }
})();
