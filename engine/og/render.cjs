// Gera public/achados/assets/og-home.jpg (1200x630) a partir de engine/og/home.html.
// Uso: node engine/og/render.cjs
const path = require('node:path');
const { chromium } = require('playwright');
const sharp = require('sharp');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.goto('file://' + path.join(__dirname, 'home.html'));
  await page.evaluate(() => document.fonts.ready);
  const png = await page.screenshot();
  await browser.close();
  const out = path.join(__dirname, '../../public/achados/assets/og-home.jpg');
  await sharp(png).jpeg({ quality: 84, mozjpeg: true }).toFile(out);
  console.log(out);
})();
