// Moto da Sketchfab per il gioco (categoria MotoGP).
// Terra a y=0, centro tra gli assi a z=0 (muso verso +Z, come le auto prima della rotazione del gioco),
// le due ruote in nodi a sé (WHEEL_F, WHEEL_R) con l'origine sull'asse, così possono girare;
// via il cavalletto da box, materiale della livrea chiamato PAINT, texture e poligoni ridotti.
// Uso: node tools/build_moto.mjs <id> <ingresso.glb> <uscita.glb> [mid]
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { flatten, clearNodeTransform, dedup, prune, weld, simplify, join } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
const [id, src, out, mode] = process.argv.slice(2);
const LOW = mode === 'mid';
// assi (y, z del file), raggio, mezza larghezza della ruota (gomma + cerchio + disco)
const CFG = {
  // Ducati Desmosedici GP Ducati Lenovo Team (KennyVertex, CC BY 4.0)
  ducati: { drop: /^Part10_Mat$/, paint: /^Part1_Mat$/, front: [0.295, 0.72, 0.30, 0.075], rear: [0.335, -0.745, 0.335, 0.115],
    wheelMat: /^Part(4|5|6|8|9)_Mat$/, ratio: [0.55, 0.1], error: [0.0008, 0.008], tex: [1024, 512] },
};
const C = CFG[id];
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(src);
const root = doc.getRoot();
await doc.transform(flatten());
for (const n of root.listNodes()) if (n.getMesh()) clearNodeTransform(n);
// via il cavalletto
for (const n of root.listNodes()) { const m = n.getMesh(); if (m && m.listPrimitives().some(p => C.drop.test(p.getMaterial()?.getName() || ''))) n.dispose(); }
for (const m of root.listMaterials()) if (C.paint.test(m.getName())) m.setName('PAINT');
// centro tra gli assi
const zc = (C.front[1] + C.rear[1]) / 2;
const scene = root.listScenes()[0];
const wheelNode = { F: doc.createNode('WHEEL_F').setTranslation([0, C.front[0], C.front[1] - zc]), R: doc.createNode('WHEEL_R').setTranslation([0, C.rear[0], C.rear[1] - zc]) };
scene.addChild(wheelNode.F); scene.addChild(wheelNode.R);
const inWheel = (x, y, z, mat) => {
  if (!C.wheelMat.test(mat)) return null;
  for (const [k, w] of [['F', C.front], ['R', C.rear]]) if (Math.abs(x) < w[3] && Math.hypot(y - w[0], z - w[1]) < w[2] + 0.012) return k;
  return null;
};
// separa i triangoli delle ruote (centro del triangolo dentro il cilindro della ruota)
for (const n of root.listNodes().filter(n => n.getMesh())) {
  const mesh = n.getMesh();
  for (const prim of mesh.listPrimitives()) {
    const P = prim.getAttribute('POSITION'), I = prim.getIndices();
    const idx = I ? Array.from(I.getArray()) : [...Array(P.getCount()).keys()];
    const mn = prim.getMaterial()?.getName() || '';
    const sets = { B: [], F: [], R: [] }, a = [0, 0, 0], b = [0, 0, 0], c = [0, 0, 0];
    for (let t = 0; t < idx.length; t += 3) {
      P.getElement(idx[t], a); P.getElement(idx[t + 1], b); P.getElement(idx[t + 2], c);
      const k = inWheel((a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3, mn) || 'B';
      sets[k].push(idx[t], idx[t + 1], idx[t + 2]);
    }
    for (const k of ['F', 'R']) if (sets[k].length) {
      // copia della primitiva con i soli triangoli della ruota, spostata sull'asse
      const w = k === 'F' ? C.front : C.rear;
      const np = doc.createPrimitive().setMaterial(prim.getMaterial()).setMode(prim.getMode());
      const used = [...new Set(sets[k])], remap = new Map(used.map((v, i) => [v, i]));
      for (const sem of prim.listSemantics()) {
        const A = prim.getAttribute(sem), sz = A.getElementSize(), arr = new (A.getArray().constructor)(used.length * sz), e = [];
        used.forEach((v, i) => { A.getElement(v, e); if (sem === 'POSITION') { e[1] -= w[0]; e[2] -= w[1]; } for (let q = 0; q < sz; q++) arr[i * sz + q] = e[q]; });
        np.setAttribute(sem, doc.createAccessor().setType(A.getType()).setArray(arr).setNormalized(A.getNormalized()).setBuffer(A.getBuffer()));
      }
      np.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(sets[k].map(v => remap.get(v)))).setBuffer(I ? I.getBuffer() : P.getBuffer()));
      const wm = doc.createMesh('W' + k + '_' + mesh.getName()).addPrimitive(np);
      wheelNode[k].addChild(doc.createNode('W' + k + '_' + n.getName()).setMesh(wm));
    }
    if (sets.F.length || sets.R.length) {
      if (!sets.B.length) { mesh.removePrimitive(prim); continue; }
      prim.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(sets.B)).setBuffer(P.getBuffer()));
    }
  }
  // carrozzeria: centro tra gli assi
  for (const prim of mesh.listPrimitives()) {
    const P = prim.getAttribute('POSITION');
    if (P.getName() === 'moved') continue;
    const arr = P.getArray().slice(); for (let i = 2; i < arr.length; i += 3) arr[i] -= zc;
    P.setArray(arr).setName('moved');
  }
}
await doc.transform(dedup(), prune(), weld({ tolerance: 0.0001 }),
  simplify({ simplifier: MeshoptSimplifier, ratio: C.ratio[LOW ? 1 : 0], error: C.error[LOW ? 1 : 0], lockBorder: false }), prune());
// texture ridotte (webp)
const tex = C.tex[LOW ? 1 : 0];
for (const t of root.listTextures()) {
  const img = t.getImage(); if (!img) continue;
  const meta = await sharp(img).metadata(), s = Math.min(tex, meta.width || tex);
  t.setImage(await sharp(img).resize(s, Math.round(s * (meta.height / meta.width))).webp({ quality: 88 }).toBuffer()).setMimeType('image/webp');
}
root.listExtensionsUsed().forEach(e => { if (e.extensionName === 'KHR_materials_transmission') e.dispose(); });
doc.createExtension(ALL_EXTENSIONS.find(E => E.EXTENSION_NAME === 'EXT_texture_webp')).setRequired(true);
for (const m of root.listMaterials()) { m.setMetallicRoughnessTexture(null); m.setOcclusionTexture(null); m.setEmissiveTexture(null); }
await doc.transform(prune());
await io.write(out, doc);
let tri = 0; for (const m of root.listMeshes()) for (const p of m.listPrimitives()) tri += p.getIndices().getCount() / 3;
console.log(out, 'triangoli', tri | 0);
