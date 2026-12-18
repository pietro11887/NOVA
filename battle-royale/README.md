# Nova Royale

Battle royale in 3D (Three.js) in terza persona: ci si lancia da un aereo su un'isola, si raccolgono armi e cure, si costruiscono muri e rampe e si resta dentro la zona sicura mentre la tempesta si stringe. Vince l'ultimo in piedi contro 9–99 bot.

- **Armi** (stile sparatutto militare): fucile d'assalto, mitraglietta, fucile a pompa, fucile di precisione con mirino, pistola. Cinque rarità (comune → leggendaria) che aumentano il danno, colpi alla testa, calo del danno con la distanza, rinculo, dispersione all'anca e in mira, ricarica (colpo per colpo per il fucile a pompa).
- **Bottino**: armi e munizioni a terra, forzieri luccicanti, bende, medikit, scudi piccoli e grandi, legno. Chi viene eliminato lascia cadere tutto.
- **Costruzione**: muri, pavimenti e rampe su una griglia di 4 m (10 legno l'uno), distruttibili. Il legno si raccoglie col piccone da alberi e oggetti.
- **Tempesta**: 8 fasi, il prossimo cerchio è sulla mappa, il danno cresce fase dopo fase.
- **Mappa**: disegnata a mano e ricostruita in 3D, circa 3,2 × 3,2 km: un'isola principale con tre isole minori (Isola Croce, Isola Arco, Isola Lunga). Il fiume attraversa l'isola con affluenti, un lago (Lago Sorgente), una cascata e 7 ponti. Ci sono una foresta molto fitta (Bosco Nero), un altopiano e una montagna innevata (Monte Gelo, ~250 m), oltre a pianure, una palude e spiagge. Ha 16 luoghi: Nova City, Borgo Sorgente, Aeroporto, Base Radar, Rocca Antica, Porto Ruggine, Cava Grigia, Campi Dorati, Borgo Fiume, Deposito 7, Faro Croce, Baia Arco, Spiaggia Lunga, ecc. Strade collegano i luoghi.
- **Grafica**: il terreno è a blocchi con livelli di dettaglio, e alberi, cespugli, rocce ed erba (modelli Sketchfab) vengono caricati solo vicino alla camera, mossi dal vento. L'acqua ha corrente, schiuma e profondità, e il cielo ha nuvole e nebbia che si allarga in quota. Tre preset di qualità (basso/medio/alto).
- **Veicoli**: jeep sulle strade e barche sul fiume e sul mare, con sospensioni, salti, danni da urto, possibilità di investire e corrente che trascina le barche.
- **Fisica**: proiettili con velocità e caduta, scivolata, scavalcamento di sporgenze, scivolamento sui pendii ripidi e nuoto con la corrente. Le costruzioni senza appoggio crollano.
- **Bot**: scelgono dove atterrare, saccheggiano (entrano dalle porte e salgono le rampe interne), combattono con mira imperfetta che migliora mentre ti seguono, si riparano dietro muri costruiti, si curano e rientrano nella zona sicura.

## Avvio
Servi la cartella con un server statico (es. `npx serve battle-royale` oppure `python3 -m http.server` dentro `battle-royale/`) e apri `index.html`. Three.js viene caricato da jsDelivr.

## Comandi
**Tastiera e mouse**: WASD, mouse, clic sinistro spara, clic destro mira, Shift scatto, Spazio salta / lanciati / apri il deltaplano, C accovacciati, 1–5 armi, F piccone, rotella, R ricarica, E raccogli/apri, H cura, G scudo, M mappa, Esc pausa. Shift+C scivolata. **Veicoli**: E sali/scendi, W/S gas e retro, A/D sterza, Spazio freno. Costruzione: Q muro, Z pavimento, X rampa, clic sinistro per piazzare.

**Telefono (in orizzontale)**: joystick a sinistra, trascina a destra per guardare, SPARA, MIRA, SALTA, accovacciati, ricarica, USA, cura, scudo, 🔨 costruisci.

## Struttura
- `src/main.js` – menu, caricamento, ciclo, pausa, risultati
- `src/game.js` – partita: aereo, colpi (raggi contro corpo e testa), danni, eliminazioni, fine partita
- `src/actor.js` – personaggio (giocatore e bot): fisica, animazioni, arma agganciata alla mano, sparo, inventario, cure
- `src/player.js` – comandi, camera sopra la spalla, mira, costruzione, interazione
- `src/bot.js` – intelligenza dei bot
- `src/world.js`, `src/terrain.js`, `src/vegetation.js` – mappa a blocchi, acqua, cielo, luoghi, ponti, vegetazione in streaming
- `src/vehicles.js` – jeep e barche
- `src/collide.js` – collisioni e raycast su griglia spaziale
- `src/build.js`, `src/loot.js`, `src/storm.js`, `src/items.js` – costruzione, bottino, tempesta, armi e oggetti
- `src/hud.js`, `src/input.js`, `src/audio.js`, `src/fx.js` – interfaccia, comandi, suoni sintetizzati, effetti
- `assets/` – modelli 3D da Sketchfab (CC BY, vedi `assets/CREDITS.md`)
- `tools/gen_map.py` – genera la mappa (`assets/map/`) dal disegno: altezze, fiumi, strade, zone
- `tools/prep_models.mjs` – preparazione dei modelli scaricati (scheletro cotto nelle armi, atlante del soldato, texture WebP)
