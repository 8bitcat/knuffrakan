// Game Center i iPhone-appen (1.1, kopierad från Kurvkungen, förlaga: Frostline Angler): topplistor, prestationer och Game Center-rutan. Den nativa delen är den lokala
// pluginen app/plugins/knuffrakan-gamecenter (window.Capacitor.Plugins.GameCenter). Topplistorna och prestationerna
// skapas i App Store Connect med app/tools/asc-gamecenter.mjs ur app/gamecenter.json – samma id:n som i GC nedan.
//
//   gcLogin()               vid start, utan await: tyst inloggning. Apple visar själv sin banner; spelet väntar aldrig.
//   gcScore(board, value)   board = nyckel i GC.lb ('vinster') eller hela id:t ('knuffrakan.vinster')
//   gcAchieve(id, pct=100)  id = nyckel i GC.ach eller hela id:t; procent 0–100 (delvis klar går bra)
//   gcShow(kind)            'dashboard' | 'leaderboards' | 'achievements' | en topplista (nyckel eller id)
//   gcState()               { available, authenticated, name } just nu (synkront)
// Alla är no-ops på webben, när Game Center är avstängt, utloggat eller utan nät. De kastar aldrig, och varje anrop
// har en tidsgräns. Resultat och prestationer som kommer före inloggningen ligger i en liten kö och skickas efteråt
// (också om spelaren loggar in senare, i Inställningar).

export const GC = {
  // topplistor (vendorIdentifier i App Store Connect = id:t här)
  lb: {
    vinster: 'knuffrakan.vinster',       // vunna lopp totalt
    vrak: 'knuffrakan.vrak',             // krossade bilar totalt (vrak man orsakat)
    vinstvecka: 'knuffrakan.vinstvecka', // vunna lopp den här veckan (återkommande topplista, nollas måndag 00:00)
    dagens: 'knuffrakan.dagens',         // dagens utmaning: dagens bästa poäng (återkommande, nollas vid midnatt), s3
  },
  // prestationer: lägg till  nyckel: 'knuffrakan.<nyckel>'  här OCH i app/gamecenter.json (achievements)
  ach: {
    forsta_lopp: 'knuffrakan.forsta_lopp', forsta_vinst: 'knuffrakan.forsta_vinst', vinster10: 'knuffrakan.vinster10',
    vinster50: 'knuffrakan.vinster50', online1: 'knuffrakan.online1', vrak_lopp5: 'knuffrakan.vrak_lopp5',
    vrak100: 'knuffrakan.vrak100', streak7: 'knuffrakan.streak7', fordon10: 'knuffrakan.fordon10', garaget: 'knuffrakan.garaget',
  },
};
// topplistor där senaste värdet gäller i kön (veckans summa nollas vid veckoskiftet), övriga: högsta värdet
const SENASTE = new Set([GC.lb.vinstvecka, GC.lb.dagens]);

const TID = { login: 8000, skicka: 6000, visa: 4000 };
const KEY = 'knuff_gc';
const plug = () => {
  try {
    if (window.__gcTest) return window.__gcTest;   // låtsaspluginen i proven
    const C = window.Capacitor;
    return C?.isNativePlatform?.() ? C.Plugins?.GameCenter || null : null;
  } catch { return null; }
};
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { return {}; } };
const write = (v) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* ok */ } };
// ett löfte med tidsgräns som aldrig avvisas
const med = (fn, ms, reserv) => new Promise((res) => {
  let klar = false;
  const t = setTimeout(() => { if (!klar) { klar = true; res(reserv); } }, ms);
  try {
    Promise.resolve(fn()).then((v) => { if (!klar) { klar = true; clearTimeout(t); res(v); } },
      () => { if (!klar) { klar = true; clearTimeout(t); res(reserv); } });
  } catch { klar = true; clearTimeout(t); res(reserv); }
});
const lbId = (b) => (typeof b === 'string' ? GC.lb[b] || b : '');
const achId = (a) => (typeof a === 'string' ? GC.ach[a] || a : '');

let inne = false, namn = '', loginLofte = null, lyssnar = false;
const ko = { lb: new Map(), ach: new Map() };   // id → värde/procent som väntar på inloggning

function lage(s) {
  inne = !!s?.authenticated;
  namn = inne ? String(s.displayName || '') : '';
  if (inne) toma().catch(() => {});
}

export function gcState() { return { available: !!plug(), authenticated: inne, name: namn }; }

export function gcLogin() {
  const P = plug();
  if (!P?.login) return Promise.resolve({ available: false, authenticated: false });
  if (!lyssnar && P.addListener) {
    lyssnar = true;
    try { Promise.resolve(P.addListener('authChanged', (s) => lage(s))).catch(() => {}); } catch { /* ok */ }
  }
  if (!loginLofte) {
    loginLofte = med(() => P.login(), TID.login, null).then((s) => {
      if (!s) { loginLofte = null; return { available: true, authenticated: false, error: 'timeout' }; }  // försök igen nästa gång
      lage(s);
      return s;
    });
  }
  return loginLofte;
}

// kön: skicka allt som väntar när spelaren är inloggad
let tommer = false;
async function toma() {
  const P = plug();
  if (tommer || !P || !inne) return;
  tommer = true;
  try {
    for (const [id, v] of [...ko.lb]) {
      ko.lb.delete(id);
      const r = await med(() => P.submitScore({ leaderboardId: id, value: v }), TID.skicka, null);
      if (!r?.ok) { lagg(ko.lb, id, v, SENASTE.has(id)); break; }   // nät borta: försök vid nästa tillfälle
    }
    for (const [id, p] of [...ko.ach]) {
      ko.ach.delete(id);
      if (!(await skickaAch(P, id, p))) { lagg(ko.ach, id, p, false); break; }
    }
  } finally { tommer = false; }
}
function lagg(m, id, v, senaste) {
  if (m.size >= 40 && !m.has(id)) return;   // liten kö, aldrig obegränsad
  m.set(id, senaste || !m.has(id) ? v : Math.max(m.get(id), v));
}

export async function gcScore(board, value) {
  try {
    const P = plug(), id = lbId(board), v = Math.round(Number(value));
    if (!P?.submitScore || !id || !Number.isFinite(v) || v < 0) return false;
    if (!inne) { lagg(ko.lb, id, v, SENASTE.has(id)); return false; }
    const r = await med(() => P.submitScore({ leaderboardId: id, value: v }), TID.skicka, null);
    if (r?.ok) return true;
    lagg(ko.lb, id, v, SENASTE.has(id));
    return false;
  } catch { return false; }
}

// prestationer som redan är skickade (per Game Center-spelare), så att 100 % inte skickas om och om igen
async function skickaAch(P, id, p) {
  const s = read(), nyckel = (namn || '?').toLowerCase();
  const sant = s.ach?.[nyckel]?.[id] || 0;
  if (p <= sant) return true;
  const r = await med(() => P.reportAchievement({ achievementId: id, percent: p }), TID.skicka, null);
  if (!r?.ok) return false;
  const n = read();
  n.ach ||= {}; n.ach[nyckel] ||= {}; n.ach[nyckel][id] = Math.max(p, n.ach[nyckel][id] || 0);
  write(n);
  return true;
}

export async function gcAchieve(ach, percent = 100) {
  try {
    const P = plug(), id = achId(ach), p = Math.max(0, Math.min(100, Number(percent)));
    if (!P?.reportAchievement || !id || !Number.isFinite(p)) return false;
    if (!inne) { lagg(ko.ach, id, p, false); return false; }
    if (await skickaAch(P, id, p)) return true;
    lagg(ko.ach, id, p, false);
    return false;
  } catch { return false; }
}

export async function gcShow(kind = 'dashboard') {
  try {
    const P = plug();
    if (!P?.show) return false;
    if (!inne) await med(() => gcLogin(), 2500, null);   // visar Apples inloggningsruta om spelaren inte är inloggad
    const arg = ['dashboard', 'leaderboards', 'achievements'].includes(kind) ? { kind } : { kind: 'leaderboards', leaderboardId: lbId(kind) };
    const r = await med(() => P.show(arg), TID.visa, null);
    return !!r?.shown;
  } catch { return false; }
}
