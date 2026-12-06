import './ui/styles.css';
import { Game } from './game/Game';
import { TEAMS } from './data/teams';
import { DRIVERS } from './data/drivers';
import { TRACKS } from './data/tracks';

const canvas = document.getElementById('view') as HTMLCanvasElement;
const ui = document.getElementById('ui')!;
const loading = document.getElementById('loading')!;
const bar = loading.querySelector('.ld-bar i') as HTMLElement;
const msg = loading.querySelector('.ld-msg') as HTMLElement;

async function boot() {
  const params = new URLSearchParams(location.search);
  const team = TEAMS.find((t) => t.id === params.get('team')) ?? TEAMS[1];
  const driver = DRIVERS.find((d) => d.team === team.id) ?? DRIVERS[0];
  const game = new Game(canvas, ui, {
    track: TRACKS[0], team, driver, mode: (params.get('mode') as 'race') ?? 'timetrial', laps: 5,
    quality: (params.get('q') as 'high') ?? 'high',
  });
  game.onProgress = (f, m) => { bar.style.width = `${f * 100}%`; msg.textContent = m; };
  await game.init();
  loading.classList.add('hide');
  game.start();
  (window as unknown as { game: Game }).game = game;
}
boot().catch((e) => { msg.textContent = 'Errore: ' + e.message; console.error(e); });
