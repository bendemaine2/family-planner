/* Runs the real database changes in a throwaway database on this computer, then has a Siri conversation with it.
   Needs: npm i @electric-sql/pglite in some folder, then PGLITE=<that folder>/node_modules/@electric-sql/pglite/dist/index.js node tests/siri-database.mjs */
import assert from 'node:assert/strict'; import fs from 'node:fs';
import { clean } from '../supabase/functions/reader/prompt.js'; import { plan } from '../supabase/functions/siri/talk.js';
const { PGlite } = await import(process.env.PGLITE || '@electric-sql/pglite'), db = new PGlite(), T = '2026-12-29';
const file = n => fs.readFileSync(new URL('../supabase/migrations/' + fs.readdirSync(new URL('../supabase/migrations/', import.meta.url)).find(f => f.startsWith(n)), import.meta.url), 'utf8');
// stand-ins for the parts Supabase provides
await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create schema extensions;
 create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.me', true), '')::uuid $$;
 create function extensions.gen_random_bytes(n int) returns bytea language sql as $$ select decode(substr(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 1, n * 2), 'hex') $$;
 create publication supabase_realtime;`);
await db.exec(file('001')); await db.exec(file('002'));
await db.exec(`alter table public.items add column big boolean not null default false, add column until date, add column part_of text; create function private.calendar_token_ok(t text) returns boolean language sql as 'select false';`);
for (const n of ['005', '006', '007', '008']) await db.exec(file(n));
const [ben, other] = ['00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002'];
await db.exec(`insert into auth.users values ('${ben}', 'ben@example.test', now()), ('${other}', 'stranger@example.test', now()); insert into private.family values ('ben@example.test', 'Ben');
 insert into public.shopping (id, name, shop, needed) values ('eggs', 'Eggs', 'Aldi', false); insert into public.items (id, title) values ('old', 'Already there');`);
const q = async (s, a = []) => (await db.query(s, a)).rows, one = async (s, a) => Object.values((await q(s, a))[0])[0];
const key = async who => { await db.exec(`set test.me = '${who}'`); const k = await one('select public.siri_key()'); await db.exec(`set test.me = ''`); return k };
const k = await key(ben); assert.match(k, /^week_[0-9a-f]{48}$/); assert.equal(await key(other), null, 'a stranger gets no key');
const start = (w, first, ask = true, kk = k) => one('select public.siri_start($1,$2,$3,$4)', [kk, w, first, ask]);
assert.equal(await start('milk', true, true, 'week_wrong'), null); assert.equal(await start('milk', true, true, ''), null);
const it = x => ({ n: 0, type: 'event', title: 'Dentist', amount: '', who: '', date: '2027-01-05', last_day: '', start: '15:00', end: '', repeats: 'never', do_first: false, big: false, notes: '', check: '', shop: 'Aldi', section: '', shop_named: false, ...x });
const turn = async (words, first, items, remove = []) => { const s = await start(words, first); const p = plan(clean({ items, remove, reply: '' }, T, s.heard), s.made, s.shopping);
  assert.equal(await one('select public.siri_save($1,$2,$3,$4,$5,$6)', [s.chat, words, JSON.stringify(p.items), JSON.stringify(p.shopping), p.drop, JSON.stringify(p.made)]), true); return { s, p } };
const a = await turn('eggs halva and dentist tuesday at 3', true, [it({ type: 'shopping', title: 'eggs' }), it({ type: 'shopping', title: 'halva' }), it()]);
let [d] = await q(`select * from public.items where title = 'Dentist'`); assert.equal(d.start_time, '15:00:00'); assert.equal(d.created_by, ben); assert.equal(await one(`select needed from public.shopping where id = 'eggs'`), true);
await db.exec(`update public.items set done_at = now() where id = '${d.id}'`);
const b = await turn('no make it wednesday and scrap the eggs and halva', false, [it({ n: 3, date: '2027-01-06' })], [1, 2]); assert.equal(b.s.chat, a.s.chat);
const after = await q(`select *, on_date::text as day from public.items where title = 'Dentist'`); assert.equal(after.length, 1); assert.equal(after[0].day, '2027-01-06'); assert.equal(after[0].start_time, '15:00:00', 'the time said earlier stays'); assert(after[0].done_at, 'what the app set is left alone');
assert.deepEqual(await q('select id, needed from public.shopping'), [{ id: 'eggs', needed: false }]);
await one('select public.siri_save($1,$2,$3,$4,$5,$6)', [a.s.chat, 'x', JSON.stringify([{ id: 'old', title: 'Hijacked', kind: 'job', who: '', repeats: '', do_first: false, notes: '', big: false }]), '[]', ['old', 'eggs'], JSON.stringify(b.p.made)]);
assert.equal(await one(`select title from public.items where id = 'old'`), 'Already there', 'nothing older can be changed or deleted'); assert.equal(await one('select count(*)::int from public.shopping'), 1);
assert.notEqual((await start('bread', true)).chat, a.s.chat, 'a new "home job" is a new conversation'); assert.equal((await start('no', false, false)).made, undefined);
assert.equal(await one('select count(*)::int from private.siri_said'), 4);
const k2 = await key(ben); assert.equal(await start('x', true), null, 'the old key stops'); assert(await start('x', true, true, k2));
for (const f of ['siri_start(text,text,boolean,boolean)', 'siri_save(uuid,text,jsonb,jsonb,text[],jsonb)']) for (const r of ['anon', 'authenticated']) assert.equal(await one(`select has_function_privilege('${r}', 'public.${f}', 'execute')`), false);
assert.equal(await one(`select has_function_privilege('anon', 'public.siri_key()', 'execute')`), false);
console.log('ok   siri database');
