import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Team } from '../data/teams';
import type { Driver } from '../data/drivers';
import * as TX from './Textures';
import { loadManifest, tryGLB } from './Assets';

/**
 * Vettura: modello GLB della squadra (se scaricato) oppure monoposto procedurale 2026
 * con livrea, numero, casco del pilota, ruote che girano e sterzano, ala posteriore con DRS.
 * Convenzione: muso verso +Z, 1 unità = 1 metro, origine al centro tra gli assi a terra.
 */
export interface CarParts {
  root: THREE.Group;
  body: THREE.Group;             // si inclina con rollio/beccheggio
  wheels: THREE.Object3D[];      // FL, FR, RL, RR (rotazione di rotolamento)
  steer: THREE.Object3D[];       // supporti sterzanti anteriori
  drsFlap: THREE.Object3D | null;
  rearLight: THREE.Mesh | null;
  wingTips: THREE.Object3D[];    // estremità ala posteriore (scie)
  driverEye: THREE.Object3D;     // camera cockpit
  tcam: THREE.Object3D;          // T-cam sopra l'airbox
}

// ----- geometria "loft": sezioni superellittiche lungo Z -----
interface Station { z: number; w: number; h: number; y: number; p?: number }
function loft(st: Station[], seg = 20): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  st.forEach((s, k) => {
    const p = s.p ?? 3;
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * Math.PI * 2;
      const c = Math.cos(a), sn = Math.sin(a);
      const x = Math.sign(c) * Math.pow(Math.abs(c), 2 / p) * s.w / 2;
      const y = Math.sign(sn) * Math.pow(Math.abs(sn), 2 / p) * s.h / 2;
      pos.push(x, s.y + y, s.z);
      uv.push(j / seg, k / (st.length - 1));
    }
    if (k > 0) {
      const r0 = (k - 1) * (seg + 1), r1 = k * (seg + 1);
      for (let j = 0; j < seg; j++) idx.push(r0 + j, r1 + j, r0 + j + 1, r0 + j + 1, r1 + j, r1 + j + 1);
    }
  });
  // tappi
  const cap = (k: number, flip: boolean) => {
    const s = st[k];
    const c = pos.length / 3;
    pos.push(0, s.y, s.z); uv.push(0.5, k / (st.length - 1));
    const r = k * (seg + 1);
    for (let j = 0; j < seg; j++) flip ? idx.push(c, r + j + 1, r + j) : idx.push(c, r + j, r + j + 1);
  };
  cap(0, false); cap(st.length - 1, true);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** livrea dipinta su tela: u = giro attorno alla sezione, v = lunghezza */
function liveryTexture(team: Team, driver: Driver, kind: 'body' | 'pod') {
  const W = 1024, H = 1024;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d')!;
  const { primary, secondary, accent } = team.colors;
  x.fillStyle = primary; x.fillRect(0, 0, W, H);
  // parte bassa (u 0.5..1 = metà inferiore della sezione) nel colore secondario
  x.fillStyle = secondary; x.fillRect(0, H * 0, W * 0.04, H); x.fillRect(W * 0.46, 0, W * 0.58, H);
  // fascia di accento
  x.fillStyle = accent;
  x.save(); x.translate(W * 0.25, 0);
  x.beginPath(); x.moveTo(-W * 0.2, H * 0.25); x.lineTo(W * 0.2, H * 0.4); x.lineTo(W * 0.2, H * 0.47); x.lineTo(-W * 0.2, H * 0.32); x.fill();
  x.restore();
  // sponsor sulle fiancate (scritti lungo v, ruotati)
  x.fillStyle = team.id === 'mercedes' ? '#0a0a0a' : (team.colors.primary === '#f4f4f4' || team.colors.primary === '#f2f2f2' ? secondary : '#ffffff');
  x.font = `italic 900 ${kind === 'pod' ? 74 : 56}px "Titillium Web", Arial Black, Arial`;
  x.textAlign = 'center'; x.textBaseline = 'middle';
  const sp = team.sponsors[0].toUpperCase();
  for (const u of [0.12, 0.38]) {
    x.save(); x.translate(W * u, H * (kind === 'pod' ? 0.5 : 0.62)); x.rotate(u < 0.25 ? -Math.PI / 2 : Math.PI / 2);
    x.fillText(sp, 0, 0); x.restore();
  }
  if (kind === 'body') {
    // numero sul muso (parte alta = u 0.25)
    x.font = '900 120px "Titillium Web", Arial Black, Arial';
    x.fillStyle = '#ffffff'; x.strokeStyle = '#000'; x.lineWidth = 6;
    x.save(); x.translate(W * 0.25, H * 0.12); x.rotate(Math.PI);
    x.strokeText(String(driver.number), 0, 0); x.fillText(String(driver.number), 0, 0);
    x.restore();
    x.font = 'italic 900 44px Arial'; x.fillStyle = '#ffffff';
    x.save(); x.translate(W * 0.25, H * 0.78); x.rotate(Math.PI);
    x.fillText(team.name.toUpperCase(), 0, 0); x.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function buildProceduralCar(team: Team, driver: Driver, lod: 'high' | 'low' = 'high'): CarParts {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const seg = lod === 'high' ? 24 : 12;
  const paint = new THREE.MeshPhysicalMaterial({
    map: liveryTexture(team, driver, 'body'), roughness: 0.32, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.08,
  });
  const podPaint = new THREE.MeshPhysicalMaterial({
    map: liveryTexture(team, driver, 'pod'), roughness: 0.32, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.08,
  });
  const carbon = new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.45, metalness: 0.3 });
  const prim = new THREE.MeshPhysicalMaterial({ color: team.colors.primary, roughness: 0.3, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.1 });
  const sec = new THREE.MeshPhysicalMaterial({ color: team.colors.secondary, roughness: 0.3, metalness: 0.15, clearcoat: 1 });
  const acc = new THREE.MeshStandardMaterial({ color: team.colors.accent, roughness: 0.35 });

  const add = (g: THREE.BufferGeometry, m: THREE.Material, p: [number, number, number] = [0, 0, 0], parent: THREE.Object3D = body) => {
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(...p);
    mesh.castShadow = true;
    mesh.receiveShadow = lod === 'high';
    parent.add(mesh);
    return mesh;
  };

  // scocca: muso -> abitacolo -> cofano motore
  add(loft([
    { z: 2.78, w: 0.14, h: 0.1, y: 0.3, p: 2.2 },
    { z: 2.5, w: 0.24, h: 0.16, y: 0.31, p: 2.5 },
    { z: 2.0, w: 0.34, h: 0.26, y: 0.36, p: 2.6 },
    { z: 1.4, w: 0.48, h: 0.38, y: 0.43, p: 2.8 },
    { z: 0.9, w: 0.66, h: 0.5, y: 0.5, p: 3 },
    { z: 0.45, w: 0.8, h: 0.56, y: 0.52, p: 3.2 },
    { z: -0.15, w: 0.84, h: 0.64, y: 0.56, p: 3.2 },
    { z: -0.6, w: 0.7, h: 0.74, y: 0.62, p: 3 },
    { z: -1.2, w: 0.5, h: 0.62, y: 0.6, p: 2.8 },
    { z: -1.8, w: 0.36, h: 0.42, y: 0.5, p: 2.5 },
    { z: -2.2, w: 0.24, h: 0.26, y: 0.42, p: 2.4 },
  ], seg), paint);
  // abitacolo (apertura scura)
  add(new THREE.CapsuleGeometry(0.24, 0.55, 4, 12).rotateX(Math.PI / 2).scale(1, 0.5, 1), new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.8 }), [0, 0.8, 0.15]);
  // airbox sopra il pilota
  add(loft([
    { z: -0.05, w: 0.22, h: 0.2, y: 0.98, p: 2.2 },
    { z: -0.3, w: 0.3, h: 0.32, y: 1.0, p: 2.4 },
    { z: -0.9, w: 0.2, h: 0.26, y: 0.9, p: 2.2 },
    { z: -1.4, w: 0.06, h: 0.16, y: 0.78, p: 2 },
  ], 12), paint);
  // pinna (shark fin)
  const fin = new THREE.Shape();
  fin.moveTo(0, 0); fin.lineTo(-1.1, 0); fin.lineTo(-1.15, 0.38); fin.lineTo(-0.1, 0.12); fin.closePath();
  add(new THREE.ExtrudeGeometry(fin, { depth: 0.012, bevelEnabled: false }).rotateY(Math.PI / 2).translate(-0.006, 0, 0), prim, [0, 0.86, -0.8]);
  // pance laterali
  for (const sx of [-1, 1]) {
    const pod = add(loft([
      { z: 0.75, w: 0.36, h: 0.36, y: 0.42, p: 4 },
      { z: 0.5, w: 0.46, h: 0.42, y: 0.44, p: 4 },
      { z: 0.0, w: 0.46, h: 0.4, y: 0.44, p: 3.5 },
      { z: -0.6, w: 0.36, h: 0.32, y: 0.4, p: 3 },
      { z: -1.25, w: 0.14, h: 0.18, y: 0.34, p: 2.5 },
    ], seg), podPaint, [sx * 0.55, 0, 0]);
    pod.scale.x = sx;
    // bocca della presa d'aria
    add(new THREE.PlaneGeometry(0.32, 0.26), new THREE.MeshStandardMaterial({ color: 0x050505 }), [sx * 0.57, 0.46, 0.76]);
  }
  // fondo
  const floorShape = new THREE.Shape();
  floorShape.moveTo(-0.32, 1.6); floorShape.lineTo(0.32, 1.6); floorShape.lineTo(0.92, 0.9); floorShape.lineTo(0.92, -1.55);
  floorShape.lineTo(0.5, -2.25); floorShape.lineTo(-0.5, -2.25); floorShape.lineTo(-0.92, -1.55); floorShape.lineTo(-0.92, 0.9); floorShape.closePath();
  add(new THREE.ExtrudeGeometry(floorShape, { depth: 0.03, bevelEnabled: false }).rotateX(Math.PI / 2), carbon, [0, 0.1, 0]);
  // ala anteriore (tre elementi + paratie)
  const fw = new THREE.Group(); fw.position.set(0, 0.12, 2.65); body.add(fw);
  [[0, 0, 0.32, 0x15161a], [0.06, -0.14, 0.18, 0], [0.13, -0.24, 0.12, 1]].forEach(([y, z, d, m]) => {
    add(new RoundedBoxGeometry(1.88, 0.025, d as number, 2, 0.01), m === 0 ? prim : m === 1 ? sec : carbon, [0, y as number, z as number], fw).rotation.x = -0.12 - (y as number) * 2;
  });
  for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.02, 0.26, 0.6), prim, [sx * 0.95, 0.08, -0.05], fw);
  // ala posteriore: piano principale, flap mobile (DRS), paratie, beam wing, pilone
  const rw = new THREE.Group(); rw.position.set(0, 0.88, -2.42); body.add(rw);
  add(new RoundedBoxGeometry(1.0, 0.03, 0.34, 2, 0.012), carbon, [0, 0, 0], rw).rotation.x = 0.1;
  const flapPivot = new THREE.Group(); flapPivot.position.set(0, 0.06, 0.14); rw.add(flapPivot);
  add(new RoundedBoxGeometry(1.0, 0.025, 0.22, 2, 0.01), prim, [0, 0.02, -0.1], flapPivot).rotation.x = 0.35;
  const plateTex = TX.labelTexture(String(driver.number), { bg: team.colors.primary, fg: '#ffffff', w: 256, h: 256 });
  for (const sx of [-1, 1]) {
    const plate = add(new THREE.BoxGeometry(0.02, 0.42, 0.6), new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.4 }), [sx * 0.51, -0.06, 0], rw);
    plate.rotation.x = 0.05;
  }
  add(new THREE.BoxGeometry(0.06, 0.5, 0.12), carbon, [0, -0.3, 0.1], rw);
  add(new RoundedBoxGeometry(0.9, 0.02, 0.18, 2, 0.008), carbon, [0, -0.5, 0.05], rw);
  const tips = [-1, 1].map((sx) => { const o = new THREE.Object3D(); o.position.set(sx * 0.52, 0.18, -0.25); rw.add(o); return o; });
  // luce posteriore (pioggia/ERS)
  const rearLight = add(new THREE.BoxGeometry(0.16, 0.06, 0.02), new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff1010, emissiveIntensity: 0.4 }), [0, -0.42, -0.06], rw);
  // halo
  const haloMat = new THREE.MeshStandardMaterial({ color: team.id === 'ferrari' ? 0x111111 : 0x1a1a1e, roughness: 0.4, metalness: 0.5 });
  const halo = add(new THREE.TorusGeometry(0.36, 0.035, 8, 24, Math.PI), haloMat, [0, 0.98, 0.12]);
  halo.rotation.set(-Math.PI / 2, 0, Math.PI);
  halo.scale.set(1, 1.35, 1);
  add(new THREE.CylinderGeometry(0.03, 0.035, 0.36, 8), haloMat, [0, 0.86, 0.66]).rotation.x = -0.55;
  // pilota: casco
  const helmet = new THREE.Group(); helmet.position.set(0, 0.96, -0.02); body.add(helmet);
  add(new THREE.SphereGeometry(0.15, 20, 16), new THREE.MeshPhysicalMaterial({ color: driver.helmet[0], clearcoat: 1, roughness: 0.25 }), [0, 0, 0], helmet).scale.set(0.95, 0.95, 1.08);
  add(new THREE.SphereGeometry(0.152, 20, 8, 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.2), new THREE.MeshStandardMaterial({ color: driver.helmet[1], roughness: 0.3 }), [0, 0, 0], helmet);
  const visor = add(new THREE.SphereGeometry(0.153, 16, 8, -0.9, 1.8, Math.PI * 0.38, Math.PI * 0.16), new THREE.MeshPhysicalMaterial({ color: 0x111111, metalness: 0.9, roughness: 0.05 }), [0, 0, 0], helmet);
  visor.rotation.y = 0;
  // specchietti
  for (const sx of [-1, 1]) add(new RoundedBoxGeometry(0.16, 0.07, 0.05, 2, 0.015), prim, [sx * 0.45, 0.78, 0.7]);

  // sospensioni e ruote
  const tyreMat = new THREE.MeshStandardMaterial({ color: 0x1b1b1b, roughness: 0.88 });
  const side = new THREE.MeshStandardMaterial({ map: TX.tyreSidewall('#ffd200'), roughness: 0.8 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x2b2b2e, metalness: 0.8, roughness: 0.3 });
  const wheels: THREE.Object3D[] = [], steer: THREE.Object3D[] = [];
  const W = [[0.8, 1.74, 0.36, 0.3], [-0.8, 1.74, 0.36, 0.3], [0.8, -1.86, 0.36, 0.38], [-0.8, -1.86, 0.36, 0.38]];
  W.forEach(([x, z, r, w], k) => {
    const pivot = new THREE.Group(); pivot.position.set(x, r, z); root.add(pivot);
    const wheel = new THREE.Group(); pivot.add(wheel);
    const radial = lod === 'high' ? 32 : 14;
    const tyre = add(new THREE.CylinderGeometry(r, r, w, radial, 1, true).rotateZ(Math.PI / 2), tyreMat, [0, 0, 0], wheel);
    tyre.castShadow = true;
    for (const sx of [-1, 1]) {
      const disc = add(new THREE.CircleGeometry(r, radial).rotateY(sx * Math.PI / 2), side, [sx * w / 2, 0, 0], wheel);
      disc.castShadow = false;
    }
    add(new THREE.CylinderGeometry(r * 0.55, r * 0.55, w + 0.01, 16).rotateZ(Math.PI / 2), rimMat, [0, 0, 0], wheel).castShadow = false;
    // copricerchio (2026)
    add(new THREE.CircleGeometry(r * 0.54, 16).rotateY(Math.sign(x) * Math.PI / 2), carbon, [Math.sign(x) * (w / 2 + 0.006), 0, 0], wheel);
    wheels.push(wheel);
    if (k < 2) steer.push(pivot);
    // bracci
    const inner = new THREE.Vector3(Math.sign(x) * 0.25, 0.45, z), outer = new THREE.Vector3(x - Math.sign(x) * w / 2, r, z);
    for (const dy of [-0.08, 0.1]) {
      const a = inner.clone().setY(inner.y + dy), b = outer.clone().setY(outer.y + dy);
      const len = a.distanceTo(b);
      const arm = add(new THREE.CylinderGeometry(0.018, 0.018, len, 6), carbon, [(a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2], root);
      arm.lookAt(b); arm.rotateX(Math.PI / 2);
    }
  });

  const driverEye = new THREE.Object3D(); driverEye.position.set(0, 1.02, 0.12); body.add(driverEye);
  const tcam = new THREE.Object3D(); tcam.position.set(0, 1.28, -0.25); body.add(tcam);
  return { root, body, wheels, steer, drsFlap: flapPivot, rearLight, wingTips: tips, driverEye, tcam };
}

// ---------------------------------------------------------------------------
// Modelli GLB scaricati (assets/models/cars/<team>_{hi,lo}.glb)
// ---------------------------------------------------------------------------

const AXLE_F = 1.74, AXLE_R = -1.86;   // come la fisica (CarSpec a, b)

/** ridipinge un modello generico con i colori della squadra (materiali più estesi = carrozzeria) */
function repaint(root: THREE.Object3D, team: Team) {
  const area = new Map<THREE.Material, number>();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || /^wheel_/.test(m.name)) return;
    const g = m.geometry; g.computeBoundingBox();
    const s = g.boundingBox!.getSize(new THREE.Vector3());
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    for (const mt of mats) area.set(mt, (area.get(mt) ?? 0) + s.x * s.z + s.y * s.z);
  });
  const sorted = [...area.entries()].sort((a, b) => b[1] - a[1]).map(([m]) => m as THREE.MeshStandardMaterial);
  const cols = [team.colors.primary, team.colors.secondary];
  sorted.slice(0, 2).forEach((m, k) => { m.map = null; m.color.set(cols[k]); m.metalness = 0.2; m.roughness = 0.35; m.needsUpdate = true; });
}

export async function createCarVisual(team: Team, driver: Driver, lod: 'high' | 'low'): Promise<CarParts> {
  const man = await loadManifest();
  const entry = man.cars[team.id] ?? man.cars.generic;
  const gltf = await tryGLB(entry ? (lod === 'high' ? entry.hi : entry.lo) : undefined);
  if (!gltf) return buildProceduralCar(team, driver, lod);

  const model = gltf.scene.clone(true);
  // materiali propri per ogni vettura (le livree ridipinte non devono contagiare le altre)
  if (!man.cars[team.id]) {
    model.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.material = Array.isArray(m.material) ? m.material.map((x) => x.clone()) : m.material.clone(); });
    repaint(model, team);
  }
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  body.add(model);
  model.updateMatrixWorld(true);

  // ruote: raggruppa i pezzi wheel_XX in un perno per angolo
  const corners: Record<string, THREE.Object3D[]> = { FL: [], FR: [], RL: [], RR: [] };
  model.traverse((o) => { const m = /^wheel_(FL|FR|RL|RR)/.exec(o.name); if (m && (o as THREE.Mesh).isMesh !== undefined && o.parent && !/^wheel_/.test(o.parent.name)) corners[m[1]].push(o); });
  const wheels: THREE.Object3D[] = [], steer: THREE.Object3D[] = [];
  let zf = AXLE_F, zr = AXLE_R, nf = 0, nr = 0;
  for (const k of ['FL', 'FR', 'RL', 'RR'] as const) {
    const parts = corners[k];
    if (!parts.length) continue;
    const c = new THREE.Vector3();
    parts.forEach((p) => c.add(p.getWorldPosition(new THREE.Vector3())));
    c.divideScalar(parts.length);
    if (k[0] === 'F') { zf = (zf * nf + c.z) / (nf + 1); nf++; } else { zr = (zr * nr + c.z) / (nr + 1); nr++; }
    const pivot = new THREE.Group(); pivot.position.copy(c);
    const spin = new THREE.Group(); pivot.add(spin);
    model.add(pivot);
    for (const p of parts) spin.attach(p);
    wheels.push(spin);
    if (k[0] === 'F') steer.push(pivot);
  }
  // allinea gli assi del modello a quelli della fisica
  const shift = (AXLE_F + AXLE_R) / 2 - (nf && nr ? (zf + zr) / 2 : 0);
  model.position.z += shift;

  const shadows = lod === 'high';
  model.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.castShadow = true;
    m.receiveShadow = shadows;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    for (const mt of mats as THREE.MeshStandardMaterial[]) {
      if (mt.map) mt.map.anisotropy = 8;
      mt.envMapIntensity = 1.0;
    }
  });

  const box = new THREE.Box3().setFromObject(model);
  const len = box.max.z - box.min.z;
  const tips = [-1, 1].map((sx) => { const o = new THREE.Object3D(); o.position.set(sx * 0.5, box.max.y - 0.1, box.min.z + 0.15); body.add(o); return o; });
  const driverEye = new THREE.Object3D(); driverEye.position.set(0, 0.92, box.min.z + len * 0.47); body.add(driverEye);
  const tcam = new THREE.Object3D(); tcam.position.set(0, 1.22, box.min.z + len * 0.4); body.add(tcam);
  // luce posteriore (lampeggia in recupero di energia)
  const rearLight = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.07, 0.03), new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff1010, emissiveIntensity: 0.3 }));
  rearLight.position.set(0, box.min.y + 0.42, box.min.z + 0.12);
  body.add(rearLight);
  return { root, body, wheels, steer, drsFlap: null, rearLight, wingTips: tips, driverEye, tcam };
}
