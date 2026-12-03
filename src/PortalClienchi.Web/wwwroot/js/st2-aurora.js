/**
 * Fondo "Aurora" (React Bits) detrás del login, en vanilla WebGL2.
 * Una franja de luz que ondula arriba, con los colores de la web (violeta → naranja → violeta).
 * Solo corre mientras el login está visible; con "reducir movimiento" queda quieta.
 */

const VERT = `#version 300 es
in vec2 position;
void main() { gl_Position = vec4(position, 0.0, 1.0); }`;

const FRAG = `#version 300 es
precision highp float;
uniform float uTime;
uniform float uAmplitude;
uniform vec3 uColorStops[3];
uniform vec2 uResolution;
uniform float uBlend;
out vec4 fragColor;

vec3 permute(vec3 x) { return mod(((x * 34.0) + 1.0) * x, 289.0); }

float snoise(vec2 v) {
  const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
  vec2 i = floor(v + dot(v, C.yy));
  vec2 x0 = v - i + dot(i, C.xx);
  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;
  i = mod(i, 289.0);
  vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
  vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
  m = m * m;
  m = m * m;
  vec3 x = 2.0 * fract(p * C.www) - 1.0;
  vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;
  m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
  vec3 g;
  g.x = a0.x * x0.x + h.x * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}

vec3 ramp(float f) {
  if (f < 0.5) return mix(uColorStops[0], uColorStops[1], f / 0.5);
  return mix(uColorStops[1], uColorStops[2], (f - 0.5) / 0.5);
}

void main() {
  vec2 uv = gl_FragCoord.xy / uResolution;
  vec3 rampColor = ramp(uv.x);
  float height = snoise(vec2(uv.x * 2.0 + uTime * 0.1, uTime * 0.25)) * 0.5 * uAmplitude;
  height = exp(height);
  height = (uv.y * 2.0 - height + 0.2);
  float intensity = 0.6 * height;
  float midPoint = 0.20;
  float auroraAlpha = smoothstep(midPoint - uBlend * 0.5, midPoint + uBlend * 0.5, intensity);
  vec3 auroraColor = intensity * rampColor;
  fragColor = vec4(auroraColor * auroraAlpha, auroraAlpha);
}`;

const DEFAULTS = {
  colorStops: ["#5b4fd6", "#f97316", "#7c6cf0"],
  amplitude: 1.1,
  blend: 0.55,
  speed: 0.6,
};

let host = null;
let canvas = null;
let gl = null;
let program = null;
let uniforms = {};
let raf = 0;
let running = false;
let startedAt = 0;
let resizeObs = null;
let opts = { ...DEFAULTS };

function hexToRgb(hex) {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function reducedMotion() {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

function compile(type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

function setupGl() {
  canvas = document.createElement("canvas");
  canvas.className = "st2-login-aurora-canvas";
  canvas.setAttribute("aria-hidden", "true");
  gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: true });
  if (!gl) return false;
  const vs = compile(gl.VERTEX_SHADER, VERT);
  const fs = compile(gl.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) return false;
  program = gl.createProgram();
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;
  gl.useProgram(program);

  // Triángulo que cubre toda la pantalla.
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(program, "position");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  for (const name of ["uTime", "uAmplitude", "uColorStops", "uResolution", "uBlend"]) {
    uniforms[name] = gl.getUniformLocation(program, name);
  }
  gl.uniform1f(uniforms.uAmplitude, opts.amplitude);
  gl.uniform1f(uniforms.uBlend, opts.blend);
  gl.uniform3fv(uniforms.uColorStops, new Float32Array(opts.colorStops.flatMap(hexToRgb)));
  gl.clearColor(0, 0, 0, 0);
  host.appendChild(canvas);
  return true;
}

function resize() {
  if (!gl || !host) return;
  // Resolución reducida: es un degradé suave, no hace falta más y ahorra GPU.
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5) * 0.6;
  const w = Math.max(1, Math.round(host.clientWidth * dpr));
  const h = Math.max(1, Math.round(host.clientHeight * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  gl.viewport(0, 0, w, h);
  gl.uniform2f(uniforms.uResolution, w, h);
  if (!running) draw(performance.now());
}

function draw(now) {
  gl.uniform1f(uniforms.uTime, ((now - startedAt) / 1000) * opts.speed + 4);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

function loop(now) {
  if (!running) return;
  draw(now);
  raf = requestAnimationFrame(loop);
}

function gateVisible() {
  const gate = document.getElementById("st2-access-gate");
  return !!gate
    && !gate.classList.contains("hidden")
    && document.body.classList.contains("show-access-gate")
    && document.visibilityState !== "hidden";
}

function sync() {
  if (!gl) return;
  const want = gateVisible() && !reducedMotion();
  if (want && !running) {
    running = true;
    raf = requestAnimationFrame(loop);
  } else if (!want && running) {
    running = false;
    cancelAnimationFrame(raf);
  }
  if (gateVisible() && !running) draw(performance.now());
}

/** Monta la aurora en #st2-login-aurora. Devuelve false si no hay WebGL2 (queda el degradé CSS). */
export function initLoginAurora(options = {}) {
  host = document.getElementById("st2-login-aurora");
  if (!host || gl) return !!gl;
  opts = { ...DEFAULTS, ...options };
  startedAt = performance.now();
  if (!setupGl()) {
    canvas?.remove();
    gl = null;
    return false;
  }
  resizeObs = new ResizeObserver(resize);
  resizeObs.observe(host);
  resize();
  document.addEventListener("visibilitychange", sync);
  document.addEventListener("st2:access-gate-shown", () => requestAnimationFrame(sync));
  document.addEventListener("st2:access-gate-hidden", sync);
  document.addEventListener("st2:session-changed", sync);
  requestAnimationFrame(() => {
    sync();
    host?.classList.add("is-ready");
  });
  return true;
}
