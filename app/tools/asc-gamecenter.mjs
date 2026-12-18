// Game Center för Backstreet Racing (Knuffrakan) i App Store Connect (förlaga: Frostline Angler) via ASC API (v2-resurserna, 2026-12-14). Läser app/gamecenter.json.
// Samma API-nyckel som asc-app.mjs och ios-linux/asc-xtool.mjs. Skriver aldrig ut nycklar eller tokens.
//   node app/tools/asc-gamecenter.mjs koll      förmågan på App ID:t, Game Center-detaljen, topplistor, prestationer
//                                              (versioner, språk, bilder) och vilken appversion som har Game Center på
//   node app/tools/asc-gamecenter.mjs allt      skapar/uppdaterar allt i gamecenter.json (går att köra om, ändrar bara
//                                              det som skiljer): GAME_CENTER på App ID:t, Game Center på appen,
//                                              topplistor + språk, prestationer + språk + bild, och Game Center på
//                                              appversionen om en redigerbar version finns (steget «version»)
//   node app/tools/asc-gamecenter.mjs version [--version 1.1]   Game Center på appversionen (gameCenterAppVersions)
//   node app/tools/asc-gamecenter.mjs inskick [--version 1.1]   lägger topplistornas och prestationernas nya versioner
//                                              i samma inskick (reviewSubmission) som appversionen. Skickar INTE:
//                                              kör sedan node app/tools/asc-app.mjs skicka, som tar samma utkast.
//   --nya-bilder   (allt) byter prestationsbilder som redan finns, om versionen går att ändra
// Första gången Game Center används måste topplistor och prestationer granskas tillsammans med en appversion
// (Apple: «submit them with a new version of your app») – därför «version» + «inskick» när 1.1 finns i ASC.
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ISS = '08e19ca3-bbeb-4a09-8096-06f1e3eb6e4b', KID = '94H7H2CY53';
const KEYFILE = 'C:/Users/palss/Downloads/AuthKey_94H7H2CY53.p8';
const BUNDLE = 'io.eightbitcat.knuffrakan', APPID = '6845650949', PREFIX = 'knuffrakan.';
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
const flagga = (n) => args.includes('--' + n);
const cmd = args.find((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1] === '--version')) || 'koll';

const key = fs.readFileSync(KEYFILE, 'utf8');
const b64 = (o) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
function jwt() {
  const now = Math.floor(Date.now() / 1000);
  const h = b64({ alg: 'ES256', kid: KID, typ: 'JWT' }), p = b64({ iss: ISS, iat: now - 60, exp: now + 1140, aud: 'appstoreconnect-v1' });
  return `${h}.${p}.${crypto.sign('sha256', Buffer.from(`${h}.${p}`), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
}
const API = 'https://api.appstoreconnect.apple.com';
// 429: alla sessioner delar nyckeln – vänta och försök igen (som asc-xtool.mjs)
// högst ett anrop var 3:e sekund (~1 200/h av nyckelns 3 600/h) och 60 s paus vid 429 (tornet 2026-12-15: nyckeln delas av alla sessioner)
let senast = 0;
async function call(method, p, body, forsok = 0) {
  // tornets gemensamma paus (D:/GamesProjects/_lock/asc-paus.json, {till: ms}) gäller även mitt i en körning
  for (;;) {
    let till = 0; try { till = JSON.parse(fs.readFileSync('D:/GamesProjects/_lock/asc-paus.json', 'utf8')).till || 0; } catch { /* ingen paus */ }
    if (Date.now() >= till) break;
    console.log(`ASC-paus (tornet) till ${new Date(till).toLocaleTimeString('sv-SE')} – väntar`);
    await new Promise((res) => setTimeout(res, Math.min(till - Date.now() + 1000, 60000)));
  }
  const vanta = senast + 3000 - Date.now(); if (vanta > 0) await new Promise((res) => setTimeout(res, vanta));
  senast = Date.now();
  const r = await fetch(p.startsWith('http') ? p : API + p, { method, headers: { Authorization: `Bearer ${jwt()}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  if (r.status === 429 && forsok < 40) {
    const vant = 60;
    console.log(`ASC svarar 429 (för många anrop) – väntar ${vant} s och försöker igen`);
    await new Promise((res) => setTimeout(res, vant * 1000));
    return call(method, p, body, forsok + 1);
  }
  const txt = await r.text(); let j = null; try { j = JSON.parse(txt); } catch { /* tomt */ }
  if (!r.ok) { const e = new Error(`${method} ${p} → ${r.status}: ${txt.slice(0, 1200)}`); e.status = r.status; throw e; }
  return j;
}
async function alla(p) { const out = []; let next = p; while (next) { const j = await call('GET', next); out.push(...(j.data || [])); next = j.links?.next || null; } return out; }
const tyst404 = (pr) => pr.catch((e) => { if (e.status === 404) return null; throw e; });
const rel = (type, id) => ({ data: { type, id } });
const kort = (e) => e.message.replace(/\s+/g, ' ').slice(0, 700);

// ---------- specen ----------
// spelets språkkoder → App Store Connects (samma som appens språk i ASC)
const LOKAL = { sv: 'sv', en: 'en-US', de: 'de-DE', fr: 'fr-FR', es: 'es-ES', it: 'it', nl: 'nl-NL', pl: 'pl', pt: 'pt-BR', fi: 'fi', da: 'da', nb: 'no', no: 'no', tr: 'tr', cs: 'cs', id: 'id', ja: 'ja', ko: 'ko', zh: 'zh-Hans' };
const asc = (k) => (k.includes('-') ? k : LOKAL[k] || k);
const REDIGERBAR = ['PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED'];
const SPEC = JSON.parse(fs.readFileSync(path.join(APP, 'gamecenter.json'), 'utf8'));
SPEC.leaderboards ||= []; SPEC.achievements ||= [];

function bildMatt(fil) {
  const b = fs.readFileSync(fil);
  if (b.subarray(1, 4).toString() === 'PNG') return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), typ: 'png' };
  if (b[0] === 0xff && b[1] === 0xd8) {
    for (let i = 2; i < b.length - 9;) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1], len = b.readUInt16BE(i + 2);
      if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { w: b.readUInt16BE(i + 7), h: b.readUInt16BE(i + 5), typ: 'jpg' };
      i += 2 + len;
    }
  }
  return null;
}
function kontrollera() {
  const fel = [], sett = new Set();
  for (const [lista, slag] of [[SPEC.leaderboards, 'topplista'], [SPEC.achievements, 'prestation']]) for (const x of lista) {
    if (!/^[a-z0-9_]+$/.test(x.id || '')) fel.push(`${slag} «${x.id}»: id ska vara a–z, 0–9 eller _`);
    if (sett.has(x.id)) fel.push(`id «${x.id}» finns två gånger (topplistor och prestationer delar namnrymd här)`);
    sett.add(x.id);
    if (!x.namn?.sv || !x.namn?.en) fel.push(`${slag} ${x.id}: namn.sv och namn.en behövs`);
  }
  let summa = 0;
  for (const a of SPEC.achievements) {
    if (!Number.isInteger(a.poang) || a.poang < 0 || a.poang > 100) fel.push(`prestation ${a.id}: poang ska vara ett heltal 0–100`);
    summa += a.poang || 0;
    for (const k of Object.keys(a.namn || {})) if (!a.fore?.[k] || !a.efter?.[k]) fel.push(`prestation ${a.id}: språket ${k} saknar fore/efter`);
    if (a.bild) {
      const f = path.resolve(APP, a.bild);
      if (!fs.existsSync(f)) { fel.push(`prestation ${a.id}: bilden ${a.bild} saknas`); continue; }
      const m = bildMatt(f);
      if (!m || m.w !== m.h || ![512, 1024].includes(m.w)) fel.push(`prestation ${a.id}: ${a.bild} ska vara PNG/JPEG 512×512 eller 1024×1024 (är ${m ? m.w + '×' + m.h : 'okänt format'})`);
    }
  }
  if (summa > 1000) fel.push(`prestationerna ger ${summa} poäng – högst 1000 per app`);
  if (fel.length) throw new Error('gamecenter.json:\n  ' + fel.join('\n  '));
}

// ---------- App ID, Game Center-detalj, appversion ----------
async function bundleId() {
  const b = (await call('GET', `/v1/bundleIds?filter[identifier]=${BUNDLE}&limit=5`)).data.find((x) => x.attributes.identifier === BUNDLE);
  if (!b) throw new Error(`inget App ID ${BUNDLE}`);
  return b;
}
async function formaga(sla_pa) {
  const bid = await bundleId();
  const caps = (await alla(`/v1/bundleIds/${bid.id}/bundleIdCapabilities`)).map((c) => c.attributes.capabilityType);
  if (caps.includes('GAME_CENTER')) { console.log(`✓ App ID ${BUNDLE}: GAME_CENTER på (${caps.join(', ')})`); return; }
  if (!sla_pa) { console.log(`✗ App ID ${BUNDLE}: GAME_CENTER saknas (${caps.join(', ')}) – allt slår på den`); return; }
  await call('POST', '/v1/bundleIdCapabilities', { data: { type: 'bundleIdCapabilities', attributes: { capabilityType: 'GAME_CENTER' }, relationships: { bundleId: rel('bundleIds', bid.id) } } });
  console.log(`✓ GAME_CENTER påslagen på App ID ${BUNDLE} (gamla profiler blir ogiltiga – bygg.sh/asc-xtool.mjs signering gör en ny)`);
}
async function detalj(skapa) {
  const j = await tyst404(call('GET', `/v1/apps/${APPID}/gameCenterDetail`));
  if (j?.data) return j.data;
  if (!skapa) return null;
  const d = (await call('POST', '/v1/gameCenterDetails', { data: { type: 'gameCenterDetails', relationships: { app: rel('apps', APPID) } } })).data;
  console.log(`✓ Game Center påslaget för appen (gameCenterDetail ${d.id})`);
  return d;
}
async function appversioner() { return alla(`/v1/apps/${APPID}/appStoreVersions?filter[platform]=IOS&limit=20`); }
const vstate = (v) => v.attributes.appStoreState || v.attributes.appVersionState;
async function redigerbarVersion() {
  const vs = await appversioner(), onskad = opt('version', '');
  const kand = vs.filter((v) => (!onskad || v.attributes.versionString === onskad) && /PREPARE_FOR_SUBMISSION|DEVELOPER_REJECTED|^REJECTED|METADATA_REJECTED|INVALID_BINARY/.test(vstate(v)));
  return { v: kand[0] || null, vs };
}

// ---------- gemensamt för topplistor och prestationer ----------
const SLAG = {
  lb: { typ: 'gameCenterLeaderboards', vtyp: 'gameCenterLeaderboardVersions', ltyp: 'gameCenterLeaderboardLocalizations', lista: 'gameCenterLeaderboardsV2', relV: 'leaderboard', item: 'gameCenterLeaderboardVersion', namn: 'topplista' },
  ach: { typ: 'gameCenterAchievements', vtyp: 'gameCenterAchievementVersions', ltyp: 'gameCenterAchievementLocalizations', lista: 'gameCenterAchievementsV2', relV: 'achievement', item: 'gameCenterAchievementVersion', namn: 'prestation' },
};
async function finns(gcd, s) { return gcd ? alla(`/v1/gameCenterDetails/${gcd.id}/${SLAG[s].lista}?limit=200`) : []; }
async function versioner(s, id) {
  return (await alla(`/v2/${SLAG[s].typ}/${id}/versions?limit=50`)).sort((a, b) => (b.attributes.version || 0) - (a.attributes.version || 0));
}
async function lokaler(s, vid) { return alla(`/v2/${SLAG[s].vtyp}/${vid}/localizations?limit=50`); }

function lbAttr(l) {
  const a = { defaultFormatter: l.format || 'INTEGER', referenceName: l.referens || l.namn.en, submissionType: l.typ || 'BEST_SCORE', scoreSortType: l.sort || 'DESC', visibility: l.dold ? 'HIDE_FOR_ALL' : 'SHOW_FOR_ALL' };
  if (l.min != null) a.scoreRangeStart = String(l.min);
  if (l.max != null) a.scoreRangeEnd = String(l.max);
  if (l.recurring) Object.assign(a, { recurrenceStartDate: l.recurring.start, recurrenceDuration: l.recurring.duration || 'PT168H', recurrenceRule: l.recurring.rule || 'FREQ=DAILY;INTERVAL=7' });
  return a;
}
function achAttr(a) { return { referenceName: a.referens || a.namn.en, points: a.poang, showBeforeEarned: !a.dold, repeatable: !!a.upprepbar }; }
function lbText(l, k) { const t = { name: l.namn[k] }; if (l.enhet?.[k] != null) t.formatterSuffix = l.enhet[k]; if (l.enhetEtt?.[k] != null) t.formatterSuffixSingular = l.enhetEtt[k]; if (l.beskrivning?.[k]) t.description = l.beskrivning[k]; return t; }
function achText(a, k) { return { name: a.namn[k], beforeEarnedDescription: a.fore[k], afterEarnedDescription: a.efter[k] }; }
const lika = (x, y) => {
  if (x == null && y == null) return true;
  if (typeof y === 'string' && /^\d{4}-\d\d-\d\dT/.test(y)) return Date.parse(x) === Date.parse(y);
  if (typeof y === 'string' && y !== '' && !isNaN(Number(y)) && x != null && !isNaN(Number(x))) return Number(x) === Number(y);
  return x === y;
};
const skillnad = (har, vill) => Object.fromEntries(Object.entries(vill).filter(([k, v]) => !lika(har?.[k], v)));

// skapa resursen (med sin första version i samma anrop) eller uppdatera det som skiljer
async function upsert(s, gcd, x, attr, befintliga) {
  const S = SLAG[s], vendor = PREFIX + x.id;
  const har = befintliga.find((b) => b.attributes.vendorIdentifier === vendor);
  if (!har) {
    const ny = (await call('POST', `/v2/${S.typ}`, {
      data: { type: S.typ, attributes: { ...attr, vendorIdentifier: vendor }, relationships: { gameCenterDetail: rel('gameCenterDetails', gcd.id), versions: { data: [{ type: S.vtyp, id: '${v1}' }] } } },
      included: [{ type: S.vtyp, id: '${v1}' }],
    })).data;
    console.log(`✓ ${S.namn} skapad: ${vendor} (${ny.id})`);
    return ny;
  }
  const diff = skillnad(har.attributes, attr);
  if (Object.keys(diff).length) {
    try {
      await call('PATCH', `/v2/${S.typ}/${har.id}`, { data: { type: S.typ, id: har.id, attributes: diff } });
      console.log(`✓ ${S.namn} ${vendor}: ändrat ${Object.keys(diff).join(', ')}`);
    } catch (e) { console.log(`✗ ${S.namn} ${vendor}: kunde inte ändra ${Object.keys(diff).join(', ')} – ${kort(e)}`); }
  } else console.log(`✓ ${S.namn} ${vendor} oförändrad (${har.id})`);
  return har;
}

// språken (och prestationsbilden) på senaste versionen; en ny version görs bara om något måste ändras i en låst
async function texter(s, res, x, textAv) {
  const S = SLAG[s], vendor = PREFIX + x.id;
  let vs = await versioner(s, res.id), v = vs[0];
  const onskat = Object.keys(x.namn).map((k) => [asc(k), textAv(x, k)]);
  const behov = async (ver) => {
    const ls = ver ? await lokaler(s, ver.id) : [];
    return { ls, andra: onskat.filter(([loc, t]) => { const l = ls.find((y) => y.attributes.locale === loc); return !l || Object.keys(skillnad(l.attributes, t)).length; }) };
  };
  let { ls, andra } = await behov(v);
  const bildSaknas = s === 'ach' && x.bild ? await bilderSaknas(ls, onskat) : false;
  if (!andra.length && !bildSaknas && !(s === 'ach' && x.bild && flagga('nya-bilder'))) { console.log(`  ✓ språk ${onskat.map(([l]) => l).join(', ')} oförändrade (version ${v?.attributes.version} ${v?.attributes.state})`); return; }
  if (!v || !REDIGERBAR.includes(v.attributes.state)) {
    if (v && ['WAITING_FOR_REVIEW', 'IN_REVIEW', 'READY_FOR_REVIEW', 'PENDING_RELEASE'].includes(v.attributes.state)) {
      console.log(`  ✗ ${vendor}: version ${v.attributes.version} är ${v.attributes.state} – texterna ändras när granskningen är klar`); return;
    }
    v = (await call('POST', `/v2/${S.vtyp}`, { data: { type: S.vtyp, relationships: { [S.relV]: rel(S.typ, res.id) } } })).data;
    console.log(`  ✓ ny version ${v.attributes.version} av ${vendor} (${v.attributes.state})`);
    ({ ls, andra } = await behov(v));
  }
  // språken och bilderna parallellt (2026-12-15: en i taget tog ~5 min per prestation, 43 prestationer × 15 språk)
  await pool(onskat, async ([loc, t]) => {
    const l = ls.find((y) => y.attributes.locale === loc);
    try {
      if (!l) {
        const ny = (await call('POST', `/v2/${S.ltyp}`, { data: { type: S.ltyp, attributes: { locale: loc, ...t }, relationships: { version: rel(S.vtyp, v.id) } } })).data;
        ls.push(ny);
        console.log(`  ✓ ${loc}: «${t.name}» skapad`);
      } else {
        const d = skillnad(l.attributes, t);
        if (Object.keys(d).length) { await call('PATCH', `/v2/${S.ltyp}/${l.id}`, { data: { type: S.ltyp, id: l.id, attributes: d } }); console.log(`  ✓ ${loc}: ${Object.keys(d).join(', ')} ändrat`); }
      }
    } catch (e) { console.log(`  ✗ ${vendor} ${loc}: ${kort(e)}`); }
  });
  if (s === 'ach' && x.bild) await pool(onskat, async ([loc]) => {
    const l = ls.find((y) => y.attributes.locale === loc);
    if (l) await bild(l, path.resolve(APP, x.bild)).catch((e) => console.log(`  ✗ bild ${vendor} ${loc}: ${kort(e)}`));
  });
}

// ett i taget (n = 1): nyckeln delas av alla sessioner, och 15 parallella gav 429 (2026-12-15)
async function pool(lista, f, n = 1) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, lista.length) }, async () => { while (i < lista.length) await f(lista[i++]); }));
}

// ---------- prestationsbilder (en per språk, Apple kräver det) ----------
async function bildAv(l) { const j = await tyst404(call('GET', `/v2/gameCenterAchievementLocalizations/${l.id}/image`)); return j?.data || null; }
async function bilderSaknas(ls, onskat) {
  for (const [loc] of onskat) { const l = ls.find((y) => y.attributes.locale === loc); const im = l && (await bildAv(l)); if (!im || !['COMPLETE', 'UPLOAD_COMPLETE'].includes(im.attributes?.assetDeliveryState?.state)) return true; }
  return false;
}
async function bild(l, fil) {
  const har = await bildAv(l);
  // en bild som aldrig blev uppladdad (t.ex. avbruten körning) räknas inte: ta bort och ladda upp igen
  const klar = har && ['COMPLETE', 'UPLOAD_COMPLETE'].includes(har.attributes?.assetDeliveryState?.state);
  if (klar && !flagga('nya-bilder')) return;
  if (har) { await call('DELETE', `/v2/gameCenterAchievementImages/${har.id}`); console.log(`  - gammal bild borttagen (${l.attributes.locale})`); }
  const data = fs.readFileSync(fil);
  const im = (await call('POST', '/v2/gameCenterAchievementImages', { data: { type: 'gameCenterAchievementImages', attributes: { fileName: path.basename(fil), fileSize: data.length }, relationships: { localization: rel('gameCenterAchievementLocalizations', l.id) } } })).data;
  for (const op of im.attributes.uploadOperations || []) {
    const headers = Object.fromEntries((op.requestHeaders || []).map((h) => [h.name, h.value]));
    const r = await fetch(op.url, { method: op.method, headers, body: data.subarray(op.offset, op.offset + op.length) });
    if (!r.ok) throw new Error(`uppladdningen: ${r.status} ${(await r.text()).slice(0, 300)}`);
  }
  await call('PATCH', `/v2/gameCenterAchievementImages/${im.id}`, { data: { type: 'gameCenterAchievementImages', id: im.id, attributes: { uploaded: true } } });
  for (let i = 0; i < 10; i++) {
    const st = (await call('GET', `/v2/gameCenterAchievementImages/${im.id}`)).data.attributes.assetDeliveryState;
    if (st?.state === 'COMPLETE') { console.log(`  ✓ bild ${path.basename(fil)} (${l.attributes.locale})`); return; }
    if (st?.state === 'FAILED') throw new Error(JSON.stringify(st.errors || []));
    await new Promise((r) => setTimeout(r, 5000));
  }
  console.log(`  - bild ${path.basename(fil)} (${l.attributes.locale}) uppladdad, Apple bearbetar den fortfarande`);
}

// ---------- Game Center på appversionen ----------
async function version() {
  const { v, vs } = await redigerbarVersion();
  if (!v) {
    console.log(`- ingen redigerbar appversion${opt('version', '') ? ' ' + opt('version') : ''} (${vs.map((x) => `${x.attributes.versionString} ${vstate(x)}`).join(', ')}).`);
    console.log('  Game Center slås på för versionen när 1.1 finns: node app/tools/asc-app.mjs nyversion --version 1.1, sedan asc-gamecenter.mjs version');
    return null;
  }
  const har = await tyst404(call('GET', `/v1/appStoreVersions/${v.id}/gameCenterAppVersion`));
  if (har?.data) {
    if (har.data.attributes.enabled === false) { await call('PATCH', `/v1/gameCenterAppVersions/${har.data.id}`, { data: { type: 'gameCenterAppVersions', id: har.data.id, attributes: { enabled: true } } }); console.log(`✓ Game Center påslaget igen för ${v.attributes.versionString}`); }
    else console.log(`✓ Game Center är på för version ${v.attributes.versionString} (${vstate(v)})`);
    return v;
  }
  try {
    const ny = (await call('POST', '/v1/gameCenterAppVersions', { data: { type: 'gameCenterAppVersions', relationships: { appStoreVersion: rel('appStoreVersions', v.id) } } })).data;
    console.log(`✓ Game Center påslaget för version ${v.attributes.versionString} (gameCenterAppVersion ${ny.id})`);
  } catch (e) { console.log(`✗ Game Center kunde inte slås på för ${v.attributes.versionString}: ${kort(e)}`); }
  return v;
}

// ---------- inskick: GC-versionerna i samma reviewSubmission som appversionen (skickar inte) ----------
async function inskick() {
  const { v } = await redigerbarVersion();
  if (!v) throw new Error('ingen redigerbar appversion – skapa 1.1 först (asc-app.mjs nyversion --version 1.1)');
  await version();
  const gcd = await detalj(false);
  if (!gcd) throw new Error('Game Center är inte på för appen – kör allt först');
  const rss = await alla(`/v1/reviewSubmissions?filter[app]=${APPID}&filter[platform]=IOS&limit=50`);
  let rs = null;
  for (const r of rss.filter((x) => ['UNRESOLVED_ISSUES', 'READY_FOR_REVIEW'].includes(x.attributes.state))) {
    const it = await alla(`/v1/reviewSubmissions/${r.id}/items?limit=50`);
    if (it.some((i) => i.relationships?.appStoreVersion?.data?.id === v.id)) { rs = r; break; }
  }
  rs ||= rss.find((r) => r.attributes.state === 'READY_FOR_REVIEW');
  if (!rs) rs = (await call('POST', '/v1/reviewSubmissions', { data: { type: 'reviewSubmissions', attributes: { platform: 'IOS' }, relationships: { app: rel('apps', APPID) } } })).data;
  const items = await alla(`/v1/reviewSubmissions/${rs.id}/items?limit=50`);
  if (!items.some((i) => i.relationships?.appStoreVersion?.data?.id === v.id)) {
    await call('POST', '/v1/reviewSubmissionItems', { data: { type: 'reviewSubmissionItems', relationships: { reviewSubmission: rel('reviewSubmissions', rs.id), appStoreVersion: rel('appStoreVersions', v.id) } } });
    console.log(`✓ version ${v.attributes.versionString} i inskicket ${rs.id.slice(0, 8)}`);
  }
  const iInskick = new Set(items.flatMap((i) => [i.relationships?.gameCenterLeaderboardVersion?.data?.id, i.relationships?.gameCenterAchievementVersion?.data?.id]).filter(Boolean));
  for (const s of ['lb', 'ach']) for (const res of await finns(gcd, s)) {
    if (!res.attributes.vendorIdentifier?.startsWith(PREFIX) || res.attributes.archived) continue;
    const gv = (await versioner(s, res.id)).find((x) => REDIGERBAR.includes(x.attributes.state));
    if (!gv) continue;
    if (iInskick.has(gv.id)) { console.log(`✓ redan i inskicket: ${res.attributes.vendorIdentifier}`); continue; }
    // en prestation utan färdig bild på alla språk ger 409 på hela inskicket: den väntar till nästa version (2026-12-15)
    if (s === 'ach') {
      const spec = SPEC.achievements.find((a) => PREFIX + a.id === res.attributes.vendorIdentifier);
      const ls = await lokaler(s, gv.id);
      let klar = !!spec && ls.length >= Object.keys(spec.namn || {}).length;
      for (const l of klar ? ls : []) { const im = await bildAv(l); if (!im || !['COMPLETE', 'UPLOAD_COMPLETE'].includes(im.attributes?.assetDeliveryState?.state)) { klar = false; break; } }
      if (!klar) { console.log(`- väntar till nästa version (bild eller språk saknas): ${res.attributes.vendorIdentifier}`); continue; }
    }
    try {
      await call('POST', '/v1/reviewSubmissionItems', { data: { type: 'reviewSubmissionItems', relationships: { reviewSubmission: rel('reviewSubmissions', rs.id), [SLAG[s].item]: rel(SLAG[s].vtyp, gv.id) } } });
      console.log(`✓ med i inskicket: ${res.attributes.vendorIdentifier} (version ${gv.attributes.version})`);
    } catch (e) { console.log(`✗ ${res.attributes.vendorIdentifier} kunde inte läggas i inskicket: ${kort(e)}`); }
  }
  console.log(`Inskicket ${rs.id} (${rs.attributes.state}) är INTE skickat. Skicka med: node app/tools/asc-app.mjs skicka`);
}

// ---------- kommandon ----------
async function koll() {
  await formaga(false);
  const gcd = await detalj(false);
  console.log(gcd ? `✓ Game Center på för appen (gameCenterDetail ${gcd.id})` : '✗ Game Center är inte på för appen (allt slår på det)');
  for (const v of await appversioner()) {
    const g = await tyst404(call('GET', `/v1/appStoreVersions/${v.id}/gameCenterAppVersion`));
    console.log(`  appversion ${v.attributes.versionString} ${vstate(v)}: Game Center ${g?.data ? (g.data.attributes.enabled === false ? 'av' : 'på') : 'inte påslaget'}`);
  }
  if (!gcd) return;
  for (const s of ['lb', 'ach']) {
    const lista = await finns(gcd, s), spec = s === 'lb' ? SPEC.leaderboards : SPEC.achievements;
    console.log(`${s === 'lb' ? 'Topplistor' : 'Prestationer'}: ${lista.length} i ASC, ${spec.length} i gamecenter.json`);
    for (const r of lista) {
      const a = r.attributes;
      const extra = s === 'lb' ? `${a.defaultFormatter} ${a.submissionType} ${a.scoreSortType} ${a.scoreRangeStart ?? ''}–${a.scoreRangeEnd ?? ''}${a.recurrenceRule ? ` återkommande ${a.recurrenceRule} ${a.recurrenceDuration} från ${a.recurrenceStartDate}` : ''}` : `${a.points} p ${a.showBeforeEarned ? 'synlig' : 'dold'}${a.repeatable ? ' upprepbar' : ''}`;
      console.log(`  ${a.vendorIdentifier} «${a.referenceName}» ${extra}${a.archived ? ' ARKIVERAD' : ''}${spec.some((x) => PREFIX + x.id === a.vendorIdentifier) ? '' : ' (inte i gamecenter.json)'}`);
      for (const v of await versioner(s, r.id)) {
        const ls = await lokaler(s, v.id);
        const txt = [];
        for (const l of ls) txt.push(`${l.attributes.locale} «${l.attributes.name}»${l.attributes.formatterSuffix != null ? ` [${l.attributes.formatterSuffix}]` : ''}${s === 'ach' ? ((await bildAv(l)) ? ' +bild' : ' UTAN BILD') : ''}`);
        console.log(`    version ${v.attributes.version} ${v.attributes.state}: ${txt.join(', ') || 'inga språk'}`);
      }
    }
    for (const x of spec) if (!lista.some((r) => r.attributes.vendorIdentifier === PREFIX + x.id)) console.log(`  ${PREFIX}${x.id} SAKNAS i ASC (allt skapar den)`);
  }
}

async function allt() {
  kontrollera();
  await formaga(true);
  const gcd = await detalj(true);
  const lbs = await finns(gcd, 'lb');
  for (const l of SPEC.leaderboards) {
    try { const r = await upsert('lb', gcd, l, lbAttr(l), lbs); await texter('lb', r, l, lbText); }
    catch (e) { console.log(`✗ topplista ${PREFIX}${l.id}: ${kort(e)}`); process.exitCode = 1; }
  }
  const achs = await finns(gcd, 'ach');
  for (const a of SPEC.achievements) {
    try { const r = await upsert('ach', gcd, a, achAttr(a), achs); await texter('ach', r, a, achText); }
    catch (e) { console.log(`✗ prestation ${PREFIX}${a.id}: ${kort(e)}`); process.exitCode = 1; }
  }
  await version();
}

const kor = { koll, allt, version, inskick }[cmd];
if (!kor) { console.log('kommandon: koll | allt [--nya-bilder] | version [--version 1.1] | inskick [--version 1.1]'); process.exit(1); }
kor().catch((e) => { console.error('FEL', e.message); process.exit(1); });
