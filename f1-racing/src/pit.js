import * as THREE from 'three';
import { hasProp, propInstances } from './props.js?v=f2335d6b';
import { PIT, TRACK } from './trackData.js?v=377';

// Corsia box: percorso parallelo al rettilineo, limitatore a 80 km/h, piazzole e pit stop.
// In corsia la vettura è "guidata" lungo il percorso (come fanno molti giochi di F1),
// il pilota decide solo gomme e riparazioni.

const smooth = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };

export class PitLane {
  constructor(track) {
    this.track = track;
    this.pts = track.pit.pts;              // un punto ogni metro lungo la corsia
    this.length = track.pit.length;
  }

  // s "con segno" (negativo prima del traguardo) alla distanza p percorsa in corsia
  ssAt(p) {
    const P = this.pts, f = Math.max(0, Math.min(P.length - 1.001, p)), i = Math.floor(f), k = f - i;
    return P[i].ss + (P[i + 1].ss - P[i].ss) * k;
  }

  // distanza lungo la corsia corrispondente a un certo s
  pAtSs(ss) {
    const P = this.pts;
    let lo = 0, hi = P.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (P[m].ss < ss) lo = m; else hi = m; }
    const a = P[lo], b = P[hi];
    return lo + Math.max(0, Math.min(1, (ss - a.ss) / ((b.ss - a.ss) || 1)));
  }

  // posizione nel mondo a distanza p, con scostamento laterale d (d<0 = destra)
  poseP(p, d = 0, out = {}) {
    const P = this.pts, f = Math.max(0, Math.min(P.length - 1.001, p)), i = Math.floor(f), k = f - i;
    const a = P[i], b = P[i + 1];
    const nx = a.nx + (b.nx - a.nx) * k, nz = a.nz + (b.nz - a.nz) * k;
    out.x = a.x + (b.x - a.x) * k + nx * d;
    out.z = a.z + (b.z - a.z) * k + nz * d;
    out.y = a.y + (b.y - a.y) * k;
    out.tx = a.tx; out.tz = a.tz;
    return out;
  }

  // posizione relativa alla pista (non alla corsia)
  trackPose(ss, d, out = {}) {
    const S = this.track.samples, n = this.track.count, st = this.track.step, L = this.track.length;
    const s = ((ss % L) + L) % L;
    const f = s / st, i0 = Math.floor(f) % n, i1 = (i0 + 1) % n, k = f - Math.floor(f);
    const a = S[i0], b = S[i1];
    out.x = a.x + (b.x - a.x) * k + a.nx * d; out.z = a.z + (b.z - a.z) * k + a.nz * d;
    out.y = a.y + (b.y - a.y) * k; out.tx = a.tx; out.tz = a.tz;
    return out;
  }

  // compat: posizione a partire da s
  pose(ss, d = 0, out = {}) { return this.poseP(this.pAtSs(ss), d, out); }

  boxS(slot) { return PIT.boxFrom + slot * PIT.boxGap; }

  build(scene) {
    if (TRACK.model) return;          // corsia e box sono già nel modello 3D
    const g = new THREE.Group();
    const asphalt = this.track.asphMat || new THREE.MeshStandardMaterial({ color: 0x55595f, roughness: 0.9 });
    const white = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.7 });
    const yellow = new THREE.MeshStandardMaterial({ color: 0xf5c518, roughness: 0.7 });
    // nastro della corsia
    const strip = (d0, d1, mat, y = 0.03, from = PIT.entry, to = PIT.exit) => {
      const pos = [], idx = [], uv = [];
      let row = 0;
      const p0s = this.pAtSs(from), p1s = this.pAtSs(to);
      for (let q = p0s; q <= p1s + 1e-6; q += Math.min(1, p1s - p0s || 1)) {
        const p0 = this.poseP(q, d0), p1 = this.poseP(q, d1);
        pos.push(p0.x, p0.y + y, p0.z, p1.x, p1.y + y, p1.z);
        uv.push(0.12, q / 10, 0.88, q / 10);          // come la pista: attraverso 0..1, lungo in decine di metri
        if (row) { const a = (row - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
        row++;
        if (p1s - p0s <= 0) break;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx); geo.computeVertexNormals();
      // faccia verso l'alto (l'asfalto della pista si vede da un solo lato)
      if (geo.attributes.normal.count && geo.attributes.normal.getY(0) < 0) {
        for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
        geo.setIndex(idx); geo.computeVertexNormals();
      }
      const m = new THREE.Mesh(geo, mat);
      if (mat !== this.track.asphMat) m.material.side = THREE.DoubleSide;
      m.receiveShadow = true;
      g.add(m);
    };
    strip(-PIT.halfW, PIT.halfW, asphalt, 0.025);
    const sd = PIT.side;
    strip(-PIT.halfW - 0.1, -PIT.halfW + 0.15, white, 0.035);
    strip(PIT.halfW - 0.15, PIT.halfW + 0.1, white, 0.035);
    // linee del limitatore
    for (const ss of [PIT.limitFrom, PIT.limitTo]) strip(-3.2, 3.2, yellow, 0.04, ss, ss + 1);
    // piazzole con i colori delle squadre
    for (let k = 0; k < 20; k++) {
      const ss = this.boxS(k);
      const p = this.pose(ss, sd * 2.2);
      const box = new THREE.Mesh(new THREE.PlaneGeometry(6, 2.8), new THREE.MeshStandardMaterial({ color: k % 2 ? 0x3a3e47 : 0x444955, roughness: 0.9 }));
      box.rotation.x = -Math.PI / 2;
      box.rotation.z = Math.atan2(-p.tz, p.tx);
      box.position.set(p.x, p.y + 0.03, p.z);
      box.receiveShadow = true;
      g.add(box);
    }
    // cartelli "PIT" e 80 all'ingresso
    const sign = (text, ss, d, bg, fg, onTrack = false) => {
      const c = document.createElement('canvas'); c.width = 128; c.height = 128;
      const x = c.getContext('2d');
      x.fillStyle = bg; x.beginPath(); x.arc(64, 64, 60, 0, 7); x.fill();
      x.fillStyle = fg; x.font = 'bold 54px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 64, 68);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      const m = new THREE.Mesh(new THREE.CircleGeometry(0.9, 24), new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide }));
      const p = onTrack ? this.trackPose(ss, d) : this.pose(ss, d);
      m.position.set(p.x, p.y + 2.2, p.z);
      m.rotation.y = -Math.atan2(p.tz, p.tx) - Math.PI / 2;
      g.add(m);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.2), white);
      pole.position.set(p.x, p.y + 1.1, p.z); g.add(pole);
    };
    const hwAt = ss => { const S = this.track.samples, L = this.track.length; return S[Math.floor((((ss % L) + L) % L) / this.track.step) % this.track.count].hw; };
    sign('PIT', PIT.entry - 70, sd * (hwAt(PIT.entry - 70) + 2.5), '#1b3a8a', '#fff', true);
    if (!TRACK.pitPath) sign('PIT', PIT.entry + 38, sd * (hwAt(PIT.entry + 38) + 2.2), '#1b3a8a', '#fff', true);   // sull'isola tra pista e corsia
    sign(String(Math.round(PIT.speed * 3.6)), PIT.limitFrom, sd * 3.8, '#fff', '#d8231f');
    // paletti (modello 3D) sul bordo della corsia verso la pista, all'ingresso e all'uscita
    if (hasProp('post') && !TRACK.city && !TRACK.highway) {
      const M = [], d = -PIT.side * (PIT.halfW + 0.45), L = this.length;
      for (const [a, b] of [[8, Math.min(L * 0.25, 70)], [Math.max(L * 0.75, L - 80), L - 4]]) for (let q = a; q <= b; q += 3.5) {
        const p = this.poseP(q, d);
        M.push(new THREE.Matrix4().makeTranslation(p.x, p.y + 0.02, p.z));
      }
      g.add(propInstances('post', M));
    }
    if (PIT.tunnel) this.buildTunnel(g);
    scene.add(g);
    this.group = g;
  }

  // galleria dell'uscita box (Abu Dhabi): trincea con le pareti di cemento, tratto coperto sotto la pista
  // con le luci al soffitto, testate di cemento agli imbocchi
  buildTunnel(g) {
    const T = PIT.tunnel, P = this.pts, W = PIT.halfW + 0.7;
    const conc = new THREE.MeshStandardMaterial({ color: 0xbdb6aa, roughness: 0.9, side: THREE.DoubleSide });
    const ceil = new THREE.MeshStandardMaterial({ color: 0x6c6862, roughness: 0.95, side: THREE.DoubleSide });
    const lamp = new THREE.MeshBasicMaterial({ color: 0xfff1cf });
    const top = j => P[j].cov ? P[j].gy - 1.0 : P[j].gy + 0.9;
    const quads = (rows, mat) => {
      const v = [], id = [];
      rows.forEach(r => v.push(...r[0], ...r[1]));
      for (let k = 0; k + 1 < rows.length; k++) { const a = k * 2; id.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); geo.setIndex(id); geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; m.userData.tunnel = true; g.add(m);
    };
    const at = (j, d, y) => { const p = P[j]; return [p.x + p.nx * d, y, p.z + p.nz * d]; };
    // pareti laterali (in trincea fino a 90 cm sopra il terreno, sotto la pista fino al soffitto)
    for (const sd of [1, -1]) {
      const rows = [];
      for (let j = T.a; j <= T.b; j++) rows.push([at(j, sd * W, P[j].y - 0.3), at(j, sd * W, top(j))]);
      quads(rows, conc);
      // bordo superiore del parapetto (spessore)
      const cap = [];
      for (let j = T.a; j <= T.b; j++) if (!P[j].cov) cap.push([at(j, sd * W, top(j)), at(j, sd * (W + 0.35), top(j))]);
      if (cap.length > 1) quads(cap.slice(0, T.r0 - T.a), conc), quads(cap.slice(T.r0 - T.a), conc);
    }
    // soffitto sotto la pista e testate agli imbocchi
    const r0 = Math.max(T.a, T.r0 - 1), r1 = Math.min(T.b, T.r1 + 1), roof = [];
    for (let j = r0; j <= r1; j++) roof.push([at(j, -W, P[j].gy - 1.0), at(j, W, P[j].gy - 1.0)]);
    quads(roof, ceil);
    for (const j of [r0, r1]) quads([[at(j, -W - 0.35, P[j].gy - 1.0), at(j, -W - 0.35, P[j].gy + 0.9)], [at(j, W + 0.35, P[j].gy - 1.0), at(j, W + 0.35, P[j].gy + 0.9)]], conc);
    // luci al soffitto
    const lg = new THREE.BoxGeometry(1.4, 0.08, 0.3), L = [];
    for (let j = r0 + 2; j <= r1 - 1; j += 5) for (const d of [-1.4, 1.4]) L.push(at(j, d, P[j].gy - 1.06).concat(Math.atan2(P[j].tz, P[j].tx)));
    if (L.length) {
      const im = new THREE.InstancedMesh(lg, lamp, L.length), o = new THREE.Object3D();
      L.forEach(([x, y, z, r], k) => { o.position.set(x, y, z); o.rotation.set(0, -r, 0); o.updateMatrix(); im.setMatrixAt(k, o.matrix); });
      im.userData.tunnel = true; g.add(im);
    }
    // maschera del buco nel terreno sopra la trincea aperta: per ogni cella, la quota della corsia
    // (si scarta solo ciò che sta sopra la corsia: prato, sabbia, vie di fuga; la corsia e le auto restano)
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let j = T.a; j <= T.b; j++) { const p = P[j]; x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
    const res = 0.5, pad = W + 1.5; x0 -= pad; z0 -= pad; x1 += pad; z1 += pad;
    const nx = Math.ceil((x1 - x0) / res), nz = Math.ceil((z1 - z0) / res), data = new Uint8Array(nx * nz * 4);
    const R = W + 0.3, rc = Math.ceil(R / res);
    for (let j = T.a; j <= T.b; j++) {
      const p = P[j];
      if (p.cov || p.y > p.gy - 0.12) continue;
      const cx = Math.round((p.x - x0) / res), cz = Math.round((p.z - z0) / res);
      for (let a = -rc; a <= rc; a++) for (let b = -rc; b <= rc; b++) {
        if ((a * a + b * b) * res * res > R * R) continue;
        const ix = cx + a, iz = cz + b; if (ix < 0 || iz < 0 || ix >= nx || iz >= nz) continue;
        const k = (iz * nx + ix) * 4, q = Math.max(1, Math.min(255, Math.round((p.y + 15) * 10)));
        if (!data[k + 1] || q < data[k]) { data[k] = q; data[k + 1] = 255; }
      }
    }
    // (quota della corsia in decimetri da -15 m nel rosso, buco nel verde: funziona su ogni scheda grafica)
    const tex = new THREE.DataTexture(data, nx, nz, THREE.RGBAFormat, THREE.UnsignedByteType);
    tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.needsUpdate = true;
    this.hole = { tex, box: new THREE.Vector4(x0, z0, nx * res, nz * res) };
  }

  // apre il buco della trincea nei materiali del terreno e delle vie di fuga (gruppi dati)
  applyHole(groups) {
    const H = this.hole; if (!H) return;
    const done = new Set();
    for (const grp of groups) if (grp) grp.traverse(o => {
      if (!o.isMesh || o.userData.tunnel) return;
      // solo gli oggetti che toccano la zona della galleria (gli altri non serve toccarli: e così cartelli e insegne lontani restano come sono)
      if (!o.isInstancedMesh) {
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
        o.updateWorldMatrix(true, false);
        const bb = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld), B = H.box;
        if (bb.max.x < B.x || bb.max.z < B.y || bb.min.x > B.x + B.z || bb.min.z > B.y + B.w) return;
      }
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (!m || done.has(m) || m.isShaderMaterial || m.userData.noHole) continue;
        done.add(m);
        const prev = m.onBeforeCompile, key = m.customProgramCacheKey ? m.customProgramCacheKey.bind(m) : () => '';
        m.onBeforeCompile = (sh, r) => {
          if (prev) prev.call(m, sh, r);
          sh.uniforms.uHole = { value: H.tex }; sh.uniforms.uHoleBox = { value: H.box };
          sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHoleW;')
            .replace('#include <project_vertex>', `#include <project_vertex>
            { vec4 hw = vec4(transformed, 1.0);
              #ifdef USE_INSTANCING
              hw = instanceMatrix * hw;
              #endif
              vHoleW = (modelMatrix * hw).xyz; }`);
          sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vHoleW; uniform sampler2D uHole; uniform vec4 uHoleBox;')
            .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
            { vec2 hu = (vHoleW.xz - uHoleBox.xy) / uHoleBox.zw;
              if (hu.x > 0.0 && hu.y > 0.0 && hu.x < 1.0 && hu.y < 1.0) { vec4 hm = texture2D(uHole, hu); if (hm.g > 0.5 && vHoleW.y > hm.r * 25.5 - 15.0 + 0.2) discard; } }`);
        };
        m.customProgramCacheKey = () => key() + '|hole';
        m.needsUpdate = true;
      }
    });
  }
}

// Stato di una vettura in corsia box
export class PitStop {
  constructor(lane, car, plan) {
    this.lane = lane;
    this.car = car;                 // oggetto vettura della gara ({ phys, ... })
    this.plan = plan;               // { compound, repair }
    const p = car.phys;
    this.v = Math.max(p.speed, 10);
    const hw = p.track.samples[p.prCG.i].hw;
    this.fromD = Math.max(-hw - 2, Math.min(hw + 2, p.prCG.d));
    // se è già dentro la corsia (entrato guidando), si parte da dove si trova davvero
    let bp = 0, bd = 1e9;
    for (let q = 0; q < Math.min(90, lane.pts.length); q++) { const P = lane.pts[q], dd = (P.x - p.x) ** 2 + (P.z - p.z) ** 2; if (dd < bd) { bd = dd; bp = q; } }
    if (bp > 3) {
      const P = lane.pts[bp], dl = (p.x - P.x) * P.nx + (p.z - P.z) * P.nz;
      const t = Math.min(1, bp / 50), e = Math.max(0.2, 1 - t * t * (3 - 2 * t));
      this.p = bp; this.fromD = PIT.startD + Math.max(-6, Math.min(6, dl)) / e;
    }
    this.box = lane.boxS(car.box ?? car.slot % 20);       // il box della sua squadra
    this.boxP = lane.pAtSs(this.box);
    this.p = this.p || 0;           // metri percorsi in corsia
    this.phase = 'in';              // in -> service -> out -> done
    this.service = 0;
    this.serviceTotal = 0;
    this.pose = {};
    p.inPit = true;
  }

  get ss() { return this.lane.ssAt(this.p); }

  // avanza di dt; restituisce true quando la vettura è rientrata in pista
  step(dt) {
    const ss = this.ss, limit = PIT.speed;
    let vt = 60;
    if (this.phase === 'in') {
      // frenata fino al limitatore, poi 80 km/h fino alla piazzola
      const dLim = PIT.limitFrom - ss;
      vt = dLim > 0 ? Math.min(120 / 3.6, Math.sqrt(limit * limit + 2 * 14 * dLim)) : limit;
      const dBox = this.boxP - this.p;
      vt = Math.min(vt, Math.sqrt(Math.max(0, 2 * 9 * dBox)));
      if (dBox < 0.3 && this.v < 1.5) {
        this.phase = 'service'; this.v = 0;
        const phys = this.car.phys;
        this.serviceTotal = 2.2 + Math.random() * 0.6 + (this.plan.repair ? phys.repairTime() : 0);
        // penalità a tempo da scontare: i meccanici aspettano prima di toccare la vettura (come in F1)
        const owe = (this.car.penalty || 0) - (this.car.penServed || 0);
        if (owe > 0) { this.serviceTotal += owe; this.penWait = owe; this.car.penServed = this.car.penalty; }
        this.service = 0;
      }
    } else if (this.phase === 'service') {
      this.service += dt;
      if (this.service >= this.serviceTotal) {
        const phys = this.car.phys;
        if (this.plan.compound) phys.fitTyres(this.plan.compound);
        if (this.plan.repair) { phys.repair(); this.repaired = true; }
        // il giocatore riparte lui al semaforo verde (se non lo fa, dopo un attimo lo rilasciano)
        if (this.car.isPlayer) { this.phase = 'release'; this.rel = 0; }
        else this.phase = 'out';
      }
      vt = 0;
    } else if (this.phase === 'release') {
      this.rel += dt;
      if (this.go || this.rel > 2.5) { this.phase = 'out'; this.relTime = this.rel; }
      vt = 0;
    } else {
      vt = ss < PIT.limitTo ? limit : Math.max(limit, 30);   // uscita: si accelera, ma senza esagerare
    }
    const acc = vt > this.v ? 9 : 16;
    this.v += Math.max(-acc * dt, Math.min(acc * dt, vt - this.v));
    if (this.phase === 'service' || this.phase === 'release') this.v = 0;
    this.p += this.v * dt;
    this.apply(dt);
    if (this.p >= this.lane.length) { this.finish(); return true; }
    return false;
  }

  apply(dt) {
    const phys = this.car.phys, lane = this.lane;
    // vicino alla propria piazzola la vettura entra nel box (a lato della corsia);
    // all'imbocco parte dalla posizione in cui si trovava in pista
    const off = q => {
      const k = 1 - Math.abs(q - this.boxP) / 16;
      const box = k > 0 ? PIT.side * 2.4 * k * k * (3 - 2 * k) : 0;
      const t = Math.max(0, Math.min(1, q / 50)), e = 1 - t * t * (3 - 2 * t);
      return box + (this.fromD - PIT.startD) * e;
    };
    // direzione: un metro avanti (in fondo alla corsia, un metro indietro)
    const p0 = Math.min(this.p, lane.length - 1);
    const a = lane.poseP(this.p, off(this.p), this.pose);
    const a0 = lane.poseP(p0, off(p0), {});
    const b = lane.poseP(p0 + 1, off(p0 + 1), {});
    const yaw = Math.atan2(b.z - a0.z, b.x - a0.x);
    phys.x = a.x; phys.z = a.z; phys.y = a.y + phys.h;
    phys.yaw = yaw; phys.yawRate = 0;
    phys.vx = Math.cos(yaw) * this.v; phys.vz = Math.sin(yaw) * this.v; phys.vy = 0;
    phys.pitch = Math.atan2(b.y - a0.y, Math.hypot(b.x - a0.x, b.z - a0.z) || 1); phys.roll = 0; phys.pitchRate = 0; phys.rollRate = 0; phys.steer = 0;
    phys.speed = this.v; phys.vxl = this.v; phys.vyl = 0;
    phys.gear = this.v < 12 ? 1 : 2;
    phys.rpm = 4200 + this.v * 260;
    phys.throttleOut = this.phase === 'service' || this.phase === 'release' ? 0 : 0.3;
    // sui cric durante il cambio gomme
    const lift = this.phase === 'service' ? Math.min(1, this.service / 0.25) * Math.min(1, (this.serviceTotal - this.service) / 0.25) : 0;
    phys.kerbVibe = 0;
    for (const w of phys.wheels) { w.spin = this.v; w.slide = 0; w.lock = false; w.spinning = false; }
    phys.projectAll();
    for (const w of phys.wheels) { w.ground = w.pr.y; w.comp = 0.013; }
    // ultimi metri: la vettura raggiunge l'asfalto vero della pista (quota e inclinazione). Negli ovali l'uscita
    // è sulla sopraelevata, più alta della corsia: senza questo la vettura usciva "dentro" la pista e decollava
    const kE = Math.max(0, Math.min(1, (this.p - (lane.length - 60)) / 60));
    if (kE > 0) {
      let gy = 0; const W = phys.wheels;
      for (const w of W) gy += (w.pr.y + (w.sf.h || 0)) / 4;
      const f = kE * kE * (3 - 2 * kE);
      phys.y += (gy + phys.h - phys.y) * f;
      const gh = w => w.pr.y + (w.sf.h || 0), roll = Math.atan2((gh(W[0]) + gh(W[2])) / 2 - (gh(W[1]) + gh(W[3])) / 2, 2 * phys.tw);
      if (Math.abs(roll) < 0.7) phys.roll = roll * f;
    }
    phys.y += 0.07 * lift;
  }

  finish() {
    const phys = this.car.phys;
    phys.inPit = false;
    // riprende la fisica: appoggiata sull'asfalto della pista (quota, beccheggio e rollio della sopraelevata), ferma in verticale
    phys.projectAll();
    phys.settle();
    phys.vy = 0; phys.pitchRate = 0; phys.rollRate = 0;
  }
}
