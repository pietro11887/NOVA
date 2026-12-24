// VIBRAZIONE: quello che sente la vettura, nelle mani (telefono, telefono usato come volante, controller del PC).
// Ogni fotogramma si calcola quanto deve vibrare (0..1) e con che ritmo, da: cordoli, ruote bloccate in frenata, ABS che
// pulsa, gomme che slittano, erba e ghiaia, limitatore; gli urti danno un colpo singolo più lungo quanto più forte.
// Il motorino del telefono è solo acceso/spento: l'intensità diventa la durata degli impulsi (ogni 70 ms).
// iPhone: Safari non ha la vibrazione per le pagine web; da iOS 18 si usa il "tic" dell'interruttore di sistema
// (un interruttore nascosto premuto dal gioco): solo colpetti brevi, per urti e cordoli.
const iosTick = (() => {
  let lab = null;
  return () => {
    try {
      if (!lab) {
        lab = document.createElement('label'); lab.style.cssText = 'position:fixed;left:-99px;top:-99px;width:1px;height:1px;overflow:hidden;opacity:0';
        const inp = document.createElement('input'); inp.type = 'checkbox'; inp.setAttribute('switch', ''); lab.appendChild(inp); document.body.appendChild(lab);
      }
      lab.click();
    } catch (e) { /* niente */ }
  };
})();
const canVibrate = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
const isIOS = typeof navigator !== 'undefined' && /iP(hone|ad|od)/.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export class Haptics {
  // out(ms, strong, weak): chi fa vibrare (telefono, volante, controller); null = il telefono di chi gioca
  constructor(out = null) { this.out = out; this.acc = 0; this.block = 0; this.phase = 0; this.lastI = 0; }
  static get supported() { return canVibrate || isIOS; }
  play(ms, strong = 1, weak = 0.6, kind = 'tick') {
    if (this.out) { this.out(ms, strong, weak, kind); return; }
    if (canVibrate) { try { navigator.vibrate(Math.round(ms)); } catch (e) { /* niente */ } }
    else if (isIOS && ms >= 12) iosTick();
  }
  // urto: un colpo solo (più lungo e forte quanto più forte l'urto)
  hit(impact) {
    if (!(impact > 1.5)) return;
    const ms = Math.min(450, 35 + impact * 16);
    this.play(ms, Math.min(1, impact / 18), Math.min(1, impact / 12), 'hit');
    this.block = ms / 1000;
  }
  // ogni fotogramma (in gara): phys = fisica della vettura, inp = comandi (freno, abs)
  update(dt, phys, inp, surfOff) {
    if (this.block > 0) { this.block -= dt; return; }
    const sp = phys.speed || 0, W = phys.wheels || [];
    let I = 0, rhythm = 1;
    // cordoli: tremolio a ritmo, più forte più vai forte
    const kerb = Math.min(1, (phys.kerbVibe || 0) * 1.2) * Math.min(1, sp / 15);
    if (kerb > 0.05) { I = Math.max(I, 0.35 + 0.5 * kerb); rhythm = 0.5; }
    // ruote bloccate in frenata (senza ABS) o ABS che pulsa
    const brake = inp ? inp.brake || 0 : 0;
    let lock = 0; for (const w of W) if ((w.slipRatio || 0) < -0.16 && (w.fmax || 0) > 0) lock++;
    if (brake > 0.3 && sp > 5 && lock) { if (inp && inp.abs) { I = Math.max(I, 0.45); rhythm = 0.35; } else I = Math.max(I, 0.55 + 0.1 * lock); }
    // gomme che slittano (stai perdendo la macchina): vibrazione che cresce con lo slittamento
    let sg = 0; for (const w of W) sg = Math.max(sg, (w.fmax || 0) > 0 ? w.sg || 0 : 0);
    if (sg > 0.16 && sp > 6) I = Math.max(I, Math.min(0.6, (sg - 0.16) * 3));
    // erba e ghiaia: scossoni irregolari
    if (surfOff > 0 && sp > 3) { I = Math.max(I, (0.25 + 0.35 * surfOff) * Math.min(1, sp / 12) * (0.6 + Math.random() * 0.8)); rhythm = 0.7; }
    // limitatore: colpetti leggeri
    if (phys.limiter && sp > 2) I = Math.max(I, 0.22);
    this.lastI = I;
    // impulsi: il motorino dei telefoni non si sente sotto i ~35 ms, quindi impulsi di almeno 40 ms, più lunghi con
    // l'intensità, ripetuti ogni 90–140 ms (i cordoli più fitti: tremolio a ritmo)
    this.acc += dt;
    const period = rhythm < 0.6 ? 0.09 : rhythm < 0.9 ? 0.11 : 0.14;
    if (this.acc < period) return;
    this.acc = 0;
    if (I < 0.08) return;
    this.play(Math.min(period * 1000 * 0.8, 40 + I * 60), I, Math.min(1, I * 1.2));
  }
}

// vibrazione del telefono (o tic su iPhone)
export function buzz(ms) { if (canVibrate) { try { navigator.vibrate(Math.round(ms)); } catch (e) { /* niente */ } } else if (isIOS && ms >= 12) iosTick(); }
// vibrazione di un controller (indice in navigator.getGamepads(); null = il primo collegato)
export function padRumble(slot, ms, strong, weak) {
  try {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const p = slot != null ? pads[slot] : [...pads].find(Boolean);
    const a = p && (p.vibrationActuator || (p.hapticActuators && p.hapticActuators[0]));
    if (a && a.playEffect) a.playEffect('dual-rumble', { duration: Math.round(ms), strongMagnitude: Math.min(1, strong), weakMagnitude: Math.min(1, weak) });
    else if (a && a.pulse) a.pulse(Math.min(1, strong), Math.round(ms));
  } catch (e) { /* niente */ }
}
