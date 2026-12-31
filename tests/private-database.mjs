/* Runs the "only I can see this" database change in a throwaway database: the other person can't see, change or take over a private event or job, and it never reaches Google.
   Needs pglite, as in siri-database.mjs: PGLITE=<that folder>/node_modules/@electric-sql/pglite/dist/index.js node tests/private-database.mjs */
import assert from 'node:assert/strict'; import fs from 'node:fs';
const { PGlite } = await import(process.env.PGLITE || '@electric-sql/pglite'), db = new PGlite(), dir = new URL('../supabase/migrations/', import.meta.url);
const file = n => fs.readFileSync(new URL(fs.readdirSync(dir).find(f => f.startsWith(n)), dir), 'utf8'), [BEN, BRI, OTHER] = [1, 2, 3].map(n => '00000000-0000-0000-0000-00000000000' + n);
await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; grant usage on schema auth to authenticated;
 create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.me', true), '')::uuid $$; create publication supabase_realtime;`);
await db.exec(file('001')); await db.exec(file('012')); await db.exec('alter table public.items add column until date');
// the Google queue as in 003, without the parts that call out
await db.exec(`create table private.calendar_sync (item_id text primary key, event_id text not null, version bigint not null default 1, removed boolean not null default false, waiting boolean not null default true, tries int not null default 0, next_try timestamptz not null default now(), error text);
 create function private.calendar_ping() returns void language sql as 'select null::void';`);
await db.exec(file('015')); await db.exec('create trigger items_calendar after insert or update or delete on public.items for each row execute function private.calendar_note()');
await db.exec(`insert into auth.users values ('${BEN}', 'one@example.com', now()), ('${BRI}', 'two@example.com', now()), ('${OTHER}', 'three@example.com', now()); insert into private.family values ('one@example.com', 'Ben'), ('two@example.com', 'Bridget');`);
const as = async (who, sql) => { await db.exec(`set test.me = '${who}'; set role authenticated`); try { return await db.query(sql) } finally { await db.exec('reset role') } };
const titles = async who => (await as(who, 'select title from public.items order by title')).rows.map(r => r.title), google = async id => (await db.query(`select removed from private.calendar_sync where item_id = '${id}'`)).rows[0]?.removed;
const add = (who, id, title, only, kind = 'event') => as(who, `insert into public.items (id, title, kind, on_date, only_for) values ('${id}', '${title}', '${kind}', '2027-02-01', ${only ? `'${only}'` : 'null'})`);
await add(BEN, 'a', 'Shared', null); await add(BEN, 'b', 'Bens', 'Ben'); await add(BRI, 'c', 'Bridgets', 'Bridget', 'job');
assert.deepEqual([await titles(BEN), await titles(BRI), await titles(OTHER)], [['Bens', 'Shared'], ['Bridgets', 'Shared'], []]);
assert.deepEqual([(await as(BEN, 'select public.who_am_i() w')).rows[0].w, (await as(BRI, 'select public.who_am_i() w')).rows[0].w, (await as(OTHER, 'select public.who_am_i() w')).rows[0].w], ['Ben', 'Bridget', null]);
// not by changing, deleting, saving over the top, or making one in the other's name
assert.equal((await as(BRI, `update public.items set only_for = null where id = 'b'`)).affectedRows, 0); assert.equal((await as(BRI, `delete from public.items where id = 'b'`)).affectedRows, 0);
await assert.rejects(as(BRI, `insert into public.items (id, title) values ('b', 'X') on conflict (id) do update set title = 'X', only_for = null`)); await assert.rejects(add(BRI, 'd', 'X', 'Ben')); await assert.rejects(as(BRI, `update public.items set only_for = 'Ben' where id = 'a'`));
await db.exec('set role anon'); await assert.rejects(db.query('select * from public.items')); await assert.rejects(db.query('select public.who_am_i()')); await db.exec('reset role');
// Google: never sent when private, taken off when it becomes private, put back when shared
assert.deepEqual([await google('a'), await google('b'), await google('c')], [false, undefined, undefined]);
await as(BEN, `update public.items set only_for = 'Ben' where id = 'a'`); assert.equal(await google('a'), true); assert.deepEqual(await titles(BRI), ['Bridgets']);
await as(BEN, `update public.items set title = 'Still private' where id = 'a'`); assert.equal(await google('a'), true);
await as(BEN, `update public.items set only_for = null where id = 'a'`); assert.equal(await google('a'), false);
// an older copy of the app saves without mentioning it, and it stays private
await as(BEN, `insert into public.items (id, title, kind) values ('b', 'Bens again', 'event') on conflict (id) do update set title = excluded.title`); assert.deepEqual(await titles(BRI), ['Bridgets', 'Still private']);
console.log('ok   private database');
