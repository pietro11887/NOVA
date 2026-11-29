// Nova City (guida libera): la pista "di riferimento" è il Gran Giro dei viali e del lungomare, ma si
// guida ovunque: la fisica chiede quota, superficie e ostacoli alla città (cityWorld.js), non al giro.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Track } from './track.js?v=254';
import { Scenery, ENV } from './scenery.js?v=254';
import { buildTrees } from './trees.js?v=254';
import * as tex from './textures.js?v=254';
import { CityWorld, terrain, lungoZ, LUNGO_HW, PROM_W, PORT_X, CITY_X, NORTH_Z, SEA_LEVEL, SUMMIT, rng } from './cityWorld.js?v=40a4b0f1';

let WORLD = null;
const world = () => (WORLD || (WORLD = new CityWorld()));

// definizione della "pista" per il gioco (selectTrack)
export function cityTrackDef() {
  const W = world();
  return {
    id: 'citta', name: 'NOVA CITY', points: W.loop(), xzScale: 1, hw: 8, street: false, city: true, town: true,
    data: {}, lineShift: 0, kerbW: 0.5, kerbH: 0.2, sponsors: [],
    // (corsia box nascosta: serve solo perché il gioco ne costruisce una per ogni pista)
    pit: { entry: 120, exit: 420, bypassFrom: 1e9, bypassTo: -1e9, limitFrom: 140, limitTo: 400, laneD: -14, halfW: 3.0, boxFrom: 200, boxGap: 14, speed: 80 / 3.6, side: -1 },
    grid: { pole: 200, gap: 8, lat: 3.0 },
  };
}

// ---------------------------------------------------------------- pista
export class CityTrack extends Track {
  constructor() {
    super();
    this.world = world();
    this.town = true;
    // il giro non ha muri: gli ostacoli sono i palazzi, gli alberi e i pali
    for (const s of this.samples) { s.wallL = s.wallR = s.wallLVis = s.wallRVis = 999; }
    this._s = {};
  }
  project(x, z, hint = -1, out = {}, win = 40) {
    super.project(x, z, hint, out, win);
    const W = this.world, s = W.surface(x, z, this._s);
    out.wx = x; out.wz = z; out.y = s.y; out.cityH = s.h; out.cityT = s.type;
    // pendenza vera del terreno (la gravità tira verso valle)
    const e = 0.6, gx = (W.ground(x + e, z) - W.ground(x - e, z)) / (2 * e), gz = (W.ground(x, z + e) - W.ground(x, z - e)) / (2 * e), g = Math.hypot(gx, gz);
    out.slope = g; if (g > 1e-5) { out.tx = gx / g; out.tz = gz / g; }
    out.bank = 0;
    return out;
  }
  surface(pr, out = {}) {
    out.h = pr.cityH ?? 0; out.type = pr.cityT ?? 0; out.wall = 999;
    return out;
  }
  // ostacolo sotto il punto (per la fisica)
  solid(x, z, out) { return this.world.solidAt(x, z, out); }
  build() { return this.group; }
}

// ---------------------------------------------------------------- geometrie
class Bucket {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; }
  quad(a, b, c, d, nx, ny, nz, ua, ub, uc, ud, col) {
    // a b c d in senso antiorario visti dalla normale
    for (const [P, U] of [[a, ua], [b, ub], [c, uc], [a, ua], [c, uc], [d, ud]]) {
      this.p.push(P[0], P[1], P[2]); this.n.push(nx, ny, nz); this.u.push(U[0], U[1]); this.c.push(col.r, col.g, col.b);
    }
  }
  tri(a, b, c, nx, ny, nz, ua, ub, uc, col) {
    for (const [P, U] of [[a, ua], [b, ub], [c, uc]]) { this.p.push(P[0], P[1], P[2]); this.n.push(nx, ny, nz); this.u.push(U[0], U[1]); this.c.push(col.r, col.g, col.b); }
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    return g;
  }
  get empty() { return this.p.length === 0; }
}

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function finish(c, srgb = true) {
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4; return t;
}

// facciate: 4 campate (3 m) × 4 piani (3,2 m) per texture; versione accesa per la notte
function facadeTex(kind, night) {
  const [c, g] = canvas(512, 512), r = rng(kind === 'plaster' ? 11 : kind === 'glass' ? 12 : kind === 'house' ? 13 : 14);
  const B = 128;
  if (kind === 'glass') {
    g.fillStyle = night ? '#000' : '#cfd8de'; g.fillRect(0, 0, 512, 512);
    for (let fy = 0; fy < 4; fy++) for (let px = 0; px < 8; px++) {
      const x = px * 64, y = fy * 128;
      if (night) { if (r() < 0.45) { g.fillStyle = r() < 0.7 ? '#fff1d0' : '#d8ecff'; g.fillRect(x + 3, y + 10, 58, 112); } continue; }
      const gr = g.createLinearGradient(x, y, x + 40, y + 128);
      const v = 70 + r() * 40;
      gr.addColorStop(0, `rgb(${v * 0.75},${v * 0.95},${v * 1.15})`); gr.addColorStop(1, `rgb(${v * 0.45},${v * 0.6},${v * 0.78})`);
      g.fillStyle = gr; g.fillRect(x + 3, y + 10, 58, 112);
      g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(x + 3, y + 10, 20, 112);
    }
    if (!night) { g.fillStyle = '#8b959c'; for (let fy = 0; fy < 4; fy++) g.fillRect(0, fy * 128, 512, 10); }
    return finish(c);
  }
  if (kind === 'metal') {
    g.fillStyle = night ? '#000' : '#e6e9eb'; g.fillRect(0, 0, 512, 512);
    if (!night) for (let x = 0; x < 512; x += 8) { g.fillStyle = 'rgba(0,0,0,0.13)'; g.fillRect(x, 0, 3, 512); g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(x + 4, 0, 2, 512); }
    for (let x = 0; x < 512; x += 64) { g.fillStyle = night ? (r() < 0.3 ? '#cfe4ff' : '#000') : '#3d4650'; g.fillRect(x + 6, 40, 52, 26); }
    if (!night) { g.fillStyle = 'rgba(60,40,20,0.12)'; g.fillRect(0, 470, 512, 42); }
    return finish(c);
  }
  // intonaco: finestre con persiane (verdi o marroni), davanzali, cornici tra i piani
  g.fillStyle = night ? '#000' : '#f4f1ea'; g.fillRect(0, 0, 512, 512);
  if (!night) for (let k = 0; k < 3000; k++) { const v = 200 + r() * 55; g.fillStyle = `rgba(${v},${v - 6},${v - 14},0.25)`; g.fillRect(r() * 512, r() * 512, 2 + r() * 3, 2 + r() * 3); }
  const shut = kind === 'house' ? ['#6f4b2e', '#4f6b3c', '#8a8f93'] : ['#3f6d45', '#5a7d4c', '#6b4a33', '#3e5f6d'];
  for (let fy = 0; fy < 4; fy++) {
    if (!night) { g.fillStyle = 'rgba(0,0,0,0.06)'; g.fillRect(0, fy * B + 124, 512, 4); }
    for (let bx = 0; bx < 4; bx++) {
      const x = bx * B, y = fy * B, ww = kind === 'house' ? 40 : 46, wh = kind === 'house' ? 62 : 78, wx = x + (B - ww) / 2, wy = y + 24;
      if (night) { if (r() < 0.38) { g.fillStyle = r() < 0.8 ? '#ffcf86' : '#fff0d0'; g.fillRect(wx + 3, wy + 3, ww - 6, wh - 6); } continue; }
      g.fillStyle = '#e9e4da'; g.fillRect(wx - 5, wy - 5, ww + 10, wh + 12);          // cornice
      g.fillStyle = '#2f3740'; g.fillRect(wx, wy, ww, wh);                           // vetro
      g.fillStyle = 'rgba(170,190,210,0.25)'; g.fillRect(wx + 3, wy + 3, ww / 2 - 4, wh - 6);
      g.fillStyle = '#d9d3c6'; g.fillRect(wx + ww / 2 - 1.5, wy, 3, wh);            // montante
      const sc = shut[Math.floor(r() * shut.length)], st = r();
      g.fillStyle = sc;
      if (st < 0.35) { g.fillRect(wx, wy, ww, wh); g.fillStyle = 'rgba(0,0,0,0.25)'; for (let k = 4; k < wh; k += 6) g.fillRect(wx, wy + k, ww, 2); }
      else { g.fillRect(wx - 24, wy, 20, wh); g.fillRect(wx + ww + 4, wy, 20, wh); g.fillStyle = 'rgba(0,0,0,0.25)'; for (let k = 4; k < wh; k += 6) { g.fillRect(wx - 24, wy + k, 20, 2); g.fillRect(wx + ww + 4, wy + k, 20, 2); } }
      g.fillStyle = '#cfc8b8'; g.fillRect(wx - 8, wy + wh + 2, ww + 16, 6);           // davanzale
      if (kind === 'plaster' && fy % 2 === 1 && bx % 2 === 0 && r() < 0.5) {         // balcone con ringhiera
        g.fillStyle = '#c9c2b2'; g.fillRect(wx - 16, wy + wh + 2, ww + 32, 8);
        g.fillStyle = '#2b2b2b'; for (let k = wx - 14; k < wx + ww + 16; k += 5) g.fillRect(k, wy + wh - 22, 2, 24);
        g.fillRect(wx - 16, wy + wh - 24, ww + 32, 3);
      }
    }
  }
  return finish(c);
}
// piano terra: negozi con insegne e tende (8 negozi da 6 m)
function shopTex(night) {
  const [c, g] = canvas(2048, 256), r = rng(21);
  const names = ['BAR', 'PIZZERIA', 'FARMACIA', 'GELATERIA', 'PANETTERIA', 'TABACCHI', 'ALIMENTARI', 'LIBRERIA', 'OTTICA', 'CAFFÈ', 'BOUTIQUE', 'FIORI', 'PASTICCERIA', 'BANCA', 'TRATTORIA', 'EDICOLA'];
  const awn = ['#b3262d', '#2c6e49', '#1f4e79', '#c98b16', '#6d2f6b', '#a33f1d', '#2b2b2b', '#3a7ca5'];
  g.fillStyle = night ? '#000' : '#d8d0c0'; g.fillRect(0, 0, 2048, 256);
  for (let k = 0; k < 8; k++) {
    const x = k * 256, name = names[(k * 3 + 1) % names.length];
    if (night) {
      g.fillStyle = r() < 0.75 ? '#ffd9a0' : '#000'; g.fillRect(x + 22, 92, 212, 150);
      g.fillStyle = name === 'FARMACIA' ? '#2bd65a' : '#fff4e0'; g.font = 'bold 30px Arial'; g.textAlign = 'center'; g.fillText(name, x + 128, 62);
      continue;
    }
    g.fillStyle = '#c9bfae'; g.fillRect(x, 0, 18, 256); g.fillRect(x + 238, 0, 18, 256);
    g.fillStyle = '#ebe5d8'; g.fillRect(x + 18, 30, 220, 44);                      // insegna
    g.fillStyle = name === 'FARMACIA' ? '#1b9a44' : '#2b2b2b'; g.font = 'bold 30px Arial'; g.textAlign = 'center'; g.fillText(name, x + 128, 62);
    if (name === 'FARMACIA') { g.fillStyle = '#1fbf4f'; g.fillRect(x + 26, 40, 8, 24); g.fillRect(x + 18, 48, 24, 8); }
    const a = awn[k % awn.length];
    for (let s = 0; s < 11; s++) { g.fillStyle = s % 2 ? a : '#f3efe6'; g.fillRect(x + 18 + s * 20, 76, 20, 18); }
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x + 18, 94, 220, 6);
    g.fillStyle = '#2a3036'; g.fillRect(x + 24, 100, 140, 150);                     // vetrina
    g.fillStyle = 'rgba(180,200,215,0.22)'; g.fillRect(x + 28, 104, 60, 142);
    for (let q = 0; q < 6; q++) { g.fillStyle = `hsl(${r() * 360},45%,55%)`; g.fillRect(x + 34 + q * 21, 200 + r() * 20, 14, 30); }
    g.fillStyle = '#4a3a2c'; g.fillRect(x + 176, 110, 52, 146);                      // porta
    g.fillStyle = '#2a3036'; g.fillRect(x + 182, 118, 40, 90);
  }
  return finish(c);
}
function marbleTex() {
  const [c, g] = canvas(256, 256);
  g.fillStyle = '#f2efe8'; g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) { g.fillStyle = '#3c4146'; g.fillRect(0, y, 256, 12); }
  return finish(c);
}

// terreno: grana neutra (erba, sabbia e roccia prendono il colore dai vertici)
function groundTex() {
  const [c, g] = canvas(256, 256), r = rng(41);
  g.fillStyle = '#d8d8d8'; g.fillRect(0, 0, 256, 256);
  for (let k = 0; k < 9000; k++) { const v = 150 + r() * 105; g.fillStyle = `rgba(${v},${v},${v},0.5)`; g.fillRect(r() * 256, r() * 256, 1 + r() * 2, 1 + r() * 3); }
  for (let k = 0; k < 30; k++) { const x = r() * 256, y = r() * 256, rad = 15 + r() * 40, gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},0.1)`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); }
  return finish(c);
}

const _c = new THREE.Color();
function col(hex, jit = 0, r = Math.random) { _c.set(hex); if (jit) _c.offsetHSL(0, 0, (r() - 0.5) * jit); return _c.clone(); }

// ---------------------------------------------------------------- scenografia
export class CityScenery extends Scenery {
  setupLake() { }
  build() {
    const t0 = performance.now();
    this.sky();
    this.mountains();
    this.W = this.track.world;
    this.city();
    this.batch.flush(this.group);
    if (window.__perfLog) console.log('PERF città', Math.round(performance.now() - t0));
  }

  city() {
    const W = this.W, G = this.group, low = this.low, night = !!ENV.night, aniso = this.aniso;
    const R = rng(7);
    const std = (o) => new THREE.MeshStandardMaterial(o);
    // ---- materiali
    const asphT = tex.trackAsphalt(); asphT.anisotropy = aniso;
    const asph = std({ map: asphT, color: 0xa9a7a3, roughness: 0.9 });
    const walkT = tex.sidewalk(); walkT.anisotropy = aniso;
    const walk = std({ map: walkT, roughness: 0.9, vertexColors: true });
    const curb = std({ color: 0xb9b4aa, roughness: 0.8, side: THREE.DoubleSide });
    const grassT = groundTex(); grassT.anisotropy = aniso;
    const grass = std({ map: grassT, roughness: 1, vertexColors: true });
    const white = std({ color: 0xeeeeea, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.asph = asph;

    // ---- asfalto della città (un solo piano: gli isolati ci stanno sopra)
    {
      const sh = new THREE.Shape();
      sh.moveTo(-CITY_X, -NORTH_Z); sh.lineTo(CITY_X, -NORTH_Z);
      for (let x = CITY_X; x >= -CITY_X; x -= 10) sh.lineTo(x, -(lungoZ(x) + LUNGO_HW));
      sh.lineTo(-CITY_X, -(lungoZ(-CITY_X) + LUNGO_HW));
      const g = new THREE.ShapeGeometry(sh, 2); g.rotateX(-Math.PI / 2);
      const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 9, uv.getY(i) / 9);
      const m = new THREE.Mesh(g, asph); m.receiveShadow = true; G.add(m);
    }

    // ---- isolati: marciapiedi rialzati 12 cm, prato nei parchi e nei giardini
    const top = new Bucket(), side = new Bucket(), green = new Bucket(), lot = new Bucket();
    const WALK = { prom: 0xf1ead8, piazza: 0xe8d6b6, duomo: 0xeadcc2, port: 0xb9b9b4 };
    for (const b of W.blocks) {
      if (b.lot === 'yard') continue;
      const P = b.poly, Y = 0.12;
      let area = 0; for (let i = 0; i < P.length; i++) { const a = P[i], c = P[(i + 1) % P.length]; area += a[0] * c[1] - c[0] * a[1]; }
      const sgn = area > 0 ? 1 : -1;
      const sh = new THREE.Shape(P.map(([x, z]) => new THREE.Vector2(x, -z)));
      const g = new THREE.ShapeGeometry(sh); g.rotateX(-Math.PI / 2); g.translate(0, Y, 0);
      const pa = g.attributes.position, ua = g.attributes.uv, idx = g.index.array;
      const tint = col(WALK[b.lot] || 0xffffff, 0.04, R);
      for (let k = 0; k < idx.length; k++) {
        const i = idx[k];
        top.p.push(pa.getX(i), Y, pa.getZ(i)); top.n.push(0, 1, 0); top.u.push(ua.getX(i) / 3, ua.getY(i) / 3); top.c.push(tint.r, tint.g, tint.b);
      }
      for (let i = 0; i < P.length; i++) {
        const a = P[i], c = P[(i + 1) % P.length], dx = c[0] - a[0], dz = c[1] - a[1], l = Math.hypot(dx, dz);
        if (l < 1e-3) continue;
        const nx = sgn * dz / l, nz = -sgn * dx / l;
        side.quad([a[0], 0, a[1]], [c[0], 0, c[1]], [c[0], Y, c[1]], [a[0], Y, a[1]], -nx, 0, -nz, [0, 0], [l, 0], [l, 1], [0, 1], _c.set(0xffffff));
      }
      if (b.lot === 'parking') {
        // parcheggio: asfalto dentro il marciapiede
        const x0 = b.x0 + b.walk, x1 = b.x1 - b.walk, z0 = b.z0 + b.walk, z1 = b.z1 - b.walk, y = 0.124;
        lot.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], 0, 1, 0, [x0 / 9, z1 / 9], [x1 / 9, z1 / 9], [x1 / 9, z0 / 9], [x0 / 9, z0 / 9], _c.set(0xffffff));
      }
      if (b.lot === 'park' || b.garden) {
        const x0 = b.x0 + b.walk, x1 = b.x1 - b.walk, z0 = b.z0 + b.walk, z1 = b.z1 - b.walk, y = 0.125;
        const z1c = b.rect ? z1 : Math.min(z1, lungoZ((x0 + x1) / 2) - LUNGO_HW - b.walk);
        const gc = col(0x6f9447, 0.06, R);
        green.quad([x0, y, z1c], [x1, y, z1c], [x1, y, z0], [x0, y, z0], 0, 1, 0, [x0 / 6, z1c / 6], [x1 / 6, z1c / 6], [x1 / 6, z0 / 6], [x0 / 6, z0 / 6], gc);
      }
    }
    const addB = (bk, mat, shadow = false) => { if (bk.empty) return null; const m = new THREE.Mesh(bk.geo(), mat); m.receiveShadow = true; m.castShadow = shadow; G.add(m); return m; };
    addB(lot, std({ map: asphT, color: 0xa9a7a3, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
    addB(top, walk); addB(side, curb); addB(green, std({ map: grassT, roughness: 1, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));

    // ---- strada del monte (nastro d'asfalto sul pendio) e piazzale del belvedere
    const M = W.roads[W.roads.length - 1];
    {
      const bk = new Bucket(), P = M.pts, n = P.length, hw = M.hw;
      const pt = (i, sd) => {
        const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], tx = b[0] - a[0], tz = b[1] - a[1], l = Math.hypot(tx, tz);
        return [P[i][0] + (tz / l) * hw * sd, M.y[i] + 0.04, P[i][1] - (tx / l) * hw * sd];
      };
      for (let i = 0; i < n - 1; i++) {
        const L0 = pt(i, 1), R0 = pt(i, -1), L1 = pt(i + 1, 1), R1 = pt(i + 1, -1);
        bk.quad(R0, R1, L1, L0, 0, 1, 0, [R0[0] / 9, R0[2] / 9], [R1[0] / 9, R1[2] / 9], [L1[0] / 9, L1[2] / 9], [L0[0] / 9, L0[2] / 9], _c.set(0xffffff));
      }
      const g = bk.geo(); g.computeVertexNormals();
      const m = new THREE.Mesh(g, std({ map: asphT, color: 0xa9a7a3, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })); m.receiveShadow = true; G.add(m);
      const disc = new THREE.Mesh(new THREE.CircleGeometry(SUMMIT.r, 40).rotateX(-Math.PI / 2), m.material);
      disc.geometry.attributes.uv.array.forEach((v, i, a) => { a[i] = v * SUMMIT.r * 2 / 9; });
      disc.position.set(SUMMIT.x, M.summitY + 0.04, SUMMIT.z); disc.receiveShadow = true; G.add(disc);
    }

    // ---- terreno: collina vicina fitta, il resto rado; spiaggia; mare
    const inCity = (x, z) => Math.abs(x) < CITY_X - 0.5 && z > NORTH_Z + 0.5 && z < lungoZ(x) + LUNGO_HW + PROM_W - 0.5;
    const grid = (X0, X1, Z0, Z1, step, skip, drop) => {
      const nx = Math.round((X1 - X0) / step), nz = Math.round((Z1 - Z0) / step);
      const pos = new Float32Array((nx + 1) * (nz + 1) * 3), colr = new Float32Array((nx + 1) * (nz + 1) * 3), uv = new Float32Array((nx + 1) * (nz + 1) * 2);
      const nr = {};
      for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
        const x = X0 + i * step, z = Z0 + j * step, k = j * (nx + 1) + i;
        const y = W.ground(x, z, W.nearRoad(x, z, nr)) - drop;
        pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z; uv[k * 2] = x / 7; uv[k * 2 + 1] = z / 7;
        let c;
        const zl = lungoZ(x) + LUNGO_HW + PROM_W;
        if (z > zl && Math.abs(x) < 1000) c = x > PORT_X ? _c.set(0xa9a8a2) : _c.set(y < SEA_LEVEL ? 0xb49a6a : 0xe8d6a8);
        else { const v = 0.5 + 0.5 * Math.sin(x * 0.013 + z * 0.021) * Math.sin(x * 0.031 - z * 0.017); c = _c.setRGB(0.3 + v * 0.1, 0.45 + v * 0.07, 0.18 + v * 0.04); }
        colr[k * 3] = c.r; colr[k * 3 + 1] = c.g; colr[k * 3 + 2] = c.b;
      }
      const idx = [];
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
        const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
        const xs = [pos[a * 3], pos[b * 3]], zs = [pos[a * 3 + 2], pos[c * 3 + 2]];
        if (skip(xs[0], zs[0]) && skip(xs[1], zs[0]) && skip(xs[0], zs[1]) && skip(xs[1], zs[1])) continue;
        idx.push(a, c, b, b, c, d);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(colr, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      g.setIndex(idx); g.computeVertexNormals();
      // pendii ripidi: roccia
      const nrm = g.attributes.normal;
      for (let k = 0; k < nrm.count; k++) { const ny = nrm.getY(k); if (ny < 0.8) { const t = Math.min(1, (0.8 - ny) / 0.25); colr[k * 3] += (0.62 - colr[k * 3]) * t; colr[k * 3 + 1] += (0.56 - colr[k * 3 + 1]) * t; colr[k * 3 + 2] += (0.48 - colr[k * 3 + 2]) * t; } }
      const m = new THREE.Mesh(g, grass); m.receiveShadow = true; G.add(m);
      return m;
    };
    const NEAR = [-460, 460, -960, -360];
    const inNear = (x, z) => x > NEAR[0] && x < NEAR[1] && z > NEAR[2] && z < NEAR[3];
    const inBeach = (x, z) => Math.abs(x) < 1000 && z > lungoZ(x) + LUNGO_HW + PROM_W + 1 && z < lungoZ(x) + LUNGO_HW + PROM_W + 90;
    grid(NEAR[0], NEAR[1], NEAR[2], NEAR[3] + 8, low ? 6 : 4, inCity, 0.05);
    grid(-1000, 1000, 300, 560, 5, (x, z) => !inBeach(x, z) || inCity(x, z), 0.03);
    grid(-1700, 1700, -1700, 1100, low ? 32 : 20, (x, z) => inCity(x, z) || inNear(x, z) || inBeach(x, z), 0.2);
    {
      const sea = new THREE.Mesh(new THREE.PlaneGeometry(7000, 3200).rotateX(-Math.PI / 2), std({ color: 0x2b6a86, roughness: 0.08, metalness: 0.15, transparent: true, opacity: 0.9, envMapIntensity: 1.2 }));
      sea.position.set(0, SEA_LEVEL, 2000); G.add(sea);
      // muro della banchina del porto
      const bk = new Bucket();
      for (let x = PORT_X; x < 1000; x += 8) {
        const za = lungoZ(x) + LUNGO_HW + PROM_W + 58, zb = lungoZ(x + 8) + LUNGO_HW + PROM_W + 58;
        bk.quad([x, -7, za], [x + 8, -7, zb], [x + 8, 0.02, zb], [x, 0.02, za], 0, 0, 1, [0, 0], [1, 0], [1, 1], [0, 1], _c.set(0x9d9c96));
      }
      { const z0 = lungoZ(PORT_X) + LUNGO_HW + PROM_W; bk.quad([PORT_X, -7, z0], [PORT_X, -7, z0 + 58], [PORT_X, 0.02, z0 + 58], [PORT_X, 0.02, z0], -1, 0, 0, [0, 0], [1, 0], [1, 1], [0, 1], _c.set(0x9d9c96)); }
      addB(bk, std({ color: 0xffffff, vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }));
    }

    // ---- segnaletica orizzontale: mezzerie, corsie, zebre
    {
      const bk = new Bucket(), J = W.junctions, WH = _c.set(0xffffff).clone();
      const inJ = (x, z, m) => J.some(j => Math.abs(x - j.x) < j.ax + m && Math.abs(z - j.z) < j.az + m);
      const dash = (rd, s0, s1, off, w, y0) => {
        const a = W.along(rd, s0), b = W.along(rd, s1);
        if (inJ(a.x, a.z, 1.5) || inJ(b.x, b.z, 1.5)) return;
        const ya = (rd.kind === 'mountain' ? a.y + 0.05 : y0), yb = (rd.kind === 'mountain' ? b.y + 0.05 : y0);
        const P = (p, d, y) => [p.x + p.nx * d, y, p.z + p.nz * d];
        bk.quad(P(a, off - w / 2, ya), P(b, off - w / 2, yb), P(b, off + w / 2, yb), P(a, off + w / 2, ya), 0, 1, 0, [0, 0], [1, 0], [1, 1], [0, 1], WH);
      };
      for (const rd of W.roads) {
        const L = rd.len[rd.len.length - 1], wide = rd.kind === 'avenue' || rd.kind === 'lungo';
        for (let s = 0; s < L - 1; s += 3) {
          const s1 = Math.min(L, s + 3);
          if (wide) { dash(rd, s, s1, 0.12, 0.12, 0.012); dash(rd, s, s1, -0.12, 0.12, 0.012); }
          if (rd.kind === 'mountain') { dash(rd, s, s1, rd.hw - 0.3, 0.14, 0); dash(rd, s, s1, -rd.hw + 0.3, 0.14, 0); }
        }
        for (let s = 2; s < L - 4.5; s += 12) {
          if (wide) { dash(rd, s, s + 4.5, 3.55, 0.13, 0.012); dash(rd, s, s + 4.5, -3.55, 0.13, 0.012); }
          else dash(rd, s, s + 4.5, 0, 0.13, 0.012);
        }
      }
      // strisce pedonali appena fuori dagli incroci
      const zebra = (cx, cz, alongX, half) => {
        for (let k = -half + 0.6; k < half - 0.4; k += 1.1) {
          const x = alongX ? cx + k : cx, z = alongX ? cz : cz + k;
          const hx = alongX ? 0.28 : 1.5, hz = alongX ? 1.5 : 0.28;
          bk.quad([x - hx, 0.013, z + hz], [x + hx, 0.013, z + hz], [x + hx, 0.013, z - hz], [x - hx, 0.013, z - hz], 0, 1, 0, [0, 0], [1, 0], [1, 1], [0, 1], WH);
        }
      };
      for (const j of J) {
        if (j.kind === 'grid') {
          if (j.z > -360) zebra(j.x, j.z - j.az - 2.2, true, j.ax);
          zebra(j.x, j.z + j.az + 2.2, true, j.ax);
          zebra(j.x - j.ax - 2.2, j.z, false, j.az);
          zebra(j.x + j.ax + 2.2, j.z, false, j.az);
        } else zebra(j.x, j.z - j.az - 2.2, true, j.ax);
      }
      // stalli dei parcheggi: righe bianche tra un posto e l'altro, e in fondo
      for (const st of W.stalls) {
        const y = 0.13, zb = st.z - 2.5 * st.face, ze = st.z + 2.5 * st.face;
        for (const xl of [st.x - 1.3, st.x + 1.3]) bk.quad([xl - 0.06, y, Math.max(zb, ze)], [xl + 0.06, y, Math.max(zb, ze)], [xl + 0.06, y, Math.min(zb, ze)], [xl - 0.06, y, Math.min(zb, ze)], 0, 1, 0, [0, 0], [1, 0], [1, 1], [0, 1], WH);
        bk.quad([st.x - 1.3, y, zb + 0.06], [st.x + 1.3, y, zb + 0.06], [st.x + 1.3, y, zb - 0.06], [st.x - 1.3, y, zb - 0.06], 0, 1, 0, [0, 0], [1, 0], [1, 1], [0, 1], WH);
      }
      addB(bk, white);
    }

    // ---- palazzi
    this.buildings(night);
    // ---- lampioni, semafori, guard-rail, container
    this.streetFurniture(night);
    // ---- alberi
    this.cityTrees();
    // ---- monumenti e attrazioni
    this.landmarks(night);
  }

  buildings(night) {
    const W = this.W, G = this.group;
    const mk = (kind, o = {}) => {
      const map = facadeTex(kind, false); map.anisotropy = this.aniso;
      const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: kind === 'glass' ? 0.18 : 0.88, metalness: kind === 'glass' ? 0.25 : 0.02, envMapIntensity: kind === 'glass' ? 1.1 : 1, ...o });
      if (night) { m.emissiveMap = facadeTex(kind, true); m.emissive = new THREE.Color(0xffffff); m.emissiveIntensity = kind === 'glass' ? 0.9 : 1.1; }
      return m;
    };
    const M = { plaster: mk('plaster'), house: mk('house', { side: THREE.DoubleSide }), glass: mk('glass'), metal: mk('metal') };
    const shopM = new THREE.MeshStandardMaterial({ map: shopTex(false), roughness: 0.75, vertexColors: true });
    if (night) { shopM.emissiveMap = shopTex(true); shopM.emissive = new THREE.Color(0xffffff); shopM.emissiveIntensity = 0.55; }
    const roofM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide });
    const B = { plaster: new Bucket(), house: new Bucket(), glass: new Bucket(), metal: new Bucket(), shop: new Bucket(), roof: new Bucket() };
    const R = rng(99);
    const ROOF = new THREE.Color(0x8d8a84), TILE = [0xa9502f, 0xb4603a, 0x9a4a2c, 0x8f5a3c];
    for (const b of W.buildings) {
      const c = Math.cos(b.rot), s = Math.sin(b.rot), hw = b.w / 2, hd = b.d / 2;
      const C = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([u, v]) => [b.x + u * c - v * s, b.z + u * s + v * c]);
      const tint = new THREE.Color(b.color), white = new THREE.Color(0xffffff);
      const style = b.style, bk = B[style], wallTint = style === 'glass' ? tint : tint;
      const y0 = 0, gf = b.shop ? 4.4 : 0;
      let per = 0;
      for (let i = 0; i < 4; i++) {
        const a = C[i], e = C[(i + 1) % 4], dx = e[0] - a[0], dz = e[1] - a[1], l = Math.hypot(dx, dz), nx = dz / l, nz = -dx / l;
        // (gli angoli sono in senso orario visti dall'alto con z a sud: la normale verso l'esterno è (dz, -dx))
        const u0 = per, u1 = per + l;
        // (vista da fuori: e a sinistra, a a destra; la texture scorre da sinistra a destra)
        if (gf) B.shop.quad([e[0], y0, e[1]], [a[0], y0, a[1]], [a[0], gf, a[1]], [e[0], gf, e[1]], nx, 0, nz, [u0 / 48, 0], [u1 / 48, 0], [u1 / 48, 1], [u0 / 48, 1], white);
        const vs = style === 'glass' || style === 'metal' ? 12.8 : 12.8;
        const v0 = 0, v1 = (b.h - gf) / vs;
        bk.quad([e[0], gf, e[1]], [a[0], gf, a[1]], [a[0], b.h, a[1]], [e[0], b.h, e[1]], nx, 0, nz, [u0 / 12, v0], [u1 / 12, v0], [u1 / 12, v1], [u0 / 12, v1], wallTint);
        per += l;
      }
      if (b.roof === 'gable') {
        // tetto a due falde, colmo sul lato lungo
        const long = b.w >= b.d, rh = Math.min(b.w, b.d) * 0.32, H = b.h;
        const P = (u, v, y) => [b.x + u * c - v * s, y, b.z + u * s + v * c];
        const tc = new THREE.Color(TILE[Math.floor(R() * TILE.length)]);
        const ov = 0.5;
        if (long) {
          const r0 = P(-hw - ov, 0, H + rh), r1 = P(hw + ov, 0, H + rh);
          const fA = P(-hw - ov, -hd - ov, H - 0.15), fB = P(hw + ov, -hd - ov, H - 0.15), bA = P(-hw - ov, hd + ov, H - 0.15), bB = P(hw + ov, hd + ov, H - 0.15);
          const n1 = new THREE.Vector3().crossVectors(new THREE.Vector3(...r1).sub(new THREE.Vector3(...fB)), new THREE.Vector3(...fA).sub(new THREE.Vector3(...fB))).normalize();
          B.roof.quad(fA, fB, r1, r0, n1.x, n1.y, n1.z, [0, 0], [1, 0], [1, 1], [0, 1], tc);
          const n2 = new THREE.Vector3().crossVectors(new THREE.Vector3(...r0).sub(new THREE.Vector3(...bA)), new THREE.Vector3(...bB).sub(new THREE.Vector3(...bA))).normalize();
          B.roof.quad(bB, bA, r0, r1, n2.x, n2.y, n2.z, [0, 0], [1, 0], [1, 1], [0, 1], tc);
          for (const sg of [-1, 1]) { const ea = P(sg * hw, -hd * sg, H), eb = P(sg * hw, hd * sg, H), et = P(sg * hw, 0, H + rh); bk.tri(eb, ea, et, sg * c, 0, sg * s, [b.d / 12, 0], [0, 0], [b.d / 24, rh / 12.8], tint); }
        } else {
          const r0 = P(0, -hd - ov, H + rh), r1 = P(0, hd + ov, H + rh);
          const lA = P(-hw - ov, -hd - ov, H - 0.15), lB = P(-hw - ov, hd + ov, H - 0.15), rA = P(hw + ov, -hd - ov, H - 0.15), rB = P(hw + ov, hd + ov, H - 0.15);
          const n1 = new THREE.Vector3().crossVectors(new THREE.Vector3(...lA).sub(new THREE.Vector3(...lB)), new THREE.Vector3(...r1).sub(new THREE.Vector3(...lB))).normalize();
          B.roof.quad(lB, lA, r0, r1, n1.x, n1.y, n1.z, [0, 0], [1, 0], [1, 1], [0, 1], tc);
          const n2 = new THREE.Vector3().crossVectors(new THREE.Vector3(...rB).sub(new THREE.Vector3(...rA)), new THREE.Vector3(...r0).sub(new THREE.Vector3(...rA))).normalize();
          B.roof.quad(rA, rB, r1, r0, n2.x, n2.y, n2.z, [0, 0], [1, 0], [1, 1], [0, 1], tc);
          for (const sg of [-1, 1]) { const ea = P(hw * sg, sg * hd, H), eb = P(-hw * sg, sg * hd, H), et = P(0, sg * hd, H + rh); bk.tri(eb, ea, et, -sg * s, 0, sg * c, [b.w / 12, 0], [0, 0], [b.w / 24, rh / 12.8], tint); }
        }
      } else {
        const rc = ROOF.clone().offsetHSL(0, 0, (R() - 0.5) * 0.08);
        B.roof.quad([C[3][0], b.h, C[3][1]], [C[2][0], b.h, C[2][1]], [C[1][0], b.h, C[1][1]], [C[0][0], b.h, C[0][1]], 0, 1, 0, [0, 0], [1, 0], [1, 1], [0, 1], rc);
        // impianti sul tetto
        const nU = b.tower ? 3 : R() < 0.5 ? 1 : 0;
        for (let k = 0; k < nU; k++) {
          const u = (R() - 0.5) * b.w * 0.5, v = (R() - 0.5) * b.d * 0.5, sx = 2 + R() * (b.tower ? 8 : 3), sz = 2 + R() * (b.tower ? 8 : 3), sy = 1.5 + R() * (b.tower ? 4 : 1.5);
          this.batch.add(new THREE.BoxGeometry(sx, sy, sz), this.colored, new THREE.Matrix4().compose(new THREE.Vector3(b.x + u * c - v * s, b.h + sy / 2, b.z + u * s + v * c), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -b.rot), new THREE.Vector3(1, 1, 1)), b.tower ? 0x9ea4a8 : 0xa9a49a);
        }
      }
    }
    const add = (bk, mat) => { if (bk.empty) return; const m = new THREE.Mesh(bk.geo(), mat); m.castShadow = true; m.receiveShadow = true; G.add(m); };
    add(B.plaster, M.plaster); add(B.house, M.house); add(B.glass, M.glass); add(B.metal, M.metal); add(B.shop, shopM);
    add(B.roof, roofM);
  }

  streetFurniture(night) {
    const W = this.W, G = this.group;
    const metal = new THREE.MeshStandardMaterial({ color: 0x3f4448, metalness: 0.5, roughness: 0.5 });
    const glow = new THREE.MeshStandardMaterial({ color: 0xfff6e0, emissive: new THREE.Color(night ? 0xffe6b0 : 0x000000), emissiveIntensity: night ? 3 : 0, roughness: 0.4 });
    const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), m = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
    // lampioni: palo, braccio, lampada
    {
      const L = W.lamps, H = 7.5;
      const pole = new THREE.CylinderGeometry(0.07, 0.11, H, 5, 1, true).translate(0, H / 2, 0);
      const arm = new THREE.BoxGeometry(0.08, 0.08, 1.6).translate(0, H - 0.1, 0.8);
      const head = new THREE.BoxGeometry(0.34, 0.12, 0.62).translate(0, H - 0.18, 1.5);
      const geo = mergeGeometries([pole, arm]);
      const im = new THREE.InstancedMesh(geo, metal, L.length), ih = new THREE.InstancedMesh(head, glow, L.length);
      L.forEach((l, i) => { q.setFromAxisAngle(up, Math.atan2(l.ax, l.az)); m.compose(new THREE.Vector3(l.x, l.y, l.z), q, one); im.setMatrixAt(i, m); ih.setMatrixAt(i, m); });
      im.castShadow = !this.low; G.add(im, ih);
      if (night) {
        // alone delle lampade (di notte si vedono da lontano)
        const cv = document.createElement('canvas'); cv.width = cv.height = 64;
        const cx = cv.getContext('2d'), gr = cx.createRadialGradient(32, 32, 0, 32, 32, 32);
        gr.addColorStop(0, 'rgba(255,240,210,1)'); gr.addColorStop(0.25, 'rgba(255,220,170,0.35)'); gr.addColorStop(1, 'rgba(255,210,150,0)');
        cx.fillStyle = gr; cx.fillRect(0, 0, 64, 64);
        const pts = L.map(l => { q.setFromAxisAngle(up, Math.atan2(l.ax, l.az)); return new THREE.Vector3(0, H - 0.3, 1.5).applyQuaternion(q).add(new THREE.Vector3(l.x, l.y, l.z)); });
        const pg = new THREE.BufferGeometry().setFromPoints(pts);
        const glowP = new THREE.Points(pg, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(cv), size: 5, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffffff }));
        glowP.frustumCulled = false; G.add(glowP);
        // pozze di luce sull'asfalto sotto ogni lampione
        const pool = new THREE.CanvasTexture(cv);
        const pm = new THREE.MeshBasicMaterial({ map: pool, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffd9a0, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
        const ip = new THREE.InstancedMesh(new THREE.PlaneGeometry(14, 14).rotateX(-Math.PI / 2), pm, L.length);
        L.forEach((l, i) => { m.makeTranslation(pts[i].x, l.y + 0.03, pts[i].z); ip.setMatrixAt(i, m); });
        ip.frustumCulled = false; G.add(ip);
      }
    }
    // semafori: palo, scatola, tre luci che cambiano
    {
      const S = W.lights, n = S.length;
      const pole = new THREE.CylinderGeometry(0.07, 0.07, 3.4, 5, 1, true).translate(0, 1.7, 0);
      const box = new THREE.BoxGeometry(0.32, 0.95, 0.26).translate(0, 3.0, 0.12);
      const im = new THREE.InstancedMesh(mergeGeometries([pole, box]), new THREE.MeshStandardMaterial({ color: 0x2a2d30, roughness: 0.6 }), n);
      const bulb = new THREE.CircleGeometry(0.11, 8);
      const bm = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
      const lamps = [0, 1, 2].map(() => new THREE.InstancedMesh(bulb, bm, n));
      S.forEach((l, i) => {
        // V: palo a sud-est guarda a sud, a nord-ovest guarda a nord; H: a sud-ovest guarda a ovest, a nord-est guarda a est
        const face = l.sx === l.sz ? (l.sz > 0 ? 0 : Math.PI) : (l.sx < 0 ? -Math.PI / 2 : Math.PI / 2);
        l.group = l.sx === l.sz ? 'V' : 'H';
        q.setFromAxisAngle(up, face); m.compose(new THREE.Vector3(l.x, 0.12, l.z), q, one); im.setMatrixAt(i, m);
        [3.3, 3.0, 2.7].forEach((y, k) => { const p = new THREE.Vector3(0, y, 0.26).applyQuaternion(q).add(new THREE.Vector3(l.x, 0.12, l.z)); lamps[k].setMatrixAt(i, new THREE.Matrix4().compose(p, q, one)); lamps[k].setColorAt(i, new THREE.Color(0x222222)); });
      });
      G.add(im, ...lamps);
      const ON = [new THREE.Color(4, 0.25, 0.15), new THREE.Color(4, 2.4, 0.2), new THREE.Color(0.3, 4, 0.8)], OFF = [new THREE.Color(0x3a1210), new THREE.Color(0x3a2a10), new THREE.Color(0x103a1a)];
      let last = -1;
      this.animated.push(t => {
        W.clock = t;           // (il traffico guarda gli stessi semafori)
        const k = Math.floor(t * 4); if (k === last) return; last = k;
        S.forEach((l, i) => {
          const st = W.lightState(l.j, l.group, t);       // 0 rosso, 1 giallo, 2 verde
          for (let c = 0; c < 3; c++) lamps[c].setColorAt(i, (st === 0 && c === 0) || (st === 1 && c === 1) || (st === 2 && c === 2) ? ON[c] : OFF[c]);
        });
        for (const L of lamps) L.instanceColor.needsUpdate = true;
      });
    }
    // guard-rail della strada del monte
    if (W.rails.length) {
      const beam = new THREE.BoxGeometry(4.1, 0.32, 0.08).translate(0, 0.62, 0);
      const post = new THREE.BoxGeometry(0.1, 0.75, 0.1).translate(-1.9, 0.37, 0.05);
      const im = new THREE.InstancedMesh(mergeGeometries([beam, post]), new THREE.MeshStandardMaterial({ color: 0xb9bec2, metalness: 0.7, roughness: 0.35 }), W.rails.length);
      W.rails.forEach((r, i) => { q.setFromAxisAngle(up, -r.a); m.compose(new THREE.Vector3(r.x, r.y, r.z), q, one); im.setMatrixAt(i, m); });
      im.castShadow = true; G.add(im);
    }
    // container (porto e piazzali)
    {
      const Bx = W.props.filter(p => p.type === 'box');
      const ctex = (() => { const [c, g] = canvas(256, 64); g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 64); for (let x = 0; x < 256; x += 6) { g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(x, 0, 2, 64); } g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(0, 0, 256, 3); g.fillRect(0, 61, 256, 3); return finish(c); })();
      const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ map: ctex, roughness: 0.7, metalness: 0.2 }), Bx.length);
      Bx.forEach((b, i) => { q.setFromAxisAngle(up, -b.rot); m.compose(new THREE.Vector3(b.x, b.y + 0.12 * 0, b.z), q, new THREE.Vector3(b.w, b.h, b.d)); im.setMatrixAt(i, m); im.setColorAt(i, new THREE.Color(b.color)); });
      im.castShadow = true; im.receiveShadow = true; G.add(im);
    }
  }

  cityTrees() {
    const W = this.W, R = rng(5);
    const budget = this.low ? 450 : this.ultra ? 99999 : 1500;
    // prima quelli della città, poi quelli della collina
    const list = W.trees.slice(0, budget);
    const L = { broad: [], pine: [], cypress: [] }, m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    const o = {};
    for (const t of list) {
      const s = W.surface(t.x, t.z, o), y = s.y + s.h;
      q.setFromAxisAngle(up, R() * 6.28);
      const k = t.s * (0.9 + R() * 0.2);
      m.compose(new THREE.Vector3(t.x, y, t.z), q, new THREE.Vector3(k, k * (0.9 + R() * 0.2), k));
      const c = new THREE.Color().setHSL(t.kind === 'broad' ? 0.24 + R() * 0.05 : 0.3, t.kind === 'broad' ? 0.3 : 0.22, 0.62 + R() * 0.12);
      L[t.kind].push([m.clone(), c]);
    }
    const T = buildTrees(this.group, L, { shadows: !this.low });
    this.animated.push(t => T.update(t));
  }

  landmarks(night) {
    const W = this.W, G = this.group, std = o => new THREE.MeshStandardMaterial(o);
    const stone = std({ color: 0xd8d2c4, roughness: 0.85 });
    for (const p of W.props) {
      if (p.type === 'fountain') {
        const g = new THREE.Group(); g.position.set(p.x, 0.12, p.z);
        const basin = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 6.4, 0.7, 40, 1, true), stone);
        basin.position.y = 0.35; g.add(basin);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(6.2, 0.25, 6, 40).rotateX(Math.PI / 2), stone); rim.position.y = 0.7; g.add(rim);
        const water = new THREE.Mesh(new THREE.CircleGeometry(6.1, 40).rotateX(-Math.PI / 2), std({ color: 0x4f97b0, roughness: 0.05, metalness: 0.2 })); water.position.y = 0.55; g.add(water);
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.9, 3, 12), stone); col.position.y = 1.5; g.add(col);
        const bowl = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 0.8, 0.5, 20), stone); bowl.position.y = 3.1; g.add(bowl);
        const jet = new THREE.Mesh(new THREE.ConeGeometry(0.9, 3.2, 14, 1, true), std({ color: 0xdff3ff, transparent: true, opacity: 0.55, roughness: 0.1, side: THREE.DoubleSide, depthWrite: false }));
        jet.position.y = 4.9; jet.rotation.x = Math.PI; g.add(jet);
        this.animated.push(t => { jet.scale.set(1 + 0.08 * Math.sin(t * 7), 1 + 0.12 * Math.sin(t * 5.3), 1 + 0.08 * Math.sin(t * 6.1)); });
        g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
        G.add(g);
      } else if (p.type === 'pond') {
        const water = new THREE.Mesh(new THREE.CircleGeometry(p.r, 36).rotateX(-Math.PI / 2), std({ color: 0x3f7f8f, roughness: 0.05, metalness: 0.2 }));
        water.position.set(p.x, 0.16, p.z); G.add(water);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(p.r, 0.3, 6, 36).rotateX(Math.PI / 2), stone); rim.position.set(p.x, 0.2, p.z); G.add(rim);
      } else if (p.type === 'duomo') this.duomo(p, stone);
      else if (p.type === 'antenna') {
        const y0 = W.ground(p.x, p.z), g = new THREE.Group(); g.position.set(p.x, y0, p.z);
        const red = std({ color: 0xc23b2a, roughness: 0.6 }), wh = std({ color: 0xf0f0f0, roughness: 0.6 });
        for (let k = 0; k < 8; k++) { const sgm = new THREE.Mesh(new THREE.CylinderGeometry(1.6 - k * 0.17, 1.75 - k * 0.17, 6, 8), k % 2 ? wh : red); sgm.position.y = 3 + k * 6; g.add(sgm); }
        const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 10, 6), red); tip.position.y = 53; g.add(tip);
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.3, 0.2), toneMapped: false })); lamp.position.y = 58.2; g.add(lamp);
        this.animated.push(t => { lamp.visible = (t % 1.6) < 0.8; });
        g.traverse(o => { if (o.isMesh) o.castShadow = true; }); G.add(g);
      } else if (p.type === 'sign') {
        // scritta NOVA CITY sulla collina, lettere bianche giganti
        const [c, g] = canvas(1024, 160); g.fillStyle = '#fff'; g.font = 'bold 150px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('NOVA CITY', 512, 84);
        const t = finish(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
        const y0 = W.ground(p.x, p.z);
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(130, 20), std({ map: t, transparent: true, alphaTest: 0.4, roughness: 0.6, side: THREE.DoubleSide, emissive: new THREE.Color(night ? 0xffffff : 0x000000), emissiveMap: night ? t : null, emissiveIntensity: night ? 0.8 : 0 }));
        mesh.position.set(p.x, y0 + 9, p.z); mesh.rotation.x = -0.25; mesh.castShadow = true; G.add(mesh);
      } else if (p.type === 'wheel') this.ferris(p, night);
      else if (p.type === 'crane') this.crane(p);
      else if (p.type === 'ship') this.ship(p);
    }
  }

  duomo(p, stone) {
    const G = this.group, mt = marbleTex(); mt.repeat.set(4, 2);
    const marble = new THREE.MeshStandardMaterial({ map: mt, roughness: 0.6 });
    const g = new THREE.Group(); g.position.set(p.x, 0.12, p.z);
    const nave = new THREE.Mesh(new THREE.BoxGeometry(24, 22, 60), marble); nave.position.set(0, 11, 2); g.add(nave);
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 13.5, 8, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 2.45), new THREE.MeshStandardMaterial({ color: 0xa65a3a, roughness: 0.8 }));
    roof.position.set(0, 26, 2); g.add(roof);
    const front = new THREE.Mesh(new THREE.BoxGeometry(28, 30, 3), marble); front.position.set(0, 15, 33); g.add(front);
    const rose = new THREE.Mesh(new THREE.CircleGeometry(3.2, 24), new THREE.MeshStandardMaterial({ color: 0x3a4f8a, roughness: 0.3, metalness: 0.3 })); rose.position.set(0, 21, 34.6); g.add(rose);
    const door = new THREE.Mesh(new THREE.PlaneGeometry(5, 8), new THREE.MeshStandardMaterial({ color: 0x4a3524 })); door.position.set(0, 4, 34.6); g.add(door);
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(12, 12, 9, 24), marble); drum.position.set(0, 26.5, -14); g.add(drum);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(12.5, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xb25a36, roughness: 0.75 }));
    dome.position.set(0, 31, -14); dome.scale.y = 1.25; g.add(dome);
    const lan = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2, 5, 12), marble); lan.position.set(0, 48, -14); g.add(lan);
    const bell = new THREE.Mesh(new THREE.BoxGeometry(8.5, 56, 8.5), marble); bell.position.set(26, 28, 16); g.add(bell);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(6.5, 8, 4).rotateY(Math.PI / 4), new THREE.MeshStandardMaterial({ color: 0x8a8f86, roughness: 0.6 })); tip.position.set(26, 60, 16); g.add(tip);
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    G.add(g); void stone;
  }

  ferris(p, night) {
    const G = this.group, g = new THREE.Group(), H = 27, Rr = 22;
    g.position.set(p.x, -0.1, p.z);
    const steel = new THREE.MeshStandardMaterial({ color: 0xeeeeee, metalness: 0.5, roughness: 0.4 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, H * 1.08, 8), steel);
      leg.position.set(sx * 6, H / 2, sz * 2.2); leg.rotation.z = -sx * 0.22; g.add(leg);
    }
    const wheel = new THREE.Group(); wheel.position.y = H;
    for (const sz of [-1.4, 1.4]) { const rim = new THREE.Mesh(new THREE.TorusGeometry(Rr, 0.28, 6, 64), steel); rim.position.z = sz; wheel.add(rim); }
    const N = 18, cabCols = [0xd9483b, 0xf2b134, 0x3f8fd8, 0x46b36b, 0xa45bd6, 0xf27e34];
    for (let k = 0; k < N; k++) {
      const a = k / N * Math.PI * 2;
      const sp = new THREE.Mesh(new THREE.BoxGeometry(0.16, Rr, 0.16), steel); sp.position.set(Math.cos(a) * Rr / 2, Math.sin(a) * Rr / 2, 0); sp.rotation.z = a - Math.PI / 2; wheel.add(sp);
    }
    const cabs = [];
    for (let k = 0; k < N; k++) {
      const cab = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.4, 2.2), new THREE.MeshStandardMaterial({ color: cabCols[k % cabCols.length], roughness: 0.5, emissive: new THREE.Color(night ? cabCols[k % cabCols.length] : 0), emissiveIntensity: night ? 0.6 : 0 }));
      g.add(cab); cabs.push([cab, k / N * Math.PI * 2]);
    }
    if (night) for (const rim of wheel.children.slice(0, 2)) rim.material = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: new THREE.Color(0xffd27a), emissiveIntensity: 2 });
    g.add(wheel);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 4, 12).rotateX(Math.PI / 2), steel); hub.position.y = H; g.add(hub);
    this.animated.push(t => {
      const a0 = t * 0.05; wheel.rotation.z = a0;
      for (const [c, a] of cabs) c.position.set(Math.cos(a + a0) * Rr, H + Math.sin(a + a0) * Rr - 1.4, 0);
    });
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    G.add(g);
  }

  crane(p) {
    const G = this.group, g = new THREE.Group(); g.position.set(p.x, 0, p.z);
    const red = new THREE.MeshStandardMaterial({ color: 0xc7402d, roughness: 0.6, metalness: 0.3 }), wh = new THREE.MeshStandardMaterial({ color: 0xe8e8e2, roughness: 0.6 });
    for (const [dx, dz] of [[-9, -7], [9, -7], [-9, 7], [9, 7]]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(1.4, 38, 1.4), red); leg.position.set(dx, 19, dz); g.add(leg); }
    for (const dz of [-7, 7]) { const b = new THREE.Mesh(new THREE.BoxGeometry(20, 1.6, 1.6), red); b.position.set(0, 30, dz); g.add(b); }
    for (const dx of [-9, 9]) { const b = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.6, 16), red); b.position.set(dx, 12, 0); g.add(b); }
    const boom = new THREE.Mesh(new THREE.BoxGeometry(4, 3, 90), wh); boom.position.set(0, 40, 20); g.add(boom);
    const house = new THREE.Mesh(new THREE.BoxGeometry(8, 6, 10), wh); house.position.set(0, 45, -8); g.add(house);
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    G.add(g);
  }

  ship(p) {
    const G = this.group, g = new THREE.Group(); g.position.set(p.x, SEA_LEVEL, p.z);
    const hull = new THREE.Mesh(new THREE.BoxGeometry(150, 14, 24), new THREE.MeshStandardMaterial({ color: 0x1f3550, roughness: 0.6 })); hull.position.y = 2; g.add(hull);
    const belt = new THREE.Mesh(new THREE.BoxGeometry(150.2, 3, 24.2), new THREE.MeshStandardMaterial({ color: 0xa33a2c, roughness: 0.7 })); belt.position.y = -3.5; g.add(belt);
    const sup = new THREE.Mesh(new THREE.BoxGeometry(14, 16, 22), new THREE.MeshStandardMaterial({ color: 0xf1f1ec, roughness: 0.6 })); sup.position.set(-62, 17, 0); g.add(sup);
    const R = rng(3), cols = [0xc0392b, 0x2e86c1, 0x27ae60, 0xd68910, 0x7d3c98, 0x839192], list = [];
    for (let x = -50; x < 70; x += 12.6) for (let z = -9; z <= 9; z += 2.6) for (let y = 0; y < 2 + Math.floor(R() * 3); y++) list.push([x, 10.3 + y * 2.6, z, cols[Math.floor(R() * cols.length)]]);
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(12.2, 2.6, 2.45), new THREE.MeshStandardMaterial({ roughness: 0.7 }), list.length);
    list.forEach(([x, y, z, c], i) => { im.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, y, z)); im.setColorAt(i, new THREE.Color(c)); });
    g.add(im);
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    G.add(g);
  }
}
