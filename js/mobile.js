// Mobilläget: lättare grafik för telefoner (iPhone-appen via Capacitor/WKWebView) och pekstyrning.
// På när appen körs inbyggd (Capacitor), eller på en pekskärm med liten skärm. ?mobil=1 tvingar på,
// ?mobil=0 tvingar av (då är allt exakt som på datorn).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const q = new URLSearchParams(location.search);
const forced = q.get('mobil');
const native = !!window.Capacitor?.isNativePlatform?.();
const coarse = !!window.matchMedia?.('(pointer: coarse)').matches;
const small = Math.min(screen.width || 9999, screen.height || 9999) <= 600;

export const MOBILE = forced === '1' ? true : forced === '0' ? false : native || (coarse && small);
// pekknapparna: på mobilen alltid, annars på pekskärmar (surfplattor, pekdatorer)
export const TOUCH = MOBILE || (forced !== '0' && (coarse || 'ontouchstart' in window));

// Kvalitetsinställningar. Datorn: precis som förut. Mobilen: mål 60 fps på iPhone 13–16 och aldrig under 30,
// under ~250 000 trianglar och ~250 draw calls i bild, och minnet långt under WKWebViews gräns (~1–1,5 GB).
export const Q = MOBILE ? {
  // 3× skärm → 2 (Carl 2026-12-10: «för dåligt upplöst» med 1,5). Sänks i steg om det går trögt och höjs igen
  // när det flyter (main.js), aldrig under 1,25.
  pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
  shadows: false,          // skuggkartan ritar om allt en gång till — ersätts av billiga skuggfläckar under bilarna
  fogK: 1.45,              // tätare dis: döljer att träd och terräng tar slut tidigare
  treeK: 0.45,             // andel träd/rekvisita
  treeRange: 900,          // träd/rekvisita längre bort än så göms (ett 8 m träd är då ~3 px högt; höga hus
                           // syns minst 1,5 km; datorn 2300)
  terrainLod: true,        // grövre terräng långt från vägen, i bitar som kan gömmas (även fysiken)
  liverySize: 768,         // lacken 768² i stället för 1024² (minne ×0,56; 512 såg suddigt ut)
  carLod: true,            // småsaker på bilar långt bort ritas inte
  lightMats: true,         // MeshPhysical (klarlack) → MeshStandard på bilarna
  anisotropy: 4,           // vägen skarp på avstånd (billigt på Apples GPU:er)
  cityK: 0.5,              // stadens hus
  blobShadows: true,
} : {
  pixelRatio: Math.min(window.devicePixelRatio || 1, 2),   // Retina-skärmar skarpa; sänks om datorn inte hänger med
  shadows: true, fogK: 1, treeK: 1, treeRange: 2300, terrainLod: false, liverySize: 1024, carLod: false,
  lightMats: false, anisotropy: 8, cityK: 1, blobShadows: false,
};
window.__mobil = MOBILE;

// Lackmaterial: klarlacken (MeshPhysical) kostar mycket i varje pixel på en telefon — där blir det
// MeshStandard med lite blankare yta i stället. På datorn exakt som förut.
const PHYS_ONLY = ['clearcoat', 'clearcoatRoughness', 'clearcoatMap', 'clearcoatNormalMap', 'sheen', 'sheenColor', 'sheenRoughness',
  'transmission', 'thickness', 'ior', 'reflectivity', 'iridescence', 'specularIntensity', 'specularColor', 'attenuationColor', 'attenuationDistance'];
export function physMat(o = {}) {
  if (!Q.lightMats) return new THREE.MeshPhysicalMaterial(o);
  const r = { ...o };
  for (const k of PHYS_ONLY) delete r[k];
  if (o.clearcoat) r.roughness = (o.roughness ?? 1) * (1 - 0.35 * o.clearcoat);
  return new THREE.MeshStandardMaterial(r);
}

// Fordonen är byggda av många små delar (stridsvagnen ~60 cylindrar, brandbilen ~100) — på datorn spelar
// det ingen roll, men på en telefon kostar varje del ett draw call, och i packracing är alla 20 bilar nära.
// Här slås delar som aldrig rör sig i förhållande till sin förälder ihop:
//  · enfärgade delar (utan bild, ogenomskinliga) → EN mesh med färgen i hörnen (vertex colors),
//  · övriga delar med samma material → en mesh per material.
// Delar och material som vyn pekar på (hjul, lågor, skopa, blåljus, spökläget …) rörs inte.
// Däck med tre material (slitbana + två sidor) blir enfärgat mörka — mönstret syns ändå inte på en telefon.
const SKIP_PROPS = new Set(['mats', 'geos', 'texs', 'canvases', 'group', 'model', 'spec', 'T', 'livery']);
function referenced(view) {
  const objs = new Set(), mats = new Set(), seen = new Set();
  const walk = (v, depth) => {
    if (!v || typeof v !== 'object' || seen.has(v) || depth > 4) return;
    seen.add(v);
    if (v.isObject3D) { objs.add(v); return; }
    if (v.isMaterial) { mats.add(v); return; }
    if (v.isTexture || v.isBufferGeometry || v instanceof HTMLElement || ArrayBuffer.isView(v)) return;
    if (Array.isArray(v)) { for (const x of v) walk(x, depth + 1); return; }
    const proto = Object.getPrototypeOf(v);
    if (depth > 0 && proto !== Object.prototype && proto !== null) return;     // bara vanliga objekt/listor under vyn
    for (const [k, x] of Object.entries(v)) if (!(depth === 0 && SKIP_PROPS.has(k))) walk(x, depth + 1);
  };
  walk(view, 0);
  objs.delete(view.group); objs.delete(view.model);
  return { objs, mats };
}
const _tireGeo = new WeakMap();
let _tireMat = null;
function plainTire(o) {
  let g = _tireGeo.get(o.geometry);
  if (!g) { g = o.geometry.clone(); g.clearGroups(); _tireGeo.set(o.geometry, g); }
  o.geometry = g;
  const m0 = o.material[0];
  o.material = !m0.map && m0.isMeshStandardMaterial ? m0 : (_tireMat ||= new THREE.MeshStandardMaterial({ color: 0x151517, roughness: 0.9 }));
}
const colorable = (m, refMats) => m && (m.isMeshStandardMaterial || m.isMeshLambertMaterial) && !m.map && !m.emissiveMap && !m.alphaMap && !m.normalMap
  && !m.vertexColors && !m.transparent && m.opacity >= 1 && !refMats.has(m) && !(m.emissive && (m.emissive.r + m.emissive.g + m.emissive.b) * (m.emissiveIntensity ?? 1) > 0.02);
// full = spelarens egen bil: hjulen får fortsätta snurra och styra. Alla andra fordon får hjulen fastsatta i
// viloläget (de syns knappt i 300 km/h på en telefon) — då kan de slås ihop med karossen.
export function lightenView(view, full = false) {
  if (!MOBILE || !view?.group) return view;
  const { objs: refs, mats: refMats } = referenced(view);
  if (!full && view.wheels?.length) {
    try { view.rest?.(); } catch { /* ok */ }
    view.group.updateMatrixWorld(true);
    for (const w of view.wheels) {
      const h = w?.holder, par = h?.parent;
      if (!h || !par || !h.visible) continue;
      const list = [];
      h.traverse((o) => { if (o.isMesh && o.visible && !refs.has(o)) { let p = o.parent, vis = true; while (p && p !== h) { vis &&= p.visible; p = p.parent; } if (vis) list.push(o); } });
      for (const o of list) par.attach(o);
    }
  }
  view.group.traverse((o) => {
    if (o.isMesh && Array.isArray(o.material) && o.material.length === 3 && o.geometry?.type === 'CylinderGeometry' && o.geometry.groups.length === 3) plainTire(o);
  });
  const made = [], madeMats = [];
  const parents = [];
  view.group.traverse((p) => { if (p.children.length > 1) parents.push(p); });
  for (const p of parents) {
    const buckets = new Map();
    for (const o of p.children) {
      if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.children.length || !o.visible || refs.has(o)) continue;
      if (Array.isArray(o.material) || o.morphTargetInfluences || !o.geometry?.attributes?.position) continue;
      const g = o.geometry, m = o.material;
      const key = colorable(m, refMats) ? 'färg|' + m.side + '|' + !!m.flatShading + '|' + o.renderOrder
        : m.uuid + '|' + Object.keys(g.attributes).sort().join(',') + '|' + !!g.index + '|' + o.renderOrder;
      (buckets.get(key) || buckets.set(key, []).get(key)).push(o);
    }
    for (const [key, list] of buckets) {
      if (list.length < 2) continue;
      const tint = key.startsWith('färg|');
      const geos = list.map((o) => {
        o.updateMatrix();
        let g = o.geometry.clone();
        g.applyMatrix4(o.matrix);
        if (tint) {
          if (g.index) g = g.toNonIndexed();
          for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal') g.deleteAttribute(a);
          if (!g.attributes.normal) g.computeVertexNormals();
          const n = g.attributes.position.count, c = new Float32Array(n * 3), col = o.material.color;
          for (let k = 0; k < n; k++) { c[k * 3] = col.r; c[k * 3 + 1] = col.g; c[k * 3 + 2] = col.b; }
          g.setAttribute('color', new THREE.BufferAttribute(c, 3));
          g.clearGroups();
        }
        return g;
      });
      let merged = null;
      try { merged = mergeGeometries(geos, false); } catch { merged = null; }
      for (const g of geos) g.dispose();
      if (!merged) continue;
      let mat = list[0].material;
      if (tint) {
        const avg = (f) => list.reduce((a, o) => a + (o.material[f] ?? 0.5), 0) / list.length;
        mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: avg('roughness'), metalness: Math.min(0.5, avg('metalness')),
          side: list[0].material.side, flatShading: !!list[0].material.flatShading });
        madeMats.push(mat);
        view.mats?.push?.(mat);                       // (spökläget gör vyns material genomskinliga)
      }
      const m = new THREE.Mesh(merged, mat);
      m.castShadow = list[0].castShadow; m.receiveShadow = list[0].receiveShadow; m.renderOrder = list[0].renderOrder;
      for (const o of list) p.remove(o);
      p.add(m);
      made.push(merged);
    }
  }
  if (made.length) {
    const base = view.dispose?.bind(view), own = !view.mats;
    view.dispose = () => { base?.(); for (const g of made) g.dispose(); if (own) for (const m of madeMats) m.dispose(); };
  }
  view._lod = null;
  return view;
}

// Bilar långt bort: småsaker (hjul, speglar, tillbehör) ritas inte när de blir mindre än någon pixel.
// Görs med lager (kameran ser bara lager 0) — vyernas egna visible-flaggor rörs aldrig.
export function carLod(view, camPos, k = 0.0055) {
  let L = view._lod;
  if (!L) {
    L = view._lod = [];
    view.group.traverse((o) => {
      if (!o.isMesh || !o.geometry) return;
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      const r = (o.geometry.boundingSphere?.radius || 1) * Math.max(o.scale.x, o.scale.y, o.scale.z);
      L.push({ o, r, on: true });
    });
  }
  const p = view.group.position;
  const d = Math.max(1, Math.hypot(p.x - camPos.x, p.y - camPos.y, p.z - camPos.z));
  for (const e of L) {
    const on = e.r / d > k;
    if (on !== e.on) { e.on = on; e.o.layers.set(on ? 0 : 1); }
  }
}

// Skuggfläckar: en mjuk mörk oval under varje bil, alla i ett enda anrop (InstancedMesh).
// Ersätter skuggkartan på mobilen så att bilarna inte ser ut att sväva.
export class BlobShadows {
  constructor(scene, max = 40) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const c = cv.getContext('2d'), g = c.createRadialGradient(32, 32, 4, 32, 32, 31);
    g.addColorStop(0, 'rgba(0,0,0,0.62)'); g.addColorStop(0.55, 'rgba(0,0,0,0.38)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(cv);
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false, fog: true,
      polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 });
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat, max);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.mesh.count = 0;
    scene.add(this.mesh);
    this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.s = new THREE.Vector3(); this.p = new THREE.Vector3();
    this.up = new THREE.Vector3(); this.f = new THREE.Vector3(); this.r = new THREE.Vector3(); this.b = new THREE.Matrix4();
  }
  // list: [{ x, y, z (marken), nx, ny, nz (markens normal), fx, fz (bilens riktning), w, l (storlek), k (0..1 styrka) }]
  update(list) {
    let n = 0;
    for (const e of list) {
      if (n >= this.mesh.instanceMatrix.count) break;
      this.up.set(e.nx, e.ny, e.nz).normalize();
      this.f.set(e.fx, 0, e.fz).addScaledVector(this.up, -(e.fx * this.up.x + e.fz * this.up.z)).normalize();
      this.r.crossVectors(this.up, this.f).normalize();
      this.b.makeBasis(this.r, this.up, this.f);
      this.q.setFromRotationMatrix(this.b);
      this.m4.compose(this.p.set(e.x, e.y, e.z), this.q, this.s.set(e.w * e.k + 0.001, 1, e.l * e.k + 0.001));
      this.mesh.setMatrixAt(n++, this.m4);
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
