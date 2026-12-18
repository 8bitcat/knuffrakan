// Händelser i App Store (In-App Events) för Kurvkungen via API (1.2, bonus 11/E5). Händelsen syns på produktsidan och i
// sökresultaten och kan lyftas av Apple på fliken Spel – på alla språk som har en text här. Samma upplägg som Smartphone
// Empire (mobilfabriken/app/tools/asc-event.mjs). Spelets egen sida av händelsen: js/handelse.js (samma datum).
// Länken kurvkungen://mars öppnar GP-stegen (js/main.js parseLink).
// Nyckeln (94H7H2CY53, App Manager) läses bara för att signera anropen – skrivs aldrig ut.
//   node app/tools/asc-event.mjs koll                  bara texternas längd (inget anrop)
//   node app/tools/asc-event.mjs lage                  händelserna och deras läge
//   node app/tools/asc-event.mjs skapa [id]            skapa/uppdatera händelsen, texterna och tiderna
//   node app/tools/asc-event.mjs bilder <id>           kortet (1920×1080) och sidan (1080×1920) ur app/store/event/<id>/ (samma för alla språk)
//   node app/tools/asc-event.mjs skicka <id> [--submission <id>]   till App Review (i en befintlig reviewSubmission om den anges)
// Bilderna görs med tools/eventbilder.mjs. Apple: inga emojier i texterna.
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const ISS = '08e19ca3-bbeb-4a09-8096-06f1e3eb6e4b', KID = '94H7H2CY53', APP = '6845627013';
const APPMAPP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const key = fs.readFileSync('C:/Users/palss/Downloads/AuthKey_94H7H2CY53.p8', 'utf8');
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
function jwt() {
  const n = Math.floor(Date.now() / 1000);
  const h = b64({ alg: 'ES256', kid: KID, typ: 'JWT' }), p = b64({ iss: ISS, iat: n, exp: n + 1200, aud: 'appstoreconnect-v1' });
  return `${h}.${p}.${crypto.sign('sha256', Buffer.from(`${h}.${p}`), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
}
const API = 'https://api.appstoreconnect.apple.com';
// tornets gemensamma paus (D:/GamesProjects/_lock/asc-paus.json) och 429 → vänta och försök igen (som asc-gamecenter.mjs)
let senastAnrop = 0;
async function asfetch(url, opt) {
  for (let forsok = 0; ; forsok++) {
    for (;;) {
      let till = 0; try { till = JSON.parse(fs.readFileSync('D:/GamesProjects/_lock/asc-paus.json', 'utf8')).till || 0; } catch { /* ingen paus */ }
      if (Date.now() >= till) break;
      console.log(`ASC-paus (tornet) till ${new Date(till).toLocaleTimeString('sv-SE')} – väntar`);
      await new Promise((res) => setTimeout(res, Math.min(till - Date.now() + 1000, 60000)));
    }
    const v = senastAnrop + 1500 - Date.now(); if (v > 0) await new Promise((res) => setTimeout(res, v));
    senastAnrop = Date.now();
    if (opt && opt.headers && opt.headers.Authorization) opt.headers.Authorization = `Bearer ${jwt()}`;   // ny token efter lång väntan
    const r = await fetch(url, opt);
    if (r.status !== 429 || forsok >= 40) return r;
    console.log('ASC svarar 429 (för många anrop) – väntar 60 s och försöker igen');
    await new Promise((res) => setTimeout(res, 60000));
  }
}
async function call(method, p, body) {
  const r = await asfetch(p.startsWith('http') ? p : API + p, { method, headers: { Authorization: `Bearer ${jwt()}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const txt = await r.text();
  let j = null; try { j = JSON.parse(txt); } catch { /* tomt */ }
  if (!r.ok) { const e = new Error(`${method} ${p} → ${r.status}: ${txt.slice(0, 900)}`); e.status = r.status; throw e; }
  return j;
}
const get = (p) => call('GET', p);
async function alla(p) { const out = []; let next = p; while (next) { const j = await get(next); out.push(...(j.data || [])); next = j.links?.next || null; } return out; }
const steg = async (namn, fn) => { try { const r = await fn(); console.log(`✓ ${namn}${r ? ' – ' + r : ''}`); } catch (e) { console.log(`✗ ${namn}\n  ${e.message}`); process.exitCode = 1; } };

// App Store-språken (spelets 15)
export const SPRAK = ['en-US', 'sv', 'de-DE', 'fr-FR', 'es-ES', 'it', 'pt-BR', 'nl-NL', 'no', 'da', 'fi', 'pl', 'tr', 'id', 'cs'];
// text per språk: [namn ≤30, kort ≤50, lång ≤120]
export const EVENTS = {
  // Marsveckan lanserar utbyggnaden Mars (tre banor, MARS GP och RÖDA PLANETENS GP). I spelet: en gåva per dag och dagens
  // uppdrag (vinn på en Marsbana → 1 500 KR och 15 guld). Svensk tid 22 dec 00:00 – 5 jan 23:59.
  marsveckan: {
    ref: 'Mars Week 2026', lank: 'kurvkungen://mars', badge: 'MAJOR_UPDATE', purpose: 'APPROPRIATE_FOR_ALL_USERS', priority: 'HIGH',
    publish: '2026-12-19T08:00:00Z', start: '2026-12-21T23:00:00Z', slut: '2027-01-05T22:59:00Z',
    text: {
      'en-US': ['Mars Week', 'Race the new Mars world in low gravity', 'Three new Mars tracks, two new Grand Prix and a gift every day. Win on Mars each day for extra credits and gold.'],
      sv: ['Marsveckan', 'Kör den nya Marsvärlden i låg gravitation', 'Tre nya Marsbanor, två nya Grand Prix och en gåva varje dag. Vinn på Mars varje dag för extra KR och guld.'],
      'de-DE': ['Mars-Woche', 'Rase durch die neue Mars-Welt', 'Drei neue Mars-Strecken, zwei neue Grand Prix und jeden Tag ein Geschenk. Gewinne täglich auf dem Mars für Extra-Gold.'],
      'fr-FR': ['La semaine de Mars', 'Pilote sur Mars en faible gravité', 'Trois circuits sur Mars, deux nouveaux Grands Prix et un cadeau par jour. Gagne sur Mars chaque jour pour plus d\'or.'],
      'es-ES': ['La semana de Marte', 'Corre en Marte con baja gravedad', 'Tres circuitos en Marte, dos Grandes Premios nuevos y un regalo diario. Gana en Marte cada día y consigue oro extra.'],
      it: ['La settimana di Marte', 'Corri su Marte in bassa gravità', 'Tre nuovi circuiti su Marte, due nuovi Gran Premi e un regalo al giorno. Vinci su Marte ogni giorno per oro extra.'],
      'pt-BR': ['Semana de Marte', 'Corra em Marte com baixa gravidade', 'Três pistas em Marte, dois Grandes Prêmios novos e um presente por dia. Vença em Marte todo dia e ganhe ouro extra.'],
      'nl-NL': ['Marsweek', 'Race op Mars met lage zwaartekracht', 'Drie nieuwe circuits op Mars, twee nieuwe Grand Prix en elke dag een cadeau. Win elke dag op Mars voor extra goud.'],
      no: ['Marsuka', 'Kjør på Mars med lav tyngdekraft', 'Tre nye baner på Mars, to nye Grand Prix og en gave hver dag. Vinn på Mars hver dag for ekstra gull.'],
      da: ['Marsugen', 'Kør på Mars med lav tyngdekraft', 'Tre nye baner på Mars, to nye Grand Prix og en gave hver dag. Vind på Mars hver dag for ekstra guld.'],
      fi: ['Marsviikko', 'Kaahaa Marsissa matalassa painovoimassa', 'Kolme uutta rataa Marsissa, kaksi uutta Grand Prixia ja lahja joka päivä. Voita Marsissa päivittäin lisäkultaa.'],
      pl: ['Tydzień Marsa', 'Ścigaj się na Marsie w niskiej grawitacji', 'Trzy nowe tory na Marsie, dwa nowe Grand Prix i prezent co dzień. Wygrywaj na Marsie codziennie po dodatkowe złoto.'],
      tr: ['Mars Haftası', 'Düşük yerçekiminde Mars\'ta yarış', 'Mars\'ta üç yeni pist, iki yeni Grand Prix ve her gün bir hediye. Her gün Mars\'ta kazan, ekstra altın topla.'],
      id: ['Pekan Mars', 'Balapan di Mars dengan gravitasi rendah', 'Tiga trek baru di Mars, dua Grand Prix baru, dan hadiah tiap hari. Menang di Mars setiap hari untuk emas ekstra.'],
      cs: ['Týden Marsu', 'Závoď na Marsu v nízké gravitaci', 'Tři nové tratě na Marsu, dvě nové Grand Prix a dárek každý den. Vyhraj každý den na Marsu a získej zlato navíc.'],
    },
  },
  // Vinterveckan (s6): vintervärlden (Snöbyn, Isjön, Norrskensleden, VINTERNS GP och NORRSKENETS GP). I spelet: en gåva per
  // dag och dagens uppdrag (vinn på en vinterbana → 1 500 KR och 15 guld). Svensk tid 1 feb 00:00 – 14 feb 23:59.
  // Skickas in först när vintern ligger i den släppta appen (OTA 0.10.5 / 1.4), annars finns innehållet inte för granskaren.
  vinterveckan: {
    ref: 'Winter Week 2027', lank: 'kurvkungen://gp', badge: 'SPECIAL_EVENT', purpose: 'APPROPRIATE_FOR_ALL_USERS', priority: 'HIGH',
    publish: '2027-01-18T08:00:00Z', start: '2027-01-31T23:00:00Z', slut: '2027-02-14T22:59:00Z',
    text: {
      'en-US': ['Winter Week', 'Race on snow and ice under the northern lights', 'Three snowy tracks, two winter Grand Prix and a gift every day. Win in the winter world each day for extra gold.'],
      sv: ['Vinterveckan', 'Kör på snö och is under norrskenet', 'Tre snöiga banor, två vinter-GP och en gåva varje dag. Vinn i vintervärlden varje dag för extra KR och guld.'],
      'de-DE': ['Winterwoche', 'Rase auf Schnee und Eis unterm Polarlicht', 'Drei verschneite Strecken, zwei Winter-Grand-Prix und jeden Tag ein Geschenk. Gewinne täglich im Winter für Extra-Gold.'],
      'fr-FR': ["La semaine d'hiver", 'Pilote sur neige et glace sous les aurores', "Trois circuits enneigés, deux Grands Prix d'hiver et un cadeau par jour. Gagne en hiver chaque jour pour plus d'or."],
      'es-ES': ['La semana de invierno', 'Corre sobre nieve y hielo bajo la aurora', 'Tres circuitos nevados, dos Grandes Premios de invierno y un regalo diario. Gana en invierno cada día y suma oro.'],
      it: ["La settimana d'inverno", "Corri su neve e ghiaccio sotto l'aurora", "Tre circuiti innevati, due Gran Premi d'inverno e un regalo al giorno. Vinci in inverno ogni giorno per oro extra."],
      'pt-BR': ['Semana de Inverno', 'Corra na neve e no gelo sob a aurora', 'Três pistas nevadas, dois Grandes Prêmios de inverno e um presente por dia. Vença no inverno todo dia e ganhe ouro.'],
      'nl-NL': ['Winterweek', 'Race op sneeuw en ijs onder het noorderlicht', 'Drie besneeuwde circuits, twee winter-Grand Prix en elke dag een cadeau. Win elke dag in de winter voor extra goud.'],
      no: ['Vinteruka', 'Kjør på snø og is under nordlyset', 'Tre snødekte baner, to vinter-Grand Prix og en gave hver dag. Vinn i vinterverdenen hver dag for ekstra gull.'],
      da: ['Vinterugen', 'Kør på sne og is under nordlyset', 'Tre snedækkede baner, to vinter-Grand Prix og en gave hver dag. Vind i vinterverdenen hver dag for ekstra guld.'],
      fi: ['Talviviikko', 'Kaahaa lumella ja jäällä revontulten alla', 'Kolme lumista rataa, kaksi talven Grand Prixia ja lahja joka päivä. Voita talvimaailmassa päivittäin lisäkultaa.'],
      pl: ['Tydzień Zimy', 'Ścigaj się po śniegu i lodzie pod zorzą', 'Trzy zaśnieżone tory, dwa zimowe Grand Prix i prezent co dzień. Wygrywaj zimą codziennie po dodatkowe złoto.'],
      tr: ['Kış Haftası', 'Kutup ışıkları altında karda ve buzda yarış', 'Üç karlı pist, iki kış Grand Prix ve her gün bir hediye. Her gün kış dünyasında kazan, ekstra altın topla.'],
      id: ['Pekan Musim Dingin', 'Balapan di salju dan es di bawah aurora', 'Tiga trek bersalju, dua Grand Prix musim dingin, dan hadiah tiap hari. Menang tiap hari untuk emas ekstra.'],
      cs: ['Zimní týden', 'Závoď na sněhu a ledu pod polární září', 'Tři zasněžené tratě, dvě zimní Grand Prix a dárek každý den. Vyhraj každý den v zimním světě a získej zlato navíc.'],
    },
  },
};
for (const [id, E] of Object.entries(EVENTS)) for (const [l, [n, k, lang]] of Object.entries(E.text)) {
  if ([...n].length > 30 || [...k].length > 50 || [...lang].length > 120) throw new Error(`${id} ${l}: ${[...n].length}/30 ${[...k].length}/50 ${[...lang].length}/120`);
  if (/\p{Extended_Pictographic}/u.test(n + k + lang)) throw new Error(`${id} ${l}: emoji i texten`);
  if (!SPRAK.includes(l)) throw new Error(`${id}: okänt språk ${l}`);
}
const dagar = (E) => (Date.parse(E.slut) - Date.parse(E.start)) / 864e5;
for (const [id, E] of Object.entries(EVENTS)) if (dagar(E) > 31) throw new Error(`${id}: ${dagar(E).toFixed(1)} dagar (högst 31)`);

const finns = async () => alla(`/v1/apps/${APP}/appEvents?limit=50`);
const [, , cmd, a1] = process.argv;
if (!cmd) console.log('node app/tools/asc-event.mjs koll | lage | skapa [id] | bilder <id> | skicka <id> [--submission <id>]');
if (cmd === 'koll') for (const [id, E] of Object.entries(EVENTS)) console.log(`✓ ${id}: ${Object.keys(E.text).length} språk, ${dagar(E).toFixed(1)} dagar`);
if (cmd === 'lage') {
  for (const e of await finns()) {
    const lok = await alla(`/v1/appEvents/${e.id}/localizations?limit=50`);
    let bilder = 0;
    for (const l of lok) bilder += (await alla(`/v1/appEventLocalizations/${l.id}/appEventScreenshots?limit=10`)).length;
    console.log(e.id, e.attributes.referenceName, e.attributes.eventState, e.attributes.badge, e.attributes.deepLink, JSON.stringify(e.attributes.territorySchedules?.[0] ? { publish: e.attributes.territorySchedules[0].publishStart, start: e.attributes.territorySchedules[0].eventStart, slut: e.attributes.territorySchedules[0].eventEnd, länder: e.attributes.territorySchedules[0].territories?.length } : {}), `${lok.length} språk, ${bilder} bilder`);
  }
}
if (cmd === 'skapa') {
  const terr = (await alla('/v1/territories?limit=200')).map((t) => t.id).filter((t) => t !== 'CHN');   // appen finns inte i Kina
  const har = await finns();
  if (a1 && !EVENTS[a1]) throw new Error(`okänd händelse: ${a1}`);
  for (const [id, E] of Object.entries(EVENTS).filter(([id]) => !a1 || id === a1)) {
    let ev = har.find((x) => x.attributes.referenceName === E.ref);
    const attrs = { referenceName: E.ref, deepLink: E.lank, badge: E.badge, primaryLocale: 'en-US', priority: E.priority, purpose: E.purpose, purchaseRequirement: 'NO_COST_ASSOCIATED',
      territorySchedules: [{ territories: terr, publishStart: E.publish, eventStart: E.start, eventEnd: E.slut }] };
    await steg(`händelse ${id}`, async () => {
      if (ev) { await call('PATCH', `/v1/appEvents/${ev.id}`, { data: { type: 'appEvents', id: ev.id, attributes: attrs } }); return `uppdaterad ${ev.id}`; }
      ev = (await call('POST', '/v1/appEvents', { data: { type: 'appEvents', attributes: attrs, relationships: { app: { data: { type: 'apps', id: APP } } } } })).data;
      return `skapad ${ev.id}`;
    });
    if (!ev) continue;
    const lok = await alla(`/v1/appEvents/${ev.id}/localizations?limit=50`);
    for (const [locale, [name, shortDescription, longDescription]] of Object.entries(E.text)) {
      const f = lok.find((x) => x.attributes.locale === locale);
      await steg(`  ${id} ${locale}`, async () => {
        if (f) { await call('PATCH', `/v1/appEventLocalizations/${f.id}`, { data: { type: 'appEventLocalizations', id: f.id, attributes: { name, shortDescription, longDescription } } }); return 'uppdaterad'; }
        await call('POST', '/v1/appEventLocalizations', { data: { type: 'appEventLocalizations', attributes: { locale, name, shortDescription, longDescription }, relationships: { appEvent: { data: { type: 'appEvents', id: ev.id } } } } });
        return 'ny';
      });
    }
  }
}
if (cmd === 'bilder') {
  const E = EVENTS[a1], mapp = path.join(APPMAPP, 'store', 'event', a1 || '');
  const ev = (await finns()).find((x) => x.attributes.referenceName === E?.ref);
  if (!ev) throw new Error('händelsen finns inte – kör skapa först');
  const lok = await alla(`/v1/appEvents/${ev.id}/localizations?limit=50`);
  for (const l of lok) {
    for (const [typ, fil] of [['EVENT_CARD', 'kort.jpg'], ['EVENT_DETAILS_PAGE', 'sida.jpg']]) {
      const loc = l.attributes.locale, f = path.join(mapp, fil);
      await steg(`  ${a1} ${loc} ${typ}`, async () => {
        if (!fs.existsSync(f)) throw new Error(`saknas: ${f} – kör node tools/eventbilder.mjs`);
        const gamla = await alla(`/v1/appEventLocalizations/${l.id}/appEventScreenshots?limit=10`);
        for (const g of gamla.filter((x) => x.attributes.appEventAssetType === typ)) await call('DELETE', `/v1/appEventScreenshots/${g.id}`);
        const buf = fs.readFileSync(f);
        const res = (await call('POST', '/v1/appEventScreenshots', { data: { type: 'appEventScreenshots', attributes: { fileName: path.basename(f), fileSize: buf.length, appEventAssetType: typ }, relationships: { appEventLocalization: { data: { type: 'appEventLocalizations', id: l.id } } } } })).data;
        for (const op of res.attributes.uploadOperations) {
          const h = Object.fromEntries(op.requestHeaders.map((x) => [x.name, x.value]));
          const r = await fetch(op.url, { method: op.method, headers: h, body: buf.subarray(op.offset, op.offset + op.length) });
          if (!r.ok) throw new Error(`uppladdning ${r.status}`);
        }
        await call('PATCH', `/v1/appEventScreenshots/${res.id}`, { data: { type: 'appEventScreenshots', id: res.id, attributes: { uploaded: true } } });
        return path.relative(mapp, f);
      });
    }
  }
}
if (cmd === 'skicka') {
  const E = EVENTS[a1];
  const ev = (await finns()).find((x) => x.attributes.referenceName === E?.ref);
  if (!ev) throw new Error('händelsen finns inte');
  const i = process.argv.indexOf('--submission'), sid = i > 0 ? process.argv[i + 1] : null;
  await steg(`${a1} → App Review`, async () => {
    const sub = sid ? { data: { id: sid } } : await call('POST', '/v1/reviewSubmissions', { data: { type: 'reviewSubmissions', attributes: { platform: 'IOS' }, relationships: { app: { data: { type: 'apps', id: APP } } } } });
    await call('POST', '/v1/reviewSubmissionItems', { data: { type: 'reviewSubmissionItems', relationships: { reviewSubmission: { data: { type: 'reviewSubmissions', id: sub.data.id } }, appEvent: { data: { type: 'appEvents', id: ev.id } } } } });
    if (sid) return `lagd i ${sid} (skickas in med den)`;
    await call('PATCH', `/v1/reviewSubmissions/${sub.data.id}`, { data: { type: 'reviewSubmissions', id: sub.data.id, attributes: { submitted: true } } });
    return `inskickad (${sub.data.id})`;
  });
}
