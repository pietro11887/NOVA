import { CarPhysics, bounceE } from './physics.js?v=375';
import { bestCompound, WX } from './wx.js?v=de2cc821';
import { AIDriver } from './ai.js?v=375';
import { CAR_SCALE, IZ_K } from './carModel.js?v=375';
import { SPEC, IS_F1, IS_R26 } from './vehicle.js?v=375';
import { PitStop } from './pit.js?v=375';
import { PIT, TRACK } from './trackData.js?v=375';
import { TOW_LEVELS } from './driveMode.js?v=68c3b840';
import { TEAMS } from './f1Teams.js?v=375';

// Gara contro i bot: griglia, contatti tra vetture, giri, classifica e distacchi.

// Overtake Mode (F1 2026, al posto del DRS): chi passa sul traguardo a 1 secondo o meno da chi lo
// precede ha, per tutto il giro dopo, energia elettrica in più (0,5 MJ) da usare quando vuole:
// tutta insieme o un po' alla volta. Qui: circa 7 secondi di spinta piena.
export const OT_GAP = 1.0, OT_ENERGY = 7;
export const N_BOXES = 22, GT_PLAYER_BOX = 19;     // piazzole in corsia box (11 scuderie × 2)

export const DRIVERS = [
  ['ROSSI', 0xd8231f, 0xffd21e], ['BIANCHI', 0x1b3a8a, 0xff2d55], ['VERDI', 0x0a7d3e, 0xffffff],
  ['NERI', 0x16171b, 0xff8a1c], ['GALLI', 0xffd21e, 0x1a1a1a], ['CONTI', 0x6b2fd6, 0x2ec4ea],
  ['MARINI', 0x2a6fe0, 0xffffff], ['COSTA', 0xf2f2f2, 0xd8231f], ['FERRI', 0x00a19c, 0x0e2a3a],
  ['LEONE', 0x8a1c2b, 0xc9a37a], ['MORO', 0x3a3d45, 0x9ae62e], ['SANTI', 0xff5b8a, 0x16171b],
  ['VITALE', 0x0e4d2b, 0xf5c518], ['RIVA', 0x9aa1ab, 0x1b3a8a], ['PELLE', 0xff7b1c, 0x2257b8],
  ['LOMBA', 0x14a0e0, 0x16171b], ['GRASSI', 0x6e4a33, 0xf2f2f2], ['SALA', 0xb43adf, 0xffd21e],
  ['PARISI', 0x2ee06f, 0x16171b],
  ['FONTANA', 0x8a1c3a, 0xf2f2f2], ['GRECO', 0x2a9df4, 0x16171b], ['LEONI', 0xc77a1c, 0x16171b],
  // (NASCAR: fino a 40 vetture in griglia)
  ['RICCI', 0xe03a3a, 0x16171b], ['BRUNO', 0x16309a, 0xff7a12], ['GALLO', 0xf2c200, 0x0a7d3e], ['MANCINI', 0x1a1b20, 0xe0b23a],
  ['BARBIERI', 0x22b5e8, 0xffffff], ['LOMBARDI', 0x0f8a3c, 0xffd21e], ['MORETTI', 0xe0218a, 0x16171b], ['RINALDI', 0x6a2cd8, 0xff8a1c],
  ['CARUSO', 0xff7a12, 0x1b3a8a], ['FERRARA', 0x9aa1ab, 0xd8231f], ['SERRA', 0x2ee06f, 0x1a1b20], ['FARINA', 0xd8231f, 0xf2f2f2],
  ['MARCHI', 0x14a0e0, 0xf5c518], ['VALENTI', 0x8a1c2b, 0xffffff], ['GENTILE', 0xf2f2f2, 0x16309a], ['PELLEGRINI', 0x3a3d45, 0xff5b8a],
  ['MARTINI', 0x00a19c, 0xffd21e], ['BELLINI', 0xb43adf, 0xf2f2f2],
];

// cerchi di ingombro per i contatti [x locale, raggio] (ogni categoria i suoi: gara WEC)
// contorno convesso di una vettura (coordinate della vettura: x avanti, y di lato), dal modello 3D o dalla scheda
const convexOf = pts => {
  const P = pts.map(p => [p[0], p[1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], hi = [];
  for (const p of P) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; while (hi.length >= 2 && cr(hi[hi.length - 2], hi[hi.length - 1], p) <= 0) hi.pop(); hi.push(p); }
  return lo.slice(0, -1).concat(hi.slice(0, -1));
};
const shapeOf = P => {
  const src = P.hull || (P.spec || SPEC).hull;
  if (P._shapeSrc !== src) { P._shapeSrc = src; P._shape = convexOf(P.hull ? src : src.map(([x, y]) => [x * CAR_SCALE, y * CAR_SCALE])); }
  return P._shape;
};
const WS = [[], []];
function worldShape(P, k) {
  const S = shapeOf(P), c = Math.cos(P.yaw), s = Math.sin(P.yaw), out = WS[k];
  out.length = S.length;
  for (let i = 0; i < S.length; i++) { const [x, y] = S[i]; out[i] = [P.x + c * x - s * y, P.z + s * x + c * y]; }
  return out;
}
// separazione tra due contorni convessi: se si toccano, normale (da A verso B), compenetrazione e punto di contatto
function satHit(PA, PB, A, B) {
  let best = Infinity, bnx = 0, bnz = 0;
  for (const P of [PA, PB]) for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], ex = b[0] - a[0], ez = b[1] - a[1], L = Math.hypot(ex, ez);
    if (L < 1e-6) continue;
    const nx = ez / L, nz = -ex / L;
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const q of PA) { const d = q[0] * nx + q[1] * nz; if (d < a0) a0 = d; if (d > a1) a1 = d; }
    for (const q of PB) { const d = q[0] * nx + q[1] * nz; if (d < b0) b0 = d; if (d > b1) b1 = d; }
    const ov = Math.min(a1, b1) - Math.max(a0, b0);
    if (ov <= 0) return null;
    if (ov < best) { best = ov; bnx = nx; bnz = nz; }
  }
  if ((B.x - A.x) * bnx + (B.z - A.z) * bnz < 0) { bnx = -bnx; bnz = -bnz; }
  // punto di contatto: a metà tra il punto di A più dentro B e quello di B più dentro A
  let sa = null, sb = null, da = -Infinity, db = Infinity;
  for (const q of PA) { const d = q[0] * bnx + q[1] * bnz; if (d > da) { da = d; sa = q; } }
  for (const q of PB) { const d = q[0] * bnx + q[1] * bnz; if (d < db) { db = d; sb = q; } }
  return { nx: bnx, nz: bnz, pen: best, cx: (sa[0] + sb[0]) / 2, cz: (sa[1] + sb[1]) / 2 };
}
const circlesOf = sp => sp._circ || (sp._circ = sp.circles.map(([x, rad]) => [x * CAR_SCALE, rad * CAR_SCALE]));

export class Race {
  constructor(track, line, opts) {
    this.track = track;
    this.line = line;
    this.laps = opts.laps;
    // box sempre aperti (non c'è l'obbligo di fermarsi); i bot hanno una strategia nelle gare da 8 giri
    this.pitLane = opts.pitLane || null;
    this.playerPlan = null;     // strategia del giocatore: { compound, repair } (dal menu box)
    this.cars = [];
    this.street = !!track.street;
    this.otOn = IS_F1 && !IS_R26;   // solo le Formula 1 2026 (la R26 non ha Overtake)
    this.noOT = false;          // con la safety car in pista non vale
    this.t = 0;              // secondi dalla partenza
    this.started = false;
    this.finished = false;
    // arcade: scia più forte ed effetto elastico (i bot aspettano chi è indietro e spingono se sei davanti)
    this.arcade = !!opts.arcade;
    this.towMul = this.arcade ? TOW_LEVELS[opts.tow ?? 1] : 1;
    this.rubber = this.arcade ? (opts.rubber ?? 1) : 0;
    // gara online: "roster" descrive ogni piazzola (chi sei tu, chi è l'altro giocatore, i bot);
    // le vetture "remote" sono guidate dall'altro dispositivo (qui si muovono solo con i suoi dati)
    const R = opts.roster || null;
    const total = R ? R.length : opts.bots + 1 + (opts.p2 ? 1 : 0);
    // schermo diviso: il giocatore 2 (secondo controller) parte subito dietro (o davanti, se sei ultimo)
    // gara WEC: due categorie insieme (le Hypercar davanti in griglia, le GT3 dietro), ognuna con la sua
    // fisica e la sua linea; si parte nella propria categoria
    const W = !R && opts.wec ? opts.wec : null;
    const nO = W ? Math.max(0, Math.min(total - 1, W.n)) : 0, ownCount = total - nO, ownStart = W && W.otherFirst ? nO : 0;
    const isOther = slot => !!W && (W.otherFirst ? slot < nO : slot >= ownCount);
    // rally con le regole vere: si parte uno alla volta (ordine di partenza = piazzola); il giocatore primo, in mezzo o ultimo
    this.rally = opts.rally || null;
    let playerSlot = R ? Math.max(0, R.findIndex(r => r.me)) : ownStart + Math.min(ownCount, Math.max(1, opts.startPos)) - 1;
    if (this.rally && !R) playerSlot = this.rally.order === 'first' ? 0 : this.rally.order === 'mid' ? Math.floor(total / 2) : total - 1;
    let botIdx = 0;
    const p2Slot = opts.p2 && !R ? (playerSlot + 1 < total ? playerSlot + 1 : playerSlot - 1) : -1;
    for (let slot = 0; slot < total; slot++) {
      const isPlayer = slot === playerSlot, isP2 = slot === p2Slot;
      const rr = R ? R[slot] : null, remote = !!(rr && rr.remote);
      // ordine di griglia della qualifica: bi è l'avversario (pilota e scuderia) che parte qui
      const bi = rr ? (rr.bi ?? 0) : isP2 ? 90 : !isPlayer && opts.botOrder && opts.botOrder[botIdx] != null ? opts.botOrder[botIdx] : botIdx;
      const other = isOther(slot);
      const phys = isPlayer ? opts.playerPhys : new CarPhysics(track, other ? W.spec : undefined);
      const car = {
        phys, isPlayer, slot, retired: false,
        name: isPlayer ? 'TU' : DRIVERS[bi % DRIVERS.length][0],
        color: isPlayer ? 0xff8a1c : DRIVERS[bi % DRIVERS.length][1],
        accent: isPlayer ? 0x27c3ea : DRIVERS[bi % DRIVERS.length][2],
        team: isPlayer ? opts.playerTeam || null : null,
        crossings: 0, halfway: false, finishT: null, lastLapT: null, bestLap: null, lapStart: 0,
        pass: [], sPrev: 0,
        pit: null, pitRequest: null, stops: 0, plan: [], bi,
        cls: W ? (other ? W.cls : W.mine) : null,
      };
      phys.damageMode = opts.damageMode || 'sim';
      // rally di Monte Carlo: gomme invernali o chiodate (metà dei bot l'una, metà l'altra); le tue dalle impostazioni
      if (TRACK.stage) phys.rallyTyre = isPlayer ? (opts.rallyTyre || 'neve') : (bi % 2 ? 'chiodate' : 'neve');
      phys.arcade = !!opts.arcade;
      // Formula 1: piloti e scuderie veri; le scuderie di testa sono un filo più veloci
      let strength = opts.strength;
      if (isP2) {
        const P = opts.p2; car.human2 = true; phys.human = true; car.name = P.name || 'GIOCATORE 2'; car.team = P.team || null; car.gv = P.gv || null; car.orig = !!P.gv;
        car.color = P.team ? parseInt(P.team.colors[0].slice(1), 16) : P.color ?? 0x27c3ea; car.accent = P.team ? parseInt(P.team.colors[1].slice(1), 16) : P.accent ?? 0xffffff;
      }
      if (!isPlayer && !isP2 && opts.grid && opts.grid[bi]) {
        const e = opts.grid[bi];
        car.name = e.name; car.team = e.team;
        car.color = parseInt(e.team.colors[0].slice(1), 16); car.accent = parseInt(e.team.colors[1].slice(1), 16);
        strength = Math.max(1, Math.min(140, strength + (e.team.tier - 1.5) * 4));
      }
      if (isPlayer && opts.playerTeam) car.color = parseInt(opts.playerTeam.colors[0].slice(1), 16);
      if (rr) {
        car.name = rr.name; car.color = rr.color; car.accent = rr.accent; car.team = rr.team || null; car.remote = remote; car.orig = !!rr.orig; car.gv = rr.gv || null;
        if (!isPlayer && !remote && rr.team) strength = Math.max(1, Math.min(140, opts.strength + (rr.team.tier - 1.5) * 4));
      }
      if (!isPlayer && !remote && !isP2) { car.ai = new AIDriver(phys, other ? W.line : line, strength, bi + 1); botIdx++; }
      this.cars.push(car);
    }
    this.player = this.cars[playerSlot];
    this.p2 = p2Slot >= 0 ? this.cars[p2Slot] : null;
    this.p2Cmd = { throttle: 0, brake: 1, steer: 0, autoGear: true, tc: true, abs: true };
    this.assignBoxes();
    this.placeGrid();
    // benzina per tutta la gara (circa 1,9 kg al giro) più un margine
    for (const c of this.cars) { c.phys.fuel = Math.min(110, this.laps * 1.9 + 2); c.phys.mass = c.phys.baseMass + c.phys.fuel; }
    // gomme di partenza e strategia dei bot (una sosta, due nelle gare lunghe)
    for (const c of this.cars) {
      c.phys.fitTyres(c.isPlayer ? (opts.startCompound || 'M') : bestCompound('M'));
      c.phys.inPit = false;
      // (conta la lunghezza della gara, non i giri: su un ovale da 2,3 km o in kart 8 giri sono pochi minuti)
      const dist = this.laps * this.track.length;
      if (c.ai && this.pitLane && this.laps >= 8 && dist > 25000) {
        const stops = this.laps >= 20 && dist > 60000 ? 2 : 1;
        for (let k = 1; k <= stops; k++) {
          const lap = Math.round(this.laps * k / (stops + 1) + (Math.random() - 0.5) * this.laps * 0.2);
          c.plan.push(Math.max(2, Math.min(this.laps - 1, lap)));
        }
      }
    }
  }

  // box di ogni vettura: in F1 due box affiancati per scuderia (nell'ordine delle squadre), come nella corsia vera;
  // in GT un box per pilota (i colori del box sono quelli della sua vettura), il tuo è il "NOVA RACING"
  assignBoxes() {
    const used = {};
    for (const c of this.cars) {
      if (c.team) {
        const t = Math.max(0, TEAMS.findIndex(x => x.id === c.team.id));
        const k = used[t] = (used[t] ?? -1) + 1;
        c.box = t * 2 + Math.min(1, k);
      } else c.box = c.isPlayer ? GT_PLAYER_BOX : c.remote && !c.ai ? GT_PLAYER_BOX + 1 : (c.bi ?? c.slot) % GT_PLAYER_BOX;
    }
  }

  // griglia dopo il traguardo (il rettilineo prima è troppo corto): pole più avanti
  placeGrid() {
    const n = this.track.count, st = this.track.step;
    // rally: tutti in coda prima della linea di partenza, a 9 m l'uno dall'altro; si parte uno ogni "interval" secondi
    // prova speciale: dietro la partenza c'è poca strada vera (poi la rampa del ritorno nascosto, sottoterra):
    // coda e griglia si stringono per starci tutte
    const S = this.track.samples, realBack = () => {
      const i0 = Math.round(TRACK.grid.pole / st) % n; let k = 0;
      while (k < n / 4 && !S[(i0 - k - 1 + n) % n].hidden && S[(i0 - k - 1 + n) % n].hw > 2) k++;
      return Math.max(20, k * st - 12);
    };
    if (this.rally) {
      const G = TRACK.grid, I = this.rally.interval, room = realBack(), gap = Math.max(5.4, Math.min(9, room / (this.cars.length + 0.5)));
      for (const c of this.cars) {
        const s = G.pole - 4 - gap * (c.slot + 1);
        const i = Math.round(((s % this.track.length) + this.track.length) % this.track.length / st) % n;
        c.phys.reset(i, 0); c.sPrev = c.phys.prCG.s; c.pass = [];
        c.waiting = true; c.startT = c.slot * I;
      }
      return;
    }
    for (const c of this.cars) {
      const G = TRACK.grid;
      // (prova speciale: due per fila, file strette, per stare tutti sulla strada vera prima della partenza)
      const s = TRACK.stage ? G.pole - Math.floor(c.slot / 2) * Math.max(5.5, Math.min(7, realBack() / Math.ceil(this.cars.length / 2))) : G.pole - c.slot * G.gap;   // piazzole in fila (vetture grandi)
      const i = Math.round(s / st) % n;
      c.phys.reset(i, c.slot % 2 === 0 ? G.lat : -G.lat);
      c.sPrev = c.phys.prCG.s;
      c.pass = [];
      // griglie lunghe (NASCAR, 40 vetture): chi parte dietro il traguardo non ha ancora cominciato il giro
      if (s < 0) { c.crossings = -1; c.halfway = true; }
    }
  }

  progress(c) { return c.crossings * this.track.length + c.phys.prCG.s; }

  // effetto elastico: più potenza e aderenza ai bot dietro di te, meno a quelli davanti
  rubberBand(c) {
    const gap = this.progress(c) - this.progress(this.player);       // > 0: il bot è davanti
    const f = Math.max(-1, Math.min(1, -gap / 250));
    // (mai più cavalli della tua vettura: l'elastico può solo rallentare chi è davanti)
    c.phys.powerScale = c.ai.skill.power * Math.min(1, 1 + 0.05 * this.rubber * f);
    c.phys.gripScale = c.ai.skill.grip * (1 + 0.025 * this.rubber * f);
  }

  // un passo di simulazione per tutte le vetture (il giocatore riceve i propri comandi)
  // scia e aria sporca: chi segue da vicino ha meno resistenza ma anche meno carico
  slipstream() {
    const L = this.track.length;
    for (const c of this.cars) {
      const p = c.phys;
      let best = 1e9, bestDirty = 1e9;
      for (const o of this.cars) {
        if (o === c || o.gone || o.pit || o.phys.inPit) continue;
        let g = o.phys.prCG.s - p.prCG.s;
        if (g < -L / 2) g += L; else if (g > L / 2) g -= L;
        if (g <= 3) continue;
        const lat = Math.abs(o.phys.prCG.d - p.prCG.d);
        // la scia è più larga dell'aria sporca: uscendo per sorpassare se ne sente ancora un po',
        // mentre il carico si perde solo stando proprio dietro
        if (lat < (this.street ? 2.2 : 2.8) && g < best) best = g + Math.max(0, lat - 2.2) * 25;
        if (lat < 2.2 && g < bestDirty) bestDirty = g;
      }
      const reach = 60 * Math.sqrt(this.towMul);          // arcade: la scia si sente da più lontano
      const tow = best < reach ? 1 - best / reach : 0;
      p.dragMul = Math.max(0.35, 1 - 0.38 * this.towMul * tow);
      const dirty = (p.spec || SPEC).dirtyAir * (this.arcade ? 0.4 : 1);
      // aria sporca: entro ~30 m dietro un'altra vettura si perde carico, soprattutto davanti (sottosterzo in curva)
      const dk = bestDirty < 30 ? 1 - bestDirty / 30 : 0;
      p.downMul = 1 - dirty * dk * 0.7;
      p.downMulF = 1 - dirty * dk * 0.6;
      // aria calda dei radiatori di chi sta davanti: entro ~40 m il motore raffredda meno
      p.hotAir = bestDirty < 40 ? 1 - bestDirty / 40 : 0;
      c.tow = tow;
    }
  }

  step(dt, playerCmd, running) {
    if (running) this.t += dt;
    if (running) this.slipstream();
    for (const c of this.cars) {
      if (c.gone) continue;
      // rally: in coda alla partenza finché non è il suo turno; poi sulla linea e via (il cronometro è suo)
      if (c.waiting) {
        if (!running || this.t < c.startT) continue;
        const n = this.track.count, i0 = Math.round(TRACK.grid.pole / this.track.step) % n;
        c.waiting = false; c.phys.reset(i0, 0, true); c.sPrev = c.phys.prCG.s; c.lapStart = c.startT;
        if (c.ai) { c.ai.stuck = 0; c.ai.lane = c.ai.laneTarget = 0; }
        if (this.onEvent) this.onEvent(c, 'stageStart');
      }
      // rally: dopo l'arrivo si va allo stop e poi si esce di scena (parco chiuso)
      if (this.rally && c.finishT != null && !c.isPlayer && this.t - c.finishT > 12) { c.gone = true; continue; }
      // in corsia box la vettura segue il percorso (niente fisica)
      if (c.pit) {
        if (!running) continue;
        const wasService = c.pit.phase === 'service';
        const out = c.pit.step(dt);
        if (wasService && c.pit.phase !== 'service' && this.onEvent) this.onEvent(c, 'serviced', c.pit);
        if (out) { c.stops++; if (this.onEvent) this.onEvent(c, 'pitOut', c.pit); c.pit = null; }
        continue;
      }
      if (c.remote) continue;          // posizione già impostata dai dati dell'altro dispositivo
      if (running && this.pitLane) this.pitLogic(c);
      if (c.pit) continue;
      if (c.isPlayer) {
        c.phys.step(dt, playerCmd);
      } else if (c.human2) {
        c.phys.step(dt, running && !c.retired ? this.p2Cmd : { throttle: 0, brake: 1, steer: 0, autoGear: true, tc: true, abs: true });
        this.p2Cmd.shiftUp = this.p2Cmd.shiftDown = false;     // (le cambiate valgono una volta sola)
        if (!c.retired && c.finishT == null && (c.phys.isWrecked() || c.phys.medicalOut)) { c.retired = true; c.retireT = this.t; c.retireWhy = 'INCIDENTE'; if (this.onEvent) this.onEvent(c, 'retired'); }
      } else {
        if (this.rubber && running && !c.retired) this.rubberBand(c);
        const cmd = running && !c.retired ? c.ai.drive(dt, this.cars, this.t) : { throttle: 0, brake: c.retired ? 0.6 : 1, steer: 0, autoGear: true, tc: true, abs: true };
        if (cmd.needRescue && !c.retired) { c.phys.reset(c.phys.prCG.i, 0, true); c.ai.stuck = 0; c.ai.lane = c.ai.laneTarget = 0; }
        c.phys.step(dt, cmd);
        const d = c.phys.damage;
        // guasti meccanici rari (circa 1 ogni 400 giri-vettura in modalità simulazione)
        if (running && !c.retired && !d.failure && c.phys.damageMode === 'sim' && Math.random() < dt / (55 * 400)) {
          d.failure = Math.random() < 0.6 ? 'engine' : 'gearbox';
          if (this.onEvent) this.onEvent(c, d.failure);
        }
        if (d.failure === 'gearbox' && !c.failT) c.failT = this.t;
        const limping = d.failure === 'gearbox' && this.t - c.failT > 25;
        // foratura: senza box il bot arranca per un po' e poi si ferma
        if (d.punctured.some(Boolean) && !c.punctT) c.punctT = this.t;
        // (con i box il bot rientra piano a cambiare la gomma)
        const flat = !this.pitLane && c.punctT && this.t - c.punctT > 30;
        if (!c.retired && c.finishT == null && (c.phys.isWrecked() || limping || flat || c.phys.medicalOut)) {
          c.retired = true; c.retireT = this.t;
          c.retireWhy = c.phys.medicalOut && !c.phys.isWrecked() ? 'INCIDENTE · CENTRO MEDICO' : d.failure === 'engine' ? 'MOTORE' : d.failure === 'gearbox' ? 'CAMBIO' : flat ? 'FORATURA' : 'INCIDENTE';
          if (this.onEvent) this.onEvent(c, 'retired');
        }
        // la vettura ritirata resta dov'è: fuori pista la portano via dopo un po', sulla
        // carreggiata è un ostacolo (arriva la safety car e la rimuovono i commissari)
        if (c.retired && !c.gone) {
          const offTrack = Math.abs(c.phys.prCG.d) > 10;
          if ((offTrack && this.t - c.retireT > 20) || this.t - c.retireT > 60) c.gone = true;
        }
      }
    }
    this.collideCars();
    if (running) for (const c of this.cars) if (!c.gone && !c.waiting) { if (c.remote) this.passLog(c); else this.lapLogic(c, dt); }
    if (running && this.otOn) this.overtakeMode(dt);
  }

  // Overtake Mode: i bot lo usano sul dritto quando sono vicini a chi sta davanti; il giocatore col tasto
  overtakeMode(dt) {
    // Boost dei bot: in attacco sul dritto, in difesa con uno vicino dietro, o per non sprecare la carica piena
    for (const c of this.cars) {
      if (!c.ai || !c.phys.hasErs) continue;
      const p = c.phys, ai = c.ai, n = this.track.count;
      const straight = ai.profile[(p.prCG.i + 40) % n] > p.speed + 4 && ai.profile[(p.prCG.i + 15) % n] > p.speed;
      const attack = (ai.blockGap ?? 999) < 45;
      // difesa: chiunque arrivi da dietro o di fianco (anche su un'altra traiettoria), non solo chi è in scia
      let defend = ai.chaserNear;
      if (!defend) for (const o of this.cars) {
        if (o === c || o.gone || o.phys.inPit) continue;
        let g = this.progress(o) - this.progress(c);
        if (g > -35 && g < 6 && o.phys.speed > p.speed - 3) { defend = true; break; }
      }
      // partenza: Boost fino alla prima staccata, come fanno tutti
      const start = this.t < 25 && !ai.startDone;
      const want = straight && p.speed > 15 && !this.noOT && (start ? p.battery > 0.05 : attack ? p.battery > 0.05 : defend ? p.battery > 0.15 : p.battery > 0.85);
      p.deploy = want;
    }
    for (const c of this.cars) {
      const o = c.ot, p = c.phys;
      if (!o || o.energy <= 0 || c.pit || c.retired || this.noOT) { p.otBoost = 0; if (o) o.active = false; continue; }
      if (c.ai) o.active = !!p.deploy;                 // il bot usa l'Overtake insieme al Boost
      else o.active = !!p.deploy;                       // il giocatore: un solo tasto (Boost + Overtake)
      p.otBoost = o.active && p.throttleOut > 0.5 ? 1 : 0;
      if (p.otBoost) o.energy = Math.max(0, o.energy - dt);
      if (o.energy <= 0) o.active = false;
    }
  }

  // decide e gestisce l'ingresso ai box
  pitLogic(c) {
    const L = this.track.length, s = c.phys.prCG.s, ss = s > L / 2 ? s - L : s;
    const sp = c.pitPrev ?? ss;
    c.pitPrev = ss;
    const lapNow = c.crossings + 1, left = this.laps - c.crossings;
    if (!c.isPlayer && !c.retired && !c.pitRequest && c.finishT == null && left >= 1) {
      const d = c.phys.damage;
      const flat = d.punctured.some(Boolean) || d.puncture.some(x => x > 0.12);   // anche foratura lenta: la squadra vede la pressione scendere
      // si rientra per i danni solo se mancano abbastanza giri per recuperare il tempo perso
      const hurt = flat || (left >= 3 && (d.fwL + d.fwR > 0.8 || d.rw > 0.5 || Math.max(...d.susp) > 0.5));
      const planned = left >= 2 && c.plan.length && lapNow >= c.plan[0];
      const worn = left >= 3 && c.phys.wheels.some(w => w.wear > 0.8);
      // meteo che cambia: ogni squadra ha il suo coraggio (chi rientra subito, chi aspetta un giro in più sulle slick)
      if (c.wxT == null) c.wxT = 0.2 + Math.random() * 0.28;
      const cmp = c.phys.compound, onWet = cmp === 'I' || cmp === 'W', wx = WX.wet;
      const wxPit = WX.change && (left >= 1) && (
        (!onWet && wx > c.wxT) ||                               // slick sul bagnato: si va a montare le intermedie
        (cmp === 'I' && wx > 0.8 + c.wxT * 0.3 && left >= 3) ||  // diluvio: da bagnato
        (cmp === 'W' && wx < 0.5 - c.wxT * 0.5 && left >= 3) ||  // ha smesso: le intermedie bastano
        (onWet && wx < 0.12 + c.wxT * 0.2 && left >= 2));        // pista asciutta: di nuovo slick
      if (planned || hurt || worn || wxPit) {
        const rem = this.laps - lapNow;
        const dryC = rem >= 12 ? 'H' : rem >= 5 ? 'M' : 'S';
        c.pitRequest = { compound: WX.change ? (wx > c.wxT * 0.8 ? (wx > 0.8 ? 'W' : 'I') : wx > 0.18 && onWet ? cmp : dryC) : bestCompound(dryC), repair: hurt || d.fwL + d.fwR > 0.2 };
        if (wxPit && c.pitRequest.compound === cmp && !hurt && !worn && !planned) c.pitRequest = null;
        if (planned) c.plan.shift();
      }
    }
    if (c.ai) c.ai.pitting = !!c.pitRequest;
    // si entra passando dall'imbocco della corsia (lato destro della pista)
    const crossing = sp < PIT.entry && ss >= PIT.entry && ss - sp < 20;
    // il giocatore entra quando vuole: basta passare dall'imbocco tenendo la destra.
    // Gomme e riparazione le sceglie mentre la vettura va da sola verso la piazzola.
    const hwHere = this.track.samples[c.phys.prCG.i].hw, dSide = c.phys.prCG.d * PIT.side;   // >0 = verso i box
    // Con il box chiamato (come in F1 25) basta passare dall'imbocco: la vettura entra da sola.
    // Senza chiamata al box non basta allargare: bisogna proprio infilarsi nella corsia (uscire dal bordo pista verso i box)
    if (c.isPlayer && ss >= PIT.entry && ss < PIT.armTo && ss - sp < 20 && dSide > hwHere * 0.3) c.pitArm = true;
    if (c.pitArm && (ss < PIT.entry - 5 || ss > PIT.armTo || dSide < hwHere * 0.1)) c.pitArm = false;
    const intoLane = c.pitArm && dSide > hwHere + 1.6;
    if (c.isPlayer && !c.retired && c.finishT == null && ((crossing && c.boxCall && dSide > -hwHere * 0.6) || intoLane)) {
      c.pitArm = false;
      const P = this.playerPlan;
      c.pitRequest = { compound: P ? P.compound : c.phys.compound, repair: P ? !!P.repair : false };
      c.boxCall = false;
    }
    if (c.pitRequest && !c.retired && c.finishT == null && (crossing || c.isPlayer) && dSide > -hwHere * (c.isPlayer ? 0.6 : 0.2)) {
      c.pit = new PitStop(this.pitLane, c, c.pitRequest);
      c.pitRequest = null;
      if (c.ai) c.ai.pitting = false;
      if (this.onEvent) this.onEvent(c, 'pitIn', c.pit);
    }
  }

  lapLogic(c, dt) {
    const L = this.track.length, s = c.phys.prCG.s, sp = c.sPrev;
    if (s > L * 0.4 && s < L * 0.6) c.halfway = true;
    if (sp > L - 80 && s < 80 && c.halfway && c.finishT == null) {
      const f = (L - sp) / ((L - sp) + s);
      const tc = this.t - dt + dt * f;
      if (c.crossings > 0) {
        const lap = tc - c.lapStart;
        c.lastLapT = lap;
        // (giro cancellato dai commissari per i limiti della pista: non vale come giro veloce)
        if (!c.lapDel && (c.bestLap == null || lap < c.bestLap)) c.bestLap = lap;
        c.lapDel = false;
      }
      c.lapStart = tc;
      c.crossings++;
      c.halfway = false;
      // rilevamento dell'Overtake Mode sul traguardo: vale per il giro che comincia
      if (this.otOn) {
        c.ot = null;
        if (!this.noOT && c.crossings >= 1 && c.crossings < this.laps) {
          const st = this.standings(), k = st.indexOf(c), ahead = k > 0 ? st[k - 1] : null;
          if (ahead && !ahead.retired && ahead.finishT == null) {
            const b = Math.floor(this.progress(c) / 10), ta = ahead.pass[b];
            if (ta != null && tc - ta <= OT_GAP) { c.ot = { energy: OT_ENERGY, active: false, lap: c.crossings }; if (this.onEvent) this.onEvent(c, 'ot'); }
          }
        }
      }
      if (c.crossings >= this.laps) c.finishT = tc + Math.max(0, (c.penalty || 0) - (c.penServed || 0));   // penalità non scontate ai box
    }
    // tempi di passaggio ogni 10 m (per i distacchi)
    if (c.finishT == null) {
      const b = Math.floor((c.crossings * L + s) / 10);
      if (b >= 0) while (c.pass.length <= b) c.pass.push(this.t);
    }
    c.sPrev = s;
  }

  // vetture remote: giri e arrivo arrivano dall'altro dispositivo; qui solo i passaggi (per i distacchi)
  passLog(c) {
    const L = this.track.length, s = c.phys.prCG.s;
    if (c.finishT == null) { const b = Math.floor((c.crossings * L + s) / 10); if (b >= 0) while (c.pass.length <= b) c.pass.push(this.t); }
    c.sPrev = s;
  }

  collideCars() {
    const cars = this.cars;
    for (let a = 0; a < cars.length; a++) for (let b = a + 1; b < cars.length; b++) {
      if (cars[a].gone || cars[b].gone || cars[a].pit || cars[b].pit || cars[a].phys.inPit || cars[b].phys.inPit || cars[a].waiting || cars[b].waiting) continue;
      const A = cars[a].phys, B = cars[b].phys;
      // moto a terra: scivola via, non travolge chi passa
      if (A.crashT > 0 || B.crashT > 0) continue;
      const dx = B.x - A.x, dz = B.z - A.z;
      if (dx * dx + dz * dz > 81 || Math.abs(A.y - B.y) > 2) continue;
      // due tratti di pista vicini ma separati da un muro (Baku, Monaco, curve a gomito): vetture lontane lungo
      // il circuito non si possono toccare, anche se in linea d'aria sono a pochi metri
      { const Lt = this.track.length; let ds = Math.abs(A.prCG.s - B.prCG.s); ds = Math.min(ds, Lt - ds); if (ds > 25) continue; }
      // contatto tra le forme vere delle due vetture (contorni presi dal modello 3D): asse di separazione,
      // compenetrazione e punto di contatto esatto (prima: tre cerchi per vettura)
      const PA = worldShape(A, 0), PB = worldShape(B, 1);
      const hit = satHit(PA, PB, A, B);
      if (!hit) continue;
      const { nx, nz, pen, cx, cz } = hit;
      const ax = (cx - A.x) * Math.cos(A.yaw) + (cz - A.z) * Math.sin(A.yaw), bx = (cx - B.x) * Math.cos(B.yaw) + (cz - B.z) * Math.sin(B.yaw);
      const rax = cx - A.x, raz = cz - A.z, rbx = cx - B.x, rbz = cz - B.z;
      const vax = A.vx - A.yawRate * raz, vaz = A.vz + A.yawRate * rax;
      const vbx = B.vx - B.yawRate * rbz, vbz = B.vz + B.yawRate * rbx;
      const vn = (vbx - vax) * nx + (vbz - vaz) * nz;
      // separazione morbida (niente "scatti" di posizione)
      const corr = Math.min(pen, 0.02 + pen * 0.4) / 2;
      A.x -= nx * corr; A.z -= nz * corr; B.x += nx * corr; B.z += nz * corr;
      if (vn >= 0) continue;
      const impact = -vn;
      // gara online: contatto tra la mia vettura e quella di un altro giocatore. Ognuno vede l'altro
      // con un po' di ritardo, quindi l'urto lo si manda anche a lui: ognuno prende il colpo più forte
      // tra quello visto da lui e quello visto dall'altro (niente "mi ha centrato" / "ti ho solo sfiorato")
      const net = this.online && ((cars[a].isPlayer && cars[b].remote && !cars[b].ai) ? 1 : (cars[b].isPlayer && cars[a].remote && !cars[a].ai) ? -1 : 0);
      const pre = net ? { vx: (net > 0 ? A : B).vx, vz: (net > 0 ? A : B).vz, w: (net > 0 ? A : B).yawRate, ox: (net > 0 ? B : A).vx, oz: (net > 0 ? B : A).vz, ow: (net > 0 ? B : A).yawRate } : null;
      // inerzia d'imbardata coerente con le dimensioni (scalate) della vettura;
      // nei tocchi leggeri pneumatici e sospensioni assorbono quasi tutta la rotazione
      const soft = Math.min(1, Math.max(0.25, (impact - 1.5) / 6));
      // (moto: il contatto spinge di lato più che far girare: la moto è leggera e corta)
      const IzA = A.Iz * IZ_K / soft * (A.spec && A.spec.moto ? 8 : 1), IzB = B.Iz * IZ_K / soft * (B.spec && B.spec.moto ? 8 : 1);
      const ran = rax * nz - raz * nx, rbn = rbx * nz - rbz * nx;
      const e = Math.min(0.75, bounceE(impact, (vbx - vax) * -nz + (vbz - vaz) * nx) * 1.05);        // tra due vetture: carrozzerie e gomme, si rimbalza via (vedi physics.js)
      const j = -(1 + e) * vn / (1 / A.mass + 1 / B.mass + ran * ran / IzA + rbn * rbn / IzB);
      A.vx -= j * nx / A.mass; A.vz -= j * nz / A.mass; A.yawRate -= j * ran / IzA;
      B.vx += j * nx / B.mass; B.vz += j * nz / B.mass; B.yawRate += j * rbn / IzB;
      // sfregamento tra le carrozzerie (attrito limitato)
      const tx = -nz, tz = nx;
      const vt = ((B.vx - B.yawRate * rbz) - (A.vx - A.yawRate * raz)) * tx + ((B.vz + B.yawRate * rbx) - (A.vz + A.yawRate * rax)) * tz;
      const rat = rax * tz - raz * tx, rbt = rbx * tz - rbz * tx;
      let jt = -vt / (1 / A.mass + 1 / B.mass + rat * rat / IzA + rbt * rbt / IzB);
      const maxJt = 0.15 * j;
      jt = Math.max(-maxJt, Math.min(maxJt, jt));
      A.vx -= jt * tx / A.mass; A.vz -= jt * tz / A.mass; A.yawRate -= jt * rat / IzA;
      B.vx += jt * tx / B.mass; B.vz += jt * tz / B.mass; B.yawRate += jt * rbt / IzB;
      const partOf = (P, lx, cxw, czw) => {
        const side = -(cxw - P.x) * Math.sin(P.yaw) + (czw - P.z) * Math.cos(P.yaw); // >0 destra
        if (lx > 1) return side > 0.3 ? 'fwR' : side < -0.3 ? 'fwL' : 'nose';
        if (lx < -1) return side > 0.3 ? 'wRR' : side < -0.3 ? 'wRL' : 'rw';
        return side > 0 ? 'sideR' : 'sideL';
      };
      if (pre) {
        const me = net > 0 ? A : B, ot = net > 0 ? B : A, other = net > 0 ? cars[b] : cars[a];
        const log = this.netHits || (this.netHits = {}), L = log[other.slot];
        const dv = Math.hypot(me.vx - pre.vx, me.vz - pre.vz);
        // l'altro ha già mandato un urto più forte per questo contatto: quello è già stato preso
        if (L && this.t - L.t < 0.3 && L.dv >= dv) { me.vx = pre.vx; me.vz = pre.vz; me.yawRate = pre.w; }
        else log[other.slot] = { t: this.t, dv };
        // urto subito dalla sua vettura, come lo vedo io
        if (this.onNetHit) this.onNetHit({ k: 'hit', to: other.slot, from: (net > 0 ? cars[a] : cars[b]).slot, vx: +(ot.vx - pre.ox).toFixed(2), vz: +(ot.vz - pre.oz).toFixed(2), w: +(ot.yawRate - pre.ow).toFixed(3), imp: +impact.toFixed(2), part: partOf(ot, net > 0 ? bx : ax, cx, cz), x: +cx.toFixed(2), z: +cz.toFixed(2) });
      }
      // monoposto: ruota contro ruota. Se la ruota anteriore di una tocca la posteriore dell'altra, la gomma che
      // gira fa da rampa e la vettura dietro decolla (come negli incidenti veri di Formula 1)
      if (impact > 4 && A.spec && B.spec && A.spec.open && B.spec.open && !A.tumble && !B.tumble) {
        // ruota anteriore di una in linea con la ruota posteriore dell'altra (stessa fila, sfasate di meno di mezza gomma
        // di lato) e subito davanti a lei: al contatto la ruota dietro "sale" su quella davanti
        const wpos = P => { const c = Math.cos(P.yaw), s = Math.sin(P.yaw); return P.wheels.map(w => [P.x + c * w.x - s * w.y, P.z + s * w.x + c * w.y]); };
        const WA = wpos(A), WB = wpos(B);
        let ia = -1, ib = -1, bd = Infinity;
        for (const [L, WL, WO, swap] of [[A, WA, WB, false], [B, WB, WA, true]]) {
          const c = Math.cos(L.yaw), s = Math.sin(L.yaw);
          for (const fi of [0, 1]) for (const ri of [2, 3]) {
            const ex = WO[ri][0] - WL[fi][0], ez = WO[ri][1] - WL[fi][1];
            const dx = ex * c + ez * s, dy = -ex * s + ez * c;
            if (Math.abs(dy) < 0.55 && dx > -0.25 && dx < 1.4 && dx < bd) { bd = dx; ia = swap ? ri : fi; ib = swap ? fi : ri; }
          }
        }
        if (ia >= 0) {
          const L = ia < 2 ? A : B, iw = ia < 2 ? ia : ib, k = Math.min(1, (impact - 4) / 14);
          L.vy += 2.5 + 8 * k; L.pitchRate += 1.5 + 3.5 * k; L.rollRate += (iw % 2 === 0 ? 1 : -1) * (0.8 + 3 * k);
        }
      }
      A.applyContactDamage(partOf(A, ax, cx, cz), impact);
      B.applyContactDamage(partOf(B, bx, cx, cz), impact);
      // G per ciascuna vettura: la più leggera ne prende di più (colpo di ~70 ms)
      const gA = Math.abs(j) / A.mass / 0.07 / 9.81, gB = Math.abs(j) / B.mass / 0.07 / 9.81;
      A.noteG && A.noteG(gA); B.noteG && B.noteG(gB);
      const info = { impact, part: 'car', x: cx, z: cz, y: (A.y + B.y) / 2 - 0.2, nx, nz, scrape: Math.abs(vt) };
      for (const fn of A.listeners.impact) fn({ ...info, nx: -nx, nz: -nz, g: gA });
      for (const fn of B.listeners.impact) fn({ ...info, g: gB });
      // per i commissari: chi ha toccato chi e con quale parte (ax/bx: cerchio anteriore > 0, posteriore < 0)
      if (this.onContact) this.onContact(cars[a], cars[b], impact, ax, bx);
    }
  }

  // gara online: urto visto dall'altro giocatore sulla mia vettura. Se io ne ho già preso uno più forte
  // (nello stesso contatto) non si fa niente, altrimenti si aggiunge la parte che manca
  netHit(m) {
    const me = this.player;
    if (!me || me.slot !== m.to || me.gone || me.phys.inPit) return;
    const dv = Math.hypot(m.vx, m.vz);
    if (!(dv > 0.05) || dv > 40) return;
    const log = this.netHits || (this.netHits = {}), L = log[m.from];
    let k = 1;
    if (L && this.t - L.t < 0.3) { if (L.dv >= dv) return; k = 1 - L.dv / dv; }
    log[m.from] = { t: this.t, dv };
    const p = me.phys;
    p.vx += m.vx * k; p.vz += m.vz * k; p.yawRate += Math.max(-3, Math.min(3, m.w || 0)) * k;
    if (k > 0.3) {
      p.applyContactDamage(m.part || 'sideL', (m.imp || dv) * k);
      for (const fn of p.listeners.impact) fn({ impact: (m.imp || dv) * k, part: 'car', x: m.x ?? p.x, z: m.z ?? p.z, y: p.y - 0.2, nx: m.vx / dv, nz: m.vz / dv, scrape: 0 });
    }
  }

  // classifica: arrivati per tempo, poi per distanza percorsa
  // rally: tempo impiegato da chi è partito (dal suo via)
  elapsed(c) { return (c.finishT ?? this.t) - (c.startT || 0); }
  standings() {
    if (this.rally) return this.cars.slice().sort((a, b) => {
      if (a.finishT != null && b.finishT != null) return this.elapsed(a) - this.elapsed(b);
      if (a.finishT != null) return -1;
      if (b.finishT != null) return 1;
      if (a.retired !== b.retired) return a.retired ? 1 : -1;
      if (!!a.waiting !== !!b.waiting) return a.waiting ? 1 : -1;
      if (a.waiting) return a.slot - b.slot;
      return this.progress(b) - this.progress(a);
    });
    return this.cars.slice().sort((a, b) => {
      if (!!a.dsq !== !!b.dsq) return a.dsq ? 1 : -1;       // squalificati in fondo
      if (a.finishT != null && b.finishT != null) return a.finishT - b.finishT;
      if (a.finishT != null) return -1;
      if (b.finishT != null) return 1;
      if (a.retired !== b.retired) return a.retired ? 1 : -1;
      return this.progress(b) - this.progress(a);
    });
  }

  // distacco (s) di "behind" da "ahead", misurato al punto in cui si trova ora "behind"
  gap(ahead, behind) {
    const b = Math.floor(this.progress(behind) / 10);
    const t = ahead.pass[b];
    if (t == null) return null;
    // rally: confronto dei tempi impiegati fino a quel punto (ognuno dal suo via)
    if (this.rally) return ((behind.finishT ?? this.t) - (behind.startT || 0)) - (t - (ahead.startT || 0));
    return (behind.finishT ?? this.t) - t;
  }
}
