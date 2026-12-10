// Skärmdumpar mitt i ett lopp i mobilläget (844×390, DPR 3): node tools/mobshot.mjs [banor|alla] [extra-query] [sek]
// → tools/out/mob-lopp-<bana>.png (och -2.png några sekunder senare)
import { createRequire } from 'module';
const require = createRequire('D:/Qisy/QISYFrontend/QISYFrontend-1/package.json');
const { chromium } = require('playwright');
const ALL = ['snoberget', 'hoppbacken', 'vulkan', 'oken', 'stad', 'is', 'djungel', 'mane', 'strand', 'host', 'spoke', 'godis', 'neon'];
const [,, which = 'alla', extra = '&mobil=1', sek = '8'] = process.argv;
const banor = which === 'alla' ? ALL : which.split(',');
const browser = await chromium.launch({ headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const errors = [];
for (const bana of banor) {
  const ctx = await browser.newContext({ viewport: { width: +(process.env.VW || 844), height: +(process.env.VH || 390) }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(`${bana}: ${e.message}`));
  await p.addInitScript((b) => localStorage.setItem('knuff_bana', b), bana);
  await p.goto(`http://localhost:${process.env.PORT || 8810}/?auto&bot${extra}`);
  await p.waitForFunction(() => window.ready === true && window.__game?.me && window.__game.race.phase === 'race', null, { timeout: 120000 });
  await p.waitForTimeout(+sek * 1000);
  await p.screenshot({ path: `tools/out/mob-lopp-${bana}.png` });
  await p.waitForTimeout(5000);
  await p.screenshot({ path: `tools/out/mob-lopp-${bana}-2.png` });
  const info = await p.evaluate(() => { const r = window.__game.renderer.info.render; return `${r.calls} anrop, ${r.triangles} tri, far ${window.__game.camera.far.toFixed(0)}`; });
  console.log(bana.padEnd(11), info);
  await ctx.close();
}
console.log(errors.length ? 'FEL:\n' + errors.join('\n') : 'inga sidfel');
await browser.close();
