// Pekstyrningen på riktigt: CDP-pekhändelser (flera fingrar) mot ett lopp på en telefon på tvären.
// Kollar dra-spaken, gas + styrning samtidigt, glid broms→gas, R, knapplägen, autogas och att inget zoomar/skrollar.
// node tools/mobtouch.mjs   → tools/out/mobtouch-*.png
import { createRequire } from 'module';
const require = createRequire('D:/Qisy/QISYFrontend/QISYFrontend-1/package.json');
const { chromium } = require('playwright');
// SPRAK=en kör spelet på engelska (webbläsarens språk), annars svenska
const LOCALE = process.env.SPRAK === 'en' ? 'en-US' : 'sv-SE';
const base = `http://localhost:${process.env.PORT || 8810}/`;
const [W, H] = [+(process.env.VW || 844), +(process.env.VH || 390)];
const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: LOCALE });
const p = await ctx.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
await p.goto(base + '?auto');
await p.waitForFunction(() => window.ready === true && window.__game?.me && window.__game.race.phase === 'race', null, { timeout: 120000 });
await p.waitForTimeout(800);
const cdp = await ctx.newCDPSession(p);
const pts = new Map();   // id → {x,y}
const send = (type) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...pts.entries()].map(([id, q]) => ({ x: q.x, y: q.y, id, radiusX: 8, radiusY: 8, force: 1 })) });
const down = async (id, x, y) => { pts.set(id, { x, y }); await send('touchStart'); };
const move = async (id, x, y) => { pts.set(id, { x, y }); await send('touchMove'); };
// CDP (Chromium): touchEnd med en punkt släpper just den punkten, de andra fingrarna ligger kvar
const up = async (id) => { const q = pts.get(id); pts.delete(id); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ x: q.x, y: q.y, id }] }); return q; };
const st = () => p.evaluate(() => { const g = window.__game, t = g.input.touch, s = g.input.state; return { steer: +s.steer.toFixed(2), thr: s.throttle, brk: s.brake, tgas: t.gas, tbrk: t.brake, tsteer: t.steer == null ? null : +t.steer.toFixed(2), v: Math.round(g.me.veh.speed * 3.6), zoom: visualViewport.scale, sx: scrollX, sy: scrollY }; });
const center = (id) => p.evaluate((id) => { const b = document.getElementById(id).getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, w: b.width, h: b.height }; }, id);
const ok = [], bad = [];
const expect = (name, cond, info) => { (cond ? ok : bad).push(`${name}: ${JSON.stringify(info)}`); console.log(`${cond ? 'OK ' : 'FEL'} ${name} ${JSON.stringify(info)}`); };

const gas = await center('tg'), brk = await center('tb'), rst = await center('treset');
console.log('knappar', { gas, brk, rst });
// 1) dra-spak: tumme ner till vänster, dra 60 px åt höger, samtidigt gas med höger tumme
await down(1, 140, H - 110); await p.waitForTimeout(50);
await down(2, gas.x, gas.y); await p.waitForTimeout(50);
for (let k = 1; k <= 6; k++) { await move(1, 140 + k * 10, H - 110); await p.waitForTimeout(16); }
await p.waitForTimeout(400);
let s = await st();
expect('gas + höger samtidigt', s.thr > 0.9 && s.tsteer > 0.6 && s.steer > 0.5, s);
await p.screenshot({ path: 'tools/out/mobtouch-spak.png' });
// 2) dra förbi utslaget och tillbaka: mitten följer med → direkt vänster
for (let k = 1; k <= 8; k++) { await move(1, 200 + k * 15, H - 110); await p.waitForTimeout(16); }
for (let k = 1; k <= 6; k++) { await move(1, 320 - k * 20, H - 110); await p.waitForTimeout(16); }
await p.waitForTimeout(300);
s = await st();
expect('spaken byter håll direkt', s.tsteer < -0.4, s);
await up(1); await p.waitForTimeout(250);
s = await st();
expect('släppt spak → rakt', s.tsteer === null && Math.abs(s.steer) < 0.15, s);
// 3) glid gas → broms utan att lyfta
await move(2, brk.x, brk.y); await p.waitForTimeout(200);
s = await st();
expect('glid gas→broms', !s.tgas && s.tbrk && s.brk > 0.5, s);
await move(2, gas.x, gas.y); await p.waitForTimeout(200);
s = await st();
expect('glid broms→gas', s.tgas && !s.tbrk, s);
await up(2); await p.waitForTimeout(150);
// 4) tryck lite bredvid gasknappen (inom 26 px) räknas
await down(3, gas.x + 20, gas.y - gas.h / 2 - 12);   // ovanför GAS, utanför knappen await p.waitForTimeout(150);
s = await st(); expect('tryck strax bredvid GAS', s.tgas, s);
await up(3);
// 5) R
const before = await p.evaluate(() => window.__game.me.resetCount ?? window.__game.me.respawns ?? null);
let rPressed = false;
await p.evaluate(() => { const i = window.__game.input, o = i.onPress; window.__rkeys = []; i.onPress = (c) => { window.__rkeys.push(c); o?.(c); }; });
await down(4, rst.x, rst.y); await up(4); await p.waitForTimeout(150);
rPressed = await p.evaluate(() => window.__rkeys.includes('KeyR'));
expect('R-knappen', rPressed, { before });
// 6) knapp-läge: två knappar på vänster sida
await p.evaluate(() => window.__game.input.pad.set('steer', 'buttons'));
await p.waitForTimeout(100);
await down(5, 60, H - 90); await p.waitForTimeout(250);
s = await st(); expect('knappläge vänster', s.steer < -0.3, s);
await move(5, 230, H - 90); await p.waitForTimeout(350);
s = await st(); expect('knappläge glid till höger', s.steer > 0.3, s);
await p.screenshot({ path: 'tools/out/mobtouch-knappar.png' });
await up(5);
// 7) autogas + stora knappar
await p.evaluate(() => { const pad = window.__game.input.pad; pad.set('steer', 'stick'); pad.set('auto', true); pad.set('big', true); });
await p.waitForTimeout(600);
s = await st(); expect('autogas gasar själv', s.thr > 0.9, s);
const b2 = await center('tb');
await down(6, b2.x, b2.y); await p.waitForTimeout(250);
s = await st(); expect('autogas: broms bromsar', s.brk > 0.5 && s.thr < 0.1, s);
await up(6);
await p.screenshot({ path: 'tools/out/mobtouch-stora-auto.png' });
await p.evaluate(() => { const pad = window.__game.input.pad; pad.set('auto', false); pad.set('big', false); });
// 8) ingen zoom/skroll efter allt tryckande (dubbeltryck mitt i bild också)
await down(7, W / 2, H / 2); await up(7); await down(7, W / 2, H / 2); await up(7); await p.waitForTimeout(400);
s = await st(); expect('ingen zoom eller skroll', s.zoom === 1 && s.sx === 0 && s.sy === 0, s);
// 9) knapparna täcker inte vägens mitt: inga pekknappar i mittersta tredjedelen av bredden ovanför nedre fjärdedelen
const cover = await p.evaluate(() => { const W = innerWidth, H = innerHeight; const hits = []; for (const e of document.querySelectorAll('#tright button, #tw, #tk')) { const b = e.getBoundingClientRect(); if (!b.width || e.classList.contains('hidden')) continue; if (b.right > W / 3 && b.left < 2 * W / 3 && b.bottom > H * 0.3) hits.push(e.id); } return hits; });
expect('mitten fri från knappar', cover.length === 0, cover);
await p.screenshot({ path: 'tools/out/mobtouch-hud.png' });
console.log(`\n${ok.length} ok, ${bad.length} fel${errors.length ? '\nSIDFEL:\n' + errors.join('\n') : ', inga sidfel'}`);
await browser.close();
process.exit(bad.length || errors.length ? 1 : 0);
