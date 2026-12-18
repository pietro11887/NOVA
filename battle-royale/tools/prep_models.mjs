// Prepara i modelli scaricati da Sketchfab (vedi assets/CREDITS.md):
//  - armi: lo scheletro viene "cotto" nella posa di riposo, poi orientate con la canna verso -Z,
//    lunghezza reale in metri, origine all'impugnatura
//  - tutto: texture WebP ridotte, mesh unite, nodi inutili tolti
// Uso: node prep_models.mjs <cartella_glb_scaricati> <cartella_uscita>
import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {dedup, prune, weld, join, flatten, textureCompress, getBounds, resample, metalRough} from '@gltf-transform/functions';
import sharp from 'sharp';
import path from 'path';

const [,, IN, OUT] = process.argv;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

const mul = (a, b) => { const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c*4+r] += a[k*4+r]*b[c*4+k]; return o; };
const tp = (m, x, y, z, w) => [m[0]*x+m[4]*y+m[8]*z+m[12]*w, m[1]*x+m[5]*y+m[9]*z+m[13]*w, m[2]*x+m[6]*y+m[10]*z+m[14]*w];

// Applica lo skinning (posa di riposo) ai vertici e toglie lo scheletro
function bakeSkins(doc) {
  const root = doc.getRoot();
  for (const node of root.listNodes()) {
    const skin = node.getSkin(); if (!skin) continue;
    const joints = skin.listJoints(); const ibmAcc = skin.getInverseBindMatrices();
    const mats = joints.map((j, i) => { const ibm = ibmAcc ? Array.from(ibmAcc.getElement(i, [])) : [1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]; return mul(j.getWorldMatrix(), ibm); });
    const mesh = node.getMesh().clone(); node.setMesh(mesh);
    for (const prim of mesh.listPrimitives()) {
      const P = prim.getAttribute('POSITION'), N = prim.getAttribute('NORMAL'), J = prim.getAttribute('JOINTS_0'), W = prim.getAttribute('WEIGHTS_0');
      const np = P.clone(); const nn = N ? N.clone() : null;
      for (let v = 0; v < P.getCount(); v++) {
        const p = P.getElement(v, []), j = J.getElement(v, []), w = W.getElement(v, []);
        const m = new Array(16).fill(0); let ws = 0;
        for (let k = 0; k < 4; k++) if (w[k] > 0) { ws += w[k]; const jm = mats[j[k]]; for (let q = 0; q < 16; q++) m[q] += jm[q]*w[k]; }
        if (ws === 0) continue;
        np.setElement(v, tp(m, p[0], p[1], p[2], 1));
        if (nn) { const n = N.getElement(v, []); const t = tp(m, n[0], n[1], n[2], 0); const l = Math.hypot(...t) || 1; nn.setElement(v, t.map(x => x/l)); }
      }
      prim.setAttribute('POSITION', np); if (nn) prim.setAttribute('NORMAL', nn);
      prim.setAttribute('JOINTS_0', null); prim.setAttribute('WEIGHTS_0', null);
    }
    // i vertici sono ora in coordinate mondo: il nodo va messo alla radice senza trasformazioni
    node.setSkin(null);
    const scene = root.listScenes()[0];
    for (const p of root.listNodes()) if (p.listChildren().includes(node)) p.removeChild(node);
    node.setMatrix([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]); scene.addChild(node);
  }
  for (const s of root.listSkins()) s.dispose();
  for (const a of root.listAnimations()) a.dispose();
}

// Mette tutto sotto un nodo con scala/rotazione/traslazione date
function wrap(doc, f) {
  const scene = doc.getRoot().listScenes()[0];
  const w = doc.createNode('root');
  for (const c of scene.listChildren()) { scene.removeChild(c); w.addChild(c); }
  scene.addChild(w); f(w, scene);
}

// Armi: asse lungo -> Z, canna verso -Z, lunghezza in metri, origine all'impugnatura
// axis: asse lungo originale; flip: inverte il verso; up: asse "su" originale
const WEAPONS = {
  m4:   { len: 0.84, grip: 0.30 }, mp5: { len: 0.68, grip: 0.41 }, r870: { len: 1.0, grip: 0.10 },
  l118: { len: 1.20, grip: 0.20 }, g17: { len: 0.20, grip: 0.18 },
};

async function prepWeapon(name, opt) {
  const doc = await io.read(path.join(IN, name + '.glb'));
  bakeSkins(doc);
  await doc.transform(metalRough(), flatten(), dedup(), join(), weld(), prune());
  const scene = doc.getRoot().listScenes()[0];
  const b = getBounds(scene); const size = b.max.map((v, i) => v - b.min[i]);
  const ax = size.indexOf(Math.max(...size));                // asse lungo
  const rest = [0, 1, 2].filter(i => i !== ax);
  const up = size[rest[0]] > size[rest[1]] ? rest[0] : rest[1]; // l'asse corto più alto = "su" (calcio/caricatore)
  const s = opt.len / size[ax];
  const flip = opt.flip ? -1 : 1, upFlip = opt.upFlip ? -1 : 1;
  // matrice che manda ax -> -Z*flip, up -> +Y*upFlip, il terzo -> X
  const side = [0, 1, 2].find(i => i !== ax && i !== up);
  const M = new Array(16).fill(0); M[15] = 1;
  const col = (src, dst, sign) => { M[src*4 + dst] = sign * s; };
  col(ax, 2, -flip); col(up, 1, upFlip);
  // terzo asse: scegli il segno per avere un sistema destrorso
  const det = (a) => a[0]*(a[5]*a[10]-a[9]*a[6]) - a[4]*(a[1]*a[10]-a[9]*a[2]) + a[8]*(a[1]*a[6]-a[5]*a[2]);
  col(side, 0, 1); if (det(M) < 0) col(side, 0, -1);
  const c = b.min.map((v, i) => (v + b.max[i]) / 2);
  // origine: lungo l'arma al punto "grip" (frazione misurata dal calcio), in altezza al centro
  const t = c.slice(); t[ax] = b.min[ax] + size[ax] * (flip > 0 ? opt.grip : 1 - opt.grip);
  const tt = tp(M, t[0], t[1], t[2], 1); M[12] = -tt[0]; M[13] = -tt[1]; M[14] = -tt[2];
  wrap(doc, w => w.setMatrix(M));
  await doc.transform(flatten(), prune());
  await io.write(path.join(OUT, name + '.glb'), doc);
  console.log(name, 'asse', 'xyz'[ax], 'su', 'xyz'[up], 'scala', s.toExponential(3));
}

async function prepStatic(name, texSize, out = name, opt = {}) {
  const doc = await io.read(path.join(IN, name + '.glb'));
  if (opt.mask) for (const m of doc.getRoot().listMaterials()) m.setAlphaMode('MASK').setAlphaCutoff(0.4).setDoubleSided(true);
  await doc.transform(metalRough(), dedup(), weld(), prune(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [texSize, texSize], quality: 82 }));
  await io.write(path.join(OUT, out + '.glb'), doc);
  console.log(out);
}

// Soldato: 21 pezzi con 21 texture minuscole -> una sola mesh con un atlante (1 draw call per personaggio)
async function prepSoldier() {
  const doc = await io.read(path.join(IN, 'soldier.glb'));
  const root = doc.getRoot();
  const prims = [];
  for (const n of root.listNodes()) if (n.getMesh() && n.getSkin()) for (const p of n.getMesh().listPrimitives()) prims.push({ n, p });
  const CELL = 128, COLS = 6, ROWS = Math.ceil(prims.length / COLS), PAD = 3;
  const W = CELL * COLS, H = CELL * ROWS;
  const comps = [];
  for (let i = 0; i < prims.length; i++) {
    const tex = prims[i].p.getMaterial().getBaseColorTexture();
    const img = await sharp(Buffer.from(tex.getImage())).ensureAlpha().resize(CELL - 2*PAD, CELL - 2*PAD, { kernel: 'nearest' })
      .extend({ top: PAD, bottom: PAD, left: PAD, right: PAD, extendWith: 'copy' }).png().toBuffer();
    comps.push({ input: img, left: (i % COLS) * CELL, top: Math.floor(i / COLS) * CELL });
  }
  const atlas = await sharp({ create: { width: W, height: H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 1 } } })
    .composite(comps).webp({ quality: 90 }).toBuffer();
  const pos = [], nrm = [], uv = [], jnt = [], wgt = [], idx = [];
  let base = 0;
  prims.forEach(({ p }, i) => {
    const P = p.getAttribute('POSITION'), N = p.getAttribute('NORMAL'), T = p.getAttribute('TEXCOORD_0'), J = p.getAttribute('JOINTS_0'), Wt = p.getAttribute('WEIGHTS_0');
    const cx = (i % COLS) * CELL + PAD, cy = Math.floor(i / COLS) * CELL + PAD, cs = CELL - 2*PAD;
    for (let v = 0; v < P.getCount(); v++) {
      pos.push(...P.getElement(v, [])); nrm.push(...N.getElement(v, []));
      const t = T.getElement(v, []);
      uv.push((cx + Math.min(Math.max(t[0], 0), 1) * cs) / W, (cy + Math.min(Math.max(t[1], 0), 1) * cs) / H);
      jnt.push(...J.getElement(v, [])); wgt.push(...Wt.getElement(v, []));
    }
    const I = p.getIndices();
    for (let k = 0; k < I.getCount(); k++) idx.push(base + I.getScalar(k));
    base += P.getCount();
  });
  const buf = root.listBuffers()[0];
  const acc = (arr, type, Ctor) => doc.createAccessor().setType(type).setArray(new Ctor(arr)).setBuffer(buf);
  const texture = doc.createTexture('atlas').setImage(new Uint8Array(atlas)).setMimeType('image/webp');
  const mat = doc.createMaterial('soldier').setBaseColorTexture(texture).setRoughnessFactor(0.85).setMetallicFactor(0)
    .setAlphaMode('MASK').setAlphaCutoff(0.5);
  const prim = doc.createPrimitive().setMaterial(mat)
    .setAttribute('POSITION', acc(pos, 'VEC3', Float32Array)).setAttribute('NORMAL', acc(nrm, 'VEC3', Float32Array))
    .setAttribute('TEXCOORD_0', acc(uv, 'VEC2', Float32Array)).setAttribute('JOINTS_0', acc(jnt, 'VEC4', Uint16Array))
    .setAttribute('WEIGHTS_0', acc(wgt, 'VEC4', Float32Array)).setIndices(acc(idx, 'SCALAR', Uint32Array));
  const mesh = doc.createMesh('soldier').addPrimitive(prim);
  const first = prims[0].n; first.setMesh(mesh);
  for (const { n } of prims) if (n !== first) n.setMesh(null);
  await doc.transform(prune(), dedup(), resample());
  await io.write(path.join(OUT, 'soldier.glb'), doc);
  console.log('soldier', prims.length, 'pezzi ->', base, 'vertici, atlante', W + 'x' + H);
}

const flips = JSON.parse(process.env.FLIPS || '{}');
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
const want = n => !ONLY || ONLY.includes(n);
for (const [k, o] of Object.entries(WEAPONS)) if (want(k)) await prepWeapon(k, { ...o, ...(flips[k] || {}) });
if (want('chest')) await prepStatic('chest', 512);
if (want('medkit')) await prepStatic('medkit', 256);
if (want('container')) await prepStatic('container', 512);
if (want('shanty')) await prepStatic('shanty', 1024);
if (want('trees')) await prepStatic('trees', 512);
if (want('soldier')) await prepSoldier();
// mappa grande: erba, sassi, veicoli
if (want('grass')) await prepStatic('grass', 512, 'grass', { mask: true });
if (want('rocks2')) await prepStatic('rocks2', 512);
if (want('jeep')) await prepStatic('jeep', 512);
if (want('boat')) await prepStatic('boat', 512);
