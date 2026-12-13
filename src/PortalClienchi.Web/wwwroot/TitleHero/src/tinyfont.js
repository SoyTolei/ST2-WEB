// Letra pixel chica (mayúsculas de 6 px de alto) para los textos que flotan sobre la pelea
// (¡Esquiva!, ¡NIVEL!, nombres de habilidades). La TBHPixel mide 8 px de mayúscula y en el mundo de 60 px
// de alto tapaba demasiado y se cortaba arriba. Cada píxel cae en la grilla del juego.
import { TOP as SKY } from './data.js';
const G = {
  A: ['.##.', '#..#', '#..#', '####', '#..#', '#..#'],
  B: ['###.', '#..#', '###.', '#..#', '#..#', '###.'],
  C: ['.###', '#...', '#...', '#...', '#...', '.###'],
  D: ['###.', '#..#', '#..#', '#..#', '#..#', '###.'],
  E: ['####', '#...', '###.', '#...', '#...', '####'],
  F: ['####', '#...', '###.', '#...', '#...', '#...'],
  G: ['.###', '#...', '#.##', '#..#', '#..#', '.###'],
  H: ['#..#', '#..#', '####', '#..#', '#..#', '#..#'],
  I: ['###', '.#.', '.#.', '.#.', '.#.', '###'],
  J: ['..##', '...#', '...#', '...#', '#..#', '.##.'],
  K: ['#..#', '#.#.', '##..', '#.#.', '#..#', '#..#'],
  L: ['#...', '#...', '#...', '#...', '#...', '####'],
  M: ['#...#', '##.##', '#.#.#', '#...#', '#...#', '#...#'],
  N: ['#..#', '##.#', '#.##', '#..#', '#..#', '#..#'],
  O: ['.##.', '#..#', '#..#', '#..#', '#..#', '.##.'],
  P: ['###.', '#..#', '#..#', '###.', '#...', '#...'],
  Q: ['.##.', '#..#', '#..#', '#..#', '#.#.', '.#.#'],
  R: ['###.', '#..#', '#..#', '###.', '#.#.', '#..#'],
  S: ['.###', '#...', '.##.', '...#', '...#', '###.'],
  T: ['###', '.#.', '.#.', '.#.', '.#.', '.#.'],
  U: ['#..#', '#..#', '#..#', '#..#', '#..#', '.##.'],
  V: ['#...#', '#...#', '#...#', '.#.#.', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '##.##', '#...#'],
  X: ['#..#', '#..#', '.##.', '.##.', '#..#', '#..#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..'],
  Z: ['####', '...#', '..#.', '.#..', '#...', '####'],
  0: ['.##.', '#..#', '#.##', '##.#', '#..#', '.##.'],
  1: ['.#.', '##.', '.#.', '.#.', '.#.', '###'],
  2: ['.##.', '#..#', '..#.', '.#..', '#...', '####'],
  3: ['###.', '...#', '.##.', '...#', '...#', '###.'],
  4: ['#..#', '#..#', '####', '...#', '...#', '...#'],
  5: ['####', '#...', '###.', '...#', '...#', '###.'],
  6: ['.##.', '#...', '###.', '#..#', '#..#', '.##.'],
  7: ['####', '...#', '..#.', '.#..', '.#..', '.#..'],
  8: ['.##.', '#..#', '.##.', '#..#', '#..#', '.##.'],
  9: ['.##.', '#..#', '#..#', '.###', '...#', '.##.'],
  '!': ['#', '#', '#', '#', '.', '#'],
  '¡': ['#', '.', '#', '#', '#', '#'],
  '?': ['.##.', '#..#', '..#.', '.#..', '....', '.#..'],
  '¿': ['..#.', '....', '..#.', '.#..', '#..#', '.##.'],
  '.': ['.', '.', '.', '.', '.', '#'],
  ',': ['.', '.', '.', '.', '#', '#'],
  ':': ['.', '#', '.', '.', '#', '.'],
  "'": ['#', '#', '.', '.', '.', '.'],
  '-': ['...', '...', '###', '...', '...', '...'],
  '+': ['...', '.#.', '###', '.#.', '...', '...'],
  '%': ['#..#', '...#', '..#.', '.#..', '#...', '#..#'],
  ' ': ['..', '..', '..', '..', '..', '..'],
};
// vocales con tilde, Ñ y Ü: la letra base con una marca arriba (filas -2 y -1)
const MARK = { 'Á': ['A', 'acute'], 'É': ['E', 'acute'], 'Í': ['I', 'acute'], 'Ó': ['O', 'acute'], 'Ú': ['U', 'acute'], 'Ñ': ['N', 'tilde'], 'Ü': ['U', 'dots'] };
const TOP = 3;   // filas libres arriba para tildes
const H = 6;

function glyph(ch) {
  if (G[ch]) return { rows: G[ch], mark: null };
  const m = MARK[ch];
  if (m) return { rows: G[m[0]], mark: m[1] };
  return null;
}

const CACHE = new Map();
const rgb = (() => { let g; return (col) => { g ||= Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true }); g.clearRect(0, 0, 1, 1); g.fillStyle = col; g.fillRect(0, 0, 1, 1); return g.getImageData(0, 0, 1, 1).data; }; })();

export function tinySprite(text, color = '#ffffff', outline = '#000000') {
  const str = String(text).toUpperCase();
  const key = `${str}|${color}|${outline}`;
  let cv = CACHE.get(key);
  if (cv) return cv;
  const gl = [...str].map(glyph).filter(Boolean);
  const inner = Math.max(1, gl.reduce((w, g) => w + g.rows[0].length + 1, -1));
  const w = inner + 2, h = TOP + H + 2;
  const on = new Uint8Array(w * h);
  let cx = 1;
  for (const g of gl) {
    const gw = g.rows[0].length;
    g.rows.forEach((row, y) => { for (let x = 0; x < gw; x++) if (row[x] === '#') on[(y + TOP + 1) * w + cx + x] = 1; });
    if (g.mark) {
      const mid = cx + (gw >> 1);
      const pts = g.mark === 'acute' ? [[mid + (gw > 3 ? 0 : 1), TOP - 1], [mid - (gw > 3 ? 1 : 0), TOP]]
        : g.mark === 'tilde' ? [[cx, TOP], [cx + 1, TOP - 1], [cx + 2, TOP], [cx + 3, TOP - 1]]
          : [[cx, TOP], [cx + gw - 1, TOP]];
      for (const [x, y] of pts) on[y * w + x] = 1;
    }
    cx += gw + 1;
  }
  cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  const img = g.createImageData(w, h), d = img.data, c = rgb(color), o = rgb(outline);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    let col = null;
    if (on[i]) col = c;
    else if ((x > 0 && on[i - 1]) || (x < w - 1 && on[i + 1]) || (y > 0 && on[i - w]) || (y < h - 1 && on[i + w])) col = o;
    if (col) { d[i * 4] = col[0]; d[i * 4 + 1] = col[1]; d[i * 4 + 2] = col[2]; d[i * 4 + 3] = 255; }
  }
  g.putImageData(img, 0, 0);
  CACHE.set(key, cv);
  if (CACHE.size > 160) CACHE.delete(CACHE.keys().next().value);
  return cv;
}

// centrado en x; y = centro de las mayúsculas. Nunca se sale por arriba del mundo.
export function tinyText(ctx, text, x, y, color, outline) {
  const cv = tinySprite(text, color, outline);
  const top = Math.max(-SKY - TOP + 1, Math.round(y - H / 2) - TOP - 1);   // puede subir hasta el borde real (cielo extra SKY)
  ctx.save(); ctx.imageSmoothingEnabled = false;
  ctx.drawImage(cv, Math.round(x - cv.width / 2), top);
  ctx.restore();
  return cv.width;
}
