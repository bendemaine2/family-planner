/* Runs the children's database change in a throwaway database: only the family gets in.
   Needs pglite, as in siri-database.mjs: PGLITE=<that folder>/node_modules/@electric-sql/pglite/dist/index.js node tests/kids-database.mjs */
import assert from 'node:assert/strict'; import fs from 'node:fs';
const { PGlite } = await import(process.env.PGLITE || '@electric-sql/pglite'), db = new PGlite(), dir = new URL('../supabase/migrations/', import.meta.url);
const file = n => fs.readFileSync(new URL(fs.readdirSync(dir).find(f => f.startsWith(n)), dir), 'utf8'), ME = '00000000-0000-0000-0000-000000000001', OTHER = '00000000-0000-0000-0000-000000000002', HER = '00000000-0000-0000-0000-000000000003';
await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; grant usage on schema auth to authenticated;
 create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.me', true), '')::uuid $$; create publication supabase_realtime;`);
await db.exec(file('001')); await db.exec(file('010')); await db.exec(file('013'));
await db.exec(`insert into auth.users values ('${ME}', 'me@example.com', now()), ('${OTHER}', 'other@example.com', now()); insert into auth.users values ('${HER}', 'her@example.com', now()); insert into private.family values ('me@example.com', 'Ben'), ('her@example.com', 'Bridget');`);
const as = async (who, sql) => { await db.exec(`set test.me = '${who}'; set role authenticated`); try { return (await db.query(sql)).rows } finally { await db.exec('reset role') } };
await as(ME, `insert into public.kids (name, born, facts) values ('Robin', '2020-02-14', '[{"s":"Sizes","k":"Shoes","v":"30"}]')`);
assert.equal((await as(ME, 'select * from public.kids')).length, 1); assert.equal((await as(OTHER, 'select * from public.kids')).length, 0, 'someone else sees nothing');
await assert.rejects(as(OTHER, `insert into public.kids (name) values ('X')`)); await assert.rejects(as(ME, `insert into public.kids (name, facts) values ('X', '{}')`));
await db.exec('set role anon'); await assert.rejects(db.query('select * from public.kids')); await db.exec('reset role');
await as(ME, `insert into public.items (title, kids) values ('Raincoat', array['c1']), ('Old kind', null)`); assert.deepEqual((await as(ME, 'select kids from public.items order by title')).map(r => r.kids), [null, ['c1']]);
// a profile only Ben can see: Bridget can't read, change, delete, add or take it over, and Ben can't lock himself out
await as(ME, `insert into public.kids (id, name, only_for) values ('own', 'Bridget', 'Ben')`);
assert.deepEqual([(await as(ME, 'select * from public.kids')).length, (await as(HER, 'select name from public.kids')).map(r => r.name), (await as(OTHER, 'select * from public.kids')).length], [2, ['Robin'], 0]);
assert.equal((await as(HER, `update public.kids set only_for = null where id = 'own' returning id`)).length, 0); assert.equal((await as(HER, `delete from public.kids where id = 'own' returning id`)).length, 0);
await assert.rejects(as(HER, `insert into public.kids (name, only_for) values ('X', 'Ben')`)); await assert.rejects(as(HER, `insert into public.kids (id, name) values ('own', 'X') on conflict (id) do update set name = 'X', only_for = null`)); await assert.rejects(as(ME, `update public.kids set only_for = 'Bridget' where id = 'own'`));
assert.equal((await as(ME, `insert into public.kids (id, name, only_for, facts) values ('own', 'Bridget', 'Ben', '[]') on conflict (id) do update set facts = excluded.facts returning id`)).length, 1);
assert.equal((await as(HER, `update public.kids set name = 'Rob' where name = 'Robin' returning id`)).length, 1, 'the children are still shared');
console.log('ok   children database');
