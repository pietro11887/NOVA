// Vegetazione e oggetti sparsi a blocchi: si disegna solo quello vicino alla camera.
// Ogni categoria (alberi, cespugli, massi, erba) ha le sue varianti instanziate e il suo raggio.
import * as THREE from 'three';

const BLOCK = 64;

export class Scatter {
  // variants: [{parts:[{geo,mat}], width}], opts: {radius, shadow, wind, tint}
  constructor(scene, half, variants, opts) {
    this.scene = scene; this.half = half; this.variants = variants; this.o = opts;
    this.nb = Math.ceil(2 * half / BLOCK);
    this.blocks = new Map();          // indice blocco -> array di indici
    this.x = []; this.y = []; this.z = []; this.s = []; this.r = []; this.v = []; this.c = [];
    this.meshes = []; this.last = null; this.time = { value: 0 };
  }

  add(x, y, z, scale, rot, variant, color = 0xffffff) {
    const i = this.x.length;
    this.x.push(x); this.y.push(y); this.z.push(z); this.s.push(scale); this.r.push(rot); this.v.push(variant); this.c.push(color);
    const k = this.key(x, z);
    let b = this.blocks.get(k); if (!b) { b = []; this.blocks.set(k, b); }
    b.push(i);
    return i;
  }
  key(x, z) { return Math.floor((z + this.half) / BLOCK) * this.nb + Math.floor((x + this.half) / BLOCK); }

  // crea le mesh instanziate (capacità = numero massimo visibile stimato)
  finish(capacity) {
    const counts = new Array(this.variants.length).fill(0);
    for (const v of this.v) counts[v]++;
    this.variants.forEach((va, vi) => {
      const cap = Math.max(1, Math.min(counts[vi], capacity));
      va.meshes = va.parts.map(p => {
        const mat = this.o.wind ? windMaterial(p.mat, this.time, this.o.wind) : p.mat;
        const im = new THREE.InstancedMesh(p.geo, mat, cap);
        im.count = 0; im.frustumCulled = false;
        im.castShadow = !!this.o.shadow; im.receiveShadow = true;
        if (this.o.tint) im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
        this.scene.add(im);
        return im;
      });
      va.cap = cap;
    });
  }

  update(cam, dt, force) {
    this.time.value += dt;
    const R = this.o.radius;
    if (!force && this.last && Math.hypot(cam.x - this.last.x, cam.z - this.last.z) < (this.o.step || R * 0.12)) return;
    this.last = { x: cam.x, z: cam.z };
    const n = this.variants.map(() => 0);
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
    const b0x = Math.floor((cam.x - R + this.half) / BLOCK), b1x = Math.floor((cam.x + R + this.half) / BLOCK);
    const b0z = Math.floor((cam.z - R + this.half) / BLOCK), b1z = Math.floor((cam.z + R + this.half) / BLOCK);
    const R2 = R * R;
    for (let bz = Math.max(0, b0z); bz <= Math.min(this.nb - 1, b1z); bz++) for (let bx = Math.max(0, b0x); bx <= Math.min(this.nb - 1, b1x); bx++) {
      const list = this.blocks.get(bz * this.nb + bx); if (!list) continue;
      for (const i of list) {
        const dx = this.x[i] - cam.x, dz = this.z[i] - cam.z;
        if (dx * dx + dz * dz > R2) continue;
        const vi = this.v[i], va = this.variants[vi];
        if (n[vi] >= va.cap) continue;
        const s = this.s[i];
        q.setFromAxisAngle(up, this.r[i]);
        M.compose(p.set(this.x[i], this.y[i], this.z[i]), q, sc.set(s, s, s));
        for (const im of va.meshes) {
          im.setMatrixAt(n[vi], M);
          if (im.instanceColor) im.setColorAt(n[vi], col.set(this.c[i]));
        }
        n[vi]++;
      }
    }
    this.variants.forEach((va, vi) => {
      for (const im of va.meshes) {
        im.count = n[vi];
        im.instanceMatrix.needsUpdate = true;
        if (im.instanceColor) im.instanceColor.needsUpdate = true;
      }
    });
  }

  setVisible(v) { for (const va of this.variants) for (const im of va.meshes || []) im.visible = v; }
  get count() { return this.x.length; }
}

// Materiale che ondeggia col vento (più in alto = più movimento)
function windMaterial(base, time, amp) {
  const m = base.clone();
  m.onBeforeCompile = sh => {
    sh.uniforms.windT = time;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float windT;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        {
          vec4 ip = instanceMatrix * vec4(0., 0., 0., 1.);
          float ph = ip.x * .21 + ip.z * .17;
          float k = max(position.y, 0.) * ${amp.toFixed(3)};
          transformed.x += sin(windT * 1.9 + ph) * k + sin(windT * 4.3 + ph * 2.) * k * .3;
          transformed.z += cos(windT * 1.5 + ph) * k * .6;
        }`);
  };
  m.customProgramCacheKey = () => 'wind' + amp + base.uuid;
  return m;
}

// Erba vicino alla camera: rigenerata in modo deterministico (hash della cella) quando ci si sposta
export class GrassField {
  constructor(scene, terrain, col, variants, opts) {
    this.T = terrain; this.col = col; this.variants = variants; this.o = opts;
    this.time = { value: 0 }; this.last = null; this.surf = {};
    const R = opts.radius, cap = Math.ceil(Math.PI * R * R / (opts.cell * opts.cell) * 1.1);
    variants.forEach(va => {
      va.meshes = va.parts.map(p => {
        const mat = windMaterial(p.mat, this.time, 0.22);
        mat.color = new THREE.Color(1, 1, 1);
        const im = new THREE.InstancedMesh(p.geo, mat, cap);
        im.count = 0; im.frustumCulled = false; im.receiveShadow = true;
        im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
        scene.add(im);
        return im;
      });
      va.cap = cap;
    });
  }

  update(cam, dt) {
    this.time.value += dt;
    if (this.last && Math.hypot(cam.x - this.last.x, cam.z - this.last.z) < 3 && Math.abs(cam.y - this.last.y) < 30) return;
    this.last = { x: cam.x, y: cam.y, z: cam.z };
    const T = this.T, R = this.o.radius, C = this.o.cell, S = this.surf;
    const n = this.variants.map(() => 0);
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
    // troppo in alto (aereo, caduta): niente erba
    if (cam.y - T.height(cam.x, cam.z) < 80) {
      const i0 = Math.floor((cam.x - R) / C), i1 = Math.floor((cam.x + R) / C), j0 = Math.floor((cam.z - R) / C), j1 = Math.floor((cam.z + R) / C);
      const q2 = [];
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const h1 = hash(i, j), h2 = hash(i + 917, j - 311), h3 = hash(i - 77, j + 1999);
        const x = (i + h1) * C, z = (j + h2) * C;
        const dx = x - cam.x, dz = z - cam.z;
        if (dx * dx + dz * dz > R * R) continue;
        const y = T.height(x, z);
        if (y < 1.6 || y < T.waterLevel(x, z) + 0.2) continue;
        T.surface(x, z, S);
        const bare = Math.max(S.rock, S.sand, S.snow, S.road * 1.5, S.dirt * 0.9);
        const dens = (0.35 + T.tallGrass(x, z) * 0.6 + T.forest(x, z) * 0.15 + S.field * 0.5) * (1 - bare * 1.4);
        if (h3 > dens) continue;
        if (T.normalY(x, z) < 0.8) continue;
        // non dentro le case
        let inside = false;
        for (const b of this.col.query(x - 0.2, z - 0.2, x + 0.2, z + 0.2, q2)) {
          if (b.kind === 'ramp' || b.kind === 'tree') continue;
          if (x > b.min.x && x < b.max.x && z > b.min.z && z < b.max.z && b.max.y > y - 0.3) { inside = true; break; }
        }
        if (inside) continue;
        const vi = Math.floor(hash(i + 5, j + 9) * this.variants.length), va = this.variants[vi];
        if (n[vi] >= va.cap) continue;
        const s = (0.32 + h3 * 0.3) * (1 + T.tallGrass(x, z) * 0.6);
        q.setFromAxisAngle(up, h1 * 6.28);
        M.compose(p.set(x, y - 0.05, z), q, sc.set(s, s, s));
        // dal giallo secco della texture a un verde vivo, con variazione
        const g = hash(i * 3, j * 7);
        col.setRGB(0.5 + g * 0.25 + S.field * 0.4, 0.95 + g * 0.1, 0.32 + g * 0.1);
        for (const im of va.meshes) { im.setMatrixAt(n[vi], M); im.setColorAt(n[vi], col); }
        n[vi]++;
      }
    }
    this.variants.forEach((va, vi) => { for (const im of va.meshes) { im.count = n[vi]; im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; } });
  }
}

function hash(i, j) {
  let h = (i * 374761393 + j * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
