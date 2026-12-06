// Griglia 2026: squadre, colori ufficiali delle livree e modelli 3D.
export interface Team {
  id: string;
  name: string;          // nome breve (broadcast)
  fullName: string;      // nome completo con title sponsor
  car: string;           // sigla della monoposto 2026
  engine: string;
  base: string;          // sede
  colors: { primary: string; secondary: string; accent: string; hud: string };
  sponsors: string[];    // sponsor principali (cartelloni, fiancate)
  logo: string;          // file in assets/logos (se scaricato)
}

export const TEAMS: Team[] = [
  { id: 'mclaren', name: 'McLaren', fullName: 'McLaren Formula 1 Team', car: 'MCL40', engine: 'Mercedes', base: 'Woking, UK',
    colors: { primary: '#ff8000', secondary: '#1a1a1a', accent: '#47c7fc', hud: '#ff8000' }, sponsors: ['Mastercard', 'OKX', 'Google'], logo: 'mclaren' },
  { id: 'ferrari', name: 'Ferrari', fullName: 'Scuderia Ferrari HP', car: 'SF-26', engine: 'Ferrari', base: 'Maranello, Italia',
    colors: { primary: '#dc0000', secondary: '#ffffff', accent: '#ffeb00', hud: '#e8002d' }, sponsors: ['HP', 'Shell', 'UniCredit'], logo: 'ferrari' },
  { id: 'redbull', name: 'Red Bull Racing', fullName: 'Oracle Red Bull Racing', car: 'RB22', engine: 'Red Bull Ford', base: 'Milton Keynes, UK',
    colors: { primary: '#121f45', secondary: '#db0a40', accent: '#fcd700', hud: '#3671c6' }, sponsors: ['Oracle', 'Bybit', 'Mobil 1'], logo: 'redbull' },
  { id: 'mercedes', name: 'Mercedes', fullName: 'Mercedes-AMG Petronas F1 Team', car: 'W17', engine: 'Mercedes', base: 'Brackley, UK',
    colors: { primary: '#c8ccce', secondary: '#0a0a0a', accent: '#00d7b6', hud: '#27f4d2' }, sponsors: ['Petronas', 'INEOS', 'Microsoft'], logo: 'mercedes' },
  { id: 'aston', name: 'Aston Martin', fullName: 'Aston Martin Aramco F1 Team', car: 'AMR26', engine: 'Honda', base: 'Silverstone, UK',
    colors: { primary: '#00594f', secondary: '#cedc00', accent: '#ffffff', hud: '#229971' }, sponsors: ['Aramco', 'Cognizant', 'Valvoline'], logo: 'aston' },
  { id: 'alpine', name: 'Alpine', fullName: 'BWT Alpine F1 Team', car: 'A526', engine: 'Mercedes', base: 'Enstone, UK',
    colors: { primary: '#0093cc', secondary: '#ff87bc', accent: '#0b1b3a', hud: '#00a1e8' }, sponsors: ['BWT', 'MercadoLibre', 'Castore'], logo: 'alpine' },
  { id: 'williams', name: 'Williams', fullName: 'Atlassian Williams Racing', car: 'FW48', engine: 'Mercedes', base: 'Grove, UK',
    colors: { primary: '#041e42', secondary: '#1868db', accent: '#ffffff', hud: '#1868db' }, sponsors: ['Atlassian', 'Komatsu', 'Gulf'], logo: 'williams' },
  { id: 'racingbulls', name: 'Racing Bulls', fullName: 'Visa Cash App Racing Bulls F1 Team', car: 'VCARB 03', engine: 'Red Bull Ford', base: 'Faenza, Italia',
    colors: { primary: '#f4f4f4', secondary: '#1434cb', accent: '#ee1c25', hud: '#6692ff' }, sponsors: ['Visa', 'Cash App', 'Hugo Boss'], logo: 'racingbulls' },
  { id: 'haas', name: 'Haas', fullName: 'TGR Haas F1 Team', car: 'VF-26', engine: 'Ferrari', base: 'Kannapolis, USA',
    colors: { primary: '#f2f2f2', secondary: '#1b1b1b', accent: '#e6002b', hud: '#b6babd' }, sponsors: ['Toyota Gazoo Racing', 'MoneyGram', 'Chipotle'], logo: 'haas' },
  { id: 'audi', name: 'Audi', fullName: 'Audi Revolut F1 Team', car: 'R26', engine: 'Audi', base: 'Hinwil, Svizzera',
    colors: { primary: '#b9bcbf', secondary: '#121212', accent: '#f50537', hud: '#f50537' }, sponsors: ['Revolut', 'Adidas', 'BP'], logo: 'audi' },
  { id: 'cadillac', name: 'Cadillac', fullName: 'Cadillac Formula 1 Team', car: 'MAC-26', engine: 'Ferrari', base: 'Fishers, USA',
    colors: { primary: '#101010', secondary: '#f4f4f4', accent: '#c9a25c', hud: '#d4d4d4' }, sponsors: ['TWG AI', 'Jim Beam', 'Tommy Hilfiger'], logo: 'cadillac' },
];

export const teamById = (id: string): Team => TEAMS.find((t) => t.id === id) ?? TEAMS[0];
