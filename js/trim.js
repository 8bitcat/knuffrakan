// Trimning (rapporten 19 dec, s4): motor, pansar och däck i 5 nivåer per fordon, köps för KR i garaget.
// Ger pengarna en användning när garaget är fullt. Nivåerna sparas per fordon (P().trim[kind]) och följer med
// bilens spec (spec.trim), så värden räknar dem också för gästerna online. Värden klämmer alltid till 0–5.
//   motor  +2 % toppfart och kraft per nivå (js/race.js)
//   pansar −5 % skada per nivå (js/game.js step, samma krok som dagens «Dubbel skada»)
//   däck   +3 % grepp per nivå (js/vehicle.js gripMul)
import { P, spara } from './prog.js?v=47';

export const TRIM = [
  { id: 'm', namn: 'MOTOR', ikon: '⚙️', text: '+2 % toppfart och kraft per nivå' },
  { id: 'p', namn: 'PANSAR', ikon: '🛡️', text: '−5 % skada per nivå' },
  { id: 'd', namn: 'DÄCK', ikon: '🛞', text: '+3 % grepp per nivå' },
];
export const TRIM_PRIS = [1500, 3000, 5000, 8000, 12000];
export const TRIM_MAX = 5;
const cl = (v) => Math.max(0, Math.min(TRIM_MAX, v | 0));
// utan allokering: anropas för varje bil i varje fysiksteg
export const fartMul = (car) => 1 + 0.02 * cl(car?.spec?.trim?.m);
export const skadaMul = (car) => 1 - 0.05 * cl(car?.spec?.trim?.p);
export const greppMul = (car) => 1 + 0.03 * cl(car?.spec?.trim?.d);

export const minTrim = (kind) => { const t = P().trim?.[kind] || {}; return { m: cl(t.m), p: cl(t.p), d: cl(t.d) }; };
export function kopTrim(kind, id) {
  const s = P();
  s.trim ||= {};
  const cur = (s.trim[kind] ||= { m: 0, p: 0, d: 0 });
  const lv = cl(cur[id]);
  if (lv >= TRIM_MAX) return 'max';
  const pris = TRIM_PRIS[lv];
  if (s.kr < pris) return 'kr';
  s.kr -= pris; cur[id] = lv + 1; spara();
  try { window.stats8?.h('trim_kopt', { plats: id + (lv + 1) }); } catch { /* ok */ }
  return 'ok';
}
