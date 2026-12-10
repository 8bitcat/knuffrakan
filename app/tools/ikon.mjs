// Appikonen och startbilden till Xcode-projektet: spelets egen stockcar (js/vehicles3d.js, samma lack som i garaget)
// snett framifrån mot den rosa himlen och snöbergen, renderad med three.js i Playwright och gjord till RGB med PIL.
//   node app/tools/ikon.mjs [--kind stock] [--seed 8] [--vinkel 0.6] [--nummer 8]
//   - AppIcon-512@2x.png       1024×1024 RGB utan alfakanal (Apple nekar ikoner med alfa)
//   - splash-2732x2732*.png    rosa himmel (appens startbild)
//   - app/out/ikon.png         för granskning
import fs from 'fs';
import http from 'http';
import path from 'path';
import { execFileSync } from 'child_process';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), ROOT = path.resolve(APP, '..');
const XC = path.join(APP, 'ios/App/App/Assets.xcassets'), OUT = path.join(APP, 'out');
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i >= 0 ? process.argv[i + 1] : d; };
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
// skugga under bilen
const sk = new THREE.Mesh(new THREE.CircleGeometry(3.2, 40), new THREE.MeshBasicMaterial({ color: 0x5a3a66, transparent: true, opacity: 0.35 }));
const box = new THREE.Box3().setFromObject(v.group), mid = box.getCenter(new THREE.Vector3()), stor = box.getSize(new THREE.Vector3()).length();
const hel = box.getSize(new THREE.Vector3()); sk.rotation.x = -Math.PI / 2; sk.scale.set(hel.x / 5.2, hel.z / 5.6, 1); sk.position.set(mid.x, box.min.y + 0.01, mid.z); sc.add(sk);
const cam = new THREE.PerspectiveCamera(24, 1, 0.1, 200);
const d = stor * 2.05, a = ${VINKEL};
cam.position.set(mid.x + Math.sin(a) * d, mid.y + stor * 0.2, mid.z - Math.cos(a) * d);
cam.lookAt(mid.x, mid.y + stor * 0.02, mid.z);
cam.updateMatrixWorld();
// rama in bilen: 78 % av bredden, mitten strax under bildens mitt (hörnen projiceras, sedan zoom + förskjutning)
const ram = () => { let x0 = 1, x1 = -1, y0 = 1, y1 = -1; for (let i = 0; i < 8; i++) { const p = new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).project(cam); x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); } return { x0, x1, y0, y1 }; };
let b = ram(); cam.zoom = 1.7 / Math.max(b.x1 - b.x0, b.y1 - b.y0); cam.updateProjectionMatrix();
b = ram(); cam.setViewOffset(1024, 1024, ((b.x0 + b.x1) / 2) * 512, (-(b.y0 + b.y1) / 2 - 0.12) * 512, 1024, 1024);
r.render(sc, cam);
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
const rå = path.join(OUT, 'ikon-rgba.png');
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
execFileSync('python', ['-c', py, rå, XC, OUT], { stdio: 'inherit' });
console.log(`granska: ${path.join(OUT, 'ikon.png')}`);
