// Spöklopp (rapporten 19 dec, s8): ett varv ensam på banan mot en genomskinlig bil som kör en väns (eller ditt eget)
// bästa varv. Bästa tiden per bana sparas i telefonen och på servern (/spoke/spara), och vänner vars tid du slår får
// en notis. Varvet spelas in som position + vridning var 0,15 s från starten (deltakodade heltal, ~20 kB för ett varv).
import * as THREE from 'three';
import { t } from './i18n.js?v=49';
import { panel, oppna, stang } from './appui.js?v=49';
import * as VN from './vanner.js?v=49';
import { makeCarView } from './vehicles3d.js?v=49';

const DT = 0.15, VER = 'v1';
const egenNyckel = (bana) => 'knuff_spoke_' + bana;
export const fmtTid = (ms) => { const s = ms / 1000, m = Math.floor(s / 60); return `${m}:${(s - m * 60).toFixed(2).padStart(5, '0')}`; };

// ---------- inspelningen ----------
export class Inspelning {
  constructor() { this.v = []; this.nasta = 0; }
  frame(raceT, g) {
    while (raceT >= this.nasta) {
      const p = g.position, q = g.quaternion;
      this.v.push(Math.round(p.x * 10), Math.round(p.y * 10), Math.round(p.z * 10), Math.round(q.x * 1000), Math.round(q.y * 1000), Math.round(q.z * 1000), Math.round(q.w * 1000));
      this.nasta += DT;
    }
  }
  koda() {
    const ut = [], fore = [0, 0, 0, 0, 0, 0, 0];
    for (let i = 0; i < this.v.length; i++) { const k = i % 7; ut.push(this.v[i] - fore[k]); fore[k] = this.v[i]; }
    return VER + '|' + ut.join(',');
  }
}
function avkoda(s) {
  if (typeof s !== 'string' || !s.startsWith(VER + '|')) return null;
  const d = s.slice(VER.length + 1).split(',').map(Number), fore = [0, 0, 0, 0, 0, 0, 0];
  if (d.length < 14 || d.length % 7 || d.some((x) => !Number.isFinite(x))) return null;
  const v = new Float32Array(d.length);
  for (let i = 0; i < d.length; i++) { const k = i % 7; fore[k] += d[i]; v[i] = fore[k] / (k < 3 ? 10 : 1000); }
  return v;
}

// ---------- spöket ----------
const _q0 = new THREE.Quaternion(), _q1 = new THREE.Quaternion();
export class Spoke {
  constructor(scene, data, spec) {
    this.v = avkoda(data);
    this.n = this.v ? this.v.length / 7 : 0;
    this.scene = scene;
    this.view = makeCarView({ kind: 'stock', colors: ['#b8f0ff', '#ffffff', '#2bd6e8'], pattern: 'fade', number: 0, shape: 0, ...(spec || {}), driver: '' });
    this.view.rest?.();
    this.view.group.traverse((o) => {
      if (!o.material) return;
      o.material = [].concat(o.material).map((m) => { const c = m.clone(); c.transparent = true; c.opacity = 0.38; c.depthWrite = false; return c; });
      if (o.material.length === 1) o.material = o.material[0];
      o.castShadow = false;
    });
    this.view.group.visible = false;
    scene.add(this.view.group);
  }
  frame(raceT) {
    const g = this.view.group;
    if (!this.n) { g.visible = false; return; }
    const f = Math.max(0, raceT / DT), i = Math.min(this.n - 1, Math.floor(f)), j = Math.min(this.n - 1, i + 1), a = Math.min(1, f - i);
    const v = this.v, A = i * 7, B = j * 7;
    g.position.set(v[A] + (v[B] - v[A]) * a, v[A + 1] + (v[B + 1] - v[A + 1]) * a, v[A + 2] + (v[B + 2] - v[A + 2]) * a);
    _q0.set(v[A + 3], v[A + 4], v[A + 5], v[A + 6]).normalize(); _q1.set(v[B + 3], v[B + 4], v[B + 5], v[B + 6]).normalize();
    g.quaternion.slerpQuaternions(_q0, _q1, a);
    g.visible = raceT < this.n * DT + 2;   // (spöket försvinner strax efter sin målgång)
  }
  dispose() {
    this.scene.remove(this.view.group);
    this.view.group.traverse((o) => { for (const m of [].concat(o.material || [])) m.dispose?.(); });
    this.view.dispose?.();
  }
}

// ---------- bästa tiden: telefonen och servern ----------
export function egenTid(bana) { try { return JSON.parse(localStorage.getItem(egenNyckel(bana)) || 'null'); } catch { return null; } }
// efter ett spöklopp: ny bästa tid? sparas lokalt och skickas till servern (som säger vilka vänner jag slog)
export async function sparaTid({ bana, banaSv, banaEn, tid, data, spec }) {
  const fore = egenTid(bana);
  if (fore && fore.tid <= tid) return { battre: false, fore: fore.tid, slog: [] };
  try { localStorage.setItem(egenNyckel(bana), JSON.stringify({ tid, data, spec })); } catch { /* fullt: bara servern */ }
  const lite = { kind: spec.kind, colors: spec.colors, pattern: spec.pattern, number: spec.number, shape: spec.shape };
  const j = await VN.spokeSpara({ bana, tid, data, spec: JSON.stringify(lite), banaSv, banaEn });
  return { battre: true, fore: fore?.tid ?? null, slog: j?.slog || [] };
}
export function spokeRad(r, mot) {
  const diff = mot ? (r.tid - mot.tid) / 1000 : null;
  const jmf = mot ? (diff < 0 ? t('{s} s före {n}', { s: (-diff).toFixed(2), n: mot.namn }) : t('{s} s efter {n}', { s: diff.toFixed(2), n: mot.namn })) : '';
  return `<div class="kres sres"><div class="kresh"><b>👻 ${t('SPÖKLOPP')}</b><span>${jmf}</span></div>
    <div class="kresr"><span class="dpoang">${fmtTid(r.tid)}</span>${r.battre ? `<em>${t('Nytt rekord!')}</em>` : ''}</div>
    <small>${r.slog?.length ? '🔔 ' + t('Du slog {n}. De får en notis.', { n: r.slog.map((x) => x.namn).join(', ') }) : r.battre ? t('Dina vänner kan nu köra mot din tid.') : t('Ditt rekord: {t}', { t: fmtTid(r.fore) })}</small></div>`;
}

// ---------- panelen: välj vem du kör mot ----------
export async function visaSpoke({ bana, banaNamn, starta, byt }) {
  const el = panel('spokepop', '👻 SPÖKLOPP');
  const body = el.querySelector('.abody');
  let tider = null, fel = '';
  const egen = egenTid(bana);
  const rita = () => {
    const vanner = (tider || []).filter((x) => !x.jag);
    body.innerHTML = `<p class="lsub">${t('Ett varv ensam på banan mot en genomskinlig bil som kör en väns bästa tid. Slår du den får vännen en notis.')}</p>
      <div class="sbana"><span>${t('Bana:')} <b>${t(banaNamn)}</b></span><button class="small" id="sbyt">${t('Byt bana')}</button></div>
      <div class="srad jag"><span class="snamn">${t('Du')}</span><span class="stid">${egen ? fmtTid(egen.tid) : '–'}</span>
        <button class="small" data-mot="${egen ? 'egen' : 'ingen'}">${egen ? t('MOT DIN TID') : t('SÄTT EN TID')}</button></div>
      ${tider === null ? `<p class="lsub">${t('Hämtar vännernas tider…')}</p>` : vanner.length ? vanner.map((x) => `<div class="srad"><span class="snamn">${esc(x.namn)}</span><span class="stid">${fmtTid(x.tid)}</span><button class="big" data-mot="${x.kod}">${t('KÖR MOT')}</button></div>`).join('')
        : `<p class="lsub">${fel || t('Ingen av dina vänner har kört den här banan än. Sätt en tid så får de något att slå!')}</p>`}`;
  };
  rita(); oppna('spokepop');
  body.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'sbyt') { stang('spokepop'); byt(); return; }
    const mot = b.dataset.mot; if (!mot) return;
    if (mot === 'ingen') { stang('spokepop'); starta(null); return; }
    if (mot === 'egen') { stang('spokepop'); starta({ namn: t('Ditt rekord'), tid: egen.tid, data: egen.data, spec: egen.spec }); return; }
    b.disabled = true;
    const j = await VN.spokeHamta(bana, mot);
    b.disabled = false;
    if (!j?.spoke) { fel = t('Spöket kunde inte hämtas. Kolla att du är uppkopplad.'); tider = []; rita(); return; }
    stang('spokepop'); starta(j.spoke);
  };
  const j = await VN.spokeLista(bana);
  tider = j?.tider || [];
  if (!j) fel = t('Vännernas tider kunde inte hämtas. Kolla att du är uppkopplad.');
  if (el.isConnected && !el.classList.contains('hidden')) rita();
}
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
