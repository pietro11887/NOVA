// CONFRONTO GIRI visto dall'alto: il tuo giro e il "giro perfetto" (pilota computer al massimo, stessa vettura),
// come nei video di analisi: le due traiettorie sulla pianta della pista (la tua colorata: verde dove guadagni,
// rosso dove perdi), le due vetture che corrono insieme, velocità e distacco metro per metro, e le curve dove
// perdi più tempo con il perché (freni prima, passi più piano, riacceleri tardi).
//
// Telemetria di un giro: tel = [t, s, x, z, v, gas, freno, ...] ogni 0,05 s (t dal via del giro, s = metri dal
// traguardo lungo la pista, v in m/s, gas e freno da 0 a 1).
export const TEL_K = 7;

// ---------------------------------------------------------------- giro di riferimento simulato
// makePhys() crea una fisica uguale a quella della tua vettura; si guida col pilota computer senza errori
// (a pezzi, per non bloccare lo schermo). Un giro di lancio, poi si registra il giro lanciato.
export function simulateRefLap({ track, line, makePhys, AIDriver, onProgress, maxT = 600 }) {
  return new Promise(resolve => {
    const p = makePhys(), L = track.length, n = track.count;
    p.reset(Math.floor(n * 0.55), 0);
    const ai = new AIDriver(p, line, 100, 3); ai.errPerLap = 0;
    const dt = 1 / 240; let t = 0, last = p.prCG.s, phase = 0, t0 = 0, next = 0, sim = 0;
    const tel = [], rec = [];
    const chunk = () => {
      const end = performance.now() + 30;
      while (performance.now() < end) {
        for (let k = 0; k < 120; k++) {
          const c = ai.drive(dt, [], t);
          if (c.needRescue) p.reset(p.prCG.i, 0, true);
          p.step(dt, c); t += dt; sim += dt;
          const s = p.prCG.s;
          if (last > L * 0.85 && s < L * 0.15) {
            // traguardo (istante interpolato)
            const f = (L - last) / ((L - last) + s), tc = t - dt + dt * f;
            if (phase === 0) { phase = 1; t0 = tc; next = 0; }
            else { tel.push(+(tc - t0).toFixed(3), L, p.x, p.z, p.speed, c.throttle || 0, c.brake || 0); resolve({ time: tc - t0, tel, rec }); return; }
          }
          if (phase === 1 && t - t0 >= next) { rec.push(+p.x.toFixed(2), +p.y.toFixed(3), +p.z.toFixed(2), +p.yaw.toFixed(4), +p.pitch.toFixed(4), +p.roll.toFixed(4), +(p.steer || 0).toFixed(3)); tel.push(+(t - t0).toFixed(3), +s.toFixed(1), +p.x.toFixed(2), +p.z.toFixed(2), +p.speed.toFixed(2), +(c.throttle || 0).toFixed(2), +(c.brake || 0).toFixed(2)); next += 0.05; }
          last = s;
        }
        if (sim > maxT) { resolve(null); return; }
      }
      onProgress && onProgress(phase === 0 ? Math.min(0.45, sim / 120) : 0.5 + 0.5 * Math.min(1, (last / L)));
      setTimeout(chunk, 0);
    };
    chunk();
  });
}

// ---------------------------------------------------------------- calcoli
// tempi e velocità su una griglia di distanza (ogni 2 m), dalla telemetria
function onGrid(tel, L, ds = 2) {
  const N = Math.ceil(L / ds) + 1, T = new Float64Array(N), V = new Float64Array(N), G = new Float64Array(N), B = new Float64Array(N), X = new Float64Array(N), Z = new Float64Array(N);
  const S = []; let off = 0, prev = -1;
  for (let k = 0; k < tel.length; k += TEL_K) { let s = tel[k + 1] + off; if (prev >= 0 && s < prev - L / 2) { off += L; s += L; } if (prev >= 0 && s < prev) s = prev; S.push(s); prev = s; }
  let j = 0;
  for (let g = 0; g < N; g++) {
    const s = g * ds;
    while (j < S.length - 2 && S[j + 1] < s) j++;
    const a = j * TEL_K, b = Math.min(S.length - 1, j + 1) * TEL_K, sa = S[j], sb = S[Math.min(S.length - 1, j + 1)];
    const f = sb > sa ? Math.max(0, Math.min(1, (s - sa) / (sb - sa))) : 0, m = (i) => tel[a + i] + (tel[b + i] - tel[a + i]) * f;
    T[g] = m(0); X[g] = m(2); Z[g] = m(3); V[g] = m(4); G[g] = m(5); B[g] = m(6);
  }
  return { T, V, G, B, X, Z, N, ds };
}
// curve della pista: tratti con raggio sotto i 160 m (dalla linea ideale), numerati dal traguardo
function findCorners(track, line) {
  const n = track.count, step = track.step, curv = line.curv, k = new Uint8Array(n);
  for (let i = 0; i < n; i++) k[i] = curv[i] > 1 / 160 ? 1 : 0;
  const out = []; let i = 0;
  while (i < n) {
    if (!k[i]) { i++; continue; }
    let j = i; while (j < n && k[j]) j++;
    out.push([i * step, j * step]); i = j;
  }
  // tratti vicini (meno di 35 m) uniti; tratti cortissimi (sotto 12 m) tolti
  const m = [];
  for (const c of out) { if (m.length && c[0] - m[m.length - 1][1] < 35) m[m.length - 1][1] = c[1]; else m.push(c.slice()); }
  return m.filter(c => c[1] - c[0] >= 12);
}
// dove e perché si perde tempo, curva per curva
function analyse(me, ref, corners, L) {
  const ds = me.ds, N = Math.min(me.N, ref.N), idx = s => Math.max(0, Math.min(N - 1, Math.round(s / ds)));
  const delta = g => me.T[g] - ref.T[g];
  const res = [];
  let prevEnd = 0;
  corners.forEach((c, n) => {
    const end = Math.min(L, (corners[n + 1] ? Math.min(c[1] + 80, (c[1] + corners[n + 1][0]) / 2) : c[1] + 80));
    const lost = delta(idx(end)) - delta(idx(prevEnd));
    // frenata: primo punto prima della curva col freno sopra il 20 %
    const brakeAt = D => { for (let g = idx(Math.max(0, c[0] - 260)); g <= idx(c[0] + 30); g++) if (D.B[g] > 0.2) return g * ds; return null; };
    const minV = D => { let v = 1e9, at = c[0]; for (let g = idx(c[0]); g <= idx(c[1]); g++) if (D.V[g] < v) { v = D.V[g]; at = g * ds; } return [v, at]; };
    const gasAt = (D, from) => { for (let g = idx(from); g <= idx(Math.min(L, c[1] + 150)); g++) if (D.G[g] > 0.85 && D.B[g] < 0.05) return g * ds; return null; };
    const bM = brakeAt(me), bR = brakeAt(ref), [vM, aM] = minV(me), [vR, aR] = minV(ref), gM = gasAt(me, aM), gR = gasAt(ref, aR);
    const tips = [];
    if (bM != null && bR != null && Math.abs(bM - bR) > 8) tips.push(bM < bR ? `freni ${Math.round(bR - bM)} m troppo presto` : `freni ${Math.round(bM - bR)} m troppo tardi`);
    else if (bM != null && bR == null) tips.push('freni dove il riferimento non frena');
    else if (bM == null && bR != null) tips.push('non freni: arrivi troppo veloce');
    const dv = (vM - vR) * 3.6;
    if (Math.abs(dv) > 3) tips.push(dv < 0 ? `in curva passi ${Math.round(-dv)} km/h più piano` : `in curva passi ${Math.round(dv)} km/h più forte (poi devi correggere?)`);
    if (gM != null && gR != null && gM - gR > 10) tips.push(`riacceleri a fondo ${Math.round(gM - gR)} m più tardi`);
    res.push({ n: n + 1, s0: c[0], s1: c[1], end, lost, tips, vM, vR });
    prevEnd = end;
  });
  return res;
}

// ---------------------------------------------------------------- interfaccia
let css = false;
function addCss() {
  if (css) return; css = true;
  const st = document.createElement('style');
  st.textContent = `#lcBox{position:fixed;inset:0;z-index:95;background:transparent;pointer-events:none;color:#e8ebf0;font-family:'Titillium Web',Arial,sans-serif;display:grid;grid-template-columns:1fr 360px;grid-template-rows:auto 1fr;user-select:none}
#lcBox .lcTop,#lcBox .lcSide,#lcBox .lcPlay,#lcBox .lcMini,#lcBox .lcLeg,#lcBox .lcZoom{pointer-events:auto}#lcBox .lcTop{background:rgba(11,13,18,.92);grid-column:1/-1;display:flex;gap:8px;align-items:center;padding:8px 12px;border-bottom:1px solid #232a36;flex-wrap:wrap}
#lcBox .lcTop b{font-style:italic;font-size:18px;margin-right:6px}#lcBox select,#lcBox button{background:#1a2029;color:#e8ebf0;border:1px solid #2f3a4b;border-radius:6px;padding:6px 9px;font:700 13px 'Titillium Web',Arial,sans-serif}
#lcBox button.on{background:#ff8a1c;color:#111}#lcBox .sp{flex:1}
#lcBox .lcMap{position:relative;min-height:0;pointer-events:auto;touch-action:none}#lcBox .lcMini{position:absolute;right:10px;top:10px;width:230px;height:170px;background:rgba(11,13,18,.75);border-radius:8px}#lcBox canvas.lcC{width:100%;height:100%;display:block}#lcBox .lcZoom{position:absolute;right:10px;top:188px;display:flex;flex-direction:column;gap:6px}
#lcBox .lcSide{background:rgba(11,13,18,.92);border-left:1px solid #232a36;overflow:auto;padding:10px;display:flex;flex-direction:column;gap:10px}
#lcBox .lcTimes{display:grid;grid-template-columns:auto 1fr auto;gap:4px 8px;font-size:14px;align-items:center}#lcBox .lcTimes i{width:12px;height:12px;border-radius:3px;display:inline-block}
#lcBox .lcGap{font-size:26px;font-weight:900}#lcBox canvas.lcG{width:100%;height:120px;background:#0e1117;border-radius:6px}
#lcBox .lcCorner{background:#141922;border:1px solid #232a36;border-radius:8px;padding:7px 9px;cursor:pointer}#lcBox .lcCorner:hover{border-color:#ff8a1c}
#lcBox .lcCorner b{font-size:14px}#lcBox .lcCorner small{display:block;opacity:.8;font-size:12px;line-height:1.35}
#lcBox .lcPlay{position:absolute;left:10px;right:10px;bottom:10px;display:flex;gap:8px;align-items:center;background:rgba(11,13,18,.85);padding:6px 10px;border-radius:8px}
#lcBox .lcPlay input{flex:1}#lcBox .lcLeg{position:absolute;left:10px;top:10px;background:rgba(11,13,18,.8);padding:6px 9px;border-radius:8px;font-size:12px;line-height:1.5}
#lcBox.hideSide{grid-template-columns:1fr 0}#lcBox.hideSide .lcSide{display:none}
@media (max-width:900px),(orientation:portrait){#lcBox{grid-template-columns:1fr 300px}#lcBox .lcMini{width:150px;height:110px}#lcBox .lcZoom{top:126px}#lcBox .lcLeg{display:none}}`;
  document.head.appendChild(st);
}

// laps: [{ name, time, tel }] (i tuoi giri), getRef(kind) → Promise<{ name, time, tel }> per 'ai' / 'best'
export function openCompare({ track, line, laps, refs, onClose, view3d = null }) {
  addCss();
  const box = document.createElement('div'); box.id = 'lcBox'; document.body.appendChild(box);
  const fmt = t => { const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s.toFixed(3).padStart(6, '0')}`; };
  box.innerHTML = `<div class="lcTop"><b>CONFRONTO GIRI</b>
    <span>Il tuo giro</span><select id="lcMe">${laps.map((l, i) => `<option value="${i}">${l.name} · ${fmt(l.time)}</option>`).join('')}</select>
    <span>contro</span><select id="lcRef">${refs.map((r, i) => `<option value="${i}">${r.name}</option>`).join('')}</select>
    <span class="sp"></span><button id="lcClose">CHIUDI</button></div>
    <div class="lcMap" id="lcArea"><div class="lcMini"><canvas class="lcC" id="lcC"></canvas></div>
      <div class="lcZoom"><button id="lcZin">＋</button><button id="lcZout">－</button><button id="lcTilt">🚁</button><button id="lcSideB">☰</button></div>
      <div class="lcLeg"><span style="color:#ff8a1c">●</span> tu (la tua vettura) &nbsp; <span style="color:#b26bff">●</span> giro di riferimento (fantasma)<br>sulla mappa: <span style="color:#3ddc84">━</span> guadagni <span style="color:#ff4d4d">━</span> perdi · rotellina o due dita: zoom</div>
      <div class="lcPlay"><button id="lcPP">▶</button><input type="range" id="lcT" min="0" max="1000" value="0"><button id="lcSpd">×1</button><span id="lcNow" style="min-width:130px;font-variant-numeric:tabular-nums"></span></div></div>
    <div class="lcSide"><div class="lcTimes" id="lcTimes"></div><div><small>VELOCITÀ (km/h) lungo il giro</small><canvas class="lcG" id="lcV"></canvas></div>
      <div><small>DISTACCO (s): sopra lo zero sei dietro</small><canvas class="lcG" id="lcD"></canvas></div><div id="lcList"></div></div>`;
  const $ = id => box.querySelector('#' + id), cv = $('lcC'), g = cv.getContext('2d');
  const S = track.samples, n = track.count, L = track.length, corners = findCorners(track, line);
  // pista: bordi e ingombro
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const s of S) { x0 = Math.min(x0, s.x); x1 = Math.max(x1, s.x); z0 = Math.min(z0, s.z); z1 = Math.max(z1, s.z); }
  let view = { cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, k: 1 };
  const fit = () => { const w = cv.clientWidth || 800, h = cv.clientHeight || 600; view = { cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, k: Math.min(w / (x1 - x0 + 60), h / (z1 - z0 + 60)) }; };
  const toS = (x, z) => [(x - view.cx) * view.k + cv.clientWidth / 2, (z - view.cz) * view.k + cv.clientHeight / 2];
  let me = null, ref = null, info = [], meT = 0, playT = 0, playing = false, spd = 1;

  function compute() {
    const L2 = L;
    me = onGrid(laps[+$('lcMe').value].tel, L2); me.lap = laps[+$('lcMe').value];
    info = analyse(me, ref, corners, L2);
    meT = Math.max(me.lap.time, ref.lap.time);
    const dTot = me.lap.time - ref.lap.time;
    $('lcTimes').innerHTML = `<i style="background:#ff8a1c"></i><span>${me.lap.name}</span><b>${fmt(me.lap.time)}</b>
      <i style="background:#b26bff"></i><span>${ref.lap.name}</span><b>${fmt(ref.lap.time)}</b>
      <span></span><span class="lcGap" style="color:${dTot > 0 ? '#ff6b5b' : '#3ddc84'}">${dTot >= 0 ? '+' : '−'}${Math.abs(dTot).toFixed(3)} s</span><span></span>`;
    const worst = info.filter(c => c.lost > 0.03).sort((a, b) => b.lost - a.lost).slice(0, 5);
    $('lcList').innerHTML = `<small>DOVE PERDI DI PIÙ (tocca per vederla)</small>` + (worst.length ? worst.map(c => `<div class="lcCorner" data-c="${c.n - 1}"><b>Curva ${c.n} · −${c.lost.toFixed(2)} s</b><small>${c.tips.length ? c.tips.join('<br>') : 'traiettoria diversa: guarda la linea sulla mappa'}</small><small style="opacity:.6">velocità minima: tu ${Math.round(c.vM * 3.6)} · rif. ${Math.round(c.vR * 3.6)} km/h</small></div>`).join('')
      : '<div class="lcCorner"><b>Niente da segnalare</b><small>In nessuna curva perdi più di tre centesimi: ottimo giro!</small></div>')
      + (info.some(c => c.lost < -0.05) ? `<small style="display:block;margin-top:6px">DOVE SEI PIÙ VELOCE: ${info.filter(c => c.lost < -0.05).map(c => `curva ${c.n} (${c.lost.toFixed(2)} s)`).join(', ')}</small>` : '');
    box.querySelectorAll('[data-c]').forEach(b => b.onclick = () => zoomTo(info[+b.dataset.c]));
    if (view3d && view3d.setLines) view3d.setLines({ me: { X: me.X, Z: me.Z, N: me.N, ds: me.ds, col: lineColors() }, ref: { X: ref.X, Z: ref.Z, N: ref.N, ds: ref.ds } });
    graphs(); draw();
  }
  async function setRef() {
    $('lcTimes').innerHTML = '<span></span><span>Calcolo il giro di riferimento…</span><span></span>';
    const r = await refs[+$('lcRef').value].get(p => { $('lcTimes').innerHTML = `<span></span><span>Il pilota computer gira con la tua vettura… ${Math.round(p * 100)} %</span><span></span>`; });
    if (!r) { $('lcTimes').innerHTML = '<span></span><span>Giro di riferimento non disponibile.</span><span></span>'; return; }
    ref = onGrid(r.tel, L); ref.lap = r; compute();
  }
  const zoomTo = c => {
    // riproduzione dall'inizio della frenata (la telecamera dall'alto segue le due vetture)
    playT = me.T[Math.max(0, Math.round(Math.max(0, c.s0 - 150) / me.ds))]; playing = true; $('lcPP').textContent = '❚❚'; spd = spd > 1 ? 1 : spd; $('lcSpd').textContent = '×' + spd; draw();
  };
  // colore di ogni punto della tua linea: verde dove guadagni, rosso dove perdi (derivata del distacco)
  function lineColors() {
    const N = Math.min(me.N, ref.N), out = [];
    for (let k = 0; k < N; k++) {
      const k0 = Math.max(0, k - 5), k1 = Math.min(N - 1, k + 5), r = ((me.T[k1] - ref.T[k1]) - (me.T[k0] - ref.T[k0])) / ((k1 - k0) * me.ds);   // s di distacco per metro
      const u = Math.max(-1, Math.min(1, r / 0.004)), a = Math.abs(u), C = u > 0 ? [255, 77, 77] : [61, 220, 132];
      out.push([Math.round(225 + (C[0] - 225) * a), Math.round(225 + (C[1] - 225) * a), Math.round(225 + (C[2] - 225) * a)]);
    }
    return out;
  }
  // grafici: velocità e distacco lungo la distanza
  function graphs() {
    for (const [id, f] of [['lcV', 'v'], ['lcD', 'd']]) {
      const c = $(id), w = c.width = c.clientWidth * 2, h = c.height = c.clientHeight * 2, q = c.getContext('2d'), N = Math.min(me.N, ref.N);
      q.clearRect(0, 0, w, h);
      for (const cn of corners) { q.fillStyle = 'rgba(255,255,255,0.05)'; q.fillRect(cn[0] / L * w, 0, (cn[1] - cn[0]) / L * w, h); }
      if (f === 'v') {
        let vm = 0; for (let k = 0; k < N; k++) vm = Math.max(vm, me.V[k], ref.V[k]);
        for (const [D, col] of [[ref, '#b26bff'], [me, '#ff8a1c']]) { q.strokeStyle = col; q.lineWidth = 2; q.beginPath(); for (let k = 0; k < N; k++) { const X = k / (N - 1) * w, Y = h - D.V[k] / vm * (h - 8) - 4; k ? q.lineTo(X, Y) : q.moveTo(X, Y); } q.stroke(); }
      } else {
        let dm = 0.2; for (let k = 0; k < N; k++) dm = Math.max(dm, Math.abs(me.T[k] - ref.T[k]));
        q.strokeStyle = '#555'; q.beginPath(); q.moveTo(0, h / 2); q.lineTo(w, h / 2); q.stroke();
        q.strokeStyle = '#ffd21e'; q.lineWidth = 2; q.beginPath(); for (let k = 0; k < N; k++) { const X = k / (N - 1) * w, Y = h / 2 - (me.T[k] - ref.T[k]) / dm * (h / 2 - 6); k ? q.lineTo(X, Y) : q.moveTo(X, Y); } q.stroke();
        q.fillStyle = '#aaa'; q.font = '20px sans-serif'; q.fillText(`±${dm.toFixed(2)} s`, 6, 20);
      }
      c.dataset.k = f;
    }
  }
  // posizione al tempo t (dalla telemetria)
  const posAt = (tel, t) => { const m = tel.length / TEL_K; let lo = 0, hi = m - 1; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (tel[mid * TEL_K] < t) lo = mid; else hi = mid; } const a = lo * TEL_K, b = hi * TEL_K, f = Math.max(0, Math.min(1, (t - tel[a]) / Math.max(1e-6, tel[b] - tel[a]))); return [tel[a + 2] + (tel[b + 2] - tel[a + 2]) * f, tel[a + 3] + (tel[b + 3] - tel[a + 3]) * f, tel[a + 4] + (tel[b + 4] - tel[a + 4]) * f, tel[a + 1] + (tel[b + 1] - tel[a + 1]) * f]; };
  function draw() {
    const dpr = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); fit(); }
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    // asfalto
    g.fillStyle = '#3a3f47'; g.beginPath();
    for (let i = 0; i <= n; i++) { const s = S[i % n], [X, Y] = toS(s.x + s.nx * (s.hwL ?? s.hw), s.z + s.nz * (s.hwL ?? s.hw)); i ? g.lineTo(X, Y) : g.moveTo(X, Y); }
    for (let i = n; i >= 0; i--) { const s = S[i % n], [X, Y] = toS(s.x - s.nx * (s.hwR ?? s.hw), s.z - s.nz * (s.hwR ?? s.hw)); g.lineTo(X, Y); }
    g.fill('evenodd');
    g.strokeStyle = '#d8dbe0'; g.lineWidth = 1;
    for (const sd of [1, -1]) { g.beginPath(); for (let i = 0; i <= n; i++) { const s = S[i % n], hw = sd > 0 ? (s.hwL ?? s.hw) : (s.hwR ?? s.hw), [X, Y] = toS(s.x + s.nx * hw * sd, s.z + s.nz * hw * sd); i ? g.lineTo(X, Y) : g.moveTo(X, Y); } g.stroke(); }
    // traguardo
    { const s = S[0], [a, b] = toS(s.x + s.nx * s.hw, s.z + s.nz * s.hw), [c, d] = toS(s.x - s.nx * s.hw, s.z - s.nz * s.hw); g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); }
    // numeri delle curve
    g.font = '700 9px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
    corners.forEach((c, k) => { const i = Math.round((c[0] + c[1]) / 2 / track.step) % n, s = S[i], sg = line.off[i] > 0 ? -1 : 1, off = (s.hw + 14 / view.k) * sg, [X, Y] = toS(s.x + s.nx * off, s.z + s.nz * off); g.fillStyle = 'rgba(0,0,0,0.6)'; g.beginPath(); g.arc(X, Y, 6, 0, 7); g.fill(); g.fillStyle = '#fff'; g.fillText(String(k + 1), X, Y); });
    if (!me || !ref) return;
    const N = Math.min(me.N, ref.N), lw = 1.6;
    // riferimento
    g.strokeStyle = '#b26bff'; g.lineWidth = lw; g.beginPath(); for (let k = 0; k < N; k++) { const [X, Y] = toS(ref.X[k], ref.Z[k]); k ? g.lineTo(X, Y) : g.moveTo(X, Y); } g.stroke();
    // il tuo: colore da quanto guadagni o perdi in quel tratto (derivata del distacco)
    g.lineWidth = lw * 1.2;
    const cols = lineColors();
    for (let k = 0; k < N - 1; k++) {
      const c = cols[k]; g.strokeStyle = `rgb(${c[0]},${c[1]},${c[2]})`;
      const [X, Y] = toS(me.X[k], me.Z[k]), [X2, Y2] = toS(me.X[k + 1], me.Z[k + 1]); g.beginPath(); g.moveTo(X, Y); g.lineTo(X2, Y2); g.stroke();
    }
    // le due vetture al tempo della riproduzione
    const pr = posAt(ref.lap.tel, playT), pm = posAt(me.lap.tel, playT);
    for (const [p, col] of [[pr, '#b26bff'], [pm, '#ff8a1c']]) { const [X, Y] = toS(p[0], p[1]); g.fillStyle = col; g.strokeStyle = '#000'; g.lineWidth = 1.5; g.beginPath(); g.arc(X, Y, 4.5, 0, 7); g.fill(); g.stroke(); }
    if (view3d) view3d.setTime(Math.min(playT, me.lap.time), Math.min(playT, ref.lap.time), me.lap, ref.lap);
    // distacco in quel momento (metri e secondi)
    const gapM = pr[3] - pm[3], gi = Math.max(0, Math.min(N - 1, Math.round(pm[3] / me.ds))), gapS = me.T[gi] - ref.T[gi];
    $('lcNow').textContent = `${fmt(Math.min(playT, meT))} · ${gapS >= 0 ? '+' : '−'}${Math.abs(gapS).toFixed(2)} s · ${Math.round(Math.abs(gapM))} m`;
    $('lcT').value = Math.round(playT / meT * 1000);
    // indicatori sui grafici
    for (const id of ['lcV', 'lcD']) { const c = $(id), q = c.getContext('2d'); graphsOne(id); const X = pm[3] / L * c.width; q.strokeStyle = '#fff'; q.lineWidth = 2; q.beginPath(); q.moveTo(X, 0); q.lineTo(X, c.height); q.stroke(); }
  }
  // ridisegna un grafico senza ricalcolare tutto (per il cursore)
  let gCache = {};
  function graphsOne(id) { const c = $(id); if (!gCache[id]) gCache[id] = document.createElement('canvas'); const k = gCache[id]; if (k.w !== me || k.width !== c.width) { k.width = c.width; k.height = c.height; k.getContext('2d').drawImage(c, 0, 0); k.w = me; } c.getContext('2d').clearRect(0, 0, c.width, c.height); c.getContext('2d').drawImage(k, 0, 0); }

  // riproduzione
  let lastF = performance.now();
  const tick = now => { if (!document.body.contains(box)) return; const dt = Math.min(0.1, (now - lastF) / 1000); lastF = now; if (playing && me && ref) { playT += dt * spd; if (playT > meT) { playT = meT; playing = false; $('lcPP').textContent = '▶'; } draw(); } requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  $('lcPP').onclick = () => { if (playT >= meT) playT = 0; playing = !playing; $('lcPP').textContent = playing ? '❚❚' : '▶'; };
  $('lcSpd').onclick = () => { spd = spd === 1 ? 2 : spd === 2 ? 4 : spd === 4 ? 0.5 : 1; $('lcSpd').textContent = '×' + spd; };
  $('lcT').oninput = () => { playT = +$('lcT').value / 1000 * meT; draw(); };
  $('lcMe').onchange = () => { gCache = {}; compute(); };
  $('lcRef').onchange = () => { gCache = {}; setRef(); };
  const zoom = f => { if (view3d) view3d.zoom(f); };
  $('lcZin').onclick = () => zoom(0.8); $('lcZout').onclick = () => zoom(1.25);
  $('lcTilt').onclick = () => { if (view3d) $('lcTilt').textContent = view3d.tilt() ? '⬇' : '🚁'; };
  $('lcSideB').onclick = () => { box.classList.toggle('hideSide'); };
  const area = $('lcArea'), ptr = new Map(); let pinch = null;
  area.onpointerdown = e => { if (e.target !== area) return; area.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); };
  area.onpointermove = e => { if (!ptr.has(e.pointerId)) return; ptr.set(e.pointerId, [e.clientX, e.clientY]); if (ptr.size === 2) { const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom(pinch / d); pinch = d; } };
  area.onpointerup = area.onpointercancel = e => { ptr.delete(e.pointerId); pinch = null; };
  area.onwheel = e => { e.preventDefault(); zoom(e.deltaY > 0 ? 1.12 : 0.89); };
  const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } else if (e.key === ' ') { e.preventDefault(); e.stopPropagation(); $('lcPP').click(); } };
  addEventListener('keydown', onKey, true);
  const onResize = () => { gCache = {}; if (me && ref) graphs(); draw(); };
  addEventListener('resize', onResize);
  const close = () => { removeEventListener('keydown', onKey, true); removeEventListener('resize', onResize); box.remove(); onClose && onClose(); };
  $('lcClose').onclick = close;
  requestAnimationFrame(() => { fit(); draw(); setRef(); });
  return { close };
}
