// Framsteg och ekonomi (iPhone-appen och webben – samma regler): pengar (KR) per race, fordon som låses upp,
// dagens bonus med streak, och det köpen ger. Allt sparas lokalt i localStorage 'knuff_prog'.
//
// Ekonomin (2026-12-10, Carl: «gratis med köp som kurvkungen»):
// - Fyra fordon från start: stockcar, skolbuss, bigfoot, gokart. Övriga 15 köps för KR (3 000–15 000, totalt 116 500).
// - Alla banor är öppna (multiplayer: alla ska kunna köra samma bana).
// - Ett race ger 150 KR + 40 per plats framför sista (20 bilar: etta 910) + 100 per vrak man orsakat,
//   online ×1,5 (lockar till att köra ihop), DUBBLA PENGAR ×2. Ett snittrace ≈ 600 KR → hela garaget ≈ 200 race.
// - Dagens bonus 1–7 (500 … 3 000 KR), streak = dagar i rad med minst ett race. Missar man en dag börjar den om
//   (en «frysning» per vecka räddar streaken – den ges gratis varje måndag).
// - Bottarna kör alla fordon, så man ser vad som finns att låsa upp.
import { KINDS } from './vtypes.js?v=48';
import { t, fmtTal } from './i18n.js?v=48';

export const FREE = ['stock', 'bus', 'bigfoot', 'gokart'];
export const PRIS = {
  formel: 3000, polis: 3500, glass: 4000, ambulans: 4500, brandbil: 5000, traktor: 5500, rullstol: 6000,
  elrullstol: 7000, spokbil: 8000, plan: 9000, valt: 9000, heli: 11000, stridsvagn: 12000, ufo: 14000, v2: 15000,
};
export const DAILY = [500, 750, 1000, 1250, 1500, 2000, 3000];
// köpen (produkt-id io.eightbitcat.knuffrakan.<nyckel>) → vad de ger
export const PRODUKTER = {
  start: { namn: 'STARTPAKETET', besk: 'Formelbil, polisbil och brandbil direkt + 5 000 KR', usd: '$2.99', once: true, fordon: ['formel', 'polis', 'brandbil'], kr: 5000 },
  dubbla: { namn: 'DUBBLA PENGAR', besk: 'Alla KR från race × 2, för alltid', usd: '$4.99', once: true },
  allafordon: { namn: 'HELA GARAGET', besk: 'Alla 19 fordon direkt', usd: '$9.99', once: true, fordon: KINDS },
  kr5000: { namn: 'PENGAPÅSE', besk: '5 000 KR', usd: '$0.99', kr: 5000 },
  kr30000: { namn: 'PENGASÄCK', besk: '30 000 KR – mest köpt', usd: '$4.99', kr: 30000 },
  kr70000: { namn: 'PENGAVALV', besk: '70 000 KR', usd: '$9.99', kr: 70000 },
  // 1.1 (rapporten 19 dec): ett billigt första köp (G2), det dyra köpet (G3) och säsongspasset (regel 14)
  nyborjare: { namn: 'NYBÖRJARPAKET', besk: 'Formelbilen + 3 000 KR – bara dina 3 första dagar', usd: '$0.99', once: true, fordon: ['formel'], kr: 3000, dagar: 3 },
  mastare: { namn: 'MÄSTARPAKETET', besk: 'Hela garaget, Dubbla pengar, 50 000 KR och guldlacken', usd: '$19.99', once: true, fordon: KINDS, kr: 50000, ger: ['dubbla'], lack: ['guld'] },
  cuppass: { namn: 'CUPPASSET', besk: 'Den guldfärgade raden i Nyårscupen: lacker, sponsorer och 25 000 KR', usd: '$2.99', once: true },
};
// lacker som bara finns genom köp och pass (garaget visar dem bara när de är ägda)
export const LACKER = {
  guld: { namn: 'GULDLACK', farger: ['#e8b923', '#3a2a08', '#fff3c4'] },
  nyar: { namn: 'NYÅRSLACK', farger: ['#1a1d4d', '#ffd21f', '#ff4fa3'] },
  raket: { namn: 'RAKETLACK', farger: ['#ff3f9a', '#ffffff', '#2bd6e8'] },
  midnatt: { namn: 'MIDNATTSLACK', farger: ['#0b0c14', '#c4ff3a', '#ffffff'] },
  // s7: en hel samling klistermärken (js/dekaler.js)
  graffiti: { namn: 'GRAFFITILACK', farger: ['#2a2a32', '#ff3bd6', '#c4ff3a'] },
  tiger: { namn: 'TIGERLACK', farger: ['#ff8a1a', '#101114', '#ffffff'] },
  galax: { namn: 'GALAXLACK', farger: ['#1a0f3a', '#7a4aff', '#2bd6e8'] },
  konfetti: { namn: 'KONFETTILACK', farger: ['#ffffff', '#ff4fa3', '#ffd21f'] },
};
export const agdaLacker = () => (P().lacker || []).filter((k) => LACKER[k]);
export function geLack(k) { const s = P(); s.lacker ||= []; if (!LACKER[k] || s.lacker.includes(k)) return false; s.lacker.push(k); spara(); return true; }
// Nybörjarpaketet syns bara de 3 första dagarna (räknat från första starten)
export const nyborjareKvar = () => { const s = P(), p = PRODUKTER.nyborjare; return !s.kop.nyborjare && Date.now() - (s.forstaStart || Date.now()) < p.dagar * 864e5; };

const NYCKEL = 'knuff_prog';
const DAG = 864e5;
const dagNu = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const dagIgar = (dag) => { const d = new Date(dag + 'T12:00:00'); d.setDate(d.getDate() - 1); return dagNu(d.getTime()); };
const veckaNr = (t = Date.now()) => { const d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7)); const v1 = new Date(d.getFullYear(), 0, 4); return `${d.getFullYear()}-${1 + Math.round(((d - v1) / DAG - 3 + ((v1.getDay() + 6) % 7)) / 7)}`; };

let S = null;
function ny() {
  return {
    kr: 1000, agda: FREE.slice(), kop: {}, tx: [],
    streak: { n: 0, dag: null, frys: 1, frysVecka: veckaNr() },
    bonus: { dag: null, steg: 0 },
    stat: { race: 0, vinster: 0, online: 0, vrak: 0 },
    timmar: [],                       // vilka timmar man brukar spela (för notisernas tid)
    senast: Date.now(),
    notis: { streak: true, bonus: true, tillbaka: true, vanner: true },
    notisFragad: false,
  };
}
export function P() {
  if (S) return S;
  try { S = JSON.parse(localStorage.getItem(NYCKEL) || 'null'); } catch { S = null; }
  const n = ny();
  S = S && typeof S === 'object' ? { ...n, ...S, streak: { ...n.streak, ...S.streak }, bonus: { ...n.bonus, ...S.bonus }, stat: { ...n.stat, ...S.stat }, notis: { ...n.notis, ...S.notis } } : n;
  for (const k of FREE) if (!S.agda.includes(k)) S.agda.push(k);
  if (!S.forstaStart) S.forstaStart = S.stat.race > 0 ? Date.now() - 30 * 864e5 : Date.now();   // befintliga spelare räknas inte som nya
  // gammal webbspelare: räkna in tidigare race (knuff_stats) som en välkomstgåva, en gång
  if (!S.valkommen) {
    S.valkommen = true;
    try { const st = JSON.parse(localStorage.getItem('knuff_stats') || 'null'); if (st?.races) { S.kr += Math.min(20000, st.races * 300); S.stat.race = st.races; S.stat.vinster = st.wins || 0; } } catch { /* ok */ }
  }
  spara();
  return S;
}
export function spara() { try { localStorage.setItem(NYCKEL, JSON.stringify(S)); } catch { /* privat läge */ } }

// Låsta fordon gäller bara i iPhone-appen (och med ?app=1 för test). På webben är allt öppet som förut, så att den
// som redan kör där (Carl och barnen) inte plötsligt får låsta bilar – KR samlas ändå och följer inte med till appen.
export const APPLAGE = (() => { try { return !!window.Capacitor?.isNativePlatform?.() || new URLSearchParams(location.search).has('app'); } catch { return false; } })();
export const harFordon = (k) => !APPLAGE || P().agda.includes(k);
export const prisFor = (k) => (FREE.includes(k) ? 0 : PRIS[k] || 0);
export const dubbla = () => !!P().kop.dubbla;
// köp ett fordon för KR → 'ok' | 'har' | 'fattig'
export function kopFordon(k) {
  const s = P();
  if (s.agda.includes(k)) return 'har';
  const p = prisFor(k);
  if (s.kr < p) return 'fattig';
  s.kr -= p; s.agda.push(k); spara();
  return 'ok';
}
export function geKr(n) { P().kr += Math.round(n); spara(); }

// streak: dagar i rad med minst ett race (frysningen räddar en missad dag)
function rakna(s, idag) {
  const st = s.streak;
  if (st.frysVecka !== veckaNr()) { st.frysVecka = veckaNr(); st.frys = 1; }
  if (st.dag === idag) return;
  if (st.dag === dagIgar(idag)) st.n++;
  else if (st.dag && st.frys > 0 && st.dag === dagIgar(dagIgar(idag))) { st.frys--; st.n++; }
  else st.n = 1;
  st.dag = idag;
}
export function streakNu() {
  const s = P(), idag = dagNu();
  const lever = s.streak.dag === idag || s.streak.dag === dagIgar(idag) || (s.streak.frys > 0 && s.streak.dag === dagIgar(dagIgar(idag)));
  return { n: lever ? s.streak.n : 0, idag: s.streak.dag === idag, frys: s.streak.frys };
}

// ett race är slut: {plats, antal, vrak, online} → {kr, rader: [[text, kr]]}
export function raceKlart({ plats, antal = 20, vrak = 0, online = false }) {
  const s = P(), rader = [];
  rader.push([t('Racet'), 150]);
  const pl = Math.max(0, (antal - plats)) * 40;
  if (pl) rader.push([t('Plats {n}', { n: plats }), pl]);
  if (vrak) rader.push([t('{n} vrak', { n: vrak }), vrak * 100]);
  let sum = rader.reduce((a, r) => a + r[1], 0);
  if (online) { const x = Math.round(sum * 0.5); rader.push([t('Online ×1,5'), x]); sum += x; }
  if (s.kop.dubbla) { rader.push([t('Dubbla pengar'), sum]); sum *= 2; }
  s.kr += sum;
  s.stat.race++; if (plats === 1) s.stat.vinster++; if (online) s.stat.online++; s.stat.vrak += vrak;
  // veckans vinster (Game Centers veckotopplista, js/gamecenter.js): nollas vid ny vecka
  if (s.stat.vv?.v !== veckaNr()) s.stat.vv = { v: veckaNr(), n: 0 };
  if (plats === 1) s.stat.vv.n++;
  rakna(s, dagNu());
  spara();
  return { kr: sum, rader, forstaVinst: plats === 1 && s.stat.vinster === 1 };
}

// dagens bonus: kan hämtas en gång per dag (steg 1–7, börjar om efter 7 eller efter en missad dag)
export function bonusIdag() {
  const s = P(), idag = dagNu();
  if (s.bonus.dag === idag) return null;
  const steg = s.bonus.dag === dagIgar(idag) ? (s.bonus.steg % 7) + 1 : 1;
  return { steg, kr: DAILY[steg - 1] * (s.kop.dubbla ? 2 : 1) };
}
export function taBonus() {
  const b = bonusIdag();
  if (!b) return null;
  const s = P();
  s.bonus = { dag: dagNu(), steg: b.steg };
  s.kr += b.kr; spara();
  return b;
}

// vid start: notera timmen (notiserna skickas när man brukar spela) och när appen senast öppnades
export function oppnad() {
  const s = P();
  s.timmar.push(new Date().getHours()); if (s.timmar.length > 30) s.timmar.splice(0, s.timmar.length - 30);
  if (!s.besok || Date.now() - (s.senast || 0) > 30 * 60e3) s.besok = (s.besok || 0) + 1;   // besök = start efter mer än 30 min borta
  s.senast = Date.now(); spara();
}
export function vanligTimme() {
  const t = P().timmar.filter((h) => h >= 8 && h < 21).sort((a, b) => a - b);
  return t.length ? t[t.length >> 1] : 17;
}

// ett köp från App Store (eller ?testkop=1) → ge innehållet. Engångsköp markeras i s.kop.
export function grantProduct(k) {
  const p = PRODUKTER[k], s = P();
  if (!p) return false;
  if (p.once && s.kop[k]) return false;
  if (p.once) s.kop[k] = Date.now();
  const nya = (p.fordon || []).filter((f) => !s.agda.includes(f));
  for (const f of nya) s.agda.push(f);
  if (nya.length) setTimeout(() => window.dispatchEvent(new CustomEvent('nyttfordon', { detail: nya })), 0);   // a5: garaget firar
  for (const g of p.ger || []) if (!s.kop[g]) s.kop[g] = Date.now();   // Mästarpaketet: Dubbla pengar ingår
  for (const l of p.lack || []) { s.lacker ||= []; if (!s.lacker.includes(l)) s.lacker.push(l); }
  if (p.kr) s.kr += p.kr;
  spara();
  return true;
}
export const fmtKr = (n) => fmtTal(n);   // 5 000 på svenska, 5,000 på engelska (js/i18n.js)

// Startpaketet som erbjudande (rapporten 19 dec, p2, grundregel G2): visas en gång, efter första topp 3-placeringen
// från och med tredje besöket, och lyser sedan på BUTIK i 72 timmar. Priset är detsamma; paketet finns kvar i butiken.
export function erbjudandeEfterLopp(plats) {
  const s = P();
  if (s.kop.start || s.kop.mastare || s.erbjStart || plats > 3 || (s.besok || 0) < 3) return false;
  s.erbjStart = Date.now(); spara();
  return true;
}
export const erbjudandeAktivt = () => { const s = P(); return !!s.erbjStart && !s.kop.start && Date.now() - s.erbjStart < 72 * 36e5; };
