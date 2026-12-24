import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { toCreasedNormals, mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GEOM, CAR_SCALE } from './carModel.js?v=358';
import { CAR_CLASS, CLASSICS, SPECS, ROAD_CLS, ROAD_DB } from './vehicle.js?v=358';
// altezza del baricentro della categoria del modello (gara WEC: anche l'altra categoria)
const cgOf = kind => ((SPECS[kind] || SPECS[CAR_CLASS] || {}).geom || GEOM).cgHeight;
import { liveryTexture, TEAMS_2026 } from './f1Teams.js?v=358';
import { PUBLIC } from './edition.js?v=f01fe25a';

// Porsche 992 GT3 R — modello di MattDoesBlender (Sketchfab), licenza CC BY-NC-SA 4.0.
// Red Bull RB22 2026 — modello di Dave Love (Sketchfab), licenza CC BY 4.0.
// Renault R26 2006 — modello di Dave Love (Sketchfab), licenza CC BY 4.0 (tools/build_r26.mjs).
// McLaren MP4/5 1989 — modello di dark_igorek (Sketchfab), licenza CC BY 4.0 (tools/build_mp45.mjs).
// Ferrari F2002, Ferrari F2004, Red Bull RB8 — modelli di Dave Love (Sketchfab), CC BY 4.0 (tools/build_classic.mjs).
// Ottimizzati per il gioco (abitacolo semplificato, poligoni ridotti, texture compresse).
// Qui viene convertito nel formato delle vetture del gioco: muso verso +X, destra verso +Z,
// terreno a y = -(cgHeight + 0.02); ruote separate che girano e sterzano; splitter e
// alettone staccabili negli urti; vernice ricolorabile per squadra.

const WHEEL_IDX = { LF: 0, RF: 1, LR: 2, RR: 3 };
// posizione del casco nella RB22 (coordinate del gioco, prima della scala)
const HELMET = { f1: { x: 0.36, y: 0.38 }, indy: { x: 0.1, y: 0.55 } };
for (const [k, c] of Object.entries(CLASSICS)) HELMET[k] = c.helmet;   // ordine del gioco: AS, AD, PS, PD

let templates = null;

// copia di riserva su jsDelivr (versione bloccata: sempre disponibile e senza cache vecchie)
const CDN = 'https://cdn.jsdelivr.net/gh/pietro11887/NOVA@3623a4e/f1-racing/assets/';

// prova più fonti: file locale, copia incorporata in un modulo .js (pagine che non servono .glb), CDN
async function fetchGLB(name) {
  const tries = [
    async () => { const r = await fetch('assets/' + name); if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); },
    async () => { const m = await import(new URL('../assets/' + name + '.js', import.meta.url).href); const bin = atob(m.default); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; },
    async () => { const r = await fetch(CDN + name); if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); },
  ];
  let last;
  for (const t of tries) { try { return await t(); } catch (e) { last = e; } }
  throw last;
}

// Le immagini dentro il .glb vengono decodificate direttamente (createImageBitmap), senza
// indirizzi "blob:" temporanei: alcune pagine (es. l'anteprima su Claude) li bloccano e le
// vetture resterebbero bianche.
function inlineImages(parser) {
  return {
    name: 'NOVA_inline_images',
    beforeRoot() {
      const original = parser.loadImageSource.bind(parser);
      parser.loadImageSource = (sourceIndex, loader) => {
        const def = parser.json.images[sourceIndex];
        if (def.bufferView === undefined) return original(sourceIndex, loader);
        if (parser.sourceCache[sourceIndex]) return parser.sourceCache[sourceIndex].then(t => t.clone());
        const promise = parser.getDependency('bufferView', def.bufferView).then(buf => {
          const blob = new Blob([buf], { type: def.mimeType });
          const viaImage = () => new Promise((res, rej) => {
            const fr = new FileReader();
            fr.onload = () => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = fr.result; };
            fr.onerror = rej;
            fr.readAsDataURL(blob);
          });
          const dec = typeof createImageBitmap === 'function' ? createImageBitmap(blob).catch(viaImage) : viaImage();
          return dec.then(img => { const t = new THREE.Texture(img); t.needsUpdate = true; t.userData.mimeType = def.mimeType; return t; });
        });
        parser.sourceCache[sourceIndex] = promise;
        return promise;
      };
      return null;
    },
  };
}

// file dei modelli per categoria: [dettagliato (giocatore), leggero (bot)]
// stradali (vernice tinta unita: colore di serie se non se ne sceglie un altro)
const ROAD_K = ROAD_CLS;
export const POPUP_DOWN = -1.05;
const ROAD_PAINT = { f40: 0xc8070d, uno: 0xb5121b, mul: 0xf2b400, yar: 0xa9aeb5, mx5: 0xb3121b };
for (const [k, d] of Object.entries(ROAD_DB)) ROAD_PAINT[k] = d.paint;
const FILES = { gt: ['gt3r_hi.glb', 'gt3r_mid.glb'], f1: ['f1_rb22_hi.glb', 'f1_rb22_mid.glb'], r26: ['r26_hi.glb', 'r26_mid.glb'], mp45: ['mp45_hi.glb', 'mp45_mid.glb'], f2002: ['f2002_hi.glb', 'f2002_mid.glb'], f2004: ['f2004_hi.glb', 'f2004_mid.glb'], rb8: ['rb8_hi.glb', 'rb8_mid.glb'], w11: ['w11_hi.glb', 'w11_mid.glb'], kart: ['kart_hi.glb', 'kart_mid.glb'], indy: ['indy_hi.glb', 'indy_mid.glb'], moto: ['moto_duc_hi.glb', 'moto_duc_mid.glb'], nascar: ['nascar_hi.glb', 'nascar_mid.glb'], hyper: ['hy_fer_hi.glb', 'hy_fer_mid.glb'], f40: ['gt_f40_hi.glb', 'gt_f40_mid.glb'], uno: ['gt_uno_hi.glb', 'gt_uno_mid.glb'], mul: ['gt_mul_hi.glb', 'gt_mul_mid.glb'], yar: ['gt_yar_hi.glb', 'gt_yar_mid.glb'], mx5: ['gt_mx5_hi.glb', 'gt_mx5_mid.glb'] };
for (const k of Object.keys(ROAD_DB)) FILES[k] = [`gt_${k}_hi.glb`, `gt_${k}_mid.glb`];
FILES.amgsc = ['gt_amgsc_mid.glb', 'gt_amgsc_mid.glb'];     // (safety car: basta il modello leggero, è sempre a qualche metro)

// GT3 disponibili (stessa fisica): la Porsche più le tre arrivate da Sketchfab (non nell'edizione pubblica)
// (la Mercedes SLS bianca, senza livrea, non c'è più: i suoi file restano nella cartella)
// tutte le GT3 (anche quando si guida un'altra categoria: si vedono nel garage)
export const GT3_ALL = PUBLIC ? ['gt3r'] : ['gt3r', 'f296', 'm4', 'amv', 'amg', 'mcl', 'mas', 'toy', 'ford', 'lam', 'brz'];
// Hypercar: 'gt3r' è la vettura di base della categoria (Ferrari 499P), poi Porsche 963 e Cadillac
export const HY_VARIANTS = ['hpor', 'hcad', 'hbmw', 'hlam'];
export const GT_VARIANTS = CAR_CLASS === 'hyper' ? ['gt3r', ...HY_VARIANTS] : PUBLIC || CAR_CLASS === 'kart' || CAR_CLASS === 'moto' || CAR_CLASS === 'indy' || CAR_CLASS === 'nascar' || ROAD_K.includes(CAR_CLASS) ? ['gt3r'] : GT3_ALL;
// GT3 che corrono in griglia (la SLS bianca, senza livrea, solo se la guidi tu)
export const gridVariants = mine => GT_VARIANTS.filter(v => v !== 'sls' || v === mine);
const VFILES = { f296: ['gt_f296_hi.glb', 'gt_f296_mid.glb'], sls: ['gt_sls_hi.glb', 'gt_sls_mid.glb'], m4: ['gt_m4_hi.glb', 'gt_m4_mid.glb'], amv: ['gt_amv_hi.glb', 'gt_amv_mid.glb'], amg: ['gt_amg_hi.glb', 'gt_amg_mid.glb'], mcl: ['gt_mcl_hi.glb', 'gt_mcl_mid.glb'],
  mas: ['gt_mas_hi.glb', 'gt_mas_mid.glb'], toy: ['gt_toy_hi.glb', 'gt_toy_mid.glb'], ford: ['gt_ford_hi.glb', 'gt_ford_mid.glb'], lam: ['gt_lam_hi.glb', 'gt_lam_mid.glb'], brz: ['gt_brz_hi.glb', 'gt_brz_mid.glb'], hpor: ['gt_hpor_hi.glb', 'gt_hpor_mid.glb'], hcad: ['gt_hcad_hi.glb', 'gt_hcad_mid.glb'],
  hbmw: ['gt_hbmw_hi.glb', 'gt_hbmw_mid.glb'], hlam: ['gt_hlam_hi.glb', 'gt_hlam_mid.glb'] };
const vJobs = {};
// carica una GT (hi = dettagliata per te, mid = leggera per gli avversari)
export function loadVariant(v, lod = 'hi') {
  if (!VFILES[v]) return Promise.resolve(null);
  const key = v + '_' + lod;
  if (!vJobs[key]) {
    const loader = new GLTFLoader();
    loader.register(inlineImages);
    vJobs[key] = fetchGLB(VFILES[v][lod === 'mid' ? 1 : 0]).then(buf => new Promise((res, rej) => loader.parse(buf, '', res, rej)))
      .then(g => { const t = prepare(g.scene, lod === 'mid', HY_VARIANTS.includes(v) ? 'hyper' : 'gt'); t.variant = v; (templates.V || (templates.V = {}))[key] = t; return t; })
      .catch(e => { vJobs[key] = null; throw e; });
  }
  return vJobs[key];
}
// F1 2026: il modello vero di ogni squadra (Dave Love), con la sua livrea; Alpine e Racing Bulls restano la RB22 ridipinta
export const F1_TEAM_CARS = PUBLIC ? [] : ['mclaren', 'ferrari', 'mercedes', 'aston', 'williams', 'audi', 'haas', 'cadillac', 'alpine', 'rb'];
const f1Jobs = {};
export function loadF1Team(id, lod = 'hi') {
  if (!F1_TEAM_CARS.includes(id) || !templates) return Promise.resolve(null);
  const key = 'f1_' + id + '_' + lod;
  if (!f1Jobs[key]) {
    const loader = new GLTFLoader();
    loader.register(inlineImages);
    f1Jobs[key] = fetchGLB(`f1_${id}_${lod}.glb`).then(buf => new Promise((res, rej) => loader.parse(buf, '', res, rej)))
      .then(g => { const t = prepare(g.scene, lod === 'mid', 'f1'); t.variant = 'f1_' + id; (templates.V || (templates.V = {}))[key] = t; return t; })
      .catch(e => { f1Jobs[key] = null; throw e; });
  }
  return f1Jobs[key];
}
export const hasF1Team = id => !!f1TeamTpl(id, 'mid');
const f1TeamTpl = (id, lod) => { const V = (templates && templates.V) || {}, a = V['f1_' + id + '_hi'], b = V['f1_' + id + '_mid']; return lod === 'mid' ? b || a : a || b; };
const savedQuality = () => { try { return JSON.parse(localStorage.getItem('novaf1.settings') || '{}').quality; } catch (e) { return null; } };
const savedGtCar = () => { try { return (JSON.parse(localStorage.getItem('novaf1.settings') || '{}')[CAR_CLASS === 'hyper' ? 'hyCar' : 'gtCar']) || 'gt3r'; } catch (e) { return 'gt3r'; } };

export function loadGT() {
  const loader = new GLTFLoader();
  loader.register(inlineImages);
  const get = f => fetchGLB(f).then(buf => new Promise((res, rej) => loader.parse(buf, '', res, rej)));
  // in Formula 1 serve comunque una GT leggera: la safety car
  const jobs = [get(FILES[CAR_CLASS][0]), get(FILES[CAR_CLASS][1])];
  if (CAR_CLASS !== 'gt') jobs.push(get(FILES.gt[1]));
  if (CAR_CLASS === 'mp45') jobs.push(loadRivalsLivery().then(im => { mp45RivalsImg = im; }));
  return Promise.all(jobs).then(([hi, mid, gtMid]) => {
    templates = { hi: prepare(hi.scene, false, CAR_CLASS), mid: prepare(mid.scene, true, CAR_CLASS) };
    templates.gtMid = gtMid ? prepare(gtMid.scene, true, 'gt') : templates.mid;
    // F1: la tua squadra (dettagliata) prima di cominciare; quelle degli avversari (leggere) arrivano mentre si gioca
    if (CAR_CLASS === 'f1' && F1_TEAM_CARS.length) {
      let mine = 'redbull'; try { mine = JSON.parse(localStorage.getItem('novaf1.settings') || '{}').f1Team || 'redbull'; } catch (e) { /* niente */ }
      setTimeout(() => F1_TEAM_CARS.forEach((id, k) => setTimeout(() => loadF1Team(id, 'mid').catch(() => null), k * 400)), 1500);
      return (F1_TEAM_CARS.includes(mine) && savedQuality() !== 'min' ? loadF1Team(mine, 'hi').catch(() => null) : Promise.resolve()).then(() => templates);
    }
    // in GT: anche le altre GT3 (la tua dettagliata, quelle degli avversari leggere)
    if ((CAR_CLASS !== 'gt' && CAR_CLASS !== 'hyper') || GT_VARIANTS.length < 2) return templates;
    const mine = savedGtCar(), minQ = savedQuality() === 'min';
    // (grafica minima: gli avversari hanno la vettura semplice, e la tua è quella leggera)
    const extra = minQ ? [] : gridVariants(mine).filter(v => v !== 'gt3r').map(v => loadVariant(v, 'mid').catch(() => null));
    if (GT_VARIANTS.includes(mine) && mine !== 'gt3r') extra.push(loadVariant(mine, minQ ? 'mid' : 'hi').catch(() => null));
    return Promise.all(extra).then(() => templates);
  });
}
export const gtReady = () => !!templates;

// Garage: si possono vedere anche le vetture dell'altra categoria (caricate solo quando servono)
const extraJobs = {};
// modello di un'altra categoria già caricato (si può usare per i bot)
export const hasKind = kind => kind === CAR_CLASS || !!(templates && templates['x_' + kind]);
export function loadKind(kind) {
  if (kind === 'mp45' && !mp45RivalsImg) return loadRivalsLivery().then(im => { mp45RivalsImg = im; return loadKind(kind); });
  if (kind === CAR_CLASS) return Promise.resolve(templates);
  if (!extraJobs[kind]) {
    const loader = new GLTFLoader();
    loader.register(inlineImages);
    extraJobs[kind] = fetchGLB(FILES[kind][0]).then(buf => new Promise((res, rej) => loader.parse(buf, '', res, rej)))
      .then(g => { templates['x_' + kind] = prepare(g.scene, false, kind); return templates; });
  }
  return extraJobs[kind];
}

// materiali "da gioco": vernice lucida, vetri scuri opachi (l'abitacolo non c'è), luci che brillano
function tuneMaterial(src) {
  const n = src.name || '';
  const m = new THREE.MeshStandardMaterial({ name: n, map: src.map || null, color: src.color.clone(), transparent: src.transparent, opacity: src.opacity, alphaTest: src.alphaTest, side: src.side });
  m.roughness = 0.6; m.metalness = 0.1;
  if (n === 'PAINT') { m.roughness = 0.32; m.metalness = 0.25; if (src.map) m.color.set(0xffffff); }     // (vernice senza texture: si tiene il suo colore)
  // safety car (Mercedes-AMG GT Black Series): colori e finiture decisi in tools/prep_amgsc.mjs
  else if (/^SC_/.test(n)) {
    m.roughness = src.roughness ?? 0.5; m.metalness = src.metalness ?? 0.2;
    if (n === 'SC_GLASS') { m.transparent = true; m.opacity = 0.55; m.roughness = 0.05; }
    if (n === 'SC_LIGHT') { m.emissive = new THREE.Color(0xff7a00); m.emissiveIntensity = 0; }
    if (n === 'SC_TAIL') { m.emissive = new THREE.Color(0xff1a10); m.emissiveIntensity = 0.3; }
  }
  // Formula 1 (RB22)
  else if (n === 'chasis' || n === 'chassis2') { m.roughness = 0.3; m.metalness = 0.2; m.color.set(0xffffff); m.userData.livery = true; }
  else if (n === 'decal') { m.transparent = false; m.alphaTest = 0.45; m.roughness = 0.35; m.depthWrite = true; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; }
  else if (n === 'carbon') { m.roughness = 0.4; m.metalness = 0.35; m.color.set(0x9a9a9a); carbonWeave(m); }
  else if (/^F40_(Window|Glass)/.test(n)) { m.map = null; m.transparent = true; m.opacity = 0.4; m.color.set(0x141a22); m.roughness = 0.05; m.metalness = 0.3; }
  else if (n === 'super_brakelight' || n === 'super_signal_L') { m.emissive = new THREE.Color(n === 'super_brakelight' ? 0xff2a1a : 0xff7a10); m.emissiveIntensity = 0.4; }
  else if (n === 'F40_Chrome') { m.roughness = 0.15; m.metalness = 0.85; m.color.set(0x9aa0a8); }
  else if (/^fh_tire/.test(n)) { m.color.set(0x121214); m.roughness = 0.9; m.metalness = 0; }
  else if (/^fh_rim3|^fh_chrome/.test(n)) { m.color.set(0xb4b9c0); m.roughness = 0.3; m.metalness = 0.75; }
  else if (n === 'RRpbrAluminumSemiPolish') { m.map = null; m.color.set(0xb8bdc4); m.roughness = 0.3; m.metalness = 0.75; }
  else if (n === 'UNO_RIM') { m.roughness = 0.3; m.metalness = 0.75; }
  else if (n === 'glass') { m.map = null; m.transparent = true; m.opacity = 0.35; m.color.set(0x1a2230); m.roughness = 0.05; }
  else if (n === 'redbull_wheel_hub') { m.roughness = 0.35; m.metalness = 0.6; }
  else if (/^TIRE_/.test(n)) { m.roughness = 0.88; m.metalness = 0; }
  else if (n === 'mirrors') { m.roughness = 0.05; m.metalness = 0.9; m.color.set(0x9aa4b0); }
  else if (/^EXT_Windows|mm_windows$/.test(n)) { m.map = null; m.transparent = false; m.color.set(0x0c1118); m.roughness = 0.06; m.metalness = 0.65; }
  else if (/^EXT_RIM/.test(n)) { m.roughness = 0.3; m.metalness = 0.75; m.color.set(0x9aa0a8); }
  else if (/^MI_Tyre/.test(n)) { m.roughness = 0.9; m.metalness = 0; }
  else if (/Mechanics|CHASSIS|RADIATOR/.test(n)) { m.color.set(0x24262b); m.roughness = 0.7; }
  else if (/EXALTS/.test(n)) { m.color.set(0x8a8d93); m.roughness = 0.35; m.metalness = 0.8; }
  else if (/CALIPER/.test(n)) { m.color.set(0xd8231f); m.roughness = 0.4; m.metalness = 0.3; }
  else if (/Emissive_Light_Rear/.test(n)) { m.emissive = new THREE.Color(0xff2a1a); m.emissiveMap = m.map; m.emissiveIntensity = 0.5; }
  else if (/Emissive_Light_Front/.test(n)) { m.emissive = new THREE.Color(0xffffff); m.emissiveMap = m.map; m.emissiveIntensity = 0.35; }
  else if (/Glass_Emissive/.test(n)) { m.roughness = 0.05; m.metalness = 0.4; }
  else if (/Disc/.test(n)) { m.metalness = 0.6; m.roughness = 0.45; }
  // Renault R26 (2006)
  else if (/^WC(CARBODY|EXTRA0|EXTRA1|WING)$/.test(n)) { m.roughness = 0.26; m.metalness = 0.15; m.color.set(0xffffff); m.userData.livery = true; }
  else if (/^CARBFBD/.test(n)) { m.roughness = 0.42; m.metalness = 0.3; }
  else if (/^REN(RIM|SPOKES|HUB)$/.test(n)) { m.roughness = 0.35; m.metalness = 0.6; }
  else if (n === 'WGLASS' || n === 'WCWINDOW') { m.map = null; m.transparent = true; m.opacity = 0.4; m.color.set(0x1a2230); m.roughness = 0.05; }
  else if (n === 'MIRROR' || n === 'CHROME' || n === 'argent') { m.roughness = 0.1; m.metalness = 0.85; m.color.set(0xa0a8b0); }
  else if (n === 'Light') { m.emissive = new THREE.Color(0xff2a1a); m.emissiveMap = m.map; m.emissiveIntensity = 0.5; }
  // McLaren MP4/5 (1989)
  else if (n === 'body_mat') { m.roughness = 0.24; m.metalness = 0.1; m.color.set(0xffffff); m.userData.livery = true; }
  // Ferrari F2002 / F2004, Red Bull RB8: carrozzeria con la livrea
  else if (/^car_chassis\.0|^Meshpart16Mtl|^wccarbody\.|_ext_44\./.test(n)) { m.roughness = 0.24; m.metalness = 0.12; m.color.set(0xffffff); m.userData.livery = true; }
  else if (n === 'wheels_mat') { m.roughness = 0.62; m.metalness = 0.25; }
  else if (n === 'bottom_details_mat') { m.roughness = 0.5; m.metalness = 0.3; }
  else if (n === 'interior_mat') { m.roughness = 0.6; m.metalness = 0.1; }
  else if (n === 'glass_details_mat') { m.transparent = true; m.roughness = 0.05; m.metalness = 0.3; m.depthWrite = false; }
  if (m.map) m.map.anisotropy = 4;
  return m;
}

// classifica un triangolo (coordinate del gioco) nelle parti staccabili
// ali mobili: pezzi connessi delle geometrie (vertici uguali entro 0,2 mm); restituisce, per ogni geometria, l'indice
// del flap di ogni triangolo (-1 = parte fissa), o null se l'ala non ha flap separati
function flapSelect(geos, front) {
  const key = new Map(), par = [];
  const id = (x, y, z) => { const k = Math.round(x * 5000) + ',' + Math.round(y * 5000) + ',' + Math.round(z * 5000); let i = key.get(k); if (i == null) { i = par.length; par.push(i); key.set(k, i); } return i; };
  const find = a => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
  const tv = geos.map(g => { const P = g.attributes.position, n = P.count / 3 | 0, a = new Int32Array(n);
    for (let t = 0; t < n; t++) { const v = t * 3, i0 = id(P.getX(v), P.getY(v), P.getZ(v)), i1 = id(P.getX(v + 1), P.getY(v + 1), P.getZ(v + 1)), i2 = id(P.getX(v + 2), P.getY(v + 2), P.getZ(v + 2)); par[find(i1)] = find(i0); par[find(i2)] = find(i0); a[t] = i0; } return a; });
  const comps = new Map();
  geos.forEach((g, gi) => { const P = g.attributes.position; tv[gi].forEach((vi, t) => { const r = find(vi); let C = comps.get(r); if (!C) comps.set(r, C = { n: 0, lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] }); C.n++;
    for (let q = 0; q < 3; q++) { const v = t * 3 + q, p = [P.getX(v), P.getY(v), P.getZ(v)]; for (let k = 0; k < 3; k++) { C.lo[k] = Math.min(C.lo[k], p[k]); C.hi[k] = Math.max(C.hi[k], p[k]); } } }); });
  // (gioco: x avanti, y su, z di lato)
  const L = [...comps.entries()].map(([r, C]) => ({ r, ...C, span: C.hi[2] - C.lo[2], h: C.hi[1] - C.lo[1], ch: C.hi[0] - C.lo[0], cx: (C.lo[0] + C.hi[0]) / 2 }));
  const thin = L.filter(C => C.h < 0.22 && C.ch < 0.45), maxSpan = Math.max(0, ...thin.map(C => C.span));
  const el = thin.filter(C => C.span >= 0.75 * maxSpan && maxSpan > 0.3);
  if (el.length < 2) return null;
  const main = el.reduce((a, b) => (b.cx > a.cx ? b : a));
  const flaps = el.filter(C => C !== main && C.cx < main.cx && C.span >= (front ? 1.0 : 0.9) && C.n >= 20);
  if (!flaps.length) return null;
  const idx = new Map(flaps.map((C, k) => [C.r, k]));
  return { ids: tv.map(a => Int16Array.from(a, vi => idx.has(find(vi)) ? idx.get(find(vi)) : -1)) };
}
// divide una geometria (triangoli separati) per indice di gruppo di ogni triangolo
function splitByIds(g, ids) {
  const by = {};
  ids.forEach((k, t) => { (by[k] || (by[k] = [])).push(t * 3); });
  const out = {};
  for (const [k, list] of Object.entries(by)) {
    const geo = new THREE.BufferGeometry();
    for (const [name, attr] of Object.entries(g.attributes)) {
      const isz = attr.itemSize, arr = new attr.array.constructor(list.length * 3 * isz);
      list.forEach((v, t) => { for (let q = 0; q < 3; q++) for (let c = 0; c < isz; c++) arr[(t * 3 + q) * isz + c] = attr.array[(v + q) * isz + c]; });
      geo.setAttribute(name, new THREE.BufferAttribute(arr, isz, attr.normalized));
    }
    out[k] = geo;
  }
  return out;
}
// divide una geometria (triangoli separati) in due: quelli col centro che soddisfa la condizione e gli altri
function splitGeo(g, pred) {
  const src = g.index ? g.toNonIndexed() : g, P = src.attributes.position, n = P.count, A = [], B = [];
  for (let v = 0; v < n; v += 3) {
    const cx = (P.getX(v) + P.getX(v + 1) + P.getX(v + 2)) / 3, cy = (P.getY(v) + P.getY(v + 1) + P.getY(v + 2)) / 3, cz = (P.getZ(v) + P.getZ(v + 1) + P.getZ(v + 2)) / 3;
    const ux = P.getX(v + 1) - P.getX(v), uy = P.getY(v + 1) - P.getY(v), uz = P.getZ(v + 1) - P.getZ(v), wx = P.getX(v + 2) - P.getX(v), wy = P.getY(v + 2) - P.getY(v), wz = P.getZ(v + 2) - P.getZ(v);
    const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, nl = Math.hypot(nx, ny, nz) || 1;
    (pred(cx, cy, cz, nx / nl, ny / nl, nz / nl) ? A : B).push(v);
  }
  const make = list => {
    if (!list.length) return null;
    const out = new THREE.BufferGeometry();
    for (const [name, attr] of Object.entries(src.attributes)) {
      const isz = attr.itemSize, arr = new attr.array.constructor(list.length * 3 * isz);
      list.forEach((v, t) => { for (let q = 0; q < 3; q++) for (let c = 0; c < isz; c++) arr[(t * 3 + q) * isz + c] = attr.array[(v + q) * isz + c]; });
      out.setAttribute(name, new THREE.BufferAttribute(arr, isz, attr.normalized));
    }
    return out;
  };
  return [make(A), make(B)];
}
function partOf(cx, cy, cz, kind) {
  if (kind === 'kart' || kind === 'nascar' || kind === 'indy' || kind === 'hyper' || ROAD_K.includes(kind)) return 'body';
  if (kind === 'f1') {
    // RB22: ala posteriore sopra il diffusore, ala anteriore bassa davanti alle ruote
    if (cx < -1.72 && cy > 0.2) return 'rw';
    if (cx > 2.02 && cy < 0.12) {
      if (Math.abs(cz) > 0.78) return cz < 0 ? 'fwLe' : 'fwRe';
      return cz < 0 ? 'fwL' : 'fwR';
    }
    return 'body';
  }
  const W = CLASSICS[kind] && CLASSICS[kind].wings;
  if (W) {
    // F2002, F2004, RB8: ala anteriore bassa davanti alle ruote, alettone alto in coda
    if (cx < W[2] && cy > W[3]) return 'rw';
    if (cx > W[0] && cy < W[1]) {
      if (Math.abs(cz) > 0.6) return cz < 0 ? 'fwLe' : 'fwRe';
      return cz < 0 ? 'fwL' : 'fwR';
    }
    return 'body';
  }
  if (kind === 'mp45') {
    // MP4/5: ala anteriore larga e bassa davanti alle ruote, alettone alto dietro le ruote posteriori
    if (cx < -1.62 && cy > 0.42) return 'rw';
    if (cx > 1.9 && cy < -0.1) {
      if (Math.abs(cz) > 0.62) return cz < 0 ? 'fwLe' : 'fwRe';
      return cz < 0 ? 'fwL' : 'fwR';
    }
    return 'body';
  }
  if (kind === 'r26') {
    // R26: ala anteriore bassa davanti alle ruote (alette laterali oltre 0,6 m), ala posteriore alta dietro
    if (cx < -1.9 && cy > 0.18) return 'rw';
    if (cx > 1.92 && cy < -0.02) {
      if (Math.abs(cz) > 0.6) return cz < 0 ? 'fwLe' : 'fwRe';
      return cz < 0 ? 'fwL' : 'fwR';
    }
    return 'body';
  }
  if (cx < -1.98 && cy > 0.42) return 'rw';                       // alettone (sopra il cofano posteriore)
  if (cx > 2.08 && cy < -0.24) {                                   // splitter anteriore
    if (Math.abs(cz) > 0.72) return cz < 0 ? 'fwLe' : 'fwRe';
    return cz < 0 ? 'fwL' : 'fwR';
  }
  return 'body';
}

// modelli col muso dalla parte sbagliata (controllati sulle foto del garage di tutte le vetture)
const REVERSED_KINDS = new Set(['stratos']);
const WHEEL_OPP = { LF: 'RR', RF: 'LR', LR: 'RF', RR: 'LF' };
function prepare(scene, lowPoly, kind = 'gt') {
  if (kind === 'moto') return prepareMoto(scene, lowPoly);
  scene.updateMatrixWorld(true);
  // modello: Y in alto, muso verso +Z, sinistra verso +X  ->  gioco: muso +X, destra +Z
  // (modelli convertiti girati al contrario: si girano di altri 180°, e le ruote cambiano posto)
  const flip = REVERSED_KINDS.has(kind);
  const T = new THREE.Matrix4().makeRotationY(flip ? -Math.PI / 2 : Math.PI / 2);
  T.premultiply(new THREE.Matrix4().makeTranslation(0, -(cgOf(kind) + 0.02) - 0.02, 0));
  const mats = new Map();
  const matFor = src => { if (!mats.has(src)) mats.set(src, tuneMaterial(src)); return mats.get(src); };
  const parts = { body: [], rw: [], fwL: [], fwR: [], fwLe: [], fwRe: [], pop: [] };
  const wheels = [[], [], [], []];
  const tmp = new THREE.Vector3();
  // Mazda MX-5: i due fari a scomparsa (gruppetti sopra il muso, davanti al cofano) girano su un perno comune
  const POP = kind === 'mx5' ? { x0: 1.47, x1: 1.8, z0: 0.34, z1: 0.8, y0: 0.6 - (cgOf(kind) + 0.04) } : null;
  scene.traverse(o => {
    if (!o.isMesh) return;
    let g = o.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(T, o.matrixWorld));
    if (lowPoly) g = toCreasedNormals(g, 0.6);
    const mat = matFor(o.material);
    const w = (o.name || '').match(/WHEEL_(LF|RF|LR|RR)_(RIM|TIRE|DISC)/) || (o.parent && (o.parent.name || '').match(/WHEEL_(LF|RF|LR|RR)_(RIM|TIRE|DISC)/));
    if (w) { wheels[WHEEL_IDX[flip ? WHEEL_OPP[w[1]] : w[1]]].push({ g, mat, kind: w[2] }); return; }
    // aerodinamica attiva (SRT Tomahawk): pannelli mobili, uno per lato, che si aprono in frenata
    const ae = (o.name || '').match(/^AERO_([A-Z]+)_/) || (o.parent && (o.parent.name || '').match(/^AERO_([A-Z]+)_/));
    if (ae) {
      g.computeBoundingBox(); const cz = (g.boundingBox.min.z + g.boundingBox.max.z) / 2;
      const key = ae[1] === 'SP' ? 'SP' : ae[1] + (cz < 0 ? 'L' : 'R');
      (parts.aero || (parts.aero = {}))[key] = [...((parts.aero || {})[key] || []), { g, mat }];
      return;
    }
    // carrozzeria: i triangoli vanno nelle parti staccabili in base alla posizione
    if (g.index) g = g.toNonIndexed();
    const P = g.attributes.position, n = P.count;
    const buckets = {};
    for (let v = 0; v < n; v += 3) {
      tmp.set(0, 0, 0);
      for (let q = 0; q < 3; q++) tmp.x += P.getX(v + q) / 3, tmp.y += P.getY(v + q) / 3, tmp.z += P.getZ(v + q) / 3;
      const k = POP && tmp.x > POP.x0 && tmp.x < POP.x1 && Math.abs(tmp.z) > POP.z0 && Math.abs(tmp.z) < POP.z1 && tmp.y > POP.y0 ? 'pop' : kind !== 'gt' ? partOf(tmp.x, tmp.y, tmp.z, kind) : mat.name === 'PAINT' || /Details|Mechanics|CHASSIS/.test(mat.name) ? partOf(tmp.x, tmp.y, tmp.z) : 'body';
      (buckets[k] || (buckets[k] = [])).push(v);
    }
    for (const [k, list] of Object.entries(buckets)) {
      const sub = new THREE.BufferGeometry();
      for (const [name, attr] of Object.entries(g.attributes)) {
        const isz = attr.itemSize, arr = new attr.array.constructor(list.length * 3 * isz);
        list.forEach((v, t) => { for (let q = 0; q < 3; q++) for (let c = 0; c < isz; c++) arr[(t * 3 + q) * isz + c] = attr.array[(v + q) * isz + c]; });
        sub.setAttribute(name, new THREE.BufferAttribute(arr, isz, attr.normalized));
      }
      parts[k].push({ g: sub, mat });
    }
  });
  // centri delle ruote dalle gomme
  const wheelInfo = wheels.map(list => {
    // tutta la gomma, non solo il primo pezzo (se è divisa in più parti il centro di un pezzo non è l'asse e la ruota "balla")
    // (partendo dal pezzo più grande: i pezzetti di carrozzeria finiti nella gomma, fuori dalla ruota, non contano)
    const tyres = list.filter(p => p.kind === 'TIRE'), src = tyres.length ? tyres : [list[0]];
    for (const p of src) p.g.computeBoundingBox();
    const dia = p => p.g.boundingBox.min.distanceTo(p.g.boundingBox.max);
    const big = src.reduce((a, p) => dia(p) > dia(a) ? p : a, src[0]);
    const box = big.g.boundingBox.clone(), lim = box.clone().expandByScalar(0.03), pc = new THREE.Vector3();
    for (const p of src) if (p !== big && lim.containsPoint(p.g.boundingBox.getCenter(pc))) box.union(p.g.boundingBox);
    const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
    return { center: c, radius: s.y / 2, width: s.z, list: list.map(p => ({ g: p.g.clone().translate(-c.x, -c.y, -c.z), mat: p.mat, kind: p.kind })) };
  });
  return { parts, wheelInfo, mats, kind, popPivot: POP ? new THREE.Vector3(1.49, POP.y0 + 0.02, 0) : null };
}

// Livree alternative: la grafica originale viene ridipinta. Le parti gialle prendono il colore
// della squadra (mantenendo ombre e motivi), loghi e scritte restano; le vetture con colore
// scuro hanno le parti nere nel colore secondario.
const liveryCache = new Map();
// kart: le parti blu della carenatura prendono il colore della squadra, quelle gialle il secondo colore
// (NASCAR: il blu prende il colore della squadra, il rosso il secondo colore)
function liveryKart(base, primary, accent, size = 1024, nas = false) {
  const key = (nas ? 'n' : 'k') + primary + '_' + accent + '_' + size;
  if (liveryCache.has(key)) return liveryCache.get(key);
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(base.image, 0, 0, size, size);
  const img = g.getImageData(0, 0, size, size), d = img.data;
  const P = new THREE.Color(primary), A = new THREE.Color(accent), hsl = {};
  const tmp = new THREE.Color();
  for (let i = 0; i < d.length; i += 4) {
    tmp.setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255); tmp.getHSL(hsl);
    if (hsl.s < 0.35) continue;
    const h = hsl.h * 360;
    const T = h > 190 && h < 240 ? P : nas ? (h < 15 || h > 340 ? A : null) : h > 30 && h < 60 ? A : null;
    if (!T) continue;
    // si tiene la luminosità del disegno (graffi, ombre) con il colore nuovo
    const k = Math.min(1.6, hsl.l / (h > 190 ? 0.32 : nas ? 0.45 : 0.55));
    d[i] = Math.min(255, T.r * 255 * k); d[i + 1] = Math.min(255, T.g * 255 * k); d[i + 2] = Math.min(255, T.b * 255 * k);
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.flipY = base.flipY; t.colorSpace = base.colorSpace; t.anisotropy = 4;
  liveryCache.set(key, t);
  return t;
}
// IndyCar: la livrea Penske (rosso, giallo/arancio Shell, bianco): il rosso prende il colore della squadra,
// il giallo e l'arancio il secondo colore; bianco, scritte e loghi restano
function liveryIndy(base, primary, accent, size = 1024) {
  const key = 'indy' + primary + '_' + accent + '_' + size;
  if (liveryCache.has(key)) return liveryCache.get(key);
  const sz = Math.min(size, base.image.width || size);
  const c = document.createElement('canvas'); c.width = c.height = sz;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(base.image, 0, 0, sz, sz);
  const img = g.getImageData(0, 0, sz, sz), d = img.data;
  const P = new THREE.Color(primary), A = new THREE.Color(accent), hsl = {}, tmp = new THREE.Color();
  P.convertLinearToSRGB(); A.convertLinearToSRGB();
  for (let i = 0; i < d.length; i += 4) {
    tmp.setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255); tmp.getHSL(hsl);
    if (hsl.s < 0.4 || hsl.l < 0.12) continue;
    const h = hsl.h * 360;
    // rosso (0–14°) → squadra; arancio e giallo (15–62°) → secondo colore, con un passaggio morbido come nella livrea
    let T = null, k = 1;
    if (h < 14 || h > 340) { T = P; k = Math.min(1.35, hsl.l / 0.45); }
    else if (h < 62) { T = A; k = Math.min(1.35, hsl.l / 0.5); }
    if (!T) continue;
    d[i] = Math.min(255, T.r * 255 * k); d[i + 1] = Math.min(255, T.g * 255 * k); d[i + 2] = Math.min(255, T.b * 255 * k);
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.flipY = base.flipY; t.colorSpace = base.colorSpace; t.anisotropy = 4;
  t.wrapS = base.wrapS; t.wrapT = base.wrapT; t.channel = base.channel;
  liveryCache.set(key, t);
  return t;
}
// kart: il pilota seduto (tuta nel colore della squadra, casco nel secondo colore)
function kartDriver(gy, suitCol, helmetCol, ghostMat) {
  const grp = new THREE.Group();
  const suit = ghostMat || new THREE.MeshStandardMaterial({ color: suitCol, roughness: 0.75 });
  const dark = ghostMat || new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.8 });
  const hm = ghostMat || new THREE.MeshStandardMaterial({ color: helmetCol, roughness: 0.25, metalness: 0.2 });
  const visor = ghostMat || new THREE.MeshStandardMaterial({ color: 0x0a0c10, roughness: 0.05, metalness: 0.8 });
  const seg = (a, b, r, m) => {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), L = A.distanceTo(B);
    const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(r, L, 4, 10), m);
    mesh.position.copy(A).add(B).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
    mesh.castShadow = !ghostMat; grp.add(mesh); return mesh;
  };
  const y = v => gy + v;
  // busto un po' inclinato indietro, spalle, braccia al volante, gambe distese verso i pedali
  seg([-0.22, y(0.2), 0], [-0.3, y(0.58), 0], 0.15, suit);
  for (const s of [-1, 1]) {
    seg([-0.29, y(0.6), s * 0.17], [-0.06, y(0.43), s * 0.2], 0.045, suit);      // braccio
    seg([-0.06, y(0.43), s * 0.2], [0.14, y(0.42), s * 0.15], 0.04, suit);       // avambraccio
    seg([-0.12, y(0.17), s * 0.1], [0.3, y(0.24), s * 0.12], 0.07, suit);        // coscia
    seg([0.3, y(0.24), s * 0.12], [0.58, y(0.16), s * 0.12], 0.055, suit);       // gamba
    seg([0.58, y(0.16), s * 0.12], [0.62, y(0.24), s * 0.12], 0.04, dark);       // scarpa
  }
  // tuta e scarpe: un solo pezzo per materiale (meno oggetti da disegnare con 20 kart in pista)
  const byMat = new Map();
  for (const m of [...grp.children]) { m.updateMatrix(); const g = m.geometry.clone().applyMatrix4(m.matrix); if (!byMat.has(m.material)) byMat.set(m.material, []); byMat.get(m.material).push(g); grp.remove(m); }
  for (const [mat, list] of byMat) { const mm = new THREE.Mesh(mergeGeometries(list), mat); mm.castShadow = !ghostMat; grp.add(mm); }
  const h = new THREE.Mesh(new THREE.SphereGeometry(0.135, 20, 14), hm);
  h.scale.set(1.1, 1, 1); h.position.set(-0.27, y(0.8), 0); h.castShadow = !ghostMat;
  const v = new THREE.Mesh(new THREE.SphereGeometry(0.137, 20, 8, Math.PI - 0.9, 1.8, 1.15, 0.5), visor);
  h.add(v); grp.add(h);
  return grp;
}
function liveryVariant(base, primary, accent, size = 512) {
  const key = primary + '_' + accent;
  if (liveryCache.has(key)) return liveryCache.get(key);
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(base.image, 0, 0, size, size);
  const img = g.getImageData(0, 0, size, size), d = img.data;
  const P = new THREE.Color(primary), A = new THREE.Color(accent);
  const toS = v => Math.round(Math.pow(Math.max(0, Math.min(1, v)), 1 / 2.2) * 255);
  const pr = Math.pow(P.r, 1), lumP = 0.3 * P.r + 0.59 * P.g + 0.11 * P.b;
  const darkTeam = lumP < 0.06;
  void pr;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i] / 255, gg = d[i + 1] / 255, b = d[i + 2] / 255;
    const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), l = (mx + mn) / 2, ch = mx - mn;
    const s = ch === 0 ? 0 : ch / (1 - Math.abs(2 * l - 1));
    let h = 0;
    if (ch > 0) h = mx === r ? ((gg - b) / ch) % 6 : mx === gg ? (b - r) / ch + 2 : (r - gg) / ch + 4;
    h *= 60; if (h < 0) h += 360;
    // giallo/oro della livrea -> colore squadra (la luminosità relativa conserva i motivi)
    const yellow = h > 28 && h < 68 && s > 0.35 && l > 0.12;
    if (yellow) {
      const k = Math.min(1.25, l / 0.5);
      d[i] = toS(P.r * k); d[i + 1] = toS(P.g * k); d[i + 2] = toS(P.b * k);
    } else if (darkTeam && l < 0.13 && s < 0.35) {
      const k = 0.55 + l * 3;
      d[i] = toS(A.r * k); d[i + 1] = toS(A.g * k); d[i + 2] = toS(A.b * k);
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.flipY = false; t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.channel = base.channel; t.anisotropy = 4;
  liveryCache.set(key, t);
  return t;
}

// Livrea F1: il nero/blu notte della carrozzeria prende il colore della squadra, l'arancio dei
// cerchi il colore secondario, il rosso diventa bianco; scritte e loghi bianchi restano.
function liveryF1(base, primary, accent, size = 1024) {
  const key = 'f1_' + base.uuid + '_' + primary + '_' + accent;
  if (liveryCache.has(key)) return liveryCache.get(key);
  const sz = Math.min(size, base.image.width || size);
  const c = document.createElement('canvas'); c.width = c.height = sz;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(base.image, 0, 0, sz, sz);
  const img = g.getImageData(0, 0, sz, sz), d = img.data;
  const P = new THREE.Color(primary), A = new THREE.Color(accent);
  const toS = v => Math.round(Math.pow(Math.max(0, Math.min(1, v)), 1 / 2.2) * 255);
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i] / 255, gg = d[i + 1] / 255, b = d[i + 2] / 255;
    const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), l = (mx + mn) / 2, ch = mx - mn;
    const sat = ch === 0 ? 0 : ch / (1 - Math.abs(2 * l - 1));
    let h = 0;
    if (ch > 0) h = mx === r ? ((gg - b) / ch) % 6 : mx === gg ? (b - r) / ch + 2 : (r - gg) / ch + 4;
    h *= 60; if (h < 0) h += 360;
    if (l < 0.16 && (sat < 0.5 || mx < 0.12)) {                    // base scura -> colore squadra
      const k = 0.78 + l * 1.6;
      d[i] = toS(P.r * k); d[i + 1] = toS(P.g * k); d[i + 2] = toS(P.b * k);
    } else if (sat > 0.45 && h > 18 && h < 50 && l > 0.2) {       // arancio -> secondario
      const k = Math.min(1.2, l / 0.48);
      d[i] = toS(A.r * k); d[i + 1] = toS(A.g * k); d[i + 2] = toS(A.b * k);
    } else if (sat > 0.45 && (h < 18 || h > 335) && l > 0.15) {    // rosso (toro, filetti) -> bianco
      const k = Math.min(1, 0.55 + l);
      d[i] = d[i + 1] = d[i + 2] = toS(0.92 * k);
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.flipY = false; t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = base.wrapS; t.wrapT = base.wrapT; t.channel = base.channel; t.anisotropy = 4;
  liveryCache.set(key, t);
  return t;
}

// Livrea R26 per le altre squadre del 2006: azzurro -> colore principale, blu scuro -> secondo,
// giallo -> terzo (le sfumature restano). La Renault tiene la grafica del modello.
function liveryR26(base, cols, size = 1024) {
  const key = 'r26_' + base.uuid + '_' + cols.join('_') + '_' + size;
  if (liveryCache.has(key)) return liveryCache.get(key);
  const sz = Math.min(size, base.image.width || size);
  const c = document.createElement('canvas'); c.width = c.height = sz;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(base.image, 0, 0, sz, sz);
  const img = g.getImageData(0, 0, sz, sz), d = img.data;
  const [Az, Nv, Ye] = cols.map(x => new THREE.Color(x));
  const toS = v => Math.round(Math.pow(Math.max(0, Math.min(1, v)), 1 / 2.2) * 255);
  const put = (i, C, k) => { d[i] = toS(C.r * k); d[i + 1] = toS(C.g * k); d[i + 2] = toS(C.b * k); };
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i] / 255, gg = d[i + 1] / 255, b = d[i + 2] / 255;
    const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), l = (mx + mn) / 2, ch = mx - mn;
    const sat = ch === 0 ? 0 : ch / (1 - Math.abs(2 * l - 1));
    let h = 0;
    if (ch > 0) h = mx === r ? ((gg - b) / ch) % 6 : mx === gg ? (b - r) / ch + 2 : (r - gg) / ch + 4;
    h *= 60; if (h < 0) h += 360;
    if (sat > 0.35 && h > 185 && h < 212 && l > 0.14) put(i, Az, Math.min(1.1, 0.35 + l * 0.95));          // azzurro
    else if (sat > 0.3 && h >= 212 && h < 262 && mx > 0.08) put(i, Nv, Math.min(1.1, 0.55 + l * 1.6));      // blu scuro
    else if (sat > 0.4 && h > 36 && h < 80 && l > 0.1) put(i, Ye, Math.min(1.1, 0.3 + l));                  // giallo
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.flipY = false; t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = base.wrapS; t.wrapT = base.wrapT; t.channel = base.channel; t.anisotropy = 4;
  liveryCache.set(key, t);
  return t;
}

// Livrea MP4/5 per le altre squadre del 1989: rosso -> primo colore, bianco -> secondo
// (nero, scritte e numeri restano). La McLaren tiene la grafica del modello.
// livrea senza scritte dello sponsor per le altre squadre (le scritte Marlboro restano solo sulla McLaren)
let mp45Rivals = null;
function loadRivalsLivery() {
  // scaricata come dati e decodificata qui: un'immagine "di un altro sito" (githack la rimanda su GitHub)
  // Safari non la lascerebbe leggere
  if (!mp45Rivals) mp45Rivals = fetch('assets/mp45_rivals.jpg').then(r => r.ok ? r.blob() : null).then(b => b ? createImageBitmap(b) : null).catch(() => null);
  return mp45Rivals;
}
let mp45RivalsImg = null;
function liveryMP45(base, cols, size = 1024) {
  const key = 'mp45_' + base.uuid + '_' + cols.join('_') + '_' + size;
  if (liveryCache.has(key)) return liveryCache.get(key);
  const sz = Math.min(size, base.image.width || size);
  const c = document.createElement('canvas'); c.width = c.height = sz;
  const g = c.getContext('2d', { willReadFrequently: true });
  let img;
  // Safari non lascia leggere i pixel di un'immagine arrivata da un altro dominio (githack la rimanda su GitHub):
  // in quel caso si riprova con la texture del modello, e se non va si tiene la livrea originale
  try { g.drawImage(mp45RivalsImg || base.image, 0, 0, sz, sz); img = g.getImageData(0, 0, sz, sz); }
  catch (e) {
    try { g.clearRect(0, 0, sz, sz); g.drawImage(base.image, 0, 0, sz, sz); img = g.getImageData(0, 0, sz, sz); }
    catch (e2) { console.warn('livrea MP4/5 non ricolorabile', e2); liveryCache.set(key, base); return base; }
  }
  const d = img.data;
  const [P, Q] = cols.map(x => new THREE.Color(x));
  const toS = v => Math.round(Math.pow(Math.max(0, Math.min(1, v)), 1 / 2.2) * 255);
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i] / 255, gg = d[i + 1] / 255, b = d[i + 2] / 255, mx = Math.max(r, gg, b), mn = Math.min(r, gg, b);
    if (r > 0.45 && r - gg > 0.3 && r - b > 0.3) { const k = 0.4 + r * 0.7; d[i] = toS(P.r * k); d[i + 1] = toS(P.g * k); d[i + 2] = toS(P.b * k); }
    else if (mn > 0.72 && mx - mn < 0.08) { const k = 0.25 + mn * 0.8; d[i] = toS(Q.r * k); d[i + 1] = toS(Q.g * k); d[i + 2] = toS(Q.b * k); }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.flipY = false; t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = base.wrapS; t.wrapT = base.wrapT; t.channel = base.channel; t.anisotropy = 4;
  liveryCache.set(key, t);
  return t;
}

// Livree delle altre squadre (F2002, F2004, RB8): i colori della livrea originale (rosso, bianco, blu scuro,
// giallo) diventano quelli della squadra; nero, carbonio e scritte piccole restano
function liveryRecolor(base, map, size = 1024) {
  const key = 'rc_' + base.uuid + '_' + JSON.stringify(map) + '_' + size;
  if (liveryCache.has(key)) return liveryCache.get(key);
  const sz = Math.min(size, base.image.width || size);
  const c = document.createElement('canvas'); c.width = c.height = sz;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(base.image, 0, 0, sz, sz);
  const img = g.getImageData(0, 0, sz, sz), d = img.data;
  const C = {}; for (const [k, v] of Object.entries(map)) C[k] = new THREE.Color(v);
  const toS = v => Math.round(Math.pow(Math.max(0, Math.min(1, v)), 1 / 2.2) * 255);
  const put = (i, col, k) => { d[i] = toS(col.r * k); d[i + 1] = toS(col.g * k); d[i + 2] = toS(col.b * k); };
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i] / 255, gg = d[i + 1] / 255, b = d[i + 2] / 255;
    const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), l = (mx + mn) / 2, ch = mx - mn;
    const sat = ch === 0 ? 0 : ch / (1 - Math.abs(2 * l - 1));
    let h = 0;
    if (ch > 0) h = mx === r ? ((gg - b) / ch) % 6 : mx === gg ? (b - r) / ch + 2 : (r - gg) / ch + 4;
    h *= 60; if (h < 0) h += 360;
    if (C.red && sat > 0.45 && (h < 18 || h > 340) && mx > 0.25) put(i, C.red, Math.min(1.15, 0.35 + mx * 0.85));
    else if (C.white && mn > 0.72 && ch < 0.1) put(i, C.white, 0.25 + mn * 0.8);
    else if (C.navy && sat > 0.25 && h > 205 && h < 265 && mx > 0.06 && l < 0.4) put(i, C.navy, Math.min(1.2, 0.55 + l * 1.8));
    else if (C.yellow && sat > 0.45 && h > 38 && h < 70 && l > 0.2) put(i, C.yellow, Math.min(1.1, 0.3 + l));
    else if (C.teal && sat > 0.4 && h > 160 && h < 192 && l > 0.15) put(i, C.teal, Math.min(1.15, 0.3 + l * 1.1));
    else if (C.dark && l < 0.24 && sat < 0.35) put(i, C.dark, 0.55 + l * 2.2);
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.flipY = false; t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = base.wrapS; t.wrapT = base.wrapT; t.channel = base.channel; t.anisotropy = 4;
  liveryCache.set(key, t);
  return t;
}

// crea una vettura con la stessa interfaccia di createCar() (carModel.js)
export function createGT(opts = {}) {
  if ((opts.kind || CAR_CLASS) === 'moto' && !opts.safety) return createMoto(opts);
  const V = templates.V || {}, vv = opts.variant && opts.variant !== 'gt3r' && !opts.safety && !opts.ghost && (!opts.kind || opts.kind === 'gt' || opts.kind === 'hyper') ? opts.variant : null;
  const vtpl = vv ? (opts.lod === 'mid' ? V[vv + '_mid'] || V[vv + '_hi'] : V[vv + '_hi'] || V[vv + '_mid']) : null;
  // F1 2026: la squadra ha il suo modello vero (se è già arrivato): niente ridipintura
  const ftpl = opts.team && !opts.ghost && !opts.safety && (!opts.kind || opts.kind === 'f1') ? f1TeamTpl(opts.team.id, opts.lod) : null;
  const tpl = ftpl || vtpl || (opts.kind && opts.kind !== CAR_CLASS ? templates['x_' + opts.kind] : opts.safety ? templates.gtMid : opts.lod === 'mid' ? templates.mid : templates.hi);
  const ghost = !!opts.ghost;
  const ghostMat = ghost ? new THREE.MeshBasicMaterial({ color: 0x7fd8ff, transparent: true, opacity: 0.28, depthWrite: false }) : null;
  const paint = tpl.mats.get([...tpl.mats.keys()].find(k => tpl.mats.get(k).name === 'PAINT'));
  const myPaint = paint ? paint.clone() : null;
  // livrea: quella originale (Manthey #91 / Red Bull) oppure ridipinta con i colori della squadra
  // (le altre GT3 tengono la loro livrea)
  if (myPaint && opts.primary != null && myPaint.map && !tpl.variant && tpl.kind !== 'hyper' && !ROAD_K.includes(tpl.kind)) myPaint.map = tpl.kind === 'indy' ? liveryIndy(myPaint.map, opts.primary, opts.accent ?? 0xffffff, opts.lod === 'mid' ? 512 : 1024) : tpl.kind === 'kart' || tpl.kind === 'nascar' ? liveryKart(myPaint.map, opts.primary, opts.accent ?? 0xffffff, opts.lod === 'mid' ? 512 : 1024, tpl.kind === 'nascar') : liveryVariant(myPaint.map, opts.primary, opts.accent ?? 0xffffff);
  // stradali: vernice tinta unita (rosso Ferrari per la F40, rosso Fiat per la Uno, o il colore scelto)
  // (colore di serie null: si tiene la vernice del modello, con le sue scritte, finché non se ne sceglie un altro)
  if (myPaint && ROAD_K.includes(tpl.kind) && (opts.primary != null || ROAD_PAINT[tpl.kind] != null)) { myPaint.map = null; myPaint.color.set(opts.primary ?? ROAD_PAINT[tpl.kind]); }
  // la SLS è bianca: gli avversari la hanno nel loro colore
  if (myPaint && opts.primary != null && tpl.variant === 'sls') myPaint.color.set(opts.primary);
  const swap = new Map();
  if (tpl.kind === 'f2002' || tpl.kind === 'f2004' || tpl.kind === 'rb8' || tpl.kind === 'w11') {
    // la vera con la sua livrea, le altre squadre di quella stagione ridipinte
    if (opts.team && opts.team.recolor) for (const m of tpl.mats.values()) if (m.userData.livery && m.map) {
      const c = m.clone(); c.map = liveryRecolor(m.map, opts.team.recolor, opts.lod === 'mid' ? 512 : 1024); swap.set(m, c);
    }
  } else if (tpl.kind === 'mp45') {
    // MP4/5: McLaren con la livrea del modello, le altre squadre del 1989 ridipinte con i loro colori
    if (opts.team && opts.team.mp45) for (const m of tpl.mats.values()) if (m.userData.livery && m.map) {
      const c = m.clone(); c.map = liveryMP45(m.map, opts.team.mp45, opts.lod === 'mid' ? 512 : 1024); swap.set(m, c);
    }
  } else if (tpl.kind === 'r26') {
    // R26: Renault con la livrea del modello, le altre squadre 2006 ridipinte con i loro colori
    if (opts.team && opts.team.r26) for (const m of tpl.mats.values()) if (m.userData.livery && m.map) {
      const c = m.clone(); c.map = liveryR26(m.map, opts.team.r26, opts.lod === 'mid' ? 512 : 1024); swap.set(m, c);
    }
  } else if (tpl.kind === 'f1' && !tpl.variant && (opts.team || PUBLIC) && !(opts.team && opts.team.original)) {
    // scuderia vera: carrozzeria e ali ridipinte, niente adesivi Red Bull
    // (edizione pubblica: sempre ridipinta, anche senza squadra)
    const size = opts.lod === 'mid' ? 512 : 1024, team = opts.team || TEAMS_2026[0];
    for (const m of tpl.mats.values()) {
      if ((m.name === 'chasis' || m.name === 'chassis2') && m.map) {
        const tex = liveryTexture(team, m.name, size, m.map);
        if (tex) { const c = m.clone(); c.map = tex; c.roughness = team.gloss ? 0.22 : 0.42; swap.set(m, c); }
      } else if (m.name === 'decal') { const c = m.clone(); c.visible = false; swap.set(m, c); }
    }
  } else if (tpl.kind === 'f1' && !tpl.variant && opts.primary != null && !(opts.team && opts.team.original)) {
    for (const m of tpl.mats.values()) if (m.userData.livery && m.map) {
      const c = m.clone(); c.map = liveryF1(m.map, opts.primary, opts.accent ?? 0xffffff, opts.lod === 'mid' ? 512 : 1024); swap.set(m, c);
    }
  }
  // edizione pubblica: via scritte e loghi veri rimasti nelle texture del modello (sponsor, gomme, vetro, vernice GT)
  if (PUBLIC) for (const m of tpl.mats.values()) {
    if (swap.has(m) && m.name !== 'decal') continue;
    const n = m.name || '';
    if (/^(redbull_detail|decal|EXT_Banner)$/.test(n)) { const c = m.clone(); c.visible = false; swap.set(m, c); }
    else if (/^TIRE_SIDES$|^MI_Tyre/.test(n)) { const c = m.clone(); c.map = null; c.color.set(0x1b1b1d); swap.set(m, c); }
  }
  if (PUBLIC && myPaint) { myPaint.map = null; myPaint.color.set(opts.primary ?? 0xff8a1c); myPaint.roughness = 0.28; myPaint.metalness = 0.35; if (myPaint.clearcoat !== undefined) myPaint.clearcoat = 1; myPaint.needsUpdate = true; }
  const stripe = new THREE.MeshStandardMaterial({ color: 0xf5c518, roughness: 0.6 });
  const sidewall = ghost ? null : new THREE.MeshStandardMaterial({ map: sidewallTex(), color: 0xf5c518, transparent: true, depthWrite: false, roughness: 0.7,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  // altezza della carrozzeria (per lo sporco che sale dal basso)
  if (!tpl.yr) {
    const b = new THREE.Box3();
    for (const p of tpl.parts.body) { p.g.computeBoundingBox(); b.union(p.g.boundingBox); }
    const w0 = tpl.wheelInfo[0];
    tpl.yr = [w0.center.y - w0.radius, b.max.y];
  }
  const M = m => ghost ? ghostMat : (m === paint ? myPaint : swap.get(m) || m);
  const root = new THREE.Group(), body = new THREE.Group();
  body.rotation.order = 'YZX';
  body.scale.setScalar(CAR_SCALE);
  root.add(body);
  const mk = (g, m, parent) => { const mesh = new THREE.Mesh(g, M(m)); mesh.castShadow = !ghost; mesh.receiveShadow = !ghost; parent.add(mesh); return mesh; };
  for (const p of tpl.parts.body) mk(p.g, p.mat, body);
  // splitter (due metà con le alette laterali) e alettone: gruppi staccabili
  // F1 2026: ali mobili. Nei modelli 3D ogni elemento dell'ala è un pezzo a sé: si cercano i pezzi "connessi" e,
  // tra quelli sottili e larghi quanto l'ala, il più avanti è il profilo principale (fermo), quelli dietro sono i flap
  // che si appiattiscono in rettilineo girando sul loro bordo d'uscita. Se il modello ha l'ala tutta in un pezzo
  // (alcune squadre) l'ala resta ferma: meglio che muovere i pezzi sbagliati.
  const xFlaps = [];
  const placeWing = (groups, front) => {
    // groups: [{ list, parent }] (davanti due metà; dietro una sola) — i pezzi si cercano su tutte insieme
    const sel = tpl._xsel || (tpl._xsel = new Map()), key = front ? 'fw' : 'rw';
    if (!sel.has(key)) sel.set(key, flapSelect(groups.flatMap(g => g.list.map(p => p.g)), front));
    const S = sel.get(key);
    let gi = 0;
    for (const { list, parent } of groups) {
      const fl = {};
      for (const p of list) {
        const ids = S && S.ids[gi++];
        if (!ids) { mk(p.g, p.mat, parent); continue; }
        const parts = splitByIds(p.g, ids);
        for (const [k, g] of Object.entries(parts)) { if (k === '-1') mk(g, p.mat, parent); else (fl[k] || (fl[k] = [])).push({ g, mat: p.mat }); }
      }
      for (const list2 of Object.values(fl)) {
        const fb = new THREE.Box3(); for (const q of list2) { q.g.computeBoundingBox(); fb.union(q.g.boundingBox); }
        // perno sul bordo d'uscita, all'altezza del bordo d'uscita
        let ys = 0, yn = 0; for (const q of list2) { const P = q.g.attributes.position; for (let i = 0; i < P.count; i++) if (P.getX(i) < fb.min.x + 0.025) { ys += P.getY(i); yn++; } }
        const pv = new THREE.Vector3(fb.min.x, yn ? ys / yn : fb.max.y, (fb.min.z + fb.max.z) / 2);
        const pivot = new THREE.Group(); pivot.position.copy(pv); parent.add(pivot);
        const inner = new THREE.Group(); inner.position.copy(pv).negate(); pivot.add(inner);
        for (const q of list2) mk(q.g, q.mat, inner);
        xFlaps.push({ pivot, max: front ? 0.22 : 0.38, cur: 0 });
      }
    }
  };
  const frontWing = new THREE.Group(); body.add(frontWing);
  const fwHalves = ['L', 'R'].map(sd => { const half = new THREE.Group(); frontWing.add(half); return half; });
  if (tpl.kind === 'f1') placeWing(['L', 'R'].map((sd, i) => ({ list: tpl.parts['fw' + sd], parent: fwHalves[i] })), true);
  else ['L', 'R'].forEach((sd, i) => { for (const p of tpl.parts['fw' + sd]) mk(p.g, p.mat, fwHalves[i]); });
  ['L', 'R'].forEach((sd, i) => {
    const half = fwHalves[i], end = new THREE.Group();
    for (const p of tpl.parts['fw' + sd + 'e']) mk(p.g, p.mat, end);
    half.add(end);
    half.userData.endplate = end;
  });
  const rearWing = new THREE.Group(); body.add(rearWing);
  rearWing.userData.flap = null;
  if (tpl.kind === 'f1') placeWing([{ list: tpl.parts.rw, parent: rearWing }], false);
  else for (const p of tpl.parts.rw) mk(p.g, p.mat, rearWing);
  // aerodinamica attiva: ogni pannello gira su un perno nel suo bordo anteriore. Flap e spoiler alzano il bordo
  // di dietro (freno aerodinamico e più carico), i pannelli laterali si aprono verso l'esterno. Comandati da phys.aeroOpen.
  const aero = [];
  if (tpl.parts.aero) for (const [key, list] of Object.entries(tpl.parts.aero)) {
    const b = new THREE.Box3(); for (const p of list) { p.g.computeBoundingBox(); b.union(p.g.boundingBox); }
    const side = key.endsWith('L') ? -1 : key.endsWith('R') ? 1 : 0, kind = key.slice(0, 2);
    const pv = new THREE.Vector3(b.max.x, kind === 'SD' ? (b.min.y + b.max.y) / 2 : b.max.y, kind === 'SD' ? (side < 0 ? b.min.z : b.max.z) : (b.min.z + b.max.z) / 2);
    const pivot = new THREE.Group(); pivot.position.copy(pv); body.add(pivot);
    const inner = new THREE.Group(); inner.position.copy(pv).negate(); pivot.add(inner);
    for (const p of list) mk(p.g, p.mat, inner);
    const max = { FL: 0.45, RL: 0.55, SP: 0.62, SD: 0.38 }[kind] || 0.4;
    aero.push({ pivot, kind, side, max, cur: 0 });
  }
  // fari a scomparsa: perno dietro i fari; rotation.z = 0 alzati, negativo = chiusi nel cofano
  let popup = null;
  if (tpl.parts.pop && tpl.parts.pop.length && tpl.popPivot) {
    popup = new THREE.Group(); popup.position.copy(tpl.popPivot); body.add(popup);
    const inner = new THREE.Group(); inner.position.copy(tpl.popPivot).negate(); popup.add(inner);
    for (const p of tpl.parts.pop) mk(p.g, p.mat, inner);
    popup.rotation.z = POPUP_DOWN;
  }
  // ruote: perno (sterzo, campanatura) -> rotazione
  const wheels = tpl.wheelInfo.map((wi, i) => {
    const pivot = new THREE.Group(), spin = new THREE.Group();
    pivot.position.copy(wi.center);
    pivot.add(spin);
    // (le gomme si riconoscono: si sporcano di erba, terra e ghiaia)
    for (const p of wi.list) { const ms = mk(p.g, p.mat, spin); if (p.kind === 'TIRE') ms.userData.tyre = true; }
    // fascia colorata della mescola sul fianco esterno
    const side = i % 2 === 0 ? -1 : 1;
    if (!ghost && !ROAD_K.includes(tpl.kind)) {
      // fianco della gomma: scritte e anello nel colore della mescola (non sulle stradali: gomme di serie) (girano con la ruota)
      const ring = new THREE.Mesh(new THREE.RingGeometry(wi.radius * 0.79, wi.radius * 0.975, 72, 1), sidewall);
      ring.position.z = side * (wi.width / 2 + 0.004);
      if (side < 0) ring.rotation.y = Math.PI;
      ring.renderOrder = 1;
      spin.add(ring);
    }
    // F1 (dal 2022): deflettore in carbonio ad arco sopra la gomma anteriore, fissato al portamozzo
    // (sterza con la ruota ma non gira); si vede bene dalla T-Cam e dall'abitacolo
    if (tpl.kind === 'f1' && i < 2) pivot.add(wheelArch(wi, side, ghost ? ghostMat : archMat()));
    // ruota che gira veloce: i raggi del cerchio diventano un disco sfocato (come visti da una telecamera vera)
    let blur = null;
    if (!ghost) {
      if (!wheelBlurMat) wheelBlurMat = new THREE.MeshStandardMaterial({ map: wheelBlurTex(), transparent: true, opacity: 0, depthWrite: false, roughness: 0.45, metalness: 0.6 });
      blur = new THREE.Mesh(new THREE.CircleGeometry(wi.radius * 0.76, 40), wheelBlurMat.clone());
      blur.position.z = side * (wi.width / 2 + 0.008);
      if (side < 0) blur.rotation.y = Math.PI;
      blur.visible = false; blur.renderOrder = 2;
      pivot.add(blur);
    }
    body.add(pivot);
    return { pivot, spin, baseY: wi.center.y, x: wi.center.x, side, arms: [], angle: 0, blur };
  });
  // Formula 1: il pilota (casco nell'abitacolo aperto)
  const helmet = [];
  // camion: il pilota del modello (tuta e casco) si nasconde nella visuale interna, come il casco delle monoposto
  body.traverse(o => { if (o.isMesh && /^wc(helmet|driver)$|driver_?colou?r|colordriver/i.test((o.material && o.material.name) || '')) helmet.push(o); });
  if ((tpl.kind === 'f1' && !tpl.variant) || tpl.kind === 'indy' || CLASSICS[tpl.kind]) {
    const HP = HELMET[tpl.kind];
    const hm = ghost ? ghostMat : new THREE.MeshStandardMaterial({ color: opts.team ? opts.team.colors[1] : opts.primary != null ? opts.accent ?? 0xffffff : 0x1b2a5a, roughness: 0.25, metalness: 0.2 });
    const visor = ghost ? ghostMat : new THREE.MeshStandardMaterial({ color: 0x0a0c10, roughness: 0.05, metalness: 0.8 });
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.135, 20, 14), hm);
    h.scale.set(1.12, 1, 1); h.position.set(HP.x, HP.y, 0); h.castShadow = !ghost;
    const v = new THREE.Mesh(new THREE.SphereGeometry(0.137, 20, 8, Math.PI - 0.9, 1.8, 1.15, 0.5), visor);
    v.rotation.y = 0; h.add(v);
    body.add(h); helmet.push(h);
  }
  if (tpl.kind === 'kart') {
    const w0 = tpl.wheelInfo[0], gy = w0.center.y - w0.radius;
    const drv = kartDriver(gy, opts.primary ?? 0x1e5bd6, opts.primary != null ? opts.accent ?? 0xffffff : 0xffd21e, ghostMat);
    body.add(drv); helmet.push(drv.children[drv.children.length - 1]);
  }
  if (ghost) root.traverse(o => { o.renderOrder = 2; });
  return { root, body, wheels, frontWing, fwHalves, rearWing, helmet, materials: { paint: myPaint, stripe, sidewall }, scale: CAR_SCALE, gt: true, popup, aero: aero.length ? aero : null, xFlaps: xFlaps.length ? xFlaps : null, kind: tpl.kind, variant: tpl.variant || null, yr: tpl.yr };
}

// ---------------------------------------------------------------- abitacolo GT (visuale interna)
// Caricato solo quando serve: volante che gira, led dei giri, display con marcia, velocità e tempi.
// GT: abitacolo chiuso della 992 GT3 R; F1: volante, led e cinture della RB22
const INT_FILES = { gt: 'gt3r_int.glb', f1: 'f1_rb22_int.glb', nascar: 'nascar_int.glb' };
// abitacoli delle altre GT3 (dai loro modelli): volante che gira, senza display né specchietti disegnati
for (const v of ['f296', 'mas', 'amg', 'brz', 'm4', 'amv', 'mcl', 'lam', 'toy', 'ford']) INT_FILES['gt_' + v] = `gt_${v}_int.glb`;
export const interiorKind = model => (model && model.variant ? 'gt_' + model.variant : (model && model.kind) || CAR_CLASS);
export const hasInterior = kind => !!INT_FILES[kind];
const interiorTpl = {}, interiorJob = {};
export function loadInterior(kind = CAR_CLASS) {
  // la R26 non ha un abitacolo separato: si guida dalla camera sulla testa del pilota
  if (!INT_FILES[kind]) return Promise.reject(new Error('nessun abitacolo'));
  if (!interiorJob[kind]) {
    const loader = new GLTFLoader();
    loader.register(inlineImages);
    interiorJob[kind] = fetchGLB(INT_FILES[kind]).then(buf => new Promise((res, rej) => loader.parse(buf, '', res, rej)))
      .then(g => { interiorTpl[kind] = prepareInterior(g.scene, kind); return interiorTpl[kind]; })
      .catch(e => { interiorJob[kind] = null; throw e; });
  }
  return interiorJob[kind];
}

function interiorMaterial(src) {
  const n = src.name || '';
  const m = new THREE.MeshStandardMaterial({ name: n, map: src.map || null, color: src.color.clone(), transparent: src.transparent, opacity: src.opacity, alphaTest: src.alphaTest, side: THREE.DoubleSide });
  m.roughness = 0.75; m.metalness = 0.05;
  if (src.normalMap) m.normalMap = src.normalMap;
  // nel modello originale quasi tutti i materiali dell'abitacolo non hanno texture (grigio chiaro):
  // colori da GT vera, carbonio, alcantara e plastiche nere, roll-bar e metalli
  const C = (hex, rough, metal) => { if (!m.map) m.color.set(hex); m.roughness = rough; m.metalness = metal; };
  if (/Windshield|Windows|Glass/.test(n)) { m.map = null; m.transparent = true; m.opacity = 0.08; m.color.set(0x9fb4c8); m.roughness = 0.05; m.metalness = 0.3; m.depthWrite = false; }
  else if (/Steer_Carbon|Carbon|CARBON/.test(n)) C(0x1d1f23, 0.38, 0.3);
  else if (/Occlusion/.test(n)) C(0x2a2c31, 0.6, 0.15);
  else if (/ALCANTARA/.test(n)) C(0x101113, 0.95, 0);
  else if (/FOAM/.test(n)) C(0x16171a, 0.95, 0);
  else if (/METAL_PARTS/.test(n)) C(0x7a7e86, 0.4, 0.65);
  else if (/WELDING/.test(n)) C(0xb9bcc2, 0.45, 0.5);
  else if (/BORRACHAS/.test(n)) C(0x0e0e10, 0.85, 0);
  else if (/DASH_PANEL|PLASTIC|STEER_PLASTIC/.test(n)) C(0x131417, 0.55, 0.05);
  else if (/MANG_AR/.test(n)) C(0x8f1c1c, 0.6, 0.1);
  else if (/MANGUEIRAS/.test(n)) C(0x22335c, 0.5, 0.2);
  else if (/CABLES/.test(n)) C(0x1b1b1d, 0.6, 0);
  else if (/ELECTRONICS|Racelogic|SAS/.test(n)) C(0x1c1d21, 0.5, 0.15);
  else if (/BELT|NET/.test(n)) { m.roughness = 0.95; m.metalness = 0; }
  else if (!m.map) C(0x2a2c30, 0.6, 0.1);
  if (m.map) { m.map.anisotropy = 8; }
  return m;
}

function prepareInterior(scene, kind) {
  scene.updateMatrixWorld(true);
  const T = new THREE.Matrix4().makeRotationY(Math.PI / 2);
  T.premultiply(new THREE.Matrix4().makeTranslation(0, -(GEOM.cgHeight + 0.02) - 0.02, 0));
  const mats = new Map();
  const matFor = src => { if (!mats.has(src)) mats.set(src, interiorMaterial(src)); return mats.get(src); };
  const out = { rest: [], steer: [], leds: [], ledRows: [], display: null, hide: [], kind };
  scene.traverse(o => {
    if (!o.isMesh) return;
    const g = o.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(T, o.matrixWorld));
    const nm = o.name || (o.parent && o.parent.name) || '';
    const item = { g, mat: matFor(o.material), name: nm };
    if (kind === 'f1') {
      // il deflettore davanti all'abitacolo (texture con trasparenza) da dentro sembrava una fila di punte
      if (/^generics/.test(o.material.name || '')) return;
      // F1: tutto quello che sta sul volante gira con lui
      if (/^SLCD/.test(nm)) out.display = item;
      else if (/^LEDK_\d+/.test(nm)) out.leds[+nm.match(/\d+/)[0]] = item;
      else if (/^LEDC_/.test(nm)) out.ledRows.push(item);
      else if (/^(STEER|TAG)/.test(nm)) out.steer.push(item);
      else out.rest.push(item);
      return;
    }
    if (/^STEER/.test(nm)) out.steer.push(item);
    else if (/^LEDRPM_\d/.test(nm)) out.leds[+nm.match(/\d/)[0]] = item;
    else if (/^DISPLAY$/.test(nm)) out.display = item;
    else if (/^(SPEED|GEAR|LAPTIME|DELTA|LASTLAP|LAPCONT|BRAKEBIAS|FUEL|WATERTEMP|ABS|TLF|TRF|TLR|TRR|FAKE\d)/.test(nm)) out.hide.push(item);
    else out.rest.push(item);
  });
  // volante: centro e asse del piantone (direzione con meno estensione dei vertici = normale del volante)
  const pts = [];
  const rim = out.steer.filter(s => s.mat.name === 'INT_Steer' || /handles|carbon/.test(s.mat.name));
  for (const s of (rim.length ? rim : out.steer)) { const P = s.g.attributes.position; for (let i = 0; i < P.count; i++) pts.push(P.getX(i), P.getY(i), P.getZ(i)); }
  const N = pts.length / 3, c = new THREE.Vector3();
  if (!N) c.set(0.35, 0.62 - (GEOM.cgHeight + 0.04), -0.37);
  for (let i = 0; i < N; i++) c.x += pts[3 * i] / N, c.y += pts[3 * i + 1] / N, c.z += pts[3 * i + 2] / N;
  const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < N; i++) { const d = [pts[3 * i] - c.x, pts[3 * i + 1] - c.y, pts[3 * i + 2] - c.z]; for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) C[a][b] += d[a] * d[b] / N; }
  // autovettore del più piccolo autovalore: iterazione inversa
  const m3 = new THREE.Matrix3().set(C[0][0] + 1e-9, C[0][1], C[0][2], C[1][0], C[1][1] + 1e-9, C[1][2], C[2][0], C[2][1], C[2][2] + 1e-9).invert();
  let ax = new THREE.Vector3(1, 0.3, 0);
  for (let k = 0; k < 30; k++) ax.applyMatrix3(m3).normalize();
  if (ax.x < 0) ax.negate();                       // verso il muso
  // il piantone va in avanti e un po' in basso: se il calcolo non torna si usa quello tipico
  if (ax.x < 0.7) ax.set(kind === 'f1' ? 0.99 : 0.94, kind === 'f1' ? -0.1 : -0.34, 0).normalize();
  out.steerCenter = c; out.steerAxis = ax;
  // occhi del pilota: GT 55 cm dietro e 24 cm sopra il volante; F1 nel casco, 32 cm dietro e 9 cm sopra
  out.eye = c.clone().add(kind === "f1" ? new THREE.Vector3(-0.4, 0.11, 0) : new THREE.Vector3(-0.55, 0.24, 0));
  return out;
}

// aggiunge l'abitacolo a una GT già creata (vettura del giocatore)
export function attachInterior(model) {
  const kind = interiorKind(model);
  if (!interiorTpl[kind] || model.cockpit) return model.cockpit;
  const tpl = interiorTpl[kind], group = new THREE.Group();
  const F1 = kind === 'f1';
  const mk = (it, parent) => { const mesh = new THREE.Mesh(it.g, it.mat); mesh.receiveShadow = true; parent.add(mesh); return mesh; };
  for (const it of tpl.rest) mk(it, group);
  // volante su un perno lungo il piantone
  const pivot = new THREE.Group(); pivot.position.copy(tpl.steerCenter);
  const spin = new THREE.Group(); pivot.add(spin);
  for (const it of tpl.steer) { const m = mk({ ...it, g: it.g.clone().translate(-tpl.steerCenter.x, -tpl.steerCenter.y, -tpl.steerCenter.z) }, spin); void m; }
  group.add(pivot);
  // led dei giri (F1: sul volante, girano con lui)
  const onWheel = g => F1 ? g.clone().translate(-tpl.steerCenter.x, -tpl.steerCenter.y, -tpl.steerCenter.z) : g;
  const leds = tpl.leds.filter(Boolean).map(it => { const mat = new THREE.MeshBasicMaterial({ color: 0x222222 }); const mesh = new THREE.Mesh(onWheel(it.g), mat); (F1 ? spin : group).add(mesh); return mat; });
  const ledRows = tpl.ledRows.map(it => { const mat = new THREE.MeshBasicMaterial({ color: 0x1a1a1a }); spin.add(new THREE.Mesh(onWheel(it.g), mat)); return mat; });
  // display del cruscotto: disegnato su una tela
  let display = null;
  if (tpl.display) {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = F1 ? 296 : 256;
    const tex = new THREE.CanvasTexture(cv); tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    if (F1) {
      // display del volante: u 0,045-0,955 (da sinistra), v 0,234-0,766 (dall'alto)
      tex.repeat.set(1 / 0.91, 1 / 0.532); tex.offset.set(-0.045 / 0.91, -0.234 / 0.532);
    } else {
      // le coordinate del quadro vanno da v = 1,12 a 1,89: la tela le riempie tutte
      tex.repeat.set(1, -1 / 0.77); tex.offset.set(0, 1.89 / 0.77);   // il quadro ha le coordinate capovolte
    }
    const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
    (F1 ? spin : group).add(new THREE.Mesh(onWheel(tpl.display.g), mat));
    display = { cv, ctx: cv.getContext('2d'), tex, f1: F1 };
  }
  // ---- specchietti: superfici su cui il gioco disegna la vista posteriore (una sola ripresa
  // larga dietro la vettura: il centrale ne usa la parte centrale, i laterali i bordi, specchiati)
  const yS = -(GEOM.cgHeight + 0.02) - 0.02;
  const mirrors = [];
  const mirrorMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x0b0c0e, roughness: 0.6 });
  const MIR = F1 || model.variant ? [] : [
    // centro (x, y, z), larghezza, altezza, zona della ripresa [u0, u1] (già specchiata)
    { c: [0.232, 1.05 + yS, 0.052], w: 0.31, h: 0.05, u: [0.75, 0.25], frame: true },
    { c: [0.292, 0.875 + yS, -0.92], w: 0.15, h: 0.1, u: [1.0, 0.64] },
    { c: [0.278, 0.875 + yS, 0.917], w: 0.13, h: 0.1, u: [0.36, 0.0] },
  ];
  if (F1) {
    // F1: gli specchietti sono quelli del modello (materiale "mirrors"), a destra e a sinistra
    const pts = { L: [], R: [] };
    model.body.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(model.body.matrixWorld).invert(), v = new THREE.Vector3();
    model.body.traverse(o => {
      if (!o.isMesh || !o.material || o.material.name !== 'mirrors') return;
      const P = o.geometry.attributes.position, M = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
      for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(M); (v.z < 0 ? pts.L : pts.R).push(v.clone()); }
    });
    for (const [side, list] of Object.entries(pts)) {
      if (!list.length) continue;
      const b = new THREE.Box3().setFromPoints(list), c = b.getCenter(new THREE.Vector3()), sz = b.getSize(new THREE.Vector3());
      MIR.push({ c: [c.x, c.y, c.z], w: Math.max(0.08, Math.hypot(sz.z, sz.x) * 0.95), h: Math.max(0.04, sz.y * 0.9), u: side === 'L' ? [1.0, 0.62] : [0.38, 0.0] });
    }
  }
  for (const M of MIR) {
    const g = new THREE.PlaneGeometry(M.w, M.h);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, M.u[0] + (M.u[1] - M.u[0]) * uv.getX(i));
    const mesh = new THREE.Mesh(g, mirrorMat);
    mesh.position.set(...M.c);
    const d = tpl.eye.clone().sub(mesh.position).normalize();
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), d);
    mesh.position.addScaledVector(d, 0.006);
    mesh.userData.side = M.c[2] < -0.1 ? 'L' : M.c[2] > 0.1 ? 'R' : 'C';
    group.add(mesh); mirrors.push(mesh);
    if (M.frame) {
      const f = new THREE.Mesh(new THREE.BoxGeometry(M.w + 0.025, M.h + 0.02, 0.02), frameMat);
      f.quaternion.copy(mesh.quaternion); f.position.copy(mesh.position).addScaledVector(d, -0.012);
      group.add(f);
    }
  }
  // ---- braccia e guanti del pilota: le mani stanno sul volante (girano con lui), le braccia
  // vanno dalle spalle alle mani (gomito calcolato ogni volta)
  const suit = new THREE.MeshStandardMaterial({ color: 0x1e2330, roughness: 0.85 });
  const glove = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.7 });
  const cuff = new THREE.MeshStandardMaterial({ color: 0xc8201e, roughness: 0.6 });
  // larghezza del volante lungo il lato (asse Z del gioco)
  let half = 0.13;
  { let mx = 0; for (const it of tpl.steer) { const P = it.g.attributes.position; for (let i = 0; i < P.count; i++) mx = Math.max(mx, Math.abs(P.getZ(i) - tpl.steerCenter.z)); } if (mx > 0.08 && mx < 0.25) half = mx - 0.025; }
  const ax = tpl.steerAxis.clone(), lat = new THREE.Vector3(0, 0, 1), upW = new THREE.Vector3().crossVectors(ax, lat).normalize().negate();
  if (upW.y < 0) upW.negate();
  const gloveW = new THREE.MeshStandardMaterial({ color: 0xe9e9ea, roughness: 0.8 });
  const hands = [-1, 1].map(sd => {
    const h = new THREE.Group();
    // dorso della mano (bianco) e dita chiuse sull'impugnatura
    const back = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.045, 4, 10), gloveW);
    back.scale.set(1.25, 1, 0.75); back.position.set(-0.012, 0, 0); h.add(back);
    for (let f = 0; f < 4; f++) {
      const fin = new THREE.Mesh(new THREE.CapsuleGeometry(0.0085, 0.022, 3, 6), glove);
      fin.position.set(0.012, 0.03 - f * 0.019, sd * 0.012); fin.rotation.z = Math.PI / 2; h.add(fin);
    }
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.026, 3, 6), glove);
    thumb.position.set(0.004, 0.035, -sd * 0.018); thumb.rotation.x = sd * 0.7; h.add(thumb);
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.028, 0.03, 12), cuff);
    c.position.set(-0.01, -0.045, 0); h.add(c);
    // posizione sul volante (riferimento del perno): ai lati, nella parte alta delle impugnature
    if (F1) {
      // F1: mani a metà delle impugnature laterali, guanti più piccoli
      h.position.copy(lat).multiplyScalar(sd * (half + 0.012)).addScaledVector(ax, -0.025).addScaledVector(upW, -0.01);
      h.scale.setScalar(0.82);
    } else h.position.copy(lat).multiplyScalar(sd * half).addScaledVector(ax, -0.02).addScaledVector(upW, 0.045);
    // asse lungo della mano lungo l'impugnatura, dita verso il muso
    h.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(ax, upW, lat));
    spin.add(h);
    return h;
  });
  const limb = (r) => { const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, 1, 4, 10), suit); group.add(m); return m; };
  const arms = [-1, 1].map(sd => ({ sd, upper: limb(0.042), fore: limb(0.034),
    shoulder: tpl.eye.clone().add(F1 ? new THREE.Vector3(-0.08, -0.22, sd * 0.19) : new THREE.Vector3(-0.1, -0.26, sd * 0.2)) }));
  group.visible = false;
  model.body.add(group);
  // dall'interno i vetri esterni scuri non devono coprire la vista
  const outerGlass = [];
  model.body.traverse(o => { if (o.isMesh && o.material && /^EXT_Windows|Glass_Emissive|^glass$|windows_Glass|Windows_Stickers|^GLASS$|mm_windows$|^Glass$|^Glass_Out$|^Window$/.test(o.material.name || '')) outerGlass.push(o); });   // F1: il deflettore davanti ("glass") da dentro sembrava una fila di punte
  model.cockpit = { group, steer: spin, axis: tpl.steerAxis.clone(), leds, ledRows, display, eye: tpl.eye.clone(), outerGlass, t: 0, mirrors, mirrorMat, hands, arms, kind };
  return model.cockpit;
}

// braccia: dalla spalla alla mano (sul volante), gomito verso l'esterno e in basso
const _v = { h: new THREE.Vector3(), d: new THREE.Vector3(), e: new THREE.Vector3(), b: new THREE.Vector3(), y: new THREE.Vector3(0, 1, 0), m: new THREE.Matrix4() };
export function updateArms(ck, body) {
  const A = 0.31, B = 0.29;
  ck.group.updateMatrixWorld(true);
  _v.m.copy(ck.group.matrixWorld).invert();
  ck.arms.forEach((arm, k) => {
    const hand = ck.hands[k];
    // polso: un po' sotto il centro del guanto
    _v.h.set(-0.01, -0.05, 0); hand.localToWorld(_v.h); _v.h.applyMatrix4(_v.m);
    const S = arm.shoulder;
    _v.d.subVectors(_v.h, S);
    let d = _v.d.length(); const dir = _v.d.clone().divideScalar(d);
    d = Math.min(d, A + B - 0.01);
    const x = (A * A - B * B + d * d) / (2 * d), hh = Math.sqrt(Math.max(0, A * A - x * x));
    // direzione del gomito: in fuori (lato del braccio) e in basso, perpendicolare al braccio
    _v.b.set(0, -0.6, arm.sd * 1).normalize();
    _v.b.addScaledVector(dir, -_v.b.dot(dir)).normalize();
    _v.e.copy(S).addScaledVector(dir, x).addScaledVector(_v.b, hh);
    const place = (mesh, P, Q, r) => {
      const v = Q.clone().sub(P), L = v.length();
      mesh.position.copy(P).add(Q).multiplyScalar(0.5);
      mesh.quaternion.setFromUnitVectors(_v.y, v.divideScalar(L));
      mesh.scale.set(1, L / (1 + 2 * r), 1);
    };
    place(arm.upper, S, _v.e, 0.042);
    place(arm.fore, _v.e, _v.h, 0.034);
  });
  void body;
}

let _archMat = null;
function archMat() { return _archMat || (_archMat = new THREE.MeshStandardMaterial({ color: 0x15171b, roughness: 0.32, metalness: 0.35, side: THREE.DoubleSide })); }
// arco sopra la ruota: da poco davanti alla verticale fino a dietro, sul lato interno della gomma
function wheelArch(wi, side, mat) {
  const R = wi.radius + 0.035, T = 0.012, W = Math.min(0.24, wi.width * 0.62);
  const zc = -side * wi.width * 0.16;            // un po' verso l'interno (lato del condotto freni)
  const a0 = 0.35, a1 = 2.05, N = 22;            // angoli: 0 = avanti, pi/2 = in alto
  const pos = [], idx = [];
  for (let k = 0; k <= N; k++) {
    const a = a0 + (a1 - a0) * k / N, c = Math.cos(a), s = Math.sin(a);
    for (const [r, z] of [[R, zc - W / 2], [R, zc + W / 2], [R + T, zc + W / 2], [R + T, zc - W / 2]]) pos.push(c * r, s * r, z);
    if (k < N) {
      const b = k * 4, n = b + 4;
      for (const [p, q] of [[0, 1], [1, 2], [2, 3], [3, 0]]) idx.push(b + p, n + p, b + q, b + q, n + p, n + q);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx); g.computeVertexNormals();
  const grp = new THREE.Group();
  const m = new THREE.Mesh(g, mat); m.castShadow = true; grp.add(m);
  // supporto: dal centro ruota (portamozzo) all'estremità posteriore dell'arco
  const st = new THREE.Mesh(new THREE.BoxGeometry(0.03, R * 0.95, 0.04), mat);
  st.position.set(Math.cos(a1) * R * 0.5, Math.sin(a1) * R * 0.5, zc - side * W * 0.3);
  st.rotation.z = a1 - Math.PI / 2;
  grp.add(st);
  return grp;
}

// disco della ruota in movimento: mozzo scuro, cerchio "strisciato" in cerchi concentrici, bordo del canale
let wheelBlurMat = null;
function wheelBlurTex() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'), R = 128;
  const gr = g.createRadialGradient(R, R, 0, R, R, R);
  gr.addColorStop(0, 'rgba(30,31,34,1)'); gr.addColorStop(0.16, 'rgba(70,72,78,1)'); gr.addColorStop(0.22, 'rgba(40,41,45,0.95)');
  gr.addColorStop(0.5, 'rgba(95,98,104,0.7)'); gr.addColorStop(0.8, 'rgba(70,72,77,0.75)'); gr.addColorStop(0.93, 'rgba(120,123,128,0.95)'); gr.addColorStop(1, 'rgba(25,25,28,1)');
  g.fillStyle = gr; g.beginPath(); g.arc(R, R, R, 0, 6.283); g.fill();
  // anelli leggeri (i raggi che girano lasciano cerchi più chiari e più scuri)
  for (let k = 0; k < 14; k++) { const r = R * (0.25 + 0.68 * Math.random()); g.strokeStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,0'},${0.04 + Math.random() * 0.05})`; g.lineWidth = 1 + Math.random() * 3; g.beginPath(); g.arc(R, R, r, 0, 6.283); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// fianco della gomma: anello sottile e scritte in cerchio (bianche: le colora la mescola)
let swTex = null;
function sidewallTex() {
  if (swTex) return swTex;
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), C = S / 2, R0 = C * 0.79 / 0.975, R1 = C;
  g.strokeStyle = '#fff';
  // due archi dell'anello della mescola
  g.lineWidth = S * 0.012;
  for (const [a0, a1] of [[0.15, 1.4], [3.29, 4.54]]) { g.beginPath(); g.arc(C, C, R0 + (R1 - R0) * 0.3, a0, a1); g.stroke(); }
  // scritte lungo il cerchio
  const text = (str, ang, r, size, spacing) => {
    g.font = `900 ${size}px Arial Black, Arial, sans-serif`; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const w = [...str].map(ch => g.measureText(ch).width * spacing);
    let a = ang - w.reduce((x, y) => x + y, 0) / r / 2;
    for (let i = 0; i < str.length; i++) {
      a += w[i] / r / 2;
      g.save(); g.translate(C + Math.cos(a) * r, C + Math.sin(a) * r); g.rotate(a + Math.PI / 2); g.fillText(str[i], 0, 0); g.restore();
      a += w[i] / r / 2;
    }
  };
  const rm = R0 + (R1 - R0) * 0.62;
  for (const base of [-Math.PI / 2, Math.PI / 2]) {
    text('NOVA', base, rm, S * 0.075, 1.1);
    text('RACE', base + 0.95, rm, S * 0.034, 1.25);
    text('RACE', base - 0.95, rm, S * 0.034, 1.25);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return (swTex = t);
}

// carbonio a vista: trama intrecciata (si vede da vicino; da lontano diventa il grigio medio)
function carbonWeave(m) {
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCbP; varying vec3 vCbN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCbP = position; vCbN = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCbP; varying vec3 vCbN;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 an = abs(vCbN);
        vec2 wq = (an.y > an.x && an.y > an.z ? vCbP.xz : an.x > an.z ? vCbP.zy : vCbP.xy) * 170.0;
        float cell = mod(floor(wq.x) + floor(wq.y), 2.0);
        float s = cell > 0.5 ? fract(wq.x) : fract(wq.y);
        float tow = sin(s * 3.14159);
        float fw = length(fwidth(wq));
        float k = 1.0 - smoothstep(0.35, 0.9, fw);
        float cbW = mix(1.0, (cell > 0.5 ? 1.12 : 0.82) * (0.8 + 0.3 * tow), k);
        diffuseColor.rgb *= cbW;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, roughnessFactor * (cell > 0.5 ? 0.7 : 1.2), k);`);
  };
  m.customProgramCacheKey = () => 'carbonWeave';
}


// ---------------------------------------------------------------- MotoGP
// Moto: modello con terra a y=0 e le due ruote in nodi a sé (tools/build_moto.mjs).
// Nel gioco ha la stessa forma di una vettura (4 "ruote": le due vere e due finte, ali vuote) così
// fisica, gare e replay non cambiano; in più la piega, l'impennata, la ruota dietro che si alza e il pilota.
function prepareMoto(scene, lowPoly) {
  scene.updateMatrixWorld(true);
  // modello: muso verso +Z  ->  gioco: muso +X
  const T = new THREE.Matrix4().makeRotationY(Math.PI / 2);
  const mats = new Map();
  const matFor = src => { if (!mats.has(src)) mats.set(src, tuneMaterial(src)); return mats.get(src); };
  const body = [], wheels = { F: [], R: [] }, centers = {};
  scene.traverse(o => {
    const wm = (o.name || '').match(/^WHEEL_(F|R)$/);
    if (wm) centers[wm[1]] = new THREE.Vector3().setFromMatrixPosition(o.matrixWorld).applyMatrix4(T);
  });
  scene.traverse(o => {
    if (!o.isMesh) return;
    let g = o.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(T, o.matrixWorld));
    if (lowPoly) g = toCreasedNormals(g, 0.6);
    let w = null; for (let p = o.parent; p; p = p.parent) { const m = (p.name || '').match(/^WHEEL_(F|R)$/); if (m) { w = m[1]; break; } }
    if (w) { const c = centers[w]; g.translate(-c.x, -c.y, -c.z); wheels[w].push({ g, mat: matFor(o.material) }); }
    else body.push({ g, mat: matFor(o.material) });
  });
  const wheelInfo = ['F', 'R'].map(k => {
    const box = new THREE.Box3(); for (const p of wheels[k]) { p.g.computeBoundingBox(); box.union(p.g.boundingBox); }
    return { center: centers[k], radius: centers[k].y, width: box.max.z - box.min.z, list: wheels[k] };
  });
  return { parts: { body }, wheelInfo, mats, kind: 'moto', moto: true };
}
// livrea della moto: il rosso Ducati prende il colore della squadra, il grigio scuro della carena il secondo colore
// (scritte e loghi bianchi restano)
function liveryMoto(base, primary, accent, size = 1024) {
  const key = 'moto' + primary + '_' + accent + '_' + size;
  if (liveryCache.has(key)) return liveryCache.get(key);
  const sz = Math.min(size, base.image.width || size);
  const c = document.createElement('canvas'); c.width = c.height = sz;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(base.image, 0, 0, sz, sz);
  const img = g.getImageData(0, 0, sz, sz), d = img.data;
  const P = new THREE.Color(primary), A = new THREE.Color(accent), hsl = {}, tmp = new THREE.Color();
  P.convertLinearToSRGB(); A.convertLinearToSRGB();
  for (let i = 0; i < d.length; i += 4) {
    tmp.setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255); tmp.getHSL(hsl);
    const h = hsl.h * 360;
    let T = null, k = 1;
    if (hsl.s > 0.45 && (h < 14 || h > 342) && hsl.l > 0.12) { T = P; k = Math.min(1.35, hsl.l / 0.42); }
    else if (hsl.s < 0.12 && hsl.l > 0.1 && hsl.l < 0.24) { T = A; k = 0.35 + hsl.l * 2.6; }
    if (!T) continue;
    d[i] = Math.min(255, T.r * 255 * k); d[i + 1] = Math.min(255, T.g * 255 * k); d[i + 2] = Math.min(255, T.b * 255 * k);
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.flipY = base.flipY; t.colorSpace = base.colorSpace; t.anisotropy = 4;
  t.wrapS = base.wrapS; t.wrapT = base.wrapT; t.channel = base.channel;
  liveryCache.set(key, t);
  return t;
}
// pilota in carena (coordinate della moto: muso +X, destra +Z, terra y=0): tuta nel colore della squadra,
// casco e dettagli nel secondo colore
function motoRider(suitCol, accCol, helmetCol, ghostMat) {
  const grp = new THREE.Group();
  const suit = ghostMat || new THREE.MeshStandardMaterial({ color: suitCol, roughness: 0.55, metalness: 0.05 });
  const acc = ghostMat || new THREE.MeshStandardMaterial({ color: accCol, roughness: 0.55 });
  const dark = ghostMat || new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.7 });
  const hm = ghostMat || new THREE.MeshStandardMaterial({ color: helmetCol, roughness: 0.22, metalness: 0.25 });
  const visor = ghostMat || new THREE.MeshStandardMaterial({ color: 0x0a0c10, roughness: 0.05, metalness: 0.85 });
  const parts = [];
  const seg = (a, b, r, m) => {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), L = A.distanceTo(B);
    const g = new THREE.CapsuleGeometry(r, L, 4, 10);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
    g.applyQuaternion(q); g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2);
    parts.push([g, m]);
  };
  // busto disteso sul serbatoio, gobba aerodinamica sulla schiena
  seg([-0.36, 0.95, 0], [0.08, 1.1, 0], 0.155, suit);
  seg([-0.3, 1.06, 0], [-0.02, 1.17, 0], 0.09, acc);
  for (const z of [-1, 1]) {
    seg([0.06, 1.1, z * 0.16], [0.2, 0.94, z * 0.22], 0.05, suit);     // braccio
    seg([0.2, 0.94, z * 0.22], [0.37, 0.9, z * 0.19], 0.045, suit);     // avambraccio
    seg([0.37, 0.9, z * 0.19], [0.4, 0.9, z * 0.19], 0.04, dark);       // guanto
    seg([-0.36, 0.9, z * 0.11], [-0.04, 0.7, z * 0.23], 0.075, suit);   // coscia
    seg([-0.04, 0.7, z * 0.23], [-0.33, 0.47, z * 0.18], 0.058, suit);  // gamba
    seg([-0.33, 0.47, z * 0.18], [-0.2, 0.43, z * 0.17], 0.045, dark);  // stivale
    seg([-0.05, 0.69, z * 0.29], [-0.02, 0.68, z * 0.29], 0.04, acc);   // saponetta del ginocchio
  }
  const byMat = new Map();
  for (const [g, m] of parts) { if (!byMat.has(m)) byMat.set(m, []); byMat.get(m).push(g); }
  for (const [m, list] of byMat) { const mm = new THREE.Mesh(mergeGeometries(list), m); mm.castShadow = !ghostMat; grp.add(mm); }
  const h = new THREE.Mesh(new THREE.SphereGeometry(0.15, 20, 14), hm);
  h.scale.set(1.15, 1, 1); h.position.set(0.2, 1.2, 0); h.castShadow = !ghostMat;
  const v = new THREE.Mesh(new THREE.SphereGeometry(0.152, 20, 8, Math.PI - 0.9, 1.8, 1.15, 0.5), visor);
  h.add(v); grp.add(h);
  grp.userData.helmet = h;
  return grp;
}
function createMoto(opts) {
  const tpl = CAR_CLASS === 'moto' ? (opts.lod === 'mid' ? templates.mid : templates.hi) : templates.x_moto;
  const ghost = !!opts.ghost;
  const ghostMat = ghost ? new THREE.MeshBasicMaterial({ color: 0x7fd8ff, transparent: true, opacity: 0.28, depthWrite: false }) : null;
  const paint = [...tpl.mats.values()].find(m => m.name === 'PAINT');
  const myPaint = paint ? paint.clone() : null;
  if (myPaint && opts.primary != null && myPaint.map) myPaint.map = liveryMoto(myPaint.map, opts.primary, opts.accent ?? 0x16171b, opts.lod === 'mid' ? 512 : 1024);
  const M = m => ghost ? ghostMat : (m === paint ? myPaint : m);
  const root = new THREE.Group(), body = new THREE.Group();
  body.rotation.order = 'YZX';
  root.add(body);
  // piega (attorno alla linea di contatto delle gomme) › ruota dietro che si alza in frenata › impennata
  const cg = cgOf('moto');
  const lean = new THREE.Group(); lean.position.y = -(cg + 0.033); body.add(lean);
  const xF = tpl.wheelInfo[0].center.x, xR = tpl.wheelInfo[1].center.x;
  const stop = new THREE.Group(); stop.position.x = xF; lean.add(stop);
  const wh = new THREE.Group(); wh.position.x = xR - xF; stop.add(wh);
  const bike = new THREE.Group(); bike.position.x = -xR; wh.add(bike);
  const mk = (g, m, parent) => { const mesh = new THREE.Mesh(g, M(m)); mesh.castShadow = !ghost; mesh.receiveShadow = !ghost; parent.add(mesh); return mesh; };
  for (const p of tpl.parts.body) mk(p.g, p.mat, bike);
  const fake = () => ({ pivot: new THREE.Group(), spin: new THREE.Group(), baseY: 0, x: 0, side: 1, arms: [], angle: 0, blur: null, fake: true });
  const real = tpl.wheelInfo.map((wi, i) => {
    const pivot = new THREE.Group(), spin = new THREE.Group();
    pivot.position.copy(wi.center); pivot.add(spin);
    for (const p of wi.list) mk(p.g, p.mat, spin);
    bike.add(pivot);
    return { pivot, spin, baseY: wi.center.y, x: wi.center.x, side: i ? -1 : 1, arms: [], angle: 0, blur: null };
  });
  const wheels = [real[0], fake(), real[1], fake()];
  const team = opts.primary != null;
  const rider = motoRider(team ? opts.primary : 0xc8102e, team ? opts.accent ?? 0x16171b : 0x16171b, team ? opts.helmet ?? opts.accent ?? 0xffffff : 0xf2f2f2, ghostMat);
  bike.add(rider);
  const emptyWing = () => { const g = new THREE.Group(); g.userData.flap = null; return g; };
  const fwHalves = [0, 1].map(() => { const h = new THREE.Group(), e = new THREE.Group(); h.add(e); h.userData.endplate = e; return h; });
  if (ghost) root.traverse(o => { o.renderOrder = 2; });
  return { root, body, wheels, frontWing: new THREE.Group(), fwHalves, rearWing: emptyWing(), helmet: [rider.userData.helmet],
    materials: { paint: myPaint, stripe: null, sidewall: null }, scale: 1, gt: true, popup: null, kind: 'moto', variant: null, yr: [0, 1.15],
    moto: { lean, stop, wh, bike, rider } };
}
