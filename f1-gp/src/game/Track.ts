import type { TrackGeometry, TrackMeta } from '../data/tracks';

export type SurfaceType = 'asphalt' | 'kerb' | 'runoff' | 'grass' | 'gravel';

export interface Sample {
  x: number; y: number; z: number;
  tx: number; tz: number;          // tangente (direzione di gara)
  nx: number; nz: number;          // normale verso sinistra
  s: number;                       // distanza dalla linea del via
  hwL: number; hwR: number;        // mezza larghezza asfalto per lato
  kwL: number; kwR: number;        // larghezza cordolo (0 = nessuno)
  surfL: number; surfR: number;    // superficie oltre il cordolo: 0 erba, 2 ghiaia, 3 asfalto
  wallL: number; wallR: number;    // distanza della barriera dal centro
  curv: number;                    // curvatura (>0 = curva a sinistra)
  slope: number;                   // pendenza dy/ds
}

export interface Projection {
  i: number;        // campione
  f: number;        // frazione verso il successivo
  s: number;        // distanza lungo il giro
  d: number;        // distanza laterale (+ sinistra)
  y: number;        // quota della superficie
  sample: Sample;
}

export interface SurfaceInfo { type: SurfaceType; grip: number; drag: number; bump: number }

const SURF: Record<SurfaceType, Omit<SurfaceInfo, 'type'>> = {
  asphalt: { grip: 1, drag: 0, bump: 0 },
  kerb: { grip: 0.93, drag: 0.01, bump: 1 },
  runoff: { grip: 0.92, drag: 0.01, bump: 0.1 },
  grass: { grip: 0.55, drag: 0.09, bump: 0.6 },
  gravel: { grip: 0.42, drag: 0.55, bump: 1.4 },
};

const STEP = 2;

export class Track {
  readonly samples: Sample[] = [];
  readonly n: number;
  readonly length: number;
  readonly step = STEP;
  readonly pit: { x: number; z: number }[] = [];
  private cells = new Map<number, number[]>();
  private cell = 24;

  constructor(readonly geo: TrackGeometry, readonly meta: TrackMeta) {
    const P = geo.points;
    const m = P.length;
    // lunghezze cumulative dei punti originali
    const cum = [0];
    for (let i = 1; i <= m; i++) {
      const a = P[i - 1], b = P[i % m];
      cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
    }
    const total = cum[m];
    const n = Math.round(total / STEP);
    const step = total / n;
    this.n = n;
    this.length = total;

    const cr = (p0: number, p1: number, p2: number, p3: number, t: number) => {
      const t2 = t * t, t3 = t2 * t;
      return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
    };
    const at = <T,>(arr: T[], i: number) => arr[((i % m) + m) % m];

    let j = 0;
    for (let k = 0; k < n; k++) {
      const s = k * step;
      while (cum[j + 1] < s) j++;
      const t = (s - cum[j]) / Math.max(1e-6, cum[j + 1] - cum[j]);
      const p0 = at(P, j - 1), p1 = at(P, j), p2 = at(P, j + 1), p3 = at(P, j + 2);
      const x = cr(p0[0], p1[0], p2[0], p3[0], t);
      const y = cr(p0[1], p1[1], p2[1], p3[1], t);
      const z = cr(p0[2], p1[2], p2[2], p3[2], t);
      const lerpA = (arr: number[][] | undefined, q: number, def: number) => {
        if (!arr) return def;
        const a = at(arr, j)[q], b = at(arr, j + 1)[q];
        return a + (b - a) * t;
      };
      const hw = p1[3] + (p2[3] - p1[3]) * t;
      const E = geo.edges, S = geo.side;
      const near = Math.round(t) === 0 ? j : j + 1;
      const kerbL = E ? at(E, near)[2] : 0, kerbR = E ? at(E, near)[3] : 0;
      this.samples.push({
        x, y, z, tx: 0, tz: 0, nx: 0, nz: 0, s,
        hwL: lerpA(E, 0, hw), hwR: lerpA(E, 1, hw),
        kwL: kerbL ? 1.25 : 0, kwR: kerbR ? 1.25 : 0,
        surfL: S ? at(S, near)[2] : 0, surfR: S ? at(S, near)[3] : 0,
        wallL: lerpA(S, 4, 18), wallR: lerpA(S, 5, 18),
        curv: 0, slope: 0,
      });
    }
    const smp = this.samples;
    // tangenti, normali, pendenze
    for (let i = 0; i < n; i++) {
      const a = smp[(i - 1 + n) % n], b = smp[(i + 1) % n];
      const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz);
      const p = smp[i];
      p.tx = dx / l; p.tz = dz / l; p.nx = p.tz; p.nz = -p.tx;
      p.slope = (b.y - a.y) / (2 * step);
    }
    // curvatura (variazione della direzione), smussata
    const raw: number[] = [];
    for (let i = 0; i < n; i++) {
      const a = smp[(i - 3 + n) % n], b = smp[(i + 3) % n];
      let dh = Math.atan2(b.tx, b.tz) - Math.atan2(a.tx, a.tz);
      while (dh > Math.PI) dh -= 2 * Math.PI;
      while (dh < -Math.PI) dh += 2 * Math.PI;
      raw.push(dh / (6 * step));
    }
    for (let i = 0; i < n; i++) {
      let acc = 0;
      for (let q = -3; q <= 3; q++) acc += raw[(i + q + n) % n];
      smp[i].curv = acc / 7;
    }
    if (geo.pit) for (const [x, z] of geo.pit) this.pit.push({ x, z });

    // indice spaziale
    smp.forEach((p, i) => {
      const key = this.key(Math.floor(p.x / this.cell), Math.floor(p.z / this.cell));
      let arr = this.cells.get(key);
      if (!arr) this.cells.set(key, (arr = []));
      arr.push(i);
    });

    this.fixWalls();
  }

  private key(cx: number, cz: number) { return (cx + 2048) * 4096 + (cz + 2048); }

  /** Barriere: mai oltre metà strada verso un altro tratto di pista, mai dentro la curva, muretto box. */
  private fixWalls() {
    const smp = this.samples, n = this.n;
    for (let i = 0; i < n; i++) {
      const s = smp[i];
      let clearL = 60, clearR = 60;
      for (let j = 0; j < n; j += 2) {
        let ds = Math.abs(s.s - smp[j].s);
        ds = Math.min(ds, this.length - ds);
        if (ds < 70) continue;
        const dx = smp[j].x - s.x, dz = smp[j].z - s.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 120) continue;
        const along = Math.abs(dx * s.tx + dz * s.tz);
        if (along > dist * 0.7) continue;
        if (dx * s.nx + dz * s.nz > 0) clearL = Math.min(clearL, dist); else clearR = Math.min(clearR, dist);
      }
      const R = 1 / Math.max(1e-4, Math.abs(s.curv));
      let wL = Math.min(s.wallL, clearL / 2 - 1.5), wR = Math.min(s.wallR, clearR / 2 - 1.5);
      if (s.curv > 0) wL = Math.min(wL, 0.75 * R);
      if (s.curv < 0) wR = Math.min(wR, 0.75 * R);
      // all'interno delle curve strette la carreggiata non si chiude su sé stessa
      if (s.curv > 0) s.hwL = Math.min(s.hwL, Math.max(3, 0.8 * R));
      if (s.curv < 0) s.hwR = Math.min(s.hwR, Math.max(3, 0.8 * R));
      s.wallL = Math.max(s.hwL + s.kwL + 1.5, wL);
      s.wallR = Math.max(s.hwR + s.kwR + 1.5, wR);
    }
    // muretto box lungo la corsia dei box
    if (this.pit.length) {
      const side = this.geo.pitSide ?? -1;
      for (const s of smp) {
        let best = Infinity;
        for (const p of this.pit) {
          const dx = p.x - s.x, dz = p.z - s.z;
          const lat = (dx * s.nx + dz * s.nz) * side;
          const along = Math.abs(dx * s.tx + dz * s.tz);
          if (lat > 0 && along < 6) best = Math.min(best, lat);
        }
        if (best < 45) {
          const w = Math.max((side > 0 ? s.hwL : s.hwR) + 2.5, best - 7.5);
          if (side > 0) s.wallL = Math.min(s.wallL, w); else s.wallR = Math.min(s.wallR, w);
          (s as Sample & { pitLat?: number }).pitLat = best;
        }
      }
    }
    // smussa (minimo locale) per evitare spigoli
    for (let pass = 0; pass < 3; pass++) {
      const l = smp.map((_, i) => Math.min(...[-2, -1, 0, 1, 2].map((k) => smp[(i + k + n) % n].wallL)));
      const r = smp.map((_, i) => Math.min(...[-2, -1, 0, 1, 2].map((k) => smp[(i + k + n) % n].wallR)));
      smp.forEach((s, i) => { s.wallL = l[i]; s.wallR = r[i]; });
    }
  }

  wrapS(s: number) { return ((s % this.length) + this.length) % this.length; }

  /** Proietta un punto sulla pista. hint = ultimo campione noto (ricerca locale). */
  project(x: number, z: number, hint = -1): Projection {
    const smp = this.samples, n = this.n;
    let bi = -1, bd = Infinity;
    if (hint >= 0) {
      for (let k = -14; k <= 14; k++) {
        const i = (hint + k + n) % n, p = smp[i];
        const d = (p.x - x) ** 2 + (p.z - z) ** 2;
        if (d < bd) { bd = d; bi = i; }
      }
      if (bd > 40 * 40) bi = -1;
    }
    if (bi < 0) {
      const cx = Math.floor(x / this.cell), cz = Math.floor(z / this.cell);
      for (let r = 1; r < 40 && bi < 0; r += 2) {
        for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) {
          const arr = this.cells.get(this.key(cx + a, cz + b));
          if (!arr) continue;
          for (const i of arr) {
            const p = smp[i], d = (p.x - x) ** 2 + (p.z - z) ** 2;
            if (d < bd) { bd = d; bi = i; }
          }
        }
      }
      if (bi < 0) bi = 0;
    }
    // segmento migliore tra (bi-1,bi) e (bi,bi+1)
    const p = smp[bi];
    const ax = x - p.x, az = z - p.z;
    let along = ax * p.tx + az * p.tz;
    let i = bi;
    if (along < 0) { i = (bi - 1 + n) % n; along += this.step; }
    const a = smp[i], b = smp[(i + 1) % n];
    const f = Math.max(0, Math.min(1, along / this.step));
    const px = a.x + (b.x - a.x) * f, pz = a.z + (b.z - a.z) * f;
    const nx = a.nx + (b.nx - a.nx) * f, nz = a.nz + (b.nz - a.nz) * f;
    const d = (x - px) * nx + (z - pz) * nz;
    const y = a.y + (b.y - a.y) * f;
    return { i, f, s: this.wrapS(a.s + f * this.step), d, y, sample: a };
  }

  surfaceAt(pr: Projection): SurfaceInfo {
    const s = pr.sample, left = pr.d > 0, ad = Math.abs(pr.d);
    const hw = left ? s.hwL : s.hwR, kw = left ? s.kwL : s.kwR;
    let type: SurfaceType;
    if (ad <= hw) type = 'asphalt';
    else if (ad <= hw + kw) type = 'kerb';
    else {
      const code = left ? s.surfL : s.surfR;
      type = code === 2 ? 'gravel' : code === 3 ? 'runoff' : 'grass';
      // fascia di asfalto/erba sintetica di 1.5 m oltre il cordolo
      if (ad < hw + kw + 1.5 && type === 'grass') type = 'runoff';
    }
    return { type, ...SURF[type] };
  }

  /** Campione interpolato alla distanza s */
  frameAt(s: number) {
    const u = this.wrapS(s) / this.step;
    const i = Math.floor(u) % this.n, f = u - Math.floor(u);
    const a = this.samples[i], b = this.samples[(i + 1) % this.n];
    const L = (k: keyof Sample) => (a[k] as number) + ((b[k] as number) - (a[k] as number)) * f;
    return {
      i, x: L('x'), y: L('y'), z: L('z'), tx: L('tx'), tz: L('tz'), nx: L('nx'), nz: L('nz'),
      hwL: L('hwL'), hwR: L('hwR'), curv: L('curv'), heading: Math.atan2(L('tx'), L('tz')),
    };
  }

  pointAt(s: number, d: number) {
    const f = this.frameAt(s);
    return { x: f.x + f.nx * d, y: f.y, z: f.z + f.nz * d, heading: f.heading, i: f.i };
  }

  /** casella di partenza k (0 = pole): due file sfalsate di 8 m dietro la linea del via */
  gridSlot(k: number) {
    return { s: this.wrapS(-10 - k * 8), d: (k % 2 === 0 ? -1 : 1) * 2.4 };
  }

  /** distanza in avanti da a a b lungo il giro */
  ahead(a: number, b: number) { return this.wrapS(b - a); }

  bounds() {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const p of this.samples) {
      minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
      minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z);
    }
    return { minX, maxX, minZ, maxZ };
  }

  /** quota del terreno dai dati di elevazione (fuori pista) */
  terrainHeight(x: number, z: number): number | null {
    const g = this.geo.grid;
    if (!g) return null;
    const u = (x - g.x0) / g.step, v = (z - g.z0) / g.step;
    const i = Math.max(0, Math.min(g.nx - 2, Math.floor(u))), j = Math.max(0, Math.min(g.nz - 2, Math.floor(v)));
    const fu = Math.max(0, Math.min(1, u - i)), fv = Math.max(0, Math.min(1, v - j));
    const h = (a: number, b: number) => g.h[b * g.nx + a];
    return (h(i, j) * (1 - fu) + h(i + 1, j) * fu) * (1 - fv) + (h(i, j + 1) * (1 - fu) + h(i + 1, j + 1) * fu) * fv;
  }
}
