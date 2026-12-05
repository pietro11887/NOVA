// Traffico di Nova City: macchine che girano per le vie della città.
// - La rete: un tratto (arco) per ogni pezzo di strada tra due incroci, in tutti e due i versi; si guida a destra.
// - Agli incroci scelgono dove andare (dritto, destra, sinistra) e girano su una curva morbida.
// - Ai semafori dei viali si fermano col rosso e col giallo (se ce la fanno), ripartono col verde.
// - Si accodano dietro alle altre macchine e a te; rallentano nei tornanti della strada del monte.
// - Se le urti diventano corpi liberi (come in autostrada), poi si rimettono in strada da sole.
// - Restano intorno a te: quelle troppo lontane ricompaiono vicino, fuori dalla tua vista.
import { SPECS } from './vehicle.js?v=322';
import { Traffic } from './traffic.js?v=322';
import { rng } from './cityWorld.js?v=a4e5a282';

const KMH = 1 / 3.6;

// corsie di un tratto, nel suo verso (d > 0 = a destra): doppio senso = dalla mezzeria verso destra; senso unico = centrate
const lanesOf = e => {
  const n = e.nl || 1, w = Math.min(3.4, (e.hw * (e.oneway ? 2 : 1)) / n - 0.3);
  const out = [];
  for (let k = 0; k < n; k++) out.push(e.oneway ? (k + 0.5 - n / 2) * w : (k + 0.5) * w);
  return out;
};

// ---------------------------------------------------------------- rete delle strade: un arco per tratto e per verso permesso
function buildGraph(W) {
  const nodes = W.nodes.map(n => ({ ...n, out: [] }));
  const edges = [];
  for (const pc of W.pieces) {
    const rd = pc.road;
    for (const dir of [1, -1]) {
      if (rd.oneway && rd.oneway !== dir) continue;
      const P = dir > 0 ? pc.pts : pc.pts.slice().reverse(), Y = dir > 0 ? pc.y : pc.y.slice().reverse();
      const L = pc.L, cum = dir > 0 ? pc.len : pc.len.map(v => L - v).reverse();
      const A = dir > 0 ? pc.a : pc.b, B = dir > 0 ? pc.b : pc.a;
      const e = { kind: rd.kind, hw: pc.hw, oneway: !!rd.oneway, nl: rd.lanes || 1, speed: rd.speed || 40, surf: rd.surf, pts: P, y: Y, len: cum, L, from: A, to: B, id: edges.length, pc: pc.id, dir };
      e.s0 = dir > 0 ? pc.s0 : L - pc.s1; e.s1 = dir > 0 ? pc.s1 : L - pc.s0;
      // braccio d'arrivo (per il semaforo)
      const arm = W.nodes[B].arms.find(a => a.pc === pc.id && a.end === (dir > 0 ? 1 : 0));
      e.group = arm ? arm.group : 0;
      edges.push(e); nodes[A].out.push(e.id);
    }
  }
  return { nodes, edges };
}
// punto e direzione lungo un arco (con lo scostamento di corsia: d > 0 = a destra)
function onEdge(e, s, d, out) {
  const L = e.len; let i = out.i != null && out.e === e && L[out.i] <= s ? out.i : 0;
  while (i < L.length - 2 && L[i + 1] < s) i++;
  const a = e.pts[i], b = e.pts[i + 1], l = Math.max(1e-6, L[i + 1] - L[i]), f = Math.max(0, Math.min(1, (s - L[i]) / l));
  const tx = (b[0] - a[0]) / l, tz = (b[1] - a[1]) / l;
  out.x = a[0] + (b[0] - a[0]) * f - tz * d; out.z = a[1] + (b[1] - a[1]) * f + tx * d;
  out.tx = tx; out.tz = tz; out.y = e.y[i] + (e.y[i + 1] - e.y[i]) * f; out.i = i; out.e = e;
  return out;
}

export class CityTraffic {
  constructor(track, scene, makeModel, kinds, n = 50) {
    this.track = track; this.W = track.world; this.scene = scene; this.cars = [];
    this.G = buildGraph(this.W);
    const rnd = this.rnd = rng(77);
    const COLORS = [0xb3121b, 0x121316, 0xefefea, 0xa9aeb5, 0x1f4f9c, 0x2e5d3a, 0x80868e, 0xd9c9a6, 0x5a1f2a, 0x26303a, 0x9fb3c8, 0xf2c200];
    for (let k = 0; k < n; k++) {
      const kind = kinds[k % kinds.length], spec = SPECS[kind];
      const m = makeModel(kind, COLORS[Math.floor(rnd() * COLORS.length)]);
      scene.add(m.root);
      this.cars.push({ kind, spec, m, rnd, e: null, s: 0, d: 2, v: 0, x: 1e5, z: 1e5, y: 0, yaw: 0, ang: 0, turn: null, loose: null,
        mass: spec.car.mass, Iz: spec.car.mass * 1.3, wheelR: spec.geom.wheelR, vMul: 0.85 + rnd() * 0.3, p: {}, wait: 0 });
    }
    this.init = false; this.tmp = {};
  }
  dispose() { for (const c of this.cars) this.scene.remove(c.m.root); this.cars = []; }

  // una macchina in un punto a caso della rete, vicino a te ma non addosso (né davanti agli occhi, dopo l'inizio)
  spawn(c, me, first) {
    const E = this.G.edges, r = this.rnd;
    for (let t = 0; t < 60; t++) {
      const e = E[Math.floor(r() * E.length)]; if (e.surf === 'mud' || e.L < 12) continue;
      const s = e.s0 + r() * Math.max(0, e.s1 - e.s0 - 1);
      const lanes = lanesOf(e), d = lanes[Math.floor(r() * lanes.length)];
      const p = onEdge(e, s, d, {});
      const dx = p.x - me.x, dz = p.z - me.z, dist = Math.hypot(dx, dz);
      if (dist > (first ? 260 : 320) || dist < (first ? 25 : 110)) continue;
      // dopo l'inizio: non davanti a te, dove la vedresti comparire
      if (!first && (dx * me.fx + dz * me.fz) / dist > 0.3 && dist < 230) continue;
      if (this.cars.some(o => o !== c && o.e && Math.hypot(o.x - p.x, o.z - p.z) < 14)) continue;
      Object.assign(c, { e, s, d, v: e.speed * KMH * 0.6, turn: null, loose: null, x: p.x, z: p.z, y: p.y, yaw: Math.atan2(p.tz, p.tx), wait: 0 });
      c.p = {};
      return true;
    }
    c.e = null; c.x = c.z = 1e5;
    return false;
  }

  // prossimo arco all'incrocio (niente inversioni, tranne in fondo alla strada)
  nextEdge(c) {
    const e = c.e, N = this.G.nodes[e.to], E = this.G.edges;
    // niente inversione (l'arco di ritorno ha stessi estremi e stessa lunghezza), tranne in fondo alla strada
    let opts = N.out.map(i => E[i]).filter(o => !(o.pc === e.pc && o.dir !== e.dir) && o.surf !== 'mud');
    if (!opts.length) opts = N.out.map(i => E[i]).filter(o => o.surf !== 'mud');
    if (!opts.length) opts = N.out.map(i => E[i]);
    // più spesso dritto, ogni tanto si gira
    const ex = e.pts[e.pts.length - 1][0] - e.pts[e.pts.length - 2][0], ez = e.pts[e.pts.length - 1][1] - e.pts[e.pts.length - 2][1], el = Math.hypot(ex, ez);
    const w = opts.map(o => { const dx = o.pts[1][0] - o.pts[0][0], dz = o.pts[1][1] - o.pts[0][1], dot = (dx * ex + dz * ez) / (Math.hypot(dx, dz) * el); return dot > 0.7 ? 3 : 1; });
    let r = this.rnd() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < opts.length; i++) { r -= w[i]; if (r <= 0) return opts[i]; }
    return opts[opts.length - 1];
  }

  // curva dentro l'incrocio: Bézier dalla corsia di arrivo a quella di partenza
  makeTurn(c, nx) {
    const p0 = onEdge(c.e, c.e.s1, c.d, {}), lanes = lanesOf(nx);
    const d1 = lanes.reduce((a, b) => (Math.abs(b - c.d) < Math.abs(a - c.d) ? b : a), lanes[0]);
    const p2 = onEdge(nx, nx.s0, d1, {});
    // punto di controllo: incrocio delle due rette (se sono parallele, a metà)
    const ax = p0.tx, az = p0.tz, bx = p2.tx, bz = p2.tz, den = ax * bz - az * bx;
    let cx = (p0.x + p2.x) / 2, cz = (p0.z + p2.z) / 2;
    if (Math.abs(den) > 0.2) { const t = ((p2.x - p0.x) * bz - (p2.z - p0.z) * bx) / den; if (t > 0 && t < 40) { cx = p0.x + ax * t; cz = p0.z + az * t; } }
    // inversione in fondo alla strada: un semicerchio largo
    if (ax * bx + az * bz < -0.9) { cx = (p0.x + p2.x) / 2 + ax * 14; cz = (p0.z + p2.z) / 2 + az * 14; }
    const pts = [], len = [0];
    for (let k = 0; k <= 12; k++) {
      const t = k / 12, u = 1 - t;
      pts.push([u * u * p0.x + 2 * u * t * cx + t * t * p2.x, u * u * p0.z + 2 * u * t * cz + t * t * p2.z, p0.y + (p2.y - p0.y) * t]);
      if (k) len.push(len[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
    }
    const sharp = ax * bx + az * bz;
    c.turn = { pts, len, L: len[12], s: 0, next: nx, d1, vMax: (sharp > 0.9 ? 40 : sharp < -0.9 ? 14 : 20) * KMH };
  }

  // stato del semaforo per chi arriva lungo questo arco (0 rosso, 1 giallo, 2 verde; -1 niente semaforo)
  light(e) {
    const N = this.W.nodes[e.to];
    if (!N.signal) return -1;
    return this.W.lightState(N, e.group, this.W.clock || 0);
  }

  update(dt, phys) {
    if (!phys) return;
    const me = { x: phys.x, z: phys.z, fx: Math.cos(phys.yaw), fz: Math.sin(phys.yaw), v: phys.speed };
    // all'inizio e dopo un salto (rimesso in strada lontano): macchine sparse anche vicino a te
    const jump = this.lastMe && Math.hypot(me.x - this.lastMe.x, me.z - this.lastMe.z) > 80;
    this.lastMe = { x: me.x, z: me.z };
    if (!this.init || jump) { this.init = true; for (const c of this.cars) this.spawn(c, me, true); }
    for (const c of this.cars) {
      if (!c.e && !c.loose) { if (this.rnd() < 0.05) this.spawn(c, me, false); continue; }
      if ((c.x - me.x) ** 2 + (c.z - me.z) ** 2 > 360 * 360) { if (!this.spawn(c, me, false)) continue; }
      if (c.loose) { this.looseStep(c, dt); continue; }
      this.drive(c, dt, me);
    }
    this.place(dt);
    this.crashes();
    this.collide(phys);
  }

  drive(c, dt, me) {
    const e = c.e;
    let vT = e.speed * KMH * c.vMul;
    // tornanti: più piano dove la strada gira (si guarda 25 m avanti)
    if (!c.turn && e.pts.length > 3) {
      const a = onEdge(e, Math.min(e.L, c.s + 6), 0, this.tmp), tx0 = a.tx, tz0 = a.tz, b = onEdge(e, Math.min(e.L, c.s + 26), 0, this.tmp);
      const ang = Math.acos(Math.max(-1, Math.min(1, tx0 * b.tx + tz0 * b.tz)));
      if (ang > 0.05) vT = Math.min(vT, Math.sqrt(3.2 * 20 / ang));
    }
    if (c.turn) vT = Math.min(vT, c.turn.vMax);
    else {
      // in arrivo all'incrocio: rallenta per girare; col rosso si ferma prima delle strisce
      const toEnd = e.s1 - c.s;
      if (toEnd < 30) vT = Math.min(vT, Math.max(6 * KMH, 20 * KMH + toEnd * 0.4));
      const L = this.light(e);
      if (L >= 0 && L < 2) {
        const stop = toEnd - 4.5, brakeD = c.v * c.v / (2 * 3.5);
        if (stop > -1 && !(L === 1 && stop < brakeD * 0.6)) vT = Math.min(vT, Math.max(0, Math.sqrt(Math.max(0, 2 * 2.6 * Math.max(0, stop - 0.5)))));
      }
    }
    // chi c'è davanti (altre macchine e te): cono stretto davanti al muso
    const fx = Math.cos(c.yaw), fz = Math.sin(c.yaw);
    let gap = 1e9, lv = 0, byBot = false;
    const check = (x, z, v, bot) => {
      const dx = x - c.x, dz = z - c.z, f = dx * fx + dz * fz;
      if (f < 2 || f > 60) return;
      const l = Math.abs(-dx * fz + dz * fx);
      if (l > 2.2 + f * 0.02) return;
      if (f < gap) { gap = f; lv = v; byBot = bot; }
    };
    // (incastro all'incrocio: chi aspetta un'altra macchina da più di 4 s passa piano, senza guardarle)
    if (c.ignore > 0) c.ignore -= dt;
    else for (const o of this.cars) if (o !== c && (o.e || o.loose)) check(o.x, o.z, o.loose ? 0 : o.v, true);
    check(me.x, me.z, Math.max(0, me.v), false);
    // le parcheggiate spinte in mezzo alla strada: ci si ferma dietro
    if (this.life) for (const o of this.life.cars) if (o.loose || o.moved) check(o.x, o.z, 0, false);
    const safe = 7 + c.v * 1.1;
    if (gap < 60) vT = Math.min(vT, Math.max(0, lv + (gap - safe) * 0.45));
    if (byBot && c.v < 0.5 && gap < 12 && lv < 0.5) { c.wait += dt; if (c.wait > 4) { c.wait = 0; c.ignore = 3; } } else c.wait = 0;
    if (c.ignore > 0) vT = Math.min(vT, 15 * KMH);
    // accelera piano, frena deciso
    const acc = vT > c.v ? 2.2 : -Math.min(8, 1.5 + (c.v - vT) * 1.5);
    c.v = Math.max(0, c.v + Math.sign(vT - c.v) * Math.min(Math.abs(vT - c.v), Math.abs(acc) * dt));
    // avanzamento
    let ds = c.v * dt;
    if (c.turn) {
      const T = c.turn; T.s += ds;
      if (T.s >= T.L) { const extra = T.s - T.L; c.e = T.next; c.s = c.e.s0 + extra; c.d = T.d1; c.turn = null; c.p = {}; }
    } else {
      c.s += ds;
      if (c.s >= e.s1) { const nx = this.nextEdge(c); this.makeTurn(c, nx); c.turn.s = c.s - e.s1; }
    }
  }

  place(dt) {
    const W = this.W, sf = this.tmp2 || (this.tmp2 = {});
    for (const c of this.cars) {
      if (!c.e && !c.loose) { c.m.root.visible = false; continue; }
      if (!c.loose) {
        let x, z, y, yaw;
        if (c.turn) {
          const T = c.turn, L = T.len; let i = 0; while (i < L.length - 2 && L[i + 1] < T.s) i++;
          const a = T.pts[i], b = T.pts[i + 1], f = Math.max(0, Math.min(1, (T.s - L[i]) / Math.max(1e-6, L[i + 1] - L[i])));
          x = a[0] + (b[0] - a[0]) * f; z = a[1] + (b[1] - a[1]) * f; y = a[2] + (b[2] - a[2]) * f; yaw = Math.atan2(b[1] - a[1], b[0] - a[0]);
        } else { const p = onEdge(c.e, c.s, c.d, c.p); x = p.x; z = p.z; y = p.y; yaw = Math.atan2(p.tz, p.tx); }
        // sterzo dolce (niente scatti di direzione tra un pezzo e l'altro)
        let dy = yaw - c.yaw; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI;
        c.yaw += dy * Math.min(1, dt * 10 + (dt === 0 ? 1 : 0));
        c.x = x; c.z = z; c.y = y; void sf;
      }
      const r = c.m.root;
      r.position.set(c.x, c.y + c.spec.geom.cgHeight + 0.02, c.z);
      r.rotation.set(0, -c.yaw, 0);
      const v = c.loose ? Math.hypot(c.loose.vx, c.loose.vz) : c.v;
      c.ang -= v / c.wheelR * dt;
      for (const w of c.m.wheels) if (w.spin) w.spin.rotation.z = c.ang;
    }
  }

  // urtata: scivola, rimbalza su palazzi e pali, si ferma; poi torna sulla strada più vicina
  looseStep(c, dt) {
    const l = c.loose, W = this.W, so = this.so || (this.so = {}), sf = this.sf || (this.sf = {});
    const sp = Math.hypot(l.vx, l.vz), dec = Math.min(sp, (l.t < 0.6 ? 4 : 7.5) * dt);
    if (sp > 1e-4) { l.vx -= l.vx / sp * dec; l.vz -= l.vz / sp * dec; }
    l.w *= Math.max(0, 1 - dt * 1.2);
    c.x += l.vx * dt; c.z += l.vz * dt; c.yaw += l.w * dt; l.t += dt;
    for (const [ox, oz] of [[0, 0], [Math.cos(c.yaw) * 1.8, Math.sin(c.yaw) * 1.8], [-Math.cos(c.yaw) * 1.8, -Math.sin(c.yaw) * 1.8]]) {
      W.solidAt(c.x + ox, c.z + oz, so);
      if (so.pen > 0) { c.x += so.nx * so.pen; c.z += so.nz * so.pen; const vn = l.vx * so.nx + l.vz * so.nz; if (vn < 0) { l.vx -= so.nx * vn * 1.4; l.vz -= so.nz * vn * 1.4; l.w += vn * 0.1; } }
    }
    c.y = W.surface(c.x, c.z, sf, c.y).y;
    if (sp < 0.6 && Math.abs(l.w) < 0.2) l.still += dt; else l.still = 0;
    if (l.still > 4) {
      // sul tratto di strada più vicino, nel verso in cui guarda
      let best = null, bd = 1e9;
      for (const e of this.G.edges) {
        for (let i = 0; i < e.pts.length - 1; i++) {
          const [ax, az] = e.pts[i], [bx, bz] = e.pts[i + 1], sx = bx - ax, sz = bz - az, l2 = sx * sx + sz * sz;
          const t = Math.max(0, Math.min(1, ((c.x - ax) * sx + (c.z - az) * sz) / l2)), d = Math.hypot(c.x - ax - sx * t, c.z - az - sz * t);
          if (d > bd + 6) continue;
          const dot = (sx * Math.cos(c.yaw) + sz * Math.sin(c.yaw)) / Math.sqrt(l2);
          const sc = d + (dot < 0 ? 8 : 0);
          if (sc < bd) { bd = sc; best = { e, s: e.len[i] + Math.sqrt(l2) * t }; }
        }
      }
      if (best) {
        const e = best.e, lanes = lanesOf(e);
        c.e = e; c.s = Math.max(e.s0, Math.min(e.s1 - 0.5, best.s)); c.d = lanes[0]; c.v = 0; c.turn = null; c.p = {};
      } else c.e = null;
      c.loose = null;
    }
  }

  cull(cx, cz, far) { for (const c of this.cars) if (c.e || c.loose) c.m.root.visible = (c.x - cx) ** 2 + (c.z - cz) ** 2 < far * far; }
}
// urti come in autostrada (tra loro e con la tua vettura)
for (const k of ['vel', 'toLoose', 'crashes', 'collide']) CityTraffic.prototype[k] = Traffic.prototype[k];
