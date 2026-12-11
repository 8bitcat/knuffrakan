// Pekstyrning för telefon/surfplatta i liggande läge.
// Vänster tumme: styrning — dra-spak (standard: sätt ner tummen var som helst i vänstra fältet och dra
// i sidled), två stora knappar, eller luta telefonen (tillval). Höger tumme: GAS, BROMS, VAPEN (F),
// SPECIAL (E) och R. Autogas är ett tillval (för barn): bilen gasar själv, BROMS bromsar.
// Fingret får glida mellan knapparna (från broms till gas utan att lyfta), och inget av det här
// zoomar, scrollar eller markerar text.
import { TOUCH } from './mobile.js?v=35';
import { t } from './i18n.js?v=35';

const KEY = 'knuff_touch';
export const TOUCH_DEF = { steer: 'stick', auto: false, big: false };
export function touchSettings() {
  try { return { ...TOUCH_DEF, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { ...TOUCH_DEF }; }
}
function saveSettings(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* privat läge */ } }

export class TouchPad {
  constructor(input, root = document) {
    this.input = input;
    this.t = input.touch;
    this.$ = (id) => root.getElementById ? root.getElementById(id) : root.querySelector('#' + id);
    this.el = this.$('touch');
    if (!this.el) return;
    this.zone = this.$('tzone'); this.right = this.$('tright');
    this.stick = this.$('tstick'); this.knob = this.stick?.firstElementChild;
    this.btn = { gas: this.$('tg'), brake: this.$('tb'), fire: this.$('tw'), loader: this.$('tk'), reset: this.$('treset') };
    this.steerPtr = null;            // { id, ox, x }
    this.btnPtr = new Map();         // pointerId → knapp
    this.tilt = null;                // senaste lutningen (-1..1) eller null
    this.s = touchSettings();
    if (TOUCH) document.body.classList.add('touchui');
    this.bindZone();
    this.bindButtons();
    this.bindMisc();
    this.apply();
  }

  // ---------- inställningar ----------
  apply() {
    const s = this.s;
    document.body.classList.toggle('tbig', !!s.big);
    this.el.dataset.steer = s.steer;
    this.t.auto = TOUCH && !!s.auto;
    const g = this.btn.gas;
    if (g) { g.textContent = t(s.auto ? 'AUTO' : 'GAS'); g.classList.toggle('auto', !!s.auto); }
    if (s.steer === 'tilt') this.startTilt(); else this.stopTilt();
    const hint = this.$('thint');
    if (hint) hint.textContent = s.steer === 'buttons' ? '' : t(s.steer === 'tilt' ? 'LUTA TELEFONEN FÖR ATT STYRA' : '◀  DRA FÖR ATT STYRA  ▶');
    this.renderSettings();
  }
  set(k, v) { this.s[k] = v; saveSettings(this.s); this.apply(); }
  renderSettings() {
    const pop = this.$('tsetpop');
    if (!pop) return;
    for (const b of pop.querySelectorAll('[data-ts]')) {
      const [k, v] = b.dataset.ts.split(':');
      const cur = String(this.s[k]);
      b.classList.toggle('on', cur === v);
    }
    const note = this.$('ttiltnote');
    if (note) note.textContent = t(this.tiltMsg || '');
  }
  // menyn tonas bort bakom rutan (som garaget och butiken), och kommer tillbaka när den stängs
  openSettings() { const m = this.$('menu'); this.dimmed = !!m && !m.classList.contains('dim'); m?.classList.add('dim'); this.$('tsetpop')?.classList.remove('hidden'); this.renderSettings(); }
  closeSettings() { this.$('tsetpop')?.classList.add('hidden'); if (this.dimmed) this.$('menu')?.classList.remove('dim'); this.dimmed = false; }

  // ---------- vänster: styrning ----------
  bindZone() {
    const z = this.zone;
    if (!z) return;
    const R = () => (this.s.big ? 66 : 56);      // spakens utslag i px
    const down = (e) => {
      e.preventDefault();
      if (this.steerPtr) return;
      try { z.setPointerCapture(e.pointerId); } catch { /* ok */ }
      this.steerPtr = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: e.clientX };
      this.moveSteer(e.clientX, R());
      if (this.stick) { this.stick.style.left = e.clientX + 'px'; this.stick.style.top = e.clientY + 'px'; this.stick.classList.add('on'); }
      z.classList.add('on');
    };
    const move = (e) => {
      if (!this.steerPtr || e.pointerId !== this.steerPtr.id) return;
      e.preventDefault();
      this.moveSteer(e.clientX, R());
    };
    const up = (e) => {
      if (!this.steerPtr || e.pointerId !== this.steerPtr.id) return;
      this.steerPtr = null;
      this.t.steer = null; this.t.left = this.t.right = false;
      this.stick?.classList.remove('on');
      z.classList.remove('on');
      this.$('tl')?.classList.remove('on'); this.$('tr')?.classList.remove('on');
    };
    z.addEventListener('pointerdown', down);
    z.addEventListener('pointermove', move);
    z.addEventListener('pointerup', up);
    z.addEventListener('pointercancel', up);
    z.addEventListener('lostpointercapture', up);
  }
  moveSteer(x, R) {
    const p = this.steerPtr;
    if (this.s.steer === 'buttons') {
      // två knappar: vänster/höger halva av fältet (glid mellan dem utan att lyfta)
      const r = this.zone.getBoundingClientRect(), mid = r.left + Math.min(r.width, 300) / 2;
      this.t.left = x < mid; this.t.right = x >= mid; this.t.steer = null;
      this.$('tl')?.classList.toggle('on', this.t.left); this.$('tr')?.classList.toggle('on', this.t.right);
      return;
    }
    // dra-spak: mitten följer med om tummen drar längre än utslaget (då kan man byta håll direkt)
    let dx = x - p.ox;
    if (dx > R) { p.ox = x - R; dx = R; } else if (dx < -R) { p.ox = x + R; dx = -R; }
    const k = dx / R, a = Math.abs(k);
    // mjukare nära mitten (fina rättningar i 300 km/h), fullt utslag ute i kanten
    this.t.steer = a < 0.05 ? 0 : Math.sign(k) * Math.min(1, ((a - 0.05) / 0.95) ** 1.35);
    if (this.stick) this.stick.style.left = p.ox + 'px';
    if (this.knob) this.knob.style.transform = `translate(${dx.toFixed(0)}px, 0)`;
  }

  // ---------- höger: knapparna ----------
  // Pekningen tas av hela högerfältet och kopplas till närmaste knapp — då gör det inget om tummen
  // hamnar lite bredvid, och man kan glida från BROMS till GAS.
  hit(x, y) {
    let best = null, bd = Infinity;
    for (const [k, el] of Object.entries(this.btn)) {
      if (!el || el.classList.contains('hidden') || !el.offsetParent) continue;
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2, rad = Math.max(r.width, r.height) / 2;
      const d = Math.hypot(x - cx, y - cy) - rad;
      if (d < bd) { bd = d; best = k; }
    }
    return bd < 26 ? best : null;
  }
  press(k, on) {
    const el = this.btn[k];
    if (k === 'reset') { if (on) { this.input.onPress?.('KeyR'); el?.classList.add('on'); setTimeout(() => el?.classList.remove('on'), 160); } return; }
    if (k === 'gas' && this.s.auto) { this.t.gas = false; el?.classList.toggle('press', on); return; }
    this.t[k] = on;
    el?.classList.toggle('on', on);
  }
  bindButtons() {
    const R = this.right;
    if (!R) return;
    const sync = () => {
      const held = new Set(this.btnPtr.values());
      for (const k of ['gas', 'brake', 'fire', 'loader']) {
        const on = held.has(k);
        if (this.t[k] !== on || (k === 'gas' && this.s.auto)) this.press(k, on);
      }
    };
    R.addEventListener('pointerdown', (e) => {
      const k = this.hit(e.clientX, e.clientY);
      if (!k) return;                                   // utanför knapparna: låt det gå vidare
      e.preventDefault();
      try { R.setPointerCapture(e.pointerId); } catch { /* ok */ }
      if (k === 'reset') { this.press('reset', true); return; }
      this.btnPtr.set(e.pointerId, k);
      sync();
    });
    R.addEventListener('pointermove', (e) => {
      if (!this.btnPtr.has(e.pointerId)) return;
      e.preventDefault();
      const k = this.hit(e.clientX, e.clientY);
      // glida: gas ↔ broms byts direkt, vapen/special släpps när tummen glider av
      if (k && k !== 'reset' && k !== this.btnPtr.get(e.pointerId)) { this.btnPtr.set(e.pointerId, k); sync(); }
    });
    const up = (e) => { if (this.btnPtr.delete(e.pointerId)) sync(); };
    R.addEventListener('pointerup', up);
    R.addEventListener('pointercancel', up);
    R.addEventListener('lostpointercapture', up);
  }

  // ---------- lutning (tillval) ----------
  // Telefonen liggande som en ratt: lutningen i skärmens plan läses ur gravitationens riktning
  // (beta/gamma) — fungerar oavsett hur mycket man lutar den bakåt. Noll = vågrätt.
  async startTilt() {
    if (this.tiltOn) return;
    const DOE = window.DeviceOrientationEvent;
    if (!DOE) { this.tiltMsg = 'Den här enheten har ingen lutningssensor.'; this.renderSettings(); return; }
    if (typeof DOE.requestPermission === 'function') {
      // iOS: måste frågas från ett tryck (inställningsknappen) — annars blir det nej
      try { const r = await DOE.requestPermission(); if (r !== 'granted') { this.tiltMsg = 'Lutning är inte tillåten — tillåt rörelse och orientering i inställningarna.'; this.renderSettings(); return; } } catch { this.tiltMsg = 'Tryck på LUTA TELEFONEN igen för att tillåta lutning.'; this.renderSettings(); return; }
    }
    this.tiltOn = true; this.tiltMsg = '';
    this._ori = (e) => {
      if (e.beta == null || e.gamma == null) return;
      const b = e.beta * Math.PI / 180, g = e.gamma * Math.PI / 180;
      // uppåt i telefonens ram: (−sin γ·cos β, sin β, cos γ·cos β). Liggande: ratten vrider kring skärmens
      // normal → komponenten längs telefonens långa axel (y) är sin β.
      const ang = (screen.orientation?.angle ?? window.orientation ?? 90);
      const sideways = Math.sin(b) * (ang === 270 || ang === -90 ? -1 : 1);
      const portrait = -Math.sin(g) * Math.cos(b);
      const v = (ang === 0 || ang === 180) ? portrait * (ang === 180 ? -1 : 1) : sideways;
      const deg = Math.asin(Math.max(-1, Math.min(1, v))) * 180 / Math.PI;
      const a = Math.abs(deg);
      this.tilt = a < 2 ? 0 : Math.sign(deg) * Math.min(1, ((a - 2) / 22) ** 1.2);
    };
    addEventListener('deviceorientation', this._ori);
    this.renderSettings();
  }
  stopTilt() {
    if (this._ori) removeEventListener('deviceorientation', this._ori);
    this._ori = null; this.tiltOn = false; this.tilt = null;
  }
  // anropas från Input.update: spaken går före lutningen
  steerValue() {
    if (this.t.steer != null) return this.t.steer;
    if (this.s.steer === 'tilt' && this.tilt != null) return this.tilt;
    return null;
  }

  // ---------- övrigt: inställningsrutan, R via vältmätaren, inga gester ----------
  bindMisc() {
    const pop = this.$('tsetpop');
    if (pop) pop.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.id === 'tsetdone') { this.closeSettings(); return; }
      if (!b.dataset.ts) return;
      const [k, v] = b.dataset.ts.split(':');
      this.set(k, v === 'true' ? true : v === 'false' ? false : v);
    });
    for (const id of ['sb-touch', 'mtouch']) this.$(id)?.addEventListener('click', () => this.openSettings());
    // på taket: tryck på mätaren = R
    const fm = this.$('flipm');
    if (fm) fm.addEventListener('pointerdown', (e) => { if (document.body.classList.contains('touchui')) { e.preventDefault(); this.input.onPress?.('KeyR'); } });
    // lobbyn kan fällas ihop (så man kommer åt gasen när man kör runt och väntar)
    const lh = document.querySelector('#lobby .lhead');
    if (lh) lh.addEventListener('click', () => this.$('lobby')?.classList.toggle('mini'));
    // ljud/musik-knapparnas läge som attribut (ikonerna i pekläget)
    for (const id of ['sb-mute', 'sb-mus']) {
      const b = this.$(id);
      if (!b) continue;
      const upd = () => { b.dataset.off = /(AV|OFF)$/.test(b.textContent.trim()) ? '1' : '0'; };   // LJUD AV / SOUND OFF
      new MutationObserver(upd).observe(b, { childList: true, characterData: true, subtree: true });
      upd();
    }
    if (!TOUCH) return;
    // iOS: nyp-zoom och dubbeltrycks-zoom av, ingen textmarkering/förstoringsglas i spelet
    for (const ev of ['gesturestart', 'gesturechange']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
    this.el.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('selectstart', (e) => { if (!e.target.closest?.('input, textarea')) e.preventDefault(); });
  }
}
