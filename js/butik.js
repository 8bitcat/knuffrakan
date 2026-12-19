// Köpen i App Store (StoreKit 2 via @capgo/native-purchases, samma plugin som Kurvkungen och Jupiter Incident).
// Produkterna skapas i App Store Connect med app/tools/asc-iap.mjs (USD, USA som basland). Engångsköpen går att
// återställa («ÅTERSTÄLL KÖP»); pengapåsarna är förbrukningsköp och bokförs per transaktions-id så att samma köp
// aldrig ger pengar två gånger. Webben har inga köp: där står «FINNS I APPEN». ?testkop=1 låtsas köpa (testerna).
import { P, spara, grantProduct, PRODUKTER } from './prog.js?v=45';

const PFX = 'io.eightbitcat.knuffrakan.';
export { PRODUKTER };
const forbrukning = (k) => !PRODUKTER[k]?.once;
const TEST = new URLSearchParams(location.search).has('testkop');
const plugg = () => { try { return window.Capacitor?.isNativePlatform?.() ? window.Capacitor.Plugins?.NativePurchases || null : null; } catch { return null; } };
export const kanKopa = () => !!plugg() || TEST;
const priser = {}, belopp = {}, valuta = {};
// statistik (js/stats8.js v2, grundregel G1): kop_start, kop (produkt, pris, valuta), kop_avbrutet, kop_fel, kop_vantar.
// Platsen kommer från senaste stats8.butik(plats) (visaButik i js/appui.js). Återställda köp räknas inte som köp.
const s8 = (f, ...a) => { try { window.stats8?.[f]?.(...a); } catch { /* ok */ } };
const kopt = (k) => s8('kop', k, belopp[k] ?? Number(PRODUKTER[k]?.usd?.replace(/[^0-9.]/g, '')), valuta[k] || 'USD');
export const prisText = (k) => priser[k] || PRODUKTER[k].usd;

// en transaktion från Apple → ge innehållet (en gång)
function bokfor(tx) {
  const id = String(tx?.productIdentifier || '');
  if (!id.startsWith(PFX)) return null;
  const k = id.slice(PFX.length);
  if (!PRODUKTER[k] || tx.revocationDate) return null;
  const s = P(), tid = String(tx.transactionId || tx.id || '');
  if (tid && s.tx.includes(tid)) return null;
  const ok = grantProduct(k);
  if (tid) { s.tx.push(tid); if (s.tx.length > 400) s.tx.splice(0, s.tx.length - 400); }
  spara();
  return ok ? k : null;
}

// → 'ok' | 'avbrutet' | 'vantar' | 'fel' | 'webb' | 'har'
export async function kop(k) {
  const p = PRODUKTER[k];
  if (!p) return 'fel';
  if (p.once && P().kop[k]) return 'har';
  if (TEST && !plugg()) { grantProduct(k); return 'ok'; }
  const NP = plugg();
  if (!NP) return 'webb';
  s8('kopStart', k);
  try {
    const tx = await NP.purchaseProduct({ productIdentifier: PFX + k, productType: 'inapp', quantity: 1, isConsumable: forbrukning(k) });
    if (bokfor(tx)) kopt(k);
    else if (!tx?.transactionId) { grantProduct(k); kopt(k); }
    return 'ok';
  } catch (e) {
    const m = String(e?.message || e || '');
    const r = /pending|deferred/i.test(m) ? 'vantar' : /cancel/i.test(m) ? 'avbrutet' : 'fel';
    if (r === 'vantar') s8('kopVantar', k); else if (r === 'avbrutet') s8('kopAvbrutet', k, undefined, 'avbrot'); else s8('kopFel', k, undefined, m.slice(0, 60));
    return r;
  }
}
// → antal saker som kom tillbaka, eller 'webb' / 'fel'
export async function aterstall(tyst = false) {
  const NP = plugg();
  if (!NP) return TEST ? 0 : 'webb';
  try {
    if (!tyst) { s8('aterstall'); await NP.restorePurchases(); }
    const r = await NP.getPurchases({ productType: 'inapp', onlyCurrentEntitlements: true });
    let n = 0;
    for (const tx of r?.purchases || []) if (!forbrukning(String(tx.productIdentifier || '').slice(PFX.length)) && bokfor(tx)) n++;
    return n;
  } catch { return 'fel'; }
}
// vid start: priserna i rätt valuta, lyssna på köp som blir klara senare (t.ex. när en förälder godkänner)
export function startaButik(onKopt) {
  const NP = plugg();
  if (!NP) return;
  try { NP.addListener?.('transactionUpdated', (tx) => { const k = bokfor(tx); if (k) { kopt(k); onKopt?.(k); } }); } catch { /* ok */ }
  NP.getProducts({ productIdentifiers: Object.keys(PRODUKTER).map((k) => PFX + k), productType: 'inapp' })
    .then((r) => { for (const pr of r?.products || []) { const k = String(pr.identifier || pr.productIdentifier || '').slice(PFX.length); if (!PRODUKTER[k]) continue; if (pr.priceString) priser[k] = pr.priceString; if (typeof pr.price === 'number') belopp[k] = pr.price; if (pr.currencyCode) valuta[k] = pr.currencyCode; } })
    .catch(() => {});
  setTimeout(() => { aterstall(true).then((n) => { if (n > 0) onKopt?.(null); }).catch(() => {}); }, 3000);
}
