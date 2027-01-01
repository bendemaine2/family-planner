// Reads PocketSmith and keeps one small summary for the money page. Called only by our own database, a few times a day.
import { payFrom, planFrom, plusDays, summary } from './summary.js';

const url = Deno.env.get('SUPABASE_URL')!;
const secret = (() => {
  try { return JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')!).default as string } catch { return undefined }
})() || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

async function rpc(name: string, args: Record<string, unknown>) {
  const headers: Record<string, string> = { apikey: secret, 'Content-Type': 'application/json' };
  if (!secret.startsWith('sb_')) headers.Authorization = 'Bearer ' + secret;
  const r = await fetch(`${url}/rest/v1/rpc/${name}`, { method: 'POST', headers, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(`${name} failed (${r.status})`);
  return await r.json();
}
const say = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  const p_token = req.headers.get('x-copy-token') || '';
  if (req.method !== 'POST' || !p_token) return say(401, { ok: false });
  try {
    const key = (Deno.env.get('POCKETSMITH_KEY') || '').trim();
    // the database checks the token; a wrong one stops here
    if (!(await rpc('money_save', { p_token, p_problem: key ? null : 'off' }))) return say(401, { ok: false });
    if (!key) return say(200, { ok: false, reason: 'no key yet' });
    const get = async (path: string) => {
      const r = await fetch('https://api.pocketsmith.com/v2' + path, { headers: { 'X-Developer-Key': key, Accept: 'application/json' } });
      if (r.status === 401 || r.status === 403) throw new Error('PocketSmith didn’t accept the key.');
      if (!r.ok) throw new Error(`PocketSmith isn’t answering (${r.status}). It will try again.`);
      return r;
    };
    // long lists come a page at a time
    const all = async (path: string) => {
      const list = [];
      for (let page = 1; page <= 40; page++) {
        const r = await get(`${path}&per_page=1000&page=${page}`); list.push(...await r.json());
        if (!/rel="next"/.test(r.headers.get('link') || '')) break;
      }
      return list;
    };
    try {
      const me = await (await get('/me')).json();
      const asof = new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });
      const [cats, accounts] = await Promise.all([get(`/users/${me.id}/categories`), get(`/users/${me.id}/transaction_accounts`)].map(async (p) => (await p).json()));
      const spreads = (await rpc('money_spreads', { p_token })) || [];
      const events = await all(`/users/${me.id}/events?start_date=${planFrom(asof)}&end_date=${plusDays(asof, 14)}`);
      // keep only what the sums need
      const txs = (await all(`/users/${me.id}/transactions?start_date=${payFrom(asof)}&end_date=${asof}`)).map((t) => ({ id: t.id, date: t.date, payee: t.payee, amount: t.amount, amount_in_base_currency: t.amount_in_base_currency, is_transfer: t.is_transfer, category: t.category && { id: t.category.id }, transaction_account: { id: t.transaction_account?.id } }));
      if (!txs.length) throw new Error('PocketSmith sent no payments.');
      await rpc('money_save', { p_token, p_problem: null, p_summary: summary({ txs, cats, accounts, asof, events, spreads }) });
      return say(200, { ok: true, payments: txs.length, budgets: events.length });
    } catch (e) {
      const why = e instanceof Error ? e.message : 'Something went wrong.'; console.error(why);
      await rpc('money_save', { p_token, p_problem: /PocketSmith/.test(why) ? why : 'The money update went wrong. It will try again.' });
      return say(200, { ok: false });
    }
  } catch (e) { console.error(e instanceof Error ? e.message : e); return say(500, { ok: false }) }
});
