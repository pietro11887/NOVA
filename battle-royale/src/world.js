// Costruzione del mondo: luoghi con case percorribili, container, torri, alberi e rocce, punti del bottino
import * as THREE from 'three';
import { Terrain, POIS, HALF, ISLAND_R, makeSea, makeSky } from './terrain.js';
import { Collision } from './collide.js';
import { rng, pick } from './util.js';

const WALL = 0.25, STORY = 3.4;
const WALL_COLORS = [0xe8dcc3, 0xf2efe6, 0xbcd4e0, 0xe7b9a0, 0xc9d9b0, 0xd9c7e6, 0xf0d78c];
const ROOF_COLORS = [0x6b4a3a, 0x8f3f2f, 0x4f5660, 0x3e4a3c];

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
  constructor(scene, assets, seed = 7) {
    this.scene = scene; this.A = assets;
    this.r = rng(seed);
    this.terrain = new Terrain(seed);
    this.col = new Collision(this.terrain);
    this.solid = new BoxBatch();
    this.glass = new BoxBatch();
    this.lootPoints = [];   // { x, y, z, indoor }
    this.chestPoints = [];  // { x, y, z, rot }
    this.instances = new Map(); // variante -> matrici
    this.containers = [];
    this.animated = [];
    this.houses = [];
  }

  build() {
    const S = this.scene;
    this.terrainMesh = this.terrain.buildMesh(); S.add(this.terrainMesh);
    this.sea = makeSea(); S.add(this.sea);
    this.sky = makeSky(); S.add(this.sky);
    for (const p of POIS) this.buildPOI(p);
    this.scatterNature();
    this.scatterLoot();
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    S.add(this.solid.build(mat));
    const gm = this.glass.build(new THREE.MeshPhongMaterial({ vertexColors: true, transparent: true, opacity: 0.35, shininess: 100, depthWrite: false }));
    gm.castShadow = false; S.add(gm);
    this.flushInstances();
    this.buildContainers();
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

  freeSpot(x, z, rad) {
    for (const b of this.col.query(x - rad, z - rad, x + rad, z + rad)) if (b.kind !== 'ramp') return false;
    return true;
  }

  buildPOI(p) {
    const r = rng(Math.floor(p.x * 31 + p.z * 17) >>> 0), y = p.h;
    const A = this.A;
    if (p.type === 'town') {
      // isolati su una griglia con strade
      const step = 19, n = Math.floor(p.r * 2 / step);
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const cx = p.x - p.r + step * (i + 0.5), cz = p.z - p.r + step * (j + 0.5);
        if (Math.hypot(cx - p.x, cz - p.z) > p.r - 8) continue;
        if (r() < 0.15) { this.lootPoints.push({ x: cx, y: y + 0.02, z: cz }); continue; }
        const w = 8 + Math.floor(r() * 4), d = 8 + Math.floor(r() * 3);
        const floors = r() < 0.45 ? 2 : 1;
        this.house(cx - w / 2, cz - d / 2, w, d, y, floors, Math.floor(r() * 4), r);
      }
      // strade
      for (let i = 0; i <= n; i++) {
        const o = -p.r + step * i;
        this.box(p.x + o - 1.6, y, p.z - p.r, p.x + o + 1.6, y + 0.04, p.z + p.r, 0x55585c, 'deco');
        this.box(p.x - p.r, y, p.z + o - 1.6, p.x + p.r, y + 0.04, p.z + o + 1.6, 0x55585c, 'deco');
      }
    } else if (p.type === 'port') {
      const cols = [0xffffff, 0xffc8b8, 0xbcd4ff, 0xc8f0c0, 0xffe0a0, 0xe0c8ff];
      for (let i = 0; i < 26; i++) {
        const x = p.x - 35 + Math.floor(r() * 9) * 7.2, z = p.z - 35 + Math.floor(r() * 12) * 3.1;
        if (!this.freeSpot(x, z, 1.5)) {
          // impila sopra se c'è già un container
          if (r() < 0.5) { const yy = this.col.ground(x, z, y + 10, 0.3); if (yy < y + 4) this.container(x, z, yy, 0, pick(r, cols)); }
          continue;
        }
        this.container(x, z, y, 0, pick(r, cols));
      }
      for (let k = 0; k < 4; k++) this.house(p.x + 18 + (k % 2) * 13, p.z - 40 + Math.floor(k / 2) * 14, 10, 9, y, k === 0 ? 2 : 1, 0, r, { color: 0xb8a68f });
      // moli sul mare (verso nord-est)
      for (let k = 0; k < 3; k++) {
        const x = p.x - 20 + k * 20;
        this.box(x - 2, y - 0.2, p.z + 38, x + 2, y + 0.1, p.z + 85, 0x7a5c3e);
        this.lootPoints.push({ x, y: y + 0.12, z: p.z + 70 });
      }
      this.chestPoints.push({ x: p.x - 10, y, z: p.z, rot: 0 });
    } else if (p.type === 'industrial') {
      // capannone grande
      const x0 = p.x - 18, z0 = p.z - 12, w = 36, d = 24, Hh = 8;
      this.box(x0 - 0.1, y - 1.5, z0 - 0.1, x0 + w + 0.1, y + 0.15, z0 + d + 0.1, 0x8a8a8a);
      this.wallX(x0, x0 + w, z0, y + 0.15, Hh, [{ a: 6, w: 6, y0: 0, y1: 5 }, { a: 24, w: 6, y0: 0, y1: 5 }], 0x9fa7ad);
      this.wallX(x0, x0 + w, z0 + d - WALL, y + 0.15, Hh, [{ a: 15, w: 6, y0: 0, y1: 5 }], 0x9fa7ad);
      this.wallZ(z0 + WALL, z0 + d - WALL, x0, y + 0.15, Hh, [{ a: 9, w: 5, y0: 0, y1: 4 }], 0x9fa7ad);
      this.wallZ(z0 + WALL, z0 + d - WALL, x0 + w - WALL, y + 0.15, Hh, [{ a: 3, w: 2, y0: 4.5, y1: 6.5, glass: true }, { a: 15, w: 2, y0: 4.5, y1: 6.5, glass: true }], 0x9fa7ad);
      this.box(x0 - 0.4, y + Hh + 0.15, z0 - 0.4, x0 + w + 0.4, y + Hh + 0.5, z0 + d + 0.4, 0x5d6166);
      // soppalco con rampa
      this.box(x0 + 0.25, y + 4, z0 + d - 7, x0 + w - 0.25, y + 4.25, z0 + d - 0.25, 0x6f7377);
      this.ramp(x0 + 2, y + 0.15, z0 + d - 13.5, x0 + 4.5, y + 4.25, z0 + d - 7, 2, 0x6f7377);
      for (let i = 0; i < 6; i++) this.lootPoints.push({ x: x0 + 4 + i * 5.5, y: y + 4.27, z: z0 + d - 3.5, indoor: true });
      for (let i = 0; i < 5; i++) this.lootPoints.push({ x: x0 + 8 + i * 5, y: y + 0.17, z: z0 + 7 + r() * 6, indoor: true });
      this.chestPoints.push({ x: x0 + w - 3, y: y + 0.15, z: z0 + 3, rot: Math.PI });
      this.chestPoints.push({ x: x0 + w / 2, y: y + 4.25, z: z0 + d - 2, rot: Math.PI });
      // casse
      for (let i = 0; i < 8; i++) { const cx = x0 + 10 + r() * 18, cz = z0 + 2 + r() * 6; this.box(cx, y + 0.15, cz, cx + 1.4, y + 1.55, cz + 1.4, 0x9c7b4f); }
      const cols = [0xffffff, 0xffc8b8, 0xbcd4ff];
      for (let i = 0; i < 10; i++) this.container(p.x - 40 + (i % 5) * 7, p.z + 22 + Math.floor(i / 5) * 6 + r() * 3, y, 0, pick(r, cols));
      this.house(p.x + 24, p.z + 18, 9, 8, y, 2, 2, r);
      this.tower(p.x - 45, p.z - 30, y, r);
    } else if (p.type === 'military') {
      // muro di cinta con varchi
      const R = 36, hW = 2.6;
      this.wallX(p.x - R, p.x + R, p.z - R, y, hW, [{ a: R - 4, w: 8, y0: 0, y1: hW }], 0x7d7b62);
      this.wallX(p.x - R, p.x + R, p.z + R, y, hW, [{ a: R - 4, w: 8, y0: 0, y1: hW }], 0x7d7b62);
      this.wallZ(p.z - R, p.z + R, p.x - R, y, hW, [{ a: R - 4, w: 8, y0: 0, y1: hW }], 0x7d7b62);
      this.wallZ(p.z - R, p.z + R, p.x + R, y, hW, [], 0x7d7b62);
      for (let k = 0; k < 3; k++) this.house(p.x - 26 + k * 15, p.z - 26, 11, 8, y, 1, 1, r, { color: 0x6b7350, roof: 0x3e4a3c, chest: 0.7 });
      this.house(p.x + 10, p.z + 8, 12, 10, y, 2, 2, r, { color: 0x6b7350, roof: 0x3e4a3c });
      this.tower(p.x - R + 2, p.z + R - 6, y, r); this.tower(p.x + R - 6, p.z - R + 2, y, r);
      const cols = [0xc8d8a8, 0xe0e0c0];
      for (let i = 0; i < 6; i++) this.container(p.x - 20 + (i % 3) * 8, p.z + 18 + Math.floor(i / 3) * 6, y, 0, pick(r, cols));
      // sacchi di sabbia
      for (let i = 0; i < 8; i++) { const a = r() * 6.28, d = 10 + r() * 14; const cx = p.x + Math.cos(a) * d, cz = p.z + Math.sin(a) * d; if (this.freeSpot(cx, cz, 2.5)) this.box(cx - 1.6, y, cz - 0.4, cx + 1.6, y + 1.1, cz + 0.4, 0xb5a77a); }
      this.chestPoints.push({ x: p.x - 4, y, z: p.z - 4, rot: 0 });
    } else if (p.type === 'farm') {
      // fienile alto
      this.house(p.x - 8, p.z - 6, 16, 12, y, 1, 0, r, { color: 0x9b3b2e, roof: 0x4f5660, H: 6, chest: 1 });
      this.house(p.x + 16, p.z + 10, 9, 8, y, 2, 2, r);
      this.house(p.x - 26, p.z + 16, 8, 8, y, 1, 3, r);
      // balle di fieno e recinti
      for (let i = 0; i < 12; i++) { const cx = p.x - 30 + r() * 60, cz = p.z - 35 + r() * 20; if (this.freeSpot(cx, cz, 1.6)) this.box(cx - 0.8, y, cz - 0.6, cx + 0.8, y + 1.2, cz + 0.6, 0xd8c060); }
      for (let i = 0; i < 10; i++) this.box(p.x - 40 + i * 5, y, p.z + 30, p.x - 35.2 + i * 5, y + 1, p.z + 30.15, 0x8b6b4a);
      // mulino a vento
      const mx = p.x + 25, mz = p.z - 22;
      this.box(mx - 2, y, mz - 2, mx + 2, y + 13, mz + 2, 0xe9e2d0);
      this.box(mx - 2.4, y + 13, mz - 2.4, mx + 2.4, y + 14, mz + 2.4, 0x8f3f2f);
      const blades = new THREE.Group();
      const bm = new THREE.MeshLambertMaterial({ color: 0xf2eee5 });
      for (let k = 0; k < 4; k++) { const bl = new THREE.Mesh(new THREE.BoxGeometry(0.9, 7, 0.1), bm); bl.position.y = 3.6; const piv = new THREE.Group(); piv.rotation.z = k * Math.PI / 2; piv.add(bl); blades.add(piv); bl.castShadow = true; }
      blades.position.set(mx, y + 11, mz - 2.2);
      this.scene.add(blades); this.animated.push(dt => { blades.rotation.z += dt * 0.6; });
    } else if (p.type === 'cabins') {
      for (let k = 0; k < 6; k++) {
        const a = k / 6 * Math.PI * 2 + r() * 0.4, d = 18 + r() * 18;
        const cx = p.x + Math.cos(a) * d, cz = p.z + Math.sin(a) * d;
        if (k % 2 === 0) this.house(cx - 4, cz - 3.5, 8, 7, y, 1, Math.floor(r() * 4), r, { color: 0x8a6440, roof: 0x4f3527 });
        else this.shanty(cx, cz, y, r);
      }
      this.tower(p.x - 3, p.z - 3, y, r);
    } else if (p.type === 'quarry') {
      for (let i = 0; i < 14; i++) {
        const a = r() * 6.28, d = 10 + r() * (p.r - 8);
        const cx = p.x + Math.cos(a) * d, cz = p.z + Math.sin(a) * d;
        if (!this.freeSpot(cx, cz, 4)) continue;
        const v = pick(r, A.rocks), sc = 2.5 + r() * 3;
        this.placeInstance(v, cx, y - 0.3, cz, sc, r() * 6.28);
        const hw = v.width * sc * 0.32;
        this.col.add({ min: { x: cx - hw, y: y - 1, z: cz - hw }, max: { x: cx + hw, y: y + sc * 0.75, z: cz + hw }, kind: 'solid' });
      }
      this.house(p.x - 5, p.z - 5, 10, 8, y, 2, 0, r, { color: 0xc9b48a });
      this.house(p.x + 18, p.z + 14, 8, 7, y, 1, 2, r, { color: 0xc9b48a });
      const cols = [0xffe0a0, 0xffffff];
      for (let i = 0; i < 4; i++) this.container(p.x - 25 + i * 3, p.z + 20, y, 1, pick(r, cols));
      this.tower(p.x + 20, p.z - 25, y, r);
      this.chestPoints.push({ x: p.x + 2, y, z: p.z + 12, rot: 0 });
    } else if (p.type === 'lighthouse') {
      const tw = new THREE.Mesh(new THREE.CylinderGeometry(3, 4, 22, 16), new THREE.MeshLambertMaterial({ color: 0xf4f1ea }));
      tw.position.set(p.x, y + 11, p.z); tw.castShadow = tw.receiveShadow = true; this.scene.add(tw);
      for (let k = 0; k < 4; k++) { const st = new THREE.Mesh(new THREE.CylinderGeometry(3.05 + (3 - k) * 0.2, 3.05 + (4 - k) * 0.2, 2, 16), new THREE.MeshLambertMaterial({ color: 0xc0392b })); st.position.set(p.x, y + 3 + k * 5, p.z); this.scene.add(st); }
      const top = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 3, 12), new THREE.MeshPhongMaterial({ color: 0xffeeaa, emissive: 0x665522 }));
      top.position.set(p.x, y + 23.5, p.z); this.scene.add(top);
      this.col.add({ min: { x: p.x - 3, y: y - 1, z: p.z - 3 }, max: { x: p.x + 3, y: y + 25, z: p.z + 3 }, kind: 'solid' });
      this.house(p.x + 8, p.z - 6, 9, 8, y, 1, 2, r, { color: 0xf2efe6, chest: 1 });
      this.house(p.x - 18, p.z + 4, 8, 8, y, 2, 3, r);
      this.shanty(p.x + 6, p.z + 16, y, r);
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

  scatterNature() {
    const r = this.r, T = this.terrain, A = this.A;
    const nearPOI = (x, z, m) => POIS.some(p => Math.hypot(x - p.x, z - p.z) < p.r + m);
    let trees = 0;
    for (let i = 0; i < 9000 && trees < 1900; i++) {
      const x = (r() * 2 - 1) * HALF, z = (r() * 2 - 1) * HALF;
      const h = T.height(x, z);
      if (h < 2.5 || T.normalY(x, z) < 0.8 || nearPOI(x, z, 6)) continue;
      // boschi: più alberi dove il rumore è alto
      const dens = Math.sin(x * 0.013 + 1) * Math.cos(z * 0.011) * 0.5 + 0.5;
      if (r() > dens * 0.9 + 0.1) continue;
      const v = pick(r, A.trees), sc = 8 + r() * 7;
      this.placeInstance(v, x, h - 0.2, z, sc, r() * 6.28);
      this.col.add({ min: { x: x - 0.35, y: h - 1, z: z - 0.35 }, max: { x: x + 0.35, y: h + sc * 0.7, z: z + 0.35 }, kind: 'tree' });
      trees++;
    }
    for (let i = 0; i < 700; i++) {
      const x = (r() * 2 - 1) * HALF, z = (r() * 2 - 1) * HALF, h = T.height(x, z);
      if (h < 2 || nearPOI(x, z, 2)) continue;
      this.placeInstance(pick(r, A.bushes), x, h - 0.1, z, 1.2 + r() * 1.3, r() * 6.28);
    }
    for (let i = 0; i < 420; i++) {
      const x = (r() * 2 - 1) * HALF, z = (r() * 2 - 1) * HALF, h = T.height(x, z);
      if (h < 0.5 || nearPOI(x, z, 4)) continue;
      const v = pick(r, A.rocks), sc = 0.8 + r() * r() * 3.5;
      this.placeInstance(v, x, h - 0.15 * sc, z, sc, r() * 6.28);
      if (sc > 1.3) { const hw = v.width * sc * 0.3; this.col.add({ min: { x: x - hw, y: h - 1, z: z - hw }, max: { x: x + hw, y: h + sc * 0.55, z: z + hw }, kind: 'solid' }); }
    }
  }

  scatterLoot() {
    const r = this.r, T = this.terrain;
    for (let i = 0; i < 70; i++) {
      const a = r() * 6.28, d = Math.sqrt(r()) * ISLAND_R * 0.85;
      const x = Math.cos(a) * d, z = Math.sin(a) * d, h = T.height(x, z);
      if (h < 1.5 || !this.freeSpot(x, z, 1)) continue;
      if (r() < 0.25) this.chestPoints.push({ x, y: h, z, rot: r() * 6.28 }); else this.lootPoints.push({ x, y: h + 0.02, z });
    }
  }

  randomLand(r = Math.random) {
    for (;;) {
      const a = r() * 6.28, d = Math.sqrt(r()) * ISLAND_R * 0.8;
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (this.terrain.height(x, z) > 2) return { x, z };
    }
  }

  houseAt(p) {
    for (const h of this.houses) if (p.x > h.x0 && p.x < h.x1 && p.z > h.z0 && p.z < h.z1 && p.y > h.y - 1 && p.y < h.y + h.H * 2.2) return h;
    return null;
  }

  update(dt) { for (const f of this.animated) f(dt); }
}
