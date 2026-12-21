// Render en Canvas. Usa sprites si los proporcionas; si no, dibuja placeholders.
// Sprites: tira simple (frames) o atlas estilo Aseprite/LibreSprite (.json con frameTags: idle, walk, attack, hit, death, dead).
// Incluye: máquina de animaciones, movimiento suavizado, destello blanco al golpear, partículas, proyectiles,
// visuales de habilidades, muertes animadas, haces de luz de botín, ambiente por acto, viñeta y sacudida de cámara.
// Nunca escala ni rota sprites en ángulos arbitrarios (se respeta la grilla de píxeles).
import { W, H, TOP, VIEW_H, GROUND_Y, FRONT_X, SCROLL_SPEED, TRANSIT_SEC, CLASSES, ENEMY_LOOK, ENEMY_RANGE, RARITIES, DMG_TYPES, ASSET_V, PETS, ACTS, DIFFICULTIES, KILLS_PER_STAGE, ELITE_AFFIXES, CHESTS, STATUS } from './data.js';
const PET_INFO = Object.fromEntries(PETS.map((p) => [p.kind, { bonus: Object.keys(p.bonus)[0], text: p.text }]));
import { drawDigits } from './digits.js';
import { Fx, Ambient, pixelText, textSprite } from './effects.js';
import { tinyText, tinySprite } from './tinyfont.js';
import { Backdrop } from './backdrop.js';
import { sfx } from './sfx.js';
import { sayLine } from './lore.js';
import { loadImage, fetchJson } from './loader.js';
import { snap, setPX, PX } from './px.js';

const LOOPING = (name) => !['sit', 'stand', 'attack', 'attack2', 'cast', 'shoot', 'charge', 'trap', 'hit', 'death', 'victory', 'block', 'dodge', 'taunt', 'smoke'].includes(name);

// Convierte un JSON de Aseprite/LibreSprite (hash o array) en { tag: {frames:[{x,y,w,h,dur}], loop} }
function parseAtlas(j) {
  const raw = Array.isArray(j.frames) ? j.frames : Object.values(j.frames);
  const list = raw.map((f) => ({ x: f.frame.x, y: f.frame.y, w: f.frame.w, h: f.frame.h, dur: f.duration || 100 }));
  const anims = {};
  for (const t of j.meta?.frameTags || []) {
    let fr = list.slice(t.from, t.to + 1);
    if (t.direction === 'reverse') fr = [...fr].reverse();
    else if (t.direction === 'pingpong' && fr.length > 2) fr = [...fr, ...fr.slice(1, -1).reverse()];
    anims[t.name] = { frames: fr, loop: LOOPING(t.name) };
  }
  if (!anims.idle) anims.idle = { frames: list, loop: true };
  return anims;
}

// Definición de sprite: 'ruta.png' | { src, frames, fps, scale, flip } | { src, json, scale, flip }
export class Sprites {
  // Carga a demanda: cada sprite se pide la primera vez que se usa (o con preload), de a pocos y con reintentos.
  constructor(defs = {}) {
    this.map = {};
    this.defs = {};
    for (const [key, d] of Object.entries(defs)) {
      const def = typeof d === 'string' ? { src: d } : d;
      this.defs[key] = def;
      this.map[key] = { img: null, ok: false, imgOk: false, jsonOk: !def.json, frames: def.frames || 1, fps: def.fps || 6, scale: def.scale || 1, flip: !!def.flip, white: null, anims: null, fh: 0, started: false };
    }
  }
  preload(keys) { for (const k of keys) this.ensure(k); }
  has(key) { return !!this.map[key]; }   // existe el dibujo (aunque todavía se esté cargando)
  ensure(key) {
    const e = this.map[key], def = this.defs[key];
    if (!e || e.started) return e;
    e.started = true;
    const img = (e.img = new Image());
    const ready = () => {
      if (!e.imgOk || !e.jsonOk) return;
      if (!e.anims) {                                    // tira simple: una animación "idle"
        const fw = img.width / e.frames;
        e.anims = { idle: { loop: true, frames: Array.from({ length: e.frames }, (_, i) => ({ x: i * fw, y: 0, w: fw, h: img.height, dur: 1000 / e.fps })) } };
      }
      e.fh = e.anims.idle.frames[0].h;
      try {                                          // altura real del dibujo (sin el aire de arriba que dejan las poses de ataque)
        const f = e.anims.idle.frames[0], c = document.createElement('canvas');
        c.width = f.w; c.height = f.h;
        const cx = c.getContext('2d'); cx.drawImage(img, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h);
        const d = cx.getImageData(0, 0, f.w, f.h).data; let top = f.h;
        for (let yy = 0; yy < f.h && top === f.h; yy++) for (let xx = 0; xx < f.w; xx++) if (d[(yy * f.w + xx) * 4 + 3] > 8) { top = yy; break; }
        if (top < f.h) e.fh = f.h - top;
      } catch { /* sin acceso a los píxeles: se usa el alto de la celda */ }
      e.ok = true;
      this.onLoad?.();
    };
    img.addEventListener('load', () => { e.imgOk = true; ready(); });
    loadImage(def.src, img);
    if (def.json) fetchJson(def.json).then((j) => { e.anims = parseAtlas(j); e.jsonOk = true; ready(); }).catch(() => { e.jsonOk = true; ready(); });
    return e;
  }
  height(key) { const e = this.ensure(key); return e && e.ok ? e.fh * e.scale : 0; }
  // Primer cuadro "idle" como imagen (para retratos en los menús). Devuelve { url, w, h } o null si aún no cargó.
  thumb(key) {
    const e = this.ensure(key);
    if (!e || !e.ok) return null;
    if (!e.thumb) {
      const f = e.anims.idle.frames[0], c = document.createElement('canvas');
      c.width = f.w; c.height = f.h;
      const cx = c.getContext('2d'); cx.drawImage(e.img, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h);
      let bx0 = f.w, by0 = f.h, bx1 = 0, by1 = 0;          // recorte al dibujo
      try {
        const d = cx.getImageData(0, 0, f.w, f.h).data;
        for (let yy = 0; yy < f.h; yy++) for (let xx = 0; xx < f.w; xx++) if (d[(yy * f.w + xx) * 4 + 3] > 8) { bx0 = Math.min(bx0, xx); by0 = Math.min(by0, yy); bx1 = Math.max(bx1, xx + 1); by1 = Math.max(by1, yy + 1); }
      } catch { /* sin acceso a los píxeles */ }
      if (bx1 > bx0 && by1 > by0) {
        const t = document.createElement('canvas'); t.width = bx1 - bx0; t.height = by1 - by0;
        t.getContext('2d').drawImage(c, bx0, by0, t.width, t.height, 0, 0, t.width, t.height);
        e.thumb = { url: t.toDataURL(), w: t.width, h: t.height };
      } else e.thumb = { url: c.toDataURL(), w: f.w, h: f.h };
    }
    return e.thumb;
  }
  hasAnim(key, name) { const e = this.ensure(key); return !!(e && e.ok && e.anims[name]); }
  animLength(key, name) {   // segundos
    const e = this.ensure(key), a = e && e.ok && e.anims[name];
    return a ? a.frames.reduce((s, f) => s + f.dur, 0) / 1000 : 0;
  }
  whiteOf(e, col = '#fff') {   // silueta de un color (blanca por defecto; la escarcha la usa celeste)
    if (col !== '#fff') {
      const m = (e.tints ||= new Map());
      if (!m.has(col)) { const c = document.createElement('canvas'); c.width = e.img.width; c.height = e.img.height; const x = c.getContext('2d'); x.drawImage(e.img, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = col; x.fillRect(0, 0, c.width, c.height); m.set(col, c); }
      return m.get(col);
    }
    if (!e.white) {
      const c = document.createElement('canvas');
      c.width = e.img.width; c.height = e.img.height;
      const x = c.getContext('2d');
      x.drawImage(e.img, 0, 0);
      x.globalCompositeOperation = 'source-in';
      x.fillStyle = '#fff';
      x.fillRect(0, 0, c.width, c.height);
      e.white = c;
    }
    return e.white;
  }
  // Dibuja anclado abajo-centro. opts: anim (nombre), t (segundos desde que empezó la animación), flip, white (silueta), alpha, rot (solo múltiplos de 90°)
  draw(ctx, key, x, y, time, { anim = 'idle', t, flip = false, rot = 0, white = false, alpha = 1, scale = 1, sx = 1, sy = 1, rate = 1 } = {}) {
    const e = this.ensure(key);
    if (!e || !e.ok) return false;
    const a = e.anims[anim] || e.anims.idle;
    const ms = (t ?? time) * 1000 * (rate || 1), total = a.frames.reduce((s, f) => s + f.dur, 0);
    let m = a.loop ? ms % total : Math.min(ms, total - 0.001), f = a.frames[a.frames.length - 1];
    for (const fr of a.frames) { if (m < fr.dur) { f = fr; break; } m -= fr.dur; }
    let w = f.w * e.scale * scale * sx, h = f.h * e.scale * scale * sy;
    let src = white ? this.whiteOf(e, white === true ? '#fff' : white) : e.img, fx0 = f.x, fy0 = f.y, fw = f.w, fh = f.h;
    if (PX > 1 && (w !== fw || h !== fh)) {
      // Escalado: se pasa una vez a su tamaño en píxeles de juego (y se guarda). Así todo tiene el mismo
      // tamaño de píxel aunque el lienzo se dibuje a la resolución de la pantalla.
      w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
      src = this.scaled(e, src, f, w, h, white); fx0 = 0; fy0 = 0; fw = w; fh = h;
    }
    ctx.save();
    ctx.translate(snap(x), snap(y));
    if (rot) ctx.rotate(rot);
    if (flip !== e.flip) ctx.scale(-1, 1);
    if (alpha < 1) ctx.globalAlpha = alpha;
    ctx.drawImage(src, fx0, fy0, fw, fh, Math.round(-w / 2), Math.round(-h), w, h);
    ctx.restore();
    return true;
  }
  scaled(e, src, f, w, h, white) {
    const cache = (e.sc ||= new Map());
    const k = `${f.x},${f.y},${w},${h},${white ? white : 0}`;
    let c = cache.get(k);
    if (!c) {
      if (cache.size > 600) cache.clear();
      c = document.createElement('canvas'); c.width = w; c.height = h;
      const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
      x.drawImage(src, f.x, f.y, f.w, f.h, 0, 0, w, h);
      cache.set(k, c);
    }
    return c;
  }
  drawWhite(ctx, key, x, y, sx, sy, flip) { return this.draw(ctx, key, x, y, 0, { white: true, flip }); }
}

const g_hero = (r, i) => r.g.s.heroes[i];
const RUNNERS = new Set(['wolf', 'hellhound', 'stonewolf', 'goblin', 'skeleton', 'boar', 'skarcher']);
const AFTER = new Set(['ghost', 'shadow', 'bat', 'voiddemon', 'imp', 'voideye', 'drowned', 'voidmage']);
const walkingNow = (r, e) => { const p = r.ex.get(e); return p !== undefined && Math.abs(e.x - p) > 0.01; };
const HZ = 36;                  // y del horizonte: arriba el paisaje lejano, abajo el suelo donde caminan todos
const PROP_KINDS = [
  ['bush', 'rock', 'flower', 'stump', 'flower', 'bush', 'rock', 'bush'],
  ['barrel', 'crate', 'bones', 'torch', 'rock', 'barrel', 'bones', 'torch'],
  ['vent', 'rock', 'crystalR', 'vent', 'rock', 'crystalR', 'bones'],
  ['crystal', 'rock', 'crystal', 'shard', 'rock', 'crystal', 'shard'],
  ['shell', 'rock', 'starfish', 'umbrella', 'shell', 'rock', 'starfish', 'shell'],
];
const GROUND_PAL = [
  { top: '#27483c', bot: '#0f2018', line: '#3f6a52', fog: 'rgba(70,110,110,0.45)', a: '#5a9a5a', b: '#0b1a12' },   // bosque
  { top: '#3b3652', bot: '#14121f', line: '#57507a', fog: 'rgba(90,80,130,0.40)', a: '#6d668f', b: '#0b0914' },   // mazmorra
  { top: '#4c2a20', bot: '#1c0f0c', line: '#7a3a26', fog: 'rgba(160,70,40,0.40)', a: '#ff8a2a', b: '#110807' },   // volcán
  { top: '#38285a', bot: '#140c26', line: '#6a45a8', fog: 'rgba(140,80,200,0.40)', a: '#c06bff', b: '#0a0618' },   // vacío
  { top: '#b89a62', bot: '#5a4628', line: '#e8f4ff', fog: 'rgba(170,210,230,0.38)', a: '#f0e0b0', b: '#7a6440' },   // playa
  { top: '#1c2036', bot: '#090a14', line: '#3ad0ff', fog: 'rgba(60,200,255,0.30)', a: '#ff3ad0', b: '#05060c' },   // ciudad de datos (piso de oficina/servidores)
];
const BOSS_BACK = { treant: 10 };
// jefes que todavía no tienen arte propio: los representa un enemigo de su acto en grande (la IA Bukowski la arma el usuario)
const BOSS_STANDIN = {};
// Vida de los fondos (PixelLab, animados): por arte de acto, cosas en el paisaje lejano ('back', se mueven con el fondo)
// y en primer plano ('fore', pasan por delante más rápido y se aclaran sobre los héroes). every = cada cuántos px se repite.
// Fondos nuevos en capas (PixelLab): cielo lejano, paisaje medio y franja cercana, cada una a su velocidad (profundidad real).
// [arte-zona]: { y: dónde apoya cada capa (su borde de abajo), k: velocidad respecto del avance }
const PARALLAX = {};
// Vida de los fondos nuevos: sus luces (máscara glow_*, 3 grupos desfasados) laten/titilan sobre el dibujo, sin tocarlo.
// estilo por arte-zona: flicker (fuego), pulse (lava/magia), neon (carteles y leds), twinkle (estrellas y ventanas)
const GLOW_STYLE = {
  '0-0': 'twinkle', '0-1': 'pulse', '0-2': 'pulse', '4-0': 'twinkle', '4-1': 'flicker', '4-2': 'twinkle',
  '1-0': 'flicker', '1-1': 'flicker', '1-2': 'flicker', '2-0': 'pulse', '2-1': 'pulse', '2-2': 'flicker',
  '5-0': 'neon', '5-1': 'neon', '5-2': 'neon', '3-0': 'pulse', '3-1': 'pulse', '3-2': 'pulse',
};
// cráteres de los volcanes (coordenadas del dibujo de 768; el fondo va espejado, así que se repiten en 1536-x)
const VOLCANO = { '2-0': [[237, 18], [616, 12]], '2-1': [[165, 6], [310, 5], [400, 8], [560, 5], [625, 10]], '2-2': [[188, 10]] };
// cuánto más fuerte laten las luces en cada zona (hongos, neón y lava más vivos)
const GLOW_GAIN = { '0-1': 1.7, '0-2': 1.3, '2-1': 1.5, '2-2': 1.3, '5-0': 1.35, '5-1': 1.3, '5-2': 1.4, '3-1': 1.3, '4-0': 1.4, '4-1': 1.3 };
// brillo que recorre las luces (lava que fluye, neón, faroles, agua): color del destello
const SHEEN = { '0-1': '#9ff0ff', '2-1': '#fff0a0', '2-2': '#ffe080', '2-0': '#ffd080', '5-0': '#ffffff', '5-1': '#c8f4ff', '5-2': '#ffffff', '3-0': '#ffc8ff', '3-1': '#c8ffff', '3-2': '#ffc8ff', '4-0': '#fff3c4', '4-1': '#fff3c4', '1-2': '#c8ffc8' };
// nubes pixeladas que pasan (zonas a cielo abierto): color y opacidad
const CLOUDS = { '0-0': ['#5a6a90', 0.35], '0-2': ['#fff0d0', 0.3], '4-0': ['#ffb0a0', 0.35], '4-1': ['#c0c8d8', 0.35], '4-2': ['#40405a', 0.5], '2-0': ['#5a4a4a', 0.4], '2-1': ['#6a3020', 0.35], '3-0': ['#c080d0', 0.3], '3-1': ['#ffc0e0', 0.35], '3-2': ['#a060c0', 0.3], '5-0': ['#3a2a60', 0.4] };
// Islas Flotantes: el cielo se rellenó con PixelLab y cada isla va aparte (isl_3_1.png), flotando a su ritmo. [x, y, w, h] en el dibujo de 1536
const ISLANDS = { '3-1': [[63, 5, 42, 28], [121, 21, 44, 31], [534, 13, 65, 52], [611, 11, 47, 34], [1431, 5, 42, 28], [1371, 21, 44, 31], [937, 13, 65, 52], [878, 11, 47, 34]] };
const glowAlpha = (style, t, k) => {
  const ph = k * 2.1;
  if (style === 'flicker') return 0.32 + 0.22 * Math.sin(t * 9 + ph) * Math.sin(t * 13.7 + ph * 1.7) + 0.12 * Math.sin(t * 23 + ph);
  if (style === 'pulse') return 0.28 + 0.26 * Math.sin(t * 1.6 + ph);
  if (style === 'neon') { const n = Math.sin(t * 0.9 + ph * 3.3); return n > 0.93 ? 0.05 : 0.38 + 0.08 * Math.sin(t * 31 + ph); }   // casi siempre prendido, con cortes
  return 0.12 + 0.3 * Math.max(0, Math.sin(t * 2.3 + ph * 1.9));   // twinkle
};   // prueba del 13/12 (Pradera en 3 capas) descartada: no superaba al fondo original
const LIVE = {};   // desactivado: al usuario le parecieron pegados (13/12). Queda el sistema por si se usa en capas nuevas
const LIVE_OLD = {
  0: [{ k: 'windmill', layer: 'back', sc: 0.5, every: 420, off: 60, dy: 3 }, { k: 'deer', layer: 'back', sc: 0.4, every: 530, off: 300, dy: 2 }, { k: 'grass', layer: 'fore', sc: 0.62, every: 230, off: 40 }],
  4: [{ k: 'lighthouse', layer: 'back', sc: 0.55, every: 600, off: 120, dy: 3 }, { k: 'boat', layer: 'back', sc: 0.42, every: 450, off: 330, dy: 2 }, { k: 'dockpost', layer: 'fore', sc: 0.6, every: 260, off: 90 }],
  1: [{ k: 'torch', layer: 'back', sc: 0.55, every: 210, off: 50, dy: -14 }, { k: 'cage', layer: 'back', sc: 0.45, every: 470, off: 250, dy: -12 }, { k: 'column', layer: 'fore', sc: 0.7, every: 280, off: 70 }],
  2: [{ k: 'geyser', layer: 'back', sc: 0.5, every: 480, off: 140, dy: 3 }, { k: 'firetree', layer: 'back', sc: 0.45, every: 390, off: 330, dy: 2 }, { k: 'obsidian', layer: 'fore', sc: 0.55, every: 250, off: 30 }],
  5: [{ k: 'neon', layer: 'back', sc: 0.45, every: 360, off: 80, dy: 1 }, { k: 'holo', layer: 'back', sc: 0.5, every: 500, off: 260, dy: 2 }, { k: 'lamp', layer: 'fore', sc: 0.7, every: 240, off: 120 }],
  3: [{ k: 'island', layer: 'back', sc: 0.45, every: 380, off: 100, dy: -20, bob: 2 }, { k: 'rift', layer: 'back', sc: 0.45, every: 520, off: 300, dy: -14 }, { k: 'crystals', layer: 'fore', sc: 0.6, every: 270, off: 60 }],
};   // reemplazo provisorio de un jefe sin arte (ya no queda ninguno)
// Pies de cada animación al mismo nivel: algunos cuadros del atlas tienen más aire abajo (medido en los PNG)
const FOOT_FIX = { ranger: { walk: 3, run: 1, attack: 1, shoot: 1, hit: 1, death: 1, dead: 1, dodge: 1, victory: 1 }, knight: { attack: -1, death: -1, dead: -1 }, priest: { walk: -1, death: -1, dead: -1 }, fisher: { death: -1, dead: -1 } };
const DRIFT = -1;   // hacia dónde se va quedando atrás el caído con el avance
// frase de festejo de cada héroe al vencer a un jefe (la dice su voz japonesa: scripts/bejermancia_voz.py, w_<clase>)
const VICTORY_JP = { knight: '我らの勝利だ！！', ranger: '見たか、俺の矢を！！', sorcerer: 'ふふっ、当然の結果よ！', priest: 'みんな、よく頑張りました！', hunter: 'まあ、落ち着いていこうぜ。', taladro: 'タラドロ、優勝だ！！', chef: '勝利の宴だぁ！！', fisher: '大物、釣り上げたぞ！！', dad: 'パパは負けない！！' };
const ULTIS = ['aegis', 'arrow_rain', 'ice_orb', 'wrath', 'trap', 'feast', 'net', 'otro_papa'];
const SKILLS_BY_CLASS = { knight: ['aegis'], ranger: ['arrow_rain'], sorcerer: ['ice_orb'], priest: ['wrath'], hunter: ['trap'], chef: ['feast'], fisher: ['net'], dad: ['otro_papa'] };
// colores de lo que queda en el piso al morir
const REMAINS = { skeleton: ['#e6e6d6', '#b8b2a0'], treant: ['#6b4a2a', '#4f8a3a', '#9fd47a'], slime: ['#6fcf6f', '#9fe89f'], jelly: ['#ff7ae6', '#ffd0f4'], mushroom: ['#e05a4a', '#f0e0c0'], golem: ['#8a7a6a', '#5a5048'], crab: ['#e0553a', '#ffb08a'], stonewolf: ['#9a948a', '#6a665e'], ghost: ['#b8d8ff'], lich: ['#e6e6d6', '#7dffb0'], dragon: ['#d03030', '#ffd34a'], titan: ['#4a2a6a', '#c06bff'], leviathan: ['#2a8aff', '#7fd0ff'] };   // jefes más anchos que su lugar en la fila: se dibujan algo más atrás (solo dibujo)
const HERO_MID = GROUND_Y - 14;
const enemyMid = (boss) => GROUND_Y - (boss ? 22 : 9);
const mx = (x) => W - x;          // lógica -> pantalla (el mundo está espejado)
// Portal entre fases (solo dibujo, no toca la simulación): el grupo corre, se tira de cabeza, el portal se cierra
// y se abre otro más adelante, del que salen rodando hasta su puesto.
const PORTAL_IN = FRONT_X + 58;                                   // x lógica del portal de entrada
const PORTAL_Y = GROUND_Y - 15;
const PORTAL_LIFT = 14;                                           // en el salto mortal el portal de salida se abre en el aire
const PORTAL_STYLES = ['run', 'dive', 'leap'];                    // cada fase usa uno al azar (sin repetir el anterior)
const ramp = (v, a, b) => Math.max(0, Math.min(1, (v - a) / (b - a)));
const easeOut = (u) => 1 - (1 - u) * (1 - u);
const qrot = (a) => Math.round(a / (Math.PI / 4)) * (Math.PI / 4);   // giros de a 45°: se nota el giro sin romper tanto la grilla
const smooth = (cur, target, dt, k = 28) => cur + (target - cur) * (1 - Math.exp(-k * dt));
const rnd = (a, b) => a + Math.random() * (b - a);
const SKILL_SFX = { shield_charge: 'shield_bash', aegis: 'aegis', rapid_fire: 'shoot', arrow_rain: 'arrow_rain', fireball: 'fireball', ice_orb: 'ice_orb', blessing: 'blessing', wrath: 'wrath', frost_bolt: 'frost_bolt', trap: 'trap', frying_pan: 'frying_pan', feast: 'feast', hook: 'hook', net: 'net', upa_pedro: 'frying_pan', otro_papa: 'feast', lluvia_chalas: 'magic', vuelta_olimpica: 'wrath' };   // archivos de ElevenLabs (assets/sfx)

export class Renderer {
  constructor(canvas, game, sprites) {
    this.c = canvas;
    this.ctx = canvas.getContext('2d');
    this.ctx.imageSmoothingEnabled = false;
    this.g = game;
    this.sprites = sprites;
    this.scroll = 0;
    this.fx = new Fx();
    const fxBase = (typeof sprites?.base === 'string' ? sprites.base : 'assets/');
    this.fx.chestClosed = loadImage(fxBase + 'ui/chest/closed.png?v=' + ASSET_V);
    this.fx.chestOpen = loadImage(fxBase + 'ui/chest/open.png?v=' + ASSET_V);   // tira de 64x64: el cofre abriéndose
    // VFX PixelLab: estallidos y tajos en vez de silueta blanca
    this.fx.loadSheet('hit', fxBase + 'fx/hit_spark.png?v=' + ASSET_V, fxBase + 'fx/hit_spark.json?v=' + ASSET_V, { now: true });
    this.fx.loadSheet('slash', fxBase + 'fx/melee_slash.png?v=' + ASSET_V, fxBase + 'fx/melee_slash.json?v=' + ASSET_V, { now: true });
    this.fx.loadSheet('fire_boom', fxBase + 'fx/fire_boom.png?v=' + ASSET_V, fxBase + 'fx/fire_boom.json?v=' + ASSET_V);
    this.fx.loadSheet('mage_boom', fxBase + 'fx/mage_boom.png?v=' + ASSET_V, fxBase + 'fx/mage_boom.json?v=' + ASSET_V);
    this.fx.loadSheet('holy', fxBase + 'fx/holy_beam.png?v=' + ASSET_V, fxBase + 'fx/holy_beam.json?v=' + ASSET_V);
    this.fx.loadSheet('ice', fxBase + 'fx/ice_shatter.png?v=' + ASSET_V, fxBase + 'fx/ice_shatter.json?v=' + ASSET_V);
    this.fx.loadSheet('mage_ice', fxBase + 'fx/mage_ice.png?v=' + ASSET_V, fxBase + 'fx/mage_ice.json?v=' + ASSET_V);
    // Efectos hechos con el editor de VFX de PixelLab
    for (const k of ['bolt', 'explosion', 'heal', 'feast', 'shield', 'impact', 'shock', 'glint', 'puff', 'volt', 'ground_blast', 'pillar'])
      this.fx.loadSheet('pl_' + k, fxBase + `fx/pl_${k}.png?v=` + ASSET_V, fxBase + `fx/pl_${k}.json?v=` + ASSET_V);
    // 14/12: animaciones de poderes hechas con PixelLab (8 cuadros, más fluidas)
    for (const k of ['arrows', 'fireboom', 'iceburst', 'thunder', 'dome', 'net', 'smash', 'feast', 'holypillar', 'trapsnap'])
      this.fx.loadSheet('px_' + k, fxBase + `fx/px_${k}.png?v=` + ASSET_V, fxBase + `fx/px_${k}.json?v=` + ASSET_V);
    // 14/12: poderes normales con animación propia de PixelLab (68×68, más chicos y rápidos que las ultis)
    for (const k of ['shield_charge', 'rapid_fire', 'fireball', 'frost_bolt', 'frying_pan', 'hook', 'blessing', 'upa_pedro'])
      this.fx.loadSheet('nx_' + k, fxBase + `fx/nx_${k}.png?v=` + ASSET_V, fxBase + `fx/nx_${k}.json?v=` + ASSET_V, { now: true });
    // ultis épicas (PixelLab, 128×128 y 16 cuadros): ocupan toda la franja, del cielo al suelo
    for (const k of ['aegis', 'feast', 'arrow_rain', 'ice_orb', 'wrath', 'trap', 'net', 'otro_papa'])
      this.fx.loadSheet('ux_' + k, fxBase + `fx/ux_${k}.png?v=` + ASSET_V, fxBase + `fx/ux_${k}.json?v=` + ASSET_V, { now: true });
    this.amb = new Ambient();
    this.back = new Backdrop(); this.back.fx = this.fx;
    this.mouse = null;
    const pos = (e) => { const r = canvas.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * VIEW_H - TOP }; };
    canvas.addEventListener('mousemove', (e) => { this.mouse = pos(e); this.back.hover(this.mouse.x, this.mouse.y); });
    canvas.addEventListener('mouseleave', () => { this.mouse = null; this.back.leave(); });
    canvas.addEventListener('click', (e) => { const p = pos(e); this.back.poke(p.x, p.y); sfx.play('coin'); });
    this.sm = new WeakMap();      // x suavizada de cada enemigo
    this.born = new WeakSet();
    this.mv = new WeakMap();      // último instante en que se movió cada enemigo
    this.ph = new WeakMap();      // fase del ciclo de caminata de cada enemigo
    this.ex = new WeakMap();      // x lógica del cuadro anterior (para saber si camina)
    this.hx = [];                 // x suavizada de cada héroe
    this.recoil = new WeakMap();  // instante del último disparo de cada héroe (retroceso)
    this.stp = new WeakMap();     // pasos de enemigos pesados (temblor al pisar)
    this.banner = null;           // cartel "Fase X-Y"
    this.hpShown = new Map();
    this.as = new WeakMap();      // estado de animación por héroe/enemigo
    this.dash = new WeakMap();    // embestida (Carga de escudo)
    this.fallen = new WeakMap();  // caídos que quedan atrás
    this.side = new WeakMap();    // esquiva: paso atrás rápido
    this.hop = new WeakMap();     // saltito (sube de nivel, pasa de fase, vence a un jefe)
    this.knock = new WeakMap();   // retroceso al recibir un golpe
    this.evade = new WeakMap();   // héroe a distancia que se aleja de un enemigo encima
    this.kb = new WeakMap();      // empujón grande a un enemigo (crítico / habilidad)
    this.skid = new WeakMap();    // frenada derrapando de los que corren
    this.taunt = new WeakMap();   // gesto de provocación de cada enemigo (de vez en cuando, mientras espera)
    this.bossA = new WeakMap();   // fase de ataque previa de cada jefe (para la carga y la onda expansiva del golpe)
    this.atkPick = new WeakMap(); // qué ataque usa en cada golpe (alterna al azar entre los que tiene)
    this.engaged = true;          // ¿hay enemigos cerca? (si no, cada héroe avanza por la pantalla a su manera)
    this.advH = {};               // avance de cada héroe: { off, delay, wob }
    this.zoom = null;             // acercamiento de cámara (entrada del jefe)
    this.stepN = {};              // último paso de cada héroe (polvo al pisar)
    this.moving = false;
    this.dust = 0;
    canvas.width = W;
    canvas.height = VIEW_H;
    this.vignette = this.makeVignette();
    this.bind();
  }

  makeVignette() {
    const c = document.createElement('canvas');
    c.width = W; c.height = VIEW_H;
    const x = c.getContext('2d');
    const g = x.createRadialGradient(W / 2, VIEW_H / 2, VIEW_H * 0.55, W / 2, VIEW_H / 2, W * 0.62);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.45)');
    x.fillStyle = g; x.fillRect(0, 0, W, VIEW_H);
    return c;
  }

  setAnim(obj, name, t0) { this.as.set(obj, { name, t0 }); }

  // ---------- eventos del motor -> efectos ----------
  bind() {
    const g = this.g, fx = this.fx;
    g.on('attack', (a) => {
      this.petsOnAttack(a);
      const h = g.s.heroes[a.hero];
      if (h) {
        // el Cocinero alterna golpe y sartenazo (con el Caballero al lado se veían iguales)
        let an = 'attack';
        if (a.cls === 'chef' && this.sprites.hasAnim('chef', 'attack2')) { this.chefAlt = !this.chefAlt; if (this.chefAlt) an = 'attack2'; }
        // los que disparan arrancan la animación ya cerca del cuadro en que sueltan el tiro, así el proyectil sale cuando el arma dispara
        const LEAD = { ranger: 0.14, priest: 0.14, sorcerer: 0.14, hunter: 0.18 };
        this.setAnim(h, an, g.time - (LEAD[a.cls] || 0));
        if (CLASSES[a.cls].reach >= 60) this.recoil.set(h, g.time);
        else if (!this.dash.get(h) && a.tx - a.x > 16 && a.cls !== 'dad') {   // se arrima al enemigo y vuelve; cada uno a su manera (antes el Caballero y el Cocinero se movían igual)
          const gap = a.tx - a.x - 12, back = Math.max(0, FRONT_X - a.x);   // los que van atrás recorren más para llegar al enemigo
          if (a.cls === 'knight') this.dash.set(h, { t0: g.time, dist: Math.min(36 + back, gap), wind: 0.24, hold: 0.46, back: 0.34 });          // paso pesado: avanza despacio, planta el escudo y vuelve con calma
          else if (a.cls === 'chef') this.dash.set(h, { t0: g.time, dist: Math.min(24 + back, gap), wind: 0.07, hold: 0.2, back: 0.14, arc: 7 });   // saltito ligero con rebote, rápido de ida y vuelta
          else this.dash.set(h, { t0: g.time, dist: Math.min(30 + back, gap), wind: 0.1 });
        }
      }
      this.onAttack(a);
    });
    // el otro papá (Yoel, la ulti del Padre de Pedro) pega por su cuenta
    g.on('summonHit', (e) => {
      const sm = (g.summons || []).find((s) => s.owner === e.owner); if (sm) sm.hitT = g.time;
      const tx = mx(e.tx), ty = enemyMid(false);
      fx.arc(tx + 2, ty, Math.PI, { r: 10, color: '#ffd9a0', w: 2, span: 2, life: 0.18 });
      fx.play('slash', tx - 2, ty, { scale: 0.55 });
      fx.burst(tx, ty, 6, { speed: 50, angle: Math.PI, spread: 1.8, colors: ['#ffffff', '#ffd9a0', '#e8a46a'], life: 0.3, gravity: 60 });
      if (e.crit) fx.pop('¡CRÍTICO!', tx, ty - 14, '#ffe27a');
      sfx.play(e.crit ? 'crit' : 'hit', 0.7);
    });
    // Presentación del jefe: el grupo no está mientras tanto y después entra corriendo
    g.on('heroesout', () => { this.heroHidden = true; this.entry = null; });
    g.on('heroesin', () => {
      this.heroHidden = false; this.entry = { t0: g.time };
      Object.values(this.petSt || {}).forEach((st) => { st.x = -50; });
    });
    g.on('portal', () => {
      this.portalFlashed = false; this.portalOnce = new Set(); this.portalSt = {};
      if (g.depart && g.depart.s === 10) {   // le ganaron al jefe: festejan y se teletransportan al acto siguiente
        this.portalStyle = 'beam';
        // festejo largo (~4 s): repiten la pose de victoria (o un saltito) varias veces antes de irse
        [1.0, 2.0, 3.0, 4.0].forEach((sec) => setTimeout(() => g.s.heroes.forEach((h, i) => { if (g.rt[i]?.dead) return; if (this.sprites.hasAnim(h.cls, 'victory')) this.setAnim(h, 'victory', g.time + i * 0.08); else this.hop.set(h, { t0: g.time + i * 0.08, h: 6 }); }), sec * 1000));
        // pantallazo de anime: uno de los héroes festeja gritando en japonés, con la voz de su presentación
        setTimeout(() => this.victoryCut(), 900);
        g.heroOrder().forEach((i, k) => { const hx = mx(g.heroX(i)); for (let n = 0; n < 6; n++) fx.later(0.15 + k * 0.1 + n * 0.12, () => fx.burst(hx, 4, 8, { speed: 30, angle: Math.PI / 2, spread: 1.4, colors: ['#ffe27a', '#ff6a8a', '#7fd0ff', '#9cff6a', '#ffffff'], life: 1.2, gravity: 50, drag: 1.2, size: 1 })); });   // papel picado
      } else {
        const opts = PORTAL_STYLES.filter((s) => s !== this.lastStyle);
        this.portalStyle = this.lastStyle = opts[Math.floor(Math.random() * opts.length)];
      }
    });
    g.on('arrive', () => { this.portalFlashed = false; this.portalOnce = new Set(); this.portalSt = {}; this.portalStyle = this.lastStyle = 'leap'; });   // primer héroe: cae del portal
    g.on('levelup', (h) => this.hop.set(h, { t0: g.time, h: 7 }));
    // al pasar de fase: saltito y, si el héroe tiene, su animación de festejo
    g.on('stage', () => g.s.heroes.forEach((h, i) => { if (this.sprites.hasAnim(h.cls, 'victory')) this.setAnim(h, 'victory', g.time + i * 0.08); else this.hop.set(h, { t0: g.time + i * 0.08, h: 5 }); }));
    g.on('barrageHit', (b) => {   // Lluvia verde: una chala cae del cielo sobre el enemigo y estalla en hojas y humo
      if (!this.fx.on) return;
      const fx = this.fx, tx = mx(b.tx), ty = enemyMid(b.boss), x0 = tx + rnd(-26, 26), y0 = ty - rnd(110, 150);
      fx.projectile({ kind: 'leaf', x0, y0, x1: tx, y1: ty, arc: 0, size: 22, spin: rnd(7, 14), v: Math.random() < 0.5 ? 0 : 1, dur: 0.34, onHit: () => {
        for (let k = 0; k < 6; k++) fx.add({ x: tx + rnd(-4, 4), y: ty + rnd(-4, 4), vx: rnd(-46, 46), vy: -rnd(18, 50), ay: 110, life: rnd(0.5, 0.9), size: 2, shape: 'leaf', ph: Math.random() * 6, spin: rnd(-9, 9), px: 10 });
        fx.burst(tx, ty - 2, 4, { speed: 20, colors: ['#cfd8d2', '#8a948f', '#9be39a'], life: 0.7, gravity: -14, size: 2, shape: 'puff' });
        fx.ring(tx, GROUND_Y + 1, { r1: 12, color: '#3fbf4a', life: 0.3, width: 2 });
        if (b.crit) fx.burst(tx, ty - 2, 5, { speed: 55, colors: ['#ffea00', '#ffffff'], shape: 'star', size: 2, life: 0.35, glow: true });
      } });
    });
    g.on('barrageFinale', (b) => {   // Lluvia verde: la hoja gigante cae sobre el grupo de enemigos y estalla en área
      if (!this.fx.on) return;
      const fx = this.fx, tx = mx(b.tx), ty = GROUND_Y - 14, xs = b.targets.map((t) => mx(t.x));
      fx.projectile({ kind: 'leaf', x0: tx, y0: -60, x1: tx, y1: ty, arc: 0, size: 72, spin: 2.2, v: 0, dur: 0.5, onHit: () => {
        fx.flash('#d8ffd0', 0.14); fx.shake(1.6); sfx.play('boom');
        fx.ring(tx, GROUND_Y + 1, { r1: 44, color: '#3fbf4a', life: 0.55, width: 4 });
        fx.later(0.06, () => fx.ring(tx, GROUND_Y + 1, { r1: 74, color: '#9be39a', life: 0.55, width: 3 }));
        fx.later(0.12, () => fx.ring(tx, GROUND_Y + 1, { r1: 104, color: '#3fbf4a', life: 0.5, width: 2 }));
        for (let k = 0; k < 22; k++) fx.add({ x: tx + rnd(-16, 16), y: ty + rnd(-10, 6), vx: rnd(-110, 110), vy: -rnd(30, 110), ay: 150, life: rnd(0.7, 1.3), size: 3, shape: 'leaf', ph: Math.random() * 6, spin: rnd(-9, 9), px: 14 });
        for (let k = 0; k < 12; k++) fx.add({ x: tx + rnd(-22, 22), y: GROUND_Y - rnd(0, 14), vx: rnd(-50, 50), vy: -rnd(6, 30), life: rnd(0.8, 1.4), size: 3, color: k % 3 ? '#cfd8d2' : '#9be39a', shape: 'puff' });
        xs.forEach((x) => { fx.burst(x, ty, 6, { speed: 55, colors: ['#3fbf4a', '#7be06a', '#ffffff'], life: 0.4, gravity: 40, size: 2, shape: 'leaf' }); fx.ring(x, GROUND_Y + 1, { r1: 16, color: '#3fbf4a', life: 0.35, width: 2 }); });
        if (b.crit) fx.burst(tx, ty, 8, { speed: 70, colors: ['#ffea00', '#ffffff'], shape: 'star', size: 2, life: 0.4, glow: true });
      } });
    });
    g.on('formStart', ({ i, x }) => {   // Apertura 2009: se vuelve El Taladro (después del corte de cine de la ulti)
      const f = this.fx, sx = mx(x);
      setTimeout(() => {
        f.flash('#d8ffd8', 0.22); f.shake(1.4); sfx.play('wrath');
        f.beam(sx, '#3ec46d', true);   // columna de luz, como un reflector de cancha
        f.ring(sx, GROUND_Y + 1, { r1: 34, color: '#3ec46d', life: 0.6, width: 3 });
        f.later(0.08, () => f.ring(sx, GROUND_Y + 1, { r1: 54, color: '#ffffff', life: 0.55, width: 2 }));
        f.later(0.16, () => f.ring(sx, GROUND_Y + 1, { r1: 78, color: '#3ec46d', life: 0.6, width: 2 }));
        // papelitos de cancha: verde y blanco, como en un festejo
        for (let k = 0; k < 46; k++) f.later(k * 0.012, () => f.add({ x: sx + rnd(-70, 70), y: GROUND_Y - rnd(40, 70), vx: rnd(-26, 26), vy: rnd(-30, 10), ay: 60, life: rnd(1.1, 1.9), size: 2, color: k % 2 ? '#3ec46d' : '#ffffff', drag: 0.8 }));
      }, 1250);
    });
    g.on('formFinale', (b) => {   // Apertura 2009: al terminar cae una copa gigante sobre los enemigos
      if (!this.fx.on) return;
      const f = this.fx, tx = mx(b.tx), xs = b.targets.map((t) => mx(t.x));
      f.projectile({ kind: 'cup', x0: tx, y0: -70, x1: tx, y1: GROUND_Y, size: 72, dur: 0.55, onHit: () => {
        f.flash('#fff3b0', 0.2); f.shake(2); sfx.play('boom');
        f.ring(tx, GROUND_Y + 1, { r1: 46, color: '#ffd34a', life: 0.55, width: 4 });
        f.later(0.06, () => f.ring(tx, GROUND_Y + 1, { r1: 78, color: '#ffffff', life: 0.5, width: 3 }));
        f.later(0.12, () => f.ring(tx, GROUND_Y + 1, { r1: 110, color: '#3ec46d', life: 0.5, width: 2 }));
        f.burst(tx, GROUND_Y - 20, 22, { speed: 95, colors: ['#ffd34a', '#fff3b0', '#ffffff'], shape: 'star', size: 2, life: 0.6, gravity: 60, glow: true });
        for (let k = 0; k < 40; k++) f.later(k * 0.01, () => f.add({ x: tx + rnd(-60, 60), y: GROUND_Y - rnd(30, 70), vx: rnd(-40, 40), vy: -rnd(20, 90), ay: 120, life: rnd(1.0, 1.7), size: 2, color: k % 2 ? '#3ec46d' : '#ffffff', drag: 0.6 }));
        xs.forEach((x) => { f.burst(x, GROUND_Y - 14, 7, { speed: 60, colors: ['#ffd34a', '#ffffff'], life: 0.4, gravity: 50, size: 2, glow: true }); f.ring(x, GROUND_Y + 1, { r1: 18, color: '#ffd34a', life: 0.35, width: 2 }); });
        if (b.crit) f.burst(tx, GROUND_Y - 20, 8, { speed: 70, colors: ['#ffea00', '#ffffff'], shape: 'star', size: 2, life: 0.4, glow: true });
      } });
    });
    g.on('formEnd', ({ x }) => {   // vuelve a ser el especialista: nube de humo y hojas que se llevan el viento
      const f = this.fx, sx = mx(x);
      for (let k = 0; k < 8; k++) f.add({ x: sx + rnd(-6, 6), y: HERO_MID - rnd(0, 10), vx: rnd(-50, 50), vy: -rnd(10, 40), ay: 40, life: rnd(0.8, 1.3), size: 2, shape: 'leaf', ph: Math.random() * 6, spin: rnd(-6, 6), px: 12 });
      f.ring(sx, GROUND_Y + 1, { r1: 24, color: '#cfd8d2', life: 0.45, width: 2 });
      f.flash('#e8ffe8', 0.08);
    });
    g.on('formHit', (b) => {   // Humo helado: una bola de humo helado que deja estela y congela en una nube de escarcha
      const hh = g.s.heroes[b.i]; if (hh) this.setAnim(hh, 'attack', g.time);
      if (!this.fx.on) return;
      const f = this.fx, sx = mx(b.x) + 4, sy = HERO_MID - 4, tx = mx(b.tx), ty = enemyMid(b.boss), dist = Math.hypot(tx - sx, ty - sy);
      f.projectile({ kind: 'ice', r: 3, x0: sx, y0: sy, x1: tx, y1: ty, dur: Math.max(0.1, dist / 230), onHit: () => {   // un rayito de hielo (antes era un cuadrado gris que parecía una roca)
        f.play('ice', tx, ty, { scale: 0.5 });
        f.burst(tx, ty, 10, { speed: 50, colors: ['#ffffff', '#7fd0ff', '#cfeeff'], life: 0.5, gravity: 30, size: 1, shape: 'star', glow: true });
        f.ring(tx, GROUND_Y + 1, { r1: 18, color: '#7fd0ff', life: 0.4, width: 2 });
        if (b.crit) f.burst(tx, ty - 2, 5, { speed: 55, colors: ['#ffea00', '#ffffff'], shape: 'star', size: 2, life: 0.35, glow: true });
      } });
    });
    g.on('skill', (s) => {
      const h = g.s.heroes[s.hero];
      if (h) {
        const key = h.cls;
        const prefer = ({ shield_charge: 'charge', frying_pan: 'attack2', fireball: 'cast', ice_orb: 'cast', blessing: 'cast', wrath: 'cast', trap: 'trap', rapid_fire: 'shoot', arrow_rain: 'shoot', hook: 'cast', frost_bolt: 'shoot', aegis: 'cast', feast: 'cast', net: 'cast', otro_papa: 'cast', upa_pedro: 'cast', lluvia_chalas: 'cast', vuelta_olimpica: 'cast', trap: 'cast', frost_bolt: 'attack' }[s.id]) || 'attack';
        const anim = this.sprites.hasAnim(key, prefer) ? prefer : (this.sprites.hasAnim(key, 'attack2') ? 'attack2' : 'attack');
        // ulti: primero el corte de cine (con la acción en pausa) y recién al volver estalla el poder en el campo
        if (ULTIS.includes(s.id) && this.ultiCut(s.id, CLASSES[h.cls].color)) {
          setTimeout(() => { this.setAnim(h, anim, g.time); this.onSkill(s); }, 1250);
          return;
        }
        this.setAnim(h, anim, g.time);
      }
      this.onSkill(s);
    });
    // los nuevos de cada acto
    g.on('emerge', ({ x }) => { const sx = mx(x); fx.burst(sx, GROUND_Y, 14, { speed: 55, angle: -Math.PI / 2, spread: 1.3, colors: ['#ffd34a', '#ff8a2a', '#5a3a2a', '#ffffff'], life: 0.6, gravity: 110, glow: true, size: 1 }); fx.ring(sx, GROUND_Y + 1, { r1: 16, color: '#ff8a2a', life: 0.35, width: 2 }); fx.shake(0.8); sfx.play('boom'); });
    // pasiva del fantasmita: se acerca al compañero y le deja unas chispitas verdes
    g.on('ghostAid', ({ from, to }) => {
      const h = g.s.heroes[from], fl = h && this.fallen.get(h);
      if (!fl) return;
      fl.aid = { t: g.time, x: g.heroX(to) };
      fx.later(0.5, () => { const sx = mx(g.heroX(to)); for (let k = 0; k < 6; k++) fx.add({ x: sx + rnd(-5, 5), y: HERO_MID + rnd(-6, 6), vx: rnd(-4, 4), vy: -rnd(8, 16), life: 0.7, color: k % 2 ? '#9affc0' : '#e8fff0', glow: true, size: 1, drag: 1 }); });
    });
    g.on('pounce', ({ x }) => { const sx = mx(x); fx.burst(sx, GROUND_Y - 10, 10, { speed: 40, spread: Math.PI * 2, colors: ['#e8c060', '#c08a3a', '#8a6a2a'], life: 0.5, gravity: 80, size: 1 }); });
    g.on('ink', ({ x }) => { const sx = mx(x); fx.burst(sx, HERO_MID, 9, { speed: 35, spread: Math.PI * 2, colors: ['#14101c', '#2a1a3a', '#4a2a5a'], life: 0.7, gravity: 60, size: 2 }); });
    g.on('revive', ({ i }) => {   // vuelve el caído al pasar de fase: baja una luz sobre él
      const sx = mx(g.heroX(i));
      fx.ring(sx, GROUND_Y + 1, { r1: 16, color: '#fff7b0', life: 0.5, width: 2 });
      fx.sparkle(sx, HERO_MID, ['#ffffff', '#fff7b0', '#7fd0ff'], 12, 24);
      for (let k = 0; k < 8; k++) fx.later(k * 0.03, () => fx.add({ x: sx + rnd(-4, 4), y: GROUND_Y - 40, vy: 120, life: 0.3, color: '#fff7b0', glow: true, size: 1 }));
      sfx.play('heal');
    });
    g.on('dodgeHero', ({ i, x }) => {   // paso al costado con estela, sin daño
      sfx.play('dodge', 0.7);
      const h = g.s.heroes[i];
      if (!h || g.rt[i]?.dead) return;
      this.side.set(h, g.time);
      if (this.sprites.hasAnim(h.cls, 'dodge')) this.setAnim(h, 'dodge', g.time);
      fx.pop('¡Esquiva!', mx(x), GROUND_Y - 44, '#bfe8ff');
      fx.burst(mx(x), GROUND_Y, 4, { speed: 18, angle: -Math.PI / 2, spread: 2.2, colors: ['#c8bca0', '#e8dcc0'], life: 0.3, drag: 3, size: 1 });
    });
    g.on('hitHero', ({ i, x }) => {
      const sx = mx(x), h = g.s.heroes[i];
      if (h && !g.rt[i].dead) {
        const block = this.sprites.hasAnim(h.cls, 'block') && Math.random() < 0.5;
        this.setAnim(h, block ? 'block' : 'hit', g.time); if (!block) this.knock.set(h, g.time);
        if (block) fx.burst(sx - 4, HERO_MID - 2, 6, { speed: 40, angle: Math.PI, spread: 1.4, colors: ['#ffffff', '#cfe0ff'], life: 0.25, size: 1 });
      }
      fx.burst(sx, HERO_MID, 5, { speed: 45, angle: 0, spread: 1.6, colors: ['#ff5a5a', '#ffb0b0', '#ffe0e0'], life: 0.35, gravity: 80 });
      fx.starburst(sx, HERO_MID, { n: 6, len: 10, colors: ['#ff8a8a', '#ffffff'], life: 0.16 });
      fx.shake(0.35); sfx.play('hurt');
    });
    g.on('hitEnemy', ({ x, kind, boss, crit, type, dmg }) => {
      const sx = mx(x), my = enemyMid(boss);
      if (crit || type !== 'phys' && dmg > 0) { const e = g.enemies.find((q) => Math.abs(q.x - x) < 1); if (e) this.kb.set(e, { t0: g.time, d: (boss ? 3 : 8) * (crit ? 1.5 : 1) }); }
      const tint = ({ fire: ['#ff9a2a', '#ffd34a'], cold: ['#7fd0ff', '#cfeeff'], light: ['#ffe27a', '#fff7b0'], chaos: ['#e07bff', '#ff4ad0'], phys: ['#9cff6a', '#e8ffd0'] }[type]) || ['#9cff6a', '#ffffff'];
      fx.play('hit', sx, my, { scale: boss ? 0.7 : 0.5 });
      fx.starburst(sx, my, { n: crit ? 12 : 7, len: crit ? 16 : 10, colors: [tint[0], '#ffffff', tint[1]], life: 0.18 });
      fx.burst(sx, my, crit ? 10 : 5, { speed: crit ? 55 : 36, colors: tint, life: 0.28, gravity: 40, glow: true, size: 1 });
      if (crit) fx.arc(sx, my, Math.PI, { r: 9, color: '#ffea00', w: 2, span: 2.2, life: 0.16 });
    });
    g.on('kill', (k) => {
      this.onKill(k); this.back.flare();
      for (const p of Object.values(this.petSt || {})) if (Math.random() < 0.35) { p.hop = 0.35; p.cheer = 0.72; }
      this.petsOnKill(k);
    });
    g.on('drop', (p) => {
      const it = p?.it || p;
      if (p?.x == null || !it) return;
      fx.chest(p.x, it.rarity >= 3 ? RARITIES[it.rarity].color : (CHESTS[p.chest] || CHESTS.normal).color);
      const act = g.activePets(), bat = act.find((k) => PET_INFO[k]?.bonus === 'dropP');
      const pet = this.petSt?.[bat || act[0]];               // Murci (botín) va a buscarlo; si no está, la primera
      if (pet && !pet.fetch) pet.fetch = { x: p.x, t0: g.time };
    });
    g.on('enemyAttack', (e) => this.onEnemyAttack(e));
    // los diez nuevos: chamán que cura, nigromante que invoca, mago que se teletransporta, jabalí que embiste, sirena que canta
    g.on('enemyHeal', ({ from, x }) => { const a = mx(from), b = mx(x); fx.projectile({ kind: 'bolt', x0: a, y0: GROUND_Y - 14, x1: b, y1: GROUND_Y - 10, dur: 0.3, onHit: () => fx.sparkle(b, GROUND_Y - 10, ['#7aff5a', '#e8fff0'], 8, 18) }); });
    g.on('summon', ({ x }) => { const sx = mx(x); fx.ring(sx, GROUND_Y + 1, { r1: 14, color: '#7aff8a', life: 0.5, width: 2 }); fx.burst(sx, GROUND_Y, 10, { speed: 30, angle: -Math.PI / 2, spread: 1.2, colors: ['#7aff8a', '#2a5a2a', '#e8e8d0'], life: 0.6, gravity: 40, size: 1 }); });
    g.on('blink', ({ from, x }) => { [from, x].forEach((p) => { const sx = mx(p); fx.ring(sx, GROUND_Y - 8, { r1: 12, color: '#c06bff', life: 0.35, width: 2 }); fx.sparkle(sx, GROUND_Y - 10, ['#c06bff', '#ffffff'], 7, 16); }); });
    g.on('jam', ({ x }) => { const sx = mx(x); for (let k = 0; k < 4; k++) fx.add({ x: sx + rnd(-5, 5), y: GROUND_Y - rnd(10, 22), vx: rnd(-14, 14), vy: -rnd(8, 18), life: 0.6, color: '#f4f4f8', size: 1, gravity: 30 }); });
    g.on('split', ({ x }) => { const sx = mx(x); fx.burst(sx, GROUND_Y - 6, 12, { speed: 40, spread: Math.PI * 2, colors: ['#5aff7a', '#e8fff0', '#1a6a2a'], life: 0.45, drag: 2, size: 1 }); });
    g.on('charge', ({ x }) => { const sx = mx(x); fx.burst(sx + 6, GROUND_Y, 10, { speed: 50, angle: 0, spread: 0.7, colors: ['#b8a88a', '#d8c8a8'], life: 0.4, drag: 3, size: 1 }); fx.shake(0.9); });
    g.on('song', ({ x }) => { const sx = mx(x); for (let k = 0; k < 3; k++) fx.later(k * 0.1, () => fx.add({ x: sx + rnd(-6, 6), y: GROUND_Y - 22, vy: -12, vx: rnd(-6, 6), life: 0.7, color: '#3ad0b0', glow: true, size: 1, shape: 'star' })); });
    // el élite Explosivo revienta al morir
    g.on('eliteBoom', ({ x }) => { const sx = mx(x); fx.ring(sx, GROUND_Y + 1, { r1: 34, color: '#ff9a2a', life: 0.45, width: 3 }); fx.burst(sx, GROUND_Y - 8, 18, { speed: 70, spread: Math.PI * 2, colors: ['#ff9a2a', '#ffd34a', '#ffffff', '#5a3a2a'], life: 0.5, glow: true, drag: 2, size: 2 }); fx.flash('#ff9a2a', 0.25); fx.shake(1.6); sfx.play('boom'); });
    g.on('heal', ({ x }) => {
      const sx = mx(x);
      fx.play('pl_heal', sx, GROUND_Y + 1, { scale: 0.26 });
      fx.sparkle(sx, HERO_MID, ['#5dff8a', '#c8ffd8', '#fff7b0'], 7, 26);
      fx.ring(sx, GROUND_Y + 1, { r1: 14, color: '#5dff8a', life: 0.45 });
      sfx.play('heal');
    });
    g.on('levelfx', ({ x }) => {
      const sx = mx(x);
      fx.play('pl_pillar', sx, GROUND_Y + 1, { scale: 0.2 });
      fx.ring(sx, GROUND_Y + 1, { r1: 26, color: '#ffe27a', life: 0.55, width: 2 });
      fx.sparkle(sx, HERO_MID, ['#ffe27a', '#ffffff', '#7fd0ff'], 12, 36);
      fx.pop('¡NIVEL!', sx, GROUND_Y - 34, '#ffe27a');
      fx.flash('#ffe9a8', 0.18); sfx.play('level');
    });
    g.on('leader', ({ x }) => { const sx = Math.max(30, Math.min(W - 30, mx(x))); fx.pop('¡LÍDER!', sx, 18, '#ffd34a'); fx.starburst(sx, 22, { n: 10, len: 18, colors: ['#ffd34a', '#fff3c4'], life: 0.45 }); sfx.play('legend'); });
    g.on('boss', () => { this.zoom = { t0: g.time, dur: 1.6, k: 0.1 }; fx.chroma(W / 2, GROUND_Y, 60, 0.7); fx.starburst(W / 2, 24, { n: 18, len: 40, colors: ['#ff9a3a', '#ffe27a', '#ff4a6a'], life: 0.6 }); fx.pop('¡JEFE!', W / 2, 26, '#ff9a3a'); fx.shake(2.2); fx.flash('#ff6a2a', 0.22); sfx.play('boss'); });
    g.on('wipe', () => { fx.flash('#ff2a2a', 0.35); sfx.play('wipe'); });
    g.on('achievement', () => sfx.play('ach'));
  }

  // El cuerpo a cuerpo corre hasta el enemigo, golpea y vuelve a su puesto.
  lungeAt(hero, x, tx) {
    if (!hero) return;
    const far = (tx - x) > 18;
    const dist = Math.max(far ? 34 : 16, Math.min(96, (tx - x) - 2));
    // el Padre de Pedro da un paso corto y pega con el nene en brazos (la animación ya trae su propia embestida)
    const dad = hero.cls === 'dad';
    this.dash.set(hero, dad ? { t0: this.g.time, dist: Math.min(dist, 22 + Math.max(0, FRONT_X - x)), wind: 0.1 } : { t0: this.g.time, dist, wind: 0.2 });   // en segunda o tercera fila tiene que dar más pasos para llegar
    this.setAnim(hero, 'attack', this.g.time + (dad ? 0.05 : 0.2));
  }

  onAttack(a) {
    const fx = this.fx, sx = mx(a.x), sy = HERO_MID, tx = mx(a.tx), ty = enemyMid(a.boss);
    const dir = Math.atan2(ty - sy, tx - sx), dist = Math.hypot(tx - sx, ty - sy);
    const slash = (color, r, n = 7) => {
      for (let i = 0; i < n; i++) {
        const t = (i / (n - 1) - 0.5) * 2.2;
        fx.add({ x: tx + Math.cos(dir + t) * r * -1 + 2, y: ty + Math.sin(dir + t * 1.4) * r * 0.7, life: 0.16, size: 2, color, glow: true, drag: 0 });
      }
    };
    const hit = (colors, n, speed, extra = {}) => { fx.burst(tx, ty, n, { speed, angle: dir, spread: 1.8, colors, life: 0.3, gravity: 60, ...extra }); this.flourish(tx, ty, colors, a.crit ? 1.7 : 1, dir); };
    const crit = () => {
      if (!a.crit) return;
      fx.burst(tx, ty - 2, 6, { speed: 60, colors: ['#ffea00', '#ffffff'], shape: 'star', size: 2, life: 0.4, glow: true });
      fx.shake(0.9);
    };
    const atlas = this.sprites.hasAnim(a.cls, 'attack');   // con atlas, el destello del arma ya viene dibujado
    if (CLASSES[a.cls].reach < 60) this.lungeAt(g_hero(this, a.hero), a.x, a.tx);   // (el Padre de Pedro salta en arco, ver lungeAt)
    switch (a.cls) {
      case 'knight':
        if (!atlas) slash('#cfe4ff', 7);
        fx.play('slash', tx - 2, ty, { scale: 0.55 });
        hit(['#ffffff', '#9fb4cf', '#5c7599'], 5, 50); crit(); sfx.play(a.crit ? 'crit' : 'hit'); break;
      case 'ranger':
        fx.projectile({ kind: 'arrow', x0: sx - 6, y0: sy, x1: tx, y1: ty, dur: Math.max(0.07, dist / 340), onHit: () => { hit(['#e8e0c0', '#ffffff'], 4, 40); crit(); sfx.play(a.crit ? 'crit' : 'hit'); } });
        sfx.play('shoot'); break;
      case 'hunter':   // El especialista 420: cada tiro es una chala (hoja de cannabis) que va girando, con un poco de humo
        fx.projectile({ kind: 'leaf', size: 16, spin: 12, v: Math.random() < 0.5 ? 0 : 1, x0: sx - 6, y0: sy - 8, x1: tx, y1: ty, arc: 6, dur: Math.max(0.12, dist / 230), onHit: () => {
          for (let k = 0; k < 4; k++) fx.add({ x: tx + rnd(-3, 3), y: ty + rnd(-3, 3), vx: rnd(-34, 34), vy: -rnd(10, 36), ay: 90, life: rnd(0.4, 0.7), size: 2, shape: 'leaf', ph: Math.random() * 6, spin: rnd(-9, 9), px: 8 });
          fx.burst(tx, ty - 2, 3, { speed: 18, colors: ['#cfd8d2', '#8a948f'], life: 0.5, gravity: -12, size: 2, shape: 'puff' });
          crit(); sfx.play(a.crit ? 'crit' : 'hit');
        } });
        for (let k = 0; k < 2; k++) fx.later(k * 0.05, () => fx.add({ x: sx - 4 + k * 3, y: sy - 10 - k * 2, vx: 10, vy: -8, life: 0.5, size: 1.5, color: '#cfd8d2', shape: 'puff' }));
        sfx.play('whip'); break;
      case 'sorcerer':
        fx.projectile({ kind: 'aqua', r: 4, arc: 10, x0: sx - 4, y0: sy - 6, x1: tx, y1: ty, dur: Math.max(0.16, dist / 190), onHit: () => {
          fx.play('mage_boom', tx, ty + 4, { scale: a.aoe ? 0.42 : 0.32, tint: 'hue-rotate(-70deg) saturate(1.2)' });
          fx.ring(tx, GROUND_Y + 1, { r1: a.aoe ? 26 : 16, color: '#3ad0c0', life: 0.4, width: 2 });
          fx.burst(tx, ty, 14, { speed: 70, colors: ['#3ad0c0', '#aaf5ec', '#0a5a5a', '#ffffff'], life: 0.45, gravity: 20, glow: true, size: 2 });
          fx.shake(a.crit ? 1.6 : 0.7); crit(); sfx.play(a.crit ? 'crit' : 'boom', 0.6);
        } });
        sfx.play('magic'); break;
      case 'chef':
        // El sartenazo cae cuando llega la embestida, no en el aire.
        fx.later(0.16, () => {
          fx.arc(tx + 2, ty, dir + Math.PI, { r: 11, color: '#f4f1e8', w: 2, span: 2.2, life: 0.2 });
          fx.play('slash', tx - 2, ty, { scale: 0.62 });
          fx.ring(tx, GROUND_Y + 1, { r1: 14, color: '#f2c14e', life: 0.28, width: 2 });
          hit(['#ffffff', '#f4f1e8', '#f2c14e', '#6a4a28'], 8, 55);
          crit(); sfx.play(a.crit ? 'crit' : 'pan');
        });
        break;
      case 'dad':
        // papá da el paso y pega con el nene en brazos
        fx.later(0.2, () => {
          fx.arc(tx + 2, ty, dir + Math.PI, { r: 10, color: '#ffd9a0', w: 2, span: 2, life: 0.18 });
          fx.play('slash', tx - 2, ty, { scale: 0.55 });
          hit(['#ffffff', '#ffd9a0', '#e8a46a'], 7, 50);
          crit(); sfx.play(a.crit ? 'crit' : 'hit');
        });
        break;
      case 'fisher':
        fx.projectile({ kind: 'hook', x0: sx - 2, y0: sy - 6, x1: tx, y1: ty, dur: Math.max(0.2, dist / 200), onHit: () => {
          fx.burst(tx, GROUND_Y - 2, 10, { speed: 22, angle: -Math.PI / 2, spread: 1.6, colors: ['#1a6a9a', '#7fd0ff', '#ffffff'], life: 0.45, gravity: 70, size: 2 });
          crit(); sfx.play(a.crit ? 'crit' : 'hit');
        } });
        sfx.play('whip'); break;
      case 'priest':
        fx.projectile({ kind: 'ray', x0: sx - 4, y0: sy - 8, x1: tx, y1: ty, dur: Math.max(0.12, dist / 280), onHit: () => {
          fx.starburst(tx, ty, { n: 8, len: 10, colors: ['#fff6c8', '#ffe27a'], life: 0.2 });
          fx.ring(tx, GROUND_Y + 1, { r1: 10, color: '#fff6c8', life: 0.3, width: 1 });
          crit(); sfx.play(a.crit ? 'crit' : 'hit', 0.7);
        } });
        sfx.play('holy', 0.7); break;
    }
  }

  // Cartel "Fase 1-5" que baja desde arriba al aparecer el portal
  drawBanner(dt) {
    const b = this.banner; if (!b) return;
    b.t += dt;
    if (b.t > b.life) { this.banner = null; return; }
    // letra chica (6 px) en una cinta fina pegada al borde de arriba, que baja apenas y se va desvaneciendo
    const { ctx } = this, k = b.t / b.life, slide = Math.min(1, b.t / 0.2), fade = k > 0.45 ? Math.max(0, 1 - (k - 0.45) / 0.55) : 1;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    const w = tinySprite(b.text, '#ffe27a').width + 2;
    ctx.globalAlpha = fade;
    const ban = this.sprites.ensure('ui_banner');
    if (ban?.ok) {
      // cinta dorada de PixelLab en 3 partes (puntas con volutas + centro estirado), arriba de todo (en el cielo extra)
      const img = ban.img, cap = 15, mid = img.width - cap * 2, bw = w + 8, y = snap(-TOP - 14 + slide * 16), x = snap(W / 2 - bw / 2);
      ctx.drawImage(img, 0, 0, cap, img.height, x - cap, y, cap, img.height);
      ctx.drawImage(img, cap, 0, mid, img.height, x, y, bw, img.height);
      ctx.drawImage(img, img.width - cap, 0, cap, img.height, x + bw, y, cap, img.height);
      tinyText(ctx, b.text, Math.round(W / 2), y + 7, '#ffe27a');
    } else {
      const x = snap(W / 2 - w / 2), y = snap(-TOP - 9 + slide * 12);
      ctx.fillStyle = '#05081c'; ctx.fillRect(x - 2, y - 1, w + 4, 11);
      ctx.fillStyle = '#d0b070'; ctx.fillRect(x - 1, y + 9, w + 2, 1);
      ctx.fillStyle = '#0a1230'; ctx.fillRect(x - 1, y, w + 2, 9);
      tinyText(ctx, b.text, Math.round(W / 2), y + 5, '#ffe27a');
    }
    ctx.restore();
  }

  // Remate visual de un impacto: estallido radial + media luna (como el video de referencia, sin silueta blanca)
  flourish(x, y, colors, k = 1, dir = 0) {
    const fx = this.fx, c = colors.length ? colors : ['#9cff6a'];
    fx.starburst(x, y, { n: 7 + Math.round(5 * k), len: 8 * k + 5, colors: [c[0], '#ffffff', c[c.length - 1]], life: 0.2 });
    fx.arc(x, y, dir + Math.PI, { r: 8 * k, color: c[0], w: 2, span: 2.1, life: 0.18 });
    fx.burst(x, y, Math.round(4 * k) + 2, { speed: 28 * k, colors: [c[0], '#ffffff'], life: 0.22, glow: true, gravity: 20, size: 1 });
    if (k >= 1.4) fx.chroma(x, GROUND_Y + 1, 14 * k, 0.35);
  }

  // Ataques de los enemigos: cada tipo tiene su propio golpe (garras, tajo, fuego, caos...)
  onEnemyAttack({ kind, boss, x, hx, ranged }) {
    const fx = this.fx, sx = mx(x), tx = mx(hx), ty = HERO_MID, dir = Math.atan2(ty - (GROUND_Y - 10), tx - sx);
    const P = {
      goblin: ['#9cff6a', '#e8ffd0'], skeleton: ['#ffffff', '#cfd6e0'], wolf: ['#ffffff', '#ff7a5a'], hellhound: ['#ffd34a', '#ff5a1a'], bat: ['#d0b0ff', '#ffffff'],
      ghost: ['#a0e8ff', '#ffffff'], imp: ['#ffb02e', '#ff4a1a'], golem: ['#d8c8a0', '#8a7f72'], slime: ['#8aff8a', '#2aff6a'], cultist: ['#e07bff', '#ff4ad0'],
      shadow: ['#a07bff', '#6a3aff'], voiddemon: ['#ff4ad0', '#9a5aff'], lich: ['#c06bff', '#7fd0ff'], dragon: ['#ff9a2a', '#e0552a'],
      crab: ['#ff8a6a', '#ffffff'], stonewolf: ['#e8e0d0', '#9a948a'], gull: ['#ffffff', '#ffd34a'], jelly: ['#ff7ae6', '#ffd0f8'], drowned: ['#5affd0', '#ffffff'], leviathan: ['#5ad0ff', '#2a8aff'],
      aibukowski: ['#3ad0ff', '#ff8a2a'],
    }[kind] || ['#ff8a8a', '#ffffff'];
    const k = boss ? 2.4 : 1;
    const impact = () => {
      if (boss) {
        fx.ring(sx, GROUND_Y + 1, { r1: 36, color: P[0], life: 0.5, width: 2 });
        fx.ring(tx, GROUND_Y + 1, { r1: 26, color: P[1] || '#ffffff', life: 0.4 });
        fx.shake(2.2);
        fx.flash(P[0], 0.22);
        fx.burst(tx, ty, 16, { speed: 70, colors: P, life: 0.45, glow: true, gravity: 40, size: 2 });
      }
      if (kind === 'wolf' || kind === 'hellhound' || kind === 'stonewolf' || kind === 'gull' || kind === 'crab') {
        for (let i = -1; i <= 1; i++) fx.later(Math.abs(i) * 0.03, () => fx.arc(tx + 3 + i * 3, ty + i * 4, dir + Math.PI, { r: 8, color: P[1], w: 1, span: 1.1, life: 0.2 }));
      } else if (kind === 'slime' || kind === 'jelly') {
        fx.burst(tx + 4, ty, 10, { speed: 50, angle: dir + Math.PI, spread: 2.6, colors: P, life: 0.4, gravity: 90, size: 2, glow: true });
      } else if (kind === 'ghost' || kind === 'shadow' || kind === 'cultist' || kind === 'voiddemon' || kind === 'lich' || kind === 'drowned' || kind === 'leviathan') {
        fx.spiral(tx + 2, ty, { n: 12, r: 9, colors: P, life: 0.45 }); fx.ring(tx + 2, GROUND_Y + 1, { r1: 18 * k, color: P[0], life: 0.35 });
      } else if (kind === 'imp' || kind === 'dragon') {
        fx.burst(tx + 3, ty, 12, { speed: 55, angle: dir + Math.PI, spread: 2, colors: P, life: 0.4, gravity: -20, glow: true });
      } else {
        fx.arc(tx + 4, ty, dir + Math.PI, { r: 9 * k, color: P[0], w: 2, span: 2.3 });
      }
      this.flourish(tx + 3, ty, P, 0.9 * k, dir + Math.PI);
      if (boss) { fx.chroma(tx, GROUND_Y + 1, 40, 0.5); fx.shake(1.2); }
    };
    if (ranged) {
      const kindProj = ({ skeleton: 'bolt', bat: 'bolt', ghost: 'holy', cultist: 'fire', shadow: 'bolt', imp: 'fire', lich: 'ice', dragon: 'fire', voiddemon: 'fire', drowned: 'ice', leviathan: 'ice' })[kind] || 'bolt';
      fx.projectile({ kind: kindProj, x0: sx + 4, y0: GROUND_Y - 14, x1: tx, y1: ty, arc: kindProj === 'fire' || kindProj === 'ice' ? 8 : 2, dur: Math.max(0.12, Math.hypot(tx - sx, ty - (GROUND_Y - 14)) / 220), onHit: impact });
      sfx.play(kindProj === 'fire' ? 'fire' : 'shoot');
      return;
    }
    impact();
  }

  // Ulti con cine: se oscurece la pantalla, líneas de velocidad, la banda de su color, el héroe entra animado
  // (cuadros de ui/pose hechos con PixelLab) con su nombre y el del poder; cierra con un destello. ~1,3 s de pausa.
  ultiCut(id, color) {
    const g = this.g, now = g.time;
    if (!this.fx.on || now - (this.lastCut ?? -99) < 6) return false;
    const hero = g.s.heroes.find((h) => (SKILLS_BY_CLASS[h.cls] || []).includes(id));
    if (!hero) return false;
    const host = this.c.parentElement;
    if (!host) return false;
    this.lastCut = now;
    if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
    // el nombre del poder en japonés, gritado a lo anime (y la clase en kanji, como en la historia)
    const name = { aegis: '絶対防御・聖盾陣！！', arrow_rain: '千本矢・流星雨！！', ice_orb: '氷獄の宝珠！！', wrath: '天罰・神雷！！', trap: 'アペルトゥーラ二〇〇九！！', vuelta_olimpica: '優勝の周回！！', feast: '究極の饗宴！！', net: '大海網・捕縛陣！！', otro_papa: 'もう一人のパパ参上！！' }[id] || '';
    const cls = { knight: '騎士', ranger: '弓兵', sorcerer: '魔女', priest: '巫女', hunter: '四二〇', chef: '料理人', fisher: '釣り師', dad: 'パパ' }[hero.cls] || '';
    const base = typeof this.sprites?.base === 'string' ? this.sprites.base : 'assets/';
    const src = (f) => `${base}ui/pose/${id === 'trap' ? 'hunter_ult' : hero.cls}/${f}.png?v=${ASSET_V}h2`;   // Apertura 2009: ya con la camiseta de Banfield
    const el = document.createElement('div');
    el.className = 'tbh-ulti';
    el.style.setProperty('--c', color);
    el.innerHTML = `<div class="tbh-ulti-dim"></div><div class="tbh-ulti-lines"></div><div class="tbh-ulti-band"></div>
      <img class="tbh-ulti-hero" alt="" src="${src(1)}"><div class="tbh-ulti-name jp"><small>${cls}</small>${name}</div><div class="tbh-ulti-flash"></div>`;
    const c = this.c;
    Object.assign(el.style, { left: c.offsetLeft + 'px', top: c.offsetTop + 'px', width: c.offsetWidth + 'px', height: c.offsetHeight + 'px' });
    host.appendChild(el);
    const img = el.querySelector('.tbh-ulti-hero');
    let f = 1;
    const anim = setInterval(() => { f = Math.min(9, f + 1); img.src = src(f); }, 95);   // la pose se arma cuadro a cuadro
    g.freeze = Math.max(g.freeze, 1.3);
    sfx.play('ulti');   // carga y estallido de la ulti (ElevenLabs)
    setTimeout(() => { clearInterval(anim); el.remove(); }, 1700);
    return true;
  }

  // Festejo tras vencer al jefe: el mismo corte de anime que la ulti. Festejan juntos los que quedaron en pie:
  // uno solo dice su frase; dos o tres aparecen en la misma franja y gritan «¡勝利だーっ!» a la vez, cada uno con su voz.
  victoryCut() {
    const g = this.g;
    if (!this.fx.on) return;
    const alive = g.s.heroes.filter((h, i) => !g.rt[i]?.dead);
    const host = this.c.parentElement;
    if (!alive.length || !host) return;
    const KJ = { knight: '騎士', ranger: '弓兵', sorcerer: '魔女', priest: '巫女', hunter: '四二〇', chef: '料理人', fisher: '釣り師', dad: 'パパ' };
    const solo = alive.length === 1;
    const line = solo ? (VICTORY_JP[alive[0].cls] || '勝利だ！！') : '勝利だーっ！！';
    const label = alive.map((h) => KJ[h.cls] || '').join(' · ') + ' · 勝利';
    const base = typeof this.sprites?.base === 'string' ? this.sprites.base : 'assets/';
    const src = (cls, f) => `${base}ui/pose/${cls}/${f}.png?v=${ASSET_V}h2`;
    if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
    const el = document.createElement('div');
    el.className = `tbh-ulti win n${alive.length}`;
    el.style.setProperty('--c', CLASSES[alive[0].cls].color);
    // los héroes en fila, un poco escalonados (el primero adelante)
    const imgs = alive.map((h, k) => `<img class="tbh-ulti-hero" alt="" style="margin-left:${-k * 17}%;animation-delay:${k * 0.07}s;z-index:${3 - k}" src="${src(h.cls, 1)}">`).join('');
    el.innerHTML = `<div class="tbh-ulti-dim"></div><div class="tbh-ulti-lines"></div><div class="tbh-ulti-band"></div>
      ${imgs}<div class="tbh-ulti-name jp"><small>${label}</small>${line}</div><div class="tbh-ulti-flash"></div>`;
    const c = this.c;
    Object.assign(el.style, { left: c.offsetLeft + 'px', top: c.offsetTop + 'px', width: c.offsetWidth + 'px', height: c.offsetHeight + 'px' });
    host.appendChild(el);
    const els = [...el.querySelectorAll('.tbh-ulti-hero')];
    let f = 1;
    const anim = setInterval(() => { f = Math.min(9, f + 1); els.forEach((im, k) => { im.src = src(alive[k].cls, f); }); }, 95);
    sfx.play('win');
    if (solo) sayLine(base, 'w_' + alive[0].cls);
    else alive.forEach((h) => sayLine(base, 'wg_' + h.cls));
    setTimeout(() => { clearInterval(anim); el.remove(); }, 2200);
  }

  screenShow(id) {
    const fx = this.fx;
    const pal = {
      shield_charge: ['#9fc4ff', '#ffffff', '#5c8aff'], aegis: ['#7fd0ff', '#eaf8ff', '#ffffff'],
      rapid_fire: ['#e8e0c0', '#9cff6a', '#ffffff'], arrow_rain: ['#fff7b0', '#e8e0c0', '#9cff6a'],
      fireball: ['#ff9a2a', '#ffd34a', '#ff4a1a'], ice_orb: ['#7fd0ff', '#cfeeff', '#ffffff'],
      blessing: ['#ffe27a', '#fff7b0', '#ffffff'], wrath: ['#ffee55', '#ffffff', '#ffe27a'],
      frost_bolt: ['#7fd0ff', '#ffffff', '#b0e0ff'], trap: ['#ff9a2a', '#ffd34a', '#ffffff'],
      frying_pan: ['#f2c14e', '#ffffff', '#bfc4cc'], feast: ['#ffb36a', '#5dff8a', '#ffe27a'],
      hook: ['#7fd0ff', '#f2c14e', '#ffffff'], net: ['#7fd0ff', '#cfeeff', '#ffffff'],
      upa_pedro: ['#ffb36a', '#ffe27a', '#ffffff'], otro_papa: ['#ffb36a', '#ffe27a', '#ffffff'],
    }[id] || ['#ffffff', '#ffe27a'];
    const ulti = ULTIS.includes(id);
    fx.flash(pal[0], ulti ? 0.55 : 0.28);
    fx.shake(ulti ? 2.8 : 1.2);
    fx.sweep(pal[0], ulti ? 0.5 : 0.32);
    if (ulti) fx.later(0.12, () => fx.sweep(pal[1] || '#ffffff', 0.4));
    const cols = ulti ? 16 : 9;
    for (let i = 0; i < cols; i++) {
      const x = ((i + 0.5) / cols) * W;
      fx.later((i % 5) * 0.025, () => {
        fx.add({ x, y: -TOP - 2, vy: ulti ? 205 : 130, life: 0.4, color: pal[i % pal.length], glow: true, size: ulti ? 2 : 1, shape: 'star', drag: 0.3 });
        if (ulti && i % 2 === 0) fx.lightning(x, -TOP, x + rnd(-10, 10), GROUND_Y - 2);
      });
    }
    if (ulti) {
      fx.starburst(W * 0.5, 6, { n: 20, len: 56, colors: pal, life: 0.42 });
      for (let k = 0; k < 3; k++) fx.later(k * 0.07, () => fx.ring(W * 0.5, GROUND_Y + 1, { r1: 36 + k * 28, color: pal[k % pal.length], life: 0.38, width: 2 }));
    }
  }

  // ---------- habilidades activas ----------
  onSkill(s) {
    const fx = this.fx, g = this.g, sx = mx(s.x), sy = HERO_MID;
    const T = s.targets.map((t) => ({ x: mx(t.x), y: enemyMid(t.boss) }));
    const P = s.primary ? { x: mx(s.primary.x), y: enemyMid(s.primary.boss) } : T[0];
    const party = s.party.map((x) => mx(x));
    const col = CLASSES[s.cls].color;
    // el poder sale teñido con el color de su elemento actual si no coincide con el que trae de fábrica (la bola de fuego de una hechicera con equipo de frío sale celeste)
    const HUE = { fire: 25, cold: 200, light: 55 };
    if (s.type !== s.ntype && HUE[s.type] !== undefined) {
      const rot = HUE[s.type] - (HUE[s.ntype] ?? 25);
      fx.defaultTint = `hue-rotate(${rot}deg) saturate(1.15)`; fx.tintUntil = performance.now() + 1800;
    } else fx.tintUntil = 0;
    fx.aura(sx, GROUND_Y - 12, [col, '#ffffff', col]);
    sfx.play(SKILL_SFX[s.id] || 'hit');
    this.screenShow(s.id);
    const spark = (p, colors, n = 8, sp = 60) => fx.burst(p.x, p.y, n, { speed: sp, colors, life: 0.4, gravity: 70, glow: true, size: 2 });
    const stunStars = (p, colors, sec) => { for (let i = 0; i < sec * 5; i++) fx.later(i * 0.2, () => fx.add({ x: p.x + rnd(-6, 6), y: p.y - 14, vy: -6, life: 0.4, shape: 'star', color: colors[i % colors.length], size: 1, glow: true })); };
    const hero = this.g.s.heroes[s.hero];
    // zona de los poderes de área: todo el frente enemigo (aunque quede un solo monstruo, se ve que cubre el área)
    const AX0 = 6, AX1 = Math.max(40, mx(FRONT_X) - 14), across = (n, fn) => { for (let k = 0; k < n; k++) fn(AX0 + ((k + 0.5) / n) * (AX1 - AX0) + rnd(-4, 4), k); };
    // ulti épica: la animación grande de PixelLab, sobre el grupo (Égida, Banquete) o sobre el frente enemigo (el resto)
    const UX = { aegis: ['party', 0.62], feast: ['party', 0.62], arrow_rain: ['foe', 0.68], ice_orb: ['foe', 0.68], wrath: ['foe', 0.68], trap: ['target', 0.6], net: ['foe', 0.72] }[s.id];
    if (UX) {
      const ux = UX[0] === 'party' ? party.reduce((a, b) => a + b, 0) / Math.max(1, party.length) : UX[0] === 'target' && P ? P.x : T.length ? T.reduce((a, t) => a + t.x, 0) / T.length : (AX0 + AX1) / 2;
      fx.play('ux_' + s.id, ux, GROUND_Y + 4, { scale: UX[1] });
    }
    switch (s.id) {
      case 'shield_charge': {
        if (P && hero) this.lungeAt(hero, s.x, s.primary.x);
        fx.burst(sx, GROUND_Y, 8, { speed: 30, angle: 0, spread: 0.8, colors: ['#b8a88a', '#ffffff'], life: 0.35, drag: 3 });   // polvo de arranque
        for (let k = 0; k < 5; k++) fx.later(k * 0.03, () => fx.add({ x: sx - 4 - k * 3, y: GROUND_Y - 8 - Math.random() * 10, vx: 70, life: 0.18, size: 1, color: 'rgba(180,210,255,0.7)', shape: 'streak', glow: true, drag: 0 }));
        if (P) fx.later(0.15, () => {
          fx.ring(P.x, GROUND_Y + 1, { r1: 22, color: '#9fc4ff', life: 0.35, width: 2 });
          fx.starburst(P.x, P.y, { n: 12, len: 16, colors: ['#9fc4ff', '#ffffff'], life: 0.22 });
          spark(P, ['#ffffff', '#9fc4ff', '#5c8aff'], 12, 70); fx.shake(1.4); stunStars(P, ['#ffee55', '#ffffff'], 1.5);
          fx.play('pl_shock', P.x, GROUND_Y + 1, { scale: 0.34 }); fx.play('pl_impact', P.x, P.y, { scale: 0.5 }); fx.play('nx_shield_charge', P.x, P.y, { scale: 0.6 });
        });
        break;
      }
      case 'frying_pan':
        if (P && hero) this.lungeAt(hero, s.x, s.primary.x);
        if (P) fx.later(0.15, () => { fx.play('nx_frying_pan', P.x, P.y - 2, { scale: 0.52 }); fx.play('pl_impact', P.x, P.y, { scale: 0.55 }); fx.ring(P.x, GROUND_Y + 1, { r1: 16, color: '#f4f1e8', life: 0.3, width: 2 }); spark(P, ['#ffffff', '#f2c14e', '#bfc4cc'], 10, 60); fx.shake(0.8); stunStars(P, ['#ffee55', '#ffffff'], 1); });
        break;
      case 'feast':
        party.forEach((px) => { fx.play('px_feast', px, GROUND_Y + 2, { scale: 0.5 }); fx.play('pl_feast', px, GROUND_Y + 1, { scale: 0.3 }); fx.ring(px, GROUND_Y + 1, { r1: 18, color: '#ffb36a', life: 0.55, width: 2 }); fx.sparkle(px, HERO_MID, ['#ffb36a', '#ffe27a', '#5dff8a'], 8, 28); });
        fx.flash('#ffd9a0', 0.12); break;
      case 'hook':
        if (P) fx.projectile({ kind: 'bolt', x0: sx - 8, y0: sy, x1: P.x, y1: P.y, dur: Math.max(0.1, Math.hypot(P.x - sx, P.y - sy) / 260), onHit: () => { fx.play('nx_hook', P.x, GROUND_Y + 3, { scale: 0.5 }); fx.play('pl_impact', P.x, P.y, { scale: 0.4 }); spark(P, ['#7fd0ff', '#ffffff'], 8, 50); fx.ring(P.x, GROUND_Y + 1, { r1: 14, color: '#7fd0ff', life: 0.4 }); } });
        break;
      case 'upa_pedro':
        // papá lanza a Pedro para arriba: el nene flota, les tira juguetes a los enemigos y vuelve a los brazos de papá (el daño ya se aplicó, esto es lo que se ve)
        (this.pedros ||= []).push({ t0: this.g.time, hero: s.hero, x: s.x, targets: (T || []).map((t) => ({ x: t.x, y: t.y })).slice(0, 7), thrown: 0 });
        fx.ring(sx, GROUND_Y + 1, { r1: 12, color: '#ffb36a', life: 0.3, width: 2 });
        break;
      case 'lluvia_chalas':   // arranca la Lluvia verde: estalla un remolino de hojas y humo, y luego llueven chalas por todo el frente (barrageHit)
        fx.flash('#d8ffd0', 0.1);
        for (let k = 0; k < 16; k++) fx.later(k * 0.02, () => fx.add({ x: sx + rnd(-10, 12), y: sy + rnd(-14, 6), vx: rnd(-18, 30), vy: -rnd(8, 30), life: rnd(0.7, 1.4), size: 2, color: k % 3 ? '#cfd8d2' : '#8a948f', shape: 'puff' }));
        for (let k = 0; k < 18; k++) fx.later(k * 0.025, () => fx.add({ x: sx + rnd(-8, 10), y: sy - rnd(0, 14), vx: rnd(-40, 110), vy: -rnd(40, 110), ay: 90, life: rnd(1.0, 1.8), size: 3, shape: 'leaf', ph: Math.random() * 6, spin: rnd(-9, 9), px: 14 }));
        fx.ring(sx, GROUND_Y + 1, { r1: 30, color: '#3fbf4a', life: 0.55, width: 3 });
        fx.later(0.1, () => fx.ring(sx, GROUND_Y + 1, { r1: 52, color: '#9be39a', life: 0.5, width: 2 }));
        break;
      case 'otro_papa':   // Llegó el gordo: un cochecito de bebé cruza todo el campo arrollando a los enemigos
        (this.strollers ||= []).push({ t0: this.g.time, x0: s.x - 6, x1: W + 40, hit: new Set(), targets: (T || []).map((t) => ({ x: W - t.x, y: t.y })) });   // targets en x del mundo
        fx.flash('#ffe9a8', 0.1); fx.shake(0.6);
        break;
      case 'net':
        fx.play('px_net', (AX0 + AX1) / 2, GROUND_Y + 3, { scale: Math.min(1.6, (AX1 - AX0) / 90) });   // la red cae y se abre sobre el frente
        across(14, (nx, k) => {   // la red cae extendida sobre todo el frente
          for (let r = 0; r < 4; r++) fx.later(r * 0.02, () => fx.add({ x: nx, y: GROUND_Y - 34 + r * 2, vy: 110, life: 0.3, color: k % 2 ? '#cfeeff' : '#7fd0ff', glow: true, size: 1, drag: 0.5 }));
        });
        fx.later(0.3, () => { fx.ring((AX0 + AX1) / 2, GROUND_Y + 1, { r1: (AX1 - AX0) / 2, color: '#7fd0ff', life: 0.5, width: 2 }); across(9, (nx) => fx.burst(nx, GROUND_Y, 3, { speed: 22, angle: -Math.PI / 2, spread: 1.4, colors: ['#cfeeff', '#7fd0ff'], life: 0.35, size: 1 })); });
        T.forEach((t) => { fx.play('pl_shock', t.x, GROUND_Y + 1, { scale: 0.26 }); fx.ring(t.x, GROUND_Y + 1, { r1: 20, color: '#7fd0ff', life: 0.5, width: 2 }); for (let k = 0; k < 6; k++) fx.later(k * 0.03, () => fx.add({ x: t.x + (k - 3) * 3, y: t.y - 20, vy: 90, life: 0.25, color: '#cfeeff', glow: true })); spark(t, ['#cfeeff', '#7fd0ff'], 6, 40); });
        fx.shake(0.6); break;
      case 'aegis':
        party.forEach((px) => { fx.play('px_dome', px, HERO_MID, { scale: 0.48 }); fx.play('pl_shield', px, HERO_MID, { scale: 0.34 }); fx.ring(px, GROUND_Y + 1, { r1: 18, color: '#7fd0ff', life: 0.5, width: 2 }); fx.sparkle(px, HERO_MID, ['#7fd0ff', '#ffffff'], 6, 22); });
        fx.flash('#7fd0ff', 0.1); break;
      case 'rapid_fire':
        if (P) for (let k = 0; k < 3; k++) fx.later(k * 0.07, () => {
          fx.add({ x: sx - 4, y: sy + (k - 1) * 2, life: 0.08, size: 2, color: '#fff7b0', glow: true, shape: 'star' });
          fx.projectile({ kind: 'arrow', x0: sx - 6, y0: sy + (k - 1) * 2, x1: P.x, y1: P.y + (k - 1) * 3, dur: Math.max(0.07, Math.hypot(P.x - sx, P.y - sy) / 360), onHit: () => { if (k === 2) fx.play('nx_rapid_fire', P.x, P.y, { scale: 0.48 }); spark(P, ['#e8e0c0', '#9cff6a', '#ffffff'], 5, 42); fx.starburst(P.x, P.y, { n: 5, len: 8, colors: ['#e8e0c0', '#ffffff'], life: 0.14 }); } });
        });
        break;
      case 'arrow_rain':
        across(4, (ax, k) => fx.later(k * 0.06, () => fx.play('px_arrows', ax, GROUND_Y + 2, { scale: 0.8 })));   // cortina de flechas desde lo alto
        across(26, (ax, k) => fx.later(0.05 + (k % 7) * 0.05 + Math.random() * 0.08, () => {
          const ay = GROUND_Y - rnd(0, 4);
          fx.projectile({ kind: 'arrow', x0: ax + 16, y0: -TOP - 8, x1: ax, y1: ay, dur: 0.26, onHit: () => fx.burst(ax, GROUND_Y, 2, { speed: 18, angle: -Math.PI / 2, spread: 1.6, colors: ['#c8bca0', '#e8e0c0'], life: 0.3, drag: 3, size: 1 }) });
        }));
        T.forEach((t) => {
          fx.ring(t.x, GROUND_Y + 1, { r1: 14, color: '#e8e0c0', life: 0.5 });
          for (let k = 0; k < 4; k++) fx.later(k * 0.06 + Math.random() * 0.05, () => { const ax = t.x + rnd(-7, 7), ay = t.y + rnd(-2, 7); fx.projectile({ kind: 'arrow', x0: ax + 14, y0: -TOP - 6, x1: ax, y1: ay, dur: 0.21, onHit: () => { spark({ x: ax, y: ay }, ['#e8e0c0', '#ffffff'], 3, 30); if (k === 3) fx.play('pl_impact', ax, ay, { scale: 0.32 }); } }); });
        });
        break;
      case 'fireball':
        if (P) {
          // estela mágica mientras vuela
          for (let k = 0; k < 4; k++) fx.later(k * 0.04, () => fx.add({ x: sx - 4 - k * 2, y: sy - 2 + Math.sin(k) * 2, life: 0.2, size: 2, color: '#ff9a2a', glow: true, shape: 'star' }));
          fx.projectile({ kind: 'fire', r: 6, arc: 12, x0: sx - 6, y0: sy - 4, x1: P.x, y1: P.y, dur: Math.max(0.15, Math.hypot(P.x - sx, P.y - sy) / 170), onHit: () => {
            fx.play('nx_fireball', P.x, P.y - 2, { scale: 0.72 }); fx.play('pl_explosion', P.x, P.y, { scale: 0.5 }); fx.play('mage_boom', P.x, P.y + 6, { scale: 0.4 });
            fx.ring(P.x, GROUND_Y + 1, { r1: 40, color: '#ff9a2a', life: 0.5, width: 3 });
            fx.later(0.06, () => fx.ring(P.x, GROUND_Y + 1, { r1: 28, color: '#ffd34a', life: 0.4, width: 2 }));
            fx.later(0.12, () => fx.ring(P.x, GROUND_Y + 1, { r1: 18, color: '#ff6bff', life: 0.3, width: 1 }));
            fx.burst(P.x, P.y, 30, { speed: 100, colors: ['#ffd34a', '#ff9a2a', '#e0552a', '#ffffff', '#ff6bff'], life: 0.6, gravity: 35, glow: true, size: 2 });
            fx.starburst(P.x, P.y, { n: 14, len: 22, colors: ['#ff9a2a', '#ffffff', '#ffd34a'], life: 0.28 });
            fx.burst(P.x, GROUND_Y, 12, { speed: 16, angle: -Math.PI / 2, spread: 1.8, colors: ['#ff9a2a', '#e0552a', '#ff6bff'], life: 1.2, gravity: -12, glow: true, drag: 1 });
            T.slice(1).forEach((t) => { spark(t, ['#ffd34a', '#ff9a2a', '#ff6bff'], 8, 55); fx.play('mage_boom', t.x, t.y + 4, { scale: 0.35 }); });
            fx.chroma(P.x, GROUND_Y + 1, 36, 0.45); fx.shake(2.2); fx.flash('#ffb04a', 0.18); sfx.play('boom');
          } });
        }
        break;
      case 'ice_orb': {
        // el orbe nace sobre la Hechicera, sube, vuela al centro del frente enemigo, crece y estalla en una lluvia de esquirlas
        const cx = T.length ? T.reduce((a, t) => a + t.x, 0) / T.length : (AX0 + AX1) / 2, cy = GROUND_Y - 30;
        fx.aura(sx, GROUND_Y - 14, ['#7fd0ff', '#cfeeff', '#ffffff']);
        for (let k = 0; k < 10; k++) fx.later(k * 0.03, () => fx.add({ x: sx + rnd(-8, 8), y: GROUND_Y - rnd(0, 6), vx: rnd(-4, 4), vy: -rnd(30, 50), life: 0.4, color: k % 2 ? '#cfeeff' : '#7fd0ff', glow: true, size: 1 }));
        fx.projectile({ kind: 'ice', r: 7, arc: 26, x0: sx - 4, y0: sy - 14, x1: cx, y1: cy, dur: 0.55, onHit: () => {
          // se carga un instante en el aire
          fx.ring(cx, cy, { r1: 22, color: '#cfeeff', life: 0.35, width: 2 });
          fx.sparkle(cx, cy, ['#ffffff', '#cfeeff', '#7fd0ff'], 12, 16);
          fx.later(0.22, () => {
            fx.play('px_iceburst', cx, cy, { scale: 0.95 }); fx.play('pl_explosion', cx, cy, { scale: 0.45 });
            fx.starburst(cx, cy, { n: 18, len: 34, colors: ['#7fd0ff', '#ffffff', '#cfeeff'], life: 0.35 });
            fx.flash('#bfe6ff', 0.22); fx.shake(1.6); fx.chroma(cx, GROUND_Y + 1, 40, 0.4); sfx.play('boom');
            // esquirlas que caen en abanico sobre todo el frente
            across(22, (ix, k) => fx.later(0.03 + (k % 6) * 0.04 + Math.random() * 0.06, () => {
              const iy = GROUND_Y - rnd(0, 3);
              fx.projectile({ kind: 'ice', r: 2, x0: cx + (ix - cx) * 0.2, y0: cy - 4, x1: ix, y1: iy, dur: 0.18 + Math.abs(ix - cx) / 900, onHit: () => {
                fx.add({ x: ix, y: GROUND_Y - 2, vy: -22, life: 0.4, color: k % 2 ? '#cfeeff' : '#ffffff', glow: true, size: 2, shape: 'star', drag: 3 });
                fx.burst(ix, GROUND_Y, 3, { speed: 18, angle: -Math.PI / 2, spread: 1.2, colors: ['#7fd0ff', '#cfeeff'], life: 0.4, size: 1 });
              } });
            }));
            T.forEach((t, k) => fx.later(0.12 + k * 0.04, () => { fx.play('mage_ice', t.x, GROUND_Y + 2, { scale: 0.55 }); spark(t, ['#cfeeff', '#7fd0ff', '#ffffff'], 10, 60); }));
            fx.later(0.15, () => fx.ring((AX0 + AX1) / 2, GROUND_Y + 1, { r1: (AX1 - AX0) / 2, color: '#7fd0ff', life: 0.55, width: 2 }));
          });
        } });
        break;
      }
      case 'blessing':
        party.forEach((px) => {
          fx.play('nx_blessing', px, HERO_MID - 2, { scale: 0.5 }); fx.play('pl_glint', px, HERO_MID - 8, { scale: 0.45 });
          fx.ring(px, GROUND_Y + 1, { r1: 20, color: '#ffe27a', life: 0.55, width: 2 });
          fx.sparkle(px, HERO_MID, ['#ffe27a', '#fff7b0', '#ffffff'], 8, 30);
          for (let k = 0; k < 6; k++) fx.later(k * 0.05, () => fx.add({ x: px + rnd(-5, 5), y: GROUND_Y - 4, vy: -40, life: 0.55, color: '#ffe27a', glow: true, shape: 'star', size: 1 }));
        });
        fx.flash('#ffe9a8', 0.14); break;
      case 'wrath':
        across(6, (lx, k) => fx.later(0.05 + k * 0.07, () => { fx.lightning(lx + rnd(-3, 3), -TOP - 6, lx, GROUND_Y); fx.ring(lx, GROUND_Y + 1, { r1: 14, color: '#ffee55', life: 0.3 }); fx.burst(lx, GROUND_Y, 4, { speed: 30, angle: -Math.PI / 2, spread: 1.5, colors: ['#ffee55', '#ffffff'], life: 0.3, glow: true, size: 1 }); }));
        T.forEach((t, i) => fx.later(i * 0.08, () => {
          fx.play('px_thunder', t.x, GROUND_Y + 2, { scale: 0.66 }); fx.play('pl_bolt', t.x, GROUND_Y + 1, { scale: 0.42 });
          fx.lightning(t.x + rnd(-3, 3), -TOP - 6, t.x, t.y);
          fx.ring(t.x, GROUND_Y + 1, { r1: 18, color: '#ffee55', life: 0.35, width: 2 });
          spark(t, ['#ffee55', '#ffffff', '#fff7b0'], 10, 70); fx.shake(0.9); fx.flash('#fff7c0', 0.12); sfx.play('boom');
        }));
        break;
      case 'frost_bolt':
        if (P) fx.projectile({ kind: 'ice', r: 3, x0: sx - 8, y0: sy + 2, x1: P.x, y1: P.y, dur: Math.max(0.08, Math.hypot(P.x - sx, P.y - sy) / 280), onHit: () => {
          fx.play('nx_frost_bolt', P.x, P.y, { scale: 0.55 }); fx.play('ice', P.x, P.y, { scale: 0.5 }); fx.play('pl_impact', P.x, P.y, { scale: 0.4 });
          fx.ring(P.x, GROUND_Y + 1, { r1: 16, color: '#7fd0ff', life: 0.4, width: 2 }); spark(P, ['#cfeeff', '#7fd0ff', '#ffffff'], 12, 55); stunStars(P, ['#cfeeff', '#7fd0ff'], 1.3); fx.shake(0.7);
        } });
        break;
      case 'trap': break;   // Apertura 2009: el efecto llega con 'formStart'
    }
    T.forEach((tg) => this.flourish(tg.x, tg.y, [col, '#ffffff', col], 1.5, 0));
    if (P) { fx.chroma(P.x, GROUND_Y + 1, 26, 0.5); fx.spiral(P.x, P.y, { n: 12, r: 10, colors: [col, '#ffffff'], life: 0.5 }); }
    if (s.crit && P) fx.play('pl_volt', P.x, P.y, { scale: 0.36 });
    if (s.crit) fx.burst(P ? P.x : sx, P ? P.y - 2 : sy, 6, { speed: 60, colors: ['#ffea00', '#ffffff'], shape: 'star', size: 2, life: 0.4, glow: true });
  }

  onKill({ x, kind, boss, bestRarity }) {
    const fx = this.fx, sx = mx(x), my = enemyMid(boss), col = ENEMY_LOOK[kind] || '#c44';
    const key = (boss ? 'boss_' : 'enemy_') + kind;
    const life = this.sprites.animLength(key, 'death');
    fx.ghost({ key, x: sx, y: GROUND_Y, boss, flip: false, push: boss ? -4 : -12, ...(life ? { life: life + 0.45 } : {}) });   // sale despedido y queda tendido un rato
    if (fx.on) {   // monedas que saltan del enemigo y vuelan hacia el grupo
      const hx = mx(this.g.heroX(0) + this.advOf(0)), n = boss ? 12 : 3;
      for (let k = 0; k < n; k++) fx.add({ x: sx + rnd(-4, 4), y: my, vx: rnd(-25, 25), vy: -rnd(30, 60), ay: 140, life: 1.2, size: 2, color: k % 2 ? '#ffd34a' : '#ffe9a0', glow: true, home: { x: hx, y: HERO_MID }, homeAt: 0.35 + k * 0.03, drag: 0.5 });
    }
    if (fx.on) {   // restos en el piso (huesos, hojas, baba...): unos pocos píxeles que se apagan solos
      const rc = REMAINS[kind] || [col, '#6a6a72'];
      for (let k = 0; k < (boss ? 9 : 3); k++) fx.later(0.25 + k * 0.03, () => fx.add({ x: sx + rnd(-7, 7) * (boss ? 2 : 1), y: GROUND_Y + rnd(-1, 2), life: rnd(2.2, 3.4), size: Math.random() < 0.3 ? 2 : 1, color: rc[k % rc.length], drag: 0 }));
    }
    fx.later(life ? Math.min(life, 0.6) : 0.2, () => fx.play(boss ? 'pl_explosion' : 'pl_puff', sx, boss ? my : GROUND_Y - 6, { scale: boss ? 0.8 : 0.42 }));
    fx.spiral(sx, my, { n: boss ? 18 : 10, r: boss ? 14 : 8, colors: [col, '#ffffff'], life: 0.7, rise: 28 });
    fx.starburst(sx, my, { n: boss ? 18 : 8, len: boss ? 34 : 15, colors: [col, '#ffffff'] });
    if (boss) { fx.chroma(sx, GROUND_Y + 1, 46, 0.6); this.g.freeze = Math.max(this.g.freeze, 0.35); this.zoom = { t0: this.g.time, dur: 1, k: 0.07 }; }   // golpe final del jefe: un instante congelado
    fx.burst(sx, my, boss ? 26 : 10, { speed: boss ? 95 : 55, colors: [col, '#ffffff', col], gravity: 130, life: 0.55, size: boss ? 2 : 1 });
    fx.burst(sx, GROUND_Y, boss ? 10 : 4, { speed: 22, angle: -Math.PI / 2, spread: 2.6, colors: ['#8a7f72', '#b8ad9a'], life: 0.5, drag: 3, size: 2 });
    for (let i = 0; i < (boss ? 8 : 2); i++) fx.add({ x: sx, y: my, vx: (Math.random() - 0.5) * 50, vy: -60 - Math.random() * 40, ay: 230, life: 1.3, shape: 'coin', fade: false, drag: 0.2 });
    if (boss) {
      for (let i = 0; i < 3; i++) fx.later(i * 0.11, () => fx.ring(sx, GROUND_Y + 1, { r1: 30 + i * 14, color: i % 2 ? '#ffd34a' : '#ffffff', life: 0.5, width: 2 }));
      fx.shake(3.4); fx.flash('#ffffff', 0.45); sfx.play('win');
    } else { sfx.play('die', 0.55); sfx.play('coin', 0.6); }
    if (bestRarity >= 2) {
      const c = RARITIES[bestRarity].color;
      fx.beam(sx, c, bestRarity >= 5);
      fx.sparkle(sx, GROUND_Y - 8, [c, '#ffffff'], 6 + bestRarity, 30);
      if (bestRarity >= 4) fx.pop(RARITIES[bestRarity].name.toUpperCase() + '!', sx, GROUND_Y - 40, c);
      sfx.play(bestRarity >= 3 ? 'legend' : 'loot');
    }
  }

  tickLoot(dt) {
    const g = this.g;
    if (!g.s.heroes.length) return;
    const front = g.heroX(g.heroOrder()[0]);
    for (const c of this.fx.chests) {
      if (g.marching && c.state === 'wait') c.x -= SCROLL_SPEED * dt;
      if (c.state === 'wait' && c.x <= front + 20) {
        c.state = 'open';
        c.t = 0;
        this.fx.sparkle(mx(c.x), GROUND_Y - 6, [c.color, '#ffd34a'], 4, 14);
      }
    }
  }

  // ---------- dibujo ----------
  // Cada cuadro empieza con el contexto limpio; si algo falla al dibujar, se registra el error y el juego sigue.
  draw(dt) {
    const ctx = this.ctx;
    // Se dibuja a la resolución de la pantalla (PX píxeles reales por píxel de juego): movimiento suave, arte igual de pixelado.
    const cssW = this.c.clientWidth || W;
    const R = Math.max(1, Math.min(8, Math.round((cssW * (window.devicePixelRatio || 1)) / W)));
    if (this.c.width !== W * R || this.c.height !== VIEW_H * R) { this.c.width = W * R; this.c.height = VIEW_H * R; }
    setPX(R);
    if (ctx.reset) ctx.reset(); else { ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.filter = 'none'; }
    ctx.setTransform(R, 0, 0, R, 0, R * TOP);   // el juego va corrido TOP hacia abajo; arriba queda el cielo extra
    ctx.imageSmoothingEnabled = false;
    try { this.drawFrame(dt); } catch (e) { if (!this._drawErr) { this._drawErr = e; window.__drawErr = e; console.error('Error al dibujar:', e); } }
  }

  // Dibuja algo (efectos, portal, ambiente) en una capa del tamaño del juego (W×H) y la pega ampliada con
  // píxel gordo: así los anillos, rayos y destellos tienen el mismo píxel que el resto (no se ven "en HD").
  lowRes(fn, shx = 0, shy = 0) {
    if (PX <= 1) { fn(this.ctx); return; }
    const lo = (this.lo ||= document.createElement('canvas'));
    if (lo.width !== W || lo.height !== VIEW_H) { lo.width = W; lo.height = VIEW_H; }
    const lc = (this.loCtx ||= lo.getContext('2d'));
    lc.setTransform(1, 0, 0, 1, 0, 0); lc.clearRect(0, 0, W, VIEW_H); lc.translate(0, TOP);
    lc.globalAlpha = 1; lc.globalCompositeOperation = 'source-over'; lc.imageSmoothingEnabled = false;
    lc.translate(Math.round(shx), Math.round(shy));
    if (this.zoom) { const p = (this.g.time - this.zoom.t0) / this.zoom.dur; if (p >= 0 && p < 1) { const z = 1 + this.zoom.k * Math.sin(Math.PI * Math.min(1, p * 1.4)) ** 2, cx = W * 0.42, cy = GROUND_Y - 14; lc.translate(cx, cy); lc.scale(z, z); lc.translate(-cx, -cy); } }
    const main = this.ctx, px = PX;
    this.ctx = lc; setPX(1);
    try { fn(lc); } finally { this.ctx = main; setPX(px); }
    main.save(); main.setTransform(px, 0, 0, px, 0, 0); main.globalAlpha = 1; main.globalCompositeOperation = 'source-over'; main.imageSmoothingEnabled = false;
    main.drawImage(lo, 0, 0); main.restore();
  }

  drawFrame(dt) {
    const { ctx, g, fx } = this;
    const s = g.s;
    const { act, actIndex, zone } = g.viewInfo();
    this.actI = actIndex;
    fx.level = 'high';
    sfx.enabled = !!s.settings.sound;
    sfx.vol = 0.17 * (s.settings.volSfx ?? s.settings.vol ?? 0.7);
    fx.calm = !!s.settings.calm;
    g.hitstopOn = fx.on;                    // el hit stop depende de que los efectos estén activos
    const fxOn = fx.on;
    dt = Math.min(dt, 0.1);
    fx.update(dt);
    this.tickLoot(dt);
    this.amb.update(dt, actIndex, fx.level, this.mouse, g.cur().d);

    const [shx, shy] = fx.shakeOffset();
    ctx.save();
    ctx.translate(snap(shx), snap(shy));
    if (this.zoom) {            // la cámara se acerca un instante al jefe que entra y vuelve
      const p = (g.time - this.zoom.t0) / this.zoom.dur;
      if (p >= 1 || p < 0) this.zoom = null;
      else { const z = 1 + this.zoom.k * Math.sin(Math.PI * Math.min(1, p * 1.4)) ** 2, cx = W * 0.42, cy = GROUND_Y - 14; ctx.translate(cx, cy); ctx.scale(z, z); ctx.translate(-cx, -cy); }
    }

    // fondo por zona del acto (0=inicio, 1=medio, 2=jefe); si falta el PNG, cae al del acto
    const bgKey = zone > 0 ? `bg_${actIndex}_${zone}` : `bg_${actIndex}`;
    const bg = (this.sprites.ensure(bgKey)?.ok && this.sprites.map[bgKey]) || this.sprites.ensure('bg_' + actIndex);
    const skyShift = zone * 0.12;
    const sky0 = act.sky[0], sky1 = act.sky[1];
    const grd = ctx.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, sky0);
    grd.addColorStop(1, sky1);
    ctx.fillStyle = grd;
    ctx.fillRect(-4, -4 - TOP, W + 8, H + 8 + TOP);
    if (zone > 0) {
      ctx.fillStyle = zone === 2 ? 'rgba(255,180,60,0.08)' : 'rgba(40,20,80,0.1)';
      ctx.fillRect(-4, -4 - TOP, W + 8, H + 8 + TOP);
    }
    const anyAlive = g.rt.some((r) => !r.dead);
    this.moving = g.marching && anyAlive && g.s.heroes.length > 0 && !(g.transit > 0 && this.portalStyle === 'beam');
    {   // sin enemigos cerca el grupo avanza por la pantalla; cuando se acercan vuelve a su formación para pelear
      const engaged = g.enemies.some((e) => e.hp > 0 && e.x < FRONT_X + 125) || g.transit > 0 || !anyAlive;
      if (engaged !== this.engaged) {   // cambio de estado: cada héroe reacciona con su propio retraso (no se mueven en bloque)
        this.engaged = engaged;
        g.s.heroes.forEach((_, i) => { const a = this.advH[i] ||= { off: 0, wob: Math.random() * 6 }; a.delay = (engaged ? 0.04 : 0.15) + i * (engaged ? 0.06 : 0.22) + Math.random() * 0.15; });
      }
    }
    const sc0 = this.scroll;
    if (this.moving && g.freeze <= 0) this.scroll += SCROLL_SPEED * (g.transit > 0 ? 2.2 : 1) * dt;
    this.back.update(dt, actIndex, this.scroll - sc0, g.cur().d, zone);
    this.drawScenery(bg, act, actIndex, zone);
    this.drawLive(actIndex, 'back');
    if (fxOn) this.lowRes((c) => this.amb.draw(c, actIndex, g.time), shx, shy);

    if (this.moving && fxOn) {
      this.dust -= dt;
      if (this.dust <= 0) {
        this.dust = 0.13;
        g.heroOrder().forEach((i) => { if (!g.rt[i].dead) fx.add({ x: mx(g.heroX(i)) + 5, y: GROUND_Y + 1, vx: 10, vy: -7, life: 0.35, size: 1, color: '#b8a88a', drag: 3 }); });
      }
    }

    if (this.moving) for (const gh of fx.ghosts) gh.x += SCROLL_SPEED * dt;
    this.lowRes(() => this.drawTransitPortal(dt), shx, shy);
    this.drawGround(false);
    this.drawProps(false);
    this.lowRes((c) => fx.drawBack(c, this.sprites), shx, shy);

    // Mundo espejado: la lógica va de izquierda a derecha; en pantalla los héroes miran a la izquierda.
    ctx.save();
    ctx.translate(W, 0);
    ctx.scale(-1, 1);
    const order = g.heroOrder();
    // primero los enemigos (del más lejano al más cercano) y encima el grupo: si se cruzan, el héroe se sigue leyendo
    for (const e of [...g.enemies].sort((a, b) => b.x - a.x)) this.drawEnemy(e, dt);
    this.drawPets(dt);
    this.petsTick(dt);
    for (let k = order.length - 1; k >= 0; k--) this.drawHero(order[k], dt);
    this.drawSummons(dt);
    this.drawPedros(dt);
    ctx.restore();
    this.drawGround(true);
    this.drawProps(true);
    this.back.drawFore(ctx, actIndex, this.scroll);
    this.drawLive(actIndex, 'fore');

    for (const f of g.fx) this.drawFx(f);
    this.lowRes((c) => fx.drawFront(c), shx, shy);
    this.drawBanner(dt);
    ctx.restore();

    if (fxOn) { ctx.imageSmoothingEnabled = true; ctx.drawImage(this.vignette, 0, -TOP); ctx.imageSmoothingEnabled = false; }   // degradé suave (no en escalones)
    fx.drawFlash(ctx);

    if (g.rt.length && !anyAlive) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(0, -TOP, W, VIEW_H);
      ctx.fillStyle = '#fff';
      pixelText(ctx, '¡El grupo cayó!', Math.round(W / 2), Math.round(H / 2), '#ffd0b0');
    }
    if (!this.noHud) this.drawHud();   // noHud: la vista previa de habilidades no lleva cartel de fase ni oro
  }

  // Cartel de arriba (acto, etapa, zona, rombos de fases, oro y runas) dibujado en pixel art dentro del lienzo,
  // con píxel de medio píxel de juego: en HTML se veía "en HD" al lado del resto. Lo pidió el usuario (12/12).
  drawHud() {
    const g = this.g, s = g.s;
    if (!s.started || !s.heroes.length || this.hudOff) return;
    // se arma en una capa propia (1 unidad = 1 píxel) y se pega ampliada: ~0,42 píxeles de juego por unidad
    // (antes 0,5: el usuario lo veía un poco grande)
    const R = PX, sc = Math.max(1, Math.round(R * 0.5 * 2) / 2), main = this.ctx;   // 14/12: un poco más grande (la franja creció)
    const hc = this._hudCv ||= document.createElement('canvas');
    if (hc.width !== 280) { hc.width = 280; hc.height = 40; }
    const ctx = hc.getContext('2d');
    const l = g.cur(), zi = g.stageInfo(), boss = l.s === 10;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, hc.width, hc.height);
    ctx.imageSmoothingEnabled = false; ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    const line1 = `${DIFFICULTIES[l.d]} ${l.a + 1}-${l.s}${boss && g.isHolding() ? ' ENTRENANDO' : ''}`;
    const t1 = tinySprite(line1, s.farm ? '#9fe0ff' : '#fff3d0'), t2 = tinySprite(zi.zoneName || '', '#c9b88a');
    const pipsW = 9 * 7 + 9, bodyW = Math.max(t1.width, t2.width, pipsW) + 6, crestW = 15, hgt = 30;
    const x0 = 3, y0 = 3, pw = crestW + bodyW + 4;
    // marco: negro, dorado y fondo azul noche en dos tonos
    ctx.fillStyle = '#000'; ctx.fillRect(x0 - 1, y0 - 1, pw + 2, hgt + 2);
    ctx.fillStyle = '#c9a24a'; ctx.fillRect(x0, y0, pw, hgt);
    ctx.fillStyle = '#1a2348'; ctx.fillRect(x0 + 1, y0 + 1, pw - 2, hgt - 2);
    ctx.fillStyle = '#0f1530'; ctx.fillRect(x0 + 1, y0 + Math.round(hgt / 2), pw - 2, hgt - 2 - Math.round(hgt / 2) + 1);
    ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(x0 + pw + 1, y0 + 1, 2, hgt + 1); ctx.fillRect(x0 + 1, y0 + hgt + 1, pw + 2, 2);
    // escudo rojo con el acto en romanos
    ctx.fillStyle = '#7a1e22'; ctx.fillRect(x0 + 1, y0 + 1, crestW, hgt - 2);
    ctx.fillStyle = '#4e1014'; ctx.fillRect(x0 + 1, y0 + Math.round(hgt / 2), crestW, hgt - 1 - Math.round(hgt / 2));
    ctx.fillStyle = '#c9a24a'; ctx.fillRect(x0 + 1 + crestW, y0 + 1, 1, hgt - 2);
    tinyText(ctx, ['I', 'II', 'III', 'IV', 'V', 'VI'][l.a] || String(l.a + 1), x0 + 1 + Math.round(crestW / 2), y0 + Math.round(hgt / 2), '#ffe9a8');
    // textos y rombos
    const bx = x0 + crestW + 5;
    ctx.drawImage(t1, bx - 1, y0 + 2 - 3);
    ctx.drawImage(t2, bx - 1, y0 + 10 - 3);
    const p = boss ? 1 : Math.min(1, (s.kills || 0) / KILLS_PER_STAGE);
    for (let k = 0; k < 10; k++) {
      const isBoss = k === 9, r = isBoss ? 3 : 2, cx = bx + 2 + k * 7 + (isBoss ? 2 : 0), cy = y0 + 23;
      const done = k + 1 < l.s, cur = k + 1 === l.s;
      const edge = cur ? '#ffffff' : isBoss ? '#ff6a5a' : done ? '#ffe9a8' : '#4a4a6a';
      const fill = done ? '#e9b545' : isBoss && cur ? (Math.floor(g.time * 2.5) % 2 ? '#c0282a' : '#7a1418') : isBoss ? '#3a0c10' : '#141a33';
      for (let dy = -r; dy <= r; dy++) {
        const w = r - Math.abs(dy);
        ctx.fillStyle = edge; ctx.fillRect(cx - w, cy + dy, w * 2 + 1, 1);
        if (w > 0) {
          const filled = cur && !isBoss && (r - dy) / (2 * r) <= p;   // la actual se llena de abajo hacia arriba
          ctx.fillStyle = filled ? '#ffe27a' : fill; ctx.fillRect(cx - w + 1, cy + dy, w * 2 - 1, 1);
        }
      }
    }
    // oro y runas, uno abajo del otro, sin fondo
    const cxp = x0 + pw + 6;
    const ico = (name) => {
      const key = '_hudico_' + name;
      if (this[key]) return this[key].ready ? this[key].cv : null;
      const o = this[key] = { ready: false, cv: document.createElement('canvas') };
      const base = typeof this.sprites?.base === 'string' ? this.sprites.base : 'assets/';
      const img = loadImage(`${base}ui/icons/${name}.png?v=${ASSET_V}`);
      const done = () => { o.cv.width = o.cv.height = 10; const c = o.cv.getContext('2d'); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.drawImage(img, 0, 0, 10, 10); o.ready = true; };
      if (img.complete && img.naturalWidth) done(); else img.addEventListener('load', done, { once: true });
      return null;
    };
    const gold = s.gold >= 1e9 ? (s.gold / 1e9).toFixed(1) + 'B' : s.gold >= 1e6 ? (s.gold / 1e6).toFixed(1) + 'M' : s.gold >= 1e4 ? (s.gold / 1e3).toFixed(1) + 'K' : String(Math.floor(s.gold));
    const c1 = ico('coin'); if (c1) ctx.drawImage(c1, cxp, y0 + 1);
    ctx.drawImage(tinySprite(gold, '#ffd34a'), cxp + 11, y0 + 3 - 3);
    const rp = this.hudRunes ?? (g.runesUnlocked() ? g.runeAvail() : 0);
    if (rp > 0) {
      const c2 = ico('rune'); if (c2) ctx.drawImage(c2, cxp, y0 + 13);
      ctx.drawImage(tinySprite(String(rp), '#e0b0ff'), cxp + 11, y0 + 15 - 3);
    }
    ctx.restore();
    main.save();
    main.setTransform(1, 0, 0, 1, 0, 0); main.imageSmoothingEnabled = false; main.globalAlpha = 1; main.globalCompositeOperation = 'source-over';
    main.drawImage(hc, 0, 0, Math.round(hc.width * sc), Math.round(hc.height * sc));
    main.restore();
  }

  // Fondos con vida (PixelLab): ver LIVE arriba. Los de atrás quedan apoyados en el horizonte y van con el paisaje lejano;
  // los de adelante pasan más rápido y se ven tenues sobre la zona de los héroes, para no taparlos.
  drawLive(actIndex, layer) {
    const list = (LIVE[actIndex] || []).filter((p) => p.layer === layer);
    if (!list.length) return;
    const { ctx } = this, t = this.g.time, S = this.sprites;
    for (const p of list) {
      const key = 'live_' + p.k;
      if (!S.hasAnim(key, 'idle')) continue;
      const k = layer === 'back' ? 0.3 : 1.5, period = p.every;
      const base = ((p.off + this.scroll * k) % period + period) % period;
      for (let x = base - period; x < W + period; x += period) {
        if (x < -40 || x > W + 40) continue;
        const hero = layer === 'fore' && x > 105 && x < W - 5;
        const y = layer === 'back' ? HZ + (p.dy || 0) + (p.bob ? Math.sin(t * 1.3 + x * 0.05) * p.bob : 0) : H + 3;
        S.draw(ctx, key, snap(x), snap(y), t + x * 0.013, { scale: p.sc, alpha: layer === 'back' ? 0.92 : hero ? 0.3 : 1 });
      }
    }
  }

  // Detalles vivos por zona sobre los fondos nuevos (sin tocar el dibujo): rayos de luz, brillo del agua, relámpagos, autos voladores
  // Destello que recorre las luces del fondo (bandas diagonales que avanzan, recortadas por la máscara de luces)
  drawSheen(ge, actIndex, zone, off, bw, by) {
    const col = SHEEN[`${actIndex}-${zone}`]; if (!col || !ge?.ok) return;
    const gh = ge.img.height / 3, t = this.g.time;
    const m = (this._sheenMask ||= {});
    if (m.img !== ge.img) {   // las 3 franjas de la máscara juntas, una sola vez por fondo
      const c = document.createElement('canvas'); c.width = ge.img.width; c.height = gh;
      const x = c.getContext('2d'); for (let k = 0; k < 3; k++) x.drawImage(ge.img, 0, k * gh, c.width, gh, 0, 0, c.width, gh);
      m.img = ge.img; m.cv = c; m.out = Object.assign(document.createElement('canvas'), { width: c.width, height: gh });
    }
    const o = m.out, x = o.getContext('2d');
    x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, o.width, o.height); x.drawImage(m.cv, 0, 0);
    x.globalCompositeOperation = 'source-in'; x.fillStyle = col;
    const sp = 70, per = 90;
    for (let b = -1; b < o.width / per + 2; b++) { const bx = ((b * per + t * sp) % (o.width + per)) - per; x.beginPath(); x.moveTo(bx, 0); x.lineTo(bx + 16, 0); x.lineTo(bx + 16 - gh * 0.5, gh); x.lineTo(bx - gh * 0.5, gh); x.closePath(); x.fill(); }
    const { ctx } = this;
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.55;
    for (let X = off - bw; X < W + 4; X += bw) ctx.drawImage(o, 0, 0, bw, gh, snap(X), by, bw, gh);
    ctx.restore();
  }

  drawBgLife(actIndex, zone, by, off = 0, bw = 1536) {
    const { ctx } = this, t = this.g.time, k = `${actIndex}-${zone}`, L = (this.bgLife ||= { flash: 0, next: 3, cars: [] });
    const dt = Math.min(0.05, t - (L.t ?? t)); L.t = t;
    ctx.save();
    // nubes pixeladas que se desplazan despacio
    const cl = CLOUDS[k];
    if (cl) {
      ctx.globalAlpha = cl[1]; ctx.fillStyle = cl[0];
      for (let i = 0; i < 5; i++) {
        const span = W + 120, cx = ((i * 137 + t * (2 + i * 0.7) + this.scroll * 0.12) % span + span) % span - 60, cy = -TOP + 3 + ((i * 7) % 4) * 6, w = 26 + (i * 13) % 22;
        ctx.fillRect(snap(cx), snap(cy), w, 3); ctx.fillRect(snap(cx + 4), snap(cy - 2), w - 10, 2); ctx.fillRect(snap(cx + 8), snap(cy - 4), Math.max(6, w - 20), 2); ctx.fillRect(snap(cx - 3), snap(cy + 1), w + 6, 2);
      }
      ctx.globalAlpha = 1;
    }
    // volcanes activos: chispas siempre y, cada tanto, una erupción con lava y humo
    const vol = VOLCANO[k];
    if (vol) {
      const P = (L.lava ||= []);
      L.erupt = (L.erupt ?? 2) - dt;
      for (const [ix, iy] of vol) for (const vx of [ix, bw - ix]) {
        if (Math.random() < dt * 6) P.push({ x: vx, y: iy, vx: (Math.random() - 0.5) * 8, vy: -8 - Math.random() * 10, life: 1 + Math.random(), t: 0, c: Math.random() < 0.5 ? '#ffd34a' : '#ff6a1a', s: 1 });
        if (Math.random() < dt * 1.5) P.push({ x: vx + (Math.random() - 0.5) * 3, y: iy - 2, vx: 1 + Math.random() * 2, vy: -4 - Math.random() * 3, life: 3, t: 0, smoke: true, s: 2 + Math.floor(Math.random() * 2) });
        if (L.erupt <= 0) for (let n = 0; n < 14; n++) P.push({ x: vx, y: iy, vx: (Math.random() - 0.5) * 26, vy: -22 - Math.random() * 24, life: 1.2 + Math.random() * 0.8, t: 0, c: ['#fff3b0', '#ffd34a', '#ff8a2a', '#e0401a'][n % 4], s: n % 3 ? 1 : 2, g: 1 });
      }
      if (L.erupt <= 0) L.erupt = 2.5 + Math.random() * 3.5;
      for (const p of P) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.g) p.vy += 34 * dt; }
      L.lava = P.filter((p) => p.t < p.life && P.length < 600);
      for (let X = off - bw; X < W + 4; X += bw) for (const p of L.lava) {
        const sx = X + p.x; if (sx < -6 || sx > W + 6) continue;
        const a = 1 - p.t / p.life;
        if (p.smoke) { ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 0.28 * a; ctx.fillStyle = '#3a3030'; ctx.fillRect(snap(sx), snap(by + p.y), p.s + Math.floor(p.t * 2), p.s + Math.floor(p.t * 2)); }
        else { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a; ctx.fillStyle = p.c; ctx.fillRect(snap(sx), snap(by + p.y), p.s, p.s); }
      }
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    }
    if (k === '0-2') {   // Claro Sagrado: haces de luz dorada que se mecen
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 4; i++) {
        const x0 = ((i * 97 + 40 - this.scroll * 0.3) % (W + 120) + W + 120) % (W + 120) - 60, a = 0.05 + 0.04 * Math.sin(t * 0.7 + i * 1.7);
        ctx.globalAlpha = a; ctx.fillStyle = '#ffe9a0';
        ctx.beginPath(); ctx.moveTo(x0, -TOP); ctx.lineTo(x0 + 14, -TOP); ctx.lineTo(x0 + 34 + Math.sin(t * 0.5 + i) * 4, HZ); ctx.lineTo(x0 + 18 + Math.sin(t * 0.5 + i) * 4, HZ); ctx.closePath(); ctx.fill();
      }
    } else if (k === '4-0' || k === '4-1') {   // el agua brilla: destellos que van y vienen sobre el mar
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 26; i++) {
        const x = ((i * 53.7 - this.scroll * 0.3) % W + W) % W, y = HZ - 2 - (i % 5) * 2, a = Math.max(0, Math.sin(t * 2.4 + i * 1.3));
        ctx.globalAlpha = 0.5 * a; ctx.fillStyle = i % 3 ? '#fff3d0' : '#ffffff'; ctx.fillRect(snap(x), snap(y), 2 + (i % 2), 1);
      }
    } else if (k === '4-2') {   // tormenta: relámpagos que iluminan todo el cielo
      L.next -= 1 / 60; if (L.next <= 0) { L.flash = 1; L.next = 3 + Math.random() * 6; }
      if (L.flash > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.35 * L.flash * (Math.sin(L.flash * 40) > -0.3 ? 1 : 0.3); ctx.fillStyle = '#c8d8ff'; ctx.fillRect(-4, -TOP, W + 8, HZ + TOP); L.flash = Math.max(0, L.flash - 0.035); }
    } else if (k === '5-0' || k === '5-2') {   // autos voladores que cruzan entre los edificios
      if (L.cars.length < 4 && Math.random() < 0.02) { const right = Math.random() < 0.5; L.cars.push({ x: right ? W + 10 : -10, y: -TOP + 4 + Math.random() * 30, v: (12 + Math.random() * 20) * (right ? -1 : 1), c: Math.random() < 0.5 ? '#ff5ad0' : '#5ae0ff' }); }
      ctx.globalCompositeOperation = 'lighter';
      for (const c of L.cars) {
        c.x += c.v / 60;
        for (let j = 0; j < 7; j++) { ctx.globalAlpha = 0.7 * (1 - j / 7); ctx.fillStyle = j ? c.c : '#ffffff'; ctx.fillRect(snap(c.x - Math.sign(c.v) * j * 2), snap(c.y), 2, 1); }
      }
      L.cars = L.cars.filter((c) => c.x > -30 && c.x < W + 30);
    }
    ctx.restore();
  }

  drawScenery(bg, act, actIndex, zone = 0) {
    const { ctx } = this, P = GROUND_PAL[actIndex] || GROUND_PAL[0];
    const par = PARALLAX[`${actIndex}-${zone}`], S = this.sprites;
    const pl = par && ['sky', 'far', 'near'].map((L) => [L, S.ensure(`par_${actIndex}_${zone}_${L}`)]);
    if (pl && pl.every(([, e]) => e?.ok)) {
      for (const [L, e] of pl) {
        const img = e.img, w = img.width, y = par[L].bottom - img.height;
        const off = (this.scroll * par[L].k) % w;
        for (let x = off - w; x < W + 4; x += w) ctx.drawImage(img, snap(x), y);
      }
    } else if (bg && bg.ok) {
      // fondos nuevos (13/12): 72 de alto, apoyados 10 px bajo el horizonte (el suelo tapa ese borde); arriba llenan el cielo extra (TOP)
      const bw = bg.img.width, fresh = bg.img.height === 72, by = fresh ? HZ + 10 - bg.img.height : HZ + 8 - 70;
      const off = (this.scroll * 0.3) % bw;
      for (let x = off - bw; x < W + 4; x += bw) ctx.drawImage(bg.img, snap(x), by);
      const isl = ISLANDS[`${actIndex}-${zone}`], ie = isl && this.sprites.ensure('isl_3_1');
      if (isl && ie?.ok) {   // islas que flotan (cada una sube y baja a su ritmo, un poquito de costado)
        const t = this.g.time;
        isl.forEach(([ix, iy, iw, ih], i) => {
          const dy = Math.round(Math.sin(t * (0.7 + (i % 4) * 0.13) + i * 1.9) * 2.2), dx = Math.round(Math.sin(t * 0.31 + i) * 1);
          for (let x = off - bw; x < W + 4; x += bw) ctx.drawImage(ie.img, ix, iy, iw, ih, snap(x + ix + dx), by + iy + dy, iw, ih);
        });
      }
      if (fresh) {   // las luces del dibujo laten (máscara glow_*: 3 franjas apiladas)
        const gk = zone > 0 ? `glow_${actIndex}_${zone}` : `glow_${actIndex}`, ge = this.sprites.ensure(gk);
        if (ge?.ok) {
          const style = GLOW_STYLE[`${actIndex}-${zone}`] || 'pulse', gh = ge.img.height / 3, t = this.g.time;
          ctx.save(); ctx.globalCompositeOperation = 'lighter';
          for (let k = 0; k < 3; k++) {
            ctx.globalAlpha = Math.max(0, Math.min(1, glowAlpha(style, t, k) * (GLOW_GAIN[`${actIndex}-${zone}`] || 1)));
            for (let x = off - bw; x < W + 4; x += bw) ctx.drawImage(ge.img, 0, k * gh, bw, gh, snap(x), by, bw, gh);
          }
          ctx.restore();
        }
        this.drawSheen(ge, actIndex, zone, off, bw, by);
        this.drawBgLife(actIndex, zone, by, off, bw);
      }
      this.back.drawSky(ctx, actIndex, { off, bw, by, zone, fresh });
    } else {
      // Mientras carga la ilustración no se dibuja el paisaje de triángulos.
    }
    // suelo: degradé con perspectiva (más claro y brumoso en el horizonte, más oscuro al frente)
    const gr = ctx.createLinearGradient(0, HZ, 0, H);
    gr.addColorStop(0, P.top); gr.addColorStop(1, P.bot);
    ctx.fillStyle = gr; ctx.fillRect(-4, HZ, W + 8, H - HZ + 4);
    ctx.fillStyle = P.line; ctx.fillRect(-4, HZ, W + 8, 1);          // línea del horizonte
    const fog = ctx.createLinearGradient(0, HZ, 0, HZ + 9);
    fog.addColorStop(0, P.fog); fog.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = fog; ctx.fillRect(-4, HZ + 1, W + 8, 9);
    for (let i = 0; i < 22; i++) {
      const x = ((i * 19 + this.scroll * 0.15) % (W + 8)) - 4;
      const lean = snap(Math.sin(this.g.time * 1.8 + i * 0.7) );
      const h = 2 + (i % 3);
      ctx.fillStyle = i % 2 ? P.line : P.top;
      ctx.fillRect(snap(x) + lean, GROUND_Y - h - 1, 1, h);
    }
    // bancos de niebla que se deslizan (más movimiento)
    for (let k = 0; k < 3; k++) {
      const cx = ((this.g.time * (2.5 + k * 1.7) + this.scroll * 0.4 + k * 97) % (W + 180)) - 90;
      ctx.save(); ctx.translate(cx, HZ + 3 + k * 3); ctx.scale(1, 0.16);
      const mg = ctx.createRadialGradient(0, 0, 0, 0, 0, 80);
      mg.addColorStop(0, P.fog); mg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = mg; ctx.fillRect(-80, -80, 160, 160); ctx.restore();
    }
    this.back.drawMid(ctx, actIndex);
  }

  // x lógica del portal de salida: detrás del último del grupo (salen rodando hacia adelante hasta su puesto)
  portalOutX() {
    const g = this.g;
    return Math.max(14, Math.min(...g.heroOrder().map((i) => g.heroX(i))) - 26);   // 14: que no quede cortado contra el borde
  }

  // Pose de un héroe durante el portal. x0 = donde estaría parado. Devuelve x, alto extra, giro y recorte.
  portalPose(i, x0) {
    const g = this.g, p = 1 - g.transit / (g.transitTotal || TRANSIT_SEC), k = Math.max(0, g.heroOrder().indexOf(i));
    const tRun = 0.24 + k * 0.05, tJump = 0.44 + k * 0.07, tIn = tJump + 0.09;   // cada uno a su tiempo, el de adelante primero
    const tOut = 0.83 + k * 0.035, tLand = tOut + 0.08;
    const xJ = PORTAL_IN - 26, out = this.portalOutX();
    const style = this.portalStyle || 'dive';
    if (style === 'beam') {   // festejo, se van en un haz de luz y aparecen en el acto nuevo
      const d = k * 0.03;
      if (p < 0.45 + d) return { x: x0 };
      if (p < 0.6 + d) { const u = ramp(p, 0.45 + d, 0.6 + d); return { x: x0, bsx: 1 - u, beamU: u, y: -Math.round(u * 6) }; }
      if (p < 0.84 + d) return { x: x0, hide: true };
      if (p < 0.95 + d) { const u = ramp(p, 0.84 + d, 0.95 + d); return { x: x0, bsx: u, appear: u, y: -Math.round((1 - u) * 6) }; }
      return { x: x0, landed: true };
    }
    if (p < tRun) return { x: x0 };
    if (p < tJump) { const u = ramp(p, tRun, tJump); return { x: x0 + (xJ - x0) * u * u, run: true }; }   // carrera, acelerando
    if (p < tIn) {                                                    // entrada al portal (según el estilo de esta fase)
      const u = ramp(p, tJump, tIn), x = xJ + (PORTAL_IN + 18 - xJ) * u;
      if (style === 'run') return { x, run: true, clipMax: PORTAL_IN, dive: u };                          // derecho, corriendo
      if (style === 'leap') return { x, y: -snap(Math.sin(u * Math.PI) * 15), rot: qrot(u * Math.PI * 2), clipMax: PORTAL_IN, dive: u };   // salto mortal
      return { x, y: -snap(Math.sin(u * Math.PI * 0.85) * 7), rot: qrot(Math.min(1, u * 1.7) * Math.PI / 2), clipMax: PORTAL_IN, dive: u };   // palomita de cabeza
    }
    if (p < tOut) return { x: out, hide: true };                      // adentro del portal
    if (p < tLand) {                                                  // salida hasta su puesto
      const u = ramp(p, tOut, tLand), x = out - 12 + (x0 - out + 12) * easeOut(u);
      if (style === 'run') return { x, run: true, clipMin: out, roll: u };                                // sale corriendo y frena
      if (style === 'leap') return { x, y: -snap(PORTAL_LIFT * (1 - u) * (1 - u)), clipMin: out, roll: u };   // cae desde el portal en el aire
      return { x, y: -snap(Math.sin(u * Math.PI) * 4), rot: qrot(u * Math.PI * 2), clipMin: out, roll: u };   // vuelta carnero
    }
    return { x: x0, landed: true };
  }

  // Dibuja un portal en pantalla. ox/oy = apertura horizontal y vertical (0 cerrado, 1 abierto). pull: chispas que entran (1) o salen (-1)
  drawPortal(cx, cy, ox, oy, pull) {
    const { ctx } = this, t = this.g.time, sy = 1.15, open = Math.max(ox, oy);
    if (open <= 0.01) return;
    if (this.fx.on && Math.random() < 0.9 * open) for (let k = 0; k < 2; k++) {
      const a = Math.random() * Math.PI * 2, r = 18 + Math.random() * 12;
      if (pull > 0) this.fx.add({ x: cx + Math.cos(a) * r * ox, y: cy + Math.sin(a) * r * 1.1 * oy, vx: -Math.cos(a) * 50, vy: -Math.sin(a) * 50, life: 0.32, color: Math.random() < 0.5 ? '#9fe0ff' : '#c08aff', glow: true, drag: 0.5 });
      else this.fx.add({ x: cx + Math.cos(a) * 3 * ox, y: cy + Math.sin(a) * 6 * oy, vx: Math.cos(a) * 55, vy: Math.sin(a) * 45, life: 0.3, color: Math.random() < 0.5 ? '#9fe0ff' : '#ffffff', glow: true, drag: 1.5 });
    }
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const gl = ctx.createRadialGradient(cx, cy, 2, cx, cy, 34 * open + 1);
    gl.addColorStop(0, 'rgba(120,190,255,0.7)'); gl.addColorStop(0.5, 'rgba(110,100,255,0.25)'); gl.addColorStop(1, 'rgba(90,120,255,0)');
    ctx.fillStyle = gl; ctx.fillRect(cx - 36, cy - 36, 72, 72);
    for (let k = 0; k < 6; k++) {
      ctx.strokeStyle = k % 3 === 0 ? '#ffffff' : k % 3 === 1 ? '#7fc8ff' : '#c08aff'; ctx.lineWidth = k < 2 ? 2 : 1;
      const a0 = t * (2.4 + k * 0.8) * (k % 2 ? -1 : 1) + k;
      ctx.beginPath(); ctx.ellipse(cx, cy, Math.max(0.4, (8 - k * 1.1) * ox), Math.max(0.4, (16 - k * 2.2) * oy * sy), 0, a0, a0 + Math.PI * 1.4); ctx.stroke();
    }
    if (ox < 0.35) {   // casi cerrado (o recién abriéndose): una raja de luz vertical
      ctx.globalAlpha = 0.9; ctx.fillStyle = '#ffffff';
      ctx.fillRect(snap(cx), snap(cy - 17 * oy), 1, Math.max(1, snap(34 * oy)));
    }
    ctx.globalAlpha = 0.7 + 0.3 * Math.sin(t * 9); ctx.fillStyle = '#ffffff'; ctx.fillRect(snap(cx) - 1, snap(cy) - 1, 2, 2);
    ctx.restore();
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(cx, GROUND_Y + 1, Math.max(0.5, 10 * open), 2.5, 0, 0, Math.PI * 2); ctx.fill();
  }

  // Secuencia de portales al pasar de fase: el de entrada llega, traga al grupo y se cierra; más adelante se abre el de salida.
  drawTransitPortal(dt) {
    const g = this.g, fx = this.fx;
    if (!(g.transit > 0)) { this.portalFlashed = false; return; }
    const p = 1 - g.transit / (g.transitTotal || TRANSIT_SEC);
    this.portalOnce ||= new Set();
    const once = (key, fn) => { if (!this.portalOnce.has(key)) { this.portalOnce.add(key); fn(); } };
    if (this.portalStyle === 'beam') {
      this.drawBeams(p);
      if (p > 0.66) once('preview', () => this.actPreview());   // ya se fueron: adelanto del acto que viene
      this.transitFlash(p, mx(FRONT_X - 20), PORTAL_Y);
      return;
    }
    // entrada: llega desde adelante, se abre y, cuando entró el último, se cierra (primero se afina, después se apaga la raja)
    const inX = mx(PORTAL_IN + (W + 30 - PORTAL_IN) * (1 - easeOut(ramp(p, 0, 0.3))));
    const shut = ramp(p, 0.67, 0.75), openIn = ramp(p, 0, 0.14);
    this.drawPortal(inX, PORTAL_Y, openIn * (1 - ramp(shut, 0, 0.6)), openIn * (1 - ramp(shut, 0.5, 1)), 1);
    if (shut >= 1) once('shut', () => {
      fx.ring(inX, PORTAL_Y, { r1: 14, color: '#ffffff', life: 0.3, width: 1 });
      fx.burst(inX, PORTAL_Y, 10, { speed: 50, spread: Math.PI * 2, colors: ['#9fe0ff', '#ffffff', '#c08aff'], life: 0.35, drag: 2, size: 1 });
      sfx.play('pop');
    });
    // salida: más adelante en el camino nuevo, detrás de su puesto. Se rasga una raja y se ensancha.
    const outX = mx(this.portalOutX()), outY = PORTAL_Y - (this.portalStyle === 'leap' ? PORTAL_LIFT : 0);
    const vOpen = ramp(p, 0.76, 0.8), hOpen = ramp(p, 0.79, 0.83), close = ramp(p, 0.95, 1);
    this.drawPortal(outX, outY, hOpen * (1 - close), vOpen * (1 - ramp(close, 0.4, 1)), -1);
    if (p > 0.76) once('tear', () => fx.burst(outX, outY, 8, { speed: 40, spread: Math.PI * 2, colors: ['#ffffff', '#9fe0ff'], life: 0.3, drag: 2, size: 1 }));
    this.transitFlash(p, outX, outY);
  }

  // Adelanto del acto nuevo (tras vencer al jefe): un portal se abre sobre el campo y deja ver el lugar al que van,
  // con el número y el nombre del acto. La acción espera; al cerrarse, los héroes bajan en sus haces de luz.
  // Tras vencer al jefe: portal de otro mundo (anillo animado de PixelLab que gira con rayos) y, adentro, el acto que
  // viene acercándose. Relámpagos que saltan del borde, chispas que entran en espiral, el nombre del acto con glitch y un
  // destello al final. ~3,6 s con la acción en pausa.
  actPreview() {
    const g = this.g, host = this.c.parentElement, l = g.cur(), act = ACTS[l.a];
    if (!host || !act || !this.fx.on) return;
    if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
    const base = typeof this.sprites?.base === 'string' ? this.sprites.base : 'assets/';
    const art = act.art ?? l.a, ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];
    const col = ENEMY_LOOK[act.boss] || '#c06bff';
    const el = document.createElement('div');
    el.className = 'tbh-actpv';
    el.style.setProperty('--pc', col);
    const sparks = Array.from({ length: 18 }, (_, k) => `<i style="--a:${(k * 20 + Math.random() * 12).toFixed(0)}deg;--d:${(Math.random() * 1.2).toFixed(2)}s;--r:${(0.9 + Math.random() * 0.5).toFixed(2)}"></i>`).join('');
    el.innerHTML = `<div class="tbh-actpv-dim"></div>
      <div class="tbh-actpv-portal">
        <div class="tbh-actpv-scene"><img alt="" src="${base}ui/scene/${art}-0/1.png?v=${ASSET_V}"></div>
        <img class="tbh-actpv-ring2" alt="" src="${base}ui/portal/1.png?v=${ASSET_V}">
        <svg class="tbh-actpv-bolts" viewBox="-50 -50 100 100"></svg>
        <div class="tbh-actpv-sparks">${sparks}</div>
      </div>
      <div class="tbh-actpv-txt"><small>ACTO ${ROMAN[l.a] || l.a + 1}</small><b data-t="${act.name}">${act.name}</b><span>${act.zones?.[0] || ''}</span></div>
      <div class="tbh-actpv-flash"></div>`;
    const c = this.c;
    Object.assign(el.style, { left: c.offsetLeft + 'px', top: c.offsetTop + 'px', width: c.offsetWidth + 'px', height: c.offsetHeight + 'px' });
    host.appendChild(el);
    // el anillo gira (16 cuadros) y los relámpagos saltan del borde hacia afuera y adentro
    const ring = el.querySelector('.tbh-actpv-ring2'), svg = el.querySelector('.tbh-actpv-bolts');
    let f = 1;
    const spin = setInterval(() => { f = f % 16 + 1; ring.src = `${base}ui/portal/${f}.png?v=${ASSET_V}`; }, 70);
    const bolt = () => {
      const pts = [], a0 = Math.random() * Math.PI * 2, out = Math.random() < 0.6 ? 1 : -1;
      let r = 34;
      for (let k = 0; k < 6; k++) { const a = a0 + (Math.random() - 0.5) * 0.35; pts.push(`${(Math.cos(a) * r).toFixed(1)},${(Math.sin(a) * r).toFixed(1)}`); r += out * (2 + Math.random() * 4); }
      return `<polyline points="${pts.join(' ')}" />`;
    };
    const zap = setInterval(() => { svg.innerHTML = Array.from({ length: 2 + Math.floor(Math.random() * 3) }, bolt).join(''); if (Math.random() < 0.3) sfx.play('zap'); }, 110);
    // la escena de adentro: si el acto tiene cuadros animados, se mueven
    const scene = el.querySelector('.tbh-actpv-scene img');
    let sf = 1; const sceneAnim = setInterval(() => { sf = sf % 4 + 1; const im = new Image(); im.onload = () => { scene.src = im.src; }; im.src = `${base}ui/scene/${art}-0/${sf}.png?v=${ASSET_V}`; }, 260);
    g.freeze = Math.max(g.freeze, 3.6);
    sfx.play('warp'); setTimeout(() => sfx.play('boss'), 250); setTimeout(() => sfx.play('level'), 900); setTimeout(() => sfx.play('warp'), 3000);
    setTimeout(() => { clearInterval(spin); clearInterval(zap); clearInterval(sceneAnim); el.remove(); }, 3700);
  }

  // Destello del cambio de escena (y el cartel de la fase nueva)
  transitFlash(p, outX, outY) {
    const g = this.g, fx = this.fx;
    if (p > 0.82 && !this.portalFlashed) {
      this.portalFlashed = true;
      fx.flash('#eaf6ff', 0.5);
      fx.sweep('#9fd8ff', 0.45);
      fx.chroma(outX, GROUND_Y, 50, 0.6);
      fx.starburst(outX, outY, { n: 16, len: 24, colors: ['#9fe0ff', '#ffffff', '#c08aff'], life: 0.5 });
      for (let k = 0; k < 3; k++) fx.later(k * 0.06, () => fx.ring(outX, GROUND_Y + 1, { r1: 14 + k * 12, color: k === 1 ? '#ffffff' : '#7fc8ff', life: 0.4, width: 2 }));
      const l = g.cur(), zn = g.stageInfo().zoneName;   // el nombre del lugar al que llegan, con su número: "La Cripta Olvidada 3-2"
      this.banner = { text: (this.portalStyle === 'beam' ? '¡Nuevo acto! ' : '') + `${zn} ${l.a + 1}-${l.s}`, t: 0, life: 2.4 };
      sfx.play('win');
    }
  }

  // Teletransporte tras vencer al jefe: una columna de luz baja sobre cada héroe, se lo lleva y lo trae en el acto nuevo
  drawBeams(p) {
    const { ctx } = this, g = this.g;
    g.heroOrder().forEach((i, k) => {
      if (g.rt[i]?.dead) return;
      const d = k * 0.03;
      const a = Math.max(ramp(p, 0.38 + d, 0.47 + d) * (1 - ramp(p, 0.6 + d, 0.68 + d)), ramp(p, 0.8 + d, 0.86 + d) * (1 - ramp(p, 0.95 + d, 1)));
      if (a <= 0.01) return;
      const x = Math.round(mx((this.hx[i] ?? g.heroX(i)) + this.advOf(i))), wob = Math.sin(g.time * 30 + k) * 0.5;
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.35 * a; ctx.fillStyle = '#7fd0ff'; ctx.fillRect(x - 7, -TOP, 14, GROUND_Y + 2 + TOP);
      ctx.globalAlpha = 0.6 * a; ctx.fillStyle = '#fff7b0'; ctx.fillRect(x - 4 + wob, -TOP, 8, GROUND_Y + 2 + TOP);
      ctx.globalAlpha = 0.9 * a; ctx.fillStyle = '#ffffff'; ctx.fillRect(x - 1, -TOP, 2, GROUND_Y + 2 + TOP);
      ctx.globalAlpha = 0.5 * a; ctx.beginPath(); ctx.ellipse(x, GROUND_Y + 1, 10, 2.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      if (this.fx.on && Math.random() < 0.6 * a) this.fx.add({ x: x + rnd(-5, 5), y: GROUND_Y - rnd(0, 30), vy: -40, life: 0.4, size: 1, color: Math.random() < 0.5 ? '#ffffff' : '#fff7b0', glow: true });
    });
  }

  // Utilería del suelo (arbustos, barriles, grietas con brasas, cristales...) con vaivén y parpadeos
  drawProps(front) {
    const { ctx } = this, t = this.g.time, act = this.g.stageInfo().actIndex, P = GROUND_PAL[act] || GROUND_PAL[0];
    if (!this.props || this.propsAct !== act) {
      let sd = 31 + act * 57;
      const rn = () => ((sd = (sd * 1664525 + 1013904223) % 4294967296) / 4294967296);
      const kinds = PROP_KINDS[act] || PROP_KINDS[0];
      this.propsAct = act;
      this.props = Array.from({ length: 26 }, () => ({ x: rn() * 1000, y: HZ + 4 + rn() * (H - HZ - 6), k: kinds[Math.floor(rn() * kinds.length)], ph: rn() * 6.28, c: rn() }));
    }
    const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(snap(x), snap(y), w, h); };
    for (const p of this.props) {
      const isFront = p.y > GROUND_Y + 4;
      if (isFront !== front) continue;
      const depth = (p.y - HZ) / (GROUND_Y - HZ);
      const x = ((p.x + this.scroll * (0.5 + 0.5 * depth)) % 1000) - 30, y = snap(p.y);
      if (x < -16 || x > W + 16) continue;
      const sway = snap(Math.sin(t * 1.7 + p.ph));
      switch (p.k) {
        case 'bush': R(x - 3 + sway, y - 4, 7, 1, P.a); R(x - 5 + sway, y - 3, 11, 1, P.a); R(x - 6, y - 2, 13, 1, '#2f6a3a'); R(x - 6, y - 1, 13, 2, P.b); R(x - 2 + sway, y - 4, 2, 1, '#9fd47a'); break;
        case 'rock': R(x - 3, y - 3, 6, 1, '#6a6a76'); R(x - 4, y - 2, 8, 1, '#50505c'); R(x - 4, y - 1, 8, 2, '#34343e'); R(x - 2, y - 3, 2, 1, '#8a8a96'); break;
        case 'flower': R(x, y - 4, 1, 4, '#2f6a3a'); R(x - 1 + sway, y - 6, 3, 2, ['#ff6a8a', '#ffe27a', '#bfa0ff'][Math.floor(p.c * 3)]); R(x + sway, y - 5, 1, 1, '#fff'); break;
        case 'stump': R(x - 3, y - 5, 7, 5, '#5a3a22'); R(x - 3, y - 6, 7, 1, '#8a6a42'); R(x - 1, y - 6, 3, 1, '#6a4a2a'); R(x - 3, y, 7, 1, '#2a1a10'); break;
        case 'barrel': R(x - 3, y - 9, 7, 9, '#6a4424'); R(x - 3, y - 9, 7, 1, '#8a6234'); R(x - 3, y - 6, 7, 1, '#2a2a30'); R(x - 3, y - 2, 7, 1, '#2a2a30'); R(x - 2, y - 8, 1, 7, '#8a6234'); break;
        case 'crate': R(x - 4, y - 8, 9, 8, '#7a5a30'); R(x - 4, y - 8, 9, 1, '#4a3418'); R(x - 4, y - 1, 9, 1, '#4a3418'); R(x - 4, y - 8, 1, 8, '#4a3418'); R(x + 4, y - 8, 1, 8, '#4a3418'); R(x - 1, y - 5, 3, 1, '#4a3418'); break;
        case 'bones': R(x - 3, y - 1, 6, 1, '#d8d2c0'); R(x - 1, y - 2, 1, 1, '#d8d2c0'); R(x + 1, y - 2, 1, 1, '#b8b2a0'); R(x + 3, y - 4, 4, 4, '#e8e2d0'); R(x + 4, y - 3, 1, 1, '#14121a'); R(x + 6, y - 3, 1, 1, '#14121a'); break;
        case 'torch': {
          R(x, y - 10, 1, 10, '#4a3418'); R(x - 1, y - 11, 3, 1, '#2a2a30');
          const fl = Math.floor(t * 11 + p.ph) % 3;
          R(x - 1, y - 15 + (fl === 1 ? 1 : 0), 3, 4 + (fl === 0 ? 1 : 0), '#ff9a2a'); R(x, y - 14, 1, 3, '#ffe27a');
          ctx.save(); ctx.globalCompositeOperation = 'lighter';
          const gl = ctx.createRadialGradient(x, y - 12, 1, x, y - 12, 22); gl.addColorStop(0, 'rgba(255,150,50,0.38)'); gl.addColorStop(1, 'rgba(255,120,30,0)');
          ctx.fillStyle = gl; ctx.fillRect(x - 22, y - 34, 44, 44); ctx.restore(); break;
        }
        case 'vent': {
          R(x - 4, y - 2, 9, 2, '#2a1410'); R(x - 3, y - 3, 7, 1, '#3a1c14');
          const pu = 0.5 + 0.5 * Math.sin(t * 3 + p.ph);
          ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.35 + pu * 0.5;
          R(x - 2, y - 3, 5, 1, '#ff8a2a'); R(x - 1, y - 4 - Math.floor(pu * 2), 3, 1, '#ffd34a'); ctx.restore();
          const e = (t * 9 + p.ph * 3) % 10; R(x + snap(Math.sin(e + p.ph) * 2), y - 5 - e, 1, 1, '#ffb04a'); break;
        }
        case 'crystalR': case 'crystal': {
          const col = p.k === 'crystal' ? ['#a06bff', '#d9b8ff'] : ['#ff7a2a', '#ffd34a'], pu = 0.55 + 0.45 * Math.sin(t * 2.4 + p.ph);
          R(x - 1, y - 7, 3, 7, col[0]); R(x, y - 9, 1, 2, col[1]); R(x - 2, y - 4, 1, 4, col[0]); R(x + 2, y - 3, 1, 3, col[0]);
          ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.25 + pu * 0.35;
          const gl = ctx.createRadialGradient(x, y - 5, 1, x, y - 5, 14); gl.addColorStop(0, col[0]); gl.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = gl; ctx.fillRect(x - 14, y - 19, 28, 28); ctx.restore(); break;
        }
        case 'shard': R(x, y - 5, 2, 5, '#7a4ac8'); R(x + 1, y - 7, 1, 2, '#c9a0ff'); break;
        case 'shell': R(x - 2, y - 2, 5, 2, '#f4e0d0'); R(x - 1, y - 3, 3, 1, '#ffd8c0'); R(x - 1, y - 2, 1, 2, '#d8b8a0'); R(x + 1, y - 2, 1, 2, '#d8b8a0'); break;
        case 'starfish': R(x - 2, y - 2, 5, 1, '#ff8a5a'); R(x, y - 4, 1, 5, '#ff8a5a'); R(x - 1, y - 1, 1, 1, '#e0653a'); R(x + 1, y - 1, 1, 1, '#e0653a'); break;
        case 'umbrella': {   // sombrilla clavada en la arena, con la tela que flamea
          const wv = snap(Math.sin(t * 2.4 + p.ph));
          R(x, y - 13, 1, 13, '#e8e0d0'); R(x - 6, y - 14 + wv, 13, 2, p.c < 0.5 ? '#e0553a' : '#2a8aff'); R(x - 4, y - 15 + wv, 9, 1, '#ffffff'); R(x - 6, y - 12 + wv, 2, 1, '#ffffff'); R(x + 5, y - 12 + wv, 2, 1, '#ffffff'); break;
        }
      }
    }
  }


  // Detalles del suelo; se mueven a la velocidad del suelo según la profundidad (lo cercano pasa más rápido)
  drawGround(front) {
    const { ctx } = this, actIndex = this.g.stageInfo().actIndex, P = GROUND_PAL[actIndex] || GROUND_PAL[0];
    const key = actIndex;
    if (!this.feat || this.featAct !== key) {
      let sd = 7 + actIndex * 101;
      const rn = () => ((sd = (sd * 1664525 + 1013904223) % 4294967296) / 4294967296);
      this.featAct = key;
      this.feat = Array.from({ length: 150 }, () => ({ x: rn() * 800, y: HZ + 3 + rn() * (H - HZ - 5), r: rn(), r2: rn() }));
    }
    const sc = this.scroll;
    for (const f of this.feat) {
      const depth = (f.y - HZ) / (GROUND_Y - HZ);            // 1 = a la altura de los personajes
      const isFront = f.y > GROUND_Y + 3;
      if (isFront !== front) continue;
      const x = snap((f.x + sc * (0.5 + 0.5 * depth)) % 800);
      if (x > W + 6) continue;
      const y = snap(f.y), s = depth < 0.6 ? 1 : depth < 1.2 ? 2 : 3;
      if (actIndex === 0) {                                    // pasto
        ctx.fillStyle = f.r < 0.5 ? P.b : P.a;
        ctx.fillRect(x, y - s, 1, s + 1); if (f.r2 < 0.5) ctx.fillRect(x + 2, y - s + 1, 1, s);
        if (f.r > 0.9) { ctx.fillStyle = '#9fd47a'; ctx.fillRect(x, y - s - 1, 1, 1); }
      } else if (actIndex === 1) {                             // lozas de piedra
        ctx.fillStyle = P.b; ctx.fillRect(x, y, 6 * s + (f.r2 > 0.5 ? 6 : 0), 1);
        if (f.r < 0.4) ctx.fillRect(x + 3 * s, y, 1, 2 + s);
        ctx.fillStyle = P.a; if (f.r2 < 0.3) ctx.fillRect(x + 1, y - 1, 2 * s, 1);
      } else if (actIndex === 4) {                             // arena con huellas y espuma que va y viene
        ctx.fillStyle = f.r < 0.5 ? P.b : P.a; ctx.fillRect(x, y, 2 * s, 1);
        if (f.r2 < 0.18 && depth < 0.7) {
          ctx.save(); ctx.globalAlpha = 0.45 + 0.35 * Math.sin(this.g.time * 1.4 + f.x * 0.05); ctx.fillStyle = '#ffffff';
          ctx.fillRect(x + snap(Math.sin(this.g.time * 1.4 + f.x) * 2), y, 5 + 2 * s, 1); ctx.restore();
        }
      } else {                                                 // grietas brillantes (lava / vacío)
        ctx.fillStyle = P.b; ctx.fillRect(x, y, 2 * s + 2, 1);
        if (f.r < 0.22) {
          ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.55 + 0.25 * Math.sin(this.g.time * 3 + f.x);
          ctx.fillStyle = P.a; ctx.fillRect(x, y, 4 + 3 * s, 1); ctx.fillRect(x + 2 * s, y + 1, 2 + s, 1); ctx.restore();
        }
      }
    }
  }

  // Cada héroe se mueve un poco por su cuenta (independientes): se adelantan, se atrasan y vuelven.
  wander(i, dt, melee) {
    const w = (this.wd ||= {})[i] ||= { off: 0, target: 0, t: Math.random() * 2, mv: false };
    if (this.moving) { w.target = 0; }
    else { w.t -= dt; if (w.t <= 0) { w.t = 1.2 + Math.random() * 2.8; w.target = melee ? -2 + Math.random() * 7 : -7 + Math.random() * 10; } }
    const d = w.target - w.off, step = Math.min(Math.abs(d), 16 * dt);
    w.mv = step > 0.15 && Math.abs(d) > 0.4;
    w.off += Math.sign(d) * step;
    return w;
  }

  placeholderBg(act, zone = 0) {
    const { ctx } = this;
    ctx.fillStyle = zone >= 2 ? 'rgba(255,160,40,0.14)' : zone === 1 ? 'rgba(60,40,120,0.14)' : 'rgba(0,0,0,0.18)';
    const off = this.scroll % 80;
    for (let x = off - 80; x < W; x += 80) {
      ctx.beginPath();
      ctx.moveTo(x, GROUND_Y);
      ctx.lineTo(x + 30, GROUND_Y - (38 + zone * 4));
      ctx.lineTo(x + 60, GROUND_Y);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    const off2 = (this.scroll * 1.6) % 40;
    for (let x = off2 - 40; x < W; x += 40) ctx.fillRect(x, GROUND_Y + 6, 10, 1);
  }

  // Elige la animación del héroe según lo que le pasa (prioridad: muerte > golpe > ataque > caminar > idle)
  heroAnim(h, r, key) {
    const g = this.g, now = g.time, S = this.sprites;
    let st = this.as.get(h);
    if (r.dead) {
      if (!st || (st.name !== 'death' && st.name !== 'dead')) { st = { name: 'death', t0: now }; this.as.set(h, st); }
      if (st.name === 'death' && now - st.t0 > Math.max(0.4, S.animLength(key, 'death') || 0)) { st = { name: 'dead', t0: now }; this.as.set(h, st); }
      return st;
    }
    if (st && (st.name === 'death' || st.name === 'dead')) { st = { name: 'idle', t0: now }; this.as.set(h, st); }
    if (st && (st.name === 'block' || st.name === 'dodge') && now >= st.t0 && now - st.t0 < (S.animLength(key, st.name) || 0.4)) return st;   // bloquear/esquivar tapan el 'golpe'
    if (r.hit > 0.09 && S.hasAnim(key, 'hit')) return { name: 'hit', t0: now - (0.15 - r.hit) };
    const pf = (this.pedros || []).find((p) => g.s.heroes[p.hero] === h);   // Pedro vuela: papá queda con los brazos abiertos (cuadro final del lanzamiento, sin bebé)
    if (pf && now - pf.t0 >= 0.5 && now - pf.t0 < 1.6 && S.hasAnim(key, 'cast')) return { name: 'cast', t0: now - 5 };
    const dash = this.dash.get(h);
    if (dash && !dash.arc && !r.dead && now - dash.t0 < (dash.wind || 0.12) && S.hasAnim(key, 'run')) return { name: 'run', t0: dash.t0 };
    const busy = ['attack', 'attack2', 'cast', 'shoot', 'charge', 'trap', 'victory', 'block', 'dodge', 'smoke'];
    if (st && busy.includes(st.name) && now >= st.t0 && now - st.t0 < (S.animLength(key, st.name) || 0.35)) { if (st.name !== 'smoke' && this.smk?.has(h)) this.smk.get(h).idle0 = now; return st; }
    // el especialista 420 y El Taladro, cuando llevan un rato sin pelear, se distraen con un pucho: aspira y larga el humo
    if (!this.moving && S.hasAnim(key, 'smoke')) {
      const sm = (this.smk ||= new Map()), m = sm.get(h) || { idle0: now, next: now + 4 + Math.random() * 4 };
      sm.set(h, m);
      if (now > m.idle0 + 2.5 && now >= m.next) { m.next = now + 12 + Math.random() * 10; const s2 = { name: 'smoke', t0: now }; this.as.set(h, s2); return s2; }
    } else if (this.smk?.has(h)) this.smk.get(h).idle0 = now;
    return { name: this.moving ? (S.hasAnim(key, 'run') ? 'run' : 'walk') : 'idle', t0: 0 };
  }

  // Mascotas activas: versión chiquita del monstruo, flotando detrás de su héroe (una por héroe)
  // ---- lo que hacen las mascotas, según su bono (solo visual: el bono ya se aplica en las estadísticas) ----
  petList() { return this.g.activePets().map((kind) => ({ kind, st: this.petSt?.[kind], ...PET_INFO[kind] })).filter((p) => p.st && p.st.sx != null); }
  petAct(st) {   // sin cartelito: los textos flotantes son solo ¡Esquiva! y ¡NIVEL!
    st.hop = 0.35; st.cheer = 0.72;
  }
  petsOnKill(k) {
    const fx = this.fx; if (!fx.on) return;
    const hx = (i) => mx(this.g.heroX(i) + this.advOf(i));
    for (const p of this.petList()) {
      const { st } = p, i = st.hero ?? 0;
      if (p.bonus === 'goldP') {                  // Slimey: monedas extra que vuelan de la mascota al grupo
        for (let n = 0; n < 3; n++) fx.add({ x: st.sx, y: st.sy, vx: rnd(-20, 20), vy: -rnd(25, 45), ay: 120, life: 1, size: 2, color: n % 2 ? '#ffd34a' : '#fff2a0', glow: true, home: { x: hx(i), y: HERO_MID }, homeAt: 0.25 + n * 0.05, drag: 0.6 });
        this.petAct(st, p.text, '#ffd34a');
      } else if (p.bonus === 'xpP') {             // Gobbo: orbes de experiencia hacia su héroe
        for (let n = 0; n < 2; n++) fx.add({ x: mx(k.x), y: GROUND_Y - 12, vx: rnd(-15, 15), vy: -rnd(20, 35), life: 1.1, size: 2, color: '#7fd0ff', glow: true, shape: 'star', home: { x: hx(i), y: HERO_MID - 4 }, homeAt: 0.2 + n * 0.08, drag: 0.6 });
        this.petAct(st, p.text, '#7fd0ff');
      }
    }
  }
  petsOnAttack(a) {
    const fx = this.fx; if (!fx.on) return;
    for (const p of this.petList()) {
      const { st } = p;
      if ((st.hero ?? 0) !== a.hero) continue;
      if (p.bonus === 'atkP' && Math.random() < 0.3) {        // Bonito / Cerbi: le cargan fuerza al arma
        for (let n = 0; n < 4; n++) fx.add({ x: st.sx, y: st.sy, life: 0.35, size: 1, color: n % 2 ? '#ff6a4a' : '#ffd0a0', glow: true, home: { x: mx(a.x) - 4, y: HERO_MID - 2 }, homeAt: n * 0.03 });
        fx.later(0.15, () => fx.burst(mx(a.x) - 4, HERO_MID - 2, 5, { speed: 30, colors: ['#ff6a4a', '#ffffff'], life: 0.25, glow: true, size: 1 }));
        this.petAct(st, p.text, '#ff6a4a');
      } else if (p.bonus === 'critAdd' && a.crit) {           // Chispa: el crítico sale con una estrella suya
        fx.projectile({ kind: 'fire', r: 2, arc: 10, x0: st.sx, y0: st.sy, x1: mx(a.tx), y1: enemyMid(a.boss), dur: 0.22, onHit: () => fx.starburst(mx(a.tx), enemyMid(a.boss), { n: 8, len: 12, colors: ['#ffe27a', '#ff9a3a', '#ffffff'], life: 0.2 }) });
        this.petAct(st, p.text, '#ffb04a');
      }
    }
  }
  // pulsos periódicos: vida (Boo / Rocky) y velocidad (Fenrir Jr); el botín (Murci) va a buscar los cofres
  petsTick(dt) {
    const fx = this.fx; if (!fx.on) return;
    for (const p of this.petList()) {
      const { st } = p, i = st.hero ?? 0, r = this.g.rt[i];
      if (!r || r.dead) continue;
      st.pulse = (st.pulse ?? 2 + Math.random() * 4) - dt;
      if (st.pulse > 0) continue;
      const hx = mx(this.g.heroX(i) + this.advOf(i));
      if (p.bonus === 'hpP') {
        st.pulse = 6 + Math.random() * 3;
        fx.ring(hx, GROUND_Y + 1, { r1: 14, color: '#5dff8a', life: 0.5 });
        for (let n = 0; n < 6; n++) fx.later(n * 0.06, () => fx.add({ x: hx + rnd(-6, 6), y: GROUND_Y - 2, vy: -26, life: 0.6, size: 1, color: n % 2 ? '#5dff8a' : '#c8ffd8', glow: true, shape: 'star' }));
        for (let n = 0; n < 4; n++) fx.add({ x: st.sx, y: st.sy, life: 0.4, size: 1, color: '#5dff8a', glow: true, home: { x: hx, y: HERO_MID }, homeAt: n * 0.04 });
        this.petAct(st, p.text, '#5dff8a');
      } else if (p.bonus === 'speedP') {
        st.pulse = 4 + Math.random() * 3;
        for (let n = 0; n < 6; n++) fx.later(n * 0.04, () => fx.add({ x: hx + 10, y: HERO_MID - 8 + n * 3, vx: 110, life: 0.18, size: 1, color: 'rgba(220,240,255,0.85)', shape: 'streak', glow: true, drag: 0 }));
        this.petAct(st, p.text, '#cfe8ff');
      } else if (p.bonus === 'dropP') {
        st.pulse = 3;
        if (st.fetch && this.g.time - st.fetch.t0 < 0.6) { fx.sparkle(st.sx, st.sy, ['#d0b0ff', '#ffffff', '#ffd34a'], 5, 14); this.petAct(st, p.text, '#d0b0ff'); }
      } else st.pulse = 5;
    }
  }

  drawPets(dt) {
    const g = this.g, S = this.sprites, pets = g.activePets();
    this.petSt ||= {};
    if (this.heroHidden) return;
    pets.forEach((kind, j) => {
      const i = Math.min(j, g.s.heroes.length - 1), r = g.rt[i];
      if (!r) return;
      const key = S.ensure('pet_' + kind)?.ok ? 'pet_' + kind : 'enemy_' + kind;
      const st = this.petSt[kind] ||= { x: g.heroX(i) - 16, y: GROUND_Y - 24, ph: Math.random() * 6, hop: 0 };
      let tx = (this.hx[i] ?? g.heroX(i)) - 15 - (j % 2) * 3 + this.advOf(i), ty = GROUND_Y - 22 - (j % 2) * 4;
      const ps = g.transit > 0 && this.portalSt?.[i];
      if (ps) {   // portal: va pegada a su héroe; mientras él está adentro, ella también (y sale por el portal de salida)
        if (ps.hide) { st.x = this.portalOutX(); st.y = PORTAL_Y - 4; return; }
        tx = ps.x - 12 - (j % 2) * 3;
        st.x = smooth(st.x, tx, dt, 12);
      }
      if (st.fetch) { const k = g.time - st.fetch.t0; if (k < 0.55) { tx = st.fetch.x; ty = GROUND_Y - 10; } else if (k > 1.1) st.fetch = null; }
      st.x = smooth(st.x, tx, dt, 4); st.y = smooth(st.y, ty, dt, 3); st.ph += dt * (this.moving ? 7 : 3.2);
      st.hop = Math.max(0, st.hop - dt); st.cheer = Math.max(0, (st.cheer || 0) - dt);
      const y = st.y + Math.sin(st.ph) * 2.2 - Math.sin(Math.min(1, st.hop / 0.35) * Math.PI) * 5;
      st.sx = mx(st.x); st.sy = y - 6; st.hero = i;   // posición en pantalla (para sus efectos)
      const col = ENEMY_LOOK[kind] || '#ffe27a';
      // sombra tenue y brillito de su color
      this.shadow(st.x, 4, GROUND_Y - y);
      if (this.fx.on && Math.random() < dt * (this.moving ? 14 : 5)) this.fx.add({ x: mx(st.x) + (Math.random() * 6 - 3), y: y - 4 + Math.random() * 4, vx: this.moving ? 14 : 0, vy: -4 - Math.random() * 6, life: 0.5, color: col, glow: true, size: 1, drag: 1.5 });
      const own = key.startsWith('pet_');
      const anim = own ? (st.cheer > 0 && S.hasAnim(key, 'happy') ? 'happy' : 'idle') : (this.moving || r.dead ? 'walk' : 'idle');
      const t = own && anim === 'happy' ? 0.72 - st.cheer : g.time + j;
      if (!S.draw(this.ctx, key, st.x, y, g.time, { anim, t, rate: own ? (this.moving ? 1.6 : 1) : (this.moving ? 2.2 : 1.4), scale: own ? 1 : 0.42, alpha: r.dead ? 0.5 : 1 })) {
        this.ctx.fillStyle = col; this.ctx.fillRect(snap(st.x) - 2, snap(y) - 4, 4, 4);
      }
    });
  }

  // Avance individual entre oleadas: el cuerpo a cuerpo se adelanta mucho, los de distancia apenas; cada uno con su
  // retraso, su velocidad y un vaivén propio, así no se desplazan pegados como un bloque.
  advOf(i) { return this.advH[i]?.off || 0; }
  stepAdvance(i, h, dt) {
    const a = this.advH[i] ||= { off: 0, delay: 0, wob: Math.random() * 6 };
    if (a.delay > 0) { a.delay -= dt; return a.off; }
    const melee = CLASSES[h.cls].reach < 60;
    const want = this.engaged ? 0 : (melee ? 46 + (i % 2) * 8 : 9 + i * 3) + Math.sin(this.g.time * (0.5 + i * 0.13) + a.wob) * (melee ? 4 : 3);
    const rate = this.engaged ? 4.5 + i * 0.8 : (melee ? 1.1 : 0.7) + i * 0.15;
    const prev = a.off;
    a.off = smooth(a.off, want, dt, rate);
    a.v = dt > 0 ? (a.off - prev) / dt : 0;   // velocidad propia: si se desplaza, camina/corre
    return a.off;
  }

  // Yoel, «El Padre de Valentino»: llega corriendo junto al dueño, lo acompaña (camina, corre al portal, salta con él), pega cada tanto y se va cuando se acaba la ulti
  // Pedro volando (poder del Padre) y cochecito arrollador (ulti): se dibujan encima del campo
  drawPedros(dt) {
    const { ctx, g, fx } = this;
    this.pedros = (this.pedros || []).filter((p) => g.time - p.t0 < 1.8);
    for (const p of this.pedros) {
      // 0,28 s: Pedro se suelta de los brazos de papá · sube y flota tirando juguetes · 1,35 s: vuelve a los brazos (papá queda con las manos vacías mientras tanto)
      const t = g.time - p.t0;
      if (t < 0.28 || t > 1.6) continue;
      const up = Math.min(1, (t - 0.28) / 0.25), down = Math.max(0, (t - 1.3) / 0.3);
      const rise = (1 - (1 - up) * (1 - up)) * (1 - down * down), hov = Math.sin(t * 8) * 1.2 * (1 - down);
      const y = GROUND_Y - 24 - rise * 15 + hov, x = p.x + 3 + rise * 15 - down * 8;
      const nT = Math.max(4, Math.min(7, p.targets.length)), stage = Math.floor((t - 0.5) / (0.8 / nT));
      if (stage >= 0 && stage < nT && stage >= p.thrown && fx.on) {
        p.thrown = stage + 1;
        const tg = p.targets[stage % Math.max(1, p.targets.length)] || { x: mx(p.x) - 60, y: GROUND_Y - 12 };
        fx.projectile({ kind: 'toy', seed: stage + 1, x0: mx(x) + 4, y0: y - 8, x1: tg.x, y1: tg.y, arc: 18, dur: 0.3, onHit: () => {
          fx.burst(tg.x, tg.y, 8, { speed: 55, colors: ['#ff6a8a', '#7fd0ff', '#ffe27a', '#9cff6a', '#ffffff'], life: 0.4, gravity: 50, size: 2, glow: true });
          fx.ring(tg.x, GROUND_Y + 1, { r1: 14, color: '#ffb36a', life: 0.3, width: 2 });
        } });
      }
      const frame = t < 0.5 ? 0 : Math.min(12, Math.floor((t - 0.5) / 0.09));
      fx.drawPedro(ctx, x, y, frame, 1.0, Math.min(1, (t - 0.28) * 10), false);
    }
    this.strollers = (this.strollers || []).filter((s) => g.time - s.t0 < 3.2);
    for (const s of this.strollers) {
      const k = Math.min(1, (g.time - s.t0) / 2.8), x = s.x0 + (s.x1 - s.x0) * (0.85 * k + 0.15 * k * k * (3 - 2 * k)), y = GROUND_Y + 2 + Math.sin((g.time - s.t0) * 28) * 1.2;
      fx.drawStroller(ctx, x, y, 1.45, Math.sin((g.time - s.t0) * 24) * 0.05);
      if (fx.on) {
        if (Math.random() < dt * 40) fx.add({ x: mx(x) + 16, y: GROUND_Y - rnd(0, 6), vx: rnd(10, 40), vy: -rnd(4, 18), life: rnd(0.25, 0.5), size: 2, color: '#d9cbb2', drag: 2 });
        for (const t0 of s.targets) if (!s.hit.has(t0) && x > t0.x - 8) {   // al pasar por encima de un enemigo
          s.hit.add(t0); const t = { x: mx(t0.x), y: t0.y };
          fx.burst(t.x, t.y, 12, { speed: 70, colors: ['#ffe27a', '#ffffff', '#ffb36a', '#7fd0ff'], life: 0.45, gravity: 40, size: 2, glow: true });
          fx.ring(t.x, GROUND_Y + 1, { r1: 18, color: '#ffb36a', life: 0.35, width: 2 }); fx.shake(0.8); sfx.play('hit');
        }
      }
    }
  }
  drawSummons(dt) {
    const { ctx, g } = this;
    this.sumSt ||= new WeakMap();
    for (const sm of g.summons || []) {
      const owner = g.s.heroes[sm.owner], P = this.heroPos?.[sm.owner];
      if (!owner || !P || P.hide || P.dead || !this.sprites.ensure(sm.cls)?.ok) continue;
      const age = g.time - sm.born;
      const arrive = Math.max(0, 1 - age / 0.6);
      // se queda un paso adelante del dueño y lo sigue con un resorte (así corre al portal y se mueve con el grupo)
      const st = this.sumSt.get(sm) || { x: P.x + 26 + 70 };
      const want = P.x + 26;   // llega cayendo desde el fondo (arriba), no corriendo por el costado
      st.x = smooth(st.x, want, dt || 1 / 60, 9);
      this.sumSt.set(sm, st);
      const hitting = g.time - sm.hitT < 0.5;
      const moving = P.going || Math.abs(want - st.x) > 1.5;
      const anim = hitting ? 'attack' : moving ? (P.run && this.sprites.hasAnim(sm.cls, 'run') ? 'run' : 'walk') : 'idle';
      const rate = anim === 'walk' ? 2.7 : anim === 'run' ? 2.2 : anim === 'idle' ? 1.7 : 1.35;
      let x = st.x, y = GROUND_Y + 1 + (P.arcY || 0) * 0.5 - arrive * arrive * 150;   // cae
      if (arrive <= 0 && !sm.landed) { sm.landed = true; this.fx.burst(x, GROUND_Y + 1, 14, { speed: 40, angle: -Math.PI / 2, spread: 2.6, colors: ['#c8bca0', '#e8dcc0', '#ffffff'], life: 0.4, drag: 3, size: 1 }); this.fx.ring(x, GROUND_Y + 1, { r1: 14, color: '#ffe27a', life: 0.3, width: 2 }); this.fx.shake(0.5); }
      if (hitting) { const k = (g.time - sm.hitT) / 0.5; x += snap(Math.sin(Math.min(1, k * 1.6) * Math.PI) * 6); }
      else if (!moving) y += Math.sin(g.time * 3.1 + sm.born) > 0.7 ? -1 : 0;   // un saltito de contento
      const alpha = Math.min(1, age / 0.25) * Math.min(1, Math.max(0, sm.t) / 0.5);
      ctx.globalAlpha = alpha;
      this.sprites.draw(ctx, sm.cls, x, y, g.time, { anim, t: hitting ? g.time - sm.hitT : g.time + sm.born, rate });
      ctx.globalAlpha = 1;
    }
  }

  drawHero(i, dt) {
    const { ctx, g } = this;
    const h = g.s.heroes[i], r = g.rt[i];
    const form = g.forms[i]?.t > 0 ? 'taladro' : null;   // Apertura 2009: se ve como El Taladro (otro atlas)
    const skin = form || h.cls;
    if (!r || !this.sprites.ensure(skin)?.ok) return;
    const c = CLASSES[h.cls];
    const hasAtlas = this.sprites.hasAnim(skin, 'attack');
    let x = (this.hx[i] = this.hx[i] === undefined ? g.heroX(i) : smooth(this.hx[i], g.heroX(i), dt, 14));
    // embestida del cuerpo a cuerpo
    let dashRun = false, arcY = 0;
    const d = this.dash.get(h);
    if (d) {
      const wind = d.wind || 0.12, hold = d.hold ?? wind + 0.14, back = d.back ?? 0.2;
      const t = g.time - d.t0;
      const k = t < wind ? t / wind : t < hold ? 1 : Math.max(0, 1 - (t - hold) / back);
      if (t > hold + back) this.dash.delete(h); else { x += snap(d.dist * k); dashRun = t < wind && !d.arc; if (d.arc) arcY = -snap(d.arc * Math.sin(Math.PI * Math.min(1, t / (hold + back * 0.4)))); }
    }
    const sd = this.side.get(h);
    if (sd !== undefined) {
      const k = (g.time - sd) / 0.32;
      if (k >= 1 || k < 0) this.side.delete(h);
      else { x -= snap(Math.sin(k * Math.PI) * 7); if (this.fx.on && k < 0.5 && Math.random() < 0.5) this.fx.add({ x: mx(x) + 3, y: HERO_MID + rnd(-6, 6), vx: 30, life: 0.15, size: 1, color: 'rgba(200,230,255,0.6)', shape: 'streak', drag: 0 }); }
    }
    const wd = this.wander(i, dt, c.reach < 60);
    const advO = this.stepAdvance(i, h, dt);
    if (!form) x += wd.off + advO;
    // a distancia: si un enemigo se le viene encima, da un saltito atrás (y vuelve cuando se va)
    if (c.reach >= 60 && !r.dead && !form) {
      const near = g.enemies.some((e) => e.hp > 0 && e.x - g.heroX(i) < 34 && !ENEMY_RANGE[e.kind]);
      const ev = this.evade.get(h) || { off: 0, cd: 0 };
      if (near && ev.off > -2 && g.time > ev.cd) { ev.cd = g.time + 2.5; if (this.sprites.hasAnim(h.cls, 'dodge')) this.setAnim(h, 'dodge', g.time); else this.hop.set(h, { t0: g.time, h: 4 }); }
      ev.off = smooth(ev.off, near ? -14 : 0, dt, near ? 10 : 2.5);
      this.evade.set(h, ev); x += ev.off;
    }
    if (c.reach < 60 && h.cls !== 'chef') x -= 10;   // el caballero espera un poco atrás; el cocinero se queda en su puesto para no pisar al grupo
    if (this.heroHidden) { this.hpShown.set(h, r.hp); (this.heroPos ||= [])[i] = { x, hide: true }; return; }
    let entering = false;
    if (this.entry && !r.dead) {   // entra corriendo desde la derecha de la pantalla, uno detrás del otro
      const k = (g.time - this.entry.t0 - g.heroOrder().indexOf(i) * 0.14) / 0.85;
      if (k < 1) { x -= (1 - easeOut(Math.max(0, k))) * 150; entering = true; }
      else if (g.time - this.entry.t0 > 1.6) this.entry = null;
    }
    // portal entre fases: corre, se tira de cabeza, desaparece y sale rodando del portal de salida
    let pose = null;
    if (g.transit > 0 && !r.dead) {
      pose = this.portalPose(i, x);
      x = pose.x;
      (this.portalSt ||= {})[i] = { x: pose.x, hide: pose.hide || (pose.dive || 0) > 0.6 };   // la mascota lo sigue
      const once = (key, fn) => { this.portalOnce ||= new Set(); if (!this.portalOnce.has(key + i)) { this.portalOnce.add(key + i); fn(); } };
      if (pose.beamU > 0) once('beam', () => { sfx.play('warp'); if (this.fx.on) this.fx.sparkle(mx(x), HERO_MID, ['#ffffff', '#fff7b0', '#7fd0ff'], 8, 22); });
      if (pose.appear > 0) once('appear', () => { if (this.fx.on) { this.fx.sparkle(mx(x), HERO_MID, ['#ffffff', '#fff7b0', '#7fd0ff'], 8, 22); this.fx.ring(mx(x), GROUND_Y + 1, { r1: 12, color: '#fff7b0', life: 0.35 }); } });
      if (pose.dive > 0) once('dive', () => {
        sfx.play('warp');
        if (this.fx.on) this.fx.burst(mx(PORTAL_IN), PORTAL_Y, 7, { speed: 35, spread: Math.PI * 2, colors: ['#9fe0ff', '#ffffff'], life: 0.3, drag: 2, size: 1 });
      });
      if (pose.roll > 0 && this.portalStyle !== 'beam') once('roll', () => { if (this.fx.on) this.fx.burst(mx(this.portalOutX()), PORTAL_Y - (this.portalStyle === 'leap' ? PORTAL_LIFT : 0), 6, { speed: 40, angle: Math.PI, spread: 1.6, colors: ['#9fe0ff', '#ffffff'], life: 0.3, drag: 2, size: 1 }); });
      if (pose.landed) once('land', () => {
        this.hop.set(h, { t0: g.time, h: 3 });
        if (this.fx.on) this.fx.burst(mx(x), GROUND_Y + 1, 6, { speed: 24, angle: -Math.PI / 2, spread: 2.6, colors: ['#c8bca0', '#e8dcc0'], life: 0.35, drag: 3, size: 1 });
      });
      if (pose.hide) { this.hpShown.set(h, r.hp); (this.heroPos ||= [])[i] = { x: pose.x, hide: true }; return; }
    }
    const rcT = this.recoil.get(h);            // retroceso al disparar / lanzar
    if (rcT !== undefined) { const k = (g.time - rcT) / 0.16; if (k < 1) x -= snap(3 * (1 - k)); }
    if (pose?.run && this.fx.on) {   // al correr hacia el portal: estelas de velocidad y polvo
      if (Math.random() < dt * 30) this.fx.add({ x: mx(x) + 8, y: GROUND_Y - 2 - Math.random() * 24, vx: 90, life: 0.2, size: 1, color: 'rgba(210,235,255,0.7)', shape: 'streak', glow: true, drag: 0 });
      if (Math.random() < dt * 22) this.fx.add({ x: mx(x) + 6, y: GROUND_Y + 1, vx: 26, vy: -9, life: 0.4, size: 2, color: '#b8a88a', drag: 2.5 });
    }
    // retroceso al recibir un golpe (se aleja del enemigo y vuelve)
    const kn = this.knock.get(h);
    if (kn !== undefined) { const k = (g.time - kn) / 0.22; if (k < 1) x -= snap(3 * Math.sin(k * Math.PI)); }
    let an = this.heroAnim(h, r, skin);
    const acting = ['attack', 'attack2', 'cast', 'shoot', 'charge', 'trap', 'hit', 'death', 'dead', 'victory', 'block', 'dodge'].includes(an.name) || (an.name === 'smoke' && !this.moving);
    const formRun = !!form && Math.abs(g.forms[i].x - x) > 4;   // Apertura 2009: corre de un enemigo al otro
    const going = (formRun || dashRun || entering || wd.mv || (g.transit > 0 && this.portalStyle !== 'beam') || this.moving || Math.abs(this.advH[i]?.v || 0) > 3) && !r.dead;
    if (going && !acting) an = { name: (g.transit > 0 || this.moving || dashRun || entering || formRun) && this.sprites.hasAnim(skin, 'run') ? 'run' : 'walk', t0: 0 };
    (this.heroPos ||= [])[i] = { x, going, run: g.transit > 0 || this.moving || dashRun || entering, dead: !!r.dead, hide: false, arcY };   // para que el aliado invocado lo acompañe
    // pasos: rebote de 1 px por pisada y polvo en los pies (más rápido al correr hacia el portal)
    if (an.name === 'smoke' && this.fx.on && skin === 'hunter') {   // el pucho: brasa roja al pitar, nube blanca al soltar y un "?" flotando cuando se queda pensando
      const k = (g.time - an.t0) / Math.max(0.3, this.sprites.animLength(skin, 'smoke') || 1.8);
      const mxp = mx(x) - 6, myp = GROUND_Y - 22;
      if (k > 0.05 && k < 0.55 && Math.random() < dt * 16) this.fx.add({ x: mxp + rnd(-1, 1), y: myp + rnd(-1, 1), vx: -rnd(0, 5), vy: -rnd(4, 12), life: rnd(0.25, 0.5), size: 1, color: Math.random() < 0.5 ? '#ff4a1a' : '#ffb347', glow: true });
      if (k > 0.05 && k < 0.6 && Math.random() < dt * 7) this.fx.add({ x: mxp - 1, y: myp - 2, vx: -rnd(1, 6), vy: -rnd(8, 16), life: rnd(0.7, 1.1), size: 1, color: '#d8dedc', shape: 'puff' });
      if (k > 0.55 && k < 0.8 && Math.random() < dt * 26) this.fx.add({ x: mxp - 2, y: myp, vx: -rnd(6, 20), vy: -rnd(4, 14), life: rnd(0.9, 1.5), size: 2 + (Math.random() < 0.4 ? 1 : 0), color: Math.random() < 0.6 ? '#f2f5f4' : '#c5cdca', shape: 'puff' });
      if (k > 0.78 && !an.q) { an.q = true; this.fx.pop('?', mx(x), GROUND_Y - 40, '#ffe27a'); }
    }
    const stepHz = g.transit > 0 ? 7.5 : an.name === 'run' ? 6 : 4.4;
    const stepPh = (g.time + i * 0.37) * stepHz;
    let bob = hasAtlas ? 0 : snap(Math.sin(g.time * 8 + i));
    if (going && !acting) {
      bob = Math.floor(stepPh * 2) % 2 ? -1 : 0;
      const n = Math.floor(stepPh * 2);
      if (n !== this.stepN[i]) {
        this.stepN[i] = n;
        if (this.fx.on && Math.random() < 0.7) this.fx.add({ x: mx(x) + (n % 2 ? 3 : -3), y: GROUND_Y + 1, vx: 10 + Math.random() * 8, vy: -4 - Math.random() * 5, life: 0.32, size: 1, color: 'rgba(200,190,170,0.75)', drag: 3 });
      }
    }
    // saltito (nivel / fase / jefe) con polvo al caer
    const hp = this.hop.get(h);
    let hopY = 0;
    if (hp) {
      const k = (g.time - hp.t0) / 0.42;
      if (k >= 0 && k < 1) hopY = -snap(Math.sin(k * Math.PI) * hp.h);
      else if (k >= 1) { this.hop.delete(h); if (this.fx.on) this.fx.burst(mx(x), GROUND_Y + 1, 5, { speed: 22, angle: -Math.PI / 2, spread: 2.6, colors: ['#c8bca0', '#e8dcc0'], life: 0.35, drag: 3, size: 1 }); }
    }
    const lunge = !hasAtlas && r.atk > 0 && c.reach < 60 ? 5 : 0;
    const breath = !going && !r.dead ? -snap(Math.sin(g.time * 2.6 + i * 1.7) * 0.7) : 0;   // respiración sutil
    const y = GROUND_Y + bob + breath + hopY + arcY + (pose?.y || 0) + (FOOT_FIX[h.cls]?.[an.name] || 0);
    const st = g.heroStats(i);
    // anticipación y estiramiento al atacar: se encoge un instante y se estira al soltar el golpe
    let sqx = 1, sqy = 1;
    if (['attack', 'attack2', 'shoot', 'cast', 'charge', 'trap'].includes(an.name)) {
      const at = g.time - an.t0;
      if (at < 0.07) { sqx = 0.94; sqy = 1.06; } else if (at < 0.17) { sqx = 1.08; sqy = 0.94; x += c.reach < 60 ? 2 : 0; }
    } else if (hopY < -2) { sqx = 0.94; sqy = 1.06; }
    else if (an.name === 'hit') { sqx = 1.06; sqy = 0.95; }
    if (r.dead) {
      // el caído queda tendido donde cayó y el paisaje se lo lleva; su espíritu (un fantasmita) sale del cuerpo
      // y sigue al grupo flotando en su puesto, sin pegar, hasta que pasan de fase y revive
      if (!this.fallen.has(h)) this.fallen.set(h, { s: this.scroll, x, t: g.time });
      const fl = this.fallen.get(h);
      // en el portal el fantasmita hace el mismo recorrido que su grupo: corre, se mete y sale del otro lado
      let slotX = x, gA = 1;
      if (g.transit > 0) {
        const ps = this.portalPose(i, x);
        slotX = ps.x;
        if (ps.hide || (ps.dive || 0) > 0.6) { gA = 0; fl.gx = ps.x; fl.vx = 0; }
        else if (ps.dive > 0) gA = 1 - ps.dive / 0.6;
        else if (ps.roll > 0) { gA = ps.roll; if (fl.gx < ps.x - 20) fl.gx = ps.x; }
      }
      x = fl.x + DRIFT * (this.scroll - fl.s);
      if (x > -30 && x < W + 30) {
        // con atlas: animación de caída y quedar tendido. Sin atlas: giro exacto de 90° (no rompe la grilla)
        if (hasAtlas) this.sprites.draw(ctx, h.cls, x, GROUND_Y + 1, g.time, { anim: an.name, t: g.time - an.t0 });
        else if (!this.sprites.draw(ctx, h.cls, x, GROUND_Y + 1, 0, { rot: -Math.PI / 2, alpha: 0.6 })) {
          ctx.globalAlpha = 0.5; ctx.fillStyle = c.color; ctx.fillRect(x - 8, GROUND_Y - 4, 16, 4); ctx.globalAlpha = 1;
        }
      }
      const gt = g.time - fl.t;
      if (gt > 0.9) {
        // el fantasmita sigue al grupo con un resorte: flota en ocho alrededor de su puesto, se queda un poco atrás
        // cuando caminan (con la estela hacia atrás) y cuando da su pasiva se acerca al compañero que ayuda
        const u = Math.min(1, (gt - 0.9) / 0.8);
        if (fl.gx == null) { fl.gx = fl.x; fl.gy = GROUND_Y - 4; fl.vx = 0; fl.vy = 0; }
        const tt = g.time + i * 1.9;
        let tx = slotX - (this.moving ? 7 : 2) + Math.sin(tt * 0.8) * 6 + Math.sin(tt * 1.9) * 1.5;
        let ty = GROUND_Y - 16 + Math.sin(tt * 1.6) * 3.5 + Math.sin(tt * 0.55) * 2;
        if (fl.aid && g.time - fl.aid.t < 1.1) {
          const k = Math.sin(Math.min(1, (g.time - fl.aid.t) / 1.1) * Math.PI);
          tx += (fl.aid.x - 6 - tx) * k * 0.8; ty -= k * 4;
        }
        const sd = Math.min(dt, 0.05);
        fl.vx += ((tx - fl.gx) * 9 - fl.vx * 3.2) * sd; fl.vy += ((ty - fl.gy) * 9 - fl.vy * 3.2) * sd;
        if (u < 1) { fl.gx = fl.x + (tx - fl.x) * u * u; fl.gy = GROUND_Y - 4 + (ty - GROUND_Y + 4) * u; fl.vx = 0; fl.vy = 0; }   // sale del cuerpo
        else { fl.gx += fl.vx * sd; fl.gy += fl.vy * sd; }
        const gx = Math.round(fl.gx), gy = Math.round(fl.gy);
        const fade = (0.85 + Math.sin(g.time * 3.1 + i) * 0.15) * gA;   // titila apenas, como una llama fría
        ctx.save();
        // su propio fantasmita (PixelLab), un poco inclinado hacia donde se mueve; si no cargó, el sprite del héroe translúcido
        const gk = 'ghost_' + h.cls;
        if (this.sprites.hasAnim(gk, 'idle')) {
          const lean = Math.max(-0.12, Math.min(0.12, (fl.vx || 0) * 0.004));
          this.sprites.draw(ctx, gk, gx, gy + 4, g.time, { anim: 'idle', t: g.time + i * 0.37, alpha: 0.82 * u * fade, sx: 1 - Math.abs(lean) * 0.3, sy: 1 + Math.abs(lean) * 0.2 });
        } else {
          this.sprites.draw(ctx, h.cls, gx, gy, g.time, { anim: 'idle', t: g.time + i * 0.37, alpha: 0.26 * u * fade, white: true });
          this.sprites.draw(ctx, h.cls, gx, gy, g.time, { anim: 'idle', t: g.time + i * 0.37, alpha: 0.3 * u * fade });
        }
        ctx.restore();
        // estela: chispitas frías que quedan atrás (más largas al caminar)
        if (this.fx.on && gA > 0.5 && Math.random() < dt * (this.moving ? 14 : 6) * u) this.fx.add({ x: mx(gx) + rnd(-3, 3), y: gy - rnd(4, 16), vx: (this.moving ? 1 : 0) * rnd(10, 22) + rnd(-3, 3), vy: -rnd(2, 8), life: 0.8, color: Math.random() < 0.5 ? '#cfe8ff' : '#ffffff', glow: true, size: 1, drag: 1 });
      }
      this.hpShown.set(h, 0);
      return;
    }
    if (this.fallen.has(h)) { this.fallen.delete(h); this.entryOne?.set(h, g.time); }
    this.shadow(x, 13, -(hopY + Math.min(0, pose?.y || 0)));
    // sin silueta blanca: el atlas ya tiene anim "hit"; fallback solo aclara el color del stub
    const looping = an.name === 'idle' || an.name === 'walk' || an.name === 'run';
    const rate = an.name === 'walk' ? (this.moving ? 2.7 : 2.1) : an.name === 'run' ? 2.2 : an.name === 'idle' ? 1.7 : an.name === 'attack' || an.name === 'shoot' || an.name === 'attack2' ? 1.35 : 1;
    if (form) {   // aura verde alrededor, estela verde al correr y un hilo de humo detrás (sin tapar la camiseta)
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const gl = ctx.createRadialGradient(x, y - 14, 10, x, y - 14, 34);   // halo: el centro (la camiseta) queda limpio
      gl.addColorStop(0, 'rgba(70,235,120,0)'); gl.addColorStop(0.4, `rgba(70,235,120,${0.2 + 0.05 * Math.sin(g.time * 8)})`); gl.addColorStop(1, 'rgba(60,210,110,0)');
      ctx.fillStyle = gl; ctx.fillRect(x - 36, y - 50, 72, 72); ctx.restore();
      if (this.fx.on) {
        if (Math.random() < dt * (formRun ? 28 : 8)) this.fx.add({ x: mx(x) + rnd(8, 16), y: GROUND_Y - rnd(3, 30), vx: rnd(14, 40), life: rnd(0.25, 0.45), size: 1, color: Math.random() < 0.5 ? '#3ec46d' : '#b8ffc8', shape: 'streak', glow: true, drag: 1 });
      }
    }
    if (dashRun && this.fx.on && !pose) for (let k = 3; k >= 1; k--) {   // embestida: ecos detrás, como cuadros de velocidad
      this.sprites.draw(ctx, h.cls, x + lunge - k * 5, y, g.time, { anim: an.name, t: looping ? (g.time + i * 0.37) : g.time - an.t0, rate, sx: sqx, sy: sqy, alpha: 0.28 * (1 - k / 4) });
    }
    ctx.save();
    // portal: solo se ve la parte que todavía no entró (o que ya salió), y gira sobre su centro (palomita / vuelta carnero)
    const inPortal = pose && (pose.clipMin !== undefined || pose.clipMax !== undefined);
    if (inPortal) { const a = pose.clipMin ?? -200, b = pose.clipMax ?? W + 200; ctx.beginPath(); ctx.rect(a, -50, b - a, H + 100); ctx.clip(); }
    let dx = x + lunge, dy = y;
    if (pose?.rot) { ctx.translate(snap(x), snap(y - 12)); ctx.rotate(pose.rot); dx = 0; dy = 12; }
    if (!this.sprites.draw(ctx, skin, dx, dy, g.time, { anim: an.name, t: looping ? (g.time + i * 0.37) : g.time - an.t0, rate, sx: sqx * Math.max(0.06, pose?.bsx ?? 1), sy: sqy })) {
      const X = dx, F = (a2, b, w, hh, col) => { ctx.fillStyle = col; ctx.fillRect(X + a2, dy + b, w, hh); };
      F(-5, -16, 10, 12, !hasAtlas && r.hit > 0.06 ? '#ffe8c8' : c.color);
      F(-4, -24, 8, 8, '#f1d2b0');
      F(1, -21, 2, 2, '#222');
      F(-4, -4, 3, 4, '#222'); F(1, -4, 3, 4, '#222');
      switch (h.cls) {
        case 'knight':   F(-5, -26, 10, 4, '#cfd6e0'); F(5, -17, 4, 9, '#8aa0c0'); F(6, -26, 1, 12, '#eee'); break;
        case 'ranger':   F(-5, -26, 10, 3, '#2f8f2f'); F(6, -22, 1, 14, '#8b5a2b'); F(5, -22, 1, 14, '#e8d9a8'); break;
        case 'sorcerer': F(-5, -27, 10, 3, '#5a3a9a'); F(-3, -32, 6, 5, '#5a3a9a'); F(6, -30, 1, 22, '#8b5a2b'); F(5, -32, 3, 3, '#7ff'); break;
        case 'priest':   F(-5, -26, 10, 2, '#fff'); F(-1, -17, 2, 8, '#fff'); F(6, -30, 1, 22, '#d4a82a'); F(5, -32, 3, 3, '#fff7b0'); break;
        case 'hunter':   F(-5, -26, 10, 4, '#3a2a2a'); F(5, -20, 8, 2, '#8b5a2b'); F(8, -23, 1, 8, '#ccc'); break;
      }
    }
    ctx.restore();
    if (inPortal) return;                       // mientras cruza el portal no se dibujan barra ni auras
    // burbuja de Égida y aura de Bendición
    // (en pixel art, como las sombras: contorno escalonado en la grilla, sin óvalos suaves ni brillos que manchen)
    if (g.barrages?.some((b) => b.owner === i) && this.fx.on) {   // nube de humo arriba de todo el campo
      if (Math.random() < dt * 4.5) this.fx.add({ x: rnd(24, W - 24), y: rnd(4, 20), vx: rnd(-6, 6), vy: 0, life: rnd(1.3, 1.9), size: 1, cs: 1.6 + Math.random() * 0.8, shape: 'cloud', drag: 0.2 });   // las nubes de humo de donde llueve
    }
    if (g.barrages?.some((b) => b.owner === i) && this.fx.on) {   // Lluvia verde: hojas cayendo por todo el campo y humo verde alrededor del héroe
      if (Math.random() < dt * 14) this.fx.add({ x: rnd(0, W), y: -4, vx: rnd(-14, 14), vy: rnd(40, 70), ay: 0, drag: 0, life: rnd(1.8, 2.6), size: 2, shape: 'leaf', ph: Math.random() * 6, spin: rnd(-5, 5), px: 10 });
      if (Math.random() < dt * 3) this.fx.add({ x: mx(x) + rnd(-12, 12), y: GROUND_Y - rnd(0, 10), vx: rnd(-6, 6), vy: -rnd(4, 12), life: rnd(0.7, 1.1), size: 1, color: Math.random() < 0.5 ? '#cfd8d2' : '#9be39a', shape: 'puff' });
    }
    if (r.shield > 0) this.pixelOval(x, y - 14, 11, 16, '#7fd0ff', '#cfeeff', 0.5 + 0.2 * Math.sin(g.time * 6 + i), g.time * 6 + i);
    if (g.buff.t > 0) {
      // aura de PixelLab (anillo dorado con rayos que suben); mientras carga, el anillo pixel de antes
      if (!this.sprites.draw(ctx, 'fx_aura', x, GROUND_Y + 3, g.time, { t: g.time + i * 0.23, alpha: 0.9 })) {
        this.pixelOval(x, GROUND_Y + 1, 11, 2, '#ffd34a', '#fff3b0', 0.55 + 0.15 * Math.sin(g.time * 5 + i), g.time * 4 + i);
      }
    }
    const shown = smooth(this.hpShown.get(h) ?? r.hp, r.hp, dt, 10);
    this.hpShown.set(h, shown);
    const topY = Math.max(3 - TOP, y - (this.sprites.height(h.cls) || 30) - 8);
    this.bar(x - 10, topY, 20, 2, shown / st.maxHp, r.shield > 0 ? '#7fd0ff' : '#4cd964', h);
  }

  // Poder especial del jefe: primero marca en rojo dónde va a pegar y enseguida el golpe, a su estilo.
  bossSpecial(e, ex) {
    const fx = this.fx, g = this.g, bx = mx(ex);
    fx.later(0.3, () => sfx.play('bosshit'));
    const T = g.heroOrder().filter((i) => !g.rt[i]?.dead).map((i) => mx(g.heroX(i) + this.advOf(i)));
    if (!T.length) return;
    T.forEach((tx) => {   // aviso: zona roja que late en el piso
      fx.ring(tx, GROUND_Y + 1, { r1: 13, color: '#ff3030', life: 0.32, width: 1 });
      fx.later(0.12, () => fx.ring(tx, GROUND_Y + 1, { r1: 9, color: '#ff8a6a', life: 0.25, width: 1 }));
    });
    const far = Math.max(...T);
    const hit = (fn) => fx.later(0.3, fn);
    switch (e.kind) {
      case 'treant':   // raíces que salen del suelo bajo cada héroe
        hit(() => { T.forEach((tx, j) => fx.later(j * 0.05, () => {
          for (let k = 0; k < 5; k++) fx.add({ x: tx + rnd(-6, 6), y: GROUND_Y, vy: -rnd(90, 150), ay: 260, life: 0.45, size: 2, color: k % 2 ? '#6b4a2a' : '#4f8a3a', shape: 'streak', drag: 0 });
          fx.play('pl_ground_blast', tx, GROUND_Y + 1, { scale: 0.28 });
          fx.burst(tx, GROUND_Y - 4, 6, { speed: 40, angle: -Math.PI / 2, spread: 2, colors: ['#9fd47a', '#4f8a3a', '#6b4a2a'], life: 0.6, gravity: 90, size: 1 });
        })); fx.shake(1.2); });
        break;
      case 'lich':     // lluvia de calaveras verdes
        T.forEach((tx, j) => { for (let k = 0; k < 3; k++) fx.later(0.1 + j * 0.06 + k * 0.07, () => {
          const x = tx + rnd(-5, 5);
          fx.add({ x: x - 10, y: -TOP - 4, vx: 40, vy: 235, life: 0.32, size: 2, color: '#e6e6d6', glow: true, shape: 'star', drag: 0 });
          fx.later(0.3, () => { fx.burst(x, GROUND_Y - 4, 7, { speed: 45, colors: ['#7dffb0', '#e6e6d6', '#ffffff'], life: 0.4, glow: true, gravity: 60, size: 1 }); fx.ring(x, GROUND_Y + 1, { r1: 9, color: '#7dffb0', life: 0.3 }); });
        }); });
        fx.later(0.45, () => fx.shake(0.8));
        break;
      case 'dragon':   // aliento de fuego hacia el grupo
        for (let k = 0; k < 18; k++) fx.later(0.08 + k * 0.018, () => fx.add({ x: bx + 14, y: GROUND_Y - 30 + rnd(-2, 2), vx: rnd(200, 260), vy: rnd(10, 40), life: 0.5, size: 2, color: ['#fff3b0', '#ffd34a', '#ff9a2a', '#e0552a'][k % 4], glow: true, drag: 0.6 }));
        hit(() => { T.forEach((tx) => fx.play('pl_explosion', tx, GROUND_Y - 10, { scale: 0.3 })); fx.flash('#ff9a2a', 0.1); fx.shake(1.1); });
        break;
      case 'leviathan':   // ola que barre el piso
        for (let r = 0; r < 6; r++) for (let k = 0; k < 3; k++) fx.later(0.05 + k * 0.04, () => fx.add({ x: bx + 8, y: GROUND_Y - r * 4, vx: 190 + r * 6, life: (far - bx) / 190 + 0.1, size: 2, color: r > 3 ? '#ffffff' : r % 2 ? '#7fd0ff' : '#2a8aff', glow: r > 3, drag: 0 }));
        hit(() => { T.forEach((tx) => { fx.burst(tx, GROUND_Y - 6, 10, { speed: 60, angle: -Math.PI / 2, spread: 1.6, colors: ['#ffffff', '#7fd0ff'], life: 0.5, gravity: 120, size: 1 }); fx.ring(tx, GROUND_Y + 1, { r1: 14, color: '#7fd0ff', life: 0.35 }); }); fx.shake(1); });
        break;
      case 'aibukowski':   // humo de datos: una nube celeste con píxeles de código que barre al grupo y lo electrocuta
        for (let k = 0; k < 22; k++) fx.later(0.06 + k * 0.016, () => fx.add({ x: bx + 10, y: GROUND_Y - 34 + rnd(-3, 3), vx: rnd(170, 230), vy: rnd(-10, 30), life: (far - bx) / 200 + 0.15, size: k % 3 ? 1 : 2, color: ['#3ad0ff', '#cfeeff', '#ff8a2a', '#7fffd0'][k % 4], glow: true, drag: 0.4 }));
        hit(() => { T.forEach((tx, j) => fx.later(j * 0.05, () => { fx.play('pl_shock', tx, GROUND_Y - 12, { scale: 0.3 }); fx.burst(tx, GROUND_Y - 10, 8, { speed: 50, colors: ['#3ad0ff', '#ffffff', '#ff8a2a'], life: 0.4, glow: true, gravity: 30, size: 1 }); })); fx.flash('#3ad0ff', 0.1); fx.shake(1.1); });
        break;
      case 'titan':    // grieta del caos que corre por el piso hasta el grupo
        for (let k = 0; k <= 10; k++) fx.later(0.06 + k * 0.025, () => {
          const x = bx + (far - bx) * (k / 10);
          fx.burst(x, GROUND_Y, 3, { speed: 50, angle: -Math.PI / 2, spread: 0.7, colors: ['#c06bff', '#ff6bff', '#ffffff'], life: 0.4, glow: true, gravity: 40, size: 1 });
        });
        hit(() => { T.forEach((tx) => fx.play('pl_volt', tx, GROUND_Y - 12, { scale: 0.32 })); fx.flash('#b06bff', 0.1); fx.shake(1.3); });
        break;
    }
  }

  drawEnemy(e, dt) {
    const { ctx, g } = this;
    const col = ENEMY_LOOK[e.kind] || '#c44';
    const size = e.boss ? 2.2 : 1;
    const standIn = e.boss && BOSS_STANDIN[e.kind] && !this.sprites.hasAnim('boss_' + e.kind, 'idle') ? BOSS_STANDIN[e.kind] : null;
    const key = standIn ? 'enemy_' + standIn : e.boss ? 'boss_' + e.kind : 'enemy_' + e.kind;
    const S = this.sprites, hasAtlas = S.hasAnim(key, 'attack');
    const ex0 = (this.sm.has(e) ? this.sm.set(e, smooth(this.sm.get(e), e.x, dt, 22)) : this.sm.set(e, e.x)).get(e);
    if (e.burrow) {   // escorpión enterrado: solo se ve el surco de lava que avanza bajo el piso
      const bx = mx(ex0);
      ctx.save(); ctx.globalAlpha = 0.85; ctx.fillStyle = '#3a1a10'; ctx.fillRect(Math.round(bx) - 6, GROUND_Y, 12, 2);
      ctx.fillStyle = Math.sin(g.time * 20) > 0 ? '#ff8a2a' : '#ffd34a'; ctx.fillRect(Math.round(bx) - 3, GROUND_Y, 6, 1); ctx.restore();
      if (this.fx.on && Math.random() < dt * 30) this.fx.add({ x: bx + rnd(-5, 5), y: GROUND_Y, vx: rnd(-10, 10), vy: -rnd(10, 30), life: 0.35, color: Math.random() < 0.5 ? '#ff8a2a' : '#5a3a2a', size: 1, gravity: 90, glow: Math.random() < 0.4 });
      return;
    }
    const knock = e.hit > 0 ? snap((e.boss ? 2 : 3) * (e.hit / 0.06)) : 0;     // empujón al recibir un golpe
    // empujón grande (crítico / habilidad): sale despedido unos píxeles y vuelve
    const kb = this.kb.get(e); let kbo = 0;
    if (kb) { const k = (g.time - kb.t0) / 0.45; if (k >= 1) this.kb.delete(e); else kbo = snap(kb.d * Math.sin(Math.PI * Math.min(1, k * 1.6)) * (1 - k * 0.5)); }
    // los que llegan corriendo frenan derrapando (se pasan un poco y levantan polvo)
    let skid = 0;
    if (RUNNERS.has(e.kind)) {
      const sk = this.skid.get(e);
      const movingNow = g.time - (this.mv.get(e) ?? -9) < 0.12;
      if (!sk && !movingNow && (e.age || 0) > 0.6) { this.skid.set(e, { t0: g.time }); if (this.fx.on) this.fx.burst(mx(ex0) + 3, GROUND_Y + 1, 6, { speed: 26, angle: 0, spread: 0.9, colors: ['#b8a88a', '#d8c8a8'], life: 0.4, drag: 3, size: 1 }); }
      else if (sk) { const k = (g.time - sk.t0) / 0.3; if (k < 1) skid = -snap(4 * Math.sin(Math.PI * k)); }
    }
    const ex = ex0 + knock + kbo + skid + (e.boss ? (BOSS_BACK[e.kind] || 0) : ((e.slot ?? 0) % 3) * 5);   // los de atrás (y los jefes anchos) se dibujan un poco más lejos   // los de atrás se dibujan un poco más lejos: la fila se lee sin amontonarse
    const bob = hasAtlas ? 0 : Math.abs(Math.sin(g.time * 6 + e.x * 0.1)) * 2 * (e.boss ? 0.5 : 1);
    const ap = e.atkAnim > 0 ? 1 - e.atkAnim / 0.25 : -1;   // progreso del ataque: primero se echa hacia atrás, luego se abalanza
    const lunge = ap < 0 ? 0 : ap < 0.3 ? snap((ap / 0.3) * 3) : -snap(Math.sin(Math.PI * ((ap - 0.3) / 0.7)) * 10);
    const FLY = { bat: 11, ghost: 7, dragon: 3, gull: 10, jelly: 6, voideye: 5, siren: 2, voidmage: 3, drone: 9 };
    // los voladores entran en picada desde arriba y se quedan flotando
    const dive = FLY[e.kind] && !e.boss ? Math.max(0, Math.min(1, (e.x - FRONT_X - 40) / 140)) * 16 : 0;
    const fly = FLY[e.kind] ? snap(FLY[e.kind] + dive + Math.sin(g.time * 3 + (e.slot || 0)) * 2) : 0;
    const stunned = e.stun > 0;
    // ¿camina? (con histéresis: el motor avanza a 30 Hz y el dibujo a 60, así no parpadea entre caminar y quieto)
    const prev = this.ex.get(e);
    if (prev !== undefined && Math.abs(e.x - prev) > 0.01) this.mv.set(e, g.time);
    this.ex.set(e, e.x);
    const walking = g.time - (this.mv.get(e) ?? -9) < 0.12;
    // el ciclo de paso va al ritmo de la velocidad real, para que los pies no patinen
    const speedNow = walking ? (e.walk * (e.slow > 0 ? 0.4 : 1) + (g.marching ? SCROLL_SPEED : 0)) * (e.x > W + 8 ? 3 : 1) : 0;
    const phase = (this.ph.get(e) || 0) + (walking ? dt * Math.min(2.4, Math.max(0.9, speedNow / 18)) : dt * 0.35);
    this.ph.set(e, phase);
    const hop = (e.kind === 'slime' || e.kind === 'jelly') && walking ? snap(Math.abs(Math.sin(phase * Math.PI)) * 2) : 0;
    const y = GROUND_Y - snap(bob) - fly - hop + (e.stun > 0 ? 0 : snap(Math.sin(g.time * 2.2 + (e.slot || 0) * 2) * 0.4));
    // aturdido: sigue respirando (idle con tiempo), no pose congelada; el hit corto no corta el walk
    let an = { name: walking ? 'walk' : 'idle', t: walking ? phase : g.time + (e.slot || 0) * 0.37 };
    if (!stunned) {
      const alen = S.animLength(key, 'attack') || 0.25;
      if (e.atkAnim > 0) {
        const ranged = !!(ENEMY_RANGE[e.kind]);
        let pick = this.atkPick.get(e);
        if (!pick || pick.done) { pick = { name: S.hasAnim(key, 'attack2') && Math.random() < (e.boss ? 0.5 : 0.4) ? 'attack2' : 'attack' }; this.atkPick.set(e, pick); }
        const atkName = ranged && S.hasAnim(key, 'shoot') && pick.name === 'attack' ? 'shoot' : pick.name;
        const alen2 = S.animLength(key, atkName) || alen;
        an = { name: atkName, t: (0.25 - e.atkAnim) * (alen2 / 0.25) };
      } else if (!walking && e.hit > 0.03 && S.hasAnim(key, 'hit')) an = { name: 'hit', t: Math.max(0, 0.06 - e.hit) };
      else if (!walking && S.hasAnim(key, 'taunt')) {      // provocación: cada tantos segundos, mientras espera su turno
        let tt = this.taunt.get(e);
        if (!tt) { tt = { next: g.time + 1.5 + Math.random() * 4, t0: -9 }; this.taunt.set(e, tt); }
        if (g.time > tt.next) { tt.t0 = g.time; tt.next = g.time + 5 + Math.random() * 6; }
        const tl = S.animLength(key, 'taunt');
        if (g.time - tt.t0 < tl) an = { name: 'taunt', t: g.time - tt.t0 };
      }
      if (e.atkAnim <= 0) { const pk = this.atkPick.get(e); if (pk) pk.done = true; }
    }
    const emerge = Math.min(1, (e.age ?? 9) / 0.45);
    if (!this.born.has(e)) { this.born.add(e); if (e.x < W - 8 && this.fx.on) { this.fx.sparkle(mx(e.x), GROUND_Y - 10, ['#7fd0ff', '#ffffff', '#4aa3ff'], 7, 22); this.fx.ring(mx(e.x), GROUND_Y + 1, { r1: 12, color: '#7fd0ff', life: 0.4 }); } }
    if (walking && this.fx.on && Math.random() < dt * 6) this.fx.add({ x: mx(ex) + 4, y: GROUND_Y + 1, vx: 8, vy: -5, life: 0.3, size: 1, color: '#b8a88a', drag: 3 });
    if (e.boss && this.fx.on) {
      const fx = this.fx, prevA = this.bossA.get(e) ?? 0, bc = ENEMY_LOOK[e.kind] || '#ffb02e';
      this.bossA.set(e, e.atkAnim);
      if (e.atkAnim > 0 && prevA <= 0 && this.atkPick.get(e)?.name === 'attack2') this.bossSpecial(e, ex);
      if (e.atkAnim > 0 && prevA <= 0) {        // empieza el golpe: se carga (anillo rojo y temblor)
        fx.ring(mx(ex), GROUND_Y + 1, { r1: 30, color: '#ff4a2a', life: 0.3, width: 2 });
        fx.sparkle(mx(ex), GROUND_Y - 18, ['#ff4a2a', bc, '#ffffff'], 6, 20);
        fx.shake(0.35);
      }
      if (!ENEMY_RANGE[e.kind] && prevA > 0.1 && e.atkAnim <= 0.1) {   // cuerpo a cuerpo: el golpe llega con onda expansiva
        const sx0 = mx(ex);
        fx.ring(sx0, GROUND_Y + 1, { r1: 46, color: bc, life: 0.45, width: 3 });
        fx.later(0.05, () => fx.ring(sx0, GROUND_Y + 1, { r1: 30, color: '#ffffff', life: 0.3, width: 1 }));
        fx.burst(sx0 + 10, GROUND_Y, 14, { speed: 70, angle: 0, spread: 0.5, colors: ['#8a7f72', '#b8ad9a', bc], life: 0.45, drag: 2.5, size: 2 });
        fx.burst(sx0, GROUND_Y, 8, { speed: 30, angle: -Math.PI / 2, spread: 2.4, colors: ['#8a7f72', '#b8ad9a'], life: 0.5, drag: 3, size: 2 });
        fx.shake(1.3);
      }
      const pulse = 0.35 + 0.2 * Math.sin(g.time * 5);
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = pulse * 0.55;
      ctx.fillStyle = ENEMY_LOOK[e.kind] || '#ffb02e';
      ctx.beginPath(); ctx.ellipse(ex, GROUND_Y + 1, 18 + 5 * Math.sin(g.time * 3), 5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      if (Math.random() < dt * 10) this.fx.burst(mx(ex) + (Math.random() * 16 - 8), GROUND_Y - 6 - Math.random() * 18, 2, { speed: 16, angle: -Math.PI / 2, spread: 1.4, colors: [ENEMY_LOOK[e.kind] || '#ffb02e', '#ffffff'], life: 0.55, glow: true, gravity: -12, size: 1 });
      if (Math.floor(g.time * 2) !== Math.floor((g.time - dt) * 2)) this.fx.ring(mx(ex), GROUND_Y + 1, { r1: 22, color: ENEMY_LOOK[e.kind] || '#ffb02e', life: 0.45 });
    }
    this.shadow(ex, (e.boss ? 28 : 13) * (0.4 + 0.6 * emerge));
    // slime/hongo/escarabajo: squash vivo; araña: tembleque de patas
    const jigKinds = { mushroom: 0.45, beetle: 0.3, salamander: 0.35 };
    const jigAmt = jigKinds[e.kind] || 0;
    const jig = jigAmt ? Math.abs(Math.sin(g.time * (walking ? 9 : 5) + (e.slot || 0) * 1.7)) : 0;
    const skitter = e.kind === 'spider' || e.kind === 'crab' ? snap(Math.sin(g.time * 18 + (e.slot || 0)) * (walking ? 1 : 0.4)) : 0;
    const hover = (e.kind === 'voideye' || e.kind === 'gull') ? snap(Math.sin(g.time * 6 + (e.slot || 0)) * 2) : 0;
    const sway = e.kind === 'ghost' || e.kind === 'drowned' ? snap(Math.sin(g.time * 2 + (e.slot || 0)) * 2) : 0;
    // reacción al golpe: achatado + temblor (sin cortar el ciclo de caminata)
    const hk = e.hit > 0 ? e.hit / 0.06 : 0;
    const shake = hk > 0.35 ? (Math.floor(g.time * 90) % 2 ? 1 : -1) : 0;
    const jAmt = jigAmt * (walking ? 1 : 0.55);
    const big = standIn ? 2.3 : e.mini ? 0.6 : e.leader ? 1.04 : e.elite ? 1 : 1;   // el líder de la oleada y los élites, más grandes (el jefe provisorio, mucho más)
    const sxm = (1 - (jig - 0.5) * 0.28 * jAmt) * (1 + 0.1 * hk) * big;
    let sym = (1 + (jig - 0.5) * 0.36 * jAmt) * (1 - 0.1 * hk) * big;
    let sxb = 1;
    if (e.boss && !walking && e.atkAnim <= 0) { const b = Math.sin(g.time * 1.7 + (e.slot || 0)) * 0.025; sym *= 1 + b; sxb = 1 - b * 0.5; }   // respira pesado
    const sh0 = (S.height(key) || (e.boss ? 27 : 13)) * (standIn ? 2.3 : e.leader ? 1.04 : e.elite ? 1 : 1);
    this.enemyLife(e, ex, y, dt, walking, sh0, phase);
    this.eliteAura(e, ex, y, sh0, dt);
    if (walking && AFTER.has(e.kind)) for (let k = 3; k >= 1; k--) S.draw(ctx, key, ex + lunge + sway + k * 4, y, g.time, { anim: an.name, t: an.t, flip: true, alpha: 0.22 * (1 - k / 4) * emerge });   // ecos de los espectrales
    const erate = an.name === 'walk' ? 2.05 : an.name === 'run' ? 2.15 : an.name === 'idle' ? 1.65 : an.name === 'attack' || an.name === 'attack2' || an.name === 'shoot' ? 1.45 : 1;
    const eo = { anim: an.name, t: an.t, flip: true, alpha: emerge, sx: sxm * sxb, sy: sym, rate: erate };
    if ((e.leader || e.elite) && emerge > 0.5) {   // contorno brillante del color del líder (dorado) o del élite (el de su tipo)
      const oc = e.leader ? '#ffd34a' : ELITE_AFFIXES[e.elite].color, oa = (0.7 + 0.3 * Math.sin(g.time * 6)) * emerge, ox = ex + lunge + sway + shake + skitter;
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) S.draw(ctx, key, ox + dx, y + hover + dy, g.time, { ...eo, white: oc, alpha: oa });
    }
    const drawn = S.draw(ctx, key, ex + lunge + sway + shake + skitter, y + hover, g.time, eo);
    if (drawn && e.chill > 0) S.draw(ctx, key, ex + lunge + sway + shake + skitter, y + hover, g.time, { ...eo, white: '#9fd8ff', alpha: 0.35 * emerge });   // escarcha: tiñe la silueta, no un recuadro
    if (!drawn && !S.has(key)) {   // cuadrado de reserva solo si no hay dibujo; mientras carga no se pinta nada
      const w = 12 * size, h = 12 * size;
      ctx.fillStyle = !hasAtlas && e.hit > 0.04 ? '#ffe0c0' : col;
      ctx.fillRect(ex - w / 2 + lunge, y + hover - h, w, h);
      ctx.fillStyle = '#111';
      ctx.fillRect(ex - w / 2 + 2 * size + lunge, y - h + 3 * size, 2 * size, 2 * size);
      ctx.fillRect(ex + 1 * size + lunge, y - h + 3 * size, 2 * size, 2 * size);
      if (e.boss) { ctx.fillStyle = '#ffd34a'; ctx.fillRect(ex - w / 2 + lunge, y - h - 3, w, 2); }
    }
    if (ap >= 0 && ap < 0.4 && !stunned) {            // aviso de ataque: halo luminoso, no silueta blanca
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const pulse = Math.sin((Math.PI * ap) / 0.4);
      ctx.globalAlpha = 0.22 * pulse;
      ctx.fillStyle = ENEMY_LOOK[e.kind] || '#ffaa88';
      ctx.beginPath(); ctx.ellipse(ex + lunge + sway, y - sh0 * 0.45, 10 + 4 * pulse, sh0 * 0.4, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    const sh = (S.height(key) || (e.boss ? 27 : 13)) * (standIn ? 2.3 : e.leader ? 1.04 : e.elite ? 1 : 1);
    this.statusFx(e, ex, y, sh, dt);
    if (stunned) {                                   // estrellitas (aturdido) o cristales (congelado) girando sobre la cabeza
      const ice = e.stunKind === 'ice';
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 3; k++) {
        const a = g.time * 6 + (k * Math.PI * 2) / 3;
        ctx.fillStyle = ice ? '#cfeeff' : '#ffee55';
        ctx.fillRect(snap(ex + Math.cos(a) * 7), snap(y - sh - 4 + Math.sin(a) * 2), 2, 2);
      }
      if (ice) { ctx.globalAlpha = 0.18; ctx.fillStyle = '#7fd0ff'; ctx.fillRect(snap(ex - 9), snap(y - sh), 18, sh); }
      ctx.restore();
    }
    if (e.slow > 0 && this.fx.on && Math.random() < 0.3) this.fx.add({ x: mx(ex) + (Math.random() - 0.5) * 10, y: GROUND_Y - Math.random() * 14, vy: -8, life: 0.4, color: '#7fd0ff', glow: true });
    const bw = e.boss ? 30 : e.leader ? 22 : e.elite ? 18 : 14;
    const top = Math.max((e.boss ? 7 : 3) - TOP + (e.leader || e.elite ? 12 : 0), y - sh - (e.boss ? 10 : 9));   // líder y élite: lugar arriba para su corona/calavera
    this.bar(ex - bw / 2, top, bw, 2, e.hp / e.maxHp, e.boss ? '#ffb02e' : e.elite ? ELITE_AFFIXES[e.elite].color : e.leader ? '#ffffff' : '#ff5a5a', e, !!e.boss);
    // marca arriba de la barra (PixelLab): corona dorada del líder, calavera con el color del élite; flotan y brillan
    const mxp = Math.round(ex), mbob = Math.round(Math.sin(g.time * 3 + (e.slot || 0)) * 1), myp = Math.round(top) - 2 + mbob;
    const mk = (e.leader || e.elite) && this.sprites.ensure(e.leader ? 'ui_crown' : 'ui_eskull');
    if (mk?.ok) {
      const img = mk.img, hh = e.leader ? 9 : 8, ww = Math.round(img.width * hh / img.height), c = e.leader ? '#ffd34a' : ELITE_AFFIXES[e.elite].color;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.35 + 0.2 * Math.sin(g.time * 5);
      ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(mxp, myp - hh / 2, ww * 0.7, hh * 0.65, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      ctx.save(); ctx.imageSmoothingEnabled = false;
      ctx.translate(mxp, 0); ctx.scale(-1, 1); ctx.translate(-mxp, 0);   // el mundo va espejado: la marca queda al derecho
      ctx.drawImage(img, mxp - ww / 2, myp - hh, ww, hh);
      if (e.elite) { ctx.globalAlpha = 0.55; ctx.drawImage(this.sprites.whiteOf(mk, c), mxp - ww / 2, myp - hh, ww, hh); }   // teñida del color de su tipo
      ctx.restore();
      if (this.fx.on && Math.random() < dt * 3) this.fx.add({ x: mx(ex) + rnd(-ww / 2, ww / 2), y: myp - rnd(0, hh), vy: -6, life: 0.35, color: '#ffffff', glow: true, size: 1, drag: 2 });
    }
  }

  // Aura de los élites (anillo pixel en el piso con su color, chispas) y corona del líder
  eliteAura(e, ex, y, sh, dt) {
    if (!e.elite && !e.leader) return;
    const col = e.elite ? ELITE_AFFIXES[e.elite].color : '#ffe9a8';
    this.pixelOval(ex, GROUND_Y + 1, e.leader ? 13 : 11, 2, col, '#ffffff', 0.7 + 0.2 * Math.sin(this.g.time * 6), this.g.time * 5);
    if (this.fx.on && Math.random() < dt * (e.leader ? 8 : 5)) this.fx.add({ x: mx(ex) + rnd(-7, 7), y: y - rnd(2, sh), vy: -rnd(8, 16), life: 0.5, color: col, glow: true, size: 1, drag: 1 });
  }

  // Estados elementales: llamitas (quemadura), chispas (descarga), gotas (sangrado), tinte celeste (escarcha)
  statusFx(e, ex, y, sh, dt) {
    const ctx = this.ctx, fx = this.fx, sx = mx(ex);
    if (!fx.on) return;
    if (e.burn?.t > 0 && Math.random() < dt * 14) fx.add({ x: sx + rnd(-5, 5), y: y - rnd(0, sh * 0.8), vy: -rnd(14, 26), life: 0.4, color: Math.random() < 0.5 ? '#ff8a2a' : '#ffd34a', glow: true, size: 1, drag: 1 });
    if (e.shock > 0 && Math.random() < dt * 8) fx.add({ x: sx + rnd(-6, 6), y: y - rnd(2, sh), vx: rnd(-20, 20), vy: rnd(-20, 20), life: 0.15, color: Math.random() < 0.5 ? '#7fd0ff' : '#ffffff', glow: true, size: 1, drag: 4 });
    if (e.bleed?.t > 0 && Math.random() < dt * 7) fx.add({ x: sx + rnd(-4, 4), y: y - rnd(sh * 0.3, sh * 0.8), vy: rnd(5, 15), life: 0.5, color: '#c01828', size: 1, gravity: 80 });
    if (e.chill > 0 && Math.random() < dt * 5) fx.add({ x: sx + rnd(-6, 6), y: y - rnd(2, sh), vy: rnd(4, 10), life: 0.6, color: Math.random() < 0.5 ? '#cfeeff' : '#9fd8ff', glow: true, size: 1, drag: 1 });   // copitos (el tinte va sobre la silueta)
  }

  // Cada tipo de enemigo tiene su propia "vida": gotas, vapor, brasas, almas, rayos... (siempre en movimiento)
  enemyLife(e, ex, y, dt, walking, sh, phase) {
    const fx = this.fx, g = this.g;
    if (!fx.on) return;
    const sx = mx(ex), t = g.time, mid = y - sh * 0.5, top = y - sh, R = Math.random, rn = (a, b) => a + R() * (b - a);
    const em = (rate, fn) => { if (R() < rate * dt) fn(); };
    const col = (a) => a[Math.floor(R() * a.length)];
    // pisadas pesadas: tiemblan el piso y levantan polvo
    if (walking && (e.kind === 'golem' || e.kind === 'titan' || e.kind === 'treant')) {
      const st = Math.floor(phase * 4);
      if (st !== this.stp.get(e)) { this.stp.set(e, st); if (st % 2 === 0) { fx.shake(e.boss ? 0.45 : 0.18); fx.burst(sx + 4, GROUND_Y + 1, e.boss ? 7 : 4, { speed: 22, angle: -Math.PI / 2, spread: 2.4, colors: ['#8a7f72', '#b8ad9a'], life: 0.4, drag: 3, size: 2 }); } }
    }
    switch (e.kind) {
      case 'slime': em(9, () => fx.add({ x: sx + rn(-5, 5), y: mid + rn(0, 6), vy: 10, ay: 70, life: 0.5, color: '#6aff6a', glow: true })); break;
      case 'goblin': em(walking ? 6 : 1.5, () => fx.add({ x: sx + 4, y: GROUND_Y + 1, vx: 10, vy: -6, life: 0.3, color: '#b8a88a', drag: 3 })); break;
      case 'wolf': em(6, () => fx.add({ x: sx - 9, y: top + 7, vx: -10 + rn(-3, 3), vy: -4, life: 0.6, size: 2, color: 'rgba(220,235,255,0.5)', drag: 1.5 })); break;
      case 'skeleton': em(4, () => fx.add({ x: sx + rn(-4, 4), y: mid + rn(-6, 6), vx: rn(-10, 10), vy: rn(-12, -2), ay: 60, life: 0.35, color: '#e8e2d0' })); break;
      case 'bat': em(16, () => fx.add({ x: sx + rn(-6, 6), y: mid + rn(-4, 4), vx: rn(-8, 8), vy: rn(0, 10), life: 0.4, color: '#c0a0ff', glow: true, drag: 2 })); break;
      case 'ghost': em(18, () => fx.add({ x: sx + rn(-5, 5), y: mid + rn(-6, 8), vx: rn(-4, 4), vy: -rn(6, 16), life: 0.7, color: '#bfeaff', glow: true, drag: 1 })); break;
      case 'imp': em(20, () => fx.add({ x: sx + rn(-4, 4), y: mid + rn(-6, 6), vx: rn(-5, 5), vy: -rn(10, 26), life: 0.5, color: col(['#ff8a2a', '#ffd34a']), glow: true, drag: 1.2 })); break;
      case 'golem': em(walking ? 8 : 2, () => fx.add({ x: sx + rn(-6, 6), y: GROUND_Y, vx: rn(-8, 8), vy: -rn(4, 12), life: 0.45, color: '#8a7f72', size: 2, drag: 2 })); break;
      case 'hellhound': em(28, () => fx.add({ x: sx + rn(-9, 9), y: top + rn(2, 8), vx: rn(-6, 6), vy: -rn(14, 30), life: 0.45, color: col(['#ffd34a', '#ff8a2a', '#e0451a']), glow: true, size: 2, drag: 1 })); break;
      case 'cultist': em(12, () => { const a = t * 3 + R() * 6.28; fx.add({ x: sx + Math.cos(a) * 9, y: mid + Math.sin(a) * 3 - 4, vy: -8, life: 0.5, color: col(['#e07bff', '#ff4ad0']), glow: true, shape: 'star' }); }); break;
      case 'shadow': em(26, () => fx.add({ x: sx + rn(-6, 6), y: mid + rn(-8, 10), vx: rn(-6, 6), vy: -rn(2, 10), life: 0.6, color: '#2a1050', size: 2, drag: 1 })); em(9, () => fx.add({ x: sx + rn(-6, 6), y: mid + rn(-8, 10), vy: -rn(4, 12), life: 0.5, color: '#8a5aff', glow: true })); break;
      case 'voiddemon': em(24, () => fx.add({ x: sx + rn(-7, 7), y: mid + rn(-10, 8), vx: rn(-14, 14), vy: rn(-14, 14), life: 0.5, color: col(['#ff4ad0', '#9a5aff']), glow: true, drag: 2 })); break;
      case 'treant': em(9, () => fx.add({ x: sx + rn(-12, 12), y: top + rn(0, 10), vx: rn(-8, 2), vy: rn(8, 18), life: 1, color: col(['#3a6a2a', '#8a5a2a']), size: 2, drag: 0.5 })); break;
      case 'lich': em(45, () => { const a = t * 4 + R() * 0.6; fx.add({ x: sx + Math.cos(a) * 14, y: mid + Math.sin(a) * 5, life: 0.35, color: '#8aff9a', glow: true, size: 2 }); }); break;
      case 'dragon': em(20, () => fx.add({ x: sx + 14, y: top + 10, vx: 12, vy: -rn(4, 14), life: 0.7, color: col(['#554040', '#ff8a2a', '#2a1a1a']), size: 2, glow: R() < 0.4, drag: 1 })); break;
      case 'jelly': em(10, () => fx.add({ x: sx + rn(-5, 5), y: mid + rn(-4, 6), vy: -rn(4, 10), life: 0.6, color: col(['#ff7ae6', '#ffd0f8']), glow: true })); break;
      case 'drowned': em(14, () => fx.add({ x: sx + rn(-5, 5), y: mid + rn(-6, 8), vx: rn(-3, 3), vy: -rn(8, 18), life: 0.6, color: '#a8e8ff', drag: 1 })); break;
      case 'stonewolf': em(walking ? 7 : 2, () => fx.add({ x: sx + rn(-8, 8), y: GROUND_Y, vx: rn(-6, 6), vy: -rn(6, 14), ay: 60, life: 0.4, color: '#b8b0a0', size: 2 })); break;
      case 'gull': em(10, () => fx.add({ x: sx + rn(-6, 6), y: mid + rn(-4, 4), vx: rn(-8, 8), vy: rn(2, 10), life: 0.5, color: '#ffffff', drag: 2 })); break;
      case 'crab': em(walking ? 6 : 1, () => fx.add({ x: sx + rn(-6, 6), y: GROUND_Y, vx: rn(-8, 8), vy: -rn(3, 8), life: 0.35, color: '#d8c8a0', drag: 3 })); break;
      case 'leviathan': em(30, () => fx.add({ x: sx + rn(-14, 14), y: mid + rn(-10, 14), vx: rn(-4, 4), vy: -rn(10, 26), life: 0.7, color: col(['#a8e8ff', '#5ad0ff', '#ffffff']), size: R() < 0.3 ? 2 : 1, drag: 0.8 })); break;
      case 'titan': em(1.6, () => fx.lightning(sx + rn(-10, 10), top - 4, sx + rn(-8, 8), mid)); em(18, () => fx.add({ x: sx + rn(-12, 12), y: mid + rn(-14, 12), vx: rn(-12, 12), vy: rn(-12, 12), life: 0.45, color: col(['#d06bff', '#ffffff']), glow: true, drag: 2 })); break;
    }
  }

  // Sombra pixel art en la grilla del juego: óvalo escalonado de dos tonos, teñido con el color oscuro del piso
  // (no negro plano), con los bordes punteados. lift = altura en el aire: se achica y se aclara.
  shadow(x, w, lift = 0) {
    const { ctx } = this, P = GROUND_PAL[this.actI] || GROUND_PAL[0];
    const k = 1 - Math.min(0.55, Math.max(0, lift) / 22), hw = Math.max(3, Math.round(w * k)), cx = Math.round(x), y = GROUND_Y + 1;
    const big = hw >= 14, rows = big ? [[-1, 0.66], [0, 1], [1, 0.86], [2, 0.5]] : [[-1, 0.6], [0, 1], [1, 0.72]];
    ctx.save();
    ctx.fillStyle = P.b;
    for (const [dy, f] of rows) {
      const half = Math.max(1, Math.round(hw * f));
      ctx.globalAlpha = 0.5 * k; ctx.fillRect(cx - half + 1, y + dy, half * 2 - 2, 1);
      ctx.globalAlpha = 0.24 * k; ctx.fillRect(cx - half, y + dy, 1, 1); ctx.fillRect(cx + half - 1, y + dy, 1, 1);   // borde punteado
    }
    // núcleo más oscuro justo debajo de los pies
    const core = Math.max(1, Math.round(hw * 0.45));
    ctx.globalAlpha = 0.38 * k; ctx.fillStyle = '#000';
    ctx.fillRect(cx - core, y, core * 2, 1);
    if (big) ctx.fillRect(cx - Math.round(core * 0.7), y + 1, Math.round(core * 1.4), 1);
    ctx.restore();
  }

  // Óvalo de contorno en pixel art: puntos enteros (sin suavizado) en dos tonos; un brillo recorre el borde.
  pixelOval(cx, cy, rx, ry, col, hi, alpha, spin = 0) {
    const { ctx } = this, n = Math.max(16, Math.round((rx + ry) * 3)), seen = new Set();
    cx = Math.round(cx); cy = Math.round(cy);
    ctx.save();
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2, px = cx + Math.round(Math.cos(a) * rx), py = cy + Math.round(Math.sin(a) * ry), key = px * 1000 + py;
      if (seen.has(key)) continue; seen.add(key);
      const lit = Math.cos(a - spin) > 0.75;
      ctx.globalAlpha = alpha * (lit ? 1 : k % 2 ? 0.55 : 0.8);
      ctx.fillStyle = lit ? hi : col; ctx.fillRect(px, py, 1, 1);
    }
    ctx.restore();
  }

  // Barra de vida con marco PixelLab (ui/hpbar.png 32×8, hueco x2-29 y2-5; ui/hpboss.png 48×16 con calavera, hueco x12-37 y5-9):
  // el marco se estira en 3 partes, el relleno tiene brillo arriba y sombra abajo, y lo perdido baja despacio (estela clara).
  bar(x, y, w, h, pct, color, key = null, boss = false) {
    const { ctx } = this, p = Math.max(0, Math.min(1, pct));
    const fr = this.sprites.ensure(boss ? 'ui_hpboss' : 'ui_hpbar');
    let trail = p;
    if (key) { const tr = (this.hpTrail ||= new WeakMap()); const old = tr.get(key) ?? p; trail = old > p ? Math.max(p, old - 0.012) : p; tr.set(key, trail); }
    const X = snap(x), Y = snap(y);
    if (!fr?.ok) {
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(X - 1, Y - 1, w + 2, h + 2);
      ctx.fillStyle = color; ctx.fillRect(X, Y, Math.max(0, snap(w * p)), h);
      return;
    }
    const img = fr.img, [L, R, T, IH] = boss ? [12, 11, 5, 3] : [2, 3, 2, 2], M = img.width - L - R;   // 14/12: más finas (pedido del usuario)
    ctx.save(); ctx.imageSmoothingEnabled = false;
    // se dibuja dentro del mundo espejado: se da vuelta acá para que la calavera quede a la izquierda y se vacíe hacia la derecha
    ctx.translate(X + w / 2, 0); ctx.scale(-1, 1); ctx.translate(-(X + w / 2), 0);
    ctx.drawImage(img, 0, 0, L, img.height, X - L, Y - T, L, img.height);
    ctx.drawImage(img, L, 0, M, img.height, X, Y - T, w, img.height);
    ctx.drawImage(img, img.width - R, 0, R, img.height, X + w, Y - T, R, img.height);
    const fw = Math.round(w * p), tw = Math.round(w * trail);
    if (tw > fw) { ctx.fillStyle = '#fff3c4'; ctx.globalAlpha = 0.85; ctx.fillRect(X + fw, Y, tw - fw, IH); ctx.globalAlpha = 1; }
    if (fw > 0) {
      ctx.fillStyle = color; ctx.fillRect(X, Y, fw, IH);
      ctx.fillStyle = 'rgba(255,255,255,0.38)'; ctx.fillRect(X, Y, fw, 1);
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(X, Y + IH - 1, fw, 1);
    }
    ctx.restore();
  }

  // Textos flotantes, pensados para leerse de un vistazo:
  //  blanco = daño que haces · amarillo con ! = crítico · gris = resistido · rojo con - = daño que recibe un héroe · verde con + = cura · dorado = oro
  // Suben despacio, cada uno en su carril (para no pisarse) y se desvanecen rápido.
  drawFx(f) {
    if (f.k !== 'num') return;
    if (this.g.s.settings.nums === false && !f.gold) return;   // Ajustes: sin números de daño (el oro sigue)
    const { ctx } = this;
    const p = f.t / f.life;
    const lane = ((f.id || 0) % 3 - 1) * 5;
    const x = snap(W - f.x + lane + (f.gold ? 6 : 0));
    const baseY = f.hero || f.heal ? GROUND_Y - 28 : f.gold ? GROUND_Y - 16 : GROUND_Y - 22;
    const y = snap(baseY - (1 - (1 - p) * (1 - p)) * 6);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    const fade = p > 0.55 ? Math.max(0, 1 - (p - 0.55) / 0.45) : 1;
    let txt = String(f.text), col = '#ffffff';
    if (f.hero) { txt = '-' + txt; col = '#ff6b6b'; }
    else if (f.heal) { txt = '+' + txt.replace(/^\+/, ''); col = '#5dff8a'; }
    else if (f.gold) { txt = '+' + txt.replace(/^\+/, ''); col = '#ffd34a'; }
    else if (f.resisted) col = '#9aa0ac';
    else if (f.crit) { txt += '!'; col = '#ffea00'; }
    else if (f.weak) { txt += '!'; col = '#ffa03a'; }
    // Escala 2 siempre (legible en la franja); crítico un pelito más grande vía offset visual.
    drawDigits(ctx, txt, x, y, col, 1, fade, true);
    ctx.restore();
  }
}
