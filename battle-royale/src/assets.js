// Caricamento dei modelli (Sketchfab, vedi assets/CREDITS.md) e preparazione dei modelli base
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { fetchBin } from './util.js';

const FILES = ['soldier', 'm4', 'mp5', 'r870', 'l118', 'g17', 'chest', 'medkit', 'container', 'shanty', 'trees', 'grass', 'rocks2', 'jeep', 'boat'];

export async function loadAssets(onProgress) {
  const loader = new GLTFLoader();
  const out = {};
  let done = 0;
  await Promise.all(FILES.map(async f => {
    const buf = await fetchBin(`assets/${f}.glb`, '?v=2');
    out[f] = await loader.parseAsync(buf, 'assets/');
    done++; onProgress && onProgress(done / FILES.length, f);
  }));
  return prepare(out);
}

function prepare(g) {
  const A = { gltf: g };

  // --- soldato ---
  const sol = g.soldier.scene;
  sol.updateMatrixWorld(true);
  const mixer = new THREE.AnimationMixer(sol);
  const idle = g.soldier.animations.find(a => a.name === 'idle simple');
  mixer.clipAction(idle).play(); mixer.update(0.01); sol.updateMatrixWorld(true);
  sol.traverse(o => { if (o.isSkinnedMesh) { o.skeleton.update(); } });
  // altezza dalla testa (osso HeadTop_End) rispetto ai piedi
  let head = null, foot = null;
  sol.traverse(o => { if (/HeadTop_End/.test(o.name)) head = o; if (/LeftToe_End|LeftToeBase/.test(o.name) && !foot) foot = o; });
  const hp = new THREE.Vector3(), fp = new THREE.Vector3();
  head.getWorldPosition(hp); foot.getWorldPosition(fp);
  A.soldierScale = 1.78 / (hp.y - Math.min(fp.y, 0));
  mixer.stopAllAction(); mixer.uncacheRoot(sol);
  A.soldier = sol;
  A.clips = {};
  for (const c of g.soldier.animations) A.clips[c.name] = c;

  // --- armi: modelli già orientati (canna verso -Z, origine all'impugnatura) ---
  A.weapons = {};
  for (const k of ['m4', 'mp5', 'r870', 'l118', 'g17']) {
    const s = g[k].scene;
    s.traverse(o => { if (o.isMesh) { o.castShadow = true; o.material.side = THREE.FrontSide; if (o.material.metalness > 0.6) o.material.metalness = 0.6; } });
    A.weapons[k] = s;
  }

  // --- oggetti ---
  A.chest = normalize(g.chest.scene, 0.8, 'height');
  A.medkit = normalize(g.medkit.scene, 0.55, 'max');
  A.container = g.container.scene;
  A.shanty = g.shanty.scene;

  // --- alberi, cespugli, rocce dal pacchetto ---
  A.trees = []; A.bushes = []; A.rocks = [];
  const pack = g.trees.scene; pack.updateMatrixWorld(true);
  const roots = [];
  pack.traverse(o => {
    const m = /^Background_Tree_Atlas(\d{3})?$/.exec(o.name);
    if (m) roots.push({ o, kind: (m[1] && +m[1] >= 8) ? 'bush' : 'tree' });
    else if (/^Rocks(\d{3})?$/.test(o.name)) roots.push({ o, kind: 'rock' });
  });
  for (const { o, kind } of roots) {
    const v = bakeVariant(o);
    if (!v) continue;
    (kind === 'tree' ? A.trees : kind === 'bush' ? A.bushes : A.rocks).push(v);
  }
  // --- erba e massi stilizzati: ogni nodo e' una variante ---
  A.grass = variantsOf(g.grass.scene, /^grasspatch/);
  A.boulders = variantsOf(g.rocks2.scene, /^SM_Rocks_/);
  // --- veicoli: davanti verso +Z ---
  A.jeep = normalize(g.jeep.scene, 3.98, 'max');
  A.boat = normalize(g.boat.scene, 4.6, 'max');
  // senza mappa d'ambiente il metallo pieno risulta nero
  for (const v of [A.jeep, A.boat]) v.traverse(o => { if (o.isMesh) { o.material.metalness = Math.min(o.material.metalness, 0.15); o.material.roughness = Math.max(o.material.roughness, 0.6); } });
  return A;
}

function variantsOf(scene, re) {
  scene.updateMatrixWorld(true);
  const out = [];
  scene.traverse(o => { if (re.test(o.name) && !out.some(v => v.src === o)) { const v = bakeVariant(o); if (v) { v.src = o; out.push(v); } } });
  // un nodo trovato dentro un altro trovato: tieni solo i piu' esterni
  return out.filter(v => !out.some(w => w !== v && isAncestor(w.src, v.src)));
}
function isAncestor(a, b) { for (let p = b.parent; p; p = p.parent) if (p === a) return true; return false; }

// Scala e appoggia a terra un modello (origine al centro della base)
function normalize(obj, size, mode) {
  obj.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(obj), s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
  const k = size / (mode === 'height' ? s.y : Math.max(s.x, s.y, s.z));
  const g = new THREE.Group();
  obj.position.set(-c.x, -b.min.y, -c.z);
  g.add(obj); g.scale.setScalar(k);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  const w = new THREE.Group(); w.add(g);
  return w;
}

// Variante di albero/roccia: geometrie in coordinate locali, base a y=0, altezza 1
function bakeVariant(root) {
  const meshes = [];
  root.traverse(o => { if (o.isMesh) meshes.push(o); });
  if (!meshes.length) return null;
  const b = new THREE.Box3();
  for (const m of meshes) b.expandByObject(m);
  const s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
  const k = 1 / s.y;
  const M = new THREE.Matrix4().makeScale(k, k, k).multiply(new THREE.Matrix4().makeTranslation(-c.x, -b.min.y, -c.z));
  const parts = meshes.map(m => {
    const geo = m.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(M, m.matrixWorld));
    geo.computeBoundingSphere();
    const mat = m.material;
    if (mat.map) mat.map.anisotropy = 4;
    if (mat.transparent || mat.alphaTest > 0) { mat.transparent = false; mat.alphaTest = 0.5; mat.side = THREE.DoubleSide; }
    return { geo, mat };
  });
  return { parts, width: Math.max(s.x, s.z) * k };
}

// Clone animabile del soldato
export function cloneSoldier(A) {
  const root = SkeletonUtils.clone(A.soldier);
  root.scale.setScalar(A.soldierScale);
  let hand = null, mesh = null, head = null;
  root.traverse(o => {
    if (o.isSkinnedMesh) { mesh = o; o.castShadow = true; o.frustumCulled = false; }
    if (/RightHand(_\d+)?$/.test(o.name) && !/Thumb|Index|Middle|Ring|Pinky/.test(o.name)) hand = o;
    if (/mixamorigHead(_\d+)?$/.test(o.name)) head = o;
  });
  return { root, hand, mesh, head };
}
