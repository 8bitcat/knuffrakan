// Kollar upplösningen i mobilläget på en simulerad iPhone (3× skärm): startnivå, minikartans pixlar,
// menyloggan, och att den dynamiska upplösningen bara rör sig mellan 1,25 och 2. Skärmbild i tools/out/upplosning-*.png.
//   node tools/serve.mjs 8810   (i ett annat fönster)
//   node tools/upplosning.mjs [sekunder i racet, standard 20]
import { createRequire } from 'module';
const require = createRequire('D:/Qisy/QISYFrontend/QISYFrontend-1/package.json');
const { chromium } = require('playwright');
const base = process.env.BASE || `http://localhost:${process.env.PORT || 8810}/`;
const S = +(process.argv[2] || 20);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
const fel = [];
page.on('pageerror', (e) => fel.push(String(e)));
await page.goto(`${base}?mobil=1&auto&bot`);
await page.waitForFunction(() => window.__fps !== undefined, null, { timeout: 90000 });
await page.waitForTimeout(1500);
let ok = true;
const r0 = await page.evaluate(() => {
  const g = document.querySelector('#game'), m = document.querySelector('#minimap'), l = document.querySelector('#menulogo canvas');
  return { canvas: `${g.width}×${g.height}`, css: `${g.clientWidth}×${g.clientHeight}`, karta: `${m.width}×${m.height}`, logga: l ? `${l.width}×${l.height}` : '-' };
});
console.log('start:', JSON.stringify(r0));
if (!r0.karta.startsWith('660')) { ok = false; console.log('✗ minikartan ritas inte i 3×'); }
const nivaer = new Set();
for (let i = 0; i < S; i++) {
  await page.waitForTimeout(1000);
  const v = await page.evaluate(() => ({ pr: +(document.querySelector('#game').width / document.querySelector('#game').clientWidth).toFixed(2), fps: window.__fps }));
  nivaer.add(v.pr);
  if (i % 5 === 4) console.log(`  ${i + 1} s: upplösning ${v.pr}× · ${v.fps} fps`);
}
const lista = [...nivaer].sort();
console.log('nivåer som användes:', lista.join(', '));
if (lista.some((p) => p < 1.24 || p > 2.01)) { ok = false; console.log('✗ upplösningen utanför 1,25–2'); }
await page.screenshot({ path: 'tools/out/upplosning-race.png' });
if (fel.length) { ok = false; console.log('✗ sidfel:', fel.join(' | ')); }
await browser.close();
console.log(ok ? 'ALLT OK' : 'FEL');
process.exit(ok ? 0 : 1);
