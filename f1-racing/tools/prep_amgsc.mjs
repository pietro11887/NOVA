// Safety car F1: Mercedes-AMG GT Black Series Safety Car (DR1KING100K, Sketchfab, CC BY 4.0).
// Il file arriva senza texture e con i materiali mescolati (tutti grigi, nomi sbagliati): il materiale vero è nel nome
// di ogni pezzo ("..._car_paint_0", "..._tyre_main_0", "..._safelight_light_0"...). Qui ogni pezzo prende il materiale
// giusto con i colori della livrea (argento, nero, accenti rossi), via l'abitacolo; poi tools/build_gt.mjs fa il resto.
// Uso: node tools/prep_amgsc.mjs <ingresso.glb> <uscita.glb>
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup } from '@gltf-transform/functions';
const [src, out] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(src);
const root = doc.getRoot();
// [regola sul nome del pezzo, materiale, colore rgb, metallo, ruvidità, opacità]
const RULES = [
  [/^int_|^intsp_|^intzxc_|^sp_roof_int|_anquandai_|_steer_|_stereo_|shift_mark|_chuangdian_|_paiqi_int_|_int_|pone_pone|_gunlun_|Box\d/, null],   // abitacolo: via
  [/_tyre_(main|side|s_r)_/, 'SC_TYRE', [0.03, 0.03, 0.035], 0, 0.9],
  [/_wheel_color\d?_|_wheel_colorsp_|_wheel_metal_|wheel\d+_Material/, 'SC_RIM', [0.12, 0.12, 0.13], 0.75, 0.3],
  [/_disc_|_disc_metal_|_disc_black_/, 'SC_DISC', [0.35, 0.35, 0.36], 0.8, 0.45],
  [/_caliper_/, 'SC_CALIPER', [0.75, 0.05, 0.05], 0.2, 0.4],
  [/_safelight_light_|_roof_light_/, 'SC_LIGHT', [1.0, 0.45, 0.0], 0, 0.2],
  [/_safe_black_|_safelight_base|_sc_black_|_safe_wing_|_safewing|_tianxian_black_/, 'SC_BLACK', [0.02, 0.02, 0.025], 0.2, 0.5],
  [/_car_paint_|_paint_backroof_/, 'SC_PAINT', [0.62, 0.64, 0.66], 0.65, 0.3],
  [/_paint_black_|_body_black_|_wing_black_|_light_black|_zhegai_|_out_r_rear_out_|_wind_out_|_grid\d?_|_gird\d?_|_over_grid/, 'SC_BLACK', [0.02, 0.02, 0.025], 0.2, 0.5],
  [/_body_red_/, 'SC_RED', [0.72, 0.03, 0.04], 0.3, 0.35],
  [/_body_carbon_|_carbon_/, 'SC_CARBON', [0.06, 0.06, 0.065], 0.4, 0.35],
  [/_red_glass_|_r_light_nm_|_r_bulb_|brake_bulb/, 'SC_TAIL', [0.55, 0.02, 0.02], 0.1, 0.15],
  [/_win_glass_|_glass_|_T_glass_/, 'SC_GLASS', [0.03, 0.04, 0.05], 0.3, 0.05, 0.55],
  [/_light_chrome|_light_metal_|_body_metal_|_wing_luosi_|_bool_|_bulb_|turn_light/, 'SC_CHROME', [0.75, 0.76, 0.78], 0.9, 0.18],
  [/_plate_|_tiezhi_|tree_logo/, 'SC_WHITE', [0.9, 0.9, 0.9], 0, 0.6],
];
const mats = {};
const matFor = ([, name, rgb, met, rough, op]) => {
  if (mats[name]) return mats[name];
  const m = doc.createMaterial(name).setBaseColorFactor([rgb[0], rgb[1], rgb[2], op ?? 1]).setMetallicFactor(met).setRoughnessFactor(rough);
  if (op != null && op < 1) m.setAlphaMode('BLEND');
  if (name === 'SC_LIGHT') m.setEmissiveFactor([1, 0.45, 0]);
  return (mats[name] = m);
};
const other = ['', 'SC_DARK', [0.1, 0.1, 0.11], 0.3, 0.5];
const stat = {};
for (const n of root.listNodes()) {
  const mesh = n.getMesh(); if (!mesh) continue;
  const nm = n.getName() || '';
  const r = RULES.find(r => r[0].test(nm));
  if (r && r[1] === null) { n.setMesh(null); stat.tolti = (stat.tolti || 0) + 1; continue; }
  const m = matFor(r || other);
  for (const p of mesh.listPrimitives()) p.setMaterial(m);
  stat[m.getName()] = (stat[m.getName()] || 0) + 1;
}
console.log(stat);
await doc.transform(dedup(), prune());
await io.write(out, doc);
