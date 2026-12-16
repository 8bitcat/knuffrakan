// Kurvkungen i App Store Connect via App Store Connect API (nyckeln "Codemagic", App Manager) – kopierad från
// jupiter-incident/app/tools/asc-app.mjs. Appen själv skapas av app/tools/ny-app.mjs (Apple ID-sessionen), App Privacy
// av app/tools/apple-privacy.rb. Texterna läses ur app/appstore-en.md (en-US, huvudspråk) och app/appstore.md (sv).
//   node app/tools/asc-app.mjs koll        finns appen? versioner, språk, bygge, pris, granskning, åldersgräns
//   node app/tools/asc-app.mjs info        App Information: kategori Games → Racing/Action, innehållsrättigheter, åldersgräns, namn/undertitel/integritets-URL
//   node app/tools/asc-app.mjs version     iOS 1.0: copyright, manuell release, beskrivning, nyckelord, promo, support-/marknads-URL
//   node app/tools/asc-app.mjs bilder      skärmbilderna i app/store/skarmbilder/<en|sv>/ (iphone-N.png 2622×1206, ipad-N.png 2752×2064)
//   node app/tools/asc-app.mjs granskning  App Review: kontakt (kopieras från Pixelcity) + Notes
//   node app/tools/asc-app.mjs pris        gratis (basland USA), alla länder utom Kina
//   node app/tools/asc-app.mjs bygge       koppla senaste bygget i ASC till versionen
//   node app/tools/asc-app.mjs film <fil>  skärminspelning till App Review (krävs för nya appar, se APPSTORE-AUTOMATION.md)
//   node app/tools/asc-app.mjs allt        info + version + bilder + granskning + pris (+ bygge om det finns)
//   node app/tools/asc-app.mjs skicka      Add for Review (version + köpen i samma inskick) – körs BARA när Carl sagt till
//   node app/tools/asc-app.mjs nyversion --version 1.1   ny version när den förra är ute
//   node app/tools/asc-app.mjs slapp       släpp en godkänd version – BARA när Carl sagt till
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ISS = '08e19ca3-bbeb-4a09-8096-06f1e3eb6e4b', KID = '94H7H2CY53';
const KEYFILE = 'C:/Users/palss/Downloads/AuthKey_94H7H2CY53.p8';
const PIXELCITY = '6818844405';
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
const MAPP = 'store';
const BUNDLE = opt('bundle', 'io.eightbitcat.knuffrakan');
const cmd = args.find((a) => !a.startsWith('--') && a !== opt('bundle', '') && a !== opt('sprak', '') && a !== opt('version', '')) || 'koll';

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
  const txt = await r.text(); let j = null; try { j = JSON.parse(txt); } catch { /* tomt */ }
  if (!r.ok) { const e = new Error(`${method} ${p} → ${r.status}: ${txt.slice(0, 900)}`); e.status = r.status; throw e; }
  return j;
}
async function alla(p) { const out = []; let next = p; while (next) { const j = await call('GET', next); out.push(...(j.data || [])); next = j.links?.next || null; } return out; }
const tyst404 = (pr) => pr.catch((e) => { if (e.status === 404) return null; throw e; });
const rel = (type, id) => ({ data: { type, id } });

// ---------- texterna: app/appstore-en.md (en-US, huvudspråk) och app/appstore.md (sv) ----------
function lasTexter(fil) {
  const MD = fs.readFileSync(path.join(APP, fil), 'utf8').replace(/\r\n/g, '\n');   // git på Windows kan ge CRLF
  const block = (rubrik, maste = true) => { const m = MD.match(new RegExp(`\\*\\*${rubrik}\\*\\*[^\\n]*\\n\`\`\`\\n([\\s\\S]*?)\\n\`\`\``)); if (!m && maste) throw new Error(`hittar inte kodblocket efter **${rubrik}** i ${fil}`); return m ? m[1].trim() : null; };
  return {
    namn: block('Name', false), undertitel: block('Subtitle', false) || (MD.match(/\*\*Subtitle\*\*[^`]*`([^`]+)`/) || [])[1],
    promo: block('Promotional Text'), beskrivning: block('Description'), nyckelord: block('Keywords'), nytt: block("What's New", false),
    support: block('Support URL', false), marknad: block('Marketing URL', false), noter: block('Notes', false), copyright: block('Copyright', false),
  };
}
const SPRAK = { 'en-US': lasTexter('appstore-en.md'), sv: lasTexter('appstore.md') };
// fler språk: app/store/sprak/<App Store-locale>.md (samma rubriker som appstore-en.md)
const SPRAKMAPP = path.join(APP, MAPP, 'sprak');   // översättningarna 2026-12-06
if (fs.existsSync(SPRAKMAPP)) for (const f of fs.readdirSync(SPRAKMAPP).filter((x) => x.endsWith('.md')).sort()) SPRAK[f.slice(0, -3)] = lasTexter(path.join(MAPP, 'sprak', f));
for (const T of Object.values(SPRAK)) { T.support ||= SPRAK['en-US'].support; T.marknad ||= SPRAK['en-US'].marknad; }
// spelets språk (js/core/i18n.js) per App Store-språk: skärmbilderna i app/store/skarmbilder*/<spel>/ (svenskan i roten)
const SPELSPRAK = { sv: 'sv', 'en-US': 'en' };
const TEXT = { integritet: 'https://8bitcat.github.io/knuffrakan/privacy.html', copyright: SPRAK['en-US'].copyright || '2026 8bitcat Productions', noter: SPRAK['en-US'].noter };
const granser = [['namn', 30], ['undertitel', 30], ['promo', 170], ['beskrivning', 4000], ['nyckelord', 100], ['noter', 4000], ['nytt', 4000]];
for (const [loc, T] of Object.entries(SPRAK)) for (const [k, max] of granser) if (T[k] && T[k].length > max) throw new Error(`${loc} ${k} är ${T[k].length} tecken (högst ${max})`);
// exakt språk – pt-BR och pt-PT är olika lokaliseringar (förr matchades på språket före bindestrecket)
const lokal = (lista, loc) => lista.find((l) => l.attributes.locale === loc);

// ---------- appen, info, version ----------
async function appen() {
  const j = await call('GET', `/v1/apps?filter[bundleId]=${BUNDLE}`);
  const a = (j.data || []).find((d) => d.attributes.bundleId === BUNDLE);
  if (!a) throw new Error(`Ingen app med bundle-id ${BUNDLE} i App Store Connect än – kör node app/tools/ny-app.mjs`);
  return a;
}
async function infoAv(app) {
  const infos = await alla(`/v1/apps/${app.id}/appInfos?limit=10`);
  return infos.find((i) => /PREPARE_FOR_SUBMISSION|DEVELOPER_REJECTED|REJECTED|WAITING|READY_FOR_REVIEW/.test(i.attributes.state || i.attributes.appStoreState || '')) || infos[0];
}
async function versionAv(app) {
  const vs = await alla(`/v1/apps/${app.id}/appStoreVersions?filter[platform]=IOS&limit=10`);
  const v = vs.find((x) => /PREPARE_FOR_SUBMISSION|DEVELOPER_REJECTED|REJECTED|WAITING_FOR_REVIEW|READY_FOR_REVIEW|IN_REVIEW/.test(x.attributes.appStoreState || x.attributes.appVersionState || ''));
  if (!v) throw new Error('ingen iOS-version att fylla i (skapa 1.0 under Distribution i ASC)');
  return v;
}
const svLokal = (lista) => lista.find((l) => /^sv/.test(l.attributes.locale)) || lista[0];

// ---------- kommandon ----------
async function koll() {
  const app = await appen();
  console.log(`App: ${app.attributes.name} (${app.id}) ${app.attributes.bundleId} sku=${app.attributes.sku} språk=${app.attributes.primaryLocale} rättigheter=${app.attributes.contentRightsDeclaration}`);
  for (const i of await alla(`/v1/apps/${app.id}/appInfos?limit=10`)) {
    const inc = await call('GET', `/v1/appInfos/${i.id}?include=primaryCategory,primarySubcategoryOne,primarySubcategoryTwo,ageRatingDeclaration`);
    const kat = (inc.included || []).map((x) => `${x.type.replace('appCategories', 'kat')}:${x.id}`).join(' ');
    console.log(`  appInfo ${i.id} ${i.attributes.state || i.attributes.appStoreState}  ${kat}`);
    const ald = (inc.included || []).find((x) => x.type === 'ageRatingDeclarations');
    if (ald) console.log('    åldersgräns:', JSON.stringify(ald.attributes));
    for (const l of await alla(`/v1/appInfos/${i.id}/appInfoLocalizations`)) console.log(`    ${l.attributes.locale}: "${l.attributes.name}" / "${l.attributes.subtitle || ''}" ${l.attributes.privacyPolicyUrl || '(ingen integritets-URL)'}`);
  }
  for (const v of await alla(`/v1/apps/${app.id}/appStoreVersions?filter[platform]=IOS&limit=10`)) {
    console.log(`  version ${v.attributes.versionString} ${v.attributes.appStoreState || v.attributes.appVersionState} release=${v.attributes.releaseType} © ${v.attributes.copyright || ''}`);
    const b = await tyst404(call('GET', `/v1/appStoreVersions/${v.id}/build`));
    console.log(`    bygge: ${b?.data ? b.data.attributes.version + ' ' + b.data.attributes.processingState : 'inget'}`);
    for (const l of await alla(`/v1/appStoreVersions/${v.id}/appStoreVersionLocalizations`)) {
      const sets = await alla(`/v1/appStoreVersionLocalizations/${l.id}/appScreenshotSets`);
      const bilder = [];
      for (const s of sets) bilder.push(`${s.attributes.screenshotDisplayType}=${(await alla(`/v1/appScreenshotSets/${s.id}/appScreenshots`)).length}`);
      console.log(`    ${l.attributes.locale}: beskrivning ${(l.attributes.description || '').length} tecken, nyckelord "${l.attributes.keywords || ''}", support ${l.attributes.supportUrl || '-'}, bilder ${bilder.join(' ') || 'inga'}`);
    }
    const rd = await tyst404(call('GET', `/v1/appStoreVersions/${v.id}/appStoreReviewDetail`));
    console.log(`    granskning: ${rd?.data ? `${rd.data.attributes.contactFirstName} ${rd.data.attributes.contactLastName} ${rd.data.attributes.contactEmail} tel ${rd.data.attributes.contactPhone ? 'ja' : 'saknas'} noter ${(rd.data.attributes.notes || '').length} tecken` : 'inget'}`);
  }
  const ps = await tyst404(call('GET', `/v1/appPriceSchedules/${app.id}/manualPrices?include=appPricePoint`));
  console.log(`  pris: ${ps?.data?.length ? (ps.included || []).map((p) => p.attributes.customerPrice).join(', ') : 'inget prisschema'}`);
  const av = await tyst404(call('GET', `/v2/appAvailabilities/${app.id}/territoryAvailabilities?include=territory&limit=200`));
  console.log(`  länder: ${av?.data ? av.data.filter((t) => t.attributes.available).length : '?'}`);
  const swe = av?.data?.find((t) => t.relationships?.territory?.data?.id === 'SWE');
  if (swe) console.log(`  Sverige: ${JSON.stringify(swe.attributes)}`);
  const builds = await alla(`/v1/builds?filter[app]=${app.id}&sort=-uploadedDate&limit=5`);
  console.log(`  byggen i ASC: ${builds.map((b) => `${b.attributes.version} ${b.attributes.processingState} ${b.attributes.uploadedDate?.slice(0, 16)}`).join(' | ') || 'inga'}`);
}

async function info() {
  const app = await appen(), i = await infoAv(app);
  await call('PATCH', `/v1/apps/${app.id}`, { data: { type: 'apps', id: app.id, attributes: { contentRightsDeclaration: 'DOES_NOT_USE_THIRD_PARTY_CONTENT' } } });
  console.log('✓ innehållsrättigheter: inget tredjepartsinnehåll');
  await call('PATCH', `/v1/appInfos/${i.id}`, { data: { type: 'appInfos', id: i.id, relationships: { primaryCategory: rel('appCategories', 'GAMES'), primarySubcategoryOne: rel('appCategories', 'GAMES_RACING'), primarySubcategoryTwo: rel('appCategories', 'GAMES_ACTION') } } });
  console.log('✓ kategori: Games → Racing, Action');
  const lok = await alla(`/v1/appInfos/${i.id}/appInfoLocalizations`);
  for (const [loc, T] of Object.entries(SPRAK)) {
    const finns = lokal(lok, loc);
    const attr = { name: T.namn, subtitle: T.undertitel, privacyPolicyUrl: TEXT.integritet };
    if (finns) await call('PATCH', `/v1/appInfoLocalizations/${finns.id}`, { data: { type: 'appInfoLocalizations', id: finns.id, attributes: attr } });
    else await call('POST', '/v1/appInfoLocalizations', { data: { type: 'appInfoLocalizations', attributes: { locale: loc, ...attr }, relationships: { appInfo: rel('appInfos', i.id) } } });
    console.log(`✓ ${loc}: "${T.namn}" / "${T.undertitel}", integritets-URL`);
  }
  // åldersgräns: allt NONE/false → 4+. Fälten läses först, så att nya fält i Apples schema också nollas.
  const ald = await call('GET', `/v1/appInfos/${i.id}/ageRatingDeclaration`);
  const a = ald.data.attributes, ny = {};
  // En ny app har null i alla fält, så typen avgörs av listorna (samma svar som Pixelcity har, 2026-11-25).
  // Ja/nej-frågorna → false, gradfrågorna → NONE. Okända fält med värde följer typen på värdet.
  const JANEJ = ['messagingAndChat', 'gambling', 'parentalControls', 'advertising', 'healthOrWellnessTopics', 'unrestrictedWebAccess', 'lootBox', 'socialMedia', 'ageAssurance', 'userGeneratedContent', 'socialMediaAgeRestricted', 'sharedLocation', 'datingAndRelationships'];
  const GRAD = ['sexualContentGraphicAndNudity', 'horrorOrFearThemes', 'violenceRealisticProlongedGraphicOrSadistic', 'matureOrSuggestiveThemes', 'violenceCartoonOrFantasy', 'medicalOrTreatmentInformation', 'alcoholTobaccoOrDrugUseOrReferences', 'gamblingSimulated', 'violenceRealistic', 'profanityOrCrudeHumor', 'contests', 'gunsOrOtherWeapons', 'sexualContentOrNudity'];
  for (const k of JANEJ) ny[k] = false;
  for (const k of GRAD) ny[k] = 'NONE';
  // racing med vapen (Carl 2026-12-10): tecknat våld – bilarna skjuter raketer på varandra i varje lopp, djur som körs
  // över ger grönt blod (pixelgrafik, inget realistiskt). Vapnen sitter på bilarna (tecknade). Inget annat känsligt.
  ny.violenceCartoonOrFantasy = 'FREQUENT_OR_INTENSE'; ny.gunsOrOtherWeapons = 'INFREQUENT_OR_MILD';
  for (const [k, v] of Object.entries(a)) {
    if (k in ny || ['kidsAgeBand', 'ageRatingOverride', 'ageRatingOverrideV2', 'koreaAgeRatingOverride'].includes(k)) continue;
    if (typeof v === 'boolean') ny[k] = false; else if (typeof v === 'string' && /^(NONE|INFREQUENT_OR_MILD|FREQUENT_OR_INTENSE|INFREQUENT_MILD|FREQUENT_INTENSE)$/.test(v)) ny[k] = 'NONE';
  }
  try { await call('PATCH', `/v1/ageRatingDeclarations/${ald.data.id}`, { data: { type: 'ageRatingDeclarations', id: ald.data.id, attributes: ny } }); const efter = (await call('GET', `/v1/appInfos/${i.id}`)).data.attributes; console.log(`✓ åldersgräns: ${Object.keys(ny).length} fält satta (tecknat våld: ofta, vapen: lite) → ${efter.appStoreAgeRating || '?'}`); }
  catch (e) { console.log('✗ åldersgränsen gick inte att sätta – gör den för hand i ASC:', e.message.slice(0, 300)); }
}

async function version() {
  const app = await appen(), v = await versionAv(app);
  await call('PATCH', `/v1/appStoreVersions/${v.id}`, { data: { type: 'appStoreVersions', id: v.id, attributes: { copyright: TEXT.copyright, releaseType: 'AFTER_APPROVAL' } } });
  console.log(`✓ ${v.attributes.versionString}: copyright, manuell release`);
  const lok = await alla(`/v1/appStoreVersions/${v.id}/appStoreVersionLocalizations`);
  for (const [loc, T] of Object.entries(SPRAK)) {
    const finns = lokal(lok, loc);
    const attr = { description: T.beskrivning, keywords: T.nyckelord, promotionalText: T.promo, supportUrl: T.support, marketingUrl: T.marknad };
    // What's New finns inte på första versionen (Apple svarar fel), bara på uppdateringar
    if (T.nytt && v.attributes.versionString !== '1.0') attr.whatsNew = T.nytt;
    if (finns) await call('PATCH', `/v1/appStoreVersionLocalizations/${finns.id}`, { data: { type: 'appStoreVersionLocalizations', id: finns.id, attributes: attr } });
    else await call('POST', '/v1/appStoreVersionLocalizations', { data: { type: 'appStoreVersionLocalizations', attributes: { locale: loc, ...attr }, relationships: { appStoreVersion: rel('appStoreVersions', v.id) } } });
    console.log(`✓ ${loc}: beskrivning (${T.beskrivning.length}), nyckelord (${T.nyckelord.length}), promo (${T.promo.length})${attr.whatsNew ? `, nytt (${attr.whatsNew.length})` : ''}`);
  }
}

// ---------- skärmbilder ----------
const BILDSET = [
  { typ: 'APP_IPHONE_61', prefix: 'iphone-', mått: [1206, 2622] },
  { typ: 'APP_IPAD_PRO_3GEN_129', prefix: 'ipad-', mått: [2064, 2752] },
];
async function laddaUppBild(setId, fil) {
  const buf = fs.readFileSync(fil), fileName = path.basename(fil);
  const r = await call('POST', '/v1/appScreenshots', { data: { type: 'appScreenshots', attributes: { fileName, fileSize: buf.length }, relationships: { appScreenshotSet: rel('appScreenshotSets', setId) } } });
  for (const op of r.data.attributes.uploadOperations) {
    const h = {}; for (const x of op.requestHeaders) h[x.name] = x.value;
    const u = await fetch(op.url, { method: op.method, headers: h, body: buf.subarray(op.offset, op.offset + op.length) });
    if (!u.ok) throw new Error(`uppladdningen av ${fileName}: ${u.status} ${await u.text()}`);
  }
  await call('PATCH', `/v1/appScreenshots/${r.data.id}`, { data: { type: 'appScreenshots', id: r.data.id, attributes: { uploaded: true, sourceFileChecksum: crypto.createHash('md5').update(buf).digest('hex') } } });
  for (let i = 0; i < 30; i++) {
    await new Promise((res) => setTimeout(res, 3000));
    const st = (await call('GET', `/v1/appScreenshots/${r.data.id}`)).data.attributes.assetDeliveryState;
    if (st?.state === 'COMPLETE') return 'COMPLETE';
    if (st?.state === 'FAILED') return `FAILED ${JSON.stringify(st.errors)}`;
  }
  return 'väntar fortfarande';
}
async function bilder() {
  const app = await appen(), v = await versionAv(app);
  const lok = await alla(`/v1/appStoreVersions/${v.id}/appStoreVersionLocalizations`);
  // bilderna på spelets eget språk: app/store/skarmbilder/<spelspråk>/ (svenskan i roten). --sprak de-DE,fr-FR för några
  const bara = opt('sprak', '') ? opt('sprak', '').split(',') : null;
  for (const loc of Object.keys(SPRAK).filter((l) => !bara || bara.includes(l))) {
    const under = SPELSPRAK[loc] ?? 'en';
    const l = lokal(lok, loc);
    if (!l) { console.log(`✗ ingen lokalisering ${loc} – kör version först`); continue; }
    const mapp = path.join(APP, MAPP, 'skarmbilder', under);
    if (!fs.existsSync(mapp)) { console.log(`✗ ${mapp} saknas – kör node app/tools/skarmbilder.mjs${under ? ' --lang ' + under : ''}`); continue; }
    console.log(`${loc}:`);
    await bilderFor(l, mapp);
  }
}
async function bilderFor(sv, mapp) {
  const sets = await alla(`/v1/appStoreVersionLocalizations/${sv.id}/appScreenshotSets`);
  for (const B of BILDSET) {
    const filer = fs.readdirSync(mapp).filter((f) => f.startsWith(B.prefix) && f.endsWith('.png')).sort((a, b) => +a.split('-')[1] - +b.split('-')[1]).slice(0, 10);
    if (!filer.length) { console.log(`✗ inga ${B.prefix}*.png i app/store/skarmbilder – kör node app/tools/skarmbilder.mjs`); continue; }
    let set = sets.find((s) => s.attributes.screenshotDisplayType === B.typ);
    if (!set) set = (await call('POST', '/v1/appScreenshotSets', { data: { type: 'appScreenshotSets', attributes: { screenshotDisplayType: B.typ }, relationships: { appStoreVersionLocalization: rel('appStoreVersionLocalizations', sv.id) } } })).data;
    const gamla = await alla(`/v1/appScreenshotSets/${set.id}/appScreenshots`);
    if (gamla.length && !args.includes('--om')) { console.log(`- ${B.typ}: ${gamla.length} bilder finns redan (--om byter ut dem)`); continue; }
    for (const g of gamla) await call('DELETE', `/v1/appScreenshots/${g.id}`);
    for (const f of filer) console.log(`  ${B.typ} ${f}: ${await laddaUppBild(set.id, path.join(mapp, f))}`);
    console.log(`✓ ${B.typ}: ${filer.length} bilder`);
  }
}

// ---------- granskning, pris, bygge, skicka ----------
async function granskning() {
  const app = await appen(), v = await versionAv(app);
  // kontaktuppgifterna kopieras från Pixelcitys senaste version (samma person)
  const pv = (await alla(`/v1/apps/${PIXELCITY}/appStoreVersions?filter[platform]=IOS&limit=3`))[0];
  const prd = pv ? await tyst404(call('GET', `/v1/appStoreVersions/${pv.id}/appStoreReviewDetail`)) : null;
  const k = prd?.data?.attributes || {};
  const attr = { contactFirstName: k.contactFirstName || 'Carl', contactLastName: k.contactLastName || 'Palsson', contactEmail: k.contactEmail || 'hello@8bitcat.io', demoAccountRequired: false, notes: TEXT.noter };
  if (k.contactPhone) attr.contactPhone = k.contactPhone; else console.log('- telefonnumret lämnas inte ut av API:t – Carl fyller i Contact phone under App Review Information');
  const rd = await tyst404(call('GET', `/v1/appStoreVersions/${v.id}/appStoreReviewDetail`));
  if (rd?.data) await call('PATCH', `/v1/appStoreReviewDetails/${rd.data.id}`, { data: { type: 'appStoreReviewDetails', id: rd.data.id, attributes: attr } });
  else await call('POST', '/v1/appStoreReviewDetails', { data: { type: 'appStoreReviewDetails', attributes: attr, relationships: { appStoreVersion: rel('appStoreVersions', v.id) } } });
  console.log(`✓ granskning: ${k.contactFirstName} ${k.contactLastName}, ${k.contactEmail}, noter ${TEXT.noter.length} tecken`);
}
async function pris() {
  const app = await appen();
  const punkter = await alla(`/v1/apps/${app.id}/appPricePoints?filter[territory]=USA&limit=200`);
  const gratis = punkter.find((p) => +p.attributes.customerPrice === 0);
  if (!gratis) throw new Error('hittar ingen gratis-prispunkt för USA');
  await call('POST', '/v1/appPriceSchedules', { data: { type: 'appPriceSchedules', relationships: { app: rel('apps', app.id), baseTerritory: rel('territories', 'USA'), manualPrices: { data: [{ type: 'appPrices', id: '${gratis}' }] } } }, included: [{ type: 'appPrices', id: '${gratis}', attributes: { startDate: null }, relationships: { appPricePoint: rel('appPricePoints', gratis.id) } }] });
  console.log('✓ pris: gratis (basland USA)');
  const terr = await alla('/v1/territories?limit=200');
  // utom Kina (fastlandet): spel kräver licens där, och Apples Kina-deklarationer blockerar inskick och saknar API
  const ids = terr.map((t) => t.id);
  await call('POST', '/v2/appAvailabilities', { data: { type: 'appAvailabilities', attributes: { availableInNewTerritories: true }, relationships: { app: rel('apps', app.id), territoryAvailabilities: { data: ids.map((t) => ({ type: 'territoryAvailabilities', id: '${' + t + '}' })) } } }, included: ids.map((t) => ({ type: 'territoryAvailabilities', id: '${' + t + '}', attributes: { available: t !== 'CHN' }, relationships: { territory: rel('territories', t) } })) });
  console.log(`✓ tillgänglig i ${ids.length - 1} länder, inte Kina (och nya länder automatiskt)`);
}
// betald app (Carl 2026-12-08: «$2.99 … allt ingår», ändras direkt): USA som basland, övriga länder räknas om av Apple.
//   node app/tools/asc-app.mjs betalpris [--usd 2.99]      – BARA när Carl sagt till (det ändrar vad appen kostar)
async function betalpris() {
  const usd = args.includes('--usd') ? args[args.indexOf('--usd') + 1] : '2.99';
  const app = await appen();
  const punkter = await alla(`/v1/apps/${app.id}/appPricePoints?filter[territory]=USA&limit=200`);
  const pp = punkter.find((p) => Math.abs(+p.attributes.customerPrice - +usd) < 0.001);
  if (!pp) throw new Error(`hittar ingen prispunkt $${usd} i USA`);
  await call('POST', '/v1/appPriceSchedules', { data: { type: 'appPriceSchedules', relationships: { app: rel('apps', app.id), baseTerritory: rel('territories', 'USA'), manualPrices: { data: [{ type: 'appPrices', id: '${p1}' }] } } }, included: [{ type: 'appPrices', id: '${p1}', attributes: { startDate: null }, relationships: { appPricePoint: rel('appPricePoints', pp.id) } }] });
  console.log(`✓ pris: $${usd} (basland USA, gäller direkt)`);
}
async function bygge() {
  const app = await appen(), v = await versionAv(app);
  const b = (await alla(`/v1/builds?filter[app]=${app.id}&sort=-uploadedDate&limit=3`)).find((x) => x.attributes.processingState === 'VALID');
  if (!b) { console.log('- inget färdigt bygge i ASC än (Codemagic → TestFlight först)'); return false; }
  await call('PATCH', `/v1/appStoreVersions/${v.id}/relationships/build`, { data: { type: 'builds', id: b.id } });
  console.log(`✓ bygge ${b.attributes.version} (${b.attributes.uploadedDate?.slice(0, 10)}) kopplat till ${v.attributes.versionString}`);
  return true;
}
async function skicka() {
  const app = await appen(), v = await versionAv(app);
  const b = await tyst404(call('GET', `/v1/appStoreVersions/${v.id}/build`));
  if (!b?.data) throw new Error('inget bygge kopplat – kör bygge först');
  // 1. ett utkast till inskick (återanvänd ett osänt, så att omförsök inte lämnar nya utkast efter sig)
  const utkast = (await alla(`/v1/reviewSubmissions?filter[app]=${app.id}&filter[platform]=IOS&limit=50`)).filter((r) => r.attributes.state === 'READY_FOR_REVIEW');
  const rs = utkast[0] || (await call('POST', '/v1/reviewSubmissions', { data: { type: 'reviewSubmissions', attributes: { platform: 'IOS' }, relationships: { app: rel('apps', app.id) } } })).data;
  // 2. versionen i utkastet
  const items = await alla(`/v1/reviewSubmissions/${rs.id}/items?include=appStoreVersion,inAppPurchaseVersion&limit=50`);
  if (!items.some((i) => i.relationships?.appStoreVersion?.data?.id === v.id)) await call('POST', '/v1/reviewSubmissionItems', { data: { type: 'reviewSubmissionItems', relationships: { reviewSubmission: rel('reviewSubmissions', rs.id), appStoreVersion: rel('appStoreVersions', v.id) } } });
  console.log(`✓ version ${v.attributes.versionString} i inskicket ${rs.id.slice(0, 8)}`);
  // 3. köpen som är redo – deras "versioner" läggs i SAMMA inskick som appversionen (reviewSubmissionItems med
  //    inAppPurchaseVersion). Det är så första köpen av en typ följer med en appversion via det officiella API:t
  //    (inAppPurchaseSubmissions ger FIRST_CONSUMABLE_MUST_BE_SUBMITTED_ON_VERSION; lärt av tddworks/asc-cli PR #27).
  const iInskick = new Set(items.map((i) => i.relationships?.inAppPurchaseVersion?.data?.id).filter(Boolean));
  for (const iap of await alla(`/v1/apps/${app.id}/inAppPurchasesV2?limit=200`)) {
    // nya köp (READY_TO_SUBMIT) och godkända köp med en ändrad version (t.ex. nya språk 2026-12-02: köpet står kvar
    // som APPROVED, den nya versionen är PREPARE_FOR_SUBMISSION) – men inte köp som redan granskas
    if (['WAITING_FOR_REVIEW', 'IN_REVIEW'].includes(iap.attributes.state)) continue;
    const iv = (await alla(`/v2/inAppPurchases/${iap.id}/versions?limit=20`)).find((x) => ['PREPARE_FOR_SUBMISSION', 'REJECTED', 'DEVELOPER_REJECTED'].includes(x.attributes.state));
    if (!iv) { console.log(`- ${iap.attributes.productId}: ingen version att skicka`); continue; }
    if (iInskick.has(iv.id)) { console.log(`✓ köp redan i inskicket: ${iap.attributes.productId}`); continue; }
    try { await call('POST', '/v1/reviewSubmissionItems', { data: { type: 'reviewSubmissionItems', relationships: { reviewSubmission: rel('reviewSubmissions', rs.id), inAppPurchaseVersion: rel('inAppPurchaseVersions', iv.id) } } }); console.log(`✓ köp med i inskicket: ${iap.attributes.productId}`); }
    catch (e) { throw new Error(`köpet ${iap.attributes.productId} kunde inte läggas i inskicket – skickar INTE: ${e.message.replace(/\s+/g, ' ').slice(0, 400)}`); }
  }
  // 4. skicka
  await call('PATCH', `/v1/reviewSubmissions/${rs.id}`, { data: { type: 'reviewSubmissions', id: rs.id, attributes: { submitted: true } } });
  console.log(`✓ inskickad till App Review: ${v.attributes.versionString} med bygge ${b.data.attributes.version}`);
}

//   node app/tools/asc-app.mjs film <fil.mov|mp4>
async function film() {
  const fil = args.find((a, i) => i > 0 && !a.startsWith('--') && a !== cmd);
  if (!fil || !fs.existsSync(fil)) throw new Error('ange filen: node app/tools/asc-app.mjs film <fil.mov>');
  const app = await appen(), v = await versionAv(app);
  const rd = await tyst404(call('GET', `/v1/appStoreVersions/${v.id}/appStoreReviewDetail`));
  if (!rd?.data) throw new Error('ingen App Review-information – kör granskning först');
  for (const g of await alla(`/v1/appStoreReviewDetails/${rd.data.id}/appStoreReviewAttachments`)) {
    await call('DELETE', `/v1/appStoreReviewAttachments/${g.id}`); console.log(`- gammal bilaga borttagen: ${g.attributes.fileName}`);
  }
  const buf = fs.readFileSync(fil), fileName = path.basename(fil);
  const r = await call('POST', '/v1/appStoreReviewAttachments', { data: { type: 'appStoreReviewAttachments', attributes: { fileName, fileSize: buf.length }, relationships: { appStoreReviewDetail: rel('appStoreReviewDetails', rd.data.id) } } });
  for (const op of r.data.attributes.uploadOperations) {
    const h = {}; for (const x of op.requestHeaders) h[x.name] = x.value;
    const u = await fetch(op.url, { method: op.method, headers: h, body: buf.subarray(op.offset, op.offset + op.length) });
    if (!u.ok) throw new Error(`uppladdningen av ${fileName}: ${u.status} ${await u.text()}`);
  }
  await call('PATCH', `/v1/appStoreReviewAttachments/${r.data.id}`, { data: { type: 'appStoreReviewAttachments', id: r.data.id, attributes: { uploaded: true, sourceFileChecksum: crypto.createHash('md5').update(buf).digest('hex') } } });
  for (let i = 0; i < 40; i++) {
    await new Promise((res) => setTimeout(res, 3000));
    const st = (await call('GET', `/v1/appStoreReviewAttachments/${r.data.id}`)).data.attributes.assetDeliveryState;
    if (st?.state === 'COMPLETE') { console.log(`✓ film uppladdad: ${fileName} (${(buf.length / 1e6).toFixed(1)} MB)`); return; }
    if (st?.state === 'FAILED') throw new Error(`filmen avvisades: ${JSON.stringify(st.errors)}`);
  }
  throw new Error('filmen blev inte klar inom två minuter – kör koll senare');
}

// förhandsfilm (App Preview) för iPhone 6,5" (886×1920, 15–30 s) på alla språk – Carl 12-08: reklamfilmen som förhandsvisning
//   node app/tools/asc-app.mjs forhand app/store/film/trailer.mp4 [--sprak en-US] [--om]
async function forhand() {
  const fil = args.find((a, i) => i > 0 && !a.startsWith('--') && a !== cmd && !(args[i - 1] || '').startsWith('--'));
  if (!fil || !fs.existsSync(fil)) throw new Error('ange filen: node app/tools/asc-app.mjs forhand <fil.mp4>');
  const app = await appen(), v = await versionAv(app);
  const bara = opt('sprak', '') ? opt('sprak', '').split(',') : null;
  const buf = fs.readFileSync(fil), fileName = path.basename(fil), md5 = crypto.createHash('md5').update(buf).digest('hex');
  for (const l of await alla(`/v1/appStoreVersions/${v.id}/appStoreVersionLocalizations`)) {
    if (bara && !bara.includes(l.attributes.locale)) continue;
    const sets = await alla(`/v1/appStoreVersionLocalizations/${l.id}/appPreviewSets`);
    let set = sets.find((x) => x.attributes.previewType === 'IPHONE_65');
    if (!set) set = (await call('POST', '/v1/appPreviewSets', { data: { type: 'appPreviewSets', attributes: { previewType: 'IPHONE_65' }, relationships: { appStoreVersionLocalization: rel('appStoreVersionLocalizations', l.id) } } })).data;
    const gamla = await alla(`/v1/appPreviewSets/${set.id}/appPreviews`);
    if (gamla.length && !args.includes('--om')) { console.log(`- ${l.attributes.locale}: förhandsfilm finns redan (--om byter)`); continue; }
    for (const g of gamla) await call('DELETE', `/v1/appPreviews/${g.id}`);
    const r = await call('POST', '/v1/appPreviews', { data: { type: 'appPreviews', attributes: { fileName, fileSize: buf.length, mimeType: 'video/mp4', previewFrameTimeCode: '00:00:05:00' }, relationships: { appPreviewSet: rel('appPreviewSets', set.id) } } });
    for (const op of r.data.attributes.uploadOperations) {
      const h = {}; for (const x of op.requestHeaders) h[x.name] = x.value;
      const u = await fetch(op.url, { method: op.method, headers: h, body: buf.subarray(op.offset, op.offset + op.length) });
      if (!u.ok) throw new Error(`uppladdningen: ${u.status} ${await u.text()}`);
    }
    await call('PATCH', `/v1/appPreviews/${r.data.id}`, { data: { type: 'appPreviews', id: r.data.id, attributes: { uploaded: true, sourceFileChecksum: md5 } } });
    console.log(`✓ ${l.attributes.locale}: förhandsfilm uppladdad (${(buf.length / 1e6).toFixed(1)} MB), Apple bearbetar den`);
  }
}

// läget för förhandsfilmerna: COMPLETE = klar, FAILED = Apple nekade filen
async function forhandkoll() {
  const app = await appen(), v = await versionAv(app), rakna = {};
  for (const l of await alla(`/v1/appStoreVersions/${v.id}/appStoreVersionLocalizations`)) {
    for (const s of await alla(`/v1/appStoreVersionLocalizations/${l.id}/appPreviewSets`)) {
      for (const p of await alla(`/v1/appPreviewSets/${s.id}/appPreviews`)) {
        const st = p.attributes.assetDeliveryState?.state || '?';
        rakna[st] = (rakna[st] || 0) + 1;
        if (st !== 'COMPLETE') console.log(`  ${l.attributes.locale} ${p.attributes.fileName}: ${st} ${JSON.stringify(p.attributes.assetDeliveryState?.errors || [])}`);
      }
    }
  }
  console.log(`förhandsfilmer: ${JSON.stringify(rakna)}`);
}

// ny App Store-version (t.ex. 1.1) när den förra är ute – texterna och bilderna fylls sedan med version/bilder
async function nyversion() {
  const app = await appen(), vs = opt('version', '');
  if (!/^\d+\.\d+(\.\d+)?$/.test(vs)) throw new Error('ange --version 1.1');
  const alla_ = await alla(`/v1/apps/${app.id}/appStoreVersions?filter[platform]=IOS&limit=10`);
  const f = alla_.find((x) => x.attributes.versionString === vs);
  if (f) { console.log(`- ${vs} finns redan (${f.attributes.appStoreState || f.attributes.appVersionState})`); return; }
  await call('POST', '/v1/appStoreVersions', { data: { type: 'appStoreVersions', attributes: { platform: 'IOS', versionString: vs, copyright: TEXT.copyright, releaseType: 'AFTER_APPROVAL' }, relationships: { app: rel('apps', app.id) } } });
  console.log(`✓ ${app.attributes.name} ${vs} skapad (PREPARE_FOR_SUBMISSION)`);
}
// släpp en godkänd version (PENDING_DEVELOPER_RELEASE) till App Store – körs BARA när Carl sagt till
async function slapp() {
  const app = await appen();
  const v = (await alla(`/v1/apps/${app.id}/appStoreVersions?filter[platform]=IOS&limit=10`)).find((x) => (x.attributes.appStoreState || x.attributes.appVersionState) === 'PENDING_DEVELOPER_RELEASE');
  if (!v) { console.log('- ingen godkänd version som väntar på släpp'); return; }
  await call('POST', '/v1/appStoreVersionReleaseRequests', { data: { type: 'appStoreVersionReleaseRequests', relationships: { appStoreVersion: rel('appStoreVersions', v.id) } } });
  console.log(`✓ ${app.attributes.name} ${v.attributes.versionString} släppt till App Store (syns inom några timmar)`);
}
// versionen går ut av sig själv när Apple godkänt den (i stället för manuellt släpp) – körs BARA när Carl sagt till
async function autoslapp() {
  const app = await appen(), v = await versionAv(app);
  await call('PATCH', `/v1/appStoreVersions/${v.id}`, { data: { type: 'appStoreVersions', id: v.id, attributes: { releaseType: 'AFTER_APPROVAL' } } });
  console.log(`✓ ${app.attributes.name} ${v.attributes.versionString} släpps automatiskt när den är godkänd`);
}

const K = { koll, info, version, bilder, granskning, film, forhand, forhandkoll, pris, betalpris, bygge, skicka, slapp, autoslapp, nyversion, allt: async () => { await info(); await version(); await bilder(); await granskning(); await pris(); await bygge(); console.log('Kvar före inskick: film från iPhone (node app/tools/asc-app.mjs film <fil>) och Carls ja (skicka).'); } };
if (!K[cmd]) { console.log('okänt kommando', cmd); process.exit(1); }
await K[cmd]();
