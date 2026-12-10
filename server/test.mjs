// Testar Knuffrakans server (API.md) med tre påhittade spelare «test-…» och det binära reläet. Node 22, inget ramverk.
//   node test.mjs                       # mot https://knuffrakan.8bitcat.io
//   node test.mjs http://127.0.0.1:8799 # mot `npm run dev`
// Testspelarna tas bort på slutet med /test/stada (nyckeln i C:\Users\palss\.secrets\knuffrakan-test.txt).
// Push-tokens är påhittade: Apple svarar BadDeviceToken (400), och servern glömmer dem.
import { readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';

const BAS = (process.argv[2] || 'https://knuffrakan.8bitcat.io').replace(/\/$/, '');
const WSBAS = BAS.replace(/^http/, 'ws');
let NYCKEL = '';
try { NYCKEL = readFileSync('C:/Users/palss/.secrets/knuffrakan-test.txt', 'utf8').trim(); } catch { /* ingen städning */ }

let antalOk = 0, antalFel = 0;
const ok = (v, text) => { console.log((v ? '✓ ' : '✗ ') + text); if (v) antalOk++; else antalFel++; };
async function api(vag, body) {
  const r = await fetch(BAS + vag, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return { status: r.status, j: await r.json().catch(() => ({})) };
}
const hemlig = () => randomBytes(16).toString('hex');
const token = () => randomBytes(32).toString('hex');
// Apple svarar BadDeviceToken på påhittade token och servern glömmer dem – ge B en ny före varje push-test
const nyToken = (p) => api('/token', { hemlig: p.h, token: token(), lang: 'sv' });
const pushText = (p) => (p || []).map((x) => `${x.typ}→${x.status}${x.reason ? ' ' + x.reason : ''}`).join(', ') || 'ingen push';
const timme = +new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Stockholm', hour: '2-digit', hourCycle: 'h23' }).format(new Date());
const natt = timme >= 21 || timme < 8;
if (natt) console.log(`(klockan är ${timme} i Sverige – nattspärr: inga push för inne/present)`);

const koder = [];
try {
  // ---------- identitet ----------
  console.log('\n— Identitet');
  const A = { h: hemlig() }, B = { h: hemlig() }, C = { h: hemlig() };
  const rot = await fetch(BAS + '/');
  ok(rot.status === 200 && (await rot.json()).tjanst === 'Knuffrakan', 'GET / svarar {tjanst:"Knuffrakan"}');
  let r = await api('/registrera', { hemlig: A.h, namn: 'test-Anna' });
  ok(r.status === 200 && r.j.ok && /^[A-HJ-NP-Z2-9]{6}$/.test(r.j.kod), `A registrerad, kod ${r.j.kod}`);
  A.kod = r.j.kod; koder.push(A.kod);
  r = await api('/registrera', { hemlig: B.h, namn: 'test-Bo\u0007<b>', vervadAv: A.kod.toLowerCase() });
  B.kod = r.j.kod; koder.push(B.kod);
  ok(r.status === 200 && B.kod && B.kod !== A.kod, `B registrerad (värvad av A), kod ${B.kod}`);
  r = await api('/registrera', { hemlig: C.h, namn: 'test-Cia med ett mycket långt namn' });
  C.kod = r.j.kod; koder.push(C.kod);
  ok(r.status === 200 && C.kod, `C registrerad, kod ${C.kod}`);
  r = await api('/registrera', { hemlig: A.h, namn: 'test-Anna2' });
  ok(r.j.kod === A.kod, 'A byter namn – samma kod');
  ok((await api('/van/lista', { hemlig: 'nej' })).status === 400, 'trasig hemlig → 400');
  ok((await api('/van/lista', { hemlig: hemlig() })).status === 403, 'okänd hemlig → 403');
  ok((await api('/finns-inte', { hemlig: A.h })).status === 404, 'okänd adress → 404');
  for (const gammal of ['/rekord', '/topplista', '/veckotid', '/forsta-gp']) ok((await api(gammal, { hemlig: A.h })).status === 404, `${gammal} finns inte i Knuffrakan → 404`);
  for (const [p, lang] of [[A, 'sv'], [B, 'sv'], [C, 'en']]) {
    r = await api('/token', { hemlig: p.h, token: token(), lang });
    ok(r.status === 200 && r.j.ok, `token sparad (${lang})`);
  }
  ok((await api('/token', { hemlig: A.h, token: 'xyz', lang: 'sv' })).status === 400, 'ogiltig token → 400');

  // ---------- vänner ----------
  console.log('\n— Vänner');
  r = await api('/van/lagg-till', { hemlig: A.h, kod: B.kod, vanta: true });
  ok(r.status === 200 && r.j.van?.kod === B.kod && r.j.van?.namn === 'test-Bob', `A lägger till B → ${JSON.stringify(r.j.van)} (namnet tvättat), push: ${pushText(r.j.push)}`);
  r = await api('/van/lagg-till', { hemlig: A.h, kod: C.kod.toLowerCase() });
  ok(r.status === 200 && r.j.van?.namn === 'test-Cia med ett', `A lägger till C → namn kortat till 16 tecken «${r.j.van?.namn}»`);
  ok((await api('/van/lagg-till', { hemlig: A.h, kod: A.kod })).status === 400, 'lägga till sig själv → 400');
  ok((await api('/van/lagg-till', { hemlig: A.h, kod: 'ZZZZZZ' })).status === 404, 'okänd kod → 404');
  r = await api('/inne', { hemlig: B.h, rum: 'PUBLIK', titel: 'Knuffkung' });
  ok(r.status === 200 && r.j.ok, 'B hjärtslag med rum PUBLIK');
  r = await api('/van/lista', { hemlig: A.h });
  const lb = r.j.vanner?.find((v) => v.kod === B.kod), lc = r.j.vanner?.find((v) => v.kod === C.kod);
  ok(r.j.vanner?.length === 2 && lb?.inne === true && lb?.rum === 'PUBLIK' && lb?.titel === 'Knuffkung' && lb?.vanstreak === 0,
    `A:s lista: B inne, rum ${lb?.rum}, titel ${lb?.titel}, vanstreak ${lb?.vanstreak}`);
  ok(lc && lc.inne === false && lc.rum === null, `A:s lista: C inte inne (rum ${lc?.rum})`);
  ok((await api('/van/lista', { hemlig: B.h })).j.vanner?.[0]?.kod === A.kod, 'vänskapen gäller åt båda hållen (B ser A)');

  // ---------- bjud ----------
  console.log('\n— Bjud');
  await nyToken(B);
  await nyToken(C);   // (C:s första token kan redan vara glömd: vänpushen ovan gick till Apple i bakgrunden)
  r = await api('/bjud', { hemlig: A.h, till: [B.kod, C.kod, 'ZZZZZZ'], rum: 'TEST', bana: 'Hoppbacken', vanta: true });
  const tillBjud = new Set((r.j.push || []).map((x) => x.till));
  ok(r.status === 200 && r.j.skickade === 2 && tillBjud.size === 2 && tillBjud.has(B.kod) && tillBjud.has(C.kod) && r.j.push.every((x) => x.typ === 'bjud'), `A bjuder B och C (och en okänd) → skickade ${r.j.skickade}, push: ${pushText(r.j.push)}`);
  ok((await api('/bjud', { hemlig: A.h, till: [B.kod], rum: '!', bana: 'x' })).status === 400, 'ogiltigt rum → 400');

  // ---------- race → vänstreak ----------
  console.log('\n— Race och vänstreak');
  r = await api('/lopp', { hemlig: A.h, med: [B.kod, 'ZZZZZZ'] });
  ok(r.status === 200 && r.j.vanstreak?.[B.kod] === 1 && Object.keys(r.j.vanstreak).length === 1, `A kör race med B → ${JSON.stringify(r.j.vanstreak)}`);
  r = await api('/lopp', { hemlig: B.h, med: [A.kod] });
  ok(r.j.vanstreak?.[A.kod] === 1, `B rapporterar samma race → fortfarande 1 (${JSON.stringify(r.j.vanstreak)})`);
  r = await api('/van/lista', { hemlig: A.h });
  ok(r.j.vanner?.find((v) => v.kod === B.kod)?.vanstreak === 1, 'A:s lista visar vanstreak 1 med B');
  await nyToken(B);
  r = await api('/inne', { hemlig: A.h, vanta: true });
  ok(r.status === 200, `A:s första hjärtslag → push «kör Knuffrakan» till B (som A kört med): ${pushText(r.j.push)}${natt ? ' (natt)' : ''}`);
  ok(natt ? !r.j.push : r.j.push?.length === 1 && r.j.push[0].typ === 'inne', natt ? 'nattspärr: ingen inne-push' : 'inne-push bara till B, inte C');
  r = await api('/inne', { hemlig: A.h, vanta: true });
  ok(!r.j.push, 'andra hjärtslaget → ingen push');

  // ---------- present → brevlåda ----------
  console.log('\n— Present och brevlåda');
  await nyToken(B);
  r = await api('/present', { hemlig: A.h, till: B.kod, vanta: true });
  ok(r.status === 200 && r.j.ok, `A skickar present till B, push: ${pushText(r.j.push)}`);
  ok((await api('/present', { hemlig: A.h, till: B.kod })).status === 429, 'andra presenten samma dag → 429');
  ok((await api('/present', { hemlig: B.h, till: C.kod })).status === 403, 'present till icke-vän → 403');
  r = await api('/brevlada', { hemlig: B.h });
  const s0 = r.j.saker?.[0];
  ok(r.j.saker?.length === 1 && s0.typ === 'kr' && s0.belopp === 300 && s0.fran === A.kod && s0.namn === 'test-Anna2' && s0.varfor === 'present' && s0.id,
    `B:s brevlåda: ${JSON.stringify(r.j.saker)}`);
  ok((await api('/brevlada', { hemlig: B.h })).j.saker?.length === 0, 'brevlådan tömd');

  // ---------- första vinsten med värvning ----------
  console.log('\n— Första vunna racet och värvning');
  r = await api('/forsta-vinst', { hemlig: B.h });
  ok(r.status === 200 && r.j.ok, 'B vinner sitt första race');
  const ga = (await api('/brevlada', { hemlig: A.h })).j.saker, gb = (await api('/brevlada', { hemlig: B.h })).j.saker;
  ok(ga?.length === 1 && ga[0].typ === 'kr' && ga[0].belopp === 1000 && ga[0].varfor === 'vervning' && ga[0].fran === B.kod, `A (värvaren) fick ${JSON.stringify(ga)}`);
  ok(gb?.length === 1 && gb[0].typ === 'kr' && gb[0].belopp === 1000 && gb[0].varfor === 'vervning' && gb[0].fran === A.kod, `B (värvad) fick ${JSON.stringify(gb)}`);
  await api('/forsta-vinst', { hemlig: B.h });
  await api('/forsta-vinst', { hemlig: C.h });
  ok((await api('/brevlada', { hemlig: A.h })).j.saker?.length === 0 && (await api('/brevlada', { hemlig: B.h })).j.saker?.length === 0,
    'en gång: andra /forsta-vinst och en ovärvad spelare ger inget');

  // ---------- ta bort vän ----------
  console.log('\n— Ta bort vän');
  r = await api('/van/ta-bort', { hemlig: A.h, kod: C.kod });
  ok(r.status === 200 && (await api('/van/lista', { hemlig: A.h })).j.vanner?.length === 1 && (await api('/van/lista', { hemlig: C.h })).j.vanner?.length === 0,
    'A tar bort C → borta åt båda hållen');

  // ---------- notiser av ----------
  console.log('\n— Notiser av (tom token)');
  r = await api('/token', { hemlig: A.h, token: '' });
  ok(r.status === 200 && r.j.ok, `A skickar tom token → ${JSON.stringify(r.j)}`);
  r = await api('/van/lagg-till', { hemlig: C.h, kod: A.kod, vanta: true });
  ok(r.status === 200 && !r.j.push, `C lägger till A → ingen push (A har inga telefoner kvar): ${pushText(r.j.push)}`);
} catch (e) {
  ok(false, 'undantag: ' + (e.stack || e));
}

// ---------- reläet (binärt) ----------
console.log('\n— Relä');
// värdpost: [op u8][n u8][id u16 × n][längd u32][innehåll]
function post(op, ids, data) {
  const b = new Uint8Array(2 + 2 * ids.length + 4 + data.length), dv = new DataView(b.buffer);
  b[0] = op; b[1] = ids.length;
  ids.forEach((id, i) => dv.setUint16(2 + 2 * i, id));
  dv.setUint32(2 + 2 * ids.length, data.length);
  b.set(data, 6 + 2 * ids.length);
  return b;
}
const ihop = (...delar) => { const b = new Uint8Array(delar.reduce((s, d) => s + d.length, 0)); let o = 0; for (const d of delar) { b.set(d, o); o += d.length; } return b; };
// gästram: [längd u32][innehåll] … → lista med strängar
function poster(buf) {
  const b = new Uint8Array(buf), dv = new DataView(b.buffer), ut = [];
  for (let p = 0; p < b.length;) { const n = dv.getUint32(p); ut.push(b.subarray(p + 4, p + 4 + n)); p += 4 + n; }
  return ut;
}
const txt = (s) => new TextEncoder().encode(s), las = (u8) => new TextDecoder().decode(u8);
function oppna(kod, roll) {
  const ws = new WebSocket(`${WSBAS}/rum/${kod}?roll=${roll}`);
  ws.binaryType = 'arraybuffer';
  const k = { ws, in: [], vantare: [] };
  // insläppt först när servern skickat {t:'ok'} (en nekad anslutning öppnas och stängs direkt)
  let oppnad;
  k.oppen = new Promise((res, rej) => { oppnad = res; ws.onerror = () => rej(new Error('ws-fel')); ws.addEventListener('close', () => rej(new Error('stängd'))); });
  ws.onmessage = (e) => {
    const m = typeof e.data === 'string' ? (e.data === 'pong' ? 'pong' : JSON.parse(e.data)) : e.data;
    if (m?.t === 'ok') { k.id = m.id; oppnad(m); return; }
    const v = k.vantare.shift(); if (v) v(m); else k.in.push(m);
  };
  k.oppen.catch(() => { /* nekade anslutningar */ });
  k.stangd = new Promise((res) => { ws.onclose = (e) => res(e.code); });
  k.nasta = (ms = 4000) => k.in.length ? Promise.resolve(k.in.shift()) : new Promise((res) => { k.vantare.push(res); setTimeout(() => res(null), ms); });
  k.tyst = async (ms = 800) => { await new Promise((r) => setTimeout(r, ms)); return k.in.length === 0; };
  return k;
}
const medTid = (p, ms = 6000) => Promise.race([p, new Promise((r) => setTimeout(() => r('timeout'), ms))]);
try {
  const rum = 'T' + randomBytes(4).toString('hex').toUpperCase().slice(0, 5);
  let kod = await medTid(oppna(rum, 'gast').stangd);
  ok(kod === 4004, `gäst utan värd → ${kod} (rum ${rum})`);
  const v = oppna(rum, 'vard'); await v.oppen;
  kod = await medTid(oppna(rum, 'vard').stangd);
  ok(kod === 4009, `andra värden → ${kod}`);
  v.ws.send('ping');
  ok((await v.nasta()) === 'pong', 'värden: ping → pong (automatiskt svar)');
  const g1 = oppna(rum, 'gast'); await g1.oppen;
  let m = await v.nasta();
  ok(m?.t === 'join' && m.id === 1 && g1.id === 1, `värden: ${JSON.stringify(m)}, gästen fick {t:'ok', id:${g1.id}} först`);
  const g2 = oppna(rum, 'gast'); await g2.oppen;
  m = await v.nasta();
  ok(m?.t === 'join' && m.id === 2, `värden: ${JSON.stringify(m)}`);
  // gäst → värd: binärt, alla 256 bytevärden går igenom orörda
  const alla = Uint8Array.from({ length: 256 }, (_, i) => i);
  g1.ws.send(alla);
  m = new Uint8Array(await v.nasta());
  ok(m.length === 258 && m[0] === 0 && m[1] === 1 && m.subarray(2).every((x, i) => x === i), `gäst 1 → värden: [id 0,1] + 256 byte 0..255 orörda (${m.length} byte)`);
  g2.ws.send(txt('{"t":"in","a":1}'));
  m = new Uint8Array(await v.nasta());
  ok(m[1] === 2 && las(m.subarray(2)) === '{"t":"in","a":1}', `gäst 2 → värden: id ${m[1]}, «${las(m.subarray(2))}»`);
  // värd → alla: en ögonblicksbild i Knuffrakans storlek (6 + 20 bilar × 28 flyttal + 40 projektiler × 10)
  const bild = new Float32Array(6 + 20 * 28 + 1 + 40 * 10).map((_, i) => i * 0.5 - 7.25);
  const bildB = new Uint8Array(bild.buffer);
  v.ws.send(post(0, [], bildB));
  const [a1, a2] = await Promise.all([g1.nasta(), g2.nasta()]);
  const p1 = poster(a1), p2 = poster(a2);
  const f1 = new Float32Array(p1[0].slice().buffer);
  ok(p1.length === 1 && p2.length === 1 && f1.length === bild.length && f1.every((x, i) => x === bild[i]) && p2[0].length === bildB.length,
    `värden → alla: båda fick samma bild, ${bildB.length} byte (${bild.length} flyttal) exakt`);
  v.ws.send(post(1, [2], txt('bara du')));
  ok(las(poster(await g2.nasta())[0]) === 'bara du' && await g1.tyst(), 'värden → bara gäst 2: bara gäst 2 fick det');
  v.ws.send(post(2, [2], txt('alla utom 2')));
  ok(las(poster(await g1.nasta())[0]) === 'alla utom 2' && await g2.tyst(), 'värden → alla utom gäst 2: bara gäst 1 fick det');
  // flera poster i EN värdram: gäst 1 får [A, C], gäst 2 får [A, B] – var sin ram
  v.ws.send(ihop(post(0, [], txt('A')), post(1, [2], txt('B')), post(2, [2], txt('C'))));
  const [b1, b2] = await Promise.all([g1.nasta(), g2.nasta()]);
  ok(poster(b1).map(las).join() === 'A,C' && poster(b2).map(las).join() === 'A,B', `tre poster i en ram → gäst 1 [${poster(b1).map(las)}], gäst 2 [${poster(b2).map(las)}]`);
  v.ws.send(new Uint8Array([0, 0, 0, 0, 0, 9, 1]));   // längden 9 men 1 byte innehåll
  ok(await g1.tyst(500) && await g2.tyst(1), 'trasig värdram → ingen får något');
  v.ws.send(post(0, [], new Uint8Array(300 * 1024)));
  ok(await g1.tyst(800), 'för stor ram (> 256 kB) → släpps');
  v.ws.send(post(0, [], new Uint8Array(200 * 1024).fill(7)));
  const stor = poster(await g1.nasta());
  ok(stor[0]?.length === 200 * 1024 && stor[0][12345] === 7, `200 kB går igenom (${stor[0]?.length} byte)`);
  await g2.nasta();
  g2.ws.close(1000);
  m = await v.nasta();
  ok(m?.t === 'leave' && m.id === 2, `gäst 2 går → värden: ${JSON.stringify(m)}`);
  // fullt: 19 gäster ryms, den 20:e nekas
  const fler = [];
  for (let i = 0; i < 18; i++) fler.push(oppna(rum, 'gast'));
  await Promise.all(fler.map((g) => g.oppen.catch(() => null)));
  let joins = 0;
  for (let i = 0; i < 18; i++) if ((await v.nasta())?.t === 'join') joins++;
  ok(joins === 18, `18 gäster till (19 totalt) → ${joins} join`);
  kod = await medTid(oppna(rum, 'gast').stangd);
  ok(kod === 4008, `gäst nummer 20 → ${kod} (fullt)`);
  v.ws.send(post(0, [], txt('alla 19')));
  const fick = await Promise.all([g1, ...fler].map((g) => g.nasta()));
  ok(fick.every((x) => x && las(poster(x)[0]) === 'alla 19'), `en värdram → alla 19 gäster fick den (${fick.filter(Boolean).length})`);
  for (const g of fler) g.ws.close(1000);
  for (let i = 0; i < 18; i++) await v.nasta(2000);
  v.ws.close(1000);
  kod = await medTid(g1.stangd);
  ok(kod === 4001, `värden går → gästen stängs med ${kod}`);
  kod = await medTid(oppna(rum, 'gast').stangd);
  ok(kod === 4004, `rummet är borta → ny gäst får ${kod}`);
} catch (e) {
  ok(false, 'relä-undantag: ' + (e.stack || e));
}

// ---------- städa ----------
console.log('\n— Städning');
if (NYCKEL && koder.length) {
  const r = await api('/test/stada', { nyckel: NYCKEL, koder });
  ok(r.status === 200 && r.j.borttagna === koder.length, `testspelarna borttagna: ${r.j.borttagna}`);
} else console.log('(ingen testnyckel – testspelarna «test-…» ligger kvar)');
ok((await api('/test/stada', { nyckel: 'fel', koder })).status === 403, '/test/stada med fel nyckel → 403');

console.log(`\n${antalOk} ok, ${antalFel} fel`);
process.exit(antalFel ? 1 : 0);
