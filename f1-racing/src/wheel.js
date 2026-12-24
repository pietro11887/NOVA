// Il telefono come volante: si collega al gioco aperto sul PC (stesso collegamento delle gare online, codice a parte)
// e manda sterzo (inclinando il telefono), gas, freno e i pulsanti del volante. Il PC rimanda velocità, marcia,
// giri del motore, posizione e giro, e la categoria della vettura: il volante cambia (F1, GT, MotoGP, stradale, kart).
import { Online } from './online.js?v=359';

const $ = id => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
const net = new Online('w');
window.__wheelNet = net;     // (per le prove)
window.__wheelDbg = () => ({ tilt, S, ang: screen.orientation && screen.orientation.angle });
const S = { steer: 0, gas: 0, brake: 0, hand: 0, gasT: 0, brakeT: 0 };
const tilt = { raw: 0, center: 0, ok: false, last: 0, sens: 24 };
let info = { kind: 'gt', g: 'N', v: 0, r: 0, name: '', col: '#ff8a1c', pos: '', lap: '', t: '', cal: 0 };
let kind = null, lastCal = null;

// ---------------------------------------------------------------- collegamento
const qs = new URLSearchParams(location.search);
if (qs.get('c')) $('code').value = qs.get('c').replace(/\D/g, '').slice(0, 4);
const msg = (t, err) => { $('jMsg').textContent = t; $('jMsg').classList.toggle('err', !!err); };
net.onStatus = (t, k) => {
  msg(t, k === 'err');
  const st = $('state');
  st.textContent = k === 'ok' ? '● COLLEGATO' : k === 'err' ? '● ' + t.slice(0, 40) : '● collegamento…';
  st.className = 'pill st' + (k === 'ok' ? ' ok' : k === 'err' ? ' err' : '');
};
net.onMsg = m => {
  if (m.k === 'open') { $('state').textContent = '● COLLEGATO'; $('state').className = 'pill st ok'; }
  else if (m.k === 'lost') { $('state').textContent = '● SCOLLEGATO: riprovo…'; $('state').className = 'pill st err'; setTimeout(() => { if (!net.connected) net.tryConn && net.tryConn(); }, 1500); }
  else if (m.k === 'hv') buzz(m.ms);                      // urto: un colpo
  else if (m.k === 'wi') {
    info = m; hvNow = m.hv || 0;
    if (m.kind !== kind) buildWheel(m.kind);
    if (m.cal !== lastCal) { if (lastCal !== null) recenter(); lastCal = m.cal; }
    paint();
  }
};
$('go').addEventListener('click', start);
$('code').addEventListener('keydown', e => { if (e.key === 'Enter') start(); });
async function start() {
  const code = $('code').value.replace(/\D/g, '');
  if (code.length !== 4) { msg('Il codice ha 4 cifre.', true); return; }
  // iPhone: il permesso per il sensore si chiede da un tocco
  try { if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) await DeviceOrientationEvent.requestPermission(); } catch (e) { /* niente */ }
  try { const el = document.documentElement; await (el.requestFullscreen || el.webkitRequestFullscreen || (() => {})).call(el); } catch (e) { /* niente */ }
  try { await screen.orientation.lock('landscape'); } catch (e) { /* niente */ }
  keepAwake();
  $('join').classList.add('hidden'); $('drive').classList.remove('hidden');
  if (!kind) buildWheel('gt');
  setTimeout(recenter, 400);
  net.join(code);
}
// lo schermo non si spegne mentre fa da volante
let lock = null;
async function keepAwake() { try { if (navigator.wakeLock) { lock = await navigator.wakeLock.request('screen'); } } catch (e) { /* niente */ } }
document.addEventListener('visibilitychange', () => { if (!document.hidden && !$('drive').classList.contains('hidden')) keepAwake(); });
$('quit').addEventListener('click', () => { try { net.close(); } catch (e) { /* niente */ } location.reload(); });
const portrait = () => innerHeight > innerWidth;
const checkRot = () => $('rotate').classList.toggle('hidden', !portrait());
addEventListener('resize', checkRot); checkRot();

// ---------------------------------------------------------------- sensore (come nel gioco: in orizzontale si usa beta)
addEventListener('deviceorientation', e => {
  if (e.beta == null) return;
  const ang = screen.orientation && typeof screen.orientation.angle === 'number' ? screen.orientation.angle : (window.orientation || 0);
  tilt.raw = ang === 90 ? e.beta : ang === 270 || ang === -90 ? -e.beta : e.gamma;
  tilt.ok = true; tilt.last = performance.now();
});
function recenter() { if (tilt.ok && Math.abs(tilt.raw) < 35) tilt.center = tilt.raw; }
$('center').addEventListener('click', () => { recenter(); buzz(20); });
function readTilt() {
  if (!tilt.ok || performance.now() - tilt.last > 1000) return 0;
  let d = tilt.raw - tilt.center; if (d > 180) d -= 360; if (d < -180) d += 360;
  // (MotoGP: zona morta più larga e più inclinazione per tutto sterzo, come nel gioco sul telefono)
  const dz = kind === 'moto' ? 4 : 1.2, sens = kind === 'moto' ? 40 : tilt.sens;
  if (Math.abs(d) < dz) return 0;
  return Math.max(-1, Math.min(1, (d - Math.sign(d) * dz) / sens));
}
const buzz = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) { /* niente */ } };
// vibrazione continua della vettura (cordoli, frenate, slittamenti): intensità dal gioco, impulsi qui ogni 70 ms
let hvNow = 0;
setInterval(() => { if (hvNow > 8 && net.connected) buzz(Math.max(8, hvNow / 100 * 60)); }, 70);

// ---------------------------------------------------------------- pedali (più dita insieme)
function pedal(el, key) {
  const ids = new Set();
  const set = () => { S[key + 'T'] = ids.size ? 1 : 0; el.classList.toggle('on', ids.size > 0); };
  el.addEventListener('pointerdown', e => { ids.add(e.pointerId); try { el.setPointerCapture(e.pointerId); } catch (x) { /* niente */ } set(); if (ids.size === 1) buzz(8); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(ev, e => { ids.delete(e.pointerId); set(); });
}
pedal($('gas'), 'gas'); pedal($('brake'), 'brake');
{
  const h = $('hand'), on = v => { S.hand = v; h.classList.toggle('on', !!v); };
  h.addEventListener('pointerdown', e => { on(1); buzz(10); try { h.setPointerCapture(e.pointerId); } catch (x) { /* niente */ } });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) h.addEventListener(ev, () => on(0));
}

// ---------------------------------------------------------------- invio al PC
let sent = null, sentAt = 0;
let prev = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
  S.steer = readTilt();
  // pedali: mezzo decimo di secondo per arrivare in fondo (come un piede, non un interruttore)
  S.gas += Math.sign(S.gasT - S.gas) * Math.min(Math.abs(S.gasT - S.gas), dt * 9);
  S.brake += Math.sign(S.brakeT - S.brake) * Math.min(Math.abs(S.brakeT - S.brake), dt * 11);
  $('tiltDot').style.left = (50 + S.steer * 50) + '%';
  if (wheelG) wheelG.setAttribute('transform', `rotate(${(S.steer * (kind === 'moto' ? 28 : kind === 'f1' || kind === 'kart' ? 80 : 95)).toFixed(1)} 300 190)`);
  // al PC: fino a 40 volte al secondo (15 tramite il server ponte), solo se cambia qualcosa o ogni 150 ms
  const relay = net.link && net.link.conn && net.link.conn.isRelay;
  const m = { k: 'w', s: +S.steer.toFixed(3), t: +S.gas.toFixed(2), b: +S.brake.toFixed(2), h: S.hand };
  const changed = !sent || m.s !== sent.s || m.t !== sent.t || m.b !== sent.b || m.h !== sent.h;
  if (net.connected && now - sentAt > (relay ? 66 : 25) && (changed || now - sentAt > 150)) { net.send(m); sent = m; sentAt = now; }
}
requestAnimationFrame(loop);
const key = k => { if (net.connected) net.send({ k: 'wk', key: k }); buzz(14); };

// ---------------------------------------------------------------- disegno dei volanti (SVG)
let wheelG = null, ui = {};
const el = (tag, at = {}, parent) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (parent) parent.appendChild(e); return e; };
const txt = (parent, x, y, s, size, at = {}) => { const t = el('text', { x, y, 'text-anchor': 'middle', 'font-size': size, fill: '#fff', 'font-weight': 800, ...at }, parent); t.textContent = s; return t; };
// pulsante tondo del volante (con scritta), manda un tasto al PC
function button(parent, x, y, r, col, label, k, labCol = '#fff') {
  const g = el('g', { class: 'btn' }, parent);
  el('circle', { cx: x, cy: y + 2, r: r + 1.5, fill: '#000', opacity: 0.55 }, g);
  el('circle', { cx: x, cy: y, r, fill: col, stroke: 'rgba(255,255,255,0.35)', 'stroke-width': 1.5 }, g);
  el('circle', { cx: x - r * 0.3, cy: y - r * 0.35, r: r * 0.35, fill: '#fff', opacity: 0.18 }, g);
  txt(g, x, y + 4, label, label.length > 3 ? 9 : 11, { fill: labCol });
  el('circle', { cx: x, cy: y, r: r + 10, fill: 'transparent' }, g);     // (bersaglio più grande per il dito)
  g.addEventListener('pointerdown', e => { e.stopPropagation(); g.classList.add('on'); key(k); setTimeout(() => g.classList.remove('on'), 160); });
  return g;
}
// manopola decorativa con la tacca
function knob(parent, x, y, r, col = '#c9cdd4') {
  el('circle', { cx: x, cy: y, r: r + 3, fill: '#0b0c0f' }, parent);
  el('circle', { cx: x, cy: y, r, fill: 'url(#knob)', stroke: '#000', 'stroke-width': 1 }, parent);
  el('rect', { x: x - 1.5, y: y - r + 2, width: 3, height: r * 0.7, rx: 1.5, fill: col }, parent);
}
// palette del cambio (dietro il volante)
function paddle(parent, x, y, w, h, dir) {
  const g = el('g', { class: 'btn' }, parent);
  el('rect', { x, y, width: w, height: h, rx: 14, fill: 'url(#carbon)', stroke: '#3a3f48', 'stroke-width': 2 }, g);
  txt(g, x + w / 2, y + h / 2 + 9, dir > 0 ? '+' : '−', 30, { fill: '#e8eaee' });
  el('rect', { x: x - 10, y: y - 10, width: w + 20, height: h + 20, fill: 'transparent' }, g);
  g.addEventListener('pointerdown', e => { e.stopPropagation(); key(dir > 0 ? 'ShiftUp' : 'ShiftDown'); g.classList.add('on'); setTimeout(() => g.classList.remove('on'), 140); });
}
// luci dei giri (verdi, rosse, blu) che si accendono con il motore
function leds(parent, x0, x1, y, n, r) {
  ui.leds = [];
  for (let i = 0; i < n; i++) {
    const x = x0 + (x1 - x0) * i / (n - 1), c = i < n / 3 ? 'var(--led-g)' : i < n * 2 / 3 ? 'var(--led-r)' : 'var(--led-b)';
    el('circle', { cx: x, cy: y, r: r + 1.5, fill: '#050507' }, parent);
    ui.leds.push(el('circle', { cx: x, cy: y, r, fill: c, opacity: 0.12 }, parent));
  }
}
// display (marcia grande, velocità, posizione, giro, tempo)
function screenBox(parent, x, y, w, h, style = 'lcd') {
  el('rect', { x: x - 4, y: y - 4, width: w + 8, height: h + 8, rx: 10, fill: '#050608' }, parent);
  el('rect', { x, y, width: w, height: h, rx: 7, fill: style === 'tft' ? 'url(#tft)' : 'url(#lcd)' }, parent);
  const cx = x + w / 2;
  ui.gear = txt(parent, cx, y + h * 0.66, 'N', h * 0.55, { 'font-weight': 900, fill: style === 'tft' ? '#fff' : '#f4f7ff' });
  ui.speed = txt(parent, x + w * 0.17, y + h * 0.42, '0', h * 0.17, { fill: '#9fd3ff' });
  txt(parent, x + w * 0.17, y + h * 0.58, 'KM/H', h * 0.08, { fill: '#6f7f95' });
  ui.pos = txt(parent, x + w * 0.83, y + h * 0.42, '', h * 0.15, { fill: '#ffd25a' });
  txt(parent, x + w * 0.83, y + h * 0.58, 'POS', h * 0.08, { fill: '#6f7f95' });
  ui.lap = txt(parent, x + w * 0.17, y + h * 0.88, '', h * 0.11, { fill: '#cfd6e2' });
  ui.time = txt(parent, x + w * 0.8, y + h * 0.88, '', h * 0.11, { fill: '#cfd6e2' });
}
function defs(svg) {
  const d = el('defs', {}, svg);
  const pat = el('pattern', { id: 'carbon', width: 8, height: 8, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, d);
  el('rect', { width: 8, height: 8, fill: '#16181c' }, pat); el('rect', { width: 4, height: 4, fill: '#23262c' }, pat); el('rect', { x: 4, y: 4, width: 4, height: 4, fill: '#1d2025' }, pat);
  const lg = (id, stops, x2 = 0, y2 = 1) => { const g = el('linearGradient', { id, x1: 0, y1: 0, x2, y2 }, d); stops.forEach(([o, c]) => el('stop', { offset: o, 'stop-color': c }, g)); };
  lg('lcd', [[0, '#0d1a2a'], [1, '#050a12']]);
  lg('tft', [[0, '#151a22'], [1, '#07090d']]);
  lg('grip', [[0, '#2b2e34'], [0.5, '#111316'], [1, '#2b2e34']], 1, 0);
  lg('alc', [[0, '#3a3d44'], [1, '#17191d']]);
  lg('metal', [[0, '#d7dbe2'], [0.5, '#8a9099'], [1, '#c4c9d1']]);
  const rg = el('radialGradient', { id: 'knob' }, d); el('stop', { offset: 0, 'stop-color': '#e9ecf1' }, rg); el('stop', { offset: 1, 'stop-color': '#6c727c' }, rg);
}

function buildWheel(k) {
  kind = k;
  const svg = $('wheel'); svg.innerHTML = ''; ui = {};
  defs(svg);
  const acc = info.col || '#ff8a1c';
  document.documentElement.style.setProperty('--acc', acc);
  $('drive').classList.toggle('moto', k === 'moto');
  $('hand').classList.toggle('hidden', k !== 'road');
  $('gas').querySelector('b').textContent = k === 'moto' ? 'GAS ⟳' : 'GAS';
  $('brake').querySelector('b').textContent = k === 'moto' ? 'FRENO' : 'FRENO';
  wheelG = el('g', {}, svg);
  const W = wheelG;
  if (k === 'f1') {
    // volante di F1: carbonio, due impugnature, luci in alto, display al centro, pulsanti colorati e manopole
    paddle(W, 4, 44, 62, 66, -1); paddle(W, 534, 44, 62, 66, 1);
    el('path', { d: 'M150,78 Q300,52 450,78 L520,108 Q560,140 552,232 Q546,292 504,300 L474,302 Q452,256 424,248 L176,248 Q148,256 126,302 L96,300 Q54,292 48,232 Q40,140 80,108 Z', fill: 'url(#carbon)', stroke: '#30343c', 'stroke-width': 3 }, W);
    for (const s of [-1, 1]) {
      const x = s < 0 ? 66 : 534;
      el('path', { d: s < 0 ? 'M58,128 Q40,180 54,236 Q62,286 100,296 L124,296 Q116,230 112,170 Q110,130 92,116 Z' : 'M542,128 Q560,180 546,236 Q538,286 500,296 L476,296 Q484,230 488,170 Q490,130 508,116 Z', fill: 'url(#grip)' }, W);
      el('rect', { x: x - (s < 0 ? -10 : 14), y: 140, width: 4, height: 110, rx: 2, fill: acc, opacity: 0.9 }, W);
    }
    leds(W, 196, 404, 86, 15, 6);
    screenBox(W, 222, 104, 156, 104);
    button(W, 168, 128, 15, '#1f6fff', 'OT', 'KeyB');
    button(W, 168, 172, 15, '#2a2d33', 'CAM', 'KeyC');
    button(W, 432, 128, 15, '#ffd21e', 'BOX', 'Box', '#111');
    button(W, 432, 172, 15, '#e8202c', 'PAUSA', 'Escape');
    knob(W, 250, 230, 13, acc); knob(W, 300, 228, 10); knob(W, 350, 230, 13, acc);
    button(W, 200, 214, 11, '#2ec46b', 'R', 'KeyR', '#111');
  } else if (k === 'moto') {
    // manubrio della MotoGP: semimanubri con le manopole, cruscotto TFT al centro, blocchetti con i pulsanti
    el('rect', { x: 120, y: 232, width: 360, height: 14, rx: 7, fill: 'url(#metal)' }, W);
    for (const s of [-1, 1]) {
      const g = el('g', { transform: `rotate(${s * 8} ${300 + s * 190} 240)` }, W);
      el('rect', { x: s < 0 ? 30 : 450, y: 222, width: 120, height: 36, rx: 18, fill: 'url(#grip)' }, g);
      for (let i = 0; i < 9; i++) el('rect', { x: (s < 0 ? 40 : 460) + i * 11, y: 224, width: 5, height: 32, rx: 2, fill: '#0b0c0e' }, g);
      el('rect', { x: s < 0 ? 140 : 438, y: 214, width: 22, height: 52, rx: 6, fill: '#1b1d21', stroke: '#30343b' }, g);
      el('path', { d: s < 0 ? 'M150,214 Q110,196 40,206' : 'M450,214 Q490,196 560,206', stroke: 'url(#metal)', 'stroke-width': 7, fill: 'none', 'stroke-linecap': 'round' }, g);
    }
    el('rect', { x: 190, y: 66, width: 220, height: 140, rx: 18, fill: '#0b0c0f', stroke: acc, 'stroke-width': 3 }, W);
    // giri del motore: barra ad arco
    ui.arc = el('path', { d: 'M212,118 Q300,70 388,118', stroke: '#2dff6a', 'stroke-width': 10, fill: 'none', 'stroke-linecap': 'round', 'stroke-dasharray': '200', 'stroke-dashoffset': 200 }, W);
    el('path', { d: 'M212,118 Q300,70 388,118', stroke: 'rgba(255,255,255,0.08)', 'stroke-width': 10, fill: 'none', 'stroke-linecap': 'round' }, W);
    W.appendChild(ui.arc);
    screenBox(W, 206, 112, 188, 84, 'tft');
    button(W, 164, 150, 14, '#2a2d33', 'CAM', 'KeyC');
    button(W, 436, 150, 14, '#e8202c', 'PAUSA', 'Escape');
    paddle(W, 52, 112, 56, 48, -1); paddle(W, 492, 112, 56, 48, 1);
  } else if (k === 'road' || k === 'kart') {
    // volante tondo: stradale (tre razze, clacson al centro) o kart (piccolo, due razze, cronometro in alto)
    const R = k === 'kart' ? 120 : 140;
    if (k === 'road') {
      // cruscotto fisso sopra il volante: si vede attraverso la corona
      el('rect', { x: 205, y: 6, width: 190, height: 90, rx: 14, fill: '#0b0c10', stroke: '#2a2e36' }, $('wheel'));
    }
    el('circle', { cx: 300, cy: 190, r: R, fill: 'none', stroke: '#141518', 'stroke-width': 30 }, W);
    el('circle', { cx: 300, cy: 190, r: R, fill: 'none', stroke: 'url(#alc)', 'stroke-width': 24 }, W);
    el('circle', { cx: 300, cy: 190 - R, r: 3, fill: acc }, W);
    el('rect', { x: 296, y: 190 - R - 14, width: 8, height: 28, rx: 3, fill: acc }, W);
    if (k === 'road') {
      for (const a of [180, 0, 90]) {
        const rad = a * Math.PI / 180, x1 = 300 + Math.cos(rad) * 40, y1 = 190 + Math.sin(rad) * 40, x2 = 300 + Math.cos(rad) * (R - 8), y2 = 190 + Math.sin(rad) * (R - 8);
        el('line', { x1, y1, x2, y2, stroke: '#1c1e23', 'stroke-width': 34, 'stroke-linecap': 'round' }, W);
      }
      el('circle', { cx: 300, cy: 190, r: 56, fill: '#1a1c21', stroke: '#2e3239', 'stroke-width': 2 }, W);
      txt(W, 300, 196, (info.name || '').split(' ')[0].slice(0, 9), 13, { fill: '#c9ced6' });
      button(W, 216, 190, 13, '#2a2d33', 'CAM', 'KeyC');
      button(W, 384, 190, 13, '#e8202c', 'PAUSA', 'Escape');
      button(W, 300, 270, 12, '#d9a400', 'LUCI', 'KeyL', '#111');
      paddle(W, 112, 150, 44, 60, -1); paddle(W, 444, 150, 44, 60, 1);
      screenBox($('wheel'), 214, 14, 172, 74);
    } else {
      el('line', { x1: 190, y1: 210, x2: 410, y2: 210, stroke: '#1c1e23', 'stroke-width': 30, 'stroke-linecap': 'round' }, W);
      screenBox(W, 236, 96, 128, 74);
      button(W, 232, 214, 12, '#2a2d33', 'CAM', 'KeyC');
      button(W, 368, 214, 12, '#e8202c', 'PAUSA', 'Escape');
      paddle(W, 132, 156, 44, 56, -1); paddle(W, 424, 156, 44, 56, 1);
    }
  } else {
    // GT3 / Hypercar / NASCAR: corona a "D" con il fondo piatto, piastra in carbonio, display e tanti pulsanti
    paddle(W, 86, 140, 58, 66, -1); paddle(W, 456, 140, 58, 66, 1);
    el('path', { d: 'M300,48 A148,148 0 0 1 446,212 L430,282 Q424,300 404,300 L196,300 Q176,300 170,282 L154,212 A148,148 0 0 1 300,48 Z', fill: 'none', stroke: '#121316', 'stroke-width': 34, 'stroke-linejoin': 'round' }, W);
    el('path', { d: 'M300,48 A148,148 0 0 1 446,212 L430,282 Q424,300 404,300 L196,300 Q176,300 170,282 L154,212 A148,148 0 0 1 300,48 Z', fill: 'none', stroke: 'url(#alc)', 'stroke-width': 26, 'stroke-linejoin': 'round' }, W);
    el('rect', { x: 296, y: 32, width: 8, height: 30, rx: 3, fill: acc }, W);
    el('path', { d: 'M176,112 L424,112 Q440,112 440,128 L432,232 Q428,262 400,266 L200,266 Q172,262 168,232 L160,128 Q160,112 176,112 Z', fill: 'url(#carbon)', stroke: '#2e3239', 'stroke-width': 2 }, W);
    leds(W, 222, 378, 100, 11, 5);
    screenBox(W, 236, 120, 128, 80);
    button(W, 196, 138, 13, '#ffd21e', 'PIT', 'Box', '#111');
    button(W, 196, 178, 13, '#2a2d33', 'CAM', 'KeyC');
    button(W, 404, 138, 13, '#e6e6e6', 'LUCI', 'KeyL', '#111');
    button(W, 404, 178, 13, '#e8202c', 'PAUSA', 'Escape');
    button(W, 252, 232, 11, '#1f6fff', 'BST', 'KeyB');
    knob(W, 300, 234, 13, acc);
    button(W, 348, 232, 11, '#2ec46b', 'R', 'KeyR', '#111');
  }
  $('carName').textContent = info.name || '';
}

// valori sul display e luci
function paint() {
  if (!ui.gear) return;
  ui.gear.textContent = info.g;
  ui.speed.textContent = String(Math.round(info.v));
  ui.pos.textContent = info.pos || '–';
  ui.lap.textContent = info.lap ? 'GIRO ' + info.lap : '';
  ui.time.textContent = info.t || '';
  const r = Math.max(0, Math.min(1, info.r));
  if (ui.leds) {
    const on = Math.round(Math.max(0, (r - 0.55) / 0.42) * ui.leds.length), flash = r > 0.97 && Math.floor(performance.now() / 90) % 2;
    ui.leds.forEach((l, i) => l.setAttribute('opacity', flash ? 0.15 : i < on ? 1 : 0.12));
  }
  if (ui.arc) { ui.arc.setAttribute('stroke-dashoffset', String(200 * (1 - r))); ui.arc.setAttribute('stroke', r > 0.92 ? '#ff2a2a' : r > 0.75 ? '#ffd21e' : '#2dff6a'); }
  if (info.name && $('carName').textContent !== info.name) $('carName').textContent = info.name;
}

// niente zoom della pagina: doppio tocco rapido (gas premuto due volte), pizzico, doppio clic
// (iPhone ignora "user-scalable=no": si blocca a mano)
{
  let lastEnd = 0;
  document.addEventListener('touchend', e => {
    const now = performance.now();
    if (now - lastEnd < 400 && !e.target.closest('input')) e.preventDefault();
    lastEnd = now;
  }, { passive: false });
  document.addEventListener('touchstart', e => { if (e.touches.length > 1 && !e.target.closest('.pedal, #wheel')) e.preventDefault(); }, { passive: false });
  document.addEventListener('touchmove', e => { if (e.scale && e.scale !== 1) e.preventDefault(); else if (!e.target.closest('input')) e.preventDefault(); }, { passive: false });
  for (const ev of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick']) document.addEventListener(ev, e => e.preventDefault(), { passive: false });
}
