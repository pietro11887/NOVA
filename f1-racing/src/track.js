import * as THREE from 'three';
import { hasProp, propInstances } from './props.js?v=f2335d6b';
import { buildTrack, KERB_WIDTH as K, KERB, TRACK, PIT, sponsorAt, bankAt } from './trackData.js?v=374';
import * as tex from './textures.js?v=374';
import { texSet, triplanar } from './pbr.js?v=b890b6bc';
import { WX } from './wx.js?v=de2cc821';

// ammaccature delle barriere morbide: [x, z, profondità, raggio] e [direzione verso l'esterno x, z, quota dell'urto]
export const DENTS = { a: { value: Array.from({ length: 12 }, () => new THREE.Vector4()) }, d: { value: Array.from({ length: 12 }, () => new THREE.Vector4()) }, next: 0 };

export const SURF = { ROAD: 0, KERB: 1, SAUSAGE: 2, GRASS: 3, GRAVEL: 4, DIRT: 5, MUD: 6, WET: 7, ICE: 8, SNOW: 9 };
// aderenza e resistenza al rotolamento (in g) per superficie
export const SURF_PROPS = [
  { grip: 1.0, roll: 0.012 },
  { grip: 0.92, roll: 0.02 },
  { grip: 0.7, roll: 0.05 },
  { grip: 0.55, roll: 0.09 },
  { grip: 0.42, roll: 0.18 },          // ghiaia: frena tanto in velocità (vedi fisica), ma da fermi si riesce a uscire piano
  { grip: 0.78, roll: 0.035 },         // sterrato (Nova City, montagna)
  { grip: 0.5, roll: 0.075 },          // fango: si slitta e si affonda (meglio pick-up e 4x4)
  { grip: 0.74, roll: 0.014 },         // asfalto umido o bagnato (rally)
  { grip: 0.2, roll: 0.012 },          // ghiaccio (rally di Monte Carlo): con le gomme chiodate molto meglio
  { grip: 0.42, roll: 0.03 },          // neve battuta
];

// guard-rail (Nordschleife): lame d'acciaio zincato a doppia onda su paletti, con righe di sporco
let _armco = null;
function armcoMat() {
  if (_armco) return _armco;
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128;
  const g = cv.getContext('2d');
  g.fillStyle = '#5b5f62'; g.fillRect(0, 0, 256, 128);                    // paletti e ombra dietro
  for (const [y0, y1] of [[34, 70], [78, 114]]) {                           // due lame a onda
    const gr = g.createLinearGradient(0, y0, 0, y1);
    gr.addColorStop(0, '#d9dde0'); gr.addColorStop(0.3, '#a7adb2'); gr.addColorStop(0.5, '#eef1f3'); gr.addColorStop(0.75, '#8d9398'); gr.addColorStop(1, '#c4c9cd');
    g.fillStyle = gr; g.fillRect(0, y0, 256, y1 - y0);
  }
  g.fillStyle = '#3d4144'; for (const x of [6, 134]) g.fillRect(x, 0, 10, 34);   // paletti sopra le lame
  g.fillStyle = 'rgba(60,50,40,0.25)'; for (let k = 0; k < 40; k++) g.fillRect(Math.random() * 256, 60 + Math.random() * 50, 6 + Math.random() * 30, 2);
  for (let k = 0; k < 14; k++) { g.fillStyle = `rgba(30,30,30,${0.15 + Math.random() * 0.3})`; g.fillRect(Math.random() * 256, 40 + Math.random() * 60, 20 + Math.random() * 60, 3); }   // segni delle gomme
  const t = new THREE.CanvasTexture(cv); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return (_armco = new THREE.MeshStandardMaterial({ map: t, metalness: 0.55, roughness: 0.45, side: THREE.DoubleSide }));
}

export class Track {
  constructor() {
    const t = buildTrack();
    this.samples = t.samples;
    this.length = t.length;
    this.pit = t.pit;
    this.step = t.step;
    this.count = t.count;
    this.sectorIdx = [0, Math.round(this.count / 3), Math.round(2 * this.count / 3)];
    // prova di rally: gli intermedi a un terzo e a due terzi della prova (non dell'anello col ritorno nascosto)
    if (TRACK.stage) { const a = TRACK.stage.start, Lp = this.length - a; this.sectorIdx = [0, Math.round((a + Lp / 3) / this.step), Math.round((a + 2 * Lp / 3) / this.step)]; }
    this.street = !!TRACK.street;
    this.spaRunoff = TRACK.id === 'spa' && !TRACK.model;
    // nomi delle curve (Spa: dai dati di OpenStreetMap): posizione lungo la pista, per i cartelli e la scritta a schermo
    this.cornerNames = TRACK.data && TRACK.data.corners ? Object.entries(TRACK.data.corners)
      .map(([name, ds]) => ({ name: ({ 'Double Gauche': 'Pouhon', 'Chicane': 'Bus Stop' })[name] || name, s: ((ds + (TRACK.lineShift || 0)) % this.length + this.length) % this.length })).sort((a, b) => a.s - b.s) : [];
    this.city = !!TRACK.city;
    this.highway = !!TRACK.highway;
    this.rally = !!TRACK.rally;
    this.stage = TRACK.stage || null;
    this.name = TRACK.name;
    this.group = new THREE.Group();
    if (TRACK.surf && !this.street) this.loadSurf(TRACK.surf);
  }

  // mappa delle superfici attorno alla pista (dalle foto satellitari): righe ogni metro lungo il
  // giro, colonne ogni 0,5 m di traverso. Classi: 0 prato, 1 asfalto, 2 ghiaia, 3 vernice rossa,
  // 4 bianco, 5 vernice blu, 6 vernice verde, 7 alberi/ombra (prato)
  loadSurf(sf) {
    if (typeof Image === 'undefined') return;          // (simulazioni senza browser)
    this.surfInfo = sf;
    const W = 1, H = 1;
    this.surfTex = new THREE.DataTexture(new Uint8Array(4), W, H, THREE.RGBAFormat);
    this.surfDim = { value: new THREE.Vector4(1, 1, 1, 1) };
    this.surfRows = Math.round(TRACK.points.length * 4 / (sf.ds || 1));
    const img = new Image();
    img.crossOrigin = 'anonymous';           // githack rimanda le immagini su GitHub (altro dominio)
    img.onload = () => {
      const w = img.width, h = img.height;
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, w, h).data;
      const cls = new Uint8Array(w * h);
      for (let i = 0; i < w * h; i++) cls[i] = Math.min(7, Math.round(d[i * 4] / 32));
      // la texture è divisa in blocchi affiancati (i telefoni non reggono texture alte più di 4096)
      const k = Math.ceil(h / 4000), bh = Math.ceil(h / k);
      const px = new Uint8Array(w * k * bh * 4);
      const MAP = [[0, 0, 0, 0], [0, 255, 0, 0], [255, 0, 0, 0], [0, 255, 255, 0], [0, 255, 255, 85], [0, 255, 255, 170], [0, 255, 255, 255], [0, 0, 0, 0]];
      for (let r = 0; r < h; r++) {
        const b = Math.floor(r / bh), y = r - b * bh;
        for (let c = 0; c < w; c++) {
          const o = (y * w * k + b * w + c) * 4, m = MAP[cls[r * w + c]];
          px[o] = m[0]; px[o + 1] = m[1]; px[o + 2] = m[2]; px[o + 3] = m[3];
        }
      }
      const t = new THREE.DataTexture(px, w * k, bh, THREE.RGBAFormat);
      t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
      this.surfTex.image = t.image; this.surfTex.magFilter = this.surfTex.minFilter = THREE.LinearFilter; this.surfTex.needsUpdate = true;
      this.surfDim.value.set(w, bh, k, h);
      this.surfCls = cls; this.surfW = w; this.surfH = h;
    };
    img.src = 'data:image/png;base64,' + sf.png;
  }

  // classe della superficie sotto un punto proiettato (pr: i0/i, f, d)
  surfClass(pr) {
    const S = this.samples, n = this.count, i = pr.i0 ?? pr.i, a = S[i], b = S[(i + 1) % n];
    let db = b.su - a.su; if (db < 0) db += this.surfH;
    const row = Math.round(a.su + db * (pr.f || 0)) % this.surfH;
    const col = Math.round((pr.d + this.surfInfo.w) / this.surfInfo.res);
    if (col < 0 || col >= this.surfW) return 0;
    return this.surfCls[row * this.surfW + col];
  }

  // ---------- query ----------

  // Proiezione di un punto sul tracciato. hint = indice di partenza per la ricerca locale.
  project(x, z, hint = -1, out = {}, win = 40) {
    const S = this.samples, n = this.count;
    // protezione: una posizione non valida (vettura "esplosa") non deve bloccare il gioco
    if (!Number.isFinite(x) || !Number.isFinite(z)) { x = S[0].x; z = S[0].z; hint = -1; }
    if (!(hint >= 0 && hint < n)) hint = -1;
    let best = -1, bestD = Infinity;
    if (hint < 0) {
      for (let i = 0; i < n; i++) {
        const dx = S[i].x - x, dz = S[i].z - z, d = dx * dx + dz * dz;
        if (d < bestD) { bestD = d; best = i; }
      }
    } else {
      for (let j = -win; j <= win; j++) {
        const i = (hint + j + n) % n;
        const dx = S[i].x - x, dz = S[i].z - z, d = dx * dx + dz * dz;
        if (d < bestD) { bestD = d; best = i; }
      }
    }
    // raffinamento sul segmento: la normale viene interpolata lungo il segmento, così ascissa,
    // quota e distanza dal centro sono continue anche in curva (niente scalini tra un campione e
    // l'altro sotto le ruote)
    const a = S[best];
    let along = (x - a.x) * a.tx + (z - a.z) * a.tz;
    let i0 = along < 0 ? (best - 1 + n) % n : best, f = 0, p, q, sx, sz, sl2, nx, nz, nl;
    for (let pass = 0; pass < 3; pass++) {
      p = S[i0]; q = S[(i0 + 1) % n];
      sx = q.x - p.x; sz = q.z - p.z; sl2 = sx * sx + sz * sz;
      f = ((x - p.x) * sx + (z - p.z) * sz) / sl2;
      for (let it = 0; it < 3; it++) {
        const ff = Math.max(-0.5, Math.min(1.5, f));
        nx = p.nx + (q.nx - p.nx) * ff; nz = p.nz + (q.nz - p.nz) * ff; nl = Math.hypot(nx, nz); nx /= nl; nz /= nl;
        const d = (x - p.x - sx * ff) * nx + (z - p.z - sz * ff) * nz;
        f = ((x - d * nx - p.x) * sx + (z - d * nz - p.z) * sz) / sl2;
      }
      if (f > 1 && pass < 2) i0 = (i0 + 1) % n;
      else if (f < 0 && pass < 2) i0 = (i0 - 1 + n) % n;
      else break;
    }
    f = Math.max(0, Math.min(1, f));
    p = S[i0]; q = S[(i0 + 1) % n]; sx = q.x - p.x; sz = q.z - p.z;
    const cx = p.x + sx * f, cz = p.z + sz * f;
    nx = p.nx + (q.nx - p.nx) * f; nz = p.nz + (q.nz - p.nz) * f;
    nl = Math.hypot(nx, nz);
    out.i = best;
    out.i0 = i0;
    out.f = f;
    out.s = (i0 + f) * this.step;
    out.d = ((x - cx) * nx + (z - cz) * nz) / nl;  // >0 = sinistra
    out.y = p.y + (q.y - p.y) * f;
    out.nx = nx / nl; out.nz = nz / nl;
    out.tx = p.tx; out.tz = p.tz;
    out.slope = p.slope;
    out.bank = p.bank || 0;          // curve sopraelevate: pendenza trasversale (dh/dd)
    return out;
  }

  // Altezza e tipo di superficie a distanza laterale d al campione i.
  // Piste da modello 3D: l'altezza viene dal profilo trasversale vero della superficie.
  surface(pr, out = {}) {
    this.surfaceType(pr, out);
    const S = this.samples, p = S[pr.i0 ?? pr.i];
    if (p.bank) out.h += bankAt(p, pr.d);
    if (p.prof) {
      const q = S[((pr.i0 ?? pr.i) + 1) % S.length], f = pr.f || 0;
      const [o0, st] = TRACK.profOff, m = p.prof.length - 1;
      // il profilo vale sulla carreggiata; oltre il bordo prosegue dal valore del bordo, a cui si
      // sommano i dislivelli di cordoli, erba e ghiaia del gioco (niente rampe sugli argini)
      const dd = Math.max(-((p.hwR ?? p.hw) - 0.3), Math.min((p.hwL ?? p.hw) - 0.3, pr.d));
      const u = Math.max(0, Math.min(m, (dd - o0) / st)), k = Math.min(m - 1, Math.floor(u)), t = u - k;
      const hp = p.prof[k] + (p.prof[k + 1] - p.prof[k]) * t, hq = q.prof[k] + (q.prof[k + 1] - q.prof[k]) * t;
      out.h += hp + (hq - hp) * f;
      // fuori dalla pista: il terreno vero del modello (prato in salita o in discesa, vie di fuga),
      // raccordato al bordo in 3 m così non ci sono scalini
      if (p.gnd) {
        const ad = Math.abs(pr.d), H = (pr.d > 0 ? p.hwL : p.hwR) ?? p.hw;
        const edge = H + ((pr.d > 0 ? p.kerbL : p.kerbR) ? K : 0) + 0.6;
        if (ad > edge) {
          const [g0, gs] = TRACK.gndOff, gm = p.gnd.length - 1;
          // all'interno di una curva stretta i dati laterali di campioni vicini si incrociano:
          // oltre ~0.8 R si tiene il valore lì
          const inner = p.curv * pr.d < 0, R = 1 / Math.max(1e-4, Math.abs(p.curv));
          const dg = inner ? Math.sign(pr.d) * Math.min(ad, Math.max(edge, 0.8 * R)) : pr.d;
          const ug = Math.max(0, Math.min(gm, (dg - g0) / gs)), kg = Math.min(gm - 1, Math.floor(ug)), tg = ug - kg;
          const ga = p.gnd[kg] + (p.gnd[kg + 1] - p.gnd[kg]) * tg, gb = q.gnd[kg] + (q.gnd[kg + 1] - q.gnd[kg]) * tg;
          let gh = ga + (gb - ga) * f + (out.type === SURF.GRAVEL ? -0.04 : 0);
          // mai pendenze brusche rispetto al bordo pista (niente trampolini)
          const lim = 0.1 + 0.22 * (ad - edge);
          gh = Math.max(out.h - lim, Math.min(out.h + lim, gh));
          const t = Math.min(1, (ad - edge) / 3), w = t * t * (3 - 2 * t);
          out.h += (gh - out.h) * w;
        }
      }
    }
    return out;
  }

  surfaceType(pr, out = {}) {
    const s = this.samples[pr.i];
    const d = pr.d, ad = Math.abs(d);
    const left = d > 0;
    out.h = 0; out.type = SURF.ROAD;
    out.wall = left ? s.wallL : s.wallR;
    const hasKerb = left ? s.kerbL : s.kerbR;
    const H = (left ? s.hwL : s.hwR) ?? s.hw;          // piste da modello: bordi diversi per lato
    // prova di rally: il fondo della strada cambia lungo la prova (asciutto, umido, ghiaccio, neve);
    // fuori strada prato o neve alta, un po' più in basso
    if (this.rally) {
      if (ad <= H + 0.3) { out.type = s.rc || SURF.ROAD; return out; }
      const snow = s.rc === SURF.SNOW || s.rcSnowSide;
      out.type = snow ? SURF.SNOW : SURF.GRASS; out.h = -Math.min(0.12, (ad - H - 0.3) * 0.05) + (snow ? 0.06 * Math.min(1, (ad - H - 0.3) / 0.8) : 0);
      return out;
    }
    if (ad <= H + (hasKerb ? 0 : 0.6)) return out;
    if (hasKerb && ad <= H + K) {
      const u = (ad - H) / K;
      // profilo liscio: le nervature del cordolo sono rese come vibrazione (grafica, audio)
      out.h = 0.045 * KERB.h * Math.min(1, u * 1.6);
      out.type = SURF.KERB;
      return out;
    }
    const saus = left ? s.sausageL : s.sausageR;
    if (saus && ad > H + K && ad < H + K + 0.7) {
      const u = (ad - H - K) / 0.7;
      out.h = 0.11 * Math.sin(u * Math.PI);
      out.type = SURF.SAUSAGE;
      return out;
    }
    // superfici vere (foto satellitari): ghiaia, vie di fuga in asfalto o dipinte, prato
    if (this.surfCls) {
      const c = this.surfClass(pr);
      if (c === 2) { out.type = SURF.GRAVEL; out.h = -0.05; return out; }
      if (c >= 1 && c <= 6) { out.h = -0.01; return out; }
      out.type = SURF.GRASS; out.h = -0.03 + 0.02 * Math.sin(pr.s * 0.45);
      return out;
    }
    // città vera: oltre il bordo il cordolo di pietra e il marciapiede, 12 cm più in alto
    if (this.city) { out.h = 0.12 * Math.min(1, (ad - H - 0.6) / 0.1); out.type = SURF.KERB; return out; }
    // in città oltre il bordo c'è asfalto (vie di fuga, marciapiede ribassato); così anche le vie
    // di fuga asfaltate delle piste moderne
    if (this.street || ((left ? s.pavedL : s.pavedR) && !(this.spaRunoff && ad > H + K + 14))) { out.h = -0.01; return out; }
    // ovali: fascia d'asfalto piatta all'interno (apron), poi prato
    const apron = left ? s.apronL : s.apronR;
    if (apron && ad < H + apron) { out.h = -0.01; return out; }
    const gravel = left ? s.gravelL : s.gravelR;
    const edge = H + (hasKerb ? K : 0);
    out.h = -Math.min(0.08, (ad - edge) * 0.03);
    if (gravel && ad > H + K + 4) { out.type = SURF.GRAVEL; out.h -= 0.04; return out; }
    if (gravel && this.spaRunoff && ad > edge) { out.h = -0.006; return out; }     // (Spa: fascia d'asfalto dipinta)
    out.type = SURF.GRASS;
    out.h += 0.02 * Math.sin(pr.s * 0.45);
    return out;
  }

  // ---------- mesh ----------

  build(renderer) {
    // pista da modello 3D: asfalto, cordoli, muri e dintorni sono già nel modello (sceneryModel.js)
    if (TRACK.model) return this.group;
    const aniso = renderer.capabilities.getMaxAnisotropy();
    const S = this.samples, n = this.count;
    const g = this.group;

    // Asfalto
    const asphalt = tex.asphalt(); asphalt.anisotropy = aniso;
    const E = (sd, off) => s => sd * ((sd > 0 ? s.hwL : s.hwR) ?? s.hw) + off;      // distanza dal centro relativa al bordo (di quel lato)
    // asfalto a grana fine in coordinate del mondo (niente ripetizioni visibili), con macchie larghe
    // e un filo di lucentezza: col sole basso l'asfalto brilla controluce come in TV
    const fine = tex.trackAsphalt(); fine.anisotropy = aniso;
    const asphMat = new THREE.MeshStandardMaterial({ map: fine, roughness: 0.74, metalness: 0, color: this.street ? 0xd9d3cb : 0xffffff });
    // materiali fotografici: Baku e le piste disegnate (le piste da modello 3D hanno già i loro)
    this.hq = this.quality !== 'low' && !TRACK.model;
    // piste disegnate senza sponsor: un marchio per tratto (come nei circuiti veri e in F1 25)
    if (this.hq && !this.street && !TRACK.model && !TRACK.sponsors && !TRACK.armco) {
      const pairs = [['aramco', 'aramco'], ['pirelli', 'pirelli'], ['dhl', 'heineken'], ['lenovo', 'lenovo'], ['aws', 'crypto'], ['msc', 'salesforce'], ['qatar', 'qatar'], ['amex', 'tag']];
      const seg = 420, out = [];
      for (let a = 0, k = 0; a < this.length; a += seg, k++) out.push([a, Math.min(this.length + 1, a + seg), ...pairs[k % pairs.length]]);
      TRACK.sponsors = out; TRACK.autoSponsors = true;
    }
    const photo = this.hq ? texSet('asphalt') : null;
    asphMat.onBeforeCompile = sh => {
      if (photo) Object.assign(sh.uniforms, { pAc: { value: photo.c }, pAn: { value: photo.n }, pAr: { value: photo.r }, pAavg: { value: photo.avg } });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos;' + (photo ? '\nuniform sampler2D pAc, pAn, pAr; uniform vec3 pAavg;' : ''))
        .replace('#include <map_fragment>', `
          vec4 aTex = texture2D(map, vWPos.xz * 0.11);
          float big = texture2D(map, vWPos.xz * 0.013 + 0.37).r;
          diffuseColor *= aTex * (0.82 + 0.55 * big);` + (photo ? `
          // foto dell'asfalto da gara: grana, inerti, toppe
          vec2 pq = vWPos.xz * 0.25;
          diffuseColor.rgb *= clamp(mix(vec3(1.0), texture2D(pAc, pq).rgb / pAavg, 0.6), 0.0, 2.0);
          // strada "vissuta" (come in F1 25): coordinate lungo la pista (metri) e attraverso (0..1)
          {
            float along = vMapUv.y * 10.0, across = vMapUv.x;
            float edge = min(across, 1.0 - across);
            // grandi zone di asfalto più nuovo (scuro) e più consumato (chiaro)
            float zn = texture2D(map, vWPos.xz * 0.0035 + 0.21).r;
            diffuseColor.rgb *= mix(0.84, 1.1, smoothstep(0.25, 0.75, zn));
            // toppe rettangolari di rifacimento, allineate alla strada
            vec2 pc = vec2(floor(along / 7.0), floor(across * 3.0));
            float ph = fract(sin(dot(pc, vec2(12.9898, 78.233))) * 43758.5453);
            vec2 pf = vec2(fract(along / 7.0), fract(across * 3.0));
            float patchM = step(0.84, ph) * smoothstep(0.0, 0.04, min(pf.x, 1.0 - pf.x)) * smoothstep(0.0, 0.05, min(pf.y, 1.0 - pf.y));
            diffuseColor.rgb *= 1.0 - 0.22 * patchM;
            // crepe sigillate col bitume (linee scure sottili e rade)
            float cn = texture2D(map, vec2(along * 0.021, across * 0.9) + 0.6).r;
            float crack = (1.0 - smoothstep(0.0, 0.012, abs(cn - 0.5))) * step(0.55, texture2D(map, vec2(along * 0.006, across * 0.3) + 0.3).r);
            diffuseColor.rgb *= 1.0 - 0.45 * crack;
            // polvere e sporco verso i bordi
            float dust = 1.0 - smoothstep(0.015, 0.09, edge);
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.18, 1.12, 1.0), dust * 0.6);
            ${this.street ? `
            // città: vecchia segnaletica di corsia, consumata, e tombini
            float lane = (1.0 - smoothstep(0.004, 0.007, abs(across - 0.5))) * step(0.45, fract(along / 9.0));
            float worn = smoothstep(0.3, 0.7, texture2D(map, vec2(along * 0.15, across * 4.0) + 0.1).r);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.75, 0.74, 0.7), lane * 0.55 * worn);
            float mc = floor(along / 31.0), mh = fract(sin(mc * 17.13) * 43758.5);
            vec2 mpos = vec2((mc + 0.5) * 31.0, 0.2 + 0.6 * mh);
            float md = length(vec2(along - mpos.x, (across - mpos.y) * 14.0));
            diffuseColor.rgb *= 1.0 - 0.55 * (1.0 - smoothstep(0.32, 0.36, md)) * step(0.4, mh) + 0.0;
            diffuseColor.rgb *= 1.0 + 0.25 * (smoothstep(0.30, 0.33, md) - smoothstep(0.36, 0.40, md)) * step(0.4, mh);` : ''}
          }` : ''))
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + (photo ? `
          { vec3 t = texture2D(pAn, pq).xyz * 2.0 - 1.0; t.xy *= 1.4;
            vec3 wn = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
            vec3 T = normalize(cross(wn, vec3(0.0, 0.0, 1.0))), B = cross(T, wn);
            normal = normalize((viewMatrix * vec4(normalize(T * t.x + B * t.y + wn * t.z), 0.0)).xyz); }` : ''))
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          roughnessFactor = clamp(roughnessFactor + (texture2D(map, vWPos.xz * 0.031 + 0.71).r - 0.33) * 0.6, ${this.street && this.tod === 'sunset' ? '0.3, 0.85' : '0.5, 0.95'});` + (photo ? `
          roughnessFactor = clamp(roughnessFactor * (0.6 + 0.6 * texture2D(pAr, pq).g), 0.25, 0.95);` : ''));
    };
    // pioggia: asfalto scuro e lucido che riflette cielo e palazzi, pozzanghere a specchio, cerchi delle gocce
    if (WX.wet > 0 || WX.change) {
      const base = asphMat.onBeforeCompile;
      this.wetU = { value: WX.wet }; this.rainT = { value: 0 };
      this.reflU = { tex: { value: null }, mat: { value: new THREE.Matrix4() }, k: { value: 0 } };
      asphMat.onBeforeCompile = sh => {
        base(sh);
        sh.uniforms.uWet = this.wetU; sh.uniforms.uRainT = this.rainT;
        sh.uniforms.uRefl = this.reflU.tex; sh.uniforms.uReflMat = this.reflU.mat; sh.uniforms.uReflK = this.reflU.k;
        sh.fragmentShader = sh.fragmentShader.replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>
          uniform float uWet, uRainT, uReflK; uniform sampler2D uRefl; uniform mat4 uReflMat;
          float wetPud(){ return smoothstep(0.55, 0.66, texture2D(map, vWPos.xz * 0.017 + 0.43).r) * smoothstep(0.25, 0.55, texture2D(map, vWPos.xz * 0.004 + 0.1).r); }
          vec2 wetRip(vec2 p, float t){
            vec2 g = vec2(0.0);
            for (int k = 0; k < 2; k++) {
              vec2 q = p * (k == 0 ? 2.3 : 3.4) + float(k) * 7.31;
              vec2 c = floor(q), f = fract(q) - 0.5;
              float rn = fract(sin(dot(c, vec2(127.1, 311.7))) * 43758.5453);
              vec2 dv = f - (vec2(fract(rn * 13.7), fract(rn * 71.3)) - 0.5) * 0.5;
              float r = length(dv), ph = fract(t * (1.1 + 0.3 * float(k)) + rn), R = ph * 0.46;
              float env = (1.0 - ph) * (1.0 - smoothstep(0.0, 0.07, abs(r - R)));
              g += dv / (r + 1e-3) * sin((r - R) * 70.0) * env;
            }
            return g;
          }`)
          .replace('#include <color_fragment>', `#include <color_fragment>
            // acqua che si raccoglie ai bordi della pista (pendenza verso l'esterno) più le pozzanghere sparse
            float wEdge = 1.0 - smoothstep(0.02, 0.13, min(vMapUv.x, 1.0 - vMapUv.x));
            float wPud = max(wetPud(), wEdge * smoothstep(0.35, 0.6, texture2D(map, vWPos.xz * 0.03 + 0.7).r)) * uWet;
            diffuseColor.rgb *= 1.0 - uWet * 0.48 - wPud * 0.2;`)
          .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
            roughnessFactor = mix(roughnessFactor, 0.17, uWet * 0.88);
            roughnessFactor = mix(roughnessFactor, 0.035, wPud);`)
          .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
            vec2 wRip = vec2(0.0);
            { vec3 wn = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
              wn = normalize(mix(wn, vec3(0.0, 1.0, 0.0), wPud * 0.85));       // l'acqua ferma è liscia
              vec2 rg = wetRip(vWPos.xz, uRainT) * uWet * (0.1 + 0.3 * wPud);
              wRip = rg;
              wn = normalize(wn + vec3(rg.x, 0.0, rg.y));
              normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz); }`)
          // riflesso a specchio di vetture, box e cielo sull'acqua (allungato in verticale come sull'asfalto bagnato vero)
          .replace('#include <opaque_fragment>', `
            if (uReflK > 0.0) {
              vec4 rc = uReflMat * vec4(vWPos, 1.0);
              vec2 ruv = rc.xy / rc.w + wRip * 0.02;
              float st = 0.004 + 0.012 * (1.0 - wPud);
              vec3 rcol = (texture2D(uRefl, ruv + vec2(0.0, -1.5 * st)).rgb + texture2D(uRefl, ruv + vec2(0.0, -0.5 * st)).rgb
                + texture2D(uRefl, ruv + vec2(0.0, 0.5 * st)).rgb + texture2D(uRefl, ruv + vec2(0.0, 1.5 * st)).rgb) * 0.25;
              float ndv = clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0);
              float fr = 0.05 + 0.95 * pow(1.0 - ndv, 4.0);
              float edge = smoothstep(0.0, 0.06, ruv.x) * smoothstep(1.0, 0.94, ruv.x) * smoothstep(0.0, 0.06, ruv.y) * smoothstep(1.0, 0.94, ruv.y);
              float k = clamp(uReflK * uWet * (0.35 + 0.5 * wPud) * (0.3 + 0.5 * fr) * edge, 0.0, 0.6);
              outgoingLight = mix(outgoingLight, rcol * (0.55 + 0.25 * wPud), k);
            }
            #include <opaque_fragment>`);
      };
      asphMat.customProgramCacheKey = () => 'asphWet';
    }
    // Baku: asfalto cittadino più liscio e lucido, riflette sole e palazzi controluce
    if (this.street) { asphMat.roughness = 0.6; asphMat.envMapIntensity = 1.6; }
    // asfalto come in F1 25: grigio chiaro e opaco (di giorno non deve sembrare blu né bagnato)
    if (this.hq && this.tod !== 'sunset') { asphMat.color.setRGB(1.5, 1.47, 1.42); asphMat.roughness = 0.85; asphMat.envMapIntensity = 0.55; }
    this.asphEnv0 = asphMat.envMapIntensity;   // meteo variabile: main.js porta l'asfalto verso il lucido quando si bagna
    if (WX.wet > 0) { asphMat.envMapIntensity = 0.9 + 0.5 * WX.wet; }
    void asphalt;
    this.asphMat = asphMat;            // anche per la corsia box (stesso asfalto della pista)
    g.add(this.ribbon(this.rally ? [[E(-1, -0.05), 0.0], [E(1, 0.05), 0.0]] : [[E(-1, -0.6), 0.0], [E(1, 0.6), 0.0]], this.rally ? (i => !S[i].hidden) : null, asphMat, 10, true));
    // prova di rally: strada di montagna (niente linee bianche, cordoli, prati da circuito, muri né reti)
    if (this.rally) { this.rallyRoad(aniso); return g; }
    // linee bianche di bordo pista
    const white = new THREE.MeshStandardMaterial({ color: 0xf4f4f4, roughness: 0.7 });
    if (!this.city) {
      // riga dipinta con i bordi sfumati (texture con trasparenza ai lati, e le sue versioni rimpicciolite per la
      // distanza): sul telefono, a risoluzione ridotta, i bordi netti della riga diventavano "a dentini"
      const lc = document.createElement('canvas'); lc.width = 64; lc.height = 4;
      const lg = lc.getContext('2d'), gr = lg.createLinearGradient(0, 0, 64, 0);
      gr.addColorStop(0, 'rgba(244,244,244,0)'); gr.addColorStop(0.16, 'rgba(244,244,244,1)'); gr.addColorStop(0.84, 'rgba(244,244,244,1)'); gr.addColorStop(1, 'rgba(244,244,244,0)');
      lg.fillStyle = gr; lg.fillRect(0, 0, 64, 4);
      const lt = new THREE.CanvasTexture(lc); lt.colorSpace = THREE.SRGBColorSpace; lt.anisotropy = aniso; lt.wrapS = THREE.ClampToEdgeWrapping; lt.wrapT = THREE.RepeatWrapping;
      const lineMat = new THREE.MeshStandardMaterial({ map: lt, transparent: true, depthWrite: false, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const lL = this.ribbon([[E(1, -0.6), 0.012], [E(1, 0.0), 0.012]], null, lineMat), lR = this.ribbon([[E(-1, 0.0), 0.012], [E(-1, 0.6), 0.012]], null, lineMat);
      lL.renderOrder = lR.renderOrder = 1;
      g.add(lL); g.add(lR);
    } else this.cityStreet(aniso);
    // fascia d'erba più scura lungo il bordo pista (come nelle riprese TV)
    if (!this.street && !this.surfTex) {
      const darkGrass = new THREE.MeshStandardMaterial({ color: 0x3f8a36, roughness: 1 });
      if (this.hq) { darkGrass.color.set(0x3b6334); triplanar(darkGrass, 'grass', { scale: 3, strength: 0.75, normal: 0.8, vary: true }); }
      g.add(this.ribbon([[E(1, 0.6), 0.0], [E(1, 4.5), -0.03]], i => !S[i].kerbL && !S[i].gravelL && !S[i].apronL && !S[i].pavedL, darkGrass, 4));
      g.add(this.ribbon([[E(-1, -4.5), -0.03], [E(-1, -0.6), 0.0]], i => !S[i].kerbR && !S[i].gravelR && !S[i].apronR && !S[i].pavedR, darkGrass, 4));
      // ovali: l'apron d'asfalto all'interno, con la riga gialla che lo separa dalla pista
      if (S.some(s => s.apronL || s.apronR)) {
        const ap = S.find(s => s.apronL || s.apronR), w = ap.apronL || ap.apronR, sd = ap.apronL ? 1 : -1;
        const pts = sd > 0 ? [[E(1, 0.6), 0.0], [E(1, w), -0.01]] : [[E(-1, -w), -0.01], [E(-1, -0.6), 0.0]];
        g.add(this.ribbon(pts, i => !!(sd > 0 ? S[i].apronL : S[i].apronR), this.asphMat, 10, true));
        const yel = new THREE.MeshStandardMaterial({ color: 0xf2c200, roughness: 0.7 });
        g.add(this.ribbon(sd > 0 ? [[E(1, 1.0), 0.012], [E(1, 1.35), 0.012]] : [[E(-1, -1.35), 0.012], [E(-1, -1.0), 0.012]], i => !!(sd > 0 ? S[i].apronL : S[i].apronR), yel));
      }
    }

    // Cordoli
    const SPA = TRACK.id === 'spa';
    const kt = SPA ? tex.kerb('#cf1820', '#f0bd10') : tex.kerb(); kt.anisotropy = aniso;
    // Spa: oltre il cordolo, all'esterno delle curve, 4 m d'asfalto dipinto a strisce nero-giallo-rosso prima della ghiaia
    if (SPA && !this.street) {
      const rt = tex.runoffStripes(); rt.anisotropy = aniso;
      const rMat = new THREE.MeshStandardMaterial({ map: rt, roughness: 0.78 });
      g.add(this.ribbon([[E(1, K), 0.004], [E(1, K + 4), -0.004]], i => !!(S[i].gravelL || S[i].pavedL), rMat, 6));
      g.add(this.ribbon([[E(-1, -K - 4), -0.004], [E(-1, -K), 0.004]], i => !!(S[i].gravelR || S[i].pavedR), rMat, 6));
      // e poi l'asfalto della via di fuga, fino a 14 m dal cordolo
      g.add(this.ribbon([[E(1, K + 4), 0.004], [E(1, K + 14), 0.004]], i => !!S[i].pavedL, asphMat, 10, true));
      g.add(this.ribbon([[E(-1, -K - 14), 0.004], [E(-1, -K - 4), 0.004]], i => !!S[i].pavedR, asphMat, 10, true));
    }
    const kerbMat = new THREE.MeshStandardMaterial({ map: kt, roughness: 0.6 });
    {
      // cordoli consumati: gomma nera e polvere a chiazze (non vernice nuova)
      const hq = this.hq;
      kerbMat.onBeforeCompile = sh => {
        // con grafica leggera manca la posizione nel mondo (la dà il triplanare): la si calcola qui
        if (!hq) {
          sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
            .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
          sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;');
        }
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nfloat kh(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }\nfloat kn(vec2 q){ vec2 i = floor(q), f = fract(q); f = f * f * (3.0 - 2.0 * f); return mix(mix(kh(i), kh(i + vec2(1.0, 0.0)), f.x), mix(kh(i + vec2(0.0, 1.0)), kh(i + 1.0), f.x), f.y); }')
          .replace('#include <color_fragment>', `#include <color_fragment>
            { float nz = kn(vWP.xz * 0.8) * 0.65 + kn(vWP.xz * 3.1) * 0.35;
              diffuseColor.rgb *= 1.0 - 0.42 * smoothstep(0.42, 0.85, nz);
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.38, 0.33) * dot(diffuseColor.rgb, vec3(0.33)), 0.25 * smoothstep(0.5, 0.9, kn(vWP.xz * 0.35 + 7.0))); }`);
      };
      kerbMat.customProgramCacheKey = () => 'kerbwear' + hq;
      if (hq) triplanar(kerbMat, 'concrete', { scale: 1.2, strength: 0.35, normal: 0.9 });
    }
    const prof = [[0, 0.006], [Math.min(0.35, K * 0.3), 0.006 + 0.044 * KERB.h], [K, 0.006 + 0.064 * KERB.h]];
    g.add(this.kerbRibbon(1, i => S[i].kerbL, prof, kerbMat, KERB.rep));
    g.add(this.kerbRibbon(-1, i => S[i].kerbR, prof, kerbMat, KERB.rep));
    // cordoli a salsiccia (gialli)
    const sausMat = new THREE.MeshStandardMaterial({ color: 0xffcc00, roughness: 0.5 });
    const sp = []; for (let k = 0; k <= 6; k++) sp.push([K + 0.7 * k / 6, 0.11 * Math.sin(Math.PI * k / 6)]);
    g.add(this.ribbon(sp.map(([u, h]) => [E(1, u), h]), i => S[i].sausageL, sausMat));
    g.add(this.ribbon(sp.map(([u, h]) => [E(-1, -u), h]).reverse(), i => S[i].sausageR, sausMat));

    // Erba vicino alla pista e ghiaia
    const grassT = tex.grass(); grassT.anisotropy = aniso;
    const grassMat = this.street
      ? new THREE.MeshStandardMaterial({ map: asphalt, color: 0x9a9da3, roughness: 0.95 })    // città: asfalto delle vie di fuga
      : new THREE.MeshStandardMaterial({ map: grassT, roughness: 1 });
    const gravT = tex.gravel(); gravT.anisotropy = aniso;
    const gravMat = new THREE.MeshStandardMaterial({ map: gravT, roughness: 1 });
    // erba e ghiaia fotografiche
    if (this.hq && !this.street) { grassMat.color.set(0x8f9a7c); triplanar(grassMat, 'grass', { scale: 3, strength: 0.75, normal: 0.8, vary: true }); triplanar(gravMat, 'gravel', { scale: 1.6, strength: 0.85, normal: 1.2 }); }
    // città vera: niente vie di fuga, muri né reti (il marciapiede è in cityStreet)
    if (!this.city) {
      // lato sinistro: da bordo pista al muro
      g.add(this.sideRibbon(1, grassMat, gravMat));
      g.add(this.sideRibbon(-1, grassMat, gravMat));

      // Muri + recinzioni
      g.add(this.walls(1, aniso));
      g.add(this.walls(-1, aniso));
    }

    // Linea di partenza a scacchi, griglia e scritte settori
    if (!this.highway) this.decorations(aniso); else this.highwayLines();
    return g;
  }

  // ---------- prova di rally su strada di montagna ----------
  // fondo che cambia (umido, ghiaccio, neve battuta con le tracce delle ruote), neve spalata ai lati,
  // guard-rail dove la strada è a strapiombo, roccia dove è scavata nella montagna, muretti, paletti bianchi,
  // archi di partenza e d'arrivo
  rallyRoad(aniso) {
    const g = this.group, S = this.samples, n = this.count;
    const W = sd => s => sd * (sd > 0 ? s.wallLVis : s.wallRVis);
    const H = (sd, off) => s => sd * (s.hw + off);
    const vis = i => !S[i].hidden;
    const cv = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t; };
    const rnd = (k => () => (k = (k * 16807) % 2147483647) / 2147483647)(77);
    const po = n => ({ polygonOffset: true, polygonOffsetFactor: -n, polygonOffsetUnits: -n * 4 });
    // --- fondo: umido (asfalto scuro e lucido), ghiaccio (vetro), neve battuta con le due tracce scure
    const wetMat = new THREE.MeshStandardMaterial({ color: 0x1c1e22, roughness: 0.16, metalness: 0.05, transparent: true, opacity: 0.5, depthWrite: false, ...po(1) });
    g.add(this.ribbon([[H(-1, 0), 0.004], [H(1, 0), 0.004]], i => vis(i) && S[i].rc === 7, wetMat, 10, true));
    const iceT = cv(256, 256, (c, w, h) => { c.fillStyle = 'rgba(200,225,240,0.55)'; c.fillRect(0, 0, w, h); for (let k = 0; k < 900; k++) { c.fillStyle = `rgba(255,255,255,${0.1 + rnd() * 0.3})`; c.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 3, 1); } for (let k = 0; k < 30; k++) { c.fillStyle = 'rgba(30,40,50,0.18)'; c.beginPath(); c.ellipse(rnd() * w, rnd() * h, 10 + rnd() * 40, 6 + rnd() * 20, rnd() * 3, 0, 7); c.fill(); } });
    const iceMat = new THREE.MeshStandardMaterial({ map: iceT, color: 0xcfe2ee, roughness: 0.04, metalness: 0.15, transparent: true, opacity: 0.62, depthWrite: false, envMapIntensity: 1.6, ...po(1) });
    g.add(this.ribbon([[H(-1, 0), 0.006], [H(1, 0), 0.006]], i => vis(i) && S[i].rc === 8, iceMat, 6, true));
    const snowRoadT = cv(256, 512, (c, w, h) => {
      c.fillStyle = '#e9eef2'; c.fillRect(0, 0, w, h);
      for (let k = 0; k < 6000; k++) { const v = 200 + rnd() * 55; c.fillStyle = `rgba(${v},${v + 3},${v + 8},0.6)`; c.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2); }
      // due tracce delle ruote per verso (asfalto che si vede, neve sporca e pressata ai lati della traccia)
      for (const u of [0.22, 0.38, 0.62, 0.78]) {
        const x = u * w;
        const gr = c.createLinearGradient(x - 18, 0, x + 18, 0);
        gr.addColorStop(0, 'rgba(120,125,130,0)'); gr.addColorStop(0.3, 'rgba(70,72,76,0.85)'); gr.addColorStop(0.5, 'rgba(48,50,54,0.95)'); gr.addColorStop(0.7, 'rgba(70,72,76,0.85)'); gr.addColorStop(1, 'rgba(120,125,130,0)');
        c.fillStyle = gr; c.fillRect(x - 18, 0, 36, h);
        for (let k = 0; k < 400; k++) { c.fillStyle = `rgba(235,240,245,${rnd() * 0.7})`; c.fillRect(x - 14 + rnd() * 28, rnd() * h, 2 + rnd() * 4, 2 + rnd() * 6); }
      }
    });
    const snowRoad = new THREE.MeshStandardMaterial({ map: snowRoadT, roughness: 0.55, ...po(1) });
    g.add(this.ribbon([[H(-1, 0), 0.012], [H(1, 0), 0.012]], i => vis(i) && S[i].rc === 9, snowRoad, 7, true));
    // --- neve spalata ai lati (dove gela), bianca e granulosa
    const snowT = cv(256, 256, (c, w, h) => { c.fillStyle = '#f2f5f8'; c.fillRect(0, 0, w, h); for (let k = 0; k < 5000; k++) { const v = 215 + rnd() * 40; c.fillStyle = `rgba(${v},${v + 2},${v + 6},0.7)`; c.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2); } for (let k = 0; k < 40; k++) { c.fillStyle = 'rgba(150,140,120,0.15)'; c.fillRect(rnd() * w, rnd() * h, 4 + rnd() * 20, 2 + rnd() * 6); } });
    const snowMat = new THREE.MeshStandardMaterial({ map: snowT, roughness: 0.8, color: 0xffffff });
    this.snowMat = snowMat;
    for (const sd of [1, -1]) {
      const prof = [[H(sd, 0), 0.0], [H(sd, 0.35), 0.22], [H(sd, 0.9), 0.5], [H(sd, 1.6), 0.38], [H(sd, 3.5), 0.12]];
      g.add(this.ribbon(sd > 0 ? prof : prof.slice().reverse(), i => vis(i) && S[i].rcSnowSide, snowMat, 3, true));
    }
    // --- bordi: per ogni lato il tipo (dalla pendenza del versante e dai dati veri)
    const kindAt = (i, sd) => (sd > 0 ? S[i].edgeL : S[i].edgeR);
    // guard-rail: lama a doppia onda su paletti, 0,75 m
    const am = armcoMat();
    for (const sd of [1, -1]) {
      const prof = [[W(sd), 0.42], [W(sd), 0.78]];
      g.add(this.ribbon(sd > 0 ? prof : prof.slice().reverse(), i => vis(i) && kindAt(i, sd) === 'rail', am, 4, true));
    }
    // roccia: parete scavata nella montagna (scura, a strati), sopra il terreno raccordato
    // calcare grigio delle Alpi Marittime: strati appena accennati, crepe, macchie di licheni
    const rockT = cv(256, 256, (c, w, h) => { c.fillStyle = '#8c877e'; c.fillRect(0, 0, w, h); for (let k = 0; k < 40; k++) { const y = rnd() * h, v = 110 + rnd() * 60; c.fillStyle = `rgba(${v},${v - 3},${v - 8},0.25)`; c.fillRect(0, y, w, 3 + rnd() * 12); } for (let k = 0; k < 3000; k++) { const v = 90 + rnd() * 90; c.fillStyle = `rgba(${v},${v - 3},${v - 8},0.45)`; c.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 3, 1 + rnd() * 3); } for (let k = 0; k < 25; k++) { c.fillStyle = 'rgba(95,100,70,0.22)'; c.beginPath(); c.ellipse(rnd() * w, rnd() * h, 6 + rnd() * 18, 4 + rnd() * 10, rnd() * 3, 0, 7); c.fill(); } for (let k = 0; k < 40; k++) { c.strokeStyle = 'rgba(40,38,34,0.45)'; c.lineWidth = 1 + rnd(); c.beginPath(); let x = rnd() * w, y = rnd() * h; c.moveTo(x, y); for (let q = 0; q < 4; q++) { x += (rnd() - 0.5) * 24; y += rnd() * 22; c.lineTo(x, y); } c.stroke(); } });
    const rockMat = new THREE.MeshStandardMaterial({ map: rockT, roughness: 0.95, side: THREE.DoubleSide, flatShading: false }); rockT.repeat.set(1, 1);
    for (const sd of [1, -1]) {
      const prof = [[W(sd), -0.3], [s => sd * ((sd > 0 ? s.wallLVis : s.wallRVis) + 0.5), 1.8], [s => sd * ((sd > 0 ? s.wallLVis : s.wallRVis) + 1.6), 4.2], [s => sd * ((sd > 0 ? s.wallLVis : s.wallRVis) + 4), 6.5]];
      g.add(this.ribbon(sd > 0 ? prof : prof.slice().reverse(), i => vis(i) && kindAt(i, sd) === 'rock', rockMat, 6, true));
    }
    // muretto di pietra (dai dati: muri e muri di sostegno)
    const stoneT = cv(256, 128, (c, w, h) => { c.fillStyle = '#9a9184'; c.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 16) for (let x = (y / 16) % 2 * 14; x < w; x += 28) { const v = 120 + rnd() * 70; c.fillStyle = `rgb(${v},${v - 6},${v - 16})`; c.fillRect(x + 1, y + 1, 26, 14); } });
    const stoneMat = new THREE.MeshStandardMaterial({ map: stoneT, roughness: 0.9, side: THREE.DoubleSide });
    for (const sd of [1, -1]) {
      const prof = [[W(sd), -0.2], [W(sd), 0.85], [s => sd * ((sd > 0 ? s.wallLVis : s.wallRVis) + 0.45), 0.85], [s => sd * ((sd > 0 ? s.wallLVis : s.wallRVis) + 0.45), -0.4]];
      g.add(this.ribbon(sd > 0 ? prof : prof.slice().reverse(), i => vis(i) && kindAt(i, sd) === 'wall', stoneMat, 3, true));
    }
    // paletti bianchi con la fascia nera e il catarifrangente (dove non c'è guard-rail né roccia), ogni 20 m;
    // paletti del guard-rail ogni 4 m
    const posts = [], rails = [];
    for (let i = 0; i < n; i += 2) {
      const s = S[i]; if (s.hidden) continue;
      for (const sd of [1, -1]) {
        const k = kindAt(i, sd);
        if (k === 'rail') rails.push([s, sd]);
        else if ((k === 'post' || k === 'open') && (Math.round(s.s) % 20) < 2) posts.push([s, sd]);
      }
    }
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
    const inst = (geo, mat, list, off, cast = true) => {
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach(([s, sd], k) => { const d = sd * off(s, sd); q.setFromAxisAngle(up, Math.atan2(-s.tz, s.tx) + (sd > 0 ? Math.PI : 0)); m4.compose(new THREE.Vector3(s.x + s.nx * d, s.y + 0.02, s.z + s.nz * d), q, one); im.setMatrixAt(k, m4); });
      im.castShadow = cast; im.receiveShadow = true; g.add(im); return im;
    };
    const postT = cv(32, 128, (c, w, h) => { c.fillStyle = '#f3f3ef'; c.fillRect(0, 0, w, h); c.fillStyle = '#16171a'; c.fillRect(0, 14, w, 26); c.fillStyle = '#ff7a10'; c.fillRect(8, 20, 16, 12); });
    if (posts.length) inst(new THREE.BoxGeometry(0.12, 1.0, 0.12).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ map: postT, roughness: 0.6 }), posts, s => s.hw + 0.7);
    if (rails.length) inst(new THREE.BoxGeometry(0.1, 0.8, 0.12).translate(0, 0.4, 0), new THREE.MeshStandardMaterial({ color: 0x8a8f94, metalness: 0.6, roughness: 0.5 }), rails, (s, sd) => (sd > 0 ? s.wallLVis : s.wallRVis) + 0.08);
    // --- archi di partenza e d'arrivo, cartello dello stop
    const ST = TRACK.stage;
    const banner = (txt, bg, fg) => cv(512, 96, (c, w, h) => { c.fillStyle = bg; c.fillRect(0, 0, w, h); c.fillStyle = fg; c.font = 'bold 64px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, w / 2, h / 2 + 3); });
    const arch = (sAt, txt, bg, fg) => {
      const i = Math.round(((sAt % this.length) + this.length) % this.length / this.step) % n, s = S[i];
      const grp = new THREE.Group(), w = s.hw + 1.2;
      const legM = new THREE.MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.6 });
      // (asse z del gruppo = di traverso alla strada; le facce ±x guardano lungo la strada)
      for (const sd of [1, -1]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.3, 5, 0.3), legM); leg.position.set(0, 2.5, sd * w); grp.add(leg); }
      const bm = new THREE.MeshStandardMaterial({ map: banner(txt, bg, fg), roughness: 0.6 });
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.25, 1.1, w * 2 + 0.3), [bm, bm, legM, legM, legM, legM]);
      b.position.y = 4.7; grp.add(b);
      grp.position.set(s.x, s.y, s.z); grp.rotation.y = Math.atan2(s.tz, -s.tx);
      grp.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      g.add(grp);
    };
    if (ST) {
      arch(ST.start, 'DÉPART', '#c8102e', '#ffffff');
      arch(0, 'ARRIVÉE', '#ffd200', '#16171b');
      arch(Math.min(ST.hidden[0] - 40, 160), 'STOP', '#c8102e', '#ffffff');
    }
  }

  // autostrada: tre corsie da 3,5 m (righe tratteggiate) e la corsia d'emergenza a destra (riga continua)
  highwayLines() {
    const g = this.group, S = this.samples;
    const white = new THREE.MeshStandardMaterial({ color: 0xeeeeea, roughness: 0.75 });
    const line = (d, mask) => g.add(this.ribbon([[d - 0.075, 0.012], [d + 0.075, 0.012]], mask, white));
    const dash = i => (S[i].s % 12) < 4.5;
    line(3.0, dash); line(-0.5, dash); line(-4.0, null);
  }

  // città: linea di mezzeria tratteggiata, cordolo di pietra e marciapiede in lastre fino alle case
  cityStreet(aniso) {
    const g = this.group, S = this.samples;
    const E = (sd, off) => s => sd * ((sd > 0 ? s.hwL : s.hwR) ?? s.hw) + off;
    const white = new THREE.MeshStandardMaterial({ color: 0xeeeeea, roughness: 0.75 });
    g.add(this.ribbon([[-0.07, 0.012], [0.07, 0.012]], i => Math.floor(S[i].s / 4.5) % 2 === 0, white));
    const curb = new THREE.MeshStandardMaterial({ color: 0xb9b6ae, roughness: 0.85, side: THREE.DoubleSide });
    const walkT = tex.sidewalk(); walkT.anisotropy = aniso;
    const walk = new THREE.MeshStandardMaterial({ map: walkT, roughness: 0.9 });
    if (this.hq) triplanar(curb, 'concrete', { scale: 1.2, strength: 0.4, normal: 0.8 });
    const h = 0.12;
    for (const sd of [1, -1]) {
      const W = s => sd * (((sd > 0 ? s.hwL : s.hwR) ?? s.hw) + 0.6 + (sd > 0 ? s.walkL : s.walkR));
      // faccia verticale e bordo superiore del cordolo (25 cm), poi le lastre
      const cp = [[E(sd, sd * 0.6), -0.02], [E(sd, sd * 0.6), h], [E(sd, sd * 0.85), h]];
      const wp = [[E(sd, sd * 0.85), h], [W, h]];
      g.add(this.ribbon(sd > 0 ? cp : cp.reverse(), null, curb, 1));
      g.add(this.ribbon(sd > 0 ? wp : wp.reverse(), null, walk, 2));
    }
  }

  // Nastro lungo il tracciato. prof = [[d, h], ...] da destra a sinistra (d crescente).
  // Cordolo come striscia continua e liscia: il bordo segue la curva (spline tra i campioni, 4 righe ogni
  // campione), il bordo pista è ammorbidito (niente zig-zag dai dati), le strisce rosse e bianche hanno la
  // stessa lunghezza lungo il cordolo (anche all'interno dei tornanti) e le estremità scendono a raso.
  // prof: [[u (m dal bordo verso l'esterno), h], ...]
  kerbRibbon(side, mask, prof, mat, vScale) {
    const S = this.samples, n = this.count, m = prof.length, SUB = 4;
    const pos = [], uv = [], idx = [];
    // tratti consecutivi (anche a cavallo del traguardo)
    let start = 0; while (start < n && mask(start)) start++;
    if (start === n) start = 0;
    const runs = []; let cur = null;
    for (let k = 1; k <= n; k++) {
      const i = (start + k) % n;
      if (mask(i)) { if (!cur) runs.push(cur = []); cur.push(i); } else cur = null;
    }
    const cr = (a, b, c, d, t) => { const t2 = t * t, t3 = t2 * t; return 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3); };
    for (const run of runs) {
      const N = run.length; if (N < 2) continue;
      // bordo pista ammorbidito (media su ±3 campioni)
      const e0 = run.map(i => (side > 0 ? S[i].hwL : S[i].hwR) ?? S[i].hw), e = e0.map((_, j) => { let a = 0, c = 0; for (let q = -3; q <= 3; q++) { const jj = j + q; if (jj >= 0 && jj < N) { a += e0[jj]; c++; } } return a / c; });
      // punti del profilo su ogni campione
      const P = run.map((i, j) => prof.map(([u, h]) => { const s = S[i], d = side * (e[j] + u); return [s.x + s.nx * d, s.y + h + 0.02 + bankAt(s, d), s.z + s.nz * d, h]; }));
      const at = j => P[Math.max(0, Math.min(N - 1, j))];
      // righe interpolate
      const rows = [];
      for (let j = 0; j < N - 1; j++) for (let q = 0; q < SUB; q++) {
        const t = q / SUB, A = at(j - 1), B = at(j), C = at(j + 1), D = at(j + 2);
        rows.push(B.map((_, k) => [0, 1, 2, 3].map(c => cr(A[k][c], B[k][c], C[k][c], D[k][c], t))));
      }
      rows.push(P[N - 1].map(p => p.slice()));
      // lunghezza lungo il cordolo (a metà profilo) e discesa a raso alle estremità
      const mid = Math.floor(m / 2), len = [0];
      for (let r = 1; r < rows.length; r++) len.push(len[r - 1] + Math.hypot(rows[r][mid][0] - rows[r - 1][mid][0], rows[r][mid][2] - rows[r - 1][mid][2]));
      const L = len[len.length - 1], base = pos.length / 3;
      rows.forEach((row, r) => {
        const f = Math.min(1, len[r] / 1.2, (L - len[r]) / 1.2), ff = f * f * (3 - 2 * f);
        row.forEach(([x, y, z, h], k) => { pos.push(x, y - h * (1 - ff), z); uv.push(k / (m - 1), len[r] / vScale); });
        if (r) for (let k = 0; k < m - 1; k++) {
          const a = base + (r - 1) * m + k, b = a + 1, c = base + r * m + k, d = c + 1;
          if (side > 0) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
        }
      });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    return mesh;
  }

  ribbon(prof, mask, mat, vScale = 4, receive = true) {
    const S = this.samples, n = this.count;
    const pos = [], uv = [], idx = [];
    const m = prof.length;
    let runStart = -1;
    const addRow = (i) => {
      const s = S[i];
      for (let k = 0; k < m; k++) {
        const [d0, h] = prof[k];
        const d = typeof d0 === 'function' ? d0(s) : d0;
        pos.push(s.x + s.nx * d, s.y + h + 0.02 + bankAt(s, d), s.z + s.nz * d);
        uv.push(k / (m - 1), s.s / vScale);
      }
    };
    let rows = 0;
    const closeRun = () => { rows = 0; };
    // costruiamo per righe consecutive, spezzando dove la maschera è falsa
    let prevRowIdx = -1;
    for (let ii = 0; ii <= n; ii++) {
      const i = ii % n;
      const on = !mask || mask(i);
      if (!on) { prevRowIdx = -1; continue; }
      const rowIdx = pos.length / 3 / m;
      addRow(i);
      if (ii === n) { uv.splice(uv.length - 2 * m, 2 * m); for (let k = 0; k < m; k++) uv.push(k / (m - 1), this.length / vScale); }
      if (prevRowIdx >= 0) {
        for (let k = 0; k < m - 1; k++) {
          const a = prevRowIdx * m + k, b = a + 1, c = rowIdx * m + k, d = c + 1;
          idx.push(a, c, b, b, c, d);
        }
      }
      prevRowIdx = rowIdx;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = receive;
    return mesh;
  }

  // prato con sopra le superfici vere (ghiaia, asfalto, vernici) lette dalla mappa delle foto
  surfMaterial(grassMat) {
    if (this._surfMat) return this._surfMat;
    const m = grassMat.clone(), prev = grassMat.onBeforeCompile, gr = texSet('gravel'), as = texSet('asphalt'), self = this;
    m.onBeforeCompile = (sh, r) => {
      if (prev) prev.call(m, sh, r);
      sh.uniforms.uSurf = { value: self.surfTex }; sh.uniforms.uSurfDim = self.surfDim;
      sh.uniforms.uSGr = { value: gr.c }; sh.uniforms.uSAs = { value: as.c };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aSu; varying vec2 vSu; varying vec3 vSW;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvSu = aSu; vSW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        uniform sampler2D uSurf, uSGr, uSAs; uniform vec4 uSurfDim; varying vec2 vSu; varying vec3 vSW;
        float sfh(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        float sfn(vec2 q){ vec2 i = floor(q), f = fract(q); f = f * f * (3.0 - 2.0 * f); return mix(mix(sfh(i), sfh(i + vec2(1.0, 0.0)), f.x), mix(sfh(i + vec2(0.0, 1.0)), sfh(i + 1.0), f.x), f.y); }
        vec4 surfAt(vec2 su) {
          float r = mod(su.x, uSurfDim.w), b = floor(r / uSurfDim.y), y = r - b * uSurfDim.y;
          return texture2D(uSurf, vec2((b * uSurfDim.x + clamp(su.y, 0.5, uSurfDim.x - 0.5)) / (uSurfDim.x * uSurfDim.z), y / uSurfDim.y));
        }`)
        .replace('#include <roughnessmap_fragment>', `
        float sRough = 1.0;
        { vec4 sw = surfAt(vSu);
          float nn = sfn(vSW.xz * 0.9) * 0.6 + sfn(vSW.xz * 3.7) * 0.4 - 0.5;
          float wg = smoothstep(0.38, 0.62, sw.r + nn * 0.35), wa = smoothstep(0.4, 0.6, sw.g + nn * 0.12), wp = smoothstep(0.42, 0.58, sw.b) * wa;
          vec3 grav = vec3(0.74, 0.66, 0.52) * clamp(texture2D(uSGr, vSW.xz * 0.45).rgb / vec3(0.425, 0.402, 0.349), 0.4, 1.8);
          float al = clamp(dot(texture2D(uSAs, vSW.xz * 0.18).rgb, vec3(0.33)) / 0.014, 0.5, 1.6);
          vec3 asph = vec3(0.3, 0.3, 0.31) * al;
          float h = sw.a;
          vec3 pc = h < 0.33 ? mix(vec3(0.6, 0.07, 0.06), vec3(0.6, 0.6, 0.58), h / 0.33) : h < 0.67 ? mix(vec3(0.6, 0.6, 0.58), vec3(0.07, 0.2, 0.52), (h - 0.33) / 0.34) : mix(vec3(0.07, 0.2, 0.52), vec3(0.1, 0.4, 0.2), (h - 0.67) / 0.33);
          diffuseColor.rgb = mix(diffuseColor.rgb, grav, wg);
          diffuseColor.rgb = mix(diffuseColor.rgb, asph, wa * (1.0 - wg));
          diffuseColor.rgb = mix(diffuseColor.rgb, pc * (0.8 + 0.2 * al), wp * (1.0 - wg));
          sRough = mix(1.0, 0.8, wa); }
        #include <roughnessmap_fragment>
        roughnessFactor *= sRough;`);
    };
    const key = grassMat.customProgramCacheKey ? grassMat.customProgramCacheKey() : '';
    m.customProgramCacheKey = () => 'surf' + key;
    return (this._surfMat = m);
  }

  // fascia laterale: erba (o ghiaia) dal bordo pista al muro
  sideRibbon(side, grassMat, gravMat) {
    const S = this.samples, n = this.count;
    const grp = new THREE.Group();
    const surf = !!this.surfTex;
    const build = (isGravel) => {
      const pos = [], uv = [], idx = [], su = [];
      let suOff = 0, suPrev = -1;
      let prev = -1;
      for (let ii = 0; ii <= n; ii++) {
        const i = ii % n, s = S[i];
        const gravel = side > 0 ? s.gravelL : s.gravelR;
        const wall = isGravel ? (side > 0 ? s.wallL : s.wallR) : (side > 0 ? s.wallLVis ?? s.wallL : s.wallRVis ?? s.wallR);
        const kerb = side > 0 ? s.kerbL : s.kerbR;
        const hS = (side > 0 ? s.hwL : s.hwR) ?? s.hw;
        const edge = hS + (kerb ? K : 0.6);
        const gStart = hS + K + 4;
        let d0, d1;
        if (isGravel) { if (!gravel || surf) { prev = -1; continue; } d0 = gStart; d1 = wall; }
        else { d0 = edge; d1 = gravel && !surf ? gStart : wall; }
        // all'interno delle curve la fascia non può superare il centro della curva (si ripiegherebbe)
        if (surf && s.curv * side < 0) d1 = Math.max(d0 + 0.3, Math.min(d1, 0.8 / Math.max(1e-4, Math.abs(s.curv))));
        const steps = surf ? 14 : 4;
        if (surf) { if (s.su + suOff < suPrev - this.surfRows / 2) suOff += this.surfRows; suPrev = s.su + suOff; }
        const row = pos.length / 3 / (steps + 1);
        for (let k = 0; k <= steps; k++) {
          const d = d0 + (d1 - d0) * k / steps;
          const h = -Math.min(0.08, (d - edge) * 0.03) - (isGravel ? 0.04 : 0);
          pos.push(s.x + s.nx * d * side, s.y + h + 0.02 + bankAt(s, d * side), s.z + s.nz * d * side);
          uv.push(d / 6, s.s / 6);
          if (surf) su.push(s.su + suOff + 0.5, (d * side + this.surfInfo.w) / this.surfInfo.res + 0.5);
        }
        if (prev >= 0) for (let k = 0; k < steps; k++) {
          const a = prev * (steps + 1) + k, b = a + 1, c = row * (steps + 1) + k, e = c + 1;
          if (side > 0) idx.push(a, c, b, b, c, e); else idx.push(a, b, c, b, e, c);
        }
        prev = row;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      if (surf && !isGravel) geo.setAttribute('aSu', new THREE.Float32BufferAttribute(su, 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, isGravel ? gravMat : surf ? this.surfMaterial(grassMat) : grassMat);
      m.receiveShadow = true;
      return m;
    };
    grp.add(build(false));
    grp.add(build(true));
    return grp;
  }

  walls(side, aniso) {
    const S = this.samples, n = this.count;
    const grp = new THREE.Group();
    const barrierT = tex.barrier(); barrierT.anisotropy = aniso;
    const tyreT = tex.tyreWall(); tyreT.anisotropy = aniso;
    const fenceT = this.quality !== 'low' && !TRACK.model ? tex.fineFence() : tex.fence(); fenceT.anisotropy = aniso;
    // sub: suddivisioni tra due campioni, hr: righe in altezza (le barriere morbide ne hanno tante per potersi ammaccare)
    // davanti ai box niente muro né rete sul lato dei garage: la corsia dà direttamente sulle piazzole
    const L = this.length;
    const boxOpen = s => {
      if (!PIT || TRACK.model || side !== PIT.side || PIT.boxFrom == null) return false;
      const ss = s.s > L / 2 ? s.s - L : s.s;
      return ss > PIT.boxFrom - 4.5 * PIT.boxGap && ss < PIT.boxFrom + 22.5 * PIT.boxGap;
    };
    const make = (h0, h1, mat, vs, mask, extrude = 0, pitWall = false, flip = 1, sub = 1, hr = 1) => {
      const pos = [], uv = [], idx = [];
      let prev = -1, last = null;
      const W = hr + 1;
      const put = (x, y, z, ss) => {
        const row = pos.length / (3 * W);
        for (let r = 0; r <= hr; r++) { const t = r / hr; pos.push(x, y + h0 + (h1 - h0) * t, z); uv.push(flip * ss / vs, t); }
        if (prev >= 0) for (let r = 0; r < hr; r++) {
          const a = prev * W + r, b = a + 1, c = row * W + r, d = c + 1;
          if (side > 0) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
        }
        prev = row;
      };
      for (let ii = 0; ii <= n; ii++) {
        const i = ii % n, s = S[i];
        if ((mask && !mask(s)) || (!pitWall && (side > 0 ? s.openL : s.openR)) || (!pitWall && boxOpen(s))) { prev = -1; last = null; continue; }
        const w = (pitWall ? (side > 0 ? s.wallL : s.wallR) : (side > 0 ? s.wallLVis ?? s.wallL : s.wallRVis ?? s.wallR)) + extrude;
        const x = s.x + s.nx * w * side, z = s.z + s.nz * w * side;
        // ss: distanza continua anche a cavallo del traguardo
        const ss = ii === n ? s.s + this.length : s.s;
        const sy = s.y + bankAt(s, side * 99);
        if (last && sub > 1) for (let k = 1; k < sub; k++) { const t = k / sub; put(last[0] + (x - last[0]) * t, last[1] + (sy - last[1]) * t, last[2] + (z - last[2]) * t, last[3] + (ss - last[3]) * t); }
        put(x, sy, z, ss);
        last = [x, sy, z, ss];
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, mat);
      m.receiveShadow = true;
      return m;
    };
    const isTyre = s => (side > 0 ? s.gravelL || s.escL : s.gravelR || s.escR);
    const shared = s => (side > 0 ? s.sharedL : s.sharedR);
    const barrierMat = TRACK.armco ? armcoMat() : new THREE.MeshStandardMaterial({ map: this.street ? tex.bakuWall() : barrierT, roughness: this.street ? 0.9 : 0.7, side: THREE.DoubleSide });
    const tyreMat = new THREE.MeshStandardMaterial({ map: this.street ? tecPro() : tyreT, roughness: this.street ? 0.55 : 0.9, side: THREE.DoubleSide });
    // barriere morbide: si ammaccano dove le colpisci (e restano così); anche le copie del modello 3D
    const dentPatch = (mat, inst = false) => {
      mat.onBeforeCompile = sh => {
        sh.uniforms.uDentA = DENTS.a; sh.uniforms.uDentD = DENTS.d;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform vec4 uDentA[12]; uniform vec4 uDentD[12]; varying float vDent;')
          .replace('#include <begin_vertex>', `#include <begin_vertex>
            vDent = 0.0;
            { ${inst ? 'mat4 IM = instanceMatrix; vec3 wp = (modelMatrix * IM * vec4(transformed, 1.0)).xyz; mat3 IR = transpose(mat3(IM));' : 'vec3 wp = (modelMatrix * vec4(transformed, 1.0)).xyz;'}
              for (int k = 0; k < 12; k++) {
                vec4 A = uDentA[k];
                if (A.z <= 0.0) continue;
                vec2 dd = wp.xz - A.xy;
                float f = exp(-dot(dd, dd) / (A.w * A.w));
                // più ammaccata all'altezza dell'urto, quasi ferma alla base
                float ry = wp.y - uDentD[k].z;
                float hy = smoothstep(-1.4, 0.1, ry) * (1.0 - 0.35 * smoothstep(0.4, 1.1, ry));
                vec2 push = uDentD[k].xy * A.z * f * hy;
                // blocchi schiacciati e spostati: pieghe irregolari
                push += uDentD[k].xy * A.z * f * hy * 0.35 * sin(wp.x * 3.1 + wp.z * 2.7);
                vec3 dw = vec3(push.x, -A.z * f * 0.12 * hy, push.y);
                transformed += ${inst ? 'IR * dw' : 'dw'};
                vDent = max(vDent, A.z * f * hy);
              } }`);
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vDent;')
          .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= 1.0 - min(0.5, vDent * 0.8);');
      };
      mat.customProgramCacheKey = () => 'dent' + inst;
      return mat;
    };
    dentPatch(tyreMat);
    const hiQ = this.hq;
    // muri in cemento veri: grana, rilievo e sporco (anche sotto gli sponsor)
    if (hiQ && !TRACK.armco) triplanar(barrierMat, 'concrete', { scale: 2, strength: 0.55, normal: 0.8 });
    if (this.street || TRACK.autoSponsors) {
      // muri rivestiti con gli sponsor (pannelli da 6 m), leggibili dalla pista;
      // lo spartitraffico tra due carreggiate resta bianco (si vede da entrambi i lati)
      const median = s => (side > 0 ? s.clearL : s.clearR) < 2 * s.hw + 8;
      const keys = new Set(S.map(q => sponsorAt(q.s, side)).filter(Boolean));
      for (const key of keys) {
        const spT = tex.sponsorWall(key); spT.anisotropy = aniso;
        const spMat = new THREE.MeshStandardMaterial({ map: spT, roughness: 0.6, side: THREE.DoubleSide });
        if (hiQ) triplanar(spMat, 'concrete', { scale: 2, strength: 0.25, normal: 0.5 });
        grp.add(make(-1.5, 1.05, spMat, 6, s => sponsorAt(s.s, side) === key && !isTyre(s) && !shared(s) && !median(s), 0, false, side > 0 ? 1 : -1));
      }
      grp.add(make(-1.5, 1.05, barrierMat, 4, s => !sponsorAt(s.s, side) && !isTyre(s) && !shared(s) && !median(s)));
      grp.add(make(-1.5, 1.05, barrierMat, 4, s => !isTyre(s) && !shared(s) && median(s)));
    } else if (TRACK.armco) grp.add(make(-0.3, 0.78, barrierMat, 4, s => !isTyre(s) && !shared(s)));     // guard-rail a doppia lama
    else grp.add(make(-1.5, 1.05, barrierMat, 4, s => !isTyre(s) && !shared(s)));
    const tyreRibbon = () => grp.add(make(-1.5, 1.1, tyreMat, 2.2, s => isTyre(s) && !shared(s), 0, false, 1, 4, 8));
    const fine = this.quality !== 'low' && !TRACK.model;
    // rete fine: semitrasparente (da lontano diventa un velo grigio, come quella vera)
    const fenceMat = new THREE.MeshStandardMaterial({ map: fenceT, transparent: true, alphaTest: fine ? 0.02 : 0.25, depthWrite: !fine, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.3 });
    // rete vera (modello 3D: pali, staffe e maglia) a pannelli che seguono la linea del muro; con la
    // grafica bassa resta la rete dipinta
    const fenceModel = fine && hasProp('fence');
    // copie di un modello lungo la linea del muro: pezzi da ~step m (unit = lunghezza del modello lungo x;
    // axisZ: modello lungo z), base sopra la quota, sy scala in altezza
    const panels = (prop, unit, step, mask, extrude, base, sy, pitWall = false, o = {}) => {
      const M = [], q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
      let run = [];
      const flushRun = () => {
        if (run.length > 1) {
          // pannelli da ~7 m lungo la linea (l'ultimo si allunga o si accorcia per finire giusto)
          const cum = [0]; for (let k = 1; k < run.length; k++) cum.push(cum[k - 1] + Math.hypot(run[k][0] - run[k - 1][0], run[k][2] - run[k - 1][2]));
          const L = cum[cum.length - 1], np = Math.max(1, Math.round(L / step)), at = d => { let k = 1; while (k < cum.length - 1 && cum[k] < d) k++; const t = (d - cum[k - 1]) / ((cum[k] - cum[k - 1]) || 1), a = run[k - 1], b = run[k]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };
          for (let k = 0; k < np; k++) {
            const A = at(L * k / np), B = at(L * (k + 1) / np), len = Math.hypot(B[0] - A[0], B[2] - A[2]);
            if (len < 0.5) continue;
            q.setFromAxisAngle(up, -Math.atan2(B[2] - A[2], B[0] - A[0]) + (o.axisZ ? Math.PI / 2 : 0));
            M.push(new THREE.Matrix4().compose(new THREE.Vector3((A[0] + B[0]) / 2, Math.min(A[1], B[1]) + base, (A[2] + B[2]) / 2), q, o.axisZ ? new THREE.Vector3(1, sy, len / unit) : new THREE.Vector3(len / unit, sy, 1)));
          }
        }
        run = [];
      };
      for (let ii = 0; ii <= n; ii++) {
        const s = S[ii % n];
        if ((mask && !mask(s)) || (!pitWall && (side > 0 ? s.openL : s.openR)) || (!pitWall && boxOpen(s))) { flushRun(); continue; }
        const w = (pitWall ? (side > 0 ? s.wallL : s.wallR) : (side > 0 ? s.wallLVis ?? s.wallL : s.wallRVis ?? s.wallR)) + extrude;
        run.push([s.x + s.nx * w * side, s.y + bankAt(s, side * 99), s.z + s.nz * w * side]);
      }
      flushRun();
      return propInstances(prop, M, { chunk: 16, patch: o.patch });
    };
    const fencePanels = (mask, extrude, base, sy, pitWall = false) => panels('fence', 14.24, 7, mask, extrude, base, sy, pitWall);
    // barriere di gomme vere (modello 3D, con il nastro rosso davanti) o TecPro in città; dietro la linea
    // del muro (la fisica urta lì), si ammaccano come le altre
    const tyreProp = this.street ? 'tecpro' : 'tyres';
    if (fine && hasProp(tyreProp)) grp.add(panels(tyreProp, this.street ? 2.76 : 5.01, this.street ? 2.7 : 5, s => isTyre(s) && !shared(s), this.street ? 0.3 : 0.9, -0.02, 1, false, { axisZ: this.street, patch: m => dentPatch(m, true) }));
    else tyreRibbon();
    if (!TRACK.armco && fenceModel) grp.add(fencePanels(s => !shared(s), 0.6, 1.05, 0.58));
    else if (!TRACK.armco) grp.add(make(1.05, 4.2, fenceMat, 3, s => !shared(s), 0.6));
    else if (!this.highway) grp.add(make(0.78, 3.2, fenceMat, 3, s => !shared(s) && Math.floor(s.s / 250) % 3 === 0, 0.6));      // reti solo nei punti per il pubblico (non in autostrada)
    // muretto box tra pista e corsia box (dal lato dei box)
    if (side === (TRACK.pit.side || -1)) {
      const pwT = TRACK.pitWallBrand ? tex.sponsorWall(TRACK.pitWallBrand) : null;
      const pitWallMat = pwT ? new THREE.MeshStandardMaterial({ map: pwT, roughness: 0.6, side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ color: 0xe8e8e8, roughness: 0.8, side: THREE.DoubleSide });
      grp.add(make(-1.5, 1.0, pitWallMat, pwT ? 6 : 4, s => s.pitWall, 0, true));
      if (fenceModel) grp.add(fencePanels(s => s.pitWall, 0, 1.0, 0.3, true));
      else grp.add(make(1.0, 2.6, fenceMat, 3, s => s.pitWall, 0, true));
    }
    return grp;
  }

  decorations(aniso) {
    const S = this.samples, n = this.count;
    const g = this.group;
    // Linea del traguardo
    // (Indianapolis: lo "Yard of Bricks", la striscia di mattoni larga un metro rimasta dalla pista del 1909)
    const bricks = TRACK.id === 'indianapolis';
    const chk = bricks ? brickTex(S[0].hw * 2) : tex.checker(); chk.anisotropy = aniso;
    const s0 = S[0];
    const line = new THREE.Mesh(new THREE.PlaneGeometry(bricks ? 0.92 : 2.4, s0.hw * 2), new THREE.MeshStandardMaterial({ map: chk, roughness: bricks ? 0.85 : 0.7 }));
    line.rotation.x = -Math.PI / 2;
    line.rotation.z = Math.atan2(-s0.tz, s0.tx);
    line.position.set(s0.x, s0.y + 0.035, s0.z);
    line.receiveShadow = true;
    g.add(line);

    // Piazzole della griglia
    const white = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.7 });
    for (let k = 0; k < 10; k++) {
      const back = 10 + k * 8;
      const i = (n - Math.round(back / this.step)) % n;
      const s = S[i];
      const lat = (k % 2 === 0 ? 1 : -1) * 3.4;
      const grp = new THREE.Group();
      const bar = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 2.6), white);
      bar.rotation.x = -Math.PI / 2; grp.add(bar);
      for (const off of [-1.2, 1.2]) {
        const leg = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.25), white);
        leg.rotation.x = -Math.PI / 2; leg.position.set(-0.55, 0, off); grp.add(leg);
      }
      grp.position.set(s.x + s.nx * lat, s.y + 0.03, s.z + s.nz * lat);
      grp.rotation.y = -Math.atan2(s.tz, s.tx);
      grp.traverse(o => { o.receiveShadow = true; });
      g.add(grp);
    }

    // Scritte "SECTOR" sull'asfalto
    [1, 2, 3].forEach((num, k) => {
      const i = (this.sectorIdx[k] + 8) % n, s = S[i];
      const t = tex.text(`SECTOR ${num}`, '#e0322d', 512, 96, 'bold 70px "Titillium Web", Arial, sans-serif');
      t.anisotropy = aniso;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.7), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.7, depthWrite: false }));
      m.rotation.order = 'YXZ';
      m.rotation.y = -Math.atan2(s.tz, s.tx) + Math.PI / 2;
      m.rotation.x = -Math.PI / 2;
      m.position.set(s.x, s.y + 0.035, s.z);
      m.receiveShadow = true;
      g.add(m);
    });

    // Cartelli di frenata 300/200/100 prima delle curve lente
    const boardMat = {};
    for (let i = 0; i < n; i++) {
      const a = Math.abs(S[i].curv), prevA = Math.abs(S[(i - 1 + n) % n].curv);
      if (a > 0.012 && prevA <= 0.012) {
        // controlla che ci sia un rettilineo prima
        let straight = true;
        for (let j = 60; j < 160; j++) if (Math.abs(S[(i - j + n) % n].curv) > 0.006) { straight = false; break; }
        if (!straight) continue;
        const outer = S[i].curv > 0 ? 1 : -1; // curva a destra: cartelli a sinistra
        for (const dist of [100, 200, 300]) {
          const j = (i - Math.round((dist - 40) / this.step) + n) % n, s = S[j];
          if (!boardMat[dist]) boardMat[dist] = new THREE.MeshStandardMaterial({ map: tex.text(String(dist), '#111', 128, 128, 'bold 64px Arial', '#fff'), roughness: 0.6 });
          const b = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.9, 0.9), boardMat[dist]);
          const d = (s.hw + 3.2) * outer;
          if (Math.abs(d) > (outer > 0 ? s.wallL : s.wallR) - 0.4) continue;   // in città non c'è spazio
          b.position.set(s.x + s.nx * d, s.y + 0.9, s.z + s.nz * d);
          b.rotation.y = -Math.atan2(s.tz, s.tx);
          b.castShadow = true;
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.5), white);
          pole.position.set(0, -0.6, 0); b.add(pole);
          g.add(b);
        }
      }
    }
    // cartelli col nome della curva, all'esterno, poco prima dell'ingresso (fondo scuro, scritta bianca)
    for (const C of SHOW_CORNER_BOARDS ? this.cornerNames : []) {
      const i = (Math.round((C.s - 70) / this.step) + n) % n, s = S[i];
      let cs = 0; for (let j = 0; j < 40; j++) cs += S[(i + 10 + j) % n].curv;
      const outer = cs > 0 ? 1 : -1;
      const wall = outer > 0 ? s.wallL : s.wallR, d = Math.min(wall - 1.2, s.hw + 9) * outer;
      if (Math.abs(d) < s.hw + 3) continue;
      const mat = new THREE.MeshStandardMaterial({ map: tex.text(C.name.toUpperCase(), '#ffffff', 1024, 160, 'bold 104px "Titillium Web", Arial, sans-serif', '#16171b'), roughness: 0.55, side: THREE.DoubleSide });
      const b = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 1.12), mat);
      b.position.set(s.x + s.nx * d, s.y + 2.3, s.z + s.nz * d);
      b.rotation.y = Math.atan2(-s.tx, -s.tz) - outer * 0.35;      // guarda chi arriva, un po' girato verso la pista
      for (const px of [-3.1, 3.1]) { const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.3), white); pole.position.set(px, -1.2, -0.03); b.add(pole); }
      b.castShadow = true;
      g.add(b);
    }
  }
}

// cartelli col nome delle curve: spenti (il giocatore li preferisce senza); la scritta a schermo è in main.js (cornerTick, non chiamata)
const SHOW_CORNER_BOARDS = false;

// barriere TecPro (blocchi di schiuma nelle vie di fuga dei circuiti cittadini): blocchi rossi e bianchi con cinghie
function tecPro() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  for (let i = 0; i < 4; i++) {
    const x = i * 64;
    const grd = g.createLinearGradient(0, 0, 0, 128);
    const red = i % 2 === 0;
    grd.addColorStop(0, red ? '#d11f26' : '#f2f2f0'); grd.addColorStop(1, red ? '#a3161b' : '#cfcfcc');
    g.fillStyle = grd; g.fillRect(x, 0, 64, 128);
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x, 0, 2, 128); g.fillRect(x + 62, 0, 2, 128);
    g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(x + 3, 4, 58, 6);
    // cinghie orizzontali
    g.fillStyle = '#222'; g.fillRect(x, 30, 64, 7); g.fillRect(x, 92, 64, 7);
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x, 120, 64, 8);
  }
  g.fillStyle = 'rgba(255,255,255,0.9)'; g.font = 'bold 22px Arial'; g.textAlign = 'center';
  g.fillText('TECPRO', 32, 72); g.fillStyle = 'rgba(200,20,30,0.9)'; g.fillText('TECPRO', 96, 72);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// mattoni del traguardo di Indianapolis: file sfalsate, rossi scuri un po' diversi tra loro, malta chiara consumata
function brickTex(width) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 1024;
  const g = c.getContext('2d');
  g.fillStyle = '#8f8a80'; g.fillRect(0, 0, c.width, c.height);
  const rows = Math.round(width / 0.11), bh = c.height / rows, bw = c.width / 4;
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let r = 0; r < rows; r++) for (let k = -1; k < 5; k++) {
    const x = k * bw + (r % 2 ? bw / 2 : 0), y = r * bh;
    const l = 0.75 + rnd() * 0.3;
    g.fillStyle = `rgb(${Math.round(150 * l)},${Math.round(62 * l)},${Math.round(44 * l)})`;
    g.fillRect(x + 1.5, y + 1.5, bw - 3, bh - 3);
    g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(x + 1.5, y + bh - 4, bw - 3, 2.5);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
