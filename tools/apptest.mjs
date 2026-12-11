// Appens ekonomi och paneler (js/appui.js) på en telefon på tvären, utan att röra den riktiga servern (svaren låtsas).
// node tools/apptest.mjs   → tools/out/app-<vy>.png + kontroller (exit 1 om något fallerar)
//   1 meny med KR/streak + dagens bonus  2 butiken (?testkop=1) – köp startpaketet  3 garaget: låst fordon, köp för KR
//   4 vänner (låtsad vän i rum)  5 ett race med autopilot → KR efteråt
import { createRequire } from 'module';
const require = createRequire('D:/Qisy/QISYFrontend/QISYFrontend-1/package.json');
const { chromium } = require('playwright');
// SPRAK=en kör spelet på engelska (webbläsarens språk), annars svenska
const LOCALE = process.env.SPRAK === 'en' ? 'en-US' : 'sv-SE';
const base = `http://localhost:${process.env.PORT || 8810}/`;
const [W, H] = (process.env.SIZE || '844x390').split('x').map(Number);
const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: LOCALE });
const p = await ctx.newPage();
const errors = [], fel = [];
const ok = (villkor, text) => { console.log(`${villkor ? '✓' : '✗'} ${text}`); if (!villkor) fel.push(text); };
p.on('pageerror', (e) => errors.push(e.message));
p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const anrop = [];
await p.route('https://knuffrakan.8bitcat.io/**', (r) => {
  const u = new URL(r.request().url()).pathname; anrop.push(u);
  const svar = u === '/registrera' ? { ok: true, kod: 'TEST22' }
    : u === '/van/lista' ? { ok: true, vanner: [{ kod: 'HENRY2', namn: 'Henry', inne: true, rum: 'HEJ', titel: null, vanstreak: 3 }, { kod: 'ABCDEF', namn: 'Doris', inne: false, rum: null, vanstreak: 0 }] }
      : u === '/brevlada' ? { ok: true, saker: [{ id: 1, typ: 'kr', belopp: 300, fran: 'HENRY2', namn: 'Henry', varfor: 'present' }] }
        : { ok: true };
  r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(svar) });
});
await p.goto(base + '?mobil=1&testkop=1&app=1&bonus=1');
await p.waitForFunction(() => window.__game && !document.getElementById('menu').classList.contains('hidden'), null, { timeout: 90000 });
await p.waitForTimeout(1800);
const prog = () => p.evaluate(() => JSON.parse(localStorage.getItem('knuff_prog')));
await p.screenshot({ path: 'tools/out/app-bonus.png' });
ok(await p.isVisible('#bonuspop'), 'dagens bonus visas vid start');
const kr0 = (await prog()).kr;
await p.click('#btaget');
const kr1 = (await prog()).kr;
ok(kr1 === kr0 + 500 || kr1 === kr0 + 800, `bonusen gav pengar (${kr0} → ${kr1}, brevlådans present 300 kan ingå)`);
await p.waitForTimeout(400);
await p.screenshot({ path: 'tools/out/app-meny.png' });
ok(/KR/.test(await p.textContent('#kbadge')), 'KR syns i menyn: ' + (await p.textContent('#kbadge')).trim());

await p.click('#butikbtn'); await p.waitForTimeout(300);
await p.screenshot({ path: 'tools/out/app-butik.png' });
await p.click('[data-kop="start"]'); await p.waitForTimeout(400);
const s2 = await prog();
ok(s2.kop.start && s2.agda.includes('formel') && s2.agda.includes('polis'), 'startpaketet gav formel + polis');
await p.screenshot({ path: 'tools/out/app-butik-kopt.png' });
await p.click('#butik .aclose');

await p.click('#garagebtn'); await p.waitForTimeout(500);
await p.click('#gkind [data-kind="ufo"]'); await p.waitForTimeout(600);
await p.screenshot({ path: 'tools/out/app-garage-last.png' });
ok(await p.isVisible('#gbuy'), 'köpraden visas för ett låst fordon (UFO)');
await p.click('#gkind [data-kind="glass"]'); await p.waitForTimeout(400);
const fore = (await prog()).kr;
if (await p.isVisible('#gkopk')) { await p.click('#gkopk'); await p.waitForTimeout(300); }
const s3 = await prog();
ok(s3.agda.includes('glass') && s3.kr === fore - 4000, `glassbilen köpt för 4 000 KR (${fore} → ${s3.kr})`);
await p.click('#gkind [data-kind="ufo"]'); await p.waitForTimeout(300);
await p.click('#gdone'); await p.waitForTimeout(300);
const spec = await p.evaluate(() => JSON.parse(localStorage.getItem('knuff_spec')));
ok(spec.kind === 'glass', `stänger man garaget på ett låst fordon kör man det senaste egna (${spec.kind})`);

await p.click('#vanbtn'); await p.waitForTimeout(800);
await p.screenshot({ path: 'tools/out/app-vanner.png' });
ok((await p.textContent('#vanner')).includes('Henry') && (await p.textContent('#vanner')).includes('TEST22'), 'vänlistan och den egna koden visas');
await p.click('#vanner .aclose');

// ett race med autopilot (kort: hoppas över om SKIP_RACE=1)
if (!process.env.SKIP_RACE) {
  const fore2 = (await prog()).stat.race;
  await p.evaluate(() => { window.__game.me?.brain; });
  await p.evaluate(() => window.__solo());
  // vänta tills racet faktiskt har byggts (högre upplösning = långsammare i testwebbläsaren; fasta väntetider räckte inte)
  await p.waitForFunction(() => { const g = window.__game; return g?.race && g.me && g.cars?.length > 1; }, null, { timeout: 60000 });
  await p.waitForTimeout(500);
  await p.evaluate(() => { const g = window.__game; g.race.closeT = 0; });
  // avsluta racet direkt via resultatet (snabbare än att köra hela banan)
  await p.evaluate(() => { const g = window.__game; g.race.finishAll ? g.race.finishAll() : g.onRaceEnd(g.race.order ? g.race.order.map((c, i) => ({ place: i + 1, name: c.name, time: null, kos: 0, car: c })) : []); });
  await p.waitForFunction((n) => { try { return JSON.parse(localStorage.getItem('knuff_prog')).stat.race > n; } catch { return false; } }, fore2, { timeout: 15000 }).catch(() => {});
  const s4 = await prog();
  ok(s4.stat.race === fore2 + 1, `racet räknades (${fore2} → ${s4.stat.race}), streak ${s4.streak.n}`);
  await p.screenshot({ path: 'tools/out/app-resultat.png' });
}
ok(anrop.includes('/registrera'), 'vänservern anropades: ' + [...new Set(anrop)].join(' '));
ok(!errors.length, 'inga sidfel' + (errors.length ? ': ' + [...new Set(errors)].slice(0, 5).join(' | ') : ''));
await browser.close();
console.log(fel.length ? `\n${fel.length} FEL` : '\nALLT OK');
process.exit(fel.length ? 1 : 0);
