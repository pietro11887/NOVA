import type { CarControls } from '../physics/CarPhysics';

/** Tastiera (WASD/frecce) e gamepad (Gamepad API, mappatura standard). */
export class Input {
  private keys = new Set<string>();
  private pressed = new Set<string>();
  private steerKb = 0;
  private padPrev: boolean[] = [];
  gamepadName = '';

  constructor() {
    addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (!this.keys.has(e.code)) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
  }

  /** true una sola volta per pressione */
  hit(code: string) {
    if (this.pressed.has(code)) { this.pressed.delete(code); return true; }
    return false;
  }

  private down(...codes: string[]) { return codes.some((c) => this.keys.has(c)); }

  private pad(): Gamepad | null {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) if (p && p.connected) { this.gamepadName = p.id; return p; }
    return null;
  }

  /** eventi "una tantum" dal gamepad mappati come tasti */
  pollPadButtons() {
    const p = this.pad();
    if (!p) return;
    const map: [number, string][] = [[3, 'KeyC'], [8, 'KeyR'], [9, 'Escape'], [5, 'KeyE'], [4, 'KeyQ'], [0, 'Enter'], [12, 'ArrowUp'], [13, 'ArrowDown'], [14, 'ArrowLeft'], [15, 'ArrowRight']];
    map.forEach(([b, code]) => {
      const now = !!p.buttons[b]?.pressed;
      if (now && !this.padPrev[b]) this.pressed.add(code);
      this.padPrev[b] = now;
    });
  }

  read(dt: number, speed: number): CarControls {
    const p = this.pad();
    let throttle = this.down('KeyW', 'ArrowUp') ? 1 : 0;
    let brake = this.down('KeyS', 'ArrowDown') ? 1 : 0;
    const left = this.down('KeyA', 'ArrowLeft'), right = this.down('KeyD', 'ArrowRight');
    const target = (left ? 1 : 0) - (right ? 1 : 0);
    // sterzo digitale: rampa più lenta in velocità, ritorno rapido al centro
    const rate = target === 0 ? 7 : (Math.sign(target) !== Math.sign(this.steerKb) && this.steerKb !== 0 ? 9 : 3.2 / (1 + speed / 60));
    this.steerKb += Math.max(-rate * dt, Math.min(rate * dt, target - this.steerKb));
    let steer = this.steerKb;
    let drs = this.down('Space', 'KeyF');
    if (p) {
      const ax = p.axes[0] ?? 0;
      const dz = 0.08;
      const a = Math.abs(ax) < dz ? 0 : (Math.abs(ax) - dz) / (1 - dz);
      const curved = Math.sign(ax) * Math.pow(a, 1.6);
      if (Math.abs(curved) > Math.abs(steer)) steer = -curved;
      throttle = Math.max(throttle, p.buttons[7]?.value ?? 0);
      brake = Math.max(brake, p.buttons[6]?.value ?? 0);
      if (p.buttons[1]?.pressed || p.buttons[2]?.pressed) drs = true;
    }
    return {
      throttle, brake, steer, drs,
      shiftUp: this.hit('KeyE'), shiftDown: this.hit('KeyQ'),
    };
  }

  rumble(strength: number, ms = 80) {
    const p = this.pad() as (Gamepad & { vibrationActuator?: { playEffect: (t: string, o: object) => void } }) | null;
    p?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strength, weakMagnitude: strength * 0.6 });
  }
}
