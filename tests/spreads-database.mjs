/* Checks only the money update can read the payments shared over several weeks. Run it the way siri-database.mjs says. */
import assert from 'node:assert/strict'; import fs from 'node:fs';
const { PGlite } = await import(process.env.PGLITE || '@electric-sql/pglite'), db = new PGlite();
await db.exec(`create role anon; create role authenticated; create role service_role; create schema private; grant usage on schema private to authenticated, service_role;
 create function private.calendar_token_ok(p_token text) returns boolean language sql as $$ select p_token = 'right' $$;`);
await db.exec(fs.readFileSync(new URL('../supabase/migrations/017_spread_payments.sql', import.meta.url), 'utf8'));
await db.exec(`insert into private.money_spreads (payee, amount, paid_on, starts_on, weeks) values ('Bulk shop', 140, '2027-01-04', '2027-01-04', 10)`);
await assert.rejects(db.exec(`insert into private.money_spreads (payee, amount, paid_on, starts_on, weeks) values ('Bulk shop', 140, '2027-01-04', '2027-01-04', 0)`));
const ask = async t => (await db.query(`select public.money_spreads('${t}') v`)).rows[0].v;
await db.exec('set role service_role'); assert.deepEqual(await ask('right'), [{ payee: 'Bulk shop', amount: 140, paid: '2027-01-04', start: '2027-01-04', weeks: 10 }]); assert.equal(await ask('wrong'), null);
await db.exec('reset role; set role authenticated'); await assert.rejects(ask('right')); await assert.rejects(db.query('select * from private.money_spreads'));
console.log('ok   spreads database');
