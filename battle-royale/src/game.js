// Partita: aereo, personaggi, colpi, danni, eliminazioni, tempesta, fine partita
import * as THREE from 'three';
import { World } from './world.js';
import { Actor, RADIUS } from './actor.js';
import { Player } from './player.js';
import { Bot } from './bot.js';
import { Loot } from './loot.js';
import { Storm } from './storm.js';
import { Builder } from './build.js';
import { FX } from './fx.js';
import { Vehicles } from './vehicles.js';
import { HUD } from './hud.js';
import { WEAPONS, AMMO, RARITY } from './items.js';

const NAMES = ['Lupo_99', 'NebbiaNera', 'xX_Falco_Xx', 'Tempesta88', 'Gufo', 'SpadaRotta', 'Rospo_Re', 'Zanzara', 'CapitanPizza', 'Ombra_7',
  'Volpe', 'Ragno', 'Bomber_ITA', 'Mirtillo', 'Pantera', 'Saetta', 'TopoGigio_No', 'Fulmine', 'Cobra', 'Orso_Bruno', 'Vento', 'Scheggia',
  'Tarantola', 'Ninja_Ra', 'Granchio', 'Lince', 'Corvo', 'MaxPower', 'Briciola', 'Tuono', 'Ghepardo', 'Riccio', 'Squalo', 'Aquila',
  'Pinguino', 'Ghiro', 'Ferro', 'Cometa', 'Polpo', 'Barracuda', 'Vipera', 'Nebbia', 'Uragano', 'Sasso', 'Fenice', 'Gelo', 'Drago_Pigro', 'Merlo', 'Bufera'];
const TINTS = [0xffffff, 0xd6e4ff, 0xffe2c4, 0xcff5cf, 0xffd4d4, 0xe2d4ff, 0xbdbdbd, 0xfff2a8, 0xc8f0ff, 0xf0c8a0];

export class Game {
  constructor(renderer, A, audio, input, settings) {
    this.renderer = renderer; this.A = A; this.audio = audio; this.input = input; this.settings = settings;
    this.time = 0; this.over = false; this.paused = false;
    const scene = this.scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0xc6dcec, 200, 900);
    this.fogBase = scene.fog.color.clone();
    this.camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.08, 6000);
    // luci
    scene.add(new THREE.HemisphereLight(0xd8ecff, 0x5a6a3a, 1.25));
    const sun = this.sun = new THREE.DirectionalLight(0xfff0d8, 2.3);
    sun.position.set(120, 200, 80);
    if (settings.shadows) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(settings.quality === 'high' ? 2048 : 1024, settings.quality === 'high' ? 2048 : 1024);
      const s = sun.shadow.camera; s.left = s.bottom = -70; s.right = s.top = 70; s.near = 10; s.far = 500;
      sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04;
    }
    scene.add(sun); scene.add(sun.target);

    this.world = new World(scene, A, settings.seed, settings.quality);
    this.world.makePlaneMesh = makePlane;
    this.world.build();
    this.fogFar = this.world.q.far;
    this.fx = new FX(this);
    this.build = new Builder(this);
    this.storm = new Storm(this);
    this.loot = new Loot(this);
    this.loot.spawnAll(this.world, settings.seed + 1);
    this.vehicles = new Vehicles(this);
    this.bullets = [];

    // personaggi
    this.actors = [];
    const pa = new Actor(this, settings.name || 'Tu', { player: true, color: 0xffffff });
    this.actors.push(pa);
    this.player = new Player(this, pa, input);
    this.bots = [];
    const names = NAMES.slice().sort(() => Math.random() - 0.5);
    for (let i = 0; i < settings.bots; i++) {
      const a = new Actor(this, names[i % names.length], { color: TINTS[i % TINTS.length] });
      this.actors.push(a);
      const skill = Math.max(0.05, Math.min(0.98, settings.skill + (Math.random() - 0.5) * 0.3));
      this.bots.push(new Bot(this, a, skill));
    }
    this.hud = new HUD(this);
    this.setupPlane();
    this.stormTick = 0;
    this.startT = 0;
  }

  setupPlane() {
    const ang = Math.random() * Math.PI * 2, off = (Math.random() - 0.5) * 900;
    const dir = new THREE.Vector3(Math.cos(ang), 0, Math.sin(ang)), perp = new THREE.Vector3(-dir.z, 0, dir.x);
    const a = dir.clone().multiplyScalar(-1900).addScaledVector(perp, off), b = dir.clone().multiplyScalar(1900).addScaledVector(perp, off);
    a.y = b.y = 280;
    const mesh = makePlane();
    mesh.lookAt(dir.clone()); // orienta
    this.scene.add(mesh);
    this.plane = { a, b, dir, pos: a.clone(), t: 0, speed: 62, len: a.distanceTo(b), mesh, active: true };
    mesh.position.copy(a); mesh.rotation.y = Math.atan2(dir.x, dir.z);
    for (const act of this.actors) { act.state = 'plane'; act.pos.copy(a); }
    this.player.camYaw = Math.atan2(-dir.x, -dir.z) + 2.2; this.player.camPitch = -0.3;
  }

  jump(actor) {
    if (actor.state !== 'plane') return;
    actor.state = 'fall';
    actor.pos.copy(this.plane.pos).add(new THREE.Vector3(0, -4, 0));
    actor.vel.copy(this.plane.dir).multiplyScalar(this.plane.speed * 0.4);
    actor.root.visible = true;
  }
  playerJump() { this.jump(this.player.actor); this.audio.play('jump'); }

  aliveCount() { return this.actors.reduce((n, a) => n + (a.alive ? 1 : 0), 0); }

  // ---------- colpi ----------
  raycastAll(o, d, maxT, ignore) {
    const hw = this.world.col.raycast(o, d, maxT);
    let best = hw ? hw.t : maxT, res = hw;
    for (const a of this.actors) {
      if (a === ignore || !a.alive || a.state === 'plane') continue;
      const h = rayActor(o, d, a, best);
      if (h && h.t < best) { best = h.t; res = h; }
    }
    if (res && !res.point) res.point = new THREE.Vector3(o.x + d.x * res.t, o.y + d.y * res.t, o.z + d.z * res.t);
    else if (res) res.point = new THREE.Vector3(res.point.x, res.point.y, res.point.z);
    return res;
  }
  shoot(shooter, o, d, maxT) { return this.raycastAll(o, d, maxT, shooter); }

  // proiettili veri: velocità finita e caduta per gravità
  spawnBullet(owner, o, dir, def, rm, muzzle) {
    this.bullets.push({ owner, p: o.clone(), v: dir.clone().multiplyScalar(def.vel), d: def, rm, dist: 0, max: def.range[1] * 1.6 + 80, vis: muzzle ? muzzle.clone() : o.clone(), age: 0 });
  }

  updateBullets(dt) {
    const dn = new THREE.Vector3();
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      const sp = b.v.length(), step = sp * dt;
      dn.copy(b.v).divideScalar(sp);
      const hit = this.raycastAll(b.p, dn, step, b.owner);
      b.age += dt;
      if (hit) {
        b.vis.copy(hit.point); b.hit = true;
        this.bulletHit(b, hit, b.dist + hit.t);
        this.bullets.splice(i, 1);
        continue;
      }
      b.p.addScaledVector(b.v, dt); b.v.y -= 9.8 * dt; b.dist += step;
      // la scia parte dalla volata e raggiunge il proiettile
      b.vis.lerp(b.p, Math.min(1, b.age * 12));
      if (b.dist > b.max || b.p.y < -50) this.bullets.splice(i, 1);
    }
    this.fx.streaks(this.bullets);
  }

  bulletHit(b, hit, dist) {
    const d = b.d, A = b.owner;
    if (hit.actor) {
      const fall = dist <= d.range[0] ? 1 : dist >= d.range[1] ? d.minDmg : 1 - (1 - d.minDmg) * (dist - d.range[0]) / (d.range[1] - d.range[0]);
      const dmg = Math.round(d.dmg * b.rm * fall * (hit.head ? d.hs : 1));
      if (A.alive || true) this.dealDamage(A, hit.actor, dmg, hit.head, hit.point);
      return;
    }
    if (hit.box && hit.box.piece) this.build.damagePiece(hit.box.piece, Math.round(d.dmg * b.rm * (d.pellets > 1 ? 1 : 1.2)), A);
    else if (hit.box && hit.box.vehicle) { hit.box.vehicle.damage(Math.round(d.dmg * b.rm * 0.5), A); this.fx.impact(hit.point, 0xffd080, 4); return; }
    this.fx.impact(hit.point, hit.box && hit.box.kind === 'glass' ? 0xcfeeff : hit.terrain ? 0x8b7a5a : 0xcccccc);
  }

  dealDamage(from, to, dmg, head, point, kind = 'gun') {
    if (!to.alive) return;
    const hadShield = to.shield > 0;
    to.damage(dmg, from, head, kind);
    from.damageDone += dmg;
    if (from.isPlayer) {
      this.hud.floatText(point, String(dmg), head ? '#ffd84a' : hadShield ? '#7fd0ff' : '#ffffff', false, head);
      this.hud.hitmarker(head, !to.alive);
      this.audio.play(head ? 'head' : hadShield ? 'shieldHit' : 'hit');
    }
    if (to.isPlayer) {
      const dx = from.pos.x - to.pos.x, dz = from.pos.z - to.pos.z;
      const ang = Math.atan2(dx, -dz) + this.player.camYaw;
      this.hud.damageFrom(ang); this.audio.play('hurt');
      this.player.shake = Math.min(1, (this.player.shake || 0) + 0.4);
    }
    this.fx.hit(point, hadShield);
  }

  onKill(victim, killer, kind, head) {
    const how = kind === 'storm' ? '🌀 tempesta' : kind === 'fall' ? '💥 caduta' : kind === 'pickaxe' ? '⛏' : kind === 'vehicle' ? '🚙 investito' : (killer && killer.weapon ? WEAPONS[killer.weapon.id].name : '');
    const nm = a => `<b class="${a.isPlayer ? 'me' : ''}">${a.isPlayer ? 'Tu' : a.name}</b>`;
    if (killer && killer !== victim && kind !== 'storm' && kind !== 'fall') {
      killer.kills++;
      this.hud.killfeed(`${nm(killer)} <span class="how">${head ? '🎯 ' : ''}${how}</span> ${nm(victim)}`);
      if (killer.isPlayer) { this.hud.elim(`ELIMINATO <b>${victim.name}</b>${head ? ' <span class="hs">COLPO ALLA TESTA</span>' : ''}`); this.audio.play('kill'); }
    } else {
      this.hud.killfeed(`${nm(victim)} <span class="how">${how}</span>`);
    }
    // bottino del caduto
    const drop = [];
    for (const w of victim.slots) if (w) drop.push({ ...w });
    for (const k in victim.ammo) if (victim.ammo[k] > 0) drop.push({ type: 'ammo', id: k, n: victim.ammo[k] });
    for (const k in victim.heals) if (victim.heals[k] > 0) drop.push({ type: 'heal', id: k, n: victim.heals[k] });
    if (victim.mats > 0) drop.push({ type: 'mats', n: victim.mats });
    if (drop.length) this.loot.scatter(drop, victim.pos);
    victim.slots = [null, null, null, null, null];
    if (victim.isPlayer) {
      this.placement = this.aliveCount() + 1;
      this.killer = killer && killer !== victim ? killer : null;
      setTimeout(() => this.end(false), 2600);
      this.audio.play('lose');
    }
    if (!this.over && this.player.actor.alive && this.aliveCount() === 1) {
      this.placement = 1; setTimeout(() => this.end(true), 1500); this.audio.play('win');
      this.hud.banner('#1 VITTORIA!', '#ffd84a', 5);
    }
  }

  end(win) {
    if (this.over) return;
    this.over = true;
    if (this.onEnd) this.onEnd({ win, placement: this.placement, kills: this.player.actor.kills, damage: this.player.actor.damageDone, time: this.time, killer: this.killer, total: this.actors.length });
  }

  pause() { if (this.onPause) this.onPause(); }

  // ---------- ciclo ----------
  update(dt) {
    this.time += dt;
    const P = this.player, pa = P.actor;
    P.update(dt);
    // aereo
    const pl = this.plane;
    if (pl.active) {
      pl.t += dt * pl.speed / pl.len;
      pl.pos.lerpVectors(pl.a, pl.b, Math.min(1, pl.t));
      pl.mesh.position.copy(pl.pos);
      for (const p of pl.mesh.userData.props) p.rotation.z += dt * 50;
      for (const b of this.bots) if (b.a.state === 'plane' && (b.planeUpdate(pl) || pl.t >= 1)) this.jump(b.a);
      if (pl.t >= 1) { if (pa.state === 'plane') this.playerJump(); }
      if (pl.t > 1.25) { pl.active = false; this.scene.remove(pl.mesh); }
      for (const a of this.actors) if (a.state === 'plane') a.pos.copy(pl.pos);
    }
    for (const b of this.bots) b.update(dt);
    this.vehicles.update(dt);
    const cam = this.camera.position;
    for (const a of this.actors) { a.distCam = a.pos.distanceTo(cam); a.near = a.distCam < 140; a.update(dt); }
    // tempesta
    this.storm.update(dt);
    this.stormTick += dt;
    if (this.stormTick >= 1) {
      this.stormTick -= 1;
      for (const a of this.actors) if (a.alive && a.state === 'ground' && this.storm.outside(a.pos)) {
        a.damage(this.storm.dps, null, false, 'storm');
        if (a.isPlayer) { this.hud.floatText(a.pos.clone().add(new THREE.Vector3(0, 2, 0)), String(this.storm.dps), '#c58bff', true); this.audio.play('hurt'); }
      }
    }
    this.updateBullets(dt);
    P.postUpdate(dt);
    this.loot.update(dt, cam);
    this.fx.update(dt);
    this.build.update(dt);
    this.world.update(dt, cam);
    // luce del sole che segue il giocatore (ombre)
    const f = pa.state === 'ground' || !pa.alive ? pa.pos : cam;
    this.sun.position.set(f.x + 120, f.y + 200, f.z + 80); this.sun.target.position.set(f.x, f.y, f.z);
    // nebbia e cielo viola nella tempesta
    const inStorm = this.storm.outside(cam) ? 1 : 0;
    this.stormK = (this.stormK || 0) + (inStorm - (this.stormK || 0)) * Math.min(1, dt * 2);
    this.scene.fog.color.copy(this.fogBase).lerp(new THREE.Color(0x6a3c9a), this.stormK * 0.8);
    // più in alto si vede più lontano
    const alt = Math.max(0, cam.y - this.world.terrain.height(cam.x, cam.z));
    const far = this.fogFar + Math.min(alt * 6, 2600);
    this.scene.fog.near = far * 0.22 - this.stormK * (far * 0.22 - 20); this.scene.fog.far = far - this.stormK * (far - 160);
    this.world.sky.material.uniforms.storm.value = this.stormK;
    this.world.sky.position.copy(cam);
    this.audio.setLoops(pa.state === 'fall' ? 0.5 : pa.state === 'glide' ? 0.2 : 0, this.stormK * 0.35, pa.state === 'plane' ? 0.18 : 0);
    this.hud.update(dt);
    this.input.endFrame();
  }

  render() { this.renderer.render(this.scene, this.camera); }

  dispose() {
    this.scene.traverse(o => { if (o.geometry) o.geometry.dispose(); });
  }
}

// raggio contro un personaggio: cilindro del corpo + sfera della testa
const _p = new THREE.Vector3();
export function rayActor(o, d, a, maxT) {
  const H = a.height, cx = a.pos.x, cz = a.pos.z;
  // scarto veloce
  const tc = (cx - o.x) * d.x + (a.pos.y + H / 2 - o.y) * d.y + (cz - o.z) * d.z;
  if (tc < -1 || tc > maxT + 1) return null;
  _p.set(o.x + d.x * tc - cx, o.y + d.y * tc - a.pos.y - H / 2, o.z + d.z * tc - cz);
  if (_p.lengthSq() > 2.5) return null;
  let best = null;
  // testa
  const hy = a.pos.y + H - 0.17, hr = 0.2;
  {
    const ox = o.x - cx, oy = o.y - hy, oz = o.z - cz;
    const b = ox * d.x + oy * d.y + oz * d.z, c = ox * ox + oy * oy + oz * oz - hr * hr;
    const disc = b * b - c;
    if (disc >= 0) { const t = -b - Math.sqrt(disc); if (t >= 0 && t < maxT) best = { t, actor: a, head: true }; }
  }
  // corpo
  const r = RADIUS * 0.92, y0 = a.pos.y, y1 = a.pos.y + H - 0.34;
  const ox = o.x - cx, oz = o.z - cz;
  const A = d.x * d.x + d.z * d.z, B = 2 * (ox * d.x + oz * d.z), C = ox * ox + oz * oz - r * r;
  if (A > 1e-9) {
    const disc = B * B - 4 * A * C;
    if (disc >= 0) {
      const s = Math.sqrt(disc);
      for (const t of [(-B - s) / (2 * A), (-B + s) / (2 * A)]) {
        if (t < 0 || t > maxT) continue;
        const y = o.y + d.y * t;
        if (y >= y0 && y <= y1) { if (!best || t < best.t) best = { t, actor: a, head: false }; break; }
      }
  }
  }
  // dall'alto (tappi del cilindro)
  if (Math.abs(d.y) > 1e-6) for (const yy of [y1, y0]) {
    const t = (yy - o.y) / d.y;
    if (t < 0 || t > maxT) continue;
    const x = o.x + d.x * t - cx, z = o.z + d.z * t - cz;
    if (x * x + z * z <= r * r && (!best || t < best.t)) best = { t, actor: a, head: false };
  }
  return best;
}

export function makePlane() {
  const g = new THREE.Group();
  const white = new THREE.MeshLambertMaterial({ color: 0xf2f2f2 }), blue = new THREE.MeshLambertMaterial({ color: 0x2b6cb0 }), dark = new THREE.MeshLambertMaterial({ color: 0x333a44 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 26, 16), white); body.rotation.x = Math.PI / 2; g.add(body);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(2.2, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), white); nose.rotation.x = Math.PI / 2; nose.position.z = 13; g.add(nose);
  const tailc = new THREE.Mesh(new THREE.ConeGeometry(2.2, 7, 16), white); tailc.rotation.x = -Math.PI / 2; tailc.position.z = -16.5; g.add(tailc);
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(2.23, 2.23, 26, 16, 1, true, -0.3, 0.6), blue); stripe.rotation.x = Math.PI / 2; stripe.rotation.y = Math.PI / 2; g.add(stripe);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(34, 0.5, 5), white); wing.position.set(0, 0.6, 1); g.add(wing);
  const wt = new THREE.Mesh(new THREE.BoxGeometry(12, 0.4, 3), white); wt.position.set(0, 1, -17); g.add(wt);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.4, 6, 4), blue); fin.position.set(0, 3.5, -17.5); g.add(fin);
  for (const x of [-9, 9]) {
    const en = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 4, 12), dark); en.rotation.x = Math.PI / 2; en.position.set(x, -0.6, 2.5); g.add(en);
    const prop = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.3, 0.1), dark); prop.position.set(x, -0.6, 4.6); g.add(prop);
    g.userData.props = (g.userData.props || []).concat(prop);
  }
  const win = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1, 1.5), new THREE.MeshPhongMaterial({ color: 0x223344, shininess: 90 })); win.position.set(0, 1.3, 12.2); g.add(win);
  const ramp = new THREE.Mesh(new THREE.BoxGeometry(3, 0.3, 4), dark); ramp.position.set(0, -1.7, -14); ramp.rotation.x = 0.4; g.add(ramp);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}

export { AMMO, RARITY };
