import RAPIER from '@dimforge/rapier3d-compat';
import type { Track } from '../game/Track';

export const GROUP_WALL = 0x0001;
export const GROUP_CAR = 0x0002;

/** Mondo fisico Rapier: barriere come trimesh verticali, vetture come corpi dinamici a imbardata libera. */
export class PhysicsWorld {
  world!: RAPIER.World;
  events!: RAPIER.EventQueue;
  readonly dt = 1 / 240;
  static rapier = RAPIER;

  static async init() { await RAPIER.init(); }

  constructor() {
    this.world = new RAPIER.World({ x: 0, y: 0, z: 0 });
    this.world.timestep = this.dt;
    this.events = new RAPIER.EventQueue(true);
  }

  buildWalls(track: Track) {
    for (const side of [1, -1]) {
      const verts: number[] = [];
      const idx: number[] = [];
      const n = track.n;
      for (let i = 0; i < n; i++) {
        const s = track.samples[i];
        const w = side > 0 ? s.wallL : s.wallR;
        const x = s.x + s.nx * w * side, z = s.z + s.nz * w * side;
        verts.push(x, s.y - 2, z, x, s.y + 3, z);
      }
      for (let i = 0; i < n; i++) {
        const a = i * 2, b = ((i + 1) % n) * 2;
        idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
      const desc = RAPIER.ColliderDesc.trimesh(new Float32Array(verts), new Uint32Array(idx))
        .setFriction(0.25).setRestitution(0.15)
        .setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS)
        .setContactForceEventThreshold(2000);
      this.world.createCollider(desc);
    }
  }

  step() {
    this.world.step(this.events);
  }
}
