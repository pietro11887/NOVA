// Scatola nera: gli ultimi 20 secondi di guida a 60 fotogrammi al secondo, per ogni vettura in pista.
// Per ogni fotogramma: posizione e assetto, velocità, comandi del pilota e, per ognuna delle quattro gomme,
// quello che la fisica "sente" (carico, deriva, slittamento, forze, grip disponibile, superficie, bloccaggi).
// Gli urti si salvano a parte con il punto esatto e la forza. Serve all'analisi fotogramma per fotogramma.

export const BB_HZ = 60, BB_SEC = 20;
export const P = 18;     // x, y, z, yaw, pitch, roll, sterzo (rad), velocità, vx, vz, imbardata (rad/s), gas, freno, volante, orientamento 3D (quaternione; w = 9 se la vettura è sulle ruote)
export const W = 17;     // per gomma: compressione, carico (N), deriva (rad), slittamento, Fx, Fy (N), Fmax (N), superficie, stato, slittamento combinato, quota terreno, sporco (0-1), temp. battistrada, temp. interna, pressione (rapporto), graining, blistering
export const CAR = P + 4 * W;
// stato della gomma (bit)
export const LOCK = 1, SPIN = 2, TC = 4, AIR = 8, OIL = 16;

export class BlackBox {
  constructor(cars, key) {
    this.key = key;
    this.cars = cars;                        // [{ phys, name, color, isPlayer }]
    this.n = cars.length;
    this.stride = 1 + this.n * CAR;
    this.cap = BB_HZ * BB_SEC;
    this.buf = new Float32Array(this.cap * this.stride);
    this.count = 0; this.head = 0;
    this.t = 0; this.acc = 0;
    this.events = [];
    // urti: punto, direzione e forza (con chi, se è un'altra vettura)
    this.subs = cars.map((c, k) => {
      const fn = e => {
        if (!e || e.part === 'puncture') return;
        this.events.push({ t: this.t, k, x: e.x, y: e.y ?? c.phys.y, z: e.z, nx: e.nx || 0, nz: e.nz || 0, impact: e.impact || 0, part: e.part || '', wall: !!e.wall, g: e.g || 0, barrier: e.barrier || '' });
        if (this.events.length > 400) this.events.shift();
      };
      c.phys.on('impact', fn);
      return fn;
    });
  }
  dispose() {
    this.cars.forEach((c, k) => { const L = c.phys.listeners && c.phys.listeners.impact; if (L) { const i = L.indexOf(this.subs[k]); if (i >= 0) L.splice(i, 1); } });
  }
  // dt: tempo di gioco passato; si registra un fotogramma ogni 1/60 s
  tick(dt) {
    this.t += dt; this.acc += dt;
    if (this.acc < 1 / BB_HZ) return;
    this.acc = Math.min(this.acc - 1 / BB_HZ, 1 / BB_HZ);
    const o0 = this.head * this.stride, b = this.buf;
    b[o0] = this.t;
    for (let k = 0; k < this.n; k++) {
      const c = this.cars[k], p = c.phys, o = o0 + 1 + k * CAR;
      if (c.gone || !p || !Number.isFinite(p.x)) { b[o] = NaN; continue; }
      b[o] = p.x; b[o + 1] = p.y; b[o + 2] = p.z; b[o + 3] = p.yaw; b[o + 4] = p.pitch; b[o + 5] = p.roll; b[o + 6] = p.steer; b[o + 7] = p.speed;
      b[o + 8] = p.vx; b[o + 9] = p.vz; b[o + 10] = p.yawRate || 0; b[o + 11] = p.inThrottle || 0; b[o + 12] = p.inBrake || 0; b[o + 13] = p.inSteer || 0;
      const tq = p.tumble && p.tumble.q;
      if (tq) { b[o + 14] = tq[0]; b[o + 15] = tq[1]; b[o + 16] = tq[2]; b[o + 17] = tq[3]; } else b[o + 17] = 9;
      for (let i = 0; i < 4; i++) {
        const w = p.wheels[i], q = o + P + i * W;
        if (!w) continue;
        b[q] = w.comp || 0; b[q + 1] = w.fz || 0; b[q + 2] = w.slipAngle || 0; b[q + 3] = w.slipRatio || 0; b[q + 4] = w.fx || 0; b[q + 5] = w.fy || 0; b[q + 6] = w.fmax || 0;
        b[q + 7] = w.sf ? w.sf.type : 0;
        b[q + 8] = (w.lock ? LOCK : 0) | (w.spinning ? SPIN : 0) | (w.tcActive ? TC : 0) | ((w.fz || 0) <= 0 ? AIR : 0) | (w.onOil ? OIL : 0);
        b[q + 9] = w.sg || 0; b[q + 10] = w.ground || 0; b[q + 11] = w.dirt || 0; b[q + 12] = w.temp || 0; b[q + 13] = w.core ?? w.temp ?? 0; b[q + 14] = w.press ?? 1; b[q + 15] = w.grain || 0; b[q + 16] = w.blister || 0;
      }
    }
    this.head = (this.head + 1) % this.cap;
    this.count = Math.min(this.cap, this.count + 1);
  }
  // copia in ordine (dal più vecchio al più nuovo) per l'analisi
  snapshot() {
    const { stride, cap, count, head, buf } = this;
    const data = new Float32Array(count * stride);
    const start = (head - count + cap) % cap;
    for (let f = 0; f < count; f++) data.set(buf.subarray(((start + f) % cap) * stride, ((start + f) % cap + 1) * stride), f * stride);
    const t0 = count ? data[0] : 0, t1 = count ? data[(count - 1) * stride] : 0;
    return { n: this.n, stride, count, data, t0, t1, events: this.events.filter(e => e.t >= t0 - 0.05 && e.t <= t1 + 0.05),
      cars: this.cars.map(c => ({ name: c.isPlayer ? 'TU' : c.name, color: c.color, isPlayer: !!c.isPlayer, wl: c.phys.wheels.map(w => [w.x, w.y]) })) };
  }
}
