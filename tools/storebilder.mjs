// Skärmbilder till App Store (Carl 2026-12-11: ja till inskick) ur spelet självt, i appläget (?app=1, mobilgrafiken).
//   node tools/serve.mjs 8833   (i ett annat fönster)
//   PORT=8833 node tools/storebilder.mjs [en|sv]   → app/store/skarmbilder/<en|sv>/iphone-N.png (2622×1206) + ipad-N.png (2752×2064)
// Lopp: bottar kör spelarens bil (?auto&bot) på olika banor. Renderingen sätts till full upplösning före varje bild,
// så att den dynamiska upplösningen (main.js) inte gör bilden suddig.
// Granskningsbilden för köpen: GRANSKNING=1 → app/store/iap/granskning.jpg (butiken, 2208×1242).
// PPO=1 (p7): första bilden till produktsidetestet, hela klungan om 20 bilar som knuffas (högre kamera, minst 15 bilar
// framför) → app/store/ppo/<en|sv>/iphone-0-klunga.png. Bästa av tre försök (flest bilar i bild).
import { createRequire } from 'module';
import { mkdirSync } from 'fs';
const require = createRequire('D:/Qisy/QISYFrontend/QISYFrontend-1/package.json');
const { chromium } = require('playwright');
const base = process.env.BASE || `http://localhost:${process.env.PORT || 8833}/`;
const SPRAK = process.argv[2] ? [process.argv[2]] : ['en', 'sv'];
const ENHET = { iphone: { vp: [874, 402], dpr: 3 }, ipad: { vp: [1376, 1032], dpr: 2 } };
// [bana, minsta antal sekunder in i loppet, fordon]
const LOPP = [['snoberget', 4, 'stock'], ['neon', 4, 'formel'], ['vulkan', 9, 'bigfoot'], ['stad', 4, 'polis']];
const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const fel = [];

async function sida(enhet, lang, extra = {}) {
  const E = ENHET[enhet];
  const ctx = await browser.newContext({ viewport: { width: E.vp[0], height: E.vp[1] }, deviceScaleFactor: E.dpr, isMobile: true, hasTouch: true, locale: lang === 'en' ? 'en-US' : 'sv-SE' });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => fel.push(`${enhet}/${lang}: ${e.message}`));
  await p.route('https://knuffrakan.8bitcat.io/**', (r) => {
    const u = new URL(r.request().url()).pathname;
    if (u.startsWith('/rum/')) return r.continue();
    const svar = u === '/registrera' ? { ok: true, kod: 'K7Q2PX' }
      : u === '/van/lista' ? { ok: true, vanner: [{ kod: 'HENRY2', namn: 'Henry', inne: true, rum: 'FIKA', vanstreak: 6 }, { kod: 'ABCDEF', namn: 'Doris', inne: true, rum: null, vanstreak: 2 }, { kod: 'QWERTY', namn: 'Sam', inne: false, rum: null, vanstreak: 0 }] }
        : { ok: true };
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(svar) });
  });
  await p.addInitScript(([l, x]) => {
    try {
      localStorage.setItem('knuff_lang', l); localStorage.setItem('knuff_namn', l === 'en' ? 'Alex' : 'Kalle');
      for (const [k, v] of Object.entries(x)) localStorage.setItem(k, v);
    } catch { /* ok */ }
  }, [lang, extra]);
  return { ctx, p };
}
const skarp = (p, dpr) => p.evaluate((d) => { const g = window.__game; g.renderer.setPixelRatio(d); }, dpr);

async function lopp(enhet, lang, [bana, sek, kind], fil, klunga = 0) {
  const { ctx, p } = await sida(enhet, lang, { knuff_bana: bana });
  // fordonet: en slumpad lack med valt fordon i knuff_spec (webbläget, där alla fordon är öppna; loppets HUD är densamma).
  // Specen läggs in före sidans skript vid nästa laddning (annars skriver sidan över den).
  await p.goto(`${base}?mobil=1&lang=${lang}`);
  await p.waitForFunction(() => window.__game, null, { timeout: 120000 });
  const spec = await p.evaluate((k) => import('./js/livery.js?v=' + document.documentElement.dataset.v).then((m) => {
    const s = m.randomSpec(Math.floor(Math.random() * 1e6), ''); s.number = 8; s.kind = k; return JSON.stringify(s);
  }), kind);
  await p.addInitScript((s) => { try { localStorage.setItem('knuff_spec', s); } catch { /* ok */ } }, spec);
  await p.goto(`${base}?mobil=1&auto&bot&lang=${lang}`);
  await p.waitForFunction(() => window.__game?.race.phase === 'race', null, { timeout: 120000 });
  if (klunga) {
    // PPO: högre kamera (läge 1). Räknar bilarna som syns i bild (projicerade in i kameran, framför den) var 150 ms
    // 3–9 s in i loppet, och tar bilden när flest syns och min bil står på hjulen (ingen «upp och ner»-ruta).
    await p.evaluate(() => { window.__game.cam.mode = 1; });
    let bast = 0; const t1 = Date.now();
    await p.waitForTimeout(3000);   // efter KÖR! och de första meterna, när knuffandet har börjat
    while (Date.now() - t1 < 9000) {
      const n = await p.evaluate(() => {
        const g = window.__game, cam = g.camera || g.cam.camera, me = g.me;
        if (!cam || !document.getElementById('flipm')?.classList.contains('hidden') || me.rstate) return 0;
        let n = 0; const v = cam.position.clone();
        for (const c of g.cars) { if (c === me || c.dead || !c.view?.group) continue; v.copy(c.view.group.position).project(cam); if (v.z < 1 && Math.abs(v.x) < 0.95 && Math.abs(v.y) < 0.9) n++; }
        return n;
      });
      if (n > bast) { await skarp(p, ENHET[enhet].dpr); await p.screenshot({ path: fil }); bast = n; if (n >= 19) break; }
      await p.waitForTimeout(150);
    }
    console.log(`  ${fil}: ${bast} bilar i bild`);
    await ctx.close();
    return bast;
  }
  // vänta på ett ögonblick med klungan framför: minst 4 bilar 5–70 m före spelaren (efter minst 4 s, högst sek+20 s)
  const t0 = Date.now();
  await p.waitForTimeout(sek * 1000);
  while (Date.now() - t0 < (sek + 20) * 1000) {
    const n = await p.evaluate(() => { const g = window.__game, me = g.me; return g.cars.filter((c) => c !== me && !c.dead && (() => { const d = g.track.sdist(c.trk.s, me.trk.s); return d > 5 && d < 70 && Math.abs(c.trk.lat - me.trk.lat) < 30; })()).length; });
    if (n >= 4) break;
    await p.waitForTimeout(400);
  }
  await skarp(p, ENHET[enhet].dpr); await p.waitForTimeout(300);
  await p.screenshot({ path: fil });
  console.log(`  ${fil}`);
  await ctx.close();
}

async function menyer(enhet, lang, dir, n0) {
  const { ctx, p } = await sida(enhet, lang);
  const klick = (sel) => p.click(sel, { timeout: 3000 }).catch(() => p.evaluate((s) => document.querySelector(s)?.click(), sel));
  await p.goto(`${base}?app=1&mobil=1&testkop=1&lang=${lang}`);
  await p.waitForFunction(() => window.__game && !document.getElementById('menu').classList.contains('hidden'), null, { timeout: 120000 });
  // lite framsteg, så att garaget och menyn ser ut som efter några lopp
  await p.evaluate(() => import('./js/prog.js?v=' + document.documentElement.dataset.v).then((m) => { const P = m.P(); P.kr = 7450; P.stat.race = Math.max(P.stat.race || 0, 12); m.spara(); }));
  await p.waitForTimeout(2500);
  if (await p.isVisible('#bonuspop')) { await klick('#btaget'); await p.waitForTimeout(400); }
  const shot = async (n) => { await skarp(p, ENHET[enhet].dpr); await p.waitForTimeout(300); const f = `${dir}/${enhet}-${n}.png`; await p.screenshot({ path: f }); console.log(`  ${f}`); };
  await shot(n0);
  await klick('#garagebtn'); await p.waitForTimeout(1500);
  await shot(n0 + 1);
  await klick('#gdone'); await p.waitForTimeout(500);
  await klick('#vanbtn'); await p.waitForTimeout(1200); await shot(n0 + 2);
  await ctx.close();
}

async function granskningsbild() {
  // köpen i butiken, iPhone 8 Plus-storlek på tvären (2208×1242 = 736×414 @3), JPEG
  mkdirSync('app/store/iap', { recursive: true });
  const ctx = await browser.newContext({ viewport: { width: 736, height: 414 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: 'en-US' });
  const p = await ctx.newPage();
  await p.route('https://knuffrakan.8bitcat.io/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }));
  await p.addInitScript(() => { localStorage.setItem('knuff_lang', 'en'); localStorage.setItem('knuff_namn', 'Alex'); });
  await p.goto(`${base}?app=1&testkop=1&lang=en`);
  await p.waitForFunction(() => window.__game && !document.getElementById('menu').classList.contains('hidden'), null, { timeout: 120000 });
  await p.waitForTimeout(2000);
  if (await p.isVisible('#bonuspop')) await p.click('#btaget').catch(() => {});
  await p.click('#butikbtn').catch(() => p.evaluate(() => document.getElementById('butikbtn').click()));
  await p.waitForTimeout(1000);
  await p.screenshot({ path: 'app/store/iap/granskning.jpg', type: 'jpeg', quality: 90 });
  console.log('  app/store/iap/granskning.jpg');
  await ctx.close();
}

if (process.env.GRANSKNING) { await granskningsbild(); }
else if (process.env.PPO) for (const lang of SPRAK) {
  const dir = `app/store/ppo/${lang}`; mkdirSync(dir, { recursive: true });
  let bast = 0;
  for (let i = 0; i < 3 && bast < 18; i++) {
    const f = `${dir}/forsok-${i}.png`, n = await lopp('iphone', lang, ['snoberget', 0, 'stock'], f, 1);
    if (n > bast) { bast = n; (await import('fs')).copyFileSync(f, `${dir}/iphone-0-klunga.png`); }
  }
  console.log(`${lang}: bästa ${bast} bilar`);
}
else for (const lang of SPRAK) {
  const dir = `app/store/skarmbilder/${lang}`;
  mkdirSync(dir, { recursive: true });
  for (const enhet of Object.keys(ENHET)) {
    if (process.env.ENHET && process.env.ENHET !== enhet) continue;
    console.log(`${lang} ${enhet}:`);
    // bild 1–2 lopp, 3 menyn, 4 garaget, 5 vänner, 6–7 fler lopp
    await lopp(enhet, lang, LOPP[0], `${dir}/${enhet}-1.png`);
    await lopp(enhet, lang, LOPP[1], `${dir}/${enhet}-2.png`);
    await menyer(enhet, lang, dir, 3);
    await lopp(enhet, lang, LOPP[2], `${dir}/${enhet}-6.png`);
    await lopp(enhet, lang, LOPP[3], `${dir}/${enhet}-7.png`);
  }
}
console.log(fel.length ? 'SIDFEL:\n' + fel.join('\n') : 'inga sidfel');
await browser.close();
