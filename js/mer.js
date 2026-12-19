// ⚙️ INSTÄLLNINGAR, språklistan och «Fler spel från 8bitcat» (1.1, tornet 2026-12-18: grundreglerna 0, 1c, 8, 9 + bonus 12).
// Menyns runda knappar uppe till höger: 🎵 musik, språkkoden (öppnar listan med alla 15 språk) och ⚙️ (den här rutan):
//   🌍 Språk · 📖 Visa guiden igen · 🏆 Topplistor och 🎖 Prestationer (Game Center, bara i appen) ·
//   ⭐ Betygsätt (appens sida i App Store, «Skriv ett omdöme» – aldrig Apples ruta från en knapp) · 🎮 Fler spel
// «Fler spel» visar alla våra andra spel som är ute i App Store (js/flerspel8.js oförändrad, listan från
// appar.8bitcat.io), med ikon och namn. Utan nät: reservlistan js/flerspel-lista.js och ikonerna i img/flerspel/.
// Ett tryck öppnar App Store. Ingen belöning för att installera ett annat spel – rutan är en ren länk.
import { panel, oppna, stang } from './appui.js?v=46';
import { t, LANGS, LANG, bytSprak, IS_APP } from './i18n.js?v=46';
import { gcShow, gcState } from './gamecenter.js?v=46';
import { betygsatt } from './betyg.js?v=46';
import { startaGuide } from './guide.js?v=46';
import { FLERSPEL_RESERV } from './flerspel-lista.js?v=46';
import { P, spara } from './prog.js?v=46';
import { kanKopa, aterstall } from './butik.js?v=46';
import { notisApp, vanPush } from './notiser.js?v=46';   // notisernas val läses när appen läggs undan

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const st8 = (h) => { try { window.stats8?.h(h); } catch { /* ok */ } };
const oppnaLank = (u) => { try { (window.__flerspelTest || ((x) => window.open(x, '_blank', 'noopener')))(u); } catch { /* ok */ } };
let PEK = false, X = {};   // X: ljudet, musiken, styrningen och Motorlabbet från js/main.js (initMer)

export function visaSprak() {
  const el = panel('sprakpop', '🌍 Språk / Language');
  el.querySelector('.abody').innerHTML = `<div class="sprakval">${LANGS.map(([id, namn]) => `<button class="small${id === LANG ? ' on' : ''}" data-l="${id}">${esc(namn)}</button>`).join('')}</div>`;
  el.querySelector('.abody').onclick = (e) => { const b = e.target.closest('[data-l]'); if (!b) return; if (b.dataset.l === LANG) { stang('sprakpop'); return; } bytSprak(b.dataset.l); };
  oppna('sprakpop');
}

// ⚙️ (och LJUD i menyn, som öppnar rutan vid ljudet). Rapporten 19 dec, u5: förut fanns varken volym, notiser,
// återställ köp eller integritet här, och LJUD öppnade Ljudlabbet – som nu heter Motorlabbet och ligger sist.
const snabbPa = () => { let v = null; try { v = localStorage.getItem('knuff_snabb'); } catch { /* ok */ } return v == null ? !!PEK : v === '1'; };
export function visaInstallningar(fokus) {
  const el = panel('instpop', '⚙️ INSTÄLLNINGAR');
  const gc = gcState().available, namn = (LANGS.find((l) => l[0] === LANG) || [])[1] || LANG;
  const k = (id, ikon, txt) => `<button class="chk" id="${id}"><span>${ikon}</span>${t(txt)}</button>`;
  const A = X.audio, M = X.music, N = P().notis || {};
  const vol = (id, v) => `<input id="${id}" type="range" min="0" max="100" value="${Math.round((v ?? 0.7) * 100)}">`;
  const pa = (id, txt, on) => `<label class="instpa"><span>${t(txt)}</span><input type="checkbox" id="${id}" ${on ? 'checked' : ''}><i></i></label>`;
  el.querySelector('.abody').innerHTML = `
    <div class="instdel" id="in-ljuddel"><b>🔊 ${t('Ljud')}</b>
      ${pa('in-ljudpa', 'Ljud på', A && !A.muted)}
      <label class="instvol"><span>${t('Ljudeffekter')}</span>${vol('in-ljudvol', A?.vol)}</label>
      <label class="instvol"><span>${t('Musik')}</span>${vol('in-musvol', M?.vol)}</label>
      <button class="chk" id="in-musik"><span>🎵</span>${t('Välj musik')}</button></div>
    <div class="instdel"><b>🏁 ${t('Lopplängd')}</b>${pa('in-snabb', 'Snabblopp: 1 varv (1–2 minuter)', snabbPa())}<small class="instsm">${t('Av: banans fulla varv. Online bestämmer den som startar rummet.')}</small></div>
    ${PEK ? `<div class="instdel"><b>🎮 ${t('Styrning')}</b>${k('in-styr', '🎮', 'Knappar och känslighet')}</div>` : ''}
    ${notisApp() ? `<div class="instdel"><b>🔔 ${t('Notiser')}</b>
      ${pa('in-n-bonus', 'Dagens bonus', N.bonus !== false)}${pa('in-n-streak', 'Streaken håller på att brytas', N.streak !== false)}
      ${pa('in-n-tillbaka', 'Påminnelse när du varit borta', N.tillbaka !== false)}${pa('in-n-vanner', 'Vänner som kör', N.vanner !== false)}</div>` : ''}
    <div class="instlista">
      <button class="chk" id="in-sprak"><span>🌍</span>${esc(namn)}</button>
      ${k('in-guide', '📖', 'Visa guiden igen')}
      ${gc ? k('in-topp', '🏆', 'Topplistor') + k('in-pres', '🎖', 'Prestationer') : ''}
      ${IS_APP ? k('in-betyg', '⭐', 'Betygsätt spelet') : ''}
      ${k('in-fler', '🎮', 'Fler spel')}
      ${kanKopa() ? k('in-ater', '♻️', 'ÅTERSTÄLL KÖP') : ''}
      ${k('in-integ', '🔒', 'Integritet')}
      ${X.lab ? k('in-lab', '🔧', 'Motorlabbet') : ''}
    </div>
    <p class="lsub" id="in-msg"></p>`;
  const body = el.querySelector('.abody');
  body.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'in-sprak') { stang('instpop'); visaSprak(); }
    if (b.id === 'in-guide') { stang('instpop'); startaGuide({ pek: PEK }); }
    if (b.id === 'in-topp') gcShow('leaderboards');
    if (b.id === 'in-pres') gcShow('achievements');
    if (b.id === 'in-betyg') betygsatt();
    if (b.id === 'in-fler') { stang('instpop'); visaFlerSpel(); }
    if (b.id === 'in-musik') { stang('instpop'); X.musik?.(); }
    if (b.id === 'in-styr') { stang('instpop'); X.styrning?.(); }
    if (b.id === 'in-lab') { stang('instpop'); X.lab?.(); }
    if (b.id === 'in-integ') oppnaLank('https://8bitcat.github.io/knuffrakan/privacy.html');
    if (b.id === 'in-ater') {
      const m = body.querySelector('#in-msg'); m.textContent = t('Återställer…');
      const n = await aterstall(); m.textContent = n === 'fel' ? t('Något gick fel.') : t('{n} köp återställda.', { n: n || 0 });
      X.efterKop?.();
    }
  };
  body.oninput = (e) => {
    const id = e.target.id, v = +e.target.value / 100;
    if (id === 'in-ljudvol') A?.setVol?.(v);
    if (id === 'in-musvol') { M?.setVol?.(v); const mv = $('mvol'); if (mv) { mv.value = e.target.value; const mvv = $('mvolv'); if (mvv) mvv.textContent = e.target.value + ' %'; } }
  };
  body.onchange = (e) => {
    const id = e.target.id, on = e.target.checked;
    if (id === 'in-ljudpa') { A?.setMuted?.(!on); X.syncMute?.(); }
    if (id === 'in-snabb') { try { localStorage.setItem('knuff_snabb', on ? '1' : '0'); } catch { /* ok */ } X.snabbAndrad?.(); }
    const nk = id.startsWith('in-n-') ? id.slice(5) : null;
    if (nk) {
      if (nk === 'vanner') vanPush(on); else { P().notis[nk] = on; spara(); }
    }
  };
  oppna('instpop');
  if (fokus === 'ljud') setTimeout(() => body.querySelector('#in-ljuddel')?.scrollIntoView({ block: 'start' }), 0);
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

export function initMer(o = {}) {
  PEK = !!o.pek; X = o;   // o har getters (ljudet och musiken skapas senare i js/main.js boot)
  const lb = $('langbtn');
  if (lb) { const kod = lb.querySelector('.lkod'); if (kod) kod.textContent = LANG.toUpperCase(); lb.onclick = visaSprak; }
  const sb = $('setbtn'); if (sb) sb.onclick = () => visaInstallningar();
}
