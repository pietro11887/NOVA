// Mondo delle collisioni: scatole allineate agli assi (muri, case, container, tronchi, pezzi costruiti),
// rampe inclinate e terreno. Griglia spaziale per interrogazioni veloci, raycast per proiettili e visuale.
const CELL = 8;
const key = (ix, iz) => (ix + 2048) * 4096 + (iz + 2048);

export class Collision {
  constructor(terrain) {
    this.terrain = terrain; // { height(x,z) }
    this.grid = new Map();
    this.stamp = 1;
    this.boxes = new Set();
    this.decks = [];       // ponti: segmenti orientati {ax, az, bx, bz, y, w}
  }

  addDeck(d) { d.len = Math.hypot(d.bx - d.ax, d.bz - d.az); d.dx = (d.bx - d.ax) / d.len; d.dz = (d.bz - d.az) / d.len; this.decks.push(d); }

  // altezza del ponte sotto (x,z), o -Infinity
  deckY(x, z, feetY, step = 0.55) {
    let g = -Infinity;
    for (const d of this.decks) {
      const rx = x - d.ax, rz = z - d.az, t = rx * d.dx + rz * d.dz;
      if (t < 0 || t > d.len) continue;
      if (Math.abs(rx * -d.dz + rz * d.dx) > d.w / 2) continue;
      if (d.y <= feetY + step && d.y > g) g = d.y;
    }
    return g;
  }

  // b: { min:{x,y,z}, max:{x,y,z}, kind, ... }  kind: 'solid' | 'piece' | 'ramp' | 'glass' | 'tree'
  add(b) {
    b._cells = [];
    const x0 = Math.floor(b.min.x / CELL), x1 = Math.floor(b.max.x / CELL);
    const z0 = Math.floor(b.min.z / CELL), z1 = Math.floor(b.max.z / CELL);
    for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
      const k = key(ix, iz);
      let c = this.grid.get(k); if (!c) { c = []; this.grid.set(k, c); }
      c.push(b); b._cells.push(c);
    }
    b._stamp = 0;
    this.boxes.add(b);
    return b;
  }

  remove(b) {
    if (!b._cells) return;
    for (const c of b._cells) { const i = c.indexOf(b); if (i >= 0) c.splice(i, 1); }
    b._cells = null;
    this.boxes.delete(b);
  }

  query(minx, minz, maxx, maxz, out = []) {
    out.length = 0;
    const s = ++this.stamp;
    const x0 = Math.floor(minx / CELL), x1 = Math.floor(maxx / CELL);
    const z0 = Math.floor(minz / CELL), z1 = Math.floor(maxz / CELL);
    for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
      const c = this.grid.get(key(ix, iz)); if (!c) continue;
      for (const b of c) if (b._stamp !== s) { b._stamp = s; out.push(b); }
    }
    return out;
  }

  // Altezza della rampa nel punto (x,z), o null se fuori
  static rampY(b, x, z) {
    if (x < b.min.x || x > b.max.x || z < b.min.z || z > b.max.z) return null;
    const r = b.ramp; let s;
    if (r.dir === 0) s = (x - b.min.x) / (b.max.x - b.min.x);
    else if (r.dir === 1) s = (b.max.x - x) / (b.max.x - b.min.x);
    else if (r.dir === 2) s = (z - b.min.z) / (b.max.z - b.min.z);
    else s = (b.max.z - z) / (b.max.z - b.min.z);
    return b.min.y + (b.max.y - b.min.y) * s;
  }

  // Altezza del suolo sotto (x,z) raggiungibile da feetY (salendo al massimo di step)
  ground(x, z, feetY, radius, step = 0.55) {
    let g = this.terrain.height(x, z);
    if (this.decks.length) { const dy = this.deckY(x, z, feetY, step); if (dy > g) g = dy; }
    const list = this.query(x - radius, z - radius, x + radius, z + radius, this._q1 || (this._q1 = []));
    const r = radius * 0.7;
    for (const b of list) {
      if (b.kind === 'ramp') {
        // supporto anche vicino al bordo: prende il punto della rampa più alto entro il raggio
        const cx = Math.min(Math.max(x, b.min.x), b.max.x), cz = Math.min(Math.max(z, b.min.z), b.max.z);
        if (Math.abs(cx - x) > r || Math.abs(cz - z) > r) continue;
        const y = Collision.rampY(b, cx, cz);
        if (y !== null && y <= feetY + step && y > g) g = y;
        continue;
      }
      if (b.kind === 'glass' || b.kind === 'nocollide') continue;
      if (x + r < b.min.x || x - r > b.max.x || z + r < b.min.z || z - r > b.max.z) continue;
      if (b.max.y <= feetY + step && b.max.y > g) g = b.max.y;
    }
    return g;
  }

  // Spinge fuori un cilindro verticale (piedi in pos, raggio, altezza) dalle scatole
  pushOut(pos, radius, height, step = 0.55) {
    const list = this.query(pos.x - radius - 1, pos.z - radius - 1, pos.x + radius + 1, pos.z + radius + 1, this._q2 || (this._q2 = []));
    let hit = false;
    for (let iter = 0; iter < 2; iter++) {
      for (const b of list) {
        if (b.kind === 'ramp' || b.kind === 'nocollide' || !b._cells) continue;
        if (b.max.y <= pos.y + step || b.min.y >= pos.y + height) continue;
        const cx = Math.min(Math.max(pos.x, b.min.x), b.max.x);
        const cz = Math.min(Math.max(pos.z, b.min.z), b.max.z);
        let dx = pos.x - cx, dz = pos.z - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= radius * radius) continue;
        if (d2 > 1e-8) {
          const d = Math.sqrt(d2), push = radius - d;
          pos.x += dx / d * push; pos.z += dz / d * push;
        } else {
          // centro dentro la scatola: esci dal lato più vicino
          const l = pos.x - b.min.x, rr = b.max.x - pos.x, n = pos.z - b.min.z, f = b.max.z - pos.z;
          const m = Math.min(l, rr, n, f);
          if (m === l) pos.x = b.min.x - radius; else if (m === rr) pos.x = b.max.x + radius;
          else if (m === n) pos.z = b.min.z - radius; else pos.z = b.max.z + radius;
        }
        hit = true;
      }
    }
    return hit;
  }

  // Soffitto: la quota più bassa di una scatola sopra la testa
  ceiling(pos, radius, height) {
    const list = this.query(pos.x - radius, pos.z - radius, pos.x + radius, pos.z + radius, this._q3 || (this._q3 = []));
    let c = Infinity; const r = radius * 0.7;
    for (const b of list) {
      if (b.kind === 'ramp' || b.kind === 'nocollide') continue;
      if (pos.x + r < b.min.x || pos.x - r > b.max.x || pos.z + r < b.min.z || pos.z - r > b.max.z) continue;
      if (b.min.y >= pos.y + 0.3 && b.min.y < c) c = b.min.y;
    }
    return c;
  }

  // Raycast: o, d (normalizzato), distanza massima. Ignora il vetro se opts.glass === false
  raycast(o, d, maxT, opts = {}) {
    let best = maxT, hit = null;
    // terreno
    const tt = this.terrainRay(o, d, maxT);
    if (tt !== null) { best = tt; hit = { t: tt, terrain: true }; }
    // DDA sulla griglia 2D
    const s = ++this.stamp;
    let ix = Math.floor(o.x / CELL), iz = Math.floor(o.z / CELL);
    const stepX = d.x > 0 ? 1 : -1, stepZ = d.z > 0 ? 1 : -1;
    const tdx = d.x !== 0 ? Math.abs(CELL / d.x) : Infinity, tdz = d.z !== 0 ? Math.abs(CELL / d.z) : Infinity;
    let tmx = d.x !== 0 ? ((d.x > 0 ? (ix + 1) * CELL - o.x : o.x - ix * CELL) / Math.abs(d.x)) : Infinity;
    let tmz = d.z !== 0 ? ((d.z > 0 ? (iz + 1) * CELL - o.z : o.z - iz * CELL) / Math.abs(d.z)) : Infinity;
    let tCell = 0;
    for (let n = 0; n < 400; n++) {
      const c = this.grid.get(key(ix, iz));
      if (c) for (const b of c) {
        if (b._stamp === s) continue; b._stamp = s;
        if (b.kind === 'nocollide' || (b.kind === 'glass' && opts.glass === false) || b === opts.ignore) continue;
        const t = b.kind === 'ramp' ? rayRamp(o, d, b) : rayBox(o, d, b);
        if (t !== null && t < best && t >= 0) { best = t; hit = { t, box: b }; }
      }
      const tNext = Math.min(tmx, tmz);
      if (tNext > best || tNext > maxT) break;
      tCell = tNext;
      if (tmx < tmz) { tmx += tdx; ix += stepX; } else { tmz += tdz; iz += stepZ; }
    }
    if (hit) hit.point = { x: o.x + d.x * hit.t, y: o.y + d.y * hit.t, z: o.z + d.z * hit.t };
    return hit;
  }

  terrainRay(o, d, maxT) {
    const H = this.terrain;
    let t = 0, step = 1.5;
    let prev = o.y - H.height(o.x, o.z);
    if (prev < 0) return 0;
    while (t < maxT) {
      const nt = Math.min(t + step, maxT);
      const y = o.y + d.y * nt;
      const diff = y - H.height(o.x + d.x * nt, o.z + d.z * nt);
      if (diff < 0) {
        let a = t, b = nt;
        for (let i = 0; i < 8; i++) {
          const m = (a + b) / 2;
          if (o.y + d.y * m - H.height(o.x + d.x * m, o.z + d.z * m) < 0) b = m; else a = m;
        }
        return (a + b) / 2;
      }
      // passi più lunghi quando si è molto sopra il terreno
      step = Math.max(1.5, Math.min(12, diff * 0.5));
      if (y > 120 && d.y >= 0) return null;
      t = nt; prev = diff;
    }
    return null;
  }
}

export function rayBox(o, d, b) {
  let tmin = -Infinity, tmax = Infinity;
  for (const a of ['x', 'y', 'z']) {
    if (Math.abs(d[a]) < 1e-9) { if (o[a] < b.min[a] || o[a] > b.max[a]) return null; continue; }
    let t1 = (b.min[a] - o[a]) / d[a], t2 = (b.max[a] - o[a]) / d[a];
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    if (t1 > tmin) tmin = t1; if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return null;
  }
  if (tmax < 0) return null;
  return tmin >= 0 ? tmin : 0;
}

function rayRamp(o, d, b) {
  // piano y = y0 + k * (asse - inizio)
  const r = b.ramp, y0 = b.min.y, dy = b.max.y - b.min.y;
  let k, ax, start;
  if (r.dir === 0) { ax = 'x'; start = b.min.x; k = dy / (b.max.x - b.min.x); }
  else if (r.dir === 1) { ax = 'x'; start = b.max.x; k = -dy / (b.max.x - b.min.x); }
  else if (r.dir === 2) { ax = 'z'; start = b.min.z; k = dy / (b.max.z - b.min.z); }
  else { ax = 'z'; start = b.max.z; k = -dy / (b.max.z - b.min.z); }
  // f(t) = o.y + d.y t - y0 - k (o.ax + d.ax t - start) = 0
  const den = d.y - k * d[ax];
  if (Math.abs(den) < 1e-9) return null;
  const t = (y0 + k * (o[ax] - start) - o.y) / den;
  if (t < 0) return null;
  const x = o.x + d.x * t, z = o.z + d.z * t;
  if (x < b.min.x - 0.01 || x > b.max.x + 0.01 || z < b.min.z - 0.01 || z > b.max.z + 0.01) return null;
  return t;
}
