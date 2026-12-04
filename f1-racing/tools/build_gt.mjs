// GT3 da Sketchfab per il gioco (versione delle monoposto speciali)
// Monoposto speciali da Sketchfab: Ferrari F2002, Ferrari F2004, Red Bull RB8 (Dave Love, CC BY 4.0),
// Mercedes W11 (OUTPISTON, CC BY-NC-SA 4.0).
// Scala vera dal passo, terra a y=0, centro tra gli assi a z=0, ruote in quattro nodi (WHEEL_xx_TIRE/RIM/DISC),
// via le ruote "mosse" finte e le mappe che il gioco non usa, poligoni e texture ridotti.
// Uso: node tools/build_classic.mjs <id> <scene.gltf> <uscita.glb> [mid]
import { NodeIO, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { flatten, clearNodeTransform, dedup, prune, weld, simplify, transformPrimitive, metalRough, normals } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
const [id, src, out, mode] = process.argv.slice(2);
const LOW = mode === 'mid', INT = mode === 'int';   // int: solo l'abitacolo (visuale interna), stesse coordinate della carrozzeria
// passo vero (m); materiali di gomme, cerchi, dischi; materiali da togliere; materiale della livrea
// colori per i modelli presi dal gioco senza texture (materiali "am5eu..."): gomme, vetri, plastiche, cromature, fanali
const AM5 = [[/raceparts|underbody|_black$|plastic/, [0.05, 0.05, 0.055]], [/chrome/, [0.72, 0.72, 0.74, 1, 1, 0.22]], [/_grey2?$/, [0.62, 0.62, 0.64, 1, 0.8, 0.35]],
  [/^tire/, [0.035, 0.035, 0.04, 1, 0, 0.9]], [/glass/, [0.04, 0.05, 0.06, 0.6, 0, 0.05]], [/rearlights/, [0.55, 0.04, 0.04, 1, 0, 0.2]], [/frontlights|foglights/, [0.85, 0.86, 0.88, 1, 0.6, 0.15]], [/indicator/, [0.9, 0.45, 0.05]]];
const CFG = {
  // Ferrari 296 GT3 (Dave Love, CC BY 4.0): abitacolo tolto
  f296: { wb: 2.66, tyre: /^MI_Tyre/, rim: /^EXT_RIM/, disc: /^EXT_Disc/, paint: /^EXT_Carpaint/,
    drop: /^INT_|SEAT|BELT|STEER|SPARCO|MANGUEIRA|PHISICS_DASH|^DISPLAY|PHONE|RPMBAR|LED_RACELOGIC|WorldGrid|BORRACHA_DOORS|^INT_Windshield/, livery: /^PAINT$/, ratio: [0.35, 0.12] },
  // Mercedes SLS GT3 (Dave Love, CC BY 4.0)
  sls: { wb: 2.68, tyre: /^EXT_Tyre/, rim: /^EXT_Rim\.005/, disc: /^EXT_Brake_Disk/, paint: /^EXT_Carpaint/,
    drop: /^INT_|DAMAGE_GLASS|Rim_Blur/, livery: /^PAINT$/, ratio: [0.6, 0.25] },
  // BMW M4 GT3 (toddeppe, CC BY 4.0): muso verso +X nel file, molto dettagliata
  m4: { wb: 2.92, rotX: true, tyre: /^TIRE$/, rim: /^WHEEL$/, disc: /^NESSUNO$/, paint: /^BODY$/,
    drop: /^INSIDE$|^INTERIOR$/, livery: /^PAINT$/, ratio: [0.06, 0.022], error: [0.0012, 0.004] },
  // Aston Martin Vantage GT3 2013: abitacolo ("cab") tolto
  amv: { wb: 2.6, tyre: /mm_tyre$/, rim: /mm_wheel$/, disc: /mm_rotor$/, paint: /mm_ext$/, drop: /mm_cab$/, livery: /^PAINT$/, ratio: [0.6, 0.25] },
  // Mercedes-AMG GT3 Evo Red Bull (VTX): muso verso +X nel file, abitacolo tolto
  amg: { wb: 2.63, rotX: true, tyre: /Evo_Tyre_Inst$/, rim: /Evo_Rim_Inst$/, disc: /Brake_Disc_Inst$/, paint: /Evo_Livery$/,
    drop: /Seat|Cockpit|Interactive_Lights|^Net_Share|^stitches_Share|Console|Interior|Pedals|Steering|WorldGrid/, livery: /^PAINT$/, ratio: [0.25, 0.06], error: [0.0012, 0.005] },
  // McLaren 720S GT3 Inception Racing (VTX): abitacolo tolto
  mcl: { wb: 2.67, tyre: /^Tyre$/, rim: /^Wheel$/, disc: /^NESSUNO$/, paint: /^Body$/, drop: /^Interior$/, livery: /^PAINT$/, ratio: [0.3, 0.08], error: [0.0012, 0.005] },
  // Maserati MC20 GT3 (stessa impostazione della Ferrari 296): abitacolo tolto
  mas: { wb: 2.7, tyre: /^MI_Tyre/, rim: /^EXT_RIM/, disc: /^EXT_Disc/, paint: /^EXT_Carpaint/,
    drop: /^INT_|BELT|LIMIRANK|^LED|RPMBAR|TRANSPARENTE|^DISPLAY|SAS_DISPLAY|RACELOGIC_DISPLAY|SPARCO/, livery: /^PAINT$/, ratio: [0.3, 0.08], error: [0.0012, 0.005] },
  // Toyota GR GT3 Vasser Sullivan (VTX): muso verso -Z nel file (si gira di 180°), abitacolo tolto
  toy: { wb: 2.73, flip: true, tyre: /^Tire$/, rim: /^Wheel$/, disc: /^NESSUNO$/, paint: /^Body$/, drop: /^Cockpit$|^Interior$/, livery: /^PAINT$/, ratio: [0.3, 0.08], error: [0.0012, 0.005] },
  // Ford Mustang GT3 (VTX): materiali senza nome; muso verso +Z
  ford: { wb: 2.71, cab: [-1.0, 0.7, 0.1, 1.45, -3.3, -0.9], tyre: /^mat_568$/, rim: /^mat_750$/, disc: /^mat_571$/, paint: /^mat_607$/, drop: /^mat_804$|^mat_330$/, livery: /^PAINT$/, ratio: [0.3, 0.05], error: [0.0015, 0.006] },
  // Lamborghini Huracán GT3 (stessa impostazione della BMW M4): muso verso +X nel file, abitacolo tolto
  lam: { wb: 2.645, rotX: true, tyre: /^TIRE$/, rim: /^WHEEL$/, disc: /^NESSUNO$/, paint: /^BODY$/, drop: /^INTERIOR$/, livery: /^PAINT$/, ratio: [0.12, 0.04], error: [0.0012, 0.004] },
  // Hypercar: Ferrari 499P (Dave Love, CC BY 4.0), abitacolo tolto
  h499: { wb: 3.15, tyre: /^EXT_Tyre$/, rim: /^RIMS$|^Wheels$/, disc: /^brake_disk$|^caliper$/, paint: /^Body$/, kill: /^EXT_Rim_Blur/,
    drop: /^sw_|^963_|^DISPLAY|^kers_|^TRANSPARENTE$|^logo_cos$|^shift_lights$|^seats|^main$|^MIRRORS$|^INT_|^dials_alpha$|^Tex_0185/, livery: /^PAINT$/, ratio: [0.25, 0.07], error: [0.001, 0.004] },
  // Hypercar: Porsche 963 (DisneyCars, senza texture: colori dei materiali), muso verso -Z (si gira)
  hpor: { wb: 3.13, flip: true, tyre: /^\.028$/, rim: /^\.026$/, disc: /^NESSUNO$/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.12, 0.05], error: [0.006, 0.015], renorm: true },
  // Hypercar: Cadillac V-Series.R 2023 (vecarz, CC BY 4.0), abitacolo tolto
  hcad: { wb: 3.148, tyre: /^EXT_Tyres$/, rim: /^EXT_RIM$|^EXT_RIM_DECALS$/, disc: /^BRAKE_DISC$/, paint: /^CARPAINT$/,
    drop: /^INT_|^STEER_|^mat_1(37|5[2-8]|89)$|^DISPLAY_GLASS$|^LED(GREEN|YELLOW|RED)$|^material$/, livery: /^PAINT$/, ratio: [0.3, 0.08], error: [0.001, 0.004] },
  // Hypercar: BMW M Hybrid V8 (vecarz, CC BY 4.0), stessa base della Ferrari 499P: abitacolo tolto
  hbmw: { wb: 3.15, tyre: /^EXT_Tyre$/, rim: /^RIMS$|^Wheels$/, disc: /^brake_disk$|^caliper$/, paint: /^NESSUNO$/, kill: /^EXT_Rim_Blur/,
    drop: /^sw_|^963_|^DISPLAY|^kers_|^TRANSPARENTE$|^logo_cos$|^shift_lights$|^seats|^main$|^MIRRORS$|^INT_|^dials_alpha$|^Tex_0185|^Glass$/, livery: /^PAINT$/, ratio: [0.25, 0.07], error: [0.001, 0.004] },
  // Hypercar: Lamborghini SC63 (FBX convertito con three.js): ruote in un solo materiale, abitacolo tolto
  hlam: { wb: 3.148, tyre: /Wheel1A_3D/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /^NESSUNO$/,
    drop: /InteriorA_|InteriorTillingA_|Textured2A_|GrilleNoAlpha2A_|GrilleAlpha3A_/, livery: /^PAINT$/, ratio: [0.3, 0.08], error: [0.001, 0.004] },
  // NASCAR Chevrolet Camaro 2018 (vecarz): muso verso -Z (si gira), pilota a sinistra; ombra a terra tolta
  nas: { wb: 2.79, flip: true, tyre: /^rubber/, rim: /^car_body(_0|_2|_3)?$/, disc: /^orig_19/, paint: /^car_body_1$/, kill: /^Standard_10$/,
    drop: /^Inside_frame_baked$|^Material_4096|^Material_4084|^Carbon_Fiber(_0)?$|^black_trim(_0|_B)?$|^red_tape$|^inside_frame_details$|^Side_Pipes$/, livery: /^PAINT$/, ratio: [0.35, 0.1], error: [0.001, 0.004] },
  // Subaru BRZ GT300 2021 (vecarz, CC BY 4.0): abitacolo tolto
  // Stradali: Ferrari F40 (OBJ convertito), abitacolo semplificato; vernice rossa come quella vera
  f40: { wb: 2.45, tyre: /^Scene_-_Root\.002$/, rim: /^F40_Rrims$/, disc: /^F40_Brake$/, paint: /^F40$/,
    drop: /^F40_(Skin|Pedali|Display_1|Sheft|Strelki|Tappetini|Cockpit_HR|Mechanics\.001|Estra)$|^super_gauges$/, livery: /^PAINT$/, ratio: [0.2, 0.06], error: [0.001, 0.004] },
  // Fiat Uno Turbo i.e. 1995 (FBX senza colori: materiali assegnati da tools/uno_mats.mjs)
  uno: { wb: 2.362, tyre: /^UNO_TYRE$/, rim: /^UNO_RIM$/, disc: /^NESSUNO$/, paint: /^UNO_BODY$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.6, 0.25], error: [0.001, 0.004] },
  // Fiat Multipla 1998 (Betier Models, CC BY 4.0): molto dettagliata, senza texture
  mul: { wb: 2.666, tyre: /^Car_rubber_wheel$/, rim: /^Car_rim$/, disc: /^Car_brakedisk$|^Car_caliper$/, paint: /^Car_paint_fiat$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.1, 0.035], error: [0.004, 0.015], renorm: true },
  // Toyota Yaris 2001 (Vitz)
  yar: { wb: 2.37, tyre: /^fh_tire/, rim: /^fh_rim3|^fh_blacktrim|^fh_chrome|^fh_lettering/, disc: /^Disk\.005$|^EXT_calipers/, paint: /^WCCARBODY\.005$/, drop: /^NESSUNO$/, tint: [[/^fh_tire/, [0.06, 0.06, 0.065]], [/^fh_rim3/, [0.72, 0.74, 0.77]]], livery: /^PAINT$/, ratio: [0.6, 0.3], error: [0.001, 0.004] },
  // Mazda MX-5 NA (Black Snow, CC BY 4.0): fari a scomparsa (il gioco li separa per posizione e li fa girare)
  mx5: { wb: 2.265, tyre: /^Scene_-_Root\.002$/, rim: /^RRpbrAluminumSemiPolish$/, disc: /^amdb11_/, paint: /^RRpbrPaintPrimary$/, drop: /^material$/, livery: /^PAINT$/, ratio: [0.25, 0.08], error: [0.003, 0.012], renorm: true },
  // --- stradali scaricate da Sketchfab (giro 1) ---
  panda: { wb: 2.16, rotX: true, flip: true, tyre: /^Material\.(013|011|008|006)$/, rim: /^Material\.(014|012|009|007)$/, disc: /^NESSUNO$/, paint: /^Material\.16[89]$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  punto: { wb: 2.45, tyre: /^gt_tire$/, rim: /^gt_rim$/, disc: /^NESSUNO$/, paint: /^gt_body$/, drop: /^gt_shadow$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  golf: { wb: 2.475, tyre: /^tire$/, rim: /^material$/, disc: /^disk$|^breaks$/, paint: /^carpaint$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  clio: { wb: 2.47, tyre: /^M_Tire$/, rim: /^jante$/, disc: /^frein$/, paint: /^Carroserie$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.35, 0.12], error: [0.002, 0.008], renorm: true },
  fiesta: { wb: 2.49, tyre: /^llanta$/, rim: /^FIESTA_rin$/, disc: /^disk$/, paint: /^FIESTA$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  corsa: { wb: 2.443, zup: true, tyre: /^tire$/, rim: /^rim_second$|^material$/, disc: /^NESSUNO$/, paint: /^carpaint$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.12, 0.04], error: [0.003, 0.012], renorm: true },
  e46: { wb: 2.73, tyre: /^rubber\.001$/, rim: /^wheel_metal\.002$|^nothing\.$/, disc: /^brake_disc1?$/, paint: /^Material$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  delta: { wb: 2.48, tyre: /^Tire$/, rim: /^material$|^rim_2$/, disc: /^NESSUNO$/, paint: /^Paint$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.4, 0.15], error: [0.002, 0.008] },
  countach: { wb: 2.45, tyre: /^Meshpart2Mtl$/, rim: /^Meshpart1Mtl$/, disc: /^NESSUNO$/, paint: /^Meshpart19Mtl$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.35, 0.12], error: [0.002, 0.008] },
  ae86: { wb: 2.4, tyre: /^Material\.004$/, rim: /^Material\.003$|^Material\.020$/, disc: /^NESSUNO$/, paint: /^Material\.001$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  // --- stradali scaricate da Sketchfab (giro 2) ---
  f500: { wb: 1.84, tyre: /^Ruota$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /^Carrozzeria$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.15, 0.05], error: [0.003, 0.012], renorm: true },
  polo: { wb: 2.56, flip: true, tyre: /^wheel\.4$/, rim: /^wheel\.3$/, disc: /^NESSUNO$/, paint: /^primary(\.001)?$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.35, 0.12], error: [0.002, 0.008], renorm: true },
  c2cv: { wb: 2.4, flip: true, opaque: /^material$|^Interior$|^Material_0$/, tyre: /^Wheels$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008], renorm: true },
  focus: { wb: 2.64, tyre: /^Fphong15SG1$/, rim: /^Fphong14SG1$/, disc: /^Fphong17SG1$|^brakr$/, paint: /^Paint$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  a3: { wb: 2.58, tyre: /^Material__393$/, rim: /^Material__39[12]$/, disc: /^Material__394$/, paint: /^paint$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  c63: { wb: 2.76, tyre: /^llanta$/, rim: /^c63rin$/, disc: /CALIPE|DISCS/, paint: /^c63color$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  sandero: { wb: 2.47, tyre: /^tire__spec_1$/, rim: /^Color_002$/, disc: /^NESSUNO$/, paint: /^Color_003$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.6, 0.3], error: [0.001, 0.005] },
  r34: { wb: 2.665, tyre: /^Material\.010$/, rim: /^Material\.012$/, disc: /^NESSUNO$/, paint: /^Material\.001$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  supra: { wb: 2.55, tyre: /^Scene_-_Root\.004$/, rim: /^\.002$/, disc: /^tormoz1\.001$/, paint: /^esta80$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.35, 0.12], error: [0.002, 0.008], renorm: true },
  p930: { wb: 2.272, tyre: /^Material\.008$/, rim: /^Material\.005$/, disc: /^NESSUNO$/, paint: /^Material\.002$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  // --- stradali scaricate da Sketchfab (giro 3) ---
  tipo: { wb: 2.54, tyre: /^material$/, rim: /^Color_008$|^Color_002$/, disc: /^NESSUNO$/, paint: /^body$/, drop: /Pneu|Panamera|visionarq/, livery: /^PAINT$/, ratio: [0.25, 0.08], error: [0.002, 0.01], renorm: true },
  passat: { wb: 2.79, tyre: /^tyre$/, rim: /^material$/, disc: /^brakes$/, paint: /^carpaint_body$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.4, 0.15], error: [0.002, 0.008], renorm: true },
  octavia: { wb: 2.51, ground: -0.59, tyre: /^rims$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /^primary$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  qashqai: { wb: 2.646, tyre: /^wluntai_x1$/, rim: /^qsliverb1$/, disc: /^NESSUNO$/, paint: /^qcarpaint_red1$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.4, 0.15], error: [0.002, 0.008], renorm: true },
  tesla: { wb: 2.875, tyre: /^Material\.013$/, rim: /^Material\.011$/, disc: /^NESSUNO$/, paint: /^CAR_PAINT$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  ducato: { wb: 3.45, tyre: /^wheel_rubber$/, rim: /^metal_dark$/, disc: /^brakes$/, paint: /^varnish$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  stratos: { wb: 2.18, rotX: true, tyre: /^tyre$/, rim: /^mechanical$/, disc: /^NESSUNO$/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.35, 0.12], error: [0.002, 0.008], renorm: true },
  testa: { wb: 2.55, tyre: /_tyre1$/, rim: /_wheel1$/, disc: /_rotor1$/, paint: /_ext1$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  sl300: { wb: 2.4, tyre: /^tire$/, rim: /^mid-chrome$/, disc: /^NESSUNO$/, paint: /^main_color$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.5, 0.2], error: [0.002, 0.008] },
  // --- stradali scaricate da Sketchfab (giro 4) ---
  mini: { wb: 2.467, flip: true, opaque: /^material$/, tyre: /^Tread$/, rim: /^material_2$/, disc: /^Disk_Brake$/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  civic: { wb: 2.62, tyre: /Wheel1A_3D_3DWheel2A/, rim: /^hM_Rim_(Main|NoTint)_Max1$/, disc: /CalliperGloss/, paint: /^hM_CarPaint_Max1$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  corolla: { wb: 2.6, tyre: /^tyre_side$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /^main_paint(\.001)?$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.5, 0.2], error: [0.002, 0.008], renorm: true },
  jeep: { wb: 2.42, tyre: /^llanta$/, rim: /^WRANGrin$/, disc: /^NESSUNO$/, paint: /^WRANG$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  megane: { wb: 2.64, tyre: /^llanta$/, rim: /^MEGANE_rin$/, disc: /^disk$/, paint: /^MEGANE$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  miura: { wb: 2.5, tyre: /^tire$/, rim: /^material$/, disc: /^NESSUNO$/, paint: /^Color_P$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  gt40: { wb: 2.42, tyre: /^Wheel1Mtl$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /^Paint1Mtl$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.35, 0.12], error: [0.002, 0.008] },
  f50: { wb: 2.58, tyre: /_Wheel1A_3D_3DWheel1A_Material$/, rim: /^NESSUNO$/, disc: /CalliperGloss/, paint: /Paint_Material$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.35, 0.12], error: [0.002, 0.008] },
  // giro 5 delle stradali
  ypsilon: { wb: 2.38, flip: true, tyre: /^mat_0001_tire$/, rim: /^mat_0000_wheel/, disc: /^NESSUNO$/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  giulietta: { wb: 2.634, tyre: /^Meshpart91Mtl$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.5, 0.2], error: [0.002, 0.008] },
  prius: { wb: 2.7, flip: true, tyre: /^Wheel0021Mtl/, rim: /^Rims/, disc: /^NESSUNO$/, paint: /^Color\.002$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  e30: { wb: 2.562, tyre: /^BMW_E30_M3_TIRE$/, rim: /^BMW_E30_M3_RIM$/, disc: /^Brake_Disc$/, paint: /^BMW_E30_M3_PAINT$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.35, 0.12], error: [0.002, 0.008] },
  evo6: { wb: 2.51, tyre: /^tire$/, rim: /^wheel$/, disc: /^disk$/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.5, 0.2], error: [0.002, 0.008] },
  rx7: { wb: 2.425, clip: [1.0, 1.6, 2.4], tyre: /^Material\.011$/, rim: /^Material\.014$/, disc: /^NESSUNO$/, paint: /^Material\.007$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  zonda: { wb: 2.73, tyre: /Exterior_mm_tyr/, rim: /Exterior_mm_whe/, disc: /Exterior_mm_rot/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  evoque: { wb: 2.66, tyre: /^Tire$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  duster: { wb: 2.67, tyre: /^wheel_rubber$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /^varnish$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  enzo: { wb: 2.65, tyre: /mm_tyre$/, rim: /mm_wheel$/, disc: /mm_rotor$/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  // SRT Tomahawk X Vision GT (sohyalebret, CC BY 4.0): ruote già separate; i pannelli dell'aerodinamica attiva restano pezzi
  // a sé (nodi AERO_<pannello>_n) per aprirsi in frenata; via gli interni minuti (pedali, interruttori, display)
  tomahawk: { wb: 2.9, tyre: /^EXT_WHEEL$/, rim: /^OuterRIM$|^RIM$/, disc: /^Disc1?$/, paint: /^Carpaint$/,
    drop: /^Pedal_metal$|^Switch_|^STEER_|^DEGIT_|^FUEL$|^colorfullSwitch2$|^Colorfullswitch$|^Caliperlogo/, livery: /^PAINT$/, ratio: [0.35, 0.12], error: [0.001, 0.004],
    aero: [[/^10[267]_T_/, 'FL'], [/^11[1267]_T_/, 'RL'], [/^(94|96|123)_T_/, 'SP'], [/^1(19|21)_T_/, 'SD']] },
  // Safety car F1: Mercedes-AMG GT Black Series (DR1KING100K, CC BY 4.0), materiali sistemati da tools/prep_amgsc.mjs
  amgsc: { wb: 2.63, tyre: /^SC_TYRE$/, rim: /^SC_RIM$/, disc: /^SC_DISC$/, paint: /^SC_PAINT$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.14, 0.06], error: [0.001, 0.003] },
  mcf1: { wb: 2.718, tyre: /^tire(_side)?$/, rim: /^material_48$|^rimbolt$/, disc: /^brakedisk$/, paint: /^McLaren_F1_1993/, drop: /^floor$|^material$/, livery: /^PAINT$/, ratio: [0.35, 0.12], error: [0.002, 0.008] },
  // giro 6 delle stradali
  z432: { wb: 2.305, tyre: /mm_tyre/, rim: /mm_wheel/, disc: /mm_rotor/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  bmwm1: { wb: 2.56, tyre: /mm_tyre/, rim: /mm_wheel/, disc: /mm_rotor/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  camaro: { wb: 2.74, tyre: /mm_tyre/, rim: /mm_wheel/, disc: /mm_rotor/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  hakosuka: { wb: 2.57, tyre: /mm_tyre/, rim: /mm_wheel/, disc: /mm_rotor/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  diablo2: { wb: 2.65, tyre: /mm_tyre/, rim: /mm_wheel/, disc: /mm_rotor/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  m5f90: { wb: 2.982, tyre: /mm_tyre/, rim: /mm_wheel/, disc: /mm_rotor/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  m720s: { wb: 2.67, tyre: /mm_tyre/, rim: /mm_wheel/, disc: /mm_rotor/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  quattro: { wb: 2.524, tyre: /mm_tyre/, rim: /mm_wheel/, disc: /mm_rotor/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  m190e: { wb: 2.665, tyre: /^Material\.009$/, rim: /^Material\.007$/, disc: /^Material\.008$/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  townace: { wb: 2.65, tyre: /^Material\.009$/, rim: /^Material\.007$/, disc: /^Material\.008$/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  gt500: { wb: 2.74, tyre: /^Material\.007$/, rim: /^Material\.008$/, disc: /^Material\.009$/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  gto250: { wb: 2.4, tyre: /^Material\.009$/, rim: /^Material\.007$/, disc: /^Material\.008$/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  cobra: { wb: 2.29, tyre: /^Material\.007$/, rim: /^Material\.008$/, disc: /^Material\.009$/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  chall: { wb: 2.79, tyre: /^Material\.008$/, rim: /^Material\.007$/, disc: /^Material\.009$/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  isetta: { wb: 1.5, rotX: true, tyre: /^MAT_Tire_Tyre/, rim: /^MAT_Tire_Hub$/, disc: /^NESSUNO$/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.5, 0.2], error: [0.002, 0.008] },
  slr: { wb: 2.7, tyre: /mm_tyre/, rim: /mm_wheel/, disc: /mm_rotor/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  p918: { wb: 2.73, tyre: /mm_tyre/, rim: /mm_wheel/, disc: /mm_rotor/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  nsx: { wb: 2.53, tyre: /^Material\.006$/, rim: /^Material\.005$/, disc: /^Material\.007$/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  charger: { wb: 2.97, tyre: /^Material\.008$/, rim: /^Material\.007$/, disc: /^Material\.009$/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  s22b: { wb: 2.52, tyre: /^Material\.003$/, rim: /^wheel$/, disc: /^NESSUNO$/, paint: /^Material\.001$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.5, 0.2], error: [0.002, 0.008] },
  golf1: { wb: 2.4, tyre: /^tire$/, rim: /^vM_Rim_Main_Max1$/, disc: /^NESSUNO$/, paint: /^vM_CarPaint_Max1$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.5, 0.2], error: [0.002, 0.008] },
  beetle: { wb: 2.4, tyre: /^llanta$/, rim: /^vMAT_Tire_Hub_055$/, disc: /^vMAT_Tire_Disk_045$/, paint: /^vMAT_Volkswagen_Beetle_1968/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.35, 0.12], error: [0.002, 0.008] },
  express: { wb: 3.43, tyre: /^CGphong11SG1$/, rim: /^CGphong13SG1$/, disc: /^NESSUNO$/, paint: /^CGphong5SG1$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  g63: { wb: 2.85, tyre: /^MMercedesAMG_G63SUVRewardRecyc/, rim: /^rim_Mat$|^chrome_S$/, disc: /^NESSUNO$/, paint: /^M_Carpaint$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.35, 0.12], error: [0.002, 0.008] },
  delorean: { wb: 2.41, tyre: /^TimeBTTF_TimeMachine1_1985_Whe/, rim: /^DELOREANphong20SG1$/, disc: /^NESSUNO$/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.35, 0.12], error: [0.002, 0.008] },
  golf2: { wb: 2.475, tyre: /^tire$/, rim: /^material$/, disc: /^disk$/, paint: /^carpaint$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.5, 0.2], error: [0.002, 0.008] },
  e320: { wb: 2.833, tyre: /^tire1$/, rim: /^mMAT_Tire_Hub(1|_010)$/, disc: /^mMAT_Tire_Disk1$/, paint: /Sedan_2001_Metallic_Grey1$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.35, 0.12], error: [0.002, 0.008] },
  gtv6: { wb: 2.4, tyre: /^Material_10$/, rim: /^Material_11$|^outer_rim$/, disc: /^NESSUNO$/, paint: /^body$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.25, 0.08], error: [0.002, 0.008] },
  // giro 7 delle stradali
  polo11: { wb: 2.47, tyre: /^tyre$/, rim: /^rimC$/, disc: /^NESSUNO$/, paint: /^CarPaint$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.16, 0.06], error: [0.002, 0.008] },
  a4: { wb: 2.65, tyre: /^tyre$/, rim: /^material$/, disc: /^disk$/, paint: /^carpaint$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.5, 0.2], error: [0.002, 0.008] },
  bravo: { wb: 2.6, tyre: /^Carro_Pneu$/, rim: /^Carro_Roda$/, disc: /^NESSUNO$/, paint: /^Carro_Pintura$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.16, 0.06], error: [0.002, 0.008] },
  vwup: { wb: 2.0, tyre: /^wheel$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /^BodyPaint$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.5, 0.2], error: [0.002, 0.008] },
  twingo: { wb: 2.35, flip: true, tyre: /^object_0$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /^object_15$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.5, 0.2], error: [0.002, 0.008] },
  ka: { wb: 2.3, tyre: /^fh_tire$/, rim: /^fh_rim3$/, disc: /^NESSUNO$/, paint: /^fh_paint$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.5, 0.2], error: [0.002, 0.008] },
  c3: { wb: 2.46, tyre: /^tire_3___spec_1$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /^0131_Silver$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.5, 0.2], error: [0.002, 0.008] },
  p3008: { wb: 2.613, tyre: /^wheel\.001$/, rim: /^rims_black\.001$|^Chrome\.001$/, disc: /^NESSUNO$/, paint: /^CarPaint_Flip1$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.5, 0.2], error: [0.002, 0.008] },
  c15: { wb: 2.6, tyre: /^Color_009$/, rim: /^Color_004_2$/, disc: /^NESSUNO$/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.5, 0.2], error: [0.002, 0.008] },
  alfagt: { wb: 2.6, tyre: /^tire_01a$/, rim: /^am5eunew1_grey$/, disc: /^NESSUNO$/, paint: /^am5eunew1$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.5, 0.2], error: [0.002, 0.008] },
  smart: { wb: 1.867, tyre: /^Carro_Pneu$/, rim: /^Carro_Roda_1$/, disc: /^NESSUNO$/, paint: /^Carro_Pintura$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.16, 0.06], error: [0.002, 0.008] },
  a33: { wb: 2.35, tyre: /^Material_24$/, rim: /^material_45$/, disc: /^NESSUNO$/, paint: /^body$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.16, 0.06], error: [0.002, 0.008] },
  esprit: { wb: 2.42, tyre: /^tyre$/, rim: /^car_lotus_espritv8_2002_Meshri/, disc: /^disk$/, paint: /^carpaint$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.35, 0.12], error: [0.002, 0.008] },
  spider: { wb: 2.25, tyre: /^sidewall$|^tread$/, rim: /^Material_4$/, disc: /^NESSUNO$/, paint: /^body$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.16, 0.06], error: [0.002, 0.008] },
  montreal: { wb: 2.35, tyre: /^Material_111$/, rim: /^material$/, disc: /^NESSUNO$/, paint: /^body$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.16, 0.06], error: [0.002, 0.008] },
  db5: { wb: 2.49, tyre: /^tire$/, rim: /^material$|^inner_rim$|^outer_rim$|^wheel_black$/, disc: /^NESSUNO$/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.16, 0.06], error: [0.002, 0.008] },
  hellcat: { wb: 2.95, tyre: /Wheel1A_3D_3DWheel1A_Material1$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /Hellcat_2015Paint_Material1$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.16, 0.06], error: [0.002, 0.008] },
  p964: { wb: 2.272, tyre: /^PPorsche_911GT2_1993_Wheel1A_3/, rim: /^tMAT_Hub1$/, disc: /^tMAT_Disk1$/, paint: /^tMAT_Porsche_964_Turbo_Base1$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.35, 0.12], error: [0.002, 0.008] },
  jesko: { wb: 2.7, tyre: /mm_tyre/, rim: /mm_wheel/, disc: /^NESSUNO$/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.35, 0.12], error: [0.002, 0.008] },
  zr1: { wb: 2.71, tyre: /Wheel1A_3D_3DWheel2A_Material1$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /ZR1SH1_2018Paint_Material1$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.16, 0.06], error: [0.002, 0.008] },
  roma: { wb: 2.67, tyre: /Wheel1A_3D_3DWheel2A_Material$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /2020Paint_Material$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.16, 0.06], error: [0.002, 0.008] },
  eldorado: { wb: 3.302, tyre: /^Tire1Mtl$/, rim: /^Cap1Mtl$/, disc: /^NESSUNO$/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.35, 0.12], error: [0.002, 0.008] },
  owl: { wb: 2.75, tyre: /^TREAD$|^TWALL$/, rim: /^material$/, disc: /^DISC$/, paint: /^Body$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.35, 0.12], error: [0.002, 0.008] },
  tractor: { wb: 2.6, tyre: /^Shin$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.5, 0.2], error: [0.002, 0.008] },
  cayman: { wb: 2.484, tyre: /^Porsche_718CaymanGT4_2020_Whee/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /^Porsche_718CaymanGT4_2020Paint/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.16, 0.06], error: [0.002, 0.008] },
  // --- auto da rally (Sketchfab, CC BY 4.0): abitacolo e motore tolti
  // Toyota GR Yaris Rally1 2023 e Hyundai i20 N Rally1 (vecarz): ruote e carrozzeria nello stesso materiale -> ruote dai nodi
  yarisr1: { wb: 2.63, wheelNodes: /^Object_(11|14|17|20)$/, tyre: /^WHEEL_NODE$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /external_car_paint$/,
    drop: /cockpit|cabin2|internal_main|dials|engine/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  i20r1: { wb: 2.6, wheelNodes: /^Object_(57|59|61|63)$/, tyre: /^WHEEL_NODE$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /external_car_paint\.001$/,
    drop: /cockpit|cabin2|internal2|dials|engine|script_rt_dials|^puma_main$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  // Ford Puma Rally1 2021 (sohyalebret): muso lungo +X
  pumar1: { wb: 2.59, rotX: true, tyre: /^MI_Tm_Tread_Spare$/, rim: /^MI_Tm_Wheel$/, disc: /^NESSUNO$/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.14, 0.05], error: [0.005, 0.014] },
  // Skoda Fabia R5 (SenturyUK): gomme molto dettagliate
  fabiar5: { wb: 2.47, tyre: /^TIRES\.001$/, rim: /^mat_14$/, disc: /^NESSUNO$/, paint: /^Car_body$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.06, 0.025], error: [0.01, 0.025] },
  // Red Bull X2010 (Dave Love, CC BY 4.0): la Red Bull "senza regole" con la ventola; ruote = gomma, cerchio, disco
  x2010: { wb: 3.03, tyre: /^wheel1$/, rim: /^wheel2$/, disc: /^wheel3$/, paint: /^body$/, drop: /^int\d+$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  // Fiat Fiorino Natural Power (mod di BeamNG, Marcy_BeamNG_Lover, CC BY 4.0): una sola ruota all'origine, senza gomma
  // (la gomma 205/65 R15 la aggiunge tools/prep_fiorino.mjs); molto dettagliata
  // camion da corsa (Formula Truck / Copa Truck, LuizZed36 e BryanRodgers, CC BY 4.0): passo ~3,6 m, gomme 315/70 R22.5
  tman: { wb: 3.6, rotX: true, flip: true, tyre: /^trk_tyre_r227$/, rim: /^trk_rims_/, disc: /^discglow$/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.6, 0.25], error: [0.001, 0.004] },
  tmerc: { wb: 3.6, rotX: true, flip: true, tyre: /^trk_tyre_r227$/, rim: /^trk_rims_/, disc: /^discglow$/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.6, 0.25], error: [0.001, 0.004] },
  tscan: { wb: 3.6, flip: true, tint: [[/^trk_tyre/, [0.035, 0.035, 0.04, 1, 0, 0.9]], [/^trk_rims/, [0.78, 0.62, 0.18, 1, 0.8, 0.3]], [/chassis|ext_parts|stw/, [0.1, 0.1, 0.11, 1, 0.3, 0.6]], [/^wcwindow$/, [0.05, 0.06, 0.07, 0.3, 0, 0.05]], [/^wcdriver$/, [0.12, 0.14, 0.2]], [/^wchelmet$/, [0.95, 0.95, 0.95, 1, 0.2, 0.25]], [/^wcextra0$/, [0.05, 0.06, 0.07, 0.12, 0, 0.05]]], tyre: /^trk_tyre_r227$/, rim: /^trk_rims_/, disc: /^discglow$/, paint: /^wccarbody$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.6, 0.25], error: [0.001, 0.004] },
  // IndyCar Dallara IR-18 2023 Team Penske (amogusstrikesback2, CC BY 4.0): prima tools/prep_indy.mjs (un solo livello di dettaglio)
  indy: { wb: 3.05, tyre: /^Indy_2023_Tyres$/, rim: /^Indy_2023_Red_Ingame$/, disc: /^NESSUNO$/, paint: /^Body__0$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.6], error: [0.001, 0.004] },
  // F1 2026 (Dave Love, CC BY 4.0): una per squadra, con la livrea vera; via volante, cinture, display e led dell'abitacolo
  f1_mclaren: { wb: 3.262, tyre: /^(tyre_tread|tread_medium|TIRE_TREAD|tyre_sides|sidewall|TIRE_SIDES)/, rim: /wheel_hub|_wheel$/, disc: /^discs/, paint: /^NESSUNO$/,
    drop: /_sw|steeringwheel|cinture|lcd|LCD|^rtt_sw|^sw_|kers_|^cockpit|TAG_DRS|CLEARLED|clearled|rev_lights|vehicle_revs|indicator/, livery: /^PAINT$/, ratio: [0.22, 0.035], error: [0.001, 0.012] },
  f1_ferrari: { wb: 3.4, tyre: /^(tyre_tread|tread_medium|TIRE_TREAD|tyre_sides|sidewall|TIRE_SIDES)/, rim: /wheel_hub|_wheel$/, disc: /^discs/, paint: /^NESSUNO$/,
    drop: /_sw|steeringwheel|cinture|lcd|LCD|^rtt_sw|^sw_|kers_|^cockpit|TAG_DRS|CLEARLED|clearled|rev_lights|vehicle_revs|indicator/, livery: /^PAINT$/, ratio: [0.22, 0.035], error: [0.001, 0.012] },
  f1_mercedes: { wb: 3.405, tyre: /^(tyre_tread|tread_medium|TIRE_TREAD|tyre_sides|sidewall|TIRE_SIDES)/, rim: /wheel_hub|_wheel$/, disc: /^discs/, paint: /^NESSUNO$/,
    drop: /_sw|steeringwheel|cinture|lcd|LCD|^rtt_sw|^sw_|kers_|^cockpit|TAG_DRS|CLEARLED|clearled|rev_lights|vehicle_revs|indicator/, livery: /^PAINT$/, ratio: [0.22, 0.035], error: [0.001, 0.012] },
  f1_aston: { wb: 3.393, tyre: /^(tyre_tread|tread_medium|TIRE_TREAD|tyre_sides|sidewall|TIRE_SIDES)/, rim: /wheel_hub|_wheel$/, disc: /^discs/, paint: /^NESSUNO$/,
    drop: /_sw|steeringwheel|cinture|lcd|LCD|^rtt_sw|^sw_|kers_|^cockpit|TAG_DRS|CLEARLED|clearled|rev_lights|vehicle_revs|indicator/, livery: /^PAINT$/, ratio: [0.22, 0.035], error: [0.001, 0.012] },
  f1_williams: { wb: 3.41, tyre: /^(tyre_tread|tread_medium|TIRE_TREAD|tyre_sides|sidewall|TIRE_SIDES)/, rim: /wheel_hub|_wheel$/, disc: /^discs/, paint: /^NESSUNO$/,
    drop: /_sw|steeringwheel|cinture|lcd|LCD|^rtt_sw|^sw_|kers_|^cockpit|TAG_DRS|CLEARLED|clearled|rev_lights|vehicle_revs|indicator/, livery: /^PAINT$/, ratio: [0.22, 0.035], error: [0.001, 0.012] },
  f1_audi: { wb: 3.372, tyre: /^(tyre_tread|tread_medium|TIRE_TREAD|tyre_sides|sidewall|TIRE_SIDES)/, rim: /wheel_hub|_wheel$/, disc: /^discs/, paint: /^NESSUNO$/,
    drop: /_sw|steeringwheel|cinture|lcd|LCD|^rtt_sw|^sw_|kers_|^cockpit|TAG_DRS|CLEARLED|clearled|rev_lights|vehicle_revs|indicator/, livery: /^PAINT$/, ratio: [0.22, 0.035], error: [0.001, 0.012] },
  f1_haas: { wb: 3.41, tyre: /^(tyre_tread|tread_medium|TIRE_TREAD|tyre_sides|sidewall|TIRE_SIDES)/, rim: /wheel_hub|_wheel$/, disc: /^discs/, paint: /^NESSUNO$/,
    drop: /_sw|steeringwheel|cinture|lcd|LCD|^rtt_sw|^sw_|kers_|^cockpit|TAG_DRS|CLEARLED|clearled|rev_lights|vehicle_revs|indicator/, livery: /^PAINT$/, ratio: [0.22, 0.035], error: [0.001, 0.012] },
  f1_cadillac: { wb: 3.404, tyre: /^(tyre_tread|tread_medium|TIRE_TREAD|tyre_sides|sidewall|TIRE_SIDES)/, rim: /wheel_hub|_wheel$/, disc: /^discs/, paint: /^NESSUNO$/,
    drop: /_sw|steeringwheel|cinture|lcd|LCD|^rtt_sw|^sw_|kers_|^cockpit|TAG_DRS|CLEARLED|clearled|rev_lights|vehicle_revs|indicator/, livery: /^PAINT$/, ratio: [0.22, 0.035], error: [0.001, 0.012] },
  // Alpine A525 (2025, abuhossain844, CC BY 4.0): la 2026 non c'è; via anche meccanici, ombrello, portatile e telecamera
  f1_alpine: { wb: 3.6, tyre: /^(RTT_TIRE|RTT_TIRE_TREAD)$/, rim: /^RIM_BLURRED$|^hub_nut$/, disc: /^NESSUNO$/, paint: /^NESSUNO$/,
    drop: /_sw|steeringwheel|cinture|lcd|LCD|^rtt_sw|^sw_|kers_|^cockpit|TAG_DRS|CLEARLED|clearled|rev_lights|vehicle_revs|indicator|^RT_|Meccanico|umbrella|laptop|tvcam/, livery: /^PAINT$/, ratio: [0.22, 0.035], error: [0.001, 0.012] },
  // Racing Bulls VCARB 01 (2024, bachlamanh406, CC BY 4.0): ruote fuse nella carrozzeria e 840 mila triangoli.
  // Prima: tools/split_wheels.mjs (gomme = Material.003, cerchi = RIM_*), poi tools/simplify_uv.mjs (0,15 alta, 0,045 media)
  f1_rb: { wb: 3.6, flip: true, tyre: /^Material\.003$/, rim: /^RIM_/, disc: /^NESSUNO$/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [1, 1], error: [0.0001, 0.0001] },
  fiorino: { wb: 2.513, wheelNodes: /^Object_(161|162|163|354|355|356)$/, synth: { outer: 1, at: [-1.128, 1.385, 0.38, 0.70] }, tyre: /^TYRE_SYNTH$/, rim: /^WHEEL_NODE$/, disc: /^NESSUNO$/, paint: /^fiorino_main-effect$/,
    drop: /leather|interior|gauges|kicker|felt-effect|mechanical|euvan_engine/, livery: /^PAINT$/, bare: true, ratio: [0.06, 0.035], error: [0.003, 0.008] },
  // giro 8: modelli presi dal gioco con una sola ruota (vedi synth)
  panda3: { wb: 2.3, synth: { outer: 1 }, tint: AM5, tyre: /^tire_01a$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /^am5eu2$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.5, 0.2], error: [0.002, 0.008] },
  f500n: { wb: 2.3, synth: { outer: 1 }, tint: AM5, tyre: /^tire_01a$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /^am5eunew1$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.14, 0.05], error: [0.003, 0.012] },
  seicento: { wb: 2.2, synth: { outer: 1 }, tint: [...AM5, [/^am5eu22$/, [0.33, 0, 0]]], tyre: /^tire_01a$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /^am5eu22?$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.5, 0.2], error: [0.002, 0.008] },
  mito: { wb: 2.51, synth: { outer: 1 }, tint: AM5, tyre: /^tire_01a$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /^am5eunew1$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.14, 0.05], error: [0.003, 0.012] },
  aygo: { wb: 2.34, synth: { outer: 1 }, tint: AM5, tyre: /^tire_01a$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /^am5eunew1$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.5, 0.2], error: [0.002, 0.008] },
  yaris3: { wb: 2.51, synth: { outer: 1 }, tint: AM5, tyre: /^tire_01a$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /^am5eunew1$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.5, 0.2], error: [0.002, 0.008] },
  corolla18: { wb: 2.7, synth: { outer: 1 }, tint: AM5, tyre: /^tire_01a$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /^am5eu2$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.5, 0.2], error: [0.002, 0.008] },
  golf4: { wb: 2.51, tyre: /^TYRE_D$|^Material_tyres_audi_v3$/, rim: /^RIMS_BLACK$|^RIMS_BOLT$/, disc: /^NESSUNO$/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.14, 0.05], error: [0.003, 0.012] },
  a159: { wb: 2.7, synth: { outer: 1 }, tyre: /^brera_wheel-material$/, rim: /^est159_metal-material$/, disc: /^NESSUNO$/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.5, 0.2], error: [0.002, 0.008] },
  p107: { wb: 2.34, synth: { outer: 1 }, tint: AM5, tyre: /^tire_01a$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /^am5eunew1$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.5, 0.2], error: [0.002, 0.008] },
  ka2: { wb: 2.3, clip: [0.97, 2.0, 2.4], synth: { outer: 1 }, tint: AM5, tyre: /^tire_01a$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /^am5eunew1$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.5, 0.2], error: [0.002, 0.008] },
  transit: { wb: 2.93, synth: { outer: 1 }, tint: AM5, tyre: /^tire_01a$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /^am5eunew1$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.5, 0.2], error: [0.002, 0.008] },
  picanto: { wb: 2.37, synth: { outer: 1 }, tint: AM5, tyre: /^tire_01a$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /^am5eunew1$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.5, 0.2], error: [0.002, 0.008] },
  clio4: { wb: 2.59, synth: { outer: 1 }, tint: [[/^ClioIV_wheel$/, [0.12, 0.12, 0.13]]], tyre: /^ClioIV_wheel$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /^ClioIV_body$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.5, 0.2], error: [0.002, 0.008] },
  carisma: { wb: 2.55, rotX: true, flip: true, tyre: /^tire1$/, rim: /^metal1$/, disc: /^NESSUNO$/, paint: /^material_5$/, drop: /^edge_color/, livery: /^PAINT$/, ratio: [0.5, 0.2], error: [0.002, 0.008] },
  corsad: { wb: 2.51, tyre: /^tire1$/, rim: /^rim1$|^inner_rim1$/, disc: /^NESSUNO$/, paint: /^material_11$/, drop: /^edge_color/, livery: /^PAINT$/, ratio: [0.5, 0.2], error: [0.002, 0.008] },
  zafira: { wb: 2.69, tyre: /^Carro_Pneu$/, rim: /^Carro_Roda/, disc: /^NESSUNO$/, paint: /^Carro_Pintura$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  p206t: { wb: 2.44, tyre: /^Carro_Pneu$/, rim: /^Carro_Roda/, disc: /^NESSUNO$/, paint: /^Carro_Pintura$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.14, 0.05], error: [0.003, 0.012] },
  ptcruiser: { wb: 2.62, tyre: /^Carro_Pneu$/, rim: /^Carro_Roda/, disc: /^NESSUNO$/, paint: /^Carro_Pintura$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  corollah: { wb: 2.64, tyre: /^Carro_Pneu$/, rim: /^Carro_Roda/, disc: /^NESSUNO$/, paint: /^Carro_Pintura$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.14, 0.05], error: [0.003, 0.012] },
  megane06: { wb: 2.69, tyre: /^Carro_Pneu$/, rim: /^Carro_Roda/, disc: /^NESSUNO$/, paint: /^Carro_Pintura_?1?$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  bmw335t: { wb: 2.76, rotX: true, flip: true, tyre: /^tyre$/, rim: /^rims_1$/, disc: /^NESSUNO$/, paint: /^body_color$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  saab93: { wb: 2.675, rotX: true, flip: true, tyre: /^tyre$/, rim: /^rims_[12]$/, disc: /^NESSUNO$/, paint: /^body_color_1$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  bmw330: { wb: 2.76, rotX: true, flip: true, tyre: /^tyre$/, rim: /^rims_1$/, disc: /^NESSUNO$/, paint: /^body_color$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.14, 0.05], error: [0.003, 0.012] },
  camry06: { wb: 2.775, rotX: true, flip: true, tyre: /^tyre$/, rim: /^rims$/, disc: /^NESSUNO$/, paint: /^BODY_PAINT$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  punto11: { wb: 2.51, tyre: /^Carro_Pneu$/, rim: /^Carro_Roda/, disc: /^NESSUNO$/, paint: /^Carro_Pintura$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  newbeetle: { wb: 2.51, tyre: /^Carro_Pneu$/, rim: /^Carro_Roda/, disc: /^NESSUNO$/, paint: /^Carro_Pintura$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.14, 0.05], error: [0.003, 0.012] },
  // giro 9
  tucson15: { wb: 2.64, tyre: /^wheel_rubber$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /^varnish$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  q7: { wb: 3.0, tyre: /^wheel_rubber$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /^varnish$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  countryman: { wb: 2.67, tyre: /^wheel_rubber$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /^varnish$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  tt: { wb: 2.47, tyre: /^wheel_rubber$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /^varnish$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  hondae: { wb: 2.53, renorm: true, synth: { outer: 1 }, tint: [[/^fh_tire$/, [0.035, 0.035, 0.04, 1, 0, 0.9]], [/glass/, [0.04, 0.05, 0.06, 0.6, 0, 0.05]], [/^fh_rim/, [0.62, 0.62, 0.64, 1, 0.8, 0.35]]], tyre: /^fh_tire$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /^fh_paint$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  xclass: { wb: 3.15, renorm: true, synth: { outer: 1 }, tint: [[/^fh_tire$/, [0.035, 0.035, 0.04, 1, 0, 0.9]], [/glass/, [0.04, 0.05, 0.06, 0.6, 0, 0.05]], [/^fh_rim/, [0.62, 0.62, 0.64, 1, 0.8, 0.35]]], tyre: /^fh_tire$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /^fh_paint$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  fiestan: { wb: 2.49, synth: { outer: 1 }, tint: [[/^fh_tire$/, [0.035, 0.035, 0.04, 1, 0, 0.9]], [/glass/, [0.04, 0.05, 0.06, 0.6, 0, 0.05]], [/^fh_rim/, [0.62, 0.62, 0.64, 1, 0.8, 0.35]]], tyre: /^fh_tire$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /^fh_paint$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  kona: { wb: 2.6, notex: true, tyre: /Kona_EV_Tires$/, rim: /Kona_EV_Rims[12]$/, disc: /^NESSUNO$/, paint: /Kona_EV_CeramicBlue$/, drop: /^edge_color/, livery: /^PAINT$/, ratio: [0.1, 0.04], error: [0.004, 0.015] },
  nv200: { wb: 2.725, renorm: true, notex: true, tint: [[/^Carro_Pneu/, [0.035, 0.035, 0.04, 1, 0, 0.9]]], tyre: /^Carro_Pneu$/, rim: /^Carro_Roda/, disc: /^NESSUNO$/, paint: /^Carro_Pintura$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  sprinter19: { wb: 3.665, renorm: true, tyre: /^Tires$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /^CarPaint$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  forester: { wb: 2.615, rotX: true, flip: true, tyre: /^Tires$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /^Body_Color$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  a6c8: { wb: 2.924, flip: true, tyre: /^material_2$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /^Metallic$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  a4b5: { wb: 2.62, tyre: /^tyre1$/, rim: /^body_color1$/, disc: /^NESSUNO$/, paint: /^M_01___Default1$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.6, 0.3], error: [0.001, 0.004] },
  aclass: { wb: 2.42, renorm: true, notex: true, tint: [[/^Carro_Pneu/, [0.035, 0.035, 0.04, 1, 0, 0.9]]], tyre: /^Carro_Pneu$/, rim: /^Carro_Roda/, disc: /^NESSUNO$/, paint: /^Carro_Pintura$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.1, 0.04], error: [0.005, 0.02] },
  c4lounge: { wb: 2.71, tyre: /^Carro_Pneu$/, rim: /^Carro_Roda/, disc: /^NESSUNO$/, paint: /^Carro_Pintura$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  x3: { wb: 2.864, renorm: true, notex: true, tint: [[/^Carro_Pneu/, [0.035, 0.035, 0.04, 1, 0, 0.9]]], tyre: /^Carro_Pneu$/, rim: /^Carro_Roda/, disc: /^NESSUNO$/, paint: /^Carro_Pintura$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  fox: { wb: 2.465, renorm: true, notex: true, tint: [[/^Carro_Pneu/, [0.035, 0.035, 0.04, 1, 0, 0.9]]], tyre: /^Carro_Pneu$/, rim: /^Carro_Roda/, disc: /^NESSUNO$/, paint: /^Carro_Pintura$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.1, 0.04], error: [0.005, 0.02] },
  tonale: { wb: 2.636, renorm: true, notex: true, tint: [[/^Carro_Pneu/, [0.035, 0.035, 0.04, 1, 0, 0.9]]], tyre: /^Carro_Pneu$/, rim: /^Carro_Roda/, disc: /^NESSUNO$/, paint: /^Carro_Pintura$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.1, 0.04], error: [0.005, 0.02] },
  renegade: { wb: 2.57, renorm: true, notex: true, tint: [[/^Carro_Pneu/, [0.035, 0.035, 0.04, 1, 0, 0.9]]], tyre: /^Carro_Pneu$/, rim: /^Carro_Roda/, disc: /^NESSUNO$/, paint: /^Carro_Pintura$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.1, 0.04], error: [0.005, 0.02] },
  gla: { wb: 2.7, renorm: true, notex: true, tint: [[/^Carro_Pneu/, [0.035, 0.035, 0.04, 1, 0, 0.9]]], tyre: /^Carro_Pneu1?$/, rim: /^Carro_Roda/, disc: /^NESSUNO$/, paint: /^Carro_Pintura$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  cayenne: { wb: 2.855, rotX: true, flip: true, tyre: /^Tire$/, rim: /^rims_1$/, disc: /^NESSUNO$/, paint: /^body_paint_1$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  rav4: { wb: 2.69, renorm: true, notex: true, tyre: /^Tires$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /^Silver_Sky_Metallic$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  s60r: { wb: 2.715, renorm: true, tyre: /^Tyre$/, rim: /^chrome_rim$/, disc: /^NESSUNO$/, paint: /^body$/, drop: /^blur_rim$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  e500: { wb: 2.32, renorm: true, notex: true, tyre: /^Tires$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /^CarPaint$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  expert: { wb: 3.0, tyre: /^TXT_PNEU_2$/, rim: /^Color_A05_1$/, disc: /^NESSUNO$/, paint: /^M_0021_DarkRed$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.4, 0.15], error: [0.002, 0.008] },
  // giro 10
  veloster: { wb: 2.65, renorm: true, notex: true, tint: [[/^Carro_Pneu/, [0.035, 0.035, 0.04, 1, 0, 0.9]]], tyre: /^Carro_Pneu$/, rim: /^Carro_Roda/, disc: /^NESSUNO$/, paint: /^Carro_Pintura$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  v40n: { wb: 2.647, renorm: true, notex: true, tint: [[/^Carro_Pneu/, [0.035, 0.035, 0.04, 1, 0, 0.9]]], tyre: /^Carro_Pneu$/, rim: /^Carro_Roda/, disc: /^NESSUNO$/, paint: /^Carro_Pintura_1$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  x2: { wb: 2.67, renorm: true, notex: true, tint: [[/^Carro_Pneu/, [0.035, 0.035, 0.04, 1, 0, 0.9]]], tyre: /^Carro_Pneu$/, rim: /^Carro_Roda/, disc: /^NESSUNO$/, paint: /^Carro_Pintura$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  modely: { wb: 2.89, renorm: true, notex: true, tint: [[/^Carro_Pneu/, [0.035, 0.035, 0.04, 1, 0, 0.9]]], tyre: /^Carro_Pneu$/, rim: /^Carro_Roda/, disc: /^NESSUNO$/, paint: /^Carro_Pintura$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  stelvio: { wb: 2.818, tyre: /^EXT_tyre$/, rim: /^EXT_rim$|^wheel_badge/, disc: /^NESSUNO$/, paint: /^carPaint_int(_[01])?$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  imiev: { wb: 2.55, rotX: true, flip: true, tyre: /^tyre$/, rim: /^rims$/, disc: /^NESSUNO$/, paint: /^body_color$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  ml250: { wb: 2.915, rotX: true, flip: true, tyre: /^tyre$/, rim: /^rims$/, disc: /^NESSUNO$/, paint: /^body_color$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  rapid: { wb: 2.602, tyre: /Rapid__CN_Spec__Wheels1$/, rim: /Rapid__CN_Spec__Rims[12]$/, disc: /^NESSUNO$/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  fit09: { wb: 2.5, flip: true, tyre: /tire_j/, rim: /_wheel/, disc: /rotor_j/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  carens: { wb: 2.75, flip: true, tyre: /tire_j/, rim: /_wheel/, disc: /rotor_j/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  smax: { wb: 2.85, rotX: true, tyre: /^20in$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  primera: { wb: 2.6, flip: true, tyre: /tire_j/, rim: /_wheel/, disc: /^NESSUNO$/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  c32: { wb: 2.715, flip: true, tyre: /tire_j/, rim: /_wheel/, disc: /^NESSUNO$/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  sonata: { wb: 2.805, flip: true, tyre: /tire_j/, rim: /_wheel/, disc: /^NESSUNO$/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  galant: { wb: 2.635, flip: true, tyre: /tire_j/, rim: /_wheel/, disc: /^NESSUNO$/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  hilux05: { wb: 3.085, flip: true, tyre: /_18in$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  impala08: { wb: 2.807, rotX: true, tyre: /^18in_1$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  stinger: { wb: 2.905, flip: true, tyre: /tire_j/, rim: /_wheel/, disc: /rotor_j/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  gladiator: { wb: 3.488, flip: true, tyre: /tire_j/, rim: /_wheel/, disc: /^NESSUNO$/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  lx570: { wb: 2.85, flip: true, tyre: /tire_j/, rim: /_wheel/, disc: /rotor_j/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  z350: { wb: 2.65, tyre: /^tire\.|^tireback/, rim: /^wheel\./, disc: /^brakerotor/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  f150: { wb: 3.68, rotX: true, tyre: /^20in_offroad_3$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  e150: { wb: 3.505, flip: true, tyre: /_18in$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  verano: { wb: 2.685, rotX: true, tyre: /^16in$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  explorer16: { wb: 2.865, rotX: true, tyre: /^20in$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  magnum: { wb: 3.05, rotX: true, tyre: /^18in_4$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  escalade: { wb: 2.95, rotX: true, tyre: /^20in_offroad$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /^NESSUNO$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.8, 0.45], error: [0.001, 0.004] },
  // giro 11
  x4: { wb: 2.864, renorm: true, notex: true, tint: [[/^Carro_Pneu/, [0.035, 0.035, 0.04, 1, 0, 0.9]]], tyre: /^Carro_Pneu$/, rim: /^Carro_Roda/, disc: /^NESSUNO$/, paint: /^Carro_Pintura$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  x5: { wb: 2.933, rotX: true, flip: true, tyre: /^Tires$/, rim: /^rims___metal$/, disc: /^NESSUNO$/, paint: /^body_color$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  cls250: { wb: 2.874, rotX: true, flip: true, tyre: /^tyre$/, rim: /^rims_1$/, disc: /^NESSUNO$/, paint: /^body_color$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  model3n: { wb: 2.875, tyre: /^Tyre$/, rim: /^RIM_2$/, disc: /^NESSUNO$/, paint: /^ext_carpaint$/, drop: /^Rim_Blur/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  z4: { wb: 2.496, rotX: true, flip: true, tyre: /^tyre$/, rim: /^rims_01$|^rims_logo$/, disc: /^NESSUNO$/, paint: /^body_color$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  a4c: { wb: 2.38, tyre: /^EXT_Tyre$/, rim: /^Rim_F/, disc: /^NESSUNO$/, paint: /^EXT_Carpaint$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  b740: { wb: 3.21, rotX: true, flip: true, tyre: /^tires$/, rim: /^rims$/, disc: /^NESSUNO$/, paint: /^body_color$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  wrv: { wb: 2.555, tyre: /WR_V_RS_Tires$/, rim: /WR_V_RS_Rims1$/, disc: /^NESSUNO$/, paint: /WR_V_RS_Red_paint$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  swift04: { wb: 2.39, renorm: true, flip: true, tyre: /^wheel01$/, rim: /^rim_chrome$/, disc: /^NESSUNO$/, paint: /^body_color$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  s4b5: { wb: 2.607, tyre: /^CAR_tyre$/, rim: /^chrome_rim$|^inner_rim$|^outer_rim$/, disc: /^NESSUNO$/, paint: /^body$/, drop: /^RIMBLUR$|^blur_rim$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  rapide: { wb: 2.989, tyre: /^Tyre$/, rim: /^Rim_badge$/, disc: /^NESSUNO$/, paint: /^ext_carpaint$/, drop: /^blur_rim$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  qporte: { wb: 3.064, rotX: true, flip: true, tyre: /^Tires$/, rim: /^metal_rims$/, disc: /^NESSUNO$/, paint: /^Body_Color$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  dbx: { wb: 3.06, tyre: /^tyre$/, rim: /^rim_/, disc: /^NESSUNO$/, paint: /2019Paint_Material$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  jagmk2: { wb: 2.73, robustTyre: true, rotX: true, flip: true, tyre: /^rubber___tires$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /^body_color_mk2$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  s2: { wb: 2.546, tyre: /^Tyre$/, rim: /^chrome_rim$/, disc: /^NESSUNO$/, paint: /^body$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  alpinab3: { wb: 2.7, tyre: /^ext_tyre$/, rim: /^wheel_lod0/, disc: /^NESSUNO$/, paint: /^body_2$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  audiv8: { wb: 2.7, tyre: /^EXT_TYRES$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /^body$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  p911_64: { wb: 2.211, robustTyre: true, rotX: true, flip: true, tyre: /^rubber___tires$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /^body_color_911$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  rabbit: { wb: 2.4, flip: true, tyre: /^Tires$/, rim: /^wheel1$/, disc: /^NESSUNO$/, paint: /^Body_Color$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  comanche: { wb: 2.85, tyre: /^Pneus1$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /^remap__prim_env$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  fj40: { wb: 2.285, tyreYMax: 0.77, tyreZ: [-1.3, 1.6], tyre: /^M_3XE_TIRES$/, rim: /^WHEELS_3XE$/, disc: /^NESSUNO$/, paint: /^FJ_BODYPAINT2$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  etype: { wb: 2.44, rotX: true, flip: true, tyre: /^rubber___tires$/, rim: /^NESSUNO$/, disc: /^NESSUNO$/, paint: /^body_color_xke$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  sec560: { wb: 2.85, clip: [1.1, 1.8, 2.7], rotX: true, flip: true, tyre: /^tyre$/, rim: /^rims_1$/, disc: /^NESSUNO$/, paint: /^body_color_1$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  silvia: { wb: 2.475, flip: true, tyre: /^Tire$/, rim: /^Material\.001$/, disc: /^NESSUNO$/, paint: /^Primary_Body_Paint(\.001)?$/, drop: /^NESSUNO$/, livery: /^PAINT$/, ratio: [0.3, 0.1], error: [0.002, 0.008] },
  brz: { wb: 2.57, tyre: /^Tire_DUNROP_BRZ$/, rim: /^Wheel_BBS$/, disc: /^Brake_Disc$/, paint: /^Car_Body_WR_Blue$/,
    drop: /^Belt$|^CockPit_|^INT_NET$|^Interia_|^Lumirank$|^material$|^BackMoniter$|^InteriaLabel$|^SteeringShaft1$|^SeatBelt$|^Steering$|^Glass_In$|^Wheel_Blur1$/, livery: /^PAINT$/, ratio: [0.3, 0.08], error: [0.0012, 0.005] },
}[id];
const STEER = { nas: { m: /^black_trim$|^red_tape$/ }, f296: { m: /Steer|STEER/ }, mas: { m: /Steer/ }, amg: { m: /Steering_Wheel/ }, brz: { m: /^Steering$/ }, m4: { n: /SteeringWheel/, ratio: 0.15 }, amv: { n: /STEERING_WHEEL/ }, mcl: { n: /CarbonSteering/ }, ford: { m: /^mat_590$/ } }[id] || {};
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(src);
const root = doc.getRoot(), scene = root.getDefaultScene();
// (il volante può essere un nodo vuoto con la mesh in un figlio: il figlio prende il suo nome)
if (STEER.n) for (const n of root.listNodes()) if (STEER.n.test(n.getName() || '')) for (const c of n.listChildren()) if (c.getMesh()) c.setName(n.getName() + '_' + c.getName());
// stessa mesh usata da più nodi (es. una ruota ripetuta quattro volte): ognuno la sua copia, se no flatten/clearNodeTransform
// la metterebbero in un posto solo
{ const seen = new Set();
  for (const n of root.listNodes()) {
    const m = n.getMesh(); if (!m) continue;
    if (!seen.has(m)) { seen.add(m); continue; }
    const m2 = doc.createMesh(m.getName()); for (const p of m.listPrimitives()) m2.addPrimitive(p.clone()); n.setMesh(m2);
  } }
// ruote riconosciute dal nome del nodo (modelli in cui ruote e carrozzeria hanno lo stesso materiale):
// alle primitive di quei nodi un materiale suo, "WHEEL_NODE", che la configurazione usa come gomma
if (CFG.wheelNodes) {
  let wm = null, k = 0;
  for (const n of root.listNodes()) {
    if (!CFG.wheelNodes.test(n.getName() || '') || !n.getMesh()) continue;
    for (const p of n.getMesh().listPrimitives()) { const m0 = p.getMaterial(); wm = wm || (m0 ? m0.clone() : doc.createMaterial()).setName('WHEEL_NODE'); p.setMaterial(wm); k++; }
  }
  console.log('ruote dal nome del nodo: primitive', k);
}
// materiali vecchi (specular/glossiness): il gioco (three.js) li vuole metallic/roughness
if (root.listExtensionsUsed().some(e => e.extensionName === 'KHR_materials_pbrSpecularGlossiness')) await doc.transform(metalRough());
// pannelli mobili (aerodinamica attiva): nodi con un nome che il gioco riconosce (AERO_<pannello>_<n>)
if (CFG.aero) { let k = 0; for (const n of root.listNodes()) { if (!n.getMesh()) continue; for (const [re, key] of CFG.aero) if (re.test(n.getName() || '')) { n.setName(`AERO_${key}_${k++}`); break; } } console.log('pannelli aero', k); }
await doc.transform(flatten());
// colori corretti prima di unire i materiali uguali (Yaris: gomme grigie come le cromature, si unirebbero)
// materiali segnati trasparenti per sbaglio (carrozzeria della 2CV): pieni
if (CFG.opaque) for (const m of root.listMaterials()) if (CFG.opaque.test(m.getName())) m.setAlphaMode('OPAQUE');
if (CFG.tint) for (const m of root.listMaterials()) for (const [re, rgb] of CFG.tint) if (re.test(m.getName())) { m.setBaseColorFactor([rgb[0], rgb[1], rgb[2], rgb[3] ?? 1]); if (rgb[3] != null && rgb[3] < 1) m.setAlphaMode('BLEND'); if (rgb[4] != null) m.setMetallicFactor(rgb[4]); if (rgb[5] != null) m.setRoughnessFactor(rgb[5]); }
// primitive che condividono gli stessi vertici (OBJ/FBX convertiti: un oggetto con più materiali): ognuna la sua copia,
// se no le trasformazioni qui sotto si applicherebbero più volte agli stessi punti
{ const seen = new Set();
  for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) {
    for (const sem of p.listSemantics()) { const a = p.getAttribute(sem); if (seen.has(a)) p.setAttribute(sem, a.clone()); else seen.add(a); }
    const ix = p.getIndices(); if (ix) { if (seen.has(ix)) p.setIndices(ix.clone()); else seen.add(ix); }
  } }
if (CFG.kill) for (const mesh of root.listMeshes()) for (const p of [...mesh.listPrimitives()]) if (CFG.kill.test(p.getMaterial()?.getName() || '')) p.dispose();
for (const n of root.listNodes()) if (n.getMesh()) clearNodeTransform(n);
// trasformazioni delle texture (KHR_texture_transform, es. la livrea della RB8): si applicano alle UV
for (const m of root.listMaterials()) {
  const info = m.getBaseColorTextureInfo(), tt = info && info.getExtension('KHR_texture_transform');
  if (!tt) continue;
  const [sx, sy] = tt.getScale(), [ox, oy] = tt.getOffset(), r = tt.getRotation() || 0, set = tt.getTexCoord() ?? info.getTexCoord();
  const cr = Math.cos(r), sr = Math.sin(r), done = new Set();
  for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) {
    if (p.getMaterial() !== m) continue;
    const a = p.getAttribute('TEXCOORD_' + set); if (!a || done.has(a)) continue; done.add(a);
    const v = [];
    for (let i = 0; i < a.getCount(); i++) { a.getElement(i, v); const x = v[0] * sx, y = v[1] * sy; a.setElement(i, [cr * x + sr * y + ox, -sr * x + cr * y + oy]); }
    if (set !== 0) p.setAttribute('TEXCOORD_0', a);
  }
  info.setExtension('KHR_texture_transform', null);
  console.log('trasformazione UV applicata a', m.getName(), sx.toFixed(3), sy.toFixed(3), ox.toFixed(3), oy.toFixed(3));
}
// modelli con l'asse Z in alto (3ds Max): Y diventa la verticale
if (CFG.zup) for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) transformPrimitive(p, [1,0,0,0, 0,0,-1,0, 0,1,0,0, 0,0,0,1]);
if (CFG.flip) for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) transformPrimitive(p, [-1,0,0,0, 0,1,0,0, 0,0,-1,0, 0,0,0,1]);
if (CFG.rotX) for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) transformPrimitive(p, [0,0,1,0, 0,1,0,0, -1,0,0,0, 0,0,0,1]);
// una sola ruota all'origine (modelli presi da giochi che le posizionano da soli): quattro copie nei passaruota
// trovati sulla carrozzeria. Il passo vero (in metri) guida la ricerca degli assi.
if (CFG.synth) {
  const isW = p => { const n = p.getMaterial()?.getName() || ''; return CFG.tyre.test(n) || CFG.rim.test(n) || CFG.disc.test(n); };
  const wheel = [], P = [];
  for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) {
    const a = p.getAttribute('POSITION'), v = [];
    if (isW(p)) { wheel.push(p); continue; }
    for (let i = 0; i < a.getCount(); i++) { a.getElement(i, v); P.push([v[0], v[1], v[2]]); }
  }
  // ruota già al suo posto (una sola, di solito la posteriore sinistra): la si porta all'origine e se ne tiene la posizione
  let C0 = null;
  if (CFG.synth.placed) {
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (const p of wheel) { const a = p.getAttribute('POSITION'), v = []; for (let i = 0; i < a.getCount(); i++) { a.getElement(i, v); for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], v[c]); hi[c] = Math.max(hi[c], v[c]); } } }
    C0 = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
    const done = new Set();
    for (const p of wheel) { for (const sem of ['POSITION']) { const a = p.getAttribute(sem); if (done.has(a)) continue; done.add(a); }
      const np = p; for (const sem of np.listSemantics()) np.setAttribute(sem, np.getAttribute(sem).clone()); if (np.getIndices()) np.setIndices(np.getIndices().clone());
      transformPrimitive(np, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -C0[0], -C0[1], -C0[2], 1]); }
  }
  // raggio della gomma
  let R = 0, wx0 = 1e9, wx1 = -1e9;
  for (const p of wheel) { const a = p.getAttribute('POSITION'), v = []; for (let i = 0; i < a.getCount(); i++) { a.getElement(i, v); R = Math.max(R, Math.hypot(v[1], v[2])); wx0 = Math.min(wx0, v[0]); wx1 = Math.max(wx1, v[0]); } }
  // via i pezzi del mozzo rimasti all'origine nelle altre parti (sospensioni, freni del gioco)
  if (!C0) for (const mesh of root.listMeshes()) for (const p of [...mesh.listPrimitives()]) {
    if (wheel.includes(p)) continue;
    const parts = splitPrim(p, (x, y, z) => x > wx0 - 0.03 && x < wx1 + 0.03 && Math.hypot(y, z) < R * 1.02 ? 'HUB' : 'KEEP');
    if (!parts.HUB) { for (const q of Object.values(parts)) q.dispose(); continue; }
    if (parts.KEEP) mesh.addPrimitive(parts.KEEP);
    // i pezzi del cerchio (freni, mozzo, coprimozzo) girano con la ruota
    const m0 = p.getMaterial(), hm = m0 ? m0.clone().setName(m0.getName() + '_SYNTHRIM') : null;
    mesh.addPrimitive(parts.HUB.setMaterial(hm)); wheel.push(parts.HUB); p.dispose();
  }
  P.length = 0;
  for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) { if (wheel.includes(p)) continue; const a = p.getAttribute('POSITION'), v = []; for (let i = 0; i < a.getCount(); i++) { a.getElement(i, v); P.push([v[0], v[1], v[2]]); } }
  // per fette lungo z: il punto più basso dei fianchi (nei passaruota è alto)
  let X = 0, z0 = 1e9, z1 = -1e9; for (const v of P) { if (v[1] < 1.0) X = Math.max(X, Math.abs(v[0])); z0 = Math.min(z0, v[2]); z1 = Math.max(z1, v[2]); }
  const B = 0.02, nb = Math.ceil((z1 - z0) / B) + 1, lo = new Array(nb).fill(NaN);
  for (const v of P) if (Math.abs(v[0]) > X * 0.72 && v[1] < 1.2) { const b = Math.floor((v[2] - z0) / B); lo[b] = isNaN(lo[b]) ? v[1] : Math.min(lo[b], v[1]); }
  for (let i = 0; i < nb; i++) if (isNaN(lo[i])) { let k = 1; while (k < 20 && isNaN(lo[i - k]) && isNaN(lo[i + k])) k++; lo[i] = !isNaN(lo[i - k]) ? lo[i - k] : !isNaN(lo[i + k]) ? lo[i + k] : 0; }
  const win = Math.round(R * 1.4 / B), W = Math.round(CFG.wb / B);
  const score = c => { let s = 0, n = 0; for (let k = -win / 2; k <= win / 2; k++) { const i = Math.round(c + k); if (i >= 0 && i < nb) { s += lo[i]; n++; } } return n ? s / n : -1e9; };
  let best = -1e9, bi = 0; for (let i = 0; i + W < nb; i++) { const sc = score(i) + score(i + W); if (sc > best) { best = sc; bi = i; } }
  let zR = C0 ? (C0[2] < 0 ? C0[2] : C0[2] - CFG.wb) : z0 + bi * B, zF = zR + CFG.wb;
  const archTop = Math.min(score(bi), score(bi + W)) * 0.5 + Math.max(score(bi), score(bi + W)) * 0.5;
  let yc = C0 ? C0[1] : CFG.synth.y != null ? CFG.synth.y : archTop - R - (CFG.synth.gap ?? 0.04);
  // larghezza: il parafango attorno ai passaruota
  let xo = 0; for (const v of P) if (v[1] < archTop && (Math.abs(v[2] - zF) < R || Math.abs(v[2] - zR) < R)) xo = Math.max(xo, Math.abs(v[0]));
  let xc = C0 ? Math.abs(C0[0]) : xo - (CFG.synth.inset ?? 0.03) - (wx1 - (wx0 + wx1) / 2) - (CFG.synth.outer > 0 ? (wx0 + wx1) / 2 : -(wx0 + wx1) / 2);
  // la gomma è l'anello esterno: se non ha un suo colore scuro, la si annerisce
  if (CFG.synth.darkTyre) for (const p of wheel) { const a = p.getAttribute('POSITION'), v = []; let rmin = 1e9; for (let i = 0; i < a.getCount(); i++) { a.getElement(i, v); rmin = Math.min(rmin, Math.hypot(v[1], v[2])); }
    if (rmin > R * 0.6 && p.getMaterial()) p.setMaterial(p.getMaterial().clone().setName(p.getMaterial().getName() + '_TYRE').setBaseColorFactor([0.035, 0.035, 0.04, 1]).setMetallicFactor(0).setRoughnessFactor(0.9).setBaseColorTexture(null)); }
  // posizioni misurate a mano (dove i passaruota non si trovano da soli): [asse posteriore z, anteriore z, centro y, centro x]
  if (CFG.synth.at) { [zR, zF, yc, xc] = CFG.synth.at; }
  console.log('ruote sintetiche: R', R.toFixed(3), 'assi', zR.toFixed(2), zF.toFixed(2), 'centro y', yc.toFixed(2), 'x', xc.toFixed(2));
  const sx = C0 ? (Math.sign(C0[0]) || 1) : CFG.synth.outer || 1;
  for (const p of wheel) {
    const mesh = p.listParents().find(x => x.propertyType === 'Mesh');
    for (const [side, z] of [[1, zF], [-1, zF], [1, zR], [-1, zR]]) {
      const np = p.clone();
      for (const sem of p.listSemantics()) np.setAttribute(sem, p.getAttribute(sem).clone());
      if (p.getIndices()) np.setIndices(p.getIndices().clone());
      // lato sinistro (x>0) con la faccia esterna verso +x; lato destro girato di 180° attorno alla verticale
      const r = side * sx;
      transformPrimitive(np, [r, 0, 0, 0, 0, 1, 0, 0, 0, 0, r, 0, side * xc, yc, z, 1]);
      mesh.addPrimitive(np);
    }
    p.dispose();
  }
}
// abitacolo: i materiali tolti dalla carrozzeria (o, se non hanno nomi utili, i pezzi dentro la scatola dell'abitacolo)
const inCab = p => { if (!CFG.cab) return false; const a = p.getAttribute('POSITION'), v = []; let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let i = 0; i < a.getCount(); i += 7) { a.getElement(i, v); for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], v[c]); hi[c] = Math.max(hi[c], v[c]); } }
  const B = CFG.cab; return lo[0] > B[0] && hi[0] < B[1] && lo[1] > B[2] && hi[1] < B[3] && lo[2] > B[4] && hi[2] < B[5]; };
const isInt = p => { const n = p.getMaterial()?.getName() || ''; return CFG.cab ? inCab(p) && !CFG.tyre.test(n) && !CFG.paint.test(n) && !/Window|Glass/i.test(n) : CFG.drop.test(n); };
for (const mesh of root.listMeshes()) for (const p of [...mesh.listPrimitives()]) if (INT ? !(isInt(p) || CFG.tyre.test(p.getMaterial()?.getName() || '')) : CFG.drop.test(p.getMaterial()?.getName() || '')) p.dispose();
for (const m of root.listMaterials()) if (CFG.paint.test(m.getName())) m.setName('PAINT').setExtras({ paint: 1 });     // (extras: la deduplica non la fonde con un materiale uguale)
for (const m of root.listMaterials()) {
  for (const e of m.listExtensions()) m.setExtension(e.extensionName, null);
  if (m.getEmissiveTexture()) m.setEmissiveFactor([0, 0, 0]);     // (senza la sua texture, la luce "piena" renderebbe tutto bianco)
  m.setNormalTexture(null); m.setMetallicRoughnessTexture(null); m.setOcclusionTexture(null); m.setEmissiveTexture(null);
}
for (const e of root.listExtensionsUsed()) if (e.extensionName !== 'KHR_mesh_quantization') e.dispose();
const matOf = p => p.getMaterial()?.getName() || '';
// via le primitive delle ruote mosse finte
if (!INT) for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) if (CFG.drop.test(matOf(p))) p.dispose();
// assi dalle gomme
let pts = [];
for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) if (CFG.tyre.test(matOf(p))) {
  const a = p.getAttribute('POSITION'), v = [];
  for (let i = 0; i < a.getCount(); i++) { a.getElement(i, v); pts.push([...v]); }
}
let zmin = 1e9, zmax = -1e9, ymin = 1e9;
for (const v of pts) { zmin = Math.min(zmin, v[2]); zmax = Math.max(zmax, v[2]); ymin = Math.min(ymin, v[1]); }
// gomme nello stesso materiale della carrozzeria (si trovano le ruote dai cerchi): il suolo vero lo dice la configurazione
if (CFG.ground != null) ymin = Math.min(ymin, CFG.ground);
const zc = (zmin + zmax) / 2;
const zF = (() => { let a = 1e9, b = -1e9; for (const v of pts) if (v[2] > zc) { a = Math.min(a, v[2]); b = Math.max(b, v[2]); } return (a + b) / 2; })();
const zR = (() => { let a = 1e9, b = -1e9; for (const v of pts) if (v[2] < zc) { a = Math.min(a, v[2]); b = Math.max(b, v[2]); } return (a + b) / 2; })();
let xs = 0; for (const v of pts) xs = Math.max(xs, Math.abs(v[0]));
const S = CFG.wb / (zF - zR), zMid = (zF + zR) / 2;
let xc = 0; { let a = 1e9, b = -1e9; for (const v of pts) { a = Math.min(a, v[0]); b = Math.max(b, v[0]); } xc = (a + b) / 2; }
console.log(id, 'scala', S.toFixed(4), 'assi', zF.toFixed(2), zR.toFixed(2), 'centro x', xc.toFixed(2));
const M = [S,0,0,0, 0,S,0,0, 0,0,S,0, -xc * S,-ymin * S,-zMid * S,1];
for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) transformPrimitive(p, M);
if (INT) {
  // via le gomme (servivano solo per la scala); il volante in nodi suoi ("STEER_n") per farlo girare
  for (const mesh of root.listMeshes()) for (const p of [...mesh.listPrimitives()]) if (CFG.tyre.test(matOf(p))) p.dispose();
  let k = 0;
  for (const n of [...root.listNodes()]) {
    const mesh = n.getMesh(); if (!mesh) continue;
    for (const p of [...mesh.listPrimitives()]) {
      if (!((STEER.m && STEER.m.test(matOf(p))) || (STEER.n && STEER.n.test(n.getName() || '')))) continue;
      const sn = doc.createNode('STEER_' + k++).setMesh(doc.createMesh('STEER')); scene.addChild(sn);
      mesh.removePrimitive(p); sn.getMesh().addPrimitive(p);
    }
  }
  console.log('volante: primitive', k);
  await doc.transform(dedup(), prune(), weld(), simplify({ simplifier: MeshoptSimplifier, ratio: (STEER.ratio || 0.35) * 0.6, error: 0.0015 }), prune());
  for (const t of root.listTextures()) {
    const meta = await sharp(Buffer.from(t.getImage())).metadata(), sc = Math.min(1, 384 / Math.max(meta.width, meta.height));
    const pipe = sharp(Buffer.from(t.getImage())).resize(Math.max(1, Math.round(meta.width * sc)), Math.max(1, Math.round(meta.height * sc)));
    t.setImage(meta.hasAlpha ? await pipe.png({ compressionLevel: 9 }).toBuffer() : await pipe.jpeg({ quality: 80 }).toBuffer()).setMimeType(meta.hasAlpha ? 'image/png' : 'image/jpeg');
  }
  let tris = 0; for (const m of root.listMeshes()) for (const p of m.listPrimitives()) tris += (p.getIndices() ? p.getIndices().getCount() : p.getAttribute('POSITION').getCount()) / 3;
  console.log('abitacolo triangoli', tris);
  await io.write(out, doc);
  process.exit(0);
}
// ruote in quattro (per triangolo, dal quadrante del baricentro)
function splitPrim(p, keyOf) {
  const pos = p.getAttribute('POSITION'), idx = p.getIndices();
  const n = idx ? idx.getCount() : pos.getCount(), get = i => idx ? idx.getScalar(i) : i;
  const groups = {}, v = [0, 0, 0];
  for (let t = 0; t < n; t += 3) {
    let cx = 0, cy = 0, cz = 0, ax = 0;
    for (let q = 0; q < 3; q++) { pos.getElement(get(t + q), v); cx += v[0] / 3; cy += v[1] / 3; cz += v[2] / 3; ax = Math.max(ax, Math.abs(v[0])); }
    const k = keyOf(cx, cy, cz, ax); (groups[k] || (groups[k] = [])).push(get(t), get(t + 1), get(t + 2));
  }
  const res = {};
  for (const [k, list] of Object.entries(groups)) {
    const remap = new Map(), order = [], ni = new Uint32Array(list.length);
    list.forEach((vi, i) => { if (!remap.has(vi)) { remap.set(vi, order.length); order.push(vi); } ni[i] = remap.get(vi); });
    const np = doc.createPrimitive().setMaterial(p.getMaterial()).setMode(p.getMode());
    for (const sem of p.listSemantics()) {
      const a = p.getAttribute(sem), sz = a.getElementSize(), arr = new (a.getArray().constructor)(order.length * sz), el = [];
      order.forEach((vi, i) => { a.getElement(vi, el); for (let c = 0; c < sz; c++) arr[i * sz + c] = el[c]; });
      np.setAttribute(sem, doc.createAccessor().setType(a.getType()).setArray(arr).setNormalized(a.getNormalized()).setBuffer(a.getBuffer()));
    }
    np.setIndices(doc.createAccessor().setType('SCALAR').setArray(ni).setBuffer(pos.getBuffer()));
    res[k] = np;
  }
  return res;
}
// pezzi sparsi lontano dalla vettura (file con oggetti in più): via i triangoli fuori dalla scatola [x, y, z]
if (CFG.clip) { const [cx, cy, cz] = CFG.clip;
  for (const mesh of root.listMeshes()) for (const p of [...mesh.listPrimitives()]) {
    const parts = splitPrim(p, (x, y, z, ax) => ax < cx && y > -0.05 && y < cy && Math.abs(z) < cz ? 'IN' : 'OUT');
    if (!parts.OUT) { for (const q of Object.values(parts)) q.dispose(); continue; }
    if (parts.IN) mesh.addPrimitive(parts.IN); parts.OUT.dispose(); p.dispose();
  } }
// limiti delle gomme (dopo la scala): solo le parti dentro la ruota diventano ruota
const tyreBox = { LF: null, RF: null, LR: null, RR: null };
for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) if (CFG.tyre.test(matOf(p))) {
  const a = p.getAttribute('POSITION'), v = [];
  for (let i = 0; i < a.getCount(); i++) {
    a.getElement(i, v); if ((CFG.tyreYMax != null && v[1] > CFG.tyreYMax) || (CFG.tyreZ && (v[2] < CFG.tyreZ[0] || v[2] > CFG.tyreZ[1]))) continue;   // (ruota di scorta in alto)
    const k = (v[2] > 0 ? 'F' : 'R'), w = (v[0] > 0 ? 'L' : 'R') + k;
    const b = tyreBox[w] || (tyreBox[w] = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9]);
    b[0] = Math.min(b[0], v[0]); b[1] = Math.max(b[1], v[0]); b[2] = Math.min(b[2], v[1]); b[3] = Math.max(b[3], v[1]); b[4] = Math.min(b[4], v[2]); b[5] = Math.max(b[5], v[2]);
  }
}
// gomme "sporche" (guarnizioni dei passaruota, ruota di scorta nello stesso materiale): la ruota vera parte dal punto
// d'appoggio a terra e sale lungo la verticale dell'asse finché la gomma è continua
if (CFG.robustTyre) {
  // pezzi di gomma collegati (vertici uguali entro 1 mm): la ruota è il pezzo che tocca terra, più i pezzi dentro la sua scatola
  const pts = [], par = [], key = new Map();
  const find = a => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
  const id = v => { const k = v.map(x => Math.round(x * 1000)).join(','); let n = key.get(k); if (n == null) { n = pts.length; pts.push([...v]); par.push(n); key.set(k, n); } return n; };
  for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) if (CFG.tyre.test(matOf(p))) {
    const a = p.getAttribute('POSITION'), idx = p.getIndices(), n = idx ? idx.getCount() : a.getCount(), v = [];
    for (let t = 0; t + 2 < n; t += 3) { const q = []; for (let k = 0; k < 3; k++) { a.getElement(idx ? idx.getScalar(t + k) : t + k, v); q.push(id(v)); } par[find(q[1])] = find(q[0]); par[find(q[2])] = find(q[0]); }
  }
  const comp = new Map();
  pts.forEach((v, i) => { const r = find(i); const b = comp.get(r) || [1e9, -1e9, 1e9, -1e9, 1e9, -1e9]; for (let c = 0; c < 3; c++) { b[c * 2] = Math.min(b[c * 2], v[c]); b[c * 2 + 1] = Math.max(b[c * 2 + 1], v[c]); } comp.set(r, b); });
  const boxes = [...comp.values()];
  for (const w of ['LF', 'RF', 'LR', 'RR']) {
    const inQ = b => { const cx = (b[0] + b[1]) / 2, cz = (b[4] + b[5]) / 2; return (cx > 0) === (w[0] === 'L') && (cz > 0) === (w[1] === 'F'); };
    const mine = boxes.filter(inQ); if (!mine.length) continue;
    const base = mine.reduce((a, b) => b[2] < a[2] - 0.005 || (Math.abs(b[2] - a[2]) <= 0.005 && (b[3] - b[2]) > (a[3] - a[2])) ? b : a);
    const B = [...base];
    for (const b of mine) { const c = [(b[0] + b[1]) / 2, (b[2] + b[3]) / 2, (b[4] + b[5]) / 2]; if (b !== base && c[0] > base[0] - 0.05 && c[0] < base[1] + 0.05 && c[1] > base[2] && c[1] < base[3] && c[2] > base[4] && c[2] < base[5]) for (let k = 0; k < 6; k++) B[k] = k % 2 ? Math.max(B[k], b[k]) : Math.min(B[k], b[k]); }
    tyreBox[w] = B; console.log('gomma', w, 'alta', (B[3] - B[2]).toFixed(3), 'lunga', (B[5] - B[4]).toFixed(3), 'pezzi', mine.length);
  }
}
const inWheel = (x, y, z) => { for (const [w, b] of Object.entries(tyreBox)) if (b && x > b[0] - 0.02 && x < b[1] + 0.02 && y > b[2] - 0.02 && y < b[3] + 0.02 && z > b[4] - 0.02 && z < b[5] + 0.02) return w; return null; };
const wheelNodes = {};
for (const n of [...root.listNodes()]) {
  const mesh = n.getMesh(); if (!mesh) continue;
  for (const p of [...mesh.listPrimitives()]) {
    const mn = matOf(p), kind = CFG.tyre.test(mn) ? 'TIRE' : CFG.rim.test(mn) || /_SYNTHRIM$/.test(mn) ? 'RIM' : CFG.disc.test(mn) ? 'DISC' : null;
    if (!kind) continue;
    const parts = splitPrim(p, (x, y, z) => inWheel(x, y, z) || 'BODY');
    for (const [w, np] of Object.entries(parts)) {
      const name = w === 'BODY' ? 'BODY_' + kind : `WHEEL_${w}_${kind}`;
      if (!wheelNodes[name]) { const node = doc.createNode(name).setMesh(doc.createMesh(name)); scene.addChild(node); wheelNodes[name] = node; }
      wheelNodes[name].getMesh().addPrimitive(np);
    }
    p.dispose();
  }
}
for (const w of ['LF', 'RF', 'LR', 'RR']) { const b = tyreBox[w]; console.log(w, b.map(v => v.toFixed(2)).join(' ')); }
// gomme rifatte leggere (le originali hanno decine di migliaia di triangoli l'una)
if (CFG.newTyres) {
  const tyreMat = doc.createMaterial('TIRE_GEN').setBaseColorFactor([0.045, 0.045, 0.05, 1]).setRoughnessFactor(0.9).setMetallicFactor(0).setDoubleSided(true);
  const buf = root.listBuffers()[0];
  for (const w of ['LF', 'RF', 'LR', 'RR']) {
    const node = wheelNodes[`WHEEL_${w}_TIRE`], b = tyreBox[w];
    const cx = (b[0] + b[1]) / 2, cy = (b[2] + b[3]) / 2, cz = (b[4] + b[5]) / 2;
    const R = (b[3] - b[2]) / 2, hw = (b[1] - b[0]) / 2, r0 = R * 0.62, sh = 0.035;
    const prof = [[r0, -hw * 0.94], [R - sh * 1.6, -hw], [R - sh * 0.45, -hw + sh * 0.25], [R - sh * 0.1, -hw + sh * 0.7], [R, -hw + sh * 1.4], [R, hw - sh * 1.4], [R - sh * 0.1, hw - sh * 0.7], [R - sh * 0.45, hw - sh * 0.25], [R - sh * 1.6, hw], [r0, hw * 0.94]];
    const SEG = LOW ? 32 : 56, P = [], N = [], I = [];
    for (let i = 0; i <= SEG; i++) {
      const a = i / SEG * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      prof.forEach(([r, ax], j) => {
        P.push(cx + ax, cy + r * ca, cz + r * sa);
        const pr = prof[Math.max(0, j - 1)], nx = prof[Math.min(prof.length - 1, j + 1)];
        const dr = nx[0] - pr[0], da = nx[1] - pr[1], l = Math.hypot(dr, da) || 1;
        N.push(-dr / l, (da / l) * ca, (da / l) * sa);
      });
    }
    const K = prof.length;
    for (let i = 0; i < SEG; i++) for (let j = 0; j < K - 1; j++) { const a = i * K + j, c = a + K; I.push(a, c, a + 1, a + 1, c, c + 1); }
    const prim = doc.createPrimitive().setMaterial(tyreMat)
      .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(P)).setBuffer(buf))
      .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(new Float32Array(N)).setBuffer(buf))
      .setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(I)).setBuffer(buf));
    const mesh = node.getMesh(); for (const q of mesh.listPrimitives()) q.dispose(); mesh.addPrimitive(prim);
  }
}
// modelli a triangoli staccati (ogni faccia con le sue normali): senza normali i vertici si uniscono e si possono semplificare;
// le normali si rifanno dopo (lisce dentro i pezzi, spigoli vivi oltre ~40°)
// senza texture (servivano solo a pezzetti): via anche le coordinate, così i vertici si saldano
if (CFG.notex) for (const m of root.listMaterials()) { if (m.getBaseColorTexture() && CFG.tyre.test(m.getName())) m.setBaseColorFactor([0.035, 0.035, 0.04, 1]).setRoughnessFactor(0.9).setMetallicFactor(0); m.setBaseColorTexture(null); }
if (CFG.renorm) for (const m of root.listMeshes()) for (const p of m.listPrimitives()) { p.setAttribute('NORMAL', null); if (!p.getMaterial()?.getBaseColorTexture()) p.setAttribute('TEXCOORD_0', null); }
// modelli senza texture con le facce staccate (normali per faccia): via normali e UV, così i vertici si saldano
// e la semplificazione funziona; poi le normali lisce si ricalcolano
if (CFG.bare) for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) for (const sem of p.listSemantics()) if (sem !== 'POSITION') p.setAttribute(sem, null);
await doc.transform(dedup(), prune(), weld(), simplify({ simplifier: MeshoptSimplifier, ratio: CFG.ratio ? CFG.ratio[LOW ? 1 : 0] : LOW ? 0.22 : 0.5, error: CFG.error ? CFG.error[LOW ? 1 : 0] : LOW ? 0.002 : 0.0008 }), prune());
if (CFG.bare) await doc.transform(normals({ overwrite: true }));
if (CFG.renorm) for (const m of root.listMeshes()) for (const p of m.listPrimitives()) {
  const pos = p.getAttribute('POSITION'), idx = p.getIndices(), n = pos.getCount(), N = new Float32Array(n * 3), a = [], b = [], c = [];
  for (let t = 0; t < idx.getCount(); t += 3) {
    const i0 = idx.getScalar(t), i1 = idx.getScalar(t + 1), i2 = idx.getScalar(t + 2);
    pos.getElement(i0, a); pos.getElement(i1, b); pos.getElement(i2, c);
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const i of [i0, i1, i2]) { N[i * 3] += nx; N[i * 3 + 1] += ny; N[i * 3 + 2] += nz; }
  }
  for (let i = 0; i < n; i++) { const l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1; N[i * 3] /= l; N[i * 3 + 1] /= l; N[i * 3 + 2] /= l; }
  p.setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(N).setBuffer(pos.getBuffer()));
}
for (const t of root.listTextures()) {
  const users = t.listParents().filter(p => p.getName && p.getName()).map(p => p.getName()).join(' ');
  const big = CFG.livery.test(users);
  const max = big ? (LOW ? 512 : 1024) : (LOW ? 256 : CFG.small || 512);
  const meta = await sharp(Buffer.from(t.getImage())).metadata();
  const s = Math.min(1, max / Math.max(meta.width, meta.height));
  const pipe = sharp(Buffer.from(t.getImage())).resize(Math.max(1, Math.round(meta.width * s)), Math.max(1, Math.round(meta.height * s)));
  if (meta.hasAlpha) {
    const st = await sharp(Buffer.from(t.getImage())).stats();
    if (st.channels[3] && st.channels[3].min < 250) { t.setImage(await pipe.png({ compressionLevel: 9 }).toBuffer()).setMimeType('image/png'); continue; }
  }
  t.setImage(await pipe.removeAlpha().jpeg({ quality: big ? 88 : 80 }).toBuffer()).setMimeType('image/jpeg');
  if (t.getURI()) t.setURI(t.getURI().replace(/\.png$/i, '.jpg'));
}
// (modelli senza texture: vertici saldati alla fine, file molto più leggero)
if (CFG.bare) {
  // saldatura fatta a mano: vertici uguali (al decimo di millimetro) diventano uno solo, con gli indici
  for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) {
    p.setAttribute('NORMAL', null);
    const P = p.getAttribute('POSITION'), I = p.getIndices(), n = I ? I.getCount() : P.getCount();
    const map = new Map(), pos = [], idx = new Uint32Array(n), v = [];
    for (let k = 0; k < n; k++) {
      P.getElement(I ? I.getScalar(k) : k, v);
      const key = Math.round(v[0] * 1e4) + ',' + Math.round(v[1] * 1e4) + ',' + Math.round(v[2] * 1e4);
      let j = map.get(key); if (j == null) { j = pos.length / 3; map.set(key, j); pos.push(v[0], v[1], v[2]); }
      idx[k] = j;
    }
    const buf = root.listBuffers()[0];
    // normali: per ogni angolo del triangolo la media delle facce attorno che non piegano più di 40° (spigoli netti,
    // superfici curve lisce); poi un vertice per ogni coppia posizione + normale
    const nf = n / 3, fn = new Float32Array(n), adj = Array.from({ length: pos.length / 3 }, () => []);
    for (let f = 0; f < nf; f++) {
      const a = idx[3 * f] * 3, b = idx[3 * f + 1] * 3, c = idx[3 * f + 2] * 3;
      const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], wx = pos[c] - pos[a], wy = pos[c + 1] - pos[a + 1], wz = pos[c + 2] - pos[a + 2];
      let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const ar = Math.hypot(nx, ny, nz) || 1e-12;
      fn[3 * f] = nx / ar; fn[3 * f + 1] = ny / ar; fn[3 * f + 2] = nz / ar; fn.ar = fn.ar || new Float32Array(nf); fn.ar[f] = ar;
      for (let q = 0; q < 3; q++) adj[idx[3 * f + q]].push(f);
    }
    const COS = Math.cos(40 * Math.PI / 180), P2 = [], N2 = [], I2 = new Uint32Array(n), key2 = new Map();
    for (let f = 0; f < nf; f++) for (let q = 0; q < 3; q++) {
      const vi = idx[3 * f + q]; let sx = 0, sy = 0, sz = 0;
      for (const g of adj[vi]) { const d = fn[3 * f] * fn[3 * g] + fn[3 * f + 1] * fn[3 * g + 1] + fn[3 * f + 2] * fn[3 * g + 2]; if (d >= COS) { const w = fn.ar[g]; sx += fn[3 * g] * w; sy += fn[3 * g + 1] * w; sz += fn[3 * g + 2] * w; } }
      const l = Math.hypot(sx, sy, sz) || 1; sx /= l; sy /= l; sz /= l;
      const k = vi + ':' + Math.round(sx * 50) + ',' + Math.round(sy * 50) + ',' + Math.round(sz * 50);
      let j = key2.get(k); if (j == null) { j = P2.length / 3; key2.set(k, j); P2.push(pos[vi * 3], pos[vi * 3 + 1], pos[vi * 3 + 2]); N2.push(sx, sy, sz); }
      I2[3 * f + q] = j;
    }
    p.setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(new Float32Array(N2)).setBuffer(buf));
    p.setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(P2)).setBuffer(buf));
    p.setIndices(doc.createAccessor().setType('SCALAR').setArray(P2.length / 3 < 65536 ? Uint16Array.from(I2) : I2).setBuffer(buf));
  }
  await doc.transform(prune());
}
const all = getBounds(scene);
let tris = 0; for (const m of root.listMeshes()) for (const p of m.listPrimitives()) tris += (p.getIndices() ? p.getIndices().getCount() : p.getAttribute('POSITION').getCount()) / 3;
console.log('ingombro', all.min.map(v => v.toFixed(2)).join(' '), '|', all.max.map(v => v.toFixed(2)).join(' '), 'triangoli', tris, 'materiali', root.listMaterials().map(m => m.getName()).join(','));
await io.write(out, doc);
