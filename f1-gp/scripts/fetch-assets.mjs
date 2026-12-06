#!/usr/bin/env node
// npm run fetch-assets [-- --only=cars,props,env,logos --force --team=ferrari]
// Scarica e ottimizza i modelli 3D (Sketchfab), HDRI e texture (Poly Haven), loghi (Wikimedia).
// La chiave Sketchfab si legge solo da SKETCHFAB_API_TOKEN (ambiente o .env) e non viene mai stampata.
// Se qualcosa non si scarica il gioco usa i modelli e le texture procedurali.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';

// Node non usa HTTPS_PROXY da solo: se c'è un proxy si riavvia con il supporto attivo
if ((process.env.HTTPS_PROXY || process.env.https_proxy) && !process.env.NODE_USE_ENV_PROXY) {
  const r = spawnSync(process.execPath, ['--no-warnings', ...process.argv.slice(1)], { stdio: 'inherit', env: { ...process.env, NODE_USE_ENV_PROXY: '1' } });
  process.exit(r.status ?? 1);
}

const { CARS, GENERIC_CAR, PROPS, HDRI, TEXTURES, LOGOS } = await import('./assets.config.mjs');
const SF = await import('./lib/sketchfab.mjs');
const { optimizeModel } = await import('./lib/optimize.mjs');
const PH = await import('./lib/polyhaven.mjs');
const { fetchLogo } = await import('./lib/logos.mjs');

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v ?? true]; }));
const only = args.only ? new Set(String(args.only).split(',')) : null;
const want = (k) => !only || only.has(k);
const force = !!args.force;

const ROOT = 'assets';
const MANIFEST = `${ROOT}/manifest.json`;
const CREDITS_JSON = `${ROOT}/credits.json`;
const manifest = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, 'utf8')) : {};
manifest.cars ??= {}; manifest.props ??= {}; manifest.textures ??= {}; manifest.logos ??= {};
const credits = existsSync(CREDITS_JSON) ? JSON.parse(readFileSync(CREDITS_JSON, 'utf8')) : {};
const report = { ok: [], fail: [] };

const rel = (f) => f.replace(`${ROOT}/`, '');
const save = () => {
  writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2));
  writeFileSync(CREDITS_JSON, JSON.stringify(credits, null, 2));
  writeCreditsMd();
};

console.log(`Chiave Sketchfab: ${SF.hasToken() ? "trovata nell'ambiente" : 'non impostata (richieste senza intestazione: funziona solo se un proxy aggiunge la chiave)'}`);

async function getRaw(uid) {
  const dir = `.cache/raw/${uid}`;
  const done = `${dir}/.main`;
  if (!force && existsSync(done)) return readFileSync(done, 'utf8');
  rmSync(dir, { recursive: true, force: true });
  const main = await SF.download(uid, dir);
  writeFileSync(done, main);
  return main;
}

/** sceglie il modello: prima una ricerca "esatta" (per trovare versioni più nuove), poi l'uid preferito */
async function resolve(spec, keyword) {
  if (spec.query && keyword) {
    try {
      const res = await SF.search(spec.query, { maxFaces: 1500000 });
      const hit = res.find((r) => /2026/.test(r.name) && keyword.test(r.name));
      if (hit) return hit.uid;
    } catch { /* ricerca non disponibile */ }
  }
  if (spec.uid) return spec.uid;
  const res = await SF.search(spec.query);
  if (!res.length) throw new Error(`nessun risultato per "${spec.query}"`);
  return res[0].uid;
}

const KEYWORD = { alpine: /alpine/i, racingbulls: /racing bulls|vcarb|rb\b/i };

async function doCar(spec) {
  const label = `auto ${spec.team}`;
  try {
    const uid = await resolve(spec, KEYWORD[spec.team]);
    const meta = await SF.info(uid);
    if (!meta.downloadable) throw new Error('modello non scaricabile');
    process.stdout.write(`↓ ${label}: "${meta.name}" di ${meta.author} (${meta.license})… `);
    const raw = await getRaw(uid);
    mkdirSync(`${ROOT}/models/cars`, { recursive: true });
    const hi = `${ROOT}/models/cars/${spec.team}_hi.glb`, lo = `${ROOT}/models/cars/${spec.team}_lo.glb`;
    const a = await optimizeModel(raw, hi, { kind: 'car', tris: 100000, texSize: 2048 });
    const b = await optimizeModel(raw, lo, { kind: 'car', tris: 22000, texSize: 512, join: true });
    const official = spec.uid === uid && !spec.note;
    manifest.cars[spec.team] = { hi: rel(hi), lo: rel(lo), title: meta.name, livery: official || /2026/.test(meta.name) ? 'official' : 'older', note: spec.note ?? '' };
    credits[`car_${spec.team}`] = { ...meta, files: [rel(hi), rel(lo)], changes: `scala reale, ruote separate, ${a.tris}/${b.tris} triangoli, texture WebP${spec.note ? ` — ${spec.note}` : ''}` };
    console.log(`ok (${a.size.map((x) => x.toFixed(2)).join('×')} m, ${a.tris} / ${b.tris} triangoli)`);
    report.ok.push(label);
    save();
    return true;
  } catch (e) {
    console.log(`\n✗ ${label}: ${e.message}`);
    report.fail.push(`${label}: ${e.message}`);
    return false;
  }
}

async function doProp(spec) {
  const label = `oggetto ${spec.id}`;
  try {
    const uid = spec.uid ?? await resolve(spec);
    const meta = await SF.info(uid);
    process.stdout.write(`↓ ${label}: "${meta.name}" di ${meta.author} (${meta.license})… `);
    const raw = await getRaw(uid);
    mkdirSync(`${ROOT}/models/props`, { recursive: true });
    const out = `${ROOT}/models/props/${spec.id}.glb`;
    const r = await optimizeModel(raw, out, { kind: 'prop', orient: spec.orient, size: spec.size, tris: spec.tris, texSize: 1024 });
    manifest.props[spec.id] = { file: rel(out), title: meta.name };
    credits[`prop_${spec.id}`] = { ...meta, files: [rel(out)], changes: `scala reale, ${r.tris} triangoli, texture WebP` };
    console.log(`ok (${r.size.map((x) => x.toFixed(2)).join('×')} m, ${r.tris} triangoli)`);
    report.ok.push(label);
    save();
  } catch (e) {
    console.log(`\n✗ ${label}: ${e.message}`);
    report.fail.push(`${label}: ${e.message}${spec.optional ? ' (facoltativo)' : ''}`);
  }
}

// ---------- auto ----------
if (want('cars')) {
  const list = args.team ? CARS.filter((c) => c.team === args.team) : CARS;
  let missing = false;
  for (const c of list) if (!(await doCar(c))) missing = true;
  if (missing || !manifest.cars.generic) await doCar(GENERIC_CAR);
}

// ---------- oggetti del circuito ----------
if (want('props')) for (const p of PROPS) await doProp(p);

// ---------- HDRI e texture (Poly Haven, CC0) ----------
if (want('env')) {
  try {
    process.stdout.write(`↓ HDRI ${HDRI.id}… `);
    const f = await PH.hdri(HDRI.id, HDRI.res, `${ROOT}/hdri`);
    const sun = PH.hdrSunDirection(readFileSync(f));
    manifest.hdri = { file: rel(f), sun };
    credits[`hdri_${HDRI.id}`] = { ...(await PH.assetInfo(HDRI.id)), license: 'CC0', licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/', files: [rel(f)] };
    console.log(`ok (sole ${sun.join(', ')})`);
    report.ok.push('HDRI');
  } catch (e) { console.log(`\n✗ HDRI: ${e.message}`); report.fail.push(`HDRI: ${e.message}`); }
  for (const t of TEXTURES) {
    try {
      process.stdout.write(`↓ texture ${t.id} (${t.ph})… `);
      const files = await PH.texture(t.ph, t.res, `${ROOT}/textures`);
      manifest.textures[t.id] = Object.fromEntries(Object.entries(files).map(([k, v]) => [k, rel(v)]));
      credits[`tex_${t.id}`] = { ...(await PH.assetInfo(t.ph)), license: 'CC0', licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/', files: Object.values(files).map(rel) };
      console.log('ok');
      report.ok.push(`texture ${t.id}`);
    } catch (e) { console.log(`\n✗ texture ${t.id}: ${e.message}`); report.fail.push(`texture ${t.id}: ${e.message}`); }
  }
  save();
}

// ---------- loghi ----------
if (want('logos')) {
  for (const l of LOGOS) {
    if (!force && manifest.logos[l.id] && existsSync(`${ROOT}/${manifest.logos[l.id]}`)) continue;
    try {
      process.stdout.write(`↓ logo ${l.id}… `);
      const r = await fetchLogo(l, `${ROOT}/logos`);
      manifest.logos[l.id] = rel(r.file);
      credits[`logo_${l.id}`] = { name: r.title, url: r.page, license: r.license || 'marchio registrato', files: [rel(r.file)], trademark: true };
      console.log('ok');
      report.ok.push(`logo ${l.id}`);
      save();
    } catch (e) { console.log(`\n✗ logo ${l.id}: ${e.message} (si userà la scritta)`); report.fail.push(`logo ${l.id}: ${e.message}`); }
  }
}

save();
console.log(`\nFatto: ${report.ok.length} elementi pronti, ${report.fail.length} non disponibili.`);
if (report.fail.length) console.log('Non disponibili (il gioco usa i sostituti procedurali):\n - ' + report.fail.join('\n - '));
if (report.fail.some((f) => /HTTP 401|HTTP 403/.test(f)) && !SF.hasToken()) {
  console.log('\nSketchfab ha rifiutato il download: imposta SKETCHFAB_API_TOKEN nell\'ambiente o in un file .env e rilancia.');
}

function writeCreditsMd() {
  const L = ['# Crediti degli asset', '', 'File generato da `npm run fetch-assets`. Gli asset sono usati in un progetto privato e non commerciale.', ''];
  const sec = (title, prefix) => {
    const items = Object.entries(credits).filter(([k]) => k.startsWith(prefix));
    if (!items.length) return;
    L.push(`## ${title}`, '');
    for (const [, c] of items) {
      const by = c.author ? ` — di [${c.author}](${c.authorUrl ?? c.url})` : c.authors ? ` — di ${c.authors}` : '';
      const lic = c.licenseUrl ? `[${c.license}](${c.licenseUrl})` : c.license ?? '';
      L.push(`- **${c.name}**${by} · ${lic} · [fonte](${c.url})`);
      L.push(`  File: ${c.files.map((f) => `\`${f}\``).join(', ')}${c.changes ? ` · Modifiche: ${c.changes}` : ''}`);
    }
    L.push('');
  };
  sec('Monoposto (Sketchfab)', 'car_');
  sec('Oggetti del circuito (Sketchfab)', 'prop_');
  sec('HDRI e texture (Poly Haven, CC0)', 'hdri_');
  sec('Texture (Poly Haven, CC0)', 'tex_');
  sec('Loghi (Wikimedia) — marchi registrati dei rispettivi proprietari, solo uso personale', 'logo_');
  L.push('## Circuito', '', '- Autodromo Nazionale Monza: tracciato, corsia box, edifici, tribune e alberi da © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), licenza ODbL; quote del terreno Terrarium (SRTM, GMTED, ETOPO1).', '');
  writeFileSync(`${ROOT}/CREDITS.md`, L.join('\n'));
}
