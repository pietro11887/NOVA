import * as THREE from 'three';

// Texture procedurali (usate quando non ci sono quelle di Poly Haven, e per cordoli, righe, cartelloni).

let seed = 1337;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

function makeNoise(size: number, cellsList: number[], amps: number[]) {
  const out = new Float32Array(size * size);
  cellsList.forEach((cells, o) => {
    const g = new Float32Array((cells + 1) * (cells + 1));
    for (let i = 0; i < g.length; i++) g[i] = rnd();
    const at = (x: number, y: number) => g[(y % cells) * (cells + 1) + (x % cells)];
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const u = (x / size) * cells, v = (y / size) * cells;
      const xi = Math.floor(u), yi = Math.floor(v);
      let fu = u - xi, fv = v - yi;
      fu = fu * fu * (3 - 2 * fu); fv = fv * fv * (3 - 2 * fv);
      const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
      out[y * size + x] += amps[o] * ((a * (1 - fu) + b * fu) * (1 - fv) + (c * (1 - fu) + d * fu) * fv);
    }
  });
  return out;
}

function canvas(size: number, h = size) {
  const c = document.createElement('canvas');
  c.width = size; c.height = h;
  return c;
}

function toTexture(c: HTMLCanvasElement, srgb: boolean, repeat = true) {
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

function normalFromHeight(h: Float32Array, size: number, strength: number) {
  const c = canvas(size), ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const H = (x: number, y: number) => h[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * strength;
    const dy = (H(x, y + 1) - H(x, y - 1)) * strength;
    const l = Math.hypot(dx, dy, 1);
    const i = (y * size + x) * 4;
    img.data[i] = ((-dx / l) * 0.5 + 0.5) * 255;
    img.data[i + 1] = ((dy / l) * 0.5 + 0.5) * 255;
    img.data[i + 2] = (1 / l) * 255;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return toTexture(c, false);
}

export interface PBRSet { map: THREE.Texture; normalMap: THREE.Texture; roughnessMap: THREE.Texture }

const cache = new Map<string, unknown>();
function cached<T>(k: string, f: () => T): T {
  if (!cache.has(k)) cache.set(k, f());
  return cache.get(k) as T;
}

/** Asfalto: grana fine, aggregati chiari, macchie; roughness variabile; normal map dalla grana */
export const asphalt = () => cached('asphalt', (): PBRSet => {
  const S = 512;
  seed = 77;
  const large = makeNoise(S, [4, 8], [0.6, 0.4]);
  const fine = new Float32Array(S * S);
  for (let i = 0; i < fine.length; i++) fine[i] = rnd();
  const c = canvas(S), ctx = c.getContext('2d')!, img = ctx.createImageData(S, S);
  const r = canvas(S), rctx = r.getContext('2d')!, rimg = rctx.createImageData(S, S);
  const h = new Float32Array(S * S);
  for (let i = 0; i < S * S; i++) {
    const f = fine[i];
    const stone = f > 0.93 ? (f - 0.93) * 6 : 0;          // aggregati chiari
    const pit = f < 0.05 ? -0.35 : 0;                     // porosità scure
    let v = 0.29 + (large[i] - 0.5) * 0.06 + (f - 0.5) * 0.08 + stone * 0.45 + pit * 0.3;
    v = Math.max(0.05, Math.min(0.85, v));
    const g = v * 255;
    img.data[i * 4] = g * 0.98; img.data[i * 4 + 1] = g; img.data[i * 4 + 2] = g * 1.03; img.data[i * 4 + 3] = 255;
    const rough = 0.82 - stone * 0.25 + (large[i] - 0.5) * 0.15 + pit * -0.1;
    rimg.data[i * 4 + 1] = Math.max(0, Math.min(1, rough)) * 255;
    rimg.data[i * 4] = rimg.data[i * 4 + 2] = 0; rimg.data[i * 4 + 3] = 255;
    h[i] = f * 0.6 + stone + pit;
  }
  ctx.putImageData(img, 0, 0); rctx.putImageData(rimg, 0, 0);
  return { map: toTexture(c, true), normalMap: normalFromHeight(h, S, 1.6), roughnessMap: toTexture(r, false) };
});

export const grass = () => cached('grass', (): PBRSet => {
  const S = 512;
  seed = 4242;
  const n = makeNoise(S, [3, 9, 32], [0.5, 0.3, 0.2]);
  const c = canvas(S), ctx = c.getContext('2d')!, img = ctx.createImageData(S, S);
  const h = new Float32Array(S * S);
  for (let i = 0; i < S * S; i++) {
    const f = rnd();
    const v = n[i];
    img.data[i * 4] = 52 + v * 40 + f * 18;
    img.data[i * 4 + 1] = 92 + v * 55 + f * 26;
    img.data[i * 4 + 2] = 30 + v * 18 + f * 10;
    img.data[i * 4 + 3] = 255;
    h[i] = f * 0.7 + v;
  }
  ctx.putImageData(img, 0, 0);
  const r = canvas(4), rc = r.getContext('2d')!; rc.fillStyle = 'rgb(0,240,0)'; rc.fillRect(0, 0, 4, 4);
  return { map: toTexture(c, true), normalMap: normalFromHeight(h, S, 2.2), roughnessMap: toTexture(r, false) };
});

export const gravel = () => cached('gravel', (): PBRSet => {
  const S = 512;
  seed = 999;
  const c = canvas(S), ctx = c.getContext('2d')!;
  ctx.fillStyle = '#b8a888'; ctx.fillRect(0, 0, S, S);
  const h = new Float32Array(S * S);
  for (let k = 0; k < 9000; k++) {
    const x = rnd() * S, y = rnd() * S, rr = 1 + rnd() * 3.2;
    const l = 150 + rnd() * 80;
    ctx.fillStyle = `rgb(${l},${l * 0.93},${l * 0.8})`;
    ctx.beginPath(); ctx.ellipse(x, y, rr, rr * (0.6 + rnd() * 0.4), rnd() * 3, 0, Math.PI * 2); ctx.fill();
    for (let yy = -rr; yy <= rr; yy++) for (let xx = -rr; xx <= rr; xx++) {
      const px = Math.floor(x + xx + S) % S, py = Math.floor(y + yy + S) % S;
      h[py * S + px] = Math.max(h[py * S + px], 1 - Math.hypot(xx, yy) / rr);
    }
  }
  const r = canvas(4), rc = r.getContext('2d')!; rc.fillStyle = 'rgb(0,235,0)'; rc.fillRect(0, 0, 4, 4);
  return { map: toTexture(c, true), normalMap: normalFromHeight(h, S, 3), roughnessMap: toTexture(r, false) };
});

/** cordolo: strisce rosse/bianche lungo v, gradini in rilievo nella normal map */
export const kerb = () => cached('kerb', () => {
  const W = 64, H = 256;
  const c = canvas(W, H), ctx = c.getContext('2d')!;
  ctx.fillStyle = '#d51f26'; ctx.fillRect(0, 0, W, H / 2);
  ctx.fillStyle = '#f2f2f2'; ctx.fillRect(0, H / 2, W, H / 2);
  // sporco e gomma
  seed = 5;
  for (let i = 0; i < 400; i++) {
    ctx.fillStyle = `rgba(20,20,20,${rnd() * 0.12})`;
    ctx.fillRect(rnd() * W, rnd() * H, 2 + rnd() * 6, 1 + rnd() * 3);
  }
  const map = toTexture(c, true);
  const hh = new Float32Array(H * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < H; x++) hh[y * H + x] = Math.abs(((y % 32) / 32) - 0.5) < 0.42 ? 1 : 0;
  return { map, normalMap: normalFromHeight(hh, H, 1.2) };
});

export const concrete = () => cached('concrete', (): PBRSet => {
  const S = 256;
  seed = 31;
  const n = makeNoise(S, [6, 24], [0.6, 0.4]);
  const c = canvas(S), ctx = c.getContext('2d')!, img = ctx.createImageData(S, S);
  for (let i = 0; i < S * S; i++) {
    const v = 175 + (n[i] - 0.5) * 40 + (rnd() - 0.5) * 18;
    img.data[i * 4] = v; img.data[i * 4 + 1] = v; img.data[i * 4 + 2] = v * 0.98; img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const r = canvas(4), rc = r.getContext('2d')!; rc.fillStyle = 'rgb(0,225,0)'; rc.fillRect(0, 0, 4, 4);
  return { map: toTexture(c, true), normalMap: normalFromHeight(n, S, 2), roughnessMap: toTexture(r, false) };
});

/** testo/logo su pannello (cartelloni, numeri di gara, sponsor) */
export function labelTexture(text: string, opts: { bg?: string; fg?: string; w?: number; h?: number; font?: string; italic?: boolean; stripe?: string } = {}) {
  const w = opts.w ?? 1024, h = opts.h ?? 256;
  const c = canvas(w, h), ctx = c.getContext('2d')!;
  ctx.fillStyle = opts.bg ?? '#111'; ctx.fillRect(0, 0, w, h);
  if (opts.stripe) { ctx.fillStyle = opts.stripe; ctx.fillRect(0, h * 0.86, w, h * 0.14); }
  ctx.fillStyle = opts.fg ?? '#fff';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  let size = h * 0.62;
  const font = (s: number) => `${opts.italic ? 'italic ' : ''}900 ${s}px ${opts.font ?? '"Titillium Web", "Arial Black", Arial, sans-serif'}`;
  ctx.font = font(size);
  while (ctx.measureText(text).width > w * 0.9 && size > 8) { size -= 4; ctx.font = font(size); }
  ctx.fillText(text, w / 2, h / 2 + (opts.stripe ? -h * 0.05 : 0));
  return toTexture(c, true, false);
}

export function smokeSprite() {
  return cached('smoke', () => {
    const S = 128, c = canvas(S), ctx = c.getContext('2d')!;
    seed = 3;
    for (let i = 0; i < 26; i++) {
      const x = S / 2 + (rnd() - 0.5) * S * 0.35, y = S / 2 + (rnd() - 0.5) * S * 0.35, r = S * (0.18 + rnd() * 0.18);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(255,255,255,0.16)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
    }
    return toTexture(c, true, false);
  });
}

export function sparkSprite() {
  return cached('spark', () => {
    const S = 64, c = canvas(S), ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    g.addColorStop(0, 'rgba(255,255,240,1)'); g.addColorStop(0.25, 'rgba(255,200,90,0.9)'); g.addColorStop(1, 'rgba(255,120,20,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
    return toTexture(c, true, false);
  });
}

/** fianco gomma Pirelli: anello colorato della mescola con scritte */
export function tyreSidewall(compound: string) {
  return cached('tyre' + compound, () => {
    const S = 256, c = canvas(S), ctx = c.getContext('2d')!;
    ctx.fillStyle = '#161616'; ctx.fillRect(0, 0, S, S);
    ctx.strokeStyle = compound; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.arc(S / 2, S / 2, S * 0.4, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#e8e8e8'; ctx.font = 'bold 15px Arial'; ctx.textAlign = 'center';
    for (const a of [0, Math.PI]) {
      ctx.save(); ctx.translate(S / 2, S / 2); ctx.rotate(a);
      ctx.fillText('PIRELLI', 0, -S * 0.445 + 5);
      ctx.fillStyle = compound; ctx.fillText('P ZERO', 0, S * 0.465);
      ctx.restore();
    }
    return toTexture(c, true, false);
  });
}

/** carica una texture se esiste (es. da Poly Haven), altrimenti null */
export async function tryLoadTexture(url: string, srgb: boolean): Promise<THREE.Texture | null> {
  try {
    const t = await new THREE.TextureLoader().loadAsync(url);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 8;
    return t;
  } catch { return null; }
}
