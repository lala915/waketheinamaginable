// Where the drawn mouth parts: the darkest unbroken path between upper and lower teeth.
export function seam(art, m, top, bot) {                         // top, bot: 64 samples each, in art pixels
  const x = art.getContext('2d', { willReadFrequently: true }), y0 = Math.floor(Math.min(...top)), h = Math.ceil(Math.max(...bot)) - y0 + 1, w = Math.ceil(m.r[0] - m.l[0]), d = x.getImageData(Math.floor(m.l[0]), y0, w, h).data, N = 64, col = [], from = [];
  const at = (i, y) => { const px = Math.min(w - 2, Math.max(1, Math.round(i / (N - 1) * (w - 1)))); let s = 0; for (const [a, b] of [[0, 0], [-1, 0], [1, 0], [0, -2], [0, 2]]) { const q = (Math.min(h - 1, Math.max(0, y + b)) * w + px + a) * 4; s += d[q] + d[q + 1] + d[q + 2]; } return s / 3825; };
  for (let i = 0; i < N; i++) { const T = top[i] - y0, B = bot[i] - y0, H = bot[32] - top[32], tilt = (m.r[1] - m.l[1]) * (i / (N - 1) - .5), mid = Math.min(B, Math.max(T, top[32] + H * m.bite + tilt - y0)), half = Math.max(3, H * .16), c = new Float32Array(h).fill(1e6), f = new Int32Array(h), step = Math.max(3, Math.round(w / N * .8)); for (let y = Math.max(0, Math.ceil(mid - half)); y <= Math.min(h - 1, mid + half); y++) { let best = i ? 1e6 : 0, b = y; if (i) for (let k = -step; k <= step; k++) { const v = (col[i - 1][y + k] ?? 1e6) + Math.abs(k) / step * .10; if (v < best) { best = v; b = y + k; } } if (best >= 1e6 && i) { best = 1e3; b = y; } c[y] = best + at(i, y) + .07 * Math.abs(y - mid) / half; f[y] = b; } col.push(c); from.push(f); }
  const out = new Array(N); let y = col[N - 1].indexOf(Math.min(...col[N - 1])); for (let i = N - 1; i >= 0; i--) { out[i] = y + y0; y = from[i][y]; } return out;
}

// The AI is right about what an eye is and slightly off about where. The ink knows where.
export function refine(read, pic) {
  if (read.kind !== 'face' || !Array.isArray(read.eyes)) return read; const k = 700 / Math.max(pic.width, pic.height), W = Math.round(pic.width * k), H = Math.round(pic.height * k), c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(pic, 0, 0, W, H);
  const d = x.getImageData(0, 0, W, H).data, g = new Float32Array(W * H); for (let i = 0; i < g.length; i++) g[i] = d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]; const s = Float32Array.from(g).sort(), lo = s[s.length * .02 | 0], hi = s[s.length * .85 | 0], ink = (i, j) => i < 0 || j < 0 || i >= W || j >= H ? 0 : Math.min(1, Math.max(0, (hi - g[j * W + i]) / Math.max(1, hi - lo) * 1.4 - .4));
  const eyes = read.eyes.map(e => {
    if (!Array.isArray(e?.c)) return e; const ow = e.w * W, oh = Math.max(e.h * H, ow * .3); let cx = e.c[0] * W, cy = e.c[1] * H; const sx = cx, sy = cy;
    for (const r of [.62, .56, .52, .5]) { let m = 0, mx = 0, my = 0; const rx = ow * r, ry = Math.min(oh * r * 1.5, rx); for (let j = Math.floor(cy - ry); j <= cy + ry; j++) for (let i = Math.floor(cx - rx); i <= cx + rx; i++) { const u = (i - cx) / rx, v = (j - cy) / ry, q = u * u + v * v; if (q > 1) continue; const a = ink(i, j), w = a * a * (1 - q * .7); m += w; mx += w * i; my += w * j; } if (m < rx * ry * .04) break; cx = mx / m; cy = my / m; }
    const mv = Math.hypot(cx - sx, cy - sy), cap = ow * .3; if (mv > cap) { cx = sx + (cx - sx) * cap / mv; cy = sy + (cy - sy) * cap / mv; } return { ...e, c: [cx / W, cy / H] };
  });
  return { ...read, eyes };
}
