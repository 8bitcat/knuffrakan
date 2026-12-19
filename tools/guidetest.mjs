// Guiden (js/guide.js), ⚙️ inställningarna, språklistan, Fler spel och händelsen – i telefonmått på tvären med pekskärm.
//   node tools/guidetest.mjs      (servern: node tools/serve.mjs 8810)   SPRAK=de för ett annat språk
// Spelar igenom guiden som en ny spelare genom att trycka på de knappar guiden pekar på, och kollar att den går vidare.
import { createRequire } from 'module';
const require = createRequire('D:/Qisy/QISYFrontend/QISYFrontend-1/package.json');
const { chromium } = require('playwright');
const base = `http://localhost:${process.env.PORT || 8810}/`;
const SPRAK = process.env.SPRAK || 'sv';
const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const errors = [], fel = [];
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: SPRAK });
const p = await ctx.newPage();
p.on('pageerror', (e) => errors.push(e.message));
p.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
// eget rum i stället för det publika (inga främlingar i testet)
await ctx.route('**/js/main.js*', async (r) => { const res = await r.fetch(); r.fulfill({ response: res, body: (await res.text()).replace("const PUBLIC = 'PUBLIK'", `const PUBLIC = 'T${Math.floor(Math.random() * 900000 + 100000)}'`) }); });
const shot = (n) => p.screenshot({ path: `tools/out/guide-${SPRAK}-${n}.png` });
await p.goto(base + `?guide&lang=${SPRAK}&handelsedag=2026-12-28`);
await p.waitForFunction(() => window.ready === true, null, { timeout: 90000 });
await p.waitForTimeout(1800);
const steg = async () => p.evaluate(() => document.querySelector('#guide .gnr')?.textContent || null);
const txt = async () => p.evaluate(() => document.querySelector('#guide .gtxt')?.textContent || '');
// tryck mitt på ett element (som en tumme)
const tumme = async (sel) => { await p.locator(sel).first().evaluate((e) => e.scrollIntoView({ block: 'center' })).catch(() => {}); await p.waitForTimeout(150); const b = await p.locator(sel).first().boundingBox(); if (!b) throw new Error('syns inte: ' + sel); await p.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); };
console.log('steg', await steg(), await txt()); await shot('1');
if (!(await steg())) fel.push('guiden startade inte');
// nedtoningen ska stoppa tryck utanför knappen: tryck på SPELA när guiden pekar på GARAGE → inget race
await tumme('#play'); await p.waitForTimeout(400);
if (await p.evaluate(() => !document.getElementById('menu').classList.contains('hidden')) === false) fel.push('nedtoningen släppte igenom SPELA');
if ((await steg()) !== '1 / 6') fel.push('steg 1 / 6 väntat, fick ' + await steg());
await tumme('#garagebtn'); await p.waitForTimeout(900);
console.log('steg', await steg(), await txt()); await shot('2-fordon');
await tumme('#gkind [data-kind="bus"]'); await p.waitForTimeout(600);
console.log('steg', await steg(), await txt()); await shot('3-klar');
await tumme('#gdone'); await p.waitForTimeout(700);
console.log('steg', await steg(), await txt()); await shot('4-spela');
await tumme('#play');
await p.waitForFunction(() => window.__game?.me && (!document.getElementById('lobby').classList.contains('hidden') || window.__game.race.phase !== 'grid'), null, { timeout: 60000 });
await p.waitForTimeout(1500);
// steg 5: STARTA RACE i lobbyn (hoppas över om lobbyn inte visas, t.ex. som gäst eller solo)
console.log('steg', await steg(), await txt()); await shot('5-lobby');
if (await p.evaluate(() => !!document.querySelector('#lobby:not(.hidden) #lstart:not(.hidden)'))) await tumme('#lstart');
await p.waitForFunction(() => window.__game?.race.phase === 'race' || window.__game?.race.phase === 'count', null, { timeout: 45000 });
await p.waitForTimeout(1500);
console.log('steg', await steg(), await txt()); await shot('6-gas');
if ((await steg()) !== '6 / 6') fel.push('steg 6 / 6 (GAS) väntat på banan, fick ' + await steg());
await tumme('#tg'); await p.waitForTimeout(1200);
if (await steg()) fel.push('guiden stängdes inte');
console.log('guide i localStorage:', await p.evaluate(() => localStorage.getItem('knuff_guide')));
// menyn igen: ⚙️, språk, Fler spel, händelsen
await p.goto(base + `?lang=${SPRAK}&handelsedag=2026-12-28`);
await p.waitForFunction(() => window.ready === true, null, { timeout: 90000 });
await p.waitForTimeout(2200);
await p.evaluate(() => document.querySelectorAll('.apop:not(.hidden) .aclose').forEach((b) => b.click()));
await p.waitForTimeout(300);
await shot('meny');
await tumme('#setbtn'); await p.waitForTimeout(500); await shot('installningar');
await tumme('#in-fler'); await p.waitForTimeout(2500); await shot('flerspel');
console.log('fler spel:', await p.evaluate(() => document.querySelectorAll('#flerpop .fsapp').length), 'spel');
await p.evaluate(() => document.querySelector('#flerpop .aclose').click()); await p.waitForTimeout(300);
await tumme('#langbtn'); await p.waitForTimeout(500); await shot('sprak');
await p.evaluate(() => document.querySelector('#sprakpop .aclose').click()); await p.waitForTimeout(300);
await shot('meny-hbtn'); await tumme('#hbtn'); await p.waitForTimeout(500); await shot('handelse');
await tumme('#hgava'); await p.waitForTimeout(500); await shot('handelse-gava');
console.log('KR efter gåvan:', await p.evaluate(() => JSON.parse(localStorage.getItem('knuff_prog')).kr));
console.log(fel.length ? 'FEL:\n  ' + fel.join('\n  ') : 'guiden gick igenom alla steg');
console.log(errors.length ? 'SIDFEL:\n  ' + errors.join('\n  ') : 'inga sidfel');
await browser.close();
