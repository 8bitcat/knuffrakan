// Mobilmätning per bana: iPhone-liggande (844×390, DPR 3, pek), CPU strypt ×4 via CDP.
// Mäter trianglar och draw calls i bild (renderer.info), trianglar i hela scenen, JS-heap,
// geometri-/texturminne och fps under racet. GPU:n går inte att emulera — fps är bara en fingervisning.
//   node tools/mobperf.mjs [banor|alla] [extra-query] [sekunder]
//   node tools/mobperf.mjs alla "&mobil=1"         (mobilläget)
//   node tools/mobperf.mjs alla "&mobil=0"         (som datorn, i mobilfönstret)
// Skriver JSON-rader till tools/out/mobperf-<etikett>.jsonl. THROTTLE=1 stänger av strypningen.
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire('D:/Qisy/QISYFrontend/QISYFrontend-1/package.json');
const { chromium } = require('playwright');
const ALL = ['snoberget', 'hoppbacken', 'vulkan', 'oken', 'stad', 'is', 'djungel', 'mane', 'strand', 'host', 'spoke', 'godis', 'neon'];
const [,, which = 'alla', extra = '', secsArg = '10'] = process.argv;
const banor = which === 'alla' ? ALL : which.split(',');
const secs = +secsArg, rate = +(process.env.THROTTLE || 4);
const label = process.env.LABEL || (extra.replace(/[^a-z0-9=]/gi, '') || 'bas');
const outFile = `tools/out/mobperf-${label}.jsonl`;
const base = process.env.BASE || `http://localhost:${process.env.PORT || 8810}/`;
const W = +(process.env.VW || 844), H = +(process.env.VH || 390);

const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'] });
const rows = [];
for (const bana of banor) {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript((b) => {
    localStorage.setItem('knuff_bana', b);
    // den automatiska grafiksänkningen läser window.__fps — håll den borta så inställningarna är fasta under mätningen
    Object.defineProperty(window, '__fps', { get: () => 60, set: (v) => { window.__fpsReal = v; }, configurable: true });
    // canvasar (lacken, skyltar, texturer) och Rapiers wasm-minne syns inte i JS-heapen — räkna dem själva
    const cvs = window.__cvs = [];
    const ce = document.createElement.bind(document);
    document.createElement = (t, o) => { const el = ce(t, o); if (String(t).toLowerCase() === 'canvas') cvs.push(new WeakRef(el)); return el; };
    const oi = WebAssembly.instantiate;
    WebAssembly.instantiate = async (...a) => { const r = await oi.apply(WebAssembly, a); const inst = r.instance || r; const mem = inst.exports && Object.values(inst.exports).find(x => x instanceof WebAssembly.Memory); if (mem) (window.__wasm ||= []).push(mem); return r; };
  }, bana);
  const t0 = Date.now();
  await page.goto(`${base}?auto&bot${extra}`);
  await page.waitForFunction(() => window.ready === true && window.__game?.me, null, { timeout: 120000 });
  const loadS = (Date.now() - t0) / 1000;
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Performance.enable');
  if (rate > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate });
  // vänta tills racet är igång (grid 2 s + nedräkning 3 s)
  await page.waitForFunction(() => window.__game.race.phase === 'race', null, { timeout: 60000 });
  await page.waitForTimeout(2500);
  // mät: varje bildruta läses renderer.info av direkt efter render
  await page.evaluate(() => {
    const g = window.__game, r = g.renderer, S = window.__mp = { f: [], tri: [], calls: [], ms: [], rms: [], sms: [], t0: performance.now() };
    const orig = r.render.bind(r);
    let last = performance.now();
    r.render = (s, c) => {
      const a = performance.now();
      orig(s, c);
      S.rms.push(performance.now() - a);
      const now = performance.now();
      S.f.push(now - last); last = now;
      S.tri.push(r.info.render.triangles); S.calls.push(r.info.render.calls);
    };
    const ot = g.tick.bind(g), os = g.step.bind(g);
    let st = 0;
    g.step = (dt) => { const a = performance.now(); os(dt); st += performance.now() - a; };
    g.tick = (dt) => { st = 0; const a = performance.now(); ot(dt); S.ms.push(performance.now() - a); S.sms.push(st); };
  });
  await page.waitForTimeout(secs * 1000);
  const res = await page.evaluate(() => {
    const g = window.__game, r = g.renderer, S = window.__mp;
    const avg = (a) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
    const pct = (a, p) => { const b = [...a].sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(b.length * p))] || 0; };
    // hela scenen: trianglar (instanser räknade) och bytes i geometrier
    let sceneTri = 0, geoB = 0; const seen = new Set();
    g.scene.traverse((o) => {
      if (!o.geometry || !(o.isMesh || o.isInstancedMesh)) return;
      const geo = o.geometry, n = geo.index ? geo.index.count : (geo.attributes.position?.count || 0);
      const inst = o.isInstancedMesh ? o.count : 1;
      if (o.visible !== false) sceneTri += Math.floor(n / 3) * inst;
      if (!seen.has(geo)) { seen.add(geo); for (const a of Object.values(geo.attributes)) geoB += a.array.byteLength; if (geo.index) geoB += geo.index.array.byteLength; }
    });
    let texPx = 0; const tset = new Set();
    g.scene.traverse((o) => { for (const m of [].concat(o.material || [])) for (const k of ['map', 'emissiveMap', 'alphaMap']) { const t = m[k]; if (t && !tset.has(t)) { tset.add(t); const im = t.image; if (im?.width) texPx += im.width * im.height; } } });
    const gl = r.getContext(), dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const frames = S.f.slice(2);
    return {
      fps: Math.round(1000 / avg(frames)), fpsLow: Math.round(1000 / pct(frames, 0.95)),
      tri: Math.round(avg(S.tri)), triMax: Math.max(...S.tri), calls: Math.round(avg(S.calls)), callsMax: Math.max(...S.calls),
      tickMs: +avg(S.ms).toFixed(1), renderMs: +avg(S.rms).toFixed(1), stepMs: +avg(S.sms).toFixed(1),
      canvasMB: Math.round((window.__cvs || []).reduce((a, w) => { const c = w.deref(); return a + (c ? c.width * c.height * 4 : 0); }, 0) / 1048576),
      wasmMB: Math.round((window.__wasm || []).reduce((a, m) => a + m.buffer.byteLength, 0) / 1048576), sceneTri, geoMB: +(geoB / 1048576).toFixed(1), texMpx: +(texPx / 1e6).toFixed(1),
      heapMB: Math.round((performance.memory?.usedJSHeapSize || 0) / 1048576),
      prog: Math.round(g.me.prog), pr: r.getPixelRatio(), shadows: r.shadowMap.enabled, cars: g.cars.length,
      gpu: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : '?', mobil: !!window.__mobil,
      mem: r.info.memory,
    };
  });
  const m = await cdp.send('Performance.getMetrics');
  const met = Object.fromEntries(m.metrics.map(x => [x.name, x.value]));
  res.heapMB = Math.round((met.JSHeapUsedSize || 0) / 1048576) || res.heapMB;
  res.heapTotMB = Math.round((met.JSHeapTotalSize || 0) / 1048576);
  const row = { bana, extra, loadS: +loadS.toFixed(1), ...res, errors: errors.slice(0, 3) };
  rows.push(row);
  console.log(JSON.stringify(row));
  fs.appendFileSync(outFile, JSON.stringify(row) + '\n');
  await ctx.close();
}
await browser.close();
console.log('\nbana        fps  p95  tri(bild)  calls  scen-tri  heap  canvas  wasm  geoMB  tex-Mpx  tick/render/step ms');
for (const r of rows) console.log(`${r.bana.padEnd(11)} ${String(r.fps).padStart(3)}  ${String(r.fpsLow).padStart(3)}  ${String(r.tri).padStart(9)}  ${String(r.calls).padStart(5)}  ${String(r.sceneTri).padStart(8)}  ${String(r.heapMB).padStart(4)}  ${String(r.canvasMB).padStart(6)}  ${String(r.wasmMB).padStart(4)}  ${String(r.geoMB).padStart(5)}  ${String(r.texMpx).padStart(7)}  ${r.tickMs}/${r.renderMs}/${r.stepMs}`);
