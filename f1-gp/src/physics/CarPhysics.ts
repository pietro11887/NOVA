import RAPIER from '@dimforge/rapier3d-compat';
import type { Track, Projection, SurfaceInfo } from '../game/Track';
import { type CarSpec, F1_2026, RHO, G, engineTorque, gearRatio } from './CarSpec';
import type { PhysicsWorld } from './PhysicsWorld';

export interface CarControls {
  throttle: number;   // 0..1
  brake: number;      // 0..1
  steer: number;      // -1..1 (+ sinistra)
  drs: boolean;       // richiesta di apertura
  shiftUp?: boolean;
  shiftDown?: boolean;
}

const RIDE_H = 0.32;

/**
 * Dinamica arcade ma credibile: modello a bicicletta con curve di aderenza tipo Pacejka,
 * trasferimento di carico, deportanza e resistenza aerodinamica in funzione della velocità,
 * cambio a 8 marce, controllo di trazione, aderenza ridotta su erba e ghiaia.
 * Rapier gestisce i contatti con muri e avversari (il corpo può solo imbardare).
 */
export class CarPhysics {
  readonly spec: CarSpec;
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  controls: CarControls = { throttle: 0, brake: 0, steer: 0, drs: false };
  autoGear = true;
  tc = true;

  // stato leggibile da grafica, audio, HUD
  gear = 1;
  rpm = 4200;
  speed = 0;            // m/s
  vx = 0; vy = 0; yawRate = 0;
  heading = 0;
  steerAngle = 0;
  drsOpen = false;
  drsAllowed = false;
  slipF = 0; slipR = 0;  // 0..1+ quanto si è oltre il limite
  wheelSpin = 0;
  lockup = 0;
  latG = 0; lonG = 0;
  surfaces: SurfaceInfo[] = [];
  proj!: Projection;
  bump = 0;
  shiftTimer = 0;
  shiftCount = 0;       // cambiate fatte (per l'audio)
  wheelRot = 0;
  downforce = 0;
  private ax = 0;
  private hint = -1;
  private time = 0;

  constructor(private physics: PhysicsWorld, private track: Track, spec: CarSpec = F1_2026) {
    this.spec = spec;
    const desc = RAPIER.RigidBodyDesc.dynamic()
      .enabledRotations(false, true, false)
      .enabledTranslations(true, false, true)
      .setAngularDamping(0.4)
      .setCanSleep(false)
      .setCcdEnabled(true);
    this.body = physics.world.createRigidBody(desc);
    const cd = RAPIER.ColliderDesc.cuboid(0.92, 0.5, 2.75)
      .setMassProperties(spec.mass, { x: 0, y: 0, z: 0 }, { x: 600, y: spec.inertia, z: 600 }, { x: 0, y: 0, z: 0, w: 1 })
      .setFriction(0.35).setRestitution(0.2)
      .setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS)
      .setContactForceEventThreshold(1500);
    this.collider = physics.world.createCollider(cd, this.body);
  }

  get position() { return this.body.translation(); }
  get kmh() { return this.speed * 3.6; }

  place(s: number, d: number) {
    const p = this.track.pointAt(s, d);
    this.body.setTranslation({ x: p.x, y: p.y + RIDE_H, z: p.z }, true);
    this.body.setRotation({ x: 0, y: Math.sin(p.heading / 2), z: 0, w: Math.cos(p.heading / 2) }, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.hint = p.i;
    this.heading = p.heading;
    this.gear = 1;
    this.proj = this.track.project(p.x, p.z, this.hint);
  }

  /** riporta in pista sul punto più vicino (tasto R) */
  resetToTrack() {
    const t = this.body.translation();
    const pr = this.track.project(t.x, t.z, this.hint);
    const hw = pr.d > 0 ? pr.sample.hwL : pr.sample.hwR;
    const d = Math.max(-hw + 2, Math.min(hw - 2, pr.d * 0.5));
    this.place(pr.s, d);
  }

  private mf(alpha: number) {
    const B = 1.25 / this.spec.peakSlip;
    return Math.sin(1.45 * Math.atan(B * alpha));
  }

  update(dt: number) {
    const sp = this.spec;
    this.time += dt;
    const t = this.body.translation();
    const q = this.body.rotation();
    const psi = 2 * Math.atan2(q.y, q.w);
    this.heading = psi;
    const fx = Math.sin(psi), fz = Math.cos(psi);
    const lx = Math.cos(psi), lz = -Math.sin(psi);
    const v = this.body.linvel();
    const r = this.body.angvel().y;
    const vx = v.x * fx + v.z * fz;
    const vy = v.x * lx + v.z * lz;
    const speed = Math.hypot(v.x, v.z);
    this.vx = vx; this.vy = vy; this.yawRate = r; this.speed = speed;

    // pista sotto la vettura e superfici delle quattro ruote
    this.proj = this.track.project(t.x, t.z, this.hint);
    this.hint = this.proj.i;
    const half = sp.track / 2;
    const wheelPts = [
      [sp.a, half], [sp.a, -half], [-sp.b, half], [-sp.b, -half],
    ];
    this.surfaces = wheelPts.map(([la, ll]) => {
      const wx = t.x + fx * la + lx * ll, wz = t.z + fz * la + lz * ll;
      return this.track.surfaceAt(this.track.project(wx, wz, this.hint));
    });
    const gripF = (this.surfaces[0].grip + this.surfaces[1].grip) / 2;
    const gripR = (this.surfaces[2].grip + this.surfaces[3].grip) / 2;
    const dragS = this.surfaces.reduce((a, s) => a + s.drag, 0) / 4;
    this.bump = this.surfaces.reduce((a, s) => a + s.bump, 0) / 4;

    // aerodinamica e DRS
    this.drsOpen = this.controls.drs && this.drsAllowed && this.controls.brake < 0.05;
    const qd = 0.5 * RHO * speed * speed;
    const ClA = sp.ClA * (this.drsOpen ? sp.drsCl : 1);
    const CdA = sp.CdA * (this.drsOpen ? sp.drsCd : 1);
    const down = qd * ClA;
    this.downforce = down;
    const drag = qd * CdA;

    // carichi verticali per asse (statici + aerodinamici + trasferimento longitudinale)
    const L = sp.a + sp.b, W = sp.mass * G;
    const transfer = (sp.mass * this.ax * sp.cgH) / L;
    const Fzf = Math.max(0.15 * W, (W * sp.b) / L + down * sp.aeroBalance - transfer);
    const Fzr = Math.max(0.15 * W, (W * sp.a) / L + down * (1 - sp.aeroBalance) + transfer);
    // sensibilità al carico: l'aderenza specifica cala un po' quando il carico cresce
    const loadK = (Fz: number, Fz0: number) => 1.08 - 0.08 * Math.min(3, Fz / Fz0);
    const muF = sp.mu * gripF * loadK(Fzf, (W * sp.b) / L);
    const muR = sp.mu * gripR * loadK(Fzr, (W * sp.a) / L);
    const FmaxF = muF * Fzf, FmaxR = muR * Fzr;

    // sterzo: meno angolo ad alta velocità
    const steerMax = sp.steerMax / (1 + Math.pow(speed / sp.steerSpeed, 1.25));
    const delta = this.controls.steer * steerMax;
    this.steerAngle = delta;

    // cambio
    this.shiftTimer = Math.max(0, this.shiftTimer - dt);
    const wheelW = vx / sp.wheelR;
    const reverse = this.gear === 0;
    let rpm = reverse ? (Math.abs(wheelW) * 12 * 60) / (2 * Math.PI) : (Math.abs(wheelW) * gearRatio(sp, this.gear) * 60) / (2 * Math.PI);
    if (this.autoGear && !reverse && this.shiftTimer === 0) {
      if (rpm > sp.rpmLimit * 0.965 && this.gear < sp.gearTop.length && this.controls.throttle > 0.1) this.shift(1);
      else if (this.gear > 1) {
        const lower = (Math.abs(wheelW) * gearRatio(sp, this.gear - 1) * 60) / (2 * Math.PI);
        if (lower < sp.rpmLimit * 0.86 && rpm < sp.rpmPeak * 0.78) this.shift(-1);
      }
    }
    if (!this.autoGear && this.shiftTimer === 0) {
      if (this.controls.shiftUp && this.gear < 8) this.shift(1);
      if (this.controls.shiftDown && this.gear > 1) this.shift(-1);
    }
    // retromarcia: freno tenuto da fermi
    if (this.gear >= 1 && speed < 0.8 && this.controls.brake > 0.5 && this.controls.throttle < 0.05) this.gear = 0;
    if (this.gear === 0 && this.controls.throttle > 0.1) this.gear = 1;

    rpm = reverse ? rpm : (Math.abs(wheelW) * gearRatio(sp, this.gear) * 60) / (2 * Math.PI);
    // giri del motore: con frizione che slitta in partenza resta in coppia
    const rpmTarget = Math.max(sp.rpmIdle + this.controls.throttle * 5500 * (speed < 12 ? 1 : 0), rpm);
    this.rpm += (Math.min(sp.rpmLimit + 150, rpmTarget) - this.rpm) * Math.min(1, dt * 18);

    // trazione
    let Fdrive = 0;
    if (this.gear === 0) {
      Fdrive = -this.controls.brake * 4000 * (vx > -6 ? 1 : 0);
    } else if (this.shiftTimer === 0) {
      const limiter = this.rpm >= sp.rpmLimit ? 0.1 : 1;
      Fdrive = (engineTorque(sp, Math.max(this.rpm, sp.rpmIdle)) * gearRatio(sp, this.gear) / sp.wheelR) * this.controls.throttle * limiter;
    }
    // derive (calcolate prima: la forza laterale ha la precedenza nell'ellisse di aderenza)
    const vxa = Math.max(Math.abs(vx), 4.5);
    const alphaF = Math.atan2(vy + sp.a * r, vxa) - delta * (vx >= 0 ? 1 : -1);
    const alphaR = Math.atan2(vy - sp.b * r, vxa);
    const latF = FmaxF * this.mf(alphaF), latR = FmaxR * this.mf(alphaR);
    const longAvailF = FmaxF * Math.sqrt(Math.max(0, 1 - (latF / FmaxF) ** 2));
    const longAvailR = FmaxR * Math.sqrt(Math.max(0, 1 - (latR / FmaxR) ** 2));

    // trazione: il controllo di trazione lascia solo l'aderenza che avanza
    const tractionLimit = Math.max(FmaxR * 0.3, longAvailR * 0.97);
    this.wheelSpin = Fdrive > tractionLimit ? Math.min(1, (Fdrive - tractionLimit) / FmaxR) : 0;
    if (this.tc) Fdrive = Math.min(Fdrive, tractionLimit);
    else Fdrive = Math.min(Fdrive, FmaxR * (1 - 0.2 * this.wheelSpin));

    // freni con ABS arcade: mai oltre l'aderenza disponibile (ma si può frenare in curva)
    const brakeIn = this.gear === 0 ? 0 : this.controls.brake;
    const dir = vx >= 0 ? 1 : -1;
    const req = brakeIn * sp.brakeForce;
    let Fbf = req * sp.brakeBias, Fbr = req * (1 - sp.brakeBias);
    const capF = Math.max(FmaxF * 0.45, longAvailF) * 0.97, capR = Math.max(FmaxR * 0.45, longAvailR) * 0.97;
    this.lockup = Math.max(0, (Fbf - capF) / (FmaxF + 1));
    const lowV = Math.abs(vx) > 0.3 ? dir : vx / 0.3;
    Fbf = Math.min(Fbf, capF) * lowV;
    Fbr = Math.min(Fbr, capR) * lowV;

    const Fxf = -Fbf;
    const Fxr = Fdrive - Fbr;

    const combF = Math.sqrt(Math.max(0.1, 1 - (Fxf / FmaxF) ** 2));
    const combR = Math.sqrt(Math.max(0.1, 1 - (Fxr / FmaxR) ** 2));
    const Fyf = -latF * combF;
    const Fyr = -latR * combR;
    this.slipF = Math.abs(alphaF) / sp.peakSlip;
    this.slipR = Math.abs(alphaR) / sp.peakSlip;

    const cd = Math.cos(delta), sd = Math.sin(delta);
    const roll = sp.rollRes * (W + down) + dragS * W;
    let Fx = Fxr + Fxf * cd - Fyf * sd - drag * Math.sign(vx) - roll * Math.tanh(vx / 0.5);
    let Fy = Fyf * cd + Fxf * sd + Fyr;
    let Mz = sp.a * (Fyf * cd + Fxf * sd) - sp.b * Fyr;

    // quasi fermi: niente slittamenti numerici
    if (speed < 1.2 && this.controls.throttle < 0.05 && this.gear !== 0) {
      Fx = -vx * sp.mass * 4; Fy = -vy * sp.mass * 4; Mz = -r * sp.inertia * 4;
    }

    this.ax += ((Fx / sp.mass) - this.ax) * Math.min(1, dt * 12);
    this.lonG = this.ax / G;
    this.latG = (Fy / sp.mass) / G;

    // pendenza: componente del peso lungo la pista
    const s = this.proj.sample;
    const gx = -W * s.slope * s.tx, gz = -W * s.slope * s.tz;

    this.body.resetForces(false);
    this.body.resetTorques(false);
    this.body.addForce({ x: fx * Fx + lx * Fy + gx, y: 0, z: fz * Fx + lz * Fy + gz }, true);
    this.body.addTorque({ x: 0, y: Mz, z: 0 }, true);

    // quota: segue la superficie (asse Y bloccato nel solutore)
    const bumpY = this.bump > 0.5 ? Math.sin(this.time * 70) * 0.006 * this.bump : 0;
    this.body.setTranslation({ x: t.x, y: this.proj.y + RIDE_H + bumpY, z: t.z }, false);

    this.wheelRot += (vx / sp.wheelR) * dt;
  }

  private shift(dir: number) {
    this.gear += dir;
    this.shiftTimer = this.spec.shiftTime;
    this.shiftCount++;
  }
}
