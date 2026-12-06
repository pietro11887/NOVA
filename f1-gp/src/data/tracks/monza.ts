import type { TrackMeta } from './types';

// Autodromo Nazionale Monza: 5,793 km, 11 curve. Tracciato da OpenStreetMap (ODbL),
// bordi, cordoli, ghiaia e barriere misurati sulle foto satellitari.
export const MONZA: TrackMeta = {
  id: 'monza',
  name: 'Autodromo Nazionale Monza',
  shortName: 'ITALIAN GP',
  country: 'Italia',
  city: 'Monza',
  flag: ['#009246', '#ffffff', '#ce2b37'],
  laps: 53,
  lapRecord: { time: 79.927, driver: 'Lando Norris', year: 2025 },
  sectors: [1990, 4080],
  drs: [
    { detection: 2440, start: 2780, end: 3540 },   // dopo Lesmo 2 verso Ascari
    { detection: 4700, start: 5260, end: 470 },    // dopo la Parabolica, rettilineo principale
  ],
  corners: [
    { s: 600, name: 'Variante del Rettifilo', number: '1-2' },
    { s: 1180, name: 'Curva Biassono', number: '3' },
    { s: 1830, name: 'Variante della Roggia', number: '4-5' },
    { s: 2230, name: 'Lesmo 1', number: '6' },
    { s: 2560, name: 'Lesmo 2', number: '7' },
    { s: 3100, name: 'Curva del Serraglio', number: '' },
    { s: 3700, name: 'Variante Ascari', number: '8-10' },
    { s: 4880, name: 'Curva Alboreto', number: '11' },
  ],
  startOffset: 0,
  load: async () => (await import('./monza.json')).default as never,
  hdri: 'kloofendal_48d_partly_cloudy_puresky',
  sunDir: [-0.45, 0.62, 0.64],
};
