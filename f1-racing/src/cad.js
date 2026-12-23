// CAD del laboratorio (PC): un foglio diviso nelle tre viste del metodo europeo, con strumenti e comandi come AutoCAD.
//
// Foglio in millimetri, con l'origine all'incrocio delle linee di terra:
//   prospetto (vista da davanti) in alto a sinistra  x < 0, y > 0   → x = larghezza, y = altezza
//   profilo (vista da sinistra)  in alto a destra    x > 0, y > 0   → x = lunghezza (il davanti del pezzo a destra), y = altezza
//   pianta (vista dall'alto)     in basso a sinistra x < 0, y < 0   → x = larghezza, -y = lunghezza (il davanti in basso)
// Il raccordo a 45° (in basso a destra) porta le misure tra profilo e pianta, come a disegno tecnico.
// Il pezzo 3D nasce dalle forme CHIUSE (polilinee chiuse, curve, rettangoli, cerchi); le linee semplici servono da
// costruzione. Comandi da tastiera: L linea, PL polilinea, SPL curva, REC rettangolo, C cerchio, QUO quota,
// M sposta, CO copia, MI specchia, RO ruota, E cancella, U annulla (Ctrl+Z / Ctrl+Y); F8 ortogonale (o Maiusc),
// F3 aggancio, F9 griglia. Mentre disegni puoi scrivere una lunghezza (verso il cursore) o "dx,dy" e premere Invio.
import * as THREE from 'three';
import { partFromViews, partObject, partAero, aeroNotes } from './partLab.js?v=352';

const BODY_FILL = ['rgba(40,120,220,0.08)', 'rgba(30,170,90,0.16)', 'rgba(150,70,200,0.14)', 'rgba(220,150,20,0.16)'], BODY_LINE = ['#111', '#137a3d', '#6b2fa0', '#a86a00'];
const VIEWS = { front: 'PROSPETTO', side: 'PROFILO', top: 'PIANTA' };
const viewOf = (x, y) => (y >= 0 ? (x < 0 ? 'front' : 'side') : (x < 0 ? 'top' : null));
const TOOLS = [
  ['select', 'SELEZIONA', 'Esc'], ['line', 'LINEA', 'L'], ['pline', 'POLILINEA', 'PL'], ['spline', 'CURVA', 'SPL'], ['rect', 'RETTANGOLO', 'REC'],
  ['circle', 'CERCHIO', 'C'], ['dim', 'QUOTA', 'QUO'], ['move', 'SPOSTA', 'M'], ['copy', 'COPIA', 'CO'], ['mirror', 'SPECCHIA', 'MI'], ['rotate', 'RUOTA', 'RO'], ['erase', 'CANCELLA', 'E'],
];
const ALIAS = { L: 'line', LINE: 'line', PL: 'pline', SPL: 'spline', SPLINE: 'spline', REC: 'rect', R: 'rect', C: 'circle', CIRCLE: 'circle', QUO: 'dim', DIM: 'dim', D: 'dim',
  M: 'move', CO: 'copy', CP: 'copy', MI: 'mirror', RO: 'rotate', E: 'erase', ERASE: 'erase', ESC: 'select' };

// ---- geometria delle entità
const catmull = (P, closed, seg = 10) => {
  const n = P.length, out = []; if (n < 3) return P.slice();
  const at = i => P[closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i))];
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) { const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    for (let k = 0; k < seg; k++) { const t = k / seg, t2 = t * t, t3 = t2 * t;
      out.push([0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)]); } }
  if (!closed) out.push(P[n - 1]);
  return out;
};
// contorno (punti) di un'entità; chiuso = forma piena
function outline(e) {
  if (e.t === 'rect') { const [[a, b], [c, d]] = e.p; return { pts: [[a, b], [c, b], [c, d], [a, d]], closed: true }; }
  if (e.t === 'circle') { const pts = []; for (let k = 0; k < 64; k++) { const t = k / 64 * Math.PI * 2; pts.push([e.c[0] + Math.cos(t) * e.r, e.c[1] + Math.sin(t) * e.r]); } return { pts, closed: true }; }
  if (e.t === 'spline') return { pts: catmull(e.p, e.closed), closed: !!e.closed };
  if (e.t === 'pline') return { pts: e.p, closed: !!e.closed };
  return { pts: e.p, closed: false };
}
const pointsOf = e => (e.t === 'circle' ? [e.c, [e.c[0] + e.r, e.c[1]], [e.c[0] - e.r, e.c[1]], [e.c[0], e.c[1] + e.r], [e.c[0], e.c[1] - e.r]] : e.t === 'rect' ? outline(e).pts : e.p);
const centroid = e => { const P = outline(e).pts; let x = 0, y = 0; for (const p of P) { x += p[0]; y += p[1]; } return [x / P.length, y / P.length]; };
const mapPts = (e, f) => { const n = JSON.parse(JSON.stringify(e)); if (n.t === 'circle') { n.c = f(n.c); n.r = e.r; } else n.p = n.p.map(f); return n; };
const segDist = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy || 1; let t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l; t = Math.max(0, Math.min(1, t)); return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t); };
function entDist(e, p) {
  if (e.t === 'circle') return Math.abs(Math.hypot(p[0] - e.c[0], p[1] - e.c[1]) - e.r);
  const { pts, closed } = e.t === 'dim' ? { pts: e.p, closed: false } : outline(e); let d = Infinity;
  for (let i = 0; i + 1 < pts.length + (closed ? 1 : 0); i++) d = Math.min(d, segDist(p, pts[i], pts[(i + 1) % pts.length]));
  return d;
}

// ---- disegno → sagome delle tre viste → pezzo
// ogni forma chiusa ha un corpo (1 = il principale, 2, 3, 4 = pezzi in più come alette e supporti) e può essere un FORO:
// il foro attraversa il suo corpo da parte a parte nella direzione della vista dove è disegnato.
// Il corpo 1 va disegnato in tutte e tre le viste; gli altri in almeno due (la vista mancante non li limita).
export function drawingToPart(D, name) {
  const B = {};                                                       // corpo → { solid: {front,side,top}, hole: {...} }
  for (const e of D.ents) {
    const o = outline(e); if (!o.closed || o.pts.length < 3) continue; const v = viewOf(...centroid(e)); if (!v) continue;
    const b = e.body || 1; B[b] = B[b] || { solid: { front: [], side: [], top: [] }, hole: { front: [], side: [], top: [] } };
    B[b][e.hole ? 'hole' : 'solid'][v].push(o.pts);
  }
  const main = B[1];
  const miss = main ? Object.entries(main.solid).filter(([, s]) => !s.length).map(([k]) => VIEWS[k]) : Object.values(VIEWS);
  if (miss.length) return { err: `Manca una forma chiusa (piena, corpo 1) in: ${miss.join(', ')}. Il pezzo principale si ricava dalle forme chiuse di tutte e tre le viste.` };
  const others = Object.keys(B).map(Number).filter(b => b !== 1).sort();
  for (const b of others) { const n = Object.values(B[b].solid).filter(l => l.length).length; if (n < 2) return { err: `Il corpo ${b} va disegnato (pieno) in almeno due viste.` }; }
  // ingombro comune di tutti i corpi pieni: larghezza (prospetto, pianta), altezza (prospetto, profilo), lunghezza (profilo x, pianta -y)
  let X0 = Infinity, X1 = -Infinity, Y0 = Infinity, Y1 = -Infinity, D0 = Infinity, D1 = -Infinity;
  for (const b of Object.values(B)) {
    for (const P of b.solid.front) for (const [x, y] of P) { X0 = Math.min(X0, x); X1 = Math.max(X1, x); Y0 = Math.min(Y0, y); Y1 = Math.max(Y1, y); }
    for (const P of b.solid.side) for (const [x, y] of P) { D0 = Math.min(D0, x); D1 = Math.max(D1, x); Y0 = Math.min(Y0, y); Y1 = Math.max(Y1, y); }
    for (const P of b.solid.top) for (const [x, y] of P) { X0 = Math.min(X0, x); X1 = Math.max(X1, x); D0 = Math.min(D0, -y); D1 = Math.max(D1, -y); }
  }
  const W = X1 - X0, H = Y1 - Y0, L = D1 - D0;
  if (!(W >= 1 && H >= 1 && L >= 1)) return { err: 'Il pezzo è troppo piccolo.' };
  // ogni vista disegnata in un'immagine che copre esattamente l'ingombro (riempimento: le forme unite)
  const raster = (list, u0, u1, v0, v1, map) => {
    const k = 400 / Math.max(u1 - u0, v1 - v0), w = Math.max(4, Math.round((u1 - u0) * k)), h = Math.max(4, Math.round((v1 - v0) * k));
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = '#000';
    for (const P of list) { g.beginPath(); P.forEach((p, i) => { const [u, v] = map(p), X = (u - u0) / (u1 - u0) * w, Y = (v - v0) / (v1 - v0) * h; i ? g.lineTo(X, Y) : g.moveTo(X, Y); }); g.closePath(); g.fill(); }
    const d = g.getImageData(0, 0, w, h).data, mask = new Uint8Array(w * h); for (let i = 0; i < mask.length; i++) mask[i] = d[i * 4 + 3] > 127 ? 1 : 0;
    return { w, h, mask };
  };
  const R = {
    front: l => raster(l, X0, X1, -Y1, -Y0, ([x, y]) => [x, -y]),       // righe dall'alto verso il basso
    side: l => raster(l, D0, D1, -Y1, -Y0, ([x, y]) => [x, -y]),        // davanti (lunghezza alta) a destra
    top: l => raster(l, X0, X1, D0, D1, ([x, y]) => [x, -y]),           // dall'alto: righe = lunghezza, davanti in basso
  };
  const ids = [1, ...others], holes = [];
  ids.forEach((b, i) => { for (const v of ['front', 'side', 'top']) if (B[b].hole[v].length) holes.push({ b: i, v, mask: R[v](B[b].hole[v]) }); });
  const bodies = others.map(b => Object.fromEntries(['front', 'side', 'top'].map(v => [v, B[b].solid[v].length ? R[v](B[b].solid[v]) : null])));
  const part = partFromViews(R.front(main.solid.front), R.side(main.solid.side), R.top(main.solid.top), W, H, L, name, { bodies, holes });
  part.cad = JSON.parse(JSON.stringify(D));
  return { part };
}

// ------------------------------------------------------------------ interfaccia
let css = false;
function addCss() {
  if (css) return; css = true;
  const st = document.createElement('style');
  st.textContent = `#cadBox{position:fixed;inset:0;z-index:90;background:#0b0d12;color:#e8ebf0;font-family:'Titillium Web',Arial,sans-serif;display:grid;grid-template-columns:150px 1fr 330px;grid-template-rows:auto 1fr auto;user-select:none}
#cadBox .cadTop{grid-column:1/-1;display:flex;align-items:center;gap:10px;padding:8px 12px;border-bottom:1px solid #232a36;font-weight:800}
#cadBox .cadTop button{white-space:nowrap;padding:6px 8px}#cadBox .cadTop b{white-space:nowrap;font-style:italic;font-size:18px;letter-spacing:.5px}#cadBox .cadTop .sp{flex:1}
#cadBox .cadTools{border-right:1px solid #232a36;padding:8px;display:flex;flex-direction:column;gap:5px;overflow:auto}
#cadBox button{background:#1a2029;color:#e8ebf0;border:1px solid #2f3a4b;border-radius:6px;padding:7px 8px;font:700 12px 'Titillium Web',Arial,sans-serif;cursor:pointer;text-align:left}
#cadBox button.sel{background:#ff8a1c;color:#111;border-color:#ff8a1c}#cadBox button em{float:right;opacity:.55;font-style:normal;font-size:10px;margin-top:2px}
#cadBox button.go{background:#ff8a1c;color:#111;border-color:#ff8a1c;text-align:center;padding:9px 14px}
#cadBox canvas.cadC{width:100%;height:100%;display:block;cursor:crosshair}
#cadBox .cadSide{border-left:1px solid #232a36;padding:8px;display:flex;flex-direction:column;gap:8px;overflow:auto}
#cadBox canvas.cad3d{width:100%;height:240px;border-radius:6px;background:#0e1117;cursor:grab}
#cadBox .cadBar{grid-column:1/-1;display:flex;gap:10px;align-items:center;padding:6px 12px;border-top:1px solid #232a36;font-size:12px}
#cadBox .cadBar input{background:#0e1117;color:#fff;border:1px solid #344055;border-radius:5px;padding:5px 8px;font:600 13px monospace;width:220px}
#cadBox .cadPrompt{color:#ffc16b;font-weight:700;min-width:260px}#cadBox .tog{padding:3px 7px;border-radius:4px;background:#1a2029;border:1px solid #2f3a4b;cursor:pointer}#cadBox .tog.on{background:#2b5d8a;border-color:#4b8fd0}
@media (max-width:1600px){#cadBox .cadSubT{display:none}}
#cadBox .cadKind{font-size:12px;font-weight:700;display:flex;flex-direction:column;gap:5px}#cadBox .cadKind small{opacity:.6;font-weight:600}#cadBox .kRow{display:flex;gap:6px;align-items:center}#cadBox .kb{padding:4px 9px;border-radius:5px;background:#1a2029;border:1px solid #2f3a4b;cursor:pointer}#cadBox .kb.on{background:#ff8a1c;color:#111}
#cadBox .cadNums{font-size:12px;line-height:1.5}#cadBox .cadNums b{font-size:15px}#cadBox .cadHelp{font-size:11px;opacity:.7;line-height:1.45}`;
  document.head.appendChild(st);
}

export function openCad({ drawing = null, name = 'Il mio pezzo', onDone, onClose } = {}) {
  addCss();
  const box = document.createElement('div'); box.id = 'cadBox'; document.body.appendChild(box);
  box.innerHTML = `<div class="cadTop"><b>CAD · DISEGNO DEL PEZZO</b><span class="cadSubT" style="opacity:.6;font-weight:600">metodo europeo · misure in mm</span><span class="sp"></span>
    <button id="cadUndo">↶ ANNULLA</button><button id="cadRedo">↷ RIPETI</button><button id="cadSample">ESEMPIO: ALA</button><button id="cadSample2">ALA DEL QUADERNO</button><button id="cadSample3">ALA MIGLIORATA</button><button id="cadSample4">ALA SNELLA</button><button id="cadClear">🗑 FOGLIO NUOVO</button><button id="cadCancel">CHIUDI</button><button class="go" id="cadDone">✔ FATTO: USA IL PEZZO</button></div>
    <div class="cadTools">${TOOLS.map(([k, n, s]) => `<button data-tool="${k}">${n}<em>${s}</em></button>`).join('')}
      <div class="cadHelp" style="margin-top:8px">Clic: punto · clic destro o Invio: fine · Esc: annulla<br>Rotellina: zoom · tasto centrale o Spazio+trascina: sposta il foglio<br>Polilinea: clic sul primo punto o C per chiudere</div></div>
    <canvas class="cadC" id="cadC"></canvas>
    <div class="cadSide"><canvas class="cad3d" id="cad3d"></canvas><div class="cadNums" id="cadNums"></div>
      <div class="cadKind"><div>TIPO DI FORMA <small>(per le nuove e per quelle selezionate)</small></div>
        <div class="kRow"><span class="kb" data-hole="0">▮ PIENO</span><span class="kb" data-hole="1">▨ FORO</span></div>
        <div class="kRow">CORPO ${[1, 2, 3, 4].map(n => `<span class="kb" data-body="${n}" style="border-color:${BODY_LINE[n - 1]}">${n}</span>`).join('')}</div></div>
      <div class="cadHelp">Il pezzo 3D nasce dalle <b>forme chiuse</b> (polilinee chiuse, curve, rettangoli, cerchi) nelle tre viste: un punto fa parte del pezzo se sta dentro tutte e tre. Le linee semplici sono di costruzione. Le linee di richiamo (e il raccordo a 45°) tengono allineate le viste.<br><b>FORO</b>: la forma buca il suo corpo da parte a parte, nella direzione di quella vista. <b>CORPO 2, 3, 4</b>: pezzi in più (alette, supporti…) disegnati in almeno due viste; si uniscono al corpo 1 e non vengono bucati dai suoi fori.</div></div>
    <div class="cadBar"><span class="cadPrompt" id="cadPrompt"></span><input id="cadIn" placeholder="comando o misura (es. L, 200, 50,30)"><span id="cadXY" style="min-width:210px;opacity:.8"></span>
      <span class="tog" id="tOrtho">ORTO F8</span><span class="tog on" id="tSnap">AGGANCIO F3</span><span class="tog on" id="tGrid">GRIGLIA F9</span></div>`;
  const $ = id => box.querySelector('#' + id), cv = $('cadC'), g = cv.getContext('2d'), inp = $('cadIn');

  // ---- stato
  let D = drawing ? JSON.parse(JSON.stringify(drawing)) : { ents: [] };
  const undo = [], redo = [];
  const commit = () => { undo.push(JSON.stringify(D)); if (undo.length > 200) undo.shift(); redo.length = 0; };
  let view = { cx: 0, cy: 0, z: 1.2 };     // centro (mm) e pixel per mm
  let tool = 'select', pts = [], mouse = [0, 0], snapPt = null, guides = [], sel = new Set(), boxSel = null, pan = null, spaceDown = false;
  let ortho = false, snapOn = true, gridOn = true, curBody = 1, curHole = false;

  // ---- trasformazioni
  const W = () => cv.clientWidth, H = () => cv.clientHeight;
  const toS = ([x, y]) => [(x - view.cx) * view.z + W() / 2, H() / 2 - (y - view.cy) * view.z];
  const toW = (sx, sy) => [(sx - W() / 2) / view.z + view.cx, (H() / 2 - sy) / view.z + view.cy];
  function fit() {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const e of D.ents) for (const [x, y] of pointsOf(e)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    if (!Number.isFinite(x0)) { view = { cx: 0, cy: 0, z: 0.25 }; return; }
    x0 = Math.min(x0, 0); x1 = Math.max(x1, 0); y0 = Math.min(y0, 0); y1 = Math.max(y1, 0);
    view.cx = (x0 + x1) / 2; view.cy = (y0 + y1) / 2; view.z = Math.min((W() || 900) / (x1 - x0 + 200), (H() || 600) / (y1 - y0 + 200));
  }
  const gridStep = () => { const t = 18 / view.z; for (const s of [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000]) if (s >= t) return s; return 2000; };

  // ---- agganci: punti delle entità, punti medi, centri, allineamenti (richiamo) e griglia
  function snap(p) {
    guides = []; snapPt = null;
    let best = null, bd = 12 / view.z;
    if (snapOn) {
      for (const e of D.ents) {
        const P = pointsOf(e);
        for (const q of P) { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < bd) { bd = d; best = { p: q, k: 'estremo' }; } }
        if (e.t === 'line' || e.t === 'pline' || e.t === 'rect') { const o = outline(e); for (let i = 0; i + 1 < o.pts.length + (o.closed ? 1 : 0); i++) { const a = o.pts[i], b = o.pts[(i + 1) % o.pts.length], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; const d = Math.hypot(m[0] - p[0], m[1] - p[1]); if (d < bd) { bd = d; best = { p: m, k: 'punto medio' }; } } }
        if (e.t === 'circle') { const d = Math.hypot(e.c[0] - p[0], e.c[1] - p[1]); if (d < bd) { bd = d; best = { p: e.c, k: 'centro' }; } }
      }
      for (const q of pts) { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < bd) { bd = d; best = { p: q, k: 'estremo' }; } }
    }
    if (best) { snapPt = best; return best.p.slice(); }
    let r = p.slice();
    // richiamo: stessa x (prospetto↔pianta), stessa y (prospetto↔profilo), raccordo a 45° (profilo x = −y pianta)
    if (snapOn) {
      const tol = 8 / view.z; let ax = null, ay = null, dx = tol, dy = tol;
      const vs = []; for (const e of D.ents) for (const q of pointsOf(e)) vs.push(q); for (const q of pts) vs.push(q);
      for (const q of vs) {
        if (Math.abs(q[0] - r[0]) < dx) { dx = Math.abs(q[0] - r[0]); ax = { v: q[0], from: q }; }
        if (Math.abs(q[1] - r[1]) < dy) { dy = Math.abs(q[1] - r[1]); ay = { v: q[1], from: q }; }
        // raccordo: un punto del profilo (x>0, y>0) richiama la pianta a y = −x, e viceversa
        if (q[0] > 0 && q[1] > 0 && r[1] < 0 && Math.abs(-q[0] - r[1]) < dy) { dy = Math.abs(-q[0] - r[1]); ay = { v: -q[0], from: q, mitre: true }; }
        if (q[0] < 0 && q[1] < 0 && r[0] > 0 && Math.abs(-q[1] - r[0]) < dx) { dx = Math.abs(-q[1] - r[0]); ax = { v: -q[1], from: q, mitre: true }; }
      }
      if (ax) { r[0] = ax.v; guides.push({ x: ax.v, from: ax.from, mitre: ax.mitre }); }
      if (ay) { r[1] = ay.v; guides.push({ y: ay.v, from: ay.from, mitre: ay.mitre }); }
      if (ax || ay) return r;
    }
    if (gridOn) { const s = gridStep() / 2 >= 1 ? gridStep() / 2 : gridStep(); r = [Math.round(r[0] / s) * s, Math.round(r[1] / s) * s]; }
    return r;
  }
  const orthoOf = (from, p) => (Math.abs(p[0] - from[0]) > Math.abs(p[1] - from[1]) ? [p[0], from[1]] : [from[0], p[1]]);
  const cursor = () => { let p = snap(mouse); const last = pts[pts.length - 1]; if (last && (ortho || shiftDown) && !snapPt && ['line', 'pline', 'spline', 'move', 'copy', 'dim'].includes(tool)) p = orthoOf(last, p); return p; };
  let shiftDown = false;

  // ---- strumenti
  const PROMPT = { select: 'Seleziona: clic o riquadro (Canc per cancellare)', line: 'LINEA: primo punto', pline: 'POLILINEA: primo punto', spline: 'CURVA: punti di passaggio (Invio chiude)', rect: 'RETTANGOLO: primo angolo', circle: 'CERCHIO: centro', dim: 'QUOTA: primo punto',
    move: 'SPOSTA: seleziona, poi punto base', copy: 'COPIA: seleziona, poi punto base', mirror: 'SPECCHIA: seleziona, poi due punti dell\'asse', rotate: 'RUOTA: seleziona, poi centro', erase: 'CANCELLA: clic sugli oggetti' };
  const setTool = t => { tool = t; pts = []; box.querySelectorAll('[data-tool]').forEach(b => b.classList.toggle('sel', b.dataset.tool === t)); prompt(); draw(); };
  const prompt = () => {
    let s = PROMPT[tool];
    if (pts.length && ['line', 'pline'].includes(tool)) s = 'Punto successivo (o scrivi la lunghezza; Invio: fine' + (tool === 'pline' && pts.length > 2 ? '; C: chiudi' : '') + ')';
    if (pts.length && tool === 'spline') s = 'Punto successivo (Invio: chiudi la curva)';
    if (pts.length && tool === 'rect') s = 'Angolo opposto (o scrivi larghezza,altezza)';
    if (pts.length && tool === 'circle') s = 'Raggio (clic o scrivi i mm)';
    if (pts.length === 1 && tool === 'dim') s = 'Secondo punto';
    if (pts.length === 2 && tool === 'dim') s = 'Posizione della quota';
    if (['move', 'copy', 'rotate', 'mirror'].includes(tool) && sel.size) s = tool === 'mirror' ? (pts.length ? 'Secondo punto dell\'asse' : 'Primo punto dell\'asse') : tool === 'rotate' ? (pts.length ? 'Angolo (clic o scrivi i gradi)' : 'Centro della rotazione') : (pts.length ? 'Punto di arrivo (o scrivi la distanza)' : 'Punto base');
    $('cadPrompt').textContent = s;
  };
  const add = e => { if (['rect', 'circle'].includes(e.t) || e.closed) { if (curBody > 1) e.body = curBody; if (curHole) e.hole = true; } commit(); D.ents.push(e); preview(); };
  function place(p) {
    const last = pts[pts.length - 1];
    if (tool === 'line') { if (last) add({ t: 'line', p: [last, p] }); pts = [p]; }
    else if (tool === 'pline' || tool === 'spline') {
      if (pts.length > 2 && Math.hypot(p[0] - pts[0][0], p[1] - pts[0][1]) < 10 / view.z) return finish(true);
      pts.push(p);
    } else if (tool === 'rect') { if (last) { if (Math.abs(p[0] - last[0]) > 0.01 && Math.abs(p[1] - last[1]) > 0.01) add({ t: 'rect', p: [last, p] }); pts = []; } else pts = [p]; }
    else if (tool === 'circle') { if (last) { const r = Math.hypot(p[0] - last[0], p[1] - last[1]); if (r > 0.01) add({ t: 'circle', c: last, r }); pts = []; } else pts = [p]; }
    else if (tool === 'dim') { pts.push(p); if (pts.length === 3) { const [a, b, c] = pts, dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, off = ((c[0] - a[0]) * -dy + (c[1] - a[1]) * dx) / l; add({ t: 'dim', p: [a, b], off }); pts = []; } }
    else if (tool === 'erase') { const e = pick(p); if (e >= 0) { commit(); D.ents.splice(e, 1); preview(); } }
    else if (['move', 'copy'].includes(tool)) { if (!sel.size) return selectAt(p); if (!last) { pts = [p]; } else { transform(q => [q[0] + p[0] - last[0], q[1] + p[1] - last[1]], tool === 'copy'); pts = tool === 'copy' ? [last] : []; } }
    else if (tool === 'mirror') { if (!sel.size) return selectAt(p); if (!last) pts = [p]; else { const [a, b] = [last, p], dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy || 1;
      transform(q => { const t = ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / l, fx = a[0] + dx * t, fy = a[1] + dy * t; return [2 * fx - q[0], 2 * fy - q[1]]; }, true); pts = []; } }
    else if (tool === 'rotate') { if (!sel.size) return selectAt(p); if (!last) pts = [p]; else { rotateBy(Math.atan2(p[1] - last[1], p[0] - last[0]), last); pts = []; } }
    else if (tool === 'select') selectAt(p);
    prompt(); draw();
  }
  const rotateBy = (a, c) => { const co = Math.cos(a), si = Math.sin(a); transform(q => [c[0] + (q[0] - c[0]) * co - (q[1] - c[1]) * si, c[1] + (q[0] - c[0]) * si + (q[1] - c[1]) * co], false); };
  function transform(f, copy) {
    commit(); const add2 = [];
    for (const i of sel) { const n = mapPts(D.ents[i], f); if (copy) add2.push(n); else D.ents[i] = n; }
    if (copy) { sel = new Set(); for (const n of add2) { D.ents.push(n); sel.add(D.ents.length - 1); } }
    preview();
  }
  function finish(close = false) {
    if ((tool === 'pline' || tool === 'spline') && pts.length >= 2) { const closed = close || tool === 'spline'; if (pts.length >= (closed ? 3 : 2)) add({ t: tool, p: pts, closed }); }
    pts = []; prompt(); draw();
  }
  const pick = p => { let bi = -1, bd = 8 / view.z; D.ents.forEach((e, i) => { const d = entDist(e, p); if (d < bd) { bd = d; bi = i; } }); return bi; };
  const selectAt = p => { const i = pick(p); if (!shiftDown) sel = new Set(); if (i >= 0) { if (sel.has(i)) sel.delete(i); else sel.add(i); } prompt(); draw(); };

  // misure scritte
  function typed(txt) {
    txt = txt.trim(); if (!txt) { finish(); return; }
    const up = txt.toUpperCase();
    if (/^[A-Z]+$/.test(up)) {
      if (up === 'C' && tool === 'pline' && pts.length > 2) return finish(true);
      if (up === 'U') return doUndo();
      if (ALIAS[up]) return setTool(ALIAS[up]);
      $('cadPrompt').textContent = `Comando sconosciuto: ${txt}`; return;
    }
    const last = pts[pts.length - 1], nums = txt.replace(/^@/, '').split(/[,;\s]+/).map(Number);
    if (nums.some(n => !Number.isFinite(n))) return;
    if (tool === 'circle' && last && nums.length === 1) return place([last[0] + Math.abs(nums[0]), last[1]]);
    if (tool === 'rotate' && last && nums.length === 1) { rotateBy(nums[0] * Math.PI / 180, last); pts = []; prompt(); draw(); return; }
    if (!last) { if (nums.length === 2) place(nums); return; }          // primo punto: coordinate assolute x,y
    if (nums.length === 2) return place([last[0] + nums[0], last[1] + nums[1]]);
    // una lunghezza: verso il cursore (o in ortogonale)
    let dir = [mouse[0] - last[0], mouse[1] - last[1]]; if (ortho || shiftDown) { const o = orthoOf(last, mouse); dir = [o[0] - last[0], o[1] - last[1]]; }
    const l = Math.hypot(...dir) || 1;
    if (tool === 'rect') return place([last[0] + Math.sign(dir[0] || 1) * nums[0], last[1] + Math.sign(dir[1] || 1) * nums[0]]);
    place([last[0] + dir[0] / l * nums[0], last[1] + dir[1] / l * nums[0]]);
  }
  const doUndo = () => { if (!undo.length) return; redo.push(JSON.stringify(D)); D = JSON.parse(undo.pop()); sel = new Set(); preview(); draw(); };
  const doRedo = () => { if (!redo.length) return; undo.push(JSON.stringify(D)); D = JSON.parse(redo.pop()); sel = new Set(); preview(); draw(); };

  // ---- disegno del foglio
  const lay = e => (e.hole ? 1 : (e.body || 1) > 1 ? 2 : 0);        // ordine: corpo 1, fori, altri corpi
  function hatch(P) {
    g.save(); g.beginPath(); P.forEach((p, k) => { const [X, Y] = toS(p); k ? g.lineTo(X, Y) : g.moveTo(X, Y); }); g.closePath(); g.clip();
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; for (const p of P) { const [X, Y] = toS(p); x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); }
    g.strokeStyle = 'rgba(192,57,43,0.45)'; g.lineWidth = 1; g.setLineDash([]); g.beginPath();
    for (let t = x0 - (y1 - y0); t < x1; t += 9) { g.moveTo(t, y1); g.lineTo(t + (y1 - y0), y0); } g.stroke(); g.restore();
  }
  function draw() {
    const dpr = Math.min(2, devicePixelRatio || 1), w = W(), h = H();
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = '#f7f6f1'; g.fillRect(0, 0, w, h);
    // griglia
    if (gridOn) { const s = gridStep(), [ax, ay] = toW(0, h), [bx, by] = toW(w, 0);
      for (const [step, col] of [[s, '#e7e4da'], [s * 5, '#d6d2c4']]) { g.strokeStyle = col; g.lineWidth = 1; g.beginPath();
        for (let x = Math.floor(ax / step) * step; x <= bx; x += step) { const X = toS([x, 0])[0]; g.moveTo(X, 0); g.lineTo(X, h); }
        for (let y = Math.floor(ay / step) * step; y <= by; y += step) { const Y = toS([0, y])[1]; g.moveTo(0, Y); g.lineTo(w, Y); } g.stroke(); } }
    // linee di terra (assi), raccordo a 45° e nomi delle viste
    const [ox, oy] = toS([0, 0]); g.strokeStyle = '#7d8796'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, oy); g.lineTo(w, oy); g.moveTo(ox, 0); g.lineTo(ox, h); g.stroke();
    g.setLineDash([6, 5]); g.beginPath(); g.moveTo(ox, oy); g.lineTo(ox + Math.max(w, h), oy + Math.max(w, h)); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#7d8796'; g.font = '800 12px Titillium Web, Arial'; g.fillText('PROSPETTO (da davanti)', Math.max(8, ox - 240), Math.max(16, oy - 10)); g.fillText('PROFILO (da sinistra) · davanti →', Math.min(w - 230, ox + 10), Math.max(16, oy - 10));
    g.fillText('PIANTA (dall\'alto) · davanti ↓', Math.max(8, ox - 240), Math.min(h - 8, oy + 20)); g.fillText('raccordo 45°', Math.min(w - 90, ox + 60), Math.min(h - 8, oy + 75));
    // entità
    const order = D.ents.map((e, i) => i).sort((a, b) => lay(D.ents[a]) - lay(D.ents[b]));
    order.forEach(i => { const e = D.ents[i];
      const s = sel.has(i), o = outline(e);
      g.strokeStyle = s ? '#ff8a1c' : e.t === 'line' ? '#5c6676' : '#111'; g.lineWidth = s ? 3 : e.t === 'line' ? 1.2 : 2.2;
      if (e.t === 'dim') return drawDim(e, s);
      if (e.dash) { g.setLineDash([7, 5]); g.lineWidth = s ? 2.4 : 1.6; }                 // linea nascosta (tratteggiata)
      if (e.thin) { g.strokeStyle = s ? '#ff8a1c' : '#9aa3b0'; g.lineWidth = 1; }         // linea di costruzione (richiamo)
      g.beginPath(); o.pts.forEach((p, k) => { const [X, Y] = toS(p); k ? g.lineTo(X, Y) : g.moveTo(X, Y); }); if (o.closed) g.closePath();
      if (o.closed) { g.fillStyle = s ? 'rgba(255,138,28,0.16)' : e.hole ? 'rgba(247,246,241,0.92)' : BODY_FILL[(e.body || 1) - 1]; g.fill(); }
      if (o.closed && !s) g.strokeStyle = e.hole ? '#c0392b' : BODY_LINE[(e.body || 1) - 1];
      g.stroke(); g.setLineDash([]); if (o.closed && e.hole) hatch(o.pts);
    });
    // anteprima di quello che stai disegnando
    const c = cursor(); const last = pts[pts.length - 1];
    g.strokeStyle = '#ff6a00'; g.lineWidth = 1.6; g.setLineDash([5, 4]);
    if (last && ['line', 'pline', 'spline'].includes(tool)) { const P = tool === 'spline' ? catmull([...pts, c], false) : [...pts, c]; g.beginPath(); P.forEach((p, k) => { const [X, Y] = toS(p); k ? g.lineTo(X, Y) : g.moveTo(X, Y); }); g.stroke(); }
    if (last && tool === 'rect') { const [a, b] = toS(last), [x2, y2] = toS(c); g.strokeRect(Math.min(a, x2), Math.min(b, y2), Math.abs(x2 - a), Math.abs(y2 - b)); }
    if (last && tool === 'circle') { const [a, b] = toS(last); g.beginPath(); g.arc(a, b, Math.hypot(c[0] - last[0], c[1] - last[1]) * view.z, 0, 7); g.stroke(); }
    if (last && ['move', 'copy', 'mirror', 'rotate', 'dim'].includes(tool)) { const [a, b] = toS(last), [x2, y2] = toS(c); g.beginPath(); g.moveTo(a, b); g.lineTo(x2, y2); g.stroke(); }
    if (tool === 'dim' && pts.length === 2) drawDim({ p: pts, off: (() => { const [a, b] = pts, dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return ((c[0] - a[0]) * -dy + (c[1] - a[1]) * dx) / l; })() }, true);
    g.setLineDash([]);
    if (boxSel) { g.strokeStyle = '#2b8fff'; g.setLineDash([4, 3]); g.strokeRect(boxSel[0], boxSel[1], boxSel[2] - boxSel[0], boxSel[3] - boxSel[1]); g.setLineDash([]); }
    // linee di richiamo (allineamenti) e aggancio
    g.strokeStyle = 'rgba(0,140,255,0.65)'; g.lineWidth = 1; g.setLineDash([3, 4]);
    for (const q of guides) { g.beginPath(); if (q.x != null) { const X = toS([q.x, 0])[0]; g.moveTo(X, 0); g.lineTo(X, h); } else { const Y = toS([0, q.y])[1]; g.moveTo(0, Y); g.lineTo(w, Y); }
      if (q.mitre) { const f = q.from, [fx, fy] = toS(f), m = q.x != null ? toS([q.x, -q.x]) : toS([-q.y, q.y]); g.moveTo(fx, fy); g.lineTo(q.x != null ? fx : m[0], q.x != null ? m[1] : fy); g.lineTo(m[0], m[1]); }
      g.stroke(); }
    g.setLineDash([]);
    const [cx, cy] = toS(c); g.strokeStyle = snapPt ? '#00a2ff' : '#333'; g.lineWidth = 1.5;
    if (snapPt) { g.strokeRect(cx - 6, cy - 6, 12, 12); g.fillStyle = '#00a2ff'; g.font = '700 11px Arial'; g.fillText(snapPt.k, cx + 9, cy - 9); }
    g.beginPath(); g.moveTo(cx - 12, cy); g.lineTo(cx + 12, cy); g.moveTo(cx, cy - 12); g.lineTo(cx, cy + 12); g.stroke();
    // coordinate (nella vista dove sta il cursore)
    const v = viewOf(c[0], c[1]);
    $('cadXY').textContent = v === 'front' ? `${VIEWS[v]} · x ${c[0].toFixed(1)}  y ${c[1].toFixed(1)} mm` : v === 'side' ? `${VIEWS[v]} · lunghezza ${c[0].toFixed(1)}  y ${c[1].toFixed(1)} mm` : v === 'top' ? `${VIEWS[v]} · x ${c[0].toFixed(1)}  lunghezza ${(-c[1]).toFixed(1)} mm` : `raccordo · ${c[0].toFixed(1)}, ${c[1].toFixed(1)}`;
    if (last) { const d = Math.hypot(c[0] - last[0], c[1] - last[1]), a = Math.atan2(c[1] - last[1], c[0] - last[0]) * 180 / Math.PI; $('cadXY').textContent += `  ·  ${d.toFixed(1)} mm  ${a.toFixed(1)}°`; }
  }
  function drawDim(e, s) {
    const [a, b] = e.p, dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l * e.off, ny = dx / l * e.off;
    const A = toS([a[0] + nx, a[1] + ny]), B = toS([b[0] + nx, b[1] + ny]), a0 = toS(a), b0 = toS(b);
    g.strokeStyle = s ? '#ff8a1c' : '#2d6bb3'; g.fillStyle = g.strokeStyle; g.lineWidth = 1;
    g.beginPath(); g.moveTo(a0[0], a0[1]); g.lineTo(A[0], A[1]); g.moveTo(b0[0], b0[1]); g.lineTo(B[0], B[1]); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.stroke();
    const ang = Math.atan2(B[1] - A[1], B[0] - A[0]);
    for (const [P, s2] of [[A, 1], [B, -1]]) { g.beginPath(); g.moveTo(P[0], P[1]); g.lineTo(P[0] + Math.cos(ang) * 9 * s2 + Math.sin(ang) * 3, P[1] + Math.sin(ang) * 9 * s2 - Math.cos(ang) * 3); g.lineTo(P[0] + Math.cos(ang) * 9 * s2 - Math.sin(ang) * 3, P[1] + Math.sin(ang) * 9 * s2 + Math.cos(ang) * 3); g.fill(); }
    g.save(); g.translate((A[0] + B[0]) / 2, (A[1] + B[1]) / 2); let r = ang; if (r > Math.PI / 2 || r < -Math.PI / 2) r += Math.PI; g.rotate(r); g.font = '700 12px Arial'; g.textAlign = 'center'; g.fillText(l.toFixed(l < 100 ? 1 : 0), 0, -4); g.restore();
  }

  // ---- anteprima 3D
  const c3 = $('cad3d'), R = new THREE.WebGLRenderer({ canvas: c3, antialias: true }); R.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  const sc = new THREE.Scene(); sc.background = new THREE.Color(0x0e1117); sc.add(new THREE.HemisphereLight(0xdfe8ff, 0x30343c, 1.2)); const sun = new THREE.DirectionalLight(0xffffff, 1.5); sun.position.set(2, 4, 3); sc.add(sun);
  const cam = new THREE.PerspectiveCamera(35, 1, 0.01, 100); let obj = null, az = 0.8, el = 0.45, part = null;
  const render3 = () => { const w = c3.clientWidth || 300, h = c3.clientHeight || 240; R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
    const s = part ? Math.max(part.W, part.H, part.L) / 1000 : 1; cam.position.set(Math.cos(az) * Math.cos(el) * s * 2.6, Math.sin(el) * s * 2.6 + s * 0.3, Math.sin(az) * Math.cos(el) * s * 2.6); cam.lookAt(0, part ? part.H / 2000 : 0, 0); R.render(sc, cam); };
  let d3 = null; c3.onpointerdown = e => { d3 = [e.clientX, e.clientY]; c3.setPointerCapture(e.pointerId); };
  c3.onpointermove = e => { if (!d3) return; az += (e.clientX - d3[0]) * 0.01; el = Math.max(-0.3, Math.min(1.4, el + (e.clientY - d3[1]) * 0.008)); d3 = [e.clientX, e.clientY]; render3(); };
  c3.onpointerup = () => { d3 = null; };
  let pv = 0;
  function preview() {
    clearTimeout(pv); pv = setTimeout(() => {
      if (obj) { sc.remove(obj); obj.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); obj = null; }
      const r = drawingToPart(D, name); part = r.part || null;
      if (part) { part.slot = 'free'; part.x = 0; part.y = 0; part.z = 0; obj = partObject(part, new THREE.MeshStandardMaterial({ color: 0xff8a1c, roughness: 0.5 })); sc.add(obj);
        const a = partAero(part); $('cadNums').innerHTML = `<b>${Math.round(part.W)} × ${Math.round(part.L)} × ${Math.round(part.H)} mm</b> (largo × lungo × alto)<br>Peso circa <b>${a.mass.toFixed(1)} kg</b><br>${a.wing ? `Profilo d'ala: incidenza ${a.alpha.toFixed(1)}°, incurvatura ${(a.camber * 100).toFixed(1)} %` : 'Non ha la forma di un\'ala (corpo pieno)'}${aeroNotes(a)}${a.stall ? `<div style="color:#ff6b5b;font-weight:700">⚠ ${a.stallPart < 1 ? 'Parte dell\'ala in stallo' : 'Ala in stallo'}: troppo inclinata</div>` : ''}<span style="opacity:.7">Carico e resistenza dipendono da dove lo monti: li vedi dopo, nel laboratorio.</span>`; }
      else $('cadNums').innerHTML = `<span style="color:#ffc16b">${r.err}</span>`;
      render3();
    }, 150);
  }

  // ---- mouse e tastiera
  cv.oncontextmenu = e => e.preventDefault();
  cv.onpointerdown = e => {
    const r = cv.getBoundingClientRect(), sx = e.clientX - r.left, sy = e.clientY - r.top; cv.setPointerCapture(e.pointerId);
    if (e.button === 1 || (e.button === 0 && spaceDown)) { pan = [sx, sy, view.cx, view.cy]; return; }
    if (e.button === 2) { finish(); return; }
    if (tool === 'select' || (['move', 'copy', 'mirror', 'rotate'].includes(tool) && !sel.size)) { const p = toW(sx, sy); if (pick(p) < 0) { boxSel = [sx, sy, sx, sy]; return; } }
    place(cursor());
  };
  cv.onpointermove = e => {
    const r = cv.getBoundingClientRect(), sx = e.clientX - r.left, sy = e.clientY - r.top;
    if (pan) { view.cx = pan[2] - (sx - pan[0]) / view.z; view.cy = pan[3] + (sy - pan[1]) / view.z; }
    if (boxSel) { boxSel[2] = sx; boxSel[3] = sy; }
    mouse = toW(sx, sy); draw();
  };
  cv.onpointerup = () => {
    pan = null;
    if (boxSel) { const [a, b, c2, d] = boxSel, p = toW(Math.min(a, c2), Math.max(b, d)), q = toW(Math.max(a, c2), Math.min(b, d));
      if (!shiftDown) sel = new Set(); if (Math.abs(c2 - a) > 4) D.ents.forEach((e, i) => { if (pointsOf(e).every(([x, y]) => x >= p[0] && x <= q[0] && y >= p[1] && y <= q[1])) sel.add(i); }); boxSel = null; prompt(); draw(); }
  };
  cv.onwheel = e => { e.preventDefault(); const r = cv.getBoundingClientRect(), sx = e.clientX - r.left, sy = e.clientY - r.top, before = toW(sx, sy); view.z = Math.max(0.02, Math.min(40, view.z * (e.deltaY > 0 ? 0.88 : 1.14))); const after = toW(sx, sy); view.cx += before[0] - after[0]; view.cy += before[1] - after[1]; draw(); };
  const key = e => {
    if (!document.body.contains(box)) return;
    e.stopPropagation();                       // i tasti restano al CAD (non al gioco sotto)
    if (e.type === 'keyup') { if (e.key === 'Shift') shiftDown = false; if (e.key === ' ') spaceDown = false; draw(); return; }
    if (e.key === 'Shift') { shiftDown = true; draw(); return; }
    if (e.key === ' ' && document.activeElement !== inp) { spaceDown = true; e.preventDefault(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); return doUndo(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); return doRedo(); }
    if (e.key === 'F8') { e.preventDefault(); ortho = !ortho; $('tOrtho').classList.toggle('on', ortho); return draw(); }
    if (e.key === 'F3') { e.preventDefault(); snapOn = !snapOn; $('tSnap').classList.toggle('on', snapOn); return draw(); }
    if (e.key === 'F9') { e.preventDefault(); gridOn = !gridOn; $('tGrid').classList.toggle('on', gridOn); return draw(); }
    if (e.key === 'Escape') { e.preventDefault(); inp.value = ''; if (pts.length) { pts = []; prompt(); draw(); } else { sel = new Set(); setTool('select'); } return; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && document.activeElement !== inp && sel.size) { commit(); D.ents = D.ents.filter((_, i) => !sel.has(i)); sel = new Set(); preview(); draw(); return; }
    if (e.key === 'Enter') { e.preventDefault(); const t = inp.value; inp.value = ''; typed(t); return; }
    // si scrive sempre nella riga di comando (come in AutoCAD)
    if (document.activeElement !== inp && e.key.length === 1 && !e.ctrlKey && !e.metaKey) { inp.focus(); }
  };
  addEventListener('keydown', key, true); addEventListener('keyup', key, true);
  box.querySelectorAll('[data-tool]').forEach(b => b.onclick = () => { setTool(b.dataset.tool); cv.focus(); });
  $('tOrtho').onclick = () => { ortho = !ortho; $('tOrtho').classList.toggle('on', ortho); };
  $('tSnap').onclick = () => { snapOn = !snapOn; $('tSnap').classList.toggle('on', snapOn); };
  const kindUI = () => { box.querySelectorAll('[data-hole]').forEach(b => b.classList.toggle('on', +b.dataset.hole === (curHole ? 1 : 0))); box.querySelectorAll('[data-body]').forEach(b => b.classList.toggle('on', +b.dataset.body === curBody)); };
  const applyKind = () => { const S = [...sel].filter(i => { const e = D.ents[i]; return ['rect', 'circle'].includes(e.t) || e.closed; }); if (S.length) { commit(); for (const i of S) { const e = D.ents[i]; if (curBody > 1) e.body = curBody; else delete e.body; if (curHole) e.hole = true; else delete e.hole; } preview(); } kindUI(); draw(); };
  box.querySelectorAll('[data-hole]').forEach(b => b.onclick = () => { curHole = b.dataset.hole === '1'; applyKind(); });
  box.querySelectorAll('[data-body]').forEach(b => b.onclick = () => { curBody = +b.dataset.body; applyKind(); });
  kindUI();
  $('tGrid').onclick = () => { gridOn = !gridOn; $('tGrid').classList.toggle('on', gridOn); draw(); };
  $('cadUndo').onclick = doUndo; $('cadRedo').onclick = doRedo;
  $('cadClear').onclick = () => { if (D.ents.length && !confirm('Foglio nuovo? Il disegno attuale si cancella (puoi annullare).')) return; commit(); D = { ents: [] }; sel = new Set(); preview(); draw(); };
  $('cadSample').onclick = () => { commit(); D = sampleDrawing(); sel = new Set(); fit(); preview(); draw(); };
  $('cadSample2').onclick = () => { commit(); D = notebookWing(); sel = new Set(); fit(); preview(); draw(); };
  $('cadSample3').onclick = () => { commit(); D = notebookWing2(); sel = new Set(); fit(); preview(); draw(); };
  $('cadSample4').onclick = () => { commit(); D = notebookWing3(); sel = new Set(); fit(); preview(); draw(); };
  const close = () => { removeEventListener('keydown', key, true); removeEventListener('keyup', key, true); removeEventListener('resize', draw); R.dispose(); box.remove(); onClose && onClose(); };
  $('cadCancel').onclick = () => { if (undo.length && !confirm('Chiudere senza usare il disegno?')) return; close(); };
  $('cadDone').onclick = () => { const r = drawingToPart(D, name); if (r.err) { $('cadPrompt').textContent = r.err; return; } onDone && onDone(r.part); close(); };
  addEventListener('resize', draw);
  requestAnimationFrame(() => { if (D.ents.length) fit(); setTool('select'); preview(); draw(); });
  return { close, get drawing() { return D; } };
}

// disegno d'esempio: ala posteriore (prospetto, profilo curvo, pianta), per provare
export function sampleDrawing() {
  // profilo NACA (spessore 10 %) incurvato: davanti (bordo d'attacco, tondo e basso) a destra, bordo d'uscita alto a sinistra
  const up = [], lo = [], c = 450;
  for (let i = 0; i <= 20; i++) { const u = (1 - Math.cos(Math.PI * i / 20)) / 2;      // 0 = bordo d'attacco
    const t = 0.5 * c * 0.1 * (0.2969 * Math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u ** 3 - 0.1036 * u ** 4) * 2 + 1, mid = 70 + 95 * u * u - 10 * u;
    up.push([570 - u * c, mid + t]); lo.push([570 - u * c, mid - t]); }
  const upper = up, lower = lo.reverse();
  return { ents: [
    { t: 'rect', p: [[-1720, 60], [-120, 60 + 160]] },
    { t: 'spline', p: [...upper, ...lower], closed: true },
    { t: 'rect', p: [[-1720, -120], [-120, -120 - 450]] },
    { t: 'dim', p: [[-1720, 220], [-120, 220]], off: 40 },
  ] };
}

// l'ala disegnata sul quaderno (1 quadretto = 100 mm), con la pianta completata: ala curva 1000 × 712 × 460 con due FORI
// passanti; in alto in ogni foro un'aletta (corpo 2) incernierata, aperta all'indietro come una porta basculante del garage
export function notebookWing() {
  const out = [], inn = [], cx = 800, cy = 550, a = 700, b = 450, N = 24;
  for (let i = 0; i <= N; i++) {
    const th = (i / N) * Math.PI / 2, p = [cx - a * Math.cos(th), cy - b * Math.sin(th)];
    const nx = Math.cos(th) / a, ny = Math.sin(th) / b, nl = Math.hypot(nx, ny);            // normale verso il centro dell'ellisse
    const t = 6 + 34 * Math.sin(Math.min(1, i / N * 1.15) * Math.PI * 0.5) * (i < N ? 1 : 0.75);
    out.push(p); inn.push([p[0] + nx / nl * t, p[1] + ny / nl * t]);
  }
  const prof = [...out, [cx + 12, 100 + 20], ...inn.reverse()];                               // bordo d'attacco arrotondato davanti
  const R = (x0, y0, x1, y1, o = {}) => ({ t: 'rect', p: [[x0, y0], [x1, y1]], ...o });
  const PL = (p, o = {}) => ({ t: 'pline', p, closed: true, ...o });
  const L = (a2, b2) => ({ t: 'line', p: [a2, b2], thin: true });
  const HX = [[-980, -780], [-440, -240]];                       // i due fori (larghezza)
  const ents = [
    // PROSPETTO: l'ala vista da davanti, i due fori e dentro le alette (corpo 2) appese in alto
    R(-1100, 100, -100, 560),
    ...HX.map(([x0, x1]) => R(x0, 240, x1, 380, { hole: true })),
    ...HX.map(([x0, x1]) => PL([[x0 + 5, 390], [x1 - 5, 390], [x1 - 35, 288], [x0 + 35, 288]], { body: 2 })),
    // PROFILO: ala curva (davanti a destra, bassa; dietro a sinistra, alta) e l'aletta aperta all'indietro, incernierata in alto nel foro
    { t: 'spline', p: prof, closed: true },
    PL([[150, 382], [108, 290], [88, 299], [130, 391]], { body: 2 }),
    // PIANTA: ala vista dall'alto (dietro in alto, davanti in basso), i fori e sotto le alette (nascoste: tratteggiate)
    R(-1100, -100, -100, -812),
    ...HX.map(([x0, x1]) => R(x0, -152, x1, -293, { hole: true })),
    ...HX.map(([x0, x1]) => ({ t: 'pline', p: [[x0 + 5, -130], [x1 - 5, -130], [x1 - 35, -88], [x0 + 35, -88], [x0 + 5, -130]], closed: false, dash: true })),
    // richiami: prospetto → profilo (altezze del foro), profilo → raccordo a 45° → pianta
    L([-240, 380], [152, 380]), L([-240, 240], [293, 240]),
    L([152, 380], [152, -152]), L([152, -152], [-240, -152]), L([293, 240], [293, -293]), L([293, -293], [-240, -293]),
    L([100, 100], [100, -100]), L([100, -100], [-100, -100]), L([812, 100], [812, -812]), L([812, -812], [-100, -812]),
    // quote
    { t: 'dim', p: [[-1100, 560], [-100, 560]], off: 60 }, { t: 'dim', p: [[100, 560], [812, 560]], off: 60 },
    { t: 'dim', p: [[-1100, 100], [-1100, 560]], off: 60 }, { t: 'dim', p: [[-1100, -100], [-1100, -812]], off: -60 },
    { t: 'dim', p: [[-980, 240], [-780, 240]], off: -40 }, { t: 'dim', p: [[-780, 240], [-780, 380]], off: -30 },
  ];
  return { ents };
}

// l'ala del quaderno migliorata: curva meno ripida (bordo d'uscita 140 mm più alto del bordo d'attacco), stessi due fori
// con l'aletta basculante (ora sono vere fessure), e le PARATIE ai lati (corpo 3)
export function notebookWing2() { return wingDrawing({ span: 1000, chord: 700, rise: 140, thick: 0.07 }); }
// la stessa ala (due fori con l'aletta basculante, paratie) resa SNELLA: più larga, più corta da davanti a dietro, più bassa
export function notebookWing3() { return wingDrawing({ span: 1600, chord: 420, rise: 80, thick: 0.065 }); }
// disegno dell'ala del quaderno con le misure date (mm): larghezza, corda, quanto è più alto il bordo d'uscita, spessore relativo
export function wingDrawing({ span, chord: c, rise, thick }) {
  const TE = 100, LE = TE + c, X0 = -100 - span, k = c / 700;            // k: le misure del vecchio disegno in proporzione alla corda
  const mid = u => 100 + rise * u ** 1.8;                                   // u: 0 = bordo d'attacco (davanti), 1 = bordo d'uscita
  const yt = u => thick * c * 5 * (0.2969 * Math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u ** 3 - 0.1036 * u ** 4) + 1.5;
  const up = [], lo = [];
  for (let i = 0; i <= 30; i++) { const u = (1 - Math.cos(Math.PI * i / 30)) / 2, d = LE - u * c; up.push([d, mid(u) + yt(u)]); lo.push([d, mid(u) - yt(u)]); }
  const prof = [...up, ...lo.reverse().slice(1, -1)];
  const hU = d => { const u = (LE - d) / c; return mid(u) + yt(u); }, hL = d => { const u = (LE - d) / c; return mid(u) - yt(u); };
  const R = (x0, y0, x1, y1, o = {}) => ({ t: 'rect', p: [[x0, y0], [x1, y1]], ...o });
  const PL = (p, o = {}) => ({ t: 'pline', p, closed: true, ...o });
  const OPEN = (p, o = {}) => ({ t: 'pline', p: [...p, p[0]], closed: false, ...o });
  const L = (a2, b2) => ({ t: 'line', p: [a2, b2], thin: true });
  const r0 = v => Math.round(v);
  // fori: al 12–32 % e al 66–86 % della larghezza; da 29 % a 53 % della corda (dal dietro)
  const HX = [[0.12, 0.32], [0.66, 0.86]].map(([a, b]) => [r0(X0 + a * span), r0(X0 + b * span)]);
  const d0 = r0(TE + 0.286 * c), d1 = r0(TE + 0.529 * c);
  const fTop = r0(hL(d0)), fBot = r0(fTop - 75 * k), fa = r0(85 * k), fb = r0(97 * k), fc = r0(12 * k), fd = r0(13 * k), fe = r0(16 * k);
  const fl = [[d0, fTop + 3], [d0 - fa, fBot], [d0 - fb, fBot + fd], [d0 - fc, fTop + fe]];
  const nar = r0(30 * k);                                                     // l'aletta si stringe in basso
  const top = Math.ceil(hU(TE)) + r0(45 * k), EP = [[X0 - 20, X0], [-100, -80]];
  const epProf = [[TE - 40, 60], [LE + 50, 60], [LE + 50, 60 + r0(100 * k)], [r0(TE + 0.46 * c), r0(mid(0.55) + 75 * k)], [TE - 40, top]];
  return { ents: [
    // PROSPETTO: ala, fori (si vedono schiacciati perché l'ala è poco inclinata), alette (corpo 2), paratie (corpo 3)
    R(X0, r0(hL(LE - 2)) - 4, -100, Math.ceil(hU(TE))),
    ...HX.map(([x0, x1]) => OPEN([[x0, r0(hL(d1))], [x1, r0(hL(d1))], [x1, r0(hU(d0))], [x0, r0(hU(d0))]])),
    ...HX.map(([x0, x1]) => PL([[x0 + 5, fTop + fe], [x1 - 5, fTop + fe], [x1 - nar, fBot], [x0 + nar, fBot]], { body: 2 })),
    ...EP.map(([x0, x1]) => R(x0, 60, x1, top, { body: 3 })),
    // PROFILO: ala (davanti a destra), aletta, paratia che copre tutto il profilo
    { t: 'spline', p: prof, closed: true },
    PL(fl, { body: 2 }),
    PL(epProf, { body: 3 }),
    // PIANTA: ala, i due FORI (qui si vedono bene), alette sotto (nascoste), paratie
    R(X0, -TE, -100, -LE),
    ...HX.map(([x0, x1]) => R(x0, -d0, x1, -d1, { hole: true })),
    ...HX.map(([x0, x1]) => OPEN([[x0 + 5, -d0], [x1 - 5, -d0], [x1 - nar, -(d0 - fb)], [x0 + nar, -(d0 - fb)]], { dash: true })),
    ...EP.map(([x0, x1]) => R(x0, -(TE - 40), x1, -(LE + 50), { body: 3 })),
    // richiami
    L([TE, 80], [TE, -TE]), L([TE, -TE], [-100, -TE]), L([LE, 80], [LE, -LE]), L([LE, -LE], [-100, -LE]),
    L([d0, 60], [d0, -d0]), L([d0, -d0], [HX[1][1], -d0]), L([d1, 60], [d1, -d1]), L([d1, -d1], [HX[1][1], -d1]),
    // quote
    { t: 'dim', p: [[X0, top], [-100, top]], off: 50 }, { t: 'dim', p: [[TE, top], [LE, top]], off: 50 },
    { t: 'dim', p: [[HX[0][0], -d0], [HX[0][1], -d0]], off: 30 }, { t: 'dim', p: [[HX[0][1], -d0], [HX[0][1], -d1]], off: 30 },
    { t: 'dim', p: [[-100, -(TE - 40)], [-100, -(LE + 50)]], off: -60 }, { t: 'dim', p: [[X0 - 20, 60], [X0 - 20, top]], off: 50 },
  ] };
}
