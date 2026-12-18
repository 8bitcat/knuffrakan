// Språkfilerna (15 språk, js/i18n.js): samlar nycklarna, hittar texter som saknar engelska och bygger js/lang/<id>.js.
//   node tools/sprak.mjs saknas            t('…')-texter i koden som inte finns i engelskan (js/lang_en*.js)
//   node tools/sprak.mjs jobb [antal]      tools/out/sprak/nycklar.json {svensk nyckel: engelsk text} + delar à antal
//                                          (pekversionerna av tipsen, js/i18n.js pekSv, kommer med som egna nycklar)
//   node tools/sprak.mjs bygg <id>         tools/out/sprak/<id>-*.json (svar från översättarna) → js/lang/<id>.js
//   node tools/sprak.mjs koll              hur många nycklar varje språk har, och {platshållare} som inte stämmer
import fs from 'fs';
import path from 'path';
globalThis.document = undefined;
const { EN } = await import('../js/lang_en.js');
const { EN_SPEL } = await import('../js/lang_en_spel.js');
const ENG = { ...EN, ...EN_SPEL };
const UT = 'tools/out/sprak';
const IDS = ['de', 'fr', 'es', 'it', 'pt', 'nl', 'nb', 'da', 'fi', 'pl', 'tr', 'id', 'cs'];
const [cmd = 'koll', arg] = process.argv.slice(2);

// samma regler som js/i18n.js
const pekSv = (s) => s.replace(/\b(Tryck|Håll) E \(eller ([^)]+)\)/g, (m, v, b) => `${v === 'Håll' ? 'Håll in' : 'Tryck på'} ${b}`)
  .replace(/\bTryck E\b/g, 'Tryck på specialknappen').replace(/\bHåll E\b/g, 'Håll in specialknappen')
  .replace(/\btryck F!/g, 'tryck på vapenknappen!').replace(/^Tryck R!$/, 'Tryck här!')
  .replace(/ladda om sidan med Ctrl\+Shift\+R|ladda om sidan/g, 'starta om spelet');
const pekEn = (s) => s.replace(/\b(Press|Hold) E \(or ([^)]+)\)/g, (m, v, b) => `${v === 'Hold' ? 'Hold' : 'Tap'} ${b}`)
  .replace(/\bPress E\b/g, 'Tap the special button').replace(/\bHold E\b/g, 'Hold the special button')
  .replace(/\bpress F!/g, 'tap the weapon button!').replace(/^Press R!$/, 'Tap here!')
  .replace(/reload the page with Ctrl\+Shift\+R|reload the page/g, 'restart the game');

function allaNycklar() {
  const ut = {};
  for (const [k, v] of Object.entries(ENG)) {
    ut[k] = v;
    const pk = pekSv(k);
    if (pk !== k && !(pk in ENG)) ut[pk] = pekEn(v);
  }
  return ut;
}
const ph = (s) => (String(s).match(/\{\w+\}/g) || []).sort().join(',');

if (cmd === 'saknas') {
  const saknas = new Map();
  for (const f of fs.readdirSync('js').filter((f) => f.endsWith('.js') && !f.startsWith('lang'))) {
    const src = fs.readFileSync(path.join('js', f), 'utf8');
    for (const m of src.matchAll(/\b(?:t|L)\(\s*(['"`])((?:\\.|(?!\1).)*?)\1/g)) {
      const k = m[2].replace(/\\'/g, "'").replace(/\\"/g, '"');
      if (m[1] === '`' && k.includes('${')) continue;
      if (!(k in ENG) && /[A-Za-zÅÄÖåäö]/.test(k)) saknas.set(k, f);
    }
  }
  for (const [k, f] of saknas) console.log(`${f.padEnd(14)} ${JSON.stringify(k)}`);
  console.log(`${saknas.size} texter utan engelska`);
}
if (cmd === 'jobb') {
  fs.mkdirSync(UT, { recursive: true });
  const n = allaNycklar(), keys = Object.keys(n), per = +arg || 400;
  fs.writeFileSync(`${UT}/nycklar.json`, JSON.stringify(n, null, 1));
  for (let i = 0, d = 1; i < keys.length; i += per, d++) {
    const del = {}; for (const k of keys.slice(i, i + per)) del[k] = n[k];
    fs.writeFileSync(`${UT}/del${d}.json`, JSON.stringify(del, null, 1));
  }
  console.log(`${keys.length} nycklar → ${UT}/nycklar.json och ${Math.ceil(keys.length / per)} delar`);
}
if (cmd === 'bygg') {
  const id = arg; if (!IDS.includes(id)) throw new Error('okänt språk ' + id);
  const n = allaNycklar(), T = {};
  const filer = fs.readdirSync(UT).filter((f) => f.startsWith(id + '-') && f.endsWith('.json')).sort();
  for (const f of filer) Object.assign(T, JSON.parse(fs.readFileSync(path.join(UT, f), 'utf8')));
  const ok = {}, fel = [];
  for (const k of Object.keys(n)) {
    if (!(k in T) || typeof T[k] !== 'string' || !T[k].trim()) { fel.push('saknas: ' + k.slice(0, 60)); continue; }
    if (ph(T[k]) !== ph(n[k])) { fel.push(`platshållare: ${k.slice(0, 50)} → ${T[k].slice(0, 50)}`); continue; }
    ok[k] = T[k];
  }
  const rader = Object.entries(ok).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},`);
  fs.writeFileSync(`js/lang/${id}.js`, `// ${id}: översättningen av spelets texter (nyckel = svenska texten, se js/i18n.js). Byggd av tools/sprak.mjs bygg ${id}.\n// Saknas en text här visas engelskan.\nexport const T = {\n${rader.join('\n')}\n};\n`);
  console.log(`${id}: ${Object.keys(ok).length}/${Object.keys(n).length} nycklar${fel.length ? `, ${fel.length} fel:\n  ` + fel.slice(0, 15).join('\n  ') : ''}`);
}
if (cmd === 'koll') {
  const n = allaNycklar(), tot = Object.keys(n).length;
  for (const id of IDS) {
    const f = `js/lang/${id}.js`;
    if (!fs.existsSync(f)) { console.log(`${id}: saknas`); continue; }
    const { T } = await import('../' + f + '?' + Date.now());
    const har = Object.keys(n).filter((k) => k in T).length, felph = Object.keys(T).filter((k) => k in n && ph(T[k]) !== ph(n[k]));
    console.log(`${id}: ${har}/${tot}${felph.length ? ` · ${felph.length} fel platshållare` : ''}`);
  }
}
