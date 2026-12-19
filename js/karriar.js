// Karriären (rapporten 19 dec, s2): fem cuper med fyra lopp var mot bottarna, från bakgården till arenan.
// Upp till 3 stjärnor per lopp (1:a = 3, topp 3 = 2, topp 10 = 1). Bästa resultatet per lopp sparas.
// Nästa cup låses upp med 6 stjärnor i cupen före. Varje ny stjärna ger 250 KR, en hel cup första gången ger cupens pris.
// main.js startar loppen (startaKarriar) och går vidare (nastaKarriar); här finns data, poäng och panelen.
import { P, spara, geKr, fmtKr } from './prog.js?v=49';
import { panel, oppna, stang } from './appui.js?v=49';
import { t } from './i18n.js?v=49';

export const CUPER = [
  { id: 'bakgard', namn: 'BAKGÅRDSCUPEN', ikon: '🛢️', banor: ['hoppbacken', 'host', 'strand', 'snoberget'], bottar: 0.45, kr: 1500 },
  { id: 'gatan', namn: 'GATUCUPEN', ikon: '🌃', banor: ['stad', 'godis', 'spoke', 'neon'], bottar: 0.7, kr: 2500 },
  { id: 'heta', namn: 'HETA CUPEN', ikon: '🌋', banor: ['vulkan', 'oken', 'djungel', 'strand'], bottar: 0.9, kr: 4000 },
  { id: 'kalla', namn: 'KALLA CUPEN', ikon: '❄️', banor: ['is', 'mane', 'snoberget', 'hoppbacken'], bottar: 1.05, kr: 6000 },
  { id: 'arena', namn: 'ARENAMÄSTERSKAPET', ikon: '🏟️', banor: ['neon', 'vulkan', 'stad', 'is'], bottar: 1.25, kr: 10000 },
];
export const STJ_KR = 250, LAS_UPP = 6;
export const stjarnorFor = (plats) => (plats === 1 ? 3 : plats <= 3 ? 2 : plats <= 10 ? 1 : 0);

function data() {
  const s = P();
  s.karriar ||= {};
  for (const c of CUPER) s.karriar[c.id] ||= { stj: [0, 0, 0, 0], klar: false };
  return s.karriar;
}
export const cupStj = (id) => data()[id].stj.reduce((a, b) => a + b, 0);
export const totalStj = () => CUPER.reduce((a, c) => a + cupStj(c.id), 0);
export const upplast = (i) => i === 0 || cupStj(CUPER[i - 1].id) >= LAS_UPP;
// första cupen som går att köra och inte har alla stjärnor (den «tydliga nästa cupen»)
export const nastaCup = () => {
  let bast = 0;
  CUPER.forEach((c, i) => { if (upplast(i) && cupStj(c.id) < 12) bast = bast || i + 1; });
  return (bast || 1) - 1;
};

// efter ett lopp i karriären: spara stjärnorna, ge KR för nya stjärnor och cupens pris första gången den körts klart
export function karriarResultat(k, plats) {
  const c = CUPER[k.cup], d = data()[c.id];
  const stj = stjarnorFor(plats), fore = d.stj[k.idx];
  const nya = Math.max(0, stj - fore);
  if (nya) d.stj[k.idx] = stj;
  let kr = nya * STJ_KR, cupKlar = false, cupKr = 0;
  const sista = k.idx === c.banor.length - 1;
  if (sista && !d.klar) { d.klar = true; cupKlar = true; cupKr = c.kr; kr += c.kr; }
  const varLast = k.cup + 1 < CUPER.length && !k.uppTidigare;
  const nyUpplast = varLast && upplast(k.cup + 1);
  if (nyUpplast) k.uppTidigare = true;
  if (kr) geKr(kr); else spara();
  k.res = { stj, nya, kr, cupKlar, cupKr, sista, nyUpplast };
  return k.res;
}

const stjHtml = (n, max = 3) => `<span class="kstj">${'★'.repeat(n)}<i>${'★'.repeat(max - n)}</i></span>`;

// raden överst i resultatet
export function karriarRad(k) {
  const c = CUPER[k.cup], r = k.res; if (!r) return '';
  const nasta = r.sista ? '' : t('Nästa: lopp {a} av {b}', { a: k.idx + 2, b: c.banor.length });
  return `<div class="kres"><div class="kresh"><b>${c.ikon} ${t(c.namn)}</b><span>${t('Lopp {a} av {b}', { a: k.idx + 1, b: c.banor.length })}</span></div>
    <div class="kresr">${stjHtml(r.stj)}${r.nya ? `<em>+${fmtKr(r.nya * STJ_KR)} KR</em>` : ''}</div>
    ${r.cupKlar ? `<div class="kresk">🏆 ${t('Cupen klar! +{kr} KR', { kr: fmtKr(r.cupKr) })}</div>` : ''}
    ${r.nyUpplast ? `<div class="kresk">🔓 ${t('{c} är upplåst!', { c: t(CUPER[k.cup + 1].namn) })}</div>` : ''}
    <small>${r.sista ? t('{n} av 12 stjärnor i cupen', { n: cupStj(c.id) }) : nasta}</small></div>`;
}

// panelen: cuperna med stjärnor, lås och vad som krävs; ett tryck på en cup startar den (startar på första loppet)
export function visaKarriar(starta) {
  const el = panel('karrpop', '🏆 KARRIÄR');
  const body = el.querySelector('.abody');
  const nx = nastaCup();
  body.innerHTML = `<p class="lsub">${t('Fem cuper med fyra lopp mot bottarna. 1:a = ★★★, topp 3 = ★★, topp 10 = ★. Varje ny stjärna ger {kr} KR.', { kr: STJ_KR })}</p>
    <div class="kstot">★ ${totalStj()} / ${CUPER.length * 12}</div>
    <div class="klist">${CUPER.map((c, i) => {
      const d = data()[c.id], las = !upplast(i);
      return `<button class="kcup${las ? ' las' : ''}${i === nx ? ' nasta' : ''}" data-cup="${i}" ${las ? 'disabled' : ''}>
        <span class="kik">${las ? '🔒' : c.ikon}</span>
        <span class="kmid"><b>${t(c.namn)}</b><small>${las ? t('Samla {n} ★ i {c}', { n: LAS_UPP, c: t(CUPER[i - 1].namn) }) : d.stj.map((n) => stjHtml(n)).join(' ')}</small></span>
        <span class="kpris">${las ? '' : d.klar ? `${cupStj(c.id)}/12 ★` : `🏆 ${fmtKr(c.kr)} KR`}</span>
        ${i === nx && !las ? `<span class="knx">${t('KÖR')}</span>` : ''}</button>`;
    }).join('')}</div>`;
  body.onclick = (e) => {
    const b = e.target.closest('[data-cup]'); if (!b || b.disabled) return;
    stang('karrpop');
    starta(+b.dataset.cup);
  };
  oppna('karrpop');
}

// cupens bottar: aggressionen skalas per cup (första cupen är snäll, arenan hård)
export function stallBottar(game, cup) {
  const f = CUPER[cup]?.bottar ?? 1;
  for (const c of game.cars) if (c.brain && !c.isPlayer) { c.brain.aggr0 ??= c.brain.aggr; c.brain.aggr = Math.min(1, c.brain.aggr0 * f); }
}
export function aterstallBottar(game) {
  for (const c of game.cars) if (c.brain && c.brain.aggr0 != null) { c.brain.aggr = c.brain.aggr0; delete c.brain.aggr0; }
}
