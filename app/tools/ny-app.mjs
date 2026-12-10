// Knuffrakan som ny iOS-app – så långt det går utan klick (kopierad från kurvkungen/app/tools/ny-app.mjs).
// Kan köras om hur många gånger som helst – det som redan finns lämnas.
//   node app/tools/ny-app.mjs
//   1. App ID io.eightbitcat.knuffrakan hos Apple (App Store Connect API) + förmågan Push Notifications.
//   2. Codemagic-appen för repot 8bitcat/knuffrakan + den hemliga variabeln CERTIFICATE_PRIVATE_KEY (grupp
//      apple_signing). Bygget skapar profilen själv (codemagic.yaml: fetch-signing-files --create), med push.
//   3. Appen i App Store Connect (New App, primärspråk en-US) via Carls Apple ID-session (apple-webb.rb). Är namnet
//      upptaget prövas nästa i NAMN. Sedan EU:s näringsidkarstatus (DSA). App Privacy sätts av apple-privacy.rb
//      (spelet samlar in vänkod och pushkod – inte «inga data»).
// Nycklar: App Store Connect-nyckeln "Codemagic" (Downloads/AuthKey_94H7H2CY53.p8), Codemagic-token
// (.secrets/codemagic.txt), distributionsnyckeln (.secrets/apple-dist-8bitcat.key). Inget hemligt skrivs ut.
import fs from 'fs';
import crypto from 'crypto';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';

const BUNDLE = 'io.eightbitcat.knuffrakan', SKU = 'knuffrakan', REPO = 'https://github.com/8bitcat/knuffrakan.git';
const NAMN = ['Knuffrakan', 'Knuffrakan: Pack Racing', 'Knuffrakan Racing'];   // i den här ordningen om namnet är upptaget
const FORMAGOR = ['PUSH_NOTIFICATIONS'];

// ---------- App Store Connect ----------
const ISS = '08e19ca3-bbeb-4a09-8096-06f1e3eb6e4b', KID = '94H7H2CY53';
const p8 = fs.readFileSync('C:/Users/palss/Downloads/AuthKey_94H7H2CY53.p8', 'utf8');
const b64 = (o) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
const jwt = () => { const now = Math.floor(Date.now() / 1000); const h = b64({ alg: 'ES256', kid: KID, typ: 'JWT' }), p = b64({ iss: ISS, iat: now - 60, exp: now + 540, aud: 'appstoreconnect-v1' }); return `${h}.${p}.${crypto.sign('sha256', Buffer.from(`${h}.${p}`), { key: p8, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`; };
async function asc(method, p, body) {
  const r = await fetch('https://api.appstoreconnect.apple.com' + p, { method, headers: { Authorization: `Bearer ${jwt()}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text(); if (!r.ok) throw new Error(`${method} ${p} → ${r.status}: ${t.slice(0, 400)}`); return t ? JSON.parse(t) : null;
}
let bid = (await asc('GET', `/v1/bundleIds?filter[identifier]=${BUNDLE}`)).data.find((d) => d.attributes.identifier === BUNDLE);
if (bid) console.log(`✓ App ID finns: ${BUNDLE} (${bid.id})`);
else { bid = (await asc('POST', '/v1/bundleIds', { data: { type: 'bundleIds', attributes: { identifier: BUNDLE, name: NAMN[0], platform: 'IOS' } } })).data; console.log(`+ App ID skapat: ${BUNDLE} (${bid.id})`); }
const har = (await asc('GET', `/v1/bundleIds/${bid.id}/bundleIdCapabilities`)).data.map((x) => x.attributes.capabilityType);
for (const typ of FORMAGOR) {
  if (har.includes(typ)) { console.log(`✓ förmåga ${typ}`); continue; }
  await asc('POST', '/v1/bundleIdCapabilities', { data: { type: 'bundleIdCapabilities', attributes: { capabilityType: typ }, relationships: { bundleId: { data: { type: 'bundleIds', id: bid.id } } } } });
  console.log(`+ förmåga ${typ}`);
}

// ---------- Codemagic ----------
const T = fs.readFileSync('C:/Users/palss/.secrets/codemagic.txt', 'utf8').replace(/[\r\n\s]/g, '');
async function cm(method, p, body) {
  const r = await fetch('https://api.codemagic.io' + p, { method, headers: { 'x-auth-token': T, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text(); if (!r.ok) throw new Error(`Codemagic ${method} ${p} → ${r.status}: ${t.slice(0, 300)}`); return t ? JSON.parse(t) : null;
}
const norm = (u) => String(u || '').replace(/\.git$/, '').toLowerCase();
let app = ((await cm('GET', '/apps')).applications || []).find((a) => norm(a.repository?.htmlUrl) === norm(REPO));
if (app) console.log(`✓ Codemagic-appen finns: ${app.appName} (${app._id})`);
else { const j = await cm('POST', '/apps', { repositoryUrl: REPO }); app = j.application || j; console.log(`+ Codemagic-appen tillagd: ${app._id}`); }
const vars = await cm('GET', `/apps/${app._id}/variables`);
if ((vars || []).some((v) => v.key === 'CERTIFICATE_PRIVATE_KEY')) console.log('✓ CERTIFICATE_PRIVATE_KEY finns (apple_signing)');
else {
  await cm('POST', `/apps/${app._id}/variables`, { key: 'CERTIFICATE_PRIVATE_KEY', value: fs.readFileSync('C:/Users/palss/.secrets/apple-dist-8bitcat.key', 'utf8'), group: 'apple_signing', secure: true });
  console.log('+ CERTIFICATE_PRIVATE_KEY lagd som hemlig variabel (apple_signing)');
}

// ---------- appen i App Store Connect + DSA ----------
const RUBY = 'C:/Ruby33-x64/bin/ruby.exe', WEBB = path.join(path.dirname(fileURLToPath(import.meta.url)), 'apple-webb.rb');
const webb = (...x) => { try { return { ok: true, ut: execFileSync(RUBY, [WEBB, ...x], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }) }; } catch (e) { return { ok: false, ut: String(e.stdout || '') + String(e.stderr || '') }; } };
const sista = (s) => s.trim().split('\n').pop();
const hitta = async () => (await asc('GET', `/v1/apps?filter[bundleId]=${BUNDLE}`)).data.find((x) => x.attributes.bundleId === BUNDLE);
let a = await hitta();
for (const namn of NAMN) {
  if (a) break;
  const r = webb('ny-app', BUNDLE, namn, SKU, 'en-US');
  if (/SESSION_UTGANGEN/.test(r.ut)) { console.log('✗ SESSION_UTGANGEN – kör apple-inloggning.ps1 -Tyst och sedan det här igen'); process.exit(2); }
  console.log(r.ok ? `+ ${sista(r.ut)}` : `✗ New App «${namn}»: ${r.ut.trim().split('\n').filter((l) => /error|taken|already|used|name/i.test(l)).slice(0, 3).join(' | ').slice(0, 400) || sista(r.ut)}`);
  a = await hitta();
}
if (a) {
  console.log(`✓ Appen finns i App Store Connect: ${a.attributes.name} – Apple ID ${a.id} (codemagic.yaml APP_STORE_APPLE_ID)`);
  const d = webb('dsa', BUNDLE);
  console.log(d.ok ? `✓ ${sista(d.ut)}` : `✗ EU-status (DSA): ${sista(d.ut)}`);
}
console.log(`Codemagic-app-id: ${app._id}`);
