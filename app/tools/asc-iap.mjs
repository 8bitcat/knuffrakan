// Knuffrakans köp i App Store Connect via App Store Connect API (nyckeln "Codemagic", App Manager) – kopierad från
// jupiter-incident/app/tools/asc-iap.mjs och mobilfabriken/app/tools/asc-iap.mjs, men tar en lista med köp.
// Priser i USD med USA som basland (Apple räknar om övriga länder). Alla länder utom Kina. Spelets sida: js/butik.js.
// Nyckelfilen läses bara här för att signera anropen – den skrivs aldrig ut. Verktyget skickar aldrig in något
// (köpen följer med första appversionen: node app/tools/asc-app.mjs skicka, bara på Carls ja).
//   node app/tools/asc-iap.mjs lista            vad som finns: produkter, språk, pris, länder, bild
//   node app/tools/asc-iap.mjs allt             skapa det som saknas: produkter, språk, pris, länder (+ bild och
//                                               Review Notes om app/store/iap/granskning.jpg och REVIEW finns)
//   node app/tools/asc-iap.mjs bild <fil> [del av produkt-id]   byt/lägg granskningsbild (JPEG, t.ex. 2208×1242)
//   node app/tools/asc-iap.mjs not "<text>"     Review Notes på alla köp (ersätter)
//   node app/tools/asc-iap.mjs versioner        köpens versioner och läge
import fs from 'fs';
import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';

const HAR = path.dirname(fileURLToPath(import.meta.url)), STORE = path.join(HAR, '..', 'store');
const ISS = '08e19ca3-bbeb-4a09-8096-06f1e3eb6e4b', KID = '94H7H2CY53', APP = '6845650949';   // Knuffrakan
const KEYFILE = 'C:/Users/palss/Downloads/AuthKey_94H7H2CY53.p8';
const BILD = path.join(STORE, 'iap', 'granskning.jpg');   // läggs till senare (spelets butik i riktig iPhone-storlek)
const REVIEW = 'Tap SHOP in the main menu (first button under the track list). KR is the in-game currency used to unlock vehicles in the GARAGE; it is also earned in every race. Non-consumables (Starter Pack, Double Money, Full Garage, Beginner Pack, Champion Pack, New Year Cup Pass) can be restored with RESTORE PURCHASES at the bottom of the shop. The Beginner Pack is shown during a player\'s first 3 days. The New Year Cup Pass unlocks the gold reward row of the in-game New Year Cup event (menu button NEW YEAR CUP, Dec 27 – Jan 10): every race during the cup gives stars, and gold rewards (paints, a sponsor decal, KR) are given as levels are reached, including levels reached before buying. Rewards stay after the event. No account needed.';   // Carl 2026-12-11: ja till inskick
const key = fs.readFileSync(KEYFILE, 'utf8');
const b64 = (o) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
function jwt() {
  const now = Math.floor(Date.now() / 1000);
  const h = b64({ alg: 'ES256', kid: KID, typ: 'JWT' }), p = b64({ iss: ISS, iat: now - 60, exp: now + 1140, aud: 'appstoreconnect-v1' });
  return `${h}.${p}.${crypto.sign('sha256', Buffer.from(`${h}.${p}`), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
}
const API = 'https://api.appstoreconnect.apple.com';
async function call(method, p, body) {
  const r = await fetch(p.startsWith('http') ? p : API + p, { method, headers: { Authorization: `Bearer ${jwt()}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const txt = await r.text();
  let j = null; try { j = JSON.parse(txt); } catch { /* tomt svar */ }
  if (!r.ok) { const e = new Error(`${method} ${p} → ${r.status}: ${txt.slice(0, 700)}`); e.status = r.status; throw e; }
  return j;
}
async function alla(p) { const out = []; let next = p; while (next) { const j = await call('GET', next); out.push(...(j.data || [])); next = j.links?.next || null; } return out; }
const tyst404 = (pr) => pr.catch((e) => { if (e.status === 404) return null; throw e; });

// ---------- köpen (2026-12-10, Carl: «gratis med köp som kurvkungen»). Namn ≤ 30, beskrivning ≤ 45 tecken. Innehållet som i js/butik.js. ----------
const PFX = 'io.eightbitcat.knuffrakan.';
const PRODUKTER = [
  { sku: PFX + 'start', typ: 'NON_CONSUMABLE', usd: 2.99, loc: {
    'en-US': ['Starter Pack', 'Formula car, police car, fire truck + 5,000'], sv: ['Startpaketet', 'Formelbil, polisbil, brandbil + 5 000 KR'] } },
  { sku: PFX + 'dubbla', typ: 'NON_CONSUMABLE', usd: 4.99, loc: {
    'en-US': ['Double Money', 'All money from races ×2, forever'], sv: ['Dubbla pengar', 'Alla KR från race ×2, för alltid'] } },
  { sku: PFX + 'allafordon', typ: 'NON_CONSUMABLE', usd: 9.99, loc: {
    'en-US': ['Full Garage', 'All 19 vehicles right away'], sv: ['Hela garaget', 'Alla 19 fordon direkt'] } },
  { sku: PFX + 'kr5000', typ: 'CONSUMABLE', usd: 0.99, loc: {
    'en-US': ['5,000 KR', 'A bag of 5,000 KR for the garage.'], sv: ['5 000 KR', 'En påse med 5 000 KR till garaget.'] } },
  { sku: PFX + 'kr30000', typ: 'CONSUMABLE', usd: 4.99, loc: {
    'en-US': ['30,000 KR', 'A sack of 30,000 KR for the garage.'], sv: ['30 000 KR', 'En säck med 30 000 KR till garaget.'] } },
  { sku: PFX + 'kr70000', typ: 'CONSUMABLE', usd: 9.99, loc: {
    'en-US': ['70,000 KR', 'A vault of 70,000 KR for the garage.'], sv: ['70 000 KR', 'Ett valv med 70 000 KR till garaget.'] } },
  // 1.1 (rapporten 19 dec): G2 billigt första köp, G3 dyrt köp, regel 14 säsongspass. Skickas in med 1.1.
  { sku: PFX + 'nyborjare', typ: 'NON_CONSUMABLE', usd: 0.99, bild: 'granskning-erbjudanden.jpg', loc: {
    'en-US': ['Beginner Pack', 'Formula car + 3,000 KR, first 3 days only'], sv: ['Nybörjarpaket', 'Formelbilen + 3 000 KR, bara 3 första dagar'] } },
  { sku: PFX + 'mastare', typ: 'NON_CONSUMABLE', usd: 19.99, bild: 'granskning-mastare.jpg', loc: {
    'en-US': ['Champion Pack', 'All cars, ×2 money, 50,000 KR, gold paint'], sv: ['Mästarpaketet', 'Alla fordon, ×2 pengar, 50 000 KR, guldlack'] } },
  { sku: PFX + 'cuppass', typ: 'NON_CONSUMABLE', usd: 2.99, bild: 'granskning-cuppass.jpg', loc: {
    'en-US': ['New Year Cup Pass', 'Gold row of the New Year Cup: paints, KR'], sv: ['Cuppasset', 'Guldraden i Nyårscupen: lacker och KR'] } },
];
for (const P of PRODUKTER) {
  P.namn = P.loc['en-US'][0];   // referensnamnet i App Store Connect
  for (const [l, [n, d]] of Object.entries(P.loc)) if (!n || !d || n.length > 30 || d.length > 45) throw new Error(`fel längd (${P.sku} ${l}): "${n}" ${n?.length}/30, "${d}" ${d?.length}/45`);
}

const befintliga = () => alla(`/v1/apps/${APP}/inAppPurchasesV2?limit=200`);
async function status(iap) {
  const id = iap.id;
  const loc = await alla(`/v2/inAppPurchases/${id}/inAppPurchaseLocalizations?limit=50`);
  const sched = await tyst404(call('GET', `/v2/inAppPurchases/${id}/iapPriceSchedule`));
  const avail = await tyst404(call('GET', `/v2/inAppPurchases/${id}/inAppPurchaseAvailability`));
  const bild = await tyst404(call('GET', `/v2/inAppPurchases/${id}/appStoreReviewScreenshot`));
  let pris = '–', lander = '–';
  if (sched?.data) {
    const mp = await call('GET', `/v1/inAppPurchasePriceSchedules/${sched.data.id}/manualPrices?include=inAppPurchasePricePoint,territory&limit=5`);
    const bas = await tyst404(call('GET', `/v1/inAppPurchasePriceSchedules/${sched.data.id}/baseTerritory`));
    const pp = (mp.included || []).find((x) => x.type === 'inAppPurchasePricePoints');
    pris = `${pp?.attributes?.customerPrice ?? 'satt'} (${bas?.data?.id || '?'})`;
  }
  if (avail?.data) {
    const t = await alla(`/v1/inAppPurchaseAvailabilities/${avail.data.id}/availableTerritories?limit=200`);
    lander = t.length + (avail.data.attributes.availableInNewTerritories ? '+nya' : '') + (t.some((x) => x.id === 'CHN') ? ' MED KINA' : ' utan Kina');
  }
  return { sku: iap.attributes.productId, typ: iap.attributes.inAppPurchaseType, state: iap.attributes.state, sprak: loc.map((l) => l.attributes.locale).sort().join(' ') || '–', pris, lander, bild: bild?.data ? (bild.data.attributes.assetDeliveryState?.state || 'finns') : '–', note: iap.attributes.reviewNote ? 'ja' : '–', id };
}

// Laddar upp en granskningsbild (jpg/png) till ett köp och väntar på Apples besked (COMPLETE eller FAILED + fel).
async function laddaUppBild(id, fil) {
  const buf = fs.readFileSync(fil), fileName = path.basename(fil);
  const r = await call('POST', '/v1/inAppPurchaseAppStoreReviewScreenshots', { data: { type: 'inAppPurchaseAppStoreReviewScreenshots', attributes: { fileName, fileSize: buf.length }, relationships: { inAppPurchaseV2: { data: { type: 'inAppPurchases', id } } } } });
  for (const op of r.data.attributes.uploadOperations) {
    const h = {}; for (const x of op.requestHeaders) h[x.name] = x.value;
    const u = await fetch(op.url, { method: op.method, headers: h, body: buf.subarray(op.offset, op.offset + op.length) });
    if (!u.ok) throw new Error(`uppladdningen: ${u.status} ${await u.text()}`);
  }
  await call('PATCH', `/v1/inAppPurchaseAppStoreReviewScreenshots/${r.data.id}`, { data: { type: 'inAppPurchaseAppStoreReviewScreenshots', id: r.data.id, attributes: { uploaded: true, sourceFileChecksum: crypto.createHash('md5').update(buf).digest('hex') } } });
  for (let i = 0; i < 20; i++) {
    await new Promise((res) => setTimeout(res, 3000));
    const st = (await call('GET', `/v1/inAppPurchaseAppStoreReviewScreenshots/${r.data.id}`)).data.attributes.assetDeliveryState;
    if (st?.state === 'COMPLETE') return `COMPLETE (${fileName})`;
    if (st?.state === 'FAILED') return `FAILED ${JSON.stringify(st.errors)} (${fileName})`;
  }
  return 'väntar fortfarande';
}

const cmd = process.argv[2] || 'lista';
if (cmd === 'lista') {
  const list = await befintliga();
  for (const iap of list) console.log(await status(iap));
  if (!list.length) console.log('(inga köp än)');
}
if (cmd === 'versioner') {
  for (const iap of await befintliga()) {
    const v = await alla(`/v2/inAppPurchases/${iap.id}/versions?limit=20`).catch((e) => [{ attributes: { state: 'FEL ' + e.status } }]);
    console.log(iap.attributes.productId, iap.attributes.state, v.map((x) => x.attributes.state).join(' | '));
  }
}
if (cmd === 'bild') {
  const fil = process.argv[3], filt = process.argv[4] || '';
  if (!fil || !fs.existsSync(fil)) throw new Error('ange bilden: node app/tools/asc-iap.mjs bild <fil.jpg> [del av produkt-id]');
  for (const iap of (await befintliga()).filter((x) => x.attributes.productId.includes(filt))) {
    const bild = await tyst404(call('GET', `/v2/inAppPurchases/${iap.id}/appStoreReviewScreenshot`));
    if (bild?.data) { await call('DELETE', `/v1/inAppPurchaseAppStoreReviewScreenshots/${bild.data.id}`); console.log(`- gammal bild borttagen (${bild.data.attributes.assetDeliveryState?.state})`); }
    console.log(iap.attributes.productId, await laddaUppBild(iap.id, fil));
  }
}
if (cmd === 'not') {
  const text = process.argv[3];
  if (!text) throw new Error('ange texten: node app/tools/asc-iap.mjs not "…"');
  for (const iap of await befintliga()) {
    await call('PATCH', `/v2/inAppPurchases/${iap.id}`, { data: { type: 'inAppPurchases', id: iap.id, attributes: { reviewNote: text } } });
    console.log(`✓ Review Notes: ${iap.attributes.productId}`);
  }
}
if (cmd === 'allt') {
  const list = await befintliga();
  const terr = (await alla('/v1/territories?limit=200')).filter((t) => t.id !== 'CHN');   // utom Kina (se APPSTORE-AUTOMATION.md)
  for (const P of PRODUKTER) {
    let iap = list.find((x) => x.attributes.productId === P.sku);
    if (!iap) {
      const attributes = { name: P.namn, productId: P.sku, inAppPurchaseType: P.typ, ...(REVIEW ? { reviewNote: REVIEW } : {}) };
      iap = (await call('POST', '/v2/inAppPurchases', { data: { type: 'inAppPurchases', attributes, relationships: { app: { data: { type: 'apps', id: APP } } } } })).data;
      console.log(`+ skapad: ${P.sku} (${iap.id}, ${P.typ})`);
    } else console.log(`✓ finns: ${P.sku} (${iap.id})`);
    const id = iap.id;
    // språken
    const har = await alla(`/v2/inAppPurchases/${id}/inAppPurchaseLocalizations?limit=50`);
    for (const [locale, [name, description]] of Object.entries(P.loc)) {
      const fin = har.find((x) => x.attributes.locale === locale);
      if (!fin) { await call('POST', '/v1/inAppPurchaseLocalizations', { data: { type: 'inAppPurchaseLocalizations', attributes: { locale, name, description }, relationships: { inAppPurchaseV2: { data: { type: 'inAppPurchases', id } } } } }); console.log(`  + ${locale}: ${name} – ${description}`); }
      else if (fin.attributes.name !== name || fin.attributes.description !== description) console.log(`  (${locale} finns redan: "${fin.attributes.name}" / "${fin.attributes.description}" – lämnas)`);
    }
    // priset: USA som basland, exakt Apple-prispunkt i USD
    const sched = await tyst404(call('GET', `/v2/inAppPurchases/${id}/iapPriceSchedule`));
    if (!sched?.data) {
      const pts = await alla(`/v2/inAppPurchases/${id}/pricePoints?filter[territory]=USA&limit=200`);
      const pt = pts.find((p) => Math.abs(+p.attributes.customerPrice - P.usd) < 0.001);
      if (!pt) throw new Error(`ingen prispunkt $${P.usd} för ${P.sku}`);
      await call('POST', '/v1/inAppPurchasePriceSchedules', { data: { type: 'inAppPurchasePriceSchedules', relationships: { inAppPurchase: { data: { type: 'inAppPurchases', id } }, baseTerritory: { data: { type: 'territories', id: 'USA' } }, manualPrices: { data: [{ type: 'inAppPurchasePrices', id: '${p0}' }] } } }, included: [{ type: 'inAppPurchasePrices', id: '${p0}', attributes: { startDate: null }, relationships: { inAppPurchasePricePoint: { data: { type: 'inAppPurchasePricePoints', id: pt.id } } } }] });
      console.log(`  + pris $${P.usd} (basland USA)`);
    }
    // alla länder utom Kina, även nya
    const avail = await tyst404(call('GET', `/v2/inAppPurchases/${id}/inAppPurchaseAvailability`));
    if (!avail?.data) { await call('POST', '/v1/inAppPurchaseAvailabilities', { data: { type: 'inAppPurchaseAvailabilities', attributes: { availableInNewTerritories: true }, relationships: { inAppPurchase: { data: { type: 'inAppPurchases', id } }, availableTerritories: { data: terr.map((t) => ({ type: 'territories', id: t.id })) } } } }); console.log(`  + ${terr.length} länder (inte Kina)`); }
    // granskningsbilden, när den finns
    const egen = P.bild ? path.join(STORE, 'iap', P.bild) : BILD;
    if (fs.existsSync(egen)) {
      const bild = await tyst404(call('GET', `/v2/inAppPurchases/${id}/appStoreReviewScreenshot`));
      if (!bild?.data) console.log('  + granskningsbild:', await laddaUppBild(id, egen));
    }
  }
  console.log('--- läget nu:');
  for (const iap of await befintliga()) console.log(await status(iap));
  if (!fs.existsSync(BILD)) console.log(`(ingen granskningsbild än: lägg ${path.relative(process.cwd(), BILD)} och kör allt igen, eller bild <fil>)`);
}
