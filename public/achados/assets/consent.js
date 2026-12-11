// Aviso de cookies: o Google Analytics só carrega depois do "Aceitar".
(() => {
  const KEY = 'consent-ga';
  const id = document.querySelector('meta[name="ga-id"]')?.content;
  if (!id) return;

  const read = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
  const save = (v) => { try { localStorage.setItem(KEY, v); } catch {} };

  let loaded = false;
  const load = () => {
    if (loaded) return;
    loaded = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { dataLayer.push(arguments); };
    gtag('js', new Date());
    gtag('config', id, { anonymize_ip: true });
    const s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(id);
    document.head.appendChild(s);
  };

  const clearCookies = () => {
    const host = location.hostname.split('.').slice(-2).join('.');
    document.cookie.split(';').map((c) => c.split('=')[0].trim())
      .filter((n) => n.startsWith('_ga'))
      .forEach((n) => {
        for (const d of ['', '; domain=' + location.hostname, '; domain=.' + host]) {
          document.cookie = n + '=; Max-Age=0; path=/' + d;
        }
      });
  };

  const init = () => {
    const banner = document.querySelector('[data-consent]');
    const show = () => { if (banner) banner.hidden = false; };
    const hide = () => { if (banner) banner.hidden = true; };

    const choice = read();
    if (choice === 'yes') load();
    else if (choice !== 'no') show();

    document.querySelector('[data-consent-yes]')?.addEventListener('click', () => { save('yes'); hide(); load(); });
    document.querySelector('[data-consent-no]')?.addEventListener('click', () => {
      save('no'); hide(); clearCookies();
      if (loaded) location.reload();
    });
    document.querySelector('[data-consent-reset]')?.addEventListener('click', show);

    // Clique em "Ver na Shopee" vira evento no GA.
    document.addEventListener('click', (e) => {
      const a = e.target.closest?.('a[rel~="sponsored"]');
      if (a && loaded) gtag('event', 'click_oferta', { link_url: a.href, page_path: location.pathname });
      const tg = e.target.closest?.('a[data-telegram]');
      if (tg && loaded) gtag('event', 'click_telegram', { page_path: location.pathname });
    });
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
