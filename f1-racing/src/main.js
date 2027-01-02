import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { Track, SURF } from './track.js?v=377';
import { ROAD_HALF_WIDTH, KERB_WIDTH, selectTrack, bakuTrack, spaTrack, realTrack, TRACK, PIT } from './trackData.js?v=377';
import { RealScenery, CLIMATES } from './sceneryReal.js?v=377';
import { buildTrackDetail } from './trackDetail.js?v=557c776b';
import { Scenery, ENV } from './scenery.js?v=377';
import { BakuScenery } from './sceneryBaku.js?v=377';
import { SpaScenery } from './scenerySpa.js?v=377';
import { createCar, mergeCar, GEOM, CAR_SCALE } from './carModel.js?v=377';
import { loadProps, PROP_NAMES, PIT_MODELS } from './props.js?v=f2335d6b';
import { loadGT, createGT, gtReady, loadKind, hasKind, loadF1Team, hasF1Team, loadInterior, attachInterior, updateArms, GT_VARIANTS, GT3_ALL, HY_VARIANTS, gridVariants, loadVariant, interiorKind, hasInterior, POPUP_DOWN } from './gtModel.js?v=377';
import { SafetyCar, CAR_LEN } from './safetyCar.js?v=377';
import { CarPhysics } from './physics.js?v=377';
import { Input, PadPlayer, connectedPads } from './input.js?v=f853589c';
import { PadNav } from './padNav.js?v=9131f548';
import { Post } from './post.js?v=dc133f59';
import { BakuFx } from './bakuFx.js?v=377';
import { WallMarks } from './wallMarks.js?v=377';
import { FB_EVERY, FB_KEEP, snapRace, restoreRace } from './flashback.js?v=d58abba2';
import { Recorder, Replay, HZ as REPLAY_HZ, saveReplay, loadReplay } from './replay.js?v=e015a777';
import { BlackBox } from './blackbox.js?v=cd9bd544';
import { Analysis } from './analysis.js?v=377';
import { Sound } from './audio.js?v=377';
import { Particles, SkidMarks, Debris } from './effects.js?v=9fd90567';
import { Rain, sprayFor, addRainLight, blinkRainLights, Lightning, wetifyMaterials, wetK } from './rain.js?v=377';
import { RacingLine } from './racingLine.js?v=377';
import { Race, DRIVERS, GT_PLAYER_BOX } from './race.js?v=377';
import { Traffic, LANES } from './traffic.js?v=377';
import { CityTraffic } from './cityTraffic.js?v=377';
import { CityLife, mergeStatic } from './cityLife.js?v=377';
import { WX, WET, bestCompound, wetGrip } from './wx.js?v=de2cc821';
import { PitLane, PitStop } from './pit.js?v=377';
import { PitCrew } from './pitCrew.js?v=377';
import { buildGrassTufts } from './grassTufts.js?v=377';
import { Online, NET_VER, MAX_GUESTS } from './online.js?v=377';
import { Friends, cleanId, cleanName, userName } from './friends.js?v=377';
import { COMPOUNDS } from './physics.js?v=377';
import { AIDriver } from './ai.js?v=377';
import { openCompare, simulateRefLap } from './lapCompare.js?v=9d68977f';
import { deformHit, deformFlush, deformReset, deformAmount, deformAt, splitPiece, deformSet } from './deform.js?v=ee8deb68';
import { Haptics, buzz, padRumble } from './haptics.js?v=6bf59ec5';
import { TRACKS, outlinePath } from './tracks/catalog.js?v=377';
import { CAR_CLASS, IS_F1, IS_R26, IS_MP45, IS_KART, IS_MOTO, IS_INDY, IS_NASCAR, IS_HYPER, IS_ROAD, ROAD_CLS, ROAD_DB, CLASSIC, CLASSICS, SPEC, SPECS } from './vehicle.js?v=377';
// chiave dei record/campionati per categoria ('' GT3, '.f1' F1 2026, '.r26' macchine speciali)
// kart e NASCAR: categorie a sé con i loro colori (KART_LIVERIES / NASCAR_LIVERIES)
const XCLS = IS_KART || IS_MOTO || IS_INDY || IS_NASCAR || IS_ROAD;
const CLS_KEY = CLASSIC || XCLS || IS_HYPER ? '.' + CAR_CLASS : IS_F1 ? '.f1' : '';
const CLS_LABEL = CLASSIC ? CLASSIC.name.toUpperCase() : 'FORMULA 1';
// nome della categoria nei titoli (F1 e speciali, GT3, kart)
// avversari al massimo: 21 (22 vetture); NASCAR 39 (40 vetture come nella Cup Series)
const MAX_BOTS = IS_NASCAR ? 39 : IS_INDY ? 26 : CAR_CLASS === 'gt' || IS_HYPER ? 30 : 21;   // (GT3 e Hypercar: fino a 31 auto come le gare GT vere)
// gara WEC (con le Hypercar o con le GT3): metà griglia dell'altra categoria, con la sua fisica e la sua linea
const WEC_OK = IS_HYPER || CAR_CLASS === 'gt';
const WEC_OTHER = IS_HYPER ? 'gt' : 'hyper';
const wecOn = () => WEC_OK && !!settings.wec && settings.driveMode !== 'arcade' && !PUBLIC;
const wecVars = () => (IS_HYPER ? GT3_ALL.filter(v => v !== 'gt3r' && v !== 'sls') : HY_VARIANTS);
let wecLine = null;
const getWecLine = () => (wecLine && wecLine.track === track ? wecLine : (wecLine = new RacingLine(track, 1.6, SPECS[WEC_OTHER])));
const preloadWec = () => Promise.all([loadKind(WEC_OTHER).catch(() => null), ...wecVars().map(v => loadVariant(v, 'mid').catch(() => null))]);
const CLS_NAME = IS_F1 ? CLS_LABEL : IS_KART ? 'KART' : IS_MOTO ? 'MOTOGP' : IS_INDY ? 'INDYCAR' : IS_NASCAR ? 'NASCAR' : IS_ROAD ? SPEC.label : IS_HYPER ? 'HYPERCAR' : 'GT3';
// GT3 o Hypercar scelta (le due categorie hanno ognuna la sua)
const gvKey = () => (IS_HYPER ? 'hyCar' : 'gtCar');
const curGv = () => (GT_VARIANTS.includes(settings[gvKey()]) ? settings[gvKey()] : 'gt3r');
const clsShort = c => (c === 'f1' ? 'F1' : c === 'kart' ? 'KART' : c === 'moto' ? 'MOTOGP' : c === 'indy' ? 'INDYCAR' : c === 'nascar' ? 'NASCAR' : c === 'f40' ? 'F40' : c === 'uno' ? 'UNO TURBO' : c === 'mul' ? 'MULTIPLA' : c === 'yar' ? 'YARIS' : c === 'mx5' ? 'MX-5' : ROAD_DB[c] ? ROAD_DB[c].short : c === 'hyper' ? 'HYPERCAR' : 'GT3');
const isX = c => c === 'kart' || c === 'moto' || c === 'indy' || c === 'nascar' || ROAD_CLS.includes(c);
const xList = c => (c === 'nascar' ? NASCAR_LIVERIES : c === 'moto' ? MOTO_LIVERIES : c === 'indy' ? INDY_LIVERIES : c === 'f40' ? F40_LIVERIES : c === 'uno' ? UNO_LIVERIES : c === 'mul' ? MUL_LIVERIES : c === 'yar' ? YAR_LIVERIES : c === 'mx5' ? MX5_LIVERIES : ROAD_DB[c] ? roadLiv(c) : KART_LIVERIES);
const xKey = c => (c === 'nascar' ? 'nasLiv' : c === 'moto' ? 'motoLiv' : c === 'indy' ? 'indyLiv' : ROAD_CLS.includes(c) ? c + 'Liv' : 'kartLiv');
const xLiv = c => xList(c)[settings[xKey(c)] | 0] || xList(c)[0];
import { ARCADE, TOW_NAMES, RUBBER_NAMES } from './driveMode.js?v=68c3b840';
import { cartoonize } from './cartoon.js?v=9c734d90';
import { Garage } from './garage.js?v=2489f181';
import { addNightLights, nightShading } from './nightLights.js?v=82966c28';
import { PUBLIC, pubText, pubPage } from './edition.js?v=f01fe25a';
import { addLandmarks } from './landmarks.js?v=377';
import { trackFlagHTML } from './flags.js?v=4a67e688';
import { openLab, partObject } from './partLab.js?v=377';
import { PodiumStage } from './podium3d.js?v=3db5a117';
import { TEAMS, TEAMS_2026, SEASONS, kindOfTeam, teamById, f1Grid, loadLiveryMaps } from './f1Teams.js?v=377';

// ---------------------------------------------------------------- utilità
const $ = id => document.getElementById(id);
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (_) { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) { /* spazio esaurito o bloccato */ } },
};
// record di Monza e Daytona cancellati una volta (fatti con auto modificate), anche quelli condivisi con gli amici
try {
  if (!localStorage.getItem('novaf1.mig.recMD')) {
    const un = [];
    for (const k of Object.keys(localStorage)) {
      const m = /^novaf1\.(best|bestSectors)\.v3\.(monza|daytona)(\.([a-z0-9_]+))?(\.arc)?$/.exec(k);
      if (!m) continue;
      localStorage.removeItem(k);
      if (m[1] === 'best') un.push(m[2] + '_' + (m[4] || 'gt') + (m[5] ? '_arc' : ''));
    }
    localStorage.setItem('novaf1.recUnpub', JSON.stringify(un));
    localStorage.setItem('novaf1.mig.recMD', '1');
  }
} catch (_) { /* niente */ }
const fmt = t => {
  if (t == null || !isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(3)}`;
};
const lerpAngle = (a, b, t) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + d * t; };

const isTouch = ('ontouchstart' in window) || matchMedia('(pointer: coarse)').matches;
if (isTouch) document.body.classList.add('touch');

const settings = Object.assign({ auto: true, tc: true, abs: true, ghost: true, cam: 0, quality: isTouch ? 'low' : 'high', tiltInvert: false, tiltSens: 22, line: 'full', steer: 'buttons', raceLaps: 5, raceBots: 9, raceStrength: 60, raceStart: 10, damage: 'sim', msgs: false, raceTyre: 'M', track: 'nova', carClass: 'gt', audio: 1, radio: true, f1Team: 'redbull', driveMode: 'sim', arcTow: 1, arcRubber: 1, gameType: 'race', weekend: 'osq', tod: 'day', weather: 'dry' }, store.get('novaf1.settings') || {});
// macchine speciali: solo la vettura vera di ogni stagione (chi aveva scelto i colori di un'altra squadra torna all'originale)
if (CLASSIC && SEASONS[CAR_CLASS] && settings.f1Team !== SEASONS[CAR_CLASS][0].id && kindOfTeam(settings.f1Team) === CAR_CLASS) settings.f1Team = SEASONS[CAR_CLASS][0].id;
// (tornando dalla NASCAR con 40 vetture: le altre categorie ne hanno al massimo 22)
if (settings.raceBots > MAX_BOTS) { settings.raceBots = MAX_BOTS; settings.raceStart = Math.min(settings.raceStart, MAX_BOTS + 1); }
// quando si apre il gioco (non quando si ricarica da solo per cambiare pista, categoria o gara online)
// la pista dello sfondo è una a caso, mai il Nordschleife: 20 km da costruire, ci metteva tantissimo a partire
try {
  if (!sessionStorage.getItem('novaf1.opened')) {
    sessionStorage.setItem('novaf1.opened', '1');
    const pool = TRACKS.filter(t => t.id !== 'nordschleife' && t.id !== 'autostrada' && !t.freeOnly && t.id !== settings.track);
    if (pool.length) { settings.track = pool[Math.floor(Math.random() * pool.length)].id; store.set('novaf1.settings', settings); }
  }
  // l'autostrada (33 km) si costruisce solo quando serve davvero: si sta entrando in guida libera
  // (in tutti gli altri ricaricamenti, per esempio cambiando vettura o tornando al menu, una pista leggera)
  const nx = sessionStorage.getItem('novaf1.next');
  if ((settings.track === 'autostrada' || settings.track === 'citta') && !(settings.free && ['setup', 'hub', 'trial', 'race', 'replay'].includes(nx))) {
    const pool = TRACKS.filter(t => t.id !== 'nordschleife' && t.id !== 'autostrada' && !t.freeOnly);
    if (pool.length) { settings.track = pool[Math.floor(Math.random() * pool.length)].id; store.set('novaf1.settings', settings); }
  }
} catch (e) { /* niente */ }
// modalità di guida: realistica (simulazione) o arcade (driveMode.js)
const ARC = () => settings.driveMode === 'arcade';
// arcade con la GT3 salvata (non dovrebbe succedere): si passa alla Formula 1
if (settings.driveMode === 'arcade' && (!IS_F1 || IS_R26)) { settings.carClass = 'f1'; store.set('novaf1.settings', settings); location.reload(); }
// in arcade i danni "simulazione" diventano una barra di salute senza forature né guasti
// arcade: solo F1 in versione cartoon (stile iRacing Arcade)
// protezione della grafica Ultra: se l'ultima volta il gioco si è bloccato mentre partiva in Ultra
// (memoria della scheda video finita), questa volta si torna su Alta invece di bloccarsi di nuovo
let qFallback = false;
try {
  if (settings.quality === 'ultra' && localStorage.getItem('novaf1.qguard') === 'ultra') {
    settings.quality = 'high'; localStorage.setItem('novaf1.settings', JSON.stringify(settings)); qFallback = true;
  }
  if (settings.quality === 'ultra') localStorage.setItem('novaf1.qguard', 'ultra'); else localStorage.removeItem('novaf1.qguard');
} catch (e) { /* niente */ }
// qualità: 'low' (leggera), 'high' (alta), 'ultra' (massima: tutto al massimo, anche se pesa)
// grafica MINIMA (telefoni Android deboli): come la leggera, più risoluzione ridotta, niente ombre né
// antialiasing, avversari con la vettura semplice e la tua nella versione leggera
// MODALITÀ FLUIDA (scelta nelle impostazioni): prima di tutto 60 fotogrammi al secondo fissi, come nei giochi per
// telefono. Niente effetti da ripresa TV, ombre più leggere, niente riflessi dell'asfalto bagnato, Ultra diventa Alta,
// e se il telefono fa ancora fatica si disegna con un po' meno pixel e le ombre a fotogrammi alterni. Contatore in alto.
const FLUID = !!settings.fluid;
const MINQ = settings.quality === 'min', QS = MINQ ? 'low' : FLUID && settings.quality === 'ultra' ? 'high' : settings.quality;
const ULTRA = settings.quality === 'ultra' && !FLUID, HIQ = QS !== 'low';
// ultra: carrozzerie con vernice trasparente lucida (clearcoat) e, sulla tua vettura, i riflessi veri
// di quello che ha intorno (una ripresa a 360° aggiornata mentre guidi)
const ccCache = new Map();
let carCube = null, tufts = null;
function carEnv() {
  if (!ULTRA) return null;
  if (!carCube) {
    const rt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType });
    carCube = { rt, cam: new THREE.CubeCamera(0.5, 1800, rt), n: 0 };
  }
  return carCube.rt.texture;
}
// vernice da auto vera (grafica alta e ultra): strato di trasparente lucido sopra il colore, scagliette
// metallizzate che brillano al sole, sporco e gomma che salgono dal basso durante la gara, acqua quando piove
const PAINT_GLSL = {
  vpars: 'varying vec3 vCarP;',
  vmain: 'vCarP = position;',
  fpars: `varying vec3 vCarP; uniform float uDirt, uCarWet; uniform vec2 uCarY;
    float cH1(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
    float cN3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(mix(cH1(i), cH1(i + vec3(1,0,0)), f.x), mix(cH1(i + vec3(0,1,0)), cH1(i + vec3(1,1,0)), f.x), f.y),
                 mix(mix(cH1(i + vec3(0,0,1)), cH1(i + vec3(1,0,1)), f.x), mix(cH1(i + vec3(0,1,1)), cH1(i + vec3(1,1,1)), f.x), f.y), f.z); }`,
  color: `
    float cHt = clamp((vCarP.y - uCarY.x) / max(uCarY.y - uCarY.x, 0.05), 0.0, 1.0);
    float cDn = cN3(vCarP * 4.0) * 0.6 + cN3(vCarP * 13.0) * 0.4;
    // sporco: parte dal basso (fiancate, diffusore, dietro le ruote) e sale con i giri
    float dirtM = clamp(uDirt * 1.7 - cHt * 1.9 + (cDn - 0.5) * 0.7 + 0.25 * uDirt * smoothstep(0.0, -2.0, vCarP.x), 0.0, 1.0) * smoothstep(0.0, 0.08, uDirt);
    vec3 dirtC = mix(vec3(0.36, 0.31, 0.25), vec3(0.27, 0.28, 0.29), uCarWet) * (0.75 + 0.5 * cDn);
    diffuseColor.rgb = mix(diffuseColor.rgb, dirtC, dirtM * 0.8);
    diffuseColor.rgb *= 1.0 - 0.08 * uCarWet;`,
  rough: 'roughnessFactor = mix(roughnessFactor, 0.8, dirtM * (1.0 - 0.6 * uCarWet));',
  normal: `
    { vec3 fp = vCarP * 230.0, ci = floor(fp);
      vec3 r3 = vec3(cH1(ci), cH1(ci + 17.3), cH1(ci + 41.7)) - 0.5;
      float fw = length(fwidth(fp));
      normal = normalize(normal + r3 * 0.42 * (1.0 - smoothstep(0.35, 1.1, fw)) * (1.0 - dirtM)); }`,
  coat: `
    material.clearcoat *= 1.0 - 0.85 * dirtM;
    material.clearcoatRoughness = mix(material.clearcoatRoughness, 0.55, dirtM * (1.0 - uCarWet));`,
};
function paintShader(p, U) {
  const base = p.onBeforeCompile, key = (p.customProgramCacheKey !== THREE.Material.prototype.customProgramCacheKey && p.customProgramCacheKey) ? p.customProgramCacheKey() : '';
  p.onBeforeCompile = (sh, r) => {
    base.call(p, sh, r);
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + PAINT_GLSL.vpars).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + PAINT_GLSL.vmain);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + PAINT_GLSL.fpars)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + PAINT_GLSL.color)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + PAINT_GLSL.rough)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + PAINT_GLSL.normal)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n' + PAINT_GLSL.coat);
  };
  p.customProgramCacheKey = () => key + '|carPaint';
}
function ultraCar(model, env = null) {
  if (!HIQ || !model || !model.root) return;
  if (!ULTRA) env = null;
  // uniformi della vettura: sporco (cresce in gara), pioggia, altezza della carrozzeria
  const U = model.paintU || (model.paintU = { uDirt: { value: 0 }, uCarWet: { value: WX.wet }, uCarY: { value: new THREE.Vector2(...(model.yr || [0, 1.2])) } });
  if (WX.change && !carWetU.includes(U.uCarWet)) carWetU.push(U.uCarWet);
  const keep = new Set(Object.values(model.materials || {}).filter(m => m && m !== model.materials.paint));
  model.root.traverse(o => {
    if (!o.isMesh || !o.material || Array.isArray(o.material)) return;
    const m = o.material;
    if (!m.isMeshStandardMaterial || keep.has(m) || m.transparent) return;
    if (m.isMeshPhysicalMaterial) { if (env && !m.envMap) { m.envMap = env; m.envMapIntensity = 1.1; } return; }
    const paint = /PAINT|chasis|chassis|body|livery|carroz/i.test(m.name || '') || m.userData.livery || m === (model.materials && model.materials.paint);
    const key = m.uuid + (env ? ':e' : '') + (paint ? ':' + model.root.uuid : '');
    let p = ccCache.get(key);
    if (!p) {
      if (paint) {
        p = new THREE.MeshPhysicalMaterial();
        THREE.MeshStandardMaterial.prototype.copy.call(p, m);
        p.defines = { STANDARD: '', PHYSICAL: '' };
        const matte = m.roughness > 0.38;                          // livree opache (alcune F1): trasparente satinato
        p.clearcoat = matte ? 0.3 : 1; p.clearcoatRoughness = matte ? 0.35 : 0.04; p.roughness = Math.max(0.2, m.roughness);
        if (model.kind !== 'f1' && model.kind !== 'r26' && model.kind !== 'mp45') p.metalness = Math.max(p.metalness, 0.2);    // GT: vernice metallizzata (senza scurire il colore)
        p.onBeforeCompile = m.onBeforeCompile; p.customProgramCacheKey = m.customProgramCacheKey;
        paintShader(p, U);
      } else if (env) { p = m.clone(); p.onBeforeCompile = m.onBeforeCompile; p.customProgramCacheKey = m.customProgramCacheKey; }
      else return;
      if (env) { p.envMap = env; p.envMapIntensity = paint ? 1.15 : 1; }
      ccCache.set(key, p);
    }
    o.material = p;
  });
}
function ultraReflections() {
  if (!ULTRA || !carCube || !car || mode === 'menu') return;
  if ((carCube.n++ % 3) !== 0) return;              // un aggiornamento ogni 3 fotogrammi
  carCube.cam.position.set(phys.x, phys.y + 0.9, phys.z);
  const vis = car.root.visible, au = renderer.shadowMap.autoUpdate;
  car.root.visible = false; renderer.shadowMap.autoUpdate = false;
  if (tufts) tufts.visible = false;            // l'erba non si vede nei riflessi (e pesa)
  carCube.cam.update(renderer, scene);
  car.root.visible = vis; renderer.shadowMap.autoUpdate = au;
  if (tufts) tufts.visible = true;
}
const makeCar = (o = {}) => { const c = createGT(o); return ARC() ? cartoonize(c, { ghost: o.ghost, outline: o.lod !== 'mid' || HIQ }) : c; };
const dmMode = () => (ARC() && settings.damage === 'sim' ? 'reduced' : settings.damage);
if (HIQ) document.body.classList.add('hq');
const saveSettings = () => store.set('novaf1.settings', settings);

// schermata di caricamento in stile F1 25: nome e bandiera, mappa del circuito, dati e un consiglio
const TIPS = [
  'In qualifica secca hai un solo giro: quattro ruote oltre i cordoli e il tempo viene cancellato.',
  'Le gomme danno il massimo tra 90 e 110 °C: nel giro di lancio scaldale con accelerate e frenate decise.',
  "Alla partenza tieni il gas a metà: troppo e le ruote pattinano, poco e il motore si spegne di giri.",
  'Gara online: uno crea la gara e dà il codice di 4 cifre all\'altro, che lo scrive in GARA ONLINE › ENTRA.',
  'Commissari come in F1: ogni uscita con quattro ruote cancella il giro; alla 4ª arrivano 5 secondi di penalità. Chi causa una collisione prende 5 o 10 secondi.',
  'Ai box puoi andare in ogni gara e in ogni giro: chiama BOX (tasto X), scegli le gomme e all\'imbocco la vettura entra da sola.',
  'Il livello IA va da 0 a 140: già a 60 i bot sono più veloci di molti piloti, oltre 110 sono alieni.',
  "La scia è forte sui rettilinei lunghi: stai dietro fino alla staccata e poi esci all'interno.",
  'Con i danni in simulazione un urto può rompere ala, sospensioni o radiatore: guarda lo stato nel menu di pausa.',
  'Telecamera T: quella sopra l\'halo, come nelle dirette TV. Si cambia con C o col tasto 🎥.',
];
function fillLoading(id) {
  const t = TRACKS.find(x => x.id === id) || TRACKS[0];
  $('ldKind').textContent = settings.gameType === 'trial' ? 'PROVA A TEMPO' : 'GRAN PREMIO';
  $('ldName').textContent = t.name.toUpperCase();
  $('ldPlace').textContent = t.place;
  $('ldFlag').innerHTML = trackFlagHTML(t);
  const { d, start } = outlinePath(t, 600, 400, 16);
  $('ldMap').innerHTML = `<path d="${d}" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="22" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="#fff" stroke-width="6" stroke-linejoin="round" class="ldPath"/><circle cx="${start[0]}" cy="${start[1]}" r="10" fill="#ff8a1c"/>`;
  const rec = store.get('novaf1.best.v3' + (id && id !== 'nova' ? '.' + id : '') + CLS_KEY + (settings.driveMode === 'arcade' ? '.arc' : ''));
  const km = parseFloat(t.km.replace(',', '.')), race = settings.gameType !== 'trial';
  const st = [['LUNGHEZZA', t.km + ' km'], ['CURVE', t.corners]];
  if (race) st.push(['GIRI', settings.raceLaps], ['DISTANZA', (km * settings.raceLaps).toFixed(1).replace('.', ',') + ' km']);
  st.push(['IL TUO RECORD', rec ? fmt(rec.time) : '—']);
  $('ldStats').innerHTML = st.map(([a, b]) => `<div><small>${a}</small><b>${b}</b></div>`).join('') + `<p>${t.info}</p>`;
  $('ldTip').innerHTML = '<b>CONSIGLIO</b> ' + TIPS[Math.floor(Math.random() * TIPS.length)];
}
fillLoading(settings.track);

// ---------------------------------------------------------------- renderer / scena
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !MINQ, powerPreference: 'high-performance' });
// ultra: si disegna a risoluzione più alta dello schermo (immagine più nitida, bordi più puliti)
renderer.setPixelRatio(MINQ ? 0.75 : FLUID ? Math.min(devicePixelRatio, 1.25) : ULTRA ? Math.min(2, Math.max(1.25, devicePixelRatio * 1.25)) : Math.min(devicePixelRatio, QS === 'low' ? 1.5 : 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.shadowMap.enabled = !MINQ;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(ENV.horizon, 420, 2700);
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, MINQ ? 2500 : FLUID ? 4000 : 9000);
// schermo diviso (due giocatori, due controller): la telecamera del giocatore 2 e il suo controller
const camera2 = new THREE.PerspectiveCamera(50, 1, 0.1, MINQ ? 2500 : 9000);
const p2In = new PadPlayer(), cam2 = { init: false, yaw: 0, cy: 0, mode: 1 };
// vibrazione (haptics.js): giocatore 1 sul telefono, sul telefono-volante o sul controller; giocatore 2 sul suo controller
const hap = new Haptics((ms, st, wk, kind) => {
  if (settings.vibra === false) return;
  if (wheelNet && wheelNet.connected) { if (kind === 'hit') wheelNet.send({ k: 'hv', ms: Math.round(ms) }); return; }     // (il ritmo continuo viaggia nei dati del volante)
  if (input.usingPad) padRumble(input.padSlot, ms, st, wk); else if (isTouch) buzz(ms);
});
const hap2 = new Haptics((ms, st, wk) => { if (settings.vibra !== false) padRumble(p2In.slot, ms, st, wk); });
const offFrac = ph => { let n = 0; for (const w of ph.wheels) if (w.sf && (w.sf.type === SURF.GRASS || w.sf.type === SURF.GRAVEL)) n++; return n / 4; };
let split = false, SPLITV = false;
const splitOn = () => !!(split && race && race.p2);

const hemi = new THREE.HemisphereLight(0xd6e8ff, 0x5d7a3a, 1.2);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffe7c8, 2.7);
sun.castShadow = true;
let shadowSize = QS === 'low' || FLUID ? 1024 : ULTRA ? Math.min(6144, renderer.capabilities.maxTextureSize) : 4096;
sun.shadow.mapSize.set(shadowSize, shadowSize);
// con grafica alta l'ombra copre molto più spazio (palazzi e alberi lontani) con la stessa nitidezza
const SHR = ULTRA ? 190 : HIQ ? 140 : 70;
Object.assign(sun.shadow.camera, { left: -SHR, right: SHR, top: SHR, bottom: -SHR, near: 1, far: 800 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = HIQ ? 0.12 : 0.06;
scene.add(sun, sun.target);
const SUN_DIR = ENV.sunDir;
let perfAvg = 1 / 60, perfSlow = false, shadowTick = 0;
const sunTmp = new THREE.Vector3(), sunU = new THREE.Vector3(), sunV = new THREE.Vector3(), sunUp = new THREE.Vector3(0, 1, 0);

// pista scelta: i dati di Baku (OpenStreetMap) si caricano solo se servono
let CITY = null;      // Nova City (guida libera): città inventata, si guida ovunque (city.js)
if (settings.track === 'citta') {
  try { CITY = await import('./city.js?v=377'); selectTrack(CITY.cityTrackDef()); }
  catch (e) { console.warn('città non caricata', e); CITY = null; settings.track = 'nova'; }
} else if (settings.track === 'baku') {
  try { const mod = await import('./tracks/bakuData.js?v=9d35ef21'); selectTrack(bakuTrack(mod.default)); }
  catch (e) { console.warn('Baku non caricata', e); settings.track = 'nova'; }
} else if (TRACKS.find(t => t.id === settings.track && t.real)) {
  // circuito vero del calendario (fabbrica di piste)
  const meta = TRACKS.find(t => t.id === settings.track);
  try { const mod = await import(`./tracks/${meta.id}Data.js?v=377`); selectTrack(realTrack(meta, mod.default)); }
  catch (e) { console.warn('circuito non caricato', meta.id, e); settings.track = 'nova'; }
} else if (settings.track === 'spa') {
  // Spa: tracciato, terreno, boschi ed edifici veri (OpenStreetMap + modello del terreno)
  try {
    const mod = await import('./tracks/spaData.js?v=d583012a');
    selectTrack(spaTrack(mod.default));
  } catch (e) { console.warn('Spa non caricata', e); settings.track = 'nova'; }
}
const keyOf = id => (id && id !== 'nova' ? '.' + id : '') + CLS_KEY;
const trackKey = keyOf(settings.track);   // record separati per circuito e categoria
const track = CITY ? new CITY.CityTrack() : new Track();
document.body.classList.toggle('town', !!TRACK.town);
// Baku e Nova: luce del tramonto: sole basso e caldo, ombre lunghe, cielo che sfuma nell'arancio,
// foschia dorata in lontananza (in campagna il terreno riflette una luce più verde e si vede più lontano)
const SUNSET = !TRACK.model && settings.tod === 'sunset';
// notturna (come Singapore, Bahrein, Las Vegas): cielo nero con stelle e luna, pista illuminata a giorno dai fari
const NIGHT = !TRACK.model && settings.tod === 'night';
const TOD_NAME = { day: 'GIORNO', sunset: 'TRAMONTO', night: 'NOTTURNA' };
const nextTod = t => t === 'sunset' ? 'night' : t === 'night' ? 'day' : 'sunset';

// "look" di ogni pista di giorno, come le riprese TV: luce più contrastata (sole forte, ombre più
// profonde), foschia dello stesso colore del cielo all'orizzonte e correzione colore propria
const LOOKS = {
  // Spa: Ardenne, aria umida, cielo chiaro velato, verdi profondi e poco saturi
  spa: { top: 0x3a6db0, hor: 0xbfcad3, sunC: 0xfff3e2, sun: 3.4, sky: 0xbfd2e6, gnd: 0x4a5536, hemi: 0.82, fog: [0xc3ccd3, 380, 3000], exp: 1.0,
    grade: { sat: 0.88, con: 1.07, lift: 0.012, shadow: [0.95, 1.0, 1.05], high: [1.03, 1.01, 0.97] } },
  // Baku: luce calda del Caspio, polvere chiara nell'aria, pietra calcarea luminosa
  baku: { top: 0x3f7cc4, hor: 0xd3d0c6, sunC: 0xffeed4, sun: 3.4, sky: 0xc8d8ea, gnd: 0x7d7466, hemi: 0.85, fog: [0xd2cfc5, 420, 2900], exp: 0.98,
    grade: { sat: 0.95, con: 1.08, lift: 0.01, shadow: [0.96, 1.0, 1.05], high: [1.05, 1.0, 0.94] } },
  // Nova City: luce del Mediterraneo, aria limpida sul mare
  citta: { top: 0x3478c8, hor: 0xcfdbe6, sunC: 0xfff0da, sun: 3.4, sky: 0xc8dbef, gnd: 0x6f6a5e, hemi: 0.88, fog: [0xcfd9e2, 500, 3400], exp: 1.0,
    grade: { sat: 0.97, con: 1.07, lift: 0.008, shadow: [0.96, 1.0, 1.05], high: [1.04, 1.0, 0.95] } },
  // Nova: pomeriggio limpido
  nova: { top: 0x2c68bf, hor: 0xb6cbe0, sunC: 0xfff1de, sun: 3.3, sky: 0xc6dcf5, gnd: 0x5c6844, hemi: 0.9, fog: [0xb8cbdf, 600, 3800], exp: 1.0,
    grade: { sat: 0.94, con: 1.06, lift: 0.008, shadow: [0.96, 1.0, 1.05], high: [1.04, 1.0, 0.96] } },
};
// circuiti veri: luce del posto secondo il clima (deserto caldo e velato, tropici umidi, città, dune sul mare…)
Object.assign(LOOKS, {
  temperate: { top: 0x3368b8, hor: 0xbccbd8, sunC: 0xfff2e0, sun: 3.3, sky: 0xc4d6ea, gnd: 0x56643f, hemi: 0.88, fog: [0xbfccd8, 450, 3300], exp: 1.0,
    grade: { sat: 0.92, con: 1.06, lift: 0.01, shadow: [0.96, 1.0, 1.05], high: [1.04, 1.0, 0.96] } },
  dry: { top: 0x3a76c4, hor: 0xd6d2c2, sunC: 0xffefd6, sun: 3.5, sky: 0xcbd8e6, gnd: 0x7a6e54, hemi: 0.86, fog: [0xd4cfbf, 450, 3200], exp: 0.98,
    grade: { sat: 0.94, con: 1.07, lift: 0.01, shadow: [0.96, 1.0, 1.05], high: [1.05, 1.0, 0.94] } },
  desert: { top: 0x4580c4, hor: 0xe6d6b8, sunC: 0xffe9c8, sun: 3.7, sky: 0xd2dce6, gnd: 0xa08a64, hemi: 0.84, fog: [0xe2d4b6, 380, 2900], exp: 0.96,
    grade: { sat: 0.96, con: 1.08, lift: 0.014, shadow: [0.97, 1.0, 1.04], high: [1.06, 1.0, 0.92] } },
  tropical: { top: 0x2f72c8, hor: 0xc8dbe8, sunC: 0xfff4e2, sun: 3.4, sky: 0xc6dcf0, gnd: 0x4e6a3a, hemi: 0.92, fog: [0xc6d6e2, 400, 3000], exp: 1.0,
    grade: { sat: 1.0, con: 1.05, lift: 0.01, shadow: [0.95, 1.0, 1.05], high: [1.03, 1.0, 0.97] } },
  urban: { top: 0x3a6db4, hor: 0xc9cfd4, sunC: 0xfff0dc, sun: 3.3, sky: 0xc8d4e2, gnd: 0x6a665c, hemi: 0.88, fog: [0xc6ccd2, 380, 2800], exp: 1.0,
    grade: { sat: 0.92, con: 1.07, lift: 0.012, shadow: [0.95, 1.0, 1.05], high: [1.04, 1.0, 0.96] } },
  dunes: { top: 0x3d6fb4, hor: 0xc9d3da, sunC: 0xfff3e6, sun: 3.2, sky: 0xc6d4e2, gnd: 0x7c8058, hemi: 0.9, fog: [0xc7d0d8, 420, 3000], exp: 1.0,
    grade: { sat: 0.9, con: 1.05, lift: 0.012, shadow: [0.95, 1.0, 1.06], high: [1.03, 1.0, 0.97] } },
});
const LOOK = !SUNSET && !NIGHT ? LOOKS[TRACK.id] || (TRACK.meta && LOOKS[TRACK.meta.climate]) || LOOKS.nova : null;
function gradeToneMapping(G) {
  const v = a => `vec3(${a.map(x => x.toFixed(3)).join(',')})`;
  THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(
    'vec3 CustomToneMapping( vec3 color ) { return color; }',
    `vec3 CustomToneMapping( vec3 color ) {
      vec3 c = ACESFilmicToneMapping( color );
      vec3 s = sqrt( max( c, 0.0 ) );
      float l = dot( s, vec3( 0.2126, 0.7152, 0.0722 ) );
      s = mix( vec3( l ), s, ${G.sat.toFixed(3)} );
      s = mix( s, s * s * ( 3.0 - 2.0 * s ), ${((G.con - 1) * 2.6).toFixed(3)} );
      s *= mix( ${v(G.shadow)}, ${v(G.high)}, smoothstep( 0.2, 0.8, l ) );
      s += ${G.lift.toFixed(3)} * ( 1.0 - s );
      return s * s;
    }`);
  renderer.toneMapping = THREE.CustomToneMapping;
}
if (!TRACK.model && !SUNSET && !NIGHT) {
  // giorno (come F1 25): sole alto di pomeriggio, cielo azzurro con nuvole
  const L = LOOK;
  ENV.skyTop = L.top; ENV.horizon = L.hor;
  ENV.sunDir.set(0.55, 0.62, -0.56).normalize();
  sun.color.set(L.sunC); sun.intensity = L.sun;
  hemi.color.set(L.sky); hemi.groundColor.set(L.gnd); hemi.intensity = L.hemi;
  scene.fog = new THREE.Fog(L.fog[0], L.fog[1], L.fog[2]);
  renderer.toneMappingExposure = L.exp;
}
if (SUNSET) {
  ENV.skyTop = 0x3a6fb8; ENV.horizon = 0xf2c28c;
  ENV.sunDir.set(0.72, 0.26, -0.64).normalize();
  sun.color.set(0xffb36b); sun.intensity = 3.1;
  hemi.color.set(0xb4c4e4); hemi.groundColor.set(track.street ? 0x6a5442 : 0x5a5e3a); hemi.intensity = 0.95;
  scene.fog = track.street ? new THREE.Fog(0xe9c39a, 260, 2300) : new THREE.Fog(0xe9c39a, 420, 3200);
  renderer.toneMappingExposure = 1.02;
}
if (NIGHT) {
  ENV.night = 1;
  ENV.skyTop = 0x02040b; ENV.horizon = track.street ? 0x1c1820 : 0x0a0e18;
  ENV.moonDir = new THREE.Vector3(-0.45, 0.42, 0.62).normalize();
  // i fari stanno in alto tutt'intorno: luce quasi a picco, ombre corte sotto le macchine
  ENV.sunDir.set(0.16, 0.95, -0.27).normalize();
  sun.color.set(0xf2f0ff); sun.intensity = 2.3;
  hemi.color.set(0x3a4766); hemi.groundColor.set(0x1c1a17); hemi.intensity = 0.62;
  scene.fog = new THREE.Fog(ENV.horizon, 140, 1300);
  renderer.toneMappingExposure = 1.05;
  // città: niente fari da stadio, luna e lampioni
  if (TRACK.town) { sun.intensity = 0.5; hemi.intensity = 0.55; scene.fog = new THREE.Fog(ENV.horizon, 120, 1600); }
  else try { nightShading(track); } catch (e) { console.warn('luce notturna non disponibile', e); }
}
const NIGHT_GRADE = { sat: 0.92, con: 1.1, lift: 0.0, shadow: [0.9, 0.96, 1.1], high: [1.05, 1.0, 0.94] };
document.body.classList.toggle('wet', WX.wet > 0);
document.body.classList.toggle('night', NIGHT);
// pioggia: cielo coperto, niente sole diretto (ombre leggere), foschia d'acqua che accorcia la vista,
// colori spenti e un po' freddi come nelle gare bagnate in TV
const WET_GRADE = { sat: 0.74, con: 1.05, lift: 0.014, shadow: [0.95, 0.99, 1.05], high: [0.98, 1.0, 1.03] };
if (WX.wet > 0 && !TRACK.model) {      // (meteo variabile: si parte asciutti, il cielo si chiude in wxLook)
  const R = WX.rain, heavy = R > 0.7;
  ENV.rain = R;
  const fogC = heavy ? 0x737b84 : 0xa7aeb5;
  if (NIGHT) {
    // pioggia di notte: niente stelle, la luce dei fari si perde nell'acqua
    ENV.horizon = 0x0e1118; ENV.skyTop = 0x05070c;
    sun.intensity = heavy ? 1.5 : 1.9; hemi.intensity = 0.55;
    scene.fog = new THREE.Fog(0x0e1118, heavy ? 30 : 90, heavy ? 600 : 1100);
  } else {
  ENV.horizon = fogC; ENV.skyTop = heavy ? 0x4a525c : 0x6f7984;
  sun.color.set(SUNSET ? 0xd9b59a : 0xdfe6ee); sun.intensity = heavy ? 0.55 : 1.25;
  hemi.color.set(heavy ? 0xaeb8c3 : 0xbcc6d1); hemi.groundColor.set(track.street ? 0x4a4842 : 0x3d4537); hemi.intensity = heavy ? 1.25 : 1.15;
  scene.fog = new THREE.Fog(fogC, heavy ? 40 : 140, heavy ? 850 : 2000);
  renderer.toneMappingExposure = heavy ? 0.98 : 1.04;
  }
}
const GRADE = WX.wet > 0 && !TRACK.model ? WET_GRADE : NIGHT ? NIGHT_GRADE : LOOK ? LOOK.grade : null;
const sounds = new Sound();
sounds.level = settings.audio; sounds.radioOn = settings.radio;
// l'audio del browser parte solo dopo un tocco: lo si accende al primo gesto
for (const ev of ['pointerdown', 'keydown', 'touchstart']) addEventListener(ev, () => sounds.init(), { capture: true, passive: true });
addEventListener('click', e => { if (e.target.closest && e.target.closest('#menu button, #pause button, #results button, .pitPanel button')) sounds.ui(); }, true);
const input = new Input();
// menu col controller: croce/stick per muoversi, A sceglie, B indietro
const padNav = new PadNav({
  garage: () => garage,
  tab: d => cycleTab(d),
  onConnect: () => showBanner('🎮 CONTROLLER COLLEGATO', 'green', 2.5, true),
});
let tunPr = null, tunK = 0, tunBase = null;
let landmarks = null;
// edizione pubblica: testi senza marchi registrati, niente scheda delle F1 storiche
if (PUBLIC) { pubPage(); const sp = document.querySelector('#gTabs [data-cat="r26"]'); if (sp) sp.remove(); document.body.classList.add('public'); }
// errori: si scrivono in piccolo sullo schermo (così si può mandare una foto), una volta sola per messaggio
const errSeen = new Set();
function showErr(e) {
  const msg = (e && (e.message || e.reason && e.reason.message || e.reason)) || String(e);
  const where = e && e.stack ? String(e.stack).split('\n').slice(0, 3).join(' | ').replace(/https?:\/\/[^ )]*\//g, '') : (e && e.filename ? `${String(e.filename).split('/').pop()}:${e.lineno}` : '');
  const key = msg + where;
  if (errSeen.has(key) || errSeen.size > 4) return;
  errSeen.add(key);
  console.error(e);
  let box = document.getElementById('errBox');
  if (!box) { box = document.createElement('div'); box.id = 'errBox'; box.style.cssText = 'position:fixed;left:6px;right:6px;bottom:6px;z-index:99;background:rgba(160,0,0,0.88);color:#fff;font:11px/1.35 monospace;padding:6px 8px;border-radius:4px;pointer-events:auto;white-space:pre-wrap;max-height:30vh;overflow:auto'; box.onclick = () => box.remove(); document.body.appendChild(box); }
  box.textContent += `ERRORE: ${msg}\n${where}\n`;
}
addEventListener('error', e => showErr(e.error || e));
// diagnostica a schermo (link con &debug=1): fotogrammi, disegni, stato della scheda grafica, avvisi
const DEBUG = /[?&]debug=1/.test(location.search);
const dbgLog = [];
if (DEBUG) for (const k of ['warn', 'log', 'error']) { const f = console[k].bind(console); console[k] = (...a) => { f(...a); const t = a.map(x => x && x.message ? x.message : String(x)).join(' ').slice(0, 220); if (k !== 'log' || /THREE|WebGL|shader|motore|disponibil/i.test(t)) { dbgLog.push(k[0].toUpperCase() + ': ' + t); if (dbgLog.length > 14) dbgLog.shift(); } }; }
let dbgN = 0, dbgT = 0, dbgBox = null;
function debugTick(now) {
  dbgN++;
  if (now - dbgT < 1000) return;
  const fps = dbgN * 1000 / Math.max(1, now - dbgT); dbgN = 0; dbgT = now;
  if (!dbgBox) { dbgBox = document.createElement('div'); dbgBox.style.cssText = 'position:fixed;left:4px;top:4px;z-index:100;background:rgba(0,0,0,0.8);color:#7f7;font:10px/1.3 monospace;padding:5px;max-width:70vw;white-space:pre-wrap;pointer-events:none'; document.body.appendChild(dbgBox); }
  const gl = renderer.getContext(), I = renderer.info;
  let px = '?';
  try { const b = new Uint8Array(4); gl.readPixels(gl.drawingBufferWidth >> 1, gl.drawingBufferHeight >> 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, b); px = [...b].join(','); } catch (e) { px = 'err'; }
  dbgBox.textContent = `v377 ${mode} fps ${fps.toFixed(0)} q ${settings.quality} tod ${settings.tod || 'day'} post ${!!post}\n`
    + `lost ${gl.isContextLost()} gl2 ${renderer.capabilities.isWebGL2} buf ${gl.drawingBufferWidth}x${gl.drawingBufferHeight} canvas ${canvas.clientWidth}x${canvas.clientHeight}\n`
    + `calls ${I.render.calls} tris ${I.render.triangles} prog ${I.programs ? I.programs.length : '?'} geo ${I.memory.geometries} tex ${I.memory.textures} exp ${renderer.toneMappingExposure.toFixed(2)} px ${px}\n`
    + `grafica livello ${GOV.lvl}/${GOV_MAX} gpu ${(GOV.gpu || '?').slice(0, 60)}\n`
    + `cam ${camera.position.toArray().map(v => v.toFixed(0)).join(',')} scene ${scene.children.length} track ${TRACK.id}\n` + dbgLog.join('\n');
}
addEventListener('unhandledrejection', e => showErr(e.reason || e));
// anche gli shader che la scheda grafica rifiuta (finirebbero solo nella console)
{ const ce = console.error.bind(console); console.error = (...a) => { ce(...a); const t = a.map(String).join(' '); if (/Shader Error|WebGL|Program Info Log/i.test(t) && !t.includes('GL Driver')) { const m = t.slice(0, 400); setTimeout(() => showErr({ message: m }), 0); } }; }
let traffic = null;     // guida libera: macchine in autostrada (traffic.js)
let life = null;        // Nova City: pedoni e auto parcheggiate (cityLife.js)
let scenery, car, ghostCar, phys, particles, skids, debris, racingLine, pitLane, pitCrew;
let minimap, post = null, glow = null, bakuFx = null, wallMarks = null, rain = null, spray = null, reflector = null, reflDone = false, reflFrame = 0, lightning = null, hemiBase = null, expBase = null;

function build() {
  track.quality = QS;
  track.tod = SUNSET ? 'sunset' : NIGHT ? 'night' : 'day';
  scene.add(track.build(renderer));
  scenery = new (CITY ? CITY.CityScenery : TRACK.meta ? RealScenery : TRACK.id === 'spa' ? SpaScenery : track.street ? BakuScenery : Scenery)(scene, track, renderer, QS);
  if (scenery.setCamera) scenery.setCamera(camera);
  scenery.build();
  if (NIGHT && !TRACK.town) addNightLights(scene, track, scenery);
  try { landmarks = addLandmarks(scene, TRACK.id, scenery, track, NIGHT); } catch (e) { console.warn('monumenti non disponibili', e); }

  // riflessi ambientali generati dal cielo
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.add(scenery.skyMesh.clone());
  const g = new THREE.Mesh(new THREE.PlaneGeometry(10000, 10000), new THREE.MeshBasicMaterial({ color: track.street ? 0x6f6a5e : 0x3f6a33 }));
  g.rotation.x = -Math.PI / 2; g.position.y = -5; envScene.add(g);
  scene.environment = pmrem.fromScene(envScene, 0.02).texture;
  scene.environmentIntensity = 0.6;
  // Baku: nei riflessi (carrozzerie, asfalto) si vede la città vera, non solo il cielo
  if (!TRACK.model && QS !== 'low') {
    try {
      const crt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType });
      const cc = new THREE.CubeCamera(1, 6000, crt);
      const s0 = track.samples[Math.round(track.count * 0.02)];
      cc.position.set(s0.x, s0.y + 4, s0.z);
      const envOld = scene.environment; scene.environment = null;
      scenery.skyMesh.position.copy(cc.position);
      cc.update(renderer, scene);
      scene.environment = pmrem.fromCubemap(crt.texture).texture;
      crt.dispose(); envOld.dispose();
      scene.environmentIntensity = 0.75;
    } catch (e) { console.warn('riflessi città non disponibili', e); }
  }

  // effetti da ripresa TV (bagliore, colori, sfocatura in velocità): solo con grafica alta
  if (HIQ && settings.post !== false && !FLUID) {
    try { post = new Post(renderer, scene, camera, { ultra: ULTRA, warm: SUNSET ? 1 : WX.wet > 0 || NIGHT ? 0 : 0.15, bloom: NIGHT ? 0.55 : SUNSET ? 0.38 : WX.wet > 0 ? 0.3 : 0.22, natural: !SUNSET, rays: !TRACK.model && !(WX.wet > 0) && !NIGHT, ao: true }); post.setSize(innerWidth, innerHeight); if (GRADE) post.setLook(GRADE); }
    catch (e) { console.warn('effetti non disponibili', e); post = null; }
    // telefoni e schede video integrate: le ombre morbide negli angoli (AO) e la scia di movimento sono spente fin
    // dall'inizio (occupano tanta memoria video: entrando in gara il telefono poteva bloccarsi). Fisso, non cambia in gara.
    // Dopo un blocco della scheda video ("Alta sicura") si tolgono anche antialiasing multicampione e ombre a 4096 punti:
    // la risoluzione resta sempre quella scelta.
    if (post && HIQ && !ULTRA && (IGPU || settings.hiSafe)) { GOV.lvl = settings.hiSafe ? 3 : 1; govApply(); }
  }
  // senza effetti (grafica leggera) i colori della pista si applicano direttamente nella resa finale, senza costi
  if (!post && GRADE) gradeToneMapping(GRADE);
  car = gtReady() ? makeCar(playerCarOpts()) : createCar(); car.isMine = true;
  ultraCar(car, carEnv());
  scene.add(car.root);
  ghostCar = gtReady() ? makeCar({ ghost: true }) : createCar({ ghost: true });
  ghostCar.root.visible = false;
  scene.add(ghostCar.root);
  ghostKind = CAR_CLASS; loadTrackBest();

  pitLane = new PitLane(track);
  pitLane.build(scene);
  pitLane.applyHole([track.group, scenery.group]);     // (galleria dell'uscita box: la trincea si vede)
  // città vera (Biella): niente corsia box né soste
  if (TRACK.city || TRACK.highway) pitLane.group.visible = false;
  pitCrew = new PitCrew(scene);
  racingLine = new RacingLine(track);
  // gommatura e marbles (fisica in physics.js): traiettoria e quanto è curva la pista in ogni punto
  track.rubber = { level: 0.25, marbles: 0, off: racingLine.off, curv: Float32Array.from(track.samples, s => Math.min(1, Math.abs(s.curv || 0) * 150)), m: 0, key: null };
  if (!TRACK.model && !TRACK.town && !TRACK.highway) { marblesMesh = buildMarbles(track, racingLine); if (marblesMesh) scene.add(marblesMesh); }
  // pioggia: pozzanghere (acquaplaning) e traiettoria che si asciuga
  if (WET && !TRACK.town && !TRACK.highway) { buildPuddles(track); dryMesh = buildDryLine(track); if (dryMesh) scene.add(dryMesh); }
  // traiettoria gommata (le piste da modello 3D ce l'hanno già)
  if (!TRACK.model && !TRACK.highway && !TRACK.town) scene.add(racingLine.buildRubber());
  // ultra: erba vera (ciuffi di fili d'erba in 3D) sul prato ai bordi della pista
  if (ULTRA && !TRACK.model && !TRACK.town) { tufts = buildGrassTufts(track, 150000); if (tufts) scene.add(tufts); }
  // asfalto e bordi "vissuti": gomma sporca, segni di frenata, terra fuori pista
  if (!TRACK.model && !TRACK.highway && !TRACK.town) { const det = buildTrackDetail(track, racingLine, KERB_WIDTH); scene.add(det); pitLane.applyHole([det]); }
  if (tufts) pitLane.applyHole([tufts]);
  scene.add(racingLine.build());
  if (!TRACK.model && !TRACK.town) bakuFx = new BakuFx(scene, track, racingLine, scenery, { high: HIQ });
  phys = new CarPhysics(track);
  phys.human = true;          // (sterzo pesante delle GT: solo per chi guida, i bot hanno il loro controllo)
  applyTune();      // le mie auto: potenza, peso, aderenza… cambiati nel garage
  phys.on('impact', onImpact);
  // MotoGP: caduta (si riparte da soli dopo qualche secondo, fermi a bordo pista)
  phys.on('crash', e => { if (mode === 'menu') return; if (e && e.failure) { showBanner('MOTORE ROTTO · SURRISCALDATO', 'red', 3.2, true); sounds.radio('Il motore è andato, troppo caldo. Mi dispiace, fermati.'); return; } if (e && 'tumble' in e) { if (e.tumble) { showBanner('RIBALTAMENTO!', 'red', 2.2, true); camState.shake = 1; } else if (e.rescued) showBanner(e.beached ? 'INSABBIATO · I COMMISSARI TI RIMETTONO IN PISTA' : 'VETTURA RIMESSA IN PISTA', 'yellow', 2.6, true); return; } showBanner('CADUTA! SI RIPARTE…', 'red', 2.6, true); sounds.beep && sounds.beep(220, 0.3, 0.25); camState.shake = 1; });
  particles = new Particles(scene);
  // scintille e bagliori (si sommano alla luce: con gli effetti TV brillano)
  glow = new Particles(scene, HIQ ? 700 : 300, { additive: true });
  skids = new SkidMarks(scene);
  // pioggia: gocce, schizzi, nuvole d'acqua dietro le vetture; cordoli e righe bagnati (più scuri e lucidi)
  if (WET && !TRACK.model) {
    rain = new Rain(scene, track, { quality: QS });
    spray = new Particles(scene, QS === 'low' ? 1400 : 3600, { soft: true });
    if ((WX.change ? WX.peak : WX.rain) > 0.7) lightning = new Lightning();
    // asfalto a specchio: la scena riflessa sotto la pista (vetture, box, cielo), a risoluzione ridotta
    if (track.reflU && !FLUID) {
      try {
        const q = ULTRA ? 0.5 : HIQ ? 0.34 : 0.22, pr = Math.min(devicePixelRatio, 1.5);
        reflector = new Reflector(new THREE.PlaneGeometry(10, 10), { textureWidth: Math.round(innerWidth * pr * q), textureHeight: Math.round(innerHeight * pr * q), clipBias: 0.003 });
        const tm = reflector.material.uniforms.textureMatrix.value, rt = reflector.getRenderTarget(), inv = new THREE.Matrix4();
        reflector.material = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false });
        reflector.rotation.x = -Math.PI / 2;
        reflector.renderOrder = -10; reflector.frustumCulled = false; reflector.userData.noAO = true;
        const orig = reflector.onBeforeRender;
        reflector.onBeforeRender = (r, sc, cam, ...a) => {
          if (cam !== camera || reflDone) return;
          reflDone = true;
          const R = track.reflU;
          R.tex.value = null; R.k.value = 0;                 // nel riflesso l'asfalto non riflette (niente anello)
          if (rain) rain.setVisible(false);
          orig.call(reflector, r, sc, cam, ...a);
          if (rain) rain.setVisible(true);
          R.tex.value = rt.texture;
          R.mat.value.copy(tm).multiply(inv.copy(reflector.matrixWorld).invert());
          R.k.value = 1;
        };
        scene.add(reflector);
        // grafica leggera: nel riflesso solo vetture, muri, box e cielo (pochi oggetti: costa poco)
        if (!HIQ) {
          reflector.camera.layers.set(1);
          hemi.layers.enable(1); sun.layers.enable(1);
          for (const r of [track.group, pitLane.group, scenery.skyMesh]) if (r) r.traverse(o => o.layers.enable(1));
        }
      } catch (e) { console.warn('riflessi bagnato non disponibili', e); reflector = null; }
    }
    // muri, barriere, cordoli, prati, marciapiedi, edifici: bagnati (l'asfalto della pista ha il suo shader)
    if (track.asphMat) track.asphMat.userData.noWet = true;
    wetifyMaterials([track.group, scenery.group, pitLane.group, tufts], track.rainT || { value: 0 });
  }
  // segni e ammaccature sui muri dopo gli urti
  wallMarks = new WallMarks(scene, track, particles);
  debris = new Debris(scene, track);
  phys.hazards = p => debris.contact(p);
  minimap = new Minimap($('minimap'), track);
  localMap = new LocalMap($('localMap'), track);

  // reti, foglie, bandiere, pubblico (ritagliati con la trasparenza): bordi morbidi senza scalini né tremolio
  // (con l'antialiasing multicampione la trasparenza diventa copertura parziale del pixel)
  const a2c = new Set();
  scene.traverse(o => { const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; for (const m of ms) if (m.alphaTest > 0 && !m.transparent && !a2c.has(m)) { a2c.add(m); m.alphaToCoverage = true; m.needsUpdate = true; } });
  $('trackLen').textContent = (track.length / 1000).toFixed(2).replace('.', ',') + ' KM';
  $('trackName').textContent = track.name + ' · ' + CLS_NAME;
}

// ---------------------------------------------------------------- stato di gioco
let mode = 'menu';           // menu | countdown | race | pause | dnf
let simTime = 0;
let countdown = null;
// record separati anche per modalità di guida (arcade e realistica non si confrontano)
const recKey = () => trackKey + (ARC() ? '.arc' : '');
let best = store.get('novaf1.best.v3' + recKey());       // { time, sectors, split, ghost }
let bestSectors = store.get('novaf1.bestSectors.v3' + recKey()) || [null, null, null];
function loadRecords() {
  best = store.get('novaf1.best.v3' + recKey());
  bestSectors = store.get('novaf1.bestSectors.v3' + recKey()) || [null, null, null];
  loadTrackBest();
}
// fantasma: il giro più veloce in assoluto su questa pista, con qualunque vettura (GT3, F1, F1 speciali).
// Il record resta per vettura; il fantasma da battere è sempre il migliore di tutti, con la forma della sua macchina.
const GHOST_CLS = [['gt', ''], ['f1', '.f1'], ['kart', '.kart'], ['moto', '.moto'], ['indy', '.indy'], ['nascar', '.nascar'], ['hyper', '.hyper'], ['f40', '.f40'], ['uno', '.uno'], ['mul', '.mul'], ['yar', '.yar'], ['mx5', '.mx5'], ...Object.keys(ROAD_DB).map(k => [k, '.' + k]), ...Object.keys(CLASSICS).map(k => [k, '.' + k])];
let gbest = null, ghostKind = null, ghostOverride = null;
function loadTrackBest() {
  const base = settings.track && settings.track !== 'nova' ? '.' + settings.track : '', arc = ARC() ? '.arc' : '';
  let b = null;
  for (const [kind, k] of GHOST_CLS) {
    const r = store.get('novaf1.best.v3' + base + k + arc);
    if (r && r.ghost && r.ghost.length && (!b || r.time < b.time)) b = Object.assign({ kind }, r);
  }
  gbest = b;
  // sfida al fantasma di un amico (scelta dalla pagina AMICI)
  if (ghostOverride && ghostOverride.key === recShareKey()) gbest = ghostOverride.rec;
  setGhostKind(gbest && gbest.kind);
}
function setGhostKind(kind) {
  kind = kind || CAR_CLASS;
  if (!ghostCar || !gtReady() || ghostKind === kind) return;
  ghostKind = kind;
  const build = () => {
    if (ghostKind !== kind) return;
    let g; try { g = makeCar({ ghost: true, kind: kind === CAR_CLASS ? undefined : kind }); } catch (e) { console.warn('fantasma non disponibile', e); return; }
    const vis = ghostCar.root.visible;
    scene.remove(ghostCar.root); ghostCar = g; ghostCar.root.visible = vis; scene.add(g.root);
  };
  if (kind === CAR_CLASS) build(); else loadKind(kind).then(build).catch(e => console.warn('fantasma non disponibile', e));
}
let lap = null;
let lastLap = null;
let laps = [];
let camMode = settings.cam;
let camState = { yaw: 0, pos: new THREE.Vector3(), init: false, shake: 0, fov: 60 };
let dnfTimer = -1;
let lastImpactSound = 0;
let bannerTimer = 0;
let gameType = 'trial';       // trial | race
let lastFeed = -99, lastPos = 0, retiredSeen = new Set();
let race = null, coolAI = null, resultsTimer = -1, lastLapWarned = false, raceHudT = 0;
let sc = null, scPlayerIdx = -1, scPassT = -99;
let flagT = 0;

// prova speciale di rally (prova a tempo): { phase: 'wait' | 'run' | 'done', i0 (campione della partenza), doneAt }
let stageRun = null, rallyWaitK = -1;
// confronto dei giri: ultimi comandi (gas, freno) e i giri della sessione con la telemetria
let lastCmd = { throttle: 0, brake: 0 }, sessLaps = [], refLapCache = null;
function newLap(start) {
  return { active: true, start, sector: 0, sectorStart: start, sectors: [null, null, null], valid: true, rec: [], recNext: 0, split: [], splitNext: 0, tel: [] };
}

function resetSession() {
  sessBest = [null, null, null]; secHold = null; rsec = null;
  debris.restore();
  for (const m of [...dentedModels]) undent(m);
  particles.clear();
  if (glow) glow.clear();
  if (bakuFx) bakuFx.clear();
  if (wallMarks) wallMarks.clear();
  skids.clear();
  phys.reset(track.count - 6, -3.4);
  phys.damageMode = dmMode();
  phys.arcade = ARC();
  racingLine.setArcade(ARC());
  arcOffT = 0;
  phys.fuel = 10; phys.mass = phys.baseMass + phys.fuel;
  phys.battery = 1; phys.deploy = false;
  lap = { active: false, sector: -1, valid: true };
  laps = [];
  lastLap = null;
  simTime = 0;
  dnfTimer = -1;
  if (car) { car.dirt = 0; if (car.paintU) car.paintU.uDirt.value = 0; }      // vettura pulita a ogni nuova sessione
  if (post && post.cut) post.cut();                 // l'esposizione riparte dalla pista, non dal menu
  camState.init = false;
  updateCarVisual(0);
  setSectorsHud([]);
  $('lastTime').textContent = fmt(null);
  $('invalid').classList.add('hidden');
}

// Preparazione della grafica prima di giocare: ogni materiale va "compilato" dalla scheda video e ogni texture caricata
// nella sua memoria la prima volta che un oggetto entra in vista; se succede in gara sono secondi di scatti (in partenza,
// davanti a un edificio grande). Qui si fa tutto subito: un fotogramma con tutto disegnato (anche quello fuori
// inquadratura), così si preparano anche le ombre e gli effetti dell'immagine.
function warmUp() {
  const t0 = performance.now(), freed = [];
  try {
    scene.traverse(o => { if (o.isMesh && o.frustumCulled) { o.frustumCulled = false; freed.push(o); } });
    renderer.compile(scene, camera);
    const seen = new Set();
    scene.traverse(o => { if (!o.material) return; for (const m of [].concat(o.material)) for (const k in m) { const t = m[k]; if (t && t.isTexture && !seen.has(t)) { seen.add(t); try { renderer.initTexture(t); } catch (e) { /* niente */ } } } });
    renderer.shadowMap.needsUpdate = true;
    if (post) post.draw(0.016, camera, 0, postFx()); else renderer.render(scene, camera);
  } catch (e) { console.warn('preparazione grafica', e); }
  for (const o of freed) o.frustumCulled = true;
  if (window.__perfLog) console.log('PERF warmUp', Math.round(performance.now() - t0));
}

function startCountdown() {
  warmUp();
  mode = 'countdown';
  countdown = { t: 0, out: 5 + 0.4 + Math.random() * 1.4, lit: 0 };
  $('lightsHud').classList.remove('hidden');
  [...$('lightsHud').children].forEach(i => i.classList.remove('on'));
  scenery.setLights(0);
  if (WX.change) { wxS = null; setTimeout(() => sounds.radio(race ? `Asciutto per ora, ma il radar dice pioggia verso metà gara. Ti avvisiamo noi: le gomme da bagnato sono pronte ai box.` : `Asciutto, ma tra un paio di minuti arriva la pioggia. Quando la pista è bagnata rientra per le intermedie.`), 1500); }
  else if (WET) setTimeout(() => sounds.radio(WX.rain > 0.7
    ? `Pioggia forte. Hai le ${COMPOUNDS[phys.compound].name.toLowerCase()}. Frena prima e dai gas piano, c'è tanta acqua in rettilineo.`
    : `Pista bagnata. Hai le ${COMPOUNDS[phys.compound].name.toLowerCase()}. Occhio ai cordoli e alle righe bianche, scivolano.`), 1500);
}

function clearRace() {
  if (scenery && scenery.setFlagPanels) scenery.setFlagPanels(0);
  trialCar = null; stageRun = null;
  if (traffic) { traffic.dispose(); traffic = null; }
  if (life) { life.dispose(); life = null; }
  document.body.classList.remove('free-drive');
  if (podium && podium.stage) podium.stage.dispose(); podium = null; $('podium').classList.add('hidden');
  if (recorder && !recorder.stopped && recorder.frames.length > HZ_MIN_FRAMES) saveReplay(recorder.pack());
  recorder = null;
  if (race) for (const c of race.cars) if (c.model) scene.remove(c.model.root);
  if (sc) { sc.dispose(); sc = null; }
  $('scBadge').classList.add('hidden'); scBadgeUntil = -1;
  race = null; coolAI = null; resultsTimer = -1; lastLapWarned = false; attract = null;
  for (const k in radioSaid) delete radioSaid[k];
  audioPos = 0;
  lastPos = 0; retiredSeen = new Set(); lastFeed = -99;
  document.body.classList.remove('race-mode');
  $('racePos').classList.add('hidden');
  $('tower').classList.add('hidden'); hudCache.tower = hudCache.flag = null;
  if (phys) { phys.inPit = false; phys.compound = 'M'; setTyreColor(car, 'M'); }
  $('pitPanel').classList.add('hidden');
  $('pitBtn').classList.add('hidden'); $('pitBtn').classList.remove('active');
  $('results').classList.add('hidden');
}

function startRaceGame(roster = null) {
  gameType = 'race';
  fbReset();
  prepareStart();
  clearRace();
  race = new Race(track, racingLine, {
    laps: TRACK.stage ? 1 : settings.raceLaps, bots: Math.min(MAX_BOTS, settings.raceBots), strength: settings.raceStrength,
    rally: TRACK.stage && settings.rallyRules !== 'gara' && !roster ? { interval: settings.rallyGap || 30, order: settings.rallyOrder || 'last' } : null, rallyTyre: settings.rallyTyre || 'neve',
    startPos: wk && wk.startPos ? wk.startPos : settings.raceStart, playerPhys: phys, damageMode: dmMode(),
    arcade: ARC(), tow: settings.arcTow, rubber: roster ? 0 : settings.arcRubber, botOrder: wk && wk.botOrder,
    playerTeam: IS_F1 ? teamById(settings.f1Team) : null, grid: IS_F1 ? (wk && wk.grid) || f1Grid(settings.f1Team, settings.raceBots) : null,
    pitLane: TRACK.city || TRACK.highway || TRACK.stage ? null : pitLane, startCompound: startTyre(), roster,
    p2: settings.split && !roster && !TRACK.stage && !wecOn() && !isTouch ? p2Opts() : null,
    wec: wecOn() && !roster ? { spec: SPECS[WEC_OTHER], line: getWecLine(), cls: WEC_OTHER, mine: CAR_CLASS, n: Math.floor((Math.min(MAX_BOTS, settings.raceBots) + 1) / 2), otherFirst: !IS_HYPER } : null,
  });
  race.online = !!roster;
  split = !!race.p2; document.body.classList.toggle('split', split); cam2.init = false;
  if (split) { race.player.name = 'GIOC. 1'; p2In.roadPad = IS_ROAD; assignPads(true); }
  // strategia del box: gomme consigliate in base ai giri che mancano (si cambia dal menu BOX)
  pitChoice = { compound: suggestCompound(race.laps), repair: false };
  race.playerPlan = pitChoice;
  stewReset();
  race.onContact = stewContact;
  race.onNetHit = m => { if (net && race.online) net.send(m); };
  race.onEvent = (c, kind, pit) => {
    const model = c.isPlayer ? car : c.model;
    if (kind === 'pitIn' && c.isPlayer) {
      if (!pitCalled) sounds.radio('Ok, box box. Scegli le gomme.');
      pitCalled = false;
      pitChoice = pit.plan;
      $('pitPanel').classList.remove('hidden');
      pitUi();
    }
    if (kind === 'serviced') {
      setTyreColor(model, c.phys.compound);
      if (pit.repaired && model) { debris.restoreFor(model.root); undent(model); }
      if (c.isPlayer) { showBanner(`PIT STOP ${(pit.serviceTotal - (pit.penWait || 0)).toFixed(1)} s${pit.penWait ? ` + ${pit.penWait} s PENALITÀ` : ''} · ${COMPOUNDS[c.phys.compound].name}${pit.repaired ? ' · RIPARATA' : ''}`, 'green', 3, true); sounds.radio('Vai, vai, vai!'); pitUi(); }
      else feed(`${c.name} AI BOX: ${COMPOUNDS[c.phys.compound].name}`, 'yellow');
    }
    if (kind === 'pitOut' && c.isPlayer) {
      $('pitPanel').classList.add('hidden');
      pitChoice = { compound: suggestCompound(race.laps - race.player.crossings), repair: false }; race.playerPlan = pitChoice;
      if (pit.relTime != null) feed(`PARTENZA DAL BOX: ${pit.relTime.toFixed(2)} s`, pit.relTime < 0.6 ? 'green' : 'yellow');
      const pos = race.standings().indexOf(race.player) + 1;
      setTimeout(() => sounds.radio(`Sei uscito P${pos}. Attento alle gomme fredde nel primo giro.`), 1500);
      setTimeout(pitUi, 0);
    }
    if (kind === 'ot' && c.isPlayer) { showBanner('OVERTAKE DISPONIBILE · TOCCA LA BATTERIA O B', 'green', 3, true); if (!radioSaid.ot) { radioSaid.ot = true; sounds.radio('Sei entro un secondo: hai l\'overtake in questo giro. Usalo sul rettilineo.'); } }
    if (kind === 'stageStart') { if (c.isPlayer) { showBanner('VIA!', 'green', 2); sounds.beep(1320, 0.4, 0.25); camState.init = false; } else feed(`${c.name} PARTE`, 'green'); }
    if (kind === 'engine') feed(`PROBLEMA AL MOTORE PER ${c.name}`, 'yellow');
    else if (kind === 'gearbox') feed(`${c.name}: PROBLEMA AL CAMBIO`, 'yellow');
    else if (kind === 'retired') { lastFeed = -99; feed(`${c.name} SI RITIRA · ${c.retireWhy}`, 'red'); }
  };
  spawnRaceModels();
  // safety car: la Mercedes-AMG GT Black Series vera (vettura ufficiale FIA), appena il modello è caricato
  const scModel = gtReady() ? makeCar({ primary: 0x16171b, accent: 0xf4f4f4, lod: 'mid', safety: true }) : createCar({ primary: 0xf4f4f4, accent: 0x16171b });
  sc = new SafetyCar({ race, track, line: racingLine, debris, scene, model: scModel });
  { const mySc = sc; loadKind('amgsc').then(() => { if (sc === mySc) sc.setModel(makeCar({ kind: 'amgsc', lod: 'mid' })); }).catch(e => console.warn('safety car vera non disponibile', e)); }
  if (TRACK.stage) sc.disabled = true;          // (nei rally non c'è la safety car)
  // online: la safety car la decide e la guida l'host, gli ospiti la vedono arrivare dai suoi dati
  if (race.online && net && net.role === 'guest') sc.netState = { ph: 'off', D: 0, v: 0, fresh: false };
  // registrazione per il replay
  recorder = new Recorder(race.cars, {
    track: settings.track, trackName: track.name, carClass: settings.carClass, driveMode: settings.driveMode, laps: race.laps, date: Date.now(),
    cars: race.cars.map(c => ({ name: c.name, color: c.color, accent: c.accent, teamId: c.team ? c.team.id : null, isPlayer: !!c.isPlayer })),
  });
  startRaceRest();
}
// modelli 3D dei bot della gara (anche per la gara sullo sfondo del menu)
function spawnRaceModels() {
  gtTeams();
  for (const c of race.cars) {
    if (c.isPlayer) continue;
    // (grafica minima: vetture semplici, ma i kart restano kart: la vettura semplice è grande come una F1)
    c.model = gtReady() && c.mk ? makeCar({ lod: 'mid', ...(c.mk !== CAR_CLASS ? { kind: c.mk } : {}), ...(c.orig ? {} : { primary: c.color, accent: c.accent }) })
      : gtReady() && (!MINQ || IS_KART || IS_MOTO || IS_INDY || IS_ROAD) ? makeCar(c.team ? { team: c.team, lod: 'mid' } : c.orig ? { lod: 'mid', variant: c.gv, ...(c.cls && c.cls !== CAR_CLASS ? { kind: c.cls } : {}) } : { primary: c.color, accent: c.accent, lod: 'mid', variant: c.gv }) : mergeCar(createCar({ primary: c.color, accent: c.accent }));
    ultraCar(c.model);
    scene.add(c.model.root);
    c.phys.on('impact', e => onImpact(e, c));
    c.phys.hazards = p => debris.contact(p);
    c.skidKey = 4 + c.slot * 4;
    setTyreColor(c.model, c.phys.compound);
    updateModel(c.model, c.phys, 0);
  }
}
// GT come nella realtà: squadre di due vetture uguali, ognuna con la livrea vera della sua GT3
// (la tua ha un compagno di squadra con la stessa vettura). Edizione pubblica: Porsche ridipinte.
const GT_TEAMS = { gt3r: { name: 'MANTHEY', color: 0xc8d400, accent: 0x111111 }, f296: { name: 'VERSTAPPEN.COM RACING', color: 0x1b2a6b, accent: 0xe8202c },
  sls: { name: 'AMG TEAM', color: 0xc9ccd2, accent: 0x111111 }, m4: { name: 'BMW M TEAM WRT', color: 0x16171b, accent: 0x1c69d4 },
  amv: { name: 'ASTON MARTIN RACING', color: 0x1f4fbf, accent: 0xffd21e }, amg: { name: 'MERCEDES-AMG TEAM RED BULL', color: 0x1e2a78, accent: 0xe8202c },
  mcl: { name: 'INCEPTION RACING', color: 0xe8331f, accent: 0x111111 },
  mas: { name: 'MASERATI', color: 0x4b2a7a, accent: 0xffffff }, toy: { name: 'VASSER SULLIVAN', color: 0x16171b, accent: 0xe6e04a },
  ford: { name: 'FORD PERFORMANCE', color: 0xbdb83a, accent: 0x16171b }, lam: { name: 'IRON DAMES', color: 0xe0218a, accent: 0x9ccc2c },
  brz: { name: 'R&D SPORT', color: 0x1f5fd6, accent: 0xf2f2f2 } };
// Hypercar: le squadre vere (due vetture uguali per squadra, come nel WEC)
const HY_TEAMS = { gt3r: { name: 'FERRARI AF CORSE', color: 0xd40000, accent: 0xffd21e }, hpor: { name: 'PORSCHE PENSKE MOTORSPORT', color: 0xf2f2f2, accent: 0xd40000 },
  hcad: { name: 'WHELEN CADILLAC RACING', color: 0x16171b, accent: 0xc8102e },
  hbmw: { name: 'BMW M TEAM WRT', color: 0x1c69d4, accent: 0xffffff }, hlam: { name: 'LAMBORGHINI IRON LYNX', color: 0x6bbf2a, accent: 0x16171b } };
// MotoGP: i piloti veri della stagione, due per squadra; il tuo compagno di squadra per primo
function motoRiders() {
  const mine = MOTO_LIVERIES[settings.motoLiv | 0] || MOTO_LIVERIES[0];
  const seats = [];
  for (const T of [mine, ...MOTO_LIVERIES.filter(t => t !== mine)]) for (let k = T === mine ? 1 : 0; k < T.riders.length; k++) seats.push([T, T.riders[k]]);
  const bots = race.cars.filter(c => !c.isPlayer && !(c.remote && !c.ai)).sort((a, b) => (a.bi ?? a.slot) - (b.bi ?? b.slot));
  bots.forEach((c, j) => {
    const [T, r] = seats[j % seats.length];
    c.name = r.split(' #')[0].split(' ').slice(1).join(' ').toUpperCase() || r.toUpperCase(); c.num = r.split('#')[1];
    c.gtTeam = T.name; c.color = T.primary ?? 0xc8102e; c.accent = T.acc2 ?? 0x16171b;
    c.orig = T.primary == null; c.gv = undefined;
  });
}
// camion da corsa: in griglia MAN, Mercedes e Scania (stessa fisica), due per squadra, con i piloti della
// Formula Truck brasiliana (le livree dei modelli sono quelle); la Scania bianca prende i colori della squadra
const TRUCKS = ['tman', 'tmerc', 'tscan'];
const TRUCK_TEAMS = [
  { mk: 'tman', name: 'MAN · CRYSTAL', riders: ['GIAFFONE', 'TOTTI'] },
  { mk: 'tmerc', name: 'MERCEDES-BENZ · TNT', riders: ['ANDRADE', 'MONTEIRO'] },
  { mk: 'tscan', name: 'SCANIA ROSSA', col: 0xd8231f, acc: 0xf2f2f2, riders: ['CIRINO', 'FOGAÇA'] },
  { mk: 'tscan', name: 'SCANIA BLU', col: 0x1f4f9c, acc: 0xffd21e, riders: ['SALUSTIANO', 'BUENO'] },
  { mk: 'tscan', name: 'SCANIA GIALLA', col: 0xf2c200, acc: 0x16171b, riders: ['MUFFATO', 'DIRANI'] },
  { mk: 'tscan', name: 'SCANIA VERDE', col: 0x0a7d3e, acc: 0xf2f2f2, riders: ['BENAVIDES', 'RODRIGUES'] },
];
function truckTeams() {
  const bots = race.cars.filter(c => !c.isPlayer && !(c.remote && !c.ai)).sort((a, b) => (a.bi ?? a.slot) - (b.bi ?? b.slot));
  const seats = []; for (const T of TRUCK_TEAMS) for (const r of T.riders) seats.push([T, r]);
  bots.forEach((c, j) => {
    const [T, r] = seats[j % seats.length], mk = hasKind(T.mk) ? T.mk : CAR_CLASS;
    c.name = r; c.gtTeam = T.name; c.mk = mk;
    c.orig = !T.col; c.color = T.col ?? (mk === 'tman' ? 0xc8102e : 0xf2f2f2); c.accent = T.acc ?? 0x16171b;
  });
}
// IndyCar 2025: squadre e piloti veri (Penske con la livrea del modello, le altre ridipinte con i loro colori)
function indyDrivers() {
  const mine = INDY_LIVERIES[settings.indyLiv | 0] || INDY_LIVERIES[0];
  const seats = [];
  for (const T of [mine, ...INDY_LIVERIES.filter(t => t !== mine)]) for (let k = T === mine ? 1 : 0; k < T.riders.length; k++) seats.push([T, T.riders[k]]);
  const bots = race.cars.filter(c => !c.isPlayer && !(c.remote && !c.ai)).sort((a, b) => (a.bi ?? a.slot) - (b.bi ?? b.slot));
  bots.forEach((c, j) => {
    const [T, r] = seats[j % seats.length];
    c.name = r.split(' #')[0].split(' ').slice(1).join(' ').toUpperCase() || r.toUpperCase();
    c.gtTeam = T.name; c.orig = T.primary == null; c.gv = undefined;
    c.color = T.primary ?? 0xd40000; c.accent = T.acc2 ?? 0xffd21e;
  });
}
// ---- schermo diviso: vettura del giocatore 2, controller, telecamera, indicatori, disegno in due metà
const P2_COLORS = [{ label: 'AZZURRO', color: 0x27c3ea, accent: 0xffffff }, { label: 'ROSSO', color: 0xd8231f, accent: 0xffffff }, { label: 'VERDE', color: 0x0a9d4e, accent: 0x111111 },
  { label: 'GIALLO', color: 0xffd21e, accent: 0x111111 }, { label: 'NERO', color: 0x16171b, accent: 0xff8a1c }, { label: 'BIANCO', color: 0xf2f2f2, accent: 0xd8231f }];
function p2Choices() {
  if (IS_F1 && !CLASSIC) return TEAMS_2026.map(t => ({ label: t.name, team: t }));
  if ((CAR_CLASS === 'gt' || IS_HYPER) && GT_VARIANTS.length > 1) { const TT = IS_HYPER ? HY_TEAMS : GT_TEAMS; return gridVariants(curGv()).map(v => { const T = TT[v] || TT.gt3r; return { label: T.name, gv: v, color: T.color, accent: T.accent }; }); }
  return P2_COLORS;
}
function p2Opts() { const L = p2Choices(), e = L[(settings.p2Car | 0) % L.length]; return { name: 'GIOC. 2', team: e.team || null, gv: e.gv || null, color: e.color, accent: e.accent }; }
// il primo controller collegato è del giocatore 1, il secondo del giocatore 2 (anche se si collegano a gara iniziata)
function assignPads(fresh = false) {
  const L = connectedPads();
  if (fresh) { input.padSlot = null; p2In.slot = null; }
  if (input.padSlot == null && L[0]) input.padSlot = L[0].index;
  if (p2In.slot == null || !L.some(p => p.index === p2In.slot)) { const q = L.find(p => p.index !== input.padSlot); p2In.slot = q ? q.index : null; }
  if (fresh && !q2Warned && p2In.slot == null) { q2Warned = true; setTimeout(() => showBanner('COLLEGA IL SECONDO CONTROLLER (E PREMI UN TASTO)', 'yellow', 4, true), 1500); }
}
let q2Warned = false;
function endSplit() {
  if (!split) return;
  split = false; SPLITV = false; document.body.classList.remove('split'); input.padSlot = null; p2In.slot = null; q2Warned = false; resize();
}
// comandi del giocatore 2 (una volta per fotogramma; le cambiate valgono per il primo passo di fisica)
function p2Tick(dt) {
  assignPads();
  const c = p2In.update(dt), P = race.p2Cmd;
  P.throttle = c.throttle; P.brake = c.brake; P.steer = c.steer; P.handbrake = IS_ROAD ? c.handbrake : 0;
  P.autoGear = settings.auto; P.tc = settings.tc; P.abs = settings.abs;
  if (c.shiftUp) P.shiftUp = true; if (c.shiftDown) P.shiftDown = true;
  if (p2In.camera) { cam2.mode = (cam2.mode + 1) % 2; cam2.init = false; }
  if (p2In.rescue && mode === 'race') { const ph = race.p2.phys; if (ph.speed < 8 && !race.p2.pit && race.p2.finishT == null) { ph.reset(ph.prCG.i, 0, true); showBanner('GIOCATORE 2 RIMESSO IN PISTA', 'yellow', 1.5, true); } }
  if (p2In.start) { if (mode === 'pause') togglePause(false); else if (mode === 'race' || mode === 'countdown') togglePause(true); }
}
// telecamera del giocatore 2: inseguimento (come quella del giocatore 1) o alta da dietro
function updateCam2(dt) {
  const p = race.p2.phys, w = innerWidth, hw = Math.floor(w / 2);
  const OPEN = IS_F1 || IS_INDY || ['mp45', 'f2002', 'f2004', 'rb8', 'w11'].includes(CAR_CLASS), TRUCK = TRUCKS.includes(CAR_CLASS);
  let target = p.yaw;
  if (p.speed > 5) { const vh = Math.atan2(p.vz, p.vx); if (Math.abs(lerpAngle(0, vh - p.yaw, 1)) < 1.4) target = lerpAngle(p.yaw, vh, 0.3); }
  if (!cam2.init) { cam2.yaw = target; cam2.cy = p.y; cam2.init = true; }
  cam2.yaw = lerpAngle(cam2.yaw, target, 1 - Math.exp(-dt * 7.5));
  cam2.cy += (p.y - cam2.cy) * (1 - Math.exp(-dt * 10));
  const [d, h] = cam2.mode === 0 ? [12 * (IS_MOTO ? 0.6 : 1), 7.2 * (IS_MOTO ? 0.5 : 1)] : OPEN ? [5.0, 1.62] : IS_MOTO ? [3.7, 1.5] : IS_KART ? [3.0, 1.15] : TRUCK ? [9.8, 3.7] : [5.6, 1.8];
  const cy = Math.cos(cam2.yaw), sy = Math.sin(cam2.yaw);
  camera2.position.set(p.x - cy * d, cam2.cy + h, p.z - sy * d); camera2.up.set(0, 1, 0);
  camera2.lookAt(p.x + Math.cos(p.yaw) * (cam2.mode === 0 ? 3 : 6), cam2.cy + (cam2.mode === 0 ? 0 : TRUCK ? -0.6 : -0.35), p.z + Math.sin(p.yaw) * (cam2.mode === 0 ? 3 : 6));
  camera2.aspect = (w - hw) / innerHeight; camera2.fov = (cam2.mode === 0 ? 58 : 50) + Math.min(7, p.speed * 0.07); camera2.layers.mask = camera.layers.mask;
  camera2.updateProjectionMatrix();
}
function renderSplit() {
  const w = innerWidth, h = innerHeight, hw = Math.floor(w / 2);
  renderer.setScissorTest(true);
  renderer.setViewport(0, 0, hw, h); renderer.setScissor(0, 0, hw, h); renderer.render(scene, camera);
  renderer.setViewport(hw, 0, w - hw, h); renderer.setScissor(hw, 0, w - hw, h); renderer.render(scene, camera2);
  renderer.setScissorTest(false); renderer.setViewport(0, 0, w, h);
}
// indicatori del giocatore 2 (metà destra): posizione, giro, distacco, marcia e velocità
let hud2 = null;
function updateHud2() {
  if (!hud2) { hud2 = document.createElement('div'); hud2.id = 'hud2'; document.body.appendChild(hud2); }
  const c = race.p2, p = c.phys, st = race.standings(), pos = st.indexOf(c) + 1, L = race.laps, lap = Math.max(1, Math.min(L, c.crossings || 1));
  const ahead = pos > 1 ? st[pos - 2] : null, g = ahead ? race.gap(ahead, c) : null;
  const state = c.finishT != null ? 'ARRIVATO' : c.retired ? 'RITIRATO' : mode === 'countdown' ? 'PARTENZA' : `GIRO ${lap}/${L}`;
  hud2.innerHTML = `<div class="h2Top"><b>GIOCATORE 2</b><span class="h2Pos">P${pos}<small>/${st.length}</small></span></div><div class="h2Lap">${state}${g != null && c.finishT == null ? ` · <span>+${g.toFixed(1)} s su ${ahead.name}</span>` : ''}</div>
    <div class="h2Dash"><b class="h2Gear">${p.gear === -1 ? 'R' : p.gear === 0 ? 'N' : p.gear}</b><b class="h2Spd">${Math.round(p.speed * 3.6)}<small>KM/H</small></b></div>
    ${c.lastLapT != null ? `<div class="h2Lap">ULTIMO ${fmt(c.lastLapT)}${c.bestLap != null ? ' · MIGLIORE ' + fmt(c.bestLap) : ''}</div>` : ''}${p2In.slot == null ? '<div class="h2Warn">COLLEGA IL SECONDO CONTROLLER</div>' : ''}`;
}
function gtTeams() {
  if (IS_INDY && race) return indyDrivers();
  if (IS_MOTO && race) return motoRiders();
  if (TRUCKS.includes(CAR_CLASS) && race) return truckTeams();
  if (IS_F1 || CLASSIC || !race || GT_VARIANTS.length < 2) return;
  const mine = race.player && race.player.gv ? race.player.gv : curGv();
  const seats = [];
  for (let r = 0; seats.length < race.cars.length + 2; r++) for (const v of gridVariants(mine)) seats.push(v, v);
  seats.splice(seats.indexOf(mine), 1);          // un posto della tua squadra è tuo
  // il tuo compagno di squadra per primo, poi le altre squadre a coppie
  seats.splice(seats.indexOf(mine), 1); seats.unshift(mine);
  let k = 0;
  const bots = race.cars.filter(c => !c.isPlayer && !c.human2 && !(c.remote && !c.ai) && (!c.cls || c.cls === CAR_CLASS)).sort((a, b) => (a.bi ?? a.slot) - (b.bi ?? b.slot));
  for (const c of bots) {
    const TT = IS_HYPER ? HY_TEAMS : GT_TEAMS, v = seats[k++ % seats.length], T = TT[v] || TT.gt3r;
    c.gv = v; c.orig = true; c.color = T.color; c.accent = T.accent; c.gtTeam = T.name;
  }
  // gara WEC: l'altra categoria, anche lei a coppie di vetture uguali per squadra
  const others = race.cars.filter(c => c.cls && c.cls !== CAR_CLASS).sort((a, b) => a.slot - b.slot);
  if (others.length) {
    const OT = IS_HYPER ? GT_TEAMS : HY_TEAMS, list = ['gt3r', ...wecVars()];
    others.forEach((c, j) => { const v = list[Math.floor(j / 2) % list.length], T = OT[v] || OT.gt3r; c.gv = v; c.orig = true; c.color = T.color; c.accent = T.accent; c.gtTeam = T.name; });
  }
}
function startRaceRest() {
  sc.onEvent = kind => {
    // pannelli luminosi dei commissari: gialli con la safety car in pista, verdi per qualche secondo alla ripartenza
    if (scenery.setFlagPanels) {
      if (kind === 'out') scenery.setFlagPanels(1);
      if (kind === 'green') { scenery.setFlagPanels(2); clearTimeout(flagT); flagT = setTimeout(() => scenery.setFlagPanels(0), 12000); }
      if (kind === 'chequered') scenery.setFlagPanels(0);
    }
    // messaggi ufficiali della direzione gara (come in F1: in inglese, con la spiegazione)
    if (kind === 'out') { scDelta = { t0: race.t, ref: 0, pen: false, done: false, warnT: -9 }; feed('🟨 SAFETY CAR DEPLOYED · RALLENTA, RISPETTA IL DELTA, NIENTE SORPASSI', 'yellow'); showBanner('SAFETY CAR', 'yellow', 3, true); sounds.radio('Safety car, safety car. Rispetta il delta e mettiti in fila, niente sorpassi. I box sono aperti.'); }
    if (kind === 'wave') { const me = sc.wave && sc.wave.has(race.player); feed(`🟩 SAFETY CAR: LUCE VERDE · ${me ? 'DEVI SUPERARLA' : 'LE VETTURE DIETRO DI LEI LA SUPERANO'}`, 'green'); if (me) sounds.radio('La safety car è uscita davanti a te ma non sei il leader: luce verde, superala e rimettiti in coda.'); }
    if (kind === 'lapped') { const me = sc.lapped && sc.lapped.has(race.player); feed('LAPPED CARS MAY NOW OVERTAKE · I DOPPIATI SI SDOPPIANO', 'yellow'); if (me) sounds.radio('Sei doppiato: puoi superare tutta la fila e la safety car, poi rimettiti in coda.'); else sounds.radio('I doppiati passano: resta sulla traiettoria e lasciali sfilare.'); }
    if (kind === 'in') { feed('SAFETY CAR IN THIS LAP · LUCI SPENTE, IL LEADER DETTA IL RITMO', 'yellow'); sounds.radio(race.player === sc.order()[0] ? 'Safety car in questo giro: detti tu il ritmo. Niente scatti, si sorpassa solo dopo la linea.' : 'La safety car rientra in questo giro. Scalda le gomme, si sorpassa solo dopo la linea del traguardo.'); }
    if (kind === 'inLast') { feed('ULTIMO GIRO SOTTO SAFETY CAR · SI ARRIVA IN FILA', 'yellow'); sounds.radio('La gara finisce dietro la safety car: niente sorpassi fino al traguardo.'); }
    if (kind === 'green') { feed('🟩 TRACK CLEAR · BANDIERA VERDE', 'green'); scBadge('GO', 'green', 3); sounds.radio('Bandiera verde! Vai, vai, vai!'); sounds.cheerUp(0.5); }
    if (kind === 'chequered') { scBadge(null); }
  };
  scPlayerIdx = -1;
  setTyreColor(car, phys.compound);
  document.body.classList.add('race-mode');
  $('racePos').classList.remove('hidden');
  $('tower').classList.remove('hidden');
  $('pitBtn').classList.add('hidden');      // niente chiamata: si entra ai box quando si vuole
  pitUi();
  camState.init = false;
  updateCarVisual(0);
  if (introNext) { introNext = false; startIntro(); } else startCountdown();
  pitUi();
}

function startGame() {
  endSplit();
  gameType = 'trial';
  sessLaps = [];
  clearRace();
  prepareStart();
  // prova a tempo: si può entrare ai box quando si vuole (box della propria squadra, meccanici, cambio gomme)
  if (pitLane && !TRACK.city && !TRACK.highway) {
    const tm = IS_F1 ? teamById(settings.f1Team) : null;
    trialCar = { phys, isPlayer: true, slot: 0, name: 'TU', crossings: 0, penalty: 0, penServed: 0, pit: null, boxCall: false,
      box: tm ? Math.max(0, TEAMS.findIndex(t => t.id === tm.id)) * 2 : GT_PLAYER_BOX,
      color: tm ? parseInt(tm.colors[0].slice(1), 16) : 0xff8a1c };
    if (WET) phys.fitTyres(bestCompound('M'));
    pitChoice = { compound: WET ? bestCompound('M') : phys.compound === 'S' ? 'M' : 'S', repair: false };
    setTyreColor(car, phys.compound);
  }
  pitUi();
  // prova speciale di rally: partenza da ferma sulla linea di partenza, cinque secondi di conto alla rovescia,
  // il tempo parte al via e si ferma al traguardo (arrivo lanciato); poi si riparte da capo
  if (TRACK.stage && !FREE()) {
    phys.rallyTyre = settings.rallyTyre || 'neve';
    const i0 = Math.round(TRACK.stage.start / track.step) % track.count;
    phys.reset(i0, 0, true); camState.init = false;
    stageRun = { phase: 'wait', i0 };
    lap = { active: false };
    startCountdown();
    showBanner(`PROVA SPECIALE · ${track.name}`, 'green', 3);
    return;
  }
  // giro lanciato: si parte a metà giro, all'inizio di un rettilineo, e si arriva al traguardo già in velocità
  // (il tempo parte quando si passa la linea)
  {
    const n = track.count, V = racingLine.speed;
    let best = Math.round(n * 0.5), bv = -1;
    for (let i = Math.round(n * 0.42); i < Math.round(n * 0.62); i++) {
      // inizio di un rettilineo: lenti qui (uscita di curva) e veloci 150 m più avanti
      const ahead = V[(i + Math.round(150 / track.step)) % n], here = V[i];
      const sc = ahead - here * 0.5 - Math.abs(track.samples[i].curv || 0) * 4000;
      if (sc > bv) { bv = sc; best = i; }
    }
    phys.reset(best, 0, true);
    camState.init = false;
    // come nella prova a tempo di F1 25: niente semafori, si parte già lanciati sulla traiettoria
    const sm = track.samples[best], v0 = Math.max(25, Math.min(70, racingLine.speed[best] * 0.85));
    phys.vx = sm.tx * v0; phys.vz = sm.tz * v0;
    for (const w of phys.wheels) w.spin = v0;
    // marcia giusta per quella velocità (motore a circa tre quarti dei giri)
    const rpmAt = g => v0 / phys.R * phys.gears[g - 1] / phys.gearLong * 60 / (2 * Math.PI);
    let g = 1; while (g < phys.gears.length && rpmAt(g) > phys.maxRpm * 0.8) g++;
    phys.gear = g; phys.rpm = Math.min(phys.maxRpm * 0.9, rpmAt(g));
  }
  mode = 'race'; acc = 0; countdown = null;
  $('lightsHud').classList.add('hidden');
  scenery.setLights(0);
  if (bakuFx) bakuFx.start();
  if (FREE()) {
    // guida libera: si parte nella corsia di destra a 90 km/h, niente tempi a schermo
    document.body.classList.add('free-drive');
    const i0 = Math.round(track.count * 0.03), sm = track.samples[i0], v0 = TRACK.town ? 8 : 25;
    phys.reset(i0, TRACK.town ? -4 : LANES[2], true); phys.vx = sm.tx * v0; phys.vz = sm.tz * v0;
    for (const w of phys.wheels) w.spin = v0;
    const rpmAt = g => v0 / phys.R * phys.gears[g - 1] / phys.gearLong * 60 / (2 * Math.PI);
    let g = 1; while (g < phys.gears.length && rpmAt(g) > phys.maxRpm * 0.7) g++;
    phys.gear = g; phys.rpm = Math.min(phys.maxRpm * 0.9, rpmAt(g));
    camState.init = false;
    if (settings.traffic !== false) spawnTraffic();
    if (TRACK.town) spawnLife();
    showBanner(TRACK.town ? 'NOVA CITY · GIRA DOVE VUOI' : 'GUIDA LIBERA · BUON VIAGGIO', 'green', 2.5);
    return;
  }
  showBanner('GIRO DI LANCIO · IL TEMPO PARTE AL TRAGUARDO', 'green', 2.5);
}
// traffico dell'autostrada: utilitarie (le stradali piccole), leggere per i bot
const FREE = () => !!(settings.free && (TRACK.highway || TRACK.town));
async function spawnTraffic() {
  const kinds = ['uno', 'yar', 'mul', 'panda', 'punto', 'golf', 'fiesta', 'corsa', 'clio', 'e46', 'polo', 'sandero', 'focus', 'a3', 'c63', 'f500', 'c2cv', 'tipo', 'passat', 'octavia', 'qashqai', 'tesla', 'ducato', 'mini', 'civic', 'corolla', 'jeep', 'megane', 'ypsilon', 'prius', 'duster', 'evoque', 'e30', 'golf1', 'golf2', 'beetle', 'e320', 'm190e', 'townace', 'express', 'quattro', 'polo11', 'a4', 'bravo', 'vwup', 'twingo', 'p3008', 'c15', 'smart', 'panda3', 'f500n', 'seicento', 'mito', 'aygo', 'yaris3', 'corolla18', 'golf4', 'p107', 'ka2', 'transit', 'picanto', 'zafira', 'p206t', 'megane06', 'punto11', 'bmw330', 'corollah', 'tucson15', 'countryman', 'fiestan', 'nv200', 'sprinter19', 'a4b5', 'aclass', 'c4lounge', 'fox', 'tonale', 'renegade', 'gla', 'rav4', 'e500', 'expert', 'v40n', 'rapid', 'fit09', 'carens', 'smax', 'primera', 'sonata', 'galant', 'hilux05', 'impala08', 'f150', 'verano', 'explorer16', 'x4', 'cls250', 'model3n', 'wrv', 'swift04', 'b740', 'escalade', 'e150'];
  try { await Promise.all((TRACK.town ? kinds.slice(0, 40) : kinds).map(k => loadKind(k))); } catch (e) { return; }
  if (!FREE() || mode !== 'race' || traffic) return;
  // tante macchine (sempre intorno a te); ombre solo con la grafica alta
  const sh = settings.quality === 'high' || settings.quality === 'ultra';
  if (TRACK.town) {
    // città: meno macchine (le vie sono corte) e solo quelle di tutti i giorni
    // (carrozzeria unita in pochi pezzi, e ogni ruota unita a parte: così ce ne stanno tante)
    const mk = (kind, color) => {
      const m = createGT({ kind, lod: 'mid', primary: color }); m.root.traverse(o => { if (o.isMesh) o.castShadow = sh; });
      const spins = m.wheels.map(w => w.spin).filter(Boolean);
      mergeStatic(m.root, spins); for (const sp of spins) mergeStatic(sp);
      return m;
    };
    traffic = new CityTraffic(track, scene, mk, kinds.slice(0, 40), MINQ ? 50 : settings.quality === 'low' ? 80 : 140);
    if (life) { traffic.life = life; life.traffic = traffic; }
    return;
  }
  traffic = new Traffic(track, scene, (kind, color) => { const m = createGT({ kind, lod: 'mid', primary: color }); m.root.traverse(o => { if (o.isMesh) o.castShadow = sh; }); return m; }, kinds, MINQ ? 60 : 100);
}

// città: pedoni sui marciapiedi e auto parcheggiate (anche senza traffico)
async function spawnLife() {
  const kinds = ['uno', 'yar', 'mul', 'panda', 'punto', 'golf', 'fiesta', 'corsa', 'clio', 'polo', 'sandero', 'focus', 'a3', 'tipo', 'passat', 'octavia', 'qashqai', 'tesla', 'mini', 'civic', 'corolla', 'megane', 'ypsilon', 'prius', 'duster', 'f500n', 'panda3', 'vwup', 'twingo', 'c15', 'smart', 'yaris3', 'golf4', 'p206t', 'punto11', 'aclass', 'renegade', 'tonale'];
  try { await Promise.all(kinds.map(k => loadKind(k))); } catch (e) { return; }
  if (!FREE() || !TRACK.town || mode !== 'race' || life) return;
  const sh = settings.quality === 'high' || settings.quality === 'ultra';
  life = new CityLife(track, scene, (kind, color) => { const m = createGT({ kind, lod: 'mid', primary: color }); m.root.traverse(o => { if (o.isMesh) o.castShadow = sh; }); return m; }, kinds,
    { parked: MINQ ? 12 : QS === 'low' ? 24 : 44, walkers: MINQ ? 50 : QS === 'low' ? 80 : 140, shadows: sh });
  if (traffic && traffic.G) { traffic.life = life; life.traffic = traffic; }
}

function prepareStart() {
  // la tua vettura torna "tua": nel menu (gara dimostrativa) e dopo il traguardo la guida il computer, che le
  // dà potenza, aderenza e marce più lunghe in base alla sua forza (fino a +18% di velocità massima)
  if (phys) { phys.powerScale = 1; phys.gripScale = 1; phys.gearLong = 1; phys.toughness = 0; }
  if (settings.steer === 'tilt') {
    input.requestTilt();
    // il "dritto" è come tieni il telefono alla partenza (anche seduto storto o sdraiato), se non è troppo inclinato
    setTimeout(() => { const t = input.tilt; if (t.available && Math.abs(t.raw) < 30) input.calibrate(); }, 600);
  }
  goLandscape();
  wheelCal++;
  gameStartedAt = performance.now();
  sounds.init();
  $('menu').classList.add('hidden');
  $('hud').classList.remove('hidden');
  minimap.resize();
  $('pause').classList.add('hidden');
  $('dnf').classList.add('hidden');
  $('results').classList.add('hidden');
  resetSession();
}

// ---------------------------------------------------------------- urti e danni
// ---------------- ammaccature
// Nel punto dell'urto la carrozzeria si piega verso l'interno: più forte il colpo, più profonda e larga l'ammaccatura
// (con un po' di irregolarità, come la lamiera o il carbonio che si accartoccia). Le geometrie vengono copiate alla
// prima ammaccatura (gli altri modelli che le condividono restano intatti) e tornano nuove quando la vettura è riparata.
const dentedModels = new Set();
const _dH = new THREE.Vector3(), _dP = new THREE.Vector3(), _dC = new THREE.Vector3(), _dM = new THREE.Matrix4();
function dent(model, P, ev) {
  if (!model || !model.root || !(ev.impact > 2.5) || ev.debris || ev.part === 'puncture') return;
  // GT3: la scocca si deforma davvero (scheletro che si piega e resta piegato, come in BeamNG: deform.js)
  // F1 (anche le storiche): carbonio che si sbriciola, cellula di sicurezza che resiste; le ali hanno i loro danni
  // (IndyCar e prototipi hypercar: carbonio come le F1; NASCAR: telaio di tubi e lamiera, come le GT)
  const F1K = model.gt && (model.kind === 'f1' || !!CLASSICS[model.kind] || model.kind === 'indy' || model.kind === 'hyper');
  const ROADK = model.gt && ROAD_CLS.includes(model.kind);
  if (model.gt && (model.kind === 'gt' || model.kind === 'nascar' || F1K || ROADK)) {
    if (!model.dentMarked) { model.dentMarked = true; for (const w of model.wheels || []) w.pivot && w.pivot.traverse(o => { o.userData.noDent = true; }); }
    const skip = o => { for (let q = o; q; q = q.parent) if (q === model.labParts || (F1K && (q === model.frontWing || q === model.rearWing))) return true; return false; };
    if (deformHit(model, ev, { skip, kind: F1K ? 'f1' : ROADK ? 'road' : 'gt' })) dentedModels.add(model);
    // ruote: dove la scocca rientra la ruota viene spinta via (indietro, verso dentro) e il braccio si piega
    if (model.lat && P && P.damage) {
      model.root.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(model.root.matrixWorld).invert(), wp = new THREE.Vector3();
      (model.wheels || []).forEach((w, i) => {
        if (!w.pivot || w.pivot.userData.detached) return;
        w.pivot.getWorldPosition(wp).applyMatrix4(inv);
        const dd = deformAt(model, wp.x, wp.y, wp.z); if (!dd) return;
        const mag = Math.hypot(dd[0], dd[2]);
        w.push = [Math.max(-0.16, Math.min(0.16, dd[0] * 0.5)), Math.max(-0.12, Math.min(0.12, dd[2] * 0.5))];
        if (mag > 0.03) { const d = P.damage; if (d.bend && !d.bend[i]) d.bend[i] = Math.random() < 0.5 ? -1 : 1; d.susp[i] = Math.max(d.susp[i], Math.min(1, (mag - 0.03) / 0.2)); }
      });
    }
    if (model.lat && P && P.damage) structDamage(model, P, F1K, ROADK);
    if (!F1K && model.lat) piecesAfterHit(model, P, ev);
    // F1: il muso sbriciolato si porta via l'ala anteriore (resta attaccata al muso): oltre ~35 cm vola via tutta,
    // oltre ~18 cm si perdono le paratie (staccarle e togliere il carico lo fa detachParts con i danni della fisica)
    if (F1K && P && P.damage) {
      const a = deformAmount(model), fr = a ? a.front : 0, d = P.damage;
      if (fr > 0.35) { d.fwL = Math.max(d.fwL, 1); d.fwR = Math.max(d.fwR, 1); }
      else if (fr > 0.18) { d.fwL = Math.max(d.fwL, 0.6); d.fwR = Math.max(d.fwR, 0.6); }
    }
    return;
  }
  const depth = Math.min(0.16, 0.0055 * ev.impact), R = Math.min(0.95, 0.3 + 0.022 * ev.impact);
  const root = model.root; root.updateMatrixWorld(true);
  // le ruote non si ammaccano
  if (!model.dentMarked) { model.dentMarked = true; for (const w of model.wheels || []) w.pivot && w.pivot.traverse(o => { o.userData.noDent = true; }); }
  // punto d'urto e direzione: verso il centro della vettura (un po' verso il basso)
  let dx = P.x - ev.x, dz = P.z - ev.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
  _dH.set(ev.x, P.y - 0.02, ev.z);
  let any = false;
  root.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.userData.tyre || o.userData.noDent || !o.visible) return;
    const g = o.geometry; if (!g || !g.attributes.position) return;
    if (!g.boundingSphere) g.computeBoundingSphere();
    const sc = o.matrixWorld.getMaxScaleOnAxis();
    _dC.copy(g.boundingSphere.center).applyMatrix4(o.matrixWorld);
    if (_dC.distanceTo(_dH) > g.boundingSphere.radius * sc + R) return;
    if (!o.userData.dentOrig) { o.userData.dentOrig = g; o.geometry = g.clone(); (model.dented || (model.dented = [])).push(o); }
    const pos = o.geometry.attributes.position, a = pos.array, st = pos.itemSize || 3;
    _dM.copy(o.matrixWorld).invert();
    const h = _dH.clone().applyMatrix4(_dM);
    _dP.set(ev.x + dx * depth, P.y - 0.02 - depth * 0.15, ev.z + dz * depth).applyMatrix4(_dM).sub(h);   // spostamento pieno (locale)
    const Rl = R / sc, R2 = Rl * Rl; let moved = false;
    for (let k = 0; k < pos.count; k++) {
      const j = k * st, vx = a[j] - h.x, vy = a[j + 1] - h.y, vz = a[j + 2] - h.z, d2 = vx * vx + vy * vy + vz * vz;
      if (d2 >= R2) continue;
      const n = Math.sin(a[j] * 12.9898 + a[j + 1] * 78.233 + a[j + 2] * 37.719) * 43758.5453;
      const f = (1 - d2 / R2) ** 2 * (0.7 + 0.6 * (n - Math.floor(n)));
      a[j] += _dP.x * f; a[j + 1] += _dP.y * f; a[j + 2] += _dP.z * f; moved = true;
    }
    if (!moved) return;
    pos.needsUpdate = true;
    if (o.geometry.attributes.normal) o.geometry.computeVertexNormals();
    o.geometry.computeBoundingSphere();
    any = true;
  });
  if (any) dentedModels.add(model);
}
// la carrozzeria schiacciata rompe anche la meccanica (prima si poteva accartocciare il retro e guidare come niente):
// retro schiacciato -> cambio, sospensioni dietro, diffusore/ala (e motore per le vetture col motore dietro);
// muso -> radiatore e motore (stradali e GT col motore davanti), splitter; fiancata -> sospensioni di quel lato;
// oltre ~85 cm il telaio è piegato: la vettura non è più guidabile (ritiro).
const REAR_ENGINE = new Set(['gt', 'f1', 'stratos']);
function structDamage(model, P, F1K, ROADK) {
  if (P.damageMode === 'cosmetic' || P.arcade) return;
  const a = deformAmount(model); if (!a) return;
  const d = P.damage, k = P.damageMode === 'reduced' ? 0.5 : 1, up = (key, v) => { if (v > 0) d[key] = Math.min(1, Math.max(d[key] || 0, v * k)); };
  const susp = (i, v) => { if (v > 0) { if (d.bend && !d.bend[i]) d.bend[i] = Math.random() < 0.5 ? -1 : 1; d.susp[i] = Math.min(1, Math.max(d.susp[i], v * k)); } };
  const rearEng = F1K || REAR_ENGINE.has(model.kind) && !ROADK;
  // retro
  up('gearbox', (a.rear - 0.2) / 0.45); up('rw', (a.rear - 0.12) / 0.35); up('floor', (a.rear - 0.25) / 0.6);
  susp(2, (a.rear - 0.3) / 0.45); susp(3, (a.rear - 0.3) / 0.45);
  if (rearEng) up('engine', (a.rear - 0.35) / 0.6);
  // muso
  up('radiator', (a.front - 0.15) / 0.4);
  if (!rearEng) up('engine', (a.front - 0.3) / 0.6);
  if (!F1K) { up('fwL', (a.front - 0.12) / 0.35); up('fwR', (a.front - 0.12) / 0.35); }
  // fiancate (sinistra = lato z minimo dello scheletro): sospensioni di quel lato
  model.root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(model.root.matrixWorld).invert(), wp = new THREE.Vector3(), zc = model.lat.z0 + model.lat.wid / 2;
  (model.wheels || []).forEach((w, i) => { if (!w.pivot) return; w.pivot.getWorldPosition(wp).applyMatrix4(inv); const side = wp.z < zc ? a.left : a.right; susp(i, (side - 0.28) / 0.4); });
  up('sideL', (a.left - 0.1) / 0.4); up('sideR', (a.right - 0.1) / 0.4);
  // telaio piegato
  up('chassis', (Math.max(a.front, a.rear, a.left, a.right, a.roof * 1.4) - 0.55) / 0.35);
  if (d.gearbox >= 1 && !d.failure) d.failure = 'gearbox';
}
// ---- pezzi che penzolano e cadono (GT3): paraurti staccato da un lato che pende fino a strisciare per terra,
// cofano che si apre e sbatte col vento; dopo un po' (velocità, scossoni) o con un altro colpo si staccano del tutto
function piecesAfterHit(model, P, ev) {
  const L = model.lat, a = deformAmount(model); if (!a) return;
  const ps = model.pieceSt || (model.pieceSt = {}), zc = L.z0 + L.wid / 2, X1 = L.x0 + L.len;
  // un nuovo colpo forte su un pezzo che già penzola lo fa cadere
  for (const pc of L.pieces || []) if (pc.kind && !pc.gone && ev.impact > 7 && pc.zone === (a.front >= a.rear ? 'F' : 'R')) pc.stress = 9;
  model.root.updateMatrixWorld(true);
  const c = new THREE.Vector3(ev.x, 0, ev.z).applyMatrix4(new THREE.Matrix4().copy(model.root.matrixWorld).invert());
  const bumper = zone => {
    const yTop = L.y0 + L.hgt * 0.42, front = zone === 'F';
    const test = (x, y) => (front ? x > X1 - 0.4 : x < L.x0 + 0.4) && y < yTop;
    // resta attaccato dal lato opposto al colpo
    const side = c.z < zc ? 1 : -1, hz = zc + side * L.wid * 0.45, hx = front ? X1 - 0.2 : L.x0 + 0.2;
    const grp = splitPiece(model, test, new THREE.Vector3(hx, yTop, hz)); if (!grp) return;
    const pc = L.pieces[L.pieces.length - 1];
    Object.assign(pc, { kind: 'bumper', zone, axis: 'x', sign: -side, ang: 0, vel: 0, max: Math.asin(Math.min(1, (yTop - L.y0) / (L.wid * 0.9))) + 0.04, free: L.wid * 0.9, stress: 0 });
    ps[zone] = true;
  };
  if (a.front > 0.12 && !ps.F) bumper('F');
  if (a.rear > 0.12 && !ps.R) bumper('R');
  if (a.front > 0.3 && !ps.hood) {
    const hx = L.x0 + L.len * 0.68, yTop = L.y0 + L.hgt * 0.5;
    const grp = splitPiece(model, (x, y, z) => x > hx && x < X1 - 0.32 && y > yTop && Math.abs(z - zc) < L.wid * 0.36, new THREE.Vector3(hx, L.y0 + L.hgt * 0.62, zc));
    if (grp) { Object.assign(L.pieces[L.pieces.length - 1], { kind: 'hood', zone: 'F', axis: 'z', sign: 1, ang: 0, vel: 0, max: 1.15, stress: 0 }); ps.hood = true; }
  }
}
const _pw = new THREE.Vector3();
function tickPieces(model, phys, dt, bot) {
  const L = model.lat; if (!L || !L.pieces || dt <= 0) return;
  const sp = phys.speed;
  for (const pc of L.pieces) {
    if (!pc.kind || pc.gone) continue;
    // pende (paraurti) o si apre col vento (cofano), con gli scossoni della strada e il vento che lo fa sbattere
    const target = pc.kind === 'hood' ? Math.min(pc.max, 0.2 + sp * 0.014) : pc.max;
    const jolt = (Math.random() - 0.5) * (6 + sp * (pc.kind === 'hood' ? 1.6 : 0.9)) + (phys.kerbVibe || 0) * (Math.random() - 0.5) * 40;
    pc.vel += ((target - pc.ang) * 30 + jolt) * dt;
    pc.vel *= Math.exp(-dt * 4);
    pc.ang += pc.vel * dt;
    if (pc.ang > pc.max) { pc.ang = pc.max; pc.vel *= -0.3; }
    if (pc.ang < 0) { pc.ang = 0; pc.vel *= -0.3; }
    pc.grp.rotation.set(pc.axis === 'x' ? pc.sign * pc.ang : 0, 0, pc.axis === 'z' ? pc.sign * pc.ang : 0);
    // paraurti che striscia per terra: scintille
    const dragging = pc.kind === 'bumper' && pc.ang >= pc.max - 0.02 && sp > 6;
    if (dragging && particles && Math.random() < dt * 25) {
      pc.grp.updateMatrixWorld(true); _pw.set(0, 0, -pc.sign * pc.free).applyMatrix4(pc.grp.matrixWorld);
      if (Math.abs(_pw.x - camera.position.x) + Math.abs(_pw.z - camera.position.z) < 120)
        for (let k = 0; k < 3; k++) particles.emit(_pw.x, _pw.y + 0.05, _pw.z, { color: [1, 0.7, 0.25], size: 0.1, life: 0.3, vx: phys.vx * 0.5 + (Math.random() - 0.5) * 3, vy: 1 + Math.random() * 2, vz: phys.vz * 0.5 + (Math.random() - 0.5) * 3, grav: 9.8, drag: 1 });
    }
    // si strappa: velocità (il vento), strisciare per terra, scossoni; un altro colpo forte lo stacca subito
    pc.stress += dt * ((sp / 40) ** 2 * (pc.kind === 'hood' ? 0.09 : 0.05) + (dragging ? 0.06 : 0) + Math.abs(jolt) * 0.0005);
    if (pc.stress >= 1) {
      pc.gone = true;
      debris.detach(pc.grp, new THREE.Vector3(phys.vx, 0, phys.vz), new THREE.Vector3(0, pc.kind === 'hood' ? 4 : 1, 0), 'splitter', phys);
      const nm = pc.kind === 'hood' ? 'IL COFANO' : pc.zone === 'F' ? 'IL PARAURTI ANTERIORE' : 'IL PARAURTI POSTERIORE';
      if (bot) feed(`${bot.name} PERDE ${nm}`, 'yellow'); else if (model === car) showBanner(`HAI PERSO ${nm}`, 'red', 2);
    }
  }
}
// vettura riparata (box o nuova sessione): carrozzeria di nuovo liscia
function undent(model) {
  if (model) model.pieceSt = null;
  if (model && model.lat) { deformReset(model); dentedModels.delete(model); for (const w of model.wheels || []) w.push = null; }
  if (!model || !model.dented) return;
  for (const o of model.dented) { const g = o.geometry; o.geometry = o.userData.dentOrig; delete o.userData.dentOrig; g.dispose(); }
  model.dented = null; dentedModels.delete(model);
}
function onImpact(c, bot = null) {
  const v = c.impact;
  { const P = bot ? bot.phys : phys; if (P && c.part !== 'puncture') { P.lastEv = c; if (((c.g || 0) >= 30 || (P.damage.engine > 0.5 || P.damage.radiator > 0.6) && c.impact > 8) && !P.oilT) { P.oilT = 1; spillOil(P, 6 + Math.random() * 4, bot ? bot.name : 'LA TUA VETTURA'); } } }
  if (c.part === 'mirror') {
    if (!bot) { showBanner(`SPECCHIETTO ${c.side === 'L' ? 'SINISTRO' : 'DESTRO'} ROTTO`, 'yellow', 2.4); sounds.radio(`Hai perso lo specchietto ${c.side === 'L' ? 'sinistro' : 'destro'}: da quel lato non vedi chi arriva.`); }
    return;
  }
  if (c.part === 'slowleak') {
    const nm = ['ANTERIORE SINISTRA', 'ANTERIORE DESTRA', 'POSTERIORE SINISTRA', 'POSTERIORE DESTRA'][c.wheel] || '';
    if (bot) feed(`${bot.name}: FORATURA LENTA`, 'yellow');
    else { showBanner(`FORATURA LENTA · ${nm}`, 'yellow', 3); sounds.radio(`Stiamo perdendo pressione sulla ${nm.toLowerCase()}, forse un detrito. Rientra ai box in questo giro.`); }
    return;
  }
  if (c.part === 'puncture') {
    if (bot) feed(`FORATURA PER ${bot.name}`, 'yellow');
    else showBanner('FORATURA!', 'red', 2.5);
    return;
  }
  { const M = bot ? bot.model : car, P = bot ? bot.phys : phys; if (M && Math.hypot(c.x - camera.position.x, c.z - camera.position.z) < 220) dent(M, P, c); }
  if (settings.vibra !== false && mode === 'race') { if (!bot) hap.hit(v); else if (bot.human2) hap2.hit(v); }
  if (wallMarks && c.wall) wallMarks.hit(c, bot ? bot.phys.vx : phys.vx, bot ? bot.phys.vz : phys.vz, bot ? bot.color : playerPaint());
  if (bot) {
    // urti degli avversari: scintille e suono attenuato dalla distanza
    const d = Math.hypot(c.x - phys.x, c.z - phys.z);
    if (d > 150) return;
    const n = Math.min(20, Math.floor(v * 1.2));
    for (let i = 0; i < n; i++) particles.emit(c.x, c.y + 0.3, c.z, { color: [1, 0.7, 0.25], size: 0.14, life: 0.4, vx: bot.phys.vx * 0.6 + (Math.random() - 0.5) * 8, vy: 1 + Math.random() * 4, vz: bot.phys.vz * 0.6 + (Math.random() - 0.5) * 8, grav: 9.8, drag: 1 });
    if (d < 90 && v > 2.5 && simTime - lastImpactSound > 0.2) { sounds.crash(v / 22 * Math.max(0, 1 - d / 90) ** 1.5, c.part === 'car' ? 'car' : 'wall'); lastImpactSound = simTime; }
    // cronaca: incidenti degli avversari
    if ((c.g || 0) >= 50) { feed(`${bot.name}: IMPATTO ${Math.round(c.g)} G`, 'red'); bigCrash(); }
    else if (c.part !== 'car' && v > 10) feed(`INCIDENTE PER ${bot.name}!`, 'yellow');
    return;
  }
  // scintille
  const n = Math.min(30, Math.floor(v * 1.5 + c.scrape * 0.4));
  for (let i = 0; i < n; i++) {
    particles.emit(c.x, c.y + 0.2 + Math.random() * 0.3, c.z, {
      color: [1, 0.65 + Math.random() * 0.3, 0.2], size: 0.12 + Math.random() * 0.1, life: 0.25 + Math.random() * 0.35,
      vx: phys.vx * 0.6 + (Math.random() - 0.5) * 8 + c.nx * 3, vy: 1 + Math.random() * 4, vz: phys.vz * 0.6 + (Math.random() - 0.5) * 8 + c.nz * 3, grav: 9.8, drag: 1,
    });
  }
  if (v > 4) {
    for (let i = 0; i < Math.min(12, v); i++) particles.emit(c.x, c.y + 0.4, c.z, {
      color: [0.55, 0.55, 0.55], size: 1 + Math.random(), grow: 2.5, life: 1.2, alpha: 0.35,
      vx: (Math.random() - 0.5) * 3, vy: 1 + Math.random(), vz: (Math.random() - 0.5) * 3, drag: 1.5,
    });
  }
  if (simTime - lastImpactSound > 0.15 && v > 1.2) {
    sounds.crash(v / 20, c.part === 'car' ? 'car' : 'wall');
    lastImpactSound = simTime;
  }
  if (c.part !== 'car' && c.scrape > 2) sounds.scrapeWall(c.scrape);
  // radio: danni seri all'ala o alle sospensioni
  if (mode === 'race' && race && race.pitLane && !radioSaid.damage && (phys.damage.fwL + phys.damage.fwR > 0.7 || Math.max(...phys.damage.susp) > 0.5)) {
    radioSaid.damage = true; setTimeout(() => sounds.radio('Abbiamo danni sulla vettura. Valuta di rientrare ai box.'), 1200);
  }
  camState.shake = Math.min(1, camState.shake + v / 18);
  // G dell'impatto: sopra i 50 controllo medico e safety car (incidente grave)
  const gI = c.g || 0;
  if (gI >= 50 && mode === 'race') { showBanner(`IMPATTO ${Math.round(gI)} G · CONTROLLO MEDICO`, 'red', 3, true); bigCrash(); }
  else if (gI >= 20 && mode === 'race') showBanner(`IMPATTO ${Math.round(gI)} G`, 'red', 1.8, true);
  else if (v > 6 && mode === 'race') showBanner(v > 18 ? 'IMPATTO VIOLENTO!' : c.part === 'car' ? 'CONTATTO CON UN AVVERSARIO' : 'CONTATTO CON LE BARRIERE', 'red', 1.5);
}
// incidente grave (oltre 50 G): entra la safety car, se la gara la prevede
function bigCrash() {
  if (!race || !sc || sc.disabled || sc.phase !== 'off' || race.online) return;
  const lead = sc.order()[0];
  if (lead && race.laps - lead.crossings >= 1) sc.deploy(lead);
}

function checkDetachments() {
  detachParts(car, phys, null);
  // ritiro
  if (dnfTimer < 0 && phys.isWrecked() && !(race && race.player && race.player.retired) && !(quali && quali.end)) {
    dnfTimer = 2.2;
    if (race && race.online) { race.player.retired = true; race.player.retireWhy = 'INCIDENTE'; }
    const d = phys.damage;
    $('dnfReason').textContent = d.engine >= 1 ? 'Motore distrutto dopo l\'impatto.' : (d.chassis || 0) >= 1 ? 'Telaio piegato: la vettura è accartocciata.' : 'Sospensione rotta: ruota persa!';
    showBanner('BANDIERA ROSSA', 'red', 2.2, true);
  }
}

// pezzi che si staccano (anche dalle vetture avversarie)
function detachParts(car, phys, bot) {
  if (car.moto) return;     // (la moto non ha ali né ruote da perdere: dopo l'urto si cade e basta)
  const d = phys.damage;
  if (phys.damageMode === 'cosmetic' && !bot) { /* anche in modalità estetica i pezzi volano */ }
  const vel = new THREE.Vector3(phys.vx, 0, phys.vz);
  const lost = [];
  car.fwHalves.forEach((half, k) => {
    const v = k === 0 ? d.fwL : d.fwR;
    const end = half.userData.endplate;
    if (v > 0.4 && !end.userData.detached) debris.detach(end, vel, new THREE.Vector3(0, 1, 0), 'end', phys);
    if (v >= 0.85 && !half.userData.detached) { debris.detach(half, vel, new THREE.Vector3(0, 2, 0), 'splitter', phys); lost.push(IS_F1 ? 'L\'ALA ANTERIORE' : 'LO SPLITTER'); }
  });
  if (d.rw >= 0.85 && !car.rearWing.userData.detached) { debris.detach(car.rearWing, vel, new THREE.Vector3(0, 4, 0), 'wing', phys); lost.push(IS_F1 ? 'L\'ALA POSTERIORE' : 'L\'ALETTONE'); }
  car.wheels.forEach((w, i) => {
    if (d.susp[i] >= 1 && !w.pivot.userData.detached) { debris.detach(w.pivot, vel, new THREE.Vector3(0, 3, 0), 'wheel', phys); lost.push('UNA RUOTA'); }
  });
  if (lost.length) {
    if (bot) feed(`${bot.name} PERDE ${lost[0]}`, 'yellow');
    else showBanner(`HAI PERSO ${lost[0]}`, 'red', 2);
  }
}

function feed(text, color = 'yellow') {
  if (simTime - lastFeed < 2.5 || mode !== 'race') return;
  lastFeed = simTime;
  showBanner(text, color, 2.2);
}

// ---------------------------------------------------------------- simulazione
const DT = 1 / 240;
let stepDT = DT;      // durata dell'ultimo passo di fisica (i passi seguono la frequenza dello schermo)
let acc = 0;

function physicsStep(inp, h = DT) {
  stepDT = h;
  const sPrev = phys.prCG.s;
  const dead = dnfTimer >= 0 || !!(race && race.player && race.player.retired && !race.online) || !!(quali && quali.end && quali.retired);
  const cmd = {
    throttle: dead ? 0 : inp.throttle, brake: dead ? 0.3 : inp.brake, steer: dead ? 0 : inp.steer,
    handbrake: dead || !IS_ROAD ? 0 : inp.handbrake,
    shiftUp: inp.shiftUp, shiftDown: inp.shiftDown, autoGear: settings.auto, tc: settings.tc, abs: settings.abs,
  };
  inp.shiftUp = inp.shiftDown = false;
  simTime += h;
  if (quali && race) {
    race.step(h, cmd, true);
    qualiStep(sPrev);
    arcadeRescue(h);
    return;
  }
  if (gameType === 'race') {
    // dopo la bandiera a scacchi il giro di rientro lo guida il computer
    if (race.player.finishT != null && !coolAI) {
      coolAI = new AIDriver(phys, racingLine, 25, 7);
      const pos = race.standings().indexOf(race.player) + 1;
      showBanner(pos === 1 ? 'BANDIERA A SCACCHI · VITTORIA!' : `BANDIERA A SCACCHI · ${pos}° POSTO`, pos === 1 ? 'purple' : 'green', 3, true);
      sounds.cheerUp(pos <= 3 ? 1 : 0.6);
      sounds.radio(pos === 1 ? 'Sì! Hai vinto! Che gara, fantastico!' : pos <= 3 ? `P${pos}! Sul podio, grande gara!` : `Bandiera a scacchi. Finisci P${pos}. Buon lavoro.`);
      resultsTimer = 2;
    }
    // (rally: dopo l'arrivo ci si ferma allo stop; prima del proprio via si aspetta in coda)
    const pc = TRACK.stage && race.player.finishT != null ? { throttle: 0, brake: phys.speed > 2 ? 0.45 : 1, steer: cmd.steer, autoGear: true, tc: true, abs: true }
      : coolAI ? coolAI.drive(h, race.cars, 99) : cmd;
    if (race.online && net) { net.apply(race); for (const c of race.cars) if (c.compoundChanged && c.model) { setTyreColor(c.model, c.phys.compound); c.compoundChanged = false; } }
    race.step(h, pc, true);
    if (race.online && net) { net.tick(race, h); const sl = net.stale(); if (sl) { if (net.role === 'host') { try { sl.conn.close(); } catch (e) { /* niente */ } net.drop(sl); } else onlineLost(onl.hostName || 'L\'host'); } }
    if (!coolAI) { stewTick(h); arcadeRescue(h); }
    flagsTick(h);
    if (race.player.finishT == null && !race.player.waiting) raceSectors(sPrev, phys.prCG.s);
    // rally: in coda prima del proprio via, il conto alla rovescia (gli ultimi cinque secondi con i bip)
    if (race.rally && race.player.waiting) {
      const left = race.player.startT - race.t, k = Math.ceil(left);
      if (k !== rallyWaitK) { rallyWaitK = k; if (k <= 5 && k > 0) { sounds.beep(660, 0.12, 0.12); showBanner(String(k), 'yellow', 0.9); } else if (k > 5 && k % 5 === 0) showBanner(`PARTI TRA ${k} s · ORDINE DI PARTENZA ${race.player.slot + 1}°`, 'yellow', 2); }
    }
    return;
  }
  if (trialCar && !TRACK.town && trialPit(h, sPrev)) return;
  let cmdS = cmd;
  if (stageRun) {
    // dopo l'arrivo: si rallenta fino allo stop (niente gas), poi si riparte dalla partenza
    if (stageRun.phase === 'done') { cmdS = Object.assign({}, cmd, { throttle: 0, brake: Math.max(cmd.brake || 0, phys.speed > 2 ? 0.45 : 1) }); if (simTime - stageRun.doneAt > 7) { startGame(); return; } }
    // nel ritorno nascosto (dietro la partenza o oltre lo stop) non si va: si torna alla partenza
    else if (track.samples[phys.prCG.i].hidden) { startGame(); return; }
  }
  lastCmd = cmdS;
  phys.step(h, cmdS);
  timing(sPrev, phys.prCG.s);
  arcadeRescue(h);
}

// arcade: tagliare la pista con quattro ruote costa 2 secondi (invece di cancellare il giro)
var cutOut = false;
function arcadeCut() {
  if (!ARC() || phys.inPit || race) return;     // in gara valgono le regole dei commissari (limiti, vantaggio)
  const out = phys.wheels.every(w => w.sf.type === SURF.GRASS || w.sf.type === SURF.GRAVEL);
  if (out && !cutOut) {
    if (race) race.player.penalty = (race.player.penalty || 0) + ARCADE.cutPenalty;
    else if (lap.active) lap.penalty = (lap.penalty || 0) + ARCADE.cutPenalty;
    showBanner(`TAGLIO DELLA PISTA · +${ARCADE.cutPenalty} s`, 'red', 2, true);
  }
  // si riarma solo dopo essere rientrati bene in pista
  if (phys.wheels.every(w => w.sf.type !== SURF.GRASS && w.sf.type !== SURF.GRAVEL)) cutOut = false;
  else if (out) cutOut = true;
}

// arcade: fermi fuori pista o finiti lontano dalla strada → rimessi in pista da soli
var arcOffT = 0;
function arcadeRescue(dt) {
  if (!ARC() || phys.inPit || dnfTimer >= 0 || TRACK.town) { arcOffT = 0; return; }
  const pr = phys.prCG, sm = track.samples[pr.i0 ?? pr.i];
  const edge = (pr.d > 0 ? sm.hwL : sm.hwR) ?? sm.hw;
  const off = Math.abs(pr.d) - edge;
  const bad = (off > 1.5 && phys.speed < 3) || off > 14 || (phys.speed < 1 && Math.cos(phys.yaw - Math.atan2(sm.tz, sm.tx)) < -0.3);
  arcOffT = bad ? arcOffT + dt : Math.max(0, arcOffT - dt * 2);
  if (arcOffT > 2.2) { arcOffT = 0; rescue(); }
}

function timing(sPrev, sNow) {
  const L = track.length;
  const crossedFwd = sPrev > L - 80 && sNow < 80;
  const crossedBack = sPrev < 80 && sNow > L - 80;
  if (crossedBack) { if (lap.active) { lap.sector = -1; lap.valid = false; } return; }
  if (crossedFwd) {
    const f = (L - sPrev) / ((L - sPrev) + sNow);
    const tCross = simTime - stepDT + stepDT * f;
    if (lap.active && lap.sector === 2) {
      lap.sectors[2] = tCross - lap.sectorStart;
      (lap.secCls ||= [])[2] = secClass(2, lap.sectors[2], lap.valid);
      secHold = null; paintSectors(lap.sectors, lap.secCls, -1);
      secHold = { until: simTime + 3.5 };
      finishLap(tCross - lap.start + (lap.penalty || 0));
      if (stageRun) { stageRun.phase = 'done'; stageRun.doneAt = simTime; lap = { active: false }; return; }
    } else if (lap.active) {
      showBanner('GIRO NON COMPLETO', 'red', 2, true);
    }
    if (stageRun) { lap = { active: false }; return; }
    lap = newLap(tCross);
    lap.no = laps.length + 1;
    lap.valid = true;
    $('invalid').classList.add('hidden');
    setSectorsHud(lap.sectors);
    return;
  }
  if (!lap.active) return;
  // settori
  for (let k = 1; k <= 2; k++) {
    const b = track.sectorIdx[k] * track.step;
    if (lap.sector === k - 1 && sPrev < b && sNow >= b && sNow - sPrev < 20) {
      const f = (b - sPrev) / (sNow - sPrev);
      const t = simTime - stepDT + stepDT * f;
      lap.sectors[k - 1] = t - lap.sectorStart;
      lap.sectorStart = t;
      lap.sector = k;
      (lap.secCls ||= [])[k - 1] = secClass(k - 1, lap.sectors[k - 1], lap.valid);
      setSectorsHud(lap.sectors, k);
      const tSec = lap.sectors[k - 1];
      const pb = bestSectors[k - 1];
      if (lap.valid && best && best.split) {
        const d = (t - lap.start) - best.split[Math.min(best.split.length - 1, Math.floor(b / 10))];
        showBanner(`SETTORE ${k}  ${fmt(tSec).slice(2)}  ${d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(3)}`, pb == null || tSec < pb ? 'purple' : 'yellow', 2.2, true);
      }
    }
  }
  // limiti della pista: tutte e quattro le ruote fuori
  if (ARC()) arcadeCut();
  else if (lap.valid && phys.wheels.every(w => w.sf.type === SURF.GRASS || w.sf.type === SURF.GRAVEL)) {
    lap.valid = false;
    $('invalid').classList.remove('hidden');
    showBanner('LIMITI DELLA PISTA · GIRO CANCELLATO', 'red', 2.5, true);
  }
  // registrazione del fantasma e dei tempi intermedi
  const t = simTime - lap.start;
  if (t >= lap.recNext) {
    lap.rec.push(+phys.x.toFixed(2), +phys.y.toFixed(3), +phys.z.toFixed(2), +phys.yaw.toFixed(4), +phys.pitch.toFixed(4), +phys.roll.toFixed(4), +phys.steer.toFixed(3));
    // telemetria per il confronto dei giri (lapCompare.js)
    if (lap.tel) lap.tel.push(+t.toFixed(3), +sNow.toFixed(1), +phys.x.toFixed(2), +phys.z.toFixed(2), +phys.speed.toFixed(2), +(lastCmd.throttle || 0).toFixed(2), +(lastCmd.brake || 0).toFixed(2));
    lap.recNext += 0.05;
  }
  const bucket = Math.floor(sNow / 10);
  while (lap.split.length <= bucket && sNow - sPrev < 20 && sNow < L - 5) lap.split.push(+t.toFixed(3));
}

function finishLap(time) {
  const valid = lap.valid;
  if (quali) endQuali(valid ? time : null);
  laps.push({ time, valid, sectors: lap.sectors.slice() });
  if (lap.tel && lap.tel.length > 70) {
    lap.tel.push(+time.toFixed(3), track.length, +phys.x.toFixed(2), +phys.z.toFixed(2), +phys.speed.toFixed(2), +(lastCmd.throttle || 0).toFixed(2), +(lastCmd.brake || 0).toFixed(2));
    sessLaps.push({ name: `Giro ${laps.length}${valid ? '' : ' (cancellato)'}`, time, valid, tel: lap.tel, rec: lap.rec });
    if (sessLaps.length > 15) sessLaps.shift();
  }
  lastLap = time;
  $('lastTime').textContent = fmt(time);
  let isBest = false;
  // con un'auto modificata (officina) il tempo si fa ma non conta per i record
  const tuned = !!activeTune();
  if (valid && !tuned) {
    lap.sectors.forEach((s, k) => { if (s != null && (bestSectors[k] == null || s < bestSectors[k])) bestSectors[k] = s; });
    store.set('novaf1.bestSectors.v3' + recKey(), bestSectors);
    if (!best || time < best.time) {
      isBest = true;
      best = { time, sectors: lap.sectors.slice(), split: lap.split, ghost: lap.rec, date: Date.now(), car: carLabel() };
      store.set('novaf1.best.v3' + recKey(), best);
      if (!gbest || time < gbest.time) { gbest = Object.assign({ kind: CAR_CLASS }, best); setGhostKind(CAR_CLASS); }
      shareBest();
    }
  }
  if (isBest) { showBanner(`NUOVO RECORD  ${fmt(time)}`, 'purple', 3.5, true); if (gameType === 'trial') sounds.radio('Nuovo record! Giro fantastico.'); }
  else showBanner(`GIRO ${laps.length}  ${fmt(time)}${valid ? (tuned ? '  · AUTO MODIFICATA, NON VALE PER I RECORD' : '') : '  (NON VALIDO)'}`, valid ? 'yellow' : 'red', 3, true);
  sounds.beep(isBest ? 1320 : 990, 0.25, 0.2);
  $('bestTime').textContent = fmt(best && best.time);
}

// ---------------------------------------------------------------- aggiornamento grafica vettura
const tmpV = new THREE.Vector3();
function updateCarVisual(dt) { updateModel(car, phys, dt); }

// Mazda MX-5: fari a scomparsa. Su al tramonto, di notte e con la pioggia; la tua si comanda col tasto L
// (o col pulsante dei fari sul telefono)
let popManual = null;
const popAuto = () => SUNSET || NIGHT || WX.rain > 0.2;
// le ruote della fisica nello stesso punto di quelle del modello: passo e carreggiate presi dal modello 3D
// (stessa distribuzione dei pesi), e il modello spostato in avanti/indietro perché il baricentro coincida
function fitPhysToModel(phys, m) {
  m.fitPhys = phys;
  if (!phys.setWheelbase || !m.wheels || m.wheels.length < 4 || m.wheels.some(w => w.fake) || !m.body) return;
  const S = m.scale || 1, P = m.wheels.map(w => w.pivot.position);
  const vF = (P[0].x + P[1].x) / 2 * S, vR = (P[2].x + P[3].x) / 2 * S, L = vF - vR;
  const twF = (Math.abs(P[0].z) + Math.abs(P[1].z)) / 2 * S, twR = (Math.abs(P[2].z) + Math.abs(P[3].z)) / 2 * S;
  const L0 = phys.a + phys.b;
  if (!(L > L0 * 0.75 && L < L0 * 1.3) || !(twF > 0.2 && twR > 0.2)) return;     // (modello strano: si lascia com'era)
  phys.setWheelbase(L); phys.setTracks(twF, twR);
  m.body.position.x = phys.a - vF;
  shapeFromModel(phys, m);
}
// forma vera della scocca dal modello 3D: contorno visto dall'alto (urti contro muri e vetture)
// e scatola (lunghezza, larghezza, altezza) per i ribaltamenti
const shapeCache = new WeakMap();
function shapeFromModel(phys, m) {
  let S = shapeCache.get(m);
  if (!S) {
    const rq = m.root.quaternion.clone(), rp = m.root.position.clone(), br = m.body.rotation.clone();
    m.root.quaternion.identity(); m.root.position.set(0, 0, 0); m.body.rotation.set(0, 0, 0); m.root.updateMatrixWorld(true);
    const P = [], v = new THREE.Vector3(); let y0 = Infinity, y1 = -Infinity;
    m.root.traverse(o => {
      if (!o.isMesh || !o.geometry || !o.geometry.attributes.position || o.isInstancedMesh) return;
      const pos = o.geometry.attributes.position, st = Math.max(1, Math.floor(pos.count / 1500));
      for (let i = 0; i < pos.count; i += st) { v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); P.push([v.x, v.z]); if (v.y < y0) y0 = v.y; if (v.y > y1) y1 = v.y; }
    });
    m.root.quaternion.copy(rq); m.root.position.copy(rp); m.body.rotation.copy(br); m.root.updateMatrixWorld(true);
    if (P.length < 20) return;
    // contorno convesso (catena monotona), poi al massimo 24 punti distribuiti lungo il bordo
    P.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [], hi = [];
    for (const p of P) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; while (hi.length >= 2 && cr(hi[hi.length - 2], hi[hi.length - 1], p) <= 0) hi.pop(); hi.push(p); }
    const H = lo.slice(0, -1).concat(hi.slice(0, -1));
    const per = []; let tot = 0; for (let i = 0; i < H.length; i++) { const a = H[i], b = H[(i + 1) % H.length]; per.push(tot); tot += Math.hypot(b[0] - a[0], b[1] - a[1]); }
    const N = Math.min(24, H.length), pts = [];
    for (let k = 0; k < N; k++) { const d = k / N * tot; let i = 0; while (i < H.length - 1 && per[i + 1] <= d) i++; pts.push(H[i]); }
    const x0 = Math.min(...H.map(p => p[0])), x1 = Math.max(...H.map(p => p[0])), hw = Math.max(...H.map(p => Math.abs(p[1])));
    S = { pts, x0, x1, hw, y0, y1 };
    shapeCache.set(m, S);
  }
  if (!(S.x1 - S.x0 > 1 && S.hw > 0.3)) return;
  const W4 = phys.wheels;
  const partOf = (x, y) => {
    for (let i = 0; i < 4; i++) if (Math.hypot(x - W4[i].x, y - W4[i].y) < 0.45) return ['wFL', 'wFR', 'wRL', 'wRR'][i];
    if (x > phys.a * 0.75) return Math.abs(y) > S.hw * 0.45 ? (y < 0 ? 'fwL' : 'fwR') : 'nose';
    if (x < -phys.b * 0.85) return 'rw';
    return y < 0 ? 'sideL' : 'sideR';
  };
  phys.hull = S.pts.map(([x, y]) => [x, y, partOf(x, y)]);
  phys.box = { x0: S.x0, x1: S.x1, hw: S.hw, y0: S.y0 + 0.04, y1: S.y1 };
  // tre cerchi lungo la vettura per gli urti tra vetture
  const r = Math.min(S.hw, (S.x1 - S.x0) / 4);
  phys.circles = [[S.x1 - r, r], [(S.x0 + S.x1) / 2, r], [S.x0 + r, r]];
}
// gomma che si può sporcare: il colore del battistrada si mescola con quello dello sporco (erba, terra, ghiaia)
// (mescolato e non moltiplicato: la texture della gomma è quasi nera)
function dirtyMat(src) {
  const m = src.clone();
  const U = m.userData.dirtU = { amt: { value: 0 }, col: { value: new THREE.Color(0.4, 0.3, 0.15) } };
  m.onBeforeCompile = sh => {
    sh.uniforms.uDirt = U.amt; sh.uniforms.uDirtCol = U.col;
    sh.fragmentShader = 'uniform float uDirt;\nuniform vec3 uDirtCol;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n  diffuseColor.rgb = mix(diffuseColor.rgb, uDirtCol, uDirt);');
  };
  m.customProgramCacheKey = () => 'dirt';
  return m;
}
function updateModel(car, phys, dt) {
  const r = car.root;
  if (car.lat && car.lat.pieces) tickPieces(car, phys, dt, race ? race.cars.find(c => c.model === car) : null);
  if (car.fitPhys !== phys) fitPhysToModel(phys, car);
  if (car.popup) {
    const up = car.isMine && popManual != null ? popManual : popAuto();
    const tgt = up ? 0 : POPUP_DOWN, pr = car.popup.rotation;
    pr.z += Math.sign(tgt - pr.z) * Math.min(Math.abs(tgt - pr.z), dt * 2.6);
  }
  // F1 2026: flap delle ali appiattiti in rettilineo (girano sul bordo d'uscita: il bordo d'attacco sale)
  if (car.xFlaps) { const o = phys.xMode || 0; for (const f of car.xFlaps) { f.cur += (o * f.max - f.cur) * Math.min(1, dt * 12 + (dt === 0 ? 1 : 0)); f.pivot.rotation.z = f.cur; } }
  // aerodinamica attiva (SRT Tomahawk): i pannelli seguono quanto sono aperti nella fisica
  if (car.aero) { const o = phys.aeroOpen || 0; for (const a of car.aero) { a.cur += (o * a.max - a.cur) * Math.min(1, dt * 10 + (dt === 0 ? 1 : 0)); if (a.kind === 'SD') a.pivot.rotation.y = a.side * a.cur; else a.pivot.rotation.z = -a.cur; } }
  r.position.set(phys.x, phys.y, phys.z);
  r.rotation.set(0, -phys.yaw, 0);
  // vibrazione dei cordoli (visiva)
  const vib = phys.kerbVibe * 0.006;
  // la carrozzeria è ingrandita: si rialza perché le ruote tocchino l'asfalto
  const S = car.scale || 1;
  car.body.position.y = (GEOM.cgHeight + 0.02) * S - GEOM.cgHeight + (Math.random() - 0.5) * vib;
  // la carrozzeria si abbassa davanti nelle frenate forti e si siede dietro in accelerazione (come si vede in TV):
  // molla smorzata sulle forze G, così in staccata il muso "picchia" e poi si assesta
  if (dt > 0 && !phys.spec.moto) {
    // (solo frenate vere: sotto ~0,5 g quasi niente; la carrozzeria segue la forza media degli ultimi istanti,
    //  così un tocco di freno non la fa "picchiare", e l'inclinazione massima resta di circa 1,2°)
    const vs0 = car.visPitch || (car.visPitch = { p: 0, v: 0, g: 0 });
    if (vs0.g == null) vs0.g = 0;
    vs0.g += ((phys.gLong || 0) - vs0.g) * Math.min(1, dt * 3);
    const gl = Math.max(-2.2, Math.min(1.0, vs0.g)), glE = gl < 0 ? Math.min(0, gl + 0.45) : Math.max(0, gl - 0.3);
    const tgt = glE * (gl < 0 ? 0.012 : 0.007);
    const vs = car.visPitch || (car.visPitch = { p: 0, v: 0 });
    // (a piccoli passi: stabile anche se il telefono va a scatti)
    for (let k = 0, n = Math.min(40, Math.ceil(Math.min(dt, 0.25) / 0.006)), h = Math.min(dt, 0.25) / n; k < n; k++) { vs.v += ((tgt - vs.p) * 70 - vs.v * 15) * h; vs.p += vs.v * h; }
    vs.p = Math.max(-0.025, Math.min(0.015, vs.p)); if (!Number.isFinite(vs.p)) { vs.p = 0; vs.v = 0; }
  }
  const vp = car.visPitch ? car.visPitch.p : 0;
  car.body.rotation.set(phys.roll + (Math.random() - 0.5) * vib * 0.6, 0, phys.pitch + vp, 'YZX');
  // in volo o mentre si ribalta: orientamento 3D completo dalla fisica libera
  const tq = phys.tumble && phys.tumble.q;
  if (tq) { r.quaternion.set(tq[0], tq[1], tq[2], tq[3]); car.body.rotation.set(0, 0, 0); }
  car.wheels.forEach((w, i) => {
    const pw = phys.wheels[i];
    if (w.pivot.userData.detached) return;
    // posizione verticale della ruota segue il terreno (escursione sospensione)
    const travel = Math.max(-0.06, Math.min(0.08, pw.comp - 0.013));
    const flat = phys.damage.puncture[i];
    w.pivot.position.y = w.baseY + (travel - 0.05 * flat) / S;
    w.pivot.scale.y = 1 - 0.14 * flat;
    // ruota storta: inclinata (campanatura), girata (convergenza, dal lato della fisica), spinta via dall'urto e,
    // se il cerchio è piegato, che "balla" mentre gira
    const dm = phys.damage.susp[i], bs = (phys.damage.bend && phys.damage.bend[i]) || (i % 2 === 0 ? -1 : 1);
    const wob = dm > 0.25 ? dm * 0.05 : 0;
    w.pivot.rotation.set(w.side * dm * 0.42 + Math.sin(w.angle) * wob, -(i < 2 ? phys.steer : 0) - bs * dm * 0.26 + Math.cos(w.angle) * wob * 0.7, 0, 'YXZ');
    if (w.baseX == null) { w.baseX = w.pivot.position.x; w.baseZ = w.pivot.position.z; }
    const ps = w.push && phys.damage.susp[i] > 0 ? w.push : null;
    w.pivot.position.x = w.baseX + (ps ? ps[0] / S : 0); w.pivot.position.z = w.baseZ + (ps ? ps[1] / S : 0);
    w.angle -= pw.spin / GEOM.wheelR * dt;
    // gomma sporca: il battistrada prende il colore di erba, terra o ghiaia e torna nero piano piano
    const dirt = pw.dirt || 0;
    if (dirt > 0.01 || w.dirtShown > 0.01) {
      if (!w.tyreMats) { w.tyreMats = []; w.spin.traverse(o => { if (o.isMesh && o.userData.tyre && o.material) { o.material = dirtyMat(o.material); w.tyreMats.push(o.material); } }); }
      const dc = pw.dirtCol || [0.36, 0.27, 0.15], a = Math.min(0.62, dirt * 0.7);
      for (const m of w.tyreMats) { const U = m.userData.dirtU; U.amt.value = a; U.col.value.setRGB(dc[0], dc[1], dc[2]); }
      w.dirtShown = dirt;
    }
    w.spin.rotation.z = w.angle;
    if (w.blur) {
      // da circa 50 km/h i raggi non si vedono più: disco sfocato
      const k = Math.max(0, Math.min(1, (Math.abs(pw.spin) - 9) / 14));
      w.blur.visible = k > 0.02;
      w.blur.material.opacity = k * 0.92;
    }
  });
  if (car.moto) {
    const mo = car.moto, L = phys.lean || 0, k = Math.max(-1, Math.min(1, L / 1.08)), e = Math.min(1, dt * 6);
    mo.lean.rotation.x = L;
    // (impennata: poca, solo a gas pieno e con la moto dritta; in piega l'elettronica la tiene giù)
    const up = Math.max(0, 1 - Math.abs(L) / 0.3) * (phys.throttleOut > 0.85 ? 1 : 0);
    mo.wh.rotation.z += ((phys.wheelie || 0) * 0.14 * up - mo.wh.rotation.z) * Math.min(1, dt * 3);
    mo.stop.rotation.z += (-(phys.stoppie || 0) * 0.18 - mo.stop.rotation.z) * e;
    // il pilota si sposta verso l'interno della curva (ginocchio a terra); in rettilineo resta in carena
    const fall = phys.crashT > 0;
    mo.rider.position.z += ((fall ? 0 : k * 0.17) - mo.rider.position.z) * Math.min(1, dt * 5);
    mo.rider.rotation.x = fall ? 0 : k * 0.2;
    mo.rider.position.y += ((fall ? -0.25 : 0) - mo.rider.position.y) * e;
    if (car.isMine) car.helmet.forEach(h => { h.visible = camMode !== 3; });     // (a bordo: la visuale è dal casco)
  }
  // flap dell'ala posteriore danneggiato
  const f = car.rearWing.userData.flap;
  if (f && !car.merged) f.rotation.z = phys.damage.rw * 0.6;
  // metà ala danneggiata: pende verso terra e, rotta a metà, sbatte col vento prima di staccarsi
  car.fwHalves.forEach((h, k) => { if (h.userData.detached) return; const dmg = k === 0 ? phys.damage.fwL : phys.damage.fwR;
    const flap = dmg > 0.3 ? Math.sin(performance.now() * 0.001 * (18 + phys.speed * 0.6) + k * 2) * Math.min(1, phys.speed / 30) * 0.035 * dmg : 0;
    h.rotation.x = (k === 0 ? -1 : 1) * (dmg * 0.12 + flap); });
}

function updateGhost() {
  const show = gameType === 'trial' && !quali && settings.ghost && gbest && gbest.ghost && lap && lap.active && mode !== 'menu';
  ghostCar.root.visible = !!show;
  if (!show) return;
  const g = gbest.ghost, t = (simTime - lap.start) / 0.05;
  const i = Math.floor(t), f = t - i;
  const n = g.length / 7;
  if (i >= n - 1) { ghostCar.root.visible = false; return; }
  const a = i * 7, b = (i + 1) * 7;
  const L = k => g[a + k] + (g[b + k] - g[a + k]) * f;
  ghostCar.root.position.set(L(0), L(1), L(2));
  ghostCar.root.rotation.set(0, -lerpAngle(g[a + 3], g[b + 3], f), 0);
  ghostCar.body.rotation.set(L(5), 0, L(4), 'YZX');
  const steer = L(6);
  ghostCar.wheels.forEach((w, k) => { w.pivot.rotation.y = k < 2 ? -steer : 0; });
  // nascondi il fantasma quando è troppo vicino alla telecamera
  const d = camera.position.distanceTo(ghostCar.root.position);
  ghostCar.root.visible = d > 4;
}

// ---------------------------------------------------------------- effetti per frame
function updateEffects(dt) {
  const cy = Math.cos(phys.yaw), sy = Math.sin(phys.yaw);
  if (!phys.inPit) phys.wheels.forEach((w, i) => {
    const wx = phys.x + cy * w.x - sy * w.y, wz = phys.z + sy * w.x + cy * w.y;
    const gy = w.ground + 0.03;
    const t = w.sf.type;
    if (w.fz <= 0) { skids.add(i, wx, gy, wz, 0); return; }
    if (t === SURF.ROAD || t === SURF.KERB) {
      skids.add(i, wx, gy, wz, w.slide);
      if (w.slide > 0.6 && phys.speed > 4 && Math.random() < w.slide * dt * 14) {
        particles.emit(wx, gy + 0.2, wz, { color: [0.85, 0.85, 0.87], size: 0.7, grow: 2.5, life: 1.1, alpha: 0.22 * w.slide, vx: phys.vx * 0.3, vy: 0.6, vz: phys.vz * 0.3, drag: 2 });
      }
      // gomma bloccata o in derapata: nuvola di fumo bianco-azzurro più densa e lunga
      if ((w.lock || w.slide > 0.8 || (w.spinning && phys.speed > 12)) && phys.speed > 6 && Math.random() < dt * 14) {
        const k = w.lock ? 1 : w.slide;
        particles.emit(wx, gy + 0.15, wz, { color: [0.9, 0.91, 0.94], size: 0.6, grow: 3.5, life: 1.8, alpha: 0.3 * k, vx: phys.vx * 0.15 + (Math.random() - 0.5) * 1.5, vy: 0.9, vz: phys.vz * 0.15 + (Math.random() - 0.5) * 1.5, drag: 1.4 });
      }
    } else {
      skids.add(i, wx, gy, wz, Math.min(1, phys.speed / 15), false);
      if (phys.speed > 5 && Math.random() < dt * 30) {
        const col = t === SURF.MUD ? [0.32, 0.24, 0.16] : t === SURF.DIRT ? [0.6, 0.5, 0.36] : t === SURF.GRAVEL ? [0.8, 0.72, 0.52] : [0.35, 0.55, 0.25];
        particles.emit(wx, gy + 0.1, wz, { color: col, size: 0.25, life: 0.8, alpha: 0.9, vx: phys.vx * 0.4 + (Math.random() - 0.5) * 2, vy: 2 + Math.random() * 3, vz: phys.vz * 0.4 + (Math.random() - 0.5) * 2, grav: 9.8, drag: 0.5 });
        if (t === SURF.GRAVEL) particles.emit(wx, gy + 0.3, wz, { color: [0.82, 0.74, 0.58], size: 1.2, grow: 3, life: 1.5, alpha: 0.3, vy: 0.5, drag: 1 });
      }
      if (t === SURF.MUD) {
        // ruota che pattina nel fango: zolle sparate all'indietro
        if (w.spinning && Math.random() < dt * 40) {
          const k = 4 + Math.random() * 4;
          particles.emit(wx - cy * 0.5, gy + 0.2, wz - sy * 0.5, { color: [0.27 + Math.random() * 0.06, 0.2, 0.13], size: 0.18 + Math.random() * 0.15, life: 0.9, alpha: 1, vx: phys.vx * 0.3 - cy * k + (Math.random() - 0.5) * 2, vy: 2.5 + Math.random() * 3, vz: phys.vz * 0.3 - sy * k + (Math.random() - 0.5) * 2, grav: 9.8, drag: 0.4 });
        }
        // pozzanghera: schizzi d'acqua torbida ai lati, più alti quanto più si va forte
        if (w.sf.puddle && phys.speed > 3 && Math.random() < dt * (20 + phys.speed * 3)) {
          const sd = (i % 2 ? 1 : -1), k = Math.min(1, phys.speed / 20), lx = -sy * sd, lz = cy * sd;
          particles.emit(wx, gy + 0.1, wz, { color: [0.45, 0.38, 0.3], size: 0.3 + k * 0.4, grow: 1.5, life: 0.7 + k * 0.5, alpha: 0.65, vx: phys.vx * 0.5 + lx * (1.5 + k * 4) + (Math.random() - 0.5), vy: 1.5 + k * 3.5 * Math.random(), vz: phys.vz * 0.5 + lz * (1.5 + k * 4) + (Math.random() - 0.5), grav: 9.8, drag: 0.8 });
        }
      }
    }
  });
  // fumo dal motore danneggiato
  const eng = phys.damage.engine;
  if (eng > 0.3 && Math.random() < dt * 40 * eng) {
    const x = phys.x - cy * 2.2, z = phys.z - sy * 2.2;
    const dark = 0.25 + (1 - eng) * 0.4;
    particles.emit(x, phys.y + 0.5, z, { color: [dark, dark, dark], size: 0.8, grow: 3, life: 2, alpha: 0.45, vx: phys.vx * 0.5, vy: 1.5, vz: phys.vz * 0.5, drag: 1 });
  }
  sparks(phys, dt);
  brakeGlow();
  if (race) for (const c of race.cars) {
    if (c.isPlayer || c.gone || c.pit) continue;
    const p = c.phys;
    if (Math.abs(p.x - phys.x) > 250 || Math.abs(p.z - phys.z) > 250) continue;
    sparks(p, dt);
    const cy2 = Math.cos(p.yaw), sy2 = Math.sin(p.yaw);
    p.wheels.forEach((w, i) => {
      const wx = p.x + cy2 * w.x - sy2 * w.y, wz = p.z + sy2 * w.x + cy2 * w.y;
      const onRoad = w.sf.type <= SURF.KERB;
      skids.add(c.skidKey + i, wx, w.ground + 0.03, wz, w.fz > 0 ? (onRoad ? w.slide : Math.min(1, p.speed / 15)) : 0, onRoad);
      if (onRoad && w.slide > 0.7 && p.speed > 8 && Math.random() < w.slide * dt * 6) particles.emit(wx, w.ground + 0.2, wz, { color: [0.85, 0.85, 0.87], size: 0.7, grow: 2.5, life: 1, alpha: 0.2 * w.slide, vx: p.vx * 0.3, vy: 0.6, vz: p.vz * 0.3, drag: 2 });
      if (!onRoad && p.speed > 5 && Math.random() < dt * 8) particles.emit(wx, w.ground + 0.1, wz, { color: w.sf.type === SURF.GRAVEL ? [0.8, 0.72, 0.52] : [0.35, 0.55, 0.25], size: 0.25, life: 0.8, vx: p.vx * 0.4, vy: 2 + Math.random() * 3, vz: p.vz * 0.4, grav: 9.8, drag: 0.5 });
    });
    if (p.damage.engine > 0.3 && Math.random() < dt * 30 * p.damage.engine) particles.emit(p.x - cy2 * 2.2, p.y + 0.5, p.z - sy2 * 2.2, { color: [0.3, 0.3, 0.3], size: 0.8, grow: 3, life: 2, alpha: 0.45, vx: p.vx * 0.5, vy: 1.5, vz: p.vz * 0.5, drag: 1 });
  }
  if (bakuFx) {
    const cars = [{ p: phys, f1: IS_F1, key: 'me' }];
    if (race) for (const c of race.cars) {
      if (c.isPlayer || c.gone || c.pit) continue;
      if (Math.abs(c.phys.x - phys.x) > 160 || Math.abs(c.phys.z - phys.z) > 160) continue;
      cars.push({ p: c.phys, f1: IS_F1, key: c });
    }
    camera.getWorldDirection(fxDir);
    bakuFx.update(dt, {
      cars, focus: mode === 'menu' && attract && attract.shot ? attract.shot.car.phys : phys, camDir: fxDir,
      progress: race ? race.player.crossings / Math.max(1, race.laps) : 0.4,
      countdown: mode === 'countdown', finished: !!(race && race.player.finishT != null), stands: scenery.standPos,
    });
  }
  if (spray) {
    sprayFor(phys, spray, dt);
    if (race) for (const c of race.cars) {
      if (c.isPlayer || c.gone || c.pit) continue;
      const p = c.phys, dd = Math.hypot(p.x - camera.position.x, p.z - camera.position.z);
      if (dd < 260) sprayFor(p, spray, dt, dd < 90 ? 1 : 0.5);
    }
    spray.update(dt);
  }
  sprayFog(dt);
  // sporco sulle carrozzerie: cresce con i km (di più sul bagnato e quando si va sull'erba o sulla ghiaia)
  dirtTick(phys, car, dt);
  if (race) for (const c of race.cars) if (!c.isPlayer && c.model && !c.gone) dirtTick(c.phys, c.model, dt);
  engineFx(dt);
  particles.update(dt);
  glow.update(dt);
  debris.update(dt, phys.hint);
}
// F1: il fondo (pattino in titanio) tocca l'asfalto in velocità, sui dossi e sui cordoli:
// scie di scintille che restano indietro
const fxDir = new THREE.Vector3();
function sparks(p, dt) {
  if (ARC() || !(p.floorScrape > 0) || p.speed < 15) return;
  // quante scintille: dalla forza con cui il pattino struscia sull'asfalto (fisica in physics.js)
  const rate = Math.min(90, p.floorScrape / 250) * Math.min(1.5, p.speed / 60);
  let n = rate * dt * (p === phys ? 1 : 0.5);
  const cy = Math.cos(p.yaw), sy = Math.sin(p.yaw), F = p._floor;
  const at = F ? (F.pen[0] >= F.pen[1] && F.pen[0] >= F.pen[2] ? p.a * 0.55 : F.pen[2] > F.pen[1] ? -p.b * 0.8 : 0) : 0;
  while (n > 0 && (n >= 1 || Math.random() < n)) {
    n -= 1;
    const back = at - Math.random() * 0.9, lat = (Math.random() - 0.5) * 0.6;
    const x = p.x + cy * back - sy * lat, z = p.z + sy * back + cy * lat;
    const sp = 0.78 + Math.random() * 0.15, side = (Math.random() - 0.5) * 6;
    const hot = 2.6 + Math.random() * 1.4;
    glow.emit(x, p.y - p.h + 0.04, z, { color: [hot, hot * 0.55, hot * 0.18], size: 0.05 + Math.random() * 0.05, life: 0.18 + Math.random() * 0.3, alpha: 1,
      vx: p.vx * sp - sy * side, vy: 0.3 + Math.random() * 2.2, vz: p.vz * sp + cy * side, grav: 9.8, drag: 0.6 });
  }
}
// motore rotto: botto, fiammate dallo scarico/cofano, poi una scia di fumo grigio che si dirada piano piano;
// radiatore rotto (urto): sbuffi di vapore bianco. Per tutte le vetture vicino alla telecamera.
var smokeP = null;
function engineFx(dt) {
  const list = race ? race.cars.filter(c => !c.gone).map(c => c.phys) : phys ? [phys] : [];
  let any = false;
  for (const p of list) {
    const d = p.damage; if (!d) continue;
    const dead = d.failure === 'engine', steam = !dead && d.radiator > 0.6;
    if (!dead) p.engFx = null;
    if (!dead && !steam) continue;
    const dx = p.x - camera.position.x, dz = p.z - camera.position.z, dist = Math.hypot(dx, dz);
    if (dead && !p.engFx) {
      p.engFx = { t0: simTime };
      if (dist < 300 && mode !== 'menu') { sounds.engineBlow && sounds.engineBlow(Math.max(0.15, 1 - dist / 300)); if (dist < 60) camState.shake = Math.max(camState.shake || 0, 0.35); }
    }
    if (dist > 420 || p.inPit) continue;
    if (!smokeP) smokeP = new Particles(scene, QS === 'low' ? 700 : 1600, { soft: true, cap: 260 });
    any = true;
    const cy = Math.cos(p.yaw), sy = Math.sin(p.yaw), back = (IS_F1 ? -2.3 : -2.0) * (p.isMoto ? 0.4 : 1), y0 = p.y - (p.h || 0.45) + (IS_F1 ? 0.55 : 0.62);
    const at = (fw, lat) => [p.x + cy * fw - sy * lat, p.z + sy * fw + cy * lat];
    const age = dead ? simTime - p.engFx.t0 : 0, sp = p.speed;
    if (dead) {
      // prima fiammata (grossa) e piccole fiamme per qualche secondo
      if (!p.engFx.boom) {
        p.engFx.boom = true;
        for (let k = 0; k < 40; k++) { const [x, z] = at(back + Math.random() * 0.8, (Math.random() - 0.5) * 1.1); const h = 2.5 + Math.random() * 2;
          glow.emit(x, y0 + Math.random() * 0.3, z, { color: [h, h * 0.45, h * 0.1], size: 0.35 + Math.random() * 0.5, grow: 1.2, life: 0.35 + Math.random() * 0.45, alpha: 1, vx: p.vx * 0.6 + (Math.random() - 0.5) * 4, vy: 1.5 + Math.random() * 3.5, vz: p.vz * 0.6 + (Math.random() - 0.5) * 4, drag: 2 }); }
        for (let k = 0; k < 22; k++) { const [x, z] = at(back, (Math.random() - 0.5) * 1.2);
          smokeP.emit(x, y0, z, { color: [0.3, 0.3, 0.32], size: 0.8 + Math.random() * 0.6, grow: 2.2, life: 2 + Math.random() * 1.2, alpha: 0.5, vx: p.vx * 0.4 + (Math.random() - 0.5) * 3, vy: 1.5 + Math.random() * 2, vz: p.vz * 0.4 + (Math.random() - 0.5) * 3, drag: 1.2, grav: -0.3 }); }
      }
      let fl = age < 5 ? dt * 30 * (1 - age / 5) * (Math.random() < 0.7 ? 1 : 0) : 0;
      while (fl > 0 && (fl >= 1 || Math.random() < fl)) { fl -= 1; const [x, z] = at(back + Math.random() * 0.5, (Math.random() - 0.5) * 0.7); const h = 2 + Math.random() * 1.6;
        glow.emit(x, y0 + Math.random() * 0.2, z, { color: [h, h * 0.5, h * 0.12], size: 0.18 + Math.random() * 0.25, grow: 0.8, life: 0.2 + Math.random() * 0.3, alpha: 1, vx: p.vx * 0.85 + (Math.random() - 0.5), vy: 1 + Math.random() * 2, vz: p.vz * 0.85 + (Math.random() - 0.5), drag: 2.5 }); }
      // fumo: denso all'inizio, poi si dirada (da fermi sale dritto, in movimento resta dietro come una scia)
      const rate = age < 45 ? (sp > 8 ? 40 : 10) * Math.max(0.25, 1 - age / 40) : 0;
      let n = rate * dt * (QS === 'low' ? 0.5 : 1);
      while (n > 0 && (n >= 1 || Math.random() < n)) { n -= 1; const [x, z] = at(back + Math.random() * 0.6, (Math.random() - 0.5) * 0.9); const g = 0.24 + Math.random() * 0.14 + Math.min(0.2, age / 60);
        smokeP.emit(x, y0, z, { color: [g, g, g * 1.03], size: 0.4 + Math.random() * 0.4, grow: 1.1 + Math.random() * 0.9, life: 1.6 + Math.random() * 1.4, alpha: 0.42 * Math.max(0.4, 1 - age / 50), vx: p.vx * 0.35 + (Math.random() - 0.5) * 1.5, vy: 0.8 + Math.random() * 1.2, vz: p.vz * 0.35 + (Math.random() - 0.5) * 1.5, drag: 1.1, grav: -0.35 }); }
    } else {
      // vapore dal radiatore rotto: sbuffi bianchi dai lati
      let n = dt * (sp > 3 ? 16 : 9) * Math.min(1, (d.radiator - 0.6) * 3);
      while (n > 0 && (n >= 1 || Math.random() < n)) { n -= 1; const side = Math.random() < 0.5 ? -1 : 1; const [x, z] = at(-0.3 + Math.random() * 0.8, side * (IS_F1 ? 0.55 : 0.85));
        smokeP.emit(x, y0 - 0.2, z, { color: [0.9, 0.91, 0.93], size: 0.35 + Math.random() * 0.3, grow: 2, life: 0.9 + Math.random() * 0.7, alpha: 0.32, vx: p.vx * 0.5 + side * (Math.random()) * 1.5, vy: 1 + Math.random(), vz: p.vz * 0.5, drag: 1.6, grav: -0.5 }); }
    }
  }
  if (smokeP) smokeP.update(dt); void any;
}
// dischi dei freni roventi: arancio in staccata (vettura del giocatore)
function brakeGlow() {
  if (!car) return;
  if (!car.discMats) {
    car.discMats = [];
    const seen = new Map();
    car.root.traverse(o => {
      if (!o.isMesh || !o.material || !/disc/i.test(o.material.name || '')) return;
      if (!seen.has(o.material)) { const m = o.material.clone(); m.emissive = new THREE.Color(0xff4a10); m.emissiveIntensity = 0; seen.set(o.material, m); car.discMats.push(m); }
      o.material = seen.get(o.material);
    });
  }
  const k = Math.max(0, Math.min(1, (phys.brakeTemp - 520) / 420));
  for (const m of car.discMats) m.emissiveIntensity = k * k * 4;
}

// regole in regime di safety car: chi sorpassa prende una penalità di tempo
// radio: motore che scalda (in scia per troppo tempo, pance ammaccate)
var engWarnT = -99;
function engineWarn() {
  if (!race || phys.damage.failure || simTime - engWarnT < 25 || phys.arcade) return;
  if (phys.engTemp > 126) {
    engWarnT = simTime;
    const why = phys.hotAir > 0.25 ? 'Stai troppo in scia: esci dall\'aria calda o alza il piede in fondo ai rettilinei.' : (phys.damage.sideL || 0) + (phys.damage.sideR || 0) > 0.3 ? 'Le pance sono danneggiate, entra meno aria: risparmia il motore.' : 'Alza il piede prima delle frenate.';
    sounds.radio(`Il motore è a ${Math.round(phys.engTemp)} gradi, sta scaldando troppo. ${why}`);
    feed(`🌡 MOTORE ${Math.round(phys.engTemp)} °C`, 'yellow');
  }
}
// delta della safety car (tempo minimo FIA): finché non sei in fila devi andare più piano del riferimento
var scDelta = null;
function scDeltaTick(h) {
  const D = scDelta, p = race.player;
  if (!D || D.done || !sc.active || p.pit || p.finishT != null) return;
  const i = phys.prCG.i, vRef = sc.deltaV(i);
  D.ref += Math.max(0, phys.speed) * h / vRef;              // tempo minimo per la strada fatta
  D.val = (race.t - D.t0) - D.ref;                           // > 0: più lento del minimo (bene)
  // in fila (a meno di 10 lunghezze da chi ti precede o dalla safety car): il delta non conta più
  const ord = sc.order(), k = ord.indexOf(p), prevD = k > 0 ? sc.dist(ord[k - 1]) : sc.D;
  if (prevD - sc.dist(p) < 10 * CAR_LEN * 2 && !sc.mayPass(p)) { D.done = true; return; }
  if (D.val < -0.6 && !D.pen && race.t - D.t0 > 3) { D.pen = true; penalize(5, 'DELTA DELLA SAFETY CAR NON RISPETTATO'); }
  else if (D.val < 0 && simTime - D.warnT > 3) { D.warnT = simTime; feed('DELTA NEGATIVO: RALLENTA', 'red'); }
}
function scRules() {
  if (!sc.active || !race || race.player.finishT != null) { if (simTime > scBadgeUntil) scBadge(null); scPlayerIdx = -1; return; }
  const p = race.player;
  // riquadro: SC (arancione: in pista; verde: devi superarla; "IN": rientra) e il delta finché serve
  if (simTime > scBadgeUntil) {
    const D = scDelta && !scDelta.done && scDelta.val != null ? scDelta.val : null;
    scBadge(sc.mayPass(p) ? 'SC ▲' : D != null ? `SC ${D >= 0 ? '+' : ''}${D.toFixed(1)}` : sc.phase === 'out' ? 'SC' : 'SC IN', sc.mayPass(p) ? 'green' : sc.phase === 'out' ? (D != null && D < 0 ? 'pen' : 'sc') : 'scIn');
  }
  if (p.pit) { scPlayerIdx = -1; return; }
  const ord = sc.order(), idx = ord.indexOf(p);
  // chi ha la luce verde (o è doppiato e si sdoppia) può superare; anche chi entra ai box
  if (sc.mayPass(p) || phys.inPit) { scPlayerIdx = idx; return; }
  if (scPlayerIdx >= 0 && idx >= 0 && idx < scPlayerIdx && simTime - scPassT > 2) {
    const passed = ord[idx + 1];
    if (passed && passed.phys.speed > 12 && stew && !stew.give) {
      stew.give = { slots: [passed.slot], until: race.t + 12, why: 'SORPASSO IN REGIME DI SAFETY CAR' };
      feed(`SAFETY CAR: RESTITUISCI LA POSIZIONE A ${passed.name}`, 'yellow'); sounds.radio(`Hai superato ${passed.name} in regime di safety car: restituisci la posizione.`);
      scPassT = simTime;
    }
  }
  if (sc.isAhead(p) === false && (sc.phase === 'out' || sc.phase === 'in') && simTime - scPassT > 4) { penalize(10, 'HAI SUPERATO LA SAFETY CAR'); scPassT = simTime; }
  scPlayerIdx = idx;
}

// quadratino accanto a pausa/telecamera: SC (giallo lampeggiante), SC in rientro, GO, penalità
let scBadgeUntil = -1;
function scBadge(text, kind = 'sc', hold = 0) {
  const el = $('scBadge');
  if (!text) { el.classList.add('hidden'); return; }
  el.textContent = text;
  el.className = 'scBadge ' + kind;
  if (hold) scBadgeUntil = simTime + hold;
}

function penalize(sec, why, c = race.player) {
  c.penalty = (c.penalty || 0) + sec;
  if (!c.isPlayer) { feed(`PENALITÀ ${c.name}: +${sec} s · ${why.toLowerCase()}`, 'yellow'); return; }
  scBadge(`+${sec}s`, 'pen', 3);
  feed(`PENALITÀ ${sec} SECONDI · ${why}`, 'red');
  sounds.radio(`Abbiamo una penalità di ${sec} secondi: ${why.toLowerCase()}. ${race.laps - race.player.crossings > 2 ? 'La sconti alla prossima sosta, oppure viene aggiunta al tempo finale.' : 'Verrà aggiunta al tempo finale.'}`);
}

// ---------------------------------------------------------------- commissari (regolamento sportivo FIA)
// - Limiti della pista: ogni uscita con quattro ruote senza motivo cancella il giro (non vale come giro veloce).
//   Alla 3ª bandiera bianco-nera, alla 4ª penalità di 5 s, poi altri 5 s ogni 3 uscite in più.
// - Uscita con vantaggio (taglio di una chicane): se il vantaggio è piccolo conta come limiti della pista;
//   se è grande la direzione gara chiede di restituirlo (RALLENTA); se non lo restituisci: 5 s.
// - Posizione guadagnata fuori pista: va restituita subito (circa 15 s), altrimenti 5 s.
// - Collisioni: niente avvertimenti. Contatto senza conseguenze = incidente di gara; se causi tu la collisione
//   e l'altro si gira, esce o si danneggia: 5 s; se si ritira o ha danni pesanti: 10 s (vale anche per i bot).
// - Safety car: superarla 10 s; superare un altro pilota 5 s, a meno di restituire subito la posizione.
// - Le penalità a tempo si scontano alla sosta (i meccanici aspettano prima di lavorare) o si aggiungono al tempo finale.
let stew = null;
function stewReset() { stew = { strikes: 0, out: null, slow: null, give: null, inv: [], lastHit: -99 }; }
const allOff = p => p.wheels.every(w => w.sf.type === SURF.GRASS || w.sf.type === SURF.GRAVEL);
const posOf = c => race.standings().indexOf(c);
// tempo di riferimento lungo la pista (un pilota veloce sulla traiettoria): serve a misurare il vantaggio
let refCum = null;
function refTime(s0, s1) {
  if (!refCum) {
    const P = racingLine.speedProfile(SPEC_MU() * 1.0, 0.95, 120, IS_F1 ? 0.35 : 0), n = track.count;
    refCum = new Float64Array(n + 1);
    for (let i = 0; i < n; i++) refCum[i + 1] = refCum[i] + racingLine.ds[i] / Math.max(8, P[i]);
  }
  const n = track.count, L = refCum[n], st = track.step;
  const at = s => { const f = ((s % track.length) + track.length) % track.length / st, i = Math.floor(f) % n; return refCum[i] + (refCum[i + 1] - refCum[i]) * (f - Math.floor(f)); };
  let d = at(s1) - at(s0); if (d < -L / 2) d += L;
  return d;
}
const SPEC_MU = () => phys.mu * (ARC() ? 1.15 : 1);
// limiti della pista: giro cancellato; 3ª bandiera bianco-nera, 4ª 5 s, poi altri 5 s ogni 3 uscite
function trackLimits(me) {
  me.lapDel = true;
  const k = ++stew.strikes;
  if (k < 3) feed(`GIRO CANCELLATO · LIMITI DELLA PISTA ${k}`, 'yellow');
  else if (k === 3) { feed('BANDIERA BIANCO-NERA · LIMITI DELLA PISTA', 'yellow'); scBadge('B/N', 'bw', 3); sounds.radio('Bandiera bianco-nera per i limiti della pista. La prossima volta è penalità.'); }
  else if ((k - 4) % 3 === 0) penalize(5, `LIMITI DELLA PISTA (${k}ª VOLTA)`);
  else feed(`GIRO CANCELLATO · LIMITI DELLA PISTA ${k}`, 'yellow');
}
function stewContact(A, B, impact, ax, bx) {
  if (!stew || quali || impact < 2.2) return;
  if (!A.isPlayer && !B.isPlayer && !(race.online && ((A.remote && !A.ai && B.ai) || (B.remote && !B.ai && A.ai)))) return;   // online: anche i bot contro l'altro giocatore
  stew.lastHit = race.t;
  // chi ha colpito: muso contro la parte posteriore/laterale di chi è davanti, oppure chiusura laterale
  const L = track.length, ahead = (x, y) => { let g = x.phys.prCG.s - y.phys.prCG.s; if (g < -L / 2) g += L; else if (g > L / 2) g -= L; return g; };
  let atFault = null, victim = null;
  if (ax > 0.5 && bx <= 0.5 && ahead(B, A) > 0) { atFault = A; victim = B; }
  else if (bx > 0.5 && ax <= 0.5 && ahead(A, B) > 0) { atFault = B; victim = A; }
  else {
    // fianco a fianco: ha colpa chi si è spostato lateralmente verso l'altro
    const lat = c => c.phys.vx * c.phys.prCG.nx + c.phys.vz * c.phys.prCG.nz;        // velocità laterale (verso d crescente > 0)
    const side = Math.sign(B.phys.prCG.d - A.phys.prCG.d) || 1;
    const mA = lat(A) * side, mB = -lat(B) * side;                                       // > 0: si muove verso l'altro
    if (mA > 1.2 && mA > mB + 0.8) { atFault = A; victim = B; } else if (mB > 1.2 && mB > mA + 0.8) { atFault = B; victim = A; }
  }
  if (!atFault || stew.inv.some(x => x.f === atFault.slot && x.v === victim.slot)) return;
  // online: ognuno giudica solo sé stesso (e l'host i suoi bot), così una penalità non arriva due volte
  if (!atFault.isPlayer && !atFault.ai) return;
  const d = victim.phys.damage;
  stew.inv.push({ f: atFault.slot, v: victim.slot, t: race.t, pos: posOf(victim), dmg: d.fwL + d.fwR + d.rw + d.floor + Math.max(...d.susp), spun: false, off: false });
}
function stewTick(dt) {
  if (!stew || !race || quali || mode !== 'race') return;
  const me = race.player, p = phys;
  if (me.finishT != null || me.pit || dnfTimer >= 0) { stew.out = null; stew.slow = null; hudCache.slowTxt = null; return; }
  const sNow = race.progress(me);
  // --- uscite di pista ---
  const off = allOff(p);
  if (off && !stew.out && race.t > 3) stew.out = { t: race.t, s: sNow, pos: posOf(me), forced: race.t - stew.lastHit < 2.5, ahead: race.standings().slice(0, posOf(me)).map(c => c.slot) };
  else if (!off && stew.out && p.wheels.filter(w => w.sf.type !== SURF.GRASS && w.sf.type !== SURF.GRAVEL).length >= 2) {
    const o = stew.out; stew.out = null;
    const gain = refTime(o.s, sNow) - (race.t - o.t);       // tempo guadagnato fuori pista
    const now = posOf(me);
    const passed = o.forced ? [] : o.ahead.filter(sl => { const c = race.cars.find(x => x.slot === sl); return c && !c.retired && !c.pit && posOf(c) > now; });
    if (passed.length) {
      const names = passed.map(sl => race.cars.find(x => x.slot === sl).name).join(', ');
      me.lapDel = true;
      stew.give = { slots: passed, until: race.t + 15 };
      feed(`RESTITUISCI LA POSIZIONE A ${names}`, 'yellow');
      sounds.radio(`Hai guadagnato la posizione fuori pista: restituiscila a ${names}.`);
    } else if (!o.forced && gain > 0.5) {
      // vantaggio duraturo: la direzione gara chiede di restituirlo (il giro è comunque cancellato)
      me.lapDel = true;
      stew.slow = { need: gain, s: sNow, t: race.t, until: race.t + 8 };
      sounds.radio('Direzione gara: hai guadagnato tempo fuori pista. Restituisci il vantaggio.');
    } else if (!o.forced) trackLimits(me);
  }
  // --- "RALLENTA": tempo da restituire dopo un taglio ---
  if (stew.slow) {
    const S = stew.slow, lost = (race.t - S.t) - refTime(S.s, sNow), left = S.need - lost;
    if (left <= 0) { stew.slow = null; feed('TEMPO RESTITUITO · NESSUN AVVERTIMENTO', 'green'); }
    else if (race.t > S.until) { stew.slow = null; penalize(5, 'VANTAGGIO DURATURO FUORI PISTA'); }
    const txt = stew.slow ? `RALLENTA −${left.toFixed(1)} s` : null;
    if (hudCache.slowTxt !== txt) { hudCache.slowTxt = txt; const el = $('slowInfo'); el.textContent = txt || ''; el.classList.toggle('hidden', !txt); }
  } else if (hudCache.slowTxt) { hudCache.slowTxt = null; $('slowInfo').classList.add('hidden'); }
  // --- posizione da restituire (conto alla rovescia) ---
  if (stew.give) {
    const G = stew.give, now = posOf(me);
    const still = G.slots.filter(sl => { const c = race.cars.find(x => x.slot === sl); return c && !c.retired && !c.pit && posOf(c) > now; });
    if (!still.length) { stew.give = null; feed('POSIZIONE RESTITUITA · NESSUNA PENALITÀ', 'green'); }
    else if (race.t > G.until) { stew.give = null; penalize(5, G.why || 'SORPASSO FUORI PISTA, POSIZIONE NON RESTITUITA'); }
  }
  // --- contatti: decisione dopo qualche secondo ---
  for (const I of stew.inv) {
    const v = race.cars.find(x => x.slot === I.v), f = race.cars.find(x => x.slot === I.f);
    if (!v || !f) { I.done = true; continue; }
    const vp = v.phys, head = Math.abs(Math.atan2(Math.sin(vp.yaw - Math.atan2(vp.prCG.tz, vp.prCG.tx)), Math.cos(vp.yaw - Math.atan2(vp.prCG.tz, vp.prCG.tx))));
    if (head > 1.2 || Math.abs(vp.yawRate) > 2.5) I.spun = true;
    if (allOff(vp)) I.off = true;
    if (race.t - I.t < 4) continue;
    I.done = true;
    const d = vp.damage, dmg = d.fwL + d.fwR + d.rw + d.floor + Math.max(...d.susp) - I.dmg;
    // conseguenze per l'altro: si gira, esce di pista o si danneggia = 5 s; si ritira o danni pesanti = 10 s
    const hurt = I.spun || I.off || dmg > 0.35, severe = v.retired || dmg > 1.0;
    if (!hurt && !severe) continue;        // contatto senza conseguenze: incidente di gara
    const sec = severe ? 10 : 5, who = v.isPlayer ? 'TE' : v.name;
    penalize(sec, `HAI CAUSATO UNA COLLISIONE CON ${f.isPlayer ? v.name : who}`, f);
  }
  stew.inv = stew.inv.filter(I => !I.done);
}

// nome della curva in arrivo (Spa: Eau Rouge, Raidillon, Pouhon…), come la grafica delle dirette TV
const cornerUi = { last: null, t: 0, el: null };
function cornerTick(dt) {
  const C = track.cornerNames; if (!C || !C.length || mode !== 'race') return;
  if (!cornerUi.el) { cornerUi.el = document.createElement('div'); cornerUi.el.id = 'cornerName'; document.body.appendChild(cornerUi.el); }
  const L = track.length, s = phys.prCG.s;
  let next = null;
  for (const c of C) { let g = c.s - s; if (g < -L / 2) g += L; if (g > 0 && g < 140 + phys.speed * 1.2) { next = c; break; } }
  if (next && next !== cornerUi.last) { cornerUi.last = next; cornerUi.t = 2.8; cornerUi.el.textContent = next.name.toUpperCase(); cornerUi.el.classList.add('on'); }
  if (cornerUi.t > 0 && (cornerUi.t -= dt) <= 0) cornerUi.el.classList.remove('on');
}

// ---------------------------------------------------------------- bandiere nel tratto (regolamento FIA)
// - Gialla: vettura ferma, girata o lenta fuori pista più avanti. Niente sorpassi nel tratto (si restituisce la posizione).
// - Doppia gialla: vettura ferma in pista. Bisogna rallentare (alzare il piede): ammonizione, poi 5 s.
// - Blu: chi sta per essere doppiato deve lasciar passare. Bot: si spostano dalla traiettoria e alzano il piede.
//   Tu: avviso, poi ultimo avviso, poi 5 s se continui a non far passare.
// I pannelli luminosi dei commissari si accendono gialli solo nel tratto dell'incidente.
let flg = null, flagHud = null;
function flagsTick(dt) {
  if (!race || quali || mode !== 'race') { flagHud = null; return; }
  if (!flg || flg.key !== race) flg = { key: race, zones: [], blueT: 0, blueOff: 0, blueWarn: 0, said: new Set(), inZ: null, dyWarn: 0 };
  const L = track.length, scOn = !!(sc && sc.active), me = race.player;
  const wrap = g => (g < -L / 2 ? g + L : g > L / 2 ? g - L : g);
  // 1) incidenti: chi è fermo, si sta girando o è lento fuori pista (resta gialla 5 s dopo che è ripartito)
  const Z = [];
  for (const c of race.cars) {
    if (c.gone || c.pit || c.phys.inPit || c.finishT != null) { c.flagInc = 0; continue; }
    const p = c.phys;
    if (race.t > 6 && (p.speed < 7 || Math.abs(p.yawRate) > 2.2 || (allOff(p) && p.speed < 18) || c.retired)) c.flagInc = race.t;
    if (c.flagInc && race.t - c.flagInc < 5) {
      const pr = p.prCG, hw = track.samples[pr.i].hw;
      Z.push({ c, s: pr.s, x: p.x, z: p.z, dbl: Math.abs(pr.d) < hw + 0.5 && (p.speed < 7 || !!c.retired) });
    }
  }
  Z.sort((a, b) => b.dbl - a.dbl);
  flg.zones = scOn ? [] : Z.slice(0, 4);
  if (scenery.setFlagZones) scenery.setFlagZones(flg.zones.map(z => ({ x: z.x, z: z.z, r: 230, dbl: z.dbl })));
  const yellowAt = c => {
    let y = 0, by = null; const s = c.phys.prCG.s;
    for (const z of flg.zones) { if (z.c === c) continue; const g = wrap(z.s - s); if (g > -30 && g < 250 && (z.dbl ? 2 : 1) > y) { y = z.dbl ? 2 : 1; by = z.c; } }
    return { y, by };
  };
  // 2) doppiati: chi ti sta per doppiare è dietro di te in pista ma ha mezzo giro (o più) in più
  const blueFor = c => {
    if (scOn || c.pit || c.phys.inPit || c.finishT != null || c.retired) return null;
    let best = null, bg = 1e9;
    for (const a of race.cars) {
      if (a === c || a.gone || a.pit || a.retired || a.finishT != null) continue;
      if (race.progress(a) - race.progress(c) < L * 0.5) continue;
      const g = wrap(c.phys.prCG.s - a.phys.prCG.s);          // > 0: a è dietro
      if (g > -4 && g < 75 && g < bg) { bg = g; best = a; }
    }
    if (!best) return null;
    return { by: best, gap: bg, near: bg < 30, side: c.phys.prCG.d >= best.phys.prCG.d ? 1 : -1 };
  };
  for (const c of race.cars) {
    if (c.gone || !c.ai || c.isPlayer) continue;
    const y = yellowAt(c).y, b = blueFor(c);
    c.ai.flag = y || b ? { y, blue: b } : null;
    // tu stai doppiando un bot: la squadra ti avvisa (una volta per vettura)
    if (b && b.by === me && !flg.said.has('lap' + c.slot)) { flg.said.add('lap' + c.slot); feed(`🟦 BANDIERA BLU A ${c.name} · TI LASCIA PASSARE`, 'yellow'); if (flg.said.size < 4) sounds.radio(`${c.name} è doppiato, ha la bandiera blu: si sposta e ti lascia passare.`); }
  }
  // 3) tu
  if (me.finishT != null || me.pit || dnfTimer >= 0) { flagHud = null; flg.inZ = null; return; }
  const Y = yellowAt(me), B = blueFor(me);
  flagHud = B ? { t: 'BANDIERA BLU', c: 'blue' } : Y.y ? { t: Y.y === 2 ? 'DOPPIA GIALLA' : 'BANDIERA GIALLA', c: 'yellow' } : null;
  // gialla: entrata nel tratto
  if (Y.y && !flg.inZ) {
    const ahead = race.cars.filter(c => c !== me && !c.gone && !c.pit && !flg.zones.some(z => z.c === c) && (() => { const g = wrap(c.phys.prCG.s - me.phys.prCG.s); return g > 0 && g < 300; })()).map(c => c.slot);
    flg.inZ = { dbl: Y.y === 2, ahead, lifted: false };
    showBanner(Y.y === 2 ? 'DOPPIA BANDIERA GIALLA · RALLENTA, PRONTO A FERMARTI' : 'BANDIERA GIALLA · NON SORPASSARE', 'yellow', 2.6, true);
    const k = 'y' + (Y.by ? Y.by.slot : '') + Y.y;
    if (!flg.said.has(k)) { flg.said.add(k); sounds.radio(Y.y === 2 ? `Doppia gialla, ${Y.by ? Y.by.name : 'una vettura'} è ferma in pista. Rallenta, rallenta!` : `Gialla, ${Y.by ? Y.by.name + ' è fuori' : 'incidente davanti'}. Niente sorpassi.`); }
  }
  if (flg.inZ) {
    const I = flg.inZ;
    if (Y.y === 2) I.dbl = true;
    if (lastCmd.throttle < 0.55 || lastCmd.brake > 0.15) I.lifted = true;
    // sorpasso nel tratto giallo: va restituito (stesso conto alla rovescia dei commissari)
    for (const sl of I.ahead.slice()) {
      const c = race.cars.find(x => x.slot === sl); if (!c) continue;
      if (wrap(c.phys.prCG.s - me.phys.prCG.s) < -3 && c.phys.speed > 10 && !c.pit && !c.phys.inPit) {
        I.ahead.splice(I.ahead.indexOf(sl), 1);
        if (stew && !stew.give && race.progress(c) > race.progress(me) - L * 0.5) {
          stew.give = { slots: [sl], until: race.t + 12, why: 'SORPASSO IN REGIME DI BANDIERA GIALLA' };
          feed(`BANDIERA GIALLA: RESTITUISCI LA POSIZIONE A ${c.name}`, 'yellow'); sounds.radio(`Hai superato ${c.name} con la bandiera gialla: restituisci la posizione, subito.`);
        }
      }
    }
    if (!Y.y) {
      if (I.dbl && !I.lifted) {
        if (flg.dyWarn++ === 0) { feed('AMMONIZIONE · NON HAI RALLENTATO CON LA DOPPIA GIALLA', 'yellow'); scBadge('AMM', 'bw', 3); sounds.radio('Direzione gara: con la doppia gialla devi rallentare. La prossima volta è penalità.'); }
        else penalize(5, 'NON HAI RALLENTATO CON LA DOPPIA BANDIERA GIALLA');
      }
      flg.inZ = null;
    }
  }
  // blu: avviso, ultimo avviso, penalità se non fai passare
  if (B) {
    flg.blueOff = 0; flg.blueT += dt;
    const k = 'b' + B.by.slot;
    if (!flg.said.has(k)) { flg.said.add(k); flg.blueT = 0; flg.blueWarn = 0; showBanner(`BANDIERA BLU · FAI PASSARE ${B.by.name}`, 'blue', 3, true); sounds.radio(`Bandiera blu, sta arrivando ${B.by.name} che ti doppia. Lascialo passare, spostati dalla traiettoria.`); }
    if (flg.blueT > 9 && flg.blueWarn === 0) { flg.blueWarn = 1; feed(`ULTIMO AVVISO · BANDIERA BLU, FAI PASSARE ${B.by.name}`, 'yellow'); sounds.radio('Ultimo avviso per la bandiera blu! Fallo passare o arriva la penalità.'); }
    if (flg.blueT > 18) { flg.blueT = 0; flg.blueWarn = 0; penalize(5, 'BANDIERE BLU IGNORATE'); }
  } else if ((flg.blueOff += dt) > 3) { flg.blueT = 0; flg.blueWarn = 0; }
}

// ---------------------------------------------------------------- telecamera
const CAMS = ['TV', 'INSEGUIMENTO', 'T-CAM', 'ABITACOLO'];
// auto: la prima visuale è "da dietro" come nei giochi di guida per telefono (vedi updateCamera)
const CS_CAR = !(IS_F1 || IS_INDY || ['mp45', 'f2002', 'f2004', 'rb8', 'w11'].includes(CAR_CLASS)) && !IS_MOTO && !IS_KART && !TRUCKS.includes(CAR_CLASS);
const camName = i => (i === 0 && CS_CAR ? 'DA DIETRO' : CAMS[i]);
const qTmp = new THREE.Quaternion(), qYaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2);
const qTcam = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.12);   // T-Cam: 7 gradi verso il basso
// pit stop come in TV: inquadratura di tre quarti dal lato della corsia mentre cambiano le gomme
function pitCamera() {
  const pit = PC() && PC().pit;
  if (!pit || (pit.phase !== 'service' && pit.phase !== 'release') || mode !== 'race') return false;
  hideCockpit();
  const P = pit.lane.pts[Math.min(pit.lane.pts.length - 1, Math.round(pit.boxP))];
  const fx = Math.cos(phys.yaw), fz = Math.sin(phys.yaw), side = -PIT.side;     // lato opposto ai garage
  camera.position.set(phys.x + fx * 6.2 + P.nx * side * 4.6, phys.y + 1.7, phys.z + fz * 6.2 + P.nz * side * 4.6);
  camera.lookAt(phys.x - fx * 0.6, phys.y + 0.2, phys.z - fz * 0.6);
  camera.fov = camera.aspect < 0.85 ? 72 : 52; camera.updateProjectionMatrix();
  camState.init = false;
  return true;
}
const camUpTmp = new THREE.Vector3();
function updateCamera(dt) {
  const portrait = camera.aspect < 0.85;
  camera.up.set(0, 1, 0);
  if (camMode !== 3 || (IS_F1 && ARC()) || mode === 'menu') hideCockpit();
  const cy = Math.cos(phys.yaw), sy = Math.sin(phys.yaw);
  car.helmet.forEach(h => h.visible = camMode !== 3);
  let baseFov = portrait ? 74 : 58;
  const ov = window.__camOverride;
  if (ov) { camera.position.set(...ov.pos); camera.lookAt(...ov.look); camera.fov = ov.fov || 60; camera.updateProjectionMatrix(); return; }
  if (pitCamera()) return;
  if (mode === 'menu') {
    const t = performance.now() / 1000 * 0.12;
    const d = portrait ? 11 : 8.5;
    camera.position.set(phys.x + Math.cos(t) * d, phys.y + 2.2, phys.z + Math.sin(t) * d);
    camera.lookAt(phys.x, phys.y + 0.3, phys.z);
    camera.fov = baseFov; camera.updateProjectionMatrix();
    return;
  }
  // auto (GT, stradali, prototipi) con la visuale da dietro di base (camMode 0): inquadratura come nei giochi di
  // guida per telefono (Countersteer), stesse proporzioni dello schermo: vettura larga ~1/6, a 2/3 dell'altezza,
  // orizzonte a 1/4 dall'alto; la visuale si inclina con la pista e mostra la vettura di traverso quando scivola
  const CSCAR = CS_CAR;
  if (camMode === 1 || (camMode === 0 && CSCAR)) {
    // inseguimento come in F1 25: bassa (circa 1,5 m) e vicina, la vettura grande in basso e la pista davanti.
    // Segue le curve con un piccolo ritardo; in accelerazione si allontana un po', in frenata si avvicina
    // (moto: più vicina, è piccola)
    // Come nel gioco F1 ufficiale la vettura riempie il basso dello schermo: angolo stretto (42°, 62° sul telefono in
    // verticale), telecamera un po' alta che guarda verso il basso (si vede il dorso, non solo il retro).
    // Distanza e altezza secondo la grandezza del mezzo: monoposto, moto, kart, camion, le altre auto
    // Auto (GT, stradali, prototipi): come nei giochi di guida per telefono (Countersteer): più indietro e con un
    // angolo più largo, la vettura piccola al centro e tanta pista davanti; la visuale si inclina con la pista
    // (Eau Rouge, sopraelevate) e la vettura si vede girare di traverso quando scivola.
    const OPEN = IS_F1 || IS_INDY || ['mp45', 'f2002', 'f2004', 'rb8', 'w11'].includes(CAR_CLASS), TRUCK = TRUCKS.includes(CAR_CLASS);
    const CS = camMode === 0 && CSCAR;
    const [d0, h0] = CS ? [7.1, 1.9] : OPEN ? [5.0, 1.62] : IS_MOTO ? [3.7, 1.5] : IS_KART ? [3.0, 1.15] : TRUCK ? [9.8, 3.7] : [5.6, 1.8];
    const dist = d0 * (portrait && !CS ? 1.16 : 1), h = h0 * (portrait && !CS ? 1.2 : 1);
    let target = phys.yaw;
    if (phys.speed > 5) {
      const vh = Math.atan2(phys.vz, phys.vx);
      const d = Math.abs(lerpAngle(0, vh - phys.yaw, 1));
      if (d < 1.4) target = lerpAngle(phys.yaw, vh, CS ? 0.55 : 0.3);
    }
    if (!camState.init) { camState.yaw = target; camState.dk = 0; camState.cy = phys.y; camState.roll = 0; camState.init = true; }
    camState.yaw = lerpAngle(camState.yaw, target, 1 - Math.exp(-dt * (camMode === 0 && CSCAR ? 4.5 : 7.5)));
    const gl = Math.max(-1, Math.min(1, (phys.gLong || 0) / 4)) * (CS ? 0.5 : 1);
    camState.dk += (gl * 0.3 - camState.dk) * (1 - Math.exp(-dt * 3.5));
    camState.cy += (phys.y - camState.cy) * (1 - Math.exp(-dt * 10));
    const dd = dist + camState.dk, ccy = Math.cos(camState.yaw), csy = Math.sin(camState.yaw);
    camera.position.set(phys.x - ccy * dd, camState.cy + h, phys.z - csy * dd);
    camera.up.set(0, 1, 0);
    if (CS) {
      // inclinazione della pista e della vettura (rollio), smorzata: l'orizzonte si piega con la strada
      // (l'alto della telecamera va verso l'alto della vettura, solo per il rollio: niente su e giù del beccheggio)
      const tq = phys.tumble && phys.tumble.q;
      const upW = camUpTmp.set(0, 1, 0);
      if (!tq && car.body) { car.body.updateWorldMatrix(true, false); upW.set(0, 1, 0).transformDirection(car.body.matrixWorld); const f = upW.x * ccy + upW.z * csy; upW.x -= f * ccy; upW.z -= f * csy; upW.normalize(); }
      const cu = camState.upV || (camState.upV = new THREE.Vector3(0, 1, 0));
      cu.lerp(upW.set(upW.x * 0.75, 1 - (1 - upW.y) * 0.75, upW.z * 0.75).normalize(), 1 - Math.exp(-dt * 5)).normalize();
      camera.up.copy(cu);
      camera.lookAt(phys.x + ccy * 10, camState.cy + 0.3, phys.z + csy * 10);
      baseFov = SPLITV ? 44 : portrait ? 62 : 40;      // (angolo più stretto: meno grandangolo, pista e vetture in proporzione)
    } else {
      camera.lookAt(phys.x + cy * 6, camState.cy + (TRUCK ? -0.6 : -0.35), phys.z + sy * 6);
      baseFov = SPLITV ? 50 : portrait ? 62 : 42;
    }
  } else if (camMode === 0) {
    // 0 = visuale TV da dietro, alta e distante (come nei giochi arcade di F1)
    const dist = (camMode === 0 ? (portrait ? 12.5 : 12) : (portrait ? 9.5 : 8)) * (IS_MOTO ? 0.6 : 1);
    const h = (camMode === 0 ? (portrait ? 8 : 7.2) : (portrait ? 4.4 : 3.2)) * (IS_MOTO ? 0.5 : 1);
    const ahead = camMode === 0 ? 3 : 4.5, lookY = camMode === 0 ? 0 : 0.7;
    // la telecamera segue la direzione del moto quando la vettura scivola
    let target = phys.yaw;
    if (phys.speed > 5) {
      const vh = Math.atan2(phys.vz, phys.vx);
      const d = Math.abs(lerpAngle(0, vh - phys.yaw, 1));
      if (d < 1.4) target = lerpAngle(phys.yaw, vh, 0.35);
    }
    if (!camState.init) { camState.yaw = target; }
    camState.yaw = lerpAngle(camState.yaw, target, 1 - Math.exp(-dt * 6));
    const want = tmpV.set(phys.x - Math.cos(camState.yaw) * dist, phys.y + h, phys.z - Math.sin(camState.yaw) * dist);
    // non scendere sotto il terreno
    if (!camState.init) { camState.pos.copy(want); camState.init = true; }
    camState.pos.x += (want.x - camState.pos.x) * (1 - Math.exp(-dt * 18));
    camState.pos.z += (want.z - camState.pos.z) * (1 - Math.exp(-dt * 18));
    camState.pos.y += (want.y - camState.pos.y) * (1 - Math.exp(-dt * 8));
    camera.position.copy(camState.pos);
    camera.up.set(0, 1, 0);
    camera.lookAt(phys.x + cy * ahead, phys.y + lookY, phys.z + sy * ahead);
  } else if (camMode === 3 && !IS_MOTO && !IS_INDY && !(IS_F1 && ARC()) && cockpitView(dt)) {
    const st = IS_F1 ? settings.seatF1 : settings.seat3;
    baseFov = window.__ckFov || (portrait ? st.fov + 22 : st.fov);
  } else {
    car.root.updateMatrixWorld(true);
    // T-Cam (F1): la telecamera obbligatoria sulla "T" in cima alla presa d'aria, sopra la testa del pilota.
    // Fissata alla vettura (sobbalza e si inclina con lei), guarda avanti e un po' in basso: halo, muso e gomme
    // GT senza abitacolo (Lamborghini, Toyota, Ford): al posto della visuale interna, telecamera sul cofano
    // (dentro la scocca vuota si vedeva solo il tetto)
    // (anche mentre l'abitacolo si sta ancora caricando: sul telefono ci mette qualche secondo)
    const hood = camMode === 3 && !IS_F1 && !CLASSIC && (car.variant || IS_HYPER) && !car.cockpit;
    // (camion: dalla cabina, all'altezza degli occhi del pilota seduto a sinistra; T-Cam sopra il tetto)
    const local = IS_KART ? (camMode === 2 ? tmpV.set(-0.75, 1.0, 0) : tmpV.set(-0.22, 0.66, 0)) : TRUCKS.includes(CAR_CLASS) ? (camMode === 2 ? tmpV.set(0.2, 2.05, 0) : tmpV.set(1.42, 1.08, -0.78)) : IS_INDY ? (camMode === 2 ? tmpV.set(-0.2, 0.86, 0) : tmpV.set(0.08, 0.62, 0)) : CLASSIC ? (camMode === 2 ? tmpV.set(CLASSIC.cam[2], CLASSIC.cam[3], 0) : tmpV.set(CLASSIC.cam[0], CLASSIC.cam[1], 0)) : IS_F1 ? (camMode === 2 ? tmpV.set(-0.05, 0.84, 0) : tmpV.set(0.05, 0.52, 0)) : (camMode === 2 ? tmpV.set(-0.6, 1.08, 0) : (hood ? tmpV.set(0.95, 0.5, 0) : tmpV.set(-0.4, 0.68, -0.26)));
    // moto: dal casco del pilota (camMode 3) o dal codone (camMode 2); la visuale piega con la moto
    const ref = IS_MOTO && car.moto ? car.moto.bike : car.body;
    if (IS_MOTO && car.moto) local.set(camMode === 2 ? -0.95 : 0.06, camMode === 2 ? 1.25 : 1.33, 0);
    camera.position.copy(ref.localToWorld(local));
    ref.getWorldQuaternion(qTmp);
    camera.quaternion.copy(qTmp).multiply(qYaw);
    if (camMode === 2) camera.quaternion.multiply(qTcam);
    baseFov = camMode === 2 && IS_F1 ? (portrait ? 80 : 58) : (portrait ? 80 : 66);
  }
  // tremolio: cordoli, urti, velocità
  camState.shake = Math.max(0, camState.shake - dt * 2.5);
  // dossi e avvallamenti: la visuale sobbalza con le variazioni di velocità verticale
  if (dt > 0) {
    const vy = (phys.y - (camState.lastY ?? phys.y)) / dt;
    const jolt = Math.abs(vy - (camState.lastVy ?? vy));
    camState.lastY = phys.y; camState.lastVy = vy;
    if (jolt > 0.6 && jolt < 30) camState.shake = Math.min(1, camState.shake + jolt * 0.012 * (camMode === 3 ? 1.6 : 1));
  }
  // (come nei giochi di guida per telefono: niente tremolio solo per la velocità; restano cordoli, dossi e urti)
  const sh = camState.shake * 0.25 + Math.min(1.5, phys.kerbVibe) * (camMode === 3 ? 0.03 : 0.018);
  camera.position.x += (Math.random() - 0.5) * sh;
  camera.position.y += (Math.random() - 0.5) * sh;
  camera.position.z += (Math.random() - 0.5) * sh;
  // in velocità il campo visivo si allarga un po' (meno sulle telecamere fissate alla vettura)
  // campo visivo quasi fisso: la velocità si sente da come arrivano le curve, non dalla strada che "tira" (al massimo +2°)
  const fov = baseFov + Math.min(2, phys.speed * 0.02);
  camState.fov += (fov - camState.fov) * Math.min(1, dt * 3);
  camera.fov = camState.fov;
  camera.updateProjectionMatrix();
}

// ---------------------------------------------------------------- abitacolo GT (come nei simulatori)
// Visuale dagli occhi del pilota: volante che gira, led dei giri, display con marcia e tempi,
// testa che segue le forze G e guarda un filo verso la curva.
let cockpitLoading = false;
const eyeTmp = new THREE.Vector3(), qPitch = new THREE.Quaternion(), qLook = new THREE.Quaternion(), axY = new THREE.Vector3(0, 1, 0), axZ = new THREE.Vector3(0, 0, 1);
function cockpitView(dt) {
  if (!car.cockpit) {
    if (IS_R26) return false;   // R26: visuale dalla testa del pilota (abitacolo del modello)
    const ik = interiorKind(car);
    if (!hasInterior(ik)) return false;   // (Lamborghini, Toyota e Ford: abitacolo non ancora pronto)
    if (!cockpitLoading) {
      cockpitLoading = true;
      showBanner('CARICAMENTO ABITACOLO…', 'yellow', 1.5, true);
      loadInterior(ik).then(() => { attachInterior(car); $('banner').classList.add('hidden'); bannerTimer = 0; }).catch(() => { cockpitLoading = false; showBanner('ABITACOLO NON DISPONIBILE', 'red', 2, true); });
    }
    return false;
  }
  const ck = car.cockpit;
  ck.group.visible = true;
  document.body.classList.add('cockpitCam');
  ck.outerGlass.forEach(o => o.visible = false);
  // testa: le forze G la spostano un poco (frenata in avanti, curva verso l'esterno)
  const hs = ck.head || (ck.head = { x: 0, z: 0, yaw: 0 });
  hs.x += (-phys.gLong * 0.018 - hs.x) * Math.min(1, dt * 6);
  hs.z += (phys.gLat * 0.016 - hs.z) * Math.min(1, dt * 6);
  hs.yaw += (-phys.steer * 0.35 - hs.yaw) * Math.min(1, dt * 4);
  car.root.updateMatrixWorld(true);
  // posizione di guida (come iRacing: vicino al volante, occhi bassi, campo visivo stretto)
  // regolabile in gara: I/K su-giù, J/L indietro-avanti, U/O campo visivo
  const seat = IS_F1 ? settings.seatF1 || (settings.seatF1 = { x: 0, y: 0, fov: 62 }) : settings.seat3 || (settings.seat3 = { x: 0.24, y: -0.06, fov: 52 });
  const adj = (k, key, d, lo, hi) => { if (input.consume(key)) { seat[k] = Math.max(lo, Math.min(hi, +(seat[k] + d).toFixed(3))); saveSettings(); showBanner(`SEDILE  avanti ${(seat.x * 100).toFixed(0)} cm · altezza ${(seat.y * 100).toFixed(0)} cm · campo ${seat.fov}°`, 'yellow', 1.5, true); } };
  adj('y', 'KeyI', 0.01, -0.3, 0.2); adj('y', 'KeyK', -0.01, -0.3, 0.2);
  adj('x', 'KeyL', 0.01, -0.2, 0.4); adj('x', 'KeyJ', -0.01, -0.2, 0.4);
  adj('fov', 'KeyU', -2, 36, 90); adj('fov', 'KeyO', 2, 36, 90);
  eyeTmp.copy(ck.eye); eyeTmp.x += hs.x + seat.x; eyeTmp.y += seat.y; eyeTmp.z += hs.z;
  camera.position.copy(car.body.localToWorld(eyeTmp));
  car.body.getWorldQuaternion(qTmp);
  qPitch.setFromAxisAngle(axZ, window.__ckPitch ?? (IS_F1 ? -0.05 - seat.y * 0.4 : -0.03 + (-0.1 - seat.y) * 0.4));   // sguardo sulla pista davanti, un filo in basso          // sguardo un filo verso il basso, oltre il cofano
  qLook.setFromAxisAngle(axY, hs.yaw);
  camera.quaternion.copy(qTmp).multiply(qLook).multiply(qYaw).multiply(qPitch);
  // volante: circa 11 gradi di volante per grado di ruota
  ck.steer.quaternion.setFromAxisAngle(ck.axis, phys.steer * 11);
  // led dei giri: verdi, gialli, rossi, poi tutti blu (cambiata)
  const MR = phys.maxRpm, f = (phys.rpm - 0.62 * MR) / (0.35 * MR), on = Math.round(Math.max(0, Math.min(1, f)) * ck.leds.length);
  const flash = phys.rpm > 0.975 * MR && performance.now() % 160 < 80;
  const nL = ck.leds.length, g1 = Math.round(nL * 0.38), g2 = Math.round(nL * 0.75);
  ck.leds.forEach((m, i) => m.color.setHex(flash ? 0x2a6bff : i < on ? (i < g1 ? 0x22e05f : i < g2 ? (nL > 20 ? 0xff2a2a : 0xffd21a) : (nL > 20 ? 0x7b4dff : 0xff2a2a)) : 0x1a1a1a));
  // F1: file di led sul volante (bandiere): gialla con la safety car, rossa vicino al limitatore, blu alla cambiata
  if (ck.ledRows) ck.ledRows.forEach((m, i) => m.color.setHex(i === 0 ? (flash ? 0x2a6bff : 0x111111) : i === 1 ? (f > 0.92 ? 0xff2a2a : 0x111111) : (sc && sc.active ? 0xffd21a : 0x111111)));
  // braccia del pilota e specchietti
  updateArms(ck);
  renderMirrors(ck);
  // display: 10 volte al secondo
  ck.t -= dt;
  if (ck.display && ck.t <= 0) { ck.t = 0.1; drawCockpitDisplay(ck.display); }
  return true;
}
// specchietti: una ripresa larga all'indietro, dal tetto, senza la propria vettura
let mirrorRT = null, rearCam = null;
const qBack = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2), mirTmp = new THREE.Vector3(), skyTmp = new THREE.Vector3();
function renderMirrors(ck) {
  if (!ck.mirrors || !ck.mirrors.length) return;
  if (!mirrorRT) {
    const hi = HIQ;
    mirrorRT = new THREE.WebGLRenderTarget(ULTRA ? 768 : hi ? 600 : 400, ULTRA ? 192 : hi ? 150 : 100, { samples: 0 });
    mirrorRT.texture.colorSpace = THREE.SRGBColorSpace;
    // negli specchietti basta vedere fino a 600 m (oltre c'è la nebbia): molti meno oggetti da disegnare
    rearCam = new THREE.PerspectiveCamera(19, 4, 0.3, 600);
  }
  if (ck.mirrorMat.map !== mirrorRT.texture) { ck.mirrorMat.map = mirrorRT.texture; ck.mirrorMat.needsUpdate = true; }
  // specchietto rotto: al suo posto il supporto spezzato (scuro); quello virtuale si oscura da quel lato
  const dmg = phys.damage;
  for (const m of ck.mirrors) { const sd = m.userData.side, broken = sd === 'L' ? dmg.mirrorL : sd === 'R' ? dmg.mirrorR : 0; m.material = broken ? brokenMirrorMat : ck.mirrorMat; }
  ck.mf = (ck.mf || 0) + 1;
  virtualMirror(ck);
  if (ck.mf % (perfSlow ? 3 : 2)) return;      // un fotogramma su 2 (su 3 se il dispositivo fa fatica)
  rearCam.position.copy(car.body.localToWorld(mirTmp.set(ck.eye.x - 0.25, ck.eye.y + 0.1, 0)));
  car.body.getWorldQuaternion(qTmp);
  rearCam.quaternion.copy(qTmp).multiply(qBack);
  rearCam.updateMatrixWorld();
  const vis = car.root.visible, auto = renderer.shadowMap.autoUpdate;
  car.root.visible = false; renderer.shadowMap.autoUpdate = false;
  const vmv = vMirror ? vMirror.visible : false; if (vMirror) vMirror.visible = false;   // mai lo specchietto dentro sé stesso
  if (tufts) tufts.visible = false;            // l'erba 3D negli specchietti non si nota
  skyTmp.copy(scenery.skyMesh.position); scenery.skyMesh.position.copy(rearCam.position);
  renderer.setRenderTarget(mirrorRT);
  renderer.render(scene, rearCam);
  renderer.setRenderTarget(null);
  scenery.skyMesh.position.copy(skyTmp);
  car.root.visible = vis; renderer.shadowMap.autoUpdate = auto;
  if (vMirror) vMirror.visible = vmv;
  if (tufts) tufts.visible = true;
}
// specchietto virtuale in alto al centro (come in iRacing): con il campo visivo stretto quelli
// veri restano fuori dallo schermo
let vMirror = null, vMirrorBlack = null;
const brokenMirrorMat = new THREE.MeshBasicMaterial({ color: 0x07080a });
function virtualMirror(ck) {
  if (!vMirror) {
    const g = new THREE.PlaneGeometry(1, 0.22), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, 0.8 - 0.6 * uv.getX(i));   // parte centrale, specchiata
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: mirrorRT.texture, depthTest: false, depthWrite: false, toneMapped: false }));
    const fr = new THREE.Mesh(new THREE.PlaneGeometry(1.03, 0.25), new THREE.MeshBasicMaterial({ color: 0x08090c, depthTest: false, depthWrite: false }));
    fr.position.z = -0.001; fr.renderOrder = 998; m.renderOrder = 999;
    vMirror = new THREE.Group(); vMirror.add(fr, m);
    if (!camera.parent) scene.add(camera);
    camera.add(vMirror);
  }
  vMirror.visible = settings.vMirror !== false;
  // specchietto rotto: metà dello specchietto virtuale nera (il lato sinistro della vettura si vede a sinistra)
  if (!vMirrorBlack) {
    vMirrorBlack = [-1, 1].map(sx => { const b = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.22), new THREE.MeshBasicMaterial({ color: 0x07080a, depthTest: false, depthWrite: false })); b.position.set(sx * 0.25, 0, 0.001); b.renderOrder = 1000; vMirror.add(b); return b; });
  }
  vMirrorBlack[0].visible = !!phys.damage.mirrorL; vMirrorBlack[1].visible = !!phys.damage.mirrorR;
  // in alto al centro, largo un terzo dello schermo
  const d = 0.5, hh = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * d, hw = hh * camera.aspect;
  const w = Math.min(hw * 0.62, hh * 2.2);
  vMirror.scale.setScalar(w);
  vMirror.position.set(0, hh - w * 0.16 - hh * 0.07, -d);
}
function drawCockpitDisplay(D) {
  if (D.f1) return drawF1Display(D);
  const g = D.ctx, W = D.cv.width, H = D.cv.height;
  g.fillStyle = '#05070b'; g.fillRect(0, 0, W, H);
  const gear = phys.gear === -1 ? 'R' : phys.speed < 0.5 && phys.throttleOut < 0.05 ? 'N' : String(phys.gear);
  const kmh = Math.round(phys.speed * 3.6);
  // barra dei giri
  const rf = Math.max(0, Math.min(1, phys.rpm / phys.maxRpm));
  g.fillStyle = '#1b2230'; g.fillRect(16, 12, W - 32, 18);
  g.fillStyle = rf > 0.95 ? '#2a6bff' : rf > 0.85 ? '#ff3b30' : rf > 0.7 ? '#ffd21a' : '#2ee06f'; g.fillRect(16, 12, (W - 32) * rf, 18);
  // marcia al centro
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#ffffff'; g.font = '900 130px Titillium Web, Arial'; g.fillText(gear, W / 2, H / 2 + 14);
  // velocità e giri a sinistra
  g.textAlign = 'left'; g.font = '700 54px Titillium Web, Arial'; g.fillStyle = '#e9edf3'; g.fillText(String(kmh), 20, 88);
  g.font = '700 20px Titillium Web, Arial'; g.fillStyle = '#8a93a3'; g.fillText('KM/H', 22, 124);
  g.font = '700 26px Titillium Web, Arial'; g.fillStyle = '#e9edf3'; g.fillText(String(Math.round(phys.rpm / 10) * 10), 20, 168);
  g.font = '700 20px Titillium Web, Arial'; g.fillStyle = '#8a93a3'; g.fillText('RPM', 22, 196);
  // a destra: posizione, giro, tempo e delta
  g.textAlign = 'right';
  const lt = $('lbTime').textContent, pos = $('lbPos').textContent;
  g.font = '700 22px Titillium Web, Arial'; g.fillStyle = '#8a93a3'; g.fillText(race ? 'POS ' + pos : pos, W - 20, 64);
  g.font = '700 40px Titillium Web, Arial'; g.fillStyle = '#ffffff'; g.fillText(lt, W - 20, 108);
  const dl = $('lbDelta').textContent;
  if (dl) { g.font = '700 30px Titillium Web, Arial'; g.fillStyle = dl.startsWith('+') ? '#ff3b30' : '#2ee06f'; g.fillText(dl, W - 20, 150); }
  // gomme (temperatura) in basso
  g.textAlign = 'center'; g.font = '700 18px Titillium Web, Arial';
  phys.wheels.forEach((w, i) => {
    const t = Math.round(w.temp), x = W - 130 + (i % 2) * 64, y = 190 + Math.floor(i / 2) * 30;
    g.fillStyle = t < 80 ? '#3d7bff' : t < 90 ? '#2ec4ea' : t <= 110 ? '#2ee06f' : t <= 120 ? '#ffd21a' : '#ff3b30';
    g.fillRect(x - 28, y - 12, 56, 24); g.fillStyle = '#05070b'; g.fillText(t + '°', x, y + 1);
  });
  D.tex.needsUpdate = true;
}
// display del volante F1: marcia enorme al centro, velocità, delta, tempo, batteria
function drawF1Display(D) {
  const g = D.ctx, W = D.cv.width, H = D.cv.height;
  g.fillStyle = '#020305'; g.fillRect(0, 0, W, H);
  const gear = phys.gear === -1 ? 'R' : phys.speed < 0.5 && phys.throttleOut < 0.05 ? 'N' : String(phys.gear);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#ffffff'; g.font = '900 170px Titillium Web, Arial'; g.fillText(gear, W / 2, H / 2 + 6);
  // pannelli laterali
  const box = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  box(10, 14, 150, 120, '#0d1626'); box(W - 160, 14, 150, 120, '#0d1626');
  box(10, 148, 150, 134, '#0d1626'); box(W - 160, 148, 150, 134, '#0d1626');
  g.fillStyle = '#7f8da3'; g.font = '700 22px Titillium Web, Arial';
  g.fillText('KM/H', 85, 34); g.fillText('POS', W - 85, 34); g.fillText('GIRO', 85, 168); g.fillText('DELTA', W - 85, 168);
  g.fillStyle = '#ffffff'; g.font = '800 60px Titillium Web, Arial';
  g.fillText(String(Math.round(phys.speed * 3.6)), 85, 86);
  g.fillText(race ? $('lbPos').textContent.split('/')[0].replace(/\D/g, '') || '-' : '-', W - 85, 86);
  g.font = '800 40px Titillium Web, Arial'; g.fillText($('lbTime').textContent, 85, 222);
  const dl = $('lbDelta').textContent;
  g.fillStyle = !dl ? '#ffffff' : dl.startsWith('+') ? '#ff3b30' : '#2ee06f'; g.fillText(dl || '--', W - 85, 222);
  // batteria (ERS) sotto la marcia: si scarica in accelerazione, si ricarica in frenata
  D.ers = Math.max(0, Math.min(1, (D.ers ?? 0.8) + ((input.state.brake || 0) > 0.2 ? 0.006 : phys.throttleOut > 0.9 && phys.speed > 30 ? -0.002 : 0.0005)));
  box(W / 2 - 80, H - 34, 160, 18, '#1b2230'); box(W / 2 - 80, H - 34, 160 * D.ers, 18, '#1fd1ff');
  D.tex.needsUpdate = true;
}
function hideCockpit() {
  document.body.classList.remove('cockpitCam');
  if (vMirror) vMirror.visible = false;
  if (!car || !car.cockpit) return;
  car.cockpit.group.visible = false;
  car.cockpit.outerGlass.forEach(o => o.visible = true);
}

// ---------------------------------------------------------------- replay
// Rivedi la gara: pausa, avanti/indietro, rallentatore, telecamere TV, inseguimento, elicottero,
// a bordo o libera (si gira col mouse/dito), e scegli quale vettura seguire.
var recorder = null, rp = null;
var HZ_MIN_FRAMES = 15 * 20;
const RP_SPEEDS = [0.1, 0.25, 0.5, 1, 2, 4];
const RP_CAMS = ['TV', 'INSEGUIMENTO', 'ELICOTTERO', 'A BORDO', 'LIBERA'];
const fakePhys = () => ({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, steer: 0, speed: 0, kerbVibe: 0,
  wheels: [0, 1, 2, 3].map(() => ({ comp: 0.013, spin: 0 })), damage: { puncture: [0, 0, 0, 0], susp: [0, 0, 0, 0], rw: 0, fwL: 0, fwR: 0 } });
const fmtClock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

function startReplay(rep, models, scModel, fromGarage) {
  rp = { rep, models, scModel, fromGarage, t: 0, speed: 3, playing: true, cam: 0, target: 0, shot: null,
    poses: models.map(() => ({})), fp: models.map(() => fakePhys()), scPose: {}, focus: { x: 0, y: 0, z: 0 },
    orbit: { yaw: 0.8, pitch: 0.35, dist: 9 }, cam3: new THREE.Vector3(), look: new THREE.Vector3(), init: false,
    prevMode: mode, muted: sounds.muted };
  rp.target = Math.max(0, rep.info.cars.findIndex(c => c.isPlayer));
  sounds.setMuted(true);
  mode = 'replay';
  hideCockpit();
  $('results').classList.add('hidden'); $('pause').classList.add('hidden'); $('menu').classList.add('hidden');
  $('hud').classList.add('hidden'); $('lightsHud').classList.add('hidden');
  $('replayUI').classList.remove('hidden'); $('replayUI').classList.remove('min');
  document.body.classList.add('replayMode');
  for (const m of models) if (m) m.root.visible = true;
  if (car.helmet) car.helmet.forEach(h => h.visible = true);
  racingLine.update(0, 0, 'off');          // niente linea ideale nel replay
  rpUi(true);
}
function exitReplay() {
  if (!rp) return;
  $('rpFlash').classList.add('hidden');
  $('replayUI').classList.remove('flash');
  sounds.setMuted(rp.muted);
  $('replayUI').classList.add('hidden');
  document.body.classList.remove('replayMode');
  const fromGarage = rp.fromGarage, made = rp.made, fromPause = rp.fromPause;
  if (made) for (const m of made) scene.remove(m.root);
  rp = null;
  camState.init = false;
  if (fromPause) {
    // tutto com'era al momento della pausa
    for (const k of fromPause.keep) { k.m.root.position.copy(k.p); k.m.root.quaternion.copy(k.q); k.m.root.visible = k.v; }
    camera.position.copy(fromPause.camKeep.p); camera.quaternion.copy(fromPause.camKeep.q); camera.fov = fromPause.camKeep.fov; camera.updateProjectionMatrix();
    mode = 'pause';
    $('hud').classList.remove('hidden');
    $('pause').classList.remove('hidden');
    return;
  }
  if (fromGarage) { car.root.visible = true; goMenu(); return; }
  // di nuovo ai risultati della gara
  mode = 'race';
  $('hud').classList.remove('hidden');
  if (race) showResults();
}
// replay salvato (dal Garage): stessa pista e stessa categoria, altrimenti si ricarica il gioco
function startSavedReplay(packed) {
  const info = packed.info;
  if (info.track !== settings.track || info.carClass !== settings.carClass || info.driveMode !== settings.driveMode) {
    settings.track = info.track; settings.carClass = info.carClass; settings.driveMode = info.driveMode; saveSettings();
    try { sessionStorage.setItem('novaf1.next', 'replay'); } catch (e) { /* niente */ }
    location.reload();
    return;
  }
  if (garage) garage.active = false;
  clearRace();
  const made = info.cars.map(m => {
    const model = m.teamId ? makeCar({ team: teamById(m.teamId), lod: m.isPlayer ? 'hi' : 'mid' }) : makeCar(m.isPlayer ? {} : { primary: m.color, accent: m.accent, lod: 'mid' });
    scene.add(model.root); return model;
  });
  const scM = hasKind('amgsc') ? makeCar({ kind: 'amgsc', lod: 'mid' }) : makeCar({ primary: 0x16171b, accent: 0xf4f4f4, lod: 'mid', safety: true }); scM.root.visible = false; scene.add(scM.root);
  made.push(scM);
  car.root.visible = false;
  startReplay(new Replay(packed), made.slice(0, -1), scM, true);
  rp.made = made;
}
function replayFrame(dt) {
  const R = rp.rep, dur = R.duration;
  if (rp.flash) {
    // flashback: si riavvolge all'indietro (come in F1) finché non scegli il punto
    if (rp.flash.rev) { rp.playing = false; rp.t -= dt * 1.5; if (rp.t <= rp.flash.min) { rp.t = rp.flash.min; rp.flash.rev = false; } rpUi(); }
    if (rp.t < rp.flash.min) { rp.t = rp.flash.min; rp.playing = false; }
    if (rp.t > rp.flash.max) { rp.t = rp.flash.max; rp.playing = false; }
  }
  if (rp.playing) { rp.t += dt * RP_SPEEDS[rp.speed]; if (rp.t >= dur) { rp.t = dur; rp.playing = false; rpUi(); } }
  const adt = rp.playing ? dt * RP_SPEEDS[rp.speed] : 0;
  rp.models.forEach((m, k) => {
    if (!m) return;
    const P = R.pose(k, rp.t, rp.poses[k]);
    m.root.visible = P.visible;
    if (!P.visible) return;
    const f = rp.fp[k];
    f.x = P.x; f.y = P.y; f.z = P.z; f.yaw = P.yaw; f.pitch = P.pitch; f.roll = P.roll; f.steer = P.steer; f.speed = P.speed;
    f.tumble = P.q ? { q: P.q } : null;
    for (const w of f.wheels) w.spin = P.speed;
    updateModel(m, f, adt);
  });
  if (rp.scModel) {
    const S = R.sc(rp.t, rp.scPose);
    rp.scModel.root.visible = S.visible;
    if (S.visible) { rp.scModel.root.position.set(S.x, S.y, S.z); rp.scModel.root.rotation.set(0, S.yaw, 0); }
  }
  // vettura seguita (se è ritirata/sparita si passa alla prossima)
  let T = rp.poses[rp.target];
  if (!T || !T.visible) { const k = rp.poses.findIndex(p => p.visible); if (k >= 0) { rp.target = k; T = rp.poses[k]; } }
  if (T && T.visible) { rp.focus.x = T.x; rp.focus.y = T.y; rp.focus.z = T.z; replayCamera(dt, T); }
  rp.uiT = (rp.uiT || 0) - dt;
  if (rp.uiT <= 0) { rp.uiT = 0.2; rpUi(); }
  // scorciatoie: spazio pausa, A/D ±5 s, W/S vettura, C telecamera, H nascondi comandi
  if (input.consume('Space')) rpToggle();
  if (input.consume('KeyD')) rpSeek(5);
  if (input.consume('KeyA')) rpSeek(-5);
  if (input.consume('KeyW')) rpCar(1);
  if (input.consume('KeyS')) rpCar(-1);
  if (input.consume('KeyC')) rpCamNext();
  if (input.consume('KeyH')) $('replayUI').classList.toggle('min');
}
const rpTmp = new THREE.Vector3(), rpLook = new THREE.Vector3();
function replayCamera(dt, T) {
  const fx = Math.cos(T.yaw), fz = Math.sin(T.yaw), nx = -fz, nz = fx;
  const L = track.length, i = Math.floor((((T.prog % L) + L) % L) / track.step) % track.count;
  const cam = RP_CAMS[rp.cam];
  let fov = 50, snap = false;
  if (cam === 'TV') {
    // regia: tagli ogni 5-7 secondi (contati sul tempo del replay)
    const sh = rp.shot;
    if (!sh || rp.t > sh.until || rp.t < sh.from || sh.k !== rp.target) {
      const types = ['chase', 'tele', 'side', 'heli', 'front', 'tele', 'low'];
      const type = types[Math.floor(Math.random() * types.length)];
      const ns = { type, from: rp.t, until: rp.t + 5 + Math.random() * 2, side: Math.random() < 0.5 ? -1 : 1, k: rp.target };
      if (type === 'tele') {
        const j = (i + Math.round(110 / track.step)) % track.count, sm = track.samples[j];
        const off = ((ns.side > 0 ? sm.hwL : sm.hwR) ?? sm.hw) + 7;
        ns.pos = new THREE.Vector3(sm.x + sm.nx * off * ns.side, sm.y + 2.2, sm.z + sm.nz * off * ns.side);
      }
      rp.shot = ns; snap = true;
    }
    const S = rp.shot, k = rp.t - S.from;
    switch (S.type) {
      case 'chase': rpTmp.set(T.x - fx * 7.5, T.y + 1.9, T.z - fz * 7.5); rpLook.set(T.x + fx * 6, T.y + 0.6, T.z + fz * 6); fov = 55; break;
      case 'low': rpTmp.set(T.x - fx * 4.2 + nx * 1.8 * S.side, T.y + 0.45, T.z - fz * 4.2 + nz * 1.8 * S.side); rpLook.set(T.x + fx * 8, T.y + 0.4, T.z + fz * 8); fov = 62; break;
      case 'side': rpTmp.set(T.x + fx * (2 - k * 0.5) + nx * 4.2 * S.side, T.y + 0.9, T.z + fz * (2 - k * 0.5) + nz * 4.2 * S.side); rpLook.set(T.x, T.y + 0.4, T.z); fov = 48; break;
      case 'front': rpTmp.set(T.x + fx * 9 + nx * 1.5 * S.side, T.y + 1.1, T.z + fz * 9 + nz * 1.5 * S.side); rpLook.set(T.x, T.y + 0.5, T.z); fov = 45; break;
      case 'heli': { const a = k * 0.12 * S.side; rpTmp.set(T.x - fx * 20 * Math.cos(a) + nx * 20 * Math.sin(a), T.y + 14, T.z - fz * 20 * Math.cos(a) + nz * 20 * Math.sin(a)); rpLook.set(T.x + fx * 10, T.y, T.z + fz * 10); fov = 45; break; }
      default: { rpTmp.copy(S.pos); rpLook.set(T.x, T.y + 0.5, T.z); const d = rpTmp.distanceTo(rpLook); fov = Math.max(9, Math.min(45, 520 / Math.max(8, d))); snap = true; }
    }
  } else if (cam === 'INSEGUIMENTO') { rpTmp.set(T.x - fx * 8, T.y + 2.6, T.z - fz * 8); rpLook.set(T.x + fx * 5, T.y + 0.7, T.z + fz * 5); fov = 56; }
  else if (cam === 'ELICOTTERO') { rpTmp.set(T.x - fx * 26, T.y + 22, T.z - fz * 26); rpLook.set(T.x + fx * 12, T.y, T.z + fz * 12); fov = 42; }
  else if (cam === 'A BORDO') { rpTmp.set(T.x - fx * 0.7, T.y + 1.05, T.z - fz * 0.7); rpLook.set(T.x + fx * 12, T.y + 0.6, T.z + fz * 12); fov = 64; snap = true; }
  else {
    // libera: si gira attorno alla vettura trascinando, rotella o due dita per avvicinarsi
    const o = rp.orbit;
    rpTmp.set(T.x + Math.cos(o.yaw) * Math.cos(o.pitch) * o.dist, T.y + 0.6 + Math.sin(o.pitch) * o.dist, T.z + Math.sin(o.yaw) * Math.cos(o.pitch) * o.dist);
    rpLook.set(T.x, T.y + 0.5, T.z); fov = 50; snap = true;
  }
  if (snap || !rp.init) { rp.cam3.copy(rpTmp); rp.look.copy(rpLook); rp.init = true; }
  else { const a = 1 - Math.exp(-dt * 10); rp.cam3.lerp(rpTmp, a); rp.look.lerp(rpLook, 1 - Math.exp(-dt * 12)); }
  // mai sotto il terreno
  const g = track.samples[i].y;
  if (rp.cam3.y < g + 0.3) rp.cam3.y = g + 0.3;
  camera.position.copy(rp.cam3); camera.up.set(0, 1, 0); camera.lookAt(rp.look);
  camera.fov = fov; camera.updateProjectionMatrix();
}
function rpToggle() { if (rp.flash) { rp.flash.rev = false; if (rp.t >= rp.flash.max - 0.05) rp.t = rp.flash.min; } else if (rp.t >= rp.rep.duration - 0.05) rp.t = 0; rp.playing = !rp.playing; rpUi(); }
function rpSeek(d) { if (rp.flash) rp.flash.rev = false; rp.t = Math.max(0, Math.min(rp.rep.duration, rp.t + d)); rp.shot = null; rp.init = false; rpUi(); }
function rpCar(d) { const n = rp.models.length; for (let s = 1; s <= n; s++) { const k = (rp.target + d * s + n * 4) % n; if (rp.poses[k] && rp.poses[k].visible) { rp.target = k; break; } } rp.shot = null; rp.init = false; rpUi(); }
function rpCamNext() { rp.cam = (rp.cam + 1) % RP_CAMS.length; rp.shot = null; rp.init = false; rpUi(); }
function rpUi(force) {
  if (!rp) return;
  const R = rp.rep, info = R.info, c = info.cars[rp.target];
  $('rpPlay').textContent = rp.playing ? '❚❚' : '▶';
  $('rpSpeed').textContent = (RP_SPEEDS[rp.speed] < 1 ? RP_SPEEDS[rp.speed].toFixed(2).replace(/0$/, '') : RP_SPEEDS[rp.speed]) + '×';
  $('rpTime').textContent = `${fmtClock(rp.t)} / ${fmtClock(R.duration)}`;
  $('rpCam').textContent = RP_CAMS[rp.cam];
  const lo = rp.flash ? rp.flash.min : 0, hi = rp.flash ? rp.flash.max : R.duration;
  if (!rp.dragging) $('rpSlider').value = String(Math.round((rp.t - lo) / Math.max(0.001, hi - lo) * 1000));
  if (rp.flash) $('rpTime').textContent = `−${(hi - rp.t).toFixed(1)} s`;
  // posizione in gara di chi segui (dal progresso registrato)
  const P = rp.poses[rp.target];
  let pos = 1;
  if (P && P.visible) rp.poses.forEach((q, k) => { if (k !== rp.target && q.visible && q.prog > P.prog) pos++; });
  const lap = P && P.visible ? Math.min(info.laps, Math.max(1, Math.floor(P.prog / track.length) + 1)) : '-';
  $('rpCar').innerHTML = `<i style="background:#${(c.color || 0xffffff).toString(16).padStart(6, '0')}"></i>${c.isPlayer ? 'TU' : c.name}`;
  $('rpInfo').textContent = `P${pos} · GIRO ${lap}/${info.laps} · ${info.trackName || ''}`;
  void force;
}
// comandi del replay
$('rpPlay').addEventListener('click', () => rpToggle());
$('rpBack10').addEventListener('click', () => rpSeek(-10));
$('rpFwd10').addEventListener('click', () => rpSeek(10));
$('rpSlow').addEventListener('click', () => { rp.speed = Math.max(0, rp.speed - 1); rpUi(); });
$('rpFast').addEventListener('click', () => { rp.speed = Math.min(RP_SPEEDS.length - 1, rp.speed + 1); rpUi(); });
$('rpPrevCar').addEventListener('click', () => rpCar(-1));
$('rpNextCar').addEventListener('click', () => rpCar(1));
$('rpCam').addEventListener('click', () => rpCamNext());
$('rpHide').addEventListener('click', () => $('replayUI').classList.add('min'));
$('rpShow').addEventListener('click', () => $('replayUI').classList.remove('min'));
$('rpExit').addEventListener('click', () => exitReplay());
$('rpSlider').addEventListener('input', e => { if (!rp) return; rp.dragging = true; const lo = rp.flash ? rp.flash.min : 0, hi = rp.flash ? rp.flash.max : rp.rep.duration; rp.t = lo + (+e.target.value / 1000) * (hi - lo); if (rp.flash) rp.flash.rev = false; rp.shot = null; rp.init = false; });
$('rpSlider').addEventListener('change', () => { if (rp) rp.dragging = false; });
// telecamera libera: trascina per girare, rotella per avvicinarti
{
  let drag = null;
  canvas.addEventListener('pointerdown', e => { if (mode === 'replay' && rp && RP_CAMS[rp.cam] === 'LIBERA') drag = { x: e.clientX, y: e.clientY }; });
  addEventListener('pointerup', () => { drag = null; });
  addEventListener('pointermove', e => {
    if (!drag || !rp) return;
    rp.orbit.yaw -= (e.clientX - drag.x) * 0.008;
    rp.orbit.pitch = Math.max(0.05, Math.min(1.3, rp.orbit.pitch + (e.clientY - drag.y) * 0.005));
    drag = { x: e.clientX, y: e.clientY };
  });
  canvas.addEventListener('wheel', e => { if (mode === 'replay' && rp) rp.orbit.dist = Math.max(3, Math.min(60, rp.orbit.dist * (1 + e.deltaY * 0.001))); }, { passive: true });
}
// garage: rivedi l'ultimo replay salvato
$('garageReplay').addEventListener('click', async () => {
  const p = await loadReplay();
  if (!p) { $('garageReplay').textContent = 'NESSUN REPLAY SALVATO'; setTimeout(() => { $('garageReplay').textContent = '▶ ULTIMO REPLAY'; }, 2000); return; }
  startSavedReplay(p);
});

// ---------------------------------------------------------------- HUD
const ledEls = [];
for (let i = 0; i < 15; i++) { const e = document.createElement('i'); $('leds').appendChild(e); ledEls.push(e); }
let hudCache = {};
function setText(id, v) { if (hudCache[id] !== v) { hudCache[id] = v; $(id).textContent = v; } }

// colori dei settori come in F1: viola = record, verde = tuo miglior settore di questa sessione,
// giallo = più lento. Al traguardo i tre settori del giro restano accesi per qualche secondo
var sessBest = [null, null, null], secHold = null;
function secClass(k, t, valid = true) {
  const rec = bestSectors[k], sb = sessBest[k];
  const c = !valid ? 'yellow' : rec == null || t <= rec + 1e-6 ? 'purple' : sb == null || t <= sb + 1e-6 ? 'green' : 'yellow';
  if (sb == null || t < sb) sessBest[k] = t;
  return c;
}
function paintSectors(secs, cls, cur) {
  for (let k = 0; k < 3; k++) {
    const el = $('sec' + k);
    el.className = secs[k] != null ? (cls[k] || 'yellow') : (k === cur ? 'cur' : '');
  }
}
function setSectorsHud(secs, cur = 0) {
  if (secHold && simTime < secHold.until) return;
  secHold = null;
  const L0 = race && !quali ? rsec : lap;
  paintSectors(secs, (L0 && L0.secCls) || [], L0 && L0.active !== false ? cur : -1);
}
// settori anche in gara (la prova a tempo ha il suo cronometro completo)
var rsec = null;
function raceSectors(sPrev, sNow) {
  const L = track.length;
  if (sPrev > L - 80 && sNow < 80) {
    const f = (L - sPrev) / ((L - sPrev) + sNow), t = simTime - stepDT + stepDT * f;
    if (rsec && rsec.sector === 2) {
      rsec.sectors[2] = t - rsec.sectorStart;
      rsec.secCls[2] = secClass(2, rsec.sectors[2]);
      secHold = null; paintSectors(rsec.sectors, rsec.secCls, -1);
      secHold = { until: simTime + 3.5 };
    }
    rsec = { active: true, sector: 0, sectorStart: t, sectors: [null, null, null], secCls: [] };
    setSectorsHud(rsec.sectors, 0);
    return;
  }
  // primo giro: la griglia è dopo il traguardo, quindi si parte a cronometrare al via
  if (!rsec) {
    if (mode !== 'race') return;
    let sec = 0; for (let k = 1; k <= 2; k++) if (sNow >= track.sectorIdx[k] * track.step) sec = k;
    rsec = { active: true, sector: sec, sectorStart: simTime, sectors: [null, null, null], secCls: [], partial: true };
    setSectorsHud(rsec.sectors, sec);
    return;
  }
  for (let k = 1; k <= 2; k++) {
    const b = track.sectorIdx[k] * track.step;
    if (rsec.sector === k - 1 && sPrev < b && sNow >= b && sNow - sPrev < 20) {
      const t = simTime - stepDT + stepDT * (b - sPrev) / (sNow - sPrev);
      rsec.sectors[k - 1] = t - rsec.sectorStart;
      rsec.sectorStart = t; rsec.sector = k;
      // il primo settore del via è più corto (si parte dopo il traguardo): verde, ma non conta come tempo
      rsec.secCls[k - 1] = rsec.partial ? 'green' : secClass(k - 1, rsec.sectors[k - 1]);
      rsec.partial = false;
      setSectorsHud(rsec.sectors, k);
    }
  }
}

// avvisi: riquadri piccoli a destra sotto il tempo del giro (mai davanti alla pista)
function showBanner(text, color = 'yellow', time = 2, essential = false) {
  // avvisi secondari (sorpassi, contatti, cronaca...) solo se richiesti nelle impostazioni
  if (!essential && !settings.msgs) return;
  const box = $('notes');
  // lo stesso avviso già visibile si rinnova soltanto
  for (const n of box.children) if (n.dataset.t === text) { n.dataset.until = performance.now() + time * 1000; return; }
  const n = document.createElement('div');
  n.className = 'note ' + color; n.dataset.t = text; n.dataset.until = performance.now() + Math.max(1.2, time) * 1000;
  n.textContent = text;
  box.prepend(n);
  while (box.children.length > 3) box.lastChild.remove();
}
function updateNotes() {
  const now = performance.now();
  for (const n of [...$('notes').children]) if (now > +n.dataset.until && !n.classList.contains('out')) { n.classList.add('out'); setTimeout(() => n.remove(), 300); }
}

const dmgColor = v => v >= 0.999 ? '#555' : v < 0.15 ? '#2ee06f' : v < 0.45 ? '#f5c518' : v < 0.75 ? '#ff8a1c' : '#ff3b30';

function updateHud(dt) {
  updateNotes();
  const kmh = Math.round(phys.speed * 3.6);
  setText('speed', String(kmh));
  setText('gear', phys.gear === -1 ? 'R' : (phys.speed < 0.5 && phys.throttleOut < 0.05 ? 'N' : String(phys.gear)));
  // led dei giri motore
  const frac = (phys.rpm / phys.rpmK - 8500) / (12100 - 8500);
  const on = Math.max(0, Math.min(15, Math.round(frac * 15)));
  const flash = phys.rpm > 12000 * phys.rpmK && (performance.now() % 160 < 80);
  for (let i = 0; i < 15; i++) {
    const c = i < on ? (i < 5 ? 'g' : i < 10 ? 'r' : 'b') : '';
    if (ledEls[i].className !== c) ledEls[i].className = c;
  }
  $('leds').classList.toggle('flash', flash);
  // anello dei giri motore e numero
  const rf = Math.max(0, Math.min(1, phys.rpm / phys.maxRpm));
  const rk = Math.round(rf * 60);
  if (hudCache.rpmArc !== rk) { hudCache.rpmArc = rk; $('rpmArc').style.strokeDasharray = `${(rf * 198).toFixed(1)} 264`; $('rpmArc').classList.toggle('hot', rf > 0.93); }
  setText('rpmTxt', String(Math.round(phys.rpm / 10) * 10));
  setText('fdMode', race && race.player.tow > 0.25 ? 'SCIA' : settings.auto ? 'AUTO' : 'MANUALE');
  lapBoxHud();

  if (race && !quali) raceHud(dt);
  else if (lap && lap.active) {
    const t = simTime - lap.start;
    setText('lapTime', fmt(t));
    setText('lapLabel', stageRun ? `PROVA SPECIALE${lap.no > 1 ? ' · ' + lap.no + 'ª' : ''}` : `GIRO ${lap.no}`);
    if (best && best.split && lap.valid) {
      const s = phys.prCG.s, bi = Math.floor(s / 10);
      if (bi < best.split.length - 1 && bi >= 0 && s < track.length - 20) {
        const bt = best.split[bi] + (best.split[bi + 1] - best.split[bi]) * (s / 10 - bi);
        const d = t - bt;
        setText('delta', `${d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(3)}`);
        const cls = 'delta ' + (d >= 0 ? 'plus' : 'minus');
        if ($('delta').className !== cls) $('delta').className = cls;
      }
    } else setText('delta', '');
  } else {
    setText('lapTime', fmt(0));
    setText('lapLabel', mode === 'countdown' ? 'PARTENZA' : stageRun && stageRun.phase === 'done' ? 'ARRIVO · STOP' : 'GIRO DI LANCIO');
    setText('delta', '');
  }
  if (!race || quali) setText('bestTime', fmt(best && best.time));
  // danni
  const d = phys.damage;
  const map = { fwL: d.fwL, fwR: d.fwR, rw: d.rw, wFL: d.susp[0], wFR: d.susp[1], wRL: d.susp[2], wRR: d.susp[3], body: Math.max(d.engine, d.floor * 0.6, d.radiator * 0.8, d.gearbox * 0.7) };
  for (const k in map) {
    const wi = ['wFL', 'wFR', 'wRL', 'wRR'].indexOf(k);
    const c = wi >= 0 && d.punctured[wi] ? '#b04dff' : dmgColor(map[k]);
    if (hudCache['d_' + k] !== c) { hudCache['d_' + k] = c; $('d_' + k).style.fill = c; }
  }
  $('aidTc').classList.toggle('on', settings.tc);
  $('aidAbs').classList.toggle('on', settings.abs);
  setText('aidGear', settings.auto ? 'AUTO' : 'MAN');
  // gomme: temperatura (colore) e numero
  phys.wheels.forEach((w, i) => {
    if (ARC()) {
      // arcade: solo il grip rimasto (usura)
      const g = Math.round(100 * (1 - 0.1 * w.wear - 0.6 * Math.max(0, w.wear - 0.72)));
      const col = g >= 95 ? '#2ee06f' : g >= 88 ? '#f5c518' : '#ff3b30';
      const key = 'g' + g;
      if (hudCache['ty' + i] !== key) { hudCache['ty' + i] = key; const el = $('ty' + i); el.textContent = g + '%'; el.style.background = col; }
      return;
    }
    const t = Math.round(w.temp);
    const col = t < 80 ? '#3d7bff' : t < 90 ? '#2ec4ea' : t <= 110 ? '#2ee06f' : t <= 120 ? '#f5c518' : '#ff3b30';
    if (hudCache['ty' + i] !== t) { hudCache['ty' + i] = t; const el = $('ty' + i); el.textContent = t + '°'; el.style.background = col; }
  });
  // arcade: i danni diventano una barra di salute
  // integrità: percentuale e voci principali
  const hp = Math.round(100 * (1 - phys.totalDamage()));
  const hpCol = hp > 85 ? 'var(--green)' : hp > 55 ? 'var(--yellow)' : hp > 30 ? '#ff8a1c' : 'var(--red)';
  if (IS_F1 && !IS_R26) {
    // F1: l'integrità è la linea attorno al riquadro della marcia; a sinistra la batteria dell'Overtake
    if (hudCache.hp !== hp) {
      hudCache.hp = hp;
      $('gearRing').classList.remove('hidden');
      const r = $('gearHp'); r.style.strokeDasharray = `${hp} 100`; r.style.stroke = hpCol;
    }
    // a sinistra: la batteria (anello) e il Boost; "OT" verde quando c'è anche l'Overtake
    const o = race && !quali && race.otOn ? race.player.ot : null, ot = !!(o && o.energy > 0);
    const bat = phys.battery, on = !!phys.deploy;
    const xm = (phys.xMode || 0) > 0.5;
    const key = (on ? 'a' : 'n') + (ot ? 'o' + Math.ceil(o.energy) : '') + Math.round(bat * 60) + (xm ? 'x' : '');
    if (hudCache.ot !== key) {
      hudCache.ot = key;
      // grande la carica in percentuale, sotto piccolo "BATTERIA"; sopra l'Overtake quando c'è
      $('leftLbl').textContent = ot ? `OT ${Math.ceil(o.energy)}s` : on ? 'BOOST' : '';
      $('dmgPct').textContent = Math.round(bat * 100) + '%';
      // ali mobili aperte (modalità rettilineo): al posto della scritta BATTERIA
      $('otSec').textContent = xm ? '◇ ALI APERTE' : 'BATTERIA'; $('otSec').style.color = xm ? '#35d7ff' : '';
      const col = ot ? '#2ee06f' : bat > 0.25 ? '#ffd23f' : '#ff8a1c';
      $('dmgPct').style.color = on ? '#0b0b0d' : ot ? '#2ee06f' : '#fff';
      const arc = $('hpArc'); arc.style.strokeDasharray = `${(bat * 198).toFixed(1)} 264`; arc.style.stroke = col;
      $('leftDial').className = 'fdDial otDial' + (on ? ' act' + (ot ? '' : ' bst') : ot ? ' avail' : '');
    }
  } else if (hudCache.hp !== hp) {
    hudCache.hp = hp;
    const el = $('dmgPct'); el.textContent = hp + '%';
    el.style.color = hpCol;
    const arc = $('hpArc'); arc.style.strokeDasharray = `${(hp / 100 * 198).toFixed(1)} 264`; arc.style.stroke = el.style.color;
  }
  const parts = [
    ['ALI', Math.max(d.fwL, d.fwR, d.rw)], ['SOSPENSIONI', Math.max(...d.susp)], ['GOMME', Math.max(...d.puncture, d.punctured.some(Boolean) ? 1 : 0)],
    ['FONDO', d.floor], ['MOTORE', Math.max(d.engine, d.radiator * 0.8)], ['CAMBIO', d.gearbox],
    ['PANCE', Math.max(d.sideL || 0, d.sideR || 0)], ['SPECCHIETTI', Math.max(d.mirrorL || 0, d.mirrorR || 0)],
  ];
  const key = parts.map(x => Math.round(x[1] * 20)).join();
  if (hudCache.dmgList !== key) {
    hudCache.dmgList = key;
    $('dmgList').innerHTML = parts.map(([n, v]) => `<div><span>${n}</span><u><b style="width:${Math.round(100 * (1 - Math.min(1, v)))}%;background:${dmgColor(v)}"></b></u></div>`).join('');
  }
  const comp = phys.compound;
  if (hudCache.comp !== comp) { hudCache.comp = comp; const el = $('aidTyre'); el.textContent = comp; el.style.borderColor = '#' + COMPOUNDS[comp].color.toString(16).padStart(6, '0'); }
  if (PC() && PC().pit) {
    const pit = PC().pit;
    setText('pitInfo', pit.phase === 'service' ? (pit.penWait && pit.service < pit.penWait ? `PENALITÀ ${(pit.penWait - pit.service).toFixed(1)} s` : `PIT STOP ${pit.service.toFixed(1)} s`) : pit.phase === 'release' ? 'VERDE · GAS!' : 'LIMITATORE 80');
    $('pitInfo').classList.toggle('go', pit.phase === 'release');
  }
  $('pitInfo').classList.toggle('hidden', !(PC() && PC().pit));
  if (PC() && PC().pit && PC().pit.phase === 'in') {
    const pit = PC().pit;
    setText('pitCount', `PIAZZOLA TRA ${Math.max(0, (pit.boxP - pit.p) / Math.max(8, pit.v)).toFixed(0)} s`);
  } else if (PC() && PC().pit) setText('pitCount', PC().pit.phase === 'service' ? 'CAMBIO GOMME' : 'RIPARTENZA');
  if (race) race.playerPlan = pitChoice;
  // previsione del rientro e stato delle gomme montate (4 volte al secondo)
  if ((race ? race.pitLane : trialCar) && !quali && (PC().boxCall || PC().pit) && (hudCache.pitT = (hudCache.pitT || 0) - dt) <= 0) {
    hudCache.pitT = 0.25;
    const wear = phys.wheels.reduce((a, w) => a + (w.wear || 0), 0) / 4;
    let html = `<em>GOMME:</em> ${COMPOUNDS[phys.compound].name} · ${Math.round(wear * 100)}% usura`;
    if (!race && !trialCar.pit) html += `<br><em>GIRO IN CORSO:</em> non valido (giro di uscita dai box)`;
    else if (!PC().pit) {
      const R = pitRejoin();
      html += `<br><em>RIENTRO PREVISTO:</em> P${R.pos}${R.behind ? ` dietro ${R.behind.name} (+${R.gap.toFixed(1)} s)` : ''}<br><em>TEMPO PERSO:</em> ~${R.loss.toFixed(0)} s`;
    }
    if (hudCache.pitHtml !== html) { hudCache.pitHtml = html; $('pitPredict').innerHTML = html; }
  }
  $('warnEng').classList.toggle('hidden', ARC() || phys.engTemp < 120);
  $('warnBrk').classList.toggle('hidden', ARC() || phys.brakeTemp < 950);
  const tow = race && race.player.tow > 0.25;
  $('aidTow').classList.toggle('hidden', !tow);
  minimap.draw(phys, ghostCar.root.visible ? ghostCar.root.position : null, race ? race.cars.filter(c => !c.isPlayer && !c.gone) : null);
  localMap.draw(phys, race ? race.cars.filter(c => !c.isPlayer && !c.gone) : null);
}

function carStatusHtml() {
  const d = phys.damage, pc = v => Math.round(v * 100) + '%';
  const W = ['AS', 'AD', 'PS', 'PD'];
  const rows = [
    ['Ala anteriore sx / dx', `${pc(d.fwL)} / ${pc(d.fwR)}`],
    ['Ala posteriore', pc(d.rw)], ['Fondo', pc(d.floor)],
    ['Sospensioni ' + W.join(' '), d.susp.map(pc).join(' ')],
    ['Radiatore', pc(d.radiator)], ['Pance sx / dx', `${pc(d.sideL || 0)} / ${pc(d.sideR || 0)}`], ['Specchietti sx / dx', `${d.mirrorL ? 'ROTTO' : 'ok'} / ${d.mirrorR ? 'ROTTO' : 'ok'}`],
    ['Cambio', pc(d.gearbox)], ['Motore', pc(d.engine) + ` · ${Math.round(phys.engTemp)} °C${phys.hotAir > 0.2 ? ' · IN SCIA' : ''}`],
    ['Gomme °C', phys.wheels.map(w => Math.round(w.temp)).join(' ')],
    ['Interno gomme °C', phys.wheels.map(w => Math.round(w.core ?? w.temp)).join(' ')],
    ['Pressione (psi)', phys.wheels.map((w, i) => (23 * (w.press ?? 1) * (1 - d.puncture[i])).toFixed(1)).join(' ')],
    ['Graining / blistering', phys.wheels.map(w => `${Math.round((w.grain || 0) * 100)}/${Math.round((w.blister || 0) * 100)}`).join(' ')],
    ...(phys.spec.plank ? [['Pattino consumato', `${(phys.plankWear || 0).toFixed(2)} mm${(phys.plankWear || 0) > 1 ? ' · OLTRE IL LIMITE (1 mm)' : ' / 1 mm'}`]] : []),
    ['Usura gomme', phys.wheels.map(w => pc(w.wear)).join(' ')],
    ['Forature', d.punctured.some(Boolean) ? W.filter((_, i) => d.punctured[i]).join(' ') : d.leak && d.leak.some((l, i) => l && d.puncture[i] > 0.05) ? 'lenta: ' + W.filter((_, i) => d.leak[i] && d.puncture[i] > 0.05).join(' ') : 'nessuna'],
    ['Freni', Math.round(phys.brakeTemp) + ' °C'], ['Benzina', phys.fuel.toFixed(1) + ' kg'],
  ];
  return rows.map(([k, v]) => `<span>${k}</span><b>${v}</b>`).join('');
}

// colore della fascia sulla gomma in base alla mescola (rossa, gialla, bianca)
function setTyreColor(model, compound) {
  if (model && model.materials && model.materials.stripe) model.materials.stripe.color.setHex(COMPOUNDS[compound].color);
  if (model && model.materials && model.materials.sidewall) model.materials.sidewall.color.setHex(COMPOUNDS[compound].color);
}

// ---------------------------------------------------------------- box
let pitChoice = { compound: 'M', repair: false }, pitCalled = false;
// vettura del giocatore per i box: in gara quella della gara, in prova a tempo una sola vettura
var trialCar = null;
const PC = () => (race ? race.player : trialCar);
// box nella prova a tempo: imbocco della corsia, sosta, uscita (il giro in corso non vale)
function trialPit(h, sPrev) {
  const c = trialCar, L = track.length, s = phys.prCG.s, ss = s > L / 2 ? s - L : s;
  const sp = c.pitPrev ?? ss; c.pitPrev = ss;
  if (!c.pit && dnfTimer < 0) {
    const crossing = sp < PIT.entry && ss >= PIT.entry && ss - sp < 20;
    const hw = track.samples[phys.prCG.i].hw, dSide = phys.prCG.d * PIT.side;
    // senza chiamata al box non basta allargare: bisogna infilarsi davvero nella corsia
    if (ss >= PIT.entry && ss < PIT.armTo && ss - sp < 20 && dSide > hw * 0.3) c.pitArm = true;
    if (c.pitArm && (ss < PIT.entry - 5 || ss > PIT.armTo || dSide < hw * 0.1)) c.pitArm = false;
    if ((crossing && c.boxCall && dSide > -hw * 0.6) || (c.pitArm && dSide > hw + 1.6)) {
      c.boxCall = false; c.pitArm = false;
      c.pit = new PitStop(pitLane, c, { compound: pitChoice.compound, repair: pitChoice.repair });
      pitChoice = c.pit.plan;
      if (!pitCalled) sounds.radio('Ok, box box. Scegli le gomme.');
      pitCalled = false;
      if (lap.active && lap.valid) { lap.valid = false; $('invalid').classList.remove('hidden'); }
      feed('INGRESSO BOX · GIRO NON VALIDO', 'yellow');
      pitUi();
    }
  }
  if (!c.pit) return false;
  const P = c.pit, was = P.phase === 'service';
  const out = P.step(h);
  if (was && P.phase !== 'service') {
    setTyreColor(car, phys.compound);
    if (P.repaired) { debris.restore(); undent(car); }
    showBanner(`PIT STOP ${P.serviceTotal.toFixed(1)} s · ${COMPOUNDS[phys.compound].name}${P.repaired ? ' · RIPARATA' : ''}`, 'green', 3, true);
    sounds.radio('Vai, vai, vai!');
    pitUi();
  }
  timing(sPrev, phys.prCG.s);
  if (lap.active && lap.valid) { lap.valid = false; $('invalid').classList.remove('hidden'); }   // giro di uscita
  if (out) {
    c.pit = null;
    if (P.relTime != null) feed(`PARTENZA DAL BOX: ${P.relTime.toFixed(2)} s`, P.relTime < 0.6 ? 'green' : 'yellow');
    pitChoice = { compound: phys.compound, repair: false };
    setTimeout(pitUi, 0);
  }
  return true;
}
// gomme consigliate per il resto della gara
const suggestCompound = left => bestCompound(left >= 14 ? 'H' : left >= 6 ? 'M' : 'S');
// gomme di partenza: sempre adatte al meteo di oggi (slick sull'asciutto, da pioggia sul bagnato)
function startTyre() { const c = settings.raceTyre in COMPOUNDS ? settings.raceTyre : 'M'; return WET && !WX.change ? (COMPOUNDS[c].wet ? c : bestCompound()) : (COMPOUNDS[c].wet ? 'M' : c); }
const TYRES_ALL = WET ? ['S', 'M', 'H', 'I', 'W'] : ['S', 'M', 'H'];
const WX_NAMES = { dry: 'ASCIUTTO', light: 'PIOGGIA LEGGERA', heavy: 'PIOGGIA FORTE', change: 'VARIABILE' };
// tempo perso con una sosta (corsia a 80 km/h + cambio gomme) rispetto a un passaggio in pista
let pitLossC = null, lapRefC = null;
function pitLossEst() {
  if (pitLossC != null) return pitLossC;
  const L = track.length, st = track.step, n = track.count, V = racingLine.speed;
  const at = ss => Math.floor((((ss % L) + L) % L) / st) % n;
  let tTrack = 0;
  for (let ss = PIT.entry; ss < PIT.exit; ss += st) tTrack += st / Math.max(10, V[at(ss)]);
  lapRefC = 0; for (let i = 0; i < n; i++) lapRefC += st / Math.max(10, V[i]);
  const tLane = pitLane.length / PIT.speed + 3.5;       // frenata prima del limitatore e ripartenza
  return (pitLossC = Math.max(8, tLane + 2.6 - tTrack));
}
// posizione al rientro in pista se ti fermi adesso (come la previsione del menu box di F1 25)
function pitRejoin() {
  const loss = pitLossEst() + (pitChoice.repair ? phys.repairTime() : 0);
  const v = track.length / lapRefC, me = race.progress(race.player);
  let pos = 1, behind = null, gapB = 1e9;
  for (const c of race.cars) {
    if (c.isPlayer || c.gone || c.retired) continue;
    const g = (race.progress(c) - me) / v + (c.pit ? 15 : 0);     // >0: davanti di g secondi
    if (g > -loss) { pos++; const after = g + loss; if (after < gapB) { gapB = after; behind = c; } }
  }
  return { pos, loss, behind, gap: gapB };
}
// chiamata al box (tasto BOX / X): si entra al prossimo imbocco della corsia
function pitCall(on) {
  const me = PC();
  if (!me || (race && !race.pitLane) || mode !== 'race' || quali || me.pit || me.finishT != null || dnfTimer >= 0) return;
  if (on === undefined) on = !me.boxCall;
  me.boxCall = on;
  pitCalled = on;
  if (race) race.playerPlan = pitChoice;
  if (on) { sounds.radio('Box, box. Confermato, rientra in questo giro.'); feed('BOX CHIAMATO', 'yellow'); }
  else sounds.radio('Ricevuto, restiamo fuori.');
  pitUi();
}
$('pitBtn').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); pitCall(); });
$('pitCancel').addEventListener('click', () => pitCall(false));
function pitUi() {
  const me = PC();
  const can = !!(race ? race.pitLane : trialCar) && mode !== 'menu' && !quali;
  if (!can) { $('pitPanel').classList.add('hidden'); return; }
  const pit = me.pit;
  // il pannello serve solo per scegliere: dal semaforo verde in poi sparisce (non copre i comandi in uscita)
  $('pitPanel').classList.toggle('hidden', !(me.boxCall || (pit && (pit.phase === 'in' || pit.phase === 'service'))));
  $('pitBtn').classList.toggle('active', !!(pit || me.boxCall));
  $('pitCancel').classList.add('hidden');
  if (!pit) setText('pitCount', 'BOX CHIAMATO');
  document.querySelectorAll('#pitPanel [data-comp]').forEach(b => b.classList.toggle('sel', b.dataset.comp === pitChoice.compound));
  const rt = phys.repairTime();
  $('pitRepair').textContent = `RIPARA: ${pitChoice.repair ? 'SÌ' : 'NO'}${rt > 0 ? ` (+${rt.toFixed(1)} s)` : ''}`;
  $('pitRepair').classList.toggle('sel', pitChoice.repair);
  const locked = pit && pit.phase !== 'in';
  $('pitPanel').classList.toggle('locked', !!locked);
}
document.querySelectorAll('#pitPanel [data-comp]').forEach(b => b.addEventListener('click', () => pitSet(b.dataset.comp)));
$('pitRepair').addEventListener('click', () => pitSet(null, true));
function pitSet(comp, repairToggle) {
  if (PC() && PC().pit && PC().pit.phase !== 'in') return;
  if (comp) pitChoice.compound = comp;
  if (repairToggle) pitChoice.repair = !pitChoice.repair;
  pitUi();
}

const fmtGap = g => g == null ? '' : (g < 60 ? g.toFixed(1) : fmt(g));

// classifica in alto a sinistra (stile F1 25): poche righe attorno a te, distacchi rispetto a te,
// gomma montata, ritirati e safety car
function towerHud(st) {
  const pl = race.player, L = race.laps;
  setText('twLap', String(Math.min(L, pl.crossings + 1)));
  setText('twLaps', String(L));
  const lead = st[0];
  let flag = '', fc = '';
  if (sc && sc.active) {
    if (sc.phase === 'out') { flag = 'SAFETY CAR'; fc = 'yellow'; }
    else if (sc.phase === 'in') { flag = 'SAFETY CAR RIENTRA'; fc = 'amber'; }
    else { flag = 'RIPARTENZA'; fc = 'amber'; }
  } else if (flagHud && mode === 'race') { flag = flagHud.t; fc = flagHud.c; }
  else if (lead && lead.finishT != null) { flag = 'BANDIERA A SCACCHI'; fc = 'white'; }
  else if (L > 1 && lead && lead.crossings === L - 1 && mode === 'race') { flag = 'ULTIMO GIRO'; fc = 'white'; }
  if (hudCache.flag !== flag) { hudCache.flag = flag; const el = $('twFlag'); el.textContent = flag; el.className = 'twFlag ' + fc + (flag ? '' : ' hidden'); }
  // 5 righe: tu al centro (o in cima / in fondo se sei tra i primi o gli ultimi)
  const me = st.indexOf(pl), N = Math.min(5, st.length);
  const a = Math.max(0, Math.min(st.length - N, me - 2));
  let html = '';
  for (let k = a; k < a + N; k++) {
    const c = st[k];
    let g, cls = '';
    if (c.retired) { g = 'RIT'; cls = ' out'; }
    else if (c.pit) { g = 'BOX'; cls = ' pit'; }
    else if (c === pl) g = c.finishT != null ? fmt(c.finishT) : '-:--.---';
    else if (c.finishT != null && pl.finishT != null) g = (c.finishT < pl.finishT ? '-' : '+') + Math.abs(c.finishT - pl.finishT).toFixed(3);
    else {
      const ahead = race.progress(c) > race.progress(pl);
      const laps = Math.floor(Math.abs(race.progress(c) - race.progress(pl)) / track.length);
      if (laps >= 1) g = `${ahead ? '-' : '+'}${laps}G`;
      else { const gg = ahead ? race.gap(c, pl) : race.gap(pl, c); g = gg != null && race.t > 1 ? (ahead ? '-' : '+') + gg.toFixed(3) : ''; }
    }
    const col = '#' + c.color.toString(16).padStart(6, '0');
    const tc = '#' + COMPOUNDS[c.phys.compound || 'M'].color.toString(16).padStart(6, '0');
    html += `<div class="twRow${c.isPlayer ? ' me' : ''}${cls}"><span class="p">${k + 1}</span><i style="background:${col}"></i><span class="n">${c.cls ? `<b class="wc ${c.cls}">${c.cls === 'hyper' ? 'HY' : 'GT'}</b>` : ''}${c.isPlayer && !split ? 'TU' : c.name}</span><em style="border-color:${tc}"></em><span class="g">${g}</span></div>`;
  }
  if (hudCache.tower !== html) { hudCache.tower = html; $('twRows').innerHTML = html; }
}

// riquadro in alto a destra: settori, posizione e tempo del giro in corso
function lapBoxHud() {
  if (secHold && simTime >= secHold.until) { const L0 = race && !quali ? rsec : lap; if (L0) setSectorsHud(L0.sectors, L0.sector); else secHold = null; }
  for (let k = 0; k < 3; k++) { const c = $('sec' + k).className; if (hudCache['lb' + k] !== c) { hudCache['lb' + k] = c; $('lb' + k).className = c; } }
  if (race && !quali) {
    const pl = race.player, st = race.standings();
    const pos = `<b>${st.indexOf(pl) + 1}</b>/${st.length}`;
    if (hudCache.lbPos !== pos) { hudCache.lbPos = pos; $('lbPos').innerHTML = pos; }
    setText('lbTime', fmtLap(pl.finishT != null ? pl.lastLapT : race.t - pl.lapStart));
    setText('lbDelta', '');
  } else {
    const t = lap && lap.active ? simTime - lap.start : 0;
    const pos = lap && lap.active ? (quali ? 'GIRO <b>BUONO</b>' : `GIRO <b>${lap.no}</b>`) : quali && phys.inPit ? 'AI BOX' : 'GIRO DI LANCIO';
    if (hudCache.lbPos !== pos) { hudCache.lbPos = pos; $('lbPos').innerHTML = pos; }
    setText('lbTime', fmtLap(t));
    const d = $('delta');
    setText('lbDelta', d.textContent);
    const cl = d.className.replace('delta', 'lbDelta');
    if ($('lbDelta').className !== cl) $('lbDelta').className = cl;
  }
  // prove libere: sotto ai settori il record della pista con questa vettura
  const showRec = !race && !quali;
  if (hudCache.recOn !== showRec) { hudCache.recOn = showRec; $('lbRec').classList.toggle('hidden', !showRec); }
  if (showRec) setText('lbRecT', fmtLap(best && best.time));
}
// tempi come in F1: sotto il minuto solo secondi e millesimi
const fmtLap = t => t == null ? '-:--.---' : t < 60 ? Math.max(0, t).toFixed(3) : fmt(t);

function raceHud(dt) {
  const pl = race.player, L = race.laps;
  const cur = Math.min(L, pl.crossings + 1);
  setText('lapLabel', pl.finishT != null ? 'ARRIVATO' : mode === 'countdown' ? 'PARTENZA' : race.rally && pl.waiting ? `PARTI TRA ${Math.max(0, Math.ceil(pl.startT - race.t))} s` : TRACK.stage ? 'PROVA SPECIALE' : `GIRO ${cur}/${L}`);
  setText('lapTime', fmt(pl.finishT ?? race.t));
  setText('bestTime', fmt(pl.bestLap));
  setText('lastTime', fmt(pl.lastLapT));
  if (!lastLapWarned && L > 1 && pl.crossings === L - 1 && mode === 'race') { lastLapWarned = true; showBanner('ULTIMO GIRO', 'yellow', 2.5, true); sounds.radio('Ultimo giro! Dai tutto.'); }
  raceHudT -= dt;
  if (raceHudT > 0) return;
  raceHudT = 0.25;
  const st = race.standings(), pos = st.indexOf(pl);
  setText('rpPos', `P${pos + 1}/${st.length}`);
  towerHud(st);
  if (mode === 'race' && pl.finishT == null) {
    if (lastPos && pos + 1 < lastPos && simTime - lastFeed > 1) { lastFeed = simTime; showBanner(`SORPASSO! ORA SEI P${pos + 1}`, 'green', 1.6); }
  }
  lastPos = pos + 1;
  const ahead = st[pos - 1], behind = st[pos + 1];
  let html = '';
  if (ahead) { const g = race.gap(ahead, pl); html += `▲ <em>${ahead.name}</em> ${g != null && race.t > 1 ? '+' + fmtGap(g) : ''}`; }
  if (behind && !behind.retired) { const g = race.gap(pl, behind); html += `${html ? '<br>' : ''}▼ <em>${behind.name}</em> ${g != null && race.t > 1 ? '−' + fmtGap(g) : ''}`; }
  if (hudCache.rpGaps !== html) { hudCache.rpGaps = html; $('rpGaps').innerHTML = html; }
}

const POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
function fastestLap() {
  let f = null;
  for (const c of race.cars) if (c.bestLap != null && (!f || c.bestLap < f.bestLap)) f = c;
  return f;
}
function standingsHtml(full) {
  const st = race.standings(), leader = st[0], fl = full ? fastestLap() : null;
  const clsN = {};      // gara WEC: posizione nella propria categoria
  return st.map((c, i) => {
    const cp = c.cls ? (clsN[c.cls] = (clsN[c.cls] || 0) + 1) : 0;
    let t;
    if (c.retired) t = 'RITIRATO';
    else if (c.dsq) t = 'SQUALIFICATO';
    else if (race.rally && c.finishT != null) t = i === 0 ? fmt(race.elapsed(c)) : '+' + fmtGap(race.elapsed(c) - race.elapsed(leader));
    else if (race.rally && c.waiting) t = `parte tra ${Math.max(0, Math.ceil(c.startT - race.t))} s`;
    else if (race.rally) t = 'in prova · ' + fmt(race.elapsed(c));
    else if (c.finishT != null) t = i === 0 ? fmt(c.finishT) : '+' + fmtGap(c.finishT - leader.finishT);
    else {
      const lapsDown = Math.floor((race.progress(leader) - race.progress(c)) / track.length);
      t = lapsDown >= 1 ? `+${lapsDown} ${lapsDown === 1 ? 'giro' : 'giri'}` : (full ? 'in pista' : '+' + fmtGap(race.gap(leader, c)));
    }
    const col = '#' + c.color.toString(16).padStart(6, '0');
    const owe = (c.penalty || 0) - (c.penServed || 0);
    const pen = owe > 0 ? `<em class="pen">+${owe} s</em>` : '';
    const isFl = fl === c;
    const pts = full ? (c.retired || c.dsq ? 0 : (POINTS[i] || 0) + (isFl && i < 10 ? 1 : 0)) : null;
    return `<div class="r${c.isPlayer ? ' me' : ''}"><span class="p">${i + 1}</span><i style="background:${col}"></i><span>${c.cls ? `<b class="wc ${c.cls}">${c.cls === 'hyper' ? 'HY' : 'GT'} ${cp}°</b>` : ''}${c.name}${pen}</span><span>${t}</span><span class="bl${isFl ? ' fl' : ''}">${c.bestLap ? (isFl ? '⏱ ' : '') + fmt(c.bestLap) : ''}${race.pitLane ? ` · ${c.stops} ${c.stops === 1 ? 'sosta' : 'soste'}` : ''}</span>${full ? `<span class="pts">${pts ? pts + ' PT' : ''}</span>` : ''}</div>`;
  }).join('');
}

// podio: i primi tre sui gradini, la telecamera gira attorno al vincitore
let podium = null;
function showPodium() {
  const st = race.standings().filter(c => !c.retired && !c.dsq).slice(0, 3), fl = fastestLap();
  const step = (c, k) => {
    if (!c) return '<div class="pod"></div>';
    const col = '#' + c.color.toString(16).padStart(6, '0');
    const gap = race.rally ? (k === 0 ? fmt(race.elapsed(c)) : c.finishT != null ? '+' + fmtGap(race.elapsed(c) - race.elapsed(st[0])) : '')
      : k === 0 ? fmt(c.finishT) : c.finishT != null ? '+' + fmtGap(c.finishT - st[0].finishT) : '';
    return `<div class="pod p${k + 1}${c.isPlayer ? ' me' : ''}"><span class="pn">${c.isPlayer && !split ? 'TU' : c.name}</span><small>${c.team ? c.team.name : ''} ${gap}</small><div class="blk" style="--tc:${col}"><b>${k + 1}</b></div></div>`;
  };
  $('podSteps').innerHTML = step(st[1], 1) + step(st[0], 0) + step(st[2], 2);
  $('podTrack').textContent = track.name.toUpperCase();
  $('podFl').innerHTML = fl ? `⏱ GIRO PIÙ VELOCE · <b>${fl.isPlayer && !split ? 'TU' : fl.name}</b> ${fmt(fl.bestLap)}` : '';
  $('podium').classList.remove('hidden');
  $('hud').classList.add('hidden');
  podium = { car: st[0], t: 0, stage: null };
  try { podium.stage = new PodiumStage(st.map(c => c && { color: c.color, name: c.name }), track.name.toUpperCase(), NIGHT); } catch (e) { console.warn('podio 3D non disponibile', e); }
  $('podium').classList.toggle('stage', !!podium.stage);
  sounds.cheerUp && sounds.cheerUp(1);
}
function podiumCamera(dt) {
  podium.t += dt;
  const c = podium.car, m = c.isPlayer ? car : c.model, p = c.phys;
  const a = podium.t * 0.25, R = 7.5;
  camera.position.set(p.x + Math.cos(a) * R, p.y + 2.2, p.z + Math.sin(a) * R);
  camera.up.set(0, 1, 0); camera.lookAt(p.x, p.y + 0.5, p.z);
  camera.fov = 45; camera.updateProjectionMatrix();
  void m;
}
$('podNext').addEventListener('click', () => {
  $('podium').classList.add('hidden'); if (podium && podium.stage) podium.stage.dispose(); podium = null; camState.init = false;
  $('hud').classList.remove('hidden');
  showResults();
});

// verifiche tecniche dopo la gara: pattino consumato più di 1 mm = squalifica (come in F1)
function scrutineer() {
  if (!race || race.scrut) return;
  race.scrut = true;
  for (const c of race.cars) {
    if (c.finishT == null || c.retired || !c.phys.spec.plank || !((c.phys.plankWear || 0) > 1)) continue;
    c.dsq = true; c.dsqWhy = `PATTINO CONSUMATO ${c.phys.plankWear.toFixed(1)} MM`;
    feed(`🚫 SQUALIFICATO ${c.isPlayer ? 'TU' : c.name} · ${c.dsqWhy}`, 'red');
    if (c.isPlayer) sounds.radio(`Brutte notizie: squalificati alle verifiche. Il pattino è consumato di ${c.phys.plankWear.toFixed(1)} millimetri, il massimo è uno.`);
  }
}
function showResults() {
  scrutineer();
  champRecord();
  $('resChamp').classList.toggle('hidden', !race.champRec);
  $('resAgain').textContent = race && race.online ? 'SALA D\'ATTESA ›' : 'RIGIOCA';
  if (!race.podiumShown && race.standings().some(c => c.finishT != null)) { race.podiumShown = true; showPodium(); return; }
  const st = race.standings(), pos = st.indexOf(race.player) + 1, fl = fastestLap();
  $('resTitle').textContent = pos === 1 ? 'HAI VINTO!' : `${pos}° POSTO`;
  $('resSub').textContent = `${race.laps} ${race.laps === 1 ? 'GIRO' : 'GIRI'} · ${st.length} PILOTI · IA ${settings.raceStrength}${fl ? ` · GIRO PIÙ VELOCE ${fl.isPlayer && !split ? 'TU' : fl.name} ${fmt(fl.bestLap)}` : ''}`;
  $('resTable').innerHTML = standingsHtml(true);
  $('results').classList.remove('hidden');
}

// pezzo di pista attorno alla vettura, girato nel senso di marcia (in basso a sinistra, come in F1 25)
var localMap = null;
let TOWN_MAP = null;
function townMapCanvas(tr) { return TOWN_MAP || (TOWN_MAP = Minimap.prototype.townMapOld.call({ track: tr })); }
class LocalMap {
  constructor(cv, track) { this.cv = cv; this.track = track; this.ctx = cv.getContext('2d'); this.resize(); }
  resize() {
    const r = this.cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio);
    this.w = Math.max(30, r.width); this.h = Math.max(60, r.height); this.dpr = dpr;
    this.cv.width = this.w * dpr; this.cv.height = this.h * dpr;
  }
  draw(p, cars) {
    const g = this.ctx, dpr = this.dpr, W = this.w * dpr, H = this.h * dpr;
    g.clearRect(0, 0, W, H);
    const tr = this.track, S = tr.samples, n = tr.count, i0 = p.prCG.i;
    if (tr.town) {
      // città: la pianta delle vie intorno, girata nel verso di marcia (si vede più avanti che dietro)
      const B = townMapCanvas(tr), ahead = 300, behind = 90, k = H / ((ahead + behind) * B.K), oy = H * (ahead / (ahead + behind));
      g.save(); g.beginPath(); g.rect(0, 0, W, H); g.clip();
      g.translate(W / 2, oy); g.rotate(-Math.PI / 2 - p.yaw); g.scale(k, k);
      g.globalAlpha = 0.92; g.drawImage(B.c, -(p.x - B.X0) * B.K, -(p.z - B.Z0) * B.K);
      g.restore();
      g.fillStyle = '#ff8a1c'; g.strokeStyle = '#000'; g.lineWidth = 1.5 * dpr;
      const sz = 6 * dpr; g.beginPath(); g.moveTo(W / 2, oy - sz); g.lineTo(W / 2 + sz * 0.7, oy + sz * 0.7); g.lineTo(W / 2, oy + sz * 0.3); g.lineTo(W / 2 - sz * 0.7, oy + sz * 0.7); g.closePath(); g.fill(); g.stroke();
      return;
    }
    const ahead = 420, behind = 110, sc = H / (ahead + behind);
    const phi = -Math.PI / 2 - p.yaw, cf = Math.cos(phi), sf = Math.sin(phi);
    const ox = W / 2, oy = H * (ahead / (ahead + behind));
    const map = (x, z) => { const X = x - p.x, Y = z - p.z; return [ox + (X * cf - Y * sf) * sc, oy + (X * sf + Y * cf) * sc]; };
    const a = Math.round(behind / tr.step), b = Math.round(ahead / tr.step);
    const path = () => { g.beginPath(); for (let k = -a; k <= b; k += 2) { const s = S[(i0 + k + n) % n]; const [x, y] = map(s.x, s.z); k === -a ? g.moveTo(x, y) : g.lineTo(x, y); } };
    g.lineJoin = g.lineCap = 'round';
    g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 7 * dpr; path(); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 3.2 * dpr; path(); g.stroke();
    g.strokeStyle = '#2ee06f'; g.lineWidth = 1.4 * dpr; path(); g.stroke();
    if (cars) for (const c of cars) {
      const [x, y] = map(c.phys.x, c.phys.z);
      if (x < -8 || x > W + 8 || y < -8 || y > H + 8) continue;
      g.fillStyle = '#' + c.color.toString(16).padStart(6, '0'); g.strokeStyle = '#fff'; g.lineWidth = 1.2 * dpr;
      g.beginPath(); g.arc(x, y, 3.6 * dpr, 0, 7); g.fill(); g.stroke();
    }
    g.fillStyle = '#ff8a1c'; g.strokeStyle = '#000'; g.lineWidth = 1.5 * dpr;
    g.beginPath(); g.moveTo(ox, oy - 7 * dpr); g.lineTo(ox + 5 * dpr, oy + 5 * dpr); g.lineTo(ox - 5 * dpr, oy + 5 * dpr); g.closePath(); g.fill(); g.stroke();
    // sfumatura verso l'alto
    g.globalCompositeOperation = 'destination-out';
    const gr = g.createLinearGradient(0, 0, 0, H * 0.3); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, W, H * 0.3);
    g.globalCompositeOperation = 'source-over';
  }
}

class Minimap {
  constructor(cv, track) {
    this.cv = cv; this.track = track;
    this.ctx = cv.getContext('2d');
    this.off = document.createElement('canvas');
    this.resize();
  }
  resize() {
    const r = this.cv.getBoundingClientRect();
    const dpr = Math.min(2, devicePixelRatio);
    this.w = Math.max(50, r.width); this.h = Math.max(40, r.height);
    this.cv.width = this.off.width = this.w * dpr; this.cv.height = this.off.height = this.h * dpr;
    this.dpr = dpr;
    if (this.track.town) { this.townMap(); return; }
    const S = this.track.samples;
    let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    S.forEach(s => { minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x); minZ = Math.min(minZ, s.z); maxZ = Math.max(maxZ, s.z); });
    const pad = 12;
    const sc = Math.min((this.w - pad * 2) / (maxX - minX), (this.h - pad * 2) / (maxZ - minZ));
    this.map = (x, z) => [(pad + (x - minX) * sc + ((this.w - pad * 2) - (maxX - minX) * sc) / 2) * dpr, (pad + (z - minZ) * sc + ((this.h - pad * 2) - (maxZ - minZ) * sc) / 2) * dpr];
    const g = this.off.getContext('2d');
    g.clearRect(0, 0, this.off.width, this.off.height);
    g.lineJoin = 'round';
    const path = () => { g.beginPath(); S.forEach((s, i) => { const [x, y] = this.map(s.x, s.z); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath(); };
    g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 6 * dpr; path(); g.stroke();
    g.strokeStyle = '#e9ecf1'; g.lineWidth = 3 * dpr; path(); g.stroke();
    // settori
    const cols = ['#ff5a5a', '#4aa3ff', '#f5c518'];
    for (let k = 0; k < 3; k++) {
      g.strokeStyle = cols[k]; g.lineWidth = 1.5 * dpr; g.beginPath();
      const a = this.track.sectorIdx[k], b = k < 2 ? this.track.sectorIdx[k + 1] : this.track.count;
      for (let i = a; i <= b; i++) { const s = S[i % S.length]; const [x, y] = this.map(s.x, s.z); i === a ? g.moveTo(x, y) : g.lineTo(x, y); }
      g.stroke();
    }
    const [sx, sy] = this.map(S[0].x, S[0].z);
    g.fillStyle = '#fff'; g.fillRect(sx - 2 * dpr, sy - 5 * dpr, 4 * dpr, 10 * dpr);
  }
  // città: mappa delle vie disegnata una volta (1 px = 1,5 m), poi si mostra la zona intorno alla vettura
  townMap() { if (!this.big) this.big = townMapCanvas(this.track); }
  townMapOld() {
    const W = this.track.world, X0 = -2800, Z0 = -2800, K = 1 / 2;
    const c = document.createElement('canvas'); c.width = Math.round(6200 * K); c.height = Math.round(4300 * K);
    const g = c.getContext('2d');
    const P = (x, z) => [(x - X0) * K, (z - Z0) * K];
    // terreno a quadretti per quartiere
    const COL = { old: '#77706a', modern: '#6a6c70', ind: '#56575a', coast: '#7a766c', mixed: '#6e6b66', res: '#4d6b3f', mountain: '#3f5a33' };
    for (let x = X0; x < X0 + 6200; x += 40) for (let z = Z0; z < Z0 + 4300; z += 40) {
      const D = W.district ? W.district(x, z) : 'res';
      g.fillStyle = W.inPark(x + 20, z + 20) ? '#4f7a43' : COL[D] || '#4d6b3f'; const [px, pz] = P(x, z); g.fillRect(px, pz, 40 * K + 1, 40 * K + 1);
    }
    // mare e fiume
    g.fillStyle = '#2f6f92'; g.beginPath(); g.moveTo(...P(X0, Z0 + 4300));
    for (let x = X0; x <= X0 + 6200; x += 20) g.lineTo(...P(x, W.seaZ(x)));
    g.lineTo(...P(X0 + 6200, Z0 + 4300)); g.fill();
    g.strokeStyle = '#2f6f92'; g.lineWidth = 38 * K; g.lineJoin = g.lineCap = 'round'; g.beginPath(); W.riverPts.forEach(([x, z], i) => (i ? g.lineTo(...P(x, z)) : g.moveTo(...P(x, z)))); g.stroke();
    g.fillStyle = 'rgba(40,38,42,0.95)';
    for (const b of W.buildings) {
      const cs = Math.cos(b.rot), sn = Math.sin(b.rot);
      g.beginPath();
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([u, v], i) => { const x = b.x + u * b.w / 2 * cs - v * b.d / 2 * sn, z = b.z + u * b.w / 2 * sn + v * b.d / 2 * cs; i ? g.lineTo(...P(x, z)) : g.moveTo(...P(x, z)); });
      g.closePath(); g.fill();
    }
    // strade (gallerie tratteggiate)
    for (const pass of [0, 1]) for (const pc of W.pieces) {
      const k = pc.road.kind, main = k === 'avenue' || k === 'coast' || k === 'hwy' || k === 'ring';
      g.strokeStyle = pass ? (k === 'dirt' ? (pc.road.surf === 'mud' ? '#7a5a3a' : '#b49a72') : main ? '#ffe7a3' : '#ffffff') : 'rgba(0,0,0,0.55)';
      g.lineWidth = Math.max(2, (pc.hw * 2 + (pass ? 0 : 4)) * K);
      g.setLineDash(pass && pc.tunnel.some(Boolean) ? [6, 4] : []);
      g.beginPath(); pc.pts.forEach(([x, z], i) => (i ? g.lineTo(...P(x, z)) : g.moveTo(...P(x, z)))); g.stroke();
    }
    g.setLineDash([]);
    return { c, X0, Z0, K };
  }
  drawTown(p) {
    const g = this.ctx, B = this.big, w = this.cv.width, h = this.cv.height, dpr = this.dpr;
    g.clearRect(0, 0, w, h);
    g.save();
    g.beginPath(); g.rect(0, 0, w, h); g.clip();
    // la zona intorno alla vettura (circa 400 m), girata: in alto c'è la direzione in cui si va
    const span = 420, k = Math.min(w, h) / (span * B.K);
    g.translate(w / 2, h * 0.62); g.rotate(-Math.PI / 2 - p.yaw); g.scale(k, k);
    g.drawImage(B.c, -(p.x - B.X0) * B.K, -(p.z - B.Z0) * B.K);
    g.restore();
    g.fillStyle = '#ff8a1c'; g.strokeStyle = '#000'; g.lineWidth = 1.5 * dpr;
    g.beginPath(); const cx = w / 2, cy = h * 0.62, sz = 7 * dpr; g.moveTo(cx, cy - sz); g.lineTo(cx + sz * 0.7, cy + sz * 0.7); g.lineTo(cx, cy + sz * 0.3); g.lineTo(cx - sz * 0.7, cy + sz * 0.7); g.closePath(); g.fill(); g.stroke();
  }
  draw(p, ghost, bots) {
    if (this.big) { this.drawTown(p); return; }
    const g = this.ctx;
    g.clearRect(0, 0, this.cv.width, this.cv.height);
    g.drawImage(this.off, 0, 0);
    if (bots) for (const c of bots) {
      const [bx, by] = this.map(c.phys.x, c.phys.z);
      g.fillStyle = '#' + c.color.toString(16).padStart(6, '0');
      g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 1 * this.dpr;
      g.beginPath(); g.arc(bx, by, 3.5 * this.dpr, 0, 7); g.fill(); g.stroke();
    }
    if (ghost) {
      const [gx, gy] = this.map(ghost.x, ghost.z);
      g.fillStyle = '#7fd8ff'; g.beginPath(); g.arc(gx, gy, 3.5 * this.dpr, 0, 7); g.fill();
    }
    const [x, y] = this.map(p.x, p.z);
    g.fillStyle = '#ff8a1c'; g.strokeStyle = '#000'; g.lineWidth = 1.5 * this.dpr;
    g.beginPath(); g.arc(x, y, 5 * this.dpr, 0, 7); g.fill(); g.stroke();
  }
}

// ---------------------------------------------------------------- menu e pulsanti
const SET_LABELS = {
  auto: v => `Cambio: ${v ? 'Automatico' : 'Manuale'}`,
  tc: v => `Controllo trazione: ${v ? 'ON' : 'OFF'}`,
  abs: v => `ABS: ${v ? 'ON' : 'OFF'}`,
  ghost: v => `Fantasma record: ${v ? 'ON' : 'OFF'}`,
  post: v => `Effetti TV: ${v !== false ? 'ON' : 'OFF'}`,
  tod: v => `Ora: ${TOD_NAME[v] || 'GIORNO'}`,
  cam: v => `Telecamera: ${camName(v)}`,
  fluid: v => `Modalità fluida (60 fps): ${v ? 'Sì' : 'No'}`,
  quality: v => `Grafica: ${v === 'ultra' ? 'Ultra (massima)' : v === 'high' ? 'Alta' : v === 'min' ? 'Minima' : 'Leggera'}`,
  track: v => `Circuito: ${v === 'baku' ? 'Baku (Azerbaijan)' : 'Nova'}`,
  raceTyre: v => `Gomme di partenza: ${COMPOUNDS[v].name}`,
  msgs: v => `Avvisi a schermo: ${v ? 'Tutti' : 'Essenziali'}`,
  damage: v => (ARC() ? `Salute: ${v === 'sim' ? 'Normale' : v === 'reduced' ? 'Resistente' : 'Solo estetica'}` : `Danni: ${v === 'sim' ? 'Simulazione' : v === 'reduced' ? 'Ridotti' : 'Solo estetici'}`),
  steer: v => `Sterzo: ${v === 'tilt' ? 'Inclinazione' : 'Frecce'}`,
  line: v => `Linea ideale: ${v === 'full' ? 'Completa' : v === 'brake' ? 'Solo frenate' : 'OFF'}`,
  tiltInvert: v => `Sterzo inclinazione: ${v ? 'Invertito' : 'Normale'}`,
  tiltSens: v => `Sensibilità sterzo: ${v <= 15 ? 'Alta' : v <= 22 ? 'Media' : 'Bassa'}`,
  audio: v => `Volume: ${v >= 1 ? 'Alto' : v >= 0.6 ? 'Medio' : v > 0 ? 'Basso' : 'Spento'}`,
  radio: v => `Radio del box: ${v ? 'Sì' : 'No'}`,
  driveMode: v => `Guida: ${v === 'arcade' ? 'Arcade' : 'Realistica'}`,
  arcTow: v => `Scia: ${TOW_NAMES[v]}`,
  arcRubber: v => `Elastico: ${RUBBER_NAMES[v]}`,
};
function refreshSettings() {
  document.querySelectorAll('[data-set]').forEach(b => { const k = b.dataset.set; b.textContent = SET_LABELS[k](settings[k]); });
  document.querySelectorAll('#qPick [data-q]').forEach(b => b.classList.toggle('sel', b.dataset.q === settings.quality));
  $('menuBest').textContent = best ? fmt(best.time) : '—';
}
// grafica: si sceglie direttamente tra le tre (il gioco si ricarica una volta sola)
document.querySelectorAll('#qPick [data-q]').forEach(b => b.addEventListener('click', () => {
  if (b.dataset.q === settings.quality) return;
  settings.quality = b.dataset.q; saveSettings();
  document.querySelectorAll('#qPick [data-q]').forEach(x => x.classList.toggle('sel', x === b));
  setTimeout(() => location.reload(), 150);
}));
document.querySelectorAll('[data-set]').forEach(b => b.addEventListener('click', () => {
  const k = b.dataset.set;
  if (k === 'cam') { settings.cam = (settings.cam + 1) % CAMS.length; camMode = settings.cam; }
  else if (k === 'audio') { settings.audio = settings.audio >= 1 ? 0.6 : settings.audio >= 0.6 ? 0.3 : settings.audio > 0 ? 0 : 1; sounds.setLevel(settings.audio); }
  else if (k === 'radio') { settings.radio = !settings.radio; sounds.radioOn = settings.radio; if (settings.radio) sounds.radio('Radio controllo.'); }
  else if (k === 'track') { settings.track = settings.track === 'baku' ? 'nova' : 'baku'; saveSettings(); location.reload(); return; }
  else if (k === 'post') { settings.post = settings.post === false; saveSettings(); location.reload(); return; }
  else if (k === 'fluid') { settings.fluid = !settings.fluid; saveSettings(); location.reload(); return; }
  else if (k === 'tod') { settings.tod = nextTod(settings.tod); saveSettings(); location.reload(); return; }
  else if (k === 'quality') { settings.hiSafe = false; settings.quality = settings.quality === 'min' ? 'low' : QS === 'low' ? 'high' : settings.quality === 'high' ? 'ultra' : 'min'; saveSettings(); location.reload(); return; }
  else if (k === 'raceTyre') { settings.raceTyre = cyc(TYRES_ALL, settings.raceTyre, 1); }
  else if (k === 'damage') { settings.damage = settings.damage === 'sim' ? 'reduced' : settings.damage === 'reduced' ? 'cosmetic' : 'sim'; phys.damageMode = dmMode(); }
  else if (k === 'steer') { settings.steer = settings.steer === 'tilt' ? 'buttons' : 'tilt'; if (settings.steer === 'tilt') { tiltFallback = false; input.requestTilt(); } }
  else if (k === 'line') { settings.line = settings.line === 'full' ? 'brake' : settings.line === 'brake' ? 'off' : 'full'; }
  else if (k === 'driveMode') { setDriveMode(settings.driveMode === 'arcade' ? 'sim' : 'arcade'); return; }
  else if (k === 'arcTow') { settings.arcTow = (settings.arcTow + 1) % 3; }
  else if (k === 'arcRubber') { settings.arcRubber = (settings.arcRubber + 1) % 3; }
  else if (k === 'tiltSens') { settings.tiltSens = settings.tiltSens <= 15 ? 22 : settings.tiltSens <= 22 ? 30 : 15; }
  else settings[k] = !settings[k];
  applyTilt();
  saveSettings(); refreshSettings();
}));
// cambio della modalità di guida (non serve ricaricare: vale dalla prossima partenza)
function setDriveMode(m) {
  settings.driveMode = m; saveSettings();
  // in arcade ci sono solo le F1 cartoon: dalla GT3 si ricarica in Formula 1
  if (m === 'arcade' && (!IS_F1 || IS_R26)) {
    settings.carClass = 'f1'; saveSettings();
    const inPlay = !$('menuGarage').classList.contains('hidden') && gState.pick;
    try { sessionStorage.setItem('novaf1.next', inPlay ? 'track' : 'menu'); } catch (e) { /* niente */ }
    location.reload();
    return;
  }
  rebuildPlayerModels();
  loadRecords();
  if (phys) { phys.arcade = ARC(); phys.damageMode = dmMode(); }
  if (racingLine) racingLine.setArcade(ARC());
  refreshSettings(); refreshDriveMode();
}
// modelli della tua vettura e del fantasma (cartoon in arcade, veri in realistica)
function rebuildPlayerModels() {
  if (!gtReady() || !car) return;
  scene.remove(car.root);
  car = makeCar(playerCarOpts()); car.isMine = true;
  ultraCar(car, carEnv());
  scene.add(car.root);
  setTyreColor(car, phys.compound);
  syncLabParts();
  const vis = ghostCar.root.visible;
  scene.remove(ghostCar.root);
  ghostCar = makeCar({ ghost: true });
  ghostCar.root.visible = vis;
  scene.add(ghostCar.root);
  ghostKind = CAR_CLASS; loadTrackBest();
  updateCarVisual(0);
}
function refreshDriveMode() {
  document.querySelectorAll('#modeRow [data-mode]').forEach(b => b.classList.toggle('sel', b.dataset.mode === settings.driveMode));
  document.querySelectorAll('.arcadeOnly').forEach(e => e.classList.toggle('hidden', !ARC()));
  document.body.classList.toggle('arcade', ARC());
  // in arcade si guidano solo le F1 cartoon: la GT3 sparisce dalla scelta
  const gtCard = document.querySelector('#carCards [data-class="gt"]');
  if (gtCard) gtCard.classList.toggle('hidden', ARC());
  const f1Card = document.querySelector('#carCards [data-class="f1"] .cTitle');
  if (f1Card) f1Card.textContent = ARC() ? 'FORMULA 1 CARTOON' : 'FORMULA 1';
}
$('fsBtn').addEventListener('click', goLandscape);
$('resumeBtn').addEventListener('click', () => togglePause(false));
const restart = () => (quali ? startQuali() : gameType === 'race' ? startRaceGame() : startGame());
$('restartBtn').addEventListener('click', () => { togglePause(false); restart(); });
$('menuBtn').addEventListener('click', () => { goMenu(); });
$('dnfRestart').addEventListener('click', () => (race && race.online ? (net ? onlineBackToLobby() : goMenu()) : restart()));
// ---- ritiro volontario (gara e qualifica, anche nel campionato) ----
function canRetire() {
  if (!race || race.online) return false;
  if (quali) return !quali.end;
  if (gameType !== 'race') return false;
  return race.player.finishT == null && !race.player.retired;
}
function retirePlayer(why) {
  if (!canRetire()) return;
  $('pause').classList.add('hidden'); $('dnf').classList.add('hidden');
  if (sounds.ctx) sounds.ctx.resume();
  dnfTimer = -1;
  if (quali) {
    // qualifica: nessun tempo, si parte in fondo alla griglia
    mode = 'race';
    endQuali(null);
    if (quali) quali.retired = true;
    showBanner('RITIRATO DALLA QUALIFICA', 'red', 3, true);
    return;
  }
  const pl = race.player, L = track.length;
  pl.retired = true; pl.retireWhy = why; pl.gone = true;
  // il resto della gara: ognuno arriva con il suo ritmo medio fin qui
  for (const c of race.cars) {
    if (c === pl || c.finishT != null || c.retired) continue;
    const prog = race.progress(c), avg = prog / Math.max(1, race.t);
    const left = Math.max(0, race.laps * L - prog);
    c.finishT = race.t + (avg > 1 ? left / avg : 9999) * (1 + (Math.random() - 0.5) * 0.004);
  }
  mode = 'race';
  sounds.radio('Ok, ritiriamo la macchina. Rientra pure.');
  resultsTimer = 1.2;
}
$('retireBtn').addEventListener('click', () => { if (confirm(quali ? 'Vuoi ritirarti dalla qualifica? Partirai in fondo alla griglia.' : 'Vuoi ritirarti dalla gara?')) retirePlayer('RITIRATO'); });
$('dnfRetire').addEventListener('click', () => retirePlayer('INCIDENTE'));
$('resAgain').addEventListener('click', () => {
  if (!(race && race.online)) { startRaceGame(); return; }
  if (!net) { goMenu(); return; }
  // l'host chiude la gara per tutti: se l'altro sta ancora correndo si chiede conferma
  const other = race.cars.find(c => c.remote && !c.ai && c.finishT == null && !c.gone);
  if (net.role === 'host' && other && !confirm(`${other.name} sta ancora correndo: chiudere la gara anche per lui?`)) return;
  onlineBackToLobby();
});
$('resReplay').addEventListener('click', () => {
  if (!recorder) return;
  if (!recorder.stopped) { recorder.stopped = true; saveReplay(recorder.pack()); }
  startReplay(new Replay(recorder.pack()), race.cars.map(c => (c.isPlayer ? car : c.model)), sc && sc.model, false);
});
$('resMenu').addEventListener('click', () => goMenu());
// replay dalla pausa: si rivede quello che è successo finora (con tutte le telecamere e i comandi),
// poi si torna alla pausa esattamente dove si era
const HZ_MIN = 30;
$('pauseReplay').addEventListener('click', () => {
  if (!recorder || !race || mode !== 'pause') return;
  const models = race.cars.map(c => (c.isPlayer ? car : c.model));
  const keep = [...models, sc && sc.model].filter(Boolean).map(m => ({ m, p: m.root.position.clone(), q: m.root.quaternion.clone(), v: m.root.visible }));
  const camKeep = { p: camera.position.clone(), q: camera.quaternion.clone(), fov: camera.fov };
  const rep = new Replay(recorder.pack());
  startReplay(rep, models, sc && sc.model, false);
  rp.fromPause = { keep, camKeep };
  rp.t = Math.max(0, rep.duration - 20);       // si parte dagli ultimi 20 secondi (la barra permette di tornare indietro)
  rpUi();
});

// ---------------- olio in pista
// Dopo un guasto al motore o un urto violento resta una macchia d'olio: si scivola tantissimo finché
// i commissari non la coprono di polvere assorbente (dopo ~40 s; poi resta un po' scivolosa). Bandiera rossa e gialla.
var oilSpills = [];
function spillOil(P, len, who) {
  if (!track || TRACK.town || TRACK.highway) return;
  const O = track.oil || (track.oil = []);
  if (O.length >= 12 || O.some(o => Math.hypot(o.x - P.x, o.z - P.z) < 6)) return;
  const pr = {}; track.project(P.x, P.z, P.prCG.i, pr, 6);
  const o = { x: P.x, z: P.z, yaw: P.yaw, rx: len / 2, rz: 1.6 + Math.random() * 0.8, cover: false, t: simTime };
  // macchia: scura e lucida; poi grigia (polvere)
  const m = new THREE.Mesh(new THREE.CircleGeometry(1, 28), new THREE.MeshStandardMaterial({ color: 0x0b0b0c, roughness: 0.08, metalness: 0.4, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }));
  m.rotation.set(-Math.PI / 2, 0, -P.yaw); m.scale.set(o.rx, o.rz, 1); m.position.set(P.x, pr.y + 0.025, P.z); m.renderOrder = 3;
  scene.add(m); o.mesh = m; O.push(o); oilSpills.push(o);
  if (mode === 'race') showBanner(`🟥🟨 OLIO IN PISTA${who ? ' · ' + who : ''}`, 'yellow', 2.8, true);
}
function oilTick() {
  for (const o of oilSpills) if (!o.cover && simTime - o.t > 40) {
    o.cover = true; o.mesh.material.color.setHex(0xb9b3a7); o.mesh.material.roughness = 1; o.mesh.material.metalness = 0; o.mesh.material.opacity = 0.75;
  }
  // guasti al motore: la vettura perde olio (una volta)
  if (race) for (const c of race.cars) if (!c.oilDone && c.phys.damage.failure === 'engine' && !c.phys.inPit) { c.oilDone = true; spillOil(c.phys, 12, c.isPlayer ? 'LA TUA VETTURA' : c.name); }
}
function oilClear() { for (const o of oilSpills) scene.remove(o.mesh); oilSpills = []; if (track) track.oil = []; }

// ---------------- gommatura e marbles
// La pista si gomma con i chilometri fatti da tutte le vetture (sulla traiettoria tiene di più);
// le palline di gomma consumata si accumulano fuori traiettoria nelle curve (si vedono e fanno scivolare).
// Ogni gara (o sessione) riparte da una pista poco gommata e pulita.
var marblesMesh = null;
function rubberTick(h) {
  const R = track.rubber; if (!R) return;
  const key = race || phys;
  if (R.key !== key) { R.key = key; R.m = 0; R.level = 0.25; R.marbles = 0; oilClear(); }
  let v = 0;
  if (race) { for (const c of race.cars) if (!c.gone && !c.phys.inPit) v += c.phys.speed; } else v = phys.speed;
  R.m += v * h;
  const laps = R.m / track.length;               // giri fatti in tutto (tutte le vetture)
  R.level = Math.min(1, 0.25 + laps / 80);
  // sotto la pioggia le gomme spazzano via l'acqua: la traiettoria si asciuga (molto con poca pioggia, poco col diluvio)
  if (WET && !WX.change) { R.dry = (WX.wet > 0.7 ? 0.32 : 0.78) * (1 - Math.exp(-laps / 30)); if (dryMesh) dryMesh.material.opacity = R.dry * 0.85; }
  else if (WX.change) { R.dry = 0; if (dryMesh) dryMesh.material.opacity = 0; }
  R.marbles = Math.min(1, laps / 120);
  if (marblesMesh) marblesMesh.material.opacity = Math.min(0.85, R.marbles * 1.1);
  if (oilSpills.length || race) { R.oilAcc = (R.oilAcc || 0) + h; if (R.oilAcc > 0.5) { R.oilAcc = 0; oilTick(); } }
}
// ---- METEO VARIABILE: si parte asciutti, a metà gara arriva la pioggia (a volte poi smette).
// WX.rain (quanta ne cade) sale in mezzo minuto; WX.wet (acqua sull'asfalto) sale più piano, in circa un giro,
// e quando smette scende ancora più piano (la pista si asciuga). Fisica, bot, suoni e grafica leggono WX in ogni momento.
var wxS = null; const carWetU = [];
function wxPlan(key) {
  const laps = race ? race.laps : 0;
  // casuale ma uguale per tutti i giocatori online della stessa gara (seme: pista e giri)
  let seed = 7; for (const ch of String(TRACK.id || TRACK.name || 'x') + ':' + laps) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const rnd = () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const start = race ? Math.max(0.6, laps * (0.3 + 0.22 * rnd())) : 70 + 60 * rnd();     // giri del primo (gara) o secondi (prova)
  const peak = 0.45 + 0.55 * rnd();                                                        // leggera ... diluvio
  const stops = rnd() < 0.4;
  const stop = race ? (stops && laps >= 6 ? start + laps * (0.22 + 0.13 * rnd()) : Infinity) : (stops ? start + 240 + 120 * rnd() : Infinity);
  return { key, start, peak, stop, t: 0, rain: 0, said: {}, look: null };
}
// a che punto è la gara: giri fatti dal primo (frazione compresa); in prova i secondi passati
function wxProgress() {
  if (!race) return wxS.t;
  const L = track.length; let best = 0;
  for (const c of race.cars) {
    if (c.gone) continue;
    const s = c.phys.prCG.s, pr = c.crossings + (c.crossings === 0 && s > L * 0.5 ? s / L - 1 : s / L);
    if (pr > best) best = pr;
  }
  return best;
}
function wxTick(dt) {
  const live = mode === 'race' || mode === 'countdown' || mode === 'pause';
  const key = race || trialCar || phys;
  if (!live || mode === 'menu') { if (mode === 'menu' && wxS) { wxS = null; WX.rain = WX.wet = 0; wxLook(); } return; }
  if (!wxS || wxS.key !== key) { wxS = wxPlan(key); WX.rain = WX.wet = 0; }
  const S = wxS;
  if (mode === 'race') S.t += dt;
  const p = wxProgress(), raining = p >= S.start && p < S.stop;
  const target = raining ? S.peak : 0;
  S.rain += Math.max(-dt / 45, Math.min(dt / 28, target - S.rain));
  WX.rain = Math.max(0, S.rain);
  const wetT = Math.min(1, WX.rain * 1.12);
  if (wetT > WX.wet) WX.wet = Math.min(wetT, WX.wet + dt * (0.25 + WX.rain) / 85);
  else WX.wet = Math.max(wetT, WX.wet - dt / 170);
  wxLook();
  wxRadio(p);
  if (racingLine && racingLine.setWeatherGrip) racingLine.setWeatherGrip(wetGrip(phys.compound, 0, WX.wet));
}
// messaggi della squadra: pioggia in arrivo, gomme da bagnato, ha smesso, pista asciutta
function wxRadio(p) {
  const S = wxS, me = PC(), done = me && me.finishT != null;
  if (mode !== 'race' || quali || done) return;
  const say = (k, txt, banner, col = 'yellow') => { if (S.said[k]) return false; S.said[k] = true; if (txt) sounds.radio(txt); if (banner) showBanner(banner, col, 3, true); return true; };
  const cmp = phys.compound, onWet = !!COMPOUNDS[cmp].wet;
  const left = race ? race.laps - race.player.crossings : 99;
  const suggest = c => { if (me && me.pit) return; pitChoice = { compound: c, repair: pitChoice.repair }; if (race) race.playerPlan = pitChoice; pitUi(); };
  const ahead = race ? S.start - p : (S.start - p) / 90;
  if (ahead > 0 && ahead < 0.7) say('soon', S.peak > 0.72 ? 'Dal radar arriva un temporale, tra poco piove forte. Prepariamo le gomme da bagnato.' : 'Pioggia in arrivo tra poco, sembra leggera. Le intermedie sono pronte.', 'PIOGGIA IN ARRIVO', 'yellow');
  if (WX.rain > 0.06) say('start', 'Sta iniziando a piovere. Per ora le slick vanno, la pista si bagna piano: decidi tu quando rientrare.', 'INIZIA A PIOVERE', 'blue');
  if (WX.wet > 0.22 && !onWet && left >= 1) { if (say('inter', 'La pista è bagnata. Box, box per le intermedie? Le abbiamo già pronte.', 'PISTA BAGNATA · GOMME DA PIOGGIA AI BOX', 'blue')) suggest(WX.wet > 0.75 ? 'W' : 'I'); }
  if (WX.wet > 0.82 && cmp === 'I' && left >= 3) { if (say('full', 'Diluvio, c\'è tanta acqua. Con le gomme da bagnato andresti più forte.', null)) suggest('W'); }
  if (S.said.start && !raining(p) && WX.rain < 0.05) say('stop', 'Ha smesso di piovere. La pista si asciugherà piano, la traiettoria per prima.', 'HA SMESSO DI PIOVERE', 'green');
  if (S.said.stop && WX.wet < 0.2 && onWet && left >= 1) { if (say('dry', 'La pista è quasi asciutta, le gomme da pioggia si stanno scaldando troppo. Slick quando vuoi.', 'PISTA QUASI ASCIUTTA · SLICK', 'green')) suggest(suggestCompound(left)); }
  function raining(q) { return q >= S.start && q < S.stop; }
}
// cielo, luce, nebbia, asfalto lucido e carrozzerie bagnate seguono la pioggia di adesso
function wxLook() {
  const S = wxS || { look: null };
  const r = WX.rain, h = Math.max(0, Math.min(1, (r - 0.42) / 0.58)), k = Math.min(1, r / 0.35), w = WX.wet;
  if (rain) rain.setK(Math.min(1, r / Math.max(0.3, WX.peak)) * (r > 0.01 ? 1 : 0));
  if (wetK.U) wetK.U.uWetK.value = w;
  if (track.wetU) track.wetU.value = w;
  if (track.asphMat && track.asphEnv0 != null) track.asphMat.envMapIntensity = track.asphEnv0 + (0.9 + 0.5 * w - track.asphEnv0) * Math.min(1, w * 2);
  if (track.puddleMat) { track.puddleMat.opacity = 0.85 * Math.min(1, Math.max(0, (w - 0.25) / 0.5)); track.puddleMat.visible = w > 0.26; }
  for (const u of carWetU) u.value = w;
  document.body.classList.toggle('wet', w > 0.15);
  if (TRACK.model) return;
  const L = wxLookBase || (wxLookBase = { sun: sun.intensity, sunC: sun.color.clone(), hemi: hemi.intensity, hemiC: hemi.color.clone(), exp: renderer.toneMappingExposure,
    near: scene.fog ? scene.fog.near : 400, far: scene.fog ? scene.fog.far : 2700, fogC: scene.fog ? scene.fog.color.clone() : new THREE.Color(ENV.horizon),
    sky: scenery.skyMesh && scenery.skyMesh.material.uniforms ? { top: scenery.skyMesh.material.uniforms.top.value.clone(), hor: scenery.skyMesh.material.uniforms.horizon.value.clone() } : null });
  if (k === 0 && wxLookK === 0) return;        // asciutto: non si tocca niente (le luci restano quelle della pista)
  wxLookK = k;
  const lerp = (a, b) => a + (b - a) * k;
  const fogC = new THREE.Color(0xa7aeb5).lerp(new THREE.Color(0x737b84), h);
  if (!NIGHT) {
    sun.intensity = lerp(L.sun, 1.25 + (0.55 - 1.25) * h);
    hemi.intensity = lerp(L.hemi, 1.15 + 0.1 * h);
    sun.color.copy(L.sunC).lerp(new THREE.Color(0xdfe6ee), k);
    hemi.color.copy(L.hemiC).lerp(new THREE.Color(0xbcc6d1).lerp(new THREE.Color(0xaeb8c3), h), k);
    const exp = lerp(L.exp, 1.04 - 0.06 * h);
    if (lightning) { hemiBase = hemi.intensity; expBase = exp; } else renderer.toneMappingExposure = exp;
    if (tunBase) { tunBase.sun = sun.intensity; tunBase.hemi = hemi.intensity; }
  }
  if (scene.fog && scene.fog.isFog) {
    if (!NIGHT) scene.fog.color.copy(L.fogC).lerp(fogC, k);
    const near = lerp(L.near, Math.min(L.near, 140 - 100 * h) * (NIGHT ? 0.6 : 1)), far = lerp(L.far, Math.min(L.far, 2000 - 1150 * h) * (NIGHT ? 0.5 : 1));
    if (fogBase && fogBase.f === scene.fog) { fogBase.near = near; fogBase.far = far; } else { scene.fog.near = near; scene.fog.far = far; }
  }
  const U = scenery.skyMesh && scenery.skyMesh.material.uniforms;
  if (U && L.sky && !NIGHT) {
    U.top.value.copy(L.sky.top).lerp(new THREE.Color(0x6f7984).lerp(new THREE.Color(0x4a525c), h), k);
    U.horizon.value.copy(L.sky.hor).lerp(fogC, k);
    if (U.rain) U.rain.value = r;
  }
  void S;
}
var wxLookBase = null, wxLookK = 0;
// spruzzi: chi segue da vicino una vettura veloce sotto la pioggia non vede quasi niente (nebbia d'acqua davanti)
var fogBase = null, sprayVis = 0;
function sprayFog(dt) {
  if (!WET || !scene.fog || !scene.fog.isFog) return;
  if (!fogBase || fogBase.f !== scene.fog) fogBase = { f: scene.fog, near: scene.fog.near, far: scene.fog.far };
  let dens = 0;
  if (race && (mode === 'race' || mode === 'countdown') && !phys.inPit) {
    const c = Math.cos(phys.yaw), sn = Math.sin(phys.yaw);
    for (const o of race.cars) {
      if (o.isPlayer || o.gone || o.phys.inPit) continue;
      const q = o.phys, dx = q.x - phys.x, dz = q.z - phys.z, fw = dx * c + dz * sn, lt = -dx * sn + dz * c;
      if (fw < 2 || fw > 75) continue;
      const k = Math.min(1, Math.max(0, (q.speed - 15) / 45)) * WX.wet * (1 - fw / 75) * Math.exp(-(lt / 2.6) * (lt / 2.6));
      dens += k;
    }
  }
  dens = Math.min(1, dens);
  sprayVis += (dens - sprayVis) * Math.min(1, dt * (dens > sprayVis ? 4 : 1.5));
  const f = scene.fog, v = sprayVis;
  f.near = fogBase.near * (1 - 0.9 * v) ; f.far = fogBase.far * (1 - 0.86 * v);
}
// pozzanghere: dove la pista è più bassa (l'acqua si raccoglie lì) e qualcuna a caso, di solito vicino ai bordi.
// Restano ferme per tutta la sessione; più grandi e profonde col diluvio. Fisica in physics.js (waterK).
var dryMesh = null;
function buildPuddles(track) {
  const S = track.samples, n = track.count; let seed = 0;
  for (const ch of String(TRACK.id || TRACK.name || 'x')) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const rnd = () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const heavy = (WX.change ? WX.peak : WX.wet) > 0.7, want = heavy ? 11 : 6, spots = [];
  // punti bassi: più bassi di tutto quello che c'è 60 m prima e dopo
  const W = Math.max(3, Math.round(60 / track.step));
  for (let i = 0; i < n; i += 2) {
    let low = true; for (let k = -W; k <= W && low; k += 2) if (k && S[(i + k + n) % n].y < S[i].y - 0.02) low = false;
    if (low) spots.push(i);
  }
  spots.sort(() => rnd() - 0.5);
  const pick = spots.slice(0, Math.ceil(want / 2));
  while (pick.length < want) pick.push(Math.floor(rnd() * n));
  const P = track.puddles = [], sf = {};
  const mat = track.puddleMat = new THREE.MeshStandardMaterial({ color: 0x6d7884, roughness: 0.02, metalness: 0.9, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 });
  for (const i of pick) {
    if (P.some(o => Math.abs(o.i - i) < 40 / track.step)) continue;
    const s = S[i], b = S[(i + 1) % n], yaw = Math.atan2(b.z - s.z, b.x - s.x);
    const rx = (heavy ? 7 : 4.5) + rnd() * (heavy ? 9 : 5), rz = (heavy ? 1.8 : 1.2) + rnd() * (heavy ? 2.6 : 1.4);
    // vicino a un bordo (lì scola l'acqua) o, ogni tanto, in mezzo alla pista
    const side = rnd() < 0.5 ? -1 : 1, d = rnd() < 0.3 ? (rnd() - 0.5) * s.hw : side * Math.max(0, s.hw - rz * 0.8 - rnd() * 1.5);
    const o = { i, x: s.x + s.nx * d, z: s.z + s.nz * d, yaw, rx, rz, r2: rx * rx, depth: (heavy ? 0.75 : 0.5) + rnd() * 0.25 };
    const y = s.y + track.surface({ i, i0: i, f: 0, d, s: s.s }, sf).h + 0.02;
    const m = new THREE.Mesh(new THREE.CircleGeometry(1, 30), mat);
    m.rotation.set(-Math.PI / 2, 0, -yaw); m.scale.set(rx, rz, 1); m.position.set(o.x, y, o.z); m.renderOrder = 3;
    scene.add(m); P.push(o);
  }
}
// traiettoria che si asciuga: una striscia d'asfalto opaco (non lucido) sulla linea ideale, sempre più marcata
function buildDryLine(track) {
  if (!racingLine || !track.rubber) return null;
  const S = track.samples, n = track.count, R = track.rubber, pos = [], col = [], idx = [], sf = {};
  const lat = [-1.7, -0.9, 0.9, 1.7], al = [0, 1, 1, 0];
  for (let k = 0; k <= n; k++) {
    const i = k % n, s = S[i], off = R.off[i] || 0;
    for (let j = 0; j < 4; j++) {
      const d = Math.max(-s.hw, Math.min(s.hw, off + lat[j]));
      pos.push(s.x + s.nx * d, s.y + track.surface({ i, i0: i, f: 0, d, s: s.s }, sf).h + 0.012, s.z + s.nz * d);
      col.push(1, 1, 1, al[j]);
    }
    if (k < n) { const o = k * 4; for (let j = 0; j < 3; j++) idx.push(o + j, o + j + 1, o + j + 4, o + j + 1, o + j + 5, o + j + 4); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); geo.setIndex(idx);
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ color: 0x707276, roughness: 1, metalness: 0, transparent: true, opacity: 0, depthWrite: false, vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 });
  const m = new THREE.Mesh(geo, mat); m.renderOrder = 2; m.frustumCulled = false;
  return m;
}
function buildMarbles(track, line) {
  const S = track.samples, n = track.count, R = track.rubber;
  // trama: tanti puntini scuri di gomma
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  for (let k = 0; k < 900; k++) { const r = 0.6 + Math.random() * 1.8; g.fillStyle = `rgba(18,18,18,${0.5 + Math.random() * 0.5})`; g.beginPath(); g.arc(Math.random() * 256, Math.random() * 256, r, 0, Math.PI * 2); g.fill(); }
  const tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace;
  const pos = [], uv = [], col = [], idx = [], sf = {};
  // due fasce per lato: dal bordo della traiettoria + 2,6 m fino a mezzo metro dal bordo pista, solo dove la pista curva
  for (const side of [-1, 1]) {
    const base = pos.length / 3;
    for (let k = 0; k <= n; k++) {
      const i = k % n, s = S[i], off = R.off[i];
      let a = off + side * 2.6, b = side * (s.hw - 0.4);
      if ((b - a) * side < 0.3) a = b - side * 0.3;
      const ya = s.y + track.surface({ i, i0: i, f: 0, d: a, s: s.s }, sf).h + 0.016, yb = s.y + track.surface({ i, i0: i, f: 0, d: b, s: s.s }, sf).h + 0.016;
      pos.push(s.x + s.nx * a, ya, s.z + s.nz * a, s.x + s.nx * b, yb, s.z + s.nz * b);
      const vv = k * track.step / 6; uv.push(0, vv, Math.abs(b - a) / 6, vv);
      const al = R.curv[i]; col.push(1, 1, 1, al, 1, 1, 1, al);
      if (k < n) { const o = base + k * 2; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); geo.setIndex(idx);
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false, vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 });
  const m = new THREE.Mesh(geo, mat); m.renderOrder = 2; m.frustumCulled = false;
  return m;
}

// ---------------- scatola nera e analisi degli incidenti
// Gli ultimi 20 secondi di tutte le vetture (60 fotogrammi al secondo, con i dati di ogni gomma);
// dalla pausa: 🔍 ANALISI, si rivede fotogramma per fotogramma con forze, grip e urti.
var bbox = null, ana = null;
function bbTick(dt) {
  const key = race || phys;
  if (!bbox || bbox.key !== key) {
    if (bbox) bbox.dispose();
    bbox = new BlackBox(race ? race.cars.map(c => ({ phys: c.phys, name: c.name, color: c.color, isPlayer: !!c.isPlayer, get gone() { return !!c.gone; } }))
      : [{ phys, name: 'TU', color: 0xff8a1c, isPlayer: true }], key);
  }
  bbox.tick(dt);
}
$('pauseAna').addEventListener('click', () => {
  if (!bbox || mode !== 'pause') return;
  const models = race ? race.cars.map(c => (c.isPlayer ? car : c.model)) : [car];
  const keep = [...models, sc && sc.model].filter(Boolean).map(m => ({ m, p: m.root.position.clone(), q: m.root.quaternion.clone(), v: m.root.visible }));
  const camKeep = { p: camera.position.clone(), q: camera.quaternion.clone(), fov: camera.fov };
  const S = bbox.snapshot();
  $('pause').classList.add('hidden'); $('hud').classList.add('hidden');
  document.body.classList.add('anaMode');
  hideCockpit();
  if (car.helmet) car.helmet.forEach(h => h.visible = true);
  mode = 'analysis';
  ana = new Analysis({ S, models, scene, camera, canvas, pose: (m, fp) => updateModel(m, fp, 0), target: Math.max(0, S.cars.findIndex(c => c.isPlayer)),
    onExit: () => {
      ana = null;
      document.body.classList.remove('anaMode');
      for (const k of keep) { k.m.root.position.copy(k.p); k.m.root.quaternion.copy(k.q); k.m.root.visible = k.v; }
      for (const m of models) if (m) { const c = race ? race.cars.find(x => (x.isPlayer ? car : x.model) === m) : null; updateModel(m, c ? c.phys : phys, 0); }
      camera.position.copy(camKeep.p); camera.quaternion.copy(camKeep.q); camera.fov = camKeep.fov; camera.updateProjectionMatrix();
      camState.init = false;
      mode = 'pause';
      $('hud').classList.remove('hidden'); $('pause').classList.remove('hidden');
    } });
});

// ---------------- flashback: fino a 10 secondi indietro, poi si riparte da lì
let fbSnaps = [], fbNext = 0;
// carrozzeria di ogni vettura (scheletro deformato, ruote spinte, pezzi persi): col flashback torna com'era
const fbModel = c => (c.isPlayer ? car : c.model);
function visSnap(m) {
  if (!m) return null;
  return { disp: m.lat ? m.lat.disp.slice() : null, kind: m.lat ? m.lat.kind : null, old: !!m.dented,
    push: (m.wheels || []).map(w => (w.push ? w.push.slice() : null)),
    pieces: m.lat && m.lat.pieces ? m.lat.pieces.filter(pc => pc.kind).map(pc => ({ kind: pc.kind, zone: pc.zone, gone: !!pc.gone })) : [] };
}
function visRestore(m, S, P) {
  if (!m || !S) return;
  const same = (!S.disp && !m.lat) || (S.disp && m.lat && m.lat.disp.length === S.disp.length && m.lat.disp.every((v, i) => v === S.disp[i]));
  const piecesNow = m.lat && m.lat.pieces ? m.lat.pieces.filter(pc => pc.kind).map(pc => pc.kind + pc.zone + (pc.gone ? 1 : 0)).join() : '';
  const piecesThen = S.pieces.map(pc => pc.kind + pc.zone + (pc.gone ? 1 : 0)).join();
  if (!S.old && m.dented) { const keep = m.lat; m.lat = null; undent(m); m.lat = keep; }   // ammaccature semplici (altre categorie)
  if (same && piecesNow === piecesThen) { (m.wheels || []).forEach((w, i) => { w.push = S.push[i] ? S.push[i].slice() : null; }); return; }
  m.pieceSt = null;
  if (!S.disp) { undent(m); return; }
  const F1K = m.kind === 'f1' || !!CLASSICS[m.kind];
  const skip = o => { for (let q = o; q; q = q.parent) if (q === m.labParts || (F1K && (q === m.frontWing || q === m.rearWing))) return true; return false; };
  deformSet(m, S.disp, S.kind, skip);
  dentedModels.add(m);
  (m.wheels || []).forEach((w, i) => { w.push = S.push[i] ? S.push[i].slice() : null; });
  // paraurti e cofano: di nuovo appesi, e quelli già persi di nuovo spariti
  if (S.pieces.length && P) {
    piecesAfterHit(m, P, { x: P.x, z: P.z, impact: 0 });
    const L = m.lat;
    for (const pc of (L && L.pieces) || []) { const was = S.pieces.find(x => x.kind === pc.kind && x.zone === pc.zone); if (!was) { if (pc.grp.parent) pc.grp.parent.remove(pc.grp); pc.gone = true; } else if (was.gone) { pc.gone = true; pc.grp.visible = false; } }
  }
}
const fbExtra = () => ({ vis: race ? race.cars.map(c => visSnap(fbModel(c))) : [], stew, simTime, lap, laps, lastLap, dnfTimer, lastPos, lastFeed, resultsTimer, lastLapWarned, scPlayerIdx, scPassT, sessBest, secHold, rsec, arcOffT, radioSaid, retired: [...retiredSeen] });
function fbTick() {
  if (!race || race.online || race.finished || race.player.finishT != null || mode !== 'race') return;
  if (race.t < fbNext) return;
  fbNext = race.t + FB_EVERY;
  fbSnaps.push(snapRace(race, sc, debris, fbExtra()));
  while (fbSnaps.length && fbSnaps[0].t < race.t - FB_KEEP) fbSnaps.shift();
}
function fbReset() { fbSnaps = []; fbNext = 0; }
const fbAvailable = () => !!(race && !race.online && gameType === 'race' && recorder && fbSnaps.length > 1 && race.player.finishT == null);
$('pauseFlash').addEventListener('click', () => {
  if (!fbAvailable() || mode !== 'pause') return;
  $('pauseReplay').click();
  if (!rp) return;
  const t0 = rp.rep.t0;
  rp.flash = { min: Math.max(0, fbSnaps[0].t - t0), max: rp.rep.duration, rev: true };
  rp.t = rp.rep.duration; rp.playing = false;
  // inquadratura da dietro la tua vettura, come il flashback di F1
  rp.cam = RP_CAMS.indexOf('INSEGUIMENTO'); rp.target = Math.max(0, rp.rep.info.cars.findIndex(c => c.isPlayer)); rp.shot = null; rp.init = false;
  $('rpFlash').classList.remove('hidden');
  $('replayUI').classList.add('flash');
  rpUi();
});
// ritirato dopo un incidente: si può ancora tornare indietro col flashback
$('dnfFlash').addEventListener('click', () => {
  if (!fbAvailable()) return;
  $('dnf').classList.add('hidden');
  mode = 'pause'; pausedFrom = 'race';
  $('pauseFlash').click();
});
$('rpFlash').addEventListener('click', () => {
  if (!rp || !rp.flash) return;
  const target = rp.rep.t0 + rp.t;
  let S = fbSnaps[0];
  for (const x of fbSnaps) if (x.t <= target + 0.01) S = x;
  exitReplay();                                   // di nuovo nella pausa, poi si ripristina
  const E = restoreRace(S, race, sc, debris, scene);
  ({ stew, simTime, lap, laps, lastLap, dnfTimer, lastPos, lastFeed, resultsTimer, lastLapWarned, scPlayerIdx, scPassT, sessBest, secHold, rsec, arcOffT, radioSaid } = E);
  if (race.player.pit) pitChoice = race.player.pit.plan;
  retiredSeen = new Set(E.retired);
  if (E.vis) race.cars.forEach((c, k) => { try { visRestore(fbModel(c), E.vis[k], c.phys); } catch (err) { console.warn('flashback carrozzeria', err); } });
  fbSnaps = fbSnaps.filter(x => x.t <= S.t); fbNext = S.t + FB_EVERY;
  // il replay riprende da questo istante
  if (recorder) { recorder.frames = recorder.frames.filter(f => f[0] <= S.t); recorder.next = S.t; recorder.stopped = false; }
  if (bbox) { bbox.dispose(); bbox = null; }      // (la scatola nera riparte da qui)
  for (const c of race.cars) { c.gone = !!c.gone; if (c.model) { setTyreColor(c.model, c.phys.compound); updateModel(c.model, c.phys, 0); } }
  setTyreColor(car, phys.compound);
  updateCarVisual(0);
  $('pitPanel').classList.toggle('hidden', !(race.player.pit));
  pitUi();
  skids.cut && skids.cut();
  camState.init = false;
  $('invalid').classList.toggle('hidden', !lap || lap.valid !== false);
  $('dnf').classList.add('hidden');
  togglePause(false);
  acc = 0;
  showBanner('FLASHBACK', 'purple', 1.6, true);
});

// ---------------------------------------------------------------- GARA ONLINE (in due, con i bot)
// L'host crea la gara (codice di 4 cifre) con circuito, vettura e regole che ha scelto; l'ospite entra col codice
// e, se serve, il gioco si ricarica con lo stesso circuito e la stessa categoria. Poi l'host dà il via.
let net = null;
// host: onl.guests = gli ospiti collegati (id del collegamento -> { name, team, gt, ready, gid }); ospite: onl.me = il suo posto ('g1'…'g3')
const onl = { guests: new Map(), players: null, me: null, roster: null, hostName: '' };
const guestList = () => [...onl.guests.values()].sort((a, b) => a.gid.localeCompare(b.gid));
const canGo = () => !!(net && net.role === 'host' && net.connected && onl.guests.size && guestList().every(g => g.ready));
// host: a tutti gli ospiti la lista di chi c'è nella sala d'attesa
function sendPlayers() { if (net && net.role === 'host') net.send({ k: 'pl', list: [{ n: netName(), r: 1, h: 1 }, ...guestList().map(g => ({ n: g.name, r: g.ready ? 1 : 0 }))] }); }
const netName = () => (userName() || settings.netName || 'PILOTA').toUpperCase().slice(0, 10);
function onStatus(text, kind = '') { const el = $('onStatus'); el.textContent = text; el.className = 'onStatus ' + kind; }
function onLobbyView(on) { $('onStart').classList.toggle('hidden', on); $('onLobby').classList.toggle('hidden', !on); }
function onConfigText() {
  const t = TRACKS.find(x => x.id === settings.track);
  return `${t ? t.name : track.name} · ${IS_F1 && ARC() ? 'F1 CARTOON' : CLS_NAME} · ${settings.raceLaps} giri · ${settings.raceBots + 1} vetture · IA ${settings.raceStrength}`;
}
function onPlayersHtml() {
  const me = `<div class="ok"><b>${netName()}</b><span>${net && net.role === 'host' ? 'HOST' : 'PRONTO'}</span></div>`;
  if (net && net.role === 'host') {
    const gs = guestList();
    return me + gs.map(g => `<div class="${g.ready ? 'ok' : ''}"><b>${g.name}</b><span>${g.ready ? 'PRONTO' : 'IN CARICAMENTO…'}</span></div>`).join('') + (gs.length < MAX_GUESTS ? `<div><b>—</b><span>IN ATTESA… (${gs.length + 1}/${MAX_GUESTS + 1})</span></div>` : '');
  }
  if (onl.players) return onl.players.map(p => `<div class="${p.r ? 'ok' : ''}"><b>${p.n}${p.n === netName() && !p.h ? ' (TU)' : ''}</b><span>${p.h ? 'HOST' : p.r ? 'PRONTO' : 'IN CARICAMENTO…'}</span></div>`).join('');
  return `<div class="ok"><b>${onl.hostName || 'HOST'}</b><span>HOST</span></div>` + me;
}
function onRefresh() {
  $('onInvite').classList.toggle('hidden', !hosting());
  $('onPlayers').innerHTML = onPlayersHtml();
  $('onInfo').textContent = onConfigText();
  $('onGo').classList.toggle('hidden', !(net && net.role === 'host'));
  $('onGo').disabled = !canGo();
}
// la tua GT (per l'altro giocatore)
function myGt() { const gv = curGv(); return { gv, liv: gv === 'gt3r' && !IS_HYPER ? porscheLiv() : 0, k: settings[xKey(CAR_CLASS)] | 0 }; }
// scelte prima di creare la gara: pista, categoria, la tua vettura, giri, avversari
const onPend = { track: null, cls: null };
const ON_CLS = [['f1', 'F1 2026'], ['gt', 'GT3'], ['hyper', 'HYPERCAR'], ['kart', 'KART'], ['moto', 'MOTOGP'], ['indy', 'INDYCAR'], ['nascar', 'NASCAR'], ['f40', 'FERRARI F40'], ['uno', 'FIAT UNO TURBO'], ['mul', 'FIAT MULTIPLA'], ['yar', 'TOYOTA YARIS'], ['mx5', 'MAZDA MX-5'], ...Object.entries(ROAD_DB).map(([k, d]) => [k, d.label])];
function onSetupRender() {
  if (onPend.track == null) { onPend.track = settings.track; onPend.cls = IS_F1 ? 'f1' : XCLS || IS_HYPER ? CAR_CLASS : 'gt'; }
  const t = TRACKS.find(x => x.id === onPend.track) || TRACKS[0];
  const f1 = onPend.cls === 'f1';
  const hyE = () => HY_LIVERIES.find(e => (e.model || 'gt3r') === (settings.hyCar || 'gt3r')) || HY_LIVERIES[0];
  const car = onPend.cls === 'hyper' ? hyE().team + ' · ' + hyE().name : isX(onPend.cls) ? clsShort(onPend.cls) + ' ' + xLiv(onPend.cls).name : f1 ? (teamById(settings.f1Team) || TEAMS_2026[0]).name : (GT_LIVERIES[gtIdx()] || GT_LIVERIES[0]).team + ' · ' + (GT_LIVERIES[gtIdx()] || GT_LIVERIES[0]).name;
  const rows = [['PISTA', t.name.toUpperCase(), 'track'], ['VETTURE', ON_CLS.find(c => c[0] === onPend.cls)[1], 'cls'], ['LA TUA VETTURA', car, 'car'],
    ['GIRI', String(settings.raceLaps), 'laps'], ['AVVERSARI IA', settings.raceBots ? String(settings.raceBots) : 'NESSUNO', 'bots']];
  $('onSetup').innerHTML = rows.map(([l, v, k]) => `<div class="onRow"><div><span>${l}</span><b>${v}</b></div><div class="onArr"><button data-on="${k}" data-d="-1">‹</button><button data-on="${k}" data-d="1">›</button></div></div>`).join('');
}
$('onSetup').addEventListener('click', async ev => {
  const b = ev.target.closest('button[data-on]'); if (!b) return;
  const k = b.dataset.on, d = +b.dataset.d;
  const cyc = (arr, i) => arr[((i + d) % arr.length + arr.length) % arr.length];
  if (k === 'track') { const i = TRACKS.findIndex(x => x.id === onPend.track); onPend.track = cyc(TRACKS, i).id; }
  else if (k === 'cls') { const i = ON_CLS.findIndex(c => c[0] === onPend.cls); onPend.cls = cyc(ON_CLS, i)[0]; }
  else if (k === 'car') {
    if (onPend.cls === 'hyper') { const i = Math.max(0, HY_LIVERIES.findIndex(e => (e.model || 'gt3r') === (settings.hyCar || 'gt3r'))); const e = cyc(HY_LIVERIES, i); settings.hyCar = e.model || 'gt3r'; if (e.model && !MINQ) loadVariant(e.model, 'hi').catch(() => {}); }
    else if (isX(onPend.cls)) { const L = xList(onPend.cls), k = xKey(onPend.cls); settings[k] = L.indexOf(cyc(L, settings[k] | 0)); }
    else if (onPend.cls === 'f1') { const i = Math.max(0, TEAMS_2026.findIndex(x => x.id === settings.f1Team)); settings.f1Team = cyc(TEAMS_2026, i).id; }
    else { const e = cyc(GT_LIVERIES, gtIdx()); settings.gtCar = e.model || 'gt3r'; settings.gtLiv = e.model ? 0 : GT_LIVERIES.indexOf(e); if (e.model && !MINQ) loadVariant(e.model, 'hi').catch(() => {}); }
    if (settings.carClass === onPend.cls) rebuildPlayerModels();
  }
  else if (k === 'laps') settings.raceLaps = Math.max(1, Math.min(50, settings.raceLaps + d));
  else if (k === 'bots') settings.raceBots = Math.max(0, Math.min(MAX_BOTS, settings.raceBots + d));
  saveSettings(); onSetupRender();
});
// ricerca di piste e vetture (si tocca un risultato e diventa la scelta della gara)
const onNorm = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function onSearch() {
  const q = onNorm($('onQuery').value).trim(), box = $('onHits');
  if (!q) { box.classList.add('hidden'); box.innerHTML = ''; return; }
  const words = q.split(/\s+/), hit = txt => { const t = onNorm(txt); return words.every(w => t.includes(w)); };
  const tr = TRACKS.filter(t => !t.freeOnly && hit(`${t.name} ${t.short || ''} ${t.place || ''} ${t.id}`)).slice(0, 8)
    .map(t => `<button data-hit="t:${t.id}"><i>PISTA</i>${t.name}<small>${t.place || ''}</small></button>`);
  const cl = ON_CLS.filter(([k, l]) => { const d = ROAD_DB[k]; return hit(`${l} ${k} ${d ? d.year + ' ' + d.engine : ''}`); }).slice(0, 12)
    .map(([k, l]) => { const d = ROAD_DB[k]; return `<button data-hit="c:${k}"><i>VETTURA</i>${l}<small>${d ? d.year + ' · ' + d.hp + ' CV' : 'categoria'}</small></button>`; });
  box.innerHTML = tr.concat(cl).join('') || '<p>Nessuna pista o vettura con questo nome</p>';
  box.classList.remove('hidden');
  $('onQuery').scrollIntoView({ block: 'start', behavior: 'smooth' });
}
$('onQuery').addEventListener('input', onSearch);
$('onQuery').addEventListener('focus', () => setTimeout(() => $('onQuery').scrollIntoView({ block: 'start', behavior: 'smooth' }), 250));
$('onQuery').addEventListener('keydown', ev => { if (ev.key === 'Enter') { const b = $('onHits').querySelector('button[data-hit]'); if (b) b.click(); } if (ev.key === 'Escape') { $('onQuery').value = ''; onSearch(); } });
$('onHits').addEventListener('click', ev => {
  const b = ev.target.closest('button[data-hit]'); if (!b) return;
  const [kind, id] = b.dataset.hit.split(':');
  if (kind === 't') onPend.track = id; else onPend.cls = id;
  $('onQuery').value = ''; onSearch(); onSetupRender(); sounds.ui && sounds.ui();
});
function openOnline() {
  $('onQuery').value = ''; onSearch();
  onSetupRender();
  $('onName').value = netName(); $('onName').readOnly = true;   // è il nome utente: si cambia da AMICI
  onLobbyView(!!net);
  if (net) onRefresh(); else onStatus('');
  showMenuPage('menuOnline');
}
$('onlineBtn').addEventListener('click', () => { if (!gtReady()) return; openOnline(); });
$('onName').addEventListener('click', openUserPick);
$('onCode').addEventListener('input', () => { $('onCode').value = $('onCode').value.replace(/\D/g, '').slice(0, 4); });
function onNewNet() {
  settings.netName = ($('onName').value || settings.netName || 'PILOTA').trim().toUpperCase().slice(0, 10); saveSettings();
  if (net) net.close();
  net = new Online();
  onl.guests = new Map(); onl.players = null; onl.me = null;
  net.onStatus = (t, k) => onStatus(t, k);
  net.onMsg = onNetMsg;
  // safety car: la guida l'host, gli ospiti la vedono arrivare dai suoi dati
  net.scState = () => (sc && race && race.online ? [sc.phase, Math.round(sc.D * 100) / 100, Math.round(sc.v * 100) / 100] : null);
  net.onSc = (st, L) => { if (sc && race && race.online && sc.netState) sc.netState = { ph: st[0], D: st[1] + st[2] * L.lat, v: st[2], fresh: true }; };
}
$('onHost').addEventListener('click', async () => {
  const wantCls = onPend.cls || 'gt';
  if (onPend.track && (onPend.track !== settings.track || settings.carClass !== wantCls)) {
    settings.netName = ($('onName').value || settings.netName || 'PILOTA').trim().toUpperCase().slice(0, 10);
    settings.track = onPend.track; settings.carClass = wantCls; settings.gameType = 'race'; saveSettings();
    try { sessionStorage.setItem('novaf1.online', JSON.stringify({ host: true })); } catch (e) { /* niente */ }
    onStatus('Carico la pista…', 'ok');
    showLoading(() => location.reload(), 0);
    return;
  }
  onNewNet();
  onLobbyView(true); $('onCodeShow').textContent = '····'; onRefresh();
  onStatus('Creo la gara…');
  try { const code = await net.host(); $('onCodeShow').textContent = code; onStatus('Di\' all\'altro di scrivere questo codice in GARA ONLINE › ENTRA, oppure invita un amico', ''); friends.set({ st: 'lobby', code, track: settings.track, cls: CAR_CLASS }); onRefresh(); }
  catch (e) { onStatus('Non riesco a creare la gara: controlla la connessione a internet.', 'err'); }
});
$('onJoinBtn').addEventListener('click', () => onJoin(String($('onCode').value).replace(/\D/g, '')));
async function onJoin(code) {
  if (!/^\d{4}$/.test(code)) { onStatus('Scrivi il codice di 4 cifre.', 'err'); return; }
  onNewNet();
  onLobbyView(true); $('onCodeShow').textContent = code; onRefresh();
  try { await net.join(code); } catch (e) { onStatus('Non riesco a collegarmi: controlla la connessione a internet.', 'err'); }
}
$('onBack').addEventListener('click', () => { friends.set({ st: 'menu' }); if (net) { net.close(); net = null; } onLobbyView(false); showMenuPage('menuHome'); });
$('onGo').addEventListener('click', () => { if (canGo()) onlineStart(); });

// ---------------- AMICI
const friends = new Friends(() => netName());
let frMsgT = 0;
const frMsg = t => { $('frStatus').textContent = t; frMsgT = Date.now(); };
const trackName = id => { const t = TRACKS.find(x => x.id === id); return t ? t.name : id || ''; };
function openFriends() { friends.start(); friends.watchRecords(recShareKey()); renderFriends(); renderFriendRecs(); showMenuPage('menuFriends'); }
function hosting() { return !!(net && net.role === 'host' && net.code && !net.locked && net.guests.length < MAX_GUESTS); }
function renderFriends() {
  $('frMyName').textContent = userName() || '—'; $('frMyId').textContent = 'codice amico ' + friends.id;
  if (Date.now() - (frMsgT || 0) > 6000) $('frStatus').textContent = !friends.connected ? 'Collegamento ai server ponte…' : friends.list.length ? (hosting() ? `Stai ospitando la gara ${net.code}: premi INVITA accanto a un amico` : '') : 'Nessun amico ancora: scrivi il codice di un amico qui sopra';
  $('frList').innerHTML = friends.list.map(f => {
    const S = friends.status(f.id);
    const cls = !S.on ? '' : S.st === 'lobby' ? 'lobby' : S.st === 'race' ? 'race' : 'on';
    const txt = !S.on ? 'offline' : S.st === 'lobby' ? `ha creato una gara · ${trackName(S.track)} · ${clsShort(S.cls)}` : S.st === 'race' ? 'in gara' : 'online';
    const btn = S.on && S.st === 'lobby' && S.code && !hosting() ? `<button class="go" data-fr="join" data-id="${f.id}">ENTRA</button>`
      : hosting() && S.on ? `<button class="go" data-fr="inv" data-id="${f.id}">INVITA</button>` : '<span></span>';
    return `<div class="frRow"><i class="${cls}"></i><div><b>${f.name}</b><small>${txt}</small></div>${btn}<button data-fr="del" data-id="${f.id}">✕</button></div>`;
  }).join('');
  const n = friends.list.filter(f => friends.status(f.id).on).length;
  $('frBadge').textContent = n; $('frBadge').classList.toggle('hidden', !n);
}
// ---- record degli amici: ognuno condivide il suo giro migliore (con il fantasma) per pista e categoria
function recShareKey() { return (settings.track || 'nova') + '_' + CAR_CLASS + (ARC() ? '_arc' : ''); }
function shareBest() {
  if (!best || !best.ghost || !best.ghost.length) return;
  // fantasma alleggerito: un punto ogni 0,1 s (invece di 0,05), tre decimali
  const g = best.ghost, out = [];
  for (let i = 0; i < g.length / 7; i += 2) for (let k = 0; k < 7; k++) out.push(Math.round(g[i * 7 + k] * 1000) / 1000);
  friends.pubRecord(recShareKey(), { time: best.time, car: best.car || carLabel(), n: netName(), g: out });
}
function unpackGhost(g) {
  const n = g.length / 7, out = [];
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 7; k++) out.push(g[i * 7 + k]);
    if (i < n - 1) for (let k = 0; k < 7; k++) out.push(k === 3 ? g[i * 7 + 3] + lerpAngle(0, g[(i + 1) * 7 + 3] - g[i * 7 + 3], 0.5) : (g[i * 7 + k] + g[(i + 1) * 7 + k]) / 2);
  }
  return out;
}
function renderFriendRecs() {
  const t = TRACKS.find(x => x.id === settings.track);
  $('frRecHead').textContent = `RECORD DEGLI AMICI · ${(t ? t.name : track.name).toUpperCase()} · ${CLS_NAME}`;
  const rows = [];
  if (best) rows.push({ me: true, n: netName(), time: best.time, car: best.car });
  for (const [id, r] of friends.recs) { const f = friends.list.find(x => x.id === id); if (f) rows.push({ id, n: f.name, time: r.time, car: r.car, g: r.g }); }
  rows.sort((a, b) => a.time - b.time);
  $('frRecs').innerHTML = rows.length ? rows.map((r, k) => `<div class="frRow${r.me ? ' me' : ''}"><i class="${k === 0 ? 'lobby' : ''}"></i><div><b>${k + 1}. ${r.n}</b><small>${r.car || ''}</small></div><em>${fmt(r.time)}</em>${r.g ? `<button class="go" data-rec="${r.id}">SFIDA</button>` : '<span></span>'}</div>`).join('')
    : '<div class="frStatus">Ancora nessun record su questa pista</div>';
}
friends.onRecords = () => { if (!$('menuFriends').classList.contains('hidden')) renderFriendRecs(); };
$('frRecs').addEventListener('click', e => {
  const b = e.target.closest('button[data-rec]'); if (!b) return;
  const r = friends.recs.get(b.dataset.rec), f = friends.list.find(x => x.id === b.dataset.rec);
  if (!r || !r.g) return;
  ghostOverride = { key: recShareKey(), rec: { kind: CAR_CLASS, time: r.time, ghost: unpackGhost(r.g), car: (f ? f.name : '') + ' · ' + (r.car || '') } };
  settings.gameType = 'trial'; settings.ghost = true; saveSettings();
  if (garage) garage.active = false;
  introNext = false; loadTrackBest();
  startGame();
  showBanner(`SFIDA AL FANTASMA DI ${f ? f.name : ''} · ${fmt(r.time)}`, 'purple', 3, true);
});
friends.onChange = () => { if (!$('menuFriends').classList.contains('hidden')) renderFriends(); else { const n = friends.list.filter(f => friends.status(f.id).on).length; $('frBadge').textContent = n; $('frBadge').classList.toggle('hidden', !n); } };
let toastAct = null, toastT = 0;
function frToast(text, yes, act) {
  $('frToastTxt').textContent = text; $('frToastYes').textContent = yes; toastAct = act;
  $('frToast').classList.remove('hidden'); clearTimeout(toastT); toastT = setTimeout(() => $('frToast').classList.add('hidden'), 15000);
}
$('frToastYes').addEventListener('click', () => { $('frToast').classList.add('hidden'); if (toastAct) toastAct(); });
$('frToastNo').addEventListener('click', () => $('frToast').classList.add('hidden'));
function joinFriend(code) {
  if (!gtReady() || !code) return;
  if (race && race.online) return;
  if (mode !== 'menu') goMenu();
  $('menu').classList.remove('hidden');
  openOnline(); onJoin(String(code));
}
friends.onInbox = m => {
  const who = String(m.n || m.from || 'Un amico').slice(0, 10);
  if (m.k === 'inv' && m.code) frToast(`${who} ti invita a una gara · ${trackName(m.track)} · ${clsShort(m.cls)}`, 'ENTRA', () => joinFriend(m.code));
  else if (m.k === 'req' && m.unknown) frToast(`${who} ti ha aggiunto agli amici`, 'AGGIUNGI', () => { friends.add(m.from, who, false); renderFriends(); });
};
$('friendsBtn').addEventListener('click', openFriends);
$('frBack').addEventListener('click', () => (net ? openOnline() : goHome()));
$('onInvite').addEventListener('click', openFriends);
$('frCode').addEventListener('input', () => { $('frCode').value = cleanName($('frCode').value); });
$('frAddBtn').addEventListener('click', async () => {
  const t = cleanName($('frCode').value);
  if (t.length < 3) { frMsg('Scrivi il nome utente del tuo amico'); return; }
  frMsg('Cerco ' + t + '…');
  const r = await friends.addByName(t);
  if (r === 'ok') { $('frCode').value = ''; frMsg('Aggiunto! Riceverà un avviso per aggiungerti anche lui'); renderFriends(); }
  else frMsg(r === 'self' ? 'Questo sei tu!' : r === 'offline' ? 'Nessun collegamento ai server: riprova tra poco' : `Nessun giocatore si chiama ${t}`);
});
// ---- nome utente: si sceglie la prima volta che si apre il gioco
function openUserPick() {
  $('upName').value = userName() || cleanName(settings.netName || '');
  $('upMsg').textContent = 'Da 3 a 10 caratteri: lettere, numeri e _'; $('upMsg').className = 'upMsg';
  $('userPick').classList.remove('hidden');
}
$('upName').addEventListener('input', () => { $('upName').value = cleanName($('upName').value); });
$('upOk').addEventListener('click', async () => {
  const n = cleanName($('upName').value);
  const msg = (t, err) => { $('upMsg').textContent = t; $('upMsg').className = 'upMsg' + (err ? ' err' : ''); };
  if (n.length < 3) { msg('Almeno 3 caratteri', true); return; }
  msg('Controllo che sia libero…');
  $('upOk').disabled = true;
  const r = await friends.claim(n);
  $('upOk').disabled = false;
  if (r === 'taken') { msg(`${n} è già preso: scegline un altro`, true); return; }
  if (r === 'offline') { try { localStorage.setItem('novaf1.user', JSON.stringify(n)); } catch (e) { /* niente */ } }
  settings.netName = n; saveSettings();
  $('userPick').classList.add('hidden');
  renderFriends();
});
$('frRename').addEventListener('click', openUserPick);
$('frList').addEventListener('click', e => {
  const b = e.target.closest('button[data-fr]'); if (!b) return;
  const id = b.dataset.id, S = friends.status(id);
  if (b.dataset.fr === 'join') joinFriend(S.code);
  else if (b.dataset.fr === 'inv' && hosting()) { friends.invite(id, { code: net.code, track: settings.track, cls: CAR_CLASS }); b.textContent = 'INVITATO ✓'; b.disabled = true; }
  else if (b.dataset.fr === 'del' && confirm('Togliere questo amico?')) { friends.remove(id); renderFriends(); }
});

// configurazione che l'host impone all'ospite
const onCfg = gid => ({ k: 'cfg', ver: NET_VER, you: gid, track: settings.track, carClass: CAR_CLASS, driveMode: settings.driveMode, tod: settings.tod, weather: settings.weather || 'dry',
  laps: settings.raceLaps, bots: settings.raceBots, strength: settings.raceStrength, damage: settings.damage, hostName: netName(), hostTeam: settings.f1Team });
// la vettura di un giocatore esce dalla gara (si è scollegato o è tornato nella sala d'attesa)
function humanGone(gid, why) {
  if (!race || !race.online || !onl.roster) return null;
  const slot = onl.roster.findIndex(e => e.human === gid), c = race.cars.find(x => x.slot === slot);
  if (c && c.remote) { c.retired = true; c.gone = true; c.retireWhy = why; }
  return c;
}
// host: un ospite si è scollegato
function guestLost(L) {
  const g = onl.guests.get(L.id);
  if (!g) return;
  onl.guests.delete(L.id);
  if (race && race.online && mode !== 'menu') {
    if (humanGone(g.gid, 'DISCONNESSO')) feed(`${g.name} SI È SCOLLEGATO`, 'red');
    net.send({ k: 'left', h: g.gid });
    return;
  }
  onStatus(`${g.name} si è scollegato`, ''); sendPlayers(); onRefresh();
}
// identità fissa di questo dispositivo per la gara online (resta uguale ricaricando il gioco nella stessa scheda; due schede sono due giocatori)
function myCid() {
  try { let c = sessionStorage.getItem('novaf1.cid'); if (!c) { c = Math.random().toString(36).slice(2, 12) + Date.now().toString(36); sessionStorage.setItem('novaf1.cid', c); } return c; }
  catch (e) { return window.__cid || (window.__cid = Math.random().toString(36).slice(2, 12)); }
}
function onNetMsg(m, L) {
  if (!net) return;
  const host = net.role === 'host';
  switch (m.k) {
    case 'open':
      if (!host) net.send({ k: 'hello', ver: NET_VER, cid: myCid(), name: netName(), team: settings.f1Team, gt: myGt(), ready: false });
      break;
    case 'hello': {
      if (!host) break;
      if (m.ver !== NET_VER) { L.send({ k: 'err', msg: 'Versioni del gioco diverse: aggiornate tutti all\'ultima versione.' }); break; }
      let g = onl.guests.get(L.id);
      // stesso telefono che si ricollega (ha ricaricato il gioco per prendere la pista dell'host, o la rete è caduta):
      // riprende il suo posto e il vecchio collegamento si chiude (prima compariva due volte nella sala d'attesa)
      if (!g && m.cid) for (const [lid, gg] of onl.guests) {
        if (lid === L.id || gg.cid !== m.cid) continue;
        onl.guests.delete(lid);
        const old = net.links.find(x => x.id === lid);
        if (old) { net.drop(old); try { old.conn.close(); } catch (e) { /* niente */ } }
        g = gg; onl.guests.set(L.id, g);
        break;
      }
      if (!g) {
        const used = guestList().map(x => x.gid), gid = ['g1', 'g2', 'g3'].find(x => !used.includes(x));
        if (!gid) { L.send({ k: 'full' }); break; }
        g = { gid }; onl.guests.set(L.id, g);
      }
      Object.assign(g, { cid: m.cid ? String(m.cid).slice(0, 24) : g.cid, name: String(m.name || 'OSPITE').slice(0, 10), team: m.team, gt: m.gt && GT_VARIANTS.includes(m.gt.gv) ? { gv: m.gt.gv, liv: m.gt.liv | 0, k: m.gt.k | 0 } : null, ready: !!m.ready });
      if (!m.ready) L.send(onCfg(g.gid));
      onStatus(g.ready ? (canGo() ? `${g.name} è pronto: premi VIA ALLA GARA (o aspetta altri amici)` : `${g.name} è pronto`) : `${g.name} si sta collegando…`, g.ready ? 'ok' : '');
      sendPlayers(); onRefresh();
      break;
    }
    case 'cfg': {
      if (host) break;
      onl.hostName = String(m.hostName || 'HOST').slice(0, 10);
      onl.me = m.you || 'g1';
      if (m.ver !== NET_VER) { onStatus('Versioni del gioco diverse: aggiornate tutti all\'ultima versione.', 'err'); break; }
      // stesse regole dell'host; circuito, categoria e ora del giorno diversi = si ricarica il gioco
      Object.assign(settings, { raceLaps: m.laps, raceBots: m.bots, raceStrength: m.strength, damage: m.damage, gameType: 'race' });
      const reload = m.track !== settings.track || m.carClass !== CAR_CLASS || (m.tod || 'day') !== (settings.tod || 'day') || (m.weather || 'dry') !== (settings.weather || 'dry') || (m.driveMode === 'arcade' && !IS_F1);
      if (reload) {
        Object.assign(settings, { track: m.track, carClass: m.carClass, tod: m.tod, weather: m.weather || 'dry', driveMode: m.driveMode });
        saveSettings();
        onStatus('Carico il circuito della gara…', 'ok');
        try { sessionStorage.setItem('novaf1.online', JSON.stringify({ code: net.code })); } catch (e) { /* niente */ }
        setTimeout(() => location.reload(), 300);
        return;
      }
      saveSettings();
      if (settings.driveMode !== m.driveMode) setDriveMode(m.driveMode);
      net.send({ k: 'hello', ver: NET_VER, cid: myCid(), name: netName(), team: settings.f1Team, gt: myGt(), ready: true });
      onStatus(`Pronto! Aspetta che ${onl.hostName} dia il via.`, 'ok');
      onRefresh();
      break;
    }
    case 'pl':
      if (host || !Array.isArray(m.list)) break;
      onl.players = m.list.slice(0, MAX_GUESTS + 1).map(p => ({ n: String(p.n || '').slice(0, 10), r: !!p.r, h: !!p.h }));
      onRefresh();
      break;
    case 'start':
      if (host) break;
      onl.roster = m.roster;
      onlineBegin(m.roster, 'guest', m.out);
      break;
    case 'lobby':
      if (!host && race && race.online) onlineBackToLobby(true);
      break;
    case 'left':
      if (host) {
        // un ospite è tornato nella sala d'attesa: la sua vettura sparisce, anche per gli altri
        const g = onl.guests.get(L.id);
        if (g) { humanGone(g.gid, 'USCITO'); net.send({ k: 'left', h: g.gid }); }
      } else if (m.h) { const c = humanGone(m.h, 'USCITO'); if (c && mode === 'race') feed(`${c.name} HA LASCIATO LA GARA`, 'red'); }
      break;
    case 'hit': if (race && race.online && mode === 'race') race.netHit(m); break;
    case 'full': onStatus('Questa gara è già piena (al massimo 4 giocatori) o è già partita.', 'err'); break;
    case 'err': onStatus(m.msg || 'Errore', 'err'); break;
    case 'bye':
    case 'lost':
      if (host) guestLost(L);
      else onlineLost(onl.hostName || 'L\'host');
      break;
  }
}

// griglia della gara online: i due giocatori vicini, i bot attorno (stesse auto, stessi nomi su tutti e due)
const HUMAN_COL = [[0xff8a1c, 0x27c3ea], [0x2a7bff, 0xffffff], [0x22c55e, 0x111111], [0xe11d48, 0xffffff]];
function onlineRoster() {
  const humans = [{ h: 'host', name: netName(), team: settings.f1Team, gt: myGt() }, ...guestList().map(g => ({ h: g.gid, name: g.name, team: g.team, gt: g.gt }))];
  const nH = humans.length, total = Math.max(nH, settings.raceBots + 1), nBots = total - nH;
  const start = Math.max(0, Math.min(total - nH, settings.raceStart - 1));
  const grid = IS_F1 ? f1Grid(settings.f1Team, Math.max(1, nBots)) : null;
  const R = [];
  let bi = 0;
  for (let slot = 0; slot < total; slot++) {
    const hi = slot - start;
    if (hi >= 0 && hi < nH) {
      const H = humans[hi], isHost = H.h === 'host', tm = IS_F1 ? teamById(H.team) : null, col = HUMAN_COL[hi] || HUMAN_COL[1];
      // GT: la GT3 e la livrea scelte da ciascuno (ospite con un gioco vecchio: Porsche colorata)
      const g = !IS_F1 ? H.gt : null, L = g && XCLS ? xList(CAR_CLASS)[g.k | 0] : g && g.gv === 'gt3r' && !IS_HYPER ? GT_LIVERIES[g.liv | 0] : null;
      const gOrig = !!g && (g.gv !== 'gt3r' || !L || L.primary == null);
      R.push({ human: H.h, name: H.name, teamId: tm ? tm.id : null, orig: g ? gOrig : !tm && isHost, gv: g ? g.gv : null,
        color: tm ? parseInt(tm.colors[0].slice(1), 16) : L && L.primary != null ? L.primary : col[0], accent: tm ? parseInt(tm.colors[1].slice(1), 16) : L && L.acc2 != null ? L.acc2 : col[1] });
    } else {
      if (IS_F1) { const e = grid[bi % grid.length]; R.push({ name: e.name, teamId: e.team.id, color: parseInt(e.team.colors[0].slice(1), 16), accent: parseInt(e.team.colors[1].slice(1), 16), bi }); }
      else { const D = DRIVERS[bi % DRIVERS.length]; R.push({ name: D[0], color: D[1], accent: D[2], bi }); }
      bi++;
    }
  }
  return R;
}
function onlineStart() {
  const R = onlineRoster();
  const out = 5 + 0.4 + Math.random() * 1.4;
  onl.roster = R;
  net.locked = true;          // a gara partita non entra nessun altro
  net.send({ k: 'start', roster: R, out });
  onlineBegin(R, 'host', out);
}
// si costruisce la gara dal proprio punto di vista: io = la mia vettura, l'altro (e per l'ospite i bot) = remote
function onlineBegin(R, role, out) {
  friends.set({ st: 'race' });
  const myId = role === 'host' ? 'host' : onl.me || 'g1';
  onl.roster = R;
  const roster = R.map(e => ({ name: e.human === myId ? 'TU' : e.name, color: e.color, accent: e.accent, team: e.teamId ? teamById(e.teamId) : null,
    me: e.human === myId, remote: e.human ? e.human !== myId : role === 'guest', bi: e.bi ?? 0, orig: !!e.orig, gv: e.gv || null }));
  // la tua vettura con gli stessi colori che vedono gli altri (GT: la GT e la livrea che ognuno ha scelto)
  const mine = R.find(e => e.human === myId);
  if (!IS_F1 && gtReady() && mine && !(mine.orig && (mine.gv || 'gt3r') === curGv())) {
    scene.remove(car.root); car = makeCar({ variant: mine.gv, ...(mine.orig ? {} : { primary: mine.color, accent: mine.accent }), ...(MINQ ? { lod: 'mid' } : {}) }); car.isMine = true; ultraCar(car, carEnv()); scene.add(car.root); onl.customCar = true;
  }
  if (garage) garage.active = false;
  introNext = false;
  net.resetRace();
  wk = null;
  startRaceGame(roster);
  if (countdown) countdown.out = out;
  feed(`GARA ONLINE CON ${R.filter(e => e.human && e.human !== myId).map(e => e.name).join(', ')}`, 'green');
}
// fine gara: si torna nella sala d'attesa (l'host può ripartire)
function onlineBackToLobby(fromHost = false) {
  if (!net) { goMenu(); return; }
  if (!fromHost && net.role === 'host') net.send({ k: 'lobby' });
  if (net.role === 'guest' && !fromHost) net.send({ k: 'left' });     // la sua vettura sparisce dalla gara degli altri
  net.locked = false;
  clearRace(); resetSession();
  mode = 'menu';
  $('results').classList.add('hidden'); $('pause').classList.add('hidden'); $('dnf').classList.add('hidden'); $('hud').classList.add('hidden');
  $('menu').classList.remove('hidden');
  if (net.role === 'host') sendPlayers();
  onLobbyView(true); onRefresh();
  onStatus(net.role === 'host' ? 'Premi VIA ALLA GARA per un\'altra gara' : `Aspetta che ${onl.hostName} dia il via.`, 'ok');
  showMenuPage('menuOnline');
  startAttract();
}
function onlineLeave() { if (net) { net.close(); net = null; } goMenu(); }
// l'altro si è scollegato: la sua vettura (e, per l'ospite, i bot) esce dalla gara; tu puoi finire
function onlineLost(who) {
  if (race && race.online && mode !== 'menu') {
    for (const c of race.cars) if (c.remote) { c.retired = true; c.gone = true; c.retireWhy = 'DISCONNESSO'; }
    feed(`${who.toUpperCase()} SI È SCOLLEGATO`, 'red');
    if (net) { net.close(); net = null; }
    return;
  }
  onStatus(`${who} ha chiuso la gara.`, 'err');
  if (net) { net.close(); net = null; }
}

// --- navigazione del menu (come F1 25: titolo › menu a riquadri › scuderia › circuito › impostazioni › caricamento › box › gara)
const MENU_PAGES = ['menuTitle', 'menuHome', 'menuOnline', 'menuFriends', 'menuTrack', 'menuRace', 'menuGarage', 'menuHub', 'menuSettings', 'menuHelp', 'menuCredits', 'menuRecords', 'menuChamp'];
function showMenuPage(id) {
  MENU_PAGES.forEach(p => $(p).classList.toggle('hidden', p !== id));
  if (garage) garage.active = id === 'menuGarage' || id === 'menuHub';
  if (id === 'menuHome') { homeArt(); if (!attract && mode === 'menu') startAttract(); }
}
const goHome = () => { sounds.ui && sounds.ui(); showMenuPage('menuHome'); };
// titolo: "premi un tasto" (tastiera, controller, mouse o tocco)
$('pressAny').textContent = isTouch ? 'TOCCA PER INIZIARE' : 'PREMI UN TASTO';
$('titleGo').addEventListener('click', goHome);
addEventListener('keydown', e => { if (!$('menuTitle').classList.contains('hidden') && !e.repeat && mode === 'menu') { e.preventDefault(); goHome(); } });
// riquadri del menu principale
$('playBtn').addEventListener('click', () => { settings.gameType = 'race'; settings.free = false; saveSettings(); openGarage(true); });
$('trialBtn').addEventListener('click', () => { settings.gameType = 'trial'; settings.free = false; saveSettings(); openGarage(true); });
// guida libera: niente gara né tempi, l'autostrada lunghissima, da soli o nel traffico (si sceglie la vettura, poi le opzioni)
$('freeBtn').addEventListener('click', () => { settings.gameType = 'trial'; settings.free = true; saveSettings(); openGarage(true); });
$('settingsBtn').addEventListener('click', () => showMenuPage('menuSettings'));
$('settingsTile').addEventListener('click', () => showMenuPage('menuSettings'));
$('helpBtn').addEventListener('click', () => showMenuPage('menuHelp'));
$('creditsBtn').addEventListener('click', () => showMenuPage('menuCredits'));
// --- i miei record: giro migliore per circuito e categoria (F1 / GT3), simulazione e arcade
let recMode = ARC() ? 'arc' : 'norm';
function carLabel() { return pubText(IS_HYPER ? (HY_LIVERIES.find(e => (e.model || 'gt3r') === curGv()) || HY_LIVERIES[0]).team : IS_F1 ? (teamById(settings.f1Team) || {}).name || 'F1' : XCLS ? CLS_NAME + ' ' + xLiv(CAR_CLASS).name : ((GT_LIVERIES[gtIdx()] || {}).team || '992 GT3 R')); }
function renderRecords() {
  document.querySelectorAll('#recTabs button').forEach(b => b.classList.toggle('sel', b.dataset.m === recMode));
  const arc = recMode === 'arc' ? '.arc' : '';
  const cls = [['gt', 'GT3', ''], ['f1', 'F1', '.f1'], ['kart', 'KART', '.kart'], ['moto', 'MOTOGP', '.moto'], ['indy', 'INDYCAR', '.indy'], ['nascar', 'NASCAR', '.nascar'], ['hyper', 'HYPERCAR', '.hyper'], ...(PUBLIC ? [] : [['f40', 'F40', '.f40'], ['uno', 'UNO TURBO', '.uno'], ['mul', 'MULTIPLA', '.mul'], ['yar', 'YARIS', '.yar'], ['mx5', 'MX-5', '.mx5'], ...Object.entries(ROAD_DB).map(([k, d]) => [k, d.short, '.' + k])]), ...(PUBLIC ? [] : Object.entries(CLASSICS).map(([k, c]) => [k, c.name.replace(/^\S+ /, ''), '.' + k]))];
  let html = '';
  for (const t of TRACKS) {
    const base = t.id && t.id !== 'nova' ? '.' + t.id : '';
    const { d } = outlinePath(t, 130, 74, 6);
    html += `<div class="recCard"><svg viewBox="0 0 130 74" aria-hidden="true"><path d="${d}" fill="none" stroke="#fff" stroke-width="3" stroke-linejoin="round"/></svg>
      <h3><span class="rcFlag">${trackFlagHTML(t)}</span>${t.name.toUpperCase()}</h3>`;
    for (const [c, label, k] of cls) {
      const key = base + k + arc;
      const b = store.get('novaf1.best.v3' + key), bs = store.get('novaf1.bestSectors.v3' + key) || [];
      const ideal = bs.length === 3 && bs.every(x => x != null) ? bs.reduce((a, x) => a + x, 0) : null;
      const date = b && b.date ? new Date(b.date).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
      html += `<div class="recRow"><span class="cls ${c}">${label}</span>
        <span class="tm${b ? '' : ' none'}">${b ? fmt(b.time) : '—'}</span><span class="dt">${date}${b && b.car ? '<br>' + b.car : ''}</span>`;
      if (b) {
        const sec = (b.sectors || []).map((x, i) => x == null ? '' : `<span>S${i + 1} <em>${x.toFixed(3)}</em></span>`).join('');
        html += `<span class="sec">${sec}</span><span class="sec">${ideal && ideal < b.time - 0.001 ? `<span>GIRO IDEALE <b>${fmt(ideal)}</b></span>` : ''}
          <button class="del" data-key="${key}">✕ cancella</button></span>`;
      } else html += `<span class="sec">Nessun giro valido</span>`;
      html += '</div>';
    }
    html += '</div>';
  }
  $('recGrid').innerHTML = html;
  $('recGrid').querySelectorAll('.del').forEach(btn => btn.addEventListener('click', () => {
    if (!confirm('Cancellare questo record (e il suo fantasma)?')) return;
    const k = btn.dataset.key;
    try { localStorage.removeItem('novaf1.best.v3' + k); localStorage.removeItem('novaf1.bestSectors.v3' + k); } catch (e) { /* niente */ }
    if (k === recKey()) { best = null; bestSectors = [null, null, null]; }
    renderRecords(); $('menuBest').textContent = best ? fmt(best.time) : '—';
  }));
}
function openRecords() { sounds.ui && sounds.ui(); renderRecords(); showMenuPage('menuRecords'); }
$('recordsBtn').addEventListener('click', openRecords);
// copia di sicurezza di record, fantasmi, campionato e impostazioni (sul telefono, togliendo l'icona
// dalla schermata home si perde tutto): un file .json da tenere e da ricaricare quando serve
$('recSave').addEventListener('click', async () => {
  const data = { game: 'nova-grand-prix', date: new Date().toISOString(), items: {} };
  try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('novaf1.')) data.items[k] = localStorage.getItem(k); } } catch (e) { /* niente */ }
  const name = `nova-gp-record-${new Date().toISOString().slice(0, 10)}.json`;
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  // sul telefono: "Condividi" (Salva su File, iCloud, WhatsApp...); altrove: scaricamento
  try {
    const file = new File([blob], name, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'Nova Grand Prix · record' }); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
});
$('recLoad').addEventListener('click', () => $('recFile').click());
$('recFile').addEventListener('change', async e => {
  const f = e.target.files && e.target.files[0]; e.target.value = '';
  if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    if (!data || data.game !== 'nova-grand-prix' || !data.items) throw new Error('file non valido');
    const n = Object.keys(data.items).length;
    if (!confirm(`Ripristinare la copia del ${String(data.date || '').slice(0, 10)} (${n} voci)? I record con lo stesso circuito e vettura vengono sostituiti da quelli della copia, se migliori.`)) return;
    for (const [k, v] of Object.entries(data.items)) {
      if (!k.startsWith('novaf1.')) continue;
      // record: si tiene il migliore tra quello attuale e quello della copia
      if (k.startsWith('novaf1.best.v3')) { const cur = store.get(k), nw = JSON.parse(v); if (cur && nw && cur.time <= nw.time) continue; }
      localStorage.setItem(k, v);
    }
    location.reload();
  } catch (err) { alert('Non riesco a leggere questo file: ' + (err.message || err)); }
});
$('recChip').addEventListener('click', openRecords);
document.querySelectorAll('#recTabs button').forEach(b => b.addEventListener('click', () => { recMode = b.dataset.m; renderRecords(); }));
$('recordsBack').addEventListener('click', () => showMenuPage('menuHome'));

// ---------------- CAMPIONATO: più gare di fila sulle piste del calendario, punti F1 (25-18-15-12-10-8-6-4-2-1,
// +1 al giro più veloce se nei primi 10), classifica piloti e (in F1) costruttori. Salvato sul dispositivo:
// si può smettere e riprendere quando si vuole. Uno per categoria (F1 e GT3).
const CH_KEY = 'novaf1.champ.v1' + (CLS_KEY || '.gt');
let champ = store.get(CH_KEY);
const champSave = () => store.set(CH_KEY, champ);
// calendario del campionato: le piste del 2026 in ordine di gara; con meno gare se ne prendono di distribuite su tutta la stagione
const SEASON = TRACKS.filter(t => t.id !== 'nova' && t.round).map(t => t.id);
const champCal = n => n >= SEASON.length ? SEASON.slice() : Array.from({ length: n }, (_, i) => SEASON[Math.floor(i * SEASON.length / n + SEASON.length / n / 2)]);
const chNew = { cal: Math.min(6, SEASON.length), laps: 5, bots: Math.min(21, Math.max(5, settings.raceBots)), strength: settings.raceStrength, osq: true };
const trackLabel = id => { const t = TRACKS.find(x => x.id === id) || TRACKS[0]; return t.name.toUpperCase(); };
function champTables() {
  const names = Object.keys(champ.pts);
  const drv = names.map(n => ({ n, pts: champ.pts[n] || 0, w: champ.wins[n] || 0, info: champ.info[n] || {} }))
    .sort((a, b) => b.pts - a.pts || b.w - a.w);
  const teams = {};
  if (IS_F1) for (const d of drv) if (d.info.team) { const t = teams[d.info.team] || (teams[d.info.team] = { n: d.info.team, pts: 0, w: 0, col: d.info.teamColor }); t.pts += d.pts; t.w += d.w; }
  return { drv, teams: Object.values(teams).sort((a, b) => b.pts - a.pts || b.w - a.w) };
}
function renderChamp() {
  const B = $('champBody');
  const chips = (key, opts, fmtv) => `<div class="chChips">${opts.map(v => `<button data-k="${key}" data-v="${v}" class="${chNew[key] === v ? 'sel' : ''}">${fmtv(v)}</button>`).join('')}</div>`;
  if (!champ) {
    $('champTitle').textContent = 'NUOVO CAMPIONATO';
    $('champSteps').innerHTML = `<b class="on">${CLS_NAME}</b>`;
    B.className = 'champBody setup';
    B.innerHTML = `<div class="chCard">
      <div class="chOpt"><div><b>CALENDARIO</b><small>${champCal(chNew.cal).map(trackLabel).join(' · ')}</small></div>${chips('cal', [...new Set([3, 6, 12, SEASON.length].filter(v => v <= SEASON.length))], v => v === SEASON.length && v > 12 ? 'TUTTE (' + v + ')' : v + ' GARE')}</div>
      <div class="chOpt"><div><b>GIRI PER GARA</b><small>${chNew.laps >= 8 ? 'con soste ai box' : 'gare sprint'}</small></div>${chips('laps', [3, 5, 8, 12], v => v)}</div>
      <div class="chOpt"><div><b>AVVERSARI</b><small>${chNew.bots + 1} vetture in griglia</small></div>${chips('bots', [5, 9, 15, 21], v => v)}</div>
      <div class="chOpt"><div><b>LIVELLO IA</b><small>${tier(chNew.strength)}</small></div>${chips('strength', [40, 60, 80, 100, 110, 125, 140], v => v)}</div>
      <div class="chOpt"><div><b>QUALIFICA</b><small>${chNew.osq ? 'un giro secco decide la griglia' : 'partenza dal fondo'}</small></div>${chips('osq', [true, false], v => v ? 'SÌ' : 'NO')}</div>
    </div>`;
    B.querySelectorAll('[data-k]').forEach(b => b.addEventListener('click', () => {
      const k = b.dataset.k, v = b.dataset.v;
      chNew[k] = k === 'osq' ? v === 'true' : +v;
      sounds.ui && sounds.ui(); renderChamp();
    }));
    $('champGo').textContent = 'INIZIA CAMPIONATO ›';
    $('champHint').textContent = 'Meteo e ora del giorno: quelli delle impostazioni';
    return;
  }
  const N = champ.cal.length, { drv, teams } = champTables();
  $('champTitle').textContent = champ.done ? 'CAMPIONATO CONCLUSO' : `CAMPIONATO · GARA ${champ.round + 1} DI ${N}`;
  $('champSteps').innerHTML = `<b class="on">${CLS_NAME}</b> · ${champ.laps} giri · IA ${champ.strength}`;
  B.className = 'champBody';
  let html = '';
  if (champ.done && drv[0]) html += `<div class="chChamp"><small>${drv[0].n === 'TU' ? 'SEI CAMPIONE!' : 'CAMPIONE'}</small><b>🏆 ${drv[0].n === 'TU' ? 'TU' : drv[0].n} · ${drv[0].pts} PUNTI</b></div>`;
  html += '<div class="chCard"><h3>CALENDARIO</h3>';
  champ.cal.forEach((id, k) => {
    const r = champ.results[k];
    let res = '';
    if (r) { const me = r.order.findIndex(o => o.n === 'TU'); res = `${me >= 0 ? (r.order[me].r ? 'RIT.' : (me + 1) + '°') : ''}`; }
    else if (k === champ.round && !champ.done) res = 'PROSSIMA';
    html += `<div class="chRound${k === champ.round && !champ.done ? ' next' : ''}"><span class="n">${k + 1}</span><span><b>${trackLabel(id)}</b>${r ? `<small>vince ${r.order[0].n}${r.fl ? ` · giro veloce ${r.fl}` : ''}</small>` : ''}</span><span class="res">${res}</span></div>`;
  });
  html += `<div class="chOpt" style="margin-top:8px"><span></span><div class="chChips"><button id="champQuit">${champ.done ? 'CANCELLA' : 'ABBANDONA'}</button></div></div></div>`;
  const row = (k, name, col, sub, w, pts, me) => `<div class="r${me ? ' me' : ''}"><span class="p">${k}</span><i style="background:${col}"></i><span>${name}${sub ? `<span class="tm">${sub}</span>` : ''}</span><span class="w">${w ? w + (w === 1 ? ' vittoria' : ' vittorie') : ''}</span><span class="pt">${pts} PT</span></div>`;
  const hex = c => typeof c === 'number' ? '#' + c.toString(16).padStart(6, '0') : c || '#888';
  html += `<div><div class="chCard chTable"><h3>PILOTI</h3>${drv.length ? drv.map((d, i) => row(i + 1, d.n, hex(d.info.color), d.info.team, d.w, d.pts, d.n === 'TU')).join('') : '<small style="color:var(--muted)">Ancora nessuna gara: i punti arrivano dopo la prima.</small>'}</div>`;
  if (teams.length) html += `<div class="chCard chTable" style="margin-top:12px"><h3>COSTRUTTORI</h3>${teams.map((t, i) => row(i + 1, t.n, hex(t.col), '', t.w, t.pts, IS_F1 && teamById(champ.team) && teamById(champ.team).name === t.n)).join('')}</div>`;
  html += '</div>';
  B.innerHTML = html;
  $('champQuit').addEventListener('click', () => {
    if (!confirm(champ.done ? 'Cancellare questo campionato?' : 'Abbandonare il campionato? I punti andranno persi.')) return;
    champ = null; try { localStorage.removeItem(CH_KEY); } catch (e) { /* niente */ }
    renderChamp();
  });
  $('champGo').textContent = champ.done ? 'NUOVO CAMPIONATO ›' : `GARA ${champ.round + 1}: ${trackLabel(champ.cal[champ.round])} ›`;
  $('champHint').textContent = champ.done ? '' : `${N - champ.round} ${N - champ.round === 1 ? 'gara' : 'gare'} alla fine`;
}
function openChamp() { sounds.ui && sounds.ui(); renderChamp(); showMenuPage('menuChamp'); }
function champGo() {
  if (!champ) {
    champ = { v: 1, cal: champCal(chNew.cal), round: 0, laps: chNew.laps, bots: chNew.bots, strength: chNew.strength, osq: chNew.osq,
      team: IS_F1 ? settings.f1Team : null, grid: IS_F1 ? f1Grid(settings.f1Team, chNew.bots).map(e => ({ name: e.name, team: e.team.id })) : null,
      results: [], pts: {}, wins: {}, info: {}, done: false };
    champSave();
  } else if (champ.done) { champ = null; try { localStorage.removeItem(CH_KEY); } catch (e) { /* niente */ } renderChamp(); return; }
  const id = champ.cal[champ.round];
  Object.assign(settings, { gameType: 'race', raceLaps: champ.laps, raceBots: champ.bots, raceStrength: champ.strength, weekend: champ.osq ? 'osq' : 'race', raceStart: champ.bots + 1 });
  if (IS_F1 && champ.team) settings.f1Team = champ.team;
  if (id !== settings.track) {
    settings.track = id; saveSettings();
    try { sessionStorage.setItem('novaf1.next', 'champ'); } catch (e) { /* niente */ }
    showLoading(() => location.reload(), 0);
    return;
  }
  saveSettings();
  showLoading(champHub, 1700);
}
// box del weekend di campionato: stessa griglia (piloti e scuderie) in tutte le gare
function champHub() {
  if (!champ || champ.done) { openChamp(); return; }
  wk = { grid: champ.grid ? champ.grid.map(e => ({ name: e.name, team: teamById(e.team) })) : null, quali: null, startPos: null, botOrder: null, champ: true };
  openHub();
}
// a fine gara: punti e classifica (una volta sola per gara; rigiocarla non conta più)
function champRecord() {
  if (!wk || !wk.champ || !champ || champ.done || !race || race.champRec || race.online) return;
  race.champRec = true;
  const st = race.standings(), fl = fastestLap(), order = [];
  st.forEach((c, i) => {
    const key = c.isPlayer ? 'TU' : c.name;
    const p = c.retired || c.dsq ? 0 : (POINTS[i] || 0) + (fl === c && i < 10 ? 1 : 0);
    champ.pts[key] = (champ.pts[key] || 0) + p;
    if (i === 0 && !c.retired && !c.dsq) champ.wins[key] = (champ.wins[key] || 0) + 1;
    champ.info[key] = { color: c.color, team: c.team ? c.team.name : null, teamColor: c.team ? c.team.colors[0] : null };
    order.push({ n: key, p, r: !!(c.retired || c.dsq) });
  });
  champ.results.push({ track: champ.cal[champ.round], order, fl: fl ? (fl.isPlayer ? 'TU' : fl.name) : null });
  champ.round++;
  if (champ.round >= champ.cal.length) champ.done = true;
  champSave();
  wk.champ = false;
}
$('champBtn').addEventListener('click', openChamp);
$('champBack').addEventListener('click', () => showMenuPage('menuHome'));
$('champGo').addEventListener('click', () => { sounds.ui && sounds.ui(); champGo(); });
$('resChamp').addEventListener('click', () => { goMenu(); openChamp(); });
['settingsBack', 'helpBack', 'creditsBack'].forEach(id => $(id).addEventListener('click', () => showMenuPage('menuHome')));
$('garageBtn').addEventListener('click', () => openGarage(false));
$('garageBack').addEventListener('click', () => { $('tuneBox').classList.add('hidden'); showMenuPage('menuHome'); });
function homeArt() {
  const t = TRACKS.find(x => x.id === settings.track) || TRACKS[0];
  const { d, start } = outlinePath(t, 300, 170, 10);
  $('tileMap').innerHTML = `<svg viewBox="0 0 300 170" aria-hidden="true"><path d="${d}" fill="none" stroke="rgba(0,0,0,0.35)" stroke-width="12" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="#fff" stroke-width="5" stroke-linejoin="round"/><circle cx="${start[0]}" cy="${start[1]}" r="7" fill="#141414"/></svg>`;
}

// ---------------- GRAN PREMIO · 2: circuito (cambiarlo ricarica la pagina con la schermata di caricamento)
const trackRecord = id => store.get('novaf1.best.v3' + keyOf(id) + (ARC() ? '.arc' : ''));
let wizTrack = settings.track;
function renderTrackList() {
  const box = $('trackCards');
  box.innerHTML = '';
  // guida libera: solo i posti per girare liberi (autostrada e città); nelle gare la città non c'è
  for (const t of TRACKS.filter(t => (settings.free ? t.id === 'autostrada' || t.freeOnly : !t.freeOnly))) {
    const b = document.createElement('button');
    b.className = 'trackCardBig' + (t.id === wizTrack ? ' sel' : '');
    b.dataset.track = t.id;
    const { d, start } = outlinePath(t, 300, 170, 12);
    const rec = trackRecord(t.id);
    b.innerHTML = `<span class="tcFlag">${trackFlagHTML(t)}</span>${t.round ? `<span class="tcRound">GARA ${t.round}</span>` : ''}
      <svg viewBox="0 0 300 170" aria-hidden="true"><path d="${d}" fill="none" stroke="rgba(0,0,0,0.6)" stroke-width="12" stroke-linejoin="round"/>
      <path d="${d}" fill="none" stroke="#fff" stroke-width="5" stroke-linejoin="round"/><circle cx="${start[0]}" cy="${start[1]}" r="8" fill="#ff8a1c"/></svg>
      <b>${t.name.toUpperCase()}</b><small>${t.place}</small>
      <span class="tcMeta"><span><b>${t.km}</b>KM</span><span><b>${t.corners}</b>CURVE</span><span class="tcRec"><b>${rec ? fmt(rec.time) : '—'}</b>RECORD</span></span>
      <em>${t.info}</em>`;
    b.addEventListener('click', () => { if (wizTrack === t.id) { trackContinue(); return; } wizTrack = t.id; sounds.ui && sounds.ui(); renderTrackList(); });
    box.appendChild(b);
  }
  const t = TRACKS.find(x => x.id === wizTrack);
  $('trackHint').textContent = t ? t.name + ' · ' + t.place : '';
  // la pista scelta in vista (sono tante: si scorrono di lato, anche con la rotellina del mouse)
  const sel = box.querySelector('.sel'); if (sel) requestAnimationFrame(() => sel.scrollIntoView({ inline: 'center', block: 'nearest' }));
  if (!box.dataset.wheel) { box.dataset.wheel = 1; box.addEventListener('wheel', e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { box.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false }); }
}
function openTrackPage() { if (settings.free) { wizTrack = settings.track === 'citta' ? 'citta' : 'autostrada'; renderTrackList(); showMenuPage('menuTrack'); return; } wizTrack = settings.track; renderTrackList(); showMenuPage('menuTrack'); }
function trackContinue() {
  if (wizTrack !== settings.track) {
    settings.track = wizTrack; saveSettings();
    try { sessionStorage.setItem('novaf1.next', 'setup'); } catch (e) { /* niente */ }
    showLoading(() => location.reload(), 0);
    return;
  }
  openSetup();
}
$('trackNext').addEventListener('click', trackContinue);
$('trackBack').addEventListener('click', () => openGarage(true));
function openTrackPicker() { openTrackPage(); }

// opzioni del modello del giocatore: in F1 la livrea della scuderia scelta
// colore della carrozzeria del giocatore (per la vernice lasciata sui muri)
function playerPaint() { if (race && race.player && race.player.color != null && !IS_F1) return race.player.color; const t = IS_F1 && teamById(settings.f1Team); return (t && t.colors && t.colors[0]) || 0xff8a1c; }
function playerCarOpts(extra = {}) { const lo = MINQ ? { lod: 'mid' } : {}; return IS_F1 ? { team: teamById(settings.f1Team), ...lo, ...extra } : { ...gtOpts(), ...lo, ...extra }; }
// GT: quale GT3 guidi (Porsche con le sue livree, Ferrari 296, Mercedes SLS, BMW M4)
function gtOpts() {
  if (XCLS) { const K = xLiv(CAR_CLASS); return K.primary != null ? { primary: K.primary, accent: K.acc2 } : {}; }
  const v = curGv();
  if (v !== 'gt3r') return { variant: v };
  if (IS_HYPER) return {};
  const L = GT_LIVERIES[porscheLiv()];
  return L && L.primary != null ? { primary: L.primary, accent: L.acc2 } : {};
}

// ---------------- GRAN PREMIO · 3: impostazioni a schede (SESSIONE · WEEKEND · REGOLE · AIUTI)
const tier = v => v <= 20 ? 'VELOCE' : v <= 45 ? 'ESPERTO' : v <= 70 ? 'PRO' : v <= 90 ? 'CAMPIONE' : v <= 100 ? 'LEGGENDA' : v <= 110 ? 'ALIENO' : v <= 125 ? 'SUPER ALIENO' : 'IMBATTIBILE';
const TABS = [['sess', 'SESSIONE'], ['week', 'WEEKEND'], ['rules', 'REGOLE'], ['assist', 'AIUTI']];
let setTab = 'sess', pendingReload = false;
const PRESETS = [
  ['PRINCIPIANTE', { auto: true, tc: true, abs: true, line: 'full' }],
  ['ESPERTO', { auto: true, tc: true, abs: true, line: 'brake' }],
  ['PROFESSIONISTA', { auto: false, tc: true, abs: true, line: 'off' }],
  ['CAMPIONE', { auto: false, tc: false, abs: false, line: 'off' }],
];
const presetIdx = () => PRESETS.findIndex(([, p]) => Object.keys(p).every(k => settings[k] === p[k]));
const cyc = (arr, v, d) => arr[(arr.indexOf(v) + d + arr.length) % arr.length];
const clampS = (k, v, lo, hi) => { settings[k] = Math.max(lo, Math.min(hi, v)); };
function setRows() {
  const S = settings, trial = S.gameType === 'trial', R = [];
  const km = (S.raceLaps * track.length / 1000).toFixed(1).replace('.', ',');
  if (setTab === 'sess') {
    if (!trial && !(TRACKS.find(x => x.id === S.track) || {}).rally) R.push({ l: 'QUALIFICA', v: S.weekend === 'osq' ? 'SÌ · QUALIFICA SECCA' : 'NO · SOLO GARA', s: S.weekend === 'osq' ? 'un giro lanciato decide la griglia' : 'scegli tu la posizione di partenza', f: () => { S.weekend = S.weekend === 'osq' ? 'race' : 'osq'; } });
    const RALLY = !!(TRACKS.find(x => x.id === S.track) || {}).rally;
    if (!trial && RALLY) {
      // prova speciale di rally: regole vere (si parte uno alla volta, vince il tempo più basso) o gara di gruppo
      const rr = S.rallyRules !== 'gara';
      R.push({ l: 'REGOLE', v: rr ? 'RALLY · PARTENZE A INTERVALLI' : 'GARA · TUTTI INSIEME', s: rr ? 'come nel mondiale: si parte uno alla volta, vince chi ci mette meno' : 'partenza di gruppo sulla strada stretta: vince chi arriva primo', f: () => { S.rallyRules = rr ? 'gara' : 'rally'; } });
      if (rr) {
        R.push({ l: 'INTERVALLO', v: `${S.rallyGap || 30} s`, s: 'tra una partenza e l\'altra (nel mondiale 2 minuti)', f: d => { S.rallyGap = cyc([15, 30, 60, 120], S.rallyGap || 30, d); } });
        R.push({ l: 'TUO ORDINE DI PARTENZA', v: { first: 'PRIMO', mid: 'IN MEZZO', last: 'ULTIMO' }[S.rallyOrder || 'last'], s: (S.rallyOrder || 'last') === 'first' ? 'strada libera, ma non sai i tempi degli altri' : 'parti sapendo i tempi da battere (e c\'è da aspettare il tuo turno)', f: d => { S.rallyOrder = cyc(['first', 'mid', 'last'], S.rallyOrder || 'last', d); } });
      }
      R.push({ l: 'AVVERSARI', v: String(S.raceBots), s: `${S.raceBots + 1} equipaggi`, f: d => { clampS('raceBots', S.raceBots + d, 1, MAX_BOTS); S.raceStart = Math.min(S.raceStart, S.raceBots + 1); } });
      R.push({ l: 'LIVELLO IA', v: String(S.raceStrength), s: tier(S.raceStrength) + ' · da 0 a 140', f: d => clampS('raceStrength', S.raceStrength + d * 5, 1, 140) });
      if (!rr) R.push({ l: 'POSIZIONE IN GRIGLIA', v: S.raceStart + '°', s: S.raceStart === 1 ? 'in testa' : `di ${S.raceBots + 1}`, f: d => clampS('raceStart', S.raceStart + d, 1, S.raceBots + 1) });
    }
    if (!trial && !RALLY) {
      R.push({ l: 'DURATA GARA', v: `${S.raceLaps} ${S.raceLaps === 1 ? 'GIRO' : 'GIRI'}`, s: `${km} km${S.raceLaps >= 8 ? ' · con soste ai box' : ''}`, f: d => clampS('raceLaps', S.raceLaps + d, 1, 30) });
      R.push({ l: 'AVVERSARI', v: String(S.raceBots), s: `${S.raceBots + 1} vetture in griglia`, f: d => { clampS('raceBots', S.raceBots + d, 1, MAX_BOTS); S.raceStart = Math.min(S.raceStart, S.raceBots + 1); } });
      if (!isTouch) R.push({ l: 'SCHERMO DIVISO', v: S.split ? 'SÌ · 2 GIOCATORI' : 'NO · 1 GIOCATORE', s: S.split ? `due controller: il primo a sinistra, il secondo a destra (collegati: ${connectedPads().length})` : 'due giocatori sullo stesso schermo, con due controller', f: () => { S.split = !S.split; if (S.split) S.wec = false; } });
      if (!isTouch && S.split) { const L = p2Choices(); R.push({ l: 'VETTURA GIOCATORE 2', v: L[(S.p2Car | 0) % L.length].label, s: 'la vettura di chi gioca a destra', f: d => { S.p2Car = (((S.p2Car | 0) + d) % L.length + L.length) % L.length; } }); }
      if (WEC_OK && !PUBLIC && !ARC() && !(S.split && !isTouch)) R.push({ l: 'GARA WEC', v: S.wec ? 'SÌ · HYPERCAR + GT3' : 'NO', s: S.wec ? 'metà griglia per categoria, classifica per classe' : 'come a Le Mans: Hypercar e GT3 nella stessa gara', f: () => { S.wec = !S.wec; } });
      R.push({ l: 'LIVELLO IA', v: String(S.raceStrength), s: tier(S.raceStrength) + ' · da 0 a 140 (oltre 110 più forti che in F1 25)', f: d => clampS('raceStrength', S.raceStrength + d * 5, 1, 140) });
      if (S.weekend !== 'osq') R.push({ l: 'POSIZIONE IN GRIGLIA', v: S.raceStart + '°', s: S.raceStart === 1 ? 'pole position' : `di ${S.raceBots + 1}`, f: d => clampS('raceStart', S.raceStart + d, 1, S.raceBots + 1) });
    }
    if (RALLY) R.push({ l: 'GOMME', v: { asfalto: 'DA ASFALTO', neve: 'INVERNALI', chiodate: 'CHIODATE' }[S.rallyTyre || 'neve'], s: { asfalto: 'le migliori sull\'asciutto, sul ghiaccio non tengono', neve: 'il compromesso di Monte Carlo: bene su neve e ghiaccio, buone sull\'asciutto', chiodate: 'sul ghiaccio tengono tre volte tanto, sull\'asciutto scivolano' }[S.rallyTyre || 'neve'], f: d => { S.rallyTyre = cyc(['asfalto', 'neve', 'chiodate'], S.rallyTyre || 'neve', d); } });
    R.push({ l: 'ORA DEL GIORNO', v: TOD_NAME[S.tod] || 'GIORNO', s: 'giorno, tramonto o notturna coi fari', f: () => { S.tod = nextTod(S.tod); pendingReload = true; } });
    R.push({ l: 'METEO', v: WX_NAMES[S.weather || 'dry'], s: S.weather === 'heavy' ? 'tanta acqua: gomme da bagnato, spruzzi, poca visibilità' : S.weather === 'light' ? 'pista umida: gomme intermedie' : S.weather === 'change' ? 'si parte asciutti, a metà gara arriva la pioggia: decidi tu quando rientrare per le gomme da bagnato' : 'pista asciutta, gomme slick',
      f: d => { S.weather = cyc(['dry', 'change', 'light', 'heavy'], S.weather || 'dry', d); S.raceTyre = S.weather === 'heavy' ? 'W' : S.weather === 'light' ? 'I' : 'M'; pendingReload = true; } });
    if (trial && settings.free && settings.track !== 'citta') R.push({ l: 'TRAFFICO', v: S.traffic !== false ? 'SÌ · MACCHINE IN CORSIA' : 'NO · DA SOLO', s: S.traffic !== false ? 'utilitarie che viaggiano nelle tre corsie, piano a destra e veloci a sinistra' : 'l\'autostrada tutta per te', f: () => { S.traffic = S.traffic === false; } });
    if (trial && settings.free && settings.track === 'citta') R.push({ l: 'TRAFFICO', v: S.traffic !== false ? 'SÌ · MACCHINE IN CITTÀ' : 'NO · DA SOLO', s: S.traffic !== false ? 'macchine che girano per le vie, si fermano ai semafori e ti stanno dietro' : 'la città tutta per te', f: () => { S.traffic = S.traffic === false; } });
    if (trial && !settings.free) R.push({ l: 'FANTASMA DEL RECORD', v: S.ghost ? 'SÌ' : 'NO', s: 'la vettura trasparente del tuo giro migliore', f: () => { S.ghost = !S.ghost; } });
  } else if (setTab === 'week') {
    R.push({ l: 'FORMATO DEL WEEKEND', v: S.weekend === 'osq' ? 'QUALIFICA SECCA + GARA' : 'SOLO GARA', s: S.weekend === 'osq' ? 'un solo giro lanciato decide la griglia' : 'scegli tu la posizione di partenza', f: () => { S.weekend = S.weekend === 'osq' ? 'race' : 'osq'; } });
    R.push({ l: 'GOMME DI PARTENZA', v: COMPOUNDS[S.raceTyre].name.toUpperCase(), s: 'morbide: più aderenza, durano meno', f: d => { S.raceTyre = cyc(TYRES_ALL, S.raceTyre, d); } });
    R.push({ l: 'SOSTE AI BOX', v: S.raceLaps >= 8 ? 'SÌ' : 'NO', s: 'nelle gare da 8 giri in su', f: null });
  } else if (setTab === 'rules') {
    R.push({ l: ARC() ? 'SALUTE' : 'DANNI', v: { sim: ARC() ? 'NORMALE' : 'SIMULAZIONE', reduced: ARC() ? 'RESISTENTE' : 'RIDOTTI', cosmetic: 'SOLO ESTETICI' }[S.damage], s: 'urti contro muri e vetture', f: d => { S.damage = cyc(['sim', 'reduced', 'cosmetic'], S.damage, d); } });
    R.push({ l: 'LIMITI DELLA PISTA', v: ARC() ? '+2 S' : 'GIRO CANCELLATO', s: 'quattro ruote oltre i cordoli', f: null });
    R.push({ l: 'SAFETY CAR', v: trial ? 'NO' : 'SÌ', s: 'dopo gli incidenti con vetture ferme in pista', f: null });
    if (ARC()) {
      R.push({ l: 'SCIA', v: TOW_NAMES[S.arcTow].toUpperCase(), s: 'aspirazione dietro le altre vetture', f: d => { S.arcTow = (S.arcTow + d + 3) % 3; } });
      R.push({ l: 'EFFETTO ELASTICO', v: RUBBER_NAMES[S.arcRubber].toUpperCase(), s: 'i bot aspettano chi è indietro', f: d => { S.arcRubber = (S.arcRubber + d + 3) % 3; } });
    }
  } else {
    const pi = presetIdx();
    R.push({ l: 'LIVELLO DI GUIDA', v: pi >= 0 ? PRESETS[pi][0] : 'PERSONALIZZATO', s: 'imposta tutti gli aiuti insieme', f: d => { const n = PRESETS.length, k = pi < 0 ? (d > 0 ? 0 : n - 1) : (pi + d + n) % n; Object.assign(S, PRESETS[k][1]); } });
    R.push({ l: 'VIBRAZIONE', v: S.vibra === false ? 'NO' : 'SÌ', s: 'cordoli, frenate, slittamenti e urti nelle mani (telefono, volante, controller)', f: () => { S.vibra = S.vibra === false; if (S.vibra !== false) { if (input.usingPad) padRumble(input.padSlot, 120, 0.8, 0.8); else buzz(80); } } });
    R.push({ l: 'CAMBIO', v: S.auto ? 'AUTOMATICO' : 'MANUALE', s: 'manuale: E / Q, dorsali o palette', f: () => { S.auto = !S.auto; } });
    R.push({ l: 'CONTROLLO DI TRAZIONE', v: S.tc ? 'SÌ' : 'NO', s: 'limita il pattinamento in uscita', f: () => { S.tc = !S.tc; } });
    R.push({ l: 'ABS', v: S.abs ? 'SÌ' : 'NO', s: 'impedisce il bloccaggio in frenata', f: () => { S.abs = !S.abs; } });
    R.push({ l: 'LINEA IDEALE', v: S.line === 'full' ? 'COMPLETA' : S.line === 'brake' ? 'SOLO FRENATE' : 'NO', s: 'verde accelera, rosso frena', f: d => { S.line = cyc(['full', 'brake', 'off'], S.line, d); } });
    if (isTouch) R.push({ l: 'STERZO', v: S.steer === 'tilt' ? 'INCLINAZIONE' : 'FRECCE', s: 'inclinando il telefono o con ◀ ▶', f: () => { S.steer = S.steer === 'tilt' ? 'buttons' : 'tilt'; if (S.steer === 'tilt') { tiltFallback = false; input.requestTilt(); } applyTilt(); } });
  }
  return R;
}
function refreshRaceSetup() {
  const S = settings, trial = S.gameType === 'trial';
  if (trial && setTab === 'week') setTab = 'sess';
  const tabs = TABS.filter(([id]) => !(trial && id === 'week'));
  $('setTabs').innerHTML = tabs.map(([id, n]) => `<button class="tabBtn${id === setTab ? ' sel' : ''}" data-tab="${id}">${n}</button>`).join('');
  $('setTabs').querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => { setTab = b.dataset.tab; sounds.ui && sounds.ui(); refreshRaceSetup(); }));
  const rows = setRows();
  $('setRows').innerHTML = rows.map((r, k) => `<div class="srow${r.f ? '' : ' info'}"><span class="sl">${r.l}<small>${r.s || ''}</small></span>${r.f ? `<button class="sa" data-r="${k}:-1">‹</button><button class="sv" data-r="${k}:1">${r.v}</button><button class="sa" data-r="${k}:1">›</button>` : `<b class="sv">${r.v}</b>`}</div>`).join('');
  $('setRows').querySelectorAll('[data-r]').forEach(b => b.addEventListener('click', () => {
    const [k, d] = b.dataset.r.split(':').map(Number);
    rows[k].f(d); saveSettings(); refreshSettings(); sounds.ui && sounds.ui(); refreshRaceSetup();
  }));
  // riepilogo a lato
  const t = TRACKS.find(x => x.id === settings.track) || TRACKS[0], { d } = outlinePath(t, 220, 120, 8);
  const tm = IS_F1 ? teamById(settings.f1Team) : null;
  const who = ARC() ? `F1 CARTOON${tm ? ' · ' + tm.name : ''}` : tm ? `F1 2026 · ${tm.name}` : 'GT3 · PORSCHE 992 GT3 R';
  const sw = tm ? `<i class="sw" style="background:linear-gradient(135deg, ${tm.colors[0]} 0 55%, ${tm.colors[1]} 55% 80%, ${tm.colors[2]} 80%)"></i>` : '';
  $('setSide').innerHTML = `<svg viewBox="0 0 220 120" aria-hidden="true"><path d="${d}" fill="none" stroke="#fff" stroke-width="4" stroke-linejoin="round"/></svg>
    <b>${track.name.toUpperCase()}</b><span class="who">${sw}${who}</span>
    ${settings.free ? `<span class="sum">Guida libera · ${settings.track === 'citta' ? 'Nova City' + (S.traffic !== false ? ' nel traffico' : ', da solo') : S.traffic !== false ? 'nel traffico' : 'da solo'} · niente tempi</span>` : trial ? '<span class="sum">Prova a tempo · giri liberi contro il tuo record</span>' : `<span class="sum">${S.weekend === 'osq' ? 'Qualifica secca + gara' : 'Solo gara'} · ${S.raceLaps} ${S.raceLaps === 1 ? 'giro' : 'giri'} · ${S.raceBots + 1} vetture · IA ${S.raceStrength}</span>
    <div class="gpCars">${Array.from({ length: S.raceBots + 1 }, (_, k) => `<i class="${S.weekend !== 'osq' && k + 1 === S.raceStart ? 'me' : ''}"></i>`).join('')}</div>`}`;
  $('raceTitle').textContent = (settings.free ? 'GUIDA LIBERA' : trial ? 'PROVA A TEMPO' : 'GRAN PREMIO') + ' · IMPOSTAZIONI';
  $('setupHint').textContent = '';
}
const cycleTab = d => { const tabs = TABS.filter(([id]) => !(settings.gameType === 'trial' && id === 'week')).map(t => t[0]); setTab = cyc(tabs, setTab, d); refreshRaceSetup(); };
function openSetup() { pendingReload = false; refreshDriveMode(); refreshRaceSetup(); showMenuPage('menuRace'); }
$('raceBack').addEventListener('click', () => openTrackPage());
// avanti: schermata di caricamento e poi il box del weekend
$('raceStartBtn').addEventListener('click', () => {
  wk = null;
  if (pendingReload) {
    try { sessionStorage.setItem('novaf1.next', 'hub'); } catch (e) { /* niente */ }
    showLoading(() => location.reload(), 0);
    return;
  }
  showLoading(openHub, 1700);
});

// ---------------- schermata di caricamento (circuito, mappa, dati e un consiglio)
function showLoading(then, ms = 1700) {
  fillLoading(settings.track);
  const L = $('loading');
  L.classList.remove('hidden', 'done'); void L.offsetWidth; L.classList.add('run');
  setTimeout(() => { then(); if (ms > 0) { L.classList.add('done'); setTimeout(() => { L.classList.add('hidden'); L.classList.remove('run', 'done'); }, 350); } }, Math.max(60, ms));
}

// ---------------- box del weekend: la tua vettura, il programma, qualifica e gara
let wk = null;   // { grid, quali: { results } | null }
function weekendNew() {
  wk = { grid: IS_F1 ? f1Grid(settings.f1Team, settings.raceBots) : null, quali: null, startPos: null, botOrder: null };
}
async function openHub() {
  if (!gtReady()) return;
  if (!wk) weekendNew();
  if (!garage) garage = new Garage(renderer, scene.environment);
  garage.resize(innerWidth, innerHeight);
  if (attract) { clearRace(); resetSession(); }
  const S = settings, trial = S.gameType === 'trial', osq = !trial && S.weekend === 'osq' && !TRACK.stage;
  const tm = IS_F1 ? teamById(S.f1Team) : null;
  $('hubKind').textContent = trial ? 'PROVA A TEMPO' : wk.champ && champ ? `CAMPIONATO · GARA ${champ.round + 1} DI ${champ.cal.length}` : 'GRAN PREMIO';
  $('hubTrack').textContent = track.name.toUpperCase();
  $('hubCar').textContent = ARC() ? `F1 CARTOON${tm ? ' · ' + tm.name : ''}` : tm ? `${tm.name} · ${tm.car}` : 'PORSCHE 992 GT3 R';
  const q = wk.quali;
  const row = (on, name, info, done) => `<div class="hs${on ? ' on' : ''}${done ? ' done' : ''}"><b>${name}</b><span>${info}</span></div>`;
  $('hubSched').innerHTML = trial ? row(true, 'PROVA A TEMPO', 'giri liberi · record ' + (best ? fmt(best.time) : '—') + (gbest && (!best || gbest.time < best.time - 0.001) ? ' · fantasma ' + (gbest.car || gbest.kind.toUpperCase()) + ' ' + fmt(gbest.time) : ''))
    : (osq ? row(!q, 'QUALIFICA SECCA', q ? `${q.pos}° · ${q.time ? fmt(q.time) : 'nessun tempo'}` : 'un giro lanciato', !!q) : '')
      + row(!osq || !!q, 'GARA', `${S.raceLaps} ${S.raceLaps === 1 ? 'giro' : 'giri'} · ${S.raceBots + 1} vetture · IA ${S.raceStrength}`);
  $('hubStart').textContent = trial ? 'INIZIA SESSIONE ›' : osq && !q ? 'INIZIA QUALIFICA ›' : 'INIZIA GARA ›';
  $('hubTyre').classList.toggle('hidden', trial);
  $('hubQualiToggle').classList.toggle('hidden', trial || !!q);
  $('hubQualiToggle').textContent = osq ? 'Salta la qualifica (parti dalla posizione scelta)' : 'Fai la qualifica secca';
  $('hubTyre').textContent = `Gomme di partenza: ${COMPOUNDS[startTyre()].name}`;
  $('hubQuali').classList.toggle('hidden', !q);
  if (q) $('hubQuali').innerHTML = '<div class="hqHead">RISULTATI QUALIFICA</div>' + q.results.map((r, k) => `<div class="hq${r.me ? ' me' : ''}"><span>${k + 1}</span><i style="background:${r.col}"></i><b>${r.name}</b><em>${r.time ? fmt(r.time) : 'NESSUN TEMPO'}</em></div>`).join('');
  const wxm = S.weather || 'dry';
  $('hubWx').innerHTML = `<b>${TOD_NAME[S.tod] || 'GIORNO'}</b><span>${wxm === 'heavy' ? '⛈' : wxm === 'light' ? '🌧' : wxm === 'change' ? '🌦' : S.tod === 'night' ? '🌙' : '☀'} ${S.tod === 'night' ? '21:00' : S.tod === 'sunset' ? '19:30' : '14:00'} · ${wxm === 'dry' || wxm === 'change' ? (S.tod === 'night' ? '19' : S.tod === 'sunset' ? '21' : wxm === 'change' ? '20' : '24') : wxm === 'light' ? '17' : '14'} °C · ${WX_NAMES[wxm]}</span>`;
  showMenuPage('menuHub');
  // la tua vettura nel box
  const kind = CLASSIC ? CAR_CLASS : IS_F1 ? 'f1' : 'gt';
  try { await loadKind(kind); if (kind === 'f1') { await loadLiveryMaps(); if (tm) await loadF1Team(tm.id, 'hi').catch(() => null); } } catch (e) { return; }
  let m = kind !== 'gt' ? createGT({ kind, team: tm }) : createGT({ kind, ...gtOpts() });
  if (ARC()) m = cartoonize(m);
  garage.setCar(m, tm ? tm.colors[1] : '#ff8a1c');
}
$('hubTyre').addEventListener('click', () => { settings.raceTyre = cyc(TYRES_ALL, settings.raceTyre, 1); saveSettings(); openHub(); });
$('hubSettings').addEventListener('click', openSetup);
$('hubQualiToggle').addEventListener('click', () => { settings.weekend = settings.weekend === 'osq' ? 'race' : 'osq'; saveSettings(); sounds.ui && sounds.ui(); openHub(); });
$('hubExit').addEventListener('click', () => { wk = null; goMenu(); });
$('hubStart').addEventListener('click', () => {
  const trial = settings.gameType === 'trial';
  if (garage) garage.active = false;
  if (trial) { introNext = false; startGame(); return; }
  // gara WEC: niente qualifica (la griglia è per categoria); prima si caricano le vetture dell'altra categoria
  if (settings.weekend === 'osq' && !wk.quali && !wecOn() && !TRACK.stage && !(settings.split && !isTouch)) { startQuali(); return; }
  introNext = true;
  if (wecOn()) { showBanner('CARICAMENTO VETTURE WEC…', 'yellow', 3, true); preloadWec().then(() => startRaceGame()); return; }
  startRaceGame();
});

// ---------------- qualifica secca: un giro di lancio e un giro lanciato, da solo in pista.
// Intanto gli avversari fanno il loro giro (ognuno da solo, simulato in sottofondo) e alla fine
// la classifica decide la griglia.
let quali = null;
let qualiTref = 0;
const qualiLapRef = () => { if (!qualiTref) for (let i = 0; i < track.count; i++) qualiTref += track.step / racingLine.speed[i]; return qualiTref; };
function startQuali() {
  introNext = false;
  gameType = 'trial';
  clearRace();
  prepareStart();
  fbReset();
  // tutta la griglia in pista: chi è ai box, chi esce, chi fa il giro di lancio, chi quello buono
  race = new Race(track, racingLine, {
    laps: 999, bots: settings.raceBots, strength: settings.raceStrength, startPos: 1, playerPhys: phys, damageMode: dmMode(),
    arcade: ARC(), rubber: 0, playerTeam: IS_F1 ? teamById(settings.f1Team) : null, grid: wk.grid, pitLane: TRACK.city || TRACK.highway ? null : pitLane, startCompound: bestCompound('S'),
  });
  spawnRaceModels();
  const L = track.length, n = track.count, st = track.step, r = Math.random;
  const onTrack = race.cars.filter(c => !c.isPlayer && r() < 0.5);
  race.cars.forEach(c => {
    c.plan = []; c.phys.fitTyres('S'); c.phys.fuel = 8; c.phys.mass = c.phys.baseMass + c.phys.fuel;
    c.phys.inPit = false; c.halfway = false; c.crossings = 0; c.pass = [];
    if (c.ai) c.ai.launchDelay = 0;
    if (c.model) setTyreColor(c.model, 'S');
  });
  // in pista: sparsi lungo il giro (lontano dalla corsia box), già lanciati
  onTrack.forEach((c, k) => {
    const s0 = ((k + 0.3 + r() * 0.4) / onTrack.length * 0.8 + 0.1) * L, i = Math.round(s0 / st) % n, sm = track.samples[i];
    c.phys.reset(i, (r() - 0.5) * 2);
    const v = racingLine.speed[i] * 0.75; c.phys.vx = sm.tx * v; c.phys.vz = sm.tz * v; c.phys.gear = 4;
    c.sPrev = c.phys.prCG.s; c.halfway = s0 > L * 0.6;
    c.q = { st: 'out', c0: 0 };
  });
  // ai box: escono uno alla volta nei primi secondi
  const garage = race.cars.filter(c => !c.isPlayer && !c.q);
  garage.forEach((c, k) => { boxPark(c, 3 + k * (24 / Math.max(1, garage.length)) + r() * 4); c.q = { st: 'garage' }; });
  boxPark(race.player, 4);
  setTyreColor(car, 'S');
  race.onEvent = (c, kind) => {
    if (kind === 'pitOut' && c.isPlayer) { showBanner('GIRO DI LANCIO · SCALDA LE GOMME', 'yellow', 3, true); sounds.radio('Sei in pista. Giro di lancio: scalda gomme e freni.'); }
    if (kind === 'pitIn' && c.isPlayer) { c.pit.serviceTotal = 1e9; if (!quali.end) endQuali(null); }
    if (kind === 'retired') feed(`${c.name} SI FERMA IN PISTA`, 'red');
  };
  quali = { end: null, dist: 0, armed: false, t: 0 };
  for (const c of race.cars) c.phys.powerScale = c.ai ? c.ai.skill.power * (c.q.st === 'fly' ? 1 : 0.82) : 1;
  mode = 'race'; acc = 0;
  updateCarVisual(0);
  camState.init = false;
  showBanner('QUALIFICA SECCA · USCITA DAI BOX', 'yellow', 3.5, true);
  sounds.radio('Qualifica secca. Esci dai box, fai il giro di lancio e poi hai un solo giro buono. Attento ai limiti della pista.');
}
// vettura ferma nel suo box (esce dopo "wait" secondi)
function boxPark(c, wait) {
  const P = new PitStop(pitLane, c, { compound: null, repair: false });
  P.phase = 'service'; P.p = P.boxP; P.v = 0; P.service = 0; P.serviceTotal = wait;
  c.pit = P; P.apply(0);
}
// programma di ogni avversario: box › giro di lancio › giro buono › rientro ai box
function qualiProgram() {
  for (const c of race.cars) {
    if (c.isPlayer || !c.q) continue;
    const q = c.q;
    if (c.retired && q.st !== 'done') { q.st = 'done'; q.time = null; continue; }
    if (q.st === 'garage' && !c.pit) { q.st = 'out'; q.c0 = c.crossings; }
    else if (q.st === 'out' && c.crossings > q.c0) { q.st = 'fly'; q.c1 = c.crossings; }
    else if (q.st === 'fly' && c.crossings > q.c1) {
      q.st = 'in'; q.time = c.lastLapT;
      c.pitRequest = { compound: null, repair: false };
      const pos = qualiOrder().findIndex(x => x.c === c) + 1;
      feed(`${c.name} ${fmt(q.time)} · ${pos}°`, pos === 1 ? 'green' : 'yellow');
    } else if (q.st === 'in' && c.pit && c.pit.phase === 'service') { c.pit.serviceTotal = 1e9; q.st = 'done'; }
    if (c.ai) c.phys.powerScale = c.ai.skill.power * (q.st === 'fly' ? 1 : 0.82);
  }
}
// classifica provvisoria (solo chi ha già un tempo)
function qualiOrder() {
  const L = race.cars.filter(c => !c.isPlayer && c.q && c.q.time).map(c => ({ c, time: c.q.time }));
  if (quali && quali.end && quali.end.time) L.push({ c: race.player, time: quali.end.time });
  return L.sort((a, b) => a.time - b.time);
}
function qualiStep(sPrev) {
  const s = phys.prCG.s, L = track.length;
  if (!phys.inPit) {
    let ds = s - sPrev; if (ds < -L / 2) ds += L; if (ds > L / 2) ds -= L;
    if (ds > 0) quali.dist += ds;
    // il giro buono parte al primo passaggio sul traguardo dopo almeno mezzo giro di lancio
    if (!quali.armed && quali.dist > L * 0.5) quali.armed = true;
    if (quali.armed && !quali.end) timing(sPrev, s);
  }
}
function endQuali(time) {
  if (!quali || quali.end) return;
  quali.end = { time, t: performance.now() };
  showBanner(time ? `GIRO DI QUALIFICA ${fmt(time)}` : 'NESSUN TEMPO VALIDO', time ? 'green' : 'red', 3, true);
}
// a giro finito, dopo qualche secondo, fine della sessione: chi non ha ancora finito il giro
// ha il tempo che stava facendo (o quello del suo passo), poi si torna al box con i risultati
function qualiTick() {
  if (!quali || !race) return;
  qualiProgram();
  if (!quali.end || performance.now() - quali.end.t < 3500) return;
  const ref = qualiLapRef(), L = track.length;
  const done = race.cars.filter(c => c.q && c.q.time);
  const ratios = done.map(c => c.q.time / ref).sort((a, b) => a - b);
  const med = ratios.length ? ratios[Math.floor(ratios.length / 2)] : 1.04;
  const tm = IS_F1 ? teamById(settings.f1Team) : null;
  const res = race.cars.filter(c => !c.isPlayer).map(c => {
    let t = c.q && c.q.time;
    if (!t && !c.retired) {
      const prog = c.q && c.q.st === 'fly' ? c.phys.prCG.s / L : 0;
      t = prog > 0.2 ? (race.t - c.lapStart) / prog : ref * med * (1 + (r2() - 0.5) * 0.012) * (1 + (settings.raceStrength - c.ai.strength) * 0.0006);
    }
    const bi = race.cars.filter(x => !x.isPlayer).indexOf(c);
    return { name: c.name, col: c.team ? c.team.colors[0] : '#' + c.color.toString(16).padStart(6, '0'), time: t || null, b: bi };
  });
  res.push({ name: 'TU', me: true, col: tm ? tm.colors[0] : '#ff8a1c', time: quali.end.time });
  res.sort((a, b) => (a.time || 1e9) - (b.time || 1e9));
  const pos = res.findIndex(x => x.me) + 1;
  wk.quali = { results: res, pos, time: quali.end.time };
  wk.startPos = pos;
  wk.botOrder = res.filter(x => !x.me).map(x => x.b);
  quali = null;
  clearRace();
  mode = 'menu';
  $('hud').classList.add('hidden'); $('pause').classList.add('hidden'); $('dnf').classList.add('hidden');
  $('menu').classList.remove('hidden');
  resetSession();
  showLoading(openHub, 900);
  sounds.radio(pos === 1 ? 'Pole position! Giro incredibile.' : `Partiamo dalla posizione ${pos}.`);
}
const r2 = Math.random;

// ---------------- presentazione del circuito prima del via (si salta toccando o con un tasto)
let introNext = false, intro = null;
function startIntro() {
  const S = track.samples;
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y = 0;
  for (const s of S) { x0 = Math.min(x0, s.x); x1 = Math.max(x1, s.x); z0 = Math.min(z0, s.z); z1 = Math.max(z1, s.z); y += s.y; }
  intro = { t: 0, c: new THREE.Vector3((x0 + x1) / 2, y / S.length, (z0 + z1) / 2), size: Math.max(x1 - x0, z1 - z0) };
  mode = 'intro';
  $('hud').classList.add('hidden');
  $('icKind').textContent = settings.gameType === 'trial' ? 'PROVA A TEMPO' : 'GRAN PREMIO';
  $('icName').textContent = track.name.toUpperCase();
  $('icInfo').textContent = `${race ? race.laps : 0} ${race && race.laps === 1 ? 'GIRO' : 'GIRI'} · ${(race.laps * track.length / 1000).toFixed(1).replace('.', ',')} KM · ${race.cars.length} VETTURE · PARTI ${race.player.slot + 1}°`;
  $('introCard').classList.remove('hidden');
  sounds.cheerUp && sounds.cheerUp(0.4);
}
function endIntro() {
  if (mode !== 'intro') return;
  intro = null;
  $('introCard').classList.add('hidden');
  $('hud').classList.remove('hidden');
  camState.init = false;
  startCountdown();
}
$('introSkip').addEventListener('click', e => { e.stopPropagation(); endIntro(); });
$('introCard').addEventListener('click', endIntro);
addEventListener('keydown', e => { if (mode === 'intro' && !e.repeat) endIntro(); });
function introCamera(dt) {
  const I = intro; I.t += dt;
  const S = track.samples, n = track.count, st = track.step;
  const at = s => S[((Math.round(s / st) % n) + n) % n];
  let pos, look, fov = 50;
  if (I.t < 3.4) {
    // il circuito dall'alto, girandoci intorno
    const a = 0.6 + I.t * 0.07, R = I.size * 0.62;
    pos = new THREE.Vector3(I.c.x + Math.cos(a) * R, I.c.y + I.size * 0.42, I.c.z + Math.sin(a) * R);
    look = I.c.clone(); fov = 48;
  } else if (I.t < 6.8) {
    // l'elicottero sul rettilineo: la griglia vista da davanti
    const k = (I.t - 3.4) / 3.4, pole = at(TRACK.grid ? TRACK.grid.pole + 140 - k * 40 : 160), g = at(TRACK.grid ? TRACK.grid.pole - 60 : 40);
    pos = new THREE.Vector3(pole.x + pole.nx * 24, pole.y + 26 - k * 8, pole.z + pole.nz * 24);
    look = new THREE.Vector3(g.x, g.y, g.z); fov = 42;
  } else {
    // in basso lungo lo schieramento fino alla tua vettura
    const k = Math.min(1, (I.t - 6.8) / 2.6), e = k * k * (3 - 2 * k);
    const ps = phys.prCG.s, a = at(ps - 70 + e * 62), side = phys.prCG.d > 0 ? -1 : 1;
    pos = new THREE.Vector3(a.x + a.nx * (5 - e * 4) * side, a.y + 1.6 + (1 - e) * 1.2, a.z + a.nz * (5 - e * 4) * side);
    const f = at(ps + 12); look = new THREE.Vector3(f.x, f.y + 0.8, f.z); fov = 55;
  }
  camera.position.copy(pos); camera.up.set(0, 1, 0); camera.lookAt(look);
  camera.fov = fov; camera.updateProjectionMatrix();
  if (I.t > 9.4) endIntro();
}

$('pauseBtn').addEventListener('click', () => togglePause(mode !== 'pause'));
$('camBtn').addEventListener('click', cycleCam);
$('popBtn').addEventListener('click', togglePop);
function togglePop() { popManual = !(popManual != null ? popManual : popAuto()); }
if (CAR_CLASS === 'mx5') $('popBtn').classList.remove('hidden');
input.bindTouch($('tLeft'), 'left');
input.bindTouch($('tRight'), 'right');
input.bindTouch($('zGas'), 'gas');
input.bindTouch($('zBrake'), 'brake');
input.bindTouch($('pGas'), 'gas');
input.bindTouch($('pBrake'), 'brake');
input.bindTouch($('tHand'), 'hand');
input.roadPad = IS_ROAD;
if (IS_ROAD) document.body.classList.add('road-car');
input.touchMode = isTouch;
// tiltFallback: il sensore non risponde (permesso negato, telefono senza giroscopio): per ora si sterza con
// le frecce, ma la scelta resta "inclinazione" e appena il sensore risponde si torna a girare il telefono
let tiltFallback = false;
// MotoGP sul telefono: la prima volta si sterza inclinando il telefono (come piegare la moto); si può cambiare nelle impostazioni
if (IS_MOTO && isTouch && !settings.motoTilt) { settings.motoTilt = true; settings.steer = 'tilt'; saveSettings(); }
const applyTilt = () => {
  // (MotoGP: serve inclinare di più il telefono, ~40° per tutto sterzo, e sotto i 4° non succede niente:
  //  con il telefono un millimetro di movimento non deve far curvare la moto)
  input.tilt.invert = settings.tiltInvert; input.tilt.sens = settings.tiltSens * (IS_MOTO ? 1.8 : 1); input.tilt.dz = IS_MOTO ? 4 : 1.5;
  const on = settings.steer === 'tilt' && !tiltFallback;
  input.tiltEnabled = on;
  document.body.classList.toggle('steer-buttons', !on);
  document.body.classList.toggle('steer-tilt', on);
  syncSteerBtn();
};
applyTilt();
// pulsante in alto (telefono): passa al volo tra inclinare il telefono e le frecce ◀ ▶
function syncSteerBtn() { const b = $('steerBtn'); b.textContent = settings.steer === 'tilt' ? '◀▶' : '📱'; b.title = settings.steer === 'tilt' ? 'Sterza con le frecce' : 'Sterza inclinando il telefono'; }
if (isTouch) { $('steerBtn').classList.remove('hidden'); syncSteerBtn(); }
$('steerBtn').addEventListener('click', () => {
  settings.steer = settings.steer === 'tilt' ? 'buttons' : 'tilt';
  if (settings.steer === 'tilt') { tiltFallback = false; tiltAsked = true; input.requestTilt(); }
  saveSettings(); applyTilt();
  showBanner(settings.steer === 'tilt' ? 'STERZO: INCLINA IL TELEFONO' : 'STERZO: FRECCE ◀ ▶', 'green', 1.8, true);
});
// iPhone: il permesso per il sensore si può chiedere solo dopo un tocco (anche per le gare online,
// che partono da sole quando l'host dà il via): lo si chiede al primo tocco sullo schermo
let tiltAsked = false;
addEventListener('pointerdown', () => { if (settings.steer === 'tilt' && !tiltAsked) { tiltAsked = true; input.requestTilt(); } }, true);

// telefono: si gioca in orizzontale
const isPortrait = () => isTouch && innerHeight > innerWidth;
function checkOrientation() {
  const p = isPortrait();
  $('rotate').classList.toggle('hidden', !p);
  if (p && (mode === 'race' || mode === 'countdown')) togglePause(true);
}
addEventListener('orientationchange', () => setTimeout(checkOrientation, 200));
function goLandscape() {
  if (!isTouch) return;
  try {
    const el = document.documentElement;
    const req = el.requestFullscreen || el.webkitRequestFullscreen;
    const p = req ? req.call(el) : null;
    const lock = () => { try { const r = screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape'); if (r && r.catch) r.catch(() => {}); } catch (_) {} };
    if (p && p.then) p.then(lock).catch(lock); else lock();
  } catch (_) { /* non supportato */ }
}
function updateTouchSteer() {
  if (!isTouch || settings.steer !== 'tilt') return;
  const tilt = input.tiltSteer() !== null;
  if (tiltFallback) { if (tilt) { tiltFallback = false; applyTilt(); showBanner('STERZO CON IL TELEFONO ATTIVO', 'green', 2, true); } return; }
  $('tiltBar').classList.toggle('hidden', !tilt);
  if (tilt) $('tiltBar').firstElementChild.style.left = (50 + input.state.steer * 50) + '%';
  // sensore assente: si torna alle frecce
  if (!tilt && mode !== 'menu' && performance.now() - gameStartedAt > 1500) {
    tiltFallback = true; applyTilt();
    input.requestTilt();
    showBanner('SENSORE NON DISPONIBILE: PER ORA STERZA CON ◀ ▶', 'yellow', 3, true);
  }
}
let gameStartedAt = 0;

let pausedFrom = 'race';
function togglePause(on) {
  // online la gara non si ferma: la pausa chiede se uscire
  if (on && race && race.online && (mode === 'race' || mode === 'countdown')) {
    if (confirm('Vuoi lasciare la gara online?')) onlineLeave();
    return;
  }
  if (on && (mode === 'race' || mode === 'countdown')) {
    pausedFrom = mode; mode = 'pause';
    $('pause').classList.remove('hidden');
    $('carStatus').innerHTML = carStatusHtml();
    $('pauseReplay').classList.toggle('hidden', !(race && recorder && recorder.frames.length > HZ_MIN));
    $('pauseAna').classList.toggle('hidden', !(bbox && bbox.count > 60));
    $('pauseFlash').classList.toggle('hidden', !fbAvailable());
    $('retireBtn').classList.toggle('hidden', !canRetire());
    $('pauseCars').classList.toggle('hidden', !(gameType === 'trial' && !quali && !(race && race.online)));
    $('pauseCmp').classList.toggle('hidden', !(gameType === 'trial' && !quali && !TRACK.stage && !TRACK.town && !TRACK.highway));
    if (race && !quali) $('lapList').innerHTML = `<div class="resTable">${standingsHtml(false)}</div>`;
    else $('lapList').innerHTML = laps.length ? laps.map((l, i) => `<div class="${l.valid ? (best && l.time === best.time ? 'best' : '') : 'inv'}"><span>Giro ${i + 1}</span><span>${fmt(l.time)}</span></div>`).join('') : '<div><span>Nessun giro completato</span></div>';
    if (sounds.ctx) sounds.ctx.suspend();
  } else if (!on && mode === 'pause') {
    mode = pausedFrom;
    $('pause').classList.add('hidden');
    if (sounds.ctx) sounds.ctx.resume();
  }
}
function goMenu() {
  endSplit();
  friends.set({ st: 'menu' });
  if (net) { net.close(); net = null; }
  if (onl.customCar) { onl.customCar = false; rebuildPlayerModels(); }
  mode = 'menu';
  quali = null; intro = null; introNext = false; $('introCard').classList.add('hidden');
  $('pause').classList.add('hidden'); $('dnf').classList.add('hidden'); $('hud').classList.add('hidden');
  $('menu').classList.remove('hidden');
  showMenuPage('menuHome');
  $('lightsHud').classList.add('hidden');
  if (sounds.ctx) sounds.ctx.resume();
  clearRace();
  gameType = 'trial';
  resetSession();
  refreshSettings();
  startAttract();
}
// Boost (batteria) e Overtake: un solo tasto, si accende e si spegne quando vuoi
function toggleOT() {
  if (!phys.hasErs || quali && phys.inPit) return;
  phys.deploy = !phys.deploy;
  sounds.beep(phys.deploy ? 1180 : 760, 0.08, 0.12);
}
$('leftDial').addEventListener('pointerdown', e => { if (!IS_F1) return; e.preventDefault(); e.stopPropagation(); toggleOT(); });
$('leftDial').addEventListener('contextmenu', e => e.preventDefault());
function cycleCam() {
  camMode = (camMode + 1) % CAMS.length; settings.cam = camMode; saveSettings();
  camState.init = false;
  if (post && post.cut) post.cut();
  showBanner(`TELECAMERA: ${camName(camMode)}`, 'yellow', 1.2);
}

function rescue() {
  // città: sulla strada più vicina, nella corsia di destra, nel verso in cui si andava
  if (TRACK.town) {
    const n = track.world.nearestRoadFar(phys.x, phys.z);
    if (n) {
      let tx = n.tx, tz = n.tz;
      if (Math.cos(phys.yaw) * tx + Math.sin(phys.yaw) * tz < 0) { tx = -tx; tz = -tz; }
      const off = n.road.kind === 'mountain' ? 0 : Math.min(n.hw - 2, n.hw / 2);
      phys.resetAt(n.x - tz * off, n.z + tx * off, Math.atan2(tz, tx), true);
      skids.cut(); camState.init = false;
      showBanner('RIMESSO IN STRADA', 'yellow', 1.5);
      return;
    }
  }
  // rimette la vettura in pista nel punto più vicino
  const i = phys.prCG.i;
  phys.reset(i, 0, true);
  skids.cut();
  camState.init = false;
  if (lap.active && !ARC()) { lap.valid = false; $('invalid').classList.remove('hidden'); }
  showBanner(ARC() ? 'RIMESSO IN PISTA' : 'VETTURA RIPOSIZIONATA', 'yellow', 1.5);
}

// ---------------------------------------------------------------- audio
var radioSaid = {};   // messaggi radio già detti in questa gara
var audioPitPhase = null, audioPos = 0;
function updateAudio(dt) {
  if (!sounds.ctx) return;
  sounds.setView(camMode >= 2);
  sounds.update(phys, mode === 'race' || mode === 'countdown', dt);
  // eco: quanto sono vicini muri e palazzi (Baku tra i palazzi ne ha di più)
  { const sm = track.samples[phys.prCG.i], dl = Math.abs((sm.wallLVis ?? sm.wallL) - phys.prCG.d), dr = Math.abs((sm.wallRVis ?? sm.wallR) + phys.prCG.d);
    const near = Math.max(0, 1 - Math.min(dl, dr) / 9) * 0.6 + Math.max(0, 1 - (dl + dr) / 30) * 0.4;
    sounds.setEcho((track.street ? 0.35 : 0.1) + near * (track.street ? 0.65 : 0.5) + (phys.inPit ? 0.3 : 0)); }
  // ascoltatore: la telecamera
  camera.getWorldDirection(tmpAudio);
  const fl = Math.hypot(tmpAudio.x, tmpAudio.z) || 1;
  const L = { x: camera.position.x, z: camera.position.z, fx: tmpAudio.x / fl, fz: tmpAudio.z / fl, vx: phys.vx, vz: phys.vz };
  const list = [];
  if (race) for (const c of race.cars) if (!c.isPlayer && !c.gone && !c.phys.inPit) list.push({ id: c.slot, x: c.phys.x, z: c.phys.z, vx: c.phys.vx, vz: c.phys.vz, rpm: c.phys.rpm, thr: c.phys.throttleOut || 0 });
  if (sc && sc.active && sc.model && sc.model.root.visible) { const p = sc.model.root.position; list.push({ id: 'sc', x: p.x, z: p.z, vx: 0, vz: 0, rpm: 5000 + sc.v * 90, thr: 0.4 }); }
  sounds.others(list, L);
  // pubblico: vicino alle tribune
  let dmin = 1e9;
  for (const p of scenery.standPos || []) dmin = Math.min(dmin, Math.hypot(p.x - camera.position.x, p.z - camera.position.z));
  sounds.setCrowd(Math.max(0, 1 - dmin / 160) * 0.8);
  // pit stop: rumori del box quando la vettura si ferma
  const pit = PC() && PC().pit;
  const ph = pit ? pit.phase : null;
  if (ph === 'service' && audioPitPhase !== 'service') sounds.pitService(pit.serviceTotal);
  audioPitPhase = ph;
  // sorpassi davanti al pubblico
  if (race && !quali && mode === 'race') {
    const pos = race.standings().indexOf(race.player) + 1;
    if (audioPos && pos < audioPos && dmin < 140) sounds.cheerUp(0.35);
    audioPos = pos;
  }
}
const tmpAudio = new THREE.Vector3();

// ---------------------------------------------------------------- menu: gara sullo sfondo
// Mentre sei nel menu i bot corrono davvero sul circuito e la regia li riprende come in TV:
// inquadrature da dietro, di lato, da bordo pista con il teleobiettivo, dall'elicottero.
var attract = null;
// video del menu: sul titolo e sul menu a riquadri c'è il video (gare registrate), quindi la gara dei bot dal vivo
// sullo sfondo non serve (risparmia batteria); se il video non va, si torna alla gara dal vivo
const menuVidOK = () => !!$('menuVid') && !document.documentElement.classList.contains('noVid');
function menuVideoTick() {
  const on = mode === 'menu' && menuVidOK() && (!$('menuTitle').classList.contains('hidden') || !$('menuHome').classList.contains('hidden'));
  if (on === !!menuVideoTick.on) return;
  menuVideoTick.on = on;
  document.body.classList.toggle('menuVideo', on);
  const v = $('menuVid'); if (!v) return;
  if (on) { if (window.__menuVidPlay) window.__menuVidPlay(); } else v.pause();
}
function startAttract() {
  if (menuVidOK() && mode === 'menu') return;
  if (!gtReady() || mode !== 'menu') return;
  clearRace();
  resetSession();
  const bots = HIQ ? 9 : 5;
  race = new Race(track, racingLine, {
    laps: 999, bots, strength: 80, startPos: 1, playerPhys: phys, damageMode: 'cosmetic', arcade: ARC(), rubber: 0,
    playerTeam: IS_F1 ? teamById(settings.f1Team) : null, grid: IS_F1 ? f1Grid(settings.f1Team, bots) : null,
  });
  // in gruppo, già lanciati, a metà giro
  // (prova speciale di rally: dentro la prova, non nel ritorno nascosto)
  const n = track.count, st = track.step, s0 = TRACK.stage ? TRACK.stage.start + (TRACK.stage.finish - TRACK.stage.start) * 0.42 : track.length * 0.35;
  race.cars.forEach((c, k) => {
    const i = Math.round((s0 - k * 28) / st + n) % n;
    c.phys.reset(i, (k % 2 ? 1.4 : -1.4));
    const smp = track.samples[i], v = Math.min(55, racingLine.speed[i] * 0.9);
    c.phys.vx = smp.tx * v; c.phys.vz = smp.tz * v;
    c.phys.gear = Math.min(5, c.phys.gears.length);   // (Isetta e Maggiolino hanno 4 marce, le elettriche una)
    c.sPrev = c.phys.prCG.s;
  });
  spawnRaceModels();
  attract = { ai: new AIDriver(phys, racingLine, 80, 5), shot: null, t: 0, acc: 0 };
  attract.ai.launchDelay = 0;
  for (const c of race.cars) if (c.ai) c.ai.launchDelay = 0;
}
const SHOTS = ['chase', 'tele', 'side', 'heli', 'front', 'tele', 'chase', 'low'];
function newShot() {
  const A = attract, cars = race.cars.filter(c => !c.gone);
  const prev = A.shot;
  const car = cars[Math.floor(Math.random() * cars.length)];
  const type = SHOTS[(prev ? SHOTS.indexOf(prev.type) + 1 + Math.floor(Math.random() * 3) : 0) % SHOTS.length];
  const shot = { type, car, t0: A.t, until: A.t + (type === 'tele' ? 6 : 5) + Math.random() * 2, side: Math.random() < 0.5 ? -1 : 1, pos: null };
  if (type === 'tele') {
    // telecamera fissa a bordo pista, un po' più avanti della vettura
    const i = (car.phys.prCG.i + Math.round(110 / track.step)) % track.count, sm = track.samples[i];
    const off = ((shot.side > 0 ? sm.hwL : sm.hwR) ?? sm.hw) + 7;
    shot.pos = new THREE.Vector3(sm.x + sm.nx * off * shot.side, sm.y + 2.2, sm.z + sm.nz * off * shot.side);
  }
  A.shot = shot;
  const fade = $('menuFade'); fade.classList.add('on'); setTimeout(() => fade.classList.remove('on'), 160);
  const who = car.team ? `${car.name} · ${car.team.name}` : car.isPlayer ? CLS_NAME : car.name;
  $('liveText').textContent = `${track.name} · ${who}`;
}
function attractStep(dt) {
  const A = attract;
  A.acc += dt;
  let steps = 0;
  while (A.acc >= DT && steps < 30) { race.step(DT, A.ai.drive(DT, race.cars, race.t), true); A.acc -= DT; steps++; }
  if (A.acc > DT * 4) A.acc = 0;
  // una vettura ferma o fuori pista torna in gioco
  for (const c of race.cars) if (c.phys.speed < 3 && race.t > 3) { c.stuckT = (c.stuckT || 0) + dt; if (c.stuckT > 3) { c.phys.reset(c.phys.prCG.i, 0, true); c.stuckT = 0; } } else c.stuckT = 0;
}
const camTmp = new THREE.Vector3(), camLook = new THREE.Vector3();
function attractCamera(dt) {
  const A = attract;
  // i tagli seguono l'orologio vero, anche se il dispositivo è lento
  const now = performance.now() / 1000;
  A.t += Math.min(2, Math.max(dt, now - (A.wall || now))); A.wall = now;
  if (!A.shot || A.t > A.shot.until || A.shot.car.gone) newShot();
  const sh = A.shot, p = sh.car.phys;
  const fx = Math.cos(p.yaw), fz = Math.sin(p.yaw), nx = -fz, nz = fx;
  const k = (A.t - sh.t0);
  let fov = 50;
  switch (sh.type) {
    case 'chase': camTmp.set(p.x - fx * 7.5, p.y + 1.9, p.z - fz * 7.5); camLook.set(p.x + fx * 6, p.y + 0.6, p.z + fz * 6); fov = 55; break;
    case 'low': camTmp.set(p.x - fx * 4.2 + nx * 1.8 * sh.side, p.y + 0.45, p.z - fz * 4.2 + nz * 1.8 * sh.side); camLook.set(p.x + fx * 8, p.y + 0.4, p.z + fz * 8); fov = 62; break;
    case 'side': camTmp.set(p.x + fx * (2 - k * 0.5) + nx * 4.2 * sh.side, p.y + 0.9, p.z + fz * (2 - k * 0.5) + nz * 4.2 * sh.side); camLook.set(p.x, p.y + 0.4, p.z); fov = 48; break;
    case 'front': camTmp.set(p.x + fx * 9 + nx * 1.5 * sh.side, p.y + 1.1, p.z + fz * 9 + nz * 1.5 * sh.side); camLook.set(p.x, p.y + 0.5, p.z); fov = 45; break;
    case 'heli': { const a = k * 0.12 * sh.side; camTmp.set(p.x - fx * 20 * Math.cos(a) + nx * 20 * Math.sin(a), p.y + 14, p.z - fz * 20 * Math.cos(a) + nz * 20 * Math.sin(a)); camLook.set(p.x + fx * 10, p.y, p.z + fz * 10); fov = 45; break; }
    case 'tele': { camTmp.copy(sh.pos); camLook.set(p.x, p.y + 0.5, p.z); const d = camTmp.distanceTo(camLook); fov = Math.max(9, Math.min(45, 520 / Math.max(8, d))); break; }
  }
  // movimento morbido (le telecamere che seguono non tremano)
  if (sh.type === 'tele' || !A.camInit || A.lastShot !== sh) { camera.position.copy(camTmp); A.camInit = true; A.lastShot = sh; A.look = camLook.clone(); }
  else { camera.position.lerp(camTmp, 1 - Math.exp(-dt * 10)); }
  A.look.lerp(camLook, 1 - Math.exp(-dt * 12));
  // mai sotto il terreno
  const g = track.samples[p.prCG.i].y;
  if (camera.position.y < g + 0.3) camera.position.y = g + 0.3;
  camera.up.set(0, 1, 0);
  camera.lookAt(A.look);
  camera.fov += (fov - camera.fov) * (A.lastFovShot === sh ? Math.min(1, dt * 4) : 1); A.lastFovShot = sh;
  camera.updateProjectionMatrix();
}

// ---------------------------------------------------------------- garage
var garage = null;
const gState = { cat: 'f1', idx: 0, pick: false };
// kart: colori delle squadre (la prima è la carenatura originale del modello, blu con il 17)
const KART_LIVERIES = [
  { name: 'PBS #17', primary: null, accent: '#1e5bd6' },
  { name: 'ROSSO', primary: 0xd81e1e, acc2: 0xffffff, accent: '#d81e1e' },
  { name: 'ARANCIO NOVA', primary: 0xff7a12, acc2: 0x16171b, accent: '#ff7a12' },
  { name: 'VERDE', primary: 0x16a34a, acc2: 0xffd21e, accent: '#16a34a' },
  { name: 'NERO E ORO', primary: 0x1a1b20, acc2: 0xe0b23a, accent: '#e0b23a' },
  { name: 'ROSA', primary: 0xe0218a, acc2: 0xffffff, accent: '#e0218a' },
  { name: 'AZZURRO', primary: 0x22b5e8, acc2: 0x16171b, accent: '#22b5e8' },
  { name: 'VIOLA', primary: 0x6a2cd8, acc2: 0xff8a1c, accent: '#6a2cd8' },
];
// MotoGP 2025: le squadre vere con i loro piloti (la prima è la Ducati del modello, con la livrea originale;
// le altre sono la stessa moto con i colori della squadra)
const MOTO_LIVERIES = [
  { name: 'DUCATI LENOVO TEAM', primary: null, accent: '#d40000', riders: ['Francesco Bagnaia #63', 'Marc Márquez #93'] },
  { name: 'BK8 GRESINI RACING', primary: 0x7cc6e6, acc2: 0x16171b, accent: '#7cc6e6', riders: ['Álex Márquez #73', 'Fermín Aldeguer #54'] },
  { name: 'PERTAMINA ENDURO VR46', primary: 0xf3d20f, acc2: 0x16171b, accent: '#f3d20f', riders: ['Fabio Di Giannantonio #49', 'Franco Morbidelli #21'] },
  { name: 'APRILIA RACING', primary: 0x1c1c22, acc2: 0xd4002a, accent: '#5a1c8c', riders: ['Jorge Martín #1', 'Marco Bezzecchi #72'] },
  { name: 'TRACKHOUSE MOTOGP', primary: 0x1d3c8c, acc2: 0xf2f2f2, accent: '#1d3c8c', riders: ['Raúl Fernández #25', 'Ai Ogura #79'] },
  { name: 'RED BULL KTM FACTORY RACING', primary: 0xff6a00, acc2: 0x0b1e4a, accent: '#ff6a00', riders: ['Brad Binder #33', 'Pedro Acosta #37'] },
  { name: 'RED BULL KTM TECH3', primary: 0x0b1e4a, acc2: 0xe8202c, accent: '#0b1e4a', riders: ['Maverick Viñales #12', 'Enea Bastianini #23'] },
  { name: 'MONSTER ENERGY YAMAHA', primary: 0x1d3fa8, acc2: 0x16171b, accent: '#1d3fa8', riders: ['Fabio Quartararo #20', 'Álex Rins #42'] },
  { name: 'PRIMA PRAMAC YAMAHA', primary: 0x6b2fd6, acc2: 0x2ab7e8, accent: '#6b2fd6', riders: ['Jack Miller #43', 'Miguel Oliveira #88'] },
  { name: 'HONDA HRC CASTROL', primary: 0xf2f2f2, acc2: 0xd40000, accent: '#d40000', riders: ['Joan Mir #36', 'Luca Marini #10'] },
  { name: 'LCR HONDA', primary: 0xe6e6e6, acc2: 0x1d3fa8, accent: '#e6e6e6', riders: ['Johann Zarco #5', 'Somkiat Chantra #35'] },
];
// IndyCar 2025: le squadre vere con i loro piloti (Penske #2 con la livrea del modello; le altre ridipinte)
const INDY_LIVERIES = [
  { name: 'TEAM PENSKE', primary: null, accent: '#d40000', riders: ['Josef Newgarden #2', 'Scott McLaughlin #3', 'Will Power #12'], engine: 'CHEVROLET' },
  { name: 'CHIP GANASSI RACING', primary: 0xffcc00, acc2: 0xd40511, accent: '#ffcc00', riders: ['Álex Palou #10', 'Scott Dixon #9', 'Kyffin Simpson #8'], engine: 'HONDA' },
  { name: 'ARROW McLAREN', primary: 0xff8000, acc2: 0x1e88e5, accent: '#ff8000', riders: ["Pato O'Ward #5", 'Christian Lundgaard #7', 'Nolan Siegel #6'], engine: 'CHEVROLET' },
  { name: 'ANDRETTI GLOBAL', primary: 0x1d3fa8, acc2: 0xf2f2f2, accent: '#1d3fa8', riders: ['Colton Herta #26', 'Kyle Kirkwood #27', 'Marcus Ericsson #28'], engine: 'HONDA' },
  { name: 'RAHAL LETTERMAN LANIGAN', primary: 0xf2f2f2, acc2: 0x1f3f8f, accent: '#cfd3d8', riders: ['Graham Rahal #15', 'Louis Foster #45', 'Devlin DeFrancesco #30'], engine: 'HONDA' },
  { name: 'MEYER SHANK RACING', primary: 0xe0218a, acc2: 0x16171b, accent: '#e0218a', riders: ['Felix Rosenqvist #60', 'Marcus Armstrong #66'], engine: 'HONDA' },
  { name: 'ED CARPENTER RACING', primary: 0x16171b, acc2: 0x00b2ff, accent: '#00b2ff', riders: ['Alexander Rossi #20', 'Christian Rasmussen #21'], engine: 'CHEVROLET' },
  { name: 'A.J. FOYT RACING', primary: 0x0e4d2b, acc2: 0xf5c518, accent: '#0e4d2b', riders: ['Santino Ferrucci #14', 'David Malukas #4'], engine: 'CHEVROLET' },
  { name: 'DALE COYNE RACING', primary: 0x2a2a30, acc2: 0xff6a00, accent: '#ff6a00', riders: ['Rinus VeeKay #18', 'Jacob Abel #51'], engine: 'HONDA' },
  { name: 'JUNCOS HOLLINGER RACING', primary: 0x6b2fd6, acc2: 0xf2f2f2, accent: '#6b2fd6', riders: ['Conor Daly #76', 'Sting Ray Robb #77'], engine: 'CHEVROLET' },
  { name: 'PREMA RACING', primary: 0xc8102e, acc2: 0x16171b, accent: '#c8102e', riders: ['Robert Shwartzman #83', 'Callum Ilott #90'], engine: 'CHEVROLET' },
];
// NASCAR: la #47 del modello, poi le altre squadre con i loro colori (il blu e il rosso della livrea ridipinti)
// Stradali: i colori di serie (il primo è quello del modello)
const F40_LIVERIES = [
  { name: 'ROSSO CORSA', primary: null, accent: '#d40000' },
  { name: 'GIALLO MODENA', primary: 0xf2c200, accent: '#f2c200' },
  { name: 'NERO DAYTONA', primary: 0x111216, accent: '#8a8f96' },
  { name: 'BIANCO AVUS', primary: 0xefefea, accent: '#cfd3d8' },
];
const UNO_LIVERIES = [
  { name: 'ROSSO', primary: null, accent: '#c8102e' },
  { name: 'NERO', primary: 0x121316, accent: '#8a8f96' },
  { name: 'BIANCO', primary: 0xeeeeea, accent: '#cfd3d8' },
  { name: 'GRIGIO METALLIZZATO', primary: 0x80868e, accent: '#80868e' },
  { name: 'BLU', primary: 0x1d3f8a, accent: '#2a6fe0' },
];
const MUL_LIVERIES = [
  { name: 'GIALLO', primary: null, accent: '#f2b400' },
  { name: 'VERDE ACQUA', primary: 0x3f8f86, accent: '#3f8f86' },
  { name: 'BLU', primary: 0x22408c, accent: '#2a6fe0' },
  { name: 'ARGENTO', primary: 0xb4b9c0, accent: '#b4b9c0' },
  { name: 'ROSSO', primary: 0xb5121b, accent: '#c8102e' },
];
const YAR_LIVERIES = [
  { name: 'ARGENTO METALLIZZATO', primary: null, accent: '#a9aeb5' },
  { name: 'ROSSO', primary: 0xb3121b, accent: '#c8102e' },
  { name: 'NERO', primary: 0x121316, accent: '#8a8f96' },
  { name: 'BIANCO', primary: 0xefefea, accent: '#cfd3d8' },
  { name: 'BLU', primary: 0x1f4f9c, accent: '#2a6fe0' },
];
const MX5_LIVERIES = [
  { name: 'CLASSIC RED', primary: null, accent: '#c8102e' },
  { name: 'MARINER BLUE', primary: 0x1f4fa8, accent: '#2a6fe0' },
  { name: 'CRYSTAL WHITE', primary: 0xefefea, accent: '#cfd3d8' },
  { name: 'SILVER STONE', primary: 0xa9aeb5, accent: '#a9aeb5' },
  { name: 'BRILLIANT BLACK', primary: 0x121316, accent: '#8a8f96' },
  { name: 'BRITISH RACING GREEN', primary: 0x1d4a32, accent: '#2e7d4f' },
  { name: 'SUNBURST YELLOW', primary: 0xf2c200, accent: '#f2c200' },
];
// stradali scaricate: colore del modello e qualche colore di serie
// (funzione con la sua memoria: si può chiamare anche prima che il resto del file sia pronto)
function roadLiv(c) {
  const C = roadLiv.cache || (roadLiv.cache = {});
  if (C[c]) return C[c];
  const d = ROAD_DB[c];
  if (d.fixed) return (C[c] = [{ name: 'ORIGINALE', primary: null, accent: '#ff8a1c' }]);     // (colori nelle texture: non si ridipinge)
  return (C[c] = [{ name: d.paint != null ? 'DI SERIE' : 'ORIGINALE', primary: null, accent: d.paint != null ? '#' + d.paint.toString(16).padStart(6, '0') : '#ff8a1c' },
    { name: 'ROSSO', primary: 0xb3121b, accent: '#c8102e' }, { name: 'BIANCO', primary: 0xefefea, accent: '#cfd3d8' },
    { name: 'NERO', primary: 0x121316, accent: '#8a8f96' }, { name: 'ARGENTO', primary: 0xa9aeb5, accent: '#a9aeb5' },
    { name: 'BLU', primary: 0x1f4f9c, accent: '#2a6fe0' }, { name: 'GIALLO', primary: 0xf2c200, accent: '#f2c200' }]);
}
const ROAD_INFO = {
  mx5: { team: 'MAZDA MX-5 NA · 1989', engine: '4 cilindri 1,6 L · 5 marce · 7.200 giri · fari a scomparsa', stats: [['POTENZA', 0.12, '116 CV'], ['PESO', 0.42, '940 kg'], ['VELOCITÀ', 0.5, '194 km/h'], ['CARICO', 0.02, 'NIENTE'], ['TRAZIONE', 0.6, 'POSTERIORE']] },
  mul: { team: 'FIAT MULTIPLA · 1998', engine: '4 cilindri 1,6 L 16V · 5 marce · 6.300 giri', stats: [['POTENZA', 0.1, '103 CV'], ['PESO', 0.62, '1300 kg'], ['VELOCITÀ', 0.42, '170 km/h'], ['CARICO', 0.0, 'NIENTE'], ['TRAZIONE', 0.4, 'ANTERIORE']] },
  yar: { team: 'TOYOTA YARIS · 2001', engine: '4 cilindri 1,0 L VVT-i · 5 marce · 6.500 giri', stats: [['POTENZA', 0.07, '68 CV'], ['PESO', 0.38, '830 kg'], ['VELOCITÀ', 0.38, '155 km/h'], ['CARICO', 0.0, 'NIENTE'], ['TRAZIONE', 0.4, 'ANTERIORE']] },
  f40: { team: 'FERRARI F40 · 1987', engine: 'V8 2,9 L biturbo · 5 marce · 7.750 giri', stats: [['POTENZA', 0.48, '478 CV'], ['PESO', 0.55, '1100 kg'], ['VELOCITÀ', 0.85, '324 km/h'], ['CARICO', 0.1, 'QUASI NIENTE'], ['TRAZIONE', 0.6, 'POSTERIORE']] },
  uno: { team: 'FIAT UNO TURBO I.E. · 1995', engine: '4 cilindri 1,4 L turbo · 5 marce · 6.500 giri', stats: [['POTENZA', 0.12, '118 CV'], ['PESO', 0.45, '975 kg'], ['VELOCITÀ', 0.5, '195 km/h'], ['CARICO', 0.02, 'NIENTE'], ['TRAZIONE', 0.4, 'ANTERIORE']] },
};
// garage delle stradali: le frecce cambiano solo la vettura, il colore si sceglie coi pallini in basso a destra
const roadCol = {};
const rcOf = c => roadCol[c] ?? (settings[xKey(c)] | 0);
for (const [k, d] of Object.entries(ROAD_DB)) ROAD_INFO[k] = { team: `${d.label} · ${d.year}`, engine: d.engine, stats: [['POTENZA', Math.min(1, d.hp / 600), d.hp + ' CV'], ['PESO', Math.min(1, d.kg / 1800), d.kg + ' kg'],
  ['VELOCITÀ', Math.min(1, d.vmax / 350), d.vmax + ' km/h'], ['CARICO', 0.02, 'NIENTE'], ['TRAZIONE', d.drive === 'awd' ? 1 : 0.5, d.drive === 'fwd' ? 'ANTERIORE' : d.drive === 'awd' ? 'INTEGRALE' : 'POSTERIORE']] };
const ROAD_ALL = ROAD_CLS.map(c => {
  const o = { cls: c, ...ROAD_INFO[c] }, L = () => xList(c)[rcOf(c)] || xList(c)[0];
  for (const f of ['name', 'primary', 'acc2', 'accent']) Object.defineProperty(o, f, { get: () => L()[f] });
  Object.defineProperty(o, 'k', { get: () => rcOf(c) });
  return o;
});
const roadIdx = () => Math.max(0, roadList().findIndex(e => e.cls === (IS_ROAD ? CAR_CLASS : 'f40')));
const NASCAR_LIVERIES = [
  { name: '#47 ORIGINALE', primary: null, accent: '#1e4fb8' },
  { name: '#24 BLU E ARANCIO', primary: 0x16309a, acc2: 0xff7a12, accent: '#ff7a12' },
  { name: '#3 NERO', primary: 0x111214, acc2: 0xd81e1e, accent: '#d81e1e' },
  { name: '#88 VERDE', primary: 0x0f8a3c, acc2: 0xffd21e, accent: '#0f8a3c' },
  { name: '#9 GIALLO', primary: 0xf2c200, acc2: 0x16171b, accent: '#f2c200' },
  { name: '#19 VIOLA', primary: 0x6a2cd8, acc2: 0xff8a1c, accent: '#6a2cd8' },
  { name: '#11 AZZURRO', primary: 0x22b5e8, acc2: 0xffffff, accent: '#22b5e8' },
  { name: '#22 ROSA', primary: 0xe0218a, acc2: 0x16171b, accent: '#e0218a' },
];
// Hypercar: le tre vetture (ognuna con la sua livrea vera)
const HY_LIVERIES = [
  { name: 'AF CORSE #50', team: 'FERRARI 499P', model: null, accent: '#d40000', engine: 'Hypercar · V6 3,0 L biturbo + ibrido', stats: ['~680 CV', '1030 kg', '~340 km/h'] },
  { name: 'PENSKE #6', team: 'PORSCHE 963', model: 'hpor', accent: '#d40000', engine: 'Hypercar · V8 4,6 L biturbo + ibrido', stats: ['~680 CV', '1030 kg', '~340 km/h'] },
  { name: 'WHELEN #31', team: 'CADILLAC V-SERIES.R', model: 'hcad', accent: '#c8102e', engine: 'Hypercar · V8 5,5 L aspirato + ibrido', stats: ['~680 CV', '1030 kg', '~340 km/h'] },
  { name: 'TEAM WRT', team: 'BMW M HYBRID V8', model: 'hbmw', accent: '#1c69d4', engine: 'Hypercar · V8 4,0 L biturbo + ibrido', stats: ['~680 CV', '1030 kg', '~340 km/h'] },
  { name: 'IRON LYNX #63', team: 'LAMBORGHINI SC63', model: 'hlam', accent: '#6bbf2a', engine: 'Hypercar · V8 3,8 L biturbo + ibrido', stats: ['~680 CV', '1030 kg', '~340 km/h'] },
];
const hyIdx = () => Math.max(0, HY_LIVERIES.findIndex(e => (e.model || 'gt3r') === (settings.hyCar || 'gt3r')));
const GT_LIVERIES = [
  { name: 'MANTHEY #91', team: 'PORSCHE 992 GT3 R', primary: null, accent: '#ffd21e' },
  { name: 'NOVA ARANCIO', team: 'PORSCHE 992 GT3 R', primary: 0xff8a1c, accent: '#ff8a1c', acc2: 0x16171b },
  { name: 'BLU NOTTE', team: 'PORSCHE 992 GT3 R', primary: 0x1b3a8a, accent: '#2a6fe0', acc2: 0xffd21e },
  { name: 'VERDE CORSA', team: 'PORSCHE 992 GT3 R', primary: 0x0a7d3e, accent: '#2ee06f', acc2: 0xffffff },
  { name: 'ROSSO FUOCO', team: 'PORSCHE 992 GT3 R', primary: 0xd8231f, accent: '#ff3b30', acc2: 0xffffff },
  { name: 'VERSTAPPEN RACING', team: 'FERRARI 296 GT3', model: 'f296', accent: '#e8202c', engine: 'GT3 · 3,0 L V6 biturbo', stats: ['~600 CV', '1250 kg', '~285 km/h'] },
  { name: 'AMG GT3', team: 'MERCEDES-AMG SLS GT3', model: 'sls', accent: '#c9ccd2', engine: 'GT3 · 6,2 L V8', stats: ['~550 CV', '1300 kg', '~280 km/h'] },
  { name: 'IRON DAMES', team: 'LAMBORGHINI HURACÁN GT3', model: 'lam', accent: '#e0218a', engine: 'GT3 · 5,2 L V10', stats: ['~585 CV', '1260 kg', '~285 km/h'] },
  { name: 'R&D SPORT', team: 'SUBARU BRZ GT300', model: 'brz', accent: '#1f5fd6', engine: 'GT300 · 2,4 L boxer 4 cilindri', stats: ['~550 CV', '1250 kg', '~280 km/h'] },
  { name: 'MASERATI', team: 'MASERATI MC20 GT3', model: 'mas', accent: '#6b3fb0', engine: 'GT3 · 3,0 L V6 biturbo', stats: ['~550 CV', '1250 kg', '~285 km/h'] },
  { name: 'VASSER SULLIVAN', team: 'TOYOTA GR GT3', model: 'toy', accent: '#e6e04a', engine: 'GT3 · 4,0 L V8 biturbo', stats: ['~550 CV', '1300 kg', '~285 km/h'] },
  { name: 'FORD PERFORMANCE', team: 'FORD MUSTANG GT3', model: 'ford', accent: '#bdb83a', engine: 'GT3 · 5,4 L V8', stats: ['~580 CV', '1320 kg', '~285 km/h'] },
  { name: 'INCEPTION RACING', team: 'MCLAREN 720S GT3', model: 'mcl', accent: '#e8331f', engine: 'GT3 · 4,0 L V8 biturbo', stats: ['~550 CV', '1280 kg', '~285 km/h'] },
  { name: 'RED BULL', team: 'MERCEDES-AMG GT3 EVO', model: 'amg', accent: '#1e2a78', engine: 'GT3 · 6,2 L V8', stats: ['~550 CV', '1285 kg', '~285 km/h'] },
  { name: 'ASTON MARTIN RACING', team: 'ASTON MARTIN VANTAGE GT3', model: 'amv', accent: '#1f4fbf', engine: 'GT3 · 6,0 L V12', stats: ['~600 CV', '1250 kg', '~285 km/h'] },
  { name: 'BMW M MOTORSPORT', team: 'BMW M4 GT3', model: 'm4', accent: '#1c69d4', engine: 'GT3 · 3,0 L 6 cilindri biturbo', stats: ['~590 CV', '1300 kg', '~285 km/h'] },
].filter(e => (e.model ? GT3_ALL.includes(e.model) : e.primary == null || PUBLIC));   // i colori inventati della Porsche solo nell'edizione pubblica
// macchine speciali: prima le due vere (Renault R26 2006, McLaren MP4/5 1989), poi i colori delle altre squadre di quegli anni
// macchine speciali: prima le vere (una per stagione), poi i colori delle altre squadre di quegli anni
const SPEC_ORDER = ['r26', 'mp45', 'f2002', 'f2004', 'rb8', 'w11'];
// (solo le vetture vere, una per stagione: niente altri colori)
const SPECIALS = SPEC_ORDER.map(k => SEASONS[k][0]);
const specKind = e => kindOfTeam(e && e.id) || 'r26';
// schede delle macchine speciali nel garage
const SPEC_STATS = {
  r26: [['POTENZA', 0.9, '~750 CV'], ['PESO', 0.25, '605 kg'], ['VELOCITÀ', 0.95, '~330 km/h'], ['CARICO', 0.72, 'MEDIO'], ['GOMME', 0.6, 'SCANALATE']],
  mp45: [['POTENZA', 0.82, '~685 CV'], ['PESO', 0.2, '500 kg'], ['VELOCITÀ', 0.9, '~320 km/h'], ['CARICO', 0.45, 'BASSO'], ['CAMBIO', 0.5, 'MANUALE 6']],
  f2002: [['POTENZA', 0.95, '~835 CV'], ['PESO', 0.24, '600 kg'], ['VELOCITÀ', 0.96, '~335 km/h'], ['CARICO', 0.7, 'MEDIO'], ['GOMME', 0.6, 'SCANALATE']],
  f2004: [['POTENZA', 0.98, '~865 CV'], ['PESO', 0.25, '605 kg'], ['VELOCITÀ', 0.98, '~345 km/h'], ['CARICO', 0.76, 'MEDIO-ALTO'], ['GOMME', 0.6, 'SCANALATE']],
  w11: [['POTENZA', 1, '~1000 CV IBRIDI'], ['PESO', 0.45, '746 kg'], ['VELOCITÀ', 0.98, '~350 km/h'], ['CARICO', 1, 'ALTISSIMO'], ['GOMME', 0.9, 'SLICK']],
  rb8: [['POTENZA', 0.92, '~750 CV + KERS'], ['PESO', 0.3, '640 kg'], ['VELOCITÀ', 0.93, '~320 km/h'], ['CARICO', 0.88, 'ALTO'], ['GOMME', 0.85, 'SLICK']],
};
// stradali: ricerca per nome (marca, modello, anno, motore) e gruppi veloci
const ROAD_GROUPS = [['tutte', 'TUTTE'], ['camion', 'CAMION'], ['rally', 'RALLY'], ['util', 'UTILITARIE'], ['sport', 'SPORTIVE'], ['super', 'SUPERCAR'], ['epoca', "D'EPOCA"], ['suv', 'SUV E FURGONI'], ['ele', 'ELETTRICHE']];
const ROAD_OLD = { f40: ['super', 1987], uno: ['util', 1995], mul: ['util', 1998], yar: ['util', 2001], mx5: ['sport', 1989] };
function roadGroups(c) {
  const d = ROAD_DB[c], g = new Set();
  if (d) {
    if (TRUCKS.includes(c)) { g.add('camion'); return g; }
    if (d.ev) g.add('ele');
    if (['yarisr1', 'i20r1', 'pumar1', 'stratos', 'delta', 'quattro', 's22b', 'evo6'].includes(c)) g.add('rally');
    if (['qashqai', 'jeep', 'ducato', 'evoque', 'duster', 'townace', 'express', 'p3008', 'c15', 'tractor', 'transit', 'fiorino', 'tucson15', 'q7', 'countryman', 'xclass', 'kona', 'nv200', 'sprinter19', 'forester', 'x3', 'tonale', 'renegade', 'gla', 'cayenne', 'rav4', 'expert', 'x2', 'stelvio', 'ml250', 'carens', 'smax', 'hilux05', 'gladiator', 'lx570', 'f150', 'explorer16', 'x4', 'x5', 'wrv', 'escalade', 'e150', 'dbx', 'rabbit', 'comanche', 'fj40'].includes(c)) g.add('suv');
    if (d.year < 1990) g.add('epoca');
    if (d.hp >= 400) g.add('super'); else if (d.hp >= 170) g.add('sport'); else if (!g.has('suv')) g.add('util');
  } else { const [k, y] = ROAD_OLD[c] || ['util', 2000]; g.add(k); if (y < 1990) g.add('epoca'); }
  return g;
}
const roadText = e => `${e.team || ''} ${e.engine || ''} ${(ROAD_DB[e.cls] || {}).short || ''} ${e.cls}`.toLowerCase();
const roadList = () => {
  const q = (gState.q || '').trim().toLowerCase(), grp = gState.grp || 'tutte';
  const L = ROAD_ALL.filter(e => (grp === 'tutte' || roadGroups(e.cls).has(grp)) && (!q || q.split(/\s+/).every(w => roadText(e).includes(w))));
  return L.length ? L : ROAD_ALL;
};
// elenco delle stradali con le foto (si filtra con la ricerca e i gruppi; una foto = una vettura)
const roadMatch = () => {
  const q = (gState.q || '').trim().toLowerCase(), grp = gState.grp || 'tutte';
  return ROAD_ALL.filter(e => (grp === 'tutte' || roadGroups(e.cls).has(grp)) && (!q || q.split(/\s+/).every(w => roadText(e).includes(w))));
};
function renderRoadList() {
  $('rgChips').innerHTML = ROAD_GROUPS.map(([k, n]) => `<button data-g="${k}" class="${(gState.grp || 'tutte') === k ? 'sel' : ''}">${n}</button>`).join('');
  const L = roadMatch();
  $('rgList').innerHTML = L.length ? L.map(e => {
    const d = ROAD_DB[e.cls], st = e.stats || [];
    const sub = d ? `${d.year} · ${d.hp} CV · ${d.drive === 'fwd' ? 'anteriore' : d.drive === 'awd' ? 'integrale' : 'posteriore'}` : (st.map(r => r[2]).slice(0, 2).join(' · '));
    return `<button class="rgCard${e.cls === CAR_CLASS ? ' mine' : ''}" data-c="${e.cls}"><span class="rgImg"><img src="assets/thumbs/${e.cls}.webp" alt="" loading="lazy"></span><b>${(e.team || '').replace(/ · \d{4}$/, '')}</b><small>${sub}</small></button>`;
  }).join('') : '<p class="rgNone">Nessuna macchina trovata</p>';
}
function openRoadGrid() {
  $('rgTabs').innerHTML = [...document.querySelectorAll('#gTabs [data-cat]')].map(b => `<button data-cat="${b.dataset.cat}" class="${b.dataset.cat === 'road' ? 'sel' : ''}">${b.textContent}</button>`).join('');
  $('rgQuery').value = gState.q || '';
  renderRoadList();
  $('roadGrid').classList.remove('hidden');
  document.querySelector('#menuGarage .garagePanel').classList.add('hidden'); $('gColors').classList.add('hidden');
}
function closeRoadGrid() { $('roadGrid').classList.add('hidden'); document.querySelector('#menuGarage .garagePanel').classList.remove('hidden'); }
const gList = () => (gState.cat === 'mine' ? myCars() : gState.cat === 'road' ? roadList() : gState.cat === 'hyper' ? HY_LIVERIES : isX(gState.cat) ? xList(gState.cat) : gState.cat === 'gt' ? GT_LIVERIES : gState.cat === 'r26' ? SPECIALS : TEAMS_2026);
const mineIdx = () => Math.max(0, myCars().findIndex(t => t.uid === settings.tuneId));
const gIdx = () => { const L = gList(), k = L.findIndex(t => t.id === settings.f1Team); if (k >= 0 || gState.cat !== 'r26') return Math.max(0, k);
  const kd = kindOfTeam(settings.f1Team); return Math.max(0, L.findIndex(t => kindOfTeam(t.id) === kd)); };     // (squadra non originale: la vera della stessa stagione)
const porscheLiv = () => { const L = GT_LIVERIES[settings.gtLiv | 0]; return L && !L.model ? settings.gtLiv | 0 : 0; };
const gtIdx = () => { const v = settings.gtCar || 'gt3r'; return v === 'gt3r' ? porscheLiv() : Math.max(0, GT_LIVERIES.findIndex(e => e.model === v)); };
// pick = true: primo passo del Gran Premio / prova a tempo (scegli la scuderia, poi avanti)
function openGarage(pick = false) {
  if (!gtReady()) return;
  if (!garage) { garage = new Garage(renderer, scene.environment); }
  garage.resize(innerWidth, innerHeight);
  gState.pick = pick;
  gState.cat = ARC() ? 'toon' : IS_ROAD ? 'road' : XCLS || IS_HYPER ? CAR_CLASS : IS_R26 ? 'r26' : IS_F1 ? 'f1' : 'gt';
  if (activeTune()) gState.cat = 'mine';
  gState.idx = gState.cat === 'mine' ? mineIdx() : gState.cat === 'road' ? roadIdx() : gState.cat === 'gt' ? gtIdx() : gState.cat === 'hyper' ? hyIdx() : isX(gState.cat) ? (settings[xKey(gState.cat)] | 0) : gIdx();
  $('gSteps').innerHTML = pick ? '<b class="on">SCUDERIA</b><span> › CIRCUITO › IMPOSTAZIONI</span>' : '<b class="on">GARAGE</b>';
  $('gTitle').classList.toggle('hidden', !pick);
  $('gTitle').textContent = settings.gameType === 'trial' ? 'PROVA A TEMPO · SCEGLI LA VETTURA' : 'GRAN PREMIO · SCEGLI LA SCUDERIA';
  $('garageReplay').classList.toggle('hidden', pick);
  $('garageUse').textContent = pick ? 'AVANTI ›' : 'GUIDALA ›';
  showMenuPage('menuGarage');
  showGarageCar();
  if (gState.cat === 'road') openRoadGrid(); else closeRoadGrid();
}
let gToken = 0;
async function showGarageCar() {
  let cat = gState.cat; const tok = ++gToken;
  $('tuneBox').classList.add('hidden');
  document.querySelectorAll('#gTabs [data-cat]').forEach(b => b.classList.toggle('sel', b.dataset.cat === cat));
  const list = gList(); let e = list[gState.idx];
  // le mie auto: si mostra la vettura di partenza, con il nome e i valori cambiati
  const T = cat === 'mine' ? e : null;
  $('gTune').classList.toggle('hidden', cat === 'mine' && !T);
  $('garageUse').disabled = cat === 'mine' && !T;
  if (cat === 'mine') {
    if (!T) {
      $('gLoading').classList.add('hidden'); $('gCount').textContent = '0 / 0'; $('gStats').innerHTML = '';
      $('gColors').classList.add('hidden'); $('gToList').classList.add('hidden'); $('gSearch').classList.add('hidden'); closeRoadGrid();
      $('gTeam').textContent = 'LE MIE AUTO'; $('gName').textContent = 'NESSUNA AUTO SALVATA';
      $('gDrivers').textContent = "Scegli una vettura in un'altra sezione, premi 🔧 MODIFICA, cambia potenza, peso, aderenza… e salvala con un nome.";
      return;
    }
    ({ cat, e } = tuneBase(T));
  }
  const kind = cat === 'road' ? e.cls : cat === 'gt' ? 'gt' : isX(cat) || cat === 'hyper' ? cat : cat === 'r26' ? specKind(e) : 'f1';
  const gvar = (cat === 'gt' || cat === 'hyper') && e.model ? e.model : null;
  $('gCount').textContent = `${gState.idx + 1} / ${list.length}`;
  $('gLoading').classList.remove('hidden');
  try { await loadKind(kind); if (kind === 'f1') { await loadLiveryMaps(); await loadF1Team(e.id, 'hi').catch(() => null); } if (gvar) await loadVariant(gvar, 'hi'); } catch (err) { $('gLoading').textContent = 'VETTURA NON DISPONIBILE'; return; }
  if (tok !== gToken) return;
  $('gLoading').classList.add('hidden');
  let m = kind === 'hyper' ? createGT({ kind, ...(gvar ? { variant: gvar } : {}) }) : isX(kind) ? createGT({ kind, ...(e.primary != null ? { primary: e.primary, accent: e.acc2 } : {}) }) : kind !== 'gt' ? createGT({ kind, team: e }) : createGT({ kind, ...(gvar ? { variant: gvar } : e.primary != null ? { primary: e.primary, accent: e.acc2 } : {}) });
  if (cat === 'toon') m = cartoonize(m);
  // ricerca (solo stradali): ora è nell'elenco con le foto; qui il pulsante per tornarci
  $('gSearch').classList.add('hidden');
  $('gToList').classList.toggle('hidden', cat !== 'road' || !!T);
  if (cat === 'road') {
    $('gChips').innerHTML = ROAD_GROUPS.map(([k, n]) => `<button data-g="${k}" class="${(gState.grp || 'tutte') === k ? 'sel' : ''}">${n}</button>`).join('');
    const q = (gState.q || '').trim(), L = roadList(), none = (q || (gState.grp || 'tutte') !== 'tutte') && L === ROAD_ALL;
    if (none) $('gCount').textContent = 'nessuna trovata';
  }
  // pallini dei colori (solo stradali)
  $('gColors').classList.toggle('hidden', cat !== 'road' || !!T || !$('roadGrid').classList.contains('hidden'));     // (non sopra l'elenco con le foto)
  if (cat === 'road') $('gColors').innerHTML = xList(e.cls).map((c, k) => `<button data-k="${k}" class="${k === e.k ? 'sel' : ''}" style="background:${c.primary != null ? "#" + c.primary.toString(16).padStart(6, "0") : c.accent}" title="${c.name}" aria-label="${c.name}"></button>`).join('');
  if (m.popup) m.popup.rotation.z = window.__popDown ? POPUP_DOWN : 0;     // MX-5: in garage coi fari alzati
  garage.setCar(m, kind !== 'gt' && kind !== 'hyper' && !isX(kind) ? e.colors[1] : e.accent);
  // schede
  if (cat === 'r26') {
    // MACCHINE SPECIALI: la vera di ogni stagione; le altre squadre sono i loro colori sulla stessa vettura
    const C = CLASSICS[kind], hero = SEASONS[kind][0] === e;
    $('gTeam').textContent = hero ? `MACCHINE SPECIALI · ${C.year}` : `${e.name} · ${C.year}`;
    $('gName').textContent = hero ? `${C.name} · ${C.year}` : `${e.car} (${C.name.replace(/^\S+ /, '')})`;
    $('gDrivers').textContent = e.drivers.map((d, k) => `${d} #${e.numbers[k]}`).join(' · ') + ' · ' + C.engine;
  } else if (kind === 'f1') {
    $('gTeam').textContent = cat === 'toon' ? `${e.name} · CARTOON` : e.name;
    $('gName').textContent = e.car;
    $('gDrivers').textContent = e.drivers.join(' · ');
  } else if (cat === 'road') {
    $('gTeam').textContent = 'STRADALI · ' + e.name; $('gName').textContent = e.team; $('gDrivers').textContent = e.engine;
  } else if (kind === 'hyper') {
    $('gTeam').textContent = e.team; $('gName').textContent = e.name; $('gDrivers').textContent = e.engine;
  } else if (kind === 'nascar') {
    $('gTeam').textContent = 'NASCAR · ' + e.name; $('gName').textContent = 'CHEVROLET CAMARO ZL1 · 2018'; $('gDrivers').textContent = 'V8 5,86 L aspirato · 4 marce · 9.500 giri';
  } else if (kind === 'indy') {
    $('gTeam').textContent = 'INDYCAR · ' + e.name; $('gName').textContent = 'DALLARA IR-18 · ' + e.engine; $('gDrivers').textContent = e.riders.join(' · ') + ' · V6 2,2 L biturbo · 6 marce · 12.000 giri';
  } else if (kind === 'moto') {
    $('gTeam').textContent = 'MOTOGP · ' + e.name; $('gName').textContent = 'DUCATI DESMOSEDICI GP25'; $('gDrivers').textContent = e.riders.join(' · ') + ' · V4 1000 cc · 6 marce · 18.000 giri';
  } else if (kind === 'kart') {
    $('gTeam').textContent = 'KART · ' + e.name; $('gName').textContent = 'KART 125 KZ'; $('gDrivers').textContent = 'Motore 2 tempi 125 cc · 6 marce · 13.500 giri';
  } else {
    $('gTeam').textContent = e.team; $('gName').textContent = e.name; $('gDrivers').textContent = e.engine || 'GT3 · 4,2 L boxer · 6 cilindri';
  }
  const st = cat === 'road' ? e.stats.map(r => r.slice()) : cat === 'hyper' ? [['POTENZA', 0.78, e.stats[0]], ['PESO', 0.5, e.stats[1]], ['VELOCITÀ', 0.9, e.stats[2]], ['CARICO', 0.8, 'ALTO'], ['IBRIDO', 1, 'SÌ']]
    : cat === 'nascar' ? [['POTENZA', 0.7, '~750 CV'], ['PESO', 0.78, '1550 kg'], ['VELOCITÀ', 0.86, '~320 km/h'], ['CARICO', 0.35, 'BASSO'], ['SCIA', 1, 'FORTISSIMA']]
    : cat === 'indy' ? [['POTENZA', 0.72, '~750 CV'], ['PESO', 0.38, '~800 kg'], ['VELOCITÀ', 0.98, '~370 km/h'], ['CARICO', 0.75, 'MEDIO-ALTO'], ['SCIA', 0.8, 'FORTE']]
    : cat === 'moto' ? [['POTENZA', 0.3, '~290 CV'], ['PESO', 0.08, '157 kg'], ['VELOCITÀ', 0.95, '~360 km/h'], ['PIEGA', 1, '62°'], ['FRENATA', 0.7, '1,45 g']]
    : cat === 'kart' ? [['POTENZA', 0.12, '~48 CV'], ['PESO', 0.05, '175 kg'], ['VELOCITÀ', 0.35, '~130 km/h'], ['CARICO', 0.02, 'NESSUNO'], ['AGILITÀ', 1, 'MASSIMA']]
    : cat === 'gt'
    ? [['POTENZA', 0.56, e.stats ? e.stats[0] : '~560 CV'], ['PESO', 0.62, e.stats ? e.stats[1] : '1240 kg'], ['VELOCITÀ', 0.78, e.stats ? e.stats[2] : '~280 km/h'], ['CARICO', 0.35, 'BASSO'], ['FRENATA', 0.6, '31 kN']]
    : cat === 'r26' ? SPEC_STATS[kind].map(r => r.slice())
    : [['POTENZA', 1, '~1000 CV'], ['PESO', 0.4, '798 kg'], ['VELOCITÀ', 0.97, '~340 km/h'], ['CARICO', 0.95, 'ALTO'], ['FRENATA', 0.95, '41 kN']];
  if (cat === 'toon') st.push(['GUIDA', 1, 'ARCADE']);
  else if (kind === 'f1') st.push(['SQUADRA', Math.min(1, 0.45 + e.tier * 0.18), ['', 'MEDIA', 'BUONA', 'TOP', 'TOP'][e.tier] || '']);
  if (T) {
    $('gTeam').textContent = 'LE MIE AUTO · ' + T.base;
    $('gName').textContent = T.name;
    st.length = 0; st.push(...tuneStats(T));
  }
  $('gStats').innerHTML = st.map(([l, v, t]) => `<div class="gStat"><span>${l}</span><span class="bar"><i style="width:${Math.round(v * 100)}%"></i></span><b>${t}</b></div>`).join('');
}
document.querySelectorAll('#gTabs [data-cat]').forEach(b => b.addEventListener('click', () => {
  gState.cat = b.dataset.cat;
  gState.idx = gState.cat === 'mine' ? mineIdx() : gState.cat === 'road' ? roadIdx() : gState.cat === 'gt' ? gtIdx() : gState.cat === 'hyper' ? hyIdx() : isX(gState.cat) ? (settings[xKey(gState.cat)] | 0) : gIdx();
  showGarageCar();
  if (gState.cat === 'road') openRoadGrid(); else closeRoadGrid();
}));
$('gColors').addEventListener('click', ev => { const b = ev.target.closest('button[data-k]'); if (!b) return; const e = gList()[gState.idx]; if (!e || !e.cls) return; roadCol[e.cls] = +b.dataset.k; showGarageCar(); });
$('rgQuery').addEventListener('input', () => { gState.q = $('rgQuery').value; renderRoadList(); });
$('rgQuery').addEventListener('keydown', ev => ev.stopPropagation());
$('rgChips').addEventListener('click', ev => { const b = ev.target.closest('button[data-g]'); if (!b) return; gState.grp = b.dataset.g; renderRoadList(); });
$('rgList').addEventListener('click', ev => {
  const b = ev.target.closest('button[data-c]'); if (!b) return;
  gState.cat = 'road'; gState.idx = Math.max(0, roadList().findIndex(e => e.cls === b.dataset.c));
  closeRoadGrid(); showGarageCar();
});
$('rgTabs').addEventListener('click', ev => { const b = ev.target.closest('button[data-cat]'); if (!b || b.dataset.cat === 'road') return; closeRoadGrid(); document.querySelector(`#gTabs [data-cat="${b.dataset.cat}"]`).click(); });
$('rgBack').addEventListener('click', () => { closeRoadGrid(); $('garageBack').click(); });
$('gToList').addEventListener('click', openRoadGrid);
$('gQuery').addEventListener('input', () => { gState.q = $('gQuery').value; gState.idx = 0; showGarageCar(); });
$('gQuery').addEventListener('keydown', ev => ev.stopPropagation());
$('gChips').addEventListener('click', ev => { const b = ev.target.closest('button[data-g]'); if (!b) return; gState.grp = b.dataset.g; gState.idx = 0; showGarageCar(); });
$('gPrev').addEventListener('click', () => { const L = gList().length; gState.idx = (gState.idx - 1 + L) % L; showGarageCar(); });
$('gNext').addEventListener('click', () => { const L = gList().length; gState.idx = (gState.idx + 1) % L; showGarageCar(); });

// ---------------------------------------------------------------- le mie auto (officina)
// Una vettura del garage con i suoi dati veri (CV, giri, kg, kN, carico, trazione…) tutti modificabili, salvata con un nome.
// Vale per la tua macchina (gli avversari restano originali). I numeri si scrivono liberi: il cursore è solo una comodità.
function myCars() { return settings.myCars || (settings.myCars = []); }
function activeTune() {
  const t = settings.tuneId && myCars().find(x => x.uid === settings.tuneId); if (!t || t.cls !== CAR_CLASS) return null;
  normTune(t); if (t.v === 2 && hasRearPart(t) && !t.stockWing) syncStockWing(t);     // auto salvate prima della sostituzione dell'ala
  return t;
}
const catList = c => (c === 'road' ? ROAD_ALL : c === 'hyper' ? HY_LIVERIES : isX(c) ? xList(c) : c === 'gt' ? GT_LIVERIES : c === 'r26' ? SPECIALS : TEAMS_2026);
const clsOf = (cat, e) => (cat === 'road' ? e.cls : cat === 'gt' ? 'gt' : isX(cat) || cat === 'hyper' ? cat : cat === 'r26' ? specKind(e) : 'f1');
function tuneBase(T) {
  const L = catList(T.cat);
  const e = T.cat === 'road' ? ROAD_ALL.find(x => x.cls === T.cls) : T.tid != null ? L.find(x => x.id === T.tid) : L[T.idx];
  return { cat: T.cat, e: e || L[0] };
}
function DOWN_K() { return 193; }      // kg di carico a 200 km/h per 1 m² di ClA (½·ρ·v²/g) (funzione: la fisica nasce prima di questa riga)
function specOf(cls) { return SPECS[cls] || SPEC; }
// potenza dichiarata della vettura di partenza (CV)
function hpOf(cls) {
  const H = { f1: 1000, gt: 565, hyper: 680, kart: 48, moto: 290, indy: 750, nascar: 750, r26: 750, mp45: 690, f2002: 835, f2004: 900, rb8: 750, w11: 1000 };
  if (ROAD_DB[cls] && ROAD_DB[cls].hp) return ROAD_DB[cls].hp;
  if (H[cls]) return H[cls];
  const S = specOf(cls); return Math.round(S.car.torque * (S.rpm || 12500) * 0.75 / 9549 / 0.7355);
}
// i dati veri della vettura di partenza, nelle unità di tutti i giorni
function tuneDefaults(cls) {
  const S = specOf(cls), C = S.car, G = S.geom, L = G.axleF - G.axleR;
  return { v: 2, hp: hpOf(cls), rpm: S.rpm || (CLASSICS[cls] && CLASSICS[cls].rpm) || 12500, mass: C.mass, front: Math.round(-G.axleR / L * 100),
    mu: +C.mu.toFixed(2), rear: Math.round((S.rearGrip ?? 1.1) * 100), down: Math.round(C.ClA * DOWN_K() / 10) * 10, aeroF: 43, cda: +C.CdA.toFixed(2),
    brakeKN: Math.round(C.brake / 100) / 10, bias: Math.round((S.brakeBias ?? 0.57) * 100), drive: S.awd ? 'awd' : S.fwd ? 'fwd' : 'rwd',
    lsd: Math.round((S.lsd ?? 1) * 100), steer: 100, susp: 100, gear: 100 };
}
// auto salvate con la prima versione (solo percentuali): si portano ai valori veri
function normTune(t) {
  if (t.v === 2) return t;
  const D = tuneDefaults(t.cls);
  Object.assign(t, { ...D, mass: t.mass ?? D.mass, down: t.down ?? D.down, bias: t.bias ?? D.bias,
    hp: Math.round(D.hp * (t.power ?? 1)), mu: +(D.mu * (t.grip ?? 1)).toFixed(2), brakeKN: +(D.brakeKN * (t.brake ?? 1)).toFixed(1), gear: Math.round((t.gear ?? 1) * 100) });
  delete t.power; delete t.grip; delete t.brake;
  return t;
}
const kgOff = cls => (ROAD_DB[cls] && ROAD_DB[cls].kg ? specOf(cls).car.mass - ROAD_DB[cls].kg : 0);     // peso a vuoto, come nella scheda
// velocità massima stimata: quella dove la potenza non vince più l'aria, o il limitatore in ultima marcia
function vmaxOf(T) {
  const S = specOf(T.cls), P = T.hp * 735.5 * 0.86;
  const vAir = Math.cbrt(2 * P / (1.225 * Math.max(0.05, T.cda)));
  const gears = S.gears || (CLASSICS[T.cls] && CLASSICS[T.cls].gears) || [17.0, 13.6, 11.2, 9.3, 7.8, 6.6, 5.5, 4.55];
  const vGear = T.rpm / 60 * 2 * Math.PI * S.geom.wheelR / (gears[gears.length - 1] / (T.gear / 100));
  return Math.round(Math.min(vAir, vGear) * 3.6);
}
const DRIVE_NAME = { rwd: 'POSTERIORE', fwd: 'ANTERIORE', awd: 'INTEGRALE' };
function tuneStats(T0) {
  const T = normTune(T0), v = vmaxOf(T);
  return [
    ['POTENZA', Math.min(1, T.hp / 1200), `${Math.round(T.hp)} CV`],
    ['PESO', Math.min(1, T.mass / 2500), `${Math.round(T.mass - kgOff(T.cls))} kg`],
    ['VELOCITÀ', Math.min(1, v / 420), `~${v} km/h`],
    ['CARICO', Math.min(1, T.down / 2000), `${T.down} kg`],
    ['ADERENZA', Math.min(1, T.mu / 2), `μ ${T.mu}`],
    ['TRAZIONE', T.drive === 'awd' ? 1 : 0.5, DRIVE_NAME[T.drive]],
  ];
}
// la fisica della tua vettura: valori originali tenuti da parte, poi quelli della tua auto (o di nuovo gli originali)
var physBase = null;
function applyTune() {
  if (!phys) return null;
  const B = physBase && physBase.p === phys ? physBase : (physBase = { p: phys, spec: phys.spec, torque: phys.peakTorque, rpm: phys.maxRpm, mass: phys.baseMass, mu: phys.mu, rear: phys.rearGrip,
    ClA: phys.ClA, aeroF: phys.aeroBalance, CdA: phys.CdA, brake: phys.maxBrakeForce, gears: phys.gears.slice(), bias: phys.brakeBias,
    Iz: phys.Iz, Ip: phys.Ipitch, Ir: phys.Iroll, k: phys.springK, c: phys.damperC, arb: phys.arbK.slice() });
  const t = activeTune();
  const restore = () => {
    Object.assign(phys, { spec: B.spec, peakTorque: B.torque, maxRpm: B.rpm, rpmK: B.rpm / 12500, baseMass: B.mass, mu: B.mu, rearGrip: B.rear, ClA: B.ClA, aeroBalance: B.aeroF,
      CdA: B.CdA, maxBrakeForce: B.brake, gears: B.gears.slice(), brakeBias: B.bias, Iz: B.Iz, Ipitch: B.Ip, Iroll: B.Ir, springK: B.k, damperC: B.c, arbK: B.arb.slice() });
  };
  restore();
  phys.setWheelbase(phys.a + phys.b, phys.frontW0);
  if (t) {
    const D = tuneDefaults(t.cls), mr = t.mass / B.mass, sk = mr * t.susp / 100;
    // potenza: la coppia cresce con i CV; con più giri la stessa coppia dà più potenza
    phys.peakTorque = B.torque * (t.hp / D.hp) * (B.rpm / t.rpm);
    phys.maxRpm = t.rpm; phys.rpmK = t.rpm / 12500;
    phys.baseMass = t.mass;
    phys.Iz = B.Iz * mr; phys.Ipitch = B.Ip * mr; phys.Iroll = B.Ir * mr;
    phys.springK = B.k * sk; phys.damperC = B.c * sk; phys.arbK = B.arb.map(v => v * sk);
    // distribuzione dei pesi: si sposta il baricentro tra i due assi
    phys.setWheelbase(phys.a + phys.b, Math.max(0.05, Math.min(0.95, t.front / 100)));
    phys.mu = t.mu; phys.rearGrip = t.rear / 100;
    phys.ClA = t.down / DOWN_K(); phys.aeroBalance = t.aeroF / 100; phys.CdA = t.cda;
    phys.maxBrakeForce = t.brakeKN * 1000; phys.brakeBias = t.bias / 100;
    phys.gears = B.gears.map(g => g / (t.gear / 100));
    // trazione, differenziale e sterzo stanno nella "scheda" della vettura: una copia solo per la tua
    phys.spec = Object.create(B.spec, { fwd: { value: t.drive === 'fwd' }, awd: { value: t.drive === 'awd' }, lsd: { value: t.lsd / 100 }, steer: { value: B.spec.steer * t.steer / 100 } });
  }
  phys.mass = phys.baseMass + phys.fuel;
  try { syncLabParts(); } catch (e) { console.warn('pezzi disegnati', e); }
  return t;
}
// finestra delle modifiche: una delle mie auto (si modifica) oppure una nuova, dalla vettura che stai guardando
let tuneEdit = null;
function openTune() {
  const cur = gList()[gState.idx];
  if (!cur) return;
  let base;
  if (gState.cat === 'mine') base = normTune(cur);
  else {
    const cat = gState.cat, cls = clsOf(cat, cur);
    base = { cat, cls, tid: cat === 'f1' || cat === 'r26' || cat === 'toon' ? cur.id : null, idx: gState.idx, k: cat === 'road' ? cur.k : 0,
      base: cat === 'road' ? $('gName').textContent : `${$('gTeam').textContent} · ${$('gName').textContent}`, name: '', ...tuneDefaults(cls) };
  }
  tuneEdit = JSON.parse(JSON.stringify(base));
  renderTune();
  $('tuneBox').classList.remove('hidden');
}
function renderTune() {
  const T = tuneEdit, D = tuneDefaults(T.cls), off = kgOff(T.cls);
  // [chiave, nome, unità, cursore da, cursore a, passo, spiegazione, mostra (dal valore salvato), salva (dal numero scritto)]
  const R = [
    ['hp', 'POTENZA', 'CV', 1, Math.max(2000, D.hp * 3), 1, `originale ${D.hp} CV`],
    ['rpm', 'GIRI MASSIMI', 'giri/min', 1000, Math.max(25000, D.rpm * 2), 100, `originale ${D.rpm} · più giri: più potenza in alto, cambi più tardi`],
    ['mass', 'PESO', 'kg', 1, Math.max(3000, D.mass * 3), 5, `originale ${D.mass - off} kg`, v => v - off, v => v + off],
    ['front', 'PESO SULL\'ANTERIORE', '%', 5, 95, 1, `originale ${D.front} % · più dietro: più trazione, più sovrasterzo`],
    ['mu', 'ADERENZA GOMME', 'μ', 0.1, 3, 0.01, `originale ${D.mu} · 1 = gomma stradale, 1,8 = slick da F1`],
    ['rear', 'GOMME POSTERIORI', '% delle anteriori', 50, 200, 1, `originale ${D.rear} % · meno: la vettura gira di più (sovrasterzo)`],
    ['down', 'CARICO AERODINAMICO', 'kg a 200 km/h', 0, Math.max(3000, D.down * 3), 10, `originale ${D.down} kg`],
    ['aeroF', 'CARICO SULL\'ANTERIORE', '%', 0, 100, 1, `originale ${D.aeroF} %`],
    ['cda', 'RESISTENZA DELL\'ARIA', 'm² (Cx·S)', 0.05, 3, 0.01, `originale ${D.cda} · meno: più velocità massima`],
    ['brakeKN', 'FRENI', 'kN', 1, Math.max(100, D.brakeKN * 3), 0.5, `originale ${D.brakeKN} kN`],
    ['bias', 'RIPARTIZIONE FRENATA', '% davanti', 0, 100, 1, `originale ${D.bias} %`],
    ['lsd', 'DIFFERENZIALE AUTOBLOCCANTE', '%', 0, 300, 5, `originale ${D.lsd} % · più alto: meno ruote che pattinano`],
    ['steer', 'STERZO', '% dell\'angolo', 10, 300, 5, 'originale 100 %'],
    ['susp', 'SOSPENSIONI', '% di rigidezza', 10, 400, 5, 'originale 100 % · più rigide: risposta pronta, meno presa sulle buche'],
    ['gear', 'RAPPORTI', '% di lunghezza', 30, 300, 1, 'originale 100 % · sotto 100: più accelerazione, sopra: più velocità'],
  ];
  const show = (r, v) => (r[7] ? r[7](v) : v);
  $('tuneBox').innerHTML = `<h3>${T.uid ? 'MODIFICA LA TUA AUTO' : 'NUOVA AUTO'}</h3><div class="tBase">PARTE DA: ${T.base}<br>Con un'auto modificata i tempi si fanno, ma non contano per i record</div>
    <input type="text" id="tName" maxlength="24" placeholder="Nome (es. Pietro 67)" value="${(T.name || '').replace(/"/g, '&quot;')}">
    <div class="tVmax" id="tVmax"></div>
    <div class="rs"><span>TRAZIONE</span><b></b><div class="tSeg">${Object.entries(DRIVE_NAME).map(([k, n]) => `<button data-d="${k}" class="${T.drive === k ? 'sel' : ''}">${n}</button>`).join('')}</div><small class="tHint">originale ${DRIVE_NAME[D.drive].toLowerCase()}</small></div>
    ${R.map(r => { const [k, l, u, a, b, st, h] = r, v = show(r, T[k]); return `<label class="rs"><span>${l}</span><span class="tNum"><input type="number" data-n="${k}" step="any" value="${+(+v).toFixed(2)}"><em>${u}</em></span>
      <input type="range" data-k="${k}" min="${a}" max="${b}" step="${st}" value="${v}"><small class="tHint">${h}</small></label>`; }).join('')}
    <div class="tParts"><b>PEZZI DISEGNATI</b>${(T.parts || []).map((x, n) => `<div class="tPart"><span>${(x.p.name || 'Pezzo').replace(/</g, '')} · ${x.d.down >= 0 ? '+' : ''}${Math.round(x.d.down)} kg di carico · ${x.d.cda >= 0 ? '+' : ''}${x.d.cda.toFixed(3)} m² · ${x.d.mass.toFixed(1)} kg</span><button data-pe="${n}">✏️</button><button data-pd="${n}">🗑</button></div>`).join('')}
      ${T.stockWing ? `<div class="tPart"><span>Ala di serie tolta (sostituita dalla tua) · −${T.stockWing.down} kg di carico · −${T.stockWing.cda.toFixed(3)} m²</span></div>` : hasRearPart(T) ? '<div class="tPart"><span>Questa vettura non ha un\'ala di serie da togliere: la tua si aggiunge</span></div>' : ''}
      <button id="tLab" class="tLab">✏️ DISEGNA UN PEZZO (foglio o PC)</button></div>
    <div class="tBtns"><button class="tSave" id="tSave">💾 SALVA</button><button id="tReset">↺ ORIGINALE</button><button id="tCancel">ANNULLA</button>${T.uid ? '<button class="tDel" id="tDel">🗑</button>' : ''}</div>`;
  const upV = () => { $('tVmax').textContent = `Velocità massima stimata ~${vmaxOf(tuneEdit)} km/h · originale ~${vmaxOf({ ...D, cls: T.cls })} km/h`; };
  upV();
  $('tuneBox').oninput = ev => {
    const i = ev.target, k = i.dataset.k || i.dataset.n;
    if (i.id === 'tName') { tuneEdit.name = i.value; return; }
    if (!k) return;
    const r = R.find(x => x[0] === k), v = +i.value;
    if (!Number.isFinite(v) || i.value === '') return;
    tuneEdit[k] = r[8] ? r[8](v) : v;
    // il numero scritto è libero (anche fuori dal cursore); il cursore lo segue fin dove arriva
    if (i.dataset.k) $('tuneBox').querySelector(`input[data-n="${k}"]`).value = +v.toFixed(2);
    else $('tuneBox').querySelector(`input[data-k="${k}"]`).value = v;
    upV();
  };
  $('tuneBox').querySelectorAll('.tSeg button').forEach(b => b.onclick = ev => { ev.preventDefault(); tuneEdit.drive = b.dataset.d; $('tuneBox').querySelectorAll('.tSeg button').forEach(x => x.classList.toggle('sel', x === b)); });
  // pezzi disegnati (laboratorio): ognuno aggiunge il suo carico, la sua resistenza e il suo peso alla macchina
  const labOpen = (edit = -1) => openLab({
    part: edit >= 0 ? T.parts[edit].p : null,
    vmax: (dD, dC, dM) => { const base = { ...tuneEdit }; if (edit >= 0) partOut(base, base.parts[edit].d); return [vmaxOf(base), vmaxOf({ ...base, down: base.down + dD, cda: base.cda + dC, mass: base.mass + dM })]; },
    onSave: (p, a) => { tuneEdit.parts = tuneEdit.parts || []; if (edit >= 0) { partOut(tuneEdit, tuneEdit.parts[edit].d); tuneEdit.parts.splice(edit, 1); }
      const d = { down: a.down, cda: a.CdA, mass: a.mass, share: a.share }; partIn(tuneEdit, d); tuneEdit.parts.push({ p, d }); syncStockWing(tuneEdit); renderTune(); },
  });
  $('tLab').onclick = ev => { ev.preventDefault(); labOpen(); };
  $('tuneBox').querySelectorAll('[data-pe]').forEach(b => b.onclick = ev => { ev.preventDefault(); labOpen(+b.dataset.pe); });
  $('tuneBox').querySelectorAll('[data-pd]').forEach(b => b.onclick = ev => { ev.preventDefault(); const n = +b.dataset.pd; partOut(tuneEdit, tuneEdit.parts[n].d); tuneEdit.parts.splice(n, 1); syncStockWing(tuneEdit); renderTune(); });
  $('tSave').onclick = saveTune;
  $('tReset').onclick = () => { Object.assign(tuneEdit, tuneDefaults(T.cls)); tuneEdit.parts = []; delete tuneEdit.stockWing; renderTune(); };
  $('tCancel').onclick = () => $('tuneBox').classList.add('hidden');
  if (T.uid) $('tDel').onclick = () => {
    if (!confirm(`Eliminare "${T.name}"?`)) return;
    settings.myCars = myCars().filter(x => x.uid !== T.uid);
    if (settings.tuneId === T.uid) settings.tuneId = null;
    saveSettings(); applyTune(); $('tuneBox').classList.add('hidden');
    gState.idx = 0; showGarageCar();
  };
}
// carico, resistenza e peso di un pezzo dentro (o fuori da) un'auto modificata; il carico sull'anteriore si ricalcola
function partIn(T, d) { const old = T.down; T.down = Math.max(0, old + d.down); if (T.down > 1) T.aeroF = Math.max(0, Math.min(100, (old * T.aeroF + d.down * d.share * 100) / T.down)); T.cda = Math.max(0.01, T.cda + d.cda); T.mass += d.mass; }
function partOut(T, d) { const nw = T.down - d.down; if (nw > 1) T.aeroF = Math.max(0, Math.min(100, (T.down * T.aeroF - d.down * d.share * 100) / nw)); T.down = Math.max(0, nw); T.cda = Math.max(0.01, T.cda - d.cda); T.mass -= d.mass; }
// i pezzi disegnati dell'auto in uso, montati sulla carrozzeria (coordinate in metri: x avanti, y su, z di lato)
// ALA DI SERIE SOSTITUITA: con un pezzo montato come ala posteriore, l'alettone originale sparisce (modello) e
// il suo carico e la sua resistenza si tolgono (fisica, in partIn/partOut con stockWingOf). Per ora le GT3.
// Zona dell'alettone di ogni modello (metri del telaio): dietro x < X e sopra y > Y (i supporti bassi restano).
function wingBox(v) { return ({ gt3r: [-1.95, 0.55], f296: [-1.93, 0.55], m4: [-2.0, 0.55], amv: [-1.83, 0.55], amg: [-1.92, 0.52], mcl: [-1.78, 0.55],
  mas: [-1.93, 0.6], toy: [-1.93, 0.5], ford: [-2.05, 0.55], lam: [-1.93, 0.53], brz: [-1.65, 0.55, -1.92, 0.43] })[v]; }
function stockWingOf(cls) {
  if (cls !== 'gt') return null;                    // (hypercar: ala tutt'uno con coda e paratie, non si toglie)
  const D = tuneDefaults(cls), k = [0.45, 0.14];
  return { down: Math.round(D.down * k[0]), cda: +(D.cda * k[1]).toFixed(3), mass: 0, share: -0.15 };
}
function hasRearPart(T) { return !!(T && T.parts && T.parts.some(x => x.p && x.p.slot === 'rear')); }
// tiene allineati i numeri dell'auto: ala di serie tolta finché c'è almeno un pezzo come ala posteriore
function syncStockWing(T) {
  const on = hasRearPart(T);
  if (on && !T.stockWing) { const d = stockWingOf(T.cls); if (d) { partOut(T, d); T.stockWing = d; } }
  else if (!on && T.stockWing) { partIn(T, T.stockWing); delete T.stockWing; }
}
function stockWingVisible(m, show) {
  if (!m || !m.body || !m.gt || m.kind !== 'gt') return;
  const box = wingBox(m.variant || 'gt3r') || [-1.95, 0.55], S = m.scale || 1;
  m.root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(m.body.matrixWorld).invert(), M = new THREE.Matrix4(), v = new THREE.Vector3();
  m.body.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || o === m.labParts) return;
    for (let q = o.parent; q; q = q.parent) if (q === m.labParts) return;
    let w = o.userData.wingCut;
    if (w === undefined) {
      // una volta sola: indici con e senza i triangoli dell'alettone (geometria copiata: le altre vetture la condividono)
      w = null; const g = o.geometry, P = g.attributes.position; if (!P) { o.userData.wingCut = null; return; }
      M.multiplyMatrices(inv, o.matrixWorld);
      const idx = g.index ? g.index.array : null, n = idx ? idx.length : P.count, keep = [];
      let cut = 0;
      for (let t = 0; t < n; t += 3) {
        // dentro la zona se lo è il baricentro o (per i triangoli grandi delle paratie) almeno due vertici
        // (seconda zona, per le paratie basse: basta un vertice dentro)
        let cx = 0, cy = 0, nin = 0, n2 = 0;
        const inBox = (x, y) => x < box[0] && y > box[1], in2 = (x, y) => box.length > 2 && x < box[2] && y > box[3];
        for (let e = 0; e < 3; e++) { v.fromBufferAttribute(P, idx ? idx[t + e] : t + e).applyMatrix4(M); cx += v.x; cy += v.y; if (inBox(v.x * S, v.y * S)) nin++; if (in2(v.x * S, v.y * S)) n2++; }
        cx = cx / 3 * S; cy = cy / 3 * S;
        if (inBox(cx, cy) || nin >= 2 || n2) { cut++; continue; }
        keep.push(idx ? idx[t] : t, idx ? idx[t + 1] : t + 1, idx ? idx[t + 2] : t + 2);
      }
      if (cut) { const ng = g.clone(); o.geometry = ng; w = { full: g.index ? g.index.clone() : null, cut: new THREE.BufferAttribute(P.count > 65535 ? new Uint32Array(keep) : new Uint16Array(keep), 1) }; }
      o.userData.wingCut = w;
    }
    if (w) o.geometry.setIndex(show ? w.full : w.cut);
  });
}
function syncLabParts() {
  if (!car || !car.body) return;
  if (car.labParts) { car.body.remove(car.labParts); car.labParts = null; }
  const t = activeTune();
  try { stockWingVisible(car, !(t && t.stockWing)); } catch (e) { console.warn('ala di serie', e); }
  if (!t || !t.parts || !t.parts.length) return;
  const g = new THREE.Group(), S = car.scale || 1; g.scale.setScalar(1 / S); g.name = 'labParts';
  for (const x of t.parts) { try { g.add(partObject(x.p)); } catch (e) { console.warn('pezzo disegnato', e); } }
  car.body.add(g); car.labParts = g;
}

function saveTune() {
  const T = tuneEdit;
  // valori impossibili per la fisica (zero, negativi): si tiene il minimo che funziona
  T.hp = Math.max(1, T.hp); T.rpm = Math.max(500, T.rpm); T.mass = Math.max(20, T.mass); T.mu = Math.max(0.05, T.mu); T.rear = Math.max(5, T.rear);
  T.down = Math.max(0, T.down); T.cda = Math.max(0.01, T.cda); T.brakeKN = Math.max(0.1, T.brakeKN); T.bias = Math.max(0, Math.min(100, T.bias));
  T.aeroF = Math.max(0, Math.min(100, T.aeroF)); T.front = Math.max(5, Math.min(95, T.front)); T.lsd = Math.max(0, T.lsd); T.steer = Math.max(5, T.steer);
  T.susp = Math.max(5, T.susp); T.gear = Math.max(10, T.gear);
  T.name = (T.name || '').trim() || (T.base.split(' ').slice(-2).join(' ') + ' modificata');
  const L = myCars();
  if (!T.uid) { T.uid = Date.now().toString(36); L.push(T); }
  else { const i = L.findIndex(x => x.uid === T.uid); if (i >= 0) L[i] = T; else L.push(T); }
  saveSettings();
  applyTune();            // se la stai guidando, vale subito
  $('tuneBox').classList.add('hidden');
  gState.cat = 'mine'; gState.idx = L.findIndex(x => x.uid === T.uid);
  closeRoadGrid(); showGarageCar();
  showBanner(`SALVATA: ${T.name}`, 'green', 2, true);
}
$('gTune').addEventListener('click', openTune);

// scelta di una vettura (garage e cambio in pista): categoria, voce dell'elenco, indice, oppure una delle mie auto (T).
// Se la vettura è di un'altra categoria serve ricaricare il gioco ({ reload: true }); altrimenti vale subito.
function selectCar(cat, e, idx, T = null) {
  if (T) { ({ cat, e } = tuneBase(T)); if (cat === 'road') roadCol[e.cls] = T.k; }
  const gi = T ? T.idx : idx;
  const cls = cat === 'road' ? e.cls : cat === 'gt' ? 'gt' : isX(cat) || cat === 'hyper' ? cat : cat === 'r26' ? specKind(e) : 'f1';
  const xi = cat === 'road' ? e.k : gi;
  settings.tuneId = T ? T.uid : null;
  const f1Changed = cls === 'f1' && settings.f1Team !== e.id;
  if (cls !== 'gt' && cls !== 'hyper' && !isX(cls)) settings.f1Team = e.id;
  const hyChanged = cls === 'hyper' && (settings.hyCar || 'gt3r') !== (e.model || 'gt3r');
  if (cls === 'hyper') settings.hyCar = e.model || 'gt3r';
  const kartChanged = isX(cls) && (settings[xKey(cls)] | 0) !== xi;
  if (isX(cls)) settings[xKey(cls)] = xi;
  const gtChanged = cls === 'gt' && ((settings.gtCar || 'gt3r') !== (e.model || 'gt3r') || (!e.model && (settings.gtLiv | 0) !== gi));
  if (cls === 'gt') { settings.gtCar = e.model || 'gt3r'; settings.gtLiv = e.model ? 0 : gi; }
  settings.driveMode = cat === 'toon' ? 'arcade' : 'sim';
  if (cls !== CAR_CLASS) { settings.carClass = cls; saveSettings(); return { reload: true }; }
  saveSettings();
  setDriveMode(settings.driveMode);
  applyTune();
  if (gtChanged || kartChanged || hyChanged) rebuildPlayerModels();
  const wait = f1Changed && IS_F1 && !CLASSIC ? loadF1Team(e.id, 'hi').catch(() => null).then(() => rebuildPlayerModels()) : null;
  return { reload: false, wait };
}
// "Guidala": modalità, categoria e scuderia della vettura che stai guardando, poi il pregara
$('garageUse').addEventListener('click', () => {
  const cat = gState.cat, e = gList()[gState.idx];
  const T = cat === 'mine' ? e : null;
  if (cat === 'mine' && !T) return;
  if (!gState.pick) { settings.gameType = 'race'; gState.pick = true; }
  const r = selectCar(cat, e, gState.idx, T);
  if (r.reload) {
    try { sessionStorage.setItem('novaf1.next', 'track'); } catch (err) { /* niente */ }
    location.reload();
    return;
  }
  openTrackPage();
});

// ---- cambio macchina in pista (prova a tempo e guida libera): tutte le vetture, si riparte sulla stessa pista
const SWAP_CATS = [['mine', '🔧 LE MIE AUTO'], ['f1', 'F1 2026'], ['gt', 'GT3'], ['hyper', 'HYPERCAR'], ['kart', 'KART'], ['moto', 'MOTOGP'], ['indy', 'INDYCAR'], ['nascar', 'NASCAR'], ['r26', 'SPECIALI'], ['road', 'STRADALI']];
const swap = { cat: null, q: '' };
function swapLabel(cat, e) {
  if (cat === 'mine') return [e.name, e.base || ''];
  if (cat === 'f1') return [e.name, e.car];
  if (cat === 'r26') { const C = CLASSICS[specKind(e)]; return [e.name, C ? `${C.name} · ${C.year}` : e.car || '']; }
  if (cat === 'road') return [`${e.name} ${e.team}`, e.engine || ''];
  if (cat === 'gt' || cat === 'hyper') return [e.name, e.team || ''];
  return [e.name, (e.riders || e.drivers || []).join(' · ')];
}
function swapIsCur(cat, e, i) {
  if (cat === 'mine') return e.uid === settings.tuneId;
  if (settings.tuneId) return false;
  if (cat === 'f1') return CAR_CLASS === 'f1' && settings.f1Team === e.id;
  if (cat === 'road') return CAR_CLASS === e.cls;
  if (cat === 'gt') return CAR_CLASS === 'gt' && (e.model ? settings.gtCar === e.model : (settings.gtCar || 'gt3r') === 'gt3r' && (settings.gtLiv | 0) === i);
  if (cat === 'hyper') return CAR_CLASS === 'hyper' && (settings.hyCar || 'gt3r') === (e.model || 'gt3r');
  if (cat === 'r26') return CAR_CLASS === specKind(e) && settings.f1Team === e.id;
  return CAR_CLASS === cat && (settings[xKey(cat)] | 0) === i;
}
function renderSwap() {
  const cat = swap.cat, q = swap.q.trim().toLowerCase();
  $('swTabs').innerHTML = SWAP_CATS.map(([k, n]) => `<button data-c="${k}" class="${k === cat ? 'sel' : ''}">${n}</button>`).join('');
  $('swQuery').classList.toggle('hidden', cat !== 'road');
  const L = cat === 'mine' ? myCars().map(normTune) : catList(cat);
  const rows = L.map((e, i) => ({ e, i, l: swapLabel(cat, e) })).filter(r => !q || (r.l[0] + ' ' + r.l[1]).toLowerCase().includes(q));
  $('swList').innerHTML = rows.length ? rows.map(({ e, i, l }) => `<button data-i="${i}" class="${swapIsCur(cat, e, i) ? 'cur' : ''}"><b>${l[0]}</b><small>${l[1]}${cat === 'mine' && e.parts && e.parts.length ? ' · ✏️ ' + e.parts.length + ' pezzi disegnati' : ''}</small></button>`).join('')
    : `<div class="swEmpty">${cat === 'mine' ? 'Nessuna auto salvata: creane una nel garage con 🔧 MODIFICA.' : 'Nessuna vettura trovata.'}</div>`;
}
function openSwap() {
  swap.cat = settings.tuneId ? 'mine' : CAR_CLASS === 'f1' ? 'f1' : CAR_CLASS === 'gt' ? 'gt' : CAR_CLASS === 'hyper' ? 'hyper' : SPECS_R26().includes(CAR_CLASS) ? 'r26' : isX(CAR_CLASS) && !ROAD_CLS.includes(CAR_CLASS) ? CAR_CLASS : ROAD_CLS.includes(CAR_CLASS) ? 'road' : 'f1';
  swap.q = ''; $('swQuery').value = '';
  renderSwap(); $('carSwap').classList.remove('hidden');
}
function SPECS_R26() { return Object.keys(SEASONS || {}); }
$('swTabs').addEventListener('click', ev => { const b = ev.target.closest('button[data-c]'); if (!b) return; swap.cat = b.dataset.c; renderSwap(); });
$('swQuery').addEventListener('input', () => { swap.q = $('swQuery').value; renderSwap(); });
$('swQuery').addEventListener('keydown', ev => ev.stopPropagation());
$('swClose').addEventListener('click', () => $('carSwap').classList.add('hidden'));
$('swList').addEventListener('click', async ev => {
  const b = ev.target.closest('button[data-i]'); if (!b) return;
  const cat = swap.cat, i = +b.dataset.i, L = cat === 'mine' ? myCars() : catList(cat), e = L[i];
  if (!e) return;
  const T = cat === 'mine' ? normTune(e) : null;
  $('swList').innerHTML = '<div class="swEmpty">CAMBIO VETTURA…</div>';
  const r = selectCar(cat, e, i, T);
  if (r.reload) {
    // altra categoria (fisica e modelli diversi): si ricarica e si riparte subito sulla stessa pista
    try { sessionStorage.setItem('novaf1.next', 'trial'); } catch (err) { /* niente */ }
    location.reload();
    return;
  }
  if (r.wait) await r.wait;
  $('carSwap').classList.add('hidden'); $('pause').classList.add('hidden');
  if (sounds.ctx) sounds.ctx.resume();
  startGame();
  showBanner(`IN PISTA CON: ${swapLabel(cat, e)[0]}`, 'green', 2.5, true);
});
$('pauseCars').addEventListener('click', openSwap);

// ---- confronto giri visto dall'alto: un tuo giro contro il giro perfetto (pilota computer con la tua stessa vettura)
// o contro il tuo giro migliore di oggi
function refPhys() {
  const p = new CarPhysics(track);
  for (const k of ['spec', 'peakTorque', 'maxRpm', 'rpmK', 'baseMass', 'Iz', 'Ipitch', 'Iroll', 'springK', 'damperC', 'mu', 'rearGrip', 'ClA', 'aeroBalance', 'CdA', 'maxBrakeForce', 'brakeBias'])
    if (phys[k] !== undefined) p[k] = phys[k];
  p.gears = phys.gears.slice(); p.arbK = phys.arbK.slice();
  p.setWheelbase(phys.a + phys.b, phys.b / (phys.a + phys.b));
  if (p.fitTyres) p.fitTyres(phys.compound);
  p.fuel = phys.fuel; p.mass = p.baseMass + p.fuel; p.damageMode = 'cosmetic'; p.arcade = phys.arcade;
  return p;
}
function refLap(onProgress) {
  const key = [settings.track, CAR_CLASS, settings.tuneId || '', phys.ClA, phys.CdA, phys.peakTorque, phys.baseMass, phys.mu, phys.compound, ARC()].join('|');
  if (!refLapCache || refLapCache.key !== key) {
    // già calcolato un'altra volta (si tiene l'ultimo): niente attesa
    let saved = null; try { saved = JSON.parse(localStorage.getItem('novaf1.refLap') || 'null'); } catch (e) { /* niente */ }
    if (saved && saved.key === key && saved.tel && saved.rec) refLapCache = { key, job: Promise.resolve(saved) };
    else refLapCache = { key, job: simulateRefLap({ track, line: racingLine, makePhys: refPhys, AIDriver, onProgress: p => refLapCache && refLapCache.prog && refLapCache.prog(p) })
      .then(r => { if (r) try { localStorage.setItem('novaf1.refLap', JSON.stringify({ key, time: r.time, tel: r.tel, rec: r.rec })); } catch (e) { /* niente */ } return r; }) };
  }
  refLapCache.prog = onProgress;
  return refLapCache.job.then(r => (r ? { name: 'Giro perfetto (pilota computer, stessa auto)', time: r.time, tel: r.tel, rec: r.rec } : null));
}
function openLapCompare() {
  const mine = sessLaps.slice().reverse();
  if (!mine.length) { showBanner('COMPLETA ALMENO UN GIRO PER CONFRONTARLO', 'yellow', 2.5, true); return; }
  const bestL = sessLaps.filter(l => l.valid).sort((a, b) => a.time - b.time)[0];
  const refs = [{ name: 'Giro perfetto (pilota computer, stessa auto)', get: refLap }];
  if (bestL) refs.push({ name: `Il tuo giro migliore di oggi (${bestL.name})`, get: () => Promise.resolve({ name: 'Il tuo migliore · ' + bestL.name, time: bestL.time, tel: bestL.tel, rec: bestL.rec }) });
  enterLapCmp();
  openCompare({ track, line: racingLine, laps: mine, refs, onClose: exitLapCmp, view3d: {
    setTime(tm, tr, ml, rl) { if (!cmp) return; cmp.tMe = tm; cmp.tRef = tr; cmp.meRec = ml.rec; cmp.refRec = rl.rec; },
    zoom(f) { if (cmp) cmp.h = Math.max(8, Math.min(260, cmp.h * f)); },
    setLines(d) { if (cmp) lapCmpLines(d); },
    tilt() { if (!cmp) return false; cmp.top = !cmp.top; return !cmp.top; },
  } });
}
// vista 3D del confronto: la tua vettura e il fantasma del riferimento rifanno i due giri, telecamera dall'alto
var cmp = null;
function enterLapCmp() {
  cmp = { prev: mode, tMe: 0, tRef: 0, meRec: null, refRec: null, h: 42, top: true, look: null, fwd: null, hud: $('hud').classList.contains('hidden') };
  mode = 'lapcmp';
  $('pause').classList.add('hidden'); $('hud').classList.add('hidden');
}
// le due traiettorie disegnate sull'asfalto: riferimento viola, la tua verde/rossa (dove guadagni o perdi)
function lapCmpLines(d) {
  if (cmp.lines) { scene.remove(cmp.lines); cmp.lines.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); }
  const grp = new THREE.Group(), S = track.samples, n = track.count;
  const ribbon = (D, w, lift, col) => {
    const N = D.N, pos = new Float32Array(N * 6), clr = new Float32Array(N * 6), idx = [];
    for (let k = 0; k < N; k++) {
      const a = Math.max(0, k - 1), b = Math.min(N - 1, k + 1), dx = D.X[b] - D.X[a], dz = D.Z[b] - D.Z[a], l = Math.hypot(dx, dz) || 1, nx = -dz / l * w, nz = dx / l * w;
      const y = S[Math.round(k * D.ds / track.step) % n].y + lift, c = D.col ? D.col[Math.min(k, D.col.length - 1)] : col;
      pos.set([D.X[k] + nx, y, D.Z[k] + nz, D.X[k] - nx, y, D.Z[k] - nz], k * 6);
      for (let q = 0; q < 2; q++) clr.set([c[0] / 255, c[1] / 255, c[2] / 255], k * 6 + q * 3);
      if (k < N - 1) idx.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 1, k * 2 + 3, k * 2 + 2);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(clr, 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false, side: THREE.DoubleSide, transparent: true, opacity: 0.95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    m.renderOrder = 3; m.frustumCulled = false; grp.add(m);
  };
  ribbon(d.ref, 0.26, 0.09, [160, 80, 255]);
  ribbon(d.me, 0.26, 0.1, null);
  scene.add(grp); cmp.lines = grp;
}
function exitLapCmp() {
  if (!cmp) return;
  if (cmp.lines) { scene.remove(cmp.lines); cmp.lines.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); }
  const back = cmp.prev; cmp = null;
  camera.up.set(0, 1, 0);
  ghostCar.root.visible = false;
  updateCarVisual(0);
  mode = back; if (!cmp && back === 'pause') $('pause').classList.remove('hidden');
  $('hud').classList.remove('hidden');
}
// posa di una vettura dalla registrazione (x, y, z, imbardata, beccheggio, rollio, sterzo ogni 0,05 s)
function poseFromRec(m, g, t) {
  const n = g.length / 7; if (n < 2) return null;
  const u = Math.max(0, Math.min(n - 1.001, t / 0.05)), i = Math.floor(u), f = u - i, a = i * 7, b = (i + 1) * 7;
  const L = k => g[a + k] + (g[b + k] - g[a + k]) * f, yaw = lerpAngle(g[a + 3], g[b + 3], f);
  m.root.position.set(L(0), L(1), L(2)); m.root.rotation.set(0, -yaw, 0);
  m.body.rotation.set(L(5), 0, L(4), 'YZX');
  const st = L(6); m.wheels.forEach((w, k) => { if (w.pivot) w.pivot.rotation.y = k < 2 ? -st : 0; });
  return { x: L(0), y: L(1), z: L(2), yaw };
}
function lapCmpFrame(dt) {
  if (!cmp.meRec || !cmp.refRec) return;
  const a = poseFromRec(car, cmp.meRec, cmp.tMe), b = poseFromRec(ghostCar, cmp.refRec, cmp.tRef);
  ghostCar.root.visible = !!b;
  if (!a) return;
  // si inquadrano le due vetture (se sono lontane si segue la tua); verso del muso in alto sullo schermo
  const far = !b || Math.hypot(a.x - b.x, a.z - b.z) > cmp.h * 1.1;
  const tx = far ? a.x : (a.x + b.x) / 2, ty = far ? a.y : (a.y + b.y) / 2, tz = far ? a.z : (a.z + b.z) / 2;
  const k = Math.min(1, dt * 12);
  if (!cmp.look) { cmp.look = new THREE.Vector3(tx, ty, tz); cmp.fwd = new THREE.Vector3(Math.cos(a.yaw), 0, Math.sin(a.yaw)); }
  cmp.look.x += (tx - cmp.look.x) * k; cmp.look.y += (ty - cmp.look.y) * k; cmp.look.z += (tz - cmp.look.z) * k;
  cmp.fwd.x += (Math.cos(a.yaw) - cmp.fwd.x) * dt * 1.5; cmp.fwd.z += (Math.sin(a.yaw) - cmp.fwd.z) * dt * 1.5; cmp.fwd.normalize();
  const L = cmp.look, F = cmp.fwd, H = cmp.h;
  if (cmp.top) { camera.position.set(L.x - F.x * H * 0.08, L.y + H, L.z - F.z * H * 0.08); camera.up.set(F.x, 0, F.z); camera.lookAt(L.x, L.y, L.z); }
  else { camera.up.set(0, 1, 0); camera.position.set(L.x - F.x * H * 0.75, L.y + H * 0.7, L.z - F.z * H * 0.75); camera.lookAt(L.x + F.x * H * 0.12, L.y, L.z + F.z * H * 0.12); }
  camera.fov = 45; camera.updateProjectionMatrix();
}
$('pauseCmp').addEventListener('click', openLapCompare);

// F1: i modelli veri delle squadre avversarie arrivano mentre si gioca; appena c'è quello di una squadra,
// le sue vetture in pista lo prendono (fino ad allora sono la RB22 ridipinta)
let f1SwapT = 0;
function f1SwapModels(now) {
  if (!IS_F1 || CLASSIC || !race || now - f1SwapT < 1500) return;
  f1SwapT = now;
  for (const c of race.cars) {
    if (c.isPlayer || !c.team || !c.model || c.model.variant || !hasF1Team(c.team.id)) continue;
    scene.remove(c.model.root);
    c.model = makeCar({ team: c.team, lod: 'mid' });
    ultraCar(c.model); scene.add(c.model.root);
    setTyreColor(c.model, c.phys.compound);
    updateModel(c.model, c.phys, 0);
  }
}

// ---------------------------------------------------------------- telefono come volante
// Il PC mostra il gioco, il telefono fa da volante (pagina wheel.html): stesso collegamento delle gare online
// (diretto, o tramite il server ponte), con codici a parte. Il telefono manda sterzo, gas, freno e i pulsanti;
// il PC gli rimanda velocità, marcia, giri, posizione e categoria (il volante sul telefono cambia con la vettura).
let wheelNet = null, wheelIn = null, wheelCal = 0, wheelSendT = 0;
const wheelShift = { up: false, down: false };
const wheelKind = () => (IS_MOTO ? 'moto' : IS_F1 || CLASSIC || IS_INDY ? 'f1' : IS_KART ? 'kart' : TRUCKS.includes(CAR_CLASS) ? 'gt' : IS_ROAD ? 'road' : 'gt');
const wheelCol = () => { try { if (IS_F1) return teamById(settings.f1Team).colors[0]; if (XCLS) return xLiv(CAR_CLASS).accent || '#ff8a1c'; } catch (e) { /* niente */ } return '#ff8a1c'; };
function wheelState(t, k = '') { const e = $('wpState'); e.textContent = t; e.className = 'wpState' + (k ? ' ' + k : ''); }
function loadQr() {
  if (window.qrcode) return Promise.resolve(window.qrcode);
  return new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js'; sc.onload = () => res(window.qrcode); sc.onerror = rej; document.head.appendChild(sc); });
}
async function openWheel() {
  $('wheelPair').classList.remove('hidden');
  if (wheelNet && wheelNet.code) { if (wheelNet.connected) wheelState('Telefono collegato: puoi chiudere questa finestra e guidare', 'ok'); return; }
  wheelNet = new Online('w');
  wheelNet.onStatus = (t, k) => { if (!wheelNet.connected) wheelState(t.replace('degli altri giocatori', 'del telefono'), k); };
  wheelNet.onMsg = m => {
    if (m.k === 'open') {
      wheelState('Telefono collegato! Guida pure', 'ok'); showBanner('VOLANTE TELEFONO COLLEGATO', 'green', 2.5, true);
      wheelSendT = 0; setTimeout(() => $('wheelPair').classList.add('hidden'), 1400);
    } else if (m.k === 'lost') { wheelIn = null; wheelState('Telefono scollegato: riapri la pagina del volante sul telefono', 'err'); showBanner('VOLANTE TELEFONO SCOLLEGATO', 'yellow', 3, true); }
    else if (m.k === 'w') wheelIn = { s: +m.s || 0, t: +m.t || 0, b: +m.b || 0, h: +m.h || 0, at: performance.now() };
    else if (m.k === 'wk') wheelKey(m.key);
  };
  wheelState('Preparo il collegamento…');
  const code = await wheelNet.host();
  $('wpCode').textContent = code;
  const url = new URL('wheel.html?c=' + code, location.href).href;
  $('wpUrl').textContent = url;
  loadQr().then(Q => { const q = Q(0, 'M'); q.addData(url); q.make(); $('wpQr').innerHTML = q.createSvgTag({ cellSize: 6, margin: 0, scalable: true }); })
    .catch(() => { $('wpQr').textContent = 'QR non disponibile: apri il link qui sotto sul telefono'; });
}
function wheelKey(k) {
  if (k === 'ShiftUp') wheelShift.up = true;
  else if (k === 'ShiftDown') wheelShift.down = true;
  else if (k === 'Box') { if (race && mode === 'race' && race.player) pitCall(!pitCalled); }
  else if (/^(Escape|KeyB|KeyC|KeyL|KeyR)$/.test(k)) input.pressed.add(k);
}
// i comandi del telefono al posto di quelli della tastiera (finché arrivano)
function wheelInput(inp) {
  if (wheelIn && performance.now() - wheelIn.at < 700) {
    inp.steer = wheelIn.s; inp.throttle = wheelIn.t; inp.brake = wheelIn.b;
    if (IS_ROAD) inp.handbrake = wheelIn.h;
  }
  if (wheelShift.up) { inp.shiftUp = true; wheelShift.up = false; }
  if (wheelShift.down) { inp.shiftDown = true; wheelShift.down = false; }
}
// al telefono, 10 volte al secondo: cosa mostrare sul display del volante
function wheelSend(now) {
  if (!wheelNet || !wheelNet.connected || now - wheelSendT < 100) return;
  wheelSendT = now;
  let pos = '', lap = '';
  if (race && race.player && mode !== 'menu') {
    try { const st = race.standings(); pos = (st.indexOf(race.player) + 1) + '/' + st.length; } catch (e) { /* niente */ }
    lap = ($('twLap').textContent || '') + ($('twLaps').textContent ? '/' + $('twLaps').textContent.replace('/', '') : '');
  }
  const g = phys.gear === -1 ? 'R' : phys.gear > 0 && phys.speed > 0.5 || phys.gear > 1 ? String(phys.gear) : 'N';
  wheelNet.send({ k: 'wi', kind: wheelKind(), name: carLabel(), col: wheelCol(), g, v: Math.round(phys.speed * 3.6), r: +(phys.rpm / phys.maxRpm).toFixed(3),
    pos, lap, t: mode === 'menu' ? '' : $('lapTime').textContent, cal: wheelCal, m: mode, hv: settings.vibra === false || mode !== 'race' ? 0 : Math.round(hap.lastI * 100) });
}
$('wheelBtn').addEventListener('click', openWheel);
$('pauseWheel').addEventListener('click', openWheel);
$('wpClose').addEventListener('click', () => $('wheelPair').classList.add('hidden'));

// ---------------------------------------------------------------- loop principale
let lastT = performance.now(), motoSt = 0;
function frame(now) {
  requestAnimationFrame(frame);
  menuVideoTick();
  let dt = Math.min(0.1, (now - lastT) / 1000);
  lastT = now;
  let inp = input.update(dt);
  if (wheelNet) wheelInput(inp);
  // MotoGP: i tuoi comandi non fanno scattare la moto: si scende in piega piano (quasi un secondo per arrivare
  // a tutta piega, con il telefono inclinato di colpo o la freccia premuta), e lo sterzo è meno sensibile che in auto
  // (si lavora su una copia: il valore del sensore resta quello vero, anche nella barra)
  if (IS_MOTO) {
    const want = inp.steer * 0.65;
    const d = (want - motoSt) * Math.min(1, dt * 3.5), lim = 1.3 * dt;
    motoSt += Math.max(-lim, Math.min(lim, d));
    const orig = inp; inp = Object.assign({}, orig, { steer: motoSt });
    orig.shiftUp = orig.shiftDown = false;     // (le cambiate le porta la copia)
  }
  padNav.update(dt);
  if (wheelNet) wheelSend(now);
  f1SwapModels(now);
  // garage: si disegna solo lo showroom
  if (garage && garage.active) {
    // spazio libero per la vettura: a destra del pannello (o sopra, se il pannello occupa la parte bassa)
    const pan = [...document.querySelectorAll('.garagePanel, .hubPanel')].find(e => e.offsetParent);
    if (pan) {
      const r = pan.getBoundingClientRect();
      if (r.width > innerWidth * 0.62) garage.setFree(0, innerHeight - r.top); else garage.setFree(r.right + 8, 0);
    } else garage.setFree(0, 0);
    renderer.shadowMap.autoUpdate = true; garage.render(dt); input.endFrame(); return;
  }

  if (input.consume('KeyM')) { sounds.setMuted(!sounds.muted); }
  if (input.consume('KeyL') && car && car.popup) togglePop();
  if (input.consume('KeyP') || input.consume('Escape')) { if (mode === 'pause') togglePause(false); else togglePause(true); }
  // schermo diviso: comandi del giocatore 2 e le due metà (in gara, partenza, pausa)
  if (splitOn()) p2Tick(dt);
  { const sv = splitOn() && (mode === 'race' || mode === 'countdown' || mode === 'pause' || mode === 'dnf') && !podium;
    if (sv !== SPLITV) { SPLITV = sv; if (!sv) resize(); }
    if (SPLITV) camera.aspect = Math.floor(innerWidth / 2) / innerHeight; }
  if (mode === 'race' || mode === 'countdown') {
    if (input.consume('KeyC')) cycleCam();
  }
  if (mode === 'race' && input.consume('KeyR') && dnfTimer < 0 && !(PC() && PC().pit)) rescue();
  if (input.consume('KeyB') && mode === 'race') toggleOT();
  // box: X chiama/annulla, 1-2-3 gomme, 4 riparazione (croce del pad: su, sinistra/destra, giù)
  if (PC() && (PC().boxCall || PC().pit)) {
    const order = TYRES_ALL, k = order.indexOf(pitChoice.compound);
    if (input.consume('Digit1')) pitSet('S'); if (input.consume('Digit2')) pitSet('M'); if (input.consume('Digit3')) pitSet('H'); if (WET && input.consume('Digit5')) pitSet('I'); if (WET && input.consume('Digit6')) pitSet('W');
    if (input.consume('PadLeft')) pitSet(order[Math.max(0, k - 1)]);
    if (input.consume('PadRight')) pitSet(order[Math.min(order.length - 1, k + 1)]);
    if (input.consume('Digit4') || input.consume('PadDown')) pitSet(null, true);
  }
  // semaforo verde al box: riparti dando gas
  if (PC() && PC().pit && PC().pit.phase === 'release' && inp.throttle > 0.4) PC().pit.go = true;
  if (race && race.otOn) race.noOT = !!(sc && sc.active);
  if (mode === 'menu' && attract && race) attractStep(dt);

  if (mode === 'countdown') {
    countdown.t += dt;
    const lit = Math.min(5, Math.floor(countdown.t));
    if (lit !== countdown.lit) {
      countdown.lit = lit;
      scenery.setLights(lit);
      [...$('lightsHud').children].forEach((e, k) => e.classList.toggle('on', k < lit));
      if (lit > 0) sounds.beep(660, 0.12, 0.1);
    }
    // da fermi si può dare gas: il motore sale di giri
    phys.rpm += ((phys.idleRpm + inp.throttle * 7500) - phys.rpm) * Math.min(1, dt * 6);
    phys.throttleOut = inp.throttle;
    if (countdown.t >= countdown.out) {
      scenery.setLights(0);
      [...$('lightsHud').children].forEach(e => e.classList.remove('on'));
      setTimeout(() => $('lightsHud').classList.add('hidden'), 600);
      sounds.cheerUp(0.8);
      if (bakuFx) bakuFx.start();
      showBanner(gameType === 'race' ? 'VIA! BUONA GARA' : stageRun ? 'VIA!' : 'VIA! IL TEMPO PARTE AL TRAGUARDO', 'green', 2);
      mode = 'race';
      acc = 0;
      // rally (prova a tempo): il cronometro parte adesso
      if (stageRun && gameType !== 'race') { lap = newLap(simTime); lap.no = laps.length + 1; lap.valid = true; stageRun.phase = 'run'; setSectorsHud(lap.sectors); }
    }
  } else if (mode === 'race') {
    acc += dt;
    let steps = 0;
    // passi uguali che coprono esattamente il tempo del fotogramma (circa 240 al secondo):
    // a 60 Hz sono 4 per fotogramma, a 144 Hz 2 da 1/288 s, ecc. Con passi fissi da 1/240 s
    // sugli schermi da 75/120/144 Hz si alternavano 1 e 2 passi e la vettura avanzava a scatti.
    const n = Math.min(40, Math.max(1, Math.round(acc / DT)));
    const h = Math.min(1 / 150, acc / n);
    for (; steps < n; steps++) { physicsStep(inp, h); bbTick(h); rubberTick(h); }      // (scatola nera: 60 fotogrammi al secondo del tempo di gioco)
    acc = 0;
    if (settings.vibra !== false && !(race && race.player && race.player.finishT != null)) hap.update(dt, phys, { brake: inp.brake, abs: settings.abs || ARC() }, offFrac(phys));
    if (settings.vibra !== false && splitOn()) hap2.update(dt, race.p2.phys, { brake: race.p2Cmd.brake, abs: settings.abs }, offFrac(race.p2.phys));
    checkDetachments();
    if (quali) qualiTick();
    if (race && gameType === 'race') fbTick();
    if (recorder && race && !recorder.stopped) {
      recorder.tick(race.t, c => race.progress(c), sc);
      // fine registrazione poco dopo il tuo arrivo: si salva per rivederla dal Garage
      const pf = race.player.finishT;
      if (pf != null && race.t > pf + 8) { recorder.stopped = true; saveReplay(recorder.pack()); }
    }
    if (race) {
      if (resultsTimer > 0) { resultsTimer -= dt; if (resultsTimer <= 0) { if (splitOn() && race.p2.finishT == null && !race.p2.retired && race.t - race.player.finishT < 90) resultsTimer = 0.5; else showResults(); } }
      else if (!$('results').classList.contains('hidden') && Math.random() < dt * 3) $('resTable').innerHTML = standingsHtml(true);
    }
    if (dnfTimer >= 0) {
      dnfTimer -= dt;
      if (dnfTimer < 0) {
        // online: l'altro vede sparire la tua vettura prima che la gara si fermi qui
        if (race && race.online && net) { race.player.gone = true; net.sendT = 0; net.tick(race, 0); }
        mode = 'dnf'; $('dnf').classList.remove('hidden'); dnfTimer = 99;
        $('dnfRetire').classList.toggle('hidden', !canRetire());
        $('dnfFlash').classList.toggle('hidden', !fbAvailable());
        $('dnfRestart').classList.toggle('primary', !canRetire());
      }
    }
    if (phys.gear === -1 && phys.speed < 1 && inp.brake > 0.5 && phys.vxl > -0.1 && Math.random() < 0.003) showBanner('RETROMARCIA', 'yellow', 1);
  }

  if (mode === 'replay') replayFrame(dt);
  else if (mode === 'analysis') { if (ana) ana.update(dt); }
  else if (mode === 'lapcmp') { if (cmp) lapCmpFrame(dt); }
  else if (mode !== 'pause') {
    const live = mode === 'race' || !!attract;
    updateCarVisual(live ? dt : 0);
    if (traffic) traffic.update(mode === 'race' ? dt : 0, mode === 'race' ? phys : null);
    if (life) life.update(mode === 'race' ? dt : 0, mode === 'race' ? phys : null);
    if (traffic) traffic.cull(camera.position.x, camera.position.z, TRACK.town ? (MINQ ? 130 : QS === 'low' ? 160 : 300) : MINQ ? 420 : 650);   // (in città i palazzi nascondono quelle lontane)
    if (race) for (const c of race.cars) if (c.model) {
      c.model.root.visible = !c.gone;
      if (c.gone) continue;
      updateModel(c.model, c.phys, live ? dt : 0);
      if (mode === 'race') detachParts(c.model, c.phys, c);
      // ombre solo per le vetture vicine
      const near = attract ? Math.abs(c.phys.x - camera.position.x) + Math.abs(c.phys.z - camera.position.z) < 90 : Math.abs(c.phys.x - phys.x) + Math.abs(c.phys.z - phys.z) < 70;
      if (c.model.shadowOn !== near) { c.model.shadowOn = near; c.model.root.traverse(o => { if (o.isMesh) o.castShadow = near; }); }
    }
    if (sc && mode === 'race') { sc.update(dt); scDeltaTick(dt); scRules(); }
    if (mode === 'race') engineWarn();
    updateEffects(mode === 'race' ? dt : dt * 0.5);
    updateGhost();
    racingLine.update(phys.prCG.i, phys.speed, mode === 'menu' || FREE() ? 'off' : settings.line);
    if (attract && mode === 'menu') attractCamera(dt); else if (mode === 'intro' && intro) introCamera(dt); else if (podium && race) podiumCamera(dt); else updateCamera(dt);
    if (SPLITV) updateCam2(dt);
    if (pitCrew) pitCrew.update(mode === 'menu' ? null : race || (trialCar && { pitLane, cars: [trialCar] }), camera, dt);
    updateAudio(dt);
  }
  if (mode !== 'menu' && mode !== 'replay' && mode !== 'intro' && mode !== 'analysis' && mode !== 'lapcmp') updateHud(dt);
  for (const m of dentedModels) if (m.lat && m.lat.dirty) deformFlush(m);
  if (hud2) hud2.style.display = SPLITV ? '' : 'none';
  if (SPLITV) updateHud2();
  updateTouchSteer();

  // l'ombra segue la vettura (nel menu: quella inquadrata). La posizione è "agganciata" ai pixel della
  // mappa delle ombre: così le ombre ferme non tremolano mentre ti muovi.
  // Se il dispositivo fa fatica (sotto ~50 fotogrammi al secondo) le ombre si ricalcolano a fotogrammi alterni.
  perfAvg += (Math.min(0.1, dt) - perfAvg) * 0.05;
  // (niente adattamenti automatici: grafica sempre esattamente come la qualità scelta, anche se il gioco rallenta)
  perfSlow = FLUID && perfAvg > 1 / 55;
  shadowTick++;
  const shadowNow = !perfSlow || shadowTick % 2 === 0;
  if (shadowNow) {
    const fp = mode === 'lapcmp' && cmp && car ? car.root.position : mode === 'analysis' && ana ? ana.focus() : mode === 'replay' && rp ? rp.focus : attract && attract.shot ? attract.shot.car.phys : phys;
    const texel = (2 * SHR) / shadowSize;
    sunTmp.set(fp.x, fp.y, fp.z);
    // coordinate nel piano della luce, arrotondate a un pixel della mappa
    sunU.crossVectors(SUN_DIR, sunUp).normalize(); sunV.crossVectors(sunU, SUN_DIR).normalize();
    const u = Math.round(sunTmp.dot(sunU) / texel) * texel, v = Math.round(sunTmp.dot(sunV) / texel) * texel, w = sunTmp.dot(SUN_DIR);
    sun.target.position.copy(sunU).multiplyScalar(u).addScaledVector(sunV, v).addScaledVector(SUN_DIR, w);
    sun.position.copy(sun.target.position).addScaledVector(SUN_DIR, 350);
  }
  renderer.shadowMap.autoUpdate = false;
  scenery.skyMesh.position.copy(camera.position);
  scenery.update(mode === 'pause' ? 0 : dt);
  if (landmarks) { try { landmarks.update(mode === 'pause' ? 0 : dt); } catch (e) { showErr(e); landmarks = null; } }
  if (WX.change) wxTick(mode === 'pause' ? 0 : dt);
  if (rain) {
    const rdt = mode === 'pause' ? 0 : dt;
    const fc = mode === 'menu' && attract && attract.shot ? attract.shot.car.phys : phys;
    rain.update(rdt, camera, fc ? fc.prCG.i : null);
    if (reflector && fc) {
      // il piano dello specchio è l'asfalto sotto la vettura seguita, davanti alla telecamera
      camera.getWorldDirection(fxDir);
      const sy0 = track.samples[fc.prCG.i].y;
      reflector.position.set(camera.position.x + fxDir.x * 6, sy0 + 0.012, camera.position.z + fxDir.z * 6);
      reflector.updateMatrixWorld();
      reflDone = !ULTRA && (++reflFrame % 2 === 1);       // grafica alta e leggera: un fotogramma sì e uno no
    }
    if (track.rainT) track.rainT.value += rdt;
    // lampi e tuoni (pioggia forte)
    if (lightning) {
      if (hemiBase == null) { hemiBase = hemi.intensity; expBase = renderer.toneMappingExposure; }
      const th = !WX.change || WX.rain > 0.72 ? lightning.update(rdt) : null;
      if (th) setTimeout(() => sounds.thunder(th.power), th.delay * 1000);
      hemi.intensity = hemiBase + lightning.flash * 4;
      renderer.toneMappingExposure = expBase * (1 + lightning.flash * 0.6);
    }
    // in galleria (Monaco) il sole non entra e la luce cala: si vedono le lampade del soffitto
    if (scenery && (scenery.tunnelDark || scenery.inTunnel)) {
      let inT;
      if (scenery.inTunnel) inT = scenery.inTunnel(camera.position);
      else {
        tunPr = track.project(camera.position.x, camera.position.z, tunPr ? tunPr.i : -1, tunPr || {}, 12);
        inT = scenery.tunnelDark.has(tunPr.i) && Math.abs(camera.position.y - track.samples[tunPr.i].y) < 6;
      }
      tunK += ((inT ? 1 : 0) - tunK) * Math.min(1, rdt * 4);
      if (!tunBase) tunBase = { sun: sun.intensity, hemi: hemi.intensity };
      sun.intensity = tunBase.sun * (1 - tunK);
      if (!lightning) hemi.intensity = tunBase.hemi * (1 - 0.7 * tunK);
    }
    rain.lensOn = mode !== 'menu' && mode !== 'pause' && !(garage && garage.active);
    // luci rosse da pioggia sul retro di tutte le vetture
    const rx = Math.min(...SPEC.hull.map(h => h[0])) * CAR_SCALE - 0.04, ry = (IS_F1 ? 0.36 : 0.86) - GEOM.cgHeight;
    const models = [car];
    if (race) for (const c of race.cars) if (c.model) models.push(c.model);
    for (const m of models) if (m && !m.rainLight) { addRainLight(m, rx, ry); if (!HIQ) m.root.traverse(o => o.layers.enable(1)); }
    blinkRainLights(models, performance.now() / 1000);
  }
  if (tufts) tufts.userData.update(mode === 'pause' ? 0 : dt);
  ultraReflections();
  if (shadowNow) renderer.shadowMap.needsUpdate = true;     // dopo i riflessi: le ombre si calcolano per l'immagine principale
  let staged = false;
  if (podium && podium.stage) { try { podium.stage.update(dt); podium.stage.render(renderer); staged = true; } catch (e) { showErr(e); podium.stage = null; $('podium').classList.remove('stage'); } }
  if (staged) { /* podio 3D */ }
  else if (SPLITV) renderSplit();
  else if (post) {
    // sfocatura radiale solo in gara e oltre i 150 km/h circa (più forte dall'abitacolo)
    const sp = 0;      // (niente sfocatura radiale in velocità, con nessuna telecamera)
    post.draw(dt, camera, sp, postFx());
  } else renderer.render(scene, camera);
  if (DEBUG) debugTick(now);
  if (FLUID) { dynRes(dt); fpsTick(dt); }
  input.endFrame();
}

// effetti dell'immagine: raggi di sole, obiettivo TV
// Risoluzione dinamica (grafica alta e ultra), come nelle console: se il gioco scende sotto ~55 fotogrammi
// al secondo si disegna con meno pixel (gli effetti restano tutti); quando torna fluido si risale piano.
// Si misura su finestre di 1,5 s, solo in pista (il menu e la pausa non contano).
const DYN = { base: 0, scale: 1, t: 0, n: 0, sum: 0, good: 0, min: FLUID ? 0.7 : ULTRA ? 0.5 : 0.55 };
// contatore dei fotogrammi al secondo (modalità fluida), in alto a destra come nei giochi per telefono
const fpsC = { t: 0, n: 0, el: null };
function fpsTick(dt) {
  if (dt <= 0 || dt > 1) return;
  fpsC.t += dt; fpsC.n++;
  if (fpsC.t < 0.5) return;
  if (!fpsC.el) { fpsC.el = document.createElement('div'); fpsC.el.id = 'fpsC'; document.body.appendChild(fpsC.el); }
  const f = Math.round(fpsC.n / fpsC.t); fpsC.t = 0; fpsC.n = 0;
  fpsC.el.textContent = f; fpsC.el.className = f >= 55 ? 'ok' : f >= 40 ? 'mid' : 'bad';
  fpsC.el.style.display = mode === 'race' || mode === 'countdown' ? '' : 'none';
}
// Grafica Alta su schede video deboli (integrate): se il gioco va sotto i ~48 fotogrammi al secondo si tolgono,
// uno alla volta, gli effetti che costano tanto e si notano poco; la risoluzione si abbassa solo alla fine.
//  1) ombre morbide negli angoli (AO) e scia di movimento  2) antialiasing multicampione (resta quello finale)
//  3) ombre a 2048 punti invece di 4096. La risoluzione invece non si tocca mai da sola (scelta del giocatore:
//  resta quella della qualità scelta, anche se il gioco va più lento)
const GOV_MAX = 3;
const GOV = { lvl: 0, t: 0, n: 0, sum: 0, warm: 0 };
const IGPU = (() => {
  try {
    const gl = renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info');
    const r = e ? String(gl.getParameter(e.UNMASKED_RENDERER_WEBGL)) : '';
    GOV.gpu = r;
    return /Intel|UHD|Iris|Radeon\(TM\) Graphics|Radeon Graphics|Vega|Mali|Adreno|PowerVR/i.test(r) && !/RTX|GTX|Quadro|Radeon RX|Radeon Pro|Arc\(TM\) A|Arc A/i.test(r);
  } catch (e) { return false; }
})();
function govApply() {
  const l = GOV.lvl;
  if (l >= 1 && post && post.ao && post.ao.enabled) { post.ao.enabled = false; if (post.mblur) post.mblur.enabled = false; }
  if (l >= 2 && post && post.composer) for (const rt of [post.composer.renderTarget1, post.composer.renderTarget2]) if (rt && rt.samples) { rt.samples = 0; rt.dispose(); }
  if (l >= 3 && shadowSize > 2048) { shadowSize = 2048; sun.shadow.mapSize.set(2048, 2048); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
  if (l >= 4 && renderer.getPixelRatio() > 1) { DYN.base = 1; renderer.setPixelRatio(1 * DYN.scale); resize(); }
}
function govern(dt) {
  if (ULTRA || GOV.lvl >= GOV_MAX || dt <= 0 || dt > 2 || mode === 'pause') return;   // (oltre 2 s: scheda cambiata)
  // scheda integrata: si parte già senza AO (l'effetto più pesante)
  if (IGPU && GOV.lvl === 0 && post) { GOV.lvl = 1; govApply(); }
  if ((GOV.warm += dt) < 4) return;                  // i primi secondi (caricamenti, shader) non contano
  GOV.t += dt; GOV.n++; GOV.sum += Math.min(dt, 0.5);
  if (GOV.t < 2) return;
  const avg = GOV.sum / GOV.n;
  GOV.t = 0; GOV.n = 0; GOV.sum = 0;
  if (avg > 1 / 48) { GOV.lvl++; govApply(); GOV.warm = 2; }
}

function dynRes(dt) {
  if (!DYN.base) DYN.base = renderer.getPixelRatio();
  if (mode !== 'race' || dt <= 0 || dt > 0.25) return;
  DYN.t += dt; DYN.n++; DYN.sum += dt;
  if (DYN.t < 1.5) return;
  const avg = DYN.sum / DYN.n;
  DYN.t = 0; DYN.n = 0; DYN.sum = 0;
  let next = DYN.scale;
  if (avg > 1 / 52) { next = Math.max(DYN.min, DYN.scale - (avg > 1 / 40 ? 0.15 : 0.08)); DYN.good = 0; }
  else if (avg < 1 / 58.5) { if (++DYN.good >= 3) { next = Math.min(1, DYN.scale + 0.05); DYN.good = 0; } }
  else DYN.good = 0;
  if (Math.abs(next - DYN.scale) < 0.001) return;
  DYN.scale = next;
  renderer.setPixelRatio(Math.max(0.5, DYN.base * next));
  resize();
}

function dirtTick(p, m, dt) {
  if (!m || !m.paintU || !(p.speed > 1) || p.inPit) return;
  let off = 0;
  for (const w of p.wheels) if (w.sf.type >= SURF.GRASS) off++;
  m.dirt = Math.min(1, (m.dirt || 0) + p.speed * dt * ((WET ? 1 / 14000 : 1 / 26000) + off / 2500));
  m.paintU.uDirt.value = m.dirt;
}

function postFx() {
  const tv = (mode === 'replay' && rp && (RP_CAMS[rp.cam] === 'TV' || RP_CAMS[rp.cam] === 'ELICOTTERO')) || (mode === 'menu' && !!attract);
  // riprese TV e menu: la telecamera segue le vetture, la scia la farebbe solo su di loro: niente scia
  // (niente scia di movimento in velocità: come nei giochi di guida per telefono, l'immagine resta nitida)
  return { sunDir: SUN_DIR, lens: tv ? 1 : 0, blur: false, near: camMode >= 2 ? 2.5 : 6 };
}

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  if (particles) particles.setScale(h * renderer.getPixelRatio() / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)));
  if (glow) glow.setScale(h * renderer.getPixelRatio() / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)));
  if (bakuFx) bakuFx.setScale(h * renderer.getPixelRatio() / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)));
  if (minimap) minimap.resize();
  if (post) post.setSize(w, h);
  if (localMap) localMap.resize();
  if (garage) garage.resize(w, h);
}
addEventListener('resize', () => { resize(); checkOrientation(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && (mode === 'race' || mode === 'countdown')) togglePause(true); });

// ---------------------------------------------------------------- avvio
const fontsReady = Promise.race([document.fonts ? document.fonts.ready : Promise.resolve(), new Promise(r => setTimeout(r, 1500))]);
// niente zoom del browser: doppio tocco rapido (pedali premuti di fila), pizzico, doppio clic
{
  let lastTouchEnd = 0;
  document.addEventListener('touchend', e => {
    const now = performance.now();
    if (now - lastTouchEnd < 350 && !e.target.closest('input, select, textarea, a')) e.preventDefault();
    lastTouchEnd = now;
  }, { passive: false });
  document.addEventListener('touchmove', e => { if (e.touches.length > 1 || (e.scale && e.scale !== 1)) e.preventDefault(); }, { passive: false });
  for (const ev of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick']) document.addEventListener(ev, e => e.preventDefault(), { passive: false });
}

// il modello 3D delle GT si carica insieme ai font (se non arriva si usa quello procedurale)
const gtLoad = Promise.race([Promise.all([loadProps([...PROP_NAMES.filter(n => n !== 'yashotel' || TRACK.id === 'yasmarina'), ...(PIT_MODELS.has(TRACK.id) ? ['pits_' + TRACK.id] : [])]), loadGT().then(t => TRUCKS.includes(CAR_CLASS) ? Promise.all(TRUCKS.filter(k => k !== CAR_CLASS).map(k => loadKind(k).catch(() => null))).then(() => t) : t), IS_F1 ? loadLiveryMaps() : null]).catch(e => console.warn('modello non caricato', e)), new Promise(r => setTimeout(r, 20000))]);
Promise.all([fontsReady, gtLoad]).then(() => requestAnimationFrame(() => setTimeout(() => {
  build();
  resize();
  warmUp();
  resetSession();
  refreshSettings();
  refreshDriveMode();
  checkOrientation();
  $('loading').classList.add('hidden');
  document.documentElement.classList.remove('vidBoot');     // (gioco pronto: il titolo col video diventa "tocca per iniziare")
  // dopo il cambio di circuito si riprende dal punto del menu in cui si era
  let next = null;
  try { next = sessionStorage.getItem('novaf1.next'); sessionStorage.removeItem('novaf1.next'); } catch (e) { /* niente */ }
  if (next === 'replay') loadReplay().then(p => { if (p) startSavedReplay(p); else startAttract(); });
  else if (next === 'setup' || next === 'race') openSetup();
  else if (next === 'trial') startGame();
  else if (next === 'track' || next === 'car') openTrackPage();
  else if (next === 'hub') openHub();
  else if (next === 'champ') champHub();
  else if (next === 'garage') openGarage();
  else if (next === 'menu') showMenuPage('menuHome');
  else showMenuPage('menuTitle');
  if (next !== 'trial' && next !== 'replay' && next !== 'hub' && next !== 'champ') startAttract();
  homeArt();
  // gara online: dopo il ricaricamento con il circuito dell'host ci si ricollega da soli
  let onlineRe = null;
  try { onlineRe = JSON.parse(sessionStorage.getItem('novaf1.online') || 'null'); sessionStorage.removeItem('novaf1.online'); } catch (e) { /* niente */ }
  // amici: stato online e inviti anche mentre giochi; la prima volta si sceglie il nome utente
  try { friends.start(); friends.ready().then(ok => { if (ok) { shareBest(); friends.watchRecords(recShareKey()); } }); } catch (e) { /* niente */ }
  if (!userName()) openUserPick();
  // si chiede al browser di non cancellare mai i dati del gioco (record, amici, nome)
  try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) { /* niente */ }
  if (onlineRe && onlineRe.code && gtReady()) { openOnline(); onJoin(onlineRe.code); }
  else if (onlineRe && onlineRe.host && gtReady()) { openOnline(); $('onHost').click(); }
  window.__game = {
    get wx() { return { S: wxS, WX, plan: wxPlan }; }, get rp() { return rp; },
    phys, track, startGame, startRaceGame, settings, scene, camera, get race() { return race; }, get calls() { return renderer.info.render.calls; },
    get mode() { return mode; }, get traffic() { return traffic; }, get life() { return life; }, get lap() { return lap; }, get scenery() { return scenery; }, get car() { return car; }, get debris() { return debris; }, get sc() { return sc; }, get info() { return renderer.info.render; },
    skipCountdown() { if (countdown) countdown.t = countdown.out; }, stockWing(m, show) { stockWingVisible(m, show); },
    lapTest: { refPhys: () => refPhys(), get sessLaps() { return sessLaps; }, open: () => openLapCompare(), get track() { return track; }, get line() { return racingLine; } },
    endQuali(t) { endQuali(t); }, startQuali() { if (!wk) weekendNew(); startQuali(); }, showPodium() { showPodium(); }, get quali() { return quali; }, get wk() { return wk; },
    replayNow() { $('resReplay').click(); }, get rp() { return rp; }, get wallMarks() { return wallMarks; }, get pitLane() { return pitLane; }, get trialCar() { return trialCar; }, get stew() { return stew; }, govTest(l) { GOV.lvl = l; govApply(); return [GOV.lvl, renderer.getPixelRatio(), shadowSize, post && post.ao && post.ao.enabled]; }, get ghost() { return { kind: ghostKind, time: gbest && gbest.time, car: gbest && gbest.car, vis: ghostCar && ghostCar.root.visible }; }, get net() { return net; },
    teleportXZ(x, z, yaw, speed = 0) { phys.resetAt(x, z, yaw, true); phys.vx = Math.cos(yaw) * speed; phys.vz = Math.sin(yaw) * speed; camState.init = false; },
    teleport(i, lateral = 0, speed = 0) { phys.reset(i, lateral, true); const s = track.samples[i]; phys.vx = s.tx * speed; phys.vz = s.tz * speed; camState.init = false; },
  };
  requestAnimationFrame(frame);
  // Ultra partito bene: dopo 25 s di gioco la protezione si toglie
  if (ULTRA) setTimeout(() => { try { localStorage.removeItem('novaf1.qguard'); } catch (e) { /* niente */ } }, 25000);
  if (qFallback) setTimeout(() => showBanner('GRAFICA ULTRA TROPPO PESANTE PER QUESTO DISPOSITIVO: TORNATO SU ALTA', 'yellow', 5, true), 1500);
}, 30)));
// scheda video "persa" (memoria finita) con la grafica Ultra: si riparte su Alta
canvas.addEventListener('webglcontextlost', e => {
  // Alta su un telefono che non ce la fa: si scende a Leggera (una volta sola, poi si avvisa e basta)
  if (!ULTRA) {
    let last = 0; try { last = +localStorage.getItem('novaf1.lost') || 0; } catch (x) { /* niente */ }
    if (QS !== 'low' && Date.now() - last > 60000) {
      e.preventDefault();
      // prima volta: si resta su Alta (stessa risoluzione) senza gli effetti che occupano più memoria; solo se si blocca
      // ancora si scende a Leggera
      try { localStorage.setItem('novaf1.lost', String(Date.now())); if (!settings.hiSafe) settings.hiSafe = true; else settings.quality = 'low'; localStorage.setItem('novaf1.settings', JSON.stringify(settings)); } catch (x) { /* niente */ }
      location.reload();
    } else showErr({ message: 'La scheda grafica del telefono si è bloccata (memoria piena?). Grafica: ' + settings.quality });
    return;
  }
  e.preventDefault();
  try { settings.quality = 'high'; localStorage.setItem('novaf1.settings', JSON.stringify(settings)); localStorage.removeItem('novaf1.qguard'); } catch (x) { /* niente */ }
  location.reload();
});
