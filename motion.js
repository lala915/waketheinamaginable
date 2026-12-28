// Shaking and sudden tilts, from the motion sensor or, without one, from how the drawing jumps about.
export class Motion {
  constructor() { this.seen = false; this.level = 0; this.jx = 0; this.vx = 0; this.rev = []; this.sign = 0; this.vr = []; this.vs = 0; this.lt = 0; }
  ask() {
    if (this.on) return; this.on = true; const listen = () => addEventListener('devicemotion', e => this.feel(e));
    const D = window.DeviceMotionEvent; if (!D) return; if (typeof D.requestPermission === 'function') D.requestPermission().then(r => r === 'granted' && listen()).catch(() => { }); else listen();
    window.claude?.use?.('permissions').then(p => p?.request?.(['motion'])).catch(() => { });
  }
  feel(e) {
    const a = e.acceleration, r = e.rotationRate, now = performance.now(); if (!a || a.x == null) return; this.seen = true;
    const x = Math.abs(a.x) > Math.abs(a.y) ? a.x : a.y, m = Math.hypot(a.x, a.y, a.z); this.jx = this.jx * .8 + Math.max(-1, Math.min(1, a.x / 12)) * .2;
    if (Math.abs(x) > 4.5 && Math.sign(x) !== this.sign) { this.sign = Math.sign(x); this.rev.push(now); } this.rev = this.rev.filter(t => now - t < 900);
    const spin = r ? Math.hypot(r.alpha || 0, r.beta || 0, r.gamma || 0) : 0, want = this.rev.length >= 3 ? Math.min(1, m / 9 + .3) : spin > 260 ? .7 : 0; this.level = Math.max(this.level * .94, want);
  }
  fromView(p, now) {
    if (this.lp) { const dt = Math.max(.01, (now - this.lt) / 1000); this.vx = this.vx * .5 + (p[0] - this.lp[0]) / dt * .5; if (Math.abs(this.vx) > .55 && Math.sign(this.vx) !== this.vs) { this.vs = Math.sign(this.vx); this.vr.push(now); } } this.lp = p; this.lt = now; this.vr = this.vr.filter(t => now - t < 1000);
    return this.vl = Math.max((this.vl || 0) * .95, this.vr.length >= 3 ? .8 : 0);
  }
  read() { this.level *= .985; return { shake: this.level, jx: this.jx }; }
}
