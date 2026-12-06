import * as THREE from 'three';
import type { Team } from '../data/teams';
import type { Driver } from '../data/drivers';
import { CarPhysics } from '../physics/CarPhysics';
import type { PhysicsWorld } from '../physics/PhysicsWorld';
import type { Track } from './Track';
import type { CarParts } from '../render/CarVisual';
import { LapTimer } from './LapTimer';

/** Una vettura in gara: fisica + grafica + cronometro + identità. */
export class Car {
  phys: CarPhysics;
  timer: LapTimer;
  visual!: CarParts;
  isPlayer = false;
  totalS = 0;           // distanza percorsa nella gara (giri * L + s)
  position = 0;         // posizione in classifica
  finished = false;
  finishTime = 0;
  checkpoints: number[] = [];   // istante di passaggio a ogni checkpoint (per i distacchi)
  gapAhead = 0; gapLeader = 0;
  private pitch = 0; private roll = 0;

  constructor(world: PhysicsWorld, readonly track: Track, readonly team: Team, readonly driver: Driver) {
    this.phys = new CarPhysics(world, track);
    this.timer = new LapTimer(track.length, track.meta.sectors);
  }

  get s() { return this.phys.proj ? this.phys.proj.s : 0; }

  syncVisual(dt: number) {
    const p = this.phys.body.translation();
    const v = this.visual;
    v.root.position.set(p.x, p.y - 0.32, p.z);
    v.root.rotation.set(0, this.phys.heading, 0);
    // beccheggio e rollio estetici dalle accelerazioni
    const pr = this.phys.proj?.sample;
    const slopePitch = pr ? -Math.atan(pr.slope) : 0;
    this.pitch += ((-this.phys.lonG * 0.006 + slopePitch) - this.pitch) * Math.min(1, dt * 8);
    this.roll += ((this.phys.latG * 0.008) - this.roll) * Math.min(1, dt * 8);
    v.body.rotation.set(this.pitch, 0, this.roll);
    const sq = Math.min(0.03, this.phys.downforce / 900000);
    v.body.position.y = -sq;
    v.wheels.forEach((w) => (w.rotation.x = this.phys.wheelRot));
    v.steer.forEach((s) => (s.rotation.y = this.phys.steerAngle * 1.6));
    if (v.rearLight) {
      const harvesting = this.phys.controls.throttle < 0.05 && this.phys.speed > 15;
      (v.rearLight.material as THREE.MeshStandardMaterial).emissiveIntensity = harvesting ? (Math.floor(performance.now() / 125) % 2 ? 7 : 0.2) : 0.3;
    }
    if (v.drsFlap) v.drsFlap.rotation.x += ((this.phys.drsOpen ? -0.55 : 0) - v.drsFlap.rotation.x) * Math.min(1, dt * 14);
  }

  worldVel() { const l = this.phys.body.linvel(); return new THREE.Vector3(l.x, 0, l.z); }
}
