// Före/efter-bilder av alla menyer och paneler (Carl 2026-12-10: «arbeta om alla menyer så att de blir snyggare»).
//   node tools/serve.mjs 8810   (i ett annat fönster)
//   PREFIX=efter node tools/designshot.mjs   → tools/out/design/<prefix>-<panel>-<storlek>.png
//   (PREFIX=fore före ändringen; SPRAK=en ger engelska och «-en» i namnet; STORLEK=tel844 bara en storlek)
// Telefonen på tvären 844×390 och 932×430 (pekskärm), datorn 1280×720.
import { createRequire } from 'module';
import { mkdirSync } from 'fs';
const require = createRequire('D:/Qisy/QISYFrontend/QISYFrontend-1/package.json');
const { chromium } = require('playwright');
const base = process.env.BASE || `http://localhost:${process.env.PORT || 8810}/`;
const PREFIX = process.env.PREFIX || 'efter';
const EN = process.env.SPRAK === 'en';
const STORLEKAR = { tel844: [844, 390, true], tel932: [932, 430, true], dator: [1280, 720, false] };
mkdirSync('tools/out/design', { recursive: true });
const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const errors = [];
for (const [namn, [w, h, tel]] of Object.entries(STORLEKAR)) {
  if (process.env.STORLEK && process.env.STORLEK !== namn) continue;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: tel ? 2 : 1, isMobile: tel, hasTouch: tel, locale: EN ? 'en-US' : 'sv-SE' });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(`${namn}: ${e.message}`));
  await p.route('https://knuffrakan.8bitcat.io/**', (r) => {
    const u = new URL(r.request().url()).pathname;
    if (u.startsWith('/rum/')) return r.continue();
    const svar = u === '/registrera' ? { ok: true, kod: 'TEST22' }
      : u === '/van/lista' ? { ok: true, vanner: [{ kod: 'HENRY2', namn: 'Henry', inne: true, rum: 'HEJ', vanstreak: 3 }, { kod: 'ABCDEF', namn: 'Doris', inne: false, rum: null, vanstreak: 0 }] }
        : { ok: true };
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(svar) });
  });
  await p.addInitScript(() => { try { localStorage.setItem('knuff_namn', 'Tester'); } catch { /* ok */ } });
  const shot = (panel) => p.screenshot({ path: `tools/out/design/${PREFIX}-${panel}-${namn}${EN ? '-en' : ''}.png` });
  const klick = (sel) => p.click(sel, { timeout: 3000 }).catch(() => p.evaluate((s) => document.querySelector(s)?.click(), sel));
  const vanta = (ms) => p.waitForTimeout(ms);
  await p.goto(base + '?app=1&testkop=1&bonus=1');
  await p.waitForFunction(() => window.__game && !document.getElementById('menu').classList.contains('hidden'), null, { timeout: 90000 });
  await vanta(2200);
  if (await p.isVisible('#bonuspop')) { await shot('bonus'); await klick('#btaget'); await vanta(400); }
  await shot('meny');
  await klick('#garagebtn'); await vanta(900); await shot('garage');
  // köprutan för ett låst fordon: saldot räcker inte (formelbilen 3 000) / räcker (UFO, efter att saldot fyllts på) / köpt
  const satKr = (kr) => p.evaluate((k) => import('./js/prog.js?v=' + document.documentElement.dataset.v).then((m) => { m.P().kr = k; m.spara(); }), kr);
  await satKr(1200);
  await klick('#gkind [data-kind="formel"]'); await vanta(700); await shot('garage-kop-racker-inte');
  await satKr(20000);
  await klick('#gkind [data-kind="ufo"]'); await vanta(700); await shot('garage-kop-racker');
  await klick('#gkopk'); await vanta(500); await shot('garage-kopt');
  await klick('#gkind [data-kind="stock"]'); await vanta(300);
  await p.evaluate(() => document.getElementById('garage').scrollTo(0, 0));
  await klick('.gtabs [data-tab="gear"]'); await vanta(400); await shot('tillbehor'); await klick('#gdone'); await vanta(400);
  await klick('#labbtn'); await vanta(900); await shot('ljudlabb'); await klick('#ldone'); await vanta(300);
  await klick('#musbtn'); await vanta(700); await shot('musik'); await klick('#mdone'); await vanta(300);
  if (await p.isVisible('#mtouch')) await klick('#mtouch'); else await p.evaluate(() => document.getElementById('tsetpop').classList.remove('hidden'));
  await vanta(400); await shot('styrning');
  await p.evaluate(() => document.getElementById('tsetpop').classList.add('hidden'));
  await klick('#butikbtn'); await vanta(400); await shot('butik');
  await klick('#butik [data-kop="kr30000"]'); await vanta(1200); await shot('butik-kopt');
  await klick('#butik [data-kop="start"]'); await vanta(600);
  await p.evaluate(() => { const b = document.getElementById('butik'); b.scrollTo(0, b.scrollHeight); }); await vanta(400); await shot('butik-agt');
  await klick('#butik .aclose'); await vanta(300);
  await klick('#vanbtn'); await vanta(900); await shot('vanner'); await klick('#vanner .aclose'); await vanta(300);
  await klick('#roomopen'); await vanta(200); await p.fill('#roomin', 'D' + Math.floor(Math.random() * 90000 + 10000)); await vanta(300); await shot('rum');
  await klick('#roomgo');
  await p.waitForFunction(() => window.__game?.me && window.__game.race.phase === 'lobby', null, { timeout: 60000 }).catch(() => console.log('(kom inte till lobbyn)'));
  await vanta(1800); await shot('lobby');
  await p.evaluate(() => { const g = window.__game; return import('./js/ai.js?v=' + document.documentElement.dataset.v).then((m) => { g.me.brain = new m.BotBrain(Math.random); }); });
  await klick('#lstart');
  await p.waitForFunction(() => window.__game.race.phase === 'race', null, { timeout: 60000 }).catch(() => console.log('(racet startade inte)'));
  await vanta(4000); await shot('lopp');
  await p.evaluate(() => { const g = window.__game; for (const c of g.cars) { c.finished = true; c.finishT = 200 + Math.random() * 30; } g.race.end(); });
  await vanta(1600); await shot('resultat');
  console.log(`${namn}: klar`);
  await ctx.close();
}
console.log(errors.length ? 'SIDFEL:\n' + errors.join('\n') : 'inga sidfel');
await browser.close();
