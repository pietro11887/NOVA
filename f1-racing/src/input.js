// Tastiera, gamepad e comandi touch -> { throttle, brake, steer, shiftUp, shiftDown }

export class Input {
  constructor() {
    this.keys = new Set();
    this.touch = { left: false, right: false, gas: false, brake: false, hand: false };
    this.roadPad = false;   // stradali: tasto B del pad = freno a mano (la telecamera passa a R3)
    this.state = { throttle: 0, brake: 0, steer: 0, handbrake: 0, shiftUp: false, shiftDown: false };
    this.pressed = new Set();   // tasti premuti in questo frame (eventi singoli)
    this.usingPad = false;
    this.padSlot = null;    // schermo diviso: il giocatore 1 usa solo questo controller (null = il primo collegato)
    // sterzo col giroscopio
    this.tilt = { available: false, raw: 0, center: 0, sens: 22, invert: false, last: 0 };
    const onOri = e => {
      if (e.beta == null) return;
      this.tilt.available = true;
      this.tilt.last = performance.now();
      this.tilt.raw = this.tiltAngle(e);
    };
    addEventListener('deviceorientation', onOri);
    this.padPrev = [];
    addEventListener('keydown', e => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (!this.keys.has(e.code)) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    addEventListener('keyup', e => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
  }

  bindTouch(el, name) {
    const on = e => { e.preventDefault(); this.touch[name] = true; el.classList.add('on'); try { el.setPointerCapture(e.pointerId); } catch (_) {} };
    const off = e => { e.preventDefault(); this.touch[name] = false; el.classList.remove('on'); };
    el.addEventListener('pointerdown', on);
    el.addEventListener('pointerup', off);
    el.addEventListener('pointercancel', off);
    el.addEventListener('lostpointercapture', off);
    el.addEventListener('contextmenu', e => e.preventDefault());
  }

  // angolo del "volante" (gradi) con il telefono in orizzontale
  tiltAngle(e) {
    const ang = (screen.orientation && typeof screen.orientation.angle === 'number') ? screen.orientation.angle : (window.orientation || 0);
    if (ang === 90) return e.beta;
    if (ang === 270 || ang === -90) return -e.beta;
    return e.gamma; // verticale (non previsto in gioco)
  }

  // iOS richiede il permesso da un tocco dell'utente
  async requestTilt() {
    try {
      if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
        await DeviceOrientationEvent.requestPermission();
      }
    } catch (_) { /* negato o non disponibile: si useranno i tasti */ }
  }

  calibrate() { this.tilt.center = this.tilt.raw; }

  tiltSteer() {
    const t = this.tilt;
    if (!t.available || performance.now() - t.last > 1000) return null;
    let d = t.raw - t.center;
    if (d > 180) d -= 360; if (d < -180) d += 360;
    if (t.invert) d = -d;
    const dz = t.dz ?? 1.5;     // (zona morta: i piccoli movimenti della mano non sterzano)
    if (Math.abs(d) < dz) return 0;
    const v = (d - Math.sign(d) * dz) / t.sens;
    return Math.max(-1, Math.min(1, v));
  }

  // eventi "una tantum" (R, C, M, P...) consumati dal gioco
  consume(code) {
    if (this.pressed.has(code)) { this.pressed.delete(code); return true; }
    return false;
  }
  endFrame() { this.pressed.clear(); }

  update(dt) {
    const k = this.keys, st = this.state;
    let tThr = (k.has('ArrowUp') || k.has('KeyW') || this.touch.gas) ? 1 : 0;
    let tBrk = (k.has('ArrowDown') || k.has('KeyS') || this.touch.brake) ? 1 : 0;
    let tSteer = ((k.has('ArrowRight') || k.has('KeyD') || this.touch.right) ? 1 : 0) - ((k.has('ArrowLeft') || k.has('KeyA') || this.touch.left) ? 1 : 0);
    let tHand = (k.has('Space') || this.touch.hand) ? 1 : 0;
    st.shiftUp = this.consume('KeyE') || this.consume('ShiftRight');
    st.shiftDown = this.consume('KeyQ') || this.consume('ControlRight');

    // gamepad (mappatura standard)
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let analog = false;
    for (const p of pads) {
      if (!p) continue;
      if (this.padSlot != null && p.index !== this.padSlot) continue;
      const ax = p.axes[0] || 0;
      const rt = p.buttons[7] ? p.buttons[7].value : 0;
      const lt = p.buttons[6] ? p.buttons[6].value : 0;
      const dz = Math.abs(ax) > 0.08 ? (ax - Math.sign(ax) * 0.08) / 0.92 : 0;
      if (Math.abs(dz) > 0 || rt > 0.02 || lt > 0.02) { analog = true; this.usingPad = true; }
      if (this.usingPad) {
        if (Math.abs(dz) > Math.abs(tSteer)) tSteer = Math.sign(dz) * Math.pow(Math.abs(dz), 1.4);
        tThr = Math.max(tThr, rt);
        tBrk = Math.max(tBrk, lt);
      }
      const btn = i => p.buttons[i] && p.buttons[i].pressed;
      const edge = i => btn(i) && !this.padPrev[i];
      if (edge(0) || edge(5)) st.shiftUp = true;
      if (edge(2) || edge(4)) st.shiftDown = true;
      if (edge(3)) this.pressed.add('KeyR');
      if (this.roadPad) { if (btn(1)) tHand = 1; if (edge(11)) this.pressed.add('KeyC'); }
      else if (edge(1)) this.pressed.add('KeyC');
      if (edge(9)) this.pressed.add('Escape');
      if (edge(8) || edge(10)) this.pressed.add('KeyB');   // Overtake Mode
      if (edge(12)) this.pressed.add('KeyX');            // box
      if (edge(14)) this.pressed.add('PadLeft');
      if (edge(15)) this.pressed.add('PadRight');
      if (edge(13)) this.pressed.add('PadDown');
      this.padPrev = p.buttons.map(b => b.pressed);
      break;
    }

    st.handbrake = tHand;
    const tiltS = this.touchMode && this.tiltEnabled ? this.tiltSteer() : null;
    if (tiltS !== null && tSteer === 0) {
      st.steer += (tiltS - st.steer) * Math.min(1, dt * 15);
      st.throttle += Math.sign(tThr - st.throttle) * Math.min(Math.abs(tThr - st.throttle), 7 * dt);
      st.brake += Math.sign(tBrk - st.brake) * Math.min(Math.abs(tBrk - st.brake), 9 * dt);
    } else if (analog) {
      st.steer += (tSteer - st.steer) * Math.min(1, dt * 20);
      st.throttle = tThr; st.brake = tBrk;
    } else {
      // rampa per i comandi digitali: sterzo progressivo, ritorno più rapido
      const rate = (tSteer === 0 || Math.sign(tSteer) !== Math.sign(st.steer)) ? 7.5 : 4;
      const d = tSteer - st.steer;
      st.steer += Math.sign(d) * Math.min(Math.abs(d), rate * dt);
      st.throttle += Math.sign(tThr - st.throttle) * Math.min(Math.abs(tThr - st.throttle), 7 * dt);
      st.brake += Math.sign(tBrk - st.brake) * Math.min(Math.abs(tBrk - st.brake), 9 * dt);
    }
    return st;
  }
}

// schermo diviso: il secondo giocatore, con il suo controller (indice in navigator.getGamepads())
export class PadPlayer {
  constructor() { this.slot = null; this.roadPad = false; this.rescue = false; this.prev = []; this.state = { throttle: 0, brake: 0, steer: 0, handbrake: 0, shiftUp: false, shiftDown: false }; this.start = false; this.camera = false; }
  update(dt) {
    const st = this.state; st.shiftUp = st.shiftDown = false; this.start = false; this.camera = false;
    const pads = navigator.getGamepads ? navigator.getGamepads() : [], p = this.slot != null ? pads[this.slot] : null;
    if (!p) { st.throttle = 0; st.brake = 0; st.steer *= 0.8; return st; }
    const ax = p.axes[0] || 0, dz = Math.abs(ax) > 0.08 ? (ax - Math.sign(ax) * 0.08) / 0.92 : 0;
    const tS = Math.sign(dz) * Math.pow(Math.abs(dz), 1.4);
    st.steer += (tS - st.steer) * Math.min(1, dt * 20);
    st.throttle = p.buttons[7] ? p.buttons[7].value : 0;
    st.brake = p.buttons[6] ? p.buttons[6].value : 0;
    const btn = i => p.buttons[i] && p.buttons[i].pressed, edge = i => btn(i) && !this.prev[i];
    // come il giocatore 1: A/RB marcia su, X/LB giù, Y rimette in pista, B telecamera (stradali: B freno a mano, R3 telecamera)
    st.handbrake = this.roadPad && btn(1) ? 1 : 0;
    if (edge(0) || edge(5)) st.shiftUp = true;
    if (edge(2) || edge(4)) st.shiftDown = true;
    if (edge(9)) this.start = true;
    this.rescue = edge(3);
    if (this.roadPad ? edge(11) : edge(1)) this.camera = true;
    this.prev = p.buttons.map(b => b.pressed);
    return st;
  }
}
// controller collegati (in ordine)
export const connectedPads = () => [...(navigator.getGamepads ? navigator.getGamepads() : [])].filter(Boolean);
