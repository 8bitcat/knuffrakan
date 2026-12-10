// Vad kostar draw calls i en bildruta? Grupperar renderer-anropen efter var objektet sitter (värld/bil/skylt/fx)
// och vilken sorts geometri/material det är. node tools/drawcalls.mjs <bana> [extra-query]
import { createRequire } from 'module';
const require = createRequire('D:/Qisy/QISYFrontend/QISYFrontend-1/package.json');
const { chromium } = require('playwright');
const [,, bana = 'snoberget', extra = ''] = process.argv;
const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
await page.addInitScript((b) => localStorage.setItem('knuff_bana', b), bana);
await page.goto(`http://localhost:${process.env.PORT || 8810}/?auto&bot${extra}`);
await page.waitForFunction(() => window.ready === true && window.__game?.me && window.__game.race.phase === 'race', null, { timeout: 120000 });
await page.waitForTimeout(3000);
const out = await page.evaluate(() => {
  const g = window.__game, r = g.renderer;
  const carOf = new Map();
  for (const c of g.cars) { c.view.group.traverse(o => carOf.set(o, 'bil:' + (c.spec.kind || 'stock'))); carOf.set(c.tag.sprite, 'namnskylt'); }
  const inWorld = new Set(); g.worldGroup.traverse(o => inWorld.add(o));
  const agg = {};
  const orig = r.renderBufferDirect;
  let shadow = false;
  r.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
    const top = carOf.get(object) || (inWorld.has(object) ? 'värld' : 'övrigt');
    const k = `${shadow ? 'SKUGGA ' : ''}${top}${object.name ? '[' + object.name + ']' : ''} ${object.type}/${geometry.type}/${material.type}${object.isInstancedMesh ? ' ×' + object.count : ''}`;
    const tri = geometry.index ? geometry.index.count / 3 : (geometry.attributes.position?.count || 0) / 3;
    (agg[k] ||= { n: 0, tri: 0 }); agg[k].n++; agg[k].tri += Math.round((group ? group.count / 3 : tri) * (object.isInstancedMesh ? object.count : 1));
    return orig.apply(this, arguments);
  };
  // skuggpasset: markera anrop medan skuggkartan ritas
  const sr = r.shadowMap.render.bind(r.shadowMap);
  r.shadowMap.render = (...a) => { shadow = true; sr(...a); shadow = false; };
  r.render(g.scene, g.camera);
  r.renderBufferDirect = orig; r.shadowMap.render = sr;
  const rows = Object.entries(agg).sort((a, b) => b[1].n - a[1].n);
  const cat = {}; for (const [k, v] of rows) { const c = k.replace(/^SKUGGA /, 'S:').split(' ')[0].replace(/[:\[].*$/, ''); cat[c] = (cat[c] || 0) + v.n; }
  const perCar = g.cars.map(c => { let n = 0; c.view.group.traverse(o => { if (o.isMesh && o.visible && o.layers.test(g.camera.layers)) n += Array.isArray(o.material) ? o.material.length : 1; }); return (c.spec.kind || 'stock') + '@' + Math.round(c.view.group.position.distanceTo(g.camera.position)) + ':' + n; });
  const tot = rows.reduce((a, [, v]) => a + v.n, 0), tt = rows.reduce((a, [, v]) => a + v.tri, 0);
  return { cat, perCar, tot, tt, info: { calls: r.info.render.calls, tri: r.info.render.triangles }, rows: rows.slice(0, 40).map(([k, v]) => `${String(v.n).padStart(4)} ${String(v.tri).padStart(8)}  ${k}`) };
});
console.log(`${bana}${extra}: ${out.tot} anrop, ${out.tt} trianglar (renderer.info ${out.info.calls}/${out.info.tri})`);
console.log(out.rows.join('\n'));
console.log('per kategori:', JSON.stringify(out.cat));
console.log('bilar (typ@avstånd:delar):', out.perCar.join(' '));
await browser.close();
