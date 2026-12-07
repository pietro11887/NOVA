// Oggetti a bordo pista da modelli 3D veri (Sketchfab, CC BY: vedi assets/CREDITS.md) per il gioco.
// Da ogni file sorgente si prendono i nodi che servono, in metri, con la base a y=0 e il centro in x/z = 0,
// poligoni ridotti dove sono troppi, texture ridotte (jpeg, png se trasparenti). Uscita: assets/props/<nome>.glb
// Uso: node tools/build_props.mjs <cartella dei .glb scaricati> [nome...]
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { getBounds, dedup, prune, weld, simplify, flatten, clearNodeTransform, transformMesh, join } from '@gltf-transform/functions';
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
  tyres: { src: PACK, keep: /^barrier_tyre_barrier_tyre/, first: true, ratio: 0.0015, error: 0.03, sloppy: 0.12, tex: 1024 },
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
  // gente (gabrielmendesm): uomo e donna low poly; magliette colorate copia per copia nel gioco
  man: { src: '7ec02ad4468249638334a2111b446231.bin', keep: /./, ratio: 0.2, error: 0.03, sloppy: 0.5, tex: 256 },
  woman: { src: '54a4203e58cf464eb57d68bea90e8598.bin', keep: /./, ratio: 0.2, error: 0.03, sloppy: 0.5, tex: 256 },
  // tenda da campeggio (vslite), senza il prato attorno
  tent: { src: 'de0a998240be43edb399d9492e3512f5.bin', keep: /^NurbsPath/, size: [2.6, null, null], tex: 512 },
  // camper (pistonstone)
  camper: { src: '4574fbdfb8af498d8e61fd4d43018c9e.bin', keep: /./, scale: 1.25, tex: 256 },
  // pala eolica (ShivanshSingh): torre e rotore separati (il rotore gira); alta 90 m
  turbine: { src: '285032402a8543ae8bf3e3c4d8c9f98a.bin', keep: /./, size: [null, 90, null], tex: 512 },
  // mongolfiera (leoni), alta 24 m
  balloon: { src: '4b6c2073c9724440ae5da71ba19f05e8.bin', keep: /./, size: [null, 24, null], ratio: 0.6, tex: 1024 },
  // tribuna con sedute (william.p7)
  stand: { src: 'f47b51bcda6e449495795c66eb7089a9.bin', keep: /./, tex: 1024, ratio: 0.7, scale: 0.45, join: true, seats: /^Seats/ },
  // cabine dei commissari (elbhire): due cabine affiancate, in pollici
  cabin: { src: 'd5ece74abc304e3f82f431b44c42e454.bin', keep: /./, clip: (x) => x > 150, dropMat: /^edge_color/, scale: 0.0254, ratio: 0.25, error: 0.006, sloppy: 0.15, tex: 512 },
  // passerella pedonale (finaltouch_1a)
  footbridge: { src: 'c522e5e8badd475f9820d27f06d6153b.bin', keep: /./, ratio: 0.4, error: 0.003, tex: 512 },
  // cartellone su palo con passerella e luci (rkmorello): faccia (Material.009) verso +x; nel gioco ci va lo sponsor
  billboard: { src: 'baadeaf2bab344a4a909f6d3a19375b7.bin', keep: /./, dropMat: /^Material\.005$/, scale: 0.6, tex: 512 },
  // telecamera TV su treppiede (GeniusPilot2016)
  tvcam: { src: '5f1bcd2fdb3c41668a868357054f7203.bin', keep: /./, ratio: 0.35, error: 0.003, tex: 512 },
  // case europee (Satik64) e chiesa (Yanez-Designs) per il paese della pista Nova
  house1: { src: 'a81c9bcf068f47ccb737bead5fac3e0d.bin', keep: /./, scale: 3, tex: 512 },
  house2: { src: 'c44f6b63ce494780856947d6c337aa0d.bin', keep: /./, scale: 3, tex: 512 },
  house3: { src: 'ebdc29841f4d4b1fbc3d63c841a0a48a.bin', keep: /./, scale: 3, tex: 512 },
  church: { src: '132e19cdff9247f092c8d85f903d67fc.bin', keep: /./, size: [null, 32, null], tex: 512 },
  // pannello luminoso dei commissari (MCvojtik): vetro (Glass1Mtl) che si accende giallo/verde nel gioco; alto 3 m
  ledpanel: { src: '5504b029f7e04cbe9975f6dd93360207.bin', keep: /./, size: [null, 3, null], tex: 256 },
  // traliccio quadrato (akerStudio): un modulo lungo 2,5 m, sezione 0,58 m (portale delle luci di partenza)
  truss: { src: 'f43719b6267645a587a9d3959b5f2d2b.bin', keep: /./, scale: 0.02, ratio: 0.12, error: 0.004, tex: 256 },
  // arredo del box (kevinnavarrolazcano): armadi degli attrezzi, gomme, caschi, monitor, cric; senza pareti, soffitto,
  // facciata, pavimento e macchie d'olio (il guscio del box con i colori della squadra è del gioco)
  garage: { src: '6b2a72503e4249d3a4cc25f86d206dac.bin', keep: /^(?!Ceiling|Wall_panel|Front_door|Floor_plane|Oil_stain|pCylinder[1-4]_)/, scale: 0.01, tex: 1024, ratio: 0.6 },
  // paddock: motrice MAN TGX (DevPoly3D) e semirimorchio a tre assi (Artbor) dei camion delle squadre, colorati nel gioco
  tractor: { src: '34ce748d9a4b4de7b035cfe5cb97f5d1.bin', keep: /./, join: true, size: [null, 3.9, null], ratio: 0.25, error: 0.01, sloppy: 0.3, tex: 512 },
  trailer: { src: 'c40a3fb85f1c4d28a4c6c23710819c14.bin', keep: /./, join: true, size: [null, 4.0, null], ratio: 0.3, error: 0.003, tex: 512 },
  // hospitality a due piani con vetrate (cn-entertainment), senza il piazzale, con le pareti chiare come le hospitality vere
  hospitality: { src: '3f54b8d7a7064b0da523c49187efcf60.bin', keep: /./, dropMat: /^Paving$/, scale: 1, tex: 512, recolor: { Grey: [0.82, 0.83, 0.85, 1], DarkGrey: [0.62, 0.64, 0.67, 1], Black: [0.16, 0.17, 0.19, 1] } },
  // torre ad impalcatura (Meka_Canon, Ringlock Mobile Tower) per le telecamere TV: due piani con scala, alta 5,7 m nel modello
  scaffold: { src: '05e5604ed6884ba8afc4736d09c5daba.bin', keep: /./, ratio: 0.12, error: 0.004, tex: 256 },
  // W Abu Dhabi - Yas Hotel (Tyler_Dave, "Yas Marina Circuit Abu Dhabi 2021 layout": viene dal gioco ufficiale F1;
  // messo per scelta del proprietario del gioco, da togliere se il gioco va pubblicato davvero): i due edifici con la vela e il ponte
  yashotel: { src: 'c41b4e19912b4d79886bcd8d7d2536af.bin', keep: /^Object_(49|50|51|52)$/, scale: 1, tex: 1024 },
};

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
await MeshoptSimplifier.ready;
fs.mkdirSync(OUT, { recursive: true });
for (const [name, c] of Object.entries(CFG)) {
  if (ONLY.length && !ONLY.includes(name)) continue;
  const doc = await io.read(path.join(SRC, c.src));
  const root = doc.getRoot(), scene = root.listScenes()[0];
  // le animazioni bloccano l'appiattimento dei nodi animati (porte, ruote): restano nella posa di riposo
  for (const a of root.listAnimations()) a.dispose();
  await doc.transform(flatten());
  // recolor: colore base nuovo per i materiali con quel nome
  if (c.recolor) for (const m of root.listMaterials()) if (c.recolor[m.getName()]) m.setBaseColorFactor(c.recolor[m.getName()]);
  // via i nodi che non servono (con "first" si tiene solo il primo gruppo con quel nome: il pacchetto ne ha copie)
  let firstSeen = new Set();
  for (const n of root.listNodes()) {
    if (!n.getMesh()) continue;
    const nm = n.getName();
    const keep = c.keep.test(nm) && (!c.first || !firstSeen.has(nm + '|' + n.getMesh().listPrimitives()[0].getMaterial()?.getName()) || nm.includes('tyre_2'));
    if (c.first) firstSeen.add(nm + '|' + n.getMesh().listPrimitives()[0].getMaterial()?.getName());
    if (!keep || (c.only && !c.only(n))) n.dispose();
  }
  if (c.first) {
    // tyres: solo la prima fila del pacchetto (tre copie affiancate): quella con x minima > 0
    const ms = root.listNodes().filter(n => n.getMesh());
    const xs = ms.map(n => getBounds(n).min[0]); const x0 = Math.max(...xs.filter(x => x < 1 && x > 0));
    for (const n of ms) if (Math.abs(getBounds(n).min[0] - x0) > 0.2) n.dispose();
  }
  // una mesh usata da più nodi va copiata, altrimenti le si applica la posizione di ognuno (pezzi spostati)
  { const seen = new Set(); for (const n of root.listNodes()) { const m = n.getMesh(); if (!m) continue; if (seen.has(m)) n.setMesh(m.clone()); else seen.add(m); } }
  for (const n of root.listNodes()) if (n.getMesh()) clearNodeTransform(n);
  // dropMat: via i pezzi con quel materiale (linee di contorno)
  if (c.dropMat) for (const m of root.listMeshes()) for (const p of m.listPrimitives()) if (c.dropMat.test(p.getMaterial()?.getName() || '') || p.getMode() !== 4) p.dispose();
  // clip: si tengono solo i triangoli col baricentro dove clip(x, y, z) è vero (coordinate del file)
  if (c.clip) for (const m of root.listMeshes()) for (const p of m.listPrimitives()) {
    const P = p.getAttribute('POSITION'), I = p.getIndices(); if (!I) continue;
    const a = I.getArray(), out = [];
    for (let t = 0; t < a.length; t += 3) {
      let x = 0, y = 0, z = 0; for (let k = 0; k < 3; k++) { const v = P.getElement(a[t + k], []); x += v[0] / 3; y += v[1] / 3; z += v[2] / 3; }
      if (c.clip(x, y, z)) out.push(a[t], a[t + 1], a[t + 2]);
    }
    if (!out.length) { p.dispose(); continue; }
    I.setArray(new (a.constructor)(out));
  }
  // (via le mesh rimaste senza pezzi dopo tagli e scarti: il file non sarebbe valido)
  for (const n of root.listNodes()) { const me = n.getMesh(); if (me && !me.listPrimitives().length) { me.dispose(); n.dispose(); } }
  await doc.transform(prune());
  // metri, base a terra, centro in x/z
  const b = getBounds(scene), sz = [0, 1, 2].map(k => b.max[k] - b.min[k]);
  let k = c.scale || 1;
  if (c.size) for (let a = 0; a < 3; a++) if (c.size[a]) k = c.size[a] / sz[a];
  const cx = (b.min[0] + b.max[0]) / 2, cz = (b.min[2] + b.max[2]) / 2;
  const M = [k, 0, 0, 0, 0, k, 0, 0, 0, 0, k, 0, -cx * k, -b.min[1] * k, -cz * k, 1];
  for (const m of root.listMeshes()) transformMesh(m, M);
  // posti a sedere (per il pubblico): centro di ogni seggiolino, salvato nel file (scene.extras.seats)
  if (c.seats) {
    const seats = [];
    for (const n of root.listNodes()) { const me = n.getMesh(); if (!me || !me.listPrimitives().some(p => c.seats.test(p.getMaterial()?.getName() || ''))) continue;
      const b = getBounds(n); seats.push([+((b.min[0] + b.max[0]) / 2).toFixed(2), +(b.min[1] + 0.35 * (b.max[1] - b.min[1])).toFixed(2), +((b.min[2] + b.max[2]) / 2).toFixed(2)]); }
    scene.setExtras({ seats });
  }
  if (c.join) await doc.transform(join({ keepNamed: false }));
  await doc.transform(dedup(), weld({ tolerance: 0.0001 }));
  if (c.ratio) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: c.ratio, error: c.error || 0.002 }));
  // sloppy: semplificazione decisa anche dove la forma non è chiusa (gomme, capelli, pali): quota di triangoli da tenere
  if (c.sloppy) for (const m of root.listMeshes()) for (const p of m.listPrimitives()) {
    const I = p.getIndices(), P = p.getAttribute('POSITION'); if (!I || !P) continue;
    const idx = new Uint32Array(I.getArray()), pos = new Float32Array(P.getArray());
    const target = Math.max(3, Math.floor(idx.length * c.sloppy / 3) * 3);
    const [out] = MeshoptSimplifier.simplifySloppy(idx, pos, 3, null, target, c.sloppyErr || 0.02);
    if (out.length >= 3) I.setArray(new Uint32Array(out));
  }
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
