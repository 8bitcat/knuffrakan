// Bygger app/www/ – Knuffrakan som det ligger i iPhone-appen (Capacitor). Spelet har inga byggsteg, så det här
// kopierar bara filerna och kontrollerar att index.html inte hämtar något utifrån (allt ska ligga lokalt, så att
// appen startar utan nät). three.js, Rapier och PeerJS ligger i js/vendor, typsnitten i css/fonts.
// Carls tre egna låtar (audio/musik) följer INTE med i appen: licensen är okänd, och i App Store räcker inte
// «får användas» – där spelas Knuffrakan-låten (syntas i js/music.js) och egna filer man lägger in själv.
//   node build.mjs       (körs av "npm run sync", av app/paket.mjs och i codemagic.yaml)
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const APP = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(APP, '..'), WWW = path.join(APP, 'www');
fs.rmSync(WWW, { recursive: true, force: true });
fs.mkdirSync(WWW, { recursive: true });
for (const f of ['index.html', 'css', 'js', 'audio', 'img']) {
  if (!fs.existsSync(path.join(ROOT, f))) throw new Error(`saknas i spelet: ${f}`);
  fs.cpSync(path.join(ROOT, f), path.join(WWW, f), { recursive: true, filter: (src) => !src.includes(`${path.sep}musik`) });
}
if (fs.existsSync(path.join(ROOT, 'privacy.html'))) fs.copyFileSync(path.join(ROOT, 'privacy.html'), path.join(WWW, 'privacy.html'));

// index.html får inte hämta något utifrån (CDN, typsnitt …) – då startar appen inte utan nät och Apple klagar
const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
if (/(src|href)\s*=\s*["']?(https?:)?\/\//i.test(html)) throw new Error('index.html hämtar något utifrån – lägg filen lokalt');
if (/"https?:\/\//.test(html.match(/<script type="importmap">[\s\S]*?<\/script>/)?.[0] || '')) throw new Error('importmap pekar på ett CDN');

// varning (stoppar inte): skript som laddas från ett CDN i spelkoden
const cdn = [];
(function leta(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) { if (e.name !== 'vendor') leta(p); continue; }
    if (!p.endsWith('.js')) continue;
    const m = fs.readFileSync(p, 'utf8').match(/https?:\/\/(cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com|fonts\.g[a-z]+\.com)[^'"`\s]*/g);
    if (m) cdn.push(`${path.relative(WWW, p)}: ${m.join(', ')}`);
  }
})(path.join(WWW, 'js'));
if (cdn.length) console.warn(`⚠ spelkoden hämtar från CDN (fungerar inte utan nät):\n  ${cdn.join('\n  ')}`);

const antal = (function n(d) { let k = 0; for (const e of fs.readdirSync(d, { withFileTypes: true })) k += e.isDirectory() ? n(path.join(d, e.name)) : 1; return k; })(WWW);
const ver = fs.readFileSync(path.join(ROOT, 'js', 'config.js'), 'utf8').match(/VERSION = '([^']+)'/)?.[1];
console.log(`✓ app/www byggd: ${antal} filer, spelversion ${ver}`);
