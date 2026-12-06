import { writeFileSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { unzipSync } from 'fflate';
import { secret, fetchRetry } from './env.mjs';

const API = 'https://api.sketchfab.com/v3';
// La chiave viene solo dall'ambiente o da .env; se manca le richieste partono senza intestazione
// (in un ambiente con proxy che inietta le credenziali funzionano lo stesso).
const token = secret('SKETCHFAB_API_TOKEN') || secret('SKETCHFAB_TOKEN');
const authHeaders = () => (token ? { Authorization: `Token ${token}` } : {});
export const hasToken = () => !!token;

async function api(path) {
  const r = await fetchRetry(`${API}${path}`, { headers: authHeaders() });
  if (!r.ok) throw new Error(`Sketchfab ${path.split('?')[0]}: HTTP ${r.status}`);
  return r.json();
}

export async function info(uid) {
  const m = await api(`/models/${uid}`);
  return {
    uid, name: m.name, author: m.user?.displayName, authorUrl: m.user?.profileUrl,
    license: m.license?.label, licenseUrl: m.license?.url, licenseSlug: m.license?.slug,
    url: m.viewerUrl, faces: m.faceCount, downloadable: m.isDownloadable,
  };
}

export async function search(q, { maxFaces = 300000, licenses = ['by', 'by-sa', 'cc0'] } = {}) {
  const p = new URLSearchParams({ type: 'models', q, downloadable: 'true', count: '12', sort_by: '-likeCount', max_face_count: String(maxFaces) });
  const d = await api(`/search?${p}`);
  return (d.results || []).filter((r) => !r.license || licenses.includes(r.license.slug)).map((r) => ({ uid: r.uid, name: r.name, faces: r.faceCount }));
}

/** Scarica il modello (GLB se offerto, altrimenti glTF zip) in dir. Restituisce il percorso del file principale. */
export async function download(uid, dir) {
  mkdirSync(dir, { recursive: true });
  const d = await api(`/models/${uid}/download`);
  const pick = d.glb ?? d.gltf;
  if (!pick?.url) throw new Error('nessun formato glTF disponibile');
  const r = await fetchRetry(pick.url);
  if (!r.ok) throw new Error(`download HTTP ${r.status}`);
  const buf = new Uint8Array(await r.arrayBuffer());
  if (d.glb) {
    const f = join(dir, 'model.glb');
    writeFileSync(f, buf);
    return f;
  }
  const files = unzipSync(buf);
  let main = null;
  for (const [name, data] of Object.entries(files)) {
    if (name.endsWith('/')) continue;
    const f = join(dir, name);
    mkdirSync(dirname(f), { recursive: true });
    writeFileSync(f, data);
    if (/\.gltf$/i.test(name) && (!main || name.length < main.length)) main = f;
  }
  if (!main) throw new Error('zip senza .gltf');
  return main;
}

export function dirSize(dir) {
  let s = 0;
  for (const f of readdirSync(dir, { recursive: true })) { try { s += statSync(join(dir, f)).size; } catch { /* */ } }
  return s;
}
