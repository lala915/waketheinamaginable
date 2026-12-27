// Stands in for the camera: the drawing on a dark desk, moved by touch, mouse or keys.

export class PreviewCamera {
  constructor(art, W, H, el) {
    this.W = W; this.H = H;
    this.art = art; this.el = el; this.canvas = document.createElement('canvas'); this.x = 0; this.y = 0; this.z = this.tz = 0; this.tx = this.ty = 0; this.t = 0; this.p = new Map(); this.fit(); this.tz = this.z = Math.log(.8);
    const on = (t, f, o) => { el.addEventListener(t, f, o); (this.off ||= []).push(() => el.removeEventListener(t, f)); };
    on('pointerdown', e => { el.setPointerCapture(e.pointerId); this.p.set(e.pointerId, [e.clientX, e.clientY]); });
    on('pointermove', e => { const q = this.p.get(e.pointerId); if (!q) return; const d0 = this.gap(); this.tx += (e.clientX - q[0]) / innerWidth / this.p.size; this.ty += (e.clientY - q[1]) / innerWidth / this.p.size; q[0] = e.clientX; q[1] = e.clientY; const d1 = this.gap(); if (d0 && d1) this.zoom(Math.log(d1 / d0)); });
    for (const k of ['pointerup', 'pointercancel']) on(k, e => this.p.delete(e.pointerId));
    on('wheel', e => { e.preventDefault(); this.zoom(-e.deltaY * .0016); }, { passive: false });
    this.key = e => { if (e.target.closest?.('input')) return; const k = { ArrowUp: .12, ArrowDown: -.12 }[e.key]; if (k) this.zoom(k); if (e.key === 'ArrowLeft') this.tx -= .06; if (e.key === 'ArrowRight') this.tx += .06; }; addEventListener('keydown', this.key);
  }
  gap() { if (this.p.size < 2) return 0; const [a, b] = [...this.p.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); }
  zoom(d) { this.tz = Math.max(-1.2, Math.min(.85, this.tz + d)); }
  fit() { const a = innerWidth / innerHeight, w = a < 1 ? 720 : Math.min(1280, 720 * a), h = w / a; if (Math.abs((this.canvas.width || 1) - w) > 2 || Math.abs((this.canvas.height || 1) - h) > 2) { this.canvas.width = Math.round(w); this.canvas.height = Math.round(h); } this.view = { w: this.canvas.width, h: this.canvas.height, focal: .72 * Math.max(w, h) }; }
  tick(dt) {
    this.fit(); this.t += dt; const k = 1 - Math.exp(-Math.min(dt, .1) * 14); this.tx = Math.max(-.7, Math.min(.7, this.tx)); this.ty = Math.max(-.9, Math.min(.9, this.ty)); this.x += (this.tx - this.x) * k; this.y += (this.ty - this.y) * k; this.z += (this.tz - this.z) * k;
    const { w, h } = this.view, c = this.canvas.getContext('2d', { alpha: false }), fill = Math.min(w / this.W, h / this.H); this.s = fill * Math.exp(this.z); this.a = Math.sin(this.t * .31) * .006 + .01; const sw = this.sway = [Math.sin(this.t * .53) * 5 + Math.sin(this.t * 1.31) * 2, Math.sin(this.t * .43) * 5];
    this.cx = w / 2 + this.x * w + sw[0]; this.cy = h / 2 + this.y * w + sw[1]; const g = c.createRadialGradient(w / 2, h * .4, 0, w / 2, h / 2, h * .8); g.addColorStop(0, '#4b3a2d'); g.addColorStop(1, '#17110d'); c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = g; c.fillRect(0, 0, w, h);
    const co = Math.cos(this.a) * this.s, si = Math.sin(this.a) * this.s; c.setTransform(co, si, -si, co, this.cx, this.cy); c.shadowColor = '#000c'; c.shadowBlur = 40; c.shadowOffsetY = 14; c.fillStyle = '#cbb'; c.fillRect(-this.W / 2, -this.H / 2, this.W, this.H); c.shadowColor = 'transparent'; c.drawImage(this.art, -this.W / 2, -this.H / 2); c.fillStyle = '#1a0f0830'; c.fillRect(-this.W / 2, -this.H / 2, this.W, this.H);
  }
  pose() { const { w, h, focal } = this.view, Z = focal / this.s, c = Math.cos(this.a), s = Math.sin(this.a), X = (this.cx - w / 2) / this.s, Y = (this.cy - h / 2) / this.s; return [[c, -s, 0, X - c * this.W / 2 + s * this.H / 2], [s, c, 0, Y - s * this.W / 2 - c * this.H / 2], [0, 0, 1, Z]]; }
  stop() { this.off.forEach(f => f()); removeEventListener('keydown', this.key); }
}
