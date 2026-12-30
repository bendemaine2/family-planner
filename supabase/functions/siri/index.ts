// "Hey Siri, home job". The iPhone shortcut sends what was said, this saves it and answers with what Siri should say next.
// "done" is only in the answer when the conversation is over. That is how the shortcut knows to stop.
import { ask } from '../reader/prompt.js';
import { short, listed, plan, speech, asTheyAre } from './talk.js';

const url = Deno.env.get('SUPABASE_URL')!;
const secret = (() => { try { return JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')!).default as string } catch { return undefined } })() || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
async function rpc(name: string, args: Record<string, unknown>) {
  const headers: Record<string, string> = { apikey: secret, 'Content-Type': 'application/json' };
  if (!secret.startsWith('sb_')) headers.Authorization = 'Bearer ' + secret;
  const r = await fetch(`${url}/rest/v1/rpc/${name}`, { method: 'POST', headers, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(`${name} failed (${r.status})`);
  return await r.json();
}
// Always 200, so the shortcut has something to read out even when it goes wrong
const say = (words: string, done = false, extra = {}) => new Response(JSON.stringify({ say: words, ...(done ? { done: 'yes' } : {}), ...extra }), { headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response(null, { status: 405 });
  try {
    const b = await req.json().catch(() => ({})), words = String(b.words ?? '').replace(/\s+/g, ' ').trim().slice(0, 2000), quick = short(words);
    // Our own database can try a sentence with its token. That saves nothing.
    const token = req.headers.get('x-copy-token');
    const s = token ? await rpc('reader_start', { p_token: token }) : await rpc('siri_start', { p_key: String(b.key ?? '').trim(), p_words: words, p_first: Number(b.turn) === 1, p_ask: !quick });
    if (!s) return token ? new Response(null, { status: 401 }) : say('This phone’s key for Our week isn’t right. Open Our week, tap Set up Siri, and make a new one.', true);
    if (quick === 'end') return say('All done.', true);
    if (quick === 'more') return say('Go ahead.');
    const today = token && b.today || new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });
    const made = token ? b.made || [] : s.made, shopping = token ? b.shopping || [] : s.shopping;
    const bought = token ? s.bought : shopping.filter((x: { shop: string }) => x.shop).slice(0, 150);
    let answer, sorted = true;
    try {
      const key = Deno.env.get('ANTHROPIC_API_KEY')?.trim();
      if (!key || s.over) throw new Error(s.over ? 'daily limit reached' : 'no Claude key');
      answer = await ask({ text: words, heard: s.heard || b.heard || words, today, page: '', about: s.about, shops: { rules: s.shops || '', bought }, speaker: s.speaker || 'Ben', key, made: listed(made) });
    } catch (e) { console.error(e instanceof Error ? e.message : e); answer = asTheyAre(words); sorted = false }
    const p = plan(answer, made, shopping);
    if (!token && !(await rpc('siri_save', { p_chat: s.chat, p_words: words, p_items: p.items, p_shopping: p.shopping, p_drop: p.drop, p_made: p.made }))) throw new Error('nothing saved');
    const extra = token ? { plan: p } : {};
    if (!sorted) return say('I couldn’t sort that out just now, so I’ve put your words on the jobs list as they are. Anything else?', false, extra);
    return say(speech(p, { reply: answer.reply, finished: answer.finished, today }), !!answer.finished, extra);
  } catch (e) {
    console.error(e instanceof Error ? e.message : e);
    return say('Sorry, that didn’t save. Please add it in the app.', true);
  }
});
