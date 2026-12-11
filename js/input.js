// Tangentbord, handkontroll och pekskärm → { throttle, brake, steer, handbrake, loader }
import { TouchPad } from './touch.js?v=37';
export class Input {
  constructor() {
    this.keys = new Set();
    this.state = { throttle: 0, brake: 0, steer: 0, handbrake: 0, loader: 0, fire: 0 };
    // pekskärmen: knappar + analog styrning (dra-spak/lutning, null = ingen) + autogas (tillval)
    this.touch = { left: false, right: false, gas: false, brake: false, loader: false, fire: false, steer: null, auto: false };
    this.onPress = null;
    addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
      if (!this.keys.has(e.code)) this.onPress?.(e.code);
      this.keys.add(e.code);
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    this._padBtn = {};
  }

  // pekknapparna och dra-spaken (js/touch.js)
  bindTouch(root) {
    this.pad = new TouchPad(this, root);
  }

  update(dt) {
    const k = this.keys, t = this.touch;
    let thr = (k.has('KeyW') || k.has('ArrowUp') || t.gas) ? 1 : 0;
    let brk = (k.has('KeyS') || k.has('ArrowDown') || t.brake) ? 1 : 0;
    let st = ((k.has('KeyD') || k.has('ArrowRight') || t.right) ? 1 : 0) - ((k.has('KeyA') || k.has('ArrowLeft') || t.left) ? 1 : 0);
    if (t.auto && !brk) thr = 1;                      // autogas: bilen gasar själv, BROMS bromsar/backar
    let hb = k.has('Space') ? 1 : 0;
    let ld = (k.has('KeyE') || t.loader) ? 1 : 0;      // traktorns skopa
    let fi = (k.has('KeyF') || t.fire) ? 1 : 0;        // vapnet
    // handkontroll
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let analog = null;
    for (const p of pads) {
      if (!p) continue;
      const rt = p.buttons[7]?.value || 0, lt = p.buttons[6]?.value || 0;
      const ax = Math.abs(p.axes[0]) > 0.12 ? p.axes[0] : 0;
      if (rt > 0.05) thr = Math.max(thr, rt);
      if (lt > 0.05) brk = Math.max(brk, lt);
      if (ax) analog = ax;
      if (p.buttons[0]?.pressed) hb = 1;
      if (p.buttons[5]?.pressed || p.buttons[2]?.pressed) ld = 1;
      if (p.buttons[4]?.pressed) fi = 1;
      const y = p.buttons[3]?.pressed, b = p.buttons[1]?.pressed;
      if (y && !this._padBtn.y) this.onPress?.('KeyR');
      if (b && !this._padBtn.b) this.onPress?.('KeyC');
      this._padBtn.y = y; this._padBtn.b = b;
    }
    const s = this.state;
    s.throttle = thr; s.brake = brk; s.handbrake = hb; s.loader = ld; s.fire = fi;
    const ts = this.pad?.steerValue?.() ?? null;   // pekskärmens spak eller lutning
    if (analog !== null) s.steer = analog;
    else if (ts !== null && st === 0) s.steer = ts;
    else {
      // mjuk styrning för knappar
      const rate = st === 0 ? 7 : (Math.sign(st) !== Math.sign(s.steer) ? 9 : 3.2);
      s.steer += Math.max(-rate * dt, Math.min(rate * dt, st - s.steer));
    }
    return s;
  }
}
