// Nova City: la città inventata della guida libera. Qui ci sono solo i dati e le domande della fisica
// (niente grafica): strade, isolati, palazzi, alberi, lampioni, il terreno della collina e il mare.
//
// Coordinate: x verso est, z verso sud (il mare è a sud), metri.
// - centro: griglia di isolati con palazzi di 5-8 piani, il Duomo, piazze e parchi
// - quartiere degli affari: grattacieli di vetro
// - ovest: villette con il giardino
// - est: zona industriale con capannoni e un piazzale libero per le derapate, porto con gru e container
// - sud: lungomare con passeggiata, spiaggia e ruota panoramica
// - nord: la collina, con la strada del monte a tornanti fino al belvedere

export const SEA_LEVEL = -0.35;
export const S_ROAD = 0, S_GRASS = 3, S_SAND = 4;      // superfici (come SURF di track.js: 0 asfalto, 3 prato, 4 ghiaia)

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------------------------------------------------------------- pianta
export const XS = [-960, -840, -720, -600, -480, -360, -240, -120, 0, 120, 240, 360, 480, 720, 960];
export const ZS = [-360, -270, -180, -90, 0, 90, 180, 270];
const AVE_X = new Set([-480, 0, 480]), AVE_Z = new Set([-360, 0]);
export const hwX = x => (AVE_X.has(x) ? 8 : x < -480 ? 4.5 : x > 480 ? 6.5 : 5);
export const hwZ = z => (AVE_Z.has(z) ? 8 : 5);
// le vie orizzontali -270, -90 e 90 finiscono dove inizia la zona industriale
const zSpan = z => (z === -270 || z === -90 || z === 90 ? [-960, 480] : [-960, 960]);
export const LUNGO_HW = 7, PROM_W = 7, PORT_X = 560;
export const lungoZ = x => 386 + 15 * Math.sin((x + 150) / 250) + 5 * Math.sin(x / 97);
export const CITY_X = 967;                 // fine della città (oltre: colline)
export const NORTH_Z = -368.5;             // bordo nord del viale della collina
const shoreOff = 38;                      // la spiaggia scende sotto l'acqua a ~38 m dalla passeggiata
const QUAY_D = 58;                        // porto: banchina larga 58 m oltre la passeggiata

// terreno naturale (senza strade): piatto in città, collina a nord, colline ai lati, spiaggia e mare a sud
export function terrain(x, z) {
  let h = 0;
  if (z < -372) {
    const n = smooth(-372, -900, z);
    // (le ondulazioni stanno a metà pendio: in cima il colle è un pianoro alla quota del belvedere)
    h += 92 * (n * n + n * (1 - n) * (0.5 * Math.sin(x / 160 + 0.7) + 0.3 * Math.sin(x / 61 + 2)));
    h += smooth(-900, -1400, z) * 40;
  }
  const ax = Math.abs(x);
  if (ax > 985) h += smooth(985, 1300, ax) * 75 * (1 + 0.2 * Math.sin(z / 130));
  const zp = lungoZ(x) + LUNGO_HW + PROM_W;          // fine della passeggiata
  if (z > zp && ax < 1000) {
    if (x > PORT_X) { if (z > zp + QUAY_D) h = Math.min(h, -7); }
    else h -= Math.min(6, (z - zp) * 0.0095 + Math.max(0, z - zp - 45) * 0.08);
  } else if (z > zp) h -= Math.min(6, (z - zp) * 0.03);
  return h;
}

// ---------------------------------------------------------------- strade
function catmull(P, step) {
  const out = [];
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)];
    const len = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), k = Math.max(1, Math.ceil(len / step));
    for (let j = 0; j < k; j++) {
      const t = j / k, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(P[P.length - 1].slice());
  return out;
}

export const MOUNTAIN = [[0, -360], [0, -400], [12, -430], [80, -452], [170, -472], [204, -496], [196, -522], [160, -535],
  [0, -552], [-160, -568], [-198, -588], [-200, -614], [-165, -628], [0, -644], [160, -660], [198, -680], [196, -708], [160, -722],
  [0, -738], [-150, -756], [-190, -778], [-182, -806], [-140, -818], [-60, -830], [20, -846], [44, -866]];
export const SUMMIT = { x: 40, z: -892, r: 30 };

function makeRoads() {
  const roads = [];
  for (const x of XS) {
    const z1 = lungoZ(x);
    roads.push({ kind: AVE_X.has(x) ? 'avenue' : x > 480 ? 'ind' : 'street', hw: hwX(x), pts: [[x, -360], [x, z1]], axis: 'z' });
  }
  for (const z of ZS) { const [a, b] = zSpan(z); roads.push({ kind: AVE_Z.has(z) ? 'avenue' : 'street', hw: hwZ(z), pts: [[a, z], [b, z]], axis: 'x' }); }
  const L = []; for (let x = -960; x <= 960; x += 10) L.push([x, lungoZ(x)]);
  roads.push({ kind: 'lungo', hw: LUNGO_HW, pts: L });
  // strada del monte: tornanti fino al belvedere (quota liscia lungo la strada)
  const M = catmull(MOUNTAIN, 3);
  roads.push({ kind: 'mountain', hw: 4.2, pts: M });
  for (const r of roads) {
    r.len = [0];
    for (let i = 1; i < r.pts.length; i++) r.len.push(r.len[i - 1] + Math.hypot(r.pts[i][0] - r.pts[i - 1][0], r.pts[i][1] - r.pts[i - 1][1]));
    r.y = r.pts.map(p => (r.kind === 'mountain' ? terrain(p[0], p[1]) : 0));
  }
  // la quota della strada del monte: lisciata sui 70 m, senza salite più ripide del 10%
  const m = roads[roads.length - 1], Y = m.y;
  for (let pass = 0; pass < 6; pass++) {
    const W = 12, sm = Y.map((_, i) => { let a = 0, w = 0; for (let j = -W; j <= W; j++) { const k = clamp(i + j, 0, Y.length - 1); a += Y[k]; w++; } return a / w; });
    for (let i = 1; i < Y.length - 1; i++) Y[i] = sm[i];
  }
  // all'imbocco (sul viale) la strada parte in piano
  for (let i = 0; i < Y.length; i++) Y[i] *= smooth(25, 70, m.len[i]);
  for (let i = 1; i < Y.length; i++) { const ds = m.len[i] - m.len[i - 1]; Y[i] = clamp(Y[i], Y[i - 1] - ds * 0.1, Y[i - 1] + ds * 0.1); }
  m.summitY = Y[Y.length - 1];
  return roads;
}

// incroci: rettangoli dove le strade si sovrappongono (niente strisce, ci vanno le zebre)
function makeJunctions(roads) {
  const J = [];
  for (const x of XS) for (const z of ZS) {
    const [a, b] = zSpan(z);
    if (x < a || x > b) continue;
    J.push({ x, z, ax: hwX(x), az: hwZ(z), ave: AVE_X.has(x) || AVE_Z.has(z), kind: 'grid' });
  }
  for (const x of XS) J.push({ x, z: lungoZ(x), ax: hwX(x), az: LUNGO_HW + 1, ave: true, kind: 'lungo' });
  void roads;
  return J;
}

// ---------------------------------------------------------------- isolati
function rectPoly(x0, z0, x1, z1) { return [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]; }
function makeBlocks() {
  const B = [];
  const add = (poly, zone) => {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const [x, z] of poly) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    B.push({ poly, x0, x1, z0, z1, zone, rect: poly.length === 4, walk: 3.5 });
  };
  const west = XS.filter(x => x <= 480);
  for (let i = 0; i < west.length - 1; i++) for (let j = 0; j < ZS.length - 1; j++) {
    const xa = west[i], xb = west[i + 1], za = ZS[j], zb = ZS[j + 1];
    add(rectPoly(xa + hwX(xa), za + hwZ(za), xb - hwX(xb), zb - hwZ(zb)), xb <= -480 ? 'west' : 'center');
  }
  const EZ = [-360, -180, 0, 180, 270], EX = [480, 720, 960];
  for (let i = 0; i < EX.length - 1; i++) for (let j = 0; j < EZ.length - 1; j++) {
    const xa = EX[i], xb = EX[i + 1], za = EZ[j], zb = EZ[j + 1];
    add(rectPoly(xa + hwX(xa), za + hwZ(za), xb - hwX(xb), zb - hwZ(zb)), 'east');
  }
  // fascia sul mare: tra la via 270 e il lungomare (lato sud curvo)
  for (let i = 0; i < XS.length - 1; i++) {
    const xa = XS[i] + hwX(XS[i]), xb = XS[i + 1] - hwX(XS[i + 1]), top = 270 + hwZ(270);
    const poly = [[xa, top], [xb, top]];
    const n = Math.max(2, Math.ceil((xb - xa) / 10));
    for (let k = n; k >= 0; k--) { const x = xb + (xa - xb) * (n - k) / n; poly.push([x, lungoZ(x) - LUNGO_HW]); }
    add(poly, XS[i] >= 480 ? 'port' : 'sea');
  }
  // passeggiata del lungomare (marciapiede largo, rialzato)
  for (let i = 0; i < XS.length - 1; i++) {
    const xa = XS[i] - (i === 0 ? 20 : 0), xb = XS[i + 1] + (i === XS.length - 2 ? 20 : 0);
    const poly = [], n = Math.max(2, Math.ceil((xb - xa) / 10));
    for (let k = 0; k <= n; k++) { const x = xa + (xb - xa) * k / n; poly.push([x, lungoZ(x) + LUNGO_HW]); }
    for (let k = n; k >= 0; k--) { const x = xa + (xb - xa) * k / n; poly.push([x, lungoZ(x) + LUNGO_HW + PROM_W]); }
    add(poly, 'prom');
  }
  return B;
}

function pip(poly, x, z) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c;
  }
  return c;
}

// ---------------------------------------------------------------- la città
export class CityWorld {
  constructor(seed = 2026) {
    this.r = rng(seed);
    this.roads = makeRoads();
    this.junctions = makeJunctions(this.roads);
    this.blocks = makeBlocks();
    this.buildings = []; this.trees = []; this.lamps = []; this.solids = []; this.props = [];
    this.lights = [];          // semafori
    this.indexRoads();
    this.indexBlocks();
    this.assign();
    this.populate();
    this.indexSolids();
  }

  // ---- indici spaziali (griglie fisse: domande veloci della fisica)
  indexRoads() {
    const C = 24, X0 = -1400, Z0 = -1500, NX = Math.ceil(2800 / C), NZ = Math.ceil(2400 / C);
    this.rg = { C, X0, Z0, NX, NZ, cells: Array.from({ length: NX * NZ }, () => []) };
    this.roads.forEach((r, ri) => {
      const m = r.hw + 17;
      for (let i = 0; i < r.pts.length - 1; i++) {
        const [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1];
        const cx0 = Math.floor((Math.min(ax, bx) - m - X0) / C), cx1 = Math.floor((Math.max(ax, bx) + m - X0) / C);
        const cz0 = Math.floor((Math.min(az, bz) - m - Z0) / C), cz1 = Math.floor((Math.max(az, bz) + m - Z0) / C);
        for (let cx = Math.max(0, cx0); cx <= Math.min(NX - 1, cx1); cx++) for (let cz = Math.max(0, cz0); cz <= Math.min(NZ - 1, cz1); cz++) this.rg.cells[cz * NX + cx].push(ri, i);
      }
    });
  }
  indexBlocks() {
    const C = 40, X0 = -1400, Z0 = -1500, NX = Math.ceil(2800 / C), NZ = Math.ceil(2400 / C);
    this.bg = { C, X0, Z0, NX, NZ, cells: Array.from({ length: NX * NZ }, () => []) };
    this.blocks.forEach((b, bi) => {
      for (let cx = Math.max(0, Math.floor((b.x0 - X0) / C)); cx <= Math.min(NX - 1, Math.floor((b.x1 - X0) / C)); cx++)
        for (let cz = Math.max(0, Math.floor((b.z0 - Z0) / C)); cz <= Math.min(NZ - 1, Math.floor((b.z1 - Z0) / C)); cz++) this.bg.cells[cz * NX + cx].push(bi);
    });
  }
  indexSolids() {
    const C = 16, X0 = -1400, Z0 = -1500, NX = Math.ceil(2800 / C), NZ = Math.ceil(2400 / C);
    this.sg = { C, X0, Z0, NX, NZ, cells: Array.from({ length: NX * NZ }, () => []) };
    this.solids.forEach((s, si) => {
      const R = s.r != null ? s.r : Math.hypot(s.hx, s.hz);
      for (let cx = Math.max(0, Math.floor((s.x - R - X0) / C)); cx <= Math.min(NX - 1, Math.floor((s.x + R - X0) / C)); cx++)
        for (let cz = Math.max(0, Math.floor((s.z - R - Z0) / C)); cz <= Math.min(NZ - 1, Math.floor((s.z + R - Z0) / C)); cz++) this.sg.cells[cz * NX + cx].push(si);
    });
  }

  // strada più vicina (entro il raggio indicizzato): distanza dal centro, punto, direzione, quota
  nearRoad(x, z, out = {}) {
    const g = this.rg, cx = Math.floor((x - g.X0) / g.C), cz = Math.floor((z - g.Z0) / g.C);
    out.road = null; out.e = Infinity;
    if (cx < 0 || cz < 0 || cx >= g.NX || cz >= g.NZ) return out;
    const L = g.cells[cz * g.NX + cx];
    for (let k = 0; k < L.length; k += 2) {
      const r = this.roads[L[k]], i = L[k + 1], [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1];
      const sx = bx - ax, sz = bz - az, l2 = sx * sx + sz * sz;
      const t = l2 > 0 ? clamp(((x - ax) * sx + (z - az) * sz) / l2, 0, 1) : 0;
      const px = ax + sx * t, pz = az + sz * t, d = Math.hypot(x - px, z - pz), e = d - r.hw;
      if (e < out.e) { out.e = e; out.d = d; out.road = r; out.i = i; out.t = t; out.px = px; out.pz = pz; const l = Math.sqrt(l2) || 1; out.tx = sx / l; out.tz = sz / l; out.y = r.y[i] + (r.y[i + 1] - r.y[i]) * t; }
    }
    return out;
  }
  // strada più vicina anche lontano (per rimettere la vettura in strada)
  nearestRoadFar(x, z) {
    let best = null, be = Infinity;
    for (const r of this.roads) for (let i = 0; i < r.pts.length - 1; i++) {
      const [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1], sx = bx - ax, sz = bz - az, l2 = sx * sx + sz * sz;
      const t = l2 > 0 ? clamp(((x - ax) * sx + (z - az) * sz) / l2, 0, 1) : 0, px = ax + sx * t, pz = az + sz * t;
      const d = Math.hypot(x - px, z - pz);
      if (d < be) { be = d; const l = Math.sqrt(l2) || 1; best = { road: r, x: px, z: pz, tx: sx / l, tz: sz / l, y: r.y[i] + (r.y[i + 1] - r.y[i]) * t, hw: r.hw }; }
    }
    return best;
  }
  blockAt(x, z) {
    const g = this.bg, cx = Math.floor((x - g.X0) / g.C), cz = Math.floor((z - g.Z0) / g.C);
    if (cx < 0 || cz < 0 || cx >= g.NX || cz >= g.NZ) return null;
    for (const bi of g.cells[cz * g.NX + cx]) {
      const b = this.blocks[bi];
      if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) continue;
      if (b.rect || pip(b.poly, x, z)) return b;
    }
    return null;
  }

  // quota del terreno con le strade (la strada del monte scava e riempie il pendio)
  ground(x, z, nr) {
    const T = terrain(x, z);
    const r = nr || this.nearRoad(x, z, this._nr || (this._nr = {}));
    // la strada del monte e il piazzale del belvedere scavano/riempiono il pendio: vale l'influenza più forte
    let w = 0, Y = T;
    if (r.road && r.road.kind === 'mountain') { w = 1 - smooth(r.road.hw + 4.5, r.road.hw + 16, r.d); Y = r.y; }
    const ds = Math.hypot(x - SUMMIT.x, z - SUMMIT.z);
    if (ds < SUMMIT.r + 14) {
      const ws = 1 - smooth(SUMMIT.r, SUMMIT.r + 14, ds), Ys = this.roads[this.roads.length - 1].summitY;
      if (ws > 0) { Y = (w * Y + ws * Ys) / (w + ws); w = Math.max(w, ws); }
    }
    return w > 0 ? T + (Y - T) * w : T;
  }

  // superficie per la fisica: quota (y), tipo e dislivello del marciapiede (h)
  surface(x, z, out) {
    const r = this.nearRoad(x, z, this._ns || (this._ns = {}));
    out.y = this.ground(x, z, r);
    out.h = 0; out.type = S_ROAD;
    if (r.road && r.e <= 0) return out;
    if (Math.hypot(x - SUMMIT.x, z - SUMMIT.z) < SUMMIT.r) return out;
    const b = this.blockAt(x, z);
    if (b) {
      if (b.lot === 'yard') return out;
      if ((b.lot === 'park') && this.inner(b, x, z)) { out.h = 0.13; out.type = S_GRASS; return out; }
      out.h = 0.12; return out;
    }
    if (Math.abs(x) < 1000 && z > lungoZ(x)) {
      if (x > PORT_X) return out;                                       // banchina del porto: cemento
      out.type = S_SAND; out.h = -0.02; return out;                      // spiaggia
    }
    out.type = S_GRASS; out.h = 0.02 * Math.sin(x * 0.4) * Math.sin(z * 0.37);
    return out;
  }
  inner(b, x, z) { return x > b.x0 + b.walk && x < b.x1 - b.walk && z > b.z0 + b.walk && z < b.z1 - b.walk; }

  // ostacolo sotto il punto (palazzi, alberi, pali, muri): penetrazione e normale verso l'esterno
  solidAt(x, z, out) {
    const g = this.sg, cx = Math.floor((x - g.X0) / g.C), cz = Math.floor((z - g.Z0) / g.C);
    out.pen = 0;
    if (cx < 0 || cz < 0 || cx >= g.NX || cz >= g.NZ) { out.pen = 1; out.nx = -Math.sign(x) || 1; out.nz = 0; return out; }
    for (const si of g.cells[cz * g.NX + cx]) {
      const s = this.solids[si];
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

  // ---- assegnazione degli isolati
  assign() {
    const r = this.r;
    const at = (x, z) => this.blocks.find(b => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && b.zone !== 'prom');
    for (const b of this.blocks) {
      const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
      if (b.zone === 'prom') b.lot = 'prom';
      else if (b.zone === 'west') b.lot = 'houses';
      else if (b.zone === 'east') b.lot = r() < 0.25 ? 'yard' : 'warehouse';
      else if (b.zone === 'port') b.lot = 'port';
      else if (b.zone === 'sea') b.lot = cx < -480 ? 'villas' : 'hotel';
      else b.lot = Math.hypot(cx - 200, cz + 150) < 250 && r() < 0.75 ? 'tower' : 'mid';
    }
    const set = (x, z, lot) => { const b = at(x, z); if (b) b.lot = lot; };
    // parcheggi (isolati d'asfalto con le strisce): vicino al centro, alle torri, al mare, tra le villette e al porto
    for (const [x, z] of [[-300, 45], [180, 135], [-60, 225], [420, -225], [-180, -315], [-780, -225], [-900, 135], [300, -45]]) set(x, z, 'parking');
    set(-60, -45, 'piazza'); set(60, -45, 'duomo'); set(300, 135, 'park'); set(-300, -225, 'park'); set(-660, -135, 'park');
    set(600, 90, 'yard'); set(840, -270, 'yard'); set(-180, 135, 'park'); set(840, 90, 'warehouse');
  }

  // ---- palazzi, alberi, lampioni
  addBox(x, z, w, d, rot, h, o = {}) {
    const b = { x, z, w, d, rot, h, ...o };
    this.buildings.push(b);
    this.solids.push({ x, z, hx: w / 2 + 0.05, hz: d / 2 + 0.05, c: Math.cos(rot), s: Math.sin(rot) });
    return b;
  }
  tree(x, z, kind = 'broad', s = 1) {
    const t = { x, z, kind, s };
    this.trees.push(t);
    this.solids.push({ x, z, r: 0.35 * s, tree: t });
  }
  populate() {
    const r = this.r;
    const PLASTER = [0xe8d2a8, 0xd9a36d, 0xc9785a, 0xe6c98f, 0xf0e6d0, 0xd8b48a, 0xb9644a, 0xe9dcc0, 0xcf9a5f, 0xdac9a6];
    const pick = a => a[Math.floor(r() * a.length)];
    for (const b of this.blocks) {
      const W = b.walk, x0 = b.x0 + W, x1 = b.x1 - W, z0 = b.z0 + W, z1 = b.z1 - W;
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      if (b.lot === 'mid' || b.lot === 'hotel' && b.rect) {
        // isolato all'italiana: palazzi lungo i quattro lati, cortile in mezzo
        const D = 13 + r() * 3, h0 = 4.4;
        const run = (ax, az, bx, bz, nx, nz) => {
          const L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L;
          let s = 0;
          while (s < L - 4) {
            let w = Math.min(L - s, 11 + r() * 15); if (L - s - w < 8) w = L - s;
            const fl = 3 + Math.floor(r() * 5), h = h0 + fl * 3.2;
            const mx = ax + ux * (s + w / 2) + nx * D / 2, mz = az + uz * (s + w / 2) + nz * D / 2;
            this.addBox(mx, mz, w, D, Math.atan2(uz, ux), h, { style: 'plaster', shop: true, color: pick(PLASTER), roof: 'flat', fl });
            s += w;
          }
        };
        run(x0, z0, x1, z0, 0, 1); run(x1, z1, x0, z1, 0, -1);
        run(x1, z0 + D, x1, z1 - D, -1, 0); run(x0, z1 - D, x0, z0 + D, 1, 0);
      } else if (b.lot === 'tower') {
        const n = r() < 0.5 ? 1 : 2;
        for (let k = 0; k < n; k++) {
          const w = 26 + r() * 16, d = 22 + r() * 12;
          const ox = n === 1 ? cx : (k === 0 ? x0 + 4 + w / 2 : x1 - 4 - w / 2), oz = n === 1 ? cz : cz + (k === 0 ? -1 : 1) * (z1 - z0) * 0.12;
          this.addBox(ox, oz, Math.min(w, x1 - x0 - 8), Math.min(d, z1 - z0 - 8), 0, 55 + r() * 95, { style: 'glass', color: pick([0x9fc3d6, 0x8fb0c4, 0xb4cad3, 0x7f9eb0, 0xa9b9a6]), roof: 'flat', tower: true });
        }
        for (let k = 0; k < 6; k++) this.tree(x0 + 2 + r() * (x1 - x0 - 4), k % 2 ? z0 + 2 : z1 - 2, 'broad', 0.8);
      } else if (b.lot === 'houses' || b.lot === 'villas') {
        const run = (ax, az, bx, bz, nx, nz) => {
          const L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L;
          let s = 4;
          while (s < L - 14) {
            const w = 9 + r() * 6, d = 9 + r() * 4, set = 4 + r() * 2;
            const mx = ax + ux * (s + w / 2) + nx * (set + d / 2), mz = az + uz * (s + w / 2) + nz * (set + d / 2);
            this.addBox(mx, mz, w, d, Math.atan2(uz, ux), 3.2 * (1 + Math.floor(r() * (b.lot === 'villas' ? 3 : 2))) + 0.5, { style: 'house', color: pick(PLASTER), roof: 'gable' });
            if (r() < 0.7) this.tree(mx + nx * (d / 2 + 4) + ux * (r() - 0.5) * w, mz + nz * (d / 2 + 4) + uz * (r() - 0.5) * w, r() < 0.3 ? 'cypress' : 'broad', 0.7 + r() * 0.3);
            s += w + 4 + r() * 5;
          }
        };
        run(x0, z0, x1, z0, 0, 1);
        if (b.rect) { run(x1, z1, x0, z1, 0, -1); run(x1, z0 + 20, x1, z1 - 20, -1, 0); run(x0, z1 - 20, x0, z0 + 20, 1, 0); }
        b.garden = true;
      } else if (b.lot === 'hotel') {
        // sul mare (lato curvo): alberghi rivolti verso la spiaggia
        const zb = x => lungoZ(x) - LUNGO_HW - W;
        let x = x0 + 3;
        while (x < x1 - 20) {
          const w = 22 + r() * 22, d = 14 + r() * 4, mx = x + w / 2, a = Math.atan2(lungoZ(mx + 1) - lungoZ(mx - 1), 2);
          const back = 6 + r() * 6;
          this.addBox(mx, zb(mx) - back - d / 2, Math.min(w, x1 - x - 2), d, a, 14 + Math.floor(r() * 8) * 3.2, { style: 'plaster', shop: true, color: pick([0xf3efe6, 0xe9d7b0, 0xf2e2c4, 0xdde6e6, 0xf0d0b0]), roof: 'flat', hotel: true });
          x += w + 6 + r() * 6;
        }
        for (let xx = x0 + 6; xx < x1 - 4; xx += 13) this.tree(xx, zb(xx) - 2.5, 'pine', 0.75);
      } else if (b.lot === 'warehouse') {
        const n = 1 + Math.floor(r() * 2);
        for (let k = 0; k < n; k++) {
          const w = Math.min(120, (x1 - x0) / n - 14), d = Math.min(z1 - z0 - 26, 40 + r() * 40);
          this.addBox(n === 1 ? cx : cx + (k ? 1 : -1) * (w / 2 + 7), cz + (r() - 0.5) * 8, w, d, 0, 9 + r() * 6, { style: 'metal', color: pick([0xb9c0c6, 0x9aa6ad, 0xc8b89a, 0x8a9aa0, 0xa4826a]), roof: 'flat' });
        }
      } else if (b.lot === 'yard') {
        // piazzale libero (derapate): asfalto, qualche pila di container sui bordi
        for (let k = 0; k < 6; k++) {
          const side = k % 2, x = x0 + 10 + r() * (x1 - x0 - 20), z = side ? z0 + 4 : z1 - 4;
          this.container(x, z, 0, 1 + Math.floor(r() * 2));
        }
      } else if (b.lot === 'port') {
        for (let row = 0; row < 4; row++) for (let x = x0 + 8; x < x1 - 14; x += 13.5) {
          if (r() < 0.25) continue;
          this.container(x + 6, z0 + 10 + row * 9, 0, 1 + Math.floor(r() * 3));
        }
      } else if (b.lot === 'park') {
        for (let k = 0; k < 40; k++) this.tree(x0 + 3 + r() * (x1 - x0 - 6), z0 + 3 + r() * (z1 - z0 - 6), r() < 0.25 ? 'pine' : 'broad', 0.75 + r() * 0.4);
        this.props.push({ type: 'pond', x: cx, z: cz, r: 12 });
        this.solids.push({ x: cx, z: cz, r: 12, soft: true });
      } else if (b.lot === 'piazza') {
        this.props.push({ type: 'fountain', x: cx, z: cz });
        this.solids.push({ x: cx, z: cz, r: 6.5 });
        for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2; this.tree(cx + Math.cos(a) * 30, cz + Math.sin(a) * 22, 'broad', 0.8); }
      } else if (b.lot === 'duomo') {
        this.props.push({ type: 'duomo', x: cx, z: cz + 6 });
        this.solids.push({ x: cx, z: cz + 8, hx: 13, hz: 30, c: 1, s: 0 });
        this.solids.push({ x: cx, z: cz - 6, r: 15 });
        this.solids.push({ x: cx + 26, z: cz + 22, hx: 4.5, hz: 4.5, c: 1, s: 0 });
      }
    }
    // alberi dei viali (marciapiedi larghi) e pini del lungomare
    const J = this.junctions, inJ = (x, z, m) => J.some(j => Math.abs(x - j.x) < j.ax + m && Math.abs(z - j.z) < j.az + m);
    for (const rd of this.roads) {
      if (rd.kind === 'mountain') continue;
      const L = rd.len[rd.len.length - 1];
      const lampStep = rd.kind === 'lungo' ? 28 : 32;
      for (let s = 10; s < L - 5; s += lampStep) {
        const p = this.along(rd, s);
        for (const sd of [1, -1]) {
          if (rd.kind === 'lungo' && sd > 0 && s % (lampStep * 2) < lampStep) continue;
          const off = rd.hw + 0.7, x = p.x + p.nx * off * sd, z = p.z + p.nz * off * sd;
          if (inJ(x, z, 5)) continue;
          this.lamps.push({ x, z, y: 0.12, ax: -p.nx * sd, az: -p.nz * sd });
          this.solids.push({ x, z, r: 0.16 });
        }
        if (rd.kind === 'avenue' || rd.kind === 'lungo') for (const sd of [1, -1]) {
          if (rd.kind === 'lungo' && sd > 0) continue;
          const off = rd.hw + (rd.kind === 'lungo' ? 4.2 : 2.2), x = p.x + p.nx * off * sd + p.tx * 16, z = p.z + p.nz * off * sd + p.tz * 16;
          if (inJ(x, z, 4)) continue;
          this.tree(x, z, rd.kind === 'lungo' ? 'pine' : 'broad', rd.kind === 'lungo' ? 0.9 : 0.85);
        }
      }
    }
    // strada del monte: lampioni radi sul lato esterno, guard-rail verso valle
    const M = this.roads[this.roads.length - 1];
    {
      const L = M.len[M.len.length - 1];
      for (let s = 30; s < L; s += 45) {
        const p = this.along(M, s), sd = this.downhill(p);
        const x = p.x + p.nx * (M.hw + 1.2) * -sd, z = p.z + p.nz * (M.hw + 1.2) * -sd;
        this.lamps.push({ x, z, y: this.ground(x, z), ax: p.nx * sd, az: p.nz * sd });
        this.solids.push({ x, z, r: 0.16 });
      }
      // guard-rail a valle (spezzoni da 4 m), dove il pendio scende
      this.rails = [];
      for (let s = 40; s < L - 20; s += 4) {
        const p = this.along(M, s), sd = this.downhill(p);
        const drop = this.ground(p.x, p.z) - terrain(p.x + p.nx * sd * (M.hw + 10), p.z + p.nz * sd * (M.hw + 10));
        if (drop < 1.2) continue;
        const off = M.hw + 1.3, x = p.x + p.nx * off * sd, z = p.z + p.nz * off * sd;
        this.rails.push({ x, z, y: this.ground(x, z), a: Math.atan2(p.tz, p.tx) });
        this.solids.push({ x, z, hx: 2.1, hz: 0.25, c: p.tx, s: p.tz });
      }
    }
    // collina: pini sparsi lontano dalla strada; belvedere in cima
    for (let k = 0, tries = 0; k < 900 && tries < 6000; tries++) {
      const x = (r() - 0.5) * 1400, z = -390 - r() * 700;
      const nr = this.nearRoad(x, z, {});
      if (nr.road && nr.e < 7) continue;
      if (Math.hypot(x - SUMMIT.x, z - SUMMIT.z) < SUMMIT.r + 8) continue;
      this.tree(x, z, r() < 0.7 ? 'pine' : 'broad', 0.8 + r() * 0.5); k++;
    }
    this.props.push({ type: 'antenna', x: SUMMIT.x + 18, z: SUMMIT.z - 16 });
    this.solids.push({ x: SUMMIT.x + 18, z: SUMMIT.z - 16, r: 2.2 });
    // scritta NOVA CITY sulla collina, verso la città
    this.props.push({ type: 'sign', x: -330, z: -560 });
    // lungomare: ruota panoramica sulla spiaggia, faro sul molo del porto
    this.props.push({ type: 'wheel', x: 240, z: lungoZ(240) + LUNGO_HW + PROM_W + 14 });
    this.solids.push({ x: 240, z: lungoZ(240) + LUNGO_HW + PROM_W + 14, hx: 5, hz: 7, c: 1, s: 0 });
    // porto: gru sulla banchina, nave ormeggiata, faro in fondo al molo
    for (const x of [640, 760, 880]) {
      const z = lungoZ(x) + LUNGO_HW + PROM_W + QUAY_D - 14;
      this.props.push({ type: 'crane', x, z });
      for (const [dx, dz] of [[-9, -7], [9, -7], [-9, 7], [9, 7]]) this.solids.push({ x: x + dx, z: z + dz, hx: 0.8, hz: 0.8, c: 1, s: 0 });
    }
    this.props.push({ type: 'ship', x: 770, z: lungoZ(770) + LUNGO_HW + PROM_W + QUAY_D + 16 });
    // muro della banchina e del molo (non si cade in mare)
    const quayZ = x => lungoZ(x) + LUNGO_HW + PROM_W + QUAY_D;
    for (let x = PORT_X; x < 1000; x += 8) { const z = (quayZ(x) + quayZ(x + 8)) / 2, a = Math.atan2(quayZ(x + 8) - quayZ(x), 8); this.solids.push({ x: x + 4, z: z + 0.8, hx: 4.4, hz: 0.8, c: Math.cos(a), s: Math.sin(a) }); }
    { const z0 = lungoZ(PORT_X) + LUNGO_HW + PROM_W; this.solids.push({ x: PORT_X - 1, z: z0 + QUAY_D / 2, hx: 1, hz: QUAY_D / 2 + 2, c: 1, s: 0 }); }
    // riva: un limite invisibile dove la spiaggia entra in acqua
    for (let x = -1000; x < PORT_X; x += 8) {
      const zs = lungoZ(x + 4) + LUNGO_HW + PROM_W + shoreOff;
      this.solids.push({ x: x + 4, z: zs + 2, hx: 4.5, hz: 2, c: 1, s: 0, soft: true });
    }
    // confini del mondo (colline ripide ai lati e in fondo)
    for (const [x, z, hx, hz] of [[-1180, -300, 10, 1200], [1180, -300, 10, 1200], [0, -1180, 1200, 10]]) this.solids.push({ x, z, hx, hz, c: 1, s: 0, soft: true });
    // posti auto: solo nei parcheggi (le vie restano libere). File di stalli da 2,6 × 5 m con le corsie in mezzo
    this.parking = []; this.stalls = [];
    for (const b of this.blocks) {
      if (b.lot !== 'parking') continue;
      const m = b.walk + 1.5, x0 = b.x0 + m, x1 = b.x1 - m, z0 = b.z0 + m, z1 = b.z1 - m;
      const rows = []; let z = z0;
      // modulo: fila, corsia, fila, fila (schiena contro schiena), corsia, ...
      while (z + 5 <= z1 && rows.length < 4) { rows.push([z, 1]); z += 5; if (z + 6.5 + 5 > z1) break; z += 6.5; if (z + 5 > z1) break; rows.push([z, -1]); z += 5; }
      for (const [rz, face] of rows) {
        const n = Math.floor((x1 - x0) / 2.6);
        for (let k = 0; k < n; k++) {
          const x = x0 + 1.3 + k * 2.6, cz = rz + 2.5;
          this.stalls.push({ x, z: cz, face });
          if (r() < 0.55) continue;
          // muso verso la corsia
          this.parking.push({ x, z: cz, yaw: face > 0 ? Math.PI / 2 : -Math.PI / 2, k: Math.floor(r() * 1e6) });
        }
      }
    }
    // percorsi dei pedoni: il giro di ogni isolato sul marciapiede, e la passeggiata del lungomare
    this.walks = [];
    for (const b of this.blocks) {
      if (!b.rect || b.lot === 'yard') continue;
      const m = 1.7, x0 = b.x0 + m, x1 = b.x1 - m, z0 = b.z0 + m, z1 = b.z1 - m;
      this.walks.push({ pts: [[x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0]], loop: true, w: (x1 - x0 + z1 - z0) * 2 });
    }
    for (const off of [2.2, 5.0]) {
      const P = []; for (let x = -975; x <= 975; x += 10) P.push([x, lungoZ(x) + LUNGO_HW + off]);
      this.walks.push({ pts: P, loop: false, w: 1950 });
    }
    for (const w of this.walks) { w.len = [0]; for (let i = 1; i < w.pts.length; i++) w.len.push(w.len[i - 1] + Math.hypot(w.pts[i][0] - w.pts[i - 1][0], w.pts[i][1] - w.pts[i - 1][1])); w.L = w.len[w.len.length - 1]; }
    // semafori agli incroci dei viali
    for (const j of J) {
      if (!j.ave || j.kind !== 'grid') continue;
      for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        const x = j.x + sx * (j.ax + 1.1), z = j.z + sz * (j.az + 1.1);
        // ogni palo guarda il traffico che arriva sulla sua destra
        this.lights.push({ x, z, sx, sz, j });
        this.solids.push({ x, z, r: 0.15 });
      }
    }
    // rimuove gli alberi che finiscono dentro un palazzo
    this.trees = this.trees.filter(t => !this.buildings.some(b => Math.abs(t.x - b.x) < b.w / 2 + b.d / 2 + 1 && Math.abs(t.z - b.z) < b.w / 2 + b.d / 2 + 1 && this.insideBox(b, t.x, t.z, 1.2)));
    const keep = new Set(this.trees);
    this.solids = this.solids.filter(s => !s.tree || keep.has(s.tree));
  }
  insideBox(b, x, z, m = 0) {
    const c = Math.cos(b.rot), s = Math.sin(b.rot), dx = x - b.x, dz = z - b.z;
    return Math.abs(dx * c + dz * s) < b.w / 2 + m && Math.abs(-dx * s + dz * c) < b.d / 2 + m;
  }
  blocksBuilt(x, z) { const b = this.blockAt(x, z); return !!b && b.lot !== 'prom'; }
  container(x, z, rot, n) {
    const cols = [0xc0392b, 0x2e86c1, 0x27ae60, 0xd68910, 0x7d3c98, 0x839192, 0x1f618d, 0xb03a2e];
    for (let k = 0; k < n; k++) this.props.push({ type: 'box', x, z, y: k * 2.6, w: 12.2, h: 2.6, d: 2.45, rot, color: cols[Math.floor(this.r() * cols.length)] });
    this.solids.push({ x, z, hx: 6.15, hz: 1.25, c: Math.cos(rot), s: Math.sin(rot) });
  }
  // punto a distanza s lungo una strada
  along(rd, s) {
    const L = rd.len; let i = 0;
    while (i < L.length - 2 && L[i + 1] < s) i++;
    const f = clamp((s - L[i]) / Math.max(1e-6, L[i + 1] - L[i]), 0, 1), a = rd.pts[i], b = rd.pts[i + 1];
    const tx = (b[0] - a[0]) / Math.max(1e-6, L[i + 1] - L[i]), tz = (b[1] - a[1]) / Math.max(1e-6, L[i + 1] - L[i]);
    return { x: a[0] + (b[0] - a[0]) * f, z: a[1] + (b[1] - a[1]) * f, y: rd.y[i] + (rd.y[i + 1] - rd.y[i]) * f, tx, tz, nx: tz, nz: -tx, i };
  }
  // semafori: ciclo di 30 s, verde per chi va lungo z (V) poi per chi va lungo x (H); onda verde lungo i viali
  lightState(j, group, t) {
    const T = 30, ph = ((t + j.x * 0.04 + j.z * 0.05) % T + T) % T;
    if (group === 'V') return ph < 12 ? 2 : ph < 15 ? 1 : 0;
    return ph < 15 ? 0 : ph < 27 ? 2 : ph < 30 ? 1 : 0;
  }
  // dove inizia il mare (riva della spiaggia o bordo della banchina)
  seaZ(x) { return lungoZ(x) + LUNGO_HW + PROM_W + (x > PORT_X && Math.abs(x) < 1000 ? QUAY_D : shoreOff); }
  downhill(p) { const d = 12; return terrain(p.x + p.nx * d, p.z + p.nz * d) < terrain(p.x - p.nx * d, p.z - p.nz * d) ? 1 : -1; }

  // giro di riferimento (per il gioco: partenza, minimappa del giro): il "Gran Giro" dei viali e del lungomare
  loop() {
    const P = [], add = (x, z) => P.push([x, 0, z]);
    for (let x = -480; x < 480; x += 20) add(x, -360);
    for (let z = -360; z < lungoZ(480); z += 20) add(480, z);
    for (let x = 480; x > -480; x -= 20) add(x, lungoZ(x));
    for (let z = lungoZ(-480); z > -360; z -= 20) add(-480, z);
    return P;
  }
}
