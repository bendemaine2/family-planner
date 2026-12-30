/* Runs the recipes and dinners database change in a throwaway database on this computer. Run it the way siri-database.mjs says. */
import assert from 'node:assert/strict'; import fs from 'node:fs';
const { PGlite } = await import(process.env.PGLITE || '@electric-sql/pglite'), db = new PGlite(), dir = new URL('../supabase/migrations/', import.meta.url);
const file = n => fs.readFileSync(new URL(fs.readdirSync(dir).find(f => f.startsWith(n)), dir), 'utf8');
await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; grant usage on schema auth to authenticated;
 create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.me', true), '')::uuid $$;
 create publication supabase_realtime;`);
await db.exec(file('001')); await db.exec(file('009'));
const [ben, other] = [1, 2].map(n => '00000000-0000-0000-0000-00000000000' + n), q = async s => (await db.query(s)).rows, as = who => db.exec(`reset role; set test.me = '${who}'; set role authenticated`);
await db.exec(`insert into auth.users values ('${ben}', 'ben@example.test', now()), ('${other}', 'stranger@example.test', now()); insert into private.family values ('ben@example.test', 'Ben')`);
await as(ben);
await db.exec(`insert into public.recipes (id, name, ingredients) values ('r', 'Tacos', '[{"name":"Mince","amount":"500g"}]'); insert into public.meals values ('2027-01-05', 'r', 'Tacos'), ('2027-01-06', null, 'Leftovers')`);
await assert.rejects(q(`insert into public.meals values ('2027-01-05', null, 'Two dinners')`)); await assert.rejects(q(`insert into public.recipes (name, ingredients) values ('Bad', '{}')`));
await as(other); assert.equal((await q('select * from public.recipes')).length, 0, 'a stranger sees nothing'); assert.equal((await q('select * from public.meals')).length, 0);
await assert.rejects(q(`insert into public.recipes (name) values ('Sneaky')`)); await assert.rejects(q(`insert into public.meals values ('2027-01-09', null, 'Sneaky')`));
await db.exec('reset role; set role anon'); await assert.rejects(q('select * from public.recipes'));
await as(ben); await db.exec(`update public.recipes set name = 'Beef tacos' where id = 'r'; delete from public.recipes where id = 'r'`);
assert.deepEqual(await q('select id::text, recipe, title from public.meals order by id'), [{ id: '2027-01-05', recipe: null, title: 'Tacos' }, { id: '2027-01-06', recipe: null, title: 'Leftovers' }], 'deleting a recipe keeps the dinner');
console.log('ok   meals database');
