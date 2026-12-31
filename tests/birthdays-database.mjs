/* Runs the birthdays database change in a throwaway database: only the family gets in, and nobody sees the entry about themselves.
   Needs pglite, as in siri-database.mjs: PGLITE=<that folder>/node_modules/@electric-sql/pglite/dist/index.js node tests/birthdays-database.mjs */
import assert from 'node:assert/strict'; import fs from 'node:fs';
const { PGlite } = await import(process.env.PGLITE || '@electric-sql/pglite'), db = new PGlite(), dir = new URL('../supabase/migrations/', import.meta.url);
const file = n => fs.readFileSync(new URL(fs.readdirSync(dir).find(f => f.startsWith(n)), dir), 'utf8'), [BEN, BRI, OTHER] = [1, 2, 3].map(n => '00000000-0000-0000-0000-00000000000' + n);
await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; grant usage on schema auth to authenticated;
 create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.me', true), '')::uuid $$; create publication supabase_realtime;`);
await db.exec(file('001')); await db.exec(file('012'));
await db.exec(`insert into auth.users values ('${BEN}', 'one@example.com', now()), ('${BRI}', 'two@example.com', now()), ('${OTHER}', 'three@example.com', now()); insert into private.family values ('one@example.com', 'Ben'), ('two@example.com', 'Bridget');`);
const as = async (who, sql) => { await db.exec(`set test.me = '${who}'; set role authenticated`); try { return await db.query(sql) } finally { await db.exec('reset role') } };
const names = async who => (await as(who, 'select name from public.birthdays order by name')).rows.map(r => r.name), add = (who, name) => as(who, `insert into public.birthdays (name, born, year_known, ideas) values ('${name}', '2000-02-29', false, 'Hat')`);
for (const n of ['Nana', 'Bridget', 'bridget Example', 'Bridget’s mum']) await add(BEN, n);
await add(BRI, 'Ben');
assert.deepEqual(await names(BRI), ['Ben', 'Bridget’s mum', 'Nana'], 'Bridget doesn’t see Bridget'); assert(!(await names(BEN)).includes('Ben') && (await names(BEN)).includes('Bridget'), 'Ben sees Bridget but not Ben'); assert.deepEqual(await names(OTHER), []);
await assert.rejects(add(BRI, 'Bridget'), e => e.code === '42501'); await assert.rejects(add(OTHER, 'X'));
assert.equal((await as(BRI, `update public.birthdays set ideas = '' where name = 'Bridget'`)).affectedRows, 0); assert.equal((await as(BRI, `delete from public.birthdays where name = 'Bridget'`)).affectedRows, 0);
await db.exec('set role anon'); await assert.rejects(db.query('select * from public.birthdays')); await db.exec('reset role');
console.log('ok   birthdays database');
