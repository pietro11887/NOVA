// Laboratorio: un pezzo disegnato a mano in proiezioni ortogonali (metodo europeo) diventa un pezzo 3D sulla macchina.
//
// 1) foto del foglio → tre sagome: si separa il tratto scuro dal foglio (soglia di Otsu), si raccolgono i disegni
//    (i pezzi grandi: scritte e numeri piccoli si scartano), ogni disegno si riempie (quello che non si raggiunge
//    da fuori senza passare il tratto) e si tolgono le linee sottili (quote, linee di richiamo).
//    Le tre viste si riconoscono dalla posizione: prospetto in alto a sinistra, profilo alla sua destra, pianta sotto.
// 2) ricostruzione: un punto dello spazio fa parte del pezzo se sta dentro tutte e tre le sagome (intersezione delle
//    estrusioni, come si fa a disegno tecnico al contrario); la superficie si ricava a griglia e si liscia.
//    Prospetto = vista da davanti della macchina; nel metodo europeo il davanti del pezzo sta in basso nella pianta
//    e a destra nel profilo.
// 3) aerodinamica semplificata (come nei simulatori): superficie in pianta, apertura, corda, allungamento, spessore,
//    incurvatura e incidenza del profilo → carico (verso il basso) e resistenza; peso dal volume.
import * as THREE from 'three';

// ------------------------------------------------------------------ immagine → sagome
const otsu = (gray) => {
  const h = new Float64Array(256); for (let i = 0; i < gray.length; i++) h[gray[i]]++;
  const N = gray.length; let sum = 0; for (let t = 0; t < 256; t++) sum += t * h[t];
  let sB = 0, wB = 0, best = 0, th = 128;
  for (let t = 0; t < 256; t++) { wB += h[t]; if (!wB) continue; const wF = N - wB; if (!wF) break; sB += t * h[t]; const mB = sB / wB, mF = (sum - sB) / wF, v = wB * wF * (mB - mF) ** 2; if (v > best) { best = v; th = t; } }
  return th;
};
// massimo (dilata) o minimo (erode) 3×3, ripetuto
function morph(m, w, h, passes, grow) {
  let a = m, b = new Uint8Array(m.length);
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let v = grow ? 0 : 1;
      for (let dy = -1; dy <= 1 && (grow ? !v : v); dy++) { const yy = y + dy; if (yy < 0 || yy >= h) { if (!grow) v = 0; continue; }
        for (let dx = -1; dx <= 1; dx++) { const xx = x + dx; const q = xx < 0 || xx >= w ? 0 : a[yy * w + xx]; if (grow ? q : !q) { v = grow ? 1 : 0; break; } } }
      b[y * w + x] = v;
    }
    const t = a; a = b; b = t === m ? new Uint8Array(m.length) : t;
  }
  return a;
}
// pezzi connessi (8 vicini): etichette e riquadri
function components(m, w, h) {
  const lab = new Int32Array(m.length).fill(-1), q = new Int32Array(m.length), out = [];
  for (let s = 0; s < m.length; s++) {
    if (!m[s] || lab[s] >= 0) continue;
    const id = out.length; let qh = 0, qt = 0, n = 0, x0 = w, x1 = 0, y0 = h, y1 = 0;
    q[qt++] = s; lab[s] = id;
    while (qh < qt) {
      const p = q[qh++], x = p % w, y = (p / w) | 0; n++;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; const r = yy * w + xx; if (m[r] && lab[r] < 0) { lab[r] = id; q[qt++] = r; } }
    }
    out.push({ id, n, x0, x1, y0, y1 });
  }
  return { lab, out };
}

// legge il foglio (immagine, canvas o file) e restituisce le tre viste
export async function readSheet(src) {
  let img = src;
  if (src instanceof Blob) img = await createImageBitmap(src);
  const k = Math.min(1, 1100 / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * k)), h = Math.max(1, Math.round(img.height * k));
  const draw = ang => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.translate(w / 2, h / 2); g.rotate(ang); g.drawImage(img, -w / 2, -h / 2, w, h); return cv; };
  let res = detect(draw(0));
  // foglio storto: l'angolo che rende più stretto il riquadro del disegno più grande; si raddrizza e si rilegge
  if (res.views.length) {
    const v = res.views[0], pts = [];
    for (let i = 0; i < v.mask.length; i += Math.max(1, Math.floor(v.mask.length / 6000))) if (v.mask[i]) pts.push([i % v.w, (i / v.w) | 0]);
    let best = 0, bestA = Infinity;
    for (let a = -12; a <= 12; a += 0.25) { const c = Math.cos(a * Math.PI / 180), s = Math.sin(a * Math.PI / 180); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (const [x, y] of pts) { const X = x * c - y * s, Y = x * s + y * c; if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y; }
      const A = (x1 - x0) * (y1 - y0); if (A < bestA - 1e-6) { bestA = A; best = a; } }
    if (Math.abs(best) > 0.4) { const r2 = detect(draw(best * Math.PI / 180)); if (r2.found || !res.found) { r2.skew = best; res = r2; } }
  }
  return res;
}

function detect(cv) {
  const w = cv.width, h = cv.height, g = cv.getContext('2d', { willReadFrequently: true });
  const px = g.getImageData(0, 0, w, h).data, gray = new Uint8Array(w * h);
  for (let i = 0; i < gray.length; i++) gray[i] = (px[i * 4] * 0.3 + px[i * 4 + 1] * 0.59 + px[i * 4 + 2] * 0.11) | 0;
  // luce non uniforme del foglio: si confronta ogni punto con la media dei dintorni (sfondo stimato a blocchi)
  const B = 32, bw = Math.ceil(w / B), bh = Math.ceil(h / B), bg = new Float32Array(bw * bh);
  for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
    let mx = 0; const vals = [];
    for (let y = by * B; y < Math.min(h, by * B + B); y += 2) for (let x = bx * B; x < Math.min(w, bx * B + B); x += 2) vals.push(gray[y * w + x]);
    vals.sort((a, b) => a - b); mx = vals[Math.floor(vals.length * 0.8)] || 255; bg[by * bw + bx] = mx;
  }
  const rel = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const b = bg[Math.min(bh - 1, (y / B) | 0) * bw + Math.min(bw - 1, (x / B) | 0)]; rel[y * w + x] = Math.max(0, Math.min(255, 255 - (b - gray[y * w + x]) * 2.2)); }
  const th = Math.min(200, otsu(rel));
  const dark = new Uint8Array(w * h); for (let i = 0; i < dark.length; i++) dark[i] = rel[i] < th ? 1 : 0;
  // tratto un po' ingrossato (chiude i buchi della linea), pezzi grandi = disegni
  const thick = morph(dark, w, h, 2, true);
  const { lab, out } = components(thick, w, h);
  const minBox = w * h * 0.004;
  // (quello che tocca il bordo della foto è il tavolo o l'ombra attorno al foglio, non un disegno)
  const cand = out.filter(c => (c.x1 - c.x0 + 1) * (c.y1 - c.y0 + 1) > minBox && c.x0 > 2 && c.y0 > 2 && c.x1 < w - 3 && c.y1 < h - 3);
  const views = [];
  for (const c of cand) {
    // riempimento: dentro il riquadro, quello che dal bordo non si raggiunge senza attraversare il tratto
    const cw = c.x1 - c.x0 + 3, ch = c.y1 - c.y0 + 3, outside = new Uint8Array(cw * ch), q = new Int32Array(cw * ch); let qh = 0, qt = 0;
    const wall = (x, y) => { const X = x + c.x0 - 1, Y = y + c.y0 - 1; return X >= 0 && Y >= 0 && X < w && Y < h && lab[Y * w + X] === c.id; };
    for (let x = 0; x < cw; x++) for (const y of [0, ch - 1]) if (!wall(x, y) && !outside[y * cw + x]) { outside[y * cw + x] = 1; q[qt++] = y * cw + x; }
    for (let y = 0; y < ch; y++) for (const x of [0, cw - 1]) if (!wall(x, y) && !outside[y * cw + x]) { outside[y * cw + x] = 1; q[qt++] = y * cw + x; }
    while (qh < qt) { const p = q[qh++], x = p % cw, y = (p / cw) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= cw || yy >= ch) continue; const r = yy * cw + xx; if (!outside[r] && !wall(xx, yy)) { outside[r] = 1; q[qt++] = r; } } }
    let fill = new Uint8Array(cw * ch); for (let i = 0; i < fill.length; i++) fill[i] = outside[i] ? 0 : 1;
    // via le linee sottili (quote, richiami, tratteggi): apertura
    const r = Math.max(2, Math.round(Math.min(cw, ch) * 0.012));
    fill = morph(morph(fill, cw, ch, r, false), cw, ch, r, true);
    const cc = components(fill, cw, ch); if (!cc.out.length) continue;
    const big = cc.out.reduce((a, b) => (b.n > a.n ? b : a));
    if (big.n < minBox * 0.3 || Math.min(big.x1 - big.x0, big.y1 - big.y0) < 10) continue;
    const vw = big.x1 - big.x0 + 1, vh = big.y1 - big.y0 + 1, mask = new Uint8Array(vw * vh);
    for (let y = 0; y < vh; y++) for (let x = 0; x < vw; x++) mask[y * vw + x] = cc.lab[(y + big.y0) * cw + x + big.x0] === big.id ? 1 : 0;
    views.push({ w: vw, h: vh, mask, x0: c.x0 - 1 + big.x0, y0: c.y0 - 1 + big.y0, area: big.n });
  }
  views.sort((a, b) => b.area - a.area);
  const res = { img: cv, w, h, views: views.slice(0, 6), found: null, msg: '' };
  if (views.length < 3) { res.msg = `Ho trovato ${views.length} disegni: ne servono 3 (prospetto, profilo, pianta), con il contorno chiuso.`; return res; }
  // quale è quale: prospetto con il profilo alla sua destra (stessa altezza) e la pianta sotto (stessa larghezza)
  const V = views.slice(0, 6), ov = (a0, a1, b0, b1) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0)) / Math.max(1, Math.min(a1 - a0, b1 - b0));
  let best = null;
  for (const F of V) for (const S of V) for (const T of V) {
    if (F === S || F === T || S === T) continue;
    const sc = ov(F.y0, F.y0 + F.h, S.y0, S.y0 + S.h) + ov(F.x0, F.x0 + F.w, T.x0, T.x0 + T.w) + (S.x0 > F.x0 + F.w * 0.5 ? 1 : 0) + (T.y0 > F.y0 + F.h * 0.5 ? 1 : 0)
      - 2.5 * Math.abs(F.h - S.h) / Math.max(F.h, S.h) - 2.5 * Math.abs(F.w - T.w) / Math.max(F.w, T.w);   // (misure in comune coerenti: altezza prospetto = profilo, larghezza prospetto = pianta)
    if (!best || sc > best.sc) best = { sc, front: F, side: S, top: T };
  }
  res.found = best;
  if (best.sc < 1.5) res.msg = 'Le viste non sono messe come a disegno tecnico (prospetto in alto a sinistra, profilo a destra, pianta sotto): controlla il risultato.';
  return res;
}

// ------------------------------------------------------------------ sagome → pezzo (compatto, si salva)
// le sagome si salvano piccole (al massimo 96 punti di lato), codificate a strisce
const enc = (m) => { let s = '', c = m[0], n = 0; for (let i = 0; i <= m.length; i++) { if (i < m.length && m[i] === c && n < 61) n++; else { s += String.fromCharCode(48 + n + (c ? 62 : 0)); if (i < m.length) { c = m[i]; n = 1; } } } return s; };
const dec = (s, len) => { const m = new Uint8Array(len); let p = 0; for (const ch of s) { let v = ch.charCodeAt(0) - 48; const c = v >= 62 ? 1 : 0; v -= c * 62; m.fill(c, p, p + v); p += v; } return m; };
function shrink(v, max = 96) {
  const k = Math.min(1, max / Math.max(v.w, v.h)), w = Math.max(2, Math.round(v.w * k)), h = Math.max(2, Math.round(v.h * k)), m = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0, n = 0; const ax = Math.floor(x / k), bx = Math.min(v.w, Math.ceil((x + 1) / k)), ay = Math.floor(y / k), by = Math.min(v.h, Math.ceil((y + 1) / k));
    for (let yy = ay; yy < by; yy++) for (let xx = ax; xx < bx; xx++) { s += v.mask[yy * v.w + xx]; n++; }
    m[y * w + x] = n && s / n >= 0.5 ? 1 : 0;
  }
  return { w, h, m: enc(m) };
}
// pezzo dalle tre viste trovate; widthMM = larghezza vera del prospetto
export function makePart(found, widthMM, name = 'Pezzo') {
  const F = found.front, S = found.side, T = found.top, s = widthMM / F.w;
  return { v: 1, name, W: widthMM, H: ((F.h + S.h) / 2) * s, L: ((S.w + T.h) / 2) * s, front: shrink(F), side: shrink(S), top: shrink(T),
    slot: 'rear', x: null, y: null, z: 0, pitch: 0, scale: 100, pair: false, flip: false };
}

// pezzo da tre sagome già allineate (dal CAD): ogni maschera copre esattamente l'ingombro del pezzo
// (prospetto: largo × alto; profilo: lungo × alto, davanti a destra; pianta: largo × lungo, davanti in basso); misure in mm
// extra (facoltativo): { bodies: [{ front, side, top }] corpi in più (una vista non disegnata = nessun limite),
//   holes: [{ b, v, mask }] fori del corpo b (0 = principale) passanti nella direzione della vista v }; maschere sull'ingombro intero
export function partFromViews(front, side, top, W, H, L, name = 'Pezzo', extra = null) {
  const R = 160, P = { v: 1, name, W, H, L, front: shrink(front, R), side: shrink(side, R), top: shrink(top, R),
    slot: 'rear', x: null, y: null, z: 0, pitch: 0, scale: 100, pair: false, flip: false };
  if (extra && (extra.bodies?.length || extra.holes?.length)) {
    P.bodies = (extra.bodies || []).map(b => Object.fromEntries(['front', 'side', 'top'].map(k => [k, b[k] ? shrink(b[k], R) : null])));
    P.holes = (extra.holes || []).map(h => ({ b: h.b, v: h.v, m: shrink(h.mask, R) }));
  }
  return P;
}

// griglia di voxel: dentro se sta dentro tutte e tre le sagome
function voxels(p) {
  // risoluzione separata per ogni direzione (anche i pezzi sottili hanno abbastanza punti nello spessore)
  // (i pezzi con fori e corpi in più hanno dettagli piccoli: griglia più fitta)
  const top = p.bodies || p.holes ? 104 : 64, big = Math.max(p.W, p.H, p.L), res = d => Math.max(top > 64 ? 48 : 16, Math.min(top, Math.round(top * d / big)));
  const nx = res(p.W), ny = res(p.H), nz = res(p.L);
  const D = V => (V ? { V, M: dec(V.m, V.w * V.h) } : null);
  const at = (A, u, v) => !A || A.M[Math.min(A.V.h - 1, Math.floor(v * A.V.h)) * A.V.w + Math.min(A.V.w - 1, Math.floor(u * A.V.w))];
  // corpi: 0 = il principale (le tre viste), poi quelli in più; ciascuno con i suoi fori
  const bodies = [{ f: D(p.front), s: D(p.side), t: D(p.top) }, ...(p.bodies || []).map(b => ({ f: D(b.front), s: D(b.side), t: D(b.top) }))];
  for (const b of bodies) b.h = [];
  for (const h of p.holes || []) if (bodies[h.b]) bodies[h.b].h.push({ v: h.v, A: D(h.m) });
  const occ = new Uint8Array(nx * ny * nz), main = bodies.length > 1 ? new Uint8Array(nx * ny * nz) : occ, cut = p.holes ? new Uint8Array(nx * ny * nz) : null;   // main: solo il corpo principale (per il profilo d'ala)
  for (let k = 0; k < nz; k++) {
    let d = (k + 0.5) / nz; if (p.flip) d = 1 - d;               // d: 0 = dietro, 1 = davanti
    for (let j = 0; j < ny; j++) { const up = 1 - (j + 0.5) / ny;
      for (const b of bodies) {
        if (!at(b.s, d, up)) continue;                              // profilo: davanti a destra
        for (let i = 0; i < nx; i++) { const u = (i + 0.5) / nx, o = i + nx * (j + ny * k);
          if (occ[o] || !at(b.f, u, up) || !at(b.t, u, d)) continue;   // pianta: davanti in basso
          if (b.h.some(h => (h.v === 'front' ? at(h.A, u, up) : h.v === 'side' ? at(h.A, d, up) : at(h.A, u, d)))) { if (b === bodies[0]) cut[o] = 1; continue; }   // foro passante
          occ[o] = 1; if (b === bodies[0]) main[o] = 1; }
      }
    }
  }
  return { occ, main, cut, nx, ny, nz, vx: p.W / nx / 1000, vy: p.H / ny / 1000, vz: p.L / nz / 1000 };      // lati dei cubetti in metri
}

// superficie liscia dalla griglia (surface nets) in coordinate del pezzo: x avanti, y su, z di lato (metri, centrata, base a 0)
function surface(G) {
  const { occ, nx, ny, nz, vx, vy, vz } = G, cx = nx + 1, cy = ny + 1;
  const at = (i, j, k) => (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz ? 0 : occ[i + nx * (j + ny * k)]);
  const vid = new Int32Array(cx * cy * (nz + 1)).fill(-1), P = [];
  const ci = (i, j, k) => (i + 1) + cx * ((j + 1) + cy * (k + 1));
  for (let k = -1; k < nz; k++) for (let j = -1; j < ny; j++) for (let i = -1; i < nx; i++) {
    let sx = 0, sy = 0, sz = 0, n = 0;
    const c = [at(i, j, k), at(i + 1, j, k), at(i, j + 1, k), at(i + 1, j + 1, k), at(i, j, k + 1), at(i + 1, j, k + 1), at(i, j + 1, k + 1), at(i + 1, j + 1, k + 1)];
    const s = c.reduce((a, b) => a + b, 0); if (!s || s === 8) continue;
    for (let a = 0; a < 8; a++) for (const b of [a ^ 1, a ^ 2, a ^ 4]) if (b > a && c[a] !== c[b]) {
      sx += ((a & 1) + (b & 1)) / 2; sy += (((a >> 1) & 1) + ((b >> 1) & 1)) / 2; sz += (((a >> 2) & 1) + ((b >> 2) & 1)) / 2; n++;
    }
    vid[ci(i, j, k)] = P.length / 3; P.push(i + sx / n + 0.5, j + sy / n + 0.5, k + sz / n + 0.5);
  }
  const I = [];
  const quad = (a, b, c, d, flip) => { if ([a, b, c, d].some(v => v < 0)) return; if (flip) I.push(a, c, b, a, d, c); else I.push(a, b, c, a, c, d); };
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = -1; i < nx; i++) { const a = at(i, j, k), b = at(i + 1, j, k); if (a === b) continue;
    quad(vid[ci(i, j - 1, k - 1)], vid[ci(i, j, k - 1)], vid[ci(i, j, k)], vid[ci(i, j - 1, k)], b); }
  for (let k = 0; k < nz; k++) for (let j = -1; j < ny; j++) for (let i = 0; i < nx; i++) { const a = at(i, j, k), b = at(i, j + 1, k); if (a === b) continue;
    quad(vid[ci(i - 1, j, k - 1)], vid[ci(i - 1, j, k)], vid[ci(i, j, k)], vid[ci(i, j, k - 1)], b); }
  for (let k = -1; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = at(i, j, k), b = at(i, j, k + 1); if (a === b) continue;
    quad(vid[ci(i - 1, j - 1, k)], vid[ci(i, j - 1, k)], vid[ci(i, j, k)], vid[ci(i - 1, j, k)], b); }
  // lisciatura (i gradini della griglia spariscono, gli spigoli restano morbidi)
  const nV = P.length / 3, nb = Array.from({ length: nV }, () => new Set());
  for (let t = 0; t < I.length; t += 3) for (let e = 0; e < 3; e++) { const a = I[t + e], b = I[t + (e + 1) % 3]; nb[a].add(b); nb[b].add(a); }
  let Q = Float32Array.from(P);
  for (let it = 0; it < 3; it++) { const R = Float32Array.from(Q); for (let v = 0; v < nV; v++) { if (!nb[v].size) continue; let x = 0, y = 0, z = 0; for (const u of nb[v]) { x += Q[u * 3]; y += Q[u * 3 + 1]; z += Q[u * 3 + 2]; } const m = nb[v].size; R[v * 3] = Q[v * 3] * 0.5 + x / m * 0.5; R[v * 3 + 1] = Q[v * 3 + 1] * 0.5 + y / m * 0.5; R[v * 3 + 2] = Q[v * 3 + 2] * 0.5 + z / m * 0.5; } Q = R; }
  // griglia (i = lato, j = su, k = lunghezza dal dietro) → pezzo (x avanti, y su, z lato)
  const pos = new Float32Array(nV * 3);
  for (let v = 0; v < nV; v++) { pos[v * 3] = (Q[v * 3 + 2] - nz / 2) * vz; pos[v * 3 + 1] = Q[v * 3 + 1] * vy; pos[v * 3 + 2] = (Q[v * 3] - nx / 2) * vx; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(I); geo.computeVertexNormals();
  return geo;
}

// numeri della forma (non dipendono da dove è montato)
function shapeStats(G) {
  const { occ, nx, ny, nz, vx, vy, vz } = G, main = G.main || occ;      // il profilo d'ala si legge sul corpo principale
  let Af = 0, Sp = 0, vol = 0; const colF = new Uint8Array(nx * ny), colT = new Uint8Array(nx * nz);
  const midY = new Float64Array(nz), cnt = new Float64Array(nz), thick = new Float64Array(nz);
  let i0 = nx, i1 = -1, k0 = nz, k1 = -1;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (occ[i + nx * (j + ny * k)]) {
    vol++; colF[i + nx * j] = 1; colT[i + nx * k] = 1;
    if (main[i + nx * (j + ny * k)]) { midY[k] += j; cnt[k]++; i0 = Math.min(i0, i); i1 = Math.max(i1, i); k0 = Math.min(k0, k); k1 = Math.max(k1, k); }
  }
  for (const v of colF) Af += v; for (const v of colT) Sp += v;
  for (let k = 0; k < nz; k++) { let n = 0; for (let i = 0; i < nx; i++) if (colT[i + nx * k]) n++; thick[k] = n ? cnt[k] / n : 0; if (cnt[k]) midY[k] /= cnt[k]; }
  Af *= vx * vy; Sp *= vx * vz;
  const span = i1 >= i0 ? (i1 - i0 + 1) * vx : 0, len = k1 >= k0 ? (k1 - k0 + 1) * vz : 0, chord = span ? Sp / span : 0;
  let tMax = 0; for (let k = 0; k < nz; k++) tMax = Math.max(tMax, thick[k] * vy);
  // linea media del profilo: dal bordo d'attacco (davanti, k alto) al bordo d'uscita (dietro, k basso)
  let alpha0 = 0, camber = 0;
  if (k1 > k0) {
    const yLE = midY[k1] * vy, yTE = midY[k0] * vy, c = (k1 - k0) * vz;
    alpha0 = Math.atan2(yTE - yLE, c);              // bordo d'uscita più alto: spinge in giù
    for (let k = k0; k <= k1; k++) if (cnt[k]) { const t = (k - k0) / (k1 - k0), yc = yTE + (yLE - yTE) * t; camber = Math.max(camber, (yc - midY[k] * vy) / c); }
  }
  // FESSURE: fori nel corpo principale; "guidate" se dietro/sotto il foro c'è un'aletta (un altro corpo) nella stessa fetta
  let slotFrac = 0, slotGuided = 0;
  if (G.cut && span) {
    let nc = 0, ng = 0;
    for (let i = i0; i <= i1; i++) {
      let has = false, guide = false;
      for (let k = 0; k < nz && !has; k++) for (let j = 0; j < ny; j++) if (G.cut[i + nx * (j + ny * k)]) { has = true; break; }
      if (!has) continue; nc++;
      for (let k = 0; k < nz && !guide; k++) for (let j = 0; j < ny; j++) { const o = i + nx * (j + ny * k); if (occ[o] && !main[o]) { guide = true; break; } }
      if (guide) ng++;
    }
    slotFrac = nc / (i1 - i0 + 1); slotGuided = nc ? ng / nc : 0;
  }
  // PARATIE (endplate): piastre verticali alle estremità; si riconoscono dalla sezione laterale molto più grande di quella dell'ala
  let endH = 0;
  if (span) {
    const secA = new Float64Array(nx); for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (occ[i + nx * (j + ny * k)]) secA[i]++;
    const mid = [...secA.slice(i0, i1 + 1)].sort((a, b) => a - b)[(i1 - i0) >> 1] || 1;
    const side = (a, b) => { let m = 0; for (let i = Math.max(0, a); i <= Math.min(nx - 1, b); i++) m = Math.max(m, secA[i]); return m; };
    const L = side(0, i0 + 1), R = side(i1 - 1, nx - 1);
    if (L > mid * 2.5 && R > mid * 2.5) endH = Math.min(L, R) * vy * vz / Math.max(0.05, chord);      // altezza media della paratia (m)
  }
  return { Af, Sp, vol: vol * vx * vy * vz, span, len, chord, tMax, AR: chord ? span / chord : 0, alpha0, camber, slotFrac, slotGuided, endH };
}

// spiegazione di paratie e fessure (laboratorio e CAD)
export function aeroNotes(a) {
  const r = [];
  if (a.endK > 1.01) r.push(`PARATIE: l'aria non scappa dai lati, allungamento effettivo ${a.AR.toFixed(1)} → ${a.ARe.toFixed(1)}`);
  if (a.slotFrac > 0) r.push(`FESSURE (fori${a.slotGuided > 0.5 ? ' con aletta' : ''}) sul ${Math.round(a.slotFrac * 100)} % della larghezza: lì lo stallo arriva a ${a.stall2Deg.toFixed(0)}° invece di ${a.stallDeg.toFixed(0)}°`);
  if (a.wing) r.push(`angolo effettivo (incidenza + incurvatura) ${a.aeDeg.toFixed(0)}°`);
  return r.length ? `<div class="lbSub" style="margin:6px 0 0">${r.join('<br>')}</div>` : '';
}

// posti dove montare (monoposto: assi a ±1,8 m dal centro, ruote alte 0,72 m)
export const SLOTS = {
  rear: { name: 'ALA POSTERIORE', x: -2.55, y: 0.78, z: 0 },
  front: { name: 'ALA ANTERIORE', x: 2.45, y: 0.08, z: 0 },
  fin: { name: 'PINNA', x: -1.4, y: 0.95, z: 0 },
  side: { name: 'PANCE', x: -0.3, y: 0.12, z: 0.62, pair: true },
  nose: { name: 'MUSETTO', x: 1.7, y: 0.22, z: 0 },
  floor: { name: 'FONDO / DIFFUSORE', x: -2.1, y: 0.04, z: 0 },
  free: { name: 'LIBERO', x: 0, y: 1.0, z: 0 },
};
export const mount = p => { const S = SLOTS[p.slot] || SLOTS.free; return { x: p.x ?? S.x, y: p.y ?? S.y, z: p.z ?? S.z }; };

// aerodinamica del pezzo montato
export function partAero(p, G = voxels(p), st = shapeStats(G)) {
  const k = (p.scale || 100) / 100, M = mount(p), n = p.pair ? 2 : 1;
  const S = st.Sp * k * k, Af0 = st.Af * k * k, AR = st.AR, pitch = (p.pitch || 0) * Math.PI / 180;
  const wing = st.chord > 0.02 && st.tMax / Math.max(0.01, st.chord) < 0.35 && AR > 0.6 && S > 0.01;
  const alpha = st.alpha0 + pitch, ae = alpha + 2 * st.camber;
  // paratie: l'aria non scappa dai lati → allungamento effettivo più grande (più carico, meno resistenza indotta)
  const endK = st.endH && st.span ? 1 + 1.9 * Math.min(0.5, st.endH / st.span) : 1, ARe = AR * endK;
  // fessure: dove c'è il foro l'aria del lato di sopra rinforza quella di sotto e lo stallo arriva più tardi
  // (con l'aletta che la guida: da ~19° a ~29°; foro senza aletta: ~24°); il resto dell'ala stalla a ~19°
  const f = st.slotFrac || 0, stall2 = 0.33 + (st.slotGuided > 0.5 ? 0.17 : 0.08);
  let CL = 0, stall = false, stallPart = 0;
  if (wing) {
    const cl0 = 2 * Math.PI * ae * ARe / (ARe + 2), sec = lim => (ae > lim ? cl0 * Math.max(0.4, 1 - (ae - lim) * 3) : cl0);
    CL = (1 - f) * sec(0.33) + f * sec(stall2);
    stallPart = ae > stall2 ? 1 : ae > 0.33 ? 1 - f : 0; stall = stallPart > 0;
    CL = Math.max(-1, Math.min(2.6, CL));
    if (M.y < 0.3) CL *= 1 + 0.6 * (1 - Math.max(0, M.y) / 0.3);          // vicino a terra: effetto suolo
  }
  const fine = st.len / Math.max(0.005, st.tMax), Cd0 = fine > 4 ? 0.05 : fine < 1.5 ? 1.0 : 1.0 - (fine - 1.5) / 2.5 * 0.95;
  const Af = Af0 + S * Math.abs(Math.sin(pitch)) * 0.7;
  const CdA = (Cd0 * Af + (wing ? CL * CL * S / (Math.PI * 0.85 * Math.max(0.3, ARe)) : 0) + (wing && stall ? 0.25 * S * stallPart * Math.min(1, (ae - 0.33) * 4) : 0)) * n;
  const ClA = CL * S * n, mass = st.vol * k * k * k * 280 * n;
  const share = Math.max(-0.3, Math.min(1.3, (M.x + 1.8) / 3.6));        // quanto del carico va sull'anteriore
  return { wing, stall, stallPart, CL, S: S * n, Af: Af * n, ClA, CdA, mass, share, down: ClA * 193, AR, ARe, endK, slotFrac: f, slotGuided: st.slotGuided || 0,
    stallDeg: 0.33 * 180 / Math.PI, stall2Deg: stall2 * 180 / Math.PI, aeDeg: ae * 180 / Math.PI, alpha: alpha * 180 / Math.PI, camber: st.camber };
}

// oggetto 3D del pezzo montato (coordinate della carrozzeria: x avanti, y su, z di lato)
const partMat = () => new THREE.MeshStandardMaterial({ color: 0x23262c, roughness: 0.45, metalness: 0.25 });
export function partObject(p, mat = partMat()) {
  const G = voxels(p), geo = surface(G), g = new THREE.Group(), k = (p.scale || 100) / 100, M = mount(p);
  for (const sd of p.pair ? [1, -1] : [1]) {
    const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true;
    m.scale.set(k, k, k * sd); m.position.set(M.x, M.y, M.z * sd); m.rotation.z = (p.pitch || 0) * Math.PI / 180;
    g.add(m);
  }
  g.userData.part = p;
  return g;
}
export const partVoxels = voxels, partShape = shapeStats;

// ------------------------------------------------------------------ foglio d'esempio (per provare senza disegnare)
// ala posteriore: profilo curvo (più alto dietro), larga 1600 mm, corda 450 mm
export function sampleSheet() {
  const c = document.createElement('canvas'); c.width = 1400; c.height = 1000; const g = c.getContext('2d');
  g.fillStyle = '#f4f1ea'; g.fillRect(0, 0, 1400, 1000); g.strokeStyle = '#1b1b1b'; g.lineWidth = 5; g.lineJoin = 'round';
  const S = 0.42;    // mm → pixel
  // profilo dell'ala (x: 0 = bordo d'uscita dietro ... 450 = bordo d'attacco davanti; y in mm verso l'alto)
  const prof = []; for (let t = 0; t <= 1.0001; t += 0.05) { const x = 450 * (1 - t), up = 18 + 95 * t * t - 30 * t, th = 34 * Math.sin(Math.PI * Math.min(1, t * 1.05)) + 4; prof.push([x, up + th / 2, up - th / 2]); }
  const ymin = Math.min(...prof.map(p => p[2])), ymax = Math.max(...prof.map(p => p[1])), H = ymax - ymin;
  // prospetto (in alto a sinistra): rettangolo largo 1600, alto H
  const fx = 80, fy = 120; g.strokeRect(fx, fy, 1600 * S, H * S);
  // profilo (a destra): davanti a destra
  const sx = fx + 1600 * S + 120; g.beginPath(); prof.forEach(([x, a], i) => (i ? g.lineTo(sx + x * S, fy + (ymax - a) * S) : g.moveTo(sx + x * S, fy + (ymax - a) * S)));
  [...prof].reverse().forEach(([x, , b]) => g.lineTo(sx + x * S, fy + (ymax - b) * S)); g.closePath(); g.stroke();
  // pianta (sotto il prospetto): larga 1600, profonda 450 (stessa scala del foglio)
  g.strokeRect(fx, fy + H * S + 140, 1600 * S, 450 * S);
  // quota
  g.lineWidth = 2; g.beginPath(); g.moveTo(fx, fy - 30); g.lineTo(fx + 1600 * S, fy - 30); g.stroke(); g.font = '28px sans-serif'; g.fillStyle = '#1b1b1b'; g.fillText('1600', fx + 1600 * S / 2 - 30, fy - 40);
  return c;
}

// ------------------------------------------------------------------ schermata del laboratorio
// openLab({ part, vmax: (dDown, dCdA, dMass) => [prima, dopo], onSave: part => void })
let css = false;
function addCss() {
  if (css) return; css = true;
  const st = document.createElement('style');
  st.textContent = `#labBox{position:fixed;inset:0;z-index:80;background:rgba(8,10,14,.97);color:#e8ebf0;font-family:'Titillium Web',Arial,sans-serif;overflow:auto;padding:16px;box-sizing:border-box}
#labBox h3{margin:0 0 4px;font-size:22px;font-weight:900;font-style:italic;letter-spacing:.5px}#labBox .lbSub{opacity:.7;font-size:13px;margin-bottom:12px}
#labBox .lbGrid{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:14px}@media (max-width:820px){#labBox .lbGrid{grid-template-columns:1fr}}
#labBox .lbPanel{background:#151922;border:1px solid #262c38;border-radius:10px;padding:12px}
#labBox canvas.lb3d{width:100%;height:320px;display:block;border-radius:8px;background:#0e1117;touch-action:none;cursor:grab}
#labBox .lbSheet{width:100%;max-height:230px;object-fit:contain;display:block;margin-top:8px;border-radius:6px;background:#fff}
#labBox .lbBtns{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}#labBox button,#labBox .lbFile{background:#232a36;color:#e8ebf0;border:1px solid #344055;border-radius:8px;padding:9px 12px;font-weight:700;font-size:13px;cursor:pointer;font-family:inherit}
#labBox button.sel{background:#ff8a1c;color:#111;border-color:#ff8a1c}#labBox .lbGo{background:#ff8a1c;color:#111;border-color:#ff8a1c;font-size:15px;padding:11px 18px}
#labBox .lbFile input{display:none}#labBox label.lbRow{display:grid;grid-template-columns:130px 1fr 64px;gap:8px;align-items:center;font-size:12px;font-weight:700;margin:6px 0}
#labBox input[type=number],#labBox input[type=text]{background:#0e1117;color:#fff;border:1px solid #344055;border-radius:6px;padding:6px;font-family:inherit;width:100%;box-sizing:border-box}
#labBox .lbNums{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px}#labBox .lbNum{background:#0e1117;border-radius:8px;padding:8px}#labBox .lbNum b{display:block;font-size:20px}#labBox .lbNum small{opacity:.65;font-size:11px}
#labBox .lbMsg{font-size:13px;color:#ffc16b;min-height:18px}#labBox .lbWarn{color:#ff6b5b;font-weight:900}`;
  document.head.appendChild(st);
}

// riscala il disegno del CAD (quando cambi la larghezza vera nel laboratorio)
function scaleCad(D, k) { for (const e of D.ents) { if (e.c) { e.c = e.c.map(v => v * k); e.r *= k; } if (e.p) e.p = e.p.map(q => q.map(v => v * k)); if (e.off) e.off *= k; } }
export function openLab({ part = null, vmax = null, onSave, onClose } = {}) {
  addCss();
  let P = part ? JSON.parse(JSON.stringify(part)) : null, sheetURL = null, G = null, st = null;
  const box = document.createElement('div'); box.id = 'labBox'; document.body.appendChild(box);
  box.innerHTML = `<h3>LABORATORIO · PEZZO DISEGNATO</h3>
  <div class="lbSub">Disegna il pezzo in proiezioni ortogonali (metodo europeo): <b>prospetto</b> (vista da davanti) in alto a sinistra, <b>profilo</b> a destra, <b>pianta</b> sotto. Contorni chiusi, scuri e spessi, foglio bianco, foto dall'alto.</div>
  <div class="lbGrid"><div class="lbPanel"><canvas class="lb3d" id="lb3d"></canvas>
    <div class="lbBtns"><label class="lbFile">📷 FOTO DEL FOGLIO<input type="file" accept="image/*" capture="environment" id="lbCam"></label><label class="lbFile">🖼 SCEGLI UNA FOTO<input type="file" accept="image/*" id="lbPick"></label><button id="lbDemo">PROVA CON L'ESEMPIO</button><button id="lbCad" class="lbCadB">📐 DISEGNA SUL PC</button><button id="lbReady">⭐ ALA MIGLIORATA (PRONTA)</button><button id="lbReady2">⭐ ALA SNELLA (PRONTA)</button></div>
    <div class="lbMsg" id="lbMsg"></div><img class="lbSheet" id="lbSheet" alt="" style="display:none"></div>
  <div class="lbPanel" id="lbCtl"></div></div>`;
  const $ = id => box.querySelector('#' + id);

  // ---- anteprima 3D: sagoma di una monoposto (per vedere dove va il pezzo) + il pezzo
  const cv = $('lb3d'), R = new THREE.WebGLRenderer({ canvas: cv, antialias: true }); R.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0e1117);
  const cam = new THREE.PerspectiveCamera(38, 1, 0.05, 100);
  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x30343c, 1.1)); const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(3, 6, 4); scene.add(sun);
  const grid = new THREE.GridHelper(10, 20, 0x3a4352, 0x232a36); scene.add(grid);
  const ghost = new THREE.Group(), gm = new THREE.MeshStandardMaterial({ color: 0x8b95a7, transparent: true, opacity: 0.28, depthWrite: false });
  const bx = (w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), gm); m.position.set(x, y, z); ghost.add(m); };
  bx(3.9, 0.42, 0.55, -0.15, 0.36, 0); bx(1.4, 0.32, 1.5, -0.5, 0.3, 0); bx(0.9, 0.5, 0.5, -0.6, 0.78, 0); bx(1.2, 0.16, 0.22, 1.9, 0.26, 0);
  for (const [x, z] of [[1.8, 0.78], [1.8, -0.78], [-1.8, 0.8], [-1.8, -0.8]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, x > 0 ? 0.32 : 0.4, 24), gm); w.rotation.x = Math.PI / 2; w.position.set(x, 0.36, z); ghost.add(w); }
  scene.add(ghost);
  let obj = null, az = 0.9, el = 0.32, dist = 7.5;
  const draw = () => {
    const w = cv.clientWidth || 600, h = cv.clientHeight || 320; R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
    const M = P ? mount(P) : { x: 0, y: 0.5, z: 0 }, tx = M.x * 0.5;
    cam.position.set(tx + Math.cos(az) * Math.cos(el) * dist, 0.5 + Math.sin(el) * dist, Math.sin(az) * Math.cos(el) * dist); cam.lookAt(tx, 0.5, 0);
    R.render(scene, cam);
  };
  let drag = null;
  cv.onpointerdown = e => { drag = [e.clientX, e.clientY]; cv.setPointerCapture(e.pointerId); };
  cv.onpointermove = e => { if (!drag) return; az += (e.clientX - drag[0]) * 0.008; el = Math.max(-0.1, Math.min(1.4, el + (e.clientY - drag[1]) * 0.006)); drag = [e.clientX, e.clientY]; draw(); };
  cv.onpointerup = () => { drag = null; };
  cv.onwheel = e => { e.preventDefault(); dist = Math.max(2.5, Math.min(16, dist * (e.deltaY > 0 ? 1.1 : 0.9))); draw(); };

  const rebuild = () => {
    if (obj) { scene.remove(obj); obj.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); obj = null; }
    if (!P) { draw(); return; }
    G = voxels(P); st = shapeStats(G); obj = partObject(P, new THREE.MeshStandardMaterial({ color: 0xff8a1c, roughness: 0.5, metalness: 0.1 })); scene.add(obj); draw();
  };
  const reposition = () => { if (!P || !obj) return rebuild(); scene.remove(obj); obj = partObject(P, obj.children[0].material); scene.add(obj); draw(); };

  // ---- comandi e numeri
  const ctl = () => {
    const c = $('lbCtl');
    if (!P) { c.innerHTML = '<div class="lbSub">Fai la foto del foglio (o prova con l\'esempio): qui compaiono il pezzo, dove montarlo e cosa fa alla macchina.</div><div class="lbBtns"><button id="lbClose">CHIUDI</button></div>'; $('lbClose').onclick = close; return; }
    const M = mount(P), sl = (k, l, u, a, b, s, v) => `<label class="lbRow">${l}<input type="range" data-k="${k}" min="${a}" max="${b}" step="${s}" value="${v}"><span><input type="number" data-n="${k}" step="any" value="${+(+v).toFixed(2)}"></span></label>`;
    c.innerHTML = `<input type="text" id="lbName" maxlength="24" value="${(P.name || '').replace(/"/g, '&quot;')}" placeholder="Nome del pezzo">
    <label class="lbRow">LARGHEZZA VERA<input type="number" id="lbW" value="${Math.round(P.W)}" step="10"><span>mm</span></label>
    <div class="lbSub" style="margin:4px 0 0">Misure ricostruite: ${Math.round(P.W)} × ${Math.round(P.L)} × ${Math.round(P.H)} mm (largo × lungo × alto)</div>
    <div class="lbBtns">${Object.entries(SLOTS).map(([k, s]) => `<button data-slot="${k}" class="${P.slot === k ? 'sel' : ''}">${s.name}</button>`).join('')}</div>
    ${sl('x', 'AVANTI / INDIETRO (m)', '', -3.2, 3.2, 0.01, M.x)}${sl('y', 'ALTEZZA DA TERRA (m)', '', 0, 1.6, 0.01, M.y)}${sl('z', 'DI LATO (m)', '', 0, 1.2, 0.01, M.z)}
    ${sl('pitch', 'INCLINAZIONE (°)', '', -30, 35, 0.5, P.pitch || 0)}${sl('scale', 'GRANDEZZA (%)', '', 20, 300, 1, P.scale || 100)}
    <div class="lbBtns"><button id="lbPair" class="${P.pair ? 'sel' : ''}">COPPIA DESTRA + SINISTRA</button><button id="lbFlip" class="${P.flip ? 'sel' : ''}">↔ GIRA DAVANTI/DIETRO</button></div>
    <div class="lbNums" id="lbNums"></div>
    <div class="lbBtns" style="margin-top:12px"><button class="lbGo" id="lbSave">✔ MONTA SULLA MACCHINA</button><button id="lbClose">ANNULLA</button></div>`;
    c.oninput = ev => {
      const i = ev.target;
      if (i.id === 'lbName') { P.name = i.value; return; }
      if (i.id === 'lbW') { const v = +i.value; if (v > 10) { const k = v / P.W; P.W = v; P.H *= k; P.L *= k; if (P.cad) scaleCad(P.cad, k); rebuild(); nums(); } return; }
      const k = i.dataset.k || i.dataset.n; if (!k) return; const v = +i.value; if (!Number.isFinite(v)) return;
      P[k] = v;
      if (i.dataset.k) c.querySelector(`input[data-n="${k}"]`).value = +v.toFixed(2); else c.querySelector(`input[data-k="${k}"]`).value = v;
      reposition(); nums();
    };
    c.querySelectorAll('[data-slot]').forEach(b => b.onclick = () => { P.slot = b.dataset.slot; P.x = P.y = null; P.z = SLOTS[P.slot].z; P.pair = !!SLOTS[P.slot].pair; ctl(); reposition(); });
    $('lbPair').onclick = () => { P.pair = !P.pair; if (P.pair && !P.z) P.z = 0.6; ctl(); reposition(); };
    $('lbFlip').onclick = () => { P.flip = !P.flip; ctl(); rebuild(); };
    $('lbSave').onclick = () => { const M2 = mount(P); Object.assign(P, M2); onSave && onSave(JSON.parse(JSON.stringify(P)), partAero(P, G, st)); close(); };
    $('lbClose').onclick = close;
    nums();
  };
  const nums = () => {
    const el = $('lbNums'); if (!el || !P) return;
    const a = partAero(P, G, st), f = (v, d = 0) => (v >= 0 ? '+' : '') + v.toFixed(d);
    const vm = vmax ? vmax(a.down, a.CdA, a.mass) : null;
    el.innerHTML = `<div class="lbNum"><small>CARICO A 200 KM/H</small><b>${f(a.down)} kg</b><small>${!a.wing ? 'non lavora come un\'ala' : a.share < 0 ? 'tutto dietro: alleggerisce anche il davanti' : a.share > 1 ? 'tutto davanti: alleggerisce anche il dietro' : `${Math.round(a.share * 100)} % sull'anteriore`}</small></div>
      <div class="lbNum"><small>RESISTENZA DELL'ARIA</small><b>${f(a.CdA, 3)} m²</b><small>Cx·S in più</small></div>
      <div class="lbNum"><small>PESO</small><b>${f(a.mass, 1)} kg</b><small>volume ${(st.vol * 1000 * ((P.scale || 100) / 100) ** 3).toFixed(1)} litri</small></div>
      <div class="lbNum"><small>VELOCITÀ MASSIMA</small><b>${vm ? vm[1] + ' km/h' : '—'}</b><small>${vm ? 'prima ' + vm[0] + ' km/h' : ''}</small></div>
      <div class="lbNum" style="grid-column:1/-1"><small>ALA: superficie ${a.S.toFixed(2)} m² · allungamento ${a.AR.toFixed(1)} · incidenza ${a.alpha.toFixed(1)}° · incurvatura ${(a.camber * 100).toFixed(1)} % · coefficiente di carico ${a.CL.toFixed(2)}</small>
      ${aeroNotes(a)}
      ${a.stall ? `<div class="lbWarn">⚠ ${a.stallPart < 1 ? 'PARTE DELL\'ALA' : 'ALA'} IN STALLO: troppo inclinata (${a.aeDeg.toFixed(0)}° effettivi), il flusso si stacca (meno carico, più resistenza)</div>` : ''}</div>`;
  };
  const close = () => { R.dispose(); box.remove(); onClose && onClose(); };

  // ---- foto → pezzo
  const load = async src => {
    $('lbMsg').textContent = 'Leggo il foglio…';
    try {
      const r = await readSheet(src);
      // foglio con le viste trovate evidenziate
      const g = r.img.getContext('2d'); g.lineWidth = 4;
      if (r.found) [['front', '#ff8a1c', 'PROSPETTO'], ['side', '#2aa7ff', 'PROFILO'], ['top', '#33d17a', 'PIANTA']].forEach(([k, col, n]) => { const v = r.found[k]; g.strokeStyle = col; g.strokeRect(v.x0 - 4, v.y0 - 4, v.w + 8, v.h + 8); g.fillStyle = col; g.font = 'bold 22px sans-serif'; g.fillText(n, v.x0, v.y0 - 10); });
      $('lbSheet').src = r.img.toDataURL('image/jpeg', 0.8); $('lbSheet').style.display = 'block';
      if (!r.found) { $('lbMsg').textContent = r.msg; return; }
      const old = P; P = makePart(r.found, old ? old.W : 1000, old ? old.name : 'Il mio pezzo');
      if (old) Object.assign(P, { slot: old.slot, x: old.x, y: old.y, z: old.z, pitch: old.pitch, scale: old.scale, pair: old.pair });
      $('lbMsg').textContent = r.msg || 'Viste trovate. Scrivi la larghezza vera del prospetto (la quota) e scegli dove montarlo.';
      rebuild(); ctl();
    } catch (e) { console.warn(e); $('lbMsg').textContent = 'Non sono riuscito a leggere la foto: ' + e.message; }
  };
  $('lbCam').onchange = e => e.target.files[0] && load(e.target.files[0]);
  $('lbPick').onchange = e => e.target.files[0] && load(e.target.files[0]);
  $('lbDemo').onclick = async () => { await load(sampleSheet()); if (P) { P.name = 'Ala d\'esempio'; P.W = 1600; P.H = P.H * 1600 / 1000; P.L = P.L * 1600 / 1000; rebuild(); ctl(); } };
  // CAD (solo con mouse): disegno sul PC, o modifica del disegno del pezzo
  const cadBtn = () => { const b = $('lbCad'); b.style.display = matchMedia('(pointer: fine)').matches ? '' : 'none'; b.textContent = P && P.cad ? '📐 MODIFICA IL DISEGNO' : '📐 DISEGNA SUL PC'; };
  $('lbCad').onclick = async () => {
    const { openCad } = await import('./cad.js?v=353');
    box.style.display = 'none';
    openCad({ drawing: P && P.cad, name: P ? P.name : 'Il mio pezzo', onClose: () => { box.style.display = ''; draw(); },
      onDone: np => { const old = P; P = np; if (old) Object.assign(P, { name: old.name, slot: old.slot, x: old.x, y: old.y, z: old.z, pitch: old.pitch, scale: old.scale, pair: old.pair, flip: old.flip });
        $('lbSheet').style.display = 'none'; $('lbMsg').textContent = 'Pezzo dal disegno: scegli dove montarlo.'; rebuild(); ctl(); cadBtn(); } });
  };
  cadBtn();
  // l'ala migliorata del quaderno già pronta (anche dal telefono, dove il CAD non c'è)
  const ready = async (fn, name) => {
    const C = await import('./cad.js?v=353');
    const r = C.drawingToPart(C[fn](), name); if (!r.part) return;
    const old = P; P = r.part; if (old) Object.assign(P, { slot: old.slot, x: old.x, y: old.y, z: old.z, pitch: old.pitch, scale: old.scale, pair: old.pair });
    $('lbSheet').style.display = 'none'; $('lbMsg').textContent = name + ' pronta: scegli dove montarla.'; rebuild(); ctl(); cadBtn();
  };
  $('lbReady').onclick = () => ready('notebookWing2', 'Ala migliorata');
  $('lbReady2').onclick = () => ready('notebookWing3', 'Ala snella');
  addEventListener('resize', draw);
  rebuild(); ctl();
  return { close };
}
