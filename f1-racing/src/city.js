// Nova City (guida libera): la pista "di riferimento" è la circonvallazione del centro storico, ma si
// guida ovunque: la fisica chiede quota, superficie e ostacoli alla città (cityWorld.js), non al giro.
// La città è grande (circa 6 × 4 km): la grafica è divisa in riquadri e si disegna solo quella vicina.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Track } from './track.js?v=290';
import { Scenery, ENV } from './scenery.js?v=290';
import { buildTrees } from './trees.js?v=290';
import * as tex from './textures.js?v=290';
import { CityWorld, terrain, district, coastZ, shoreZ, COAST_HW, PROM_W, SEA_LEVEL, CURB, RIVER, RIVER_HW, BOUNDS, OLD, rng } from './cityWorld.js?v=a4e5a282';
import { GrassField, buildGreenery } from './cityGrass.js?v=290';

let WORLD = null;
const world = () => (WORLD || (WORLD = new CityWorld()));

// definizione della "pista" per il gioco (selectTrack)
export function cityTrackDef() {
  const W = world();
  return {
    id: 'citta', name: 'NOVA CITY', points: W.loop(), xzScale: 1, hw: 7.5, street: false, city: true, town: true,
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
    this._s = {}; this._g = {};
    this.yHint = null;          // quota della vettura (la mette la fisica): sopra un tunnel c'è un'altra strada
  }
  project(x, z, hint = -1, out = {}, win = 40) {
    super.project(x, z, hint, out, win);
    const W = this.world, yh = this.yHint, s = W.surface(x, z, this._s, yh);
    out.wx = x; out.wz = z; out.y = s.y; out.cityH = s.h; out.cityT = s.type; out.cityP = s.puddle;
    // pendenza vera (la gravità tira verso valle)
    const e = 0.6, g = this._g;
    const yx1 = W.surface(x + e, z, g, yh).y, yx0 = W.surface(x - e, z, g, yh).y, yz1 = W.surface(x, z + e, g, yh).y, yz0 = W.surface(x, z - e, g, yh).y;
    const gx = (yx1 - yx0) / (2 * e), gz = (yz1 - yz0) / (2 * e), gl = Math.min(0.6, Math.hypot(gx, gz));
    out.slope = gl; if (gl > 1e-5) { const l = Math.hypot(gx, gz); out.tx = gx / l; out.tz = gz / l; }
    out.bank = 0;
    return out;
  }
  surface(pr, out = {}) {
    out.h = pr.cityH ?? 0; out.type = pr.cityT ?? 0; out.puddle = pr.cityP || 0; out.wall = 999;
    return out;
  }
  // ostacolo sotto il punto (per la fisica)
  solid(x, z, out) { return this.world.solidAt(x, z, out, this.yHint); }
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

// asfalto di città: grigio consumato (più chiaro di quello delle piste), ghiaietto, rattoppi, crepe, macchie d'olio
function cityAsphTex() {
  const N = 512, [c, g] = canvas(N, N), r = rng(23);
  const img = g.createImageData(N, N), d = img.data;
  for (let i = 0; i < N * N; i++) {
    let v = 102 + (r() - 0.5) * 24; const q = r();
    if (q < 0.04) v += 28 + r() * 22; else if (q < 0.1) v -= 22 + r() * 12;
    d[i * 4] = v; d[i * 4 + 1] = v; d[i * 4 + 2] = v + 3; d[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  // velature larghe (usura, sole)
  for (let k = 0; k < 40; k++) { const x = r() * N, y = r() * N, rad = 30 + r() * 110, gr = g.createRadialGradient(x, y, 0, x, y, rad), l = r() < 0.5;
    gr.addColorStop(0, l ? 'rgba(255,250,240,0.10)' : 'rgba(20,20,25,0.13)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); }
  // rattoppi rettangolari più scuri con il bordo di catrame
  for (let k = 0; k < 2; k++) { const w = 60 + r() * 120, h = 40 + r() * 90, x = r() * (N - w), y = r() * (N - h);
    g.fillStyle = 'rgba(35,35,40,0.14)'; g.fillRect(x, y, w, h); g.strokeStyle = 'rgba(15,15,18,0.3)'; g.lineWidth = 2; g.strokeRect(x, y, w, h); }
  // crepe
  g.strokeStyle = 'rgba(20,20,22,0.35)'; g.lineWidth = 1;
  for (let k = 0; k < 7; k++) { let x = r() * N, y = r() * N; g.beginPath(); g.moveTo(x, y); for (let q = 0; q < 8; q++) { x += (r() - 0.5) * 30; y += (r() - 0.5) * 30; g.lineTo(x, y); } g.stroke(); }
  // macchie d'olio
  for (let k = 0; k < 8; k++) { const x = r() * N, y = r() * N, rad = 6 + r() * 18, gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, 'rgba(10,10,12,0.25)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); }
  return finish(c);
}

// fango: terra bagnata scura con croste più chiare, sassi, impronte di battistrada e lucido d'acqua
function mudTex() {
  const [c, g] = canvas(256, 256), r = rng(61);
  g.fillStyle = '#4a3726'; g.fillRect(0, 0, 256, 256);
  for (let k = 0; k < 70; k++) { const x = r() * 256, y = r() * 256, rad = 8 + r() * 40, gr = g.createRadialGradient(x, y, 0, x, y, rad), dry = r() < 0.45;
    gr.addColorStop(0, dry ? 'rgba(128,104,76,0.55)' : 'rgba(30,20,12,0.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); }
  for (let k = 0; k < 5000; k++) { const v = 40 + r() * 45; g.fillStyle = `rgba(${v + 18},${v + 4},${v - 10},0.55)`; g.fillRect(r() * 256, r() * 256, 1 + r() * 2, 1 + r() * 2); }
  for (let k = 0; k < 120; k++) { const v = 75 + r() * 35; g.fillStyle = `rgb(${v},${v - 8},${v - 20})`; g.beginPath(); g.ellipse(r() * 256, r() * 256, 1 + r() * 2.2, 1 + r() * 1.6, r() * 3, 0, 7); g.fill(); }
  // impronte di battistrada (tacchetti) in file
  for (let k = 0; k < 14; k++) { let x = r() * 256, y = r() * 256; const a = r() * 6.28, ca = Math.cos(a), sa = Math.sin(a);
    for (let q = 0; q < 26; q++) { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = 'rgba(25,16,9,0.35)'; g.fillRect(-7, -1.2, 5, 2.4); g.fillRect(2, -1.2, 5, 2.4); g.restore(); x += ca * 5 + sa * 0.3; y += sa * 5; } }
  for (let k = 0; k < 40; k++) { g.fillStyle = 'rgba(140,150,150,0.06)'; g.beginPath(); g.ellipse(r() * 256, r() * 256, 3 + r() * 10, 1 + r() * 3, r() * 3, 0, 7); g.fill(); }
  return finish(c);
}

// pavé: cubetti di pietra grigi e bruni
function cobbleTex() {
  const [c, g] = canvas(256, 256), r = rng(51);
  g.fillStyle = '#5d5852'; g.fillRect(0, 0, 256, 256);
  const S = 21;
  for (let j = 0; j < 256 / S + 1; j++) for (let i = 0; i < 256 / S + 1; i++) {
    const v = 110 + r() * 60, x = i * S + (j % 2) * S / 2 + (r() - 0.5) * 2, y = j * S + (r() - 0.5) * 2;
    g.fillStyle = `rgb(${v},${v - 6},${v - 14})`;
    g.beginPath(); g.ellipse(x, y, S * 0.46, S * 0.44, r(), 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.08)'; g.beginPath(); g.ellipse(x - 2, y - 2, S * 0.25, S * 0.2, 0, 0, 7); g.fill();
  }
  return finish(c);
}
// involucro convesso (catena monotona)
function convexHull(P) {
  const p = P.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], hi = [];
  for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (hi.length >= 2 && cr(hi[hi.length - 2], hi[hi.length - 1], q) <= 0) hi.pop(); hi.push(q); }
  hi.pop(); lo.pop();
  return lo.concat(hi);
}
// colore del terreno: lastricato in città, giardini, sabbia, roccia, bosco, fango vicino agli sterrati
function groundColor(W, x, z, y, r) {
  const v = 0.5 + 0.5 * Math.sin(x * 0.013 + z * 0.021) * Math.sin(x * 0.031 - z * 0.017);
  if (z > coastZ(x) + COAST_HW + 0.5) {
    if (x > 2320 && x < 3050) return [0.62, 0.62, 0.6];
    return y < SEA_LEVEL ? [0.62, 0.55, 0.4] : [0.9, 0.83, 0.64];
  }
  if (r && r.pc && r.road.surf === 'mud' && r.e < 7) return [0.36, 0.27, 0.19];
  if (r && r.pc && r.road.surf === 'dirt' && r.e < 4) return [0.52, 0.43, 0.32];
  const D = district(x, z), park = W.inPark(x, z);
  if (!park) {
    if (D === 'old') return [0.74 + v * 0.04, 0.67, 0.58];
    if (D === 'modern') return [0.66 + v * 0.03, 0.66, 0.67];
    if (D === 'ind') return [0.5 + v * 0.05, 0.5, 0.48];
    if (D === 'coast') return [0.76, 0.73, 0.66];
    if (D === 'mixed') return [0.68 + v * 0.04, 0.65, 0.6];
  }
  if (Math.hypot(x + 1060, z + 1380) < 130) return [0.6, 0.57, 0.52];
  if (D === 'mountain' && y > 150) return [0.42 + v * 0.06, 0.45, 0.3];
  if (D === 'mountain') return [0.26 + v * 0.08, 0.38 + v * 0.05, 0.18];
  return [0.32 + v * 0.1, 0.46 + v * 0.07, 0.2 + v * 0.04];
}

// ---------------------------------------------------------------- riquadri (si disegna solo la città vicina)
const TILE = 400;
class Tiles {
  constructor() { this.map = new Map(); this.list = []; }
  get(key, x, z) {
    const tx = Math.floor(x / TILE), tz = Math.floor(z / TILE), k = key + '|' + tx + ',' + tz;
    let b = this.map.get(k); if (!b) { b = new Bucket(); b.key = key; b.tx = tx; b.tz = tz; this.map.set(k, b); }
    return b;
  }
  flush(group, mats, opts = {}) {
    for (const b of this.map.values()) {
      if (b.empty) continue;
      const m = new THREE.Mesh(b.geo(), mats[b.key]);
      const o = opts[b.key] || {};
      m.receiveShadow = o.receive !== false; m.castShadow = !!o.cast;
      if (o.order != null) m.renderOrder = o.order;
      group.add(m);
      this.list.push({ m, x: (b.tx + 0.5) * TILE, z: (b.tz + 0.5) * TILE, far: o.far || 1 });
    }
    this.map.clear();
  }
}

// ---------------------------------------------------------------- scenografia
export class CityScenery extends Scenery {
  setupLake() { }
  setCamera(cam) { this.cam = cam; }
  build() {
    const t0 = performance.now();
    this.W = this.track.world;
    this.tiles = new Tiles();
    this.far = this.low ? 650 : this.ultra ? 1500 : 1000;
    this.sky();
    this.mountains();
    this.city();
    this.batch.flush(this.group);

    this.animated.push(() => this.cull());
    if (window.__perfLog) console.log('PERF città', Math.round(performance.now() - t0));
  }
  // riquadri lontani nascosti (la nebbia li copre comunque)
  cull() {
    if (!this.cam) return;
    const now = performance.now(), cx = this.cam.position.x, cz = this.cam.position.z;
    // ogni quarto di secondo (tempo vero, non fotogrammi), o subito se la telecamera è saltata lontano
    const jump = this._cx == null || Math.abs(cx - this._cx) + Math.abs(cz - this._cz) > 60;
    if (!jump && now - (this._cullAt || 0) < 250) return;
    this._cullAt = now; this._cx = cx; this._cz = cz;
    for (const t of this.tiles.list) { const R = this.far * t.far + TILE * 0.71; t.m.visible = (t.x - cx) ** 2 + (t.z - cz) ** 2 < R * R; }
  }
  // la telecamera è in galleria? (per spegnere il sole, come a Monaco)
  inTunnel(p) {
    const r = this.W.nearRoad(p.x, p.z, this._it || (this._it = {}), p.y - 1.5);
    return !!(r.pc && r.tun && r.e < 1 && p.y < r.y + 7);
  }

  city() {
    const W = this.W, G = this.group, night = !!ENV.night, aniso = this.aniso, T = this.tiles;
    const R = rng(7);
    const std = (o) => new THREE.MeshStandardMaterial(o);
    // ---- materiali
    const asphT = cityAsphTex(); asphT.anisotropy = aniso;
    const walkT = tex.sidewalk(); walkT.anisotropy = aniso;
    const gT = groundTex(); gT.anisotropy = aniso;
    const cobT = cobbleTex(); cobT.anisotropy = aniso;
    const mudT = mudTex(); mudT.anisotropy = aniso;
    const off = (n) => ({ polygonOffset: true, polygonOffsetFactor: -n, polygonOffsetUnits: -n });
    const M = {
      ground: std({ map: gT, roughness: 1, vertexColors: true }),
      asph: std({ map: asphT, color: 0xffffff, roughness: 0.88, vertexColors: true, ...off(1) }),
      cobble: std({ map: cobT, color: 0xffffff, roughness: 0.85, ...off(1) }),
      dirt: std({ map: gT, color: 0x9a7a55, roughness: 1, ...off(1) }),
      mud: std({ map: mudT, color: 0xffffff, roughness: 0.55, metalness: 0.0, ...off(1) }),
      mudRut: std({ map: mudT, color: 0xa89888, roughness: 0.22, metalness: 0.0, ...off(2) }),
      puddle: std({ color: 0x4d3b29, roughness: 0.1, metalness: 0.0, envMapIntensity: 0.55, transparent: true, opacity: 0.9, ...off(4) }),
      walk: std({ map: walkT, roughness: 0.9, vertexColors: true, ...off(2) }),
      curb: std({ color: 0x8e8a83, roughness: 0.8, side: THREE.DoubleSide }),
      curbTop: std({ map: walkT, color: 0xd9d5cc, roughness: 0.7, ...off(3) }),
      gutter: std({ map: asphT, color: 0x8a8782, roughness: 0.95, ...off(2) }),
      white: std({ color: 0xf4f4f0, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40 }),
      yellow: std({ color: 0xe8c23a, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40 }),
      concrete: std({ color: 0xa8a49c, roughness: 0.9, side: THREE.DoubleSide }),
      tunnel: std({ color: 0xc9c4b8, roughness: 0.8, side: THREE.DoubleSide }),
      water: std({ color: 0x2b6a86, roughness: 0.08, metalness: 0.15, transparent: true, opacity: 0.9, envMapIntensity: 1.2 }),
      river: std({ color: 0x3d6f6a, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.92 }),
      grass: std({ map: gT, color: 0x7fa45a, roughness: 1, ...off(2) }),
    };
    this.mats = M;
    const SURFM = { asphalt: 'asph', cobble: 'cobble', dirt: 'dirt', mud: 'mud' };
    const WH = new THREE.Color(0xffffff);
    const wuv = (x, z, k = 9) => [x / k, z / k];

    // ---- terreno a riquadri (più fitto in montagna); colori per quartiere
    this.terrainTiles();

    // ---- strade: nastri d'asfalto (o pavé, sterrato, fango), marciapiedi, cordoli, segnaletica
    const quadUp = (key, A, B, C, D, k = 9) => T.get(key, (A[0] + C[0]) / 2, (A[2] + C[2]) / 2).quad(A, B, C, D, 0, 1, 0, wuv(A[0], A[2], k), wuv(B[0], B[2], k), wuv(C[0], C[2], k), wuv(D[0], D[2], k), WH);
    const ribbon = (pc, s0, s1, d0, d1, dy, key, step = 4, tint = null, k = 9) => {
      if (s1 - s0 < 0.2) return;
      const n = Math.max(1, Math.ceil((s1 - s0) / step));
      let prev = null;
      for (let q = 0; q <= n; q++) {
        const p = W.along(pc, s0 + (s1 - s0) * q / n);
        const y = p.y + dy;
        const A = [p.x + p.nx * d0, y, p.z + p.nz * d0], B = [p.x + p.nx * d1, y, p.z + p.nz * d1];
        if (prev) {
          const b = T.get(key, p.x, p.z), c = tint || WH;
          // (normale in alto; giro antiorario visto dall'alto)
          const [P0, P1] = prev;
          if (d1 > d0) b.quad(P1, P0, A, B, 0, 1, 0, wuv(P1[0], P1[2], k), wuv(P0[0], P0[2], k), wuv(A[0], A[2], k), wuv(B[0], B[2], k), c);
          else b.quad(P0, P1, B, A, 0, 1, 0, wuv(P0[0], P0[2], k), wuv(P1[0], P1[2], k), wuv(B[0], B[2], k), wuv(A[0], A[2], k), c);
        }
        prev = [A, B];
      }
    };
    const curbStrip = (pc, s0, s1, d, y0, y1) => {
      const n = Math.max(1, Math.ceil((s1 - s0) / 4));
      let prev = null;
      for (let q = 0; q <= n; q++) {
        const p = W.along(pc, s0 + (s1 - s0) * q / n), x = p.x + p.nx * d, z = p.z + p.nz * d;
        if (prev) T.get('curb', x, z).quad([prev[0], prev[1] + y0, prev[2]], [x, p.y + y0, z], [x, p.y + y1, z], [prev[0], prev[1] + y1, prev[2]], p.nx, 0, p.nz, [0, 0], [1, 0], [1, 1], [0, 1], WH);
        prev = [x, p.y, z];
      }
    };
    const walkTint = col(0xffffff, 0, R), promTint = col(0xf1ead8, 0, R), oldTint = col(0xe8d6b6, 0, R);
    for (const pc of W.pieces) {
      const rd = pc.road, key = SURFM[rd.surf] || 'asph';
      // (si spezza dove cambia: galleria / ponte / normale, così i marciapiedi si fermano)
      const spans = []; let st = 0;
      for (let i = 1; i < pc.pts.length; i++) { const kind = pc.tunnel[i] ? 't' : pc.bridge[i] ? 'b' : 'n', prevK = pc.tunnel[i - 1] ? 't' : pc.bridge[i - 1] ? 'b' : 'n'; if (kind !== prevK) { spans.push([pc.len[st], pc.len[i - 1], prevK]); st = i - 1; } }
      spans.push([pc.len[st], pc.L, pc.tunnel[pc.pts.length - 1] ? 't' : pc.bridge[pc.pts.length - 1] ? 'b' : 'n']);
      for (const [a0, a1, kind] of spans) {
        const s0 = Math.max(a0, pc.s0), s1 = Math.min(a1, pc.s1); if (s1 <= s0) continue;
        // (ogni tratto d'asfalto ha la sua tinta: rifatto da poco più scuro, vecchio più chiaro e grigio)
        const at = key === 'asph' ? col(0xffffff, 0, R).multiplyScalar(0.8 + 0.22 * rng(pc.id * 7 + 3)()) : null;
        ribbon(pc, s0, s1, -pc.hw, pc.hw, 0.03, key, rd.kind === 'mountain' || rd.kind === 'dirt' || rd.closed ? 3 : 6, at, rd.surf === 'cobble' ? 4 : rd.surf === 'mud' ? 5 : 16);
        if (rd.surf === 'mud' && kind === 'n') {
          // solchi lasciati dalle ruote: strisce più scure e bagnate (lucide)
          const cs = [0.8].concat(pc.hw > 3.6 ? [2.6] : []);
          for (const cc of cs) for (const sd of [1, -1]) ribbon(pc, s0, s1, sd * (cc - 0.24), sd * (cc + 0.24), 0.036, 'mudRut', 3, null, 5);
        }
        if (kind === 'n' && rd.walk) {
          const tint = rd.kind === 'old' ? oldTint : walkTint;
          for (const sd of [1, -1]) {
            const w = rd.promenade && sd < 0 ? PROM_W : 3.6;
            ribbon(pc, s0, s1, sd * pc.hw, sd * (pc.hw + w), CURB, 'walk', 6, rd.promenade && sd < 0 ? promTint : tint, 3);
            curbStrip(pc, s0, s1, sd * pc.hw, 0, CURB);
            // lista di pietra in cima al cordolo e cunetta scura lungo il bordo della carreggiata
            ribbon(pc, s0, s1, sd * pc.hw, sd * (pc.hw + 0.32), CURB + 0.004, 'curbTop', 6, null, 1.2);
            ribbon(pc, s0, s1, sd * (pc.hw - 0.45), sd * pc.hw, 0.034, rd.surf === 'cobble' ? 'curbTop' : 'gutter', 6, null, rd.surf === 'cobble' ? 1.2 : 3);
          }
        }
        if (kind === 'b') this.bridgeDeck(pc, s0, s1);
        if (kind === 't') this.tunnelTube(pc, s0, s1);
      }
      // segnaletica
      this.markings(pc);
    }
    // pozzanghere sulle strade di fango: ovali dal bordo irregolare, acqua torbida che riflette il cielo
    for (const P of W.puddles || []) {
      const b = T.get('puddle', P.x, P.z), N = 18, y = P.y + 0.05, Rr = rng(Math.floor(P.x * 7 + P.z * 13)), pts = [];
      const so = {}, yAt = (x, z) => W.surface(x, z, so, P.y).y + 0.05;
      for (let k = 0; k < N; k++) { const a = k / N * Math.PI * 2, w = 0.82 + Rr() * 0.3, u = Math.cos(a) * P.a * w, v = Math.sin(a) * P.b * w, x = P.x + u * P.c - v * P.s, z = P.z + u * P.s + v * P.c; pts.push([x, z, yAt(x, z)]); }
      const yc = yAt(P.x, P.z); void y;
      for (let k = 0; k < N; k++) {
        const A = pts[k], B = pts[(k + 1) % N];
        const cr = (A[0] - P.x) * (B[1] - P.z) - (A[1] - P.z) * (B[0] - P.x);
        const C = [P.x, yc, P.z], AA = [A[0], A[2], A[1]], BB = [B[0], B[2], B[1]];
        if (cr < 0) b.tri(C, AA, BB, 0, 1, 0, [0, 0], [1, 0], [1, 1], WH); else b.tri(C, BB, AA, 0, 1, 0, [0, 0], [1, 1], [1, 0], WH);
      }
    }
    // incroci: toppa d'asfalto (involucro dei bracci) e angoli dei marciapiedi
    for (const n of W.nodes) {
      if (n.r <= 0) continue;
      const pts = [], key = n.arms.some(a => W.pieces[a.pc].road.surf === 'cobble') ? 'cobble' : n.arms.some(a => W.pieces[a.pc].road.surf === 'mud') ? 'mud' : n.arms.some(a => W.pieces[a.pc].road.surf === 'dirt') ? 'dirt' : 'asph';
      const ends = n.arms.map(a => {
        const pc = W.pieces[a.pc], s = a.end ? pc.s1 : pc.s0, p = W.along(pc, s), sg = a.end ? -1 : 1;   // sg: verso l'esterno
        const L = [p.x + p.nx * pc.hw, p.z + p.nz * pc.hw], Rr = [p.x - p.nx * pc.hw, p.z - p.nz * pc.hw];
        return { a, pc, p, sg, ang: Math.atan2(a.dir[1], a.dir[0]), left: sg > 0 ? L : Rr, right: sg > 0 ? Rr : L };
      });
      for (const e of ends) pts.push(e.left, e.right);
      pts.push([n.x, n.z]);
      const hull = convexHull(pts), y = n.y + 0.035;
      for (let i = 1; i < hull.length - 1; i++) {
        const A = [hull[0][0], y, hull[0][1]], B = [hull[i][0], y, hull[i][1]], C = [hull[i + 1][0], y, hull[i + 1][1]];
        T.get(key, n.x, n.z).tri(A, C, B, 0, 1, 0, wuv(A[0], A[2]), wuv(C[0], C[2]), wuv(B[0], B[2]), WH);
      }
      // angoli dei marciapiedi: tra un braccio e il successivo (in ordine di angolo)
      ends.sort((a, b) => a.ang - b.ang);
      for (let i = 0; i < ends.length; i++) {
        const A = ends[i], B = ends[(i + 1) % ends.length];
        if (!A.pc.road.walk || !B.pc.road.walk || ends.length < 2) continue;
        let da = B.ang - A.ang; if (i === ends.length - 1) da += Math.PI * 2;
        if (da > Math.PI * 1.2) continue;                                   // (vicolo cieco o angolo aperto)
        // A.left è dalla parte di B (giro antiorario degli angoli in x/z con z verso sud: si controlla la distanza)
        const pa = Math.hypot(A.left[0] - B.right[0], A.left[1] - B.right[1]) < Math.hypot(A.right[0] - B.left[0], A.right[1] - B.left[1]) ? [A.left, B.right] : [A.right, B.left];
        const wa = 3.6, ya = n.y + CURB;
        const out = (pnt, e) => { const dx = pnt[0] - e.p.x, dz = pnt[1] - e.p.z, l = Math.hypot(dx, dz) || 1; return [pnt[0] + dx / l * wa, pnt[1] + dz / l * wa]; };
        const a1 = out(pa[0], A), b1 = out(pa[1], B);
        // spigolo verso l'interno dell'isolato
        const mx = (a1[0] + b1[0]) / 2, mz = (a1[1] + b1[1]) / 2, kx = mx - n.x, kz = mz - n.z, kl = Math.hypot(kx, kz) || 1;
        const cpt = [mx + kx / kl * 2.5, mz + kz / kl * 2.5];
        const poly = [pa[0], a1, cpt, b1, pa[1]];
        for (let k = 1; k < poly.length - 1; k++) {
          const P = [poly[0][0], ya, poly[0][1]], Q = [poly[k][0], ya, poly[k][1]], S = [poly[k + 1][0], ya, poly[k + 1][1]];
          const cr = (Q[0] - P[0]) * (S[2] - P[2]) - (Q[2] - P[2]) * (S[0] - P[0]);
          const bk = T.get('walk', n.x, n.z);
          if (cr < 0) bk.tri(P, Q, S, 0, 1, 0, wuv(P[0], P[2], 3), wuv(Q[0], Q[2], 3), wuv(S[0], S[2], 3), walkTint); else bk.tri(P, S, Q, 0, 1, 0, wuv(P[0], P[2], 3), wuv(S[0], S[2], 3), wuv(Q[0], Q[2], 3), walkTint);
        }
        T.get('curb', n.x, n.z).quad([pa[0][0], n.y, pa[0][1]], [pa[1][0], n.y, pa[1][1]], [pa[1][0], n.y + CURB, pa[1][1]], [pa[0][0], n.y + CURB, pa[0][1]], 0, 0, 1, [0, 0], [1, 0], [1, 1], [0, 1], WH);
      }
      // isola della rotonda
    }
    for (const rd of W.roads) if (rd.island) {
      const I = rd.island, g = new THREE.Mesh(new THREE.CircleGeometry(I.r - rd.hw - 0.3, 32).rotateX(-Math.PI / 2), M.grass);
      g.position.set(I.x, 0.14, I.z); g.receiveShadow = true; G.add(g);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(I.r - rd.hw - 0.2, I.r - rd.hw - 0.2, 0.14, 32, 1, true), M.curb); rim.position.set(I.x, 0.07, I.z); G.add(rim);
      for (let k = 0; k < 6; k++) { const a = k / 6 * 6.28; W.trees.push({ x: I.x + Math.cos(a) * (I.r - rd.hw) * 0.45, z: I.z + Math.sin(a) * (I.r - rd.hw) * 0.45, kind: 'broad', s: 0.7 }); }
    }
    // parcheggi: asfalto e strisce
    for (const lot of W.lots) {
      const { x, z, w, d, c, s } = lot, P = (u, v) => [x + u * c - v * s, 0.05, z + u * s + v * c];
      quadUp('asph', P(-w / 2, d / 2), P(w / 2, d / 2), P(w / 2, -d / 2), P(-w / 2, -d / 2));
    }
    for (const st of W.stalls) {
      const P = (u, v) => [st.x + u * st.c - v * st.s, 0.06, st.z + u * st.s + v * st.c];
      for (const u of [-1.3, 1.3]) quadUp('white', P(u - 0.06, 2.5), P(u + 0.06, 2.5), P(u + 0.06, -2.5), P(u - 0.06, -2.5));
    }
    // mare, fiume
    {
      const sea = new THREE.Mesh(new THREE.PlaneGeometry(12000, 4000).rotateX(-Math.PI / 2), M.water);
      sea.position.set(300, SEA_LEVEL, 2900); G.add(sea);
      const bk = new Bucket();
      for (let i = 0; i < RIVER.length - 1; i++) {
        const a = RIVER[i], b = RIVER[i + 1], tx = b[0] - a[0], tz = b[1] - a[1], l = Math.hypot(tx, tz) || 1, nx = tz / l, nz = -tx / l;
        const ya = Math.max(SEA_LEVEL, terrain(a[0], a[1]) + 2.7), yb = Math.max(SEA_LEVEL, terrain(b[0], b[1]) + 2.7), w = RIVER_HW + 2;
        bk.quad([b[0] + nx * w, yb, b[1] + nz * w], [a[0] + nx * w, ya, a[1] + nz * w], [a[0] - nx * w, ya, a[1] - nz * w], [b[0] - nx * w, yb, b[1] - nz * w], 0, 1, 0, [0, 0], [1, 0], [1, 1], [0, 1], WH);
      }
      const m = new THREE.Mesh(bk.geo(), M.river); G.add(m);
      // banchina del porto industriale (muro verso il mare)
      const q = new Bucket();
      for (let x = 2320; x < 3050; x += 8) {
        const za = coastZ(x) + COAST_HW + PROM_W + 70, zb = coastZ(x + 8) + COAST_HW + PROM_W + 70;
        q.quad([x, -8, za], [x + 8, -8, zb], [x + 8, 0.02, zb], [x, 0.02, za], 0, 0, 1, [0, 0], [1, 0], [1, 1], [0, 1], col(0x9d9c96));
      }
      G.add(new THREE.Mesh(q.geo(), M.concrete));
    }

    const mats = { asph: M.asph, cobble: M.cobble, dirt: M.dirt, mud: M.mud, walk: M.walk, curb: M.curb, white: M.white, yellow: M.yellow, concrete: M.concrete, tunnel: M.tunnel, mudRut: M.mudRut, puddle: M.puddle, curbTop: M.curbTop, gutter: M.gutter };
    T.flush(G, mats, { curb: { far: 0.6 }, curbTop: { far: 0.6 }, gutter: { far: 0.6 }, puddle: { far: 0.6, receive: false }, mudRut: { far: 0.7 }, white: { far: 0.7 }, yellow: { far: 0.7 }, walk: { far: 0.9 }, tunnel: { cast: false } });
    // ---- palazzi
    this.buildings(night);
    // ---- lampioni, semafori, guard-rail, luci delle gallerie
    this.streetFurniture(night);
    // ---- alberi
    this.cityTrees();
    // verde vero: cespugli e siepi, ciuffi d'erba intorno alla telecamera
    buildGreenery(this.W, this.group, this.tiles.list, this.low);
    this.grass = new GrassField(this.W, this.group, this.low ? 'low' : this.ultra ? 'ultra' : 'high', (x, z, y) => { const c = groundColor(this.W, x, z, y, this.W.nearRoad(x, z, this._gn || (this._gn = {}))); return c[1] > c[0] * 1.15 && c[1] > c[2] * 1.3; });
    this.animated.push(() => { if (this.cam) this.grass.update(this.cam); });
    // ---- monumenti e attrazioni
    this.landmarks(night);
  }

  // terreno: un riquadro alla volta, con gli orli che scendono un po' (niente fessure tra riquadri di passo diverso)
  terrainTiles() {
    const W = this.W, G = this.group, low = this.low, TS = 400, nr = {};
    const tunnelNear = (x, z, y) => { const r = W.nearRoad(x, z, nr); return r.pc && r.tun && r.e < 3.5 && y < r.y + 9; };
    for (let X = BOUNDS.x0 - 400; X < BOUNDS.x1 + 400; X += TS) for (let Z = BOUNDS.z0 - 400; Z < BOUNDS.z1 + 400; Z += TS) {
      const cx = X + TS / 2, cz = Z + TS / 2;
      const mountain = cz < -400 || Math.hypot(cx - 2080, cz - 870) < 500;
      const edge = X < BOUNDS.x0 || X + TS > BOUNDS.x1 || Z < BOUNDS.z0 || Z + TS > BOUNDS.z1;
      const step = edge ? 40 : mountain ? (low ? 8 : 5) : (low ? 16 : 10);
      const n = Math.round(TS / step) + 1;
      const pos = new Float32Array(n * n * 3), colr = new Float32Array(n * n * 3), uv = new Float32Array(n * n * 2), cut = new Uint8Array(n * n);
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const x = X + i * step, z = Z + j * step, k = j * n + i;
        const r = W.nearRoad(x, z, nr);
        let y = W.ground(x, z, r) - 0.06;
        if (r.pc && r.tun && r.e < 3.5 && y < r.y + 9) cut[k] = 1;
        if (r.pc && r.e < 0 && !r.tun && !r.bri) y = Math.min(y, r.y - 0.05);
        pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z; uv[k * 2] = x / 7; uv[k * 2 + 1] = z / 7;
        const c = groundColor(W, x, z, y, r);
        colr[k * 3] = c[0]; colr[k * 3 + 1] = c[1]; colr[k * 3 + 2] = c[2];
      }
      const idx = [];
      for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
        const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
        if (cut[a] || cut[b] || cut[c] || cut[d]) continue;
        idx.push(a, c, b, b, c, d);
      }
      void tunnelNear;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(colr, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      g.setIndex(idx); g.computeVertexNormals();
      // pendii ripidi: roccia
      const nrm = g.attributes.normal;
      for (let k = 0; k < nrm.count; k++) { const ny = nrm.getY(k); if (ny < 0.8) { const t = Math.min(1, (0.8 - ny) / 0.25); colr[k * 3] += (0.55 - colr[k * 3]) * t; colr[k * 3 + 1] += (0.5 - colr[k * 3 + 1]) * t; colr[k * 3 + 2] += (0.44 - colr[k * 3 + 2]) * t; } }
      // orlo: una striscia che scende di 3 m (copre le fessure tra riquadri)
      const m = new THREE.Mesh(g, this.mats.ground); m.receiveShadow = true;
      G.add(m);
      this.tiles.list.push({ m, x: cx, z: cz, far: 1.6 });
    }
  }

  // segnaletica di un tratto: mezzeria, corsie, bordi, zebre agli incroci
  markings(pc) {
    const W = this.W, T = this.tiles, rd = pc.road, WH = new THREE.Color(0xffffff);
    if (rd.surf === 'dirt' || rd.surf === 'mud' || rd.surf === 'cobble') return;
    const line = (key, s0, s1, off, w) => {
      const a = W.along(pc, s0), b = W.along(pc, s1), ya = a.y + 0.075, yb = b.y + 0.075;
      const P = (p, d, y) => [p.x + p.nx * d, y, p.z + p.nz * d];
      T.get(key, a.x, a.z).quad(P(a, off + w / 2, ya), P(a, off - w / 2, ya), P(b, off - w / 2, yb), P(b, off + w / 2, yb), 0, 1, 0, [0, 0], [1, 0], [1, 1], [0, 1], WH);   // (antiorario visto dall'alto, come i nastri)
    };
    const S0 = pc.s0 + 2, S1 = pc.s1 - 2;
    const two = !rd.oneway, lanes = rd.lanes || 1;
    for (let s = S0; s < S1 - 0.5; s += 3) {
      const e = Math.min(S1, s + 3);
      if (two && lanes >= 2) { line('white', s, e, 0.16, 0.15); line('white', s, e, -0.16, 0.15); }
      if (rd.kind === 'hwy' || rd.kind === 'mountain' || rd.kind === 'coast' || rd.kind === 'ind') { line('white', s, e, pc.hw - 0.4, 0.2); line('white', s, e, -pc.hw + 0.4, 0.2); }
    }
    for (let s = S0; s < S1 - 4.5; s += 12) {
      if (two && lanes === 1) line('white', s, s + 4.5, 0, 0.16);
      if (lanes >= 2) for (const sd of two ? [1, -1] : [1]) { const o = two ? 3.5 : 0; line('white', s, s + 4.5, sd * o, 0.16); }
    }
    // zebre all'inizio e alla fine del tratto (solo in città)
    if (rd.walk) for (const [s, nd] of [[pc.s0, W.nodes[pc.a]], [pc.s1, W.nodes[pc.b]]]) {
      if (nd.r <= 0) continue;
      const sc = s === pc.s0 ? s + 2.2 : s - 2.2;
      for (let d = -pc.hw + 0.6; d < pc.hw - 0.4; d += 1.1) line('white', sc - 1.5, sc + 1.5, d, 0.55);
    }
  }

  bridgeDeck(pc, s0, s1) {
    const W = this.W, T = this.tiles, c = new THREE.Color(0xb5b0a6);
    const n = Math.max(1, Math.ceil((s1 - s0) / 4));
    for (const sd of [1, -1]) {
      let prev = null;
      for (let q = 0; q <= n; q++) {
        const p = W.along(pc, s0 + (s1 - s0) * q / n), d = pc.hw + 1.2, x = p.x + p.nx * d * sd, z = p.z + p.nz * d * sd;
        if (prev) {
          const b = T.get('concrete', x, z);
          b.quad([prev[0], prev[1] - 1.6, prev[2]], [x, p.y - 1.6, z], [x, p.y + 0.9, z], [prev[0], prev[1] + 0.9, prev[2]], p.nx * sd, 0, p.nz * sd, [0, 0], [1, 0], [1, 1], [0, 1], c);
          // sotto il ponte
          const ix = p.x - p.nx * d * sd, iz = p.z - p.nz * d * sd;
          if (sd > 0) b.quad([x, p.y - 1.6, z], [prev[0], prev[1] - 1.6, prev[2]], [prev[3], prev[1] - 1.6, prev[4]], [ix, p.y - 1.6, iz], 0, -1, 0, [0, 0], [1, 0], [1, 1], [0, 1], c);
        }
        prev = [x, p.y, z, p.x - p.nx * d * sd, p.z - p.nz * d * sd];
      }
    }
    // piloni
    for (let s = s0 + 8; s < s1 - 4; s += 16) {
      const p = W.along(pc, s), yb = terrain(p.x, p.z) - 1, h = p.y - 1.6 - yb;
      if (h < 1) continue;
      this.batch.add(new THREE.BoxGeometry(pc.hw * 1.4, h, 2.2), this.colored, new THREE.Matrix4().compose(new THREE.Vector3(p.x, yb + h / 2, p.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.atan2(p.tz, p.tx) + Math.PI / 2), new THREE.Vector3(1, 1, 1)), 0xa8a49c);
    }
  }

  tunnelTube(pc, s0, s1) {
    const W = this.W, T = this.tiles, c = new THREE.Color(0xd6d1c6), H = 6.2;
    const n = Math.max(1, Math.ceil((s1 - s0) / 4));
    let prev = null;
    this.tunLights = this.tunLights || [];
    for (let q = 0; q <= n; q++) {
      const s = s0 + (s1 - s0) * q / n, p = W.along(pc, s), w = pc.hw + 1.4;
      const L = [p.x + p.nx * w, p.z + p.nz * w], Rr = [p.x - p.nx * w, p.z - p.nz * w];
      const cur = { L, R: Rr, y: p.y, x: p.x, z: p.z, nx: p.nx, nz: p.nz };
      if (prev) {
        const b = T.get('tunnel', p.x, p.z), y0 = p.y, y1 = p.y + H, py0 = prev.y, py1 = prev.y + H;
        b.quad([prev.L[0], py0, prev.L[1]], [cur.L[0], y0, cur.L[1]], [cur.L[0], y1, cur.L[1]], [prev.L[0], py1, prev.L[1]], -p.nx, 0, -p.nz, [0, 0], [1, 0], [1, 1], [0, 1], c);
        b.quad([cur.R[0], y0, cur.R[1]], [prev.R[0], py0, prev.R[1]], [prev.R[0], py1, prev.R[1]], [cur.R[0], y1, cur.R[1]], p.nx, 0, p.nz, [0, 0], [1, 0], [1, 1], [0, 1], c);
        // volta: due falde basse verso il colmo
        const mid = [(cur.L[0] + cur.R[0]) / 2, (cur.L[1] + cur.R[1]) / 2], pmid = [(prev.L[0] + prev.R[0]) / 2, (prev.L[1] + prev.R[1]) / 2];
        b.quad([prev.L[0], py1, prev.L[1]], [cur.L[0], y1, cur.L[1]], [mid[0], y1 + 1.4, mid[1]], [pmid[0], py1 + 1.4, pmid[1]], 0, -1, 0, [0, 0], [1, 0], [1, 1], [0, 1], c);
        b.quad([pmid[0], py1 + 1.4, pmid[1]], [mid[0], y1 + 1.4, mid[1]], [cur.R[0], y1, cur.R[1]], [prev.R[0], py1, prev.R[1]], 0, -1, 0, [0, 0], [1, 0], [1, 1], [0, 1], c);
        // camminamenti di servizio tra il bordo della strada e il muro (sotto c'è il buco nel terreno)
        const hw = pc.hw, ys = 0.18;
        for (const sg of [1, -1]) {
          const a0 = [prev.x + prev.nx * sg * hw, py0 + ys, prev.z + prev.nz * sg * hw], a1 = [prev.x + prev.nx * sg * (hw + 1.45), py0 + ys, prev.z + prev.nz * sg * (hw + 1.45)];
          const b0 = [p.x + p.nx * sg * hw, y0 + ys, p.z + p.nz * sg * hw], b1 = [p.x + p.nx * sg * (hw + 1.45), y0 + ys, p.z + p.nz * sg * (hw + 1.45)];
          if (sg > 0) b.quad(a0, b0, b1, a1, 0, 1, 0, [0, 0], [1, 0], [1, 1], [0, 1], c); else b.quad(a1, b1, b0, a0, 0, 1, 0, [0, 0], [1, 0], [1, 1], [0, 1], c);
          // cordolo verticale
          b.quad([a0[0], py0, a0[2]], [b0[0], y0, b0[2]], b0, a0, sg * p.nx, 0, sg * p.nz, [0, 0], [1, 0], [1, 1], [0, 1], c);
        }
      }
      if (q % 3 === 0) this.tunLights.push({ x: p.x, y: p.y + H + 1.1, z: p.z, a: Math.atan2(p.tz, p.tx) });
      prev = cur;
    }
    // imbocchi: una cornice di cemento intorno all'arco
    for (const [s, sg] of [[s0, -1], [s1, 1]]) {
      const p = W.along(pc, s), w = pc.hw + 1.4, ww = w + 10, top = 16;
      const P = (d, y) => [p.x + p.nx * d, p.y + y, p.z + p.nz * d];
      const b = T.get('concrete', p.x, p.z), nx = p.tx * sg, nz = p.tz * sg, c2 = new THREE.Color(0xa8a49c);
      b.quad(P(w, 0), P(ww, 0), P(ww, top), P(w, top), nx, 0, nz, [0, 0], [1, 0], [1, 1], [0, 1], c2);
      b.quad(P(-ww, 0), P(-w, 0), P(-w, top), P(-ww, top), nx, 0, nz, [0, 0], [1, 0], [1, 1], [0, 1], c2);
      b.quad(P(-w, 7.6), P(w, 7.6), P(w, top), P(-w, top), nx, 0, nz, [0, 0], [1, 0], [1, 1], [0, 1], c2);
    }
  }

  buildings(night) {
    const W = this.W, G = this.group, T = this.tiles;
    const mk = (kind, o = {}) => {
      const map = facadeTex(kind, false); map.anisotropy = this.aniso;
      const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: kind === 'glass' ? 0.18 : 0.88, metalness: kind === 'glass' ? 0.25 : 0.02, envMapIntensity: kind === 'glass' ? 1.1 : 1, ...o });
      if (night) { m.emissiveMap = facadeTex(kind, true); m.emissive = new THREE.Color(0xffffff); m.emissiveIntensity = kind === 'glass' ? 0.9 : 1.1; }
      return m;
    };
    const mats = { plaster: mk('plaster'), house: mk('house', { side: THREE.DoubleSide }), glass: mk('glass'), metal: mk('metal') };
    mats.shop = new THREE.MeshStandardMaterial({ map: shopTex(false), roughness: 0.75, vertexColors: true });
    if (night) { mats.shop.emissiveMap = shopTex(true); mats.shop.emissive = new THREE.Color(0xffffff); mats.shop.emissiveIntensity = 0.55; }
    mats.roof = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide });
    const R = rng(99);
    const ROOF = new THREE.Color(0x8d8a84), TILE_C = [0xa9502f, 0xb4603a, 0x9a4a2c, 0x8f5a3c];
    const white = new THREE.Color(0xffffff);
    for (const b of W.buildings) {
      const c = Math.cos(b.rot), s = Math.sin(b.rot), hw = b.w / 2, hd = b.d / 2, y0 = b.y0 - 0.3, H = b.y0 + b.h;
      const C = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([u, v]) => [b.x + u * c - v * s, b.z + u * s + v * c]);
      const tint = new THREE.Color(b.color), style = b.style, gf = b.shop ? 4.4 : 0;
      const bk = T.get(style, b.x, b.z), shop = T.get('shop', b.x, b.z), roof = T.get('roof', b.x, b.z);
      let per = 0;
      for (let i = 0; i < 4; i++) {
        const a = C[i], e = C[(i + 1) % 4], dx = e[0] - a[0], dz = e[1] - a[1], l = Math.hypot(dx, dz), nx = dz / l, nz = -dx / l;
        const u0 = per, u1 = per + l;
        // (vista da fuori: e a sinistra, a a destra; la texture scorre da sinistra a destra)
        if (gf) shop.quad([e[0], y0, e[1]], [a[0], y0, a[1]], [a[0], b.y0 + gf, a[1]], [e[0], b.y0 + gf, e[1]], nx, 0, nz, [u0 / 48, -0.07], [u1 / 48, -0.07], [u1 / 48, 1], [u0 / 48, 1], white);
        const v1 = (H - b.y0 - gf) / 12.8;
        bk.quad([e[0], b.y0 + gf, e[1]], [a[0], b.y0 + gf, a[1]], [a[0], H, a[1]], [e[0], H, e[1]], nx, 0, nz, [u0 / 12, 0], [u1 / 12, 0], [u1 / 12, v1], [u0 / 12, v1], tint);
        if (!gf) bk.quad([e[0], y0, e[1]], [a[0], y0, a[1]], [a[0], b.y0, a[1]], [e[0], b.y0, e[1]], nx, 0, nz, [u0 / 12, 0], [u1 / 12, 0], [u1 / 12, 0.02], [u0 / 12, 0.02], tint);
        per += l;
      }
      const P = (u, v, y) => [b.x + u * c - v * s, y, b.z + u * s + v * c];
      if (b.roof === 'gable' || b.roof === 'tiles') {
        const tc = new THREE.Color(TILE_C[Math.floor(R() * TILE_C.length)]), ov = 0.5;
        if (b.roof === 'tiles') {
          // tetto a padiglione basso (centro storico)
          const rh = Math.min(b.w, b.d) * 0.22, top = P(0, 0, H + rh);
          const E = [P(-hw - ov, -hd - ov, H - 0.1), P(hw + ov, -hd - ov, H - 0.1), P(hw + ov, hd + ov, H - 0.1), P(-hw - ov, hd + ov, H - 0.1)];
          for (let i = 0; i < 4; i++) roof.tri(E[(i + 1) % 4], E[i], top, 0, 1, 0, [0, 0], [1, 0], [0.5, 1], tc);
        } else {
          const long = b.w >= b.d, rh = Math.min(b.w, b.d) * 0.32;
          if (long) {
            const r0 = P(-hw - ov, 0, H + rh), r1 = P(hw + ov, 0, H + rh), fA = P(-hw - ov, -hd - ov, H - 0.15), fB = P(hw + ov, -hd - ov, H - 0.15), bA = P(-hw - ov, hd + ov, H - 0.15), bB = P(hw + ov, hd + ov, H - 0.15);
            roof.quad(fA, fB, r1, r0, 0, 1, 0, [0, 0], [1, 0], [1, 1], [0, 1], tc); roof.quad(bB, bA, r0, r1, 0, 1, 0, [0, 0], [1, 0], [1, 1], [0, 1], tc);
            for (const sg of [-1, 1]) { const ea = P(sg * hw, -hd * sg, H), eb = P(sg * hw, hd * sg, H), et = P(sg * hw, 0, H + rh); bk.tri(eb, ea, et, sg * c, 0, sg * s, [b.d / 12, 0], [0, 0], [b.d / 24, rh / 12.8], tint); }
          } else {
            const r0 = P(0, -hd - ov, H + rh), r1 = P(0, hd + ov, H + rh), lA = P(-hw - ov, -hd - ov, H - 0.15), lB = P(-hw - ov, hd + ov, H - 0.15), rA = P(hw + ov, -hd - ov, H - 0.15), rB = P(hw + ov, hd + ov, H - 0.15);
            roof.quad(lB, lA, r0, r1, 0, 1, 0, [0, 0], [1, 0], [1, 1], [0, 1], tc); roof.quad(rA, rB, r1, r0, 0, 1, 0, [0, 0], [1, 0], [1, 1], [0, 1], tc);
            for (const sg of [-1, 1]) { const ea = P(hw * sg, sg * hd, H), eb = P(-hw * sg, sg * hd, H), et = P(0, sg * hd, H + rh); bk.tri(eb, ea, et, -sg * s, 0, sg * c, [b.w / 12, 0], [0, 0], [b.w / 24, rh / 12.8], tint); }
          }
        }
      } else {
        const rc = ROOF.clone().offsetHSL(0, 0, (R() - 0.5) * 0.08);
        roof.quad(P(-hw, hd, H), P(hw, hd, H), P(hw, -hd, H), P(-hw, -hd, H), 0, 1, 0, [0, 0], [1, 0], [1, 1], [0, 1], rc);
        const nU = b.tower ? 2 : R() < 0.4 ? 1 : 0;
        for (let k = 0; k < nU; k++) {
          const u = (R() - 0.5) * b.w * 0.5, v = (R() - 0.5) * b.d * 0.5, sx = 2 + R() * (b.tower ? 8 : 3), sz = 2 + R() * (b.tower ? 8 : 3), sy = 1.5 + R() * (b.tower ? 4 : 1.5);
          const q = P(u, v, H + sy / 2), cc = new THREE.Color(b.tower ? 0x9ea4a8 : 0xa9a49a);
          const hx = sx / 2, hz = sz / 2, yb = H, yt = H + sy, Q = (a, d, y) => [q[0] + a * c - d * s, y, q[2] + a * s + d * c];
          roof.quad(Q(-hx, hz, yt), Q(hx, hz, yt), Q(hx, -hz, yt), Q(-hx, -hz, yt), 0, 1, 0, [0, 0], [1, 0], [1, 1], [0, 1], cc);
          const cs = [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]];
          for (let i = 0; i < 4; i++) { const A = cs[i], Bq = cs[(i + 1) % 4]; roof.quad(Q(Bq[0], Bq[1], yb), Q(A[0], A[1], yb), Q(A[0], A[1], yt), Q(Bq[0], Bq[1], yt), 0, 0, 1, [0, 0], [1, 0], [1, 1], [0, 1], cc); }
        }
      }
    }
    T.flush(G, mats, { plaster: { cast: true }, house: { cast: true }, glass: { cast: true, far: 1.3 }, metal: { cast: true }, shop: { cast: false, far: 0.8 }, roof: { cast: true } });
  }

  streetFurniture(night) {
    const W = this.W, G = this.group;
    const metal = new THREE.MeshStandardMaterial({ color: 0x3f4448, metalness: 0.5, roughness: 0.5 });
    const glow = new THREE.MeshStandardMaterial({ color: 0xfff6e0, emissive: new THREE.Color(night ? 0xffe6b0 : 0x000000), emissiveIntensity: night ? 3 : 0, roughness: 0.4 });
    const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), m = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
    // lampioni
    {
      const L = W.lamps, H = 7.5;
      const pole = new THREE.CylinderGeometry(0.07, 0.11, H, 5, 1, true).translate(0, H / 2, 0);
      const arm = new THREE.BoxGeometry(0.08, 0.08, 1.6).translate(0, H - 0.1, 0.8);
      const head = new THREE.BoxGeometry(0.34, 0.12, 0.62).translate(0, H - 0.18, 1.5);
      const im = new THREE.InstancedMesh(mergeGeometries([pole, arm]), metal, L.length), ih = new THREE.InstancedMesh(head, glow, L.length);
      L.forEach((l, i) => { q.setFromAxisAngle(up, Math.atan2(l.ax, l.az)); m.compose(new THREE.Vector3(l.x, l.y, l.z), q, one); im.setMatrixAt(i, m); ih.setMatrixAt(i, m); });
      im.castShadow = !this.low; G.add(im, ih);
      if (night) {
        const cv = document.createElement('canvas'); cv.width = cv.height = 64;
        const cx = cv.getContext('2d'), gr = cx.createRadialGradient(32, 32, 0, 32, 32, 32);
        gr.addColorStop(0, 'rgba(255,240,210,1)'); gr.addColorStop(0.25, 'rgba(255,220,170,0.35)'); gr.addColorStop(1, 'rgba(255,210,150,0)');
        cx.fillStyle = gr; cx.fillRect(0, 0, 64, 64);
        const pts = L.map(l => { q.setFromAxisAngle(up, Math.atan2(l.ax, l.az)); return new THREE.Vector3(0, H - 0.3, 1.5).applyQuaternion(q).add(new THREE.Vector3(l.x, l.y, l.z)); });
        const glowP = new THREE.Points(new THREE.BufferGeometry().setFromPoints(pts), new THREE.PointsMaterial({ map: new THREE.CanvasTexture(cv), size: 5, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffffff }));
        glowP.frustumCulled = false; G.add(glowP);
        const pm = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffd9a0, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
        const ip = new THREE.InstancedMesh(new THREE.PlaneGeometry(14, 14).rotateX(-Math.PI / 2), pm, L.length);
        L.forEach((l, i) => { m.makeTranslation(pts[i].x, l.y + 0.06, pts[i].z); ip.setMatrixAt(i, m); });
        ip.frustumCulled = false; G.add(ip);
      }
    }
    // luci delle gallerie (al soffitto, sempre accese)
    if (this.tunLights && this.tunLights.length) {
      const TL = this.tunLights, lm = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.6, 1.8), toneMapped: false });
      const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1.6, 0.12, 0.4), lm, TL.length);
      TL.forEach((l, i) => { q.setFromAxisAngle(up, -l.a); m.compose(new THREE.Vector3(l.x, l.y, l.z), q, one); im.setMatrixAt(i, m); });
      im.frustumCulled = false; G.add(im);
    }
    // semafori
    if (W.lights.length) {
      const S = W.lights, n = S.length;
      const pole = new THREE.CylinderGeometry(0.07, 0.07, 3.4, 5, 1, true).translate(0, 1.7, 0);
      const box = new THREE.BoxGeometry(0.32, 0.95, 0.26).translate(0, 3.0, 0.12);
      const im = new THREE.InstancedMesh(mergeGeometries([pole, box]), new THREE.MeshStandardMaterial({ color: 0x2a2d30, roughness: 0.6 }), n);
      const bm = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
      const lamps = [0, 1, 2].map(() => new THREE.InstancedMesh(new THREE.CircleGeometry(0.11, 8), bm, n));
      S.forEach((l, i) => {
        const y = l.n.y + 0.12;
        q.setFromAxisAngle(up, l.face); m.compose(new THREE.Vector3(l.x, y, l.z), q, one); im.setMatrixAt(i, m);
        [3.3, 3.0, 2.7].forEach((yy, k) => { const p = new THREE.Vector3(0, yy, 0.26).applyQuaternion(q).add(new THREE.Vector3(l.x, y, l.z)); lamps[k].setMatrixAt(i, new THREE.Matrix4().compose(p, q, one)); lamps[k].setColorAt(i, new THREE.Color(0x222222)); });
      });
      G.add(im, ...lamps);
      const ON = [new THREE.Color(4, 0.25, 0.15), new THREE.Color(4, 2.4, 0.2), new THREE.Color(0.3, 4, 0.8)], OFF = [new THREE.Color(0x3a1210), new THREE.Color(0x3a2a10), new THREE.Color(0x103a1a)];
      let last = -1;
      this.animated.push(t => {
        W.clock = t;           // (il traffico guarda gli stessi semafori)
        const k = Math.floor(t * 4); if (k === last) return; last = k;
        S.forEach((l, i) => { const st = W.lightState(l.n, l.group, t); for (let c = 0; c < 3; c++) lamps[c].setColorAt(i, (st === 0 && c === 0) || (st === 1 && c === 1) || (st === 2 && c === 2) ? ON[c] : OFF[c]); });
        for (const L of lamps) L.instanceColor.needsUpdate = true;
      });
    } else this.animated.push(t => { W.clock = t; });
    // guard-rail (montagna, tangenziale, ponti)
    if (W.rails.length) {
      const beam = new THREE.BoxGeometry(4.1, 0.32, 0.08).translate(0, 0.62, 0);
      const post = new THREE.BoxGeometry(0.1, 0.75, 0.1).translate(-1.9, 0.37, 0.05);
      const im = new THREE.InstancedMesh(mergeGeometries([beam, post]), new THREE.MeshStandardMaterial({ color: 0xb9bec2, metalness: 0.7, roughness: 0.35 }), W.rails.length);
      W.rails.forEach((r, i) => { q.setFromAxisAngle(up, -r.a); m.compose(new THREE.Vector3(r.x, r.y, r.z), q, one); im.setMatrixAt(i, m); });
      im.castShadow = !this.low; G.add(im);
    }
  }

  cityTrees() {
    const W = this.W, R = rng(5);
    const budget = this.low ? 2200 : this.ultra ? 99999 : 4500;
    const o = {}, byTile = new Map(), TT = 600;
    const list = W.trees.slice(0, budget);
    for (const t of list) {
      const k = Math.floor(t.x / TT) + ',' + Math.floor(t.z / TT);
      if (!byTile.has(k)) byTile.set(k, { broad: [], pine: [], cypress: [], x: (Math.floor(t.x / TT) + 0.5) * TT, z: (Math.floor(t.z / TT) + 0.5) * TT });
      const s = W.surface(t.x, t.z, o), y = s.y + s.h, m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), R() * 6.28), k2 = t.s * (0.9 + R() * 0.2);
      m.compose(new THREE.Vector3(t.x, y, t.z), q, new THREE.Vector3(k2, k2 * (0.9 + R() * 0.2), k2));
      const c = new THREE.Color().setHSL(t.kind === 'broad' ? 0.24 + R() * 0.05 : 0.3, t.kind === 'broad' ? 0.3 : 0.22, 0.6 + R() * 0.12);
      byTile.get(k)[t.kind].push([m, c]);
    }
    for (const L of byTile.values()) {
      const grp = new THREE.Group(); this.group.add(grp);
      const T2 = buildTrees(grp, { broad: L.broad, pine: L.pine, cypress: L.cypress }, { shadows: !this.low });
      this.animated.push(t => T2.update(t));
      for (const m of T2.meshes) { m.frustumCulled = true; m.geometry.computeBoundingSphere(); }
      // (le istanze sono sparse nel riquadro: la sfera del gruppo va calcolata dalle posizioni)
      for (const m of T2.meshes) m.frustumCulled = false;
      this.tiles.list.push({ m: grp, x: L.x, z: L.z, far: this.low ? 0.7 : 0.8 });
    }
  }

  landmarks(night) {
    const W = this.W, G = this.group, std = o => new THREE.MeshStandardMaterial(o);
    const stone = std({ color: 0xd8d2c4, roughness: 0.85 });
    for (const p of W.props) {
      if (p.type === 'fountain') {
        const g = new THREE.Group(); g.position.set(p.x, CURB, p.z);
        const basin = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 6.4, 0.7, 40, 1, true), stone); basin.position.y = 0.35; g.add(basin);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(6.2, 0.25, 6, 40).rotateX(Math.PI / 2), stone); rim.position.y = 0.7; g.add(rim);
        const water = new THREE.Mesh(new THREE.CircleGeometry(6.1, 40).rotateX(-Math.PI / 2), std({ color: 0x4f97b0, roughness: 0.05, metalness: 0.2 })); water.position.y = 0.55; g.add(water);
        const cl = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.9, 3, 12), stone); cl.position.y = 1.5; g.add(cl);
        const bowl = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 0.8, 0.5, 20), stone); bowl.position.y = 3.1; g.add(bowl);
        const jet = new THREE.Mesh(new THREE.ConeGeometry(0.9, 3.2, 14, 1, true), std({ color: 0xdff3ff, transparent: true, opacity: 0.55, roughness: 0.1, side: THREE.DoubleSide, depthWrite: false }));
        jet.position.y = 4.9; jet.rotation.x = Math.PI; g.add(jet);
        this.animated.push(t => { jet.scale.set(1 + 0.08 * Math.sin(t * 7), 1 + 0.12 * Math.sin(t * 5.3), 1 + 0.08 * Math.sin(t * 6.1)); });
        g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
        G.add(g);
        // piazza lastricata intorno
        const pz = new THREE.Mesh(new THREE.CircleGeometry(47, 48).rotateX(-Math.PI / 2), this.mats.cobble); pz.position.set(OLD.x, 0.05, OLD.z); pz.receiveShadow = true; G.add(pz);
      } else if (p.type === 'duomo') this.duomo(p, stone);
      else if (p.type === 'antenna') {
        const y0 = W.ground(p.x, p.z), g = new THREE.Group(); g.position.set(p.x, y0, p.z);
        const red = std({ color: 0xc23b2a, roughness: 0.6 }), wh = std({ color: 0xf0f0f0, roughness: 0.6 });
        for (let k = 0; k < 8; k++) { const sgm = new THREE.Mesh(new THREE.CylinderGeometry(1.6 - k * 0.17, 1.75 - k * 0.17, 6, 8), k % 2 ? wh : red); sgm.position.y = 3 + k * 6; g.add(sgm); }
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.3, 0.2), toneMapped: false })); lamp.position.y = 50; g.add(lamp);
        this.animated.push(t => { lamp.visible = (t % 1.6) < 0.8; });
        g.traverse(o => { if (o.isMesh) o.castShadow = true; }); G.add(g);
        // piazzale del belvedere
        const s = W.summit, d = new THREE.Mesh(new THREE.CircleGeometry(s.r, 40).rotateX(-Math.PI / 2), (this._asphNoVC || (this._asphNoVC = Object.assign(this.mats.asph.clone(), { vertexColors: false })))); d.position.set(s.x, s.y + 0.03, s.z); d.receiveShadow = true; G.add(d);
      } else if (p.type === 'sign') {
        const [c, g] = canvas(1024, 160); g.fillStyle = '#fff'; g.font = 'bold 150px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('NOVA CITY', 512, 84);
        const t = finish(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
        const y0 = W.ground(p.x, p.z);
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(130, 20), std({ map: t, transparent: true, alphaTest: 0.4, roughness: 0.6, side: THREE.DoubleSide, emissive: new THREE.Color(night ? 0xffffff : 0x000000), emissiveMap: night ? t : null, emissiveIntensity: night ? 0.8 : 0 }));
        mesh.position.set(p.x, y0 + 9, p.z); mesh.rotation.x = -0.25; mesh.castShadow = true; G.add(mesh);
      } else if (p.type === 'wheel') this.ferris(p, night);
      else if (p.type === 'crane') this.crane(p);
      else if (p.type === 'ship') this.ship(p);
      else if (p.type === 'tank') {
        const m = new THREE.Mesh(new THREE.CylinderGeometry(p.r, p.r, p.h, 24), std({ color: 0xdedfd8, roughness: 0.5, metalness: 0.4 }));
        m.position.set(p.x, p.h / 2, p.z); m.castShadow = true; m.receiveShadow = true; G.add(m);
      } else if (p.type === 'chimney') {
        const m = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.4, p.h, 14), std({ color: 0x9a5a44, roughness: 0.9 }));
        m.position.set(p.x, p.h / 2, p.z); m.castShadow = true; G.add(m);
        const band = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.6, 3, 14), std({ color: 0xf0f0f0 })); band.position.set(p.x, p.h - 2, p.z); G.add(band);
      } else if (p.type === 'hut') {
        const y0 = W.ground(p.x, p.z), g = new THREE.Group(); g.position.set(p.x, y0, p.z);
        const wood = std({ color: 0x8a5a3a, roughness: 0.9 }), stn = std({ color: 0x9a948a, roughness: 0.95 });
        const base = new THREE.Mesh(new THREE.BoxGeometry(14, 3, 10), stn); base.position.y = 1.5; g.add(base);
        const up = new THREE.Mesh(new THREE.BoxGeometry(14, 3, 10), wood); up.position.y = 4.5; g.add(up);
        const rf = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 9, 4, 4, 1).rotateY(Math.PI / 4).scale(1.1, 1, 0.8), std({ color: 0x4a4a4a })); rf.position.y = 8; g.add(rf);
        g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); G.add(g);
      } else if (p.type === 'quarry') {
        // cava: massi e pareti di roccia
        const rock = std({ color: 0x9c958a, roughness: 0.95, flatShading: true }), R = rng(13);
        for (let k = 0; k < 26; k++) {
          const a = R() * 6.28, d = 30 + R() * 60, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d;
          const nr = W.nearRoad(x, z, {}); if (nr.pc && nr.e < 3) continue;
          const s = 2 + R() * 6, m = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), rock);
          m.position.set(x, W.ground(x, z) + s * 0.3, z); m.rotation.set(R() * 3, R() * 3, R() * 3); m.castShadow = true; G.add(m);
          W.solids.push({ x, z, r: s * 0.8 });
        }
      }
    }
    W.indexSolids();
  }

  duomo(p, stone) {
    const G = this.group, mt = marbleTex(); mt.repeat.set(4, 2);
    const marble = new THREE.MeshStandardMaterial({ map: mt, roughness: 0.6 });
    const g = new THREE.Group(); g.position.set(p.x, CURB, p.z);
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
    const bell = new THREE.Mesh(new THREE.BoxGeometry(8.5, 56, 8.5), marble); bell.position.set(0, 28, -40); g.add(bell);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(6.5, 8, 4).rotateY(Math.PI / 4), new THREE.MeshStandardMaterial({ color: 0x8a8f86, roughness: 0.6 })); tip.position.set(0, 60, -40); g.add(tip);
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
