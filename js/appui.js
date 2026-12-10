// Appens gränssnitt för ekonomin och det sociala (2026-12-10, Carl: «gratis med köp som kurvkungen, viktigt med
// notiser och multiplayer»): KR och streak i menyn, BUTIK, VÄNNER (vänkod, lägg till, bjud in, gå med, present),
// dagens bonus, pengar efter racet, låsta fordon i garaget, brevlådan och notiserna.
// main.js anropar initAppUI() en gång och använder kindKnapp/kindValt/agdKind/efterRace i garaget och vid resultatet.
import { VTYPES } from './vtypes.js?v=34';
import { P, spara, harFordon, prisFor, kopFordon, geKr, raceKlart, bonusIdag, taBonus, streakNu, oppnad, fmtKr, PRODUKTER } from './prog.js?v=34';
import { kop, aterstall, kanKopa, prisText, startaButik } from './butik.js?v=34';
import { startaNotiser, fragaEnGang, notisApp, vanPush } from './notiser.js?v=34';
import * as VN from './vanner.js?v=34';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let H = null;   // { hud, game, namn(), rum(), gaMed(kod), oppnaGarage(), visaMeny() }

// ---------- små byggstenar ----------
function panel(id, titel) {
  let el = $(id);
  if (el) return el;
  el = document.createElement('div');
  el.id = id; el.className = 'apop hidden';
  el.innerHTML = `<h2>${titel}</h2><div class="abody"></div><div class="grow end"><span></span><button class="big aclose">KLAR</button></div>`;
  el.querySelector('.aclose').onclick = () => stang(id);
  document.body.appendChild(el);
  return el;
}
function oppna(id) { $(id).classList.remove('hidden'); $('menu').classList.add('dim'); }
function stang(id) { $(id).classList.add('hidden'); if (!document.querySelector('.apop:not(.hidden), #garage:not(.hidden), #roompop:not(.hidden)')) $('menu').classList.remove('dim'); uppdateraBadge(); }

export function uppdateraBadge() {
  const b = $('kbadge'); if (!b) return;
  const st = streakNu();
  b.innerHTML = `<span class="kr">💰 ${fmtKr(P().kr)} KR</span>${st.n ? `<span class="st">🔥 ${st.n}</span>` : ''}${bonusIdag() ? '<span class="bn">🎁</span>' : ''}`;
}

// ---------- dagens bonus ----------
function visaBonus() {
  const b = bonusIdag(); if (!b) return;
  const el = panel('bonuspop', 'DAGENS BONUS');
  const st = streakNu();
  el.querySelector('.abody').innerHTML = `<div class="bdagar">${[1, 2, 3, 4, 5, 6, 7].map((d) => `<span class="${d < b.steg ? 'tagen' : d === b.steg ? 'nu' : ''}">${d}</span>`).join('')}</div>
    <p class="bstor">+${fmtKr(b.kr)} KR</p><p class="lsub">Dag ${b.steg} av 7. Kom tillbaka i morgon för mer – dag 7 ger mest.${st.n ? ` Streak: 🔥 ${st.n} dagar i rad med race.` : ' Kör ett race om dagen för att bygga en streak.'}</p>
    <button class="big" id="btaget">HÄMTA</button>`;
  el.querySelector('#btaget').onclick = () => { const r = taBonus(); if (r) H.hud.toast(`🎁 +${fmtKr(r.kr)} KR`, 'good'); stang('bonuspop'); };
  oppna('bonuspop');
}

// ---------- butiken ----------
function visaButik() {
  const el = panel('butik', 'BUTIK');
  const s = P(), app = kanKopa();
  const rad = (k) => {
    const p = PRODUKTER[k], har = p.once && s.kop[k];
    return `<div class="brad"><div><b>${p.namn}</b><small>${p.besk}</small></div><button class="small" data-kop="${k}" ${har || !app ? 'disabled' : ''}>${har ? 'KÖPT ✓' : app ? prisText(k) : 'FINNS I APPEN'}</button></div>`;
  };
  el.querySelector('.abody').innerHTML = `<p class="lsub">Du har <b>${fmtKr(s.kr)} KR</b>. Allt går också att köra ihop i racen – köpen går bara fortare.</p>
    ${['start', 'allafordon', 'dubbla', 'kr5000', 'kr30000', 'kr70000'].map(rad).join('')}
    <div class="lctl"><button class="small" id="bater" ${app ? '' : 'disabled'}>ÅTERSTÄLL KÖP</button><span id="bmsg" class="lsub"></span></div>`;
  el.querySelector('.abody').onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const msg = el.querySelector('#bmsg');
    if (b.dataset.kop) {
      b.disabled = true; msg.textContent = 'Väntar på App Store…';
      const r = await kop(b.dataset.kop);
      msg.textContent = { ok: 'Tack! Köpet är klart.', avbrutet: 'Avbrutet.', vantar: 'Köpet väntar på godkännande.', fel: 'Något gick fel – försök igen.', webb: 'Köp finns i iPhone-appen.', har: 'Redan köpt.' }[r] || r;
      if (r === 'ok') { H.hud.toast(`✅ ${PRODUKTER[b.dataset.kop].namn}`, 'good'); visaButik(); return; }
      b.disabled = false;
    }
    if (b.id === 'bater') { msg.textContent = 'Återställer…'; const n = await aterstall(); msg.textContent = n === 'fel' ? 'Något gick fel.' : `${n || 0} köp återställda.`; if (n > 0) visaButik(); }
  };
  oppna('butik'); uppdateraBadge();
}

// ---------- vänner ----------
function vanRad(v) {
  const status = v.inne ? (v.rum ? `🟢 i rum ${esc(v.rum)}` : '🟢 spelar nu') : '⚪';
  return `<div class="vrad"><div><b>${esc(v.namn)}</b><small>${esc(v.kod)} · ${status}${v.vanstreak ? ` · 🔥 ${v.vanstreak}` : ''}</small></div>
    <div class="vknapp">${v.rum ? `<button class="small" data-ga="${esc(v.rum)}">GÅ MED</button>` : ''}<button class="small" data-bjud="${esc(v.kod)}">BJUD IN</button><button class="small" data-pres="${esc(v.kod)}" title="Skicka 300 KR">🎁</button></div></div>`;
}
async function visaVanner(ladda = true) {
  const el = panel('vanner', 'VÄNNER');
  const rita = () => {
    const s = P();
    el.querySelector('.abody').innerHTML = `
      <p class="lsub">Din vänkod: <b class="vkod">${esc(VN.V.kod || '…')}</b> ${navigator.share ? '<button class="small" id="vdela">DELA</button>' : ''}</p>
      <div class="lctl"><input id="vin" maxlength="6" placeholder="Kompisens kod" autocomplete="off"><button class="small" id="vlagg">LÄGG TILL</button></div>
      <p id="vmsg" class="lsub">${VN.V.online === false && VN.V.fel ? esc(VN.V.fel) : ''}</p>
      <div id="vlista">${VN.V.vanner.length ? VN.V.vanner.map(vanRad).join('') : '<p class="lsub">Inga vänner än. Byt koder med kompisarna – då ser ni när de spelar och kan bjuda in varandra.</p>'}</div>
      ${notisApp() ? `<div class="vnot"><label>Notiser</label>${[['vanner', 'Vänner'], ['streak', 'Streak'], ['bonus', 'Bonus'], ['tillbaka', 'Påminnelser']].map(([k, t]) => `<button class="small ${s.notis[k] !== false ? 'on' : ''}" data-not="${k}">${t}</button>`).join('')}</div>` : ''}`;
  };
  rita(); oppna('vanner');
  if (ladda) { await VN.lista(); if (!$('vanner').classList.contains('hidden')) rita(); }
  el.querySelector('.abody').onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const msg = () => el.querySelector('#vmsg');
    if (b.id === 'vlagg') {
      const v = await VN.laggTill(el.querySelector('#vin').value);
      if (v) { H.hud.toast(`👥 ${v.namn} är din vän nu`, 'good'); fragaEnGang(); rita(); } else msg().textContent = VN.V.fel || 'Hittade ingen med den koden';
    }
    if (b.id === 'vdela') navigator.share({ title: 'Knuffrakan', text: `Kör Knuffrakan med mig! Min vänkod är ${VN.V.kod}.`, url: VN.inbjudanLank(H.rum()) }).catch(() => {});
    if (b.dataset.ga) { stang('vanner'); H.gaMed(b.dataset.ga); }
    if (b.dataset.bjud) {
      let rum = H.rum();
      if (!rum) { rum = 'K' + Math.random().toString(36).slice(2, 6).toUpperCase().replace(/[^A-Z0-9]/g, 'X'); }
      const r = await VN.bjud([b.dataset.bjud], rum, H.game?.track?.def?.namn || 'banan');
      msg().textContent = r ? `Inbjudan skickad – rum ${rum}` : VN.V.fel || 'Kunde inte skicka';
      if (r && !H.rum()) { stang('vanner'); H.gaMed(rum); }
    }
    if (b.dataset.pres) { const r = await VN.present(b.dataset.pres); msg().textContent = r ? '🎁 300 KR skickade!' : VN.V.fel || 'Kunde inte skicka'; }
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
    H.hud.toast(b.varfor === 'present' ? `🎁 ${b.namn} skickade ${fmtKr(b.belopp)} KR` : `🎉 +${fmtKr(b.belopp)} KR från ${b.namn}`, 'good');
  }
  uppdateraBadge();
}

// ---------- garaget ----------
export const agdKind = (k) => (harFordon(k || 'stock') ? (k || 'stock') : 'stock');
export const kindKnapp = (k) => `<button data-kind="${k}" class="${harFordon(k) ? '' : 'last'}">${VTYPES[k].namn}${harFordon(k) ? '' : ` <em>🔒 ${fmtKr(prisFor(k))}</em>`}</button>`;
// efter klick på ett fordon i garaget: visa köpraden för ett låst (förhandsvisning går alltid)
export function kindValt(k, ritaOm) {
  let bar = $('gbuy');
  if (!bar) { bar = document.createElement('div'); bar.id = 'gbuy'; $('gkind').parentElement.after(bar); }
  if (harFordon(k)) { bar.innerHTML = ''; return; }
  setTimeout(() => bar.scrollIntoView({ block: 'nearest' }), 0);
  const s = P(), p = prisFor(k);
  bar.innerHTML = s.kr >= p
    ? `<button class="big" id="gkopk">KÖP FÖR ${fmtKr(p)} KR</button>`
    : `<span>Du har ${fmtKr(s.kr)} av ${fmtKr(p)} KR. Kör race eller hämta dagens bonus.</span><button class="small" id="gbutik">BUTIK</button>`;
  bar.onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'gkopk' && kopFordon(k) === 'ok') { H.hud.toast(`🔓 ${VTYPES[k].namn} är din!`, 'good'); bar.innerHTML = ''; uppdateraBadge(); ritaOm?.(); }
    if (b.id === 'gbutik') visaButik();
  };
}

// ---------- efter racet ----------
export function efterRace(me) {
  const g = H.game, online = !!g.net;
  const r = raceKlart({ plats: me.place, antal: g.cars.length, vrak: me.kos || 0, online });
  H.hud.toast(`💰 +${fmtKr(r.kr)} KR (${r.rader.map((x) => x[0]).join(' · ')})`, 'good');
  if (r.forstaVinst) VN.forstaVinst();
  // vänner man körde med i det här racet (vänkoden följer med bilens spec)
  if (g.net) { const med = g.cars.filter((c) => c !== g.me && c.spec?.vanKod && VN.vanMed(c.spec.vanKod)).map((c) => c.spec.vanKod); if (med.length) VN.lopp(med); }
  fragaEnGang();
  uppdateraBadge();
}

// ---------- start ----------
export function initAppUI(h) {
  H = h;
  P(); oppnad();
  // menyn: KR/streak + två knappar
  const kort = document.querySelector('#menu .mcard');
  if (kort && !$('kbadge')) { const b = document.createElement('button'); b.id = 'kbadge'; b.className = 'chk'; b.onclick = () => (bonusIdag() ? visaBonus() : visaButik()); kort.appendChild(b); }
  const rad = document.querySelector('#menu .row2');
  if (rad && !$('butikbtn')) {
    rad.insertAdjacentHTML('afterbegin', '<button id="butikbtn" class="chk">🏪 BUTIK</button><button id="vanbtn" class="chk">👥 VÄNNER</button>');
    $('butikbtn').onclick = visaButik; $('vanbtn').onclick = () => visaVanner();
  }
  uppdateraBadge();
  startaButik(() => { uppdateraBadge(); H.hud.toast('✅ Köpet är klart', 'good'); });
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
  setTimeout(() => { if (!$('menu').classList.contains('hidden') && !q.has('auto') && !testa) visaBonus(); }, 900);
}
