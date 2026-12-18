// Intelligenza dei bot: lancio, bottino, combattimento, tempesta, cure, costruzione di riparo
import * as THREE from 'three';
import { WEAPONS } from './items.js';
import { POIS } from './terrain.js';
import { angDiff, clamp } from './util.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
const PREF = { ar: 28, smg: 12, shotgun: 5, sniper: 70, pistol: 16 };

export class Bot {
  constructor(game, actor, skill) {
    this.game = game; this.a = actor; this.skill = skill;
    this.think = Math.random() * 0.3;
    this.target = null; this.enemy = null; this.seenT = 0; this.trackT = 0;
    this.path = []; this.goal = null; this.mode = 'idle';
    this.strafe = 1; this.strafeT = 0; this.stuckT = 0; this.detourT = 0; this.detourYaw = 0;
    this.aimErr = new THREE.Vector3();
    this.claimed = null;
    this.lastPos = new THREE.Vector3();
    this.jumpT = 0; this.buildCd = 0;
    // luogo di atterraggio
    const r = Math.random();
    if (r < 0.75) { const p = POIS[Math.floor(Math.random() * POIS.length)]; this.land = { x: p.x + (Math.random() - 0.5) * p.r * 1.4, z: p.z + (Math.random() - 0.5) * p.r * 1.4 }; }
    else this.land = game.world.randomLand();
    actor.onDamaged = (from) => { if (from && from !== actor && from.alive) { this.enemy = from; this.seenT = game.time; this.underFire = game.time; } };
  }

  // quando lanciarsi dall'aereo: vicino alla proiezione del luogo sulla rotta
  planeUpdate(plane) {
    if (!this.landFixed) {
      // il luogo deve essere raggiungibile planando dalla rotta
      this.landFixed = true;
      const off = l => { const dx = l.x - plane.a.x, dz = l.z - plane.a.z; return Math.abs(dx * -plane.dir.z + dz * plane.dir.x); };
      if (off(this.land) > 380) {
        const ok = POIS.filter(p => off(p) < 330);
        if (ok.length && Math.random() < 0.8) { const p = ok[Math.floor(Math.random() * ok.length)]; this.land = { x: p.x + (Math.random() - 0.5) * p.r * 1.2, z: p.z + (Math.random() - 0.5) * p.r * 1.2 }; }
        else for (let k = 0; k < 60; k++) {
          const t = 0.1 + Math.random() * 0.8, o = (Math.random() - 0.5) * 600;
          const x = plane.a.x + (plane.b.x - plane.a.x) * t - plane.dir.z * o, z = plane.a.z + (plane.b.z - plane.a.z) * t + plane.dir.x * o;
          const T = this.game.world.terrain, h = T.height(x, z);
          if (h > 2.5 && h > T.waterLevel(x, z) + 1) { this.land = { x, z }; break; }
        }
      }
    }
    const d = Math.hypot(plane.pos.x - this.land.x, plane.pos.z - this.land.z);
    if (this.bestD === undefined || d < this.bestD) this.bestD = d;
    else if (d > this.bestD + 15 + Math.random() * 40 || plane.t > 0.97) return true;
    return false;
  }

  update(dt) {
    const a = this.a, g = this.game;
    if (!a.alive) return;
    if (a.state === 'fall' || a.state === 'glide') {
      const dx = this.land.x - a.pos.x, dz = this.land.z - a.pos.z, d = Math.hypot(dx, dz);
      a.yaw = Math.atan2(-dx, -dz);
      a.input.fz = d > 8 ? 1 : d / 8; a.input.fx = 0;
      return;
    }
    if (a.state !== 'ground') return;
    this.think -= dt; this.buildCd -= dt;
    if (this.think <= 0) { this.think = 0.18 + Math.random() * 0.1; this.decide(); }
    this.steer(dt);
  }

  bestGun() {
    const a = this.a; let best = -1, bs = 0;
    a.slots.forEach((w, i) => {
      if (!w) return; const d = WEAPONS[w.id];
      if (w.mag <= 0 && a.ammo[d.ammo] <= 0) return;
      let s = d.dmg * d.pellets * d.rpm / 60;
      const dist = this.enemy ? this.enemy.pos.distanceTo(a.pos) : 30;
      s *= dist < d.range[1] ? 1 : 0.5;
      if (w.id === 'shotgun' && dist < 10) s *= 3;
      if (w.id === 'sniper' && dist > 60) s *= 3;
      if (s > bs) { bs = s; best = i; }
    });
    return best;
  }

  visible(e) {
    const a = this.a;
    const o = a.eye(_a), t = _b.set(e.pos.x, e.pos.y + e.height * 0.7, e.pos.z);
    const d = t.distanceTo(o); const dir = _c.copy(t).sub(o).normalize();
    const h = this.game.world.col.raycast(o, dir, d, { glass: false });
    return !h || h.t > d - 0.6;
  }

  decide() {
    const a = this.a, g = this.game;
    // nemici: il più vicino visibile entro la portata
    const range = 75 + this.skill * 55;
    let best = null, bd = range;
    for (const e of g.actors) {
      if (e === a || !e.alive || e.state !== 'ground' && e.state !== 'glide') continue;
      const d = e.pos.distanceTo(a.pos);
      if (d >= bd) continue;
      // campo visivo di 200° (sempre se vicinissimo)
      const ang = Math.abs(angDiff(a.yaw, Math.atan2(-(e.pos.x - a.pos.x), -(e.pos.z - a.pos.z))));
      if (d > 12 && ang > 1.75 && e !== this.enemy) continue;
      if (!this.visible(e)) continue;
      bd = d; best = e;
    }
    if (best) { if (best !== this.enemy) { this.trackT = 0; this.reactT = (0.55 - this.skill * 0.35) + Math.random() * 0.3; } this.enemy = best; this.seenT = g.time; }
    else if (this.enemy && (!this.enemy.alive || g.time - this.seenT > 4)) this.enemy = null;

    const gun = this.bestGun();
    const storm = g.storm;
    const din = storm.distIn(a.pos);
    // rientro nella zona sicura se fuori o se si restringe e siamo lontani dal prossimo cerchio
    const dNext = Math.hypot(a.pos.x - storm.next.x, a.pos.z - storm.next.y);
    const avail = storm.state === 'wait' ? storm.timeLeft() + storm.shrink : storm.timeLeft();
    const needRotate = din < 5 || (dNext > storm.nextR * 0.8 && avail < (dNext - storm.nextR * 0.7) / 6 + 20);

    if (this.enemy && this.enemy.alive && (gun >= 0 || this.enemy.pos.distanceTo(a.pos) < 4)) {
      this.mode = 'fight';
      if (gun >= 0 && a.cur !== gun && a.cool <= 0 && a.reloadT <= 0) a.select(gun);
      if (gun < 0 && a.cur !== -1) a.select(-1);
      if (din < -10) this.mode = 'rotate'; // la tempesta prima di tutto
    } else if (needRotate) {
      this.mode = 'rotate';
    } else if (!this.enemy && g.time - (this.underFire || -99) > 4 && (a.healing || this.canHeal())) {
      this.mode = 'heal';
    } else if (this.enemy && gun < 0) {
      this.mode = 'flee';
    } else {
      this.mode = 'loot';
    }

    // obiettivo di movimento
    if (this.mode === 'rotate') {
      if (!this.rotGoal || Math.hypot(this.rotGoal.x - storm.next.x, this.rotGoal.z - storm.next.y) > storm.nextR * 0.7) {
        const ang = Math.random() * Math.PI * 2, d = Math.random() * storm.nextR * 0.6;
        this.rotGoal = { x: storm.next.x + Math.cos(ang) * d, z: storm.next.y + Math.sin(ang) * d };
      }
      this.setGoal(this.rotGoal);
    } else if (this.mode === 'loot') {
      this.pickLoot();
    } else if (this.mode === 'flee' && this.enemy) {
      const dx = a.pos.x - this.enemy.pos.x, dz = a.pos.z - this.enemy.pos.z, d = Math.hypot(dx, dz) || 1;
      this.setGoal({ x: a.pos.x + dx / d * 20, z: a.pos.z + dz / d * 20 });
      this.pickLoot(25);
    } else if (this.mode === 'heal') {
      this.goal = null; this.path = [];
      if (!a.healing) { if (!a.autoHeal('shield')) a.autoHeal('hp'); }
    }
    if (a.cur >= 0 && !a.weapon) a.select(-1);
    if (this.mode !== 'fight' && a.weapon && a.weapon.mag < WEAPONS[a.weapon.id].mag * 0.5 && !a.healing) a.startReload();
    if (this.mode !== 'fight' && a.cur < 0 && gun >= 0) a.select(gun);
  }

  canHeal() {
    const a = this.a, H = a.heals;
    return (H.medkit && a.hp < 90) || (H.bandage && a.hp < 75) || (H.shieldS && a.shield < 50) || (H.shieldL && a.shield < 90);
  }

  pickLoot(maxD = 80) {
    const a = this.a, L = this.game.loot;
    // raccogli se vicino
    const n = L.nearest(a, 1.6);
    if (n) {
      if (n.kind === 'chest') L.openChest(n.c, a);
      else if (this.wants(n.e.it)) L.take(a, n.e);
      else n.e.ignoreBy = a;
    }
    if (this.claimed && (this.claimed.opened || (this.claimed.it && !L.items.includes(this.claimed)))) this.claimed = null;
    if (this.claimed) {
      this.claimT = (this.claimT || 0) + 0.2;
      const c = this.claimed, dxz = Math.hypot(c.pos.x - a.pos.x, c.pos.z - a.pos.z);
      // arrivato sotto/sopra ma non lo raggiunge, o troppo tempo: lascia perdere
      if ((dxz < 1.2 && Math.abs(c.pos.y - a.pos.y) > 1.5) || this.claimT > 30) {
        c.ignoreBy = a; c.claim = null; this.claimed = null; this.claimT = 0; this.goal = null;
      }
    }
    if (!this.claimed || Math.random() < 0.05) {
      let best = null, bd = maxD;
      for (const e of L.items) {
        if (e.ignoreBy === a || (e.claim && e.claim !== a && e.claim.alive) || !this.wants(e.it)) continue;
        const d = Math.abs(e.pos.x - a.pos.x) + Math.abs(e.pos.z - a.pos.z) + Math.abs(e.pos.y - a.pos.y) * 3;
        if (d < bd) { bd = d; best = e; }
      }
      for (const c of L.chests) {
        if (c.opened || c.ignoreBy === a || (c.claim && c.claim !== a && c.claim.alive)) continue;
        const d = Math.abs(c.pos.x - a.pos.x) + Math.abs(c.pos.z - a.pos.z) + Math.abs(c.pos.y - a.pos.y) * 3 - 15;
        if (d < bd) { bd = d; best = c; }
      }
      if (best && best !== this.claimed) { if (this.claimed) this.claimed.claim = null; this.claimed = best; best.claim = a; this.claimT = 0; }
    }
    if (this.claimed) {
      const t = this.claimed.pos;
      this.setGoal({ x: t.x, z: t.z, y: t.y, house: this.claimed.house, floor: this.claimed.floor });
    } else {
      // niente in vista: vai verso la zona sicura o un luogo a caso
      if (!this.wander || Math.hypot(this.wander.x - a.pos.x, this.wander.z - a.pos.z) < 4) {
        const st = this.game.storm, ang = Math.random() * 6.28, d = Math.random() * Math.min(st.nextR, 150);
        this.wander = { x: st.next.x + Math.cos(ang) * d, z: st.next.y + Math.sin(ang) * d };
      }
      this.setGoal(this.wander);
    }
  }

  wants(it) {
    const a = this.a;
    if (it.type === 'weapon') {
      if (a.slots.includes(null)) return !a.slots.some(w => w && w.id === it.id && w.rarity >= it.rarity);
      return false;
    }
    if (it.type === 'ammo') return a.ammo[it.id] < 200 && a.slots.some(w => w && WEAPONS[w.id].ammo === it.id);
    if (it.type === 'heal') return a.heals[it.id] < 3;
    if (it.type === 'mats') return a.mats < 300;
    return false;
  }

  // percorso: per entrare nelle case passa dalla porta e, per il piano di sopra, dalla rampa
  setGoal(goal) {
    const a = this.a, W = this.game.world;
    if (this.goal && this.goal.x === goal.x && this.goal.z === goal.z && this.path.length) return;
    this.goal = goal; this.path = [];
    const cur = W.houseAt(a.pos);
    const curFloor = cur ? Math.max(0, Math.round((a.pos.y - cur.y) / cur.H)) : 0;
    const h = goal.house;
    if (cur && cur !== h) {
      if (curFloor > 0 && cur.ramp) this.path.push(cur.ramp.top, cur.ramp.bottom);
      this.path.push(cur.door.in, cur.door.out);
    }
    if (h) {
      const inside = cur === h;
      if (!inside) this.path.push(h.door.out, h.door.in);
      const fNow = inside ? curFloor : 0;
      if ((goal.floor || 0) > fNow && h.ramp) this.path.push(h.ramp.bottom, h.ramp.top);
      if ((goal.floor || 0) < fNow && h.ramp) this.path.push(h.ramp.top, h.ramp.bottom);
    }
    this.path.push(goal);
  }

  steer(dt) {
    const a = this.a, g = this.game;
    let fz = 0, fx = 0, sprint = false, jump = false, crouch = false;
    const e = this.enemy;
    if (this.mode === 'fight' && e && e.alive) {
      const dist = e.pos.distanceTo(a.pos);
      const w = a.weapon, pref = w ? PREF[w.id] : 2;
      // guarda il nemico
      const dx = e.pos.x - a.pos.x, dz = e.pos.z - a.pos.z;
      a.yaw = Math.atan2(-dx, -dz);
      const eyeY = a.pos.y + a.height - 0.15, ty = e.pos.y + e.height * 0.65;
      a.pitch = Math.atan2(ty - eyeY, Math.hypot(dx, dz));
      fz = dist > pref * 1.3 ? 1 : dist < pref * 0.6 ? -1 : 0;
      this.strafeT -= dt;
      if (this.strafeT <= 0) { this.strafe = Math.random() < 0.5 ? -1 : 1; this.strafeT = 0.5 + Math.random() * 1.2; if (Math.random() < 0.2 * this.skill) jump = true; this.crouchFight = Math.random() < 0.25 && w && w.id !== 'shotgun'; }
      fx = this.strafe * (w && w.id === 'sniper' ? 0.3 : 1);
      crouch = !!this.crouchFight && fz === 0;
      sprint = fz > 0 && dist > 40;
      a.ads = !!w && dist > 15 && Math.random() < 0.95;
      this.shoot(dt, dist);
      // riparo: un muro tra sé e il nemico quando si viene colpiti
      if (g.time - (this.underFire || -99) < 0.3 && a.mats >= 10 && this.buildCd <= 0 && Math.random() < this.skill * 0.6) {
        const p = g.build.placement(a, 'wall', a.yaw, 0);
        if (g.build.place(a, p)) this.buildCd = 2.5 + Math.random() * 3;
        else this.buildCd = 1;
      }
    } else {
      a.ads = false;
      // segue il percorso
      while (this.path.length) {
        const p = this.path[0];
        const d = Math.hypot(p.x - a.pos.x, p.z - a.pos.z);
        const reach = this.path.length > 1 ? 0.9 : 0.5;
        if (d < reach && (p.y === undefined || Math.abs(p.y - a.pos.y) < 1.6)) { this.path.shift(); this.stuckN = 0; continue; }
        break;
      }
      const p = this.path[0];
      if (p && this.mode !== 'heal') {
        const dx = p.x - a.pos.x, dz = p.z - a.pos.z, d = Math.hypot(dx, dz);
        let yaw = Math.atan2(-dx, -dz);
        if (this.detourT > 0) { this.detourT -= dt; yaw = this.detourYaw; }
        a.yaw += angDiff(a.yaw, yaw) * Math.min(1, dt * 8);
        a.pitch *= 0.9;
        fz = d > 0.3 ? Math.min(1, d / 1.5) : 0;
        sprint = d > 12 && !a.healing;
        // incastrato?
        const moved = Math.hypot(a.pos.x - this.lastPos.x, a.pos.z - this.lastPos.z) / Math.max(dt, 1e-3);
        if (fz > 0.5 && moved < 1.0) this.stuckT += dt; else this.stuckT = Math.max(0, this.stuckT - dt * 2);
        if (this.stuckT > 0.45) jump = true;
        if (this.stuckT > 1.4) { this.detourT = 0.8 + Math.random(); this.detourYaw = yaw + (Math.random() < 0.5 ? 1 : -1) * (1.2 + Math.random()); this.stuckT = 0; this.stuckN = (this.stuckN || 0) + 1; if (this.stuckN > 3) { this.goal = null; this.stuckN = 0; } }
      }
      // spara a muri costruiti che bloccano? no: abbassa l'arma
    }
    this.lastPos.copy(a.pos);
    a.input.fz = fz; a.input.fx = fx; a.input.sprint = sprint; a.input.jump = jump; a.input.crouch = crouch;
  }

  shoot(dt, dist) {
    const a = this.a, e = this.enemy, g = this.game;
    this.trackT += dt;
    if (this.reactT > 0) { this.reactT -= dt; return; }
    const w = a.weapon;
    if (!w && dist > 3) return;
    if (w && w.mag <= 0) { a.startReload(); return; }
    if (a.reloadT > 0 || a.healing) return;
    if (w && dist > WEAPONS[w.id].range[1] * 1.5) return;
    // errore di mira: angolare, si riduce mentre si segue il bersaglio
    const evel = Math.hypot(e.vel.x, e.vel.z);
    let err = (0.022 + 0.075 * (1 - this.skill)) * (1 + evel * 0.07) * Math.max(0.4, 1 - this.trackT * 0.25);
    if (e.crouch) err *= 1.2;
    if (w && w.id === 'sniper') { if (this.trackT < 1.5 - this.skill * 0.6) return; err *= 0.6; }
    // non sparare a raffica continua: brevi pause
    this.burstT = (this.burstT || 0) + dt;
    if (w && WEAPONS[w.id].auto && this.burstT > 0.6 + this.skill * 0.8) { if (this.burstT > 1.1 + (1 - this.skill) * 0.8) this.burstT = 0; return; }
    if (!a.canFire()) return;
    const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) * 1.4;
    this.aimErr.set(gauss(), gauss() * 0.8, gauss());
    const headAim = Math.random() < 0.08 + this.skill * 0.15;
    const t = _a.set(e.pos.x, e.pos.y + (headAim ? e.height - 0.15 : e.height * 0.62), e.pos.z);
    t.addScaledVector(this.aimErr, err * dist);
    // anticipa un po' il movimento
    t.addScaledVector(e.vel, dist / 500 * this.skill);
    a.spreadMul = 1.25;
    a.fire(t);
    void g; void clamp;
  }
}
