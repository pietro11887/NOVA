// Costruzione: muri, pavimenti e rampe su una griglia di 4 m, distruttibili
import * as THREE from 'three';
import { Collision } from './collide.js';

export const CELL = 4, LEVEL = 3.4, COST = 10;
const HP = { wall: 150, floor: 140, ramp: 140 };

function plankTexture() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const c = cv.getContext('2d');
  c.fillStyle = '#b8874f'; c.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 8; i++) {
    c.fillStyle = `hsl(30, 45%, ${44 + Math.random() * 12}%)`; c.fillRect(0, i * 16 + 1, 128, 14);
    c.fillStyle = 'rgba(60,35,15,.6)'; c.fillRect(0, i * 16, 128, 1.5);
    for (let k = 0; k < 6; k++) { c.fillStyle = 'rgba(80,50,20,.25)'; c.fillRect(Math.random() * 128, i * 16 + 3 + Math.random() * 10, 20 + Math.random() * 30, 1); }
    c.fillStyle = 'rgba(40,25,10,.7)'; c.beginPath(); c.arc(6, i * 16 + 8, 1.5, 0, 7); c.arc(122, i * 16 + 8, 1.5, 0, 7); c.fill();
  }
  c.strokeStyle = '#5a3a1a'; c.lineWidth = 5; c.strokeRect(2, 2, 124, 124);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Builder {
  constructor(game) {
    this.game = game; this.pieces = new Map(); this.bases = new Map(); this.falling = [];
    this.mat = new THREE.MeshLambertMaterial({ map: plankTexture() });
    this.geo = {
      wall: new THREE.BoxGeometry(CELL, LEVEL, 0.2),
      floor: new THREE.BoxGeometry(CELL, 0.2, CELL),
      ramp: new THREE.BoxGeometry(CELL, 0.2, Math.hypot(CELL, LEVEL)),
    };
    const gm = new THREE.MeshBasicMaterial({ color: 0x4fb4ff, transparent: true, opacity: 0.35, depthWrite: false });
    const gmBad = new THREE.MeshBasicMaterial({ color: 0xff5050, transparent: true, opacity: 0.35, depthWrite: false });
    this.ghostMat = gm; this.ghostBad = gmBad;
    this.ghost = {};
    for (const k of ['wall', 'floor', 'ramp']) {
      const m = new THREE.Mesh(this.geo[k], gm); m.visible = false; m.renderOrder = 5;
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(this.geo[k]), new THREE.LineBasicMaterial({ color: 0xbfe6ff }));
      m.add(e); game.scene.add(m); this.ghost[k] = m;
    }
  }

  // Quota di partenza della griglia per una colonna di celle: quella di una struttura vicina
  // (così le rampe in fila restano allineate), altrimenti il terreno della cella
  base(cx, cz) {
    for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
      const b = this.bases.get(`${cx + dx}:${cz + dz}`);
      if (b !== undefined) return b;
    }
    const T = this.game.world.terrain, x0 = cx * CELL, z0 = cz * CELL;
    return Math.min(T.height(x0, z0), T.height(x0 + CELL, z0), T.height(x0, z0 + CELL), T.height(x0 + CELL, z0 + CELL), T.height(x0 + 2, z0 + 2)) - 0.05;
  }

  // Calcola dove andrebbe il pezzo per un personaggio (yaw, pitch)
  placement(actor, type, yaw = actor.yaw, pitch = actor.pitch) {
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    const feet = actor.pos.y;
    const dirX = Math.abs(fx) > Math.abs(fz);
    // rampa su cui si sta: il pezzo successivo parte dalla sua cima
    let onRamp = null;
    for (const pc of this.pieces.values()) {
      if (pc.type !== 'ramp') continue;
      const ry = Collision.rampY(pc.box, actor.pos.x, actor.pos.z);
      if (ry !== null && Math.abs(ry - feet) < 0.4) { onRamp = pc; break; }
    }
    const level = (cx, cz) => {
      const b = this.base(cx, cz);
      let lvl = Math.max(0, Math.floor((feet - b + 0.6) / LEVEL));
      if (onRamp && type !== 'wall' && (cx !== onRamp.cx || cz !== onRamp.cz) && Math.abs(onRamp.b - b) < 0.01) lvl = onRamp.lvl + 1;
      else if (pitch > 0.45 && type !== 'wall') lvl++;
      return { b, lvl, y: b + lvl * LEVEL };
    };
    if (type === 'wall') {
      // bordo della cella in cui si sta, nella direzione in cui si guarda
      const cx = Math.floor(actor.pos.x / CELL), cz = Math.floor(actor.pos.z / CELL);
      const { b, lvl, y } = level(cx, cz);
      if (dirX) {
        const ex = (fx > 0 ? cx + 1 : cx) * CELL;
        return { type, key: `w:x:${ex / CELL}:${cz}:${lvl}`, axis: 'z', x: ex, z: cz * CELL + CELL / 2, y, cx, cz, b, lvl };
      }
      const ez = (fz > 0 ? cz + 1 : cz) * CELL;
      return { type, key: `w:z:${cx}:${ez / CELL}:${lvl}`, axis: 'x', x: cx * CELL + CELL / 2, z: ez, y, cx, cz, b, lvl };
    }
    const reach = type === 'floor' && pitch < -0.5 ? 0 : 2.8;
    const px = actor.pos.x + fx * reach, pz = actor.pos.z + fz * reach;
    const cx = Math.floor(px / CELL), cz = Math.floor(pz / CELL);
    const { b, lvl, y } = level(cx, cz);
    if (type === 'floor') return { type, key: `f:${cx}:${cz}:${lvl}`, x: cx * CELL + CELL / 2, z: cz * CELL + CELL / 2, y, cx, cz, b, lvl };
    // rampa: sale nella direzione in cui si guarda
    const dir = dirX ? (fx > 0 ? 0 : 1) : (fz > 0 ? 2 : 3);
    return { type, key: `r:${cx}:${cz}:${lvl}`, dir, x: cx * CELL + CELL / 2, z: cz * CELL + CELL / 2, y, cx, cz, b, lvl };
  }

  showGhost(p) {
    for (const k in this.ghost) this.ghost[k].visible = false;
    if (!p) return;
    const g = this.ghost[p.type];
    g.visible = true;
    this.poseMesh(g, p);
    g.material = (this.pieces.has(p.key) || this.game.player.actor.mats < COST) ? this.ghostBad : this.ghostMat;
  }

  poseMesh(m, p) {
    m.rotation.set(0, 0, 0);
    if (p.type === 'wall') { m.position.set(p.x, p.y + LEVEL / 2, p.z); m.rotation.y = p.axis === 'z' ? Math.PI / 2 : 0; }
    else if (p.type === 'floor') m.position.set(p.x, p.y - 0.1, p.z);
    else {
      m.position.set(p.x, p.y + LEVEL / 2, p.z);
      const a = Math.atan2(LEVEL, CELL);
      // la geometria della rampa è lungo Z: ruota per la direzione
      m.rotation.order = 'YXZ';
      // con rotazione nulla e x = +a il lato -z è in alto (dir 3); la Y orienta le altre direzioni
      m.rotation.y = [-Math.PI / 2, Math.PI / 2, Math.PI, 0][p.dir];
      m.rotation.x = a;
    }
  }

  place(actor, p) {
    if (!p || this.pieces.has(p.key) || actor.mats < COST) return false;
    actor.mats -= COST;
    const mesh = new THREE.Mesh(this.geo[p.type], this.mat.clone());
    this.poseMesh(mesh, p);
    mesh.castShadow = mesh.receiveShadow = true;
    this.game.scene.add(mesh);
    const h = CELL / 2;
    let box;
    if (p.type === 'wall') {
      box = p.axis === 'z'
        ? { min: { x: p.x - 0.12, y: p.y, z: p.z - h }, max: { x: p.x + 0.12, y: p.y + LEVEL, z: p.z + h } }
        : { min: { x: p.x - h, y: p.y, z: p.z - 0.12 }, max: { x: p.x + h, y: p.y + LEVEL, z: p.z + 0.12 } };
      box.kind = 'solid';
    } else if (p.type === 'floor') {
      box = { min: { x: p.x - h, y: p.y - 0.2, z: p.z - h }, max: { x: p.x + h, y: p.y, z: p.z + h }, kind: 'solid' };
    } else {
      box = { min: { x: p.x - h, y: p.y, z: p.z - h }, max: { x: p.x + h, y: p.y + LEVEL, z: p.z + h }, kind: 'ramp', ramp: { dir: p.dir } };
    }
    const piece = { ...p, mesh, box, hp: HP[p.type], max: HP[p.type], owner: actor };
    box.piece = piece;
    this.game.world.col.add(box);
    this.pieces.set(p.key, piece);
    if (!this.bases.has(`${p.cx}:${p.cz}`)) this.bases.set(`${p.cx}:${p.cz}`, p.b);
    this.game.audio.play('build', mesh.position);
    return piece;
  }

  damagePiece(piece, dmg, from) {
    if (!this.pieces.has(piece.key)) return;
    piece.hp -= dmg;
    const k = Math.max(0.35, piece.hp / piece.max);
    piece.mesh.material.color.setRGB(k, k, k);
    if (from && from.isPlayer) this.game.hud.floatText(piece.mesh.position, String(dmg), '#cfd8e3', true);
    if (piece.hp <= 0) this.destroy(piece);
  }

  destroy(piece, quiet) {
    this.pieces.delete(piece.key);
    this.game.world.col.remove(piece.box);
    this.game.scene.remove(piece.mesh); piece.mesh.material.dispose();
    this.game.fx.debris(piece.mesh.position);
    if (!quiet) this.game.audio.play('break', piece.mesh.position);
    this.checkSupport();
  }

  // un pezzo regge se tocca il suolo o un altro pezzo che regge: il resto crolla
  checkSupport() {
    const all = [...this.pieces.values()];
    if (!all.length) return;
    const touch = (a, b) => a.box.min.x <= b.box.max.x + 0.15 && b.box.min.x <= a.box.max.x + 0.15 &&
      a.box.min.y <= b.box.max.y + 0.15 && b.box.min.y <= a.box.max.y + 0.15 &&
      a.box.min.z <= b.box.max.z + 0.15 && b.box.min.z <= a.box.max.z + 0.15;
    const ok = new Set(), q = [];
    const W = this.game.world;
    for (const p of all) {
      let grounded = p.lvl === 0 || p.y <= W.terrain.height(p.x, p.z) + 0.6;
      // appoggiato a una costruzione del mondo (tetto, muro, roccia)
      if (!grounded) for (const b of W.col.query(p.box.min.x, p.box.min.z, p.box.max.x, p.box.max.z)) {
        if (b.piece || b.vehicle || b.kind === 'nocollide') continue;
        if (b.max.y >= p.box.min.y - 0.6 && b.min.y <= p.box.min.y + 0.3) { grounded = true; break; }
      }
      if (grounded) { ok.add(p); q.push(p); }
    }
    while (q.length) {
      const a = q.pop();
      for (const b of all) if (!ok.has(b) && touch(a, b)) { ok.add(b); q.push(b); }
    }
    const fall = all.filter(p => !ok.has(p));
    if (!fall.length) return;
    this.game.audio.play('break', fall[0].mesh.position);
    for (const p of fall) {
      this.pieces.delete(p.key);
      W.col.remove(p.box);
      this.falling.push({ p, vy: 0, t: 0.5 + Math.random() * 0.4, spin: (Math.random() - 0.5) * 3 });
    }
  }

  update(dt) {
    for (let i = this.falling.length - 1; i >= 0; i--) {
      const f = this.falling[i], m = f.p.mesh;
      f.vy -= 22 * dt; m.position.y += f.vy * dt; m.rotation.z += f.spin * dt; f.t -= dt;
      if (f.t <= 0) {
        this.game.scene.remove(m); m.material.dispose();
        this.game.fx.debris(m.position);
        this.falling.splice(i, 1);
      }
    }
  }
}
