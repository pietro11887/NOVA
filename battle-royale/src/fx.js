// Effetti: traccianti, lampi alla volata, impatti, schegge
import * as THREE from 'three';

export class FX {
  constructor(game) {
    this.game = game;
    this.tracers = []; this.parts = [];
    this.tracerMat = new THREE.LineBasicMaterial({ color: 0xfff1b0, transparent: true, opacity: 0.9 });
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const c = cv.getContext('2d'); const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,230,1)'); g.addColorStop(0.3, 'rgba(255,200,90,.8)'); g.addColorStop(1, 'rgba(255,120,0,0)');
    c.fillStyle = g; c.fillRect(0, 0, 64, 64);
    this.flashTex = new THREE.CanvasTexture(cv);
    this.flashes = [];
    this.partGeo = new THREE.BoxGeometry(0.08, 0.08, 0.08);
    this.light = new THREE.PointLight(0xffc070, 0, 12, 2); game.scene.add(this.light);
    // scie dei proiettili: un'unica geometria aggiornata ogni fotogramma
    const N = 512;
    this.streakPos = new Float32Array(N * 6);
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(this.streakPos, 3).setUsage(THREE.DynamicDrawUsage));
    sg.setDrawRange(0, 0);
    this.streakLine = new THREE.LineSegments(sg, new THREE.LineBasicMaterial({ color: 0xffe9a0, transparent: true, opacity: 0.85, depthWrite: false }));
    this.streakLine.frustumCulled = false; game.scene.add(this.streakLine);
  }

  streaks(bullets) {
    const P = this.streakPos, cam = this.game.camera.position;
    let n = 0;
    for (const b of bullets) {
      if (n >= 512) break;
      if (b.p.distanceToSquared(cam) > 350 * 350) continue;
      // segmento lungo al massimo 7 m dietro il proiettile
      const k = n * 6, l = b.vis.distanceTo(b.p), f = l > 7 ? 7 / l : 1;
      P[k] = b.p.x + (b.vis.x - b.p.x) * f; P[k + 1] = b.p.y + (b.vis.y - b.p.y) * f; P[k + 2] = b.p.z + (b.vis.z - b.p.z) * f;
      P[k + 3] = b.p.x; P[k + 4] = b.p.y; P[k + 5] = b.p.z;
      n++;
    }
    this.streakLine.geometry.setDrawRange(0, n * 2);
    this.streakLine.geometry.attributes.position.needsUpdate = true;
  }

  tracer(a, b, alpha = 1) {
    if (a.distanceToSquared(this.game.camera.position) > 300 * 300 && b.distanceToSquared(this.game.camera.position) > 300 * 300) return;
    const geo = new THREE.BufferGeometry().setFromPoints([a.clone(), b.clone()]);
    const m = new THREE.Line(geo, this.tracerMat.clone()); m.material.opacity = 0.75 * alpha;
    this.game.scene.add(m); this.tracers.push({ m, t: 0.07 });
  }

  flash(p) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.flashTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    s.position.copy(p); s.scale.setScalar(0.5 + Math.random() * 0.3); s.material.rotation = Math.random() * 6;
    this.game.scene.add(s); this.flashes.push({ s, t: 0.05 });
    if (p.distanceToSquared(this.game.camera.position) < 40 * 40) { this.light.position.copy(p); this.light.intensity = 4; }
  }

  impact(p, color = 0xcccccc, n = 5) {
    if (p.distanceToSquared(this.game.camera.position) > 150 * 150) return;
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(this.partGeo, new THREE.MeshBasicMaterial({ color, transparent: true }));
      m.position.copy(p);
      const v = new THREE.Vector3((Math.random() - 0.5) * 4, Math.random() * 4, (Math.random() - 0.5) * 4);
      this.game.scene.add(m); this.parts.push({ m, v, t: 0.4 + Math.random() * 0.3, g: 12 });
    }
  }

  hit(p, shield) { this.impact(p, shield ? 0x6fc3ff : 0xffffff, 6); }

  debris(p) {
    for (let i = 0; i < 14; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.3 + Math.random() * 0.5, 0.06, 0.2 + Math.random() * 0.3), new THREE.MeshLambertMaterial({ color: 0xa8743f }));
      m.position.copy(p).add(new THREE.Vector3((Math.random() - 0.5) * 3, (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 3));
      const v = new THREE.Vector3((Math.random() - 0.5) * 6, Math.random() * 5, (Math.random() - 0.5) * 6);
      this.game.scene.add(m); this.parts.push({ m, v, t: 0.9 + Math.random() * 0.4, g: 14, spin: Math.random() * 10 });
    }
  }

  update(dt) {
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i]; t.t -= dt; t.m.material.opacity *= 0.8;
      if (t.t <= 0) { this.game.scene.remove(t.m); t.m.geometry.dispose(); t.m.material.dispose(); this.tracers.splice(i, 1); }
    }
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i]; f.t -= dt;
      if (f.t <= 0) { this.game.scene.remove(f.s); f.s.material.dispose(); this.flashes.splice(i, 1); }
    }
    this.light.intensity = Math.max(0, this.light.intensity - dt * 60);
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i]; p.t -= dt;
      p.v.y -= p.g * dt; p.m.position.addScaledVector(p.v, dt);
      if (p.spin) { p.m.rotation.x += p.spin * dt; p.m.rotation.z += p.spin * dt * 0.7; }
      if (p.t <= 0) { this.game.scene.remove(p.m); p.m.material.dispose(); if (p.m.geometry !== this.partGeo) p.m.geometry.dispose(); this.parts.splice(i, 1); }
    }
  }
}
