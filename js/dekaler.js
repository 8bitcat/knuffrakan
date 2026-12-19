// Klistermärken och samlingar (rapporten 19 dec, s7). Fyra samlingar om sex märken (js/dekaltab.js).
// Vinst eller pallplats ger alltid ett märke, andra lopp ger ett ibland, och alla tre dagens uppdrag ger ett.
// Märket väljs helst bland dem man saknar, så att en samling går att fylla på ett par veckor. En dubblett blir 100 KR.
// En hel samling ger samlingens egen lack (prog.js LACKER). Det valda märket sitter på bilens sidor (spec.dekal,
// ritas i livery.js) och syns för alla i loppet.
import { P, spara, geKr, geLack, LACKER, fmtKr } from './prog.js?v=50';
import { panel, oppna } from './appui.js?v=50';
import { t } from './i18n.js?v=50';
import { SAMLINGAR, DEKAL } from './dekaltab.js?v=50';

export const DUBBLETT_KR = 100;
const st = () => { const s = P(); s.dekaler ||= {}; return s; };
export const harDekal = (id) => (st().dekaler[id] || 0) > 0;
export const agdaDekaler = () => Object.keys(DEKAL).filter(harDekal);
const samlingKlar = (S) => S.dekaler.every(([id]) => harDekal(id));
export const antalI = (S) => S.dekaler.filter(([id]) => harDekal(id)).length;

// ett nytt märke: returnerar { id, e, ny, kr, samling, klar } för toasten (eller null)
export function geDekal(rnd = Math.random) {
  const s = st(), alla = Object.keys(DEKAL), saknas = alla.filter((id) => !harDekal(id));
  const id = saknas.length && rnd() < 0.6 ? saknas[Math.floor(rnd() * saknas.length)] : alla[Math.floor(rnd() * alla.length)];
  const ny = !harDekal(id);
  s.dekaler[id] = (s.dekaler[id] || 0) + 1;
  let kr = 0;
  if (!ny) { kr = DUBBLETT_KR; geKr(kr); }
  const S = SAMLINGAR.find((x) => x.id === DEKAL[id].samling);
  let klar = false;
  if (ny && samlingKlar(S)) { klar = geLack(S.lack); try { window.stats8?.h('dekal_samling_klar', { plats: S.id }); } catch { /* ok */ } }
  spara();
  return { id, e: DEKAL[id].e, ny, kr, samling: S, klar };
}
// efter ett lopp: vinst eller pall ger alltid ett märke, annars 35 %
export function dekalEfterLopp(plats) {
  if (plats <= 3 || Math.random() < 0.35) return geDekal();
  return null;
}
export function dekalToast(r, toast) {
  if (!r) return;
  if (r.ny) toast(t('🏷️ Nytt klistermärke {e}! {n}/6 i {s}', { e: r.e, n: antalI(r.samling), s: t(r.samling.namn) }), 'good');
  else toast(t('🏷️ {e} igen: dubbletten blir {kr} KR', { e: r.e, kr: fmtKr(r.kr) }), 'good');
  if (r.klar) setTimeout(() => toast(t('🎨 Samlingen {s} är klar! Du fick {l}', { s: t(r.samling.namn), l: t(LACKER[r.samling.lack].namn) }), 'good'), 1800);
}

// samlingarna (från garaget): vilka märken man har, vad som fattas och lacken man får
export function visaSamlingar({ valj, vald }) {
  const el = panel('dekpop', '🏷️ KLISTERMÄRKEN');
  const rita = () => {
    el.querySelector('.abody').innerHTML = `<p class="lsub">${t('Vinst och pallplats ger alltid ett klistermärke, andra lopp ibland. En hel samling ger en lack som bara finns här. Tryck på ett märke för att sätta det på bilen.')}</p>`
      + SAMLINGAR.map((S) => {
        const n = antalI(S), L = LACKER[S.lack], klar = n === 6;
        return `<div class="dsaml${klar ? ' klar' : ''}"><div class="dsamlh"><b>${t(S.namn)}</b><span>${n}/6</span></div>
          <div class="dekrad">${S.dekaler.map(([id, e]) => harDekal(id) ? `<button class="dek${vald() === id ? ' on' : ''}" data-dek="${id}">${e}${st().dekaler[id] > 1 ? `<i>×${st().dekaler[id]}</i>` : ''}</button>` : '<span class="dek tom">?</span>').join('')}</div>
          <div class="dlack"><span class="sw" style="background:linear-gradient(135deg,${L.farger[0]} 50%,${L.farger[1]} 50%)"></span>${klar ? '✓ ' + t(L.namn) : t('Hela samlingen: {l}', { l: t(L.namn) })}</div></div>`;
      }).join('')
      + (vald() ? `<div class="dknappar"><button class="small" data-dek="">${t('Ta bort märket från bilen')}</button></div>` : '');
  };
  rita();
  el.querySelector('.abody').onclick = (e) => {
    const b = e.target.closest('[data-dek]'); if (!b) return;
    valj(b.dataset.dek || null); rita();
  };
  oppna('dekpop');
  el.scrollTop = 0; el.querySelector('.abody').scrollTop = 0;   // (öppnas alltid från toppen)
}
