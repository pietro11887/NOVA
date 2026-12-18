# Nova Royale

Battle royale in 3D (Three.js) in terza persona: ci si lancia da un aereo su un'isola, si raccolgono armi e cure, si costruiscono muri e rampe e si resta dentro la zona sicura mentre la tempesta si stringe. Vince l'ultimo in piedi contro 9–49 bot.

- **Armi** (stile sparatutto militare): fucile d'assalto, mitraglietta, fucile a pompa, fucile di precisione con mirino, pistola. Cinque rarità (comune → leggendaria) che aumentano il danno, colpi alla testa, calo del danno con la distanza, rinculo, dispersione all'anca e in mira, ricarica (colpo per colpo per il fucile a pompa).
- **Bottino**: armi e munizioni a terra, forzieri luccicanti, bende, medikit, scudi piccoli e grandi, legno. Chi viene eliminato lascia cadere tutto.
- **Costruzione**: muri, pavimenti e rampe su una griglia di 4 m (10 legno l'uno), distruttibili. Il legno si raccoglie col piccone da alberi e oggetti.
- **Tempesta**: 7 fasi, il prossimo cerchio è sulla mappa, il danno cresce fase dopo fase.
- **Mappa**: isola di circa 900 m con 9 luoghi (Villa Nova, Borgo Ventoso, Porto Ruggine, Cava Grigia, Pineta Alta, Deposito 7, Faro Sud, Mulino Basso, Campo Base), case a uno o due piani percorribili, container, torri di guardia, capannone con soppalco, mulino, faro, boschi.
- **Bot**: scelgono dove atterrare, saccheggiano (entrano dalle porte e salgono le rampe interne), combattono con mira imperfetta che migliora mentre ti seguono, si riparano dietro muri costruiti, si curano e rientrano nella zona sicura.

## Avvio
Servi la cartella con un server statico (es. `npx serve battle-royale` oppure `python3 -m http.server` dentro `battle-royale/`) e apri `index.html`. Three.js viene caricato da jsDelivr.

## Comandi
**Tastiera e mouse**: WASD, mouse, clic sinistro spara, clic destro mira, Shift scatto, Spazio salta / lanciati / apri il deltaplano, C accovacciati, 1–5 armi, F piccone, rotella, R ricarica, E raccogli/apri, H cura, G scudo, M mappa, Esc pausa. Costruzione: Q muro, Z pavimento, X rampa, clic sinistro per piazzare.

**Telefono (in orizzontale)**: joystick a sinistra, trascina a destra per guardare, SPARA, MIRA, SALTA, accovacciati, ricarica, USA, cura, scudo, 🔨 costruisci.

## Struttura
- `src/main.js` – menu, caricamento, ciclo, pausa, risultati
- `src/game.js` – partita: aereo, colpi (raggi contro corpo e testa), danni, eliminazioni, fine partita
- `src/actor.js` – personaggio (giocatore e bot): fisica, animazioni, arma agganciata alla mano, sparo, inventario, cure
- `src/player.js` – comandi, camera sopra la spalla, mira, costruzione, interazione
- `src/bot.js` – intelligenza dei bot
- `src/world.js`, `src/terrain.js` – isola, luoghi, case, alberi e rocce
- `src/collide.js` – collisioni e raycast su griglia spaziale
- `src/build.js`, `src/loot.js`, `src/storm.js`, `src/items.js` – costruzione, bottino, tempesta, armi e oggetti
- `src/hud.js`, `src/input.js`, `src/audio.js`, `src/fx.js` – interfaccia, comandi, suoni sintetizzati, effetti
- `assets/` – modelli 3D da Sketchfab (CC BY, vedi `assets/CREDITS.md`)
- `tools/prep_models.mjs` – preparazione dei modelli scaricati (scheletro cotto nelle armi, atlante del soldato, texture WebP)
