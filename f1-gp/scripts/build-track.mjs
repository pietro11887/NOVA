// Converte i dati di un circuito reale (OpenStreetMap + misure da foto satellitari) nel formato
// compatto del gioco: src/data/tracks/<id>.json
// Uso: node scripts/build-track.mjs monza ../f1-racing/src/tracks/monzaData.js
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [id = 'monza', src = '../f1-racing/src/tracks/monzaData.js'] = process.argv.slice(2);
const d = (await import(pathToFileURL(resolve(src)).href)).default;
const r1 = (v) => Math.round(v * 10) / 10;
const r2 = (v) => Math.round(v * 100) / 100;

const pts = d.points;
const near = (x, z, lim) => {
  for (let i = 0; i < pts.length; i += 3) {
    const dx = pts[i][0] - x, dz = pts[i][2] - z;
    if (dx * dx + dz * dz < lim * lim) return true;
  }
  return false;
};
const polyC = (p) => p.reduce((a, q) => [a[0] + q[0] / p.length, a[1] + q[1] / p.length], [0, 0]);
const KEEP = new Set(['grandstand', 'commercial', 'tower', 'roof', 'service', 'pavilion', 'stadium', 'garage', 'garages', 'office', 'public', 'yes', 'industrial', 'house', 'residential', 'apartments', 'villa', 'church']);
const buildings = d.buildings
  .filter((b) => KEEP.has(b.k) && b.p.length >= 3 && b.p.length < 60)
  .filter((b) => { const c = polyC(b.p); return near(c[0], c[1], b.k === 'grandstand' ? 400 : 650); })
  .map((b) => ({ k: b.k, h: b.h, n: b.n || undefined, p: b.p.map(([x, z]) => [r1(x), r1(z)]) }));

const out = {
  id,
  source: d.source,
  lat0: d.lat0, lon0: d.lon0,
  length: d.length,
  points: pts.map(([x, y, z, hw]) => [r2(x), r2(y), r2(z), r2(hw)]),
  edges: d.edges,                     // [mezzaLarghezzaSx, mezzaLarghezzaDx, cordoloSx, cordoloDx]
  side: d.side,                       // [cordSx, cordDx, superficieSx, superficieDx, muroSx, muroDx] (2 ghiaia, 3 asfalto)
  pit: d.pit.map(([x, z]) => [r1(x), r1(z)]),
  pitSide: d.pitSide,
  grid: d.grid,
  trees: d.trees.map(([x, z]) => [r1(x), r1(z)]),
  forest: d.forest.map((poly) => poly.map(([x, z]) => [r1(x), r1(z)])),   // poligoni delle aree boschive
  water: (d.water ?? []).map((poly) => poly.map(([x, z]) => [r1(x), r1(z)])),
  roads: (d.roads ?? []).map((r) => ({ w: r.w, p: r.p.map(([x, z]) => [r1(x), r1(z)]) })),
  buildings,
};
const file = `src/data/tracks/${id}.json`;
writeFileSync(file, JSON.stringify(out));
console.log(`${file}: ${out.points.length} punti, ${buildings.length} edifici, ${out.trees.length} alberi`);
