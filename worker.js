// Cloudflare Worker: the only place that knows the AI key. Everything else is plain files in /public.
import { READ, talkPrompt } from './public/js/prompts.js';

// Spending guard: one counter for the whole site, reset daily (UTC). Change the numbers in wrangler.jsonc.
export class Meter {
  constructor(state) { this.state = state; }
  async fetch(req) {
    const { kind, who, caps } = await req.json(), day = new Date().toISOString().slice(0, 10); let d = await this.state.storage.get('d'); if (!d || d.day !== day) d = { day, read: 0, talk: 0, by: {} };
    const mine = d.by[who] ||= [0, 0], i = kind === 'read' ? 0 : 1; if (d[kind] >= caps.all || mine[i] >= caps.each) return Response.json({ ok: false }); d[kind]++; mine[i]++; await this.state.storage.put('d', d); return Response.json({ ok: true });
  }
}
const say = (o, status = 200) => Response.json(o, { status, headers: { 'cache-control': 'no-store' } }), n = (v, d) => Number.isFinite(+v) ? +v : d;
async function allowed(env, req, kind) {
  const ip = req.headers.get('cf-connecting-ip') || 'local', day = new Date().toISOString().slice(0, 10), h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(day + ip))), who = [...h.slice(0, 6)].map(b => b.toString(16).padStart(2, '0')).join('');
  const caps = kind === 'read' ? { all: n(env.SCANS_PER_DAY, 100), each: n(env.SCANS_PER_PERSON, 10) } : { all: n(env.REPLIES_PER_DAY, 1000), each: n(env.REPLIES_PER_PERSON, 80) };
  return (await (await env.METER.get(env.METER.idFromName('site')).fetch('https://meter/', { method: 'POST', body: JSON.stringify({ kind, who, caps }) })).json()).ok;
}
async function claude(env, body, ms) {
  const r = await fetch(env.API_URL || 'https://api.anthropic.com/v1/messages', { method: 'POST', signal: AbortSignal.timeout(ms), headers: { 'content-type': 'application/json', 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' }, body: JSON.stringify({ model: env.MODEL || 'claude-sonnet-5-6', ...body }) });
  if (!r.ok) { console.error('AI', r.status, (await r.text()).slice(0, 300)); return say({ error: 'unavailable' }, 502); } return say({ text: (await r.json()).content.filter(b => b.type === 'text').map(b => b.text).join('') });
}
export default {
  async fetch(req, env) {
    const { pathname: p, origin } = new URL(req.url); if (!p.startsWith('/api/')) return env.ASSETS.fetch(req); if (p === '/api/health') return say({ ai: !!env.ANTHROPIC_API_KEY });
    if (req.method !== 'POST' || (req.headers.get('origin') || origin) !== origin) return say({ error: 'not allowed' }, 403); if (!env.ANTHROPIC_API_KEY) return say({ error: 'no key' }, 503); if (n(req.headers.get('content-length'), 0) > 1.5e6) return say({ error: 'too big' }, 413);
    try {
      const raw = await req.text(); if (raw.length > 1.5e6) return say({ error: 'too big' }, 413); const b = JSON.parse(raw);
      if (p === '/api/read') { if (typeof b.image !== 'string' || b.image.length < 500 || !b.image.startsWith('/9j/')) return say({ error: 'bad image' }, 400); if (!await allowed(env, req, 'read')) return say({ error: 'limit' }, 429); return await claude(env, { max_tokens: 4000, messages: [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: b.image } }, { type: 'text', text: READ }] }] }, 55000); }
      if (p === '/api/converse') { const m = b.messages; if (!Array.isArray(m) || !m.length || m.length > 9 || m.some(q => !['user', 'assistant'].includes(q?.role) || typeof q.content !== 'string' || q.content.length > 900)) return say({ error: 'bad request' }, 400); if (!await allowed(env, req, 'talk')) return say({ error: 'limit' }, 429); return await claude(env, { max_tokens: 700, system: talkPrompt(b.who), messages: m.map(q => ({ role: q.role, content: q.content })) }, 15000); }
    } catch (e) { console.error(e); return say({ error: 'failed' }, 500); } return say({ error: 'not found' }, 404);
  }
};
