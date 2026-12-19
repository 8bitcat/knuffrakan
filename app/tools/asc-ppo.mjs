// 📈 p7: produktsidetest (Product Page Optimization) för Crash Racing via App Store Connect API (kopierat från
// mobilfabriken/app/tools/asc-ppo.mjs). Testet «Krasch och klunga» har två varianter mot dagens produktsida:
//   A «Krasch-ikonen»   ikonen AppIcon-Krasch (bilen i luften efter en knuff, app/tools/ikon.mjs --krasch). Ikonen
//                       måste finnas i bygget som alternativ ikon (paketera.sh --include-all-app-icons, bygge 6 och senare).
//   B «Klungan först»   första bilden = alla 20 bilar som knuffas (tools/storebilder.mjs med PPO=1), sedan dagens bilder.
// Trafiken delas lika: en tredjedel ser originalet och en tredjedel varje variant (trafficProportion 66). Bilderna i B
// finns på en-US och sv; övriga språk och iPad visar dagens bilder. Apple granskar varianterna innan testet kan starta,
// och ett test kan bara skapas när en version är ute (READY_FOR_SALE).
// Nyckelfilen läses bara här för att signera anropen – den skrivs aldrig ut.
//   node app/tools/asc-ppo.mjs lista     testerna och deras läge
//   node app/tools/asc-ppo.mjs skapa     skapa testet med båda varianterna och bilderna (om det inte finns)
//   node app/tools/asc-ppo.mjs skicka    skicka testet till granskning i ett EGET inskick (Apple tillåter inte test och
//                                        appversion i samma reviewSubmission)
//   node app/tools/asc-ppo.mjs starta    starta ett godkänt test
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const ISS = '08e19ca3-bbeb-4a09-8096-06f1e3eb6e4b', KID = '94H7H2CY53', APP = '6845650949';
const KEYFILE = 'C:/Users/palss/Downloads/AuthKey_94H7H2CY53.p8';
const PPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'store', 'ppo');
const NAMN = 'Krasch och klunga';
const VARIANTER = [
  { namn: 'Krasch-ikonen', ikon: 'AppIcon-Krasch' },
  { namn: 'Klungan först', forsta: 'iphone-0-klunga.png' },
];
const LOKALER = { 'en-US': 'en', sv: 'sv' };   // App Store-språk → mapp i app/store/ppo
const key = fs.readFileSync(KEYFILE, 'utf8');
const b64 = (o) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
function jwt() {
  const now = Math.floor(Date.now() / 1000);
  const h = b64({ alg: 'ES256', kid: KID, typ: 'JWT' }), p = b64({ iss: ISS, iat: now - 60, exp: now + 1140, aud: 'appstoreconnect-v1' });
  return `${h}.${p}.${crypto.sign('sha256', Buffer.from(`${h}.${p}`), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
}
const API = 'https://api.appstoreconnect.apple.com';
async function call(method, p, body, forsok = 0) {
  const r = await fetch(p.startsWith('http') ? p : API + p, { method, headers: { Authorization: `Bearer ${jwt()}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const txt = await r.text();
  if (r.status === 429 && forsok < 6) { console.log(`  (Apple: för många anrop – väntar ${30 * (forsok + 1)} s)`); await new Promise((ok) => setTimeout(ok, 30_000 * (forsok + 1))); return call(method, p, body, forsok + 1); }
  let j = null; try { j = JSON.parse(txt); } catch { /* tomt svar */ }
  if (!r.ok) { const e = new Error(`${method} ${p} → ${r.status}: ${txt.slice(0, 700)}`); e.status = r.status; throw e; }
  return j;
}
async function alla(p) { const out = []; let next = p; while (next) { const j = await call('GET', next); out.push(...(j.data || [])); next = j.links?.next || null; } return out; }
const rel = (type, id) => ({ data: { type, id } });

async function laddaUppBild(setId, fil) {
  const buf = fs.readFileSync(fil), fileName = path.basename(fil);
  const r = await call('POST', '/v1/appScreenshots', { data: { type: 'appScreenshots', attributes: { fileName, fileSize: buf.length }, relationships: { appScreenshotSet: rel('appScreenshotSets', setId) } } });
  for (const op of r.data.attributes.uploadOperations) {
    const h = {}; for (const x of op.requestHeaders) h[x.name] = x.value;
    const u = await fetch(op.url, { method: op.method, headers: h, body: buf.subarray(op.offset, op.offset + op.length) });
    if (!u.ok) throw new Error(`uppladdningen av ${fileName}: ${u.status} ${await u.text()}`);
  }
  await call('PATCH', `/v1/appScreenshots/${r.data.id}`, { data: { type: 'appScreenshots', id: r.data.id, attributes: { uploaded: true, sourceFileChecksum: crypto.createHash('md5').update(buf).digest('hex') } } });
  return r.data.id;
}
const tester = () => alla(`/v1/apps/${APP}/appStoreVersionExperimentsV2?limit=50`);
async function arUte() {
  const v = await alla(`/v1/apps/${APP}/appStoreVersions?filter[platform]=IOS&limit=10`);
  return v.some((x) => (x.attributes.appStoreState || x.attributes.appVersionState) === 'READY_FOR_SALE');
}

const cmd = process.argv[2] || 'lista';
if (cmd === 'lista') {
  const t = await tester();
  if (!t.length) console.log(`inga test än (${(await arUte()) ? 'en version är ute – kör skapa' : 'ingen version är ute än'})`);
  for (const e of t) console.log(`${e.attributes.name}: ${e.attributes.state} · ${e.attributes.trafficProportion} % · start ${e.attributes.startDate || '–'} (${e.id})`);
}
if (cmd === 'skapa') {
  for (const v of VARIANTER) if (v.forsta) for (const mapp of Object.values(LOKALER)) if (!fs.existsSync(path.join(PPO, mapp, v.forsta))) throw new Error(`saknar ${mapp}/${v.forsta} – kör PPO=1 node tools/storebilder.mjs`);
  if (!(await arUte())) { console.log('VANTAR: ingen version är ute (READY_FOR_SALE) – testet kan skapas först då'); process.exit(0); }
  let e = (await tester()).find((x) => x.attributes.name === NAMN);
  if (!e) { e = (await call('POST', '/v2/appStoreVersionExperiments', { data: { type: 'appStoreVersionExperiments', attributes: { name: NAMN, platform: 'IOS', trafficProportion: 66 }, relationships: { app: rel('apps', APP) } } })).data; console.log(`+ test ${NAMN} (${e.id})`); }
  const beh = await alla(`/v2/appStoreVersionExperiments/${e.id}/appStoreVersionExperimentTreatments`);
  for (const V of VARIANTER) {
    let t = beh.find((x) => x.attributes.name === V.namn);
    if (!t) {
      const attributes = { name: V.namn }; if (V.ikon) attributes.appIconName = V.ikon;
      t = (await call('POST', '/v1/appStoreVersionExperimentTreatments', { data: { type: 'appStoreVersionExperimentTreatments', attributes, relationships: { appStoreVersionExperimentV2: rel('appStoreVersionExperiments', e.id) } } })).data;
      console.log(`+ variant ${V.namn} (${t.id})`);
    }
    if (!V.forsta) continue;
    const lok = await alla(`/v1/appStoreVersionExperimentTreatments/${t.id}/appStoreVersionExperimentTreatmentLocalizations`);
    for (const [locale, mapp] of Object.entries(LOKALER)) {
      let l = lok.find((x) => x.attributes.locale === locale);
      if (!l) { l = (await call('POST', '/v1/appStoreVersionExperimentTreatmentLocalizations', { data: { type: 'appStoreVersionExperimentTreatmentLocalizations', attributes: { locale }, relationships: { appStoreVersionExperimentTreatment: rel('appStoreVersionExperimentTreatments', t.id) } } })).data; console.log(`  + ${locale}`); }
      const set = (await alla(`/v1/appStoreVersionExperimentTreatmentLocalizations/${l.id}/appScreenshotSets`)).find((s) => s.attributes.screenshotDisplayType === 'APP_IPHONE_61')
        || (await call('POST', '/v1/appScreenshotSets', { data: { type: 'appScreenshotSets', attributes: { screenshotDisplayType: 'APP_IPHONE_61' }, relationships: { appStoreVersionExperimentTreatmentLocalization: rel('appStoreVersionExperimentTreatmentLocalizations', l.id) } } })).data;
      const har = await alla(`/v1/appScreenshotSets/${set.id}/appScreenshots`);
      // Apple kopierar originalets bilder in i varianten: lägg till klungan och sätt den först (högst 10 bilder)
      let ny = har.find((s) => (s.attributes.fileName || '') === V.forsta);
      if (!ny) {
        if (har.length >= 10) { await call('DELETE', `/v1/appScreenshots/${har[har.length - 1].id}`); har.pop(); }
        ny = { id: await laddaUppBild(set.id, path.join(PPO, mapp, V.forsta)) };
        console.log(`  ${locale}: ${V.forsta} uppladdad`);
      }
      const ord = [ny, ...har.filter((s) => s.id !== ny.id)];
      await call('PATCH', `/v1/appScreenshotSets/${set.id}/relationships/appScreenshots`, { data: ord.map((s) => ({ type: 'appScreenshots', id: s.id })) });
      console.log(`  ${locale}: klungan först, ${ord.length} bilder`);
    }
  }
  console.log('klart – skicka testet till granskning med: node app/tools/asc-ppo.mjs skicka');
}
if (cmd === 'starta') {
  const e = (await tester()).find((x) => x.attributes.name === NAMN);
  if (!e) throw new Error('inget test ' + NAMN);
  await call('PATCH', `/v2/appStoreVersionExperiments/${e.id}`, { data: { type: 'appStoreVersionExperiments', id: e.id, attributes: { started: true } } });
  console.log(`✓ ${NAMN} startat`);
}
if (cmd === 'skicka') {
  const e = (await tester()).find((x) => x.attributes.name === NAMN);
  if (!e) throw new Error('inget test ' + NAMN);
  if (e.attributes.state !== 'PREPARE_FOR_SUBMISSION') { console.log(`${NAMN}: ${e.attributes.state} – inget att skicka`); process.exit(0); }
  const rs = (await call('POST', '/v1/reviewSubmissions', { data: { type: 'reviewSubmissions', attributes: { platform: 'IOS' }, relationships: { app: rel('apps', APP) } } })).data;
  try {
    await call('POST', '/v1/reviewSubmissionItems', { data: { type: 'reviewSubmissionItems', relationships: { reviewSubmission: rel('reviewSubmissions', rs.id), appStoreVersionExperimentV2: rel('appStoreVersionExperiments', e.id) } } });
    await call('PATCH', `/v1/reviewSubmissions/${rs.id}`, { data: { type: 'reviewSubmissions', id: rs.id, attributes: { submitted: true } } });
    console.log(`✓ ${NAMN} inskickat till granskning (${rs.id})`);
  } catch (err) {
    try { await call('PATCH', `/v1/reviewSubmissions/${rs.id}`, { data: { type: 'reviewSubmissions', id: rs.id, attributes: { canceled: true } } }); } catch { /* tomt utkast får ligga */ }
    throw err;
  }
}
