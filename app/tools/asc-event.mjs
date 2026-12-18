// Händelser i App Store (In-App Events) för Backstreet Racing / Crash Racing (kopierad från Kurvkungen) via API (1.2, bonus 11/E5). Händelsen syns på produktsidan och i
// sökresultaten och kan lyftas av Apple på fliken Spel – på alla språk som har en text här. Samma upplägg som Smartphone
// Empire (mobilfabriken/app/tools/asc-event.mjs). Spelets egen sida av händelsen: js/handelse.js (samma datum).
// Länken knuffrakan://cupen öppnar händelsens ruta (js/main.js, appUrlOpen).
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

const ISS = '08e19ca3-bbeb-4a09-8096-06f1e3eb6e4b', KID = '94H7H2CY53', APP = '6845650949';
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
  // Nyårscupen (1.1 + självuppdatering): en gåva per dag (1 000 KR), dagens uppdrag (2 000 KR) och sponsorn NYÅRSCUPEN efter
  // 5 klara dagar. Svensk tid 27 dec 00:00 – 10 jan 23:59. Spelets sida: js/handelse.js + handelse.json.
  nyarscupen: {
    ref: 'New Year Cup 2026', lank: 'knuffrakan://cupen', badge: 'SPECIAL_EVENT', purpose: 'APPROPRIATE_FOR_ALL_USERS', priority: 'HIGH',
    publish: '2026-12-19T08:00:00Z', start: '2026-12-26T23:00:00Z', slut: '2027-01-10T22:59:00Z',
    text: {
      'en-US': ['New Year Cup', 'A daily gift and a sponsor to win', 'Race every day from 27 Dec to 10 Jan: claim a free gift, finish the daily mission and win a sponsor for your car.'],
      sv: ['Nyårscupen', 'En gåva varje dag och en sponsor att vinna', 'Kör varje dag 27 dec–10 jan: hämta dagens gåva, klara dagens uppdrag och vinn en egen sponsor till din bil.'],
      'de-DE': ['Neujahrs-Cup', 'Täglich ein Geschenk und ein Sponsor', 'Fahre vom 27.12. bis 10.1. jeden Tag: hol dein Geschenk, schaff die Tagesmission und gewinn einen Sponsor.'],
      'fr-FR': ['Coupe du Nouvel An', 'Un cadeau par jour et un sponsor à gagner', 'Du 27 déc. au 10 janv. : récupère ton cadeau, réussis la mission du jour et gagne un sponsor pour ta voiture.'],
      'es-ES': ['Copa de Año Nuevo', 'Un regalo diario y un patrocinador', 'Del 27 dic. al 10 ene.: recoge tu regalo, supera la misión del día y gana un patrocinador para tu coche.'],
      it: ['Coppa di Capodanno', 'Un regalo al giorno e uno sponsor', 'Dal 27 dic. al 10 gen.: ritira il regalo, completa la missione del giorno e vinci uno sponsor per la tua auto.'],
      'pt-BR': ['Copa de Ano-Novo', 'Um presente por dia e um patrocinador', 'De 27/12 a 10/1: pegue seu presente, cumpra a missão do dia e ganhe um patrocinador para o seu carro.'],
      'nl-NL': ['Nieuwjaarscup', 'Elke dag een cadeau en een sponsor', 'Van 27 dec. tot 10 jan.: haal je cadeau, voltooi de dagmissie en win een sponsor voor je auto.'],
      no: ['Nyttårscupen', 'En gave hver dag og en sponsor å vinne', 'Kjør hver dag 27. des.–10. jan.: hent dagens gave, klar dagens oppdrag og vinn en egen sponsor til bilen.'],
      da: ['Nytårscuppen', 'En gave hver dag og en sponsor at vinde', 'Kør hver dag 27. dec.–10. jan.: hent dagens gave, klar dagens mission og vind en sponsor til din bil.'],
      fi: ['Uudenvuoden cup', 'Lahja joka päivä ja sponsori voitettavana', 'Aja joka päivä 27.12.–10.1.: hae päivän lahja, suorita päivän tehtävä ja voita autollesi oma sponsori.'],
      pl: ['Puchar Nowego Roku', 'Prezent co dzień i sponsor do wygrania', 'Od 27 gru do 10 sty: odbierz prezent, wykonaj misję dnia i wygraj sponsora dla swojego auta.'],
      tr: ['Yılbaşı Kupası', 'Her gün hediye ve kazanılacak sponsor', '27 Aralık-10 Ocak: her gün hediyeni al, günlük görevi tamamla ve araban için bir sponsor kazan.'],
      id: ['Piala Tahun Baru', 'Hadiah harian dan sponsor untuk dimenangkan', '27 Des–10 Jan: ambil hadiah harian, selesaikan misi hari ini, dan menangkan sponsor untuk mobilmu.'],
      cs: ['Novoroční pohár', 'Dárek každý den a sponzor k výhře', 'Od 27. 12. do 10. 1.: vyzvedni si dárek, splň denní úkol a vyhraj sponzora pro své auto.'],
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
