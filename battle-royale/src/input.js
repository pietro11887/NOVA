// Comandi: tastiera e mouse (pointer lock) oppure comandi touch per telefono e tablet
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.dx = 0; this.dy = 0; this.wheel = 0;
    this.fire = false; this.aim = false;
    this.pressed = new Set(); // tasti premuti in questo fotogramma
    this.touch = matchMedia('(pointer: coarse)').matches || ('ontouchstart' in window && navigator.maxTouchPoints > 0);
    this.move = { x: 0, y: 0 }; // joystick
    this.locked = false;
    this.enabled = false;
    this.sens = 1;

    addEventListener('keydown', e => {
      if (!this.enabled) return;
      if (e.code === 'Tab') e.preventDefault();
      if (!this.keys.has(e.code)) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    addEventListener('keyup', e => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.fire = false; this.aim = false; });
    canvas.addEventListener('mousedown', e => {
      if (!this.enabled || this.touch) return;
      if (!this.locked) { { try { const p = canvas.requestPointerLock(); p && p.catch && p.catch(() => {}); } catch (e) {} } return; }
      if (e.button === 0) { this.fire = true; this.pressed.add('Fire'); }
      if (e.button === 2) this.aim = true;
    });
    addEventListener('mouseup', e => { if (e.button === 0) this.fire = false; if (e.button === 2) this.aim = false; });
    addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('mousemove', e => { if (this.locked) { this.dx += e.movementX; this.dy += e.movementY; } });
    addEventListener('wheel', e => { if (this.locked) this.wheel += Math.sign(e.deltaY); }, { passive: true });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas;
      if (!this.locked) { this.fire = false; this.aim = false; this.keys.clear(); if (this.onUnlock) this.onUnlock(); }
    });
    if (this.touch) this.setupTouch();
  }

  down(code) { return this.keys.has(code); }
  hit(code) { return this.pressed.has(code); }
  endFrame() { this.pressed.clear(); this.dx = 0; this.dy = 0; this.wheel = 0; }

  setupTouch() {
    document.body.classList.add('touch');
    const joy = document.getElementById('joy'), knob = document.getElementById('knob');
    let jid = null, jx = 0, jy = 0;
    const R = 55;
    joy.addEventListener('touchstart', e => {
      e.preventDefault(); const t = e.changedTouches[0]; jid = t.identifier;
      const r = joy.getBoundingClientRect(); jx = r.left + r.width / 2; jy = r.top + r.height / 2; moveJ(t);
    }, { passive: false });
    const moveJ = t => {
      let x = t.clientX - jx, y = t.clientY - jy; const l = Math.hypot(x, y); if (l > R) { x *= R / l; y *= R / l; }
      knob.style.transform = `translate(${x}px, ${y}px)`;
      this.move.x = x / R; this.move.y = -y / R;
      // spinto al massimo in avanti = scatto
      this.touchSprint = l > R * 0.95 && y < -R * 0.7;
    };
    addEventListener('touchmove', e => { for (const t of e.changedTouches) if (t.identifier === jid) moveJ(t); }, { passive: false });
    const endJ = e => { for (const t of e.changedTouches) if (t.identifier === jid) { jid = null; this.move.x = this.move.y = 0; knob.style.transform = ''; this.touchSprint = false; } };
    addEventListener('touchend', endJ); addEventListener('touchcancel', endJ);

    // trascinare sulla metà destra = guardarsi intorno (anche tenendo premuto SPARA)
    const looks = new Map();
    const look = document.getElementById('lookpad');
    const startLook = (e, isFire) => {
      for (const t of e.changedTouches) looks.set(t.identifier, { x: t.clientX, y: t.clientY, fire: isFire });
    };
    look.addEventListener('touchstart', e => { e.preventDefault(); startLook(e, false); }, { passive: false });
    addEventListener('touchmove', e => {
      for (const t of e.changedTouches) {
        const l = looks.get(t.identifier); if (!l) continue;
        this.dx += (t.clientX - l.x) * 1.6; this.dy += (t.clientY - l.y) * 1.6; l.x = t.clientX; l.y = t.clientY;
      }
    }, { passive: false });
    const endLook = e => { for (const t of e.changedTouches) { const l = looks.get(t.identifier); if (l) { if (l.fire) this.fire = false; looks.delete(t.identifier); } } };
    addEventListener('touchend', endLook); addEventListener('touchcancel', endLook);

    const btn = (id, onDown, onUp) => {
      const b = document.getElementById(id); if (!b) return;
      b.addEventListener('touchstart', e => { e.preventDefault(); e.stopPropagation(); b.classList.add('on'); onDown(e); }, { passive: false });
      b.addEventListener('touchend', e => { e.preventDefault(); b.classList.remove('on'); onUp && onUp(e); }, { passive: false });
    };
    btn('t-fire', e => { this.fire = true; this.pressed.add('Fire'); startLook(e, true); }, () => { this.fire = false; });
    btn('t-fire2', e => { this.fire = true; this.pressed.add('Fire'); startLook(e, true); }, () => { this.fire = false; });
    btn('t-aim', () => { this.aimToggle = !this.aimToggle; });
    btn('t-jump', () => { this.keys.add('Space'); this.pressed.add('Space'); }, () => this.keys.delete('Space'));
    btn('t-crouch', () => this.pressed.add('KeyC'));
    btn('t-reload', () => this.pressed.add('KeyR'));
    btn('t-use', () => this.pressed.add('KeyE'));
    btn('t-heal', () => this.pressed.add('KeyH'));
    btn('t-shield', () => this.pressed.add('KeyG'));
    btn('t-build', () => this.pressed.add('TouchBuild'));
    btn('t-map', () => this.pressed.add('KeyM'));
    btn('t-pause', () => this.pressed.add('Escape'));
    btn('b_wall', () => this.pressed.add('KeyQ'));
    btn('b_floor', () => this.pressed.add('KeyZ'));
    btn('b_ramp', () => this.pressed.add('KeyX'));
  }
}
