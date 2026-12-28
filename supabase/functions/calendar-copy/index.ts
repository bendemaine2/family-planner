// Sends waiting events to the family's Google calendar. Called only by our own database.
import { send, signIn } from './google.js';

const url = Deno.env.get('SUPABASE_URL')!;
const secret = (() => {
  try { return JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')!).default as string } catch { return undefined }
})() || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

async function rpc(name: string, args: Record<string, unknown>) {
  const headers: Record<string, string> = { apikey: secret, 'Content-Type': 'application/json' };
  if (!secret.startsWith('sb_')) headers.Authorization = 'Bearer ' + secret;
  const r = await fetch(`${url}/rest/v1/rpc/${name}`, { method: 'POST', headers, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(`${name} failed (${r.status})`);
  const t = await r.text(); return t ? JSON.parse(t) : null;
}
const say = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  const p_token = req.headers.get('x-copy-token') || '';
  if (req.method !== 'POST' || !p_token) return say(401, { ok: false });
  try {
    const raw = Deno.env.get('GOOGLE_SERVICE_ACCOUNT');
    // the database checks the token; a wrong one stops here
    if (!raw) return (await rpc('calendar_health', { p_token, p_problem: 'off' })) ? say(200, { ok: false, reason: 'no key yet' }) : say(401, { ok: false });
    let sent = 0, failed = 0, token = '', problem: string | null = null, key;
    try { key = JSON.parse(raw); if (!key.client_email || !key.private_key) throw 0 }
    catch { return (await rpc('calendar_health', { p_token, p_problem: 'The Google key wasn’t pasted in full.' })) ? say(200, { ok: false }) : say(401, { ok: false }) }
    for (let round = 0; round < 5; round++) {
      const job = await rpc('calendar_take', { p_token });
      if (!job) return say(401, { ok: false });
      if (!job.rows.length) break;
      for (const row of job.rows) {
        let error: string | null = null;
        try {
          token ||= await signIn(key);
          await send(row, { calendar: job.calendar, timezone: job.timezone, token, email: key.client_email });
          sent++;
        } catch (e) { failed++; error = problem = e instanceof Error ? e.message : 'Something went wrong.' }
        await rpc('calendar_done', { p_token, p_item: row.item_id, p_version: row.version, p_error: error });
      }
    }
    if (sent || failed) await rpc('calendar_health', { p_token, p_problem: problem });
    return say(200, { ok: !failed, sent, failed });
  } catch (e) { console.error(e instanceof Error ? e.message : e); return say(500, { ok: false }) }
});
