// 🎆 HÄNDELSEN I SPELET (1.1, bonus 11 + E5): NYÅRSCUPEN 27 dec 2026 – 10 jan 2027, samma datum som In-App Event i
// App Store (app/tools/asc-event.mjs, app/event.json). Under händelsen:
//   - dagens gåva: 1 000 KR en gång per dag (knappen 🎆 CUPEN i menyn lyser tills den är hämtad)
//   - dagens uppdrag (byts varje dag): kör 3 lopp · sluta topp 5 · krossa 3 bilar i ett lopp · kör online · topp 3
//     → 2 000 KR en gång per dag
//   - samlingen: uppdrag klara 5 olika dagar → 10 000 KR + sponsorn NYÅRSCUPEN i garaget (finns kvar efter händelsen)
// Datumen är spelarens lokala tid (från och med start, till och med slut). Datum och belopp kan ändras utan bygge:
// handelse.json bredvid spelet på GitHub Pages läses vid start (grundregel G4), annars gäller listan nedan.
// Länken knuffrakan://cupen öppnar rutan (App Store-händelsens djuplänk). ?handelsedag=2026-12-28 = testdag.
import { P, spara, geKr, fmtKr, geLack, LACKER } from './prog.js?v=45';
import { t, IS_APP } from './i18n.js?v=45';

const HANDELSER = [
  { id: 'nyarscupen', namn: 'NYÅRSCUPEN', kort: 'CUPEN', ikon: '🎆', start: '2026-12-27', slut: '2027-01-10', gava: 1000, kr: 2000, mal: 5, pris: 10000, sponsor: 'NYÅRSCUPEN' },
];
const UPPDRAG = [
  { id: 'lopp3', text: 'Kör 3 lopp i dag', n: 3 },
  { id: 'topp5', text: 'Sluta topp 5 i ett lopp' },
  { id: 'vrak3', text: 'Krossa 3 bilar i ett och samma lopp' },
  { id: 'online', text: 'Kör ett lopp online' },
  { id: 'topp3', text: 'Sluta topp 3 i ett lopp' },
];
// 🎟️ CUPPASSET (rapporten 19 dec, p6 / grundregel 14): varje lopp under cupen ger stjärnor (1 + topp 5 + topp 3 +
// 3 vrak). Var 4:e stjärna är en nivå (10 nivåer). Gratisraden ger KR, guldraden (köpet cuppass, $2.99) ger lacker,
// en sponsor och 25 000 KR. Belöningarna ges direkt när nivån nås – köper man passet senare kommer allt man redan nått.
// Det man fått finns kvar efter cupen.
const PASS = { per: 4, gratis: { 2: 500, 4: 1000, 6: 1500, 8: 2000, 10: 3000 },
  guld: { 1: 2000, 2: 2000, 3: 'lack:nyar', 4: 3000, 5: 'sponsor:GULDPASS', 6: 'lack:midnatt', 7: 4000, 8: 4000, 9: 'lack:raket', 10: 10000 } };
const NIVAER = 10;
const harPass = () => !!P().kop.cuppass;
const nivaAv = (stj) => Math.min(NIVAER, Math.floor((stj || 0) / PASS.per));
function geBeloning(b) {
  if (typeof b === 'number') { geKr(b); return; }
  const [typ, v] = b.split(':');
  if (typ === 'lack') geLack(v);
  if (typ === 'sponsor') { const sp = P().sponsorer || (P().sponsorer = []); if (!sp.includes(v)) sp.push(v); }
}
// ge allt som nåtts och inte getts än (efter lopp och efter köpet)
export function passUtdelning() {
  const h = handelse(); if (!h) return [];
  const s = st(), niva = nivaAv(s.stj), fick = [];
  s.passG ||= 0; s.passP ||= 0;
  for (let n = s.passG + 1; n <= niva; n++) if (PASS.gratis[n]) { geBeloning(PASS.gratis[n]); fick.push(PASS.gratis[n]); }
  s.passG = Math.max(s.passG, niva);
  if (harPass()) { for (let n = s.passP + 1; n <= niva; n++) if (PASS.guld[n]) { geBeloning(PASS.guld[n]); fick.push(PASS.guld[n]); } s.passP = Math.max(s.passP, niva); }
  spara();
  return fick;
}
const belText = (b) => typeof b === 'number' ? `${fmtKr(b)} KR` : b.startsWith('lack:') ? t(LACKER[b.slice(5)]?.namn || '') : b.startsWith('sponsor:') ? t('Sponsorn {sp}', { sp: b.slice(8) }) : '';
const belIkon = (b) => typeof b === 'number' ? '💰' : b.startsWith('lack:') ? '🎨' : '🏷️';

const URL_JSON = 'https://8bitcat.github.io/knuffrakan/handelse.json';
const $ = (id) => document.getElementById(id);
const st8 = (h) => { try { window.stats8?.h(h); } catch { /* ok */ } };
const dag = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const testDag = () => { try { return new URLSearchParams(location.search).get('handelsedag'); } catch { return null; } };
export const idag = () => testDag() || dag();

let LISTA = HANDELSER;
export const handelse = () => LISTA.find((h) => idag() <= h.slut) || null;
export const aktiv = () => { const h = handelse(); return !!h && idag() >= h.start; };
// cupen syns i menyn (och Cuppasset i butiken) från en vecka före start till sista dagen
export const cupSynlig = () => { const h = handelse(); return !!h && (aktiv() || Date.parse(h.start) - Date.parse(idag()) <= 7 * 864e5); };
const dagNr = (h) => Math.floor((Date.parse(idag()) - Date.parse(h.start)) / 864e5) + 1;
const dagarKvar = (h) => Math.floor((Date.parse(h.slut) - Date.parse(idag())) / 864e5);
const dagensUppdrag = (h) => UPPDRAG[(dagNr(h) - 1 + UPPDRAG.length * 10) % UPPDRAG.length];
function st() {
  const s = P(), h = handelse();
  if (!h) return null;
  if (!s.handelse || s.handelse.id !== h.id) { s.handelse = { id: h.id, gava: '', uppdrag: '', lopp: { dag: '', n: 0 }, dagar: 0, pris: false }; spara(); }
  return s.handelse;
}
// sponsorer som spelaren har vunnit (garaget, js/main.js) – finns kvar efter händelsen
export const extraSponsorer = () => (P().sponsorer || []).slice();

export function taGava() {
  if (!aktiv()) return 0;
  const s = st(), h = handelse();
  if (s.gava === idag()) return 0;
  s.gava = idag(); spara(); geKr(h.gava); st8('handelse_gava');
  return h.gava;
}

// efter varje lopp (js/appui.js efterRace): räkna mot dagens uppdrag
export function handelseEfterRace({ plats, vrak = 0, online = false, toast } = {}) {
  if (!aktiv()) return null;
  const s = st(), h = handelse(), u = dagensUppdrag(h);
  const fore = nivaAv(s.stj);
  s.stj = (s.stj || 0) + 1 + (plats <= 5 ? 1 : 0) + (plats <= 3 ? 1 : 0) + (vrak >= 3 ? 1 : 0);
  const fick = passUtdelning();
  if (nivaAv(s.stj) > fore) toast?.(t('🎟️ Cuppasset nivå {n}!', { n: nivaAv(s.stj) }) + (fick.length ? ' ' + fick.map(belText).join(' + ') : ''));
  spara();
  if (s.uppdrag === idag()) { ritaKnapp(); return null; }
  if (s.lopp.dag !== idag()) s.lopp = { dag: idag(), n: 0 };
  s.lopp.n++;
  const klart = u.id === 'lopp3' ? s.lopp.n >= u.n : u.id === 'topp5' ? plats <= 5 : u.id === 'topp3' ? plats <= 3
    : u.id === 'vrak3' ? vrak >= 3 : u.id === 'online' ? online : false;
  if (!klart) { spara(); ritaKnapp(); return null; }
  s.uppdrag = idag(); s.dagar = (s.dagar || 0) + 1;
  P().kr += h.kr;
  let prisNu = false;
  if (s.dagar >= h.mal && !s.pris) {
    s.pris = true; prisNu = true; P().kr += h.pris;
    const sp = P().sponsorer || (P().sponsorer = []); if (!sp.includes(h.sponsor)) sp.push(h.sponsor);
    st8('handelse_pris');
  }
  spara(); st8('handelse_uppdrag');
  toast?.(t('{ikon} Dagens uppdrag klart! +{kr} KR', { ikon: h.ikon, kr: fmtKr(h.kr) }));
  if (prisNu) setTimeout(() => toast?.(t('🏆 {namn} klar! +{kr} KR och sponsorn {sp} i garaget', { namn: t(h.namn), kr: fmtKr(h.pris), sp: h.sponsor })), 2600);
  ritaKnapp();
  return { kr: h.kr, pris: prisNu };
}

// ---------- rutan ----------
let PANEL = null;
function passHtml(s) {
  const niva = nivaAv(s.stj), stj = s.stj || 0, har = harPass();
  const cell = (rad, n) => { const b = PASS[rad][n]; if (!b) return '<i class="hpc tom"></i>'; const nadd = n <= niva, fatt = nadd && (rad === 'gratis' || har);
    return `<i class="hpc${fatt ? ' fatt' : nadd ? ' last' : ''}${rad === 'guld' ? ' guld' : ''}" title="${belText(b)}"><span>${belIkon(b)}</span><small>${typeof b === 'number' ? fmtKr(b) : ''}</small>${fatt ? '<em>✓</em>' : rad === 'guld' && !har ? '<em>🔒</em>' : ''}</i>`; };
  const nr = Array.from({ length: NIVAER }, (_, i) => i + 1);
  if (!har) { try { window.stats8?.h('erbjudande_visat', { plats: 'cuppass' }); } catch { /* ok */ } }
  return `<div class="hpass"><div class="hph"><b>🎟️ ${t('CUPPASSET')}</b><small>${t('Nivå {n} av {m}', { n: niva, m: NIVAER })} · ${t('{a} av {b} stjärnor till nästa nivå', { a: niva >= NIVAER ? PASS.per : stj % PASS.per, b: PASS.per })}</small></div>
    <p class="hpsub">${t('Varje lopp under cupen ger ⭐: 1 för loppet, +1 topp 5, +1 topp 3, +1 för 3 vrak.')}</p>
    <div class="hpgrid"><span class="hprad">${t('Gratis')}</span>${nr.map((n) => cell('gratis', n)).join('')}
      <span class="hprad guld">${t('Guld')}</span>${nr.map((n) => cell('guld', n)).join('')}
      <span></span>${nr.map((n) => `<b class="hpnr${n <= niva ? ' nadd' : ''}">${n}</b>`).join('')}</div>
    ${har ? `<p class="hpok">✅ ${t('Guldraden är din. Allt du når ges direkt och finns kvar efter cupen.')}</p>`
      : `<button class="big kr hpbtn" id="hpass">${t('LÅS UPP GULDRADEN')}<small>${t('Lacker, sponsorn GULDPASS och 25 000 KR – allt du redan nått kommer direkt')}</small></button>`}</div>`;
}
export function visaHandelse() {
  const h = handelse(); if (!h || !PANEL) return;
  const el = PANEL.panel('hpop', `${h.ikon} ${h.namn}`);
  passUtdelning();
  const body = el.querySelector('.abody');
  const rita = () => {
    if (!aktiv()) {
      const om = Math.max(1, Math.round((Date.parse(h.start) - Date.parse(idag())) / 864e5));
      body.innerHTML = `<p class="hbig">${h.ikon}</p><p class="lsub">${t('{namn} börjar om {n} dagar. Varje dag: en gåva och ett uppdrag. Klarar du uppdraget {m} dagar vinner du {kr} KR och sponsorn {sp}!', { namn: t(h.namn), n: om, m: h.mal, kr: fmtKr(h.pris), sp: h.sponsor })}</p>` + passHtml(st());
      return;
    }
    const s = st(), u = dagensUppdrag(h), gavaTagen = s.gava === idag(), uppKlart = s.uppdrag === idag();
    const prog = u.id === 'lopp3' && s.lopp.dag === idag() ? ` (${Math.min(u.n, s.lopp.n)}/${u.n})` : '';
    const kvar = dagarKvar(h);
    body.innerHTML = `
      <p class="hdatum">${t('Dag {d} av {n}', { d: dagNr(h), n: dagNr(h) + kvar })} · ${kvar ? t('{n} dagar kvar', { n: kvar }) : t('Sista dagen!')}</p>
      <div class="hrad"><span class="hik">🎁</span><div><b>${t('Dagens gåva')}</b><small>${gavaTagen ? t('Hämtad – kom tillbaka i morgon!') : t('{kr} KR väntar på dig', { kr: fmtKr(h.gava) })}</small></div>
        ${gavaTagen ? '<span class="hok">✓</span>' : `<button class="big kr" id="hgava"><i class="mynt"></i>${t('HÄMTA')}</button>`}</div>
      <div class="hrad"><span class="hik">🎯</span><div><b>${t('Dagens uppdrag')}</b><small>${t(u.text)}${prog} · +${fmtKr(h.kr)} KR</small></div>
        ${uppKlart ? '<span class="hok">✓</span>' : `<button class="small" id="hkor">🏁 ${t('KÖR')}</button>`}</div>
      <div class="hsaml"><b>${t('Uppdrag klara: {a} av {b} dagar', { a: Math.min(h.mal, s.dagar || 0), b: h.mal })}</b>
        <div class="hbar"><i style="width:${Math.min(100, (s.dagar || 0) / h.mal * 100)}%"></i></div>
        <small>${s.pris ? t('✅ Klart! Sponsorn {sp} finns i garaget.', { sp: h.sponsor }) : t('Belöning: {kr} KR + sponsorn {sp} till din bil', { kr: fmtKr(h.pris), sp: h.sponsor })}</small></div>
      ${passHtml(s)}`;
  };
  rita();
  body.onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'hgava') { taGava(); rita(); ritaKnapp(); PANEL.uppdateraBadge(); }
    if (b.id === 'hkor') { PANEL.stang('hpop'); $('play')?.click(); }
    if (b.id === 'hpass') { PANEL.stang('hpop'); PANEL.butik?.('cuppass'); }
  };
  PANEL.oppna('hpop');
  st8('handelse_oppnad');
}

function ritaKnapp() {
  const h = handelse(), rad = $('netstatus');
  let b = $('hbtn');
  const visa = cupSynlig();
  if (!visa) { b?.remove(); return; }
  if (!b && rad) { b = document.createElement('button'); b.id = 'hbtn'; b.onclick = visaHandelse; rad.insertAdjacentElement('beforebegin', b); }
  if (!b) return;
  const s = aktiv() ? st() : null, nytt = !!s && (s.gava !== idag() || s.uppdrag !== idag());
  const under = !aktiv() ? t('Börjar {d}', { d: h.start.slice(5).split('-').reverse().map(Number).join('/') })
    : s.gava !== idag() ? t('Dagens gåva väntar!') : s.uppdrag !== idag() ? t('Dagens uppdrag väntar') : t('Klart för i dag ✓');
  b.innerHTML = `<span class="hbik">${h.ikon}</span><span class="hbt"><b>${t(h.namn)}</b><small>${under}</small></span>${nytt ? '<i class="hprick"></i>' : ''}`;
  b.classList.toggle('hnytt', nytt);
}

export async function initHandelse(panelApi) {
  PANEL = panelApi;
  try {
    const ctl = new AbortController(); setTimeout(() => ctl.abort(), 4000);
    // appen: filen på GitHub Pages; webben: samma fil bredvid sidan
    const r = await fetch((IS_APP ? URL_JSON : 'handelse.json') + '?t=' + Math.floor(Date.now() / 36e5), { signal: ctl.signal });
    if (r.ok) { const j = await r.json(); if (Array.isArray(j.handelser) && j.handelser.length) LISTA = j.handelser.filter((x) => x && x.id && x.start && x.slut); }
  } catch { /* inbyggda listan */ }
  if (!LISTA.length) LISTA = HANDELSER;
  ritaKnapp();
  new MutationObserver(() => ritaKnapp()).observe($('menu'), { attributes: true, attributeFilter: ['class'] });
  if (aktiv() && st().gava !== idag()) setTimeout(() => { if (!$('menu').classList.contains('hidden')) PANEL.hud?.toast?.(t('{ikon} {namn} pågår – dagens gåva väntar!', { ikon: handelse().ikon, namn: t(handelse().namn) }), 'good'); }, 2500);
}
