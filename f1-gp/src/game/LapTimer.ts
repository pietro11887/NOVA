/** Cronometro di una vettura: giri, settori, giro valido (limiti della pista). */
export class LapTimer {
  laps = 0;                 // giri completati
  lapStart = 0;
  sector = 0;
  sectorStart = 0;
  current: number[] = [];   // tempi dei settori del giro in corso
  last: number | null = null;
  lastSectors: number[] = [];
  best: number | null = null;
  bestSectors: (number | null)[] = [null, null, null];
  valid = true;
  started = false;
  autoStart = false;       // prova a tempo: parte al primo passaggio sul traguardo
  private prevS = -1;
  onLap?: (time: number, valid: boolean, sectors: number[]) => void;
  onSector?: (idx: number, time: number) => void;

  constructor(private length: number, private bounds: [number, number]) {}

  start(time: number) {
    this.started = true; this.lapStart = time; this.sectorStart = time; this.sector = 0; this.current = []; this.valid = true;
  }

  invalidate() { this.valid = false; }

  update(time: number, s: number) {
    if (this.prevS < 0) { this.prevS = s; return; }
    const prev = this.prevS;
    this.prevS = s;
    const crossed = prev > this.length - 150 && s < 150;
    if (!this.started) { if (crossed && this.autoStart) this.start(time); return; }
    // traguardo
    if (crossed) {
      this.closeSector(time, 2);
      const lapTime = time - this.lapStart;
      this.laps++;
      this.last = lapTime;
      this.lastSectors = this.current.slice();
      if (this.valid && (this.best === null || lapTime < this.best)) this.best = lapTime;
      this.onLap?.(lapTime, this.valid, this.lastSectors);
      this.lapStart = time; this.sectorStart = time; this.sector = 0; this.current = []; this.valid = true;
      return;
    }
    for (let k = 0; k < 2; k++) {
      const b = this.bounds[k];
      if (this.sector === k && prev < b && s >= b && s - prev < 100) this.closeSector(time, k);
    }
  }

  private closeSector(time: number, k: number) {
    if (this.sector !== k) return;
    const t = time - this.sectorStart;
    this.current[k] = t;
    if (this.valid && (this.bestSectors[k] === null || t < this.bestSectors[k]!)) this.bestSectors[k] = t;
    this.onSector?.(k, t);
    this.sector = k + 1;
    this.sectorStart = time;
  }

  lapTime(time: number) { return this.started ? time - this.lapStart : 0; }
}

export function fmtTime(t: number | null | undefined, dec = 3) {
  if (t == null || !isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(dec).padStart(dec + 3, '0')}`;
}
export function fmtGap(t: number) { return `${t >= 0 ? '+' : '-'}${Math.abs(t).toFixed(3)}`; }
