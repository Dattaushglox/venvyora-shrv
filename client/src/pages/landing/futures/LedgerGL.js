/*
 * WebGL2 renderer for the landing's "futures ledger".
 *
 * Technique (same idea as our Tenzyl sheets): every element of a page — paper strips, rules, bubbles,
 * printed numbers and headers — is one instanced quad lying on a ground plane. The vertex shader projects
 * its corners through a real camera (height, pitch, yaw, roll, zoom), so bubbles foreshorten into ellipses
 * and type tilts with the paper. One page is uploaded once and drawn a few times per frame at different
 * offsets; only the futures being run are rebuilt each frame. A frame is a handful of draw calls.
 *
 * A page: a header, then rows of futures. Each row has GROUPS futures; each future is its number and
 * three bubbles — year one, two and three.
 */

export const GROUPS = 7                  // futures per row
export const SLOTS = 5                   // per future: 3 year bubbles + 2 gap slots
export const COLS = GROUPS * SLOTS
export const DX = 0.74                   // slot spacing
export const R = 0.24                    // bubble radius
export const PAGE = 44                   // rows per page, including header and margin
export const HEAD = 6
export const Q_ROWS = PAGE - HEAD - 2
export const HALF_W = (COLS / 2) * DX + 0.7
export const worldX = (c) => (c - COLS / 2 + 0.5) * DX
export const bubbleX = (group, year) => worldX(group * SLOTS + year + 1)
export const rowKind = (row) => { const r = ((row % PAGE) + PAGE) % PAGE; return r < HEAD ? 'head' : r < HEAD + Q_ROWS ? 'q' : 'gap' }

const F = 16 // floats per instance: 4 × vec4
export const KIND = { disc: 0, ring: 1, rect: 2, glyph: 4, solid: 5 }
export const MODE = { ink: 0, fog: 1, fogNear: 2, inkNear: 3 }

const VS = `#version 300 es
precision highp float;
layout(location=0) in vec2 corner;
layout(location=1) in vec4 a0;   // x, z, half width, half depth
layout(location=2) in vec4 a1;   // rgba
layout(location=3) in vec4 a2;   // glyph uv rect, or ring thickness in .x
layout(location=4) in vec4 a3;   // kind, -, min bubble px, alpha mode
uniform vec4 uCam;   // camX, h, pitch, yaw
uniform vec4 uCam2;  // roll, focal px, W, H
uniform vec4 uFx;    // dim, -, -, z offset
out vec2 vUv; out vec4 vColor; out vec4 vUvRect; flat out float vKind; out float vThick;

vec3 toCam(vec2 p) {
  float X = p.x - uCam.x, Y = -uCam.y, Z = p.y;
  float cy = cos(uCam.w), sy = sin(uCam.w);
  float X2 = X * cy - Z * sy, Z2 = X * sy + Z * cy;
  float cp = cos(uCam.z), sp = sin(uCam.z);
  return vec3(X2, Y * cp + Z2 * sp, -Y * sp + Z2 * cp);
}
void main() {
  float kind = a3.x;
  float pad = kind < 1.5 ? 1.18 : 1.0;          // room for the anti-aliased edge of circles
  vec2 center = vec2(a0.x, a0.y + uFx.w);
  vec3 c = toCam(center);
  vec3 q = toCam(center + corner * a0.zw * pad);
  float f = uCam2.y;
  float rpx = ${R.toFixed(2)} * f / max(c.z, 0.01);   // how big a bubble is on screen here
  float fog = clamp(1.0 - c.z / 42.0, 0.0, 1.0);
  float ink = fog * fog * (1.0 - uFx.x * 0.5);
  float near = clamp(18.0 / max(rpx, 0.001), 0.22, 1.0);
  float m = a3.w;
  float a = a1.a * (m < 0.5 ? ink : m < 1.5 ? fog : m < 2.5 ? fog * near : ink * near);
  a = min(a, 1.0);
  a *= smoothstep(a3.z * 0.8, a3.z * 1.25 + 0.001, rpx);   // fine print disappears when it gets too small
  a *= smoothstep(0.35, 1.4, c.z);                           // fade near the lens instead of popping
  vColor = vec4(a1.rgb, a);
  vUv = corner * pad; vUvRect = a2; vKind = kind; vThick = a2.x;
  if (c.z < 0.35 || a < 0.004) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }   // cull whole instances
  vec2 s = q.xy * f / max(q.z, 0.12);
  float cr = cos(uCam2.x), sr = sin(uCam2.x);
  s = vec2(s.x * cr - s.y * sr, s.x * sr + s.y * cr);
  gl_Position = vec4(s.x / (uCam2.z * 0.5), s.y / (uCam2.w * 0.5), 0.0, 1.0);
}`

const FS = `#version 300 es
precision highp float;
in vec2 vUv; in vec4 vColor; in vec4 vUvRect; flat in float vKind; in float vThick;
uniform sampler2D uGlyphs;
out vec4 o;
void main() {
  float a;
  if (vKind < 0.5) {                       // disc
    float d = length(vUv); float aa = fwidth(d);
    a = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, d);
  } else if (vKind < 1.5) {                // ring
    float d = length(vUv); float aa = fwidth(d);
    float t = max(vThick, aa * 1.1);
    a = smoothstep(1.0 - t - aa, 1.0 - t + aa, d) * (1.0 - smoothstep(1.0 - aa, 1.0 + aa, d));
  } else if (vKind < 2.5) {                // thin rule: fade by on-screen width so it never crawls
    vec2 d = abs(vUv); vec2 aa = fwidth(vUv);
    a = (1.0 - smoothstep(1.0 - aa.x, 1.0 + aa.x, d.x)) * (1.0 - smoothstep(1.0 - aa.y, 1.0 + aa.y, d.y));
    a *= clamp(min(2.0 / max(aa.x, 1e-4), 2.0 / max(aa.y, 1e-4)) / 1.6, 0.0, 1.0);
  } else if (vKind < 4.5) {                // glyph from the atlas
    a = texture(uGlyphs, mix(vUvRect.xy, vUvRect.zw, vUv * 0.5 + 0.5)).a;
  } else { a = 1.0; }                      // paper
  a *= vColor.a;
  if (a < 0.003) discard;
  o = vec4(vColor.rgb * a, a);
}`

const IVORY = [242 / 255, 240 / 255, 235 / 255]
const PAPER = [21 / 255, 21 / 255, 24 / 255]

class Glyphs {
  canvas = document.createElement('canvas')
  map = new Map()
  build(items) {
    const GH = 44, PAD = 4, LINE = GH + PAD * 2, W = 2048
    const ctx = this.canvas.getContext('2d')
    const font = (mono) => (mono ? `500 ${GH}px "Geist Mono", ui-monospace, monospace` : `500 ${GH}px Geist, system-ui, sans-serif`)
    let x = 0, y = 0
    const placed = []
    for (const it of items) {
      ctx.font = font(it.mono)
      const w = Math.ceil(ctx.measureText(it.t).width) + PAD * 2
      if (x + w > W) { x = 0; y += LINE }
      placed.push({ ...it, x, y, w }); x += w
    }
    const H = 1 << Math.ceil(Math.log2(y + LINE))
    this.canvas.width = W; this.canvas.height = H
    ctx.clearRect(0, 0, W, H); ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle'
    this.map.clear()
    for (const p of placed) {
      ctx.font = font(p.mono)
      ctx.fillText(p.t, p.x + PAD, p.y + LINE / 2)
      this.map.set((p.mono ? 'm' : 's') + p.t, { u0: p.x / W, v0: (p.y + LINE) / H, u1: (p.x + p.w) / W, v1: p.y / H, aspect: p.w / LINE })
    }
  }
}

const TITLE = 'Millet bowl cloud kitchen · Chennai'
const SUB = '36-month simulation · sample data'
const YEARS = ['Y1', 'Y2', 'Y3']

/** One page of the ledger, as two layers: paper under ink. */
function buildPage(g) {
  const paper = [], ink = []
  const push = (arr, x, z, hw, hz, rgb, alpha, kind, minPx, mode, uv = [0, 0, 0, 0]) =>
    arr.push(x, z, hw, hz, rgb[0], rgb[1], rgb[2], alpha, uv[0], uv[1], uv[2], uv[3], kind, 0, minPx, mode)
  const text = (t, mono, x, z, height, align, alpha, minPx, mode) => {
    const gl = g.map.get((mono ? 'm' : 's') + t)
    if (!gl) return
    const w = height * gl.aspect
    const cx = align === 'l' ? x + w / 2 : align === 'r' ? x - w / 2 : x
    push(ink, cx, z, w / 2, height / 2, IVORY, alpha, KIND.glyph, minPx, mode, [gl.u0, gl.v0, gl.u1, gl.v1])
  }
  const line = 0.018
  for (let r = 0; r < PAGE; r++) {
    const z = r + 0.5, kind = rowKind(r)
    if (kind === 'gap') continue
    for (let k = 0; k < 8; k++) push(paper, -HALF_W + (k + 0.5) * (HALF_W / 4), z, HALF_W / 8, 0.5, PAPER, 0.9, KIND.solid, 0, MODE.fog)
    push(ink, -HALF_W, z, line, 0.5, IVORY, 0.14, KIND.rect, 0.45, MODE.ink)
    push(ink, HALF_W, z, line, 0.5, IVORY, 0.14, KIND.rect, 0.45, MODE.ink)
    if (r === 0) push(ink, 0, 0, HALF_W, line, IVORY, 0.14, KIND.rect, 0.45, MODE.ink)
    if (kind === 'head') {
      if (r === 1) { text(TITLE, false, -HALF_W + 0.9, z, 0.72, 'l', 0.55, 2.2, MODE.ink); text('Venvyora', false, HALF_W - 0.9, z, 0.6, 'r', 0.5, 2.2, MODE.ink) }
      if (r === 2) text(SUB, false, -HALF_W + 0.9, z, 0.46, 'l', 0.4, 2.2, MODE.ink)
      if (r === 4) for (let gi = 0; gi < GROUPS; gi++) for (let y = 0; y < 3; y++) text(YEARS[y], true, bubbleX(gi, y), z, 0.34, 'c', 0.45, 3, MODE.inkNear)
      if (r === 5) push(ink, 0, r + 0.05, HALF_W - 0.4, line, IVORY, 0.12, KIND.rect, 0.45, MODE.ink)
      continue
    }
    const qi = r - HEAD
    for (let gi = 0; gi < GROUPS; gi++) {
      text(`#${String(gi * Q_ROWS + qi + 1).padStart(3, '0')}`, true, bubbleX(gi, 0) - R * 1.6, z, R * 1.15, 'r', 0.45, 3, MODE.inkNear)
      for (let y = 0; y < 3; y++) push(ink, bubbleX(gi, y), z, R, R, IVORY, 0.32, KIND.ring, 0.45, MODE.inkNear, [0.09, 0, 0, 0])
    }
  }
  return { paper: new Float32Array(paper), ink: new Float32Array(ink) }
}

export class LedgerGL {
  static create(canvas) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, premultipliedAlpha: true, powerPreference: 'high-performance' })
    if (!gl) return null
    try { return new LedgerGL(gl) } catch (e) { console.warn('[ledger] WebGL2 setup failed, using 2D', e); return null }
  }

  constructor(gl) {
    this.gl = gl
    this.glyphs = new Glyphs()
    this.u = {}
    this.dyn = new Float32Array(F * 1024); this.nDyn = 0; this.dynCap = 0
    const sh = (type, src) => {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader')
      return s
    }
    const p = gl.createProgram()
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(p)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'link')
    this.prog = p
    for (const n of ['uCam', 'uCam2', 'uFx', 'uGlyphs']) this.u[n] = gl.getUniformLocation(p, n)
    const quad = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, quad)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    const vao = (buf) => {
      const v = gl.createVertexArray()
      gl.bindVertexArray(v)
      gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
      gl.bindBuffer(gl.ARRAY_BUFFER, buf)
      for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(1 + i); gl.vertexAttribPointer(1 + i, 4, gl.FLOAT, false, F * 4, i * 16); gl.vertexAttribDivisor(1 + i, 1) }
      gl.bindVertexArray(null)
      return v
    }
    this.bufPaper = gl.createBuffer(); this.bufInk = gl.createBuffer(); this.bufDyn = gl.createBuffer()
    this.vaoPaper = vao(this.bufPaper); this.vaoInk = vao(this.bufInk); this.vaoDyn = vao(this.bufDyn)
    this.tex = gl.createTexture()
    this.rebuild()
  }

  /** (Re)build the glyph atlas and the static page, e.g. once web fonts have loaded. */
  rebuild() {
    const gl = this.gl
    const items = []
    for (let i = 1; i <= GROUPS * Q_ROWS; i++) items.push({ t: `#${String(i).padStart(3, '0')}`, mono: true })
    for (const t of YEARS) items.push({ t, mono: true })
    for (const t of [TITLE, SUB, 'Venvyora']) items.push({ t, mono: false })
    this.glyphs.build(items)
    gl.bindTexture(gl.TEXTURE_2D, this.tex)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.glyphs.canvas)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    const s = buildPage(this.glyphs)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.bufPaper); gl.bufferData(gl.ARRAY_BUFFER, s.paper, gl.STATIC_DRAW); this.nPaper = s.paper.length / F
    gl.bindBuffer(gl.ARRAY_BUFFER, this.bufInk); gl.bufferData(gl.ARRAY_BUFFER, s.ink, gl.STATIC_DRAW); this.nInk = s.ink.length / F
  }

  /** Queue one dynamic element (a running future's bubble or ripple) at an absolute row position. */
  add(x, z, hw, rgb, alpha, kind, mode, thick = 0.09) {
    if ((this.nDyn + 1) * F > this.dyn.length) { const d = new Float32Array(this.dyn.length * 2); d.set(this.dyn); this.dyn = d }
    this.dyn.set([x, z, hw, hw, rgb[0], rgb[1], rgb[2], alpha, thick, 0, 0, 0, kind, 0, 0.45, mode], this.nDyn * F)
    this.nDyn++
  }

  draw(v, W, H, dpr) {
    const gl = this.gl
    gl.viewport(0, 0, Math.round(W * dpr), Math.round(H * dpr))
    gl.clearColor(0.043, 0.043, 0.047, 1)   // --color-night
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.useProgram(this.prog)
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.uniform1i(this.u.uGlyphs, 0)
    gl.uniform4f(this.u.uCam, v.camX, v.h, v.pitch, v.yaw)
    gl.uniform4f(this.u.uCam2, v.roll, H * 0.95 * v.fov, W, H)
    const first = Math.floor((v.travel - 4) / PAGE), last = Math.floor((v.travel + 60) / PAGE)
    for (const [vao, n] of [[this.vaoPaper, this.nPaper], [this.vaoInk, this.nInk]]) {
      gl.bindVertexArray(vao)
      for (let s = last; s >= first; s--) { gl.uniform4f(this.u.uFx, v.dim, 0, 0, s * PAGE - v.travel); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n) }
    }
    if (this.nDyn) {
      gl.bindVertexArray(this.vaoDyn)
      gl.bindBuffer(gl.ARRAY_BUFFER, this.bufDyn)
      if (this.dyn.length > this.dynCap) { gl.bufferData(gl.ARRAY_BUFFER, this.dyn.byteLength, gl.DYNAMIC_DRAW); this.dynCap = this.dyn.length }
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.dyn, 0, this.nDyn * F)
      gl.uniform4f(this.u.uFx, v.dim, 0, 0, -v.travel)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.nDyn)
    }
    gl.bindVertexArray(null)
    this.nDyn = 0
  }

  /** Screen pixel → point on the ledger plane (x, absolute row), or null if the ray misses the floor. */
  static pick(v, W, H, mx, my) {
    const f = H * 0.95 * v.fov
    let sx = mx - W / 2, sy = H / 2 - my
    const cr = Math.cos(-v.roll), sr = Math.sin(-v.roll)
    ;[sx, sy] = [sx * cr - sy * sr, sx * sr + sy * cr]
    const cx = sx / f, cyv = sy / f, cz = 1
    // undo pitch, then yaw (inverse of toCam)
    const cp = Math.cos(v.pitch), sp = Math.sin(v.pitch)
    const Y = cyv * cp - cz * sp, Z2 = cyv * sp + cz * cp
    const cy = Math.cos(v.yaw), sy2 = Math.sin(v.yaw)
    const X = cx * cy + Z2 * sy2, Z = -cx * sy2 + Z2 * cy
    if (Y >= -1e-4) return null
    const t = -v.h / Y
    return { x: X * t + v.camX, row: Z * t + v.travel }
  }

  lost() { return this.gl.isContextLost() }
}
