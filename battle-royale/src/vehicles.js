// Veicoli: jeep (sospensioni a raggi sulle 4 ruote, salti, pendenze, urti) e barca (galleggia, segue la corrente)
import * as THREE from 'three';
import { clamp, angDiff } from './util.js';

const G = 22;
const _p = new THREE.Vector3(), _f = { x: 0, z: 0 };

const SPEC = {
  jeep: { max: 27, rev: 8, acc: 11, brake: 26, turn: 1.9, half: [1.0, 1.95], clear: 0.05, hp: 900, seat: [0.42, 0.55, -0.25], wheels: [[0.85, 1.25], [-0.85, 1.25], [0.85, -1.3], [-0.85, -1.3]] },
  boat: { max: 21, rev: 6, acc: 8, brake: 10, turn: 1.4, half: [1.0, 2.2], clear: 0, hp: 600, seat: [0, 0.15, -1.3] },
};

export class Vehicle {
  constructor(game, type, x, z, rot) {
    this.game = game; this.type = type; this.S = SPEC[type];
    const src = type === 'jeep' ? game.A.jeep : game.A.boat;
    this.mesh = src.clone(true);
    this.mesh.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    this.wheels = [];
    if (type === 'jeep') this.mesh.traverse(o => { if (/^tire/.test(o.name)) this.wheels.push(o); });
    game.scene.add(this.mesh);
    const W = game.world, T = W.terrain;
    this.pos = new THREE.Vector3(x, type === 'boat' ? T.waterLevel(x, z) : W.col.ground(x, z, 500, 0.5), z);
    this.vel = new THREE.Vector3();
    this.yaw = rot; this.pitch = 0; this.roll = 0; this.speed = 0; this.vy = 0;
    this.hp = this.S.hp; this.driver = null; this.air = false; this.wheelRot = 0;
    this.box = { min: { x: 0, y: 0, z: 0 }, max: { x: 0, y: 0, z: 0 }, kind: 'solid', vehicle: this };
    this.syncBox(); W.col.add(this.box);
    this.sync();
  }

  syncBox() {
    const r = 1.25, b = this.box;
    b.min.x = this.pos.x - r; b.max.x = this.pos.x + r; b.min.z = this.pos.z - r; b.max.z = this.pos.z + r;
    b.min.y = this.pos.y + 0.3; b.max.y = this.pos.y + (this.type === 'jeep' ? 1.45 : 0.9);
  }

  forward(out) { return out.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }

  update(dt) {
    const W = this.game.world, T = W.terrain, S = this.S, d = this.driver;
    if (this.dead) return;
    const moving = d || Math.abs(this.speed) > 0.05 || this.air || Math.abs(this.vy) > 0.05;
    if (!moving && !this.wasMoving) { this.sync(); return; }
    this.wasMoving = moving;
    const inp = d ? d.input : { fz: 0, fx: 0, jump: false };
    W.col.remove(this.box);
    const wl = T.waterLevel(this.pos.x, this.pos.z), ground = T.height(this.pos.x, this.pos.z);
    const depth = wl - ground;
    let max = S.max;
    if (this.type === 'jeep') {
      // fuori strada si va più piano, nell'acqua profonda il motore si spegne
      const sf = T.surface(this.pos.x, this.pos.z, this._s || (this._s = {}));
      max *= 0.72 + Math.min(1, sf.road * 1.6) * 0.28;
      if (depth > 0.9) max *= 0.25;
      if (depth > 1.6) { this.speed *= 1 - dt * 2; if (d && d.isPlayer && !this.warned) { this.game.hud.banner('La jeep è affogata!', '#ccc', 1.5); this.warned = true; } }
    } else if (depth < 0.45) max = 1.5;   // barca in secca
    // motore, freno, sterzo
    const thr = this.air ? 0 : inp.fz;
    if (thr > 0.05) this.speed += (this.speed < 0 ? S.brake : S.acc) * thr * dt;
    else if (thr < -0.05) this.speed += (this.speed > 0 ? -S.brake : -S.acc * 0.7) * -thr * dt;
    else this.speed -= Math.sign(this.speed) * Math.min(Math.abs(this.speed), (this.type === 'boat' ? 2.5 : 4) * dt);
    if (inp.jump && !this.air) this.speed -= Math.sign(this.speed) * Math.min(Math.abs(this.speed), S.brake * 1.3 * dt);
    // pendenza: in salita rallenta, in discesa accelera
    if (this.type === 'jeep' && !this.air) this.speed -= Math.sin(this.pitch) * G * 0.55 * dt;
    this.speed = clamp(this.speed, -S.rev, max + (this.speed > max ? 0 : 0));
    if (this.speed > max) this.speed -= (this.speed - max) * Math.min(1, dt * 2);
    const steerK = clamp(Math.abs(this.speed) / 6, 0, 1) * (1 - Math.min(0.5, Math.abs(this.speed) / 60));
    if (!this.air) this.yaw -= inp.fx * S.turn * steerK * Math.sign(this.speed || 1) * dt;
    // velocità orizzontale: il veicolo slitta un po' (aderenza)
    this.forward(_p);
    const grip = this.type === 'boat' ? 1.8 : this.air ? 0.2 : 7;
    this.vel.x += (_p.x * this.speed - this.vel.x) * Math.min(1, dt * grip);
    this.vel.z += (_p.z * this.speed - this.vel.z) * Math.min(1, dt * grip);
    if (this.type === 'boat' || depth > 0.6) { T.flow(this.pos.x, this.pos.z, _f); this.vel.x += _f.x * dt * 1.5; this.vel.z += _f.z * dt * 1.5; }
    const ox = this.pos.x, oz = this.pos.z;
    this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
    const lim = T.half - 20; this.pos.x = clamp(this.pos.x, -lim, lim); this.pos.z = clamp(this.pos.z, -lim, lim);
    // urti: due cerchi (davanti e dietro)
    let hitWall = false;
    for (const s of [1.1, -1.1]) {
      const cx = this.pos.x + _p.x * s, cz = this.pos.z + _p.z * s;
      const q = { x: cx, y: this.pos.y + 0.2, z: cz };
      if (W.col.pushOut(q, 1.0, 1.3, 0.6)) { this.pos.x += q.x - cx; this.pos.z += q.z - cz; hitWall = true; }
    }
    if (this.type === 'boat') {
      // la barca non sale sulla terra
      const h2 = T.height(this.pos.x, this.pos.z), w2 = T.waterLevel(this.pos.x, this.pos.z);
      if (w2 - h2 < 0.35) { this.pos.x = ox; this.pos.z = oz; this.speed *= -0.2; hitWall = true; }
    }
    if (hitWall) {
      const real = Math.hypot(this.pos.x - ox, this.pos.z - oz) / Math.max(dt, 1e-4);
      const lost = Math.abs(this.speed) - real;
      if (lost > 9) this.crash(lost);
      this.speed = Math.sign(this.speed) * Math.min(Math.abs(this.speed), real);
      this.vel.multiplyScalar(0.5);
    }
    // altezza, beccheggio e rollio
    if (this.type === 'jeep') this.suspension(dt); else this.float(dt);
    this.runOver(dt);
    this.syncBox(); W.col.add(this.box);
    this.sync(dt);
  }

  suspension(dt) {
    const W = this.game.world, S = this.S;
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    const h = S.wheels.map(([wx, wz]) => {
      const x = this.pos.x + c * wx + s * wz, z = this.pos.z - s * wx + c * wz;
      return W.col.ground(x, z, this.pos.y + 1.2, 0.3, 0.6);
    });
    const front = (h[0] + h[1]) / 2, back = (h[2] + h[3]) / 2, left = (h[0] + h[2]) / 2, right = (h[1] + h[3]) / 2;
    const target = (h[0] + h[1] + h[2] + h[3]) / 4 + S.clear;
    const tp = Math.atan2(front - back, 2.55), tr = Math.atan2(left - right, 1.7);
    if (this.pos.y > target + 0.15) {
      // in aria: gravità, assetto quasi fermo
      this.air = true; this.vy -= G * dt; this.pos.y += this.vy * dt;
      this.pitch += (-0.05 - this.pitch) * dt * 0.8;
      if (this.pos.y <= target) this.land(target);
    } else {
      const wasAir = this.air;
      // sulla cresta di un dosso a velocità alta si decolla
      const climb = (target - this.pos.y) / Math.max(dt, 1e-3);
      if (wasAir) this.land(target);
      else {
        this.vy = climb; this.pos.y = target;
        if (this.lastClimb > 2.5 && climb < this.lastClimb - 7 && Math.abs(this.speed) > 12) { this.air = true; this.vy = this.lastClimb * 0.8; this.pos.y += 0.16; }
        this.lastClimb = climb;
      }
      this.pitch += (tp - this.pitch) * Math.min(1, dt * 10);
      this.roll += (tr - this.roll) * Math.min(1, dt * 10);
    }
    // ribaltato o su un pendio impossibile: si ferma
    if (Math.abs(this.pitch) > 0.75 && !this.air) this.speed *= 1 - dt * 3;
  }

  land(target) {
    const imp = -this.vy;
    this.pos.y = target; this.air = false; this.vy = 0; this.lastClimb = 0;
    if (imp > 6) { this.speed *= 0.85; this.game.audio && this.game.audio.play('land'); }
    if (imp > 14) this.crash(imp - 6);
  }

  float(dt) {
    const T = this.game.world.terrain, t = this.game.time;
    const wl = T.waterLevel(this.pos.x, this.pos.z), gr = T.height(this.pos.x, this.pos.z);
    const target = Math.max(wl - 0.15, gr);
    this.pos.y += (target - this.pos.y) * Math.min(1, dt * 6);
    const sp = Math.abs(this.speed);
    this.pitch = 0.04 * Math.sin(t * 1.7 + this.pos.x * 0.1) + Math.min(0.12, sp * 0.006);
    this.roll = 0.05 * Math.sin(t * 1.3 + this.pos.z * 0.1);
  }

  crash(v) {
    const dmg = Math.round(v * 6);
    this.damage(dmg);
    if (this.driver && v > 12) this.driver.damage(Math.round((v - 12) * 4), null, false, 'fall');
    this.game.audio && this.game.audio.play('hit');
  }

  damage(d, from) {
    this.hp -= d;
    if (this.hp <= 0 && !this.dead) {
      this.dead = true;
      const drv = this.driver;
      if (drv) { this.game.vehicles.exit(drv); drv.damage(60, from || null, false, 'fall'); }
      this.game.fx.debris && this.game.fx.debris(this.pos.clone().add(new THREE.Vector3(0, 1, 0)), 0x333333);
      this.mesh.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.color.multiplyScalar(0.25); } });
      this.speed = 0;
    }
  }

  // chi viene investito
  runOver(dt) {
    const sp = Math.abs(this.speed);
    if (sp < 6) return;
    this.forward(_p);
    for (const a of this.game.actors) {
      if (!a.alive || a === this.driver || a.vehicle || a.state !== 'ground') continue;
      const dx = a.pos.x - this.pos.x, dz = a.pos.z - this.pos.z;
      if (dx * dx + dz * dz > 6) continue;
      if (Math.abs(a.pos.y - this.pos.y) > 1.6) continue;
      if ((a.runT || 0) > this.game.time) continue;
      a.runT = this.game.time + 0.8;
      const dmg = Math.round(sp * 3.2);
      this.game.dealDamage(this.driver || a, a, dmg, false, a.pos.clone().add(new THREE.Vector3(0, 1, 0)), 'vehicle');
      a.vel.x += _p.x * sp * 0.6; a.vel.z += _p.z * sp * 0.6; a.vel.y = 5; a.grounded = false;
      this.speed *= 0.8;
    }
  }

  sync(dt = 0) {
    const m = this.mesh;
    m.position.copy(this.pos);
    m.rotation.set(0, 0, 0); m.rotation.order = 'YXZ';
    m.rotation.y = this.yaw; m.rotation.x = -this.pitch; m.rotation.z = this.roll;
    this.wheelRot += this.speed * dt / 0.42;
    for (const w of this.wheels) w.rotation.x = this.wheelRot;
  }

  seatPos(out) {
    const [sx, sy, sz] = this.S.seat, c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    return out.set(this.pos.x + c * sx + s * sz, this.pos.y + sy, this.pos.z - s * sx + c * sz);
  }
}

export class Vehicles {
  constructor(game) {
    this.game = game; this.list = [];
    for (const v of game.world.vehicleSpots) this.list.push(new Vehicle(game, v.type, v.x, v.z, v.rot));
  }

  nearest(actor, max = 3.6) {
    let best = null, bd = max;
    for (const v of this.list) {
      if (v.dead || v.driver) continue;
      const d = Math.hypot(v.pos.x - actor.pos.x, v.pos.z - actor.pos.z);
      if (d < bd && Math.abs(v.pos.y - actor.pos.y) < 2.5) { bd = d; best = v; }
    }
    return best;
  }

  enter(actor, v) {
    if (v.driver || v.dead || actor.vehicle) return false;
    v.driver = actor; actor.vehicle = v;
    actor.cancelHeal && actor.cancelHeal();
    actor.ads = false; actor.crouch = false; actor.vel.set(0, 0, 0);
    if (actor.isPlayer) { this.game.audio.play('pickup'); this.game.player.camYaw = v.yaw + Math.PI; }
    return true;
  }

  exit(actor) {
    const v = actor.vehicle; if (!v) return;
    v.driver = null; actor.vehicle = null;
    const c = Math.cos(v.yaw), s = Math.sin(v.yaw);
    // scende a sinistra; se è acqua profonda resta a galla
    actor.pos.set(v.pos.x + c * 1.9, v.pos.y + 0.6, v.pos.z - s * 1.9);
    const W = this.game.world;
    W.col.pushOut(actor.pos, 0.38, 1.8);
    actor.pos.y = Math.max(W.col.ground(actor.pos.x, actor.pos.z, actor.pos.y + 1, 0.38), actor.pos.y - 0.6);
    actor.vel.set(v.vel.x * 0.3, 0, v.vel.z * 0.3);
    actor.grounded = false;
    actor.updateGunMesh && actor.updateGunMesh();
  }

  update(dt) {
    for (const v of this.list) {
      v.update(dt);
      const d = v.driver;
      if (d) {
        if (!d.alive) { this.exit(d); continue; }
        v.seatPos(d.pos);
        d.yaw = v.yaw + Math.PI;
        d.vel.copy(v.vel);
      }
    }
  }
}

export { angDiff };
