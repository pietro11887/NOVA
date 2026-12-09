// Bandiere dei paesi disegnate (menu, schermata di caricamento, schede delle piste, bandiere del pubblico in tribuna).
// drawFlag(g, codice, x, y, w, h) disegna nel riquadro; flagURL(codice) dà un'immagine 3:2 pronta per l'HTML;
// nationOf(pista) dice il paese di una pista (o null per i circuiti inventati, che restano a strisce di colore).

const star = (g, cx, cy, r, rot = -Math.PI / 2, n = 5, k = 0.4) => {
  g.beginPath();
  for (let i = 0; i < n * 2; i++) { const a = rot + i * Math.PI / n, rr = i % 2 ? r * k : r; g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
  g.closePath(); g.fill();
};
const bandsH = (g, cols, w, h, parts) => { const tot = parts ? parts.reduce((a, b) => a + b, 0) : cols.length; let y = 0; cols.forEach((c, k) => { const hh = h * (parts ? parts[k] : 1) / tot; g.fillStyle = c; g.fillRect(0, y, w, hh + 0.6); y += hh; }); };
const bandsV = (g, cols, w, h) => cols.forEach((c, k) => { g.fillStyle = c; g.fillRect(k * w / cols.length, 0, w / cols.length + 0.6, h); });

// Union Jack nel riquadro (0,0,w,h)
function unionJack(g, w, h) {
  g.fillStyle = '#012169'; g.fillRect(0, 0, w, h);
  const t = Math.min(w, h);
  g.save(); g.beginPath(); g.rect(0, 0, w, h); g.clip();
  g.strokeStyle = '#fff'; g.lineWidth = t * 0.2; g.beginPath(); g.moveTo(0, 0); g.lineTo(w, h); g.moveTo(w, 0); g.lineTo(0, h); g.stroke();
  g.strokeStyle = '#c8102e'; g.lineWidth = t * 0.067; g.beginPath(); g.moveTo(0, 0); g.lineTo(w, h); g.moveTo(w, 0); g.lineTo(0, h); g.stroke();
  g.restore();
  g.fillStyle = '#fff'; g.fillRect(w / 2 - t * 0.167, 0, t * 0.333, h); g.fillRect(0, h / 2 - t * 0.167, w, t * 0.333);
  g.fillStyle = '#c8102e'; g.fillRect(w / 2 - t * 0.1, 0, t * 0.2, h); g.fillRect(0, h / 2 - t * 0.1, w, t * 0.2);
}

const FLAGS = {
  ita: (g, w, h) => bandsV(g, ['#009246', '#fff', '#ce2b37'], w, h),
  fra: (g, w, h) => bandsV(g, ['#0055a4', '#fff', '#ef4135'], w, h),
  bel: (g, w, h) => bandsV(g, ['#000', '#fdda24', '#ef3340'], w, h),
  ned: (g, w, h) => bandsH(g, ['#ae1c28', '#fff', '#21468b'], w, h),
  ger: (g, w, h) => bandsH(g, ['#000', '#dd0000', '#ffce00'], w, h),
  aut: (g, w, h) => bandsH(g, ['#ed2939', '#fff', '#ed2939'], w, h),
  hun: (g, w, h) => bandsH(g, ['#ce2939', '#fff', '#477050'], w, h),
  esp: (g, w, h) => bandsH(g, ['#c60b1e', '#ffc400', '#c60b1e'], w, h, [1, 2, 1]),
  mon: (g, w, h) => bandsH(g, ['#ce1126', '#fff'], w, h),
  gbr: (g, w, h) => unionJack(g, w, h),
  jpn: (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = '#bc002d'; g.beginPath(); g.arc(w / 2, h / 2, h * 0.3, 0, 7); g.fill(); },
  usa: (g, w, h) => {
    for (let k = 0; k < 13; k++) { g.fillStyle = k % 2 ? '#fff' : '#b22234'; g.fillRect(0, k * h / 13, w, h / 13 + 0.6); }
    const cw = w * 0.4, ch = h * 7 / 13; g.fillStyle = '#3c3b6e'; g.fillRect(0, 0, cw, ch);
    g.fillStyle = '#fff'; for (let r = 0; r < 9; r++) for (let c = 0; c < (r % 2 ? 5 : 6); c++) star(g, cw * ((c + (r % 2 ? 1 : 0.5)) / 6), ch * (r + 0.6) / 9.6, ch * 0.045);
  },
  can: (g, w, h) => {
    g.fillStyle = '#d52b1e'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.fillRect(w / 4, 0, w / 2, h);
    // foglia d'acero (contorno semplificato, centrata)
    const P = [[0, -0.42], [0.08, -0.26], [0.18, -0.3], [0.14, -0.08], [0.3, -0.2], [0.27, -0.12], [0.38, -0.1], [0.3, 0], [0.34, 0.06], [0.14, 0.12], [0.16, 0.2], [0.03, 0.16], [0.03, 0.36], [-0.03, 0.36], [-0.03, 0.16], [-0.16, 0.2], [-0.14, 0.12], [-0.34, 0.06], [-0.3, 0], [-0.38, -0.1], [-0.27, -0.12], [-0.3, -0.2], [-0.14, -0.08], [-0.18, -0.3], [-0.08, -0.26]];
    g.fillStyle = '#d52b1e'; g.beginPath(); for (const [x, y] of P) g.lineTo(w / 2 + x * h, h / 2 + y * h); g.closePath(); g.fill();
  },
  aus: (g, w, h) => {
    g.fillStyle = '#00008b'; g.fillRect(0, 0, w, h);
    g.save(); unionJack(g, w / 2, h / 2); g.restore();
    g.fillStyle = '#fff'; star(g, w * 0.25, h * 0.75, h * 0.15, -Math.PI / 2, 7, 0.45);
    for (const [x, y, r] of [[0.75, 0.83, 0.07], [0.62, 0.45, 0.07], [0.75, 0.2, 0.07], [0.87, 0.4, 0.07], [0.81, 0.56, 0.04]]) star(g, w * x, h * y, h * r, -Math.PI / 2, x === 0.81 ? 5 : 7, 0.45);
  },
  chn: (g, w, h) => {
    g.fillStyle = '#de2910'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffde00';
    star(g, w * 0.17, h * 0.25, h * 0.15);
    for (const [x, y] of [[0.33, 0.1], [0.4, 0.2], [0.4, 0.35], [0.33, 0.45]]) star(g, w * x, h * y, h * 0.05, Math.atan2(h * (0.25 - y), w * (0.17 - x)));
  },
  bra: (g, w, h) => {
    g.fillStyle = '#009c3b'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffdf00'; g.beginPath(); g.moveTo(w / 2, h * 0.1); g.lineTo(w * 0.92, h / 2); g.lineTo(w / 2, h * 0.9); g.lineTo(w * 0.08, h / 2); g.fill();
    g.fillStyle = '#002776'; g.beginPath(); g.arc(w / 2, h / 2, h * 0.25, 0, 7); g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = h * 0.045; g.beginPath(); g.arc(w / 2 - h * 0.05, h * 1.1, h * 0.65, -Math.PI * 0.68, -Math.PI * 0.32); g.stroke();
  },
  mex: (g, w, h) => {
    bandsV(g, ['#006847', '#fff', '#ce1126'], w, h);
    g.fillStyle = '#8c5a2b'; g.beginPath(); g.ellipse(w / 2, h / 2, h * 0.13, h * 0.16, 0, 0, 7); g.fill();
    g.strokeStyle = '#2e7d32'; g.lineWidth = h * 0.03; g.beginPath(); g.arc(w / 2, h / 2 + h * 0.02, h * 0.19, 0.2, Math.PI - 0.2); g.stroke();
  },
  sgp: (g, w, h) => {
    bandsH(g, ['#ef3340', '#fff'], w, h);
    g.fillStyle = '#fff'; g.beginPath(); g.arc(w * 0.18, h * 0.25, h * 0.17, 0, 7); g.fill();
    g.fillStyle = '#ef3340'; g.beginPath(); g.arc(w * 0.22, h * 0.25, h * 0.16, 0, 7); g.fill();
    g.fillStyle = '#fff'; for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + k * 2 * Math.PI / 5; star(g, w * 0.3 + Math.cos(a) * h * 0.09, h * 0.25 + Math.sin(a) * h * 0.09, h * 0.035); }
  },
  bhr: (g, w, h) => {
    g.fillStyle = '#ce1126'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff';
    g.beginPath(); g.moveTo(0, 0); g.lineTo(w * 0.25, 0); for (let k = 0; k < 5; k++) { g.lineTo(w * 0.38, (k + 0.5) * h / 5); g.lineTo(w * 0.25, (k + 1) * h / 5); } g.lineTo(0, h); g.fill();
  },
  qat: (g, w, h) => {
    g.fillStyle = '#8a1538'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff';
    g.beginPath(); g.moveTo(0, 0); g.lineTo(w * 0.28, 0); for (let k = 0; k < 9; k++) { g.lineTo(w * 0.38, (k + 0.5) * h / 9); g.lineTo(w * 0.28, (k + 1) * h / 9); } g.lineTo(0, h); g.fill();
  },
  uae: (g, w, h) => { g.save(); g.translate(w * 0.25, 0); bandsH(g, ['#00732f', '#fff', '#000'], w * 0.75, h); g.restore(); g.fillStyle = '#ff0000'; g.fillRect(0, 0, w * 0.25, h); },
  ksa: (g, w, h) => {
    g.fillStyle = '#006c35'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff';
    // scritta (tratti) e spada
    for (let k = 0; k < 7; k++) g.fillRect(w * (0.24 + k * 0.075), h * (0.28 + (k % 3) * 0.03), w * 0.05, h * 0.12);
    g.fillRect(w * 0.22, h * 0.47, w * 0.56, h * 0.025);
    g.fillRect(w * 0.22, h * 0.66, w * 0.52, h * 0.035); g.fillRect(w * 0.7, h * 0.61, w * 0.02, h * 0.13);
  },
  aze: (g, w, h) => {
    bandsH(g, ['#0092bc', '#e4002b', '#00af66'], w, h);
    g.fillStyle = '#fff'; g.beginPath(); g.arc(w * 0.47, h / 2, h * 0.12, 0, 7); g.fill();
    g.fillStyle = '#e4002b'; g.beginPath(); g.arc(w * 0.49, h / 2, h * 0.1, 0, 7); g.fill();
    g.fillStyle = '#fff'; star(g, w * 0.56, h / 2, h * 0.06, -Math.PI / 2, 8, 0.45);
  },
  chk: (g, w, h) => { const n = 6, m = 4; for (let y = 0; y < m; y++) for (let x = 0; x < n; x++) { g.fillStyle = (x + y) % 2 ? '#111' : '#fff'; g.fillRect(x * w / n, y * h / m, w / n + 0.6, h / m + 0.6); } },
};

export function drawFlag(g, code, x = 0, y = 0, w = 64, h = 64) {
  const f = FLAGS[code] || FLAGS.chk;
  g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); f(g, w, h); g.restore();
}
export const hasFlag = code => !!FLAGS[code];

const urls = new Map();
export function flagURL(code) {
  if (urls.has(code)) return urls.get(code);
  const c = document.createElement('canvas'); c.width = 96; c.height = 64;
  drawFlag(c.getContext('2d'), code, 0, 0, 96, 64);
  const u = c.toDataURL(); urls.set(code, u); return u;
}

// paese di una pista: indicato (nation) o il primo paese dei tifosi per le piste vere
const NATION = { baku: 'aze', spa: 'bel', turini: 'fra' };
export function nationOf(t) {
  const n = t.nation || NATION[t.id] || (t.real && t.fans && t.fans[0]);
  return n && FLAGS[n] && n !== 'chk' ? n : null;
}
// HTML della bandierina di una pista (dentro il riquadro .tcFlag/.ldFlag/.rcFlag): bandiera vera o strisce di colore
export function trackFlagHTML(t) {
  const n = nationOf(t);
  return n ? `<img class="flagImg" src="${flagURL(n)}" alt="">` : t.flag.map(c => `<i style="background:${c}"></i>`).join('');
}
