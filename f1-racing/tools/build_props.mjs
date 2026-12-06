// Oggetti a bordo pista da modelli 3D veri (Sketchfab, CC BY: vedi assets/CREDITS.md) per il gioco.
// Da ogni file sorgente si prendono i nodi che servono, in metri, con la base a y=0 e il centro in x/z = 0,
// poligoni ridotti dove sono troppi, texture ridotte (jpeg, png se trasparenti). Uscita: assets/props/<nome>.glb
// Uso: node tools/build_props.mjs <cartella dei .glb scaricati> [nome...]
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { getBounds, dedup, prune, weld, simplify, flatten, clearNodeTransform, transformMesh } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'fs'; import path from 'path';

const [SRC, ...ONLY] = process.argv.slice(2);
const OUT = process.env.PROPS_OUT || path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'assets', 'props');
const PACK = '4a863e7005d647adb2f72775cf41e808.bin';          // Race Track Assets Pack (alex20010804)
// keep: nodi da tenere (nome); scale: fattore per avere metri; ratio: quota di triangoli da tenere; tex: lato massimo
const CFG = {
  startlights: { src: PACK, keep: /^lights_/, tex: 1024 },
  cone: { src: PACK, keep: /^conus_clear/, tex: 512 },
  post: { src: PACK, keep: /^post_clear/, tex: 512 },
  concrete: { src: PACK, keep: /^barrier_concrete\.002_barrier_concrete_0$/, tex: 1024 },
  tyres: { src: PACK, keep: /^barrier_tyre_barrier_tyre/, first: true, ratio: 0.0015, error: 0.03, tex: 1024 },
  catchfence: { src: PACK, keep: /^barrier_fance/, tex: 1024 },
  armco: { src: PACK, keep: /^s_rail/, tex: 1024 },
  mast: { src: PACK, keep: /^lighting_mast/, ratio: 0.3, tex: 1024 },
  brake50: { src: PACK, keep: /^brake_tablet_50_/, tex: 256 },
  brake100: { src: PACK, keep: /^brake_tablet_100_/, tex: 256 },
  brake150: { src: PACK, keep: /^brake_tablet_150_/, tex: 256 },
  brake200: { src: PACK, keep: /^brake_tablet_200_/, tex: 256 },
  tecpro: { src: '03701e54c27b418e9e1dfda73d69dc76.bin', keep: /./, ratio: 0.35, tex: 1024 },
  // rete metallica con pali e staffe (Polygons_Oh_My): 14,2 m × 6 m, la rete è un piano con la trasparenza
  fence: { src: 'f7d34687536a45108fac3bf1a1055ee2.bin', keep: /./, ratio: 0.3, error: 0.004, tex: 1024 },
  // traliccio quadrato (akerStudio): un modulo lungo 2,5 m, sezione 0,58 m (portale delle luci di partenza)
  truss: { src: 'f43719b6267645a587a9d3959b5f2d2b.bin', keep: /./, scale: 0.02, ratio: 0.12, error: 0.004, tex: 256 },
  // arredo del box (kevinnavarrolazcano): armadi degli attrezzi, gomme, caschi, monitor, cric; senza pareti, soffitto,
  // facciata, pavimento e macchie d'olio (il guscio del box con i colori della squadra è del gioco)
  garage: { src: '6b2a72503e4249d3a4cc25f86d206dac.bin', keep: /^(?!Ceiling|Wall_panel|Front_door|Floor_plane|Oil_stain|pCylinder[1-4]_)/, scale: 0.01, tex: 1024, ratio: 0.6 },
};

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
await MeshoptSimplifier.ready;
fs.mkdirSync(OUT, { recursive: true });
for (const [name, c] of Object.entries(CFG)) {
  if (ONLY.length && !ONLY.includes(name)) continue;
  const doc = await io.read(path.join(SRC, c.src));
  const root = doc.getRoot(), scene = root.listScenes()[0];
  await doc.transform(flatten());
  // via i nodi che non servono (con "first" si tiene solo il primo gruppo con quel nome: il pacchetto ne ha copie)
  let firstSeen = new Set();
  for (const n of root.listNodes()) {
    if (!n.getMesh()) continue;
    const nm = n.getName();
    const keep = c.keep.test(nm) && (!c.first || !firstSeen.has(nm + '|' + n.getMesh().listPrimitives()[0].getMaterial()?.getName()) || nm.includes('tyre_2'));
    if (c.first) firstSeen.add(nm + '|' + n.getMesh().listPrimitives()[0].getMaterial()?.getName());
    if (!keep) n.dispose();
  }
  if (c.first) {
    // tyres: solo la prima fila del pacchetto (tre copie affiancate): quella con x minima > 0
    const ms = root.listNodes().filter(n => n.getMesh());
    const xs = ms.map(n => getBounds(n).min[0]); const x0 = Math.max(...xs.filter(x => x < 1 && x > 0));
    for (const n of ms) if (Math.abs(getBounds(n).min[0] - x0) > 0.2) n.dispose();
  }
  for (const n of root.listNodes()) if (n.getMesh()) clearNodeTransform(n);
  await doc.transform(prune());
  // metri, base a terra, centro in x/z
  const b = getBounds(scene), sz = [0, 1, 2].map(k => b.max[k] - b.min[k]);
  let k = c.scale || 1;
  if (c.size) for (let a = 0; a < 3; a++) if (c.size[a]) k = c.size[a] / sz[a];
  const cx = (b.min[0] + b.max[0]) / 2, cz = (b.min[2] + b.max[2]) / 2;
  const M = [k, 0, 0, 0, 0, k, 0, 0, 0, 0, k, 0, -cx * k, -b.min[1] * k, -cz * k, 1];
  for (const m of root.listMeshes()) transformMesh(m, M);
  await doc.transform(dedup(), weld({ tolerance: 0.0001 }));
  if (c.ratio) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: c.ratio, error: c.error || 0.002 }));
  // texture ridotte
  for (const t of root.listTextures()) {
    const img = t.getImage(); if (!img) continue;
    const s = sharp(Buffer.from(img)), meta = await s.metadata();
    const w = Math.min(c.tex, meta.width), h = Math.round(meta.height * w / meta.width), pipe = s.resize(w, h);
    const st = await sharp(Buffer.from(img)).stats();
    // (trasparenze: png; il resto jpeg, come le vetture)
    if (st.channels[3] && st.channels[3].min < 250) t.setImage(new Uint8Array(await pipe.png({ compressionLevel: 9 }).toBuffer())).setMimeType('image/png');
    else t.setImage(new Uint8Array(await pipe.removeAlpha().jpeg({ quality: 82 }).toBuffer())).setMimeType('image/jpeg');
  }
  await doc.transform(prune());
  const nb = getBounds(scene);
  const file = path.join(OUT, name + '.glb');
  await io.write(file, doc);
  const tris = root.listMeshes().reduce((a, m) => a + m.listPrimitives().reduce((q, p) => q + (p.getIndices() ? p.getIndices().getCount() / 3 : 0), 0), 0);
  console.log(name.padEnd(12), 'm', [0, 1, 2].map(a => (nb.max[a] - nb.min[a]).toFixed(2)).join(' × '), 'tri', tris, (fs.statSync(file).size / 1024).toFixed(0) + ' KB');
}
