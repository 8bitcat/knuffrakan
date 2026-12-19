// 📖 GUIDEN första gången spelet startas (grundregel 1c, Carl 2026-12-15: «bättre att göra för att ta dig framåt i
// tutorialen»). Varje steg som pekar på en knapp går vidare först när spelaren trycker på just den knappen – det finns
// ingen «Nästa» där. Resten av skärmen är nedtonad och tar inte emot tryck, knappen lyser och har en pil.
// Steg som bara förklarar något har «Nästa». «Hoppa över» finns alltid, och guiden öppnas igen under ⚙️ (js/mer.js).
//
// Visas av sig själv för en ny spelare (inga lopp körda, guiden inte klar). Befintliga spelare får den inte påtvingad.
// Ordning (6 steg): välkommen + GARAGE → ett fordon → KLAR → SPELA → STARTA RACE (lobbyn) → (ute på banan) GAS + styra + vapen/special/R.
// På datorn (ingen pekskärm) förklaras tangenterna i stället för GAS och styrningen.
// Statistik (js/stats8.js): guide_start, guide_klar, guide_hoppad.
import { t, brand } from './i18n.js?v=44';

const NYCKEL = 'knuff_guide';
const $ = (s) => document.querySelector(s);
const st8 = (h) => { try { window.stats8?.h(h); } catch { /* ok */ } };
const synlig = (el) => { if (!el || el.closest('.hidden')) return false; const r = el.getBoundingClientRect(); return r.width > 4 && r.height > 4 && getComputedStyle(el).visibility !== 'hidden'; };

// stegen: mal = knappen som ska tryckas (då går guiden vidare av trycket), annars «Nästa»
// Högst 6 steg (grundregel 1c: 3–6 korta steg). Texterna är de redan översatta meningarna, ihopslagna två och två.
function steg(pek) {
  const valkommen = () => t('Välkommen till {spel}! 20 bilar kör ihop – och ju längre bak du ligger, desto fortare går du. Knuffa dig fram till täten!', { spel: brand().title });
  const vapen = () => t(pek ? 'Kör genom ?-lådorna och tryck på VAPEN. Fordonets specialknapp ger en egen förmåga. Fastnar du: tryck på R.' : 'Kör genom ?-lådorna och tryck F för vapnet. E är fordonets specialförmåga. Fastnar du: tryck R.');
  const s = [
    { mal: '#garagebtn', text: () => valkommen() + ' ' + t('Tryck på GARAGE – där väljer du fordon och färger.') },
    { mal: '#gkind [data-kind="bus"]', text: () => t('Tryck på Skolbussen – den knuffar undan nästan allt. Fler fordon låser du upp för KR som du tjänar i loppen.'), vanta: '#garage:not(.hidden)' },
    { mal: '#gdone', text: () => t('Snyggt! Tryck på KLAR.') },
    { mal: '#play', text: () => t('Tryck på SPELA – du kör direkt mot alla som är online, och bottar fyller ut fältet.') },
  ];
  // STARTA RACE i lobbyn (rapporten 19 dec, u3: förut lyste GAS medan lobbyn täckte skärmen). Steget hoppas över
  // om lobbyn inte visas: loppet startade av sig självt, spelaren är gäst (bara värden har knappen) eller kör solo.
  s.push({ mal: '#lstart', vanta: '#lobby:not(.hidden)', text: () => t('Tryck på STARTA RACE – eller vänta, loppet startar av sig självt.'),
    forbi: () => !!$('#hud:not(.hidden) #lobby.hidden') || !!$('#lobby:not(.hidden) #lstart.hidden') });
  // sista steget väntar tills spelaren står på banan (lobbyn borta, körknapparna framme)
  const paBanan = () => !!$('#hud:not(.hidden) #lobby.hidden') && (!pek || !!$('#touch:not(.hidden)'));
  if (pek) {
    s.push({ mal: '#tg', ner: true, text: () => t('Håll in GAS för att köra.') + ' ' + t('Dra med vänster tumme åt sidorna för att styra.') + ' ' + vapen(), vanta: paBanan, sist: true });
  } else {
    s.push({ text: () => t('W eller ↑ gasar, A och D styr, mellanslag är handbromsen.') + ' ' + vapen(), vanta: paBanan, sist: true });
  }
  return s;
}

let G = null;   // { steg, i, el, raf }
export const guideKlar = () => { try { return !!localStorage.getItem(NYCKEL); } catch { return true; } };

function bygg() {
  const el = document.createElement('div');
  el.id = 'guide';
  el.innerHTML = '<i class="gd gd-t"></i><i class="gd gd-b"></i><i class="gd gd-l"></i><i class="gd gd-r"></i><i class="gd-full"></i>'
    + '<div class="gring"></div><div class="gpil">👇</div>'
    + `<div class="gbub"><div class="gnr"></div><p class="gtxt"></p><div class="gknapp"><button class="small ghoppa">${t('Hoppa över')}</button><button class="big gnasta">${t('Nästa')}</button></div></div>`;
  el.querySelector('.ghoppa').onclick = (e) => { e.stopPropagation(); avsluta(false); };
  el.querySelector('.gnasta').onclick = (e) => { e.stopPropagation(); nasta(); };
  document.body.appendChild(el);
  return el;
}

function mal(sg) {
  if (!sg?.mal) return null;
  const el = $(sg.mal);
  return synlig(el) ? el : null;
}

// fånga trycket på målknappen (före spelets egna lyssnare: capture) – guiden går vidare, trycket går igenom
function fanga(e) {
  if (!G) return;
  const sg = G.steg[G.i], m = mal(sg);
  if (!m) return;
  // pekknapparna (GAS, styrytan) har inga egna träffytor – js/touch.js räknar ut knappen ur koordinaterna – så
  // trycket räknas på läget, inte bara på elementet
  const r = m.getBoundingClientRect(), inne = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
  // trycket gäller just det här steget (steg 5 kan också hoppas över av sig självt när lobbyn stängs: aldrig två steg på ett tryck)
  const i = G.i;
  if (inne || (e.target && m.contains(e.target))) setTimeout(() => { if (G && G.i === i) nasta(); }, sg.mal === '#tg' || sg.mal === '#tzone' ? 600 : 0);
}

function nasta() {
  if (!G) return;
  if (G.steg[G.i]?.sist) { avsluta(true); return; }
  G.i++;
  if (G.i >= G.steg.length) { avsluta(true); return; }
  rita(true);
}

function avsluta(klar) {
  if (!G) return;
  try { localStorage.setItem(NYCKEL, klar ? 'klar' : 'hoppad'); } catch { /* ok */ }
  st8(klar ? 'guide_klar' : 'guide_hoppad');
  cancelAnimationFrame(G.raf);
  document.removeEventListener('pointerdown', fanga, true);
  G.el.remove();
  G = null;
}

// positionerna räknas om varje bildruta (knappar flyttar sig när paneler öppnas och skrollas)
function rita(nytt) {
  if (!G) return;
  const sg = G.steg[G.i], el = G.el;
  if (sg.forbi?.()) { nasta(); return; }
  const vantar = sg.vanta && !(typeof sg.vanta === 'function' ? sg.vanta() : $(sg.vanta));
  const m = vantar ? null : mal(sg);
  const W = innerWidth, H = innerHeight;
  if (nytt) {
    el.querySelector('.gnr').textContent = `${G.i + 1} / ${G.steg.length}`;
    el.querySelector('.gtxt').textContent = sg.text();
    el.querySelector('.gnasta').textContent = sg.sist ? t('Kör!') : t('Nästa');
    m?.scrollIntoView?.({ block: 'center', inline: 'nearest' });
  }
  // ett pekande steg vars knapp inte syns än (panelen öppnas, racet laddas): ingen nedtoning, bara rutan
  if (m && !G.skrollad) { G.skrollad = true; m.scrollIntoView?.({ block: 'center', inline: 'nearest' }); }
  if (nytt) G.skrollad = !!m;
  const pekar = !!sg.mal, visa = !vantar && (!pekar || m);
  el.classList.toggle('vanta', !visa);
  el.querySelector('.gnasta').classList.toggle('hidden', pekar);
  el.classList.toggle('fri', !pekar);
  const [t1, b1, l1, r1] = el.querySelectorAll('.gd');
  const ring = el.querySelector('.gring'), pil = el.querySelector('.gpil'), bub = el.querySelector('.gbub');
  if (m) {
    const r = m.getBoundingClientRect(), p = 6;
    const x0 = Math.max(0, r.left - p), y0 = Math.max(0, r.top - p), x1 = Math.min(W, r.right + p), y1 = Math.min(H, r.bottom + p);
    Object.assign(t1.style, { left: '0px', top: '0px', width: W + 'px', height: y0 + 'px' });
    Object.assign(b1.style, { left: '0px', top: y1 + 'px', width: W + 'px', height: Math.max(0, H - y1) + 'px' });
    Object.assign(l1.style, { left: '0px', top: y0 + 'px', width: x0 + 'px', height: Math.max(0, y1 - y0) + 'px' });
    Object.assign(r1.style, { left: x1 + 'px', top: y0 + 'px', width: Math.max(0, W - x1) + 'px', height: Math.max(0, y1 - y0) + 'px' });
    Object.assign(ring.style, { left: x0 + 'px', top: y0 + 'px', width: (x1 - x0) + 'px', height: (y1 - y0) + 'px', display: 'block' });
    // pilen ovanför knappen (under den om knappen sitter högt upp)
    const upp = y0 < 70;
    pil.textContent = upp ? '👆' : '👇';
    Object.assign(pil.style, { left: ((x0 + x1) / 2 - 18) + 'px', top: (upp ? y1 + 4 : y0 - 44) + 'px', display: 'block' });
    // rutan: på den sida av skärmen där knappen inte är
    const bw = Math.min(360, W - 24), bh = bub.offsetHeight || 120;
    let bx = (x0 + x1) / 2 < W / 2 ? Math.min(W - bw - 12, x1 + 16) : Math.max(12, x0 - bw - 16);
    if (x1 - x0 > W * 0.45) bx = (W - bw) / 2;
    let by = Math.min(H - bh - 10, Math.max(10, (y0 + y1) / 2 - bh / 2));
    if (sg.ner) by = 10;
    if (bx < x1 && bx + bw > x0 && by < y1 && by + bh > y0) by = y0 > H / 2 ? Math.max(10, y0 - bh - 54) : Math.min(H - bh - 10, y1 + 50);
    Object.assign(bub.style, { left: bx + 'px', top: by + 'px', width: bw + 'px' });
  } else {
    for (const d of [t1, b1, l1, r1]) d.style.width = '0px';
    ring.style.display = 'none'; pil.style.display = 'none';
    const bw = Math.min(420, W - 24);
    Object.assign(bub.style, { left: ((W - bw) / 2) + 'px', top: Math.max(10, H / 2 - (bub.offsetHeight || 140) / 2) + 'px', width: bw + 'px' });
  }
  G.raf = requestAnimationFrame(() => rita(false));
}

// Starta guiden. auto = av sig själv vid start (bara nya spelare), annars från ⚙️ «Visa guiden igen».
export function startaGuide({ pek = false, auto = false, ny = true } = {}) {
  if (G) return;
  if (auto && (guideKlar() || !ny)) return;
  try { if (new URLSearchParams(location.search).has('auto') || (navigator.webdriver && !new URLSearchParams(location.search).has('guide'))) { if (auto) return; } } catch { /* ok */ }
  G = { steg: steg(pek), i: 0, el: bygg(), raf: 0 };
  document.addEventListener('pointerdown', fanga, true);
  st8('guide_start');
  rita(true);
}
export const guideAktiv = () => !!G;
