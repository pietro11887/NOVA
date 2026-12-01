// IndyCar (Team Penske 2023, amogusstrikesback2, CC BY 4.0): il modello ha due livelli di dettaglio (LOD0, LOD1).
// Si tiene solo quello chiesto (LOD0 per la tua, LOD1 per gli avversari), poi tools/build_gt.mjs fa il resto.
// Uso: node tools/prep_indy.mjs <ingresso.glb> <uscita.glb> LOD0|LOD1
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune } from '@gltf-transform/functions';
const [src, out, keep] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(src);
for (const n of doc.getRoot().listNodes()) if (/^LOD\d$/.test(n.getName()) && n.getName() !== keep) n.dispose();
await doc.transform(prune());
await io.write(out, doc);
