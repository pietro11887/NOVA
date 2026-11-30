import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read('rally/fiorino.glb'), root = doc.getRoot(), scene = root.getDefaultScene() || root.listScenes()[0];
// via il pezzetto a -2 m
// via il pezzetto a -2 m, i pezzi doppi della mod (paraurti, fendinebbia, mascherina in due versioni sovrapposte) la scritta cromata dietro (107 mila triangoli) e l'orsetto appeso davanti
for (const n of root.listNodes()) if (['Object_264', 'Object_348', 'Object_368', 'Object_371', 'Object_365', 'Object_366', 'Object_369', 'Object_370', 'Object_372', 'Object_373', 'Object_376', 'Object_377', 'Object_378', 'Object_379'].includes(n.getName())) n.setMesh(null);
// gomma 205/65 R15: raggio esterno 0.317, cerchio 0.19 di raggio di calettamento; larghezza 0.205; asse lungo x, faccia esterna verso +x
const Ro = 0.317, Ri = 0.205, W = 0.2, N = 48, x0 = 0.11 - W;  // (il cerchio va da -0.09 a 0.11 in x)
const pos = [], nrm = [], idx = [];
const ring = (x, r, nx, ny) => { const b = pos.length / 3; for (let k = 0; k <= N; k++) { const a = k / N * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); pos.push(x, r * c, r * s); nrm.push(nx, ny * c, ny * s); } return b; };
const quad = (a, b) => { for (let k = 0; k < N; k++) idx.push(a + k, b + k, a + k + 1, a + k + 1, b + k, b + k + 1); };
// battistrada (cilindro esterno, spalle arrotondate), fianchi (anelli piatti)
const p = [[x0, Ri, -1, 0], [x0, Ro - 0.03, -1, 0.3], [x0 + 0.02, Ro, 0, 1], [x0 + W - 0.02, Ro, 0, 1], [x0 + W, Ro - 0.03, 1, 0.3], [x0 + W, Ri, 1, 0]];
const rings = p.map(([x, r, nx, ny]) => ring(x, r, nx, ny));
for (let k = 0; k < rings.length - 1; k++) quad(rings[k], rings[k + 1]);
const posA = doc.createAccessor().setType('VEC3').setArray(new Float32Array(pos)), nA = doc.createAccessor().setType('VEC3').setArray(new Float32Array(nrm)), iA = doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(idx));
const buf = root.listBuffers()[0]; for (const a of [posA, nA, iA]) a.setBuffer(buf);
const mat = doc.createMaterial('TYRE_SYNTH').setBaseColorFactor([0.04, 0.04, 0.045, 1]).setRoughnessFactor(0.9).setMetallicFactor(0);
const prim = doc.createPrimitive().setAttribute('POSITION', posA).setAttribute('NORMAL', nA).setIndices(iA).setMaterial(mat);
const node = doc.createNode('TYRE_SYNTH').setMesh(doc.createMesh('TYRE_SYNTH').addPrimitive(prim));
scene.addChild(node);
await io.write('rally/fiorino_prep.glb', doc);
console.log('ok');
