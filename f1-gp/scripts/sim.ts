// Simulazione senza grafica: giri dell'IA per tarare fisica e traiettoria. Uso: npx tsx scripts/sim.ts [auto] [secondi]
import { readFileSync } from 'node:fs';
import { Track } from '../src/game/Track';
import { Car } from '../src/game/Car';
import { PhysicsWorld } from '../src/physics/PhysicsWorld';
import { RacingLine } from '../src/ai/RacingLine';
import { AIDriver } from '../src/ai/AIDriver';
import { TEAMS } from '../src/data/teams';
import { DRIVERS } from '../src/data/drivers';
import { MONZA } from '../src/data/tracks/monza';

const nCars = +(process.argv[2] ?? 1), secs = +(process.argv[3] ?? 200);
await PhysicsWorld.init();
const world = new PhysicsWorld();
const geo = JSON.parse(readFileSync('src/data/tracks/monza.json', 'utf8'));
const track = new Track(geo, MONZA);
world.buildWalls(track);
const t0 = Date.now();
const line = new RacingLine(track);
console.log(`linea ideale in ${Date.now() - t0} ms, tempo teorico ${line.lapTime().toFixed(2)} s, vmax ${(Math.max(...line.speed) * 3.6).toFixed(0)}`);
const cars: Car[] = [], ais: AIDriver[] = [];
for (let k = 0; k < nCars; k++) {
  const d = DRIVERS[k];
  const car = new Car(world, track, TEAMS.find((t) => t.id === d.team)!, d);
  car.phys.place(track.length - 20 - k * 8, k % 2 ? -2.5 : 2.5);
  car.timer.autoStart = true;
  cars.push(car);
  const ai = new AIDriver(car, line, cars, 1);
  ai.launchDelay = 0;
  ais.push(ai);
}
let time = 0, off = 0, contacts = 0, vmax = 0;
const steps = secs / world.dt;
cars[0].timer.onLap = (t, v, sec) => console.log(`${cars[0].driver.code} giro ${t.toFixed(3)} ${v ? '' : '(non valido)'} settori ${sec.map((x) => x.toFixed(2)).join(' ')}`);
const minSpeeds: string[] = [];
let inCorner = false, cornerMin = 999;
for (let i = 0; i < steps; i++) {
  cars.forEach((c, k) => { c.phys.controls = ais[k].update(world.dt, time); c.phys.drsAllowed = true; c.phys.update(world.dt); });
  world.step();
  world.events.drainContactForceEvents(() => contacts++);
  time += world.dt;
  cars.forEach((c) => c.timer.update(time, c.s));
  const p = cars[0].phys;
  vmax = Math.max(vmax, p.kmh);
  if (p.surfaces.some((s) => s.type === 'grass' || s.type === 'gravel')) off++;
  if (cars[0].timer.laps === 1) {
    const ls = line.speedAt(cars[0].s) * 3.6;
    if (ls < 250) { inCorner = true; cornerMin = Math.min(cornerMin, p.kmh); }
    else if (inCorner) { minSpeeds.push(`${cornerMin.toFixed(0)}@${cars[0].s.toFixed(0)}`); inCorner = false; cornerMin = 999; }
  }
}
console.log(`vmax ${vmax.toFixed(0)} km/h, campioni fuori pista ${off}, eventi di contatto ${contacts}, minimi curve: ${minSpeeds.join(' ')}`);
cars.forEach((c) => console.log(c.driver.code, 'giri', c.timer.laps, 'best', c.timer.best?.toFixed(3), 's', c.s.toFixed(0), 'd', c.phys.proj.d.toFixed(1)));
