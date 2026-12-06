import { fmtTime, fmtGap } from '../game/LapTimer';
import type { Track } from '../game/Track';

export interface StandingRow { pos: number; code: string; color: string; gap: string; player: boolean; out?: boolean }
export interface HudState {
  speed: number; gear: number; rpm: number; rpmMax: number; throttle: number; brake: number;
  lap: number; laps: number; lapTime: number; best: number | null; last: number | null;
  delta: number | null; sectors: { time: number | null; state: 'none' | 'purple' | 'green' | 'yellow' }[];
  sector: number; position: number; total: number; valid: boolean;
  drs: 'off' | 'available' | 'open'; standings: StandingRow[];
  cars: { x: number; z: number; color: string; player: boolean; ghost?: boolean }[];
  cameraName: string;
}

const el = (tag: string, cls = '', html = '') => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  return e;
};

/** HUD in stile grafica TV ufficiale: torre delle posizioni, cronometro con settori, tachimetro, minimappa. */
export class Hud {
  root: HTMLElement;
  private tower: HTMLElement;
  private towerRows: HTMLElement;
  private lapBox: HTMLElement;
  private speedEl: HTMLElement; private gearEl: HTMLElement; private leds: HTMLElement[] = [];
  private drsEl: HTMLElement; private thr: HTMLElement; private brk: HTMLElement;
  private lapNum: HTMLElement; private timeEl: HTMLElement; private deltaEl: HTMLElement; private bestEl: HTMLElement;
  private secEls: HTMLElement[] = [];
  private posEl: HTMLElement;
  private map: HTMLCanvasElement; private mapBg: HTMLCanvasElement | null = null;
  private toast: HTMLElement; private toastTimer = 0;
  private lights: HTMLElement; private lightEls: HTMLElement[] = [];
  private camEl: HTMLElement;
  private mapXf = { s: 1, ox: 0, oz: 0, rot: 0 };

  constructor(parent: HTMLElement, private track: Track, private trackName: string) {
    this.root = el('div', 'hud');
    parent.appendChild(this.root);

    // torre delle posizioni
    this.tower = el('div', 'tower');
    this.tower.appendChild(el('div', 'tower-head', `<span class="f1mark">F1</span><span class="lapcount"></span>`));
    this.towerRows = el('div', 'tower-rows');
    this.tower.appendChild(this.towerRows);
    this.root.appendChild(this.tower);

    // giro e tempi
    this.lapBox = el('div', 'lapbox');
    this.lapBox.innerHTML = `
      <div class="lb-head"><span class="lb-track">${trackName}</span><span class="lb-lap"></span></div>
      <div class="lb-time"><span class="lb-cur">0:00.000</span><span class="lb-delta"></span></div>
      <div class="lb-sectors"><div class="sec"><b>S1</b><span></span></div><div class="sec"><b>S2</b><span></span></div><div class="sec"><b>S3</b><span></span></div></div>
      <div class="lb-best"><span>MIGLIOR GIRO</span><span class="lb-bestv">--:--.---</span></div>`;
    this.root.appendChild(this.lapBox);
    this.lapNum = this.lapBox.querySelector('.lb-lap')!;
    this.timeEl = this.lapBox.querySelector('.lb-cur')!;
    this.deltaEl = this.lapBox.querySelector('.lb-delta')!;
    this.bestEl = this.lapBox.querySelector('.lb-bestv')!;
    this.secEls = [...this.lapBox.querySelectorAll<HTMLElement>('.sec')];

    // posizione grande
    this.posEl = el('div', 'bigpos');
    this.root.appendChild(this.posEl);

    // tachimetro
    const dash = el('div', 'dash');
    const ledRow = el('div', 'leds');
    for (let i = 0; i < 15; i++) { const l = el('i'); ledRow.appendChild(l); this.leds.push(l); }
    dash.appendChild(ledRow);
    const mid = el('div', 'dash-mid');
    this.speedEl = el('div', 'speed', '0');
    this.gearEl = el('div', 'gear', 'N');
    mid.append(el('div', 'speed-wrap'), this.gearEl);
    mid.firstElementChild!.append(this.speedEl, el('small', '', 'KM/H'));
    dash.appendChild(mid);
    const pedals = el('div', 'pedals');
    this.thr = el('i', 'thr'); this.brk = el('i', 'brk');
    pedals.append(el('div', 'ped', '').appendChild(this.brk).parentElement!, el('div', 'ped', '').appendChild(this.thr).parentElement!);
    dash.appendChild(pedals);
    this.drsEl = el('div', 'drs', 'DRS');
    dash.appendChild(this.drsEl);
    this.root.appendChild(dash);

    // minimappa
    this.map = el('canvas', 'minimap') as HTMLCanvasElement;
    this.map.width = 440; this.map.height = 440;
    this.root.appendChild(this.map);

    this.toast = el('div', 'toast');
    this.root.appendChild(this.toast);
    this.camEl = el('div', 'camname');
    this.root.appendChild(this.camEl);

    // semafori di partenza
    this.lights = el('div', 'startlights');
    for (let i = 0; i < 5; i++) {
      const col = el('div', 'sl-col');
      for (let r = 0; r < 2; r++) { const b = el('i'); col.appendChild(b); }
      this.lights.appendChild(col); this.lightEls.push(col);
    }
    this.root.appendChild(this.lights);
    this.buildMap();
  }

  private buildMap() {
    const S = this.track.samples;
    const b = this.track.bounds();
    const W = this.map.width, pad = 30;
    const sc = Math.min((W - pad * 2) / (b.maxX - b.minX), (W - pad * 2) / (b.maxZ - b.minZ));
    this.mapXf = { s: sc, ox: (W - (b.maxX - b.minX) * sc) / 2 - b.minX * sc, oz: (W - (b.maxZ - b.minZ) * sc) / 2 - b.minZ * sc, rot: 0 };
    const c = document.createElement('canvas'); c.width = W; c.height = W;
    const x = c.getContext('2d')!;
    x.lineJoin = 'round'; x.lineCap = 'round';
    const path = () => { x.beginPath(); S.forEach((p, i) => { const [u, v] = this.mapPt(p.x, p.z); i ? x.lineTo(u, v) : x.moveTo(u, v); }); x.closePath(); };
    path(); x.strokeStyle = 'rgba(0,0,0,0.55)'; x.lineWidth = 16; x.stroke();
    path(); x.strokeStyle = '#e9edf2'; x.lineWidth = 7; x.stroke();
    // zone DRS
    x.strokeStyle = '#00d26a'; x.lineWidth = 7;
    for (const z of this.track.meta.drs) {
      x.beginPath();
      const len = this.track.ahead(z.start, z.end);
      for (let d = 0; d <= len; d += 8) { const f = this.track.frameAt(z.start + d); const [u, v] = this.mapPt(f.x, f.z); d ? x.lineTo(u, v) : x.moveTo(u, v); }
      x.stroke();
    }
    // linea del via
    const f0 = this.track.frameAt(0);
    const [u0, v0] = this.mapPt(f0.x + f0.nx * 14, f0.z + f0.nz * 14), [u1, v1] = this.mapPt(f0.x - f0.nx * 14, f0.z - f0.nz * 14);
    x.strokeStyle = '#ff1e1e'; x.lineWidth = 5; x.beginPath(); x.moveTo(u0, v0); x.lineTo(u1, v1); x.stroke();
    this.mapBg = c;
  }

  private mapPt(x: number, z: number): [number, number] {
    return [x * this.mapXf.s + this.mapXf.ox, z * this.mapXf.s + this.mapXf.oz];
  }

  showToast(html: string, secs = 2.5, cls = '') {
    this.toast.innerHTML = html;
    this.toast.className = 'toast show ' + cls;
    this.toastTimer = secs;
  }

  setLights(on: number, visible: boolean) {
    this.lights.classList.toggle('show', visible);
    this.lightEls.forEach((c, i) => c.classList.toggle('on', i < on));
  }

  setVisible(v: boolean) { this.root.style.display = v ? '' : 'none'; }

  update(dt: number, st: HudState) {
    if (this.toastTimer > 0) { this.toastTimer -= dt; if (this.toastTimer <= 0) this.toast.classList.remove('show'); }
    this.speedEl.textContent = String(Math.round(st.speed));
    this.gearEl.textContent = st.gear === 0 ? 'R' : String(st.gear);
    const r = Math.max(0, (st.rpm - 7000) / (st.rpmMax - 7000));
    const lit = Math.round(r * 15);
    const flash = st.rpm > st.rpmMax * 0.97 && Math.floor(performance.now() / 70) % 2 === 0;
    this.leds.forEach((l, i) => { l.className = i < lit ? (flash ? 'f' : i < 5 ? 'g' : i < 10 ? 'r' : 'b') : ''; });
    this.thr.style.height = `${st.throttle * 100}%`;
    this.brk.style.height = `${st.brake * 100}%`;
    this.drsEl.className = 'drs ' + st.drs;

    this.lapNum.textContent = st.laps > 0 ? `GIRO ${Math.min(st.laps, Math.max(1, st.lap))}/${st.laps}` : `GIRO ${Math.max(1, st.lap)}`;
    this.timeEl.textContent = fmtTime(st.lapTime, 3);
    this.timeEl.classList.toggle('invalid', !st.valid);
    if (st.delta === null) { this.deltaEl.textContent = ''; this.deltaEl.className = 'lb-delta'; }
    else { this.deltaEl.textContent = fmtGap(st.delta); this.deltaEl.className = 'lb-delta ' + (st.delta <= 0 ? 'neg' : 'pos'); }
    this.bestEl.textContent = fmtTime(st.best);
    st.sectors.forEach((s, i) => {
      const e = this.secEls[i];
      e.className = `sec ${s.state} ${i === st.sector ? 'active' : ''}`;
      e.querySelector('span')!.textContent = s.time != null ? s.time.toFixed(3) : '';
    });
    this.posEl.innerHTML = st.total > 1 ? `<b>P${st.position}</b><small>/${st.total}</small>` : '';
    (this.tower.querySelector('.lapcount') as HTMLElement).textContent = st.laps > 0 ? `GIRO ${Math.min(st.laps, Math.max(1, st.lap))}/${st.laps}` : 'PROVA A TEMPO';
    this.tower.style.display = st.standings.length > 1 ? '' : 'none';
    this.renderTower(st.standings);
    this.camEl.textContent = st.cameraName;
    this.drawMap(st.cars);
  }

  private towerCache = '';
  private renderTower(rows: StandingRow[]) {
    const key = rows.map((r) => r.code + r.gap + r.player).join('|');
    if (key === this.towerCache) return;
    this.towerCache = key;
    this.towerRows.innerHTML = rows.map((r) => `
      <div class="trow ${r.player ? 'me' : ''} ${r.out ? 'out' : ''}">
        <span class="tp">${r.pos}</span><span class="tc" style="background:${r.color}"></span>
        <span class="tn">${r.code}</span><span class="tg">${r.gap}</span>
      </div>`).join('');
  }

  private drawMap(cars: HudState['cars']) {
    const x = this.map.getContext('2d')!;
    x.clearRect(0, 0, this.map.width, this.map.height);
    if (this.mapBg) x.drawImage(this.mapBg, 0, 0);
    const sorted = [...cars].sort((a, b) => Number(a.player) - Number(b.player));
    for (const c of sorted) {
      const [u, v] = this.mapPt(c.x, c.z);
      x.beginPath(); x.arc(u, v, c.player ? 11 : 8, 0, Math.PI * 2);
      x.fillStyle = c.ghost ? 'rgba(200,120,255,0.7)' : c.color; x.fill();
      x.lineWidth = c.player ? 4 : 2.5; x.strokeStyle = c.player ? '#ffffff' : 'rgba(0,0,0,0.7)'; x.stroke();
    }
  }
}
