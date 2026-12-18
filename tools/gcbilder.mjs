// Ritar Game Center-prestationernas bilder (tools/gcbilder.html) och sparar dem i app/gc/<id>.png (512×512, RGB utan alfa).
//   node tools/gcbilder.mjs     (servern: node tools/serve.mjs 8810)
import fs from 'fs';
import { createRequire } from 'module';
const require = createRequire('D:/Qisy/QISYFrontend/QISYFrontend-1/package.json');
const { chromium } = require('playwright');
const b = await chromium.launch();
const p = await b.newPage();
p.on('pageerror', (e) => console.log('FEL', e.message));
await p.goto(`http://localhost:${process.env.PORT || 8810}/tools/gcbilder.html`);
const bilder = await p.waitForFunction(() => window.__bilder, null, { timeout: 60000 }).then((h) => h.jsonValue());
fs.mkdirSync('app/gc', { recursive: true });
for (const [id, url] of Object.entries(bilder)) fs.writeFileSync(`app/gc/${id}.png`, Buffer.from(url.split(',')[1], 'base64'));
await p.screenshot({ path: 'tools/out/gcbilder.png', fullPage: true });
console.log('✓', Object.keys(bilder).length, 'bilder i app/gc');
await b.close();
