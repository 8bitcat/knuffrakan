// Knuffrakan – servern (Cloudflare Worker + SQLite-Durable Objects på gratisnivån). Kontraktet står i ../API.md.
// Kopierad från Kurvkungens server (2026-12-10) och anpassad: inga rekord/topplistor, «första vunna racet» i stället
// för första GP, och ett binärt relä som klarar spelets ögonblicksbilder (20 bilar × 28 flyttal, 20 ggr/s).
//
//   POST /registrera, /token, /van/lagg-till, /van/ta-bort, /van/lista, /inne, /bjud, /lopp, /present, /brevlada,
//        /forsta-vinst, /liga, /liga/lopp, /spoke/spara, /spoke/lista, /spoke/hamta → Durable Objecten «Hub» (SQLite)
//   wss  /rum/<KOD>?roll=vard|gast                         → en Durable Object «Rum» per rumskod (reläet)
//   POST /test/stada {nyckel, koder:[kod]}                 → tar bort testspelare (bara med hemligheten TEST_NYCKEL)
//   GET  /                                                 → «ok» (för curl och övervakning)
//
// Identitet: spelet skapar `hemlig` (32 hex). Servern sparar bara sha256(hemlig) och ger spelaren en vänkod.
// Push: Hubben räknar ut vilka notiser som ska gå och lämnar dem till Workern, som skickar dem till Apple efter
// svaret (ctx.waitUntil). Token som Apple inte känner igen tas bort ur Hubben. Med `vanta: true` i kroppen väntar
// Workern in Apples svar och lägger dem i svaret som `push` (för testet).
// Hemligheter: APNS_KEY (Apples .p8), TEST_NYCKEL. Variabler: TEAM_ID, APNS_KEY_ID, TOPIC, APNS_HOST (bara test).
import { DurableObject } from 'cloudflare:workers';

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': 'content-type' };
const svar = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...CORS } });

const KODTECKEN = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';   // 32 tecken → byte % 32 ger jämn fördelning
const HEM_RE = /^[0-9a-f]{32}$/i, KOD_RE = /^[A-Z2-9]{6}$/, TOKEN_RE = /^[0-9a-f]{64,200}$/i;
const RUM_RE = /^[A-Z0-9]{3,8}$/;
const MAX_VANNER = 100, MAX_BJUD_TIMME = 20, MAX_TOKENS = 5, MAX_LADA = 100;
const PRESENT_KR = 300, VERV_KR = 1000, MAX_VERV = 10;
const INNE_S = 120, TYST_S = 30 * 60;

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const sha = async (s) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
// namn: inga styrtecken, högst `n` tecken (räknat i tecken, inte UTF-16)
const ren = (v, n) => [...String(v ?? '').normalize('NFC').replace(/[\u0000-\u001f\u007f-\u009f<>]/g, '').trim()].slice(0, n).join('').trim();
const kodRen = (v) => String(v ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');

// ---------- Svensk tid ----------
const fmtDag = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Stockholm', year: 'numeric', month: '2-digit', day: '2-digit' });
const fmtTim = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Stockholm', hour: '2-digit', hourCycle: 'h23' });
const dagSv = (t = Date.now()) => fmtDag.format(new Date(t));
// veckoligan (s5): ISO-vecka i svensk tid, «2026-V51»; veckan slutar söndag 24:00 svensk tid
const veckaSv = (t = Date.now()) => {
  const d = new Date(dagSv(t) + 'T12:00:00Z'), dow = (d.getUTCDay() + 6) % 7;
  const tor = new Date(+d - dow * 864e5 + 3 * 864e5), y = tor.getUTCFullYear(), jan4 = new Date(Date.UTC(y, 0, 4));
  const w = 1 + Math.round(((tor - jan4) / 864e5 - 3 + ((jan4.getUTCDay() + 6) % 7)) / 7);
  return { vecka: `${y}-V${String(w).padStart(2, '0')}`, dagarKvar: 7 - dow };
};
const DIVISIONER = 4, LIGA_MAX_POANG = 60, LIGA_VISA = 10;
// spöklopp (s8): bästa tiden per bana och spelare, med varvet som spöket kör
const BANA_RE = /^[a-z]{2,12}$/, SPOKE_MAX = 60000, SPOKE_MIN_MS = 15000, SPOKE_MAX_MS = 20 * 60000;
const igar = (dag) => new Date(Date.parse(dag + 'T12:00:00Z') - 864e5).toISOString().slice(0, 10);
const natt = (t = Date.now()) => { const h = +fmtTim.format(new Date(t)); return h >= 21 || h < 8; };   // ingen push 21–08 (utom bjud/vän)

// Notistexterna (svenska och engelska; övriga språk får engelska)
const TEXT = {
  van: { sv: (n) => `${n} lade till dig som vän`, en: (n) => `${n} added you as a friend` },
  inne: { sv: (n) => `${n} kör Backstreet Racing just nu. Hoppa in?`, en: (n) => `${n} is playing Backstreet Racing right now. Jump in?` },
  bjud: {
    sv: (n, b, r) => `${n} bjuder in dig till ett race på ${b} – kom och knuffas! Rum ${r}.`,
    en: (n, b, r) => `${n} invites you to a race on ${b} – come and push some cars! Room ${r}.`,
  },
  present: { sv: (n) => `${n} skickade 300 KR. Skicka tillbaka och få 300 själv.`, en: (n) => `${n} sent you 300 KR. Send some back and get 300 yourself.` },
  spoke: { sv: (n, b, s) => `👻 ${n} slog din tid på ${b} med ${s} s. Ta tillbaka rekordet!`, en: (n, b, s) => `👻 ${n} beat your time on ${b} by ${s} s. Take the record back!` },
};
const text = (typ, lang, ...a) => (TEXT[typ][lang] || TEXT[typ].en)(...a);

// ---------- APNs (samma upplägg som Kurvkungen, Earn Your Time och Pixelcity) ----------
let jwt = null, jwtT = 0;
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function apnsJwt(env) {
  const s = Math.floor(Date.now() / 1000);
  if (jwt && s - jwtT < 50 * 60) return jwt;
  const pem = String(env.APNS_KEY || '').replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const enc = (o) => b64u(new TextEncoder().encode(JSON.stringify(o)));
  const h = enc({ alg: 'ES256', kid: env.APNS_KEY_ID }), k = enc({ iss: env.TEAM_ID, iat: s });
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(`${h}.${k}`));
  jwt = `${h}.${k}.${b64u(sig)}`; jwtT = s;
  return jwt;
}
// p = {token, body, collapse, data}
async function skickaPush(env, p) {
  if (!env.APNS_KEY) return { status: 0, reason: 'ingen APNS_KEY' };
  const host = env.APNS_HOST || 'https://api.push.apple.com';
  const r = await fetch(`${host}/3/device/${p.token}`, {
    method: 'POST',
    headers: {
      authorization: `bearer ${await apnsJwt(env)}`, 'apns-topic': env.TOPIC, 'apns-push-type': 'alert', 'apns-priority': '10',
      'apns-expiration': String(Math.floor(Date.now() / 1000) + 3600), 'apns-collapse-id': p.collapse, 'content-type': 'application/json',
    },
    body: JSON.stringify({ aps: { alert: { title: 'Backstreet Racing', body: p.body }, sound: 'default' }, ...p.data }),
  });
  if (r.status === 200) return { status: 200 };
  const f = await r.json().catch(() => ({}));
  return { status: r.status, reason: f.reason || '' };
}
async function skickaAlla(env, hub, lista) {
  const res = await Promise.all(lista.map((p) => skickaPush(env, p).catch((e) => ({ status: 0, reason: String(e) }))));
  const borta = lista.filter((p, i) => res[i].status === 410 || /BadDeviceToken|DeviceTokenNotForTopic|Unregistered/.test(res[i].reason || '')).map((p) => p.token);
  if (borta.length) await hub.glom(borta);
  return res.map((r, i) => ({ till: lista[i].till, typ: lista[i].data.typ, ...r }));
}

// ---------- Workern ----------
export default {
  async fetch(req, env, ctx) {
    if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
    const url = new URL(req.url);
    const rum = url.pathname.match(/^\/rum\/([A-Za-z0-9]{3,8})$/);
    if (rum) {
      if (req.headers.get('Upgrade') !== 'websocket') return svar({ ok: false, fel: 'bara websocket' }, 426);
      return env.RUM.get(env.RUM.idFromName(rum[1].toUpperCase())).fetch(req);
    }
    if (req.method === 'GET' && url.pathname === '/') return svar({ ok: true, tjanst: 'Knuffrakan' });
    if (req.method !== 'POST') return svar({ ok: false, fel: 'bara POST' }, 405);
    let d;
    try { d = await req.json(); } catch { return svar({ ok: false, fel: 'trasig JSON' }, 400); }
    if (!d || typeof d !== 'object' || Array.isArray(d)) return svar({ ok: false, fel: 'trasig JSON' }, 400);
    const hub = env.HUB.get(env.HUB.idFromName('hub'));

    if (url.pathname === '/test/stada') {
      if (!env.TEST_NYCKEL || String(d.nyckel || '') !== env.TEST_NYCKEL) return svar({ ok: false, fel: 'fel nyckel' }, 403);
      return svar({ ok: true, ...(await hub.stada((Array.isArray(d.koder) ? d.koder : []).map(kodRen).filter((k) => KOD_RE.test(k)))) });
    }
    if (!VAGAR.has(url.pathname)) return svar({ ok: false, fel: 'okänd adress' }, 404);
    // testklocka (bara med TEST_NYCKEL): veckoligans skifte går att prova utan att vänta en vecka
    const testNu = env.TEST_NYCKEL && String(d.nyckel || '') === env.TEST_NYCKEL && Number.isFinite(+d.testNu) ? +d.testNu : 0;
    d.testKlocka = !!testNu;   // ligan räknar då i egna veckor («T2027-V09») och rör aldrig de riktiga
    const r = await hub.anrop(url.pathname, d, testNu || Date.now());
    const push = r.push || [];
    if (push.length && d.vanta === true) r.body.push = await skickaAlla(env, hub, push);
    else if (push.length) ctx.waitUntil(skickaAlla(env, hub, push));
    return svar(r.body, r.status || 200);
  },
};
const VAGAR = new Set(['/registrera', '/token', '/van/lagg-till', '/van/ta-bort', '/van/lista', '/inne', '/bjud', '/lopp', '/present',
  '/brevlada', '/forsta-vinst', '/liga', '/liga/lopp', '/spoke/spara', '/spoke/lista', '/spoke/hamta']);

// ---------- Hubben: allt som sparas, i SQLite ----------
// spelare  kod (vänkod), h = sha256(hemlig), namn, vervad_av, belonade (värvningar som gett KR), vinst (första vunna
//          racet klart), inne_t (senaste hjärtslaget, ms), rum, titel
// tokens   token → kod, lang          vanner  (a, b) åt båda hållen
// par      (a < b): sist = senaste dagen med race ihop (svensk tid), streak = dagar i rad
// sparr    (typ, fran, till) → v: present = dagen, inne = senaste pushen (ms)
// brevlada id, kod, typ ('kr'), belopp, fran, namn, varfor ('present'|'vervning')
// bjudlogg (kod, t, n)
// liga     kod → div (0 brons … 3 diamant), senast (veckan som sist räknades ihop), utfall (-1 ner, 0, 1 upp), plats, kr
// ligapoang (vecka, kod) → div, poang, lopp, namn       meta  k → v (ligavecka = veckan som pågår)
// spoken   (kod, bana) → tid (ms), data (varvet, kodat av spelet), spec (bilens utseende, JSON), t
const fel = (text, status = 400) => ({ status, body: { ok: false, fel: text } });
const ok = (data = {}, push = []) => ({ status: 200, body: { ok: true, ...data }, push });

export class Hub extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS spelare (kod TEXT PRIMARY KEY, h TEXT NOT NULL UNIQUE, namn TEXT NOT NULL, vervad_av TEXT,
        belonade INTEGER NOT NULL DEFAULT 0, vinst INTEGER NOT NULL DEFAULT 0, inne_t INTEGER, rum TEXT, titel TEXT, skapad INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS tokens (token TEXT PRIMARY KEY, kod TEXT NOT NULL, lang TEXT, t INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS tokens_kod ON tokens (kod);
      CREATE TABLE IF NOT EXISTS vanner (a TEXT NOT NULL, b TEXT NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (a, b));
      CREATE TABLE IF NOT EXISTS par (a TEXT NOT NULL, b TEXT NOT NULL, sist TEXT, streak INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (a, b));
      CREATE TABLE IF NOT EXISTS sparr (typ TEXT NOT NULL, fran TEXT NOT NULL, till TEXT NOT NULL, v TEXT NOT NULL, PRIMARY KEY (typ, fran, till));
      CREATE TABLE IF NOT EXISTS brevlada (id INTEGER PRIMARY KEY AUTOINCREMENT, kod TEXT NOT NULL, typ TEXT NOT NULL, belopp INTEGER NOT NULL,
        fran TEXT, namn TEXT, varfor TEXT, t INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS brevlada_kod ON brevlada (kod);
      CREATE TABLE IF NOT EXISTS bjudlogg (kod TEXT NOT NULL, t INTEGER NOT NULL, n INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS bjudlogg_kod ON bjudlogg (kod, t);
      CREATE TABLE IF NOT EXISTS liga (kod TEXT PRIMARY KEY, div INTEGER NOT NULL DEFAULT 0, senast TEXT, utfall INTEGER, plats INTEGER, kr INTEGER);
      CREATE TABLE IF NOT EXISTS ligapoang (vecka TEXT NOT NULL, kod TEXT NOT NULL, div INTEGER NOT NULL, poang INTEGER NOT NULL, lopp INTEGER NOT NULL, namn TEXT, PRIMARY KEY (vecka, kod));
      CREATE INDEX IF NOT EXISTS ligapoang_div ON ligapoang (vecka, div, poang);
      CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT);
      CREATE TABLE IF NOT EXISTS spoken (kod TEXT NOT NULL, bana TEXT NOT NULL, tid INTEGER NOT NULL, data TEXT NOT NULL, spec TEXT, t INTEGER NOT NULL, PRIMARY KEY (kod, bana));
    `);
  }

  // veckoligan: första anropet en ny vecka räknar ihop den förra. Per division: översta 20 % (minst 1) går upp,
  // nedersta 20 % (minst 5 i divisionen) går ner. KR i brevlådan: 1:a 1000 × (div+1), 2–3: 500 × (div+1), övriga uppflyttade 250 × (div+1).
  ligaSkifte(nu, pre = '') {
    const vecka = pre + veckaSv(nu).vecka, mk = 'ligavecka' + pre, m = this.rad('SELECT v FROM meta WHERE k = ?', mk);
    if (m?.v === vecka) return;
    if (m && m.v > vecka) return;   // klockan gick bakåt: räkna aldrig ihop en vecka två gånger
    this.sql.exec('INSERT OR REPLACE INTO meta (k, v) VALUES (?, ?)', mk, vecka);
    if (!m) return;
    const forra = m.v;
    for (let div = 0; div < DIVISIONER; div++) {
      const r = this.rader('SELECT kod FROM ligapoang WHERE vecka = ? AND div = ? AND poang > 0 ORDER BY poang DESC, lopp ASC', forra, div);
      const n = r.length; if (!n) continue;
      const upp = div < DIVISIONER - 1 ? Math.max(1, Math.floor(n * 0.2)) : 0, ner = div > 0 && n >= 5 ? Math.floor(n * 0.2) : 0;
      r.forEach((x, i) => {
        const utfall = i < upp ? 1 : i >= n - ner ? -1 : 0;
        const kr = i === 0 ? 1000 * (div + 1) : i < 3 ? 500 * (div + 1) : utfall === 1 ? 250 * (div + 1) : 0;
        this.sql.exec('INSERT INTO liga (kod, div, senast, utfall, plats, kr) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(kod) DO UPDATE SET div = excluded.div, senast = excluded.senast, utfall = excluded.utfall, plats = excluded.plats, kr = excluded.kr',
          x.kod, Math.max(0, Math.min(DIVISIONER - 1, div + utfall)), forra, utfall, i + 1, kr);
        if (kr) this.sql.exec("INSERT INTO brevlada (kod, typ, belopp, fran, namn, varfor, t) VALUES (?, 'kr', ?, NULL, 'Veckoligan', 'liga', ?)", x.kod, kr, nu);
      });
    }
    this.sql.exec('DELETE FROM ligapoang WHERE vecka < ? AND substr(vecka, 1, 1) = substr(?, 1, 1)', forra, forra);   // bara förra och denna veckan sparas
  }
  ligaLage(mig, nu, pre = '') {
    const v = veckaSv(nu), vecka = pre + v.vecka, dagarKvar = v.dagarKvar;
    const l = this.rad('SELECT * FROM liga WHERE kod = ?', mig), div = l?.div ?? 0;
    const jag = this.rad('SELECT poang, lopp FROM ligapoang WHERE vecka = ? AND kod = ?', vecka, mig);
    const antal = this.rad('SELECT COUNT(*) AS n FROM ligapoang WHERE vecka = ? AND div = ?', vecka, div).n;
    const plats = jag ? this.rad('SELECT COUNT(*) AS n FROM ligapoang WHERE vecka = ? AND div = ? AND poang > ?', vecka, div, jag.poang).n + 1 : null;
    const lista = this.rader('SELECT kod, namn, poang FROM ligapoang WHERE vecka = ? AND div = ? ORDER BY poang DESC, lopp ASC LIMIT ?', vecka, div, LIGA_VISA)
      .map((r) => ({ namn: r.namn || '?', poang: r.poang, jag: r.kod === mig }));
    return { vecka, dagarKvar, div, poang: jag?.poang || 0, lopp: jag?.lopp || 0, plats, antal,
      upp: div < DIVISIONER - 1 ? Math.max(1, Math.floor(antal * 0.2)) : 0, ner: div > 0 && antal >= 5 ? Math.floor(antal * 0.2) : 0, lista,
      forra: l?.senast ? { vecka: l.senast, utfall: l.utfall, plats: l.plats, kr: l.kr } : null };
  }

  rader(q, ...b) { return this.sql.exec(q, ...b).toArray(); }
  rad(q, ...b) { return this.rader(q, ...b)[0] || null; }
  vanKoder(kod) { return this.rader('SELECT b FROM vanner WHERE a = ?', kod).map((r) => r.b); }
  arVanner(a, b) { return !!this.rad('SELECT 1 AS x FROM vanner WHERE a = ? AND b = ?', a, b); }
  // push-poster till alla telefoner för `till`
  push(till, typ, fran, data, bygg) {
    return this.rader('SELECT token, lang FROM tokens WHERE kod = ?', till)
      .map((t) => ({ till, token: t.token, body: bygg(t.lang || 'sv'), collapse: `${typ}-${fran}`, data: { typ, ...data } }));
  }
  // streak som gäller i dag: räknas bara om senaste racet var i dag eller i går
  streak(p, idag) { return p && (p.sist === idag || p.sist === igar(idag)) ? p.streak : 0; }
  parRad(a, b) { const [x, y] = a < b ? [a, b] : [b, a]; return this.rad('SELECT * FROM par WHERE a = ? AND b = ?', x, y); }

  nyKod() {
    for (;;) {
      const k = [...crypto.getRandomValues(new Uint8Array(6))].map((x) => KODTECKEN[x % 32]).join('');
      if (!this.rad('SELECT 1 AS x FROM spelare WHERE kod = ?', k)) return k;
    }
  }

  // anrop från Workern: (vägen, kroppen, tiden) → {status, body, push}
  async anrop(vag, d, nu) {
    const hem = String(d.hemlig || '').toLowerCase();
    if (!HEM_RE.test(hem)) return fel('hemlig saknas', 400);
    const h = await sha(hem);
    const jag = this.rad('SELECT * FROM spelare WHERE h = ?', h);

    if (vag === '/registrera') {
      const namn = ren(d.namn, 16) || jag?.namn || 'Förare';
      if (jag) {
        if (jag.namn !== namn) this.sql.exec('UPDATE spelare SET namn = ? WHERE kod = ?', namn, jag.kod);
        return ok({ kod: jag.kod });
      }
      const kod = this.nyKod(), vk = kodRen(d.vervadAv);
      const vervad = KOD_RE.test(vk) && this.rad('SELECT 1 AS x FROM spelare WHERE kod = ?', vk) ? vk : null;
      this.sql.exec('INSERT INTO spelare (kod, h, namn, vervad_av, skapad) VALUES (?, ?, ?, ?, ?)', kod, h, namn, vervad, nu);
      return ok({ kod });
    }
    if (!jag) return fel('okänd spelare – registrera först', 403);
    const mig = jag.kod;

    switch (vag) {
      case '/token': {
        const token = String(d.token || '').toLowerCase();
        // tom token = spelaren stängde av notiserna: glöm alla telefoner för spelaren
        if (!token) { this.sql.exec('DELETE FROM tokens WHERE kod = ?', mig); return ok({ borttagna: true }); }
        if (!TOKEN_RE.test(token)) return fel('ogiltig token');
        const lang = /^[a-z]{2}(-[A-Za-z]{2,4})?$/.test(String(d.lang || '')) ? String(d.lang).slice(0, 2) : 'sv';
        this.sql.exec('INSERT OR REPLACE INTO tokens (token, kod, lang, t) VALUES (?, ?, ?, ?)', token, mig, lang, nu);
        // högst fem telefoner per spelare: de äldsta får gå
        this.sql.exec('DELETE FROM tokens WHERE kod = ? AND token NOT IN (SELECT token FROM tokens WHERE kod = ? ORDER BY t DESC LIMIT ?)', mig, mig, MAX_TOKENS);
        return ok();
      }

      case '/van/lagg-till': {
        const kod = kodRen(d.kod);
        const van = KOD_RE.test(kod) ? this.rad('SELECT kod, namn FROM spelare WHERE kod = ?', kod) : null;
        if (!van) return fel('hittade ingen spelare med den koden', 404);
        if (kod === mig) return fel('du kan inte lägga till dig själv');
        if (this.arVanner(mig, kod)) return ok({ van: { kod, namn: van.namn } });
        const antal = (k) => this.rad('SELECT COUNT(*) AS n FROM vanner WHERE a = ?', k).n;
        if (antal(mig) >= MAX_VANNER) return fel('du har redan 100 vänner', 429);
        if (antal(kod) >= MAX_VANNER) return fel('din vän har redan 100 vänner', 429);
        this.sql.exec('INSERT OR IGNORE INTO vanner (a, b, t) VALUES (?, ?, ?), (?, ?, ?)', mig, kod, nu, kod, mig, nu);
        // vänförfrågan får skickas även på natten
        return ok({ van: { kod, namn: van.namn } }, this.push(kod, 'van', mig, { kod: mig }, (l) => text('van', l, jag.namn)));
      }

      case '/van/ta-bort': {
        const kod = kodRen(d.kod);
        this.sql.exec('DELETE FROM vanner WHERE (a = ? AND b = ?) OR (a = ? AND b = ?)', mig, kod, kod, mig);
        return ok();
      }

      case '/van/lista': {
        const idag = dagSv(nu);
        const vanner = this.rader(`SELECT s.kod, s.namn, s.inne_t, s.rum, s.titel FROM vanner v JOIN spelare s ON s.kod = v.b WHERE v.a = ?`, mig)
          .map((s) => {
            const inne = !!s.inne_t && nu - s.inne_t < INNE_S * 1000;
            return { kod: s.kod, namn: s.namn, inne, rum: inne ? s.rum || null : null, titel: s.titel || null, vanstreak: this.streak(this.parRad(mig, s.kod), idag) };
          })
          .sort((a, b) => (b.inne - a.inne) || a.namn.localeCompare(b.namn, 'sv'));
        return ok({ vanner });
      }

      case '/inne': {
        const rum = kodRen(d.rum), titel = ren(d.titel, 30);
        const tyst = !jag.inne_t || nu - jag.inne_t > TYST_S * 1000;
        this.sql.exec('UPDATE spelare SET inne_t = ?, rum = ?, titel = ? WHERE kod = ?', nu, RUM_RE.test(rum) ? rum : null, titel || null, mig);
        if (!tyst || natt(nu)) return ok();
        // vänner man kört race med, högst en gång per dygn och vänpar
        const push = [];
        for (const v of this.vanKoder(mig)) {
          const p = this.parRad(mig, v);
          if (!p || !p.sist) continue;
          const s = this.rad("SELECT v FROM sparr WHERE typ = 'inne' AND fran = ? AND till = ?", mig, v);
          if (s && nu - +s.v < 864e5) continue;
          const ut = this.push(v, 'inne', mig, RUM_RE.test(rum) ? { rum } : {}, (l) => text('inne', l, jag.namn));
          if (!ut.length) continue;
          this.sql.exec("INSERT OR REPLACE INTO sparr (typ, fran, till, v) VALUES ('inne', ?, ?, ?)", mig, v, String(nu));
          push.push(...ut);
        }
        return ok({}, push);
      }

      case '/bjud': {
        const rum = kodRen(d.rum), bana = ren(d.bana, 30) || '?';
        if (!RUM_RE.test(rum)) return fel('ogiltigt rum');
        const till = [...new Set((Array.isArray(d.till) ? d.till : []).map(kodRen))].filter((k) => k !== mig && this.arVanner(mig, k));
        this.sql.exec('DELETE FROM bjudlogg WHERE t < ?', nu - 3600e3);
        const senaste = this.rad('SELECT COALESCE(SUM(n), 0) AS n FROM bjudlogg WHERE kod = ? AND t >= ?', mig, nu - 3600e3).n;
        if (senaste + till.length > MAX_BJUD_TIMME) return fel('högst 20 inbjudningar i timmen', 429);
        if (!till.length) return ok({ skickade: 0 });
        this.sql.exec('INSERT INTO bjudlogg (kod, t, n) VALUES (?, ?, ?)', mig, nu, till.length);
        const push = till.flatMap((k) => this.push(k, 'bjud', mig, { rum }, (l) => text('bjud', l, jag.namn, bana, rum)));
        return ok({ skickade: till.length }, push);
      }

      case '/lopp': {
        const idag = dagSv(nu), vanstreak = {};
        for (const k of new Set((Array.isArray(d.med) ? d.med : []).map(kodRen))) {
          if (k === mig || !this.arVanner(mig, k)) continue;
          const [a, b] = mig < k ? [mig, k] : [k, mig], p = this.parRad(a, b);
          let streak = 1;
          if (p && p.sist === idag) streak = p.streak;
          else if (p && p.sist === igar(idag)) streak = p.streak + 1;
          if (!p || p.sist !== idag) this.sql.exec('INSERT OR REPLACE INTO par (a, b, sist, streak) VALUES (?, ?, ?, ?)', a, b, idag, streak);
          vanstreak[k] = streak;
        }
        return ok({ vanstreak });
      }

      case '/present': {
        const till = kodRen(d.till);
        if (!this.arVanner(mig, till)) return fel('inte vänner', 403);
        const idag = dagSv(nu), s = this.rad("SELECT v FROM sparr WHERE typ = 'present' AND fran = ? AND till = ?", mig, till);
        if (s && s.v === idag) return fel('du har redan skickat en present till den vännen i dag', 429);
        if (this.rad('SELECT COUNT(*) AS n FROM brevlada WHERE kod = ?', till).n >= MAX_LADA) return fel('vännens brevlåda är full', 429);
        this.sql.exec("INSERT OR REPLACE INTO sparr (typ, fran, till, v) VALUES ('present', ?, ?, ?)", mig, till, idag);
        this.sql.exec("INSERT INTO brevlada (kod, typ, belopp, fran, namn, varfor, t) VALUES (?, 'kr', ?, ?, ?, 'present', ?)", till, PRESENT_KR, mig, jag.namn, nu);
        return ok({}, natt(nu) ? [] : this.push(till, 'present', mig, {}, (l) => text('present', l, jag.namn)));
      }

      case '/brevlada': {
        const saker = this.rader('SELECT id, typ, belopp, fran, namn, varfor FROM brevlada WHERE kod = ? ORDER BY id', mig);
        if (saker.length) this.sql.exec('DELETE FROM brevlada WHERE kod = ? AND id <= ?', mig, saker[saker.length - 1].id);
        return ok({ saker });
      }

      case '/liga': {
        const pre = d.testKlocka ? 'T' : '';
        this.ligaSkifte(nu, pre);
        return ok({ liga: this.ligaLage(mig, nu, pre) });
      }
      case '/liga/lopp': {
        // ett onlinelopp: poängen räknas av spelet (placering + vrak), servern klämmer till 0–60 per lopp
        const p = Math.max(0, Math.min(LIGA_MAX_POANG, Math.round(+d.poang || 0)));
        const pre = d.testKlocka ? 'T' : '';
        this.ligaSkifte(nu, pre);
        const vecka = pre + veckaSv(nu).vecka, div = this.rad('SELECT div FROM liga WHERE kod = ?', mig)?.div ?? 0;
        this.sql.exec('INSERT INTO ligapoang (vecka, kod, div, poang, lopp, namn) VALUES (?, ?, ?, ?, 1, ?) ON CONFLICT(vecka, kod) DO UPDATE SET poang = poang + excluded.poang, lopp = lopp + 1, namn = excluded.namn',
          vecka, mig, div, p, jag.namn);
        return ok({ liga: this.ligaLage(mig, nu, pre), fick: p });
      }
      case '/spoke/spara': {
        // en ny bästa tid på banan: sparas bara om den är bättre. Vänner som hade en bättre tid än min förra
        // (eller som jag inte hade någon tid mot) men sämre än den nya får en notis.
        const bana = String(d.bana || ''), tid = Math.round(+d.tid || 0), data = String(d.data || '');
        if (!BANA_RE.test(bana) || !(tid >= SPOKE_MIN_MS && tid <= SPOKE_MAX_MS) || !data || data.length > SPOKE_MAX) return fel('ogiltig tid');
        let spec = null;
        try { const o = JSON.parse(String(d.spec || 'null')); if (o && typeof o === 'object') spec = JSON.stringify({ kind: ren(o.kind, 16), colors: Array.isArray(o.colors) ? o.colors.slice(0, 3).map((c) => ren(c, 9)) : undefined, pattern: ren(o.pattern, 12), number: Math.max(0, Math.min(99, +o.number || 0)), shape: Math.max(0, Math.min(5, +o.shape || 0)) }); } catch { /* utan utseende */ }
        const fore = this.rad('SELECT tid FROM spoken WHERE kod = ? AND bana = ?', mig, bana);
        if (fore && fore.tid <= tid) return ok({ battre: false, tid: fore.tid, slog: [] });
        this.sql.exec('INSERT INTO spoken (kod, bana, tid, data, spec, t) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(kod, bana) DO UPDATE SET tid = excluded.tid, data = excluded.data, spec = excluded.spec, t = excluded.t',
          mig, bana, tid, data, spec, nu);
        const forr = fore?.tid ?? Infinity;
        const slagna = this.rader(`SELECT s.kod, s.tid, p.namn FROM spoken s JOIN vanner v ON v.a = ? AND v.b = s.kod JOIN spelare p ON p.kod = s.kod WHERE s.bana = ? AND s.tid > ? AND s.tid <= ?`, mig, bana, tid, forr === Infinity ? SPOKE_MAX_MS : forr);
        const bn = { sv: ren(d.banaSv, 24) || bana, en: ren(d.banaEn, 24) || bana };
        const push = natt(nu) ? [] : slagna.flatMap((x) => this.push(x.kod, 'spoke', mig, { bana }, (l) => text('spoke', l, jag.namn, l === 'sv' ? bn.sv : bn.en, ((x.tid - tid) / 1000).toFixed(1).replace('.', l === 'sv' ? ',' : '.'))));
        return ok({ battre: true, tid, slog: slagna.map((x) => ({ namn: x.namn, tid: x.tid })) }, push);
      }
      case '/spoke/lista': {
        // vännernas och min tid på banan, snabbast först
        const bana = String(d.bana || '');
        if (!BANA_RE.test(bana)) return fel('okänd bana');
        const r = this.rader(`SELECT s.kod, s.tid, p.namn FROM spoken s JOIN spelare p ON p.kod = s.kod WHERE s.bana = ? AND (s.kod = ? OR s.kod IN (SELECT b FROM vanner WHERE a = ?)) ORDER BY s.tid ASC LIMIT 50`, bana, mig, mig);
        return ok({ tider: r.map((x) => ({ kod: x.kod, namn: x.namn, tid: x.tid, jag: x.kod === mig })) });
      }
      case '/spoke/hamta': {
        // ett spöke: bara mitt eget eller en väns
        const bana = String(d.bana || ''), kod = kodRen(d.kod);
        if (!BANA_RE.test(bana) || !KOD_RE.test(kod)) return fel('okänd bana');
        if (kod !== mig && !this.arVanner(mig, kod)) return fel('inte vänner', 403);
        const x = this.rad('SELECT s.tid, s.data, s.spec, p.namn FROM spoken s JOIN spelare p ON p.kod = s.kod WHERE s.kod = ? AND s.bana = ?', kod, bana);
        if (!x) return fel('ingen tid', 404);
        let spec = null; try { spec = JSON.parse(x.spec || 'null'); } catch { /* ok */ }
        return ok({ spoke: { kod, namn: x.namn, tid: x.tid, data: x.data, spec } });
      }
      case '/forsta-vinst': {
        // första vunna racet: är spelaren värvad får både värvaren och spelaren KR (en gång, högst 10 per värvare)
        if (jag.vinst) return ok();
        this.sql.exec('UPDATE spelare SET vinst = 1 WHERE kod = ?', mig);
        const v = jag.vervad_av && this.rad('SELECT kod, namn, belonade FROM spelare WHERE kod = ?', jag.vervad_av);
        if (!v || v.belonade >= MAX_VERV) return ok();
        this.sql.exec('UPDATE spelare SET belonade = belonade + 1 WHERE kod = ?', v.kod);
        this.sql.exec("INSERT INTO brevlada (kod, typ, belopp, fran, namn, varfor, t) VALUES (?, 'kr', ?, ?, ?, 'vervning', ?), (?, 'kr', ?, ?, ?, 'vervning', ?)",
          mig, VERV_KR, v.kod, v.namn, nu, v.kod, VERV_KR, mig, jag.namn, nu);
        return ok();
      }
    }
    return fel('okänd adress', 404);
  }

  // token som Apple inte känner igen
  glom(tokens) {
    for (const t of tokens) this.sql.exec('DELETE FROM tokens WHERE token = ?', t);
  }

  // testspelare bort (bara via /test/stada med TEST_NYCKEL)
  stada(koder) {
    if (!koder.length) return { borttagna: 0 };
    const q = koder.map(() => '?').join(', ');
    const n = this.rad(`SELECT COUNT(*) AS n FROM spelare WHERE kod IN (${q})`, ...koder).n;
    for (const tab of ['tokens', 'brevlada', 'bjudlogg', 'liga', 'ligapoang', 'spoken', 'spelare']) this.sql.exec(`DELETE FROM ${tab} WHERE kod IN (${q})`, ...koder);
    this.sql.exec(`DELETE FROM brevlada WHERE fran IN (${q})`, ...koder);
    for (const tab of ['vanner', 'par']) this.sql.exec(`DELETE FROM ${tab} WHERE a IN (${q}) OR b IN (${q})`, ...koder, ...koder);
    this.sql.exec(`DELETE FROM sparr WHERE fran IN (${q}) OR till IN (${q})`, ...koder, ...koder);
    this.sql.exec(`UPDATE spelare SET vervad_av = NULL WHERE vervad_av IN (${q})`, ...koder);
    this.sql.exec("DELETE FROM meta WHERE k = 'ligaveckaT'");   // testklockans vecka, så att nästa test får ett skifte igen
    return { borttagna: n };
  }
}

// ---------- Reläet: en Durable Object per rumskod ----------
// Binärt, så att spelets ögonblicksbilder (Float32Array) går rakt igenom. Ramarna (alla tal big-endian):
//   gäst → server:  [innehåll]                         → värden får [gäst-id u16][innehåll]
//   värd → server:  en eller flera poster [op u8][n u8][id u16 × n][längd u32][innehåll]
//                   op 0 = till alla gäster, 1 = bara till id:na, 2 = till alla utom id:na
//   server → gäst:  EN ram per värdram med gästens poster: [längd u32][innehåll] [längd u32][innehåll] …
//   server → värd (text): {"t":"join","id":N}, {"t":"leave","id":N}
//   server → den som släpps in (text, först): {"t":"ok"} till värden, {"t":"ok","id":N} till en gäst. En nekad
//   anslutning öppnas och stängs direkt med koden – klienten ska alltså vänta på 'ok', inte på 'open'.
// Samma ögonblicksbild till alla är alltså EN inkommande ram (Cloudflare räknar inkommande meddelanden 20:1 mot
// gratisnivåns 100 000 anrop/dag; det som skickas ut kostar inget). Gäster med samma poster får samma ram.
// Textmeddelandet 'ping' besvaras med 'pong' utan att väcka rummet. Värden pingar var 20:e s; en värd som varken
// pingat eller skickat något på 65 s räknas som borta (appen kan ha frusits i bakgrunden utan att stänga).
// Värden har taggen 'vard', gästerna 'gast' + 'g<id>'. En anslutning som nekas (4009/4004/4008) stängs direkt.
const MAX_GASTER = 19, MAX_MEDD = 256 * 1024, DOD_MS = 65e3;
const ALLA = 0, BARA = 1, UTOM = 2;

export class Rum extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    this.sistVard = 0;   // senaste meddelandet från värden (i minnet; nollas när rummet sover, då räknas pingarna)
  }
  oppna(tagg) { return this.ctx.getWebSockets(tagg).filter((w) => w.readyState === 1); }
  skicka(ws, s) { try { ws.send(s); } catch { /* på väg ut */ } }
  stang(ws, kod, orsak) { try { ws.close(kod, orsak); } catch { /* redan stängd */ } }
  levande(ws) {
    const t = Math.max(this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() || 0, ws.deserializeAttachment()?.t || 0, this.sistVard);
    return Date.now() - t < DOD_MS;
  }
  // en värd som slutat svara: ut med den och dess gäster
  slangUt(v) {
    v.serializeAttachment({ ...(v.deserializeAttachment() || {}), ersatt: true });
    this.stang(v, 4002, 'värden svarade inte');
    for (const g of this.ctx.getWebSockets('gast')) {
      g.serializeAttachment({ ...(g.deserializeAttachment() || {}), ersatt: true });   // ingen 'leave' till nästa värd
      this.stang(g, 4001, 'värden gick');
    }
  }

  async fetch(req) {
    const roll = new URL(req.url).searchParams.get('roll');
    if (roll !== 'vard' && roll !== 'gast') return new Response('roll=vard eller roll=gast\n', { status: 400 });
    const [klient, server] = Object.values(new WebSocketPair());
    for (const v of this.oppna('vard')) if (!this.levande(v)) this.slangUt(v);
    const vard = this.oppna('vard');
    // (en nekad anslutning tas emot utan hibernation och stängs direkt – annars dröjer stängningen ~10 s hos klienten)
    const neka = (kod, orsak) => { server.accept(); this.stang(server, kod, orsak); };
    if (roll === 'vard') {
      if (vard.length) neka(4009, 'rummet har redan en värd');
      else {
        // (räknaren 'nr' nollas bara när rummet töms – efter en utslängd värd fortsätter id:na, så att ett sent
        // 'leave' från en gammal gäst aldrig kan träffa en ny gäst med samma id)
        this.sistVard = Date.now();
        this.ctx.acceptWebSocket(server, ['vard']);
        server.serializeAttachment({ t: Date.now() });
        this.skicka(server, '{"t":"ok"}');
      }
    } else if (!vard.length) neka(4004, 'ingen värd i rummet');
    else if (this.oppna('gast').length >= MAX_GASTER) neka(4008, 'rummet är fullt');
    else {
      const nr = ((await this.ctx.storage.get('nr')) || 0) + 1;
      await this.ctx.storage.put('nr', nr);
      const id = ((nr - 1) % 65535) + 1;
      this.ctx.acceptWebSocket(server, ['gast', 'g' + id]);
      server.serializeAttachment({ id, t: Date.now() });
      this.skicka(server, JSON.stringify({ t: 'ok', id }));
      for (const v of vard) this.skicka(v, JSON.stringify({ t: 'join', id }));
    }
    return new Response(null, { status: 101, webSocket: klient });
  }

  webSocketMessage(ws, msg) {
    if (typeof msg === 'string' || !msg.byteLength || msg.byteLength > MAX_MEDD) return;   // text används inte ('ping' besvaras automatiskt)
    const taggar = this.ctx.getTags(ws);
    if (taggar.includes('vard')) {
      this.sistVard = Date.now();
      this.franVard(new Uint8Array(msg));
    } else if (taggar.includes('gast')) {
      const id = ws.deserializeAttachment()?.id || 0, ut = new Uint8Array(2 + msg.byteLength);
      ut[0] = id >> 8; ut[1] = id & 255; ut.set(new Uint8Array(msg), 2);
      for (const v of this.oppna('vard')) this.skicka(v, ut);
    }
  }

  // värdens ram → en ram per gäst (gäster som ska ha samma poster delar ram)
  franVard(b) {
    const gaster = this.oppna('gast');
    if (!gaster.length) return;
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength), poster = [];
    let p = 0;
    while (p < b.length) {
      if (p + 2 > b.length) return;
      const op = b[p], n = b[p + 1];
      p += 2;
      if (op > UTOM || p + 2 * n + 4 > b.length) return;    // trasig ram: släpp hela
      const ids = new Set();
      for (let i = 0; i < n; i++) ids.add(dv.getUint16(p + 2 * i));
      p += 2 * n;
      const len = dv.getUint32(p);
      if (p + 4 + len > b.length) return;
      poster.push({ op, ids, fran: p, till: p + 4 + len });   // längden följer med till gästen
      p += 4 + len;
    }
    const ramar = new Map();
    for (const ws of gaster) {
      const id = ws.deserializeAttachment()?.id;
      const mina = [];
      poster.forEach((q, i) => { if (q.op === ALLA || (q.op === BARA ? q.ids.has(id) : !q.ids.has(id))) mina.push(i); });
      if (!mina.length) continue;
      const nyckel = mina.join(',');
      let ram = ramar.get(nyckel);
      if (!ram) {
        const delar = mina.map((i) => b.subarray(poster[i].fran, poster[i].till));
        ram = new Uint8Array(delar.reduce((s, d) => s + d.length, 0));
        let o = 0;
        for (const d of delar) { ram.set(d, o); o += d.length; }
        ramar.set(nyckel, ram);
      }
      this.skicka(ws, ram);
    }
  }

  async borta(ws) {
    const taggar = this.ctx.getTags(ws);
    if (taggar.includes('vard')) {
      if (ws.deserializeAttachment()?.ersatt) return;      // redan utslängd – en ny värd kan ha tagit rummet
      for (const g of this.ctx.getWebSockets('gast')) this.stang(g, 4001, 'värden gick');
      await this.ctx.storage.deleteAll();   // rummet försvinner
    } else if (taggar.includes('gast')) {
      const a = ws.deserializeAttachment() || {};
      if (a.ersatt) return;
      for (const v of this.oppna('vard')) this.skicka(v, JSON.stringify({ t: 'leave', id: a.id }));
    }
  }
  async webSocketClose(ws, kod) {
    this.stang(ws, kod === 1005 || kod === 1006 ? 1000 : kod, '');
    await this.borta(ws);
  }
  async webSocketError(ws) { await this.borta(ws); }
}
