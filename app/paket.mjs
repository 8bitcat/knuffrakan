// Spelpaketet till iPhone-appen (självuppdatering): bygger app/www (build.mjs) och packar
// app-paket/knuffrakan-<version>.zip i repots rot. Den filen checkas in och publiceras på GitHub Pages bredvid spelet,
// och version.json får paketets sökväg och sha256 (som @capgo/capacitor-updater kräver). Appen
// (js/appuppdatering.js) ser versionen i version.json, hämtar paketet i bakgrunden och byter vid nästa start – inget
// nytt App Store-bygge behövs. Bara det senaste och det förra paketet ligger kvar (en telefon som håller på att
// hämta det förra ska inte få 404).
// Körs av tools/slapp.mjs innan commit och push.
//   node app/paket.mjs            bygg och packa, skriv ut { zip, sha256 } som JSON på sista raden
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import crypto from 'crypto';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';

const APP = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(APP, '..');
const V = fs.readFileSync(path.join(ROOT, 'js', 'config.js'), 'utf8').match(/VERSION = '([^']+)'/)[1];

// ---------- zip (deflate, utan beroenden): index.html i roten, som uppdateringspluginet vill ha
const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function zip(files) {
  const delar = [], katalog = []; let off = 0;
  for (const f of files) {
    const namn = Buffer.from(f.name, 'utf8'), raw = f.data, crc = crc32(raw), packad = zlib.deflateRawSync(raw, { level: 9 });
    const lagra = packad.length >= raw.length, kropp = lagra ? raw : packad, metod = lagra ? 0 : 8;
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6); lh.writeUInt16LE(metod, 8);
    lh.writeUInt16LE(0, 10); lh.writeUInt16LE(0x21, 12); lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(kropp.length, 18);
    lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(namn.length, 26); lh.writeUInt16LE(0, 28);
    delar.push(lh, namn, kropp);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8);
    ch.writeUInt16LE(metod, 10); ch.writeUInt16LE(0, 12); ch.writeUInt16LE(0x21, 14); ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(kropp.length, 20); ch.writeUInt32LE(raw.length, 24); ch.writeUInt16LE(namn.length, 28);
    ch.writeUInt32LE(off, 42);
    katalog.push(ch, namn);
    off += 30 + namn.length + kropp.length;
  }
  const cd = Buffer.concat(katalog), slut = Buffer.alloc(22);
  slut.writeUInt32LE(0x06054b50, 0); slut.writeUInt16LE(files.length, 8); slut.writeUInt16LE(files.length, 10);
  slut.writeUInt32LE(cd.length, 12); slut.writeUInt32LE(off, 16);
  return Buffer.concat([...delar, cd, slut]);
}

execFileSync(process.execPath, [path.join(APP, 'build.mjs')], { stdio: 'inherit' });
const WWW = path.join(APP, 'www');
const alla = [];
(function ga(dir) { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) ga(p); else alla.push(p); } })(WWW);
alla.sort();
const files = alla.map((p) => ({ name: path.relative(WWW, p).split(path.sep).join('/'), data: fs.readFileSync(p) }));
if (!files.some((f) => f.name === 'index.html')) throw new Error('index.html saknas i app/www');
const vfil = files.find((f) => f.name === 'js/config.js')?.data.toString() || '';
if (!vfil.includes(`VERSION = '${V}'`)) throw new Error(`js/config.js i paketet är inte ${V}`);

const MAPP = path.join(ROOT, 'app-paket');
fs.mkdirSync(MAPP, { recursive: true });
const namn = `knuffrakan-${V}.zip`, buf = zip(files);
fs.writeFileSync(path.join(MAPP, namn), buf);
// städa: behåll det här och det senast skrivna före det
const gamla = fs.readdirSync(MAPP).filter((f) => /^knuffrakan-.*\.zip$/.test(f) && f !== namn)
  .map((f) => ({ f, t: fs.statSync(path.join(MAPP, f)).mtimeMs })).sort((a, b) => b.t - a.t);
for (const { f } of gamla.slice(1)) fs.rmSync(path.join(MAPP, f));
const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
console.log(`paket: app-paket/${namn} – ${files.length} filer, ${(buf.length / 1e3).toFixed(0)} kB`);
console.log(JSON.stringify({ zip: `app-paket/${namn}`, sha256 }));
