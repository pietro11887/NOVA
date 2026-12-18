// Armi, rarità, munizioni, cure
export const RARITY = [
  { name: 'Comune', color: '#b4b4b4', hex: 0xb4b4b4, dmg: 1.0 },
  { name: 'Non comune', color: '#5cd65c', hex: 0x5cd65c, dmg: 1.06 },
  { name: 'Raro', color: '#3fa9ff', hex: 0x3fa9ff, dmg: 1.12 },
  { name: 'Epico', color: '#c46bff', hex: 0xc46bff, dmg: 1.19 },
  { name: 'Leggendario', color: '#ffb02e', hex: 0xffb02e, dmg: 1.27 },
];

export const AMMO = {
  light: { name: 'Munizioni leggere', short: 'Leggere', color: 0x9fd7ff, pack: 36 },
  medium: { name: 'Munizioni medie', short: 'Medie', color: 0x7fe07f, pack: 30 },
  shells: { name: 'Cartucce', short: 'Cartucce', color: 0xff9d5c, pack: 8 },
  heavy: { name: 'Munizioni pesanti', short: 'Pesanti', color: 0xff6b6b, pack: 6 },
};

// dmg: danno base; rpm: colpi al minuto; spread in radianti (anca / mira); range: inizio e fine calo del danno
export const WEAPONS = {
  ar: {
    name: 'Fucile d\'assalto', model: 'm4', ammo: 'medium', dmg: 31, hs: 1.5, rpm: 620, auto: true, mag: 30, reload: 2.2,
    hip: 0.04, ads: 0.006, bloom: 0.012, recoil: 0.012, fov: 48, range: [45, 140], minDmg: 0.7, sound: 'ar', vel: 720, pellets: 1, speed: 0.95,
  },
  smg: {
    name: 'Mitraglietta', model: 'mp5', ammo: 'light', dmg: 19, hs: 1.5, rpm: 860, auto: true, mag: 30, reload: 1.9,
    hip: 0.045, ads: 0.016, bloom: 0.01, recoil: 0.009, fov: 56, range: [18, 60], minDmg: 0.55, sound: 'smg', vel: 430, pellets: 1, speed: 1.0,
  },
  shotgun: {
    name: 'Fucile a pompa', model: 'r870', ammo: 'shells', dmg: 11, hs: 1.6, rpm: 70, auto: false, mag: 5, reload: 0.55, perShell: true,
    hip: 0.085, ads: 0.06, bloom: 0, recoil: 0.06, fov: 60, range: [6, 22], minDmg: 0.15, sound: 'shotgun', vel: 400, pellets: 10, speed: 0.95,
  },
  sniper: {
    name: 'Fucile di precisione', model: 'l118', ammo: 'heavy', dmg: 105, hs: 2.5, rpm: 38, auto: false, mag: 5, reload: 2.9,
    hip: 0.09, ads: 0.0, bloom: 0, recoil: 0.07, fov: 16, scope: true, range: [400, 900], minDmg: 0.8, sound: 'sniper', vel: 880, pellets: 1, speed: 0.88,
  },
  pistol: {
    name: 'Pistola', model: 'g17', ammo: 'light', dmg: 25, hs: 1.6, rpm: 400, auto: false, mag: 16, reload: 1.3,
    hip: 0.03, ads: 0.012, bloom: 0.015, recoil: 0.02, fov: 58, range: [20, 60], minDmg: 0.6, sound: 'pistol', vel: 380, pellets: 1, speed: 1.0,
  },
};

// Piccone: arma da mischia e attrezzo per raccogliere materiali
export const PICKAXE = { name: 'Piccone', dmg: 20, rate: 0.55, range: 2.4 };

export const HEALS = {
  bandage: { name: 'Bende', time: 3.0, hp: 15, maxHp: 75, stack: 15, color: 0xffffff, key: 'H' },
  medkit: { name: 'Medikit', time: 6.0, hp: 100, maxHp: 100, stack: 3, color: 0xff4444, key: 'H' },
  shieldS: { name: 'Scudo piccolo', time: 2.0, shield: 25, maxShield: 50, stack: 6, color: 0x5ab0ff, key: 'G' },
  shieldL: { name: 'Scudo grande', time: 5.0, shield: 50, maxShield: 100, stack: 3, color: 0x2f7dff, key: 'G' },
};

// Tabella del bottino (pesi)
const WEAPON_WEIGHTS = [['ar', 30], ['smg', 24], ['shotgun', 22], ['pistol', 16], ['sniper', 8]];
const RARITY_WEIGHTS = [44, 28, 16, 9, 3];
const CHEST_RARITY_WEIGHTS = [10, 30, 32, 20, 8];

function weighted(r, list) {
  const tot = list.reduce((s, x) => s + x[1], 0); let v = r() * tot;
  for (const [k, w] of list) { v -= w; if (v <= 0) return k; }
  return list[list.length - 1][0];
}

export function randomWeapon(r, chest = false) {
  const id = weighted(r, WEAPON_WEIGHTS);
  const rarity = +weighted(r, (chest ? CHEST_RARITY_WEIGHTS : RARITY_WEIGHTS).map((w, i) => [i, w]));
  return { type: 'weapon', id, rarity, mag: WEAPONS[id].mag };
}

export function randomFloorLoot(r) {
  const v = r();
  if (v < 0.5) { const w = randomWeapon(r); return [w, { type: 'ammo', id: WEAPONS[w.id].ammo, n: AMMO[WEAPONS[w.id].ammo].pack }]; }
  if (v < 0.68) { const k = weighted(r, [['light', 3], ['medium', 3], ['shells', 2], ['heavy', 1]]); return [{ type: 'ammo', id: k, n: AMMO[k].pack }]; }
  if (v < 0.9) { const k = weighted(r, [['bandage', 4], ['medkit', 1.5], ['shieldS', 3], ['shieldL', 1.5]]); return [{ type: 'heal', id: k, n: k === 'bandage' ? 5 : k === 'shieldS' ? 3 : 1 }]; }
  return [{ type: 'mats', n: 30 }];
}

export function chestLoot(r) {
  const w = randomWeapon(r, true);
  const k = weighted(r, [['bandage', 3], ['medkit', 1], ['shieldS', 3], ['shieldL', 2]]);
  return [w, { type: 'ammo', id: WEAPONS[w.id].ammo, n: AMMO[WEAPONS[w.id].ammo].pack * 2 },
    { type: 'heal', id: k, n: k === 'bandage' ? 5 : k === 'shieldS' ? 3 : 1 }, { type: 'mats', n: 30 }];
}

export function itemLabel(it) {
  if (it.type === 'weapon') return `${WEAPONS[it.id].name} (${RARITY[it.rarity].name})`;
  if (it.type === 'ammo') return `${AMMO[it.id].name} ×${it.n}`;
  if (it.type === 'heal') return `${HEALS[it.id].name} ×${it.n}`;
  if (it.type === 'mats') return `Legno ×${it.n}`;
  return '?';
}
