// Appikonen och startbilden till Xcode-projektet: spelets egen stockcar (js/vehicles3d.js, samma lack som i garaget)
// snett framifrån mot den rosa himlen och snöbergen, renderad med three.js i Playwright och gjord till RGB med PIL.
//   node app/tools/ikon.mjs [--kind stock] [--seed 8] [--vinkel 0.6] [--nummer 8]
//   - AppIcon-512@2x.png       1024×1024 RGB utan alfakanal (Apple nekar ikoner med alfa)
//   - splash-2732x2732*.png    rosa himmel (appens startbild)
//   - app/out/ikon.png         för granskning
//   node app/tools/ikon.mjs --krasch     (p7, produktsidetestet) en alternativ ikon: bilen i luften efter en knuff,
//   - AppIcon-Krasch.appiconset/AppIcon-Krasch-1024.png    snett ovanför en annan bil, med gnistor i krocken.
//   - app/out/ikon-krasch.png                                Rör inte den vanliga ikonen eller startbilden.
import fs from 'fs';
import http from 'http';
import path from 'path';
import { execFileSync } from 'child_process';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), ROOT = path.resolve(APP, '..');
const XC = path.join(APP, 'ios/App/App/Assets.xcassets'), OUT = path.join(APP, 'out');
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i >= 0 ? process.argv[i + 1] : d; };
const KRASCH = process.argv.includes('--krasch');
const KIND = arg('kind', 'stock'), SEED = +arg('seed', 8), VINKEL = +arg('vinkel', 0.65), NUMMER = +arg('nummer', 8);
fs.mkdirSync(OUT, { recursive: true });

const SIDA = `<!doctype html><meta charset="utf-8">
<script type="importmap">{"imports":{"three":"/js/vendor/three.module.min.js","three/addons/":"/js/vendor/addons/","@dimforge/rapier3d-compat":"/js/vendor/rapier.es.js"}}</script>
<style>html,body{margin:0}#ruta{position:relative;width:1024px;height:1024px;overflow:hidden;
background:linear-gradient(#ff7ac0 0%,#ffa3cf 42%,#ffd3e6 64%,#fff0f6 66%,#f6eaf4 100%)}
#berg{position:absolute;left:0;top:0}canvas#c{position:absolute;left:0;top:0}</style>
<div id="ruta"><svg id="berg" width="1024" height="1024">
<path d="M0 700 L140 520 L250 610 L390 430 L520 600 L640 470 L800 640 L930 500 L1024 590 L1024 1024 L0 1024Z" fill="#c98fc4" opacity=".55"/>
<path d="M0 690 L90 640 L210 700 L330 610 L470 690 L600 630 L760 700 L880 640 L1024 690 L1024 1024 L0 1024Z" fill="#fbe9f4"/>
</svg><canvas id="c" width="1024" height="1024"></canvas></div>
<script type="module">
import * as THREE from 'three';
import { makeCarView } from '/js/vehicles3d.js?v=34';
import { randomSpec } from '/js/livery.js?v=34';
const spec = { ...randomSpec(${SEED}, ''), number: ${NUMMER}, kind: '${KIND}', gear: [] };
const r = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), antialias: true, alpha: true, preserveDrawingBuffer: true });
r.setPixelRatio(1); r.setSize(1024, 1024, false); r.outputColorSpace = THREE.SRGBColorSpace;
const sc = new THREE.Scene();
sc.add(new THREE.HemisphereLight(0xffe4f2, 0x7a5a8a, 1.6));
const sol = new THREE.DirectionalLight(0xffffff, 2.4); sol.position.set(-6, 10, 8); sc.add(sol);
const v = makeCarView(spec); v.rest?.(); sc.add(v.group);
const alla = new THREE.Group(); sc.add(alla);
let kontakt = null;
if (${KRASCH}) {
  // den andra bilen står kvar på marken, snett, och min bil har knuffats upp i luften över den
  const v2 = makeCarView({ ...randomSpec(${SEED + 31}, ''), number: 46, kind: 'stock', gear: [] }); v2.rest?.();
  const b0 = new THREE.Box3().setFromObject(v.group), L = b0.getSize(new THREE.Vector3());
  v2.group.position.set(L.x * 0.2, 0, L.z * 0.05); v2.group.rotation.set(0, 0.25, -0.1); alla.add(v2.group);
  sc.remove(v.group); alla.add(v.group);
  v.group.position.set(-L.x * 0.35, L.y * 2.3, -L.z * 0.22); v.group.rotation.set(-0.45, -0.35, 0.85);
  kontakt = new THREE.Vector3(-L.x * 0.05, L.y * 1.25, -L.z * 0.05);
  // skuggor på marken
  const skm = new THREE.MeshBasicMaterial({ color: 0x5a3a66, transparent: true, opacity: 0.32 });
  for (const [x, z, sx, sz] of [[-L.x * 0.35, -L.z * 0.22, 0.75, 0.45], [L.x * 0.2, L.z * 0.05, 0.9, 0.55]]) { const m = new THREE.Mesh(new THREE.CircleGeometry(L.z * 0.55, 40), skm); m.rotation.x = -Math.PI / 2; m.scale.set(sx, sz * 1.6, 1); m.position.set(x, 0.01, z); sc.add(m); }
  // skräp som flyger ur krocken
  const sm = new THREE.MeshStandardMaterial({ color: 0x2a2030, roughness: 0.8 });
  for (let i = 0; i < 7; i++) { const d = new THREE.Mesh(new THREE.BoxGeometry(0.18 + (i % 3) * 0.08, 0.05, 0.14), sm); const a = i * 0.9; d.position.set(kontakt.x + Math.cos(a) * 1.3, kontakt.y + 0.4 + Math.sin(a * 1.7) * 0.9, kontakt.z + Math.sin(a) * 1.1); d.rotation.set(a, a * 2, a * 0.5); alla.add(d); }
} else alla.add(v.group);
// skugga under bilen
const sk = new THREE.Mesh(new THREE.CircleGeometry(3.2, 40), new THREE.MeshBasicMaterial({ color: 0x5a3a66, transparent: true, opacity: 0.35 }));
const box = new THREE.Box3().setFromObject(alla), mid = box.getCenter(new THREE.Vector3()), stor = box.getSize(new THREE.Vector3()).length();
const hel = box.getSize(new THREE.Vector3()); sk.rotation.x = -Math.PI / 2; sk.scale.set(hel.x / 5.2, hel.z / 5.6, 1); sk.position.set(mid.x, box.min.y + 0.01, mid.z); if (!kontakt) sc.add(sk);
const cam = new THREE.PerspectiveCamera(24, 1, 0.1, 200);
const d = stor * 2.05, a = ${VINKEL};
cam.position.set(mid.x + Math.sin(a) * d, mid.y + stor * 0.2, mid.z - Math.cos(a) * d);
cam.lookAt(mid.x, mid.y + stor * 0.02, mid.z);
cam.updateMatrixWorld();
// rama in bilen: 78 % av bredden, mitten strax under bildens mitt (hörnen projiceras, sedan zoom + förskjutning)
const ram = () => { let x0 = 1, x1 = -1, y0 = 1, y1 = -1; for (let i = 0; i < 8; i++) { const p = new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).project(cam); x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); } return { x0, x1, y0, y1 }; };
let b = ram(); cam.zoom = (kontakt ? 1.92 : 1.7) / Math.max(b.x1 - b.x0, b.y1 - b.y0); cam.updateProjectionMatrix();
b = ram(); cam.setViewOffset(1024, 1024, ((b.x0 + b.x1) / 2) * 512, (-(b.y0 + b.y1) / 2 - 0.12) * 512, 1024, 1024);
r.render(sc, cam);
if (kontakt) {
  // gnistor och en krockstjärna i 2D ovanpå krocken
  const p = kontakt.clone().project(cam), X = (p.x + 1) * 512, Y = (1 - p.y) * 512;
  let st = '', st2 = '', g = '';
  for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, R = i % 2 ? 42 : 95, R2 = i % 2 ? 24 : 55; st += (i ? 'L' : 'M') + (X + Math.cos(a) * R) + ' ' + (Y + Math.sin(a) * R); st2 += (i ? 'L' : 'M') + (X + Math.cos(a) * R2) + ' ' + (Y + Math.sin(a) * R2); }
  for (let i = 0; i < 14; i++) { const a = i * 2.4 + 0.3, r0 = 50 + (i % 3) * 15, r1 = r0 + 60 + (i % 4) * 25; g += '<line x1="' + (X + Math.cos(a) * r0) + '" y1="' + (Y + Math.sin(a) * r0) + '" x2="' + (X + Math.cos(a) * r1) + '" y2="' + (Y + Math.sin(a) * r1) + '" stroke="' + (i % 2 ? '#ffd84a' : '#fff6c8') + '" stroke-width="' + (9 - (i % 3) * 2) + '" stroke-linecap="round"/>'; }
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('width', 1024); svg.setAttribute('height', 1024); svg.style.cssText = 'position:absolute;left:0;top:0';
  svg.innerHTML = g + '<path d="' + st + 'Z" fill="#ff8a1e" stroke="#fff3c0" stroke-width="8" stroke-linejoin="round"/><path d="' + st2 + 'Z" fill="#fff3a0"/>';
  document.getElementById('ruta').appendChild(svg);
}
window.klar = true;
</script>`;

const srv = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  if (u === '/ikon.html') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(SIDA); }
  const f = path.join(ROOT, u);
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.png') ? 'image/png' : 'application/octet-stream' });
  res.end(fs.readFileSync(f));
}).listen(0);
const port = srv.address().port;
const require = createRequire('D:/Qisy/QISYFrontend/QISYFrontend-1/package.json');
const { chromium } = require('playwright');
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1024, height: 1024 } });
page.on('pageerror', (e) => console.log('FEL', e.message));
await page.goto(`http://localhost:${port}/ikon.html`);
await page.waitForFunction(() => window.klar === true, null, { timeout: 30000 });
const rå = path.join(OUT, KRASCH ? 'ikon-krasch-rgba.png' : 'ikon-rgba.png');
await page.locator('#ruta').screenshot({ path: rå });
await browser.close(); srv.close();

const py = `
import sys
from PIL import Image
src, xc, out = sys.argv[1:4]
im = Image.open(src).convert('RGB').resize((1024, 1024))
im.save(out + '/ikon.png'); im.save(xc + '/AppIcon.appiconset/AppIcon-512@2x.png', optimize=True)
sp = Image.new('RGB', (2732, 2732), (255, 163, 207))
for f in ['splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png']:
    sp.save(xc + '/Splash.imageset/' + f, optimize=True)
print('ikon + startbild klara')
`;
if (KRASCH) {
  const mapp = path.join(XC, 'AppIcon-Krasch.appiconset'); fs.mkdirSync(mapp, { recursive: true });
  fs.writeFileSync(path.join(mapp, 'Contents.json'), JSON.stringify({ images: [{ filename: 'AppIcon-Krasch-1024.png', idiom: 'universal', platform: 'ios', size: '1024x1024' }], info: { author: 'xcode', version: 1 } }, null, 2) + '\n');
  execFileSync('python', ['-c', "import sys\nfrom PIL import Image\nim = Image.open(sys.argv[1]).convert('RGB').resize((1024, 1024))\nim.save(sys.argv[2]); im.save(sys.argv[3], optimize=True)", rå, path.join(OUT, 'ikon-krasch.png'), path.join(mapp, 'AppIcon-Krasch-1024.png')], { stdio: 'inherit' });
  console.log(`granska: ${path.join(OUT, 'ikon-krasch.png')}`);
} else {
  execFileSync('python', ['-c', py, rå, XC, OUT], { stdio: 'inherit' });
  console.log(`granska: ${path.join(OUT, 'ikon.png')}`);
}
