// Edificio dei box vero da un circuito intero (modelli "… layout" su Sketchfab, dal gioco F1 ufficiale: vedi assets/CREDITS.md).
// Il circuito viene portato nelle coordinate del gioco (allineamento calcolato su tutta la pista, file fit), poi si tiene solo
// l'edificio dei box: dal lato dei box, oltre la corsia, i pezzi più alti dei nostri garage (piani di sopra, tetto, facciata
// alta) e tutto quello che sta dietro ai garage (edifici delle squadre). Il piano terra resta quello del gioco (garage delle
// squadre, meccanici, pit stop). Prima del taglio la facciata dei box del modello viene allineata a quella dei nostri garage.
//
// Uso: node tools/pit_building.mjs <circuito.glb> <fit.json> <pit.json> <uscita.glb> [opzioni json]
//   fit.json: { s, th, mir, tx, tz, mcx, mcz }   (x' = rot(th) * s * (x - mcx [specchiato se mir]) + tx ...)
//   pit.json: { side, hw, boxFrom, gap, pts: [[x, y, z, nx, nz, ss], ...] }   (corsia box del gioco)
//   opzioni: { cut: 6.4, depth: 15, nBox: 22, margin: 75, far: 90, dy: 0, trackClear: 18, dropMat: 'regex dei materiali da togliere', shift: metri }
//   (pit.json può avere anche track: [[x, y, z], ...], la pista del gioco: niente pezzi vicino alla pista)
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { flatten, clearNodeTransform, prune, dedup, weld } from '@gltf-transform/functions';
import sharp from 'sharp';
import fs from 'fs';

const [IN, FIT, PITF, OUT, OPT] = process.argv.slice(2);
const F = JSON.parse(fs.readFileSync(FIT)), PIT = JSON.parse(fs.readFileSync(PITF));
const O = { cut: 6.4, depth: 15, nBox: 22, margin: 75, far: 90, dy: 0, trackClear: 18, ...(OPT ? JSON.parse(OPT) : {}) };
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(IN), root = doc.getRoot();

for (const a of root.listAnimations()) a.dispose();
await doc.transform(flatten());
{ const seen = new Set(); for (const n of root.listNodes()) { const m = n.getMesh(); if (!m) continue; if (seen.has(m)) n.setMesh(m.clone()); else seen.add(m); } }
for (const n of root.listNodes()) if (n.getMesh()) clearNodeTransform(n);

// coordinate del gioco
const c = Math.cos(F.th), s = Math.sin(F.th);
const toGame = (x, y, z) => { const xm = (x - F.mcx) * (F.mir ? -1 : 1), zm = z - F.mcz; return [(c * xm - s * zm) * F.s + F.tx, y * F.s + O.dy, (s * xm + c * zm) * F.s + F.tz]; };

// corsia box: tratto dei garage (con margine)
const sd = PIT.side, hw = PIT.hw, s0 = PIT.boxFrom - O.margin, s1 = PIT.boxFrom + (O.nBox - 1) * PIT.gap + O.margin;
const lane = PIT.pts.filter(p => p[5] > s0 && p[5] < s1);
// distanza laterale (verso i garage) e progressiva del punto più vicino della corsia
const locate = (x, z) => {
  let best = 1e18, bi = 0;
  for (let i = 0; i < lane.length; i += 2) { const d = (lane[i][0] - x) ** 2 + (lane[i][2] - z) ** 2; if (d < best) { best = d; bi = i; } }
  for (let i = Math.max(0, bi - 3); i < Math.min(lane.length, bi + 4); i++) { const d = (lane[i][0] - x) ** 2 + (lane[i][2] - z) ** 2; if (d < best) { best = d; bi = i; } }
  const p = lane[bi], l = ((x - p[0]) * p[3] + (z - p[2]) * p[4]) * sd;
  const along = Math.abs((x - p[0]) * p[4] - (z - p[2]) * p[3]);
  return { l, p, ends: bi === 0 || bi === lane.length - 1, along };
};

// 1) vertici in coordinate del gioco (via i materiali di dropMat: reti e altro che il gioco ha già)
const DROP = O.dropMat ? new RegExp(O.dropMat) : null;
const prims = [];
for (const m of root.listMeshes()) for (const p of m.listPrimitives()) {
  const P = p.getAttribute('POSITION'), I = p.getIndices();
  if (!P || !I || p.getMode() !== 4 || (DROP && DROP.test(p.getMaterial()?.getName() || ''))) { p.dispose(); continue; }
  const arr = P.getArray(), out = new Float32Array(arr.length);
  let big = false;
  for (let i = 0; i < arr.length; i += 3) { const g = toGame(arr[i], arr[i + 1], arr[i + 2]); out[i] = g[0]; out[i + 1] = g[1]; out[i + 2] = g[2]; if (Math.abs(arr[i]) > 3000 || Math.abs(arr[i + 2]) > 3000) big = true; }
  if (big) { p.dispose(); continue; }                     // (cupola del cielo)
  P.setArray(out); prims.push(p);
}

// 2) facciata dei box del modello: pareti verticali basse vicino alla corsia, istogramma della distanza laterale
const tri = (P, a, t) => { const v = [0, 1, 2].map(k => P.getElement(a[t + k], [])); return v; };
const hist = new Float64Array(400);   // da -10 a +30 m, passo 0,1
for (const p of prims) {
  const P = p.getAttribute('POSITION'), a = p.getIndices().getArray();
  for (let t = 0; t < a.length; t += 3) {
    const [A, B, C] = tri(P, a, t), cy = (A[1] + B[1] + C[1]) / 3;
    const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, ar = Math.hypot(nx, ny, nz);
    if (!ar || Math.abs(ny) / ar > 0.2) continue;
    const L = locate((A[0] + B[0] + C[0]) / 3, (A[2] + B[2] + C[2]) / 3); if (L.ends || cy < L.p[1] + 1 || cy > L.p[1] + 5) continue;
    const k = Math.round((L.l + 10) * 10); if (k >= 0 && k < 400) hist[k] += ar;
  }
}
// primo picco forte oltre la corsia (la facciata dei garage): dove il nostro garage comincia (hw + 0.9)
// (il muro di fondo e gli edifici dietro fanno picchi più alti: si prende il primo picco che conta, a partire dalla corsia)
const sm = k => { let v = 0; for (let q = -3; q <= 3; q++) v += hist[k + q] || 0; return v; };
let mx = 0; for (let k = 0; k < 400; k++) mx = Math.max(mx, sm(k));
let face = null;
for (let k = Math.round((hw - 1 + 10) * 10); k < 400; k++) if (sm(k) > mx * 0.1 && sm(k) >= sm(k - 1) && sm(k) >= sm(k + 1)) { face = k / 10 - 10; break; }
if (process.env.HIST) { const rows = []; for (let k = 0; k < 400; k += 5) { let v = 0; for (let q = 0; q < 5; q++) v += hist[k + q]; rows.push((k / 10 - 10).toFixed(1) + ':' + v.toFixed(0)); } console.log(rows.join(' ')); }
const shift = O.shift != null ? O.shift : face == null ? 0 : (hw + 0.9) - face;   // (shift nelle opzioni: fissato dopo il controllo con le foto)
console.log('facciata del modello a', face, 'm dal centro corsia: spostamento', shift.toFixed(2), 'm');
// spostamento lungo la normale media della corsia (verso i garage)
let snx = 0, snz = 0; for (const p of lane) { snx += p[3]; snz += p[4]; } const nl = Math.hypot(snx, snz); snx = snx / nl * sd; snz = snz / nl * sd;

// 3) taglio: dal lato dei box, oltre la corsia; sopra i nostri garage o dietro di loro
// pista del gioco (griglia di 20 m per cercare in fretta): niente pezzi del modello a meno di trackClear metri dal centro pista
const TG = new Map(), cell = (x, z) => Math.floor(x / 20) + ',' + Math.floor(z / 20);
for (const t of PIT.track || []) { const k = cell(t[0], t[2]); if (!TG.has(k)) TG.set(k, []); TG.get(k).push(t); }
const nearTrack = (x, z, r) => { const i0 = Math.floor(x / 20), j0 = Math.floor(z / 20); for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) for (const t of TG.get(i + ',' + j) || []) if ((t[0] - x) ** 2 + (t[2] - z) ** 2 < r * r) return true; return false; };
const back = hw + 0.9 + O.depth + 0.8;
const g0 = PIT.boxFrom - 1.5 * PIT.gap, g1 = PIT.boxFrom + (O.nBox + 0.5) * PIT.gap;
let kept = 0, cx = 0, cz = 0, cy0 = 1e9;
for (const p of prims) {
  const P = p.getAttribute('POSITION'), arr = P.getArray();
  for (let i = 0; i < arr.length; i += 3) { arr[i] += snx * shift; arr[i + 2] += snz * shift; }
  P.setArray(arr);
  const a = p.getIndices().getArray(), o = [];
  for (let t = 0; t < a.length; t += 3) {
    const [A, B, C] = tri(P, a, t), x = (A[0] + B[0] + C[0]) / 3, y = (A[1] + B[1] + C[1]) / 3, z = (A[2] + B[2] + C[2]) / 3;
    const L = locate(x, z); if (L.ends || L.l < hw + 0.3 || L.l > O.far) continue;
    if (y < L.p[1] + 5 && nearTrack(x, z, O.trackClear)) continue;    // (muri e reti del modello; i tetti che sporgono restano)
    const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
    const ny = uz * vx - ux * vz, ar = Math.hypot(uy * vz - uz * vy, ny, ux * vy - uy * vx) || 1;
    if (Math.abs(ny) / ar > 0.9 && y < L.p[1] + 1.0) continue;               // terreno, asfalto, prato
    // (il taglio sotto serve solo dove ci sono i nostri garage: più in là l'edificio vero resta intero)
    if (L.p[5] > g0 && L.p[5] < g1 && !(y > L.p[1] + O.cut || L.l > back)) continue;
    o.push(a[t], a[t + 1], a[t + 2]); kept++; cx += x; cz += z; cy0 = Math.min(cy0, y);
  }
  if (!o.length) p.dispose(); else p.getIndices().setArray(new Uint32Array(o));
}
for (const n of root.listNodes()) { const me = n.getMesh(); if (me && !me.listPrimitives().length) { me.dispose(); n.dispose(); } }
await doc.transform(prune(), dedup(), weld({ tolerance: 0.0001 }));

// 4) coordinate relative a un centro (precisione dei float): il nodo porta la posizione
cx /= kept || 1; cz /= kept || 1; cx = Math.round(cx); cz = Math.round(cz);
for (const m of root.listMeshes()) for (const p of m.listPrimitives()) { const P = p.getAttribute('POSITION'), arr = P.getArray().slice(); for (let i = 0; i < arr.length; i += 3) { arr[i] -= cx; arr[i + 2] -= cz; } P.setArray(arr); }
for (const n of root.listNodes()) if (n.getMesh()) n.setTranslation([cx, 0, cz]);

// 5) trasparenze: materiali "opachi" con texture che ha il canale alfa (palme, reti, insegne ritagliate) diventano a ritaglio
for (const m of root.listMaterials()) {
  const t = m.getBaseColorTexture(); if (!t || !t.getImage()) continue;
  if (m.getAlphaMode() === 'BLEND') { m.setAlphaMode('MASK'); m.setAlphaCutoff(0.5); m.setDoubleSided(true); continue; }   // (palme, insegne: ritaglio netto)
  if (m.getAlphaMode() !== 'OPAQUE') continue;
  const st = await sharp(t.getImage()).stats(); const al = st.channels[3];
  if (al && al.min < 128) { m.setAlphaMode('MASK'); m.setAlphaCutoff(0.5); m.setDoubleSided(true); }
}
// 6) texture più piccole (lato massimo 512)
for (const t of root.listTextures()) {
  const img = t.getImage(); if (!img) continue;
  const meta = await sharp(img).metadata(); if (Math.max(meta.width, meta.height) <= 512) continue;
  const png = t.getMimeType() === 'image/png';
  t.setImage(await (png ? sharp(img).resize(512, 512, { fit: 'inside' }).png() : sharp(img).resize(512, 512, { fit: 'inside' }).jpeg({ quality: 82 })).toBuffer());
}
await io.write(OUT, doc);
console.log('triangoli tenuti', kept, 'centro', cx, cz, '→', OUT, (fs.statSync(OUT).size / 1e6).toFixed(1), 'MB');
