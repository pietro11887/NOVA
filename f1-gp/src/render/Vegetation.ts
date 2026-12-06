import * as THREE from 'three';
import type { Track } from '../game/Track';
import { terrainY } from './TrackMesh';

// Alberi del parco di Monza: posizioni reali (OSM: alberi singoli + aree boschive), chiome a "leaf card"
// istanziate a blocchi, con impostor (due piani incrociati) per quelli lontani.

let seed = 4242;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

function leafTexture() {
  const S = 256, c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d')!;
  seed = 77;
  for (let i = 0; i < 420; i++) {
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * S * 0.42;
    const x = S / 2 + Math.cos(a) * r, y = S / 2 + Math.sin(a) * r;
    const g = 105 + rnd() * 70, rr = 60 + rnd() * 45, b = 25 + rnd() * 30;
    const sh = 0.55 + 0.45 * (1 - r / (S * 0.42));
    ctx.fillStyle = `rgb(${rr * sh | 0},${g * sh | 0},${b * sh | 0})`;
    ctx.save(); ctx.translate(x, y); ctx.rotate(rnd() * Math.PI);
    ctx.beginPath(); ctx.ellipse(0, 0, 5 + rnd() * 6, 2.5 + rnd() * 3, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** chioma: card orientate a caso in un ellissoide, normali "sferiche" per un'illuminazione morbida */
function crownGeometry(cards = 34) {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
  seed = 99;
  const cy = 6.2, rx = 3.3, ry = 2.9;
  const v = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let k = 0; k < cards; k++) {
    // punto nell'ellissoide, più denso verso l'esterno
    const u = rnd() * 2 - 1, th = rnd() * Math.PI * 2, r = Math.pow(rnd(), 0.35);
    const sx = Math.sqrt(1 - u * u) * Math.cos(th) * r, sz = Math.sqrt(1 - u * u) * Math.sin(th) * r, sy = u * r;
    const cx = sx * rx, cyy = cy + sy * ry, cz = sz * rx;
    const size = 2.2 + rnd() * 1.4;
    e.set(rnd() * Math.PI, rnd() * Math.PI, rnd() * Math.PI); q.setFromEuler(e);
    const n = new THREE.Vector3(sx, sy * 0.8 + 0.25, sz).normalize();
    const shade = 0.68 + 0.32 * (0.5 + 0.5 * sy) * (0.6 + 0.4 * r);
    const base = pos.length / 3;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      v.set(a * size / 2, b * size / 2, 0).applyQuaternion(q);
      pos.push(cx + v.x, cyy + v.y, cz + v.z);
      nor.push(n.x, n.y, n.z);
      uv.push((a + 1) / 2, (b + 1) / 2);
      col.push(shade, shade, shade);
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

function trunkGeometry() {
  const g = new THREE.CylinderGeometry(0.16, 0.32, 5.2, 6, 1, true);
  g.translate(0, 2.6, 0);
  return g;
}

interface Chunk { cx: number; cz: number; r: number; near: THREE.Group; far: THREE.InstancedMesh }

export class Vegetation {
  root = new THREE.Group();
  private chunks: Chunk[] = [];
  private frame = 0;
  count = 0;

  constructor(private nearDist: number, private farDist: number) { this.root.name = 'vegetation'; }

  /** genera le posizioni: alberi OSM + riempimento delle aree boschive */
  static positions(track: Track, density: number) {
    const geo = track.geo;
    const out: [number, number][] = [];
    const pit = track.pit;
    const ok = (x: number, z: number) => {
      const pr = track.project(x, z);
      const s = pr.sample;
      const wall = pr.d > 0 ? s.wallL : s.wallR;
      if (Math.abs(pr.d) < wall + 6) return false;
      for (let k = 0; k < pit.length; k += 2) if ((pit[k].x - x) ** 2 + (pit[k].z - z) ** 2 < 30 * 30) return false;
      return true;
    };
    seed = 1234;
    for (const [x, z] of geo.trees ?? []) if (rnd() < Math.min(1, density * 1.3) && ok(x, z)) out.push([x, z]);
    const polys = geo.forest ?? [];
    const sp = 9 / Math.sqrt(Math.max(0.05, density));
    const cap = Math.round(32000 * density);
    for (const poly of polys) {
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const [x, z] of poly) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z); }
      for (let z = minZ; z < maxZ; z += sp) for (let x = minX; x < maxX; x += sp) {
        if (out.length >= cap) break;
        const px = x + (rnd() - 0.5) * sp * 0.9, pz = z + (rnd() - 0.5) * sp * 0.9;
        if (inside(poly, px, pz) && ok(px, pz)) out.push([px, pz]);
      }
    }
    return out;
  }

  build(renderer: THREE.WebGLRenderer, track: Track, density: number) {
    const pts = Vegetation.positions(track, density);
    this.count = pts.length;
    const leaf = leafTexture();
    const crown = crownGeometry();
    const trunk = trunkGeometry();
    const crownMat = new THREE.MeshStandardMaterial({ map: leaf, alphaTest: 0.45, side: THREE.DoubleSide, vertexColors: true, roughness: 0.85 });
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4a3c30, roughness: 0.95 });
    const depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: leaf, alphaTest: 0.45 });
    const imp = this.bakeImpostor(renderer, crown, crownMat, trunk, trunkMat);
    const farMat = new THREE.MeshStandardMaterial({ map: imp, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.9, transparent: false });
    const farGeo = impostorGeometry();

    // blocchi da 220 m
    const CELL = 220;
    const cells = new Map<string, { x: number; z: number; y: number; s: number; sy: number; rot: number; c: THREE.Color }[]>();
    const hint = { i: -1 };
    seed = 555;
    for (const [x, z] of pts) {
      const key = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
      let arr = cells.get(key);
      if (!arr) cells.set(key, (arr = []));
      const s = 0.75 + rnd() * 0.7;
      const tall = rnd() < 0.25;
      const c = new THREE.Color(0.8 + rnd() * 0.35, 0.88 + rnd() * 0.22, 0.7 + rnd() * 0.3);
      arr.push({ x, z, y: terrainY(track, x, z, hint) - 0.2, s, sy: s * (tall ? 1.6 : 1) * (0.9 + rnd() * 0.25), rot: rnd() * Math.PI * 2, c });
    }
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    for (const [key, arr] of cells) {
      const [ix, iz] = key.split(',').map(Number);
      const near = new THREE.Group();
      const cm = new THREE.InstancedMesh(crown, crownMat, arr.length);
      const tm = new THREE.InstancedMesh(trunk, trunkMat, arr.length);
      const fm = new THREE.InstancedMesh(farGeo, farMat, arr.length);
      arr.forEach((t, k) => {
        q.setFromAxisAngle(up, t.rot);
        m.compose(p.set(t.x, t.y, t.z), q, sc.set(t.s, t.sy, t.s));
        cm.setMatrixAt(k, m); tm.setMatrixAt(k, m); fm.setMatrixAt(k, m);
        cm.setColorAt(k, t.c); fm.setColorAt(k, t.c);
      });
      for (const im of [cm, tm, fm]) { im.computeBoundingSphere(); im.matrixAutoUpdate = false; }
      cm.castShadow = true; tm.castShadow = true; cm.receiveShadow = true;
      cm.customDepthMaterial = depthMat;
      near.add(cm, tm);
      near.visible = false;
      fm.visible = false;
      this.root.add(near, fm);
      this.chunks.push({ cx: (ix + 0.5) * CELL, cz: (iz + 0.5) * CELL, r: CELL * 0.71, near, far: fm });
    }
  }

  /** rende la chioma in una texture vista di lato (impostor) */
  private bakeImpostor(renderer: THREE.WebGLRenderer, crown: THREE.BufferGeometry, crownMat: THREE.MeshStandardMaterial, trunk: THREE.BufferGeometry, trunkMat: THREE.MeshStandardMaterial) {
    const rt = new THREE.WebGLRenderTarget(256, 256, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, colorSpace: THREE.SRGBColorSpace });
    const sc = new THREE.Scene();
    const cb = new THREE.MeshBasicMaterial({ map: crownMat.map, alphaTest: 0.45, side: THREE.DoubleSide, vertexColors: true });
    const tb = new THREE.MeshBasicMaterial({ color: trunkMat.color });
    sc.add(new THREE.Mesh(crown, cb), new THREE.Mesh(trunk, tb));
    const cam = new THREE.OrthographicCamera(-5.5, 5.5, 11, 0, 0.1, 50);
    cam.position.set(0, 0, 20); cam.lookAt(0, 0, 0);
    const prevT = renderer.getRenderTarget(), prevC = renderer.getClearColor(new THREE.Color()), prevA = renderer.getClearAlpha();
    const tmOld = renderer.toneMapping;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setRenderTarget(rt);
    renderer.setClearColor(0x3a4a2a, 0);
    renderer.clear();
    renderer.render(sc, cam);
    renderer.setRenderTarget(prevT);
    renderer.setClearColor(prevC, prevA);
    renderer.toneMapping = tmOld;
    cb.dispose(); tb.dispose();
    return rt.texture;
  }

  /** aggiorna LOD e distanza di disegno (ogni pochi fotogrammi) */
  update(cam: THREE.Vector3) {
    if ((this.frame++ % 6) !== 0) return;
    for (const c of this.chunks) {
      const d = Math.max(0, Math.hypot(c.cx - cam.x, c.cz - cam.z) - c.r);
      const near = d < this.nearDist;
      c.near.visible = near;
      c.far.visible = !near && d < this.farDist;
    }
  }
}

/** due piani incrociati 11 × 11 m con la base a terra */
function impostorGeometry() {
  const a = new THREE.PlaneGeometry(11, 11); a.translate(0, 5.5, 0);
  const b = a.clone(); b.rotateY(Math.PI / 2);
  const pos = [...a.attributes.position.array, ...b.attributes.position.array];
  const uv = [...a.attributes.uv.array, ...b.attributes.uv.array];
  const nor: number[] = [];
  for (let i = 0; i < pos.length / 3; i++) nor.push(0, 1, 0);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex([0, 2, 1, 2, 3, 1, 4, 6, 5, 6, 7, 5]);
  return g;
}

function inside(poly: [number, number][], x: number, z: number) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}
