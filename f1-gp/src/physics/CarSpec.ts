// Parametri di una F1 2026 (regolamento: ~768 kg + pilota, motore V6 1.6 turbo ibrido ~1000 CV totali).
export interface CarSpec {
  mass: number;          // kg
  a: number;             // baricentro -> asse anteriore (m)
  b: number;             // baricentro -> asse posteriore (m)
  cgH: number;           // altezza baricentro
  track: number;         // carreggiata
  wheelR: number;        // raggio ruota
  inertia: number;       // momento d'inerzia di imbardata
  powerPeak: number;     // W
  rpmPeak: number;
  rpmLimit: number;
  rpmIdle: number;
  gearTop: number[];     // velocità al limitatore per marcia (km/h)
  shiftTime: number;
  CdA: number; ClA: number; aeroBalance: number;
  drsCd: number; drsCl: number;   // moltiplicatori con ala aperta
  mu: number;            // aderenza gomme slick
  peakSlip: number;      // angolo di deriva di picco (rad)
  brakeForce: number;    // N massimi
  brakeBias: number;
  steerMax: number;      // rad a bassa velocità
  steerSpeed: number;    // m/s: velocità a cui l'angolo massimo si dimezza
  rollRes: number;
}

export const F1_2026: CarSpec = {
  mass: 800, a: 1.74, b: 1.86, cgH: 0.3, track: 1.6, wheelR: 0.36, inertia: 1100,
  powerPeak: 735000, rpmPeak: 11200, rpmLimit: 12500, rpmIdle: 4200,
  gearTop: [92, 128, 162, 196, 231, 268, 308, 352], shiftTime: 0.06,
  CdA: 1.35, ClA: 5.0, aeroBalance: 0.49, drsCd: 0.82, drsCl: 0.84,
  mu: 2.35, peakSlip: 0.115, brakeForce: 58000, brakeBias: 0.57,
  steerMax: 0.36, steerSpeed: 42, rollRes: 0.012,
};

export const RHO = 1.225;
export const G = 9.81;

/** coppia del motore (Nm) in funzione dei giri: curva piatta con picco di potenza a rpmPeak */
export function engineTorque(spec: CarSpec, rpm: number) {
  const wPeak = (spec.rpmPeak * 2 * Math.PI) / 60;
  const tPeak = spec.powerPeak / wPeak;
  const x = rpm / spec.rpmPeak;
  let k: number;
  if (x < 0.55) k = 0.78 + 0.2 * (x / 0.55);
  else if (x < 1) k = 0.98 + 0.06 * Math.sin(((x - 0.55) / 0.45) * Math.PI);
  else k = 0.98 - 0.9 * (x - 1);
  return tPeak * k;
}

/** rapporto totale motore/ruota di una marcia */
export function gearRatio(spec: CarSpec, gear: number) {
  const v = spec.gearTop[gear - 1] / 3.6;
  const w = (spec.rpmLimit * 2 * Math.PI) / 60;
  return (w * spec.wheelR) / v;
}

/** forza motrice massima disponibile (N) a velocità v nella marcia migliore: per il profilo dell'IA */
export function maxDriveForce(spec: CarSpec, v: number) {
  let best = 0;
  for (let g = 1; g <= spec.gearTop.length; g++) {
    const G_ = gearRatio(spec, g);
    const rpm = ((v / spec.wheelR) * G_ * 60) / (2 * Math.PI);
    if (rpm > spec.rpmLimit) continue;
    best = Math.max(best, (engineTorque(spec, Math.max(rpm, spec.rpmIdle)) * G_) / spec.wheelR);
  }
  return best;
}
