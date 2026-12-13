// Tipi di dominio condivisi tra server e client.

export type Position = 'GK' | 'DF' | 'MF' | 'FW';
export type Role = 'GK' | 'CB' | 'LB' | 'RB' | 'DM' | 'CM' | 'AM' | 'LW' | 'RW' | 'ST';
export type Side = 'home' | 'away';
export type CompetitionType = 'league' | 'cup' | 'international';

export interface League {
  id: string;
  name: string;
  short: string;
  country: string;
  flag: string;
  type: CompetitionType;
  tier: number;
  color: string;
  logo: string | null;
  teamIds: string[];
  /** Etichetta stagione (es. "2026/27") e anno API (es. 2026). */
  season: string;
  seasonYear: number;
  featured: boolean;
}

export interface TeamRef {
  id: string;
  name: string;
  short: string;
  colors: [string, string];
  logo: string | null;
}

export interface Team extends TeamRef {
  leagueId: string;
  city: string | null;
  country: string;
  stadium: string | null;
  capacity: number | null;
  founded: number | null;
  /** Solo simulatore. */
  strength: number | null;
  formation: string;
  coach: string | null;
  playerIds: string[];
  isNational: boolean;
}

export interface Radar {
  attacking: number;
  creativity: number;
  technique: number;
  tactical: number;
  defending: number;
  physical: number;
}

export interface Transfer {
  date: string;
  season: string;
  from: string;
  to: string;
  /** Importo in euro se numerico, altrimenti testo della fonte (es. "Loan", "Free"). */
  fee: number | null;
  type: string;
}

export interface Injury {
  type: string;
  from: string;
  to: string;
  daysOut: number | null;
  gamesMissed: number | null;
  season: string;
}

export interface SeasonStats {
  season: string;
  competition: string;
  competitionId: string;
  team: string;
  apps: number;
  starts: number;
  minutes: number;
  goals: number;
  assists: number;
  xG: number | null;
  xA: number | null;
  shots: number | null;
  shotsOnTarget: number | null;
  keyPasses: number | null;
  passes: number | null;
  passAccuracy: number | null;
  progressivePasses: number | null;
  dribblesAttempted: number | null;
  dribblesWon: number | null;
  tackles: number | null;
  interceptions: number | null;
  recoveries: number | null;
  aerialWon: number | null;
  yellow: number;
  red: number;
  saves: number | null;
  cleanSheets: number | null;
  rating: number | null;
}

export interface PlayerRef {
  id: string;
  name: string;
  position: Position;
  role: Role;
  number: number;
  teamId: string;
  teamName: string;
  nationality: string;
  flag: string;
  photo: string | null;
  age: number | null;
  /** Solo simulatore. */
  overall: number | null;
  /** Non disponibile da API-Football. */
  marketValue: number | null;
}

export interface Player extends PlayerRef {
  firstName: string;
  lastName: string;
  birthDate: string | null;
  birthPlace: string | null;
  heightCm: number | null;
  weightKg: number | null;
  foot: 'Destro' | 'Sinistro' | 'Ambidestro' | null;
  contractUntil: string | null;
  wageWeekly: number | null;
  nationalTeamId: string | null;
  /** Indici 0-100 calcolati da PitchPulse sulle statistiche per 90'. */
  radar: Radar | null;
  marketHistory: { date: string; value: number }[];
  transfers: Transfer[];
  injuries: Injury[];
  seasons: SeasonStats[];
  /** Griglia 12 (lunghezza) x 8 (larghezza), valori 0..1. Attacco verso destra. */
  heatmap: number[][] | null;
  liveMatchId: string | null;
  /** true se i dati del profilo provengono dal simulatore. */
  simulated: boolean;
}

export interface Referee {
  id: string;
  name: string;
  nationality: string;
  flag: string;
  age: number | null;
  /** Partite su cui sono calcolate le medie. */
  matches: number;
  foulsPerGame: number;
  yellowPerGame: number;
  redPerGame: number;
  penaltiesPerGame: number;
  yellowTotal: number;
  redTotal: number;
  penaltiesTotal: number;
  strictness: number | null;
}

export type MatchStatus = 'SCHEDULED' | 'LIVE' | 'HT' | 'FT';

export interface TeamMatchStats {
  possession: number | null;
  xG: number | null;
  xGOT: number | null;
  shots: number | null;
  shotsOnTarget: number | null;
  shotsOffTarget: number | null;
  shotsBlocked: number | null;
  bigChances: number | null;
  bigChancesMissed: number | null;
  corners: number | null;
  fouls: number | null;
  yellow: number | null;
  red: number | null;
  offsides: number | null;
  saves: number | null;
  passes: number | null;
  passesCompleted: number | null;
  progressivePasses: number | null;
  aerialWon: number | null;
  aerialTotal: number | null;
  groundWon: number | null;
  groundTotal: number | null;
  tackles: number | null;
  interceptions: number | null;
}

export type EventType =
  | 'GOAL'
  | 'PENALTY_GOAL'
  | 'OWN_GOAL'
  | 'PENALTY_MISS'
  | 'YELLOW'
  | 'SECOND_YELLOW'
  | 'RED'
  | 'SUB'
  | 'VAR'
  | 'PERIOD';

export interface MatchEvent {
  id: string;
  type: EventType;
  minute: number;
  added: number;
  side: Side | null;
  playerId: string | null;
  playerName: string | null;
  assistId?: string | null;
  assistName?: string | null;
  /** Solo SUB: giocatore che entra (playerId è chi esce). */
  inId?: string | null;
  inName?: string | null;
  detail?: string;
  score?: [number, number];
}

export interface PlayerMatchStats {
  minutes: number | null;
  goals: number | null;
  assists: number | null;
  shots: number | null;
  shotsOnTarget: number | null;
  xG: number | null;
  xA: number | null;
  keyPasses: number | null;
  passes: number | null;
  passesCompleted: number | null;
  touches: number | null;
  dribbles: number | null;
  dribblesWon: number | null;
  tackles: number | null;
  interceptions: number | null;
  duelsWon: number | null;
  duelsLost: number | null;
  aerialWon: number | null;
  fouls: number | null;
  fouled: number | null;
  saves: number | null;
  yellow: number | null;
  red: number | null;
}

export interface LineupPlayer {
  playerId: string;
  name: string;
  shortName: string;
  photo: string | null;
  number: number | null;
  position: Position;
  role: Role;
  /** Coordinate sulla metà campo della squadra: depth 0 = propria porta, 100 = metà campo. lat 0..100. */
  depth: number;
  lat: number;
  starter: boolean;
  onPitch: boolean;
  subbedInAt: number | null;
  subbedOutAt: number | null;
  rating: number | null;
  stats: PlayerMatchStats;
}

export interface Lineup {
  formation: string | null;
  coach: string | null;
  players: LineupPlayer[];
}

export interface Odds {
  home: number;
  draw: number;
  away: number;
  trend: { home: -1 | 0 | 1; draw: -1 | 0 | 1; away: -1 | 0 | 1 };
}

export interface MatchSummary {
  id: string;
  leagueId: string;
  leagueName: string;
  leagueLogo: string | null;
  country: string;
  round: string;
  home: TeamRef;
  away: TeamRef;
  status: MatchStatus;
  /** Codice stato della fonte (NS, 1H, HT, 2H, ET, P, FT, AET, PEN, PST, CANC...). */
  statusShort: string;
  /** Secondi di gioco trascorsi nel periodo corrente sommati ai precedenti (0..~6000). */
  clock: number;
  period: 0 | 1 | 2;
  addedTime: number;
  kickoff: string;
  score: [number, number];
  htScore: [number, number] | null;
  xG: [number, number] | null;
  momentum: number | null;
  reds: [number, number];
  odds: Odds | null;
  lastEvent: { type: EventType; side: Side | null; minute: number; at: number } | null;
  /** Timestamp server (ms) in cui `clock` è stato misurato, e velocità della simulazione. */
  clockAt: number;
  speed: number;
  /** Con API reali il minuto è preciso ma i secondi sono interpolati dal client. */
  clockPrecise: boolean;
  /** Fine del minuto oltre cui il client non deve interpolare (secondi di gioco). */
  clockCap: number;
}

export interface MatchDetail extends MatchSummary {
  venue: string | null;
  city: string | null;
  attendance: number | null;
  refereeName: string | null;
  referee: Referee | null;
  stats: { home: TeamMatchStats; away: TeamMatchStats };
  events: MatchEvent[];
  lineups: { home: Lineup; away: Lineup };
  momentumSeries: { minute: number; value: number }[];
  xGSeries: { minute: number; home: number; away: number }[];
}

export interface StandingRecord {
  p: number;
  w: number;
  d: number;
  l: number;
  gf: number;
  ga: number;
  pts: number;
}

export interface StandingRow {
  team: TeamRef;
  total: StandingRecord;
  home: StandingRecord;
  away: StandingRecord;
  form: ('W' | 'D' | 'L')[];
  /** Non disponibili con API-Football (servirebbe l'xG di ogni partita). */
  xG: number | null;
  xGA: number | null;
  xPts: number | null;
  description: string | null;
}

export interface Standings {
  league: League;
  /** Una tabella per girone (Champions League fase a campionato = 1, coppe con gironi = più tabelle). */
  groups: { name: string; rows: StandingRow[] }[];
  zones: { from: number; to: number; label: string; color: string }[];
  /** Avviso sulla fonte (es. stagione ripiegata per limiti del piano). */
  note: string | null;
}

export interface PastMatch {
  id: string;
  leagueId: string;
  round: string;
  date: string;
  home: TeamRef;
  away: TeamRef;
  score: [number, number];
  xG: [number, number] | null;
  status: MatchStatus;
}

export interface TeamProfile {
  team: Team;
  league: League;
  squad: PlayerRef[];
  recent: PastMatch[];
  upcoming: PastMatch[];
  live: MatchSummary[];
  note: string | null;
  position: number | null;
  squadValue: number | null;
  avgAge: number | null;
}

export interface PlayerProfile {
  player: Player;
  team: TeamRef;
  league: League | null;
  nationalTeam: TeamRef | null;
  similar: PlayerRef[];
  note: string | null;
}

export interface RefereeProfile {
  referee: Referee;
  matches: PastMatch[];
  note: string | null;
}

export type SearchKind = 'player' | 'team' | 'league' | 'referee';

export interface SearchResult {
  kind: SearchKind;
  id: string;
  title: string;
  subtitle: string;
  badge?: string;
  image?: string | null;
  color?: string;
}

export interface Quota {
  remaining: number | null;
  limit: number | null;
  plan: string | null;
  error: string | null;
}

export interface Meta {
  provider: 'mock' | 'api-football';
  simulated: boolean;
  speed: number;
  quota: Quota | null;
  leagues: League[];
  counts: { leagues: number; teams: number; players: number; referees: number };
}

// ---- Protocollo WebSocket ----
export type ClientMessage = { type: 'subscribe'; matchId: string } | { type: 'unsubscribe'; matchId: string } | { type: 'ping' };

export type ServerMessage =
  | { type: 'hello'; meta: Omit<Meta, 'leagues'> }
  | { type: 'matches'; full: boolean; data: MatchSummary[] }
  | { type: 'match'; data: MatchDetail }
  | { type: 'event'; matchId: string; event: MatchEvent; summary: MatchSummary }
  | { type: 'pong' };
