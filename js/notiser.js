// Notiserna (Carl 2026-12-10: «viktigt med notiser och multiplayer»). Som Kurvkungen:
// - Lokala notiser schemaläggs i telefonen när appen går i bakgrunden (inget konto behövs): streaken tar slut,
//   dagens bonus väntar, nytt fordon man har råd med, och «kom tillbaka» efter 3, 7 och 14 dagar.
// - Kompisnotiserna (vän spelar nu, inbjudan till rum, vän lade till dig, present, vänstreak) skickas som push från
//   servern knuffrakan.8bitcat.io – här registreras bara pushkoden och tas emot vad ett tryck på notisen ska öppna.
// Regler: högst 2 lokala per dag, inga 21–08, lov frågas efter första racet (inte vid start), varje slag kan
// stängas av i inställningarna, efter 14 dagar utan att appen öppnats kommer inget mer.
import { P, spara, streakNu, bonusIdag, vanligTimme, harFordon, prisFor, PRIS, DAILY, fmtKr } from './prog.js?v=35';
import { VTYPES } from './vtypes.js?v=35';
import { pushToken } from './vanner.js?v=35';

const plugins = () => { try { return window.Capacitor?.isNativePlatform?.() ? window.Capacitor.Plugins || {} : {}; } catch { return {}; } };
const LN = () => plugins().LocalNotifications || null;
const PN = () => plugins().PushNotifications || null;
export const notisApp = () => !!LN();
const H = 3600000, DAY = 24 * H;
const IDS = { streak: 201, bonus: 202, fordon: 203, tillbaka3: 204, tillbaka7: 205, tillbaka14: 206 };
let onOpen = () => {};

// flytta in i 08–21
function tillaten(t) {
  const d = new Date(t);
  if (d.getHours() >= 21) { d.setDate(d.getDate() + 1); d.setHours(8, 30, 0, 0); } else if (d.getHours() < 8) d.setHours(8, 30, 0, 0);
  return d.getTime();
}
const kl = (dagarFram, tim, min = 0) => { const d = new Date(); d.setDate(d.getDate() + dagarFram); d.setHours(tim, min, 0, 0); return d.getTime(); };

// alla notiser som borde ligga i kö just nu: [{ id, prio, t, title, body, data }]
export function plan(nu = Date.now()) {
  const s = P(), N = s.notis, ut = [], st = streakNu();
  if (N.streak && st.n >= 2) ut.push({ id: IDS.streak, prio: 1, t: kl(st.idag ? 1 : 0, 19), body: `Din streak på ${st.n} dagar tar slut vid midnatt. Ett race räcker.`, data: { open: 'spela' } });
  if (N.bonus) {
    const steg = (bonusIdag()?.steg ?? ((s.bonus.steg % 7) + 1)), kr = DAILY[steg - 1] * (s.kop.dubbla ? 2 : 1);
    ut.push({ id: IDS.bonus, prio: 2, t: kl(1, vanligTimme()), body: `Dagens bonus väntar: ${fmtKr(kr)} KR (dag ${steg} av 7).`, data: { open: 'bonus' } });
  }
  if (N.bonus) {
    const k = Object.keys(PRIS).filter((f) => !harFordon(f) && prisFor(f) <= s.kr).sort((a, b) => PRIS[b] - PRIS[a])[0];
    if (k) ut.push({ id: IDS.fordon, prio: 3, t: nu + 20 * H, body: `Du har råd med ${VTYPES[k]?.namn || k} nu. ${fmtKr(s.kr)} KR i garaget.`, data: { open: 'garage', fordon: k } });
  }
  if (N.tillbaka) {
    ut.push({ id: IDS.tillbaka3, prio: 4, t: kl(3, 17), body: 'Bosse och Gittan har tagit över snöberget. Dags att knuffa tillbaka?', data: { open: 'spela' } });
    ut.push({ id: IDS.tillbaka7, prio: 4, t: kl(7, 17), body: 'Klungan saknar dig. Dagens bonus väntar i garaget.', data: { open: 'bonus' } });
    ut.push({ id: IDS.tillbaka14, prio: 5, t: kl(14, 17), body: 'Bilen står kvar i garaget. Ett race?', data: { open: 'meny' } });
  }
  for (const n of ut) { n.t = tillaten(n.t); n.title = 'Knuffrakan'; }
  const perDag = new Map(), behall = [];
  for (const n of ut.sort((a, b) => a.prio - b.prio)) { const d = new Date(n.t).toDateString(), c = perDag.get(d) || 0; if (c < 2) { perDag.set(d, c + 1); behall.push(n); } }
  return behall.filter((n) => n.t > nu && n.t < nu + 15 * DAY).sort((a, b) => a.t - b.t);
}

async function tillstand() { const ln = LN(); if (!ln) return false; try { return (await ln.checkPermissions())?.display === 'granted'; } catch { return false; } }
export async function schemalagg() {
  const ln = LN(); if (!ln || !(await tillstand())) return;
  try {
    await ln.cancel({ notifications: Object.values(IDS).map((id) => ({ id })) }).catch(() => {});
    const lista = plan();
    if (lista.length) await ln.schedule({ notifications: lista.map((n) => ({ id: n.id, title: n.title, body: n.body, extra: n.data, schedule: { at: new Date(n.t), allowWhileIdle: true } })) });
  } catch (e) { console.warn('notiser:', e?.message || e); }
}
async function rensaLokala() { const ln = LN(); if (!ln) return; try { await ln.cancel({ notifications: Object.values(IDS).map((id) => ({ id })) }); } catch { /* ok */ } }

// efter första racet (eller när man lägger till en vän): iOS-rutan en gång, sedan push-registrering
export async function fragaEnGang() {
  const ln = LN(); if (!ln) return;
  const s = P();
  if (s.notisFragad) return;
  s.notisFragad = true; spara();
  try { if ((await ln.checkPermissions())?.display === 'prompt') await ln.requestPermissions(); } catch { /* ok */ }
  registreraPush();
}
async function registreraPush() {
  const pn = PN(); if (!pn) return;
  try {
    const p = await pn.checkPermissions();
    if (p?.receive === 'prompt') await pn.requestPermissions();
    if ((await pn.checkPermissions())?.receive === 'granted') await pn.register();
  } catch { /* ok */ }
}

// vid start: lyssna på tryck (lokala + push), pushkoden till servern, schemalägg när appen göms
export function startaNotiser(oppna) {
  onOpen = oppna;
  const ln = LN(), pn = PN(), s = P();
  if (ln) ln.addListener?.('localNotificationActionPerformed', (e) => onOpen(e?.notification?.extra || {}));
  if (pn) {
    pn.addListener?.('registration', (t) => { if (t?.value) { s.pushToken = t.value; spara(); if (s.notis.vanner !== false) pushToken(t.value, (navigator.language || 'sv').slice(0, 2)); } });
    pn.addListener?.('pushNotificationActionPerformed', (e) => onOpen(e?.notification?.data || {}));
    if (s.notisFragad) registreraPush();
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) schemalagg(); else rensaLokala(); });
  rensaLokala();
}
// vännernas push av/på: tom kod till servern = inga push
export function vanPush(pa) { const s = P(); s.notis.vanner = !!pa; spara(); if (pa && s.pushToken) pushToken(s.pushToken); else if (!pa) pushToken(''); }
