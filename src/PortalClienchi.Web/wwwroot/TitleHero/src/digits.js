// Dígitos pixel 5×7 sin anti-alias (fillRect). Evita blur de fuentes canvas.
const GW = 5, GH = 7;
const GLYPHS = {
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  '3': ['01110', '10001', '00001', '00110', '00001', '10001', '01110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['01110', '10000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00001', '01110'],
  '+': ['00000', '00100', '00100', '11111', '00100', '00100', '00000'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  '!': ['00100', '00100', '00100', '00100', '00100', '00000', '00100'],
  'K': ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  'M': ['10001', '11011', '10101', '10001', '10001', '10001', '10001'],
  '.': ['00000', '00000', '00000', '00000', '00000', '00000', '00100'],
};

const SMALL = {
  '0': ['1110', '1010', '1010', '1010', '1110'],
  '1': ['0100', '1100', '0100', '0100', '1110'],
  '2': ['1110', '0010', '1110', '1000', '1110'],
  '3': ['1110', '0010', '0110', '0010', '1110'],
  '4': ['1010', '1010', '1110', '0010', '0010'],
  '5': ['1110', '1000', '1110', '0010', '1110'],
  '6': ['1110', '1000', '1110', '1010', '1110'],
  '7': ['1110', '0010', '0100', '0100', '0100'],
  '8': ['1110', '1010', '1110', '1010', '1110'],
  '9': ['1110', '1010', '1110', '0010', '1110'],
  '+': ['0000', '0100', '1110', '0100', '0000'],
  '-': ['0000', '0000', '1110', '0000', '0000'],
  '!': ['0100', '0100', '0100', '0000', '0100'],
  '.': ['0000', '0000', '0000', '0000', '0100'],
};

export function drawDigits(ctx, text, x, y, color = '#ffffff', scale = 1, alpha = 1, small = false) {
  // Sin alpha fraccionario: el canvas upscaleado + globalAlpha se ve borroso.
  if (alpha < 0.35) return;
  const glyphs = small ? SMALL : GLYPHS;
  const gw = small ? 4 : GW;
  const gh = small ? 5 : GH;
  const s = Math.max(1, Math.round(scale));
  const str = String(text);
  let tw = 0;
  for (const ch of str) if (glyphs[ch]) tw += (gw + 1) * s;
  tw = Math.max(0, tw - s);
  let cx = Math.round(x - tw / 2);
  const cy = Math.round(y - (gh * s) / 2);
  const prevSmooth = ctx.imageSmoothingEnabled;
  const prevAlpha = ctx.globalAlpha;
  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha = 1;
  for (const ch of str) {
    const g = glyphs[ch];
    if (!g) continue;
    for (let row = 0; row < gh; row++) {
      for (let col = 0; col < gw; col++) {
        if (g[row][col] !== '1') continue;
        ctx.fillStyle = '#000';
        ctx.fillRect(cx + col * s + s, cy + row * s + s, s, s);
      }
    }
    for (let row = 0; row < gh; row++) {
      for (let col = 0; col < gw; col++) {
        if (g[row][col] !== '1') continue;
        ctx.fillStyle = color;
        ctx.fillRect(cx + col * s, cy + row * s, s, s);
      }
    }
    cx += (gw + 1) * s;
  }
  ctx.imageSmoothingEnabled = prevSmooth;
  ctx.globalAlpha = prevAlpha;
}
