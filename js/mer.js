// ⚙️ INSTÄLLNINGAR, språklistan och «Fler spel från 8bitcat» (1.1, tornet 2026-12-18: grundreglerna 0, 1c, 8, 9 + bonus 12).
// Menyns runda knappar uppe till höger: 🎵 musik, språkkoden (öppnar listan med alla 15 språk) och ⚙️ (den här rutan):
//   🌍 Språk · 📖 Visa guiden igen · 🏆 Topplistor och 🎖 Prestationer (Game Center, bara i appen) ·
//   ⭐ Betygsätt (appens sida i App Store, «Skriv ett omdöme» – aldrig Apples ruta från en knapp) · 🎮 Fler spel
// «Fler spel» visar alla våra andra spel som är ute i App Store (js/flerspel8.js oförändrad, listan från
// appar.8bitcat.io), med ikon och namn. Utan nät: reservlistan js/flerspel-lista.js och ikonerna i img/flerspel/.
// Ett tryck öppnar App Store. Ingen belöning för att installera ett annat spel – rutan är en ren länk.
import { panel, oppna, stang } from './appui.js?v=41';
import { t, LANGS, LANG, bytSprak, IS_APP } from './i18n.js?v=41';
import { gcShow, gcState } from './gamecenter.js?v=41';
import { betygsatt } from './betyg.js?v=41';
import { startaGuide } from './guide.js?v=41';
import { FLERSPEL_RESERV } from './flerspel-lista.js?v=41';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const st8 = (h) => { try { window.stats8?.h(h); } catch { /* ok */ } };
const oppnaLank = (u) => { try { (window.__flerspelTest || ((x) => window.open(x, '_blank', 'noopener')))(u); } catch { /* ok */ } };
let PEK = false;

export function visaSprak() {
  const el = panel('sprakpop', '🌍 Språk / Language');
  el.querySelector('.abody').innerHTML = `<div class="sprakval">${LANGS.map(([id, namn]) => `<button class="small${id === LANG ? ' on' : ''}" data-l="${id}">${esc(namn)}</button>`).join('')}</div>`;
  el.querySelector('.abody').onclick = (e) => { const b = e.target.closest('[data-l]'); if (!b) return; if (b.dataset.l === LANG) { stang('sprakpop'); return; } bytSprak(b.dataset.l); };
  oppna('sprakpop');
}

export function visaInstallningar() {
  const el = panel('instpop', '⚙️ INSTÄLLNINGAR');
  const gc = gcState().available, namn = (LANGS.find((l) => l[0] === LANG) || [])[1] || LANG;
  const k = (id, ikon, txt) => `<button class="chk" id="${id}"><span>${ikon}</span>${t(txt)}</button>`;
  el.querySelector('.abody').innerHTML = `
    <div class="instlista">
      <button class="chk" id="in-sprak"><span>🌍</span>${esc(namn)}</button>
      ${k('in-guide', '📖', 'Visa guiden igen')}
      ${gc ? k('in-topp', '🏆', 'Topplistor') + k('in-pres', '🎖', 'Prestationer') : ''}
      ${IS_APP ? k('in-betyg', '⭐', 'Betygsätt spelet') : ''}
      ${k('in-fler', '🎮', 'Fler spel')}
    </div>`;
  el.querySelector('.abody').onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'in-sprak') { stang('instpop'); visaSprak(); }
    if (b.id === 'in-guide') { stang('instpop'); startaGuide({ pek: PEK }); }
    if (b.id === 'in-topp') gcShow('leaderboards');
    if (b.id === 'in-pres') gcShow('achievements');
    if (b.id === 'in-betyg') betygsatt();
    if (b.id === 'in-fler') { stang('instpop'); visaFlerSpel(); }
  };
  oppna('instpop');
}

export async function visaFlerSpel() {
  const el = panel('flerpop', '🎮 FLER SPEL FRÅN 8BITCAT');
  const body = el.querySelector('.abody');
  const kort = (a) => {
    const ikon = a.ikon && /^img\//.test(a.ikon) ? a.ikon : (FLERSPEL_RESERV.find((r) => r.id === a.id)?.ikon || a.ikon || '');
    return `<button class="fsapp" data-u="${esc(a.url)}">${ikon ? `<img src="${esc(ikon)}" alt="" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'fsik',textContent:'🎮'}))">` : '<span class="fsik">🎮</span>'}${esc(a.namn)}${a.genre ? `<small>${esc(a.genre)}</small>` : ''}</button>`;
  };
  const rita = (appar) => { body.innerHTML = `<p class="lsub">${t('Fler spel från oss som finns i App Store. Tryck för att öppna.')}</p><div class="fsgrid">${appar.map(kort).join('')}</div>`; };
  rita(FLERSPEL_RESERV);
  body.onclick = (e) => { const b = e.target.closest('[data-u]'); if (b) { st8('flerspel_klick'); oppnaLank(b.dataset.u); } };
  oppna('flerpop');
  st8('flerspel_oppnad');
  try {
    const appar = await window.flerspel8?.hamta({ app: 'backstreet', bundle: 'io.eightbitcat.knuffrakan', reserv: FLERSPEL_RESERV });
    if (appar?.length && !el.classList.contains('hidden')) rita(appar);
  } catch { /* reservlistan står kvar */ }
}

export function initMer({ pek = false } = {}) {
  PEK = pek;
  const lb = $('langbtn');
  if (lb) { const kod = lb.querySelector('.lkod'); if (kod) kod.textContent = LANG.toUpperCase(); lb.onclick = visaSprak; }
  const sb = $('setbtn'); if (sb) sb.onclick = visaInstallningar;
}
