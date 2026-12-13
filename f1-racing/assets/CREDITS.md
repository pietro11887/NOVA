# Crediti dei modelli 3D

**Porsche 992 GT3 R** — autore: [MattDoesBlender](https://sketchfab.com/MattDoesBlender)
Fonte: https://sketchfab.com/3d-models/porsche-992-gt3-r-03ea07f7972648aa9350853b2a1a942a
Licenza: [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)

File in questa cartella (`gt3r_hi.glb`, `gt3r_mid.glb`, `gt3r_int.glb` = abitacolo; `f1_rb22_int.glb` = volante e abitacolo della RB22) = versioni modificate per il gioco:
abitacolo rimosso, numero di poligoni ridotto (meshoptimizer), texture ridimensionate e convertite in WebP.
Queste versioni modificate sono distribuite con la stessa licenza CC BY-NC-SA 4.0. Uso non commerciale.

**2006 Renault R26** — autore: [Dave Love](https://sketchfab.com/Tyler_Dave) (Sketchfab), CC BY 4.0
Fonte: https://sketchfab.com/3d-models/2006-renault-r26-23a73ec3a9234017b393362fc58b6c10
Licenza: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

File `r26_hi.glb`, `r26_mid.glb` = versioni modificate per il gioco (script `tools/build_r26.mjs`): ruote separate in
quattro, gomme rifatte più leggere, ruote "mosse" finte tolte, poligoni ridotti, texture ridimensionate (jpg/png);
nel gioco le livree delle altre squadre 2006 sono ridipinte sulla texture originale.

**2026 Red Bull Racing RB22** — autore: [Dave Love](https://sketchfab.com/Tyler_Dave)
Fonte: https://sketchfab.com/3d-models/2026-red-bull-racing-rb22-8e5a68a7991c4a46bd66a879c060b3c5
Licenza: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

File `f1_rb22_hi.glb`, `f1_rb22_mid.glb` = versioni modificate per il gioco: volante, cinture e led
dell'abitacolo rimossi (nella versione per i bot anche sospensioni e freni), poligoni ridotti
(meshoptimizer), texture ridimensionate e convertite in WebP. Nel gioco le livree dei bot sono
ridipinte con altri colori.

## Texture fotografiche (Baku)
Da [Poly Haven](https://polyhaven.com), licenza **CC0** (pubblico dominio), ridimensionate e ricompresse:
- `tex/asphalt_*` — "Asphalt Track"
- `tex/limestone_*` — "Seaworn Sandstone Brick"
- `tex/oldwall_*` — "White Sandstone Blocks 02"
- `tex/concrete_*` — "Concrete Wall 008"
- `tex/pavers_*` — "Concrete Pavers 02"
- `tex/grass_*` — "Leafy Grass"
- `tex/bark_*` — "Bark Platanus"
- `tex/leaves.webp` — ciuffi di foglie composti dalle foto delle foglie di "Island Tree 01"
- `tex/gravel_*` — "Gravel Floor 02" (Poly Haven, CC0)

## Spa-Francorchamps
Ricostruita da zero con dati pubblici: tracciato, corsia box, boschi, prati, strade ed edifici da
© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) (ODbL); quote del terreno dal modello
EU-DEM 25 m (Copernicus Land Monitoring Service, via OpenTopoData). Il modulo `src/tracks/spaData.js` è generato da questi dati.

## Suoni (`sounds/`)
- `eng-f1/1..10.mp3` (V12 "v12d") e `eng-gt/1..8.mp3` (6 in linea "b-i6r"): motori registrati a giri costanti (1000 giri per file)
  da **CryHam** per [Stunt Rally 3](https://github.com/stuntrally/stuntrally3) con engine-sim — licenza [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- `sfx/turbo.mp3`: CryHam (Stunt Rally), CC0.
- `eng-v10/*.mp3` (F1 classiche V10: MP4/5, F2002, F2004): registrazione `renault-v10.wav` di [TORCS](https://torcs.sourceforge.net/) /
  [Speed Dreams](https://www.speed-dreams.net/) — licenza GPL (dati del gioco). Ricampionata a 10 regimi per il gioco.
- `eng-v8/*.mp3` (F1 classiche V8: R26, RB8): `v8_formula.wav` di Speed Dreams (June Ravenmoon), da un passaggio di una vettura GT V8
  registrato da [Heigh-hoo su Freesound](https://freesound.org/people/Heigh-hoo/sounds/128611/) — licenza CC0. Ricampionata a 10 regimi.
- `sfx/crash01..12.mp3`, `sfx/scrap.mp3`, `sfx/screech.mp3`, `sfx/shift.mp3`: **Halleck** su Freesound (metal hits, roll cage hits, metal screech),
  tagliati per Stunt Rally — licenza [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). Le versioni convertite qui restano CC BY-SA 3.0.
- `sfx/squeal.mp3`: "Car tire squeal skid loop" di **qubodup** su [OpenGameArt](https://opengameart.org/content/car-tire-squeal-skid-loop) — CC BY 3.0.
Modifiche: conversione in mp3 mono; nel gioco i file vengono resi ciclici (dissolvenza tra fine e inizio) e uniformati di volume.
- `amb/crowd.mp3`, `amb/cheer1..3.mp3`: "Free Crowd Cheering Sounds" di **Gregor Quendel** ([OpenGameArt](https://opengameart.org/content/free-crowd-cheering-sounds)) — CC BY 4.0 (tagliati, mono).
- `amb/thunder.mp3`: "Thunder, Very Close, Rain, 01" di **InspectorJ** (www.jshaw.co.uk) — CC BY 3.0 (tagliato, dissolvenza).
- `amb/rain.mp3`: "Rain (loopable)" di ylmir — CC0. `amb/water.mp3`: "40 CC0 water/splash" di rubberduck — CC0.
- `amb/gun1-2.mp3`, `drop`, `jack`, `clatter`: "68 Workshop Sounds" di Bart Kelsey — CC0. `amb/static.mp3`: "Static" di xhunterko — CC0.

- `mp45_hi.glb`, `mp45_mid.glb`: "McLaren MP4/5 || Formula 1" di **dark_igorek** ([Sketchfab](https://sketchfab.com/3d-models/mclaren-mp45-formula-1-3059d4532ecd48ca8da41e1cac971f22)),
  licenza [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Modificato (tools/build_mp45.mjs): scala vera, ruote separate,
  poligoni ridotti, texture compresse (livrea originale del modello).

**2002 Ferrari F2002**, **2004 Ferrari F2004**, **2012 Red Bull RB8** — autore: [Dave Love](https://sketchfab.com/Tyler_Dave) (Sketchfab), licenza [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
Fonti: https://sketchfab.com/3d-models/2002-ferrari-f2002-cf638e7ccd4d42a4bcfdbd4de7eaeddf ·
https://sketchfab.com/3d-models/2004-ferrari-f2004-827e64acecba4f008759ae30a5bfeecc ·
https://sketchfab.com/3d-models/2012-red-bull-rb8-b74446dcd93a49879546d756e3093b3f
File `f2002_*.glb`, `f2004_*.glb`, `rb8_*.glb` = versioni modificate (script `tools/build_classic.mjs`): scala vera, ruote separate
in quattro, ruote "mosse" finte tolte, gomme della F2004 rifatte leggere, poligoni ridotti, texture ridimensionate;
nel gioco le livree delle altre squadre sono ridipinte sulla texture originale.

**2020 F1 Mercedes-Benz W11** — autore: [OUTPISTON](https://sketchfab.com/outpiston)
Fonte: https://sketchfab.com/3d-models/2020-f1-mercedes-benz-w11-6c0e669402c34133b4b516f4ca2ba9e4
Licenza: [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) — uso non commerciale.
File `w11_hi.glb`, `w11_mid.glb` = versioni modificate (script `tools/build_classic.mjs`): ruote separate in quattro,
poligoni ridotti, texture ridimensionate; distribuite con la stessa licenza CC BY-NC-SA 4.0.

## GT3 (oltre alla Porsche)
**2025 Ferrari 296 GT3 Verstappen Racing**, **Mercedes SLS GT3** — autore: [Dave Love](https://sketchfab.com/Tyler_Dave) (Sketchfab), licenza [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
Fonti: https://sketchfab.com/3d-models/2025-ferrari-296-gt3-verstappen-racing-b2dcbf78f04a4e108321f7cdfc2a5c44 ·
https://sketchfab.com/3d-models/mercedes-sls-gt3-5ec93bea4816494cbe3e7333bbfca5f6
**BMW M4 GT3** — autore: [toddeppe](https://sketchfab.com/toddeppe) (Sketchfab), licenza [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
Fonte: https://sketchfab.com/3d-models/bmw-m4-gt3-cbf6fd3ea47f41b3aad3f385ee0ee853
File `gt_f296_*.glb`, `gt_sls_*.glb`, `gt_m4_*.glb` = versioni modificate (script `tools/build_gt.mjs`): abitacolo tolto,
scala vera dal passo, ruote separate in quattro, poligoni ridotti, texture ridimensionate. Non incluse nell'edizione pubblica.
**2013 Aston Martin Vantage GT3** — modello da Sketchfab (scaricato da Pietro; autore e licenza da riportare qui dalla pagina del modello).
File `gt_aston_*` = `gt_amv_*.glb`: versioni modificate (script `tools/build_gt.mjs`): abitacolo tolto, ruote separate, texture ridotte.
**Mercedes-AMG GT3 Red Bull Racing** — autore: [VTX](https://sketchfab.com/VTX_car) (Sketchfab), licenza [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) — uso non commerciale.
Fonte: https://sketchfab.com/3d-models/mercedes-amg-gt3-red-bull-racing-035f061cb6624effbc483d5f9b5ecaba
File `gt_amg_*.glb` = versioni modificate (script `tools/build_gt.mjs`): abitacolo tolto, ruote separate, poligoni e texture ridotti; stessa licenza.
**McLaren 720S GT3 Inception Racing** — autore: [VTX](https://sketchfab.com/VTX_car) (Sketchfab), licenza [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) — uso non commerciale.
Fonte: https://sketchfab.com/3d-models/mclaren-720s-gt3-inception-racing-3e2c50dea242474cb74e1f8b196b4315
File `gt_mcl_*.glb` = versioni modificate (script `tools/build_gt.mjs`): abitacolo tolto, ruote separate, poligoni e texture ridotti; stessa licenza.
**Subaru BRZ GT300 2021** — "Subaru Brz GT3 300 2021 | www.vecarz.com" di [vecarz](https://sketchfab.com/heynic) (Sketchfab), licenza [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/)
Fonte: https://sketchfab.com/3d-models/subaru-brz-gt3-300-2021-wwwvecarzcom-2036561eb728405c803b2c57303b961d
File `gt_brz_*.glb` = versioni modificate (script `tools/build_gt.mjs`): abitacolo tolto, ruote separate, poligoni e texture ridotti.

- Kart (`kart_hi.glb`, `kart_mid.glb`): modello "Go-Kart" da Sketchfab (OBJ con texture PBR), convertito con `tools/build_kart_model.mjs`; pilota disegnato dal gioco.
- NASCAR (`nascar_hi.glb`, `nascar_mid.glb`, `nascar_int.glb`): "NASCAR Camaro 2018" (vecarz.com, Sketchfab), convertito con `tools/build_gt.mjs nas`.
- Hypercar: Ferrari 499P (`hy_fer_*`, Dave Love, CC BY 4.0), Porsche 963 (`gt_hpor_*`, DisneyCars, Sketchfab), Cadillac V-Series.R (`gt_hcad_*`, vecarz / Nic Cheung, CC BY 4.0), convertiti con `tools/build_gt.mjs`.
- Hypercar: BMW M Hybrid V8 (`gt_hbmw_*`, vecarz / Nic Cheung, CC BY 4.0), Lamborghini SC63 (`gt_hlam_*`, Sketchfab, FBX convertito con three.js), convertiti con `tools/build_gt.mjs`.
- Stradali: Ferrari F40 (`gt_f40_*`, Sketchfab, OBJ convertito con three.js; vernice rossa), Fiat Uno Turbo i.e. 1995 (`gt_uno_*`, subishi, CC BY 4.0, FBX senza colori: colori veri assegnati con `tools/uno_mats.mjs`), convertiti con `tools/build_gt.mjs`.
- Stradali: Fiat Multipla 1998 (`gt_mul_*`, "Fiat Multipla 1998 3D Model" di Betier Models, https://sketchfab.com/3d-models/fiat-multipla-1998-3d-model-53cb07fa6a264cca811952c7ff3f3b38, CC BY 4.0), Toyota Yaris 2001 (`gt_yar_*`, Sketchfab), convertiti con `tools/build_gt.mjs`.
- Stradali: Mazda MX-5 NA (`gt_mx5_*`, "Mazda Miata mx-5" di Black Snow, https://sketchfab.com/3d-models/mazda-miata-mx-5-e074e29ccc3847dca74ed5e9cb92d3e7, CC BY 4.0), convertita con `tools/build_gt.mjs`; fari a scomparsa animati dal gioco.
- Stradali (giro 1): `gt_panda_*` — "Fiat Panda 1984" di Bratva02 (https://sketchfab.com/3d-models/fiat-panda-1984-72669ecac7564a389f2c7714a16f71fb), licenza CC Attribution, convertito con `tools/build_gt.mjs panda`.
- Stradali (giro 1): `gt_punto_*` — "(FREE) 1995 Fiat Punto GT" di Lionsharp Studios (https://sketchfab.com/3d-models/free-1995-fiat-punto-gt-48db6facb4b64e99b60f36b8c01185e1), licenza CC Attribution, convertito con `tools/build_gt.mjs punto`.
- Stradali (giro 1): `gt_golf_*` — "1992 Volkswagen Golf GTI Mk2" di Ddiaz Design (https://sketchfab.com/3d-models/1992-volkswagen-golf-gti-mk2-1fb8f26b105445fbaa98ca2577f7067e), licenza CC Attribution-NonCommercial-ShareAlike, convertito con `tools/build_gt.mjs golf`.
- Stradali (giro 1): `gt_clio_*` — "Renault Clio Williams" di Mona x Supercars (https://sketchfab.com/3d-models/renault-clio-williams-1dad7e4438c74f3b8bac1ab72acd78ed), licenza CC Attribution, convertito con `tools/build_gt.mjs clio`.
- Stradali (giro 1): `gt_fiesta_*` — "2009 Ford Fiesta Zetec S" di Ddiaz Design (https://sketchfab.com/3d-models/2009-ford-fiesta-zetec-s-5f56074036414cdcb5f1f851b1222a61), licenza CC Attribution-NonCommercial-ShareAlike, convertito con `tools/build_gt.mjs fiesta`.
- Stradali (giro 1): `gt_corsa_*` — "Opel Corsa B 3door 1998" di Nieve5677 (https://sketchfab.com/3d-models/opel-corsa-b-3door-1998-e79106fd735340a8a295f381ce58e7c8), licenza CC Attribution, convertito con `tools/build_gt.mjs corsa`.
- Stradali (giro 1): `gt_e46_*` — "BMW M3 E46" di Lexyc16 (https://sketchfab.com/3d-models/bmw-m3-e46-a067132c75f5456daa4f60c4001337d7), licenza CC Attribution-NonCommercial, convertito con `tools/build_gt.mjs e46`.
- Stradali (giro 1): `gt_delta_*` — "FREE Lancia Delta HF Integrale evo 2" di TARANTULA (https://sketchfab.com/3d-models/free-lancia-delta-hf-integrale-evo-2-85614131e0dc4613a948472aaa935fc7), licenza CC Attribution, convertito con `tools/build_gt.mjs delta`.
- Stradali (giro 1): `gt_countach_*` — "Lamborghini Countach 5000QV | www.vecarz.com" di vecarz (https://sketchfab.com/3d-models/lamborghini-countach-5000qv-wwwvecarzcom-309d92b27c1041a3ab79b8919e7d92b5), licenza CC Attribution, convertito con `tools/build_gt.mjs countach`.
- Stradali (giro 1): `gt_ae86_*` — "Toyota Corolla AE86 Trueno" di Lexyc16 (https://sketchfab.com/3d-models/toyota-corolla-ae86-trueno-fe02fba6302e450ea8424591493341ea), licenza CC Attribution, convertito con `tools/build_gt.mjs ae86`.
- Stradali (giro 2): `gt_f500_*` — "Fiat 500" di Francesco Coldesina (https://sketchfab.com/3d-models/fiat-500-4606659ff31142e3b8080f995514452f), licenza CC Attribution, convertito con `tools/build_gt.mjs f500`.
- Stradali (giro 2): `gt_c2cv_*` — "[FREE] 2CV Charleston 1986" di MaximePages (https://sketchfab.com/3d-models/free-2cv-charleston-1986-abdb2d11268b405c90b117e0992693ee), licenza CC Attribution, convertito con `tools/build_gt.mjs c2cv`.
- Stradali (giro 2): `gt_polo_*` — "2016 Volkswagen Polo" di BHP3D (https://sketchfab.com/3d-models/2016-volkswagen-polo-bab77902c638427bb85e68b6762a481f), licenza CC Attribution, convertito con `tools/build_gt.mjs polo`.
- Stradali (giro 2): `gt_sandero_*` — "2000 Dacia Sandero" di tonielpro520 (https://sketchfab.com/3d-models/2000-dacia-sandero-313c05fa917f451eae848dd361404a85), licenza CC Attribution, convertito con `tools/build_gt.mjs sandero`.
- Stradali (giro 2): `gt_focus_*` — "2006 Ford Focus ST" di Ddiaz Design (https://sketchfab.com/3d-models/2006-ford-focus-st-a6fd998a789c473da6c5736ad62bae8f), licenza CC Attribution-NonCommercial-ShareAlike, convertito con `tools/build_gt.mjs focus`.
- Stradali (giro 2): `gt_a3_*` — "Audi A3 3.2 DSG Quattro (Type 8P)" di Mona x Supercars (https://sketchfab.com/3d-models/audi-a3-32-dsg-quattro-type-8p-070e6a27527a433baae83f55a40df536), licenza CC Attribution, convertito con `tools/build_gt.mjs a3`.
- Stradali (giro 2): `gt_c63_*` — "2008 Mercedes-Benz C63 AMG" di Ddiaz Design (https://sketchfab.com/3d-models/2008-mercedes-benz-c63-amg-8f541d1d07b545799a20217c555a3948), licenza CC Attribution-NonCommercial-ShareAlike, convertito con `tools/build_gt.mjs c63`.
- Stradali (giro 2): `gt_r34_*` — "Nissan Skyline R34 GT-R" di Lexyc16 (https://sketchfab.com/3d-models/nissan-skyline-r34-gt-r-ff8fb2251dfa4bb9979e7022c5a6666c), licenza CC Attribution, convertito con `tools/build_gt.mjs r34`.
- Stradali (giro 2): `gt_supra_*` — "Toyota Supra mk4" di Black Snow (https://sketchfab.com/3d-models/toyota-supra-mk4-8bebdee25b774067929bb33e648533ac), licenza CC Attribution, convertito con `tools/build_gt.mjs supra`.
- Stradali (giro 2): `gt_p930_*` — "Porsche 911 (930) Turbo 1975" di Lexyc16 (https://sketchfab.com/3d-models/porsche-911-930-turbo-1975-de1ffd344c41481892511f7fd332c136), licenza CC Attribution, convertito con `tools/build_gt.mjs p930`.
- Stradali (giro 3): `gt_tipo_*` — "Fiat Tipo" di Nieve5677 (https://sketchfab.com/3d-models/fiat-tipo-7de9eb68ea394345931041ffd6b656a5), licenza CC Attribution, convertito con `tools/build_gt.mjs tipo`.
- Stradali (giro 3): `gt_passat_*` — "2021 Volkswagen Passat 330 TSI" di Ddiaz Design (https://sketchfab.com/3d-models/2021-volkswagen-passat-330-tsi-f60b7b26af2f44358dbeff033d244e8b), licenza CC Attribution-NonCommercial-ShareAlike, convertito con `tools/build_gt.mjs passat`.
- Stradali (giro 3): `gt_octavia_*` — "2000 Skoda Octavia" di tonielpro520 (https://sketchfab.com/3d-models/2000-skoda-octavia-892e152237fa4e8bbeb6afb20169f0c2), licenza CC Attribution, convertito con `tools/build_gt.mjs octavia`.
- Stradali (giro 3): `gt_qashqai_*` — "2018 Nissan Qashqai" di 007 (https://sketchfab.com/3d-models/2018-nissan-qashqai-1dfd912e906a47ea8a2e261772b80498), licenza CC Attribution, convertito con `tools/build_gt.mjs qashqai`.
- Stradali (giro 3): `gt_tesla_*` — "Tesla Model 3" di David_Holiday (https://sketchfab.com/3d-models/tesla-model-3-123c10f376ec4f18b93c73afc382808b), licenza CC Attribution, convertito con `tools/build_gt.mjs tesla`.
- Stradali (giro 3): `gt_ducato_*` — "2014 Fiat Ducato" di razor24 (https://sketchfab.com/3d-models/2014-fiat-ducato-8a651ad182414bb0a8b6c6d8d5bd7c01), licenza CC Attribution, convertito con `tools/build_gt.mjs ducato`.
- Stradali (giro 3): `gt_stratos_*` — "Lancia Stratos HF - Rally - Alitalia Livery" di James Slater (https://sketchfab.com/3d-models/lancia-stratos-hf-rally-alitalia-livery-76dfbe905346419d817fa03d1e46e547), licenza CC Attribution, convertito con `tools/build_gt.mjs stratos`.
- Stradali (giro 3): `gt_testa_*` — "1988 Ferrari Testarossa" di Ddiaz Design (https://sketchfab.com/3d-models/1988-ferrari-testarossa-8968ceebb4ae445091f02d2344d367ea), licenza CC Attribution, convertito con `tools/build_gt.mjs testa`.
- Stradali (giro 3): `gt_sl300_*` — "Mercedes-Benz 300 SL Gullwing" di Lexyc16 (https://sketchfab.com/3d-models/mercedes-benz-300-sl-gullwing-505241c829c540a4921533000736904e), licenza CC Attribution, convertito con `tools/build_gt.mjs sl300`.
- Stradali (giro 4): `gt_mini_*` — "Mini Cooper S" di cenobyte (https://sketchfab.com/3d-models/mini-cooper-s-b262744901a04cda823f17289d1a4847), licenza CC Attribution, convertito con `tools/build_gt.mjs mini`.
- Stradali (giro 4): `gt_civic_*` — "2000 Honda Civic Type R EK9" di Ddiaz Design (https://sketchfab.com/3d-models/2000-honda-civic-type-r-ek9-4012706636b843d49ad3974af8fba593), licenza CC Attribution-NonCommercial-ShareAlike, convertito con `tools/build_gt.mjs civic`.
- Stradali (giro 4): `gt_corolla_*` — "2014 Toyota Corolla E180 EU (with interior)" di Armored Wave (https://sketchfab.com/3d-models/2014-toyota-corolla-e180-eu-with-interior-36f95efb0585464cae43a25a3b3392e8), licenza CC Attribution, convertito con `tools/build_gt.mjs corolla`.
- Stradali (giro 4): `gt_jeep_*` — "2007 Jeep Wrangler Rubicon" di Ddiaz Design (https://sketchfab.com/3d-models/2007-jeep-wrangler-rubicon-693abb51754b46e28edd06c2c9b6b861), licenza CC Attribution-NonCommercial-ShareAlike, convertito con `tools/build_gt.mjs jeep`.
- Stradali (giro 4): `gt_megane_*` — "2010 Renault Megane RS 250 Cup" di Ddiaz Design (https://sketchfab.com/3d-models/2010-renault-megane-rs-250-cup-9b354d3413c64215a3c576cc6ffb3ca3), licenza CC Attribution-NonCommercial-ShareAlike, convertito con `tools/build_gt.mjs megane`.
- Stradali (giro 4): `gt_miura_*` — "1968 Lamborghini Miura P400" di Ddiaz Design (https://sketchfab.com/3d-models/1968-lamborghini-miura-p400-d11a4c26add347d9b1b40ae0812fd83d), licenza CC Attribution-NonCommercial-ShareAlike, convertito con `tools/build_gt.mjs miura`.
- Stradali (giro 4): `gt_gt40_*` — "Ford GT40 Mark II | www.vecarz.com" di vecarz (https://sketchfab.com/3d-models/ford-gt40-mark-ii-wwwvecarzcom-16e6376958604b3d83b541ee67f4b4c9), licenza CC Attribution, convertito con `tools/build_gt.mjs gt40`.
- Stradali (giro 4): `gt_f50_*` — "Ferrari F50 1995 | www.vecarz.com" di vecarz (https://sketchfab.com/3d-models/ferrari-f50-1995-wwwvecarzcom-c75ea2ace6bb4b4fad40ef607d0044c7), licenza CC Attribution, convertito con `tools/build_gt.mjs f50`.
- Stradali (giro 5): `gt_ypsilon_*` — "2000 Lancia Ypsilon" di ActsOfDoge (https://sketchfab.com/3d-models/2000-lancia-ypsilon-9933395e00324ae1a3e6c4d2e7d03688), licenza Free Standard, convertito con `tools/build_gt.mjs ypsilon`.
- Stradali (giro 5): `gt_prius_*` — "Toyota Prius 2012" di Doz3 (https://sketchfab.com/3d-models/toyota-prius-2012-04eaf6b288cc466785365b7d985e3b29), licenza CC Attribution, convertito con `tools/build_gt.mjs prius`.
- Stradali (giro 5): `gt_e30_*` — "[FREE] BMW M3 E30" di Martin Trafas (https://sketchfab.com/3d-models/free-bmw-m3-e30-ac3c7013434e403e8faff87948caf422), licenza CC Attribution, convertito con `tools/build_gt.mjs e30`.
- Stradali (giro 5): `gt_evo6_*` — "Mitsubishi Lancer Evolution 6  | www.vecarz.com" di vecarz (https://sketchfab.com/3d-models/mitsubishi-lancer-evolution-6-wwwvecarzcom-c3d5dcd8ff724bc88c46760d92fc5188), licenza CC Attribution, convertito con `tools/build_gt.mjs evo6`.
- Stradali (giro 5): `gt_rx7_*` — "Mazda RX-7 FD" di Lexyc16 (https://sketchfab.com/3d-models/mazda-rx-7-fd-d35ff630df614771b82e7b2f59035b1e), licenza CC Attribution, convertito con `tools/build_gt.mjs rx7`.
- Stradali (giro 5): `gt_zonda_*` — "2005 Pagani Zonda F" di Ddiaz Design (https://sketchfab.com/3d-models/2005-pagani-zonda-f-708ee246211244a88aa3c36f0f21f4df), licenza CC Attribution-NonCommercial-ShareAlike, convertito con `tools/build_gt.mjs zonda`.
- Stradali (giro 5): `gt_evoque_*` — "Range Rover Evoque" di minghauLoh (https://sketchfab.com/3d-models/range-rover-evoque-e0bb09118ab84fe0a0530bd0df2fd74a), licenza CC Attribution, convertito con `tools/build_gt.mjs evoque`.
- Stradali (giro 5): `gt_duster_*` — "2011 Dacia (Renault) Duster" di razor24 (https://sketchfab.com/3d-models/2011-dacia-renault-duster-30bc2e09de66426bb67be72c95fa2476), licenza CC Attribution, convertito con `tools/build_gt.mjs duster`.
- Stradali (giro 5): `gt_enzo_*` — "2002 Ferrari Enzo" di OUTPISTON (https://sketchfab.com/3d-models/2002-ferrari-enzo-ad0a0c26ca804d2f8b4da4b4cfa576fb), licenza CC Attribution-NonCommercial-ShareAlike, convertito con `tools/build_gt.mjs enzo`.
- Stradali (giro 5): `gt_mcf1_*` — "McLaren F1 1993 By Alex.Ka.🤍🖤" di ᗩᒪE᙭. Kᗩ.🚗 (https://sketchfab.com/3d-models/mclaren-f1-1993-by-alexka-294df724d96241cdbe0e0f3c91ad7fce), licenza CC Attribution-NonCommercial, convertito con `tools/build_gt.mjs mcf1`.
- Stradali (giro 6): `gt_z432_*` — "1969 Nissan Fairlady Z 432" di OUTPISTON (https://sketchfab.com/3d-models/1969-nissan-fairlady-z-432-cfffafee79f54062b0dd066b6e410d63), licenza CC Attribution-NonCommercial-ShareAlike, convertito con `tools/build_gt.mjs z432`.
- Stradali (giro 6): `gt_bmwm1_*` — "1980 BMW M1 AHG Studie" di OUTPISTON (https://sketchfab.com/3d-models/1980-bmw-m1-ahg-studie-cd1d528eee2e4d9298c4e8647116545a), licenza CC Attribution-NonCommercial-ShareAlike, convertito con `tools/build_gt.mjs bmwm1`.
- Stradali (giro 6): `gt_camaro_*` — "1967 Chevrolet Camaro SS" di OUTPISTON (https://sketchfab.com/3d-models/1967-chevrolet-camaro-ss-3016d29e5dd54e40b92a9898476c3ccc), licenza CC Attribution-NonCommercial-ShareAlike, convertito con `tools/build_gt.mjs camaro`.
- Stradali (giro 6): `gt_hakosuka_*` — "1971 Nissan Skyline 2000 GT-R" di OUTPISTON (https://sketchfab.com/3d-models/1971-nissan-skyline-2000-gt-r-d922ecb410764164a5310f6552f80563), licenza CC Attribution-NonCommercial-ShareAlike, convertito con `tools/build_gt.mjs hakosuka`.
- Stradali (giro 6): `gt_diablo2_*` — "1995 Lamborghini Diablo SV" di OUTPISTON (https://sketchfab.com/3d-models/1995-lamborghini-diablo-sv-ad9764997b224317a81ceff20e44f197), licenza CC Attribution-NonCommercial-ShareAlike, convertito con `tools/build_gt.mjs diablo2`.
- Stradali (giro 6): `gt_m5f90_*` — "2018 BMW M5 (F90)" di OUTPISTON (https://sketchfab.com/3d-models/2018-bmw-m5-f90-7e76fd2d8b6d4d29b3da2b87936f826d), licenza CC Attribution-NonCommercial-ShareAlike, convertito con `tools/build_gt.mjs m5f90`.
- Stradali (giro 6): `gt_m720s_*` — "2017 McLaren 720S" di OUTPISTON (https://sketchfab.com/3d-models/2017-mclaren-720s-56dff31093154a788f103fa39be90dc2), licenza CC Attribution-NonCommercial-ShareAlike, convertito con `tools/build_gt.mjs m720s`.
- Stradali (giro 6): `gt_quattro_*` — "1982 Audi Quattro B2" di OUTPISTON (https://sketchfab.com/3d-models/1982-audi-quattro-b2-a6eff52559b04aeaa99a6305a0ef8029), licenza CC Attribution-NonCommercial-ShareAlike, convertito con `tools/build_gt.mjs quattro`.
- Stradali (giro 6): `gt_m190e_*` — "1990 Mercedes-Benz 190E 2.5-16 Evolution II" di OUTPISTON (https://sketchfab.com/3d-models/1990-mercedes-benz-190e-25-16-evolution-ii-2cb59dfa2f104d1385b184916a93ad6c), licenza CC Attribution-NonCommercial-ShareAlike, convertito con `tools/build_gt.mjs m190e`.
- Stradali (giro 6): `gt_townace_*` — "2005 Toyota TownAce GL" di OUTPISTON (https://sketchfab.com/3d-models/2005-toyota-townace-gl-addecc78c3674fc4985b5f92fab46f91), licenza CC Attribution-NonCommercial-ShareAlike, convertito con `tools/build_gt.mjs townace`.
- Stradali (giro 6): `gt_gt500_*` — "1967 Shelby GT500" di OUTPISTON (https://sketchfab.com/3d-models/1967-shelby-gt500-76b3235be395402bbcbae47615bc9c5a), licenza CC Attribution-NonCommercial-ShareAlike, convertito con `tools/build_gt.mjs gt500`.
- Stradali (giro 6): `gt_gto250_*` — "1962 Ferrari 250 GTO" di OUTPISTON (https://sketchfab.com/3d-models/1962-ferrari-250-gto-500aca7ef92c4a79b5026f6c8fc51ac3), licenza CC Attribution-NonCommercial-ShareAlike, convertito con `tools/build_gt.mjs gto250`.
- Stradali (giro 6): `gt_cobra_*` — "1966 Shelby Cobra 427" di OUTPISTON (https://sketchfab.com/3d-models/1966-shelby-cobra-427-e4ad118e996c4c23b14f41a719f97415), licenza CC Attribution-NonCommercial-ShareAlike, convertito con `tools/build_gt.mjs cobra`.
- Stradali (giro 6): `gt_chall_*` — "1971 Dodge Challenger R/T" di OUTPISTON (https://sketchfab.com/3d-models/1971-dodge-challenger-rt-84c4bb97e4134a45b14d2503ab9e29db), licenza CC Attribution-NonCommercial-ShareAlike, convertito con `tools/build_gt.mjs chall`.
- Stradali (giro 6): `gt_isetta_*` — "1956 BMW Isetta 300 Convertible" di OUTPISTON (https://sketchfab.com/3d-models/1956-bmw-isetta-300-convertible-12c31c4e2a0e4c3ea5d29f2994a85b16), licenza CC Attribution-NonCommercial-ShareAlike, convertito con `tools/build_gt.mjs isetta`.
- Stradali (giro 6): `gt_s22b_*` — "1998 Subaru IMPREZA 22B STi Version" di OUTPISTON (https://sketchfab.com/3d-models/1998-subaru-impreza-22b-sti-version-66bd94bdd92a4b79a39cd0307870b4eb), licenza CC Attribution-NonCommercial-ShareAlike, convertito con `tools/build_gt.mjs s22b`.
- Stradali (giro 6): `gt_slr_*` — "2006 Mercedes-Benz SLR McLaren 722" di OUTPISTON (https://sketchfab.com/3d-models/2006-mercedes-benz-slr-mclaren-722-8c45dda34bfd410195881a1def5bd671), licenza CC Attribution-NonCommercial-ShareAlike, convertito con `tools/build_gt.mjs slr`.
- Stradali (giro 6): `gt_nsx_*` — "2002 Honda NSX-R" di OUTPISTON (https://sketchfab.com/3d-models/2002-honda-nsx-r-8670a689a4434bafb03986329c0ce101), licenza CC Attribution-NonCommercial-ShareAlike, convertito con `tools/build_gt.mjs nsx`.
- Stradali (giro 6): `gt_p918_*` — "2010 Porsche 918 Spyder" di OUTPISTON (https://sketchfab.com/3d-models/2010-porsche-918-spyder-df318b491e5d4639af2ba9565161c78a), licenza CC Attribution-NonCommercial-ShareAlike, convertito con `tools/build_gt.mjs p918`.
- Stradali (giro 6): `gt_charger_*` — "1969 Dodge Charger R/T" di OUTPISTON (https://sketchfab.com/3d-models/1969-dodge-charger-rt-e602948fc44a451daa0522d4deeab4ff), licenza CC Attribution-NonCommercial-ShareAlike, convertito con `tools/build_gt.mjs charger`.
- Stradali (giro 6): `gt_golf1_*` — "1976 Volkswagen Golf GTI Mk1" di Ddiaz Design (https://sketchfab.com/3d-models/1976-volkswagen-golf-gti-mk1-1fc46cb37bd748e3bb9355fcedaf3817), licenza CC Attribution-NonCommercial-ShareAlike, convertito con `tools/build_gt.mjs golf1`.
- Stradali (giro 6): `gt_beetle_*` — "1968 Volkswagen Beetle" di Ddiaz Design (https://sketchfab.com/3d-models/1968-volkswagen-beetle-969a477451ee40bb8e715ec0907d187e), licenza CC Attribution-NonCommercial-ShareAlike, convertito con `tools/build_gt.mjs beetle`.
- Stradali (giro 6): `gt_express_*` — "2003 Chevrolet Express GMC Savana 2500 Cargo Van" di Ddiaz Design (https://sketchfab.com/3d-models/2003-chevrolet-express-gmc-savana-2500-cargo-van-ed2a0b37a01e4e51ba5b82c35d4a9dae), licenza CC Attribution, convertito con `tools/build_gt.mjs express`.
- Stradali (giro 6): `gt_golf2_*` — "1992 Volkswagen Golf GTI Mk2" di Ddiaz Design (https://sketchfab.com/3d-models/1992-volkswagen-golf-gti-mk2-1fb8f26b105445fbaa98ca2577f7067e), licenza CC Attribution-NonCommercial-ShareAlike, convertito con `tools/build_gt.mjs golf2`.
- Stradali (giro 6): `gt_e320_*` — "2002 Mercedes-Benz E320 W210 4Matic Sedan" di Ddiaz Design (https://sketchfab.com/3d-models/2002-mercedes-benz-e320-w210-4matic-sedan-5ddd3b440cf0496782948d765b8ef0c4), licenza CC Attribution-NonCommercial-ShareAlike, convertito con `tools/build_gt.mjs e320`.
- Stradali (giro 6): `gt_gtv6_*` — "1986 Alfa Romeo GTV-6" di OUTPISTON (https://sketchfab.com/3d-models/1986-alfa-romeo-gtv-6-b34de8434a7d469d930da0d01bb78c8a), licenza CC Attribution-NonCommercial-ShareAlike, convertito con `tools/build_gt.mjs gtv6`.
- Stradali (giro 7): `gt_polo11_*` — "2011 Volkswagen Polo GTI" di Ddiaz Design (https://sketchfab.com/3d-models/2011-volkswagen-polo-gti-e7ff3c07be7d41c29e12f090f27bd2f5), licenza CC Attribution-NonCommercial-ShareAlike, convertito con `tools/build_gt.mjs polo11`.
- Stradali (giro 7): `gt_a4_*` — "2005 Audi A4 3.2 FSI quattro" di Ddiaz Design (https://sketchfab.com/3d-models/2005-audi-a4-32-fsi-quattro-fd2e6813f8224d58b104dfbfc1ab3173), licenza CC Attribution-NonCommercial-ShareAlike, convertito con `tools/build_gt.mjs a4`.
- Stradali (giro 7): `gt_bravo_*` — "2011 Fiat Bravo" di tonielpro520 (https://sketchfab.com/3d-models/2011-fiat-bravo-e59c3d9c7eb34afeb9a96ada26110138), licenza CC Attribution, convertito con `tools/build_gt.mjs bravo`.
- Stradali (giro 7): `gt_vwup_*` — "VolksWagen UP!" di esprit3d.website (https://sketchfab.com/3d-models/volkswagen-up-65d0be2f60fe49e6bb7a016efc8e5cb3), licenza CC Attribution, convertito con `tools/build_gt.mjs vwup`.
- Stradali (giro 7): `gt_twingo_*` — "Renault Twingo" di GraveDiggerMonsterTruck (https://sketchfab.com/3d-models/renault-twingo-a96fb412e30f450c864f74e2124ac2de), licenza CC Attribution, convertito con `tools/build_gt.mjs twingo`.
- Stradali (giro 7): `gt_p3008_*` — "Peugeot 3008" di iSteven (https://sketchfab.com/3d-models/peugeot-3008-4f7c7318a29d4e16a6047c2d58bba28d), licenza CC Attribution-NonCommercial, convertito con `tools/build_gt.mjs p3008`.
- Stradali (giro 7): `gt_c15_*` — "1984 Citroën C15 RD" di tonielpro520 (https://sketchfab.com/3d-models/1984-citroen-c15-rd-704324eda30743a2b14f893965426c38), licenza CC Attribution, convertito con `tools/build_gt.mjs c15`.
- Stradali (giro 7): `gt_smart_*` — "2010 Smart ForTwo" di tonielpro520 (https://sketchfab.com/3d-models/2010-smart-fortwo-5e456d65c1e9404184193712099e5641), licenza CC Attribution, convertito con `tools/build_gt.mjs smart`.
- Stradali (giro 7): `gt_a33_*` — "1968 Alfa Romeo 33 Stradale" di OUTPISTON (https://sketchfab.com/3d-models/1968-alfa-romeo-33-stradale-b8694795cdc6497fb8937f66457505a9), licenza CC Attribution-NonCommercial-ShareAlike, convertito con `tools/build_gt.mjs a33`.
- Stradali (giro 7): `gt_esprit_*` — "1996 Lotus Esprit V8" di Ddiaz Design (https://sketchfab.com/3d-models/1996-lotus-esprit-v8-fdc64e96ed3349d9bf4aff9db79e5aa2), licenza CC Attribution-NonCommercial-ShareAlike, convertito con `tools/build_gt.mjs esprit`.
- Stradali (giro 7): `gt_spider_*` — "1986 Alfa Romeo Spider Quadrifoglio Verde" di OUTPISTON (https://sketchfab.com/3d-models/1986-alfa-romeo-spider-quadrifoglio-verde-f918dd0e74c445b98ab0d2dd3edfa591), licenza CC Attribution-NonCommercial-ShareAlike, convertito con `tools/build_gt.mjs spider`.
- Stradali (giro 7): `gt_montreal_*` — "1970 Alfa Romeo Montreal" di OUTPISTON (https://sketchfab.com/3d-models/1970-alfa-romeo-montreal-4eabb7931ecd4ede82deb76a11976e5e), licenza CC Attribution-NonCommercial-ShareAlike, convertito con `tools/build_gt.mjs montreal`.
- Stradali (giro 7): `gt_db5_*` — "1964 Aston Martin DB5 Vantage" di OUTPISTON (https://sketchfab.com/3d-models/1964-aston-martin-db5-vantage-13ba7b76cd0148d8bf7e6c3f5062b633), licenza CC Attribution-NonCommercial-ShareAlike, convertito con `tools/build_gt.mjs db5`.
- Stradali (giro 7): `gt_hellcat_*` — "2015 Dodge Challenger SRT Hellcat" di OUTPISTON (https://sketchfab.com/3d-models/2015-dodge-challenger-srt-hellcat-f988242b4f124037aecdd6df1095365d), licenza CC Attribution-NonCommercial-ShareAlike, convertito con `tools/build_gt.mjs hellcat`.
- Stradali (giro 7): `gt_p964_*` — "1992 Porsche 911 (964) Turbo S 3.6" di Ddiaz Design (https://sketchfab.com/3d-models/1992-porsche-911-964-turbo-s-36-27240ad1a825434f99e980d7c904c3d0), licenza CC Attribution-NonCommercial-ShareAlike, convertito con `tools/build_gt.mjs p964`.
- Stradali (giro 7): `gt_jesko_*` — "2020 Koenigsegg Jesko" di Ddiaz Design (https://sketchfab.com/3d-models/2020-koenigsegg-jesko-c657f51fb0db43e38fea172dfa385287), licenza CC Attribution, convertito con `tools/build_gt.mjs jesko`.
- Stradali (giro 7): `gt_zr1_*` — "2019 Chevrolet Corvette ZR1" di Ddiaz Design (https://sketchfab.com/3d-models/2019-chevrolet-corvette-zr1-92b1b185b0d44847b0d099a787f8ed12), licenza CC Attribution, convertito con `tools/build_gt.mjs zr1`.
- Stradali (giro 7): `gt_roma_*` — "2020 Ferrari Roma" di Ddiaz Design (https://sketchfab.com/3d-models/2020-ferrari-roma-cbc0c13c0fb54fc8bbfa79a9ff99e3aa), licenza CC Attribution, convertito con `tools/build_gt.mjs roma`.
- Stradali (giro 7): `gt_eldorado_*` — "Cadillac EL Dorado Biarritz | www.vecarz.com" di vecarz (https://sketchfab.com/3d-models/cadillac-el-dorado-biarritz-wwwvecarzcom-8f9c9f633b94488a877cc1fbe3ef2126), licenza CC Attribution, convertito con `tools/build_gt.mjs eldorado`.
- Stradali (giro 7): `gt_tractor_*` — "Lamborghini Tractor R6 125 DCR | www.vecarz.com" di vecarz (https://sketchfab.com/3d-models/lamborghini-tractor-r6-125-dcr-wwwvecarzcom-56d7c8e7e2cb4d15a3d80cc42c697c53), licenza CC Attribution, convertito con `tools/build_gt.mjs tractor`.
- Stradali (giro 7): `gt_cayman_*` — "Porsche 718 Cayman GT4 2020 | www.vecarz.com" di vecarz (https://sketchfab.com/3d-models/porsche-718-cayman-gt4-2020-wwwvecarzcom-0b210ff1ee3e4f75acf3fd31e6b1b298), licenza CC Attribution, convertito con `tools/build_gt.mjs cayman`.
- Stradali (giro 7): `gt_owl_*` — "Aspark Owl 2020 | www.vecarz.com" di vecarz (https://sketchfab.com/3d-models/aspark-owl-2020-wwwvecarzcom-8c29654fd6ff413cb9953f61171e1d5f), licenza CC Attribution, convertito con `tools/build_gt.mjs owl`.
- Stradali (giro 8): `gt_panda3_*` — "Fiat Panda MK3 Since 2011" di Merc_TV (https://sketchfab.com/3d-models/fiat-panda-mk3-since-2011-937ce0e375b54b4f9c8120f257df3787), licenza CC Attribution, convertito con `tools/build_gt.mjs panda3`.
- Stradali (giro 8): `gt_f500n_*` — "Fiat 500 GT 2017-2023" di Merc_TV (https://sketchfab.com/3d-models/fiat-500-gt-2017-2023-5d5031022b1248c7ab87399ae1b4c21f), licenza CC Attribution, convertito con `tools/build_gt.mjs f500n`.
- Stradali (giro 8): `gt_seicento_*` — "Fiat Seicento/600 1997-2010" di Merc_TV (https://sketchfab.com/3d-models/fiat-seicento600-1997-2010-5747b4ebf8d249a7add68fc8087f637c), licenza CC Attribution, convertito con `tools/build_gt.mjs seicento`.
- Stradali (giro 8): `gt_mito_*` — "Alfa Romeo MiTo 2008-2018" di Merc_TV (https://sketchfab.com/3d-models/alfa-romeo-mito-2008-2018-22366ede7eff432bbdac6b34dc079752), licenza CC Attribution, convertito con `tools/build_gt.mjs mito`.
- Stradali (giro 8): `gt_aygo_*` — "Toyota Aygo MK1 2005-2014" di Merc_TV (https://sketchfab.com/3d-models/toyota-aygo-mk1-2005-2014-5f8828645587439fa827cfab98a7c04f), licenza CC Attribution, convertito con `tools/build_gt.mjs aygo`.
- Stradali (giro 8): `gt_yaris3_*` — "Toyota Yaris MK3 2011-2020" di Merc_TV (https://sketchfab.com/3d-models/toyota-yaris-mk3-2011-2020-a735fe6fe72049299c186e5db62a8d23), licenza CC Attribution, convertito con `tools/build_gt.mjs yaris3`.
- Stradali (giro 8): `gt_corolla18_*` — "Toyota Corolla MK12 Since 2018" di Merc_TV (https://sketchfab.com/3d-models/toyota-corolla-mk12-since-2018-0c96275609db4f3c96dc277b14f17464), licenza CC Attribution, convertito con `tools/build_gt.mjs corolla18`.
- Stradali (giro 8): `gt_golf4_*` — "Volkswagen Golf MK4 1997-2006" di Merc_TV (https://sketchfab.com/3d-models/volkswagen-golf-mk4-1997-2006-79f84238c76a4cdd9cab5e3bf4e140c1), licenza CC Attribution, convertito con `tools/build_gt.mjs golf4`.
- Stradali (giro 8): `gt_p107_*` — "Peugeot 107 2005-2014" di Merc_TV (https://sketchfab.com/3d-models/peugeot-107-2005-2014-9c6182e158ee45fda09e5bb138858042), licenza CC Attribution, convertito con `tools/build_gt.mjs p107`.
- Stradali (giro 8): `gt_ka2_*` — "Ford Ka MK2 2008-2016" di Merc_TV (https://sketchfab.com/3d-models/ford-ka-mk2-2008-2016-d2b74e929d9745ea9d151f8e2b195b17), licenza CC Attribution, convertito con `tools/build_gt.mjs ka2`.
- Stradali (giro 8): `gt_transit_*` — "Ford Transit MK5 Facelift 2013-2016" di Merc_TV (https://sketchfab.com/3d-models/ford-transit-mk5-facelift-2013-2016-296b5ad54ed44bd98bbdd2c711a4833e), licenza CC Attribution, convertito con `tools/build_gt.mjs transit`.
- Stradali (giro 8): `gt_picanto_*` — "Kia Picanto MK1 2003-2011" di Merc_TV (https://sketchfab.com/3d-models/kia-picanto-mk1-2003-2011-b3c8e76124c641e9ba30015a14929218), licenza CC Attribution, convertito con `tools/build_gt.mjs picanto`.
- Stradali (giro 8): `gt_carisma_*` — "Mitsubishi Carisma" di Merc_TV (https://sketchfab.com/3d-models/mitsubishi-carisma-c3baff657abd4423a0a26739dc0cab63), licenza CC Attribution, convertito con `tools/build_gt.mjs carisma`.
- Stradali (giro 8): `gt_corsad_*` — "Opel Corsa D OPC 2010" di Merc_TV (https://sketchfab.com/3d-models/opel-corsa-d-opc-2010-89b90ac3b5fd4863bf8f975d00762754), licenza CC Attribution, convertito con `tools/build_gt.mjs corsad`.
- Stradali (giro 8): `gt_zafira_*` — "2002 Opel Zafira" di tonielpro520 (https://sketchfab.com/3d-models/2002-opel-zafira-04d9c63c3b364688b192077fc23d8a2c), licenza CC Attribution, convertito con `tools/build_gt.mjs zafira`.
- Stradali (giro 8): `gt_p206t_*` — "2000 Peugeot 206" di tonielpro520 (https://sketchfab.com/3d-models/2000-peugeot-206-513b76a9909049f49327c0b83bc5b56b), licenza CC Attribution, convertito con `tools/build_gt.mjs p206t`.
- Stradali (giro 8): `gt_ptcruiser_*` — "2005 Chrysler PT Cruiser" di tonielpro520 (https://sketchfab.com/3d-models/2005-chrysler-pt-cruiser-e8f2ad3dceb24e65b6b3b5b4259305eb), licenza CC Attribution, convertito con `tools/build_gt.mjs ptcruiser`.
- Stradali (giro 8): `gt_corollah_*` — "2023 Toyota Corolla Hybrid" di tonielpro520 (https://sketchfab.com/3d-models/2023-toyota-corolla-hybrid-cd2f6b34664442ad906a40bd00136881), licenza CC Attribution, convertito con `tools/build_gt.mjs corollah`.
- Stradali (giro 8): `gt_megane06_*` — "2006 Renault Mégane Grand Tour" di tonielpro520 (https://sketchfab.com/3d-models/2006-renault-megane-grand-tour-0e5443d16a374c349e54f29acdcd7b8f), licenza CC Attribution, convertito con `tools/build_gt.mjs megane06`.
- Stradali (giro 8): `gt_bmw335t_*` — "2009 BMW 335d Touring" di tonielpro520 (https://sketchfab.com/3d-models/2009-bmw-335d-touring-1e23d7c74d134f47918ac21e6ddde6bc), licenza CC Attribution, convertito con `tools/build_gt.mjs bmw335t`.
- Stradali (giro 8): `gt_saab93_*` — "2008 Saab 9-3 Turbo X Aero" di tonielpro520 (https://sketchfab.com/3d-models/2008-saab-9-3-turbo-x-aero-a1894b5f284044be80c5b1d340e2cf32), licenza CC Attribution, convertito con `tools/build_gt.mjs saab93`.
- Stradali (giro 8): `gt_bmw330_*` — "2006 BMW 330i" di tonielpro520 (https://sketchfab.com/3d-models/2006-bmw-330i-e0b76d9753fc4f458248c96c79021fdb), licenza CC Attribution, convertito con `tools/build_gt.mjs bmw330`.
- Stradali (giro 8): `gt_camry06_*` — "2006 Toyota Camry 24 G Limited" di tonielpro520 (https://sketchfab.com/3d-models/2006-toyota-camry-24-g-limited-3cf0bc6c19d14080a2cfdb80bc3efc57), licenza CC Attribution, convertito con `tools/build_gt.mjs camry06`.
- Stradali (giro 8): `gt_punto11_*` — "2011 Fiat Punto" di tonielpro520 (https://sketchfab.com/3d-models/2011-fiat-punto-888037316bf8471c96014aeec9975f1d), licenza CC Attribution, convertito con `tools/build_gt.mjs punto11`.
- Stradali (giro 8): `gt_newbeetle_*` — "2006 Volkswagen New Beetle" di tonielpro520 (https://sketchfab.com/3d-models/2006-volkswagen-new-beetle-a23fa370d29048ebb1e46a74441b34ee), licenza CC Attribution, convertito con `tools/build_gt.mjs newbeetle`.
- Stradali (giro 9): `gt_tucson15_*` — "2015 Hyundai Tucson" di razor24 (https://sketchfab.com/3d-models/2015-hyundai-tucson-7674a3bd168a451daf73fc0a33d39589), licenza CC Attribution, convertito con `tools/build_gt.mjs tucson15`.
- Stradali (giro 9): `gt_q7_*` — "2015 Audi Q7" di razor24 (https://sketchfab.com/3d-models/2015-audi-q7-65917c52e0b24f1289126128600ed7aa), licenza CC Attribution, convertito con `tools/build_gt.mjs q7`.
- Stradali (giro 9): `gt_countryman_*` — "2017 Mini Countryman" di razor24 (https://sketchfab.com/3d-models/2017-mini-countryman-8d5fd459a54d4a529c2be4c7ac444b01), licenza CC Attribution, convertito con `tools/build_gt.mjs countryman`.
- Stradali (giro 9): `gt_tt_*` — "2015 Audi TT Convertible" di razor24 (https://sketchfab.com/3d-models/2015-audi-tt-convertible-80cc29628e1b407d8e14d5ae0710f6fe), licenza CC Attribution, convertito con `tools/build_gt.mjs tt`.
- Stradali (giro 9): `gt_hondae_*` — "Honda e" di Nieve5677 (https://sketchfab.com/3d-models/honda-e-31d73224160f44aeaa1c53f07f9944b2), licenza CC Attribution, convertito con `tools/build_gt.mjs hondae`.
- Stradali (giro 9): `gt_xclass_*` — "Mercedes-Benz X-Class" di Nieve5677 (https://sketchfab.com/3d-models/mercedes-benz-x-class-22cf69c3c33d4b449ad4bc806f1c0dc5), licenza CC Attribution, convertito con `tools/build_gt.mjs xclass`.
- Stradali (giro 9): `gt_fiestan_*` — "Ford Fiesta" di Nieve5677 (https://sketchfab.com/3d-models/ford-fiesta-8c3d2a32d39349a3909b7282c805eab7), licenza CC Attribution, convertito con `tools/build_gt.mjs fiestan`.
- Stradali (giro 9): `gt_kona_*` — "Hyundai Kona" di Mona x Supercars (https://sketchfab.com/3d-models/hyundai-kona-343a128d7284471b91e7c4575910722e), licenza CC Attribution, convertito con `tools/build_gt.mjs kona`.
- Stradali (giro 9): `gt_nv200_*` — "2011 Nissan NV200 SV" di tonielpro520 (https://sketchfab.com/3d-models/2011-nissan-nv200-sv-1cd12df9e6824aba943ca7932c15d6a2), licenza CC Attribution, convertito con `tools/build_gt.mjs nv200`.
- Stradali (giro 9): `gt_sprinter19_*` — "2019 Mercedes-Benz Sprinter" di tonielpro520 (https://sketchfab.com/3d-models/2019-mercedes-benz-sprinter-5788a290ddb5483fbbd5831aeef829a1), licenza CC Attribution, convertito con `tools/build_gt.mjs sprinter19`.
- Stradali (giro 9): `gt_forester_*` — "Subaru Forester 2009" di Nieve5677 (https://sketchfab.com/3d-models/subaru-forester-2009-925112ae29514dcf89ccf2fc7020338e), licenza CC Attribution, convertito con `tools/build_gt.mjs forester`.
- Stradali (giro 9): `gt_a6c8_*` — "Audi A6 55 TFSI Quattro (C8)" di Mona x Supercars (https://sketchfab.com/3d-models/audi-a6-55-tfsi-quattro-c8-04925f2cea0c4090a58d13d88e3f16d9), licenza CC Attribution, convertito con `tools/build_gt.mjs a6c8`.
- Stradali (giro 9): `gt_a4b5_*` — "2000 Audi A4" di tonielpro520 (https://sketchfab.com/3d-models/2000-audi-a4-22f072849b6a409ebac3a0b13dbb099a), licenza CC Attribution, convertito con `tools/build_gt.mjs a4b5`.
- Stradali (giro 9): `gt_aclass_*` — "2000 Mercedes-Benz A-Class A140" di tonielpro520 (https://sketchfab.com/3d-models/2000-mercedes-benz-a-class-a140-c714a68eeb764048abe5487af83670ce), licenza CC Attribution, convertito con `tools/build_gt.mjs aclass`.
- Stradali (giro 9): `gt_c4lounge_*` — "2018 Citroën C4 Lounge" di tonielpro520 (https://sketchfab.com/3d-models/2018-citroen-c4-lounge-e330880f272449709c36050a393e1574), licenza CC Attribution, convertito con `tools/build_gt.mjs c4lounge`.
- Stradali (giro 9): `gt_x3_*` — "2020 BMW X3" di tonielpro520 (https://sketchfab.com/3d-models/2020-bmw-x3-5142078aebec406688e19401985050ec), licenza CC Attribution, convertito con `tools/build_gt.mjs x3`.
- Stradali (giro 9): `gt_fox_*` — "2004 Volkswagen Fox" di tonielpro520 (https://sketchfab.com/3d-models/2004-volkswagen-fox-2673fe0f4af14326abbdb5b8d704b4e7), licenza CC Attribution, convertito con `tools/build_gt.mjs fox`.
- Stradali (giro 9): `gt_tonale_*` — "2023 Alfa Romeo Tonale Veloce" di tonielpro520 (https://sketchfab.com/3d-models/2023-alfa-romeo-tonale-veloce-19e572df8609438e83d1583cad9a20d4), licenza CC Attribution, convertito con `tools/build_gt.mjs tonale`.
- Stradali (giro 9): `gt_renegade_*` — "2021 Jeep Renegade" di tonielpro520 (https://sketchfab.com/3d-models/2021-jeep-renegade-9cc773cb7f6e4f10893ea460aa11654b), licenza CC Attribution, convertito con `tools/build_gt.mjs renegade`.
- Stradali (giro 9): `gt_gla_*` — "2016 Mercedes-Benz GLA 200" di tonielpro520 (https://sketchfab.com/3d-models/2016-mercedes-benz-gla-200-5674a3983cb3493c899dab9d919f80ce), licenza CC Attribution, convertito con `tools/build_gt.mjs gla`.
- Stradali (giro 9): `gt_cayenne_*` — "2009 Porsche Cayenne Turbo S" di tonielpro520 (https://sketchfab.com/3d-models/2009-porsche-cayenne-turbo-s-c1af49d6ca2e41858e6e97c9461a8d0e), licenza CC Attribution, convertito con `tools/build_gt.mjs cayenne`.
- Stradali (giro 9): `gt_rav4_*` — "2021 Toyota RAV4 Hybrid" di tonielpro520 (https://sketchfab.com/3d-models/2021-toyota-rav4-hybrid-de74fe4e98004c92b1103947597d1b53), licenza CC Attribution, convertito con `tools/build_gt.mjs rav4`.
- Stradali (giro 9): `gt_s60r_*` — "2003 Volvo S60 R" di tonielpro520 (https://sketchfab.com/3d-models/2003-volvo-s60-r-79fc4c851bb64c18a5adc92e9330b626), licenza CC Attribution, convertito con `tools/build_gt.mjs s60r`.
- Stradali (giro 9): `gt_e500_*` — "2021 Fiat e500" di tonielpro520 (https://sketchfab.com/3d-models/2021-fiat-e500-94dd3a8ce4ad45c8819541a33cb400b2), licenza CC Attribution, convertito con `tools/build_gt.mjs e500`.
- Stradali (giro 9): `gt_expert_*` — "2012 Peugeot Expert" di tonielpro520 (https://sketchfab.com/3d-models/2012-peugeot-expert-685aadd153804845a8f022d3e9ea4a0f), licenza CC Attribution, convertito con `tools/build_gt.mjs expert`.
- Stradali (giro 10): `gt_veloster_*` — "2013 Hyundai Veloster Turbo" di tonielpro520 (https://sketchfab.com/3d-models/2013-hyundai-veloster-turbo-274079ecb1b84307897656c09ee3376a), licenza CC Attribution, convertito con `tools/build_gt.mjs veloster`.
- Stradali (giro 10): `gt_v40n_*` — "2018 Volvo V40" di tonielpro520 (https://sketchfab.com/3d-models/2018-volvo-v40-299852c2ebde4209a4007dbf2e2165e3), licenza CC Attribution, convertito con `tools/build_gt.mjs v40n`.
- Stradali (giro 10): `gt_x2_*` — "2020 BMW X2" di tonielpro520 (https://sketchfab.com/3d-models/2020-bmw-x2-0171e70eb4df4b47878c3cd81e698a3e), licenza CC Attribution, convertito con `tools/build_gt.mjs x2`.
- Stradali (giro 10): `gt_modely_*` — "2021 Tesla Model Y" di tonielpro520 (https://sketchfab.com/3d-models/2021-tesla-model-y-59e2ead369984b1a85c800ff6cf6789d), licenza CC Attribution, convertito con `tools/build_gt.mjs modely`.
- Stradali (giro 10): `gt_stelvio_*` — "2017 Alfa Romeo Stelvio Quadrifoglio" di tonielpro520 (https://sketchfab.com/3d-models/2017-alfa-romeo-stelvio-quadrifoglio-b6e382aee4a44fb3b1222d7191470640), licenza CC Attribution, convertito con `tools/build_gt.mjs stelvio`.
- Stradali (giro 10): `gt_imiev_*` — "2010 Mitsubishi I MiEV" di tonielpro520 (https://sketchfab.com/3d-models/2010-mitsubishi-i-miev-392afed23f6f41c8a4fe7710d1386255), licenza CC Attribution, convertito con `tools/build_gt.mjs imiev`.
- Stradali (giro 10): `gt_ml250_*` — "2013 Mercedes-Benz ML250 Bluetec Executive" di tonielpro520 (https://sketchfab.com/3d-models/2013-mercedes-benz-ml250-bluetec-executive-03d647d99f9348328391cd7b1394c7e2), licenza CC Attribution, convertito con `tools/build_gt.mjs ml250`.
- Stradali (giro 10): `gt_rapid_*` — "2020 Skoda Rapid" di tonielpro520 (https://sketchfab.com/3d-models/2020-skoda-rapid-bdf27493e8eb45b29a0160d2c1fb3ecb), licenza CC Attribution, convertito con `tools/build_gt.mjs rapid`.
- Stradali (giro 10): `gt_fit09_*` — "2009 Honda Fit" di ActsOfDoge (https://sketchfab.com/3d-models/2009-honda-fit-808696911a134c2683f012447e7ea8e3), licenza Free Standard, convertito con `tools/build_gt.mjs fit09`.
- Stradali (giro 10): `gt_carens_*` — "2013 Kia Carens/Rondo" di ActsOfDoge (https://sketchfab.com/3d-models/2013-kia-carensrondo-5bb6560e6cec48a688f4b6fae13ad1c8), licenza Free Standard, convertito con `tools/build_gt.mjs carens`.
- Stradali (giro 10): `gt_smax_*` — "2016 Ford S-Max" di ActsOfDoge (https://sketchfab.com/3d-models/2016-ford-s-max-3899745f6e0e4946b0ec1cdf40c887dc), licenza Free Standard, convertito con `tools/build_gt.mjs smax`.
- Stradali (giro 10): `gt_primera_*` — "1996 Nissan Primera Traveller" di ActsOfDoge (https://sketchfab.com/3d-models/1996-nissan-primera-traveller-e4f9476f39f04ade83aedf7ed76cfe09), licenza Free Standard, convertito con `tools/build_gt.mjs primera`.
- Stradali (giro 10): `gt_c32_*` — "2003 Mercedes-Benz C32 AMG" di ActsOfDoge (https://sketchfab.com/3d-models/2003-mercedes-benz-c32-amg-5e3aba32e92e45778901f499857b6285), licenza Free Standard, convertito con `tools/build_gt.mjs c32`.
- Stradali (giro 10): `gt_sonata_*` — "2015 Hyundai Sonata" di ActsOfDoge (https://sketchfab.com/3d-models/2015-hyundai-sonata-66a5de5652de4e8fac7177f62e773383), licenza Free Standard, convertito con `tools/build_gt.mjs sonata`.
- Stradali (giro 10): `gt_galant_*` — "1993 Mitsubishi Galant" di ActsOfDoge (https://sketchfab.com/3d-models/1993-mitsubishi-galant-43ffcb801c56495287a5ba77c71b5ed6), licenza Free Standard, convertito con `tools/build_gt.mjs galant`.
- Stradali (giro 10): `gt_hilux05_*` — "2005 Toyota Hilux" di ActsOfDoge (https://sketchfab.com/3d-models/2005-toyota-hilux-9fa85fabdd834a30a6fa511094b630df), licenza Free Standard, convertito con `tools/build_gt.mjs hilux05`.
- Stradali (giro 10): `gt_impala08_*` — "2008 Chevrolet Impala" di ActsOfDoge (https://sketchfab.com/3d-models/2008-chevrolet-impala-e495339b9f204d67acf77b617b71664c), licenza Free Standard, convertito con `tools/build_gt.mjs impala08`.
- Stradali (giro 10): `gt_stinger_*` — "2018 Kia Stinger" di ActsOfDoge (https://sketchfab.com/3d-models/2018-kia-stinger-bd8fe7b7fcd343d5be21aac8c06826a4), licenza Free Standard, convertito con `tools/build_gt.mjs stinger`.
- Stradali (giro 10): `gt_gladiator_*` — "2020 Jeep Gladiator" di ActsOfDoge (https://sketchfab.com/3d-models/2020-jeep-gladiator-903cd4f7ccb54aef96f8cb98dc4ec77b), licenza Free Standard, convertito con `tools/build_gt.mjs gladiator`.
- Stradali (giro 10): `gt_lx570_*` — "2016 Lexus LX 570" di ActsOfDoge (https://sketchfab.com/3d-models/2016-lexus-lx-570-f3f59ff2ff04469a82a56f6e53de826d), licenza Free Standard, convertito con `tools/build_gt.mjs lx570`.
- Stradali (giro 10): `gt_z350_*` — "2004 Nissan 350Z" di ActsOfDoge (https://sketchfab.com/3d-models/2004-nissan-350z-91f4295f7e6e4d56bab3e8a039546fa8), licenza Free Standard, convertito con `tools/build_gt.mjs z350`.
- Stradali (giro 10): `gt_f150_*` — "2015 Ford F-150" di ActsOfDoge (https://sketchfab.com/3d-models/2015-ford-f-150-0d90c08aeb4544b1a73cd35084ffa4a0), licenza Free Standard, convertito con `tools/build_gt.mjs f150`.
- Stradali (giro 10): `gt_verano_*` — "2016 Buick Verano" di ActsOfDoge (https://sketchfab.com/3d-models/2016-buick-verano-8d58bc468a134db6ab9d2ad9234a807e), licenza Free Standard, convertito con `tools/build_gt.mjs verano`.
- Stradali (giro 10): `gt_explorer16_*` — "2016 Ford Explorer" di ActsOfDoge (https://sketchfab.com/3d-models/2016-ford-explorer-8424c0720ec14dd594f369b40a5f939d), licenza Free Standard, convertito con `tools/build_gt.mjs explorer16`.
- Stradali (giro 10): `gt_magnum_*` — "2008 Dodge Magnum SRT" di ActsOfDoge (https://sketchfab.com/3d-models/2008-dodge-magnum-srt-377f29fd78224289b5a5d0af24b52f54), licenza Free Standard, convertito con `tools/build_gt.mjs magnum`.
- Stradali (giro 11): `gt_x4_*` — "2020 BMW X4" di tonielpro520 (https://sketchfab.com/3d-models/2020-bmw-x4-bc3e714e021b44f4844ddf847288e99a), licenza CC Attribution, convertito con `tools/build_gt.mjs x4`.
- Stradali (giro 11): `gt_x5_*` — "2009 BMW X5 XDrive 4.8i" di tonielpro520 (https://sketchfab.com/3d-models/2009-bmw-x5-xdrive-48i-08b867223842444baaf88bd442991c5f), licenza CC Attribution, convertito con `tools/build_gt.mjs x5`.
- Stradali (giro 11): `gt_cls250_*` — "2012 MB CLS 250 CDI" di tonielpro520 (https://sketchfab.com/3d-models/2012-mb-cls-250-cdi-f678c30cbe14447ab8ce92d37a301f4c), licenza CC Attribution, convertito con `tools/build_gt.mjs cls250`.
- Stradali (giro 11): `gt_model3n_*` — "2024 Tesla Model 3 + Interior" di tonielpro520 (https://sketchfab.com/3d-models/2024-tesla-model-3-interior-61ddcbdbd3854c239e0c95bf60b00022), licenza CC Attribution, convertito con `tools/build_gt.mjs model3n`.
- Stradali (giro 11): `gt_z4_*` — "2013 BMW Z4 sDrive28i M Sport" di tonielpro520 (https://sketchfab.com/3d-models/2013-bmw-z4-sdrive28i-m-sport-6bf5cf85a1ae43d3b32d1809e8f40941), licenza CC Attribution, convertito con `tools/build_gt.mjs z4`.
- Stradali (giro 11): `gt_a4c_*` — "2019 Alfa Romeo 4C Spider" di tonielpro520 (https://sketchfab.com/3d-models/2019-alfa-romeo-4c-spider-ae0f680cc2494f12b3f78b6dfd9ad5ff), licenza CC Attribution, convertito con `tools/build_gt.mjs a4c`.
- Stradali (giro 11): `gt_b740_*` — "2011 BMW 740Li" di tonielpro520 (https://sketchfab.com/3d-models/2011-bmw-740li-ffd34b20db5a431a884bb5cdb9b1de26), licenza CC Attribution, convertito con `tools/build_gt.mjs b740`.
- Stradali (giro 11): `gt_wrv_*` — "2023 Honda WR-VRS" di tonielpro520 (https://sketchfab.com/3d-models/2023-honda-wr-vrs-7a93db5cac864d92b3656c677416be22), licenza CC Attribution, convertito con `tools/build_gt.mjs wrv`.
- Stradali (giro 11): `gt_swift04_*` — "2004 Suzuki Swift" di tonielpro520 (https://sketchfab.com/3d-models/2004-suzuki-swift-69fb5558b67c4bdb9b945bc338f02b11), licenza CC Attribution, convertito con `tools/build_gt.mjs swift04`.
- Stradali (giro 11): `gt_s4b5_*` — "1997 Audi S4 B5" di tonielpro520 (https://sketchfab.com/3d-models/1997-audi-s4-b5-8bdf52403bef4129a4ce4f5bd1341379), licenza CC Attribution, convertito con `tools/build_gt.mjs s4b5`.
- Stradali (giro 11): `gt_rapide_*` — "2010 Aston Martin Rapide" di tonielpro520 (https://sketchfab.com/3d-models/2010-aston-martin-rapide-3a6eab743fa0448bbc5e59a00376f5d4), licenza CC Attribution, convertito con `tools/build_gt.mjs rapide`.
- Stradali (giro 11): `gt_escalade_*` — "2007 Cadillac Escalade" di ActsOfDoge (https://sketchfab.com/3d-models/2007-cadillac-escalade-af13ac3244d24a678a4f6da97dd72eef), licenza Free Standard, convertito con `tools/build_gt.mjs escalade`.
- Stradali (giro 11): `gt_e150_*` — "1998 Ford E-150" di ActsOfDoge (https://sketchfab.com/3d-models/1998-ford-e-150-d9f7f45ca7e445a29a4a08d5b751bb47), licenza Free Standard, convertito con `tools/build_gt.mjs e150`.
- Stradali (giro 11): `gt_qporte_*` — "2008 Maserati Quattroporte Executive GT" di tonielpro520 (https://sketchfab.com/3d-models/2008-maserati-quattroporte-executive-gt-b9a47f77fb8e4de19f16e372678924e2), licenza CC Attribution, convertito con `tools/build_gt.mjs qporte`.
- Stradali (giro 11): `gt_dbx_*` — "2022 Aston Martin DBX" di tonielpro520 (https://sketchfab.com/3d-models/2022-aston-martin-dbx-4f0d47dfd33049f88847d7d0ba119765), licenza CC Attribution, convertito con `tools/build_gt.mjs dbx`.
- Stradali (giro 11): `gt_jagmk2_*` — "1962 Jaguar MK2" di tonielpro520 (https://sketchfab.com/3d-models/1962-jaguar-mk2-5a58d1a8eb2043af8916e828fc9d7ff4), licenza CC Attribution, convertito con `tools/build_gt.mjs jagmk2`.
- Stradali (giro 11): `gt_s2_*` — "1992 Audi S2 Avant" di tonielpro520 (https://sketchfab.com/3d-models/1992-audi-s2-avant-939dc6336dfe4fbd99fdb3608d58de56), licenza CC Attribution, convertito con `tools/build_gt.mjs s2`.
- Stradali (giro 11): `gt_alpinab3_*` — "1995 Alpina B3 3.0/1 Edition 30 Coupe (E36)" di tonielpro520 (https://sketchfab.com/3d-models/1995-alpina-b3-301-edition-30-coupe-e36-0ec94258ee2a463caae3b8958e1da215), licenza CC Attribution, convertito con `tools/build_gt.mjs alpinab3`.
- Stradali (giro 11): `gt_audiv8_*` — "1988 Audi V8 A11" di tonielpro520 (https://sketchfab.com/3d-models/1988-audi-v8-a11-aa099ce879f34eddb19d3073b8d6bfbe), licenza CC Attribution, convertito con `tools/build_gt.mjs audiv8`.
- Stradali (giro 11): `gt_p911_64_*` — "1964 Porsche 911" di tonielpro520 (https://sketchfab.com/3d-models/1964-porsche-911-ab60b9e064e645ab96aeabe7772e4d49), licenza CC Attribution, convertito con `tools/build_gt.mjs p911_64`.
- Stradali (giro 11): `gt_rabbit_*` — "1980 Volkswagen Rabbit Pickup" di tonielpro520 (https://sketchfab.com/3d-models/1980-volkswagen-rabbit-pickup-8c5dce843d954d9d9e5a6cbf44d06970), licenza CC Attribution, convertito con `tools/build_gt.mjs rabbit`.
- Stradali (giro 11): `gt_comanche_*` — "1987 Jeep Comanche" di tonielpro520 (https://sketchfab.com/3d-models/1987-jeep-comanche-6380330f485d4798858d9c9027b281d9), licenza CC Attribution, convertito con `tools/build_gt.mjs comanche`.
- Stradali (giro 11): `gt_fj40_*` — "1976 Toyota Land Cruiser FJ40" di tonielpro520 (https://sketchfab.com/3d-models/1976-toyota-land-cruiser-fj40-a4e58b09ce48444ca6164834c310880d), licenza CC Attribution, convertito con `tools/build_gt.mjs fj40`.
- Stradali (giro 11): `gt_etype_*` — "1962 Jaguar XKE Coupe" di tonielpro520 (https://sketchfab.com/3d-models/1962-jaguar-xke-coupe-2cd3e69ac2244bb8a32199e394bc5f7b), licenza CC Attribution, convertito con `tools/build_gt.mjs etype`.
- Stradali (giro 11): `gt_sec560_*` — "1965 Mercedes-Benz 560 SEC" di tonielpro520 (https://sketchfab.com/3d-models/1965-mercedes-benz-560-sec-8a810497a3274770a5ea62fac0a56a72), licenza CC Attribution, convertito con `tools/build_gt.mjs sec560`.
- Stradali: `gt_silvia_*` — "1990 Nissan Silvia K's Diamond Selection (S13)" di OUTPISTON (https://sketchfab.com/3d-models/1990-nissan-silvia-ks-diamond-selection-s13-a544d0fa26e241fa8e0b27dcb627afd1), licenza CC Attribution-NonCommercial-ShareAlike, convertito con `tools/build_gt.mjs silvia`.

## Rally
**Toyota GR Yaris Rally WRC**, **Hyundai i20 WRC** — autore: [vecarz](https://sketchfab.com/heynic) (www.vecarz.com, Sketchfab), licenza [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
Fonti: https://sketchfab.com/3d-models/toyota-gr-yaris-rally-wrc-wwwvecarzcom-1c2ce5ff548f4ab49d72183d1e0f2afe ·
https://sketchfab.com/3d-models/hyundai-i20-wrc-wwwvecarzcom-264b618c43594d72967e53d9c61a3452
**2021 Ford Puma Rally1** — autore: [kevin (ケビン)](https://sketchfab.com/sohyalebret) (Sketchfab), licenza [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
Fonte: https://sketchfab.com/3d-models/2021-ford-puma-rally1-b66d0653ceec4a9dbe9e51ef6e0153ce
File `gt_yarisr1_*.glb`, `gt_i20r1_*.glb`, `gt_pumar1_*.glb` = versioni modificate (script `tools/build_gt.mjs`): abitacolo e motore tolti,
scala vera dal passo, ruote separate in quattro, poligoni ridotti, texture ridimensionate.

**Col de Turini** (prova speciale del Rally di Monte Carlo): strade, paesi, boschi da OpenStreetMap (© OpenStreetMap contributors, ODbL);
quote lungo la strada dal rilievo IGN RGE ALTI (Licence Ouverte); terreno attorno dai riquadri Terrarium (SRTM/GMTED, Mapzen/AWS).
Costruita con `tools/build_stage.py`.

## Fiat Fiorino Natural Power
**Fiat Fiorino** — autore: [Marcy_BeamNG_Lover](https://sketchfab.com/marcymac) (Sketchfab, da una mod di BeamNG), licenza [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
Fonte: https://sketchfab.com/3d-models/fiat-fiorino-beaf9dfe1edd445399edd4817350c6ee
File `gt_fiorino_*.glb` = versioni modificate (`tools/prep_fiorino.mjs` + `tools/build_gt.mjs`): pezzi doppi, abitacolo e accessori
tolti, gomme 205/65 R15 aggiunte, ruota copiata nei quattro passaruota, poligoni ridotti, normali ricalcolate.

## Red Bull X2010
**2010 Redbull X2010** — autore: [Dave Love](https://sketchfab.com/Tyler_Dave) (Sketchfab), licenza [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
Fonte: https://sketchfab.com/3d-models/2010-redbull-x2010-093eb21a4cf64cefb560d2cf4691cf3d
File `gt_x2010_*.glb` = versioni modificate (script `tools/build_gt.mjs`): interni minori tolti, ruote separate in quattro, poligoni ridotti.

## MotoGP
- `moto_duc_hi.glb`, `moto_duc_mid.glb` — "Ducati Lenovo Team - MotoGP26" di KennyVertex (Sketchfab, CC BY 4.0),
  https://sketchfab.com/3d-models/ducati-lenovo-team-motogp26-497ac78767344110a0046a3ab4a5d058 —
  cavalletto tolto, ruote separate, poligoni e texture ridotti (tools/build_moto.mjs); le altre squadre
  sono la stessa moto ridipinta nel gioco. Il pilota è disegnato dal gioco.

## Camion da corsa
Licenza di tutti e tre: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). File `gt_tman_*`, `gt_tmerc_*`, `gt_tscan_*` = versioni modificate
(`tools/build_gt.mjs`): girati, in scala vera dal passo (3,6 m), ruote separate, poligoni ridotti; la Scania (senza texture) ha i colori dati dal gioco.
- **Race Truck (Man)** — [LuizZed36](https://sketchfab.com/LuizZed36) — https://sketchfab.com/3d-models/race-truck-man-be9cea61307f4ed7a082afe08c336a2e
- **Race Truck (Mercedes-Benz)** — [LuizZed36](https://sketchfab.com/LuizZed36) — https://sketchfab.com/3d-models/race-truck-mercedes-benz-4f9b0a2067a04df89a5896dfe4e18ca7
- **European Racing Truck (no textures)** — [Bryan Rodgers](https://sketchfab.com/BryanRodgers) — https://sketchfab.com/3d-models/european-racing-truck-no-textures-8acf920e7ce5424f9266ddbfc544afdb

## IndyCar
**team penske indycar (2023)** — autore: [amogusstrikesback2](https://sketchfab.com/amogusstrikesback2) (Sketchfab), licenza [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
Fonte: https://sketchfab.com/3d-models/team-penske-indycar-2023-e666b32378d1437d8fee058bdea6bda5
File `indy_hi.glb` (dettaglio LOD0) e `indy_mid.glb` (LOD1) = versioni modificate (`tools/prep_indy.mjs` + `tools/build_gt.mjs`):
in scala vera dal passo, ruote separate; le altre squadre sono la stessa vettura ridipinta nel gioco. Il casco è disegnato dal gioco.

## F1 2026: le squadre
Tutti di [Dave Love](https://sketchfab.com/Tyler_Dave) (Sketchfab), licenza [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). File `f1_<squadra>_hi.glb` e `_mid.glb` = versioni modificate (`tools/build_gt.mjs`): ruote separate in quattro, volante, cinture, display e luci dell'abitacolo tolti, poligoni e texture ridotti. Le Red Bull sono la RB22 originale.
- **2026 McLaren MCL40** (`f1_mclaren_*`) — https://sketchfab.com/3d-models/2026-mclaren-mcl40-96214ad5624f42a0861f77008f8d29e7 · CC Attribution
- **2026 Ferrari SF-26** (`f1_ferrari_*`) — https://sketchfab.com/3d-models/2026-ferrari-sf-26-e5ca6cecdc42449283f4bed27360f2a7 · CC Attribution
- **2026 Mercedes W17** (`f1_mercedes_*`) — https://sketchfab.com/3d-models/2026-mercedes-w17-b806f1e70aa343219e7158169549b97b · CC Attribution
- **2026 Aston Martin AMR26** (`f1_aston_*`) — https://sketchfab.com/3d-models/2026-aston-martin-amr26-a50d1c7bc086455c9412470d93fc3fc7 · CC Attribution
- **2026 Williams FW48** (`f1_williams_*`) — https://sketchfab.com/3d-models/2026-williams-fw48-4efa51e6d64a4192a83418f1b715c671 · CC Attribution
- **2026 Audi R26** (`f1_audi_*`) — https://sketchfab.com/3d-models/2026-audi-r26-32bf228264b047669b100b0f1b8769ac · CC Attribution
- **2026 Haas VF-26** (`f1_haas_*`) — https://sketchfab.com/3d-models/2026-haas-vf-26-1f41e03886724bc6acd16c92402989bc · CC Attribution
- **2026 Cadillac MAC-26** (`f1_cadillac_*`) — https://sketchfab.com/3d-models/2026-cadillac-mac-26-95bcd37aa7c649779efc33b90b6c023e · CC Attribution
- **2025 Alpine A525** (`f1_alpine_*`, la 2026 non è ancora disponibile) — di abuhossain844, https://sketchfab.com/3d-models/2025-alpine-a525-5f029644bc2d4eaebbec88712ea46dfa · CC Attribution; tolti anche meccanici, ombrello, portatile e telecamera
- **Visa Cash App RB VCARB 01** (`f1_rb_*`, livrea 2024; le 2025 e 2026 non sono disponibili) — di bachlamanh406, https://sketchfab.com/3d-models/visa-cash-app-red-bull-racing-vcarb01-b9fd0d3d26e349cebfceed712b577f97 · CC Attribution; cerchi separati (`tools/split_wheels.mjs`), triangoli ridotti (`tools/simplify_uv.mjs`), girata nel verso del gioco

## SRT Tomahawk X Vision Gran Turismo
**Dodge SRT Tomahawk** — autore: [sohyalebret](https://sketchfab.com/sohyalebret) (Sketchfab), licenza [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
Fonte: https://sketchfab.com/3d-models/dodge-srt-tomahawk-8d3947bd24cb4f4d867437d00c1d0cf3
File `gt_tomahawk_hi.glb` e `gt_tomahawk_mid.glb` = versioni modificate (`tools/build_gt.mjs`): in scala vera dal passo, ruote separate,
interni minuti tolti, poligoni e texture ridotti; i pannelli dell'aerodinamica attiva restano pezzi separati per aprirsi in frenata.

## Safety car (F1)
**Mercedes Amg Gt Bs Safety Car** — autore: [DR1KING100K](https://sketchfab.com/DR1KING100K) (Sketchfab), licenza [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
Fonte: https://sketchfab.com/3d-models/mercedes-amg-gt-bs-safety-car-8fda6fc1fc4741b78890d3b548b2d990
File `gt_amgsc_hi.glb` e `gt_amgsc_mid.glb` = versioni modificate: materiali e colori rifatti dal nome dei pezzi (il file non ha
texture: `tools/prep_amgsc.mjs`), abitacolo tolto, ruote separate, poligoni ridotti (`tools/build_gt.mjs`).

## Oggetti a bordo pista (`assets/props/`)
Preparati con `tools/build_props.mjs`: solo i pezzi che servono, in metri, poligoni e texture ridotti.
- **Race Track Assets Pack** — autore: [alex20010804](https://sketchfab.com/alex20010804) (Sketchfab), licenza [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
  Fonte: https://sketchfab.com/3d-models/race-track-assets-pack-4a863e7005d647adb2f72775cf41e808
  File `startlights.glb` (pannello delle luci di partenza), `cone.glb`, `post.glb`, `concrete.glb`, `tyres.glb`, `catchfence.glb`,
  `armco.glb`, `mast.glb`, `brake50/100/150/200.glb`.
- **Square Truss Straight Segment 21** — autore: [akerStudio](https://sketchfab.com/akerStudio) (Sketchfab), licenza [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
  Fonte: https://sketchfab.com/3d-models/square-truss-straight-segment-21-f43719b6267645a587a9d3959b5f2d2b
  File `truss.glb` (traliccio del portale delle luci di partenza).
- **F1 Garage** — autore: [kevinnavarrolazcano](https://sketchfab.com/kevinnavarrolazcano) (Sketchfab), licenza [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
  Fonte: https://sketchfab.com/3d-models/f1-garage-6b2a72503e4249d3a4cc25f86d206dac
  File `garage.glb` (arredo dei box: senza pareti, soffitto, facciata, pavimento e macchie d'olio).
- **TECPRO Barriers** — autore: [DylanJade3D](https://sketchfab.com/DylanJade3D) (Sketchfab), licenza [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
  Fonte: https://sketchfab.com/3d-models/tecpro-barriers-03701e54c27b418e9e1dfda73d69dc76
  File `tecpro.glb`.
- **Chain Link Fence Low Poly Version** — autore: [Polygons_Oh_My](https://sketchfab.com/Polygons_Oh_My) (Sketchfab), licenza [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
  Fonte: https://sketchfab.com/3d-models/chain-link-fence-low-poly-version-f7d34687536a45108fac3bf1a1055ee2
  File `fence.glb` (reti di protezione lungo la pista, a pannelli che seguono il muro).
- **Male / Female Low Poly Game Character** — autore: [gabrielmendesm](https://sketchfab.com/gabrielmendesm), licenza CC BY 4.0 · https://sketchfab.com/3d-models/male-low-poly-game-character-7ec02ad4468249638334a2111b446231 · https://sketchfab.com/3d-models/female-low-poly-game-character-54a4203e58cf464eb57d68bea90e8598 — File `man.glb`, `woman.glb` (spettatori e commissari).
- **Camping Tent** — autore: [vslite](https://sketchfab.com/vslite), licenza CC BY 4.0 · https://sketchfab.com/3d-models/camping-tent-de0a998240be43edb399d9492e3512f5 — File `tent.glb`.
- **Motorhome RV** — autore: [pistonstone](https://sketchfab.com/pistonstone), licenza CC BY 4.0 · https://sketchfab.com/3d-models/motorhome-rv-4574fbdfb8af498d8e61fd4d43018c9e — File `camper.glb`.
- **Wind Turbine** — autore: [ShivanshSingh](https://sketchfab.com/ShivanshSingh), licenza CC BY 4.0 · https://sketchfab.com/3d-models/wind-turbine-285032402a8543ae8bf3e3c4d8c9f98a — File `turbine.glb`.
- **Hot Air Balloon** — autore: [leoni](https://sketchfab.com/leoni), licenza CC BY 4.0 · https://sketchfab.com/3d-models/hot-air-balloon-4b6c2073c9724440ae5da71ba19f05e8 — File `balloon.glb`.
- **European House #1 / #2 / #3** — autore: [Satik64](https://sketchfab.com/Satik64), licenza CC BY 4.0 · https://sketchfab.com/3d-models/european-house-1-a81c9bcf068f47ccb737bead5fac3e0d · https://sketchfab.com/3d-models/european-house-2-c44f6b63ce494780856947d6c337aa0d · https://sketchfab.com/3d-models/european-house-3-ebdc29841f4d4b1fbc3d63c841a0a48a — File `house1.glb`, `house2.glb`, `house3.glb` (case del paese, colori delle pareti cambiati).
- **Low Poly Church** — autore: [Yanez-Designs](https://sketchfab.com/Yanez-Designs), licenza CC BY 4.0 · https://sketchfab.com/3d-models/low-poly-church-132e19cdff9247f092c8d85f903d67fc — File `church.glb`.
- **LED Stand Panel** — autore: [MCvojtik](https://sketchfab.com/MCvojtik), licenza CC BY 4.0 · https://sketchfab.com/3d-models/led-stand-panel-5504b029f7e04cbe9975f6dd93360207 — File `ledpanel.glb` (pannelli luminosi delle bandiere ai posti dei commissari; lo schermo si accende giallo/verde).
- **MAN TGX 2010 V8 – High-Detail Semi-Truck** — autore: [DevPoly3D](https://sketchfab.com/DevPoly3D), licenza CC BY 4.0 · https://sketchfab.com/3d-models/man-tgx-2010-v8-high-detail-semi-truck-34ce748d9a4b4de7b035cfe5cb97f5d1 — File `tractor.glb` (motrici dei camion delle squadre nel paddock, ricolorate).
- **Semi Trailer Low poly Animated** — autore: [Artbor](https://sketchfab.com/Artbor), licenza CC BY 4.0 · https://sketchfab.com/3d-models/semi-trailer-low-poly-animated-c40a3fb85f1c4d28a4c6c23710819c14 — File `trailer.glb` (rimorchi nel paddock, con i colori delle squadre).
- **Modern Office Building** — autore: [cn-entertainment](https://sketchfab.com/cn-entertainment), licenza CC BY 4.0 · https://sketchfab.com/3d-models/modern-office-building-3f54b8d7a7064b0da523c49187efcf60 — File `hospitality.glb` (hospitality delle squadre nel paddock; pareti schiarite, cornice nel colore della squadra).
- **Ringlock Mobile Tower** — autore: [Meka_Canon](https://sketchfab.com/Meka_Canon), licenza CC BY 4.0 · https://sketchfab.com/3d-models/ringlock-mobile-tower-05e5604ed6884ba8afc4736d09c5daba — File `scaffold.glb` (torri delle telecamere TV).
- **Autodromo Nazionale Monza Circuit 2020 layout** — caricato da [Tyler_Dave](https://sketchfab.com/Tyler_Dave) (Sketchfab, indicato CC BY 4.0) · https://sketchfab.com/3d-models/autodromo-nazionale-monza-circuit-2020-layout-25ed955115094de382935aa6d1a1e9c6 — File `pits_monza.glb`: l'edificio dei box (tettoia, terrazza e tende sul tetto, retro; il piano terra con i garage è del gioco). **Attenzione:** viene dal videogioco F1 ufficiale (Codemasters/EA); è nel gioco per scelta del proprietario e va tolto se il gioco viene pubblicato davvero.
- **Yas Marina Circuit Abu Dhabi 2021 layout** — caricato da [Tyler_Dave](https://sketchfab.com/Tyler_Dave) (Sketchfab, indicato CC BY 4.0) · https://sketchfab.com/3d-models/yas-marina-circuit-abu-dhabi-2021-layout-c41b4e19912b4d79886bcd8d7d2536af — File `yashotel.glb`: solo lo Yas Hotel (W Abu Dhabi) con la vela e il ponte sopra la pista; file `pits_yasmarina.glb`: l'edificio dei box (piani di sopra, Paddock Club, edifici delle squadre e torre di controllo; il piano terra con i garage è del gioco). **Attenzione:** il modello viene dal videogioco F1 ufficiale (Codemasters/EA), quindi i diritti veri sono loro; è nel gioco per scelta del proprietario e va tolto se il gioco viene pubblicato davvero.
- **Race Track/ Stadium Viewing Stand and Seating** — autore: [william.p7](https://sketchfab.com/william.p7), licenza CC BY 4.0 · https://sketchfab.com/3d-models/race-track-stadium-viewing-stand-and-seating-f47b51bcda6e449495795c66eb7089a9 — File `stand.glb`.
- **2.5x2.5m Portable security cabin** — autore: [elbhire](https://sketchfab.com/elbhire), licenza CC BY 4.0 · https://sketchfab.com/3d-models/3d-of-25x25m-portable-security-cabin-d5ece74abc304e3f82f431b44c42e454 — File `cabin.glb` (solo la cabina chiusa).
- **Footbridge** — autore: [finaltouch_1a](https://sketchfab.com/finaltouch_1a), licenza CC BY 4.0 · https://sketchfab.com/3d-models/footbridge-c522e5e8badd475f9820d27f06d6153b — File `footbridge.glb`.
- **Billboard - Lowpoly** — autore: [rkmorello](https://sketchfab.com/rkmorello), licenza CC BY 4.0 · https://sketchfab.com/3d-models/billboard-lowpoly-baadeaf2bab344a4a909f6d3a19375b7 — File `billboard.glb` (cartelloni e maxischermo; sulla faccia gli sponsor e la diretta del gioco).
- **Studio Camera** — autore: [GeniusPilot2016](https://sketchfab.com/GeniusPilot2016), licenza CC BY 4.0 · https://sketchfab.com/3d-models/studio-camera-5f1bcd2fdb3c41668a868357054f7203 — File `tvcam.glb` (telecamere TV).
