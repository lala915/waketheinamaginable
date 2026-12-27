// Turns "where things are" on a scan into something that can move.
export const MOVES = ['sway', 'flap', 'ripple', 'pulse', 'twist', 'drip', 'flicker'];
const num = (v, d, a = 0, b = 1) => Number.isFinite(+v) && v !== null && v !== '' ? Math.min(b, Math.max(a, +v)) : d, pt = (p, d) => Array.isArray(p) ? [num(p[0], d[0]), num(p[1], d[1])] : d;

// r: positions as fractions of the scan. Returns art-pixel geometry, or a faceless rig if the face makes no sense.
export function makeRig(r, w, h) {
  const k = 1600 / Math.max(w, h), W = Math.round(w * k), H = Math.round(h * k), P = p => [p[0] * W, p[1] * H], rig = { W, H, eyes: [], mouth: null, parts: [] };
  let eyes = (Array.isArray(r.eyes) ? r.eyes : []).filter(e => Array.isArray(e?.c)).slice(0, 2).map(e => { const c = P(pt(e.c, [.5, .4])); return { c, hw: num(e.w, .14, .015, .6) * W / 2, hh: num(e.h, .05, .008, .4) * H / 2, slope: 0, kind: { pupil: 1, dark: 2, closed: 3 }[e.look] || 1 }; }).sort((a, b) => a.c[0] - b.c[0]);
  if (eyes.length === 2) { const gap = eyes[1].c[0] - eyes[0].c[0]; if (gap < 30) eyes = [eyes[0]]; else for (const e of eyes) e.hw = Math.min(e.hw, gap * .49); }
  for (const e of eyes) { e.hw = Math.max(e.hw, 14); e.hh = Math.min(Math.max(e.hh, 8), e.hw * 1.5); if (e.kind === 3) e.hh = Math.max(e.hh, e.hw * .5); }
  let m = r.mouth && Array.isArray(r.mouth.l) && Array.isArray(r.mouth.r) ? { l: P(pt(r.mouth.l, [.3, .7])), r: P(pt(r.mouth.r, [.7, .7])) } : null;
  if (m) {
    if (m.l[0] > m.r[0]) [m.l, m.r] = [m.r, m.l]; m.w = m.r[0] - m.l[0]; const mid = (m.l[1] + m.r[1]) / 2; m.top = num(r.mouth.top, mid / H) * H; m.bot = num(r.mouth.bottom, mid / H) * H; if (m.top > m.bot) [m.top, m.bot] = [m.bot, m.top];
    m.drawn = r.mouth.state === 'open' && m.bot - m.top > m.w * .1; if (!m.drawn) { const c = (m.top + m.bot) / 2, t = Math.max(m.w * .05, 13); m.top = c - t; m.bot = c + t; }
    m.teeth = !!r.mouth.teeth && m.drawn; m.bite = num(r.mouth.bite, .5, .2, .8); if (m.w < 30) m = null;
  }
  const ec = eyes.length ? eyes.reduce((a, e) => [a[0] + e.c[0] / eyes.length, a[1] + e.c[1] / eyes.length], [0, 0]) : null;
  if (r.kind !== 'thing' && ec && (!m || (m.top + m.bot) / 2 > ec[1] + 10)) {
    rig.face = true; rig.eyes = eyes; rig.mouth = m; const mc = m ? [(m.l[0] + m.r[0]) / 2, (m.top + m.bot) / 2] : [ec[0], ec[1] + (eyes.length > 1 ? (eyes[1].c[0] - eyes[0].c[0]) * 1.1 : eyes[0].hw * 3)];
    let ax = [mc[0] - ec[0], mc[1] - ec[1]]; const tall = Math.hypot(...ax); ax = [ax[0] / tall, ax[1] / tall]; if (eyes.length === 1 || Math.abs(ax[0]) > .45) ax = [0, 1]; rig.ax = ax;
    rig.S = Math.min(2.2, Math.max(.16, eyes.length > 1 ? .5 * ((eyes[1].c[0] - eyes[0].c[0]) / 402 + tall / 400) : tall / 400)); const S = rig.S, rt = [ax[1], -ax[0]], at = (o, x, y) => [o[0] + rt[0] * x + ax[0] * y, o[1] + rt[1] * x + ax[1] * y];
    const hd = r.head && Array.isArray(r.head.c) ? { c: P(pt(r.head.c, [.5, .5])), rx: num(r.head.w, .7, .08, 1.2) * W / 2, ry: num(r.head.h, .8, .08, 1.2) * H / 2 } : { c: at(ec, 0, tall * .45), rx: 400 * S, ry: 520 * S };
    hd.rx = Math.max(hd.rx, 230 * S, m ? m.w * .6 : 0); hd.ry = Math.max(hd.ry, tall * 1.05); rig.head = hd; rig.chin = at(mc, 0, Math.max(60 * S, (hd.c[1] + hd.ry - mc[1]) * .6)); rig.neck = [hd.c[0], hd.c[1] + hd.ry * .95]; rig.mc = mc;
    const L = eyes[0], R = eyes[1] || eyes[0], one = eyes.length === 1; rig.corners = m ? [...m.l, ...m.r] : [mc[0] - 200 * S, mc[1], mc[0] + 200 * S, mc[1]];
    rig.browL = [...at(L.c, L.hw * (one ? .2 : .55), -L.hh - 45 * S), ...at(L.c, -L.hw * .7, -L.hh - 35 * S)]; rig.browR = [...at(R.c, -R.hw * (one ? .2 : .55), -R.hh - 45 * S), ...at(R.c, R.hw * .7, -R.hh - 35 * S)];
    rig.cheeks = [L.c[0] * .55 + rig.corners[0] * .45 - 30 * S, L.c[1] * .45 + rig.corners[1] * .55, R.c[0] * .55 + rig.corners[2] * .45 + 30 * S, R.c[1] * .45 + rig.corners[3] * .55]; rig.eyeMid = ec; rig.tall = tall;
  } else {
    rig.face = false; rig.ax = [0, 1]; rig.S = Math.min(W, H) / 1150; rig.corners = [W * .4, H * .7, W * .6, H * .7]; rig.browL = rig.browR = [W / 2, H * .3, W / 2, H * .3]; rig.cheeks = [W / 2, H / 2, W / 2, H / 2]; rig.mc = [W / 2, H / 2]; rig.eyeMid = [W / 2, H / 2]; rig.tall = H * .3;
    const s = r.head && Array.isArray(r.head.c) ? { c: P(pt(r.head.c, [.5, .5])), rx: num(r.head.w, .8, .15, 1) * W / 2, ry: num(r.head.h, .8, .15, 1) * H / 2 } : { c: [W / 2, H / 2], rx: W * .4, ry: H * .4 }; rig.head = s; rig.neck = [s.c[0], s.c[1] + s.ry]; rig.chin = rig.neck;
  }
  rig.parts = (Array.isArray(r.parts) ? r.parts : []).filter(p => Array.isArray(p?.c)).slice(0, 6).map((p, i) => { const c = P(pt(p.c, [.5, .5])), rx = num(p.w, .3, .03, 1.1) * W / 2, ry = num(p.h, .3, .03, 1.1) * H / 2, kind = Math.max(0, MOVES.indexOf(p.move)); return { c, rx: Math.max(rx, 24), ry: Math.max(ry, 24), kind, pivot: Array.isArray(p.pivot) ? P(pt(p.pivot, [.5, 1])) : [c[0], c[1] + ry], phase: i * 2.1 }; });
  if (!rig.face && !rig.parts.length) rig.parts = [{ c: rig.head.c, rx: rig.head.rx * .9, ry: rig.head.ry * .9, kind: 3, pivot: rig.head.c, phase: 0 }];
  return rig;
}

// openings as top and bottom per column, 64 samples each: eye, eye, mouth
export function curves(rig) {
  const d = new Float32Array(64 * 7), x = [0, 1, 0, 1, 0, 1], set = (i, x0, x1, top, bot) => { x[i * 2] = x0; x[i * 2 + 1] = x1; for (let j = 0; j < 64; j++) { const t = j / 63, u = t * 2 - 1; d[i * 128 + j] = top(t, u); d[i * 128 + 64 + j] = bot(t, u); } };
  rig.eyes.forEach((e, i) => { const s = u => Math.pow(Math.max(0, 1 - u * u), .62); set(i, e.c[0] - e.hw, e.c[0] + e.hw, (t, u) => e.c[1] - e.hh * s(u), (t, u) => e.c[1] + e.hh * s(u)); });
  if (rig.mouth) { const m = rig.mouth, mid = (m.l[1] + m.r[1]) / 2, b = t => m.l[1] + (m.r[1] - m.l[1]) * t, s = u => 1 - Math.pow(Math.abs(u), 2.2); set(2, m.l[0], m.r[0], (t, u) => b(t) + (m.top - mid) * s(u), (t, u) => b(t) + (m.bot - mid) * s(u)); for (let j = 0; j < 64; j++) d[384 + j] = rig.seam ? rig.seam[j] : d[256 + j] + (d[320 + j] - d[256 + j]) * m.bite; }
  return { data: d, x };
}

// relief, jaw and peel weights, relaxed so every pull fades out smoothly toward the page edge
export function fields(rig) {
  const g = 10, w = Math.ceil(rig.W / g) + 1, h = Math.ceil(rig.H / g) + 1, n = w * h, at = (i, j) => j * w + i, { data: cv, x: cx } = curves(rig), hd = rig.head, S = rig.S;
  const relax = (fix, val, it) => { const v = Float32Array.from(val); for (let k = 0; k < it; k++) { const om = 1.88; for (let c = 0; c < 2; c++) for (let j = 1; j < h - 1; j++) for (let i = 1 + ((j + c) & 1); i < w - 1; i += 2) { const q = at(i, j); if (!fix[q]) v[q] += om * ((v[q - 1] + v[q + 1] + v[q - w] + v[q + w]) / 4 - v[q]); } } return v; };
  const blur = (v, r) => { for (let k = 0; k < r; k++) { const o = Float32Array.from(v); for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) { const q = at(i, j); v[q] = (o[q] * 4 + 2 * (o[q - 1] + o[q + 1] + o[q - w] + o[q + w]) + o[q - w - 1] + o[q - w + 1] + o[q + w - 1] + o[q + w + 1]) / 16; } } return v; };
  const edge = (f) => { for (let i = 0; i < w; i++) f[at(i, 0)] = f[at(i, h - 1)] = 1; for (let j = 0; j < h; j++) f[at(0, j)] = f[at(w - 1, j)] = 1; return f; };
  const E = (x, y, k = 1) => ((x - hd.c[0]) / (hd.rx * k)) ** 2 + ((y - hd.c[1]) / (hd.ry * k)) ** 2, m0 = 70;
  const pf = edge(new Uint8Array(n)), pv = new Float32Array(n), jf = edge(new Uint8Array(n)), jv = new Float32Array(n);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const x = i * g, y = j * g, q = at(i, j); if (x > m0 && y > m0 && x < rig.W - m0 && y < rig.H - m0 && E(x, y) < 1) { pf[q] = 1; pv[q] = 1; } }
  let jaw = jv;
  if (rig.mouth) {
    const m = rig.mouth, rt = [rig.ax[1], -rig.ax[0]];
    for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) { const x = i * g, y = j * g, q = at(i, j), t = (x - cx[4]) / (cx[5] - cx[4]), inn = t > 0 && t < 1, col = Math.min(63, Math.max(0, t * 63 | 0)), T = inn ? cv[256 + col] : t <= 0 ? m.l[1] : m.r[1], B = inn ? cv[320 + col] : T;
      if (y <= (inn && !m.drawn ? (T + B) / 2 : T + (inn ? 0 : 6))) { jf[q] = 1; jv[q] = 0; } else if (inn && y >= B) { const down = (y - B) / Math.max(30, rig.chin[1] - B), u = Math.abs(t * 2 - 1), v = 1 - u ** 3.2; if (down < 1.1) { jf[q] = 1; jv[q] = v * (1 - .1 * u); } } }
    jaw = blur(relax(jf, jv, 90), 2);
    for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) { const t = (i * g - cx[4]) / (cx[5] - cx[4]); const k = t * 63 | 0; if (t > .02 && t < .98 && j * g <= (m.drawn ? cv[256 + k] : (cv[256 + k] + cv[320 + k]) / 2)) jaw[at(i, j)] = 0; }
  }
  const peel = blur(relax(pf, pv, 90), 4), rel = new Float32Array(n), G = (x, y, p, sx, sy, a) => a * Math.exp(-(((x - p[0]) / (sx * S)) ** 2 + ((y - p[1]) / (sy * S)) ** 2));
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const x = i * g, y = j * g; let v = Math.sqrt(Math.max(0, 1 - E(x, y))) * .55;
    if (rig.face) { const nose = [rig.eyeMid[0] * .4 + rig.mc[0] * .6, rig.eyeMid[1] * .42 + rig.mc[1] * .58]; v += G(x, y, nose, 60, 95, .33) + G(x, y, rig.browL, 130, 50, .14) + G(x, y, rig.browR, 130, 50, .14) + G(x, y, rig.cheeks, 90, 70, .13) + G(x, y, rig.cheeks.slice(2), 90, 70, .13) + G(x, y, rig.chin, 140, 60, .18); for (const e of rig.eyes) v -= G(x, y, e.c, 110, 60, .15); }
    else for (const p of rig.parts) v += .25 * Math.exp(-(((x - p.c[0]) / p.rx) ** 2 + ((y - p.c[1]) / p.ry) ** 2) * 1.4);
    rel[at(i, j)] = v * Math.min(1, peel[at(i, j)] * 1.3); }
  blur(rel, 5); const px = new Uint8Array(n * 4), c = v => Math.max(0, Math.min(255, Math.round(v * 255))); for (let q = 0; q < n; q++) { px[q * 4] = c(rel[q]); px[q * 4 + 1] = c(jaw[q]); px[q * 4 + 2] = c(peel[q]); px[q * 4 + 3] = 255; }
  return { px, w, h };
}
