import { MONZA } from './monza';
import type { TrackMeta } from './types';
export type { TrackMeta, TrackGeometry, DrsZone, Corner } from './types';

export const TRACKS: TrackMeta[] = [MONZA];
export const trackById = (id: string) => TRACKS.find((t) => t.id === id) ?? TRACKS[0];
