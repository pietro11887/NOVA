// Vita di Nova City: pedoni sui marciapiedi e auto parcheggiate lungo le vie.
// - Auto parcheggiate: i posti sono fissi (cityWorld.parking, con il loro ingombro per gli urti); i modelli 3D
//   sono pochi e si spostano sui posti più vicini a te mentre giri (quelli lontani non si vedono).
// - Pedoni: omini semplici (gambe e braccia che si muovono) che camminano intorno agli isolati e sul
//   lungomare. Se arrivi con la macchina si spostano di corsa: nessuno viene investito.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from './cityWorld.js?v=a4e5a282';
import { SPECS } from './vehicle.js?v=290';
import { Traffic } from './traffic.js?v=290';

const SHIRT = [0xd23c3c, 0x2f6fb3, 0xf0f0ea, 0x2b2b2b, 0x3f8f4f, 0xe0b040, 0x7a4fa0, 0xe07a3a, 0x8fb4d0, 0xc05a80, 0x5a6470, 0xa0522d];
const PANTS = [0x23314d, 0x2a2a2a, 0x5b4a3a, 0x8a8f96, 0x1f3a5f, 0xc8b89a, 0x3d3d45];
const SKIN = [0xf1c8a8, 0xe0ac86, 0xc68a62, 0x9c6844, 0x6e4a32, 0xf5d5bd];

export class CityLife {
  constructor(track, scene, makeModel, kinds, opts = {}) {
    this.W = track.world; this.scene = scene; this.r = rng(91);
    // ---- auto parcheggiate (un gruppo di modelli che segue il giocatore)
    const nP = opts.parked ?? 30;
    const COLORS = [0xb3121b, 0x121316, 0xefefea, 0xa9aeb5, 0x1f4f9c, 0x2e5d3a, 0x80868e, 0xd9c9a6, 0x5a1f2a, 0x26303a, 0x9fb3c8, 0xf2c200];
    this.pool = [];
    for (let k = 0; k < nP; k++) {
      const kind = kinds[Math.floor(this.r() * kinds.length)], m = makeModel(kind, COLORS[Math.floor(this.r() * COLORS.length)]);
      mergeStatic(m.root);           // ferma: tutti i pezzi uniti per materiale (poche chiamate di disegno)
      m.root.visible = false; scene.add(m.root);
      this.pool.push({ m, kind, slot: null });
    }
    this.slotT = 0;
    // ---- pedoni
    const nW = opts.walkers ?? 100;
    this.peds = [];
    const parts = this.parts = {
      leg: new THREE.BoxGeometry(0.13, 0.86, 0.15).translate(0, -0.43, 0),
      arm: new THREE.BoxGeometry(0.1, 0.62, 0.11).translate(0, -0.31, 0),
      torso: new THREE.BoxGeometry(0.4, 0.6, 0.23).translate(0, 0.3, 0),
      head: new THREE.SphereGeometry(0.115, 8, 6),
    };
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.8 });
    this.im = {};
    for (const [k, n] of [['leg', nW * 2], ['arm', nW * 2], ['torso', nW], ['head', nW]]) {
      const im = new THREE.InstancedMesh(parts[k], mat, n);
      im.frustumCulled = false; im.castShadow = !!opts.shadows; im.receiveShadow = false;
      scene.add(im); this.im[k] = im;
    }
    const c = new THREE.Color();
    for (let i = 0; i < nW; i++) {
      const p = { w: null, s: 0, dir: 1, v: 1.1 + this.r() * 0.6, ph: this.r() * 6, x: 1e5, z: 1e5, yaw: 0, dodge: 0, dx: 0, dz: 0, h: 0.92 + this.r() * 0.16 };
      this.peds.push(p);
      const shirt = SHIRT[Math.floor(this.r() * SHIRT.length)], pants = PANTS[Math.floor(this.r() * PANTS.length)], skin = SKIN[Math.floor(this.r() * SKIN.length)];
      this.im.torso.setColorAt(i, c.set(shirt)); this.im.head.setColorAt(i, c.set(skin));
      for (const s of [0, 1]) { this.im.leg.setColorAt(i * 2 + s, c.set(pants)); this.im.arm.setColorAt(i * 2 + s, c.set(this.r() < 0.6 ? shirt : skin)); }
    }
    this.init = false;
    this.M = new THREE.Matrix4(); this.B = new THREE.Matrix4(); this.T = new THREE.Matrix4(); this.R = new THREE.Matrix4();
    this.sf = {};
  }

  dispose() {
    for (const p of this.pool) this.scene.remove(p.m.root);
    for (const k in this.im) this.scene.remove(this.im[k]);
  }

  // punto lungo un percorso
  at(w, s, out) {
    const L = w.len; let i = 0; while (i < L.length - 2 && L[i + 1] < s) i++;
    const a = w.pts[i], b = w.pts[i + 1], l = Math.max(1e-6, L[i + 1] - L[i]), f = Math.max(0, Math.min(1, (s - L[i]) / l));
    out.x = a[0] + (b[0] - a[0]) * f; out.z = a[1] + (b[1] - a[1]) * f; out.tx = (b[0] - a[0]) / l; out.tz = (b[1] - a[1]) / l;
    return out;
  }

  // un pedone su un marciapiede vicino a te (all'inizio anche in vista, dopo fuori dalla vista)
  spawnPed(p, me, first) {
    const Ws = this.W.walks, o = {};
    for (let t = 0; t < 40; t++) {
      const w = Ws[Math.floor(this.r() * Ws.length)], s = this.r() * w.L;
      this.at(w, s, o);
      const dx = o.x - me.x, dz = o.z - me.z, d = Math.hypot(dx, dz);
      if (d > (first ? 150 : 165) || d < (first ? 8 : 35)) continue;
      // (dopo l'inizio non compaiono davanti agli occhi: o dietro/di lato, o lontano davanti)
      if (!first && (dx * me.fx + dz * me.fz) / d > 0.4 && d < 100) continue;
      p.w = w; p.s = s; p.dir = this.r() < 0.5 ? 1 : -1; p.dodge = 0; p.dx = p.dz = 0;
      return;
    }
    p.w = null;
  }

  update(dt, phys) {
    if (!phys) return;
    const me = { x: phys.x, z: phys.z, fx: Math.cos(phys.yaw), fz: Math.sin(phys.yaw), vx: phys.vx, vz: phys.vz, v: phys.speed };
    if (!this.init) { this.init = true; for (const p of this.peds) this.spawnPed(p, me, true); this.slotT = 0; }
    this.parked(dt, me);
    this.bump(dt, phys);
    this.walk(dt, me);
  }

  // i modelli vanno sui posti occupati più vicini (si cambia solo ogni mezzo secondo)
  parked(dt, me) {
    if ((this.slotT -= dt) > 0) return;
    this.slotT = 0.5;
    // (si riempiono da lontano, 330 m: dietro i palazzi; e un posto vuoto davanti a te, vicino, resta vuoto)
    const S = this.W.parking, R2 = 330 * 330, near = [];
    for (const s of S) { const d = (s.x - me.x) ** 2 + (s.z - me.z) ** 2; if (d < R2) near.push([d, s]); }
    near.sort((a, b) => a[0] - b[0]);
    const want = new Set(near.slice(0, this.pool.length).map(a => a[1]));
    const free = [];
    // (una macchina che sta ancora scivolando dopo un urto non si sposta altrove)
    for (const p of this.pool) { if (p.slot && (want.has(p.slot) || (p.car && p.car.loose))) want.delete(p.slot); else { p.slot = null; p.car = null; free.push(p); } }
    // all'inizio (o dopo un salto: rimesso in strada, ripartenza) si riempie tutto subito
    const jump = !this.lastMe || Math.hypot(me.x - this.lastMe.x, me.z - this.lastMe.z) > 60;
    this.lastMe = { x: me.x, z: me.z };
    for (const s of want) {
      const dx = s.x - me.x, dz = s.z - me.z, d = Math.hypot(dx, dz);
      if (!jump && d < 220 && (dx * me.fx + dz * me.fz) / Math.max(d, 1) > -0.2) continue;
      // il modello che c'era l'ultima volta su questo posto, se è libero (così la stessa macchina resta lì)
      let k = free.findIndex(p => p.last === s); if (k < 0) k = 0;
      const p = free.splice(k, 1)[0]; if (!p) break;
      p.slot = s; p.last = s;
      const sp = SPECS[p.kind];
      // vettura vera (come quelle del traffico): massa, ingombro a cerchi, si muove solo se urtata
      p.car = { x: s.x, z: s.z, y: 0, yaw: s.yaw, v: 0, s: 0, d: 0, loose: null, spec: sp, mass: sp.car.mass, Iz: sp.car.mass * 1.3, m: p.m, slot: s, parked: true, moved: !!s.moved };
      this.place(p);
      p.m.root.visible = true;
    }
    for (const p of free) p.m.root.visible = false;
  }

  place(p) {
    const c = p.car;
    p.m.root.position.set(c.x, c.y + SPEC_H(p), c.z); p.m.root.rotation.set(0, -c.yaw, 0);
  }
  // le parcheggiate in gioco (con un modello addosso)
  get cars() { return this.pool.filter(p => p.car).map(p => p.car); }

  // urti: con te e con le macchine del traffico; poi scivolano, rimbalzano sui palazzi e si fermano dove capita
  bump(dt, phys) {
    const live = this.pool.filter(p => p.car);
    const cars = live.map(p => p.car);
    Traffic.prototype.collide.call({ cars, toLoose: Traffic.prototype.toLoose, vel: Traffic.prototype.vel }, phys);
    const all = this.traffic ? cars.concat(this.traffic.cars.filter(c => c.e || c.loose)) : cars;
    Traffic.prototype.crashes.call({ cars: all, toLoose: Traffic.prototype.toLoose, vel: Traffic.prototype.vel });
    const W = this.W, so = this.so || (this.so = {}), sf = this.sf;
    for (const p of live) {
      const c = p.car, l = c.loose;
      if (!l) continue;
      const sp = Math.hypot(l.vx, l.vz), dec = Math.min(sp, (l.t < 0.5 ? 3.5 : 7) * dt);
      if (sp > 1e-4) { l.vx -= l.vx / sp * dec; l.vz -= l.vz / sp * dec; }
      l.w *= Math.max(0, 1 - dt * 1.4);
      c.x += l.vx * dt; c.z += l.vz * dt; c.yaw += l.w * dt; l.t += dt;
      for (const [ox, oz] of [[0, 0], [Math.cos(c.yaw) * 1.8, Math.sin(c.yaw) * 1.8], [-Math.cos(c.yaw) * 1.8, -Math.sin(c.yaw) * 1.8]]) {
        W.solidAt(c.x + ox, c.z + oz, so);
        if (so.pen > 0) { c.x += so.nx * so.pen; c.z += so.nz * so.pen; const vn = l.vx * so.nx + l.vz * so.nz; if (vn < 0) { l.vx -= so.nx * vn * 1.3; l.vz -= so.nz * vn * 1.3; l.w += vn * 0.08; } }
      }
      const g = W.surface(c.x, c.z, sf); c.y = g.y + g.h;
      if (sp < 0.3 && Math.abs(l.w) < 0.1) l.still += dt; else l.still = 0;
      // ferma: resta dov'è (il posto si sposta con lei, la ritrovi lì se ripassi)
      if (l.still > 1) { c.loose = null; c.v = 0; Object.assign(c.slot, { x: c.x, z: c.z, yaw: c.yaw, moved: true }); c.moved = true; }
      this.place(p);
    }
  }

  walk(dt, me) {
    const o = this.o || (this.o = {}), B = this.B, T = this.T, R = this.R, M = this.M, sf = this.sf;
    const leg = this.im.leg, arm = this.im.arm, torso = this.im.torso, head = this.im.head;
    for (let i = 0; i < this.peds.length; i++) {
      const p = this.peds[i];
      if (p.w && ((p.x - me.x) ** 2 + (p.z - me.z) ** 2 > 185 * 185)) this.spawnPed(p, me, false);
      if (!p.w) { this.spawnPed(p, me, false); if (!p.w) { this.hide(i); continue; } }
      // cammina lungo il percorso (in fondo al lungomare si gira)
      p.s += p.dir * p.v * dt;
      if (p.w.loop) p.s = (p.s % p.w.L + p.w.L) % p.w.L;
      else if (p.s < 0 || p.s > p.w.L) { p.dir = -p.dir; p.s = Math.max(0, Math.min(p.w.L, p.s)); }
      this.at(p.w, p.s, o);
      // arriva una macchina: si sposta di corsa verso l'interno del marciapiede (o di lato)
      const rx = o.x + p.dx - me.x, rz = o.z + p.dz - me.z, d = Math.hypot(rx, rz);
      if (me.v > 1.5 && d < 9) {
        const ux = me.vx / me.v, uz = me.vz / me.v, ahead = rx * ux + rz * uz, side = -rx * uz + rz * ux;
        if (ahead > -2 && Math.abs(side) < 3.2) { const sg = side >= 0 ? 1 : -1; p.dx += -uz * sg * 4.5 * dt; p.dz += ux * sg * 4.5 * dt; p.dodge = 1.5; }
      }
      if (d < 1.6) { const k = (1.6 - d) / Math.max(d, 1e-3); p.dx += rx * k; p.dz += rz * k; p.dodge = 1.5; }
      if (p.dodge > 0) p.dodge -= dt; else { p.dx *= Math.max(0, 1 - dt * 0.8); p.dz *= Math.max(0, 1 - dt * 0.8); }
      const lim = 3.5; const dl = Math.hypot(p.dx, p.dz); if (dl > lim) { p.dx *= lim / dl; p.dz *= lim / dl; }
      p.x = o.x + p.dx; p.z = o.z + p.dz;
      const yaw = Math.atan2(o.tz * p.dir, o.tx * p.dir);
      p.yaw = yaw;
      const y = this.W.surface(p.x, p.z, sf), gy = y.y + y.h;
      // passo: gambe e braccia avanti e indietro (più svelte quando scappa)
      const run = p.dodge > 0 ? 2.2 : 1;
      p.ph += p.v * run * dt * 4.2;
      const sw = Math.sin(p.ph) * (p.dodge > 0 ? 0.75 : 0.45);
      const h = p.h;
      B.makeRotationY(-yaw + Math.PI / 2).setPosition(p.x, gy, p.z);
      // (il modello guarda verso +z: si gira di 90°)
      for (const s of [0, 1]) {
        const sg = s ? 1 : -1;
        T.makeTranslation(sg * 0.1, 0.9 * h, 0); R.makeRotationX(sw * sg);
        M.multiplyMatrices(B, T).multiply(R); M.scale(_V.set(1, h, 1)); leg.setMatrixAt(i * 2 + s, M);
        T.makeTranslation(sg * 0.27, 1.48 * h, 0); R.makeRotationX(-sw * sg * 0.8);
        M.multiplyMatrices(B, T).multiply(R); M.scale(_V.set(1, h, 1)); arm.setMatrixAt(i * 2 + s, M);
      }
      T.makeTranslation(0, 0.9 * h, 0); M.multiplyMatrices(B, T); M.scale(_V.set(1, h, 1)); torso.setMatrixAt(i, M);
      T.makeTranslation(0, 1.64 * h, 0); M.multiplyMatrices(B, T); head.setMatrixAt(i, M);
    }
    for (const k in this.im) this.im[k].instanceMatrix.needsUpdate = true;
  }
  hide(i) {
    const z = this.M.makeScale(0, 0, 0);
    for (const s of [0, 1]) { this.im.leg.setMatrixAt(i * 2 + s, z); this.im.arm.setMatrixAt(i * 2 + s, z); }
    this.im.torso.setMatrixAt(i, z); this.im.head.setMatrixAt(i, z);
  }
}
const _V = new THREE.Vector3();
const SPEC_H = p => SPECS[p.kind].geom.cgHeight + 0.02;

// unisce i pezzi di un modello fermo, un oggetto per materiale (tiene posizione, normali e coordinate texture)
export function mergeStatic(root, skip = []) {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert(), groups = new Map(), meshes = [];
  // (si lasciano stare i pezzi nascosti e quelli dentro "skip", per esempio le ruote che girano)
  const skipped = o => { for (let p = o; p && p !== root; p = p.parent) if (skip.includes(p)) return true; return false; };
  root.traverse(o => { if (o.isMesh && !o.isInstancedMesh && o !== root && o.visible && !skipped(o)) meshes.push(o); });
  for (const o of meshes) {
    const mat = Array.isArray(o.material) ? null : o.material;
    if (!mat) continue;
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    g.morphAttributes = {};
    g.applyMatrix4(inv.clone().multiply(o.matrixWorld));
    if (!groups.has(mat)) groups.set(mat, { list: [], cast: o.castShadow });
    groups.get(mat).list.push(g);
    o.parent.remove(o);
  }
  for (const [mat, { list, cast }] of groups) {
    const geo = mergeGeometries(list);
    if (!geo) continue;
    const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true;
    root.add(m);
  }
  // via i gruppi rimasti vuoti
  const empty = []; root.traverse(o => { if (o !== root && !o.isMesh && !o.children.length && !skip.includes(o)) empty.push(o); });
  for (const o of empty) if (o.parent) o.parent.remove(o);
}
