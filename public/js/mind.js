// The behaviour. A state machine decides what it feels; gestures and idle habits decide how that shows.
import { REST } from './renderer.js';

export const S = { DORMANT: 'Dormant', AWAKENING: 'Awakening', OBSERVING: 'Observing', AMUSED: 'Amused', CONVERSING: 'Conversing', SUSPICIOUS: 'Suspicious', ANGRY: 'Angry', PREDATORY: 'Predatory', LUNGING: 'Lunging', MOCKING: 'Mocking', RETURNING: 'Returning to paper' };
// apparent size: 1 = the page exactly fills the screen. Each pair is [enter, leave], so hovering at the edge does not flicker.
export const NEAR = [1.2, 1.02], BITE = [1.8, 1.4];
const COOL = { lunge: 11, angry: 8, shake: 6, suspicious: 14, line: 5 };

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), sm = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); }, R = (a, b) => a + Math.random() * (b - a), mix = (a, b, k) => a + (b - a) * k;
const bump = (u, a = .3, b = .6) => sm(0, a, u) * (1 - sm(b, 1, u));       // 0 -> 1 -> 0

const LOOK = {                                                            // resting expression per state
  [S.DORMANT]: {}, [S.AWAKENING]: {}, [S.RETURNING]: {},
  [S.OBSERVING]: { smileL: .08, smileR: .08 },
  [S.AMUSED]: { smileL: .75, smileR: .85, cheekL: .7, cheekR: .7, lidLL: .25, lidLR: .25, browOutL: .5, browOutR: .5, tilt: .035, raise: .15 },
  [S.CONVERSING]: { smileL: .15, smileR: .2, browInL: .25, browInR: .1, raise: .22 },
  [S.SUSPICIOUS]: { lidUL: .34, lidUR: .4, lidLL: .4, lidLR: .4, browInL: -.6, browInR: -.6, smileL: -.4, smileR: -.1, lipU: .22, tilt: -.03 },
  [S.ANGRY]: { lipU: .66, lipL: .7, smileL: -2, smileR: -2, browInL: -1.7, browInR: -1.7, browOutL: .5, browOutR: .5, lidUL: .06, lidUR: .06, lidLL: .25, lidLR: .3, slantL: .42, slantR: .42, agit: 1, raise: .4, cheekL: -.5, cheekR: -.5 },
  [S.PREDATORY]: { browInL: -.7, browInR: -.7, browOutL: .5, browOutR: .5, slantL: .14, slantR: .14, lidLL: .2, lidLR: .2 },
  [S.LUNGING]: { browInL: -1.2, browInR: -1.2, slantL: .1, slantR: .1, lidUL: -.12, lidUR: -.12, raise: 1, agit: .8 },
  [S.MOCKING]: { smileL: 1, smileR: 1, cheekL: .9, cheekR: .9, lidLL: .4, lidLR: .4, lidUL: .12, lidUR: .12, browOutL: .8, browOutR: .8, tilt: -.05, raise: .3 }
};
const RATE = { lidUL: 20, lidLL: 14, lidUR: 20, lidLR: 14, gazeLX: 13, gazeLY: 13, gazeRX: 13, gazeRY: 13, glint: 5, aperL: 1.6, aperR: 1.3, energy: 2.4, tear: 1.6, flood: 30, stare: 30, jaw: 12, tilt: 2.4, raise: 2.2, agit: 3.5, shiftX: 3, shiftY: 3, lipU: 6, lipL: 6, vignette: 3, warp: 7, black: 9 };

export class Mind {
  // io: say(text,opts) murmur() laugh(opts) stop() teeth() scratch() crackle() breath() lungeSound() buzz(ms) caption() reply(text,scene) mouth()
  constructor(io, soul, rig) { this.io = io; this.soul = soul; this.rig = rig; this.pick = k => soul.pick(soul.lines[k] ? k : 'retreat'); this.f = { ...REST, twitch: [0, 0, 0, 0] }; this.reset(); }
  reset() {
    this.t = 0; this.state = S.DORMANT; this.st = 0; this.seen = 0; this.gone = 99; this.met = false; this.last = {}; this.g = []; this.idleAt = 6; this.blinkAt = 4; this.lineAt = 14; this.frozen = 0; this.near = false; this.armed = true;
    this.peak = 0; this.gaze = 0; this.gazeL = 0; this.gazeR = 0; this.drift = [0, 0]; this.driftT = 0; this.busy = false; this.epoch = (this.epoch || 0) + 1; this.reply = null; this.grudge = false; this.recent = []; this.wake = 0; this.lg = 0; this.gulp = 1; this.fade = 0; this.fl = 0; this.eyes = 0; this.weep = 0; this.sad = 0; this.held = null; this.heldAt = 0; this.look = 0; this.log = [];
    Object.assign(this.f, REST, { twitch: [0, 0, 0, 0] }); this.sv = { s: 0 };
  }
  go(s) { if (s === this.state) return; this.log.push([+this.t.toFixed(2), s]); this.state = s; this.st = 0; this.cue = {}; }
  once(k, at) { if (this.st >= at && !this.cue[k]) return this.cue[k] = true; return false; }
  cool(k) { return this.t - (this.last[k] ?? -99) > COOL[k]; }
  did(k) { this.last[k] = this.t; }
  gesture(type, d, o = {}) { this.g.push({ type, d, t: 0, ...o }); }
  async speak(text, o = {}) {                                             // one voice: a new line replaces the old
    const e = this.epoch, k = this.talk = {}; this.busy = true; this.did('line'); this.lineAt = this.t + R(13, 26);
    const ok = await this.io.say(text, o); if (this.talk === k && e === this.epoch) this.busy = false; return ok && e === this.epoch && this.talk === k;
  }
  async laugh(o = {}) { const e = this.epoch, k = this.talk = {}; this.busy = true; const ok = await this.io.laugh(o); if (this.talk === k && e === this.epoch) this.busy = false; return ok && e === this.epoch && this.talk === k; }
  hush() { this.talk = {}; this.busy = false; this.io.stop(); }

  heard(text) {                                                           // the user spoke
    if ([S.DORMANT, S.AWAKENING, S.LUNGING].includes(this.state) || !text) return;
    this.hush(); this.frozen = 0; this.go(S.CONVERSING); this.thinking = true; const e = this.epoch, k = this.turn = {};
    const s = this.sv.s, scene = `${s > BITE[0] ? 'their phone is almost touching the page' : s > NEAR[0] ? 'they are leaning in close' : s < .45 ? 'they are keeping their distance' : 'they are at a normal distance'}; you feel ${this.sad > .3 ? 'irritated' : this.met > 1 ? 'pleased with yourself' : 'curious'}; ${this.last.lunge !== undefined ? 'you have already lunged at them once' : 'you have not lunged yet'}.`;
    this.io.reply(text, scene).then(async r => {
      if (e !== this.epoch || k !== this.turn) return; this.thinking = false;
      if (this.state !== S.CONVERSING) return;
      this.tone = r.mood; if (r.act === 'wink' && this.rig.face) { this.gesture('winkR', .75); await new Promise(f => setTimeout(f, 650)); }
      if (r.act === 'stare') this.look = 3;
      if (r.act === 'laugh') await this.stir();
      if (e !== this.epoch || k !== this.turn || this.state !== S.CONVERSING) return;
      const done = await this.speak(r.say, { mood: r.mood, answer: true }); if (!done || this.state !== S.CONVERSING) return;
      if (r.act === 'lunge' && this.sv.on) this.startLunge(); else { this.answered = this.t; }
    }).catch(() => { this.thinking = false; });
  }
  startLunge() { this.did('lunge'); this.armed = false; this.hush(); this.go(S.LUNGING); }

  // sv: {on, conf, s: apparent size, v: d(log s)/dt, lat: sideways speed, cam:[x,y,z] in art px, shake: 0..1, jerk, asp}
  update(dt, sv) {
    dt = Math.min(dt, .1); this.t += dt; this.st += dt; this.sv = sv; const io = this.io, st = this.state;
    if (sv.on) { this.seen += dt; this.gone = 0; } else { this.gone += dt; if (this.gone > .5) this.seen = 0; }
    this.peak = Math.max(this.peak - dt * .22, sv.on ? sv.s : 0); this.sad = Math.max(0, this.sad - dt * .06);
    if (this.near ? sv.s < NEAR[1] : sv.s > NEAR[0]) this.near = !this.near;
    if (sv.on && sv.s < BITE[1]) this.armed = true;
    const lungeBusy = st === S.LUNGING || (st === S.RETURNING);

    // ---- too close to see: that is close enough
    if (!sv.on && this.near && this.gone < .5 && this.approach > .06 && this.armed && this.t - (this.last.lunge ?? -99) > COOL.lunge && [S.PREDATORY, S.OBSERVING, S.SUSPICIOUS, S.MOCKING].includes(this.state) && sv.s > 1.35) this.startLunge();
    if (sv.on) this.approach = (this.approach || 0) * .9 + sv.v * .1;
    // ---- losing and finding the page
    if (!sv.on && this.gone > .6 && !lungeBusy && this.state !== S.LUNGING && st !== S.DORMANT) { if (this.t - (this.retreat ?? -9) < 1.6) this.grudge = true; this.resume = st !== S.AWAKENING; this.hush(); this.thinking = false; this.turn = {}; this.go(S.DORMANT); this.g = []; this.lostAt = this.t; }
    if (this.state === S.DORMANT && sv.on) {
      const away = this.t - (this.lostAt ?? -99);
      if (this.met && this.resume && away < 25) { if (this.seen > .35) { if (this.grudge) { this.grudge = false; this.go(S.ANGRY); this.did('angry'); this.cue.say = 'grudge'; } else { this.go(S.OBSERVING); if (away > 5) this.speak(this.pick('back')); } } }
      else if (this.seen > 2) this.go(S.AWAKENING);
    }
    // ---- fast retreat: remembers how close you were
    if (sv.on && sv.v < -.55 && this.peak > .95 && sv.s < this.peak * .74 && this.cool('angry') && ![S.DORMANT, S.AWAKENING, S.LUNGING, S.RETURNING, S.ANGRY].includes(this.state)) { this.retreat = this.t; this.did('angry'); this.hush(); this.turn = {}; this.thinking = false; this.sad = 1; this.go(S.ANGRY); }
    if (sv.v < -.55) this.retreat = this.t;
    const free = [S.OBSERVING, S.AMUSED, S.SUSPICIOUS, S.PREDATORY, S.MOCKING].includes(this.state);
    // ---- shaking amuses it
    if (sv.shake > .5 && this.cool('shake') && (free || (this.state === S.CONVERSING && !this.busy && !this.thinking))) { this.did('shake'); this.hush(); this.go(S.AMUSED); this.cue.shook = 1; io.buzz([18, 40, 18]); this.f.warp = .8; (this.rig.face ? this.laugh({ n: 4, speed: 1.15, menace: .3, f0: this.soul.voice.f0 * 1.1 }) : this.stir()).then(ok => ok && this.state === S.AMUSED && this.speak(this.pick('shake'), { mood: 'mocking' })); }
    // ---- the bite
    if ((free || (this.state === S.CONVERSING && !this.thinking && !this.busy) || this.state === S.ANGRY && this.st > 2) && sv.on && sv.s > (sv.bite || BITE[0]) && this.armed && this.t - (this.last.lunge ?? -99) > COOL.lunge) this.startLunge();
    // ---- sudden or uncertain movement makes it wary
    else if (this.state === S.OBSERVING && sv.on && this.st > 3 && this.cool('suspicious') && (sv.v > 1.1 || sv.lat > 1.5 || (sv.conf < .3 && this.seen > 4))) { this.did('suspicious'); this.go(S.SUSPICIOUS); }
    else if ([S.OBSERVING, S.SUSPICIOUS].includes(this.state) && this.near && this.st > .6) this.go(S.PREDATORY);

    this.run(dt, sv); this.express(dt, sv); return this.out;
  }

  run(dt, sv) {
    const io = this.io;
    switch (this.state) {
      case S.AWAKENING: {                                                 // barely anything, one thing at a time
        const s = this.st; this.wake = 1; this.gazeR = sm(.3, 1.9, s); this.gazeL = sm(2.1, 3.4, s);
        if (this.once('a', 3.9)) this.gesture('flutter', .5); if (this.once('b', 4.6)) this.gesture('twitch', .35, { at: this.rig.corners.slice(2), by: [9, -12] });
        if (this.once('b2', 1.2)) io.scratch(.25); if (this.once('d', 6.3)) this.stir();
        if (this.once('e', 7.7)) { this.gesture('settle', 1.5); io.crackle(.5); }
        if (s > 9.4) { this.met = true; this.go(S.OBSERVING); this.speak(this.pick('wake'), { mood: 'calm', first: true }); } break;
      }
      case S.OBSERVING: this.idle(dt, sv); break;
      case S.SUSPICIOUS: if (this.once('say', 1.1) && !this.busy && Math.random() < .7) this.speak(this.pick('suspicious'), { mood: 'suspicious' }); if (this.st > 4.2 && !this.busy) this.go(S.OBSERVING); break;
      case S.AMUSED: if (this.st > 3.2 && !this.busy) this.go(this.near ? S.PREDATORY : S.OBSERVING); break;
      case S.PREDATORY:
        if (this.once('hi', .5) && !this.busy) this.speak(this.pick('invite'), { mood: 'predatory' }); this.nextLure ??= this.t + 6;
        if (this.t > this.nextLure && !this.busy) { this.nextLure = this.t + R(4.5, 8); Math.random() < .6 ? this.speak(this.pick('invite'), { mood: 'predatory', whisper: Math.random() < Math.max(.4, this.soul.whispers) }) : io.murmur(); }
        if (this.once('teeth', 2.5)) this.rig.mouth ? io.teeth(4) : io.scratch(.8); if (!this.near) { this.nextLure = null; this.go(S.OBSERVING); } this.blink(dt, 5, 11); break;
      case S.ANGRY: {
        const s = this.st; if (this.once('ink', .1)) { io.scratch(1); io.crackle(1); io.buzz(25); }
        if (this.once('talk', .8)) this.speak(this.pick(this.cue.say || 'retreat'), { mood: 'angry' });
        if (s > 3.4 && !this.busy) { if (this.once('snap', 0)) this.snapAt = s + R(.5, 1.3); if (s > this.snapAt) { if (Math.random() < .6) this.stir(); this.go(S.AMUSED); } } break;   // and then it smiles, as if nothing happened
      }
      case S.LUNGING: {
        const s = this.st, k = this.soul.strike; if (this.once('snd', .22)) { io.lungeSound(); io.buzz([0, 0, 60, 40, 120]); }
        if (k === 'bite') { if (this.once('chomp', 1.36)) { io.teeth(2, 1.4); io.buzz(50); } this.lg = s < .3 ? 0 : sm(.3, .82, s); this.gulp = 1 + .12 * sm(.7, 1.1, s) + 1.5 * sm(1.18, 1.62, s) ** 2; this.fade = sm(1.36, 1.6, s) * .96; if (s > 1.95) this.go(S.RETURNING); }
        else if (k === 'flood') { this.fl = sm(.2, 1.35, s); this.eyes = sm(1.5, 1.75, s) * (1 - bump((s - 2.05) / .22, .4, .6)) * (1 - sm(2.75, 2.95, s)); if (this.once('hush', 1.75)) { io.murmur(); io.buzz(30); } if (s > 3.1) this.go(S.RETURNING); }
        else { const w = k === 'weep' ? 1.7 : 1; this.lg = s < .3 ? 0 : sm(.3, .3 + .6 * w, s); this.gulp = 1 + .16 * sm(.9, 2.4, s); if (k === 'weep') this.weep = sm(.4, 2.2, s); if (this.once('near', 1.5)) io.murmur(); this.fade = sm(2.45, 2.62, s) * .97; if (s > 2.85) this.go(S.RETURNING); }
        break;
      }
      case S.RETURNING: {
        const s = this.st, k = this.soul.strike; if (k === 'flood') this.fl = 1 - sm(.05, 1.3, s); else { this.fade = .96 * (1 - sm(.0, .35, s)); this.gulp = mix(k === 'bite' ? 1.7 : 1.1, 1, sm(0, .5, s)); this.lg = 1 - sm(.12, 1.15, s); }
        if (this.once('ha', .25)) { this.stir(1); io.crackle(1); }
        if (s > 1.4) { this.lg = 0; this.gulp = 1; this.fade = 0; this.fl = 0; this.go(S.MOCKING); } break;
      }
      case S.MOCKING: if (this.st > 1.2 && !this.busy && this.once('say', 0)) this.speak(this.pick('after'), { mood: 'mocking' }); if (this.st > 4.5 && !this.busy) this.go(S.OBSERVING); break;
      case S.CONVERSING: this.blink(dt, 3, 7); if (this.thinking || this.busy) this.answered = null; else if (this.answered == null) this.answered = this.t; else if (this.t - this.answered > 4) { this.answered = null; this.go(S.OBSERVING); } break;
      default:
    }
    if (![S.LUNGING, S.RETURNING].includes(this.state)) { this.lg = 0; this.gulp = 1; this.fade = 0; this.fl = 0; this.eyes = 0; this.weep = Math.max(0, this.weep - dt * .12); }
  }
  // the sound it makes instead of words: laughter for some, breath for others
  stir(big) { const v = this.soul.voice, q = this.soul.nature; if (['mourner', 'ghost', 'watcher'].includes(q) || !this.rig.face) { this.io.breath(big ? .5 : .3); if (big) this.io.murmur(); this.gesture('surge', big ? 2.2 : 1.6); return Promise.resolve(true); } return this.laugh(big ? { n: 8, menace: .9, f0: v.f0 * 1.05, speed: .8 + .3 * this.soul.tempo } : { n: 3, f0: v.f0 * .95, speed: .75, menace: .2, open: 0, gain: .45 }); }
  blink(dt, a, b) { if (this.t > this.blinkAt) { this.blinkAt = this.t + (Math.random() < .15 ? .35 : R(a, b)); this.gesture('blink', Math.random() < .25 ? .9 : .26); } }

  // habits, drawn at random, never the last three again
  idle(dt, sv) {
    if (this.frozen > 0) { this.frozen -= dt; if (this.frozen <= 0) { this.gesture(Math.random() < .5 ? 'jolt' : 'winkL', .6); this.io.crackle(.6); this.idleAt = this.t + R(2, 4); } return; }
    this.blink(dt, 2.4, 7.5); if (this.t < this.idleAt || this.busy) return; this.idleAt = this.t + R(1.8, 6.5);
    const acts = { wink: 1, twitch: 2, drift: 2.4, giggle: 1, sour: 1, murmur: 1.1, freeze: this.st > 12 ? .8 : 0, ink: 1.2, teeth: .8, tilt: 1.2, breath: 1.3, brow: 1.2, line: this.t > this.lineAt ? 3 : 0 };
    Object.assign(acts, { tear: 0, surge: this.rig.parts.length ? 1.6 : 0 }); for (const k in this.soul.idle) if (k in acts && acts[k] !== 0 || k === 'tear') acts[k] = this.soul.idle[k] * (k === 'line' ? 3 : 1); if (!this.rig.face) for (const k of ['wink', 'twitch', 'giggle', 'sour', 'teeth', 'brow', 'tear', 'drift']) acts[k] = 0; if (!this.rig.mouth) acts.teeth = acts.sour = 0; for (const k of this.recent) acts[k] = 0; let r = Math.random() * Object.values(acts).reduce((a, b) => a + b); const a = Object.keys(acts).find(k => (r -= acts[k]) < 0) || 'twitch'; this.recent = [...this.recent.slice(-2), a];
    const g = this.rig, spots = [g.browL.slice(2), g.browR.slice(2), g.cheeks.slice(0, 2), g.cheeks.slice(2), g.corners.slice(0, 2), g.corners.slice(2), g.chin];
    ({
      wink: () => this.gesture(Math.random() < .5 ? 'winkL' : 'winkR', R(.5, 1.1)), twitch: () => { for (let i = 0, n = 1 + Math.random() * 3 | 0; i < n; i++) this.gesture('twitch', R(.12, .3), { delay: i * .14, at: spots[Math.random() * spots.length | 0], by: [R(-12, 12), R(-14, 8)] }); },
      drift: () => { this.drift = [R(-1, 1), R(-.6, .8)]; this.driftT = R(.8, 2.4); }, giggle: () => this.gesture('giggle', R(1.2, 2)), sour: () => this.gesture('sour', R(3.5, 6)), murmur: () => this.io.murmur(), freeze: () => { this.frozen = R(4, 8); this.g = []; },
      ink: () => { this.gesture('ink', R(1.5, 3)); this.io.scratch(.5); }, teeth: () => { this.gesture('chatter', .5); this.io.teeth(4, .7); }, tilt: () => this.gesture('tilt', R(3, 6), { k: R(-1, 1) }), breath: () => { this.gesture('breath', 2.4); this.io.breath(); },
      tear: () => { this.weep = Math.max(this.weep, R(.5, 1)); this.io.breath(.2); }, surge: () => this.gesture('surge', R(1.4, 3)),
      brow: () => this.gesture('brow', R(1, 2.2), { side: Math.random() < .5 }), line: () => this.speak(this.pick('idle'), { mood: Math.random() < .5 ? 'calm' : 'amused', whisper: Math.random() < this.soul.whispers })
    })[a]();
  }

  express(dt, sv) {
    const f = this.f, st = this.state, so = this.soul, rig = this.rig, L = { ...REST }, own = LOOK[st]; for (const k in own) L[k] = own[k] * (k.startsWith('lid') || k === 'raise' ? 1 : so.express); if (st !== S.DORMANT && st !== S.AWAKENING && st !== S.LUNGING && this.frozen <= 0) for (const k in so.look) L[k] += so.look[k] * (st === S.ANGRY ? .3 : 1); const near = clamp((sv.s - .85) / (BITE[0] - .85)), still = this.frozen > 0 || st === S.DORMANT || st === S.AWAKENING, t = this.t;
    if (st === S.CONVERSING && this.tone) for (const k in (LOOK[{ amused: S.AMUSED, mocking: S.MOCKING, suspicious: S.SUSPICIOUS, angry: S.ANGRY, predatory: S.PREDATORY }[this.tone]] || {})) if (!k.startsWith('lip')) L[k] = mix(L[k], LOOK[{ amused: S.AMUSED, mocking: S.MOCKING, suspicious: S.SUSPICIOUS, angry: S.ANGRY, predatory: S.PREDATORY }[this.tone]][k], this.thinking ? .15 : .6);
    if (!still && [S.OBSERVING, S.PREDATORY, S.CONVERSING].includes(st)) { L.smileL += near * .9; L.smileR += near * 1.05; L.cheekL += near * .7; L.cheekR += near * .7; L.raise += near * .95; L.jaw += near ** 2 * .35; L.agit += near * .3; L.teeth += near * .4; }
    if (st === S.LUNGING && so.strike !== 'bite') { if (this.st > .3) { L.agit = 1; L.raise = 1; L.jaw = 0; L.lidUL = L.lidUR = -.1; } }
    else if (st === S.LUNGING) { const s = this.st; L.jaw = s < .3 ? .1 : Math.max(2.2, clamp(3.1 / Math.max(sv.asp || .5, .35), 3, 6.4)) * (1 - .55 * sm(1.3, 1.42, s) + .55 * sm(1.42, 1.6, s)); if (s < .3) { L.shiftY = 18; L.raise = .1; L.jaw = 0; } }
    if (st === S.RETURNING) { L.jaw = 1.6 * (1 - this.st / 1.4); L.raise = .5; L.agit = .7; }
    if (st === S.ANGRY) { L.jaw = .12; }
    L.flood = this.fl; L.stare = this.eyes; L.tear = this.weep; L.glint = st === S.DORMANT ? 0 : st === S.AWAKENING ? sm(.4, 2, this.st) : 1; L.aperL = st === S.DORMANT ? 0 : st === S.AWAKENING ? .8 * sm(2.4, 4, this.st) : .85 + near * .25; L.aperR = st === S.DORMANT ? 0 : st === S.AWAKENING ? .8 * sm(1.4, 3, this.st) : .85 + near * .25;
    L.energy = still ? 0 : (.34 + near * .5 + ({ [S.AMUSED]: .3, [S.ANGRY]: 1, [S.LUNGING]: 1.3, [S.MOCKING]: .5, [S.PREDATORY]: .2 }[st] || 0)) * so.motion;
    L.vignette = (st === S.LUNGING || st === S.RETURNING) && so.strike === 'flood' ? 0 : st === S.LUNGING || st === S.RETURNING ? .95 : still ? 0 : near * .55 + (st === S.ANGRY ? .35 : 0); L.black = this.fade;

    // ---- gaze: aims at the real position of the phone
    const g = st === S.AWAKENING ? null : this.frozen > 0 || st === S.DORMANT ? 0 : 1; if (g !== null) { const k = 1 - Math.exp(-dt * 3); this.gazeL += (g - this.gazeL) * k; this.gazeR += (g - this.gazeR) * k; }
    this.driftT -= dt; this.look -= dt; const dr = this.driftT > 0 && this.look <= 0 && !this.near ? this.drift : this.thinking ? [.55, -.75] : [0, 0], sac = still ? 0 : (Math.sin(t * 1.7) + Math.sin(t * 2.93)) * 1.1;
    const [cx, cy, cz] = sv.cam || [rig.W / 2, rig.H / 2, 1500], aim = (e, k) => { if (!e) return [0, 0]; let dx = (cx - e.c[0]) / cz * 190 * rig.S + (dr[0] * .3 * e.hw) + sac * rig.S, dy = (cy - e.c[1]) / cz * 80 * rig.S + dr[1] * .25 * e.hh; const mx = e.hw * (e.kind === 1 ? .3 : .5), my = e.hh * (e.kind === 1 ? .3 : .45), n = Math.hypot(dx / mx, dy / my); if (n > 1) { dx /= n; dy /= n; } return [dx * k, dy * k]; };
    [L.gazeLX, L.gazeLY] = aim(rig.eyes[0], this.gazeL); [L.gazeRX, L.gazeRY] = aim(rig.eyes[1], this.gazeR);
    if (st === S.AWAKENING) { const s = this.st; L.smileR = (so.nature === 'mourner' || so.nature === 'ghost' ? -.4 : .75) * sm(5, 6.4, s); if (!rig.face) L.raise = .5 * sm(5, 8, s); L.cheekR = .5 * sm(5.2, 6.4, s); L.raise = .25 * sm(7.6, 9, s); }

    // ---- ease toward the expression
    for (const k in REST) { if (k === 'twitch' || k === 'wake' || k === 'lunge' || k === 'gulp' || k === 'breath' || k === 'chatter') continue;
      let r = RATE[k] || 4.5; if (st === S.LUNGING) r = k.startsWith('gaze') ? 13 : k === 'jaw' ? 9 : 10; if (st === S.AWAKENING && k.startsWith('gaze')) r = 9; if (this.frozen > 0) r = Math.min(r, 3); else if (so.gait === 'heavy' && r < 12) r *= .6; else if (so.gait === 'jerk' && r < 12) r *= 1.7; f[k] += (L[k] - f[k]) * (1 - Math.exp(-dt * r)); }
    const base = this.base = { ...f, twitch: [0, 0, 0, 0] };
    base.lunge = this.lg; base.gulp = this.gulp; base.breath = still ? 0 : Math.sin(t * 1.15 * (.6 + .4 * so.tempo) + Math.sin(t * .31)) * (1 + near) * (so.gait === 'heavy' ? 2.6 : so.gait === 'jerk' ? .4 : 1);
    if (!still && so.gait === 'float') { base.shiftY += Math.sin(t * .9) * 13; base.shiftX += Math.sin(t * .53) * 9; base.tilt += Math.sin(t * .61) * .02; }
    if (!still && so.gait === 'tremble') { base.shiftX += Math.sin(t * 43) * Math.sin(t * 7) * 2.4; base.chatter += Math.sin(t * 51) * 1.4 * Math.max(0, Math.sin(t * 1.7)); }
    base.focus = so.strike === 'bite' ? [...rig.mc, Math.max((rig.mouth?.w || 1) * 1.12, rig.mouth?.drawn ? 0 : rig.head.rx * 1.15), 1] : [...rig.eyeMid, Math.max(rig.head.rx * 1.25, rig.eyes[1] ? (rig.eyes[1].c[0] - rig.eyes[0].c[0]) * 1.9 : 0), 0]; if (this.lg > 0 && so.strike !== 'bite') { base.gazeLX *= .4; base.gazeRX *= .4; } base.swayX = Math.sin(t * 5) * .012 * this.lg; base.swayY = -.02 * this.lg;
    this.wake += ((st === S.DORMANT ? 0 : 1) - this.wake) * (1 - Math.exp(-dt * (st === S.DORMANT ? 9 : 6))); if (this.lg > 0) this.wake = 1; base.wake = this.wake;
    if (sv.shake > .15 && !still) { base.warp = Math.max(base.warp, sv.shake * .5); base.shiftX += (sv.jx || 0) * 10; }
    if (st === S.ANGRY) { base.jaw += .09 * Math.sin(t * 47) * Math.sin(t * 13); base.chatter = Math.sin(t * 61) * 2; }

    // ---- gestures on top
    for (const q of this.g) { if (q.delay > 0) { q.delay -= dt; continue; } q.t += dt; const u = q.t / q.d, e = bump(u), wob = Math.sin(q.t * 21); if (u >= 1) continue;
      switch (q.type) {
        case 'blink': { const c = bump(u, .35, .5); for (const k of ['lidUL', 'lidUR', 'lidLL', 'lidLR']) base[k] = Math.max(base[k], c); break; }
        case 'winkL': case 'winkR': { const c = bump(u, .22, .7), k = q.type[4]; base['lidU' + k] = Math.max(base['lidU' + k], c); base['lidL' + k] = Math.max(base['lidL' + k], c); base['cheek' + k] += c; base['smile' + k] += c * .7; base['brow' + 'Out' + k] -= c * .5; base.tilt += (k === 'L' ? -1 : 1) * c * .03; break; }
        case 'surge': base.energy += .9 * so.motion * e; base.raise += .25 * e; break;
        case 'flutter': base.lidUL = Math.max(base.lidUL, .3 * e * Math.abs(wob)); base.lidUR = Math.max(base.lidUR, .22 * e * Math.abs(Math.cos(q.t * 19))); break;
        case 'twitch': base.twitch = [...q.at, q.by[0] * e, q.by[1] * e]; break;
        case 'settle': base.shiftX += Math.sin(u * 9) * 9 * e; base.shiftY -= 10 * e; base.tilt += .03 * Math.sin(u * 6.3) * e; base.browOutL += e; base.browOutR += e * .7; break;
        case 'jolt': base.shiftY -= 14 * e; base.tilt += .05 * e; base.lidUL -= .15 * e; base.lidUR -= .15 * e; break;
        case 'giggle': base.jaw += (.35 + .3 * wob) * e; base.shiftY += wob * 4 * e; base.smileL += .6 * e; base.smileR += .6 * e; base.lidLL += .3 * e; base.lidLR += .3 * e; break;
        case 'sour': { const c = bump(u, .45, .78); base.smileL = mix(base.smileL, -1.2, c); base.smileR = mix(base.smileR, -1.2, c); base.lipU = mix(base.lipU, .6, c); base.lipL = mix(base.lipL, .5, c); base.browInL += .5 * c; base.browInR += .5 * c; break; }
        case 'ink': base.agit = Math.max(base.agit, .5 * e); break;
        case 'chatter': base.chatter = wob * 3 * e; base.jaw += Math.abs(wob) * .1 * e; break;
        case 'tilt': base.tilt += q.k * .06 * bump(u, .3, .75); break;
        case 'breath': base.raise += .12 * e; base.jaw += .12 * e; break;
        case 'brow': base[q.side ? 'browOutL' : 'browOutR'] += 1.3 * e; base[q.side ? 'browInL' : 'browInR'] += .6 * e; break;
      } }
    this.g = this.g.filter(q => q.t < q.d);
    // ---- speech and laughter move the jaw and lips
    const m = this.io.mouth(); if (m && this.lg < .3) { const k = 1 - Math.exp(-dt * 28); this.mo = mix(this.mo || 0, m.open, k); this.mr = mix(this.mr || 0, m.round, k); this.mp = mix(this.mp || 0, m.press, 1 - Math.exp(-dt * 40)); } else { this.mo = (this.mo || 0) * .8; this.mr = (this.mr || 0) * .8; this.mp = (this.mp || 0) * .7; }
    const o = this.mo; base.jaw += o * (m && m.kind === 'laugh' ? 1.5 : 1.05); base.lipU += this.mp * .42 + this.mr * .12 - o * .06; base.lipL += this.mp * .36 + this.mr * .1; base.smileL -= this.mr * .8; base.smileR -= this.mr * .8; base.cheekL += o * .25; base.cheekR += o * .25; base.shiftY -= o * 3;
    if (m && m.kind === 'laugh') { base.shiftY += o * 9; base.tilt += Math.sin(t * 8) * .012 * o; base.raise += o * .15; }
    base.lipU = Math.min(base.lipU, .9); base.lipL = Math.min(base.lipL, .85); base.teeth = clamp(base.teeth, -1, 1);
    base.energy += o * .7; if (!rig.face) { base.raise += o * .35; base.agit += o * .25; }
    base.partAmp = rig.parts.map((p, i) => st === S.AWAKENING ? (rig.face ? .3 : .8) * so.motion * sm(.4 + i * 1.3, 2.2 + i * 1.3, this.st) : base.energy * (1 + .35 * Math.sin(t * .23 + i * 2.4)));
    if (so.gait === 'jerk' && st !== S.LUNGING && st !== S.RETURNING && this.held) { if (t - this.heldAt < .115) { this.held.wake = base.wake; this.held.black = base.black; this.out = this.held; return; } } this.heldAt = t; this.held = base;
    this.out = base;
  }
  // 0..1 for the soundscape
  get tension() { const s = this.sv.s || 0; return this.state === S.DORMANT ? 0 : clamp(.15 + clamp((s - .6) / 1.2) * .6 + (this.state === S.ANGRY ? .35 : 0) + (this.state === S.LUNGING ? .4 : 0)); }
  get silent() { return this.frozen > 0 || this.state === S.DORMANT || (this.state === S.AWAKENING && this.st < 1.4); }
}
