import type { MatchEvent, Odds, Position, Role, TeamMatchStats } from '../../../shared/types.ts';

export const slug = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

export const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

const PALETTE = ['#2563EB', '#DC2626', '#059669', '#7C3AED', '#D97706', '#0891B2', '#DB2777', '#4F46E5', '#65A30D', '#B91C1C', '#0F766E', '#9333EA'];
export function colorFromId(id: string | number): [string, string] {
  let h = 0;
  for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return [PALETTE[h % PALETTE.length]!, '#F8FAFC'];
}

export function shortName(name: string): string {
  const parts = name.replace(/\b(FC|CF|AC|SSC|AS|SS|US|SC|AFC|SV|VfB|VfL|TSG|RC|OGC|1\.)\b/g, '').trim().split(/\s+/);
  const base = parts.length > 1 && parts[0]!.length <= 3 ? parts.slice(1).join('') : parts.join('');
  return base.slice(0, 3).toUpperCase() || name.slice(0, 3).toUpperCase();
}

export function playerShortName(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0]!;
  const first = parts[0]!;
  if (first.endsWith('.')) return parts.slice(1).join(' ');
  return parts.slice(1).join(' ');
}

const POS: Record<string, Position> = { G: 'GK', D: 'DF', M: 'MF', F: 'FW', Goalkeeper: 'GK', Defender: 'DF', Midfielder: 'MF', Attacker: 'FW' };
export const toPosition = (p: string | null | undefined): Position => POS[p ?? ''] ?? 'MF';
export const roleFromPosition = (p: Position): Role => ({ GK: 'GK', DF: 'CB', MF: 'CM', FW: 'ST' })[p] as Role;

export const emptyTeamStats = (): TeamMatchStats => ({
  possession: null, xG: null, xGOT: null, shots: null, shotsOnTarget: null, shotsOffTarget: null, shotsBlocked: null,
  bigChances: null, bigChancesMissed: null, corners: null, fouls: null, yellow: null, red: null, offsides: null, saves: null,
  passes: null, passesCompleted: null, progressivePasses: null, aerialWon: null, aerialTotal: null, groundWon: null,
  groundTotal: null, tackles: null, interceptions: null,
});

/** Probabilità esito finale dato punteggio attuale e gol attesi residui (Poisson indipendenti). */
export function outcomeProbabilities(score: [number, number], lambdaHome: number, lambdaAway: number) {
  const pois = (l: number, k: number) => {
    let f = 1;
    for (let i = 2; i <= k; i++) f *= i;
    return (Math.exp(-l) * l ** k) / f;
  };
  let ph = 0, pd = 0, pa = 0;
  for (let i = 0; i <= 10; i++)
    for (let j = 0; j <= 10; j++) {
      const p = pois(lambdaHome, i) * pois(lambdaAway, j);
      const h = score[0] + i, a = score[1] + j;
      if (h > a) ph += p;
      else if (h === a) pd += p;
      else pa += p;
    }
  const t = ph + pd + pa;
  return { home: ph / t, draw: pd / t, away: pa / t };
}

export function toOdds(p: { home: number; draw: number; away: number }, prev: Odds | null, margin = 1.06): Odds {
  const o = (x: number) => Math.min(51, Math.max(1.01, Math.round((1 / (Math.max(x, 0.0001) * margin)) * 100) / 100));
  const home = o(p.home), draw = o(p.draw), away = o(p.away);
  const tr = (n: number, b: number | undefined): -1 | 0 | 1 => (b === undefined || Math.abs(n - b) < 0.01 ? 0 : n > b ? 1 : -1);
  return {
    home, draw, away,
    trend: prev
      ? { home: tr(home, prev.home), draw: tr(draw, prev.draw), away: tr(away, prev.away) }
      : { home: 0, draw: 0, away: 0 },
  };
}

export const eventKey = (e: MatchEvent) => `${e.type}|${e.minute}|${e.added}|${e.side}|${e.playerId ?? e.playerName}`;

const COUNTRIES: Record<string, [string, string]> = {
  Italy: ['Italia', 'IT'], England: ['Inghilterra', 'GB-ENG'], Spain: ['Spagna', 'ES'], Germany: ['Germania', 'DE'],
  France: ['Francia', 'FR'], Netherlands: ['Paesi Bassi', 'NL'], Portugal: ['Portogallo', 'PT'], Brazil: ['Brasile', 'BR'],
  Argentina: ['Argentina', 'AR'], Belgium: ['Belgio', 'BE'], Croatia: ['Croazia', 'HR'], Denmark: ['Danimarca', 'DK'],
  Poland: ['Polonia', 'PL'], Serbia: ['Serbia', 'RS'], Turkey: ['Turchia', 'TR'], 'Türkiye': ['Turchia', 'TR'], Norway: ['Norvegia', 'NO'],
  Scotland: ['Scozia', 'GB-SCT'], Wales: ['Galles', 'GB-WLS'], 'Northern-Ireland': ['Irlanda del Nord', 'GB-NIR'], Ireland: ['Irlanda', 'IE'],
  Switzerland: ['Svizzera', 'CH'], Austria: ['Austria', 'AT'], USA: ['Stati Uniti', 'US'], 'United States': ['Stati Uniti', 'US'],
  Mexico: ['Messico', 'MX'], Canada: ['Canada', 'CA'], Uruguay: ['Uruguay', 'UY'], Colombia: ['Colombia', 'CO'], Chile: ['Cile', 'CL'],
  Ecuador: ['Ecuador', 'EC'], Paraguay: ['Paraguay', 'PY'], Peru: ['Perù', 'PE'], Venezuela: ['Venezuela', 'VE'], Japan: ['Giappone', 'JP'],
  'Korea Republic': ['Corea del Sud', 'KR'], 'South-Korea': ['Corea del Sud', 'KR'], Australia: ['Australia', 'AU'], 'Saudi-Arabia': ['Arabia Saudita', 'SA'],
  Morocco: ['Marocco', 'MA'], Senegal: ['Senegal', 'SN'], Nigeria: ['Nigeria', 'NG'], Ghana: ['Ghana', 'GH'], Egypt: ['Egitto', 'EG'],
  Algeria: ['Algeria', 'DZ'], Tunisia: ['Tunisia', 'TN'], Cameroon: ['Camerun', 'CM'], "Côte d'Ivoire": ["Costa d'Avorio", 'CI'], 'Ivory Coast': ["Costa d'Avorio", 'CI'],
  Mali: ['Mali', 'ML'], Greece: ['Grecia', 'GR'], Czechia: ['Cechia', 'CZ'], 'Czech-Republic': ['Cechia', 'CZ'], Slovakia: ['Slovacchia', 'SK'],
  Slovenia: ['Slovenia', 'SI'], Hungary: ['Ungheria', 'HU'], Romania: ['Romania', 'RO'], Ukraine: ['Ucraina', 'UA'], Russia: ['Russia', 'RU'],
  Sweden: ['Svezia', 'SE'], Finland: ['Finlandia', 'FI'], Iceland: ['Islanda', 'IS'], Albania: ['Albania', 'AL'], Georgia: ['Georgia', 'GE'],
  Kosovo: ['Kosovo', 'XK'], 'Bosnia and Herzegovina': ['Bosnia ed Erzegovina', 'BA'], Montenegro: ['Montenegro', 'ME'], Israel: ['Israele', 'IL'],
  China: ['Cina', 'CN'], Qatar: ['Qatar', 'QA'], World: ['Mondo', ''], Europe: ['Europa', ''], 'South-America': ['Sud America', ''],
};

const flagOf = (iso: string) => {
  if (iso === 'GB-ENG') return '🏴󠁧󠁢󠁥󠁮󠁧󠁿';
  if (iso === 'GB-SCT') return '🏴󠁧󠁢󠁳󠁣󠁴󠁿';
  if (iso === 'GB-WLS') return '🏴󠁧󠁢󠁷󠁬󠁳󠁿';
  if (!/^[A-Z]{2}$/.test(iso)) return '';
  return String.fromCodePoint(...[...iso].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
};

export function country(name: string | null | undefined): { name: string; flag: string } {
  if (!name) return { name: '—', flag: '' };
  const hit = COUNTRIES[name] ?? COUNTRIES[name.replace(/ /g, '-')];
  return hit ? { name: hit[0], flag: flagOf(hit[1]) } : { name, flag: '' };
}

export function seasonLabel(year: number, calendarYear: boolean): string {
  return calendarYear ? String(year) : `${year}/${String((year + 1) % 100).padStart(2, '0')}`;
}

export function roundLabel(round: string | null | undefined): string {
  if (!round) return '';
  const m = round.match(/^(Regular Season|League Stage|Group Stage|Apertura|Clausura)\s*-\s*(\d+)/i);
  if (m) {
    const k = m[1]!.toLowerCase();
    if (k === 'regular season') return `Giornata ${m[2]}`;
    if (k === 'league stage') return `Fase campionato · G${m[2]}`;
    if (k === 'group stage') return `Fase a gironi · G${m[2]}`;
    return `${m[1]} · G${m[2]}`;
  }
  return round
    .replace('Round of 16', 'Ottavi')
    .replace('Quarter-finals', 'Quarti')
    .replace('Semi-finals', 'Semifinali')
    .replace('Final', 'Finale');
}

export function todayIn(tz: string, offsetDays = 0): string {
  const d = new Date(Date.now() + offsetDays * 86400000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}
