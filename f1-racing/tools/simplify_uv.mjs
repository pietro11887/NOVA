// riduzione dei triangoli che tiene conto delle coordinate della livrea (UV), anche attraverso le cuciture (Permissive)
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptSimplifier as S } from 'meshoptimizer'; await S.ready;
const [src, out, ratio, err = '0.004', uvw = '0.5'] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS); const doc = await io.read(src);
let a0 = 0, a1 = 0;
for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) {
  const ix = p.getIndices(); const I = new Uint32Array(ix.getArray()); a0 += I.length / 3;
  if (/Material\.003/.test(p.getMaterial()?.getName() || '')) { a1 += I.length / 3; continue; }     // gomme: già leggere
  const P = new Float32Array(p.getAttribute('POSITION').getArray()), uv = p.getAttribute('TEXCOORD_0');
  const target = Math.max(3, Math.floor(I.length * +ratio / 3) * 3);
  const [r] = uv ? S.simplifyWithAttributes(I, P, 3, new Float32Array(uv.getArray()), 2, [+uvw, +uvw], null, target, +err, ['Permissive'])
                 : S.simplify(I, P, 3, target, +err, ['Permissive']);
  a1 += r.length / 3; ix.setArray(new Uint32Array(r));
}
console.log('triangoli', a0, '→', a1);
await io.write(out, doc);
