/* Checks the database remembers the days things were bought. Run it the way siri-database.mjs says. */
import assert from 'node:assert/strict'; import fs from 'node:fs';
const { PGlite } = await import(process.env.PGLITE || '@electric-sql/pglite'), db = new PGlite(), dir = new URL('../supabase/migrations/', import.meta.url);
const file = n => fs.readFileSync(new URL(fs.readdirSync(dir).find(f => f.startsWith(n)), dir), 'utf8');
await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; grant usage on schema auth to authenticated;
 create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.me', true), '')::uuid $$;
 create publication supabase_realtime;`);
await db.exec(file('001')); await db.exec(file('002'));
await db.exec(`insert into public.shopping (id, name, needed, bought_at) values ('old', 'Rice', false, '2026-12-28T20:00:00Z'), ('m', 'Milk', true, null)`);
await db.exec(file('014'));
const ben = '00000000-0000-0000-0000-000000000001';
await db.exec(`insert into auth.users values ('${ben}', 'ben@example.test', now()); insert into private.family values ('ben@example.test', 'Ben'); set test.me = '${ben}'; set role authenticated`);
const days = async id => (await db.query(`select bought_days::text[] d from public.shopping where id = '${id}'`)).rows[0].d;
/* the same call the app makes: every column it knows, whether the row is there or not */
const save = (needed, at, extra = '') => db.exec(`insert into public.shopping (id, name, needed, bought_at, bought_days) values ('m', 'Milk', ${needed}, ${at}, '{2020-01-01}') on conflict (id) do update set needed = excluded.needed, bought_at = excluded.bought_at, bought_days = excluded.bought_days`);
assert.deepEqual(await days('old'), ['2026-12-29'], 'starts from what was already bought, on the Sydney day');
await save(false, `'2026-12-01T01:00:00Z'`); await save(true, 'null'); await save(false, `'2026-12-08T01:00:00Z'`); assert.deepEqual(await days('m'), ['2026-12-01', '2026-12-08'], 'putting it back on the list keeps its past');
await save(true, `'2026-12-08T01:00:00Z'`); await save(false, 'null'); assert.equal((await days('m')).length, 2, 'the x is not buying');
await save(true, 'null'); await save(false, 'now()'); assert.equal((await days('m')).length, 3); await save(true, 'null'); assert.equal((await days('m')).length, 2, 'undo takes the day off again');
for (let n = 1; n <= 25; n++) { await save(false, `'2025-02-01T01:00:00Z'::timestamptz + interval '${n} days'`); await save(true, 'null') }
const l = await days('m'); assert.deepEqual([l.length, l.at(-1)], [20, '2025-02-26'], 'keeps the last twenty');
console.log('ok   usuals database');
