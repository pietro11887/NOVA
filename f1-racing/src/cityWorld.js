// Nova City: la città inventata della guida libera. Qui ci sono solo i dati e le domande della fisica
// (niente grafica): strade, incroci, quartieri, palazzi, alberi, lampioni, terreno, fiume e mare.
//
// Coordinate: x verso est, z verso sud (il mare è a sud), metri. Circa 5,5 × 3,7 km.
// Quartieri:
// - centro storico: vie storte e strette (molte a senso unico, col pavé), piazza del Duomo, circonvallazione
// - centro moderno: grattacieli, viali larghi in una griglia girata, semafori, rotonda grande
// - lungomare: strada costiera con hotel, passeggiata con i pini, spiaggia; galleria nel promontorio
// - zona industriale (oltre il promontorio): stradoni dritti, capannoni, serbatoi, porto con le gru
// - villette (di là dal fiume): strade curve, vicoli ciechi, una rotonda piccola
// - montagna: strada asfaltata a tornanti fino alla vetta, sterrati e fango nel bosco, la cava
// - collegamenti: il fiume con i ponti, la tangenziale con il tunnel sotto la collina

export const CURB = 0.16;           // altezza dei marciapiedi (grafica e fisica)
export const SEA_LEVEL = -0.35;
// superfici (come SURF di track.js): 0 asfalto, 3 prato, 4 sabbia/ghiaia, 5 sterrato, 6 fango
export const S_ROAD = 0, S_GRASS = 3, S_SAND = 4, S_DIRT = 5, S_MUD = 6;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const BOUNDS = { x0: -2700, x1: 3300, z0: -2700, z1: 1300 };

// ---------------------------------------------------------------- linee
function catmull(P, step, closed = false) {
  const out = [], n = P.length, m = closed ? n : n - 1;
  for (let i = 0; i < m; i++) {
    const g = k => (closed ? P[(k + n) % n] : P[clamp(k, 0, n - 1)]);
    const p0 = g(i - 1), p1 = g(i), p2 = g(i + 1), p3 = g(i + 2);
    const len = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), k = Math.max(1, Math.ceil(len / step));
    for (let j = 0; j < k; j++) {
      const t = j / k, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(closed ? out[0].slice() : P[n - 1].slice());
  return out;
}
function resample(P, step) {
  const out = [P[0].slice()];
  let carry = 0;
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1], b = P[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let s = step - carry;
    while (s < l) { out.push([a[0] + (b[0] - a[0]) * s / l, a[1] + (b[1] - a[1]) * s / l]); s += step; }
    carry = l - (s - step);
  }
  const last = P[P.length - 1];
  if (Math.hypot(last[0] - out[out.length - 1][0], last[1] - out[out.length - 1][1]) > step * 0.3) out.push(last.slice()); else out[out.length - 1] = last.slice();
  return out;
}
const segDist = (x, z, ax, az, bx, bz) => {
  const sx = bx - ax, sz = bz - az, l2 = sx * sx + sz * sz, t = l2 > 0 ? clamp(((x - ax) * sx + (z - az) * sz) / l2, 0, 1) : 0;
  return [Math.hypot(x - ax - sx * t, z - az - sz * t), t];
};
function pip(poly, x, z) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c;
  }
  return c;
}

// indice spaziale generico di segmenti (polilinee): celle fisse
class SegIndex {
  constructor(C = 24) { this.C = C; this.X0 = BOUNDS.x0 - 200; this.Z0 = BOUNDS.z0 - 200; this.NX = Math.ceil((BOUNDS.x1 - BOUNDS.x0 + 400) / C); this.NZ = Math.ceil((BOUNDS.z1 - BOUNDS.z0 + 400) / C); this.cells = new Array(this.NX * this.NZ); }
  add(id, i, ax, az, bx, bz, m) {
    const C = this.C, cx0 = Math.max(0, Math.floor((Math.min(ax, bx) - m - this.X0) / C)), cx1 = Math.min(this.NX - 1, Math.floor((Math.max(ax, bx) + m - this.X0) / C));
    const cz0 = Math.max(0, Math.floor((Math.min(az, bz) - m - this.Z0) / C)), cz1 = Math.min(this.NZ - 1, Math.floor((Math.max(az, bz) + m - this.Z0) / C));
    for (let cx = cx0; cx <= cx1; cx++) for (let cz = cz0; cz <= cz1; cz++) { const k = cz * this.NX + cx; (this.cells[k] || (this.cells[k] = [])).push(id, i); }
  }
  at(x, z) { const cx = Math.floor((x - this.X0) / this.C), cz = Math.floor((z - this.Z0) / this.C); if (cx < 0 || cz < 0 || cx >= this.NX || cz >= this.NZ) return null; return this.cells[cz * this.NX + cx] || null; }
}

// ---------------------------------------------------------------- geografia
export const OLD = { x: 0, z: 120, r: 400 };            // centro storico (piazza al centro)
export const MOD = { x: 1050, z: 40, ang: 0.21 };       // centro moderno (griglia girata)
const SPUR = { x: 120, z: -790, r: 340, h: 48 };          // collina sopra il tunnel della tangenziale
const HEAD = { x: 2080, z: 870, r: 330, h: 60 };          // promontorio sul mare (galleria)
// costa: la strada del lungomare (z in funzione di x) e la riva
export const coastZ = x => 760 + 55 * Math.sin(x / 430) + 22 * Math.sin(x / 150 + 1);
export const COAST_HW = 7.5, PROM_W = 8;
export const shoreZ = x => coastZ(x) + COAST_HW + PROM_W + 42;
const RIVER = catmull([[-470, -2750], [-560, -2150], [-430, -1650], [-560, -1150], [-500, -760], [-640, -300], [-560, 150], [-690, 560], [-660, 1300]], 10);
const RIVER_HW = 19;
const MODcos = Math.cos(MOD.ang), MODsin = Math.sin(MOD.ang);
const toMod = (x, z) => { const dx = x - MOD.x, dz = z - MOD.z; return [dx * MODcos + dz * MODsin, -dx * MODsin + dz * MODcos]; };
const fromMod = (u, v) => [MOD.x + u * MODcos - v * MODsin, MOD.z + u * MODsin + v * MODcos];
const MOD_U = [-480, -320, -160, 0, 160, 320, 480], MOD_V = [-300, -180, -60, 60, 180, 300];

// indice del fiume (per il terreno)
const RIV = new SegIndex(40);
for (let i = 0; i < RIVER.length - 1; i++) RIV.add(0, i, RIVER[i][0], RIVER[i][1], RIVER[i + 1][0], RIVER[i + 1][1], 60);
export function riverDist(x, z) {
  const L = RIV.at(x, z); if (!L) return 1e9;
  let best = 1e9;
  for (let k = 0; k < L.length; k += 2) { const i = L[k + 1], a = RIVER[i], b = RIVER[i + 1], [d] = segDist(x, z, a[0], a[1], b[0], b[1]); if (d < best) best = d; }
  return best;
}
export { RIVER, RIVER_HW };

// terreno naturale (senza strade)
export function terrain(x, z) {
  let h = 0;
  // montagne a nord
  if (z < -560) {
    const n = smooth(-560, -2300, z);
    h += 250 * Math.pow(n, 1.35) * (1 + 0.18 * Math.sin(x / 310 + 0.4) + 0.1 * Math.sin(x / 113 + 2) * n);
  }
  // collina della tangenziale e promontorio
  { const d = Math.hypot(x - SPUR.x, (z - SPUR.z) * 1.2); if (d < SPUR.r) h += SPUR.h * (1 - smooth(0, SPUR.r, d)); }
  { const d = Math.hypot(x - HEAD.x, z - HEAD.z); if (d < HEAD.r) h += HEAD.h * (1 - smooth(60, HEAD.r, d)); }
  // colline ai lati
  if (x < -2350) h += smooth(-2350, -2800, x) * 90;
  if (x > 3050) h += smooth(3050, 3500, x) * 90;
  // spiaggia e mare (il porto industriale ha la banchina dritta)
  const zs = coastZ(x) + COAST_HW + PROM_W;
  if (z > zs) {
    if (x > 2320 && x < 3050) { if (z > zs + 70) h = Math.min(h, -8); }
    else h = Math.min(h, h - Math.min(8, (z - zs) * 0.009 + Math.max(0, z - zs - 45) * 0.08));
  }
  // il fiume scava il suo letto
  const rd = riverDist(x, z);
  if (rd < 40) h -= 5.5 * (1 - smooth(RIVER_HW - 4, 40, rd));
  return h;
}

// quartiere di un punto
export function district(x, z) {
  if (Math.hypot(x - OLD.x, z - OLD.z) < OLD.r + 10) return 'old';
  const [u, v] = toMod(x, z);
  if (Math.abs(u) < 560 && Math.abs(v) < 370) return 'modern';
  if (x > 2300 && z > -700) return 'ind';
  if (z > coastZ(x) - 135 && z < coastZ(x) + COAST_HW + PROM_W + 1 && x > -2400 && x < 1880) return 'coast';
  if (x < -780 && z > -560 && x > -2400) return 'res';
  if (z < -480) return 'mountain';
  return 'mixed';
}

// ---------------------------------------------------------------- strade
// opzioni: kind, hw (mezza larghezza), lanes (per verso), oneway (1 nel verso dei punti), surf ('asphalt' | 'cobble' | 'dirt' | 'mud'),
// walk (marciapiedi), lit (lampioni), speed (km/h), closed (anello), level (y fissa), profile ('terrain': segue il terreno lisciato)
function makeRoads(r) {
  const R = [];
  const add = (pts, o) => { const road = { pts, ...o }; R.push(road); return road; };
  const curve = (P, step = 4, closed = false) => resample(catmull(P, 3, closed), step);
  const jit = (a) => (r() - 0.5) * a;

  // ---- centro storico: circonvallazione (anello), anello interno, raggi storti, piazza
  const ringPts = (rad, n, wob) => { const P = []; for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2; const rr = rad * (1 + wob * Math.sin(a * 3 + 1) + wob * 0.6 * Math.sin(a * 5 + 2)); P.push([OLD.x + Math.cos(a) * rr, OLD.z - Math.sin(a) * rr]); } return P; };
  // (in senso antiorario visti dall'alto: si guida a destra)
  add(curve(ringPts(OLD.r, 24, 0.005), 4, true), { kind: 'ring', hw: 7.5, lanes: 2, surf: 'asphalt', walk: true, lit: true, speed: 50, closed: true, trees: true, name: 'Circonvallazione' });
  const inner = add(curve(ringPts(175, 14, 0.08), 4, true), { kind: 'old', hw: 3.4, lanes: 1, oneway: 1, surf: 'cobble', walk: true, lit: true, speed: 25, closed: true });
  void inner;
  add(curve(ringPts(52, 10, 0), 3, true), { kind: 'old', hw: 3.6, lanes: 1, oneway: 1, surf: 'cobble', walk: false, lit: true, speed: 20, closed: true, piazza: true });
  const NR = 11;
  for (let k = 0; k < NR; k++) {
    const a = (k + 0.3 + (k === 0 ? 0 : 0)) / NR * Math.PI * 2, P = [];
    for (let t = 52; t <= OLD.r + 1; t += 45) {
      const rr = t === 52 ? 52 : Math.min(OLD.r, t), aa = a + (t > 52 && t < OLD.r ? jit(0.05) + Math.sin(t / 60 + k) * 0.03 : 0);
      P.push([OLD.x + Math.cos(aa) * rr, OLD.z - Math.sin(aa) * rr]);
    }
    P[P.length - 1] = [OLD.x + Math.cos(a) * OLD.r * 1.002, OLD.z - Math.sin(a) * OLD.r * 1.002];
    const main = k % 3 === 0;
    add(curve(P), main ? { kind: 'old', hw: 4.6, lanes: 1, surf: 'cobble', walk: true, lit: true, speed: 30 }
      : { kind: 'old', hw: 3.3, lanes: 1, oneway: k % 2 ? 1 : -1, surf: 'cobble', walk: true, lit: true, speed: 25 });
  }
  // vicoli tra un raggio e l'altro (a due distanze dal centro): archi che incrociano i raggi
  for (let k = 0; k < NR; k++) for (const rr of [105, 290]) {
    if ((k + (rr > 200 ? 1 : 0)) % 2) continue;
    const a0 = (k + 0.3) / NR * Math.PI * 2 - 0.06, a1 = (k + 1.3) / NR * Math.PI * 2 + 0.06, P = [];
    if (rr < 200 && a0 < Math.PI / 2 && a1 > Math.PI / 2) continue;          // (lì c'è il Duomo)
    for (let t = 0; t <= 5; t++) { const aa = a0 + (a1 - a0) * t / 5, q = rr + Math.sin(t * 1.7 + k) * 10; P.push([OLD.x + Math.cos(aa) * q, OLD.z - Math.sin(aa) * q]); }
    add(curve(P), { kind: 'old', hw: 3.1, lanes: 1, oneway: k % 2 ? 1 : -1, surf: 'cobble', walk: true, lit: true, speed: 20 });
  }
  // ---- centro moderno: griglia girata, viali e vie; rotonda grande all'ingresso ovest
  for (const u of MOD_U) { const ave = u === 0 || Math.abs(u) === 480; add(resample([fromMod(u, MOD_V[0]), fromMod(u, MOD_V[MOD_V.length - 1])], 4), { kind: ave ? 'avenue' : 'street', hw: ave ? 9 : 6, lanes: ave ? 2 : 1, surf: 'asphalt', walk: true, lit: true, speed: ave ? 60 : 50, trees: ave, signal: true }); }
  for (const v of MOD_V) { const ave = v === 60 || Math.abs(v) === 300; add(resample([fromMod(MOD_U[0], v), fromMod(MOD_U[MOD_U.length - 1], v)], 4), { kind: ave ? 'avenue' : 'street', hw: ave ? 9 : 6, lanes: ave ? 2 : 1, surf: 'asphalt', walk: true, lit: true, speed: ave ? 60 : 50, trees: ave, signal: true }); }
  const RB = { x: 520, z: 120, r: 38 };
  { const P = []; for (let k = 0; k < 28; k++) { const a = k / 28 * Math.PI * 2; P.push([RB.x + Math.cos(a) * RB.r, RB.z - Math.sin(a) * RB.r]); } add(resample(catmull(P, 3, true), 4), { kind: 'round', hw: 6.5, lanes: 1, oneway: 1, surf: 'asphalt', walk: true, lit: true, speed: 35, closed: true, island: RB }); }
  // collegamenti alla rotonda: dalla circonvallazione e dal viale centrale del moderno
  add(curve([[OLD.x + OLD.r - 2, OLD.z], [455, 120], [RB.x - RB.r, RB.z]]), { kind: 'avenue', hw: 8, lanes: 2, surf: 'asphalt', walk: true, lit: true, speed: 50, trees: true });
  add(curve([[RB.x + RB.r, RB.z], [fromMod(MOD_U[0], 60)[0] - 30, fromMod(MOD_U[0], 60)[1] - 4], fromMod(MOD_U[0], 60)]), { kind: 'avenue', hw: 8, lanes: 2, surf: 'asphalt', walk: true, lit: true, speed: 50, trees: true });

  // ---- lungomare: dalla foce del fiume al promontorio, poi la galleria e il porto industriale
  const C = []; for (let x = -2450; x <= 3100; x += 25) C.push([x, coastZ(x)]);
  add(resample(C, 4), { kind: 'coast', hw: COAST_HW, lanes: 2, surf: 'asphalt', walk: true, promenade: true, lit: true, speed: 60, profile: 'level', trees: true, tunnelAuto: true });
  // collegamenti dal centro al mare (vie verso sud)
  for (const k of [-260, 0, 250]) add(curve([[OLD.x + k, OLD.z + Math.sqrt(OLD.r * OLD.r - k * k) - 1], [k * 1.1, (OLD.z + coastZ(k)) / 2 + 30], [k * 1.15, coastZ(k * 1.15)]]), { kind: 'street', hw: 6, lanes: 1, surf: 'asphalt', walk: true, lit: true, speed: 50 });
  for (const u of [-320, 160, 480]) { const [x0, z0] = fromMod(u, 300); add(curve([[x0, z0], [x0 + 10, (z0 + coastZ(x0)) / 2], [x0 + 15, coastZ(x0 + 15)]]), { kind: 'street', hw: 6, lanes: 1, surf: 'asphalt', walk: true, lit: true, speed: 50 }); }

  // ---- zona industriale: griglia dritta oltre il promontorio
  const IX = [2360, 2600, 2840, 3060], IZ = [-620, -380, -140, 100, 340, 560];
  for (const x of IX) add(resample([[x, IZ[0]], [x, coastZ(x)]], 4), { kind: 'ind', hw: 7, lanes: 1, surf: 'asphalt', walk: false, lit: true, speed: 60, truck: true });
  for (const z of IZ) add(resample([[IX[0], z], [IX[IX.length - 1], z]], 4), { kind: 'ind', hw: 7, lanes: 1, surf: 'asphalt', walk: false, lit: true, speed: 60, truck: true });

  // ---- tangenziale: da ovest a est a nord della città, ponte sul fiume, tunnel sotto la collina
  const T = curve([[-2300, -380], [-1700, -470], [-1100, -560], [-520, -650], [120, -720], [700, -640], [1300, -560], [1900, -560], [2360, -620]], 4);
  add(T, { kind: 'hwy', hw: 8.5, lanes: 2, surf: 'asphalt', walk: false, lit: true, speed: 90, profile: 'smooth', tunnelAuto: true, rails: true });
  // svincoli (strade che portano in città)
  add(curve([[-1100, -560], [-1150, -380], [-1250, -220]]), { kind: 'street', hw: 6, lanes: 1, surf: 'asphalt', walk: false, lit: true, speed: 60, profile: 'smooth' });
  add(curve([[700, -640], [520, -480], [OLD.x + 250, OLD.z - Math.sqrt(OLD.r * OLD.r - 250 * 250) + 1]]), { kind: 'street', hw: 6.5, lanes: 1, surf: 'asphalt', walk: false, lit: true, speed: 60, profile: 'smooth' });
  add(curve([[1300, -560], fromMod(0, -360), fromMod(0, -300)]), { kind: 'avenue', hw: 8, lanes: 2, surf: 'asphalt', walk: false, lit: true, speed: 60, profile: 'smooth' });
  add(curve([[1900, -560], [2100, -380], [IX[0], -380]]), { kind: 'ind', hw: 7, lanes: 1, surf: 'asphalt', walk: false, lit: true, speed: 60, profile: 'smooth' });

  // ---- tra il centro e il fiume, e oltre: le villette (strade curve, vicoli ciechi, rotonda piccola)
  const WB = add(curve([[OLD.x - OLD.r + 2, OLD.z + 10], [-560, 140], [-880, 110], [-1250, 40], [-1700, 60], [-2200, 140]]), { kind: 'street', hw: 6.5, lanes: 1, surf: 'asphalt', walk: true, lit: true, speed: 50, trees: true });
  void WB;
  const RB2 = { x: -1250, z: 40, r: 22 };
  { const P = []; for (let k = 0; k < 20; k++) { const a = k / 20 * Math.PI * 2; P.push([RB2.x + Math.cos(a) * RB2.r, RB2.z - Math.sin(a) * RB2.r]); } add(resample(catmull(P, 3, true), 4), { kind: 'round', hw: 5.5, lanes: 1, oneway: 1, surf: 'asphalt', walk: true, lit: true, speed: 30, closed: true, island: RB2 }); }
  add(curve([[-1250, -220], [-1240, -120], [RB2.x, RB2.z - RB2.r]]), { kind: 'res', hw: 5, lanes: 1, surf: 'asphalt', walk: true, lit: true, speed: 40 });
  add(curve([[RB2.x, RB2.z + RB2.r], [-1230, 260], [-1180, 480], [-1150, coastZ(-1150)]]), { kind: 'res', hw: 5, lanes: 1, surf: 'asphalt', walk: true, lit: true, speed: 40 });
  // anelli e vicoli ciechi
  const loopRes = (cx, cz, rx, rz) => { const P = []; for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2; P.push([cx + Math.cos(a) * rx * (1 + jit(0.15)), cz - Math.sin(a) * rz * (1 + jit(0.15))]); } return resample(catmull(P, 3, true), 4); };
  for (const [cx, cz, rx, rz] of [[-1000, -230, 150, 110], [-1650, -210, 180, 120], [-2050, -120, 140, 120], [-1550, 330, 200, 120], [-1950, 360, 170, 110], [-950, 380, 120, 100]]) add(loopRes(cx, cz, rx, rz), { kind: 'res', hw: 4.6, lanes: 1, surf: 'asphalt', walk: true, lit: true, speed: 40, closed: true });
  // collegamenti degli anelli alla strada principale
  for (const [x0, z0, x1, z1] of [[-1000, -120, -1000, 75], [-1650, -90, -1640, 50], [-2050, 0, -2060, 115], [-1550, 210, -1560, 62], [-1950, 250, -1960, 100], [-950, 280, -940, 105]]) add(curve([[x0, z0], [(x0 + x1) / 2 + jit(20), (z0 + z1) / 2], [x1, z1]]), { kind: 'res', hw: 4.6, lanes: 1, surf: 'asphalt', walk: true, lit: true, speed: 40 });
  for (const [x0, z0, a] of [[-1100, -330, -1.9], [-1830, -300, -1.4], [-1350, 420, 1.2], [-2150, 470, 1.8], [-830, -310, -1.2]]) {
    const P = [[x0, z0]]; for (let k = 1; k <= 3; k++) P.push([x0 + Math.cos(a) * 45 * k + jit(10), z0 - Math.sin(a) * 45 * k]);
    add(curve(P), { kind: 'res', hw: 4.4, lanes: 1, surf: 'asphalt', walk: true, lit: true, speed: 30, deadEnd: true });
  }
  // la zona mista tra il centro storico e il moderno, a nord del centro
  add(curve([[OLD.x - 200, OLD.z - Math.sqrt(OLD.r * OLD.r - 200 * 200) + 1], [-260, -420], [-180, -520], [-60, -560]]), { kind: 'street', hw: 6, lanes: 1, surf: 'asphalt', walk: true, lit: true, speed: 50 });

  // ---- montagna: strada asfaltata a tornanti dalla zona nord fino alla vetta (passa sopra il tunnel)
  const M = [[-60, -560], [-30, -640], [60, -700], [230, -760], [300, -810], [260, -860], [80, -880], [-160, -930], [-260, -980], [-230, -1040], [-60, -1070],
    [180, -1120], [330, -1190], [320, -1250], [160, -1290], [-80, -1340], [-200, -1410], [-150, -1480], [40, -1520], [230, -1580], [300, -1650], [230, -1710], [80, -1740]];
  add(curve(M), { kind: 'mountain', hw: 4.4, lanes: 1, surf: 'asphalt', walk: false, lit: false, speed: 50, profile: 'terrain', rails: true });
  // sterrati e fango nel bosco: alla cava (ovest) e al rifugio (est), con un anello nel fango
  add(curve([[-260, -980], [-520, -1000], [-760, -1080], [-900, -1180], [-980, -1300]]), { kind: 'dirt', hw: 3.6, lanes: 1, surf: 'dirt', walk: false, lit: false, speed: 35, profile: 'terrain' });
  add(curve([[-980, -1300], [-1100, -1250], [-1200, -1330], [-1150, -1450], [-1000, -1480], [-900, -1400], [-980, -1300]]), { kind: 'dirt', hw: 3.8, lanes: 1, surf: 'mud', walk: false, lit: false, speed: 25, profile: 'terrain', closed: false });
  add(curve([[330, -1190], [560, -1230], [760, -1330], [880, -1460], [840, -1580]]), { kind: 'dirt', hw: 3.4, lanes: 1, surf: 'dirt', walk: false, lit: false, speed: 35, profile: 'terrain' });
  add(curve([[760, -1330], [650, -1450], [520, -1500], [400, -1600], [300, -1650]]), { kind: 'dirt', hw: 3.2, lanes: 1, surf: 'mud', walk: false, lit: false, speed: 25, profile: 'terrain' });
  add(curve([[-760, -1080], [-760, -900], [-800, -760], [-820, -605]]), { kind: 'dirt', hw: 3.4, lanes: 1, surf: 'mud', walk: false, lit: false, speed: 30, profile: 'terrain' });
  return R;
}

// quota lungo le strade: piano in città, lisciata sul terreno in montagna, a livello costante nelle gallerie
function roadProfiles(R) {
  for (const r of R) {
    const n = r.pts.length;
    r.len = [0]; for (let i = 1; i < n; i++) r.len.push(r.len[i - 1] + Math.hypot(r.pts[i][0] - r.pts[i - 1][0], r.pts[i][1] - r.pts[i - 1][1]));
    r.L = r.len[n - 1];
    const T = r.pts.map(p => terrain(p[0], p[1]));
    let Y;
    if (r.profile === 'terrain' || r.profile === 'smooth') {
      Y = T.slice();
      // il letto del fiume non conta (si passa sul ponte)
      for (let i = 0; i < n; i++) if (riverDist(r.pts[i][0], r.pts[i][1]) < RIVER_HW + 12) Y[i] = NaN;
      // tunnel: la quota non segue la collina (la si interpola tra gli imbocchi)
      if (r.profile === 'smooth') for (let i = 0; i < n; i++) if (T[i] > 12) Y[i] = NaN;
      // riempie i buchi interpolando
      let last = -1;
      for (let i = 0; i < n; i++) if (!isNaN(Y[i])) { if (last < i - 1) for (let j = last + 1; j < i; j++) Y[j] = last < 0 ? Y[i] : Y[last] + (Y[i] - Y[last]) * (r.len[j] - r.len[last]) / (r.len[i] - r.len[last]); last = i; }
      for (let j = last + 1; j < n; j++) Y[j] = last >= 0 ? Y[last] : 0;
      const W = r.profile === 'smooth' ? 20 : 10;
      for (let pass = 0; pass < 5; pass++) { const sm = Y.map((_, i) => { let a = 0, w = 0; for (let j = -W; j <= W; j++) { const k = clamp(i + j, 0, n - 1); a += Y[k]; w++; } return a / w; }); for (let i = 1; i < n - 1; i++) Y[i] = sm[i]; }
      const G = r.kind === 'dirt' ? 0.16 : r.kind === 'mountain' ? 0.12 : 0.1;
      for (let i = 1; i < n; i++) { const ds = r.len[i] - r.len[i - 1]; Y[i] = clamp(Y[i], Y[i - 1] - ds * G, Y[i - 1] + ds * G); }
      if (r.profile === 'smooth') { Y[0] = Math.max(0, T[0]); }
    } else Y = r.pts.map(() => 0);
    r.y = Y;
    // gallerie e ponti: dove il terreno sta molto sopra la strada, o dove si passa sul fiume
    r.tunnel = r.pts.map((p, i) => !!r.tunnelAuto && T[i] > Y[i] + 7.5);
    r.bridge = r.pts.map((p, i) => riverDist(p[0], p[1]) < RIVER_HW + 6 && T[i] < Y[i] - 1);
    // (un tunnel vero è lungo: i pezzetti si tolgono)
    for (const key of ['tunnel']) { const A = r[key]; let i = 0; while (i < n) { if (!A[i]) { i++; continue; } let j = i; while (j < n && A[j]) j++; if (r.len[Math.min(j, n - 1)] - r.len[i] < 40) for (let k = i; k < j; k++) A[k] = false; i = j; } }
  }
}

// ---------------------------------------------------------------- rete: incroci e tratti
function buildNetwork(R) {
  // 1) incroci tra strade allo stesso livello (niente incroci sotto le gallerie o sui ponti)
  const idx = new SegIndex(32);
  R.forEach((r, ri) => { for (let i = 0; i < r.pts.length - 1; i++) idx.add(ri, i, r.pts[i][0], r.pts[i][1], r.pts[i + 1][0], r.pts[i + 1][1], 1); });
  const splits = R.map(() => []);                // [indice segmento, t]
  const seen = new Set();
  for (let ri = 0; ri < R.length; ri++) {
    const r = R[ri];
    for (let i = 0; i < r.pts.length - 1; i++) {
      const [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1];
      const L = idx.at((ax + bx) / 2, (az + bz) / 2); if (!L) continue;
      for (let k = 0; k < L.length; k += 2) {
        const rj = L[k], j = L[k + 1];
        if (rj < ri || (rj === ri && Math.abs(j - i) < 3)) continue;
        const key = ri + ':' + i + ':' + rj + ':' + j; if (seen.has(key)) continue; seen.add(key);
        const s = R[rj], [cx, cz] = s.pts[j], [dx, dz] = s.pts[j + 1];
        const den = (bx - ax) * (dz - cz) - (bz - az) * (dx - cx); if (Math.abs(den) < 1e-9) continue;
        const t = ((cx - ax) * (dz - cz) - (cz - az) * (dx - cx)) / den, u = ((cx - ax) * (bz - az) - (cz - az) * (bx - ax)) / den;
        if (t < 0 || t > 1 || u < 0 || u > 1) continue;
        const lvl = (rr, q) => rr.tunnel[q] || rr.tunnel[q + 1] || rr.bridge[q] || rr.bridge[q + 1];
        if (lvl(r, i) || lvl(s, j)) continue;
        if (Math.abs(r.y[i] - s.y[j]) > 3) continue;
        splits[ri].push([i, t]); splits[rj].push([j, u]);
      }
    }
  }
  // 2) capolinea vicino a un'altra strada: si aggancia (incrocio a T)
  R.forEach((r, ri) => {
    if (r.closed) return;
    for (const end of [0, r.pts.length - 1]) {
      const [x, z] = r.pts[end];
      let best = null;
      R.forEach((s, si) => {
        if (si === ri) return;
        for (let j = 0; j < s.pts.length - 1; j++) {
          const [d, t] = segDist(x, z, s.pts[j][0], s.pts[j][1], s.pts[j + 1][0], s.pts[j + 1][1]);
          if (d < s.hw + 25 && (!best || d < best.d)) best = { d, si, j, t };
        }
      });
      if (!best) continue;
      const s = R[best.si], a = s.pts[best.j], b = s.pts[best.j + 1], px = a[0] + (b[0] - a[0]) * best.t, pz = a[1] + (b[1] - a[1]) * best.t;
      r.pts[end] = [px, pz];
      splits[best.si].push([best.j, best.t]);
      splits[ri].push([end === 0 ? 0 : end - 1, end === 0 ? 0 : 1]);
    }
  });
  // 3) nodi (punti di incrocio fusi entro 2 m) e tratti tra nodi consecutivi
  const nodes = [];
  const nodeAt = (x, z, y) => { for (const n of nodes) if (Math.abs(n.x - x) < 2.5 && Math.abs(n.z - z) < 2.5 && Math.abs(n.y - y) < 12) return n; const n = { id: nodes.length, x, z, y, arms: [] }; nodes.push(n); return n; };
  const pieces = [];
  R.forEach((r, ri) => {
    const sp = splits[ri].map(([i, t]) => i + t);
    if (!r.closed) sp.push(0, r.pts.length - 1); else if (!sp.length) sp.push(0);
    sp.sort((a, b) => a - b);
    const P = []; for (const q of sp) if (!P.length || q - P[P.length - 1] > 0.3) P.push(q);
    const at = q => { const n = r.pts.length; const i = Math.min(n - 2, Math.floor(q)), t = q - i; const a = r.pts[i], b = r.pts[i + 1]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, r.y[i] + (r.y[i + 1] - r.y[i]) * t]; };
    const atC = q => { const n = r.pts.length - 1; return at(((q % n) + n) % n); };
    const segs = [];
    if (r.closed) { for (let k = 0; k < P.length; k++) segs.push([P[k], k + 1 < P.length ? P[k + 1] : P[0] + (r.pts.length - 1)]); }
    else for (let k = 0; k < P.length - 1; k++) segs.push([P[k], P[k + 1]]);
    for (const [q0, q1] of segs) {
      const f = r.closed ? atC : at;
      const pts = [], ys = [], tun = [], bri = [];
      const push = q => { const p = f(q); pts.push([p[0], p[1]]); ys.push(p[2]); const ii = Math.floor(((q % (r.pts.length - 1)) + (r.pts.length - 1)) % (r.pts.length - 1)); tun.push(r.tunnel[ii] && r.tunnel[Math.min(r.pts.length - 1, ii + 1)]); bri.push(r.bridge[ii] || r.bridge[Math.min(r.pts.length - 1, ii + 1)]); };
      push(q0); for (let q = Math.floor(q0) + 1; q < q1; q++) push(q); push(q1);
      if (pts.length < 2) continue;
      const a = nodeAt(pts[0][0], pts[0][1], ys[0]), b = nodeAt(pts[pts.length - 1][0], pts[pts.length - 1][1], ys[ys.length - 1]);
      pts[0] = [a.x, a.z]; pts[pts.length - 1] = [b.x, b.z];
      const pc = { id: pieces.length, road: r, pts, y: ys, tunnel: tun, bridge: bri, a: a.id, b: b.id, hw: r.hw };
      pc.len = [0]; for (let i = 1; i < pts.length; i++) pc.len.push(pc.len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      pc.L = pc.len[pc.len.length - 1];
      if (pc.L < 0.5) continue;
      pieces.push(pc);
      const dirAt = (i0, i1) => { const dx = pts[i1][0] - pts[i0][0], dz = pts[i1][1] - pts[i0][1], l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l]; };
      a.arms.push({ pc: pc.id, end: 0, dir: dirAt(0, Math.min(2, pts.length - 1)) });
      b.arms.push({ pc: pc.id, end: 1, dir: dirAt(pts.length - 1, Math.max(0, pts.length - 3)) });
    }
  });
  // 4) tipo di incrocio e raggio (dove finisce l'asfalto delle singole strade)
  for (const n of nodes) {
    const roads = new Set(n.arms.map(a => pieces[a.pc].road));
    n.pass = n.arms.length === 2 && roads.size === 1;       // solo un punto lungo la stessa strada
    n.dead = n.arms.length === 1;
    n.r = n.pass || n.dead ? 0 : Math.max(...n.arms.map(a => pieces[a.pc].hw)) + 1.5;
    n.signal = !n.pass && !n.dead && n.arms.length >= 3 && n.arms.every(a => pieces[a.pc].road.signal || pieces[a.pc].road.kind === 'avenue') && n.arms.some(a => pieces[a.pc].road.signal);
    n.y = n.arms.length ? (pieces[n.arms[0].pc].y[n.arms[0].end ? pieces[n.arms[0].pc].y.length - 1 : 0]) : 0;
    // gruppi per i semafori: bracci quasi paralleli insieme
    if (n.signal) { const a0 = Math.atan2(n.arms[0].dir[1], n.arms[0].dir[0]); for (const a of n.arms) { const d = Math.abs(Math.sin(Math.atan2(a.dir[1], a.dir[0]) - a0)); a.group = d < 0.5 ? 0 : 1; } }
  }
  for (const n of nodes) {
    if (!n.arms.length) continue;
    const ys = n.arms.map(a => { const pc = pieces[a.pc]; return pc.y[a.end ? pc.y.length - 1 : 0]; });
    n.y = ys.reduce((p, q) => p + q, 0) / ys.length;
    for (const a of n.arms) {
      const pc = pieces[a.pc], k = pc.y.length - 1, d = n.y - pc.y[a.end ? k : 0];
      if (Math.abs(d) < 1e-3) continue;
      for (let i = 0; i <= k; i++) { const s = a.end ? pc.L - pc.len[i] : pc.len[i]; if (s < 30) pc.y[i] += d * (1 - s / 30) * (1 - s / 30) * (3 - 2 * (1 - s / 30)) / (1); }
    }
  }
  for (const pc of pieces) { pc.s0 = nodes[pc.a].r; pc.s1 = Math.max(pc.s0 + 0.5, pc.L - nodes[pc.b].r); }
  return { nodes, pieces };
}

// ---------------------------------------------------------------- la città
export class CityWorld {
  constructor(seed = 2026) {
    this.r = rng(seed);
    const t0 = Date.now();
    this.roads = makeRoads(this.r);
    roadProfiles(this.roads);
    const N = buildNetwork(this.roads);
    this.nodes = N.nodes; this.pieces = N.pieces;
    this.indexRoads();
    this.buildings = []; this.trees = []; this.lamps = []; this.solids = []; this.props = []; this.lights = []; this.rails = [];
    this.parking = []; this.stalls = []; this.walks = []; this.lots = []; this.parks = []; this.hedges = []; this.bushes = [];
    this.populate();
    this.indexSolids();
    this.buildTime = Date.now() - t0;
  }

  // ---- indici
  indexRoads() {
    this.ri = new SegIndex(24);
    this.pieces.forEach((pc, k) => { for (let i = 0; i < pc.pts.length - 1; i++) this.ri.add(k, i, pc.pts[i][0], pc.pts[i][1], pc.pts[i + 1][0], pc.pts[i + 1][1], pc.hw + 18); });
    this.ni = new SegIndex(40);
    this.nodes.forEach(n => { if (n.r > 0) this.ni.add(n.id, 0, n.x, n.z, n.x, n.z, n.r * 1.6); });
  }
  indexSolids() {
    this.si = new SegIndex(16);
    this.solids.forEach((s, k) => { const R = s.r != null ? s.r : Math.hypot(s.hx, s.hz); this.si.add(k, 0, s.x, s.z, s.x, s.z, R); });
  }

  // strada più vicina al punto (tra quelle a una quota simile a yHint, se data): distanza, punto, direzione, quota
  nearRoad(x, z, out = {}, yHint) {
    out.pc = null; out.road = null; out.e = Infinity; out.d = Infinity;
    const L = this.ri.at(x, z); if (!L) return out;
    let bestScore = Infinity;
    for (let k = 0; k < L.length; k += 2) {
      const pc = this.pieces[L[k]], i = L[k + 1], [ax, az] = pc.pts[i], [bx, bz] = pc.pts[i + 1];
      const [d, t] = segDist(x, z, ax, az, bx, bz), e = d - pc.hw, y = pc.y[i] + (pc.y[i + 1] - pc.y[i]) * t;
      // sulla strada (e < 0) conta la quota: sopra il tunnel c'è un'altra strada
      let score = e;
      if (yHint != null && e < 1) score = Math.min(e, 0) + Math.abs(y - yHint) * 0.5 - 50;
      else if (e < 1) score = e - 50;
      if (score < bestScore) {
        bestScore = score; out.e = e; out.d = d; out.pc = pc; out.road = pc.road; out.i = i; out.t = t; out.y = y;
        const l = Math.hypot(bx - ax, bz - az) || 1; out.tx = (bx - ax) / l; out.tz = (bz - az) / l;
        out.px = ax + (bx - ax) * t; out.pz = az + (bz - az) * t; out.tun = pc.tunnel[i]; out.bri = pc.bridge[i];
      }
    }
    return out;
  }
  // incrocio sotto il punto (l'asfalto tra le strade che si incontrano)
  nodeAt(x, z, yHint) {
    const L = this.ni.at(x, z); if (!L) return null;
    for (let k = 0; k < L.length; k += 2) { const n = this.nodes[L[k]]; if (Math.hypot(x - n.x, z - n.z) < n.r * 1.25 && (yHint == null || Math.abs(n.y - yHint) < 3)) return n; }
    return null;
  }
  nearestRoadFar(x, z) {
    let best = null, be = Infinity;
    for (const pc of this.pieces) {
      if (pc.road.kind === 'dirt' && pc.road.surf === 'mud') continue;
      for (let i = 0; i < pc.pts.length - 1; i++) {
        if (pc.tunnel[i]) continue;
        const [ax, az] = pc.pts[i], [bx, bz] = pc.pts[i + 1], [d, t] = segDist(x, z, ax, az, bx, bz);
        if (d < be) { be = d; const l = Math.hypot(bx - ax, bz - az) || 1; best = { road: pc.road, pc, x: ax + (bx - ax) * t, z: az + (bz - az) * t, tx: (bx - ax) / l, tz: (bz - az) / l, y: pc.y[i] + (pc.y[i + 1] - pc.y[i]) * t, hw: pc.hw }; }
      }
    }
    return best;
  }

  // quota del terreno con le strade (le strade di montagna scavano/riempiono il pendio; non sopra le gallerie né sotto i ponti)
  ground(x, z, nr) {
    const T = terrain(x, z);
    const r = nr || this.nearRoad(x, z, this._ng || (this._ng = {}));
    if (r.pc && !r.tun && !r.bri && (r.road.profile === 'terrain' || r.road.profile === 'smooth' || Math.abs(r.y - T) > 0.5)) {
      const w = 1 - smooth(r.pc.hw + 4, r.pc.hw + 15, r.d);
      if (w > 0) return T + (r.y - T) * w;
    }
    return T;
  }

  // superficie per la fisica: quota (y), tipo e dislivello (h)
  surface(x, z, out, yHint) {
    const r = this.nearRoad(x, z, this._ns || (this._ns = {}), yHint);
    out.h = 0; out.type = S_ROAD; out.tun = false; out.puddle = 0;
    if (r.pc && r.e <= 0) {
      out.y = r.y; out.tun = r.tun;
      const s = r.road.surf;
      if (s === 'cobble') out.h = 0.012 * Math.sin(x * 4.1) * Math.sin(z * 3.7);
      else if (s === 'dirt') { out.type = S_DIRT; out.h = 0.03 * Math.sin(x * 0.9) * Math.sin(z * 1.1); }
      else if (s === 'mud') {
        out.type = S_MUD; out.h = -0.06 + 0.04 * Math.sin(x * 0.7) * Math.sin(z * 0.8);
        // solchi delle ruote (due per verso) e pozzanghere: si affonda un po' di più
        const sd = Math.abs(r.d ?? 0); out.h -= 0.02 * Math.max(0, 1 - Math.abs(sd - 0.8) / 0.4, r.pc.hw > 3.6 ? 1 - Math.abs(sd - 2.6) / 0.4 : 0);
        const P = this.puddleAt(x, z); if (P) { out.puddle = 1; out.h -= 0.05 * P; } else out.puddle = 0;
      }
      return out;
    }
    const n = this.nodeAt(x, z, yHint);
    if (n) { out.y = n.y; return out; }
    out.y = this.ground(x, z, r);
    // marciapiede lungo le strade di città
    if (r.pc && r.road.walk && r.e < (r.road.promenade ? 3.5 : 3.5) && !r.bri && !r.tun) { out.h = CURB; return out; }
    if (r.pc && r.road.promenade && r.e < PROM_W && z > r.pz) { out.h = CURB; return out; }
    const D = district(x, z);
    if (z > coastZ(x) + COAST_HW && !(x > 2320 && x < 3050)) { out.type = S_SAND; out.h = -0.02; return out; }
    if (D === 'old' || D === 'modern' || D === 'ind' || D === 'coast' || (D === 'mixed' && !this.inPark(x, z))) {
      if (!this.inPark(x, z)) { out.h = 0; return out; }
    }
    out.type = S_GRASS; out.h = 0.02 * Math.sin(x * 0.4) * Math.sin(z * 0.37);
    return out;
  }
  // pozzanghera sotto il punto: 0 (no) .. 1 (al centro)
  puddleAt(x, z) {
    const L = this.pgrid && this.pgrid.get(Math.floor(x / 20) + ',' + Math.floor(z / 20)); if (!L) return 0;
    for (const p of L) { const dx = x - p.x, dz = z - p.z, u = (dx * p.c + dz * p.s) / p.a, v = (-dx * p.s + dz * p.c) / p.b, q = u * u + v * v; if (q < 1) return 1 - q; }       // (il fondo scende piano dal bordo: niente scalino)
    return 0;
  }
  inPark(x, z) { for (const p of this.parks) if (Math.hypot(x - p.x, z - p.z) < p.r) return true; return false; }

  // ostacolo sotto il punto (palazzi, alberi, pali, muri): penetrazione e normale verso l'esterno
  solidAt(x, z, out, yHint) {
    out.pen = 0;
    if (x < BOUNDS.x0 || x > BOUNDS.x1 || z < BOUNDS.z0 || z > BOUNDS.z1 + 400) { out.pen = 1; out.nx = x < BOUNDS.x0 ? 1 : x > BOUNDS.x1 ? -1 : 0; out.nz = z < BOUNDS.z0 ? 1 : z > BOUNDS.z1 ? -1 : 0; return out; }
    const L = this.si.at(x, z);
    if (!L) return out;
    for (let k = 0; k < L.length; k += 2) {
      const s = this.solids[L[k]];
      if (yHint != null && s.y != null && Math.abs(yHint - s.y) > (s.hy || 4)) continue;
      if (s.r != null) {
        const dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz);
        if (d < s.r && s.r - d > out.pen) { out.pen = s.r - d; out.nx = d > 1e-6 ? dx / d : 1; out.nz = d > 1e-6 ? dz / d : 0; out.soft = !!s.soft; }
        continue;
      }
      const dx = x - s.x, dz = z - s.z, lx = dx * s.c + dz * s.s, lz = -dx * s.s + dz * s.c;
      if (Math.abs(lx) >= s.hx || Math.abs(lz) >= s.hz) continue;
      const px = s.hx - Math.abs(lx), pz = s.hz - Math.abs(lz);
      if (Math.min(px, pz) <= out.pen) continue;
      let nlx = 0, nlz = 0;
      if (px < pz) { out.pen = px; nlx = Math.sign(lx) || 1; } else { out.pen = pz; nlz = Math.sign(lz) || 1; }
      out.nx = nlx * s.c - nlz * s.s; out.nz = nlx * s.s + nlz * s.c; out.soft = !!s.soft;
    }
    return out;
  }

  // punto a distanza s lungo un tratto (n = normale a sinistra)
  along(pc, s) {
    const L = pc.len; let i = 0;
    while (i < L.length - 2 && L[i + 1] < s) i++;
    const l = Math.max(1e-6, L[i + 1] - L[i]), f = clamp((s - L[i]) / l, 0, 1), a = pc.pts[i], b = pc.pts[i + 1];
    const tx = (b[0] - a[0]) / l, tz = (b[1] - a[1]) / l;
    return { x: a[0] + (b[0] - a[0]) * f, z: a[1] + (b[1] - a[1]) * f, y: pc.y[i] + (pc.y[i + 1] - pc.y[i]) * f, tx, tz, nx: tz, nz: -tx, i, tun: pc.tunnel[i], bri: pc.bridge[i] };
  }
  // semafori: ciclo di 32 s, verde a un gruppo di bracci poi all'altro
  lightState(n, group, t) {
    const T = 32, ph = ((t + n.x * 0.031 + n.z * 0.047) % T + T) % T;
    if (group === 0) return ph < 13 ? 2 : ph < 16 ? 1 : 0;
    return ph < 16 ? 0 : ph < 29 ? 2 : ph < 32 ? 1 : 0;
  }
  seaZ(x) { return shoreZ(x); }
  district(x, z) { return district(x, z); }
  get riverPts() { return RIVER; }

  // ---- occupato? (palazzi già messi, per non sovrapporli)
  boxFree(cx, cz, hw, hd, c, s, margin = 1) {
    const g = this.bgrid, C = 40, R = Math.hypot(hw, hd) + margin;
    for (let gx = Math.floor((cx - R) / C); gx <= Math.floor((cx + R) / C); gx++) for (let gz = Math.floor((cz - R) / C); gz <= Math.floor((cz + R) / C); gz++) {
      const L = g.get(gx * 100003 + gz); if (!L) continue;
      for (const b of L) {
        // separazione sugli assi delle due scatole (SAT)
        const axes = [[c, s], [-s, c], [b.c, b.s], [-b.s, b.c]];
        let sep = false;
        for (const [ax, az] of axes) {
          const pa = Math.abs((hw + margin) * (c * ax + s * az)) + Math.abs((hd + margin) * (-s * ax + c * az));
          const pb = Math.abs(b.hw * (b.c * ax + b.s * az)) + Math.abs(b.hd * (-b.s * ax + b.c * az));
          if (Math.abs((cx - b.x) * ax + (cz - b.z) * az) > pa + pb) { sep = true; break; }
        }
        if (!sep) return false;
      }
    }
    return true;
  }
  boxAdd(cx, cz, hw, hd, c, s) {
    const g = this.bgrid, C = 40, R = Math.hypot(hw, hd), e = { x: cx, z: cz, hw, hd, c, s };
    for (let gx = Math.floor((cx - R) / C); gx <= Math.floor((cx + R) / C); gx++) for (let gz = Math.floor((cz - R) / C); gz <= Math.floor((cz + R) / C); gz++) { const k = gx * 100003 + gz; if (!g.has(k)) g.set(k, []); g.get(k).push(e); }
  }
  // la scatola non tocca nessuna strada (né marciapiede) né il fiume né il mare
  boxClear(cx, cz, hw, hd, c, s, m = 1) {
    const o = this._bc || (this._bc = {});
    for (const [u, v] of [[0, 0], [-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd], [0, -hd], [0, hd], [-hw, 0], [hw, 0]]) {
      const x = cx + u * c - v * s, z = cz + u * s + v * c;
      const r = this.nearRoad(x, z, o);
      if (r.pc && r.e < (r.road.walk ? 3.6 : 1.5) + m) return false;
      if (this.nodeAt(x, z)) return false;
      if (riverDist(x, z) < RIVER_HW + 6) return false;
      if (z > coastZ(x) + COAST_HW - 1 && !(x > 2320 && x < 3050)) return false;
      if (x < BOUNDS.x0 + 100 || x > BOUNDS.x1 - 100 || z < BOUNDS.z0 + 100) return false;
    }
    return true;
  }

  addBuilding(cx, cz, w, d, rot, h, o) {
    const c = Math.cos(rot), s = Math.sin(rot);
    if (!this.boxClear(cx, cz, w / 2, d / 2, c, s, o.m ?? 0.6) || !this.boxFree(cx, cz, w / 2, d / 2, c, s, o.gap ?? 0.8)) return null;
    this.boxAdd(cx, cz, w / 2, d / 2, c, s);
    const y0 = Math.min(terrain(cx, cz), 0) + (o.base ?? 0);
    const b = { x: cx, z: cz, w, d, rot, h, y0: Math.max(-0.5, y0), ...o };
    this.buildings.push(b);
    this.solids.push({ x: cx, z: cz, hx: w / 2 + 0.05, hz: d / 2 + 0.05, c, s });
    return b;
  }
  tree(x, z, kind = 'broad', s = 1) {
    const t = { x, z, kind, s };
    this.trees.push(t);
    this.solids.push({ x, z, r: 0.35 * s, tree: t });
  }

  // ---- riempimento: palazzi lungo le strade (secondo il quartiere), alberi, lampioni, semafori, ponti, gallerie
  populate() {
    const r = this.r, pick = a => a[Math.floor(r() * a.length)];
    this.bgrid = new Map();
    const PLASTER = [0xe8d2a8, 0xd9a36d, 0xc9785a, 0xe6c98f, 0xf0e6d0, 0xd8b48a, 0xb9644a, 0xe9dcc0, 0xcf9a5f, 0xdac9a6];
    const OLDC = [0xd9a36d, 0xc9785a, 0xb9644a, 0xe6c98f, 0xcf9a5f, 0xd89a6a, 0xe2b98a, 0xa85a3f];
    const HOTEL = [0xf3efe6, 0xe9d7b0, 0xf2e2c4, 0xdde6e6, 0xf0d0b0, 0xe8eef0];
    // parchi
    this.parks = [{ x: -330, z: -260, r: 110 }, { x: 900, z: 520, r: 70 }, { x: -1400, z: 180, r: 60 }];
    // piazza del Duomo
    // il Duomo subito a nord della piazza (tra due raggi), facciata verso la piazza, campanile dietro
    const DZ = OLD.z - 92;
    this.props.push({ type: 'duomo', x: OLD.x, z: DZ });
    this.solids.push({ x: OLD.x, z: DZ + 4, hx: 13, hz: 32, c: 1, s: 0 }, { x: OLD.x, z: DZ - 40, hx: 4.6, hz: 4.6, c: 1, s: 0 });
    this.boxAdd(OLD.x, DZ - 6, 16, 46, 1, 0);
    this.props.push({ type: 'fountain', x: OLD.x, z: OLD.z + 22 }); this.solids.push({ x: OLD.x, z: OLD.z + 22, r: 6.5 });
    this.boxAdd(OLD.x, OLD.z, 45, 45, 1, 0);

    // parcheggi (spiazzi d'asfalto con le strisce) in alcuni punti, tra i palazzi
    const lotTry = (x0, z0, rot, w, d) => {
      const c = Math.cos(rot), s = Math.sin(rot);
      if (!this.boxClear(x0, z0, w / 2, d / 2, c, s, 0.5) || !this.boxFree(x0, z0, w / 2, d / 2, c, s, 0.5)) return false;
      this.boxAdd(x0, z0, w / 2, d / 2, c, s);
      const lot = { x: x0, z: z0, w, d, rot, c, s };
      this.lots.push(lot);
      // file di stalli lungo w, muso verso la corsia in mezzo
      for (const [v, face] of [[-d / 2 + 2.5, 1], [d / 2 - 2.5, -1]]) for (let u = -w / 2 + 1.3; u < w / 2 - 1.2; u += 2.6) {
        const x = x0 + u * c - v * s, z = z0 + u * s + v * c;
        this.stalls.push({ x, z, face, c, s });
        if (r() < 0.45) continue;
        const yaw = Math.atan2(s, c) + (face > 0 ? Math.PI / 2 : -Math.PI / 2);
        this.parking.push({ x, z, yaw, k: Math.floor(r() * 1e6) });
      }
      return true;
    };
    for (const pc of this.pieces) {
      const k = pc.road.kind; if (!['ring', 'street', 'avenue', 'coast', 'res', 'ind'].includes(k) || pc.L < 60) continue;
      if (r() > 0.16) continue;
      const p = this.along(pc, pc.L / 2), side = r() < 0.5 ? 1 : -1;
      if (k === 'coast' && side < 0) continue;
      const off = pc.hw + 3.6 + 1 + 9.5;
      lotTry(p.x + p.nx * off * side, p.z + p.nz * off * side, Math.atan2(p.tz, p.tx), 30 + r() * 20, 17);
    }

    // facciate lungo le strade: per ogni tratto e lato, palazzi uno dopo l'altro
    const frontage = (pc, side, cfg) => {
      const L = pc.L; let s = pc.s0 + 4;
      while (s < pc.s1 - 6) {
        const w = cfg.w[0] + r() * (cfg.w[1] - cfg.w[0]), d = cfg.d[0] + r() * (cfg.d[1] - cfg.d[0]);
        if (s + w > pc.s1 - 2) break;
        const p = this.along(pc, s + w / 2), off = pc.hw + (pc.road.walk ? 3.6 : 1.5) + cfg.set + d / 2;
        const cx = p.x + p.nx * off * side, cz = p.z + p.nz * off * side;
        const rot = side > 0 ? Math.atan2(-p.tz, -p.tx) : Math.atan2(p.tz, p.tx);       // la facciata guarda la strada
        if (!p.tun && !p.bri && district(cx, cz) === cfg.district) {
          const b = this.addBuilding(cx, cz, w, d, rot, cfg.h(), { ...cfg.o(), front: side });
          if (b && cfg.after) cfg.after(b, p, side, off, pc);
        }
        s += w + cfg.gap();
        void L;
      }
    };
    const CFG = {
      old: { district: 'old', w: [7, 13], d: [11, 15], set: 0, gap: () => (r() < 0.85 ? 0 : 2), h: () => 4.4 + (2 + Math.floor(r() * 3)) * 3.2, o: () => ({ style: 'plaster', shop: r() < 0.7, color: pick(OLDC), roof: r() < 0.5 ? 'tiles' : 'flat' }) },
      modern: { district: 'modern', w: [24, 46], d: [20, 34], set: 4, gap: () => 6 + r() * 10, h: () => (r() < 0.45 ? 50 + r() * 140 : 18 + r() * 24), o: () => ({ style: 'glass', color: pick([0x9fc3d6, 0x8fb0c4, 0xb4cad3, 0x7f9eb0, 0xa9b9a6, 0xc4c9cf]), roof: 'flat', tower: true }) },
      coast: { district: 'coast', w: [26, 48], d: [15, 20], set: 6, gap: () => 8 + r() * 10, h: () => 15 + Math.floor(r() * 9) * 3.2, o: () => ({ style: 'plaster', shop: true, color: pick(HOTEL), roof: 'flat', hotel: true }) },
      mixed: { district: 'mixed', w: [12, 26], d: [12, 16], set: 1, gap: () => (r() < 0.6 ? 0 : 3 + r() * 6), h: () => 4.4 + (3 + Math.floor(r() * 4)) * 3.2, o: () => ({ style: 'plaster', shop: r() < 0.6, color: pick(PLASTER), roof: 'flat' }) },
      res: { district: 'res', w: [9, 14], d: [9, 12], set: 5, gap: () => 5 + r() * 7, h: () => 3.2 * (1 + Math.floor(r() * 2)) + 0.5, o: () => ({ style: 'house', color: pick(PLASTER), roof: 'gable' }),
        after: (b, p, side, off, pc) => {
          if (r() < 0.8) { const bx = b.x + p.nx * side * (b.d / 2 + 4), bz = b.z + p.nz * side * (b.d / 2 + 4); this.tree(bx + (r() - 0.5) * 6, bz + (r() - 0.5) * 6, r() < 0.3 ? 'cypress' : 'broad', 0.7 + r() * 0.3); }
          // siepe sul confine del giardino davanti (tra il marciapiede e la casa), con il varco del cancello
          if (r() < 0.75) {
            const hx = b.x - p.nx * side * (b.d / 2 + 2.2), hz = b.z - p.nz * side * (b.d / 2 + 2.2);
            if (off - b.d / 2 - 2.2 < pc.hw + 3.6 + 0.5) { /* (giardino troppo stretto) */ } else {
            const len = b.w + 1.5, gate = 1.6, rot = Math.atan2(p.tz, p.tx), c = Math.cos(rot), s = Math.sin(rot), hh = 0.9 + r() * 0.5;
            const half = (len - gate) / 4;
            for (const sg of [-1, 1]) {
              const u = sg * (gate / 2 + half), x = hx + c * u, z = hz + s * u;
              this.hedges.push({ x, z, hx: half, hz: 0.4, rot, h: hh });
              this.solids.push({ x, z, hx: half, hz: 0.4, c, s });
            }
          } }
          // cespugli intorno alla casa
          for (let k = 0, n = 1 + Math.floor(r() * 3); k < n; k++) {
            const a = r() * Math.PI * 2, d = Math.max(b.w, b.d) / 2 + 1.2 + r() * 1.5;
            this.bushes.push({ x: b.x + Math.cos(a) * d, z: b.z + Math.sin(a) * d, s: 0.6 + r() * 0.6, k: r() < 0.25 ? 1 : 0 });
          }
        } },
      ind: { district: 'ind', w: [40, 90], d: [30, 60], set: 8, gap: () => 12 + r() * 20, h: () => 9 + r() * 7, o: () => ({ style: 'metal', color: pick([0xb9c0c6, 0x9aa6ad, 0xc8b89a, 0x8a9aa0, 0xa4826a, 0xd0d4d6]), roof: 'flat' }) },
    };
    for (const pc of this.pieces) {
      const k = pc.road.kind;
      if (k === 'hwy' || k === 'mountain' || k === 'dirt' || k === 'round') continue;
      for (const side of [1, -1]) {
        const mid = this.along(pc, pc.L / 2), off = pc.hw + 12, D = district(mid.x + mid.nx * off * side, mid.z + mid.nz * off * side);
        const cfg = CFG[D]; if (!cfg) continue;
        if (k === 'coast' && side < 0) continue;                                   // a sud del lungomare c'è la spiaggia
        frontage(pc, side, cfg);
        // dietro la prima fila, nei quartieri densi, una seconda fila
        if (D === 'old' || D === 'mixed') frontage(pc, side, { ...cfg, set: cfg.set + 17 });
      }
    }
    // dentro gli isolati del centro storico (e del quartiere misto) niente spiazzi vuoti: cortili pieni di case
    for (const [D, cfg, N, R0] of [['old', CFG.old, 2600, 400], ['mixed', CFG.mixed, 1800, 0]]) {
      for (let k = 0; k < N; k++) {
        let x, z;
        if (R0) { const a = r() * Math.PI * 2, rr = 60 + Math.sqrt(r()) * (R0 - 60); x = OLD.x + Math.cos(a) * rr; z = OLD.z + Math.sin(a) * rr; }
        else { x = BOUNDS.x0 + r() * (BOUNDS.x1 - BOUNDS.x0); z = BOUNDS.z0 + r() * (BOUNDS.z1 - BOUNDS.z0); }
        if (district(x, z) !== D || this.inPark(x, z)) continue;
        const nr = this.nearRoad(x, z, this._inf || (this._inf = {}));
        if (!nr.pc || nr.e > 70) continue;
        const rot = Math.atan2(nr.tz, nr.tx) + (r() < 0.5 ? 0 : Math.PI / 2);
        const w = cfg.w[0] + r() * (cfg.w[1] - cfg.w[0]), d = cfg.d[0] + r() * (cfg.d[1] - cfg.d[0]);
        this.addBuilding(x, z, w, d, rot, cfg.h(), { ...cfg.o(), shop: false, m: 1.2, gap: 1.5 });
      }
    }
    // capannoni sparsi nella zona industriale e serbatoi, ciminiere
    for (let k = 0; k < 14; k++) {
      const x = 2400 + r() * 650, z = -560 + r() * 1050;
      if (r() < 0.5) { if (this.boxClear(x, z, 7, 7, 1, 0, 2) && this.boxFree(x, z, 7, 7, 1, 0, 2)) { this.boxAdd(x, z, 7, 7, 1, 0); this.props.push({ type: 'tank', x, z, r: 7, h: 12 + r() * 6 }); this.solids.push({ x, z, r: 7.2 }); } }
      else if (this.boxClear(x, z, 3, 3, 1, 0, 2) && this.boxFree(x, z, 3, 3, 1, 0, 2)) { this.boxAdd(x, z, 3, 3, 1, 0); this.props.push({ type: 'chimney', x, z, h: 40 + r() * 25 }); this.solids.push({ x, z, r: 2.6 }); }
    }

    // alberi: viali e lungomare; parchi; giardini; bosco in montagna
    for (const pc of this.pieces) {
      const rd = pc.road;
      if (!rd.trees) continue;
      for (let s = pc.s0 + 8; s < pc.s1 - 8; s += 15) {
        const p = this.along(pc, s); if (p.tun || p.bri) continue;
        for (const side of [1, -1]) {
          if (rd.kind === 'coast' && side > 0) continue;
          const off = pc.hw + (rd.kind === 'coast' ? 4.5 : 2.3), x = p.x + p.nx * off * side, z = p.z + p.nz * off * side;
          if (this.nodeAt(x, z) || !this.boxFree(x, z, 0.5, 0.5, 1, 0, 0.5)) continue;
          this.tree(x, z, rd.kind === 'coast' ? 'pine' : 'broad', rd.kind === 'coast' ? 0.9 : 0.8);
        }
      }
    }
    for (const pk of this.parks) for (let k = 0; k < pk.r * 0.9; k++) {
      const a = r() * 6.28, d = Math.sqrt(r()) * pk.r, x = pk.x + Math.cos(a) * d, z = pk.z + Math.sin(a) * d;
      const nr = this.nearRoad(x, z, {}); if (nr.pc && nr.e < 5) continue;
      if (!this.boxFree(x, z, 0.5, 0.5, 1, 0, 1)) continue;
      this.tree(x, z, r() < 0.25 ? 'pine' : 'broad', 0.8 + r() * 0.4);
    }
    {
      const o = {};
      for (let k = 0, tries = 0; k < 3200 && tries < 24000; tries++) {
        const x = BOUNDS.x0 + 150 + r() * (BOUNDS.x1 - BOUNDS.x0 - 300), z = -560 - r() * 2000;
        const nr = this.nearRoad(x, z, o); if (nr.pc && nr.e < 6) continue;
        if (riverDist(x, z) < RIVER_HW + 3) continue;
        const h = terrain(x, z); if (h > 230) continue;
        this.tree(x, z, r() < 0.75 ? 'pine' : 'broad', 0.8 + r() * 0.5); k++;
      }
    }

    // pozzanghere sulle strade di fango (ovali allungati nel verso della strada, a volte da bordo a bordo)
    this.puddles = []; this.pgrid = new Map();
    for (const pc of this.pieces) {
      if (pc.road.surf !== 'mud') continue;
      for (let s = pc.s0 + 6 + r() * 10; s < pc.s1 - 6; s += 9 + r() * 22) {
        const p = this.along(pc, s); if (p.bri || p.tun) continue;
        const big = r() < 0.3, a = big ? 3.5 + r() * 3.5 : 1.2 + r() * 2, b = big ? pc.hw * (0.7 + r() * 0.35) : 0.6 + r() * 0.9;
        const d = big ? (r() - 0.5) * 0.8 : (r() < 0.5 ? -1 : 1) * (0.8 + r() * 0.6);
        const P = { x: p.x + p.nx * d, z: p.z + p.nz * d, y: p.y, a, b, c: p.tx, s: p.tz, rot: Math.atan2(p.tz, p.tx) };
        this.puddles.push(P);
        const R = Math.max(a, b);
        for (let i = Math.floor((P.x - R) / 20); i <= Math.floor((P.x + R) / 20); i++) for (let j = Math.floor((P.z - R) / 20); j <= Math.floor((P.z + R) / 20); j++) { const k = i + ',' + j; if (!this.pgrid.has(k)) this.pgrid.set(k, []); this.pgrid.get(k).push(P); }
      }
    }

    // cespugli: nei parchi, sui prati di campagna e ai margini del bosco
    {
      const o = {};
      for (const pk of this.parks) for (let k = 0; k < pk.r * 1.2; k++) { const a = r() * 6.28, d = Math.sqrt(r()) * pk.r; this.bushes.push({ x: pk.x + Math.cos(a) * d, z: pk.z + Math.sin(a) * d, s: 0.7 + r() * 0.8, k: r() < 0.3 ? 1 : 0 }); }
      for (let k = 0, tries = 0; k < 5000 && tries < 30000; tries++) {
        const x = BOUNDS.x0 + 150 + r() * (BOUNDS.x1 - BOUNDS.x0 - 300), z = BOUNDS.z0 + 150 + r() * (BOUNDS.z1 - BOUNDS.z0 - 150);
        const D = district(x, z); if (D !== 'mountain' && D !== 'res') continue;
        const nr = this.nearRoad(x, z, o); if (!nr.pc || nr.e > 140) continue;
        this.bushes.push({ x, z, s: 0.6 + r() * 0.9, k: r() < 0.2 ? 1 : 0 }); k++;
      }
      // niente cespugli su strade, marciapiedi, incroci, case, acqua
      this.bushes = this.bushes.filter(b => {
        const nr = this.nearRoad(b.x, b.z, o); if (nr.pc && nr.e < (nr.road.walk ? 3.6 : 0) + 0.8 * b.s + 0.5) return false;
        if (this.nodeAt(b.x, b.z) || riverDist(b.x, b.z) < RIVER_HW + 2 || b.z > coastZ(b.x) - 2) return false;
        return this.boxFree(b.x, b.z, 0.8 * b.s, 0.8 * b.s, 1, 0, 0.3);
      });
    }

    // lampioni lungo le strade illuminate (non nelle gallerie: lì ci sono le luci al soffitto)
    for (const pc of this.pieces) {
      const rd = pc.road; if (!rd.lit) continue;
      const step = rd.kind === 'hwy' ? 50 : rd.kind === 'old' ? 22 : 32;
      for (let s = pc.s0 + 6; s < pc.s1 - 4; s += step) {
        const p = this.along(pc, s); if (p.tun) continue;
        const sides = rd.kind === 'hwy' || rd.kind === 'mountain' ? [r() < 0.5 ? 1 : -1] : rd.kind === 'old' ? [Math.floor(s / step) % 2 ? 1 : -1] : [1, -1];
        for (const sd of sides) {
          if (rd.kind === 'coast' && sd > 0 && Math.floor(s / step) % 2) continue;
          const off = pc.hw + (p.bri ? 0.6 : 0.7), x = p.x + p.nx * off * sd, z = p.z + p.nz * off * sd;
          if (this.nodeAt(x, z)) continue;
          const y = p.bri ? p.y : this.ground(x, z) + (rd.walk ? CURB : 0);
          this.lamps.push({ x, z, y, ax: -p.nx * sd, az: -p.nz * sd });
          this.solids.push({ x, z, r: 0.16, y, hy: 5 });
        }
      }
    }
    // semafori: un palo per braccio, sull'angolo a destra di chi arriva
    for (const n of this.nodes) {
      if (!n.signal) continue;
      for (const a of n.arms) {
        const pc = this.pieces[a.pc], hw = pc.hw;
        // chi arriva va in direzione -dir: la sua destra è (dir.z, -dir.x)... vista da chi arriva
        const fx = -a.dir[0], fz = -a.dir[1], rx = -fz, rz = fx;
        const d0 = n.r + 1.2, x = n.x + a.dir[0] * d0 + rx * (hw + 1.2), z = n.z + a.dir[1] * d0 + rz * (hw + 1.2);
        this.lights.push({ x, z, face: Math.atan2(a.dir[0], a.dir[1]), n, group: a.group });
        this.solids.push({ x, z, r: 0.15 });
      }
    }
    // ponti e gallerie: sponde, guard-rail, muri delle gallerie
    for (const pc of this.pieces) {
      for (let s = 0; s < pc.L; s += 4) {
        const p = this.along(pc, s);
        if (p.bri || (pc.road.rails && !p.tun)) {
          const T = terrain(p.x, p.z);
          for (const sd of [1, -1]) {
            if (!p.bri) { const t2 = terrain(p.x + p.nx * sd * (pc.hw + 9), p.z + p.nz * sd * (pc.hw + 9)); if (p.y - t2 < 1.5) continue; }
            const off = pc.hw + 0.9, x = p.x + p.nx * off * sd, z = p.z + p.nz * off * sd;
            this.rails.push({ x, z, y: p.y, a: Math.atan2(p.tz, p.tx), bridge: p.bri });
            this.solids.push({ x, z, hx: 2.15, hz: 0.25, c: p.tx, s: p.tz, y: p.y, hy: 3 });
          }
          void T;
        }
        if (p.tun) for (const sd of [1, -1]) {
          const off = pc.hw + 1.4, x = p.x + p.nx * off * sd, z = p.z + p.nz * off * sd;
          this.solids.push({ x, z, hx: 2.3, hz: 0.6, c: p.tx, s: p.tz, y: p.y, hy: 5 });
        }
      }
    }
    // fiume e mare: sponde invisibili (morbide) dove non ci sono ponti
    for (let i = 0; i < RIVER.length - 1; i += 2) {
      const a = RIVER[i], b = RIVER[Math.min(RIVER.length - 1, i + 2)], tx = b[0] - a[0], tz = b[1] - a[1], l = Math.hypot(tx, tz) || 1;
      for (const sd of [1, -1]) {
        const x = (a[0] + b[0]) / 2 + (tz / l) * (RIVER_HW + 1) * sd, z = (a[1] + b[1]) / 2 - (tx / l) * (RIVER_HW + 1) * sd;
        const nr = this.nearRoad(x, z, {}); if (nr.pc && nr.e < 3) continue;
        this.solids.push({ x, z, hx: l / 2 + 1, hz: 1.2, c: tx / l, s: tz / l, soft: true, y: terrain(x, z), hy: 6 });
      }
    }
    for (let x = BOUNDS.x0; x < BOUNDS.x1; x += 8) {
      if (x > 2320 && x < 3050) { const z = coastZ(x) + COAST_HW + PROM_W + 70; this.solids.push({ x: x + 4, z: z + 1, hx: 4.4, hz: 1, c: 1, s: 0 }); continue; }
      this.solids.push({ x: x + 4, z: shoreZ(x + 4) + 2, hx: 4.6, hz: 2, c: 1, s: 0, soft: true });
    }
    for (const [x, z, hx, hz] of [[BOUNDS.x0 + 60, -700, 10, 2100], [BOUNDS.x1 - 60, -700, 10, 2100], [300, BOUNDS.z0 + 60, 3100, 10]]) this.solids.push({ x, z, hx, hz, c: 1, s: 0, soft: true });

    // attrazioni: ruota panoramica sulla spiaggia, gru e nave al porto, rifugio e cava in montagna, scritta sulla collina
    this.props.push({ type: 'wheel', x: 260, z: coastZ(260) + COAST_HW + PROM_W + 16 });
    this.solids.push({ x: 260, z: coastZ(260) + COAST_HW + PROM_W + 16, hx: 5, hz: 7, c: 1, s: 0 });
    for (const x of [2450, 2620, 2790, 2960]) {
      const z = coastZ(x) + COAST_HW + PROM_W + 56;
      this.props.push({ type: 'crane', x, z });
      for (const [dx, dz] of [[-9, -7], [9, -7], [-9, 7], [9, 7]]) this.solids.push({ x: x + dx, z: z + dz, hx: 0.8, hz: 0.8, c: 1, s: 0 });
    }
    this.props.push({ type: 'ship', x: 2700, z: coastZ(2700) + COAST_HW + PROM_W + 88 });
    this.props.push({ type: 'sign', x: -380, z: -820 });
    {
      const top = this.roads.find(q => q.kind === 'mountain'), e = top.pts[top.pts.length - 1];
      this.summit = { x: e[0], z: e[1], y: top.y[top.y.length - 1], r: 28 };
      this.props.push({ type: 'antenna', x: e[0] + 30, z: e[1] - 24 });
      this.solids.push({ x: e[0] + 30, z: e[1] - 24, r: 2.2 });
    }
    this.props.push({ type: 'hut', x: 860, z: -1600 }); this.solids.push({ x: 860, z: -1600, hx: 7, hz: 5, c: 1, s: 0 });
    this.props.push({ type: 'quarry', x: -1060, z: -1380 });
    // pulizia: niente alberi, pali o guard-rail sulla carreggiata di un'altra strada o dentro un incrocio
    {
      const o = {}, bad = new Set();
      const onRoad = (x, z, y) => { const nr = this.nearRoad(x, z, o, y); return (nr.pc && nr.e < -0.2 && (y == null || Math.abs(nr.y - y) < 3)) || !!this.nodeAt(x, z, y); };
      this.trees = this.trees.filter(t => { if (onRoad(t.x, t.z)) { bad.add(t); return false; } return true; });
      this.lamps = this.lamps.filter(l => !onRoad(l.x, l.z, l.y));
      this.rails = this.rails.filter(q => !onRoad(q.x, q.z, q.y) || q.bridge);
      this.solids = this.solids.filter(q => {
        if (q.tree) return !bad.has(q.tree);
        if (q.r != null && q.r < 0.2) return !onRoad(q.x, q.z, q.y);
        if (q.hy === 3) return !onRoad(q.x, q.z, q.y);
        return true;
      });
    }
    // percorsi dei pedoni: lungo i marciapiedi
    for (const pc of this.pieces) {
      if (!pc.road.walk || pc.L < 20) continue;
      for (const side of [1, -1]) {
        if (pc.road.kind === 'coast' && side > 0 && false) continue;
        const off = pc.hw + (pc.road.promenade && side < 0 ? 4 : 1.8), pts = [];
        for (let s = pc.s0 + 1; s <= pc.s1 - 1; s += 4) { const p = this.along(pc, s); if (p.tun || p.bri) { pts.length = 0; break; } pts.push([p.x + p.nx * off * side, p.z + p.nz * off * side]); }
        if (pts.length < 3) continue;
        const w = { pts, loop: false }; w.len = [0]; for (let i = 1; i < pts.length; i++) w.len.push(w.len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); w.L = w.len[w.len.length - 1];
        this.walks.push(w);
      }
    }
  }

  // giro di riferimento per il gioco (partenza, sistemi del giro): la circonvallazione del centro storico
  loop() {
    const ring = this.roads.find(q => q.kind === 'ring');
    return ring.pts.slice(0, -1).filter((_, i) => i % 5 === 0).map(p => [p[0], 0, p[1]]);
  }
  // il punto di partenza: sulla circonvallazione, nella corsia di destra
  start() { const pc = this.pieces.find(q => q.road.kind === 'ring' && q.L > 80); const p = this.along(pc, pc.L / 2); return { x: p.x - p.nx * 2, z: p.z - p.nz * 2, yaw: Math.atan2(p.tz, p.tx) }; }
}
