import type { Car } from '../game/Car';
import type { RacingLine } from './RacingLine';
import type { CarControls } from '../physics/CarPhysics';

/**
 * Pilota automatico: segue la traiettoria ideale (pure pursuit) con un po' di variazione personale,
 * regola gas/freno sul profilo di velocità, attacca e si difende, evita le vetture vicine.
 */
export class AIDriver {
  pace: number;              // frazione del limite usata
  private bias = 0;          // spostamento laterale personale che varia lentamente
  private biasT = 0;
  private wobble = Math.random() * 100;
  private overtake = 0;      // offset laterale di sorpasso corrente
  private overtakeTarget = 0;
  private mistakeT = 0;
  private mistake = 0;
  launchDelay = 0;           // reazione ai semafori
  enabled = true;
  private steerPrev = 0;
  private stuck = 0;

  constructor(public car: Car, private line: RacingLine, public all: Car[], difficulty = 0.95) {
    const d = car.driver;
    this.pace = Math.min(1.0, 0.86 + 0.14 * difficulty) * (1 - (0.995 - d.skill) * 0.4) * (0.997 + Math.random() * 0.004);
    this.launchDelay = 0.18 + (1 - d.skill) * 2 + Math.random() * 0.15;
  }

  update(dt: number, raceTime: number): CarControls {
    const car = this.car, ph = car.phys, tr = car.track;
    const v = ph.speed;
    const s = car.s;
    // variazione lenta della traiettoria (tra un giro e l'altro non si passa sempre sullo stesso cm)
    this.biasT -= dt;
    if (this.biasT <= 0) { this.biasT = 2 + Math.random() * 4; this.wobble = (Math.random() - 0.5) * 0.9; }
    this.bias += (this.wobble - this.bias) * Math.min(1, dt * 0.6);
    // piccoli errori (frenata lunga) di tanto in tanto
    this.mistakeT -= dt;
    if (this.mistakeT <= 0) { this.mistakeT = 8 + Math.random() * 20; this.mistake = Math.random() < (1 - car.driver.skill) * 6 ? 1 : 0; }
    if (this.mistake > 0) this.mistake -= dt * 0.4;

    this.traffic(dt, s, v);
    this.overtake += (this.overtakeTarget - this.overtake) * Math.min(1, dt * 1.2);

    // sterzo: curvatura della traiettoria (anticipo) + errore di direzione + errore laterale (Stanley)
    const sA = s + v * 0.08;
    const fr = tr.frameAt(sA);
    let target = this.line.offsetAt(sA) + this.bias * (1 - Math.min(1, Math.abs(this.line.kappaAt(sA)) * 60)) + this.overtake;
    target = Math.max(-fr.hwR + 1.1, Math.min(fr.hwL - 1.1, target));
    const dOff = (this.line.offsetAt(sA + 4) - this.line.offsetAt(sA - 4)) / 8;
    const lineHeading = fr.heading + Math.atan(dOff);
    let he = lineHeading - ph.heading;
    while (he > Math.PI) he -= 2 * Math.PI;
    while (he < -Math.PI) he += 2 * Math.PI;
    const e = (ph.proj?.d ?? 0) - target;
    const wheelbase = ph.spec.a + ph.spec.b;
    const kLine = this.line.kappaAt(s + v * 0.15);
    const ff = Math.atan(wheelbase * kLine) * (1 + v * v * 0.00012);
    const delta = ff + he * 0.9 + Math.atan((-1.4 * e) / (v + 3)) - (ph.yawRate - v * kLine) * 0.03;
    const steerMax = ph.spec.steerMax / (1 + Math.pow(v / ph.spec.steerSpeed, 1.25));
    let steer = Math.max(-1, Math.min(1, delta / steerMax));
    steer = this.steerPrev + (steer - this.steerPrev) * Math.min(1, dt * 20);
    this.steerPrev = steer;

    // velocità obiettivo
    const look = Math.max(0, v * 0.12);
    let vt = Math.min(this.line.speedAt(s + look), this.line.speedAt(s + look + 6)) * this.pace;
    if (this.overtake !== 0) vt *= 0.985 + 0.015 * (1 - Math.min(1, Math.abs(this.overtake) / 4));
    if (this.mistake > 0) vt *= 1.035;
    vt *= this.followFactor;
    const err = vt - v;
    let throttle = 0, brake = 0;
    if (err > 0) throttle = Math.min(1, 0.35 + err * 0.35);
    else if (err > -1.2) throttle = Math.max(0, 0.35 + err * 0.3);
    else brake = Math.min(1, (-err - 1.2) * 0.16 + 0.15);
    // in uscita dalle curve dosa il gas se le ruote slittano
    if (ph.slipR > 0.95) throttle *= 0.6;
    // fuori pista: rientra con calma
    const surf = ph.surfaces[0]?.type;
    if (surf === 'gravel' || surf === 'grass') throttle = Math.min(throttle, 0.6);

    // bloccati (contro un muro, girati): dopo qualche secondo si riparte dalla pista
    const wrongWay = Math.cos(ph.heading - tr.frameAt(s).heading) < 0.2;
    if (this.enabled && raceTime > this.launchDelay + 3 && ((v < 3 && throttle > 0.3) || wrongWay)) this.stuck += dt; else this.stuck = Math.max(0, this.stuck - dt);
    if (this.stuck > 2.5) { this.stuck = 0; ph.resetToTrack(); }
    if (!this.enabled || raceTime < this.launchDelay) return { throttle: raceTime < this.launchDelay ? 0 : 0, brake: 1, steer: 0, drs: false };
    return { throttle, brake, steer, drs: true };
  }

  private followFactor = 1;

  /** gestione del traffico: sorpasso se più veloci, frenata se bloccati */
  private traffic(dt: number, s: number, v: number) {
    const me = this.car, tr = me.track;
    let target = 0;
    this.followFactor = 1;
    const myD = me.phys.proj?.d ?? 0;
    for (const o of this.all) {
      if (o === me) continue;
      const gap = tr.ahead(s, o.s);
      if (gap > 60 || gap < -1) continue;
      const od = o.phys.proj?.d ?? 0;
      const closing = v - o.phys.speed;
      const lat = od - myD;
      if (gap < 45 && (closing > 1.5 || gap < 14) && Math.abs(lat) < 3.2) {
        // lato del sorpasso: dove c'è più spazio rispetto alla traiettoria
        const f = tr.frameAt(o.s);
        const roomL = f.hwL - od, roomR = f.hwR + od;
        const side = roomL > roomR ? 1 : -1;
        const want = od + side * 3.3 - this.line.offsetAt(s + gap);
        if (Math.abs(want) > Math.abs(target)) target = want;
      }
      // troppo vicini dietro: non tamponare
      if (gap < 12 && Math.abs(lat) < 2.1) {
        const k = Math.max(0, (12 - gap) / 12);
        this.followFactor = Math.min(this.followFactor, o.phys.speed / Math.max(1, v) + 0.03 + (1 - k) * 0.1);
      }
    }
    const lim = 5;
    this.overtakeTarget = Math.max(-lim, Math.min(lim, target));
    if (target === 0) this.overtakeTarget = 0;
  }
}
