// iPhone-ljudet: Capacitors filserver svarar ljudfiler med status 0 (ok = false) fast filen kom (APPLE-FEL.md).
// Provet låtsas samma svar för alla .mp3 och kollar att ljudfilerna ändå laddas och avkodas.
// node tools/iphoneljud.mjs   (kräver node tools/serve.mjs 8810)   → exit 1 om något ljud kastas bort
import { createRequire } from 'module';
const require = createRequire('D:/Qisy/QISYFrontend/QISYFrontend-1/package.json');
const { chromium } = require('playwright');
const base = process.env.BASE || 'http://localhost:8810/';
const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
await p.addInitScript(() => {
  const f0 = window.fetch.bind(window);
  window.__status0 = 0;
  window.fetch = async (u, o) => {
    const r = await f0(u, o);
    if (!/\.mp3(\?|$)/.test(String(u))) return r;
    window.__status0++;
    return { ok: false, status: 0, arrayBuffer: () => r.arrayBuffer(), blob: () => r.blob() };   // som WKWebView via Capacitor
  };
});
await p.goto(base + '?auto&bana=snoberget');
await p.waitForFunction(() => window.__game?.audio, null, { timeout: 60000 });
const res = await p.evaluate(async () => {
  const a = window.__game.audio;
  if (!a.ctx) a.ctx = new AudioContext();
  const namn = ['scr_loop', 'boom'].filter(Boolean);
  const cats = Object.keys(a.choice);
  const fel = [];
  for (const c of cats) { try { await a.preload(c); } catch (e) { fel.push(c + ': ' + e.message); } }
  return { status0: window.__status0, laddade: Object.keys(a.buf).length, fel, ex: Object.keys(a.buf).slice(0, 6) };
});
console.log(JSON.stringify(res));
await browser.close();
const ok = res.status0 > 0 && res.laddade > 0 && res.fel.length === 0 && !errors.length;
console.log(ok ? `✓ ${res.laddade} ljudfiler laddade fast servern svarade status 0 (${res.status0} hämtningar)` : '✗ ljud kastades bort: ' + JSON.stringify({ errors, ...res }));
process.exit(ok ? 0 : 1);
