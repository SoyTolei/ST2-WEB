// Datos estáticos del juego: clases, rarezas, actos, mejoras.
export const GAME_TITLE = 'ST2 Title Hero';

export const W = 292;          // ancho lógico del canvas (un poco más de recorrido del mapa)
export const H = 60;           // alto lógico del canvas (franja baja, como una barra de tareas)
export const ASSET_V = 44;      // sube este número cuando cambies arte, para que el navegador no use copias viejas
export const FRONT_X = 108;    // línea de frente de los héroes (la pantalla se espeja: ellos van a la derecha)
export const SPAWN_X = W + 24;    // los enemigos aparecen fuera de la pantalla y entran caminando (lado izquierdo en pantalla)
export const SCROLL_SPEED = 22;   // velocidad del fondo cuando el grupo marcha (px/s)
export const HERO_GAP = 36;       // separación entre héroes del grupo
export const GROUND_Y = 52;    // y del suelo
export const KILLS_PER_STAGE = 28;
// Parámetros de dificultad (crecimiento por stage de la estadística de los enemigos y del equipo). Se pueden tocar para balancear.
export const TUNING = { hpG: 1.31, atkG: 1.19, goldG: 1.13, xpG: 1.09, itemG: 1.15, xpLvlG: 1.55, lvlPow: 0.12 };
export const MAX_OFFLINE_SEC = 8 * 3600;
export const INV_CAP = 40;
export const HERO_SLOTS = 3;
export const MAX_LEVEL = 100;

// spd = ataques por segundo, reach = alcance más allá de la línea de frente
// cost = oro para desbloquear (0 = inicial). aoe = fracción de daño a los enemigos vecinos.
export const CLASSES = {
  knight:   { name: 'Caballero', rank: 'S', unlock: { stage: 1, kills: 12 }, hp: 150, atk: 7,  spd: 0.9, reach: 44,  color: '#6aa9ff',
              dr: 0.25, aggro: 3, killHeal: 0.015,
              desc: 'Tanque cuerpo a cuerpo. Escudo: -25% de daño recibido, atrae a los enemigos y se cura al matar.' },
  ranger:   { name: 'Arquero', rank: 'B', unlock: { stage: 1, kills: 12 }, hp: 80,  atk: 10, spd: 1.5, reach: 120, color: '#6fd36f',
              desc: 'Arquero ágil: ataque muy rápido a distancia.' },
  sorcerer: { name: 'Hechicera', rank: 'A', unlock: { stage: 1, kills: 12 }, hp: 70,  atk: 13, spd: 0.7, reach: 100, color: '#b07bff', aoe: 0.6,
              desc: 'Magia en área: 60% de daño a los enemigos vecinos.' },
  priest:   { name: 'Sacerdotisa', rank: 'S', hp: 100, atk: 8,  spd: 0.9, reach: 90,  color: '#ffe27a', heal: true,
              desc: 'Cura al aliado más herido, da +12% de ATK al grupo y revive caídos más rápido.' },
  hunter:   { name: 'Cazador', rank: 'S', unlock: { stage: 81, gold: 45000 }, hp: 115, atk: 18, spd: 0.85, reach: 120, color: '#e07a5f', crit: 6, slow: true,
              desc: 'Ballesta y trampas: ralentiza a los enemigos y golpea fuerte con más crítico. Disponible desde Infierno.' },
  chef:     { name: 'Cocinero', rank: 'A', hp: 155, atk: 12, spd: 1.0, reach: 44, color: '#f4f1e8', unlock: { stage: 25, kills: 120 },
              dr: 0.15, aggro: 2, party: { goldP: 0.12, atkP: 0.05 },
              desc: 'Cocina para el grupo: sartenazos que aturden y un banquete que cura. Su grupo gana +12% de oro y +5% de ATK.' },
  fisher:   { name: 'Pescador', rank: 'A', hp: 115, atk: 15, spd: 1.05, reach: 110, color: '#f2c14e', unlock: { stage: 40, kills: 150 },
              party: { dropP: 0.15, atkP: 0.05 },
              desc: 'Lanza el anzuelo para ralentizar y pesca tesoros: su grupo gana +15% de botín y +5% de ATK.' },
};
export const FREE_CLASSES = ['knight', 'ranger', 'sorcerer', 'priest'];   // héroes iniciales: eliges 1 al empezar; los otros 3 están disponibles gratis para el 2º slot
export const SECOND_SLOT_STAGE = 10;  // fin del acto 1 → slot 2
export const THIRD_SLOT_STAGE = 20;   // fin del acto 2 → slot 3 (ya no viene de runas)
export const TRANSIT_SEC = 3.6;       // duración del portal que aparece al terminar un stage
// Enemigos que pegan a distancia (alcance desde su posición hacia el frente)
export const ENEMY_RANGE = {
  skeleton: 78, bat: 86, ghost: 82, cultist: 90, shadow: 84, imp: 72, voideye: 88,
  lich: 100, dragon: 110, voiddemon: 95,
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
  knight: { type: 'phys', critD: 1.5 }, ranger: { type: 'phys', critD: 1.5 }, sorcerer: { type: 'fire', critD: 1.5 },
  priest: { type: 'light', critD: 1.5 }, hunter: { type: 'phys', critD: 1.6 },
  chef: { type: 'phys', critD: 1.5 }, fisher: { type: 'cold', critD: 1.5 },
};
// Resistencia por tipo de monstruo (0.5 = recibe 50% menos; negativo = débil). Fomenta variar de clases.
export const ENEMY_RES = {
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
  dragon:    { fire: 0.9, cold: -0.25, phys: 0.1 },
  cultist:   { chaos: 0.5, light: -0.25 },
  shadow:    { phys: 0.3, chaos: 0.4, light: -0.2 },
  voideye:   { chaos: 0.45, phys: 0.2, light: -0.2 },
  voiddemon: { chaos: 0.7, fire: 0.2, light: -0.3, cold: -0.1 },
  titan:     { chaos: 0.6, phys: 0.2, cold: 0.2, light: -0.2 },
};

// ---------- Habilidades activas ----------
// kind 'cd' = por enfriamiento (s), 'count' = cada N ataques básicos. dmg en % del ATK. area: single | cleave | all | party.
export const SKILL_MAX = 10;
export const skillCost = (lvl) => Math.floor(120 * Math.pow(1.6, lvl - 1));
export const skillMult = (lvl) => 1 + 0.09 * (lvl - 1);       // +9% por nivel (como el original: 270% -> 495% en nv. 10)
export const SKILLS = {
  knight: [
    { id: 'shield_charge', name: 'Carga de escudo', kind: 'cd', cd: 9, dmg: 300, type: 'phys', area: 'single', stun: 0.14, unlock: 1,
      text: 'Embiste al enemigo del frente: 300% de daño físico y lo aturde un instante.' },
    { id: 'aegis', name: 'Campo Égida', kind: 'cd', cd: 22, area: 'party', shield: 0.25, dur: 6, unlock: 20,
      text: 'Escudo para todo el grupo: absorbe 25% de la vida máx. durante 6 s.' },
  ],
  ranger: [
    { id: 'rapid_fire', name: 'Fuego rápido', kind: 'count', n: 4, dmg: 115, hits: 3, type: 'phys', area: 'single', unlock: 1,
      text: 'Cada 4 ataques dispara 3 flechas de 115%.' },
    { id: 'arrow_rain', name: 'Lluvia de flechas', kind: 'cd', cd: 18, dmg: 130, type: 'phys', area: 'all', unlock: 20,
      text: 'Una lluvia de flechas golpea a todos los enemigos (130%).' },
  ],
  sorcerer: [
    { id: 'fireball', name: 'Bola de fuego', kind: 'cd', cd: 6, dmg: 400, type: 'fire', area: 'cleave', unlock: 1,
      text: 'Explota al impactar: 400% de daño de fuego en área.' },
    { id: 'ice_orb', name: 'Orbe de hielo', kind: 'cd', cd: 20, dmg: 250, type: 'cold', area: 'all', slow: 0.9, unlock: 20,
      text: 'Orbe gélido: 250% de frío a todos y los ralentiza un instante.' },
  ],
  priest: [
    { id: 'blessing', name: 'Bendición de poder', kind: 'cd', cd: 16, area: 'party', buff: 0.4, dur: 8, unlock: 10,
      text: 'El grupo gana +40% de ATK durante 8 s.' },
    { id: 'wrath', name: 'Ira del cielo', kind: 'cd', cd: 20, dmg: 300, type: 'light', area: 'all', unlock: 20,
      text: 'Rayos del cielo golpean a todos los enemigos (300%).' },
  ],
  hunter: [
    { id: 'frost_bolt', name: 'Virote de escarcha', kind: 'cd', cd: 5, dmg: 480, type: 'cold', area: 'single', stun: 0.12, stunKind: 'ice', unlock: 1,
      text: '480% de frío y congela al objetivo un instante.' },
    { id: 'trap', name: 'Trampa explosiva', kind: 'cd', cd: 22, dmg: 700, type: 'phys', area: 'cleave', unlock: 20,
      text: 'Coloca una trampa que explota en área (700%).' },
  ],
  chef: [
    { id: 'frying_pan', name: 'Sartenazo', kind: 'cd', cd: 8, dmg: 380, type: 'phys', area: 'single', stun: 0.12, unlock: 1,
      text: 'Un sartenazo: 380% de daño físico y aturde al objetivo un instante.' },
    { id: 'feast', name: 'Banquete', kind: 'cd', cd: 26, area: 'party', heal: 0.35, buff: 0.25, dur: 7, unlock: 20,
      text: 'Cura 35% de la vida de todo el grupo y da +25% de ATK durante 7 s.' },
  ],
  fisher: [
    { id: 'hook', name: 'Anzuelo', kind: 'cd', cd: 7, dmg: 340, type: 'phys', area: 'single', slow: 1.2, unlock: 1,
      text: 'Lanza el anzuelo: 340% de daño y ralentiza al objetivo un momento.' },
    { id: 'net', name: 'Red de pesca', kind: 'cd', cd: 20, dmg: 180, type: 'cold', area: 'all', slow: 1.6, unlock: 20,
      text: 'Una red cae sobre todos los enemigos: 180% de frío y los ralentiza.' },
  ],
};

// 10 tipos de objeto; los anillos ocupan 2 posiciones => 11 slots de equipo por héroe.
// atk/hp: multiplicador sobre la base del nivel del objeto. crit: true = puede traer crítico.
export const SLOTS = {
  weapon:   { name: 'Arma',      icon: '⚔',  atk: 1.2,  hp: 0,   crit: false },
  shield:   { name: 'Escudo',    icon: '🛡',  atk: 0,    hp: 3,   crit: false },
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
export const reqLevel = (G) => Math.max(1, Math.floor(G * 0.7));   // nivel de héroe requerido


// 10 rarezas. La probabilidad NO depende del progreso (hasta el primer jefe puede caer una Inmortal).
export const RARITIES = [
  { id: 0, name: 'Común',       color: '#b8b8b8', mult: 1.0,  weight: 60 },
  { id: 1, name: 'Poco común',  color: '#5fd35f', mult: 1.5,  weight: 25 },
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

// Campaña: 4 actos (el 4º secreto) × 10 stages × 4 dificultades = 160 stages. El stage 10 es el jefe.
export const DIFFICULTIES = ['Normal', 'Pesadilla', 'Infierno', 'Tormento'];
export const STAGES_PER_ACT = 10;
export const ACTS_PER_DIFF = 4;                       // el acto 4 es secreto: aparece al vencer al jefe del acto 3
export const STAGES_PER_DIFF = 40;
export const TOTAL_STAGES = 160;
export const SECRET_ACT_G = 30;                      // stage global (3-10 de Normal) cuyo jefe revela el acto 4
export const BOSS_STAGE = 10;
export const XP9_MULT = 2;        // los stages terminados en 9 dan más XP
export const START_STONES = 3;
export const STONE_DROP = 0.035;   // probabilidad de piedra del alma por kill
export const PETS = [
  // need = kills online de ese monstruo. Las primeras salen en Normal; al entrar a Pesadilla ya deberías tener alguna.
  { kind: 'slime',     name: 'Slimey',    need: 100,  bonus: { goldP: 0.06 },  text: '+6% oro' },
  { kind: 'goblin',    name: 'Gobbo',     need: 200,  bonus: { xpP: 0.06 },    text: '+6% EXP' },
  { kind: 'wolf',      name: 'Fenrir Jr', need: 340,  bonus: { speedP: 0.04 }, text: '+4% vel. de ataque' },
  { kind: 'skeleton',  name: 'Bonito',    need: 520,  bonus: { atkP: 0.05 },   text: '+5% ATK' },
  { kind: 'bat',       name: 'Murci',     need: 760,  bonus: { dropP: 0.06 },  text: '+6% botín' },
  { kind: 'ghost',     name: 'Boo',       need: 1100, bonus: { hpP: 0.05 },    text: '+5% vida' },
  { kind: 'imp',       name: 'Chispa',    need: 1500, bonus: { critAdd: 3 },   text: '+3% crítico' },
  { kind: 'golem',     name: 'Rocky',     need: 2000, bonus: { hpP: 0.08 },    text: '+8% vida' },
  { kind: 'hellhound', name: 'Cerbi',     need: 2800, bonus: { atkP: 0.08 },   text: '+8% ATK' },
];

// Árbol de runas: raíz + 5 brazos × 12 nodos + 5 keystones. Sin brazo Utilidad (el 3er slot se abre al fin del acto 2).
export const RUNE_UNLOCK_LEVEL = 3;
export const RUNE_ARMS = ['Oro', 'Experiencia', 'Ataque', 'Vida', 'Mixto'];
export const RUNE_DEPTH = 12;
export function genRunes() {
  const nodes = [{ id: 0, arm: -1, depth: 0, x: 0, y: 0, parent: null, cost: 0, max: 1, label: 'Inicio', fx: {} }];
  const mk = (arm, depth, fx, label, cost = 1, max = 3) => {
    const ang = -Math.PI / 2 + (arm * Math.PI * 2) / 5, r = 34 + depth * 21, side = depth % 2 ? 6 : -6;
    const id = nodes.length;
    nodes.push({
      id, arm, depth, cost, max, label, fx,
      x: Math.round(Math.cos(ang) * r - Math.sin(ang) * side),
      y: Math.round(Math.sin(ang) * r + Math.cos(ang) * side),
      parent: depth === 1 ? 0 : id - 1,
    });
  };
  const pct = (v) => Math.round(v * 100);
  for (let arm = 0; arm < 5; arm++) {
    for (let d = 1; d <= RUNE_DEPTH; d++) {
      const big = d % 4 === 0;
      switch (arm) {
        case 0: { const v = big ? 0.12 : 0.05; mk(arm, d, { goldP: v }, '+' + pct(v) + '% oro'); break; }
        case 1: { const v = big ? 0.12 : 0.05; mk(arm, d, { xpP: v }, '+' + pct(v) + '% EXP'); break; }
        case 2: { const v = big ? 0.08 : 0.03; mk(arm, d, { atkP: v }, '+' + pct(v) + '% ATK'); break; }
        case 3: { const v = big ? 0.08 : 0.03; mk(arm, d, { hpP: v }, '+' + pct(v) + '% vida'); break; }
        default: {
          const t2 = d % 5;
          if (t2 === 0) mk(arm, d, { invAdd: 3 }, '+3 bolso');
          else if (t2 === 1) mk(arm, d, { critAdd: 1.5 }, '+1,5% crítico');
          else if (t2 === 2) mk(arm, d, { dropP: 0.04 }, '+4% botín');
          else if (t2 === 3) mk(arm, d, { critAdd: 1 }, '+1% crítico');
          else mk(arm, d, { speedP: 0.02 }, '+2% vel. ataque');
        }
      }
    }
  }
  [[0, { goldP: 0.3 }, '+30% oro'], [1, { xpP: 0.3 }, '+30% EXP'], [2, { atkP: 0.25 }, '+25% ATK'], [3, { hpP: 0.25 }, '+25% vida'], [4, { dropP: 0.15, speedP: 0.06 }, '+15% botín / +6% vel.']]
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

// Cada héroe suelta piezas que se le parecen. Si el grupo es solo la sacerdotisa, no caen yelmos ni guanteletes.
export const CLASS_LOOT = {
  knight: {
    weapon: ['Espada', 'Hacha'], helmet: ['Yelmo', 'Casco'], armor: ['Peto', 'Armadura'], shield: ['Escudo'],
    gloves: ['Guanteletes'], boots: ['Grebas'], amulet: ['Colgante'], earring: ['Aro'], bracelet: ['Brazalete'], ring: ['Sello'],
  },
  ranger: {
    weapon: ['Arco'], helmet: ['Capucha'], armor: ['Cota'], shield: ['Broquel'],
    gloves: ['Manoplas'], boots: ['Botas'], amulet: ['Colgante'], earring: ['Pendiente'], bracelet: ['Muñequera'], ring: ['Anillo'],
  },
  sorcerer: {
    weapon: ['Bastón'], helmet: ['Caperuza'], armor: ['Túnica'], shield: ['Broquel'],
    gloves: ['Mitones'], boots: ['Sandalias'], amulet: ['Talismán'], earring: ['Arete'], bracelet: ['Pulsera'], ring: ['Sortija'],
  },
  priest: {
    weapon: ['Báculo'], helmet: ['Velo'], armor: ['Alba'], shield: ['Égida'],
    gloves: ['Guantes'], boots: ['Sandalias'], amulet: ['Amuleto'], earring: ['Arete'], bracelet: ['Pulsera'], ring: ['Anillo'],
  },
  hunter: {
    weapon: ['Ballesta'], helmet: ['Capucha'], armor: ['Cota'], shield: ['Broquel'],
    gloves: ['Manoplas'], boots: ['Botas'], amulet: ['Colgante'], earring: ['Pendiente'], bracelet: ['Muñequera'], ring: ['Anillo'],
  },
  chef: {
    weapon: ['Maza'], helmet: ['Casco'], armor: ['Peto'], shield: ['Tarja'],
    gloves: ['Manoplas'], boots: ['Botas'], amulet: ['Colgante'], earring: ['Aro'], bracelet: ['Muñequera'], ring: ['Sello'],
  },
  fisher: {
    weapon: ['Daga'], helmet: ['Capucha'], armor: ['Cota'], shield: ['Broquel'],
    gloves: ['Guantes'], boots: ['Botas'], amulet: ['Colgante'], earring: ['Aro'], bracelet: ['Muñequera'], ring: ['Anillo'],
  },
};

export const ACTS = [
  { name: 'Los Campos de Saint Catalina', sky: ['#16324a', '#2f6b4f'], ground: '#2b4a2e', enemies: ['slime', 'goblin', 'wolf', 'mushroom', 'beetle'], boss: 'treant', terrain: 'grass',
    zones: ['Pradera Finky', 'Bosque profundo', 'Claro sagrado'] },
  { name: 'La Mazmora Roiters', sky: ['#1b1b2f', '#3a2f55'], ground: '#34304a', enemies: ['skeleton', 'bat', 'ghost', 'spider'],  boss: 'lich',   terrain: 'dungeon',
    zones: ['La Cripta', 'Pasillos', 'Cámara del Lich'] },
  { name: 'Tierras del Fuego',     sky: ['#3a1410', '#8a3a1a'], ground: '#4a2418', enemies: ['imp', 'golem', 'hellhound', 'salamander'], boss: 'dragon', terrain: 'lava',
    zones: ['cenizas', 'ríos de lava', 'nido del dragón'] },
  { name: 'El Vacío Final', sky: ['#0a0414', '#2a1048'], ground: '#1a1030', enemies: ['cultist', 'shadow', 'voiddemon', 'voideye'], boss: 'titan', terrain: 'void', secret: true,
    zones: ['grieta', 'islas flotantes', 'núcleo del caos'] },
];

// Zona visual dentro del acto (0 inicio · 1 medio · 2 jefe) según la fase 1–10.
export const stageZone = (s) => (s <= 3 ? 0 : s <= 7 ? 1 : 2);

export const ENEMY_NAMES = {
  slime: 'Slime', goblin: 'Goblin', wolf: 'Lobo', mushroom: 'Hongo bravo', beetle: 'Escarabajo', treant: 'Ent Anciano',
  skeleton: 'Esqueleto', bat: 'Murciélago', ghost: 'Fantasma', spider: 'Araña de cripta', lich: 'Liche',
  imp: 'Diablillo', salamander: 'Salamandra', golem: 'Gólem', hellhound: 'Perro Infernal', dragon: 'Dragón Rojo',
  cultist: 'Cultista del caos', shadow: 'Caballero de las sombras', voideye: 'Ojo del vacío', voiddemon: 'Demonio del vacío', titan: 'Titán del caos',
};

export const ENEMY_LOOK = {
  slime: '#6fcf6f', goblin: '#9ccc4a', wolf: '#9a9a9a', mushroom: '#e05a4a', beetle: '#6a4a28', treant: '#6b4a2a',
  skeleton: '#e6e6d6', bat: '#6a4a8a', ghost: '#b8d8ff', spider: '#7a3a9a', lich: '#5a3a9a',
  imp: '#e05a3a', salamander: '#ff6a2a', golem: '#8a7a6a', hellhound: '#c03a2a', dragon: '#d03030',
  cultist: '#6a3aa0', shadow: '#2a2438', voideye: '#c06bff', voiddemon: '#7a2a8a', titan: '#4a2a6a',
};

export const UPGRADES = {
  atk:   { name: 'Fuerza',        desc: '+10% de daño por nivel',       base: 40,  growth: 1.55, per: 0.10 },
  hp:    { name: 'Vitalidad',     desc: '+10% de vida por nivel',       base: 40,  growth: 1.55, per: 0.10 },
  speed: { name: 'Celeridad',     desc: '+4% vel. de ataque por nivel', base: 80,  growth: 1.65, per: 0.04, max: 25 },
  gold:  { name: 'Avaricia',      desc: '+10% de oro por nivel',        base: 60,  growth: 1.55, per: 0.10 },
  drop:  { name: 'Suerte',        desc: '+5% prob. de botín por nivel', base: 100, growth: 1.7,  per: 0.05, max: 30 },
  xp:    { name: 'Sabiduría',     desc: '+10% de EXP por nivel',        base: 60,  growth: 1.55, per: 0.10 },
  cast:  { name: 'Canalización',  desc: '+4% vel. de habilidades por nivel', base: 90, growth: 1.6, per: 0.04, max: 25 },
  critd: { name: 'Brutalidad',    desc: '+5% de daño crítico por nivel',  base: 90, growth: 1.6, per: 0.05, max: 30 },
};

export function upgradeCost(id, level) {
  const u = UPGRADES[id];
  return Math.floor(u.base * Math.pow(u.growth, level));
}

export function xpToNext(level) {
  return Math.floor(72 * Math.pow(TUNING.xpLvlG, level - 1));
}
