// Elenco degli asset da scaricare. uid = modello Sketchfab preferito; query = ricerca di riserva.
// Le auto hanno budget ~100k triangoli (versione "hi", per il giocatore) e ~22k ("lo", avversari).

export const CARS = [
  { team: 'mclaren', uid: '96214ad5624f42a0861f77008f8d29e7', query: '2026 McLaren MCL40' },
  { team: 'ferrari', uid: 'e5ca6cecdc42449283f4bed27360f2a7', query: '2026 Ferrari SF-26' },
  { team: 'redbull', uid: '0a3d24a58e0549d591a5a48c22eec383', query: '2026 Red Bull RB22' },
  { team: 'mercedes', uid: 'b806f1e70aa343219e7158169549b97b', query: '2026 Mercedes W17' },
  { team: 'aston', uid: 'a50d1c7bc086455c9412470d93fc3fc7', query: '2026 Aston Martin AMR26' },
  { team: 'alpine', query: '2026 Alpine A526', uid: '5f029644bc2d4eaebbec88712ea46dfa', note: 'A525 2025 (la A526 non è disponibile)' },
  { team: 'williams', uid: '4efa51e6d64a4192a83418f1b715c671', query: '2026 Williams FW48' },
  { team: 'racingbulls', query: '2026 Racing Bulls VCARB 03', uid: 'b9fd0d3d26e349cebfceed712b577f97', note: 'VCARB 01, livrea 2024 (le 2025 e 2026 non sono disponibili)' },
  { team: 'haas', uid: '1f41e03886724bc6acd16c92402989bc', query: '2026 Haas VF-26' },
  { team: 'audi', uid: '32bf228264b047669b100b0f1b8769ac', query: '2026 Audi R26' },
  { team: 'cadillac', uid: '95bcd37aa7c649779efc33b90b6c023e', query: '2026 Cadillac MAC-26' },
];
// auto generica usata (ridipinta) per le squadre senza modello
export const GENERIC_CAR = { team: 'generic', uid: 'ea3bde709b1e4dc9b0ec8557d106ed42', query: 'F1 2026 car' };

// size: dimensione reale per normalizzare la scala ({ length | width | height } in metri)
export const PROPS = [
  { id: 'safetycar', uid: '8fda6fc1fc4741b78890d3b548b2d990', query: 'F1 safety car', size: { length: 4.63 }, tris: 60000, orient: 'car' },
  { id: 'helmet', uid: '6f8b2128689f4dbfaed289eb5dd4b911', query: 'F1 helmet', size: { height: 0.3 }, tris: 20000 },
  { id: 'driver', uid: 'a8503189a20a441893b66e4c57d3231b', query: 'race car driver', size: { height: 1.78 }, tris: 12000 },
  { id: 'startlights', uid: '4f3bd911404a4952bedc5c9aa5f5d9e3', query: 'race track starting lights', size: { width: 3.2 }, tris: 8000 },
  { id: 'tecpro', uid: '03701e54c27b418e9e1dfda73d69dc76', query: 'tecpro barrier', size: { height: 1.0 }, tris: 700 },
  { id: 'tyrestack', uid: '65cc7bcf581646a3bc42cf31d0580bcb', query: 'racetrack tire stack', size: { height: 1.0 }, tris: 900 },
  { id: 'concretebarrier', uid: '96f1e7a248a44137b5943c0fb57c36a8', query: 'concrete barrier', size: { height: 0.9 }, tris: 400 },
  { id: 'grandstand', uid: '6bbe4c85d2a4489dbe5918831be5d886', query: 'stadium seats bleachers', size: { width: 20 }, tris: 6000 },
  { id: 'billboard', uid: '33c164cf9e4346d1b48eb0c49cb2643f', query: 'metal billboard advertising', size: { width: 6 }, tris: 3000 },
  { id: 'cone', uid: '55c4cb3cb6384759808460587a731185', query: 'traffic cone', size: { height: 0.7 }, tris: 300 },
  { id: 'trees', uid: '6fad6d1b2d7e4b2187ea6e6a721606ff', query: 'low poly trees', size: null, tris: 30000 },
];

// Poly Haven (CC0, nessuna chiave)
export const HDRI = { id: 'kloofendal_48d_partly_cloudy_puresky', res: '2k' };
export const TEXTURES = [
  { id: 'asphalt', ph: 'asphalt_track', res: '2k' },
  { id: 'pitlane', ph: 'asphalt_pit_lane', res: '1k' },
  { id: 'grass', ph: 'leafy_grass', res: '1k' },
  { id: 'gravel', ph: 'sandy_gravel', res: '1k' },
  { id: 'concrete', ph: 'brushed_concrete', res: '1k' },
];

// Loghi: pagine di Wikipedia (inglese) da cui prendere il file con "logo" nel nome, oppure ricerca su Commons
export const LOGOS = [
  { id: 'f1', file: 'File:F1.svg', pages: ['Formula One'], match: /F1.*logo|Formula.?1.*logo/i },
  { id: 'mclaren', file: 'File:McLaren Racing logo.svg', pages: ['McLaren Formula 1 Team'], match: /mclaren/i },
  { id: 'ferrari', pages: ['Scuderia Ferrari'] },
  { id: 'redbull', pages: ['Red Bull Racing'] },
  { id: 'mercedes', pages: ['Mercedes-AMG Petronas F1 Team'] },
  { id: 'aston', pages: ['Aston Martin in Formula One', 'Aston Martin F1 Team'] },
  { id: 'alpine', pages: ['Alpine F1 Team'] },
  { id: 'williams', pages: ['Williams Racing'] },
  { id: 'racingbulls', pages: ['Racing Bulls'] },
  { id: 'haas', pages: ['Haas F1 Team'] },
  { id: 'audi', pages: ['Audi in Formula One', 'Audi F1 Team'] },
  { id: 'cadillac', pages: ['Cadillac Formula 1 Team'] },
  { id: 'pirelli', commons: 'Pirelli logo' },
  { id: 'aramco', commons: 'Saudi Aramco logo' },
  { id: 'dhl', commons: 'DHL logo' },
  { id: 'heineken', commons: 'Heineken logo' },
  { id: 'aws', commons: 'Amazon Web Services logo' },
  { id: 'msc', commons: 'MSC Cruises logo' },
  { id: 'qatarairways', commons: 'Qatar Airways logo' },
  { id: 'lenovo', commons: 'Lenovo logo' },
  { id: 'salesforce', commons: 'Salesforce logo' },
  { id: 'tagheuer', commons: 'TAG Heuer logo' },
];
