// Learns a drawing on the phone, then finds it in every camera frame.
import { C as Controller, a as Compiler } from '../vendor/mindar-controller.js';

export async function learn(canvas, onProgress) {               // -> {bytes, w, points}
  const k = 560 / Math.max(canvas.width, canvas.height), c = document.createElement('canvas'); c.width = Math.round(canvas.width * k); c.height = Math.round(canvas.height * k); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(canvas, 0, 0, c.width, c.height);
  const m = new Compiler(), d = await m.compileImageTargets([c], p => onProgress(Math.min(1, p / 100))), kf = d[0].matchingData, track = d[0].trackingData[1] || d[0].trackingData[0];
  return { bytes: m.exportData(), w: c.width, h: c.height, track: track.points.length, match: Math.max(...kf.map(q => q.maximaPoints.length + q.minimaPoints.length)) };
}
export class InkTracker {
  constructor(width, height, focal) {
    this.focal = focal; const c = this.ctl = new Controller({ inputWidth: width, inputHeight: height });
    c.projectionTransform = [[focal, 0, width / 2], [0, focal, height / 2], [0, 0, 1]];      // a phone lens, not MindAR's 45 degree default
    this.pose = null; this.confidence = 0; this.hits = 0;
  }
  load(target, W) { const { dimensions } = this.ctl.addImageTargetsFromBuffer(target.bytes); [this.tw, this.th] = dimensions[0]; this.k = this.tw / W; }
  warm(canvas) { this.ctl.dummyRun(canvas); }
  async step(canvas) {
    const c = this.ctl, input = c.inputLoader.loadInput(canvas);
    try {
      let m = this.pose; if (!m) { const r = await c._detectAndMatch(input, [0]); if (r.targetIndex === -1) { this.confidence = 0; this.hits = 0; return null; } m = r.modelViewTransform; }
      const { worldCoords, screenCoords } = c.tracker.track(input, m, 0), next = worldCoords.length < 6 ? null : await c._workerTrackUpdate(m, { worldCoords, screenCoords });
      if (!next || !this.sane(next)) { this.pose = null; this.confidence = 0; this.hits = 0; return null; }
      this.pose = next; this.hits++; this.confidence = Math.min(1, worldCoords.length / 24); if (this.hits < 3) return null; const s = this.k; return { M: next.map(r => [r[0] * s, r[1] * s, r[2] * s, r[3]]), confidence: this.confidence };
    } finally { input.dispose(); }
  }
  sane(m) {                                                     // reject mirrored, edge-on or behind-camera poses
    const p = (x, y) => { const z = m[2][0] * x + m[2][1] * y + m[2][3]; return z <= 0 ? null : [(m[0][0] * x + m[0][1] * y + m[0][3]) / z, (m[1][0] * x + m[1][1] * y + m[1][3]) / z]; }, q = [p(0, 0), p(this.tw, 0), p(this.tw, this.th), p(0, this.th)];
    if (q.includes(null) || q.flat().some(v => !isFinite(v))) return false; let a = 0; for (let i = 0; i < 4; i++) { const n = q[(i + 1) % 4]; a += q[i][0] * n[1] - n[0] * q[i][1]; } return a / 2 * this.focal ** 2 > 900;
  }
  dispose() { try { this.ctl.dispose(); this.ctl.worker.terminate(); } catch { } }
}
export class PoseSmoother {                                     // steady when the phone is steady, instant when it moves
  constructor(W, H) { this.c = [[0, 0], [W, 0], [W, H], [0, H]]; } reset() { this.M = null; }
  push(M, f) { if (!this.M) return this.M = M; const pr = (m, x, y) => { const z = m[2][0] * x + m[2][1] * y + m[2][3]; return [f * (m[0][0] * x + m[0][1] * y + m[0][3]) / z, f * (m[1][0] * x + m[1][1] * y + m[1][3]) / z]; }; let d = 0; for (const [x, y] of this.c) { const a = pr(M, x, y), b = pr(this.M, x, y); d = Math.max(d, Math.hypot(a[0] - b[0], a[1] - b[1])); } const k = Math.min(1, .22 + d / 5); return this.M = this.M.map((r, i) => r.map((v, j) => v + (M[i][j] - v) * k)); }
}
