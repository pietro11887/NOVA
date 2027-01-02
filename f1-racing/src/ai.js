import { ROAD_HALF_WIDTH as H, PIT } from './trackData.js?v=376';
import { LINE_GRIP, WX, WET, wetGrip, bestCompound } from './wx.js?v=de2cc821';
import { CAR } from './physics.js?v=376';
import { SPEC, IS_F1 } from './vehicle.js?v=376';
import { ARCADE } from './driveMode.js?v=68c3b840';

// Pilota automatico. La "forza" (1-140: oltre 110 solo ancora più aderenza) cambia davvero il ritmo:
// aderenza sfruttata in curva, punto di frenata, potenza, riflessi e precisione.

// street: Baku resta com'era; sulle altre piste i bot non vanno mai oltre il limite della vettura in curva
export function skillParams(strength, street = false, spec = SPEC) {
  const tt = (strength - 1) / 109, t = Math.max(0, Math.min(1, tt));
  // oltre 110 (fino a 140): i bot continuano a guadagnare in curva e in frenata
  const boost = Math.pow(Math.max(0, Math.min(1.3, tt)), 1.25);
  return {
    // anche al livello 1 i bot sono veloci; salendo arrivano al limite della vettura
    // e oltre 60 diventano "sovrumani": più aderenza e più cavalli della tua monoposto
    mu: (street ? 0.99 + 0.09 * t : Math.min(0.995, 0.96 + 0.06 * t)) * spec.car.mu,   // aderenza sfruttata (prima del bonus)
    // bonus piccoli: a 110 un pilota perfetto con un filo di aderenza e cavalli in più (prima +32%/+42%,
    // pensati quando per errore anche la vettura del giocatore riceveva metà dei bonus)
    grip: 1 + 0.26 * boost,           // 110 → +26%: più veloci in curva e in frenata (sui rettilinei e in accelerazione come te)
    power: 1,                          // stessa potenza della tua: i bot forti sono più bravi, non hanno una macchina migliore
    brake: 0.92 + 0.06 * t,           // frazione della frenata massima
    reaction: 0.3 - 0.27 * t,         // secondi di ritardo allo spegnimento dei semafori
    wobble: 0.15 * (1 - t),            // imprecisione sulla traiettoria (m)
  };
}

export class AIDriver {
  // profili di velocità: normale (i più forti guidano sempre come in duello), all'attacco, in duello
  buildProfiles() {
    const mu = this.mu, brk = this.brk, tc = this.tc || 0;
    void tc;
    this.profile = this.line.speedProfile(mu, brk, 120, this.hs);
    this.attackProfile = this.line.speedProfile(mu * 1.02, Math.min(0.97, brk + 0.08), 120, this.hs);
    this.duelProfile = this.line.speedProfile(mu * 1.012, Math.min(0.97, brk + 0.04), 120, this.hs);
  }
  // niente sorpassi: safety car, bandiera gialla nel tratto, bandiera blu (si fa passare chi doppia)
  noPass() { return (this.sc && !this.sc.pass) || !!(this.flag && (this.flag.y || this.flag.blue)); }
  constructor(phys, line, strength, seed) {
    this.phys = phys;
    this.line = line;
    this.seed = seed;
    // ovale (curve sopraelevate): non si frena mai, quindi si sorpassa affiancandosi ovunque, anche in curva, e si sta in scia vicini
    this.oval = line.track.samples.some(s => Math.abs(s.bank || 0) > 0.12);     // (Indianapolis: 9°, tan 0,16)
    this.rand = mulberry(seed * 7919 + 13);
    // carattere del pilota: aggressività (sorpassi, difesa, contatti)
    this.aggr = 0.45 + 0.55 * this.rand();
    this.setStrength(strength);
    this.lane = 0;          // scostamento dalla linea ideale per sorpassi / difesa / errori
    this.laneTarget = 0;
    this.t = 0;
    this.launchDelay = this.skill.reaction * (0.6 + 0.8 * this.rand());
    this.stuck = 0;
    this.zone = -1;         // zona di frenata già valutata
    this.exitZone = -1;
    this.mistake = null;    // { type, until, ... }
    this.attack = null;     // tentativo di sorpasso in staccata
    this.yield = null;      // cede all'interno in staccata (poi incrocia)
    this.onEvent = null;    // callback per il cronista
  }

  setStrength(strength) {
    this.strength = strength;
    this.street = !!this.line.track.street;
    this.spec = this.phys.spec || SPEC;
    this.skill = skillParams(strength, this.street, this.spec);
    const t = (strength - 1) / 109;
    // arcade: più aderenza e frenate più forti anche per i bot
    const arc = this.phys.arcade;
    // arcade: tu hai più aderenza e gli aiuti; i bot forti hanno anche qualche cavallo in più
    if (arc) this.skill.power *= 1 + ARCADE.aiPower * Math.pow(Math.max(0, Math.min(1, t)), 1.6);
    const tc = Math.max(0, Math.min(1, t));
    // pioggia: quando la traiettoria si asciuga anche i bot vanno più forte (frenano dopo, più veloci in curva)
    const dry = WET ? (this.line.track.rubber && this.line.track.rubber.dry) || 0 : 0;
    this.dryAt = dry; this.wetAt = WX.wet; this.cmpAt = this.phys.compound;
    const cmp = this.phys.compound || bestCompound(), LG = WET ? wetGrip(cmp, 0, WX.wet * (1 - dry)) / LINE_GRIP : 1;
    const mu = LG * LINE_GRIP * (this.spec.lineMu || 1) * this.skill.mu * this.skill.grip * (arc ? ARCADE.aiGrip + (ARCADE.aiGripTop - ARCADE.aiGrip) * Math.pow(tc, 1.3) : 1);
    const brk = Math.min(0.97, this.skill.brake * (arc ? ARCADE.brake : 1)) * LINE_GRIP * LG;
    this.mu = mu; this.brk = brk; this.lineVer = this.line.version;
    // F1: nelle curve veloci il carico aerodinamico permette di più (Eau Rouge in pieno)
    this.hs = IS_F1 ? 0.35 : 0;
    // i più forti guidano sempre come in duello: curve più al limite e staccate più profonde (stessa macchina)
    this.tc = tc;
    this.buildProfiles();
    // errori per giro: tanti per i principianti, rari (ma possibili) per i campioni
    this.errPerLap = 0.004 + 0.08 * Math.pow(1 - Math.min(1, t), 2);
    // mestiere in gara (attacchi, difesa, distanza in scia): cresce con la forza
    this.craft = Math.max(0, Math.min(1, t));
    // punti di corda (minimi del profilo di velocità) e, per ogni punto, la prossima corda
    const P = this.profile, n = P.length;
    const apex = [];
    for (let i = 0; i < n; i++) {
      let isMin = true;
      for (let k = -20; k <= 20 && isMin; k++) if (k && P[(i + k + n) % n] < P[i]) isMin = false;
      if (!isMin) continue;
      let mx = 0; for (let k = 20; k < 200; k++) mx = Math.max(mx, P[(i - k + n) % n]);
      if (mx - P[i] > 12 && (!apex.length || i - apex[apex.length - 1] > 20)) apex.push(i);
    }
    // errori distribuiti sulle staccate del giro (piste cittadine: tante curve, stesso numero di errori)
    this.zonesPerLap = Math.max(5, apex.length);
    // chicane: subito dopo la corda la curva cambia verso (S): lì non si attacca, l'interno diventa l'esterno
    const S0 = this.line.track.samples;
    this.chicane = new Uint8Array(n);
    if (!this.street) for (const a of apex) {
      const sg = Math.sign(S0[a].curv);
      for (let k = 4; k < Math.round(70 / this.line.track.step); k++) if (Math.sign(S0[(a + k) % n].curv) === -sg && Math.abs(S0[(a + k) % n].curv) > 0.012) { this.chicane[a] = 1; break; }
    }
    this.nextApex = new Int32Array(n).fill(-1);
    if (apex.length) for (let i = 0; i < n; i++) {
      let best = -1, bd = 1e9;
      for (const a of apex) { const d = (a - i + n) % n; if (d < bd) { bd = d; best = a; } }
      this.nextApex[i] = best;
    }
    this.phys.powerScale = this.skill.power;
    this.phys.gripScale = this.skill.grip;
    // i bot forti si danneggiano meno nei contatti (a 110 circa un quarto del danno)
    this.phys.toughness = 0.75 * Math.pow(Math.max(0, Math.min(1, t)), 0.8);
    this.phys.gearLong = 1;            // stessa velocità massima della tua vettura
  }

  emit(kind) { if (this.onEvent) this.onEvent(kind); }

  // prossima curva che richiede una staccata (indice della corda) entro 'range' campioni, altrimenti -1
  nextBrake(i, v, range) {
    const n = this.line.track.count, a = this.nextApex[i];
    if (a < 0) return -1;
    const d = (a - i + n) % n;
    return d > 3 && d < range && this.profile[a] < v - 10 ? a : -1;
  }

  // lato interno della curva dopo la staccata (d > 0 = sinistra)
  insideAt(j) {
    const S = this.line.track.samples, n = this.line.track.count;
    let c = 0;
    for (let k = 0; k < 40; k += 2) c += S[(j + k) % n].curv;
    return c > 0 ? -1 : 1;   // curva a destra -> interno a destra (d negativo)
  }

  drive(dt, cars, raceT) {
    const p = this.phys, tr = this.line.track, n = tr.count, L = tr.length;
    const i = p.prCG.i;
    this.t += dt;
    if (WET && tr.rubber && Math.abs((tr.rubber.dry || 0) - (this.dryAt || 0)) > 0.08) this.setStrength(this.strength);
    // meteo che cambia: la pista si bagna (o si asciuga) o si sono cambiate le gomme -> frenate e curve ricalcolate
    else if (WX.change && (Math.abs(WX.wet - (this.wetAt || 0)) > 0.03 || p.compound !== this.cmpAt)) this.setStrength(this.strength);
    const v = p.speed;
    const hwI = tr.samples[i].hw;
    const lim = hwI - 1.2;
    const myS = p.prCG.s, myD = p.prCG.d;
    const gapTo = c => { let g = c.phys.prCG.s - myS; if (g < -L / 2) g += L; else if (g > L / 2) g -= L; return g; };

    // --- scadenza di errori e attacchi ---
    if (this.mistake && this.t > this.mistake.until) this.mistake = null;
    // safety car: in fila, niente attacchi né errori
    if (this.noPass()) { this.attack = null; if (this.mistake && this.mistake.type !== 'late') this.mistake = null; if (this.mistake) this.mistake = null; }
    if (this.attack && this.t > this.attack.until) this.attack = null;
    // passata la corda l'attacco è finito: si torna sulla traiettoria (e non si taglia la strada in uscita)
    if (this.attack && this.attack.apex != null && !this.street) { const past = (i - this.attack.apex + n) % n; if (past > 2 && past < n / 2) this.attack = null; }
    if (this.mistake && this.mistake.type === 'defend' && this.mistake.apex != null) { const past = (i - this.mistake.apex + n) % n; if (past > 2 && past < n / 2) this.mistake = null; }

    // --- traffico ---
    let vCap = Infinity, blocker = null, bestGap = 45 + v * 1.2, chaser = null, chaserGap = -22;
    let push = 0;
    // pericolo davanti: vettura in testacoda, di traverso, ferma o molto lenta (anche il giocatore)
    // (sugli ovali si va a 280 all'ora: si guarda molto più avanti per fermarsi in tempo)
    let hazard = null, hazGap = 40 + v * (this.oval ? 2.8 : 1.9), hazV = 0;
    const along = [], humSide = [];
    // distanza laterale misurata rispetto alla traiettoria (nelle esse la linea passa da un lato all'altro:
    // due vetture in fila sulla stessa linea hanno "d" diverse ma sono una dietro l'altra)
    const myLD = this.street ? myD : myD - this.line.off[i];
    const lineOff = j => (this.street ? 0 : this.line.off[j]);
    for (const c of cars) {
      if (c.phys === p || c.gone || c.phys.inPit) continue;   // le vetture ritirate in pista sono ostacoli
      const g = gapTo(c), dd = (c.phys.prCG.d - lineOff(c.phys.prCG.i)) - myLD, lat = Math.abs(dd);
      if (g > -4 && g < hazGap) {
        const cp = c.phys, pr = cp.prCG;
        const along = cp.vx * pr.tx + cp.vz * pr.tz;             // velocità lungo la pista
        const heading = Math.abs(Math.atan2(Math.sin(cp.yaw - Math.atan2(pr.tz, pr.tx)), Math.cos(cp.yaw - Math.atan2(pr.tz, pr.tx))));
        // rotazione "anomala": oltre a quella che serve per seguire la curva
        const expectedYaw = along * tr.samples[pr.i].curv;
        const spinning = Math.abs(cp.yawRate - expectedYaw) > 0.8 || Math.abs(cp.vyl) > 5 || heading > 0.55;
        // lenta rispetto a dove si trova (non una normale frenata in staccata)
        const slow = along < v - 14 && along < this.profile[pr.i] * 0.6 - 5;
        if ((spinning || slow) && lat < 8 && Math.abs(pr.d) < tr.samples[pr.i].hw + 6) { hazGap = g; hazard = c; hazV = Math.max(0, along) * (spinning ? 0.25 : 0.8); }  // chi gira si fermerà presto
      }
      // una vettura lenta (testacoda) occupa più spazio in larghezza
      const wide = c.phys.speed < v - 12 ? 3.9 : 2.8;
      if (g > 0 && g < bestGap && lat < wide) { bestGap = g; blocker = c; }
      // (gara WEC: chi arriva da dietro di un'altra categoria non si difende: è più veloce, lo si lascia passare)
      if (g < 0 && g > chaserGap && lat < 2.7 && c.phys.spec === p.spec) { chaserGap = g; chaser = c; }
      // ruota a ruota: ci si allarga per non toccarsi (i più aggressivi tengono la linea)
      const hum = !c.ai, latW = hum ? 2.9 : 2.4;
      if (Math.abs(g) < (hum ? 6 : 5.4) && lat < latW) push += -Math.sign(dd || 1) * (latW - lat) * (hum ? Math.max(1.1, 1.35 - 0.6 * this.aggr) : 1.35 - 0.6 * this.aggr);
      // affiancate (per la regola dello spazio e per cedere all'interno)
      if (g > -5 && g < 5 && lat < 3.6) along.push({ c, g, d: c.phys.prCG.d });
      // giocatore sovrapposto anche solo con il muso (fino a 4,5 m dietro): ha diritto alla sua traiettoria
      if ((!c.ai || this.oval) && g > -4.5 && g < 5.5 && Math.abs(c.phys.prCG.d - myD) < 4.6 && c.phys.speed > 8) humSide.push({ d: c.phys.prCG.d, g });
    }

    const brakeIdx = this.nextBrake(i, v, 90);
    this.blockGap = blocker ? bestGap : 999;      // per l'Overtake Mode
    this.chaserNear = !!chaser && chaserGap > -20;
    // reazione al pericolo: si frena per potersi fermare prima e si cerca il lato libero
    if (hazard) {
      const hp = hazard.phys, hd = hp.prCG.d;
      const room = Math.max(0, hazGap - 13.5);
      // frenata prudente: a bassa velocità c'è poco carico aerodinamico (e magari si è in discesa)
      const [d0, d1, d2] = this.spec.ai.hazard, decel = d0 + d1 * (this.strength / 110) + d2 * v * v;   // frenata da GT
      vCap = Math.min(vCap, Math.sqrt(hazV * hazV + 2 * decel * room));
      // lato di passaggio: quello opposto a dove si trova (o dove sta scivolando) la vettura
      const drift = -hp.vx * hp.prCG.nx - hp.vz * hp.prCG.nz;      // >0 = si sposta verso destra
      let side = Math.abs(hd) > 1.2 ? -Math.sign(hd) : (drift > 0 ? 1 : -1);
      const target = side * (hwI - 1.4);
      this.laneTarget = target - this.line.off[i];
      this.attack = null;
      if (this.mistake && this.mistake.type === 'defend') this.mistake = null;
      this.dbgHaz = { gap: hazGap, t: this.t };
    }
    if (blocker) {
      const ov = blocker.phys.speed, closing = v - ov;
      const od = blocker.phys.prCG.d;
      // 1) sorpasso in staccata: interno della curva e frenata ritardata
      if (!this.noPass() && !hazard && !this.attack && brakeIdx >= 0 && !this.chicane[brakeIdx] && bestGap < 48 + (raceT > 25 ? 22 * this.craft : 0) && closing > -8 && closing < 14 && this.zone !== brakeIdx) {
        this.zone = brakeIdx;
        // se chi è davanti ha già chiuso l'interno, si prova all'esterno (o si aspetta)
        const inside = this.insideAt(brakeIdx);
        // (anche il giocatore: se sta già all'interno, si va all'esterno)
        const covered = (blocker.ai && blocker.ai.mistake && blocker.ai.mistake.type === 'defend') || (od - lineOff(blocker.phys.prCG.i)) * inside > 1.6;
        if (this.rand() < Math.min(0.97, (covered ? 0.75 : 0.85 + 0.2 * this.aggr) * (1 + 0.5 * this.craft))) {
          this.attack = { until: this.t + 5, side: covered ? -inside : inside, apex: brakeIdx };
          this.emit('attack');
        }
      }
      // 2) sul dritto: in scia e poi fuori, dalla parte libera (meglio l'interno della curva dopo)
      const straight = this.oval || this.profile[(i + 40) % n] > v + 5 || this.profile[(i + 25) % n] > 70;
      if (!this.noPass() && !hazard && !this.attack && straight && brakeIdx < 0 && closing > -1) {
        const side = od > 0 ? -1 : 1;
        this.laneTarget = Math.max(-lim, Math.min(lim, od + side * 3.3)) - this.line.off[i];
      }
      // accodarsi a distanza di sicurezza (i più aggressivi stanno più vicini: a volte si tocca).
      // Anche in attacco finché non si è affiancati. In scia, pronti a uscire, si sta più vicini.
      const lat = Math.abs((od - lineOff(blocker.phys.prCG.i)) - myLD);
      const want = (4.5 + v * 0.22 * (1 - 0.45 * this.aggr) * (1 - 0.45 * this.craft)) * (this.oval ? 1.3 : 1);
      // velocità con cui si riesce ancora a fermarsi dietro, anche se frena di colpo
      // (spazio di reazione: un quarto di secondo alla velocità di avvicinamento)
      const human = !blocker.ai;
      const room = Math.max(0, bestGap - 4.0 - (human ? 2.0 : 0) - 1.5 * (1 - this.aggr) * (1 - 0.6 * this.craft) - Math.max(0, closing) * (human ? 0.55 : 0.45 - 0.2 * this.craft));
      // se frena forte, si anticipa dove sarà tra mezzo secondo (catene di frenate)
      // (e se accelera, come al via, si accelera con lei invece di aspettare)
      const ovEff = Math.max(0, ov + blocker.phys.gLong * 9.81 * (blocker.phys.gLong < 0 ? (this.oval ? 1.0 : 0.5) : 0.35));
      // a bassa velocità c'è poco carico aerodinamico: si frena molto meno che a 250 all'ora
      const fol = Math.min(this.spec.ai.follow, this.spec.ai.follow * 0.42 + 0.0028 * v * v) * (this.oval ? 0.7 : 1);
      const vSafe = Math.sqrt(ovEff * ovEff + 2 * fol * room);
      // sul dritto si esce dalla scia senza alzare il piede (si frena solo se proprio attaccati dietro)
      const pullOut = straight && brakeIdx < 0 && !hazard && raceT > (this.oval ? 4 : 12) && lat > 1.5 && blocker.phys.gLong > -0.3 && (this.oval || this.profile[(i + 60) % n] > v);
      if (pullOut) { if (bestGap < 8 && lat < 1.8) vCap = Math.min(vCap, ov + 1); }
      else if (!this.attack || lat < 2.4) vCap = Math.min(vSafe, bestGap < want + 12 ? ovEff + (bestGap - want) * 0.7 : Infinity);
      // vettura lenta o ferma davanti (testacoda, guasto): si scarta
      if (!hazard && ov < v - 15 && bestGap < 80) {
        const side = od > 0 ? -1 : 1;
        this.laneTarget = Math.max(-lim, Math.min(lim, od + side * 3.4)) - this.line.off[i];
      }
    }
    const nA = this.nextApex[i], distBrake = nA >= 0 ? ((nA - i + n) % n) * tr.step : 999;
    // 3b) difesa sul rettilineo: chi è davanti, con uno in scia, fa una sola mossa verso l'interno
    // della curva successiva (come in F1: niente zig-zag)
    if (!this.street && !this.noPass() && raceT > 2 && !this.attack && !this.mistake && chaser && chaserGap > -(18 + 14 * this.craft) && distBrake > 120 && this.defStraight !== nA) {
      this.defStraight = nA;
      const cl = chaser.phys.speed - v, clat = Math.abs(chaser.phys.prCG.d - myD);
      if (cl > 0.3 && clat < 3.2 && this.rand() < Math.min(0.97, 0.55 * (0.6 + 0.6 * this.aggr) * (0.7 + 0.5 * this.craft) + 0.45 * this.craft)) {
        this.mistake = { type: 'defend', until: this.t + Math.min(6, distBrake / Math.max(20, v)), side: nA >= 0 ? this.insideAt(nA) : 1 };
      }
    }
    // switchback: chi viene attaccato all'interno in staccata cede un po' (niente porta chiusa),
    // tiene l'esterno e poi incrocia in uscita, dove ha più trazione, per riprovarci sul dritto
    if (!this.street && !this.noPass() && !this.attack && brakeIdx >= 0 && distBrake < 90 && this.aggr < 0.85 - 0.5 * this.craft) {
      const ins = this.insideAt(brakeIdx);
      for (const a of along) {
        const rel = (a.d - myD) * ins;                      // > 0: è dalla parte interna
        if (rel > 1.4 && a.g > -2.7) { this.yield = { until: this.t + 1.8, apex: brakeIdx, side: -ins }; break; }
      }
    }
    if (this.yield && this.t > this.yield.until) this.yield = null;
    // senza traffico, o prima di una staccata, si torna sulla traiettoria ideale
    if (!hazard && !this.attack && (!blocker || brakeIdx >= 0)) this.laneTarget *= Math.max(0, 1 - dt * (brakeIdx >= 0 ? 2.5 : 0.4));
    if (this.attack) this.laneTarget = this.attack.side * (lim - 0.3) - this.line.off[i];
    // partenza: ognuno resta nella sua fila della griglia (niente trenino tutti a sinistra che lascia
    // libero un lato): si arriva alla prima staccata affiancati e ci si stringe solo negli ultimi 100 m
    if (this.gridLane == null) this.gridLane = myD;
    if (!this.startDone) {
      if (raceT > 40 || (nA >= 0 && distBrake < 50)) this.startDone = true;
      else if (!hazard && !this.attack) {
        const w = Math.max(0, Math.min(1, (distBrake - 25) / 110));
        const tgt = Math.max(-lim, Math.min(lim, this.gridLane)) - this.line.off[i];
        this.laneTarget = tgt * w + this.laneTarget * (1 - w);
      }
    }

    // 3) difesa: chi è dietro e vicino prima di una staccata -> si copre l'interno
    // (una sola mossa, e solo se chi segue non è già affiancato né all'attacco)
    // (si chiude anche quando chi segue sta già uscendo dalla scia: finché non è affiancato)
    if (!this.noPass() && raceT > 2 && !this.attack && !this.mistake && chaser && brakeIdx >= 0 && !this.chicane[brakeIdx] && this.defZone !== brakeIdx && chaserGap > -34 - 14 * this.craft && chaserGap < -1.5) {
      this.defZone = brakeIdx;
      if (this.rand() < Math.min(0.99, (0.85 + 0.2 * this.aggr) * (0.95 + 0.4 * this.craft))) { this.mistake = { type: 'defend', until: this.t + 4, side: this.insideAt(brakeIdx), apex: brakeIdx }; }
    }

    // --- errori umani ---
    const lapTime = 55;
    if (!this.noPass() && !this.mistake && brakeIdx >= 0 && this.lastZoneRoll !== brakeIdx && raceT > 4) {
      this.lastZoneRoll = brakeIdx;
      if (this.rand() < this.errPerLap / this.zonesPerLap) {
        const r = this.rand(), sev = 0.4 + 0.6 * this.rand();
        if (r < 0.5) { this.mistake = { type: 'late', until: this.t + 4, meters: 8 + 26 * sev }; }
        else if (r < 0.72) { this.mistake = { type: 'lock', until: this.t + 2.5 }; }
        else { this.mistake = { type: 'wide', until: this.t + 3.5, side: -this.insideAt(brakeIdx), amount: 1.5 + 3 * sev }; }
        this.emit(this.mistake.type);
      }
    }
    // uscita di curva: troppo gas
    const exiting = this.profile[(i + 20) % n] > v + 8 && v < 55 && Math.abs(tr.samples[i].curv) > 0.008;
    if (!this.noPass() && !this.mistake && exiting && this.exitZone !== (i >> 5) && raceT > 4) {
      this.exitZone = i >> 5;
      if (this.rand() < this.errPerLap / (5 * this.zonesPerLap)) { this.mistake = { type: 'power', until: this.t + 1.4 }; this.emit('power'); }
    }
    void lapTime;

    let laneT = this.laneTarget + Math.max(-1.8, Math.min(1.8, push));
    // rientro ai box: ci si sposta a destra e si rallenta prima dell'imbocco
    const ssNow = myS > L / 2 ? myS - L : myS;
    const toPit = PIT.entry - ssNow;
    if (this.pitting && toPit > 0 && toPit < 260) laneT = PIT.side * (hwI - 1.6) - this.line.off[i];
    const m = this.mistake;
    if (m && m.type === 'wide') laneT += m.side * m.amount;
    if (m && m.type === 'defend') laneT = m.side * (lim - 0.5) - this.line.off[i];
    if (this.yield) laneT = Math.max(-lim, Math.min(lim, this.yield.side * 1.5 + this.line.off[i] * 0.5)) - this.line.off[i];
    // bandiera blu: si lascia la traiettoria dal lato opposto a chi arriva per doppiare
    const BF = this.flag && this.flag.blue;
    if (BF) laneT = Math.max(-lim, Math.min(lim, BF.side * (lim - 0.4))) - this.line.off[i];
    // regola dello spazio: con una vettura affiancata non ci si sposta verso di lei
    // (le si lascia la larghezza di una macchina), salvo pericolo davanti
    if (!hazard && !this.street) for (const a of along) {
      if (Math.abs(a.g) > 2.5) continue;
      const mine = laneT + this.line.off[i];
      const sp = (a.c && !a.c.ai) || this.oval ? 2.7 : 2.25;
      if (a.d > myD + 0.6) laneT = Math.min(mine, a.d - sp) - this.line.off[i];
      else if (a.d < myD - 0.6) laneT = Math.max(mine, a.d + sp) - this.line.off[i];
    }
    this.lane += Math.max(-dt * 2.6, Math.min(dt * 2.6, laneT - this.lane));

    // --- sterzo: inseguimento di un punto sulla traiettoria ---
    const la = Math.max(1, Math.round((6 + Math.max(0, v) * 0.3) / tr.step));   // velocità negativa (all'indietro in salita): niente indice fuori pista
    const j = (i + la) % n, s = tr.samples[j];
    const wob = this.skill.wobble * Math.sin(this.t * 0.7 + this.seed * 3.1);
    let off = this.line.off[j] + this.lane + wob;
    const hwJL = s.hwL ?? s.hw, hwJR = s.hwR ?? s.hw;
    const wideErr = m && m.type === 'wide';                          // l'errore può portare fuori pista
    // (sui cordoli bassi si può salire con le ruote, come la traiettoria ideale; sulle salsicce no)
    const kxL = s.kerbL && !s.sausageL ? 1.15 : 0, kxR = s.kerbR && !s.sausageR ? 1.15 : 0;
    off = Math.max(-(wideErr ? hwJR + 3 : hwJR - 1.3 + kxR), Math.min(wideErr ? hwJL + 3 : hwJL - 1.3 + kxL, off));
    // in entrata di curva non si stringe addosso al giocatore affiancato: il punto verso cui si sterza
    // (più avanti, dove la traiettoria va alla corda) resta a una macchina di distanza da lui.
    // Se non c'è spazio, si alza il piede e si cede.
    let squeezed = false;
    if (!hazard && !this.street) for (const h of humSide) {
      const SP = 2.9;
      if (h.d > myD + 0.4) { if (off > h.d - SP) { off = h.d - SP; if (off < -(hwJR - 0.6)) { off = -(hwJR - 0.6); squeezed = true; } } }
      else if (h.d < myD - 0.4) { if (off < h.d + SP) { off = h.d + SP; if (off > hwJL - 0.6) { off = hwJL - 0.6; squeezed = true; } } }
    }
    const tx = s.x + s.nx * off, tz = s.z + s.nz * off;
    let ang = Math.atan2(tz - p.z, tx - p.x) - p.yaw;
    while (ang > Math.PI) ang -= 2 * Math.PI; while (ang < -Math.PI) ang += 2 * Math.PI;
    const steer = Math.max(-1, Math.min(1, ang / p.maxSteer(v)));

    // --- velocità ---
    const dm0 = p.damage;
    const wornT = p.wheels.reduce((s, w) => s + w.wear, 0) / 4;
    const hurt = Math.min(0.6, (0.5 * (dm0.fwL + dm0.fwR) / 2 + 0.5 * dm0.rw + 0.35 * Math.max(...dm0.susp) + 0.3 * dm0.floor + 0.3 * Math.max(...dm0.puncture)) * p.fx
      + 0.12 * wornT + 0.5 * Math.max(0, wornT - 0.7));
    const hk = Math.round(hurt * 30);
    if (hk !== this.hurtKey) {
      this.hurtKey = hk;
      this.dmgProfile = hk ? this.line.speedProfile(this.mu * (1 - hurt), this.brk * (1 - 0.4 * hurt), 120, this.hs) : null;
    }
    // in duello (avversario entro ~1 s davanti o dietro) si spinge come in qualifica
    const duel = !this.noPass() && !this.pitting && ((blocker && bestGap < 35) || (chaser && chaserGap > -25));
    // chi difende l'interno stacca tardi anche lui (non si lascia infilare)
    const defending = m && m.type === 'defend';
    const prof = this.dmgProfile || (this.attack || defending ? this.attackProfile : duel ? this.duelProfile : this.profile);
    // si guarda un attimo avanti (i freni e le gomme non reagiscono all'istante)
    let look = 2 + Math.round(Math.max(0, v) * 0.12 / tr.step);
    if (m && m.type === 'late') look += Math.round(m.meters / tr.step);   // frena come se la curva fosse più in là
    let vT = prof[(i + look) % n];
    // fuori dalla traiettoria ideale in curva c'è meno aderenza: si rallenta un po'
    const offLine = Math.abs(this.lane);
    if (offLine > 0.8 && vT < 75) vT *= 1 - Math.min(0.2, 0.045 * offLine) * (1 - 0.25 * this.craft);
    // all'interno della traiettoria (affiancati) il raggio è più piccolo: si va più piano di conseguenza
    {
      const j = (i + look) % n, kl = this.line.curv[j], sgn = Math.sign(tr.samples[j].curv);
      const inner = -this.lane * sgn;              // > 0: spostati verso l'interno della curva
      if (kl > 0.004 && inner > 0.3) {
        const R = 1 / kl, Rin = Math.max(R * 0.4, R - inner);
        vT *= Math.sqrt(Rin / R);
      }
    }
    if (this.yield && ((this.yield.apex - i + n) % n) < 60) vT *= 0.95;
    // bandiera gialla: si alza il piede (doppia gialla: si rallenta davvero, si può doversi fermare)
    if (this.flag && this.flag.y) vT *= this.flag.y === 2 ? 0.82 : 0.95;
    if (BF) vT *= BF.near ? 0.88 : 0.96;
    if (squeezed) vT *= 0.9;
    // con la vettura danneggiata (meno carico, sospensioni storte) si va più piano
    const dm = p.damage;
    // (il profilo "danneggiato" viene ricalcolato così la frenata arriva in tempo)
    if (dm.punctured.some(Boolean)) vT = Math.min(vT, 30);   // gomma a terra: si rientra piano
    // girato di traverso o contromano dopo un testacoda: si rallenta e ci si rigira
    const wrongWay = Math.abs(ang) > 1.2;
    if (wrongWay) vT = Math.min(vT, 7);
    else if (Math.abs(ang) > 0.6) vT = Math.min(vT, 18);
    if (this.pitting && toPit > 0 && toPit < 260) vT = Math.min(vT, Math.sqrt(38 * 38 + 2 * this.spec.ai.pit * toPit));
    // sottosterzo: volante a fondo e la vettura scivola verso l'esterno della curva -> si alza il piede
    const kc = tr.samples[i].curv;
    const outward = (p.prCG.d - (this.line.off[i] + this.lane)) * Math.sign(kc);
    // (si stacca solo il gas: frenare a metà curva toglierebbe ancora più aderenza)
    const understeer = v > 12 && Math.abs(steer) > 0.95 && outward > 0.6 && Math.abs(kc) > 0.004 && !wrongWay;
    // la linea impara la curva (solo se si è in traiettoria, non in lotta o per un errore)
    // (solo in ingresso e a centro curva, al limite della velocità consigliata: in uscita si allarga per il gas)
    const atLimit = v > prof[i] - 2 && prof[(i + 15) % n] < prof[i] + 3;
    if (understeer && atLimit && outward > 1.8 && !m && !this.attack && Math.abs(this.lane) < 0.8 && !blocker) this.line.learn(i, this.t);
    else if (!understeer && Math.abs(steer) < 0.8 && v > 0.97 * prof[(i + look) % n]) this.line.relax(i);
    if (this.lineVer !== this.line.version) {
      this.lineVer = this.line.version;
      this.profile = this.line.speedProfile(this.mu, this.brk, 120, this.hs);
      this.buildProfiles();
      this.hurtKey = -1;
    }
    const fastUs = understeer && v > 35;   // in velocità si alza il piede; nei tornanti si impara e basta
    if (fastUs && outward > 2.2) vT = Math.min(vT, v - 2);
    vT = Math.min(vT, vCap);
    if (this.sc) vT = Math.min(vT, this.sc.vCap);
    let throttle = 0, brake = 0, tc = true, abs = true;
    // gas e freno dosati (niente strappi a metà curva, che farebbero perdere il posteriore)
    const err = vT - v;
    if (err > 1) throttle = 1;
    else if (err > -2) throttle = Math.max(0.15, Math.min(1, 0.45 + 0.3 * err));
    else brake = Math.min(1, (-err - 1) / 2.5);
    if (fastUs) throttle = Math.min(throttle, outward > 1.4 ? 0 : 0.3);
    else if (understeer && outward > 0.8) throttle = Math.min(throttle, Math.max(0.25, 1.1 - 0.3 * outward));   // uscita lenta: gas dosato
    // sta finendo largo verso il cordolo esterno: niente gas (e un filo di freno) finché il muso non torna a girare,
    // altrimenti sul cordolo alto si gira da sola
    if (!wrongWay && Math.abs(kc) > 0.004 && v > 12 && outward > 2 && !(m && m.type === 'wide')) {
      const pr0 = p.prCG, sm0 = tr.samples[pr0.i], edge = (pr0.d > 0 ? sm0.hwL : sm0.hwR) ?? sm0.hw;
      throttle = 0;
      if (outward > 3 || Math.abs(pr0.d) > edge - 1) { brake = Math.max(brake, 0.25); }
    }
    if (m && m.type === 'lock' && brake > 0) { brake = 1; abs = false; }
    // troppo gas in uscita: ma mai addosso a chi è davanti
    if (m && m.type === 'power' && !(blocker && bestGap < 30 && vT <= vCap)) { throttle = 1; brake = 0; tc = false; }
    else if (m && m.type === 'power') tc = false;
    // partenza: tempo di reazione
    if (raceT < this.launchDelay) { throttle = 0; brake = 0; }

    // bloccato (in testacoda, contro un muro): si riparte
    if (raceT > 3 && v < 1.5) this.stuck += dt; else this.stuck = 0;
    // perso lontano dalla pista (vie di fuga larghe, prato): dopo un po' si rimette in pista
    const prL = this.phys.prCG, sL = this.phys.track.samples[prL.i];
    if (raceT > 3 && Math.abs(prL.d) > ((prL.d > 0 ? sL.hwL : sL.hwR) ?? sL.hw) + 7) this.lost = (this.lost || 0) + dt; else this.lost = 0;
    const needRescue = this.stuck > 3.5 || this.lost > 8;
    if (needRescue) this.lost = 0;
    if (needRescue) { this.stuck = 0; this.mistake = null; this.attack = null; this.lane = this.laneTarget = 0; }

    return { throttle, brake, steer, shiftUp: false, shiftDown: false, autoGear: true, tc, abs, needRescue };
  }
}

function mulberry(a) {
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

function rnd(seed) { const x = Math.sin(seed * 12.9898) * 43758.5453; return x - Math.floor(x); }
