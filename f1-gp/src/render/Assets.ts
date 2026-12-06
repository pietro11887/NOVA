import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

/** Manifest scritto da `npm run fetch-assets`: elenca i file disponibili. Se manca si usa tutto procedurale. */
export interface Manifest {
  cars: Record<string, { hi: string; lo: string; title: string; livery: string }>;
  props: Record<string, { file: string; title: string }>;
  hdri?: { file: string; sun: [number, number, number] };
  textures: Record<string, { map?: string; normal?: string; rough?: string }>;
  logos: Record<string, string>;
}

let manifest: Manifest | null = null;
export async function loadManifest(): Promise<Manifest> {
  if (manifest) return manifest;
  try {
    const r = await fetch('manifest.json', { cache: 'no-cache' });
    if (!r.ok) throw new Error(String(r.status));
    manifest = await r.json();
  } catch {
    manifest = { cars: {}, props: {}, textures: {}, logos: {} };
  }
  return manifest!;
}

let loader: GLTFLoader | null = null;
function getLoader() {
  if (loader) return loader;
  loader = new GLTFLoader();
  const draco = new DRACOLoader();
  draco.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
  loader.setDRACOLoader(draco);
  loader.setMeshoptDecoder(MeshoptDecoder);
  return loader;
}

const cache = new Map<string, Promise<GLTF>>();
export function loadGLB(url: string): Promise<GLTF> {
  if (!cache.has(url)) cache.set(url, getLoader().loadAsync(url));
  return cache.get(url)!;
}

/** GLB opzionale: null se il file non c'è o non si carica (si userà il modello procedurale) */
export async function tryGLB(url: string | undefined): Promise<GLTF | null> {
  if (!url) return null;
  try { return await loadGLB(url); } catch (e) { console.warn('modello non disponibile', url, e); return null; }
}
