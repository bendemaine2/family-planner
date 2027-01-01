/* Runs the other-events database change in a throwaway database: only the family gets in, and secret present ideas stay with whoever wrote them.
   Needs pglite, as in siri-database.mjs: PGLITE=<that folder>/node_modules/@electric-sql/pglite/dist/index.js node tests/occasions-database.mjs */
import assert from 'node:assert/strict'; import fs from 'node:fs';
const { PGlite } = await import(process.env.PGLITE || '@electric-sql/pglite'), db = new PGlite(), dir = new URL('../supabase/migrations/', import.meta.url);
const file = n => fs.readFileSync(new URL(fs.readdirSync(dir).find(f => f.startsWith(n)), dir), 'utf8'), [BEN, BRI, OTHER] = [1, 2, 3].map(n => '00000000-0000-0000-0000-00000000000' + n);
await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; grant usage on schema auth to authenticated;
 create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.me', true), '')::uuid $$; create publication supabase_realtime;`);
await db.exec(file('001')); await db.exec(file('012')); await db.exec(file('016'));
await db.exec(`insert into auth.users values ('${BEN}', 'one@example.com', now()), ('${BRI}', 'two@example.com', now()), ('${OTHER}', 'three@example.com', now()); insert into private.family values ('one@example.com', 'Ben'), ('two@example.com', 'Bridget');`);
const as = async (who, sql) => { await db.exec(`set test.me = '${who}'; set role authenticated`); try { return await db.query(sql) } finally { await db.exec('reset role') } };
const ids = async who => (await as(who, 'select id from public.occasions order by id')).rows.map(r => r.id), add = (who, id, only) => as(who, `insert into public.occasions (id, ideas, only_for) values ('${id}', 'Hat', ${only ? `'${only}'` : 'null'})`);
await add(BEN, 'au-mothers'); await add(BEN, 'au-mothers:Ben', 'Ben'); await add(BRI, 'au-mothers:Bridget', 'Bridget');
assert.deepEqual([await ids(BEN), await ids(BRI), await ids(OTHER)], [['au-mothers', 'au-mothers:Ben'], ['au-mothers', 'au-mothers:Bridget'], []]);
await assert.rejects(add(BRI, 'x:Ben', 'Ben')); await assert.rejects(add(OTHER, 'x')); await assert.rejects(add(BEN, 'x', 'Ben'), 'a secret row must carry the name in its id');
assert.equal((await as(BRI, `update public.occasions set only_for = null where id = 'au-mothers:Ben'`)).affectedRows, 0); assert.equal((await as(BRI, `delete from public.occasions where id = 'au-mothers:Ben'`)).affectedRows, 0);
await assert.rejects(as(BRI, `insert into public.occasions (id, ideas) values ('au-mothers:Ben', '') on conflict (id) do update set ideas = '', only_for = null`));
await db.exec('set role anon'); await assert.rejects(db.query('select * from public.occasions')); await db.exec('reset role');
console.log('ok   occasions database');
