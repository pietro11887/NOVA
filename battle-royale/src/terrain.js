// Isola: mappa delle altezze, mesh del terreno con colori, mare
import * as THREE from 'three';
import { fbm, smoothstep, lerp, clamp } from './util.js';

export const HALF = 520;          // la mappa va da -HALF a +HALF
export const ISLAND_R = 440;
const N = 260;                    // celle per lato (4 m)
const CS = (2 * HALF) / N;

// Luoghi con nome (posizione, raggio dell'area piana, tipo)
export const POIS = [
  { name: 'Villa Nova', x: -20, z: -10, r: 75, type: 'town' },
  { name: 'Borgo Ventoso', x: -215, z: -175, r: 60, type: 'town' },
  { name: 'Porto Ruggine', x: 255, z: 215, r: 62, type: 'port' },
  { name: 'Cava Grigia', x: 235, z: -195, r: 55, type: 'quarry' },
  { name: 'Pineta Alta', x: -255, z: 175, r: 50, type: 'cabins' },
  { name: 'Deposito 7', x: 35, z: 265, r: 60, type: 'industrial' },
  { name: 'Faro Sud', x: -30, z: -345, r: 40, type: 'lighthouse' },
  { name: 'Mulino Basso', x: -340, z: -10, r: 52, type: 'farm' },
  { name: 'Campo Base', x: 175, z: 20, r: 50, type: 'military' },
];

export class Terrain {
  constructor(seed = 7) {
    this.seed = seed;
    this.n = N;
    this.h = new Float32Array((N + 1) * (N + 1));
    for (const p of POIS) p.h = Math.max(3.2, this.raw(p.x, p.z) * 0.6 + 2);
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const x = -HALF + i * CS, z = -HALF + j * CS;
      this.h[j * (N + 1) + i] = this.shaped(x, z);
    }
  }

  raw(x, z) {
    const s = this.seed;
    const r = Math.hypot(x, z) / ISLAND_R + (fbm(x * 0.004 + 11, z * 0.004 + 3, 3, s + 5) - 0.5) * 0.5;
    const mask = smoothstep(1.02, 0.78, r);
    const hills = fbm(x * 0.006, z * 0.006, 5, s + 1);
    let land = 3 + Math.max(0, hills - 0.38) * 70 + fbm(x * 0.03, z * 0.03, 2, s + 9) * 1.5;
    // montagna e colline principali
    land += 46 * Math.exp(-((x - 110) ** 2 + (z - 120) ** 2) / (2 * 70 * 70));
    land += 22 * Math.exp(-((x + 120) ** 2 + (z - 60) ** 2) / (2 * 55 * 55));
    return lerp(-14, land, mask);
  }

  shaped(x, z) {
    let h = this.raw(x, z);
    for (const p of POIS) {
      const d = Math.hypot(x - p.x, z - p.z);
      const w = smoothstep(p.r + 30, p.r + 4, d);
      if (w > 0) h = lerp(h, p.h, w);
    }
    return h;
  }

  // Altezza esatta (stessi triangoli della mesh)
  height(x, z) {
    const fx = clamp((x + HALF) / CS, 0, N - 1e-4), fz = clamp((z + HALF) / CS, 0, N - 1e-4);
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    const W = N + 1, H = this.h;
    const ha = H[j * W + i], hd = H[j * W + i + 1], hb = H[(j + 1) * W + i], hc = H[(j + 1) * W + i + 1];
    if (u + v <= 1) return ha + (hd - ha) * u + (hb - ha) * v;
    return hc + (hb - hc) * (1 - u) + (hd - hc) * (1 - v);
  }

  normalY(x, z) {
    const e = 2;
    const dx = this.height(x + e, z) - this.height(x - e, z), dz = this.height(x, z + e) - this.height(x, z - e);
    return 2 * e / Math.hypot(dx, 2 * e, dz);
  }

  buildMesh() {
    const W = N + 1;
    const pos = new Float32Array(W * W * 3), col = new Float32Array(W * W * 3);
    const cSand = new THREE.Color(0xd9c58f), cWet = new THREE.Color(0x9c8a5e), cGrass = new THREE.Color(0x6a9a3c),
      cGrass2 = new THREE.Color(0x4e7f2e), cDry = new THREE.Color(0x9a9a4c), cRock = new THREE.Color(0x857d72), cDirt = new THREE.Color(0x8b7a5a);
    const c = new THREE.Color();
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
      const k = j * W + i, x = -HALF + i * CS, z = -HALF + j * CS, y = this.h[k];
      pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z;
      const ny = this.normalY(x, z);
      const n1 = fbm(x * 0.02, z * 0.02, 3, 77);
      c.copy(cGrass).lerp(cGrass2, smoothstep(0.35, 0.7, n1));
      c.lerp(cDry, smoothstep(0.55, 0.8, fbm(x * 0.008 + 5, z * 0.008, 2, 33)) * 0.6);
      if (y < 2.6) c.lerp(cSand, smoothstep(2.6, 1.6, y));
      if (y < 0.2) c.copy(cWet).lerp(cSand, 0.3);
      c.lerp(cRock, smoothstep(0.86, 0.7, ny));
      if (y > 38) c.lerp(cRock, smoothstep(38, 46, y) * 0.7);
      for (const p of POIS) {
        const d = Math.hypot(x - p.x, z - p.z);
        if (d < p.r + 6) c.lerp(p.type === 'quarry' ? cRock : cDirt, smoothstep(p.r + 6, p.r - 10, d) * (p.type === 'quarry' ? 0.8 : 0.45));
      }
      const v = 0.93 + fbm(x * 0.15, z * 0.15, 2, 3) * 0.14;
      col[k * 3] = c.r * v; col[k * 3 + 1] = c.g * v; col[k * 3 + 2] = c.b * v;
    }
    const idx = new Uint32Array(N * N * 6);
    let p = 0;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const a = j * W + i, d = a + 1, b = a + W, cc = b + 1;
      idx[p++] = a; idx[p++] = b; idx[p++] = d;
      idx[p++] = b; idx[p++] = cc; idx[p++] = d;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeVertexNormals();
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, map: noiseTexture() });
    const mesh = new THREE.Mesh(g, m);
    mesh.receiveShadow = true;
    // UV dal piano per la texture di dettaglio
    const uv = new Float32Array(W * W * 2);
    for (let k = 0; k < W * W; k++) { uv[k * 2] = pos[k * 3] / 6; uv[k * 2 + 1] = pos[k * 3 + 2] / 6; }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return mesh;
  }
}

function noiseTexture() {
  const S = 128, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const ctx = cv.getContext('2d'), img = ctx.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const n = fbm(x / 8, y / 8, 3, 1) * 0.5 + Math.random() * 0.5;
    const v = 200 + n * 55;
    const k = (y * S + x) * 4; img.data[k] = img.data[k + 1] = img.data[k + 2] = v; img.data[k + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function makeSea() {
  const g = new THREE.PlaneGeometry(6000, 6000, 1, 1); g.rotateX(-Math.PI / 2);
  const m = new THREE.MeshPhongMaterial({ color: 0x1d6f93, transparent: true, opacity: 0.86, shininess: 90, specular: 0x88bbcc });
  const sea = new THREE.Mesh(g, m); sea.position.y = 0; sea.receiveShadow = true;
  return sea;
}

export function makeSky() {
  const g = new THREE.SphereGeometry(2500, 24, 12);
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(0x3b7fd1) }, mid: { value: new THREE.Color(0x9cc8ee) }, bot: { value: new THREE.Color(0xcfe3f2) }, storm: { value: 0 } },
    vertexShader: 'varying vec3 vp; void main(){ vp = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 bot; uniform float storm; varying vec3 vp;
      void main(){ float h = normalize(vp).y; vec3 c = h > 0. ? mix(mid, top, pow(h, .6)) : bot;
      c = mix(c, vec3(.42,.25,.62), storm * .55); gl_FragColor = vec4(c, 1.); }`,
  });
  const sky = new THREE.Mesh(g, m); sky.renderOrder = -1;
  return sky;
}
