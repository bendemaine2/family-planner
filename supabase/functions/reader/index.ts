// Turns a sentence into planner items with Claude. It saves nothing: the app shows the result and the person decides.
import { ask, isDay } from './prompt.js';

const url = Deno.env.get('SUPABASE_URL')!;
const pick = (all: string, one: string) => { try { return JSON.parse(Deno.env.get(all)!).default as string || Deno.env.get(one)! } catch { return Deno.env.get(one)! } };
const secret = pick('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY'), open = pick('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY');
const HOME = 'https://family-planner-pi-tawny.vercel.app';
const head = { 'Access-Control-Allow-Origin': HOME, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Max-Age': '86400', Vary: 'Origin' };
const say = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...head, 'Content-Type': 'application/json' } });

// Asks the database who this is. A person's own sign-in is checked by the database's rules; our own database sends a token instead.
async function start(req: Request) {
  const token = req.headers.get('x-copy-token'), auth = req.headers.get('authorization') || '';
  if (!token && !auth.startsWith('Bearer ey')) return null;
  const headers: Record<string, string> = { apikey: token ? secret : open, 'Content-Type': 'application/json' };
  if (!token) headers.Authorization = auth; else if (!secret.startsWith('sb_')) headers.Authorization = 'Bearer ' + secret;
  const r = await fetch(`${url}/rest/v1/rpc/reader_start`, { method: 'POST', headers, body: JSON.stringify(token ? { p_token: token } : {}) });
  if (r.status === 401 || r.status === 403) return null;
  if (!r.ok) throw new Error(`reader_start failed (${r.status})`);
  return await r.json();
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: head });
  if (req.method !== 'POST') return say(405, { ok: false });
  try {
    const who = await start(req);
    if (!who) return say(401, { ok: false, reason: 'signin' });
    if (who.over) return say(200, { ok: false, reason: 'limit' });
    const key = Deno.env.get('ANTHROPIC_API_KEY')?.trim();
    if (!key) return say(200, { ok: false, reason: 'key' });
    const b = await req.json().catch(() => ({})), text = String(b.text || '').trim().slice(0, 2000);
    if (!text) return say(400, { ok: false });
    const today = isDay(b.today) ? b.today : new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });
    const { items, reply, usage } = await ask({ text, today, page: String(b.page || ''), about: who.about, shops: b.shops ? { rules: who.shops || '', bought: who.bought || [] } : null, speaker: who.speaker || String(b.opt?.speaker || ''), key, opt: req.headers.get('x-copy-token') ? b.opt : {} });
    return say(200, { ok: true, items, reply, ...(req.headers.get('x-copy-token') ? { usage } : {}) });
  } catch (e) {
    console.error(e instanceof Error ? e.message : e);
    return say(200, { ok: false, reason: (e as { reason?: string })?.reason || 'busy' });
  }
});
