// Ottimizzazione dei modelli con gltf-transform: pulizia, scala e orientamento normalizzati
// (1 unità = 1 metro, muso verso +Z, a terra in y = 0), ruote separate, semplificazione,
// texture WebP ridimensionate, compressione Meshopt.
import { NodeIO, Logger } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import {
  dedup, prune, weld, simplify, textureCompress, meshopt, flatten, join, clearNodeTransform, transformMesh,
} from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import draco3d from 'draco3dgltf';
import sharp from 'sharp';

let io;
async function getIO() {
  if (io) return io;
  await MeshoptEncoder.ready; await MeshoptDecoder.ready; await MeshoptSimplifier.ready;
  io = new NodeIO().setLogger(new Logger(Logger.Verbosity.ERROR)).registerExtensions(ALL_EXTENSIONS).registerDependencies({
    'draco3d.decoder': await draco3d.createDecoderModule(),
    'meshopt.decoder': MeshoptDecoder,
    'meshopt.encoder': MeshoptEncoder,
  });
  return io;
}

const JUNK = /mechanic|umbrella|laptop|camera(?!_)|person|human|crew|woman|\bman\b|tripod|stand(?!ard)|floor|ground|backdrop|shadow|platform|podium|turntable|plane\d*$|studio|background/i;
const JUNK_MAT = /meccanico|umbrella|laptop|tvcam|DriverSuit\d|Gloves\d|DRIVER_Face\d|mechanic/i;
const WHEELISH = /tyre|tire|wheel|rim|hub|disc|brake|rueda|ruota|felge|reifen|gomma/i;

function forEachPosition(doc, fn) {
  for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) {
    const pos = prim.getAttribute('POSITION');
    if (!pos) continue;
    const v = [0, 0, 0];
    for (let i = 0; i < pos.getCount(); i++) { pos.getElement(i, v); fn(v, prim, mesh); }
  }
}

function bounds(doc, filter = () => true) {
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  forEachPosition(doc, (v, p, m) => {
    if (!filter(m)) return;
    for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], v[k]); mx[k] = Math.max(mx[k], v[k]); }
  });
  return { mn, mx, size: mx.map((x, k) => x - mn[k]), center: mx.map((x, k) => (x + mn[k]) / 2) };
}

function meshBounds(mesh) {
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  const v = [0, 0, 0];
  for (const prim of mesh.listPrimitives()) {
    const pos = prim.getAttribute('POSITION');
    if (!pos) continue;
    for (let i = 0; i < pos.getCount(); i++) { pos.getElement(i, v); for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], v[k]); mx[k] = Math.max(mx[k], v[k]); } }
  }
  return { mn, mx, size: mx.map((x, k) => x - mn[k]) };
}

function triangles(doc) {
  let t = 0;
  for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) {
    const idx = p.getIndices();
    t += idx ? idx.getCount() / 3 : (p.getAttribute('POSITION')?.getCount() ?? 0) / 3;
  }
  return Math.round(t);
}

/** matrice colonna-maggiore: rotazione attorno a Y, scala uniforme, traslazione */
function trs(theta, s, t) {
  const c = Math.cos(theta), sn = Math.sin(theta);
  return [s * c, 0, -s * sn, 0, 0, s, 0, 0, s * sn, 0, s * c, 0, t[0], t[1], t[2], 1];
}

/** porta tutta la geometria nello spazio mondo (nodi senza trasformazioni, mesh non condivise) */
async function bake(doc) {
  await doc.transform(flatten());
  for (const node of doc.getRoot().listNodes()) {
    const m = node.getMesh();
    if (!m) continue;
    // mesh condivise: ogni nodo prende la sua copia
    if (m.listParents().filter((p) => p.propertyType === 'Node').length > 1) node.setMesh(m.clone());
    clearNodeTransform(node);
  }
}

/** Divide in quattro (per quadrante) le primitive delle ruote, con il perno al centro di ogni ruota. */
function splitWheels(doc, scene) {
  const root = doc.getRoot();
  const corners = { FL: [1, 1], FR: [-1, 1], RL: [1, -1], RR: [-1, -1] };
  let split = 0;
  for (const node of root.listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const isWheel = WHEELISH.test(mesh.getName()) || WHEELISH.test(node.getName()) || mesh.listPrimitives().some((p) => WHEELISH.test(p.getMaterial()?.getName() ?? ''));
    if (!isWheel) continue;
    const b = meshBounds(mesh);
    if (b.mx[1] > 1.0) continue;
    // una sola ruota: basta spostare il perno al suo centro
    if (b.size[0] < 0.7 && b.size[2] < 1.0) {
      const ctr = b.mn.map((v, q) => (v + b.mx[q]) / 2);
      if (Math.abs(ctr[0]) < 0.4 || Math.abs(ctr[2]) < 0.8) continue;
      const k = (ctr[2] > 0 ? 'F' : 'R') + (ctr[0] > 0 ? 'L' : 'R');
      transformMesh(mesh, trs(0, 1, [-ctr[0], -ctr[1], -ctr[2]]));
      mesh.setName(`wheel_${k}`);
      node.setName(`wheel_${k}_${split++}`).setTranslation(ctr);
      continue;
    }
    // deve occupare tutta la carreggiata (quattro ruote)
    if (b.size[0] < 1.2 || b.size[2] < 2) continue;
    for (const prim of mesh.listPrimitives()) {
      if (!WHEELISH.test(prim.getMaterial()?.getName() ?? '') && !WHEELISH.test(mesh.getName()) && !WHEELISH.test(node.getName())) continue;
      const pos = prim.getAttribute('POSITION'), idx = prim.getIndices();
      if (!pos || !idx) continue;
      const groups = { FL: [], FR: [], RL: [], RR: [] };
      const a = [0, 0, 0], bb = [0, 0, 0], c = [0, 0, 0];
      for (let i = 0; i < idx.getCount(); i += 3) {
        const i0 = idx.getScalar(i), i1 = idx.getScalar(i + 1), i2 = idx.getScalar(i + 2);
        pos.getElement(i0, a); pos.getElement(i1, bb); pos.getElement(i2, c);
        const x = a[0] + bb[0] + c[0], z = a[2] + bb[2] + c[2];
        groups[(z > 0 ? 'F' : 'R') + (x > 0 ? 'L' : 'R')].push(i0, i1, i2);
      }
      for (const [k, tri] of Object.entries(groups)) {
        if (!tri.length) continue;
        // centro della ruota
        const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
        for (const i of tri) { pos.getElement(i, a); for (let q = 0; q < 3; q++) { mn[q] = Math.min(mn[q], a[q]); mx[q] = Math.max(mx[q], a[q]); } }
        const ctr = mn.map((v, q) => (v + mx[q]) / 2);
        if (Math.sign(ctr[0]) !== corners[k][0] || Math.sign(ctr[2]) !== corners[k][1]) continue;
        const np = prim.clone();
        np.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(tri)).setBuffer(idx.getBuffer()));
        const nm = doc.createMesh(`wheel_${k}`).addPrimitive(np);
        transformMesh(nm, trs(0, 1, [-ctr[0], -ctr[1], -ctr[2]]));
        const wn = doc.createNode(`wheel_${k}_${split++}`).setMesh(nm).setTranslation(ctr);
        scene.addChild(wn);
      }
      mesh.removePrimitive(prim);
    }
    if (!mesh.listPrimitives().length) node.dispose();
  }
  return split;
}

/**
 * kind 'car': larghezza 1.9 m, muso verso +Z (l'estremità con l'ala più alta è il retro), ruote separate.
 * kind 'prop': scala da size {length|width|height}.
 */
export async function optimizeModel(input, output, opts) {
  const io = await getIO();
  const doc = await io.read(input);
  const root = doc.getRoot();
  const scene = root.getDefaultScene() ?? root.listScenes()[0];
  const log = [];

  // 1) via oggetti estranei (meccanici, ombrelli, pedane, piani di appoggio)
  for (const n of root.listNodes()) if (JUNK.test(n.getName()) || (n.getMesh() && JUNK.test(n.getMesh().getName()))) { log.push(`rimosso ${n.getName()}`); n.dispose(); }
  for (const m of root.listMeshes()) for (const p of m.listPrimitives()) {
    if (JUNK_MAT.test(p.getMaterial()?.getName() ?? '')) { m.removePrimitive(p); log.push(`rimossa parte ${p.getMaterial()?.getName()}`); }
  }
  await doc.transform(prune());
  await bake(doc);
  const all = bounds(doc);
  const maxDim = Math.max(...all.size);
  for (const n of root.listNodes()) {
    const m = n.getMesh();
    if (!m) continue;
    const b = meshBounds(m);
    const flat = b.size[1] < maxDim * 0.012 && b.size[0] * b.size[2] > all.size[0] * all.size[2] * 0.4;
    if (flat) { log.push(`rimosso piano ${n.getName()}`); n.dispose(); }
  }
  // mesh molto lontane dal gruppo principale (oggetti di scena)
  if (opts.kind === 'car') {
    const b0 = bounds(doc);
    for (const n of root.listNodes()) {
      const m = n.getMesh();
      if (!m) continue;
      const b = meshBounds(m);
      const c = b.mn.map((v, k) => (v + b.mx[k]) / 2);
      const far = Math.hypot(c[0] - b0.center[0], c[2] - b0.center[2]) > Math.max(b0.size[0], b0.size[2]) * 0.45 && Math.max(...b.size) < Math.max(...b0.size) * 0.4;
      if (far) { log.push(`rimosso lontano ${n.getName()}`); n.dispose(); }
    }
  }
  await doc.transform(prune());

  // 2) orientamento e scala
  let b = bounds(doc);
  let theta = 0, s = 1;
  if (opts.kind === 'car' || opts.orient === 'car') {
    if (b.size[0] > b.size[2]) theta = Math.PI / 2;            // asse lungo su Z
    const M = trs(theta, 1, [0, 0, 0]);
    for (const m of root.listMeshes()) transformMesh(m, M);
    b = bounds(doc);
    // retro = estremità più alta (ala posteriore / lunotto)
    const len = b.size[2];
    let hiF = -Infinity, hiR = -Infinity;
    forEachPosition(doc, (v) => {
      if (v[2] > b.mx[2] - len * 0.2) hiF = Math.max(hiF, v[1]);
      if (v[2] < b.mn[2] + len * 0.2) hiR = Math.max(hiR, v[1]);
    });
    const flip = opts.kind === 'car' ? hiF > hiR : (opts.frontHigher ?? false);
    if (flip) for (const m of root.listMeshes()) transformMesh(m, trs(Math.PI, 1, [0, 0, 0]));
    b = bounds(doc);
    s = opts.kind === 'car' ? Math.sqrt((1.9 / b.size[0]) * (5.3 / b.size[2])) : opts.size?.length ? opts.size.length / b.size[2] : 1;
  } else if (opts.size) {
    if (opts.size.height) s = opts.size.height / b.size[1];
    else if (opts.size.width) s = opts.size.width / Math.max(b.size[0], b.size[2]);
    else if (opts.size.length) s = opts.size.length / Math.max(b.size[0], b.size[2]);
  }
  const t = [-b.center[0] * s, -b.mn[1] * s, -b.center[2] * s];
  for (const m of root.listMeshes()) transformMesh(m, trs(0, s, t));
  b = bounds(doc);
  log.push(`dimensioni ${b.size.map((v) => v.toFixed(2)).join(' x ')} m`);

  // 3) ruote separate (auto)
  if (opts.kind === 'car' || opts.orient === 'car') {
    const nw = splitWheels(doc, scene);
    log.push(`ruote separate: ${nw} pezzi`);
  }

  // 4) pulizia, semplificazione, texture
  await doc.transform(dedup(), prune(), weld());
  const before = triangles(doc);
  if (opts.tris && before > opts.tris) {
    // errore ammesso crescente finché non si rientra nel budget
    for (const error of [0.001, 0.003, 0.008, 0.02, 0.05]) {
      const ratio = Math.max(0.05, opts.tris / triangles(doc));
      await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio, error, lockBorder: false }));
      if (triangles(doc) <= opts.tris * 1.1) break;
    }
    // modelli con i vertici divisi su ogni cucitura: semplificazione "sloppy" (solo posizioni)
    const now = triangles(doc);
    if (now > opts.tris * 1.25) {
      const ratio = opts.tris / now;
      for (const mesh of root.listMeshes()) for (const prim of mesh.listPrimitives()) {
        const idx = prim.getIndices(), pos = prim.getAttribute('POSITION');
        if (!idx || !pos || idx.getCount() < 300) continue;
        const P = new Float32Array(pos.getCount() * 3), v = [0, 0, 0];
        for (let i = 0; i < pos.getCount(); i++) { pos.getElement(i, v); P.set(v, i * 3); }
        const I = new Uint32Array(idx.getArray());
        const target = Math.max(3, Math.floor((I.length * ratio) / 3) * 3);
        const [out] = MeshoptSimplifier.simplifySloppy(I, P, 3, null, target, 0.05);
        if (out.length >= 3) idx.setArray(out.length > 65535 ? out : new Uint32Array(out));
      }
      await doc.transform(prune());
      log.push('semplificazione sloppy');
    }
  }
  if (opts.join) {
    // varianti leggere: unisci tutto tranne le ruote (meno draw call)
    for (const n of root.listNodes()) if (!/^wheel_/.test(n.getName())) { n.setName(''); n.getMesh()?.setName(''); }
    await doc.transform(flatten(), join({ keepNamed: true }));
  }
  await doc.transform(
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [opts.texSize ?? 1024, opts.texSize ?? 1024], quality: 88 }),
    dedup(), prune(),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
  );
  const after = triangles(doc);
  await io.write(output, doc);
  log.push(`triangoli ${before} -> ${after}`);
  return { log, tris: after, size: b.size };
}
