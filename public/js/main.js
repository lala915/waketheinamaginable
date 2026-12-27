import { InkTracker, PoseSmoother, learn } from './tracker.js';
import { Renderer, LightMatch, REST } from './renderer.js';
import { makeRig, curves } from './rig.js';
import { makeSoul, measure, tidy } from './soul.js';
import { Sound, Voice } from './audio.js';
import { Talk, Ears, ready, readDrawing } from './converse.js';
import { Mind, S } from './mind.js';
import { PreviewCamera } from './preview.js';
import { Motion } from './motion.js';
import { edit } from './editor.js';
import { refine, seam } from './refine.js';

const $ = id => document.getElementById(id), hosted = !!window.claude?.use, LENS = .72, wait = ms => new Promise(r => setTimeout(r, ms));
let renderer, sound, voice, talk, ears, mind, motion, cam = null, run = null, job = null, able = { reads: false }, keep = false, downloads = null, soul = null;
if (hosted) window.claude.use('downloads').then(d => downloads = d).catch(() => { });

let toastT; const toast = (m, ms = 5000) => { $('toast').textContent = m; $('toast').classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => $('toast').classList.remove('on'), ms); };
let capT; const caption = t => { clearTimeout(capT); $('caption').textContent = t; $('caption').classList.toggle('on', !!t); if (t) capT = setTimeout(() => $('caption').classList.remove('on'), 1800 + t.length * 75); };
const intro = m => $('intro').textContent = m, only = id => { for (const s of ['aim', 'reading', 'edit']) $(s).hidden = s !== id; };

// ---------------------------------------------------------------- its voice, coloured by mood
const MOOD = { calm: {}, amused: { f0: 1.08, f0sd: 1.3 }, mocking: { f0: 1.12, growl: 1.2, f0sd: 1.4 }, suspicious: { f0: .96, stretch: 1.06 }, predatory: { f0: .92, growl: 1.4, stretch: 1.12, breath: 1.6 }, angry: { f0: .82, growl: 1.9, sub: 1.5, stretch: .94, drop: .93, f0sd: .7 } };
const io = {
  say: (t, o = {}) => { const b = { f0: 82, f0sd: 15, growl: .2, sub: .5, breath: .16, stretch: 1.12, drop: .84, ...soul.voice }, m = MOOD[o.mood] || {}, v = { ...b }; for (const k in m) v[k] *= m[k]; v.growl = Math.min(.7, v.growl); if (o.whisper || (!run?.rig.face && !o.answer && !o.first)) Object.assign(v, { whisperOnly: 1, stretch: v.stretch * 1.1, gain: 1.4 }); return voice.utter('say', t, v, () => caption(t)); },
  laugh: o => voice.utter('laugh', '', o), stop: () => { voice.stop(); caption(''); }, mouth: () => voice.mouth(), murmur: () => voice.murmur(soul.pick('murmur'), .55), breath: g => voice.breath(g), teeth: (n, k) => sound.teeth(n, k), scratch: k => sound.scratch(k), crackle: k => sound.crackle(k), lungeSound: () => sound.lunge(),
  buzz: p => { try { navigator.vibrate?.(p); } catch { } }, reply: (t, s) => talk.reply(t, s)
};

// ---------------------------------------------------------------- start screen
function boot() {
  try { renderer = new Renderer($('view')); $('go').textContent = 'Start camera'; $('go').disabled = false; $('preview').hidden = false; if (!navigator.mediaDevices?.getUserMedia) { $('go').hidden = true; intro('This browser cannot open the camera here. Open this page in Safari or Chrome on your phone.'); } }
  catch (e) { console.error(e); $('go').hidden = true; intro('This browser cannot draw the effect. Try a recent version of Safari or Chrome.'); }
  ready.then(a => { able = a; $('private').hidden = !a.reads; terms(); });
}
const terms = () => { const ai = able.reads && !keep; $('fine').textContent = ai ? 'Dark horror with sudden scares. One photo of the drawing goes to an AI that finds its features. This app does not keep it.' : 'Dark horror with sudden scares. The photo stays on your phone, and you show it where the eyes are.'; $('private').textContent = keep ? 'Let the AI find the features' : 'Keep the photo on my phone instead'; $('private').setAttribute('aria-pressed', keep); };
$('private').onclick = () => { keep = !keep; terms(); };
function senses() { if (!sound) { sound = new Sound(); voice = new Voice(sound); } sound.wake(); motion ||= new Motion(); motion.ask(); }   // must run inside the tap
const away = () => { $('start').classList.add('gone'); setTimeout(() => $('start').classList.contains('gone') && ($('start').hidden = true), 700); };
function home(m) { $('start').hidden = false; requestAnimationFrame(() => $('start').classList.remove('gone')); if (m) intro(m); }

$('go').onclick = async () => {
  if (cam) return; senses(); $('go').disabled = true;
  try { cam = await openCamera(); away(); aim(); } catch (e) {
    console.error(e); const n = e?.name; intro(n === 'NotAllowedError' ? (hosted ? 'The camera is blocked. If you just allowed it, press Start camera again. In the Claude app, open this page in Safari or Chrome instead.' : 'The camera is blocked. Allow it for this site in your browser settings, then try again.') : n === 'NotReadableError' ? 'Another app is using the camera. Close it and try again.' : 'No camera was found. You can still meet the drawing below.'); }
  $('go').disabled = false;
};
$('preview').onclick = async () => {
  if (run) return; senses(); $('preview').disabled = true;
  try { const [img, read] = await Promise.all([fetch('assets/sample.jpg').then(r => r.blob()).then(b => createImageBitmap(b)), fetch('assets/sample.json').then(r => r.json())]), c = document.createElement('canvas'); c.width = img.width; c.height = img.height; c.getContext('2d').drawImage(img, 0, 0); away(); begin(c, read, null); } catch (e) { console.error(e); intro('That drawing did not load. Check your connection and try again.'); }
  $('preview').disabled = false;
};
async function openCamera() {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } }), v = document.createElement('video'); v.playsInline = true; v.muted = true; v.srcObject = stream; await v.play(); if (!v.videoWidth) await new Promise(r => v.onloadedmetadata = r);
  try { const t = stream.getVideoTracks()[0], c = t.getCapabilities?.(); if (c?.focusMode?.includes('continuous')) await t.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }); } catch { } return { video: v, stop: () => stream.getTracks().forEach(t => t.stop()) };
}

// ---------------------------------------------------------------- framing and reading a drawing
const size = () => { const d = Math.min(devicePixelRatio || 1, 2, 1080 / Math.min(innerWidth, innerHeight)); renderer.resize(Math.max(2, innerWidth * d | 0), Math.max(2, innerHeight * d | 0)); };
function aim() { closeRun(); only('aim'); caption(''); $('bar').hidden = $('hint').hidden = $('whisper').hidden = true; const me = job = {}; const tick = () => { if (job !== me || $('aim').hidden || !cam) return; requestAnimationFrame(tick); size(); const v = cam.video; if (v.readyState >= 2) { renderer.grab(v); renderer.show(); renderer.render(null, REST, { w: v.videoWidth, h: v.videoHeight, focal: 1 }, performance.now() / 1000); } }; tick(); }
$('turn').onclick = () => { const wide = $('frame').style.getPropertyValue('--a') === '1.39'; $('frame').style.setProperty('--a', wide ? '.72' : '1.39'); };
async function capture() {                                       // the sharpest of a few frames, cut to the frame
  const v = cam.video, b = $('frame').getBoundingClientRect(), k = Math.max(innerWidth / v.videoWidth, innerHeight / v.videoHeight), ox = (innerWidth - v.videoWidth * k) / 2, oy = (innerHeight - v.videoHeight * k) / 2, x = Math.max(0, (b.left - ox) / k), y = Math.max(0, (b.top - oy) / k), w = Math.min(v.videoWidth - x, b.width / k), h = Math.min(v.videoHeight - y, b.height / k); let best = null, top = -1;
  for (let i = 0; i < 5; i++) { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); c.getContext('2d').drawImage(v, x, y, w, h, 0, 0, c.width, c.height); const q = sharp(c); if (q > top) { top = q; best = c; } await wait(90); } best.sharp = top; return best;
}
function sharp(c) { const n = 160, s = document.createElement('canvas'); s.width = s.height = n; const x = s.getContext('2d', { willReadFrequently: true }); x.drawImage(c, c.width / 2 - n, c.height / 2 - n, n * 2, n * 2, 0, 0, n, n); const d = x.getImageData(0, 0, n, n).data; let e = 0; for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const q = (j * n + i) * 4 + 1; e += Math.abs(4 * d[q] - d[q - 4] - d[q + 4] - d[q - n * 4] - d[q + n * 4]); } return e / (n * n); }
$('wake').onclick = async () => {
  if ($('wake').disabled) return; senses(); $('wake').disabled = true; const me = {};
  try {
    const pic = await capture(); if (!cam) return; job = me; able = await Promise.race([ready, wait(6000).then(() => able)]); if (job !== me) return; only('reading'); const st = $('still'); st.width = pic.width; st.height = pic.height; st.getContext('2d').drawImage(pic, 0, 0);
    const ai = able.reads && !keep; let done = 0, got = ai ? 0 : 1; const show = () => { if (job === me) $('meter').style.width = (done * (ai ? 55 : 100) + (ai ? got * 45 : 0)) + '%'; }; $('stage-text').textContent = 'It is noticing you…'; show();
    const learning = learn(pic, p => { done = p; show(); }).catch(e => { console.error('learn', e); return null; });
    const reading = ai ? readDrawing(pic).then(r => { got = 1; show(); if (job === me && done < 1) $('stage-text').textContent = 'It is learning to hold still…'; return r; }, e => { console.warn('read', e); got = 1; return { failed: e.status === 429 ? 'limit' : 'error' }; }) : Promise.resolve(null);
    let read = await reading; if (job !== me) return;
    if (read && read.ok === false) { toast(tidy(read.why, 120) || 'That does not look like a drawing. Try another one.', 7000); return aim(); }
    if (read && !read.failed) read = refine(read, pic);
    if (!read || read.failed) { if (read) toast(read.failed === 'limit' ? 'The AI has read enough drawings for today. Show it the features yourself.' : 'The AI could not read this one. Show it the features yourself.', 5000); only('edit'); read = await edit(pic, null); if (job !== me) return; if (!read) return aim(); only('reading'); $('stage-text').textContent = 'It is learning to hold still…'; }
    const target = await learning; if (job !== me) return; begin(pic, read, target);
  } catch (e) { console.error(e); if (job === me) { toast('Something went wrong with that scan. Try again.'); aim(); } } finally { $('wake').disabled = false; }
};
$('stop').onclick = () => aim(); $('leave').onclick = () => quit();

// ---------------------------------------------------------------- alive
async function begin(pic, read, target, old) {
  const rig = makeRig(read, pic.width, pic.height), art = document.createElement('canvas'); art.width = rig.W; art.height = rig.H; const ax = art.getContext('2d'); ax.imageSmoothingQuality = 'high'; ax.drawImage(pic, 0, 0, rig.W, rig.H);
  if (rig.mouth?.drawn) { const c = curves(rig).data; rig.seam = seam(art, rig.mouth, c.subarray(256, 320), c.subarray(320, 384)); }
  const light = new LightMatch(art, rig.W, rig.H); soul = old || makeSoul(read, measure(art, light.stats.dark), rig); renderer.setDrawing(art, rig, soul); renderer.gain = [1, 1, 1]; renderer.bias = [0, 0, 0]; renderer.dark = light.dark; renderer.pale = light.pale;
  const weak = !!cam && (!target || target.track < 9 || target.match < 40), screen = !cam || weak;
  const me = run = { cam: screen ? new PreviewCamera(art, rig.W, rig.H, $('view')) : cam, screen, pic, read, target, rig, light, pose: null, conf: 0, live: true, smoother: new PoseSmoother(rig.W, rig.H), lost: 0, step: 60, hist: [], frames: 0, tracks: 0 };
  talk = new Talk(soul); mind = new Mind(io, soul, rig); navigator.wakeLock?.request('screen').then(l => me.lock = l).catch(() => { });
  if (!screen) { await setupTracker(me); if (run !== me) return me.tracker?.dispose(); track(me); } job = null; only(null); $('bar').hidden = false; $('again').hidden = !cam; $('hint').hidden = !screen;
  if (screen) { $('hint').textContent = weak ? 'This drawing is too faint to follow, so it wakes on screen. Drag and pinch to move.' : 'Drag to look around. Pinch or scroll to move closer.'; setTimeout(() => run === me && ($('hint').hidden = true), 6500); }
  me.last = me.t0 = performance.now(); requestAnimationFrame(n => frame(me, n));
}
async function setupTracker(me) {
  const v = me.cam.video, k = 640 / Math.max(v.videoWidth, v.videoHeight), w = Math.round(v.videoWidth * k / 2) * 2; let h = Math.round(v.videoHeight * k / 2) * 2; if (w === h) h -= 2;   // MindAR turns square input on its side
  me.tracker?.dispose(); me.vw = v.videoWidth; me.vh = v.videoHeight; me.small = document.createElement('canvas'); me.small.width = w; me.small.height = h; me.sx = me.small.getContext('2d', { alpha: false }); me.view = { w, h, focal: LENS * Math.max(w, h) }; me.tracker = new InkTracker(w, h, me.view.focal); me.tracker.load(me.target, me.rig.W); me.sx.drawImage(v, 0, 0, w, h); me.tracker.warm(me.small);
}
const nextFrame = v => new Promise(r => v.requestVideoFrameCallback ? (v.requestVideoFrameCallback(r), setTimeout(r, 120)) : requestAnimationFrame(r));
async function track(me) {                                       // each camera frame waits for its own pose, so ink and paper never drift apart
  const v = me.cam.video; let bad = 0;
  while (run === me) {
    if (document.hidden || me.paused || v.readyState < 2) { await wait(120); continue; } if (v.videoWidth !== me.vw || v.videoHeight !== me.vh) { me.pose = null; await setupTracker(me); continue; }
    const t0 = performance.now(), synced = !!me.pose && me.step < 95; me.live = !synced; me.sx.drawImage(v, 0, 0, me.view.w, me.view.h); if (synced) renderer.grab(v);
    let r = null; try { r = await me.tracker.step(me.small); bad = 0; } catch (e) { console.warn('track', e); if (++bad > 8) { toast('Tracking stopped. Scan the drawing again.'); return; } } if (run !== me) return; if (synced) renderer.show();
    const now = performance.now(); me.step += (now - t0 - me.step) * .1; me.tracks++;
    if (r) { me.pose = me.smoother.push(r.M, me.view.focal); me.conf += (r.confidence - me.conf) * .3; me.lost = 0; me.seenAt = now; if (me.tracks % 9 === 0 && calm()) me.light.update(renderer, me.small, me.pose, me.view); } else { me.lost++; me.conf *= .6; if (now - (me.seenAt || 0) > (calm() ? (mind.near ? 520 : 260) : 3600)) { me.pose = null; me.smoother.reset(); } } await nextFrame(v);
  }
}
const calm = () => mind.lg === 0 && mind.fl === 0;
function sense(me, now) {                                        // what the pose means: distance, speed, where the phone is
  const M = me.pose, asp = innerWidth / innerHeight, m = motion.read(), { W, H } = me.rig; if (!M || now - (me.seenAt || 0) > 150 && !me.screen && me.lost > 0 && calm()) { me.hist = []; return { on: false, conf: 0, s: me.s || 0, v: me.v = (me.v || 0) * .9, lat: 0, shake: m.shake, jx: m.jx, cam: me.camAt, asp }; }
  const { w, h, focal } = me.view, z = M[2][0] * W / 2 + M[2][1] * H / 2 + M[2][3], cover = w / h > asp ? [w / h / asp, 1] : [1, asp / (w / h)], s = Math.max(W * focal / z * 2 / w * cover[0], H * focal / z * 2 / h * cover[1]) / 2 * Math.hypot(M[0][0], M[1][0], M[2][0]);
  const t = [M[0][3], M[1][3], M[2][3]], n = [0, 1, 2].map(j => Math.hypot(M[0][j], M[1][j], M[2][j])), c = [0, 1, 2].map(j => -(M[0][j] * t[0] + M[1][j] * t[1] + M[2][j] * t[2]) / n[j] ** 2); me.camAt = [c[0], c[1], Math.max(200, Math.abs(c[2]))];
  const p = [(M[0][0] * W / 2 + M[0][1] * H / 2 + M[0][3]) / z, (M[1][0] * W / 2 + M[1][1] * H / 2 + M[1][3]) / z]; me.hist.push({ now, l: Math.log(s), p }); while (me.hist.length > 2 && now - me.hist[0].now > 260) me.hist.shift(); const a = me.hist[0], d = Math.max(.05, (now - a.now) / 1000), far = now - a.now > 120; me.v = far ? (Math.log(s) - a.l) / d : 0;
  const gap = now - (me.onAt || 0); if (gap > 200 && gap < 2000 && me.s) { me.jump = (Math.log(s) - Math.log(me.s)) / (gap / 1000); me.jumpAt = now; } if (me.jumpAt && now - me.jumpAt < 200) me.v = Math.min(me.v, me.jump); me.s = s; me.onAt = now;
  const vis = motion.seen ? 0 : motion.fromView(p, now); return { on: true, conf: me.screen ? 1 : me.conf, s, v: me.v, lat: far ? Math.hypot(p[0] - a.p[0], p[1] - a.p[1]) / d : 0, shake: Math.max(m.shake, vis), jx: m.jx || (motion.seen ? 0 : motion.vx), cam: me.camAt, asp, bite: me.target && me.target.track < 18 ? 1.5 : 1.8 };
}
function frame(me, now) {
  if (run !== me) return; requestAnimationFrame(n => frame(me, n)); if (me.paused) { me.last = now; return; } const dt = (now - me.last) / 1000; me.last = now; me.frames++; size();
  if (me.screen) { const c = me.cam; c.tick(dt); renderer.grab(c.canvas); renderer.show(); me.view = c.view; me.pose = c.pose(); if (me.frames % 20 === 1 && calm()) me.light.update(renderer, c.canvas, me.pose, me.view, 1); } else if (me.live && me.cam.video.readyState >= 2) { renderer.grab(me.cam.video); renderer.show(); }
  const sv = sense(me, now), f = mind.update(dt, sv); renderer.render(me.pose, me.pose ? f : { ...REST, flood: f.flood, stare: f.stare }, me.view, now / 1000); sound.mood(mind.tension, mind.silent); ears?.hold(mind.busy || !!voice.cur || mind.thinking);
  if (!me.screen) { const need = !sv.on && now - me.t0 > 1500 && (mind.gone > 2.5); if ($('hint').hidden === need) { $('hint').textContent = 'Point your camera at the drawing.'; $('hint').hidden = !need; } }
}
function closeRun() { const me = run; run = null; if (!me) return; stopRec(); ears?.stop(); mind?.hush(); sound?.mood(0, true); if (me.screen) me.cam.stop(); me.tracker?.dispose(); try { me.lock?.release(); } catch { } }
function quit() { job = null; closeRun(); only(null); cam?.stop(); cam = null; caption(''); $('bar').hidden = $('hint').hidden = $('whisper').hidden = true; home('It is only a drawing. Bring another when you are ready.'); }

// ---------------------------------------------------------------- controls
const press = (id, v) => $(id).setAttribute('aria-pressed', v), typed = on => { $('whisper').hidden = !on; if (on) $('said').focus(); };
$('exit').onclick = quit; $('again').onclick = () => aim();
$('fix').onclick = async () => { const me = run; if (!me) return; stopRec(); mind.hush(); me.paused = true; sound.mood(0, true); $('bar').hidden = true; only('edit'); const r = await edit(me.pic, { kind: 'face', eyes: [], mouth: null, parts: [], ...me.read }); if (run !== me) return; only(null); $('bar').hidden = false; me.paused = false; if (!r) return; const same = r.kind === me.read.kind ? soul : null; closeRun(); begin(me.pic, { ...me.read, ...r }, me.target, same); };
$('snd').onclick = () => { const m = !sound.muted; sound.mute(m); press('snd', !m); };
$('mic').onclick = () => {
  if (!$('whisper').hidden) return typed(false); ears ||= new Ears(t => mind.heard(t), s => { press('mic', s === 'on'); if (s === 'denied') { typed(true); toast(hosted ? 'It cannot hear you here. If you just allowed the microphone, press the button again, or type.' : 'The microphone is blocked. You can type to it instead.'); } });
  if (ears.on) { ears.stop(); toast('It has stopped listening.', 1800); } else if (!ears.able) { typed(true); toast('This browser cannot turn speech into words. You can type to it.'); } else { ears.start(); toast('Speak. It is listening.', 2500); }
};
$('whisper').onsubmit = e => { e.preventDefault(); const t = $('said').value.trim(); if (!t) return; $('said').value = ''; $('said').blur(); mind.heard(t); };
let rec = null, clip = null;
$('rec').onclick = () => {
  if (clip) return saveClip(); if (rec) return stopRec(); const type = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find(t => window.MediaRecorder?.isTypeSupported(t)); if (!type || !$('view').captureStream || (hosted && !downloads)) return toast('Recording is not available in this browser. Your phone\'s screen recorder will work.');
  const st = $('view').captureStream(30); sound.rec?.stream.getAudioTracks().forEach(t => st.addTrack(t)); const parts = []; rec = new MediaRecorder(st, { mimeType: type, videoBitsPerSecond: 6e6 }); rec.ondataavailable = e => e.data.size && parts.push(e.data);
  rec.onstop = () => { rec = null; press('rec', false); clip = { data: new Blob(parts, { type: type.split(';')[0] }), filename: 'wake-the-ink.' + (type.includes('mp4') ? 'mp4' : 'webm') }; if (run) { toast('Clip ready. Press the round button to save or share it.', 8000); $('rec').setAttribute('aria-label', 'Save the clip'); } else clip = null; }; rec.start(1000); press('rec', true); toast('Recording. Press again to stop.', 2000); setTimeout(stopRec, 60000);
};
function stopRec() { if (rec && rec.state !== 'inactive') rec.stop(); }
async function saveClip() {                                      // inside the tap, which phones require
  const c = clip; clip = null; $('rec').setAttribute('aria-label', 'Record a clip');
  try { if (hosted) return await downloads.save(c); const file = new File([c.data], c.filename, { type: c.data.type }); if (navigator.canShare?.({ files: [file] })) return await navigator.share({ files: [file] }); const a = document.createElement('a'); a.href = URL.createObjectURL(c.data); a.download = c.filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); } catch (e) { if (e?.name !== 'AbortError') toast('The clip was not saved.'); }
}
document.addEventListener('visibilitychange', () => { if (!sound) return; if (document.hidden) { mind?.hush(); sound.ctx.suspend(); ears?.hold(true); } else { sound.wake(); if (run) run.last = performance.now(); cam?.video.play().catch(() => { }); } });
$('view').addEventListener('webglcontextlost', e => { e.preventDefault(); quit(); $('go').hidden = $('preview').hidden = true; intro('The phone ran out of graphics memory. Reload the page to continue.'); });
window.ink = { get run() { return run; }, get mind() { return mind; }, get soul() { return soul; }, get voice() { return voice; }, S };   // for tests
boot();
