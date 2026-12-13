// Adapter dati: un'unica interfaccia, due implementazioni (API-Football reale / simulatore).
import type {
  MatchDetail,
  MatchEvent,
  MatchSummary,
  Meta,
  PlayerProfile,
  RefereeProfile,
  SearchResult,
  Standings,
  TeamProfile,
} from '../../../shared/types.ts';
import { config } from '../config.ts';

export interface ProviderSink {
  /** full=true: `data` sostituisce tutte le partite live note; false: aggiornamento parziale. */
  matches(full: boolean, data: MatchSummary[]): void;
  event(matchId: string, event: MatchEvent, summary: MatchSummary): void;
}

export interface MatchQuery {
  /** YYYY-MM-DD nel fuso configurato. Default: oggi. */
  date?: string;
  leagueId?: string;
  live?: boolean;
}

export interface FootballProvider {
  readonly name: 'mock' | 'api-football';
  readonly simulated: boolean;
  /** Ogni quanti ms l'hub deve ripubblicare il dettaglio delle partite aperte. */
  readonly detailRefreshMs: number;
  start(sink: ProviderSink): void;
  stop(): void;
  /** Quanti client sono collegati: il provider reale fa polling solo se c'è qualcuno. */
  setDemand(clients: number): void;
  meta(): Promise<Meta>;
  liveSnapshot(): MatchSummary[];
  listMatches(q: MatchQuery): Promise<MatchSummary[]>;
  getMatch(id: string): Promise<MatchDetail | null>;
  getStandings(leagueId: string): Promise<Standings | null>;
  getTeam(id: string): Promise<TeamProfile | null>;
  getPlayer(id: string): Promise<PlayerProfile | null>;
  getReferee(id: string): Promise<RefereeProfile | null>;
  search(q: string): Promise<SearchResult[]>;
}

export class NotFoundError extends Error {}
export class UpstreamError extends Error {
  constructor(
    message: string,
    public readonly status = 502,
  ) {
    super(message);
  }
}

export async function createProvider(): Promise<FootballProvider> {
  if (config.provider === 'api-football') {
    const { ApiFootballProvider } = await import('./apiFootballProvider.ts');
    return new ApiFootballProvider();
  }
  const { MockProvider } = await import('./mockProvider.ts');
  return new MockProvider();
}
