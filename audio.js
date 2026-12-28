// Sound: the voice, and a room built from oscillators and noise. Nothing is a sample.
export class Sound {
  constructor() {
    const C = window.AudioContext || window.webkitAudioContext, a = this.ctx = new C({ latencyHint: 'interactive' });
    this.master = a.createGain(); this.limit = a.createDynamicsCompressor(); this.muted = false;
    Object.assign(this.limit.threshold, { value: -14 }); this.limit.ratio.value = 12; this.limit.attack.value = .003;
    this.master.gain.value = .85; this.master.connect(this.limit); this.limit.connect(a.destination);
    this.rec = a.createMediaStreamDestination ? a.createMediaStreamDestination() : null; if (this.rec) this.limit.connect(this.rec);
    // a small dead room made of paper
    const n = a.sampleRate * 1.9 | 0, ir = a.createBuffer(2, n, a.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < n; i++) { const t = i / n; lp += (Math.random() * 2 - 1 - lp) * (.55 - .45 * t); d[i] = lp * (1 - t) ** 3.2; } }
    this.rev = a.createConvolver(); this.rev.buffer = ir; const wet = a.createGain(); wet.gain.value = .55; this.rev.connect(wet); wet.connect(this.master);
    this.voice = a.createGain(); this.voice.connect(this.master); const send = a.createGain(); send.gain.value = .5; this.voice.connect(send); send.connect(this.rev);
    this.fx = a.createGain(); this.fx.gain.value = .5; this.fx.connect(this.master); this.fx.connect(this.rev);
    const nb = this.noise = a.createBuffer(1, a.sampleRate * 4, a.sampleRate), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    // bed: rumble with enough low-mid content for phone speakers
    this.bed = a.createGain(); this.bed.gain.value = 0; this.bed.connect(this.master);
    const nz = a.createBufferSource(); nz.buffer = nb; nz.loop = true; nz.playbackRate.value = .35; const lp = this.bedLP = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 130; lp.Q.value = 2; const ng = a.createGain(); ng.gain.value = 1.3; nz.connect(lp); lp.connect(ng); ng.connect(this.bed); nz.start();
    for (const [f, g] of [[41, .5], [43.3, .4], [82.7, .16], [123.9, .07]]) { const o = a.createOscillator(), v = a.createGain(), l = a.createOscillator(), lg = a.createGain(); o.type = f > 60 ? 'triangle' : 'sine'; o.frequency.value = f; v.gain.value = g; l.frequency.value = .05 + Math.random() * .13; lg.gain.value = g * .6; l.connect(lg); lg.connect(v.gain); o.connect(v); v.connect(this.bed); o.start(); l.start(); }
    this.level = 0; this.next = 0;
  }
  wake() { return this.ctx.state === 'running' ? Promise.resolve() : this.ctx.resume(); }
  mute(m) { this.muted = m; this.master.gain.setTargetAtTime(m ? 0 : .85, this.ctx.currentTime, .03); }
  // intensity 0..1 follows closeness and mood; hush gives real silence
  mood(i, hush) { const t = this.ctx.currentTime, v = hush ? 0 : .05 + .33 * i * i + .1 * i; if (Math.abs(v - this.level) > .008) { this.level = v; this.bed.gain.setTargetAtTime(v, t, hush ? .12 : .7); this.bedLP.frequency.setTargetAtTime(110 + 260 * i, t, .8); } }
  play(r, { gain = 1, pan = 0, quiet = false } = {}) {
    const a = this.ctx, b = a.createBuffer(1, r.pcm.length, r.rate); b.getChannelData(0).set(r.pcm); const s = a.createBufferSource(), g = a.createGain(); s.buffer = b; g.gain.value = gain; s.connect(g);
    if (pan && a.createStereoPanner) { const p = a.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(quiet ? this.rev : this.voice); } else g.connect(quiet ? this.rev : this.voice);
    s.start(); const h = { t0: a.currentTime, dur: b.duration, stop: () => { try { g.gain.setTargetAtTime(0, a.currentTime, .03); s.stop(a.currentTime + .15); } catch { } }, now: () => a.currentTime - h.t0 - (a.outputLatency || 0) }; h.done = new Promise(k => s.onended = k); return h;
  }
  burst(t, d, f, q, g, type = 'bandpass') { const a = this.ctx, s = a.createBufferSource(), b = a.createBiquadFilter(), v = a.createGain(); s.buffer = this.noise; b.type = type; b.frequency.value = f; b.Q.value = q; v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + d * .15); v.gain.exponentialRampToValueAtTime(.0005, t + d); s.connect(b); b.connect(v); v.connect(this.fx); s.start(t, Math.random() * 3, d + .05); }
  scratch(k = 1) { const t = this.ctx.currentTime, n = 3 + Math.random() * 6 | 0; let u = t; for (let i = 0; i < n; i++) { const d = .05 + Math.random() * .16; this.burst(u, d, 2600 + Math.random() * 2600, 1.4, .22 * k); u += d * (.7 + Math.random() * .7); } }
  crackle(k = 1) { const t = this.ctx.currentTime; for (let i = 0; i < 6 + 12 * k; i++) this.burst(t + Math.random() ** 1.5 * .7, .006 + Math.random() * .012, 900 + Math.random() * 3800, 3, .5 * k * Math.random()); }
  teeth(n = 3, k = 1) { const t = this.ctx.currentTime; for (let i = 0; i < n; i++) { const u = t + i * (.075 + Math.random() * .05); this.burst(u, .022, 2300 + Math.random() * 500, 9, 1.5 * k); this.burst(u, .03, 900, 4, .5 * k); } }
  lunge() { const a = this.ctx, t = a.currentTime, o = a.createOscillator(), g = a.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(48, t); o.frequency.exponentialRampToValueAtTime(118, t + .38); o.frequency.exponentialRampToValueAtTime(30, t + 1.5);
    const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 520; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.42, t + .36); g.gain.exponentialRampToValueAtTime(.0001, t + 1.5); o.connect(f); f.connect(g); g.connect(this.fx); o.start(t); o.stop(t + 1.6);
    this.burst(t, .5, 700, .7, .55); this.burst(t + .34, .5, 240, .8, .9, 'lowpass'); this.crackle(1); }
}

export class Voice {
  constructor(sound) {
    this.sound = sound; this.cur = null; this.id = 0; this.wait = new Map(); this.token = 0;
    this.w = new Worker(new URL('./voice-worker.js', import.meta.url), { type: 'module' });
    this.w.onmessage = ({ data: d }) => { const p = this.wait.get(d.id); this.wait.delete(d.id); if (p) d.error ? p[1](new Error(d.error)) : p[0](d); };
    this.w.onerror = () => { for (const p of this.wait.values()) p[1](new Error('voice worker')); this.wait.clear(); this.broken = true; };
  }
  make(kind, text, o) { if (this.broken) return Promise.reject(new Error('voice worker')); return new Promise((a, b) => { const id = ++this.id; this.wait.set(id, [a, b]); this.w.postMessage({ id, kind, text, o }); }); }
  stop() { this.token++; if (this.cur) { this.cur.h.stop(); this.cur = null; } }
  // Plays and drives the mouth. Resolves true when it finished, false if interrupted.
  async utter(kind, text, o = {}, onStart) {
    this.stop(); const k = this.token; let r;
    try { r = await this.make(kind, text, o); } catch { if (k !== this.token) return false; onStart && onStart(); await new Promise(f => setTimeout(f, 700 + (text || '').length * 55)); return k === this.token; }
    if (k !== this.token) return false;
    const h = this.sound.play(r, { gain: o.gain ?? 1 }); this.cur = { h, r, kind }; onStart && onStart(); await h.done;
    if (k === this.token) { this.cur = null; return true; } return false;
  }
  async murmur(text, gain = .5) { try { const r = await this.make('say', text, { whisperOnly: 1, f0: 95, stretch: 1.3 }); this.sound.play(r, { gain, pan: Math.random() * 1.8 - .9, quiet: true }); } catch { } }
  async breath(gain = .16) { try { this.sound.play(await this.make('breath', '', { d: 2 + Math.random() }), { gain }); } catch { } }
  // {open, round, press} for this instant
  mouth() {
    if (!this.cur) return null; const { h, r, kind } = this.cur, t = h.now(); if (t < 0) return { open: 0, round: 0, press: 0, kind };
    const e = r.env[Math.min(r.env.length - 1, Math.max(0, t * 60 | 0))] || 0; if (!r.phones) return { open: e, round: 0, press: 0, kind };
    const p = r.phones; let i = 0; while (i < p.length - 1 && p[i].end < t + .035) i++;
    const n = p[Math.min(i + 1, p.length - 1)], s = i ? p[i - 1].end : 0, u = Math.min(1, Math.max(0, (t + .035 - s) / Math.max(.02, p[i].end - s))), b = u > .6 ? (u - .6) : 0;
    const mix = q => p[i][q] * (1 - b) + n[q] * b; return { open: mix('open') * (.45 + .55 * e), round: mix('round'), press: mix('press'), kind };
  }
  dispose() { this.stop(); this.w.terminate(); }
}
