import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Track, Sample } from '../game/Track';
import type { RacingLine } from '../ai/RacingLine';
import { TEAMS, type Team } from '../data/teams';
import { tryGLB, type Manifest } from './Assets';
import { terrainY } from './TrackMesh';
import type { QualityPreset } from './Renderer';
import { labelTexture } from './Textures';

// Scenografia del circuito: edifici e tribune reali (OSM), pubblico, reti di protezione, corsia box con i
// garage delle squadre, portale di partenza con semaforo, cartelloni pubblicitari, TecPro e gomme, cartelli
// di distanza, safety car.

let seed = 9001;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}
function tex(c: HTMLCanvasElement, srgb = true, repeat = true) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
function loadImage(url: string) {
  return new Promise<HTMLImageElement | null>((res) => {
    const im = new Image();
    im.crossOrigin = 'anonymous';   // i file grandi arrivano da un altro dominio (es. raw.githack -> GitHub)
    im.onload = () => res(im);
    im.onerror = () => res(null);
    im.src = url;
  });
}

// ------------------------------------------------------------------ texture procedurali

function facadeTexture() {
  const c = canvas(256, 256), x = c.getContext('2d')!;
  x.fillStyle = '#e9e4da'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1400; i++) { x.fillStyle = `rgba(0,0,0,${Math.random() * 0.04})`; x.fillRect(Math.random() * 256, Math.random() * 256, 3, 3); }
  // una finestra per piastrella (4 m × 3.2 m)
  x.fillStyle = '#7a7368'; x.fillRect(66, 58, 124, 132);
  const g = x.createLinearGradient(0, 64, 0, 186);
  g.addColorStop(0, '#3d4a58'); g.addColorStop(1, '#1d242c');
  x.fillStyle = g; x.fillRect(72, 64, 112, 120);
  x.fillStyle = '#7a7368'; x.fillRect(126, 64, 4, 120);
  x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(60, 190, 136, 8);
  return tex(c);
}

function crowdTexture() {
  const W = 1024, H = 128, c = canvas(W, H), x = c.getContext('2d')!;
  seed = 31;
  const shirts = ['#d40000', '#e10600', '#c00000', '#ffdd00', '#ffffff', '#1a1a1a', '#2050c0', '#ff8000', '#00a19c', '#3671c6', '#e8e8e8', '#5a5a5a'];
  for (let px = 6; px < W - 30; px += 52 + rnd() * 18) {
    if (rnd() < 0.1) continue;
    const red = rnd() < 0.45;
    const col = red ? pick(shirts.slice(0, 3)) : pick(shirts);
    const stand = rnd() < 0.25 ? 16 : 0;
    const top = 58 - stand - rnd() * 6;
    x.fillStyle = col;
    x.beginPath(); x.roundRect(px, top, 40, H - top, 10); x.fill();
    x.fillStyle = pick(['#e0b896', '#c99a74', '#8d5a3b', '#f1cfb0']);
    x.beginPath(); x.arc(px + 20, top - 14, 13, 0, Math.PI * 2); x.fill();
    x.fillStyle = pick(['#2a1c12', '#5a3a20', '#111', '#c8a060', '#d40000', '#fff']);
    x.beginPath(); x.arc(px + 20, top - 18, 13, Math.PI, 0); x.fill();
    if (rnd() < 0.08) { // bandiera
      x.fillStyle = '#d40000'; x.fillRect(px + 30, top - 60, 44, 30);
      x.fillStyle = '#ffdd00'; x.fillRect(px + 44, top - 54, 14, 18);
      x.fillStyle = '#333'; x.fillRect(px + 28, top - 62, 3, 70);
    }
  }
  return tex(c);
}

function fenceTexture() {
  const S = 128, c = canvas(S, S), x = c.getContext('2d')!;
  x.strokeStyle = 'rgba(170,176,182,1)'; x.lineWidth = 2;
  for (let k = -S; k < S * 2; k += 16) {
    x.beginPath(); x.moveTo(k, 0); x.lineTo(k + S, S); x.stroke();
    x.beginPath(); x.moveTo(k, S); x.lineTo(k + S, 0); x.stroke();
  }
  x.fillStyle = 'rgba(150,156,162,1)'; x.fillRect(0, 0, S, 4); x.fillRect(0, S - 4, S, 4);
  return tex(c);
}

function shutterTexture() {
  const c = canvas(128, 128), x = c.getContext('2d')!;
  x.fillStyle = '#9ea4aa'; x.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 8) { x.fillStyle = '#7d838a'; x.fillRect(0, y, 128, 2); }
  return tex(c);
}

/** fondo del garage: pannelli nei colori della squadra, logo, rastrelliere di gomme, luci */
function garageTexture(team: Team, logo: HTMLImageElement | null) {
  const W = 1024, H = 288, c = canvas(W, H), x = c.getContext('2d')!;
  x.fillStyle = '#d8dadc'; x.fillRect(0, 0, W, H);
  x.fillStyle = team.colors.primary; x.fillRect(0, 0, W, H * 0.55);
  x.fillStyle = team.colors.secondary; x.fillRect(0, H * 0.55, W, 10);
  if (logo) drawContain(x, logo, W * 0.3, 18, W * 0.4, H * 0.42, '#ffffff00');
  else { x.fillStyle = '#fff'; x.font = '900 56px "Titillium Web", Arial'; x.textAlign = 'center'; x.fillText(team.name.toUpperCase(), W / 2, H * 0.32); }
  // rastrelliere con le gomme
  for (const bx of [40, W - 260]) {
    x.fillStyle = '#555'; x.fillRect(bx, H * 0.62, 220, 4);
    for (let r = 0; r < 2; r++) for (let k = 0; k < 4; k++) {
      const cx = bx + 30 + k * 54, cy = H * 0.72 + r * 52;
      x.fillStyle = '#141414'; x.beginPath(); x.arc(cx, cy, 24, 0, Math.PI * 2); x.fill();
      x.strokeStyle = ['#e10600', '#ffd400', '#f0f0f0'][(k + r) % 3]; x.lineWidth = 3;
      x.beginPath(); x.arc(cx, cy, 18, 0, Math.PI * 2); x.stroke();
    }
  }
  // schermi dei tecnici
  for (let k = 0; k < 3; k++) { x.fillStyle = '#111'; x.fillRect(W * 0.36 + k * 110, H * 0.66, 90, 56); x.fillStyle = '#1c3a5a'; x.fillRect(W * 0.36 + k * 110 + 4, H * 0.66 + 4, 82, 48); }
  return tex(c, true, false);
}

function drawContain(x: CanvasRenderingContext2D, im: HTMLImageElement, bx: number, by: number, bw: number, bh: number, _bg: string) {
  const s = Math.min(bw / im.width, bh / im.height);
  const w = im.width * s, h = im.height * s;
  x.drawImage(im, bx + (bw - w) / 2, by + (bh - h) / 2, w, h);
}

// sponsor dei cartelloni: colore di fondo + logo (o scritta se il logo non è stato scaricato)
const BOARD_SPONSORS: { id: string; text: string; bg: string; fg: string }[] = [
  { id: 'f1', text: 'FORMULA 1', bg: '#15151e', fg: '#ffffff' },
  { id: 'pirelli', text: 'PIRELLI', bg: '#fcd700', fg: '#111111' },
  { id: 'aramco', text: 'aramco', bg: '#ffffff', fg: '#00843d' },
  { id: 'dhl', text: 'DHL', bg: '#ffcc00', fg: '#d40511' },
  { id: 'heineken', text: 'Heineken', bg: '#ffffff', fg: '#205527' },
  { id: 'aws', text: 'aws', bg: '#ffffff', fg: '#232f3e' },
  { id: 'msc', text: 'MSC CRUISES', bg: '#ffffff', fg: '#0d2a52' },
  { id: 'qatarairways', text: 'QATAR AIRWAYS', bg: '#5c0632', fg: '#ffffff' },
  { id: 'lenovo', text: 'Lenovo', bg: '#ffffff', fg: '#e2231a' },
  { id: 'salesforce', text: 'salesforce', bg: '#ffffff', fg: '#00a1e0' },
  { id: 'tagheuer', text: 'TAG HEUER', bg: '#ffffff', fg: '#1a1a1a' },
];

async function boardTextures(man: Manifest, aspect: number) {
  const out: THREE.Texture[] = [];
  for (const sp of BOARD_SPONSORS) {
    const im = man.logos[sp.id] ? await loadImage(man.logos[sp.id]) : null;
    const W = 1024, H = Math.round(1024 / aspect), c = canvas(W, H), x = c.getContext('2d')!;
    x.fillStyle = im ? (sp.id === 'f1' ? '#ffffff' : sp.bg === '#5c0632' ? '#ffffff' : sp.bg) : sp.bg;
    x.fillRect(0, 0, W, H);
    const reps = aspect > 6 ? 2 : 1;
    for (let r = 0; r < reps; r++) {
      if (im) drawContain(x, im, (W / reps) * r + W / reps * 0.1, H * 0.12, (W / reps) * 0.8, H * 0.76, sp.bg);
      else {
        x.fillStyle = sp.fg; x.textAlign = 'center'; x.textBaseline = 'middle';
        let fs = H * 0.62; x.font = `italic 900 ${fs}px "Titillium Web", Arial`;
        while (x.measureText(sp.text).width > (W / reps) * 0.85) { fs -= 4; x.font = `italic 900 ${fs}px "Titillium Web", Arial`; }
        x.fillText(sp.text, (W / reps) * (r + 0.5), H / 2);
      }
    }
    out.push(tex(c, true, false));
  }
  return out;
}

// ------------------------------------------------------------------ geometrie di supporto

/** accumula quadrilateri con colore per vertice e li fonde in una geometria */
class QuadBuilder {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; col: number[] = []; idx: number[] = [];
  /** a,b,c,d in senso antiorario visti dal lato della normale */
  quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, uv: [number, number, number, number], color: THREE.Color, normal?: THREE.Vector3) {
    const n = normal ?? new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(d, a)).normalize();
    const base = this.pos.length / 3;
    const [u0, v0, u1, v1] = uv;
    for (const [p, u, v] of [[a, u0, v0], [b, u1, v0], [c, u1, v1], [d, u0, v1]] as const) {
      this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.uv.push(u, v); this.col.push(color.r, color.g, color.b);
    }
    this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  tri(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, color: THREE.Color) {
    const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).normalize();
    const base = this.pos.length / 3;
    for (const p of [a, b, c]) { this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.uv.push(p.x / 4, p.z / 4); this.col.push(color.r, color.g, color.b); }
    this.idx.push(base, base + 1, base + 2);
  }
  /** parallelepipedo allineato agli assi locali */
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: THREE.Color, m?: THREE.Matrix4, uvScale = 0.25) {
    const V = (x: number, y: number, z: number) => { const v = new THREE.Vector3(x, y, z); return m ? v.applyMatrix4(m) : v; };
    const f: [number, number, number][][] = [
      [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], // +z
      [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], // -z
      [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], // +x
      [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], // -x
      [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], // +y
      [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], // -y
    ];
    for (const q of f) {
      const [a, b, c, d] = q.map((p) => V(...p));
      const w = a.distanceTo(b) * uvScale, h = a.distanceTo(d) * uvScale;
      this.quad(a, b, c, d, [0, 0, w, h], color);
    }
  }
  get empty() { return this.idx.length === 0; }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

function mesh(g: THREE.BufferGeometry, m: THREE.Material, cast = false, receive = true) {
  const o = new THREE.Mesh(g, m);
  o.castShadow = cast; o.receiveShadow = receive;
  return o;
}

/** istanzia un GLB (tutte le sue mesh) con le matrici date */
function instanceGLB(scene: THREE.Object3D, mats: THREE.Matrix4[], cast = true) {
  const g = new THREE.Group();
  if (!mats.length) return g;
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const im = new THREE.InstancedMesh(m.geometry, m.material, mats.length);
    const tmp = new THREE.Matrix4();
    mats.forEach((M, k) => im.setMatrixAt(k, tmp.multiplyMatrices(M, m.matrixWorld)));
    im.computeBoundingSphere();
    im.castShadow = cast; im.receiveShadow = true;
    g.add(im);
  });
  return g;
}

/** rettangolo orientato di area minima (sugli spigoli del poligono) */
function minRect(p: [number, number][]) {
  let best = { area: Infinity, ux: 1, uz: 0, cx: 0, cz: 0, L: 0, D: 0 };
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length];
    let ux = b[0] - a[0], uz = b[1] - a[1];
    const l = Math.hypot(ux, uz); if (l < 0.5) continue;
    ux /= l; uz /= l;
    let mnU = Infinity, mxU = -Infinity, mnV = Infinity, mxV = -Infinity;
    for (const q of p) {
      const u = q[0] * ux + q[1] * uz, v = -q[0] * uz + q[1] * ux;
      mnU = Math.min(mnU, u); mxU = Math.max(mxU, u); mnV = Math.min(mnV, v); mxV = Math.max(mxV, v);
    }
    const area = (mxU - mnU) * (mxV - mnV);
    if (area < best.area) {
      const cu = (mnU + mxU) / 2, cv = (mnV + mxV) / 2;
      best = { area, ux, uz, cx: cu * ux - cv * uz, cz: cu * uz + cv * ux, L: mxU - mnU, D: mxV - mnV };
    }
  }
  if (best.D > best.L) { // asse lungo = u
    best = { ...best, ux: -best.uz, uz: best.ux, L: best.D, D: best.L };
  }
  return best;
}

// ------------------------------------------------------------------ semaforo di partenza

export class StartLights {
  group = new THREE.Group();
  private lamps: THREE.MeshStandardMaterial[] = [];
  constructor() {
    const housing = new THREE.MeshStandardMaterial({ color: 0x0c0c0e, roughness: 0.5, metalness: 0.3 });
    const off = new THREE.MeshStandardMaterial({ color: 0x1a0606, roughness: 0.3 });
    const lampGeo = new THREE.CircleGeometry(0.11, 16);
    for (let c = 0; c < 5; c++) {
      const x = (c - 2) * 0.62;
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.3, 0.3), housing);
      box.position.set(x, 0, 0);
      box.castShadow = true;
      this.group.add(box);
      const mat = new THREE.MeshStandardMaterial({ color: 0x220303, emissive: 0xff1208, emissiveIntensity: 0, roughness: 0.25 });
      this.lamps.push(mat);
      for (let r = 0; r < 4; r++) {
        const l = new THREE.Mesh(lampGeo, r < 2 ? mat : off);
        l.position.set(x, 0.45 - r * 0.29, -0.16);
        l.rotation.y = Math.PI;
        this.group.add(l);
      }
    }
  }
  /** n colonne accese (0..5) */
  set(n: number) { this.lamps.forEach((m, k) => { m.emissiveIntensity = k < n ? 9 : 0; }); }
}

// ------------------------------------------------------------------ costruzione

export interface SceneryContext {
  track: Track; line: RacingLine; manifest: Manifest; preset: QualityPreset;
}

export class Scenery {
  root = new THREE.Group();
  startLights = new StartLights();
  private beacon: THREE.MeshStandardMaterial | null = null;
  private time = 0;

  constructor(private ctx: SceneryContext) { this.root.name = 'scenery'; }

  async build() {
    const garage = this.garageFrame();
    this.buildings(garage);
    this.grandstands();
    this.fences();
    await this.startFinish();
    this.pitLane(garage);
    await this.garages(garage);
    await this.boards();
    await this.barriers();
    this.distanceBoards();
    this.roadsAndWater();
    await this.safetyCar();
    this.bake();
    this.root.traverse((o) => { if (o.matrixAutoUpdate) { o.updateMatrix(); o.matrixAutoUpdate = false; } });
  }

  /** fonde le mesh statiche con lo stesso materiale (meno draw call), raggruppate in blocchi da 600 m per il culling */
  private bake() {
    this.root.updateMatrixWorld(true);
    const groups = new Map<string, { mat: THREE.Material; geos: THREE.BufferGeometry[]; cast: boolean; receive: boolean; order: number }>();
    const remove: THREE.Mesh[] = [];
    const c = new THREE.Vector3();
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || (m as THREE.InstancedMesh).isInstancedMesh || Array.isArray(m.material)) return;
      const g = m.geometry.index ? m.geometry : null;
      if (!g) return;
      const attrs = Object.keys(g.attributes).sort().join(',');
      if (!g.boundingSphere) g.computeBoundingSphere();
      c.copy(g.boundingSphere!.center).applyMatrix4(m.matrixWorld);
      const key = `${m.material.uuid}|${attrs}|${Math.floor(c.x / 600)},${Math.floor(c.z / 600)}`;
      let e = groups.get(key);
      if (!e) groups.set(key, (e = { mat: m.material, geos: [], cast: false, receive: false, order: m.renderOrder }));
      const ng = g.clone();
      for (const k of Object.keys(ng.attributes)) if (ng.attributes[k] instanceof THREE.InterleavedBufferAttribute) ng.setAttribute(k, (ng.attributes[k] as unknown as THREE.InterleavedBufferAttribute).clone());
      ng.applyMatrix4(m.matrixWorld);
      e.geos.push(ng);
      e.cast ||= m.castShadow; e.receive ||= m.receiveShadow;
      remove.push(m);
    });
    for (const m of remove) m.removeFromParent();
    for (const e of groups.values()) {
      const merged = e.geos.length === 1 ? e.geos[0] : mergeGeometries(e.geos, false);
      if (!merged) continue;
      merged.computeBoundingSphere();
      const mm = new THREE.Mesh(merged, e.mat);
      mm.castShadow = e.cast; mm.receiveShadow = e.receive; mm.renderOrder = e.order;
      this.root.add(mm);
    }
    // gruppi rimasti vuoti
    const empty: THREE.Object3D[] = [];
    this.root.traverse((o) => { if (o !== this.root && !(o as THREE.Mesh).isMesh && o.children.length === 0) empty.push(o); });
    for (const o of empty) o.removeFromParent();
  }

  update(dt: number) {
    this.time += dt;
    if (this.beacon) this.beacon.emissiveIntensity = (Math.sin(this.time * 9) > 0 ? 6 : 0.3);
  }

  // ---------- riferimento della corsia box (tratto rettilineo dei garage)
  private garageFrame() {
    const P = this.ctx.track.pit;
    if (P.length < 20) return null;
    // tratto più lungo in cui la corsia è lontana dalla pista
    let a = -1, b = -1, ba = -1, bb = -1;
    for (let k = 0; k < P.length; k++) {
      const pr = this.ctx.track.project(P[k].x, P[k].z);
      if (Math.abs(pr.d) > 15) { if (a < 0) a = k; b = k; } else if (a >= 0) { if (b - a > bb - ba) { ba = a; bb = b; } a = -1; }
    }
    if (a >= 0 && b - a > bb - ba) { ba = a; bb = b; }
    if (ba < 0) return null;
    const A = P[ba], B = P[bb];
    const L = Math.hypot(B.x - A.x, B.z - A.z);
    const ux = (B.x - A.x) / L, uz = (B.z - A.z) / L;
    const pr = this.ctx.track.project(A.x, A.z);
    const side = Math.sign(pr.d) || -1;                       // lato della pista in cui si trova la corsia
    // asse locale x = sinistra della direzione di marcia; i garage sono dal lato opposto alla pista
    const out = side < 0 ? -1 : 1;
    const y = pr.y;
    const m = new THREE.Matrix4().compose(new THREE.Vector3(A.x, y, A.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(ux, uz)), new THREE.Vector3(1, 1, 1));
    return { A, ux, uz, L, out, m, y };
  }

  // ---------- edifici OSM
  private buildings(gar: ReturnType<Scenery['garageFrame']>) {
    const { track } = this.ctx;
    const tW = new QuadBuilder(), tR = new QuadBuilder();
    const wallCols = [0xf0e6d2, 0xe8d5b0, 0xd9c6a5, 0xf4f1ea, 0xcfd2d4, 0xe2b98f, 0xd7a77a].map((c) => new THREE.Color(c));
    const roofCols = { house: [0x9a4f35, 0x8a4630, 0x7d5a48], flat: [0x6d6e70, 0x7c7b78, 0x5a5c5e] };
    const hint = { i: -1 };
    seed = 2024;
    for (const b of track.geo.buildings ?? []) {
      if (b.k === 'grandstand' || b.k === 'stadium' || b.k === 'tower' || b.k === 'roof') continue;
      if (/Palazzina Box|Podio/.test(b.n ?? '')) continue;
      const p = b.p;
      if (p.length < 3) continue;
      const cx = p.reduce((s, q) => s + q[0], 0) / p.length, cz = p.reduce((s, q) => s + q[1], 0) / p.length;
      if (gar) {
        const rx = cx - gar.A.x, rz = cz - gar.A.z;
        const lz = rx * gar.ux + rz * gar.uz, lx = rx * gar.uz - rz * gar.ux; // lx: + sinistra
        const g = lx * gar.out;               // distanza verso i garage
        if (lz > -30 && lz < gar.L + 30 && g > -5 && g < 45) continue;
      }
      // niente edifici sopra la pista
      let clash = false;
      for (const q of p) {
        const pr = track.project(q[0], q[1]);
        if (Math.abs(pr.d) < (pr.d > 0 ? pr.sample.wallL : pr.sample.wallR) + 2) { clash = true; break; }
      }
      if (clash) continue;
      let y0 = Infinity;
      for (const q of p) y0 = Math.min(y0, terrainY(track, q[0], q[1], hint));
      y0 -= 0.6;
      const h = Math.max(3.5, b.h || 7) + 0.6;
      const wc = b.k === 'industrial' || b.k === 'garage' || b.k === 'garages' || b.k === 'service' ? new THREE.Color(0xc9cbcc) : pick(wallCols);
      wc.multiplyScalar(0.92 + rnd() * 0.1);
      let area = 0;
      for (let i = 0; i < p.length; i++) { const a = p[i], c = p[(i + 1) % p.length]; area += a[0] * c[1] - c[0] * a[1]; }
      const ccw = area > 0;
      let u = 0;
      for (let i = 0; i < p.length; i++) {
        const a = p[i], c = p[(i + 1) % p.length];
        const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
        const A0 = new THREE.Vector3(a[0], y0, a[1]), B0 = new THREE.Vector3(c[0], y0, c[1]);
        const A1 = new THREE.Vector3(a[0], y0 + h, a[1]), B1 = new THREE.Vector3(c[0], y0 + h, c[1]);
        const uv: [number, number, number, number] = [u / 4, 0, (u + len) / 4, h / 3.2];
        if (ccw) tW.quad(B0, A0, A1, B1, [uv[2], uv[1], uv[0], uv[3]], wc);
        else tW.quad(A0, B0, B1, A1, uv, wc);
        u += len;
      }
      // tetto
      const contour = p.map((q) => new THREE.Vector2(q[0], q[1]));
      const tris = THREE.ShapeUtils.triangulateShape(contour, []);
      const isHouse = b.k === 'house' || b.k === 'villa' || b.k === 'residential' || b.k === 'apartments';
      const rc = new THREE.Color(pick(isHouse ? roofCols.house : roofCols.flat));
      for (const [i0, i1, i2] of tris) {
        const P0 = new THREE.Vector3(p[i0][0], y0 + h, p[i0][1]), P1 = new THREE.Vector3(p[i1][0], y0 + h, p[i1][1]), P2 = new THREE.Vector3(p[i2][0], y0 + h, p[i2][1]);
        const ny = (P1.z - P0.z) * (P2.x - P0.x) - (P1.x - P0.x) * (P2.z - P0.z);
        if (ny >= 0) tR.tri(P0, P1, P2, rc); else tR.tri(P0, P2, P1, rc);
      }
    }
    const wallMat = new THREE.MeshStandardMaterial({ map: facadeTexture(), vertexColors: true, roughness: 0.85 });
    const roofMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
    if (!tW.empty) this.root.add(mesh(tW.geometry(), wallMat, true), mesh(tR.geometry(), roofMat, true));
  }

  // ---------- tribune (forma reale da OSM) con gradinate e pubblico
  private grandstands() {
    const { track, preset } = this.ctx;
    const st = new QuadBuilder(), crowd = new QuadBuilder(), seats = new QuadBuilder();
    const steel = new THREE.Color(0xb7bcc2), concrete = new THREE.Color(0xc8c6c0), white = new THREE.Color(1, 1, 1);
    const seatCols = [0x1f4fa8, 0xc8102e, 0x2a6e3f, 0xd8d8d8, 0x1f4fa8].map((c) => new THREE.Color(c));
    seed = 77;
    for (const b of track.geo.buildings ?? []) {
      if (b.k !== 'grandstand' && b.k !== 'stadium') continue;
      const r = minRect(b.p);
      if (r.L < 6 || r.D < 3) continue;
      // lato verso la pista
      const vx = -r.uz, vz = r.ux;
      const fA = track.project(r.cx + vx * r.D / 2, r.cz + vz * r.D / 2), fB = track.project(r.cx - vx * r.D / 2, r.cz - vz * r.D / 2);
      const dist = (pr: typeof fA) => Math.abs(pr.d) - (pr.d > 0 ? pr.sample.wallL : pr.sample.wallR);
      if (dist(fA) < 1 || dist(fB) < 1) continue;
      const toTrack = dist(fA) < dist(fB) ? 1 : -1;
      // sistema locale: x lungo la tribuna, z dal fronte (0) verso il retro (D), y in alto
      const fx = r.cx + vx * toTrack * r.D / 2, fz = r.cz + vz * toTrack * r.D / 2;
      const back = new THREE.Vector3(-vx * toTrack, 0, -vz * toTrack);
      const y0 = (track.terrainHeight(r.cx, r.cz) ?? fA.y) - 0.2;
      const yT = Math.min(fA.y, fB.y);
      const base = Math.min(y0, yT + 0.3);
      const xAxis = new THREE.Vector3(r.ux, 0, r.uz);
      // orientamento destrorso: x × y = z
      if (new THREE.Vector3().crossVectors(xAxis, new THREE.Vector3(0, 1, 0)).dot(back) < 0) xAxis.negate();
      const M = new THREE.Matrix4().makeBasis(xAxis, new THREE.Vector3(0, 1, 0), back).setPosition(fx, base, fz);
      const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyMatrix4(M);
      const L = r.L, D = r.D, H = Math.min(b.h || 12, 4 + D * 0.55);
      const rows = Math.max(3, Math.floor((D - 2) / 0.85));
      const rise = (H - 2.2) / rows, depth = (D - 1.5) / rows;
      const seatC = pick(seatCols);
      let prevY = 1.2;
      for (let k = 0; k < rows; k++) {
        const z0 = 1.2 + k * depth, z1 = z0 + depth, y = 1.4 + k * rise;
        // alzata e pedata
        st.quad(V(L / 2, prevY, z0), V(-L / 2, prevY, z0), V(-L / 2, y, z0), V(L / 2, y, z0), [0, 0, L / 4, 0.3], concrete);
        seats.quad(V(-L / 2, y, z1), V(L / 2, y, z1), V(L / 2, y, z0), V(-L / 2, y, z0), [0, 0, L / 4, 0.3], seatC.clone().multiplyScalar(0.85 + rnd() * 0.15));
        if (preset.crowd && rnd() > 0.08) {
          const off = rnd() * 4, zc = z0 + depth * 0.45;
          crowd.quad(V(L / 2, y, zc), V(-L / 2, y, zc), V(-L / 2, y + 1.12, zc), V(L / 2, y + 1.12, zc), [off, 0, off + L / 9, 1], white, new THREE.Vector3(0, 0, -1).transformDirection(M));
        }
        prevY = y;
      }
      // fronte, retro, fianchi
      const top = 1.4 + (rows - 1) * rise;
      st.quad(V(L / 2, -1, 0), V(-L / 2, -1, 0), V(-L / 2, 1.2, 0), V(L / 2, 1.2, 0), [0, 0, L / 4, 0.5], concrete);
      st.quad(V(-L / 2, 1.2, 1.2), V(L / 2, 1.2, 1.2), V(L / 2, 1.2, 0), V(-L / 2, 1.2, 0), [0, 0, L / 4, 0.3], concrete);
      st.quad(V(-L / 2, -1, D), V(L / 2, -1, D), V(L / 2, top + 1.2, D), V(-L / 2, top + 1.2, D), [0, 0, L / 4, 1], steel);
      for (const sx of [-1, 1]) {
        const x = sx * L / 2;
        const pts = [V(x, -1, 0), V(x, -1, D), V(x, top + 1.2, D), V(x, top + 1.2, D - depth), V(x, 1.2, 0)];
        const nrm = new THREE.Vector3(sx, 0, 0).transformDirection(M);
        for (let i = 1; i < pts.length - 1; i++) {
          const [a, bb, c] = [pts[0], pts[i], pts[i + 1]];
          const n = new THREE.Vector3().subVectors(bb, a).cross(new THREE.Vector3().subVectors(c, a));
          if (n.dot(nrm) >= 0) st.tri(a, bb, c, steel); else st.tri(a, c, bb, steel);
        }
      }
      // tettoia per le tribune profonde
      if (D > 9 && preset.crowd) {
        const yR = top + 4.2;
        st.box(-L / 2, L / 2, yR, yR + 0.35, -0.5, D, new THREE.Color(0x8d939b), M, 0.1);
        for (let x = -L / 2 + 1; x <= L / 2 - 1; x += Math.max(8, L / 8)) st.box(x - 0.15, x + 0.15, -1, yR, D - 0.4, D - 0.1, steel, M);
      }
    }
    const structMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.15 });
    const seatMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 });
    if (!st.empty) this.root.add(mesh(st.geometry(), structMat, true), mesh(seats.geometry(), seatMat));
    if (!crowd.empty) {
      const crowdMat = new THREE.MeshStandardMaterial({ map: crowdTexture(), alphaTest: 0.5, roughness: 0.9, side: THREE.DoubleSide });
      this.root.add(mesh(crowd.geometry(), crowdMat));
    }
  }

  // ---------- reti di protezione sopra le barriere
  private fences() {
    const { track } = this.ctx;
    const S = track.samples, n = track.n;
    const q = new QuadBuilder();
    const white = new THREE.Color(1, 1, 1);
    const posts: THREE.Matrix4[] = [];
    for (const side of [1, -1]) {
      const wall = (s: Sample) => (side > 0 ? s.wallL : s.wallR) - 0.15;
      let u = 0;
      for (let i = 0; i < n; i++) {
        const a = S[i], b = S[(i + 1) % n];
        const wa = wall(a), wb = wall(b);
        const ax = a.x + a.nx * side * wa, az = a.z + a.nz * side * wa, bx = b.x + b.nx * side * wb, bz = b.z + b.nz * side * wb;
        const len = Math.hypot(bx - ax, bz - az);
        if (len > 6) { u += len; continue; } // salto del muro (es. ingresso box)
        const y0a = a.y + 0.85, y0b = b.y + 0.85, h = 3.4;
        const A0 = new THREE.Vector3(ax, y0a, az), B0 = new THREE.Vector3(bx, y0b, bz), A1 = new THREE.Vector3(ax, y0a + h, az), B1 = new THREE.Vector3(bx, y0b + h, bz);
        const nrm = new THREE.Vector3(-a.nx * side, 0, -a.nz * side);
        q.quad(A0, B0, B1, A1, [u / 1.6, 0, (u + len) / 1.6, h / 1.6], white, nrm);
        if (i % 3 === 0) posts.push(new THREE.Matrix4().makeTranslation(ax, a.y + 0.85 + h / 2, az));
        u += len;
      }
    }
    const ft = fenceTexture();
    const fenceMat = new THREE.MeshStandardMaterial({ map: ft, alphaTest: 0.35, side: THREE.DoubleSide, metalness: 0.6, roughness: 0.45, color: 0xd0d4d8 });
    this.root.add(mesh(q.geometry(), fenceMat, false, false));
    const postGeo = new THREE.BoxGeometry(0.08, 3.4, 0.08);
    const pm = new THREE.InstancedMesh(postGeo, new THREE.MeshStandardMaterial({ color: 0x8c9196, metalness: 0.7, roughness: 0.4 }), posts.length);
    posts.forEach((m, k) => pm.setMatrixAt(k, m));
    pm.computeBoundingSphere();
    this.root.add(pm);
  }

  // ---------- linea del via, griglia, portale con semaforo
  private async startFinish() {
    const { track, manifest } = this.ctx;
    const f = track.frameAt(0);
    const paint = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    const q = new QuadBuilder();
    const white = new THREE.Color(1, 1, 1);
    const at = (s: number, d: number, dy = 0.012) => { const p = track.pointAt(s, d); return new THREE.Vector3(p.x, p.y + dy, p.z); };
    // rettangolo dipinto tra s0..s1 e d0..d1 (d1 > d0), rivolto verso l'alto
    const flat = (s0: number, s1: number, d0: number, d1: number) => q.quad(at(s0, d1), at(s0, d0), at(s1, d0), at(s1, d1), [0, 0, 1, 1], white, new THREE.Vector3(0, 1, 0));
    flat(-0.35, 0.35, -f.hwR, f.hwL);                 // linea del via
    for (let k = 0; k < 22; k++) {                    // caselle della griglia
      const g = track.gridSlot(k);
      const s0 = g.s + 2.2, d0 = g.d;
      flat(s0, s0 + 0.25, d0 - 1.3, d0 + 1.3);
      for (const e of [-1.3, 1.05]) flat(s0 - 1.2, s0, d0 + e, d0 + e + 0.25);
    }
    this.root.add(mesh(q.geometry(), paint));

    // portale
    const s0 = track.samples[0];
    const g = new THREE.Group();
    g.position.set(f.x, f.y, f.z);
    g.rotation.y = f.heading;
    const steel = new THREE.MeshStandardMaterial({ color: 0x2a2d33, metalness: 0.6, roughness: 0.4 });
    const wl = s0.wallL + 0.6, wr = s0.wallR + 0.6, span = wl + wr;
    for (const x of [wl, -wr]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.7, 8.2, 0.7), steel);
      p.position.set(x, 4.1, 0); p.castShadow = true; g.add(p);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(span + 0.7, 1.4, 1.0), steel);
    beam.position.set((wl - wr) / 2, 7.4, 0); beam.castShadow = true; g.add(beam);
    // striscione F1 sul portale (verso le vetture in arrivo)
    const logoUrl = manifest.logos.f1;
    const banner = (texture: THREE.Texture, w: number, x: number, z: number, ry: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 1.2), new THREE.MeshStandardMaterial({ map: texture, roughness: 0.6 }));
      m.position.set(x, 7.4, z); m.rotation.y = ry; g.add(m);
    };
    const mk = async () => {
      const im = logoUrl ? await loadImage(logoUrl) : null;
      const c = canvas(2048, 128), x = c.getContext('2d')!;
      x.fillStyle = '#15151e'; x.fillRect(0, 0, 2048, 128);
      x.fillStyle = '#e10600'; x.fillRect(0, 118, 2048, 10);
      for (let k = 0; k < 4; k++) {
        if (im) drawContain(x, im, k * 512 + 120, 14, 280, 100, '');
        else { x.fillStyle = '#fff'; x.font = 'italic 900 80px "Titillium Web", Arial'; x.textAlign = 'center'; x.fillText('F1', k * 512 + 256, 96); }
      }
      const t = tex(c, true, false);
      banner(t, span, (wl - wr) / 2, -0.51, Math.PI);
      banner(t, span, (wl - wr) / 2, 0.51, 0);
    };
    await mk();
    this.startLights.group.position.set((wl - wr) / 2 * 0 + 0, 5.9, -0.2);
    g.add(this.startLights.group);
    this.startLights.set(0);
    this.root.add(g);
  }

  // ---------- corsia box
  private pitLane(gar: ReturnType<Scenery['garageFrame']>) {
    const { track } = this.ctx;
    const P = track.pit;
    if (P.length < 4) return;
    const q = new QuadBuilder(), lines = new QuadBuilder();
    const white = new THREE.Color(1, 1, 1);
    let v = 0;
    const hint = { i: -1 };
    const pts = P.map((p) => { const pr = track.project(p.x, p.z, hint.i); hint.i = pr.i; return { ...p, y: pr.y - 0.03, d: pr.d, hw: (pr.d > 0 ? pr.sample.hwL : pr.sample.hwR) }; });
    const HW = 6.5;
    for (let k = 0; k < pts.length - 1; k++) {
      const a = pts[k], b = pts[k + 1];
      const tx = b.x - a.x, tz = b.z - a.z, l = Math.hypot(tx, tz) || 1;
      const lx = tz / l, lz = -tx / l;                    // sinistra
      // fuori dalla pista: larghezza ridotta vicino all'ingresso e all'uscita
      const wA = Math.max(0, Math.min(HW, Math.abs(a.d) - a.hw)), wB = Math.max(0, Math.min(HW, Math.abs(b.d) - b.hw));
      if (wA <= 0.3 && wB <= 0.3) { v += l; continue; }
      const sgn = gar ? gar.out : -1; // lato dei garage
      const P0 = (p: typeof a, w: number, off: number) => new THREE.Vector3(p.x + lx * off * w, p.y, p.z + lz * off * w);
      const A0 = new THREE.Vector3(a.x - lx * HW, a.y, a.z - lz * HW), A1 = new THREE.Vector3(a.x + lx * HW, a.y, a.z + lz * HW);
      const B0 = new THREE.Vector3(b.x - lx * HW, b.y, b.z - lz * HW), B1 = new THREE.Vector3(b.x + lx * HW, b.y, b.z + lz * HW);
      q.quad(A0, B0, B1, A1, [v / 6, -1, (v + l) / 6, 1], white, new THREE.Vector3(0, 1, 0));
      // righe bianche ai bordi e linea della corsia veloce
      for (const off of [-HW + 0.3, HW - 0.3, sgn * 1.2]) {
        const pa = P0(a, 1, off), pb = P0(b, 1, off);
        const w2 = 0.1;
        lines.quad(new THREE.Vector3(pa.x - lx * w2, pa.y + 0.01, pa.z - lz * w2), new THREE.Vector3(pb.x - lx * w2, pb.y + 0.01, pb.z - lz * w2),
          new THREE.Vector3(pb.x + lx * w2, pb.y + 0.01, pb.z + lz * w2), new THREE.Vector3(pa.x + lx * w2, pa.y + 0.01, pa.z + lz * w2), [0, 0, 1, 1], white, new THREE.Vector3(0, 1, 0));
      }
      v += l;
    }
    const pitMat = new THREE.MeshStandardMaterial({ color: 0x8a8e94, roughness: 0.8 });
    const m = this.ctx.manifest.textures.pitlane;
    if (m?.map) new THREE.TextureLoader().load(m.map, (t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; pitMat.map = t; pitMat.color.set(0xd8dade); pitMat.needsUpdate = true; });
    const pm = mesh(q.geometry(), pitMat);
    this.root.add(pm);
    this.root.add(mesh(lines.geometry(), new THREE.MeshStandardMaterial({ color: 0xf0f0f0, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })));
  }

  // ---------- edificio dei box con i garage delle squadre
  private async garages(gar: ReturnType<Scenery['garageFrame']>) {
    if (!gar) return;
    const { manifest } = this.ctx;
    const o = gar.out;                // x locale verso i garage
    const g = new THREE.Group();
    g.matrixAutoUpdate = false;
    g.matrix.copy(gar.m);
    const struct = new QuadBuilder();
    const grey = new THREE.Color(0xe4e6e8), dark = new THREE.Color(0x3a3d42);
    const F = 7.2, IN = 12.5, BK = 30, H1 = 4.6, H2 = 11;
    const X = (v: number) => o * v;
    const bx = (a: number, b: number, y0: number, y1: number, z0: number, z1: number, c: THREE.Color) => struct.box(Math.min(X(a), X(b)), Math.max(X(a), X(b)), y0, y1, z0, z1, c);
    const L = gar.L;
    bx(F, BK, H1, H2, 0, L, grey);                   // piano superiore
    bx(IN, BK, -0.5, H1, 0, L, grey);                // retro dei garage
    bx(F - 0.1, F + 0.6, H2, H2 + 0.6, 0, L, dark);  // cornicione
    // garage delle squadre al centro, serrande chiuse ai lati
    const BAY = 16;
    const n = TEAMS.length;
    const z0 = Math.max(0, (L - n * BAY) / 2);
    const shut = new QuadBuilder();
    const floor = new QuadBuilder();
    const lights = new QuadBuilder();
    const white = new THREE.Color(1, 1, 1);
    for (let z = 0; z < L - 0.1; z += BAY / 2) {
      bx(F, IN, -0.5, H1, z, z + 0.6, grey); // pilastri
      const inTeams = z >= z0 - 0.01 && z < z0 + n * BAY - 0.01;
      if (!inTeams) {
        const za = z + 0.6, zb = Math.min(L, z + BAY / 2);
        shut.quad(new THREE.Vector3(X(F + 0.2), 0, o > 0 ? zb : za), new THREE.Vector3(X(F + 0.2), 0, o > 0 ? za : zb), new THREE.Vector3(X(F + 0.2), H1, o > 0 ? za : zb), new THREE.Vector3(X(F + 0.2), H1, o > 0 ? zb : za), [0, 0, 2, 1.2], white);
      }
    }
    // finestre del piano superiore (vetro scuro riflettente)
    const glass = new QuadBuilder();
    glass.quad(new THREE.Vector3(X(F - 0.02), H1 + 2.6, o > 0 ? L : 0), new THREE.Vector3(X(F - 0.02), H1 + 2.6, o > 0 ? 0 : L), new THREE.Vector3(X(F - 0.02), H2 - 0.6, o > 0 ? 0 : L), new THREE.Vector3(X(F - 0.02), H2 - 0.6, o > 0 ? L : 0), [0, 0, 1, 1], white);
    const teamMats: THREE.Mesh[] = [];
    for (let k = 0; k < n; k++) {
      const t = TEAMS[k], za = z0 + k * BAY;
      const logo = manifest.logos[t.logo] ? await loadImage(manifest.logos[t.logo]) : null;
      const back = garageTexture(t, logo);
      const bm = new THREE.MeshStandardMaterial({ map: back, emissiveMap: back, emissive: 0xffffff, emissiveIntensity: 0.55, roughness: 0.7 });
      const bp = new THREE.Mesh(new THREE.PlaneGeometry(BAY - 0.6, H1), bm);
      bp.position.set(X(IN - 0.01), H1 / 2, za + 0.3 + (BAY - 0.6) / 2);
      bp.rotation.y = -o * Math.PI / 2;
      teamMats.push(bp);
      // pannello con il nome della squadra sopra il garage
      const c = canvas(1024, 160), x = c.getContext('2d')!;
      x.fillStyle = t.colors.primary; x.fillRect(0, 0, 1024, 160);
      x.fillStyle = t.colors.secondary; x.fillRect(0, 148, 1024, 12);
      if (logo) { x.fillStyle = '#ffffff'; x.fillRect(16, 16, 300, 128); drawContain(x, logo, 24, 22, 284, 116, ''); }
      x.fillStyle = luminance(t.colors.primary) > 0.6 ? '#111' : '#fff';
      x.font = '700 64px "Titillium Web", Arial'; x.textAlign = 'left'; x.textBaseline = 'middle';
      x.fillText(t.name.toUpperCase(), logo ? 350 : 40, 80, 640);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(BAY - 1, (BAY - 1) * 160 / 1024), new THREE.MeshStandardMaterial({ map: tex(c, true, false), roughness: 0.5, emissive: 0xffffff, emissiveMap: tex(c, true, false), emissiveIntensity: 0.25 }));
      sign.position.set(X(F - 0.03), H1 + 1.2, za + BAY / 2);
      sign.rotation.y = -o * Math.PI / 2;
      teamMats.push(sign);
      // pavimento chiaro e luci a soffitto
      const fz0 = za + 0.6, fz1 = za + BAY;
      floor.quad(new THREE.Vector3(X(F), 0.03, o > 0 ? fz0 : fz1), new THREE.Vector3(X(F), 0.03, o > 0 ? fz1 : fz0), new THREE.Vector3(X(IN), 0.03, o > 0 ? fz1 : fz0), new THREE.Vector3(X(IN), 0.03, o > 0 ? fz0 : fz1), [0, 0, 3, 1], white);
      for (let r = 0; r < 3; r++) {
        const zz = za + 2.5 + r * 5.2;
        lights.box(Math.min(X(F + 1), X(IN - 1)), Math.max(X(F + 1), X(IN - 1)), H1 - 0.12, H1 - 0.05, zz, zz + 0.25, white);
      }
    }
    const shutTex = shutterTexture();
    g.add(mesh(struct.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), true));
    if (!shut.empty) g.add(mesh(shut.geometry(), new THREE.MeshStandardMaterial({ map: shutTex, roughness: 0.5, metalness: 0.4, side: THREE.DoubleSide })));
    g.add(mesh(glass.geometry(), new THREE.MeshStandardMaterial({ color: 0x1b2836, metalness: 0.9, roughness: 0.08, side: THREE.DoubleSide })));
    g.add(mesh(floor.geometry(), new THREE.MeshStandardMaterial({ color: 0xc9ccd0, roughness: 0.25, metalness: 0.1, side: THREE.DoubleSide })));
    g.add(mesh(lights.geometry(), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 4 })));
    for (const m of teamMats) g.add(m);
    this.root.add(g);
  }

  // ---------- cartelloni: striscioni sulle barriere e tabelloni rialzati
  private async boards() {
    const { track, manifest } = this.ctx;
    const S = track.samples, n = track.n;
    const banners = await boardTextures(manifest, 11);
    const bigs = await boardTextures(manifest, 4);
    const perTex = banners.map(() => new QuadBuilder());
    const white = new THREE.Color(1, 1, 1);
    seed = 5;
    let k = 0;
    for (const side of [1, -1]) {
      for (let i0 = 0; i0 < n - 6; i0 += 22 + Math.floor(rnd() * 6)) {
        const w0 = side > 0 ? S[i0].wallL : S[i0].wallR;
        if (w0 > 30) continue;
        let ok = true;
        for (let i = i0; i <= i0 + 5; i++) if (Math.abs((side > 0 ? S[i].wallL : S[i].wallR) - w0) > 2.5) ok = false;
        if (!ok) continue;
        const qb = perTex[k++ % perTex.length];
        for (let i = i0; i < i0 + 5; i++) {
          const a = S[i], b = S[i + 1];
          const wa = (side > 0 ? a.wallL : a.wallR) - 0.08, wb = (side > 0 ? b.wallL : b.wallR) - 0.08;
          const A = new THREE.Vector3(a.x + a.nx * side * wa, a.y - 0.25, a.z + a.nz * side * wa), B = new THREE.Vector3(b.x + b.nx * side * wb, b.y - 0.25, b.z + b.nz * side * wb);
          const A1 = A.clone().setY(A.y + 1.0), B1 = B.clone().setY(B.y + 1.0);
          const u0 = (i - i0) / 5, u1 = (i + 1 - i0) / 5;
          // il lato visibile guarda la pista
          if (side > 0) qb.quad(A, B, B1, A1, [u0, 0, u1, 1], white); else qb.quad(B, A, A1, B1, [1 - u1, 0, 1 - u0, 1], white);
        }
      }
    }
    perTex.forEach((qb, i) => { if (!qb.empty) this.root.add(mesh(qb.geometry(), new THREE.MeshStandardMaterial({ map: banners[i], roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -1 }))); });

    // tabelloni rialzati all'esterno delle curve principali e lungo il rettilineo
    const spots: number[] = [];
    for (const c of track.meta.corners) spots.push(c.s - 160, c.s + 40);
    for (let s = 120; s < track.length; s += 420) spots.push(s);
    const post = new THREE.MeshStandardMaterial({ color: 0x5a5f66, metalness: 0.7, roughness: 0.4 });
    seed = 8;
    spots.forEach((s, j) => {
      const f = track.frameAt(s);
      const side = f.curv > 0 ? -1 : 1;
      const smp = S[f.i];
      const w = (side > 0 ? smp.wallL : smp.wallR) + 6;
      if (w > 60) return;
      const x = f.x + f.nx * side * w, z = f.z + f.nz * side * w;
      const y = (track.terrainHeight(x, z) ?? f.y);
      const gq = new THREE.Group();
      gq.position.set(x, Math.min(y, f.y + 1), z);
      // ruotato verso le vetture in arrivo
      gq.rotation.y = f.heading + Math.PI - side * 0.55;
      const W = 14, H = 3.5;
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshStandardMaterial({ map: bigs[(j * 3) % bigs.length], roughness: 0.5 }));
      panel.position.y = 4 + H / 2;
      const backP = new THREE.Mesh(new THREE.BoxGeometry(W + 0.3, H + 0.3, 0.2), post);
      backP.position.set(0, 4 + H / 2, -0.12);
      gq.add(panel, backP);
      for (const px of [-W / 3, W / 3]) { const pp = new THREE.Mesh(new THREE.BoxGeometry(0.3, 4 + H, 0.3), post); pp.position.set(px, (4 + H) / 2, -0.3); gq.add(pp); }
      gq.traverse((o) => { o.castShadow = true; });
      this.root.add(gq);
    });
  }

  // ---------- TecPro nelle vie di fuga in ghiaia, gomme all'esterno delle curve
  private async barriers() {
    const { track, manifest, preset } = this.ctx;
    const S = track.samples, n = track.n;
    const tp = await tryGLB(manifest.props.tecpro?.file);
    const ty = await tryGLB(manifest.props.tyrestack?.file);
    const place = (scene: THREE.Object3D, pred: (s: Sample, side: number) => boolean, inset: number, cap: number) => {
      const box = new THREE.Box3().setFromObject(scene);
      const size = box.getSize(new THREE.Vector3());
      const len = Math.max(0.5, size.z);
      const mats: THREE.Matrix4[] = [];
      for (const side of [1, -1]) {
        let acc = 0;
        for (let i = 0; i < n && mats.length < cap; i++) {
          const s = S[i], s2 = S[(i + 1) % n];
          acc += track.step;
          if (!pred(s, side) || acc < len) continue;
          // più elementi per campione se sono più corti del passo (file continue)
          const per = Math.max(1, Math.floor(acc / len));
          acc = 0;
          for (let j = 0; j < per && mats.length < cap; j++) {
            const f = j / per;
            const x = s.x + (s2.x - s.x) * f, z = s.z + (s2.z - s.z) * f, y = s.y + (s2.y - s.y) * f;
            const w = (side > 0 ? s.wallL : s.wallR) - inset - size.x / 2;
            const p = new THREE.Vector3(x + s.nx * side * w, y - 0.05, z + s.nz * side * w);
            const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(s.tx, s.tz));
            mats.push(new THREE.Matrix4().compose(p, q, new THREE.Vector3(1, 1, 1)));
          }
        }
      }
      return mats;
    };
    const cap = preset.crowd ? 900 : 260;
    // vicinanza a una curva: curvatura massima entro ±80 m
    const cornerK = new Float32Array(n);
    for (let i = 0; i < n; i++) { let m = 0; for (let k = -40; k <= 40; k += 4) m = Math.max(m, Math.abs(S[(i + k + n) % n].curv)); cornerK[i] = m; }
    const idx = new Map(S.map((s, i) => [s, i]));
    const nearCorner = (s: Sample) => cornerK[idx.get(s)!] > 1 / 260;
    if (tp) {
      const gravel = (s: Sample, side: number) => (side > 0 ? s.surfL : s.surfR) === 2 && (side > 0 ? s.wallL : s.wallR) < 45 && nearCorner(s);
      this.root.add(instanceGLB(tp.scene, place(tp.scene, gravel, 0.15, cap), false));
    }
    if (ty && preset.crowd) {
      const outside = (s: Sample, side: number) => (side > 0 ? s.surfL : s.surfR) !== 2 && Math.abs(s.curv) > 1 / 140 && Math.sign(s.curv) !== side && (side > 0 ? s.wallL : s.wallR) < 30;
      this.root.add(instanceGLB(ty.scene, place(ty.scene, outside, 0.2, 500), false));
    }
  }

  // ---------- strade e specchi d'acqua attorno al circuito (OSM)
  private roadsAndWater() {
    const { track } = this.ctx;
    const q = new QuadBuilder(), wq = new QuadBuilder();
    const grey = new THREE.Color(1, 1, 1);
    const hint = { i: -1 };
    const free = (x: number, z: number) => {
      const pr = track.project(x, z, hint.i); hint.i = pr.i;
      return Math.abs(pr.d) > (pr.d > 0 ? pr.sample.wallL : pr.sample.wallR) + 3;
    };
    for (const r of track.geo.roads ?? []) {
      const hw = Math.max(1.5, (r.w || 5) / 2);
      for (let k = 0; k < r.p.length - 1; k++) {
        const [ax, az] = r.p[k], [bx, bz] = r.p[k + 1];
        const len = Math.hypot(bx - ax, bz - az);
        if (len < 0.5) continue;
        const lx = (bz - az) / len * hw, lz = -(bx - ax) / len * hw;
        const steps = Math.max(1, Math.ceil(len / 10));
        for (let j = 0; j < steps; j++) {
          const t0 = j / steps, t1 = (j + 1) / steps;
          const x0 = ax + (bx - ax) * t0, z0 = az + (bz - az) * t0, x1 = ax + (bx - ax) * t1, z1 = az + (bz - az) * t1;
          if (!free(x0, z0) || !free(x1, z1)) continue;
          const y0 = terrainY(track, x0, z0, hint) + 0.08, y1 = terrainY(track, x1, z1, hint) + 0.08;
          q.quad(new THREE.Vector3(x0 - lx, y0, z0 - lz), new THREE.Vector3(x1 - lx, y1, z1 - lz), new THREE.Vector3(x1 + lx, y1, z1 + lz), new THREE.Vector3(x0 + lx, y0, z0 + lz), [0, 0, 1, 1], grey, new THREE.Vector3(0, 1, 0));
        }
      }
    }
    if (!q.empty) this.root.add(mesh(q.geometry(), new THREE.MeshStandardMaterial({ color: 0x55585c, roughness: 0.92, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })));
    for (const poly of track.geo.water ?? []) {
      if (poly.length < 3) continue;
      let y = Infinity;
      for (const [x, z] of poly) y = Math.min(y, terrainY(track, x, z, hint));
      const tris = THREE.ShapeUtils.triangulateShape(poly.map(([x, z]) => new THREE.Vector2(x, z)), []);
      for (const [a, b, c] of tris) {
        const A = new THREE.Vector3(poly[a][0], y + 0.1, poly[a][1]), B = new THREE.Vector3(poly[b][0], y + 0.1, poly[b][1]), C = new THREE.Vector3(poly[c][0], y + 0.1, poly[c][1]);
        const ny = (B.z - A.z) * (C.x - A.x) - (B.x - A.x) * (C.z - A.z);
        if (ny >= 0) wq.tri(A, B, C, grey); else wq.tri(A, C, B, grey);
      }
    }
    if (!wq.empty) this.root.add(mesh(wq.geometry(), new THREE.MeshStandardMaterial({ color: 0x1d3340, roughness: 0.06, metalness: 0.3 })));
  }

  // ---------- cartelli 150/100/50 m prima delle frenate
  private distanceBoards() {
    const { track, line } = this.ctx;
    const n = track.n, v = line.speed;
    const mins: number[] = [];
    for (let i = 0; i < n; i++) {
      const a = v[(i - 1 + n) % n], b = v[i], c = v[(i + 1) % n];
      if (b <= a && b < c) mins.push(i);
    }
    // inizio della frenata: ultimo massimo prima del minimo
    const tex3 = ['150', '100', '50'].map((t) => labelTexture(t, { bg: '#ffffff', fg: '#111111', w: 256, h: 256 }));
    const mats = tex3.map((t) => new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 }));
    const geo = new THREE.PlaneGeometry(1.1, 1.1);
    const postGeo = new THREE.BoxGeometry(0.08, 1.2, 0.08);
    const postMat = new THREE.MeshStandardMaterial({ color: 0x666666 });
    for (const i of mins) {
      let j = i;
      for (let k = 1; k < 200; k++) { const jj = (i - k + n) % n; if (v[jj] >= v[(jj - 1 + n) % n]) { j = jj; break; } }
      if (v[j] - v[i] < 70 / 3.6) continue;          // solo frenate vere
      const brakeS = track.samples[j].s;
      const f0 = track.frameAt(brakeS);
      const side = f0.curv > 0 ? -1 : 1;
      [150, 100, 50].forEach((dist, k) => {
        const s = brakeS + 90 - dist;
        const f = track.frameAt(s);
        const smp = track.samples[f.i];
        const d = side * ((side > 0 ? smp.hwL + smp.kwL : smp.hwR + smp.kwR) + 2.2);
        const g = new THREE.Group();
        g.position.set(f.x + f.nx * d, f.y, f.z + f.nz * d);
        g.rotation.y = f.heading + Math.PI;
        const p = new THREE.Mesh(geo, mats[k]); p.position.y = 1.55;
        const pp = new THREE.Mesh(postGeo, postMat); pp.position.set(0, 0.6, 0.05);
        g.add(p, pp);
        this.root.add(g);
      });
    }
  }

  // ---------- safety car parcheggiata in fondo alla corsia box
  private async safetyCar() {
    const { track, manifest } = this.ctx;
    const gl = await tryGLB(manifest.props.safetycar?.file);
    const P = track.pit;
    if (!gl || P.length < 10) return;
    const scene = gl.scene.clone(true);
    const paint = new THREE.MeshPhysicalMaterial({ color: 0x9aa1a8, metalness: 0.85, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08 });
    const black = new THREE.MeshStandardMaterial({ color: 0x0c0c0c, roughness: 0.5 });
    const carbon = new THREE.MeshStandardMaterial({ color: 0x1a1b1d, roughness: 0.35, metalness: 0.3 });
    const glass = new THREE.MeshPhysicalMaterial({ color: 0x0b0f14, metalness: 0.2, roughness: 0.04, transparent: true, opacity: 0.85 });
    const chrome = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.1 });
    const wheel = new THREE.MeshStandardMaterial({ color: 0x2a2c2f, metalness: 0.7, roughness: 0.35 });
    const green = new THREE.MeshStandardMaterial({ color: 0x00594f, roughness: 0.4, metalness: 0.4 });
    this.beacon = new THREE.MeshStandardMaterial({ color: 0x402000, emissive: 0xffa000, emissiveIntensity: 3 });
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const name = ((m.material as THREE.Material).name || '').toLowerCase();
      m.material = /window|glass/.test(name) ? glass : /carbon/.test(name) ? carbon : /chrome/.test(name) ? chrome : /wheel/.test(name) ? wheel
        : /mark/.test(name) ? green : /safelight|arrow/.test(name) ? this.beacon! : /int|screen|stereo|gird/.test(name) ? black : paint;
      m.castShadow = true; m.receiveShadow = true;
    });
    // barra luminosa sul tetto
    const box = new THREE.Box3().setFromObject(scene);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 0.22), this.beacon);
    bar.position.set(0, box.max.y + 0.03, -0.3);
    scene.add(bar);
    const k = Math.floor(P.length * 0.8);
    const a = P[k], b = P[k + 3];
    const pr = track.project(a.x, a.z);
    scene.position.set(a.x, pr.y, a.z);
    scene.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
    this.root.add(scene);
  }
}

function luminance(hex: string) {
  const c = new THREE.Color(hex);
  return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
}

