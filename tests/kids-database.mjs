/* Runs the children's database change in a throwaway database: only the family gets in.
   Needs pglite, as in siri-database.mjs: PGLITE=<that folder>/node_modules/@electric-sql/pglite/dist/index.js node tests/kids-database.mjs */
import assert from 'node:assert/strict'; import fs from 'node:fs';
const { PGlite } = await import(process.env.PGLITE || '@electric-sql/pglite'), db = new PGlite(), dir = new URL('../supabase/migrations/', import.meta.url);
const file = n => fs.readFileSync(new URL(fs.readdirSync(dir).find(f => f.startsWith(n)), dir), 'utf8'), ME = '00000000-0000-0000-0000-000000000001', OTHER = '00000000-0000-0000-0000-000000000002';
await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; grant usage on schema auth to authenticated;
 create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.me', true), '')::uuid $$; create publication supabase_realtime;`);
await db.exec(file('001')); await db.exec(file('010'));
await db.exec(`insert into auth.users values ('${ME}', 'me@example.com', now()), ('${OTHER}', 'other@example.com', now()); insert into private.family values ('me@example.com', 'Ben');`);
const as = async (who, sql) => { await db.exec(`set test.me = '${who}'; set role authenticated`); try { return (await db.query(sql)).rows } finally { await db.exec('reset role') } };
await as(ME, `insert into public.kids (name, born, facts) values ('Robin', '2020-02-14', '[{"s":"Sizes","k":"Shoes","v":"30"}]')`);
assert.equal((await as(ME, 'select * from public.kids')).length, 1); assert.equal((await as(OTHER, 'select * from public.kids')).length, 0, 'someone else sees nothing');
await assert.rejects(as(OTHER, `insert into public.kids (name) values ('X')`)); await assert.rejects(as(ME, `insert into public.kids (name, facts) values ('X', '{}')`));
await db.exec('set role anon'); await assert.rejects(db.query('select * from public.kids')); await db.exec('reset role');
await as(ME, `insert into public.items (title, kids) values ('Raincoat', array['c1']), ('Old kind', null)`); assert.deepEqual((await as(ME, 'select kids from public.items order by title')).map(r => r.kids), [null, ['c1']]);
await db.exec(file('011')); const row = (id, who = "array['Nan']") => `insert into public.care (id, day, kid, who) values ('${id}', '2027-01-04', 'c1', ${who})`;
await as(ME, `insert into public.care_days (id, note) values ('2027-01-04', 'Holidays')`); await as(ME, row('2027-01-04 c1')); await as(ME, `update public.care set book = true where id = '2027-01-04 c1'`);
assert.equal((await as(ME, 'select * from public.care where book')).length, 1); for (const t of ['care', 'care_days']) assert.equal((await as(OTHER, 'select * from public.' + t)).length, 0, 'someone else sees nothing');
await assert.rejects(as(OTHER, `insert into public.care_days (id) values ('2027-01-05')`)); await assert.rejects(as(ME, row('2027-01-05 c1'))); await as(ME, 'delete from public.care where true'); await assert.rejects(as(ME, row('2027-01-04 c1', "array['a','b','c']")));
await db.exec('set role anon'); await assert.rejects(db.query('select * from public.care')); await db.exec('reset role');
console.log('ok   children and care database');
