import type { Track } from '../game/Track';
import { type CarSpec, F1_2026, RHO, G, maxDriveForce } from '../physics/CarSpec';

/**
 * Traiettoria ideale: minima curvatura entro i bordi (con un margine), poi profilo di velocità
 * con limiti di aderenza laterale (deportanza inclusa), accelerazione e frenata.
 */
export class RacingLine {
  offset: Float32Array;      // laterale per campione (+ sinistra)
  speed: Float32Array;       // velocità obiettivo (m/s)
  kappa: Float32Array;       // curvatura della traiettoria
  braking: Float32Array;     // 0..1 zone di frenata (per i segni di gomma)
  x: Float32Array; z: Float32Array;

  constructor(private track: Track, spec: CarSpec = F1_2026, margin = 1.25) {
    const n = track.n, S = track.samples;
    // ottimizzazione su una griglia rada (ogni 3 campioni = 6 m)
    const K = 3, m = Math.floor(n / K);
    const lo = new Float64Array(m), hi = new Float64Array(m), o = new Float64Array(m);
    const cx = new Float64Array(m), cz = new Float64Array(m), nx = new Float64Array(m), nz = new Float64Array(m);
    for (let j = 0; j < m; j++) {
      const s = S[j * K];
      cx[j] = s.x; cz[j] = s.z; nx[j] = s.nx; nz[j] = s.nz;
      hi[j] = s.hwL - margin + (s.kwL > 0 ? 0.5 : 0);
      lo[j] = -(s.hwR - margin + (s.kwR > 0 ? 0.5 : 0));
    }
    const px = (j: number) => cx[(j + m) % m] + nx[(j + m) % m] * o[(j + m) % m];
    const pz = (j: number) => cz[(j + m) % m] + nz[(j + m) % m] * o[(j + m) % m];
    for (let it = 0; it < 2500; it++) {
      const w = it < 300 ? 0.5 : 0.9;
      for (let j = 0; j < m; j++) {
        // minimizza le differenze seconde: (-p[j-2] + 4p[j-1] + 4p[j+1] - p[j+2]) / 6
        const tx = (-px(j - 2) + 4 * px(j - 1) + 4 * px(j + 1) - px(j + 2)) / 6;
        const tz = (-pz(j - 2) + 4 * pz(j - 1) + 4 * pz(j + 1) - pz(j + 2)) / 6;
        const d = (tx - cx[j]) * nx[j] + (tz - cz[j]) * nz[j];
        o[j] = Math.max(lo[j], Math.min(hi[j], o[j] + (d - o[j]) * w));
      }
    }
    // interpola su tutti i campioni
    this.offset = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const u = i / K, j0 = Math.floor(u) % m, j1 = (j0 + 1) % m, f = u - Math.floor(u);
      const v = o[j0] + (o[j1] - o[j0]) * f;
      const sm = S[i];
      this.offset[i] = Math.max(-(sm.hwR - margin + (sm.kwR > 0 ? 0.5 : 0)), Math.min(sm.hwL - margin + (sm.kwL > 0 ? 0.5 : 0), v));
    }
    this.x = new Float32Array(n); this.z = new Float32Array(n);
    for (let i = 0; i < n; i++) { this.x[i] = S[i].x + S[i].nx * this.offset[i]; this.z[i] = S[i].z + S[i].nz * this.offset[i]; }
    // curvatura della traiettoria (cerchio per tre punti distanti 3 campioni)
    this.kappa = new Float32Array(n);
    const q = 3;
    for (let i = 0; i < n; i++) {
      const a = (i - q + n) % n, b = (i + q) % n;
      const ax = this.x[a], az = this.z[a], bx = this.x[i], bz = this.z[i], c1 = this.x[b], c2 = this.z[b];
      const cross = (bx - ax) * (c2 - az) - (bz - az) * (c1 - ax);
      const la = Math.hypot(bx - ax, bz - az), lb = Math.hypot(c1 - bx, c2 - bz), lc = Math.hypot(c1 - ax, c2 - az);
      this.kappa[i] = (-2 * cross) / Math.max(1e-6, la * lb * lc);   // >0 = curva a sinistra
    }
    // smussa la curvatura
    const kk = Float32Array.from(this.kappa);
    for (let i = 0; i < n; i++) { let acc = 0; for (let d = -2; d <= 2; d++) acc += kk[(i + d + n) % n]; this.kappa[i] = acc / 5; }

    // profilo di velocità
    const kAero = (RHO * spec.ClA) / (2 * spec.mass);
    const vTop = spec.gearTop[spec.gearTop.length - 1] / 3.6;
    // aderenza con sensibilità al carico (come in CarPhysics) e un margine
    const muAt = (v: number) => spec.mu * 0.93 * (1.08 - 0.08 * Math.min(3, 1 + (kAero * v * v) / G));
    const latMax = (v: number) => muAt(v) * (G + kAero * v * v);
    const vmax = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const k = Math.abs(this.kappa[i]);
      let vv = vTop;
      for (let it = 0; it < 30; it++) vv = Math.min(vTop, Math.sqrt(latMax(vv) / Math.max(1e-6, k)));
      vmax[i] = vv;
    }
    const ds = track.step;
    const mu = spec.mu;
    const v = Float32Array.from(vmax);
    // due giri di passate avanti/indietro per chiudere il giro
    for (let pass = 0; pass < 2; pass++) {
      for (let k = 0; k < n; k++) {
        const i = k, j = (k + 1) % n;
        const vi = v[i];
        const lat = vi * vi * Math.abs(this.kappa[i]);
        const free = Math.sqrt(Math.max(0, 1 - (lat / latMax(vi)) ** 2));
        const drag = (0.5 * RHO * spec.CdA * vi * vi) / spec.mass;
        const acc = Math.min(maxDriveForce(spec, vi) / spec.mass, latMax(vi) * 0.5) * free - drag;
        v[j] = Math.min(v[j], Math.sqrt(Math.max(0, vi * vi + 2 * acc * ds)));
      }
      for (let k = n - 1; k >= 0; k--) {
        const i = k, j = (k + 1) % n;
        const vj = v[j];
        const lat = vj * vj * Math.abs(this.kappa[j]);
        const free = Math.sqrt(Math.max(0, 1 - (lat / latMax(vj)) ** 2));
        const drag = (0.5 * RHO * spec.CdA * vj * vj) / spec.mass;
        const dec = Math.min(spec.brakeForce / spec.mass, latMax(vj)) * 0.85 * Math.max(0.35, free) + drag;
        v[i] = Math.min(v[i], Math.sqrt(vj * vj + 2 * dec * ds));
      }
    }
    this.speed = v;
    this.braking = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const dv = v[i] - v[(i + 3) % n];
      this.braking[i] = Math.max(0, Math.min(1, dv / 4));
    }
    for (let p = 0; p < 2; p++) {
      const b = Float32Array.from(this.braking);
      for (let i = 0; i < n; i++) this.braking[i] = (b[(i - 1 + n) % n] + b[i] + b[(i + 1) % n]) / 3;
    }
  }

  private idx(s: number) {
    const u = this.track.wrapS(s) / this.track.step;
    const i = Math.floor(u) % this.track.n;
    return { i, j: (i + 1) % this.track.n, f: u - Math.floor(u) };
  }
  offsetAt(s: number) { const { i, j, f } = this.idx(s); return this.offset[i] + (this.offset[j] - this.offset[i]) * f; }
  speedAt(s: number) { const { i, j, f } = this.idx(s); return this.speed[i] + (this.speed[j] - this.speed[i]) * f; }
  kappaAt(s: number) { const { i, j, f } = this.idx(s); return this.kappa[i] + (this.kappa[j] - this.kappa[i]) * f; }

  /** tempo teorico sul giro */
  lapTime() {
    let t = 0;
    for (let i = 0; i < this.track.n; i++) t += this.track.step / Math.max(1, (this.speed[i] + this.speed[(i + 1) % this.track.n]) / 2);
    return t;
  }
}
