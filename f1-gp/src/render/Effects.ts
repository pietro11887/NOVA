import * as THREE from 'three';
import type { Car } from '../game/Car';
import type { Track } from '../game/Track';
import { smokeSprite, sparkSprite } from './Textures';

// Effetti delle vetture: fumo delle gomme, polvere fuori pista, scintille dal fondo, segni di gomma
// persistenti sull'asfalto e scie di condensa dalle estremità dell'ala posteriore.

interface Particle { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; life: number; size: number; grow: number; r: number; g: number; b: number; a: number; rot: number }

/** sistema di particelle a billboard, aggiornato sulla CPU in un'unica geometria */
class Billboards {
  mesh: THREE.Mesh;
  private ps: Particle[] = [];
  private pos: Float32Array; private col: Float32Array; private uv: Float32Array;
  private geo = new THREE.BufferGeometry();
  constructor(private max: number, material: THREE.Material, private stretch = false) {
    this.pos = new Float32Array(max * 12);
    this.col = new Float32Array(max * 16);
    this.uv = new Float32Array(max * 8);
    const idx: number[] = [];
    for (let i = 0; i < max; i++) {
      idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
      this.uv.set([0, 0, 1, 0, 1, 1, 0, 1], i * 8);
    }
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('uv', new THREE.BufferAttribute(this.uv, 2));
    this.geo.setIndex(idx);
    this.mesh = new THREE.Mesh(this.geo, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
  }
  emit(p: Particle) {
    if (this.ps.length >= this.max) this.ps.shift();
    this.ps.push(p);
  }
  update(dt: number, cam: THREE.Camera, drag: number, gravity: number) {
    const right = new THREE.Vector3(), up = new THREE.Vector3();
    cam.matrixWorld.extractBasis(right, up, new THREE.Vector3());
    const camPos = cam.position;
    let n = 0;
    const alive: Particle[] = [];
    const tmpV = new THREE.Vector3(), sv = new THREE.Vector3(), su = new THREE.Vector3();
    for (const p of this.ps) {
      p.age += dt;
      if (p.age >= p.life) continue;
      alive.push(p);
      const k = Math.exp(-drag * dt);
      p.vx *= k; p.vz *= k; p.vy = p.vy * k - gravity * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const t = p.age / p.life;
      const s = p.size + p.grow * p.age;
      let ax: THREE.Vector3, ay: THREE.Vector3;
      if (this.stretch) {
        // scintilla: segmento lungo la velocità, largo s
        tmpV.set(p.vx, p.vy, p.vz);
        const v = tmpV.length() + 1e-3;
        ay = su.copy(tmpV).multiplyScalar(Math.min(0.9, v * 0.022) / v);
        ax = sv.set(camPos.x - p.x, camPos.y - p.y, camPos.z - p.z).cross(tmpV).normalize().multiplyScalar(s);
      } else {
        const c = Math.cos(p.rot + p.age * 0.6), sn = Math.sin(p.rot + p.age * 0.6);
        ax = sv.copy(right).multiplyScalar(c * s).addScaledVector(up, sn * s);
        ay = su.copy(up).multiplyScalar(c * s).addScaledVector(right, -sn * s);
      }
      const o = n * 12;
      const P = this.pos;
      P[o] = p.x - ax.x - ay.x; P[o + 1] = p.y - ax.y - ay.y; P[o + 2] = p.z - ax.z - ay.z;
      P[o + 3] = p.x + ax.x - ay.x; P[o + 4] = p.y + ax.y - ay.y; P[o + 5] = p.z + ax.z - ay.z;
      P[o + 6] = p.x + ax.x + ay.x; P[o + 7] = p.y + ax.y + ay.y; P[o + 8] = p.z + ax.z + ay.z;
      P[o + 9] = p.x - ax.x + ay.x; P[o + 10] = p.y - ax.y + ay.y; P[o + 11] = p.z - ax.z + ay.z;
      const fade = this.stretch ? (1 - t) : Math.min(1, t * 6) * (1 - t) * (1 - t);
      for (let v = 0; v < 4; v++) this.col.set([p.r, p.g, p.b, p.a * fade], n * 16 + v * 4);
      n++;
    }
    this.ps = alive;
    this.geo.setDrawRange(0, n * 6);
    (this.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
  }
}

/** segni di gomma: anello di segmenti che restano sull'asfalto */
class SkidMarks {
  mesh: THREE.Mesh;
  private pos: Float32Array; private col: Float32Array;
  private head = 0;
  private geo = new THREE.BufferGeometry();
  private last = new Map<string, { x: number; y: number; z: number; lx: number; lz: number }>();
  constructor(private max = 6000) {
    this.pos = new Float32Array(max * 12);
    this.col = new Float32Array(max * 16);
    const idx: number[] = [];
    for (let i = 0; i < max; i++) idx.push(i * 4, i * 4 + 2, i * 4 + 1, i * 4 + 1, i * 4 + 2, i * 4 + 3);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    this.geo.setIndex(idx);
    const mat = new THREE.MeshBasicMaterial({ color: 0x0a0a0a, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    this.mesh = new THREE.Mesh(this.geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
  }
  /** key: vettura+ruota; intensity 0..1; null = interrompi la traccia */
  add(key: string, x: number, y: number, z: number, hx: number, hz: number, intensity: number | null) {
    if (intensity === null || intensity <= 0.02) { this.last.delete(key); return; }
    const w = 0.19;
    const lx = hz * w, lz = -hx * w;   // metà larghezza, perpendicolare alla direzione
    const prev = this.last.get(key);
    this.last.set(key, { x, y, z, lx, lz });
    if (!prev) return;
    if ((prev.x - x) ** 2 + (prev.z - z) ** 2 < 0.25) { this.last.set(key, prev); return; }
    const i = this.head; this.head = (this.head + 1) % this.max;
    const P = this.pos, o = i * 12;
    P.set([prev.x + prev.lx, prev.y, prev.z + prev.lz, prev.x - prev.lx, prev.y, prev.z - prev.lz, x + lx, y, z + lz, x - lx, y, z - lz], o);
    const a = Math.min(0.75, intensity * 0.8);
    for (let v = 0; v < 4; v++) this.col.set([1, 1, 1, a], i * 16 + v * 4);
    const pa = this.geo.attributes.position as THREE.BufferAttribute, ca = this.geo.attributes.color as THREE.BufferAttribute;
    pa.addUpdateRange(o, 12); ca.addUpdateRange(i * 16, 16);
    pa.needsUpdate = true; ca.needsUpdate = true;
  }
}

/** scia dalle estremità dell'ala (nastro che segue il punto, svanisce nel tempo) */
class Trail {
  mesh: THREE.Mesh;
  private pts: { p: THREE.Vector3; t: number; a: number }[] = [];
  private pos: Float32Array; private col: Float32Array;
  private geo = new THREE.BufferGeometry();
  constructor(material: THREE.Material, private n = 48) {
    this.pos = new Float32Array(n * 6);
    this.col = new Float32Array(n * 8);
    const idx: number[] = [];
    for (let i = 0; i < n - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    this.geo.setIndex(idx);
    this.mesh = new THREE.Mesh(this.geo, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
  }
  update(p: THREE.Vector3, alpha: number, time: number, cam: THREE.Vector3) {
    const last = this.pts[this.pts.length - 1];
    if (!last || last.p.distanceToSquared(p) > 0.8 * 0.8) this.pts.push({ p: p.clone(), t: time, a: alpha });
    else { last.p.copy(p); last.a = alpha; }
    while (this.pts.length > this.n || (this.pts.length && time - this.pts[0].t > 0.7)) this.pts.shift();
    const m = this.pts.length;
    const side = new THREE.Vector3(), dir = new THREE.Vector3(), toC = new THREE.Vector3();
    for (let i = 0; i < this.n; i++) {
      const k = Math.min(i, m - 1);
      if (k < 0) { this.pos.fill(0); break; }
      const q = this.pts[k];
      const q2 = this.pts[Math.min(m - 1, k + 1)], q1 = this.pts[Math.max(0, k - 1)];
      dir.subVectors(q2.p, q1.p);
      toC.subVectors(cam, q.p);
      side.crossVectors(dir, toC).normalize().multiplyScalar(0.025 + (time - q.t) * 0.09);
      this.pos.set([q.p.x - side.x, q.p.y - side.y, q.p.z - side.z, q.p.x + side.x, q.p.y + side.y, q.p.z + side.z], i * 6);
      const age = Math.max(0, 1 - (time - q.t) / 0.7);
      const camFade = Math.min(1, Math.max(0, (toC.length() - 4) / 10));   // svanisce vicino alla camera
      const a = i < m ? q.a * age * Math.min(1, k / 3) * camFade : 0;
      this.col.set([1, 1, 1, a, 1, 1, 1, a], i * 8);
    }
    (this.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
  }
}

export class Effects {
  root = new THREE.Group();
  private smoke: Billboards;
  private dust: Billboards;
  private sparks: Billboards;
  private skids = new SkidMarks();
  private trails = new Map<Car, Trail[]>();
  private trailMat: THREE.MeshBasicMaterial;
  private time = 0;
  private acc = new Map<string, number>();

  constructor(private track: Track, private quality: 'low' | 'medium' | 'high') {
    const smokeMat = new THREE.MeshBasicMaterial({ map: smokeSprite(), vertexColors: true, transparent: true, depthWrite: false, color: 0xd8d8d8 });
    const dustMat = new THREE.MeshBasicMaterial({ map: smokeSprite(), vertexColors: true, transparent: true, depthWrite: false });
    const sparkMat = new THREE.MeshBasicMaterial({ map: sparkSprite(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    this.smoke = new Billboards(quality === 'low' ? 250 : 700, smokeMat);
    this.dust = new Billboards(quality === 'low' ? 150 : 400, dustMat);
    this.sparks = new Billboards(400, sparkMat, true);
    this.trailMat = new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.root.add(this.skids.mesh, this.smoke.mesh, this.dust.mesh, this.sparks.mesh);
  }

  private rate(key: string, perSec: number, dt: number) {
    const v = (this.acc.get(key) ?? 0) + perSec * dt;
    const n = Math.floor(v);
    this.acc.set(key, v - n);
    return n;
  }

  update(dt: number, cars: Car[], cam: THREE.Camera) {
    this.time += dt;
    const camPos = cam.position;
    const wp = new THREE.Vector3();
    for (const car of cars) {
      const ph = car.phys;
      const root = car.visual.root;
      const near = root.position.distanceToSquared(camPos) < 260 * 260;
      const hx = Math.sin(ph.heading), hz = Math.cos(ph.heading);
      const v = car.worldVel();
      // ruote: posizione al suolo
      car.visual.wheels.forEach((w, k) => {
        w.getWorldPosition(wp);
        const surf = ph.surfaces[k];
        const rear = k >= 2;
        const slide = rear ? Math.max(0, ph.slipR - 1.05) * 1.6 + ph.wheelSpin * (ph.speed < 30 ? 1.2 : 0.6) : Math.max(0, ph.slipF - 1.15) * 1.2 + ph.lockup * 3;
        const onTrack = surf && (surf.type === 'asphalt' || surf.type === 'kerb' || surf.type === 'runoff');
        const key = `${car.driver.id}${k}`;
        const gy = (ph.proj?.y ?? wp.y) + 0.012;
        this.skids.add(key, wp.x, gy, wp.z, hx, hz, onTrack && ph.speed > 3 ? Math.min(1, slide) : null);
        if (!near) return;
        if (onTrack && slide > 0.15 && ph.speed > 2) {
          for (let i = this.rate(key + 's', 26 * Math.min(2, slide), dt); i > 0; i--) {
            this.smoke.emit({ x: wp.x + (Math.random() - 0.5) * 0.3, y: gy + 0.25, z: wp.z + (Math.random() - 0.5) * 0.3, vx: v.x * 0.35 + (Math.random() - 0.5) * 2, vy: 0.6 + Math.random() * 0.8, vz: v.z * 0.35 + (Math.random() - 0.5) * 2, age: 0, life: 1.6 + Math.random() * 1.6, size: 0.45, grow: 1.5, r: 0.92, g: 0.92, b: 0.93, a: Math.min(0.85, 0.3 + slide * 0.4), rot: Math.random() * 6 });
          }
        }
        if (surf && (surf.type === 'gravel' || surf.type === 'grass') && ph.speed > 6) {
          const gravel = surf.type === 'gravel';
          for (let i = this.rate(key + 'd', (gravel ? 40 : 14) * Math.min(1.5, ph.speed / 40), dt); i > 0; i--) {
            this.dust.emit({ x: wp.x, y: gy + 0.15, z: wp.z, vx: v.x * 0.25 + (Math.random() - 0.5) * 3, vy: 0.8 + Math.random() * 1.6, vz: v.z * 0.25 + (Math.random() - 0.5) * 3, age: 0, life: 1.4 + Math.random(), size: 0.5, grow: gravel ? 2.2 : 1.2, r: gravel ? 0.78 : 0.55, g: gravel ? 0.7 : 0.5, b: gravel ? 0.58 : 0.36, a: gravel ? 0.6 : 0.35, rot: Math.random() * 6 });
          }
        }
      });
      if (!near) continue;
      // scintille dal pattino sotto il fondo: alte velocità, cordoli e compressioni
      const kmh = ph.speed * 3.6;
      const scrape = (kmh > 200 ? (kmh - 200) / 140 : 0) * (0.25 + ph.bump * 2) + (ph.bump > 0.8 && kmh > 120 ? 0.6 : 0);
      if (scrape > 0 && this.quality !== 'low') {
        const plank = new THREE.Vector3(0, 0.03, -1.4).applyMatrix4(root.matrixWorld);
        const burst = Math.random() < 0.35 ? 1 : 0.1;
        for (let i = this.rate(car.driver.id + 'k', 120 * scrape * burst, dt); i > 0; i--) {
          const sp = 0.55 + Math.random() * 0.4;
          this.sparks.emit({ x: plank.x + (Math.random() - 0.5) * 0.5, y: plank.y, z: plank.z + (Math.random() - 0.5) * 0.3, vx: v.x * sp + (Math.random() - 0.5) * 5, vy: Math.random() * 2.5, vz: v.z * sp + (Math.random() - 0.5) * 5, age: 0, life: 0.18 + Math.random() * 0.3, size: 0.03, grow: 0, r: 4, g: 2.6, b: 1.2, a: 1, rot: 0 });
        }
      }
      // scie dall'ala posteriore con alto carico in curva (aria umida)
      if (this.quality !== 'low' && car.visual.wingTips.length) {
        let tr = this.trails.get(car);
        if (!tr) {
          tr = car.visual.wingTips.map(() => new Trail(this.trailMat));
          tr.forEach((t) => this.root.add(t.mesh));
          this.trails.set(car, tr);
        }
        const load = Math.max(0, Math.abs(ph.latG) - 2.2) / 3 * Math.min(1, Math.max(0, kmh - 190) / 80) * (ph.surfaces.every((x) => x.type === 'asphalt' || x.type === 'kerb') ? 1 : 0);
        car.visual.wingTips.forEach((tip, k) => {
          tip.getWorldPosition(wp);
          tr![k].update(wp, Math.min(0.3, load), this.time, camPos);
        });
      }
    }
    this.smoke.update(dt, cam, 1.2, -0.25);
    this.dust.update(dt, cam, 1.6, 1.2);
    this.sparks.update(dt, cam, 0.8, 9.8);
    void this.track;
  }
}
