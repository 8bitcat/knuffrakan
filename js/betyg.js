// ⭐ BETYGSFRÅGAN (Backstreet Racing / Crash Racing 1.1, grundregel 8). Apples egen ruta (SKStoreReviewController via
// @capacitor-community/in-app-review) visas bara i ett glatt ögonblick: vunnet lopp, plats 1–3 i ett Grand Prix eller
// en upplåsning (js/appui.js efterRace, garaget), aldrig mitt i ett lopp eller efter en förlust. Aldrig för en helt ny
// spelare (tre glada ögonblick först), högst var 120:e dag, och Apple själv visar rutan högst tre gånger om året.
// På webben och i 1.0 (utan tillägget) händer ingenting. Kopierad från Kurvkungen (som har den från Mobilfabriken).
const NYCKEL = 'knuff_betyg';   // { senast: ms, n: antal frågor, glada: antal glada ögonblick, orsak }
export const DAGAR = 120;
const las = () => { try { const v = JSON.parse(localStorage.getItem(NYCKEL) || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; } };
const spara = (v) => { try { localStorage.setItem(NYCKEL, JSON.stringify(v)); } catch { /* ok */ } };
const plugin = () => { try { const C = window.Capacitor; return C?.isNativePlatform?.() ? C.Plugins?.InAppReview || null : null; } catch { return null; } };
export const betygLage = () => las();   // (testerna)

// BETYGSÄTT-knappen i menyn (2026-12-12, TRE-REGLER-BRIEF): öppnar appens sida i App Store direkt på «Skriv ett omdöme».
// Knappen visar aldrig Apples ruta (den får bara komma i ett glatt ögonblick, se betygOgonblick nedan).
export const betygsattLank = () => 'https://apps.apple.com/app/id6845650949?action=write-review';
export function betygsatt() {
  try { (window.__flerspelTest || ((u) => window.open(u, '_blank', 'noopener')))(betygsattLank()); } catch { /* ok */ }
}

// Ett glatt ögonblick: räknas alltid och frågar Apple om rutan när villkoren är uppfyllda. Svarar true om frågan ställdes.
//   ny: true när spelaren är helt ny (t.ex. första lanseringen) – då frågas aldrig, hur glad stunden än är
export function betygOgonblick(orsak, { ny = false, fordrojning = 2200 } = {}) {
  if (typeof window === 'undefined') return false;
  const s = las();
  s.glada = (s.glada | 0) + 1;
  spara(s);
  const P = plugin() || window.__betygTest || null;   // (__betygTest: testerna)
  if (!P?.requestReview) return false;
  if (ny && s.glada < 3) return false;                                       // inte för en helt ny spelare
  if (s.senast && Date.now() - s.senast < DAGAR * 864e5) return false;       // högst var 120:e dag
  s.senast = Date.now(); s.n = (s.n | 0) + 1; s.orsak = String(orsak || '').slice(0, 12);
  spara(s);
  globalThis.stats8?.h('betyg_fragad');   // 📊 statistiken
  setTimeout(() => { try { P.requestReview()?.catch?.(() => {}); } catch { /* ok */ } }, fordrojning);
  return true;
}
