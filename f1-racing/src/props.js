// Oggetti a bordo pista da modelli 3D veri (assets/props/*.glb, preparati da tools/build_props.mjs;
// autori e licenze in assets/CREDITS.md). Si caricano prima di costruire la pista; se uno non arriva,
// chi lo usa ripiega sulla versione semplice.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// (solo quelli già usati dal gioco: gli altri file sono pronti in assets/props per i prossimi passi)
export const PROP_NAMES = ['startlights', 'truss', 'brake50', 'brake100', 'brake150', 'garage', 'fence', 'tyres', 'tecpro', 'post', 'cabin', 'man', 'woman', 'tent', 'camper', 'turbine', 'balloon', 'stand', 'billboard', 'tvcam', 'house1', 'house2', 'house3', 'church', 'ledpanel', 'tractor', 'trailer', 'hospitality', 'scaffold', 'yashotel'];
const jobs = {}, T = {};

// piste con l'edificio dei box vero (tools/pit_building.mjs): file pits_<pista>.glb
export const PIT_MODELS = new Set(['yasmarina', 'monza']);

export function loadProps(names = PROP_NAMES) {
  return Promise.all(names.map(n => jobs[n] || (jobs[n] = fetch('assets/props/' + n + '.glb')
    .then(r => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status))))
    .then(buf => new Promise((res, rej) => new GLTFLoader().parse(buf, '', res, rej)))
    .then(g => {
      const s = g.scene;
      s.updateMatrixWorld(true);
      s.traverse(o => {
        if (!o.isMesh) return;
        o.castShadow = true; o.receiveShadow = true;
        // trasparenze (maglia delle reti): ritaglio invece della fusione, niente problemi di ordine tra le copie
        const m = o.material;
        // metallo pieno senza riflessi dell'ambiente esce nero (reti, pali): tetto alla metallicità
        if (m.metalnessMap || m.metalness > 0.5) m.metalness = Math.min(m.metalness, 0.35);
        // (alphaHash: da lontano la maglia resta trasparente in proporzione, non diventa una fascia nera)
        if (m.map && m.transparent) { m.transparent = false; m.alphaTest = 0; m.alphaHash = true; m.depthWrite = true; m.side = THREE.DoubleSide; }
        else if (m.map && m.alphaTest > 0) m.side = THREE.DoubleSide;     // (ritaglio netto: palme e foglie dei modelli delle piste)
      });
      s.userData.box = new THREE.Box3().setFromObject(s);
      T[n] = s; return s;
    })
    .catch(e => { console.warn('oggetto 3D non caricato', n, e); return null; }))));
}

export const hasProp = n => !!T[n];
// una copia (stessa geometria e materiali)
export const propClone = n => (T[n] ? T[n].clone(true) : null);
export const propBox = n => (T[n] ? T[n].userData.box : null);

// tante copie dello stesso oggetto con un solo disegno per pezzo (matrices: Matrix4 per copia)
export function propInstances(n, matrices, opts = {}) {
  const g = new THREE.Group(); g.name = 'props_' + n;
  if (!T[n] || !matrices.length) return g;
  const m = new THREE.Matrix4();
  // a blocchi di copie vicine (opts.chunk): quelli fuori dall'inquadratura non si disegnano
  const C = opts.chunk || matrices.length;
  for (let c0 = 0; c0 < matrices.length; c0 += C) {
    const part = matrices.slice(c0, c0 + C);
    T[n].traverse(o => {
      if (!o.isMesh) return;
      const mat = opts.material || (opts.patch ? (o.userData.patched || (o.userData.patched = opts.patch(o.material.clone()))) : o.material);
      const im = new THREE.InstancedMesh(o.geometry, mat, part.length);
      part.forEach((M, k) => im.setMatrixAt(k, m.multiplyMatrices(M, o.matrixWorld)));
      im.castShadow = opts.shadow !== false; im.receiveShadow = true;
      im.computeBoundingSphere();
      g.add(im);
    });
  }
  return g;
}

// copie di un oggetto con un colore per copia (colori delle squadre, auto del parcheggio): list = [[matrice, colore], ...];
// tint = materiali da colorare (per nome): diventano bianchi e prendono il colore della copia, gli altri restano com'erano
export function propTinted(n, list, tint, opts = {}) {
  const g = new THREE.Group(); g.name = 'props_' + n;
  if (!T[n] || !list.length) return g;
  const m = new THREE.Matrix4(), C = new THREE.Color(), mats = new Map();
  const CH = opts.chunk || list.length;
  for (let c0 = 0; c0 < list.length; c0 += CH) {
    const part = list.slice(c0, c0 + CH);
    T[n].traverse(o => {
      if (!o.isMesh) return;
      const t = tint.test(o.material.name || '');
      if (t && !mats.has(o.material)) { const c = o.material.clone(); c.color.set(0xffffff); mats.set(o.material, c); }
      const im = new THREE.InstancedMesh(o.geometry, t ? mats.get(o.material) : o.material, part.length);
      part.forEach(([M, col], k) => { im.setMatrixAt(k, m.multiplyMatrices(M, o.matrixWorld)); if (t) im.setColorAt(k, C.set(col).multiplyScalar(opts.boost || 1)); });
      im.castShadow = opts.shadow !== false; im.receiveShadow = true;
      im.computeBoundingSphere();
      g.add(im);
    });
  }
  return g;
}
