// Släpp en ny spelversion till webben OCH till iPhone-appen (självuppdatering, inget nytt App Store-bygge):
//   node tools/slapp.mjs 0.27.0 "Vad som är nytt"
// 1. tools/release.mjs: VERSION + PROTO i js/config.js, data-v i index.html, ?v= i alla importer.
// 2. app/paket.mjs: spelpaketet app-paket/knuffrakan-<version>.zip (det som ligger i appen, utan Carls låtar).
// 3. version.json: {version, proto, title, zip, sha256} – webbens öppna flikar ser proto, appen ser zip/sha256.
// 4. commit, tagg v<version>, push → GitHub Pages publicerar spelet och paketet (~1 min).
// Appen (js/appuppdatering.js) hämtar paketet i bakgrunden och byter till det vid nästa start.
// Ett nytt App Store-bygge behövs bara när något i app/ (Capacitor, plugins, Info.plist) ändrats.
// Provkör först (tools/sim.mjs, mp.mjs, menushot.mjs …).
import fs from 'fs'; import path from 'path'; import { execFileSync } from 'child_process'; import { fileURLToPath } from 'url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [V, title = ''] = process.argv.slice(2);
if (!/^\d+\.\d+\.\d+$/.test(V || '')) { console.log('använd: node tools/slapp.mjs 0.27.0 "Vad som är nytt"'); process.exit(1); }
const node = (...a) => execFileSync(process.execPath, a, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
process.stdout.write(node(path.join(ROOT, 'tools', 'release.mjs'), V));
const proto = +fs.readFileSync(path.join(ROOT, 'js', 'config.js'), 'utf8').match(/export const PROTO = (\d+);/)[1];
const ut = node(path.join(ROOT, 'app', 'paket.mjs'));
process.stdout.write(ut);
const { zip, sha256 } = JSON.parse(ut.trim().split('\n').pop());
fs.writeFileSync(path.join(ROOT, 'version.json'), JSON.stringify({ version: V, proto, title, zip, sha256 }, null, 2) + '\n');
const git = (...a) => execFileSync('git', a, { cwd: ROOT, stdio: 'inherit' });
git('add', '-A');
git('commit', '-q', '-m', `chore(release): ${V}${title ? ' – ' + title : ''}\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`);
git('tag', `v${V}`);
// repot ägs av 8bitcat: pusha med 8bitcats token för just det här kommandot (gh:s aktiva konto är ofta carlpalsson
// för QISY, och ett globalt byte stör andra sessioner). Token skrivs aldrig ut.
const H = ['-c', 'credential.helper=', '-c', 'credential.helper=!f(){ echo username=8bitcat; echo "password=$(gh auth token --user 8bitcat)"; }; f'];
git(...H, 'push', '-q'); git(...H, 'push', '-q', 'origin', `v${V}`);
console.log(`✓ ${V} släppt: webben om ~1 min, appen vid nästa start (+ en omstart)`);
