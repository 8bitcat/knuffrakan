// Nätverk via PeerJS, värd-auktoritativt: värden kör all fysik, gästerna skickar
// knapptryck (30 Hz) och får ögonblicksbilder (20 Hz) + händelser (smällar, vrak, resultat).
import * as THREE from 'three';
import { PROTO } from './config.js?v=49';
import { Weapons } from './weapons.js?v=49';
import { VTYPES } from './vtypes.js?v=49';
import { t, L } from './i18n.js?v=49';

// Rummets id hos PeerJS. Versionen ingår INTE (då hamnade en kompis med en äldre flik i ett eget rum utan
// att någon märkte det) — i stället jämförs versionen i 'hello' och den äldre laddar om sig själv.
const PREFIX = 'knuffrakan-rum-';
// rumskoden → id: bara A–Z/0–9 (PeerJS godtar inte åäö — "HÄST" gick inte att skapa alls): Å/Ä → A, Ö → O
export const roomKey = (room) => String(room || '').toUpperCase().replace(/[ÅÄ]/g, 'A').replace(/Ö/g, 'O').replace(/[^A-Z0-9]/g, '') || 'RUM';
// Relästation (TURN) för nät där två enheter inte når varandra direkt (skolans wifi, gästnät, många mobilnät).
// PeerJS egna TURN-servrar finns inte längre — en fungerande läggs här (kräver ett gratiskonto).
const TURN = [];
const PEER_OPTS = { config: { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }, ...TURN] } };
const ROW = 28;     // flyttal per bil i en ögonblicksbild
const HEAD = 6;     // [tid, fas, t, raceT, closeT, antal]
const PHASES = ['idle', 'grid', 'count', 'race', 'results', 'lobby', 'podium'];

// PeerJS 1.5.4 ligger lokalt i js/vendor (iPhone-appen ska inte bero på ett CDN); CDN:et är bara reserv på webben
let peerLoad = null;
function loadScript(src) {
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = src; s.onload = res; s.onerror = () => { s.remove(); rej(new Error('kunde inte ladda ' + src)); };
    document.head.appendChild(s);
  });
}
function loadPeer() {
  if (window.Peer) return Promise.resolve(window.Peer);
  peerLoad = peerLoad || (async () => {
    for (const src of [new URL('./vendor/peerjs.min.js', import.meta.url).href, 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js']) {
      try { await loadScript(src); if (window.Peer) return window.Peer; } catch { /* nästa */ }
    }
    peerLoad = null;
    throw new Error('PeerJS kunde inte laddas');
  })();
  return peerLoad;
}

const wait = (ms) => new Promise(r => setTimeout(r, ms));

// ---------------- Reläet (knuffrakan.8bitcat.io, server/API.md) ----------------
// När PeerJS inte kommer fram (strikta nät, många mobilnät) går trafiken via en WebSocket till vår server. Värden har
// alltid både PeerJS och reläet öppet för samma rumskod; gästen provar PeerJS först. NetHost/NetClient ser bara
// conn-liknande objekt (on/send/open) och behöver inte veta vilken väg en gäst kom.
const RELAY = 'wss://knuffrakan.8bitcat.io/rum/';
const FORCE_RELAY = typeof location !== 'undefined' && /[?&]relay=1(&|$)/.test(location.search);   // test: gästen går direkt via reläet
const MAX_RELAY_MSG = 250 * 1024;
const TE = new TextEncoder(), TD = new TextDecoder();

// Ett meddelande ↔ bytes. Samma objekt som PeerJS 'binary' tar: JSON + ArrayBuffer/typade arrayer (kommer ut som
// ArrayBuffer, som hos PeerJS). [0][JSON] utan binärt, annars [1][JSON-längd u32][JSON][bytes …] där JSON har
// {"$b":[start, längd]} på det binäras plats.
function encode(msg) {
  const bins = [];
  let size = 0;
  const json = TE.encode(JSON.stringify(msg, (k, v) => {
    if (v instanceof ArrayBuffer || ArrayBuffer.isView(v)) {
      const u = v instanceof ArrayBuffer ? new Uint8Array(v) : new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
      bins.push(u);
      size += u.length;
      return { $b: [size - u.length, u.length] };
    }
    return v;
  }));
  if (!bins.length) { const out = new Uint8Array(1 + json.length); out.set(json, 1); return out; }
  const out = new Uint8Array(5 + json.length + size);
  out[0] = 1; new DataView(out.buffer).setUint32(1, json.length); out.set(json, 5);
  let o = 5 + json.length;
  for (const u of bins) { out.set(u, o); o += u.length; }
  return out;
}
function decode(u) {
  if (!u.length) return null;
  if (u[0] === 0) return JSON.parse(TD.decode(u.subarray(1)));
  const n = new DataView(u.buffer, u.byteOffset, u.byteLength).getUint32(1), bin = 5 + n;
  return JSON.parse(TD.decode(u.subarray(5, bin)), (k, v) =>
    (v && typeof v === 'object' && Array.isArray(v.$b) && Object.keys(v).length === 1 ? u.slice(bin + v.$b[0], bin + v.$b[0] + v.$b[1]).buffer : v));
}
// liten händelsesändare (samma on() som PeerJS)
class Em {
  constructor() { this._h = {}; }
  on(e, f) { (this._h[e] = this._h[e] || []).push(f); return this; }
  emit(e, ...a) { for (const f of this._h[e] || []) { try { f(...a); } catch (err) { console.error(err); } } }
}
// Öppna reläet. Servern svarar {t:'ok'} när man är insläppt; en nekad anslutning öppnas och stängs direkt med en kod.
// Ut: { ws, id } eller { fail: 'nohost' (4004) | 'taken' (4009) | 'full' (4008) | 'noserver' }
function openWS(key, roll, timeout = 8000) {
  return new Promise((resolve) => {
    let ws, done = false, to = 0;
    const fin = (v) => { if (done) return; done = true; clearTimeout(to); if (!v.ws) try { ws?.close(); } catch { /* ok */ } resolve(v); };
    try { ws = new WebSocket(RELAY + key + '?roll=' + roll); } catch { fin({ fail: 'noserver' }); return; }
    ws.binaryType = 'arraybuffer';
    to = setTimeout(() => fin({ fail: 'noserver' }), timeout);
    ws.onmessage = (e) => { if (typeof e.data !== 'string') return; try { const m = JSON.parse(e.data); if (m.t === 'ok') fin({ ws, id: m.id }); } catch { /* ok */ } };
    ws.onclose = (e) => fin({ fail: e.code === 4004 ? 'nohost' : e.code === 4009 ? 'taken' : e.code === 4008 ? 'full' : 'noserver' });
    ws.onerror = () => {};
  });
}

// Värdens sida: en gäst som kom via reläet
class RelayConn extends Em {
  constructor(hub, rid) { super(); this.hub = hub; this.rid = rid; this.relay = true; this.peer = 'relä-' + rid; this._open = true; }
  get open() { return this._open && this.hub.ws?.readyState === 1; }
  send(msg) { if (this.open) this.hub.queue(this.rid, msg); }
  close() { this._gone(); }
  _gone() { if (!this._open) return; this._open = false; this.emit('close'); }
}
// Värdens relä. Allt som skickas under samma bildruta går i EN ram, och samma meddelande till flera gäster
// (broadcast: samma objekt i rad) blir EN post – ögonblicksbilden kostar alltså ett inkommande meddelande hos
// servern oavsett antal gäster. Ram: poster [op u8][n u8][id u16 × n][längd u32][innehåll], op 0 alla, 1 bara, 2 utom.
class RelayHost extends Em {
  constructor(key, ws) {
    super();
    this.key = key; this.conns = new Map(); this.q = []; this.flushing = false; this.closed = false; this.retry = 0;
    if (ws) this.attach(ws); else this.down();
  }
  attach(ws) {
    this.ws = ws; this.retry = 0;
    ws.onmessage = (e) => this.onMsg(e.data);
    ws.onclose = () => { if (this.ws === ws) this.down(); };
    clearInterval(this.pingT);
    this.pingT = setInterval(() => { if (ws.readyState === 1) ws.send('ping'); }, 20000);   // visar servern att värden lever
  }
  onMsg(d) {
    if (typeof d === 'string') {
      let m; try { m = JSON.parse(d); } catch { return; }
      if (m.t === 'join') { const c = new RelayConn(this, m.id); this.conns.set(m.id, c); this.emit('connection', c); }
      else if (m.t === 'leave') { const c = this.conns.get(m.id); this.conns.delete(m.id); c?._gone(); }
      return;
    }
    const u = new Uint8Array(d);
    if (u.length < 3) return;
    const c = this.conns.get((u[0] << 8) | u[1]);
    if (!c) return;
    let msg; try { msg = decode(u.subarray(2)); } catch { return; }
    c.emit('data', msg);
  }
  // reläet tappades (nätet hackade, appen låg i bakgrunden): gästerna där är borta – försök igen med paus
  down() {
    clearInterval(this.pingT);
    this.ws = null;
    for (const c of this.conns.values()) c._gone();
    this.conns.clear(); this.q = [];
    if (this.closed) return;
    this.retry = Math.min(30000, (this.retry || 1000) * 2);
    setTimeout(async () => {
      if (this.closed) return;
      const r = await openWS(this.key, 'vard');
      if (r.ws && !this.closed) this.attach(r.ws);
      else if (r.ws) r.ws.close();
      else if (r.fail !== 'taken') this.down();   // 'taken': någon annan har tagit reläet för rummet – ge upp det
    }, this.retry);
  }
  queue(id, msg) {
    const last = this.q[this.q.length - 1];
    if (last && last.msg === msg) last.ids.add(id);
    else this.q.push({ msg, data: encode(msg), ids: new Set([id]) });
    if (!this.flushing) { this.flushing = true; queueMicrotask(() => this.flush()); }
  }
  flush() {
    this.flushing = false;
    const q = this.q, ws = this.ws;
    this.q = [];
    if (!q.length || !ws || ws.readyState !== 1) return;
    const all = [...this.conns.keys()];
    const parts = [];
    let size = 0;
    for (const { data, ids } of q) {
      if (data.length > MAX_RELAY_MSG) { console.warn('för stort för reläet', data.length); continue; }
      const rest = all.filter((id) => !ids.has(id));
      const [op, list] = !rest.length ? [0, []] : rest.length < ids.size ? [2, rest] : [1, [...ids]];
      const head = new Uint8Array(6 + 2 * list.length), dv = new DataView(head.buffer);
      head[0] = op; head[1] = list.length;
      list.forEach((id, i) => dv.setUint16(2 + 2 * i, id));
      dv.setUint32(2 + 2 * list.length, data.length);
      parts.push(head, data);
      size += head.length + data.length;
    }
    const out = new Uint8Array(size);
    let o = 0;
    for (const p of parts) { out.set(p, o); o += p.length; }
    if (size) try { ws.send(out); } catch { /* på väg ut */ }
  }
  close() { this.closed = true; clearInterval(this.pingT); try { this.ws?.close(1000); } catch { /* ok */ } this.ws = null; }
}
// Värdens «peer» för NetHost: anslutningar både från PeerJS och från reläet
class HostPeer extends Em {
  constructor(peer, relay) {
    super();
    this.p = peer; this.relay = relay;
    peer?.on('connection', (c) => this.emit('connection', c));
    peer?.on('disconnected', () => this.emit('disconnected'));
    peer?.on('error', (e) => this.emit('error', e));
    relay?.on('connection', (c) => this.emit('connection', c));
  }
  get id() { return this.p?.id || null; }
  reconnect() { try { this.p?.reconnect(); } catch { /* ok */ } }
  destroy() { try { this.p?.destroy(); } catch { /* ok */ } this.relay?.close(); }
}
// Gästens sida av reläet: värdens ramar är [längd u32][innehåll] … (allt värden skickade under en bildruta).
// Knapptrycken ('in', 30 ggr/s) går bara när de ändras – högst 20 ggr/s och minst varannan sekund – eftersom varje
// meddelande till servern räknas mot gratisnivån.
class RelayClientConn extends Em {
  constructor(ws) {
    super();
    this.ws = ws; this.relay = true; this.lastIn = ''; this.lastInT = -1e9; this.inTimer = 0; this.pendingIn = null;
    ws.onmessage = (e) => {
      if (typeof e.data === 'string') return;
      const u = new Uint8Array(e.data), dv = new DataView(e.data);
      for (let p = 0; p + 4 <= u.length;) {
        const n = dv.getUint32(p);
        let m = null; try { m = decode(u.subarray(p + 4, p + 4 + n)); } catch { /* trasig */ }
        if (m) this.emit('data', m);
        p += 4 + n;
      }
    };
    ws.onclose = () => this.emit('close');
  }
  get open() { return this.ws.readyState === 1; }
  send(msg) {
    if (!this.open) return;
    if (msg && msg.t === 'in') { this.sendIn(msg); return; }
    this.ws.send(encode(msg));
  }
  sendIn(msg) {
    const s = JSON.stringify(msg), now = performance.now();
    if (s === this.lastIn && now - this.lastInT < 2000) return;
    if (now - this.lastInT < 50) {
      this.pendingIn = msg;
      if (!this.inTimer) this.inTimer = setTimeout(() => { this.inTimer = 0; const m = this.pendingIn; this.pendingIn = null; if (m && this.open) this.sendIn(m); }, 50 - (now - this.lastInT));
      return;
    }
    this.lastIn = s; this.lastInT = now;
    this.ws.send(encode(msg));
  }
  close() { try { this.ws.close(1000); } catch { /* ok */ } }
}
async function relayGuest(key) {
  const r = await openWS(key, 'gast');
  if (!r.ws) return r;
  const conn = new RelayClientConn(r.ws), peer = new Em();
  peer.destroy = () => conn.close();
  return { role: 'client', peer, conn, via: 'relay' };
}
// PeerJS-värd: öppna reläet för samma rum också
async function hostWithRelay(peer, key) {
  const r = await openWS(key, 'vard');
  if (r.ws) return { role: 'host', peer: new HostPeer(peer, new RelayHost(key, r.ws)), via: 'p2p' };
  if (r.fail === 'taken') {
    // någon kör redan rummet bara via reläet (deras nät når inte PeerJS): gå med där i stället för att dela rummet
    const g = await relayGuest(key);
    if (g.role) { try { peer.destroy(); } catch { /* ok */ } return g; }
    return { role: 'host', peer: new HostPeer(peer, null), via: 'p2p' };
  }
  // reläet svarar inte just nu: värd via PeerJS, reläet försöker igen i bakgrunden
  return { role: 'host', peer: new HostPeer(peer, new RelayHost(key, null)), via: 'p2p' };
}

// Gå med: { role: 'client', peer, conn } eller { fail }: 'nohost' (inget rum), 'blocked' (rummet finns men
// nätet stoppar kopplingen till värden), 'noserver' (kommer inte åt PeerJS-servern alls)
function tryJoin(Peer, hostId, timeout = 7000) {
  return new Promise((resolve) => {
    const peer = new Peer(PEER_OPTS);
    let done = false, opened = false;
    const fin = (v) => { if (done) return; done = true; if (!v.role) peer.destroy(); resolve(v); };
    peer.on('open', () => {
      opened = true;
      const conn = peer.connect(hostId, { serialization: 'binary', reliable: true });
      conn.on('open', () => fin({ role: 'client', peer, conn }));
      conn.on('error', () => fin({ fail: 'blocked' }));
    });
    // peer-unavailable kommer inom någon sekund om ingen värd finns; tystnad = värden finns men går inte att nå
    peer.on('error', (e) => fin({ fail: e.type === 'peer-unavailable' ? 'nohost' : opened || e.type === 'webrtc' ? 'blocked' : 'noserver' }));
    setTimeout(() => fin({ fail: opened ? 'blocked' : 'noserver' }), timeout);
  });
}

function tryHost(Peer, hostId) {
  return new Promise((resolve) => {
    const peer = new Peer(hostId, PEER_OPTS);
    let done = false;
    const fin = (v) => { if (done) return; done = true; if (!v.role) peer.destroy(); resolve(v); };
    peer.on('open', () => fin({ role: 'host', peer }));
    peer.on('error', (e) => fin({ fail: e.type === 'unavailable-id' ? 'taken' : 'noserver' }));
    setTimeout(() => fin({ fail: 'noserver' }), 8000);
  });
}

// Gå med i rummet — finns ingen värd blir man själv värd. Gästen provar PeerJS och går via reläet när PeerJS inte
// kommer fram ('blocked'/'noserver', eller direkt med ?relay=1). Värden öppnar både PeerJS och reläet.
// Ut: { role: 'host' | 'client', peer, conn?, via: 'p2p' | 'relay' } eller { fail: 'blocked' | 'noserver' | 'nohost' | 'full' }
export async function connectRoom(room, onStatus) {
  const key = roomKey(room), hostId = PREFIX + key;
  let Peer = null;
  try { Peer = await loadPeer(); } catch (e) { console.warn(e); }
  let fail = Peer ? 'nohost' : 'noserver';
  if (Peer && !FORCE_RELAY) {
    for (let attempt = 0; attempt < 3; attempt++) {
      onStatus?.(attempt && fail === 'blocked' ? 'Rummet finns — försöker koppla upp igen…' : 'Letar efter rummet…');
      const c = await tryJoin(Peer, hostId, attempt === 0 ? 8000 : 10000);
      if (c.role) return { ...c, via: 'p2p' };
      fail = c.fail;
      if (fail === 'noserver') break;
      if (fail === 'blocked') break;                // värden finns men nätet stoppar PeerJS — bli inte värd, ta reläet
      onStatus?.('Startar rummet…');
      const h = await tryHost(Peer, hostId);
      if (h.role) return hostWithRelay(h.peer, key);
      if (h.fail === 'noserver') { fail = 'noserver'; break; }
      await wait(400 + Math.random() * 800); // någon annan hann bli värd — försök gå med igen
    }
  }
  // PeerJS kom inte fram (eller ?relay=1): via reläet
  for (let attempt = 0; attempt < 3; attempt++) {
    onStatus?.(fail === 'blocked' ? 'Rummet finns — provar via relä…' : 'Letar efter rummet via relä…');
    const g = await relayGuest(key);
    if (g.role) return g;
    if (g.fail === 'full') return { fail: 'full' };
    if (g.fail !== 'nohost') return { fail };                     // reläet svarar inte heller
    if (fail === 'blocked') return { fail };                       // värden finns hos PeerJS men har inget relä öppet
    if (Peer && FORCE_RELAY && attempt === 0) {                    // test utan värd: bli vanlig värd
      onStatus?.('Startar rummet…');
      const h = await tryHost(Peer, hostId);
      if (h.role) return hostWithRelay(h.peer, key);
      if (h.fail === 'taken') return { fail: 'blocked' };
    }
    // PeerJS går inte att nå: bli värd bara i reläet
    onStatus?.('Startar rummet via relä…');
    const r = await openWS(key, 'vard');
    if (r.ws) return { role: 'host', peer: new HostPeer(null, new RelayHost(key, r.ws)), via: 'relay' };
    if (r.fail !== 'taken') return { fail };
    await wait(300 + Math.random() * 600);                         // någon hann före — gå med hos den
  }
  return { fail };
}

export function carInfo(car) {
  return { id: car.id, name: car.name, spec: car.spec, human: !!car.isPlayer || !!car.remote };
}

// ---------------- Värden ----------------
export class NetHost {
  constructor(game, peer) {
    this.game = game; this.peer = peer;
    this.clients = new Map(); // conn → car
    this.snapT = 0;
    peer.on('connection', (conn) => this.onConn(conn));
    peer.on('disconnected', () => { try { peer.reconnect(); } catch { /* ok */ } });
  }
  onConn(conn) {
    conn.on('data', (d) => this.onData(conn, d));
    conn.on('close', () => this.drop(conn));
    conn.on('error', () => this.drop(conn));
  }
  onData(conn, d) {
    const g = this.game;
    if (!d || typeof d !== 'object') return;
    if (d.t === 'hello') {
      // olika versioner: den äldre laddar om sig själv (gästen direkt; värden när den inte är mitt i ett race)
      if (d.proto !== PROTO) { conn.send({ t: 'old', proto: PROTO }); if (d.proto > PROTO) g.onNewerGuest?.(); return; }
      if (this.clients.has(conn)) return;
      const car = g.addRemotePlayer(String(d.name || t('Gäst')).slice(0, 16), d.spec, conn);
      this.clients.set(conn, car);
      conn.send({ t: 'welcome', you: car.id, track: g.trackId, cars: g.cars.map(carInfo), winner: g.race.lastWinner, gp: g.gpPublic?.(), snabb: !!g.snabb });
      this.broadcast({ t: 'add', car: carInfo(car) }, conn);
      // (nyckel + namn, inte färdig text: varje spelare ser meddelandet på sitt eget språk – js/i18n.js)
      g.notifyAll(L(conn.relay ? '👋 {n} är med! (via relä)' : '👋 {n} är med!', { n: car.name }));
      return;
    }
    const car = this.clients.get(conn);
    if (!car) return;
    if (d.t === 'in') {
      const r = car.remoteInput;
      r.throttle = +d.a || 0; r.brake = +d.b || 0; r.steer = Math.max(-1, Math.min(1, +d.s || 0)); r.handbrake = +d.h || 0; r.loader = +d.k || 0; r.fire = +d.w || 0;
    } else if (d.t === 'reset') g.requestReset(car);
    else if (d.t === 'ready') { g.setReady(car, d.on); this.lobbyT = 1; }
    else if (d.t === 'spec' && d.spec) { g.setSpec(car, d.spec); this.broadcast({ t: 'spec', id: car.id, spec: d.spec }, conn); }
  }
  drop(conn) {
    const car = this.clients.get(conn);
    if (!car) return;
    this.clients.delete(conn);
    this.game.removeRemotePlayer(car);
    this.broadcast({ t: 'remove', id: car.id });
    this.game.notifyAll(L('{n} lämnade', { n: car.name }));
  }
  broadcast(msg, except) {
    for (const c of this.clients.keys()) if (c !== except && c.open) { try { c.send(msg); } catch { /* ok */ } }
  }
  sendTo(car, msg) {
    for (const [c, k] of this.clients) if (k === car && c.open) { try { c.send(msg); } catch { /* ok */ } }
  }
  update(dt) {
    if (!this.clients.size) return;
    // lobbypanelen till gästerna två gånger i sekunden (direkt när någon trycker REDO)
    if (this.game.race.phase === 'lobby') {
      this.lobbyT = (this.lobbyT || 0) + dt;
      if (this.lobbyT > 0.5) { this.lobbyT = 0; this.broadcast({ t: 'lobbystate', info: this.game.lobbyState() }); }
    }
    this.snapT += dt;
    if (this.snapT < 0.05) return;
    this.snapT = 0;
    const g = this.game, r = g.race, cars = g.cars;
    const pk = g.weapons ? g.weapons.pack() : new Float32Array([0]);
    const a = new Float32Array(HEAD + cars.length * ROW + pk.length);
    a.set(pk, HEAD + cars.length * ROW);
    a[0] = g.simT; a[1] = PHASES.indexOf(r.phase); a[2] = r.t; a[3] = r.raceT; a[4] = r.closeT; a[5] = cars.length;
    cars.forEach((c, k) => {
      const v = c.veh, o = HEAD + k * ROW;
      a[o] = c.id;
      a[o + 1] = v.pos.x; a[o + 2] = v.pos.y; a[o + 3] = v.pos.z;
      a[o + 4] = v.quat.x; a[o + 5] = v.quat.y; a[o + 6] = v.quat.z; a[o + 7] = v.quat.w;
      a[o + 8] = v.vel.x; a[o + 9] = v.vel.y; a[o + 10] = v.vel.z;
      a[o + 11] = v.steer;
      for (let w = 0; w < 4; w++) a[o + 12 + w] = v.wheels[w].grounded ? v.wheels[w].dist : -1;
      a[o + 16] = c.health;
      let f = 0;
      if (c.wrecked) f |= 1; if (c.ghostT > 0) f |= 2; if (c.drafting) f |= 4; if (c.finished) f |= 8;
      if (v.wheels[2].slip > 0.35) f |= 16; if (v.wheels[3].slip > 0.35) f |= 32; if (v.hold) f |= 64;
      if (c.scrapeT > 0) f |= 128; if (c.grindT > 0) f |= 256; if (c.hidden) f |= 512; if (c.firing) f |= 1024;
      if (c.flatT > 0) f |= 2048; if (c.spookT > 0) f |= 4096; if (c.punctT > 0) f |= 8192;
      if (c.frozenT > 0) f |= 16384; if (c.shrinkT > 0) f |= 32768; if (c.shieldT > 0) f |= 65536; if (c.ballT > 0) f |= 131072; if (c.burnT > 0) f |= 262144;
      a[o + 17] = f;
      a[o + 18] = c.place;
      a[o + 19] = c.prog;
      a[o + 20] = v.vmax;
      a[o + 21] = c.saves ?? 3;
      a[o + 22] = c.lockT || 0; a[o + 23] = c.flipT || 0; a[o + 24] = c.rstate || 0; a[o + 25] = (v.loader || 0) + (v.T.special ? Math.round(Math.min(1, Math.max(0, v.tank ?? 1)) * 100) * 2 : 0);   // läge 0..1 + tank·200
      a[o + 26] = Weapons.code(c); a[o + 27] = c.weapon?.ammo || 0;
    });
    this.broadcast({ t: 's', b: a.buffer });
  }
}

// Bil hos gästen: samma läsfält som Vehicle, men styrd av ögonblicksbilder
export class RemoteVeh {
  constructor(T = VTYPES.stock) {
    this.T = T;
    this.pos = new THREE.Vector3(); this.quat = new THREE.Quaternion(); this.vel = new THREE.Vector3();
    this.fwd = new THREE.Vector3(0, 0, -1); this.up = new THREE.Vector3(0, 1, 0); this.right = new THREE.Vector3(1, 0, 0);
    this.speed = 0; this.vLong = 0; this.steer = 0; this.hold = false; this.vmax = 80; this.disabled = false;
    this.input = { throttle: 0, brake: 0, steer: 0, handbrake: 0 };
    this.wheels = T.wheels.map(w => ({ x: w.x, z: w.z, front: w.front, grounded: true, dist: T.rayLen * 0.8, spin: 0, slip: 0,
      hit: new THREE.Vector3(), normal: new THREE.Vector3(0, 1, 0) }));
    this._q = new THREE.Quaternion(); this._a = new THREE.Vector3();
  }
  set(ra, rb, al, dt) {
    const L = (i) => ra[i] + (rb[i] - ra[i]) * al;
    this.pos.set(L(1), L(2), L(3));
    this.quat.set(ra[4], ra[5], ra[6], ra[7]);
    this._q.set(rb[4], rb[5], rb[6], rb[7]);
    this.quat.slerp(this._q, al);
    this.vel.set(L(8), L(9), L(10));
    this.steer = L(11);
    this.fwd.set(0, 0, -1).applyQuaternion(this.quat);
    this.up.set(0, 1, 0).applyQuaternion(this.quat);
    this.right.set(1, 0, 0).applyQuaternion(this.quat);
    this.speed = this.vel.length();
    this.vLong = this.vel.dot(this.fwd);
    const f = rb[17];
    this.hold = !!(f & 64);
    this.wheels.forEach((w, k) => {
      const d = rb[12 + k];
      w.grounded = d >= 0;
      w.dist = d >= 0 ? (ra[12 + k] >= 0 ? L(12 + k) : d) : this.T.rayLen;
      w.slip = k === 2 ? ((f & 16) ? 0.6 : 0) : k === 3 ? ((f & 32) ? 0.6 : 0) : 0;
      this._a.set(w.x, 0, w.z).applyQuaternion(this.quat).add(this.pos);
      w.hit.copy(this._a).addScaledVector(this.up, -w.dist);
      w.normal.copy(this.up);
      w.spin += (this.vLong / this.T.wheelR) * dt;
    });
  }
}

// ---------------- Gästen ----------------
export class NetClient {
  constructor(game, peer, conn, hello) {
    this.game = game; this.peer = peer; this.conn = conn;
    this.buf = []; this.off = null; this.inT = 0;
    this.snapNext = new Set();
    this.lost = false;
    conn.on('data', (d) => this.onData(d));
    conn.on('close', () => this.onLost());
    conn.on('error', () => this.onLost());
    peer.on('error', (e) => { if (e.type === 'peer-unavailable' || e.type === 'network') this.onLost(); });
    conn.send({ t: 'hello', proto: PROTO, ...hello });
  }
  onLost() {
    if (this.lost) return;
    this.lost = true;
    this.game.onHostLost?.();
  }
  onData(d) {
    const g = this.game;
    if (!d || typeof d !== 'object') return;
    switch (d.t) {
      case 's': this.onSnap(new Float32Array(d.b)); break;
      case 'welcome': g.clientWelcome(d); break;
      case 'add': if (!g.carById(d.car.id)) g.addCarFromInfo(d.car); break;
      case 'remove': { const c = g.carById(d.id); if (c) g.removeCar(c); break; }
      case 'spec': g.setSpec(g.carById(d.id), d.spec); break;
      case 'hit': g.clientHit(d); break;
      case 'wreck': g.clientWreck(d); break;
      case 'unwreck': { const c = g.carById(d.id); if (c) c.view.resetDamage(); break; }
      case 'respawn': this.snapNext.add(d.id); break;
      case 'grid': if (d.snabb != null) g.snabb = !!d.snabb; g.clientGrid(); break;
      case 'lobby': g.clientLobby(); break;
      case 'track': g.setTrack(d.id); g.hud?.toast(t('Ny bana: {n}', { n: t(g.track.namn || d.id) })); break;
      case 'lobbystate':
        g.lobbyInfo = d.info; if (d.info.snabb != null) g.snabb = !!d.info.snabb;
        for (const p of d.info.players || []) { const c = g.carById(p.id); if (c) c.ready = p.ready; }
        break;
      case 'toast': g.hud?.toast(d.m, d.k); break;
      case 'flash': g.hud?.flash(d.m); if (d.beep) g.audio?.beep(true); break;
      case 'finish': g.clientFinish(d); break;
      case 'results': g.clientResults(d); break;
      case 'old': if (g.onVersionMismatch) g.onVersionMismatch(d.proto || 0); else g.hud?.toast('Någon kör en annan version — ladda om sidan', 'bad'); break;
      case 'wb': case 'wx': case 'wsh': case 'wgl': case 'wbn': case 'wsk': case 'wv2': case 'wbm': case 'wfw': case 'wbs': g.weapons?.onEvent(d); break;
      case 'splat': g.hud?.splat?.(); break;
      case 'gp': g.gp = d.gp; g.hud?.gpChanged?.(g); break;
    }
  }
  onSnap(a) {
    const now = performance.now();
    const st = a[0] * 1000;
    const est = now - st;
    if (this.off === null || est < this.off) this.off = est; else this.off += (est - this.off) * 0.01;
    const rows = new Map();
    const n = a[5];
    for (let k = 0; k < n; k++) { const o = HEAD + k * ROW; rows.set(a[o], a.subarray(o, o + ROW)); }
    if (a.length > HEAD + n * ROW) this.proj = { at: now, list: Weapons.unpack(a, HEAD + n * ROW) };
    this.buf.push({ t: st + this.off, head: a, rows });
    if (this.buf.length > 30) this.buf.shift();
  }
  // varje bildruta: skicka knapptryck, interpolera bilarna
  update(dt) {
    const g = this.game;
    this.inT += dt;
    if (this.inT > 1 / 30 && this.conn.open) {
      this.inT = 0;
      const s = g.input.state;
      this.conn.send({ t: 'in', a: +s.throttle.toFixed(2), b: +s.brake.toFixed(2), s: +s.steer.toFixed(3), h: s.handbrake, k: s.loader ? 1 : 0, w: s.fire ? 1 : 0 });
    }
    if (this.buf.length < 1) return;
    const rt = performance.now() - 110;
    let a = this.buf[0], b = this.buf[0];
    for (let i = 0; i < this.buf.length - 1; i++) {
      if (this.buf[i].t <= rt && this.buf[i + 1].t >= rt) { a = this.buf[i]; b = this.buf[i + 1]; break; }
      if (this.buf[i + 1].t < rt) { a = b = this.buf[i + 1]; }
    }
    const al = b.t > a.t ? Math.min(1, Math.max(0, (rt - a.t) / (b.t - a.t))) : 0;
    // racets läge
    const h = b.head, r = g.race;
    r.phase = PHASES[h[1]] || 'idle'; r.t = h[2]; r.raceT = h[3] + (r.phase === 'race' ? 0 : 0); r.closeT = h[4];
    g.clientLights();
    for (const car of g.cars) {
      const rb = b.rows.get(car.id); if (!rb) continue;
      let ra = a.rows.get(car.id) || rb;
      if (this.snapNext.has(car.id) || Math.hypot(rb[1] - ra[1], rb[3] - ra[3]) > 40) { ra = rb; this.snapNext.delete(car.id); }
      car.veh.set(ra, rb, ra === rb ? 1 : al, dt);
      car.p0.copy(car.veh.pos); car.p1.copy(car.veh.pos); car.q0.copy(car.veh.quat); car.q1.copy(car.veh.quat);
      car.health = rb[16];
      const f = rb[17];
      car.wrecked = !!(f & 1); car.ghostT = (f & 2) ? 1 : 0; car.drafting = !!(f & 4); car.finished = !!(f & 8);
      car.scrapeT = (f & 128) ? 0.15 : 0; car.grindT = (f & 256) ? 0.15 : 0; car.hidden = !!(f & 512);
      car.flatT = (f & 2048) ? 0.3 : 0; car.spookT = (f & 4096) ? 0.3 : 0; car.punctT = (f & 8192) ? 0.3 : 0;
      car.frozenT = (f & 16384) ? 0.3 : 0; car.shrinkT = (f & 32768) ? 0.3 : 0; car.shieldT = (f & 65536) ? 0.3 : 0; car.ballT = (f & 131072) ? 0.3 : 0; car.burnT = (f & 262144) ? 0.3 : 0;
      car.place = rb[18]; car.prog = rb[19]; car.lap = Math.floor(rb[19] / g.track.L);   // varvet ur framsteget (bara värden räknar varv)
      car.veh.vmax = rb[20]; car.saves = rb[21];
      car.lockT = rb[22]; car.flipT = rb[23]; car.rstate = rb[24]; { const x = rb[25], hi = Math.floor(x / 2); car.veh.loader = x - hi * 2; car.veh.tank = hi / 100; }
      car.wcode = rb[26]; car.wammo = rb[27]; car.firing = !!(f & 1024);
      car.trk.s = car.trk.s || 0;
      g.track.project(car.veh.pos.x, car.veh.pos.z, g.track.idx(((rb[19] % g.track.L) + g.track.L) % g.track.L), car.trk);
    }
    r.order = g.cars.slice().sort((x, y) => x.place - y.place);
  }
  send(msg) { if (this.conn.open) this.conn.send(msg); }
}
