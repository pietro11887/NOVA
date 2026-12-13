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
  teamIds: string[];
  season: string;
}

export interface TeamRef {
  id: string;
  name: string;
  short: string;
  colors: [string, string];
}

export interface Team extends TeamRef {
  leagueId: string;
  city: string;
  country: string;
  stadium: string;
  capacity: number;
  founded: number;
  strength: number;
  formation: string;
  coach: string;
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
  fee: number | null;
  type: 'Trasferimento' | 'Prestito' | 'Svincolato' | 'Giovanili' | 'Fine prestito';
}

export interface Injury {
  type: string;
  from: string;
  to: string;
  daysOut: number;
  gamesMissed: number;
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
  xG: number;
  xA: number;
  shots: number;
  shotsOnTarget: number;
  keyPasses: number;
  passes: number;
  passAccuracy: number;
  progressivePasses: number;
  dribblesAttempted: number;
  dribblesWon: number;
  tackles: number;
  interceptions: number;
  recoveries: number;
  aerialWon: number;
  yellow: number;
  red: number;
  saves: number;
  cleanSheets: number;
  rating: number;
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
  age: number;
  overall: number;
  marketValue: number;
}

export interface Player extends PlayerRef {
  firstName: string;
  lastName: string;
  birthDate: string;
  heightCm: number;
  weightKg: number;
  foot: 'Destro' | 'Sinistro' | 'Ambidestro';
  contractUntil: string;
  wageWeekly: number;
  nationalTeamId: string | null;
  radar: Radar;
  marketHistory: { date: string; value: number }[];
  transfers: Transfer[];
  injuries: Injury[];
  seasons: SeasonStats[];
  /** Griglia 12 (lunghezza) x 8 (larghezza), valori 0..1. Attacco verso destra. */
  heatmap: number[][];
  liveMatchId: string | null;
}

export interface Referee {
  id: string;
  name: string;
  nationality: string;
  flag: string;
  age: number;
  matches: number;
  foulsPerGame: number;
  yellowPerGame: number;
  redPerGame: number;
  penaltiesPerGame: number;
  yellowTotal: number;
  redTotal: number;
  penaltiesTotal: number;
  strictness: number;
}

export type MatchStatus = 'SCHEDULED' | 'LIVE' | 'HT' | 'FT';

export interface TeamMatchStats {
  possession: number;
  xG: number;
  xGOT: number;
  shots: number;
  shotsOnTarget: number;
  shotsOffTarget: number;
  shotsBlocked: number;
  bigChances: number;
  bigChancesMissed: number;
  corners: number;
  fouls: number;
  yellow: number;
  red: number;
  offsides: number;
  saves: number;
  passes: number;
  passesCompleted: number;
  progressivePasses: number;
  aerialWon: number;
  aerialTotal: number;
  groundWon: number;
  groundTotal: number;
  tackles: number;
  interceptions: number;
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
  minutes: number;
  goals: number;
  assists: number;
  shots: number;
  shotsOnTarget: number;
  xG: number;
  xA: number;
  keyPasses: number;
  passes: number;
  passesCompleted: number;
  touches: number;
  dribbles: number;
  dribblesWon: number;
  tackles: number;
  interceptions: number;
  duelsWon: number;
  duelsLost: number;
  aerialWon: number;
  fouls: number;
  fouled: number;
  saves: number;
  yellow: number;
  red: number;
}

export interface LineupPlayer {
  playerId: string;
  name: string;
  shortName: string;
  number: number;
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
  formation: string;
  coach: string;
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
  round: string;
  home: TeamRef;
  away: TeamRef;
  status: MatchStatus;
  /** Secondi di gioco trascorsi nel periodo corrente sommati ai precedenti (0..~6000). */
  clock: number;
  period: 0 | 1 | 2;
  addedTime: number;
  kickoff: string;
  score: [number, number];
  htScore: [number, number] | null;
  xG: [number, number];
  momentum: number;
  reds: [number, number];
  odds: Odds;
  lastEvent: { type: EventType; side: Side | null; minute: number; at: number } | null;
  /** Timestamp server (ms) in cui `clock` è stato misurato, e velocità della simulazione. */
  clockAt: number;
  speed: number;
}

export interface MatchDetail extends MatchSummary {
  venue: string;
  city: string;
  attendance: number;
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
  last5: StandingRecord;
  form: ('W' | 'D' | 'L')[];
  xG: number;
  xGA: number;
  xPts: number;
}

export interface Standings {
  league: League;
  rows: StandingRow[];
  zones: { from: number; to: number; label: string; color: string }[];
}

export interface PastMatch {
  id: string;
  leagueId: string;
  round: string;
  date: string;
  home: TeamRef;
  away: TeamRef;
  score: [number, number];
  xG: [number, number];
}

export interface TeamProfile {
  team: Team;
  league: League;
  squad: PlayerRef[];
  recent: PastMatch[];
  live: MatchSummary[];
  position: number | null;
  squadValue: number;
  avgAge: number;
}

export interface PlayerProfile {
  player: Player;
  team: TeamRef;
  league: League | null;
  nationalTeam: TeamRef | null;
  similar: PlayerRef[];
}

export interface RefereeProfile {
  referee: Referee;
  matches: MatchSummary[];
}

export type SearchKind = 'player' | 'team' | 'league' | 'referee';

export interface SearchResult {
  kind: SearchKind;
  id: string;
  title: string;
  subtitle: string;
  badge?: string;
  color?: string;
}

export interface Meta {
  provider: 'mock' | 'api-football';
  speed: number;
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
