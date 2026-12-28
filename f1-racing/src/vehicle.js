// Categoria di vettura scelta dal giocatore: GT3 oppure Formula 1.
// Si legge una volta all'avvio dalle impostazioni salvate (cambiarla ricarica la pagina),
// così fisica, modelli, linea ideale e bot usano tutti le stesse misure.

import { PUBLIC } from './edition.js?v=f01fe25a';
let cls = 'gt', trackId = '';
// stradali scaricate da Sketchfab (dati in ROAD_DB più sotto)
const ROAD_NEW = ['panda', 'punto', 'golf', 'clio', 'fiesta', 'corsa', 'e46', 'delta', 'countach', 'ae86',
  'f500', 'c2cv', 'polo', 'sandero', 'focus', 'a3', 'c63', 'r34', 'supra', 'p930',
  'tipo', 'passat', 'octavia', 'qashqai', 'tesla', 'ducato', 'stratos', 'testa', 'sl300',
  'mini', 'civic', 'corolla', 'jeep', 'megane', 'miura', 'gt40', 'f50',
  'ypsilon', 'prius', 'e30', 'evo6', 'rx7', 'zonda', 'evoque', 'duster', 'enzo', 'mcf1',
  'z432', 'bmwm1', 'camaro', 'hakosuka', 'diablo2', 'm5f90', 'm720s', 'quattro', 'm190e', 'townace', 'gt500', 'gto250', 'cobra', 'chall', 'isetta', 's22b', 'slr', 'nsx', 'p918', 'charger', 'golf1', 'beetle', 'express', 'golf2', 'e320', 'gtv6',
  'polo11', 'a4', 'bravo', 'vwup', 'twingo', 'p3008', 'c15', 'smart', 'a33', 'esprit', 'spider', 'montreal', 'db5', 'hellcat', 'p964', 'jesko', 'zr1', 'roma', 'eldorado', 'tractor', 'cayman', 'owl',
  'panda3', 'f500n', 'seicento', 'mito', 'aygo', 'yaris3', 'corolla18', 'golf4', 'p107', 'ka2', 'transit', 'picanto', 'carisma', 'corsad', 'zafira', 'p206t', 'ptcruiser', 'corollah', 'megane06', 'bmw335t', 'saab93', 'bmw330', 'camry06', 'punto11', 'newbeetle',
  'tucson15', 'q7', 'countryman', 'tt', 'hondae', 'xclass', 'fiestan', 'kona', 'nv200', 'sprinter19', 'forester', 'a6c8', 'a4b5', 'aclass', 'c4lounge', 'x3', 'fox', 'tonale', 'renegade', 'gla', 'cayenne', 'rav4', 's60r', 'e500', 'expert',
  'veloster', 'v40n', 'x2', 'modely', 'stelvio', 'imiev', 'ml250', 'rapid', 'fit09', 'carens', 'smax', 'primera', 'c32', 'sonata', 'galant', 'hilux05', 'impala08', 'stinger', 'gladiator', 'lx570', 'z350', 'f150', 'verano', 'explorer16', 'magnum',
  'x4', 'x5', 'cls250', 'model3n', 'z4', 'a4c', 'b740', 'wrv', 'swift04', 's4b5', 'rapide', 'escalade', 'e150', 'qporte', 'dbx', 'jagmk2', 's2', 'alpinab3', 'audiv8', 'p911_64', 'rabbit', 'comanche', 'fj40', 'etype', 'sec560',
  'silvia', 'tomahawk', 'amgsc', 'yarisr1', 'i20r1', 'pumar1', 'fiorino', 'x2010', 'tman', 'tmerc', 'tscan'];
try {
  const s = JSON.parse(localStorage.getItem('novaf1.settings') || '{}');
  trackId = (s && s.track) || '';
  if (s && (['f1', 'kart', 'moto', 'indy', 'nascar', 'hyper', 'f40', 'uno', 'mul', 'yar', 'mx5', 'r26', 'mp45', 'f2002', 'f2004', 'rb8', 'w11'].includes(s.carClass) || ROAD_NEW.includes(s.carClass))) cls = s.carClass;
  // edizione pubblica: niente F1 storiche (sono vetture vere riconoscibili)
  if (PUBLIC && cls !== 'f1' && cls !== 'gt' && cls !== 'kart' && cls !== 'moto' && cls !== 'nascar' && cls !== 'hyper') cls = 'f1';
} catch (e) { /* storage non disponibile: GT */ }

export const CAR_CLASS = cls;
// la Renault R26 (macchine speciali) è una monoposto: per telecamere, box e griglia vale come F1
// macchine speciali d'epoca: Renault R26 (2006) e McLaren MP4/5 (1989). IS_R26 vale per tutte e due
// (niente batteria né Overtake, motore aspirato che urla); IS_MP45 per quello che è solo della McLaren
export const IS_MP45 = cls === 'mp45';
// kart: categoria a sé (niente box F1, niente ali), con le stesse regole di gara delle GT
export const IS_KART = cls === 'kart';
export const IS_NASCAR = cls === 'nascar';
// IndyCar (Dallara IR-18): monoposto americane, categoria a sé con squadre e piloti veri
export const IS_INDY = cls === 'indy';
// MotoGP: moto (fisica a 4 ruote molto strette, con i limiti di una moto: impennata, ribaltamento in frenata,
// piega disegnata dalla curva, caduta se le gomme scivolano troppo)
export const IS_MOTO = cls === 'moto';
export const IS_HYPER = cls === 'hyper';
// Stradali: vetture di serie vere (Ferrari F40, Fiat Uno Turbo i.e.), ognuna con la sua fisica
export const ROAD_CLS = ['f40', 'uno', 'mul', 'yar', 'mx5', ...ROAD_NEW];
export const IS_ROAD = ROAD_CLS.includes(cls);
// Macchine speciali: motore, cambio, suono, casco, telecamera, ali staccabili e livrea di ognuna.
// gears = rapporti totali (si scelgono per avere le stesse velocità per marcia della R26 con i loro giri);
// snd.mul porta i giri del motore sui campioni del V12: frequenza di scoppio = giri × cilindri / 120.
// wings: [x minimo dell'ala anteriore, y massimo; x massimo dell'alettone, y minimo] (coordinate del gioco)
// k < 1 allunga le marce alte (la prima resta uguale): serve a dare a ogni vettura la sua velocità massima vera
// (a Monza, al limitatore in ultima marcia), con le marce intermedie che si allungano via via
const G = (n, rpm, k = 1) => (n === 6 ? [24.6, 19.0, 15.3, 12.6, 10.4, 8.25] : [24.6, 19.6, 16.2, 13.5, 11.4, 9.7, 8.25]).map((g, i, A) => g * 1.03 * Math.pow(k, i / (A.length - 1)) * rpm / 19000);
export const CLASSICS = {
  r26: { year: 2006, name: 'Renault R26', engine: 'V8 2,4 L · 19.000 giri', rpm: 19000, idle: 5500, gears: G(7, 19000, 0.803),
    snd: { bank: 'eng-v8', mul: 0.526, max: 10000 }, helmet: { x: 0.02, y: 0.33 }, cam: [-0.06, 0.4, -0.32, 0.6], livery: /^WC(CARBODY|EXTRA0|EXTRA1|WING)$/ },
  mp45: { year: 1989, name: 'McLaren MP4/5', engine: 'V10 Honda 3,5 L · 13.500 giri', rpm: 13500, idle: 4200, gears: G(6, 13500, 0.838),
    snd: { bank: 'eng-v10', mul: 0.526, max: 10000 }, helmet: { x: 0.06, y: 0.44 }, cam: [-0.02, 0.52, -0.28, 0.72], livery: /^body_mat$/ },
  f2002: { year: 2002, name: 'Ferrari F2002', engine: 'V10 3,0 L · 18.300 giri', rpm: 18300, idle: 5200, gears: G(7, 18300, 0.770),
    snd: { bank: 'eng-v10', mul: 0.526, max: 10000 }, helmet: { x: 0.0, y: 0.34 }, cam: [-0.08, 0.42, -0.34, 0.62], livery: /^car_chassis/,
    wings: [1.95, -0.12, -1.6, 0.36] },
  f2004: { year: 2004, name: 'Ferrari F2004', engine: 'V10 3,0 L · 19.000 giri', rpm: 19000, idle: 5500, gears: G(7, 19000, 0.680),
    snd: { bank: 'eng-v10', mul: 0.526, max: 10000 }, helmet: { x: 0.0, y: 0.34 }, cam: [-0.08, 0.42, -0.34, 0.62], livery: /^Meshpart16Mtl/,
    wings: [1.95, -0.12, -1.6, 0.36] },
  rb8: { year: 2012, name: 'Red Bull RB8', engine: 'V8 Renault 2,4 L · 18.000 giri + KERS', rpm: 18000, idle: 5000, gears: G(7, 18000, 0.813),
    snd: { bank: 'eng-v8', mul: 0.526, max: 10000 }, helmet: { x: 0.12, y: 0.32 }, cam: [0.04, 0.4, -0.22, 0.6], livery: /^wccarbody/,
    wings: [2.2, -0.12, -1.95, 0.38] },
  // V6 turbo ibrido: suona basso e pieno (frequenza di scoppio di un V6 a 12.500 giri = V12 a 6.250)
  w11: { year: 2020, name: 'Mercedes W11', engine: 'V6 turbo ibrido 1,6 L · ~1000 CV', rpm: 12500, idle: 4500, gears: G(7, 12500, 0.801),
    snd: { mul: 0.55, max: 8000 }, helmet: { x: 0.3, y: 0.38 }, cam: [0.22, 0.5, -0.05, 0.84], livery: /ext_44/,
    wings: [2.42, -0.12, -2.15, 0.4] },
};
export const CLASSIC = CLASSICS[cls] || null;
// IS_R26: "macchina d'epoca" (vale per tutte le speciali: niente batteria 2026 né Overtake)
export const IS_R26 = !!CLASSIC;
export const IS_F1 = cls === 'f1' || IS_R26;

const SPECS = {
  // GT3: pesante, poco carico aerodinamico, staccate lunghe e scia che conta
  gt: {
    label: 'GT3',
    geom: { axleF: 1.37, axleR: -1.25, halfTrack: 0.83, wheelR: 0.355, cgHeight: 0.4 },
    car: { mass: 1240, ClA: 1.9, CdA: 1.15, mu: 1.55, torque: 375, brake: 31000 },
    inertia: { Iz: 1780, Ipitch: 1450, Iroll: 460 },
    susp: { springK: 231000, damperC: 11000, arbK: [185000, 92000] },
    steer: 0.73,
    // sterzo da GT vera: più pesante (si gira meno in fretta) e, in velocità, meno angolo: la vettura non "punta"
    // di scatto come una monoposto (prima a 200 km/h si poteva dare molto più sterzo di quello che le gomme tengono)
    steerRate: 8, steerHi: 0.78,
    heat: { slide: 42000, roll: 0.075 },
    hull: [
      [2.3, -0.92, 'fwL'], [2.3, 0.92, 'fwR'], [2.45, 0, 'nose'],
      [1.3, -1.02, 'wFL'], [1.3, 1.02, 'wFR'],
      [0.0, -1.0, 'sideL'], [0.0, 1.0, 'sideR'],
      [-1.22, -1.02, 'wRL'], [-1.22, 1.02, 'wRR'],
      [-2.3, -0.85, 'rw'], [-2.3, 0.85, 'rw'],
    ],
    circles: [[1.42, 1.0], [0.0, 1.02], [-1.32, 1.0]],
    ai: { hazard: [10.5, 3, 0.0009], follow: 18, pit: 13 },
    dirtyAir: 0.09,
  },
  // Formula 1: leggera, ~1000 CV, tanto carico aerodinamico, frenate brevissime
  f1: {
    label: 'FORMULA 1',
    geom: { axleF: 1.9, axleR: -1.7, halfTrack: 0.8, wheelR: 0.33, cgHeight: 0.3 },
    car: { mass: 798, ClA: 4.6, CdA: 1.22, mu: 1.8, torque: 650, brake: 41000 },
    inertia: { Iz: 1150, Ipitch: 950, Iroll: 300 },
    susp: { springK: 150000, damperC: 7200, arbK: [120000, 60000] },
    steer: 1,
    heat: { slide: 70000, roll: 0.055 },
    hull: [
      [2.9, -0.95, 'fwL'], [2.9, 0.95, 'fwR'], [2.9, 0, 'nose'],
      [1.8, -1.03, 'wFL'], [1.8, 1.03, 'wFR'],
      [0.2, -0.85, 'sideL'], [0.2, 0.85, 'sideR'],
      [-1.67, -1.05, 'wRL'], [-1.67, 1.05, 'wRR'],
      [-2.5, -0.52, 'rw'], [-2.5, 0.52, 'rw'],
    ],
    circles: [[1.95, 0.95], [0.1, 1.0], [-1.85, 0.95]],
    ai: { hazard: [15, 5, 0.0015], follow: 30, pit: 22 },
    dirtyAir: 0.17,
  },
};

// Renault R26 2006 (macchine speciali): V8 2,4 L da 19.000 giri, ~750 CV, 605 kg, niente ibrido.
// Più spinta delle F1 2026 (scarica la batteria) ma gomme scanalate, meno carico e meno
// aderenza meccanica: staccate più lunghe e retrotreno più nervoso in uscita di curva.
SPECS.r26 = {
  ...SPECS.f1,
  label: 'RENAULT R26 · 2006',
  // misure del modello R26: passo 3,1 m, carreggiata 1,44 m, ruote da 0,335 m
  geom: { axleF: 1.55, axleR: -1.545, halfTrack: 0.72, wheelR: 0.335, cgHeight: 0.3 },
  hull: [
    [2.45, -0.7, 'fwL'], [2.45, 0.7, 'fwR'], [2.5, 0, 'nose'],
    [1.55, -0.92, 'wFL'], [1.55, 0.92, 'wFR'],
    [0.0, -0.75, 'sideL'], [0.0, 0.75, 'sideR'],
    [-1.545, -0.92, 'wRL'], [-1.545, 0.92, 'wRR'],
    [-2.13, -0.45, 'rw'], [-2.13, 0.45, 'rw'],
  ],
  circles: [[1.6, 0.92], [0.0, 0.92], [-1.6, 0.92]],
  car: { mass: 605, ClA: 3.5, CdA: 1.12, mu: 1.6, torque: 440, brake: 30500 },
  inertia: { Iz: 900, Ipitch: 760, Iroll: 240 },
  susp: { springK: 120000, damperC: 6000, arbK: [100000, 48000] },
  heat: { slide: 60000, roll: 0.06 },
  dirtyAir: 0.09,
};

// McLaren MP4/5 (1989): V10 Honda 3,5 L aspirato, ~685 CV a 13.500 giri, ~540 kg con il pilota,
// cambio manuale a 6 marce; poco carico aerodinamico, gomme slick larghe, freni in carbonio.
SPECS.mp45 = {
  ...SPECS.r26,
  label: 'McLAREN MP4/5 · 1989',
  // misure del modello: passo 2,9 m, carreggiata 1,73 m davanti e 1,70 dietro, ruote da 0,32-0,345 m
  geom: { axleF: 1.448, axleR: -1.448, halfTrack: 0.86, wheelR: 0.335, cgHeight: 0.28 },
  hull: [
    [2.4, -0.62, 'fwL'], [2.4, 0.62, 'fwR'], [2.42, 0, 'nose'],
    [1.448, -1.04, 'wFL'], [1.448, 1.04, 'wFR'],
    [-0.1, -0.74, 'sideL'], [-0.1, 0.74, 'sideR'],
    [-1.448, -1.08, 'wRL'], [-1.448, 1.08, 'wRR'],
    [-2.0, -0.45, 'rw'], [-2.0, 0.45, 'rw'],
  ],
  circles: [[1.5, 0.95], [0.0, 0.9], [-1.5, 0.98]],
  car: { mass: 545, ClA: 2.7, CdA: 1.02, mu: 1.56, torque: 565, brake: 27500 },
  inertia: { Iz: 820, Ipitch: 700, Iroll: 230 },
  susp: { springK: 105000, damperC: 5600, arbK: [90000, 42000] },
  heat: { slide: 60000, roll: 0.06 },
  dirtyAir: 0.07,
};

// Ferrari F2002: V10 3,0 L ~835 CV a 18.300 giri, 600 kg, gomme scanalate Bridgestone; tanto carico per l'epoca
SPECS.f2002 = {
  ...SPECS.r26, label: 'FERRARI F2002',
  geom: { axleF: 1.525, axleR: -1.525, halfTrack: 0.73, wheelR: 0.335, cgHeight: 0.3 },
  hull: [[2.42, -0.7, 'fwL'], [2.42, 0.7, 'fwR'], [2.45, 0, 'nose'], [1.525, -0.92, 'wFL'], [1.525, 0.92, 'wFR'], [0.0, -0.74, 'sideL'], [0.0, 0.74, 'sideR'], [-1.525, -0.92, 'wRL'], [-1.525, 0.92, 'wRR'], [-1.98, -0.45, 'rw'], [-1.98, 0.45, 'rw']],
  circles: [[1.55, 0.92], [0.0, 0.9], [-1.55, 0.92]],
  car: { mass: 600, ClA: 3.4, CdA: 1.1, mu: 1.58, torque: 505, brake: 30000 },
};
// Ferrari F2004: V10 ~865 CV a 19.000 giri, 605 kg: la più veloce dell'era V10 (record sul giro durati 15 anni)
SPECS.f2004 = {
  ...SPECS.f2002, label: 'FERRARI F2004',
  geom: { axleF: 1.525, axleR: -1.525, halfTrack: 0.68, wheelR: 0.3, cgHeight: 0.3 },
  car: { mass: 605, ClA: 3.75, CdA: 1.12, mu: 1.62, torque: 505, brake: 31000 },
};
// Red Bull RB8 (2012): V8 2,4 L ~750 CV a 18.000 giri + KERS, 640 kg, slick Pirelli e scarichi soffiati: tanto carico
SPECS.rb8 = {
  ...SPECS.r26, label: 'RED BULL RB8',
  geom: { axleF: 1.75, axleR: -1.75, halfTrack: 0.74, wheelR: 0.33, cgHeight: 0.3 },
  hull: [[2.78, -0.82, 'fwL'], [2.78, 0.82, 'fwR'], [2.8, 0, 'nose'], [1.75, -0.92, 'wFL'], [1.75, 0.92, 'wFR'], [0.0, -0.74, 'sideL'], [0.0, 0.74, 'sideR'], [-1.75, -0.92, 'wRL'], [-1.75, 0.92, 'wRR'], [-2.38, -0.45, 'rw'], [-2.38, 0.45, 'rw']],
  circles: [[1.8, 0.92], [0.0, 0.9], [-1.8, 0.92]],
  car: { mass: 640, ClA: 4.1, CdA: 1.15, mu: 1.68, torque: 462, brake: 33000 },
  inertia: { Iz: 980, Ipitch: 820, Iroll: 260 },
};

// Mercedes W11 (2020): la F1 più veloce di sempre in curva. ~1000 CV ibridi, 746 kg, carico enorme
SPECS.w11 = {
  ...SPECS.f1, label: 'MERCEDES W11',
  geom: { axleF: 1.865, axleR: -1.865, halfTrack: 0.8, wheelR: 0.33, cgHeight: 0.3 },
  hull: [[3.05, -0.95, 'fwL'], [3.05, 0.95, 'fwR'], [3.08, 0, 'nose'], [1.865, -1.0, 'wFL'], [1.865, 1.0, 'wFR'], [0.1, -0.85, 'sideL'], [0.1, 0.85, 'sideR'], [-1.865, -1.0, 'wRL'], [-1.865, 1.0, 'wRR'], [-2.6, -0.52, 'rw'], [-2.6, 0.52, 'rw']],
  circles: [[1.95, 0.98], [0.1, 1.0], [-1.95, 0.98]],
  car: { mass: 746, ClA: 5.0, CdA: 1.25, mu: 1.82, torque: 690, brake: 42000 },
};

// Kart 125 cc a marce (KZ): ~48 CV a 13.500 giri, 175 kg con il pilota, niente sospensioni né carico
// aerodinamico, assale posteriore rigido, gomme slick morbide: curve velocissime, frenate brevi, ~135 km/h
SPECS.kart = {
  label: 'KART',
  geom: { axleF: 0.51, axleR: -0.51, halfTrack: 0.58, wheelR: 0.14, cgHeight: 0.17 },
  car: { mass: 175, ClA: 0.12, CdA: 0.6, mu: 1.75, torque: 26, brake: 3600 },
  inertia: { Iz: 45, Ipitch: 40, Iroll: 22 },
  susp: { springK: 52000, damperC: 2600, arbK: [9000, 30000] },
  steer: 1.15,
  heat: { slide: 3500, roll: 0.15 },
  // marce (rapporti totali), giri e inerzie di ruote e motore (piccoli e leggeri)
  gears: [12.6, 10.3, 8.7, 7.5, 6.5, 5.6], rpm: 13500, idle: 3800, wheelI: 0.035, engI: 0.0025,
  hull: [
    [0.92, -0.5, 'fwL'], [0.92, 0.5, 'fwR'], [0.95, 0, 'nose'],
    [0.51, -0.68, 'wFL'], [0.51, 0.68, 'wFR'],
    [0.0, -0.62, 'sideL'], [0.0, 0.62, 'sideR'],
    [-0.51, -0.72, 'wRL'], [-0.51, 0.72, 'wRR'],
    [-0.85, -0.55, 'rw'], [-0.85, 0.55, 'rw'],
  ],
  circles: [[0.5, 0.62], [0.0, 0.64], [-0.5, 0.66]],
  ai: { hazard: [9, 2, 0.0004], follow: 13, pit: 9 },
  dirtyAir: 0.01,
  engHeat: 0.6, fuelUse: 0.12,   // motore piccolo raffreddato bene, consuma pochissimo
  lineMu: 0.9,       // in curva rende meno di quanto dica l'aderenza (trasferimento di carico enorme)
};

// MotoGP (Ducati Desmosedici GP25): V4 1000 cc ~290 CV a 18.000 giri, 157 kg + pilota = ~227 kg, 6 marce,
// ~360 km/h. La moto vera non ha 4 ruote: qui le ruote sono vicinissime (la carreggiata finta tiene la
// fisica stabile) e i limiti veri li mette moto: in accelerazione si impenna (non spinge più di ~1,05 g),
// in frenata si alza dietro (~1,45 g), in curva piega fino a ~62°; se le gomme scivolano troppo si cade.
SPECS.moto = {
  label: 'MOTOGP',
  geom: { axleF: 0.733, axleR: -0.733, halfTrack: 0.55, wheelR: 0.32, cgHeight: 0.25 },
  car: { mass: 227, ClA: 0.05, CdA: 0.36, mu: 1.62, torque: 122, brake: 4400 },
  // (inerzie e sospensioni "da modello": la moto vera sta in piedi da sola, qui basta che non salti sui dossi)
  inertia: { Iz: 60, Ipitch: 160, Iroll: 120 },
  susp: { springK: 60000, damperC: 6500, arbK: [30000, 30000] },
  steer: 0.62,
  rearGrip: 1.25, brakeBias: 0.72,
  heat: { slide: 4200, roll: 0.15 },
  gears: [16.6, 12.7, 10.3, 8.5, 7.15, 6.05], rpm: 18000, idle: 4200, wheelI: 0.08, engI: 0.003,
  moto: { wheelie: 1.05, stoppie: 1.45, lean: 1.08, slide: 0.3 },
  hull: [
    [1.0, -0.18, 'fwL'], [1.0, 0.18, 'fwR'], [1.06, 0, 'nose'],
    [0.73, -0.22, 'wFL'], [0.73, 0.22, 'wFR'],
    [0.0, -0.3, 'sideL'], [0.0, 0.3, 'sideR'],
    [-0.73, -0.24, 'wRL'], [-0.73, 0.24, 'wRR'],
    [-1.02, -0.18, 'rw'], [-1.02, 0.18, 'rw'],
  ],
  circles: [[0.6, 0.3], [0.0, 0.34], [-0.6, 0.3]],
  ai: { hazard: [9, 2, 0.0004], follow: 13, pit: 9 },
  dirtyAir: 0.01,
  engHeat: 0.7, fuelUse: 0.25,
  lineMu: 0.88,
};

// NASCAR Cup (Chevrolet Camaro 2018): V8 5,86 L aspirato ~750 CV a 9.500 giri, 1550 kg con il pilota, cambio a 4 marce,
// poco carico aerodinamico e tanta resistenza (scia fortissima), freni modesti: si guida "di gas" in scia
SPECS.nascar = {
  label: 'NASCAR',
  geom: { axleF: 1.33, axleR: -1.46, halfTrack: 0.81, wheelR: 0.355, cgHeight: 0.45 },
  car: { mass: 1550, ClA: 2.1, CdA: 0.95, mu: 1.5, torque: 640, brake: 30000 },
  inertia: { Iz: 2450, Ipitch: 2050, Iroll: 600 },
  susp: { springK: 290000, damperC: 13500, arbK: [240000, 90000] },
  steer: 1.0,
  heat: { slide: 52000, roll: 0.075 },
  gears: [9.6, 7.0, 5.25, 3.95], rpm: 9500, idle: 3500,
  hull: [
    [2.45, -0.95, 'fwL'], [2.45, 0.95, 'fwR'], [2.6, 0, 'nose'],
    [1.33, -1.02, 'wFL'], [1.33, 1.02, 'wFR'],
    [0.0, -1.0, 'sideL'], [0.0, 1.0, 'sideR'],
    [-1.46, -1.02, 'wRL'], [-1.46, 1.02, 'wRR'],
    [-2.55, -0.9, 'rw'], [-2.55, 0.9, 'rw'],
  ],
  circles: [[1.6, 1.0], [0.0, 1.02], [-1.65, 1.0]],
  ai: { hazard: [10, 3, 0.0008], follow: 18, pit: 13 },
  dirtyAir: 0.08,
};

// IndyCar (Dallara IR-18 con aeroscreen, 2023-2025): V6 2,2 L biturbo Honda o Chevrolet ~750 CV a 12.000 giri,
// ~860 kg con il pilota, 6 marce con le palette, gomme Firestone; carico tra una GT e una F1, ~365 km/h al massimo
// (all'Indy 500 con le ali scariche arrivano a ~380)
SPECS.indy = {
  label: 'INDYCAR',
  geom: { axleF: 1.53, axleR: -1.52, halfTrack: 0.78, wheelR: 0.33, cgHeight: 0.28 },
  car: { mass: 860, ClA: 2.6, CdA: 0.85, mu: 1.72, torque: 500, brake: 36000 },
  inertia: { Iz: 1100, Ipitch: 950, Iroll: 300 },
  susp: { springK: 220000, damperC: 9000, arbK: [180000, 90000] },
  steer: 0.9,
  heat: { slide: 50000, roll: 0.065 },
  gears: [13.0, 10.0, 8.0, 6.5, 5.2, 4.1], rpm: 12000, idle: 4000,
  hull: [
    [2.45, -0.9, 'fwL'], [2.45, 0.9, 'fwR'], [2.6, 0, 'nose'],
    [1.53, -0.95, 'wFL'], [1.53, 0.95, 'wFR'],
    [0.0, -0.75, 'sideL'], [0.0, 0.75, 'sideR'],
    [-1.52, -0.95, 'wRL'], [-1.52, 0.95, 'wRR'],
    [-1.95, -0.45, 'rw'], [-1.95, 0.45, 'rw'],
  ],
  circles: [[1.5, 0.95], [0.0, 0.8], [-1.5, 0.95]],
  ai: { hazard: [10, 3, 0.0008], follow: 16, pit: 12 },
  dirtyAir: 0.1,
};

// IndyCar sugli ovali (Indianapolis, Daytona): kit "superspeedway" come all'Indy 500: ali scariche (meno carico e
// molta meno resistenza), turbo a 1,3 bar (un po' meno potenza) e marce più lunghe: ~380 km/h in fondo al rettilineo.
// (si decide all'avvio: anche la traiettoria dei bot è calcolata con questo kit)
export const OVALS = ['daytona', 'indianapolis'];
if (OVALS.includes(trackId)) {
  const I = SPECS.indy;
  I.car = { ...I.car, ClA: 1.7, CdA: 0.62, torque: 465 };
  I.gears = I.gears.map((g, k) => g * Math.pow(0.9, k / (I.gears.length - 1)));
  I.speedway = true;
}

// Hypercar (WEC, Le Mans): prototipi ibridi da ~680 CV in totale, 1030 kg + pilota, tanto carico aerodinamico,
// freni in carbonio: più veloci delle GT3, più lenti delle F1 (Ferrari 499P, Porsche 963, Cadillac V-Series.R)
SPECS.hyper = {
  label: 'HYPERCAR',
  geom: { axleF: 1.55, axleR: -1.6, halfTrack: 0.84, wheelR: 0.36, cgHeight: 0.3 },
  car: { mass: 1080, ClA: 3.3, CdA: 1.0, mu: 1.75, torque: 560, brake: 38000 },
  inertia: { Iz: 1550, Ipitch: 1300, Iroll: 400 },
  susp: { springK: 200000, damperC: 9500, arbK: [160000, 80000] },
  steer: 0.85,
  steerRate: 9, steerHi: 0.8,       // (come le GT: sterzo più pesante e meno angolo in velocità)
  heat: { slide: 55000, roll: 0.065 },
  hull: [
    [2.45, -0.95, 'fwL'], [2.45, 0.95, 'fwR'], [2.55, 0, 'nose'],
    [1.55, -1.02, 'wFL'], [1.55, 1.02, 'wFR'],
    [0.0, -1.0, 'sideL'], [0.0, 1.0, 'sideR'],
    [-1.6, -1.02, 'wRL'], [-1.6, 1.02, 'wRR'],
    [-2.5, -0.9, 'rw'], [-2.5, 0.9, 'rw'],
  ],
  circles: [[1.7, 0.98], [0.0, 1.0], [-1.7, 0.98]],
  ai: { hazard: [13, 4, 0.0012], follow: 24, pit: 17 },
  dirtyAir: 0.13,
};

// Stradali. Ferrari F40 (1987): V8 2,9 L biturbo, 478 CV a 7000 giri, 577 Nm, 1100 kg + pilota, 5 marce,
// gomme stradali (poca aderenza rispetto alle slick), niente ABS, quasi niente carico aerodinamico
SPECS.f40 = {
  label: 'FERRARI F40',
  geom: { axleF: 1.225, axleR: -1.225, halfTrack: 0.8, wheelR: 0.33, cgHeight: 0.42 },
  car: { mass: 1180, ClA: 0.55, CdA: 0.62, mu: 1.2, torque: 577, brake: 21000 },
  inertia: { Iz: 1500, Ipitch: 1250, Iroll: 420 },
  susp: { springK: 140000, damperC: 7500, arbK: [120000, 35000] },
  steer: 0.85,
  heat: { slide: 38000, roll: 0.07 },
  gears: [9.94, 6.18, 4.4, 3.45, 2.75], rpm: 7750, idle: 1100,
  hull: [
    [2.1, -0.85, 'fwL'], [2.1, 0.85, 'fwR'], [2.16, 0, 'nose'],
    [1.225, -0.95, 'wFL'], [1.225, 0.95, 'wFR'],
    [0.0, -0.97, 'sideL'], [0.0, 0.97, 'sideR'],
    [-1.225, -0.95, 'wRL'], [-1.225, 0.95, 'wRR'],
    [-2.05, -0.85, 'rw'], [-2.05, 0.85, 'rw'],
  ],
  circles: [[1.35, 0.95], [0.0, 0.97], [-1.3, 0.95]],
  ai: { hazard: [10, 3, 0.0009], follow: 18, pit: 13 },
  dirtyAir: 0.03,
};
// Fiat Uno Turbo i.e. (1995): 4 cilindri 1,4 L turbo, 118 CV, 172 Nm, ~975 kg + pilota, trazione anteriore,
// gomme 175/60 R13, differenziale aperto: in uscita di curva la ruota interna pattina
SPECS.uno = {
  label: 'FIAT UNO TURBO',
  geom: { axleF: 1.181, axleR: -1.181, halfTrack: 0.68, wheelR: 0.28, cgHeight: 0.52 },
  car: { mass: 1050, ClA: 0.05, CdA: 0.62, mu: 1.0, torque: 172, brake: 13000 },
  inertia: { Iz: 1150, Ipitch: 980, Iroll: 340 },
  susp: { springK: 90000, damperC: 5200, arbK: [60000, 25000] },
  steer: 0.9,
  heat: { slide: 30000, roll: 0.07 },
  gears: [14.1, 7.8, 5.35, 4.05, 3.26], rpm: 6500, idle: 900,
  fwd: true, lsd: 0.25,
  hull: [
    [1.85, -0.72, 'fwL'], [1.85, 0.72, 'fwR'], [1.92, 0, 'nose'],
    [1.181, -0.8, 'wFL'], [1.181, 0.8, 'wFR'],
    [0.0, -0.8, 'sideL'], [0.0, 0.8, 'sideR'],
    [-1.181, -0.8, 'wRL'], [-1.181, 0.8, 'wRR'],
    [-1.7, -0.7, 'rw'], [-1.7, 0.7, 'rw'],
  ],
  circles: [[1.1, 0.8], [0.0, 0.8], [-1.1, 0.8]],
  ai: { hazard: [9, 3, 0.0008], follow: 16, pit: 12 },
  dirtyAir: 0.02,
};
// Fiat Multipla 1998: 1,6 L 16V benzina, 103 CV, 145 Nm, ~1300 kg + pilota, alta e larga (baricentro alto),
// trazione anteriore, 0-100 in ~12,6 s, 170 km/h
SPECS.mul = {
  label: 'FIAT MULTIPLA',
  geom: { axleF: 1.333, axleR: -1.333, halfTrack: 0.75, wheelR: 0.3, cgHeight: 0.62 },
  car: { mass: 1375, ClA: 0.0, CdA: 0.84, mu: 1.0, torque: 132, brake: 14000 },
  inertia: { Iz: 1700, Ipitch: 1500, Iroll: 520 },
  susp: { springK: 80000, damperC: 5500, arbK: [55000, 20000] },
  steer: 0.85,
  heat: { slide: 30000, roll: 0.07 },
  gears: [17.3, 9.56, 6.56, 4.97, 4.0], rpm: 6300, idle: 850,
  fwd: true, lsd: 0.25,
  hull: [
    [2.05, -0.85, 'fwL'], [2.05, 0.85, 'fwR'], [2.12, 0, 'nose'],
    [1.333, -0.93, 'wFL'], [1.333, 0.93, 'wFR'],
    [0.0, -0.93, 'sideL'], [0.0, 0.93, 'sideR'],
    [-1.333, -0.93, 'wRL'], [-1.333, 0.93, 'wRR'],
    [-1.85, -0.85, 'rw'], [-1.85, 0.85, 'rw'],
  ],
  circles: [[1.25, 0.93], [0.0, 0.93], [-1.2, 0.93]],
  ai: { hazard: [9, 3, 0.0008], follow: 16, pit: 12 },
  dirtyAir: 0.02,
};
// Toyota Yaris 2001: 1,0 L VVT-i, 68 CV, 90 Nm, 830 kg + pilota, trazione anteriore, 0-100 in ~13,6 s, 155 km/h
SPECS.yar = {
  label: 'TOYOTA YARIS',
  geom: { axleF: 1.185, axleR: -1.185, halfTrack: 0.71, wheelR: 0.285, cgHeight: 0.55 },
  car: { mass: 905, ClA: 0.0, CdA: 0.6, mu: 1.0, torque: 79, brake: 11000 },
  inertia: { Iz: 1000, Ipitch: 860, Iroll: 300 },
  susp: { springK: 75000, damperC: 4500, arbK: [50000, 20000] },
  steer: 0.9,
  heat: { slide: 28000, roll: 0.07 },
  gears: [18.0, 9.95, 6.82, 5.17, 4.16], rpm: 6500, idle: 800,
  fwd: true, lsd: 0.25,
  hull: [
    [1.85, -0.75, 'fwL'], [1.85, 0.75, 'fwR'], [1.92, 0, 'nose'],
    [1.185, -0.84, 'wFL'], [1.185, 0.84, 'wFR'],
    [0.0, -0.84, 'sideL'], [0.0, 0.84, 'sideR'],
    [-1.185, -0.84, 'wRL'], [-1.185, 0.84, 'wRR'],
    [-1.68, -0.75, 'rw'], [-1.68, 0.75, 'rw'],
  ],
  circles: [[1.1, 0.84], [0.0, 0.84], [-1.1, 0.84]],
  ai: { hazard: [9, 3, 0.0008], follow: 16, pit: 12 },
  dirtyAir: 0.02,
};
// Mazda MX-5 NA 1.6 (1989): 4 cilindri 1,6 L 116 CV, 136 Nm, 940 kg + pilota, trazione posteriore,
// 50/50, leggera e bilanciata; 0-100 in ~8,8 s, 194 km/h; fari a scomparsa
SPECS.mx5 = {
  label: 'MAZDA MX-5',
  geom: { axleF: 1.1325, axleR: -1.1325, halfTrack: 0.7, wheelR: 0.29, cgHeight: 0.46 },
  car: { mass: 1015, ClA: 0.05, CdA: 0.65, mu: 1.05, torque: 136, brake: 13000 },
  inertia: { Iz: 1100, Ipitch: 950, Iroll: 330 },
  susp: { springK: 80000, damperC: 5000, arbK: [55000, 25000] },
  steer: 0.9,
  heat: { slide: 30000, roll: 0.07 },
  gears: [13.48, 8.12, 5.72, 4.3, 3.5], rpm: 7200, idle: 850,
  lsd: 0.6,
  hull: [
    [1.9, -0.78, 'fwL'], [1.9, 0.78, 'fwR'], [1.94, 0, 'nose'],
    [1.1325, -0.86, 'wFL'], [1.1325, 0.86, 'wFR'],
    [0.0, -0.86, 'sideL'], [0.0, 0.86, 'sideR'],
    [-1.1325, -0.86, 'wRL'], [-1.1325, 0.86, 'wRR'],
    [-1.95, -0.78, 'rw'], [-1.95, 0.78, 'rw'],
  ],
  circles: [[1.15, 0.86], [0.0, 0.86], [-1.15, 0.86]],
  ai: { hazard: [9, 3, 0.0008], follow: 16, pit: 12 },
  dirtyAir: 0.02,
};

// Stradali scaricate da Sketchfab: dati veri di ognuna (peso con il pilota, coppia, giri, rapporti totali,
// trazione); la fisica completa si ricava da qui (roadSpec). wb/tw: passo e carreggiata, len/wid: ingombro.
// paint: colore di serie (null = quello del modello). snd: banco del motore e moltiplicatore dei giri.
export const ROAD_DB = {
  panda: { label: 'FIAT PANDA', year: 1984, short: 'PANDA', engine: '4 cilindri 1,0 L FIRE · 4 marce', hp: 45, kg: 750, vmax: 140,
    mass: 825, torque: 80, rpm: 6000, idle: 850, gears: [16.2, 8.6, 5.6, 4.0], wheelR: 0.27, wb: 2.16, tw: 0.63, len: 3.42, wid: 1.6, cg: 0.55, CdA: 0.74, mu: 0.95, brake: 9000, drive: 'fwd', paint: null, snd: ['eng-gt', 1.3] },
  punto: { label: 'FIAT PUNTO GT', year: 1995, short: 'PUNTO GT', engine: '4 cilindri 1,4 L turbo · 5 marce', hp: 133, kg: 1080, vmax: 200,
    mass: 1155, torque: 191, rpm: 6500, idle: 850, gears: [14.2, 7.85, 5.39, 4.08, 3.28], wheelR: 0.29, wb: 2.45, tw: 0.71, len: 3.79, wid: 1.92, cg: 0.52, CdA: 0.64, mu: 1.0, brake: 13000, drive: 'fwd', paint: null, snd: ['eng-gt', 1.25] },
  golf: { label: 'VOLKSWAGEN GOLF GTI', year: 1992, short: 'GOLF GTI', engine: '4 cilindri 1,8 L 16V · 5 marce', hp: 136, kg: 960, vmax: 208,
    mass: 1035, torque: 168, rpm: 7000, idle: 850, gears: [14.6, 8.4, 5.7, 4.4, 3.41], wheelR: 0.29, wb: 2.475, tw: 0.71, len: 4.0, wid: 1.78, cg: 0.52, CdA: 0.65, mu: 1.0, brake: 13000, drive: 'fwd', paint: null, snd: ['eng-gt', 1.2] },
  clio: { label: 'RENAULT CLIO WILLIAMS', year: 1993, short: 'CLIO', engine: '4 cilindri 2,0 L · 5 marce', hp: 150, kg: 990, vmax: 215,
    mass: 1065, torque: 175, rpm: 6900, idle: 850, gears: [12.6, 7.5, 5.3, 4.1, 3.3], wheelR: 0.29, wb: 2.47, tw: 0.7, len: 3.7, wid: 1.84, cg: 0.5, CdA: 0.67, mu: 1.05, brake: 14000, drive: 'fwd', paint: null, snd: ['eng-gt', 1.2] },
  fiesta: { label: 'FORD FIESTA', year: 2009, short: 'FIESTA', engine: '4 cilindri 1,6 L · 5 marce', hp: 120, kg: 1100, vmax: 195,
    mass: 1175, torque: 152, rpm: 6800, idle: 800, gears: [14.5, 8.0, 5.4, 4.3, 3.53], wheelR: 0.3, wb: 2.49, tw: 0.74, len: 3.97, wid: 1.98, cg: 0.52, CdA: 0.66, mu: 1.0, brake: 13500, drive: 'fwd', paint: null, snd: ['eng-gt', 1.2] },
  corsa: { label: 'OPEL CORSA', year: 1998, short: 'CORSA', engine: '4 cilindri 1,4 L 16V · 5 marce', hp: 90, kg: 950, vmax: 180,
    mass: 1025, torque: 125, rpm: 6500, idle: 800, gears: [15.0, 8.3, 5.6, 4.3, 3.52], wheelR: 0.28, wb: 2.443, tw: 0.7, len: 3.72, wid: 1.78, cg: 0.53, CdA: 0.66, mu: 0.98, brake: 12000, drive: 'fwd', paint: null, snd: ['eng-gt', 1.25] },
  e46: { label: 'BMW M3 E46', year: 2001, short: 'M3 E46', engine: '6 cilindri in linea 3,2 L · 6 marce', hp: 343, kg: 1570, vmax: 250,
    mass: 1645, torque: 365, rpm: 8000, idle: 900, gears: [15.3, 9.16, 6.05, 4.45, 3.62, 3.0], wheelR: 0.33, wb: 2.73, tw: 0.76, len: 4.46, wid: 1.96, cg: 0.48, CdA: 0.67, mu: 1.15, brake: 22000, drive: 'rwd', lsd: 1, paint: null, snd: ['eng-gt', 0.95] },
  delta: { label: 'LANCIA DELTA HF INTEGRALE', year: 1993, short: 'DELTA', engine: '4 cilindri 2,0 L turbo · 5 marce · trazione integrale', hp: 215, kg: 1340, vmax: 220,
    mass: 1415, torque: 314, rpm: 6800, idle: 900, gears: [12.5, 7.8, 5.4, 4.1, 3.46], wheelR: 0.31, wb: 2.48, tw: 0.74, len: 3.93, wid: 1.72, cg: 0.5, CdA: 0.75, mu: 1.1, brake: 17000, drive: 'awd', paint: null, snd: ['eng-gt', 1.15] },
  countach: { label: 'LAMBORGHINI COUNTACH', year: 1985, short: 'COUNTACH', engine: 'V12 5,2 L · 5 marce', hp: 455, kg: 1490, vmax: 295,
    mass: 1565, torque: 500, rpm: 7800, idle: 1000, gears: [10.5, 6.6, 4.8, 3.8, 3.16], wheelR: 0.33, wb: 2.45, tw: 0.8, len: 4.12, wid: 2.06, cg: 0.45, CdA: 0.76, mu: 1.2, brake: 20000, drive: 'rwd', lsd: 1, paint: 0xc0101a, snd: ['eng-v8', 0.62] },
  ae86: { label: 'TOYOTA AE86 TRUENO', year: 1985, short: 'AE86', engine: '4 cilindri 1,6 L 4A-GE · 5 marce', hp: 130, kg: 940, vmax: 200,
    mass: 1015, torque: 149, rpm: 7600, idle: 850, gears: [13.6, 8.3, 5.6, 4.3, 3.83], wheelR: 0.29, wb: 2.4, tw: 0.68, len: 4.2, wid: 1.84, cg: 0.5, CdA: 0.66, mu: 1.0, brake: 13000, drive: 'rwd', lsd: 0.6, paint: null, snd: ['eng-gt', 1.1] },
  // --- giro 2 ---
  f500: { label: 'FIAT 500', year: 1965, short: '500', engine: '2 cilindri 0,5 L · motore dietro · 4 marce', hp: 18, kg: 500, vmax: 95,
    mass: 575, torque: 31, rpm: 4600, idle: 800, gears: [18.96, 10.6, 6.66, 4.48], wheelR: 0.27, wb: 1.84, tw: 0.58, len: 2.97, wid: 1.38, cg: 0.5, CdA: 0.61, mu: 0.9, brake: 6000, drive: 'rwd', lsd: 0.2, paint: null, snd: ['eng-gt', 1.6] },
  c2cv: { label: 'CITROËN 2CV CHARLESTON', year: 1986, short: '2CV', engine: '2 cilindri boxer 0,6 L · 4 marce', hp: 29, kg: 590, vmax: 115,
    mass: 665, torque: 40, rpm: 5750, idle: 800, gears: [21.6, 10.9, 7.1, 5.45], wheelR: 0.29, wb: 2.4, tw: 0.63, len: 3.82, wid: 1.64, cg: 0.6, CdA: 0.87, mu: 0.85, brake: 6000, drive: 'fwd', paint: null, fixed: true, snd: ['eng-gt', 1.5] },
  polo: { label: 'VOLKSWAGEN POLO', year: 2016, short: 'POLO', engine: '4 cilindri 1,2 L TSI · 5 marce', hp: 90, kg: 1100, vmax: 182,
    mass: 1175, torque: 160, rpm: 6000, idle: 800, gears: [17.3, 9.3, 6.1, 4.6, 3.73], wheelR: 0.3, wb: 2.56, tw: 0.73, len: 3.97, wid: 1.9, cg: 0.53, CdA: 0.67, mu: 1.0, brake: 13000, drive: 'fwd', paint: null, snd: ['eng-gt', 1.25] },
  sandero: { label: 'DACIA SANDERO', year: 2008, short: 'SANDERO', engine: '4 cilindri 1,4 L · 5 marce', hp: 75, kg: 1000, vmax: 165,
    mass: 1075, torque: 112, rpm: 6000, idle: 800, gears: [16.0, 8.6, 5.9, 4.4, 3.65], wheelR: 0.29, wb: 2.59, tw: 0.73, len: 3.84, wid: 1.86, cg: 0.55, CdA: 0.7, mu: 0.97, brake: 11500, drive: 'fwd', paint: null, snd: ['eng-gt', 1.25] },
  focus: { label: 'FORD FOCUS ST', year: 2006, short: 'FOCUS ST', engine: '5 cilindri 2,5 L turbo · 6 marce', hp: 225, kg: 1392, vmax: 241,
    mass: 1467, torque: 320, rpm: 6800, idle: 850, gears: [17.2, 9.4, 6.7, 4.8, 3.86, 3.15], wheelR: 0.31, wb: 2.64, tw: 0.76, len: 4.34, wid: 1.96, cg: 0.52, CdA: 0.7, mu: 1.05, brake: 17000, drive: 'fwd', paint: null, snd: ['eng-gt', 1.1] },
  a3: { label: 'AUDI A3 3.2 QUATTRO', year: 2004, short: 'A3', engine: 'V6 3,2 L · 6 marce · trazione integrale', hp: 250, kg: 1495, vmax: 250,
    mass: 1570, torque: 320, rpm: 6800, idle: 850, gears: [16.1, 8.85, 6.28, 4.52, 3.62, 2.95], wheelR: 0.31, wb: 2.58, tw: 0.76, len: 4.2, wid: 1.96, cg: 0.52, CdA: 0.68, mu: 1.08, brake: 17000, drive: 'awd', paint: null, snd: ['eng-gt', 1.05] },
  c63: { label: 'MERCEDES-AMG C 63', year: 2008, short: 'C 63', engine: 'V8 6,2 L · 7 marce', hp: 457, kg: 1730, vmax: 250,
    mass: 1805, torque: 600, rpm: 7200, idle: 800, gears: [12.35, 8.07, 5.41, 3.86, 2.82, 2.31], wheelR: 0.33, wb: 2.76, tw: 0.78, len: 4.7, wid: 1.98, cg: 0.5, CdA: 0.66, mu: 1.12, brake: 22000, drive: 'rwd', lsd: 0.8, paint: null, snd: ['eng-v8', 0.66] },
  r34: { label: 'NISSAN SKYLINE GT-R R34', year: 1999, short: 'R34', engine: '6 cilindri in linea 2,6 L biturbo · 6 marce · integrale', hp: 280, kg: 1560, vmax: 250,
    mass: 1635, torque: 392, rpm: 8000, idle: 900, gears: [13.6, 8.38, 6.0, 4.65, 3.55, 2.8], wheelR: 0.33, wb: 2.665, tw: 0.76, len: 4.6, wid: 1.9, cg: 0.5, CdA: 0.7, mu: 1.12, brake: 20000, drive: 'awd', paint: null, snd: ['eng-gt', 0.95] },
  supra: { label: 'TOYOTA SUPRA MK4', year: 1997, short: 'SUPRA', engine: '6 cilindri in linea 3,0 L biturbo · 6 marce', hp: 330, kg: 1570, vmax: 250,
    mass: 1645, torque: 451, rpm: 6800, idle: 850, gears: [12.5, 7.7, 5.5, 4.3, 3.27, 2.58], wheelR: 0.33, wb: 2.55, tw: 0.77, len: 4.56, wid: 2.02, cg: 0.48, CdA: 0.65, mu: 1.12, brake: 20000, drive: 'rwd', lsd: 0.8, paint: null, snd: ['eng-gt', 1.0] },
  p930: { label: 'PORSCHE 911 TURBO (930)', year: 1975, short: '911 TURBO', engine: '6 cilindri boxer 3,0 L turbo · motore dietro · 4 marce', hp: 260, kg: 1140, vmax: 250,
    mass: 1215, torque: 343, rpm: 6800, idle: 900, gears: [9.0, 5.2, 3.56, 2.5], wheelR: 0.32, wb: 2.272, tw: 0.75, len: 4.28, wid: 1.76, cg: 0.46, CdA: 0.7, mu: 1.1, brake: 17000, drive: 'rwd', lsd: 0.4, paint: null, snd: ['eng-gt', 1.0] },
  // --- giro 3 ---
  tipo: { label: 'FIAT TIPO', year: 2016, short: 'TIPO', engine: '4 cilindri 1,4 L · 6 marce', hp: 95, kg: 1200, vmax: 185,
    mass: 1275, torque: 150, rpm: 6300, idle: 800, gears: [16.1, 8.9, 6.1, 4.6, 3.79], wheelR: 0.31, wb: 2.54, tw: 0.77, len: 4.38, wid: 1.86, cg: 0.54, CdA: 0.7, mu: 1.0, brake: 13000, drive: 'fwd', paint: null, snd: ['eng-gt', 1.25] },
  passat: { label: 'VOLKSWAGEN PASSAT', year: 2021, short: 'PASSAT', engine: '4 cilindri 2,0 L TSI · 7 marce', hp: 186, kg: 1550, vmax: 230,
    mass: 1625, torque: 320, rpm: 6500, idle: 800, gears: [17.2, 9.4, 6.7, 4.8, 3.86, 3.15], wheelR: 0.32, wb: 2.79, tw: 0.79, len: 4.82, wid: 2.06, cg: 0.53, CdA: 0.66, mu: 1.03, brake: 17000, drive: 'fwd', paint: null, snd: ['eng-gt', 1.15] },
  octavia: { label: 'ŠKODA OCTAVIA', year: 2000, short: 'OCTAVIA', engine: '4 cilindri 1,6 L · 5 marce', hp: 102, kg: 1200, vmax: 190,
    mass: 1275, torque: 148, rpm: 6200, idle: 800, gears: [15.6, 8.6, 5.9, 4.4, 3.56], wheelR: 0.31, wb: 2.51, tw: 0.75, len: 4.52, wid: 1.9, cg: 0.54, CdA: 0.68, mu: 1.0, brake: 13000, drive: 'fwd', paint: null, snd: ['eng-gt', 1.25] },
  qashqai: { label: 'NISSAN QASHQAI', year: 2018, short: 'QASHQAI', engine: '4 cilindri 1,3 L turbo · 6 marce · SUV', hp: 140, kg: 1370, vmax: 193,
    mass: 1445, torque: 200, rpm: 6000, idle: 800, gears: [17.8, 9.8, 6.9, 5.0, 4.0, 3.3], wheelR: 0.34, wb: 2.646, tw: 0.79, len: 4.39, wid: 2.1, cg: 0.65, CdA: 0.83, mu: 1.0, brake: 15000, drive: 'fwd', paint: null, snd: ['eng-gt', 1.2] },
  tesla: { label: 'TESLA MODEL 3', year: 2021, short: 'MODEL 3', engine: 'Elettrica · motore posteriore · una marcia', hp: 283, kg: 1611, vmax: 225,
    mass: 1686, torque: 435, rpm: 16000, idle: 100, gears: [9.0], wheelR: 0.34, wb: 2.875, tw: 0.79, len: 4.69, wid: 2.05, cg: 0.45, CdA: 0.52, mu: 1.05, brake: 19000, drive: 'rwd', lsd: 0.6, ev: 7000, paint: null, snd: ['eng-gt', 0.45] },
  ducato: { label: 'FIAT DUCATO', year: 2014, short: 'DUCATO', engine: '4 cilindri 2,3 L Multijet diesel · 6 marce · furgone', hp: 130, kg: 1950, vmax: 160,
    mass: 2025, torque: 255, rpm: 4500, idle: 800, gears: [16.5, 9.0, 5.6, 4.0, 3.2, 2.7], wheelR: 0.35, wb: 3.45, tw: 0.86, len: 5.75, wid: 2.05, cg: 0.85, CdA: 1.45, mu: 0.95, brake: 19000, drive: 'fwd', paint: null, snd: ['eng-v8', 0.9] },
  // auto da rally Rally1 (2022-2025): 1,6 turbo + motore elettrico (circa 500 CV in tutto per pochi secondi), 4x4,
  // cambio sequenziale a 5 marce corto, 1260 kg col pilota e il navigatore
  yarisr1: { label: 'TOYOTA GR YARIS RALLY1', year: 2023, short: 'GR YARIS R1', engine: '3 cilindri 1,6 L turbo + ibrido · 5 marce · 4x4 · rally', hp: 500, kg: 1260, vmax: 200,
    mass: 1340, torque: 520, rpm: 7600, idle: 1300, gears: [14.6, 10.4, 8.0, 6.3, 5.0], wheelR: 0.33, wb: 2.63, tw: 0.8, len: 4.23, wid: 1.875, cg: 0.43, CdA: 0.78, mu: 1.22, brake: 19000, drive: 'awd', paint: null, fixed: true, snd: ['eng-gt', 1.2] },
  i20r1: { label: 'HYUNDAI i20 N RALLY1', year: 2023, short: 'i20 N R1', engine: '4 cilindri 1,6 L turbo + ibrido · 5 marce · 4x4 · rally', hp: 500, kg: 1260, vmax: 200,
    mass: 1340, torque: 515, rpm: 7600, idle: 1300, gears: [14.6, 10.4, 8.0, 6.3, 5.0], wheelR: 0.33, wb: 2.6, tw: 0.8, len: 4.1, wid: 1.875, cg: 0.43, CdA: 0.78, mu: 1.22, brake: 19000, drive: 'awd', paint: null, fixed: true, snd: ['eng-gt', 1.15] },
  pumar1: { label: 'FORD PUMA RALLY1', year: 2022, short: 'PUMA R1', engine: '3 cilindri 1,6 L EcoBoost + ibrido · 5 marce · 4x4 · rally', hp: 500, kg: 1260, vmax: 200,
    mass: 1340, torque: 510, rpm: 7500, idle: 1300, gears: [14.6, 10.4, 8.0, 6.3, 5.0], wheelR: 0.33, wb: 2.59, tw: 0.8, len: 4.19, wid: 1.875, cg: 0.44, CdA: 0.8, mu: 1.22, brake: 19000, drive: 'awd', paint: null, fixed: true, snd: ['eng-gt', 1.1] },
  stratos: { label: 'LANCIA STRATOS HF (rally)', year: 1977, short: 'STRATOS', engine: 'V6 Ferrari 2,4 L · motore centrale · 5 marce', hp: 275, kg: 980, vmax: 230,
    mass: 1055, torque: 270, rpm: 8200, idle: 1000, gears: [12.4, 8.3, 6.1, 4.8, 3.93], wheelR: 0.3, wb: 2.18, tw: 0.75, len: 3.71, wid: 1.86, cg: 0.45, CdA: 0.7, mu: 1.12, brake: 16000, drive: 'rwd', lsd: 1, paint: null, fixed: true, snd: ['eng-v8', 0.6] },
  testa: { label: 'FERRARI TESTAROSSA', year: 1988, short: 'TESTAROSSA', engine: '12 cilindri boxer 4,9 L · motore centrale · 5 marce', hp: 390, kg: 1506, vmax: 290,
    mass: 1581, torque: 490, rpm: 7000, idle: 900, gears: [10.6, 6.6, 4.7, 3.6, 2.83], wheelR: 0.32, wb: 2.55, tw: 0.8, len: 4.49, wid: 2.08, cg: 0.45, CdA: 0.66, mu: 1.15, brake: 20000, drive: 'rwd', lsd: 0.8, paint: null, snd: ['eng-v8', 0.6] },
  sl300: { label: 'MERCEDES-BENZ 300 SL "ALI DI GABBIANO"', year: 1955, short: '300 SL', engine: '6 cilindri in linea 3,0 L · 4 marce', hp: 215, kg: 1295, vmax: 250,
    mass: 1370, torque: 228, rpm: 6400, idle: 850, gears: [11.3, 6.9, 4.6, 3.24], wheelR: 0.33, wb: 2.4, tw: 0.7, len: 4.52, wid: 1.79, cg: 0.5, CdA: 0.63, mu: 0.92, brake: 11000, drive: 'rwd', lsd: 0.3, paint: null, snd: ['eng-gt', 1.0] },
  // --- giro 4 ---
  mini: { label: 'MINI COOPER S', year: 2007, short: 'MINI', engine: '4 cilindri 1,6 L turbo · 6 marce', hp: 175, kg: 1150, vmax: 225,
    mass: 1225, torque: 240, rpm: 6800, idle: 850, gears: [17.2, 9.4, 6.7, 4.8, 3.86, 3.15], wheelR: 0.29, wb: 2.467, tw: 0.74, len: 3.7, wid: 1.88, cg: 0.5, CdA: 0.66, mu: 1.05, brake: 15000, drive: 'fwd', paint: null, fixed: true, snd: ['eng-gt', 1.15] },
  civic: { label: 'HONDA CIVIC TYPE R (EK9)', year: 2000, short: 'CIVIC R', engine: '4 cilindri 1,6 L VTEC · 5 marce · 9.000 giri', hp: 185, kg: 1050, vmax: 225,
    mass: 1125, torque: 178, rpm: 9000, idle: 900, gears: [14.0, 8.8, 6.2, 4.9, 4.13], wheelR: 0.29, wb: 2.62, tw: 0.74, len: 4.16, wid: 1.96, cg: 0.5, CdA: 0.64, mu: 1.06, brake: 15000, drive: 'fwd', paint: null, snd: ['eng-gt', 0.95] },
  corolla: { label: 'TOYOTA COROLLA', year: 2014, short: 'COROLLA', engine: '4 cilindri 1,3 L · 6 marce', hp: 99, kg: 1200, vmax: 175,
    mass: 1275, torque: 148, rpm: 6200, idle: 800, gears: [16.0, 8.7, 5.9, 4.5, 3.7, 3.1], wheelR: 0.31, wb: 2.6, tw: 0.76, len: 4.44, wid: 2.08, cg: 0.54, CdA: 0.66, mu: 1.0, brake: 13000, drive: 'fwd', paint: null, snd: ['eng-gt', 1.25] },
  jeep: { label: 'JEEP WRANGLER RUBICON', year: 2007, short: 'WRANGLER', engine: 'V6 3,8 L · 6 marce · 4x4', hp: 202, kg: 1900, vmax: 175,
    mass: 1975, torque: 321, rpm: 5800, idle: 750, gears: [16.5, 9.5, 6.2, 4.6, 3.6, 2.9], wheelR: 0.38, wb: 2.42, tw: 0.8, len: 4.23, wid: 1.94, cg: 0.8, CdA: 1.3, mu: 0.95, brake: 18000, drive: 'awd', paint: null, snd: ['eng-v8', 0.75] },
  megane: { label: 'RENAULT MÉGANE R.S. 250', year: 2010, short: 'MÉGANE RS', engine: '4 cilindri 2,0 L turbo · 6 marce', hp: 250, kg: 1387, vmax: 250,
    mass: 1462, torque: 340, rpm: 6800, idle: 850, gears: [16.0, 9.2, 6.4, 4.8, 3.8, 3.05], wheelR: 0.32, wb: 2.64, tw: 0.78, len: 4.31, wid: 2.08, cg: 0.5, CdA: 0.68, mu: 1.1, brake: 18000, drive: 'fwd', paint: null, snd: ['eng-gt', 1.1] },
  miura: { label: 'LAMBORGHINI MIURA P400', year: 1968, short: 'MIURA', engine: 'V12 3,9 L · motore centrale · 5 marce', hp: 350, kg: 1125, vmax: 280,
    mass: 1200, torque: 245, rpm: 7700, idle: 900, gears: [11.4, 7.4, 5.4, 4.2, 3.2], wheelR: 0.31, wb: 2.5, tw: 0.72, len: 4.36, wid: 1.76, cg: 0.45, CdA: 0.7, mu: 1.05, brake: 15000, drive: 'rwd', lsd: 0.6, paint: null, snd: ['eng-v8', 0.6] },
  gt40: { label: 'FORD GT40 MK II', year: 1966, short: 'GT40', engine: 'V8 7,0 L · motore centrale · 4 marce · Le Mans', hp: 485, kg: 1150, vmax: 330,
    mass: 1225, torque: 640, rpm: 6800, idle: 900, gears: [7.2, 4.6, 3.3, 2.45], wheelR: 0.33, wb: 2.42, tw: 0.76, len: 4.31, wid: 1.86, cg: 0.42, CdA: 0.6, mu: 1.25, brake: 19000, drive: 'rwd', lsd: 1, paint: null, snd: ['eng-v8', 0.68] },
  f50: { label: 'FERRARI F50', year: 1995, short: 'F50', engine: 'V12 4,7 L · motore centrale · 6 marce', hp: 520, kg: 1230, vmax: 325,
    mass: 1305, torque: 471, rpm: 8800, idle: 1000, gears: [12.0, 8.1, 6.1, 4.8, 3.9, 3.25], wheelR: 0.33, wb: 2.58, tw: 0.8, len: 4.48, wid: 1.99, cg: 0.42, CdA: 0.7, mu: 1.22, brake: 17500, drive: 'rwd', lsd: 0.5, paint: 0xc8070d, snd: ['eng-v8', 0.55] },
  // --- giro 5 ---
  ypsilon: { label: 'LANCIA Y', year: 2000, short: 'Y', engine: '4 cilindri 1,2 L 16V · 5 marce', hp: 86, kg: 930, vmax: 180,
    mass: 1005, torque: 113, rpm: 6500, idle: 800, gears: [15.58, 8.61, 5.9, 4.46, 3.67], wheelR: 0.28, wb: 2.38, tw: 0.72, len: 3.74, wid: 1.85, cg: 0.52, CdA: 0.62, mu: 1.0, brake: 12500, drive: 'fwd', paint: null, fixed: true, snd: ['eng-gt', 1.3] },
  prius: { label: 'TOYOTA PRIUS', year: 2012, short: 'PRIUS', engine: 'Ibrida 1,8 L + motore elettrico · cambio e-CVT', hp: 136, kg: 1380, vmax: 180,
    mass: 1455, torque: 300, rpm: 12000, idle: 800, gears: [7.49], wheelR: 0.31, wb: 2.7, tw: 0.76, len: 4.48, wid: 2.0, cg: 0.5, CdA: 0.55, mu: 0.98, brake: 18000, drive: 'fwd', ev: 4500, paint: null, snd: ['eng-gt', 0.5] },
  e30: { label: 'BMW M3 (E30)', year: 1987, short: 'M3 E30', engine: '4 cilindri 2,3 L 16V · 5 marce', hp: 200, kg: 1200, vmax: 235,
    mass: 1275, torque: 240, rpm: 7250, idle: 900, gears: [12.48, 8.05, 5.94, 4.23, 3.35], wheelR: 0.3, wb: 2.562, tw: 0.72, len: 4.36, wid: 1.85, cg: 0.48, CdA: 0.62, mu: 1.1, brake: 16000, drive: 'rwd', lsd: 0.75, paint: null, snd: ['eng-gt', 1.05] },
  evo6: { label: 'MITSUBISHI LANCER EVOLUTION VI', year: 1999, short: 'EVO VI', engine: '4 cilindri 2,0 L turbo · 5 marce · integrale', hp: 280, kg: 1360, vmax: 250,
    mass: 1435, torque: 373, rpm: 7000, idle: 850, gears: [11.51, 8.06, 5.82, 4.26, 3.15], wheelR: 0.31, wb: 2.51, tw: 0.75, len: 4.35, wid: 1.95, cg: 0.5, CdA: 0.66, mu: 1.15, brake: 18000, drive: 'awd', paint: null, fixed: true, snd: ['eng-gt', 1.0] },
  rx7: { label: 'MAZDA RX-7 (FD)', year: 1992, short: 'RX-7', engine: 'Rotativo biturbo 1,3 L · 5 marce', hp: 255, kg: 1260, vmax: 250,
    mass: 1335, torque: 294, rpm: 7500, idle: 900, gears: [16.29, 9.46, 6.51, 4.68, 3.37], wheelR: 0.31, wb: 2.425, tw: 0.74, len: 4.28, wid: 1.94, cg: 0.46, CdA: 0.6, mu: 1.12, brake: 16500, drive: 'rwd', lsd: 0.7, paint: null, snd: ['eng-gt', 0.9] },
  zonda: { label: 'PAGANI ZONDA F', year: 2005, short: 'ZONDA F', engine: 'V12 AMG 7,3 L · motore centrale · 6 marce', hp: 602, kg: 1230, vmax: 345,
    mass: 1305, torque: 760, rpm: 7500, idle: 950, gears: [9.48, 6.37, 4.84, 3.86, 3.17, 2.68], wheelR: 0.34, wb: 2.73, tw: 0.81, len: 4.43, wid: 2.05, cg: 0.42, CdA: 0.72, ClA: 1.5, mu: 1.25, brake: 16500, drive: 'rwd', lsd: 0.6, paint: null, fixed: true, snd: ['eng-v8', 0.55] },
  evoque: { label: 'RANGE ROVER EVOQUE', year: 2012, short: 'EVOQUE', engine: '4 cilindri 2,0 L turbo · 6 marce · 4x4 · SUV', hp: 240, kg: 1640, vmax: 217,
    mass: 1715, torque: 340, rpm: 6200, idle: 800, gears: [22.42, 12.81, 8.43, 6.27, 4.65, 3.73], wheelR: 0.36, wb: 2.66, tw: 0.8, len: 4.36, wid: 2.1, cg: 0.62, CdA: 0.8, mu: 1.0, brake: 21500, drive: 'awd', paint: null, fixed: true, snd: ['eng-gt', 1.15] },
  duster: { label: 'DACIA DUSTER', year: 2011, short: 'DUSTER', engine: '4 cilindri 1,6 L · 5 marce · SUV', hp: 105, kg: 1180, vmax: 167,
    mass: 1255, torque: 148, rpm: 6000, idle: 800, gears: [21.73, 11.94, 7.69, 5.65, 4.43], wheelR: 0.34, wb: 2.67, tw: 0.78, len: 4.31, wid: 2.0, cg: 0.62, CdA: 0.85, mu: 0.98, brake: 15500, drive: 'fwd', paint: null, snd: ['eng-gt', 1.25] },
  enzo: { label: 'FERRARI ENZO', year: 2002, short: 'ENZO', engine: 'V12 6,0 L · motore centrale · 6 marce', hp: 660, kg: 1365, vmax: 350,
    mass: 1440, torque: 657, rpm: 8200, idle: 1000, gears: [10.58, 7.32, 5.47, 4.3, 3.46, 2.89], wheelR: 0.34, wb: 2.65, tw: 0.82, len: 4.7, wid: 2.04, cg: 0.42, CdA: 0.72, ClA: 1.75, mu: 1.25, brake: 18000, drive: 'rwd', lsd: 0.3, paint: null, fixed: true, snd: ['eng-v8', 0.5] },
  mcf1: { label: 'McLAREN F1', year: 1993, short: 'F1', engine: 'V12 BMW 6,1 L · motore centrale · 6 marce · guida centrale', hp: 627, kg: 1140, vmax: 386,
    mass: 1215, torque: 650, rpm: 7500, idle: 950, gears: [8.07, 5.47, 4.27, 3.47, 2.9, 2.32], wheelR: 0.33, wb: 2.718, tw: 0.78, len: 4.29, wid: 2.0, cg: 0.42, CdA: 0.6, mu: 1.2, brake: 15000, drive: 'rwd', lsd: 0.3, paint: null, snd: ['eng-v8', 0.55] },
  // --- giro 6 ---
  z432: { label: 'NISSAN FAIRLADY Z 432', year: 1969, short: 'Z 432', engine: '6 cilindri 2,0 L 24V · 5 marce', hp: 160, kg: 1040, vmax: 210,
    mass: 1115, torque: 177, rpm: 7600, idle: 900, gears: [13.24, 8.66, 5.96, 4.56, 3.94], wheelR: 0.3, wb: 2.305, tw: 0.68, len: 4.12, wid: 1.8, cg: 0.48, CdA: 0.62, mu: 1.0, brake: 14000, drive: 'rwd', lsd: 0.6, paint: null, fixed: true, snd: ['eng-gt', 0.95] },
  bmwm1: { label: 'BMW M1', year: 1980, short: 'M1', engine: '6 cilindri 3,5 L 24V · motore centrale · 5 marce', hp: 277, kg: 1300, vmax: 262,
    mass: 1375, torque: 330, rpm: 6900, idle: 900, gears: [10.17, 6.77, 4.79, 3.56, 2.96], wheelR: 0.31, wb: 2.56, tw: 0.78, len: 4.36, wid: 2.0, cg: 0.44, CdA: 0.62, mu: 1.1, brake: 17000, drive: 'rwd', lsd: 0.4, paint: null, fixed: true, snd: ['eng-gt', 0.95] },
  camaro: { label: 'CHEVROLET CAMARO SS', year: 1967, short: 'CAMARO', engine: 'V8 5,7 L · 4 marce', hp: 295, kg: 1550, vmax: 200,
    mass: 1625, torque: 515, rpm: 5200, idle: 750, gears: [7.84, 5.85, 4.54, 3.11], wheelR: 0.33, wb: 2.74, tw: 0.76, len: 4.72, wid: 2.0, cg: 0.52, CdA: 0.75, mu: 0.95, brake: 20500, drive: 'rwd', lsd: 0.3, paint: null, fixed: true, snd: ['eng-v8', 0.7] },
  hakosuka: { label: 'NISSAN SKYLINE 2000 GT-R', year: 1971, short: 'GT-R C10', engine: '6 cilindri 2,0 L 24V · 5 marce', hp: 160, kg: 1100, vmax: 200,
    mass: 1175, torque: 177, rpm: 7600, idle: 900, gears: [14.34, 9.01, 6.36, 4.85, 4.13], wheelR: 0.3, wb: 2.57, tw: 0.7, len: 4.4, wid: 1.85, cg: 0.5, CdA: 0.66, mu: 1.0, brake: 14500, drive: 'rwd', lsd: 0.6, paint: null, fixed: true, snd: ['eng-gt', 0.95] },
  diablo2: { label: 'LAMBORGHINI DIABLO SV', year: 1995, short: 'DIABLO', engine: 'V12 5,7 L · motore centrale · 5 marce', hp: 510, kg: 1530, vmax: 320,
    mass: 1605, torque: 580, rpm: 7100, idle: 900, gears: [8.64, 5.68, 4.19, 3.29, 2.65], wheelR: 0.33, wb: 2.65, tw: 0.8, len: 4.47, wid: 2.04, cg: 0.42, CdA: 0.68, mu: 1.2, brake: 20000, drive: 'rwd', lsd: 0.3, paint: null, fixed: true, snd: ['eng-v8', 0.55] },
  m5f90: { label: 'BMW M5 (F90)', year: 2018, short: 'M5', engine: 'V8 4,4 L biturbo · 8 marce · integrale', hp: 600, kg: 1855, vmax: 305,
    mass: 1930, torque: 750, rpm: 7000, idle: 900, gears: [22.75, 14.56, 9.74, 7.83, 5.96, 4.55, 3.73, 2.91], wheelR: 0.35, wb: 2.982, tw: 0.8, len: 4.97, wid: 2.1, cg: 0.48, CdA: 0.7, mu: 1.2, brake: 24000, drive: 'awd', paint: null, fixed: true, snd: ['eng-v8', 0.62] },
  m720s: { label: 'McLAREN 720S', year: 2017, short: '720S', engine: 'V8 4,0 L biturbo · motore centrale · 7 marce', hp: 720, kg: 1283, vmax: 341,
    mass: 1358, torque: 770, rpm: 8000, idle: 900, gears: [16.68, 10.94, 8.0, 6.2, 4.86, 3.81, 2.89], wheelR: 0.34, wb: 2.67, tw: 0.83, len: 4.54, wid: 2.16, cg: 0.4, CdA: 0.66, mu: 1.42, brake: 17000, drive: 'rwd', lsd: 0.1, paint: null, fixed: true, snd: ['eng-v8', 0.62] },
  quattro: { label: 'AUDI QUATTRO', year: 1982, short: 'QUATTRO', engine: '5 cilindri 2,1 L turbo · 5 marce · integrale', hp: 200, kg: 1290, vmax: 222,
    mass: 1365, torque: 285, rpm: 6500, idle: 900, gears: [15.19, 8.98, 6.16, 4.51, 3.29], wheelR: 0.31, wb: 2.524, tw: 0.74, len: 4.4, wid: 1.9, cg: 0.5, CdA: 0.68, mu: 1.05, brake: 17000, drive: 'awd', paint: null, fixed: true, snd: ['eng-gt', 1.05] },
  m190e: { label: 'MERCEDES 190 E 2.5-16 EVOLUTION II', year: 1990, short: '190E EVO II', engine: '4 cilindri 2,5 L 16V · 5 marce', hp: 235, kg: 1340, vmax: 250,
    mass: 1415, torque: 245, rpm: 7700, idle: 900, gears: [16.7, 9.43, 5.97, 4.33, 3.46], wheelR: 0.31, wb: 2.665, tw: 0.74, len: 4.49, wid: 1.9, cg: 0.48, CdA: 0.62, mu: 1.12, brake: 17500, drive: 'rwd', lsd: 0.5, paint: null, fixed: true, snd: ['eng-gt', 1.05] },
  townace: { label: 'TOYOTA TOWNACE GL', year: 2005, short: 'TOWNACE', engine: '4 cilindri 1,8 L · 5 marce · furgone', hp: 85, kg: 1250, vmax: 150,
    mass: 1325, torque: 147, rpm: 5200, idle: 750, gears: [19.34, 10.46, 6.46, 4.49, 3.77], wheelR: 0.3, wb: 2.65, tw: 0.72, len: 4.2, wid: 1.85, cg: 0.7, CdA: 1.15, mu: 0.92, brake: 16500, drive: 'rwd', paint: null, fixed: true, snd: ['eng-gt', 1.2] },
  gt500: { label: 'SHELBY GT500', year: 1967, short: 'GT500', engine: 'V8 7,0 L · 4 marce', hp: 355, kg: 1500, vmax: 220,
    mass: 1575, torque: 570, rpm: 5400, idle: 750, gears: [6.81, 4.96, 3.79, 2.94], wheelR: 0.33, wb: 2.74, tw: 0.76, len: 4.72, wid: 1.95, cg: 0.52, CdA: 0.72, mu: 0.98, brake: 19500, drive: 'rwd', lsd: 0.4, paint: null, fixed: true, snd: ['eng-v8', 0.7] },
  gto250: { label: 'FERRARI 250 GTO', year: 1962, short: '250 GTO', engine: 'V12 3,0 L · 5 marce', hp: 300, kg: 880, vmax: 280,
    mass: 955, torque: 294, rpm: 7500, idle: 900, gears: [8.7, 6.15, 4.6, 3.64, 3.11], wheelR: 0.32, wb: 2.4, tw: 0.7, len: 4.32, wid: 1.8, cg: 0.45, CdA: 0.6, mu: 1.0, brake: 12000, drive: 'rwd', lsd: 0.5, paint: null, fixed: true, snd: ['eng-v8', 0.55] },
  cobra: { label: 'SHELBY COBRA 427', year: 1966, short: 'COBRA', engine: 'V8 7,0 L · 4 marce', hp: 425, kg: 1068, vmax: 260,
    mass: 1143, torque: 651, rpm: 6000, idle: 900, gears: [6.21, 4.52, 3.45, 2.68], wheelR: 0.32, wb: 2.29, tw: 0.74, len: 3.96, wid: 1.85, cg: 0.45, CdA: 0.7, mu: 1.0, brake: 14500, drive: 'rwd', lsd: 0.3, paint: null, fixed: true, snd: ['eng-v8', 0.7] },
  chall: { label: 'DODGE CHALLENGER R/T', year: 1971, short: 'CHALLENGER', engine: 'V8 6,3 L · 4 marce', hp: 300, kg: 1600, vmax: 210,
    mass: 1675, torque: 556, rpm: 5200, idle: 750, gears: [7.54, 5.4, 4.09, 3.05], wheelR: 0.34, wb: 2.79, tw: 0.78, len: 4.86, wid: 2.05, cg: 0.52, CdA: 0.76, mu: 0.95, brake: 21000, drive: 'rwd', lsd: 0.3, paint: null, fixed: true, snd: ['eng-v8', 0.7] },
  isetta: { label: 'BMW ISETTA 300', year: 1956, short: 'ISETTA', engine: '1 cilindro 0,3 L · 4 marce', hp: 13, kg: 360, vmax: 85,
    mass: 435, torque: 18, rpm: 5200, idle: 750, gears: [24.39, 13.86, 8.87, 5.54], wheelR: 0.25, wb: 1.5, tw: 0.6, len: 2.29, wid: 1.45, cg: 0.55, CdA: 0.6, mu: 0.85, brake: 5500, drive: 'rwd', paint: null, fixed: true, snd: ['eng-gt', 1.45] },
  s22b: { label: 'SUBARU IMPREZA 22B STI', year: 1998, short: '22B', engine: 'Boxer 4 cilindri 2,2 L turbo · 5 marce · integrale', hp: 280, kg: 1270, vmax: 248,
    mass: 1345, torque: 363, rpm: 7000, idle: 900, gears: [11.85, 7.93, 5.94, 4.43, 3.17], wheelR: 0.31, wb: 2.52, tw: 0.76, len: 4.37, wid: 1.95, cg: 0.48, CdA: 0.66, mu: 1.15, brake: 17000, drive: 'awd', paint: null, snd: ['eng-gt', 1.05] },
  slr: { label: 'MERCEDES SLR McLAREN 722', year: 2006, short: 'SLR 722', engine: 'V8 5,4 L compressore · 5 marce', hp: 650, kg: 1724, vmax: 337,
    mass: 1799, torque: 820, rpm: 6500, idle: 900, gears: [10.28, 6.27, 4.04, 2.86, 2.38], wheelR: 0.34, wb: 2.7, tw: 0.82, len: 4.66, wid: 2.1, cg: 0.42, CdA: 0.7, mu: 1.2, brake: 22500, drive: 'rwd', lsd: 0.1, paint: null, fixed: true, snd: ['eng-v8', 0.62] },
  nsx: { label: 'HONDA NSX-R', year: 2002, short: 'NSX-R', engine: 'V6 3,2 L VTEC · motore centrale · 6 marce', hp: 280, kg: 1270, vmax: 270,
    mass: 1345, torque: 304, rpm: 8000, idle: 900, gears: [13.03, 8.32, 6.07, 4.92, 4.12, 3.44], wheelR: 0.32, wb: 2.53, tw: 0.76, len: 4.43, wid: 1.95, cg: 0.42, CdA: 0.62, mu: 1.15, brake: 17000, drive: 'rwd', lsd: 0.5, paint: null, fixed: true, snd: ['eng-gt', 0.95] },
  p918: { label: 'PORSCHE 918 SPYDER', year: 2015, short: '918', engine: 'V8 4,6 L ibrida · motore centrale · 7 marce · integrale', hp: 887, kg: 1674, vmax: 345,
    mass: 1749, torque: 1280, rpm: 9000, idle: 900, gears: [18.23, 10.95, 7.78, 6.01, 4.89, 4.1, 3.31], wheelR: 0.35, wb: 2.73, tw: 0.84, len: 4.64, wid: 2.15, cg: 0.4, CdA: 0.68, mu: 1.3, brake: 22000, drive: 'awd', paint: null, fixed: true, snd: ['eng-v8', 0.62] },
  charger: { label: 'DODGE CHARGER R/T', year: 1969, short: 'CHARGER', engine: 'V8 7,2 L · 4 marce', hp: 375, kg: 1700, vmax: 220,
    mass: 1775, torque: 597, rpm: 5000, idle: 750, gears: [6.16, 4.59, 3.59, 2.8], wheelR: 0.34, wb: 2.97, tw: 0.78, len: 5.28, wid: 2.05, cg: 0.52, CdA: 0.8, mu: 0.95, brake: 22000, drive: 'rwd', lsd: 0.3, paint: null, fixed: true, snd: ['eng-v8', 0.7] },
  golf1: { label: 'VOLKSWAGEN GOLF GTI MK1', year: 1976, short: 'GOLF MK1', engine: '4 cilindri 1,6 L · 4 marce', hp: 110, kg: 810, vmax: 182,
    mass: 885, torque: 137, rpm: 6100, idle: 900, gears: [11.39, 7.0, 4.76, 3.4], wheelR: 0.28, wb: 2.4, tw: 0.7, len: 3.71, wid: 1.75, cg: 0.5, CdA: 0.6, mu: 1.0, brake: 11000, drive: 'fwd', paint: null, snd: ['eng-gt', 1.2] },
  beetle: { label: 'VOLKSWAGEN MAGGIOLINO', year: 1968, short: 'MAGGIOLINO', engine: 'Boxer 4 cilindri 1,5 L · motore posteriore · 4 marce', hp: 53, kg: 840, vmax: 125,
    mass: 915, torque: 106, rpm: 4200, idle: 750, gears: [14.93, 8.09, 4.95, 3.65], wheelR: 0.3, wb: 2.4, tw: 0.66, len: 4.08, wid: 1.7, cg: 0.52, CdA: 0.72, mu: 0.92, brake: 11500, drive: 'rwd', paint: null, snd: ['eng-gt', 1.2] },
  express: { label: 'CHEVROLET EXPRESS VAN', year: 2003, short: 'EXPRESS', engine: 'V8 5,3 L · 4 marce · furgone', hp: 285, kg: 2500, vmax: 170,
    mass: 2575, torque: 441, rpm: 5200, idle: 750, gears: [18.42, 9.81, 6.02, 4.21], wheelR: 0.38, wb: 3.43, tw: 0.86, len: 5.69, wid: 2.1, cg: 0.85, CdA: 1.6, mu: 0.92, brake: 32000, drive: 'rwd', paint: null, snd: ['eng-v8', 0.7] },
  golf2: { label: 'VOLKSWAGEN GOLF GTI MK2', year: 1987, short: 'GOLF MK2', engine: '4 cilindri 1,8 L 16V · 5 marce', hp: 139, kg: 960, vmax: 208,
    mass: 1035, torque: 168, rpm: 6500, idle: 900, gears: [12.45, 7.65, 5.2, 4.08, 3.29], wheelR: 0.29, wb: 2.475, tw: 0.72, len: 3.99, wid: 1.85, cg: 0.5, CdA: 0.64, mu: 1.02, brake: 13000, drive: 'fwd', paint: null, snd: ['eng-gt', 1.2] },
  e320: { label: 'MERCEDES E 320 4MATIC (W210)', year: 2001, short: 'E 320', engine: 'V6 3,2 L · 5 marce · integrale', hp: 224, kg: 1650, vmax: 235,
    mass: 1725, torque: 315, rpm: 6000, idle: 900, gears: [12.81, 7.81, 5.03, 3.57, 2.96], wheelR: 0.32, wb: 2.833, tw: 0.76, len: 4.82, wid: 2.0, cg: 0.52, CdA: 0.65, mu: 1.0, brake: 21500, drive: 'awd', paint: null, snd: ['eng-gt', 0.95] },
  gtv6: { label: 'ALFA ROMEO GTV6', year: 1986, short: 'GTV6', engine: 'V6 2,5 L Busso · 5 marce', hp: 160, kg: 1210, vmax: 205,
    mass: 1285, torque: 213, rpm: 6300, idle: 900, gears: [14.09, 7.89, 5.48, 4.15, 3.34], wheelR: 0.3, wb: 2.4, tw: 0.7, len: 4.26, wid: 1.85, cg: 0.5, CdA: 0.66, mu: 1.02, brake: 16000, drive: 'rwd', lsd: 0.4, paint: null, snd: ['eng-gt', 0.95] },
  // --- giro 7 ---
  polo11: { label: 'VOLKSWAGEN POLO GTI', year: 2011, short: 'POLO GTI', engine: '4 cilindri 1,4 L TSI · 7 marce DSG', hp: 180, kg: 1184, vmax: 229,
    mass: 1259, torque: 250, rpm: 6200, idle: 900, gears: [17.65, 10.62, 7.16, 5.24, 4.31, 3.6, 3.04], wheelR: 0.31, wb: 2.47, tw: 0.74, len: 3.98, wid: 1.9, cg: 0.5, CdA: 0.62, mu: 1.05, brake: 15500, drive: 'fwd', paint: null, snd: ['eng-gt', 1.05] },
  a4: { label: 'AUDI A4 3.2 FSI QUATTRO', year: 2005, short: 'A4', engine: 'V6 3,2 L · 6 marce · integrale', hp: 255, kg: 1595, vmax: 250,
    mass: 1670, torque: 330, rpm: 6800, idle: 900, gears: [16.54, 9.24, 6.18, 4.64, 3.79, 3.16], wheelR: 0.32, wb: 2.65, tw: 0.76, len: 4.59, wid: 1.95, cg: 0.5, CdA: 0.62, mu: 1.05, brake: 21000, drive: 'awd', paint: null, snd: ['eng-gt', 0.95] },
  bravo: { label: 'FIAT BRAVO', year: 2011, short: 'BRAVO', engine: '4 cilindri 1,4 L T-Jet · 6 marce', hp: 120, kg: 1310, vmax: 197,
    mass: 1385, torque: 206, rpm: 6000, idle: 900, gears: [18.08, 9.99, 6.85, 5.18, 4.12, 3.42], wheelR: 0.31, wb: 2.6, tw: 0.76, len: 4.34, wid: 1.95, cg: 0.52, CdA: 0.66, mu: 1.0, brake: 17500, drive: 'fwd', paint: null, snd: ['eng-gt', 1.2] },
  vwup: { label: 'VOLKSWAGEN UP!', year: 2013, short: 'UP!', engine: '3 cilindri 1,0 L · 5 marce', hp: 60, kg: 854, vmax: 160,
    mass: 929, torque: 95, rpm: 6000, idle: 900, gears: [18.23, 9.82, 6.41, 4.91, 3.81], wheelR: 0.28, wb: 2.42, tw: 0.71, len: 3.54, wid: 1.8, cg: 0.52, CdA: 0.62, mu: 0.98, brake: 11500, drive: 'fwd', paint: null, snd: ['eng-gt', 1.2] },
  twingo: { label: 'RENAULT TWINGO', year: 1993, short: 'TWINGO', engine: '4 cilindri 1,2 L · 5 marce', hp: 55, kg: 790, vmax: 150,
    mass: 865, torque: 90, rpm: 5300, idle: 750, gears: [17.6, 9.67, 6.23, 4.58, 3.59], wheelR: 0.28, wb: 2.35, tw: 0.7, len: 3.43, wid: 1.75, cg: 0.54, CdA: 0.66, mu: 0.95, brake: 11000, drive: 'fwd', paint: null, snd: ['eng-gt', 1.2] },
  p3008: { label: 'PEUGEOT 3008', year: 2017, short: '3008', engine: '4 cilindri 1,6 L THP · 6 marce · SUV', hp: 165, kg: 1370, vmax: 206,
    mass: 1445, torque: 240, rpm: 6000, idle: 900, gears: [19.08, 11.19, 7.32, 5.43, 4.35, 3.59], wheelR: 0.34, wb: 2.675, tw: 0.78, len: 4.45, wid: 2.1, cg: 0.6, CdA: 0.78, mu: 1.0, brake: 18000, drive: 'fwd', paint: null, snd: ['eng-gt', 1.2] },
  c15: { label: 'CITROËN C15', year: 1984, short: 'C15', engine: '4 cilindri 1,8 L diesel · 5 marce · furgone', hp: 60, kg: 900, vmax: 140,
    mass: 975, torque: 110, rpm: 4600, idle: 750, gears: [15.04, 8.54, 5.82, 4.41, 3.45], wheelR: 0.29, wb: 2.6, tw: 0.7, len: 4.07, wid: 1.75, cg: 0.65, CdA: 0.95, mu: 0.92, brake: 12000, drive: 'fwd', paint: null, fixed: true, snd: ['eng-gt', 1.2] },
  smart: { label: 'SMART FORTWO', year: 2010, short: 'FORTWO', engine: '3 cilindri 1,0 L · motore posteriore · 5 marce', hp: 71, kg: 750, vmax: 145,
    mass: 825, torque: 92, rpm: 5800, idle: 750, gears: [17.87, 10.38, 6.77, 4.96, 4.06], wheelR: 0.28, wb: 1.867, tw: 0.68, len: 2.7, wid: 1.7, cg: 0.6, CdA: 0.68, mu: 0.95, brake: 10500, drive: 'rwd', paint: null, snd: ['eng-gt', 1.45] },
  a33: { label: 'ALFA ROMEO 33 STRADALE', year: 1968, short: '33 STRADALE', engine: 'V8 2,0 L · motore centrale · 6 marce', hp: 230, kg: 700, vmax: 260,
    mass: 775, torque: 206, rpm: 8800, idle: 900, gears: [10.87, 7.91, 6.02, 4.89, 4.18, 3.68], wheelR: 0.3, wb: 2.35, tw: 0.7, len: 3.97, wid: 1.8, cg: 0.4, CdA: 0.55, mu: 1.05, brake: 9500, drive: 'rwd', lsd: 0.4, paint: null, snd: ['eng-v8', 0.7] },
  esprit: { label: 'LOTUS ESPRIT V8', year: 2002, short: 'ESPRIT', engine: 'V8 3,5 L biturbo · motore centrale · 5 marce', hp: 350, kg: 1380, vmax: 282,
    mass: 1455, torque: 400, rpm: 6500, idle: 900, gears: [10.56, 6.31, 4.28, 3.32, 2.67], wheelR: 0.32, wb: 2.42, tw: 0.76, len: 4.37, wid: 2.0, cg: 0.44, CdA: 0.64, mu: 1.15, brake: 18000, drive: 'rwd', lsd: 0.3, paint: null, snd: ['eng-v8', 0.7] },
  spider: { label: 'ALFA ROMEO SPIDER QUADRIFOGLIO', year: 1986, short: 'SPIDER', engine: '4 cilindri 2,0 L bialbero · 5 marce', hp: 128, kg: 1110, vmax: 190,
    mass: 1185, torque: 167, rpm: 5800, idle: 750, gears: [13.87, 8.36, 5.67, 4.2, 3.32], wheelR: 0.3, wb: 2.25, tw: 0.68, len: 4.25, wid: 1.8, cg: 0.48, CdA: 0.68, mu: 0.98, brake: 15000, drive: 'rwd', lsd: 0.3, paint: null, snd: ['eng-gt', 1.05] },
  montreal: { label: 'ALFA ROMEO MONTREAL', year: 1970, short: 'MONTREAL', engine: 'V8 2,6 L · 5 marce', hp: 200, kg: 1270, vmax: 220,
    mass: 1345, torque: 235, rpm: 6500, idle: 900, gears: [11.56, 8.36, 6.01, 4.2, 3.32], wheelR: 0.31, wb: 2.35, tw: 0.7, len: 4.22, wid: 1.85, cg: 0.48, CdA: 0.64, mu: 1.0, brake: 17000, drive: 'rwd', lsd: 0.4, paint: null, snd: ['eng-v8', 0.7] },
  db5: { label: 'ASTON MARTIN DB5', year: 1964, short: 'DB5', engine: '6 cilindri 4,0 L · 5 marce', hp: 282, kg: 1500, vmax: 233,
    mass: 1575, torque: 390, rpm: 5500, idle: 750, gears: [9.93, 6.29, 4.22, 3.4, 2.82], wheelR: 0.33, wb: 2.49, tw: 0.7, len: 4.57, wid: 1.85, cg: 0.5, CdA: 0.68, mu: 0.98, brake: 19500, drive: 'rwd', lsd: 0.3, paint: null, fixed: true, snd: ['eng-gt', 0.95] },
  hellcat: { label: 'DODGE CHALLENGER SRT HELLCAT', year: 2015, short: 'HELLCAT', engine: 'V8 6,2 L compressore · 6 marce', hp: 717, kg: 2000, vmax: 320,
    mass: 2075, torque: 881, rpm: 6200, idle: 900, gears: [12.81, 8.93, 6.17, 4.31, 3.06, 2.46], wheelR: 0.35, wb: 2.95, tw: 0.82, len: 5.02, wid: 2.15, cg: 0.52, CdA: 0.75, mu: 1.25, brake: 26000, drive: 'rwd', lsd: 0.1, paint: null, snd: ['eng-v8', 0.62] },
  p964: { label: 'PORSCHE 911 TURBO S (964)', year: 1992, short: '964 TURBO', engine: 'Boxer 6 cilindri 3,3 L turbo · motore posteriore · 5 marce', hp: 381, kg: 1290, vmax: 290,
    mass: 1365, torque: 490, rpm: 6000, idle: 900, gears: [9.95, 5.65, 4.01, 3.06, 2.4], wheelR: 0.32, wb: 2.272, tw: 0.74, len: 4.25, wid: 1.95, cg: 0.46, CdA: 0.66, mu: 1.15, brake: 17000, drive: 'rwd', lsd: 0.1, paint: null, snd: ['eng-gt', 0.95] },
  jesko: { label: 'KOENIGSEGG JESKO', year: 2020, short: 'JESKO', engine: 'V8 5,0 L biturbo · motore centrale · 9 marce', hp: 1280, kg: 1420, vmax: 380,
    mass: 1495, torque: 1500, rpm: 8500, idle: 900, gears: [11.18, 8.81, 7.27, 6.11, 5.2, 4.47, 3.83, 3.31, 2.84], wheelR: 0.35, wb: 2.7, tw: 0.86, len: 4.61, wid: 2.1, cg: 0.4, CdA: 0.75, mu: 1.75, brake: 34000, drive: 'rwd', lsd: 0.1, paint: null, fixed: true, snd: ['eng-v8', 0.62] },
  zr1: { label: 'CHEVROLET CORVETTE ZR1', year: 2019, short: 'ZR1', engine: 'V8 6,2 L compressore · 7 marce', hp: 755, kg: 1600, vmax: 340,
    mass: 1675, torque: 969, rpm: 6500, idle: 900, gears: [14.7, 10.25, 7.08, 4.95, 4.16, 2.77, 2.43], wheelR: 0.35, wb: 2.71, tw: 0.82, len: 4.49, wid: 2.1, cg: 0.42, CdA: 0.72, mu: 1.45, brake: 21000, drive: 'rwd', lsd: 0.1, paint: null, snd: ['eng-v8', 0.62] },
  roma: { label: 'FERRARI ROMA', year: 2020, short: 'ROMA', engine: 'V8 3,9 L biturbo · 8 marce', hp: 620, kg: 1570, vmax: 320,
    mass: 1645, torque: 760, rpm: 7500, idle: 900, gears: [15.34, 10.91, 8.12, 6.42, 5.13, 4.18, 3.44, 2.89], wheelR: 0.34, wb: 2.67, tw: 0.82, len: 4.66, wid: 2.1, cg: 0.44, CdA: 0.66, mu: 1.25, brake: 20500, drive: 'rwd', lsd: 0.1, paint: null, snd: ['eng-v8', 0.62] },
  eldorado: { label: 'CADILLAC ELDORADO BIARRITZ', year: 1959, short: 'ELDORADO', engine: 'V8 6,4 L · cambio automatico a 3 marce', hp: 345, kg: 2300, vmax: 190,
    mass: 2375, torque: 590, rpm: 4800, idle: 750, gears: [8.47, 5.08, 3.39], wheelR: 0.37, wb: 3.302, tw: 0.82, len: 5.72, wid: 2.05, cg: 0.6, CdA: 1.0, mu: 0.85, brake: 29500, drive: 'rwd', paint: null, fixed: true, snd: ['eng-v8', 0.7] },
  tractor: { label: 'LAMBORGHINI R6 (TRATTORE)', year: 2015, short: 'TRATTORE', engine: '6 cilindri 6,1 L diesel · 6 marce · 4x4', hp: 125, kg: 5000, vmax: 40,
    mass: 5075, torque: 520, rpm: 2300, idle: 750, gears: [112.55, 78.79, 56.28, 39.39, 27.2, 18.76], wheelR: 0.9, wb: 2.6, tw: 0.95, len: 4.4, wid: 2.4, cg: 1.2, CdA: 2.5, mu: 0.8, brake: 63500, drive: 'awd', paint: null, fixed: true, snd: ['eng-v8', 0.7] },
  cayman: { label: 'PORSCHE 718 CAYMAN GT4', year: 2020, short: 'CAYMAN GT4', engine: 'Boxer 6 cilindri 4,0 L · motore centrale · 6 marce', hp: 420, kg: 1420, vmax: 304,
    mass: 1495, torque: 420, rpm: 8000, idle: 900, gears: [13.25, 7.81, 5.65, 4.52, 3.8, 3.24], wheelR: 0.34, wb: 2.484, tw: 0.8, len: 4.46, wid: 2.0, cg: 0.42, CdA: 0.64, mu: 1.25, brake: 18500, drive: 'rwd', lsd: 0.5, paint: null, snd: ['eng-gt', 0.95] },
  owl: { label: 'ASPARK OWL', year: 2020, short: 'OWL', engine: 'Elettrica · 4 motori · una marcia', hp: 2012, kg: 1900, vmax: 400,
    mass: 1975, torque: 2000, rpm: 16000, idle: 900, gears: [5.07], wheelR: 0.35, wb: 2.75, tw: 0.86, len: 4.8, wid: 2.1, cg: 0.38, CdA: 0.7, mu: 1.65, brake: 32000, drive: 'awd', ev: 6000, paint: null, snd: ['eng-gt', 0.45] },
  // --- giro 8 ---
  panda3: { label: 'FIAT PANDA', year: 2012, short: 'PANDA', engine: '4 cilindri 1,2 L · 5 marce', hp: 69, kg: 940, vmax: 164,
    mass: 1015, torque: 102, rpm: 5500, idle: 750, gears: [14.98, 8.28, 5.67, 4.29, 3.53], wheelR: 0.29, wb: 2.3, tw: 0.7, len: 3.65, wid: 1.85, cg: 0.55, CdA: 0.66, mu: 0.98, brake: 12500, drive: 'fwd', paint: null, snd: ['eng-gt', 1.2] },
  f500n: { label: 'FIAT 500', year: 2008, short: '500', engine: '4 cilindri 1,2 L · 5 marce', hp: 69, kg: 865, vmax: 160,
    mass: 940, torque: 102, rpm: 5500, idle: 750, gears: [15.36, 8.48, 5.81, 4.4, 3.61], wheelR: 0.29, wb: 2.3, tw: 0.7, len: 3.55, wid: 1.8, cg: 0.53, CdA: 0.64, mu: 0.98, brake: 12000, drive: 'fwd', paint: null, snd: ['eng-gt', 1.2] },
  seicento: { label: 'FIAT SEICENTO', year: 1998, short: 'SEICENTO', engine: '4 cilindri 1,1 L FIRE · 5 marce', hp: 54, kg: 750, vmax: 150,
    mass: 825, torque: 88, rpm: 5500, idle: 750, gears: [15.59, 8.61, 5.9, 4.47, 3.59], wheelR: 0.27, wb: 2.2, tw: 0.67, len: 3.34, wid: 1.65, cg: 0.52, CdA: 0.62, mu: 0.95, brake: 10500, drive: 'fwd', paint: null, snd: ['eng-gt', 1.2] },
  mito: { label: 'ALFA ROMEO MITO', year: 2009, short: 'MITO', engine: '4 cilindri 1,4 L turbo · 6 marce', hp: 155, kg: 1145, vmax: 215,
    mass: 1220, torque: 230, rpm: 6200, idle: 900, gears: [16.08, 9.09, 6.23, 4.71, 3.87, 3.24], wheelR: 0.31, wb: 2.51, tw: 0.74, len: 4.06, wid: 1.9, cg: 0.5, CdA: 0.64, mu: 1.05, brake: 15000, drive: 'fwd', paint: null, snd: ['eng-gt', 1.05] },
  aygo: { label: 'TOYOTA AYGO', year: 2006, short: 'AYGO', engine: '3 cilindri 1,0 L · 5 marce', hp: 68, kg: 790, vmax: 157,
    mass: 865, torque: 93, rpm: 6000, idle: 900, gears: [16.39, 8.77, 6.05, 4.76, 3.88], wheelR: 0.28, wb: 2.34, tw: 0.7, len: 3.41, wid: 1.8, cg: 0.53, CdA: 0.62, mu: 0.97, brake: 11000, drive: 'fwd', paint: null, snd: ['eng-gt', 1.45] },
  yaris3: { label: 'TOYOTA YARIS', year: 2012, short: 'YARIS', engine: '4 cilindri 1,33 L · 6 marce', hp: 99, kg: 1050, vmax: 175,
    mass: 1125, torque: 125, rpm: 6000, idle: 900, gears: [18.08, 9.76, 6.69, 5.26, 4.49, 3.73], wheelR: 0.3, wb: 2.51, tw: 0.73, len: 3.89, wid: 1.85, cg: 0.52, CdA: 0.62, mu: 0.98, brake: 14000, drive: 'fwd', paint: null, snd: ['eng-gt', 1.2] },
  corolla18: { label: 'TOYOTA COROLLA TOURING SPORTS', year: 2019, short: 'COROLLA TS', engine: 'Ibrida 1,8 L + motore elettrico · e-CVT · station wagon', hp: 122, kg: 1370, vmax: 180,
    mass: 1445, torque: 280, rpm: 12000, idle: 900, gears: [7.73], wheelR: 0.32, wb: 2.7, tw: 0.77, len: 4.65, wid: 1.95, cg: 0.52, CdA: 0.6, mu: 1.0, brake: 18000, drive: 'fwd', ev: 4500, paint: null, snd: ['eng-gt', 0.45] },
  golf4: { label: 'VOLKSWAGEN GOLF IV TDI', year: 2000, short: 'GOLF IV', engine: '4 cilindri 1,9 L TDI · 5 marce', hp: 110, kg: 1200, vmax: 193,
    mass: 1275, torque: 235, rpm: 4500, idle: 750, gears: [13.03, 7.31, 4.69, 3.34, 2.62], wheelR: 0.31, wb: 2.51, tw: 0.74, len: 4.15, wid: 1.9, cg: 0.52, CdA: 0.66, mu: 1.0, brake: 16000, drive: 'fwd', paint: null, fixed: true, snd: ['eng-gt', 1.2] },
  p107: { label: 'PEUGEOT 107', year: 2006, short: '107', engine: '3 cilindri 1,0 L · 5 marce', hp: 68, kg: 800, vmax: 157,
    mass: 875, torque: 93, rpm: 6000, idle: 900, gears: [16.39, 8.77, 6.05, 4.76, 3.88], wheelR: 0.28, wb: 2.34, tw: 0.7, len: 3.43, wid: 1.8, cg: 0.53, CdA: 0.62, mu: 0.97, brake: 11000, drive: 'fwd', paint: null, snd: ['eng-gt', 1.45] },
  ka2: { label: 'FORD KA', year: 2009, short: 'KA', engine: '4 cilindri 1,2 L · 5 marce', hp: 69, kg: 865, vmax: 159,
    mass: 940, torque: 102, rpm: 5500, idle: 750, gears: [15.45, 8.54, 5.85, 4.43, 3.64], wheelR: 0.29, wb: 2.3, tw: 0.7, len: 3.62, wid: 1.8, cg: 0.53, CdA: 0.64, mu: 0.98, brake: 12000, drive: 'fwd', paint: null, snd: ['eng-gt', 1.2] },
  transit: { label: 'FORD TRANSIT', year: 2013, short: 'TRANSIT', engine: '4 cilindri 2,2 L TDCi · 6 marce · furgone', hp: 125, kg: 2000, vmax: 155,
    mass: 2075, torque: 350, rpm: 4200, idle: 750, gears: [26.34, 13.7, 8.13, 5.47, 4.16, 3.44], wheelR: 0.35, wb: 2.93, tw: 0.86, len: 5.0, wid: 2.1, cg: 0.85, CdA: 1.4, mu: 0.95, brake: 26000, drive: 'rwd', paint: null, snd: ['eng-v8', 0.7] },
  picanto: { label: 'KIA PICANTO', year: 2005, short: 'PICANTO', engine: '4 cilindri 1,1 L · 5 marce', hp: 65, kg: 870, vmax: 154,
    mass: 945, torque: 97, rpm: 5500, idle: 750, gears: [15.32, 8.2, 5.65, 4.44, 3.62], wheelR: 0.28, wb: 2.37, tw: 0.7, len: 3.5, wid: 1.8, cg: 0.55, CdA: 0.64, mu: 0.97, brake: 12000, drive: 'fwd', paint: null, snd: ['eng-gt', 1.2] },
  carisma: { label: 'MITSUBISHI CARISMA', year: 1999, short: 'CARISMA', engine: '4 cilindri 1,8 L GDI · 5 marce', hp: 125, kg: 1170, vmax: 200,
    mass: 1245, torque: 174, rpm: 6000, idle: 900, gears: [14.37, 7.83, 5.34, 4.13, 3.37], wheelR: 0.31, wb: 2.55, tw: 0.74, len: 4.47, wid: 1.9, cg: 0.5, CdA: 0.64, mu: 1.0, brake: 15500, drive: 'fwd', paint: null, snd: ['eng-gt', 1.2] },
  corsad: { label: 'OPEL CORSA OPC', year: 2010, short: 'CORSA OPC', engine: '4 cilindri 1,6 L turbo · 6 marce', hp: 192, kg: 1166, vmax: 225,
    mass: 1241, torque: 230, rpm: 6500, idle: 900, gears: [16.76, 9.48, 6.49, 4.91, 3.9, 3.25], wheelR: 0.31, wb: 2.51, tw: 0.74, len: 4.04, wid: 1.95, cg: 0.5, CdA: 0.64, mu: 1.08, brake: 15500, drive: 'fwd', paint: null, snd: ['eng-gt', 1.05] },
  zafira: { label: 'OPEL ZAFIRA', year: 2002, short: 'ZAFIRA', engine: '4 cilindri 1,8 L · 5 marce · monovolume', hp: 125, kg: 1390, vmax: 190,
    mass: 1465, torque: 170, rpm: 6000, idle: 900, gears: [14.87, 8.53, 5.62, 4.47, 3.55], wheelR: 0.31, wb: 2.69, tw: 0.75, len: 4.32, wid: 1.95, cg: 0.6, CdA: 0.78, mu: 0.98, brake: 18500, drive: 'fwd', paint: null, snd: ['eng-gt', 1.2] },
  p206t: { label: 'PEUGEOT 206', year: 2000, short: '206', engine: '4 cilindri 1,4 L · 5 marce', hp: 75, kg: 960, vmax: 170,
    mass: 1035, torque: 120, rpm: 5500, idle: 750, gears: [15.11, 7.99, 5.65, 4.33, 3.4], wheelR: 0.29, wb: 2.44, tw: 0.72, len: 3.84, wid: 1.85, cg: 0.52, CdA: 0.62, mu: 0.98, brake: 13000, drive: 'fwd', paint: null, snd: ['eng-gt', 1.2] },
  ptcruiser: { label: 'CHRYSLER PT CRUISER', year: 2005, short: 'PT CRUISER', engine: '4 cilindri 2,0 L · 5 marce', hp: 141, kg: 1440, vmax: 190,
    mass: 1515, torque: 188, rpm: 6000, idle: 900, gears: [15.83, 9.63, 6.56, 4.66, 3.66], wheelR: 0.32, wb: 2.62, tw: 0.74, len: 4.29, wid: 1.95, cg: 0.6, CdA: 0.8, mu: 0.97, brake: 19000, drive: 'fwd', paint: null, snd: ['eng-gt', 1.2] },
  corollah: { label: 'TOYOTA COROLLA HYBRID', year: 2023, short: 'COROLLA HYB', engine: 'Ibrida 1,8 L + motore elettrico · e-CVT', hp: 140, kg: 1380, vmax: 180,
    mass: 1455, torque: 280, rpm: 12000, idle: 900, gears: [7.73], wheelR: 0.32, wb: 2.64, tw: 0.77, len: 4.63, wid: 2.0, cg: 0.5, CdA: 0.58, mu: 1.0, brake: 18000, drive: 'fwd', ev: 4500, paint: null, snd: ['eng-gt', 0.45] },
  megane06: { label: 'RENAULT MÉGANE GRAND TOUR', year: 2006, short: 'MÉGANE SW', engine: '4 cilindri 1,5 L dCi diesel · 5 marce · station wagon', hp: 105, kg: 1300, vmax: 185,
    mass: 1375, torque: 240, rpm: 4500, idle: 750, gears: [13.42, 7.37, 4.75, 3.49, 2.73], wheelR: 0.31, wb: 2.69, tw: 0.75, len: 4.5, wid: 1.95, cg: 0.53, CdA: 0.66, mu: 0.98, brake: 17000, drive: 'fwd', paint: null, snd: ['eng-gt', 1.2] },
  bmw335t: { label: 'BMW 335D TOURING', year: 2009, short: '335D TOURING', engine: '6 cilindri 3,0 L biturbo diesel · 6 marce · station wagon', hp: 286, kg: 1700, vmax: 245,
    mass: 1775, torque: 580, rpm: 4600, idle: 750, gears: [13.57, 7.62, 4.95, 3.71, 2.83, 2.25], wheelR: 0.33, wb: 2.76, tw: 0.76, len: 4.52, wid: 2.0, cg: 0.5, CdA: 0.66, mu: 1.08, brake: 22000, drive: 'rwd', lsd: 0.3, paint: null, snd: ['eng-gt', 0.95] },
  saab93: { label: 'SAAB 9-3 TURBO X AERO', year: 2008, short: '9-3', engine: 'V6 2,8 L turbo · 6 marce · integrale', hp: 280, kg: 1690, vmax: 250,
    mass: 1765, torque: 400, rpm: 6200, idle: 900, gears: [17.29, 9.0, 6.04, 4.55, 3.58, 2.97], wheelR: 0.33, wb: 2.675, tw: 0.76, len: 4.65, wid: 2.0, cg: 0.5, CdA: 0.62, mu: 1.05, brake: 22000, drive: 'awd', paint: null, snd: ['eng-gt', 0.95] },
  bmw330: { label: 'BMW 330I (E90)', year: 2006, short: '330I', engine: '6 cilindri 3,0 L · 6 marce', hp: 258, kg: 1500, vmax: 250,
    mass: 1575, torque: 300, rpm: 7000, idle: 900, gears: [17.02, 9.69, 6.54, 4.85, 3.94, 3.35], wheelR: 0.33, wb: 2.76, tw: 0.76, len: 4.52, wid: 2.0, cg: 0.5, CdA: 0.62, mu: 1.08, brake: 19500, drive: 'rwd', lsd: 0.3, paint: null, snd: ['eng-gt', 0.95] },
  camry06: { label: 'TOYOTA CAMRY', year: 2006, short: 'CAMRY', engine: '4 cilindri 2,4 L · cambio automatico a 5 marce', hp: 158, kg: 1460, vmax: 200,
    mass: 1535, torque: 218, rpm: 6000, idle: 900, gears: [17.24, 9.63, 6.17, 4.46, 3.59], wheelR: 0.33, wb: 2.775, tw: 0.78, len: 4.81, wid: 2.05, cg: 0.52, CdA: 0.64, mu: 0.98, brake: 19000, drive: 'fwd', paint: null, snd: ['eng-gt', 1.2] },
  punto11: { label: 'FIAT PUNTO', year: 2011, short: 'PUNTO', engine: '4 cilindri 1,4 L · 5 marce', hp: 77, kg: 1050, vmax: 165,
    mass: 1125, torque: 115, rpm: 6000, idle: 900, gears: [16.81, 9.28, 6.36, 4.81, 3.95], wheelR: 0.3, wb: 2.51, tw: 0.73, len: 4.07, wid: 1.9, cg: 0.52, CdA: 0.64, mu: 0.98, brake: 14000, drive: 'fwd', paint: null, snd: ['eng-gt', 1.2] },
  newbeetle: { label: 'VOLKSWAGEN NEW BEETLE', year: 2006, short: 'NEW BEETLE', engine: '4 cilindri 1,6 L · 5 marce', hp: 102, kg: 1200, vmax: 180,
    mass: 1275, torque: 148, rpm: 5600, idle: 750, gears: [14.4, 8.82, 5.95, 4.29, 3.5], wheelR: 0.31, wb: 2.51, tw: 0.74, len: 4.13, wid: 1.9, cg: 0.54, CdA: 0.68, mu: 0.98, brake: 16000, drive: 'fwd', paint: null, snd: ['eng-gt', 1.2] },
  // --- giro 9 ---
  tucson15: { label: 'HYUNDAI TUCSON', year: 2015, short: 'TUCSON', engine: '4 cilindri 1,7 L CRDi · 6 marce · SUV', hp: 141, kg: 1540, vmax: 185,
    mass: 1615, torque: 340, rpm: 4500, idle: 750, gears: [18.62, 9.86, 6.14, 4.45, 3.63, 3.0], wheelR: 0.34, wb: 2.64, tw: 0.79, len: 4.48, wid: 2.05, cg: 0.62, CdA: 0.8, mu: 1.0, brake: 20000, drive: 'fwd', paint: null, snd: ['eng-gt', 1.2] },
  q7: { label: 'AUDI Q7', year: 2015, short: 'Q7', engine: 'V6 3,0 L TDI · 8 marce · quattro · SUV', hp: 272, kg: 2135, vmax: 234,
    mass: 2210, torque: 600, rpm: 4500, idle: 750, gears: [18.13, 12.09, 8.12, 6.43, 4.97, 3.85, 3.23, 2.58], wheelR: 0.37, wb: 3.0, tw: 0.84, len: 5.05, wid: 2.2, cg: 0.65, CdA: 0.85, mu: 1.05, brake: 27500, drive: 'awd', paint: null, snd: ['eng-gt', 0.95] },
  countryman: { label: 'MINI COUNTRYMAN', year: 2017, short: 'COUNTRYMAN', engine: '3 cilindri 1,5 L turbo · 6 marce · SUV', hp: 136, kg: 1440, vmax: 205,
    mass: 1515, torque: 220, rpm: 6000, idle: 900, gears: [21.78, 11.73, 7.34, 5.39, 4.22, 3.5], wheelR: 0.33, wb: 2.67, tw: 0.78, len: 4.3, wid: 2.0, cg: 0.6, CdA: 0.76, mu: 1.02, brake: 19000, drive: 'fwd', paint: null, snd: ['eng-gt', 1.2] },
  tt: { label: 'AUDI TT ROADSTER', year: 2015, short: 'TT ROADSTER', engine: '4 cilindri 2,0 L TFSI · 6 marce · quattro', hp: 230, kg: 1395, vmax: 250,
    mass: 1470, torque: 370, rpm: 6200, idle: 900, gears: [15.09, 8.86, 6.23, 4.66, 3.64, 2.97], wheelR: 0.33, wb: 2.47, tw: 0.78, len: 4.18, wid: 2.0, cg: 0.45, CdA: 0.66, mu: 1.12, brake: 18500, drive: 'awd', paint: null, snd: ['eng-gt', 1.05] },
  hondae: { label: 'HONDA E', year: 2020, short: 'HONDA E', engine: 'Elettrica · motore posteriore · una marcia', hp: 154, kg: 1530, vmax: 145,
    mass: 1605, torque: 315, rpm: 12000, idle: 900, gears: [9.3], wheelR: 0.31, wb: 2.53, tw: 0.76, len: 3.89, wid: 1.9, cg: 0.5, CdA: 0.64, mu: 1.0, brake: 20000, drive: 'rwd', ev: 5500, paint: null, snd: ['eng-gt', 0.45] },
  xclass: { label: 'MERCEDES CLASSE X', year: 2018, short: 'CLASSE X', engine: 'V6 3,0 L diesel · 7 marce · pick-up 4x4', hp: 258, kg: 2235, vmax: 205,
    mass: 2310, torque: 550, rpm: 4500, idle: 750, gears: [18.62, 12.16, 8.16, 5.82, 4.25, 3.49, 3.1], wheelR: 0.39, wb: 3.15, tw: 0.84, len: 5.34, wid: 2.15, cg: 0.75, CdA: 1.2, mu: 0.98, brake: 29000, drive: 'awd', paint: null, snd: ['eng-v8', 0.7] },
  fiestan: { label: 'FORD FIESTA ST', year: 2012, short: 'FIESTA ST', engine: '4 cilindri 1,6 L EcoBoost · 6 marce', hp: 182, kg: 1088, vmax: 220,
    mass: 1163, torque: 240, rpm: 6500, idle: 900, gears: [17.37, 9.55, 6.33, 4.8, 3.82, 3.21], wheelR: 0.3, wb: 2.49, tw: 0.75, len: 3.97, wid: 1.9, cg: 0.48, CdA: 0.62, mu: 1.1, brake: 14500, drive: 'fwd', paint: null, snd: ['eng-gt', 1.05] },
  kona: { label: 'HYUNDAI KONA ELECTRIC', year: 2019, short: 'KONA EV', engine: 'Elettrica · motore anteriore · una marcia', hp: 204, kg: 1685, vmax: 167,
    mass: 1760, torque: 395, rpm: 12000, idle: 900, gears: [8.6], wheelR: 0.33, wb: 2.6, tw: 0.78, len: 4.18, wid: 2.0, cg: 0.55, CdA: 0.7, mu: 1.0, brake: 22000, drive: 'fwd', ev: 5000, paint: null, snd: ['eng-gt', 0.45] },
  // Red Bull X2010 (Adrian Newey per Gran Turismo): la macchina da corsa "senza regole". 1483 CV, 545 kg, una ventola
  // che la risucchia a terra (carico anche da ferma) più l'aerodinamica: in curva più di 6 g, oltre 400 km/h
  x2010: { label: 'RED BULL X2010', year: 2010, short: 'X2010', engine: 'V6 3,0 L biturbo · 15.000 giri · ventola aspirante · 7 marce', hp: 1483, kg: 545, vmax: 450,
    mass: 620, torque: 800, rpm: 15000, idle: 4500, gears: [13.0, 9.8, 7.9, 6.6, 5.6, 4.8, 4.15], wheelR: 0.33, wb: 3.03, tw: 0.86, len: 4.6, wid: 2.2, cg: 0.25,
    CdA: 1.1, ClA: 6.5, fan: 12000, mu: 1.9, brake: 42000, drive: 'rwd', lsd: 1, paint: null, fixed: true, snd: ['eng-v8', 1.5],
    susp: { springK: 260000, damperC: 14000, arbK: [200000, 100000] } },
  // Camion da corsa (come nell'Europeo FIA ETRC e nella Formula Truck brasiliana): motrici da ~5,3 t con un diesel
  // da 12-13 litri e ~1100 CV, 5500 Nm; per regolamento la velocità è limitata a 160 km/h (qui: limitatore in
  // ottava marcia), gomme 315/70 R22.5, freni raffreddati ad acqua. Accelerano come una GT, in curva sono pesanti.
  tman: { label: 'MAN TGX · CAMION DA CORSA', year: 2012, short: 'MAN TGX', engine: 'Diesel 6 cilindri 12,4 L biturbo · ~1100 CV · 8 marce · limitatore 160 km/h · camion da corsa', hp: 1100, kg: 5300, vmax: 160,
    mass: 5300, torque: 5500, rpm: 2800, idle: 600, gears: [35.0, 25.2, 18.2, 13.1, 9.4, 6.8, 4.9, 3.53], wheelR: 0.535, wb: 3.6, tw: 1.02, len: 5.9, wid: 2.55, cg: 0.95,
    CdA: 5.5, mu: 1.05, brake: 62000, drive: 'rwd', lsd: 0.6, lineMu: 0.8, paint: null, fixed: true, snd: ['eng-v8', 0.75] },
  tmerc: { label: 'MERCEDES-BENZ AXOR · CAMION DA CORSA', year: 2012, short: 'MERCEDES AXOR', engine: 'Diesel 6 cilindri 12,0 L biturbo · ~1100 CV · 8 marce · limitatore 160 km/h · camion da corsa', hp: 1100, kg: 5300, vmax: 160,
    mass: 5300, torque: 5500, rpm: 2800, idle: 600, gears: [35.0, 25.2, 18.2, 13.1, 9.4, 6.8, 4.9, 3.53], wheelR: 0.535, wb: 3.6, tw: 1.02, len: 5.9, wid: 2.55, cg: 0.95,
    CdA: 5.5, mu: 1.05, brake: 62000, drive: 'rwd', lsd: 0.6, lineMu: 0.8, paint: null, fixed: true, snd: ['eng-v8', 0.75] },
  tscan: { label: 'SCANIA R · CAMION DA CORSA', year: 2012, short: 'SCANIA R', engine: 'Diesel 6 cilindri 12,7 L biturbo · ~1100 CV · 8 marce · limitatore 160 km/h · camion da corsa', hp: 1100, kg: 5300, vmax: 160,
    mass: 5300, torque: 5500, rpm: 2800, idle: 600, gears: [35.0, 25.2, 18.2, 13.1, 9.4, 6.8, 4.9, 3.53], wheelR: 0.535, wb: 3.6, tw: 1.02, len: 5.9, wid: 2.55, cg: 0.95,
    CdA: 5.5, mu: 1.05, brake: 62000, drive: 'rwd', lsd: 0.6, lineMu: 0.8, paint: 0xd8231f, snd: ['eng-v8', 0.75] },
  // Fiat Fiorino Natural Power: va a metano (bombole sotto il pianale, 70 CV; a benzina sarebbero 77), furgoncino da città
  fiorino: { label: 'FIAT FIORINO NATURAL POWER', year: 2012, short: 'FIORINO', engine: '4 cilindri 1,4 L 8V · metano · 5 marce · furgone', hp: 70, kg: 1220, vmax: 148,
    mass: 1300, torque: 104, rpm: 6000, idle: 800, gears: [16.0, 9.2, 6.25, 4.75, 3.78], wheelR: 0.317, wb: 2.513, tw: 0.72, len: 3.86, wid: 1.72, cg: 0.66, CdA: 0.86, mu: 0.95, brake: 13000, drive: 'fwd', paint: null, snd: ['eng-gt', 0.85] },
  nv200: { label: 'NISSAN NV200', year: 2011, short: 'NV200', engine: '4 cilindri 1,6 L · 5 marce · furgone', hp: 110, kg: 1400, vmax: 160,
    mass: 1475, torque: 153, rpm: 6000, idle: 900, gears: [20.68, 11.37, 7.32, 5.38, 4.21], wheelR: 0.31, wb: 2.725, tw: 0.74, len: 4.4, wid: 1.9, cg: 0.7, CdA: 1.05, mu: 0.95, brake: 18500, drive: 'fwd', paint: null, snd: ['eng-gt', 1.2] },
  sprinter19: { label: 'MERCEDES SPRINTER', year: 2019, short: 'SPRINTER', engine: '4 cilindri 2,1 L diesel · 6 marce · furgone', hp: 163, kg: 2300, vmax: 160,
    mass: 2375, torque: 360, rpm: 4200, idle: 750, gears: [27.19, 13.97, 8.14, 5.35, 4.23, 3.43], wheelR: 0.36, wb: 3.665, tw: 0.86, len: 5.93, wid: 2.2, cg: 0.85, CdA: 1.6, mu: 0.95, brake: 34000, drive: 'rwd', paint: null, snd: ['eng-v8', 0.7] },
  forester: { label: 'SUBARU FORESTER', year: 2009, short: 'FORESTER', engine: 'Boxer 4 cilindri 2,0 L · 5 marce · integrale', hp: 150, kg: 1480, vmax: 185,
    mass: 1555, torque: 196, rpm: 6400, idle: 900, gears: [19.29, 10.9, 7.66, 5.42, 4.14], wheelR: 0.33, wb: 2.615, tw: 0.77, len: 4.56, wid: 2.0, cg: 0.6, CdA: 0.8, mu: 1.0, brake: 19500, drive: 'awd', paint: null, snd: ['eng-gt', 1.05] },
  a6c8: { label: 'AUDI A6 55 TFSI QUATTRO', year: 2019, short: 'A6', engine: 'V6 3,0 L turbo · 7 marce · quattro', hp: 340, kg: 1825, vmax: 250,
    mass: 1900, torque: 500, rpm: 6400, idle: 900, gears: [18.5, 12.7, 8.82, 6.61, 4.99, 4.0, 3.25], wheelR: 0.35, wb: 2.924, tw: 0.8, len: 4.94, wid: 2.1, cg: 0.5, CdA: 0.62, mu: 1.08, brake: 24000, drive: 'awd', paint: null, snd: ['eng-gt', 0.95] },
  a4b5: { label: 'AUDI A4 (B5)', year: 2000, short: 'A4 B5', engine: '4 cilindri 1,8 L · 5 marce', hp: 125, kg: 1240, vmax: 202,
    mass: 1315, torque: 173, rpm: 6000, idle: 900, gears: [14.58, 8.15, 5.44, 4.09, 3.34], wheelR: 0.31, wb: 2.62, tw: 0.74, len: 4.48, wid: 1.9, cg: 0.52, CdA: 0.62, mu: 1.0, brake: 16500, drive: 'fwd', paint: null, snd: ['eng-gt', 1.2] },
  aclass: { label: 'MERCEDES CLASSE A 140', year: 2000, short: 'CLASSE A', engine: '4 cilindri 1,4 L · 5 marce', hp: 82, kg: 1100, vmax: 170,
    mass: 1175, torque: 125, rpm: 5500, idle: 750, gears: [16.67, 9.26, 6.16, 4.49, 3.52], wheelR: 0.3, wb: 2.42, tw: 0.73, len: 3.58, wid: 1.85, cg: 0.6, CdA: 0.68, mu: 0.97, brake: 14500, drive: 'fwd', paint: 0x1f3a5f, snd: ['eng-gt', 1.2] },
  c4lounge: { label: 'CITROËN C4 LOUNGE', year: 2018, short: 'C4 LOUNGE', engine: '4 cilindri 1,6 L THP · 6 marce', hp: 165, kg: 1350, vmax: 215,
    mass: 1425, torque: 240, rpm: 6000, idle: 900, gears: [17.87, 9.8, 6.47, 4.83, 3.92, 3.24], wheelR: 0.32, wb: 2.71, tw: 0.76, len: 4.62, wid: 1.95, cg: 0.52, CdA: 0.64, mu: 1.0, brake: 18000, drive: 'fwd', paint: 0x8a1c1c, snd: ['eng-gt', 1.2] },
  x3: { label: 'BMW X3', year: 2020, short: 'X3', engine: '4 cilindri 2,0 L turbo · 8 marce · xDrive', hp: 252, kg: 1750, vmax: 240,
    mass: 1825, torque: 350, rpm: 6500, idle: 900, gears: [26.84, 17.18, 11.49, 9.23, 7.03, 5.37, 4.4, 3.44], wheelR: 0.35, wb: 2.864, tw: 0.8, len: 4.71, wid: 2.1, cg: 0.6, CdA: 0.78, mu: 1.05, brake: 23000, drive: 'awd', paint: 0x22252a, snd: ['eng-gt', 1.05] },
  fox: { label: 'VOLKSWAGEN FOX', year: 2004, short: 'FOX', engine: '4 cilindri 1,2 L · 5 marce', hp: 55, kg: 1000, vmax: 148,
    mass: 1075, torque: 108, rpm: 5200, idle: 750, gears: [18.26, 10.24, 6.75, 4.64, 3.69], wheelR: 0.29, wb: 2.465, tw: 0.72, len: 3.83, wid: 1.85, cg: 0.56, CdA: 0.7, mu: 0.97, brake: 13500, drive: 'fwd', paint: 0xb8b9bd, snd: ['eng-gt', 1.45] },
  tonale: { label: 'ALFA ROMEO TONALE', year: 2023, short: 'TONALE', engine: '4 cilindri 1,5 L ibrido · 7 marce · SUV', hp: 160, kg: 1525, vmax: 210,
    mass: 1600, torque: 240, rpm: 6000, idle: 900, gears: [21.3, 12.21, 8.25, 6.36, 5.19, 4.35, 3.62], wheelR: 0.35, wb: 2.636, tw: 0.8, len: 4.53, wid: 2.05, cg: 0.6, CdA: 0.76, mu: 1.03, brake: 20000, drive: 'fwd', paint: 0xa01414, snd: ['eng-gt', 1.2] },
  renegade: { label: 'JEEP RENEGADE', year: 2021, short: 'RENEGADE', engine: '4 cilindri 1,3 L turbo · 6 marce · SUV', hp: 150, kg: 1395, vmax: 196,
    mass: 1470, torque: 270, rpm: 5500, idle: 750, gears: [18.27, 10.09, 6.92, 5.23, 4.16, 3.46], wheelR: 0.34, wb: 2.57, tw: 0.78, len: 4.24, wid: 2.0, cg: 0.65, CdA: 0.85, mu: 1.0, brake: 18500, drive: 'fwd', paint: 0xd8a21a, snd: ['eng-gt', 1.2] },
  gla: { label: 'MERCEDES GLA 200', year: 2016, short: 'GLA', engine: '4 cilindri 1,6 L turbo · 7 marce · SUV', hp: 156, kg: 1395, vmax: 215,
    mass: 1470, torque: 250, rpm: 5500, idle: 750, gears: [20.37, 12.82, 7.81, 5.54, 4.43, 3.64, 3.06], wheelR: 0.33, wb: 2.7, tw: 0.78, len: 4.42, wid: 2.0, cg: 0.55, CdA: 0.72, mu: 1.02, brake: 18500, drive: 'fwd', paint: 0x3c4a5c, snd: ['eng-gt', 1.2] },
  cayenne: { label: 'PORSCHE CAYENNE TURBO S', year: 2009, short: 'CAYENNE', engine: 'V8 4,8 L biturbo · 6 marce · integrale · SUV', hp: 550, kg: 2355, vmax: 280,
    mass: 2430, torque: 750, rpm: 6000, idle: 900, gears: [17.29, 9.87, 6.5, 4.83, 3.58, 2.87], wheelR: 0.37, wb: 2.855, tw: 0.84, len: 4.85, wid: 2.15, cg: 0.62, CdA: 0.85, mu: 1.15, brake: 30500, drive: 'awd', paint: null, snd: ['eng-v8', 0.62] },
  rav4: { label: 'TOYOTA RAV4 HYBRID', year: 2021, short: 'RAV4', engine: 'Ibrida 2,5 L + motori elettrici · e-CVT · integrale', hp: 222, kg: 1700, vmax: 180,
    mass: 1775, torque: 420, rpm: 12000, idle: 900, gears: [8.46], wheelR: 0.35, wb: 2.69, tw: 0.8, len: 4.6, wid: 2.05, cg: 0.6, CdA: 0.8, mu: 1.02, brake: 22000, drive: 'awd', ev: 4500, paint: null, snd: ['eng-gt', 0.45] },
  s60r: { label: 'VOLVO S60 R', year: 2003, short: 'S60 R', engine: '5 cilindri 2,5 L turbo · 6 marce · integrale', hp: 300, kg: 1630, vmax: 250,
    mass: 1705, torque: 400, rpm: 6000, idle: 900, gears: [14.4, 8.87, 6.0, 4.41, 3.47, 2.87], wheelR: 0.33, wb: 2.715, tw: 0.78, len: 4.6, wid: 2.0, cg: 0.5, CdA: 0.64, mu: 1.08, brake: 21500, drive: 'awd', paint: null, snd: ['eng-gt', 1.05] },
  e500: { label: 'FIAT 500e', year: 2021, short: '500e', engine: 'Elettrica · motore anteriore · una marcia', hp: 118, kg: 1365, vmax: 150,
    mass: 1440, torque: 220, rpm: 12000, idle: 900, gears: [8.7], wheelR: 0.3, wb: 2.32, tw: 0.73, len: 3.63, wid: 1.85, cg: 0.52, CdA: 0.62, mu: 0.98, brake: 18000, drive: 'fwd', ev: 4500, paint: 0x5e8fae, snd: ['eng-gt', 0.45] },
  expert: { label: 'PEUGEOT EXPERT TEPEE', year: 2012, short: 'EXPERT', engine: '4 cilindri 2,0 L HDi · 6 marce · furgone', hp: 136, kg: 1780, vmax: 170,
    mass: 1855, torque: 320, rpm: 4200, idle: 750, gears: [19.45, 10.41, 6.34, 4.54, 3.6, 2.96], wheelR: 0.33, wb: 3.0, tw: 0.8, len: 4.81, wid: 2.0, cg: 0.8, CdA: 1.2, mu: 0.96, brake: 27000, drive: 'fwd', paint: null, snd: ['eng-gt', 1.2] },
  // --- giro 10 ---
  veloster: { label: 'HYUNDAI VELOSTER TURBO', year: 2013, short: 'VELOSTER', engine: '4 cilindri 1,6 L turbo · 6 marce', hp: 204, kg: 1310, vmax: 225,
    mass: 1385, torque: 265, rpm: 6000, idle: 900, gears: [15.75, 9.71, 6.23, 4.62, 3.62, 3.09], wheelR: 0.32, wb: 2.65, tw: 0.76, len: 4.22, wid: 1.95, cg: 0.5, CdA: 0.64, mu: 1.08, brake: 17500, drive: 'fwd', paint: 0x1f5fa8, snd: ['eng-gt', 1.05] },
  v40n: { label: 'VOLVO V40', year: 2018, short: 'V40', engine: '4 cilindri 2,0 L D3 diesel · 6 marce', hp: 150, kg: 1450, vmax: 210,
    mass: 1525, torque: 320, rpm: 4500, idle: 750, gears: [14.64, 7.92, 5.13, 3.81, 2.99, 2.49], wheelR: 0.32, wb: 2.647, tw: 0.76, len: 4.37, wid: 2.0, cg: 0.5, CdA: 0.64, mu: 1.02, brake: 19000, drive: 'fwd', paint: 0x8a8d91, snd: ['eng-gt', 1.2] },
  x2: { label: 'BMW X2', year: 2020, short: 'X2', engine: '4 cilindri 2,0 L turbo · 8 marce · xDrive', hp: 192, kg: 1535, vmax: 230,
    mass: 1610, torque: 280, rpm: 6500, idle: 900, gears: [27.29, 15.75, 10.14, 7.59, 6.34, 5.2, 4.21, 3.48], wheelR: 0.34, wb: 2.67, tw: 0.78, len: 4.36, wid: 2.05, cg: 0.56, CdA: 0.72, mu: 1.05, brake: 20000, drive: 'awd', paint: 0x2a3f66, snd: ['eng-gt', 1.05] },
  modely: { label: 'TESLA MODEL Y', year: 2021, short: 'MODEL Y', engine: 'Elettrica · due motori · una marcia · integrale', hp: 351, kg: 1980, vmax: 217,
    mass: 2055, torque: 510, rpm: 16000, idle: 900, gears: [9.35], wheelR: 0.35, wb: 2.89, tw: 0.82, len: 4.75, wid: 2.1, cg: 0.52, CdA: 0.65, mu: 1.05, brake: 25500, drive: 'awd', ev: 6000, paint: 0x9b1b1b, snd: ['eng-gt', 0.45] },
  stelvio: { label: 'ALFA ROMEO STELVIO QUADRIFOGLIO', year: 2017, short: 'STELVIO QV', engine: 'V6 2,9 L biturbo · 8 marce · Q4 · SUV', hp: 510, kg: 1830, vmax: 283,
    mass: 1905, torque: 600, rpm: 7000, idle: 900, gears: [25.22, 16.14, 10.79, 8.67, 6.61, 5.04, 4.14, 3.23], wheelR: 0.36, wb: 2.818, tw: 0.82, len: 4.7, wid: 2.15, cg: 0.55, CdA: 0.75, mu: 1.15, brake: 24000, drive: 'awd', paint: 0xa01414, snd: ['eng-v8', 0.62] },
  imiev: { label: 'MITSUBISHI i-MiEV', year: 2010, short: 'i-MiEV', engine: 'Elettrica · motore posteriore · una marcia', hp: 67, kg: 1100, vmax: 130,
    mass: 1175, torque: 180, rpm: 12000, idle: 900, gears: [9.37], wheelR: 0.28, wb: 2.55, tw: 0.7, len: 3.48, wid: 1.6, cg: 0.55, CdA: 0.66, mu: 0.95, brake: 14500, drive: 'rwd', ev: 4000, paint: null, snd: ['eng-gt', 0.45] },
  ml250: { label: 'MERCEDES ML 250 BLUETEC', year: 2013, short: 'ML 250', engine: '4 cilindri 2,1 L diesel · 7 marce · 4MATIC · SUV', hp: 204, kg: 2075, vmax: 210,
    mass: 2150, torque: 500, rpm: 4200, idle: 750, gears: [16.09, 10.51, 7.06, 5.03, 3.67, 3.01, 2.68], wheelR: 0.37, wb: 2.915, tw: 0.82, len: 4.8, wid: 2.15, cg: 0.65, CdA: 0.85, mu: 1.02, brake: 27000, drive: 'awd', paint: null, snd: ['eng-gt', 1.2] },
  rapid: { label: 'ŠKODA RAPID SPACEBACK', year: 2020, short: 'RAPID', engine: '3 cilindri 1,0 L TSI · 5 marce', hp: 110, kg: 1150, vmax: 200,
    mass: 1225, torque: 200, rpm: 5500, idle: 750, gears: [14.72, 7.93, 5.2, 3.94, 3.09], wheelR: 0.31, wb: 2.602, tw: 0.74, len: 4.3, wid: 1.9, cg: 0.52, CdA: 0.64, mu: 1.0, brake: 15500, drive: 'fwd', paint: null, snd: ['eng-gt', 1.45] },
  fit09: { label: 'HONDA JAZZ', year: 2009, short: 'JAZZ', engine: '4 cilindri 1,4 L i-VTEC · 5 marce', hp: 100, kg: 1100, vmax: 182,
    mass: 1175, torque: 127, rpm: 6000, idle: 900, gears: [13.9, 8.28, 5.49, 4.29, 3.59], wheelR: 0.3, wb: 2.5, tw: 0.73, len: 3.9, wid: 1.85, cg: 0.55, CdA: 0.66, mu: 0.98, brake: 14500, drive: 'fwd', paint: null, fixed: true, snd: ['eng-gt', 1.2] },
  carens: { label: 'KIA CARENS', year: 2013, short: 'CARENS', engine: '4 cilindri 1,7 L CRDi · 6 marce · monovolume', hp: 136, kg: 1550, vmax: 190,
    mass: 1625, torque: 325, rpm: 4000, idle: 750, gears: [12.73, 6.86, 4.13, 2.94, 3.01, 2.52], wheelR: 0.33, wb: 2.75, tw: 0.77, len: 4.53, wid: 2.0, cg: 0.6, CdA: 0.78, mu: 0.98, brake: 20500, drive: 'fwd', paint: null, fixed: true, snd: ['eng-gt', 1.2] },
  smax: { label: 'FORD S-MAX', year: 2016, short: 'S-MAX', engine: '4 cilindri 2,0 L TDCi · 6 marce · monovolume', hp: 180, kg: 1750, vmax: 211,
    mass: 1825, torque: 400, rpm: 4500, idle: 750, gears: [15.56, 8.55, 5.51, 4.05, 3.17, 2.63], wheelR: 0.34, wb: 2.85, tw: 0.8, len: 4.8, wid: 2.1, cg: 0.6, CdA: 0.78, mu: 1.0, brake: 23000, drive: 'fwd', paint: null, fixed: true, snd: ['eng-gt', 1.2] },
  primera: { label: 'NISSAN PRIMERA TRAVELLER', year: 1996, short: 'PRIMERA SW', engine: '4 cilindri 2,0 L · 5 marce · station wagon', hp: 115, kg: 1270, vmax: 195,
    mass: 1345, torque: 166, rpm: 6000, idle: 900, gears: [15.17, 8.53, 5.85, 4.33, 3.46], wheelR: 0.31, wb: 2.6, tw: 0.74, len: 4.5, wid: 1.9, cg: 0.52, CdA: 0.68, mu: 0.98, brake: 17000, drive: 'fwd', paint: null, fixed: true, snd: ['eng-gt', 1.2] },
  c32: { label: 'MERCEDES C 32 AMG', year: 2003, short: 'C 32 AMG', engine: 'V6 3,2 L compressore · 5 marce', hp: 354, kg: 1550, vmax: 250,
    mass: 1625, torque: 450, rpm: 6100, idle: 900, gears: [12.24, 7.47, 4.81, 3.41, 2.83], wheelR: 0.32, wb: 2.715, tw: 0.76, len: 4.54, wid: 2.0, cg: 0.48, CdA: 0.64, mu: 1.12, brake: 20500, drive: 'rwd', lsd: 0.3, paint: null, fixed: true, snd: ['eng-gt', 0.95] },
  sonata: { label: 'HYUNDAI SONATA', year: 2015, short: 'SONATA', engine: '4 cilindri 2,0 L · 6 marce', hp: 155, kg: 1460, vmax: 205,
    mass: 1535, torque: 196, rpm: 6500, idle: 900, gears: [20.74, 13.0, 8.87, 6.85, 4.93, 3.79], wheelR: 0.33, wb: 2.805, tw: 0.78, len: 4.86, wid: 2.05, cg: 0.52, CdA: 0.62, mu: 1.0, brake: 19000, drive: 'fwd', paint: null, fixed: true, snd: ['eng-gt', 1.2] },
  galant: { label: 'MITSUBISHI GALANT', year: 1993, short: 'GALANT', engine: '4 cilindri 2,0 L · 5 marce', hp: 137, kg: 1250, vmax: 205,
    mass: 1325, torque: 177, rpm: 6500, idle: 900, gears: [14.63, 8.69, 5.8, 4.23, 3.56], wheelR: 0.31, wb: 2.635, tw: 0.74, len: 4.63, wid: 1.9, cg: 0.5, CdA: 0.66, mu: 0.98, brake: 16500, drive: 'fwd', paint: null, fixed: true, snd: ['eng-gt', 1.2] },
  hilux05: { label: 'TOYOTA HILUX', year: 2005, short: 'HILUX', engine: '4 cilindri 3,0 L D-4D · 5 marce · pick-up 4x4', hp: 171, kg: 1880, vmax: 175,
    mass: 1955, torque: 343, rpm: 4000, idle: 750, gears: [15.73, 8.5, 5.26, 3.65, 3.07], wheelR: 0.37, wb: 3.085, tw: 0.8, len: 5.26, wid: 2.0, cg: 0.75, CdA: 1.15, mu: 0.95, brake: 24500, drive: 'awd', paint: null, fixed: true, snd: ['eng-v8', 0.7] },
  impala08: { label: 'CHEVROLET IMPALA', year: 2008, short: 'IMPALA', engine: 'V6 3,5 L · 4 marce automatico', hp: 211, kg: 1630, vmax: 210,
    mass: 1705, torque: 290, rpm: 6000, idle: 900, gears: [14.48, 7.79, 4.96, 3.52], wheelR: 0.34, wb: 2.807, tw: 0.8, len: 5.09, wid: 2.0, cg: 0.52, CdA: 0.7, mu: 0.98, brake: 21500, drive: 'fwd', paint: null, fixed: true, snd: ['eng-gt', 0.95] },
  stinger: { label: 'KIA STINGER GT', year: 2018, short: 'STINGER', engine: 'V6 3,3 L biturbo · 8 marce', hp: 370, kg: 1855, vmax: 270,
    mass: 1930, torque: 510, rpm: 6000, idle: 900, gears: [18.48, 11.88, 7.7, 5.94, 5.03, 4.23, 3.27, 2.82], wheelR: 0.35, wb: 2.905, tw: 0.8, len: 4.83, wid: 2.1, cg: 0.5, CdA: 0.66, mu: 1.12, brake: 24000, drive: 'rwd', lsd: 0.3, paint: null, fixed: true, snd: ['eng-v8', 0.62] },
  gladiator: { label: 'JEEP GLADIATOR', year: 2020, short: 'GLADIATOR', engine: 'V6 3,6 L · 8 marce · pick-up 4x4', hp: 285, kg: 2150, vmax: 180,
    mass: 2225, torque: 353, rpm: 6400, idle: 900, gears: [36.24, 24.16, 16.24, 12.85, 9.93, 7.69, 6.46, 5.16], wheelR: 0.4, wb: 3.488, tw: 0.86, len: 5.59, wid: 2.1, cg: 0.8, CdA: 1.3, mu: 0.95, brake: 28000, drive: 'awd', paint: null, fixed: true, snd: ['eng-v8', 0.7] },
  lx570: { label: 'LEXUS LX 570', year: 2016, short: 'LX 570', engine: 'V8 5,7 L · 8 marce · 4x4 · SUV', hp: 383, kg: 2655, vmax: 220,
    mass: 2730, torque: 546, rpm: 5600, idle: 750, gears: [25.3, 16.86, 11.33, 8.97, 6.93, 5.37, 4.51, 3.6], wheelR: 0.39, wb: 2.85, tw: 0.84, len: 5.07, wid: 2.15, cg: 0.75, CdA: 1.1, mu: 1.0, brake: 34000, drive: 'awd', paint: null, fixed: true, snd: ['eng-v8', 0.62] },
  z350: { label: 'NISSAN 350Z', year: 2004, short: '350Z', engine: 'V6 3,5 L · 6 marce', hp: 280, kg: 1430, vmax: 250,
    mass: 1505, torque: 363, rpm: 7000, idle: 900, gears: [16.07, 9.84, 6.87, 5.38, 4.24, 3.35], wheelR: 0.33, wb: 2.65, tw: 0.78, len: 4.31, wid: 1.95, cg: 0.46, CdA: 0.66, mu: 1.1, brake: 19000, drive: 'rwd', lsd: 0.5, paint: null, fixed: true, snd: ['eng-gt', 0.95] },
  f150: { label: 'FORD F-150', year: 2015, short: 'F-150', engine: 'V6 3,5 L EcoBoost · 6 marce · pick-up 4x4', hp: 365, kg: 2200, vmax: 180,
    mass: 2275, torque: 569, rpm: 5500, idle: 750, gears: [26.78, 15.03, 9.76, 7.32, 5.52, 4.43], wheelR: 0.4, wb: 3.68, tw: 0.88, len: 5.9, wid: 2.2, cg: 0.8, CdA: 1.3, mu: 0.98, brake: 28500, drive: 'awd', paint: null, fixed: true, snd: ['eng-v8', 0.62] },
  verano: { label: 'BUICK VERANO', year: 2016, short: 'VERANO', engine: '4 cilindri 2,4 L · 6 marce automatico', hp: 180, kg: 1500, vmax: 200,
    mass: 1575, torque: 233, rpm: 6700, idle: 900, gears: [24.47, 15.82, 10.21, 7.75, 5.34, 4.01], wheelR: 0.33, wb: 2.685, tw: 0.77, len: 4.67, wid: 2.0, cg: 0.52, CdA: 0.64, mu: 0.98, brake: 19500, drive: 'fwd', paint: null, fixed: true, snd: ['eng-gt', 1.2] },
  explorer16: { label: 'FORD EXPLORER', year: 2016, short: 'EXPLORER', engine: 'V6 3,5 L · 6 marce · integrale · SUV', hp: 290, kg: 2050, vmax: 190,
    mass: 2125, torque: 346, rpm: 6500, idle: 900, gears: [27.78, 17.8, 11.41, 8.74, 6.2, 4.59], wheelR: 0.37, wb: 2.865, tw: 0.84, len: 5.04, wid: 2.15, cg: 0.7, CdA: 1.0, mu: 1.0, brake: 26500, drive: 'awd', paint: null, fixed: true, snd: ['eng-gt', 0.95] },
  magnum: { label: 'DODGE MAGNUM SRT8', year: 2008, short: 'MAGNUM SRT8', engine: 'V8 6,1 L HEMI · 5 marce automatico · station wagon', hp: 425, kg: 1900, vmax: 270,
    mass: 1975, torque: 569, rpm: 6200, idle: 900, gears: [12.96, 7.91, 5.09, 3.61, 3.0], wheelR: 0.36, wb: 3.05, tw: 0.8, len: 5.02, wid: 2.05, cg: 0.5, CdA: 0.72, mu: 1.08, brake: 24500, drive: 'rwd', lsd: 0.3, paint: null, fixed: true, snd: ['eng-v8', 0.62] },
  // --- giro 11 ---
  x4: { label: 'BMW X4', year: 2020, short: 'X4', engine: '4 cilindri 2,0 L turbo · 8 marce · xDrive', hp: 252, kg: 1790, vmax: 240,
    mass: 1865, torque: 350, rpm: 6500, idle: 900, gears: [26.84, 17.18, 11.49, 9.23, 7.03, 5.37, 4.4, 3.44], wheelR: 0.35, wb: 2.864, tw: 0.8, len: 4.75, wid: 2.1, cg: 0.58, CdA: 0.74, mu: 1.05, brake: 23500, drive: 'awd', paint: 0x2a2d33, snd: ['eng-gt', 1.05] },
  x5: { label: 'BMW X5 xDRIVE 4.8i', year: 2009, short: 'X5', engine: 'V8 4,8 L · 6 marce · xDrive · SUV', hp: 355, kg: 2235, vmax: 240,
    mass: 2310, torque: 475, rpm: 6500, idle: 900, gears: [21.95, 12.32, 8.0, 6.0, 4.58, 3.63], wheelR: 0.37, wb: 2.933, tw: 0.84, len: 4.85, wid: 2.15, cg: 0.62, CdA: 0.85, mu: 1.05, brake: 29000, drive: 'awd', paint: null, fixed: true, snd: ['eng-v8', 0.7] },
  cls250: { label: 'MERCEDES CLS 250 CDI', year: 2012, short: 'CLS', engine: '4 cilindri 2,1 L diesel · 7 marce', hp: 204, kg: 1795, vmax: 240,
    mass: 1870, torque: 500, rpm: 4200, idle: 750, gears: [12.94, 8.45, 5.67, 4.05, 2.95, 2.42, 2.16], wheelR: 0.34, wb: 2.874, tw: 0.8, len: 4.94, wid: 2.1, cg: 0.48, CdA: 0.62, mu: 1.05, brake: 23500, drive: 'rwd', lsd: 0.3, paint: null, fixed: true, snd: ['eng-gt', 1.2] },
  model3n: { label: 'TESLA MODEL 3', year: 2024, short: 'MODEL 3', engine: 'Elettrica · motore posteriore · una marcia', hp: 283, kg: 1760, vmax: 201,
    mass: 1835, torque: 420, rpm: 16000, idle: 900, gears: [9.81], wheelR: 0.34, wb: 2.875, tw: 0.79, len: 4.72, wid: 2.05, cg: 0.45, CdA: 0.52, mu: 1.05, brake: 23000, drive: 'rwd', lsd: 0.6, ev: 7000, paint: 0xb0181b, snd: ['eng-gt', 0.45] },
  z4: { label: 'BMW Z4 sDRIVE28i', year: 2013, short: 'Z4', engine: '4 cilindri 2,0 L turbo · 8 marce', hp: 245, kg: 1475, vmax: 250,
    mass: 1550, torque: 350, rpm: 6500, idle: 900, gears: [21.86, 14.58, 9.79, 7.75, 5.99, 4.64, 3.9, 3.11], wheelR: 0.33, wb: 2.496, tw: 0.77, len: 4.24, wid: 1.95, cg: 0.45, CdA: 0.64, mu: 1.1, brake: 19500, drive: 'rwd', lsd: 0.4, paint: null, fixed: true, snd: ['eng-gt', 1.05] },
  a4c: { label: 'ALFA ROMEO 4C SPIDER', year: 2019, short: '4C SPIDER', engine: '4 cilindri 1,75 L turbo · motore centrale · 6 marce TCT', hp: 240, kg: 1015, vmax: 257,
    mass: 1090, torque: 350, rpm: 6500, idle: 900, gears: [12.22, 8.09, 5.87, 4.4, 3.46, 2.93], wheelR: 0.32, wb: 2.38, tw: 0.77, len: 3.99, wid: 1.95, cg: 0.4, CdA: 0.6, mu: 1.2, brake: 13500, drive: 'rwd', lsd: 0.5, paint: null, snd: ['eng-gt', 1.05] },
  b740: { label: 'BMW 740Li', year: 2011, short: '740Li', engine: '6 cilindri 3,0 L biturbo · 8 marce', hp: 326, kg: 1900, vmax: 250,
    mass: 1975, torque: 450, rpm: 6500, idle: 900, gears: [23.19, 15.46, 10.39, 8.22, 6.35, 4.92, 4.14, 3.3], wheelR: 0.35, wb: 3.21, tw: 0.8, len: 5.21, wid: 2.1, cg: 0.5, CdA: 0.66, mu: 1.05, brake: 24500, drive: 'rwd', lsd: 0.3, paint: null, fixed: true, snd: ['eng-gt', 0.95] },
  wrv: { label: 'HONDA WR-V', year: 2023, short: 'WR-V', engine: '4 cilindri 1,5 L · CVT · SUV', hp: 121, kg: 1220, vmax: 180,
    mass: 1295, torque: 145, rpm: 6600, idle: 900, gears: [13.8, 8.72, 6.54, 5.18, 4.25], wheelR: 0.32, wb: 2.555, tw: 0.76, len: 4.06, wid: 1.95, cg: 0.6, CdA: 0.78, mu: 0.98, brake: 16000, drive: 'fwd', paint: 0xb3191d, snd: ['eng-gt', 1.2] },
  swift04: { label: 'SUZUKI SWIFT', year: 2006, short: 'SWIFT', engine: '4 cilindri 1,3 L · 5 marce', hp: 92, kg: 980, vmax: 175,
    mass: 1055, torque: 116, rpm: 6000, idle: 900, gears: [15.23, 8.15, 5.62, 4.42, 3.6], wheelR: 0.29, wb: 2.39, tw: 0.72, len: 3.7, wid: 1.85, cg: 0.54, CdA: 0.64, mu: 0.98, brake: 13000, drive: 'fwd', paint: 0xe07a5a, snd: ['eng-gt', 1.2] },
  s4b5: { label: 'AUDI S4 (B5)', year: 1997, short: 'S4 B5', engine: 'V6 2,7 L biturbo · 6 marce · quattro', hp: 265, kg: 1520, vmax: 250,
    mass: 1595, torque: 400, rpm: 6500, idle: 900, gears: [15.52, 9.4, 6.34, 4.57, 3.73, 3.02], wheelR: 0.32, wb: 2.607, tw: 0.75, len: 4.48, wid: 1.95, cg: 0.5, CdA: 0.64, mu: 1.1, brake: 20000, drive: 'awd', paint: 0x1f6fd6, snd: ['eng-gt', 0.95] },
  rapide: { label: 'ASTON MARTIN RAPIDE', year: 2010, short: 'RAPIDE', engine: 'V12 5,9 L · 6 marce', hp: 477, kg: 1990, vmax: 296,
    mass: 2065, torque: 600, rpm: 6500, idle: 900, gears: [15.3, 9.06, 6.04, 4.43, 3.49, 2.79], wheelR: 0.35, wb: 2.989, tw: 0.82, len: 5.02, wid: 2.1, cg: 0.45, CdA: 0.68, mu: 1.15, brake: 26000, drive: 'rwd', lsd: 0.3, paint: 0x1a1a1a, snd: ['eng-v8', 0.55] },
  escalade: { label: 'CADILLAC ESCALADE', year: 2007, short: 'ESCALADE', engine: 'V8 6,2 L · 6 marce · SUV', hp: 403, kg: 2600, vmax: 180,
    mass: 2675, torque: 565, rpm: 5700, idle: 750, gears: [26.93, 15.77, 10.22, 7.68, 5.68, 4.48], wheelR: 0.39, wb: 2.95, tw: 0.86, len: 5.14, wid: 2.2, cg: 0.8, CdA: 1.2, mu: 0.98, brake: 33500, drive: 'awd', paint: null, fixed: true, snd: ['eng-v8', 0.7] },
  e150: { label: 'FORD E-150', year: 1998, short: 'E-150', engine: 'V8 4,6 L · 4 marce automatico · furgone', hp: 215, kg: 2350, vmax: 160,
    mass: 2425, torque: 393, rpm: 4500, idle: 750, gears: [15.3, 8.35, 5.39, 3.77], wheelR: 0.37, wb: 3.505, tw: 0.86, len: 5.4, wid: 2.1, cg: 0.9, CdA: 1.5, mu: 0.92, brake: 30500, drive: 'rwd', paint: null, fixed: true, snd: ['eng-v8', 0.7] },
  qporte: { label: 'MASERATI QUATTROPORTE', year: 2008, short: 'QUATTROPORTE', engine: 'V8 4,2 L · 6 marce', hp: 400, kg: 1930, vmax: 275,
    mass: 2005, torque: 460, rpm: 7250, idle: 900, gears: [20.21, 11.34, 7.37, 5.53, 4.22, 3.34], wheelR: 0.35, wb: 3.064, tw: 0.8, len: 5.05, wid: 2.1, cg: 0.48, CdA: 0.68, mu: 1.08, brake: 25000, drive: 'rwd', lsd: 0.3, paint: 0x5a4b55, snd: ['eng-v8', 0.7] },
  dbx: { label: 'ASTON MARTIN DBX', year: 2022, short: 'DBX', engine: 'V8 4,0 L biturbo · 9 marce · SUV', hp: 550, kg: 2245, vmax: 291,
    mass: 2320, torque: 700, rpm: 6500, idle: 900, gears: [30.19, 18.2, 12.24, 8.85, 6.41, 5.19, 4.49, 3.72, 3.08], wheelR: 0.38, wb: 3.06, tw: 0.84, len: 5.04, wid: 2.2, cg: 0.58, CdA: 0.82, mu: 1.12, brake: 29000, drive: 'awd', paint: 0xe9e9ea, snd: ['eng-v8', 0.62] },
  jagmk2: { label: 'JAGUAR MK2', year: 1962, short: 'MK2', engine: '6 cilindri 3,8 L · 4 marce', hp: 220, kg: 1450, vmax: 200,
    mass: 1525, torque: 325, rpm: 5500, idle: 750, gears: [11.42, 6.3, 4.34, 3.39], wheelR: 0.34, wb: 2.73, tw: 0.72, len: 4.59, wid: 1.8, cg: 0.52, CdA: 0.7, mu: 0.92, brake: 19000, drive: 'rwd', paint: 0x6aa592, snd: ['eng-gt', 0.95] },
  s2: { label: 'AUDI S2 AVANT', year: 1993, short: 'S2 AVANT', engine: '5 cilindri 2,2 L turbo · 6 marce · quattro', hp: 230, kg: 1530, vmax: 242,
    mass: 1605, torque: 350, rpm: 6000, idle: 900, gears: [14.8, 8.8, 6.05, 4.36, 3.55, 2.88], wheelR: 0.32, wb: 2.546, tw: 0.74, len: 4.48, wid: 1.9, cg: 0.52, CdA: 0.68, mu: 1.08, brake: 20000, drive: 'awd', paint: 0x111111, snd: ['eng-gt', 1.05] },
  alpinab3: { label: 'ALPINA B3 3.0 (E36)', year: 1995, short: 'ALPINA B3', engine: '6 cilindri 3,0 L · 5 marce', hp: 250, kg: 1420, vmax: 250,
    mass: 1495, torque: 320, rpm: 6700, idle: 900, gears: [13.06, 7.74, 5.16, 3.85, 3.11], wheelR: 0.32, wb: 2.7, tw: 0.76, len: 4.43, wid: 1.9, cg: 0.48, CdA: 0.64, mu: 1.1, brake: 18500, drive: 'rwd', lsd: 0.4, paint: 0x1e3d7a, snd: ['eng-gt', 0.95] },
  audiv8: { label: 'AUDI V8', year: 1988, short: 'V8', engine: 'V8 3,6 L · 5 marce · quattro', hp: 250, kg: 1770, vmax: 235,
    mass: 1845, torque: 340, rpm: 6500, idle: 900, gears: [15.27, 9.04, 6.19, 4.54, 3.31], wheelR: 0.33, wb: 2.7, tw: 0.76, len: 4.87, wid: 1.95, cg: 0.52, CdA: 0.68, mu: 1.02, brake: 23000, drive: 'awd', paint: 0xd8d8d8, snd: ['eng-v8', 0.7] },
  p911_64: { label: 'PORSCHE 911', year: 1964, short: '911 (1964)', engine: 'Boxer 6 cilindri 2,0 L · motore posteriore · 5 marce', hp: 130, kg: 1080, vmax: 210,
    mass: 1155, torque: 174, rpm: 6800, idle: 900, gears: [13.27, 8.12, 5.67, 4.47, 3.52], wheelR: 0.3, wb: 2.211, tw: 0.68, len: 4.16, wid: 1.75, cg: 0.48, CdA: 0.62, mu: 0.98, brake: 14500, drive: 'rwd', paint: 0xeeeeea, snd: ['eng-gt', 0.95] },
  rabbit: { label: 'VOLKSWAGEN RABBIT PICKUP', year: 1980, short: 'RABBIT PICKUP', engine: '4 cilindri 1,7 L · 5 marce · pick-up', hp: 76, kg: 980, vmax: 150,
    mass: 1055, torque: 122, rpm: 5500, idle: 750, gears: [17.73, 9.97, 6.63, 4.68, 3.85], wheelR: 0.29, wb: 2.4, tw: 0.7, len: 4.48, wid: 1.7, cg: 0.56, CdA: 0.72, mu: 0.95, brake: 13000, drive: 'fwd', paint: 0xe7e7e7, snd: ['eng-gt', 1.2] },
  comanche: { label: 'JEEP COMANCHE', year: 1987, short: 'COMANCHE', engine: '6 cilindri 4,0 L · 5 marce · pick-up', hp: 177, kg: 1500, vmax: 170,
    mass: 1575, torque: 298, rpm: 5000, idle: 750, gears: [17.75, 10.52, 6.55, 4.52, 3.84], wheelR: 0.36, wb: 2.85, tw: 0.78, len: 4.94, wid: 1.85, cg: 0.7, CdA: 1.0, mu: 0.95, brake: 19500, drive: 'rwd', paint: 0xd0d0d0, snd: ['eng-gt', 0.95] },
  fj40: { label: 'TOYOTA LAND CRUISER FJ40', year: 1976, short: 'FJ40', engine: '6 cilindri 4,2 L · 4 marce · 4x4', hp: 135, kg: 1600, vmax: 135,
    mass: 1675, torque: 298, rpm: 3600, idle: 750, gears: [12.7, 8.19, 5.19, 3.58], wheelR: 0.37, wb: 2.285, tw: 0.74, len: 3.84, wid: 1.7, cg: 0.72, CdA: 1.3, mu: 0.92, brake: 27000, drive: 'awd', paint: 0xe1951d, snd: ['eng-v8', 0.7] },
  etype: { label: 'JAGUAR E-TYPE', year: 1962, short: 'E-TYPE', engine: '6 cilindri 3,8 L · 4 marce', hp: 265, kg: 1230, vmax: 241,
    mass: 1305, torque: 353, rpm: 5500, idle: 750, gears: [9.23, 5.08, 3.49, 2.73], wheelR: 0.33, wb: 2.44, tw: 0.7, len: 4.45, wid: 1.75, cg: 0.46, CdA: 0.6, mu: 1.02, brake: 16500, drive: 'rwd', lsd: 0.1, paint: 0x5c9e8f, snd: ['eng-gt', 0.95] },
  sec560: { label: 'MERCEDES 560 SEC', year: 1986, short: '560 SEC', engine: 'V8 5,5 L · 4 marce automatico', hp: 300, kg: 1760, vmax: 250,
    mass: 1835, torque: 455, rpm: 5200, idle: 750, gears: [9.43, 6.18, 3.69, 2.56], wheelR: 0.34, wb: 2.85, tw: 0.78, len: 4.93, wid: 1.95, cg: 0.5, CdA: 0.68, mu: 1.02, brake: 23000, drive: 'rwd', lsd: 0.3, paint: 0x5e4f5a, snd: ['eng-v8', 0.7] },
  // --- Nissan Silvia S13 ---
  // --- SRT Tomahawk X Vision Gran Turismo (concept del 2015 per il videogioco, mai costruita) ---
  // V10 7,0 L + motori elettrici + aria compressa; dati dichiarati da SRT: 2.590 CV, 752 kg; pannelli aerodinamici attivi
  tomahawk: { label: 'SRT TOMAHAWK X VISION GT', year: 2035, short: 'TOMAHAWK X', engine: 'V10 7,0 L ibrido + aria compressa · 7 marce · integrale · aerodinamica attiva', hp: 2590, kg: 752, vmax: 560,
    mass: 830, torque: 2200, rpm: 9200, idle: 1200, gears: [9.6, 6.7, 5.05, 3.98, 3.22, 2.64, 2.2], wheelR: 0.34, wb: 2.9, tw: 0.9, len: 4.9, wid: 2.18, cg: 0.3, CdA: 0.95, ClA: 5.2, mu: 1.75, brake: 42000, drive: 'awd', paint: null, fixed: true,
    activeAero: { down: 0.6, drag: 1.2 }, susp: { springK: 250000, damperC: 12500, arbK: [180000, 90000] }, snd: ['eng-v8', 0.45] },
  // --- Mercedes-AMG GT Black Series Safety Car (vettura di sicurezza ufficiale della F1 dal 2022 a metà 2026) ---
  amgsc: { label: 'MERCEDES-AMG GT BLACK SERIES SAFETY CAR', year: 2022, short: 'SAFETY CAR', engine: 'V8 biturbo 4,0 L · 730 CV · 7 marce doppia frizione · barra luci FIA', hp: 730, kg: 1520, vmax: 325,
    mass: 1600, torque: 800, rpm: 7200, idle: 900, gears: [12.4, 8.0, 5.9, 4.7, 3.85, 3.3, 2.92], wheelR: 0.35, wb: 2.63, tw: 0.82, len: 4.55, wid: 2.05, cg: 0.45, CdA: 0.78, ClA: 1.3, mu: 1.32, brake: 23000, drive: 'rwd', lsd: 0.6, paint: null, fixed: true, snd: ['eng-v8', 0.7] },
  silvia: { label: 'NISSAN SILVIA S13', year: 1990, short: 'SILVIA S13', engine: '4 cilindri turbo 1,8 L CA18DET · 5 marce', hp: 172, kg: 1170, vmax: 225,
    mass: 1245, torque: 226, rpm: 6800, idle: 900, gears: [13.42, 7.68, 5.3, 4.04, 3.4], wheelR: 0.31, wb: 2.475, tw: 0.73, len: 4.47, wid: 1.88, cg: 0.48, CdA: 0.63, mu: 1.0, brake: 15500, drive: 'rwd', lsd: 0.5, paint: null, snd: ['eng-gt', 1.2] },
};
// fisica completa di una stradale dai suoi dati
function roadSpec(d) {
  const a = d.wb / 2, hw = d.wid / 2 - 0.08, L2 = d.len / 2, m = d.mass;
  return {
    label: d.label, road: true,
    geom: { axleF: a, axleR: -a, halfTrack: d.tw, wheelR: d.wheelR, cgHeight: d.cg },
    car: { mass: m, ClA: d.ClA ?? 0.05, CdA: d.CdA, mu: d.mu, torque: d.torque * 0.86, brake: d.brake, ...(d.fan ? { fan: d.fan } : {}) },     // (coppia al banco: alle ruote arriva meno, cambi di marcia compresi)
    inertia: { Iz: m * (d.len * d.len + d.wid * d.wid) / 12 * 1.15, Ipitch: m * d.len * d.len / 14, Iroll: m * 0.33 },
    susp: d.susp || { springK: 60 * m + 15000, damperC: 3.8 * m + 1000, arbK: [45 * m + 5000, 20 * m] },
    steer: 0.88,
    heat: { slide: 30000, roll: 0.07 },
    // auto di serie: radiatore fatto per andare piano a lungo (il calcolo del gioco è da auto da corsa)
    engHeat: 0.3,
    gears: d.gears, rpm: d.rpm, idle: d.idle, ...(d.ev ? { ev: d.ev } : {}),
    ...(d.drive === 'fwd' ? { fwd: true, lsd: 0.25 } : d.drive === 'awd' ? { awd: true, lsd: 0.8 } : { lsd: d.lsd ?? 0.4 }),
    hull: [
      [L2 - 0.06, -hw + 0.08, 'fwL'], [L2 - 0.06, hw - 0.08, 'fwR'], [L2, 0, 'nose'],
      [a, -hw, 'wFL'], [a, hw, 'wFR'], [0, -hw, 'sideL'], [0, hw, 'sideR'], [-a, -hw, 'wRL'], [-a, hw, 'wRR'],
      [-L2 + 0.05, -hw + 0.08, 'rw'], [-L2 + 0.05, hw - 0.08, 'rw'],
    ],
    circles: [[Math.min(a, L2 - hw), hw], [0, hw], [-Math.min(a, L2 - hw), hw]],
    ai: { hazard: [9, 3, 0.0008], follow: 16, pit: 12 },
    ...(d.lineMu ? { lineMu: d.lineMu } : {}),
    ...(d.activeAero ? { activeAero: d.activeAero } : {}),
    dirtyAir: 0.02,
    // pick-up, 4x4 e SUV alti: nel fango e sullo sterrato tengono di più e affondano meno
    offroad: /pick-up|4x4|fuoristrada/i.test(d.engine || '') || (d.drive === 'awd' && d.cg >= 0.58) || d.cg >= 0.68,
  };
}
for (const k of ROAD_NEW) SPECS[k] = roadSpec(ROAD_DB[k]);

// stradali (gomme di serie: niente graining né bolle)
for (const k of ['f40', 'uno', 'mul', 'yar', 'mx5', ...ROAD_NEW]) if (SPECS[k]) SPECS[k].road = true;
// monoposto a ruote scoperte: le ruote si possono toccare tra vetture (ruota contro ruota → decollo)
for (const k of ['f1', 'indy', 'kart', 'r26', 'mp45', 'f2002', 'f2004', 'rb8', 'w11']) if (SPECS[k]) SPECS[k].open = true;
// F1 2026: ali mobili (modalità rettilineo / curva): quanto carico (davanti, dietro) e resistenza si perdono ad ali aperte
if (SPECS.f1) { SPECS.f1.xMode = { downF: 0.3, downR: 0.4, drag: 0.14 }; SPECS.f1.topGear = 4.36; }
// pattino sotto il fondo delle monoposto: altezza da terra a vettura ferma (m) davanti e dietro (assetto picchiato)
for (const k of ['f1', 'indy', 'r26', 'mp45', 'f2002', 'f2004', 'rb8', 'w11']) if (SPECS[k]) SPECS[k].plank = k === 'indy' ? [0.045, 0.065] : [0.036, 0.06];
export const SPEC = SPECS[cls];
// tutte le categorie (gara WEC: Hypercar e GT3 nella stessa gara, ognuna con la sua fisica)
export { SPECS };
