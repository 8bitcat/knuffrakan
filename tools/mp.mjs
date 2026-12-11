// Tvåspelartest: A blir värd, B går med som gäst. node tools/mp.mjs [rum]
import { createRequire } from 'module';
const require = createRequire('D:/Qisy/QISYFrontend/QISYFrontend-1/package.json');
const { chromium } = require('playwright');
// SPRAK=sv,en = värden på svenska och gästen på engelska (webbläsarens språk); standard båda svenska
const SPRAK = (process.env.SPRAK || 'sv,sv').split(',');
const LOC = (i) => ((SPRAK[i] || SPRAK[0]) === 'en' ? 'en-US' : 'sv-SE');
const room = process.argv[2] || ('T' + Math.floor(Math.random() * 90000 + 10000));
const url = (process.env.BASE || `http://localhost:${process.env.PORT || 8810}/`) + `?auto&online&room=${room}`;
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11'] });
const mk = async (tag, i = 0) => {
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 560 }, locale: LOC(i) });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log(tag, 'PAGEERROR', e.message));
  p.on('console', (m) => { if (m.type() === 'error') console.log(tag, 'console.error', m.text()); });
  await p.addInitScript((n) => { localStorage.setItem('knuff_namn', n); }, tag);
  // alla toasts sparas (de försvinner efter 3 s) – för att se att värdens meddelanden kommer fram på gästens språk
  await p.addInitScript(() => { window.__toasts = []; new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.classList?.contains('toast')) window.__toasts.push(n.textContent); }).observe(document, { childList: true, subtree: true }); });
  await p.goto(url);
  return p;
};
const state = (p) => p.evaluate(() => {
  const g = window.__game; if (!g) return null;
  return { mode: g.mode, net: g.net ? g.net.constructor.name : null, cars: g.cars.length, me: g.me ? { id: g.me.id, name: g.me.name, x: Math.round(g.me.veh.pos.x), kmh: Math.round(g.me.veh.speed * 3.6), place: g.me.place } : null,
    phase: g.race.phase, humans: g.cars.filter(c => c.remote || c.isPlayer).map(c => c.name), buf: g.net?.buf?.length };
});
const A = await mk('Anna', 0);
await A.waitForFunction(() => window.__game?.net, null, { timeout: 60000 });
console.log('A:', JSON.stringify(await state(A)));
const B = await mk('Bertil', 1);
await B.waitForFunction(() => window.__game?.net && window.__game.me, null, { timeout: 60000 }).catch(() => console.log('B fick ingen bil'));
await B.waitForTimeout(12000);
console.log('A:', JSON.stringify(await state(A)));
console.log('B:', JSON.stringify(await state(B)));
// B gasar
await B.keyboard.down('KeyW');
await B.waitForTimeout(8000);
console.log('B efter gas:', JSON.stringify(await state(B)));
const remoteOnA = await A.evaluate(() => { const c = window.__game.cars.find(c => c.remote); return c ? { name: c.name, kmh: Math.round(c.veh.speed * 3.6), x: Math.round(c.veh.pos.x) } : null; });
console.log('B sett från värden:', JSON.stringify(remoteOnA));
// språket: vad var och en ser (lobbyn, statusraden, toasts som värden skickat)
const syn = (p) => p.evaluate(() => ({ lang: document.documentElement.lang, rum: document.getElementById('lroom')?.textContent, lobby: document.getElementById('ltimer')?.textContent,
  status: document.getElementById('status')?.textContent, lap: document.getElementById('lap')?.textContent, toasts: window.__toasts.slice(-6) }));
console.log('A ser:', JSON.stringify(await syn(A)));
console.log('B ser:', JSON.stringify(await syn(B)));
await A.screenshot({ path: 'tools/out/mp-A.png' });
await B.screenshot({ path: 'tools/out/mp-B.png' });
// racet startar: nedräkningen och KÖR!-flashen kommer från värden
await B.keyboard.up('KeyW');
await A.click('#lstart').catch(() => {});
await B.waitForFunction(() => window.__game.race.phase === 'race', null, { timeout: 30000 }).catch(() => console.log('B: racet startade inte'));
await B.waitForTimeout(2500);
console.log('A i racet:', JSON.stringify(await syn(A)));
console.log('B i racet:', JSON.stringify(await syn(B)));
await B.screenshot({ path: 'tools/out/mp-B-race.png' });
await browser.close();
