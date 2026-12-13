import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const envFile = resolve(process.cwd(), '.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

const num = (v: string | undefined, d: number) => (v && !Number.isNaN(Number(v)) ? Number(v) : d);
const apiKey = process.env.FOOTBALL_API_KEY?.trim() || '';

export const config = {
  port: num(process.env.PORT, 4000),
  apiKey,
  /** "api-football" se c'è la chiave, altrimenti simulatore. Forzabile con PROVIDER=mock. */
  provider: (process.env.PROVIDER === 'mock' || !apiKey ? 'mock' : 'api-football') as 'mock' | 'api-football',
  apiBase: process.env.FOOTBALL_API_BASE || 'https://v3.football.api-sports.io',
  timezone: process.env.TIMEZONE || 'Europe/Rome',
  /** Intervallo di polling delle partite live (secondi). Con il piano gratuito (100 richieste/giorno) tienilo alto. */
  livePollSeconds: Math.max(10, num(process.env.LIVE_POLL_SECONDS, 30)),
  /** Intervallo di aggiornamento del dettaglio della partita aperta (secondi). */
  detailPollSeconds: Math.max(10, num(process.env.DETAIL_POLL_SECONDS, 30)),
  /** Richieste giornaliere da tenere di riserva: sotto questa soglia il polling automatico si ferma. */
  quotaReserve: num(process.env.QUOTA_RESERVE, 10),
  cacheFile: resolve(process.cwd(), process.env.CACHE_FILE || '.cache/api-football.json'),
  /** Velocità del simulatore: secondi di gioco per secondo reale. */
  /** Quote live (1 richiesta in più per ogni aggiornamento della partita aperta). */
  liveOdds: process.env.LIVE_ODDS === 'true',
  simSpeed: Math.min(60, Math.max(1, num(process.env.SIM_SPEED, 6))),
  isProd: process.env.NODE_ENV === 'production',
};
