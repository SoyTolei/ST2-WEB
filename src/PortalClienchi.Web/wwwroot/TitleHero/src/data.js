// Datos estáticos del juego: clases, rarezas, actos, mejoras.
export const GAME_TITLE = 'ST2 Bejermancia';

export const W = 292;          // ancho lógico del canvas (un poco más de recorrido del mapa)
export const H = 60;           // alto lógico del juego (franja baja, como una barra de tareas)
export const TOP = 20;         // cielo extra arriba (13/12: fondos más grandes). Todo el juego se dibuja corrido TOP hacia abajo
export const VIEW_H = H + TOP; // alto real del lienzo
// Versión del juego (se ve bajo el título). Subila con cada cambio grande: 3.0 reinicio de temporada · 3.1 escenas de final · 3.2 Padre de Pedro.
export const GAME_VERSION = '3.44';
export const ASSET_V = 102;      // sube este número cuando cambies arte, para que el navegador no use copias viejas
export const FRONT_X = 108;    // línea de frente de los héroes (la pantalla se espeja: ellos van a la derecha)
export const SPAWN_X = W + 24;    // los enemigos aparecen fuera de la pantalla y entran caminando (lado izquierdo en pantalla)
export const SCROLL_SPEED = 22;   // velocidad del fondo cuando el grupo marcha (px/s)
export const HERO_GAP = 36;       // separación entre héroes del grupo
export const GROUND_Y = 52;    // y del suelo
export const KILLS_PER_STAGE = 28;
// Parámetros de dificultad (crecimiento por stage de la estadística de los enemigos y del equipo). Se pueden tocar para balancear.
export const TUNING = { hpG: 1.31, atkG: 1.19, goldG: 1.13, xpG: 1.09, itemG: 1.15, xpLvlG: 1.2, lvlPow: 0.12 };   // xpLvlG era 1.55: los héroes quedaban muy por debajo del nivel de los objetos
export const MAX_OFFLINE_SEC = 8 * 3600;
export const INV_CAP = 40;
export const HERO_SLOTS = 3;
export const MAX_LEVEL = 100;

// spd = ataques por segundo, reach = alcance más allá de la línea de frente
// cost = oro para desbloquear (0 = inicial). aoe = fracción de daño a los enemigos vecinos.
export const CLASSES = {
  knight:   { name: 'El Caballero', rank: 'S', unlock: { stage: 1, kills: 12 }, hp: 150, atk: 10, spd: 1.0, reach: 44,  color: '#6aa9ff',
              dr: 0.25, aggro: 3, killHeal: 0.04,
              desc: 'Tanque cuerpo a cuerpo: va adelante y aguanta los golpes del grupo. Su escudo reduce 25% el daño recibido, atrae a los enemigos hacia él y se cura 4% al matar. Ideal para abrir camino.' },
  ranger:   { name: 'El Arquero', rank: 'B', unlock: { stage: 1, kills: 12 }, hp: 110, atk: 10, spd: 1.3, reach: 120, color: '#6fd36f',
              desc: 'Tirador a distancia, el más veloz del grupo. Dispara desde atrás con ataques muy seguidos y su poder suelta ráfagas de flechas. Cada flecha pega poco, pero en conjunto hace mucho daño sin recibir golpes.' },
  sorcerer: { name: 'La Hechicera Ajam', rank: 'A', unlock: { stage: 1, kills: 12 }, hp: 110, atk: 14, spd: 0.8, reach: 100, color: '#3ad0c0', aoe: 0.3, dr: 0.15,
              desc: 'Maga de daño en área que ataca desde lejos. Cada hechizo salpica 30% a los enemigos pegados al objetivo y su escudo arcano reduce 15% el daño recibido. Pega lento, pero limpia grupos enteros.' },
  priest:   { name: 'La Sacerdotisa', rank: 'S', hp: 100, atk: 10.5,  spd: 0.9, reach: 90,  color: '#ffe27a', heal: true,
              desc: 'Sanadora y apoyo del grupo. Cura al aliado más herido, da +8% de ATK a todos y hace que los caídos vuelvan con la vida llena al pasar de fase. Ataca poco, pero con ella el equipo rinde mucho más.' },
  hunter:   { name: 'El especialista', rank: 'S', hp: 115, atk: 16, spd: 0.85, reach: 120, color: '#7ccf5a', crit: 6, slow: true,
              desc: 'Tirador relajado que pega a distancia con hojas felices: cada una ralentiza al enemigo y suele ser crítica. Su poder llueve hojas desde una nube de humo y su ulti lo vuelve un campeón invulnerable por unos segundos.' },
  chef:     { name: 'El Cocinero', rank: 'A', hp: 155, atk: 13, spd: 1.0, reach: 44, color: '#f4f1e8', unlock: { stage: 25, kills: 120 },
              dr: 0.15, aggro: 2, party: { goldP: 0.12, atkP: 0.05 },
              desc: 'Tanque de apoyo cuerpo a cuerpo. Sus sartenazos aturden y su banquete cura al grupo. Mientras está en el equipo suma +12% de oro y +5% de ATK a todos. Aguanta mucho y hace que el grupo avance más rico.' },
  fisher:   { name: 'El Pescador', rank: 'A', hp: 115, atk: 13, spd: 1.0, reach: 110, color: '#f2c14e', unlock: { stage: 1, kills: 12 },
              party: { dropP: 0.1, atkP: 0.03 }, mend: { every: 8, pct: 0.06 },
              desc: 'Pescador de apoyo a distancia: su anzuelo y su red ralentizan a los enemigos. El grupo gana +10% de botín y +3% de ATK, y cada 8 s cura 6% al compañero más herido (o a sí mismo si va solo).' },
  // 14/12: meme nuevo. Cuerpo a cuerpo con el nene upa: segundo ataque (Pedro tira un juguete a otro enemigo), se cura con lo que pega y
  // aguanta más cuanto más herido está («papá no se rinde»). Su ulti llama al Padre de Valentino (Yoel) con su hijo.
  dad:      { name: 'El Padre de Pedro', rank: 'A', hp: 140, atk: 12.5, spd: 1.0, reach: 44, color: '#e8a46a', unlock: { stage: 1, kills: 12 },
              lifesteal: 0.08, grit: 0.3,
              desc: 'Luchador cuerpo a cuerpo con el nene en brazos: pega con Pedro, se cura con lo que golpea y cuanto más herido está menos daño recibe. Su poder lanza a Pedro por los aires y su ulti trae a otro papá al combate.' },
};
export const FREE_CLASSES = ['knight', 'ranger', 'priest'];   // los tres que se ven en la fogata al empezar
export const CODE_CLASSES = ['chef', 'fisher', 'hunter', 'sorcerer', 'dad'];   // se abren con la clave de la fogata
export const CAMP_CODE = 'bejerman';
export const ALL_FREE = [...FREE_CLASSES, ...CODE_CLASSES];   // héroes iniciales: eliges 1 al empezar; los otros 4 quedan gratis para los slots 2 y 3 (el Cocinero se sumó: solo pasa los actos 1 y 2 como el Caballero)
export const SECOND_SLOT_STAGE = 20;  // fin del acto 2 → slot 2 (los actos 1 y 2 se juegan solo)
export const THIRD_SLOT_STAGE = 60;   // fin de Normal → slot 3 (Pesadilla se arranca con 3 héroes)
// Economía del botín: probabilidad base de que un monstruo suelte un objeto y cuánto pagan al venderlos.
export const DROP_BASE = 0.026;   // 14/12: 0.055 llenaba el bolso en ~15 min (el usuario: «no se siente difícil»).   // antes 0.11 y 0.09: caían 6 cofres por fase y el bolso no daba abasto (ahora ~4, menos comunes y sin venta automática)
export const SELL_K = 0.3;
export const TRANSIT_SEC = 3.6;       // duración del portal que aparece al terminar un stage
// Medio ancho de cada enemigo en la pantalla (px, medido de su dibujo): se frena a esa distancia del héroe del frente
// para no quedar encimado, y los que vienen atrás hacen fila en vez de amontonarse.
export const ENEMY_HALF = {"slime": 7, "goblin": 9, "wolf": 16, "mushroom": 8, "beetle": 14, "skeleton": 8, "bat": 9, "ghost": 7, "spider": 12, "imp": 9, "salamander": 8, "golem": 10, "hellhound": 17, "cultist": 11, "shadow": 15, "voideye": 8, "voiddemon": 9, "crab": 8, "stonewolf": 12, "gull": 11, "jelly": 7, "drowned": 5, "scarecrow": 9, "octopus": 11, "mimic": 11, "scorpion": 14, "echo": 9, "shaman": 8, "boar": 13, "siren": 8, "hermit": 11, "skarcher": 8, "necro": 8, "firelem": 9, "brute": 11, "voidmage": 8, "voidworm": 9, "printer": 10, "crtzombie": 8, "drone": 9, "sqlslime": 9, "serverrack": 9, "secbot": 9, "aibukowski": 16, "treant": 12, "lich": 9, "dragon": 25, "titan": 13, "leviathan": 19};
Object.assign(ENEMY_HALF, { goblinking: 19, bear: 17, crabking: 19, ghostsailor: 18, skelking: 18, deathknight: 22, lavalord: 24, obsidian: 24, firewall: 20, antivirus: 22, voidemp: 22, devourer: 24 });   // líderes y élites (14/12)
// Enemigos que pegan a distancia (alcance desde su posición hacia el frente)
export const ENEMY_RANGE = {
  ghostsailor: 70, antivirus: 92, voidemp: 96, devourer: 70, firewall: 60,   // líderes y élites que pegan de más lejos
  skeleton: 78, bat: 86, ghost: 82, cultist: 90, shadow: 84, imp: 72, voideye: 88,
  lich: 100, dragon: 110, voiddemon: 95,
  drowned: 82, leviathan: 110, gull: 70,
  shaman: 80, siren: 82, skarcher: 92, necro: 86, voidmage: 90,   // los nuevos que atacan a distancia
  printer: 84, secbot: 94,
};

// ---------- Tipos de daño y resistencias ----------
export const DMG_TYPES = {
  phys:  { name: 'Físico',   color: '#ffffff' },
  fire:  { name: 'Fuego',    color: '#ff9a2a' },
  cold:  { name: 'Frío',     color: '#7fd0ff' },
  light: { name: 'Rayo',     color: '#ffee55' },
  chaos: { name: 'Caos',     color: '#b06bff' },
};
// Daño base de cada clase: tipo del ataque básico y multiplicador de crítico (base 150%)
export const CLASS_DMG = {
  knight: { type: 'phys', critD: 1.6 }, ranger: { type: 'phys', critD: 1.6 }, sorcerer: { type: 'fire', critD: 1.6 },
  priest: { type: 'light', critD: 1.6 }, hunter: { type: 'phys', critD: 1.8 },
  chef: { type: 'phys', critD: 1.6 }, fisher: { type: 'cold', critD: 1.6 }, dad: { type: 'phys', critD: 1.6 },
};
// Resistencia por tipo de monstruo (0.5 = recibe 50% menos; negativo = débil). Fomenta variar de clases.
export const ENEMY_RES = {
  printer: { light: -0.3, fire: 0.1 }, crtzombie: { light: -0.25 }, drone: { light: -0.35, phys: 0.1 }, sqlslime: { phys: 0.3, cold: -0.2 },
  serverrack: { phys: 0.3, light: -0.3, fire: -0.15 }, secbot: { phys: 0.2, light: -0.3 }, aibukowski: { chaos: 0.3, light: -0.2 },
  shaman: { light: 0.2 }, boar: { phys: 0.15, fire: -0.2 }, siren: { cold: 0.3, light: -0.25 }, hermit: { phys: 0.3, light: -0.3 },
  skarcher: { cold: 0.3, light: -0.15 }, necro: { chaos: 0.4, light: -0.25 }, firelem: { fire: 0.6, cold: -0.4 }, brute: { fire: 0.3, cold: -0.2 },
  voidmage: { chaos: 0.5, light: -0.2 }, voidworm: { chaos: 0.3, fire: -0.15 },
  slime:     { cold: 0.4, fire: -0.15 },
  goblin:    {},
  wolf:      { cold: 0.2 },
  mushroom:  { fire: -0.25, cold: 0.15 },
  beetle:    { phys: 0.25, fire: -0.1 },
  treant:    { phys: 0.2, fire: -0.5, cold: 0.2 },
  skeleton:  { phys: 0.3, fire: -0.15 },
  bat:       { light: -0.2, phys: 0.1 },
  ghost:     { phys: 0.6, cold: 0.3, light: -0.15 },
  spider:    { cold: 0.2, light: -0.15 },
  lich:      { phys: 0.3, cold: 0.5, light: -0.2, chaos: 0.5 },
  imp:       { fire: 0.5, cold: -0.1 },
  salamander:{ fire: 0.55, cold: -0.25 },
  golem:     { phys: 0.3, light: -0.25 },
  hellhound: { fire: 0.7, cold: -0.2 },
  scorpion:  { fire: 0.8, phys: 0.2, cold: -0.25 },
  dragon:    { fire: 0.9, cold: -0.25, phys: 0.1 },
  cultist:   { chaos: 0.5, light: -0.25 },
  shadow:    { phys: 0.3, chaos: 0.4, light: -0.2 },
  voideye:   { chaos: 0.45, phys: 0.2, light: -0.2 },
  voiddemon: { chaos: 0.7, fire: 0.2, light: -0.3, cold: -0.1 },
  echo:      { chaos: 0.5, light: -0.2 },
  titan:     { chaos: 0.6, phys: 0.2, cold: 0.2, light: -0.2 },
  // Acto 2 (Mar del Silver): algo de resistencia al frío y un poco a lo físico; el rayo los castiga
  octopus:   { cold: 0.25, phys: 0.1, light: -0.25 },
  crab:      { phys: 0.15, cold: 0.2, light: -0.25 },
  stonewolf: { phys: 0.15, cold: 0.15, fire: -0.1, light: -0.15 },
  gull:      { cold: 0.15, phys: -0.1, light: -0.2 },
  jelly:     { phys: 0.1, cold: 0.2, light: -0.3, fire: -0.1 },
  drowned:   { phys: 0.2, cold: 0.3, light: -0.2, fire: -0.15 },
  leviathan: { cold: 0.4, phys: 0.15, fire: 0.2, light: -0.3, chaos: 0.1 },
};

// ---------- Habilidades activas ----------
// kind 'cd' = por enfriamiento (s), 'count' = cada N ataques básicos. dmg en % del ATK. area: single | cleave | all | party.
export const SKILL_MAX = 10;
// 14/12: poderes y ultis mucho más caros (el usuario: «se suben con pocas monedas»). Poder nv. 10 ≈ 2,3 millones; ulti nv. 10 ≈ 30 millones.
export const skillCost = (lvl, ult = false) => Math.floor((ult ? 4500 : 900) * Math.pow(ult ? 2.2 : 2.1, lvl - 1));   // 14/12: estaba carísimo (1500 × 2,5 y 8000 × 2,6 por nivel)
export const skillMult = (lvl) => 1 + 0.07 * (lvl - 1);       // +9% por nivel (como el original: 270% -> 495% en nv. 10)
export const SKILLS = {
  knight: [
    { id: 'shield_charge', name: 'Carga de escudo', kind: 'cd', cd: 9, dmg: 340, type: 'phys', area: 'single', stun: 0.14, unlock: 1,
      text: 'Embiste al enemigo del frente con el escudo: 340% de daño físico y lo aturde un instante.' },
    { id: 'aegis', name: 'Campo Égida', kind: 'cd', cd: 150, area: 'party', shield: 0.25, dur: 6, unlock: 20,
      text: 'Levanta un escudo sobre todo el grupo: cada uno absorbe daño igual al 25% de su vida máxima durante 6 s.' },
  ],
  ranger: [
    { id: 'rapid_fire', name: 'Fuego rápido', kind: 'count', n: 4, dmg: 95, hits: 3, type: 'phys', area: 'single', unlock: 1,
      text: 'Cada 4 ataques dispara una ráfaga de 3 flechas, cada una con 95% del ataque, a un mismo enemigo.' },
    { id: 'arrow_rain', name: 'Lluvia de flechas', kind: 'cd', cd: 150, dmg: 170, type: 'phys', area: 'all', unlock: 20,
      text: 'Una lluvia de flechas cae sobre todos los enemigos en pantalla y golpea con 170% de daño a cada uno.' },
  ],
  sorcerer: [
    { id: 'fireball', name: 'Bola de fuego', kind: 'cd', cd: 8, dmg: 340, type: 'fire', area: 'cleave', unlock: 1,
      text: 'Lanza una bola de fuego que explota al impactar: 340% de daño de fuego en área.' },
    { id: 'ice_orb', name: 'Orbe de hielo', kind: 'cd', cd: 150, dmg: 320, type: 'cold', area: 'all', slow: 0.9, unlock: 20,
      text: 'Un orbe gélido golpea a todos los enemigos con 320% de daño de frío y los ralentiza un instante.' },
  ],
  priest: [
    { id: 'blessing', name: 'Bendición de poder', kind: 'cd', cd: 18, area: 'party', buff: 0.4, dur: 8, unlock: 10,
      text: 'Bendice al grupo entero: todos ganan +40% de ATK durante 8 s. Se usa sola en cuanto hay pelea.' },
    { id: 'wrath', name: 'Ira del cielo', kind: 'cd', cd: 150, dmg: 380, type: 'light', area: 'all', unlock: 20,
      text: 'Rayos del cielo caen sobre todos los enemigos y les pegan 380% de daño de luz.' },
  ],
  hunter: [
    { id: 'lluvia_chalas', name: 'Lluvia verde', kind: 'cd', cd: 12, area: 'all', barrage: { dur: 2, every: 0.2, mult: 0.4, slow: 2.5 }, unlock: 1,
      text: 'Una nube de humo llueve hojas felices ;) durante 2 s sobre todos los enemigos: cada una pega 40% del ataque y ralentiza.' },
    { id: 'trap', name: 'Apertura 2009', kind: 'cd', cd: 150, area: 'all', form: { dur: 15, every: 0.7, mult: 0.3, finale: 3.0 }, unlock: 20,
      text: 'Toma la fuerza del campeonato: 15 s invulnerable, recorre el mapa congelando enemigos (30% por golpe) y al final cae una copa gigante (300%).' },
  ],
  chef: [
    { id: 'frying_pan', name: 'Sartenazo', kind: 'cd', cd: 9, dmg: 380, type: 'phys', area: 'single', stun: 0.12, unlock: 1,
      text: 'Un sartenazo al enemigo del frente: 380% de daño físico y lo aturde un instante.' },
    { id: 'feast', name: 'Banquete', kind: 'cd', cd: 150, area: 'party', heal: 0.4, buff: 0.25, dur: 7, unlock: 20,
      text: 'Banquete para todo el grupo: cura 40% de la vida y da +25% de ATK durante 7 s.' },
  ],
  fisher: [
    { id: 'hook', name: 'Anzuelo', kind: 'cd', cd: 9, dmg: 280, type: 'phys', area: 'single', slow: 1.2, unlock: 1,
      text: 'Lanza el anzuelo y engancha a un enemigo: 280% de daño físico y lo ralentiza un momento.' },
    { id: 'net', name: 'Red de pesca', kind: 'cd', cd: 150, dmg: 230, type: 'cold', area: 'all', slow: 1.6, unlock: 20,
      text: 'Una red cae sobre todos los enemigos: 230% de daño de frío, y además los ralentiza un instante.' },
  ],
  dad: [
    { id: 'upa_pedro', name: 'Upa, Pedro', kind: 'cd', cd: 12, dmg: 100, hits: 2, type: 'phys', area: 'all', stun: 0.1, unlock: 1,
      text: 'Papá lanza a Pedro por los aires y el nene tira juguetes sobre todos los enemigos: dos golpes de 100% a cada uno que los aturden un instante.' },
    { id: 'otro_papa', name: 'Llegó el gordo', kind: 'cd', cd: 150, dmg: 300, type: 'phys', area: 'all', summon: 'yoel', dur: 14, unlock: 20,
      text: 'Un cochecito arrolla a todos (300%) y llega el Padre de Valentino: pelean juntos 14 s con +25% ATK y -30% de daño recibido.' },
  ],
};

// 10 tipos de objeto; los anillos ocupan 2 posiciones => 11 slots de equipo por héroe.
// atk/hp: multiplicador sobre la base del nivel del objeto. crit: true = puede traer crítico.
export const SLOTS = {
  weapon:   { name: 'Arma',      icon: '⚔',  atk: 1.2,  hp: 0,   crit: false },
  shield:   { name: 'Secundaria', icon: '🛡',  atk: 0,    hp: 3,   crit: false },
  helmet:   { name: 'Cabeza',    icon: '⛑',  atk: 0.2,  hp: 2,   crit: false },
  armor:    { name: 'Pecho',     icon: '🥋',  atk: 0,    hp: 5,   crit: false },
  gloves:   { name: 'Manos',     icon: '🧤',  atk: 0.4,  hp: 0,   crit: true },
  boots:    { name: 'Pies',      icon: '👢',  atk: 0,    hp: 1.5, crit: true },
  amulet:   { name: 'Amuleto',   icon: '📿',  atk: 0.3,  hp: 0,   crit: true },
  earring:  { name: 'Pendiente', icon: '💎',  atk: 0,    hp: 1,   crit: true },
  bracelet: { name: 'Brazalete', icon: '⌚',  atk: 0.3,  hp: 1,   crit: false },
  ring:     { name: 'Anillo',    icon: '💍',  atk: 0.25, hp: 0,   crit: true },
};
// Posiciones de equipo (ring1 y ring2 aceptan anillos)
export const EQUIP_KEYS = ['weapon', 'shield', 'helmet', 'armor', 'gloves', 'boots', 'amulet', 'earring', 'bracelet', 'ring1', 'ring2'];
export const keyType = (k) => (k.startsWith('ring') ? 'ring' : k);
// 14/12: los casilleros de equipo se abren con el nivel del héroe (antes a los 45 min ya tenía los 11 llenos).
// Arma y pecho desde el principio; el resto de a uno, más o menos uno por acto.
export const EQUIP_UNLOCK = { weapon: 1, armor: 1, helmet: 4, shield: 8, gloves: 12, boots: 16, amulet: 20, ring1: 24, earring: 28, bracelet: 32, ring2: 36 };
export const slotUnlockLevel = (type) => EQUIP_UNLOCK[type === 'ring' ? 'ring1' : type] ?? 1;
export const reqLevel = (G) => Math.min(MAX_LEVEL, Math.max(1, Math.floor(G * 0.5)));   // nivel de héroe requerido: sigue al nivel real del grupo (~0,55 por fase) y nunca pasa del máximo


// 10 rarezas. La probabilidad NO depende del progreso (hasta el primer jefe puede caer una Inmortal).
export const RARITIES = [
  { id: 0, name: 'Común',       color: '#b8b8b8', mult: 1.0,  weight: 30 },   // antes 60: caen menos cofres pero mejores
  { id: 1, name: 'Poco común',  color: '#5fd35f', mult: 1.5,  weight: 30 },
  { id: 2, name: 'Raro',        color: '#4aa3ff', mult: 2.2,  weight: 10 },
  { id: 3, name: 'Legendario',  color: '#ffb02e', mult: 3.4,  weight: 3.5 },
  { id: 4, name: 'Inmortal',    color: '#ff5a5a', mult: 5.0,  weight: 1 },
  { id: 5, name: 'Arcana',      color: '#c06bff', mult: 7.5,  weight: 0.3 },
  { id: 6, name: 'Beyond',      color: '#35e0d0', mult: 11,   weight: 0.08 },
  { id: 7, name: 'Celestial',   color: '#7fd0ff', mult: 17,   weight: 0.02 },
  { id: 8, name: 'Divino',      color: '#fff27a', mult: 26,   weight: 0.004 },
  { id: 9, name: 'Cósmico',     color: '#ff7ae6', mult: 40,   weight: 0.0008 },
];

// Engarces del Cubo: la cantidad depende de la rareza; el tipo de ranura limita qué stats salen.
export const SOCKET_COUNT = [0, 1, 1, 2, 2, 3, 3, 4, 4, 5];   // afijos que trae cada objeto según su rareza (ya no hay Cubo)
export const SOCKET_KINDS = [
  { name: 'Decoración',  mods: ['atkp', 'hpp', 'firep', 'coldp', 'lightp'] },
  { name: 'Grabado',     mods: ['crit', 'critd', 'cast', 'atkp'] },
  { name: 'Inscripción', mods: ['goldp', 'xpp', 'critd', 'physp'] },
];
export const MODS = {
  atkp:   { name: 'ATK %',          base: 3 },
  hpp:    { name: 'VIDA %',         base: 3 },
  crit:   { name: 'CRIT %',         base: 1.5 },
  critd:  { name: 'DAÑO CRIT %',    base: 6 },
  cast:   { name: 'VEL. HABILIDAD %', base: 3 },
  goldp:  { name: 'ORO %',          base: 4 },
  xpp:    { name: 'EXP %',          base: 4 },
  physp:  { name: 'FÍSICO %',       base: 4 },
  firep:  { name: 'FUEGO %',        base: 5 },
  coldp:  { name: 'FRÍO %',         base: 5 },
  lightp: { name: 'RAYO %',         base: 5 },
};

// Campaña: 5 actos (Campos, Mar del Silver, Mazmorra, Tierras del Fuego y El Vacío Final, secreto) × 10 stages × 4 dificultades = 200 stages. El stage 10 es el jefe.
// `art` = índice de los dibujos del acto (bg_N, maps/act_N, ui/scene/N-*): cada acto conserva los suyos aunque cambie de lugar.
export const DIFFICULTIES = ['Normal', 'Pesadilla', 'Infierno', 'Tormento'];
export const STAGES_PER_ACT = 10;
export const ACTS_PER_DIFF = 6;                       // el acto 6 (El Vacío Final) es secreto: aparece al vencer al jefe del acto 5 (la IA Bukowski)
export const STAGES_PER_DIFF = 60;
export const PET_OPEN_STAGE = 60;   // las mascotas se liberan desde Pesadilla (al terminar Normal)
export const TOTAL_STAGES = 240;
export const SECRET_ACT_G = 50;                      // stage global (5-10 de Normal) cuyo jefe revela el acto 6
export const BOSS_STAGE = 10;
export const XP9_MULT = 2;        // los stages terminados en 9 dan más XP
export const START_STONES = 3;
export const STONE_DROP = 0.035;   // probabilidad de piedra del alma por kill
export const PETS = [
  // need = kills online de ese monstruo (×0,72 desde que cada acto tiene más tipos de enemigo); d = dificultad desde la que se puede ganar (0 Normal … 3 Tormento).
  // Salen tres por dificultad desde Pesadilla, una por cada acto con mascotas: el grupo las va sumando en orden
  // (antes con quedarse quieto en un jefe se juntaban todas en Normal).
  { kind: 'slime',     name: 'Slimey',    d: 1, need: 220, bonus: { goldP: 0.06 },  text: '+6% oro' },
  { kind: 'skeleton',  name: 'Bonito',    d: 1, need: 430, bonus: { atkP: 0.05 },   text: '+5% ATK' },
  { kind: 'imp',       name: 'Chispa',    d: 1, need: 430, bonus: { critAdd: 3 },   text: '+3% crítico' },
  { kind: 'goblin',    name: 'Gobbo',     d: 2, need: 300, bonus: { xpP: 0.06 },    text: '+6% EXP' },
  { kind: 'bat',       name: 'Murci',     d: 2, need: 400, bonus: { dropP: 0.06 },  text: '+6% botín' },
  { kind: 'golem',     name: 'Rocky',     d: 2, need: 560, bonus: { hpP: 0.08 },    text: '+8% vida' },
  { kind: 'wolf',      name: 'Fenrir Jr', d: 3, need: 360, bonus: { speedP: 0.04 }, text: '+4% vel. de ataque' },
  { kind: 'ghost',     name: 'Boo',       d: 3, need: 450, bonus: { hpP: 0.05 },    text: '+5% vida' },
  { kind: 'hellhound', name: 'Cerbi',     d: 3, need: 680, bonus: { atkP: 0.08 },   text: '+8% ATK' },
  { kind: 'drone',     name: 'Wifi',      d: 2, need: 380, bonus: { goldP: 0.05, dropP: 0.04 }, text: '+5% oro y +4% botín' },   // la décima: el dron de la Ciudad de los Datos
];
PETS.forEach((p) => { p.need *= 2; });   // 15/12: el doble de monstruos para cada mascota

// Árbol de runas: 4 ramas × 12 nodos + 1 piedra angular por rama. Cada 3er nodo trae un extra de la rama y cada 4º es grande.
//  Oro: oro + botín · Experiencia: EXP + velocidad de ataque · Ataque: ATK + crítico · Vida: solo vida (más grande).
export const RUNE_UNLOCK_LEVEL = 5;   // antes 3: en el acto 1 ya había muchas runas y el héroe quedaba roto
export const RUNE_EVERY = 4;          // 1 punto cada 4 niveles de cada héroe, desde el nivel 8 (antes cada 2)
export const RUNE_BOSS = 4;           // puntos por jefe (antes 1): el grueso llega al vencer jefes
export const RUNE_ARMS = ['Oro', 'Experiencia', 'Ataque', 'Vida'];
export const RUNE_DEPTH = 12;
export function genRunes() {
  const nodes = [{ id: 0, arm: -1, depth: 0, x: 0, y: 0, parent: null, cost: 0, max: 1, label: 'Inicio', fx: {} }];
  const mk = (arm, depth, fx, label, cost = 1, max = 3) => {
    const ang = -Math.PI / 2 + (arm * Math.PI * 2) / RUNE_ARMS.length, r = 34 + depth * 21, side = depth % 2 ? 6 : -6;
    const id = nodes.length;
    nodes.push({
      id, arm, depth, cost, max, label, fx,
      x: Math.round(Math.cos(ang) * r - Math.sin(ang) * side),
      y: Math.round(Math.sin(ang) * r + Math.cos(ang) * side),
      parent: depth === 1 ? 0 : id - 1,
    });
  };
  const pct = (v) => String(Math.round(v * 1000) / 10).replace('.', ',');
  for (let arm = 0; arm < RUNE_ARMS.length; arm++) {
    for (let d = 1; d <= RUNE_DEPTH; d++) {
      const big = d % 4 === 0, extra = d % 4 === 3;
      switch (arm) {
        case 0: if (extra) mk(arm, d, { dropP: 0.03 }, '+3% botín'); else { const v = big ? 0.10 : 0.04; mk(arm, d, { goldP: v }, '+' + pct(v) + '% oro'); } break;
        case 1: if (extra) mk(arm, d, { speedP: 0.02 }, '+2% vel. ataque'); else { const v = big ? 0.10 : 0.04; mk(arm, d, { xpP: v }, '+' + pct(v) + '% EXP'); } break;
        case 2: if (extra) mk(arm, d, { critAdd: 2 }, '+2% crítico'); else { const v = big ? 0.07 : 0.03; mk(arm, d, { atkP: v }, '+' + pct(v) + '% ATK'); } break;
        default: { const v = big ? 0.08 : extra ? 0.05 : 0.03; mk(arm, d, { hpP: v }, '+' + pct(v) + '% vida'); }
      }
    }
  }
  [[0, { goldP: 0.25, dropP: 0.06 }, '+25% oro / +6% botín'], [1, { xpP: 0.25, speedP: 0.04 }, '+25% EXP / +4% vel.'], [2, { atkP: 0.2, critAdd: 5 }, '+20% ATK / +5% crítico'], [3, { hpP: 0.25 }, '+25% vida']]
    .forEach(([arm, fx, label]) => mk(arm, RUNE_DEPTH + 1, fx, '★ ' + label, 5, 1));
  return nodes;
}
export const RUNES = genRunes();

export const ITEM_NAMES = {
  weapon:   ['Espada', 'Hacha', 'Daga', 'Maza', 'Arco', 'Bastón', 'Báculo', 'Ballesta'],
  shield:   ['Escudo', 'Broquel', 'Égida', 'Tarja'],
  helmet:   ['Yelmo', 'Casco', 'Capucha', 'Caperuza', 'Velo', 'Corona'],
  armor:    ['Peto', 'Cota', 'Túnica', 'Alba', 'Armadura'],
  gloves:   ['Guantes', 'Manoplas', 'Guanteletes', 'Mitones'],
  boots:    ['Botas', 'Grebas', 'Sandalias'],
  amulet:   ['Amuleto', 'Talismán', 'Colgante'],
  earring:  ['Pendiente', 'Arete', 'Aro'],
  bracelet: ['Brazalete', 'Muñequera', 'Pulsera'],
  ring:     ['Anillo', 'Sortija', 'Sello'],
};

// Equipo de cada héroe: arma, secundaria, cabeza, pecho, manos y pies son de UNA clase (solo ese héroe se las pone)
// y caen para los héroes que tenés en el grupo. Las joyas (amuleto, pendiente, brazalete, anillos) sirven para todos.
export const CLASS_SLOTS = ['weapon', 'shield', 'helmet', 'armor', 'gloves', 'boots'];
export const CLASS_LOOT = {
  knight:   { weapon: ['Espada', 'Hacha', 'Mandoble', 'Maza de guerra'], shield: ['Escudo', 'Tarja', 'Escudo torre'], helmet: ['Yelmo', 'Casco', 'Almete alado'], armor: ['Armadura', 'Peto', 'Cota de malla', 'Coraza de placas', 'Brigantina'], gloves: ['Guanteletes', 'Manoplas de acero'], boots: ['Grebas', 'Botas de hierro', 'Escarpes'] },
  ranger:   { weapon: ['Arco', 'Arco largo', 'Arco de caza', 'Ballesta ligera'], shield: ['Carcaj', 'Carcaj de cuero', 'Daga de mano'], helmet: ['Capucha', 'Cinta de cazador', 'Casco de cuero'], armor: ['Cota', 'Jubón de cuero', 'Capa del bosque', 'Chaleco de cazador', 'Túnica élfica'], gloves: ['Manoplas', 'Guantes de tiro'], boots: ['Botas', 'Botas silenciosas', 'Polainas de cazador'] },
  sorcerer: { weapon: ['Bastón', 'Varita', 'Cetro arcano', 'Báculo de cristal'], shield: ['Grimorio', 'Orbe de maná', 'Libro de hechizos'], helmet: ['Caperuza', 'Sombrero puntiagudo', 'Diadema arcana'], armor: ['Túnica', 'Manto estrellado', 'Vestido de seda', 'Túnica de erudita', 'Capa de hechicera'], gloves: ['Mitones', 'Guantes rúnicos'], boots: ['Sandalias', 'Botines de tela', 'Zapatillas místicas'] },
  priest:   { weapon: ['Báculo', 'Cetro sagrado', 'Maza bendita', 'Vara de luz'], shield: ['Égida', 'Relicario', 'Libro de salmos'], helmet: ['Velo', 'Corona', 'Aureola'], armor: ['Alba', 'Casulla', 'Hábito de lino', 'Manto de gracia', 'Túnica bendecida'], gloves: ['Guantes', 'Guantes de seda'], boots: ['Sandalias', 'Sandalias de lino', 'Botas de peregrino'] },
  hunter:   { weapon: ['Cigarro', 'Pipa de madera', 'Vaporizador', 'Encendedor de plata'], shield: ['Picador 420', 'Cenicero de bolsillo', 'Mochila de tela'], helmet: ['Gorra crema', 'Gorra verde', 'Gorra de visera plana'], armor: ['Camisa Hippie', 'Camisa de jean', 'Remera Feliz', 'Camisa de lino', 'Camisa escocesa verde'], gloves: ['Papelillos', 'Pulseras de hilo'], boots: ['Vans', 'Zapatillas de lona', 'Ojotas'] },
  chef:     { weapon: ['Sartén', 'Cucharón', 'Cuchillo de chef', 'Rodillo'], shield: ['Tapa de olla', 'Bandeja', 'Tabla de cortar'], helmet: ['Gorro de chef', 'Pañuelo de cocina', 'Bandana de cocinero'], armor: ['Delantal', 'Chaquetilla blanca', 'Delantal de cuero', 'Casaca de pastelero', 'Mandil bordado'], gloves: ['Manoplas', 'Guantes antiquemaduras'], boots: ['Botas', 'Zuecos blancos', 'Crocs de chef'] },
  dad:      { weapon: ['Chancleta', 'Pinza de asador', 'Espátula de parrilla', 'Control remoto'], shield: ['Cochecito', 'Conservadora de telgopor', 'Silla de playa'], helmet: ['Gorra de papá', 'Gorro de sol', 'Visera de pesca'], armor: ['Camisa de asado', 'Remera de fútbol', 'Chomba', 'Buzo de domingo', 'Delantal de parrillero'], gloves: ['Guantes de parrilla', 'Guantes de jardinero'], boots: ['Ojotas con medias', 'Zapatillas de fútbol', 'Pantuflas'] },
  fisher:   { weapon: ['Caña', 'Caña de mar', 'Arpón', 'Caña telescópica'], shield: ['Reel', 'Red', 'Balde de carnada'], helmet: ['Gorro de pesca', 'Sombrero de paja', 'Gorra con linterna'], armor: ['Chaleco de pesca', 'Piloto impermeable', 'Campera de lluvia', 'Buzo de lana', 'Mameluco de pescador'], gloves: ['Manoplas', 'Guantes de neoprene'], boots: ['Botas de goma', 'Botas de agua', 'Waders'] },
};

export const ACTS = [
  { name: 'Los Campos de Saint Catalina', leader: 'goblinking', elite: 'bear', art: 0, sky: ['#16324a', '#2f6b4f'], ground: '#2b4a2e', enemies: ['slime', 'goblin', 'wolf', 'mushroom', 'beetle', 'scarecrow', 'shaman', 'boar'], boss: 'treant', terrain: 'grass',
    zones: ['La Pradera de Finky', 'El Bosque de los Susurros', 'El Claro Sagrado'] },
  { name: 'Mar del Silver', leader: 'crabking', elite: 'ghostsailor', art: 4, sky: ['#1a2a5a', '#ff8a5a'], ground: '#a89060', enemies: ['stonewolf', 'gull', 'crab', 'drowned', 'jelly', 'octopus', 'siren', 'hermit'], boss: 'leviathan', terrain: 'sea',
    zones: ['La Rambla de los Lobos', 'El Puerto Oxidado', 'El Filo del Acantilado'] },
  { name: 'La Mazmora Roiters', leader: 'skelking', elite: 'deathknight', art: 1, sky: ['#1b1b2f', '#3a2f55'], ground: '#34304a', enemies: ['skeleton', 'bat', 'ghost', 'spider', 'mimic', 'skarcher', 'necro'],  boss: 'lich',   terrain: 'dungeon',
    zones: ['La Cripta Olvidada', 'Los Pasillos del Eco', 'La Cámara del Liche'] },
  { name: 'Tierras del Fuego', leader: 'lavalord', elite: 'obsidian', art: 2,     sky: ['#3a1410', '#8a3a1a'], ground: '#4a2418', enemies: ['imp', 'golem', 'hellhound', 'salamander', 'scorpion', 'firelem', 'brute'], boss: 'dragon', terrain: 'lava',
    zones: ['Las Llanuras de Ceniza', 'Los Ríos de Lava', 'El Nido del Dragón'] },
  // Acto V (12/12): mundo tecnológico. Oficinas de neón, servidores y la base de datos; su jefe, la IA Bukowski, lo arma el usuario.
  { name: 'La Ciudad de los Datos', leader: 'firewall', elite: 'antivirus', art: 5, sky: ['#070a1e', '#3a1050'], ground: '#1a1a2e', enemies: ['printer', 'crtzombie', 'drone', 'sqlslime', 'serverrack', 'secbot'], boss: 'aibukowski', terrain: 'tech',
    zones: ['Las Oficinas de Neón', 'La Sala de Servidores', 'La Base de Datos Profunda'] },
  { name: 'El Vacío Final', leader: 'voidemp', elite: 'devourer', art: 3, sky: ['#0a0414', '#2a1048'], ground: '#1a1030', enemies: ['cultist', 'shadow', 'voiddemon', 'voideye', 'echo', 'voidmage', 'voidworm'], boss: 'titan', terrain: 'void', secret: true,
    zones: ['La Grieta del Abismo', 'Las Islas Flotantes', 'El Núcleo del Caos'] },
];

// Zona visual dentro del acto (0 inicio · 1 medio · 2 jefe) según la fase 1–10.
export const stageZone = (s) => (s <= 3 ? 0 : s <= 7 ? 1 : 2);

export const ENEMY_NAMES = {
  slime: 'Slime', goblin: 'Goblin', wolf: 'Lobo', mushroom: 'Hongo bravo', beetle: 'Escarabajo', treant: 'Ent Anciano',
  skeleton: 'Esqueleto', bat: 'Murciélago', ghost: 'Fantasma', spider: 'Araña de cripta', lich: 'Liche',
  imp: 'Diablillo', salamander: 'Salamandra', golem: 'Gólem', hellhound: 'Perro Infernal', dragon: 'Dragón Rojo',
  cultist: 'Cultista del caos', shadow: 'Caballero de las sombras', voideye: 'Ojo del vacío', voiddemon: 'Demonio del vacío', titan: 'Titán del caos',
  scarecrow: 'Espantapájaros embrujado', octopus: 'Pulpo del puerto', mimic: 'Mímico', scorpion: 'Escorpión de magma', echo: 'Eco del vacío',
  shaman: 'Chamán goblin', boar: 'Jabalí salvaje', siren: 'Sirena del muelle', hermit: 'Cangrejo ermitaño', skarcher: 'Esqueleto arquero',
  printer: 'Impresora poseída', crtzombie: 'Monitor zombi', drone: 'Dron de cableado', sqlslime: 'Inyección SQL', serverrack: 'Rack de servidores', secbot: 'Bot de seguridad', aibukowski: 'BUK-0WSK1',
  necro: 'Nigromante', firelem: 'Elemental de fuego', brute: 'Demonio bruto', voidmage: 'Mago del vacío', voidworm: 'Gusano del vacío',
  stonewolf: 'Lobo de piedra', gull: 'Gaviota gigante', crab: 'Cangrejo del puerto', jelly: 'Aguaviva', drowned: 'Ahogado', leviathan: 'Leviatán',
  // líderes y élites de cada acto (14/12)
  goblinking: 'Rey Goblin', bear: 'Oso acorazado', crabking: 'Capitán Cangrejo', ghostsailor: 'Marinero fantasma',
  skelking: 'Rey Esqueleto', deathknight: 'Caballero de la muerte', lavalord: 'Señor de la lava', obsidian: 'Centinela de obsidiana',
  firewall: 'Rey del Firewall', antivirus: 'Guardián Antivirus', voidemp: 'Emperador del Vacío', devourer: 'Devoraestrellas',
};

export const ENEMY_LOOK = {
  slime: '#6fcf6f', goblin: '#9ccc4a', wolf: '#9a9a9a', mushroom: '#e05a4a', beetle: '#6a4a28', treant: '#6b4a2a',
  skeleton: '#e6e6d6', bat: '#6a4a8a', ghost: '#b8d8ff', spider: '#7a3a9a', lich: '#5a3a9a',
  imp: '#e05a3a', salamander: '#ff6a2a', golem: '#8a7a6a', hellhound: '#c03a2a', dragon: '#d03030',
  cultist: '#6a3aa0', shadow: '#2a2438', voideye: '#c06bff', voiddemon: '#7a2a8a', titan: '#4a2a6a',
  scarecrow: '#c08a3a', octopus: '#c0405a', mimic: '#d0a040', scorpion: '#ff6a2a', echo: '#a050ff',
  printer: '#e8e8f0', crtzombie: '#7aa86a', drone: '#ff8a2a', sqlslime: '#5aff7a', serverrack: '#3ad0ff', secbot: '#7fe0ff', aibukowski: '#ff3ad0',
  shaman: '#7aff5a', boar: '#8a5a3a', siren: '#3ad0b0', hermit: '#e06a3a', skarcher: '#d8d0b8', necro: '#7aff8a', firelem: '#ff8a2a', brute: '#e03a2a', voidmage: '#c06bff', voidworm: '#9a6ad8',
  crab: '#e0553a', stonewolf: '#9a948a', gull: '#f0f0f0', jelly: '#ff7ae6', drowned: '#5affd0', leviathan: '#2a8aff',
  goblinking: '#8ac24a', bear: '#8a5a3a', crabking: '#e0553a', ghostsailor: '#5affd0', skelking: '#e6e6d6', deathknight: '#5a8aff',
  lavalord: '#ff6a2a', obsidian: '#ff4a2a', firewall: '#3ad0ff', antivirus: '#ff4a6a', voidemp: '#c06bff', devourer: '#9a6ad8',
};

export const UPGRADES = {
  // 14/12: antes +10% por nivel a costo bajo (a las 3 h ya eran ×3 en todo). Ahora +5% y bastante más caras.
  atk:   { name: 'Fuerza',        desc: '+7% de daño por nivel',        base: 90,  growth: 1.6,  per: 0.07 },
  hp:    { name: 'Vitalidad',     desc: '+7% de vida por nivel',        base: 90,  growth: 1.6,  per: 0.07 },
  speed: { name: 'Celeridad',     desc: '+2% vel. de ataque por nivel', base: 300, growth: 1.7,  per: 0.02, max: 30 },
  gold:  { name: 'Avaricia',      desc: '+5% de oro por nivel',         base: 160, growth: 1.62, per: 0.05 },
  drop:  { name: 'Suerte',        desc: '+2% prob. de botín por nivel', base: 350, growth: 1.75, per: 0.02, max: 25 },
  xp:    { name: 'Sabiduría',     desc: '+6% de EXP por nivel',         base: 160, growth: 1.62, per: 0.06 },
  critd: { name: 'Brutalidad',    desc: '+3% de daño crítico por nivel',  base: 300, growth: 1.65, per: 0.03, max: 40 },
  bag:   { name: 'Bolso',         desc: '+1 página de inventario (28 casilleros)', base: 1500, growth: 8, per: 1, max: 2 },
};

export function upgradeCost(id, level) {
  const u = UPGRADES[id];
  return Math.floor(u.base * Math.pow(u.growth, level) * (id === 'bag' ? 1 : 0.85));   // 15/12: un 15 % más baratas (el nivel 3-5 se hacía cuesta arriba)
}

export function xpToNext(level) {
  return Math.floor(72 * Math.pow(TUNING.xpLvlG, level - 1));
}

// ---------- Élites, líderes, cofres, estados y logros (ideas tomadas de la guía de Task Bar Hero, 12/12) ----------
// Élite: un enemigo común con aura y un afijo. Más vida, más oro y a veces un cofre (poco común o mejor).
export const ELITE_CHANCE = 0.05;    // por oleada, desde la fase 2 (antes casi no se veían)
export const ELITE_AFFIXES = {
  veloz:     { name: 'Veloz',     color: '#7fe0ff', text: 'Camina y pega mucho más rápido' },
  blindado:  { name: 'Blindado',  color: '#c0c8d8', text: 'Recibe 40% menos de daño' },
  vampirico: { name: 'Vampírico', color: '#ff4a6a', text: 'Se cura con cada golpe que da' },
  explosivo: { name: 'Explosivo', color: '#ff9a2a', text: 'Al morir explota y daña al grupo' },
  escudero:  { name: 'Escudero',  color: '#ffd34a', text: 'Los enemigos cerca de él reciben 30% menos de daño' },
};
// Líder de la oleada: el último de cada fase. Más grande y más duro; suelta un cofre de líder.
export const LEADER = { hp: 5, atk: 1.4, gold: 5, xp: 4 };
// Cofres según de dónde salen: rareza mínima y color del cofre al caer
export const CHESTS = {
  normal: { name: 'Cofre', min: 0, color: '#b8864a' },
  elite:  { name: 'Cofre de élite', min: 1, color: '#7fe0ff' },
  leader: { name: 'Cofre de líder', min: 1, color: '#d8dce8' },
  boss:   { name: 'Cofre de jefe', min: 2, color: '#ffd34a' },
};
// Estados elementales (daño en el tiempo o debilidad) según el tipo del golpe
export const STATUS = {
  burn:  { name: 'Quemadura', color: '#ff8a2a', dur: 3, chance: 0.35, dot: 0.12 },   // fuego: daño por segundo
  shock: { name: 'Descarga',  color: '#7fd0ff', dur: 4, chance: 0.3, amp: 0.15 },    // rayo: recibe +15% de daño
  bleed: { name: 'Sangrado',  color: '#ff3a4a', dur: 4, chance: 1, dot: 0.1 },       // crítico físico: daño por segundo
  chill: { name: 'Escarcha',  color: '#cfeeff', dur: 2.5, chance: 0.4, slow: 0.3 },  // frío: camina y pega 30% más lento
};
// Logros: se revisan solos; dan oro (en fases de la etapa actual) o puntos de runa
export const ACHIEVEMENTS = [
  // 14/12: más logros y más difíciles (en el acto 1 ya se juntaban 10). Los primeros: unos pocos fáciles; el resto, recorrido largo.
  { id: 'k250',   name: 'Primera guardia',      text: 'Derrotá 250 monstruos',            stat: 'kills',   n: 250,    reward: { gold: 20 } },
  { id: 'k2500',  name: 'Mesa de ayuda',        text: 'Derrotá 2.500 monstruos',          stat: 'kills',   n: 2500,   reward: { runes: 2 } },
  { id: 'k25000', name: 'Atención ininterrumpida', text: 'Derrotá 25.000 monstruos',      stat: 'kills',   n: 25000,  reward: { runes: 3 } },
  { id: 'k100000', name: 'Sin descanso',        text: 'Derrotá 100.000 monstruos',        stat: 'kills',   n: 100000, reward: { runes: 5 } },
  { id: 'e1',     name: 'Cliente difícil',      text: 'Derrotá a un enemigo élite',       stat: 'elites',  n: 1,      reward: { gold: 30 } },
  { id: 'e40',    name: 'Cazaélites',           text: 'Derrotá 40 élites',                stat: 'elites',  n: 40,     reward: { gold: 100 } },
  { id: 'e100',   name: 'Casos escalados',      text: 'Derrotá 100 élites',               stat: 'elites',  n: 100,    reward: { runes: 3 } },
  { id: 'e500',   name: 'Gerente de cuentas',   text: 'Derrotá 500 élites',               stat: 'elites',  n: 500,    reward: { runes: 5 } },
  { id: 'l25',    name: 'Ronda cerrada',        text: 'Derrotá 25 líderes de oleada',     stat: 'leaders', n: 25,     reward: { gold: 80 } },
  { id: 'l150',   name: 'Fin de turno',         text: 'Derrotá 150 líderes de oleada',    stat: 'leaders', n: 150,    reward: { runes: 3 } },
  { id: 'l600',   name: 'Cierre de mes',        text: 'Derrotá 600 líderes de oleada',    stat: 'leaders', n: 600,    reward: { runes: 5 } },
  { id: 'b1',     name: 'Primer ticket cerrado', text: 'Vencé a tu primer jefe',          stat: 'bosses',  n: 1,      reward: { runes: 1 } },
  { id: 'b6',     name: 'Escalamiento',         text: 'Vencé a 6 jefes',                  stat: 'bosses',  n: 6,      reward: { runes: 2 } },
  { id: 'b12',    name: 'Mesa de dos turnos',   text: 'Vencé a 12 jefes',                 stat: 'bosses',  n: 12,     reward: { runes: 3 } },
  { id: 'b20',    name: 'Leyenda de la Mesa',   text: 'Vencé a los 24 jefes del juego',   stat: 'bosses',  n: 24,     reward: { runes: 5 } },
  { id: 'nd',     name: 'Sin bajas',            text: 'Vencé a un jefe sin que caiga nadie', stat: 'cleanBoss', n: 1,   reward: { runes: 2 } },
  { id: 'nd8',    name: 'Impecable',            text: 'Vencé a 8 jefes sin que caiga nadie', stat: 'cleanBoss', n: 8,   reward: { runes: 4 } },
  { id: 'leg10',  name: 'Brillo dorado',        text: 'Encontrá 10 objetos legendarios o mejores', stat: 'legend', n: 10, reward: { gold: 100 } },
  { id: 'imm',    name: '¡Eso es inmortal!',    text: 'Encontrá un objeto Inmortal o mejor', stat: 'immortal', n: 1,    reward: { gold: 120 } },
  { id: 'arc',    name: 'Eso no estaba en el manual', text: 'Encontrá un objeto Arcana o mejor', stat: 'arcana', n: 1,  reward: { runes: 2 } },
  { id: 'cel',    name: 'Bajado del cielo',     text: 'Encontrá un objeto Celestial o mejor', stat: 'celestial', n: 1,   reward: { runes: 4 } },
  { id: 'found250', name: 'Coleccionista',      text: 'Encontrá 250 objetos',             stat: 'found',   n: 250,    reward: { gold: 60 } },
  { id: 'found3000', name: 'Depósito lleno',    text: 'Encontrá 3.000 objetos',           stat: 'found',   n: 3000,   reward: { runes: 3 } },
  { id: 'sold400', name: 'Remate de depósito',  text: 'Vendé 400 objetos',                stat: 'sold',    n: 400,    reward: { gold: 60 } },
  { id: 'sold3000', name: 'Liquidación total',  text: 'Vendé 3.000 objetos',              stat: 'sold',    n: 3000,   reward: { runes: 2 } },
  { id: 'gear8',  name: 'Primer set',           text: 'Tené 8 casilleros de equipo ocupados', stat: 'equipped', n: 8,    reward: { gold: 60 } },
  { id: 'gear11', name: 'Equipo completo',      text: 'Tené los 11 casilleros de equipo ocupados', stat: 'equipped', n: 11, reward: { runes: 2 } },
  { id: 'st500',  name: 'Pirómano',             text: 'Aplicá 500 estados elementales',   stat: 'status',  n: 500,    reward: { gold: 60 } },
  { id: 'st5000', name: 'Alquimista',           text: 'Aplicá 5.000 estados elementales', stat: 'status',  n: 5000,   reward: { runes: 3 } },
  { id: 'pet1',   name: 'Compañía',             text: 'Conseguí una mascota',             stat: 'pets',    n: 1,      reward: { runes: 1 } },
  { id: 'pet5',   name: 'Manada',               text: 'Conseguí 5 mascotas',              stat: 'pets',    n: 5,      reward: { runes: 2 } },
  { id: 'pet10',  name: 'Zoológico de la Mesa', text: 'Conseguí las 10 mascotas',         stat: 'pets',    n: 10,     reward: { runes: 4 } },
  { id: 'full',   name: 'La Mesa completa',     text: 'Jugá con 3 héroes',                stat: 'party',   n: 3,      reward: { runes: 1 } },
  { id: 'nm',     name: 'Pesadilla',            text: 'Llegá a Pesadilla',                stat: 'diff',    n: 1,      reward: { runes: 2 } },
  { id: 'hell',   name: 'Bajada al Infierno',   text: 'Llegá a Infierno',                 stat: 'diff',    n: 2,      reward: { runes: 3 } },
  { id: 'torm',   name: 'Tormento',             text: 'Llegá a Tormento',                 stat: 'diff',    n: 3,      reward: { runes: 4 } },
  // Los temáticos (los de cada jefe cuentan victorias en cualquier dificultad)
  { id: 'bent',   name: 'Ticket podado',        text: 'Vencé al Ent Anciano',             stat: 'b_treant',     n: 1, reward: { gold: 60 } },
  { id: 'blevi',  name: 'Cola en cero',         text: 'Vencé al Leviatán',                stat: 'b_leviathan',  n: 1, reward: { runes: 1 } },
  { id: 'blich',  name: 'Backup restaurado',    text: 'Vencé al Lich',                    stat: 'b_lich',       n: 1, reward: { runes: 1 } },
  { id: 'bdrag',  name: 'Responder a todos',    text: 'Vencé al Dragón Rojo',             stat: 'b_dragon',     n: 1, reward: { runes: 1 } },
  { id: 'bbuk',   name: 'Fuera de horario',     text: 'Desconectá a BUK-0WSK1',           stat: 'b_aibukowski', n: 1, reward: { runes: 2 } },
  { id: 'btit',   name: 'Rollback',             text: 'Vencé al Titán del Caos',          stat: 'b_titan',      n: 1, reward: { runes: 2 } },
  { id: 'bbuk4',  name: 'Desenchufado',         text: 'Vencé a BUK-0WSK1 en las 4 dificultades', stat: 'b_aibukowski', n: 4, reward: { runes: 3 } },
  { id: 'ult100', name: 'Modo anime',           text: 'Lanzá 100 ultis',                  stat: 'ultis',   n: 100,    reward: { runes: 1 } },
  { id: 'ult600', name: 'Opening completo',     text: 'Lanzá 600 ultis',                  stat: 'ultis',   n: 600,    reward: { runes: 3 } },
  { id: 'ult3000', name: 'Temporada entera',    text: 'Lanzá 3.000 ultis',                stat: 'ultis',   n: 3000,   reward: { runes: 5 } },
  { id: 'dod1500', name: 'Ni me tocó',          text: 'Esquivá 1.500 golpes',             stat: 'dodges',  n: 1500,   reward: { gold: 80 } },
  { id: 'dod10000', name: 'Intocable',          text: 'Esquivá 10.000 golpes',            stat: 'dodges',  n: 10000,  reward: { runes: 3 } },
  { id: 'wipe1',  name: 'Se cayó el sistema',   text: 'Que caiga todo el grupo (pasa)',   stat: 'wipes',   n: 1,      reward: { gold: 25 } },
  { id: 'wipe25', name: 'Reinicio y sigo',      text: 'Levantate de 25 caídas del grupo', stat: 'wipes',   n: 25,     reward: { runes: 1 } },
  { id: 'wipe100', name: 'Resiliente',          text: 'Levantate de 100 caídas del grupo', stat: 'wipes',  n: 100,    reward: { runes: 2 } },
  { id: 'rich',   name: 'Aguinaldo',            text: 'Juntá 1.000.000 de oro',           stat: 'gold',    n: 1e6,    reward: { runes: 1 } },
  { id: 'rich2',  name: 'Dólar blue',           text: 'Juntá 1.000.000.000 de oro',       stat: 'gold',    n: 1e9,    reward: { runes: 3 } },
  { id: 'rich3',  name: 'Fondo de inversión',   text: 'Juntá 1.000.000.000.000 de oro',   stat: 'gold',    n: 1e12,   reward: { runes: 5 } },
  { id: 'lv25',   name: 'Junior',               text: 'Llevá un héroe al nivel 25',       stat: 'maxlvl',  n: 25,     reward: { gold: 50 } },
  { id: 'lv50',   name: 'Semi senior',          text: 'Llevá un héroe al nivel 50',       stat: 'maxlvl',  n: 50,     reward: { runes: 1 } },
  { id: 'lv75',   name: 'Senior',               text: 'Llevá un héroe al nivel 75',       stat: 'maxlvl',  n: 75,     reward: { runes: 2 } },
  { id: 'lv100',  name: 'Arquitecto',           text: 'Llevá un héroe al nivel 100',      stat: 'maxlvl',  n: 100,    reward: { runes: 4 } },
  { id: 'pas',    name: 'Especialista',         text: 'Subí una pasiva al máximo',        stat: 'passMax', n: 1,      reward: { gold: 60 } },
  { id: 'pas3',   name: 'Multiespecialista',    text: 'Subí tres pasivas al máximo',      stat: 'passMax', n: 3,      reward: { runes: 3 } },
  { id: 'skm',    name: 'Dominio total',        text: 'Subí una habilidad al máximo',     stat: 'skMax',   n: 1,      reward: { runes: 2 } },
  { id: 'skm2',   name: 'Maestro del oficio',   text: 'Subí poder y ulti de un héroe al máximo', stat: 'skMax', n: 2,   reward: { runes: 4 } },
  { id: 'up60',   name: 'Inversionista',        text: 'Sumá 60 niveles de mejoras',       stat: 'upsTotal', n: 60,    reward: { gold: 100 } },
  { id: 'up250',  name: 'Capitalista',          text: 'Sumá 250 niveles de mejoras',      stat: 'upsTotal', n: 250,   reward: { runes: 4 } },
];

// ---------- Pasivas de cada héroe (idea de la guía de Task Bar Hero) ----------
// 1 punto cada 4 niveles del héroe. 6 pasivas por clase, hasta 5 niveles cada una; la de cada escalón se abre al haber
// gastado 5 puntos más (0, 5, 10, 15, 20, 25). Reiniciarlas es gratis.
// stat: atkP / hpP (fracción), crit / dodge (puntos de %), critD (suma al multiplicador), spdP, dr, lifesteal, cast, killHeal, healP
export const PASSIVE_EVERY = 4;   // antes 4 (14/12)
export const PASSIVE_MAX = 5;
export const PASSIVE_FREE = 3;   // las 3 primeras (las básicas) se pueden subir desde el inicio; las otras 3 siguen por escalones (15, 20 y 25 puntos)
// Elemento del héroe: sale de sus engarces de Fuego / Frío / Rayo (mínimo un engarce). Sin ellos no tiene elemento.
export const ELEM_MIN = 5;
// Elemento de un monstruo: el tipo que más resiste (≥ 30 %); sirve para la defensa del héroe contra los de su mismo elemento
export function enemyElem(kind) {
  let best = null, v = 0.3;
  for (const t of ['fire', 'cold', 'light', 'chaos']) { const r = ENEMY_RES[kind]?.[t] || 0; if (r >= v) { best = t; v = r; } }
  return best;
}
export const PASSIVES = {
  knight:   [{ id: 'k1', name: 'Vitalidad', stat: 'hpP', per: 0.0192 }, { id: 'k2', name: 'Fuerza', stat: 'atkP', per: 0.0144 }, { id: 'k3', name: 'Coraza', stat: 'dr', per: 0.0096 },
             { id: 'k4', name: 'Bloqueo', stat: 'dodge', per: 0.4 }, { id: 'k5', name: 'Sed de batalla', stat: 'killHeal', per: 0.0028 }, { id: 'k6', name: 'Inquebrantable', stat: 'hpP', per: 0.0336 }],
  ranger:   [{ id: 'r1', name: 'Velocidad', stat: 'spdP', per: 0.0144 }, { id: 'r2', name: 'Puntería', stat: 'crit', per: 0.8 }, { id: 'r3', name: 'Flechas pesadas', stat: 'atkP', per: 0.0192 },
             { id: 'r4', name: 'Esquiva', stat: 'dodge', per: 0.8 }, { id: 'r5', name: 'Robo de vida', stat: 'lifesteal', per: 0.0038 }, { id: 'r6', name: 'Ráfaga', stat: 'spdP', per: 0.024 }],
  sorcerer: [{ id: 's1', name: 'Poder arcano', stat: 'atkP', per: 0.0192 }, { id: 's2', name: 'Crítico', stat: 'crit', per: 0.8 }, { id: 's3', name: 'Daño crítico', stat: 'critD', per: 0.0384 },
             { id: 's4', name: 'Lanzamiento', stat: 'cast', per: 0.024 }, { id: 's5', name: 'Escudo arcano', stat: 'hpP', per: 0.0192 }, { id: 's6', name: 'Concentración', stat: 'atkP', per: 0.0336 }],
  priest:   [{ id: 'p1', name: 'Plegaria', stat: 'healP', per: 0.0288 }, { id: 'p2', name: 'Vida', stat: 'hpP', per: 0.0192 }, { id: 'p3', name: 'Lanzamiento', stat: 'cast', per: 0.024 },
             { id: 'p4', name: 'Coraza sagrada', stat: 'dr', per: 0.0096 }, { id: 'p5', name: 'Fe', stat: 'atkP', per: 0.0192 }, { id: 'p6', name: 'Santuario', stat: 'healP', per: 0.048 }],
  hunter:   [{ id: 'h1', name: 'Crítico', stat: 'crit', per: 0.8 }, { id: 'h2', name: 'Fuerza', stat: 'atkP', per: 0.0192 }, { id: 'h3', name: 'Daño crítico', stat: 'critD', per: 0.048 },
             { id: 'h4', name: 'Esquiva', stat: 'dodge', per: 0.4 }, { id: 'h5', name: 'Recarga rápida', stat: 'spdP', per: 0.0144 }, { id: 'h6', name: 'Instinto', stat: 'atkP', per: 0.0336 }],
  chef:     [{ id: 'c1', name: 'Buen comer', stat: 'hpP', per: 0.024 }, { id: 'c2', name: 'Sartén pesada', stat: 'atkP', per: 0.0192 }, { id: 'c3', name: 'Delantal', stat: 'dr', per: 0.0096 },
             { id: 'c4', name: 'Bocado', stat: 'killHeal', per: 0.0028 }, { id: 'c5', name: 'Fuego alto', stat: 'cast', per: 0.024 }, { id: 'c6', name: 'Banquete eterno', stat: 'hpP', per: 0.0336 }],
  fisher:   [{ id: 'f1', name: 'Paciencia', stat: 'spdP', per: 0.0144 }, { id: 'f2', name: 'Caña reforzada', stat: 'atkP', per: 0.0192 }, { id: 'f3', name: 'Vida', stat: 'hpP', per: 0.0192 },
             { id: 'f4', name: 'Escurridizo', stat: 'dodge', per: 0.4 }, { id: 'f5', name: 'Carnada', stat: 'cast', per: 0.024 }, { id: 'f6', name: 'Marea alta', stat: 'atkP', per: 0.0336 }],
  dad:      [{ id: 'd1', name: 'Paciencia infinita', stat: 'hpP', per: 0.0192 }, { id: 'd2', name: 'Mate y a la pelea', stat: 'atkP', per: 0.0192 }, { id: 'd3', name: 'Escudo de pañales', stat: 'dr', per: 0.0096 },
             { id: 'd4', name: 'Reflejos de papá', stat: 'dodge', per: 0.4 }, { id: 'd5', name: 'Sueño atrasado', stat: 'lifesteal', per: 0.0036 }, { id: 'd6', name: 'Papá orgulloso', stat: 'atkP', per: 0.0336 }],
};
// Las tres de abajo son las «de poder»: rinden bastante más que las tres básicas de arriba
for (const list of Object.values(PASSIVES)) list.forEach((p, k) => { if (k >= PASSIVE_FREE) p.per = Math.round(p.per * 1.4 * 10000) / 10000; });
// nivel esperado de un héroe en una fase (medido en la simulación): si lo pasa por más de 6, gana menos EXP
export const areaLevel = (G) => Math.min(100, Math.round(G <= 50 ? G * 0.96 : G <= 100 ? 48 + (G - 50) * 0.62 : 79 + (G - 100) * 0.38));

// ---------- El Cubo ----------
// Se abre con un héroe nivel 4. Se FORJAN objetos únicos de cada héroe poniendo objetos en la grilla (más cuanto mejor es el resultado) y pagando oro.
// Cada receta tiene un % de salir bien: si falla se pierde la mitad de lo que se puso y el oro, y la próxima vez sube la chance.
export const CUBE_NAME = 'El Cubo';
export const CUBE_OPEN_LEVEL = 4;   // nivel de héroe
// Lógica de la forja: el objeto forjado es un SALTO MEDIDO sobre lo mejor que ya tenés para ese casillero (de +25 % a +90 % según la receta),
// Así nunca rompe el juego (crece junto con tu equipo) y siempre conviene frente a lo que tenés.
export const FORGE_TIERS = [   // n = objetos que hay que poner (4 → 8 = todo el bloque) · minRar = rareza mínima de cada uno · rar = rareza que se muestra (y su techo) · step = salto sobre lo mejor que tenés · goldF = oro, en fases de ingreso
  { name: 'Común',    rar: 3, n: 4, minRar: 0, chance: 0.45, g: 1,  sockets: 2, step: 1.25, goldF: 1 },   // g = desde qué fase de la campaña se puede forjar
  { name: 'Buena',    rar: 3, n: 5, minRar: 1, chance: 0.36, g: 1,  sockets: 2, step: 1.35, goldF: 1.5 },
  { name: 'Fina',     rar: 4, n: 6, minRar: 1, chance: 0.28, g: 8,  sockets: 2, step: 1.45, goldF: 2 },
  { name: 'Mayor',    rar: 4, n: 7, minRar: 2, chance: 0.20, g: 14, sockets: 3, step: 1.55, goldF: 3 },
  { name: 'Superior', rar: 5, n: 8, minRar: 2, chance: 0.12, g: 24, sockets: 3, step: 1.7,  goldF: 5 },
  { name: 'Maestra',  rar: 5, n: 8, minRar: 3, chance: 0.06, g: 36, sockets: 3, step: 1.9,  goldF: 8 },   // la última pide todo el bloque y casi nunca sale
];
export const FORGE_PITY = 0.04;   // cada fallo seguido suma 4 % a la próxima (hasta +20 %)
// [clase, casillero, nombre, engarces fijos]. El casillero define el escalón (pide 3, 4, 5, 6, 7 u 8 objetos): cabeza, pies, manos, secundaria, pecho y arma.
const SLOT_TIER = { helmet: 0, boots: 1, gloves: 2, shield: 3, armor: 4, weapon: 5 };
const FORGE_RAW = [
  ['knight', 'weapon', 'Hacha del Trueno', 'lightp atkp critd'], ['knight', 'shield', 'Tarja de Brasas', 'firep hpp'], ['knight', 'helmet', 'Yelmo del Centinela', 'physp hpp'],
  ['knight', 'armor', 'Peto del Dragón Rojo', 'firep hpp atkp'], ['knight', 'gloves', 'Guanteletes de Forja', 'physp crit'], ['knight', 'boots', 'Grebas de Hierro Negro', 'physp hpp'],
  ['ranger', 'weapon', 'Arco del Viento Gélido', 'coldp crit critd'], ['ranger', 'shield', 'Carcaj de Escarcha', 'coldp atkp'], ['ranger', 'helmet', 'Capucha del Rastreador', 'physp crit'],
  ['ranger', 'armor', 'Cota de Hojas Plateadas', 'lightp hpp crit'], ['ranger', 'gloves', 'Manoplas de Precisión', 'crit critd'], ['ranger', 'boots', 'Botas de Sigilo', 'physp cast'],
  ['sorcerer', 'weapon', 'Bastón del Fénix', 'firep atkp critd'], ['sorcerer', 'shield', 'Grimorio de Cenizas', 'firep cast'], ['sorcerer', 'helmet', 'Caperuza Estelar', 'lightp cast'],
  ['sorcerer', 'armor', 'Túnica del Eclipse', 'coldp hpp atkp'], ['sorcerer', 'gloves', 'Mitones de Chispa', 'lightp crit'], ['sorcerer', 'boots', 'Sandalias de Brasa', 'firep hpp'],
  ['priest', 'weapon', 'Báculo del Amanecer', 'lightp atkp cast'], ['priest', 'shield', 'Égida Bendecida', 'lightp hpp'], ['priest', 'helmet', 'Corona de Luz', 'lightp xpp'],
  ['priest', 'armor', 'Alba del Santuario', 'hpp lightp cast'], ['priest', 'gloves', 'Guantes de Plegaria', 'cast hpp'], ['priest', 'boots', 'Sandalias del Peregrino', 'lightp cast'],
  ['hunter', 'weapon', 'Narguile Cósmico', 'coldp crit critd'], ['hunter', 'shield', 'Hongo Mágico', 'firep critd'], ['hunter', 'helmet', 'Gorra Tie-Dye', 'physp crit'],
  ['hunter', 'armor', 'Camisa Psicodélica', 'physp hpp crit'], ['hunter', 'gloves', 'Pipa de Agua', 'crit critd'], ['hunter', 'boots', 'Vans Edición Humo', 'physp cast'],
  ['chef', 'weapon', 'Sartén del Chef Ardiente', 'firep atkp hpp'], ['chef', 'shield', 'Tapa de Olla Reforzada', 'physp hpp'], ['chef', 'helmet', 'Gorro del Maestro Cocinero', 'firep xpp'],
  ['chef', 'armor', 'Delantal de Banquete', 'hpp firep atkp'], ['chef', 'gloves', 'Guantes de Horno', 'firep crit'], ['chef', 'boots', 'Zuecos de Cocina', 'physp hpp'],
  ['fisher', 'weapon', 'Caña del Mar Profundo', 'coldp atkp critd'], ['fisher', 'shield', 'Red de Marea', 'coldp hpp'], ['fisher', 'helmet', 'Gorro de Capitán', 'coldp xpp'],
  ['fisher', 'armor', 'Chaleco del Viejo Lobo de Mar', 'hpp coldp atkp'], ['fisher', 'gloves', 'Guantes de Pesca Helada', 'coldp crit'], ['fisher', 'boots', 'Botas de Gomón', 'physp hpp'],
  ['dad', 'weapon', 'Chancleta Legendaria', 'physp atkp critd'], ['dad', 'shield', 'Cochecito Blindado', 'physp hpp'], ['dad', 'helmet', 'Gorra de Papá Ejemplar', 'physp goldp'],
  ['dad', 'armor', 'Camisa del Asado Dominguero', 'firep hpp atkp'], ['dad', 'gloves', 'Guantes de Parrilla Maestra', 'firep crit'], ['dad', 'boots', 'Ojotas Imparables', 'physp cast'],
  // joyas: sirven para cualquier héroe
  [null, 'amulet', 'Amuleto del Ticket Cerrado', 'atkp crit', 1], [null, 'ring', 'Anillo del Cable Rojo', 'firep atkp', 1], [null, 'earring', 'Pendiente de Frecuencia', 'lightp cast', 1],
  [null, 'bracelet', 'Brazalete de Hielo Seco', 'coldp hpp', 1], [null, 'amulet', 'Colgante de Guardia Nocturna', 'hpp xpp lightp', 3], [null, 'ring', 'Sello del Administrador', 'goldp xpp physp', 3],
];
export const FORGE = FORGE_RAW.map(([cls, slot, name, mods, jt], k) => ({
  id: 'f' + k, cls, slot, name, mods: mods.split(' '), tier: cls ? SLOT_TIER[slot] : jt,
  icon: cls ? CLASS_LOOT[cls][slot][0] : { amulet: 'Amuleto', ring: 'Anillo', earring: 'Pendiente', bracelet: 'Brazalete' }[slot],
}));

// ---------- Enemigos nuevos (20/12): 4 por acto, aparecen por dificultad ----------
// Normal suma el 1º de cada acto, Pesadilla el 2º, Infierno el 3º y Tormento el 4º (los anteriores quedan). Dibujos de PixelLab.
// b = comportamiento: multiplicadores de vida (hp) y ataque (atk), velocidad (walk), reducción de daño (dr) y marcas especiales.
export const FRESH = {
  bee: { act: 0, name: 'Abejorro gigante', look: '#e8b923', half: 9, scale: 0.37, res: {fire: -0.2}, b: {hp: 0.6, walk: 80} },
  darkfae: { act: 0, name: 'Hada oscura', look: '#8a4ad0', half: 14, scale: 0.48, range: 84, res: {light: -0.25, chaos: 0.3}, b: {hp: 0.75, atk: 1.1} },
  troll: { act: 0, name: 'Troll del puente', look: '#6a8a5a', half: 20, scale: 0.77, res: {phys: 0.25, fire: -0.25}, b: {hp: 1.7, walk: 24, dr: 0.2} },
  stag: { act: 0, name: 'Ciervo espectral', look: '#9fd8ff', half: 15, scale: 0.6, res: {phys: 0.5, light: -0.2}, b: {walk: 78, charge: true} },
  anglerfish: { act: 1, name: 'Pez linterna', look: '#2a6aa0', half: 15, scale: 0.49, res: {light: -0.3}, b: {hp: 0.9, atk: 1.15} },
  harpy: { act: 1, name: 'Arpía marina', look: '#3aa89a', half: 15, scale: 0.52, res: {light: -0.2}, b: {hp: 0.75, walk: 72} },
  turtle: { act: 1, name: 'Tortuga coralina', look: '#e07a6a', half: 15, scale: 0.52, res: {phys: 0.3, light: -0.3}, b: {hp: 1.3, walk: 16, dr: 0.4} },
  merfolk: { act: 1, name: 'Tritón guerrero', look: '#3a9a5a', half: 15, scale: 0.58, res: {light: -0.2, fire: 0.1}, b: {hp: 1.1, atk: 1.3} },
  zombie: { act: 2, name: 'Zombi de cripta', look: '#7a9a5a', half: 15, scale: 0.59, res: {fire: -0.3}, b: {hp: 1.25, walk: 20} },
  gargoyle: { act: 2, name: 'Gárgola', look: '#8a8a9a', half: 18, scale: 0.59, res: {phys: 0.4, light: -0.2}, b: {hp: 1.2, walk: 40, dr: 0.3} },
  banshee: { act: 2, name: 'Banshee', look: '#d8e8ff', half: 17, scale: 0.59, range: 90, res: {phys: 0.6, light: -0.2}, b: {hp: 0.8, atk: 1.1} },
  minotaur: { act: 2, name: 'Minotauro', look: '#8a5a3a', half: 27, scale: 0.77, res: {fire: 0.2}, b: {hp: 1.7, atk: 1.4, cdMul: 1.4, walk: 26} },
  magmaslime: { act: 3, name: 'Slime de magma', look: '#ff7a2a', half: 11, scale: 0.48, res: {fire: 0.6, cold: -0.4}, b: {splits: true} },
  phoenix: { act: 3, name: 'Fénix menor', look: '#ff9a3a', half: 15, scale: 0.56, res: {fire: 0.7, cold: -0.4}, b: {hp: 0.8, walk: 66, burnHero: true} },
  lavaserpent: { act: 3, name: 'Serpiente de lava', look: '#c04a1a', half: 15, scale: 0.48, res: {fire: 0.5, cold: -0.3}, b: {burrow: true, walk: 62} },
  efreet: { act: 3, name: 'Efrit', look: '#e0552a', half: 15, scale: 0.59, range: 80, res: {fire: 0.7, cold: -0.35}, b: {hp: 1.2, atk: 1.25, burnHero: true} },
  trojan: { act: 4, name: 'Caballo de Troya', look: '#b08a4a', half: 18, scale: 0.58, res: {light: -0.3}, b: {hp: 1.3, dr: 0.2, walk: 30} },
  spambot: { act: 4, name: 'Spambot', look: '#ff5acd', half: 14, scale: 0.47, range: 90, res: {light: -0.35}, b: {hp: 0.7, walk: 56} },
  glitch: { act: 4, name: 'Glitch', look: '#c04aff', half: 14, scale: 0.56, res: {light: -0.25, chaos: 0.3}, b: {blink: true} },
  mainframe: { act: 4, name: 'Mainframe', look: '#c8b890', half: 18, scale: 0.71, res: {phys: 0.3, light: -0.3}, b: {hp: 1.6, dr: 0.4, walk: 14} },
  tentacle: { act: 5, name: 'Tentáculo del vacío', look: '#8a3ad0', half: 17, scale: 0.6, res: {chaos: 0.4, light: -0.15}, b: {burrow: true, walk: 56} },
  wisp: { act: 5, name: 'Fuego fatuo cósmico', look: '#6ae0ff', half: 12, scale: 0.5, res: {chaos: 0.3, phys: 0.5}, b: {blink: true, hp: 0.7} },
  riftwalker: { act: 5, name: 'Caminante de grietas', look: '#7a2aa8', half: 17, scale: 0.66, res: {chaos: 0.4, light: -0.2}, b: {hp: 1.1, atk: 1.3, walk: 44} },
  obelisk: { act: 5, name: 'Obelisco errante', look: '#5a4a8a', half: 17, scale: 0.73, res: {phys: 0.35, chaos: 0.3}, b: {hp: 1.6, dr: 0.45, walk: 12} },
};
const FRESH_BY_ACT = {0: ['bee', 'darkfae', 'troll', 'stag'], 1: ['anglerfish', 'harpy', 'turtle', 'merfolk'], 2: ['zombie', 'gargoyle', 'banshee', 'minotaur'], 3: ['magmaslime', 'phoenix', 'lavaserpent', 'efreet'], 4: ['trojan', 'spambot', 'glitch', 'mainframe'], 5: ['tentacle', 'wisp', 'riftwalker', 'obelisk']};
ACTS.forEach((a, i) => { a.fresh = FRESH_BY_ACT[i] || []; });
for (const [k, f] of Object.entries(FRESH)) {
  ENEMY_NAMES[k] = f.name; ENEMY_LOOK[k] = f.look; ENEMY_HALF[k] = f.half; ENEMY_RES[k] = f.res;
  if (f.range) ENEMY_RANGE[k] = f.range;
}
