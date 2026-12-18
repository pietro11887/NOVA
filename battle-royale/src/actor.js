// Personaggio (giocatore o bot): fisica, animazioni, arma in mano, sparo, inventario, cure
import * as THREE from 'three';
import { cloneSoldier } from './assets.js';
import { WEAPONS, PICKAXE, HEALS, AMMO, RARITY } from './items.js';
import { clamp } from './util.js';

const G = 22, JUMP = 7.4;
const SPEED = { walk: 5.3, sprint: 7.4, crouch: 2.7, ads: 3.4 };
export const HEIGHT = 1.8, CROUCH_H = 1.25, RADIUS = 0.38;

let GRIP = null; // trasformazione arma -> mano, calcolata una volta
let SPINE = null;

function computeGrip(A) {
  const c = cloneSoldier(A);
  c.root.scale.setScalar(1); c.root.updateMatrixWorld(true);
  const mixer = new THREE.AnimationMixer(c.root);
  mixer.clipAction(A.clips['simple shoot']).play(); mixer.update(0.15);
  c.root.updateMatrixWorld(true);
  const Hw = c.hand.matrixWorld.clone();
  const hp = new THREE.Vector3().setFromMatrixPosition(Hw);
  // l'arma punta in avanti (+Z del modello), impugnatura nella mano, leggermente in avanti e in basso
  const s = 1 / A.soldierScale; // il soldato a scala 1 è grande 1/soldierScale volte
  const W = new THREE.Matrix4().compose(
    hp.clone().add(new THREE.Vector3(0.0, -0.03, 0.06).multiplyScalar(s)),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI),
    new THREE.Vector3(s, s, s));
  GRIP = new THREE.Matrix4().copy(Hw).invert().multiply(W);
}

const CLIPS = {
  idle: 'idle simple', walk: 'simple walk', run: 'run', cidle: 'crouch idle', cwalk: 'walk crouch', jump: 'jump',
  shoot: 'simple shoot', cshoot: 'crouch shoot', rIdle: 'reload idle', rWalk: 'reload walk', rRun: 'reload run', rCrouch: 'reload crouch',
  death: 'simple death', cdeath: 'crouch death',
};

export class Actor {
  constructor(game, name, opts = {}) {
    this.game = game; this.name = name; this.isPlayer = !!opts.player;
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3();
    this.yaw = 0; this.pitch = 0;
    this.aimDir = new THREE.Vector3(0, 0, -1);
    this.hp = 100; this.shield = 0; this.alive = true;
    this.slots = [null, null, null, null, null];
    this.cur = -1; // -1 = piccone
    this.ammo = { light: 0, medium: 0, shells: 0, heavy: 0 };
    this.heals = { bandage: 0, medkit: 0, shieldS: 0, shieldL: 0 };
    this.mats = 0;
    this.state = 'plane';
    this.crouch = false; this.sprint = false; this.ads = false; this.grounded = false;
    this.cool = 0; this.reloadT = 0; this.healT = 0; this.healing = null; this.swing = 0;
    this.bloom = 0; this.kills = 0; this.damageDone = 0;
    this.lastHitBy = null; this.lastHitT = -99;
    this.input = { fx: 0, fz: 0, jump: false, sprint: false, crouch: false };
    this.color = opts.color;
    this.buildModel();
  }

  get height() { return this.crouch ? CROUCH_H : HEIGHT; }
  get weapon() { return this.cur >= 0 ? this.slots[this.cur] : null; }
  get wdef() { const w = this.weapon; return w ? WEAPONS[w.id] : null; }
  eye(out = new THREE.Vector3()) { return out.set(this.pos.x, this.pos.y + this.height - 0.15, this.pos.z); }

  buildModel() {
    const A = this.game.A;
    if (!GRIP) computeGrip(A);
    const c = cloneSoldier(A);
    this.model = c; this.root = new THREE.Group(); this.root.add(c.root);
    if (this.color) {
      c.mesh.material = c.mesh.material.clone();
      c.mesh.material.color = new THREE.Color(this.color);
    }
    c.root.traverse(o => { if (/Spine1(_\d+)?$/.test(o.name)) this.spine = o; });
    this.mixer = new THREE.AnimationMixer(c.root);
    this.actions = {};
    for (const [k, n] of Object.entries(CLIPS)) {
      const a = this.mixer.clipAction(A.clips[n]);
      if (k === 'death' || k === 'cdeath' || k === 'jump') { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
      this.actions[k] = a;
    }
    this.anim = null;
    this.play('idle');
    this.gunHolder = new THREE.Group(); this.gunHolder.matrixAutoUpdate = false; this.gunHolder.matrix.copy(GRIP);
    c.hand.add(this.gunHolder);
    this.gunMeshes = {};
    // piccone procedurale
    const pk = new THREE.Group();
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.75, 6), new THREE.MeshLambertMaterial({ color: 0x6b4a2a }));
    handle.rotation.x = Math.PI / 2; handle.position.z = -0.2;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.06), new THREE.MeshLambertMaterial({ color: 0x8fa3b8 }));
    head.position.set(0, 0, -0.55); head.rotation.y = 0;
    const head2 = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.22, 5), new THREE.MeshLambertMaterial({ color: 0x8fa3b8 }));
    head2.rotation.z = -Math.PI / 2; head2.position.set(0.34, 0, -0.55);
    pk.add(handle, head, head2); pk.rotation.x = -0.9;
    this.pickaxeMesh = pk; this.gunHolder.add(pk);
    // deltaplano
    this.glider = makeGlider(this.color || 0xffb02e); this.glider.visible = false; this.root.add(this.glider);
    this.game.scene.add(this.root);
    this.updateGunMesh();
  }

  updateGunMesh() {
    for (const m of Object.values(this.gunMeshes)) m.visible = false;
    const w = this.weapon;
    this.pickaxeMesh.visible = !w;
    if (!w) return;
    const key = WEAPONS[w.id].model;
    if (!this.gunMeshes[key]) {
      const m = this.game.A.weapons[key].clone(true);
      this.gunMeshes[key] = m; this.gunHolder.add(m);
    }
    this.gunMeshes[key].visible = true;
  }

  play(k, fade = 0.15) {
    if (this.anim === k) return;
    const next = this.actions[k];
    next.reset().setEffectiveWeight(1).play();
    if (this.anim) this.actions[this.anim].crossFadeTo(next, fade, false);
    this.anim = k;
  }

  // ---------- inventario ----------
  pickup(it) {
    if (it.type === 'weapon') {
      let i = this.slots.indexOf(null);
      let dropped = null;
      if (i < 0) { i = this.cur >= 0 ? this.cur : 0; dropped = this.slots[i]; }
      this.slots[i] = { ...it };
      if (i === this.cur) { this.reloadT = 0; this.updateGunMesh(); }
      else if (this.cur < 0) this.select(i);
      return { ok: true, dropped };
    }
    if (it.type === 'ammo') { this.ammo[it.id] = Math.min(999, this.ammo[it.id] + it.n); return { ok: true }; }
    if (it.type === 'mats') { this.mats = Math.min(999, this.mats + it.n); return { ok: true }; }
    if (it.type === 'heal') {
      const max = HEALS[it.id].stack, have = this.heals[it.id];
      if (have >= max) return { ok: false };
      const take = Math.min(it.n, max - have); this.heals[it.id] += take;
      return { ok: true, rest: it.n - take };
    }
    return { ok: false };
  }

  select(i) {
    if (i >= 0 && !this.slots[i]) return;
    if (this.cur === i) return;
    this.cur = i; this.reloadT = 0; this.cancelHeal();
    this.cool = Math.max(this.cool, 0.25);
    this.updateGunMesh();
    if (this.isPlayer) this.game.audio.play('equip');
  }

  bestWeaponSlot() {
    let best = -1, bs = -1;
    this.slots.forEach((w, i) => { if (!w) return; const d = WEAPONS[w.id]; const s = d.dmg * d.pellets * (d.rpm / 60) * RARITY[w.rarity].dmg * ((w.mag > 0 || this.ammo[d.ammo] > 0) ? 1 : 0.01); if (s > bs) { bs = s; best = i; } });
    return best;
  }

  // ---------- cure ----------
  startHeal(kind) {
    if (this.healing || !this.alive || this.state !== 'ground') return false;
    const h = HEALS[kind];
    if (!this.heals[kind]) return false;
    if (h.hp && this.hp >= h.maxHp) return false;
    if (h.shield && this.shield >= h.maxShield) return false;
    this.healing = kind; this.healT = h.time; this.reloadT = 0;
    if (this.isPlayer) this.game.audio.play('heal');
    return true;
  }
  cancelHeal() { this.healing = null; this.healT = 0; }
  autoHeal(type) {
    const H = this.heals;
    if (type === 'hp') {
      if (H.medkit && this.hp < 55) return this.startHeal('medkit');
      if (H.bandage && this.hp < 75) return this.startHeal('bandage');
      if (H.medkit && this.hp < 100) return this.startHeal('medkit');
    } else {
      if (H.shieldS && this.shield < 50) return this.startHeal('shieldS');
      if (H.shieldL && this.shield < 100) return this.startHeal('shieldL');
    }
    return false;
  }

  // ---------- ricarica ----------
  startReload() {
    const w = this.weapon; if (!w || this.reloadT > 0) return;
    const d = WEAPONS[w.id];
    if (w.mag >= d.mag || this.ammo[d.ammo] <= 0) return;
    this.cancelHeal();
    this.reloadT = d.reload;
    if (this.isPlayer) this.game.audio.play('reload');
  }

  // ---------- danno ----------
  damage(amount, from, head, kind = 'gun') {
    if (!this.alive) return 0;
    let a = amount;
    const s = Math.min(this.shield, a); this.shield -= s; a -= s;
    this.hp -= a;
    this.lastHitBy = from; this.lastHitT = this.game.time;
    if (this.onDamaged) this.onDamaged(from, amount);
    if (this.hp <= 0) { this.hp = 0; this.die(from, kind, head); }
    return amount;
  }

  die(killer, kind, head) {
    this.alive = false; this.state = 'dead';
    this.cancelHeal(); this.reloadT = 0;
    this.play(this.crouch ? 'cdeath' : 'death', 0.1);
    this.glider.visible = false;
    this.deadT = 0;
    this.game.onKill(this, killer, kind, head);
  }

  // ---------- sparo ----------
  canFire() {
    return this.alive && this.state === 'ground' && this.cool <= 0 && !this.healing;
  }

  // target: punto mirato (Vector3). Restituisce true se ha sparato
  fire(target) {
    if (!this.canFire()) return false;
    const w = this.weapon;
    if (!w) return this.swingPickaxe(target);
    const d = WEAPONS[w.id];
    if (this.reloadT > 0) { if (d.perShell && w.mag > 0) this.reloadT = 0; else return false; }
    if (w.mag <= 0) { this.startReload(); if (this.isPlayer) this.game.audio.play('empty'); this.cool = 0.25; return false; }
    w.mag--; this.cool = 60 / d.rpm;
    const eye = this.eye(_v1);
    const dir = _v2.copy(target).sub(eye).normalize();
    const moving = Math.hypot(this.vel.x, this.vel.z) > 0.5;
    let spread = (this.ads ? d.ads : d.hip) + this.bloom;
    if (moving) spread *= this.ads ? 1.4 : 1.35; if (!this.grounded) spread *= 1.8; if (this.crouch) spread *= 0.75;
    if (this.spreadMul) spread *= this.spreadMul;
    const rm = RARITY[w.rarity].dmg;
    let totalHits = 0;
    for (let p = 0; p < d.pellets; p++) {
      const sd = randomCone(dir, spread, _v3);
      const hit = this.game.shoot(this, eye, sd, d.range[1] * 1.6 + 60);
      if (hit && hit.actor) {
        const dist = hit.t;
        const fall = dist <= d.range[0] ? 1 : dist >= d.range[1] ? d.minDmg : 1 - (1 - d.minDmg) * (dist - d.range[0]) / (d.range[1] - d.range[0]);
        const dmg = Math.round(d.dmg * rm * fall * (hit.head ? d.hs : 1));
        totalHits++;
        this.game.dealDamage(this, hit.actor, dmg, hit.head, hit.point);
      } else if (hit && hit.box && hit.box.piece) {
        this.game.build.damagePiece(hit.box.piece, Math.round(d.dmg * rm * (d.pellets > 1 ? 1 : 1.2)), this);
      }
      this.game.fx.tracer(this.muzzle(), hit ? hit.point : _v4.copy(eye).addScaledVector(sd, 200), d.pellets > 1 ? 0.5 : 1);
      if (hit && !hit.actor) this.game.fx.impact(hit.point, hit.box && hit.box.kind === 'glass' ? 0xcfeeff : hit.terrain ? 0x8b7a5a : 0xcccccc);
    }
    this.bloom = Math.min(this.bloom + d.bloom, 0.08);
    this.game.fx.flash(this.muzzle());
    this.game.audio.shot(d.sound, this.pos, this.isPlayer);
    if (this.isPlayer) this.game.player.recoil(d);
    this.firedT = this.game.time;
    if (w.mag === 0 && this.ammo[d.ammo] > 0) this.autoReloadT = 0.35;
    void totalHits;
    return true;
  }

  swingPickaxe(target) {
    this.cool = PICKAXE.rate; this.swing = 0.3;
    const eye = this.eye(_v1);
    const dir = _v2.copy(target).sub(eye).normalize();
    const hit = this.game.shoot(this, eye, dir, PICKAXE.range + (this.isPlayer ? 0.8 : 0));
    if (this.isPlayer) this.game.audio.play('swing');
    if (!hit) return true;
    if (hit.actor) this.game.dealDamage(this, hit.actor, PICKAXE.dmg, false, hit.point, 'pickaxe');
    else if (hit.box && hit.box.piece) this.game.build.damagePiece(hit.box.piece, 50, this);
    else if (hit.box || hit.terrain) {
      // raccolta materiali
      const gain = hit.box && hit.box.kind === 'tree' ? 15 : hit.box ? 10 : 0;
      if (gain) { this.mats = Math.min(999, this.mats + gain); if (this.isPlayer) this.game.hud.floatText(hit.point, '+' + gain, '#e8c27a'); }
      this.game.fx.impact(hit.point, hit.box && hit.box.kind === 'tree' ? 0xa27a4a : 0xbbbbbb);
      if (this.isPlayer) this.game.audio.play(gain ? 'harvest' : 'thud');
    }
    return true;
  }

  muzzle(out = _v5) {
    const w = this.weapon;
    if (!w || !this.model.root.visible) return this.eye(out);
    const m = this.gunMeshes[WEAPONS[w.id].model];
    const len = { m4: 0.6, mp5: 0.4, r870: 0.68, l118: 0.95, g17: 0.16 }[WEAPONS[w.id].model];
    m.updateWorldMatrix(true, false);
    return out.set(0, 0.05, -len).applyMatrix4(m.matrixWorld);
  }

  // ---------- aggiornamento ----------
  update(dt) {
    const g = this.game;
    if (this.state === 'dead') {
      this.deadT += dt;
      if (this.deadT < 3 || this.near) this.mixer.update(dt);
      if (this.deadT > 9) this.root.visible = false;
      return;
    }
    if (this.state === 'plane') { this.root.visible = false; return; }
    this.root.visible = true;
    this.cool = Math.max(0, this.cool - dt);
    this.bloom = Math.max(0, this.bloom - dt * 0.09);
    if (this.swing > 0) this.swing -= dt;
    if (this.autoReloadT > 0) { this.autoReloadT -= dt; if (this.autoReloadT <= 0) this.startReload(); }
    // ricarica
    if (this.reloadT > 0) {
      this.reloadT -= dt;
      if (this.reloadT <= 0) {
        const w = this.weapon;
        if (w) {
          const d = WEAPONS[w.id];
          if (d.perShell) {
            if (this.ammo[d.ammo] > 0 && w.mag < d.mag) { w.mag++; this.ammo[d.ammo]--; if (w.mag < d.mag && this.ammo[d.ammo] > 0) this.reloadT = d.reload; }
          } else {
            const n = Math.min(d.mag - w.mag, this.ammo[d.ammo]); w.mag += n; this.ammo[d.ammo] -= n;
          }
        }
        if (this.reloadT <= 0) this.reloadT = 0;
      }
    }
    // cure
    if (this.healing) {
      this.healT -= dt;
      if (this.healT <= 0) {
        const h = HEALS[this.healing];
        this.heals[this.healing]--;
        if (h.hp) this.hp = Math.min(h.maxHp, this.hp + h.hp);
        if (h.shield) this.shield = Math.min(h.maxShield, this.shield + h.shield);
        if (this.isPlayer) g.audio.play('healed');
        this.healing = null;
      }
    }
    this.physics(dt);
    this.animate(dt);
  }

  physics(dt) {
    const g = this.game, W = g.world, inp = this.input;
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    // direzione voluta in coordinate mondo (fz avanti, fx destra)
    let wx = -sy * inp.fz + cy * inp.fx, wz = -cy * inp.fz - sy * inp.fx;
    const l = Math.hypot(wx, wz); if (l > 1) { wx /= l; wz /= l; }

    if (this.state === 'fall' || this.state === 'glide') {
      const glide = this.state === 'glide';
      const hs = glide ? 17 : 24;
      this.vel.x += (wx * hs - this.vel.x) * Math.min(1, dt * 1.5);
      this.vel.z += (wz * hs - this.vel.z) * Math.min(1, dt * 1.5);
      const vy = glide ? -8.5 : (inp.fz > 0.3 ? -58 : -42);
      this.vel.y += (vy - this.vel.y) * Math.min(1, dt * 2);
      this.pos.addScaledVector(this.vel, dt);
      this.pos.x = clamp(this.pos.x, -600, 600); this.pos.z = clamp(this.pos.z, -600, 600);
      const gr = W.col.ground(this.pos.x, this.pos.z, this.pos.y, RADIUS);
      if (!glide && (this.pos.y - gr < 75 || this.deploy)) { this.state = 'glide'; this.glider.visible = true; if (this.isPlayer) g.audio.play('glider'); }
      if (this.pos.y <= gr + 0.02) {
        this.pos.y = gr; this.state = 'ground'; this.glider.visible = false; this.vel.set(0, 0, 0); this.grounded = true;
        W.col.pushOut(this.pos, RADIUS, HEIGHT);
        if (this.onLand) this.onLand();
      }
      return;
    }

    // a terra
    const inWater = this.pos.y < -0.9;
    let sp = this.crouch ? SPEED.crouch : this.ads ? SPEED.ads : (inp.sprint && inp.fz > 0.3 && !this.healing && !this.reloadT) ? SPEED.sprint : SPEED.walk;
    if (this.healing) sp *= 0.5;
    if (inWater) sp *= 0.55;
    this.sprint = sp === SPEED.sprint;
    const acc = this.grounded ? 14 : 3;
    this.vel.x += (wx * sp - this.vel.x) * Math.min(1, dt * acc);
    this.vel.z += (wz * sp - this.vel.z) * Math.min(1, dt * acc);
    // accovacciarsi (non se c'è un soffitto)
    if (inp.crouch !== this.crouch) {
      if (inp.crouch || W.col.ceiling(this.pos, RADIUS, HEIGHT) > this.pos.y + HEIGHT) this.crouch = inp.crouch;
    }
    if (inp.jump && this.grounded && !inWater) { this.vel.y = JUMP; this.grounded = false; this.crouch = false; this.cancelHeal(); if (this.anim !== 'jump') this.play('jump', 0.05); }
    this.vel.y -= G * dt;
    const prevY = this.pos.y;
    this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
    this.pos.y += this.vel.y * dt;
    // confini
    this.pos.x = clamp(this.pos.x, -580, 580); this.pos.z = clamp(this.pos.z, -580, 580);
    W.col.pushOut(this.pos, RADIUS, this.height);
    // soffitto
    if (this.vel.y > 0) {
      const c = W.col.ceiling(this.pos, RADIUS, this.height);
      if (this.pos.y + this.height > c) { this.pos.y = c - this.height; this.vel.y = 0; }
    }
    // suolo (anche scendendo dai gradini se si era già a terra)
    const gr = W.col.ground(this.pos.x, this.pos.z, Math.max(this.pos.y, prevY), RADIUS);
    const snap = this.grounded && this.vel.y <= 0 ? 0.6 : 0.0;
    if (this.pos.y <= gr + snap && this.vel.y <= 0.01) {
      const impact = -this.vel.y;
      this.pos.y = gr;
      if (!this.grounded && impact > 17) this.damage(Math.round((impact - 17) * 7), null, false, 'fall');
      this.vel.y = 0; this.grounded = true;
    } else this.grounded = false;
    // acqua: si galleggia
    if (this.pos.y < -1.25) { this.pos.y = -1.25; this.vel.y = Math.max(0, this.vel.y); this.grounded = true; }
  }

  animate(dt) {
    const sp = Math.hypot(this.vel.x, this.vel.z);
    const R = this.model.root;
    this.root.position.copy(this.pos);
    let targetYaw = this.yaw + Math.PI;
    if (this.state === 'fall') {
      this.play('idle');
      R.rotation.x = 1.25; R.position.y = 0.9;
    } else if (this.state === 'glide') {
      this.play('idle'); R.rotation.x = 0.15; R.position.y = 0;
      this.glider.position.set(0, 2.4, 0);
    } else {
      R.rotation.x = 0; R.position.y = 0;
      const moving = sp > 0.6;
      const reloading = this.reloadT > 0 && !this.wdef?.perShell;
      const firing = this.game.time - (this.firedT || -9) < 0.35 || this.ads;
      let k;
      if (!this.grounded && this.anim === 'jump') k = 'jump';
      else if (!this.grounded && this.vel.y < -3) k = 'jump';
      else if (this.crouch) k = reloading ? 'rCrouch' : moving ? 'cwalk' : firing ? 'cshoot' : 'cidle';
      else if (reloading) k = moving ? (this.sprint ? 'rRun' : 'rWalk') : 'rIdle';
      else if (moving) k = this.sprint ? 'run' : 'walk';
      else k = (firing || this.weapon) ? 'shoot' : 'idle';
      if (k !== 'jump' || this.anim !== 'jump') this.play(k);
      const a = this.actions[this.anim];
      if (k === 'walk' || k === 'rWalk') a.timeScale = sp / 2.4;
      else if (k === 'run' || k === 'rRun') a.timeScale = sp / 6.0;
      else if (k === 'cwalk') a.timeScale = sp / 1.6;
      else if (k === 'shoot' || k === 'cshoot') a.timeScale = 0.0;
      else a.timeScale = 1;
      // camminando di lato il corpo guarda dove si mira
    }
    // rotazione del corpo
    let d = targetYaw - R.rotation.y;
    while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
    R.rotation.y += d * Math.min(1, dt * 14);
    // distanza dalla camera: animazione ridotta se lontano
    const far = this.distCam > 140;
    this.animAcc = (this.animAcc || 0) + dt;
    if (!far || this.animAcc > 0.1) {
      this.mixer.update(this.animAcc); this.animAcc = 0;
      // inclina il busto verso dove si mira (dopo l'animazione, una volta per aggiornamento)
      if (this.spine && this.state === 'ground') this.spine.rotation.x += clamp(-this.pitch, -0.9, 0.9) * 0.75;
    }
    if (this.swing > 0 && !this.weapon) this.pickaxeMesh.rotation.x = -0.9 + Math.sin((0.3 - this.swing) / 0.3 * Math.PI) * 1.4;
  }
}

function makeGlider(color) {
  const g = new THREE.Group();
  const shape = new THREE.Shape(); shape.moveTo(0, 1.4); shape.lineTo(2.2, -0.6); shape.lineTo(0, -0.1); shape.lineTo(-2.2, -0.6); shape.closePath();
  const wing = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide }));
  wing.rotation.x = -Math.PI / 2 + 0.15;
  const stripe = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshLambertMaterial({ color: 0x222222, side: THREE.DoubleSide }));
  stripe.scale.set(0.35, 0.9, 1); stripe.rotation.x = -Math.PI / 2 + 0.15; stripe.position.y = 0.01;
  const lm = new THREE.LineBasicMaterial({ color: 0x333333 });
  const lines = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-2, 0, 0.5), new THREE.Vector3(0, -1.2, 0), new THREE.Vector3(2, 0, 0.5), new THREE.Vector3(0, -1.2, 0), new THREE.Vector3(0, 0, -1.3), new THREE.Vector3(0, -1.2, 0)]), lm);
  g.add(wing, stripe, lines);
  return g;
}

const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3(), _v5 = new THREE.Vector3();
const _t1 = new THREE.Vector3(), _t2 = new THREE.Vector3();
export function randomCone(dir, angle, out) {
  if (angle <= 0) return out.copy(dir);
  // direzione casuale entro un cono (distribuzione più fitta al centro)
  const a = Math.random() * Math.PI * 2, r = angle * Math.sqrt(Math.random()) * 0.9;
  _t1.set(0, 1, 0); if (Math.abs(dir.y) > 0.95) _t1.set(1, 0, 0);
  _t1.cross(dir).normalize(); _t2.copy(dir).cross(_t1).normalize();
  return out.copy(dir).addScaledVector(_t1, Math.cos(a) * Math.tan(r)).addScaledVector(_t2, Math.sin(a) * Math.tan(r)).normalize();
}

export { AMMO };
