// Piloti della stagione 2026: numero di gara, sigla di tre lettere, squadra e valutazione per l'IA.
export interface Driver {
  id: string;
  first: string;
  last: string;
  code: string;       // sigla broadcast (TLA)
  number: number;
  team: string;
  nation: string;     // codice ISO del paese (bandiera)
  skill: number;      // 0..1, passo dell'IA
  aggression: number; // 0..1, voglia di attaccare
  helmet: [string, string]; // colori del casco
}

export const DRIVERS: Driver[] = [
  { id: 'norris', first: 'Lando', last: 'Norris', code: 'NOR', number: 1, team: 'mclaren', nation: 'GB', skill: 0.985, aggression: 0.6, helmet: ['#d7f700', '#111111'] },
  { id: 'piastri', first: 'Oscar', last: 'Piastri', code: 'PIA', number: 81, team: 'mclaren', nation: 'AU', skill: 0.98, aggression: 0.55, helmet: ['#ffffff', '#1a3c8f'] },
  { id: 'leclerc', first: 'Charles', last: 'Leclerc', code: 'LEC', number: 16, team: 'ferrari', nation: 'MC', skill: 0.98, aggression: 0.65, helmet: ['#d40000', '#ffffff'] },
  { id: 'hamilton', first: 'Lewis', last: 'Hamilton', code: 'HAM', number: 44, team: 'ferrari', nation: 'GB', skill: 0.975, aggression: 0.6, helmet: ['#f6d200', '#d40000'] },
  { id: 'verstappen', first: 'Max', last: 'Verstappen', code: 'VER', number: 3, team: 'redbull', nation: 'NL', skill: 0.995, aggression: 0.8, helmet: ['#ff6a00', '#1e2a78'] },
  { id: 'hadjar', first: 'Isack', last: 'Hadjar', code: 'HAD', number: 6, team: 'redbull', nation: 'FR', skill: 0.96, aggression: 0.65, helmet: ['#f2f2f2', '#2341b8'] },
  { id: 'russell', first: 'George', last: 'Russell', code: 'RUS', number: 63, team: 'mercedes', nation: 'GB', skill: 0.98, aggression: 0.6, helmet: ['#0a0a0a', '#00d7b6'] },
  { id: 'antonelli', first: 'Kimi', last: 'Antonelli', code: 'ANT', number: 12, team: 'mercedes', nation: 'IT', skill: 0.965, aggression: 0.6, helmet: ['#1239c8', '#f7d400'] },
  { id: 'alonso', first: 'Fernando', last: 'Alonso', code: 'ALO', number: 14, team: 'aston', nation: 'ES', skill: 0.97, aggression: 0.75, helmet: ['#1a3a8a', '#ffd200'] },
  { id: 'stroll', first: 'Lance', last: 'Stroll', code: 'STR', number: 18, team: 'aston', nation: 'CA', skill: 0.94, aggression: 0.5, helmet: ['#ffffff', '#00594f'] },
  { id: 'gasly', first: 'Pierre', last: 'Gasly', code: 'GAS', number: 10, team: 'alpine', nation: 'FR', skill: 0.955, aggression: 0.6, helmet: ['#0b1b3a', '#ff87bc'] },
  { id: 'colapinto', first: 'Franco', last: 'Colapinto', code: 'COL', number: 43, team: 'alpine', nation: 'AR', skill: 0.94, aggression: 0.65, helmet: ['#74acdf', '#ffffff'] },
  { id: 'albon', first: 'Alexander', last: 'Albon', code: 'ALB', number: 23, team: 'williams', nation: 'TH', skill: 0.96, aggression: 0.55, helmet: ['#1d3e8f', '#ff2a6d'] },
  { id: 'sainz', first: 'Carlos', last: 'Sainz', code: 'SAI', number: 55, team: 'williams', nation: 'ES', skill: 0.965, aggression: 0.6, helmet: ['#d40000', '#ffd200'] },
  { id: 'lawson', first: 'Liam', last: 'Lawson', code: 'LAW', number: 30, team: 'racingbulls', nation: 'NZ', skill: 0.945, aggression: 0.7, helmet: ['#0a0a0a', '#ffffff'] },
  { id: 'lindblad', first: 'Arvid', last: 'Lindblad', code: 'LIN', number: 41, team: 'racingbulls', nation: 'GB', skill: 0.935, aggression: 0.65, helmet: ['#ffd200', '#0a3d91'] },
  { id: 'ocon', first: 'Esteban', last: 'Ocon', code: 'OCO', number: 31, team: 'haas', nation: 'FR', skill: 0.945, aggression: 0.6, helmet: ['#1a4dd6', '#ff3b3b'] },
  { id: 'bearman', first: 'Oliver', last: 'Bearman', code: 'BEA', number: 87, team: 'haas', nation: 'GB', skill: 0.945, aggression: 0.6, helmet: ['#0a0a0a', '#e6002b'] },
  { id: 'hulkenberg', first: 'Nico', last: 'Hülkenberg', code: 'HUL', number: 27, team: 'audi', nation: 'DE', skill: 0.95, aggression: 0.5, helmet: ['#ffd200', '#0a0a0a'] },
  { id: 'bortoleto', first: 'Gabriel', last: 'Bortoleto', code: 'BOR', number: 5, team: 'audi', nation: 'BR', skill: 0.94, aggression: 0.6, helmet: ['#00b140', '#ffd200'] },
  { id: 'perez', first: 'Sergio', last: 'Pérez', code: 'PER', number: 11, team: 'cadillac', nation: 'MX', skill: 0.94, aggression: 0.6, helmet: ['#006847', '#ce1126'] },
  { id: 'bottas', first: 'Valtteri', last: 'Bottas', code: 'BOT', number: 77, team: 'cadillac', nation: 'FI', skill: 0.935, aggression: 0.5, helmet: ['#0a3d91', '#ffffff'] },
];

export const driversOfTeam = (teamId: string) => DRIVERS.filter((d) => d.team === teamId);
export const driverById = (id: string) => DRIVERS.find((d) => d.id === id) ?? DRIVERS[0];
