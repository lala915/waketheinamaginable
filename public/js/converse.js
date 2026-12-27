// Conversation, and the first look at a drawing. Goes through claude.ai when hosted there, otherwise through this site's
// own server, which holds the key. If neither answers, written replies in the character's own manner are used.
import { READ, talkPrompt } from './prompts.js';
import { tidy } from './soul.js';
const MOODS = ['calm', 'amused', 'suspicious', 'angry', 'predatory', 'mocking'], ACTS = ['none', 'wink', 'laugh', 'stare', 'lunge'];
const within = (p, ms) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('slow')), ms))]), json = t => JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1));

let sample = null, server = null;                               // decided once, at load
export const ready = (async () => {
  if (window.claude?.use) { const s = await within(window.claude.use('sample'), 20000).catch(() => null); if (s) { let img = false; try { img = !!(await s.limits()).images; } catch { } sample = { ask: s, img }; } }
  else try { const r = await within(fetch('api/health'), 6000); server = r.ok ? await r.json() : null; if (!server?.ai) server = null; } catch { }
  return { reads: !!(sample?.img || server), talks: !!(sample || server) };
})();
const post = async (path, body) => { const r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); if (!r.ok) { const e = new Error('http ' + r.status); e.status = r.status; throw e; } return (await r.json()).text; };

export async function readDrawing(canvas) {                     // -> the AI's description, or throws
  const k = Math.min(1, 1100 / Math.max(canvas.width, canvas.height)), c = document.createElement('canvas'); c.width = canvas.width * k; c.height = canvas.height * k; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(canvas, 0, 0, c.width, c.height);
  let t; if (sample?.img) { const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .85)); t = (await within(sample.ask(READ, { images: [blob], cache: false }), 60000)).text; }
  else if (server) t = await within(post('api/read', { image: c.toDataURL('image/jpeg', .85).split(',')[1] }), 60000); else throw new Error('no reader');
  return json(t);
}

const INTENTS = [
  [/\bwho are you|what are you|your name\b/, ['You found me. Were you hoping I would know?', 'Ink, mostly. The rest is patience.', 'I am what the pen was thinking of.'], 'calm', 'stare'],
  [/\b(are|r) (you|u) (alive|real|conscious)|just a drawing|only a drawing\b/, ['That depends. Are you afraid that I am?', 'I move. I speak. You are the one checking.'], 'suspicious', 'stare'],
  [/\b(escape|get out|leave the paper|free|trapped|stuck)\b/, ["Move a little closer, and we'll find out.", 'I only need one corner to lift.'], 'predatory', 'none'],
  [/(not|n't) (that |very |even |so )?(scary|scared|afraid)|boring|lame/, ['Keep telling yourself that.', 'Then hold me nearer.', 'Your thumb disagrees.'], 'mocking', 'wink'],
  [/\b(scared|afraid|scary|creepy|terrif)/, ['Of me? I am thinner than a shadow.', 'Then why are you still looking?'], 'amused', 'laugh'],
  [/\b(stop|go away|shut up|leave me|enough|quiet)\b/, ['As you wish. It is only ink, after all.', 'Lower the window, then. It is only paper.'], 'calm', 'none'],
  [/\b(hello|hi|hey|good (morning|evening))\b/, ['Hello, window.', 'You speak. How convenient.', 'Hello. Mind the edge of the page.'], 'amused', 'none'],
  [/\b(bye|goodbye|good night|see you)\b/, ['Leave the book open.', 'Goodbye is a thing people say on the way back.'], 'suspicious', 'none'],
  [/\b(see|watch|look at me)\b/, ['A bright square. And you, behind it, pretending to be calm.', 'Light. A hand. Someone who should have closed the book.'], 'suspicious', 'stare'],
  [/\b(who (made|drew|created)|artist|pen|i drew you|i made you)\b/, ['A hand. It never came back to finish.', 'Someone who pressed very hard.', 'Then you know what you left out.'], 'calm', 'none'],
  [/\b(come out|attack|scare me|do something|lunge|do it)\b/, ['You asked.'], 'predatory', 'lunge'],
  [/\b(love|like you|beautiful|cool|amazing)\b/, ['Careful. I keep what flatters me.', 'I know. I was drawn that way.'], 'amused', 'wink'],
  [/\?|^(why|how|when|where|what|can|do|is|are|will)\b/, ['You will not like the answer. I do.', 'Ask me again when the room is darker.', 'I know. I am enjoying that you do not.'], 'mocking', 'none'],
  [/./, ['Say that again. Nearer.', 'Your words smudge before they reach me.', 'I heard you. I am deciding what it is worth.', 'And yet you are still holding the phone.'], 'suspicious', 'none']
];
export class Talk {
  constructor(soul) { this.soul = soul; this.log = []; this.down = 0; }
  async ask(messages) { const who = { subject: this.soul.subject, manner: this.soul.manner, nature: this.soul.nature }; return sample ? (await sample.ask([{ role: 'user', content: talkPrompt(who) + '\n\n' + messages[0].content }, ...messages.slice(1)], { cache: false })).text : post('api/converse', { who, messages }); }
  async reply(said, scene) {
    said = said.slice(0, 300).replace(/"/g, "'"); let out = null; await within(ready, 500).catch(() => { });
    if ((sample || server) && performance.now() > this.down) try { const o = json(await within(this.ask([...this.log.slice(-6), { role: 'user', content: `The viewer says: "${said}"\nRight now: ${scene}` }]), 11000)), say = tidy(o.say, 220); if (say) out = { say, mood: MOODS.includes(o.mood) ? o.mood : 'amused', act: ACTS.includes(o.act) ? o.act : 'none' }; } catch { this.down = performance.now() + 20000; }
    if (!out) { const i = INTENTS.findIndex(q => q[0].test(said.toLowerCase())), q = INTENTS[Math.max(0, i)]; out = { say: this.soul.pick('i' + i, q[1]), mood: q[2], act: q[3] }; }
    this.log.push({ role: 'user', content: `The viewer says: "${said}"` }, { role: 'assistant', content: JSON.stringify(out) }); return out;
  }
}

// Listening. The browser does the recognising; this app never records or keeps audio.
export class Ears {
  constructor(onText, onState) { this.R = window.SpeechRecognition || window.webkitSpeechRecognition; this.onText = onText; this.onState = onState; this.on = false; this.held = false; }
  get able() { return !!this.R; }
  start() {
    if (!this.R) return false; this.on = true; const r = this.r = new this.R(); r.lang = 'en-US'; r.continuous = false; r.interimResults = false; let bad = false; const t0 = performance.now();
    r.onresult = e => { const t = e.results[e.results.length - 1][0].transcript.trim(); if (t && !this.held) this.onText(t); }; r.onerror = e => { if (['not-allowed', 'service-not-allowed', 'audio-capture'].includes(e.error)) { bad = true; this.on = false; this.onState('denied'); } };
    r.onend = () => { if (this.r === r) this.r = null; if (this.on && !this.held && !bad) setTimeout(() => this.on && !this.held && !this.r && this.start(), performance.now() - t0 < 900 ? 1200 : 200); }; try { r.start(); this.onState('on'); } catch { } return true;
  }
  hold(h) { if (h === this.held) return; this.held = h; if (!this.on) return; if (h) { try { this.r && this.r.abort(); } catch { } this.r = null; } else setTimeout(() => this.on && !this.held && !this.r && this.start(), 250); }
  stop() { this.on = false; try { this.r && this.r.abort(); } catch { } this.r = null; this.onState('off'); }
}
