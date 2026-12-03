// Analisi degli incidenti: si rivedono gli ultimi secondi della scatola nera fotogramma per fotogramma.
// Su ogni gomma: il cerchio di aderenza (il grip massimo che la gomma può dare in quell'istante) e la freccia
// della forza che sta dando davvero. Freccia dentro il cerchio = aderisce; sul bordo = al limite;
// rossa = ha passato il picco e scivola. In più: direzione di marcia contro direzione del muso (deriva),
// i punti degli urti, la telemetria di ogni gomma e il grafico del grip usato nel tempo.
import * as THREE from 'three';
import { P, W, CAR, LOCK, SPIN, TC, AIR, OIL } from './blackbox.js?v=cd9bd544';

const SURF_NAME = ['ASFALTO', 'CORDOLO', 'DISSUASORE', 'ERBA', 'GHIAIA', 'TERRA', 'FANGO', 'BAGNATO', 'GHIACCIO', 'NEVE'];
const WHEEL_NAME = ['ANT. SIN.', 'ANT. DES.', 'POST. SIN.', 'POST. DES.'];
const SPEEDS = [0.05, 0.1, 0.25, 0.5, 1];
const PEAK = 0.117;     // slittamento combinato del picco della curva della gomma (physics.js)
const G = 9.81;

const col = { ok: 0x2ee66b, lim: 0xffc21a, slide: 0xff3b3b, air: 0x8a93a6 };

export class Analysis {
  // S: fotografia della scatola nera; models: modelli 3D delle vetture (stesso ordine); pose(model, fakePhys)
  constructor({ S, models, scene, camera, canvas, pose, target = 0, onExit }) {
    this.S = S; this.models = models; this.scene = scene; this.camera = camera; this.canvas = canvas; this.pose = pose; this.onExit = onExit;
    this.f = S.count - 1; this.playing = false; this.speed = 1; this.target = target;
    this.orbit = { yaw: 2.4, pitch: 0.45, dist: 8 };
    this.fps = models.map(() => ({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, steer: 0, speed: 0, kerbVibe: 0,
      wheels: [0, 1, 2, 3].map(() => ({ comp: 0.013, spin: 0 })), damage: { puncture: [0, 0, 0, 0], susp: [0, 0, 0, 0], rw: 0, fwL: 0, fwR: 0 } }));
    this.buildOverlay();
    this.buildUi();
    // si parte poco prima dell'ultimo urto (se c'è), altrimenti 3 secondi prima della fine
    const last = [...S.events].reverse().find(e => e.impact > 2);
    this.f = last ? this.frameAt(last.t - 1.5) : Math.max(0, S.count - 1 - 180);
    if (last) this.target = last.k;
    this.render();
  }
  frameAt(t) { const { data, stride, count } = this.S; let lo = 0, hi = count - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (data[m * stride] <= t) lo = m; else hi = m; } return lo; }
  tOf(f) { return this.S.data[f * this.S.stride]; }
  rec(k, f = this.f) { return 1 + f * this.S.stride + k * CAR; }

  // ---- disegni sopra la pista
  buildOverlay() {
    const g = this.group = new THREE.Group(); g.renderOrder = 10;
    const ringGeo = new THREE.BufferGeometry().setFromPoints([...Array(49)].map((_, i) => new THREE.Vector3(Math.cos(i / 48 * Math.PI * 2), 0, Math.sin(i / 48 * Math.PI * 2))));
    this.wheelFx = [0, 1, 2, 3].map(() => {
      const ring = new THREE.Line(ringGeo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthTest: false }));
      const arrow = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 1, col.ok, 0.22, 0.14);
      arrow.line.material.depthTest = false; arrow.cone.material.depthTest = false; arrow.line.material.linewidth = 3;
      const dot = new THREE.Mesh(new THREE.CircleGeometry(0.09, 16), new THREE.MeshBasicMaterial({ color: col.ok, depthTest: false }));
      dot.rotation.x = -Math.PI / 2;
      g.add(ring, arrow, dot);
      return { ring, arrow, dot };
    });
    // direzione di marcia (bianca) e direzione del muso (azzurra): l'angolo tra le due è la deriva
    this.velArrow = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 1, 0xffffff, 0.35, 0.2);
    this.headArrow = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 1, 0x37b6ff, 0.3, 0.16);
    for (const a of [this.velArrow, this.headArrow]) { a.line.material.depthTest = false; a.cone.material.depthTest = false; g.add(a); }
    // urti
    this.hits = this.S.events.map(e => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 12), new THREE.MeshBasicMaterial({ color: e.part === 'car' ? 0xff8a1c : 0xff2d55, transparent: true, opacity: 0.85, depthTest: false }));
      m.position.set(e.x, e.y + 0.3, e.z); m.visible = false; g.add(m); return m;
    });
    g.traverse(o => { o.renderOrder = 10; o.frustumCulled = false; });
    this.scene.add(g);
  }
  // ---- comandi e pannelli
  buildUi() {
    const ui = this.ui = document.createElement('div');
    ui.className = 'anaUI';
    // tutto piccolo e richiudibile: la gara deve vedersi
    ui.innerHTML = `
      <div class="anaTop">
        <span class="anaPill"><b>🔍</b><button data-a="car-">‹</button><em id="anaCar"></em><button data-a="car+">›</button><span class="anaT" id="anaT"></span></span>
        <span class="anaRight"><button data-a="t-data" class="on" title="Dati delle gomme">📊</button><button data-a="t-graph" class="on" title="Grafico del grip">📈</button><button data-a="t-hide" title="Nascondi tutto">👁</button><button data-a="exit" class="anaExit" title="Esci">✕</button></span>
      </div>
      <button class="anaShow" data-a="t-hide">👁 MOSTRA</button>
      <div class="anaCard" id="anaSide"></div>
      <div class="anaBottom">
        <canvas id="anaGraph" width="900" height="90"></canvas>
        <input type="range" id="anaSlider" min="0" max="${this.S.count - 1}" step="1">
        <div class="anaBtns">
          <button data-a="-10">«</button><button data-a="-1">‹</button><button data-a="play" id="anaPlay" class="anaPlay">▶</button><button data-a="+1">›</button><button data-a="+10">»</button>
          <button data-a="spd" id="anaSpd"></button><button data-a="hit">⚠</button><button data-a="cam" id="anaCam">🎥 DIETRO</button><button data-a="z+">＋</button><button data-a="z-">−</button>
        </div>
      </div>`;
    this.selW = null; this.camI = 0;
    document.body.appendChild(ui);
    ui.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) this.cmd(b.dataset.a); });
    const sl = ui.querySelector('#anaSlider');
    sl.addEventListener('input', () => { this.playing = false; this.f = +sl.value; this.render(); });
    // grafico: tocca per andare in quel punto
    const gc = ui.querySelector('#anaGraph');
    gc.addEventListener('pointerdown', e => { const r = gc.getBoundingClientRect(); this.playing = false; this.f = Math.round((e.clientX - r.left) / r.width * (this.S.count - 1)); this.render(); });
    // telecamera: trascina per girare, rotella per avvicinarti
    this.drag = null;
    this.onDown = e => { if (e.target === this.canvas) this.drag = { x: e.clientX, y: e.clientY }; };
    this.onMove = e => { if (!this.drag) return; this.orbit.yaw += (e.clientX - this.drag.x) * 0.008; this.orbit.pitch = Math.max(-0.1, Math.min(1.5, this.orbit.pitch + (e.clientY - this.drag.y) * 0.006)); this.drag = { x: e.clientX, y: e.clientY }; };
    this.onUp = () => { this.drag = null; };
    this.onWheel = e => { if (e.target === this.canvas) this.orbit.dist = Math.max(2, Math.min(60, this.orbit.dist * (e.deltaY > 0 ? 1.12 : 0.89))); };
    this.onKey = e => { const k = { ArrowLeft: '-1', ArrowRight: '+1', ',': '-10', '.': '+10', ' ': 'play', Escape: 'exit' }[e.key]; if (k) { e.preventDefault(); e.stopPropagation(); this.cmd(k); } };
    this.canvas.addEventListener('pointerdown', this.onDown); addEventListener('pointermove', this.onMove); addEventListener('pointerup', this.onUp);
    this.canvas.addEventListener('wheel', this.onWheel, { passive: true }); addEventListener('keydown', this.onKey, true);
  }
  cmd(a) {
    const n = this.S.count;
    if (a === 'exit') return this.exit();
    if (a === 'play') { if (this.f >= n - 1) this.f = 0; this.playing = !this.playing; }
    else if (/^[+-]\d+$/.test(a)) { this.playing = false; this.f = Math.max(0, Math.min(n - 1, this.f + +a)); }
    else if (a === 'spd') this.speed = (this.speed + 1) % SPEEDS.length;
    else if (a === 't-data' || a === 't-graph') { const c = a === 't-data' ? 'noData' : 'noGraph'; this.ui.classList.toggle(c); this.ui.querySelector(`[data-a="${a}"]`).classList.toggle('on', !this.ui.classList.contains(c)); }
    else if (a === 't-hide') this.ui.classList.toggle('allHidden');
    else if (a === 'cam') { this.camI = (this.camI + 1) % 3; const C = [['v-back', '🎥 DIETRO'], ['v-side', '🎥 LATO'], ['v-top', '🎥 ALTO']][this.camI]; this.ui.querySelector('#anaCam').textContent = C[1]; return this.cmd(C[0]); }
    else if (a.startsWith('w')) { const w = +a.slice(1); this.selW = this.selW === w ? null : w; }
    else if (a === 'car-' || a === 'car+') {
      for (let s = 1; s <= this.S.n; s++) { const k = (this.target + (a === 'car+' ? s : -s) + this.S.n * 2) % this.S.n; if (Number.isFinite(this.S.data[this.rec(k)])) { this.target = k; break; } }
    } else if (a === 'hit') {
      // prossimo urto (della vettura che stai guardando, se ne ha) dopo il fotogramma attuale
      const t = this.tOf(this.f) + 0.02, ev = this.S.events.filter(e => e.impact > 1);
      const nx = ev.find(e => e.t > t && e.k === this.target) || ev.find(e => e.t > t) || ev.find(e => e.k === this.target) || ev[0];
      if (nx) { this.playing = false; this.f = this.frameAt(nx.t); this.target = nx.k; }
    } else if (a === 'v-back') { this.orbit.yaw = Math.PI; this.orbit.pitch = 0.3; }
    else if (a === 'v-side') { this.orbit.yaw = Math.PI / 2; this.orbit.pitch = 0.12; }
    else if (a === 'v-top') { this.orbit.pitch = 1.45; }
    else if (a === 'z+') this.orbit.dist = Math.max(2, this.orbit.dist * 0.8);
    else if (a === 'z-') this.orbit.dist = Math.min(60, this.orbit.dist * 1.25);
    this.render();
  }
  exit() {
    removeEventListener('pointermove', this.onMove); removeEventListener('pointerup', this.onUp); removeEventListener('keydown', this.onKey, true);
    this.canvas.removeEventListener('pointerdown', this.onDown); this.canvas.removeEventListener('wheel', this.onWheel);
    this.scene.remove(this.group); this.ui.remove();
    this.group.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    if (this.onExit) this.onExit();
  }
  // ---- ogni fotogramma del gioco
  update(dt) {
    if (this.playing) {
      this.fAcc = (this.fAcc || 0) + dt * SPEEDS[this.speed] * 60;
      const step = Math.floor(this.fAcc); this.fAcc -= step;
      if (step) { this.f = Math.min(this.S.count - 1, this.f + step); if (this.f >= this.S.count - 1) this.playing = false; this.render(); }
    }
    this.placeCamera();
  }
  // punto da seguire (ombre)
  focus() { const o = this.rec(this.target), d = this.S.data; return Number.isFinite(d[o]) ? { x: d[o], y: d[o + 1], z: d[o + 2] } : { x: this.camera.position.x, y: 0, z: this.camera.position.z }; }
  placeCamera() {
    const o = this.rec(this.target), d = this.S.data;
    if (!Number.isFinite(d[o])) return;
    const x = d[o], y = d[o + 1], z = d[o + 2], yaw = d[o + 3], O = this.orbit;
    const a = yaw + O.yaw;                      // angolo della telecamera attorno alla vettura (π = dietro)
    const cx = x + Math.cos(O.pitch) * O.dist * Math.cos(a), cz = z + Math.cos(O.pitch) * O.dist * Math.sin(a);
    this.camera.position.set(cx, y + 0.6 + Math.sin(O.pitch) * O.dist, cz);
    this.camera.up.set(0, 1, 0); this.camera.lookAt(x, y + 0.3, z);
  }
  render() {
    const S = this.S, d = S.data, f = this.f;
    // vetture nella posa esatta di quel fotogramma
    this.models.forEach((m, k) => {
      if (!m) return;
      const o = this.rec(k), fp = this.fps[k];
      if (!Number.isFinite(d[o])) { m.root.visible = false; return; }
      m.root.visible = true;
      fp.x = d[o]; fp.y = d[o + 1]; fp.z = d[o + 2]; fp.yaw = d[o + 3]; fp.pitch = d[o + 4]; fp.roll = d[o + 5]; fp.steer = d[o + 6]; fp.speed = d[o + 7];
      for (let i = 0; i < 4; i++) { fp.wheels[i].comp = d[o + P + i * W]; fp.wheels[i].dirt = d[o + P + i * W + 11]; }
      fp.tumble = d[o + 17] !== 9 ? { q: [d[o + 14], d[o + 15], d[o + 16], d[o + 17]] } : null;
      this.pose(m, fp);
    });
    this.drawForces();
    // urti vicini a questo istante
    const t = this.tOf(f);
    this.S.events.forEach((e, i) => { const dtE = t - e.t; this.hits[i].visible = dtE > -0.02 && dtE < 0.6; this.hits[i].scale.setScalar(1 + Math.max(0, dtE) * 4 * Math.min(2, e.impact / 8)); });
    this.drawPanel();
    this.drawGraph();
    this.ui.querySelector('#anaSlider').value = f;
    this.ui.querySelector('#anaPlay').textContent = this.playing ? '❚❚' : '▶';
    this.ui.querySelector('#anaSpd').textContent = SPEEDS[this.speed] + '×';
    const c = S.cars[this.target];
    this.ui.querySelector('#anaCar').innerHTML = `<i style="background:#${(c.color ?? 0xffffff).toString(16).padStart(6, '0')}"></i>${c.name}`;
    this.ui.querySelector('#anaT').textContent = `${(t - S.t1).toFixed(3)} s · fotogramma ${f + 1}/${S.count}`;
  }
  wheelState(q) {
    const d = this.S.data, fl = d[q + 8], fmax = d[q + 6], use = fmax > 0 ? Math.hypot(d[q + 4], d[q + 5]) / fmax : 0, sg = d[q + 9];
    const st = fl & AIR ? 'IN ARIA' : fl & LOCK ? 'BLOCCATA' : fl & SPIN ? 'PATTINA' : sg > PEAK ? 'SCIVOLA' : use > 0.85 ? 'AL LIMITE' : 'ADERENTE';
    if (fl & OIL) return { use, st: st + ' · OLIO', c: col.slide, tc: !!(fl & TC) };
    const c = fl & AIR ? col.air : (fl & (LOCK | SPIN)) || sg > PEAK ? col.slide : use > 0.85 ? col.lim : col.ok;
    return { use, st, c, tc: !!(fl & TC) };
  }
  drawForces() {
    const d = this.S.data, k = this.target, o = this.rec(k), car = this.S.cars[k];
    const on = Number.isFinite(d[o]);
    this.group.visible = on;
    if (!on) return;
    const x = d[o], y = d[o + 1], z = d[o + 2], yaw = d[o + 3], steer = d[o + 6], cy = Math.cos(yaw), sy = Math.sin(yaw);
    const local = car.wl;      // posizione di ogni ruota nella fisica (= nel modello 3D)
    const R = 0.85;      // raggio del cerchio di aderenza a schermo (m)
    for (let i = 0; i < 4; i++) {
      const q = o + P + i * W, [lx, ly] = local[i], fx = this.wheelFx[i];
      const gx = x + lx * cy - ly * sy, gz = z + lx * sy + ly * cy, gy = (d[q + 10] || y - 0.3) + 0.04;
      const s = this.wheelState(q), fmax = d[q + 6];
      fx.ring.position.set(gx, gy, gz); fx.ring.scale.setScalar(R); fx.ring.visible = fmax > 0;
      fx.dot.position.set(gx, gy + 0.005, gz); fx.dot.material.color.setHex(s.c);
      // forza della gomma: dal riferimento della ruota (sterzata) al mondo
      const dl = i < 2 ? steer : 0, fxw = d[q + 4], fyw = d[q + 5];
      const bx = fxw * Math.cos(dl) - fyw * Math.sin(dl), by = fxw * Math.sin(dl) + fyw * Math.cos(dl);
      const wx = bx * cy - by * sy, wz = bx * sy + by * cy, F = Math.hypot(wx, wz);
      const len = fmax > 0 ? F / fmax * R : 0;
      fx.arrow.visible = len > 0.03;
      if (fx.arrow.visible) {
        fx.arrow.position.set(gx, gy + 0.01, gz);
        fx.arrow.setDirection(new THREE.Vector3(wx / F, 0, wz / F));
        fx.arrow.setLength(Math.max(0.05, len), Math.min(0.22, len * 0.4), 0.14);
        fx.arrow.setColor(s.c);
      }
    }
    // direzione di marcia e del muso
    const v = Math.hypot(d[o + 8], d[o + 9]), py = y + 0.9;
    this.velArrow.visible = v > 0.5;
    if (v > 0.5) { this.velArrow.position.set(x, py, z); this.velArrow.setDirection(new THREE.Vector3(d[o + 8] / v, 0, d[o + 9] / v)); this.velArrow.setLength(Math.min(6, 1 + v * 0.06), 0.35, 0.2); }
    this.headArrow.position.set(x, py, z); this.headArrow.setDirection(new THREE.Vector3(cy, 0, sy)); this.headArrow.setLength(2.2, 0.3, 0.16);
  }
  drawPanel() {
    const d = this.S.data, k = this.target, o = this.rec(k);
    const side = this.ui.querySelector('#anaSide');
    if (!Number.isFinite(d[o])) { side.innerHTML = '<p>Non in pista in questo istante.</p>'; return; }
    const v = Math.hypot(d[o + 8], d[o + 9]), yaw = d[o + 3];
    let beta = v > 1 ? Math.atan2(d[o + 9], d[o + 8]) - yaw : 0; while (beta > Math.PI) beta -= 2 * Math.PI; while (beta < -Math.PI) beta += 2 * Math.PI;
    // accelerazioni (dalla differenza con il fotogramma prima)
    let ax = 0, ay = 0;
    if (this.f > 0) {
      const p = this.rec(k, this.f - 1), dt = Math.max(1e-3, this.tOf(this.f) - this.tOf(this.f - 1));
      if (Number.isFinite(d[p])) {
        const dvx = (d[o + 8] - d[p + 8]) / dt, dvz = (d[o + 9] - d[p + 9]) / dt, cy = Math.cos(yaw), sy = Math.sin(yaw);
        ax = (dvx * cy + dvz * sy) / G; ay = (-dvx * sy + dvz * cy) / G;
      }
    }
    const deg = r => (r * 180 / Math.PI).toFixed(1) + '°';
    const hex = c => '#' + c.toString(16).padStart(6, '0');
    const bar = (v, c) => `<span class="anaBar"><i style="width:${Math.min(100, Math.max(0, v * 100))}%;background:${c}"></i></span>`;
    const SHORT = { 'ADERENTE · OLIO': 'OLIO', 'AL LIMITE · OLIO': 'OLIO', 'SCIVOLA · OLIO': 'OLIO', 'ADERENTE': 'OK', 'AL LIMITE': 'LIMITE', 'SCIVOLA': 'SCIVOLA', 'BLOCCATA': 'BLOCC.', 'PATTINA': 'PATTINA', 'IN ARIA': 'ARIA' };
    // mini vettura vista dall'alto: le quattro gomme colorate (tocca una gomma per i suoi dati)
    const wb = i => { const q = o + P + i * W, s = this.wheelState(q), dirt = d[q + 11];
      return `<button data-a="w${i}" class="acW${this.selW === i ? ' sel' : ''}" style="border-color:${hex(s.c)};color:${hex(s.c)}"><b>${Math.round(s.use * 100)}%</b><small>${SHORT[s.st] || s.st}${dirt > 0.03 ? ' 🟫' : ''}</small></button>`; };
    let det = '';
    if (this.selW != null) {
      const i = this.selW, q = o + P + i * W, s = this.wheelState(q), dirt = d[q + 11];
      det = `<div class="acDet"><b>${WHEEL_NAME[i]}</b> <span style="color:${hex(s.c)}">${s.st}${s.tc ? ' · TC' : ''}</span><br>
        carico <b>${Math.round(d[q + 1] / G)} kg</b> · deriva <b>${deg(d[q + 2])}</b> · slitt. <b>${(d[q + 3] * 100).toFixed(0)}%</b><br>
        forza <b>${(Math.hypot(d[q + 4], d[q + 5]) / 1000).toFixed(1)}</b>/${(d[q + 6] / 1000).toFixed(1)} kN · ${SURF_NAME[d[q + 7]] || '?'} · sosp. ${(d[q] * 100).toFixed(1)} cm
        <br>gomma <b>${Math.round(d[q + 12])}°</b> · interno <b>${Math.round(d[q + 13])}°</b> · <b>${(23 * d[q + 14]).toFixed(1)}</b> psi${d[q + 15] > 0.05 ? ` · <span class="anaDirt">graining ${Math.round(d[q + 15] * 100)}%</span>` : ''}${d[q + 16] > 0.05 ? ` · <span class="anaDirt">blistering ${Math.round(d[q + 16] * 100)}%</span>` : ''}
        ${dirt > 0.03 ? `<br><span class="anaDirt">🟫 sporca ${Math.round(dirt * 100)}%${d[q + 7] <= 2 || d[q + 7] === 7 ? ` · grip −${Math.round(dirt * 22)}%` : ''}</span>` : ''}</div>`;
    }
    // urto appena avvenuto: G dell'impatto e tipo di barriera
    const tNow = this.tOf(this.f), BAR = { tecpro: 'TecPro/gomme', guardrail: 'guard-rail', muro: 'muro' };
    const hitE = this.S.events.filter(e => e.k === k && e.g >= 3 && tNow - e.t >= -0.01 && tNow - e.t < 1).sort((a, b) => b.g - a.g)[0];
    side.innerHTML = `${hitE ? `<div class="anaHitG">💥 IMPATTO <b>${Math.round(hitE.g)} G</b>${hitE.barrier ? ' · ' + BAR[hitE.barrier] : hitE.part === 'car' ? ' · vettura' : ''}${hitE.g >= 50 ? ' · CONTROLLO MEDICO' : ''}</div>` : ''}<div class="acHead"><b>${(v * 3.6).toFixed(0)}</b> km/h · deriva <b>${deg(beta)}</b> · G <b>${ay.toFixed(1)}</b>/<b>${ax.toFixed(1)}</b></div>
      ${d[o + 17] !== 9 ? '<div class="anaTumble">⚠ IN VOLO / RIBALTAMENTO</div>' : ''}
      <div class="acIn"><span>GAS ${bar(d[o + 11], '#2ee66b')}</span><span>FRENO ${bar(d[o + 12], '#ff3b3b')}</span><span>STERZO ${bar(0.5 + d[o + 13] / 2, '#37b6ff')}</span></div>
      <div class="acCar">${wb(0)}${wb(1)}<i class="acBody"></i>${wb(2)}${wb(3)}</div>${det}`;
  }
  drawGraph() {
    const cv = this.ui.querySelector('#anaGraph'), g = cv.getContext('2d'), S = this.S, d = S.data, k = this.target, Wd = cv.width, H = cv.height;
    g.clearRect(0, 0, Wd, H);
    g.fillStyle = 'rgba(8,10,16,0.75)'; g.fillRect(0, 0, Wd, H);
    // linea del limite (100% del grip)
    const yOf = u => H - 8 - Math.min(1.25, u) / 1.25 * (H - 16);
    g.strokeStyle = 'rgba(255,255,255,0.25)'; g.setLineDash([6, 6]); g.beginPath(); g.moveTo(0, yOf(1)); g.lineTo(Wd, yOf(1)); g.stroke(); g.setLineDash([]);
    const step = Math.max(1, Math.floor(S.count / Wd));
    const cols = ['#5ad1ff', '#ffd166', '#c084fc', '#ff8a5c'];
    for (let i = 0; i < 4; i++) {
      g.strokeStyle = cols[i]; g.lineWidth = 2; g.beginPath(); let st = false;
      for (let f = 0; f < S.count; f += step) {
        const o = 1 + f * S.stride + k * CAR; if (!Number.isFinite(d[o])) { st = false; continue; }
        const q = o + P + i * W, fmax = d[q + 6];
        // grip usato; oltre il picco (scivola) la linea sale sopra il limite
        const u = fmax > 0 ? Math.hypot(d[q + 4], d[q + 5]) / fmax + (d[q + 9] > PEAK ? Math.min(0.25, (d[q + 9] - PEAK) * 1.5) : 0) : 0;
        const X = f / (S.count - 1) * Wd, Y = yOf(u);
        if (st) g.lineTo(X, Y); else { g.moveTo(X, Y); st = true; }
      }
      g.stroke();
    }
    // urti
    for (const e of S.events) { if (e.impact < 1) continue; const X = (e.t - S.t0) / Math.max(1e-3, S.t1 - S.t0) * Wd; g.fillStyle = e.k === k ? '#ff2d55' : 'rgba(255,45,85,0.35)'; g.fillRect(X - 1.5, 0, 3, H); }
    // istante attuale
    const X = this.f / (S.count - 1) * Wd; g.fillStyle = '#fff'; g.fillRect(X - 1, 0, 2, H);
    g.font = 'bold 18px sans-serif'; g.fillStyle = 'rgba(255,255,255,0.7)';
    g.fillText('GRIP USATO', 8, 20);
    ['AS', 'AD', 'PS', 'PD'].forEach((n, i) => { g.fillStyle = cols[i]; g.fillText(n, 140 + i * 44, 20); });
    g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillText('limite', Wd - 64, yOf(1) - 6);
  }
}
