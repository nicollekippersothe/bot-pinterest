// Moldura de celular (PNG com a tela transparente) para sobrepor à gravação do site.
const fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const F = path.join(__dirname, '../public/achados/assets/fonts');
const html = `<meta charset=utf-8><style>
@font-face{font-family:F;src:url(file://${F}/familjen-grotesk-latin.woff2)}
@font-face{font-family:G;src:url(file://${F}/gochi-hand-400-latin.woff2)}
html,body{margin:0;width:1080px;height:1920px;background:transparent;overflow:hidden;font-family:F}
.screen{position:absolute;left:198px;top:400px;width:684px;height:1216px;border-radius:56px;
  box-shadow:0 0 0 22px #111,0 0 0 26px #333,0 0 0 3000px #2547D0}
.notch{position:absolute;left:470px;top:418px;width:140px;height:40px;border-radius:20px;background:#111}
.top{z-index:2;position:absolute;top:110px;width:100%;text-align:center;color:#fff}
.top i{font-family:G;font-style:normal;font-size:84px;color:#FF8AA8;display:block;line-height:1}
.top b{font-size:92px;line-height:1.05;display:block}
.bot{z-index:2;position:absolute;top:1690px;width:100%;text-align:center;color:#fff;font-size:46px;font-weight:700}
.bot small{display:block;font-size:32px;font-weight:400;opacity:.85;margin-top:14px}
.toldo{z-index:2;position:absolute;top:0;width:100%;height:56px;background:repeating-linear-gradient(90deg,#2547D0 0 80px,#FFD23F 80px 160px)}
</style><div class=toldo></div><div class=top><i>achadinhos da Shopee</i><b>a partir de R$ 2</b></div>
<div class=screen></div><div class=notch></div>
<div class=bot>🔗 link na bio<small>bancadeachadinhos.vercel.app · #publi</small></div>`;
(async () => {
  fs.writeFileSync(path.join(__dirname, 'mock.html'), html);
  const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1080, height: 1920 } });
  await pg.goto('file://' + path.join(__dirname, 'mock.html')); await pg.evaluate(() => document.fonts.ready); await pg.waitForTimeout(300);
  await pg.screenshot({ path: path.join(__dirname, 'moldura.png'), omitBackground: true });
  await b.close();
})();
