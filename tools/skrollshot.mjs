// Skärmdumpar av skrollmarkeringen «Dra för mer ▼» (js/skroll.js) på dator och telefon, båda språken.
//   node tools/serve.mjs 8810   (i ett annat fönster)
//   node tools/skrollshot.mjs   → tools/out/skroll-<sprak>-<storlek>-<panel>.png, exit 1 om markeringen saknas
//                                  eller hamnar utanför panelen
import { createRequire } from 'module';
const require = createRequire('D:/Qisy/QISYFrontend/QISYFrontend-1/package.json');
const { chromium } = require('playwright');
const base = process.env.BASE || `http://localhost:${process.env.PORT || 8810}/`;
const STORLEKAR = { dator: { width: 1280, height: 720 }, tel: { width: 844, height: 390 } };
let fel = 0;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
for (const sprak of ['sv', 'en']) for (const [namn, vp] of Object.entries(STORLEKAR)) {
  const page = await browser.newPage({ viewport: vp, hasTouch: namn === 'tel', isMobile: namn === 'tel' });
  const sidfel = [];
  page.on('pageerror', (e) => sidfel.push(String(e)));
  await page.goto(`${base}?lang=${sprak}${namn === 'tel' ? '&mobil=1' : ''}`);
  await page.waitForSelector('#menu:not(.hidden)', { timeout: 60000 });
  await page.waitForTimeout(1500);
  const koll = async (panel) => {
    await page.waitForTimeout(700);
    const r = await page.evaluate((sel) => {
      const el = document.querySelector(sel);
      const h = [...el.querySelectorAll('.skrollhint')].find((x) => x.closest(sel.split(' ')[0]) === el);
      const kan = el.scrollHeight > el.clientHeight + 12;
      if (!h) return { kan, finns: false };
      const b = h.getBoundingClientRect(), p = el.getBoundingClientRect();
      const syns = h.classList.contains('pa') && b.bottom <= Math.min(p.bottom, innerHeight) + 1 && b.top >= p.top && b.height > 0;
      return { kan, finns: true, syns, text: h.textContent, x: Math.round(b.x), y: Math.round(b.y), h: Math.round(b.height) };
    }, panel);
    const ok = !r.kan || (r.finns && r.syns);
    if (!ok) fel++;
    console.log(`${ok ? '✓' : '✗'} ${sprak} ${namn} ${panel.padEnd(9)} skrollar=${r.kan} ${r.finns ? `syns=${r.syns} «${r.text}» @${r.x},${r.y} h${r.h}` : 'ingen markering'}`);
    await page.screenshot({ path: `tools/out/skroll-${sprak}-${namn}-${panel.replace('#', '')}.png` });
  };
  await koll('#menu');
  await page.click('#garagebtn'); await koll('#garage'); await page.click('#gdone');
  await page.waitForTimeout(400);
  await page.click('#labbtn').catch(() => {}); await page.waitForTimeout(800);
  if (await page.isVisible('#ljudlabb')) { await koll('#ljudlabb'); await page.click('#ldone'); }
  if (sidfel.length) { fel++; console.log('✗ sidfel:', sidfel.join(' | ')); }
  await page.close();
}
await browser.close();
console.log(fel ? `${fel} fel` : 'ALLT OK');
process.exit(fel ? 1 : 0);
