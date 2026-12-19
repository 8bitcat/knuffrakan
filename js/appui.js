// Appens gränssnitt för ekonomin och det sociala (2026-12-10, Carl: «gratis med köp som kurvkungen, viktigt med
// notiser och multiplayer»): KR och streak i menyn, BUTIK, VÄNNER (vänkod, lägg till, bjud in, gå med, present),
// dagens bonus, pengar efter racet, låsta fordon i garaget, brevlådan och notiserna.
// main.js anropar initAppUI() en gång och använder kindKnapp/kindValt/agdKind/efterRace i garaget och vid resultatet.
//
// v36 (Carl: «gör det super tydligt med pengarna och köpen»): två valutor som aldrig blandas ihop –
//   SPELPENGAR (KR): guld, mynt-ikonen (.mynt), «KÖP FÖR 5 000 KR»-knappar (.big.kr)
//   RIKTIGA PENGAR (App Store): ljusa knappar med priset och etiketten «Riktiga pengar» (.rpris)
// Saldot (#kbadge) syns i menyn, garaget och butiken, räknas upp/ner när det ändras och visar «+450 KR» som flygtext.
// Ekonomin (js/prog.js) är orörd – här ändras bara hur den visas.
import { VTYPES } from './vtypes.js?v=50';
import { P, spara, harFordon, prisFor, kopFordon, geKr, raceKlart, bonusIdag, taBonus, streakNu, oppnad, fmtKr, PRODUKTER, PRIS, DAILY, dubbla, nyborjareKvar, erbjudandeEfterLopp, erbjudandeAktivt } from './prog.js?v=50';
import { kop, aterstall, kanKopa, prisText, startaButik } from './butik.js?v=50';
import { startaNotiser, fragaEnGang, notisApp, vanPush } from './notiser.js?v=50';
import * as VN from './vanner.js?v=50';
import { t, brand, fmtDec } from './i18n.js?v=50';
import { gcScore, gcAchieve } from './gamecenter.js?v=50';   // Game Center (1.1): topplistor och prestationer
import { betygOgonblick } from './betyg.js?v=50';             // betygsfrågan i glada ögonblick (1.1)
import { guideAktiv } from './guide.js?v=50';
import { handelseEfterRace, initHandelse, cupSynlig, passUtdelning } from './handelse.js?v=50';   // 🎆 händelsen i spelet (1.1)

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let H = null;   // { hud, game, namn(), rum(), gaMed(kod), oppnaGarage(), visaMeny() }
const MYNT = '<i class="mynt"></i>';
const krText = (n) => `${MYNT}${fmtKr(n)} KR`;
// ungefär vad ett lopp ger (offline, mitt i fältet: 150 + 40 × 9,5 platser), avrundat till 50 – bara för att visa vägen dit
const KR_PER_LOPP = () => Math.round((150 + 40 * 9.5) * (dubbla() ? 2 : 1) / 50) * 50;
// fordonens ikoner (garaget)
const FIKON = { stock: '🚗', bus: '🚌', bigfoot: '🛻', formel: '🏎️', traktor: '🚜', glass: '🍦', rullstol: '🦽', elrullstol: '🦼', plan: '🛩️', gokart: '🏁',
  brandbil: '🚒', stridsvagn: '🪖', ufo: '🛸', v2: '🚀', polis: '🚓', ambulans: '🚑', valt: '🚧', spokbil: '👻', heli: '🚁' };

// ---------- små byggstenar ----------
export function panel(id, titel) {
  let el = $(id);
  if (el) return el;
  el = document.createElement('div');
  el.id = id; el.className = 'apop pnl hidden';
  el.innerHTML = `<h2>${t(titel)}</h2><div class="abody"></div><div class="grow end"><span></span><button class="big aclose">${t('KLAR')}</button></div>`;
  el.querySelector('.aclose').onclick = () => stang(id);
  document.body.appendChild(el);
  return el;
}
export function oppna(id) { $(id).classList.remove('hidden'); $('menu').classList.add('dim'); }
export function stang(id) { $(id).classList.add('hidden'); if (!document.querySelector('.apop:not(.hidden), #garage:not(.hidden), #roompop:not(.hidden)')) $('menu').classList.remove('dim'); uppdateraBadge(); }

// ---------- saldot (KR-märket): räknas upp/ner och visar skillnaden som flygtext ----------
let visatKr = null, raknaId = 0;
export function uppdateraBadge() {
  const b = $('kbadge'); if (!b) return;
  if (!b.querySelector('.kbn')) b.innerHTML = `${MYNT}<span class="kr"><span><b class="kbn"></b> KR</span><small>${t('spelpengar')}</small></span><span class="st"></span><span class="bn">🎁</span>`;
  const st = streakNu(), kr = P().kr;
  const stEl = b.querySelector('.st'); stEl.textContent = st.n ? `🔥 ${st.n}` : ''; stEl.title = t('Streak: dagar i rad med minst ett race');
  b.querySelector('.bn').classList.toggle('hidden', !bonusIdag());
  $('butikbtn')?.classList.toggle('erbj', erbjudandeAktivt() || nyborjareKvar() && (P().stat.race || 0) >= 1);   // pricken på BUTIK
  const num = b.querySelector('.kbn');
  const syns = b.getClientRects().length > 0;
  if (visatKr === null || !syns || visatKr === kr) { visatKr = kr; num.textContent = fmtKr(kr); return; }
  const fran = visatKr, diff = kr - fran;
  visatKr = kr;
  // flygtexten
  const f = document.createElement('span');
  f.className = 'kfly ' + (diff > 0 ? 'upp' : 'ner');
  f.textContent = `${diff > 0 ? '+' : '−'}${fmtKr(Math.abs(diff))} KR`;
  b.appendChild(f); setTimeout(() => f.remove(), 1600);
  b.classList.remove('puls'); void b.offsetWidth; b.classList.add('puls');
  // räkna (0,9 s, mjukt mot slutet) – bara medan märket syns, inget under racet
  const id = ++raknaId, t0 = performance.now(), T = 900;
  const steg = (nu) => {
    if (id !== raknaId) return;
    const k = Math.min(1, (nu - t0) / T), e = 1 - (1 - k) ** 3;
    num.textContent = fmtKr(Math.round(fran + diff * e));
    if (k < 1) requestAnimationFrame(steg);
  };
  requestAnimationFrame(steg);
}

// ---------- dagens bonus ----------
function visaBonus() {
  const b = bonusIdag(); if (!b) return;
  const el = panel('bonuspop', 'DAGENS BONUS');
  const st = streakNu(), x2 = dubbla() ? 2 : 1;
  const dagar = DAILY.map((kr, i) => { const d = i + 1, cls = d < b.steg ? 'tagen' : d === b.steg ? 'nu' : '';
    return `<div class="bdag ${cls}"><span>${t(d === b.steg ? 'I DAG' : 'DAG {d}', { d })}</span><b>${d < b.steg ? '✓' : MYNT + fmtKr(kr * x2)}</b></div>`; }).join('');
  el.querySelector('.abody').innerHTML = `<p class="bdagnr">${t('Dag {d} av 7', { d: b.steg })}</p>
    <div class="bdagar">${dagar}</div>
    <p class="bstor">${MYNT}+${fmtKr(b.kr)} <span>KR</span></p>
    <p class="lsub bforkl">${t('Kom tillbaka varje dag – bonusen växer till dag 7. Missar du en dag börjar den om på dag 1.')}<br>${st.n ? t('🔥 Streak: {n} dagar i rad med minst ett race. Kör ett i dag så växer den!', { n: st.n }) : t('🔥 Streak = dagar i rad med minst ett race. Kör ett i dag och starta din!')}</p>
    <button class="big kr" id="btaget">${MYNT}${t('HÄMTA {kr} KR', { kr: fmtKr(b.kr) })}</button>`;
  el.querySelector('#btaget').onclick = () => { taBonus(); stang('bonuspop'); };   // saldot räknas upp i KR-märket
  oppna('bonuspop');
}

// ---------- butiken ----------
// vad varje köp ger, i klartext (PRODUKTER i js/prog.js bestämmer innehållet – det här är bara visningen)
const VISA = {
  kr5000: { ikon: '💰' }, kr30000: { ikon: '💰', etikett: 'MEST POPULÄR' }, kr70000: { ikon: '🏦', etikett: 'BÄSTA VÄRDE' },
  start: { ikon: '🎁', far: 'Tre fordon + 5 000 KR', etikett: 'MEST POPULÄR' }, allafordon: { ikon: '🚗', far: 'Alla 19 fordon direkt' }, dubbla: { ikon: '⚡', far: 'Dubbla pengar för alltid' },
  nyborjare: { ikon: '🐣', far: 'Formelbilen + 3 000 KR', etikett: 'NYBÖRJARE' }, mastare: { ikon: '👑', far: 'Allt: hela garaget, ×2 pengar, 50 000 KR, guldlack', etikett: 'ALLT I ETT' },
  cuppass: { ikon: '🎆', far: 'Guldraden i Nyårscupen', etikett: 'NYÅRSCUPEN' },
};
const FICK = { start: 'Formelbil, polisbil och brandbil är dina, och 5 000 KR har lagts till.', allafordon: 'Alla fordon är dina nu – öppna garaget!', dubbla: 'Dubbla pengar är på: alla race och bonusar ger ×2.',
  nyborjare: 'Formelbilen är din, och 3 000 KR har lagts till.', mastare: 'Allt är ditt: hela garaget, Dubbla pengar, 50 000 KR och guldlacken i garaget.', cuppass: 'Cuppasset är ditt! Hämta guldraden i Nyårscupen.' };
// butikens ordning (rapporten 19 dec, u6): erbjudandena först (syns utan att dra), sedan fordonen, pengapåsarna sist.
// Erbjudanden som redan ägs visas inte. Nybörjarpaketet bara de 3 första dagarna, Cuppasset bara kring Nyårscupen.
const erbjudanden = () => ['nyborjare', 'start', 'cuppass'].filter((k) => !P().kop[k] && (k !== 'nyborjare' || nyborjareKvar()) && (k !== 'cuppass' || cupSynlig()));
let butikOk = null;   // senaste lyckade köpet (visas som bekräftelse överst)
export function visaButik(plats = 'meny') {
  const el = panel('butik', 'BUTIK');
  if (typeof plats === 'string') { try { window.stats8?.butik?.(plats); } catch { /* ok */ } }
  const s = P(), app = kanKopa();
  const kort = (k) => {
    const p = PRODUKTER[k], v = VISA[k] || {}, har = p.once && (s.kop[k] || (k === 'allafordon' && s.kop.mastare));
    const far = p.kr && !p.fordon ? `<p class="bfar kr">${MYNT}${fmtKr(p.kr)} <span>KR</span></p>` : `<p class="bfar">${t(v.far || p.besk)}</p>`;
    const knapp = har ? `<div class="bags">${t('ÄGS ✓')}</div>`
      : `<button class="rpris" data-kop="${k}" ${app ? '' : 'disabled'}><small>${t('Riktiga pengar')}</small>${app ? esc(prisText(k)) : t('FINNS I APPEN')}</button>`;
    return `<div class="bkort${har ? ' agd' : ''}${v.etikett ? ' etik' : ''}">${v.etikett ? `<span class="betik">${t(v.etikett)}</span>` : ''}
      <div class="bikon">${v.ikon || '🎁'}</div><b class="bnamn">${t(p.namn)}</b>${far}${p.kr && !p.fordon || (v.far || p.besk) === p.besk ? '' : `<small class="bbesk">${t(p.besk)}</small>`}${knapp}</div>`;
  };
  const ok = butikOk ? `<div class="bok"><b>✅ ${t('Klart!')}</b> ${PRODUKTER[butikOk].kr && !PRODUKTER[butikOk].once ? t('+{kr} KR har lagts till i ditt saldo.', { kr: fmtKr(PRODUKTER[butikOk].kr) }) : t(FICK[butikOk] || 'Köpet är klart.')}</div>` : '';
  el.querySelector('.abody').innerHTML = `${ok}
    <div class="bsaldo"><span class="bs1">${t('Ditt saldo')}</span><b>${krText(s.kr)}</b><small>${t('KR är spelpengar – du tjänar dem i varje race. Här kan du köpa mer med riktiga pengar.')}</small></div>
    ${erbjudanden().length ? `<div class="bgrupp">${t('Erbjudanden')}</div><div class="bgrid">${erbjudanden().map(kort).join('')}</div>` : ''}
    <div class="bgrupp">${t('Fordon och uppgraderingar')}</div>
    <div class="bgrid">${['mastare', 'dubbla', 'allafordon'].map(kort).join('')}</div>
    <div class="bgrupp">${t('Spelpengar')}</div>
    <div class="bgrid">${['kr5000', 'kr30000', 'kr70000'].map(kort).join('')}</div>
    <p id="bmsg" class="lsub bmsg"></p>
    <div class="bater"><button class="small lank" id="bater" ${app ? '' : 'disabled'}>${t('ÅTERSTÄLL KÖP')}</button><span>${t('Har du köpt förut på en annan telefon? Återställ engångsköpen här.')}</span></div>`;
  butikOk = null;
  el.querySelector('.abody').onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const msg = el.querySelector('#bmsg');
    if (b.dataset.kop) {
      const k = b.dataset.kop, alla = [...el.querySelectorAll('[data-kop]')];
      alla.forEach((x) => { x.disabled = true; }); b.classList.add('vantar'); b.innerHTML = `<small>${t('Riktiga pengar')}</small>${t('Väntar på App Store…')}`;
      msg.textContent = '';
      const r = await kop(k);
      if (r === 'ok') { if (k === 'cuppass') passUtdelning(); H.hud.toast(`✅ ${t(PRODUKTER[k].namn)}`, 'good'); butikOk = k; visaButik(null); el.scrollTop = 0; return; }
      if (r === 'har') { visaButik(null); return; }
      msg.textContent = t({ avbrutet: 'Köpet avbröts – inget har dragits.', vantar: 'Köpet väntar på godkännande. Det dyker upp här när det är klart.', fel: 'Något gick fel – inget har dragits. Försök igen om en stund.', webb: 'Köp finns i iPhone-appen.' }[r] || r);
      visaButik(null); el.querySelector('#bmsg').textContent = msg.textContent;
    }
    if (b.id === 'bater') { msg.textContent = t('Återställer…'); const n = await aterstall(); msg.textContent = n === 'fel' ? t('Något gick fel.') : t('{n} köp återställda.', { n: n || 0 }); if (n > 0) { visaButik(null); el.querySelector('#bmsg').textContent = t('{n} köp återställda.', { n }); } }
  };
  oppna('butik'); uppdateraBadge();
}

// ---------- vänner ----------
function vanRad(v) {
  const status = v.inne ? (v.rum ? t('🟢 i rum {rum}', { rum: esc(v.rum) }) : t('🟢 spelar nu')) : '⚪';
  return `<div class="vrad"><span class="vav${v.inne ? ' inne' : ''}">${esc(String(v.namn || '?').slice(0, 1).toUpperCase())}</span><div class="vinfo"><b>${esc(v.namn)}</b><small>${esc(v.kod)} · ${status}${v.vanstreak ? ` · 🔥 ${v.vanstreak}` : ''}</small></div>
    <div class="vknapp">${v.rum ? `<button class="small" data-ga="${esc(v.rum)}">${t('GÅ MED')}</button>` : ''}<button class="small" data-bjud="${esc(v.kod)}">${t('BJUD IN')}</button><button class="small" data-pres="${esc(v.kod)}" title="${t('Skicka 300 KR')}">🎁</button></div></div>`;
}
async function visaVanner(ladda = true) {
  const el = panel('vanner', 'VÄNNER');
  const rita = () => {
    const s = P();
    el.querySelector('.abody').innerHTML = `
      <button class="big vspoke" id="vspoke">👻 ${t('SPÖKLOPP')}<small>${t('Kör mot vännernas bästa tid')}</small></button>
      <div class="vmin"><span>${t('Din vänkod:')}</span> <b class="vkod">${esc(VN.V.kod || '…')}</b> <button class="small" id="vdela">${t('DELA')}</button></div>
      <div class="lctl vlagg"><input id="vin" maxlength="6" placeholder="${t('Kompisens kod')}" autocomplete="off"><button class="small" id="vlagg">${t('LÄGG TILL')}</button></div>
      <p id="vmsg" class="lsub">${VN.V.online === false && VN.V.fel ? esc(t(VN.V.fel)) : ''}</p>
      <div id="vlista">${VN.V.vanner.length ? VN.V.vanner.map(vanRad).join('') : `<p class="lsub">${t('Inga vänner än. Byt koder med kompisarna – då ser ni när de spelar och kan bjuda in varandra.')}</p>`}</div>
      ${notisApp() ? `<div class="vnot"><label>${t('Notiser')}</label>${[['vanner', 'Vänner'], ['streak', 'Streak'], ['bonus', 'Bonus'], ['tillbaka', 'Påminnelser']].map(([k, txt]) => `<button class="small ${s.notis[k] !== false ? 'on' : ''}" data-not="${k}">${t(txt)}</button>`).join('')}</div>` : ''}`;
  };
  rita(); oppna('vanner');
  if (ladda) { await VN.lista(); if (!$('vanner').classList.contains('hidden')) rita(); }
  el.querySelector('.abody').onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const msg = () => el.querySelector('#vmsg');
    if (b.id === 'vlagg') {
      const v = await VN.laggTill(el.querySelector('#vin').value);
      if (v) { H.hud.toast(t('👥 {n} är din vän nu', { n: v.namn }), 'good'); fragaEnGang(); rita(); } else msg().textContent = t(VN.V.fel || 'Hittade ingen med den koden');
    }
    // dela den riktiga App Store-länken (grundregel 9), vänkoden står i texten (js/flerspel8.js)
    if (b.id === 'vdela') {
      const txt = t('Kör {spel} med mig! Min vänkod är {kod}.', { spel: brand().title, kod: VN.V.kod });
      if (window.flerspel8?.dela) window.flerspel8.dela({ id: '6845650949', text: txt, titel: brand().title }).then((r) => { if (r === 'kopierad') msg().textContent = t('Länken är kopierad'); });
      else navigator.share?.({ title: brand().title, text: txt, url: 'https://apps.apple.com/app/id6845650949' }).catch(() => {});
    }
    if (b.dataset.ga) { stang('vanner'); H.gaMed(b.dataset.ga); }
    if (b.id === 'vspoke') { stang('vanner'); H.spoke?.(); }
    if (b.dataset.bjud) {
      let rum = H.rum();
      if (!rum) { rum = 'K' + Math.random().toString(36).slice(2, 6).toUpperCase().replace(/[^A-Z0-9]/g, 'X'); }
      const r = await VN.bjud([b.dataset.bjud], rum, H.game?.track?.def?.namn || 'banan');
      msg().textContent = r ? t('Inbjudan skickad – rum {rum}', { rum }) : t(VN.V.fel || 'Kunde inte skicka');
      if (r && !H.rum()) { stang('vanner'); H.gaMed(rum); }
    }
    if (b.dataset.pres) { const r = await VN.present(b.dataset.pres); msg().textContent = r ? t('🎁 300 KR skickade!') : t(VN.V.fel || 'Kunde inte skicka'); if (r) uppdateraBadge(); }
    if (b.dataset.not) {
      const s = P(), k = b.dataset.not, pa = s.notis[k] === false;
      if (k === 'vanner') vanPush(pa); else { s.notis[k] = pa; spara(); }
      if (pa) fragaEnGang();
      rita();
    }
  };
}

// ---------- brevlådan (presenter och värvningspengar från servern) ----------
function tomBrevlada() {
  for (const b of VN.taBrev()) {
    if (b.typ !== 'kr') continue;
    geKr(b.belopp);
    H.hud.toast(b.varfor === 'liga' ? t('🏆 Veckoligan: +{kr} KR', { kr: fmtKr(b.belopp) }) : b.varfor === 'present' ? t('🎁 {n} skickade {kr} KR', { n: b.namn, kr: fmtKr(b.belopp) }) : t('🎉 +{kr} KR från {n}', { n: b.namn, kr: fmtKr(b.belopp) }), 'good');
  }
  uppdateraBadge();
}

// ---------- garaget ----------
export const agdKind = (k) => (harFordon(k || 'stock') ? (k || 'stock') : 'stock');
export const kindKnapp = (k) => `<button data-kind="${k}" class="${harFordon(k) ? '' : 'last'}"><span class="vi">${FIKON[k] || '🚗'}</span><span class="vn">${t(VTYPES[k].namn)}</span>${harFordon(k) ? '' : `<em>🔒 ${fmtKr(prisFor(k))}</em>`}</button>`;
// efter klick på ett fordon i garaget: visa köprutan för ett låst (förhandsvisningen går alltid)
let gbuyT = 0;
export function kindValt(k, ritaOm) {
  let bar = $('gbuy');
  if (!bar) { bar = document.createElement('div'); bar.id = 'gbuy'; $('gkind').parentElement.after(bar); }
  clearTimeout(gbuyT);
  if (harFordon(k)) { bar.innerHTML = ''; return; }
  // 'end': rutans KNAPPAR ska synas (ovanför den fasta KLAR-raden, scroll-margin i css/app.css)
  setTimeout(() => bar.scrollIntoView({ block: 'end', behavior: 'smooth' }), 0);
  const s = P(), p = prisFor(k), namn = t(VTYPES[k].namn);
  const huvud = `<div class="gbh"><span class="gbl">🔒</span><div class="gbn"><b>${esc(namn)}</b><small>${t('Låst – köps med spelpengar (KR)')}</small></div><span class="gbp">${krText(p)}</span></div>
    <div class="gbs"><span>${t('Ditt saldo')}</span><b>${krText(s.kr)}</b></div>`;
  if (s.kr >= p) {
    bar.innerHTML = `${huvud}<button class="big kr" id="gkopk">${MYNT}${t('KÖP FÖR {kr} KR', { kr: fmtKr(p) })}</button>`;
  } else {
    const fattas = p - s.kr, per = KR_PER_LOPP(), lopp = Math.max(1, Math.ceil(fattas / per));
    bar.innerHTML = `${huvud}<div class="gbsaknas">${t('Du saknar')} <b>${krText(fattas)}</b></div>
      <div class="gbvag"><button class="small" id="gkor">🏁 ${t('Kör lopp')}<small>${t('≈ {kr} KR per lopp · ca {n} lopp', { kr: fmtKr(per), n: lopp })}</small></button>
      <button class="small" id="gbutik">🏪 ${t('Köp KR i butiken')}<small>${t('med riktiga pengar')}</small></button></div>`;
  }
  bar.onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'gkopk' && kopFordon(k) === 'ok') {
      st8('fordon_kopt');   // statistik: ett fordon köpt för KR
      framstegGC(); betygOgonblick('fordon', { ny: (P().stat.race || 0) < 3 });   // en upplåsning är ett glatt ögonblick
      H.hud.toast(t('🔓 {n} är din!', { n: namn }), 'good');
      bar.innerHTML = `<div class="gbok"><span>🔓</span><div><b>${t('Köpt!')}</b> ${t('{n} är din.', { n: esc(namn) })}<small>${t('Nytt saldo: {kr} KR', { kr: fmtKr(P().kr) })}</small></div></div>`;
      gbuyT = setTimeout(() => { if (bar.querySelector('.gbok')) bar.innerHTML = ''; }, 3200);
      uppdateraBadge(); ritaOm?.();
      window.dispatchEvent(new CustomEvent('nyttfordon', { detail: [k] }));   // a5: bilen kör fram och tutar
    }
    if (b.id === 'gbutik') visaButik('fordon_last');
    if (b.id === 'gkor') { e.stopPropagation(); $('gdone')?.click(); }   // tillbaka till menyn: SPELA
  };
}

const st8 = (h) => { try { window.stats8?.h(h); } catch { /* ok */ } };
const st8e = (h, plats) => { try { window.stats8?.h(h, { plats }); } catch { /* ok */ } };
// köpraderna efter loppet bara där det går att köpa (appen, ?testkop) – på webben står bara målet
const IS_APP_KOP = () => kanKopa();

// Game Center: topplistorna och prestationerna ur sparfilen (efter varje lopp och varje fordonsköp). No-op på webben.
export function framstegGC(vrakNu = 0) {
  try {
    const s = P(), v = s.stat.vinster || 0, n = s.agda.length;
    if (v > 0) gcScore('vinster', v);
    if (s.stat.vrak > 0) gcScore('vrak', s.stat.vrak);
    if (s.stat.vv?.n > 0) gcScore('vinstvecka', s.stat.vv.n);
    if (s.stat.race > 0) gcAchieve('forsta_lopp');
    if (v > 0) gcAchieve('forsta_vinst');
    if (v > 0) gcAchieve('vinster10', Math.min(100, v * 10));
    if (v > 0) gcAchieve('vinster50', Math.min(100, v * 2));
    if (s.stat.online > 0) gcAchieve('online1');
    if (vrakNu >= 5) gcAchieve('vrak_lopp5');
    if (s.stat.vrak > 0) gcAchieve('vrak100', Math.min(100, s.stat.vrak));
    const st = streakNu().n; if (st > 0) gcAchieve('streak7', Math.min(100, Math.round(st / 7 * 100)));
    gcAchieve('fordon10', Math.min(100, n * 10));
    gcAchieve('garaget', Math.min(100, Math.round(n / 19 * 100)));
  } catch { /* aldrig något fel för Game Centers skull */ }
}

// ---------- efter racet: utbetalningen överst i resultatet ----------
export function efterRace(me) {
  const g = H.game, online = !!g.net;
  const antal = g.cars.length, vrak = me.kos || 0;
  const r = raceKlart({ plats: me.place, antal, vrak, online });
  // samma uträkning som js/prog.js raceKlart, uppdelad för visningen
  const delar = [[150, t('deltagande')]];
  const pl = Math.max(0, antal - me.place) * 40;
  if (pl) delar.push([pl, t('placering')]);
  if (vrak) delar.push([vrak * 100, t('knockouts')]);
  const mult = [];
  if (online) mult.push(['×' + fmtDec(1.5), t('online')]);
  if (dubbla()) mult.push(['×2', t('dubbla')]);
  const s = P();
  // närmaste låsta fordon (bara när fordonen är låsta, dvs. i appen)
  const last = Object.keys(PRIS).filter((k) => !harFordon(k)).sort((a, b) => PRIS[a] - PRIS[b])[0];
  const mal = last ? (s.kr >= PRIS[last] ? t('Du har råd med {f} nu – öppna garaget!', { f: t(VTYPES[last].namn) }) : t('{kr} KR kvar till {f}', { kr: fmtKr(PRIS[last] - s.kr), f: t(VTYPES[last].namn) })) : '';
  // köpen efter loppet (p2 + p3): Startpaketet första gången man når topp 3 (från tredje besöket), annars den
  // billigaste vägen till nästa fordon, och för den som slutar topp 3 utan Dubbla pengar: vad ×2 hade gett
  let kopRad = '';
  if (IS_APP_KOP()) {
    if (erbjudandeEfterLopp(me.place)) {
      kopRad = `<button class="poerb start" data-rk="butik:erbjudande"><span>🎁</span><b>${t('STARTPAKETET')}</b><small>${t('Formelbil, polisbil och brandbil direkt + 5 000 KR')}</small><em>${esc(prisText('start'))}</em></button>`;
      st8e('erbjudande_visat', 'startpaket');
    } else if (last && s.kr < PRIS[last] && PRIS[last] - s.kr <= PRODUKTER.kr5000.kr) {
      kopRad = `<button class="poerb" data-rk="butik:efter_lopp"><span>💰</span><b>${t('PENGAPÅSE')} · 5 000 KR</b><small>${t('Räcker till {f} direkt', { f: t(VTYPES[last].namn) })}</small><em>${esc(prisText('kr5000'))}</em></button>`;
    } else if (me.place <= 3 && !dubbla()) {
      kopRad = `<button class="poerb" data-rk="butik:efter_vinst"><span>⚡</span><b>${t('Med Dubbla pengar: +{kr} KR till', { kr: fmtKr(r.kr) })}</b><small>${t('Alla KR från race × 2, för alltid')}</small><em>${esc(prisText('dubbla'))}</em></button>`;
    }
  }
  H.hud.setPayout?.(`<div class="payout"><div class="porad">${delar.map(([n, txt]) => `<span>+${fmtKr(n)} <small>${esc(txt)}</small></span>`).join('')}${mult.map(([n, txt]) => `<span class="pomult">${n} <small>${esc(txt)}</small></span>`).join('')}</div>
    <div class="posum"><span class="pot">${MYNT}+<i class="ptal" data-kr="${r.kr}">${fmtKr(r.kr)}</i> KR</span><span class="pos">${t('Saldo')} <b><i class="ptal" data-kr="${s.kr}" data-fran="${s.kr - r.kr}">${fmtKr(s.kr)}</i> KR</b></span></div>${mal ? `<div class="pomal">🔒 ${esc(mal)}</div>` : ''}${kopRad}</div>`);
  if (r.forstaVinst) VN.forstaVinst();
  // statistik (js/stats8.js): första racet = introduktionen klar, tredje racet, första onlineracet, första vinsten
  if (s.stat.race === 1) st8('intro_klar');
  if (s.stat.race === 3) st8('lopp3_klar');
  if (online && s.stat.online === 1) st8('online1_klar');
  if (r.forstaVinst) st8('forsta_vinst');
  // vänner man körde med i det här racet (vänkoden följer med bilens spec)
  if (g.net) { const med = g.cars.filter((c) => c !== g.me && c.spec?.vanKod && VN.vanMed(c.spec.vanKod)).map((c) => c.spec.vanKod); if (med.length) VN.lopp(med); }
  // Game Center, betygsfrågan (bara efter en seger, aldrig för en helt ny spelare) och händelsens dagliga uppdrag
  framstegGC(vrak);
  if (me.place === 1) betygOgonblick('vinst', { ny: s.stat.race < 3 });
  try { handelseEfterRace({ plats: me.place, vrak, online, toast: (x) => H.hud.toast(x, 'good') }); } catch (e) { console.warn('händelsen', e); }
  fragaEnGang();
  uppdateraBadge();
}

// ---------- start ----------
export function initAppUI(h) {
  H = h;
  P(); oppnad();
  // saldot: eget märke (syns i menyn, garaget och butiken – inte under racet, se css/app.css) + två knappar i menyn
  if (!$('kbadge')) { const b = document.createElement('button'); b.id = 'kbadge'; b.title = t('Dina spelpengar (KR)'); b.onclick = () => (bonusIdag() ? visaBonus() : visaButik('saldo')); document.body.appendChild(b); }
  const rad = document.querySelector('#menu .row2');
  if (rad && !$('butikbtn')) {
    rad.insertAdjacentHTML('afterbegin', `<button id="butikbtn" class="chk">${t('BUTIK')}</button><button id="vanbtn" class="chk">${t('VÄNNER')}</button>`);
    $('butikbtn').onclick = () => visaButik('meny'); $('vanbtn').onclick = () => visaVanner();
  }
  uppdateraBadge();
  startaButik((k) => { if (k === 'cuppass') passUtdelning(); uppdateraBadge(); H.hud.toast('✅ Köpet är klart', 'good'); });   // (hud.toast översätter)
  startaNotiser((d) => {
    if (d.rum && (d.typ === 'bjud' || d.typ === 'inne')) return H.gaMed(String(d.rum));
    if (d.typ === 'van' || d.typ === 'present') return visaVanner();
    if (d.open === 'bonus') return visaBonus();
    if (d.open === 'garage') return H.oppnaGarage();
  });
  VN.startVanner({ namn: () => H.namn(), rum: () => H.rum(), titel: () => null }).then(() => { tomBrevlada(); H.vanKod?.(VN.V.kod); }).catch(() => {});
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { setTimeout(tomBrevlada, 2500); uppdateraBadge(); } });
  // dagens bonus dyker upp själv i menyn (inte i automatiska tester, utom med ?bonus=1)
  const q = new URLSearchParams(location.search), testa = navigator.webdriver && !q.has('bonus');
  setTimeout(() => { if (!$('menu').classList.contains('hidden') && !q.has('auto') && !testa && !guideAktiv()) visaBonus(); }, 1600);
  initHandelse({ hud: H.hud, panel, oppna, stang, uppdateraBadge, butik: (pl) => visaButik(pl) });
  // menyn syns igen (efter racet, ur garaget …): visa saldot direkt och räkna därifrån
  new MutationObserver(() => uppdateraBadge()).observe($('menu'), { attributes: true, attributeFilter: ['class'] });
}
