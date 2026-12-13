// Manifiesto de sprites incluidos (assets/*.png + *.json). Ajusta `base` si sirves los archivos desde otra ruta.
// Cada personaje es un atlas estilo Aseprite con las animaciones: idle, walk, attack, hit, death, dead.
// Para usar arte nuevo (por ejemplo de PixelLab o Aseprite) basta con exportar PNG + JSON con esos nombres de etiqueta.
import { ASSET_V } from './data.js';
export function defaultSprites(base = 'assets/') {
  const atlas = (name, scale) => ({ src: `${base}${name}.png?v=${ASSET_V}`, json: `${base}${name}.json?v=${ASSET_V}`, ...(scale ? { scale } : {}) });
  const BOSS_SCALE = { treant: 0.47, lich: 0.84, dragon: 0.8, titan: 0.72, leviathan: 0.65 };   // más grandes: que impongan
  const ENEMY_SCALE = { wolf: 0.62, hellhound: 0.75, golem: 0.8, slime: 0.6, mushroom: 0.78, ghost: 0.75, bat: 0.75, cultist: 0.95, stonewolf: 0.68, gull: 0.73, jelly: 0.59, drowned: 0.8, crab: 0.67, scarecrow: 0.44, octopus: 0.39, mimic: 0.34, scorpion: 0.37, echo: 0.47,
    shaman: 0.28, boar: 0.27, siren: 0.33, hermit: 0.28, skarcher: 0.3, necro: 0.31, firelem: 0.33, brute: 0.38, voidmage: 0.3, voidworm: 0.33,
    printer: 0.28, crtzombie: 0.29, drone: 0.3, sqlslime: 0.26, serverrack: 0.34, secbot: 0.31 };
  const s = {};
  const HERO_SCALE = { chef: 0.48 };
  for (const h of ['knight', 'ranger', 'sorcerer', 'priest', 'hunter', 'chef', 'fisher']) s[h] = atlas(h, HERO_SCALE[h]);
  for (const e of ['slime', 'goblin', 'wolf', 'mushroom', 'beetle', 'skeleton', 'bat', 'ghost', 'spider', 'imp', 'salamander', 'golem', 'hellhound', 'cultist', 'shadow', 'voideye', 'voiddemon', 'crab', 'stonewolf', 'gull', 'jelly', 'drowned', 'scarecrow', 'octopus', 'mimic', 'scorpion', 'echo', 'shaman', 'boar', 'siren', 'hermit', 'skarcher', 'necro', 'firelem', 'brute', 'voidmage', 'voidworm', 'printer', 'crtzombie', 'drone', 'sqlslime', 'serverrack', 'secbot']) {
    s['enemy_' + e] = atlas('enemy_' + e, ENEMY_SCALE[e]);
  }
  // fantasmita de cada héroe (PixelLab): flota en vez de estirar el sprite del héroe
  for (const h of ['knight', 'ranger', 'sorcerer', 'priest', 'hunter', 'chef', 'fisher']) s['ghost_' + h] = atlas('ghost_' + h, 0.42);
  for (const b of ['treant', 'lich', 'dragon', 'titan', 'leviathan']) s['boss_' + b] = atlas('boss_' + b, BOSS_SCALE[b]);
  // mascotas (versión chibi hecha con PixelLab)
  for (const p of ['slime', 'goblin', 'wolf', 'skeleton', 'bat', 'ghost', 'imp', 'golem', 'hellhound']) s['pet_' + p] = atlas('pet_' + p, 0.62);
  for (let i = 0; i < 6; i++) {   // 6 dibujos de acto (el 5 es La Ciudad de los Datos)
    s['bg_' + i] = { src: `${base}bg_${i}.png?v=${ASSET_V}` };
    for (let z = 1; z <= 2; z++) s[`bg_${i}_${z}`] = { src: `${base}bg_${i}_${z}.png?v=${ASSET_V}` };
  }
  return s;
}
