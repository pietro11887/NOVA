// Bottino a terra e forzieri
import * as THREE from 'three';
import { RARITY, AMMO, HEALS, WEAPONS, randomFloorLoot, chestLoot } from './items.js';
import { rng } from './util.js';

function beamTexture() {
  const cv = document.createElement('canvas'); cv.width = 32; cv.height = 128;
  const c = cv.getContext('2d');
  const g = c.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,255,255,.9)');
  const h = c.createLinearGradient(0, 0, 32, 0); h.addColorStop(0, 'rgba(0,0,0,1)'); h.addColorStop(0.5, 'rgba(0,0,0,0)'); h.addColorStop(1, 'rgba(0,0,0,1)');
  c.fillStyle = g; c.fillRect(0, 0, 32, 128);
  c.globalCompositeOperation = 'destination-out'; c.fillStyle = h; c.fillRect(0, 0, 32, 128);
  return new THREE.CanvasTexture(cv);
}

export class Loot {
  constructor(game) {
    this.game = game; this.items = []; this.chests = [];
    this.beamTex = beamTexture();
    this.beamGeo = new THREE.PlaneGeometry(0.7, 2.2); this.beamGeo.translate(0, 1.1, 0);
    this.beamMats = RARITY.map(r => new THREE.MeshBasicMaterial({ color: r.hex, map: this.beamTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    this.ammoGeo = new THREE.BoxGeometry(0.32, 0.22, 0.2);
    this.ammoMats = {}; for (const k in AMMO) this.ammoMats[k] = new THREE.MeshLambertMaterial({ color: AMMO[k].color });
    this.healGeo = { bandage: new THREE.BoxGeometry(0.3, 0.1, 0.2), shieldS: new THREE.CylinderGeometry(0.08, 0.1, 0.24, 8), shieldL: new THREE.CylinderGeometry(0.13, 0.15, 0.4, 10) };
    this.healMats = {
      bandage: new THREE.MeshLambertMaterial({ color: 0xf5f0e6 }),
      shieldS: new THREE.MeshPhongMaterial({ color: 0x5ab0ff, emissive: 0x1a4a88, shininess: 80 }),
      shieldL: new THREE.MeshPhongMaterial({ color: 0x2f7dff, emissive: 0x15357a, shininess: 80 }),
    };
    this.matsGeo = new THREE.BoxGeometry(0.6, 0.15, 0.3); this.matsMat = new THREE.MeshLambertMaterial({ color: 0xa8743f });
    this.sparkTex = sparkTexture();
  }

  spawnAll(world, seed) {
    const r = rng(seed);
    for (const p of world.lootPoints) {
      if (r() < 0.18) continue;
      const list = randomFloorLoot(r);
      list.forEach((it, i) => this.spawn(it, new THREE.Vector3(p.x + (i ? 0.6 : 0), p.y, p.z + (i ? 0.3 : 0))));
    }
    for (const c of world.chestPoints) this.addChest(c);
  }

  makeVisual(it) {
    const g = new THREE.Group();
    let obj;
    if (it.type === 'weapon') {
      obj = this.game.A.weapons[WEAPONS[it.id].model].clone(true);
      obj.rotation.set(0, 0, Math.PI / 2 * 0); obj.position.y = 0.35;
      const beam = new THREE.Group();
      const b1 = new THREE.Mesh(this.beamGeo, this.beamMats[it.rarity]); const b2 = b1.clone(); b2.rotation.y = Math.PI / 2;
      beam.add(b1, b2); g.add(beam); g.userData.beam = beam;
    } else if (it.type === 'ammo') { obj = new THREE.Mesh(this.ammoGeo, this.ammoMats[it.id]); obj.position.y = 0.11; }
    else if (it.type === 'heal') {
      if (it.id === 'medkit') { obj = this.game.A.medkit.clone(true); }
      else { obj = new THREE.Mesh(this.healGeo[it.id], this.healMats[it.id]); obj.position.y = it.id === 'bandage' ? 0.05 : 0.2; }
    } else { obj = new THREE.Group(); for (let k = 0; k < 3; k++) { const m = new THREE.Mesh(this.matsGeo, this.matsMat); m.position.set(0, 0.075 + k * 0.15, 0); m.rotation.y = k * 0.5; obj.add(m); } }
    obj.traverse(o => { if (o.isMesh) o.castShadow = true; });
    g.add(obj); g.userData.obj = obj;
    return g;
  }

  spawn(it, pos) {
    const v = this.makeVisual(it);
    v.position.copy(pos);
    this.game.scene.add(v);
    const e = { it, pos: pos.clone(), mesh: v, phase: Math.random() * 6 };
    const h = this.game.world.houseAt(pos);
    if (h) { e.house = h; e.floor = Math.max(0, Math.round((pos.y - h.y) / h.H)); }
    this.items.push(e);
    return e;
  }

  // lascia cadere oggetti intorno a un punto (morte, forziere)
  scatter(list, pos) {
    const W = this.game.world.col;
    list.forEach((it, i) => {
      const a = i / list.length * Math.PI * 2 + Math.random() * 0.5, d = 0.6 + Math.random() * 1.0;
      const x = pos.x + Math.cos(a) * d, z = pos.z + Math.sin(a) * d;
      const y = W.ground(x, z, pos.y + 0.5, 0.2);
      this.spawn(it, new THREE.Vector3(x, Math.max(y, -1.2) + 0.02, z));
    });
  }

  remove(e) {
    const i = this.items.indexOf(e); if (i >= 0) this.items.splice(i, 1);
    this.game.scene.remove(e.mesh);
  }

  addChest(c) {
    const m = this.game.A.chest.clone(true);
    m.position.set(c.x, c.y, c.z); m.rotation.y = c.rot || 0;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.sparkTex, color: 0xffd36b, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    sp.scale.set(1.6, 1.6, 1); sp.position.y = 0.6; m.add(sp);
    this.game.scene.add(m);
    this.chests.push({ pos: new THREE.Vector3(c.x, c.y, c.z), mesh: m, spark: sp, opened: false, house: c.house, floor: c.floor });
  }

  openChest(ch, actor) {
    if (ch.opened) return;
    ch.opened = true; ch.spark.visible = false;
    ch.mesh.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.color.multiplyScalar(0.55); } });
    this.scatter(chestLoot(Math.random), ch.pos.clone().add(new THREE.Vector3(0, 0.2, 0)));
    this.game.audio.play('chest', ch.pos);
    void actor;
  }

  // oggetto più vicino raggiungibile da un personaggio
  nearest(actor, maxD = 2.3) {
    let best = null, bd = maxD;
    const p = actor.pos;
    for (const e of this.items) {
      const dy = e.pos.y - p.y; if (dy < -0.6 || dy > 1.6) continue;
      const d = Math.hypot(e.pos.x - p.x, e.pos.z - p.z);
      if (d < bd) { bd = d; best = { kind: 'item', e, d }; }
    }
    for (const c of this.chests) {
      if (c.opened) continue;
      const dy = c.pos.y - p.y; if (dy < -0.6 || dy > 1.6) continue;
      const d = Math.hypot(c.pos.x - p.x, c.pos.z - p.z);
      if (d < bd + 0.3) { bd = d; best = { kind: 'chest', c, d }; }
    }
    return best;
  }

  // il personaggio raccoglie: restituisce true se qualcosa è cambiato
  take(actor, e) {
    const res = actor.pickup(e.it);
    if (!res.ok) return false;
    this.remove(e);
    if (res.dropped) this.scatter([res.dropped], actor.pos);
    if (res.rest > 0) this.spawn({ ...e.it, n: res.rest }, e.pos);
    if (actor.isPlayer) this.game.audio.play('pickup');
    return true;
  }

  update(dt, cam) {
    const t = this.game.time;
    for (const e of this.items) {
      const d = e.mesh.position.distanceToSquared(cam);
      const vis = d < 110 * 110; e.mesh.visible = vis;
      if (!vis) continue;
      const o = e.mesh.userData.obj;
      o.rotation.y = t * 1.2 + e.phase;
      if (e.it.type === 'weapon') o.position.y = 0.38 + Math.sin(t * 2 + e.phase) * 0.06;
    }
    for (const c of this.chests) {
      const d = c.mesh.position.distanceToSquared(cam);
      c.mesh.visible = d < 170 * 170;
      if (!c.opened) c.spark.material.opacity = 0.55 + Math.sin(t * 5 + c.pos.x) * 0.35;
    }
  }
}

function sparkTexture() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const c = cv.getContext('2d');
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,230,150,.6)'); g.addColorStop(1, 'rgba(255,200,80,0)');
  c.fillStyle = g; c.fillRect(0, 0, 64, 64);
  c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 2; c.beginPath(); c.moveTo(32, 4); c.lineTo(32, 60); c.moveTo(4, 32); c.lineTo(60, 32); c.stroke();
  return new THREE.CanvasTexture(cv);
}

export { HEALS };
