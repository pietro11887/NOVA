import { GEOM, CAR_SCALE, IZ_K } from './carModel.js?v=372';
import { SPEC, IS_F1, IS_R26, CLASSIC } from './vehicle.js?v=372';
import { SURF, SURF_PROPS } from './track.js?v=372';
// gomme da rally per superficie (moltiplicano l'aderenza): asfalto (slick da asciutto), invernali (Sottozero),
// chiodate (con le punte d'acciaio: sul ghiaccio tengono tre volte di più, sull'asciutto scivolano)
export const RALLY_TYRES = {
  asfalto: { [SURF.ROAD]: 1.0, [SURF.WET]: 0.9, [SURF.ICE]: 1.0, [SURF.SNOW]: 1.0 },
  neve: { [SURF.ROAD]: 0.9, [SURF.WET]: 1.02, [SURF.ICE]: 1.75, [SURF.SNOW]: 1.6 },
  chiodate: { [SURF.ROAD]: 0.8, [SURF.WET]: 0.92, [SURF.ICE]: 3.2, [SURF.SNOW]: 1.95 },
};
import { ARCADE } from './driveMode.js?v=68c3b840';
import { WX, wetGrip } from './wx.js?v=de2cc821';

// Dinamica del veicolo: modello a 4 ruote con pneumatici "Pacejka" semplificati,
// ellisse d'attrito, sospensioni molla-smorzatore (beccheggio / rollio / scuotimento),
// trasferimento di carico, aerodinamica (carico e resistenza), motore e cambio a 8 marce.

const G = 9.81, RHO = 1.225;
const tA = { x: 0, y: 0 }, tB = { x: 0, y: 0 }, WSUB = 6;

const TORQUE_CURVE = [ // [rpm, frazione della coppia massima]
  [0, 0.5], [4000, 0.62], [6000, 0.78], [8000, 0.9], [9500, 0.98], [10500, 1.0], [11500, 0.97], [12500, 0.86], [13000, 0.0],
];
function torqueAt(rpm) {
  for (let i = 1; i < TORQUE_CURVE.length; i++) {
    const [r1, t1] = TORQUE_CURVE[i];
    if (rpm <= r1) {
      const [r0, t0] = TORQUE_CURVE[i - 1];
      return t0 + (t1 - t0) * (rpm - r0) / (r1 - r0);
    }
  }
  return 0;
}

// aderenza in funzione di temperatura (finestra ideale ~90–110 °C), usura e spiattellamenti
// mescole: aderenza, velocità di usura, finestra di temperatura
export const COMPOUNDS = {
  S: { name: 'MORBIDA', grip: 1.045, wear: 1.7, tMin: 85, tMax: 105, color: 0xe8322b },
  M: { name: 'MEDIA', grip: 1.0, wear: 1.0, tMin: 90, tMax: 110, color: 0xf5c518 },
  H: { name: 'DURA', grip: 0.965, wear: 0.6, tMin: 95, tMax: 118, color: 0xf2f2f2 },
  // gomme da pioggia: lavorano più fredde (l'acqua le raffredda) e sull'asciutto si consumano in fretta
  I: { name: 'INTERMEDIA', grip: 1.0, wear: 1.3, tMin: 55, tMax: 100, color: 0x2fb84e, wet: true },
  W: { name: 'BAGNATO', grip: 1.0, wear: 1.1, tMin: 45, tMax: 88, color: 0x2a74e8, wet: true },
};
function tyreGrip(w, c = COMPOUNDS.M) {
  const t = w.temp ?? 95;
  const dT = t < c.tMin ? c.tMin - t : t > c.tMax ? t - c.tMax : 0;
  const temp = Math.max(0.8, 1 - 0.00012 * dT * dT);
  // usura: calo lento, poi il "crollo" quando la gomma è finita (oltre ~72%)
  const wr = w.wear || 0;
  const wear = 1 - 0.1 * wr - 0.6 * Math.max(0, wr - 0.72);
  // pressione (sale con la temperatura interna): fuori dal valore giusto l'impronta a terra cambia e si perde grip;
  // graining (gomma fredda che striscia si sbriciola) e blistering (bolle: interno troppo caldo, permanente)
  const pr = w.press ?? 1, pres = Math.max(0.88, 1 - 15 * (pr - 1) * (pr - 1));
  return c.grip * temp * wear * pres * (1 - 0.08 * (w.grain || 0)) * (1 - 0.12 * (w.blister || 0)) * (1 - 0.06 * (w.flat || 0));
}
export { tyreGrip };

// Punti dello scafo usati per le collisioni: [x, y(destra), parte]
// (coordinate del modello, moltiplicate per la scala visiva delle vetture)
// gomme sporche: dopo erba, terra, ghiaia o fango la gomma ha meno grip sull'asfalto finché non si pulisce
// (metri di "fuori" per sporcarla del tutto; sull'asfalto si pulisce in qualche centinaio di metri, prima se pattina)
const DIRT_GRIP = 0.22, DIRT_CLEAN = 450, MARBLE_IN = 1 / 90, MARBLE_COL = [0.06, 0.06, 0.06];
const DIRT_IN = { [SURF.GRASS]: 1 / 40, [SURF.DIRT]: 1 / 30, [SURF.GRAVEL]: 1 / 45, [SURF.MUD]: 1 / 12 };
const DIRT_COL = { [SURF.GRASS]: [0.30, 0.33, 0.12], [SURF.DIRT]: [0.42, 0.29, 0.16], [SURF.GRAVEL]: [0.5, 0.46, 0.38], [SURF.MUD]: [0.33, 0.22, 0.12] };
// gommatura e marbles: sulla traiettoria la pista gommata tiene di più, fuori traiettoria (nelle curve)
// le palline di gomma consumata fanno scivolare. track.rubber = { level, marbles, off (traiettoria per campione), curv }
// olio in pista (track.oil: macchie { x, z, rx, rz, yaw, cover }): fresco si scivola tantissimo, coperto dalla polvere meno
function oilK(p, w) {
  const O = p.track.oil; w.onOil = false;
  if (!O || !O.length) return 1;
  const c = Math.cos(p.yaw), s = Math.sin(p.yaw), wx = p.x + c * w.x - s * w.y, wz = p.z + s * w.x + c * w.y;
  for (const o of O) {
    const dx = wx - o.x, dz = wz - o.z, co = Math.cos(o.yaw), so = Math.sin(o.yaw);
    const u = (dx * co + dz * so) / o.rx, v = (-dx * so + dz * co) / o.rz;
    if (u * u + v * v < 1) { w.onOil = true; return o.cover ? 0.8 : 0.45; }
  }
  return 1;
}
// pioggia: sulla traiettoria le gomme spazzano via l'acqua e si asciuga prima del resto della pista;
// nelle pozzanghere, oltre una certa velocità, la gomma galleggia sul velo d'acqua (acquaplaning) e non tiene più:
// le scanalature delle gomme da bagnato scaricano più acqua e reggono fino a velocità molto più alte
const AQUA_V = { slick: 24, I: 40, W: 55 };   // m/s: ~85, ~145, ~200 km/h nel centro di una pozzanghera profonda
function waterK(p, w, speed) {
  const R = p.track.rubber; let wet = WX.wet;
  if (R && R.dry > 0 && w.pr && w.sf.type <= SURF.SAUSAGE) {
    const off = R.off[w.pr.i];
    if (off !== undefined) { const dl = Math.abs(w.pr.d - off); wet *= 1 - R.dry * (dl < 1.3 ? 1 : dl < 2.6 ? (2.6 - dl) / 1.3 : 0); }
  }
  w.wetL = wet; w.aqua = 0;
  let g = wetGrip(p.compound, speed, wet);
  const P = p.track.puddles;
  // meteo variabile: le pozzanghere si formano solo quando la pista è ben bagnata
  const pk = WX.change ? Math.min(1, Math.max(0, (WX.wet - 0.25) / 0.5)) : 1;
  if (P && P.length && pk > 0 && w.sf.type <= SURF.SAUSAGE) {
    const c = Math.cos(p.yaw), s = Math.sin(p.yaw), wx = p.x + c * w.x - s * w.y, wz = p.z + s * w.x + c * w.y;
    for (const o of P) {
      const dx = wx - o.x, dz = wz - o.z;
      if (dx * dx + dz * dz > o.r2) continue;
      const co = Math.cos(o.yaw), so = Math.sin(o.yaw), u = (dx * co + dz * so) / o.rx, v = (-dx * so + dz * co) / o.rz, q = u * u + v * v;
      if (q >= 1) continue;
      const e = (1 - q) * o.depth * pk;                                       // acqua più alta al centro
      const v0 = (AQUA_V[p.compound === 'I' || p.compound === 'W' ? p.compound : 'slick']) * (1.35 - 0.35 * e);
      const a = Math.min(1, Math.max(0, (speed - v0) / 10)) * (0.55 + 0.45 * e);
      w.aqua = a; w.inPuddle = e;
      g *= (1 - 0.08 * e) * (1 - 0.88 * a);
      return g;
    }
  }
  w.inPuddle = 0;
  return g;
}
// zone delle ali mobili (F1 2026): rettilinei lunghi almeno 300 m (raggio oltre 700 m), con ancora 120 m di dritto davanti
function xZones(track) {
  if (track._xz !== undefined) return track._xz;
  const S = track.samples, n = track.count, st = track.step, ok = new Uint8Array(n);
  if (!S || !n) return (track._xz = null);
  for (let i = 0; i < n; i++) ok[i] = Math.abs(S[i].curv || 0) < 1 / 700 ? 1 : 0;
  const fw = new Float32Array(n), bw = new Float32Array(n);
  for (let r = 0; r < 2; r++) for (let j = n - 1; j >= 0; j--) fw[j] = ok[j] ? (fw[(j + 1) % n] || 0) + 1 : 0;
  for (let r = 0; r < 2; r++) for (let j = 0; j < n; j++) bw[j] = ok[j] ? (bw[(j - 1 + n) % n] || 0) + 1 : 0;
  const Z = new Uint8Array(n);
  for (let i = 0; i < n; i++) Z[i] = ok[i] && fw[i] * st >= 120 && (fw[i] + bw[i] - 1) * st >= 300 ? 1 : 0;
  return (track._xz = Z);
}
function rubberK(R, w) {
  if (!R || !w.pr || w.sf.type > SURF.SAUSAGE) return 1;
  const off = R.off[w.pr.i]; if (off === undefined) return 1;
  const dl = Math.abs(w.pr.d - off);
  if (dl < 1.2) return 1 + 0.04 * R.level;
  if (dl > 2.6) return 1 - 0.12 * R.marbles * Math.min(1, (dl - 2.6) / 1.5) * (R.curv ? R.curv[w.pr.i] : 1);
  return 1;
}
// rimbalzo negli urti (coefficiente di restituzione), dai crash test: nei colpi lenti e di striscio
// carrozzeria, gomme e sospensioni restituiscono gran parte dell'energia (0,4–0,5: si rimbalza via);
// nei colpi forti la scocca si schiaccia e la assorbe (circa 0,1). vn = velocità contro il muro (m/s)
// vt = velocità lungo il muro: negli urti di striscio la scocca si schiaccia molto meno che in un frontale
// (l'energia va soprattutto nello strisciare), quindi si rimbalza di più
export function bounceE(vn, vt = 0) {
  if (vn < 0.25) return 0;                         // appoggiati al muro: niente tremolii
  const glance = Math.min(1, Math.abs(vt) / Math.max(1, 3 * vn));   // 1 = urto di striscio (angolo < ~20°)
  return (0.1 + 0.4 * Math.exp(-vn / 6)) * (1 + 0.6 * glance);
}
const hullOf = sp => sp._hull || (sp._hull = sp.hull.map(([x, y, part]) => [x * CAR_SCALE, y * CAR_SCALE, part]));
// quaternioni [x, y, z, w] per la vettura che vola o si ribalta (coordinate del modello: x avanti, y su, z di lato)
const qAxis = (ax, ay, az, a) => { const s = Math.sin(a / 2); return [ax * s, ay * s, az * s, Math.cos(a / 2)]; };
const qMul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const qRot = (q, v) => {   // ruota il vettore v con il quaternione q
  const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]);
  return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx];
};
const qConj = q => [-q[0], -q[1], -q[2], q[3]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export { qRot };

// Caratteristiche della vettura: monoposto con prestazioni da GT
// (più pesante, meno potente, poco carico aerodinamico: staccate lunghe e scia che conta)
export const CAR = { ...SPEC.car };   // GT3 o F1 (vehicle.js)

export class CarPhysics {
  // spec: la categoria di questa vettura (di solito quella scelta; nella gara WEC anche l'altra)
  constructor(track, spec = SPEC) {
    this.track = track;
    this.spec = spec;
    const main = spec === SPEC, C = spec.car, GM = spec.geom;
    this.baseMass = C.mass;       // vettura + pilota, senza benzina
    this.fuel = 5;                  // kg di benzina
    this.mass = this.baseMass + this.fuel;
    this.Iz = spec.inertia.Iz;
    this.Ipitch = spec.inertia.Ipitch;
    this.Iroll = spec.inertia.Iroll;
    this.a = GM.axleF;            // baricentro -> asse anteriore
    this.b = -GM.axleR;           // baricentro -> asse posteriore
    this.tw = GM.halfTrack;
    this.R = GM.wheelR;
    this.h = GM.cgHeight;
    this.gears = [17.0, 13.6, 11.2, 9.3, 7.8, 6.6, 5.5, 4.55];
    this.reverseRatio = 14;
    this.maxRpm = 12500;
    this.idleRpm = 4000;
    // Renault R26: V8 aspirato fino a 19.000 giri, 7 marce (rapporti più corti per i giri alti)
    // macchine speciali d'epoca: giri e rapporti del loro motore (vehicle.js)
    if (CLASSIC && main) { this.gears = CLASSIC.gears.slice(); this.maxRpm = CLASSIC.rpm; this.idleRpm = CLASSIC.idle; }
    if (spec.gears) { this.gears = spec.gears.slice(); this.maxRpm = spec.rpm; this.idleRpm = spec.idle; }   // kart
    if (spec.topGear) this.gears[this.gears.length - 1] = spec.topGear;   // (F1 2026: ottava più lunga, con le ali aperte si va oltre)
    this.rpmK = this.maxRpm / 12500;   // soglie di cambiata e curva di coppia in proporzione ai giri massimi
    this.peakTorque = C.torque;
    this.powerScale = 1;
    this.otBoost = 0;         // F1 2026: Overtake Mode attivo (energia elettrica in più)
    // batteria (F1 2026): si ricarica in frenata e in rilascio, si spende col Boost quando vuoi
    this.hasErs = main && IS_F1 && !IS_R26;   // la R26 del 2006 non ha batteria né Boost
    this.battery = 1;         // carica 0..1 (4 MJ)
    this.deploy = false;      // Boost richiesto (tasto del giocatore o decisione del bot)
    this.ersOn = 0;           // Boost che sta davvero spingendo
    this.gripScale = 1;
    this.gearLong = 1;
    // inerzia di ruota+gomma e del motore (kg·m²), riportate al battistrada nel calcolo
    this.wheelI = (spec.wheelI || 0.3) / (this.R * this.R);
    this.engI = spec.engI || (IS_F1 && main ? 0.005 : 0.012);
    this.compound = 'M';
    this.inPit = false;             // guidata dalla corsia box (niente fisica)              // rapporti più lunghi per chi ha più potenza             // aderenza extra dei bot più forti (livelli "sovrumani")
    this.dragMul = 1;               // scia: < 1 quando si segue da vicino un'altra vettura
    this.downMul = 1;               // aria sporca: meno carico dietro a un'altra vettura
    this.downMulF = 1;              // ...e ancora un po' meno sull'ala anteriore
    this.damageMode = 'sim';        // sim | reduced | cosmetic (come nei simulatori)
    this.arcade = false;            // guida arcade (driveMode.js)
    this.ClA = C.ClA;             // coefficiente di portanza * area
    this.fanDown = C.fan || 0;    // ventola: carico costante (N)
    this.CdA = C.CdA;
    this.aeroBalance = 0.43;        // quota di carico sull'anteriore
    this.mu = C.mu;               // aderenza pneumatici slick
    this.springK = spec.susp.springK;           // stessa compressione statica con più massa
    this.damperC = spec.susp.damperC;
    this.arbK = spec.susp.arbK.slice();   // barre antirollio ant./post. (più rigida davanti = vettura sottosterzante al limite)
    this.rearGrip = spec.rearGrip ?? 1.1;            // gomme posteriori più larghe
    this.maxBrakeForce = C.brake;
    this.brakeBias = spec.brakeBias ?? 0.57;
    this.wheels = [
      { x: this.a, y: -this.tw }, { x: this.a, y: this.tw },
      { x: -this.b, y: -this.tw }, { x: -this.b, y: this.tw },
    ].map(w => ({
      ...w, fz: 0, comp: 0, ground: 0, groundRaw: 0, surf: SURF.ROAD, slide: 0, spin: 0,
      lock: false, spinning: false, pr: {}, sf: {}, slipAngle: 0, onKerb: false,
    }));
    this.frontW0 = this.frontW = this.b / (this.a + this.b);     // quota del peso sull'asse anteriore
    this.prCG = {};
    this.listeners = { impact: [], crash: [] };
    this.reset(this.track.count - 4, 0);
  }

  on(ev, fn) { this.listeners[ev].push(fn); }
  // G più alti presi (per il controllo medico); sopra i 60 G il pilota va al centro medico
  noteG(g) { if (!(g > 0)) return; this.peakG = Math.max(this.peakG || 0, g); if (g >= 60) this.medicalOut = true; }

  // geometria delle ruote: passo (m) e quota del peso davanti; carreggiate (metà, m) davanti e dietro.
  // Si adatta al modello 3D della vettura, così le ruote della fisica sono esattamente quelle che si vedono.
  setWheelbase(L, fw = this.frontW) {
    this.frontW = fw; this.b = L * fw; this.a = L - this.b;
    this.wheels.forEach((w, i) => { w.x = i < 2 ? this.a : -this.b; });
  }
  setTracks(twF, twR) {
    this.tw = (twF + twR) / 2;
    this.wheels.forEach((w, i) => { w.y = (i % 2 === 0 ? -1 : 1) * (i < 2 ? twF : twR); });
  }

  reset(index, lateral = 0, keepDamage = false) {
    const s = this.track.samples[(index + this.track.count) % this.track.count];
    this.x = s.x + s.nx * lateral; this.z = s.z + s.nz * lateral;
    this.yaw = Math.atan2(s.tz, s.tx);
    this.vx = 0; this.vz = 0; this.yawRate = 0;
    this.y = s.y + this.h; this.vy = 0;
    this.pitch = 0; this.pitchRate = 0; this.roll = 0; this.rollRate = 0;
    this.tumble = null;
    this.steer = 0;
    this.gear = 1; this.rpm = this.idleRpm; this.shiftTimer = 0; this.revTimer = 0;
    this.limiter = false;
    this.hint = index;
    this.speed = 0; this.vxl = 0; this.vyl = 0;
    this.gLat = 0; this.gLong = 0;
    this.lean = 0; this.crashT = 0; this.beachT = 0; this.beached = false; this.slideT = 0; this.airT = 0; this.wheelie = 0; this.stoppie = 0;
    this.kerbVibe = 0; this.floorScrape = 0;
    if (!keepDamage) this.plankWear = 0;
    this.throttleOut = 0;
    this.wheelSpinAngle = 0;
    for (const w of this.wheels) {
      w.comp = 0.013; w.fz = this.mass * G / 4; w.ground = s.y; w.groundInit = true; w.spin = 0;
      if (!keepDamage) { w.temp = 82; w.core = 80; w.wear = 0; w.flat = 0; w.dirt = 0; w.grain = 0; w.blister = 0; }   // gomme già scaldate dalle termocoperte
    }
    if (!keepDamage) { this.engTemp = 95; this.brakeTemp = 400; this.peakG = 0; this.medicalOut = false; }
    if (!keepDamage) this.damage = { fwL: 0, fwR: 0, rw: 0, susp: [0, 0, 0, 0], bend: [0, 0, 0, 0], engine: 0, floor: 0, radiator: 0, gearbox: 0, chassis: 0, sideL: 0, sideR: 0, mirrorL: 0, mirrorR: 0, puncture: [0, 0, 0, 0], punctured: [false, false, false, false], leak: [0, 0, 0, 0], failure: null };
    this.projectAll();
    this.settle();
  }
  // posata sull'asfalto con la sua inclinazione (sopraelevate, salite): ogni ruota alla stessa compressione
  settle() {
    let avg = 0;
    for (const w of this.wheels) { w.ground = w.pr.y + w.sf.h; avg += w.ground / 4; }
    const W4 = this.wheels;
    this.pitch = Math.atan2((W4[0].ground + W4[1].ground) / 2 - (W4[2].ground + W4[3].ground) / 2, this.a + this.b);
    this.roll = Math.atan2((W4[0].ground + W4[2].ground) / 2 - (W4[1].ground + W4[3].ground) / 2, 2 * this.tw);
    if (this.spec.moto || !(Math.abs(this.pitch) < 0.5 && Math.abs(this.roll) < 0.7)) { this.pitch = 0; this.roll = 0; }      // (terreno strano: dritta; la moto si rimette sempre dritta)
    this.y = avg + this.h;
    for (const w of this.wheels) { w.comp = w.ground + this.h + 0.013 - (this.y + w.x * this.pitch - w.y * this.roll); w.groundInit = true; }
  }

  // rimette la vettura in un punto qualsiasi (città: in strada, nella direzione indicata)
  resetAt(x, z, yaw, keepDamage = true) {
    this.reset(this.prCG.i ?? 0, 0, keepDamage);
    this.x = x; this.z = z; this.yaw = yaw;
    this.projectAll();
    this.settle();
  }

  // gomme nuove (pit stop)
  fitTyres(compound) {
    this.compound = compound;
    for (const w of this.wheels) { w.wear = 0; w.flat = 0; w.temp = 78; w.core = 76; w.dirt = 0; w.grain = 0; w.blister = 0; }
    const d = this.damage;
    d.puncture = [0, 0, 0, 0]; d.punctured = [false, false, false, false]; d.leak = [0, 0, 0, 0];
  }

  // riparazione ai box: tutto tranne il motore (che non si cambia in gara)
  repair() {
    const d = this.damage;
    d.fwL = d.fwR = d.rw = d.floor = d.radiator = d.gearbox = d.sideL = d.sideR = d.mirrorL = d.mirrorR = d.chassis = 0;
    d.susp = [0, 0, 0, 0];
    if (d.failure === 'gearbox') d.failure = null;     // cambio sostituito
  }

  // secondi di lavoro per riparare i danni attuali
  repairTime() {
    const d = this.damage;
    let t = 0;
    if (d.fwL + d.fwR > 0.05) t += 3.5;                 // muso / ala anteriore nuova
    if (d.rw > 0.05) t += 4;
    t += Math.max(...d.susp) * 7 + d.floor * 4 + d.radiator * 4 + d.gearbox * 5 + ((d.sideL || 0) + (d.sideR || 0)) * 2 + ((d.mirrorL || 0) + (d.mirrorR || 0)) * 0.8;
    return Math.min(12, t);
  }

  // effetto dei danni sulla guida: 0 con danni solo estetici
  get fx() { return this.damageMode === 'cosmetic' ? 0 : this.arcade ? ARCADE.dmgFx : 1; }

  totalDamage() {
    const d = this.damage;
    // (anche cambio, radiatore, fondo, fiancate e telaio piegato: una vettura accartocciata non è "al 70%")
    return Math.min(1, (d.fwL + d.fwR) * 0.15 + d.rw * 0.2 + d.susp.reduce((a, b) => a + b, 0) * 0.15 + d.engine * 0.4
      + (d.gearbox || 0) * 0.3 + (d.radiator || 0) * 0.15 + (d.floor || 0) * 0.1 + ((d.sideL || 0) + (d.sideR || 0)) * 0.12 + (d.chassis || 0) * 0.6 + (d.failure ? 0.35 : 0));
  }

  projectAll() {
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    // città: la quota della vettura sceglie la strada giusta dove due passano una sopra l'altra (tunnel, ponti)
    if (this.track.town) this.track.yHint = Number.isFinite(this.y) ? this.y - (this.h || 0.3) : null;
    this.track.project(this.x, this.z, this.hint, this.prCG);
    this.hint = this.prCG.i;
    for (const w of this.wheels) {
      const wx = this.x + cy * w.x - sy * w.y;
      const wz = this.z + sy * w.x + cy * w.y;
      this.track.project(wx, wz, this.hint, w.pr, 6);
      this.track.surface(w.pr, w.sf);
    }
  }

  // passo da GT (2,6 m): angoli più piccoli per la stessa curvatura che con il passo lungo
  // in più sotto i ~55 km/h: tornanti come La Source o Monaco (raggio ~10 m) si fanno senza andare larghi
  // arcade: più aderenza = curve più strette alla stessa velocità, quindi anche più sterzo
  maxSteer(v) {
    const sp = this.spec || SPEC;
    const base = (sp.steer * (0.33 / (1 + v / 18.5) + 0.014)) * (this.arcade ? ARCADE.grip : 1) + 0.14 * Math.max(0, 1 - v / 16);
    // GT: oltre ~70 km/h l'angolo massimo cala fino a steerHi (da ~160 km/h in su)
    return sp.steerHi ? base * (1 - (1 - sp.steerHi) * Math.max(0, Math.min(1, (v - 20) / 25))) : base;
  }

  step(dt, inp) {
    this.inSteer = inp.steer || 0; this.inThrottle = inp.throttle || 0; this.inBrake = inp.brake || 0;   // comandi (scatola nera)
    if (this.spec.moto && this.crashT > 0) { this.crashStep(dt); return; }
    if (this.tumble) { this.tumbleStep(dt); return; }
    // la benzina si consuma: la vettura si alleggerisce durante la gara
    this.fuel = Math.max(0, this.fuel - dt * (0.004 + 0.05 * Math.max(0, inp.throttle)) * (this.rpm / 12000 / this.rpmK) * (this.spec.fuelUse ?? 1));
    this.mass = this.baseMass + this.fuel;
    const m = this.mass, dmg = this.damage, A = this.arcade;
    // arcade: controllo trazione e ABS sempre attivi
    const tcOn = A || inp.tc, absOn = A || inp.abs;
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    // velocità nel riferimento vettura
    const vxl = this.vx * cy + this.vz * sy;
    const vyl = -this.vx * sy + this.vz * cy;
    const r = this.yawRate;
    const speed = Math.hypot(this.vx, this.vz);
    this.vxl = vxl; this.vyl = vyl; this.speed = speed;

    // --- comandi ---
    let throttle = inp.throttle, brake = inp.brake;
    // freno a mano (stradali): blocca le ruote dietro e stacca la frizione, per le derapate
    const hand = speed > 1 ? (inp.handbrake || 0) : 0;
    this.handT = hand > 0.5 ? 1.2 : Math.max(0, (this.handT || 0) - dt);
    if (this.gear === -1) { const t = throttle; throttle = brake; brake = t; }
    // retromarcia automatica: freno tenuto a vettura ferma
    if (this.gear === 1 && speed < 0.8 && inp.brake > 0.5 && inp.throttle < 0.05) {
      this.revTimer += dt; if (this.revTimer > 0.5) { this.gear = -1; this.revTimer = 0; }
    } else if (this.gear === -1 && speed < 0.8 && inp.throttle > 0.3) {
      this.gear = 1;
    } else this.revTimer = 0;

    const targetSteer = inp.steer * this.maxSteer(speed);
    this.steer += (targetSteer - this.steer) * Math.min(1, dt * ((this.human && this.spec.steerRate) || 14));

    // --- cambio ---
    if (this.shiftTimer > 0) this.shiftTimer -= dt;
    if (this.gear > 0) {
      const gb = dmg.gearbox * this.fx;
      if (inp.shiftUp && this.gear < this.gears.length) { this.gear++; this.shiftTimer = 0.05 + gb * 0.25; }
      if (inp.shiftDown && this.gear > 1) {
        const nr = Math.abs(vxl) / this.R * this.gears[this.gear - 2] / this.gearLong * 60 / (2 * Math.PI);
        if (nr < this.maxRpm + 300) { this.gear--; this.shiftTimer = 0.04; }
      }
      if (inp.autoGear) {
        // (come un cambio automatico vero decide con la velocità della vettura, non con i giri: se le ruote pattinano
        //  nel fango o sull'erba i giri salgono ma la macchina non va, e non deve salire di marcia)
        const rg = this.gear >= 1 ? Math.abs(vxl) / this.R * this.gears[this.gear - 1] / this.gearLong * 60 / (2 * Math.PI) : this.rpm;
        const rpmA = Math.min(this.rpm, Math.max(rg, this.idleRpm));
        if (this.gear < this.gears.length && this.shiftTimer <= 0 && rg > 0.8 * this.rpm && ((this.rpm > 11850 * this.rpmK && throttle > 0.2) || this.rpm > 12400 * this.rpmK)) { this.gear++; this.shiftTimer = 0.05 + gb * 0.25; }
        else if (this.gear > 1 && this.shiftTimer <= 0) {
          const nr = Math.abs(vxl) / this.R * this.gears[this.gear - 2] / this.gearLong * 60 / (2 * Math.PI);
          const low = (throttle > 0.5 ? 7200 : 8600) * this.rpmK;
          if (rpmA < low && nr < 11300 * this.rpmK) { this.gear--; this.shiftTimer = 0.04; }
        }
      }
    }

    // --- motore ---
    const ratio = this.gear === -1 ? -this.reverseRatio : this.gears[this.gear - 1] / this.gearLong;
    // il motore gira con le ruote posteriori (se pattinano, i giri salgono con loro)
    const dw = this.spec.fwd ? 0 : 2, rearU = this.spec.awd ? this.wheels.reduce((t, w) => t + Math.abs(w.spin), 0) / 4 : (Math.abs(this.wheels[dw].spin) + Math.abs(this.wheels[dw + 1].spin)) / 2;
    // (il piccolo slittamento normale della gomma che spinge, 1–2%, non si conta: si sente solo il pattinamento vero)
    let rpmWheel = Math.max(Math.abs(vxl), rearU - 0.025 * Math.abs(vxl)) / this.R * Math.abs(ratio) * 60 / (2 * Math.PI);
    let rpmTarget = rpmWheel;
    const clutchSlip = this.gear === 1 || this.gear === -1;
    if (clutchSlip) rpmTarget = Math.max(rpmWheel, this.idleRpm + throttle * 5500 * this.rpmK);
    rpmTarget = Math.max(this.idleRpm, rpmTarget);
    this.rpm += (Math.min(this.maxRpm + 400, rpmTarget) - this.rpm) * Math.min(1, dt * 20);
    this.limiter = this.rpm >= this.maxRpm - 50;
    const dfx = this.fx;
    // batteria (F1 2026: 4 MJ utili, MGU-K fino a 350 kW). Come nelle F1 vere:
    // - guidando, il motore elettrico spinge sempre un po' (fa parte della potenza normale) e la carica
    //   scende piano a gas aperto; oltre ~290 km/h la spinta elettrica si riduce e quasi non consuma;
    // - in frenata e in rilascio si recupera (in un giro si recupera circa quanto si spende);
    // - scarica del tutto, si perde la parte elettrica della potenza (circa -9%);
    // - il Boost (tuo o dei bot) dà potenza in più (al massimo +150 kW) e consuma di più:
    //   da piena dura circa 18 s di gas a fondo.
    let eMul = 1;
    this.ersOn = 0;
    if (this.hasErs) {
      const v = Math.abs(vxl), k = Math.min(1, v / 35), fast = v > 80;
      const full = throttle > 0.5 && this.gear > 0;
      this.ersOn = this.deploy && this.battery > 0 && full ? 1 : 0;
      if (full && this.battery > 0) this.battery = Math.max(0, this.battery - dt * throttle * ((fast ? 0.008 : 1 / 32) + (this.ersOn ? 1 / 42 : 0)));
      if (this.battery < 1) this.battery = Math.min(1, this.battery + (brake * 0.13 + (throttle < 0.05 ? 0.03 : 0)) * k * dt);
      if (this.battery <= 0) eMul = 0.91;
    }
    // (elettrica, Tesla: tutta la coppia da fermo fino a spec.ev giri, poi potenza costante)
    const tq = this.spec.ev ? Math.min(1, this.spec.ev / Math.max(1, this.rpm)) : torqueAt(this.rpm / this.rpmK);
    let torque = tq * this.peakTorque * this.powerScale * eMul * (1 + 0.12 * this.ersOn + 0.1 * this.otBoost) * throttle * (1 - dmg.engine * 0.6 * dfx);
    if (dmg.failure && dfx) torque *= dmg.failure === 'engine' ? 0 : 0.35;   // guasto meccanico
    if (this.rpm >= this.maxRpm) torque = 0;
    if (throttle < 0.05 && this.gear > 0) torque = -(35 + this.rpm / this.rpmK * 0.0045) * (A ? ARCADE.engineBrake : 1);
    if (this.shiftTimer > 0) torque *= 0.1;
    // temperatura motore: sale col carico, il radiatore danneggiato raffredda meno
    const heat = 6 * throttle * (this.rpm / ((IS_R26 && this.spec === SPEC) || this.spec.gears ? this.maxRpm - 1000 : 12000)) * (this.spec.engHeat ?? 1);
    // (dietro un'altra vettura l'aria che entra nei radiatori è già calda e lenta: in scia il motore scalda;
    //  le pance laterali ammaccate chiudono le prese d'aria del loro lato)
    const sideOpen = 1 - 0.4 * ((dmg.sideL || 0) + (dmg.sideR || 0)) * dfx;
    const cool = (this.engTemp - 60) * (0.02 + 0.0012 * speed) * (1 - 0.75 * dmg.radiator * dfx) * sideOpen * (1 - 0.45 * (this.hotAir || 0));
    this.engTemp = Math.min(155, this.engTemp + (heat - cool) * dt);
    if (this.engTemp > 128 && dfx && !A) dmg.engine = Math.min(1, dmg.engine + (this.engTemp - 128) * 0.0006 * dt);
    // oltre ~135 °C il motore può rompersi (guasto: si ferma e perde olio)
    if (this.engTemp > 135 && dfx && !A && !dmg.failure && this.damageMode === 'sim' && Math.random() < (this.engTemp - 135) * 0.004 * dt) {
      dmg.failure = 'engine';
      for (const fn of this.listeners.crash) fn({ failure: 'engine', overheat: true });
    }
    let driveForce = torque * ratio * 0.92 / this.R;
    if (this.gear === -1) driveForce = Math.max(driveForce, -2500);
    if (Math.abs(vxl) < 0.5 && throttle < 0.05) driveForce = 0;
    this.throttleOut = throttle;

    // --- aerodinamica ---
    // carico solo andando avanti (prima contava anche all'indietro); la resistenza dell'aria in tutti e due i versi
    const qd = 0.5 * RHO * vxl * vxl, q = vxl > -5 ? qd : 0;
    const fwD = (dmg.fwL + dmg.fwR) / 2 * dfx;
    const floorL = 1 - 0.12 * dmg.floor * dfx, floorLR = 1 - 0.4 * dmg.floor * dfx;   // fondo rotto: si perde soprattutto il carico dietro (diffusore)
    // ala anteriore asimmetrica: il lato rotto perde carico e la vettura tira da una parte
    // ventola (Red Bull X2010): risucchia la vettura a terra con la stessa forza a ogni velocità (anche da ferma)
    const fan = this.fanDown || 0;
    const fBase = q * this.ClA * this.aeroBalance * this.downMul * this.downMulF * floorL * 0.5 + fan * 0.45 * 0.5;
    const downFL = fBase * (1 - 0.7 * dmg.fwL * dfx), downFR = fBase * (1 - 0.7 * dmg.fwR * dfx);
    let downF = downFL + downFR;
    let downR = q * this.ClA * (1 - this.aeroBalance) * (1 - 0.7 * dmg.rw * dfx) * this.downMul * floorLR + fan * 0.55;
    // all'indietro (dopo un testacoda) l'aria entra sotto il fondo dal diffusore e solleva la vettura, soprattutto
    // dietro: più carico ha la vettura andando avanti, più si solleva (F1, prototipi: come la Mercedes a Le Mans '99)
    if (vxl < -15 && !this.spec.moto) {
      const lift = qd * Math.max(0.3, 0.8 * this.ClA) * Math.min(1, (-vxl - 15) / 15);
      downF -= 0.3 * lift; downR -= 0.7 * lift;
    }
    // (i cavalli in più dei bot forti servono ad accelerare, non a superare la tua velocità massima:
    //  la resistenza cresce con loro, così in fondo al rettilineo si arriva alla stessa velocità)
    // aerodinamica attiva (SRT Tomahawk): in frenata flap, spoiler e pannelli laterali si alzano: tanto più carico
    // (si frena più forte, gomme schiacciate a terra) e tanta resistenza (fanno da paracadute); in rettilineo si chiudono
    const AA = this.spec.activeAero;
    if (AA) {
      const want = brake > 0.15 && vxl > 12 ? Math.min(1, brake * 1.5) : 0, cur = this.aeroOpen || 0;
      this.aeroOpen = cur + (want - cur) * Math.min(1, dt * (want > cur ? 9 : 4));
      downF *= 1 + AA.down * 0.8 * this.aeroOpen; downR *= 1 + AA.down * 1.2 * this.aeroOpen;
    }
    // F1 2026: ali mobili. Nei rettilinei (zone della pista) i flap di ala anteriore e posteriore si appiattiscono
    // ("modalità rettilineo"): meno resistenza e meno carico; appena si frena, si alza il piede o si sterza tornano
    // inclinati ("modalità curva"). Tutti, sempre: non serve essere in scia come col vecchio DRS
    const XA = this.spec.xMode;
    if (XA) {
      const Z = xZones(this.track), i = this.prCG.i;
      const want = Z && Z[i] && brake < 0.05 && throttle > 0.85 && Math.abs(this.steer) < 0.05 && vxl > 28 && !this.inPit && !(dmg.rw > 0.5) ? 1 : 0;
      const cur = this.xMode || 0;
      this.xMode = cur + (want - cur) * Math.min(1, dt * (want > cur ? 5 : 14));
      downF *= 1 - XA.downF * this.xMode; downR *= 1 - XA.downR * this.xMode;
    }
    const drag = qd * (this.CdA * (XA ? 1 - XA.drag * this.xMode : 1) - 0.2 * dmg.rw * dfx + 0.1 * fwD + (AA ? AA.drag * this.aeroOpen : 0)) * this.dragMul * Math.max(1, this.powerScale);
    // moto: oltre ~1 g di spinta la ruota davanti si alza (l'anti-impennata taglia la coppia)
    this.wheelie = 0;
    if (this.spec.moto && driveForce > 0) {
      const cap = this.spec.moto.wheelie * m * G + drag;
      if (driveForce > cap) { this.wheelie = Math.min(1, (driveForce - cap) / (m * G * 4)); driveForce = cap; }
    }
    // la gomma forata si sgonfia in pochi secondi
    for (let k = 0; k < 4; k++) if (dmg.punctured[k] && dmg.puncture[k] < 1) dmg.puncture[k] = Math.min(1, dmg.puncture[k] + dt / 4);
    // foratura lenta (taglio da un pezzo di carbonio): la gomma si sgonfia piano piano, più in fretta andando forte;
    // a metà pressione la carcassa cede e diventa una foratura vera
    if (dmg.leak) for (let k = 0; k < 4; k++) {
      if (!dmg.leak[k] || dmg.punctured[k]) continue;
      const was = dmg.puncture[k];
      dmg.puncture[k] = Math.min(0.55, was + dmg.leak[k] * dt * (0.4 + speed / 50));
      if (was < 0.12 && dmg.puncture[k] >= 0.12) for (const fn of this.listeners.impact) fn({ impact: 0, part: 'slowleak', wheel: k, x: this.x, y: this.y, z: this.z, nx: 0, nz: 0, scrape: 0 });
      if (dmg.puncture[k] >= 0.55) {
        dmg.punctured[k] = true;
        for (const fn of this.listeners.impact) fn({ impact: 0, part: 'puncture', wheel: k, x: this.x, y: this.y, z: this.z, nx: 0, nz: 0, scrape: 0 });
      }
    }

    // --- sospensioni: altezza del terreno sotto ogni ruota ---
    this.projectAll();
    // rottami in pista (pezzi staccati): rialzo sotto la ruota e meno aderenza
    if (this.hazards) this.hazards(this);
    let sumFz = 0, pitchM = 0, rollM = 0;
    let vibe = 0;
    // quanto sale o scende la strada sotto la vettura in questo passo (pendenza × velocità): il filtro qui sotto
    // la segue subito, se no in discesa veloce il terreno "visto" restava indietro (18 cm a 400 km/h sul 7%)
    const pc = this.prCG, gDy = pc && pc.slope ? pc.slope * (this.vx * pc.tx + this.vz * pc.tz) * dt : 0;
    for (let i = 0; i < 4; i++) {
      const w = this.wheels[i];
      const raw = w.pr.y + w.sf.h + (w.debrisH || 0);
      // il pneumatico "filtra" le asperità più piccole (le nervature del cordolo)
      w.ground += gDy;
      w.ground += (raw - w.ground) * Math.min(1, dt * 45);
      w.onKerb = w.sf.type === SURF.KERB || w.sf.type === SURF.SAUSAGE;
      if (w.onKerb) vibe += Math.min(1, speed / 25) * (w.sf.type === SURF.SAUSAGE ? 1.8 : 1);
      if (w.debrisH) vibe += Math.min(1.5, speed / 20) * 1.4;
      else if (w.sf.type === SURF.GRASS || w.sf.type === SURF.GRAVEL) vibe += Math.min(1, speed / 30) * 0.5;
      const cornerY = this.y + w.x * this.pitch - w.y * this.roll;
      const comp = w.ground + this.h + 0.013 - cornerY;
      const compRate = (comp - w.comp) / dt;
      w.comp = comp;
      w.compRate = compRate;
    }
    for (const w of this.wheels) vibe += w.flat * Math.min(1, speed / 30) * 0.8;
    this.kerbVibe = vibe;
    for (let axle = 0; axle < 2; axle++) {
      const L = this.wheels[axle * 2], Rw = this.wheels[axle * 2 + 1];
      const arb = this.arbK[axle] * (L.comp - Rw.comp);
      for (const [w, sgn] of [[L, 1], [Rw, -1]]) {
        // smorzatore digressivo (valvole di sfogo): limita i picchi sui cordoli
        const cr = Math.max(-0.9, Math.min(0.9, w.compRate));
        let f = this.springK * w.comp + this.damperC * cr + sgn * arb;
        if (w.comp > 0.075) f += this.springK * 8 * (w.comp - 0.075);      // tampone di fine corsa
        if (w.comp <= 0) f = 0;                                               // ruota sollevata
        w.fz = Math.max(0, f);
      }
    }
    for (const w of this.wheels) {
      sumFz += w.fz;
      pitchM += w.x * w.fz;
      rollM += -w.y * w.fz;
    }
    pitchM += -downF * this.a + downR * this.b;
    rollM += 0.6 * (downFR - downFL);

    // --- fondo e pattino (monoposto) ---
    // L'altezza del fondo da terra scende con le sospensioni compresse (carico aerodinamico, frenate) e con il beccheggio;
    // sui cordoli a salsicciotto e sui dossi il terreno sotto il centro della vettura è più alto che sotto le ruote.
    // Dove tocca: scintille, il pattino (tavola sotto il fondo) si consuma e frena un po'. Oltre 1 mm consumato: squalifica.
    let floorDrag = 0;
    this.floorScrape = 0;
    const PL = this.spec.plank;
    if (PL && !A && !this.inPit) {
      const W = this.wheels, L = this.a + this.b, k0 = m * G / (2 * L * this.springK);
      const dF = (W[0].comp + W[1].comp) / 2 - k0 * this.b, dR = (W[2].comp + W[3].comp) / 2 - k0 * this.a;
      const rg = w => w.pr.y + w.sf.h, gF = (rg(W[0]) + rg(W[1])) / 2, gR = (rg(W[2]) + rg(W[3])) / 2;
      // terreno sotto il baricentro (al centro della vettura) rispetto alla retta tra i due assi
      const sfC = this._sfC || (this._sfC = {}), prC = this.prCG;
      let bumpC = 0;
      if (prC && prC.y !== undefined) { this.track.surface(prC, sfC); if (sfC.type <= SURF.SAUSAGE) bumpC = Math.min(0.06, Math.max(0, prC.y + sfC.h - (gR + (gF - gR) * this.b / L))); }
      const fl = this._floor || (this._floor = { pen: [0, 0, 0] });
      const pts = [[this.a * 0.55, 0], [0, bumpC], [-this.b * 0.8, 0]];
      for (let j = 0; j < 3; j++) {
        const x = pts[j][0], t = (x + this.b) / L;
        const clr = PL[1] + (PL[0] - PL[1]) * t - (dR + (dF - dR) * t) - pts[j][1];
        const pen = -clr, rate = (pen - fl.pen[j]) / dt; fl.pen[j] = pen;
        if (pen <= 0) continue;
        const F = Math.min(2.5 * m * G, this.springK * 10 * pen + this.damperC * 3 * Math.max(0, rate));
        sumFz += F; pitchM += x * F;
        floorDrag += 0.25 * F;
        this.floorScrape += F;
        // usura del pattino (mm): cresce con la forza e la velocità di strisciamento
        this.plankWear = (this.plankWear || 0) + F * speed * dt * 3e-7;
        // botte violente (cordoli a salsicciotto presi forte, dossi in velocità): il fondo si crepa
        if (F > 1.6 * m * G && speed > 30 && dfx) dmg.floor = Math.min(1, dmg.floor + (F / (m * G) - 1.6) * speed * dt * 0.004 * this.dmgScale);
      }
    }

    // --- pneumatici ---
    let Fxb = 0, Fyb = 0, Mz = 0;
    // freni: si scaldano frenando, raffreddano con l'aria; oltre ~950 °C perdono efficacia
    const brakeFade = !A && this.brakeTemp > 950 ? Math.max(0.7, 1 - (this.brakeTemp - 950) / 1000) : 1;
    let brakeF = brake * this.maxBrakeForce * brakeFade * (A ? ARCADE.brake : 1);
    this.stoppie = 0;
    if (this.spec.moto) { const cap = this.spec.moto.stoppie * m * G; if (brakeF > cap) { this.stoppie = Math.min(1, (brakeF - cap) / (m * G)); brakeF = cap; } }
    const wetOn = WX.wet > 0;
    this.brakeTemp += (brake * speed * 1.4 - (this.brakeTemp - 200) * (0.004 + 0.0006 * speed)) * dt * 4;
    for (let i = 0; i < 4; i++) {
      const w = this.wheels[i];
      const front = i < 2;
      // ruota storta: convergenza sbagliata (verso dentro o fuori, a caso per ogni urto): la vettura tira da una parte
      const toe = ((dmg.bend && dmg.bend[i]) || (i % 2 === 0 ? -1 : 1)) * dmg.susp[i] * 0.06 * dfx;
      const delta = (front ? this.steer : 0) + toe;
      const cd = Math.cos(delta), sd = Math.sin(delta);
      const wvx = vxl - r * w.y, wvy = vyl + r * w.x;
      const vlong = wvx * cd + wvy * sd;
      const vlat = -wvx * sd + wvy * cd;
      const props = SURF_PROPS[w.sf.type] || SURF_PROPS[0];
      // fuori dall'asfalto i fuoristrada (pick-up, 4x4) tengono di più; nelle pozzanghere di fango si scivola ancora di più
      // gomme da rally (Monte Carlo): asfalto, invernali o chiodate: la presa cambia molto col fondo
      const rtK = this.rallyTyre ? (RALLY_TYRES[this.rallyTyre] || RALLY_TYRES.neve)[w.sf.type] ?? 1 : 1;
      const offK = (w.sf.type === SURF.DIRT || w.sf.type === SURF.MUD || w.sf.type === SURF.SNOW ? (this.spec.offroad ? (w.sf.type === SURF.MUD ? 1.5 : 1.15) : 1) : w.sf.type === SURF.GRASS && this.spec.offroad ? 1.12 : 1) * (w.sf.puddle ? 0.82 : 1);
      const load = w.fz;
      if (A) { w.temp = 95; w.flat = 0; }   // arcade: gomme sempre in temperatura, niente spiattellamenti
      const loadSens = Math.max(0.62, 1 - 0.07 * (load / (m * G * 0.25) - 1));
      const mu = this.mu * this.gripScale * (front ? 1 : this.rearGrip) * (A ? ARCADE.grip * (front ? 1 : ARCADE.rear) : 1) * props.grip * offK * rtK * (w.sf.type === SURF.GRAVEL && !this.spec.offroad ? 0.3 + 0.7 * Math.min(1, speed / 8.3) : 1) * oilK(this, w) * rubberK(this.track.rubber, w) * (1 - (w.debrisGrip || 0)) * (w.dirt > 0 && (w.sf.type <= SURF.SAUSAGE || w.sf.type === SURF.WET) ? 1 - DIRT_GRIP * w.dirt * (A ? 0.5 : 1) : 1) * loadSens * (1 - 0.35 * dmg.susp[i] * dfx) * (1 - 0.7 * dmg.puncture[i] * dfx) * tyreGrip(w, COMPOUNDS[this.compound]) * (wetOn ? waterK(this, w, speed) * (w.sf.type >= 2 ? 1 - 0.25 * WX.wet : w.sf.type === 1 ? 1 - 0.18 * WX.wet : 1) : 1);
      const Fmax = mu * load;

      // Ogni ruota ha la sua velocità di rotazione (w.spin = velocità della superficie del battistrada, m/s):
      // la spinta del motore e i freni la fanno accelerare o rallentare, la gomma sull'asfalto la riporta
      // verso la velocità della vettura. La differenza (slittamento) decide quanta forza dà la gomma:
      // il massimo con ~10% di slittamento, poi cala (ruota che pattina o bloccata).
      const alpha = Math.atan2(vlat, Math.max(Math.abs(vlong), 3));
      w.slipAngle = alpha;
      const vRef = Math.max(Math.abs(vlong), 3);
      // forza combinata (longitudinale + laterale) per una data velocità della ruota
      const tyre = (u, out) => {
        const kap = (u - vlong) / vRef, sg = Math.hypot(kap, alpha);
        if (sg < 1e-6) { out.x = 0; out.y = 0; return out; }
        const f = Fmax * Math.sin(1.65 * Math.atan(12 * sg)) / sg;
        out.x = f * kap; out.y = -f * alpha; return out;
      };
      // spinta alla ruota (le due posteriori si dividono la coppia, come un differenziale aperto)
      // (trazione anteriore, Fiat Uno: spingono le due ruote davanti)
      // (trazione integrale, Lancia Delta: 45% davanti e 55% dietro, autobloccanti su tutti e due gli assi)
      const awd = !!this.spec.awd, driven = awd || (this.spec.fwd ? front : !front), a0 = awd ? (front ? 0 : 2) : this.spec.fwd ? 0 : 2;
      let drive = driven ? driveForce / 2 * (awd ? (front ? 0.45 : 0.55) : 1) : 0;     // (integrale: la coppia si divide tra i due assi)
      if (driven) {
        // differenziale autobloccante: in uscita di curva la ruota interna (scarica) non pattina da sola,
        // la coppia passa a quella esterna; in rilascio un po' di blocco tiene stabile il posteriore
        const du = this.wheels[a0].spin - this.wheels[a0 + 1].spin;
        const lim = (250 + (driveForce > 0 ? 0.45 : 0.25) * Math.abs(driveForce)) * (this.spec.lsd ?? 1);
        const lock = Math.max(-lim, Math.min(lim, 2500 * du));
        drive += i === a0 ? -lock : lock;
      }
      let bf = brakeF * (front ? this.brakeBias : 1 - this.brakeBias) / 2;
      const hb = !front && hand > 0 ? hand * Math.max(this.maxBrakeForce * 0.35, m * G * 0.8) : 0;
      if (hb && driven) drive = 0;
      // gli aiuti elettronici non chiedono alla gomma più di quanto può dare (lasciando margine in curva)
      const fyPure = Fmax * Math.sin(1.65 * Math.atan(12 * Math.abs(alpha)));
      const fxAid = Math.sqrt(Math.max(0, Fmax * Fmax - fyPure * fyPure)) * 0.92 + Fmax * 0.06;
      w.tcActive = false;
      if (tcOn && drive * Math.sign(vlong || 1) > 0 && Math.abs(drive) > fxAid && throttle > 0.05) { drive = Math.sign(drive) * fxAid; w.tcActive = true; }
      // l'ABS conta anche il freno motore sulle ruote dietro (scalate comprese)
      if (absOn && Math.abs(vlong) > 1.5) {
        const sv = Math.sign(vlong), eb = Math.max(0, -drive * sv);
        if (bf + eb > fxAid) { bf = Math.max(0, fxAid - eb); if (eb > fxAid) drive = -sv * fxAid; }
      }
      // e se la ruota sta già slittando troppo (pattina o si sta bloccando) la rilasciano finché non riprende
      const kap0 = (w.spin - vlong) / vRef;
      if (tcOn && kap0 > 0.13 && drive * Math.sign(vlong || 1) > 0) { drive *= Math.max(0, 1 - (kap0 - 0.13) * 8) * 0.6; w.tcActive = true; }
      if (absOn && Math.abs(vlong) > 1.5 && kap0 * Math.sign(vlong) < -0.13) { bf *= Math.max(0, 1 - (-kap0 * Math.sign(vlong) - 0.13) * 8) * 0.6; if (drive * Math.sign(vlong) < 0) drive = 0; }
      bf += hb;
      // inerzia della ruota (riportata alla superficie del battistrada); quelle dietro trascinano anche il motore
      const Iw = this.wheelI + (front || this.shiftTimer > 0 ? 0 : 0.5 * this.engI * ratio * ratio / (this.R * this.R));
      // passo implicito (stabile anche con la ruota leggera): si linearizza la forza della gomma
      // (in più passettini: la ruota è leggera e reagisce molto in fretta)
      let u1 = w.spin;
      if (load <= 0) u1 += dt * drive / Iw - Math.sign(u1) * Math.min(Math.abs(u1), dt * bf / Iw);   // ruota sollevata
      else for (let sub = 0, h = dt / WSUB; sub < WSUB; sub++) {
        const F0 = tyre(u1, tA).x, k = Math.max(0, (tyre(u1 + 0.05, tB).x - F0) / 0.05);
        u1 += h * (drive - F0) / (Iw + h * k);
        // il freno si oppone alla rotazione: se basta a fermarla, la ruota si blocca
        const db = h * bf / (Iw + h * k);
        if (Math.abs(u1) <= db) u1 = 0; else u1 -= Math.sign(u1) * db;
      }
      w.spin = u1;
      tyre(u1, tA);
      let fxOut = tA.x, fyOut = tA.y;
      const kap = (u1 - vlong) / vRef;
      w.lock = Math.abs(vlong) > 1.5 && (u1 === 0 || kap < -0.45);
      w.spinning = !front && kap > 0.2 && Math.abs(vlong) < 90;
      // resistenza al rotolamento (e ghiaia) direttamente sulla vettura
      let roll = (props.roll * (offK > 1 ? 0.35 : 1) + 0.08 * dmg.puncture[i] * dfx) * load + (w.sf.type === SURF.GRAVEL ? (this.spec.offroad ? 0.01 : 0.022) * load * Math.abs(vlong) : 0) + (w.inPuddle ? 0.012 * w.inPuddle * load * Math.min(30, Math.abs(vlong)) / 10 : 0);
      // ghiaia: le vetture basse ci affondano con il fondo (frena sempre, non solo in velocità)
      if (w.sf.type === SURF.GRAVEL && !this.spec.offroad && (this.spec.cg || this.h) < 0.5) roll += 0.1 * load;
      if (w.sf.type === SURF.MUD) {
        // fango: le ruote affondano e il fango tira di più quanto più si va forte; le auto basse ci strisciano con la pancia;
        // nelle pozzanghere si affonda di più. I fuoristrada (ruote grandi, assetto alto) ne soffrono molto meno.
        const sink = (w.sf.puddle ? 0.09 : 0) + (this.spec.offroad ? 0 : (this.spec.cg || 0.5) < 0.5 ? 0.09 : 0.03);
        roll += (sink + 0.006 * Math.abs(vlong)) * load * (this.spec.offroad ? 0.35 : 1);
      }
      const stopCap = Math.abs(vlong) * m / 4 / dt * 0.5;
      fxOut -= Math.sign(vlong) * Math.min(roll, stopCap);
      // da fermi con il freno tirato la vettura sta ferma
      if (Math.abs(vlong) < 0.6 && bf > 0 && Math.abs(drive) < bf) fxOut -= Math.sign(vlong) * Math.min(bf, stopCap);
      // intensità di slittamento (per suoni, fumo e segni sull'asfalto)
      const over = Math.max(0, Math.abs(alpha) - 0.1) * 5 + Math.max(0, Math.abs(kap) - 0.15) * 2;
      w.slide = Math.min(1, (w.lock ? 1 : 0) + over) * Math.min(1, speed / 6);
      if (load <= 0) w.slide = 0;
      // temperatura e usura: il calore viene dallo strisciamento
      const slipV = Math.abs(vlat) + Math.abs(w.spin - vlong) * (w.lock || w.spinning ? 0.6 : 0.3);
      const power = (Math.abs(fyOut) + Math.abs(fxOut)) * slipV;
      // calore = strisciamento + isteresi della gomma che rotola sotto carico; si raffredda con l'aria
      w.temp += (power / this.spec.heat.slide + this.spec.heat.roll * speed * Math.pow(Math.max(0, load) / 3000, 0.25) - (w.temp - 28 + 14 * WX.wet) * (0.02 + 0.0006 * speed) * (1 + 0.7 * WX.wet)) * dt;
      // carcassa: si scalda e si raffredda lentamente dietro al battistrada; la pressione la segue
      const cc = COMPOUNDS[this.compound], mid = (cc.tMin + cc.tMax) / 2;
      w.core = (w.core ?? w.temp) + (w.temp - (w.core ?? w.temp)) * Math.min(1, dt * 0.12);
      w.press = (w.core + 273) / (mid + 273);
      // (solo gomme da corsa: le stradali non fanno graining né bolle così)
      const slick = !this.spec.road && !this.spec.moto;
      if (slick && !A && w.temp < cc.tMin - 20 && w.slide > 0.5) w.grain = Math.min(1, (w.grain || 0) + dt * 0.02 * w.slide);
      else if (w.grain > 0 && w.temp >= cc.tMin - 10) w.grain = Math.max(0, w.grain - dt * 0.02);
      if (slick && !A && w.core > cc.tMax + 22) w.blister = Math.min(1, (w.blister || 0) + dt * 0.001 * (w.core - cc.tMax - 22));
      w.wear = Math.min(1, w.wear + (1 + (w.blister || 0)) * power * dt * 4.6e-8 * COMPOUNDS[this.compound].wear * (A ? ARCADE.wear : 1) * (w.temp > COMPOUNDS[this.compound].tMax + 6 ? 2 : 1) * (COMPOUNDS[this.compound].wet && WX.wet < 0.3 ? 3 : 1));
      if (w.lock && speed > 12 && !A) w.flat = Math.min(1, w.flat + dt * 0.12);   // spiattellamento
      // per l'analisi degli incidenti (scatola nera): quello che la gomma "sente" in questo istante
      // (sg: slittamento combinato; oltre ~0,117 si è passato il picco della curva della gomma e si scivola)
      w.slipRatio = kap; w.fx = fxOut; w.fy = fyOut; w.fmax = load > 0 ? Fmax : 0; w.sg = Math.hypot(kap, alpha);
      // sporco sulla gomma: si prende fuori dall'asfalto, si consuma sull'asfalto (di più se la gomma striscia)
      if (load > 0) {
        const dist = Math.abs(vlong) * dt;
        let din = DIRT_IN[w.sf.type];
        const R = this.track.rubber;
        if (!din && R && R.marbles > 0.15 && w.pr && R.off[w.pr.i] !== undefined && Math.abs(w.pr.d - R.off[w.pr.i]) > 3 && (R.curv ? R.curv[w.pr.i] : 1) > 0.3) din = MARBLE_IN * R.marbles;
        if (din) {
          const add = Math.min(1 - (w.dirt || 0), dist * din), c = DIRT_COL[w.sf.type] || MARBLE_COL, k = (w.dirt || 0) + add > 0 ? add / ((w.dirt || 0) + add) : 0;
          const dc = w.dirtCol || (w.dirtCol = c.slice());
          for (let j = 0; j < 3; j++) dc[j] += (c[j] - dc[j]) * k;
          w.dirt = (w.dirt || 0) + add;
        } else if (w.dirt > 0) w.dirt = Math.max(0, w.dirt - dist / DIRT_CLEAN * (1 + 3 * w.slide));
      }

      const bx = fxOut * cd - fyOut * sd;
      const by = fxOut * sd + fyOut * cd;
      Fxb += bx; Fyb += by;
      Mz += w.x * by - w.y * bx;
    }

    // --- momenti di beccheggio / rollio dovuti alle forze al suolo ---
    pitchM += this.h * Fxb;
    rollM += -this.h * Fyb;

    // aerodinamica sul piano
    Fxb -= Math.sign(vxl) * drag;
    if (floorDrag) Fxb -= Math.sign(vxl) * floorDrag;
    Fyb -= vyl * 0.5 * RHO * Math.abs(vyl) * 1.2; // resistenza laterale

    this.gLong = Fxb / m / G;
    this.gLat = Fyb / m / G;

    // --- integrazione ---
    const pr = this.prCG;
    let fxw = cy * Fxb - sy * Fyb;
    let fzw = sy * Fxb + cy * Fyb;
    // componente della gravità lungo la pendenza
    fxw -= m * G * pr.slope * pr.tx;
    fzw -= m * G * pr.slope * pr.tz;
    // curva sopraelevata (ovali): la gravità tira verso il basso della pendenza, e la forza che fa girare
    // la vettura verso l'interno la schiaccia sull'asfalto (più carico sulle gomme = più aderenza)
    let bankLoad = 0;
    if (pr.bank) {
      const sn = -pr.bank / Math.hypot(1, pr.bank);          // > 0: si scende verso sinistra (+d)
      const an = (fxw * pr.nx + fzw * pr.nz) / m;           // accelerazione verso sinistra
      if (an * sn > 0) bankLoad = m * Math.abs(an * sn);
      fxw += m * G * sn * pr.nx; fzw += m * G * sn * pr.nz;
    }
    this.vx += fxw / m * dt;
    this.vz += fzw / m * dt;
    this.yawRate += Mz / this.Iz * dt;
    if (A) this.arcadeAssist(dt, vxl, this.handT > 0 ? 1 - this.handT / 1.2 : 1);
    // smorzamento a bassa velocità (evita tremolii da fermi)
    if (speed < 0.4 && throttle < 0.05) { this.vx *= 0.9; this.vz *= 0.9; this.yawRate *= 0.9; }
    this.yaw += this.yawRate * dt;
    this.x += this.vx * dt;
    this.z += this.vz * dt;

    const ay = (sumFz - m * G - downF - downR - bankLoad) / m;
    this.vy += ay * dt;
    this.y += this.vy * dt;
    this.pitchRate += pitchM / this.Ipitch * dt;
    this.rollRate += rollM / this.Iroll * dt;
    this.pitch += this.pitchRate * dt;
    this.roll += this.rollRate * dt;
    // ribaltamento o volo: inclinata troppo rispetto al terreno sotto le ruote (non rispetto al mondo:
    // le sopraelevate di Daytona sono inclinate di 31°), oppure in aria che ruota: da qui fisica libera in 3D
    if (!this.spec.moto && !this.inPit && !this.noTumble) {
      const W4 = this.wheels, gF = (W4[0].ground + W4[1].ground) / 2, gR = (W4[2].ground + W4[3].ground) / 2;
      const gPitch = Math.atan2(gF - gR, this.a + this.b), gRoll = Math.atan2((W4[0].ground + W4[2].ground) / 2 - (W4[1].ground + W4[3].ground) / 2, 2 * this.tw);
      const relR = this.roll - gRoll, relP = this.pitch - gPitch;
      // (e solo se l'inclinazione sta ancora crescendo: una vettura rimessa in pista ferma su una salita ripida non si ribalta)
      const air = sumFz <= 0 && this.y - Math.max(gF, gR) - this.h > 1.0;
      // soglia fisica: il ribaltamento comincia quando il baricentro passa oltre la linea delle ruote
      // (angolo = arcotangente di carreggiata / altezza del baricentro; prima di lì la vettura ricade sulle ruote)
      const rollLim = 0.8 * Math.atan(this.tw / this.h), pitchLim = 0.8 * Math.atan(Math.min(this.a, this.b) / this.h);
      const rolling = Math.abs(relR) > rollLim && this.rollRate * Math.sign(relR) > 0.5;
      const flipping = Math.abs(relP) > pitchLim && this.pitchRate * Math.sign(relP) > 0.5;
      const liftOff = vxl < -15 && W4[2].fz + W4[3].fz <= 0 && relP < -0.25;     // andando all'indietro: il posteriore si solleva per l'aria
      if (rolling || flipping || liftOff || (air && (Math.abs(this.rollRate) > 2.5 || Math.abs(this.pitchRate) > 2.5))) { this.enterTumble(); return; }
    }
    // limiti di sicurezza (la vettura non si ribalta in questo modello)
    // (prima di arrivarci, se la vettura si sta davvero ribaltando, se ne occupa la fisica libera)
    const pL = this.spec.moto ? 0.35 : 0.8 * Math.atan(Math.min(this.a, this.b) / this.h) + 0.15, rL = this.spec.moto ? 0.7 : 0.8 * Math.atan(this.tw / this.h) + 0.6;
    this.pitch = Math.max(-pL, Math.min(pL, this.pitch));
    this.roll = Math.max(-rL, Math.min(rL, this.roll));   // (ovali: Daytona è inclinata di 31°: il limite è sul mondo, la soglia sul terreno)
    // non si può affondare nel terreno
    // e le sospensioni hanno un fine corsa rigido: anche con carichi enormi (auto modificate nel garage,
    // sopraelevate di Daytona) nessun angolo della vettura scende più di 9 cm sotto l'altezza normale
    let minY = Math.min(this.wheels[0].ground, this.wheels[1].ground, this.wheels[2].ground, this.wheels[3].ground) + 0.02;
    for (const w of this.wheels) minY = Math.max(minY, w.ground + this.h + 0.013 - 0.09 - w.x * this.pitch + w.y * this.roll);
    // (fermandosi sul fine corsa la vettura va su e giù con la strada: in discesa la strada scende, non è un muro)
    if (this.y < minY) { this.y = minY; const gv = pc && pc.slope ? pc.slope * (this.vx * pc.tx + this.vz * pc.tz) : 0; if (this.vy < gv) this.vy = gv; }

    this.collide(dt);
    // insabbiati nella ghiaia: dopo qualche secondo fermi i commissari rimettono la vettura in pista
    if (!this.spec.offroad && !this.spec.moto) {
      const ng = this.wheels.reduce((n, w) => n + (w.sf.type === SURF.GRAVEL && w.fz > 0 ? 1 : 0), 0);
      if (ng >= 3 && speed < 4.2) this.beachT = (this.beachT || 0) + dt; else this.beachT = Math.max(0, (this.beachT || 0) - dt * 2);
      this.beached = this.beachT > 1.5;
      if (this.beachT > 5.5) {
        this.reset(this.prCG.i, 0, true);
        for (const fn of this.listeners.crash) fn({ tumble: false, rescued: true, beached: true });
      }
    }
    this.wheelSpinAngle += 0; // gestito dalla grafica
    if (this.spec.moto) this.motoStep(dt);
  }

  // ---------------- fisica libera: la vettura vola, si ribalta, rotola
  // Corpo rigido in 3D (posizione, velocità, orientamento, rotazione) con gli spigoli della scocca che toccano
  // asfalto e muri (molla + smorzatore + attrito). Quando si ferma sulle ruote si torna alla guida normale;
  // se resta capovolta, dopo qualche secondo si viene rimessi in pista.
  enterTumble() {
    const q = qMul(qMul(qAxis(0, 1, 0, -this.yaw), qAxis(0, 0, 1, this.pitch)), qAxis(1, 0, 0, this.roll));
    const ex = qRot(q, [1, 0, 0]), ez = qRot(q, [0, 0, 1]);
    const w = [ex[0] * this.rollRate + ez[0] * this.pitchRate, -this.yawRate + ex[1] * this.rollRate + ez[1] * this.pitchRate, ex[2] * this.rollRate + ez[2] * this.pitchRate];
    this.tumble = { q, w, t: 0, rest: 0, touch: new Uint8Array(8) };
    for (const wh of this.wheels) { wh.fz = 0; wh.slide = 0; wh.spin *= 0.98; }
    for (const fn of this.listeners.crash) fn({ tumble: true });
  }
  // spigoli della scocca (dal modello 3D, se c'è) rispetto al baricentro
  boxCorners() {
    if (this._box && this._boxFor === this.box) return this._box;
    const H = hullOf(this.spec);
    const B = this.box || { x0: Math.min(...H.map(h => h[0])), x1: Math.max(...H.map(h => h[0])), hw: Math.max(...H.map(h => Math.abs(h[1]))), y0: -this.h + 0.06, y1: 1.0 - this.h };
    const c = [];
    for (const x of [B.x0, B.x1]) for (const y of [B.y0, B.y1]) for (const z of [-B.hw, B.hw]) c.push([x, y, z]);
    this._boxFor = this.box; return (this._box = c);
  }
  tumbleStep(dt) {
    const T = this.tumble, m = this.mass, q = T.q, w = T.w, C = this.boxCorners();
    const k = m * 150, c = 2 * Math.sqrt(k * m / 4) * 1.1, kW = m * 120;     // (smorzamento oltre il critico: la scocca non rimbalza come una palla)
    let Fx = 0, Fy = -m * G, Fz = 0, tqx = 0, tqy = 0, tqz = 0;
    const pr = this._tpr || (this._tpr = {});
    let ground = -Infinity, hitMax = 0, hitAt = null, nTouch = 0;
    for (let i = 0; i < 8; i++) {
      const r = qRot(q, C[i]), px = this.x + r[0], py = this.y + r[1], pz = this.z + r[2];
      const vw = cross(w, r), vx = this.vx + vw[0], vy = this.vy + vw[1], vz = this.vz + vw[2];
      this.track.project(px, pz, this.hint, pr, 6);
      ground = Math.max(ground, pr.y);
      let fx = 0, fy = 0, fz = 0, touch = 0;
      // asfalto (o terreno): spinge in su, attrito che rallenta e fa rotolare
      const d = pr.y - py;
      if (d > 0) {
        // (la molla del contatto non va oltre ~25 cm: dopo una caduta da in alto la scocca si schiaccia, non si carica
        //  come una molla che poi la rilancia in aria)
        const N = Math.max(0, k * Math.min(d, 0.25) - c * vy);
        fy += N;
        const vt = Math.hypot(vx, vz);
        if (vt > 1e-3) { const f = Math.min(0.65 * N, m / 4 * vt / dt * 0.5); fx -= f * vx / vt; fz -= f * vz / vt; }
        touch = 1;
        if (!T.touch[i] && -vy > hitMax) { hitMax = -vy; hitAt = [px, py, pz, 0, 0]; }
      }
      // muri
      const sm = this.track.samples[pr.i], wall = pr.d > 0 ? sm.wallL : sm.wallR, pen = Math.abs(pr.d) - wall;
      if (pen > 0) {
        const sg = pr.d > 0 ? 1 : -1, nx = -sg * pr.nx, nz = -sg * pr.nz, vn = vx * nx + vz * nz;
        const N = Math.max(0, kW * Math.min(pen, 0.5) - c * vn);
        fx += N * nx; fz += N * nz;
        const tx = vx - vn * nx, ty = vy, tz = vz - vn * nz, vt = Math.hypot(tx, ty, tz);
        if (vt > 1e-3) { const f = Math.min(0.35 * N, m / 4 * vt / dt * 0.5); fx -= f * tx / vt; fy -= f * ty / vt; fz -= f * tz / vt; }
        touch = 1;
        if (!T.touch[i] && -vn > hitMax) { hitMax = -vn; hitAt = [px, py, pz, nx, nz]; }
      }
      T.touch[i] = touch; nTouch += touch;
      Fx += fx; Fy += fy; Fz += fz;
      const tq = cross(r, [fx, fy, fz]); tqx += tq[0]; tqy += tq[1]; tqz += tq[2];
    }
    // aria: un po' di resistenza
    const v2 = this.vx * this.vx + this.vy * this.vy + this.vz * this.vz, vv = Math.sqrt(v2), dr = 0.5 * 1.225 * this.CdA * 1.4 * vv;
    Fx -= dr * this.vx; Fy -= dr * this.vy; Fz -= dr * this.vz;
    // andando all'indietro (dritta) l'aria sotto il fondo la solleva dalla parte del diffusore: si impenna e si ribalta
    {
      const fw = qRot(q, [1, 0, 0]), up = qRot(q, [0, 1, 0]), along = vv > 1 ? (fw[0] * this.vx + fw[1] * this.vy + fw[2] * this.vz) / vv : 0;
      T.back = along < -0.5 && vv > 15;
      if (along < -0.5 && up[1] > 0.3 && !this.spec.moto) {
        // (più si alza il posteriore, più fondo prende l'aria: la spinta non cala finché la vettura non è di taglio)
        const L = 0.5 * 1.225 * v2 * Math.max(0.3, 0.8 * this.ClA) * along * along * Math.min(1, up[1] * 1.6);
        const r = qRot(q, [-this.b * 0.8, 0, 0]), tq = cross(r, [0, L, 0]);
        Fy += L; tqx += tq[0]; tqy += tq[1]; tqz += tq[2];
      }
    }
    this.vx += Fx / m * dt; this.vy += Fy / m * dt; this.vz += Fz / m * dt;
    // urto contro il terreno: la lamiera e il carbonio assorbono quasi tutta l'energia; rimbalza al massimo
    // con 1/5 della velocità con cui è arrivata (prima una caduta forte la faceva ripartire in aria)
    if (nTouch) {
      T.inV = Math.max(T.inV || 0, hitMax);
      const cap = 0.2 * T.inV + 1.2;
      if (this.vy > cap) this.vy = cap;
    } else if (T.inV) T.inV = Math.max(0, T.inV - 20 * dt);
    this.x += this.vx * dt; this.y += this.vy * dt; this.z += this.vz * dt;
    // rotazione: inerzia nel riferimento della vettura (rollio, imbardata, beccheggio)
    const tb = qRot(qConj(q), [tqx, tqy, tqz]);
    const dwb = [tb[0] / this.Iroll, tb[1] / this.Iz, tb[2] / this.Ipitch], dw = qRot(q, dwb);
    // (strisciando per terra la scocca smette in fretta di girare)
    for (let j = 0; j < 3; j++) w[j] = (w[j] + dw[j] * dt) * (1 - (0.15 + 0.6 * nTouch) * dt);
    const dq = qMul([w[0], w[1], w[2], 0], q);
    for (let j = 0; j < 4; j++) q[j] += 0.5 * dq[j] * dt;
    const nq = Math.hypot(q[0], q[1], q[2], q[3]); for (let j = 0; j < 4; j++) q[j] /= nq;
    // non si attraversa il terreno anche se si arriva fortissimi
    if (this.y < ground - 0.3) { this.y = ground - 0.3; if (this.vy < 0) this.vy = 0; }
    // urti forti: danni, suoni, scatola nera
    if (hitMax > 4) {
      const ev = { impact: hitMax, part: hitMax > 12 ? 'nose' : 'sideL', x: hitAt[0], y: hitAt[1], z: hitAt[2], nx: hitAt[3], nz: hitAt[4], scrape: 0, wall: hitAt[3] !== 0 || hitAt[4] !== 0, tumble: true, g: hitMax / 0.06 / G };
      // caduta sulle ruote (dritta): si rompono sospensioni e fondo, il tetto resta com'è
      const upNow = qRot(q, [0, 1, 0]);
      if (!ev.wall && upNow[1] > 0.6) {
        ev.floor = true;
        if (this.damageMode !== 'cosmetic') {
          const dk = Math.max(0, (hitMax - 7) / 13) * this.dmgScale;
          for (let i = 0; i < 4; i++) { this.damage.susp[i] = Math.min(1, this.damage.susp[i] + dk); if (dk > 0.2 && this.damage.bend && !this.damage.bend[i]) this.damage.bend[i] = Math.random() < 0.5 ? -1 : 1; }
          this.damage.floor = Math.min(1, (this.damage.floor || 0) + dk * 0.8);
        }
      }
      this.noteG(ev.g);
      this.applyDamage(ev.part, hitMax * 0.6);
      for (const fn of this.listeners.impact) fn(ev);
    }
    // stato per il resto del gioco (direzione, velocità, posizione sulla pista)
    const fw = qRot(q, [1, 0, 0]);
    this.yaw = Math.atan2(fw[2], fw[0]);
    this.yawRate = -w[1];
    this.speed = Math.hypot(this.vx, this.vz);
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    this.vxl = this.vx * cy + this.vz * sy; this.vyl = -this.vx * sy + this.vz * cy;
    this.track.project(this.x, this.z, this.hint, this.prCG); this.hint = this.prCG.i;
    this.steer *= 0.9; this.throttleOut = 0;
    this.rpm += (this.idleRpm - this.rpm) * Math.min(1, dt * 2);
    for (const wh of this.wheels) { wh.fz = 0; wh.comp = 0; wh.slide = 0; wh.fx = 0; wh.fy = 0; wh.fmax = 0; wh.sg = 0; wh.ground = ground; }
    // fermi?
    T.t += dt;
    const still = vv < 0.8 && Math.hypot(w[0], w[1], w[2]) < 0.8;
    T.rest = still ? T.rest + dt : 0;
    const up = qRot(q, [0, 1, 0]);
    // atterrata dritta sulle ruote (anche in movimento): si torna alla guida normale
    const C4 = this.boxCorners(); let low = 0;
    for (let i = 0; i < 8; i++) if (T.touch[i] && C4[i][1] < 0) low++;
    const landed = T.t > 0.3 && !T.back && up[1] > 0.92 && low >= 2 && Math.hypot(w[0], w[1], w[2]) < 1.5 && Math.abs(this.vy) < 3;
    if ((T.rest > 0.5 && up[1] > 0.8) || landed) {
      // di nuovo sulle ruote: si riparte (con i danni)
      this.tumble = null;
      this.roll = 0; this.pitch = 0; this.rollRate = 0; this.pitchRate = 0;
      this.y = Math.max(this.y, ground + this.h);
      for (const fn of this.listeners.crash) fn({ tumble: false, upright: true });
    } else if ((T.rest > 3 && up[1] <= 0.8) || T.t > 25) {
      // capovolta o incastrata: rimessa in pista
      this.reset(this.prCG.i, 0, true);
      for (const fn of this.listeners.crash) fn({ tumble: false, upright: false, rescued: true });
    }
  }

  // moto: piega che serve per la curva (tan = accelerazione laterale / g) e caduta se si scivola troppo
  motoStep(dt) {
    const M = this.spec.moto, sp = this.speed;
    // in volo (dossi): la moto non gira su se stessa e non si conta la caduta finché non è di nuovo giù e stabile
    const air = this.wheels.every(w => w.fz <= 0);
    if (air) { this.airT = 0.35; this.yawRate *= Math.max(0, 1 - dt * 10); }
    else if (this.airT > 0) { this.airT -= dt; this.yawRate *= Math.max(0, 1 - dt * 4); }
    const want = Math.max(-M.lean, Math.min(M.lean, Math.atan(this.gLat) * Math.min(1, sp / 6)));
    // (la piega cambia al massimo di ~1,2 rad/s: dal dritto a tutta piega in quasi un secondo)
    const dl = (want - (this.lean || 0)) * Math.min(1, dt * 4), lr = 1.2 * dt;
    this.lean = (this.lean || 0) + Math.max(-lr, Math.min(lr, dl));
    // scivolata: la moto va di traverso più di quanto una gomma da moto possa tenere
    let slip = sp > 9 ? Math.abs(this.vyl) / sp : 0;
    // elettronica delle MotoGP (controllo di trazione e di derapata): quando il dietro parte, la moto
    // viene riportata in linea con lo sterzo; non basta se si esagera davvero
    if (slip > 0.14 && this.vxl > 4) {
      const k = Math.min(1, (slip - 0.14) / 0.14) * Math.min(1, dt * (M.assist ?? 5));
      const rT = this.vxl * Math.tan(this.steer) / (this.a + this.b);
      this.yawRate += (rT - this.yawRate) * k;
      const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), vlon = this.vx * cy + this.vz * sy;
      let vlat = -this.vx * sy + this.vz * cy;
      vlat -= Math.sign(vlat) * Math.max(0, Math.abs(vlat) - 0.14 * Math.abs(vlon)) * k;
      this.vx = vlon * cy - vlat * sy; this.vz = vlon * sy + vlat * cy;
      slip = Math.abs(vlat) / sp;
    }
    this.slideK = slip;
    // (un attimo di traverso si recupera: si cade se dura più di un quarto di secondo, o se ci si gira)
    this.slideT = slip > M.slide ? (this.slideT || 0) + dt : Math.max(0, (this.slideT || 0) - dt * 2);
    if (this.airT > 0) return;
    if (this.slideT > 0.25 || slip > M.slide * 1.8 || (sp > 9 && this.vxl < 0)) this.crash();
  }
  crash() {
    if (this.crashT > 0) return;
    this.crashT = 2.8; this.crashes = (this.crashes || 0) + 1;
    this.crashSide = Math.sign(this.lean || this.vyl || 1);
    for (const fn of this.listeners.crash || []) fn(this);
  }
  // a terra: si scivola sull'asfalto (sulla ghiaia ci si ferma prima), poi si riparte fermi a bordo pista
  crashStep(dt) {
    this.crashT -= dt;
    const sp = Math.hypot(this.vx, this.vz);
    this.projectAll();
    const t = this.prCG.surf ?? (this.wheels[0].sf.type);
    const dec = (t === SURF.GRAVEL || t === SURF.GRASS ? 9 : 5.5) * dt;
    const k = sp > 0 ? Math.max(0, sp - dec) / sp : 0;
    this.vx *= k; this.vz *= k; this.speed = sp * k;
    this.x += this.vx * dt; this.z += this.vz * dt;
    this.yawRate *= Math.max(0, 1 - dt * 3); this.yaw += this.yawRate * dt;
    this.lean = this.crashSide * Math.min(1.45, Math.abs(this.lean || 0) + dt * 4);
    this.throttleOut = 0; this.rpm += (this.idleRpm - this.rpm) * Math.min(1, dt * 4);
    this.collide(dt);
    if (this.crashT <= 0) {
      const i = this.prCG.i ?? 0, d = Math.max(-2.5, Math.min(2.5, this.prCG.d || 0));
      this.reset(i, d, true);
      this.crashT = 0; this.lean = 0;
    }
  }

  // arcade: la vettura non ruota più di quanto chiede lo sterzo e va dove punta
  // (stile iRacing Arcade: ci si gira solo con le ruote posteriori sull'erba o sulla ghiaia)
  arcadeAssist(dt, vxl, kHand = 1) {
    if (vxl < 4 || kHand <= 0) return;   // (freno a mano: la derapata si lascia fare, poi l'aiuto torna piano)
    const offRear = [2, 3].some(k => { const t = this.wheels[k].sf.type; return t === SURF.GRASS || t === SURF.GRAVEL; });
    if (offRear) return;
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    const vlon = this.vx * cy + this.vz * sy;
    let vlat = -this.vx * sy + this.vz * cy;
    const beta = Math.atan2(Math.abs(vlat), Math.abs(vlon));
    if (beta < 0.12) return;                 // curva normale: nessun intervento
    // sbandata vera: la rotazione torna verso quella chiesta dallo sterzo e la vettura si raddrizza
    const k = Math.min(1, (beta - 0.12) / 0.15) * kHand;
    const rT = vxl * Math.tan(this.steer) / (this.a + this.b);
    this.yawRate += (rT - this.yawRate) * Math.min(1, dt * 6 * k);
    const maxLat = Math.tan(0.12) * Math.abs(vlon);
    vlat += (Math.sign(vlat) * maxLat - vlat) * Math.min(1, dt * 3 * k);
    this.vx = vlon * cy - vlat * sy; this.vz = vlon * sy + vlat * cy;
  }

  collide(dt) {
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    const pr = this._pr || (this._pr = {}), sf = this._sf || (this._sf = {});
    // città (guida libera): gli ostacoli sono palazzi, alberi, pali e muri della città, non i muri del giro
    if (this.track.solid) {
      let hit = null; const so = this._so || (this._so = {});
      for (const [hx, hy, part] of (this.hull || hullOf(this.spec))) {
        const px = this.x + cy * hx - sy * hy, pz = this.z + sy * hx + cy * hy;
        this.track.solid(px, pz, so);
        if (so.pen <= 0 || (hit && so.pen <= hit.pen)) continue;
        hit = { pen: so.pen, part, px, pz, y: this.y - this.h, nx: so.nx, nz: so.nz, i: this.prCG.i, side: 1, soft: so.soft };
      }
      if (hit) this.wallHit(hit);
      return;
    }
    void sf;
    // lontano dai muri non serve controllare lo scafo
    const sc = this.track.samples[this.prCG.i];
    if (Math.abs(this.prCG.d) + 4.5 < Math.min(sc.wallL, sc.wallR)) return;
    // punto dello scafo più compenetrato nel muro: un solo contatto per passo
    let hit = null;
    for (const [hx, hy, part] of (this.hull || hullOf(this.spec))) {
      const px = this.x + cy * hx - sy * hy;
      const pz = this.z + sy * hx + cy * hy;
      this.track.project(px, pz, this.hint, pr, 6);
      const wall = pr.d > 0 ? this.track.samples[pr.i].wallL : this.track.samples[pr.i].wallR;
      const pen = Math.abs(pr.d) - wall;
      if (pen <= 0 || (hit && pen <= hit.pen)) continue;
      const sgn = pr.d > 0 ? 1 : -1;
      hit = { pen, part, px, pz, y: pr.y, nx: -sgn * pr.nx, nz: -sgn * pr.nz, i: pr.i, side: sgn };   // normale verso la pista
    }
    if (!hit) return;
    this.wallHit(hit);
  }

  wallHit(hit) {
    const { pen, part, px, pz, nx, nz } = hit;
    const rx = px - this.x, rz = pz - this.z;
    // correzione di posizione, a piccoli passi: mai teletrasporti (finire di colpo metri più in là,
    // con le ruote sotto terra, faceva "esplodere" le sospensioni e volare la vettura)
    const push = Math.min(pen, 0.12);
    this.x += nx * push; this.z += nz * push;
    // velocità del punto di contatto
    const vn = (this.vx - this.yawRate * rz) * nx + (this.vz + this.yawRate * rx) * nz;
    if (vn >= 0) return;
    const vt0 = (this.vx - this.yawRate * rz) * -nz + (this.vz + this.yawRate * rx) * nx;
    const impact = -vn;
    // inerzia d'imbardata coerente con le dimensioni della vettura; nelle strisciate
    // leggere pneumatici e sospensioni assorbono gran parte della rotazione
    const soft = Math.min(1, Math.max(0.3, (impact - 1) / 7));
    const Iz = this.Iz * IZ_K / soft;
    const rn = rx * nz - rz * nx;
    // barriere morbide (TecPro, gomme): assorbono l'urto, si rimbalza poco e la vettura si rovina meno
    const smp = this.track.samples[hit.i];
    const softWall = hit.soft != null ? hit.soft : hit.side > 0 ? !!(smp.gravelL || smp.escL) : !!(smp.gravelR || smp.escR);
    // tipo di barriera: gomme/TecPro dove c'è una via di fuga (assorbono), muro di cemento nei cittadini (duro),
    // altrimenti guard-rail (metallo liscio: si scivola lungo)
    const barrier = softWall ? 'tecpro' : this.track.street ? 'muro' : 'guardrail';
    // (le TecPro si schiacciano e trattengono; il guard-rail si flette un po'; le gomme della vettura che toccano per prime rimbalzano di più)
    const tyreHit = /^w[FR][LR]$/.test(part);
    const e = Math.min(0.75, bounceE(impact, vt0) * (softWall ? 0.35 : barrier === 'guardrail' ? 0.85 : 1) * (tyreHit ? 1.25 : 1));
    const j = -(1 + e) * vn / (1 / this.mass + rn * rn / Iz);
    this.vx += j * nx / this.mass; this.vz += j * nz / this.mass;
    this.yawRate += j * rn / Iz;
    // attrito sul muro: rallenta, ma non fa girare la vettura come una trottola
    const tx = -nz, tz = nx;
    const vt = (this.vx - this.yawRate * rz) * tx + (this.vz + this.yawRate * rx) * tz;
    const rt = rx * tz - rz * tx;
    let jt = -vt / (1 / this.mass + rt * rt / Iz);
    const maxJt = (barrier === 'guardrail' ? 0.12 : barrier === 'tecpro' ? 0.35 : 0.3) * j;
    jt = Math.max(-maxJt, Math.min(maxJt, jt));
    this.vx += jt * tx / this.mass; this.vz += jt * tz / this.mass;
    this.yawRate += jt * rt / Iz;
    // urti frontali forti: il colpo arriva all'altezza del paraurti (~25 cm da terra), sotto il baricentro,
    // e il posteriore si solleva (nei casi più violenti la vettura si capovolge in avanti)
    if (!this.spec.moto && impact > 15 && this.wheels.some(w => w.fz > 0)) {
      const hc = 0.25 - this.h, cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
      const Jlong = j * (nx * cy + nz * sy);
      if (Math.abs(nx * cy + nz * sy) > 0.6) this.pitchRate += Math.max(-1.5, Math.min(1.5, -Jlong * hc / this.Ipitch * 0.15));
    }
    // G dell'impatto (come la scatola nera della FIA): cambio di velocità diviso la durata del colpo
    // (lunga sulle TecPro che si schiacciano, media sul guard-rail, brevissima sul cemento)
    const dvw = Math.hypot(j * nx + jt * tx, j * nz + jt * tz) / this.mass, pulse = barrier === 'tecpro' ? 0.11 : barrier === 'guardrail' ? 0.07 : 0.05;
    const ev = { impact, part, x: px, z: pz, y: hit.y, nx, nz, scrape: Math.abs(vt), wall: true, soft: softWall, barrier, i: hit.i, side: hit.side, g: dvw / pulse / G };
    this.noteG(ev.g);
    this.applyDamage(part, impact * (softWall ? 0.55 : barrier === 'muro' ? 1.15 : 0.9));
    for (const fn of this.listeners.impact) fn(ev);
  }

  // scala dell'accumulo: danni ridotti = metà
  // toughness: i bot forti (come nei giochi) si rompono meno negli urti (0 = come il giocatore)
  get dmgScale() { return (this.damageMode === 'reduced' ? 0.5 : 1) * (1 - (this.toughness || 0)); }

  // urto contro barriere
  applyDamage(part, impact) {
    const d = this.damage;
    const amt = Math.max(0, impact - 4.2) / 25 * this.dmgScale;   // sotto ~15 km/h di velocità d'urto è una strisciata
    if (amt <= 0) return;
    const add = (k, v) => { d[k] = Math.min(1, d[k] + v); };
    const susp = (i, v) => { if (v > 0 && d.bend && !d.bend[i]) d.bend[i] = Math.random() < 0.5 ? -1 : 1; d.susp[i] = Math.min(1, d.susp[i] + v); };
    switch (part) {
      case 'fwL': add('fwL', amt * 1.5); susp(0, amt * 0.3); break;
      case 'fwR': add('fwR', amt * 1.5); susp(1, amt * 0.3); break;
      case 'nose': add('fwL', amt * 1.25); add('fwR', amt * 1.25); break;
      case 'wFL': susp(0, amt * 1.1); add('fwL', amt * 0.5); this.maybePuncture(0, impact, 0.04); break;
      case 'wFR': susp(1, amt * 1.1); add('fwR', amt * 0.5); this.maybePuncture(1, impact, 0.04); break;
      case 'sideL': susp(0, amt * 0.4); susp(2, amt * 0.4); add('floor', amt * 0.8); add('radiator', amt * 0.8); add('sideL', amt * 1.6); this.breakMirror('L', impact); break;
      case 'sideR': susp(1, amt * 0.4); susp(3, amt * 0.4); add('floor', amt * 0.8); add('radiator', amt * 0.8); add('sideR', amt * 1.6); this.breakMirror('R', impact); break;
      case 'wRL': susp(2, amt * 1.1); this.maybePuncture(2, impact, 0.04); break;
      case 'wRR': susp(3, amt * 1.1); this.maybePuncture(3, impact, 0.04); break;
      case 'rw': add('rw', amt * 1.5); add('engine', amt * 0.3); add('floor', amt * 0.5); add('gearbox', amt * 1.0); break;
    }
    if (impact > 16) add('engine', (impact - 16) / 40 * this.dmgScale);
  }

  // contatto tra vetture: le ali sono fragili, le ruote possono forarsi o piegare la sospensione
  applyContactDamage(part, impact) {
    const d = this.damage, k = this.dmgScale;
    const add = (key, v) => { if (v > 0) d[key] = Math.min(1, d[key] + v * k); };
    const susp = (i, v) => { if (v > 0 && d.bend && !d.bend[i]) d.bend[i] = Math.random() < 0.5 ? -1 : 1; if (v > 0) d.susp[i] = Math.min(1, d.susp[i] + v * k); };
    switch (part) {
      // sotto ~4,6 m/s (17 km/h di differenza) è un tocco: nessun danno
      case 'fwL': add('fwL', (impact - 4.6) / 14); break;
      case 'fwR': add('fwR', (impact - 4.6) / 14); break;
      case 'nose': add('fwL', (impact - 4.6) / 16); add('fwR', (impact - 4.6) / 16); break;
      case 'rw': add('rw', (impact - 4.5) / 13); add('floor', (impact - 4.5) / 18); add('gearbox', (impact - 6) / 20); break;
      case 'sideL': case 'sideR': add('floor', (impact - 4.5) / 16); add('radiator', (impact - 4.5) / 18); add(part, (impact - 4.5) / 10); this.breakMirror(part === 'sideL' ? 'L' : 'R', impact); break;
      case 'wFL': case 'wFR': case 'wRL': case 'wRR': {
        const i = { wFL: 0, wFR: 1, wRL: 2, wRR: 3 }[part];
        susp(i, (impact - 5) / 18);
        this.maybePuncture(i, impact, 0.04);
        break;
      }
    }
  }

  // specchietti: sottili e sporgenti, si staccano con un colpo laterale (da quel lato non si vede più dietro)
  breakMirror(side, impact) {
    const d = this.damage, k = 'mirror' + side;
    if (this.damageMode !== 'sim' || d[k] || impact < 5) return;
    if (Math.random() < Math.min(0.85, (impact - 5) / 10)) {
      d[k] = 1;
      for (const fn of this.listeners.impact) fn({ impact: 0, part: 'mirror', side, x: this.x, y: this.y, z: this.z, nx: 0, nz: 0, scrape: 0 });
    }
  }

  // un pezzo tagliente taglia la gomma: si sgonfia in 30 s – 2 minuti e mezzo (a 200 km/h circa)
  cutTyre(i) {
    const d = this.damage;
    if (this.damageMode !== 'sim' || d.punctured[i] || (d.leak && d.leak[i])) return;
    if (!d.leak) d.leak = [0, 0, 0, 0];
    d.leak[i] = 0.55 / (30 + Math.random() * 120) / 1.5;
  }

  maybePuncture(i, impact, p) {
    const d = this.damage;
    if (this.damageMode !== 'sim' || d.punctured[i] || impact < 4) return;
    if (Math.random() < p * Math.min(1, (impact - 3) / 6)) {
      d.punctured[i] = true;
      for (const fn of this.listeners.impact) fn({ impact: 0, part: 'puncture', wheel: i, x: this.x, y: this.y, z: this.z, nx: 0, nz: 0, scrape: 0 });
    }
  }

  // la vettura deve ritirarsi?
  isWrecked() {
    const d = this.damage;
    if (this.damageMode === 'cosmetic' || this.arcade) return false;   // arcade: la salute non porta al ritiro
    const lim = this.damageMode === 'reduced' ? 1.5 : 1;   // con danni ridotti non ci si arriva quasi mai
    return d.engine >= lim || d.susp.some(x => x >= lim) || d.failure === 'engine' || (d.chassis || 0) >= lim;
  }
}
