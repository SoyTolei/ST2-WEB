/*!
 * SnowGlobeMelt - bola de nieve en pixel art con el Obelisco y un muñeco de nieve derritiendose en su reposera por el calor de Buenos Aires.
 * Sin dependencias, sin texto. Tocá la bola para agitarla: nieve que se vuelve gotas y el muñeco se rearma para derretirse de nuevo.
 * Uso: un elemento con atributo data-snowglobemelt (ancho a gusto, mantiene proporcion) + este archivo con una etiqueta script.
 * API: var L = SnowGlobeMelt.mount(el, {loop:true, duration:14, onDone:fn, bg:'#02030a'});  L.shake()  L.restart()  L.destroy()  L.renderAt(t)
 */
(function () {
'use strict';
var GW = 176, GH = 200, TAU = Math.PI * 2, GCX = 88, GCY = 80, GR = 68, GY = 100, CX = 112;
var BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
function hash(n) { n = Math.sin(n * 127.1 + 311.7) * 43758.5453; return n - Math.floor(n); }
function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
function ease(x) { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }
function lerp(a, b, u) { return a + (b - a) * u; }
function lg(g, x0, y0, x1, y1, st) { var q = g.createLinearGradient(x0, y0, x1, y1); for (var i = 0; i < st.length; i++) q.addColorStop(st[i][0], st[i][1]); return q; }
function rg(g, x, y, r0, r1, st) { var q = g.createRadialGradient(x, y, r0, x, y, r1); for (var i = 0; i < st.length; i++) q.addColorStop(st[i][0], st[i][1]); return q; }
function ell(g, x, y, rx, ry, col) { g.fillStyle = col; g.beginPath(); g.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), 0, 0, TAU); g.fill(); }
function px(g, x, y, c, a) { g.globalAlpha = a == null ? 1 : clamp(a, 0, 1); g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), 1, 1); g.globalAlpha = 1; }
function melt(t, dur) { return ease((t - 1.0) / (dur - 4.2)); }

function chair(g, q) {
  g.save();
  g.strokeStyle = '#3a3f4a'; g.lineWidth = 2.2;
  g.beginPath(); g.moveTo(CX - 30, GY - 72); g.lineTo(CX - 20, GY + 3); g.moveTo(CX + 26, GY - 12); g.lineTo(CX + 30, GY + 3); g.moveTo(CX - 20, GY - 4); g.lineTo(CX + 28, GY - 4); g.moveTo(CX + 22, GY - 18); g.lineTo(CX + 28, GY - 6); g.stroke();
  for (var s = 0; s < 8; s++) {
    var u0 = s / 8, u1 = (s + 1) / 8; g.fillStyle = s % 2 ? '#f4f8fc' : '#4fb4ea';
    g.beginPath(); g.moveTo(lerp(CX - 33, CX - 14, u0), lerp(GY - 72, GY - 74, u0) + u0 * 0); g.lineTo(lerp(CX - 33, CX - 14, u1), lerp(GY - 72, GY - 74, u1)); g.lineTo(lerp(CX - 22, CX - 2, u1), lerp(GY - 8, GY - 8, u1)); g.lineTo(lerp(CX - 22, CX - 2, u0), GY - 8); g.closePath(); g.fill();
  }
  for (var s2 = 0; s2 < 6; s2++) { g.fillStyle = s2 % 2 ? '#f4f8fc' : '#4fb4ea'; g.fillRect(CX - 18 + s2 * 7.4, GY - 12, 7.4, 8); }
  g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(CX - 18, GY - 5, 44, 2);
  g.restore();
}
function inner(g, t, dur, q) {
  // cielo
  g.fillStyle = lg(g, 0, 10, 0, 112, [[0, '#ff6a24'], [0.55, '#ffae40'], [1, '#ffe08a']]); g.fillRect(0, 0, GW, 112);
  var sx = 120, sy = 38, pul = 1 + 0.06 * Math.sin(t * 2.2);
  g.fillStyle = rg(g, sx, sy, 4, 34, [[0, 'rgba(255,250,210,0.9)'], [0.4, 'rgba(255,225,130,0.45)'], [1, 'rgba(255,200,100,0)']]); g.fillRect(sx - 36, sy - 36, 72, 72);
  g.save(); g.translate(sx, sy); g.rotate(t * 0.3); g.fillStyle = '#fff3b8';
  for (var i = 0; i < 12; i++) { var a = i * TAU / 12, r = (i % 2 ? 13 : 16) * pul + Math.sin(t * 3 + i) * 1.2; g.fillRect(Math.cos(a) * r - 0.8, Math.sin(a) * r - 0.8, 1.6, 1.6); }
  g.restore();
  ell(g, sx, sy, 9 * pul, 9 * pul, '#fff6cc'); ell(g, sx, sy, 7 * pul, 7 * pul, '#ffffff');
  // ciudad
  var cols = ['#b4622f', '#8f4a24'];
  for (var L = 0; L < 2; L++) { var by = L ? 112 : 108; g.fillStyle = cols[L];
    for (var x = 8; x < 168; ) { var w = 6 + hash(x * 1.7 + L * 40) * 9, h = 8 + hash(x * 3.1 + L * 17) * (L ? 15 : 11); g.fillRect(x, by - h, w, h + 6);
      g.fillStyle = L ? '#ffc070' : '#f0a85a'; for (var wy = 2; wy < h - 2; wy += 4) for (var wx = 1; wx < w - 1; wx += 3) if (hash(x + wx * 3 + wy * 7 + L * 9) > 0.55) g.fillRect(x + wx, by - h + wy, 1, 1.4);
      g.fillStyle = cols[L]; x += w + 1; } }
  // Obelisco con estrella
  var ox = 62;
  g.fillStyle = lg(g, ox - 4, 0, ox + 4, 0, [[0, '#fff4dc'], [0.55, '#f1d9b3'], [1, '#c89a68']]);
  g.beginPath(); g.moveTo(ox - 3.6, 114); g.lineTo(ox - 1.6, 40); g.lineTo(ox, 28); g.lineTo(ox + 1.6, 40); g.lineTo(ox + 3.6, 114); g.closePath(); g.fill();
  g.fillStyle = 'rgba(120,70,30,0.3)'; g.beginPath(); g.moveTo(ox, 28); g.lineTo(ox + 1.6, 40); g.lineTo(ox + 3.6, 114); g.lineTo(ox, 114); g.closePath(); g.fill();
  g.fillStyle = '#e8cfa6'; g.fillRect(ox - 6, 111, 12, 3);
  var tw = 0.7 + 0.3 * Math.sin(t * 4); g.fillStyle = '#ffd24a'; g.fillRect(ox - 1, 23, 3, 5); g.fillRect(ox - 3, 25, 7, 1.4); g.fillRect(ox, 21, 1, 9);
  g.globalAlpha = 0.4 * tw; g.fillStyle = '#ffe890'; g.beginPath(); g.arc(ox + 0.5, 25.5, 5, 0, TAU); g.fill(); g.globalAlpha = 1;
  // piso (vereda)
  g.fillStyle = '#7a5a40'; g.fillRect(0, 108, GW, 3);
  g.fillStyle = lg(g, 0, 111, 0, 152, [[0, '#cfae86'], [1, '#e8d0a8']]); g.fillRect(0, 111, GW, 44);
  g.strokeStyle = 'rgba(120,90,60,0.55)'; g.lineWidth = 0.7;
  for (var y = 116; y < 152; y += 5 + (y - 111) * 0.1) { g.beginPath(); g.moveTo(0, y); g.lineTo(GW, y); g.stroke(); }
  for (var xx = -40; xx < GW + 40; xx += 12) { g.beginPath(); g.moveTo(xx, 111); g.lineTo(xx + (xx - 88) * 0.5, 152); g.stroke(); }
  // arbolitos con luces
  [[32, 118, 0], [142, 116, 1]].forEach(function (T) {
    var tx = T[0], tb = T[1]; g.fillStyle = '#5a3a1c'; g.fillRect(tx - 1.5, tb - 3, 3, 4);
    for (var k = 0; k < 4; k++) { var ty = tb - 4 - k * 7, hw = 12 - k * 2.6; g.fillStyle = k % 2 ? '#1f7a38' : '#2a8f45'; g.beginPath(); g.moveTo(tx, ty - 10); g.lineTo(tx + hw, ty); g.lineTo(tx - hw, ty); g.closePath(); g.fill(); }
    g.fillStyle = '#ffd24a'; g.fillRect(tx - 1, tb - 36, 3, 3);
    var lc = ['#ff4646', '#ffd23c', '#5aa0ff', '#ff6ede', '#ffffff']; for (var l = 0; l < 9; l++) { var yy = tb - 8 - hash(l * 3 + T[2]) * 24, hwx = (tb - 4 - yy) * 0.34 * 1.2 + 1, xx2 = tx + (hash(l * 7 + T[2]) * 2 - 1) * Math.min(hwx, 10); var f2 = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 3 + l * 1.7 + T[2])); px(g, xx2, yy, lc[l % 5], f2); if (f2 > 0.8) px(g, xx2, yy - 1, lc[l % 5], 0.4); }
  });
  snowman(g, t, dur);
  // espejismo
  g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = 'rgba(255,240,200,0.16)'; g.lineWidth = 1;
  for (var w = 0; w < 4; w++) { g.beginPath(); for (var x3 = 0; x3 <= GW; x3 += 3) { var y3 = 118 - w * 6 + Math.sin(x3 * 0.09 + t * 2.4 + w * 1.7) * 2; if (x3 === 0) g.moveTo(x3, y3); else g.lineTo(x3, y3); } g.stroke(); }
  g.restore();
}
function flurry(g, t) {
  if (t > 3.8) return;
  for (var i = 0; i < 90; i++) {
    var h1 = hash(i * 1.9), h2 = hash(i * 4.3), a0 = h1 * TAU, rr = Math.sqrt(h2) * 56, x0 = GCX + Math.cos(a0) * rr, y0 = GCY + Math.sin(a0) * rr * 0.9;
    var vx = (hash(i * 7.7) - 0.5) * 30, vy = -20 - hash(i * 5.1) * 30, ts = t * (1 + hash(i) * 0.4);
    var x = x0 + vx * ts * Math.exp(-ts * 0.9) + Math.sin(ts * 3 + i) * 3, y = y0 + vy * ts * Math.exp(-ts * 1.3) + 18 * ts * ts * 0.5 * (ts > 1.2 ? 1 : 0.3) + ts * 7;
    var dx = x - GCX, dy = y - GCY; if (dx * dx + dy * dy > (GR - 3) * (GR - 3) || y > 150) continue;
    var life = 1 - t / 3.8, melted = t > 1.2 + hash(i * 2.1) * 1.2;
    g.globalAlpha = clamp(life * 1.6, 0, 1); g.fillStyle = melted ? '#bfe9ff' : '#ffffff'; g.fillRect(Math.round(x), Math.round(y), melted ? 1 : 2, melted ? 2 : 2); g.globalAlpha = 1;
  }
}
function glass(g, t) {
  g.save(); g.beginPath(); g.arc(GCX, GCY, GR, 0, TAU); g.clip();
  g.fillStyle = rg(g, GCX, GCY, GR * 0.62, GR, [[0, 'rgba(0,10,40,0)'], [1, 'rgba(0,10,40,0.32)']]); g.fillRect(0, 0, GW, GH);
  g.fillStyle = rg(g, GCX - 26, GCY - 30, 2, 40, [[0, 'rgba(255,255,255,0.22)'], [1, 'rgba(255,255,255,0)']]); g.fillRect(0, 0, GW, GH);
  g.restore();
  g.lineWidth = 3.4; g.strokeStyle = lg(g, GCX - GR, GCY - GR, GCX + GR, GCY + GR, [[0, 'rgba(210,240,255,0.95)'], [0.5, 'rgba(110,180,230,0.7)'], [1, 'rgba(60,120,190,0.8)']]); g.beginPath(); g.arc(GCX, GCY, GR + 1, 0, TAU); g.stroke();
  g.lineWidth = 1; g.strokeStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.arc(GCX, GCY, GR - 3, 0, TAU); g.stroke();
  g.lineCap = 'round'; g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,0.85)'; g.beginPath(); g.arc(GCX, GCY, GR - 8, Math.PI * 1.08, Math.PI * 1.38); g.stroke();
  g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,0.55)'; g.beginPath(); g.arc(GCX, GCY, GR - 8, Math.PI * 1.45, Math.PI * 1.52); g.stroke();
  g.strokeStyle = 'rgba(180,225,255,0.5)'; g.lineWidth = 2; g.beginPath(); g.arc(GCX, GCY, GR - 7, Math.PI * 0.18, Math.PI * 0.42); g.stroke(); g.lineCap = 'butt';
  g.fillStyle = 'rgba(255,255,255,0.7)'; g.fillRect(GCX + 40, GCY - 40, 3, 3); g.fillRect(GCX + 45, GCY - 33, 2, 2);
}
function base(g) {
  g.fillStyle = 'rgba(255,170,80,0.10)'; g.beginPath(); g.ellipse(GCX, 192, 74, 6, 0, 0, TAU); g.fill();
  g.fillStyle = '#05060c'; g.beginPath(); g.ellipse(GCX, 192, 62, 4.5, 0, 0, TAU); g.fill();
  g.fillStyle = lg(g, 0, 140, 0, 190, [[0, '#8a3028'], [1, '#4a1612']]);
  g.beginPath(); g.moveTo(40, 190); g.lineTo(52, 150); g.lineTo(124, 150); g.lineTo(136, 190); g.closePath(); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.14)'; g.beginPath(); g.moveTo(52, 150); g.lineTo(62, 150); g.lineTo(54, 190); g.lineTo(40, 190); g.closePath(); g.fill();
  g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.moveTo(124, 150); g.lineTo(136, 190); g.lineTo(122, 190); g.lineTo(116, 150); g.closePath(); g.fill();
  [[150, 4], [168, 2], [187, 3]].forEach(function (b) { g.fillStyle = '#e8b948'; g.fillRect(52 - (b[0] - 150) * 0.3, b[0], 72 + (b[0] - 150) * 0.6, b[1]); g.fillStyle = '#a07a24'; g.fillRect(52 - (b[0] - 150) * 0.3, b[0] + b[1] - 1, 72 + (b[0] - 150) * 0.6, 1); });
  for (var k = 0; k < 7; k++) { g.fillStyle = '#e8b948'; g.fillRect(64 + k * 8, 176, 3, 3); g.fillStyle = '#a07a24'; g.fillRect(64 + k * 8, 179, 3, 1); }
  g.fillStyle = lg(g, 0, 140, 0, 154, [[0, '#f3d27a'], [1, '#a07a24']]); g.beginPath(); g.ellipse(GCX, 148, 44, 6, 0, 0, TAU); g.fill();
  g.fillStyle = '#6a4a14'; g.beginPath(); g.ellipse(GCX, 147, 38, 3.4, 0, 0, TAU); g.fill();
}
function snowman(g, t, dur) {
  g.save(); g.translate(104, 124); g.scale(0.58, 0.58); g.translate(-CX, -GY);
  var q = melt(t, dur), f = 1 - 0.6 * q;
  var r3 = 22 * (1 - 0.55 * q), r2 = 16 * (1 - 0.8 * q), r1 = 11 * (1 - 0.85 * q);
  var yB = GY - r3 * f, yM = yB - (r3 + r2) * f * 0.78, yH = yM - (r2 + r1) * f * 0.78;
  var xM = CX + 3 * q, xH = CX + 9 * q;
  // charco
  var prx = 12 + 38 * q, pry = 2.4 + 5 * q;
  g.fillStyle = 'rgba(70,40,20,0.3)'; g.beginPath(); g.ellipse(CX + 3, GY + 1.5, prx + 4, pry + 1.5, 0, 0, TAU); g.fill();
  g.fillStyle = lg(g, 0, GY - pry, 0, GY + pry + 3, [[0, '#7fc8f0'], [1, '#bfe9ff']]); g.beginPath(); g.ellipse(CX + 3, GY + 2, prx, pry, 0, 0, TAU); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.55)'; g.beginPath(); g.ellipse(CX - prx * 0.3, GY + 1, prx * 0.35, pry * 0.25, 0, 0, TAU); g.fill();
  // sombra
  g.fillStyle = 'rgba(80,45,20,0.3)'; g.beginPath(); g.ellipse(CX - 8, GY + 1, r3 * 0.9, 2.2, 0, 0, TAU); g.fill();
  function ball(x, y, r) { var rx = r, ry = r * f; g.fillStyle = rg(g, x - r * 0.35, y - ry * 0.4, 1, r * 1.15, [[0, '#f2f8ff'], [0.55, '#e4f0fa'], [1, '#a9c6e0']]); g.beginPath(); g.ellipse(x, y, Math.max(0.2, rx), Math.max(0.2, ry), 0, 0, TAU); g.fill(); }
  chair(g, q);
  ball(CX, yB, r3); ball(xM, yM, r2); ball(xH, yH, r1);
  // brillo mojado
  g.fillStyle = 'rgba(200,235,255,0.25)'; g.beginPath(); g.ellipse(CX - r3 * 0.4, yB - r3 * f * 0.3, r3 * 0.12, r3 * f * 0.28, -0.4, 0, TAU); g.fill();
  // chorreras
  for (var k = 0; k < 7; k++) {
    var bx = CX + (hash(k * 2.7) * 2 - 1) * r3 * 0.85, by = yB + r3 * f * 0.55, ln = (GY - by) * clamp(q * 2 - hash(k) * 0.8, 0, 1);
    g.fillStyle = '#d6efff'; g.fillRect(bx - 0.9, by, 1.8, ln + Math.sin(t * 3 + k) * 0.6); g.fillStyle = '#b6e2ff'; g.beginPath(); g.arc(bx, by + ln, 1.4, 0, TAU); g.fill();
  }
  var mx = xM, tilt = 0.3 * q;
  // botones
  if (q < 0.7) { g.fillStyle = '#1b1b22'; for (var b = 0; b < 3; b++) { g.beginPath(); g.arc(mx + b * 0.5, yM - r2 * f * 0.35 + b * r2 * f * 0.4, 1.7, 0, TAU); g.fill(); } }
  // bufanda celeste y blanca
  if (q < 0.8) {
    var sy = (yM - r2 * f * 0.78 + (yH + r1 * f * 0.4)) / 2 + 3.2 * f, sw = r2 * 0.95 + 2;
    for (var s = 0; s < 6; s++) { g.fillStyle = s % 2 ? '#f4f8fc' : '#6cc4f0'; g.fillRect(mx - sw + s * (sw * 2 / 6), sy, sw * 2 / 6 + 0.4, 4); }
    g.fillStyle = '#6cc4f0'; g.fillRect(mx + 3, sy + 3, 4, 10 * (1 - 0.5 * q)); g.fillStyle = '#f4f8fc'; g.fillRect(mx + 3, sy + 8, 4, 2);
  }
  // cabeza: anteojos, nariz, gorro
  var hx = xH, hy = yH, hr = r1, hf = f;
  if (hr > 2.2) {
    var gy2 = hy - hr * hf * 0.12 + 2.8 * q;
    g.fillStyle = '#16141a'; g.beginPath(); g.ellipse(hx - hr * 0.42, gy2, hr * 0.34, hr * 0.26 * hf + 0.4, 0, 0, TAU); g.fill(); g.beginPath(); g.ellipse(hx + hr * 0.42, gy2, hr * 0.34, hr * 0.26 * hf + 0.4, 0, 0, TAU); g.fill();
    g.fillRect(hx - hr * 0.1, gy2 - 0.6, hr * 0.2, 1.2); g.fillStyle = 'rgba(255,255,255,0.4)'; g.fillRect(hx - hr * 0.55, gy2 - 1.4, hr * 0.2, 0.8);
    g.fillStyle = '#ff8a1c'; g.beginPath(); g.moveTo(hx + hr * 0.05, gy2 + hr * 0.3 * hf); g.lineTo(hx + hr * 1.05 + 4 * (1 - q), gy2 + hr * 0.5 * hf + 1.4 * q); g.lineTo(hx + hr * 0.05, gy2 + hr * 0.62 * hf); g.closePath(); g.fill();
    g.fillStyle = '#1b1b22'; for (var m2 = 0; m2 < 5; m2++) { var a2 = (m2 - 2) * 0.32; g.fillRect(hx + Math.sin(a2) * hr * 0.7 - 0.4, gy2 + hr * hf * 0.55 + Math.cos(a2) * 0.6 * (1 - Math.abs(a2)), 1, 1); }
    g.fillStyle = '#6cc4f0'; g.beginPath(); g.moveTo(hx - hr * 0.95, hy - hr * hf * 0.35); g.quadraticCurveTo(hx, hy - hr * hf * 1.45, hx + hr * 0.95, hy - hr * hf * 0.35); g.closePath(); g.fill();
    g.fillStyle = '#f4f8fc'; g.fillRect(hx - hr * 0.95, hy - hr * hf * 0.42, hr * 1.9, 2.2); ell(g, hx, hy - hr * hf * 1.38, 2.2, 2.2, '#f4f8fc');
  }
  // brazos + abanico
  if (q < 0.55) {
    var ar = 1 - 0.5 * q, sx = mx + r2 * 0.85, sy2 = yM - r2 * f * 0.2, wob = Math.sin(t * 9);
    var hx2 = sx + 17 * ar, hy2 = sy2 - 15 * ar + 2 * wob;
    g.strokeStyle = '#5a3a1c'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(sx, sy2); g.lineTo(hx2, hy2); g.moveTo(hx2 - 4 * ar, hy2 + 3 * ar); g.lineTo(hx2 + 3, hy2 - 2); g.stroke();
    g.save(); g.translate(hx2 + 1, hy2 - 1); g.rotate(-0.9 + 0.55 * wob);
    for (var fi = 0; fi < 6; fi++) { g.fillStyle = fi % 2 ? '#ffd23c' : '#e63a3a'; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 9, -1.0 + fi * 0.34, -1.0 + (fi + 1) * 0.34); g.closePath(); g.fill(); }
    g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 0.8; g.beginPath(); g.arc(0, 0, 12, -0.9, 0.2); g.stroke(); g.restore();
    var lx = mx - r2 * 0.85, ly = yM - r2 * f * 0.25; g.strokeStyle = '#5a3a1c'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(lx, ly); g.lineTo(lx - 15 * ar, ly + 6 * ar + 4 * q); g.moveTo(lx - 9 * ar, ly + 3.6 * ar + 2 * q); g.lineTo(lx - 12 * ar, ly - 3 * ar); g.stroke();
  } else {
    g.strokeStyle = '#5a3a1c'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(CX + 30, GY + 3); g.lineTo(CX + 44, GY + 5); g.moveTo(CX - 34, GY + 4); g.lineTo(CX - 48, GY + 2); g.stroke();
    g.save(); g.translate(CX + 56, GY + 3); g.rotate(0.15); for (var fj = 0; fj < 6; fj++) { g.fillStyle = fj % 2 ? '#ffd23c' : '#e63a3a'; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 8, -2.2 + fj * 0.3, -2.2 + (fj + 1) * 0.3); g.closePath(); g.fill(); } g.restore();
  }
  // objetos que terminan flotando en el charco
  var fl = ease((q - 0.78) / 0.2);
  if (fl > 0) {
    var bob = Math.sin(t * 2) * 0.5;
    g.fillStyle = '#6cc4f0'; g.beginPath(); g.ellipse(CX - 14, GY + 2 + bob, 6 * fl, 1.8, 0.1, Math.PI, TAU); g.fill(); g.fillStyle = '#f4f8fc'; g.fillRect(CX - 20, GY + 1.8 + bob, 12 * fl, 1);
    g.fillStyle = '#16141a'; g.fillRect(CX + 6, GY + 1 + bob, 6 * fl, 1.6); g.fillStyle = '#ff8a1c'; g.beginPath(); g.moveTo(CX + 18, GY + 2); g.lineTo(CX + 18 + 9 * fl, GY + 3.2 + bob); g.lineTo(CX + 18, GY + 4); g.closePath(); g.fill();
    g.fillStyle = '#1b1b22'; g.fillRect(CX - 2, GY + 3, 1.6, 1.4); g.fillRect(CX + 1, GY + 4, 1.6, 1.4); g.fillRect(CX + 25, GY + 1.5, 1.6, 1.4);
    g.fillStyle = '#6cc4f0'; g.fillRect(CX - 30, GY + 4 + bob, 9 * fl, 1.8); g.fillStyle = '#f4f8fc'; g.fillRect(CX - 30 + 3 * fl, GY + 4 + bob, 3 * fl, 1.8);
  }
  // gotas de sudor y goteo al charco
  for (var d = 0; d < 6; d++) {
    var per = 1.15 + d * 0.13, ph = ((t * 1 + d * 0.37) % per) / per, st = 0.5 + hash(d) * 0.3, fall = ph * per;
    var side = d % 2 ? 1 : -1, sx0 = xH + side * (hr * 0.85 + 1), sy0 = hy + hr * hf * 0.1;
    if (hr > 2.5 && q < 0.9) { var yy = sy0 + fall * 14 + 0.5 * 70 * fall * fall; if (yy < GY) { g.fillStyle = '#d8f2ff'; g.beginPath(); g.moveTo(sx0 + side * fall * 4, yy - 2.6); g.quadraticCurveTo(sx0 + side * fall * 4 + 1.6, yy, sx0 + side * fall * 4, yy + 1.2); g.quadraticCurveTo(sx0 + side * fall * 4 - 1.6, yy, sx0 + side * fall * 4, yy - 2.6); g.fill(); } }
    var dd = (t * 1.3 + d * 0.5) % 1.3, lx2 = CX + (hash(d * 4.1) * 2 - 1) * prx * 0.7;
    if (q > 0.1 && q < 1) { var yd = by0(d, q, yB, r3, f) + dd * 40 + 0.5 * 120 * dd * dd * 0; if (dd < 0.62) { var ydr = by0(d, q, yB, r3, f) + dd * dd * 70; if (ydr < GY + 1) { g.fillStyle = '#cfeeff'; g.beginPath(); g.arc(lx2 * 0 + CX + (hash(d * 6.3) * 2 - 1) * r3 * 0.8, ydr, 1.3, 0, TAU); g.fill(); } } else { var rr0 = (dd - 0.62) * 22; g.strokeStyle = 'rgba(255,255,255,' + clamp(0.7 - (dd - 0.62) * 1.4, 0, 0.7) + ')'; g.lineWidth = 0.8; g.beginPath(); g.ellipse(CX + (hash(d * 6.3) * 2 - 1) * r3 * 0.8, GY + 2, rr0, rr0 * 0.3, 0, 0, TAU); g.stroke(); } }
  }
  g.restore();
}
function by0(d, q, yB, r3, f) { return yB + r3 * f * 0.55; }

function mount(el, opts) {
  opts = opts || {};
  var dur = opts.duration || 14, loop = opts.loop !== false, bgc = opts.bg || '#02030a';
  var wrap = document.createElement('div');
  wrap.style.cssText = 'position:relative;width:100%;aspect-ratio:' + GW + '/' + GH + ';background:' + bgc + ';overflow:hidden;line-height:0;user-select:none;cursor:pointer;-webkit-tap-highlight-color:transparent';
  var cv = document.createElement('canvas'); cv.style.cssText = 'width:100%;height:100%;display:block;image-rendering:pixelated';
  cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Bola de nieve en pixel art: el Obelisco y un muñeco de nieve con anteojos que se derrite en su reposera por el calor de Buenos Aires.');
  wrap.appendChild(cv); el.appendChild(wrap);
  var ctx = cv.getContext('2d'), lo = document.createElement('canvas'); lo.width = GW; lo.height = GH; var g = lo.getContext('2d', { willReadFrequently: true });
  var DPR = Math.min(2, window.devicePixelRatio || 1), K = 0, raf = 0, t0 = 0, done = false, visible = true, lastNow = 0, shakeT = -10, clock = 0;
  function size() { var k = Math.max(2, Math.round(wrap.clientWidth * DPR / GW)); if (k !== K) { K = k; cv.width = GW * K; cv.height = GH * K; } }
  function draw(t) {
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.fillStyle = bgc; g.fillRect(0, 0, GW, GH);
    var q = melt(t, dur), ts = t - shakeT, sh = ts < 0.9 ? Math.sin(ts * 38) * 2.2 * (1 - ts / 0.9) : 0;
    g.save(); g.translate(sh, Math.abs(sh) * 0.3);
    g.save(); g.beginPath(); g.arc(GCX, GCY, GR, 0, TAU); g.clip(); inner(g, t, dur, q); flurry(g, t); g.restore();
    glass(g, t); g.restore();
    base(g);
    var fo = t > dur - 0.7 ? clamp((t - (dur - 0.7)) / 0.7, 0, 1) : 0, fi = t < 0.35 ? 1 - t / 0.35 : 0, fd = Math.max(fo, fi * 0.0);
    if (fd > 0) { g.fillStyle = 'rgba(2,3,10,' + fd + ')'; g.fillRect(0, 0, GW, GH); }
  }
  function present(t) {
    size(); draw(t);
    var im = g.getImageData(0, 0, GW, GH), d = im.data, L = 9, step = 255 / (L - 1);
    for (var y = 0; y < GH; y++) for (var x = 0; x < GW; x++) { var o = (y * GW + x) * 4, b = (BAY[(y & 3) * 4 + (x & 3)] / 16 - 0.47) * step * 0.85;
      d[o] = Math.round((d[o] + b) / step) * step; d[o + 1] = Math.round((d[o + 1] + b) / step) * step; d[o + 2] = Math.round((d[o + 2] + b) / step) * step; }
    g.putImageData(im, 0, 0);
    ctx.imageSmoothingEnabled = false; ctx.drawImage(lo, 0, 0, GW * K, GH * K);
  }
  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (!visible) { t0 += now - lastNow; lastNow = now; return; }
    lastNow = now; var t = (now - t0) / 1000;
    if (t >= dur) { if (loop) { t0 = now; t = 0; shakeT = 0; } else { present(dur - 0.001); done = true; cancelAnimationFrame(raf); if (opts.onDone) opts.onDone(); return; } }
    present(t);
  }
  function start() { done = false; t0 = performance.now(); lastNow = t0; shakeT = 0; cancelAnimationFrame(raf); raf = requestAnimationFrame(frame); }
  function shake() { t0 = performance.now(); shakeT = 0; if (done) start(); }
  wrap.addEventListener('pointerdown', shake);
  var io = null; if ('IntersectionObserver' in window) { io = new IntersectionObserver(function (e) { visible = e[0].isIntersecting; }, { threshold: 0 }); io.observe(wrap); }
  if (opts.freeze != null) { shakeT = -10; present(opts.freeze); } else start();
  return { shake: shake, restart: start, destroy: function () { cancelAnimationFrame(raf); if (io) io.disconnect(); wrap.remove(); }, renderAt: function (t) { shakeT = -10; present(t); } };
}
window.SnowGlobeMelt = { mount: mount };
function auto() { var els = document.querySelectorAll('[data-snowglobemelt]'); for (var i = 0; i < els.length; i++) if (!els[i].__sg) els[i].__sg = mount(els[i], { loop: !els[i].hasAttribute('data-once') }); }
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', auto); else auto();
})();
