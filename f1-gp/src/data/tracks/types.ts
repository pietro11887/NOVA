// Formato dei circuiti. Per aggiungere un circuito: genera <id>.json con scripts/build-track.mjs
// (dati OSM: punti in ordine di gara [x, y, z, mezzaLarghezza], x est, z sud) e scrivi <id>.ts
// con i metadati (curve, settori, zone DRS), poi registralo in tracks/index.ts.
export interface TrackGeometry {
  id: string;
  source: string;
  length: number;
  points: [number, number, number, number][];
  edges?: [number, number, number, number][];
  side?: [number, number, number, number, number, number][];
  pit?: [number, number][];
  pitSide?: number;
  grid?: { x0: number; z0: number; step: number; nx: number; nz: number; h: number[] };
  trees?: [number, number][];
  forest?: [number, number][][];          // poligoni delle aree boschive
  water?: [number, number][][];
  roads?: { w: number; p: [number, number][] }[];
  buildings?: { k: string; h: number; n?: string; p: [number, number][] }[];
}

export interface DrsZone { detection: number; start: number; end: number } // metri dalla linea del via
export interface Corner { s: number; name: string; number: string }

export interface TrackMeta {
  id: string;
  name: string;
  shortName: string;
  country: string;
  city: string;
  flag: string[];
  laps: number;                  // giri della gara reale
  lapRecord: { time: number; driver: string; year: number };
  sectors: [number, number];     // fine settore 1 e 2 (metri)
  drs: DrsZone[];
  corners: Corner[];
  startOffset: number;           // metri: posizione della linea del via rispetto al punto 0
  load: () => Promise<TrackGeometry>;
  hdri: string;                  // HDRI preferito (Poly Haven)
  sunDir: [number, number, number];
}
