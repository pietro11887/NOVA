// Mappa grande (dal disegno): dati generati da tools/gen_map.py in assets/map/
// Terreno a blocchi con livelli di dettaglio, texture miste (splat), acqua (mare, fiumi, lago), cielo.
import * as THREE from 'three';
import { clamp, fbm, fetchBin } from './util.js';

export let HALF = 1600;            // la mappa va da -HALF a +HALF
export const POIS = [];            // luoghi con nome, riempiti da loadMap
export const MAP = {};             // dati grezzi della mappa (fiumi, strade, ponti, ...)

const CHUNK = 32;                  // celle per blocco (128 m)
const V = '?v=3';

// ---------------------------------------------------------------- caricamento
export async function loadMap(onProgress) {
  const get = async (f, type) => {
    let out;
    if (type === 'json') { const r = await fetch('assets/map/' + f + V); if (!r.ok) throw new Error('mappa: ' + f); out = await r.json(); }
    else out = await fetchBin('assets/map/' + f, V);
    onProgress && onProgress(f);
    return out;
  };
  const img = f => new Promise((res, rej) => { const i = new Image(); i.onload = () => { onProgress && onProgress(f); res(i); }; i.onerror = rej; i.src = 'assets/map/' + f + V; });
  const [meta, hb, wb, sa, sb, zn, mini] = await Promise.all([
    get('map.json', 'json'), get('height.bin'), get('water.bin'), img('splat_a.png'), img('splat_b.png'), img('zones.png'), img('minimap.jpg')]);
  Object.assign(MAP, meta);
  HALF = meta.half;
  POIS.length = 0;
  for (const p of meta.pois) POIS.push(p);
  return { meta, height: new Uint16Array(hb), water: wb, splatA: sa, splatB: sb, zones: zn, minimap: mini };
}

function pixels(image) {
  const c = document.createElement('canvas'); c.width = image.width; c.height = image.height;
  const ctx = c.getContext('2d', { willReadFrequently: true }); ctx.drawImage(image, 0, 0);
  return ctx.getImageData(0, 0, c.width, c.height).data;
}

// ---------------------------------------------------------------- dati del terreno
export class Terrain {
  constructor(data) {
    const m = data.meta;
    this.data = data;
    this.n = m.grid; this.cs = 2 * m.half / m.grid; this.half = m.half;
    const W = this.n + 1, k = (m.hmax - m.hmin) / 65535;
    this.h = new Float32Array(W * W);
    for (let i = 0; i < W * W; i++) this.h[i] = m.hmin + data.height[i] * k;
    // acqua: livello (cm) e corrente (x, z) su griglia da 8 m
    this.wn = m.wgrid; const WW = this.wn + 1;
    this.wl = new Int16Array(data.water, 0, WW * WW);
    this.wf = new Int8Array(data.water, WW * WW * 2, WW * WW * 2);
    this.wcs = 2 * m.half / m.wgrid;
    // zone (bosco, erba alta) lette dal png
    this.zn = pixels(data.zones); this.zw = data.zones.width;
    this.sa = pixels(data.splatA); this.sb = pixels(data.splatB);
  }

  // tipo di suolo: {rock, sand, snow, dirt, road, field} (0..1)
  surface(x, z, out = {}) {
    const W = this.zw, i = clamp(Math.round((x + this.half) / (2 * this.half) * (W - 1)), 0, W - 1), j = clamp(Math.round((z + this.half) / (2 * this.half) * (W - 1)), 0, W - 1);
    const k = (j * W + i) * 4, a = this.sa, b = this.sb;
    out.rock = a[k] / 255; out.sand = a[k + 1] / 255; out.snow = a[k + 2] / 255;
    out.dirt = b[k] / 255; out.road = b[k + 1] / 255; out.field = b[k + 2] / 255;
    return out;
  }

  // Altezza esatta (stessi triangoli della mesh di massimo dettaglio)
  height(x, z) {
    const N = this.n, cs = this.cs;
    const fx = clamp((x + this.half) / cs, 0, N - 1e-4), fz = clamp((z + this.half) / cs, 0, N - 1e-4);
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

  // pendenza: vettore in discesa (per scivolare)
  gradient(x, z, out) {
    const e = 1.5;
    out.x = (this.height(x + e, z) - this.height(x - e, z)) / (2 * e);
    out.z = (this.height(x, z + e) - this.height(x, z - e)) / (2 * e);
    return out;
  }

  // Livello dell'acqua: mare (0) o fiume/lago; -Infinity non serve: il mare c'è ovunque sotto 0
  waterLevel(x, z) {
    const fx = clamp((x + this.half) / this.wcs, 0, this.wn - 1e-4), fz = clamp((z + this.half) / this.wcs, 0, this.wn - 1e-4);
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, W = this.wn + 1;
    let s = 0, ws = 0;
    const acc = (k, w) => { const l = this.wl[k]; if (l !== -32768 && w > 0) { s += l * w; ws += w; } };
    acc(j * W + i, (1 - u) * (1 - v)); acc(j * W + i + 1, u * (1 - v)); acc((j + 1) * W + i, (1 - u) * v); acc((j + 1) * W + i + 1, u * v);
    return ws > 0 ? Math.max(0, s / ws / 100) : 0;
  }

  // Corrente del fiume (m/s)
  flow(x, z, out) {
    const fx = clamp((x + this.half) / this.wcs, 0, this.wn), fz = clamp((z + this.half) / this.wcs, 0, this.wn);
    const k = (Math.round(fz) * (this.wn + 1) + Math.round(fx)) * 2;
    out.x = this.wf[k] / 30; out.z = this.wf[k + 1] / 30;
    return out;
  }

  zone(x, z, ch) {
    const W = this.zw, i = clamp(Math.round((x + this.half) / (2 * this.half) * (W - 1)), 0, W - 1), j = clamp(Math.round((z + this.half) / (2 * this.half) * (W - 1)), 0, W - 1);
    return this.zn[(j * W + i) * 4 + ch] / 255;
  }
  forest(x, z) { return this.zone(x, z, 0); }
  tallGrass(x, z) { return this.zone(x, z, 1); }
}

// ---------------------------------------------------------------- texture di dettaglio (array di strati)
// 0 erba, 1 erba scura (bosco), 2 roccia, 3 sabbia, 4 neve, 5 terra, 6 strada, 7 campi
function detailLayers() {
  const S = 128, L = 8, data = new Uint8Array(S * S * 4 * L);
  const r = (() => { let a = 12345; return () => (a = (a * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff; })();
  const pal = [
    [[78, 120, 46], [104, 146, 58], [62, 100, 38]],
    [[46, 72, 34], [64, 90, 40], [36, 56, 28]],
    [[118, 112, 104], [146, 140, 130], [88, 84, 80]],
    [[214, 196, 146], [232, 216, 170], [190, 170, 122]],
    [[236, 240, 246], [252, 252, 255], [206, 214, 228]],
    [[128, 102, 70], [150, 124, 88], [104, 82, 56]],
    [[92, 88, 84], [112, 108, 102], [74, 72, 70]],
    [[178, 156, 70], [204, 182, 92], [150, 128, 56]],
  ];
  for (let l = 0; l < L; l++) {
    const [base, hi, lo] = pal[l];
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      // rumore periodico (tileable) a due scale + grana
      const u = x / S * Math.PI * 2, v = y / S * Math.PI * 2;
      let n = 0.5 + 0.25 * Math.sin(u * 3 + Math.sin(v * 2) * 1.5) * Math.cos(v * 4 + Math.sin(u * 3)) + 0.15 * Math.sin(u * 9 + v * 7) * Math.cos(v * 11 - u * 5);
      let g = r();
      if (l === 2) n = 0.5 + 0.3 * Math.sin(v * 6 + Math.sin(u * 2) * 2) * 0.8 + 0.2 * Math.sin(u * 13 + v * 3);  // strati della roccia
      if (l === 7) n = 0.5 + 0.45 * Math.sin(u * 16);                                                             // filari
      if (l === 6) g = g * 0.6 + (r() < 0.04 ? 0.6 : 0);                                                          // ghiaia
      if (l === 0 || l === 1) n = n * 0.6 + (r() < 0.25 ? r() * 0.6 : 0.2);                                        // ciuffi
      const t = clamp(n * 0.75 + g * 0.35, 0, 1);
      const c = t < 0.5 ? lo.map((a, i) => a + (base[i] - a) * t * 2) : base.map((a, i) => a + (hi[i] - a) * (t - 0.5) * 2);
      const k = ((l * S + y) * S + x) * 4;
      data[k] = c[0]; data[k + 1] = c[1]; data[k + 2] = c[2]; data[k + 3] = 255;
    }
  }
  const tex = new THREE.DataArrayTexture(data, S, S, L);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true; tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function imgTex(image) {
  const t = new THREE.Texture(image);
  t.flipY = false; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.premultiplyAlpha = false;
  t.needsUpdate = true;
  return t;
}

// ---------------------------------------------------------------- materiale del terreno
function terrainMaterial(T) {
  const d = T.data;
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const U = {
    splatA: { value: imgTex(d.splatA) }, splatB: { value: imgTex(d.splatB) }, zones: { value: imgTex(d.zones) },
    layers: { value: detailLayers() }, mapHalf: { value: T.half },
  };
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vN;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvW = (modelMatrix * vec4(transformed,1.)).xyz; vN = normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        precision highp sampler2DArray;
        uniform sampler2D splatA; uniform sampler2D splatB; uniform sampler2D zones; uniform sampler2DArray layers; uniform float mapHalf;
        varying vec3 vW; varying vec3 vN;
        vec3 L(vec2 uv, float i){ return pow(texture(layers, vec3(uv, i)).rgb, vec3(2.2)); }
        float th(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
        float tn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
          return mix(mix(th(i), th(i+vec2(1,0)), f.x), mix(th(i+vec2(0,1)), th(i+vec2(1,1)), f.x), f.y); }`)
      .replace('#include <map_fragment>', `
        vec2 suv = (vW.xz + mapHalf) / (2. * mapHalf);
        vec3 sa = texture2D(splatA, suv).rgb, sb = texture2D(splatB, suv).rgb, zo = texture2D(zones, suv).rgb;
        vec2 t1 = vW.xz / 7.0, t2 = vW.xz / 31.0;
        // due scale per non vedere la ripetizione
        vec3 grass = mix(L(t1, 0.), L(t2, 0.), .45);
        grass = mix(grass, mix(L(t1, 1.), L(t2, 1.), .4), clamp(zo.r * 1.2, 0., 1.));
        grass *= mix(1., .82, zo.g);
        // variazione a grande scala: prati più secchi, più scuri, più verdi
        float m1 = tn(vW.xz / 90.) * .6 + tn(vW.xz / 23.) * .4, m2 = tn(vW.xz / 260. + 7.);
        grass *= mix(vec3(1.18, 1.08, .78), vec3(.78, .92, .82), m1);
        grass = mix(grass, grass * vec3(1.25, 1.05, .6), smoothstep(.55, .85, m2) * .6);
        grass = mix(vec3(dot(grass, vec3(.3,.59,.11))), grass, .82);
        vec3 n = normalize(vN);
        // roccia: proiezione sui tre assi per le pareti ripide
        vec3 bw = abs(n); bw = pow(bw, vec3(4.)); bw /= (bw.x + bw.y + bw.z);
        vec3 rock = L(vW.zy / 9., 2.) * bw.x + L(vW.xz / 9., 2.) * bw.y + L(vW.xy / 9., 2.) * bw.z;
        vec3 c = grass;
        c = mix(c, L(t1, 7.), sb.b);
        c = mix(c, L(t1, 5.), sb.r);
        c = mix(c, L(t1 * 1.6, 3.), sa.g);
        c = mix(c, L(t1 * 0.8, 6.), smoothstep(.25, .6, sb.g));
        c = mix(c, rock, sa.r);
        c = mix(c, L(t1, 4.), sa.b);
        // bagnato sotto il livello del mare
        c *= mix(1., .7, smoothstep(.5, -1.5, vW.y));
        diffuseColor.rgb *= c * 1.15;`);
  };
  mat.customProgramCacheKey = () => 'terrain-v3';
  return mat;
}

// ---------------------------------------------------------------- mesh a blocchi con livelli di dettaglio
export class TerrainView {
  constructor(T, scene, opts = {}) {
    this.T = T; this.scene = scene;
    this.nc = T.n / CHUNK;
    this.mat = terrainMaterial(T);
    this.lodDist = opts.lodDist || [170, 380, 760];   // oltre l'ultimo: blocchi grandi
    this.chunks = [];
    for (let cz = 0; cz < this.nc; cz++) for (let cx = 0; cx < this.nc; cx++) {
      const m = new THREE.Mesh(undefined, this.mat);
      m.receiveShadow = true; m.matrixAutoUpdate = false; m.visible = false;
      const c = { cx, cz, mesh: m, lod: -1, geos: [], x: -T.half + (cx + 0.5) * CHUNK * T.cs, z: -T.half + (cz + 0.5) * CHUNK * T.cs };
      let lo = Infinity, hi = -Infinity;
      for (let j = 0; j <= CHUNK; j++) for (let i = 0; i <= CHUNK; i++) { const h = T.h[(cz * CHUNK + j) * (T.n + 1) + cx * CHUNK + i]; if (h < lo) lo = h; if (h > hi) hi = h; }
      c.lo = lo; c.hi = hi; c.y = (lo + hi) / 2;
      // niente blocchi interamente in mare profondo
      c.deep = hi < -8;
      this.chunks.push(c);
      scene.add(m);
    }
    // blocchi grandi (4x4 blocchi, passo 32 m) per la distanza
    this.big = [];
    const B = 4;
    for (let bz = 0; bz < this.nc / B; bz++) for (let bx = 0; bx < Math.ceil(this.nc / B); bx++) {
      const geo = this.geometry(bx * B * CHUNK, bz * B * CHUNK, Math.min(B, this.nc - bx * B) * CHUNK, Math.min(B, this.nc - bz * B) * CHUNK, 8, 30);
      const m = new THREE.Mesh(geo, this.mat); m.matrixAutoUpdate = false; m.receiveShadow = false;
      const kids = this.chunks.filter(c => Math.floor(c.cx / B) === bx && Math.floor(c.cz / B) === bz);
      this.big.push({ mesh: m, kids });
      scene.add(m);
    }
  }

  // Griglia da (i0,j0) larga w x d celle con passo step, con "gonna" verticale sui bordi
  geometry(i0, j0, w, d, step, skirt) {
    const T = this.T, W = T.n + 1, cs = T.cs, nx = w / step + 1, nz = d / step + 1;
    const pos = [], nrm = [], idx = [];
    const vert = (i, j, drop) => {
      const gi = Math.min(i0 + i * step, T.n), gj = Math.min(j0 + j * step, T.n);
      const x = -T.half + gi * cs, z = -T.half + gj * cs, y = T.h[gj * W + gi];
      const l = Math.max(gi - 1, 0), r = Math.min(gi + 1, T.n), u = Math.max(gj - 1, 0), dd = Math.min(gj + 1, T.n);
      const dx = (T.h[gj * W + r] - T.h[gj * W + l]) / ((r - l) * cs), dz = (T.h[dd * W + gi] - T.h[u * W + gi]) / ((dd - u) * cs);
      const k = 1 / Math.hypot(dx, 1, dz);
      pos.push(x, y - drop, z); nrm.push(-dx * k, k, -dz * k);
      return pos.length / 3 - 1;
    };
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) vert(i, j, 0);
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i, b = a + nx, c = b + 1, e = a + 1;
      idx.push(a, b, e, b, c, e);
    }
    // gonne: copia del bordo abbassata
    const edge = (list) => {
      const low = list.map(k => { const p = k * 3; pos.push(pos[p], pos[p + 1] - skirt, pos[p + 2]); nrm.push(nrm[p], nrm[p + 1], nrm[p + 2]); return pos.length / 3 - 1; });
      for (let q = 0; q < list.length - 1; q++) { idx.push(list[q], low[q], list[q + 1], list[q + 1], low[q], low[q + 1]); idx.push(list[q], list[q + 1], low[q], list[q + 1], low[q + 1], low[q]); }
    };
    const top = [], bot = [], lef = [], rig = [];
    for (let i = 0; i < nx; i++) { top.push(i); bot.push((nz - 1) * nx + i); }
    for (let j = 0; j < nz; j++) { lef.push(j * nx); rig.push(j * nx + nx - 1); }
    edge(top); edge(bot); edge(lef); edge(rig);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    g.setIndex(idx);
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }

  update(cam) {
    const near = this.lodDist[2];
    for (const c of this.chunks) {
      const dx = cam.x - c.x, dz = cam.z - c.z;
      const dy = Math.max(0, Math.abs(cam.y - c.y) - (c.hi - c.lo) / 2);
      const d = Math.max(0, Math.hypot(dx, dz) - 90) + dy * 0.5;
      let lod = d < this.lodDist[0] ? 0 : d < this.lodDist[1] ? 1 : d < near ? 2 : -1;
      if (c.deep && lod > 0) lod = -1;
      c.want = lod;
      if (lod !== c.lod) {
        if (lod >= 0) {
          if (!c.geos[lod]) c.geos[lod] = this.geometry(c.cx * CHUNK, c.cz * CHUNK, CHUNK, CHUNK, 1 << lod, 4 + lod * 6);
          c.mesh.geometry = c.geos[lod];
          // libera i dettagli lontani
          if (lod >= 1 && c.geos[0]) { c.geos[0].dispose(); c.geos[0] = null; }
        }
        c.mesh.visible = lod >= 0; c.lod = lod;
      }
    }
    for (const b of this.big) b.mesh.visible = b.kids.every(k => k.want < 0 && !(k.deep && Math.hypot(cam.x - k.x, cam.z - k.z) < near * 0.5));
  }
}

// ---------------------------------------------------------------- acqua
// Profondità dal fondale: texture con le altezze del terreno (per colore, trasparenza e schiuma)
export function depthTexture(T) {
  const S = 512, data = new Uint8Array(S * S);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const x = -T.half + (i + 0.5) / S * 2 * T.half, z = -T.half + (j + 0.5) / S * 2 * T.half;
    data[j * S + i] = clamp(Math.round((T.height(x, z) + 40) / 300 * 255), 0, 255);
  }
  const t = new THREE.DataTexture(data, S, S, THREE.RedFormat, THREE.UnsignedByteType);
  t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

const WATER_VS = `
  attribute vec2 flowUv; attribute float level; attribute float steep;
  varying vec3 vW; varying vec2 vF; varying float vSteep;
  #include <fog_pars_vertex>
  void main(){
    vec4 wp = modelMatrix * vec4(position, 1.);
    vW = wp.xyz; vF = flowUv; vSteep = steep;
    vec4 mvPosition = viewMatrix * wp;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;
const WATER_FS = `
  uniform float time; uniform vec3 sunDir; uniform vec3 deep; uniform vec3 shallow; uniform sampler2D depthTex; uniform float mapHalf;
  uniform float isRiver; uniform vec3 skyCol;
  varying vec3 vW; varying vec2 vF; varying float vSteep;
  #include <common>
  #include <fog_pars_fragment>
  float hsh(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
    return mix(mix(hsh(i), hsh(i+vec2(1,0)), f.x), mix(hsh(i+vec2(0,1)), hsh(i+vec2(1,1)), f.x), f.y); }
  float waves(vec2 p){ return vn(p) * .5 + vn(p * 2.1 + 3.7) * .3 + vn(p * 4.3 - 1.3) * .2; }
  void main(){
    vec2 suv = (vW.xz + mapHalf) / (2. * mapHalf);
    float ground = texture2D(depthTex, suv).r * 300. - 40.;
    float depth = max(vW.y - ground, 0.);
    vec2 p; float e = .35;
    if (isRiver > .5) p = vec2(vF.x * 3., vF.y * .25 - time * (1.2 + vSteep * 6.));
    else p = vW.xz * .09 + vec2(time * .05, time * .03);
    float h0 = waves(p), hx = waves(p + vec2(e, 0.)), hz = waves(p + vec2(0., e));
    float h1 = waves(p * .37 + 11. - time * .02);
    float fade = .2 + .8 * exp(-length(cameraPosition - vW) / 260.);
    vec3 n = normalize(vec3(((h0 - hx) * 1.6 + (h1 - .5) * .2) * fade, 1., (h0 - hz) * 1.6 * fade));
    vec3 V = normalize(cameraPosition - vW);
    float fres = .04 + .96 * pow(1. - max(dot(n, V), 0.), 5.);
    vec3 col = mix(shallow, deep, smoothstep(0., isRiver > .5 ? 4. : 14., depth));
    col = mix(col, skyCol, fres * .65);
    vec3 H = normalize(sunDir + V);
    col += vec3(1., .95, .85) * pow(max(dot(n, H), 0.), 220.) * 1.6;
    // schiuma: a riva, sulla cascata e nelle rapide
    float foam = smoothstep(.9, 0., depth) * (.55 + .45 * sin(time * 1.6 + vW.x * .3 + vW.z * .2));
    foam = max(foam, vSteep * (.6 + .4 * waves(p * 3.)));
    if (isRiver > .5) foam = max(foam, smoothstep(.85, 1., abs(vF.x - .5) * 2.) * .5 * waves(p * 4.));
    col = mix(col, vec3(.95, .97, 1.), clamp(foam, 0., 1.) * .85);
    float a = mix(.55, 1., smoothstep(0., 6., depth));
    a = max(a, foam);
    gl_FragColor = vec4(col, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`;

export function waterMaterial(T, depthTex, river) {
  return new THREE.ShaderMaterial({
    vertexShader: WATER_VS, fragmentShader: WATER_FS,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      time: { value: 0 }, sunDir: { value: new THREE.Vector3(0.5, 0.75, 0.35).normalize() },
      deep: { value: new THREE.Color(river ? 0x1e5a5e : 0x0d4f73) }, shallow: { value: new THREE.Color(river ? 0x4f9a8c : 0x3fb5b8) },
      skyCol: { value: new THREE.Color(0xa9d0ee) }, depthTex: { value: depthTex }, mapHalf: { value: T.half }, isRiver: { value: river ? 1 : 0 },
    }]),
    transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide,
  });
}

export function makeSea(T, depthTex) {
  const g = new THREE.PlaneGeometry(9000, 9000, 1, 1); g.rotateX(-Math.PI / 2);
  const n = g.attributes.position.count;
  g.setAttribute('flowUv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
  g.setAttribute('steep', new THREE.Float32BufferAttribute(new Float32Array(n), 1));
  const sea = new THREE.Mesh(g, waterMaterial(T, depthTex, false));
  sea.renderOrder = 1;
  return sea;
}

// Fiumi: nastri lungo la linea centrale, con livello e corrente; cascata dove il livello scende
export function makeRivers(T, depthTex) {
  const pos = [], uv = [], st = [], idx = [];
  const ACROSS = 6;
  for (const r of MAP.rivers) {
    const P = r.pts, n = P.length;
    let along = 0;
    const base = pos.length / 3;
    for (let k = 0; k < n; k++) {
      const a = P[Math.max(0, k - 1)], b = P[Math.min(n - 1, k + 1)];
      let tx = b[0] - a[0], tz = b[1] - a[1]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
      if (k > 0) along += Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]);
      const half = r.w[k] / 2 + 3;
      const steep = clamp((r.level[Math.max(0, k - 1)] - r.level[Math.min(n - 1, k + 1)]) / 4, 0, 1);
      for (let q = 0; q <= ACROSS; q++) {
        const s = q / ACROSS * 2 - 1;
        pos.push(P[k][0] - tz * half * s, r.level[k] + 0.05, P[k][1] + tx * half * s);
        uv.push(q / ACROSS, along); st.push(steep);
      }
      if (k < n - 1) for (let q = 0; q < ACROSS; q++) {
        const i0 = base + k * (ACROSS + 1) + q, i1 = i0 + ACROSS + 1;
        idx.push(i0, i0 + 1, i1, i0 + 1, i1 + 1, i1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('flowUv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('steep', new THREE.Float32BufferAttribute(st, 1));
  g.setIndex(idx); g.computeBoundingSphere();
  const m = new THREE.Mesh(g, waterMaterial(T, depthTex, true));
  m.renderOrder = 2;
  // lago
  const shape = new THREE.Shape(MAP.lake.shape.map(([x, z]) => new THREE.Vector2(x, -z)));
  const lg = new THREE.ShapeGeometry(shape, 6); lg.rotateX(-Math.PI / 2);
  lg.translate(0, MAP.lake.level + 0.02, 0);
  const ln = lg.attributes.position.count;
  lg.setAttribute('flowUv', new THREE.Float32BufferAttribute(new Float32Array(ln * 2).fill(0.5), 2));
  lg.setAttribute('steep', new THREE.Float32BufferAttribute(new Float32Array(ln), 1));
  const lake = new THREE.Mesh(lg, waterMaterial(T, depthTex, false));
  lake.material.uniforms.deep.value.set(0x1b5566); lake.material.uniforms.shallow.value.set(0x4aa39a);
  lake.renderOrder = 2;
  return [m, lake];
}

// ---------------------------------------------------------------- cielo con sole e nuvole
export function makeSky() {
  const g = new THREE.SphereGeometry(4000, 32, 16);
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      top: { value: new THREE.Color(0x2f6fc4) }, mid: { value: new THREE.Color(0x9cc8ee) }, bot: { value: new THREE.Color(0xd6e6f2) },
      storm: { value: 0 }, time: { value: 0 }, sunDir: { value: new THREE.Vector3(0.5, 0.75, 0.35).normalize() }, clouds: { value: 1 },
    },
    vertexShader: 'varying vec3 vp; void main(){ vp = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); gl_Position.z = gl_Position.w; }',
    fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 bot; uniform float storm; uniform float time; uniform vec3 sunDir; uniform float clouds; varying vec3 vp;
      float hsh(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
        return mix(mix(hsh(i), hsh(i+vec2(1,0)), f.x), mix(hsh(i+vec2(0,1)), hsh(i+vec2(1,1)), f.x), f.y); }
      void main(){
        vec3 d = normalize(vp); float h = d.y;
        vec3 c = h > 0. ? mix(mid, top, pow(h, .55)) : bot;
        c = mix(c, bot, smoothstep(.12, 0., h) * .7);
        float s = max(dot(d, sunDir), 0.);
        c += vec3(1., .9, .7) * (pow(s, 900.) * 6. + pow(s, 12.) * .25);
        if (h > 0.01 && clouds > .5) {
          vec2 p = d.xz / (h + .12) * 1.6 + vec2(time * .006, time * .002);
          float n = vn(p) * .55 + vn(p * 2.3) * .3 + vn(p * 5.1) * .15;
          float cl = smoothstep(.52, .78, n) * smoothstep(0., .25, h);
          vec3 cc = mix(vec3(.78, .82, .88), vec3(1.), smoothstep(.55, .9, n)) + vec3(1., .9, .7) * pow(s, 6.) * .3;
          c = mix(c, cc, cl * .85);
        }
        c = mix(c, vec3(.42,.25,.62), storm * .55);
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(g, m); sky.renderOrder = -1; sky.frustumCulled = false;
  return sky;
}

// rumore usato altrove (riesportato per comodità)
export { fbm };
