/* Checks only the money update can read the payments shared over several weeks. Run it the way siri-database.mjs says. */
import assert from 'node:assert/strict'; import fs from 'node:fs';
const { PGlite } = await import(process.env.PGLITE || '@electric-sql/pglite'), db = new PGlite();
await db.exec(`create role anon; create role authenticated; create role service_role; create schema private; grant usage on schema private to authenticated, service_role;
 create table private.fam (yes boolean); insert into private.fam values (true); create table private.pings (n int);
 create function private.is_family() returns boolean language sql security definer as $$ select yes from private.fam $$; create function private.money_ping() returns void language sql as $$ insert into private.pings values (1) $$;
 create function private.calendar_token_ok(p_token text) returns boolean language sql as $$ select p_token = 'right' $$;`);
for (const f of ['017_spread_payments', '018_payments']) await db.exec(fs.readFileSync(new URL(`../supabase/migrations/${f}.sql`, import.meta.url), 'utf8'));
await db.exec(`insert into private.money_spreads (payee, amount, paid_on, starts_on, weeks) values ('Bulk shop', 140, '2027-01-04', '2027-01-04', 10)`);
await assert.rejects(db.exec(`insert into private.money_spreads (payee, amount, paid_on, starts_on, weeks) values ('Bulk shop', 140, '2027-01-04', '2027-01-04', 0)`));
await db.exec(fs.readFileSync(new URL('../supabase/migrations/019_share_button.sql', import.meta.url), 'utf8')); // with a row already there, as on the live one
const ask = async t => (await db.query(`select public.money_spreads('${t}') v`)).rows[0].v;
await db.exec('set role service_role'); assert.deepEqual(await ask('right'), [{ id: 1, tx: null, payee: 'Bulk shop', amount: 140, paid: '2027-01-04', start: '2027-01-04', weeks: 10, months: null, end: '2027-03-14' }]); assert.equal(await ask('wrong'), null);
await db.exec('reset role; set role authenticated'); await assert.rejects(ask('right')); await assert.rejects(db.query('select * from private.money_spreads'));
/* the button in the app: the same days as shareDays() in money.js, one row for a payment however often it's changed */
const share = async (...a) => (await db.query('select public.payment_share($1,$2,$3,$4,$5,$6,$7) v', a)).rows[0].v, rows = async () => { await db.exec('reset role'); const r = (await db.query('select private.spreads_list() v')).rows[0].v.map(x => [x.tx, x.start, x.end]); await db.exec('set role authenticated'); return r };
assert.equal(await share(50, 'Bulk shop', 140, '2027-01-04', 18, 'week', 1), true); assert.deepEqual(await rows(), [[50, '2027-01-04', '2027-05-09']], 'takes over the row put in by hand');
await share(50, 'x'.repeat(200), 140, '2027-01-31', 3, 'month', null); await share(51, 'BP', 9, '2027-01-01', 18, 'week', null); assert.deepEqual(await rows(), [[50, '2027-01-01', '2027-03-31'], [51, '2026-12-28', '2027-05-02']]);
for (const bad of [[52, 'a', 9, '2027-01-01', 0, 'week', null], [52, 'a', 9, '2027-01-01', 25, 'month', null], [52, 'a', -9, '2027-01-01', 2, 'month', null], [52, 'a', 9, '2027-01-01', 2, 'day', null], [52, 'a', 9, '2027-01-01', 2, null, null]]) await assert.rejects(share(...bad), JSON.stringify(bad));
await share(50, 'Bulk', 140, '2027-01-04', null, null, null); assert.equal((await rows()).length, 1); await db.exec('reset role; update private.fam set yes = null; set role authenticated'); assert.equal(await share(51, 'BP', 9, '2027-01-01', null, null, null), false); assert.equal((await rows()).length, 1, 'strangers change nothing');
await db.exec('set role anon'); await assert.rejects(share(51, 'BP', 9, '2027-01-01', null, null, null));
console.log('ok   spreads database');
