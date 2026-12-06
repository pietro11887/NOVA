import * as THREE from 'three';
import { Track } from './Track';
import { Car } from './Car';
import { Input } from './Input';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { buildTrackMesh, buildTerrain, applyPBRTextures, addMacroVariation } from '../render/TrackMesh';
import { RacingLine } from '../ai/RacingLine';
import { AIDriver } from '../ai/AIDriver';
import { createCarVisual } from '../render/CarVisual';
import { loadManifest, type Manifest } from '../render/Assets';
import { CameraRig, CAMERA_NAMES } from '../render/CameraRig';
import { Environment } from '../render/Environment';
import { createRenderer, PRESETS, type Quality } from '../render/Renderer';
import { Hud, type HudState } from '../ui/Hud';
import { PostFX } from '../render/PostFX';
import { Vegetation } from '../render/Vegetation';
import { Scenery } from '../render/Scenery';
import { Effects } from '../render/Effects';
import type { Team } from '../data/teams';
import type { Driver } from '../data/drivers';
import type { TrackMeta } from '../data/tracks';

export interface GameOptions {
  track: TrackMeta;
  team: Team;
  driver: Driver;
  mode: 'race' | 'timetrial';
  laps: number;
  quality: Quality;
}

/** Gioco: scena, fisica a passo fisso, camera, HUD. */
export class Game {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 6000);
  rig = new CameraRig(this.camera);
  input = new Input();
  physics!: PhysicsWorld;
  track!: Track;
  line!: RacingLine;
  manifest!: Manifest;
  autopilot: AIDriver | null = null;
  env!: Environment;
  hud!: Hud;
  post!: PostFX;
  veg!: Vegetation;
  scenery!: Scenery;
  fx!: Effects;
  cars: Car[] = [];
  player!: Car;
  time = 0;
  private acc = 0;
  private last = 0;
  private running = false;
  private bestTrace: number[] | null = null;
  private curTrace: number[] = [];
  onProgress?: (f: number, msg: string) => void;
  fixedDt: number | null = new URLSearchParams(location.search).has('fixed') ? 1 / 60 : null;  // test automatici

  constructor(private canvas: HTMLCanvasElement, private ui: HTMLElement, public opts: GameOptions) {
    this.renderer = createRenderer(canvas);
    addEventListener('resize', () => this.resize());
  }

  private resize() {
    const p = PRESETS[this.opts.quality];
    this.renderer.setPixelRatio(p.pixelRatio);
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.post?.setSize(innerWidth, innerHeight);
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
  }

  async init() {
    const o = this.opts;
    this.onProgress?.(0.05, 'Fisica');
    await PhysicsWorld.init();
    this.physics = new PhysicsWorld();
    this.onProgress?.(0.15, `Circuito: ${o.track.name}`);
    const geo = await o.track.load();
    this.track = new Track(geo, o.track);
    this.physics.buildWalls(this.track);

    this.onProgress?.(0.25, 'Ambiente');
    this.manifest = await loadManifest();
    const man = this.manifest;
    this.env = new Environment(this.scene, this.renderer, man.hdri?.sun ?? o.track.sunDir);
    const p = PRESETS[o.quality];
    this.env.setShadowQuality(p.shadowMap, p.shadowSize, p.shadowRadius);
    await this.env.load(man.hdri?.file ?? null);

    this.onProgress?.(0.45, 'Pista');
    this.line = new RacingLine(this.track);
    const tm = buildTrackMesh(this.track, { rubber: (i) => this.line.offset[i], braking: (i) => this.line.braking[i] });
    this.scene.add(tm.root);
    const terrain = buildTerrain(this.track);
    this.scene.add(terrain);
    const M = tm.materials;
    await applyPBRTextures(M, man.textures, [
      { key: 'asphalt', mat: M.asphaltMat, repeat: 2.2 },
      { key: 'pitlane', mat: M.runoffMat, repeat: 1.6, tint: 0xd0d4d8 },
      { key: 'grass', mat: M.grassMat, repeat: 1.2, noMap: true },
      { key: 'gravel', mat: M.gravelMat, repeat: 1.6, tint: 0xa89a88 },
      { key: 'concrete', mat: M.wallMat, repeat: 1 },
      { key: 'grass', mat: terrain.material as THREE.MeshStandardMaterial, repeat: 4200 / 6, noMap: true },
    ]);

    M.grassMat.color.set(0xa3b48e);
    (terrain.material as THREE.MeshStandardMaterial).color.set(0x9cad88);
    addMacroVariation(M.grassMat, 0.4);
    addMacroVariation(terrain.material as THREE.MeshStandardMaterial, 0.6);
    addMacroVariation(M.gravelMat, 0.0);
    this.onProgress?.(0.55, 'Scenografia');
    this.scenery = new Scenery({ track: this.track, line: this.line, manifest: man, preset: p });
    await this.scenery.build();
    this.scene.add(this.scenery.root);
    this.onProgress?.(0.62, 'Vegetazione');
    this.veg = new Vegetation(p.drawDistance * 0.11, p.drawDistance);
    this.veg.build(this.renderer, this.track, p.treeDensity);
    this.scene.add(this.veg.root);
    this.fx = new Effects(this.track, o.quality);
    this.scene.add(this.fx.root);
    (this.scene.fog as THREE.Fog).far = p.drawDistance;
    this.camera.far = p.drawDistance + 400;
    this.post = new PostFX(this.renderer, this.scene, this.camera, p);

    this.onProgress?.(0.7, 'Vetture');
    this.player = await this.addCar(o.team, o.driver, true);
    if (o.mode === 'timetrial') {
      this.player.phys.place(this.track.length - 400, 0);
      this.player.timer.autoStart = true;
    } else {
      this.player.phys.place(this.track.length - 12, -2);
      this.player.timer.start(0);
    }
    this.player.timer.onLap = (t, valid) => this.onPlayerLap(t, valid);
    // parametri di prova: ?start=<metri>&v0=<km/h>&autopilot
    const q = new URLSearchParams(location.search);
    if (q.has('start')) {
      const s0 = +q.get('start')!;
      this.player.phys.place(s0, this.line.offsetAt(s0));
      const v0 = +(q.get('v0') ?? 0) / 3.6, hd = this.player.phys.heading;
      this.player.phys.body.setLinvel({ x: Math.sin(hd) * v0, y: 0, z: Math.cos(hd) * v0 }, true);
      this.player.phys.gear = 6;
    }
    if (q.has('autopilot')) this.autopilot = new AIDriver(this.player, this.line, this.cars, 1);
    this.player.timer.onSector = () => {};

    this.hud = new Hud(this.ui, this.track, o.track.shortName);
    this.resize();
    this.onProgress?.(1, 'Pronti');
  }

  async addCar(team: Team, driver: Driver, isPlayer: boolean) {
    const car = new Car(this.physics, this.track, team, driver);
    car.isPlayer = isPlayer;
    car.visual = await createCarVisual(team, driver, isPlayer ? 'high' : 'low');
    this.scene.add(car.visual.root);
    this.cars.push(car);
    return car;
  }

  private onPlayerLap(t: number, valid: boolean) {
    const best = this.player.timer.best;
    if (valid && best === t) {
      this.bestTrace = this.curTrace.slice();
      this.hud.showToast(`GIRO VELOCE<small>${fmt(t)}</small>`, 3, 'purple');
    } else this.hud.showToast(`${valid ? 'GIRO' : 'GIRO NON VALIDO'}<small>${fmt(t)}</small>`, 3, valid ? '' : '');
    this.curTrace = [];
  }

  start() {
    this.running = true;
    this.last = performance.now();
    requestAnimationFrame(this.frame);
  }

  private frame = (now: number) => {
    if (!this.running) return;
    requestAnimationFrame(this.frame);
    const dt = this.fixedDt ?? Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.update(dt);
    this.lastDt = dt;
    this.render();
  };

  private update(dt: number) {
    const inp = this.input;
    inp.pollPadButtons();
    if (inp.hit('KeyC')) this.rig.cycle();
    if (inp.hit('KeyR')) { this.player.phys.resetToTrack(); this.player.timer.invalidate(); this.rig.snap(); }
    const pc = this.player.phys;
    pc.controls = inp.read(dt, pc.speed);
    if (this.autopilot) { this.autopilot.launchDelay = 0; pc.controls = this.autopilot.update(dt, this.time + 10); }
    pc.drsAllowed = this.drsZoneAt(pc.proj?.s ?? 0) !== null;

    // fisica a passo fisso
    this.acc += dt;
    const h = this.physics.dt;
    let steps = 0;
    while (this.acc >= h && steps < 12) {
      for (const c of this.cars) c.phys.update(h);
      this.physics.step();
      this.time += h;
      for (const c of this.cars) c.timer.update(this.time, c.s);
      this.acc -= h; steps++;
    }
    if (steps >= 12) this.acc = 0;

    // limiti della pista: quattro ruote fuori
    if (pc.surfaces.length && pc.surfaces.every((s) => s.type !== 'asphalt' && s.type !== 'kerb')) this.player.timer.invalidate();
    // traccia del giro per il delta
    const tm = this.player.timer;
    if (tm.started) {
      const k = Math.floor(this.player.s / 10);
      if (this.curTrace.length <= k && this.player.s < this.track.length - 20) this.curTrace[k] = tm.lapTime(this.time);
    }

    for (const c of this.cars) c.syncVisual(dt);
    this.rig.update(dt, this.player.visual, {
      speed: pc.speed, heading: pc.heading, bump: pc.bump, latG: pc.latG, lonG: pc.lonG, vel: this.player.worldVel(),
    });
    this.env.follow(this.player.visual.root.position);
    this.veg.update(this.camera.position);
    this.scenery.update(dt);
    this.fx.update(dt, this.cars, this.camera);
    this.post.blurAmount = Math.max(0, Math.min(1, (pc.speed * 3.6 - 120) / 200)) * 0.6;
    this.updateHud(dt);
  }

  drsZoneAt(s: number) {
    for (const z of this.track.meta.drs) {
      const len = this.track.ahead(z.start, z.end);
      if (this.track.ahead(z.start, s) < len) return z;
    }
    return null;
  }

  private updateHud(dt: number) {
    const pc = this.player.phys, tm = this.player.timer;
    let delta: number | null = null;
    if (this.bestTrace && tm.started) {
      const k = Math.floor(this.player.s / 10);
      const ref = this.bestTrace[k];
      if (ref != null) delta = tm.lapTime(this.time) - ref;
    }
    const sectors: HudState['sectors'] = [0, 1, 2].map((i) => {
      const t = i < tm.sector ? tm.current[i] : (tm.sector === 0 ? tm.lastSectors[i] : null);
      if (t == null) return { time: null, state: 'none' as const };
      const best = tm.bestSectors[i];
      return { time: t, state: best != null && t <= best + 1e-6 ? 'purple' as const : 'yellow' as const };
    });
    const st: HudState = {
      speed: pc.kmh, gear: pc.gear, rpm: pc.rpm, rpmMax: pc.spec.rpmLimit, throttle: pc.controls.throttle, brake: pc.controls.brake,
      lap: tm.laps + 1, laps: this.opts.mode === 'race' ? this.opts.laps : 0, lapTime: tm.lapTime(this.time),
      best: tm.best, last: tm.last, delta, sectors, sector: tm.sector, position: 1, total: this.cars.length, valid: tm.valid,
      drs: pc.drsOpen ? 'open' : pc.drsAllowed ? 'available' : 'off',
      standings: [],
      cars: this.cars.map((c) => ({ x: c.visual.root.position.x, z: c.visual.root.position.z, color: c.team.colors.hud, player: c.isPlayer })),
      cameraName: CAMERA_NAMES[this.rig.mode],
    };
    this.hud.update(dt, st);
  }

  private lastDt = 1 / 60;
  private render() {
    this.post.render(this.lastDt);
  }
}

function fmt(t: number) {
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}
