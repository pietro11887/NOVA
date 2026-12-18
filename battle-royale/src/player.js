// Giocatore: comandi, camera in terza persona sopra la spalla, mira, costruzione, interazione
import * as THREE from 'three';
import { WEAPONS, itemLabel } from './items.js';
import { clamp, lerp } from './util.js';

const _v = new THREE.Vector3(), _d = new THREE.Vector3(), _o = new THREE.Vector3();

export class Player {
  constructor(game, actor, input) {
    this.game = game; this.actor = actor; this.in = input;
    this.camYaw = 0; this.camPitch = -0.15;
    this.recoilP = 0; this.recoilY = 0;
    this.adsK = 0; this.buildType = null;
    this.target = new THREE.Vector3();
    this.camDist = 3; this.bigMap = false;
    this.near = null; this.nearLabel = '';
    this.buildRepeat = 0;
    this.marker = null;
  }

  selectSlot(i) {
    const A = this.actor;
    this.buildType = null; this.game.build.showGhost(null);
    if (i < 0) A.select(-1); else if (A.slots[i]) A.select(i);
  }

  recoil(d) {
    const k = this.actor.ads ? 0.6 : 1;
    this.recoilP += d.recoil * k * (0.8 + Math.random() * 0.4);
    this.recoilY += (Math.random() - 0.5) * d.recoil * 0.6 * k;
    this.shake = Math.min(1, (this.shake || 0) + d.recoil * 4);
  }

  update(dt) {
    const g = this.game, A = this.actor, I = this.in;
    // sguardo
    const fovK = this.game.camera.fov / 70;
    const s = 0.0022 * I.sens * fovK;
    this.camYaw -= I.dx * s; this.camPitch -= I.dy * s;
    this.camPitch = clamp(this.camPitch, -1.35, 1.25);
    // rinculo che rientra
    const rp = this.recoilP * Math.min(1, dt * 18), ry = this.recoilY * Math.min(1, dt * 18);
    this.camPitch += rp; this.camYaw += ry; this.recoilP -= rp; this.recoilY -= ry;
    this.camPitch -= (this.kick || 0);
    if (I.hit('Escape')) { g.pause(); }
    if (I.hit('KeyM') || I.hit('Comma')) { this.bigMap = !this.bigMap; document.getElementById('bigmap').style.display = this.bigMap ? '' : 'none'; }

    if (A.state === 'plane') {
      if (I.hit('Space') || I.hit('Fire')) g.playerJump();
      return;
    }
    if (A.state === 'fall' || A.state === 'glide') {
      A.yaw = this.camYaw;
      A.input.fz = I.touch ? I.move.y : (I.down('KeyW') ? 1 : 0) - (I.down('KeyS') ? 1 : 0);
      A.input.fx = I.touch ? I.move.x : (I.down('KeyD') ? 1 : 0) - (I.down('KeyA') ? 1 : 0);
      if (A.state === 'fall' && (I.hit('Space'))) A.deploy = true;
      return;
    }
    if (!A.alive) return;

    // alla guida: gas/retro, sterzo, freno a mano, E per scendere
    if (A.vehicle) {
      A.input.fz = I.touch ? I.move.y : (I.down('KeyW') ? 1 : 0) - (I.down('KeyS') ? 1 : 0);
      A.input.fx = I.touch ? I.move.x : (I.down('KeyD') ? 1 : 0) - (I.down('KeyA') ? 1 : 0);
      A.input.jump = I.down('Space');
      this.buildType = null; g.build.showGhost(null);
      this.near = null;
      this.nearLabel = `<kbd>${I.touch ? 'USA' : 'E'}</kbd> Scendi`;
      document.body.classList.add('can-use');
      if (I.hit('KeyE')) { g.vehicles.exit(A); document.body.classList.remove('can-use'); }
      return;
    }

    // movimento
    A.input.fz = I.touch ? I.move.y : (I.down('KeyW') ? 1 : 0) - (I.down('KeyS') ? 1 : 0);
    A.input.fx = I.touch ? I.move.x : (I.down('KeyD') ? 1 : 0) - (I.down('KeyA') ? 1 : 0);
    A.input.sprint = I.touch ? !!I.touchSprint : I.down('ShiftLeft') || I.down('ShiftRight');
    A.input.jump = I.down('Space');
    A.input.slide = false;
    if (I.hit('KeyC') || I.hit('ControlLeft')) {
      // correndo: scivolata, altrimenti accovacciarsi
      if (A.sprint && A.grounded) A.input.slide = true; else this.crouchT = !this.crouchT;
    }
    if (A.input.sprint || A.input.jump) this.crouchT = false;
    A.input.crouch = !!this.crouchT;
    A.yaw = this.camYaw;
    A.pitch = this.camPitch;

    // armi
    for (let i = 0; i < 5; i++) if (I.hit('Digit' + (i + 1))) this.selectSlot(i);
    if (I.hit('KeyF')) this.selectSlot(-1);
    if (I.wheel) {
      const order = [-1, 0, 1, 2, 3, 4].filter(i => i < 0 || A.slots[i]);
      let k = order.indexOf(A.cur); k = (k + (I.wheel > 0 ? 1 : -1) + order.length) % order.length;
      if (!this.buildType) this.selectSlot(order[k]);
    }
    if (I.hit('KeyR')) A.startReload();
    if (I.hit('KeyH')) { if (!A.autoHeal('hp')) g.hud.banner('Nessuna cura utile', '#ccc', 1.2); }
    if (I.hit('KeyG')) { if (!A.autoHeal('shield')) g.hud.banner('Nessuno scudo utile', '#ccc', 1.2); }

    // costruzione
    const bt = { KeyQ: 'wall', KeyZ: 'floor', KeyX: 'ramp' };
    for (const k in bt) if (I.hit(k)) { this.buildType = this.buildType === bt[k] && I.touch ? null : bt[k]; }
    if (I.hit('TouchBuild')) this.buildType = this.buildType ? null : 'wall';
    if (this.buildType) {
      const p = g.build.placement(A, this.buildType, this.camYaw, this.camPitch);
      g.build.showGhost(p);
      this.buildRepeat -= dt;
      if (I.fire && this.buildRepeat <= 0) {
        if (g.build.place(A, p)) this.buildRepeat = 0.14; else this.buildRepeat = 0.1;
        if (A.mats < 10) g.hud.banner('Legno finito: usa il piccone (F) su alberi e oggetti', '#e8c27a', 1.6);
      }
    }

    // mira e sparo
    A.ads = (I.aim || I.aimToggle) && !this.buildType && A.state === 'ground' && !A.healing;
    this.adsK = lerp(this.adsK, A.ads ? 1 : 0, Math.min(1, dt * 14));
    if (!this.buildType) {
      const w = A.weapon;
      const auto = w ? WEAPONS[w.id].auto : true;
      if ((auto ? I.fire : I.hit('Fire')) || (!auto && I.fire && I.touch && A.cool <= 0)) {
        if (A.healing) A.cancelHeal();
        A.fire(this.target);
      }
    }

    // interazione: veicolo vicino (se non c'è bottino più vicino) o bottino
    let n = g.loot.nearest(A);
    const veh = g.vehicles.nearest(A);
    if (veh && (!n || Math.hypot(veh.pos.x - A.pos.x, veh.pos.z - A.pos.z) < 2.2)) {
      this.near = null;
      this.nearLabel = `<kbd>${I.touch ? 'USA' : 'E'}</kbd> ${veh.type === 'jeep' ? 'Guida la jeep' : 'Sali sulla barca'}`;
      document.body.classList.add('can-use');
      if (I.hit('KeyE')) g.vehicles.enter(A, veh);
      return;
    }
    this.near = n;
    if (n) this.nearLabel = `<kbd>${I.touch ? 'USA' : 'E'}</kbd> ${n.kind === 'chest' ? 'Apri il forziere' : 'Raccogli ' + itemLabel(n.e.it)}`;
    document.body.classList.toggle('can-use', !!n);
    if (n && I.hit('KeyE')) {
      if (n.kind === 'chest') g.loot.openChest(n.c, A);
      else if (!g.loot.take(A, n.e)) g.hud.banner('Hai già il massimo di questo oggetto', '#ccc', 1.2);
    }
  }

  postUpdate(dt) {
    this.camera(dt);
    if (this.actor.alive && this.actor.state === 'ground' && !this.actor.vehicle) this.computeTarget();
  }

  // punto mirato: raggio dalla camera, ignorando ciò che sta tra la camera e il personaggio
  computeTarget() {
    const cam = this.game.camera, A = this.actor;
    cam.getWorldDirection(_d);
    _o.copy(cam.position);
    const skip = _v.copy(A.eye()).sub(_o).dot(_d) + 0.4;
    _o.addScaledVector(_d, Math.max(0, skip));
    const hit = this.game.raycastAll(_o, _d, 1200, A);
    if (hit) this.target.copy(hit.point); else this.target.copy(_o).addScaledVector(_d, 1200);
    this.aimHit = hit;
  }

  camera(dt) {
    const g = this.game, cam = g.camera, A = this.actor;
    const cy = Math.cos(this.camYaw), sy = Math.sin(this.camYaw);
    const cp = Math.cos(this.camPitch), sp = Math.sin(this.camPitch);
    const fwd = _d.set(-sy * cp, sp, -cy * cp);
    const right = new THREE.Vector3(cy, 0, -sy);
    let pivot, dist, side, up, fov = 70;
    if (A.state === 'plane') { pivot = g.plane.pos.clone(); dist = 32; side = 0; up = 4; fov = 70; }
    else if (A.state === 'fall' || A.state === 'glide') { pivot = A.pos.clone().add(new THREE.Vector3(0, 1.2, 0)); dist = 7; side = 0; up = 1; fov = 75; }
    else if (!A.alive) { pivot = A.pos.clone().add(new THREE.Vector3(0, 1, 0)); dist = 6; side = 0; up = 1.5; }
    else if (A.vehicle) { pivot = A.vehicle.pos.clone().add(new THREE.Vector3(0, 1.6, 0)); dist = A.vehicle.type === 'jeep' ? 7.5 : 8; side = 0; up = 1.0; fov = 72 + Math.min(10, Math.abs(A.vehicle.speed) * 0.35); }
    else {
      const w = A.weapon, d = w ? WEAPONS[w.id] : null;
      pivot = A.eye(new THREE.Vector3());
      pivot.y += 0.1;
      // visuale stile battle royale: camera alta e arretrata, personaggio in basso a sinistra del mirino
      dist = lerp(this.buildType ? 4.3 : 3.6, d && d.scope ? 0.2 : 2.0, this.adsK);
      side = lerp(0.78, d && d.scope ? 0 : 0.75, this.adsK);
      up = lerp(0.55, 0.22, this.adsK);
      fov = lerp(80, d ? d.fov : 60, this.adsK);
      if (A.sprint) fov += 4;
    }
    this.camDistSmooth = lerp(this.camDistSmooth || dist, dist, Math.min(1, dt * 10));
    const want = pivot.clone().addScaledVector(right, side).add(new THREE.Vector3(0, up, 0));
    // collisione della camera
    const back = fwd.clone().negate();
    let dd = this.camDistSmooth;
    if ((A.state === 'ground' || !A.alive) && !A.vehicle) {
      const h = g.world.col.raycast(want, back, dd + 0.3, { glass: false });
      if (h) dd = Math.max(0.3, h.t - 0.3);
    }
    cam.position.copy(want).addScaledVector(back, dd);
    const th = g.world.terrain.height(cam.position.x, cam.position.z) + 0.3;
    if (cam.position.y < th) cam.position.y = th;
    const wl = g.world.terrain.waterLevel(cam.position.x, cam.position.z) + 0.3;
    if (cam.position.y < wl) cam.position.y = wl;
    cam.lookAt(cam.position.clone().add(fwd));
    if (this.shake > 0) { cam.rotation.z += (Math.random() - 0.5) * this.shake * 0.01; this.shake = Math.max(0, this.shake - dt * 5); }
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
    // il personaggio si nasconde se la camera è troppo vicina (mirino del fucile di precisione)
    A.model.root.visible = !!A.vehicle || !(A.ads && this.adsK > 0.85 && A.weapon && WEAPONS[A.weapon.id].scope) && dd > 0.5;
  }
}
