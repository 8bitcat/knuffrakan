// Bilderna till App Store-händelsen (app/tools/asc-event.mjs bilder <id>): kortet 1920×1080 och sidan 1080×1920, JPEG,
// ur ett riktigt lopp (AI kör spelarens bil) på en vinterbana i skymning. Ingen text i bilden (Apple visar namnet själv).
//   node tools/eventbilder.mjs [id] [bana]      (servern: node tools/serve.mjs 8810)
import fs from 'fs';
import { createRequire } from 'module';
const require = createRequire('D:/Qisy/QISYFrontend/QISYFrontend-1/package.json');
const { chromium } = require('playwright');
const [id = 'nyarscupen', bana = 'snoberget'] = process.argv.slice(2);
const UT = `app/store/event/${id}`;
fs.mkdirSync(UT, { recursive: true });
const b = await chromium.launch({ args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 2, locale: 'en-US' });
await p.addInitScript((bana) => { try { localStorage.setItem('knuff_bana', bana); localStorage.setItem('knuff_guide', 'klar'); } catch {} }, bana);
await p.goto(`http://localhost:${process.env.PORT || 8810}/?auto&bot&lang=en`);
await p.waitForFunction(() => window.ready === true && window.__game?.race?.phase === 'race', null, { timeout: 120000 });
await p.waitForTimeout(9000);
// HUD bort: bara spelet
await p.addStyleTag({ content: '#hud, #touch, #toasts, #updbtn, #kbadge { display: none !important; }' });
await p.waitForTimeout(300);
const png = await p.screenshot({ type: 'png' });
// skala och beskär i en canvas: kortet = hela bilden i 1920×1080, sidan = mitten i 1080×1920
const p2 = await b.newPage();
const ut = await p2.evaluate(async (b64) => {
  const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
  const gor = (w, h, sx, sy, sw, sh) => { const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, w, h); return c.toDataURL('image/jpeg', 0.9); };
  const W = img.width, H = img.height, sw = Math.round(H * 1080 / 1920);
  return { kort: gor(1920, 1080, 0, 0, W, H), sida: gor(1080, 1920, Math.round((W - sw) / 2), 0, sw, H) };
}, png.toString('base64'));
for (const [n, u] of Object.entries(ut)) fs.writeFileSync(`${UT}/${n}.jpg`, Buffer.from(u.split(',')[1], 'base64'));
console.log(`✓ ${UT}/kort.jpg + sida.jpg`);
await b.close();
