// Motor del juego. Sin dependencias del DOM (se puede probar en Node).
import {
  W, FRONT_X, SPAWN_X, SCROLL_SPEED, HERO_GAP, KILLS_PER_STAGE, MAX_OFFLINE_SEC, MAX_LEVEL,
  TUNING, SECOND_SLOT_STAGE, THIRD_SLOT_STAGE, TRANSIT_SEC, FREE_CLASSES, CODE_CLASSES, ALL_FREE, CAMP_CODE, CLASSES, SLOTS, RARITIES, ITEM_NAMES, CLASS_LOOT, CLASS_SLOTS, ACTS, UPGRADES, ENEMY_NAMES, FRESH, ENEMY_RANGE, ENEMY_HALF, upgradeCost, xpToNext, DROP_BASE, SELL_K,
  SOCKET_COUNT, SOCKET_KINDS, MODS,
  EQUIP_KEYS, EQUIP_UNLOCK, slotUnlockLevel, keyType, reqLevel, ACTS_PER_DIFF, SECRET_ACT_G, STAGES_PER_DIFF,
  DIFFICULTIES, BOSS_STAGE, XP9_MULT, START_STONES, STONE_DROP, PETS, RUNES, RUNE_UNLOCK_LEVEL, RUNE_EVERY, RUNE_BOSS, ELITE_CHANCE, ELITE_AFFIXES, LEADER, CHESTS, STATUS, ACHIEVEMENTS, PASSIVES, PASSIVE_EVERY, PASSIVE_MAX, PASSIVE_FREE, ELEM_MIN, enemyElem, PET_OPEN_STAGE, FORGE, FORGE_TIERS, FORGE_PITY, areaLevel,
  CLASS_DMG, ENEMY_RES, SKILLS, SKILL_MAX, skillCost, skillMult, stageZone,
} from './data.js';

// Curva de los enemigos desde la fase 31 (balanceada con simulaciones del juego completo: 70-100 h para terminarlo).
// Hasta el acto 3 de Normal crecen con TUNING; después, al ritmo de los héroes (si no, cada acto es una pared).
// [vida, ataque] por fase: Normal 4-5 · Pesadilla · Infierno · Tormento.
const LATE_GROWTH = (x) => (x <= 50 ? [1.20, 1.17] : x <= 100 ? [1.19, 1.16] : x <= 150 ? [1.16, 1.148] : [1.165, 1.158]);
const LATE = [{ h: 1, a: 1 }];
for (let x = 1, h = 1, a = 1; x <= 260; x++) {
  if (x > 30) { const [rh, ra] = LATE_GROWTH(x); h *= rh / TUNING.hpG; a *= ra / TUNING.atkG; }
  LATE[x] = { h, a };
}
const SAVE_VERSION = 11;   // 11: temporada 4 (21/12/2026): reinicio total de partidas y ranking con los 24 enemigos nuevos, la fogata con clave y el rebalanceo · 10: temporada 3 (14/12/2026): reinicio total tras nivelar héroes y economía; las partidas anteriores se descartan.   // 9: acto V nuevo (La Ciudad de los Datos): 60 fases por dificultad, el Vacío pasa a ser el acto 6.
//    // 8: temporada nueva (12/12/2026): las partidas anteriores se descartan y todos empiezan de cero.   // 6: 5 actos por dificultad (antes 4). 7: runas en 4 ramas (se devuelven los puntos) y sin Canalización
export const BAG_PAGE = 28;
const fmtN = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(1) + 'K' : String(Math.round(n)));
const emptyEquip = () => Object.fromEntries(EQUIP_KEYS.map((k) => [k, null]));
const newHero = (cls, level = 1) => ({ cls, level, xp: 0, equip: emptyEquip(), skills: {} });
const newRt = () => ({ hp: 0, cd: 0, dead: false, reviveT: 0, hit: 0, atk: 0, healCd: 2, shield: 0, shieldT: 0, cds: {}, cnt: {} });
const LATE_ENEMIES = new Set(['scarecrow', 'octopus', 'mimic', 'scorpion', 'echo', 'boar', 'hermit', 'necro', 'brute', 'voidworm', 'serverrack', 'secbot']);   // enemigos que suman variedad desde Pesadilla (uno nuevo por acto ya sale en Normal)
export const globalStage = (l) => l.d * STAGES_PER_DIFF + l.a * 10 + l.s;     // 1..240 (progreso: 6 actos × 10 fases × 4 dificultades)
// «Poder» de la fase para monstruos, oro, EXP y objetos: la misma curva que con 5 actos (50 por dificultad).
// El acto V nuevo (La Ciudad de los Datos) y el Vacío se reparten el tramo final de cada dificultad.
export const powerG = (l) => l.d * 50 + (l.a < 4 ? l.a * 10 + l.s : l.a === 4 ? 40 + l.s * 0.5 : 45 + l.s * 0.5);
// fase global de progreso → poder (para requisitos guardados como fase, por ejemplo el desbloqueo de héroes)
export const powerOfStage = (G) => { const d = Math.floor((G - 1) / STAGES_PER_DIFF), r = (G - 1) % STAGES_PER_DIFF; return powerG({ d, a: Math.floor(r / 10), s: (r % 10) + 1 }); };

export function newState() {
  return {
    v: SAVE_VERSION,
    started: false,                       // false = falta elegir héroe inicial
    loc: { d: 0, a: 0, s: 1 },            // posición en la campaña
    codeOk: false,                        // la clave de la fogata (bejerman) abre a los otros cinco héroes
    cleared: 0,                           // mayor stage global superado
    farm: null,                           // portal: {d,a,s} de un stage ya superado
    bossWait: false,                      // true = perdió con el jefe y entrena en la fase 9 antes de la revancha
    bossTrain: null,                      // { lvl, t }: nivel con que perdió y segundos entrenando
    kills: 0,
    stones: START_STONES,
    gold: 0,
    nextId: 1,
    heroes: [],
    unlocked: {},
    bench: {},
    inventory: [],
    upgrades: {},
    settings: { autoSellBelow: 0, sellV: 2, fx: 'high', sound: false, soundV: 2, music: false, vol: 0.7, calm: false, nums: true },   // 14/12: sonido y música apagados de entrada; se prenden en Ajustes (o con el parlante de la portada)
    runes: {},
    runePts: 0,
    petKills: {},
    pets: {},
    petActive: [],                        // mascotas que acompañan al grupo (una por héroe): solo estas dan su bono
    totalKills: 0,
    stats: {},                            // contadores para los logros (élites, líderes, jefes, estados…)
    ach: {},                              // logros conseguidos: id -> fecha
    bestG: 1,
    finished: false,
    story: {},                            // escenas de final ya vistas: 'act:d-a', 'diff:d', 'final'
    secretSeen: false,
    lastSeen: Date.now(),
  };
}

export class Game {
  constructor(state = newState(), rng = Math.random) {
    this.s = state;
    this.rng = rng;
    this.listeners = {};
    this.time = 0;
    this.log = [];
    this._acc = null;
    this.freeze = 0;               // hit stop: congela la simulación unos instantes (lo activa el render)
    this.hitstopOn = false;
    this.buff = { atk: 0, t: 0 };  // Bendición del Priest
    this.marching = true;
    this.transit = 0;
    this.resetRuntime();
    // vida guardada (proporción de la máxima): al recargar la página no se vuelve con la vida llena
    if (Array.isArray(state.hpNow)) state.hpNow.forEach((p, i) => {
      const r = this.rt[i], m = this.heroStats(i)?.maxHp;
      if (!r || !m || !(p >= 0)) return;
      if (p <= 0) { r.dead = true; r.hp = 0; r.reviveT = 8; } else r.hp = Math.max(1, Math.min(m, p * m));
    });
  }

  hitstop(sec) { if (this.hitstopOn) this.freeze = Math.max(this.freeze, sec); }

  on(ev, fn) { (this.listeners[ev] ||= []).push(fn); return () => this.off(ev, fn); }
  off(ev, fn) { this.listeners[ev] = (this.listeners[ev] || []).filter((f) => f !== fn); }
  emit(ev, data) { (this.listeners[ev] || []).forEach((f) => f(data)); }
  say(text, color = '#ddd') {
    const m = { text, color, t: Date.now() };
    this.log.push(m);
    if (this.log.length > 60) this.log.shift();
    this.emit('log', m);
  }

  resetRuntime() {
    this.enemies = [];
    this.fx = [];
    this.rt = this.s.heroes.map(newRt);
    this.summons = [];   // aliados temporales (el Padre de Valentino de la ulti del Padre de Pedro)
    this.barrages = [];  // lluvia de chalas activa
    this.forms = {};     // Apertura 2009: héroe -> { t, cd, every, mult, lvl } (transformado en El Taladro, invulnerable)
    this.wipeTimer = 0;
    this.s.heroes.forEach((_, i) => { this.rt[i].hp = this.heroStats(i).maxHp; });
  }

  // ---------- Campaña ----------
  cur() { return this.s.farm || this.s.loc; }
  curG() { return powerG(this.cur()); }   // poder de la fase (curva de dificultad); el progreso es globalStage
  stageInfo() {
    const l = this.cur(), a = l.a, act = ACTS[a];
    const zone = stageZone(l.s);
    return { act, actIndex: act.art ?? a, actPos: a, zone, zoneName: act.zones?.[zone] || act.name };
  }
  // Mientras corren hacia el portal se sigue viendo el stage que dejan. El paisaje nuevo entra al cruzarlo.
  viewInfo() {
    const leaving = this.transit > (this.transitTotal || TRANSIT_SEC) * 0.18 && this.depart;
    const l = leaving ? this.depart : this.cur();
    const act = ACTS[l.a] || ACTS[0];
    const zone = stageZone(l.s);
    return { act, actIndex: act.art ?? l.a, actPos: l.a, zone, zoneName: act.zones?.[zone] || act.name, leaving: !!leaving };
  }
  isHolding() { const l = this.cur(); return l.s === BOSS_STAGE && !!this.s.bossWait; }   // (las piedras del alma ya no existen: el jefe sale siempre)
  locLabel(l = this.cur()) { return `Etapa ${DIFFICULTIES[l.d]} ${l.a + 1}-${l.s}`; }

  setFarm(l) {
    if (globalStage(l) > this.s.cleared) return false;
    if (l.s === BOSS_STAGE) {   // los jefes vencidos no se repiten
      this.say('Ese jefe ya lo venciste: no se repite.', '#ff5555');
      this.emit('dirty');
      return false;
    }
    if (globalStage(l) >= globalStage(this.s.loc)) { this.leaveFarm(); return true; }   // es donde ya estás: sigue la campaña
    this.s.farm = { d: l.d, a: l.a, s: l.s };
    this.s.farmLock = false;   // por defecto avanza fase por fase; se puede fijar con el candado
    this.s.kills = 0; this.enemies = [];
    this.say(`Volvés a ${this.locLabel()}: desde acá avanzás fase por fase hasta alcanzar tu campaña.`, '#4aa3ff');
    this.emit('dirty');
    return true;
  }
  toggleFarmLock() {
    if (!this.s.farm) return false;
    this.s.farmLock = !this.s.farmLock;
    this.say(this.s.farmLock ? `Fase fija: vas a farmear siempre ${this.locLabel()}.` : 'Vuelve a avanzar fase por fase.', '#4aa3ff');
    this.emit('dirty');
    return true;
  }
  leaveFarm() {
    if (!this.s.farm) return;
    this.s.farm = null; this.s.farmLock = false; this.s.kills = 0; this.enemies = [];
    this.say(`Vuelves a la campaña (${this.locLabel()}).`, '#4aa3ff');
    this.emit('dirty');
  }
  challengeBoss() { this.s.bossWait = false; this.s.bossTrain = null; this.emit('dirty'); }

  // al pasar de fase vuelven los caídos (con la Sacerdotisa viva, con toda la vida; si no, con 60%)
  reviveFallen() {
    const full = this.priestAlive();
    this.rt.forEach((r, i) => { if (r.dead) { r.dead = false; r.hp = this.heroStats(i).maxHp * (full ? 1 : 0.6); this.emit('revive', { i }); } });
    // cruzar el portal también repone un poco a los que siguen en pie (más si venían de un jefe)
    const frac = this.depart?.s === BOSS_STAGE ? 0.35 : 0.2;
    this.rt.forEach((r, i) => {
      if (r.dead || r.hp <= 0) return;
      const m = this.heroStats(i).maxHp, add = Math.min(m - r.hp, m * frac);
      if (add >= 1) { r.hp += add; this.pushNum({ k: 'num', x: this.heroX(i), y: 46, text: '+' + Math.round(add), heal: true, t: 0, life: 0.8 }); }
    });
  }

  completeStage() {
    this.leaderAt = null;
    this.enemies = this.enemies.filter((e) => !e.summon);   // los esqueletos del nigromante se deshacen con él
    this.pendingRevive = true;   // los caídos vuelven al llegar a la fase nueva (su fantasmita cruza el portal con el grupo)
    const s = this.s, l = this.cur();
    const was = { d: l.d, a: l.a, s: l.s, farm: !!s.farm };   // dónde estaba al vencer (para la escena de final)
    const before = s.cleared;
    s.cleared = Math.max(s.cleared, globalStage(l));
    if (before < SECOND_SLOT_STAGE && s.cleared >= SECOND_SLOT_STAGE) { this.say('¡Acto 2 superado! Se abrió el slot 2: suma un segundo héroe.', '#ffb02e'); this.emit('slotopen'); }
    if (s.cleared > before) PETS.forEach((p) => this.checkPet(p));   // al abrir una dificultad, las que ya tenían los kills
    if (before < THIRD_SLOT_STAGE && s.cleared >= THIRD_SLOT_STAGE) { this.say('¡Normal superado! Se abrió el slot 3: suma un tercer héroe para Pesadilla.', '#ffb02e'); this.emit('slotopen'); }
    s.bestG = Math.max(s.bestG, s.cleared);
    s.kills = 0;
    if (before < 10 && s.cleared >= 10) {
      this.say('¡El Ent cae y huele a mar... Mar del Silver os espera!', '#5ad0ff');
      this.emit('hint', { text: '<b>¡Se abrió el Acto II: Mar del Silver!</b> La Rambla de los Lobos, el Puerto Oxidado y el Filo del Acantilado. Cuidado con el Leviatán.' });
    }
    if (!s.secretSeen && s.cleared >= SECRET_ACT_G) {
      s.secretSeen = true;
      this.say('¡La IA Bukowski se apaga y un portal oscuro se abre entre los servidores... El Vacío Final os aguarda!', '#b06bff');
      this.emit('secret');
    }
    if (!s.farm) {
      this.depart = { d: l.d, a: l.a, s: l.s };
      l.s++;
      if (l.s > 10) {
        l.s = 1; l.a++;
        if (l.a >= ACTS_PER_DIFF) {
          l.a = 0; l.d++;
          if (l.d > 3) { l.d = 3; l.a = ACTS_PER_DIFF - 1; l.s = 10; s.finished = true; }
          else s.bossReplay = {};
        }
      }
      this.say(`¡Avanzas a ${this.locLabel()}!`, '#5fd35f');
      // tras el jefe el viaje es más largo: festejo, haces de luz y un adelanto del acto nuevo
      this.transitTotal = this.depart.s === BOSS_STAGE ? TRANSIT_SEC * 2.7 : TRANSIT_SEC;   // tras el jefe, el festejo dura ~4 s antes del haz de luz
      this.transit = this.transitTotal;
      this.emit('portal', { label: this.locLabel() });
    } else {
      // repasando una fase vieja: pasa a la siguiente (salteando el jefe, que no se repite) hasta alcanzar la campaña
      this.depart = { d: l.d, a: l.a, s: l.s };
      let n = { d: l.d, a: l.a, s: l.s + 1 };
      if (s.farmLock) n = { d: l.d, a: l.a, s: l.s };   // fase fija: se repite la misma
      else if (n.s >= BOSS_STAGE) { n = { d: l.d, a: l.a + 1, s: 1 }; if (n.a >= ACTS_PER_DIFF) n = { d: l.d + 1, a: 0, s: 1 }; }
      if (globalStage(n) >= globalStage(s.loc)) { s.farm = null; this.say(`¡Alcanzaste tu campaña: ${this.locLabel()}!`, '#5fd35f'); }
      else { s.farm = n; this.say(s.farmLock ? `Seguís farmeando ${this.locLabel()}.` : `¡Avanzas a ${this.locLabel()}!`, '#5fd35f'); }
      this.enemies = [];
      this.transitTotal = TRANSIT_SEC; this.transit = TRANSIT_SEC;
      this.emit('portal', { label: this.locLabel() });
    }
    // al vencer al jefe de un acto de la campaña: escena de final (una sola vez cada una)
    if (!was.farm && was.s === BOSS_STAGE) {
      const diffDone = was.a === ACTS_PER_DIFF - 1;
      const key = diffDone ? (was.d === 3 ? 'final' : `diff:${was.d}`) : `act:${was.d}-${was.a}`;
      if (!s.finished) s.gate = { d: l.d, a: l.a, fromD: was.d, fromA: was.a };   // al llegar al acto o dificultad nuevo el juego espera a que el jugador apriete «Continuar»
      const seen = (s.story ||= {});
      if (!seen[key]) { seen[key] = Date.now(); this.emit('story', { key, party: this.s.heroes.filter((h, i) => !this.rt[i]?.dead).map((h) => h.cls) }); }   // en la escena solo aparecen los que quedaron en pie
    }
    this.emit('stage');
  }

  // ---------- Bonos de cuenta (runas + mascotas) ----------
  acc() {
    if (this._acc) return this._acc;
    const a = { goldP: 0, xpP: 0, atkP: 0, hpP: 0, dropP: 0, speedP: 0, critAdd: 0, offlineP: 0 };
    for (const [id, lvl] of Object.entries(this.s.runes)) { const n = RUNES[+id]; if (n) for (const [k, v] of Object.entries(n.fx)) a[k] += v * lvl; }
    for (const p of PETS) if (this.activePets().includes(p.kind)) for (const [k, v] of Object.entries(p.bonus)) a[k] += v;
    return (this._acc = a);
  }
  invalidate() { this._acc = null; }
  // Empiezas con 1 héroe. Slot 2: fin del acto 2. Slot 3: fin de Normal.
  topLevel() { return Math.max(0, ...this.s.heroes.map((h) => h.level), ...Object.values(this.s.bench).map((h) => h.level)); }
  slot2Open() { return this.s.cleared >= SECOND_SLOT_STAGE; }
  slot3Open() { return this.s.cleared >= THIRD_SLOT_STAGE; }
  slotsMax() { return Math.min(3, 1 + (this.slot2Open() ? 1 : 0) + (this.slot3Open() ? 1 : 0)); }
  // ---------- Mascotas activas ----------
  petSlots() { return Math.max(1, this.s.heroes.length); }
  petOpen(p) { return this.s.cleared >= PET_OPEN_STAGE; }   // ya llegaste a la dificultad de esa mascota
  checkPet(p) {
    const s = this.s;
    if (s.pets[p.kind] || !this.petOpen(p) || (s.petKills[p.kind] || 0) < p.need) return;
    s.pets[p.kind] = true;
    if (this.activePets().length < this.petSlots()) s.petActive = [...this.activePets(), p.kind];   // si hay lugar, se suma sola
    this.invalidate();
    this.say(`¡Mascota desbloqueada: ${p.name}! (${p.text})`, '#ff7ae6');
    this.emit('pet', p);
  }
  activePets() { return (this.s.petActive || []).filter((k) => this.s.pets[k]).slice(0, this.petSlots()); }
  togglePet(kind) {
    const s = this.s; if (!s.pets[kind]) return false;
    const act = this.activePets();
    if (act.includes(kind)) s.petActive = act.filter((k) => k !== kind);
    else if (act.length < this.petSlots()) s.petActive = [...act, kind];
    else s.petActive = [...act.slice(1), kind];          // lleno: sale la que entró primero
    this.invalidate(); this.emit('dirty');
    return true;
  }
  act4Unlocked() { return !!this.s.secretSeen; }
  // Bolso: 28 casilleros por página; las páginas 2 y 3 se compran en Mejoras.
  invCap() { return BAG_PAGE * (1 + this.upLevel('bag')); }

  itemMods() {  // suma de engarces de todos los equipados (cuenta, para oro/xp) y por héroe
    const per = this.s.heroes.map((h) => {
      const m = Object.fromEntries(Object.keys(MODS).map((k) => [k, 0]));
      for (const it of Object.values(h.equip)) if (it) for (const sk of it.sockets || []) if (sk && sk.t in m) m[sk.t] += sk.v;
      return m;
    });
    return per;
  }
  partyBonus(k) { return this.s.heroes.reduce((a, h) => a + (CLASSES[h.cls].party?.[k] || 0), 0); }
  goldMult() { const m = this.itemMods().reduce((a, x) => a + x.goldp, 0); return (1 + this.acc().goldP + this.partyBonus('goldP') + m / 100) * this.upMult('gold'); }
  xpMult() { const m = this.itemMods().reduce((a, x) => a + x.xpp, 0); return (1 + this.acc().xpP + m / 100) * this.upMult('xp'); }
  dropMult() { return (1 + this.acc().dropP + this.partyBonus('dropP')) * this.upMult('drop'); }

  // ---------- Estadísticas ----------
  upLevel(id) { return this.s.upgrades[id] || 0; }
  upMult(id) { return 1 + this.upLevel(id) * UPGRADES[id].per; }

  heroStats(i) {
    const h = this.s.heroes[i];
    const c = CLASSES[h.cls];
    const A = this.acc();
    const mods = this.itemMods()[i];
    const lm = 1 + TUNING.lvlPow * (h.level - 1);
    const P = this.passiveTotals(h);
    let atk = c.atk * lm, hp = c.hp * lm, crit = 7 + (c.crit || 0) + A.critAdd + mods.crit + P.crit, spd = c.spd;
    for (const it of Object.values(h.equip)) {
      if (!it) continue;
      atk += it.stats.atk || 0;
      hp += it.stats.hp || 0;
      crit += it.stats.crit || 0;
    }
    atk *= (1 + A.atkP + this.partyBonus('atkP') + mods.atkp / 100 + P.atkP) * this.upMult('atk');
    hp *= (1 + A.hpP + mods.hpp / 100 + P.hpP) * this.upMult('hp');
    spd *= (1 + A.speedP + P.spdP) * this.upMult('speed');
    const maxHp = Math.round(hp);
    if (this.s.heroes.some((x, j) => j !== i && x.cls === 'priest' && this.rt[j] && !this.rt[j].dead)) atk *= 1.08;
    if (this.buff.t > 0) atk *= 1 + this.buff.atk;                       // Bendición de poder
    const duo = (this.summons || []).some((sm) => sm.owner === i && sm.t > 0);   // el otro papá está en pantalla
    if (duo) atk *= 1.25;
    if (c.bloodlust && this.rt[i]) {
      const miss = Math.min(1, Math.max(0, 1 - this.rt[i].hp / maxHp));
      atk *= 1 + 0.6 * miss;
      spd *= 1 + 0.5 * miss;
    }
    const cd = CLASS_DMG[h.cls] || { type: 'phys', critD: 1.5 };
    // Elementos: nadie nace con uno. Cada item con un engarce de Fuego / Frío / Rayo aporta el suyo y el héroe suma todos los que lleva:
    // pega con la mezcla (por ejemplo 60 % fuego + 40 % frío) y se defiende de cada uno según los puntos que junta.
    const ep = { fire: mods.firep, cold: mods.coldp, light: mods.lightp }, elems = {};
    let elem = null, ePts = 0, eTot = 0;
    for (const k of Object.keys(ep)) if (ep[k] >= ELEM_MIN) { elems[k] = ep[k]; eTot += ep[k]; if (ep[k] > ePts) { elem = k; ePts = ep[k]; } }
    const typeMult = { phys: 1 + mods.physp / 100, fire: 1 + mods.firep / 100, cold: 1 + mods.coldp / 100, light: 1 + mods.lightp / 100, chaos: 1 };
    const pierce = {}, mix = {};
    for (const k of Object.keys(elems)) { typeMult[k] += 0.5 * elems[k] / 100; pierce[k] = Math.min(0.25, elems[k] / 200); mix[k] = elems[k] / eTot; }   // maestría: +50 % extra; y le resta resistencia al monstruo
    const atkMult = elem ? Object.keys(mix).reduce((a, k) => a + mix[k] * typeMult[k], 0) : typeMult.phys;
    return {
      elem, elemPts: eTot, elems, mix: elem ? mix : null, pierce, atkMult,
      elemDef: Math.min(0.12, eTot / 300),                      // defensa: menos daño recibido de cualquier enemigo
      elemDefVs: (k) => Math.min(0.2, (elems[k] || 0) / 200),   // y más todavía contra los monstruos de ese mismo elemento
      // esquiva: sale de la velocidad (los rápidos esquivan más), con tope de 15 %
      dodge: Math.min(25, Math.max(0, (spd - 0.5) * 7) + P.dodge),
      atk, maxHp, crit: Math.min(crit, 75), spd, reach: c.reach, aoe: c.aoe || 0, kid: c.kid || 0,
      // «papá no se rinde»: cuanto menos vida le queda, más aguanta; y con el otro papá al lado reparten los golpes
      dr: Math.min(0.6, (c.dr || 0) + P.dr + Math.min(0.12, eTot / 300) + (c.grit ? c.grit * Math.min(1, Math.max(0, 1 - (this.rt[i]?.hp ?? maxHp) / maxHp)) : 0) + (duo ? 0.3 : 0)), lifesteal: (c.lifesteal || 0) + P.lifesteal,
      killHeal: (c.killHeal || 0) + P.killHeal, healP: P.healP,
      type: elem || 'phys',
      critD: cd.critD + mods.critd / 100 + (this.upMult('critd') - 1) + P.critD,
      castSpd: Math.min(1.8, 1 + mods.cast / 100 + P.cast),   // tope: la carga de poderes y ultis no pasa de ×1,8
      // multiplicador por tipo de daño (socket de tipo + FÍSICO % de inscripción)
      typeMult,
    };
  }

  // ---------- Pasivas del héroe ----------
  passiveTotals(h) {
    const t = { atkP: 0, hpP: 0, crit: 0, dodge: 0, critD: 0, spdP: 0, dr: 0, lifesteal: 0, cast: 0, killHeal: 0, healP: 0 };
    for (const p of PASSIVES[h.cls] || []) { const l = h.passives?.[p.id] || 0; if (l) t[p.stat] += p.per * l; }
    return t;
  }
  passiveSpent(h) { return Object.values(h.passives || {}).reduce((a, b) => a + b, 0); }
  passivePts(h) { return Math.floor(h.level / PASSIVE_EVERY) - this.passiveSpent(h); }
  passiveOpen(h, k) { return k < PASSIVE_FREE || this.passiveSpent(h) >= k * PASSIVE_MAX; }   // la k-ésima (0..5) se abre con 5 puntos gastados por escalón
  buyPassive(i, id) {
    const h = this.s.heroes[i], list = PASSIVES[h?.cls] || [], k = list.findIndex((p) => p.id === id);
    if (k < 0 || this.passivePts(h) < 1 || !this.passiveOpen(h, k) || (h.passives?.[id] || 0) >= PASSIVE_MAX) return false;
    h.passives ||= {}; h.passives[id] = (h.passives[id] || 0) + 1;
    this.clampHp(i); this.emit('dirty'); return true;
  }
  resetPassives(i) { const h = this.s.heroes[i]; if (!h) return; h.passives = {}; this.clampHp(i); this.emit('dirty'); }

  // ---------- Habilidades ----------
  skillList(i) { return SKILLS[this.s.heroes[i].cls] || []; }
  skillLvl(i, id) { const k = this.s.heroes[i].skills; return k?.[id] || (id === 'lluvia_chalas' && k?.frost_bolt) || 1; }   // frost_bolt: el viejo Humo helado pasó a ser Lluvia de chalas
  skillUnlocked(i, sk) { return this.s.heroes[i].level >= sk.unlock; }
  buySkill(i, id) {
    const h = this.s.heroes[i], sk = this.skillList(i).find((x) => x.id === id);
    if (!h || !sk || !this.skillUnlocked(i, sk)) return false;
    const lvl = this.skillLvl(i, id);
    if (lvl >= SKILL_MAX) return false;
    const cost = skillCost(lvl, sk.unlock >= 20);
    if (this.s.gold < cost) return false;
    this.s.gold -= cost;
    (h.skills ||= {})[id] = lvl + 1;
    this.emit('dirty');
    return true;
  }

  ackGate() { this.gateWait = false; this.s.gate = null; this.emit('dirty'); }   // el jugador apretó «Continuar»

  // Lanza una habilidad. Calcula daño por objetivo y aplica efectos; el render lee el evento 'skill'.
  castSkill(i, sk, primary) {
    const st = this.heroStats(i), lvl = this.skillLvl(i, sk.id), heroes = this.s.heroes;
    const crit = this.rng() * 100 < st.crit;
    // con objetos elementales, los poderes que hacen daño pegan con la mezcla de elementos del equipo (igual que el ataque básico); sin ellos conservan el sabor de su clase
    const mixed = !!st.mix && !!sk.dmg, stype = mixed ? st.elem : sk.type;
    const base = sk.dmg ? st.atk * (sk.dmg / 100) * skillMult(lvl) * (mixed ? st.atkMult : (st.typeMult[sk.type] || 1)) * (crit ? st.critD : 1) : 0;
    const inReach = this.enemies.filter((e) => e.hp > 0 && e.x - FRONT_X <= st.reach);
    const onScreen = this.enemies.filter((e) => e.hp > 0 && e.x - FRONT_X <= W - FRONT_X);
    let targets = [];
    if (sk.area === 'single') targets = primary ? [primary] : [];
    else if (sk.area === 'cleave') targets = primary ? this.enemies.filter((e) => e.hp > 0 && Math.abs(e.x - primary.x) < 38) : [];
    else if (sk.area === 'all') targets = sk.id === 'axe_spin' ? inReach : onScreen;
    for (const e of targets) {
      // área: el objetivo recibe todo; los demás, menos (50 % en las explosiones, 70 % en los poderes que cubren todo el frente)
      const mult = e === primary || !primary ? 1 : sk.area === 'cleave' ? 0.5 : sk.area === 'all' ? 0.7 : 1;
      if (base) for (let k = 0; k < (sk.hits || 1); k++) this.hitEnemy(e, base * mult * (0.95 + this.rng() * 0.1), crit && e === primary, stype, false, st, mixed);
      if (sk.stun) {
        // Resistencia a aturdimiento en cadena: si ya está aturdido, el nuevo golpe apenas lo prolonga
        const add = e.stun > 0.04 ? sk.stun * 0.18 : sk.stun;
        e.stun = Math.min(0.32, Math.max(e.stun || 0, add));
        e.stunKind = sk.stunKind || 'stun';
      }
      if (sk.slow) e.slow = Math.max(e.slow, sk.slow);
    }
    if (sk.shield) {
      this.rt.forEach((r, j) => { if (!r.dead) { r.shield = this.heroStats(j).maxHp * sk.shield; r.shieldT = sk.dur; } });
    }
    if (sk.heal) this.rt.forEach((r, j) => { if (!r.dead) { const m = this.heroStats(j).maxHp; r.hp = Math.min(m, r.hp + m * sk.heal); this.pushNum({ k: 'num', x: this.heroX(j), y: 46, text: '+' + Math.round(m * sk.heal), heal: true, t: 0, life: 0.8 }); } });
    if (sk.buff) this.buff = { atk: sk.buff, t: sk.dur };
    if (sk.barrage) {   // lluvia de chalas: durante sk.barrage.dur segundos, un golpe cada `every` s a un enemigo al azar
      this.barrages = (this.barrages || []).filter((b) => b.owner !== i);
      this.barrages.push({ owner: i, t: sk.barrage.dur, cd: 0.2, every: sk.barrage.every, mult: sk.barrage.mult, finale: sk.barrage.finale || 0, slow: sk.barrage.slow || 0, lvl });
    }
    if (sk.form) {   // Apertura 2009: se vuelve El Taladro un rato, invulnerable, y tira Humo helado sin parar
      this.forms[i] = { t: sk.form.dur, cd: 0.6, every: sk.form.every, mult: sk.form.mult, finale: sk.form.finale || 0, lvl, x: this.heroX(i), home: this.heroX(i), done: new Set() };
      this.barrages = (this.barrages || []).filter((b) => b.owner !== i);   // si venía tirando la Lluvia verde, se corta: no aparece su hoja gigante en plena transformación
      this.emit('formStart', { i, x: this.heroX(i), dur: sk.form.dur });
    }
    if (sk.summon) {   // llega el otro papá: pega por su cuenta durante sk.dur segundos (una invocación por héroe)
      this.summons = (this.summons || []).filter((sm) => sm.owner !== i);
      this.summons.push({ cls: sk.summon, owner: i, t: sk.dur, cd: 0.9, born: this.time, hitT: -9, mult: 0.8 });
    }
    this.rt[i].atk = 0.25;
    if (sk.unlock >= 20) { const ss = (this.s.stats ||= {}); ss.ultis = (ss.ultis || 0) + 1; }   // logro de ultis (la 2ª habilidad de cada clase)
    this.emit('skill', {
      hero: i, cls: heroes[i].cls, id: sk.id, name: sk.name, x: this.heroX(i), crit, type: stype || 'phys', ntype: sk.type || 'phys',
      targets: targets.map((e) => ({ x: e.x, boss: e.boss })), primary: primary ? { x: primary.x, boss: primary.boss } : null,
      party: this.rt.map((r, j) => this.heroX(j)),
    });
    if (crit || sk.area === 'all') this.hitstop(0.012);
    return true;
  }

  // Lluvia de chalas (El Taladro): golpes sueltos durante unos segundos
  updateBarrages(dt) {
    if (!this.barrages?.length) return;
    for (const b of this.barrages) {
      b.t -= dt; b.cd -= dt;
      if (this.rt[b.owner]?.dead || !this.s.heroes[b.owner]) b.t = 0;
      if (b.t <= 0 || b.cd > 0) continue;
      const foes = this.enemies.filter((e) => e.hp > 0 && e.x <= W);
      if (!foes.length) { b.cd = 0.2; continue; }
      b.cd = b.every;
      const st = this.heroStats(b.owner), e = foes[Math.floor(this.rng() * foes.length)];
      const crit = this.rng() * 100 < st.crit, mixed = !!st.mix, stype = mixed ? st.elem : 'phys';
      const dmg = st.atk * b.mult * skillMult(b.lvl) * (mixed ? st.atkMult : (st.typeMult.phys || 1)) * (crit ? st.critD : 1) * (0.9 + this.rng() * 0.2);
      this.hitEnemy(e, dmg, crit, stype, false, st, mixed);
      if (b.slow) e.slow = Math.max(e.slow || 0, b.slow);   // la nube los ralentiza
      this.emit('barrageHit', { owner: b.owner, x: this.heroX(b.owner), tx: e.x, crit, boss: e.boss });
    }
    for (const b of this.barrages) {   // la hoja gigante del final: cae y golpea en área a todos los que están en pantalla
      if (b.t > 0 || !b.finale || this.rt[b.owner]?.dead || !this.s.heroes[b.owner]) continue;
      const foes = this.enemies.filter((e) => e.hp > 0 && e.x <= W);
      b.finale = 0;
      if (!foes.length) continue;
      const st = this.heroStats(b.owner), crit = this.rng() * 100 < st.crit, mixed = !!st.mix, stype = mixed ? st.elem : 'phys';
      for (const e of foes) {
        const dmg = st.atk * 2.0 * skillMult(b.lvl) * (mixed ? st.atkMult : (st.typeMult.phys || 1)) * (crit ? st.critD : 1) * (0.95 + this.rng() * 0.1);
        this.hitEnemy(e, dmg, crit, stype, false, st, mixed);
      }
      const cx = foes.reduce((a, e) => a + e.x, 0) / foes.length;
      this.emit('barrageFinale', { owner: b.owner, x: this.heroX(b.owner), tx: cx, crit, targets: foes.map((e) => ({ x: e.x, boss: e.boss })) });
      this.hitstop(0.03);
    }
    this.barrages = this.barrages.filter((b) => b.t > 0 || b.finale);
  }
  // Apertura 2009: mientras dura, El Taladro tira Humo helado al enemigo más cercano
  updateForms(dt) {
    for (const k of Object.keys(this.forms)) {
      const f = this.forms[k], i = +k;
      f.t -= dt; f.cd -= dt;
      if (f.t <= 0 || this.rt[i]?.dead) {
        delete this.forms[k]; this.emit('formEnd', { i, x: this.heroX(i) });
        const foes = f.finale && !this.rt[i]?.dead ? this.enemies.filter((en) => en.hp > 0 && en.x <= W) : [];
        if (foes.length) {   // la copa gigante del final: cae sobre todos los que están en pantalla
          const st = this.heroStats(i), crit = this.rng() * 100 < st.crit, mixed = !!st.mix, stype = mixed ? st.elem : 'phys';
          for (const en of foes) this.hitEnemy(en, st.atk * f.finale * skillMult(f.lvl) * (mixed ? st.atkMult : (st.typeMult.phys || 1)) * (crit ? st.critD : 1) * (0.95 + this.rng() * 0.1), crit, stype, false, st, mixed);
          this.emit('formFinale', { i, tx: foes.reduce((a2, en) => a2 + en.x, 0) / foes.length, crit, targets: foes.map((en) => ({ x: en.x, boss: en.boss })) });
          this.hitstop(0.04);
        }
        continue;
      }
      // busca a los enemigos de pantalla de a uno (del más lejano al más cercano, de izquierda a derecha en pantalla), corre hasta ellos y les pega
      const foes = this.enemies.filter((en) => en.hp > 0 && en.x <= W).sort((a2, b2) => b2.x - a2.x);
      let tg = foes.find((en) => !f.done.has(en));
      if (!tg && foes.length) { f.done.clear(); tg = foes[0]; }   // ya pasó por todos: arranca otra vuelta
      const goal = tg ? Math.max(FRONT_X, Math.min(W - 8, tg.x - 16)) : f.home;
      const dx = goal - f.x, step = Math.min(Math.abs(dx), 260 * dt);
      f.x += Math.sign(dx) * step;
      if (!tg || Math.abs(goal - f.x) > 3 || f.cd > 0) continue;
      f.cd = 0.4; f.done.add(tg); this.rt[i].atk = 0.25;
      const st = this.heroStats(i), crit = this.rng() * 100 < st.crit, mixed = !!st.mix, stype = mixed ? st.elem : 'cold';
      const dmg = st.atk * f.mult * skillMult(f.lvl) * (mixed ? st.atkMult : (st.typeMult.cold || 1)) * (crit ? st.critD : 1) * (0.95 + this.rng() * 0.1);
      this.hitEnemy(tg, dmg, crit, stype, false, st, mixed);
      tg.stun = Math.max(tg.stun || 0, 0.85); tg.stunKind = 'ice'; tg.slow = Math.max(tg.slow || 0, 3);   // control: congela y ralentiza
      this.emit('formHit', { i, x: f.x, tx: tg.x, crit, boss: tg.boss });
    }
  }
  // Aliados invocados: golpean al enemigo de adelante cada ~0,9 s con una parte del ataque de su dueño
  updateSummons(dt) {
    if (!this.summons?.length) return;
    for (const sm of this.summons) {
      sm.t -= dt; sm.cd -= dt;
      if (sm.t <= 0 || sm.cd > 0 || this.time - sm.born < 0.9) continue;   // los primeros 0,9 s: la llegada
      const st = this.heroStats(sm.owner);
      if (!st) { sm.t = 0; continue; }
      const tg = this.enemies.filter((e) => e.hp > 0 && e.x - FRONT_X <= 60).sort((a, b) => a.x - b.x)[0];
      if (!tg) { sm.cd = 0.3; continue; }
      sm.cd = 0.9; sm.hitT = this.time;
      const crit = this.rng() * 100 < st.crit;
      const dmg = st.atk * sm.mult * (crit ? st.critD : 1) * st.atkMult * (0.9 + this.rng() * 0.2);
      this.hitEnemy(tg, dmg, crit, st.type, false, st, true);
      this.emit('summonHit', { owner: sm.owner, x: this.heroX(sm.owner) + 14, tx: tg.x, crit });
    }
    this.summons = this.summons.filter((sm) => sm.t > 0);
  }

  // Revisa cooldowns y contadores de las habilidades de un héroe
  updateSkills(i, dt, target) {
    const h = this.s.heroes[i], r = this.rt[i], st = this.heroStats(i);
    const engaged = this.enemies.some((e) => e.hp > 0 && e.x - FRONT_X <= W - FRONT_X);
    if (this.forms[i]?.t > 0) return;   // transformado (Apertura 2009): no tira otros poderes, así se ve bien lo que hace
    this.skillList(i).forEach((sk) => {
      if (!this.skillUnlocked(i, sk)) return;
      if (sk.kind === 'cd') {
        if (r.cds[sk.id] === undefined) r.cds[sk.id] = sk.cd * (0.45 + this.rng() * 0.4);   // no salen todas a la vez
        if (!engaged) return;
        r.cds[sk.id] -= dt * st.castSpd;
        if (r.cds[sk.id] > 0) return;
        const needsTarget = sk.area !== 'party';
        const tgt = target || this.enemies.find((e) => e.hp > 0 && e.x - FRONT_X <= st.reach);
        if (needsTarget && !tgt && sk.area !== 'all') return;
        if (sk.unlock >= 20) {   // la ulti no se desperdicia: espera a que valga la pena (varios enemigos, un jefe/élite con vida, o el grupo en apuros)
          r.ultWait = (r.ultWait || 0) + dt;
          if (!this.ultWorth(i, sk, r.ultWait)) { r.cds[sk.id] = 0; return; }
          r.ultWait = 0;
        }
        r.cds[sk.id] = sk.cd;
        this.castSkill(i, sk, tgt);
      }
    });
  }
  // ¿Vale la pena lanzar la ulti ahora? `waited` = segundos que lleva lista sin lanzarse (después de un rato se tira igual si hay un blanco sano)
  ultWorth(i, sk, waited) {
    const live = this.enemies.filter((e) => e.hp > 0 && e.x <= W);
    if (!live.length) return false;
    const frac = (e) => e.hp / e.maxHp;
    const big = live.some((e) => (e.boss || e.elite || e.leader) && frac(e) > 0.35);   // jefe, élite o líder con vida
    const hurt = this.rt.some((r, j) => !r.dead && r.hp / this.heroStats(j).maxHp < 0.4);
    if (sk.area === 'party' && (sk.heal || sk.shield)) return hurt || big || live.length >= 3;   // curación y escudo: cuando hace falta
    if (big || live.length >= 3) return true;
    if (live.length === 2 && live.some((e) => frac(e) > 0.5)) return true;
    if (hurt && live.some((e) => frac(e) > 0.3)) return true;
    return waited > 40 && live.some((e) => frac(e) > 0.6);   // un solo enemigo sano y ya pasó mucho: se usa igual
  }
  // Habilidades por conteo de ataques básicos (se llama al atacar)
  onBasicAttack(i, target) {
    const r = this.rt[i];
    this.skillList(i).forEach((sk) => {
      if (sk.kind !== 'count' || !this.skillUnlocked(i, sk)) return;
      r.cnt[sk.id] = (r.cnt[sk.id] || 0) + 1;
      if (r.cnt[sk.id] >= sk.n) { r.cnt[sk.id] = 0; this.castSkill(i, sk, target); }
    });
  }

  priestAlive() { return this.s.heroes.some((h, j) => h.cls === 'priest' && !this.rt[j].dead); }

  enemyStats(G, boss) {
    const g = (b) => Math.pow(b, G - 1);
    // Ajuste según cuántos héroes hay: actos 1-2 solo (90% → 78%, 62% → 50%), actos 3-5 de a dos (64% → 78%),
    // entrada a Pesadilla con 3 héroes (80% → 100% en sus primeras 10 fases); desde la fase 31, además, la curva LATE.
    const solo = G <= 10 ? 0.9 - 0.12 * (G - 1) / 9 : G <= 20 ? 0.62 - 0.12 * (G - 11) / 9
      : G <= 50 ? 0.64 + 0.14 * (G - 21) / 29 : G <= 60 ? 0.8 + 0.2 * (G - 51) / 9 : 1;
    const late = LATE[Math.max(0, Math.min(Math.round(G), LATE.length - 1))];
    // 14/12: mejoras, pasivas y runas aflojadas (eran muy fuertes), así que la curva de los enemigos se suaviza desde la fase 12:
    // sin esto el acto 4 en adelante se volvía una pared (la simulación pasaba de 48 a más de 100 horas).
    const ease = Math.max(0.2, Math.pow(0.98, Math.max(0, G - 12))), easeA = Math.max(0.3, Math.pow(0.988, Math.max(0, G - 12)));
    const soloHp = solo * late.h * ease, soloAtk = solo * late.a * easeA;
    return {
      hp: 56 * g(TUNING.hpG) * (boss ? (G <= 10 ? 12 : G <= 20 ? 11.25 : G > 40 && G <= 50 ? 12 : 20) : 1) * soloHp,
      atk: 4.4 * g(TUNING.atkG) * (boss ? (G <= 10 ? 2.35 : 2.6) : 1) * soloAtk,
      gold: 1.4 * g(TUNING.goldG) * (boss ? 6 : 1),   // 14/12: era 2 (sobraba el oro)
      xp: 6 * g(TUNING.xpG) * (boss ? 6 : 1),
    };
  }

  // ---------- Bucle ----------
  // Logros: se revisan cada un par de segundos y dan su premio una sola vez
  achValue(a) {
    const s = this.s, ss = s.stats || {};
    switch (a.stat) {
      case 'kills': return s.totalKills || 0;
      case 'pets': return Object.values(s.pets || {}).filter(Boolean).length;
      case 'party': return s.heroes.length;
      case 'diff': return Math.floor((s.cleared || 0) / STAGES_PER_DIFF);
      case 'gold': return s.gold || 0;
      case 'maxlvl': return Math.max(0, ...s.heroes.map((h) => h.level || 0));
      case 'passMax': return Math.max(0, ...s.heroes.map((h) => Object.values(h.passives || {}).filter((l) => l >= PASSIVE_MAX).length));
      case 'equipped': return Math.max(0, ...s.heroes.map((h) => Object.values(h.equip || {}).filter(Boolean).length));
      case 'upsTotal': return Object.keys(UPGRADES).reduce((a, k) => a + (k === 'bag' ? 0 : this.upLevel(k)), 0);
      case 'skMax': return Math.max(0, ...s.heroes.map((h) => Object.values(h.skills || {}).filter((l) => l >= SKILL_MAX).length));
      default: return ss[a.stat] || 0;
    }
  }
  checkAch() {
    const s = this.s;
    s.ach ||= {}; s.stats ||= {};
    for (const a of ACHIEVEMENTS) {
      if (s.ach[a.id] || this.achValue(a) < a.n) continue;
      s.ach[a.id] = Date.now();
      let prize = '';
      if (a.reward.gold) { const gl = Math.round(a.reward.gold * this.enemyStats(Math.max(1, this.curG()), false).gold * this.goldMult()); s.gold += gl; prize = `+${fmtN(gl)} oro`; }
      if (a.reward.runes) { s.runePts += a.reward.runes; this.pingRunes(); prize = `+${a.reward.runes} punto${a.reward.runes > 1 ? 's' : ''} de runa`; }
      this.say(`¡Logro: ${a.name}! ${prize}`, '#ffd34a');
      this.emit('achievement', { a, prize });
    }
  }

  update(dt) {
    const s = this.s, heroes = s.heroes;
    if (!heroes.length) return;
    this.achT = (this.achT || 0) + dt;
    if (this.achT > 2) { this.achT = 0; this.checkAch(); }
    // Compuerta de acto/dificultad: terminado el viaje por el portal, el juego se frena hasta que el jugador apriete «Continuar»
    // (antes se pasaba solo todo y no se veía la historia ni el cambio de acto). Con la pestaña oculta tampoco avanza.
    if (s.gate && this.transit <= 0) {
      if (!this.gateWait) { this.gateWait = true; this.emit('gate', { ...s.gate }); }
      return;
    }
    if (this.freeze > 0) { this.freeze -= dt; return; }     // hit stop: todo se congela un instante
    this.time += dt;
    if (this.buff.t > 0) this.buff.t -= dt;
    // (14/12) Ya no hay «entrenando»: si el jefe te gana volvés a la fase 9 como en cualquier derrota. Partidas viejas con la espera: se limpia.
    if (s.bossWait) { s.bossWait = false; s.bossTrain = null; }

    for (const f of this.fx) f.t += dt;
    this.fx = this.fx.filter((f) => f.t < f.life);

    this.updateSummons(dt);
    this.updateBarrages(dt); this.updateForms(dt);
    for (let i = 0; i < heroes.length; i++) {
      const r = this.rt[i];
      r.hit = Math.max(0, r.hit - dt);
      r.atk = Math.max(0, r.atk - dt);
      if (r.burn?.t > 0 && !r.dead) {   // quemadura del elemental de fuego
        r.burn.t -= dt; r.burn.acc = (r.burn.acc || 0) + dt;
        if (r.burn.acc >= 0.5) { r.burn.acc -= 0.5; if (!(this.forms[i]?.t > 0)) r.hp -= r.burn.dps * 0.5; if (r.hp <= 0) { r.hp = 0; r.dead = true; r.reviveT = 8; } }
      }
      if (r.shieldT > 0) { r.shieldT -= dt; if (r.shieldT <= 0) r.shield = 0; }
      // el caído se queda atrás: no revive solo, vuelve al pasar de fase (ver reviveFallen)
      // pasiva del fantasmita (muy suave): cada 6 s le da un poquito de vida (1,5%) al compañero más golpeado
      if (r.dead) {
        r.ghostT = (r.ghostT || 0) + dt;
        if (r.ghostT >= 6) {
          r.ghostT = 0;
          let to = -1, worst = 1;
          this.rt.forEach((o, j) => { if (o.dead || !this.heroStats(j)) return; const k = o.hp / this.heroStats(j).maxHp; if (k < worst) { worst = k; to = j; } });
          if (to >= 0) { const m = this.heroStats(to).maxHp; this.rt[to].hp = Math.min(m, this.rt[to].hp + m * 0.015); this.emit('ghostAid', { from: i, to }); }
        }
      } else r.ghostT = 0;
    }

    if (!this.rt.some((r) => !r.dead)) {
      this.wipeTimer += dt;
      if (this.wipeTimer > 3) this.onWipe();
      return;
    }

    if (this.transit > 0) {
      this.transit -= dt;
      if (this.transit <= 0 && this.pendingRevive) { this.pendingRevive = false; this.reviveFallen(); }
    } else if (this.pendingRevive) { this.pendingRevive = false; this.reviveFallen(); }
    else {
      this.depart = null;
      if (this.enemies.length === 0) this.spawnWave();
    }

    const alive = this.rt.map((r, i) => (r.dead ? -1 : i)).filter((i) => i >= 0);
    this.enemies.sort((a, b) => a.x - b.x);
    // El grupo marcha (el fondo se desplaza) mientras ningún enemigo esté cerca. Los enemigos suman esa velocidad para que su paso coincida con el suelo.
    this.marching = this.enemies.every((e) => e.hp <= 0 || e.x > FRONT_X + 90);
    for (let qi = 0; qi < this.enemies.length; qi++) {
      const e = this.enemies[qi];
      const range = ENEMY_RANGE[e.kind] || 0;
      const slowed = e.slow > 0;
      e.slow = Math.max(0, e.slow - dt);
      e.age = (e.age || 0) + dt;
      e.hit = Math.max(0, (e.hit || 0) - dt);
      // daño en el tiempo (cada medio segundo) y fin de los estados
      for (const k of ['burn', 'bleed']) if (e[k]?.t > 0) {
        e[k].t -= dt; e[k].acc = (e[k].acc || 0) + dt;
        if (e[k].acc >= 0.5) { e[k].acc -= 0.5; this.hitEnemy(e, e[k].dps * 0.5, false, k === 'burn' ? 'fire' : 'phys', true); }
      }
      if (e.shock > 0) e.shock -= dt;
      if (e.chill > 0) e.chill -= dt;
      const chilled = e.chill > 0 ? 1 - STATUS.chill.slow : 1;
      if (e.stun > 0) {
        e.stun -= dt;
        e.atkAnim = Math.max(0, e.atkAnim - dt);
        continue;
      }
      const slot = (e.slot ?? qi) % 3;
      // se frena con su frente a ~6 px del héroe (según su tamaño, así no se encima con el grupo); los de atrás, apenas corridos
      const half = ENEMY_HALF[e.kind] ?? 9;
      const stopX = (range ? FRONT_X + 26 : FRONT_X + 6 + half) + slot * 6;
      const dist = e.x - FRONT_X;
      const hitReach = range ? 42 : 18 + half;
      if (e.kind === 'scarecrow' && e.walk < 100 && e.x - stopX < 46) { e.walk = 150; this.emit('pounce', { x: e.x }); }   // salta de golpe
      if (e.burrow && e.x <= stopX + 1) { e.burrow = false; this.emit('emerge', { x: e.x, kind: e.kind }); }               // sale de la lava
      if (e.healT != null && (e.healT -= dt) <= 0) {   // chamán: cura 25% al compañero más golpeado
        e.healT = 4;
        const t = this.enemies.filter((o) => o !== e && o.hp > 0 && o.hp < o.maxHp).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
        if (t) { t.hp = Math.min(t.maxHp, t.hp + t.maxHp * 0.25); this.emit('enemyHeal', { from: e.x, x: t.x }); }
      }
      if (e.summonT != null && e.x < W && (e.summonT -= dt) <= 0 && e.summons < 2) {   // nigromante: levanta un esqueleto a su lado
        e.summonT = 7; e.summons++;
        const st0 = this.enemyStats(this.curG(), false), sk = this.makeEnemy('skeleton', { ...st0, hp: st0.hp * 0.5, gold: 0, xp: st0.xp * 0.3 }, false, (e.slot || 0) + 1, e.x + 12);
        sk.summon = true; this.enemies.push(sk); this.emit('summon', { x: e.x + 12 });
      }
      if (e.blink && e.age > 1.2 && e.x > stopX + 50 && e.x < W) { e.blink = false; const from = e.x; e.x = Math.max(stopX + 4, e.x - 60); this.emit('blink', { from, x: e.x }); }
      if (e.x > stopX + 0.4) {
        e.x = Math.max(stopX, e.x - (e.walk * (slowed ? 0.4 : 1) * chilled + (this.marching ? SCROLL_SPEED : 0)) * (e.x > W + 8 ? 3 : 1) * dt);
      } else if (alive.length && dist <= hitReach) {
        e.cd -= dt * (slowed ? 0.5 : 1) * chilled;
        e.atkAnim = Math.max(0, e.atkAnim - dt);
        if (e.cd <= 0) {
          e.cd = (e.boss ? 1.15 : (range ? 1.35 : 1.1)) * (e.cdMul || 1);
          e.atkAnim = 0.25;
          const weights = alive.map((k) => (CLASSES[heroes[k].cls].aggro || 1) * [1.6, 1, 0.6][this.heroOrder().indexOf(k)]);
          let roll = this.rng() * weights.reduce((a, b) => a + b, 0), target = alive[0];
          for (let k = 0; k < alive.length; k++) { roll -= weights[k]; if (roll <= 0) { target = alive[k]; break; } }
          this.emit('enemyAttack', { kind: e.kind, boss: e.boss, x: e.x, hx: this.heroX(target), hero: target, ranged: !!range });
          const hpBefore = this.rt[target]?.hp || 0;
          this.damageHero(target, e.atk * (range ? 0.85 : 1) * (e.charge ? 2 : 1), e.kind);
          if (e.charge) { e.charge = false; this.emit('charge', { x: e.x }); }
          if (e.jam && this.rt[target]) { this.rt[target].inkT = 1.5; this.emit('jam', { i: target, x: this.heroX(target) }); }
          if (e.kind === 'siren' && this.rt[target]) { this.rt[target].inkT = 2; this.emit('song', { i: target, x: this.heroX(target) }); }
          if (e.burnHero && this.rt[target] && !this.rt[target].dead) this.rt[target].burn = { t: 3, dps: e.atk * 0.15 };
          if (e.elite === 'vampirico') e.hp = Math.min(e.maxHp, e.hp + Math.max(0, hpBefore - (this.rt[target]?.hp || 0)) * 0.6);
          if (e.kind === 'octopus' && this.rt[target]) { this.rt[target].inkT = 2.5; this.emit('ink', { i: target, x: this.heroX(target) }); }   // tinta: ataca más lento un rato
        }
      } else e.atkAnim = Math.max(0, e.atkAnim - dt);
    }
    for (let i = 0; i < heroes.length; i++) {
      const r = this.rt[i];
      if (r.dead) continue;
      // Filet de merluza (Pescador): cada tanto cura un poco al compañero más herido (a sí mismo no: jugando solo no cura). Mucho menos que la Sacerdotisa.
      const mend = CLASSES[heroes[i].cls].mend;
      if (mend) {
        r.mendCd = (r.mendCd ?? mend.every) - dt;
        if (r.mendCd <= 0) {
          let best = -1, bestRatio = 0.85;
          this.rt.forEach((o, j) => { if (!o.dead && j !== i) { const ratio = o.hp / this.heroStats(j).maxHp; if (ratio < bestRatio) { bestRatio = ratio; best = j; } } });   // solo a los compañeros
          if (best < 0 && !this.rt.some((o, j) => j !== i && !o.dead) && r.hp / this.heroStats(i).maxHp < bestRatio) best = i;   // si está solo, se cura él
          if (best >= 0) {
            const m = this.heroStats(best).maxHp, amt = m * mend.pct;
            this.rt[best].hp = Math.min(m, this.rt[best].hp + amt);
            this.pushNum({ k: 'num', x: this.heroX(best), y: 46, text: '+' + Math.round(amt), heal: true, t: 0, life: 0.8 });
            this.emit('heal', { from: this.heroX(i), x: this.heroX(best) });
            r.mendCd = mend.every / this.heroStats(i).castSpd;
          } else r.mendCd = 0.5;
        }
      }
      if (CLASSES[heroes[i].cls].heal) {
        r.healCd -= dt;
        if (r.healCd <= 0) {
          let best = -1, bestRatio = 0.92;
          this.rt.forEach((o, j) => {
            if (o.dead) return;
            const ratio = o.hp / this.heroStats(j).maxHp;
            if (ratio < bestRatio) { bestRatio = ratio; best = j; }
          });
          if (best >= 0) {
            const bs = this.heroStats(best);
            const amt = Math.max(bs.maxHp * 0.09, this.heroStats(i).atk * 2) * (1 + (this.heroStats(i).healP || 0));   // antes 16% cada 3 s: te salvaba de todo
            this.rt[best].hp = Math.min(bs.maxHp, this.rt[best].hp + amt);
            this.pushNum({ k: 'num', x: this.heroX(best), y: 46, text: '+' + Math.round(amt), heal: true, t: 0, life: 0.8 });
            r.atk = 0.2;
            r.healCd = 5 / this.heroStats(i).castSpd;
            this.emit('heal', { from: this.heroX(i), x: this.heroX(best) });
          } else r.healCd = 0.5;
        }
      }
      this.updateSkills(i, dt);
      r.cd -= dt;
      if (r.inkT > 0) r.inkT -= dt;
      if (r.cd > 0) continue;
      if (this.forms[i]?.t > 0) { r.cd = 0.2; continue; }   // transformado: no tira tiros comunes, recorre el mapa
      const st = this.heroStats(i);
      // Objetivo: el de cuerpo a cuerpo le pega al más cercano; los de distancia se reparten entre los que están a tiro
      // (antes todos le pegaban al primero y con 2-3 enemigos encima parecía que los demás no recibían nada)
      const inRange = this.enemies.filter((e) => e.x - FRONT_X <= st.reach && e.hp > 0);
      if (!inRange.length) { r.cd = 0; continue; }
      let target = inRange[0];
      if (st.reach > 60 && inRange.length > 1) {
        inRange.sort((a, b) => a.x - b.x);
        const k = heroes.slice(0, i).filter((_, j) => !this.rt[j]?.dead && this.heroStats(j).reach > 60).length;   // cuántos de distancia hay antes que él
        target = inRange[(k + 1) % inRange.length];   // el primero de distancia ayuda con el segundo enemigo, el siguiente con el tercero…
      } else inRange.sort((a, b) => a.x - b.x), target = inRange[0];
      r.cd = (1 / st.spd) * (r.inkT > 0 ? 1.4 : 1) * (0.88 + this.rng() * 0.24);   // ±12 %: los que tienen la misma velocidad no pegan sincronizados (mismo promedio)
      r.atk = 0.2;
      const crit = this.rng() * 100 < st.crit;
      const dmg = st.atk * (crit ? st.critD : 1) * st.atkMult * (0.9 + this.rng() * 0.2);
      this.hitEnemy(target, dmg, crit, st.type, false, st, true);
      if (st.aoe) {
        for (const e of this.enemies) {
          if (e !== target && Math.abs(e.x - target.x) < 30 && e.hp > 0) this.hitEnemy(e, dmg * st.aoe, false, st.type);
        }
      }
      let kidTx = null;
      if (st.kid) {   // Pedro tira un juguete a otro enemigo (o al mismo si no hay otro)
        const other = inRange.find((e) => e !== target && e.hp > 0) || target;
        this.hitEnemy(other, dmg * st.kid, false, st.type);
        kidTx = other.x;
      }
      if (CLASSES[heroes[i].cls].slow) target.slow = 1.5;
      if (st.lifesteal) r.hp = Math.min(st.maxHp, r.hp + dmg * st.lifesteal);
      this.emit('attack', { hero: i, cls: heroes[i].cls, x: this.heroX(i), tx: target.x, crit, aoe: st.aoe, kid: kidTx, boss: target.boss, ranged: st.reach > 60, type: st.type });
      if (crit) this.hitstop(0.01);
      this.onBasicAttack(i, target);
    }

    const dead = this.enemies.filter((e) => e.hp <= 0);
    if (dead.length) {
      this.enemies = this.enemies.filter((e) => e.hp > 0);
      dead.forEach((e) => this.onEnemyDeath(e));
    }
  }

  onWipe() {
    const s = this.s;
    s.stats ||= {}; s.stats.wipes = (s.stats.wipes || 0) + 1;
    this.leaderAt = null;
    const wasBoss = this.enemies.some((e) => e.boss);
    this.wipeTimer = 0;
    this.transit = 0;
    this.enemies = [];
    s.kills = 0;
    const key = this.locLabel();
    this.wipes = this.wipes?.key === key ? { key, n: this.wipes.n + 1 } : { key, n: 1 };
    if (wasBoss && !s.farm) {
      // el jefe te ganó: se vuelve a la fase 9 (hay que completarla otra vez para que el jefe reaparezca)
      const name = ENEMY_NAMES[ACTS[this.cur().a].boss];
      s.loc.s = Math.max(1, BOSS_STAGE - 1); s.fellBack = globalStage(s.loc);
      this.say(`${name} te ganó. Volvés a ${this.locLabel()}.`, '#ff5555');
      this.emit('hint', { text: `<b>${name} te ganó.</b> Volvés a la fase 9: subí de nivel, equipate y volvé a por él.` + (this.wipeTip() ? '<br>' + this.wipeTip() : '') });
    } else {
      // primera caída en una fase: se reinicia esa fase (con la EXP y el botín que ya juntaste). Si cae dos veces seguidas
      // en la misma, retrocede UNA fase para farmear algo más fácil; si vuelve a caer en la que retrocedió, se queda ahí.
      const here = globalStage(s.loc);
      if (!s.farm && s.loc.s > 1 && this.wipes.n >= 2 && s.fellBack !== here) { s.loc.s--; s.fellBack = globalStage(s.loc); this.say('Tu grupo cayó dos veces. Retrocedés a ' + this.locLabel() + '.', '#ff5555'); }
      else this.say('Tu grupo fue derrotado. Reintentás ' + this.locLabel() + '.', '#ff5555');
      if (this.wipes.n >= 2 && this.wipeTip()) this.emit('hint', { text: `<b>Otra vez derrotado en ${key}.</b> ` + this.wipeTip() });
    }
    this.rt.forEach((r, i) => { r.dead = false; r.hp = this.heroStats(i).maxHp; });
    this.emit('wipe');
    this.emit('dirty');
  }

  // Qué conviene hacer cuando el grupo muere seguido: equiparse, comprar mejoras o subir nivel.
  wipeTip() {
    const s = this.s;
    const better = s.inventory.some((it) => s.heroes.some((h, i) => {
      if (!this.canEquip(it, i)) return false;
      return this.itemGain(it, i) > 0.002;
    }));
    if (better) return 'Tenés objetos mejores en el bolso: abrí <b>Héroe</b> y equipalos.';
    const cheap = ['atk', 'hp'].map((id) => upgradeCost(id, this.upLevel(id))).some((c) => s.gold >= c);
    if (cheap) return 'Te alcanza el oro para <b>Fuerza</b> o <b>Vitalidad</b> en <b>Mejoras</b>.';
    return '';
  }

  heroX(i) {
    const fm = this.forms[i];
    if (fm && fm.t > 0 && fm.x != null) return fm.x;   // Apertura 2009: recorre el mapa buscando enemigos
    const order = this.heroOrder();
    const idx = order.indexOf(i);
    let x = FRONT_X;
    for (let k = 0; k < idx; k++) x -= this.s.heroes[order[k]].cls === 'chef' ? HERO_GAP - 8 : HERO_GAP;
    return x;
  }
  heroOrder() { return this.s.heroes.map((h, i) => i); }   // índice 0 = frente (se reordena con las flechas)

  moveHero(i, dir) {
    const j = i + dir, s = this.s;
    if (j < 0 || j >= s.heroes.length) return false;
    [s.heroes[i], s.heroes[j]] = [s.heroes[j], s.heroes[i]];
    [this.rt[i], this.rt[j]] = [this.rt[j], this.rt[i]];
    this.emit('dirty');
    return true;
  }

  spawnWave() {
    const s = this.s, l = this.cur(), G = this.curG();
    const { act } = this.stageInfo();
    if (l.s === BOSS_STAGE && !this.isHolding()) {
      this.enemies.push(this.makeEnemy(act.boss, this.enemyStats(G, true), true, 0, SPAWN_X + 30));
      this.freeze = 3.2;
      this.say(`¡Aparece ${ENEMY_NAMES[act.boss]}!`, '#ffb02e');
      this.emit('boss', { kind: act.boss, name: ENEMY_NAMES[act.boss] });
      return;
    }
    const hold = l.s === BOSS_STAGE;               // sin piedra: farmea stats del stage 9
    const r = this.rng();
    let n = G <= 2 ? (r < 0.6 ? 1 : 2) : (r < 0.2 ? 1 : r < 0.6 ? 2 : 3);
    n = hold ? Math.min(n, 2) : Math.min(n, Math.max(1, KILLS_PER_STAGE - s.kills));
    const st = this.enemyStats(hold ? G - 1 : G, false);
    let x = SPAWN_X, eliteDone = false;
    for (let i = 0; i < n; i++) {
      const base = l.d === 0 ? act.enemies.filter((k) => !LATE_ENEMIES.has(k)) : act.enemies;   // los nuevos aparecen desde Pesadilla
      const pool = base.concat((act.fresh || []).slice(0, l.d + 1));   // y cada dificultad suma uno más de los enemigos nuevos del acto
      const kind = pool[Math.floor(this.rng() * pool.length)];   // cada uno de un tipo al azar (mezcla)
      // el último de la fase es el líder de la oleada; además, de vez en cuando, uno sale élite.
      // 14/12: cada acto tiene su propio líder (coronado) y su élite, con dibujo propio (antes eran un común agrandado).
      const last = !hold && i === n - 1 && s.kills + n >= KILLS_PER_STAGE && this.leaderAt !== G;
      const isElite = !last && G >= 2 && !eliteDone && this.rng() < ELITE_CHANCE;
      const e = this.makeEnemy(last && act.leader ? act.leader : isElite && act.elite ? act.elite : kind, st, false, i, x);
      e.hold = hold;
      if (last) { this.leaderAt = G; this.makeLeader(e); this.emit('leader', { x: e.x }); }
      else if (isElite) { eliteDone = true; this.makeElite(e); }
      this.enemies.push(e);
      x += 30 + Math.floor(this.rng() * 26);                                  // se separan: no vienen pegados
    }
  }

  makeEnemy(kind, st, boss, slot, x) {
    const e = { kind, boss, slot, x, hp: st.hp, maxHp: st.hp, atk: st.atk, gold: st.gold, xp: st.xp, cd: 0.4, walk: boss ? 28 : 38, hit: 0, atkAnim: 0, swing: 0, swingWho: -1, swingDmg: 0, slow: 0, stun: 0, stunKind: null, hold: false, age: 0 };
    // los nuevos de cada acto, con algo propio
    if (kind === 'scarecrow') { e.walk = 6; e.hp = e.maxHp = st.hp * 1.1; }          // quieto como un espantapájaros: llega solo con el avance y salta encima
    if (kind === 'mimic') { e.gold = st.gold * 3; e.hp = e.maxHp = st.hp * 1.3; e.walk = 30; }   // parece un cofre: más duro y deja mucho oro
    if (kind === 'scorpion') { e.walk = 70; e.burrow = true; }                        // va enterrado en la lava y sale al lado del grupo
    if (kind === 'echo') { e.atk = st.atk * 1.15; e.hp = e.maxHp = st.hp * 0.85; }    // copia oscura: pega más, aguanta menos
    // los diez nuevos (12/12), cada uno con algo propio
    if (kind === 'shaman') { e.hp = e.maxHp = st.hp * 0.8; e.healT = 3; }            // chamán: cura al compañero más golpeado
    if (kind === 'boar') { e.walk = 72; e.charge = true; }                             // jabalí: llega corriendo y el primer golpe es doble
    if (kind === 'siren') { e.hp = e.maxHp = st.hp * 0.85; }                           // sirena: su canto hace pegar más lento
    if (kind === 'hermit') { e.walk = 20; e.dr = 0.35; e.hp = e.maxHp = st.hp * 1.2; } // ermitaño: caparazón (recibe menos daño)
    if (kind === 'skarcher') { e.atk = st.atk * 1.1; e.hp = e.maxHp = st.hp * 0.8; }   // arquero: pega de lejos
    if (kind === 'necro') { e.summonT = 4; e.summons = 0; }                            // nigromante: levanta esqueletos
    if (kind === 'firelem') { e.burnHero = true; }                                     // elemental: quema al que golpea
    if (kind === 'brute') { e.hp = e.maxHp = st.hp * 1.8; e.atk = st.atk * 1.5; e.cdMul = 1.4; e.walk = 26; }   // bruto: lento y pega fuerte
    if (kind === 'voidmage') { e.blink = true; }                                       // mago: se teletransporta hacia el grupo
    if (kind === 'voidworm') { e.walk = 60; e.burrow = true; }                         // gusano: viaja bajo tierra
    // La Ciudad de los Datos (acto V)
    if (kind === 'printer') { e.jam = true; e.hp = e.maxHp = st.hp * 0.85; }           // impresora: el papel atascado hace pegar más lento
    if (kind === 'crtzombie') { e.walk = 30; e.hp = e.maxHp = st.hp * 1.1; }          // monitor zombi: lento y aguantador
    if (kind === 'drone') { e.walk = 64; e.hp = e.maxHp = st.hp * 0.7; }               // dron: rápido y frágil
    if (kind === 'sqlslime') { e.splits = true; }                                       // inyección SQL: al morir se divide en dos
    if (kind === 'serverrack') { e.walk = 22; e.dr = 0.35; e.hp = e.maxHp = st.hp * 1.4; }   // rack: blindado
    if (kind === 'secbot') { e.atk = st.atk * 1.2; }                                    // bot de seguridad: láser de lejos
    const fb = FRESH[kind]?.b;   // los 24 nuevos: cada uno con lo suyo
    if (fb) {
      if (fb.hp) e.hp = e.maxHp = st.hp * fb.hp;
      if (fb.atk) e.atk = st.atk * fb.atk;
      if (fb.walk) e.walk = fb.walk;
      if (fb.dr) e.dr = fb.dr;
      for (const f of ['charge', 'burrow', 'blink', 'splits', 'burnHero', 'jam', 'cdMul']) if (fb[f]) e[f] = fb[f];
    }
    return e;
  }

  makeElite(e) {
    const keys = Object.keys(ELITE_AFFIXES), af = keys[Math.floor(this.rng() * keys.length)];
    e.elite = af;
    e.hp = e.maxHp = e.maxHp * 3; e.atk *= 1.25; e.gold *= 3; e.xp *= 2.5;
    if (af === 'veloz') { e.walk *= 1.7; e.cdMul = 0.65; }
    if (af === 'blindado') e.dr = 0.4;
  }
  makeLeader(e) {
    e.leader = true;
    e.hp = e.maxHp = e.maxHp * LEADER.hp; e.atk *= LEADER.atk; e.gold *= LEADER.gold; e.xp *= LEADER.xp; e.walk *= 0.85;
  }

  // Textos flotantes: se limita la cantidad para que no se amontonen (siempre se muestran críticos, curas y oro)
  pushNum(o) {
    const n = this.fx.reduce((a, f) => a + (f.k === 'num' ? 1 : 0), 0);
    if (!o.crit && !o.heal && !o.hero && n >= 2) return;
    if (n >= 4 && !o.hero) return;
    o.id = (this._nid = (this._nid || 0) + 1);
    this.fx.push(o);
  }

  // Aplica daño con la resistencia del monstruo al tipo (fuego, frío, rayo, caos, físico)
  hitEnemy(e, dmg, crit, type = 'phys', dot = false, hs = null, mixed = false) {
    const R = ENEMY_RES[e.kind] || {};
    let res = R[type] || 0;
    if (hs?.elem) {   // elementos del héroe: le restan resistencia al monstruo; en el ataque básico la resistencia es la mezcla de sus elementos
      const eff = (k) => { const r = R[k] || 0; return r > 0 ? Math.max(0, r - (hs.pierce[k] || 0)) : r; };
      res = mixed && hs.mix ? Object.keys(hs.mix).reduce((a, k) => a + hs.mix[k] * eff(k), 0) : eff(type);
    }
    dmg *= 1 - res;
    if (e.dr) dmg *= 1 - e.dr;                                                    // élite blindado
    if (this.enemies.some((o) => o !== e && o.elite === 'escudero' && o.hp > 0 && Math.abs(o.x - e.x) < 40)) dmg *= 0.7;   // lo cubre un escudero
    if (e.shock > 0) dmg *= 1 + STATUS.shock.amp;
    if (!dot) this.applyStatus(e, dmg, crit, type);
    e.hp -= dmg;
    e.hit = 0.06;
    this.emit('hitEnemy', { x: e.x, kind: e.kind, boss: e.boss, crit, type, dmg });
    this.pushNum({ k: 'num', x: e.x + (this.rng() * 10 - 5), y: 52 - this.rng() * 8, text: String(Math.max(1, Math.round(dmg))), crit, type, resisted: res >= 0.4, weak: res <= -0.15, t: 0, life: 0.55 });
  }

  // Estados elementales: quemadura (fuego), descarga (rayo), sangrado (crítico físico) y escarcha (frío)
  applyStatus(e, dmg, crit, type) {
    const st = type === 'fire' ? 'burn' : type === 'light' ? 'shock' : type === 'cold' ? 'chill' : type === 'phys' && crit ? 'bleed' : null;
    if (!st || this.rng() >= STATUS[st].chance) return;
    const S = STATUS[st];
    if (st === 'burn' || st === 'bleed') e[st] = { t: S.dur, dps: Math.max(e[st]?.t > 0 ? e[st].dps : 0, dmg * S.dot) };
    else e[st] = S.dur;
    const ss = this.s.stats; ss.status = (ss.status || 0) + 1;
    this.emit('status', { x: e.x, st, boss: e.boss });
  }

  damageHero(i, dmg, kind) {
    const r = this.rt[i];
    if (this.forms[i]?.t > 0) return;   // Apertura 2009: invulnerable
    const hs = this.heroStats(i);
    const ev = hs?.dodge || 0;
    if (ev > 0 && this.rng() * 100 < ev) { const ss = (this.s.stats ||= {}); ss.dodges = (ss.dodges || 0) + 1; this.emit('dodgeHero', { i, x: this.heroX(i) }); return; }
    dmg *= 1 - (hs?.dr || 0);   // escudo de clase + pasivas + elemento
    const ek = kind && hs?.elem ? enemyElem(kind) : null;
    if (ek) dmg *= 1 - hs.elemDefVs(ek);   // enemigo de un elemento que el héroe también lleva
    if (r.shield > 0) { const ab = Math.min(r.shield, dmg); r.shield -= ab; dmg -= ab; if (dmg <= 0) { r.hit = 0.05; return; } }   // Égida
    r.hp -= dmg;
    r.hit = 0.15;
    this.emit('hitHero', { i, x: this.heroX(i), dmg });
    this.pushNum({ k: 'num', x: this.heroX(i), y: 46, text: String(Math.round(dmg)), hero: true, t: 0, life: 0.6 });
    if (r.hp <= 0) { r.hp = 0; r.dead = true; r.reviveT = 8; }
  }

  onEnemyDeath(e) {
    const s = this.s, l = this.cur();
    if (e.summon) { this.emit('kill', { x: e.x, kind: e.kind, boss: false, gold: 0, bestRarity: -1 }); return; }   // invocado: no suma
    if (e.splits && !e.hold) {   // inyección SQL: se parte en dos copias chicas (no suman kills ni botín)
      const st0 = this.enemyStats(this.curG(), false);
      for (let k = 0; k < 2; k++) { const m = this.makeEnemy('sqlslime', { ...st0, hp: st0.hp * 0.3, atk: st0.atk * 0.5, gold: 0, xp: st0.xp * 0.2 }, false, (e.slot || 0) + k, e.x + 6 + k * 10); m.summon = true; m.mini = true; this.enemies.push(m); }
      this.emit('split', { x: e.x });
    }
    const gold = Math.max(1, Math.round(e.gold * this.goldMult()));
    s.gold += gold;
    s.totalKills++;
    this.pushNum({ k: 'num', x: e.x, y: 40, text: '+' + gold, gold: true, t: 0, life: 0.9 });
    const behind = this.s.farm ? Math.max(0, this.s.cleared - globalStage(l)) : 0;
    const farmCut = this.s.farm ? Math.max(0.1, 1 / (1 + behind * 0.15)) : 1;
    const xp = e.xp * this.xpMult() * (l.s === 9 || e.hold ? XP9_MULT : 1) * farmCut;
    this.giveXp(xp);
    this.rt.forEach((r, i) => {
      const kh = this.heroStats(i)?.killHeal;
      if (kh && !r.dead) { const m = this.heroStats(i).maxHp; r.hp = Math.min(m, r.hp + m * kh); }
    });
    this.say(`Has matado a ${ENEMY_NAMES[e.kind] || e.kind}! +${fmtN(gold)} oro, +${fmtN(xp)} EXP.`, '#ffffff');

    // Mascotas: solo cuentan kills online
    if (!e.boss && PETS.some((p) => p.kind === e.kind)) {
      s.petKills[e.kind] = (s.petKills[e.kind] || 0) + 1;
      const pet = PETS.find((p) => p.kind === e.kind);
      this.checkPet(pet);
    }
    // Piedra del alma

    const ss = s.stats;
    if (e.elite) ss.elites = (ss.elites || 0) + 1;
    if (e.leader) ss.leaders = (ss.leaders || 0) + 1;
    if (e.boss) { ss.bosses = (ss.bosses || 0) + 1; ss['b_' + e.kind] = (ss['b_' + e.kind] || 0) + 1; if (this.rt.every((r) => !r.dead)) ss.cleanBoss = (ss.cleanBoss || 0) + 1; }
    if (e.elite === 'explosivo') {   // explota: daña a los héroes de adelante
      this.emit('eliteBoom', { x: e.x });
      this.heroOrder().slice(0, 2).forEach((i) => { if (!this.rt[i].dead) this.damageHero(i, e.atk * 1.6); });
    }
    // Botín: cofre común de los monstruos; élites y líderes dejan uno asegurado (poco común o mejor); el jefe, dos (raro o mejor)
    const dropChance = Math.min(0.9, DROP_BASE * this.dropMult());
    const chest = e.boss ? 'boss' : e.leader ? 'leader' : e.elite ? 'elite' : 'normal';
    // el líder deja siempre su cofre; el élite, la mitad de las veces (si no, como cualquier monstruo)
    const sure = (e.leader && this.rng() < 0.45) || (e.elite && this.rng() < 0.35);   // 14/12: antes el líder siempre dejaba cofre
    const drops = e.boss ? 2 : sure ? 1 : (this.rng() < dropChance ? 1 : 0);
    let bestRarity = -1;
    for (let k = 0; k < drops; k++) {
      const it = this.rollItem(this.curG(), k === 0 ? CHESTS[chest].min : 0);
      bestRarity = Math.max(bestRarity, it.rarity);
      ss.found = (ss.found || 0) + 1;
      if (it.rarity >= 3) ss.legend = (ss.legend || 0) + 1;
      if (it.rarity >= 4) ss.immortal = (ss.immortal || 0) + 1;
      if (it.rarity >= 5) ss.arcana = (ss.arcana || 0) + 1;
      if (it.rarity >= 7) ss.celestial = (ss.celestial || 0) + 1;
      // el bolso se llenaba de comunes y poco comunes que no le sirven a nadie: la mayoría de esos se vende solos (oro) y no ocupan lugar
      if (it.rarity < 2 && !it.locked && !this.improvesSomeone(it) && this.rng() < 0.65) { this.s.gold += this.sellValue(it); continue; }
      this.addItem(it, e.x, k === 0 ? chest : 'normal');
    }
    this.emit('kill', { x: e.x, kind: e.kind, boss: e.boss, gold, bestRarity });
    this.hitstop(e.boss ? 0.04 : 0.008);

    if (e.boss) {
      s.runePts += RUNE_BOSS;
      this.pingRunes();
      this.say(`¡Jefe derrotado! +${RUNE_BOSS} puntos de runa.`, '#ffb02e');
      this.completeStage();
    } else if (!e.hold) {
      s.kills++;
      // la fase termina con los kills hechos y el líder de la oleada vencido
      if (s.kills >= KILLS_PER_STAGE && l.s < BOSS_STAGE && !this.enemies.some((o) => o.leader && o.hp > 0)) this.completeStage();
    }
    this.emit('dirty');
  }

  giveXp(amount) {
    const area = areaLevel(this.curG());
    for (const h of this.s.heroes) {
      if (h.level >= MAX_LEVEL) continue;
      // si el héroe pasa por más de 6 el nivel de la zona, gana menos EXP (repasar fases viejas rinde poco)
      const over = h.level - area - 6;
      h.xp += amount * (over > 0 ? Math.max(0.2, 1 - 0.1 * over) : 1);
      let need = xpToNext(h.level);
      while (h.xp >= need && h.level < MAX_LEVEL) {
        h.xp -= need;
        h.level++;
        need = xpToNext(h.level);
        if (h.level >= 2 * RUNE_EVERY && h.level % RUNE_EVERY === 0) { this.s.runePts++; this.pingRunes(); }
        const hi = this.s.heroes.indexOf(h), rr = this.rt[hi];
        if (rr && !rr.dead) {
          const m = this.heroStats(hi).maxHp;
          rr.hp = Math.min(m, rr.hp + Math.round(m * 0.25));
        }
        this.say(`¡Subida de nivel! ${CLASSES[h.cls].name} es nivel ${h.level}.`, '#4aa3ff');
        this.emit('levelup', h);
        this.emit('levelfx', { x: this.heroX(this.s.heroes.indexOf(h)), level: h.level });
      }
    }
  }

  maxHeroLevel() {
    const all = [...this.s.heroes, ...Object.values(this.s.bench)];
    return all.reduce((a, h) => Math.max(a, h.level), 0);
  }

  // ---------- Botín ----------
  rollRarity() {
    let t = this.rng() * RARITIES.reduce((a, r) => a + r.weight, 0);
    for (const r of RARITIES) { t -= r.weight; if (t <= 0) return r; }
    return RARITIES[0];
  }

  rollMod(i, rarity) {
    const types = SOCKET_KINDS[i % SOCKET_KINDS.length].mods;
    const t = types[Math.floor(this.rng() * types.length)];
    return { t, v: Math.round(MODS[t].base * (1 + rarity * 0.35) * (0.8 + this.rng() * 0.4) * 10) / 10 };
  }

  makeItem(slot, G, rarityId, statBoost = 1) {
    const rar = RARITIES[rarityId];
    const base = 2.2 * Math.pow(TUNING.itemG, G - 1);
    const v = (0.85 + this.rng() * 0.3) * rar.mult * statBoost;
    const stats = {}, prof = SLOTS[slot];
    if (prof.atk) stats.atk = Math.max(1, Math.round(base * prof.atk * v));
    if (prof.hp) stats.hp = Math.max(3, Math.round(base * prof.hp * 3 * v));
    if (prof.crit) stats.crit = Math.round((0.6 + Math.min(rarityId, 6) * 0.9 + this.rng() * 1.2) * 10) / 10;
    // Equipo de clase: cae para uno de los héroes del grupo, con un nombre que le corresponde (el Pescador encuentra cañas).
    let cls = null, pool = ITEM_NAMES[slot];
    if (CLASS_SLOTS.includes(slot) && this.s.heroes.length) {
      // por turnos entre los héroes del grupo: si son dos o tres, se reparten parejo (antes era al azar)
      this.lootTurn = ((this.lootTurn ?? Math.floor(this.rng() * 3)) + 1) % this.s.heroes.length;
      cls = this.s.heroes[this.lootTurn].cls;
      pool = CLASS_LOOT[cls]?.[slot] || pool;
    }
    return {
      id: this.s.nextId++, slot, rarity: rarityId, ilvl: G, req: reqLevel(G), stats, cls,
      name: pool[Math.floor(this.rng() * pool.length)],
      sockets: Array.from({ length: SOCKET_COUNT[rarityId] }, (_, i) => this.rollMod(i, rarityId)),   // afijos aleatorios según rareza
    };
  }

  rollItem(G, minRarity = 0) {
    G = Math.max(1, Math.round(G));
    // solo caen objetos de casilleros que algún héroe del grupo ya tiene abiertos
    const top = Math.max(1, ...this.s.heroes.map((h) => h.level || 1));
    const slotIds = Object.keys(SLOTS).filter((k) => top >= slotUnlockLevel(k));
    // al principio no caen legendarios (a nivel 2 ya tenías dos): el techo de rareza sube con las fases
    const cap = G < 6 ? 1 : G < 12 ? 2 : G < 25 ? 3 : G < 45 ? 4 : 9;
    return this.makeItem(slotIds[Math.floor(this.rng() * slotIds.length)], G, Math.min(cap, Math.max(minRarity, this.rollRarity().id)));
  }

  itemScore(it) {
    if (!it || !it.stats) return 0;
    const mods = (it.sockets || []).reduce((a, m) => a + (m && m.v ? m.v : 0), 0);
    return (it.stats.atk || 0) * 4 + (it.stats.hp || 0) * 0.5 + (it.stats.crit || 0) * 3 + mods * 4;
  }
  // ---------- Valor real de un objeto para un héroe ----------
  // Poder del héroe = daño por segundo esperado (con crítico, su tipo de daño y velocidad de habilidades) combinado con su vida.
  // Así un engarce de FUEGO % vale solo si el héroe pega fuego, y un +ATK % se compara bien contra un +ATK plano.
  heroPower(i) {
    const st = this.heroStats(i), c = CLASSES[this.s.heroes[i].cls], m = this.itemMods()[i];
    const dps = st.atk * st.spd * (1 + (Math.min(st.crit, 75) / 100) * (st.critD - 1)) * st.atkMult * (1 + (st.castSpd - 1) * 0.35);
    const w = c.aggro >= 2 || c.heal ? 0.55 : 0.4;   // tanques y sanadora valoran más la vida
    return Math.pow(Math.max(1, dps), 1 - w) * Math.pow(Math.max(1, st.maxHp), w) * (1 + (m.goldp + m.xpp) * 0.0015);
  }
  powerWith(i, key, it) { const eq = this.s.heroes[i].equip, prev = eq[key]; eq[key] = it; try { return this.heroPower(i); } finally { eq[key] = prev; } }   // (siempre devuelve el casillero a como estaba)
  // cuánto mejora (0.12 = +12 %) al héroe i ponerle este objeto, en el casillero donde más rinde
  itemGain(it, i) {
    const h = this.s.heroes[i];
    if (!h || !it || !this.fitsClass(it, h.cls)) return -1;
    const base = this.heroPower(i);
    const keys = it.slot === 'ring' ? ['ring1', 'ring2'] : [it.slot];
    return Math.max(...keys.map((k) => this.powerWith(i, k, it) / base - 1));
  }
  sellValue(it) { return Math.max(1, Math.round(this.itemScore(it) * SELL_K + it.ilvl * 0.5)); }

  // ¿Mejora a algún héroe del grupo? (aunque todavía no tenga el nivel)
  // (también cuenta a los héroes en el banco: su equipo no se vende si los sacaste un rato del grupo)
  improvesSomeone(it) {
    const s = this.s;
    if (s.heroes.some((h, i) => this.itemGain(it, i) > 0.002)) return true;
    // Del banco solo se guarda su propio equipo de clase (las joyas ya las evalúa el grupo).
    return !!it.cls && Object.values(s.bench).some((h) => h.cls === it.cls && this.itemScore(it) > this.itemScore(h.equip[it.slot]));
  }
  addItem(it, x, chest = 'normal') {
    const s = this.s;
    // Venta automática (Ajustes): lo que cae de esa rareza o menor y no mejora a nadie se vende al instante.
    const below = s.settings.autoSellBelow || 0;
    if (below > 0 && it.rarity < below && !this.improvesSomeone(it)) { s.gold += this.sellValue(it); return; }
    if (s.inventory.length >= this.invCap()) {
      if (!this.bagFullTold) { this.bagFullTold = true; this.emit('bagfull'); }
      const free = s.inventory.filter((x) => !x.locked);   // lo bloqueado nunca se vende solo
      const worst = free.length ? free.reduce((a, b) => (this.itemScore(a) <= this.itemScore(b) ? a : b)) : null;
      if (worst && this.itemScore(worst) < this.itemScore(it)) {
        s.gold += this.sellValue(worst);
        s.inventory.splice(s.inventory.indexOf(worst), 1);
        s.inventory.push(it);
        this.emit('drop', { it, x, chest });
      } else s.gold += this.sellValue(it);
      return;
    }
    s.inventory.push(it);
    this.say(`Encontraste: ${it.name} (${RARITIES[it.rarity].name}).`, RARITIES[it.rarity].color);
    this.emit('drop', { it, x, chest });
  }

  // ---------- Equipo ----------
  // Posición de equipo donde iría `it` en el héroe: los anillos usan ring1/ring2 (primero el vacío, si no el peor).
  equipKeyFor(it, heroIdx) {
    const eq = this.s.heroes[heroIdx].equip;
    if (it.slot !== 'ring') return it.slot;
    if (this.s.heroes[heroIdx].level < EQUIP_UNLOCK.ring2) return 'ring1';   // el 2º anillo todavía no se abrió
    if (!eq.ring1) return 'ring1';
    if (!eq.ring2) return 'ring2';
    return this.powerWith(heroIdx, 'ring1', it) >= this.powerWith(heroIdx, 'ring2', it) ? 'ring1' : 'ring2';   // reemplaza el anillo que menos aporta
  }
  fitsClass(it, cls) { return !it.cls || it.cls === cls; }
  canEquip(it, heroIdx) { const h = this.s.heroes[heroIdx]; return !!h && this.fitsClass(it, h.cls) && h.level >= (it.req || 1) && h.level >= slotUnlockLevel(it.slot); }
  equip(itemId, heroIdx) {
    const s = this.s;
    const idx = s.inventory.findIndex((x) => x.id === itemId);
    if (idx < 0 || !s.heroes[heroIdx]) return false;
    const it = s.inventory[idx];
    if (!this.canEquip(it, heroIdx)) return false;          // nivel requerido
    const key = this.equipKeyFor(it, heroIdx);
    const old = s.heroes[heroIdx].equip[key];
    s.heroes[heroIdx].equip[key] = it;
    s.inventory.splice(idx, 1);
    if (old) s.inventory.push(old);
    try { this.clampHp(heroIdx); } finally { this.emit('dirty'); }
    return true;
  }
  unequip(heroIdx, slot) {
    const s = this.s;
    const it = s.heroes[heroIdx]?.equip[slot];
    if (!it || s.inventory.length >= this.invCap()) return false;
    s.heroes[heroIdx].equip[slot] = null;
    s.inventory.push(it);
    this.clampHp(heroIdx);
    this.emit('dirty');
    return true;
  }
  clampHp(i) { if (this.rt[i]) this.rt[i].hp = Math.min(this.rt[i].hp, this.heroStats(i).maxHp); }
  sell(itemId) {
    const s = this.s;
    const idx = s.inventory.findIndex((x) => x.id === itemId);
    if (idx < 0) return 0;
    const g = this.sellValue(s.inventory[idx]);
    s.gold += g;
    s.stats ||= {}; s.stats.sold = (s.stats.sold || 0) + 1;
    s.inventory.splice(idx, 1);
    this.emit('dirty');
    return g;
  }
  // Objetos del bolso que no mejoran a ningún héroe del grupo (aunque todavía no tenga el nivel, si sería mejor se conserva)
  unusedItems() { return this.s.inventory.filter((it) => !it.locked && !this.improvesSomeone(it)); }
  toggleLock(id) { const it = this.s.inventory.find((x) => x.id === id); if (it) { it.locked = !it.locked; this.emit('dirty'); } return !!it?.locked; }
  sellUnused() {
    let total = 0;
    for (const it of this.unusedItems()) total += this.sell(it.id);
    return total;
  }
  sellBelow(rarity) {
    let total = 0;
    for (const it of [...this.s.inventory]) if (it.rarity <= rarity && !it.locked) total += this.sell(it.id);
    return total;
  }
  // only = true: equipa solo al héroe `prefer` (el que estás mirando), sin tocar a los demás
  autoEquip(prefer = 0, only = false) {
    const order = only ? [prefer] : this.s.heroes.map((_, i) => i).sort((a, b) => (a === prefer ? -1 : b === prefer ? 1 : a - b));
    const fits = (it, key) => it && it.slot === (String(key).startsWith('ring') ? 'ring' : key);
    let placed = 0;
    // 1) Hueco vacío: entra el mejor objeto de ese tipo, aunque no “gane” por puntaje contra otra pieza.
    for (const i of order) {
      for (const key of EQUIP_KEYS) {
        if (this.s.heroes[i].equip[key] || this.s.heroes[i].level < (EQUIP_UNLOCK[key] ?? 1)) continue;
        let best = null, sc = -1;
        for (const it of this.s.inventory) {
          if (!fits(it, key) || !this.canEquip(it, i)) continue;
          const s = this.itemGain(it, i);
          if (!best || s > sc) { best = it; sc = s; }
        }
        if (best && this.equip(best.id, i)) placed++;
      }
    }
    // 2) Recién ahí se reemplaza lo que ya está puesto, y solo si es mejor.
    for (let guard = 0; guard < 24; guard++) {
      let pick = null, gain = 0;
      for (const it of this.s.inventory) {
        for (const i of order) {
          if (!this.canEquip(it, i)) continue;
          if (!this.s.heroes[i].equip[this.equipKeyFor(it, i)]) continue;
          const g = this.itemGain(it, i);   // mejora real del héroe (no solo el número más grande)
          if (g > gain) { gain = g; pick = { id: it.id, hero: i }; }
        }
      }
      if (!pick || gain <= 0.003 || !this.equip(pick.id, pick.hero)) break;
      placed++;
    }
    return placed;
  }

  // ---------- Héroes ----------
  // Empiezas con un solo héroe (uno de FREE_CLASSES). Los otros héroes gratis quedan disponibles para el 2º slot.
  chooseStarter(cls) {
    const s = this.s;
    if (s.started || !(FREE_CLASSES.includes(cls) || (s.codeOk && CODE_CLASSES.includes(cls)))) return false;
    s.started = true;
    s.heroes = [newHero(cls)];
    (s.codeOk ? ALL_FREE : FREE_CLASSES).forEach((c) => { s.unlocked[c] = true; });
    this.resetRuntime();
    // llega a la primera fase cayendo de un portal (en la fogata se metió en uno): arranca el viaje ya adentro
    this.depart = { ...s.loc }; this.transitTotal = TRANSIT_SEC; this.transit = TRANSIT_SEC * 0.22;
    this.emit('arrive');
    this.say(`Tu aventura comienza con ${CLASSES[cls].name}. Slot 2 al terminar el acto 2; slot 3 al terminar Normal.`, '#ffb02e');
    this.emit('dirty');
    return true;
  }
  // La clave de la fogata: abre a los otros cinco héroes (Cocinero, Pescador, Especialista, Hechicera Ajam y Padre de Pedro)
  redeemCode(text) {
    if (String(text || '').trim().toLowerCase() !== CAMP_CODE) return false;
    this.s.codeOk = true;
    CODE_CLASSES.forEach((c) => { this.s.unlocked[c] = true; });
    this.emit('dirty');
    return true;
  }
  // héroe que entra al grupo desde la lista: si nunca jugó, nace cerca del nivel del grupo
  joinHero(cls) {
    const lv = this.topLevel();
    const h = newHero(cls, Math.max(1, Math.round(lv * 0.8)));
    // el que se suma llega equipado como el resto (antes entraba desnudo y moría en la primera pelea): una pieza de su clase para cada casillero que ya tiene abierto
    const G = Math.max(1, this.curG() * 0.8);
    for (const slot of CLASS_SLOTS) {
      if (h.level < slotUnlockLevel(slot)) continue;
      try {
        const it = this.makeItem(slot, G, 1);
        it.cls = cls; it.name = (CLASS_LOOT[cls]?.[slot] || [it.name])[0]; it.req = Math.min(it.req || 1, h.level);
        h.equip[slot] = it;
      } catch { /* sin pieza para ese casillero */ }
    }
    return h;
  }

  // Requisito: haber llegado a cierta fase y pagar oro (fijo o equivalente a N monstruos de esa fase)
  unlockInfo(cls) {
    const c = CLASSES[cls], u = c.unlock || { stage: 1, kills: 10 };
    const cost = u.gold != null ? u.gold : Math.round((u.kills || 10) * this.enemyStats(powerOfStage(u.stage), false).gold);
    const reached = this.s.cleared + 1 >= u.stage;
    return { stage: u.stage, cost, reached, can: reached && this.s.gold >= cost && !this.s.unlocked[cls] };
  }
  unlockClass(cls) {
    const s = this.s, c = CLASSES[cls];
    if (!c || s.unlocked[cls]) return false;
    const info = this.unlockInfo(cls);
    if (!info.reached || s.gold < info.cost) return false;
    s.gold -= info.cost;
    s.unlocked[cls] = true;
    const avg = s.heroes.length ? s.heroes.reduce((a, h) => a + h.level, 0) / s.heroes.length : 1;
    s.bench[cls] = newHero(cls, Math.max(1, Math.round(avg * 0.8)));
    this.say(`¡Desbloqueaste a ${c.name}!`, '#ffb02e');
    this.emit('dirty');
    return true;
  }

  // Pone al héroe `cls` en el slot. Slot vacío (= heroes.length) agrega al grupo; si ya está en otro slot, intercambian.
  setClass(slot, cls) {
    const s = this.s;
    if (!CLASSES[cls] || !s.unlocked[cls] || slot < 0 || slot >= this.slotsMax() || slot > s.heroes.length) return false;
    const other = s.heroes.findIndex((h) => h.cls === cls);
    if (slot === s.heroes.length) {
      if (other >= 0) return false;
      s.heroes.push(s.bench[cls] || this.joinHero(cls));
      delete s.bench[cls];
      this.rt.push(newRt());
      this.rt[slot].hp = this.heroStats(slot).maxHp;
    } else if (s.heroes[slot].cls === cls) {
      return false;
    } else if (other >= 0) {
      [s.heroes[slot], s.heroes[other]] = [s.heroes[other], s.heroes[slot]];
      [this.rt[slot], this.rt[other]] = [this.rt[other], this.rt[slot]];
    } else {
      const incoming = s.bench[cls] || this.joinHero(cls);
      delete s.bench[cls];
      const outgoing = s.heroes[slot], old = this.rt[slot];
      const ratio = old.dead ? 0 : old.hp / this.heroStats(slot).maxHp;
      s.bench[outgoing.cls] = outgoing;
      s.heroes[slot] = incoming;
      // Entra con el mismo % de vida (y si el que sale estaba caído, entra caído con el mismo tiempo para revivir):
      // cambiar de héroe no cura.
      this.rt[slot] = newRt();
      this.rt[slot].dead = old.dead; this.rt[slot].reviveT = old.reviveT;
      this.rt[slot].hp = old.dead ? 0 : Math.max(1, Math.round(this.heroStats(slot).maxHp * ratio));
    }
    this.emit('dirty');
    return true;
  }

  // ---------- Mejoras de oro ----------
  buyUpgrade(id) {
    const u = UPGRADES[id];
    const lvl = this.upLevel(id);
    if (u.max && lvl >= u.max) return false;
    const cost = upgradeCost(id, lvl);
    if (this.s.gold < cost) return false;
    this.s.gold -= cost;
    this.s.upgrades[id] = lvl + 1;
    this.rt.forEach((_, i) => this.clampHp(i));
    this.emit('dirty');
    return true;
  }

  // ---------- El Cubo ----------
  cubeUnlocked() { return this.s.cleared >= SECOND_SLOT_STAGE; }   // se abre al terminar el acto 2 (cuando el bolso empieza a llenarse)
  frags() { return this.s.frags || 0; }
  // valor de venta de un objeto típico de ese nivel y rareza (sirve para poner precio a las recetas)
  refValue(G, rar) {
    const base = 2.2 * Math.pow(TUNING.itemG, Math.max(1, G) - 1) * RARITIES[rar].mult;
    return this.sellValue({ stats: { atk: Math.round(base), hp: Math.round(base * 3) }, ilvl: G, sockets: [] });
  }
  // Forjar: el jugador va poniendo objetos en la grilla del Cubo y en el medio se ve el objeto que queda.
  forgeG() { return Math.max(1, Math.min(this.s.bestG + 1, 200)); }
  forgeOpen(r) { return this.s.bestG + 1 >= FORGE_TIERS[r.tier].g; }
  forgeChance(r) { return Math.min(1, FORGE_TIERS[r.tier].chance + (this.s.forgePity?.[r.id] || 0)); }
  // oro: unas cuantas fases de ingreso de la fase en que se forja (así es parejo en toda la campaña)
  forgeGold(r) { return Math.max(50, Math.round(this.enemyStats(this.forgeG(), false).gold * KILLS_PER_STAGE * this.goldMult() * FORGE_TIERS[r.tier].goldF)); }
  // los objetos del bolso que sirven como ingrediente de esa receta (sin bloquear y de rareza suficiente)
  forgeEligible(r) { const t = FORGE_TIERS[r.tier]; return this.s.inventory.filter((it) => !it.locked && it.rarity >= t.minRar); }
  // los que menos sirven primero (los que no mejoran a nadie, después los de menor puntaje)
  forgeAuto(r) {
    return this.forgeEligible(r).sort((a, b) => (this.improvesSomeone(a) ? 1 : 0) - (this.improvesSomeone(b) ? 1 : 0) || a.rarity - b.rarity || this.itemScore(a) - this.itemScore(b))
      .slice(0, FORGE_TIERS[r.tier].n).map((x) => x.id);
  }
  // Fuerza del objeto forjado: un salto de +25 % a +90 % sobre lo mejor que el jugador tiene (bolso + equipado) para ese casillero y héroe. Sin azar.
  forgeStats(r, G = this.forgeG()) {
    const t = FORGE_TIERS[r.tier], prof = SLOTS[r.slot], stats = {};
    const base = 2.2 * Math.pow(TUNING.itemG, G - 1);
    const owned = [...this.s.inventory, ...[...this.s.heroes, ...Object.values(this.s.bench || {})].flatMap((h) => Object.values(h.equip || {}))].filter((x) => x && x.slot === r.slot && (!r.cls || !x.cls || x.cls === r.cls));
    for (const k of ['atk', 'hp']) {
      if (!prof[k]) continue;
      const unit = base * prof[k] * (k === 'hp' ? 3 : 1);
      const own = Math.max(0, ...owned.map((x) => x.stats?.[k] || 0));
      const floor = unit * RARITIES[1].mult;   // si no tenés nada para ese casillero: un Poco común de la fase
      stats[k] = Math.max(k === 'hp' ? 3 : 1, Math.round(Math.max(floor, own * t.step)));
    }
    if (prof.crit) stats.crit = Math.round((0.6 + Math.min(t.rar, 6) * 0.9 + 0.6) * 10) / 10;
    return stats;
  }
  forgeItem(r, G) {
    const t = FORGE_TIERS[r.tier];
    const it = this.makeItem(r.slot, G, t.rar);
    it.name = r.name; it.icon = r.icon; it.forged = r.id; it.cls = r.cls || null;
    it.stats = this.forgeStats(r, G);
    it.sockets = r.mods.slice(0, t.sockets).map((m) => ({ t: m, v: Math.round(MODS[m].base * (1 + t.rar * 0.35) * 1.1 * 10) / 10 }));   // engarces fijos
    return it;
  }
  // vista previa (sin azar) del objeto que saldría, para compararlo con lo que lleva el héroe
  forgePreview(r) {
    const t = FORGE_TIERS[r.tier], G = this.forgeG();
    return { id: -1, slot: r.slot, rarity: t.rar, ilvl: G, req: reqLevel(G), stats: this.forgeStats(r, G), cls: r.cls || null, name: r.name, icon: r.icon, forged: r.id,
      sockets: r.mods.slice(0, t.sockets).map((m) => ({ t: m, v: Math.round(MODS[m].base * (1 + t.rar * 0.35) * 1.1 * 10) / 10 })) };
  }
  forge(id, ids) {
    const r = FORGE.find((x) => x.id === id), t = r && FORGE_TIERS[r.tier];
    if (!r || !this.cubeUnlocked() || !this.forgeOpen(r)) return null;
    const mats = [...new Set(ids || [])].map((k) => this.s.inventory.find((x) => x.id === k && !x.locked && x.rarity >= t.minRar)).filter(Boolean);
    const gold = this.forgeGold(r);
    if (mats.length !== t.n || this.s.gold < gold) return null;
    const used = new Set(mats.map((x) => x.id)), p = (this.s.forgePity ||= {});
    this.s.gold -= gold;
    if (this.rng() < this.forgeChance(r)) {
      this.s.inventory = this.s.inventory.filter((x) => !used.has(x.id)); p[r.id] = 0;
      const it = this.forgeItem(r, this.forgeG());
      this.s.inventory.push(it); this.emit('dirty');
      return { ok: true, it };
    }
    // falla: se pierde la mitad de lo que se puso (lo de menos valor) y la próxima chance sube
    const lose = mats.sort((a, b) => a.rarity - b.rarity || this.itemScore(a) - this.itemScore(b)).slice(0, Math.ceil(t.n / 2)), lost = new Set(lose.map((x) => x.id));
    this.s.inventory = this.s.inventory.filter((x) => !lost.has(x.id));
    p[r.id] = Math.min(0.5, (p[r.id] || 0) + FORGE_PITY);
    this.emit('dirty');
    return { ok: false, lost: lose.length };
  }

  // ---------- Runas ----------
  runesUnlocked() { return this.maxHeroLevel() >= RUNE_UNLOCK_LEVEL; }
  runeLvl(id) { return id === 0 ? 1 : (this.s.runes[id] || 0); }
  runeCost(id) { return RUNES[id].cost; }     // costo fijo por nivel (antes subía 1-2-3: el árbol pedía 308 puntos y se juntan ~140)
  runeSpent() { return Object.entries(this.s.runes).reduce((a, [id, l]) => a + RUNES[+id].cost * l, 0); }   // al cambiar a costo fijo, las partidas viejas recuperan la diferencia
  runeAvail() { return this.s.runePts - this.runeSpent(); }
  pingRunes() {
    if (!this.runesUnlocked() || this.runeAvail() < 1) return;
    const ready = RUNES.some((n) => n.id && (this.runeState(n.id) === 'buyable' || this.runeState(n.id) === 'owned') && this.runeAvail() >= this.runeCost(n.id));
    if (ready) this.emit('runeready');
  }
  // 'maxed' | 'owned' (comprada, se puede subir) | 'buyable' (primer nivel disponible) | 'locked'
  runeState(id) {
    const n = RUNES[id], l = this.runeLvl(id);
    if (id === 0 || l >= n.max) return 'maxed';
    if (l > 0) return 'owned';
    return n.parent === 0 || this.runeLvl(n.parent) > 0 ? 'buyable' : 'locked';
  }
  // Para saltear: las runas anteriores sin abrir (a nivel 1 cada una) + la que se quiere. Devuelve ids en orden.
  runePath(id) {
    const out = [];
    for (let k = id; k > 0 && this.runeLvl(k) === 0; k = RUNES[k].parent) out.unshift(k);
    return out;
  }
  runePathCost(id) { return this.runePath(id).reduce((a, k) => a + RUNES[k].cost, 0); }
  buyRune(id) {
    const n = RUNES[id];
    if (!n || id === 0 || !this.runesUnlocked()) return false;
    const st = this.runeState(id);
    if (st === 'locked') {   // saltea: abre todo el camino hasta esa runa si alcanzan los puntos
      const path = this.runePath(id);
      if (this.runeAvail() < this.runePathCost(id)) return false;
      for (const k of path) this.s.runes[k] = 1;
      this.invalidate();
      this.say(`Runa: ${n.label} (saltaste ${path.length - 1} anteriores por ${path.reduce((a, k) => a + RUNES[k].cost, 0)} pts)`, '#c06bff');
      this.emit('dirty');
      return true;
    }
    if ((st !== 'buyable' && st !== 'owned') || this.runeAvail() < this.runeCost(id)) return false;
    this.s.runes[id] = this.runeLvl(id) + 1;
    this.invalidate();
    this.say(`Runa: ${n.label} (${this.s.runes[id]}/${n.max})`, '#c06bff');
    this.emit('dirty');
    return true;
  }

  // ---------- Offline ----------
  applyOffline(now = Date.now()) {
    const s = this.s;
    if (!s.heroes.length) return null;
    const elapsed = Math.min(MAX_OFFLINE_SEC, Math.max(0, (now - s.lastSeen) / 1000));
    if (elapsed < 60) return null;
    const eff = 0.5 + (this.acc().offlineP || 0);
    let dps = 0;
    s.heroes.forEach((_, i) => { const st = this.heroStats(i); dps += st.atk * st.spd * (1 + st.crit / 100); });
    const G = this.isHolding() ? this.curG() - 1 : this.curG();
    const es = this.enemyStats(G, false);
    const killTime = es.hp / Math.max(0.1, dps) + 3;
    const kills = Math.floor((elapsed * Math.min(0.95, eff)) / killTime);
    if (kills < 1) { s.lastSeen = now; return null; }

    const gold0 = s.gold;
    const lvls0 = s.heroes.map((h) => h.level);
    s.gold += Math.round(kills * es.gold * this.goldMult());
    this.giveXp(kills * es.xp * this.xpMult());
    s.totalKills += kills;     // las mascotas NO cuentan kills offline

    const dropChance = Math.min(0.9, DROP_BASE * this.dropMult());
    const nDrops = Math.min(60, Math.round(kills * dropChance));
    const found = [];
    for (let i = 0; i < nDrops; i++) { const it = this.rollItem(this.curG()); this.addItem(it); found.push(it); }
    s.lastSeen = now;
    this.rt.forEach((_, i) => this.clampHp(i));
    this.emit('dirty');

    return {
      seconds: elapsed, kills, gold: s.gold - gold0, drops: found.length,
      best: found.sort((a, b) => b.rarity - a.rarity)[0] || null,
      levels: s.heroes.map((h, i) => h.level - lvls0[i]),
    };
  }

  // ---------- Guardado ----------
  serialize() {
    this.s.lastSeen = Date.now();
    this.s.hpNow = (this.rt || []).map((r, i) => (r.dead ? 0 : Math.round((r.hp / (this.heroStats(i)?.maxHp || 1)) * 1000) / 1000));
    return JSON.stringify(this.s);
  }

  static fromJSON(json, rng) {
    let st;
    try { st = JSON.parse(json); } catch { return null; }
    if (!st || typeof st !== 'object') return null;
    if (st.v === 5) {                     // 4 actos → 5 actos: renumera las fases globales (Pesadilla 1-1 era la 41, ahora es la 51)
      // El Vacío (acto 4) pasa a ser el 5; el acto 4 nuevo es Mar del Silver.
      const g = (n) => { if (!(n > 0)) return n || 0; const r = (n - 1) % 40; return Math.floor((n - 1) / 40) * 50 + (r < 30 ? r : r + 10) + 1; };
      st.cleared = g(st.cleared); st.bestG = g(st.bestG);
      for (const l of [st.loc, st.farm]) if (l && l.a === 3) l.a = 4;
      if (st.bossReplay) st.bossReplay = Object.fromEntries(Object.entries(st.bossReplay).map(([k, v]) => [k.endsWith('-3') ? k.slice(0, -1) + '4' : k, v]));
      st.v = 5.5;
    }
    if (st.v === 5.5) st.v = 6;
    if (st.v === 6 || st.v === 7 && !st.petActive) st.petActive = Object.keys(st.pets || {}).filter((k) => st.pets[k]).slice(0, Math.max(1, (st.heroes || []).length));
    if (st.v === 6) {                     // runas nuevas: se reinician y vuelven todos los puntos; Canalización ya no existe
      st.runes = {}; if (st.upgrades) delete st.upgrades.cast; st.runesReset = true;
      st.v = 7;   // (la temporada 8 descarta todo lo anterior)
    }
    if (st.v === 8) {                     // 5 actos → 6: el Vacío (acto 5) pasa a ser el 6 y entra La Ciudad de los Datos como acto 5
      const g = (n) => { if (!(n > 0)) return n || 0; const r = (n - 1) % 50; return Math.floor((n - 1) / 50) * 60 + (r < 40 ? r : r + 10) + 1; };
      st.cleared = g(st.cleared); st.bestG = g(st.bestG);
      for (const l of [st.loc, st.farm]) if (l && l.a === 4) l.a = 5;
      if (st.bossReplay) st.bossReplay = Object.fromEntries(Object.entries(st.bossReplay).map(([k, v]) => [k.endsWith('-4') ? k.slice(0, -1) + '5' : k, v]));
      st.v = 9;
    }
    if (st.v !== SAVE_VERSION) return null;   // guardados de versiones viejas se descartan
    const base = newState();
    const merged = {
      ...base, ...st,
      loc: { ...base.loc, ...(st.loc || {}) },
      settings: { ...base.settings, ...(st.settings || {}) },
    };
    // sin venta automática: vender es siempre una decisión del usuario (sellV 1 la había prendido; se apaga una vez)
    if ((st.settings?.sellV || 0) < 2) merged.settings = { ...merged.settings, autoSellBelow: 0, sellV: 2 };
    // sonido y música apagados salvo que el usuario los prenda (soundV 1 los había prendido para todos: se apagan una vez)
    if ((st.settings?.soundV || 0) < 2) merged.settings = { ...merged.settings, sound: false, music: false, soundV: 2 };
    const fix = (h) => ({ ...newHero(h.cls), ...h, skills: { ...(h.skills || {}) }, equip: { ...newHero(h.cls).equip, ...(h.equip || {}) } });
    merged.heroes = (Array.isArray(st.heroes) ? st.heroes : []).filter((h) => h && CLASSES[h.cls]).map(fix);
    merged.bench = {};
    for (const h of Object.values(st.bench || {})) if (h && CLASSES[h.cls]) merged.bench[h.cls] = fix(h);
    merged.unlocked = { ...(st.unlocked || {}) };
    merged.heroes.forEach((h) => { merged.unlocked[h.cls] = true; });
    if (merged.heroes.length) { ALL_FREE.forEach((c) => { merged.unlocked[c] = true; }); merged.codeOk = true; }   // partidas ya empezadas: conservan a todos los héroes
    // 17/12: el equipo del especialista 420 pasó a ser todo de temática 420 (los objetos viejos se renombran, con el mismo nivel y stats)
    const OLD = { 'Cigarro Feliz': 'Cigarro', 'Pipa de vidrio': 'Cigarro', 'Porro encendido': 'Cigarro', 'Zippo': 'Picador 420', 'Molinillo Feliz': 'Picador 420', 'Muñequeras': 'Papelillos', 'Papelitos Felices': 'Papelillos',
      'Bong de Cristal': 'Narguile Cósmico', 'Pipa Cósmica': 'Narguile Cósmico', 'Zippo Dorado': 'Hongo Mágico', 'Gorra de la Cosecha': 'Gorra Tie-Dye', 'Camisa de Jean Bordada': 'Camisa Psicodélica',
      'Muñequeras de Cáñamo': 'Pipa de Agua', 'Pipa de Agua de Cristal': 'Pipa de Agua', 'Burbujero de Cristal': 'Pipa de Agua', 'Remera negra con hoja': 'Remera Feliz', 'Remera negra con hojita': 'Remera Feliz' };
    const ren = (it) => { if (it && it.cls === 'hunter') { if (OLD[it.name]) it.name = OLD[it.name]; if (OLD[it.icon]) it.icon = OLD[it.icon]; } };
    (merged.inventory || []).forEach(ren);
    for (const h of [...merged.heroes, ...Object.values(merged.bench)]) Object.values(h.equip || {}).forEach(ren);
    merged.started = merged.heroes.length > 0;
    return new Game(merged, rng);
  }
}
