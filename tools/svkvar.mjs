// Letar svensk text som blivit kvar i det ENGELSKA läget (js/i18n.js): öppnar spelet på engelska, går igenom alla
// paneler (menyn, rumskoden, garaget med alla fordon och tillbehör, ljudlabbet med alla fordon, musiken, styrningen,
// butiken, vännerna, dagens bonus), lobbyn i ett eget rum och racet en stund, och listar synlig text (och
// placeholder/title) som har åäö eller vanliga svenska ord. Toasts fångas när de dyker upp. Text i canvas
// (skyltar, namnskyltar, loggan) går inte att läsa härifrån – titta på skärmdumparna.
//   node tools/serve.mjs 8810   (i ett annat fönster)
//   node tools/svkvar.mjs [sekunder i racet, standard 25]   → exit 1 om något hittas, bilder i tools/out/svkvar-*.png
import { createRequire } from 'module';
const require = createRequire('D:/Qisy/QISYFrontend/QISYFrontend-1/package.json');
const { chromium } = require('playwright');
const base = process.env.BASE || `http://localhost:${process.env.PORT || 8810}/`;
const RACE_S = +(process.argv[2] || 25);
const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'en-US' });
const p = await ctx.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
// servern låtsas (vänner, brevlåda) – samma svar som tools/apptest.mjs
await p.route('https://knuffrakan.8bitcat.io/**', (r) => {
  const u = new URL(r.request().url()).pathname;
  if (u.startsWith('/rum/')) return r.continue();
  const svar = u === '/registrera' ? { ok: true, kod: 'TEST22' }
    : u === '/van/lista' ? { ok: true, vanner: [{ kod: 'HENRY2', namn: 'Henry', inne: true, rum: 'HEJ', vanstreak: 3 }, { kod: 'ABCDEF', namn: 'Doris', inne: false, rum: null, vanstreak: 0 }] }
      : { ok: true };
  r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(svar) });
});
await p.addInitScript(() => {
  localStorage.setItem('knuff_namn', 'Tester');
  window.__toasts = [];
  new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1 && (n.classList.contains('toast'))) window.__toasts.push(n.textContent); })
    .observe(document, { childList: true, subtree: true });
});
await p.goto(base + '?lang=en&app=1&testkop=1&bonus=1');
await p.waitForFunction(() => window.__game && !document.getElementById('menu').classList.contains('hidden'), null, { timeout: 90000 });
await p.waitForTimeout(1500);

// Ord som nästan bara finns på svenska (hela ord, små och stora bokstäver)
const ORD = ['och', 'att', 'för', 'med', 'inte', 'eller', 'kör', 'tryck', 'håll', 'banan', 'varv', 'bilen', 'bilarna', 'din', 'ditt', 'till', 'som', 'vänta',
  'spelare', 'rum', 'redo', 'klar', 'tillbehör', 'fordon', 'ljud', 'musik', 'låt', 'låtar', 'väntar', 'kompisar', 'nästa', 'av', 'på', 'är', 'du', 'vrak', 'plats', 'sug', 'bana', 'skicka', 'köp', 'hämta'];
const ORD_RE = new RegExp(`(^|[^A-Za-zÅÄÖåäö])(${ORD.join('|')})(?=$|[^A-Za-zÅÄÖåäö])`, 'i');
// Det som får vara svenska: påhittade sponsorer, spelarnamn, bilmodeller, versionen
const UNDANTAG = [/^v\d+\.\d+\.\d+$/, /KNUFFYEAR/, /^\[title\] Språk \/ Language$/];   // (språkknappen visar båda språken med flit)
const fynd = new Map();
const kolla = async (var_) => {
  const lista = await p.evaluate(() => {
    const synlig = (el) => { for (let e = el; e; e = e.parentElement) { const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden') return false; } return true; };
    const ut = [];
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const tx = n.nodeValue.trim();
      if (!tx || !n.parentElement || n.parentElement.closest('script,style,select')) continue;
      if (synlig(n.parentElement)) ut.push(tx);
    }
    for (const el of document.querySelectorAll('[placeholder],[title]')) if (synlig(el)) for (const a of ['placeholder', 'title']) { const v = el.getAttribute(a); if (v) ut.push(`[${a}] ${v}`); }
    return ut;
  });
  const sponsorer = await p.evaluate(() => [...document.querySelectorAll('#gspon option')].map((o) => o.textContent));
  for (const tx of lista) {
    if (sponsorer.includes(tx) || UNDANTAG.some((r) => r.test(tx))) continue;
    if (/[åäöÅÄÖ]/.test(tx) || ORD_RE.test(tx)) { if (!fynd.has(tx)) fynd.set(tx, var_); }
  }
};
const shot = (n) => p.screenshot({ path: `tools/out/svkvar-${n}.png` });
const visa = (id) => p.evaluate((i) => document.getElementById(i)?.classList.remove('hidden'), id);
const gom = (id) => p.evaluate((i) => document.getElementById(i)?.classList.add('hidden'), id);

// 1. menyn och dagens bonus
await kolla('bonus'); await shot('bonus');
if (await p.isVisible('#btaget')) await p.click('#btaget');
await p.waitForTimeout(300);
await kolla('meny'); await shot('meny');
// 2. rumskoden
await p.click('#roomopen'); await p.keyboard.type('åäö!'); await p.waitForTimeout(200);
await kolla('rumskod'); await p.click('#roomcancel');
// 3. garaget: alla fordon (beskrivning + köpraden) och alla tillbehör
await p.click('#garagebtn'); await p.waitForTimeout(400);
await kolla('garage'); await shot('garage');
for (const k of await p.$$eval('#gkind [data-kind]', (bs) => bs.map((b) => b.dataset.kind))) {
  await p.click(`#gkind [data-kind="${k}"]`); await p.waitForTimeout(60); await kolla('garage ' + k);
}
await p.click('.gtabs [data-tab="gear"]'); await p.waitForTimeout(200);
await kolla('tillbehör'); await shot('tillbehor');
for (const k of ['stock', 'traktor', 'plan']) {
  await p.click('.gtabs [data-tab="look"]'); await p.click(`#gkind [data-kind="${k}"]`); await p.click('.gtabs [data-tab="gear"]');
  for (const id of await p.$$eval('#gslots [data-gear]', (bs) => bs.map((b) => b.dataset.gear))) { await p.click(`#gslots [data-gear="${id}"]`); await p.waitForTimeout(40); await kolla('tillbehör ' + k + ' ' + id); }
  await p.click('#grand'); await kolla('slumpa grejer');
}
await p.click('.gtabs [data-tab="look"]'); await p.click('#gkind [data-kind="stock"]');
await p.click('#gdone'); await p.waitForTimeout(300); await kolla('efter garaget');
// 4. ljudlabbet: alla fordon
await p.click('#labbtn'); await p.waitForTimeout(400);
for (const k of await p.$$eval('#lkind [data-lk]', (bs) => bs.map((b) => b.dataset.lk))) { await p.click(`#lkind [data-lk="${k}"]`); await p.waitForTimeout(30); await kolla('ljudlabb ' + k); }
await p.click('#lplay'); await kolla('ljudlabb på'); await shot('ljudlabb'); await p.click('#lplay');
await p.click('#ldone');
// 5. musiken
await p.click('#musbtn'); await p.waitForTimeout(400); await kolla('musik'); await shot('musik'); await p.click('#mdone');
// 6. styrningen (pekskärm – visas här ändå), alla val
await visa('tsetpop');
for (const v of ['steer:buttons', 'steer:stick', 'auto:true', 'auto:false', 'big:true', 'big:false']) { await p.click(`[data-ts="${v}"]`).catch(() => {}); await kolla('styrning ' + v); }
await shot('styrning'); await gom('tsetpop');
// 7. butiken, vännerna
await p.click('#butikbtn'); await p.waitForTimeout(300); await kolla('butik'); await shot('butik');
await p.click('#butik [data-kop="kr5000"]').catch(() => {}); await p.waitForTimeout(300); await kolla('butik köpt');
await p.click('#butik .aclose');
await p.click('#vanbtn'); await p.waitForTimeout(800); await kolla('vänner'); await shot('vanner');
await p.fill('#vin', 'TEST22'); await p.click('#vlagg'); await p.waitForTimeout(300); await kolla('vänner egen kod');
await p.click('#vanner .aclose');
// 8. eget rum → lobbyn (värd)
const room = 'SV' + Math.floor(Math.random() * 9000 + 1000);
await p.click('#roomopen'); await p.fill('#roomin', room); await p.click('#roomgo');
await p.waitForFunction(() => window.__game?.me && window.__game.race.phase === 'lobby', null, { timeout: 60000 }).catch(() => console.log('(kom inte till lobbyn)'));
await p.waitForTimeout(1500);
await kolla('lobby'); await shot('lobby');
await p.click('#lobby [data-gpmode="1"]').catch(() => {}); await p.waitForTimeout(800); await kolla('lobby grand prix'); await shot('lobby-gp');
await p.click('#lobby [data-gpmode="0"]').catch(() => {}); await p.waitForTimeout(500);
await p.click('#lready').catch(() => {}); await p.waitForTimeout(400); await kolla('lobby redo');
// 9. racet: autopilot, vapen och förmågor – titta på HUD:en varannan sekund
await p.evaluate(() => { const g = window.__game; import('./js/ai.js?v=' + document.documentElement.dataset.v).then((m) => { g.me.brain = new m.BotBrain(Math.random); }); });
await p.click('#lstart').catch(() => {});
await p.waitForFunction(() => window.__game.race.phase === 'race', null, { timeout: 60000 }).catch(() => console.log('(racet startade inte)'));
for (let s = 0; s < RACE_S; s += 2) { await p.waitForTimeout(2000); await kolla('racet ' + s + ' s'); if (s === 10) await shot('race'); }
// R på banan, R i luften osv. ger toasts
await p.keyboard.press('KeyR'); await p.waitForTimeout(300); await kolla('racet R');
await p.keyboard.press('KeyN'); await p.waitForTimeout(300); await p.keyboard.press('KeyN');
// resultat (tvinga fram slutet)
await p.evaluate(() => { const g = window.__game; for (const c of g.cars) { c.finished = true; c.finishT = 200 + Math.random() * 30; } g.race.end(); });
await p.waitForTimeout(1500); await kolla('resultat'); await shot('resultat');
const toasts = await p.evaluate(() => window.__toasts);
for (const tx of toasts) if (/[åäöÅÄÖ]/.test(tx) || ORD_RE.test(tx)) if (!fynd.has(tx)) fynd.set(tx, 'toast');

console.log(`${toasts.length} toasts fångade, t.ex.: ${toasts.slice(0, 8).map((x) => `«${x}»`).join(' ')}`);
if (fynd.size) { console.log(`\n✗ ${fynd.size} texter som ser svenska ut i engelska läget:`); for (const [tx, v] of fynd) console.log(`  [${v}] ${tx}`); }
else console.log('\n✓ ingen svensk text hittad i det engelska läget');
console.log(errors.length ? 'SIDFEL:\n' + errors.join('\n') : 'inga sidfel');
await browser.close();
process.exit(fynd.size || errors.length ? 1 : 0);
