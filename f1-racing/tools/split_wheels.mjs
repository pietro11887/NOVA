// modello con le ruote fuse nella carrozzeria: si portano tutte le coordinate nel mondo, si trovano i 4 centri ruota
// dalle gomme (materiale TYRE) e si spostano i triangoli dentro ogni cerchio in primitive con materiale "RIM_<nome>"
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { flatten, transformMesh } from '@gltf-transform/functions';
const [src, out, tyreName, rimR = '0.72'] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS); const doc = await io.read(src); const root = doc.getRoot();
await doc.transform(flatten());
for (const n of root.listNodes()) { const m = n.getMesh(); if (!m) continue; const M = n.getWorldMatrix(); transformMesh(m, M); }
for (const n of root.listNodes()) { n.setTranslation([0,0,0]).setRotation([0,0,0,1]).setScale([1,1,1]); }
// gomme: centri dei 4 quadranti
const Q = {}; const v = [];
for (const m of root.listMeshes()) for (const p of m.listPrimitives()) { if (p.getMaterial()?.getName() !== tyreName) continue;
  const a = p.getAttribute('POSITION'); for (let i = 0; i < a.getCount(); i++) { a.getElement(i, v); const k = (v[0] > 0 ? 'R' : 'L') + (v[2] > 0 ? 'F' : 'B');
    const q = Q[k] || (Q[k] = { min: [1e9,1e9,1e9], max: [-1e9,-1e9,-1e9] }); for (let j = 0; j < 3; j++) { q.min[j] = Math.min(q.min[j], v[j]); q.max[j] = Math.max(q.max[j], v[j]); } } }
const W = Object.entries(Q).map(([k, q]) => ({ k, cx: (q.min[0]+q.max[0])/2, cy: (q.min[1]+q.max[1])/2, cz: (q.min[2]+q.max[2])/2, r: (q.max[1]-q.min[1])/2, x0: Math.min(Math.abs(q.min[0]), Math.abs(q.max[0])), x1: Math.max(Math.abs(q.min[0]), Math.abs(q.max[0])) }));
for (const w of W) console.log(w.k, 'centro', w.cx.toFixed(1), w.cy.toFixed(1), w.cz.toFixed(1), 'r', w.r.toFixed(1), '|x|', w.x0.toFixed(1), w.x1.toFixed(1));
const inWheel = c => W.find(w => Math.abs(c[0]) > w.x0 - 1.5 && Math.abs(c[0]) < w.x1 + 0.5 && Math.sign(c[0]) === Math.sign(w.cx) && Math.hypot(c[1] - w.cy, c[2] - w.cz) < w.r * +rimR);
const rimMat = {}; let moved = 0;
for (const m of root.listMeshes()) for (const p of [...m.listPrimitives()]) { const mat = p.getMaterial(); if (!mat || mat.getName() === tyreName) continue;
  const a = p.getAttribute('POSITION'), ixA = p.getIndices(); if (!ixA) continue; const ix = ixA.getArray();
  const keep = [], take = []; const c = [0,0,0], t = [];
  for (let i = 0; i < ix.length; i += 3) { let all = true; for (let k = 0; k < 3; k++) { a.getElement(ix[i+k], t); if (!inWheel(t)) { all = false; break; } }
    (all ? take : keep).push(ix[i], ix[i+1], ix[i+2]); }
  if (!take.length) continue; moved += take.length / 3;
  const rm = rimMat[mat.getName()] || (rimMat[mat.getName()] = mat.clone().setName('RIM_' + mat.getName()).setRoughnessFactor(Math.min(1, mat.getRoughnessFactor() * 0.97)));   // (un po' diverso: se no dedup lo riunisce al materiale della carrozzeria)
  const np = p.clone(); np.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(take)).setBuffer(ixA.getBuffer())).setMaterial(rm); m.addPrimitive(np);
  p.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(keep)).setBuffer(ixA.getBuffer()));
}
console.log('triangoli spostati nei cerchi', moved, 'materiali', Object.keys(rimMat).join(','));
await io.write(out, doc);
