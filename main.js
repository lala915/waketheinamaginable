import { InkTracker, PoseSmoother, ART } from './tracker.js';
import { Renderer, LightMatch } from './renderer.js';
import { loadAssets, REST } from './face.js';
import { Sound, Voice } from './audio.js';
import { Talk, Ears } from './converse.js';
import { Mind, S } from './mind.js';
import { Motion } from './motion.js';

const $ = id => document.getElementById(id), hosted = !!window.claude?.use, LENS = .72;   // phone main cameras: focal length ≈ 0.72 × long side
let assets, renderer, light, sound, voice, talk, ears, mind, motion, run = null, captions = true, downloads = null;
if (hosted) window.claude.use('downloads').then(d => downloads = d).catch(() => { });

let toastT; const toast = (m, ms = 5000) => { $('toast').textContent = m; $('toast').classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => $('toast').classList.remove('on'), ms); };
let capT; const caption = t => { clearTimeout(capT); $('caption').textContent = captions ? t : ''; $('caption').classList.toggle('on', !!t && captions); if (t) capT = setTimeout(() => $('caption').classList.remove('on'), 1800 + t.length * 75); };
const intro = m => $('intro').textContent = m;

// ---------------------------------------------------------------- voice styles
const STYLE = { calm: { f0: 80, growl: .18 }, amused: { f0: 88, growl: .2, f0sd: 22 }, mocking: { f0: 90, growl: .26, f0sd: 24 }, suspicious: { f0: 78, growl: .22, stretch: 1.2 }, predatory: { f0: 74, growl: .34, stretch: 1.3, breath: .32 }, angry: { f0: 64, growl: .6, sub: .85, stretch: 1.06, drop: .78, f0sd: 10 } };
const io = {
  say: (t, o = {}) => voice.utter('say', t, { ...STYLE[o.mood || 'calm'], ...(o.whisper ? { whisperOnly: 1, stretch: 1.35, gain: 1.2 } : {}) }, () => { caption(t); }),
  laugh: o => voice.utter('laugh', '', o), stop: () => { voice.stop(); caption(''); }, mouth: () => voice.mouth(),
  murmur: () => voice.murmur(io.words[Math.random() * io.words.length | 0], .45), breath: () => voice.breath(), teeth: (n, k) => sound.teeth(n, k), scratch: k => sound.scratch(k), crackle: k => sound.crackle(k), lungeSound: () => sound.lunge(),
  buzz: p => { try { navigator.vibrate && navigator.vibrate(p); } catch { } }, reply: (t, s) => talk.reply(t, s), words: []
};
import('./lines.js').then(m => io.words = m.LINES.murmur);

// ---------------------------------------------------------------- the page opens on the camera itself
let cam = null, busy = false;
async function boot() {
  try { assets = await loadAssets(); renderer = new Renderer($('view')); renderer.setAssets(assets); light = new LightMatch(assets.art); }
  catch (e) { console.error(e); return intro(/webgl2|shader|link/.test(e.message) ? 'This browser cannot draw the effect. Try a recent version of Safari or Chrome.' : 'Part of the page did not load. Check your connection and reload.'); }
  if (!navigator.mediaDevices?.getUserMedia) return intro('This browser cannot open the camera here. Open this link in Safari or Chrome.'); arrive();
}
async function arrive() {                                        // live picture first, everything else after
  if (busy || cam || !renderer) return; busy = true; intro('Allow the camera to begin.');
  try { cam = await openCamera(); live(); intro('Tap anywhere, then point at the drawing.'); }
  catch (e) { console.error(e); const n = e?.name; intro(n === 'NotAllowedError' ? 'The camera is blocked. Allow it for this site in your browser settings, then tap here.' : n === 'NotReadableError' ? 'Another app is using the camera. Close it, then tap here.' : 'No camera was found. Open this link on a phone.'); }
  busy = false;
}
function live() { if (!cam || run?.ready) return; requestAnimationFrame(live); const v = cam.video; size(); if (v.readyState >= 2) { renderer.grab(v); renderer.show(); renderer.render(null, REST, { w: v.videoWidth, h: v.videoHeight, focal: 1 }, 0); } }
function senses() {                                               // must run inside the tap
  if (!sound) { sound = new Sound(); voice = new Voice(sound); } sound.wake();
  motion ||= new Motion(); motion.ask();
  if (!talk) { talk = new Talk(); talk.connect(); }
}
$('tap').onclick = async () => {
  if (busy || run) return; senses(); if (!cam) return arrive(); busy = true;
  try { await begin(cam); } catch (e) { console.error(e); run = null; intro('Tracking could not start on this device. Tap to try again.'); } busy = false;
};
async function openCamera() {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } });
  const v = document.createElement('video'); v.playsInline = true; v.muted = true; v.srcObject = stream; await v.play();
  if (!v.videoWidth) await new Promise(r => v.onloadedmetadata = r);
  try { const t = stream.getVideoTracks()[0], c = t.getCapabilities?.(); if (c?.focusMode?.includes('continuous')) await t.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }); } catch { }
  return { video: v, stop: () => stream.getTracks().forEach(t => t.stop()) };
}

// ---------------------------------------------------------------- one session
async function begin(cam) {
  const me = run = { cam, pose: null, conf: 0, live: true, smoother: new PoseSmoother(), lost: 0, step: 60, hist: [], found: false, frames: 0, tracks: 0 };
  mind = new Mind(io); renderer.gain = [1, 1, 1]; renderer.bias = [0, 0, 0];
  try { me.lock = await navigator.wakeLock?.request('screen'); } catch { }
  intro('One moment…'); await setupTracker(me); if (run !== me) return; me.ready = true; track(me);
  $('tap').hidden = true; $('hint').hidden = false; $('hint').textContent = 'Point your camera at the drawing.'; $('bar').hidden = true;
  me.last = performance.now(); me.t0 = me.last; requestAnimationFrame(n => frame(me, n));
}
async function setupTracker(me) {
  const v = me.cam.video, k = 640 / Math.max(v.videoWidth, v.videoHeight), w = Math.round(v.videoWidth * k / 2) * 2; let h = Math.round(v.videoHeight * k / 2) * 2;
  if (w === h) h -= 2;                                         // MindAR turns square input on its side
  me.tracker?.dispose(); me.vw = v.videoWidth; me.vh = v.videoHeight; me.small = document.createElement('canvas'); me.small.width = w; me.small.height = h; me.sx = me.small.getContext('2d', { alpha: false });
  me.view = { w, h, focal: LENS * Math.max(w, h) }; me.tracker = new InkTracker(w, h, me.view.focal); await me.tracker.load('assets/target.json'); me.sx.drawImage(v, 0, 0, w, h); me.tracker.warm(me.small);
}
const nextFrame = v => new Promise(r => v.requestVideoFrameCallback ? (v.requestVideoFrameCallback(r), setTimeout(r, 120)) : requestAnimationFrame(r));
// The tracking loop. While the drawing is held, each camera frame waits for its own pose, so ink and paper never drift apart.
async function track(me) {
  const v = me.cam.video; let bad = 0;
  while (run === me) {
    if (document.hidden || v.readyState < 2) { await new Promise(r => setTimeout(r, 120)); continue; }
    if (v.videoWidth !== me.vw || v.videoHeight !== me.vh) { me.pose = null; await setupTracker(me); continue; }
    const t0 = performance.now(), synced = !!me.pose && me.step < 95; me.live = !synced;
    me.sx.drawImage(v, 0, 0, me.view.w, me.view.h); if (synced) renderer.grab(v);
    let r = null; try { r = await me.tracker.step(me.small); bad = 0; } catch (e) { console.warn('track', e); if (++bad > 8) { toast('Tracking stopped. Press restart to try again.'); return; } }
    if (run !== me) return; if (synced) renderer.show();
    const now = performance.now(); me.step += (now - t0 - me.step) * .1; me.tracks++;
    if (r) { me.pose = me.smoother.push(r.M, me.view.focal); me.conf += (r.confidence - me.conf) * .3; me.lost = 0; me.seenAt = now; if (me.tracks % 9 === 0 && mind.lg === 0) light.update(renderer, me.small, me.pose, me.view); }
    else { me.lost++; me.conf *= .6; const hold = mind.lg > 0 ? 2600 : 260; if (now - (me.seenAt || 0) > hold) { me.pose = null; me.smoother.reset(); } }
    await nextFrame(v);
  }
}
function sense(me, now) {                                        // what the pose means: distance, speed, where the phone is
  const M = me.pose, asp = $('view').clientWidth / $('view').clientHeight, m = motion.read(); if (!M || me.lost > 6 && mind.lg === 0) { me.hist = []; return { on: false, conf: 0, s: me.s || 0, v: me.v = (me.v || 0) * .9, lat: 0, shake: m.shake, jx: m.jx, cam: me.camAt, asp }; }
  const { w, h, focal } = me.view, z = M[2][0] * 546 + M[2][1] * 800 + M[2][3], cover = w / h > asp ? [w / h / asp, 1] : [1, asp / (w / h)];
  const s = Math.max(ART.W * focal / z * 2 / w * cover[0], ART.H * focal / z * 2 / h * cover[1]) / 2 * Math.hypot(M[0][0], M[1][0], M[2][0]);
  const t = [M[0][3], M[1][3], M[2][3]], n = [0, 1, 2].map(j => Math.hypot(M[0][j], M[1][j], M[2][j])), c = [0, 1, 2].map(j => -(M[0][j] * t[0] + M[1][j] * t[1] + M[2][j] * t[2]) / n[j] ** 2);
  me.camAt = [c[0], c[1], Math.max(200, Math.abs(c[2]))]; const p = [(M[0][0] * 546 + M[0][1] * 800 + M[0][3]) / z, (M[1][0] * 546 + M[1][1] * 800 + M[1][3]) / z];
  me.hist.push({ now, l: Math.log(s), p }); while (me.hist.length > 2 && now - me.hist[0].now > 260) me.hist.shift(); const a = me.hist[0], d = Math.max(.05, (now - a.now) / 1000);
  me.v = now - a.now > 120 ? (Math.log(s) - a.l) / d : 0;
  const gap = now - (me.onAt || 0); if (gap > 200 && gap < 2000 && me.s) { me.jump = (Math.log(s) - Math.log(me.s)) / (gap / 1000); me.jumpAt = now; }   // tracking blinked during a fast move
  if (me.jumpAt && now - me.jumpAt < 200) me.v = Math.min(me.v, me.jump); me.s = s; me.onAt = now; const lat = now - a.now > 120 ? Math.hypot(p[0] - a.p[0], p[1] - a.p[1]) / d : 0;
  const vis = motion.seen ? 0 : motion.fromView(p, now);       // no motion sensor: judge shaking by eye
  return { on: true, conf: me.conf, s, v: me.v, lat, shake: Math.max(m.shake, vis), jx: m.jx || (motion.seen ? 0 : motion.vx), cam: me.camAt, asp };
}
function size() { const d = Math.min(window.devicePixelRatio || 1, 2, 1080 / Math.min(innerWidth, innerHeight)); renderer.resize(Math.max(2, innerWidth * d | 0), Math.max(2, innerHeight * d | 0)); }
function frame(me, now) {
  if (run !== me) return; requestAnimationFrame(n => frame(me, n)); const dt = (now - me.last) / 1000; me.last = now; me.frames++; size();
  if (me.live && me.cam.video.readyState >= 2) { renderer.grab(me.cam.video); renderer.show(); }
  const sv = sense(me, now), f = mind.update(dt, sv); renderer.render(me.pose, me.pose ? f : { ...REST }, me.view, now / 1000);
  sound.mood(mind.tension, mind.silent); ears?.hold(mind.busy || !!voice.cur || mind.thinking);
  if (sv.on && !me.found) { me.found = true; $('hint').hidden = true; $('bar').hidden = false; }
  if (!me.found && now - me.t0 > 15000) $('bar').hidden = false;
  if (me.found) { const need = !sv.on && mind.gone > 2.5; if ($('hint').hidden === need) $('hint').hidden = !need; }
}
function end() {
  const me = run; run = null; if (!me) return; stopRec(); ears?.stop(); mind?.hush(); sound?.mood(0, true); me.cam.stop(); me.tracker?.dispose(); try { me.lock?.release(); } catch { }
  $('bar').hidden = $('hint').hidden = $('whisper').hidden = true; caption(''); cam = null; $('tap').hidden = false; intro('The camera is off. Tap to look again.');
}

// ---------------------------------------------------------------- controls
const press = (id, v) => $(id).setAttribute('aria-pressed', v);
const typed = on => { $('whisper').hidden = !on; if (on) $('said').focus(); };
$('exit').onclick = end;
$('again').onclick = () => { mind.hush(); mind.reset(); talk.log = []; if (run?.tracker) run.tracker.pose = null; toast('Started over.', 1500); };
$('snd').onclick = () => { const m = !sound.muted; sound.mute(m); press('snd', !m); };
$('cap').onclick = () => { captions = !captions; press('cap', captions); if (!captions) caption(''); };
$('mic').onclick = () => {
  if (!$('whisper').hidden) return typed(false);
  ears ||= new Ears(t => mind.heard(t), s => { press('mic', s === 'on'); if (s === 'denied') { typed(true); toast(hosted ? 'It cannot hear you here. If you just allowed the microphone, press the button again, or type.' : 'The microphone is blocked. You can type to it instead.'); } });
  if (ears.on) { ears.stop(); toast('It has stopped listening.', 1800); } else if (!ears.able) { typed(true); toast('This browser cannot turn speech into words. You can type to it.'); } else { ears.start(); toast('Speak. It is listening.', 2500); }
};
$('whisper').onsubmit = e => { e.preventDefault(); const t = $('said').value.trim(); if (!t) return; $('said').value = ''; $('said').blur(); mind.heard(t); };

let rec = null, clip = null;
$('rec').onclick = async () => {
  if (clip) return saveClip(); if (rec) return stopRec();
  const type = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find(t => window.MediaRecorder?.isTypeSupported(t)); if (!type || !$('view').captureStream || (hosted && !downloads)) return toast('Recording is not available in this browser. Your phone\'s screen recorder will work.');
  const st = $('view').captureStream(30); sound.rec?.stream.getAudioTracks().forEach(t => st.addTrack(t)); const parts = []; rec = new MediaRecorder(st, { mimeType: type, videoBitsPerSecond: 6e6 });
  rec.ondataavailable = e => e.data.size && parts.push(e.data); rec.onstop = () => { rec = null; press('rec', false); clip = { data: new Blob(parts, { type: type.split(';')[0] }), filename: 'trapped-in-ink.' + (type.includes('mp4') ? 'mp4' : 'webm') }; if (run) { toast('Clip ready. Press the record button to save it.', 7000); $('rec').setAttribute('aria-label', 'Save the clip'); } else clip = null; };
  rec.start(1000); press('rec', true); toast('Recording. Press again to stop.', 2000); setTimeout(stopRec, 60000);
};
function stopRec() { if (rec && rec.state !== 'inactive') rec.stop(); }
async function saveClip() {                                      // runs in the tap, which phones require for saving and sharing
  const c = clip; clip = null; $('rec').setAttribute('aria-label', 'Record a clip');
  try {
    if (hosted) return await downloads.save(c); const file = new File([c.data], c.filename, { type: c.data.type });
    if (navigator.canShare?.({ files: [file] })) return await navigator.share({ files: [file] });
    const a = document.createElement('a'); a.href = URL.createObjectURL(c.data); a.download = c.filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  } catch (e) { if (e?.name !== 'AbortError') toast('The clip was not saved.'); }
}
document.addEventListener('visibilitychange', () => { if (!run) return; if (document.hidden) { mind.hush(); sound.ctx.suspend(); ears?.hold(true); } else { sound.wake(); run.last = performance.now(); run.cam.video?.play().catch(() => { }); navigator.wakeLock?.request('screen').then(l => run && (run.lock = l)).catch(() => { }); } });
$('view').addEventListener('webglcontextlost', e => { e.preventDefault(); end(); intro('The phone ran out of graphics memory. Reload the page to continue.'); });
window.ink = { get run() { return run; }, get mind() { return mind; }, get voice() { return voice; }, get talk() { return talk; }, S };   // for tests
boot();
