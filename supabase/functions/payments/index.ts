// The payments under one category on the money page, straight from PocketSmith, and moving one to another category there, with a rule for later ones if asked. Keeps nothing.
import { fitsRule, lookFrom, paymentsIn, places, ruleFor, wants } from './list.js';

const url = Deno.env.get('SUPABASE_URL')!;
const pick = (all: string, one: string) => { try { return JSON.parse(Deno.env.get(all)!).default as string || Deno.env.get(one)! } catch { return Deno.env.get(one)! } };
const secret = pick('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY'), open = pick('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY');
const HOME = 'https://family-planner-pi-tawny.vercel.app';
const head = { 'Access-Control-Allow-Origin': HOME, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Max-Age': '86400', Vary: 'Origin' };
const say = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...head, 'Content-Type': 'application/json' } });

// Asks the database who this is, the way the reader does. Only family, or our own database's token, gets an answer.
async function start(req: Request, p_again = false) {
  const token = req.headers.get('x-copy-token'), auth = req.headers.get('authorization') || '';
  if (!token && !auth.startsWith('Bearer ey')) return null;
  const headers: Record<string, string> = { apikey: token ? secret : open, 'Content-Type': 'application/json' };
  if (!token) headers.Authorization = auth; else if (!secret.startsWith('sb_')) headers.Authorization = 'Bearer ' + secret;
  const r = await fetch(`${url}/rest/v1/rpc/payments_start`, { method: 'POST', headers, body: JSON.stringify({ p_again, ...(token ? { p_token: token } : {}) }) });
  if (r.status === 401 || r.status === 403) return null;
  if (!r.ok) throw new Error(`payments_start failed (${r.status})`);
  return await r.json();
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: head });
  if (req.method !== 'POST') return say(405, { ok: false });
  try {
    const who = await start(req);
    if (!who) return say(401, { ok: false, reason: 'signin' });
    const asof = new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });
    const ask = wants(await req.json().catch(() => null), asof);
    if (!ask) return say(400, { ok: false, reason: 'ask' });
    const key = (Deno.env.get('POCKETSMITH_KEY') || '').trim();
    if (!key) return say(200, { ok: false, reason: 'key' });
    const call = async (path: string, send?: unknown, method = 'PUT') => {
      const r = await fetch('https://api.pocketsmith.com/v2' + path, { method: send ? method : 'GET', headers: { 'X-Developer-Key': key, Accept: 'application/json', ...(send ? { 'Content-Type': 'application/json' } : {}) }, ...(send ? { body: JSON.stringify(send) } : {}) });
      if (!r.ok) throw new Error(`PocketSmith said ${r.status}`);
      return r;
    };
    // long lists come a page at a time
    const all = async (path: string) => {
      const list = [];
      for (let page = 1; page <= 20; page++) { const r = await call(`${path}per_page=1000&page=${page}`); list.push(...await r.json()); if (!/rel="next"/.test(r.headers.get('link') || '')) break }
      return list;
    };
    const me = await (await call('/me')).json(), cats = await (await call(`/users/${me.id}/categories`)).json(), to = places(cats);
    if (ask.move) {
      if (ask.move.to !== null && !to.some((c) => c.id === ask.move.to)) return say(400, { ok: false, reason: 'ask' });
      const now = await (await call(`/transactions/${ask.move.id}`, { category_id: ask.move.to })).json();
      // only say it moved if PocketSmith's answer shows it did
      if ((now.category?.id ?? null) !== ask.move.to) throw new Error('PocketSmith kept the old category');
      let rule;
      if (ask.move.rule) {
        try { // the payment has moved by now, so a rule that can't be made is only reported
          const old = ruleFor(await all(`/users/${me.id}/category_rules?`), now.payee);
          if (old) rule = old.category?.id === ask.move.to ? { is: 'already' } : { is: 'taken', words: old.payee_matches, name: to.find((c) => c.id === old.category?.id)?.name || old.category?.title || 'another category' };
          else if (!fitsRule(ask.move.rule, now.payee)) rule = { is: 'words' };
          else { await call(`/categories/${ask.move.to}/category_rules`, { payee_matches: ask.move.rule }, 'POST'); rule = { is: 'made' } }
        } catch (e) { console.error(e instanceof Error ? e.message : e); rule = { is: 'failed' } }
      }
      await start(req, true).catch(() => null);
      return say(200, { ok: true, ...(rule ? { rule } : {}) });
    }
    const txs = await all(`/users/${me.id}/transactions?start_date=${lookFrom(ask.start, who.spreads)}&end_date=${asof}&`);
    return say(200, { ok: true, payments: paymentsIn({ txs, cats, ...ask, asof, spreads: who.spreads }), places: to });
  } catch (e) {
    console.error(e instanceof Error ? e.message : e);
    return say(200, { ok: false, reason: 'busy' });
  }
});
