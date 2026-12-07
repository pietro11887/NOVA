import * as THREE from 'three';
import { GEOM } from './carModel.js?v=335';
import { PIT } from './trackData.js?v=335';
import { SPECS } from './vehicle.js?v=335';

// Safety car come nel regolamento sportivo FIA di F1 (2026, articolo B5.13):
// - "SAFETY CAR DEPLOYED": esce dalla corsia box con le luci arancioni accese, DOVUNQUE sia il leader.
//   Tutti rallentano e devono restare più lenti di un tempo minimo (il "delta") finché non arrivano in fila.
// - Se esce davanti a vetture che non sono il leader, la luce VERDE dice a quelle vetture (tra lei e il leader)
//   di superarla: fanno il giro e si mettono in coda. Il leader deve arrivare subito dietro la safety car.
// - In fila: al massimo 10 lunghezze tra una vettura e l'altra (e tra il leader e la safety car). Niente sorpassi.
// - Ai box si può entrare (cambio gomme): conviene, si perde poco tempo.
// - Pista pulita: "LAPPED CARS MAY NOW OVERTAKE": i doppiati superano tutti e la safety car (luce verde) e si
//   rimettono in coda; la safety car rientra alla fine del giro dopo.
// - "SAFETY CAR IN THIS LAP": luci arancioni spente; il leader detta il ritmo e può staccarsi dalla safety car,
//   ma senza accelerare o frenare di colpo. La safety car entra in corsia box; si può superare solo dopo
//   aver passato la linea del traguardo (bandiera verde).
// - Se è ancora in pista all'ultimo giro: rientra e la gara finisce senza sorpassi (bandiera a scacchi in fila).

const WEIGHT = { wheel: 2, wing: 1.5, splitter: 1, end: 0.35, part: 0.5 };
export const CAR_LEN = 5.6;            // una "lunghezza" (vettura di F1)

export class SafetyCar {
  constructor({ race, track, line, debris, scene, model }) {
    this.race = race; this.track = track; this.line = line; this.debris = debris; this.scene = scene;
    this.phase = 'off';           // off | out (luci arancioni) | in (rientra in questo giro, luci spente) | restart (in corsia box, si aspetta la linea)
    this.light = 'off';           // off | orange | green
    this.D = 0; this.v = 0; this.t = 0;
    this.checkT = 0; this.cleanT = 0; this.clock = 0;
    this.wave = new Set();        // vetture da far passare (tra la safety car e il leader)
    this.lapped = null;           // doppiati che devono sdoppiarsi (dopo "LAPPED CARS MAY NOW OVERTAKE")
    this.onEvent = null;
    this.setModel(model);
  }

  // vettura della safety car: luci della barra sul tetto (materiale "SC_LIGHT" del modello vero, se no una barra disegnata)
  setModel(model) {
    if (this.model) this.scene.remove(this.model.root);
    this.model = model || null; this.lightMats = [];
    if (!model) return;
    model.root.visible = this.phase === 'out' || this.phase === 'in';
    this.scene.add(model.root);
    model.root.traverse(o => { if (o.isMesh && o.material && o.material.name === 'SC_LIGHT') { o.material = o.material.clone(); o.material.emissive = new THREE.Color(0xff7a00); this.lightMats.push(o.material); } });
    this.greenMats = [];
    if (model.kind === 'amgsc') {
      // barra luci FIA sul tetto: arancioni alle estremità, verdi al centro (quelle del modello sono sotto l'alettone)
      const bar = new THREE.Group(); bar.position.set(-0.16, 0.705, 0);
      bar.add(new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.045, 1.02), new THREE.MeshStandardMaterial({ color: 0x0b0b0d, roughness: 0.4, metalness: 0.3 })));
      const led = (z, green) => {
        const m = new THREE.MeshStandardMaterial({ color: green ? 0x0a3a14 : 0x3a1800, emissive: green ? 0x18ff4a : 0xff7a00, emissiveIntensity: 0, roughness: 0.2 });
        const b = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, green ? 0.16 : 0.24), m); b.position.set(0, 0.012, z); bar.add(b);
        (green ? this.greenMats : this.lightMats).push(m);
      };
      led(-0.37, false); led(0.37, false); led(-0.1, true); led(0.1, true);
      model.body.add(bar);
    } else if (!this.lightMats.length) {
      const mat = new THREE.MeshStandardMaterial({ color: 0x331a00, emissive: 0xff8a00, emissiveIntensity: 0 });
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.12, 1.3), mat);
      bar.position.set(-0.45, 0.875, 0);
      model.body.add(bar);
      this.lightMats.push(mat);
    }
  }

  get active() { return this.phase !== 'off'; }
  L() { return this.track.length; }
  dist(c) { return c.crossings * this.L() + c.phys.prCG.s; }

  // vetture in pista, dalla prima all'ultima (fisicamente, non per giri)
  order() {
    return this.race.cars.filter(c => !c.gone && !c.retired && !c.pit && c.finishT == null).sort((a, b) => this.dist(b) - this.dist(a));
  }

  // velocità del "delta" (tempo minimo FIA): chi non è ancora in fila deve andare più piano di così
  deltaV(i) { return Math.min(this.line.speed[i] * 0.7 + 4, 62); }

  // questa vettura può superare (luce verde per lei, doppiato che si sdoppia)?
  mayPass(c) { return this.wave.has(c) || !!(this.lapped && this.lapped.has(c)); }

  // quanta "roba" c'è sulla carreggiata (minAge: solo i pezzi che ci sono da almeno tanti secondi)
  debrisScore(minAge = 0) {
    let sc = 0;
    const pr = this._pr || (this._pr = {});
    const seen = this._seen || (this._seen = new WeakMap());
    for (const it of this.debris.items) {
      if (!seen.has(it)) seen.set(it, this.clock);
      if (this.clock - seen.get(it) < minAge) continue;
      const o = it.obj.position;
      this.track.project(o.x, o.z, it.hint >= 0 ? it.hint : -1, pr);
      if (Math.abs(pr.d) < this.track.samples[pr.i].hw + 0.5) sc += WEIGHT[it.kind] ?? 0.5;
    }
    // vetture ferme (ritirate) sulla carreggiata o appena fuori
    for (const c of this.race.cars) if (c.retired && !c.gone && !c.scTowed) {
      const d = Math.abs(c.phys.prCG.d), hw = this.track.samples[c.phys.prCG.i].hw;
      if (d < hw + 2) sc += 6; else if (d < hw + 5) sc += 2;
    }
    return sc;
  }

  // quanta strada c'è da questa vettura alla safety car, andando avanti (0 … un giro)
  behind(c) { const L = this.L(); return (((this.D - this.dist(c)) % L) + L) % L; }

  // tutti in fila? (ognuno a meno di ~10 lunghezze da chi lo precede, il leader dalla safety car)
  // (ordine "su strada" dietro la safety car: i doppiati sono dove sono fisicamente, non un giro più indietro)
  queued(ord) {
    if (this.wave.size) return false;
    let prev = 0;
    // gruppo compatto: nessuno staccato di più di ~10 lunghezze da chi lo precede (un po' di margine nelle curve lente)
    for (const c of [...ord].sort((a, b) => this.behind(a) - this.behind(b))) { const r = this.behind(c); if (r - prev > 10 * CAR_LEN * 1.4) return false; prev = r; }
    return true;
  }

  update(dt) {
    if (this.netState) { this.updateNet(dt); return; }
    const race = this.race;
    this.t += dt; this.clock = (this.clock || 0) + dt;
    if (this.phase === 'off') {
      // commissari: i pezzetti rimasti in pista li tolgono da soli, senza safety car
      this.marshalT = (this.marshalT || 0) + dt;
      if (this.marshalT > 6) {
        this.marshalT = 0;
        const seen = this._seen || (this._seen = new WeakMap());
        for (const it of this.debris.items) if (!seen.has(it)) seen.set(it, this.clock);
        const it = this.debris.items.find(it => seen.has(it) && this.clock - seen.get(it) > 15 && race.cars.every(c => c.gone || Math.hypot(c.phys.x - it.obj.position.x, c.phys.z - it.obj.position.z) > 120));
        if (it) this.debris.removeItem(it);
      }
      this.checkT += dt;
      if (this.checkT < 1) return;
      this.checkT = 0;
      const lead = this.order()[0];
      if (!lead || race.laps - lead.crossings < 2 || race.t < 8) return;
      // niente safety car per un contatto con qualche pezzetto: serve una vettura ferma in pista o un incidente vero
      // (ruote, ali, tanti rottami) che resta lì; e almeno tre giri tra una neutralizzazione e l'altra
      if (this.endLap != null && lead.crossings < this.endLap + 3) return;
      if (!this.disabled && this.debrisScore(6) >= 10) this.deploy(lead);
      return;
    }
    const L = this.L(), ord = this.order(), lead = ord[0];
    if (!lead) { this.end(); return; }
    this.cleanUp(dt, ord);
    // ultimo giro: la safety car rientra e si arriva in fila (niente bandiera verde)
    if ((this.phase === 'out') && race.laps - lead.crossings <= 1 && !this.lastLap) { this.lastLap = true; this.goIn(lead); }
    if (this.phase === 'out' || this.phase === 'in') {
      const s = ((this.D % L) + L) % L, i = Math.floor(s / this.track.step) % this.track.count;
      // chi è passato davanti alla safety car (luce verde, doppiati) non deve più superarla: la sua distanza "su strada"
      // dietro la safety car scende fino a zero e poi ricomincia da un giro intero
      const passed = c => { const r = this.behind(c), was = c._scr ?? r; c._scr = r; return r - was > L * 0.5; };
      for (const c of this.wave) if (passed(c) || c.pit || c.retired || c.gone) this.wave.delete(c);
      if (this.lapped) for (const c of this.lapped) if (passed(c) || c.pit || c.retired || c.gone) this.lapped.delete(c);
      const gapLead = this.D - this.dist(lead);
      // ritmo: ~130 km/h al massimo, più piano in curva; più piano ancora mentre fa passare le vetture
      // (luce verde) o aspetta il leader
      let vT = Math.min(36, this.line.speed[i] * 0.85 + 2);
      if (this.wave.size) vT = Math.min(vT, 22);
      else if (gapLead > 10 * CAR_LEN * 1.3) vT = Math.min(vT, gapLead > L * 0.5 ? 17 : 24);   // (il leader è lontano: lo aspetta)
      this.v += Math.max(-12 * dt, Math.min(6 * dt, vT - this.v));
      this.D += this.v * dt;
      if (this.phase === 'out') {
        // pista pulita e tutti in fila: prima si sdoppiano i doppiati, poi rientra alla fine del giro dopo
        // non rientra subito: almeno due giri dietro la safety car, poi il gruppo deve essere compatto (tutti
        // attaccati, nessuno sparpagliato) per un po'; così chi era staccato recupera davvero il distacco
        const clean = this.t > 20 && this.debrisScore() < 0.5;
        const laps = lead.crossings - this.startLap;
        this.packT = this.queued(ord) ? (this.packT || 0) + dt : 0;
        const ready = laps >= 2 && this.packT > 8;
        if (clean && !this.lapped && ready) {
          const lapped = ord.filter(c => this.dist(lead) - this.dist(c) > L * 0.5);
          if (lapped.length && !this.lastLap) {
            this.lapped = new Set(lapped); this.lappedLap = lead.crossings; for (const c of lapped) c._scr = this.behind(c);
            if (this.onEvent) this.onEvent('lapped', this.lapped);
          } else if (laps >= 3) this.goIn(lead);
        } else if (this.lapped && (lead.crossings > this.lappedLap || !this.lapped.size && lead.crossings > this.lappedLap - 1 && this.t > 90)) this.goIn(lead);
      }
      // in questo giro entra in corsia box (all'imbocco sparisce)
      if (this.phase === 'in') {
        const ss = s > L / 2 ? s - L : s;
        if (ss > PIT.entry - 15 && ss < PIT.entry + 15) { this.phase = 'restart'; this.inLap = lead.crossings; if (this.model) this.model.root.visible = false; }
      }
      this.pose(dt);
    }
    // bandiera verde (o a scacchi all'ultimo giro) quando il leader passa sulla linea: da lì si può superare
    if (this.phase === 'restart' && lead.crossings > this.inLap) { this.end(); return; }
    this.setLights(dt);
    this.guide(ord);
  }

  // commissari: prima le vetture ferme (carro attrezzi), poi i rottami, un pezzo alla volta e lontano dalle vetture
  cleanUp(dt, ord) {
    const race = this.race;
    this.cleanT += dt;
    if (this.cleanT <= (this.t < 6 ? 99 : 1.2)) return;
    this.cleanT = 0;
    const far = (x, z, self) => race.cars.every(c => c === self || c.gone || c.retired || Math.hypot(c.phys.x - x, c.phys.z - z) > 45);
    const wreck = race.cars.find(c => c.retired && !c.gone && !c.scTowed && far(c.phys.x, c.phys.z, c));
    // (la vettura ferma di un altro giocatore online la toglie il suo dispositivo: qui si smette di contarla)
    if (wreck) { if (wreck.remote && !wreck.ai) wreck.scTowed = true; else wreck.gone = true; if (this.onEvent) this.onEvent('towed', wreck); }
    else {
      const it = this.debris.items.find(it => far(it.obj.position.x, it.obj.position.z, null));
      if (it) this.debris.removeItem(it);
    }
    void ord;
  }

  goIn(lead) {
    if (this.phase !== 'out') return;
    this.phase = 'in'; this.inLap = lead.crossings; this.lapped = null; this.wave.clear();
    if (this.onEvent) this.onEvent(this.lastLap ? 'inLast' : 'in');
  }

  // luci sul tetto: arancioni lampeggianti in pista, verdi quando qualcuno deve superarla, spente se rientra
  setLights() {
    const green = this.phase === 'out' && (this.wave.size || (this.lapped && this.lapped.size));
    this.light = this.phase === 'out' ? (green ? 'green' : 'orange') : 'off';
    const on = Math.sin(this.clock * 12) > 0;
    const sep = this.greenMats && this.greenMats.length;     // barra con luci verdi a parte
    for (const m of this.lightMats) {
      if (this.light === 'off' || (sep && this.light === 'green')) { m.emissiveIntensity = 0; continue; }
      if (!sep) m.emissive.setHex(this.light === 'green' ? 0x18ff4a : 0xff7a00);
      m.emissiveIntensity = on ? 6 : 0.4;
    }
    if (sep) for (const m of this.greenMats) m.emissiveIntensity = this.light === 'green' ? (on ? 6 : 0.4) : 0;
  }

  // gara online, ospite: la safety car la guida l'host; qui si segue il suo stato (fase, posizione, velocità)
  updateNet(dt) {
    const n = this.netState;
    this.t += dt; this.clock = (this.clock || 0) + dt;
    if (n.fresh) { n.fresh = false; this.D = n.D; this.v = n.v; } else this.D += this.v * dt;
    if (n.ph !== this.phase) {
      const was = this.phase;
      this.phase = n.ph; this.t = 0;
      if (n.ph === 'out') { if (this.model) this.model.root.visible = true; if (this.onEvent) this.onEvent('out'); }
      else if (n.ph === 'in') { if (this.model) this.model.root.visible = true; if (this.onEvent) this.onEvent('in'); }
      else if (n.ph === 'restart') { if (this.model) this.model.root.visible = false; }
      else if (n.ph === 'off') { if (this.model) this.model.root.visible = false; if (was !== 'off' && this.onEvent) this.onEvent('green'); }
    }
    // i rottami di questo dispositivo li tolgono i commissari, uno alla volta e lontano dalle vetture
    this.cleanT += dt;
    if (this.cleanT > (this.phase === 'off' ? 8 : 1.5)) {
      this.cleanT = 0;
      const seen = this._seen || (this._seen = new WeakMap());
      for (const it of this.debris.items) if (!seen.has(it)) seen.set(it, this.clock);
      const it = this.debris.items.find(it => (this.phase !== 'off' || this.clock - seen.get(it) > 15) && this.race.cars.every(c => c.gone || Math.hypot(c.phys.x - it.obj.position.x, c.phys.z - it.obj.position.z) > 60));
      if (it) this.debris.removeItem(it);
    }
    if (this.phase === 'out' || this.phase === 'in') this.pose(dt);
    this.setLights();
  }

  // esce dalla corsia box (all'uscita), dovunque sia il leader
  deploy(lead) {
    const L = this.L();
    this.phase = 'out'; this.t = 0; this.cleanT = 0; this.lastLap = false; this.lapped = null;
    this.startLap = lead.crossings; this.packT = 0;
    const ld = this.dist(lead), ex = ((PIT.exit + 10) % L + L) % L;
    // la posizione dell'uscita box davanti al leader (entro un giro): se il leader è appena passato, la safety car
    // si trova davanti a vetture che non sono il leader
    let D = Math.floor(ld / L) * L + ex; if (D <= ld + 5) D += L;
    this.D = D; this.v = 20;
    // chi in pista si trova tra la safety car e il leader (dietro di lei, davanti al leader) deve superarla
    const rLead = this.behind(lead);
    this.wave = new Set(this.order().filter(c => c !== lead && this.behind(c) < rLead - 5));
    for (const c of this.race.cars) c._scr = this.behind(c);
    this.overtakes = 0;
    if (this.model) this.model.root.visible = true;
    this.lastOrder = this.order().map(c => c.id ?? c.slot);
    if (this.onEvent) { this.onEvent('out'); if (this.wave.size) this.onEvent('wave', this.wave); }
  }

  end() {
    const last = this.lastLap;
    this.phase = 'off'; this.checkT = -5; this.wave.clear(); this.lapped = null; this.lastLap = false;
    const lead = this.order()[0]; this.endLap = lead ? lead.crossings : null;
    if (this.model) this.model.root.visible = false;
    for (const c of this.race.cars) if (c.ai) c.ai.sc = null;
    this.setLights();
    if (this.onEvent) this.onEvent(last ? 'chequered' : 'green');
  }

  // velocità massima per ogni bot: in fila a distanza costante, senza attacchi; chi deve superare (luce verde,
  // doppiati) va al ritmo del delta e può sorpassare; chi non è ancora in fila non va più forte del delta
  guide(ord) {
    if (this.phase === 'off') return;
    const scD = this.phase === 'restart' ? null : this.D;
    // in fila conta l'ordine su strada (distanza dietro la safety car); in corsia box (restart) quello di gara
    const queue = ord.filter(c => !this.mayPass(c));
    if (scD != null) queue.sort((a, b) => this.behind(a) - this.behind(b));
    const pos = c => (scD != null ? scD - this.behind(c) : this.dist(c));
    let prevD = scD, prevV = this.v;
    for (let k = 0; k < queue.length; k++) {
      const c = queue[k], myD = pos(c), i = c.phys.prCG.i;
      if (c.ai) {
        let cap;
        // dopo "SAFETY CAR IN THIS LAP" il leader detta il ritmo: si stacca un po' dalla safety car, senza scatti
        if (k === 0 && (this.phase === 'in' || this.phase === 'restart')) cap = Math.max(18, Math.min(32, c.phys.speed + 2));
        else if (prevD == null) cap = Math.max(18, c.phys.speed);
        else {
          const target = k === 0 && scD != null ? 26 : 16, gap = prevD - myD;
          cap = gap > 120 ? this.deltaV(i) : Math.max(6, prevV + (gap - target) * 0.7);
          if (k === 0 && (this.phase === 'in' || this.phase === 'restart')) cap = Math.max(cap, 18);
        }
        c.ai.sc = { vCap: cap };
      }
      prevD = myD; prevV = c.phys.speed;
    }
    for (const c of ord) if (c.ai && this.mayPass(c)) c.ai.sc = { vCap: this.deltaV(c.phys.prCG.i), pass: true };
  }

  pose(dt) {
    const m = this.model;
    if (!m) return;
    const L = this.L(), s = ((this.D % L) + L) % L, tr = this.track, n = tr.count;
    const f = s / tr.step, i0 = Math.floor(f) % n, i1 = (i0 + 1) % n, k = f - Math.floor(f);
    const a = tr.samples[i0], b = tr.samples[i1];
    const off = this.line.off[i0] * (1 - k) + this.line.off[i1] * k;
    const x = a.x + (b.x - a.x) * k + a.nx * off, z = a.z + (b.z - a.z) * k + a.nz * off, y = a.y + (b.y - a.y) * k;
    const ahead = tr.samples[(i0 + 3) % n];
    const yaw = Math.atan2(ahead.z + ahead.nz * this.line.off[(i0 + 3) % n] - z, ahead.x + ahead.nx * this.line.off[(i0 + 3) % n] - x);
    // (altezza del baricentro della vettura vera: il modello è centrato lì)
    const cg = (m.kind && SPECS[m.kind] && SPECS[m.kind].geom.cgHeight) || GEOM.cgHeight;
    m.root.position.set(x, y + cg, z);
    m.root.rotation.set(0, -yaw, 0);
    const S = m.scale || 1;
    m.body.position.y = (cg + 0.02) * S - cg + 0.02;
    for (const w of m.wheels) { w.angle -= this.v / GEOM.wheelR * dt; if (w.spin) w.spin.rotation.z = w.angle; }
  }

  // la safety car è davanti a questa distanza?
  isAhead(c) { return (this.phase === 'out' || this.phase === 'in') && this.D > this.dist(c); }

  dispose() { if (this.model) this.scene.remove(this.model.root); }
}
