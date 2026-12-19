// Veckoligan (rapporten 19 dec, s5): onlinelopp ger poäng i en veckoliga med fyra divisioner (Brons, Silver, Guld, Diamant).
// Poängen räknas här och skickas till servern (/liga/lopp, kläms där till 0–60). Söndag 24:00 flyttas översta 20 % upp och
// nedersta 20 % ner, och belöningen kommer i brevlådan. Bara lopp med minst en annan människa räknas, så att man inte kan
// fylla på mot bottar i ett eget rum.
import { t } from './i18n.js?v=48';
import { fmtKr } from './prog.js?v=48';
import { panel, oppna } from './appui.js?v=48';
import * as VN from './vanner.js?v=48';

export const DIV = ['Brons', 'Silver', 'Guld', 'Diamant'];
const DIVIKON = ['🥉', '🥈', '🥇', '💎'];
export const L = { lage: null };

export const ligaPoang = (plats, kos) => Math.max(0, 21 - plats) + 2 * (kos || 0) + (plats === 1 ? 5 : 0);
// automatiska tester (rumstesterna kör riktiga onlinelopp) hamnar aldrig i den riktiga ligan, utom med ?liga=1 och falsk server
const test = () => { try { return !!navigator.webdriver && !/[?&]liga=1/.test(location.search); } catch { return false; } };
export const raknas = (game) => !test() && !!game.net && game.cars.filter((c) => game.isHuman(c)).length >= 2;

// efter ett onlinelopp: skicka poängen och ge tillbaka raden till resultatet (null om servern inte svarar)
export async function ligaEfterLopp(plats, kos) {
  const p = ligaPoang(plats, kos);
  const j = await VN.ligaLopp(p);
  if (!j?.liga) return null;
  L.lage = j.liga;
  return { fick: j.fick, ...j.liga };
}
export function ligaRad(r) {
  const zon = zonFor(r);
  return `<div class="kres lres"><div class="kresh"><b>🏆 ${t('VECKOLIGAN')}</b><span>${DIVIKON[r.div]} ${t(DIV[r.div])}</span></div>
    <div class="kresr"><span class="dpoang">+${r.fick}</span><span class="lplats">${t('Plats {p} av {n}', { p: r.plats, n: r.antal })}</span></div>
    <small>${zon === 'upp' ? '⬆️ ' + t('Du ligger i uppflyttningszonen!') : zon === 'ner' ? '⬇️ ' + t('Du ligger i nedflyttningszonen') : t('{p} poäng den här veckan', { p: fmtKr(r.poang) })}</small></div>`;
}
function zonFor(l) {
  if (!l || !l.plats) return '';
  if (l.upp && l.plats <= l.upp && l.div < DIV.length - 1) return 'upp';
  if (l.ner && l.plats > l.antal - l.ner && l.div > 0) return 'ner';
  return '';
}

export async function visaLiga() {
  const el = panel('ligapop', '🏆 VECKOLIGAN');
  const body = el.querySelector('.abody');
  const rita = (l) => {
    if (!l) { body.innerHTML = `<p class="lsub">${t('Ligan kunde inte hämtas. Kolla att du är uppkopplad.')}</p>`; return; }
    const zonRad = (i) => (l.upp && i < l.upp && l.div < DIV.length - 1 ? 'upp' : l.ner && i >= l.antal - l.ner && l.div > 0 ? 'ner' : '');
    const rader = (l.lista || []).map((x, i) => `<div class="lrad ${zonRad(i)}${x.jag ? ' jag' : ''}"><span class="lnr">${i + 1}</span><span class="lnamn">${esc(x.namn)}</span><span class="lp">${fmtKr(x.poang)}</span></div>`).join('');
    const egen = l.plats > (l.lista || []).length ? `<div class="lrad jag ${zonFor(l)}"><span class="lnr">${l.plats}</span><span class="lnamn">${t('Du')}</span><span class="lp">${fmtKr(l.poang)}</span></div>` : '';
    const forra = l.forra ? `<p class="lforra">${l.forra.utfall > 0 ? '⬆️ ' + t('Förra veckan: plats {p}, du flyttades upp!', { p: l.forra.plats }) : l.forra.utfall < 0 ? '⬇️ ' + t('Förra veckan: plats {p}, du flyttades ner.', { p: l.forra.plats }) : t('Förra veckan: plats {p}.', { p: l.forra.plats })}${l.forra.kr ? ` <em>+${fmtKr(l.forra.kr)} KR</em>` : ''}</p>` : '';
    body.innerHTML = `
      <div class="ldiv"><span class="ldivik">${DIVIKON[l.div]}</span><div><b>${t('Division')} ${t(DIV[l.div])}</b>
        <small>${t('{d} dagar kvar', { d: l.dagarKvar })} · ${l.lopp ? t('{p} poäng på {n} lopp', { p: fmtKr(l.poang), n: l.lopp }) : t('Inga lopp än den här veckan')}</small></div></div>
      ${forra}
      ${rader || egen ? `<div class="llista">${rader}${egen}</div>` : `<p class="lsub">${t('Ingen i din division har kört än. Kör ett onlinelopp och ta ledningen!')}</p>`}
      <p class="lsub">${t('Varje onlinelopp ger poäng: placering, vrak och vinst. Söndag kväll flyttas de bästa upp och de sämsta ner, och belöningen kommer i brevlådan.')}</p>
      <p class="lzon"><span class="upp">⬆️ ${t('upp')}</span><span class="ner">⬇️ ${t('ner')}</span></p>`;
  };
  rita(L.lage);
  if (!L.lage) body.innerHTML = `<p class="lsub">${t('Hämtar ligan…')}</p>`;
  oppna('ligapop');
  const j = await VN.liga();
  if (j?.liga) L.lage = j.liga;
  if (el.isConnected) rita(L.lage);
}
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
