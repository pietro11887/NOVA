// Suoni sintetizzati con Web Audio (spari, colpi, raccolta, costruzione, tempesta, aereo)
export class Audio {
  constructor(game) {
    this.game = game; this.ctx = null; this.vol = 0.7;
  }

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.master.gain.value = this.vol; this.master.connect(this.ctx.destination);
    const len = this.ctx.sampleRate * 1.5;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    // rumori continui: vento (caduta), tempesta, aereo
    this.wind = this.loopNoise(800, 0); this.stormHum = this.loopNoise(220, 0); this.planeHum = this.loopTone(70, 0);
  }

  loopNoise(freq, gain) {
    const s = this.ctx.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.7;
    const g = this.ctx.createGain(); g.gain.value = gain;
    s.connect(f); f.connect(g); g.connect(this.master); s.start();
    return g;
  }
  loopTone(freq, gain) {
    const o = this.ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = freq;
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 300;
    const g = this.ctx.createGain(); g.gain.value = gain;
    o.connect(f); f.connect(g); g.connect(this.master); o.start();
    return g;
  }

  setLoops(wind, storm, plane) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.wind.gain.setTargetAtTime(wind, t, 0.2);
    this.stormHum.gain.setTargetAtTime(storm, t, 0.3);
    this.planeHum.gain.setTargetAtTime(plane, t, 0.3);
  }

  // posizione -> volume e panoramica rispetto alla camera
  spatial(pos) {
    const cam = this.game.camera;
    if (!pos) return { g: 1, pan: 0 };
    const dx = pos.x - cam.position.x, dy = pos.y - cam.position.y, dz = pos.z - cam.position.z;
    const d = Math.hypot(dx, dy, dz);
    const g = 1 / (1 + d * d / 900);
    const yaw = this.game.player ? this.game.player.camYaw : 0;
    const rx = Math.cos(yaw) * dx - Math.sin(yaw) * dz;
    return { g, pan: Math.max(-1, Math.min(1, rx / (d + 1))), d };
  }

  burst({ dur = 0.15, f0 = 1200, f1 = 300, q = 0.8, gain = 1, type = 'lowpass', tone = 0, toneF = 90, pos = null, delay = 0 }) {
    if (!this.ctx) return;
    const sp = this.spatial(pos); if (sp.g < 0.01) return;
    const t = this.ctx.currentTime + delay + (sp.d ? sp.d / 340 : 0) * 0.5;
    const out = this.ctx.createGain(); out.gain.value = gain * sp.g;
    const pan = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
    if (pan) { pan.pan.value = sp.pan; out.connect(pan); pan.connect(this.master); } else out.connect(this.master);
    const s = this.ctx.createBufferSource(); s.buffer = this.noise;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
    const g = this.ctx.createGain(); g.gain.setValueAtTime(1, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random()); s.stop(t + dur + 0.05);
    if (tone) {
      const o = this.ctx.createOscillator(); o.frequency.setValueAtTime(toneF, t); o.frequency.exponentialRampToValueAtTime(toneF * 0.4, t + dur * 0.8);
      const og = this.ctx.createGain(); og.gain.setValueAtTime(tone, t); og.gain.exponentialRampToValueAtTime(0.001, t + dur * 0.9);
      o.connect(og); og.connect(out); o.start(t); o.stop(t + dur);
    }
  }

  beep(freq, dur, gain = 0.2, type = 'sine', slide = 1, delay = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
    const g = this.ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  }

  shot(kind, pos, own) {
    const p = own ? null : pos;
    const g = own ? 0.9 : 1.6;
    switch (kind) {
      case 'ar': this.burst({ dur: 0.16, f0: 2400, f1: 400, gain: g, tone: 0.6, toneF: 110, pos: p }); break;
      case 'smg': this.burst({ dur: 0.1, f0: 3000, f1: 600, gain: g * 0.8, tone: 0.4, toneF: 140, pos: p }); break;
      case 'shotgun': this.burst({ dur: 0.35, f0: 1800, f1: 150, gain: g * 1.3, tone: 1, toneF: 70, pos: p }); this.burst({ dur: 0.08, f0: 900, f1: 600, q: 5, type: 'bandpass', gain: 0.3, pos: p, delay: 0.45 }); break;
      case 'sniper': this.burst({ dur: 0.6, f0: 3500, f1: 120, gain: g * 1.4, tone: 1, toneF: 60, pos: p }); this.burst({ dur: 0.06, f0: 1500, f1: 900, q: 6, type: 'bandpass', gain: 0.25, pos: p, delay: 0.7 }); break;
      case 'pistol': this.burst({ dur: 0.12, f0: 2600, f1: 500, gain: g * 0.8, tone: 0.4, toneF: 160, pos: p }); break;
    }
  }

  play(k, pos) {
    if (!this.ctx) return;
    switch (k) {
      case 'hit': this.beep(1800, 0.06, 0.12, 'square', 0.8); break;
      case 'head': this.beep(2400, 0.09, 0.15, 'square', 0.9); this.beep(3200, 0.06, 0.08, 'sine', 1, 0.03); break;
      case 'shieldHit': this.beep(1300, 0.08, 0.1, 'triangle', 1.3); break;
      case 'kill': this.beep(660, 0.12, 0.2, 'triangle', 1); this.beep(990, 0.18, 0.2, 'triangle', 1, 0.1); break;
      case 'hurt': this.burst({ dur: 0.2, f0: 300, f1: 80, gain: 0.8, tone: 0.5, toneF: 60 }); break;
      case 'pickup': this.beep(880, 0.08, 0.15, 'sine', 1.5); break;
      case 'equip': this.burst({ dur: 0.08, f0: 1500, f1: 800, q: 4, type: 'bandpass', gain: 0.3 }); break;
      case 'reload': this.burst({ dur: 0.07, f0: 1200, f1: 900, q: 6, type: 'bandpass', gain: 0.35 }); this.burst({ dur: 0.07, f0: 1800, f1: 1400, q: 6, type: 'bandpass', gain: 0.35, delay: 0.5 }); break;
      case 'empty': this.beep(300, 0.04, 0.2, 'square', 1); break;
      case 'swing': this.burst({ dur: 0.18, f0: 600, f1: 2000, q: 2, type: 'bandpass', gain: 0.25 }); break;
      case 'harvest': this.burst({ dur: 0.12, f0: 500, f1: 200, q: 3, type: 'bandpass', gain: 0.8, tone: 0.5, toneF: 180 }); break;
      case 'thud': this.burst({ dur: 0.1, f0: 300, f1: 100, gain: 0.5 }); break;
      case 'build': this.burst({ dur: 0.15, f0: 700, f1: 250, q: 2, type: 'bandpass', gain: 0.6, tone: 0.4, toneF: 200, pos }); break;
      case 'break': this.burst({ dur: 0.4, f0: 1200, f1: 150, gain: 0.9, tone: 0.5, toneF: 90, pos }); break;
      case 'chest': for (let i = 0; i < 4; i++) this.beep(700 + i * 220, 0.2, 0.12, 'sine', 1.2, i * 0.07); break;
      case 'heal': this.beep(500, 0.3, 0.1, 'sine', 1.6); break;
      case 'healed': this.beep(700, 0.1, 0.15, 'sine', 1.2); this.beep(1050, 0.2, 0.15, 'sine', 1.2, 0.09); break;
      case 'glider': this.burst({ dur: 0.4, f0: 300, f1: 1500, q: 1, type: 'bandpass', gain: 0.5 }); break;
      case 'storm': this.beep(110, 1.2, 0.25, 'sawtooth', 0.7); break;
      case 'jump': this.burst({ dur: 0.5, f0: 2000, f1: 400, gain: 0.4 }); break;
      case 'win': [523, 659, 784, 1046].forEach((f, i) => this.beep(f, 0.5, 0.2, 'triangle', 1, i * 0.15)); break;
      case 'lose': [392, 330, 262].forEach((f, i) => this.beep(f, 0.5, 0.2, 'triangle', 1, i * 0.2)); break;
    }
  }
}
