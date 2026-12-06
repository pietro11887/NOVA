import * as THREE from 'three';
import type { Track } from '../game/Track';
import * as TX from './Textures';

/** Accumula strisce (ribbon) lungo la pista, divise in blocchi per il frustum culling. */
class StripBuilder {
  chunks = new Map<number, { pos: number[]; nor: number[]; uv: number[]; col: number[]; idx: number[] }>();
  constructor(private track: Track, private chunkSize = 120) {}

  private get(c: number) {
    let b = this.chunks.get(c);
    if (!b) this.chunks.set(c, (b = { pos: [], nor: [], uv: [], col: [], idx: [] }));
    return b;
  }

  /**
   * run: indici consecutivi dei campioni; per ogni campione la striscia va da dA a dB (laterale, + sinistra).
   * y(i, d): quota aggiuntiva; u(d): coordinata u; vScale: metri per ripetizione lungo la pista.
   */
  strip(run: number[], dA: (i: number) => number, dB: (i: number) => number, cols: number,
    opt: { y?: (i: number, d: number, c: number) => number; u?: (d: number, c: number) => number; vScale?: number; color?: (i: number, d: number) => number; vertical?: boolean } = {}) {
    const T = this.track;
    // dividi la corsa in blocchi
    for (let k0 = 0; k0 < run.length - 1; k0 += this.chunkSize) {
      const part = run.slice(k0, Math.min(run.length, k0 + this.chunkSize + 1));
      const b = this.get(Math.floor(run[k0] / this.chunkSize));
      const base = b.pos.length / 3;
      let vAcc = (k0 * T.step) / (opt.vScale ?? 10);
      part.forEach((i, k) => {
        const s = T.samples[i];
        if (k > 0) vAcc += T.step / (opt.vScale ?? 10);
        for (let c = 0; c <= cols; c++) {
          const t = c / cols;
          const d = dA(i) + (dB(i) - dA(i)) * t;
          const y = s.y + (opt.y ? opt.y(i, d, t) : 0);
          if (opt.vertical) {
            const dd = dA(i);
            b.pos.push(s.x + s.nx * dd, y, s.z + s.nz * dd);
            b.nor.push(-s.nx * Math.sign(dd || 1), 0, -s.nz * Math.sign(dd || 1));
          } else {
            b.pos.push(s.x + s.nx * d, y, s.z + s.nz * d);
            b.nor.push(0, 1, 0);
          }
          b.uv.push(opt.u ? opt.u(d, t) : t, vAcc);
          const g = opt.color ? opt.color(i, d) : 1;
          b.col.push(g, g, g);
        }
        if (k > 0) {
          const r0 = base + (k - 1) * (cols + 1), r1 = base + k * (cols + 1);
          for (let c = 0; c < cols; c++) {
            b.idx.push(r0 + c, r1 + c, r0 + c + 1, r0 + c + 1, r1 + c, r1 + c + 1);
          }
        }
      });
    }
  }

  build(material: THREE.Material, parent: THREE.Object3D, opts: { shadows?: boolean; normals?: boolean } = {}) {
    for (const b of this.chunks.values()) {
      if (!b.idx.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
      g.setIndex(b.idx);
      if (opts.normals) g.computeVertexNormals();
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, material);
      m.receiveShadow = opts.shadows ?? true;
      m.castShadow = false;
      m.matrixAutoUpdate = false;
      parent.add(m);
    }
  }
}

/** corse di campioni consecutivi in cui pred è vero (gestisce il giro chiuso) */
function runs(n: number, pred: (i: number) => boolean): number[][] {
  const out: number[][] = [];
  let start = -1;
  for (let i = 0; i < n; i++) if (!pred(i)) { start = i; break; }
  if (start < 0) { const all = [...Array(n).keys(), 0]; return [all]; }
  let cur: number[] = [];
  for (let k = 1; k <= n; k++) {
    const i = (start + k) % n;
    if (pred(i)) cur.push(i);
    else if (cur.length) { cur.push(i); out.push([(cur[0] - 1 + n) % n, ...cur]); cur = []; }
  }
  if (cur.length) out.push(cur);
  return out;
}

export interface TrackVisualOptions {
  rubber?: (i: number) => number;          // offset laterale della traiettoria ideale al campione i
  braking?: (i: number) => number;         // 0..1 intensità della frenata (gomma più scura)
}

export function buildTrackMesh(track: Track, opts: TrackVisualOptions = {}) {
  const root = new THREE.Group();
  root.name = 'track';
  const n = track.n, S = track.samples;
  const all = [...Array(n).keys(), 0];

  // --- asfalto con segni di gomma sulla traiettoria ideale ---
  const A = TX.asphalt();
  const asphaltMat = new THREE.MeshStandardMaterial({
    map: A.map, normalMap: A.normalMap, roughnessMap: A.roughnessMap, vertexColors: true,
    roughness: 1, metalness: 0, normalScale: new THREE.Vector2(0.6, 0.6),
  });
  asphaltMat.map!.repeat.set(1, 1);
  const asp = new StripBuilder(track);
  asp.strip(all, (i) => -S[i].hwR, (i) => S[i].hwL, 16, {
    u: (d) => d / 6, vScale: 6,
    color: (i, d) => {
      let g = 1;
      if (opts.rubber) {
        const off = opts.rubber(i);
        const br = opts.braking ? opts.braking(i) : 0;
        const w = 0.9 + br * 0.4;
        g -= Math.exp(-((d - off) ** 2) / (2 * w * w)) * (0.34 + br * 0.22);
      }
      // bordi più chiari (meno gomma, polvere)
      const edge = Math.min(S[i].hwL - d, d + S[i].hwR);
      if (edge < 1.2) g += (1.2 - edge) * 0.06;
      return g;
    },
  });
  asp.build(asphaltMat, root);

  // --- righe bianche ai bordi ---
  const lineMat = new THREE.MeshStandardMaterial({ color: 0xf4f4f4, roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const lines = new StripBuilder(track);
  lines.strip(all, (i) => S[i].hwL - 0.32, (i) => S[i].hwL - 0.08, 1, { y: () => 0.004 });
  lines.strip(all, (i) => -S[i].hwR + 0.08, (i) => -S[i].hwR + 0.32, 1, { y: () => 0.004 });
  lines.build(lineMat, root);

  // --- cordoli (leggermente rialzati verso l'esterno) ---
  const K = TX.kerb();
  const kerbMat = new THREE.MeshStandardMaterial({ map: K.map, normalMap: K.normalMap, roughness: 0.6 });
  const kb = new StripBuilder(track);
  for (const side of [1, -1]) {
    const has = (i: number) => (side > 0 ? S[i].kwL : S[i].kwR) > 0;
    for (const run of runs(n, has)) {
      const hw = (i: number) => (side > 0 ? S[i].hwL : S[i].hwR);
      const kw = (i: number) => Math.max(0.01, side > 0 ? S[i].kwL : S[i].kwR);
      kb.strip(run, (i) => side * hw(i), (i) => side * (hw(i) + kw(i)), 3, {
        y: (_i, _d, t) => 0.01 + Math.sin(t * Math.PI * 0.9) * 0.045, vScale: 3, u: (_d, t) => t,
      });
    }
  }
  kb.build(kerbMat, root, { normals: true });

  // --- vie di fuga: erba, ghiaia, asfalto ---
  const Gs = TX.grass(), Gv = TX.gravel(), C = TX.concrete();
  const grassMat = new THREE.MeshStandardMaterial({ map: Gs.map, normalMap: Gs.normalMap, roughness: 0.95 });
  const gravelMat = new THREE.MeshStandardMaterial({ map: Gv.map, normalMap: Gv.normalMap, roughness: 0.95 });
  const runoffMat = new THREE.MeshStandardMaterial({ map: A.map, normalMap: A.normalMap, color: 0x9a9fa6, roughness: 0.9 });
  const builders = { 0: new StripBuilder(track), 2: new StripBuilder(track), 3: new StripBuilder(track) } as Record<number, StripBuilder>;
  for (const side of [1, -1]) {
    for (const code of [0, 2, 3]) {
      const pred = (i: number) => ((side > 0 ? S[i].surfL : S[i].surfR) || 0) === code;
      for (const run of runs(n, pred)) {
        const inner = (i: number) => side * ((side > 0 ? S[i].hwL + S[i].kwL : S[i].hwR + S[i].kwR));
        const outer = (i: number) => side * ((side > 0 ? S[i].wallL : S[i].wallR) + 0.2);
        builders[code].strip(run, inner, outer, 4, {
          y: (_i, _d, t) => -0.015 - t * 0.08, u: (d) => d / (code === 3 ? 6 : 5), vScale: code === 3 ? 6 : 5,
        });
      }
    }
  }
  builders[0].build(grassMat, root);
  builders[2].build(gravelMat, root);
  builders[3].build(runoffMat, root);

  // --- barriere: muro in cemento basso + guard-rail ---
  const wallMat = new THREE.MeshStandardMaterial({ map: C.map, normalMap: C.normalMap, roughness: 0.85, color: 0xdedede, side: THREE.DoubleSide });
  const railMat = new THREE.MeshStandardMaterial({ color: 0xb8bec4, metalness: 0.85, roughness: 0.35, side: THREE.DoubleSide });
  const wb = new StripBuilder(track), rb = new StripBuilder(track);
  for (const side of [1, -1]) {
    const w = (i: number) => side * (side > 0 ? S[i].wallL : S[i].wallR);
    wb.strip(all, w, w, 1, { vertical: true, y: (_i, _d, t) => -0.4 + t * 1.25, vScale: 4, u: (_d, t) => t * 0.3 });
    const w2 = (i: number) => w(i) - side * 0.12;
    rb.strip(all, w2, w2, 1, { vertical: true, y: (_i, _d, t) => 0.45 + t * 0.32, vScale: 4 });
  }
  wb.build(wallMat, root);
  rb.build(railMat, root);

  return { root, materials: { asphaltMat, grassMat, gravelMat, runoffMat, kerbMat, wallMat } };
}

/** Quota del terreno visibile: quote reali raccordate alla pista vicino alle barriere. */
export function terrainY(track: Track, x: number, z: number, hint = { i: -1 }) {
  const pr = track.project(x, z, hint.i);
  hint.i = pr.i;
  const s = pr.sample;
  const wall = (pr.d > 0 ? s.wallL : s.wallR);
  const dist = Math.abs(pr.d) - wall;
  const th = track.terrainHeight(x, z) ?? pr.y;
  const near = pr.y - 0.25;
  const t = Math.max(0, Math.min(1, (dist - 4) / 70));
  const y = near + (th - 0.6 - near) * t * t * (3 - 2 * t);
  return Math.min(y, dist < 6 ? pr.y - 0.12 : y);
}

/** Terreno: griglia di quote reali, abbassata sotto la pista e le vie di fuga */
export function buildTerrain(track: Track, size = 4200, res = 200) {
  const b = track.bounds();
  const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
  const geo = new THREE.PlaneGeometry(size, size, res, res);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const hint = { i: -1 };
  for (let k = 0; k < pos.count; k++) {
    const x = pos.getX(k) + cx, z = pos.getZ(k) + cz;
    pos.setXYZ(k, x, terrainY(track, x, z, hint), z);
  }
  geo.computeVertexNormals();
  const G = TX.grass();
  const map = G.map.clone(); map.needsUpdate = true; map.repeat.set(size / 9, size / 9);
  const nmap = G.normalMap.clone(); nmap.needsUpdate = true; nmap.repeat.set(size / 9, size / 9);
  const mat = new THREE.MeshStandardMaterial({ map, normalMap: nmap, roughness: 0.97, color: 0xd8e0c8 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.name = 'terrain';
  return mesh;
}

/** Sostituisce le texture procedurali con quelle di Poly Haven (se scaricate). */
export async function applyPBRTextures(
  mats: Record<string, THREE.MeshStandardMaterial>,
  tex: Record<string, { map?: string; normal?: string; rough?: string }>,
  targets: { key: string; mat: THREE.MeshStandardMaterial; repeat: number; tint?: number; noMap?: boolean }[],
) {
  void mats;
  await Promise.all(targets.map(async (t) => {
    const set = tex[t.key];
    if (!set) return;
    const [map, nor, rough] = await Promise.all([
      set.map && !t.noMap ? TX.tryLoadTexture(set.map, true) : null,
      set.normal ? TX.tryLoadTexture(set.normal, false) : null,
      set.rough ? TX.tryLoadTexture(set.rough, false) : null,
    ]);
    for (const x of [map, nor, rough]) x?.repeat.set(t.repeat, t.repeat);
    if (map) { t.mat.map = map; if (t.tint !== undefined) t.mat.color.setHex(t.tint); }
    if (nor) { t.mat.normalMap = nor; t.mat.normalScale.set(1, 1); }
    if (rough) { t.mat.roughnessMap = rough; t.mat.roughness = 1; }
    t.mat.needsUpdate = true;
  }));
}

let macroTex: THREE.Texture | null = null;
function macroNoise() {
  if (macroTex) return macroTex;
  const S = 256, c = document.createElement('canvas');
  c.width = c.height = S;
  const x = c.getContext('2d')!;
  const img = x.createImageData(S, S);
  // rumore a valori morbido, periodico, due ottave diverse nei canali R e G
  const oct = (cells: number, seed: number) => {
    const g: number[] = [];
    let sd = seed;
    for (let i = 0; i < cells * cells; i++) { sd = (sd * 16807) % 2147483647; g.push(sd / 2147483647); }
    return (u: number, v: number) => {
      const X = u * cells, Y = v * cells, xi = Math.floor(X), yi = Math.floor(Y);
      let fx = X - xi, fy = Y - yi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
      const at = (a: number, b: number) => g[((b % cells) * cells) + (a % cells)];
      return (at(xi, yi) * (1 - fx) + at(xi + 1, yi) * fx) * (1 - fy) + (at(xi, yi + 1) * (1 - fx) + at(xi + 1, yi + 1) * fx) * fy;
    };
  };
  const a = oct(8, 11), a2 = oct(16, 5), b = oct(32, 7);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const u = i / S, v = j / S, k = (j * S + i) * 4;
    img.data[k] = (a(u, v) * 0.65 + a2(u, v) * 0.35) * 255;
    img.data[k + 1] = b(u, v) * 255;
    img.data[k + 2] = 0; img.data[k + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  macroTex = new THREE.CanvasTexture(c);
  macroTex.wrapS = macroTex.wrapT = THREE.RepeatWrapping;
  macroTex.colorSpace = THREE.NoColorSpace;
  return macroTex;
}

/** variazione di colore a grande scala (rompe la ripetizione della texture: erba più secca o più scura) */
export function addMacroVariation(mat: THREE.MeshStandardMaterial, dry = 0.5) {
  const tex = macroNoise();
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.macroNoise = { value: tex };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMacroPos;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvMacroPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vMacroPos;\nuniform sampler2D macroNoise;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        float mn1 = texture2D(macroNoise, vMacroPos.xz / 160.0).r;
        float mn2 = texture2D(macroNoise, vMacroPos.xz / 23.0).g;
        diffuseColor.rgb *= mix(0.78, 1.16, mn1) * mix(0.9, 1.08, mn2);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.18, 1.04, 0.62), smoothstep(0.55, 0.85, mn1) * ${dry.toFixed(2)});`);
  };
  mat.customProgramCacheKey = () => 'macro' + dry;
  mat.needsUpdate = true;
}
