// The live mind. Tries, in order: Claude through the hosting page, then this app's own server
// (which holds the API key), then the written answers. No key is ever in the browser.
import { SOUL } from './persona.js';
import { INTENTS, pick, addLines } from './lines.js';

const WHO = { subject: 'a gaunt, grinning, crowned face in black ink', manner: 'deep, sarcastic, patient; believes it lives inside the paper and the phone is a window', nature: 'predator' };
const MOODS = ['calm', 'amused', 'suspicious', 'angry', 'predatory', 'mocking'], ACTS = ['none', 'wink', 'laugh', 'stare', 'lunge'];
const within = (p, ms) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('slow')), ms))]);
const json = t => { const a = t.indexOf('{'), b = t.lastIndexOf('}'); return JSON.parse(t.slice(a, b + 1)); };
const clean = s => String(s).replace(/\*[^*]*\*/g, '').replace(/[^\p{L}\p{N}\s.,!?'’\-:;]/gu, '').replace(/’/g, "'").replace(/\s+/g, ' ').replace(/ ([,.!?;:])/g, '$1').trim().slice(0, 220);

export class Talk {
  constructor() { this.log = []; this.ask = null; this.down = 0; }
  async connect() {
    if (window.claude?.use) window.claude.use('sample').then(s => { if (s) this.ask = async m => (await s([{ role: 'user', content: SOUL + '\n\n' + m[0].content }, ...m.slice(1)], { cache: false })).text; this.warm(); }).catch(() => { });
    else if (location.protocol.startsWith('http')) try { const r = await fetch('/api/health'); if (r.ok && (await r.json()).ai) { this.ask = async m => { const r = await fetch('/api/converse', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ who: WHO, messages: m }) }); if (!r.ok) throw new Error(r.status); return (await r.json()).text; }; } } catch { }
  }
  // fresh lines for this visit, so two visits do not sound the same
  async warm() {
    if (!this.ask || this.warmed) return; this.warmed = true;
    try {
      const o = json(await this.ask([{ role: 'user', content: 'Write new lines for this encounter, each under 12 words. Reply with JSON only: {"wake":[2 first words on noticing someone],"invite":[3 luring them nearer],"retreat":[3 irritated that they pulled away],"shake":[3 amused that the phone is shaking],"after":[3 mocking, after lunging at them],"idle":[4 unprompted remarks]}' }]));
      for (const k of ['wake', 'invite', 'retreat', 'shake', 'after', 'idle']) if (Array.isArray(o[k])) addLines(k, o[k].map(clean).filter(s => s && s.length < 110));
    } catch { }
  }
  async reply(said, scene) {
    said = said.slice(0, 300); let out = null;
    if (this.ask && performance.now() > this.down) try {
      const turns = [...this.log.slice(-8), { role: 'user', content: `The viewer says: "${said.replace(/"/g, "'")}"\nRight now: ${scene}\nReply with JSON only: {"say":"your words","mood":"${MOODS.join('|')}","act":"${ACTS.join('|')}"}. Use lunge only if they dare you.` }];
      const o = json(await within(this.ask(turns), 11000)); if (clean(o.say)) out = { say: clean(o.say), mood: MOODS.includes(o.mood) ? o.mood : 'amused', act: ACTS.includes(o.act) ? o.act : 'none', live: true };
    } catch (e) { if (e && e.code === 'not_granted') this.ask = null; else this.down = performance.now() + 20000; }
    out ||= this.written(said);
    this.log.push({ role: 'user', content: `The viewer says: "${said.replace(/"/g, "'")}"` }, { role: 'assistant', content: JSON.stringify({ say: out.say, mood: out.mood, act: out.act }) });
    return out;
  }
  written(said) { const s = said.toLowerCase().replace(/’/g, "'"); for (const [i, [re, list, mood, act]] of INTENTS.entries()) if (re.test(s)) return { say: pick('i' + i, list), mood, act }; return { say: pick('lost'), mood: 'suspicious', act: 'none' }; }
}

// Listening. The browser does the recognising; this app never records or keeps audio.
export class Ears {
  constructor(onText, onState) { this.R = window.SpeechRecognition || window.webkitSpeechRecognition; this.onText = onText; this.onState = onState; this.on = false; this.held = false; }
  get able() { return !!this.R; }
  start() {
    if (!this.R) return false; this.on = true; const r = this.r = new this.R(); r.lang = 'en-US'; r.continuous = false; r.interimResults = false; r.maxAlternatives = 1; let bad = false; const t0 = performance.now();
    r.onresult = e => { const t = e.results[e.results.length - 1][0].transcript.trim(); if (t && !this.held) this.onText(t); };
    r.onerror = e => { if (['not-allowed', 'service-not-allowed', 'audio-capture'].includes(e.error)) { bad = true; this.on = false; this.onState('denied'); } };
    r.onend = () => { if (this.r === r) this.r = null; if (this.on && !this.held && !bad) setTimeout(() => this.on && !this.held && !this.r && this.start(), performance.now() - t0 < 900 ? 1200 : 200); };
    try { r.start(); this.onState('on'); } catch { } return true;
  }
  hold(h) { if (h === this.held) return; this.held = h; if (!this.on) return; if (h) { try { this.r && this.r.abort(); } catch { } this.r = null; } else setTimeout(() => this.on && !this.held && !this.r && this.start(), 250); }
  stop() { this.on = false; try { this.r && this.r.abort(); } catch { } this.r = null; this.onState('off'); }
}
