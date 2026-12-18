// Costruzione del mondo sulla mappa grande: luoghi (città, villaggi, aeroporto, base, rocca, porto...),
// ponti, vegetazione a blocchi (bosco fitto, cespugli, massi, erba), bottino, punti dei veicoli
import * as THREE from 'three';
import { Terrain, TerrainView, POIS, MAP, makeSea, makeSky, makeRivers, depthTexture } from './terrain.js';
import { Collision } from './collide.js';
import { Scatter, GrassField } from './vegetation.js';
import { rng, pick, clamp } from './util.js';

const WALL = 0.25, STORY = 3.4;
const WALL_COLORS = [0xe8dcc3, 0xf2efe6, 0xbcd4e0, 0xe7b9a0, 0xc9d9b0, 0xd9c7e6, 0xf0d78c];
const ROOF_COLORS = [0x6b4a3a, 0x8f3f2f, 0x4f5660, 0x3e4a3c];
const QUALITY = {
  low: { trees: 330, bushes: 110, rocks: 260, grass: 24, grassCell: 2.6, lod: [150, 330, 640], far: 900 },
  med: { trees: 480, bushes: 150, rocks: 380, grass: 34, grassCell: 2.3, lod: [190, 420, 800], far: 1150 },
  high: { trees: 700, bushes: 200, rocks: 520, grass: 46, grassCell: 2.0, lod: [240, 520, 1000], far: 1500 },
};

// Accumula scatole colorate in un'unica geometria
class BoxBatch {
  constructor() { this.pos = []; this.nrm = []; this.col = []; }
  add(x0, y0, z0, x1, y1, z1, color) {
    const c = new THREE.Color(color);
    const j = 0.94 + Math.random() * 0.08; c.multiplyScalar(j);
    const F = [
      [[1, 0, 0], [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]]],
      [[-1, 0, 0], [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]]],
      [[0, 1, 0], [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]]],
      [[0, -1, 0], [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]]],
      [[0, 0, 1], [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]],
      [[0, 0, -1], [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]]],
    ];
    for (const [n, v] of F) {
      const sh = n[1] === 1 ? 1 : n[1] === -1 ? 0.6 : (n[0] !== 0 ? 0.86 : 0.93);
      for (const i of [0, 1, 2, 0, 2, 3]) {
        this.pos.push(...v[i]); this.nrm.push(...n); this.col.push(c.r * sh, c.g * sh, c.b * sh);
      }
    }
  }
  // rampa: prisma inclinato (spessore 0.2) lungo dir
  ramp(b, color) {
    const { min: m, max: M } = b, d = b.ramp.dir, t = 0.2;
    const c = new THREE.Color(color);
    const corner = (x, z) => Collision.rampY(b, x, z);
    const pts = [[m.x, m.z], [M.x, m.z], [M.x, M.z], [m.x, M.z]].map(([x, z]) => [x, corner(x, z), z]);
    const tri = (a, b2, cc, n, sh) => { for (const p of [a, b2, cc]) { this.pos.push(...p); this.nrm.push(...n); this.col.push(c.r * sh, c.g * sh, c.b * sh); } };
    const up = [0, 1, 0];
    tri(pts[0], pts[3], pts[2], up, 1); tri(pts[0], pts[2], pts[1], up, 1);
    const lo = pts.map(p => [p[0], p[1] - t, p[2]]);
    tri(lo[0], lo[1], lo[2], [0, -1, 0], 0.6); tri(lo[0], lo[2], lo[3], [0, -1, 0], 0.6);
    // lati
    for (let i = 0; i < 4; i++) {
      const a = pts[i], b2 = pts[(i + 1) % 4], la = lo[i], lb = lo[(i + 1) % 4];
      const n = [b2[2] - a[2], 0, a[0] - b2[0]]; const l = Math.hypot(n[0], n[2]) || 1;
      tri(a, la, lb, [n[0] / l, 0, n[2] / l], 0.85); tri(a, lb, b2, [n[0] / l, 0, n[2] / l], 0.85);
    }
    void d;
  }
  build(material) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, material);
    m.castShadow = true; m.receiveShadow = true;
    return m;
  }
}

export class World {
  constructor(scene, assets, seed = 7, quality = 'med') {
    this.scene = scene; this.A = assets;
    this.q = QUALITY[quality] || QUALITY.med;
    this.r = rng(seed);
    this.terrain = new Terrain(assets.map);
    this.col = new Collision(this.terrain);
    this.lootPoints = [];   // { x, y, z, indoor }
    this.chestPoints = [];  // { x, y, z, rot }
    this.vehicleSpots = []; // { type: 'jeep'|'boat', x, z, rot }
    this.instances = new Map();
    this.containers = [];
    this.animated = [];
    this.houses = [];
    this.batches = [];
    this.waterMats = [];
  }

  build() {
    const S = this.scene, T = this.terrain;
    this.view = new TerrainView(T, S, { lodDist: this.q.lod });
    const dt = depthTexture(T);
    this.sea = makeSea(T, dt); S.add(this.sea);
    for (const m of makeRivers(T, dt)) { S.add(m); this.waterMats.push(m.material); }
    this.waterMats.push(this.sea.material);
    this.sky = makeSky(); S.add(this.sky);
    this.matSolid = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.matGlass = new THREE.MeshPhongMaterial({ vertexColors: true, transparent: true, opacity: 0.38, shininess: 100, depthWrite: false });
    for (const p of POIS) {
      this.begin();
      this.buildPOI(p);
      this.end(p.x, p.z, p.r + 60);
    }
    this.begin(); this.buildBridges(); this.end(0, 0, 4000);
    this.scatterNature();
    this.scatterLoot();
    this.placeVehicles();
    this.flushInstances();
    this.buildContainers();
  }

  // ogni luogo ha le sue mesh unite: si nascondono quando sono lontane
  begin() { this.solid = new BoxBatch(); this.glass = new BoxBatch(); }
  end(x, z, r) {
    const meshes = [];
    if (this.solid.pos.length) meshes.push(this.solid.build(this.matSolid));
    if (this.glass.pos.length) { const g = this.glass.build(this.matGlass); g.castShadow = false; g.renderOrder = 3; meshes.push(g); }
    for (const m of meshes) this.scene.add(m);
    this.batches.push({ meshes, x, z, r });
  }

  box(x0, y0, z0, x1, y1, z1, color, kind = 'solid') {
    if (x1 - x0 < 0.01 || y1 - y0 < 0.01 || z1 - z0 < 0.01) return null;
    (kind === 'glass' ? this.glass : this.solid).add(x0, y0, z0, x1, y1, z1, kind === 'glass' ? 0x9fd3ef : color);
    if (kind === 'deco') return null;
    return this.col.add({ min: { x: x0, y: y0, z: z0 }, max: { x: x1, y: y1, z: z1 }, kind });
  }

  ramp(x0, y0, z0, x1, y1, z1, dir, color) {
    const b = { min: { x: x0, y: y0, z: z0 }, max: { x: x1, y: y1, z: z1 }, kind: 'ramp', ramp: { dir } };
    this.solid.ramp(b, color);
    return this.col.add(b);
  }

  // Muro lungo X (da x0 a x1, spessore in z da z0 a z0+WALL) con aperture {a, w, y0, y1, glass}
  wallX(x0, x1, z0, yb, H, ops, color) {
    let cur = x0;
    for (const o of ops.sort((a, b) => a.a - b.a)) {
      this.box(cur, yb, z0, x0 + o.a, yb + H, z0 + WALL, color);
      if (o.y0 > 0) this.box(x0 + o.a, yb, z0, x0 + o.a + o.w, yb + o.y0, z0 + WALL, color);
      if (o.y1 < H) this.box(x0 + o.a, yb + o.y1, z0, x0 + o.a + o.w, yb + H, z0 + WALL, color);
      if (o.glass) this.box(x0 + o.a, yb + o.y0, z0 + WALL * 0.4, x0 + o.a + o.w, yb + o.y1, z0 + WALL * 0.6, 0, 'glass');
      cur = x0 + o.a + o.w;
    }
    this.box(cur, yb, z0, x1, yb + H, z0 + WALL, color);
  }
  wallZ(z0, z1, x0, yb, H, ops, color) {
    let cur = z0;
    for (const o of ops.sort((a, b) => a.a - b.a)) {
      this.box(x0, yb, cur, x0 + WALL, yb + H, z0 + o.a, color);
      if (o.y0 > 0) this.box(x0, yb, z0 + o.a, x0 + WALL, yb + o.y0, z0 + o.a + o.w, color);
      if (o.y1 < H) this.box(x0, yb + o.y1, z0 + o.a, x0 + WALL, yb + H, z0 + o.a + o.w, color);
      if (o.glass) this.box(x0 + WALL * 0.4, yb + o.y0, z0 + o.a, x0 + WALL * 0.6, yb + o.y1, z0 + o.a + o.w, 0, 'glass');
      cur = z0 + o.a + o.w;
    }
    this.box(x0, yb, cur, x0 + WALL, yb + H, z1, color);
  }

  openings(len, door, r) {
    const ops = [];
    if (door) ops.push({ a: len / 2 - 0.75, w: 1.5, y0: 0, y1: 2.4 });
    const nWin = Math.floor((len - 2) / 3.2);
    for (let i = 0; i < nWin; i++) {
      const a = 1 + i * 3.2 + 0.6;
      if (door && Math.abs(a + 0.7 - len / 2) < 1.9) continue;
      if (a + 1.4 > len - 0.8) continue;
      if (r() < 0.8) ops.push({ a, w: 1.4, y0: 1.0, y1: 2.3, glass: r() < 0.5 });
    }
    return ops;
  }

  // Casa percorribile: 1 o 2 piani, porta, finestre, rampa interna per il piano di sopra
  house(x0, z0, w, d, yb, floors, door, r, opt = {}) {
    const color = opt.color || pick(r, WALL_COLORS), roof = opt.roof || pick(r, ROOF_COLORS);
    const x1 = x0 + w, z1 = z0 + d;
    const H = opt.H || STORY;
    this.box(x0 - 0.1, yb - 1.5, z0 - 0.1, x1 + 0.1, yb + 0.15, z1 + 0.1, 0x9a9184); // fondamenta/pavimento
    const fl = yb + 0.15;
    if (floors > 1 && door === 2) door = 3; // la rampa è lungo il muro ovest
    const mid = { x: x0 + w / 2, z: z0 + d / 2 };
    const dpos = [
      { out: { x: mid.x, z: z0 - 1.3 }, in: { x: mid.x, z: z0 + 1.3 } },
      { out: { x: mid.x, z: z1 + 1.3 }, in: { x: mid.x, z: z1 - 1.3 } },
      { out: { x: x0 - 1.3, z: mid.z }, in: { x: x0 + 1.3, z: mid.z } },
      { out: { x: x1 + 1.3, z: mid.z }, in: { x: x1 - 1.3, z: mid.z } },
    ][door];
    const rampX = x0 + WALL + 0.8, rz0 = z0 + WALL + 0.5, rz1 = rz0 + 4.2;
    const house = { x0, z0, x1, z1, y: fl, H, door: dpos,
      ramp: floors > 1 ? { bottom: { x: rampX, z: rz0 - 0.8, y: fl }, top: { x: rampX, z: rz1 + 0.7, y: fl + H } } : null };
    this.houses.push(house);
    const lx0 = floors > 1 ? x0 + 2.4 : x0 + 1.2;
    for (let f = 0; f < floors; f++) {
      const y = fl + f * H;
      const dS = door === 0 && f === 0, dN = door === 1 && f === 0, dW = door === 2 && f === 0, dE = door === 3 && f === 0;
      this.wallX(x0, x1, z0, y, H, this.openings(w, dS, r), color);
      this.wallX(x0, x1, z1 - WALL, y, H, this.openings(w, dN, r), color);
      this.wallZ(z0 + WALL, z1 - WALL, x0, y, H, this.openings(d - 2 * WALL, dW, r), color);
      this.wallZ(z0 + WALL, z1 - WALL, x1 - WALL, y, H, this.openings(d - 2 * WALL, dE, r), color);
      // bottino su questo piano
      const nl = 1 + Math.floor(r() * (w * d > 70 ? 3 : 2));
      for (let i = 0; i < nl; i++) this.lootPoints.push({ x: lx0 + r() * (x1 - 1.2 - lx0), y: y + 0.02, z: z0 + 1.2 + r() * (d - 2.4), indoor: true, house, floor: f });
      if (r() < (opt.chest ?? 0.45)) this.chestPoints.push({ x: x1 - 1.1, y, z: z0 + 1.1 + r() * (d - 2.2), rot: -Math.PI / 2, house, floor: f });
    }
    // solai: con buco per la rampa
    for (let f = 1; f <= floors; f++) {
      const y = fl + f * H;
      if (f < floors) {
        // rampa lungo il muro ovest, sale verso +z
        const rx0 = x0 + WALL, rx1 = rx0 + 1.6, rz0 = z0 + WALL + 0.5, rz1 = rz0 + 4.2;
        this.ramp(rx0, fl + (f - 1) * H, rz0, rx1, y, rz1, 2, 0xb59a74);
        const hz0 = rz0 + 0.6, hz1 = rz1 + 0.05;
        this.box(x0, y - 0.22, z0, rx1 + 0.05, y, hz0, 0xcfc6b4);
        this.box(x0, y - 0.22, hz1, rx1 + 0.05, y, z1, 0xcfc6b4);
        this.box(rx1 + 0.05, y - 0.22, z0, x1, y, z1, 0xcfc6b4);
      } else {
        this.box(x0 - 0.3, y - 0.05, z0 - 0.3, x1 + 0.3, y + 0.3, z1 + 0.3, roof);
      }
    }
  }

  // Torre di guardia con rampa
  tower(x, z, yb, r) {
    const h = 5.5, s = 3.6;
    for (const [dx, dz] of [[0, 0], [s - 0.3, 0], [0, s - 0.3], [s - 0.3, s - 0.3]]) this.box(x + dx, yb - 1, z + dz, x + dx + 0.3, yb + h, z + dz + 0.3, 0x6e5a42);
    this.box(x - 0.2, yb + h, z - 0.2, x + s + 0.2, yb + h + 0.25, z + s + 0.2, 0x8a7054);
    // parapetto
    this.box(x - 0.2, yb + h + 0.25, z - 0.2, x + s + 0.2, yb + h + 1.2, z, 0x8a7054);
    this.box(x - 0.2, yb + h + 0.25, z + s, x + s + 0.2, yb + h + 1.2, z + s + 0.2, 0x8a7054);
    this.box(x + s, yb + h + 0.25, z, x + s + 0.2, yb + h + 1.2, z + s, 0x8a7054);
    this.ramp(x - 5.5, yb, z + 0.5, x - 0.2, yb + h + 0.25, z + 2.3, 0, 0x8a7054);
    this.lootPoints.push({ x: x + s / 2, y: yb + h + 0.27, z: z + s / 2 });
    void r;
  }

  container(x, z, yb, rot, color, stackY = 0) {
    // container 6.1 x 2.6 x 2.45 (rot: 0 = lungo X, 1 = lungo Z)
    const L = 6.1, W = 2.45, Hc = 2.6;
    const [sx, sz] = rot ? [W, L] : [L, W];
    const y = yb + stackY * Hc;
    this.col.add({ min: { x: x - sx / 2, y, z: z - sz / 2 }, max: { x: x + sx / 2, y: y + Hc, z: z + sz / 2 }, kind: 'solid' });
    this.containers.push({ x, y, z, rot, color });
  }

  buildContainers() {
    const src = this.A.container; src.updateMatrixWorld(true);
    const meshes = []; src.traverse(o => { if (o.isMesh) meshes.push(o); });
    const b = new THREE.Box3().setFromObject(src), s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
    const M0 = new THREE.Matrix4().makeScale(6.1 / s.x, 2.6 / s.y, 2.45 / s.z).multiply(new THREE.Matrix4().makeTranslation(-c.x, -b.min.y, -c.z));
    const n = this.containers.length; if (!n) return;
    for (const m of meshes) {
      const geo = m.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(M0, m.matrixWorld));
      const mat = m.material.clone(); mat.color = new THREE.Color(1, 1, 1);
      const im = new THREE.InstancedMesh(geo, mat, n);
      const M = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color();
      this.containers.forEach((k, i) => {
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), k.rot ? Math.PI / 2 : 0);
        M.compose(new THREE.Vector3(k.x, k.y, k.z), q, new THREE.Vector3(1, 1, 1));
        im.setMatrixAt(i, M); im.setColorAt(i, col.set(k.color));
      });
      im.castShadow = im.receiveShadow = true;
      im.computeBoundingSphere();
      this.scene.add(im);
    }
  }

  placeInstance(variant, x, y, z, scale, rotY, sx = 1) {
    let l = this.instances.get(variant); if (!l) { l = []; this.instances.set(variant, l); }
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY), new THREE.Vector3(scale * sx, scale, scale * sx));
    l.push(m);
  }

  flushInstances() {
    for (const [v, list] of this.instances) {
      for (const p of v.parts) {
        const im = new THREE.InstancedMesh(p.geo, p.mat, list.length);
        list.forEach((m, i) => im.setMatrixAt(i, m));
        im.castShadow = true; im.receiveShadow = true;
        im.computeBoundingSphere();
        this.scene.add(im);
      }
    }
  }

  // direzione verso l'acqua (0:+x 1:-x 2:+z 3:-z) e la distanza a cui il terreno scende sotto 0
  seaward(p) {
    const T = this.terrain, dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    let best = 0, bd = Infinity;
    dirs.forEach(([dx, dz], i) => {
      for (let d = 10; d < 400; d += 6) if (T.height(p.x + dx * d, p.z + dz * d) < 0.3) { if (d < bd) { bd = d; best = i; } break; }
    });
    return { dir: dirs[best], dist: bd };
  }

  buildPOI(p) {
    const r = rng(Math.floor(Math.abs(p.x * 31 + p.z * 17)) >>> 0), y = p.h;
    const fn = this['poi_' + p.type];
    if (fn) fn.call(this, p, r, y);
  }

  // isolati su una griglia
  poi_town(p, r, y) {
    const step = 19, n = Math.floor(p.r * 2 / step);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const cx = p.x - p.r + step * (i + 0.5), cz = p.z - p.r + step * (j + 0.5);
      if (Math.hypot(cx - p.x, cz - p.z) > p.r - 8) continue;
      if (r() < 0.15) { this.lootPoints.push({ x: cx, y: y + 0.02, z: cz }); continue; }
      const w = 8 + Math.floor(r() * 4), d = 8 + Math.floor(r() * 3);
      this.house(cx - w / 2, cz - d / 2, w, d, y, r() < 0.45 ? 2 : 1, Math.floor(r() * 4), r);
    }
    for (let i = 0; i <= n; i++) {
      const o = -p.r + step * i;
      this.box(p.x + o - 1.6, y, p.z - p.r, p.x + o + 1.6, y + 0.04, p.z + p.r, 0x55585c, 'deco');
      this.box(p.x - p.r, y, p.z + o - 1.6, p.x + p.r, y + 0.04, p.z + o + 1.6, 0x55585c, 'deco');
    }
    this.vehicleSpots.push({ type: 'jeep', x: p.x + p.r * 0.6, z: p.z, rot: 0 });
  }

  // villaggio sul lago: case sparse, pontili verso l'acqua
  poi_village(p, r, y) {
    for (let k = 0; k < 11; k++) {
      const a = k / 11 * Math.PI * 2 + r() * 0.3, d = 22 + r() * (p.r - 34);
      const cx = p.x + Math.cos(a) * d, cz = p.z + Math.sin(a) * d;
      if (!this.freeSpot(cx, cz, 7)) continue;
      const w = 7 + Math.floor(r() * 4), dd = 7 + Math.floor(r() * 3);
      this.house(cx - w / 2, cz - dd / 2, w, dd, y, r() < 0.4 ? 2 : 1, Math.floor(r() * 4), r, { color: pick(r, [0xe9d8b4, 0xd9b38c, 0xf0e6d2, 0xb7c9a8]) });
    }
    // chiesetta con campanile
    this.house(p.x - 6, p.z - 5, 12, 10, y, 1, 0, r, { color: 0xf3ede0, roof: 0x8f3f2f, H: 5.5, chest: 1 });
    this.box(p.x + 6, y, p.z - 5, p.x + 9.5, y + 15, p.z - 1.5, 0xf3ede0);
    this.box(p.x + 5.7, y + 15, p.z - 5.3, p.x + 9.8, y + 16.2, p.z - 1.2, 0x8f3f2f);
    // pontili verso il lago
    const L = MAP.lake, lx = L.shape.reduce((s, q) => s + q[0], 0) / L.shape.length, lz = L.shape.reduce((s, q) => s + q[1], 0) / L.shape.length;
    const ax = Math.abs(lx - p.x) > Math.abs(lz - p.z);
    const sx = Math.sign(lx - p.x), sz = Math.sign(lz - p.z);
    for (let k = -1; k <= 1; k++) {
      // parte dalla riva: cerca dove il terreno scende sotto il livello del lago
      let d = 0;
      for (d = 0; d < 200; d += 2) { const x = p.x + (ax ? sx * d : k * 14), z = p.z + (ax ? k * 14 : sz * d); if (this.terrain.height(x, z) < L.level - 0.2) break; }
      const x0 = p.x + (ax ? sx * (d - 6) : k * 14), z0 = p.z + (ax ? k * 14 : sz * (d - 6));
      const x1 = x0 + (ax ? sx * 24 : 0), z1 = z0 + (ax ? 0 : sz * 24);
      this.box(Math.min(x0, x1) - (ax ? 0 : 1.5), L.level + 0.4, Math.min(z0, z1) - (ax ? 1.5 : 0), Math.max(x0, x1) + (ax ? 0 : 1.5), L.level + 0.7, Math.max(z0, z1) + (ax ? 1.5 : 0), 0x7a5c3e);
      if (k === 0) this.vehicleSpots.push({ type: 'boat', x: x1 + (ax ? sx * 4 : 4), z: z1 + (ax ? 4 : sz * 4), rot: 0 });
      this.lootPoints.push({ x: x1, y: L.level + 0.72, z: z1 });
    }
    this.vehicleSpots.push({ type: 'jeep', x: p.x - p.r * 0.5, z: p.z + 8, rot: 1.2 });
  }

  // città: grattacieli (pieni) e palazzi percorribili, strade asfaltate, piazze
  poi_city(p, r, y) {
    const step = 32, n = Math.floor(p.r * 2 / step);
    const glassCols = [0x9fd3ef, 0x86b9d6, 0xb4d8e8, 0x7fa9c4];
    const bodyCols = [0xd7d3cc, 0xbfc4c9, 0xa9b0b8, 0xe2d6c2, 0x8f99a3, 0xc9b9a3];
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const cx = p.x - p.r + step * (i + 0.5), cz = p.z - p.r + step * (j + 0.5);
      const dc = Math.hypot(cx - p.x, cz - p.z);
      if (dc > p.r - 12) continue;
      const k = r();
      if (dc < 30 && k < 0.5) {
        // piazza con fontana
        this.box(cx - 3, y, cz - 3, cx + 3, y + 0.8, cz + 3, 0xcfc8bb);
        this.box(cx - 0.6, y + 0.8, cz - 0.6, cx + 0.6, y + 3, cz + 0.6, 0xbfb8aa);
        for (let q = 0; q < 4; q++) this.lootPoints.push({ x: cx + (q % 2 ? 7 : -7), y: y + 0.02, z: cz + (q < 2 ? 7 : -7) });
        this.chestPoints.push({ x: cx + 5, y, z: cz, rot: 0 });
      } else if (k < 0.42 && dc < p.r - 30) {
        // grattacielo: corpo pieno con fasce di vetro e un tetto raggiungibile solo costruendo
        const w = 14 + Math.floor(r() * 8), d = 14 + Math.floor(r() * 8), H = 26 + Math.floor(r() * (dc < 70 ? 60 : 30));
        const x0 = cx - w / 2, z0 = cz - d / 2, c = pick(r, bodyCols), gc = pick(r, glassCols);
        this.box(x0, y - 1, z0, x0 + w, y + H, z0 + d, c);
        for (let f = 3; f < H - 2; f += 3.6) {
          this.box(x0 - 0.12, y + f, z0 + 1, x0, y + f + 2, z0 + d - 1, gc, 'deco');
          this.box(x0 + w, y + f, z0 + 1, x0 + w + 0.12, y + f + 2, z0 + d - 1, gc, 'deco');
          this.box(x0 + 1, y + f, z0 - 0.12, x0 + w - 1, y + f + 2, z0, gc, 'deco');
          this.box(x0 + 1, y + f, z0 + d, x0 + w - 1, y + f + 2, z0 + d + 0.12, gc, 'deco');
        }
        this.box(x0 + 2, y + H, z0 + 2, x0 + 6, y + H + 3, z0 + 6, 0x7b8188);
        if (r() < 0.5) this.box(cx - 0.2, y + H, cz - 0.2, cx + 0.2, y + H + 10, cz + 0.2, 0xd0d0d0, 'deco');
        // ingresso: atrio a piano terra con bottino
        this.lootPoints.push({ x: x0 - 2, y: y + 0.02, z: cz });
      } else {
        // palazzo percorribile 2-4 piani
        const w = 12 + Math.floor(r() * 5), d = 10 + Math.floor(r() * 4);
        this.house(cx - w / 2, cz - d / 2, w, d, y, 2 + Math.floor(r() * 3), Math.floor(r() * 4), r, { color: pick(r, bodyCols), roof: 0x5d6166, chest: 0.5 });
      }
    }
    for (let i = 0; i <= n; i++) {
      const o = -p.r + step * i;
      this.box(p.x + o - 3.5, y, p.z - p.r, p.x + o + 3.5, y + 0.05, p.z + p.r, 0x45484c, 'deco');
      this.box(p.x - p.r, y, p.z + o - 3.5, p.x + p.r, y + 0.05, p.z + o + 3.5, 0x45484c, 'deco');
    }
    // auto abbandonate (ostacoli) e jeep
    for (let k = 0; k < 14; k++) {
      const i = Math.floor(r() * (n + 1)), along = (r() - 0.5) * p.r * 1.6, o = -p.r + step * i;
      const xz = r() < 0.5 ? [p.x + o + 1.6, p.z + along, 0] : [p.x + along, p.z + o + 1.6, 1];
      if (!this.freeSpot(xz[0], xz[1], 3)) continue;
      const [sx, sz] = xz[2] ? [4.2, 1.9] : [1.9, 4.2];
      const c = pick(r, [0xb03a2e, 0x2e6fb0, 0xe0e0e0, 0x303030, 0xd8b23a]);
      this.box(xz[0] - sx / 2, y + 0.3, xz[1] - sz / 2, xz[0] + sx / 2, y + 1.1, xz[1] + sz / 2, c);
      this.box(xz[0] - sx / 2 + 0.4, y + 1.1, xz[1] - sz / 2 + 0.4, xz[0] + sx / 2 - 0.4, y + 1.7, xz[1] + sz / 2 - 0.4, 0x3a4652);
    }
    this.vehicleSpots.push({ type: 'jeep', x: p.x + 3, z: p.z - p.r + 20, rot: 0 }, { type: 'jeep', x: p.x - p.r + 25, z: p.z + 3, rot: 1.57 });
  }

  // aeroporto: pista, hangar, torre di controllo, aereo parcheggiato
  poi_airport(p, r, y) {
    const R = MAP.runway, ax = R.a[0], az = R.a[1], bx = R.b[0], bz = R.b[1];
    const L = Math.hypot(bx - ax, bz - az), ang = Math.atan2(bz - az, bx - ax);
    const run = new THREE.Mesh(new THREE.PlaneGeometry(L + 60, 46), new THREE.MeshLambertMaterial({ color: 0x3d4045 }));
    run.rotation.set(-Math.PI / 2, 0, -ang); run.position.set((ax + bx) / 2, R.y + 0.06, (az + bz) / 2); run.receiveShadow = true;
    this.scene.add(run);
    // strisce
    const sg = new THREE.PlaneGeometry(14, 1.2), sm = new THREE.MeshBasicMaterial({ color: 0xe8e8e0 });
    const stripes = new THREE.InstancedMesh(sg, sm, Math.floor(L / 30));
    const M = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, -ang, 'YXZ'));
    for (let k = 0; k < stripes.count; k++) { const t = (k + 0.5) / stripes.count; M.compose(new THREE.Vector3(ax + (bx - ax) * t, R.y + 0.09, az + (bz - az) * t), q, new THREE.Vector3(1, 1, 1)); stripes.setMatrixAt(k, M); }
    this.scene.add(stripes);
    const dx = Math.cos(ang), dz = Math.sin(ang), px = -dz, pz = dx;   // perpendicolare (verso sud)
    const at = (a, b) => ({ x: p.x + dx * a + px * b, z: p.z + dz * a + pz * b });
    // hangar
    for (const [a, b] of [[-55, 62], [5, 66]]) {
      const c = at(a, b);
      this.hall(c.x, c.z, 30, 22, y, 9, r, 0xb8bec4, 0x6b7177);
    }
    // torre di controllo (percorribile) con cabina di vetro
    const t = at(60, 58);
    this.house(t.x - 4, t.z - 4, 8, 8, y, 4, 0, r, { color: 0xe6e6e0, roof: 0x5d6166, chest: 0.6 });
    this.box(t.x - 4.5, y + 0.15 + 4 * STORY, t.z - 4.5, t.x + 4.5, y + 0.15 + 4 * STORY + 2.6, t.z + 4.5, 0, 'glass');
    // aereo parcheggiato
    const pl = this.makePlaneMesh ? this.makePlaneMesh() : null;
    if (pl) { const c = at(-20, 34); pl.position.set(c.x, y + 2.4, c.z); pl.rotation.y = -ang + Math.PI / 2; pl.scale.setScalar(0.55); this.scene.add(pl);
      this.col.add({ min: { x: c.x - 3, y, z: c.z - 3 }, max: { x: c.x + 3, y: y + 4, z: c.z + 3 }, kind: 'solid' }); }
    const cols = [0xffffff, 0xffc8b8, 0xbcd4ff];
    for (let k = 0; k < 6; k++) { const c = at(30 + (k % 3) * 7, 95 + Math.floor(k / 3) * 3); this.container(c.x, c.z, y, 0, pick(r, cols)); }
    for (let k = 0; k < 8; k++) { const c = at(-80 + k * 22, 25); this.lootPoints.push({ x: c.x, y: y + 0.02, z: c.z }); }
    const v = at(-10, 48); this.vehicleSpots.push({ type: 'jeep', x: v.x, z: v.z, rot: -ang });
    const v2 = at(40, 45); this.vehicleSpots.push({ type: 'jeep', x: v2.x, z: v2.z, rot: -ang + 1 });
  }

  // capannone grande con soppalco (riusato da aeroporto e deposito)
  hall(cx, cz, w, d, y, Hh, r, wall = 0x9fa7ad, roof = 0x5d6166) {
    const x0 = cx - w / 2, z0 = cz - d / 2;
    this.box(x0 - 0.1, y - 1.5, z0 - 0.1, x0 + w + 0.1, y + 0.15, z0 + d + 0.1, 0x8a8a8a);
    this.wallX(x0, x0 + w, z0, y + 0.15, Hh, [{ a: w * 0.2, w: 6, y0: 0, y1: 5 }, { a: w * 0.65, w: 6, y0: 0, y1: 5 }], wall);
    this.wallX(x0, x0 + w, z0 + d - WALL, y + 0.15, Hh, [{ a: w / 2 - 3, w: 6, y0: 0, y1: 5 }], wall);
    this.wallZ(z0 + WALL, z0 + d - WALL, x0, y + 0.15, Hh, [{ a: d / 2 - 2.5, w: 5, y0: 0, y1: 4 }], wall);
    this.wallZ(z0 + WALL, z0 + d - WALL, x0 + w - WALL, y + 0.15, Hh, [{ a: 3, w: 2, y0: 4.5, y1: 6.5, glass: true }, { a: d - 6, w: 2, y0: 4.5, y1: 6.5, glass: true }], wall);
    this.box(x0 - 0.4, y + Hh + 0.15, z0 - 0.4, x0 + w + 0.4, y + Hh + 0.5, z0 + d + 0.4, roof);
    this.box(x0 + 0.25, y + 4, z0 + d - 7, x0 + w - 0.25, y + 4.25, z0 + d - 0.25, 0x6f7377);
    this.ramp(x0 + 2, y + 0.15, z0 + d - 13.5, x0 + 4.5, y + 4.25, z0 + d - 7, 2, 0x6f7377);
    for (let i = 0; i < 4; i++) this.lootPoints.push({ x: x0 + 6 + i * (w - 10) / 3, y: y + 4.27, z: z0 + d - 3.5, indoor: true });
    for (let i = 0; i < 4; i++) this.lootPoints.push({ x: x0 + 6 + i * (w - 10) / 3, y: y + 0.17, z: z0 + 6 + r() * 4, indoor: true });
    this.chestPoints.push({ x: x0 + w - 3, y: y + 0.15, z: z0 + 3, rot: Math.PI });
    for (let i = 0; i < 5; i++) { const bx = x0 + 8 + r() * (w - 14), bz = z0 + 2 + r() * 5; this.box(bx, y + 0.15, bz, bx + 1.4, y + 1.55, bz + 1.4, 0x9c7b4f); }
  }

  poi_industrial(p, r, y) {
    this.hall(p.x, p.z, 36, 24, y, 8, r);
    const cols = [0xffffff, 0xffc8b8, 0xbcd4ff];
    for (let i = 0; i < 10; i++) this.container(p.x - 40 + (i % 5) * 7, p.z + 22 + Math.floor(i / 5) * 6 + r() * 3, y, 0, pick(r, cols));
    this.house(p.x + 24, p.z + 18, 9, 8, y, 2, 2, r);
    this.tower(p.x - 45, p.z - 30, y, r);
    // silos
    for (let k = 0; k < 3; k++) {
      const sx = p.x + 30 + k * 7, sz = p.z - 28;
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 16, 16), new THREE.MeshLambertMaterial({ color: 0xc9ccd0 }));
      cyl.position.set(sx, y + 8, sz); cyl.castShadow = cyl.receiveShadow = true; this.scene.add(cyl);
      this.col.add({ min: { x: sx - 2.6, y: y - 1, z: sz - 2.6 }, max: { x: sx + 2.6, y: y + 16, z: sz + 2.6 }, kind: 'solid' });
    }
    this.vehicleSpots.push({ type: 'jeep', x: p.x - 10, z: p.z - 22, rot: 0 });
  }

  poi_port(p, r, y) {
    const cols = [0xffffff, 0xffc8b8, 0xbcd4ff, 0xc8f0c0, 0xffe0a0, 0xe0c8ff];
    for (let i = 0; i < 30; i++) {
      const x = p.x - 40 + Math.floor(r() * 10) * 7.2, z = p.z - 40 + Math.floor(r() * 12) * 3.1;
      if (!this.freeSpot(x, z, 1.5)) {
        if (r() < 0.5) { const yy = this.col.ground(x, z, y + 10, 0.3); if (yy < y + 4) this.container(x, z, yy, 0, pick(r, cols)); }
        continue;
      }
      this.container(x, z, y, 0, pick(r, cols));
    }
    this.hall(p.x + 38, p.z + 30, 28, 18, y, 7, r, 0xb8a68f, 0x6b4a3a);
    for (let k = 0; k < 3; k++) this.house(p.x - 50 + k * 13, p.z + 30, 10, 9, y, k === 0 ? 2 : 1, 1, r, { color: 0xb8a68f });
    // moli verso il mare e gru
    const s = this.seaward(p), [dx, dz] = s.dir, start = Math.max(10, s.dist - 18);
    for (let k = -1; k <= 1; k++) {
      const o = k * 22, L = 60;
      const x0 = p.x + dx * start + (dz !== 0 ? o : 0), z0 = p.z + dz * start + (dx !== 0 ? o : 0);
      const x1 = x0 + dx * L, z1 = z0 + dz * L;
      this.box(Math.min(x0, x1) - (dx ? 0 : 2.5), y - 0.3, Math.min(z0, z1) - (dz ? 0 : 2.5), Math.max(x0, x1) + (dx ? 0 : 2.5), y + 0.1, Math.max(z0, z1) + (dz ? 0 : 2.5), 0x7a6a58);
      this.lootPoints.push({ x: x0 + dx * 45, y: y + 0.12, z: z0 + dz * 45 });
      if (k === 0) {
        this.vehicleSpots.push({ type: 'boat', x: x1 + (dz ? 6 : 0), z: z1 + (dx ? 6 : 0), rot: Math.atan2(dx, dz) });
        this.vehicleSpots.push({ type: 'boat', x: x0 + dx * 30 + (dz ? -6 : 0), z: z0 + dz * 30 + (dx ? -6 : 0), rot: Math.atan2(dx, dz) });
      }
      // gru
      if (k !== 0) {
        const gx = x0 + dx * 15, gz = z0 + dz * 15;
        this.box(gx - 0.6, y, gz - 0.6, gx + 0.6, y + 22, gz + 0.6, 0xd9a520);
        this.box(gx - 0.5 + Math.min(0, dx * 18), y + 21, gz - 0.5 + Math.min(0, dz * 18), gx + 0.5 + Math.max(0, dx * 18), y + 22.4, gz + 0.5 + Math.max(0, dz * 18), 0xd9a520, 'deco');
      }
    }
    this.chestPoints.push({ x: p.x - 10, y, z: p.z, rot: 0 });
    this.vehicleSpots.push({ type: 'jeep', x: p.x, z: p.z + 12, rot: 0.4 });
  }

  // base militare sull'altopiano con radar che gira
  poi_military(p, r, y) {
    const R = 40, hW = 2.6;
    this.wallX(p.x - R, p.x + R, p.z - R, y, hW, [{ a: R - 4, w: 8, y0: 0, y1: hW }], 0x7d7b62);
    this.wallX(p.x - R, p.x + R, p.z + R, y, hW, [{ a: R - 4, w: 8, y0: 0, y1: hW }], 0x7d7b62);
    this.wallZ(p.z - R, p.z + R, p.x - R, y, hW, [{ a: R - 4, w: 8, y0: 0, y1: hW }], 0x7d7b62);
    this.wallZ(p.z - R, p.z + R, p.x + R, y, hW, [{ a: R - 4, w: 8, y0: 0, y1: hW }], 0x7d7b62);
    for (let k = 0; k < 3; k++) this.house(p.x - 30 + k * 15, p.z - 30, 11, 8, y, 1, 1, r, { color: 0x6b7350, roof: 0x3e4a3c, chest: 0.7 });
    this.house(p.x + 12, p.z + 10, 12, 10, y, 2, 2, r, { color: 0x6b7350, roof: 0x3e4a3c });
    this.tower(p.x - R + 2, p.z + R - 6, y, r); this.tower(p.x + R - 6, p.z - R + 2, y, r);
    const cols = [0xc8d8a8, 0xe0e0c0];
    for (let i = 0; i < 6; i++) this.container(p.x - 22 + (i % 3) * 8, p.z + 20 + Math.floor(i / 3) * 6, y, 0, pick(r, cols));
    for (let i = 0; i < 10; i++) { const a = r() * 6.28, d = 12 + r() * 16; const cx = p.x + Math.cos(a) * d, cz = p.z + Math.sin(a) * d; if (this.freeSpot(cx, cz, 2.5)) this.box(cx - 1.6, y, cz - 0.4, cx + 1.6, y + 1.1, cz + 0.4, 0xb5a77a); }
    // eliporto
    this.box(p.x + 14, y, p.z - 22, p.x + 30, y + 0.08, p.z - 6, 0x5a5f55, 'deco');
    this.box(p.x + 21, y + 0.08, p.z - 18, p.x + 23, y + 0.12, p.z - 10, 0xf0f0f0, 'deco');
    // radar: torre a traliccio + parabola che ruota
    const rx = p.x - 18, rz = p.z + 2, rh = 16;
    for (const [ox, oz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) this.box(rx + ox - 0.3, y, rz + oz - 0.3, rx + ox + 0.3, y + rh, rz + oz + 0.3, 0x8d9096);
    this.box(rx - 2.6, y + rh, rz - 2.6, rx + 2.6, y + rh + 0.4, rz + 2.6, 0x6f7377);
    this.ramp(rx - 9, y, rz - 1, rx - 2.6, y + 5, rz + 1, 0, 0x6f7377);
    this.lootPoints.push({ x: rx, y: y + rh + 0.42, z: rz });
    const dish = new THREE.Group();
    const dm = new THREE.MeshLambertMaterial({ color: 0xe8ecef, side: THREE.DoubleSide });
    const bowl = new THREE.Mesh(new THREE.SphereGeometry(5, 20, 10, 0, Math.PI * 2, 0, 0.9), dm);
    bowl.rotation.x = -Math.PI / 2 - 0.5; bowl.position.set(0, 3.4, 1.5); dish.add(bowl);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.6, 3.4, 8), dm); mast.position.y = 1.7; dish.add(mast);
    dish.position.set(rx, y + rh + 0.4, rz); dish.traverse(o => { if (o.isMesh) o.castShadow = true; });
    this.scene.add(dish); this.animated.push(dt => { dish.rotation.y += dt * 0.7; });
    this.chestPoints.push({ x: p.x - 4, y, z: p.z - 4, rot: 0 });
    this.vehicleSpots.push({ type: 'jeep', x: p.x + 5, z: p.z + R - 8, rot: 0 }, { type: 'jeep', x: p.x - 8, z: p.z + R - 8, rot: 0 });
  }

  // rocca: mura in rovina con torri, mastio percorribile
  poi_castle(p, r, y) {
    const R = 30, H = 7, stone = 0x8e8a80, dark = 0x76736b;
    const ruin = (len) => {   // aperture casuali = crolli
      const ops = [];
      for (let a = 4; a < len - 6; a += 9) if (r() < 0.45) { const top = 1.5 + r() * 3; ops.push({ a, w: 3 + r() * 3, y0: top, y1: H + 0.5 }); }
      ops.push({ a: len / 2 - 2, w: 4, y0: 0, y1: 4.2 });
      return ops;
    };
    this.wallX(p.x - R, p.x + R, p.z - R, y, H, ruin(2 * R), stone);
    this.wallX(p.x - R, p.x + R, p.z + R, y, H, ruin(2 * R), stone);
    this.wallZ(p.z - R, p.z + R, p.x - R, y, H, ruin(2 * R), stone);
    this.wallZ(p.z - R, p.z + R, p.x + R, y, H, ruin(2 * R), stone);
    // camminamento: rampe sulle mura
    this.ramp(p.x - R + 0.3, y, p.z - 6, p.x - R + 2.3, y + H, p.z + 8, 2, dark);
    this.box(p.x - R + 0.25, y + H - 0.3, p.z + 8, p.x - R + 2.3, y + H, p.z + R - 0.3, dark);
    // torri agli angoli
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const tx = p.x + sx * R, tz = p.z + sz * R, th = 11 + r() * 4;
      this.box(tx - 3.5, y - 1, tz - 3.5, tx + 3.5, y + th, tz + 3.5, stone);
      for (let k = 0; k < 4; k++) this.box(tx - 3.7 + k * 2, y + th, tz - 3.7, tx - 2.7 + k * 2, y + th + 1, tz - 2.9, dark);
    }
    // merli
    for (let a = -R; a < R; a += 2.2) {
      this.box(p.x + a, y + H, p.z - R, p.x + a + 1, y + H + 0.9, p.z - R + WALL, dark, 'deco');
      this.box(p.x + a, y + H, p.z + R - WALL, p.x + a + 1, y + H + 0.9, p.z + R, dark, 'deco');
    }
    // mastio a 3 piani
    this.house(p.x - 7, p.z - 7, 14, 14, y, 3, 0, r, { color: stone, roof: dark, chest: 0.9 });
    for (let k = 0; k < 6; k++) this.lootPoints.push({ x: p.x - 20 + r() * 40, y: y + 0.02, z: p.z - 20 + r() * 40 });
    this.vehicleSpots.push({ type: 'jeep', x: p.x, z: p.z + R + 12, rot: 0 });
  }

  poi_farm(p, r, y) {
    this.house(p.x - 8, p.z - 6, 16, 12, y, 1, 0, r, { color: 0x9b3b2e, roof: 0x4f5660, H: 6, chest: 1 });
    this.house(p.x + 16, p.z + 10, 9, 8, y, 2, 2, r);
    this.house(p.x - 26, p.z + 16, 8, 8, y, 1, 3, r);
    this.house(p.x + 30, p.z - 30, 10, 8, y, 1, 1, r, { color: 0xe9d8b4 });
    for (let i = 0; i < 18; i++) { const cx = p.x - 60 + r() * 120, cz = p.z - 60 + r() * 120; if (this.freeSpot(cx, cz, 1.6)) this.box(cx - 0.8, y, cz - 0.6, cx + 0.8, y + 1.2, cz + 0.6, 0xd8c060); }
    for (let i = 0; i < 16; i++) this.box(p.x - 40 + i * 5, y, p.z + 30, p.x - 35.2 + i * 5, y + 1, p.z + 30.15, 0x8b6b4a);
    const mx = p.x + 25, mz = p.z - 22;
    this.box(mx - 2, y, mz - 2, mx + 2, y + 13, mz + 2, 0xe9e2d0);
    this.box(mx - 2.4, y + 13, mz - 2.4, mx + 2.4, y + 14, mz + 2.4, 0x8f3f2f);
    const blades = new THREE.Group();
    const bm = new THREE.MeshLambertMaterial({ color: 0xf2eee5 });
    for (let k = 0; k < 4; k++) { const bl = new THREE.Mesh(new THREE.BoxGeometry(0.9, 7, 0.1), bm); bl.position.y = 3.6; const piv = new THREE.Group(); piv.rotation.z = k * Math.PI / 2; piv.add(bl); blades.add(piv); bl.castShadow = true; }
    blades.position.set(mx, y + 11, mz - 2.2);
    this.scene.add(blades); this.animated.push(dt => { blades.rotation.z += dt * 0.6; });
    this.vehicleSpots.push({ type: 'jeep', x: p.x + 5, z: p.z + 14, rot: 0.3 });
  }

  poi_cabins(p, r, y) {
    for (let k = 0; k < 6; k++) {
      const a = k / 6 * Math.PI * 2 + r() * 0.4, d = 16 + r() * 12;
      const cx = p.x + Math.cos(a) * d, cz = p.z + Math.sin(a) * d;
      if (k % 2 === 0) this.house(cx - 4, cz - 3.5, 8, 7, y, 1, Math.floor(r() * 4), r, { color: 0x8a6440, roof: 0x4f3527 });
      else this.shanty(cx, cz, y, r);
    }
    this.tower(p.x - 3, p.z - 3, y, r);
  }

  // palude: capanne su palafitte collegate da passerelle
  poi_swamp(p, r, y) {
    const lift = 1.6;
    const huts = [];
    for (let k = 0; k < 7; k++) {
      const a = k / 7 * Math.PI * 2 + r() * 0.5, d = 14 + r() * (p.r - 24);
      const cx = p.x + Math.cos(a) * d, cz = p.z + Math.sin(a) * d;
      if (!this.freeSpot(cx, cz, 6)) continue;
      const gy = Math.max(this.terrain.height(cx, cz), this.terrain.waterLevel(cx, cz)), yb = gy + lift;
      for (const [ox, oz] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) this.box(cx + ox - 0.15, gy - 2, cz + oz - 0.15, cx + ox + 0.15, yb, cz + oz + 0.15, 0x5a4632);
      this.house(cx - 3.5, cz - 3.5, 7, 7, yb, 1, 0, r, { color: 0x7a6248, roof: 0x4a5a3a });
      this.ramp(cx - 1, gy - 0.3, cz - 3.5 - 4.5, cx + 1, yb + 0.15, cz - 3.5 - 1.3, 2, 0x6b5238);
      huts.push({ cx, cz });
    }
    for (let k = 0; k < 10; k++) this.lootPoints.push({ x: p.x - p.r * 0.6 + r() * p.r * 1.2, y: 0, z: p.z - p.r * 0.6 + r() * p.r * 1.2, drop: true });
    this.vehicleSpots.push({ type: 'boat', x: p.x - p.r * 0.7, z: p.z - p.r * 0.5, rot: 0 });
  }

  // resort sulla spiaggia: villette colorate, ombrelloni, piscina
  poi_resort(p, r, y) {
    const cols = [0xf6d6b8, 0xbfe3e8, 0xf2efe6, 0xf7c9c9, 0xe8f0c0];
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * Math.PI * 2, d = 26 + r() * 16;
      const cx = p.x + Math.cos(a) * d, cz = p.z + Math.sin(a) * d;
      if (!this.freeSpot(cx, cz, 6)) continue;
      this.house(cx - 4.5, cz - 4, 9, 8, y, r() < 0.3 ? 2 : 1, Math.floor(r() * 4), r, { color: pick(r, cols), roof: 0xd9d4c8 });
    }
    // piscina
    this.box(p.x - 9, y - 0.1, p.z - 5, p.x + 9, y + 0.15, p.z + 5, 0xe9e4d8, 'deco');
    this.box(p.x - 8, y + 0.15, p.z - 4, p.x + 8, y + 0.2, p.z + 4, 0x39b6d8, 'deco');
    const um = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: false });
    for (let k = 0; k < 10; k++) {
      const a = r() * 6.28, d = 12 + r() * 30, ux = p.x + Math.cos(a) * d, uz = p.z + Math.sin(a) * d;
      if (!this.freeSpot(ux, uz, 2)) continue;
      const uy = this.terrain.height(ux, uz);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 6), um); pole.position.set(ux, uy + 1.2, uz); this.scene.add(pole);
      const top = new THREE.Mesh(new THREE.ConeGeometry(1.6, 0.6, 8), new THREE.MeshLambertMaterial({ color: pick(r, [0xe74c3c, 0x3498db, 0xf1c40f, 0x2ecc71]) }));
      top.position.set(ux, uy + 2.5, uz); top.castShadow = true; this.scene.add(top);
      this.lootPoints.push({ x: ux + 1, y: uy + 0.02, z: uz });
    }
    this.chestPoints.push({ x: p.x + 11, y, z: p.z, rot: 0 });
    const s = this.seaward(p);
    this.vehicleSpots.push({ type: 'boat', x: p.x + s.dir[0] * (s.dist + 12), z: p.z + s.dir[1] * (s.dist + 12), rot: 0 });
  }

  // vetta: osservatorio con cupola e antenne
  poi_summit(p, r, y) {
    this.house(p.x - 6, p.z - 5, 12, 10, y, 2, 0, r, { color: 0xdfe3e6, roof: 0x5d6166, chest: 1 });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(5.5, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshPhongMaterial({ color: 0xf2f4f6, shininess: 60 }));
    dome.position.set(p.x + 14, y + 6, p.z); dome.castShadow = true; this.scene.add(dome);
    this.box(p.x + 8.5, y - 1, p.z - 5.5, p.x + 19.5, y + 6, p.z + 5.5, 0xdfe3e6);
    this.col.add({ min: { x: p.x + 9, y: y + 6, z: p.z - 5 }, max: { x: p.x + 19, y: y + 10.5, z: p.z + 5 }, kind: 'solid' });
    this.box(p.x - 10, y, p.z + 8, p.x - 9.5, y + 18, p.z + 8.5, 0xb0b4b8, 'deco');
    this.box(p.x - 14, y, p.z + 12, p.x - 13.6, y + 12, p.z + 12.4, 0xb0b4b8, 'deco');
    for (let k = 0; k < 5; k++) this.lootPoints.push({ x: p.x - 15 + r() * 30, y: 0, z: p.z - 15 + r() * 30, drop: true });
  }

  poi_quarry(p, r, y) {
    const A = this.A;
    for (let i = 0; i < 22; i++) {
      const a = r() * 6.28, d = 10 + r() * (p.r - 8);
      const cx = p.x + Math.cos(a) * d, cz = p.z + Math.sin(a) * d;
      if (!this.freeSpot(cx, cz, 4)) continue;
      const gy = this.terrain.height(cx, cz);
      const v = pick(r, A.boulders), sc = 2 + r() * 3;
      this.placeInstance(v, cx, gy - 0.3, cz, sc, r() * 6.28);
      const hw = v.width * sc * 0.32;
      this.col.add({ min: { x: cx - hw, y: gy - 1, z: cz - hw }, max: { x: cx + hw, y: gy + sc * 0.75, z: cz + hw }, kind: 'solid' });
    }
    const fy = this.terrain.height(p.x, p.z);
    this.house(p.x - 5, p.z - 5, 10, 8, fy, 2, 0, r, { color: 0xc9b48a });
    const cols = [0xffe0a0, 0xffffff];
    for (let i = 0; i < 4; i++) this.container(p.x - 20 + i * 3, p.z + 14, this.terrain.height(p.x - 20 + i * 3, p.z + 14), 1, pick(r, cols));
    this.tower(p.x + 14, p.z - 20, this.terrain.height(p.x + 14, p.z - 20), r);
    this.chestPoints.push({ x: p.x + 2, y: fy, z: p.z + 8, rot: 0 });
    this.vehicleSpots.push({ type: 'jeep', x: p.x + 20, z: p.z + 10, rot: 0 });
  }

  poi_lighthouse(p, r, y) {
    const tw = new THREE.Mesh(new THREE.CylinderGeometry(3, 4, 22, 16), new THREE.MeshLambertMaterial({ color: 0xf4f1ea }));
    tw.position.set(p.x, y + 11, p.z); tw.castShadow = tw.receiveShadow = true; this.scene.add(tw);
    for (let k = 0; k < 4; k++) { const st = new THREE.Mesh(new THREE.CylinderGeometry(3.05 + (3 - k) * 0.2, 3.05 + (4 - k) * 0.2, 2, 16), new THREE.MeshLambertMaterial({ color: 0xc0392b })); st.position.set(p.x, y + 3 + k * 5, p.z); this.scene.add(st); }
    const top = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 3, 12), new THREE.MeshPhongMaterial({ color: 0xffeeaa, emissive: 0x665522 }));
    top.position.set(p.x, y + 23.5, p.z); this.scene.add(top);
    this.col.add({ min: { x: p.x - 3, y: y - 1, z: p.z - 3 }, max: { x: p.x + 3, y: y + 25, z: p.z + 3 }, kind: 'solid' });
    this.house(p.x + 8, p.z - 6, 9, 8, y, 1, 2, r, { color: 0xf2efe6, chest: 1 });
    this.house(p.x - 18, p.z + 4, 8, 8, y, 2, 3, r);
    this.shanty(p.x + 6, p.z + 16, y, r);
    const s = this.seaward(p);
    this.vehicleSpots.push({ type: 'boat', x: p.x + s.dir[0] * (s.dist + 12), z: p.z + s.dir[1] * (s.dist + 12), rot: 0 });
  }

  // ponti: impalcato, parapetti, piloni; il piano è una "pedana" per le collisioni
  buildBridges() {
    const deckMat = new THREE.MeshLambertMaterial({ color: 0x8a8378 }), railMat = new THREE.MeshLambertMaterial({ color: 0x5c5f63 });
    for (const b of MAP.bridges) {
      const [ax, az] = b.a, [bx, bz] = b.b, L = Math.hypot(bx - ax, bz - az) + 8, ang = Math.atan2(bz - az, bx - ax), W = 8;
      const cx = (ax + bx) / 2, cz = (az + bz) / 2;
      const g = new THREE.Group(); g.position.set(cx, b.y, cz); g.rotation.y = -ang;
      const deck = new THREE.Mesh(new THREE.BoxGeometry(L, 0.7, W), deckMat); deck.position.y = -0.35; g.add(deck);
      for (const s of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(L, 0.9, 0.25), railMat); rail.position.set(0, 0.45, s * (W / 2 - 0.12)); g.add(rail);
      }
      const np = Math.max(2, Math.round(L / 18));
      for (let k = 0; k <= np; k++) {
        const t = k / np - 0.5, px = cx + Math.cos(ang) * t * L * 0.85, pz = cz + Math.sin(ang) * t * L * 0.85;
        const gy = this.terrain.height(px, pz), h = b.y - gy;
        if (h < 1) continue;
        const pil = new THREE.Mesh(new THREE.BoxGeometry(1.4, h + 2, W * 0.7), deckMat);
        pil.position.set(t * L * 0.85, -h / 2 - 1, 0); g.add(pil);
      }
      g.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
      this.scene.add(g);
      this.col.addDeck({ ax: ax - Math.cos(ang) * 4, az: az - Math.sin(ang) * 4, bx: bx + Math.cos(ang) * 4, bz: bz + Math.sin(ang) * 4, y: b.y, w: W });
    }
  }

  shanty(x, z, y, r) {
    const src = this.A.shanty;
    const g = src.clone(true);
    g.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(g), s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
    const k = 6.5 / s.y;
    const w = new THREE.Group(); g.position.set(-c.x, -b.min.y, -c.z); w.add(g); w.scale.setScalar(k);
    w.position.set(x, y, z); w.rotation.y = r() < 0.5 ? 0 : Math.PI;
    w.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
    this.scene.add(w);
    // corpo della baracca (senza scala esterna) come ostacolo
    const hx = s.x * k * 0.3, hz = s.z * k * 0.4;
    this.col.add({ min: { x: x - hx, y: y - 1, z: z - hz }, max: { x: x + hx, y: y + 6.5, z: z + hz }, kind: 'solid' });
    this.lootPoints.push({ x: x + hx + 1.5, y: y + 0.02, z });
  }

  // alberi (bosco fitto + sparsi), cespugli, massi: generati una volta, disegnati solo vicino
  scatterNature() {
    const T = this.terrain, A = this.A, half = T.half, S = {};
    const r = rng(99);
    const trees = this.trees = new Scatter(this.scene, half, A.trees, { radius: this.q.trees, shadow: true, wind: 0.012, step: 30 });
    const bushes = this.bushes = new Scatter(this.scene, half, A.bushes, { radius: this.q.bushes, wind: 0.05, step: 14 });
    const rockV = A.boulders.concat(A.rocks);
    const rocks = this.rocks = new Scatter(this.scene, half, rockV, { radius: this.q.rocks, step: 30 });
    const inPOI = (x, z, m) => POIS.some(p => Math.hypot(x - p.x, z - p.z) < p.r + m && p.type !== 'swamp');
    const C = 5.2;
    for (let j = 0; j < 2 * half / C; j++) for (let i = 0; i < 2 * half / C; i++) {
      const x = -half + (i + r()) * C, z = -half + (j + r()) * C;
      const h = T.height(x, z);
      if (h < 2.2) continue;
      if (h < T.waterLevel(x, z) + 0.6) continue;
      T.surface(x, z, S);
      const f = T.forest(x, z), tall = T.tallGrass(x, z);
      const ny = T.normalY(x, z);
      const k = r();
      // massi: sulle rocce e sparsi
      if (k < 0.004 + S.rock * 0.05 + S.snow * 0.01) {
        if (inPOI(x, z, 4) || S.road > 0.2) continue;
        const vi = Math.floor(r() * rockV.length), v = rockV[vi], sc = 0.8 + r() * r() * (S.rock > 0.3 ? 7 : 3.5);
        rocks.add(x, h - 0.15 * sc, z, sc, r() * 6.28, vi, S.snow > 0.5 ? 0xf0f4ff : 0xffffff);
        if (sc > 1.4) { const hw = v.width * sc * 0.3; this.col.add({ min: { x: x - hw, y: h - 1, z: z - hw }, max: { x: x + hw, y: h + sc * 0.6, z: z + hw }, kind: 'solid' }); }
        continue;
      }
      if (ny < 0.76 || S.rock > 0.35 || S.snow > 0.35 || S.road > 0.12 || S.sand > 0.4 || S.field > 0.2) continue;
      if (S.dirt > 0.45 && f < 0.3) continue;
      const pTree = f * 0.92 + 0.008 + Math.max(0, tall - 0.6) * 0.08;
      if (k < pTree + 0.004) {
        if (inPOI(x, z, f > 0.3 ? 2 : 10)) continue;
        if (!this.freeSpot(x, z, 1.2)) continue;
        const vi = Math.floor(r() * A.trees.length), sc = f > 0.3 ? 11 + r() * 9 : 7 + r() * 7;
        trees.add(x, h - 0.25, z, sc, r() * 6.28, vi);
        this.col.add({ min: { x: x - 0.4, y: h - 1, z: z - 0.4 }, max: { x: x + 0.4, y: h + sc * 0.7, z: z + 0.4 }, kind: 'tree' });
        // sottobosco
        if (r() < 0.5) bushes.add(x + (r() - 0.5) * 5, h - 0.1, z + (r() - 0.5) * 5, 1.1 + r() * 1.4, r() * 6.28, Math.floor(r() * A.bushes.length));
      } else if (k < pTree + 0.02) {
        if (inPOI(x, z, 2)) continue;
        bushes.add(x, h - 0.1, z, 1 + r() * 1.3, r() * 6.28, Math.floor(r() * A.bushes.length));
      }
    }
    trees.finish(Math.ceil(trees.count * 0.5)); bushes.finish(Math.ceil(bushes.count * 0.3)); rocks.finish(Math.ceil(rocks.count * 0.5));
    this.grass = new GrassField(this.scene, T, this.col, A.grass, { radius: this.q.grass, cell: this.q.grassCell });
    console.log('natura:', trees.count, 'alberi', bushes.count, 'cespugli', rocks.count, 'massi');
  }

  scatterLoot() {
    const r = this.r, T = this.terrain;
    // punti a terra segnati dai luoghi: altezza dal terreno, niente in acqua
    this.lootPoints = this.lootPoints.filter(p => {
      if (!p.drop) return true;
      p.y = T.height(p.x, p.z) + 0.02; p.drop = false;
      return p.y > T.waterLevel(p.x, p.z) + 0.2 && this.freeSpot(p.x, p.z, 0.6);
    });
    for (let i = 0; i < 360; i++) {
      const p = this.randomLand(r);
      const h = T.height(p.x, p.z);
      if (!this.freeSpot(p.x, p.z, 1)) continue;
      if (r() < 0.22) this.chestPoints.push({ x: p.x, y: h, z: p.z, rot: r() * 6.28 }); else this.lootPoints.push({ x: p.x, y: h + 0.02, z: p.z });
    }
  }

  // veicoli: quelli dei luoghi + jeep lungo le strade
  placeVehicles() {
    const r = rng(5), T = this.terrain;
    for (const road of MAP.roads) {
      if (r() < 0.45) continue;
      const k = Math.floor(road.pts.length * (0.3 + r() * 0.4)), q = road.pts[k], q2 = road.pts[Math.min(road.pts.length - 1, k + 2)];
      const ang = Math.atan2(q2[0] - q[0], q2[1] - q[1]);
      this.vehicleSpots.push({ type: 'jeep', x: q[0] + Math.cos(ang) * 5, z: q[1] - Math.sin(ang) * 5, rot: ang });
    }
    // barche lungo i fiumi
    for (const rv of MAP.rivers) {
      for (const t of [0.3, 0.7]) {
        const k = Math.floor(rv.pts.length * t), q = rv.pts[k];
        this.vehicleSpots.push({ type: 'boat', x: q[0], z: q[1], rot: r() * 6.28 });
      }
    }
    // sistema le posizioni: le barche in acqua, le jeep sulla terra
    // barche: spostate nel punto più profondo lì vicino
    for (const v of this.vehicleSpots) if (v.type === 'boat') {
      let best = T.waterLevel(v.x, v.z) - T.height(v.x, v.z), bx = v.x, bz = v.z;
      for (let rr = 4; rr <= 48 && best < 1.6; rr += 4) for (let a = 0; a < 12; a++) {
        const x = v.x + Math.cos(a / 12 * 6.283) * rr, z = v.z + Math.sin(a / 12 * 6.283) * rr;
        const dep = T.waterLevel(x, z) - T.height(x, z);
        if (dep > best) { best = dep; bx = x; bz = z; }
      }
      v.x = bx; v.z = bz;
    }
    this.vehicleSpots = this.vehicleSpots.filter(v => {
      const h = T.height(v.x, v.z), w = T.waterLevel(v.x, v.z);
      return v.type === 'boat' ? h < w - 1.0 : h > w + 0.3 && this.freeSpot(v.x, v.z, 2.5);
    });
  }

  freeSpot(x, z, rad) {
    for (const b of this.col.query(x - rad, z - rad, x + rad, z + rad)) if (b.kind !== 'ramp') return false;
    return true;
  }

  randomLand(r = Math.random) {
    const T = this.terrain;
    for (let n = 0; n < 5000; n++) {
      const x = (r() * 2 - 1) * T.half * 0.9, z = (r() * 2 - 1) * T.half * 0.9;
      const h = T.height(x, z);
      if (h > 2.5 && h > T.waterLevel(x, z) + 0.8 && T.normalY(x, z) > 0.8) return { x, z };
    }
    return { x: 0, z: 0 };
  }

  houseAt(p) {
    for (const h of this.houses) if (p.x > h.x0 && p.x < h.x1 && p.z > h.z0 && p.z < h.z1 && p.y > h.y - 1 && p.y < h.y + h.H * 4.2) return h;
    return null;
  }

  update(dt, cam) {
    for (const f of this.animated) f(dt);
    if (!cam) return;
    this.view.update(cam);
    const high = cam.y - this.terrain.height(cam.x, cam.z) > 120;
    this.trees.update(cam, dt); this.bushes.update(cam, dt); this.rocks.update(cam, dt);
    this.bushes.setVisible(!high);
    this.grass.update(cam, dt);
    const far = this.q.far;
    for (const b of this.batches) {
      const v = Math.hypot(cam.x - b.x, cam.z - b.z) < far + b.r;
      for (const m of b.meshes) m.visible = v;
    }
    for (const m of this.waterMats) m.uniforms.time.value += dt;
    this.sky.material.uniforms.time.value += dt;
  }
}
