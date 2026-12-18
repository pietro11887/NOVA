// Avvio: menu, caricamento, ciclo di gioco, pausa, risultati
import * as THREE from 'three';
import { loadAssets } from './assets.js';
import { loadMap } from './terrain.js';
import { Game } from './game.js';
import { Input } from './input.js';
import { Audio } from './audio.js';

const $ = id => document.getElementById(id);
const canvas = $('c');
const input = new Input(canvas);
const audio = new Audio({ camera: new THREE.PerspectiveCamera() });

let renderer = null, game = null, assets = null, last = 0, running = false, quality = null;

// impostazioni salvate
const saved = JSON.parse(localStorage.getItem('novaroyale') || '{}');
if (input.touch && !saved.q) saved.q = 'low';
for (const [k, id] of [['name', 'o-name'], ['bots', 'o-bots'], ['skill', 'o-skill'], ['q', 'o-q'], ['sens', 'o-sens']]) if (saved[k] !== undefined) $(id).value = saved[k];
const showV = () => { $('o-bots-v').textContent = $('o-bots').value; $('o-sens-v').textContent = (+$('o-sens').value).toFixed(1); };
$('o-bots').oninput = showV; $('o-sens').oninput = showV; showV();

// bussola
const strip = $('compass-strip');
const LBL = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SO', 270: 'O', 315: 'NO' };
for (let d = -180; d <= 540; d += 15) {
  const s = document.createElement('span'); const n = ((d % 360) + 360) % 360;
  s.textContent = LBL[n] || '·'; s.style.cssText = `position:absolute;left:${d * 3}px;transform:translateX(-50%);${LBL[n] ? (n % 90 ? 'opacity:.8' : 'color:#ffcf3a;font-size:15px') : 'opacity:.5'}`;
  strip.appendChild(s);
}

function makeRenderer(q) {
  if (renderer && quality === q) return;
  if (renderer) renderer.dispose();
  quality = q;
  renderer = new THREE.WebGLRenderer({ canvas, antialias: q !== 'low', powerPreference: 'high-performance' });
  const dpr = devicePixelRatio || 1;
  renderer.setPixelRatio(q === 'low' ? Math.min(dpr, 1) * 0.85 : q === 'med' ? Math.min(dpr, 1.4) : Math.min(dpr, 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = q !== 'low';
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
}

addEventListener('resize', () => {
  if (!renderer) return;
  renderer.setSize(innerWidth, innerHeight);
  if (game) { game.camera.aspect = innerWidth / innerHeight; game.camera.updateProjectionMatrix(); }
});

let pModels = 0, pMap = 0;
const showLoad = () => { const p = pModels * 0.7 + pMap * 0.3; $('loadbar').firstElementChild.style.width = (p * 100) + '%'; $('play').textContent = `CARICAMENTO… ${Math.round(p * 100)}%`; };
Promise.all([
  loadAssets(p => { pModels = p; showLoad(); }),
  loadMap(() => { pMap = Math.min(1, pMap + 1 / 7); showLoad(); }),
]).then(([a, m]) => { a.map = m; assets = a; $('play').disabled = false; $('play').textContent = 'GIOCA'; $('loadbar').style.visibility = 'hidden'; })
  .catch(e => { console.error(e); $('play').textContent = 'ERRORE DI CARICAMENTO'; });

function settings() {
  const s = { name: $('o-name').value.trim() || 'Giocatore', bots: +$('o-bots').value, skill: +$('o-skill').value, q: $('o-q').value, sens: +$('o-sens').value };
  localStorage.setItem('novaroyale', JSON.stringify(s));
  return { ...s, quality: s.q, shadows: s.q !== 'low', seed: 7 };
}

function start() {
  if (!assets) return;
  audio.init();
  const s = settings();
  makeRenderer(s.quality);
  $('play').disabled = true; $('play').textContent = 'PREPARAZIONE…';
  setTimeout(() => {
    if (game) { game.dispose(); game = null; }
    input.sens = s.sens;
    game = new Game(renderer, assets, audio, input, s);
    audio.game = game;
    game.onEnd = showResults;
    game.onPause = () => pause(true);
    window.__game = game; // per i test
    $('menu').style.display = 'none'; $('results').style.display = 'none'; $('pause').style.display = 'none';
    $('hud').style.display = '';
    $('play').disabled = false; $('play').textContent = 'GIOCA';
    input.enabled = true;
    if (!input.touch) { try { const p = canvas.requestPointerLock(); p && p.catch && p.catch(() => {}); } catch (e) {} }
    else if (document.documentElement.requestFullscreen && !document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
    running = true; last = performance.now();
    game.camera.aspect = innerWidth / innerHeight; game.camera.updateProjectionMatrix();
  }, 30);
}

function pause(on) {
  if (!game || game.over) return;
  game.paused = on;
  $('pause').style.display = on ? '' : 'none';
  if (on && document.pointerLockElement) document.exitPointerLock();
  if (!on && !input.touch) { try { const p = canvas.requestPointerLock(); p && p.catch && p.catch(() => {}); } catch (e) {} }
}

input.onUnlock = () => { if (game && !game.over && !game.paused && running) pause(true); };

function showResults(r) {
  running = true;
  input.enabled = false;
  if (document.pointerLockElement) document.exitPointerLock();
  $('r-place').textContent = '#' + r.placement;
  $('r-title').textContent = r.win ? 'VITTORIA!' : r.placement <= 5 ? 'Quasi!' : 'Eliminato';
  $('r-killer').textContent = r.killer ? `Eliminato da ${r.killer.name}` : r.win ? `Ultimo in piedi su ${r.total}` : '';
  $('r-kills').textContent = r.kills; $('r-dmg').textContent = Math.round(r.damage);
  $('r-time').textContent = `${Math.floor(r.time / 60)}:${String(Math.floor(r.time % 60)).padStart(2, '0')}`;
  $('results').style.display = '';
}

function toMenu() {
  running = false; input.enabled = false;
  $('results').style.display = 'none'; $('pause').style.display = 'none'; $('hud').style.display = 'none';
  $('menu').style.display = '';
  if (document.pointerLockElement) document.exitPointerLock();
}

$('play').onclick = start;
$('again').onclick = start;
$('tomenu').onclick = toMenu;
$('quit').onclick = toMenu;
$('resume').onclick = () => pause(false);
addEventListener('keydown', e => { if (e.code === 'Escape' && game && game.paused && !input.touch) { /* il browser esce dal pointer lock da solo */ } });

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!game || !running) return;
  if (!game.paused) game.update(dt);
  else input.endFrame();
  game.render();
}
requestAnimationFrame(frame);
