// Runs on the phone, off the main thread: text -> speech with phoneme timings, then the
// processing that makes it something other than a person. Also synthesises laughter and breath.
import createVoice from '../vendor/voice.js';
let mod; const OUT = 32000;
const ready = createVoice({ locateFile: f => new URL('../vendor/' + f, import.meta.url).href }).then(m => { mod = m; if (!m.ccall('ink_init', 'number', [], [])) throw new Error('voice'); });

// phoneme -> [jaw open, lip rounding, lips pressed]
const V = { aa: [1, 0], ae: [.95, 0], ah: [.7, 0], ao: [.85, .5], aw: [.95, .3], ax: [.5, 0], ay: [.95, 0], eh: [.7, 0], er: [.42, .3], ey: [.6, 0], ih: [.42, 0], iy: [.3, 0],
  ow: [.65, .8], oy: [.75, .7], uh: [.42, .6], uw: [.28, 1], l: [.35, 0], r: [.3, .4], w: [.15, 1], y: [.28, 0], m: [0, 0, 1], b: [0, 0, 1], p: [0, 0, 1], f: [.08, 0, .6], v: [.08, 0, .6],
  th: [.22, 0], dh: [.22, 0], s: [.1, 0], z: [.1, 0], sh: [.12, .5], zh: [.12, .5], ch: [.14, .4], jh: [.14, .4], t: [.2, 0], d: [.22, 0], n: [.24, 0], k: [.28, 0], g: [.28, 0], ng: [.25, 0], hh: [.45, 0], pau: [0, 0] };

const bq = (type, f, q) => { const w = 2 * Math.PI * f / OUT, c = Math.cos(w), a = Math.sin(w) / (2 * q); let b0, b1, b2; const a0 = 1 + a;
  if (type === 'lp') { b1 = 1 - c; b0 = b2 = b1 / 2; } else if (type === 'hp') { b0 = b2 = (1 + c) / 2; b1 = -1 - c; } else { b0 = a; b1 = 0; b2 = -a; }
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0; const A1 = -2 * c / a0, A2 = (1 - a) / a0; b0 /= a0; b1 /= a0; b2 /= a0;
  return x => { const y = b0 * x + b1 * x1 + b2 * x2 - A1 * y1 - A2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; }; };
const filt = (x, f) => { const y = new Float32Array(x.length); for (let i = 0; i < x.length; i++) y[i] = f(x[i]); return y; };
const resample = (x, ratio) => { const n = Math.floor(x.length / ratio) - 3, y = new Float32Array(Math.max(n, 0));
  for (let i = 0; i < n; i++) { const p = i * ratio, k = p | 0, f = p - k, a = x[k ? k - 1 : 0], b = x[k], c = x[k + 1] || 0, d = x[k + 2] || 0;
    y[i] = b + .5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a))); } return y; };
// granular shift that keeps timing
const shift = (x, r) => { const G = 1920, y = new Float32Array(x.length), win = i => .5 - .5 * Math.cos(2 * Math.PI * i / G);
  for (let s = 0; s < x.length; s += G / 2) for (let i = 0; i < G && s + i < x.length; i++) { const p = s + i * r, k = p | 0; y[s + i] += win(i) * ((x[k] || 0) + ((x[k + 1] || 0) - (x[k] || 0)) * (p - k)); }
  return y; };
const whisper = x => { const out = new Float32Array(x.length), F = [350, 600, 950, 1400, 2000, 2800, 3800, 5200, 7000];
  for (const f of F) { const a = bq('bp', f, 3.2), b = bq('bp', f, 3.2), g = f < 900 ? .5 : 1; let e = 0;
    for (let i = 0; i < x.length; i++) { const v = Math.abs(a(x[i])); e += (v - e) * (v > e ? .02 : .003); out[i] += b(Math.random() * 2 - 1) * e * 7 * g; } }
  return out; };

function demonise(x, { growl = .25, sub = .5, breath = .16, whisperOnly = 0 }) {
  { const b = filt(x, bq('hp', 1100, .7)), c = filt(x, bq('bp', 2300, .9)); x = x.map((v, i) => v * .75 + b[i] * 1.5 + c[i] * 1.3); }   // consonants must survive a phone speaker
  const wh = whisper(x); let y;
  if (whisperOnly) y = wh;
  else {
    const lo = filt(shift(x, .5), bq('lp', 1100, .7)), fifth = filt(shift(x, .749), bq('lp', 1900, .7)); y = new Float32Array(x.length); let ph = 0, j = 0;
    for (let i = 0; i < x.length; i++) {
      if (i % 700 === 0) j = 27 + Math.random() * 15; ph += 2 * Math.PI * j / OUT;
      const am = 1 - growl * (.5 + .5 * Math.sin(ph)), d = i > 500 ? fifth[i - 500] : 0;
      y[i] = Math.tanh((x[i] * am + lo[i] * sub * .85 + d * .28) * 1.9) * .8 + wh[i] * breath;
    }
  }
  y = filt(y, bq('hp', 55, .7)); let pk = 1e-4; for (const v of y) pk = Math.max(pk, Math.abs(v));
  const g = (whisperOnly ? .5 : .85) / pk, n = y.length; for (let i = 0; i < n; i++) y[i] *= g * Math.min(1, i / 200, (n - i) / 1500);
  return y;
}
const envelope = y => { const h = OUT / 60, e = []; let m = 1e-4; for (let i = 0; i < y.length; i += h) { let s = 0; for (let k = i | 0; k < i + h && k < y.length; k++) s += y[k] * y[k]; const r = Math.sqrt(s / h); e.push(r); m = Math.max(m, r); } return Float32Array.from(e, v => Math.min(1, v / m * 1.25)); };

function say(text, o) {
  const drop = o.drop || .84;                                     // slower playback lowers the size of the throat
  const n = mod.ccall('ink_say', 'number', ['string', 'number', 'number', 'number'], [text, (o.stretch || 1.12) * drop, o.f0 || 82, o.f0sd || 15]);
  if (!n) throw new Error('empty');
  const rate = mod.ccall('ink_rate', 'number', [], []), p = mod.ccall('ink_pcm', 'number', [], []) >> 1, x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = mod.HEAP16[p + i] / 32768;
  const phones = mod.ccall('ink_seg', 'string', [], []).split(';').filter(Boolean).map(s => { const [k, e] = s.split(' '), v = V[k] || [.2, 0]; return { end: e / drop, open: v[0], round: v[1], press: v[2] || 0 }; });
  const y = demonise(resample(x, rate * drop / OUT), o);
  return { pcm: y, env: envelope(y), phones };
}
// laughter: no recording, a throat built from pulses, noise and formants, different every time
function laugh({ n = 6, f0 = 92, speed = 1, menace = .5, open = 1 }) {
  const syl = [], dur = []; let t = .06; for (let i = 0; i < n; i++) { const d = (.17 + Math.random() * .05 + i * .012) / speed; syl.push(t); dur.push(d); t += d * (Math.random() < .12 ? 1.7 : 1.08); }
  const N = Math.floor((t + .5) * OUT), x = new Float32Array(N), F = [[(open ? 640 : 480) * .8, 6, 1], [1150 * .8, 9, .55], [2300 * .8, 11, .25], [3200 * .8, 12, .12]].map(([f, q, g]) => [bq('bp', f, q), g]);
  const br = bq('bp', 1500, .8); let ph = 0, jit = 1;
  for (let i = 0; i < N; i++) {
    const s = i / OUT; let k = -1; for (let q = 0; q < n; q++) if (s >= syl[q] && s < syl[q] + dur[q]) k = q;
    let v = 0, a = 0; if (k >= 0) { const u = (s - syl[k]) / dur[k]; a = Math.max(0, Math.min(1, (u - .22) / .12)) * Math.max(0, 1 - ((u - .3) / .62) ** 2 * (u > .3 ? 1 : 0)) * (1 - k / n * .45); v = Math.max(0, Math.sin(Math.min(1, u / .42) * Math.PI)) * .5 + a * .12;
      const f = f0 * (1.22 - .3 * u) * (1 - k * .028) * jit; ph += f / OUT; if (ph >= 1) { ph -= 1; jit = 1 + (Math.random() - .5) * .12 * (1 + menace); } }
    const g = ph < .6 ? 3 * (ph / .6) ** 2 - 2 * (ph / .6) ** 3 : Math.max(0, 1 - ((ph - .6) / .16) ** 2), src = (g - .4) * a + (Math.random() * 2 - 1) * v * .5;
    let y = 0; for (const [f, q] of F) y += f(src) * q * 4; x[i] = y + br(Math.random() * 2 - 1) * v * .5;
  }
  const y = demonise(x, { growl: .2 + menace * .4, sub: .5 + menace * .4, breath: .2 }); return { pcm: y, env: envelope(y), phones: null };
}
function breathe({ d = 2.2 }) { const N = d * OUT | 0, y = new Float32Array(N), a = bq('bp', 620, 1.4), b = bq('bp', 1700, 1.6);
  for (let i = 0; i < N; i++) { const u = i / N, e = Math.sin(Math.min(1, u / .42) * Math.PI) ** 2 * (u < .42) * .7 + (u > .48 ? Math.sin((u - .48) / .52 * Math.PI) ** 1.5 : 0), r = Math.random() * 2 - 1; y[i] = (a(r) * .9 + b(r) * (u < .45 ? .8 : .3)) * e * (.8 + .2 * Math.sin(i / OUT * 160)); }
  return { pcm: y, env: envelope(y), phones: null }; }

onmessage = async ({ data: { id, kind, text, o } }) => {
  try { if (kind === 'say') await ready; const r = kind === 'say' ? say(text, o) : kind === 'laugh' ? laugh(o) : breathe(o); postMessage({ id, rate: OUT, ...r }, [r.pcm.buffer, r.env.buffer]); }
  catch (e) { postMessage({ id, error: String(e && e.message || e) }); }
};
