// Manifiesto de sprites incluidos (assets/*.png + *.json). Ajusta `base` si sirves los archivos desde otra ruta.
// Cada personaje es un atlas estilo Aseprite con las animaciones: idle, walk, attack, hit, death, dead.
// Para usar arte nuevo (por ejemplo de PixelLab o Aseprite) basta con exportar PNG + JSON con esos nombres de etiqueta.
import { ASSET_V, FRESH } from './data.js';
export function defaultSprites(base = 'assets/') {
  const atlas = (name, scale) => ({ src: `${base}${name}.png?v=${ASSET_V}`, json: `${base}${name}.json?v=${ASSET_V}`, ...(scale ? { scale } : {}) });
  const BOSS_SCALE = { treant: 0.47, lich: 0.84, dragon: 0.8, titan: 0.72, leviathan: 0.65, aibukowski: 0.52 };   // más grandes: que impongan
  const ENEMY_SCALE = { wolf: 0.62, hellhound: 0.75, golem: 0.8, slime: 0.6, mushroom: 0.78, ghost: 0.75, bat: 0.75, cultist: 0.95, stonewolf: 0.68, gull: 0.73, jelly: 0.59, drowned: 0.8, crab: 0.67, scarecrow: 0.44, octopus: 0.39, mimic: 0.34, scorpion: 0.37, echo: 0.47,
    shaman: 0.85, boar: 0.9, siren: 0.85, hermit: 0.85, skarcher: 0.9, necro: 0.9, firelem: 0.95, brute: 1.0, voidmage: 0.85, voidworm: 0.9,
    printer: 0.8, crtzombie: 0.9, drone: 0.75, sqlslime: 0.75, serverrack: 0.95, secbot: 0.9,
    goblinking: 0.77, bear: 0.72, crabking: 0.8, ghostsailor: 0.72, skelking: 0.77,
    deathknight: 0.74, lavalord: 0.78, obsidian: 0.65, firewall: 0.76, antivirus: 0.72, voidemp: 0.75, devourer: 0.7 };   // líderes y élites de cada acto (los otros, al armarse)
  const s = {};
  const HERO_SCALE = { chef: 0.48 };
  for (const h of ['knight', 'ranger', 'sorcerer', 'priest', 'hunter', 'taladro', 'chef', 'fisher', 'dad']) s[h] = atlas(h, HERO_SCALE[h]);
  s.yoel = atlas('yoel', HERO_SCALE.yoel);   // el otro papá de la ulti del Padre de Pedro
  for (const e of ['slime', 'goblin', 'wolf', 'mushroom', 'beetle', 'skeleton', 'bat', 'ghost', 'spider', 'imp', 'salamander', 'golem', 'hellhound', 'cultist', 'shadow', 'voideye', 'voiddemon', 'crab', 'stonewolf', 'gull', 'jelly', 'drowned', 'scarecrow', 'octopus', 'mimic', 'scorpion', 'echo', 'shaman', 'boar', 'siren', 'hermit', 'skarcher', 'necro', 'firelem', 'brute', 'voidmage', 'voidworm', 'printer', 'crtzombie', 'drone', 'sqlslime', 'serverrack', 'secbot', 'goblinking', 'bear', 'crabking', 'ghostsailor', 'skelking', 'deathknight', 'lavalord', 'obsidian', 'firewall', 'antivirus', 'voidemp', 'devourer']) {
    s['enemy_' + e] = atlas('enemy_' + e, ENEMY_SCALE[e]);
  }
  for (const [e, f] of Object.entries(FRESH)) s['enemy_' + e] = atlas('enemy_' + e, f.scale);   // los 24 enemigos nuevos
  // fantasmita de cada héroe (PixelLab): flota en vez de estirar el sprite del héroe
  for (const h of ['knight', 'ranger', 'sorcerer', 'priest', 'hunter', 'chef', 'fisher', 'dad']) s['ghost_' + h] = atlas('ghost_' + h, 0.54);   // antes 0.42: quedaban chiquitos y sin detalle

  for (const h of ['knight', 'ranger', 'sorcerer', 'priest', 'hunter', 'chef', 'fisher', 'dad']) s['sit_' + h] = atlas('sit_' + h, HERO_SCALE[h]);   // sentados en la fogata (PixelLab)
  for (const b of ['treant', 'lich', 'dragon', 'titan', 'leviathan', 'aibukowski']) s['boss_' + b] = atlas('boss_' + b, BOSS_SCALE[b]);
  // mascotas (versión chibi hecha con PixelLab)
  for (const p of ['slime', 'goblin', 'wolf', 'skeleton', 'bat', 'ghost', 'imp', 'golem', 'hellhound']) s['pet_' + p] = atlas('pet_' + p, 0.62);
  s.pet_drone = atlas('pet_drone', 0.5);
  s.fx_aura = atlas('fx_aura', 0.62);   // aura de Bendición (PixelLab)
  for (let i = 0; i < 6; i++) {   // 6 dibujos de acto (el 5 es La Ciudad de los Datos)
    s['bg_' + i] = { src: `${base}bg_${i}.png?v=${ASSET_V}` };
    for (let z = 1; z <= 2; z++) s[`bg_${i}_${z}`] = { src: `${base}bg_${i}_${z}.png?v=${ASSET_V}` };
    s['glow_' + i] = { src: `${base}glow_${i}.png?v=${ASSET_V}` };
    if (i === 0) s.ui_banner = { src: `${base}ui/stage_banner.png?v=${ASSET_V}` };   // cinta del nombre de la fase (PixelLab)
    if (i === 0) { s.ui_crown = { src: `${base}ui/crown.png?v=${ASSET_V}` }; s.ui_eskull = { src: `${base}ui/elite_skull.png?v=${ASSET_V}` }; }   // marcas del líder y los élites (PixelLab)
    if (i === 0) s.isl_3_1 = { src: `${base}isl_3_1.png?v=${ASSET_V}` };   // islas flotantes recortadas (se mueven solas)
    if (i === 0) { s.ui_hpbar = { src: `${base}ui/hpbar.png?v=${ASSET_V}` }; s.ui_hpboss = { src: `${base}ui/hpboss.png?v=${ASSET_V}` }; }   // marcos de barras de vida (PixelLab)   // luces de cada fondo (ventanas, lava, neón...), para que «vivan»
    for (let z = 1; z <= 2; z++) s[`glow_${i}_${z}`] = { src: `${base}glow_${i}_${z}.png?v=${ASSET_V}` };

  }
  return s;
}
