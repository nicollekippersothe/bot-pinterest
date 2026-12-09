const fs = require('fs'), { chromium } = require('playwright');
const A = '/home/user/bot-pinterest/public/achados';
const items = fs.readdirSync(A + '/p').map(d => {
  const h = fs.readFileSync(`${A}/p/${d}/index.html`, 'utf8');
  const m = h.match(/<title>(.*) por R\$ ([\d.,]+) ·/); const id = d.split('-')[0];
  return m && fs.existsSync(`${A}/img/${id}.webp`) ? { t: m[1], p: m[2], v: parseFloat(m[2].replace('.', '').replace(',', '.')), id } : null;
}).filter(Boolean);
items.sort((a, b) => a.v - b.v);
const pick = []; const step = Math.floor(items.length / 6);
for (let i = 0; i < 6; i++) pick.push(items[i * step]);
const css = `@font-face{font-family:F;src:url(file://${A}/assets/fonts/familjen-grotesk-latin.woff2)}@font-face{font-family:G;src:url(file://${A}/assets/fonts/gochi-hand-400-latin.woff2)}
body{margin:0;width:1080px;height:1920px;font-family:F;background:#fff;overflow:hidden;position:relative}
.toldo{height:200px;background:repeating-linear-gradient(90deg,#2547D0 0 90px,#FFD23F 90px 180px)}
.brand{text-align:center;font-size:44px;font-weight:700;color:#2547D0;margin-top:60px}
.card{margin:30px 70px;border-radius:36px;padding:50px;text-align:center}
.card img{width:840px;height:840px;object-fit:contain;background:#fff;border-radius:24px}
h2{font-size:62px;line-height:1.15;color:#111;margin:70px 70px 0;text-align:center}
.tag{position:absolute;right:80px;top:1120px;background:#C9A574;padding:24px 44px;font-family:G;font-size:110px;transform:rotate(-6deg);box-shadow:0 8px 0 #0002}
.tag:before{content:"";position:absolute;top:14px;left:50%;width:26px;height:26px;border-radius:50%;background:#FF8AA8}
.n{position:absolute;left:100px;top:330px;font-family:G;font-size:100px;color:#2547D0;z-index:2}
.cover{background:#2547D0;color:#fff;height:1920px;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center}
.cover b{font-size:140px;line-height:1}.cover i{font-family:G;font-style:normal;font-size:110px;color:#FF8AA8}.cover p{font-size:50px;line-height:1.4}`;
const cells = ['#D6F36B', '#FFC89A', '#9FD8FF', '#FFC2D1'];
(async () => {
  const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1080, height: 1920 } });
  const shot = async (html, f) => { fs.writeFileSync(__dirname+'/t.html', `<meta charset=utf-8><style>${css}</style>` + html); await pg.goto('file://'+__dirname+'/t.html'); await pg.evaluate(() => document.fonts.ready); await pg.waitForTimeout(300); await pg.screenshot({ path: f }); };
  await shot(`<div class="cover"><i>achadinhos</i><b>a partir de<br>R$ ${pick[0].p}</b><p>que valem o clique<br>salva pra não perder 👇</p></div>`, 's0.png');
  for (const [i, x] of pick.entries()) {
    const t = x.t.length > 60 ? x.t.slice(0, 58).replace(/\s\S*$/, '') + '…' : x.t;
    await shot(`<div class="toldo"></div><div class="brand">Banca de Achadinhos</div><div class="n">#${i + 1}</div><div class="card" style="background:${cells[i % 4]}"><img src="file://${A}/img/${x.id}.webp"></div><h2>${t}</h2><div class="tag">R$ ${x.p}</div>`, `s${i + 1}.png`);
  }
  await shot(`<div class="cover"><i>gostou?</i><b>link na bio</b><p>bancadeachadinhos.vercel.app<br>preços de ${new Date().toLocaleDateString('pt-BR')}, podem mudar<br>#publi · links de afiliado</p></div>`, 's7.png');
  await b.close(); console.log(pick.map(x => x.t + ' R$' + x.p).join('\n'));
})();
