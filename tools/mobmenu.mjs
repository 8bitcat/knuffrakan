// Menyerna på en telefon på tvären: skärmdumpar + kontroll att knapparna är ≥ 44 pt och att inget hamnar utanför skärmen.
// node tools/mobmenu.mjs   (844×390 och 932×430, DPR 3, pekskärm)  → tools/out/mob-<vy>-<bredd>.png
import { createRequire } from 'module';
const require = createRequire('D:/Qisy/QISYFrontend/QISYFrontend-1/package.json');
const { chromium } = require('playwright');
// SPRAK=en kör spelet på engelska (webbläsarens språk), annars svenska
const LOCALE = process.env.SPRAK === 'en' ? 'en-US' : 'sv-SE';
const base = `http://localhost:${process.env.PORT || 8810}/`;
const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const errors = [], problems = [];

// alla synliga knappar/fält i en panel: mät storlek och om de ligger innanför skärmen (efter att panelen skrollats dit)
async function check(p, tag, sel) {
  const r = await p.evaluate((sel) => {
    const root = document.querySelector(sel);
    if (!root) return { missing: true };
    const vis = (e) => { const s = getComputedStyle(e); const b = e.getBoundingClientRect(); return s.display !== 'none' && s.visibility !== 'hidden' && b.width > 0 && b.height > 0 && !e.closest('.hidden'); };
    const out = [];
    const W = innerWidth, H = innerHeight;
    for (const e of root.querySelectorAll('button, input, select, .opt, [data-ts]')) {
      if (!vis(e)) continue;
      e.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      const b = e.getBoundingClientRect();
      const name = (e.id ? '#' + e.id : '') + (e.textContent || e.value || e.type || '').trim().slice(0, 18);
      const small = e.type !== 'range' && e.type !== 'color' && e.type !== 'checkbox' && Math.min(b.width, b.height) < 43.5;
      const outside = b.left < -1 || b.top < -1 || b.right > W + 1 || b.bottom > H + 1;
      if (small || outside) out.push(`${name} ${Math.round(b.width)}×${Math.round(b.height)} @${Math.round(b.left)},${Math.round(b.top)}${outside ? ' UTANFÖR' : ''}`);
    }
    root.scrollTop = 0; root.querySelectorAll('*').forEach((x) => { if (x.scrollTop) x.scrollTop = 0; });
    const rb = root.getBoundingClientRect();
    return { box: `${Math.round(rb.left)},${Math.round(rb.top)} ${Math.round(rb.width)}×${Math.round(rb.height)}`, scroll: root.scrollHeight > root.clientHeight + 2, docScroll: document.documentElement.scrollWidth > W + 1, out };
  }, sel);
  if (r.missing) { problems.push(`${tag}: ${sel} saknas`); return; }
  console.log(`  ${tag.padEnd(20)} ruta ${r.box}${r.scroll ? ' (skrollar)' : ''}${r.docScroll ? ' SIDAN SKROLLAR i sidled!' : ''}${r.out.length ? '\n     ' + r.out.join('\n     ') : '  ok'}`);
  if (r.docScroll) problems.push(`${tag}: sidan skrollar i sidled`);
  for (const o of r.out) problems.push(`${tag}: ${o}`);
}
const shot = (p, name, w) => p.screenshot({ path: `tools/out/mob-${name}-${w}.png` });

for (const [w, h] of [[844, 390], [932, 430]]) {
  console.log(`\n== ${w}×${h} ==`);
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: LOCALE });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(`${w}: ${e.message}`));
  await p.goto(base);
  await p.waitForFunction(() => window.ready === true, null, { timeout: 90000 });
  await p.waitForTimeout(800);
  await shot(p, 'meny', w); await check(p, 'meny', '#menu');

  await p.tap('#garagebtn'); await p.waitForTimeout(900);
  await shot(p, 'garage-utseende', w); await check(p, 'garage utseende', '#garage');
  await p.evaluate(() => { const g = document.getElementById('garage'); g.scrollTop = g.scrollHeight; });
  await p.waitForTimeout(200); await shot(p, 'garage-utseende-ner', w);
  await p.tap('#gdone'); await p.waitForTimeout(500);
  await p.tap('#gearbtn'); await p.waitForTimeout(900);
  await shot(p, 'garage-tillbehor', w); await check(p, 'garage tillbehör', '#garage');
  await p.tap('#gdone'); await p.waitForTimeout(500);

  await p.tap('#labbtn'); await p.waitForTimeout(1200);
  await shot(p, 'ljudlabb', w); await check(p, 'ljudlabb', '#ljudlabb');
  await p.tap('#ldone'); await p.waitForTimeout(500);

  await p.tap('#musbtn'); await p.waitForTimeout(700);
  await shot(p, 'musik', w); await check(p, 'musik', '#musik');
  await p.tap('#mdone'); await p.waitForTimeout(400);

  await p.tap('#mtouch'); await p.waitForTimeout(400);
  await shot(p, 'styrning', w); await check(p, 'styrning', '#tsetpop');
  await p.tap('#tsetdone'); await p.waitForTimeout(300);

  await p.tap('#roomopen'); await p.waitForTimeout(300);
  await p.keyboard.type('Mobil' + w); await p.waitForTimeout(300);
  await shot(p, 'rum', w); await check(p, 'rumsruta', '#roompop');
  await p.keyboard.press('Enter');
  await p.waitForFunction(() => window.__game?.me && window.__game.race.phase === 'lobby', null, { timeout: 60000 });
  await p.waitForTimeout(1500);
  await shot(p, 'lobby', w); await check(p, 'lobby', '#lobby'); await check(p, 'spel-hud (lobby)', '#hud');
  await p.tap('#lobby .lhead'); await p.waitForTimeout(300);
  await shot(p, 'lobby-liten', w);
  await p.tap('#lobby .lhead'); await p.waitForTimeout(300);
  await ctx.close();

  // ett lopp med bottar: HUD + pekknappar, och resultatlistan
  const ctx2 = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: LOCALE });
  const q = await ctx2.newPage();
  q.on('pageerror', (e) => errors.push(`${w} lopp: ${e.message}`));
  await q.goto(base + '?auto&bot');
  await q.waitForFunction(() => window.ready === true && window.__game?.me && window.__game.race.phase === 'race', null, { timeout: 120000 });
  await q.waitForTimeout(2500);
  await shot(q, 'lopp', w); await check(q, 'lopp-hud', '#hud');
  await q.evaluate(() => { const g = window.__game; g.cars.slice(0, 3).forEach((c, i) => { c.finished = true; c.finishT = 140 + i * 1.7; c.finishPlace = i + 1; c.raceStats.kos = i; }); g.race.finishCount = 3; g.race.update(1 / 60); g.race.end(); });
  await q.waitForTimeout(1500);
  await shot(q, 'resultat', w); await check(q, 'resultat', '#results');
  await ctx2.close();
}
console.log('\n' + (problems.length ? `${problems.length} anmärkningar:\n` + problems.join('\n') : 'inga anmärkningar'));
console.log(errors.length ? 'FEL:\n' + errors.join('\n') : 'inga sidfel');
await browser.close();
