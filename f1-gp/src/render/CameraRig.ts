import * as THREE from 'three';
import type { CarParts } from './CarVisual';

export type CameraMode = 'chase' | 'far' | 'cockpit' | 'tcam';
export const CAMERA_MODES: CameraMode[] = ['chase', 'far', 'cockpit', 'tcam'];
export const CAMERA_NAMES: Record<CameraMode, string> = { chase: 'Esterna', far: 'Esterna lontana', cockpit: 'Cockpit', tcam: 'T-cam' };

/** Camera di inseguimento a molla smorzata, FOV dinamico, vibrazioni sui cordoli. */
export class CameraRig {
  mode: CameraMode = 'chase';
  private pos = new THREE.Vector3();
  private vel = new THREE.Vector3();
  private look = new THREE.Vector3();
  private shake = 0;
  private t = 0;
  private yawLag = 0;
  private first = true;

  constructor(public camera: THREE.PerspectiveCamera) {}

  cycle() {
    this.mode = CAMERA_MODES[(CAMERA_MODES.indexOf(this.mode) + 1) % CAMERA_MODES.length];
    this.first = true;
  }

  snap() { this.first = true; }

  update(dt: number, car: CarParts, info: { speed: number; heading: number; bump: number; latG: number; lonG: number; vel: THREE.Vector3 }) {
    this.t += dt;
    const cam = this.camera;
    const root = car.root;
    const kmh = info.speed * 3.6;
    // FOV in base alla velocità
    const baseFov = this.mode === 'cockpit' ? 72 : this.mode === 'tcam' ? 66 : 60;
    const targetFov = baseFov + Math.min(1, kmh / 330) ** 1.5 * (this.mode === 'cockpit' ? 10 : 14);
    cam.fov += (targetFov - cam.fov) * Math.min(1, dt * 3);
    cam.updateProjectionMatrix();

    this.shake += (Math.min(1, info.bump * Math.min(1, kmh / 120)) - this.shake) * Math.min(1, dt * 10);
    const sh = this.shake * (this.mode === 'cockpit' ? 0.012 : 0.03);
    const shx = (Math.sin(this.t * 57) + Math.sin(this.t * 91) * 0.5) * sh;
    const shy = (Math.sin(this.t * 73) + Math.cos(this.t * 113) * 0.5) * sh;

    if (this.mode === 'chase' || this.mode === 'far') {
      const dist = this.mode === 'far' ? 9.5 : 6.6, height = this.mode === 'far' ? 2.9 : 1.95;
      // la camera ritarda un po' l'imbardata: si vede la vettura che "entra" in curva
      let dy = info.heading - this.yawLag;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      this.yawLag += dy * Math.min(1, dt * 6.5);
      if (this.first) this.yawLag = info.heading;
      const f = new THREE.Vector3(Math.sin(this.yawLag), 0, Math.cos(this.yawLag));
      const target = root.position.clone().addScaledVector(f, -dist - Math.min(1.2, info.speed * 0.012)).add(new THREE.Vector3(0, height, 0));
      if (this.first) { this.pos.copy(target); this.vel.set(0, 0, 0); this.first = false; }
      // molla smorzata (critica) verso la posizione ideale
      const k = 90, c = 2 * Math.sqrt(k) * 0.95;
      const acc = target.clone().sub(this.pos).multiplyScalar(k).addScaledVector(this.vel, -c);
      // integrazione nel sistema della vettura per non restare indietro alle alte velocità
      this.vel.addScaledVector(acc, dt);
      this.pos.addScaledVector(this.vel, dt);
      this.pos.addScaledVector(info.vel, dt);
      // mai troppo lontana o sotto terra
      const off = this.pos.clone().sub(target);
      if (off.length() > 3) this.pos.copy(target).addScaledVector(off.normalize(), 3);
      this.pos.y = Math.max(this.pos.y, root.position.y + 0.6);
      cam.position.copy(this.pos).add(new THREE.Vector3(shx, shy, 0));
      this.look.copy(root.position).addScaledVector(f, 4).add(new THREE.Vector3(0, 0.75, 0));
      cam.lookAt(this.look);
    } else {
      const anchor = this.mode === 'cockpit' ? car.driverEye : car.tcam;
      anchor.updateWorldMatrix(true, false);
      const p = new THREE.Vector3().setFromMatrixPosition(anchor.matrixWorld);
      cam.position.copy(p).add(new THREE.Vector3(shx, shy, 0));
      const f = new THREE.Vector3(Math.sin(info.heading), 0, Math.cos(info.heading));
      // la testa si inclina con le forze laterali
      this.look.copy(p).addScaledVector(f, 20).add(new THREE.Vector3(0, this.mode === 'cockpit' ? -0.9 : -1.6, 0));
      cam.lookAt(this.look);
      cam.rotateZ(-info.latG * 0.012);
      this.first = true;
    }
  }
}
