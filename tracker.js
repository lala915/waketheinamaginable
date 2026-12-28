// Finds the drawing in a camera frame and returns its pose.
// MindAR does the feature matching; the loop here is our own, so every pose
// can be shown with the exact frame it was measured on (no swimming).
import { C as Controller } from '../vendor/mindar-controller.js';

export const ART = { W: 1092, H: 1600 };
const TARGET_W = 546;               // size the target was compiled at

export class InkTracker {
  constructor(width, height, focal) {
    this.width = width; this.height = height; this.focal = focal;
    const c = this.ctl = new Controller({ inputWidth: width, inputHeight: height });
    // MindAR assumes a 45 degree lens. Give it a phone lens, so tilt and depth are right.
    c.projectionTransform = [[focal, 0, width / 2], [0, focal, height / 2], [0, 0, 1]];
    this.pose = null; this.misses = 0; this.confidence = 0; this.hits = 0;
  }
  async load(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error('target ' + res.status);
    this.ctl.addImageTargetsFromBuffer(Uint8Array.from(atob((await res.json()).mind), c => c.charCodeAt(0)));
  }
  warm(canvas) { this.ctl.dummyRun(canvas); }

  // -> {M: 3x4 art-to-camera matrix, confidence} or null
  async step(canvas) {
    const c = this.ctl, input = c.inputLoader.loadInput(canvas);
    try {
      let m = this.pose;
      if (!m) {
        const r = await c._detectAndMatch(input, [0]);
        if (r.targetIndex === -1) { this.confidence = 0; this.hits = 0; return null; }
        m = r.modelViewTransform;
      }
      const { worldCoords, screenCoords } = c.tracker.track(input, m, 0);
      const next = worldCoords.length < 6 ? null : await c._workerTrackUpdate(m, { worldCoords, screenCoords });
      if (!next || !this.sane(next)) { this.pose = null; this.confidence = 0; this.hits = 0; return null; }
      this.pose = next; this.hits++;
      this.confidence = Math.min(1, worldCoords.length / 28);
      if (this.hits < 3) return null;            // confirm before showing anything
      const s = TARGET_W / ART.W;                // art pixels -> target pixels
      return { M: next.map(r => [r[0] * s, r[1] * s, r[2] * s, r[3]]), confidence: this.confidence };
    } finally { input.dispose(); }
  }
  // reject mirrored, edge-on or behind-camera poses
  sane(m) {
    const p = (x, y) => { const z = m[2][0] * x + m[2][1] * y + m[2][3];
      return z <= 0 ? null : [(m[0][0] * x + m[0][1] * y + m[0][3]) / z, (m[1][0] * x + m[1][1] * y + m[1][3]) / z]; };
    const q = [p(0, 0), p(546, 0), p(546, 800), p(0, 800)];
    if (q.includes(null) || q.flat().some(v => !isFinite(v))) return false;
    let a = 0; for (let i = 0; i < 4; i++) { const n = q[(i + 1) % 4]; a += q[i][0] * n[1] - n[0] * q[i][1]; }
    return a / 2 * this.focal ** 2 > 900;
  }
  dispose() { try { this.ctl.dispose(); this.ctl.worker.terminate(); } catch {} }
}

// Steady when the phone is steady, instant when it moves.
export class PoseSmoother {
  reset() { this.M = null; }
  push(M, focal) {
    if (!this.M) return this.M = M;
    const pr = (m, x, y) => { const z = m[2][0] * x + m[2][1] * y + m[2][3];
      return [focal * (m[0][0] * x + m[0][1] * y + m[0][3]) / z, focal * (m[1][0] * x + m[1][1] * y + m[1][3]) / z]; };
    let d = 0;
    for (const [x, y] of [[0, 0], [ART.W, 0], [ART.W, ART.H], [0, ART.H]]) {
      const a = pr(M, x, y), b = pr(this.M, x, y); d = Math.max(d, Math.hypot(a[0] - b[0], a[1] - b[1]));
    }
    const k = Math.min(1, .22 + d / 5);
    return this.M = this.M.map((r, i) => r.map((v, j) => v + (M[i][j] - v) * k));
  }
}
