// Interfaccia di gioco
import * as THREE from 'three';
import { WEAPONS, RARITY, AMMO, HEALS } from './items.js';
import { POIS, HALF } from './terrain.js';
import { COST } from './build.js';

const $ = id => document.getElementById(id);
const ICON = { ar: '▬▬▮', smg: '▬▮▮', shotgun: '▬▬▬╸', sniper: '━━╋━', pistol: '▬▮' };

export class HUD {
  constructor(game) {
    this.game = game;
    this.el = $('hud');
    this.floats = []; this.feed = [];
    this.mini = $('minimap').getContext('2d');
    this.big = $('bigmap-canvas').getContext('2d');
    this.mapImg = this.renderMapImage();
    this.hotbar = $('hotbar');
    this.slotEls = [];
    for (let i = -1; i < 5; i++) {
      const d = document.createElement('div'); d.className = 'slot'; d.dataset.i = i;
      d.innerHTML = `<span class="k">${i < 0 ? 'F' : i + 1}</span><span class="ic"></span><span class="nm"></span><span class="mg"></span>`;
      d.addEventListener('pointerdown', e => { e.stopPropagation(); this.game.player.selectSlot(i); });
      this.hotbar.appendChild(d); this.slotEls.push(d);
    }
    this.hitT = 0; this.dmgT = 0; this.bannerT = 0;
    this.lastSig = '';
  }

  renderMapImage() {
    const S = 512, cv = document.createElement('canvas'); cv.width = cv.height = S;
    const c = cv.getContext('2d'), img = c.createImageData(S, S), T = this.game.world.terrain;
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const x = -HALF + (i + 0.5) / S * 2 * HALF, z = -HALF + (j + 0.5) / S * 2 * HALF;
      const h = T.height(x, z), k = (j * S + i) * 4;
      let r, g, b;
      if (h < 0) { const d = Math.min(1, -h / 12); r = 40 - d * 20; g = 120 - d * 40; b = 170 - d * 30; }
      else if (h < 2.4) { r = 215; g = 196; b = 140; }
      else { const ny = T.normalY(x, z); const s = Math.min(1, h / 50); r = 95 + s * 60; g = 150 - s * 20; b = 70 + s * 40; if (ny < 0.75) { r = 140; g = 132; b = 120; } }
      // ombreggiatura
      const sh = (T.height(x - 2, z - 2) - h) * 0.06; r -= sh * 255; g -= sh * 255; b -= sh * 255;
      img.data[k] = r; img.data[k + 1] = g; img.data[k + 2] = b; img.data[k + 3] = 255;
    }
    c.putImageData(img, 0, 0);
    // costruzioni
    c.fillStyle = 'rgba(70,60,55,.75)';
    for (const b of this.game.world.col.boxes) {
      if (b.kind !== 'solid' || b.max.y - b.min.y < 1.5) continue;
      const x0 = (b.min.x + HALF) / (2 * HALF) * S, z0 = (b.min.z + HALF) / (2 * HALF) * S;
      const w = (b.max.x - b.min.x) / (2 * HALF) * S, d = (b.max.z - b.min.z) / (2 * HALF) * S;
      if (w * d > 0.15) c.fillRect(x0, z0, Math.max(w, 0.6), Math.max(d, 0.6));
    }
    return cv;
  }

  w2m(x, z, S, cx, cz, scale) { return [(x - cx) * scale + S / 2, (z - cz) * scale + S / 2]; }

  drawMap(ctx, S, cx, cz, scale, big) {
    const g = this.game, st = g.storm;
    ctx.clearRect(0, 0, S, S);
    ctx.save();
    ctx.fillStyle = '#1d4f6a'; ctx.fillRect(0, 0, S, S);
    const [ox, oz] = this.w2m(-HALF, -HALF, S, cx, cz, scale);
    ctx.drawImage(this.mapImg, ox, oz, 2 * HALF * scale, 2 * HALF * scale);
    // tempesta: tutto fuori dal cerchio è viola
    const [sx, sz] = this.w2m(st.center.x, st.center.y, S, cx, cz, scale);
    ctx.fillStyle = 'rgba(120,50,200,.45)';
    ctx.beginPath(); ctx.rect(0, 0, S, S); ctx.arc(sx, sz, st.radius * scale, 0, Math.PI * 2, true); ctx.fill('evenodd');
    ctx.strokeStyle = '#d7a6ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(sx, sz, st.radius * scale, 0, Math.PI * 2); ctx.stroke();
    const [nx, nz] = this.w2m(st.next.x, st.next.y, S, cx, cz, scale);
    ctx.strokeStyle = '#fff'; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.arc(nx, nz, st.nextR * scale, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    // rotta dell'aereo
    if (g.plane && g.plane.active) {
      const [ax, az] = this.w2m(g.plane.a.x, g.plane.a.z, S, cx, cz, scale), [bx, bz] = this.w2m(g.plane.b.x, g.plane.b.z, S, cx, cz, scale);
      ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 2; ctx.setLineDash([8, 6]); ctx.beginPath(); ctx.moveTo(ax, az); ctx.lineTo(bx, bz); ctx.stroke(); ctx.setLineDash([]);
      const [px, pz] = this.w2m(g.plane.pos.x, g.plane.pos.z, S, cx, cz, scale);
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(px, pz, 4, 0, 7); ctx.fill();
    }
    // nomi dei luoghi
    if (big || scale > 0.5) {
      ctx.font = `bold ${big ? 13 : 10}px system-ui, sans-serif`; ctx.textAlign = 'center';
      for (const p of POIS) {
        const [x, z] = this.w2m(p.x, p.z, S, cx, cz, scale);
        if (x < -50 || x > S + 50 || z < -20 || z > S + 20) continue;
        ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillText(p.name.toUpperCase(), x + 1, z + 1);
        ctx.fillStyle = '#fff'; ctx.fillText(p.name.toUpperCase(), x, z);
      }
    }
    // marcatore
    if (g.player.marker) {
      const [x, z] = this.w2m(g.player.marker.x, g.player.marker.z, S, cx, cz, scale);
      ctx.fillStyle = '#ffd33d'; ctx.beginPath(); ctx.moveTo(x, z); ctx.lineTo(x - 6, z - 14); ctx.lineTo(x + 6, z - 14); ctx.fill();
    }
    // giocatore
    const P = g.player.actor;
    const [px, pz] = this.w2m(P.pos.x, P.pos.z, S, cx, cz, scale);
    ctx.save(); ctx.translate(px, pz); ctx.rotate(-g.player.camYaw);
    ctx.fillStyle = '#ffe14d'; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(6, 6); ctx.lineTo(0, 3); ctx.lineTo(-6, 6); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    ctx.restore();
  }

  floatText(pos, text, color = '#fff', small = false, big = false) {
    const d = document.createElement('div'); d.className = 'float' + (small ? ' small' : '') + (big ? ' big' : '');
    d.textContent = text; d.style.color = color;
    $('floats').appendChild(d);
    this.floats.push({ d, p: pos.clone(), t: 0, dx: (Math.random() - 0.5) * 30 });
  }

  hitmarker(head, kill) {
    const h = $('hitmarker'); h.className = kill ? 'kill' : head ? 'head' : '';
    this.hitT = 0.18; h.style.opacity = 1;
  }

  damageFrom(angle) {
    const d = document.createElement('div'); d.className = 'dmgdir';
    d.style.transform = `translate(-50%,-50%) rotate(${angle}rad) translateY(-110px)`;
    $('dmgdirs').appendChild(d); setTimeout(() => d.remove(), 900);
    this.dmgT = 0.5;
  }

  killfeed(html) {
    const d = document.createElement('div'); d.className = 'feed'; d.innerHTML = html;
    const f = $('killfeed'); f.prepend(d);
    while (f.children.length > 6) f.lastChild.remove();
    setTimeout(() => d.classList.add('fade'), 6000); setTimeout(() => d.remove(), 7000);
  }

  banner(text, color = '#fff', time = 3) {
    const b = $('banner'); b.textContent = text; b.style.color = color; b.style.opacity = 1; this.bannerT = time;
  }

  elim(text) {
    const e = $('elim'); e.innerHTML = text; e.classList.remove('show'); void e.offsetWidth; e.classList.add('show');
  }

  update(dt) {
    const g = this.game, P = g.player, A = P.actor;
    // barre
    $('hpbar').style.width = A.hp + '%'; $('hpnum').textContent = Math.ceil(A.hp);
    $('shbar').style.width = A.shield + '%'; $('shnum').textContent = Math.ceil(A.shield);
    $('alive').textContent = g.aliveCount(); $('kills').textContent = A.kills;
    const st = g.storm, tl = Math.max(0, Math.ceil(st.timeLeft()));
    $('stormt').textContent = `${st.state === 'wait' ? '⏳' : '🌀'} ${Math.floor(tl / 60)}:${String(tl % 60).padStart(2, '0')}`;
    $('mats').textContent = A.mats;
    for (const k in HEALS) { const e = $('h_' + k); if (e) { e.textContent = A.heals[k]; e.parentElement.classList.toggle('off', !A.heals[k]); } }
    // hotbar
    const sig = JSON.stringify([A.slots, A.cur, A.ammo]);
    if (sig !== this.lastSig) {
      this.lastSig = sig;
      this.slotEls.forEach((el, k) => {
        const i = k - 1, w = i < 0 ? null : A.slots[i];
        el.classList.toggle('sel', A.cur === i && !P.buildType);
        el.style.setProperty('--rc', w ? RARITY[w.rarity].color : '#556');
        el.classList.toggle('empty', i >= 0 && !w);
        el.querySelector('.ic').textContent = i < 0 ? '⛏' : w ? ICON[w.id] : '';
        el.querySelector('.nm').textContent = i < 0 ? 'Piccone' : w ? WEAPONS[w.id].name : '';
        el.querySelector('.mg').textContent = w ? w.mag : '';
      });
    }
    const w = A.weapon;
    if (w) { const d = WEAPONS[w.id]; $('ammo').innerHTML = `<b>${w.mag}</b> / ${A.ammo[d.ammo]} <small>${AMMO[d.ammo].short}</small>`; $('ammo').style.display = ''; }
    else $('ammo').style.display = 'none';
    // costruzione
    $('buildbar').style.display = P.buildType ? '' : 'none';
    if (P.buildType) for (const k of ['wall', 'floor', 'ramp']) $('b_' + k).classList.toggle('sel', P.buildType === k);
    $('buildcost').textContent = `${COST} legno`;
    // barra di progresso (cura/ricarica)
    const pr = $('progress');
    if (A.healing) { pr.style.display = ''; pr.querySelector('span').textContent = HEALS[A.healing].name; pr.querySelector('i').style.width = (100 * (1 - A.healT / HEALS[A.healing].time)) + '%'; }
    else if (A.reloadT > 0 && w) { pr.style.display = ''; pr.querySelector('span').textContent = 'Ricarica'; pr.querySelector('i').style.width = (100 * (1 - A.reloadT / WEAPONS[w.id].reload)) + '%'; }
    else pr.style.display = 'none';
    // mirino
    const ch = $('crosshair');
    const spread = A.weapon ? ((A.ads ? WEAPONS[A.weapon.id].ads : WEAPONS[A.weapon.id].hip) + A.bloom) * (Math.hypot(A.vel.x, A.vel.z) > 0.5 ? 1.35 : 1) * (A.crouch ? 0.75 : 1) : 0.01;
    const px = Math.max(4, Math.tan(spread) / Math.tan(g.camera.fov * Math.PI / 360) * innerHeight / 2);
    ch.style.setProperty('--gap', px + 'px');
    const scoped = A.ads && w && WEAPONS[w.id].scope && P.adsK > 0.9;
    $('scope').style.display = scoped ? '' : 'none';
    ch.style.display = (scoped || A.state !== 'ground') ? 'none' : '';
    ch.classList.toggle('shotgun', !!(w && WEAPONS[w.id].pellets > 1));
    // hitmarker
    if (this.hitT > 0) { this.hitT -= dt; if (this.hitT <= 0) $('hitmarker').style.opacity = 0; }
    // vignetta
    const out = st.outside(A.pos) && A.alive;
    $('stormvig').style.opacity = out ? 1 : 0;
    this.dmgT = Math.max(0, this.dmgT - dt);
    $('dmgvig').style.opacity = Math.max(this.dmgT * 1.6, A.hp < 30 && A.alive ? 0.35 + Math.sin(g.time * 5) * 0.15 : 0);
    // banner
    if (this.bannerT > 0) { this.bannerT -= dt; if (this.bannerT <= 0) $('banner').style.opacity = 0; }
    // testo dell'aereo
    $('planehint').style.display = A.state === 'plane' ? '' : 'none';
    if (A.state === 'fall') $('planehint').style.display = 'none';
    $('altitude').style.display = (A.state === 'fall' || A.state === 'glide') ? '' : 'none';
    if (A.state === 'fall' || A.state === 'glide') $('altitude').textContent = Math.max(0, Math.round(A.pos.y - g.world.terrain.height(A.pos.x, A.pos.z))) + ' m';
    // bussola
    const deg = ((-P.camYaw * 180 / Math.PI) % 360 + 360) % 360;
    $('compass-strip').style.transform = `translateX(${-deg * 3}px)`;
    // minimappa
    this.drawMap(this.mini, 180, A.pos.x, A.pos.z, 0.75, false);
    if (P.bigMap) {
      const S = Math.min(innerWidth, innerHeight) * 0.86;
      const cv = $('bigmap-canvas'); if (cv.width !== Math.round(S)) { cv.width = cv.height = Math.round(S); }
      this.drawMap(this.big, cv.width, 0, 0, cv.width / (2 * HALF), true);
    }
    // numeri fluttuanti
    const v = new THREE.Vector3();
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const f = this.floats[i]; f.t += dt;
      v.copy(f.p); v.y += f.t * 0.8; v.project(g.camera);
      if (v.z > 1 || f.t > 0.9) { f.d.remove(); this.floats.splice(i, 1); continue; }
      f.d.style.transform = `translate(${(v.x * 0.5 + 0.5) * innerWidth + f.dx * f.t}px, ${(-v.y * 0.5 + 0.5) * innerHeight}px) translate(-50%,-50%) scale(${1 + Math.max(0, 0.15 - f.t) * 3})`;
      f.d.style.opacity = f.t > 0.6 ? (0.9 - f.t) / 0.3 : 1;
    }
    // suggerimento interazione
    const pe = $('prompt');
    if (P.near && A.state === 'ground') {
      pe.style.display = '';
      pe.innerHTML = P.nearLabel;
    } else pe.style.display = 'none';
  }
}
