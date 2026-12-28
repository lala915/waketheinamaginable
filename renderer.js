import * as S from './shaders.js';
import { ART } from './tracker.js';
const { W, H } = ART, NX = 78, NY = 114;

export class Renderer {
  constructor(canvas) {
    const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!gl) throw new Error('webgl2');
    this.canvas = canvas;
    this.p = {
      hole: this.prog(S.MESH_VS, S.HOLE_FS), teeth: this.prog(S.MESH_VS, S.TEETH_FS), skin: this.prog(S.MESH_VS, S.SKIN_FS),
      pool: this.prog(S.POOL_VS, S.POOL_FS), stroke: this.prog(S.STROKE_VS, S.STROKE_FS),
      copy: this.prog(S.QUAD_VS, S.COPY_FS), post: this.prog(S.QUAD_VS, S.POST_FS)
    };
    this.buildMesh(); this.buildStrokes();
    this.vid = [this.tex(), this.tex()]; this.cur = 0;
    this.fbo = gl.createFramebuffer(); this.ftex = this.tex();
    this.gain = [1, 1, 1]; this.bias = [0, 0, 0];
  }
  prog(vs, fs) {
    const gl = this.gl, p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h);
      if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error('shader: ' + gl.getShaderInfoLog(h));
      gl.attachShader(p, h);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('link: ' + gl.getProgramInfoLog(p));
    const u = {}; for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--;) {
      const a = gl.getActiveUniform(p, i), n = a.name.replace('[0]', ''); u[n] = { l: gl.getUniformLocation(p, a.name), t: a.type }; }
    return { p, u };
  }
  tex(src, mip) {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    if (src) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    if (mip) gl.generateMipmap(gl.TEXTURE_2D);
    return t;
  }
  setAssets({ art, maskA, maskB, field, contours }) {
    const gl = this.gl;
    this.tArt = this.tex(art, true); this.tMA = this.tex(maskA, true); this.tMB = this.tex(maskB, true); this.tField = this.tex(field);
    const rows = [contours.eyeL, contours.eyeR, contours.mouth];
    this.x = rows.flatMap(r => [r.x0, r.x1]);
    const d = new Float32Array(rows.flatMap(r => [...r.top, ...r.bot]));
    this.tCurve = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.tCurve);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, 64, 6, 0, gl.RED, gl.FLOAT, d);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
  }
  buildMesh() {
    const gl = this.gl, v = [], ix = [];
    for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) v.push(i / NX * W, j / NY * H);
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, b = a + NX + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); }
    this.mesh = gl.createVertexArray(); gl.bindVertexArray(this.mesh);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW);
    this.meshN = ix.length;
    this.quad = gl.createVertexArray(); gl.bindVertexArray(this.quad);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
  }
  buildStrokes() {
    const gl = this.gl, SEG = 18, strip = [], inst = [];
    for (let i = 0; i <= SEG; i++) strip.push(i / SEG, -1, i / SEG, 1);
    const N = this.strokeN = 64, rnd = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
    for (let i = 0; i < N; i++) {
      const a = (i + rnd(i, 1) * .8) / N * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      const fx = 552 + c * 385, fy = 850 + s * (s > 0 ? 520 : 470);          // on the face outline
      const k = Math.min(c ? Math.abs(520 / c) : 9e9, s ? Math.abs(765 / s) : 9e9) * (.86 + .12 * rnd(i, 2));
      inst.push(546 + c * k, 800 + s * k, fx, fy, rnd(i, 3), 9 + 26 * rnd(i, 4) ** 2);
    }
    this.strokes = gl.createVertexArray(); gl.bindVertexArray(this.strokes);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(strip), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(inst), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 24, 0); gl.vertexAttribDivisor(1, 1);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 24, 16); gl.vertexAttribDivisor(2, 1);
    gl.bindVertexArray(null); this.stripN = strip.length / 2;
  }
  // camera frames: grab() fills the hidden texture, show() reveals it once its pose is known
  grab(src) {
    const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, this.vid[1 - this.cur]); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  }
  show() { this.cur = 1 - this.cur; }
  resize(w, h) {
    if (this.canvas.width === w && this.canvas.height === h && this.sized) return;
    this.canvas.width = w; this.canvas.height = h; this.sized = true; const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.ftex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.ftex, 0);
  }
  use(pr, un) {
    const gl = this.gl; gl.useProgram(pr.p); let unit = 0;
    for (const k in pr.u) {
      const { l, t } = pr.u[k], v = un[k]; if (v === undefined) continue;
      if (t === gl.SAMPLER_2D) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v); gl.uniform1i(l, unit++); }
      else if (t === gl.FLOAT) gl.uniform1f(l, v); else if (t === gl.INT) gl.uniform1i(l, v);
      else if (t === gl.FLOAT_VEC2) gl.uniform2fv(l, v); else if (t === gl.FLOAT_VEC3) gl.uniform3fv(l, v);
      else if (t === gl.FLOAT_VEC4) gl.uniform4fv(l, v); else if (t === gl.FLOAT_MAT4) gl.uniformMatrix4fv(l, false, v);
    }
  }
  // M: 3x4 pose or null. f: face values from the mind. cam: {w,h,focal}
  render(M, f, cam, t) {
    const gl = this.gl, cw = this.canvas.width, ch = this.canvas.height;
    const va = cam.w / cam.h, ca = cw / ch, cover = va > ca ? [va / ca, 1] : [1, ca / va];
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.viewport(0, 0, cw, ch); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(this.quad); this.use(this.p.copy, { uVid: this.vid[this.cur], uCover: cover }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (M && f.wake > .004) {
      const pr = [2 * cam.focal / cam.w, 2 * cam.focal / cam.h, ...cover], L = f.lunge;
      const Z = M[2][0] * 546 + M[2][1] * 800 + M[2][3], D = Z * (.55 - .2 * L);
      const kFill = 2 * D / (pr[0] * cover[0]) / 640;         // mouth spans the screen width at depth D
      const u = {
        uV: [M[0][0], M[1][0], M[2][0], 0, M[0][1], M[1][1], M[2][1], 0, M[0][2], M[1][2], M[2][2], 0, M[0][3], M[1][3], M[2][3], 1],
        uPr: pr, uT: t % 1000, uBoil: Math.floor(t * 7) % 97, uField: this.tField, uArt: this.tArt, uMA: this.tMA, uMB: this.tMB, uCurve: this.tCurve,
        uVid: this.vid[this.cur], uGain: this.gain, uBias: this.bias, uInk: this.gain.map((g, i) => Math.max(0, g * [.115, .1, .09][i] + this.bias[i])),
        uRef: Math.min(1, L * 2.5), uWake: f.wake, uX: this.x, uRest: [390, 738, 716, 760],
        uJaw: f.jaw * 100, uRaise: f.raise, uTilt: f.tilt, uBreath: f.breath, uAgit: f.agit, uTeeth: f.teeth, uChatter: f.chatter,
        uShift: [f.shiftX, f.shiftY], uSmile: [f.smileL, f.smileR], uBrowIn: [f.browInL, f.browInR], uBrowOut: [f.browOutL, f.browOutR], uCheek: [f.cheekL, f.cheekR],
        uTwitch: f.twitch, uLunge: L, uK: kFill * f.gulp, uD: D, uSway: [f.swayX, f.swayY], uLayer: 0, uPit: 0,
        uPupil: [f.pupLX, f.pupLY, f.pupRX, f.pupRY], uPupilS: [f.pupW, f.pupH], uOpen: f.jaw,
        uLid: [f.lidUL, f.lidLL, f.lidUR, f.lidLR], uSlant: [f.slantL, f.slantR], uLip: [f.lipU, f.lipL], uRow: 0, uFlat: 0
      };
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const mesh = (p, o) => { this.use(p, { ...u, ...o }); gl.bindVertexArray(this.mesh); gl.drawElements(gl.TRIANGLES, this.meshN, gl.UNSIGNED_SHORT, 0); };
      const strokes = o => { this.use(this.p.stroke, { ...u, ...o }); gl.bindVertexArray(this.strokes); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, this.stripN, this.strokeN); };
      if (L > .01) { mesh(this.p.pool, {}); strokes({ uFlat: 0 }); }
      mesh(this.p.hole, { uPit: 26 * f.raise + L * 60 });
      mesh(this.p.teeth, { uLayer: 1, uRow: 0, uPit: 8 * f.raise });
      mesh(this.p.teeth, { uLayer: 2, uRow: 1, uPit: 8 * f.raise });
      mesh(this.p.skin, {});
      if (f.agit > .03 && L < .3) strokes({ uFlat: 1, uAgit: f.agit * (1 - L * 3) });
      gl.disable(gl.BLEND);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cw, ch); gl.bindVertexArray(this.quad);
    this.use(this.p.post, { uVid: this.ftex, uCover: [1, 1], uT: t % 1000, uWarp: f.warp, uVig: f.vignette, uBlack: f.black, uAsp: ca });
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}

// Matches the scan to the paper and ink colours the camera actually sees.
export class LightMatch {
  constructor(art) {
    const c = document.createElement('canvas'); c.width = W / 12; c.height = H / 12 | 0; const x = c.getContext('2d', { willReadFrequently: true });
    x.imageSmoothingQuality = 'high'; x.drawImage(art, 0, 0, c.width, c.height); const d = x.getImageData(0, 0, c.width, c.height).data, all = [];
    for (let j = 4; j < c.height - 4; j++) for (let i = 4; i < c.width - 4; i++) { const k = (j * c.width + i) * 4;
      all.push({ x: (i + .5) * 12, y: (j + .5) * 12, c: [d[k] / 255, d[k + 1] / 255, d[k + 2] / 255], l: d[k] + d[k + 1] + d[k + 2] }); }
    all.sort((a, b) => a.l - b.l); const pick = (a, n) => Array.from({ length: n }, (_, i) => a[Math.floor(i / n * a.length)]);
    this.pts = [...pick(all.slice(0, all.length * .15), 50), ...pick(all.slice(all.length * .85), 50)];
    this.c = document.createElement('canvas'); this.x = this.c.getContext('2d', { willReadFrequently: true });
  }
  update(r, src, M, cam, k = .3) {
    const w = this.c.width = 160, h = this.c.height = Math.round(160 * cam.h / cam.w); this.x.drawImage(src, 0, 0, w, h);
    const d = this.x.getImageData(0, 0, w, h).data, s = [0, 1, 2].map(() => ({ n: 0, x: 0, y: 0, xx: 0, xy: 0 }));
    for (const p of this.pts) {
      const z = M[2][0] * p.x + M[2][1] * p.y + M[2][3], u = ((M[0][0] * p.x + M[0][1] * p.y + M[0][3]) / z * cam.focal / cam.w + .5) * w | 0, v = ((M[1][0] * p.x + M[1][1] * p.y + M[1][3]) / z * cam.focal / cam.h + .5) * h | 0;
      if (u < 1 || v < 1 || u >= w - 1 || v >= h - 1) continue;
      for (let i = 0; i < 3; i++) { const a = p.c[i], b = d[(v * w + u) * 4 + i] / 255, q = s[i]; q.n++; q.x += a; q.y += b; q.xx += a * a; q.xy += a * b; }
    }
    if (s[0].n < 30) return;
    s.forEach((q, i) => { const g = Math.min(2, Math.max(.15, (q.n * q.xy - q.x * q.y) / Math.max(1e-4, q.n * q.xx - q.x * q.x))), b = (q.y - g * q.x) / q.n;
      r.gain[i] += (g - r.gain[i]) * k; r.bias[i] += (b - r.bias[i]) * k; });
  }
}
