// Reläet på riktigt: värden (vanlig sida, PeerJS + relä) och en gäst som tvingas via reläet (?relay=1) mot
// knuffrakan.8bitcat.io. Kontrollerar att gästen kom in via reläet, ser racet (bilarna rör sig, varv räknas, värden ser
// gästens bil gasa) och räknar hur många WebSocket-ramar/byte var och en skickar till servern (det som kostar).
//   node tools/serve.mjs 8810   (i ett annat fönster)
//   node tools/relaytest.mjs [sekunder i racet, standard 75]
import { createRequire } from 'module';
const require = createRequire('D:/Qisy/QISYFrontend/QISYFrontend-1/package.json');
const { chromium } = require('playwright');
// SPRAK=sv,en = värden på svenska och gästen på engelska (webbläsarens språk); standard båda svenska
const SPRAK = (process.env.SPRAK || 'sv,sv').split(',');
const LOC = (i) => ((SPRAK[i] || SPRAK[0]) === 'en' ? 'en-US' : 'sv-SE');
const base = process.env.BASE || 'http://localhost:8810/';
const RACE_S = +(process.argv[2] || 75);
const room = 'R' + Math.floor(Math.random() * 90000 + 10000);
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11'] });
const errors = [];
let antalOk = 0, antalFel = 0;
const ok = (v, t) => { console.log((v ? '✓ ' : '✗ ') + t); if (v) antalOk++; else antalFel++; };
// räkna det som skickas till reläet (WebSocket.send) – ping räknas för sig
const raknare = () => {
  const R = window.__ws = { ramar: 0, bytes: 0, ping: 0, in: 0, inBytes: 0 };
  const send = WebSocket.prototype.send;
  WebSocket.prototype.send = function (d) {
    if (!/knuffrakan\.8bitcat\.io/.test(this.url)) return send.call(this, d);   // (PeerJS-serverns WebSocket räknas inte)
    if (d === 'ping') R.ping++; else { R.ramar++; R.bytes += d.byteLength ?? d.length ?? 0; }
    if (!this.__r) { this.__r = 1; this.addEventListener('message', (e) => { R.in++; R.inBytes += e.data.byteLength ?? e.data.length ?? 0; }); }
    return send.call(this, d);
  };
};
const mk = async (tag, query = '', i = 0) => {
  const p = await (await browser.newContext({ viewport: { width: 900, height: 500 }, locale: LOC(i) })).newPage();
  p.on('pageerror', (e) => errors.push(tag + ' PAGEERROR ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error') errors.push(tag + ' console.error ' + m.text()); });
  await p.addInitScript((n) => localStorage.setItem('knuff_namn', n), tag);
  await p.addInitScript(raknare);
  await p.goto(base + query); await p.waitForFunction(() => window.ready === true, null, { timeout: 90000 });
  await p.click('#roomopen'); await p.fill('#roomin', room); await p.click('#roomgo');
  return p;
};
const ws = (p) => p.evaluate(() => ({ ...window.__ws }));
const t0 = Date.now();
const A = await mk('Anna', '', 0);
await A.waitForFunction(() => window.__game?.me && window.__game.race.phase === 'lobby', null, { timeout: 60000 });
ok(await A.evaluate(() => window.__game.mode === 'host' && !!window.__game.net.peer.relay), `Anna är värd för rum ${room} med PeerJS + relä (${Math.round((Date.now() - t0) / 1000)} s)`);
const t1 = Date.now();
const B = await mk('Bertil', '?relay=1', 1);
await B.waitForFunction(() => window.__game?.me && window.__game.mode === 'client', null, { timeout: 60000 }).catch(() => {});
const bInfo = await B.evaluate(() => ({ mode: window.__game.mode, relay: !!window.__game.net?.conn?.relay, via: window.__game.via, status: document.getElementById('netstatus').textContent }));
ok(bInfo.mode === 'client' && bInfo.relay && bInfo.via === 'relay', `Bertil gick med via reläet på ${Math.round((Date.now() - t1) / 1000)} s: ${JSON.stringify(bInfo)}`);
ok(/via relä|via relay/.test(bInfo.status), `statusraden: «${bInfo.status}»`);
await A.waitForTimeout(2500);
const humansA = await A.evaluate(() => window.__game.cars.filter((c) => c.remote).map((c) => c.name + (c.remote.relay ? ' (relä)' : '')));
ok(humansA.includes('Bertil (relä)'), `värden ser gästen: ${humansA.join(', ')}`);
const lobbyB = await B.evaluate(() => ({ phase: window.__game.race.phase, cars: window.__game.cars.length, lobby: !!window.__game.lobbyInfo }));
ok(lobbyB.phase === 'lobby' && lobbyB.cars === 20 && lobbyB.lobby, `gästen i lobbyn: ${JSON.stringify(lobbyB)}`);

// starta racet
await A.click('#lstart');
await A.waitForFunction(() => window.__game.race.phase === 'race', null, { timeout: 60000 });
await B.waitForFunction(() => window.__game.race.phase === 'race', null, { timeout: 20000 }).catch(() => {});
ok(await B.evaluate(() => window.__game.race.phase) === 'race', 'gästen ser att racet startat');
await B.keyboard.down('KeyW');
const pos = (p) => p.evaluate(() => window.__game.cars.map((c) => [c.id, c.veh.pos.x, c.veh.pos.z]));
await B.waitForTimeout(4000);
const p0 = await pos(B), w0 = [await ws(A), await ws(B)], tm0 = Date.now();
await B.waitForTimeout(10000);
const p1 = await pos(B), w1 = [await ws(A), await ws(B)], dt = (Date.now() - tm0) / 1000;
const flyttat = p1.filter(([id, x, z]) => { const a = p0.find((q) => q[0] === id); return a && Math.hypot(x - a[1], z - a[2]) > 30; }).length;
ok(flyttat >= 15, `gästen ser bilarna röra sig: ${flyttat} av ${p1.length} bilar flyttade > 30 m på 10 s`);
const meB = await B.evaluate(() => ({ kmh: Math.round(window.__game.me.veh.speed * 3.6), buf: window.__game.net.buf.length }));
const bOnA = await A.evaluate(() => { const c = window.__game.cars.find((x) => x.name === 'Bertil'); return { kmh: Math.round(c.veh.speed * 3.6), gas: c.remoteInput.throttle }; });
ok(meB.kmh > 50 && bOnA.kmh > 50 && bOnA.gas > 0, `gästen gasar: ${meB.kmh} km/h hos gästen, ${bOnA.kmh} km/h hos värden (gas ${bOnA.gas}), bildbuffert ${meB.buf}`);
const fr = (a, b) => ({ ramarS: +((b.ramar - a.ramar) / dt).toFixed(1), kBs: +((b.bytes - a.bytes) / dt / 1024).toFixed(1), inS: +((b.in - a.in) / dt).toFixed(1), inKBs: +((b.inBytes - a.inBytes) / dt / 1024).toFixed(1) });
const rA = fr(w0[0], w1[0]), rB = fr(w0[1], w1[1]);
console.log(`  trafik under racet (${dt.toFixed(1)} s): värden → reläet ${rA.ramarS} ramar/s, ${rA.kBs} kB/s · gästen → reläet ${rB.ramarS} ramar/s, ${rB.kBs} kB/s · gästen tar emot ${rB.inS} ramar/s, ${rB.inKBs} kB/s`);
ok(rA.ramarS <= 25 && rA.ramarS >= 15, `värden skickar en ram per ögonblicksbild (~20/s): ${rA.ramarS}/s`);

// varv: vänta tills ledaren gått över mållinjen hos värden, jämför med gästens bild
const lapA = () => A.evaluate(() => Math.max(...window.__game.cars.map((c) => c.lap)));
const slut = Date.now() + RACE_S * 1000;
while (Date.now() < slut && (await lapA()) < 1) await A.waitForTimeout(2000);
await B.waitForTimeout(1500);
const laps = await Promise.all([A, B].map((p) => p.evaluate(() => Object.fromEntries(window.__game.cars.map((c) => [c.name, c.lap])))));
const lika = Object.keys(laps[0]).filter((n) => laps[0][n] === laps[1][n]).length;
const maxB = Math.max(...Object.values(laps[1]));
ok(maxB >= 1 && lika >= 18, `varv räknas hos gästen: ledaren på varv ${maxB + 1} hos gästen, ${lika} av 20 bilar har samma varv hos båda (${Math.round((Date.now() - tm0) / 1000)} s in i racet)`);
const lapTxt = await B.evaluate(() => document.getElementById('lap')?.textContent);
console.log(`  gästens varvruta: «${lapTxt}»`);
const pingA = (await ws(A)).ping;
console.log(`  värdens ping till reläet hittills: ${pingA}`);
// gästen går
await B.context().close();
await A.waitForTimeout(3000);
ok(!(await A.evaluate(() => window.__game.cars.some((c) => c.name === 'Bertil'))), 'gästen stängde → värden tog bort bilen');
console.log(errors.length ? errors.join('\n') : 'inga sidfel');
console.log(`\n${antalOk} ok, ${antalFel} fel`);
await browser.close();
process.exit(antalFel ? 1 : 0);
