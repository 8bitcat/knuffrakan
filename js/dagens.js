// Dagens (rapporten 19 dec, s3): tre uppdrag om dagen och dagens utmaning.
// Uppdragen väljs ur en lista med datumet som frö (alla får samma), ger 300–500 KR var och 1 000 KR när alla tre är klara.
// Utmaningen är ett lopp mot bottarna på dagens bana med dagens regel. Poängen = placering + vrak (+ regelns bonus),
// bästa resultatet för dagen skickas till Game Center-topplistan «dagens» (återkommande, nollas vid midnatt).
// Första utmaningen varje dag ger 500 KR. main.js startar loppet (startaDagens) och skickar resultaten hit.
import { P, spara, geKr, fmtKr } from './prog.js?v=49';
import { panel, oppna, stang } from './appui.js?v=49';
import { t } from './i18n.js?v=49';
import { idag } from './handelse.js?v=49';
import { TRACKS } from './track.js?v=49';
import { gcScore } from './gamecenter.js?v=49';

const POOL = [
  { id: 'lopp3', text: 'Kör {n} lopp', n: 3, kr: 300 },
  { id: 'vrak5', text: 'Krossa {n} bilar', n: 5, kr: 400 },
  { id: 'topp3', text: 'Sluta topp 3 i ett lopp', n: 1, kr: 400 },
  { id: 'vinst', text: 'Vinn ett lopp', n: 1, kr: 500 },
  { id: 'topp5x2', text: 'Sluta topp 5 i {n} lopp', n: 2, kr: 400 },
  { id: 'vrak3en', text: 'Krossa 3 bilar i ett och samma lopp', n: 1, kr: 500 },
  { id: 'online', text: 'Kör ett lopp online', n: 1, kr: 300 },
  { id: 'karriar', text: 'Kör ett lopp i karriären', n: 1, kr: 300 },
  { id: 'utmaning', text: 'Kör dagens utmaning', n: 1, kr: 300 },
];
export const ALLA_KR = 1000, UTM_KR = 500;
export const REGLER = [
  { id: 'skada', namn: 'DUBBEL SKADA', text: 'Alla bilar tar dubbel skada. Varje vrak du orsakar ger 150 poäng.', vrak: 150 },
  { id: 'vrak', namn: 'VRAKJAKT', text: 'Bara vraken räknas: 200 poäng för varje bil du krossar.', vrak: 200, plats: 0 },
  { id: 'pall', namn: 'PALLPLATS', text: 'Sluta så högt du kan. 1:a ger 1 000 poäng och pallen 300 extra.', vrak: 40, pall: 300 },
];

// samma slump för alla på samma dag
function fro(dag) { let h = 2166136261; for (const c of dag) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296; }
export function dagensUtmaning(dag = idag()) {
  const r = fro('utm' + dag);
  const n = Math.floor(Date.parse(dag) / 864e5);
  return { regel: REGLER[n % REGLER.length], bana: TRACKS[Math.floor(r() * TRACKS.length)].id };
}
function st() {
  const s = P(), dag = idag();
  if (!s.dagens || s.dagens.dag !== dag) {
    const r = fro(dag), val = [], pool = POOL.slice();
    while (val.length < 3) val.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
    s.dagens = { dag, u: val.map((u) => ({ id: u.id, n: 0, klar: false })), alla: false, utm: { bast: 0, kr: false, lopp: 0 } };
  }
  return s.dagens;
}
const def = (id) => POOL.find((u) => u.id === id);
export const uppdragText = (id) => { const u = def(id); return t(u.text, { n: u.n }); };

// efter varje lopp: räkna upp uppdragen; returnerar vad som blev klart (för toasten)
export function dagensEfterRace({ plats, vrak = 0, online = false, karriar = false, utmaning = false }) {
  const d = st(), klara = [];
  for (const u of d.u) {
    if (u.klar) continue;
    const D = def(u.id);
    const steg = u.id === 'lopp3' ? 1 : u.id === 'vrak5' ? vrak : u.id === 'topp3' ? +(plats <= 3) : u.id === 'vinst' ? +(plats === 1)
      : u.id === 'topp5x2' ? +(plats <= 5) : u.id === 'vrak3en' ? +(vrak >= 3) : u.id === 'online' ? +online : u.id === 'karriar' ? +karriar : u.id === 'utmaning' ? +utmaning : 0;
    u.n = Math.min(D.n, u.n + steg);
    if (u.n >= D.n) { u.klar = true; geKr(D.kr); klara.push({ text: uppdragText(u.id), kr: D.kr }); }
  }
  let alla = false;
  if (!d.alla && d.u.every((u) => u.klar)) { d.alla = true; alla = true; geKr(ALLA_KR); }
  spara();
  return { klara, alla };
}

// dagens utmaning: poängen och belöningen
export function utmaningResultat(plats, vrak) {
  const d = st(), { regel } = dagensUtmaning();
  const platsP = regel.plats === 0 ? 0 : Math.max(0, 1000 - (plats - 1) * 50);
  const poang = platsP + vrak * regel.vrak + (regel.pall && plats <= 3 ? regel.pall : 0);
  const rekord = poang > d.utm.bast;
  if (rekord) d.utm.bast = poang;
  d.utm.lopp++;
  let kr = 0;
  if (!d.utm.kr) { d.utm.kr = true; kr = UTM_KR; geKr(kr); }
  spara();
  if (rekord && poang > 0) gcScore('dagens', d.utm.bast);
  return { poang, bast: d.utm.bast, rekord, kr };
}
export function utmaningRad(r) {
  const { regel } = dagensUtmaning();
  return `<div class="kres"><div class="kresh"><b>📅 ${t('DAGENS UTMANING')}</b><span>${t(regel.namn)}</span></div>
    <div class="kresr"><span class="dpoang">${fmtKr(r.poang)} ${t('poäng')}</span>${r.kr ? `<em>+${fmtKr(r.kr)} KR</em>` : ''}</div>
    <small>${r.rekord ? '🏅 ' + t('Nytt dagsrekord!') : t('Dagens bästa: {p} poäng', { p: fmtKr(r.bast) })}</small></div>`;
}

// något att hämta eller göra i dag (pricken på knappen)
export const dagensPrick = () => { const d = st(); return !d.utm.lopp || d.u.some((u) => !u.klar); };

export function visaDagens({ starta, topplista, liga }) {
  const el = panel('dagpop', '📅 DAGENS');
  const d = st(), { regel, bana } = dagensUtmaning();
  const tr = TRACKS.find((x) => x.id === bana);
  const rad = (u) => { const D = def(u.id); return `<div class="drad${u.klar ? ' klar' : ''}"><span class="dbock">${u.klar ? '✓' : ''}</span>
    <span class="dtxt">${uppdragText(u.id)}<i style="--p:${Math.round((u.n / D.n) * 100)}%"></i></span><span class="dkr">${u.klar ? t('Klart') : `${u.n}/${D.n} · +${fmtKr(D.kr)} KR`}</span></div>`; };
  el.querySelector('.abody').innerHTML = `
    <div class="dutm"><div class="dutmh"><b>🏁 ${t('DAGENS UTMANING')}</b><span>${t(regel.namn)}</span></div>
      <p>${t(regel.text)}</p>
      <p class="dbana">${t('Bana:')} <b>${t(tr?.namn || bana)}</b> · ${d.utm.bast ? t('Ditt bästa i dag: {p} poäng', { p: fmtKr(d.utm.bast) }) : t('Första försöket i dag ger {kr} KR', { kr: fmtKr(UTM_KR) })}</p>
      <div class="dknappar"><button class="big" id="dkor">${t('KÖR UTMANINGEN')}</button>${topplista ? `<button class="small" id="dtopp">🏆 ${t('Topplistan')}</button>` : ''}</div></div>
    <div class="dupph"><b>📋 ${t('DAGENS UPPDRAG')}</b><span>${d.alla ? '✓ ' + t('Alla klara!') : t('Alla tre: +{kr} KR', { kr: fmtKr(ALLA_KR) })}</span></div>
    ${d.u.map(rad).join('')}
    ${liga ? `<button class="dliga" id="dliga">🏆 ${t('VECKOLIGAN')}<small>${t('Onlinelopp ger poäng · nya divisioner varje måndag')}</small></button>` : ''}
    <p class="lsub">${t('Nya uppdrag och en ny utmaning varje dag vid midnatt.')}</p>`;
  el.querySelector('.abody').onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'dkor') { stang('dagpop'); starta(dagensUtmaning()); }
    if (b.id === 'dtopp') topplista();
    if (b.id === 'dliga') liga();
  };
  oppna('dagpop');
}
