/* Runs the receipts database change in a throwaway database on this computer. Run it the way siri-database.mjs says. */
import assert from 'node:assert/strict'; import fs from 'node:fs';
const { PGlite } = await import(process.env.PGLITE || '@electric-sql/pglite'), db = new PGlite(), dir = new URL('../supabase/migrations/', import.meta.url);
const file = n => fs.readFileSync(new URL(fs.readdirSync(dir).find(f => f.startsWith(n)), dir), 'utf8');
await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; grant usage on schema auth to authenticated;
 create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.me', true), '')::uuid $$;
 create publication supabase_realtime;`);
await db.exec(file('001')); await db.exec(file('020'));
const [ben, other] = [1, 2].map(n => '00000000-0000-0000-0000-00000000000' + n), q = async s => (await db.query(s)).rows, as = who => db.exec(`reset role; set test.me = '${who}'; set role authenticated`);
await db.exec(`insert into auth.users values ('${ben}', 'ben@example.test', now()), ('${other}', 'stranger@example.test', now()); insert into private.family values ('ben@example.test', 'Ben')`);
await as(ben); await db.exec(`insert into public.receipts (id, shop, bought_on, total, items, payment) values ('r', 'Market', '2027-01-04', 4.5, '[{"name":"Oats","amount":4.5}]', 9000000001)`);
for (const bad of [`('', '2027-01-04', 1, '[]')`, `('x', null, 1, '[]')`, `('x', '2027-01-04', -1, '[]')`, `('x', '2027-01-04', 1, '{}')`]) await assert.rejects(q(`insert into public.receipts (shop, bought_on, total, items) values ${bad}`), undefined, bad);
await as(other); assert.equal((await q('select * from public.receipts')).length, 0, 'a stranger sees nothing'); await assert.rejects(q(`insert into public.receipts (shop, bought_on, total) values ('Sneaky', '2027-01-04', 1)`));
await db.exec('update public.receipts set total = 9; delete from public.receipts'); await db.exec('reset role; set role anon'); await assert.rejects(q('select * from public.receipts'));
await as(ben); assert.deepEqual((await q('select total::float t, payment::float p from public.receipts'))[0], { t: 4.5, p: 9000000001 }, 'nor can they change or delete one');
console.log('ok   receipts database');
