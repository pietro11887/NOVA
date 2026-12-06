import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { fetchRetry } from './env.mjs';

const API = 'https://api.polyhaven.com';

async function save(url, file) {
  const r = await fetchRetry(url);
  if (!r.ok) throw new Error(`HTTP ${r.status} ${url}`);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, Buffer.from(await r.arrayBuffer()));
}

export async function assetInfo(id) {
  const r = await fetchRetry(`${API}/info/${id}`);
  const d = await r.json();
  return { name: d.name, authors: Object.keys(d.authors || {}).join(', '), url: `https://polyhaven.com/a/${id}` };
}

export async function hdri(id, res, outDir) {
  const files = await (await fetchRetry(`${API}/files/${id}`)).json();
  const f = files.hdri[res].hdr;
  const out = `${outDir}/${id}_${res}.hdr`;
  await save(f.url, out);
  return out;
}

/** texture PBR: colore, normal (OpenGL), roughness, in JPG */
export async function texture(id, res, outDir) {
  const files = await (await fetchRetry(`${API}/files/${id}`)).json();
  const out = {};
  const pick = { map: 'Diffuse', normal: 'nor_gl', rough: 'Rough' };
  for (const [k, key] of Object.entries(pick)) {
    const e = files[key]?.[res]?.jpg ?? files[key]?.[res]?.png;
    if (!e) continue;
    const ext = e.url.split('.').pop();
    const file = `${outDir}/${id}_${k}.${ext}`;
    await save(e.url, file);
    out[k] = file;
  }
  return out;
}

/**
 * Direzione del sole in un HDRI equirettangolare (pixel più luminoso). Decodifica RGBE (Radiance) in RLE.
 * Restituisce [x, y, z] nel sistema di three.js (EquirectangularReflectionMapping).
 */
export function hdrSunDirection(buf) {
  let p = 0;
  const line = () => { let s = ''; while (buf[p] !== 10) s += String.fromCharCode(buf[p++]); p++; return s; };
  let l;
  while ((l = line()) !== '') { /* intestazione */ }
  const dims = line().split(' ');
  const H = +dims[1], W = +dims[3];
  let best = -1, bx = 0, by = 0;
  const scan = new Uint8Array(W * 4);
  for (let y = 0; y < H; y++) {
    if (buf[p] === 2 && buf[p + 1] === 2) {
      p += 4;
      for (let c = 0; c < 4; c++) {
        let x = 0;
        while (x < W) {
          let n = buf[p++];
          if (n > 128) { n -= 128; const v = buf[p++]; for (let k = 0; k < n; k++) scan[(x++) * 4 + c] = v; }
          else for (let k = 0; k < n; k++) scan[(x++) * 4 + c] = buf[p++];
        }
      }
    } else { for (let x = 0; x < W * 4; x++) scan[x] = buf[p++]; }
    for (let x = 0; x < W; x++) {
      const e = scan[x * 4 + 3];
      if (!e) continue;
      const f = Math.pow(2, e - 136);
      const lum = (scan[x * 4] * 0.27 + scan[x * 4 + 1] * 0.67 + scan[x * 4 + 2] * 0.06) * f;
      if (lum > best) { best = lum; bx = x; by = y; }
    }
  }
  // three.js: u = atan2(dir.z, dir.x) / 2π + 0.5 ; v = asin(dir.y) / π + 0.5 (v = 1 in alto)
  const u = (bx + 0.5) / W, v = 1 - (by + 0.5) / H;
  const phi = (u - 0.5) * 2 * Math.PI, lat = (v - 0.5) * Math.PI;
  return [Math.cos(lat) * Math.cos(phi), Math.sin(lat), Math.cos(lat) * Math.sin(phi)].map((x) => Math.round(x * 1000) / 1000);
}
