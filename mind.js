// The behaviour. A state machine decides what it feels; gestures and idle habits decide how that shows.
import { REST } from './face.js';
import { pick } from './lines.js';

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
  [S.SUSPICIOUS]: { lidUL: .34, lidUR: .4, lidLL: .4, lidLR: .4, browInL: -.6, browInR: -.6, smileL: -.4, smileR: -.1, lipU: .22, tilt: -.03, pupW: .8 },
  [S.ANGRY]: { lipU: .66, lipL: .7, smileL: -2, smileR: -2, browInL: -1.7, browInR: -1.7, browOutL: .5, browOutR: .5, lidUL: .06, lidUR: .06, lidLL: .25, lidLR: .3, slantL: .42, slantR: .42, pupW: .42, pupH: .8, agit: 1, raise: .4, cheekL: -.5, cheekR: -.5 },
  [S.PREDATORY]: { browInL: -.7, browInR: -.7, browOutL: .5, browOutR: .5, slantL: .14, slantR: .14, lidLL: .2, lidLR: .2 },
  [S.LUNGING]: { browInL: -1.2, browInR: -1.2, slantL: .1, slantR: .1, lidUL: -.12, lidUR: -.12, raise: 1, agit: .8, pupW: .6 },
  [S.MOCKING]: { smileL: 1, smileR: 1, cheekL: .9, cheekR: .9, lidLL: .4, lidLR: .4, lidUL: .12, lidUR: .12, browOutL: .8, browOutR: .8, tilt: -.05, raise: .3 }
};
const RATE = { lidUL: 20, lidLL: 14, lidUR: 20, lidLR: 14, pupLX: 13, pupLY: 13, pupRX: 13, pupRY: 13, jaw: 12, tilt: 2.4, raise: 2.2, agit: 3.5, shiftX: 3, shiftY: 3, lipU: 6, lipL: 6, vignette: 3, warp: 7, black: 9 };

export class Mind {
  // io: say(text,opts) murmur() laugh(opts) stop() teeth() scratch() crackle() breath() lungeSound() buzz(ms) caption() reply(text,scene) mouth()
  constructor(io) { this.io = io; this.f = { ...REST, twitch: [0, 0, 0, 0] }; this.reset(); }
  reset() {
    this.t = 0; this.state = S.DORMANT; this.st = 0; this.seen = 0; this.gone = 99; this.met = false; this.last = {}; this.g = []; this.idleAt = 6; this.blinkAt = 4; this.lineAt = 14; this.frozen = 0; this.near = false; this.armed = true;
    this.peak = 0; this.gaze = 0; this.gazeL = 0; this.gazeR = 0; this.drift = [0, 0]; this.driftT = 0; this.busy = false; this.epoch = (this.epoch || 0) + 1; this.reply = null; this.grudge = false; this.recent = []; this.wake = 0; this.lg = 0; this.gulp = 1; this.fade = 0; this.sad = 0; this.look = 0; this.log = [];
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
      this.tone = r.mood; if (r.act === 'wink') { this.gesture('winkR', .75); await new Promise(f => setTimeout(f, 650)); }
      if (r.act === 'stare') this.look = 3;
      if (r.act === 'laugh') await this.laugh({ n: 4, menace: .4 });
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

    // ---- losing and finding the page
    if (!sv.on && this.gone > .6 && !lungeBusy && st !== S.DORMANT) { if (this.t - (this.retreat ?? -9) < 1.6) this.grudge = true; this.resume = st !== S.AWAKENING; this.hush(); this.thinking = false; this.turn = {}; this.go(S.DORMANT); this.g = []; this.lostAt = this.t; }
    if (this.state === S.DORMANT && sv.on) {
      const away = this.t - (this.lostAt ?? -99);
      if (this.met && this.resume && away < 25) { if (this.seen > .35) { if (this.grudge) { this.grudge = false; this.go(S.ANGRY); this.did('angry'); this.cue.say = 'grudge'; } else { this.go(S.OBSERVING); if (away > 5) this.speak(pick('back')); } } }
      else if (this.seen > 2) this.go(S.AWAKENING);
    }
    // ---- fast retreat: remembers how close you were
    if (sv.on && sv.v < -.55 && this.peak > .95 && sv.s < this.peak * .74 && this.cool('angry') && ![S.DORMANT, S.AWAKENING, S.LUNGING, S.RETURNING, S.ANGRY].includes(this.state)) { this.retreat = this.t; this.did('angry'); this.hush(); this.turn = {}; this.thinking = false; this.sad = 1; this.go(S.ANGRY); }
    if (sv.v < -.55) this.retreat = this.t;
    const free = [S.OBSERVING, S.AMUSED, S.SUSPICIOUS, S.PREDATORY, S.MOCKING].includes(this.state);
    // ---- shaking amuses it
    if (sv.shake > .5 && this.cool('shake') && (free || (this.state === S.CONVERSING && !this.busy && !this.thinking))) { this.did('shake'); this.hush(); this.go(S.AMUSED); this.cue.shook = 1; io.buzz([18, 40, 18]); this.f.warp = .8; this.laugh({ n: 4, speed: 1.15, menace: .3 }).then(ok => ok && this.state === S.AMUSED && this.speak(pick('shake'), { mood: 'mocking' })); }
    // ---- the bite
    if ((free || (this.state === S.CONVERSING && !this.thinking && !this.busy) || this.state === S.ANGRY && this.st > 2) && sv.on && sv.s > BITE[0] && this.armed && this.t - (this.last.lunge ?? -99) > COOL.lunge) this.startLunge();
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
        if (this.once('a', 3.9)) this.gesture('flutter', .5); if (this.once('b', 4.6)) this.gesture('twitch', .35, { at: [866, 1000], by: [9, -12] });
        if (this.once('b2', 1.2)) io.scratch(.25); if (this.once('d', 6.3)) this.laugh({ n: 3, f0: 78, speed: .75, menace: .2, open: 0, gain: .45 });
        if (this.once('e', 7.7)) { this.gesture('settle', 1.5); io.crackle(.5); }
        if (s > 9.4) { this.met = true; this.go(S.OBSERVING); this.speak(pick('wake'), { mood: 'calm' }); } break;
      }
      case S.OBSERVING: this.idle(dt, sv); break;
      case S.SUSPICIOUS: if (this.once('say', 1.1) && !this.busy && Math.random() < .7) this.speak(pick('suspicious'), { mood: 'suspicious' }); if (this.st > 4.2 && !this.busy) this.go(S.OBSERVING); break;
      case S.AMUSED: if (this.st > 3.2 && !this.busy) this.go(this.near ? S.PREDATORY : S.OBSERVING); break;
      case S.PREDATORY:
        if (this.once('hi', .5) && !this.busy) this.speak(pick('invite'), { mood: 'predatory' }); this.nextLure ??= this.t + 6;
        if (this.t > this.nextLure && !this.busy) { this.nextLure = this.t + R(4.5, 8); Math.random() < .6 ? this.speak(pick('invite'), { mood: 'predatory', whisper: Math.random() < .5 }) : io.murmur(); }
        if (this.once('teeth', 2.5)) io.teeth(4); if (!this.near) { this.nextLure = null; this.go(S.OBSERVING); } this.blink(dt, 5, 11); break;
      case S.ANGRY: {
        const s = this.st; if (this.once('ink', .1)) { io.scratch(1); io.crackle(1); io.buzz(25); }
        if (this.once('talk', .8)) this.speak(pick(this.cue.say || 'retreat'), { mood: 'angry' });
        if (s > 3.4 && !this.busy) { if (this.once('snap', 0)) this.snapAt = s + R(.5, 1.3); if (s > this.snapAt) { if (Math.random() < .6) this.laugh({ n: 3, menace: .5 }); this.go(S.AMUSED); } } break;   // and then it smiles, as if nothing happened
      }
      case S.LUNGING: {
        const s = this.st; if (this.once('snd', .22)) { io.lungeSound(); io.buzz([0, 0, 60, 40, 120]); } if (this.once('chomp', 1.36)) { io.teeth(2, 1.4); io.buzz(50); }
        this.lg = s < .3 ? 0 : sm(.3, .82, s); this.gulp = 1 + .12 * sm(.7, 1.1, s) + 1.5 * sm(1.18, 1.62, s) ** 2; this.fade = sm(1.36, 1.6, s) * .96;
        if (s > 1.95) this.go(S.RETURNING); break;
      }
      case S.RETURNING: {
        const s = this.st; this.fade = .96 * (1 - sm(.0, .35, s)); this.gulp = mix(1.7, 1, sm(0, .5, s)); this.lg = 1 - sm(.12, 1.15, s);
        if (this.once('ha', .25)) { this.laugh({ n: 8, menace: .9, f0: 86 }); io.crackle(1); }
        if (s > 1.4) { this.lg = 0; this.gulp = 1; this.fade = 0; this.go(S.MOCKING); } break;
      }
      case S.MOCKING: if (this.st > 1.2 && !this.busy && this.once('say', 0)) this.speak(pick('after'), { mood: 'mocking' }); if (this.st > 4.5 && !this.busy) this.go(S.OBSERVING); break;
      case S.CONVERSING: this.blink(dt, 3, 7); if (this.thinking || this.busy) this.answered = null; else if (this.answered == null) this.answered = this.t; else if (this.t - this.answered > 4) { this.answered = null; this.go(S.OBSERVING); } break;
      default:
    }
    if (![S.LUNGING, S.RETURNING].includes(this.state)) { this.lg = 0; this.gulp = 1; this.fade = 0; }
  }
  blink(dt, a, b) { if (this.t > this.blinkAt) { this.blinkAt = this.t + (Math.random() < .15 ? .35 : R(a, b)); this.gesture('blink', Math.random() < .25 ? .9 : .26); } }

  // habits, drawn at random, never the last three again
  idle(dt, sv) {
    if (this.frozen > 0) { this.frozen -= dt; if (this.frozen <= 0) { this.gesture(Math.random() < .5 ? 'jolt' : 'winkL', .6); this.io.crackle(.6); this.idleAt = this.t + R(2, 4); } return; }
    this.blink(dt, 2.4, 7.5); if (this.t < this.idleAt || this.busy) return; this.idleAt = this.t + R(1.8, 6.5);
    const acts = { wink: 1, twitch: 2, drift: 2.4, giggle: 1, sour: 1, murmur: 1.1, freeze: this.st > 12 ? .8 : 0, ink: 1.2, teeth: .8, tilt: 1.2, breath: 1.3, brow: 1.2, line: this.t > this.lineAt ? 3 : 0 };
    for (const k of this.recent) acts[k] = 0; let r = Math.random() * Object.values(acts).reduce((a, b) => a + b); const a = Object.keys(acts).find(k => (r -= acts[k]) < 0) || 'twitch'; this.recent = [...this.recent.slice(-2), a];
    const spots = [[246, 640], [870, 650], [206, 920], [890, 920], [216, 985], [866, 1000], [566, 900]];
    ({
      wink: () => this.gesture(Math.random() < .5 ? 'winkL' : 'winkR', R(.5, 1.1)), twitch: () => { for (let i = 0, n = 1 + Math.random() * 3 | 0; i < n; i++) this.gesture('twitch', R(.12, .3), { delay: i * .14, at: spots[Math.random() * spots.length | 0], by: [R(-12, 12), R(-14, 8)] }); },
      drift: () => { this.drift = [R(-1, 1), R(-.6, .8)]; this.driftT = R(.8, 2.4); }, giggle: () => this.gesture('giggle', R(1.2, 2)), sour: () => this.gesture('sour', R(3.5, 6)), murmur: () => this.io.murmur(), freeze: () => { this.frozen = R(4, 8); this.g = []; },
      ink: () => { this.gesture('ink', R(1.5, 3)); this.io.scratch(.5); }, teeth: () => { this.gesture('chatter', .5); this.io.teeth(4, .7); }, tilt: () => this.gesture('tilt', R(3, 6), { k: R(-1, 1) }), breath: () => { this.gesture('breath', 2.4); this.io.breath(); },
      brow: () => this.gesture('brow', R(1, 2.2), { side: Math.random() < .5 }), line: () => this.speak(pick('idle'), { mood: Math.random() < .5 ? 'calm' : 'amused' })
    })[a]();
  }

  express(dt, sv) {
    const f = this.f, st = this.state, L = { ...REST, ...LOOK[st] }, near = clamp((sv.s - .85) / (BITE[0] - .85)), still = this.frozen > 0 || st === S.DORMANT || st === S.AWAKENING, t = this.t;
    if (st === S.CONVERSING && this.tone) for (const k in (LOOK[{ amused: S.AMUSED, mocking: S.MOCKING, suspicious: S.SUSPICIOUS, angry: S.ANGRY, predatory: S.PREDATORY }[this.tone]] || {})) if (!k.startsWith('lip')) L[k] = mix(L[k], LOOK[{ amused: S.AMUSED, mocking: S.MOCKING, suspicious: S.SUSPICIOUS, angry: S.ANGRY, predatory: S.PREDATORY }[this.tone]][k], this.thinking ? .15 : .6);
    if (!still && [S.OBSERVING, S.PREDATORY, S.CONVERSING].includes(st)) { L.smileL += near * .9; L.smileR += near * 1.05; L.cheekL += near * .7; L.cheekR += near * .7; L.raise += near * .95; L.jaw += near ** 2 * .35; L.agit += near * .3; L.teeth += near * .4; }
    if (st === S.LUNGING) { const s = this.st; L.jaw = s < .3 ? .1 : Math.max(2.2, clamp(3.1 / Math.max(sv.asp || .5, .35), 3, 6.4)) * (1 - .55 * sm(1.3, 1.42, s) + .55 * sm(1.42, 1.6, s)); if (s < .3) { L.shiftY = 18; L.raise = .1; L.jaw = 0; } }
    if (st === S.RETURNING) { L.jaw = 1.6 * (1 - this.st / 1.4); L.raise = .5; L.agit = .7; }
    if (st === S.ANGRY) { L.jaw = .12; }
    L.vignette = st === S.LUNGING || st === S.RETURNING ? .95 : 0; L.black = this.fade;

    // ---- gaze: aims at the real position of the phone
    const g = st === S.AWAKENING ? null : this.frozen > 0 || st === S.DORMANT ? 0 : 1; if (g !== null) { const k = 1 - Math.exp(-dt * 3); this.gazeL += (g - this.gazeL) * k; this.gazeR += (g - this.gazeR) * k; }
    this.driftT -= dt; this.look -= dt; const dr = this.driftT > 0 && this.look <= 0 && !this.near ? this.drift : this.thinking ? [.55, -.75] : [0, 0], sac = still ? 0 : (Math.sin(t * 1.7) + Math.sin(t * 2.93)) * 1.1;
    const [cx, cy, cz] = sv.cam || [546, 740, 1500], aim = (ex, ey, rx, ry, k) => { let dx = (cx - ex) / cz * 190 + dr[0] * 80 + sac, dy = (cy - ey) / cz * 80 + dr[1] * 26; const n = Math.abs(dx) / 92 + Math.abs(dy) / 40; if (n > 1) { dx /= n; dy /= n; } return [(ex + dx - rx) * k, (ey + dy - ry) * k]; };
    [L.pupLX, L.pupLY] = aim(366, 732, 390, 738, this.gazeL); [L.pupRX, L.pupRY] = aim(768, 742, 716, 760, this.gazeR);
    if (st === S.AWAKENING) { const s = this.st; L.smileR = .75 * sm(5, 6.4, s); L.cheekR = .5 * sm(5.2, 6.4, s); L.raise = .25 * sm(7.6, 9, s); }

    // ---- ease toward the expression
    for (const k in REST) { if (k === 'twitch' || k === 'wake' || k === 'lunge' || k === 'gulp' || k === 'breath' || k === 'chatter') continue;
      let r = RATE[k] || 4.5; if (st === S.LUNGING) r = k.startsWith('pup') ? 13 : k === 'jaw' ? 9 : 10; if (st === S.AWAKENING && k.startsWith('pup')) r = 9; if (this.frozen > 0) r = Math.min(r, 3); f[k] += (L[k] - f[k]) * (1 - Math.exp(-dt * r)); }
    const base = this.base = { ...f, twitch: [0, 0, 0, 0] };
    base.lunge = this.lg; base.gulp = this.gulp; base.breath = still ? 0 : Math.sin(t * 1.15 + Math.sin(t * .31)) * (1 + near); base.swayX = Math.sin(t * 5) * .012 * this.lg; base.swayY = -.02 * this.lg;
    this.wake += ((st === S.DORMANT ? 0 : 1) - this.wake) * (1 - Math.exp(-dt * (st === S.DORMANT ? 9 : 6))); if (this.lg > 0) this.wake = 1; base.wake = this.wake;
    if (sv.shake > .15 && !still) { base.warp = Math.max(base.warp, sv.shake * .5); base.shiftX += (sv.jx || 0) * 10; }
    if (st === S.ANGRY) { base.jaw += .09 * Math.sin(t * 47) * Math.sin(t * 13); base.chatter = Math.sin(t * 61) * 2; }

    // ---- gestures on top
    for (const q of this.g) { if (q.delay > 0) { q.delay -= dt; continue; } q.t += dt; const u = q.t / q.d, e = bump(u), wob = Math.sin(q.t * 21); if (u >= 1) continue;
      switch (q.type) {
        case 'blink': { const c = bump(u, .35, .5); for (const k of ['lidUL', 'lidUR', 'lidLL', 'lidLR']) base[k] = Math.max(base[k], c); break; }
        case 'winkL': case 'winkR': { const c = bump(u, .22, .7), k = q.type[4]; base['lidU' + k] = Math.max(base['lidU' + k], c); base['lidL' + k] = Math.max(base['lidL' + k], c); base['cheek' + k] += c; base['smile' + k] += c * .7; base['brow' + 'Out' + k] -= c * .5; base.tilt += (k === 'L' ? -1 : 1) * c * .03; break; }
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
    this.out = base;
  }
  // 0..1 for the soundscape
  get tension() { const s = this.sv.s || 0; return this.state === S.DORMANT ? 0 : clamp(.15 + clamp((s - .6) / 1.2) * .6 + (this.state === S.ANGRY ? .35 : 0) + (this.state === S.LUNGING ? .4 : 0)); }
  get silent() { return this.frozen > 0 || this.state === S.DORMANT || (this.state === S.AWAKENING && this.st < 2); }
}
