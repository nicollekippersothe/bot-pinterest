// Grava um "screen recording" do site em 1080x1920: rola a home, abre um produto e volta.
const fs = require('fs'), path = require('path'), http = require('http'), { chromium } = require('playwright');
const ROOT = path.join(__dirname, '../public');
const OUT = path.join(__dirname, 'frames');
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]);
  let f = path.join(ROOT, p);
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(r);
}).listen(8765);

let n = 0;
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  for (const f of fs.readdirSync(OUT)) fs.unlinkSync(path.join(OUT, f));
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: 432, height: 768 }, deviceScaleFactor: 2.5, isMobile: true, hasTouch: true });
  const shot = async () => pg.screenshot({ path: path.join(OUT, String(n++).padStart(4, '0') + '.png') });
  const hold = async s => { for (let i = 0; i < s * 30; i++) await shot(); };
  const scroll = async (px, s) => {
    const y0 = await pg.evaluate(() => scrollY); const k = Math.round(s * 30);
    for (let i = 1; i <= k; i++) {
      const t = i / k, e = t < .5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
      await pg.evaluate(y => scrollTo(0, y), y0 + px * e); await shot();
    }
  };
  const go = async url => { await pg.goto('http://localhost:8765' + url, { waitUntil: 'networkidle' }); await pg.evaluate(() => document.fonts.ready); await pg.waitForTimeout(300); };

  await go('/achados/');
  await hold(1.5);
  await scroll(700, 2.5); await hold(0.6);
  await scroll(1400, 4); await hold(0.6);
  // abre o primeiro produto visível
  const href = await pg.evaluate(() => { const a = [...document.querySelectorAll('a[href*="/p/"]')].find(a => a.getBoundingClientRect().top > 100); return a && a.getAttribute('href'); });
  if (href) {
    await go(new URL(href, 'http://localhost:8765/achados/').pathname);
    await hold(1.8); await scroll(600, 2.5); await hold(1.2);
  }
  await go('/achados/'); await hold(1.5);
  await b.close(); srv.close();
  console.log('frames', n);
})();
