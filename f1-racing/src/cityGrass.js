// Verde "vero" per Nova City: ciuffi d'erba 3D intorno alla telecamera (si ricalcolano mentre si guida),
// cespugli e siepi (istanze divise per riquadri, come gli alberi).
import * as THREE from 'three';
import { S_GRASS, district, rng } from './cityWorld.js?v=a4e5a282';

// ---------------------------------------------------------------- texture
function bladesTex() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const g = c.getContext('2d'), r = rng(77);
  g.clearRect(0, 0, 128, 128);
  for (let k = 0; k < 46; k++) {
    const x = 6 + r() * 116, w = 2 + r() * 3.5, h = 55 + r() * 70, bend = (r() - 0.5) * 30;
    const v = 0.55 + r() * 0.45;
    const gr = g.createLinearGradient(0, 128, 0, 128 - h);
    gr.addColorStop(0, `rgb(${95 * v | 0},${130 * v | 0},${60 * v | 0})`);
    gr.addColorStop(1, `rgb(${170 * v | 0},${210 * v | 0},${110 * v | 0})`);
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(x - w, 128); g.quadraticCurveTo(x + bend * 0.3, 128 - h * 0.6, x + bend, 128 - h); g.quadraticCurveTo(x + bend * 0.3 + w * 0.3, 128 - h * 0.6, x + w, 128); g.closePath(); g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function leafTex() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const g = c.getContext('2d'), r = rng(78);
  g.fillStyle = '#6f8f4c'; g.fillRect(0, 0, 128, 128);
  for (let k = 0; k < 900; k++) {
    const v = 0.45 + r() * 0.75;
    g.fillStyle = `rgb(${110 * v | 0},${150 * v | 0},${80 * v | 0})`;
    g.beginPath(); g.ellipse(r() * 128, r() * 128, 1.5 + r() * 2.5, 1 + r() * 1.5, r() * 3, 0, 7); g.fill();
  }
  for (let k = 0; k < 160; k++) { g.fillStyle = 'rgba(20,35,15,0.55)'; g.fillRect(r() * 128, r() * 128, 2, 2); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ciuffo: tre lame incrociate; le normali guardano in su (così non ci sono facce scure controluce)
function tuftGeo() {
  const pos = [], uv = [], nrm = [], idx = [];
  for (let k = 0; k < 3; k++) {
    const a = k * Math.PI / 3, c = Math.cos(a) * 0.38, s = Math.sin(a) * 0.38, b = pos.length / 3;
    pos.push(-c, 0, -s, c, 0, s, c, 1, s, -c, 1, -s);
    uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    for (let q = 0; q < 4; q++) nrm.push(0, 1, 0);
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3, b, b + 2, b + 1, b, b + 3, b + 2);    // (anche il retro, con la normale sempre in su: niente lame nere)
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

// ---------------------------------------------------------------- erba intorno alla telecamera
export class GrassField {
  constructor(W, group, q, isGreen) {
    this.isGreen = isGreen || (() => true);
    this.W = W;
    this.R = q === 'low' ? 30 : q === 'ultra' ? 70 : 48;           // raggio in metri
    this.CS = 10;                                                 // lato della cella
    this.per = q === 'low' ? 70 : 120;                             // ciuffi per cella (sull'erba piena)
    const cells = Math.ceil(Math.PI * (this.R / this.CS + 1.5) ** 2);
    this.max = cells * this.per;
    const mat = new THREE.MeshStandardMaterial({ map: bladesTex(), alphaTest: 0.45, roughness: 0.95 });
    this.mesh = new THREE.InstancedMesh(tuftGeo(), mat, this.max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.setColorAt(0, new THREE.Color());
    this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.receiveShadow = true;
    group.add(this.mesh);
    this.cache = new Map(); this.key = null;
    this._s = {}; this._o = {};
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.v = new THREE.Vector3(); this.sc = new THREE.Vector3(); this.up = new THREE.Vector3(0, 1, 0); this.col = new THREE.Color();
  }
  // contenuto (fisso) di una cella: [x, y, z, rot, scala, alto, r, g, b] per ciuffo
  cell(i, j) {
    const k = i + ',' + j; let L = this.cache.get(k); if (L) return L;
    if (this.cache.size > 3000) this.cache.clear();
    L = []; const W = this.W, r = rng((i * 73856093) ^ (j * 19349663)), CS = this.CS;
    for (let n = 0; n < this.per; n++) {
      const x = (i + r()) * CS, z = (j + r()) * CS;
      const s = W.surface(x, z, this._s);
      if (s.type !== S_GRASS) { r(); r(); r(); continue; }
      if (W.solidAt(x, z, this._o, s.y).pen > 0 || !this.isGreen(x, z, s.y)) { r(); r(); r(); continue; }
      const D = district(x, z), dry = r() < 0.18, fl = r() < 0.03;
      let cr, cg, cb;
      if (fl) { cr = 1.25; cg = 1.15; cb = 0.45; }                                  // fiori gialli
      else if (dry) { cr = 1.08; cg = 1.0; cb = 0.55; }
      else if (D === 'mountain') { cr = 0.8; cg = 0.92; cb = 0.68; }
      else { cr = 0.92; cg = 1.05; cb = 0.78; }
      const v = 0.85 + r() * 0.3;
      L.push(x, s.y + s.h - 0.03, z, r() * 6.283, 0.8 + r() * 0.6, D === 'mountain' ? 0.5 + r() * 0.35 : 0.32 + r() * 0.25, cr * v, cg * v, cb * v);
    }
    this.cache.set(k, L);
    return L;
  }
  update(cam) {
    const CS = this.CS, ci = Math.floor(cam.position.x / CS), cj = Math.floor(cam.position.z / CS);
    const key = ci + ',' + cj; if (key === this.key && !this.pending) return;
    this.key = key; this.pending = false; let budget = 4;            // (celle nuove da calcolare per fotogramma: niente scatti)
    const R = this.R, rc = Math.ceil(R / CS) + 1, M = this.mesh, cx = cam.position.x, cz = cam.position.z;
    let n = 0;
    // celle dalla più vicina alla più lontana (quelle nuove si calcolano poco per volta, prima le vicine)
    if (!this.order || this.order.rc !== rc) { this.order = []; for (let j = -rc; j <= rc; j++) for (let i = -rc; i <= rc; i++) if ((i * i + j * j) * CS * CS <= (R + CS * 1.5) ** 2) this.order.push([i, j, i * i + j * j]); this.order.sort((a, b) => a[2] - b[2]); this.order.rc = rc; }
    if (this.lastC && Math.abs(ci - this.lastC[0]) + Math.abs(cj - this.lastC[1]) > 6) budget = 1e9;   // salto (teletrasporto): tutto subito
    this.lastC = [ci, cj];
    for (const [oi, oj] of this.order) {
      const i = ci + oi, j = cj + oj;
      if (!this.cache.has(i + ',' + j)) { if (budget <= 0) { this.pending = true; continue; } budget--; }
      const L = this.cell(i, j);
      for (let k = 0; k < L.length && n < this.max; k += 9) {
        const d = Math.hypot(L[k] - cx, L[k + 2] - cz); if (d > R) continue;
        const f = Math.min(1, (R - d) / (R * 0.25));                               // al bordo i ciuffi rimpiccioliscono (niente scalino)
        this.q.setFromAxisAngle(this.up, L[k + 3]);
        this.sc.set(L[k + 4] * f, L[k + 5] * f, L[k + 4] * f);
        this.m.compose(this.v.set(L[k], L[k + 1], L[k + 2]), this.q, this.sc);
        M.setMatrixAt(n, this.m); M.setColorAt(n, this.col.setRGB(L[k + 6], L[k + 7], L[k + 8]));
        n++;
      }
    }
    M.count = n;
    M.instanceMatrix.needsUpdate = true; if (M.instanceColor) M.instanceColor.needsUpdate = true;
  }
}

// ---------------------------------------------------------------- cespugli e siepi (statici, a riquadri)
export function buildGreenery(W, group, tilesList, low) {
  const TT = 600, byTile = new Map(), R = rng(91), o = {};
  const tile = (x, z) => { const k = Math.floor(x / TT) + ',' + Math.floor(z / TT); let t = byTile.get(k); if (!t) byTile.set(k, t = { b: [], h: [], x: (Math.floor(x / TT) + 0.5) * TT, z: (Math.floor(z / TT) + 0.5) * TT }); return t; };
  const lt = leafTex();
  const bushMat = new THREE.MeshStandardMaterial({ map: lt, roughness: 0.95 });
  const hedgeMat = new THREE.MeshStandardMaterial({ map: lt, roughness: 0.95, color: 0x9bb586 });
  const bushGeo = new THREE.IcosahedronGeometry(1, 1);
  { // un po' irregolare e schiacciato, con la base piatta sotto terra
    const p = bushGeo.attributes.position, rr = rng(5);
    for (let i = 0; i < p.count; i++) { const k = 0.85 + rr() * 0.3; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.75 + 0.35, p.getZ(i) * k); }
    bushGeo.computeVertexNormals();
  }
  const hedgeGeo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const bushes = low ? W.bushes.filter((b, i) => i % 2 === 0) : W.bushes;
  for (const b of bushes) {
    const y = W.surface(b.x, b.z, o).y, s = b.s;
    const m = new THREE.Matrix4().compose(new THREE.Vector3(b.x, y - 0.1, b.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), R() * 6.28), new THREE.Vector3(s * (0.9 + R() * 0.3), s * (0.8 + R() * 0.4), s * (0.9 + R() * 0.3)));
    const c = b.k ? new THREE.Color().setHSL(R() < 0.5 ? 0.95 : 0.12, 0.35, 0.75) : new THREE.Color().setHSL(0.25 + R() * 0.06, 0.35, 0.62 + R() * 0.2);
    tile(b.x, b.z).b.push([m, c]);
  }
  for (const h of W.hedges) {
    const y = W.surface(h.x, h.z, o).y;
    const m = new THREE.Matrix4().compose(new THREE.Vector3(h.x, y - 0.05, h.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -h.rot), new THREE.Vector3(h.hx * 2, h.h, h.hz * 2));
    tile(h.x, h.z).h.push([m, new THREE.Color().setHSL(0.27, 0.3, 0.6 + R() * 0.12)]);
  }
  for (const T of byTile.values()) {
    const grp = new THREE.Group();
    for (const [L, geo, mat] of [[T.b, bushGeo, bushMat], [T.h, hedgeGeo, hedgeMat]]) {
      if (!L.length) continue;
      const im = new THREE.InstancedMesh(geo, mat, L.length);
      L.forEach(([m, c], i) => { im.setMatrixAt(i, m); im.setColorAt(i, c); });
      im.castShadow = !low; im.receiveShadow = true; im.frustumCulled = false;
      grp.add(im);
    }
    group.add(grp);
    tilesList.push({ m: grp, x: T.x, z: T.z, far: low ? 0.5 : 0.6 });
  }
}
