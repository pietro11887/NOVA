// DEFORMAZIONE DELLA CARROZZERIA (come in BeamNG, calcolata nel momento dell'urto).
// Dentro la vettura c'è uno "scheletro": una griglia di punti (10 × 5 × 6) che riempie la scocca. Ogni punto della
// carrozzeria è agganciato ai punti dello scheletro intorno a lui (interpolazione trilineare). Negli urti lo
// scheletro si piega e resta piegato (come il metallo): la zona colpita rientra della profondità di schiacciamento,
// i punti dietro un po' meno (la scocca si accorcia, si accartoccia), il cofano e i fianchi si gonfiano e si
// sollevano dove la lamiera si comprime; nel ribaltamento il tetto si schiaccia. La carrozzeria segue lo scheletro.
import * as THREE from 'three';

const NX = 10, NY = 5, NZ = 6;
const _m = new THREE.Matrix4(), _v = new THREE.Vector3(), _inv = new THREE.Matrix4();

// profondità di schiacciamento (m) dalla velocità d'urto (m/s): 50 km/h contro un muro ≈ 0,5 m, 100 km/h ≈ 1,1 m
export const crushDepth = (impact, soft = false) => Math.min(1.15, (0.0018 * impact * impact + 0.01 * impact) * (soft ? 0.5 : 1));

// scheletro della vettura (la prima volta): punti della griglia e, per ogni vertice della carrozzeria, la sua cella
function build(model, skip) {
  const root = model.root; root.updateMatrixWorld(true); _inv.copy(root.matrixWorld).invert();
  const meshes = [];
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  root.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.userData.tyre || o.userData.noDent || skip(o)) return;
    const g = o.geometry; if (!g || !g.attributes.position) return;
    _m.multiplyMatrices(_inv, o.matrixWorld);
    const P = g.attributes.position, n = P.count, rp = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) { _v.fromBufferAttribute(P, k).applyMatrix4(_m); rp[k * 3] = _v.x; rp[k * 3 + 1] = _v.y; rp[k * 3 + 2] = _v.z;
      if (_v.x < x0) x0 = _v.x; if (_v.x > x1) x1 = _v.x; if (_v.y < y0) y0 = _v.y; if (_v.y > y1) y1 = _v.y; if (_v.z < z0) z0 = _v.z; if (_v.z > z1) z1 = _v.z; }
    // da spostamento nel telaio della vettura a spostamento nella geometria del pezzo (solo rotazione e scala)
    const lin = new THREE.Matrix3().setFromMatrix4(_m).invert();
    meshes.push({ o, rp, lin });
  });
  if (!meshes.length) return null;
  const pad = 0.05; x0 -= pad; x1 += pad; y0 -= pad; y1 += pad; z0 -= pad; z1 += pad;
  const L = { x0, y0, z0, dx: (x1 - x0) / (NX - 1), dy: (y1 - y0) / (NY - 1), dz: (z1 - z0) / (NZ - 1), disp: new Float32Array(NX * NY * NZ * 3), meshes, dirty: false, len: x1 - x0, wid: z1 - z0, hgt: y1 - y0 };
  for (const M of meshes) {
    const n = M.rp.length / 3, cell = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) { cell[k * 3] = (M.rp[k * 3] - x0) / L.dx; cell[k * 3 + 1] = (M.rp[k * 3 + 1] - y0) / L.dy; cell[k * 3 + 2] = (M.rp[k * 3 + 2] - z0) / L.dz; }
    M.cell = cell; M.rp = null;
  }
  return L;
}
const nodeIdx = (i, j, k) => ((k * NY + j) * NX + i) * 3;
const nodePos = (L, i, j, k, out) => out.set(L.x0 + i * L.dx, L.y0 + j * L.dy, L.z0 + k * L.dz);

// urto: P = fisica della vettura (posizione), ev = evento d'urto della fisica (punto, velocità d'urto, ribaltamento)
// skip(o) = pezzi da lasciare stare (ruote, pezzi disegnati...); onCloned(o, orig) quando si copia una geometria
// kind 'f1': monoposto di carbonio. Il muso e le pance si sbriciolano (pezzi spigolosi, meno profondità: il carbonio
// assorbe rompendosi), la cellula di sicurezza intorno al pilota quasi non si muove.
export function deformHit(model, ev, { skip = () => false, onCloned = null, kind = 'gt' } = {}) {
  if (!model || !model.root) return false;
  let L = model.lat;
  if (!L) { L = model.lat = build(model, skip); if (!L) return false; L.kind = kind; }
  const F1 = L.kind === 'f1', ROAD = L.kind === 'road';
  // stradali: lamiera sottile e scocca meno rigida: a parità di urto si schiacciano di più (e il tetto cede di più)
  const D = Math.min(ROAD ? 1.5 : 1.15, (ev.floor ? Math.min(0.3, crushDepth(ev.impact) * 0.35) : ev.tumble ? Math.min(ROAD ? 0.75 : 0.5, crushDepth(ev.impact) * (ROAD ? 0.9 : 0.6)) : crushDepth(ev.impact, ev.soft) * (ROAD ? 1.35 : 1)) * (F1 ? 0.75 : 1));
  if (D < 0.006) return false;
  // punto d'urto e direzione (verso l'interno) nel telaio della vettura
  model.root.updateMatrixWorld(true); _inv.copy(model.root.matrixWorld).invert();
  const c = new THREE.Vector3(ev.x, ev.y ?? model.root.position.y + 0.5, ev.z).applyMatrix4(_inv);
  const midY = L.y0 + L.hgt * 0.45;
  let dir;
  // atterraggio sulle ruote da in alto: il fondo e le sospensioni salgono dentro la scocca (dal basso)
  if (ev.floor) { c.set(L.x0 + L.len / 2, L.y0, L.z0 + L.wid / 2); dir = new THREE.Vector3(0, 1, 0); }
  else if (ev.tumble) { c.set(c.x * 0.5, L.y0 + L.hgt, c.z * 0.3); dir = new THREE.Vector3(0, -1, 0); }
  else {
    c.y = Math.min(L.y0 + L.hgt * 0.75, Math.max(L.y0 + L.hgt * 0.2, c.y));
    // il punto sulla superficie: si porta il contatto sul bordo della scatola della vettura
    const hx = L.len / 2, hz = L.wid / 2, cx = L.x0 + hx, cz = L.z0 + hz;
    const rx = (c.x - cx) / hx, rz = (c.z - cz) / hz;
    if (Math.abs(rx) > Math.abs(rz)) { c.x = cx + Math.sign(rx) * hx; dir = new THREE.Vector3(-Math.sign(rx), 0, -rz * 0.35); }
    else { c.z = cz + Math.sign(rz) * hz; dir = new THREE.Vector3(-rx * 0.25, 0, -Math.sign(rz)); }
    dir.normalize();
  }
  // grandezza della zona colpita: più forte il colpo, più larga (i colpi leggeri sono ammaccature)
  const R = Math.min(1.5, 0.35 + 0.75 * D + 0.01 * ev.impact), reach = D + 0.45 + 0.4 * D;
  const p = new THREE.Vector3(), rel = new THREE.Vector3();
  const seed = (ev.x * 13.1 + ev.z * 7.7) % 1;
  for (let k = 0; k < NZ; k++) for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    nodePos(L, i, j, k, p); const id = nodeIdx(i, j, k);
    p.x += L.disp[id]; p.y += L.disp[id + 1]; p.z += L.disp[id + 2];
    rel.subVectors(p, c);
    const t = rel.dot(dir);                                  // quanto è dentro la vettura, nella direzione del colpo
    if (t < -0.25 || t > reach) continue;
    const lat = Math.sqrt(Math.max(0, rel.lengthSq() - t * t));
    if (lat > R) continue;
    const fl = (1 - (lat / R) ** 2) ** 2;                    // più al centro del colpo, più rientra
    const fd = Math.max(0, 1 - Math.max(0, t) / reach);      // più in profondità, meno (la scocca si accorcia)
    const m = D * fl * fd;
    if (m < 0.002) continue;
    L.disp[id] += dir.x * m; L.disp[id + 1] += dir.y * m; L.disp[id + 2] += dir.z * m;
    // lamiera che si accartoccia: dove si comprime si solleva (cofano) e si gonfia di lato; un po' irregolare
    const n = Math.sin((i * 12.9898 + j * 78.233 + k * 37.719 + seed * 100)) * 43758.5453, rnd = n - Math.floor(n) - 0.5;
    if (!ev.tumble) {
      const up = (p.y > midY ? 0.24 : -0.05) * m * (1 + rnd * 0.8) * (F1 ? 0.3 : ROAD ? 1.3 : 1);     // (il carbonio si rompe, non si gonfia)
      L.disp[id + 1] += up;
      const side = Math.abs(dir.x) > 0.7 ? Math.sign(p.z - (L.z0 + L.wid / 2)) * 0.18 * m * (1 + rnd) : 0;
      L.disp[id + 2] += side;
    } else { L.disp[id] += rnd * 0.15 * m; L.disp[id + 2] += rnd * 0.15 * m; }
    // non oltre una certa misura: la cellula di sicurezza (abitacolo) resiste
    // F1: cellula di sicurezza (abitacolo e serbatoio, a metà vettura, stretta e bassa): resiste quasi del tutto
    const fx = i / (NX - 1), fz = Math.abs(k / (NZ - 1) - 0.5);
    const cell = F1 && fx > 0.3 && fx < 0.66 && fz < 0.25;
    const mag = Math.hypot(L.disp[id], L.disp[id + 1], L.disp[id + 2]), cap = cell ? 0.04 : F1 ? 0.95 : ROAD ? 1.5 : 1.25;
    if (mag > cap) { L.disp[id] *= cap / mag; L.disp[id + 1] *= cap / mag; L.disp[id + 2] *= cap / mag; }
  }
  L.dirty = true;
  // geometrie proprie della vettura (le altre vetture uguali restano intatte)
  for (const M of L.meshes) if (!M.orig) { M.orig = M.o.geometry; M.base = Float32Array.from(M.orig.attributes.position.array); M.o.geometry = M.orig.clone(); if (onCloned) onCloned(M.o, M.orig); }
  return true;
}

// la carrozzeria segue lo scheletro (si fa al massimo una volta per fotogramma, anche con tanti urti insieme)
export function deformFlush(model) {
  const L = model && model.lat; if (!L || !L.dirty) return;
  L.dirty = false;
  const d = L.disp, dv = new THREE.Vector3();
  const at = (i, j, k, c) => d[nodeIdx(i, j, k) + c];
  for (const M of L.meshes) {
    if (!M.orig || M.o.geometry === M.orig) continue;
    const pos = M.o.geometry.attributes.position, a = pos.array, st = pos.itemSize || 3, cell = M.cell, base = M.base, lin = M.lin;
    let moved = false;
    const hid = M.hidden;
    for (let v = 0, n = pos.count; v < n; v++) {
      if (hid && hid[v]) { const j3h = v * st; a[j3h] = a[j3h + 1] = a[j3h + 2] = 0; continue; }
      let u = cell[v * 3], w = cell[v * 3 + 1], s = cell[v * 3 + 2];
      u = Math.max(0, Math.min(NX - 1.001, u)); w = Math.max(0, Math.min(NY - 1.001, w)); s = Math.max(0, Math.min(NZ - 1.001, s));
      const i = u | 0, j = w | 0, k = s | 0, fu = u - i, fw = w - j, fs = s - k;
      let ox = 0, oy = 0, oz = 0;
      for (let q = 0; q < 8; q++) {
        const ii = i + (q & 1), jj = j + ((q >> 1) & 1), kk = k + ((q >> 2) & 1);
        const wt = ((q & 1) ? fu : 1 - fu) * (((q >> 1) & 1) ? fw : 1 - fw) * (((q >> 2) & 1) ? fs : 1 - fs);
        if (wt === 0) continue;
        const id = nodeIdx(ii, jj, kk); ox += d[id] * wt; oy += d[id + 1] * wt; oz += d[id + 2] * wt;
      }
      const j3 = v * st;
      if (ox === 0 && oy === 0 && oz === 0) { a[j3] = base[v * 3]; a[j3 + 1] = base[v * 3 + 1]; a[j3 + 2] = base[v * 3 + 2]; continue; }
      // grinze: dove la lamiera si sposta molto si accartoccia (pieghe fitte e irregolari, non una curva liscia)
      const mag = Math.sqrt(ox * ox + oy * oy + oz * oz);
      if (mag > 0.03) {
        const rx = u * L.dx, ry = w * L.dy, rz = s * L.dz;
        const nz1 = Math.sin(rx * 9.1 + rz * 3.7) * Math.sin(ry * 11.3 + rx * 2.9) + 0.5 * Math.sin(rx * 23.7 + ry * 17.1 + rz * 13.3);
        const nz2 = Math.sin(rz * 8.3 + ry * 6.1) * Math.cos(rx * 12.7) + 0.5 * Math.sin(rz * 21.1 + rx * 15.9);
        let amp = L.kind === 'road' ? Math.min(0.1, (mag - 0.03) * 0.22) : Math.min(0.075, (mag - 0.03) * 0.16);     // (lamiera sottile: più grinze)
        // carbonio: niente pieghe morbide, schegge (a gradini, spigolose)
        if (L.kind === 'f1') { amp = Math.min(0.05, (mag - 0.03) * 0.14); const q = 0.025; oy += Math.round(nz1 * amp / q) * q * 0.6; oz += Math.round(nz2 * amp / q) * q * 0.5; }
        oy += nz1 * amp; oz += nz2 * amp * 0.7; ox += nz2 * amp * 0.4;
      }
      dv.set(ox, oy, oz).applyMatrix3(lin);
      a[j3] = base[v * 3] + dv.x; a[j3 + 1] = base[v * 3 + 1] + dv.y; a[j3 + 2] = base[v * 3 + 2] + dv.z; moved = true;
    }
    pos.needsUpdate = true;
    if (moved && M.o.geometry.attributes.normal) M.o.geometry.computeVertexNormals();
    M.o.geometry.computeBoundingSphere();
  }
}

// quanto è schiacciata la vettura (per i numeri: muso, coda, fianchi, tetto), in metri
export function deformAmount(model) {
  const L = model && model.lat; if (!L) return null;
  const r = { front: 0, rear: 0, left: 0, right: 0, roof: 0 };
  for (let k = 0; k < NZ; k++) for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    const id = nodeIdx(i, j, k), m = Math.hypot(L.disp[id], L.disp[id + 1], L.disp[id + 2]);
    if (i === NX - 1) r.front = Math.max(r.front, m); if (i === 0) r.rear = Math.max(r.rear, m);
    if (k === 0) r.left = Math.max(r.left, m); if (k === NZ - 1) r.right = Math.max(r.right, m); if (j === NY - 1) r.roof = Math.max(r.roof, m);
  }
  return r;
}

// flashback: la carrozzeria torna esattamente com'era (scheletro salvato: spostamenti dei punti)
export function deformSet(model, disp, kind, skip = () => false) {
  if (!model || !model.root) return false;
  deformReset(model);
  if (!disp) return true;
  const L = model.lat = build(model, skip); if (!L) return false;
  L.kind = kind; L.disp.set(disp);
  for (const M of L.meshes) if (!M.orig) { M.orig = M.o.geometry; M.base = Float32Array.from(M.orig.attributes.position.array); M.o.geometry = M.orig.clone(); }
  L.dirty = true; deformFlush(model);
  return true;
}

// vettura riparata: carrozzeria nuova
export function deformReset(model) {
  const L = model && model.lat; if (!L) return;
  for (const pc of L.pieces || []) { if (pc.grp.parent) pc.grp.parent.remove(pc.grp); }
  for (const M of L.meshes) if (M.orig) { const g = M.o.geometry; M.o.geometry = M.orig; if (g !== M.orig) g.dispose(); }
  model.lat = null;
}

// spostamento dello scheletro in un punto (telaio della vettura, metri): per le ruote spinte via dagli urti
export function deformAt(model, x, y, z) {
  const L = model && model.lat; if (!L) return null;
  const u = Math.max(0, Math.min(NX - 1.001, (x - L.x0) / L.dx)), w = Math.max(0, Math.min(NY - 1.001, (y - L.y0) / L.dy)), s = Math.max(0, Math.min(NZ - 1.001, (z - L.z0) / L.dz));
  const i = u | 0, j = w | 0, k = s | 0, fu = u - i, fw = w - j, fs = s - k, out = [0, 0, 0];
  for (let q = 0; q < 8; q++) {
    const ii = i + (q & 1), jj = j + ((q >> 1) & 1), kk = k + ((q >> 2) & 1);
    const wt = ((q & 1) ? fu : 1 - fu) * (((q >> 1) & 1) ? fw : 1 - fw) * (((q >> 2) & 1) ? fs : 1 - fs), id = nodeIdx(ii, jj, kk);
    out[0] += L.disp[id] * wt; out[1] += L.disp[id + 1] * wt; out[2] += L.disp[id + 2] * wt;
  }
  return out;
}

// PEZZO CHE SI STACCA: i triangoli della carrozzeria dentro la zona (test sui punti a riposo, telaio della vettura)
// diventano un pezzo a sé, appeso a una cerniera (hinge, telaio della vettura) dentro model.body; nella scocca
// quei triangoli spariscono. Restituisce il gruppo (con la cerniera nell'origine) o null.
export function splitPiece(model, test, hinge) {
  const L = model && model.lat; if (!L) return null;
  deformFlush(model);
  const root = model.root, body = model.body; root.updateMatrixWorld(true);
  const toBody = new THREE.Matrix4().copy(body.matrixWorld).invert(), h = hinge.clone().applyMatrix4(root.matrixWorld).applyMatrix4(toBody);
  const grp = new THREE.Group(); grp.position.copy(h);
  let any = 0;
  for (const M of L.meshes) {
    if (!M.orig) continue;
    const g = M.o.geometry; if (g.index) continue;           // (carrozzerie dei modelli: triangoli separati)
    const pos = g.attributes.position, n = pos.count, cell = M.cell, pick = [];
    for (let t = 0; t + 2 < n; t += 3) {
      if (M.hidden && M.hidden[t]) continue;
      let cx = 0, cy = 0, cz = 0;
      for (let q = 0; q < 3; q++) { const v = t + q; cx += L.x0 + cell[v * 3] * L.dx; cy += L.y0 + cell[v * 3 + 1] * L.dy; cz += L.z0 + cell[v * 3 + 2] * L.dz; }
      if (test(cx / 3, cy / 3, cz / 3)) pick.push(t);
    }
    if (pick.length < 6) continue;
    M.o.updateMatrixWorld(true);
    const mb = new THREE.Matrix4().multiplyMatrices(toBody, M.o.matrixWorld), nm = new THREE.Matrix3().getNormalMatrix(mb);
    const sub = new THREE.BufferGeometry();
    for (const [name, attr] of Object.entries(g.attributes)) {
      const isz = attr.itemSize, arr = new Float32Array(pick.length * 3 * isz);
      pick.forEach((t, k) => { for (let q = 0; q < 3; q++) for (let c = 0; c < isz; c++) arr[(k * 3 + q) * isz + c] = attr.getComponent(t + q, c); });
      sub.setAttribute(name, new THREE.BufferAttribute(arr, isz, attr.normalized));
    }
    const sp = sub.attributes.position, sn = sub.attributes.normal, v = new THREE.Vector3();
    for (let k = 0; k < sp.count; k++) { v.fromBufferAttribute(sp, k).applyMatrix4(mb).sub(h); sp.setXYZ(k, v.x, v.y, v.z); if (sn) { v.fromBufferAttribute(sn, k).applyMatrix3(nm).normalize(); sn.setXYZ(k, v.x, v.y, v.z); } }
    sub.computeBoundingSphere();
    const mesh = new THREE.Mesh(sub, M.o.material); mesh.castShadow = M.o.castShadow; grp.add(mesh);
    if (!M.hidden) M.hidden = new Uint8Array(n);
    for (const t of pick) { M.hidden[t] = M.hidden[t + 1] = M.hidden[t + 2] = 1; }
    any += pick.length;
  }
  if (!any) return null;
  body.add(grp);
  L.dirty = true; deformFlush(model);
  (L.pieces || (L.pieces = [])).push({ grp });
  return grp;
}
