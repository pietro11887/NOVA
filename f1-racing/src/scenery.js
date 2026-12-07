import * as THREE from 'three';
import { buildPitComplex } from './pitComplex.js?v=332';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as tex from './textures.js?v=332';
import { sponsorAt, TRACK } from './trackData.js?v=332';
import { setAniso, triplanar, meadow } from './pbr.js?v=b890b6bc';
import { buildTrees } from './trees.js?v=332';
import { hasProp, propClone, propInstances, propBox, propTinted } from './props.js?v=8b04372e';

// Ambientazione attorno al circuito: cielo con nuvole e sole, montagne all'orizzonte,
// campagna a campi coltivati, lago, boschi, tribune con bandiere, paddock, paese,
// pale eoliche e mongolfiere. Tutto procedurale (nessun file esterno) e raggruppato in
// poche mesh per restare fluido anche sul telefono.

function rand(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash2 = (i, j) => { const h = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return h - Math.floor(h); };

// colori dell'ambiente (condivisi con la nebbia e le luci in main.js)
export const ENV = {
  skyTop: 0x2f7fd8, horizon: 0xd8e7f1, sunDir: new THREE.Vector3(-0.5, 0.62, 0.42).normalize(),
};

// Raccoglie geometrie statiche e le unisce per materiale (poche chiamate di disegno).
// "colored": un solo materiale a colori per vertice per tutti gli oggetti in tinta unita.
class Batch {
  constructor() { this.groups = new Map(); this.m = new THREE.Matrix4(); }
  add(geo, mat, matrix, color = null) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    if (matrix) g.applyMatrix4(matrix);
    const keep = mat.map ? ['position', 'normal', 'uv'] : ['position', 'normal'];
    for (const k of Object.keys(g.attributes)) if (!keep.includes(k)) g.deleteAttribute(k);
    if (mat.vertexColors) {
      const c = new THREE.Color(color ?? 0xffffff), n = g.attributes.position.count;
      const arr = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
      g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    }
    if (!this.groups.has(mat)) this.groups.set(mat, []);
    this.groups.get(mat).push(g);
  }
  flush(parent, shadows = true) {
    for (const [mat, list] of this.groups) {
      const m = new THREE.Mesh(mergeGeometries(list), mat);
      m.castShadow = shadows; m.receiveShadow = true;
      parent.add(m);
    }
    this.groups.clear();
  }
}
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), SC = new THREE.Vector3(), E = new THREE.Euler();
const mat4 = (x, y, z, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) => {
  E.set(rx, ry, rz, 'YXZ'); Q.setFromEuler(E);
  return new THREE.Matrix4().compose(V.set(x, y, z), Q, SC.set(sx, sy, sz));
};

// numeri casuali ripetibili (stessa scena ogni volta)
function mulberryS(a) {
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
// bandiere dei paesi disegnate (una striscia di riquadri: ogni tifoso ne prende una)
const FLAG_DRAW = {
  ita: g => { ['#009246', '#fff', '#ce2b37'].forEach((c, k) => { g.fillStyle = c; g.fillRect(k * 21.3, 0, 22, 64); }); },
  ned: g => { ['#ae1c28', '#fff', '#21468b'].forEach((c, k) => { g.fillStyle = c; g.fillRect(0, k * 21.3, 64, 22); }); },
  ger: g => { ['#000', '#dd0000', '#ffce00'].forEach((c, k) => { g.fillStyle = c; g.fillRect(0, k * 21.3, 64, 22); }); },
  fra: g => { ['#0055a4', '#fff', '#ef4135'].forEach((c, k) => { g.fillStyle = c; g.fillRect(k * 21.3, 0, 22, 64); }); },
  esp: g => { g.fillStyle = '#c60b1e'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#ffc400'; g.fillRect(0, 16, 64, 32); },
  gbr: g => { g.fillStyle = '#012169'; g.fillRect(0, 0, 64, 64); g.strokeStyle = '#fff'; g.lineWidth = 12; g.beginPath(); g.moveTo(0, 0); g.lineTo(64, 64); g.moveTo(64, 0); g.lineTo(0, 64); g.stroke();
    g.strokeStyle = '#c8102e'; g.lineWidth = 5; g.stroke(); g.fillStyle = '#fff'; g.fillRect(24, 0, 16, 64); g.fillRect(0, 24, 64, 16); g.fillStyle = '#c8102e'; g.fillRect(27, 0, 10, 64); g.fillRect(0, 27, 64, 10); },
  bra: g => { g.fillStyle = '#009c3b'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#ffdf00'; g.beginPath(); g.moveTo(32, 8); g.lineTo(58, 32); g.lineTo(32, 56); g.lineTo(6, 32); g.fill(); g.fillStyle = '#002776'; g.beginPath(); g.arc(32, 32, 11, 0, 7); g.fill(); },
  mex: g => { ['#006847', '#fff', '#ce1126'].forEach((c, k) => { g.fillStyle = c; g.fillRect(k * 21.3, 0, 22, 64); }); g.fillStyle = '#8b5a2b'; g.beginPath(); g.arc(32, 32, 6, 0, 7); g.fill(); },
  mon: g => { g.fillStyle = '#ce1126'; g.fillRect(0, 0, 64, 32); g.fillStyle = '#fff'; g.fillRect(0, 32, 64, 32); },
  jpn: g => { g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#bc002d'; g.beginPath(); g.arc(32, 32, 13, 0, 7); g.fill(); },
  can: g => { g.fillStyle = '#d52b1e'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#fff'; g.fillRect(16, 0, 32, 64); g.fillStyle = '#d52b1e'; g.beginPath(); g.moveTo(32, 18); g.lineTo(40, 34); g.lineTo(34, 33); g.lineTo(34, 44); g.lineTo(30, 44); g.lineTo(30, 33); g.lineTo(24, 34); g.fill(); },
  aus: g => { g.fillStyle = '#00008b'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#fff'; for (const [x, y] of [[44, 18], [52, 34], [40, 46], [48, 54], [16, 48]]) { g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); } },
  aze: g => { ['#0092bc', '#e4002b', '#00af66'].forEach((c, k) => { g.fillStyle = c; g.fillRect(0, k * 21.3, 64, 22); }); g.fillStyle = '#fff'; g.beginPath(); g.arc(30, 32, 7, 0, 7); g.fill(); g.fillStyle = '#e4002b'; g.beginPath(); g.arc(32, 32, 6, 0, 7); g.fill(); },
  bel: g => { ['#000', '#fdda24', '#ef3340'].forEach((c, k) => { g.fillStyle = c; g.fillRect(k * 21.3, 0, 22, 64); }); },
  chn: g => { g.fillStyle = '#de2910'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#ffde00'; g.beginPath(); g.arc(14, 16, 7, 0, 7); g.fill(); for (const [x, y] of [[28, 8], [33, 15], [33, 24], [28, 30]]) { g.beginPath(); g.arc(x, y, 2.5, 0, 7); g.fill(); } },
  bhr: g => { g.fillStyle = '#ce1126'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, 0); g.lineTo(22, 0); for (let k = 0; k < 5; k++) { g.lineTo(32, k * 12.8 + 6.4); g.lineTo(22, (k + 1) * 12.8); } g.lineTo(0, 64); g.fill(); },
  ksa: g => { g.fillStyle = '#006c35'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#fff'; g.fillRect(14, 22, 36, 4); g.fillRect(16, 38, 32, 3); },
  usa: g => { for (let k = 0; k < 7; k++) { g.fillStyle = k % 2 ? '#fff' : '#b22234'; g.fillRect(0, k * 9.2, 64, 9.2); } g.fillStyle = '#3c3b6e'; g.fillRect(0, 0, 28, 28); },
  aut: g => { ['#ed2939', '#fff', '#ed2939'].forEach((c, k) => { g.fillStyle = c; g.fillRect(0, k * 21.3, 64, 22); }); },
  hun: g => { ['#ce2939', '#fff', '#477050'].forEach((c, k) => { g.fillStyle = c; g.fillRect(0, k * 21.3, 64, 22); }); },
  sgp: g => { g.fillStyle = '#ef3340'; g.fillRect(0, 0, 64, 32); g.fillStyle = '#fff'; g.fillRect(0, 32, 64, 32); g.beginPath(); g.arc(14, 16, 8, 0, 7); g.fill(); g.fillStyle = '#ef3340'; g.beginPath(); g.arc(17, 16, 7, 0, 7); g.fill(); },
  qat: g => { g.fillStyle = '#8a1538'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, 0); g.lineTo(18, 0); for (let k = 0; k < 9; k++) { g.lineTo(26, k * 7.1 + 3.5); g.lineTo(18, (k + 1) * 7.1); } g.lineTo(0, 64); g.fill(); },
  uae: g => { ['#00732f', '#fff', '#000'].forEach((c, k) => { g.fillStyle = c; g.fillRect(16, k * 21.3, 48, 22); }); g.fillStyle = '#ff0000'; g.fillRect(0, 0, 16, 64); },
  chk: g => { for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = (x + y) % 2 ? '#111' : '#fff'; g.fillRect(x * 16, y * 16, 16, 16); } },
};
const FLAG_SETS = { def: ['ita', 'ned', 'gbr', 'esp', 'ger', 'fra', 'bra', 'mex', 'mon', 'jpn', 'can', 'aus', 'chk', 'ita', 'ned', 'gbr'] };
const atlasCache = new Map();
function flagAtlas(list) {
  const L = list || FLAG_SETS.def, key = L.join(',');
  if (atlasCache.has(key)) return atlasCache.get(key);
  const c = document.createElement('canvas'); c.width = 64 * L.length; c.height = 64;
  const g = c.getContext('2d');
  L.forEach((k, i) => { g.save(); g.translate(i * 64, 0); g.beginPath(); g.rect(0, 0, 64, 64); g.clip(); (FLAG_DRAW[k] || FLAG_DRAW.chk)(g); g.restore(); });
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const a = { tex, n: L.length }; atlasCache.set(key, a); return a;
}

export class Scenery {
  constructor(scene, track, renderer, quality) {
    this.scene = scene; this.track = track; this.renderer = renderer; this.quality = quality;
    this.low = quality === 'low';
    this.ultra = quality === 'ultra';   // grafica ultra: più alberi, auto, case e terreno più fitto
    this.group = new THREE.Group();
    scene.add(this.group);
    this.aniso = renderer.capabilities.getMaxAnisotropy();
    this.occupied = []; // aree occupate (tribune, box, paddock...) dove non mettere alberi: [x, z, r]
    this.time = 0;
    this.animated = [];
    this.batch = new Batch();
    this.colored = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.05 });
    this.buildIndex();
    this.setupLake();
  }

  // Indice spaziale dei campioni per calcoli di distanza rapidi
  buildIndex() {
    const S = this.track.samples;
    this.cell = 40;
    this.grid = new Map();
    S.forEach((s, i) => {
      if (s.hidden) return;              // (prova di rally: il ritorno nascosto non conta per terreno, alberi e oggetti)
      const k = `${Math.floor(s.x / this.cell)},${Math.floor(s.z / this.cell)}`;
      if (!this.grid.has(k)) this.grid.set(k, []);
      this.grid.get(k).push(i);
    });
    let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9, minY = 1e9;
    S.forEach(s => { if (s.hidden) return; minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x); minZ = Math.min(minZ, s.z); maxZ = Math.max(maxZ, s.z); minY = Math.min(minY, s.y); });
    this.bounds = { minX, maxX, minZ, maxZ };
    this.center = new THREE.Vector3((minX + maxX) / 2, 0, (minZ + maxZ) / 2);
    this.floorY = minY - 14;          // quota della pianura lontana
    this.coarse = S.filter((s, i) => i % 6 === 0 && !s.hidden);
    const pad = 700;
    this.terrainBox = { x0: minX - pad, x1: maxX + pad, z0: minZ - pad, z1: maxZ + pad };
  }

  // il punto è dentro l'anello della pista?
  insideTrack(x, z) {
    const S = this.track.samples, n = S.length;
    let c = false;
    for (let i = 0, j = n - 3; i < n; j = i, i += 3) {
      const a = S[i], q = S[j];
      if (((a.z > z) !== (q.z > z)) && (x < (q.x - a.x) * (z - a.z) / (q.z - a.z) + a.x)) c = !c;
    }
    return c;
  }

  // il punto dell'interno più lontano dalla pista ospita un lago
  setupLake() {
    const b = this.bounds;
    const inside = (x, z) => this.insideTrack(x, z);
    let best = null;
    for (let x = b.minX; x < b.maxX; x += 20) for (let z = b.minZ; z < b.maxZ; z += 20) {
      const d = this.nearest(x, z, 8).d;
      if ((!best || d > best.d) && inside(x, z)) best = { x, z, d };
    }
    const R = Math.min(140, best.d - 95);
    this.lake = { x: best.x, z: best.z, R };
    this.lake.water = this.baseHeight(best.x, best.z) - 1.2;
  }
  lakeR(a) { return this.lake.R * (1 + 0.14 * Math.sin(3 * a + 1) + 0.08 * Math.sin(5 * a + 2) + 0.05 * Math.sin(7 * a)); }

  nearest(x, z, maxCells = 3) {
    const cx = Math.floor(x / this.cell), cz = Math.floor(z / this.cell);
    let best = -1, bd = Infinity;
    for (let r = 0; r <= maxCells; r++) {
      for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
        const arr = this.grid.get(`${cx + i},${cz + j}`);
        if (!arr) continue;
        for (const k of arr) {
          const s = this.track.samples[k];
          const d = (s.x - x) ** 2 + (s.z - z) ** 2;
          if (d < bd) { bd = d; best = k; }
        }
      }
      if (best >= 0 && Math.sqrt(bd) < r * this.cell) break;
    }
    if (best < 0) {
      this.coarse.forEach(s => { const d = (s.x - x) ** 2 + (s.z - z) ** 2; if (d < bd) { bd = d; best = Math.round(s.s / this.track.step); } });
    }
    return { i: best, d: Math.sqrt(bd) };
  }

  // distanza dal muro più vicino (negativa = dentro la pista)
  clearance(x, z) {
    const nr = this.nearest(x, z);
    const s = this.track.samples[nr.i];
    // la barriera dal lato del punto (non la più lontana dei due lati: davanti ai box quella dall'altra parte
    // della pista è molto più in là e i box venivano scartati come se fossero in pista)
    const left = (x - s.x) * s.nx + (z - s.z) * s.nz >= 0;
    return { d: nr.d - (left ? s.wallLVis ?? s.wallL : s.wallRVis ?? s.wallR), nr, s };
  }

  baseHeight(x, z) {
    const S = this.track.samples;
    const nr = this.nearest(x, z);
    const s = S[nr.i];
    const wall = Math.max(s.wallLVis ?? s.wallL, s.wallRVis ?? s.wallR);
    // quota media pesata sulla pista (continua tra zone a quote diverse)
    let ws = 0, ys = 0;
    for (const c of this.coarse) {
      const d2 = (c.x - x) ** 2 + (c.z - z) ** 2 + 100;
      const w = 1 / (d2 * d2);
      ws += w; ys += w * c.y;
    }
    const yIdw = ys / ws;
    const near = s.y - 0.6;
    const t = smooth(wall + 6, wall + 70, nr.d);
    const hills = (Math.sin(x * 0.006) * Math.cos(z * 0.0075) * 0.5 + 0.5) * 26 + Math.sin(x * 0.017 + z * 0.011) * 6 + 6
      + (Math.sin(x * 0.0021 + 1.3) * Math.cos(z * 0.0027) * 0.5 + 0.5) * 40 * smooth(300, 700, nr.d);
    const far = smooth(wall + 30, wall + 260, nr.d);
    let y = near * (1 - t) + (yIdw - 0.6) * t + far * hills;
    // ai bordi la campagna scende verso la pianura lontana (niente "scalino" all'orizzonte)
    const tb = this.terrainBox;
    const edge = Math.min(x - tb.x0, tb.x1 - x, z - tb.z0, tb.z1 - z);
    const e = smooth(0, 260, edge);
    return this.floorY + 1 + (y - this.floorY - 1) * e;
  }

  heightAt(x, z) {
    let y = this.baseHeight(x, z);
    const L = this.lake;
    if (L && L.water != null) {
      const dx = x - L.x, dz = z - L.z, rr = Math.hypot(dx, dz);
      const Rl = this.lakeR(Math.atan2(dz, dx));
      if (rr < Rl + 40) {
        if (rr < Rl) y = L.water - 0.4 - 5 * smooth(Rl, Rl - 50, rr);
        else y = L.water + 0.25 + (y - L.water - 0.25) * smooth(Rl, Rl + 40, rr);
      }
    }
    return y;
  }

  build() {
    // materiali fotografici (grafica media e alta)
    if (!this.low) { setAniso(this.aniso); triplanar(this.colored, 'concrete', { scale: 3, strength: 0.45, normal: 0.6 }); }
    const steps = ['sky', 'mountains', 'terrain', 'water', 'pitBuilding', 'grandstands', 'gantry', 'billboards', 'bigScreen',
      'bridge', 'trackside', 'brakeBoards', 'marshals', 'spectators', 'campsite', 'village', 'windFarm', 'balloons', 'birds', 'trees', 'bushes'];
    for (const s of steps) { const t0 = performance.now(); this[s](); if (window.__perfLog) console.log('PERF', s, Math.round(performance.now() - t0)); }
    this.batch.flush(this.group);
  }

  // ------------------------------------------------------------------ cielo
  sky() {
    const geo = new THREE.SphereGeometry(4000, 48, 24);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {
        top: { value: new THREE.Color(ENV.skyTop) }, horizon: { value: new THREE.Color(ENV.horizon) },
        sunDir: { value: ENV.sunDir.clone() }, time: { value: 0 }, rain: { value: ENV.rain || 0 },
        night: { value: ENV.night || 0 }, moonDir: { value: (ENV.moonDir || ENV.sunDir).clone() },
      },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }',
      fragmentShader: `
        uniform vec3 top; uniform vec3 horizon; uniform vec3 sunDir; uniform float time; uniform float rain; uniform float night; uniform vec3 moonDir; varying vec3 vP;
        float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(h21(i), h21(i + vec2(1,0)), f.x), mix(h21(i + vec2(0,1)), h21(i + vec2(1,1)), f.x), f.y); }
        float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ v += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; } return v; }
        void main(){
          vec3 d = normalize(vP);
          float h = d.y;
          if (night > 0.5) {
            // notte: blu profondissimo, alone della città all'orizzonte, stelle, luna e nuvole scure
            vec3 c = mix(horizon, top, pow(max(h, 0.0), 0.4));
            c = mix(c, horizon * 0.7, smoothstep(0.0, -0.15, h));
            if (h > 0.0) {
              vec3 q = d * 380.0, iq = floor(q), fq = fract(q) - 0.5;
              float r1 = h21(iq.xy * 0.173 + vec2(iq.z * 1.71, iq.z * 0.37));
              float r2 = h21(iq.zy * 0.291 + vec2(iq.x * 0.53, 3.1));
              float st = step(0.9955, r1) * smoothstep(0.03, 0.3, h) * smoothstep(0.42, 0.1, length(fq));
              c += vec3(0.85, 0.9, 1.0) * st * (0.5 + 1.6 * r2) * (0.75 + 0.25 * sin(time * 3.0 + r2 * 60.0)) * (1.0 - rain);
              vec2 uv = d.xz / (h + 0.35) * 2.2 + vec2(time * 0.006, time * 0.002);
              float n = fbm(uv) * 0.8 + fbm(uv * 3.1 + 7.0) * 0.2;
              float cov = max(smoothstep(0.5, 0.66, n), rain) * smoothstep(0.02, 0.2, h);
              float md0 = max(dot(d, normalize(moonDir)), 0.0);
              c = mix(c, vec3(0.035, 0.04, 0.055) + vec3(0.1, 0.11, 0.13) * pow(md0, 12.0), cov * 0.85);
            }
            float md = max(dot(d, normalize(moonDir)), 0.0);
            float disc = smoothstep(0.99978, 0.99985, md);
            c += vec3(0.95, 0.96, 1.0) * disc * 2.4 * (1.0 - 0.9 * rain) + vec3(0.5, 0.56, 0.7) * (pow(md, 400.0) * 0.4 + pow(md, 25.0) * 0.05) * (1.0 - 0.7 * rain);
            gl_FragColor = vec4(c, 1.0);
            #include <colorspace_fragment>
            return;
          }
          vec3 col = mix(horizon, top, pow(max(h, 0.0), 0.5));
          col = mix(col, horizon * 0.92, smoothstep(0.0, -0.15, h));
          float sd = max(dot(d, normalize(sunDir)), 0.0);
          // nuvole: strato proiettato sulla volta, più rade vicino all'orizzonte
          if (h > 0.0) {
            vec2 uv = d.xz / (h + 0.35) * 2.2 + vec2(time * 0.006, time * 0.002);
            float n = fbm(uv) * 0.8 + fbm(uv * 3.1 + 7.0) * 0.2;
            // cumuli: bordi netti, pancia grigio-azzurra, cima bianca illuminata
            float cov = smoothstep(0.5, 0.62, n) * smoothstep(0.03, 0.22, h);
            float shade = smoothstep(0.45, 0.85, fbm(uv * 2.3 + 3.0)) * 0.7 + (1.0 - smoothstep(0.5, 0.75, n)) * 0.3;
            vec3 cloud = mix(vec3(1.05, 1.04, 1.02), vec3(0.62, 0.68, 0.78), shade * 0.8);
            cloud += vec3(1.0, 0.86, 0.62) * pow(sd, 8.0) * 0.35;
            col = mix(col, cloud, cov * 0.95);
          }
          // pioggia: cielo coperto da nuvoloni grigi che corrono col vento, più scuri dove piove forte
          if (rain > 0.0) {
            vec2 ou = d.xz / (max(h, 0.0) + 0.22) * 1.3 + vec2(time * 0.03, time * 0.012);
            float o1 = fbm(ou), o2 = fbm(ou * 2.7 + 11.0);
            vec3 ov = mix(vec3(0.34, 0.37, 0.42), vec3(0.7, 0.73, 0.77), smoothstep(0.3, 0.75, o1 * 0.75 + o2 * 0.25));
            ov *= 1.0 - 0.25 * rain * smoothstep(0.55, 0.8, o2);
            ov = mix(ov, horizon, smoothstep(0.28, -0.02, h));
            col = mix(col, ov, min(1.0, 0.75 + 0.25 * rain));
          }
          // sole: disco, alone e luce diffusa (dietro le nuvole quando piove)
          col += vec3(1.0, 0.93, 0.78) * (pow(sd, 1400.0) * 6.0 + pow(sd, 60.0) * 0.35 + pow(sd, 6.0) * 0.12) * (1.0 - 0.97 * min(1.0, rain * 2.0));
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    this.skyMesh = new THREE.Mesh(geo, mat);
    this.skyMesh.renderOrder = -1;
    this.skyMesh.frustumCulled = false;
    this.scene.add(this.skyMesh);
  }

  // montagne lontane in due catene: rilievi veri (boschi, roccia, neve sulle cime),
  // illuminati dal sole e velati d'azzurro dalla distanza (prospettiva aerea)
  mountains() {
    const sun = ENV.sunDir;
    const haze = new THREE.Color(0xa8c2db);
    const nightHaze = new THREE.Color(ENV.horizon).multiplyScalar(1.3);
    const forest = new THREE.Color(0x3d6a3e), meadow = new THREE.Color(0x6f9a52), rock = new THREE.Color(0x7c8189), snow = new THREE.Color(0xf6f8fb);
    const band = (R0, width, hMax, hazeK, seed, segA, segR, snowLine) => {
      const r = rand(seed);
      const ph = Array.from({ length: 8 }, () => r() * 6.28);
      const H = (a, t) => {
        const env = Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.15)), 0.7);
        const n = 0.55 + 0.22 * Math.sin(a * 4 + ph[0]) + 0.14 * Math.sin(a * 9 + ph[1] + t * 2) + 0.09 * Math.sin(a * 21 + ph[2] - t * 3)
          + 0.06 * Math.sin(a * 47 + ph[3] + t * 5) + 0.05 * Math.sin(t * 9 + a * 13 + ph[4]);
        return hMax * env * Math.max(0.05, n) * (0.75 + 0.25 * Math.sin(a * 2 + ph[5]));
      };
      const cx = this.center.x, cz = this.center.z, y0 = this.floorY - 20;
      const pos = [], idx = [];
      for (let j = 0; j <= segR; j++) for (let i = 0; i <= segA; i++) {
        const a = i / segA * Math.PI * 2, t = j / segR, R = R0 + t * width;
        const jit = (j > 0 && j < segR) ? (r() - 0.5) * width / segR * 0.5 : 0;
        pos.push(cx + Math.cos(a) * (R + jit), y0 + H(a, t) + (j === 0 || j === segR ? -30 : 0), cz + Math.sin(a) * (R + jit));
      }
      for (let j = 0; j < segR; j++) for (let i = 0; i < segA; i++) {
        const a = j * (segA + 1) + i, b = a + 1, c = a + segA + 1, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
      let g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g = g.toNonIndexed();
      g.computeVertexNormals();
      const P = g.attributes.position, N = g.attributes.normal, col = new Float32Array(P.count * 3);
      const c = new THREE.Color(), nrm = new THREE.Vector3();
      for (let v = 0; v < P.count; v += 3) {
        // colore per faccia (stile low-poly): quota media e pendenza
        const hy = (P.getY(v) + P.getY(v + 1) + P.getY(v + 2)) / 3 - y0;
        nrm.set(N.getX(v), N.getY(v), N.getZ(v)).normalize();
        const slope = 1 - nrm.y, f = hy / hMax;
        if (f > snowLine + (r() - 0.5) * 0.06 && slope < 0.75) c.copy(snow);
        else if (f > 0.42 || slope > 0.55) c.copy(rock).offsetHSL(0, 0, (r() - 0.5) * 0.05);
        else if (f > 0.18) c.copy(forest).offsetHSL(0, 0, (r() - 0.5) * 0.04);
        else c.copy(meadow);
        // di notte solo la luna: sagome scure blu che si staccano appena dal cielo
        const light = ENV.night ? 0.07 + 0.12 * Math.max(0, nrm.dot(ENV.moonDir || sun)) : 0.55 + 0.6 * Math.max(0, nrm.dot(sun));
        c.multiplyScalar(light).lerp(ENV.night ? nightHaze : haze, hazeK * (ENV.night ? 0.6 : 1));
        for (let q = 0; q < 3; q++) col.set([c.r, c.g, c.b], (v + q) * 3);
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
      m.frustumCulled = false;
      this.scene.add(m);
    };
    band(3000, 700, 760, 0.5, 3, this.low ? 120 : 180, 7, 0.68);
    band(2200, 420, 260, 0.3, 8, this.low ? 100 : 150, 5, 2);
    // pianura lontana sotto l'orizzonte (la nebbia la fonde col cielo)
    const disk = new THREE.Mesh(new THREE.CircleGeometry(4200, 48), new THREE.MeshLambertMaterial({ color: 0x5f8a4a }));
    disk.rotation.x = -Math.PI / 2;
    disk.position.set(this.center.x, this.floorY, this.center.z);
    this.scene.add(disk);
  }

  // ------------------------------------------------------------------ terreno
  // tipo di appezzamento: 0 prato, 1 grano, 2 bosco, 3 arato, 4 erba medica, 5 girasoli/colza
  field(x, z) {
    const a = 0.38, u = x * Math.cos(a) + z * Math.sin(a), v = -x * Math.sin(a) + z * Math.cos(a);
    const i = Math.floor(u / 115), j = Math.floor(v / 78);
    const h = hash2(i, j);
    const type = h < 0.2 ? 0 : h < 0.36 ? 1 : h < 0.62 ? 2 : h < 0.72 ? 3 : h < 0.9 ? 4 : 5;
    const eu = Math.min(u - i * 115, (i + 1) * 115 - u), ev = Math.min(v - j * 78, (j + 1) * 78 - v);
    return { type, edge: Math.min(eu, ev), h };
  }

  terrain() {
    const tb = this.terrainBox, step = this.low ? 14 : this.ultra ? 7 : 10;
    const nx = Math.ceil((tb.x1 - tb.x0) / step), nz = Math.ceil((tb.z1 - tb.z0) / step);
    const pos = new Float32Array((nx + 1) * (nz + 1) * 3);
    const col = new Float32Array((nx + 1) * (nz + 1) * 3);
    const c = new THREE.Color(), t2 = new THREE.Color();
    const r = rand(5);
    const FIELD = [0x6aa34a, 0xd8b85a, 0x3f7a3a, 0x8a6a48, 0x7fb24e, 0xe0cc48].map(h => new THREE.Color(h));
    const L = this.lake;
    let k = 0;
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const x = tb.x0 + i * step, z = tb.z0 + j * step;
      const y = this.heightAt(x, z);
      pos[k] = x; pos[k + 1] = y; pos[k + 2] = z;
      const cl = this.clearance(x, z).d;
      const n = Math.sin(x * 0.05) * Math.cos(z * 0.04) * 0.5 + 0.5;
      // prato curato vicino alla pista
      c.setHSL(0.25 + n * 0.035, 0.34 + r() * 0.06, 0.31 + n * 0.05 + r() * 0.025);
      // campi coltivati più lontano
      const f = this.field(x, z);
      t2.copy(FIELD[f.type]).offsetHSL((f.h - 0.5) * 0.03, 0, (r() - 0.5) * 0.04);
      c.lerp(t2, smooth(70, 150, cl) * (f.edge < 5 ? 0.4 : 1));
      // sponde sabbiose e fondale del lago
      const rr = Math.hypot(x - L.x, z - L.z);
      if (rr < L.R * 1.4) {
        const Rl = this.lakeR(Math.atan2(z - L.z, x - L.x));
        if (rr < Rl + 14) c.lerp(t2.setHex(0xcdb88a), smooth(Rl + 14, Rl + 4, rr));
        if (rr < Rl) c.lerp(t2.setHex(0x55604a), smooth(Rl, Rl - 30, rr));
      }
      col[k] = c.r; col[k + 1] = c.g; col[k + 2] = c.b;
      k += 3;
    }
    const idx = [];
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i, b2 = a + 1, c2 = a + nx + 1, d = c2 + 1;
      idx.push(a, c2, b2, b2, c2, d);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const tm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: this.low });
    if (!this.low) meadow(tm);
    const mesh = new THREE.Mesh(geo, tm);
    mesh.receiveShadow = true;
    this.group.add(mesh);
  }

  water() {
    const L = this.lake, seg = 72, pos = [L.x, L.water, L.z], idx = [];
    for (let k = 0; k <= seg; k++) {
      const a = k / seg * Math.PI * 2, R = this.lakeR(a) + 6;
      pos.push(L.x + Math.cos(a) * R, L.water, L.z + Math.sin(a) * R);
      if (k) idx.push(0, k + 1, k);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx); g.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ color: 0x1f5f7e, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.92, envMapIntensity: 0.95 });
    // increspature: la normale ondeggia nel tempo
    const uT = { value: 0 };
    mat.onBeforeCompile = sh => {
      sh.uniforms.uT = uT;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform float uT;')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          vec2 q = vW.xz * 0.21;
          float w1 = sin(q.x * 1.0 + q.y * 0.6 + uT * 1.3), w2 = sin(q.x * -0.7 + q.y * 1.3 - uT * 1.1), w3 = sin((q.x + q.y) * 2.7 + uT * 2.1);
          vec3 wn = normalize(vec3(w1 * 0.025 + w3 * 0.012, 1.0, w2 * 0.025 - w3 * 0.01));
          normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);`);
    };
    this.animated.push(t => { uT.value = t; });
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true;
    this.group.add(m);
    this.occupied.push([L.x, L.z, L.R * 1.25 + 12]);
    // pontile e barche
    const wood = 0x8a6a48, s = rand(31);
    const a0 = 2.2, R0 = this.lakeR(a0);
    const px = L.x + Math.cos(a0) * (R0 - 10), pz = L.z + Math.sin(a0) * (R0 - 10);
    this.batch.add(new THREE.BoxGeometry(26, 0.4, 3), this.colored, mat4(px, L.water + 0.6, pz, -a0), wood);
    for (let k = 0; k < 3; k++) {
      const a = a0 + 0.4 + k * 0.5, R = this.lakeR(a) * (0.45 + s() * 0.3);
      const bx = L.x + Math.cos(a) * R, bz = L.z + Math.sin(a) * R, ry = s() * 6;
      this.batch.add(new THREE.BoxGeometry(4.5, 0.7, 1.7), this.colored, mat4(bx, L.water + 0.3, bz, ry), [0xf2f2f2, 0xd8352a, 0x2a62c9][k]);
      if (k === 1) {
        this.batch.add(new THREE.CylinderGeometry(0.06, 0.06, 6), this.colored, mat4(bx, L.water + 3.5, bz, ry), 0xdddddd);
        this.batch.add(new THREE.ConeGeometry(1.4, 5, 3), this.colored, mat4(bx + 0.4, L.water + 3.6, bz, ry, 0.15, 1, 1), 0xffffff);
      }
    }
  }

  // colloca un oggetto a lato pista: indice campione, lato (+1 sx, -1 dx), distanza extra oltre il muro
  place(obj, i, side, extra) {
    const s = this.track.samples[(i + this.track.count) % this.track.count];
    const wall = side > 0 ? (s.wallLVis ?? s.wallL) : (s.wallRVis ?? s.wallR);
    const d = (wall + extra) * side;
    obj.position.set(s.x + s.nx * d, s.y, s.z + s.nz * d);
    // l'asse +Z locale dell'oggetto punta verso la pista
    const toTrack = new THREE.Vector3(-s.nx * side, 0, -s.nz * side);
    obj.rotation.y = Math.atan2(toTrack.x, toTrack.z);
    this.group.add(obj);
    this.occupied.push([obj.position.x, obj.position.z, obj.userData.radius || 40]);
    return obj;
  }

  // posa a lato pista: { x, y, z, ry } con +Z locale verso la pista
  frame(i, side, extra, along = 0) {
    const n = this.track.count, s = this.track.samples[((i % n) + n) % n];
    const wall = side > 0 ? (s.wallLVis ?? s.wallL) : (s.wallRVis ?? s.wallR);
    const d = (wall + extra) * side;
    const x = s.x + s.nx * d + s.tx * along, z = s.z + s.nz * d + s.tz * along;
    return { x, z, y: this.heightAt(x, z), ry: Math.atan2(-s.nx * side, -s.nz * side), s };
  }

  free(x, z, r) { return !this.occupied.some(([ox, oz, rad]) => (ox - x) ** 2 + (oz - z) ** 2 < (rad + r) ** 2); }

  // ------------------------------------------------------------------ tribune
  standMats() {
    if (this._sm) return this._sm;
    const crowdT = tex.crowd(); crowdT.anisotropy = this.aniso;
    const roofT = tex.sponsor(this.brand?.stand || 'NOVA GRAND PRIX', '#ffffff', this.brand?.standBg || ['#6a2cd8', '#2c7be0']);
    this._sm = {
      crowdT,
      grey: new THREE.MeshStandardMaterial({ color: 0xc9ccd2, roughness: 0.8 }),
      dark: new THREE.MeshStandardMaterial({ color: 0x8a8f99, roughness: 0.8 }),
      roof: new THREE.MeshStandardMaterial({ color: 0xeef0f4, roughness: 0.45, metalness: 0.3 }),
      ad: new THREE.MeshStandardMaterial({ map: roofT }),
    };
    return this._sm;
  }

  // tribuna vera (modello 3D): moduli da 31 m affiancati, gradoni con i seggiolini e il pubblico in piedi sui posti
  makeStandModel(length) {
    const g = new THREE.Group(), n = Math.max(1, Math.round(length / 30.9)), sz = length / (n * 30.9), D = 12.74, H = 12.6;
    const seats = propClone('stand').userData.seats || [];
    const fr = mulberryS(length * 97 + (this.fanSeed = (this.fanSeed || 0) + 1));
    g.userData.people = []; g.userData.fans = []; g.userData.banners = []; g.userData.flags = [];
    for (let k = 0; k < n; k++) {
      const m = propClone('stand');
      m.rotation.y = Math.PI / 2; m.scale.set(1, 1, sz);
      const cx = -length / 2 + (k + 0.5) * length / n;
      m.position.set(cx, 0, -D / 2 - 0.4);
      g.add(m);
      // posto del modello (x verso il fondo, z lungo) -> gruppo (x lungo, z verso la pista)
      // file di posti (ogni gradone: profondità e quota dei seggiolini), pubblico lungo tutta la fila
      // tutti i gradoni: dalle file note (seggiolini bianchi) la pendenza e il passo, poi una fila per gradone
      const known = [...new Map(seats.map(([sx, sy]) => [Math.round(sx * 2), [sx, sy]])).values()].sort((a, b) => a[0] - b[0]);
      let rows = known;
      if (known.length >= 2) {
        const [x0, y0] = known[0], [x1, y1] = known[known.length - 1], slope = (y1 - y0) / ((x1 - x0) || 1);
        let step = Infinity; for (let q = 1; q < known.length; q++) step = Math.min(step, Math.abs(known[q][0] - known[q - 1][0]) || Infinity);
        if (!isFinite(step) || step < 0.6) step = 0.85;
        rows = []; for (let xx = Math.min(x0, x1); xx <= D / 2 - 0.8 && y0 + (xx - x0) * slope < H - 1.2; xx += step) rows.push([xx, y0 + (xx - x0) * slope]);   // (fino all'ultimo gradone in alto)
      }
      for (const [sx, sy] of rows) for (let zz = -14.8; zz <= 14.8; zz += (this.ultra ? 0.62 : 0.85)) {
        if (Math.abs(zz) < 0.9 || Math.abs(Math.abs(zz) - 9.9) < 0.9) continue;     // (le scale tra i settori)
        const p = new THREE.Vector3(cx + zz * sz, sy, -D / 2 - 0.4 + sx);
        if (fr() < 0.82) g.userData.people.push(p);
        if (fr() < 0.03) g.userData.fans.push(p.clone().add(new THREE.Vector3(0, 1.3, 0)));
      }
    }
    for (let x = -length / 2 + 6; x < length / 2 - 6; x += 13 + fr() * 10) if (fr() < 0.75) g.userData.banners.push(new THREE.Vector3(x, 2.4, 0.3));
    for (let x = -length / 2 + 3; x <= length / 2 - 2; x += Math.max(8, length / 6)) g.userData.flags.push(new THREE.Vector3(x, H + 0.6, -D - 0.2));
    g.userData.radius = Math.max(length, D) * 0.7;
    return g;
  }

  makeStand(length, rows) {
    if (hasProp('stand') && hasProp('man')) return this.makeStandModel(length);
    const M = this.standMats();
    const g = new THREE.Group();
    const crowdT = M.crowdT.clone(); crowdT.needsUpdate = true;
    crowdT.repeat.set(length / 28, rows / 16 * 1.1);
    const depth = rows * 0.85, height = rows * 0.55;
    // gradinata inclinata con pubblico
    const slope = new THREE.Mesh(new THREE.PlaneGeometry(length, Math.hypot(depth, height)), new THREE.MeshStandardMaterial({ map: crowdT, roughness: 0.95 }));
    slope.rotation.x = -Math.atan2(depth, height); // inclinata verso la pista (+Z)
    slope.position.set(0, 2 + height / 2, -depth / 2);
    slope.receiveShadow = true;
    g.add(slope);
    // basamento, pareti, tetto a sbalzo con travi e bandiere
    const base = new THREE.Mesh(new THREE.BoxGeometry(length, 2, depth + 1), M.dark);
    base.position.set(0, 1, -depth / 2); base.castShadow = true; base.receiveShadow = true; g.add(base);
    const back = new THREE.Mesh(new THREE.BoxGeometry(length, height + 5, 0.6), M.grey);
    back.position.set(0, (height + 5) / 2, -depth - 0.3); back.castShadow = true; g.add(back);
    for (const s of [-1, 1]) {
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.6, height + 4, depth + 1), M.grey);
      side.position.set(s * length / 2, (height + 4) / 2, -depth / 2); side.castShadow = true; g.add(side);
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(length + 2, 0.5, depth + 5), M.roof);
    roof.position.set(0, height + 7, -depth / 2 + 1.5); roof.rotation.x = 0.08; roof.castShadow = true; g.add(roof);
    for (let x = -length / 2 + 4; x <= length / 2 - 4; x += 16) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, height + 7), M.grey);
      p.position.set(x, (height + 7) / 2, -depth + 1); g.add(p);
    }
    const ad = new THREE.Mesh(new THREE.PlaneGeometry(length, 2), M.ad);
    ad.position.set(0, 1.1, 0.51); g.add(ad);
    // tifosi con le bandiere in mano (punti sulla gradinata: x, quota, profondità) e striscioni sul parapetto
    g.userData.fans = [];
    const fr = mulberryS(length * 131 + rows * 7 + (this.fanSeed = (this.fanSeed || 0) + 1));
    const nFans = Math.round(length * rows / (this.low ? 70 : 34));
    for (let k = 0; k < nFans; k++) {
      const f = 0.08 + fr() * 0.88;
      g.userData.fans.push(new THREE.Vector3((fr() - 0.5) * (length - 2), 2 + f * height + 1.25, -f * depth + 0.2));
    }
    g.userData.banners = [];
    for (let x = -length / 2 + 6; x < length / 2 - 6; x += 13 + fr() * 10) if (fr() < 0.75) g.userData.banners.push(new THREE.Vector3(x, 2.75, 0.55));
    // bandiere sul tetto
    g.userData.flags = [];
    for (let x = -length / 2 + 3; x <= length / 2 - 2; x += Math.max(8, length / 6)) g.userData.flags.push(new THREE.Vector3(x, height + 7.3, -depth - 0.5));
    g.userData.radius = Math.max(length, depth) * 0.7;
    return g;
  }

  grandstands() {
    const n = this.track.count, st = this.track.step;
    const stands = [];
    // tribune lungo il rettilineo principale (lato sinistro)
    const main = [-40, 30, 100, 170].map(m => Math.round(m / st));
    main.forEach(i => stands.push(this.place(this.makeStand(62, 22), i, 1, 5)));
    // tribune in corrispondenza delle curve più lente, lato esterno
    const S = this.track.samples;
    const used = [];
    for (let i = 0; i < n; i += 5) {
      const c = S[i].curv;
      if (Math.abs(c) < 0.018) continue;
      if (used.some(u => Math.min(Math.abs(u - i), n - Math.abs(u - i)) < 90)) continue;
      used.push(i);
      const side = c > 0 ? 1 : -1;   // esterno curva
      stands.push(this.place(this.makeStand(46, 16), i, side, 10));
    }
    // bandiere (istanze con animazione del vento)
    const pts = [];
    for (const g of stands) { g.updateMatrixWorld(true); for (const p of g.userData.flags) pts.push(p.clone().applyMatrix4(g.matrixWorld)); }
    this.standPos = stands.map(g => g.position.clone());   // per il rumore del pubblico
    this.flags(pts);
    this.fanFlags(stands, this.fanNations);
    this.standPeople(stands);
  }

  // pubblico in tribuna (tribune vere): una persona per posto, girata verso la pista, che salta ed esulta
  standPeople(stands) {
    const P = [], r = mulberryS(stands.length * 53 + 9);
    for (const g of stands) {
      if (!g.visible || !g.userData.people) continue;
      g.updateMatrixWorld(true);
      for (const p of g.userData.people) { const w = p.clone().applyMatrix4(g.matrixWorld); P.push([w.x, w.y, w.z, r(), g.rotation.y]); }
    }
    if (!P.length) return;
    const uT = { value: 0 };
    const jump = m => {
      m.onBeforeCompile = sh => {
        sh.uniforms.uT = uT;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;')
          .replace('#include <begin_vertex>', `#include <begin_vertex>
            float ph = fract(sin(instanceMatrix[3][0] * 12.9 + instanceMatrix[3][2] * 78.2) * 43758.5);
            transformed.y += max(0.0, sin(uT * (5.0 + ph * 3.0) + ph * 40.0)) * 0.14 * step(0.7, ph);`);
      };
      m.customProgramCacheKey = () => 'standfans';
      return m;
    };
    this.animated.push(t => { uT.value = t; });
    this.peopleModels(P, [0xe8463a, 0xf08a2a, 0xf6d24a, 0x2f6fd6, 0xffffff, 0x1f1f1f, 0xd94b8c, 0x3aa35a, 0xff7b1c, 0xc0262c, 0x6a2cd8, 0x0b3a7a], jump, 2);
  }

  // bandiere sventolate dai tifosi sulle tribune (di tanti paesi, come in un Gran Premio vero) e striscioni
  fanFlags(stands, nations = null) {
    const pts = [], ban = [];
    for (const g of stands) {
      g.updateMatrixWorld(true);
      for (const p of g.userData.fans || []) pts.push([p.clone().applyMatrix4(g.matrixWorld), g.rotation.y]);
      for (const p of g.userData.banners || []) ban.push([p.clone().applyMatrix4(g.matrixWorld), g.rotation.y]);
    }
    if (pts.length) {
      const atlas = flagAtlas(nations);
      const geo = new THREE.PlaneGeometry(1.05, 0.68, 6, 1).translate(0.525, 0, 0);
      const tile = new Float32Array(pts.length), r = mulberryS(pts.length * 17 + 3);
      for (let k = 0; k < pts.length; k++) tile[k] = Math.floor(r() * atlas.n);
      geo.setAttribute('aTile', new THREE.InstancedBufferAttribute(tile, 1));
      const mat = new THREE.MeshStandardMaterial({ map: atlas.tex, side: THREE.DoubleSide, roughness: 0.85 });
      const uT = { value: 0 }, N = atlas.n;
      mat.onBeforeCompile = sh => {
        sh.uniforms.uT = uT;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT; attribute float aTile;')
          .replace('#include <uv_vertex>', `#include <uv_vertex>\n#ifdef USE_MAP\n vMapUv = vec2((uv.x + aTile) / ${N.toFixed(1)}, uv.y);\n#endif`)
          .replace('#include <begin_vertex>', `#include <begin_vertex>
            float ph = instanceMatrix[3][0] * 0.71 + instanceMatrix[3][2] * 0.53;
            // sventolata: la bandiera ondeggia e il braccio la muove avanti e indietro
            transformed.z += sin(position.x * 5.0 - uT * 9.0 + ph) * position.x * 0.22;
            transformed.y += sin(uT * (2.0 + fract(ph) * 2.0) + ph) * 0.18 * position.x;`);
      };
      mat.customProgramCacheKey = () => 'fanflags' + N;
      this.animated.push(t => { uT.value = t; });
      const inst = new THREE.InstancedMesh(geo, mat, pts.length);
      const stick = new THREE.CylinderGeometry(0.02, 0.02, 1.3, 4);
      pts.forEach(([p, ry], k) => {
        inst.setMatrixAt(k, mat4(p.x, p.y + 0.55, p.z, ry + (r() - 0.5) * 1.2 + Math.PI / 2));
        this.batch.add(stick, this.colored, mat4(p.x, p.y, p.z, 0, 1, 1, 1, (r() - 0.5) * 0.4, (r() - 0.5) * 0.4), 0x3a3a3a);
      });
      this.group.add(inst);
    }
    // striscioni dei tifosi appesi al parapetto
    if (ban.length) {
      const msgs = this.bannerTexts || ['FORZA!', 'GO GO GO!', 'VAMOS!', 'ALLEZ!', 'TIFOSI', 'WE ❤ F1', 'P1!', 'NOVA ❤', 'CIAO MAMMA!', 'SEMPRE AVANTI'];
      const cols = [['#d8231f', '#fff'], ['#ffd21e', '#111'], ['#1f4fd8', '#fff'], ['#fff', '#d8231f'], ['#111', '#ffd21e'], ['#1f9a4a', '#fff']];
      const r = mulberryS(ban.length * 31 + 5);
      ban.forEach(([p, ry], k) => {
        const c = document.createElement('canvas'); c.width = 256; c.height = 64;
        const x = c.getContext('2d'), col = cols[Math.floor(r() * cols.length)];
        x.fillStyle = col[0]; x.fillRect(0, 0, 256, 64);
        x.fillStyle = col[1]; x.font = 'italic 900 38px "Titillium Web", Arial'; x.textAlign = 'center'; x.textBaseline = 'middle';
        x.fillText(msgs[Math.floor(r() * msgs.length)], 128, 34);
        const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = this.aniso;
        const w = 4.5 + r() * 2.5;
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 4, 8, 1), new THREE.MeshStandardMaterial({ map: t, roughness: 0.9, side: THREE.DoubleSide }));
        // un po' afflosciato al centro
        const pa = m.geometry.attributes.position;
        for (let i = 0; i < pa.count; i++) pa.setY(i, pa.getY(i) - 0.12 * (1 - (2 * pa.getX(i) / w) ** 2));
        m.position.copy(p); m.rotation.y = ry; m.rotation.x = -0.05;
        this.group.add(m);
      });
    }
  }

  // postazioni dei commissari di percorso lungo la pista (cabina, commissario arancione, telecamera TV ogni tanto)
  marshals() {
    const S = this.track.samples, n = this.track.count, st = this.track.step;
    const r = mulberryS(4242), spacing = Math.round(260 / st);
    const booth = new THREE.BoxGeometry(2.2, 2.3, 2), roof = new THREE.BoxGeometry(2.6, 0.18, 2.4);
    const body = new THREE.CapsuleGeometry(0.24, 0.85, 3, 8), head = new THREE.SphereGeometry(0.15, 10, 8);
    const tripod = new THREE.CylinderGeometry(0.03, 0.09, 1.5, 5), cam = new THREE.BoxGeometry(0.35, 0.3, 0.75), lens = new THREE.CylinderGeometry(0.11, 0.11, 0.3, 10);
    const model = hasProp('cabin') && hasProp('man'), booths = [], people = [], cams = []; const panels = [];
    for (let i = Math.round(spacing / 2); i < n; i += spacing) {
      const side = Math.abs(S[i].curv) > 0.004 ? (S[i].curv > 0 ? 1 : -1) : (r() < 0.5 ? 1 : -1);    // all'esterno delle curve
      const f = this.frame(i, side, 3.4);   // (un metro più indietro: sulle piste vere lo spazio libero si misura dal muro)
      if (!this.free(f.x, f.z, 2.2)) continue;
      const cs = Math.cos(f.ry), sn = Math.sin(f.ry);
      const L = (lx, lz) => [f.x + lx * cs + lz * sn, f.z - lx * sn + lz * cs];
      let [x, z] = L(0, -0.8);
      // cabina e commissari veri (modelli 3D: la cabina e due persone in tuta arancione) se ci sono
      // pannello luminoso del commissario (giallo con la safety car, verde alla ripartenza), rivolto alla pista
      if (hasProp('ledpanel')) { const [px, pz] = L(-4.4, 0.8); panels.push(mat4(px, f.y - 0.02, pz, f.ry + Math.PI)); }
      if (model) {
        booths.push(mat4(x, f.y - 0.05, z, f.ry));
        for (const lx of [-1.9, 2.0]) { [x, z] = L(lx, 0.6); people.push(mat4(x, f.y, z, f.ry + (r() - 0.5) * 0.8)); }
      } else {
      this.batch.add(booth, this.colored, mat4(x, f.y + 1.15, z, f.ry), 0xf3f3f1);
      this.batch.add(roof, this.colored, mat4(x, f.y + 2.4, z, f.ry), 0xe2741e);
      // commissario in tuta arancione (e il collega)
      for (const lx of [-1.6, 1.7]) {
        [x, z] = L(lx, 0.4);
        this.batch.add(body, this.colored, mat4(x, f.y + 0.75, z, f.ry), 0xf07a19);
        this.batch.add(head, this.colored, mat4(x, f.y + 1.45, z, f.ry), 0xd9a47c);
      }
      }
      // telecamera TV su treppiede, ogni tanto (modello 3D vero se c'è)
      if (r() < 0.4 && hasProp('tvcam')) { [x, z] = L(3.4, 0.2); cams.push(mat4(x, f.y, z, f.ry + 0.6 + Math.PI)); }
      else if (r() < 0.4) {
        [x, z] = L(3.4, 0.2);
        this.batch.add(tripod, this.colored, mat4(x, f.y + 0.75, z, f.ry), 0x2a2a2a);
        this.batch.add(cam, this.colored, mat4(x, f.y + 1.65, z, f.ry + 0.6), 0x1b1d22);
        const [lx2, lz2] = L(3.4 + Math.sin(0.6) * 0.45, 0.2 + Math.cos(0.6) * 0.45);
        this.batch.add(lens, this.colored, mat4(lx2, f.y + 1.67, lz2, f.ry + 0.6, 1, 1, 1, Math.PI / 2), 0x0d0d0f);
      }
      this.occupied.push([f.x, f.z, 4]);
    }
    if (cams.length) this.group.add(propInstances('tvcam', cams));
    if (panels.length) {
      const fm = this.flagMat = new THREE.MeshStandardMaterial({ color: 0x0b0b0c, emissive: 0xffc400, emissiveIntensity: 0, roughness: 0.3 });
      this.group.add(this.propWithFace('ledpanel', panels, 'Glass1Mtl', fm));
      this.flagState = 0;
      // 0 spento, 1 giallo lampeggiante (safety car), 2 verde (pista libera)
      this.animated.push(t => {
        const st = this.flagState;
        fm.emissive.setHex(st === 2 ? 0x18ff3c : 0xffc400);
        fm.emissiveIntensity = st === 0 ? 0 : st === 1 ? (Math.sin(t * 9) > 0 ? 2.6 : 0.15) : 2.2;
      });
    }
    if (model && booths.length) {
      this.group.add(propInstances('cabin', booths));
      // commissari: il modello della persona con tuta (maglia e pantaloni) arancione
      const tpl = propClone('man'); tpl.updateMatrixWorld(true);
      tpl.traverse(o => {
        if (!o.isMesh) return;
        let mat = o.material;
        if (/blusa|calca/i.test(mat.name)) { mat = mat.clone(); mat.color.set(0xf07a19); }
        const im = new THREE.InstancedMesh(o.geometry, mat, people.length);
        people.forEach((M, k) => im.setMatrixAt(k, M.clone().multiply(o.matrixWorld)));
        im.computeBoundingSphere(); im.castShadow = true; im.receiveShadow = true;
        this.group.add(im);
      });
    }
  }

  // stormi di uccelli che volano in cerchio nel cielo (battono le ali)
  birds() {
    const r = mulberryS(99), b = this.track.samples, n = this.track.count;
    const geo = new THREE.BufferGeometry();
    // una "V" con due ali (6 vertici): le punte delle ali si muovono nel vertex shader
    geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.18, -0.9, 0, -0.1, 0, 0, -0.2, 0, 0, 0.18, 0, 0, -0.2, 0.9, 0, -0.1], 3));
    geo.computeVertexNormals();
    const mat = new THREE.MeshBasicMaterial({ color: 0x2a2c30, side: THREE.DoubleSide, fog: true });
    const uT = { value: 0 };
    mat.onBeforeCompile = sh => {
      sh.uniforms.uT = uT;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float ph = instanceMatrix[3][0] * 1.7 + instanceMatrix[3][2] * 0.9;
          transformed.y += abs(position.x) * sin(uT * 9.0 + ph) * 0.6;`);
    };
    const flocks = [], N = 14;
    for (let f = 0; f < 4; f++) {
      const s = b[Math.floor(r() * n)];
      flocks.push({ cx: s.x + (r() - 0.5) * 300, cz: s.z + (r() - 0.5) * 300, y: s.y + 45 + r() * 50, R: 60 + r() * 90, w: (0.06 + r() * 0.06) * (r() < 0.5 ? 1 : -1), a0: r() * 6.28,
        off: Array.from({ length: N }, () => [(r() - 0.5) * 14, (r() - 0.5) * 6, (r() - 0.5) * 14, 0.8 + r() * 0.5]) });
    }
    const inst = new THREE.InstancedMesh(geo, mat, flocks.length * N);
    inst.frustumCulled = false;
    this.group.add(inst);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    this.animated.push(t => {
      uT.value = t;
      let k = 0;
      for (const F of flocks) {
        const a = F.a0 + t * F.w, cx = F.cx + Math.cos(a) * F.R, cz = F.cz + Math.sin(a) * F.R;
        const dir = Math.atan2(Math.cos(a) * F.w, -Math.sin(a) * F.w);
        for (const [ox, oy, oz, s] of F.off) {
          v.set(cx + ox, F.y + oy + Math.sin(t * 0.7 + ox) * 1.5, cz + oz);
          e.set(0, -dir + Math.PI / 2, 0); q.setFromEuler(e); sc.set(s, s, s);
          inst.setMatrixAt(k++, m.compose(v, q, sc));
        }
      }
      inst.instanceMatrix.needsUpdate = true;
    });
  }

  flags(points) {
    const geo = new THREE.PlaneGeometry(2.6, 1.6, 10, 1).translate(1.3, 0, 0);
    const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8 });
    const uT = { value: 0 };
    mat.onBeforeCompile = sh => {
      sh.uniforms.uT = uT;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float ph = instanceMatrix[3][0] * 0.3 + instanceMatrix[3][2] * 0.2;
          transformed.z += sin(position.x * 2.2 - uT * 7.0 + ph) * position.x * 0.12;
          transformed.y += sin(position.x * 1.6 - uT * 5.0 + ph) * position.x * 0.03;`);
    };
    this.animated.push(t => { uT.value = t; });
    const cols = [0xd8231f, 0xffffff, 0x1f9a4a, 0x2a62c9, 0xf5c518, 0x6a2cd8, 0xff7b1c];
    const inst = new THREE.InstancedMesh(geo, mat, points.length);
    const pole = new THREE.CylinderGeometry(0.06, 0.06, 4.5, 5);
    const wind = 0.6;
    points.forEach((p, k) => {
      inst.setMatrixAt(k, mat4(p.x, p.y + 3.6, p.z, wind));
      inst.setColorAt(k, new THREE.Color(cols[k % cols.length]));
      this.batch.add(pole, this.colored, mat4(p.x, p.y + 2.25, p.z), 0xcfd3da);
    });
    inst.castShadow = true;
    this.group.add(inst);
  }

  // box veri (uno per vettura, due per scuderia) con interni, piazzole, muretto, direzione gara e paddock
  pitBuilding() {
    buildPitComplex(this, this.track, { mergeFn: mergeGeometries, low: this.low });
  }

  // portale delle luci di partenza vero: traliccio d'alluminio sopra la griglia (due piloni e la trave),
  // due pannelli FIA da 5 colonne × 4 luci (le due file in basso si accendono rosse, una colonna alla volta)
  gantryModel() {
    const s = this.track.samples[0], g = new THREE.Group();
    const L = 2.5, H = 7.4, W = 0.58, span = s.wallL + s.wallR + 1.2, zc = (s.wallR - s.wallL) / 2;
    const M = [], m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
    // piloni: moduli in verticale
    for (const zp of [-s.wallL - 0.6, s.wallR + 0.6]) for (let y = 0; y < H; y += L) {
      q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2); v.set(W / 2, y + L / 2, zp);   // (il modulo è centrato: metà sotto, metà sopra)
      M.push(m4.clone().compose(v, q, one));
    }
    // trave: moduli lungo la pista di traverso (z), una fila
    const n = Math.ceil(span / L), k = span / (n * L);
    for (let i = 0; i < n; i++) {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2); v.set(0, H, -span / 2 + zc + (i + 0.5) * L * k);
      M.push(m4.clone().compose(v, q, new THREE.Vector3(k, 1, 1)));
    }
    g.add(propInstances('truss', M));
    // pannelli luci appesi sotto la trave, rivolti verso la griglia (-x)
    this.lights = [];
    const bx = propBox('startlights'), ph = bx.max.y - bx.min.y;
    for (const dz of [-1.15, 1.15]) {
      const p = propClone('startlights');
      p.rotation.y = -Math.PI / 2; p.position.set(-0.45, H - ph - 0.15, dz);   // sopra il centro della pista
      // vetri delle luci: si accendono a colonne (coordinate del pannello: x -0,97..0,97, file in basso y < 0,75)
      const u = { uOn: { value: 0 } };
      p.traverse(o => {
        if (!o.isMesh || !/glass/i.test(o.material.name)) return;
        const mt = o.material.clone();
        mt.onBeforeCompile = sh => {
          sh.uniforms.uOn = u.uOn;
          sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLP = position;');
          sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLP; uniform float uOn;')
            .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
              { float col = floor((vLP.x + 0.97) / 0.388);
                float on = step(col + 0.5, uOn) * step(vLP.y, 0.75);
                totalEmissiveRadiance += vec3(4.0, 0.08, 0.03) * on;
                diffuseColor.rgb = mix(diffuseColor.rgb * vec3(0.35, 0.05, 0.05), vec3(1.0, 0.1, 0.06), on); }`);
        };
        mt.customProgramCacheKey = () => 'startlights';
        o.material = mt;
      });
      g.add(p); this.lights.push(u);
    }
    // cartello dello sponsor sulla trave (due facce)
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.6), new THREE.MeshStandardMaterial({ map: this.gantryTex(), roughness: 0.5 }));
    sign.position.set(-0.32, H + W + 0.85, 0); sign.rotation.y = -Math.PI / 2; g.add(sign);
    const sign2 = sign.clone(); sign2.position.x = 0.32; sign2.rotation.y = Math.PI / 2; g.add(sign2);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.7, 9.1), new THREE.MeshStandardMaterial({ color: 0x2a2c31, roughness: 0.6, metalness: 0.4 }));
    back.position.set(0, H + W + 0.85, 0); g.add(back);
    g.position.set(s.x, s.y, s.z);
    g.rotation.y = -Math.atan2(s.tz, s.tx);
    this.group.add(g);
    this.lightsModel = true;
  }

  // cartellone del portale: il marchio della squadra/sponsor della pista; sulle piste vere quello del rettilineo
  gantryTex() {
    let key = this.brand?.gantryBrand;
    if (!key && TRACK.meta) key = sponsorAt(this.track.samples[0].s, 1) || sponsorAt(this.track.samples[0].s, -1) || 'aramco';
    if (key && tex.BRANDS[key]) return tex.brandBoard(tex.BRANDS[key]);
    return tex.sponsor(this.brand?.gantry || 'NOVA GP', '#ffffff', this.brand?.gantryBg || ['#4b2fd6', '#b43adf']);
  }

  gantry() {
    if (hasProp('startlights') && hasProp('truss')) { this.gantryModel(); return; }
    const s = this.track.samples[0];
    const g = new THREE.Group();
    const dark = new THREE.MeshStandardMaterial({ color: 0x1b1d22, roughness: 0.5, metalness: 0.5 });
    const span = s.wallL + s.wallR;
    for (const d of [s.wallL, -s.wallR]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.6, 8, 0.6), dark);
      p.position.set(0, 4, -d); p.castShadow = true; g.add(p);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.7, span), dark);
    beam.position.set(0, 7.7, (s.wallR - s.wallL) / 2); beam.castShadow = true; g.add(beam);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.6), new THREE.MeshStandardMaterial({ map: this.gantryTex(), roughness: 0.5 }));
    sign.position.set(-0.31, 8.4, 0); sign.rotation.y = -Math.PI / 2; g.add(sign);
    const sign2 = sign.clone(); sign2.position.x = 0.31; sign2.rotation.y = Math.PI / 2; g.add(sign2);
    // pannello luci
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.3, 4.6), dark);
    panel.position.set(-0.6, 6.4, 0); g.add(panel);
    this.lights = [];
    for (let k = 0; k < 5; k++) {
      const pair = [];
      for (const dy of [0.28, -0.28]) {
        const mat = new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff0000, emissiveIntensity: 0 });
        const l = new THREE.Mesh(new THREE.CircleGeometry(0.2, 16), mat);
        l.position.set(-0.86, 6.4 + dy, -1.8 + k * 0.9);
        l.rotation.y = -Math.PI / 2;
        g.add(l); pair.push(mat);
      }
      this.lights.push(pair);
    }
    g.position.set(s.x, s.y, s.z);
    g.rotation.y = -Math.atan2(s.tz, s.tx);
    this.group.add(g);
  }

  // pannelli luminosi dei commissari: 0 spenti, 1 gialli (safety car), 2 verdi
  setFlagPanels(st) { this.flagState = st; }

  setLights(nOn) {
    if (!this.lights) return;     // (autostrada: niente semafori di partenza)
    if (this.lightsModel) { for (const u of this.lights) u.uOn.value = nOn; return; }
    this.lights.forEach((pair, k) => pair.forEach(m => { m.emissiveIntensity = k < nOn ? 3 : 0; }));
  }

  billboards() {
    const names = [
      ['VELOCE', '#ffffff', ['#d6202a', '#ff5b3a']], ['APEX', '#111', ['#ffd21e', '#ffb300']],
      ['TURBOX', '#ffffff', ['#1a1a1a', '#3a3a3a']], ['NOVA', '#ffffff', ['#4b2fd6', '#b43adf']],
      ['PISTA+', '#ffffff', ['#0a7d3e', '#19b35a']], ['GOMMA', '#ffffff', ['#0c3c8c', '#2a6fe0']],
    ].map(([t, f, b]) => new THREE.MeshStandardMaterial({ map: tex.sponsor(t, f, b), roughness: 0.6 }));
    // circuito vero: il cartellone riprende il marchio del tratto di muro in cui si trova
    const realMat = {};
    const pickReal = (i, side) => {
      const key = sponsorAt(this.track.samples[i].s, side);
      if (!key) return null;
      return realMat[key] || (realMat[key] = new THREE.MeshStandardMaterial({ map: tex.brandBoard(tex.BRANDS[key]), roughness: 0.6 }));
    };
    const S = this.track.samples, n = this.track.count;
    const r = rand(9);
    const boardG = new THREE.BoxGeometry(12, 2.6, 0.2), postG = new THREE.CylinderGeometry(0.12, 0.12, 4);
    // cartelloni veri (modello 3D su palo, con passerella e luci): più radi e più indietro, lo sponsor sulla faccia
    const model = hasProp('billboard'), byMat = new Map();
    for (let i = 20; i < n; i += model ? 76 : 38) {
      if (Math.abs(S[i].curv) > 0.01 && r() < 0.5) continue;
      const side = r() < 0.5 ? 1 : -1;
      const f = this.frame(i, side, model ? 7 : 2.5);
      if (!this.free(f.x, f.z, model ? 7 : 4)) continue;
      if (model) {
        const rnd = names[Math.floor(r() * names.length)], m = this.brand?.real ? (pickReal(i, side) || rnd) : rnd;
        if (!byMat.has(m)) byMat.set(m, []);
        byMat.get(m).push(mat4(f.x, f.y - 0.1, f.z, f.ry - Math.PI / 2));     // (faccia del modello verso +x: si gira verso la pista)
        this.occupied.push([f.x, f.z, 9]);
        continue;
      }
      const base = f.y;
      const rnd = names[Math.floor(r() * names.length)];
      this.batch.add(boardG, this.brand?.real ? (pickReal(i, side) || rnd) : rnd, mat4(f.x, base + 4.6, f.z, f.ry));
      for (const dx of [-5, 5]) {
        const ox = Math.cos(f.ry) * dx, oz = -Math.sin(f.ry) * dx;
        this.batch.add(postG, this.colored, mat4(f.x + ox, base + 2, f.z + oz), 0x555a63);
      }
      this.occupied.push([f.x, f.z, 8]);
    }
    for (const [m, M] of byMat) this.group.add(this.propWithFace('billboard', M, 'Material.009', m));
  }

  // maxischermo sul rettilineo dei box
  bigScreen() {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 288;
    const x = c.getContext('2d');
    const grd = x.createLinearGradient(0, 0, 512, 288); grd.addColorStop(0, '#120a2e'); grd.addColorStop(1, '#3b1a7a');
    x.fillStyle = grd; x.fillRect(0, 0, 512, 288);
    for (let i = 0; i < 16; i++) for (let j = 0; j < 3; j++) { x.fillStyle = (i + j) % 2 ? '#fff' : '#111'; x.fillRect(i * 32, 236 + j * 17, 32, 17); }
    x.fillStyle = '#ffd21e'; x.font = 'italic 900 64px "Titillium Web", Arial'; x.textAlign = 'center'; x.fillText('NOVA GT', 256, 110);
    x.fillStyle = '#fff'; x.font = '700 34px "Titillium Web", Arial'; x.fillText('GRAND PRIX · LIVE', 256, 165);
    x.fillStyle = '#e8322b'; x.beginPath(); x.arc(84, 152, 9, 0, 7); x.fill();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const f = this.frame(Math.round(235 / this.track.step), 1, 8);
    // struttura vera (lo stesso modello dei cartelloni, più grande): sullo schermo la diretta
    if (hasProp('billboard')) {
      const sm = new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.65, roughness: 0.4 });
      this.group.add(this.propWithFace('billboard', [mat4(f.x, f.y - 0.1, f.z, f.ry - Math.PI / 2, 1.45, 1.45, 1.45)], 'Material.009', sm));
      this.occupied.push([f.x, f.z, 12]);
      return;
    }
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(16, 9), new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.65, roughness: 0.4 }));
    scr.position.set(f.x, f.y + 10.5, f.z); scr.rotation.y = f.ry;
    // la faccia della pianta guarda +Z: lo schermo guarda la pista
    this.group.add(scr);
    const back = new THREE.BoxGeometry(17, 10, 0.8);
    const ox = Math.sin(f.ry) * -0.45, oz = Math.cos(f.ry) * -0.45;
    this.batch.add(back, this.colored, mat4(f.x + ox, f.y + 10.5, f.z + oz, f.ry), 0x23252b);
    this.batch.add(new THREE.BoxGeometry(1.2, 6, 1.2), this.colored, mat4(f.x + ox * 3, f.y + 3, f.z + oz * 3, f.ry), 0x3a3d45);
    this.occupied.push([f.x, f.z, 12]);
  }

  // ponte pedonale sopra la pista, con striscione
  bridge() {
    const S = this.track.samples, n = this.track.count, L = this.track.length;
    let best = -1;
    for (let i = Math.round(1100 / this.track.step); i < n - 300 && best < 0; i += 3) {
      let ok = true;
      for (let k = -20; k <= 20 && ok; k++) { const s = S[(i + k) % n]; if (Math.abs(s.curv) > 0.006 || s.wallL > 26.5 || s.wallR > 26.5 || s.pitWall) ok = false; }
      if (ok) best = i;
    }
    if (best < 0) return;
    void L;
    const s = S[best];
    this.bridgeS = s.s;
    const span = s.wallL + s.wallR + 8, mid = (s.wallL - s.wallR) / 2;
    const cx = s.x + s.nx * mid, cz = s.z + s.nz * mid, ry = Math.atan2(-s.tz, s.tx) + Math.PI / 2;
    const deckY = s.y + 12;
    // struttura vera: travi e torri a traliccio d'alluminio (modello 3D), piano di calpestio tra le due travi
    if (hasProp('truss')) {
      const M = [], k = 1.7, L = 2.5 * k, nSeg = Math.ceil(span / L), sx = span / (nSeg * L);
      const ax = Math.cos(ry), az = -Math.sin(ry);         // direzione della campata (attraverso la pista)
      for (const side of [-1, 1]) for (let q = 0; q < nSeg; q++) {
        const u = -span / 2 + (q + 0.5) * span / nSeg;
        M.push(mat4(cx + ax * u + s.tx * 1.9 * side, deckY - 0.2, cz + az * u + s.tz * 1.9 * side, ry, sx * k, k, k));
      }
      for (const sd of [1, -1]) {
        const d = sd > 0 ? s.wallL + 3 : -(s.wallR + 3), tx = s.x + s.nx * d, tz = s.z + s.nz * d, gy = this.heightAt(tx, tz);
        for (const [ox, oz] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]]) for (let y = gy; y < deckY; y += L)
          M.push(mat4(tx + s.tx * ox + ax * oz + 0.5 * k * 0, y + L / 2, tz + s.tz * ox + az * oz, ry, k, k, k, 0, Math.PI / 2));
        this.occupied.push([tx, tz, 6]);
      }
      this.group.add(propInstances('truss', M));
      this.batch.add(new THREE.BoxGeometry(span, 0.25, 3.6), this.colored, mat4(cx, deckY + 0.05, cz, ry), 0x8d939c);
    } else {
    this.batch.add(new THREE.BoxGeometry(span, 1.3, 4), this.colored, mat4(cx, deckY, cz, ry), 0xeceff3);
    this.batch.add(new THREE.BoxGeometry(span, 1.2, 0.15), this.colored, mat4(cx + s.tx * 1.95, deckY + 1.25, cz + s.tz * 1.95, ry), 0x9aa3ae);
    this.batch.add(new THREE.BoxGeometry(span, 1.2, 0.15), this.colored, mat4(cx - s.tx * 1.95, deckY + 1.25, cz - s.tz * 1.95, ry), 0x9aa3ae);
    for (const sd of [1, -1]) {
      const d = sd > 0 ? s.wallL + 3 : -(s.wallR + 3);
      const tx = s.x + s.nx * d, tz = s.z + s.nz * d, gy = this.heightAt(tx, tz);
      const h = deckY - gy + 0.6;
      this.batch.add(new THREE.BoxGeometry(5, h, 5), this.colored, mat4(tx, gy + h / 2, tz, ry), 0xd9dde3);
      this.batch.add(new THREE.BoxGeometry(5.6, 0.6, 5.6), this.colored, mat4(tx, deckY + 0.9, tz, ry), 0xc0262c);
      this.occupied.push([tx, tz, 6]);
    }
    }
    // striscioni sui due lati
    const c = document.createElement('canvas'); c.width = 1024; c.height = 96;
    const x = c.getContext('2d'), grd = x.createLinearGradient(0, 0, 1024, 0);
    grd.addColorStop(0, '#c0262c'); grd.addColorStop(1, '#e8572a'); x.fillStyle = grd; x.fillRect(0, 0, 1024, 96);
    x.fillStyle = '#fff'; x.font = 'italic 900 64px "Titillium Web", Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('NOVA GT CHALLENGE', 512, 52);
    const bt = new THREE.CanvasTexture(c); bt.colorSpace = THREE.SRGBColorSpace; bt.anisotropy = this.aniso;
    const ban = new THREE.MeshStandardMaterial({ map: bt, roughness: 0.6 });
    for (const sd of [1, -1]) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(span - 10, 2.4), ban);
      p.position.set(cx + s.tx * 2.06 * sd, deckY - 0.3, cz + s.tz * 2.06 * sd);
      p.rotation.y = Math.atan2(s.tx * sd, s.tz * sd);
      this.group.add(p);
    }
  }

  // paddock dietro ai box: camion delle squadre, hospitality, parcheggio
  paddock() {
    const st = this.track.step, r = rand(17);
    const teams = [0xff8a1c, 0xd8231f, 0x2a62c9, 0x1f9a4a, 0xf5c518, 0x6a2cd8, 0x111111, 0xf2f2f2, 0x27c3ea, 0xe0457b];
    const trailer = new THREE.BoxGeometry(13, 3.8, 2.6), cab = new THREE.BoxGeometry(2.6, 3.2, 2.5);
    const tent = new THREE.ConeGeometry(5.5, 4, 4), tentBase = new THREE.BoxGeometry(7.6, 2.6, 7.6);
    const truckM = hasProp('tractor') && hasProp('trailer') && hasProp('hospitality') ? { tractor: [], trailer: [], hospitality: [] } : null;
    for (let k = 0; k < 14; k++) {
      const ss = -30 + k * 19;
      const f = this.frame(Math.round(ss / st), -1, 26);
      const team = teams[k % teams.length];
      const dx = Math.sin(f.ry), dz = Math.cos(f.ry);   // verso la pista
      // camion parallelo alla pista, rivolto verso il box
      const tx = Math.cos(f.ry), tz = -Math.sin(f.ry);
      const hx = f.x - dx * 14, hz = f.z - dz * 14;
      if (truckM) {
        // semirimorchio con la motrice davanti (modelli veri), colori della squadra; dietro la hospitality a vetri
        truckM.trailer.push([mat4(f.x, f.y, f.z, f.ry + Math.PI / 2), team]);
        truckM.tractor.push([mat4(f.x - tx * 7.6, f.y, f.z - tz * 7.6, f.ry - Math.PI / 2), team === 0xf2f2f2 ? 0x2b2d33 : team]);
        truckM.hospitality.push([mat4(hx, f.y - 0.05, hz, f.ry + Math.PI / 2, 0.69, 0.72, 0.72), team]);
        continue;
      }
      this.batch.add(trailer, this.colored, mat4(f.x, f.y + 2.2, f.z, f.ry), team);
      this.batch.add(cab, this.colored, mat4(f.x + tx * 7.8, f.y + 1.9, f.z + tz * 7.8, f.ry), team === 0xf2f2f2 ? 0x2b2d33 : 0xf2f2f2);
      this.batch.add(new THREE.BoxGeometry(12.8, 0.25, 2.2), this.colored, mat4(f.x + dx * 2.4, f.y + 3.3, f.z + dz * 2.4, f.ry), 0xf2f2f2);
      // tende hospitality dietro
      this.batch.add(tentBase, this.colored, mat4(hx, f.y + 1.3, hz, f.ry), 0xf4f4f2);
      this.batch.add(tent, this.colored, mat4(hx, f.y + 4.6, hz, f.ry + Math.PI / 4), k % 3 ? 0xf8f8f8 : team);
    }
    if (truckM) {
      this.group.add(propTinted('trailer', truckM.trailer, /^TRAILER/, { boost: 1.9 }));
      this.group.add(propTinted('tractor', truckM.tractor, /^Grey$/));
      this.group.add(propTinted('hospitality', truckM.hospitality, /^White$/));
    }
    // parcheggio del pubblico
    const nCars = this.low ? 120 : this.ultra ? 420 : 260;
    const body = new THREE.BoxGeometry(4.2, 1.0, 1.8), roof = new THREE.BoxGeometry(2.2, 0.7, 1.6);
    const carCols = [0xf2f2f2, 0x1d1f24, 0x8a8f99, 0xc0262c, 0x2a62c9, 0xd9dde3, 0x34495e, 0xe2b13c];
    let placed = 0;
    for (let row = 0; row < 8 && placed < nCars; row++) for (let k = 0; k < 40 && placed < nCars; k++) {
      if (r() < 0.25) continue;
      const ss = -300 + k * 7;
      const f = this.frame(Math.round(ss / st), -1, 84 + row * 9);
      const col = carCols[Math.floor(r() * carCols.length)];
      this.batch.add(body, this.colored, mat4(f.x, f.y + 0.75, f.z, f.ry), col);
      this.batch.add(roof, this.colored, mat4(f.x, f.y + 1.6, f.z, f.ry), col);
      placed++;
    }
    const a = this.frame(Math.round(95 / st), -1, 60);
    this.occupied.push([a.x, a.z, 175]);
    const b = this.frame(Math.round(-160 / st), -1, 115);
    this.occupied.push([b.x, b.z, 130]);
  }

  // postazioni dei commissari, torri TV e mucchi di gomme lungo la pista
  trackside() {
    const n = this.track.count, st = this.track.step, S = this.track.samples, r = rand(23);
    const hut = new THREE.BoxGeometry(2.4, 2.6, 2.2), hutRoof = new THREE.BoxGeometry(2.9, 0.25, 2.7);
    const huts = [], legs = [], towerCams = [], towers = [];
    let side = 1;
    for (let i = 0; i < n; i += Math.round(190 / st)) {
      side = -side;
      if (S[i].pitWall && side < 0) side = 1;
      const f = this.frame(i, side, 3.0);
      if (!this.free(f.x, f.z, 2)) continue;
      // cabina vera dei commissari (modello 3D), con la porta e la finestra verso la pista
      if (hasProp('cabin')) { huts.push(mat4(f.x, f.y - 0.05, f.z, f.ry)); this.occupied.push([f.x, f.z, 4]); continue; }
      this.batch.add(hut, this.colored, mat4(f.x, f.y + 1.3, f.z, f.ry), 0xff7b1c);
      this.batch.add(hutRoof, this.colored, mat4(f.x, f.y + 2.7, f.z, f.ry), 0xf2f2f2);
      this.batch.add(new THREE.BoxGeometry(0.9, 0.6, 0.05), this.colored, mat4(f.x + Math.sin(f.ry) * 1.12, f.y + 1.7, f.z + Math.cos(f.ry) * 1.12, f.ry), 0xf5c518);
      this.occupied.push([f.x, f.z, 4]);
    }
    // torri delle telecamere TV nelle curve lente
    const leg = new THREE.CylinderGeometry(0.1, 0.1, 9, 5), plat = new THREE.BoxGeometry(3, 0.3, 3), cam = new THREE.BoxGeometry(1.2, 0.8, 0.7);
    let last = -999;
    for (let i = 0; i < n; i += 4) {
      if (Math.abs(S[i].curv) < 0.02 || i - last < 120) continue;
      last = i;
      const sd = S[i].curv > 0 ? -1 : 1;   // all'interno della curva
      const f = this.frame(i, sd, 6);
      if (!this.free(f.x, f.z, 3)) continue;
      // torre ad impalcatura vera (modello 3D, due piani con la scala): la telecamera sul piano in alto
      if (hasProp('scaffold')) {
        towers.push(mat4(f.x, f.y, f.z, f.ry, 1.6, 1.6, 1.6));
        if (hasProp('tvcam')) towerCams.push(mat4(f.x, f.y + 4.5 * 1.6 + 0.1, f.z, f.ry + Math.PI));
        this.occupied.push([f.x, f.z, 4]);
        continue;
      }
      // gambe: tralicci d'alluminio veri (modello 3D), quattro moduli da 2,5 m l'uno sull'altro
      if (hasProp('truss')) for (const [ax, az] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) for (let y = 0; y < 9; y += 2.5) legs.push(mat4(f.x + ax * 1.2 + 0.29, f.y + y + 1.25, f.z + az * 1.2, 0, 1, 1, 1, 0, Math.PI / 2));
      else for (const [ax, az] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) this.batch.add(leg, this.colored, mat4(f.x + ax * 1.2, f.y + 4.5, f.z + az * 1.2), 0x9aa3ae);
      this.batch.add(plat, this.colored, mat4(f.x, f.y + 9, f.z, f.ry), 0x5d636d);
      if (hasProp('tvcam')) towerCams.push(mat4(f.x, f.y + 9.15, f.z, f.ry + Math.PI)); else this.batch.add(cam, this.colored, mat4(f.x, f.y + 9.6, f.z, f.ry), 0x1d1f24);
      this.batch.add(new THREE.ConeGeometry(1.6, 1, 4), this.colored, mat4(f.x, f.y + 11.2, f.z, f.ry + Math.PI / 4), 0xf2f2f2);
      this.batch.add(new THREE.CylinderGeometry(0.04, 0.04, 1.6, 4), this.colored, mat4(f.x, f.y + 10.2, f.z), 0x9aa3ae);
      this.occupied.push([f.x, f.z, 4]);
    }
    if (huts.length) this.group.add(propInstances('cabin', huts));
    if (legs.length) this.group.add(propInstances('truss', legs));
    if (towers.length) this.group.add(propInstances('scaffold', towers));
    if (towerCams.length) this.group.add(propInstances('tvcam', towerCams));
    void r;
  }

  // cartelli 150 / 100 / 50 m prima delle staccate principali
  brakeBoards() {
    const S = this.track.samples, n = this.track.count, st = this.track.step;
    const mats = [150, 100, 50].map(v => {
      const c = document.createElement('canvas'); c.width = 64; c.height = 96;
      const x = c.getContext('2d');
      x.fillStyle = '#f4f6f8'; x.fillRect(0, 0, 64, 96);
      x.fillStyle = '#1d4fb8'; x.fillRect(4, 4, 56, 88);
      x.fillStyle = '#fff'; x.font = '900 34px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(v), 32, 50);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      return new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 });
    });
    const board = new THREE.BoxGeometry(0.15, 1.8, 1.2), post = new THREE.CylinderGeometry(0.06, 0.06, 1.2, 5);
    // inizio delle curve vere: la curvatura sale oltre la soglia dopo un tratto quasi dritto
    let lastCorner = -999;
    // cartelli veri (modello 3D) se ci sono: in piedi accanto al muro, uno per distanza
    const model = hasProp('brake150') && hasProp('brake100') && hasProp('brake50'), MM = { 150: [], 100: [], 50: [] };
    for (let i = 0; i < n; i++) {
      const c = Math.abs(S[i].curv), cPrev = Math.abs(S[(i - 1 + n) % n].curv);
      if (!(c > 0.012 && cPrev <= 0.012) || i - lastCorner < 60) continue;
      let straight = 0;
      for (let k = 1; k < 120; k++) { if (Math.abs(S[(i - k + n) % n].curv) < 0.006) straight++; }
      if (straight < 70) continue;
      lastCorner = i;
      const side = S[i].curv > 0 ? 1 : -1;   // lato esterno della curva (dove si arriva in staccata)
      [150, 100, 50].forEach((dist, q) => {
        const j = (i - Math.round((dist + 20) / st) + n) % n, s = S[j];
        const d = (s.hw + 1.6 + 2.2) * side;
        const x = s.x + s.nx * d, z = s.z + s.nz * d, ry = Math.atan2(-s.tz, s.tx);
        if (!this.free(x, z, 0.5)) return;
        // (il cartello guarda chi arriva: la faccia del modello è verso +z)
        if (model) { MM[dist].push(new THREE.Matrix4().compose(new THREE.Vector3(x, s.y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(-s.tx, -s.tz)), new THREE.Vector3(1.3, 2.6, 1.5))); return; }
        this.batch.add(board, mats[q], mat4(x, s.y + 1.9, z, ry + Math.PI));
        this.batch.add(post, this.colored, mat4(x, s.y + 0.6, z), 0x9aa3ae);
      });
    }
    if (model) for (const d of [150, 100, 50]) this.group.add(propInstances('brake' + d, MM[d]));
  }

  // spettatori dietro le reti nelle curve lente (saltano ed esultano)
  spectators() {
    const S = this.track.samples, n = this.track.count, r = rand(29);
    // persone vere (1,6-1,85 m): maglietta e braccia nel colore della maglia, gambe, testa e capelli
    const clean = g => { const q = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal') q.deleteAttribute(k); return q; };
    const shirtG = mergeGeometries([
      new THREE.CylinderGeometry(0.17, 0.15, 0.58, 6).translate(0, 1.13, 0),
      new THREE.BoxGeometry(0.08, 0.5, 0.09).translate(-0.22, 1.1, 0).rotateZ(0.08),
      new THREE.BoxGeometry(0.08, 0.5, 0.09).translate(0.22, 1.1, 0).rotateZ(-0.08),
    ].map(clean));
    const colored = (g, c) => { g = clean(g); const col = new THREE.Color(c), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = col.r; a[i + 1] = col.g; a[i + 2] = col.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
    const restG = mergeGeometries([
      colored(new THREE.BoxGeometry(0.13, 0.84, 0.15).translate(-0.08, 0.42, 0), 0x2c3a55),
      colored(new THREE.BoxGeometry(0.13, 0.84, 0.15).translate(0.08, 0.42, 0), 0x2c3a55),
      colored(new THREE.BoxGeometry(0.14, 0.07, 0.24).translate(-0.08, 0.035, 0.04), 0x1c1c1c),
      colored(new THREE.BoxGeometry(0.14, 0.07, 0.24).translate(0.08, 0.035, 0.04), 0x1c1c1c),
      colored(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 6).translate(0, 1.46, 0), 0xc99a74),
      colored(new THREE.SphereGeometry(0.105, 10, 8).scale(1, 1.15, 1).translate(0, 1.58, 0), 0xc99a74),
      colored(new THREE.SphereGeometry(0.11, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.5).translate(0, 1.6, -0.01), 0x2a1d14),
      colored(new THREE.BoxGeometry(0.08, 0.1, 0.09).translate(-0.24, 0.8, 0), 0xc99a74),
      colored(new THREE.BoxGeometry(0.08, 0.1, 0.09).translate(0.24, 0.8, 0), 0xc99a74),
    ]);
    const pts = [];
    const target = this.low ? 1600 : this.ultra ? 5200 : 3200;
    let lastI = -999;
    for (let i = 0; i < n && pts.length < target; i += 3) {
      if (Math.abs(S[i].curv) < 0.01 || i - lastI < 35) continue;
      lastI = i;
      const side = S[i].curv > 0 ? 1 : -1;   // esterno curva
      const crowd = 70 + Math.floor(r() * 110);
      for (let k = 0; k < crowd; k++) {
        const f = this.frame(i + Math.round((r() - 0.5) * 36), side, 1.3 + Math.pow(r(), 1.5) * 5, (r() - 0.5) * 3);
        if (!this.free(f.x, f.z, 0.3)) continue;
        pts.push([f.x, f.y, f.z, r(), f.ry]);
      }
    }
    const uT = { value: 0 };
    const jump = m => {
      m.onBeforeCompile = sh => {
        sh.uniforms.uT = uT;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;')
          .replace('#include <begin_vertex>', `#include <begin_vertex>
            float ph = fract(sin(instanceMatrix[3][0] * 12.9 + instanceMatrix[3][2] * 78.2) * 43758.5);
            transformed.y += max(0.0, sin(uT * (5.0 + ph * 3.0) + ph * 40.0)) * 0.18 * step(0.6, ph);
            // braccia alzate per chi esulta
            if (abs(position.x) > 0.18 && position.y > 0.6 && ph > 0.8) transformed.y += (position.y - 0.85) * 0.9;`);
      };
      m.customProgramCacheKey = () => 'fans' + (m.vertexColors ? 'v' : '');
      return m;
    };
    this.animated.push(t => { uT.value = t; });
    const shirts = [0xe8463a, 0xf08a2a, 0xf6d24a, 0x2f6fd6, 0xffffff, 0x1f1f1f, 0xd94b8c, 0x3aa35a, 0xff7b1c, 0xc0262c, 0x6a2cd8, 0x0b3a7a, 0xe9e2d0, 0x6b6f75];
    // persone vere (modelli 3D di uomo e donna): magliette di tanti colori, a blocchi vicini (quelli fuori
    // dall'inquadratura non si disegnano), stessi salti ed esultanze
    if (this.peopleModels(pts, shirts, jump)) return;
    const top = new THREE.InstancedMesh(shirtG, jump(new THREE.MeshStandardMaterial({ roughness: 0.85 })), pts.length);
    const rest = new THREE.InstancedMesh(restG, jump(new THREE.MeshStandardMaterial({ roughness: 0.8, vertexColors: true })), pts.length);
    const tint = new THREE.Color();
    pts.forEach(([x, y, z, rr, ry], q) => {
      const sc = 0.94 + rr * 0.12;
      const m = mat4(x, y, z, ry + (rr - 0.5) * 1.2, sc, sc, sc);
      top.setMatrixAt(q, m); rest.setMatrixAt(q, m);
      top.setColorAt(q, new THREE.Color(shirts[Math.floor(rr * 997) % shirts.length]));
      // carnagioni e jeans un po' diversi da persona a persona
      const k = 0.7 + ((rr * 7.3) % 1) * 0.45; rest.setColorAt(q, tint.setRGB(k, k * 0.97, k * 0.94));
    });
    for (const im of [top, rest]) { im.receiveShadow = true; this.group.add(im); }
  }


  // persone vere (modelli 3D di uomo e donna): magliette di tanti colori, a blocchi vicini (quelli fuori
  // dall'inquadratura non si disegnano); pts: [x, y, z, caso 0..1, rotazione]; jump: materiale animato
  peopleModels(pts, shirts, jump, every = 3) {
    if (!(hasProp('man') && hasProp('woman')) || !pts.length) return false;
      const mats = new Map(), C = new THREE.Color(), tint = new THREE.Color();
      const jm = m => { if (!mats.has(m)) { const c = m.clone(); if (/blusa|pele/i.test(m.name)) c.color.set(/pele/i.test(m.name) ? 0xb07a56 : 0xffffff); mats.set(m, jump(c)); } return mats.get(m); };   // (maglietta bianca e pelle chiara: il colore lo dà ogni copia)
      ['man', 'woman'].forEach((kind, ki) => {
        const list = pts.filter((_, q) => q % every === ki), tpl = propClone(kind); tpl.updateMatrixWorld(true);   // (every 3: due su tre, le persone vere pesano di più)
        for (let c0 = 0; c0 < list.length; c0 += 160) {
          const part = list.slice(c0, c0 + 160);
          tpl.traverse(o => {
            if (!o.isMesh) return;
            const im = new THREE.InstancedMesh(o.geometry, jm(o.material), part.length), shirt = /blusa/i.test(o.material.name), skin = /pele/i.test(o.material.name);
            part.forEach(([x, y, z, rr, ry], q) => {
              const sc = 0.94 + rr * 0.12;
              im.setMatrixAt(q, mat4(x, y, z, ry + (rr - 0.5) * 1.2, sc, sc, sc).multiply(o.matrixWorld));
              if (shirt) im.setColorAt(q, C.set(shirts[Math.floor(rr * 997) % shirts.length]));
              else if (skin) { const k = 0.75 + ((rr * 7.3) % 1) * 0.6; im.setColorAt(q, tint.setRGB(k, k * 0.92, k * 0.85)); }
            });
            im.computeBoundingSphere(); im.receiveShadow = true;
            this.group.add(im);
          });
        }
      });
    return true;
  }

  // copie di un oggetto 3D con un materiale cambiato (faccia dei cartelloni): face = nome del materiale da sostituire
  propWithFace(name, matrices, face, faceMat) {
    const g = new THREE.Group(), tpl = propClone(name); g.name = 'props_' + name; if (!tpl || !matrices.length) return g;
    tpl.updateMatrixWorld(true);
    tpl.traverse(o => {
      if (!o.isMesh) return;
      const im = new THREE.InstancedMesh(o.geometry, o.material.name === face ? faceMat : o.material, matrices.length);
      matrices.forEach((M, k) => im.setMatrixAt(k, M.clone().multiply(o.matrixWorld)));
      im.computeBoundingSphere(); im.castShadow = o.material.name !== face; im.receiveShadow = true;
      g.add(im);
    });
    return g;
  }

  // campeggio dei tifosi nell'interno: tende, camper e falò
  campsite() {
    const r = rand(41), b = this.bounds;
    const inside = (x, z) => this.insideTrack(x, z);
    // zona più ampia lontana dal lago
    let best = null;
    for (let x = b.minX; x < b.maxX; x += 25) for (let z = b.minZ; z < b.maxZ; z += 25) {
      const d = this.clearance(x, z).d, dl = Math.hypot(x - this.lake.x, z - this.lake.z) - this.lake.R * 1.3;
      const sc = Math.min(d, dl);
      if (sc > 50 && (!best || sc > best.sc) && inside(x, z)) best = { x, z, sc };
    }
    if (!best) return;
    const tentG = new THREE.ConeGeometry(1.8, 1.9, 4), van = new THREE.BoxGeometry(5.5, 2.6, 2.2);
    const cols = [0xd8352a, 0x2a62c9, 0xf5c518, 0x1f9a4a, 0xff7b1c, 0x6a2cd8, 0xf2f2f2];
    const R = Math.min(70, best.sc - 15), count = this.low ? 60 : 110;
    const tents = [], vans = [];
    for (let k = 0; k < count; k++) {
      const a = r() * 6.28, d = Math.sqrt(r()) * R;
      const x = best.x + Math.cos(a) * d, z = best.z + Math.sin(a) * d, y = this.heightAt(x, z);
      // tende e camper veri (modelli 3D) se ci sono
      if (r() < 0.75) { if (hasProp('tent')) tents.push(mat4(x, y - 0.05, z, r() * 6.28, 1, 1, 1)); else this.batch.add(tentG, this.colored, mat4(x, y + 0.9, z, r() * 3, 1, 1, 1.3), cols[Math.floor(r() * cols.length)]); }
      else if (hasProp('camper')) vans.push(mat4(x, y, z, r() * 6.28)); else this.batch.add(van, this.colored, mat4(x, y + 1.4, z, r() * 3), r() < 0.5 ? 0xf2f2f2 : 0xe8e2d0);
    }
    if (tents.length) this.group.add(propInstances('tent', tents));
    if (vans.length) this.group.add(propInstances('camper', vans));
    this.occupied.push([best.x, best.z, R + 6]);
  }

  // paese sulla collina: case con tetti rossi e campanile
  village() {
    const r = rand(55), tb = this.terrainBox;
    // punto lontano dalla pista sul lato sud (fuori dall'interno)
    let best = null;
    for (let k = 0; k < 400; k++) {
      const x = tb.x0 + 350 + r() * (tb.x1 - tb.x0 - 700), z = tb.z0 + 300 + r() * (tb.z1 - tb.z0 - 600);
      const d = this.clearance(x, z).d;
      if (d < 330 || d > 520 || !this.free(x, z, 120)) continue;
      const sc = this.heightAt(x, z) - d * 0.02;
      if (!best || sc > best.sc) best = { x, z, sc };
    }
    if (!best) return;
    const walls = [0xf1e6d0, 0xe9d6b4, 0xf6f1e7, 0xe8c9a3, 0xd9c2a0];
    const roofs = [0xb2482c, 0xa33e26, 0xc25a35];
    const box = new THREE.BoxGeometry(1, 1, 1), roofG = new THREE.CylinderGeometry(0.71, 0.71, 1, 3).rotateZ(Math.PI / 2).rotateX(Math.PI / 6);
    const houses = this.low ? 40 : 70;
    const houseM = hasProp('house1') && hasProp('house2') && hasProp('house3') ? { house1: [], house2: [], house3: [] } : null;
    const pts = [];
    for (let k = 0; k < houses * 3 && pts.length < houses; k++) {
      const a = r() * 6.28, d = 12 + Math.sqrt(r()) * 120;
      const x = best.x + Math.cos(a) * d, z = best.z + Math.sin(a) * d;
      if (pts.some(p => Math.hypot(p[0] - x, p[1] - z) < 14)) continue;
      pts.push([x, z]);
      const y = this.heightAt(x, z), w = 7 + r() * 5, l = 9 + r() * 7, h = 5 + r() * 4, ry = Math.round(r() * 4) * Math.PI / 2 + (r() - 0.5) * 0.3;
      // case vere (modelli 3D, tre tipi), con il muro tinto come nei paesi veri
      if (houseM) { const kind = 'house' + (1 + Math.floor(r() * 3)); houseM[kind].push([mat4(x, y - 0.3, z, ry), walls[Math.floor(r() * walls.length)]]); continue; }
      this.batch.add(box, this.colored, mat4(x, y + h / 2 - 1, z, ry, l, h + 2, w), walls[Math.floor(r() * walls.length)]);
      this.batch.add(roofG, this.colored, mat4(x, y + h + 1, z, ry, l + 0.8, w * 0.42, w * 0.82), roofs[Math.floor(r() * roofs.length)]);
    }
    if (houseM) for (const [kind, list] of Object.entries(houseM)) {
      if (!list.length) continue;
      const tpl = propClone(kind); tpl.updateMatrixWorld(true);
      const C = new THREE.Color();
      tpl.traverse(o => {
        if (!o.isMesh) return;
        const roof = /roof|tile|dach|window|door/i.test(o.material.name);   // (finestre e porte restano del loro colore)
        const mat = o.material.clone(); if (!roof) mat.color.set(0xffffff);
        const im = new THREE.InstancedMesh(o.geometry, mat, list.length);
        list.forEach(([M, c], k) => { im.setMatrixAt(k, M.clone().multiply(o.matrixWorld)); im.setColorAt(k, roof ? C.set(0xffffff) : C.set(c)); });
        im.name = 'props_' + kind; im.computeBoundingSphere(); im.castShadow = true; im.receiveShadow = true; this.group.add(im);
      });
    }
    // chiesa con campanile
    const y = this.heightAt(best.x, best.z);
    if (hasProp('church')) {
      const ch = propClone('church'); ch.position.set(best.x, y - 0.5, best.z); ch.rotation.y = 0.3; ch.name = 'props_church'; this.group.add(ch);
      this.occupied.push([best.x, best.z, 140]);
      return;
    }
    this.batch.add(box, this.colored, mat4(best.x, y + 5, best.z, 0.3, 22, 12, 11), 0xf3ead8);
    this.batch.add(roofG, this.colored, mat4(best.x, y + 12.5, best.z, 0.3, 23, 4.6, 9.2), 0xa33e26);
    this.batch.add(box, this.colored, mat4(best.x + 12, y + 14, best.z - 4, 0.3, 5, 30, 5), 0xece0c8);
    this.batch.add(new THREE.ConeGeometry(3.8, 9, 4), this.colored, mat4(best.x + 12, y + 33.5, best.z - 4, 0.3 + Math.PI / 4), 0x7a3a26);
    this.occupied.push([best.x, best.z, 140]);
  }

  // pale eoliche sulle colline lontane (rotori animati)
  windFarm() {
    const tb = this.terrainBox, r = rand(61);
    const spots = [];
    for (let k = 0; k < 600 && spots.length < 9; k++) {
      const edge = r() < 0.5;
      const x = edge ? tb.x0 + 280 + r() * (tb.x1 - tb.x0 - 560) : (r() < 0.5 ? tb.x0 + 280 + r() * 200 : tb.x1 - 480 + r() * 200);
      const z = edge ? (r() < 0.6 ? tb.z0 + 280 + r() * 160 : tb.z1 - 440 + r() * 160) : tb.z0 + 300 + r() * (tb.z1 - tb.z0 - 600);
      if (this.clearance(x, z).d < 420 || !this.free(x, z, 60) || spots.some(s => Math.hypot(s.x - x, s.z - z) < 160)) continue;
      spots.push({ x, z, y: this.heightAt(x, z) });
    }
    // pale eoliche vere (modello 3D): torre ferma e rotore che gira attorno al mozzo
    if (hasProp('turbine')) {
      const face = Math.atan2(ENV.sunDir.x, ENV.sunDir.z), rots = [];
      for (const sp of spots) {
        const t = propClone('turbine');
        let rotor = null; t.traverse(o => { if (o.isMesh && o.geometry.boundingBox === null) o.geometry.computeBoundingBox(); if (o.isMesh && o.geometry.boundingBox.min.y > 20) rotor = o; });
        if (rotor) {
          const bb = rotor.geometry.boundingBox, hub = new THREE.Vector3((bb.min.x + bb.max.x) / 2, (bb.min.y + bb.max.y) / 2, (bb.min.z + bb.max.z) / 2);
          const piv = new THREE.Group(); piv.position.copy(hub); rotor.parent.add(piv); piv.add(rotor); rotor.position.sub(hub);
          rots.push([piv, r() * 6]);
        }
        t.position.set(sp.x, sp.y - 0.5, sp.z); t.rotation.y = face;
        this.group.add(t); this.occupied.push([sp.x, sp.z, 20]);
      }
      this.animated.push(t => { for (const [p, o] of rots) p.rotation.z = t * 1.1 + o; });
      return;
    }
    const tower = new THREE.CylinderGeometry(1.1, 2.2, 78, 10), nac = new THREE.BoxGeometry(7, 3, 3);
    const blade = new THREE.BoxGeometry(1.6, 34, 0.5).translate(0, 17, 0);
    const bladeSet = mergeGeometries([0, 1, 2].map(k => blade.clone().rotateZ(k * Math.PI * 2 / 3)));
    const rotors = new THREE.InstancedMesh(bladeSet, new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.5 }), spots.length);
    const face = Math.atan2(ENV.sunDir.x, ENV.sunDir.z);
    spots.forEach(s => {
      this.batch.add(tower, this.colored, mat4(s.x, s.y + 39, s.z), 0xf1f3f6);
      this.batch.add(nac, this.colored, mat4(s.x, s.y + 79, s.z, face), 0xe6e9ee);
      this.occupied.push([s.x, s.z, 20]);
    });
    this.group.add(rotors);
    const off = spots.map(() => r() * 6);
    this.animated.push(t => {
      spots.forEach((s, k) => {
        const hx = Math.sin(face) * 3.8, hz = Math.cos(face) * 3.8;
        rotors.setMatrixAt(k, mat4(s.x + hx, s.y + 79, s.z + hz, face, 1, 1, 1, 0, t * 1.1 + off[k]));
      });
      rotors.instanceMatrix.needsUpdate = true;
    });
  }

  // mongolfiere che si spostano lentamente
  balloons() {
    const r = rand(71);
    // mongolfiere vere (modello 3D)
    if (hasProp('balloon')) {
      this.balloonList = [];
      for (let k = 0; k < 3; k++) {
        const grp = propClone('balloon');
        const a = r() * 6.28, d = 500 + r() * 500;
        const b = { grp, x: this.center.x + Math.cos(a) * d, z: this.center.z + Math.sin(a) * d, y: 130 + r() * 120, vx: 1.5 + r() * 1.5, vz: 0.5 + r(), ph: r() * 6 };
        grp.position.set(b.x, b.y, b.z); grp.rotation.y = r() * 6.28;
        this.scene.add(grp); this.balloonList.push(b);
      }
      this.animated.push((t, dt) => {
        for (const b of this.balloonList) {
          b.x += b.vx * dt; b.z += b.vz * dt;
          const dx = b.x - this.center.x, dz = b.z - this.center.z;
          if (Math.hypot(dx, dz) > 1400) { b.x = this.center.x - dx * 0.7; b.z = this.center.z - dz * 0.7; }
          b.grp.position.set(b.x, b.y + Math.sin(t * 0.3 + b.ph) * 4, b.z);
        }
      });
      return;
    }
    const prof = [];
    for (let k = 0; k <= 12; k++) { const a = -Math.PI / 2 + k / 12 * Math.PI; prof.push(new THREE.Vector2(Math.max(0.6, Math.cos(a) * 9 * (a < 0 ? 0.75 + 0.25 * (1 + Math.sin(a)) : 1)), Math.sin(a) * 10 + 10)); }
    const env = new THREE.LatheGeometry(prof, 12);
    const cols = [[0xd8231f, 0xf5c518], [0x2a62c9, 0xf2f2f2], [0x1f9a4a, 0xff7b1c]];
    this.balloonList = [];
    for (let k = 0; k < 3; k++) {
      const g = env.clone().toNonIndexed();
      const pos = g.attributes.position, colArr = new Float32Array(pos.count * 3), c1 = new THREE.Color(cols[k][0]), c2 = new THREE.Color(cols[k][1]);
      for (let v = 0; v < pos.count; v++) {
        const a = Math.atan2(pos.getZ(v), pos.getX(v)), c = Math.floor((a + Math.PI) / (Math.PI * 2) * 12) % 2 ? c1 : c2;
        colArr.set([c.r, c.g, c.b], v * 3);
      }
      g.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
      g.computeVertexNormals();
      const grp = new THREE.Group();
      grp.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, flatShading: true })));
      const basket = new THREE.Mesh(new THREE.BoxGeometry(2, 1.5, 2), new THREE.MeshStandardMaterial({ color: 0x7a5a36 }));
      basket.position.y = -3.5; grp.add(basket);
      const a = r() * 6.28, d = 500 + r() * 500;
      const b = { grp, x: this.center.x + Math.cos(a) * d, z: this.center.z + Math.sin(a) * d, y: 140 + r() * 120, vx: 1.5 + r() * 1.5, vz: 0.5 + r(), ph: r() * 6 };
      grp.position.set(b.x, b.y, b.z);
      this.scene.add(grp);
      this.balloonList.push(b);
    }
    this.animated.push((t, dt) => {
      for (const b of this.balloonList) {
        b.x += b.vx * dt; b.z += b.vz * dt;
        const dx = b.x - this.center.x, dz = b.z - this.center.z;
        if (Math.hypot(dx, dz) > 1400) { b.x = this.center.x - dx * 0.7; b.z = this.center.z - dz * 0.7; }
        b.grp.position.set(b.x, b.y + Math.sin(t * 0.3 + b.ph) * 4, b.z);
      }
    });
  }

  // ------------------------------------------------------------------ vegetazione
  trees() {
    const total = this.low ? 1800 : this.ultra ? 7500 : 4200;
    const conG = mergeGeometries([
      new THREE.ConeGeometry(2.6, 5, 7).translate(0, 4.5, 0),
      new THREE.ConeGeometry(2.0, 4, 7).translate(0, 7.2, 0),
      new THREE.ConeGeometry(1.3, 3, 7).translate(0, 9.4, 0),
    ]);
    const leafG = mergeGeometries([
      new THREE.IcosahedronGeometry(3.0, 0).translate(0, 6.2, 0),
      new THREE.IcosahedronGeometry(2.3, 0).translate(1.6, 5.2, 0.6),
      new THREE.IcosahedronGeometry(2.2, 0).translate(-1.3, 5.6, -0.9),
      ...(this.low ? [] : [new THREE.IcosahedronGeometry(1.9, 0).translate(0.2, 8.2, 0.3)]),
    ]);
    const popG = new THREE.IcosahedronGeometry(1, 0).scale(1.7, 6.2, 1.7).translate(0, 8.5, 0);
    const trunkG = new THREE.CylinderGeometry(0.28, 0.4, 3.2, 5, 1, true).translate(0, 1.6, 0);
    const species = [conG, leafG, popG];
    const fMat = new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true });
    const tMat = new THREE.MeshStandardMaterial({ color: 0x5b3b22, roughness: 1 });
    // per specie: [vicini (con ombra), lontani]
    const lists = species.map(() => [[], []]), trunks = [[], []];
    const tb = this.terrainBox;
    const r = rand(42);
    const L = this.lake;
    const c = new THREE.Color();
    let k = 0, tries = 0;
    while (k < total && tries < total * 40) {
      tries++;
      const x = tb.x0 + 80 + r() * (tb.x1 - tb.x0 - 160);
      const z = tb.z0 + 80 + r() * (tb.z1 - tb.z0 - 160);
      const cl = this.clearance(x, z).d;
      if (cl < 14) continue;
      const rl = Math.hypot(x - L.x, z - L.z);
      if (rl < this.lakeR(Math.atan2(z - L.z, x - L.x)) + 14) continue;
      const f = this.field(x, z);
      const forestNoise = Math.sin(x * 0.013) * Math.cos(z * 0.017) * 0.5 + 0.5;
      let p, sp;
      if (cl < 110) { p = 0.18 + 0.55 * forestNoise; sp = r() < 0.55 ? 1 : 0; }
      else if (f.type === 2) { p = 0.95; sp = this.heightAt(x, z) > 25 || forestNoise > 0.6 ? 0 : (r() < 0.6 ? 1 : 0); }
      else if (f.edge < 5) { p = 0.6; sp = r() < 0.4 ? 2 : 1; }
      else continue;
      if (r() > p) continue;
      if (this.occupied.some(([ox, oz, rad]) => (ox - x) ** 2 + (oz - z) ** 2 < rad * rad)) continue;
      const y = this.heightAt(x, z);
      const s1 = 0.75 + r() * 0.85;
      const m = mat4(x, y - 0.2, z, r() * 6.28, s1, s1 * (0.85 + r() * 0.35), s1);
      if (sp === 0) c.setHSL(0.36 + r() * 0.05, 0.42 + r() * 0.15, 0.16 + r() * 0.08);
      else if (sp === 1) c.setHSL(0.24 + r() * 0.08, 0.5 + r() * 0.2, 0.26 + r() * 0.12);
      else c.setHSL(0.27 + r() * 0.04, 0.45 + r() * 0.1, 0.27 + r() * 0.06);
      const near = cl < 70 ? 0 : 1;
      lists[sp][near].push([m, c.clone()]);
      trunks[near].push(m);
      k++;
    }
    if (!this.low) {
      // alberi veri: abeti, latifoglie e pioppi (cipressi) con foglie fotografiche; ombre solo per i vicini
      const tint = (col, sp) => { const hsl = {}; col.getHSL(hsl); return new THREE.Color().setHSL(hsl.h, sp === 1 ? 0.3 : 0.24, sp === 1 ? 0.62 + (hsl.l - 0.26) * 1.2 : 0.55 + (hsl.l - 0.18) * 1.4); };
      const KIND = ['pine', 'broad', 'cypress'];
      for (const near of [0, 1]) {
        const L2 = { broad: [], pine: [], cypress: [] };
        lists.forEach((pair, sp) => pair[near].forEach(([m, col]) => L2[KIND[sp]].push([m, tint(col, sp)])));
        const T = buildTrees(this.group, L2, { shadows: near === 0 });
        if (near === 0) this.animated.push(t => T.update(t));
      }
      return;
    }
    lists.forEach((pair, sp) => pair.forEach((arr, near) => {
      if (!arr.length) return;
      const im = new THREE.InstancedMesh(species[sp], fMat, arr.length);
      arr.forEach(([m, col], q) => { im.setMatrixAt(q, m); im.setColorAt(q, col); });
      im.castShadow = near === 0; im.receiveShadow = true;
      this.group.add(im);
    }));
    trunks.forEach((arr, near) => {
      if (!arr.length) return;
      const im = new THREE.InstancedMesh(trunkG, tMat, arr.length);
      arr.forEach((m, q) => im.setMatrixAt(q, m));
      im.castShadow = near === 0;
      this.group.add(im);
    });
  }

  // cespugli lungo le recinzioni
  bushes() {
    const n = this.track.count, r = rand(13);
    const geo = new THREE.IcosahedronGeometry(1, 0);
    const mats = [];
    const count = this.low ? 500 : this.ultra ? 2000 : 1100;
    for (let k = 0; k < count * 3 && mats.length < count; k++) {
      const i = Math.floor(r() * n), side = r() < 0.5 ? 1 : -1;
      const f = this.frame(i, side, 2 + r() * 6, (r() - 0.5) * 4);
      if (!this.free(f.x, f.z, 1.5)) continue;
      const s = 0.9 + r() * 1.4;
      mats.push([mat4(f.x, f.y + s * 0.4, f.z, r() * 6, s * 1.3, s * 0.8, s), new THREE.Color().setHSL(0.25 + r() * 0.07, 0.45 + r() * 0.2, 0.22 + r() * 0.1)]);
    }
    if (!this.low) {
      // cespugli veri: piccole chiome di foglie fotografiche
      const list = mats.map(([m, c]) => {
        const p = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3(); m.decompose(p, q, sc);
        const k = sc.x * 0.26;
        const hsl = {}; c.getHSL(hsl);
        return [new THREE.Matrix4().compose(p.setY(p.y - k * 5.6), q, sc.set(k * 1.1, k * 0.85, k * 1.1)), new THREE.Color().setHSL(hsl.h, 0.3, 0.6 + (hsl.l - 0.27) * 1.2)];
      });
      buildTrees(this.group, { broad: list }, { shadows: false, noTrunk: true });
      return;
    }
    const im = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true }), mats.length);
    mats.forEach(([m, c], q) => { im.setMatrixAt(q, m); im.setColorAt(q, c); });
    im.receiveShadow = true;
    this.group.add(im);
  }

  update(dt) {
    this.time += dt;
    this.skyMesh.material.uniforms.time.value = this.time;
    for (const fn of this.animated) fn(this.time, dt);
  }
}
