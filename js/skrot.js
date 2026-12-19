// Knuffbart skräp på vägen (rapporten 19 dec, s6): oljefat, däck och lådor på Skrotgården, soptunnor, kartonger och
// sopsäckar på Bakgatan. Bilarna kör in i dem och de flyger, snurrar och studsar. Skräpet ligger utanför fysikmotorn:
// game.js räknar krockskada ur fysiken, så riktiga kroppar skulle ge bilarna skada av en kartong. Det rör bara sig
// självt, och varje spelare ser sitt eget (det påverkar inte loppet). Skräp som legat still en stund och inte syns
// ställs tillbaka på sin plats, så att nästa varv också har något att knuffa.
import * as THREE from 'three';
import { F_GAP, F_TUNNEL, F_BRIDGE, F_RAMP, F_LAND, F_RAIL, F_KLAFF } from './track.js?v=49';

const G = 26, RADIE = 2.4, VILA_T = 18;
const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _m = new THREE.Matrix4(), _s = new THREE.Vector3(1, 1, 1);

function farg(geo, hex) {
  const c = new THREE.Color(hex), n = geo.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geo.index ? geo.toNonIndexed() : geo;
}
const sla = (delar) => { const g = mergeAll(delar); g.computeVertexNormals(); return g; };
function mergeAll(geos) {
  // (liten egen sammanslagning: alla delar är icke-indexerade med position, normal och färg)
  let n = 0; for (const g of geos) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  for (const g of geos) { pos.set(g.attributes.position.array, o * 3); col.set(g.attributes.color.array, o * 3); o += g.attributes.position.count; }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return out;
}
// formerna (höjd h = halva höjden, för att lägga dem på marken)
const FORMER = {
  fat: (hex) => ({ h: 0.9, geo: sla([farg(new THREE.CylinderGeometry(0.62, 0.62, 1.8, 10), hex), farg(new THREE.CylinderGeometry(0.66, 0.66, 0.12, 10).translate(0, 0.45, 0), 0x2a2224), farg(new THREE.CylinderGeometry(0.66, 0.66, 0.12, 10).translate(0, -0.45, 0), 0x2a2224)]) }),
  dack: () => ({ h: 0.35, geo: sla([farg(new THREE.TorusGeometry(0.7, 0.32, 6, 12).rotateX(Math.PI / 2), 0x1e1c20), farg(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 10), 0x8a8a90)]) }),
  lada: (hex) => ({ h: 0.6, geo: sla([farg(new THREE.BoxGeometry(1.4, 1.2, 1.4), hex), farg(new THREE.BoxGeometry(1.46, 0.16, 1.46).translate(0, 0.3, 0), 0x5a4030)]) }),
  kartong: () => ({ h: 0.5, geo: sla([farg(new THREE.BoxGeometry(1.3, 1.0, 1.0), 0xc8935a), farg(new THREE.BoxGeometry(1.32, 0.12, 0.3), 0xe0c08a)]) }),
  tunna: () => ({ h: 0.75, geo: sla([farg(new THREE.CylinderGeometry(0.5, 0.42, 1.5, 9), 0x3a6a4a), farg(new THREE.CylinderGeometry(0.56, 0.56, 0.14, 9).translate(0, 0.78, 0), 0x2a4a36)]) }),
  sack: () => ({ h: 0.5, geo: sla([farg(new THREE.IcosahedronGeometry(0.62, 1).scale(1, 0.85, 1), 0x24242c), farg(new THREE.ConeGeometry(0.18, 0.4, 6).translate(0, 0.62, 0), 0x24242c)]) }),
};
const SORTER = {
  skrot: [['fat', 0xc0441e, 0.24], ['fat', 0x2a6ac0, 0.12], ['dack', 0, 0.34], ['lada', 0x8a6a3a, 0.3]],
  bakgata: [['tunna', 0, 0.3], ['kartong', 0, 0.42], ['sack', 0, 0.28]],
};

export class Skrot {
  constructor(game, track, sort, antal = 140) {
    this.g = game; this.T = track; this.list = []; this.mesh = [];
    const T = track, typer = SORTER[sort] || SORTER.skrot;
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    let seed = 4711;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const vikt = typer.reduce((a, x) => a + x[2], 0);
    const per = typer.map(() => []);
    // klungor av 2–4 saker längs vägen, aldrig vid start, hopp, broar, tunnlar, glipor eller räls
    const fri = (s) => { const f = T.flags[T.idx(s)]; return !(f & (F_GAP | F_TUNNEL | F_BRIDGE | F_RAMP | F_LAND | F_RAIL | F_KLAFF)); };
    const steg = T.L / Math.max(8, Math.round(antal / 3));
    for (let s0 = 220; s0 < T.L - 120; s0 += steg * (0.7 + rnd() * 0.6)) {
      if (![-25, 0, 25].every((d) => fri(T.wrapS(s0 + d)))) continue;
      const sida = rnd() < 0.5 ? -1 : 1, n = 2 + Math.floor(rnd() * 3), lat0 = sida * (3 + rnd() * (T.halfW - 6));
      for (let k = 0; k < n; k++) {
        let r = rnd() * vikt, typ = 0;
        while (typ < typer.length - 1 && r > typer[typ][2]) { r -= typer[typ][2]; typ++; }
        const s = T.wrapS(s0 + (rnd() - 0.5) * 7), lat = Math.max(-T.halfW + 1.5, Math.min(T.halfW - 1.5, lat0 + (rnd() - 0.5) * 5));
        per[typ].push({ s, lat, yaw: rnd() * 6.28, staende: rnd() < 0.8 });
      }
    }
    typer.forEach(([form, hex], ti) => {
      const L = per[ti]; if (!L.length) return;
      const F = FORMER[form](hex);
      const im = new THREE.InstancedMesh(F.geo, mat, L.length);
      im.castShadow = true; im.frustumCulled = false;
      game.worldGroup.add(im);
      this.mesh.push(im);
      L.forEach((p, k) => {
        const it = { im, k, h: F.h, s: p.s, lat: p.lat, yaw: p.yaw, liggande: !p.staende && form === 'fat', pos: new THREE.Vector3(), q: new THREE.Quaternion(), vel: new THREE.Vector3(), rot: new THREE.Vector3(), flyger: false, vila: 0, hemma: true, hint: -1 };
        this.hem(it);
        this.list.push(it);
      });
    });
    this.list.sort((a, b) => a.s - b.s);
    this.knuffade = 0;
  }
  hem(it) {
    const T = this.T, f = T.sampleAt(it.s);
    it.pos.set(f.x + f.rx * it.lat, f.y + f.ry * it.lat + (it.liggande ? 0.62 : it.h), f.z + f.rz * it.lat);
    _e.set(it.liggande ? Math.PI / 2 : 0, it.yaw, 0, 'YXZ'); it.q.setFromEuler(_e);
    it.vel.set(0, 0, 0); it.rot.set(0, 0, 0); it.flyger = false; it.vila = 0; it.hemma = true;
    it.im.setMatrixAt(it.k, _m.compose(it.pos, it.q, _s)); it.im.instanceMatrix.needsUpdate = true;
  }
  markY(it) {
    const p = this.T.project(it.pos.x, it.pos.z, it.hint, this._p || (this._p = {}));
    it.hint = p.i;
    if (Math.abs(p.lat) < this.T.halfW + 2) return p.y;
    const terr = this.g.world3d?.terr;
    return terr?.heightAt ? terr.heightAt(it.pos.x, it.pos.z) : p.y;
  }
  frame(dt) {
    if (!this.list.length || dt <= 0) return;
    dt = Math.min(dt, 0.05);
    const g = this.g, T = this.T, cam = g.camera.position;
    // bilarna mot skräpet (bara det som ligger nära bilens s, listan är sorterad)
    for (const car of g.cars) {
      if (car.hidden || car.wrecked || !car.trk) continue;
      const v = car.veh, sp = v.speed;
      if (sp < 3) continue;
      for (const it of this.near(car.trk.s, 10)) {
        const dx = it.pos.x - v.pos.x, dy = it.pos.y - v.pos.y, dz = it.pos.z - v.pos.z;
        if (dx * dx + dz * dz > (RADIE + 0.4) ** 2 || Math.abs(dy) > 3) continue;
        const d = Math.hypot(dx, dz) || 1;
        const k = 0.9 + Math.random() * 0.5;
        it.vel.set(v.vel.x * k + (dx / d) * sp * 0.35, 4 + sp * 0.12 + Math.random() * 3, v.vel.z * k + (dz / d) * sp * 0.35);
        it.rot.set((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 14);
        it.flyger = true; it.vila = 0; it.hemma = false;
        if (car === g.me) {
          this.knuffade++;
          g.audio?.bump?.(Math.min(0.7, 0.25 + sp / 120));
          g.fx?.sparks?.(it.pos, v.vel, 5, 5);
        }
      }
    }
    // det som flyger: tyngdkraft, snurr och studs
    for (const it of this.list) {
      if (it.flyger) {
        it.vel.y -= G * dt;
        it.pos.addScaledVector(it.vel, dt);
        _q.setFromEuler(_e.set(it.rot.x * dt, it.rot.y * dt, it.rot.z * dt)); it.q.premultiply(_q);
        const y0 = this.markY(it) + it.h * 0.7;
        if (it.pos.y < y0) {
          it.pos.y = y0;
          if (it.vel.y < -2.5) { it.vel.y *= -0.32; it.vel.x *= 0.62; it.vel.z *= 0.62; it.rot.multiplyScalar(0.55); }
          else { it.vel.y = 0; it.vel.x *= 1 - Math.min(1, dt * 5); it.vel.z *= 1 - Math.min(1, dt * 5); it.rot.multiplyScalar(1 - Math.min(1, dt * 6)); }
          if (it.vel.lengthSq() < 0.6) { it.flyger = false; it.vila = 0; }
        }
        if (it.pos.y < -400) it.flyger = false;
        it.im.setMatrixAt(it.k, _m.compose(it.pos, it.q, _s)); it.im.instanceMatrix.needsUpdate = true;
      } else if (!it.hemma) {
        // tillbaka på sin plats när ingen ser det
        it.vila += dt;
        if (it.vila > VILA_T && it.pos.distanceToSquared(cam) > 160 * 160 && !this.bilNara(it.s)) this.hem(it);
      }
    }
  }
  near(s, r) {
    // binärsökning i den sorterade listan (+ runt mållinjen)
    const L = this.list, out = this._ut || (this._ut = []);
    out.length = 0;
    const ta = (a, b) => {
      let lo = 0, hi = L.length;
      while (lo < hi) { const m = (lo + hi) >> 1; if (L[m].s < a) lo = m + 1; else hi = m; }
      for (let i = lo; i < L.length && L[i].s <= b; i++) out.push(L[i]);
    };
    ta(s - r, s + r);
    if (s - r < 0) ta(s - r + this.T.L, this.T.L);
    if (s + r > this.T.L) ta(0, s + r - this.T.L);
    // (det som flugit iväg har inget s längre: kolla det också)
    for (const it of L) if (!it.hemma && !out.includes(it)) out.push(it);
    return out;
  }
  bilNara(s) { return this.g.cars.some((c) => c.trk && Math.abs(this.T.sdist(c.trk.s, s)) < 120); }
  reset() { for (const it of this.list) if (!it.hemma) this.hem(it); this.knuffade = 0; }
}
