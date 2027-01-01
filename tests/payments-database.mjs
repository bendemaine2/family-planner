/* Checks only family, or our own database, can ask for payments. Run it the way siri-database.mjs says. */
import assert from 'node:assert/strict'; import fs from 'node:fs';
const { PGlite } = await import(process.env.PGLITE || '@electric-sql/pglite'), db = new PGlite();
await db.exec(`create role anon; create role authenticated; create role service_role; create schema private; grant usage on schema private to authenticated, service_role; create table private.pings (n int); create table private.fam (yes boolean); insert into private.fam values (true);
 create function private.calendar_token_ok(p_token text) returns boolean language sql as $$ select p_token = 'right' $$;
 create function private.is_family() returns boolean language sql security definer as $$ select yes from private.fam $$;
 create function private.money_ping() returns void language sql as $$ insert into private.pings values (1) $$;`);
for (const f of ['017_spread_payments', '018_payments', '019_share_button']) await db.exec(fs.readFileSync(new URL(`../supabase/migrations/${f}.sql`, import.meta.url), 'utf8'));
await db.exec(`insert into private.money_spreads (payee, amount, paid_on, starts_on, weeks) values ('Bulk shop', 140, '2027-01-04', '2027-01-04', 10)`);
const ask = async a => (await db.query(`select public.payments_start(${a}) v`)).rows[0].v, as = r => db.exec(`reset role; set role ${r}`), pings = async () => { await db.exec('reset role'); return (await db.query('select count(*)::int n from private.pings')).rows[0].n };
await as('authenticated'); assert.equal((await ask('')).spreads[0].payee, 'Bulk shop'); assert.equal(await pings(), 0);
await as('authenticated'); await ask('p_again => true'); assert.equal(await pings(), 1, 'a move brings the totals up to date');
for (const no of ['false', 'null']) { await db.exec(`reset role; update private.fam set yes = ${no}`); await as('authenticated'); assert.equal(await ask('p_again => true'), null); assert.equal(await ask(`'wrong'`), null) }
assert.equal(await pings(), 1, 'a stranger can’t set it off'); await as('service_role'); assert(await ask(`'right'`)); await as('anon'); await assert.rejects(ask(''));
console.log('ok   payments database');
