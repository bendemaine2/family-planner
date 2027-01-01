/* Checks everything that isn't on the page: node tests/logic.mjs */
import assert from 'node:assert/strict'; import fs from 'node:fs';
import { toEvent, firstDate, rule, send } from '../supabase/functions/calendar-copy/google.js';
import { fitsRule, lookFrom, paymentsIn, places, ruleFor, wants } from '../supabase/functions/payments/list.js';
import { summary, firstMonth, track, shareOut, sorter, payFrom, planFrom } from '../supabase/functions/money-refresh/summary.js';
import * as till from '../supabase/functions/receipt/prompt.js';
import * as rec from '../supabase/functions/recipe/prompt.js';
import { clean, almanac, system, ask } from '../supabase/functions/reader/prompt.js';
import { short, same, listed, plan, speech, asTheyAre, MORE } from '../supabase/functions/siri/talk.js';
const js_ = f => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8').replace(/if\(typeof module.*/, ''); // the page loads these two as plain scripts
const shops = new Function(js_('words.js') + js_('shops.js') + ';return{read,shopping,shopFor}')(), { read } = shops, T = '2026-12-29'; // a Tuesday

/* words.js: jobs that weren't done carry over */
{ const { missed, falls } = new Function(js_('words.js') + ';return{missed,falls}')(), job = (date, rep = '', x = {}) => ({ kind: 'job', title: 'x', date, rep, done: false, doneOn: [], skips: [], ...x });
  const days = i => ['2026-12-26', '2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2027-01-04'].filter(k => falls(i, k, T)).map(k => k.slice(5));
  assert.deepEqual(days(job('2026-12-27')), ['12-29'], 'a job from Sunday is on today, and only today'); assert.deepEqual([missed(job('2026-12-27'), T), missed(job(T), T), missed(job('2026-12-30'), T), missed(job(''), T)], ['2026-12-27', '', '', '']);
  assert.deepEqual(days({ ...job('2026-12-27'), kind: 'event' }), ['12-27'], 'events stay put');
  assert.deepEqual(days(job('2026-12-26', '', { done: '2026-12-28T10:00:00' })), ['12-28'], 'done late: on the day it was done'); assert.deepEqual(days(job('2026-12-30', '', { done: '2026-12-28T10:00:00' })), ['12-30'], 'done early: stays on its day');
  const bins = job('2026-12-14', '7'); assert.equal(missed(bins, T), '2026-12-28'); assert.deepEqual(days(bins), ['12-29', '01-04'], 'one late copy, and next week as usual');
  assert.equal(missed(bins, '2027-01-04'), '', 'comes round again: no second copy'); assert.equal(missed({ ...bins, doneOn: ['2026-12-28'] }, T), ''); assert.equal(missed({ ...bins, skips: ['2026-12-28'] }, T), '', 'skipping it never brings back the week before');
  assert.deepEqual(days(job('2026-12-27', '1')), ['12-27', '12-28', '12-29', '12-30', '01-04'], 'a daily job never doubles'); assert.deepEqual([missed(job('2026-08-31', 'm'), T), missed(job('2025-12-20', 'y'), T)], ['2026-11-30', '2026-12-20']); }
/* words.js: spotting something that's already there */
{ const { twin } = new Function(js_('words.js') + ';return{twin}')(), it = (title, x = {}) => ({ id: title + JSON.stringify(x), title, kind: 'job', who: '', date: '', time: '', rep: '', done: false, ...x });
  const mon = it('Water the ferns', { who: 'Ben', date: '2027-01-04', rep: '7' }), has = (d, l = [mon]) => !!twin({ ...d, id: 'new' }, l);
  assert(has(it('Ben to water his ferns', { kind: 'event', date: '2027-01-11', rep: '7' })) && has(it('Water ferns', { date: '2027-01-11' })));
  assert(!has(it('Water the ferns', { date: '2027-01-06', rep: '7' })) && !has(it('Water the roses', { date: '2027-01-04', rep: '7' })) && !has(it('Water the ferns', { who: 'Bridget', date: '2027-01-04', rep: '7' })));
  const am = it('Feed the cat', { date: '2027-01-04', rep: '1', time: '08:00' }); assert(!has(it('Feed the cat', { date: '2027-01-04', rep: '1', time: '18:00' }), [am]) && has(it('Feed the cat', { date: '2027-01-05', time: '08:00' }), [am]));
  assert(has(it('Buy a hook'), [it('Buy hook')]) && !has(it('Buy a hook'), [it('Buy hook', { done: '2026-12-01' })]) && !has(it('To the'), [it('For my')])); }

/* words.js: the simple rules used when Claude can't be reached */
const w = t => { const o = read(t, T); return [o.title, o.kind, o.date, o.time, o.rep].join('|') };
assert.equal(w('Swimming every Friday at 4pm'), 'Swimming|event|2027-01-01|16:00|7');
assert.equal(w('swimming is every saturday at 0830 starting again from 09 jan').split('|').slice(1).join('|'), 'event|2027-01-09|08:30|7');
assert.equal(read('Bridget to call the dentist tomorrow', T).who, 'Bridget');

/* shops.js */
const names = l => l && l.map(x => x.name).join(), past = [{ name: 'Vanilla ice cream', shop: 'Woolworths', section: '', chosen: true }, { name: 'Milk', shop: 'Harris Farm', section: 'Dairy' }], at = n => shops.shopFor(n, past).shop;
assert.equal(names(shops.shopping('milk, eggs and bread')), 'Milk,Eggs,Bread'); assert.equal(shops.shopping('Buy nappies on Wednesday'), null); assert.equal(shops.shopping('Tea party'), null);
assert.deepEqual(['Chocolate ice cream', 'milk', 'Thickened cream', 'Birthday candles', 'Salmon'].map(at), ['Woolworths', 'Harris Farm', 'Aldi', 'Woolworths', 'Harris Farm']);
assert.equal(read('Swim on sun', T).date, '2027-01-03'); assert.equal(read('Pack sun cream', T).date, '');
{ const C = 'Chemist Warehouse', all = (l, shop) => l.forEach(n => assert.equal(at(n), shop, n));
  all(['Wet wipes', 'Baby wipes', 'Nappy cream', "Kids' Panadol", 'Kids panadol', "Children's ibuprofen", 'Skin care', 'Moisturiser', 'Sun lotion', 'Sunscreen', 'Vitamins', 'Vitamin D', 'Hand cream'], C);
  all(['Kitchen wipes', 'Hand soap', 'Shampoo', 'Dishwasher tablets', 'Olive oil', 'Sour candy'], 'Woolworths'); all(['Nappies', 'Formula', 'Thickened cream', 'Butter'], 'Aldi');
  for (const t of ['wet wipes', 'nappy cream', 'kids panadol', 'sun lotion', 'vitamins', 'add wet wipes to the shopping list']) assert.deepEqual(shops.shopping(t)?.map(x => x.shop), [C], t);
  assert.equal(names(shops.shopping('wet wipes, nappy cream, sun lotion and vitamins')), 'Wet wipes,Nappy cream,Sun lotion,Vitamins');
  const moved = [{ name: 'Nappy cream', shop: 'Aldi', section: 'Baby', chosen: true }], put = n => shops.shopFor(n, moved).shop;
  assert.deepEqual([put('Thickened cream'), put('Nappy cream'), shops.shopFor('Cream', [{ ...moved[0], shop: C }]).shop], ['Aldi', 'Aldi', 'Aldi'], 'nappy cream never moves the cooking kind') }

/* kids.js: ages, birthdays and whose thing it is */
const k = new Function(js_('words.js') + js_('kids.js') + ';return{age,birthday,named,kidsOf}')(), pair = [{ id: 'a', name: 'Robin', also: 'Rob, Bobbin' }, { id: 'b', name: 'Zoë', also: '' }];
assert.deepEqual(['2026-12-10', '2026-11-30', '2025-02-28', '2023-12-29', '2020-06-30', '2027-01-01', ''].map(b => k.age(b, T)), ['2 weeks', '4 weeks', '22 months', '3 years', '6 years, 5 months', '', '']);
assert.deepEqual(['2020-12-29', '2020-12-28', '2026-12-29', '2026-03-01'].map(b => Object.values(k.birthday(b, T)).join()), ['2026-12-29,6', '2027-12-28,7', '2027-12-29,1', '2027-03-01,1']);
assert.deepEqual(['Rob’s party', 'Robins in the garden', 'zoë and bobbin swim', 'Rob a bank', 'Zoëtrope'].map(t => k.named(t, pair).join()), ['a', '', 'a,b', 'a', '']);
assert.deepEqual([k.kidsOf({ title: 'Robin', kids: ['b', 'gone'] }, pair), k.kidsOf({ title: 'Robin', kids: [] }, pair)], [['b'], []]);

/* reader: what we accept from Claude */
const it = x => ({ type: 'event', title: 'dentist', amount: '', who: '', date: '2027-01-05', last_day: '', start: '15:00', end: '', repeats: 'never', do_first: false, big: false, notes: '', check: '', ...x }), one = (x, text) => clean({ items: [it(x)] }, T, text).items[0];
assert.equal(one({}, 'dentist at 3').time, '15:00'); assert.equal(one({}, 'dentist on tuesday').time, '', 'a time nobody said is dropped');
assert.equal(one({ date: '2027-02-31' }, '3').kind ?? one({ date: '2027-02-31' }, '3').type, 'job'); assert.equal(one({ date: '2026-12-01' }, '3').check, 'This day has already passed');
assert.deepEqual(clean({ items: [it({ type: 'shopping', title: 'milk', shop: 'Nowhere', section: 'x', shop_named: true })] }, T).items[0], { type: 'shopping', title: 'Milk', amount: '', check: '', shop: 'Woolworths', section: '', named: false });
assert.equal(clean({ items: [it({ type: 'shopping', title: 'wet wipes', shop: 'Chemist Warehouse', section: 'Baby' })] }, T).items[0].shop, 'Chemist Warehouse');
assert(almanac(T).includes('Thu 2027-01-07')); assert(/"next Thursday" is 2027-01-07; "Thursday week" is 2027-01-07/.test(system(T, '', '', '')));
await assert.rejects(ask({ text: 'x', today: T, key: 'k' }, async () => new Response('{"error":{"message":"Your credit balance is too low"}}', { status: 400 })), e => e.reason === 'credit');

/* the Google copy */
const tz = 'Australia/Sydney', b = { id: 'x', title: 'T', kind: 'event', who: '', on_date: '2027-01-22', start_time: null, end_time: null, repeats: '', notes: '', skips: [] };
assert.equal(toEvent(b, tz).end.date, '2027-01-23'); assert.equal(toEvent({ ...b, start_time: '23:30:00' }, tz).end.dateTime, '2027-01-23T00:30:00'); assert.equal(toEvent({ ...b, until: '2027-01-25' }, tz).end.date, '2027-01-26');
assert.deepEqual(toEvent({ ...b, start_time: '19:30:00', repeats: '7', skips: ['2027-01-29'] }, tz).recurrence, ['RRULE:FREQ=WEEKLY', 'EXDATE;TZID=Australia/Sydney:20270129T193000']);
assert.equal(rule('1', '2027-01-01'), 'RRULE:FREQ=DAILY'); assert.equal(rule('m', '2027-01-31'), 'RRULE:FREQ=MONTHLY;BYMONTHDAY=28,29,30,31;BYSETPOS=-1');
assert.equal(firstDate({ ...b, on_date: '2026-12-28', repeats: '7' }, { start: { date: '2026-06-29' }, recurrence: ['x'] }), '2026-06-29');
for (const [event_id, want] of [['fam12', '2027-01-09'], ['abc', '2027-01-02']]) { // events the app made move with it; older Google ones keep their past
  let sent; await send({ event_id, removed: false, item: { ...b, on_date: '2027-01-09', start_time: '08:30:00', repeats: '7' } }, { calendar: 'c', timezone: tz, token: 't', email: 'e' }, async (u, o) => { if (o.method === 'PATCH') sent = JSON.parse(o.body); return new Response(JSON.stringify({ start: { dateTime: '2027-01-02T08:30:00+11:00' }, recurrence: ['RRULE:FREQ=WEEKLY'] })) });
  assert.equal(sent.start.dateTime.slice(0, 10), want);
}

/* the money summary */
assert.equal(firstMonth('2026-12-28'), '2025-01'); assert.equal(firstMonth('2027-01-03'), '2025-07');
const cats = [{ id: 1, title: 'Controllable Essentials', children: [{ id: 2, title: 'Groceries', children: [] }] }, { id: 3, title: 'Discretionary', children: [] }], tx = (date, amount, id) => ({ date, amount, payee: 'Shop', category: id ? { id } : null, transaction_account: { id: 9 } });
const m = summary({ txs: [tx('2026-12-02', -100, 2), tx('2026-12-03', 20, 2), tx('2026-11-05', 500), tx('2026-12-04', -30)], cats, accounts: [{ id: 9, current_balance: 1000 }], asof: '2026-12-29' }), g = m.out.find(c => c.name === 'Groceries');
assert.equal(g.group, 'Essentials'); assert.equal(g.m.at(-1), 80, 'a refund comes off the spending'); assert.equal(m.in.m.at(-2), 500); assert.equal(m.out.find(c => c.name === 'Not sorted yet').m.at(-1), 30); assert.equal(m.cash.at(-2).v, 1110);
/* each category against its budget and last year, over the period its budget is set to */
{ const pays = [], sort = sorter(cats.concat({ id: 5, title: 'Fixed', children: [{ id: 6, title: 'Power', children: [] }] })), plan = (id, date, amount, repeat_type = 'monthly', repeat_interval = 1) => ({ category: { id }, date, amount: -amount, repeat_type, repeat_interval });
  const pay = (name, group, date, out) => pays.push({ name, group, date, out }), go = (events, asof, rolls = {}) => Object.fromEntries(track({ spend: pays, events, sort, asof, rolls }).map(c => [c.name, c]));
  for (let m = 1; m <= 12; m++) { const d = '2026-' + String(m).padStart(2, '0'); pay('Groceries', 'Essentials', d + '-05', 100); pay('Groceries', 'Essentials', d + '-20', 500); pay('Power', 'Fixed', d + '-01', 30) }
  pay('Groceries', 'Essentials', '2027-01-04', 80); pay('Power', 'Fixed', '2026-12-31', 7);
  let g = go([plan(2, '2027-01-01', 400)], '2027-01-10').Groceries;
  assert.deepEqual([g.spent, g.then, g.budget, g.start, g.end], [80, 100, 400, '2027-01-01', '2027-01-31'], 'month to date, beside the average month last year to the same day');
  assert.equal(go([plan(2, '2027-01-01', 400)], '2027-01-31').Groceries.then, 600, 'a short month counts whole, and never runs into the next');
  g = go([plan(2, '2027-01-01', 900, 'monthly', 3)], '2027-02-10').Groceries; assert.deepEqual([g.n, g.end, g.then], [3, '2027-03-31', 700], 'every three months');
  g = go([plan(2, '2027-01-01', 5000, 'yearly')], '2027-02-10').Groceries; assert.deepEqual([g.n, g.end, g.then], [12, '2027-12-31', 700]);
  g = go([plan(2, '2026-12-20', 20, 'weekly'), plan(2, '2027-01-07', 150)], '2027-01-08').Groceries; assert.deepEqual([g.unit, g.budget, g.end], ['month', 150, '2027-02-06'], 'a new budget takes over from the old one');
  const none = go([plan(2, '2027-01-01', 400, 'once')], '2027-01-10'); assert(!('budget' in none.Groceries) && none.Power.then === 30 && none.Power.spent === 0, 'no budget: this month, and no target');
  /* a weekly budget that rolls: nothing from before its first week comes in */
  pays.length = 0; for (const [d, n] of [['2026-12-22', 999], ['2026-12-29', 10], ['2027-01-05', 95], ['2027-01-12', 20]]) pay('Groceries', 'Essentials', d, n);
  const weeks = [['2026-12-20', 120], ['2026-12-28', 50], ['2027-01-04', 50], ['2027-01-11', 50], ['2027-01-18', 50]].map(([d, n]) => plan(2, d, n, 'weekly')), at = (d, r = { Groceries: '2026-12-28' }) => { const c = go(weeks, d, r).Groceries; return [c.spent, c.set, c.carry, c.budget] };
  assert.deepEqual([at('2027-01-01'), at('2027-01-04'), at('2027-01-13'), at('2027-01-13', {})], [[10, 50, 0, 50], [0, 50, 40, 90], [20, 50, -5, 45], [20, 50, 0, 50]], 'unspent adds, overspent comes off');
  assert.deepEqual([payFrom('2027-01-02'), payFrom('2026-08-01')], ['2024-07-01', '2024-01-01'], 'the year before last, whichever month it starts'); assert.deepEqual([payFrom('2031-03-01'), planFrom('2029-03-01')], ['2026-12-28', '2026-12-28'], 'always reaches back to where the rollover began');
  const all = summary({ txs: [tx('2026-12-28', -30, 2)], cats, accounts: [], asof: '2027-01-02', events: [plan(3, '2027-01-01', 700, 'yearly')] }); assert.deepEqual(all.track.map(c => [c.name, c.budget]), [['Discretionary', 700]], 'a budget shows before anything is spent') }
/* one payment shared over several weeks */
{ const big = [{ payee: 'BULK SHOP 12', name: 'Groceries', group: 'Essentials', date: '2027-01-06', out: 140 }, { payee: 'Bulk shop', name: 'Groceries', group: 'Essentials', date: '2027-01-07', out: 140 }], rule = { payee: 'bulk shop', amount: 140, paid: '2027-01-04', start: '2027-01-04', end: '2027-03-14', weeks: 10, id: 1, tx: null };
  const l = shareOut(big, [rule]); assert.deepEqual([l.length, l.filter(x => x.shared).length, l[0].out, l[69].date], [71, 70, 2, '2027-03-14'], 'used once, so a second order the same counts whole');
  assert.equal(Math.round(l.reduce((s, x) => s + x.out, 0)), 280, 'nothing lost'); for (const x of [{ amount: 141 }, { payee: 'other' }, { paid: '2027-02-04' }]) assert.equal(shareOut(big, [{ ...rule, ...x }]).length, 2);
  const s = asof => summary({ txs: [{ ...tx('2027-01-06', -140, 2), payee: 'Bulk shop' }], cats, accounts: [], asof, spreads: [rule], events: [{ category: { id: 2 }, date: asof.slice(0, 8) + '01', amount: -100, repeat_type: 'monthly', repeat_interval: 1 }] }), t = a => { const c = s(a).track[0]; return [c.spent, c.later, c.until] };
  assert.deepEqual([t('2027-01-10'), t('2027-01-31'), t('2027-02-28'), t('2027-03-31')], [[14, 126, '2027-03-14'], [56, 84, '2027-03-14'], [56, 28, '2027-03-14'], [28, undefined, undefined]], 'each month takes its share');
  assert.equal(s('2027-01-31').out[0].m.at(-1), 140, 'the month totals still show what left the bank') }
{ const { going, period, byNow } = new Function(js_('words.js') + js_('money.js') + ';return{going,period,byNow}')(), c = (spent, x = {}) => ({ spent, budget: 300, unit: 'month', n: 1, start: '2027-01-01', end: '2027-01-30', ...x });
  assert.deepEqual([going(c(50), '2027-01-03'), going(c(31), '2027-01-03'), going(c(30), '2027-01-03'), going(c(70), '2027-01-03'), going(c(301), '2027-01-30'), going(c(300), '2027-01-30'), going(c(0, { budget: -5 }), '2027-01-03'), going(c(9, { budget: undefined }), '2027-01-03')], ['near', 'near', 'fine', 'ahead', 'over', 'fine', 'over', '']);
  assert.deepEqual([byNow(c(0), '2027-01-10'), byNow(c(0), '2027-01-30'), byNow(c(0, { budget: -5 }), '2027-01-10')], [100, 300, 0], 'the share of the budget up to today');
  assert.deepEqual([c(0, { end: '2027-01-31' }), c(0, { n: 3, end: '2027-03-31' }), c(0, { n: 12, end: '2027-12-31' }), c(0, { start: '2027-01-07', end: '2027-02-06' }), c(0, { unit: 'week', start: '2027-01-03', end: '2027-01-09' })].map(period), ['This month', 'These 3 months, to 31 March', 'This year', 'This month, to 6 February', 'This week, Sunday to Saturday']) }
/* the payments under a category: the same ones its total is made of, dearest first */
{ const cats = [{ id: 1, title: 'Controllable Essentials', children: [{ id: 2, title: 'Groceries', children: [{ id: 4, title: 'Market', children: [] }] }] }, { id: 3, title: 'Discretionary', children: [{ id: 5, title: 'Fun', children: [] }] }, { id: 7, title: 'Income and Transfers', children: [{ id: 8, title: 'Income', children: [] }, { id: 9, title: 'Transfers', is_transfer: true, children: [] }] }];
  const T = (id, date, amount, cat, x = {}) => ({ ...tx(date, amount, cat), id, ...x }), rule = { payee: 'bulk', amount: 140, paid: '2027-01-04', start: '2027-01-04', end: '2027-03-14', weeks: 10, id: 1, tx: null }, asof = '2027-01-10', start = '2027-01-01', spreads = [rule];
  const txs = [T(1, '2027-01-02', -20, 2), T(2, '2027-01-03', -90.5, 4), T(3, '2027-01-05', 15, 2), T(4, '2026-12-31', -500, 2), T(5, '2027-01-06', -140, 2, { payee: 'Bulk shop' }), T(6, '2027-01-06', -70, 5), T(7, '2027-01-06', -33, 9), T(8, '2027-01-07', -12), T(9, '2027-01-07', 900), T(10, '2027-01-07', -44, 2, { is_transfer: true })];
  const list = (name, group, x = {}) => paymentsIn({ txs, cats, name, group, start, asof, spreads, ...x }), g = list('Groceries', 'Essentials');
  assert.deepEqual(g.map(p => [p.id, p.amount, p.counted]), [[5, 140, 14], [2, 90.5, undefined], [1, 20, undefined], [3, -15, undefined]]);
  const t = summary({ txs, cats, accounts: [], asof, spreads }).track; for (const c of t) assert.equal(Math.round(list(c.name, c.group).reduce((s, p) => s + (p.counted ?? p.amount), 0)), c.spent, c.name); assert.equal(t.length, 3);
  assert.deepEqual(list('Not sorted yet', 'Discretionary').map(p => [p.id, p.cat]), [[8, null]], 'money in with no category is not spending');
  assert.deepEqual(list('Groceries', 'Essentials', { start: '2027-02-01', asof: '2027-02-28' }).map(p => [p.id, p.counted]), [[5, 56]], 'a shared payment shows in later months too'); assert.deepEqual([lookFrom('2027-02-01', spreads), lookFrom('2027-06-01', spreads)], ['2026-12-25', '2027-06-01']);
  assert.deepEqual(places(cats).map(p => [p.id, p.name, p.group]), [[5, 'Fun', 'Discretionary'], [2, 'Groceries', 'Essentials'], [4, 'Market (Groceries)', 'Essentials']], 'no headings, income or transfers');
  assert.deepEqual(wants({ move: { id: 5, to: 2 } }, asof), { move: { id: 5, to: 2 } }); assert(wants({ move: { id: 5, to: null } }, asof)); assert(wants({ name: 'Groceries', group: 'Essentials', start }, asof));
  for (const bad of [null, {}, { move: { id: '5/../me', to: 2 } }, { move: { id: 5 } }, { name: 'x', group: 'y', start: '2027-01-11' }, { name: 'x', group: 'y', start: '2020-01-01' }, { name: 'x', group: 'y', start: '2027-01-01&x=1' }]) assert.equal(wants(bad, asof), null, JSON.stringify(bad)) }
/* shared by its id: still found once the bank has settled the name and amount, and only the one tapped */
{ const pays = [['a', 140, 1], ['b', 140, 2], ['SETTLED', 141, 3]].map(([payee, out, id]) => ({ id, payee, out, date: '2027-01-06' })), x = { id: 9, payee: 'b', amount: 140, paid: '2027-01-06', start: '2027-01-01', end: '2027-03-31', months: 3 };
  const got = l => [...new Set(shareOut(pays, l).filter(s => s.shared).map(s => s.id))]; assert.deepEqual([got([{ ...x, tx: 1 }]), got([{ ...x, tx: 3 }]), got([{ ...x, tx: 77 }]), got([x, { ...x, tx: 2, id: 8 }])], [[1], [3], [2], [2]]);
  const was = { payee: 'b', amount: 140, paid: '2027-01-06', start: '2027-01-04', weeks: 2 }; assert.equal(shareOut(pays, [was]).filter(s => s.shared).at(-1).date, '2027-01-17', 'works before the database step too'); assert.equal(lookFrom('2027-01-17', [was]), '2026-12-27');
  const s = shareOut(pays.slice(2), [{ ...x, tx: 3 }]); assert.deepEqual([s.length, Math.round(s.reduce((n, t) => n + t.out, 0))], [90, 141], 'the settled amount is what counts') }
/* spending so far beside the two years before, and the balance day by day */
{ const at = (date, amount, id, acc, x = {}) => ({ ...tx(date, amount, id), transaction_account: { id: acc }, ...x }), cats2 = [...cats, { id: 7, title: 'Money in', children: [{ id: 8, title: 'Income', children: [] }] }, { id: 9, title: 'Transfers', is_transfer: true, children: [] }];
  const txs = [at('2024-07-03', -10, 2, 1), at('2025-01-02', -20, 2, 1), at('2025-01-03', -999, 2, 1), at('2025-12-30', -40, 2, 1), at('2026-01-02', -5, 2, 1), at('2026-12-15', 3000, 8, 1), at('2026-12-16', 5000, 9, 2), at('2026-12-18', -5000, 9, 1), at('2026-12-20', -300, 2, 1), at('2026-12-29', 2000, 8, 1), at('2026-12-30', 60, 8, 1), at('2027-01-01', -100, 2, 1)];
  const s = summary({ txs, cats: cats2, accounts: [{ id: 1, current_balance: 400 }, { id: 2, current_balance: 9000 }], asof: '2027-01-02' });
  assert.deepEqual(s.sofar, { jan: [100, 5, 20], jul: [400, 45, 30] }, 'the same dates each year'); assert.deepEqual(summary({ txs: txs.slice(3), cats: cats2, accounts: [], asof: '2027-01-02' }).sofar, { jan: [100, 5, null], jul: [400, null, null] }, 'no figure where the records don’t reach');
  const on = k => s.days.v[(Date.parse(k) - Date.parse(s.days.from)) / 864e5]; assert.equal(s.days.from, '2026-01-01'); assert.equal(s.days.v.length, 367);
  assert.deepEqual(['2027-01-02', '2026-12-31', '2026-12-28', '2026-12-17', '2026-12-14'].map(on), [9400, 9500, 7440, 7740, 4740], 'a move between their own accounts never shows as extra money'); assert.equal(s.cash.at(-2).v, on('2026-12-31'), 'agrees with the month ends');
  const { highs } = new Function(js_('words.js') + js_('money.js') + ';return{highs}')(); assert.deepEqual(highs(s.days).map(h => [h.name, h.d.getDate(), h.v]), [['December', 29, 9440]], 'a small payment in isn’t a pay day, and January waits for its own pay');
  const h = highs({ from: '2026-11-01', v: Array.from({ length: 60 }, (_, i) => i), pay: [3, 20, 40] }); assert.deepEqual(h.map(x => [x.name, x.v, x.was?.v ?? null]), [['November', 20, null], ['December', 40, 20]]); assert.deepEqual(highs(undefined), []) }
{ const { shareDays, ruleWords } = new Function(js_('words.js') + js_('money.js') + ';return{shareDays,ruleWords}')();
  assert.deepEqual([['2027-01-01', 18, 'week'], ['2027-01-03', 1, 'week'], ['2027-01-31', 3, 'month'], ['2027-11-30', 4, 'month']].map(([d, n, unit]) => shareDays(d, { n, unit })), [['2026-12-28', '2027-05-02'], ['2026-12-28', '2027-01-03'], ['2027-01-01', '2027-03-31'], ['2027-11-01', '2028-02-29']]);
  assert.deepEqual(['CORNER  MARKET 9518', 'Made-up Shop - Receipt 12', 'SQ *THE BAKERY', 'Cut Shop86', '12345678', 'City Fuel xx3917 CARD'].map(ruleWords), ['CORNER MARKET', 'Made-up Shop', 'SQ *THE BAKERY', 'Cut Shop', '12345678', 'City Fuel']);
  const rules = [['CITY FUEL', 1], ['Corner Market', 2]].map(([payee_matches, id]) => ({ payee_matches, id })), id = p => ruleFor(rules, p)?.id; assert.deepEqual([id('City Fuel 12'), id('SQ *CORNER-MARKET'), id('City Cafe'), id('')], [1, 2, undefined, undefined]); assert(!fitsRule('**', 'x') && !fitsRule('Aldi', 'Corner Market'));
  const m = rule => wants({ move: { id: 5, to: 2, rule } }, '2027-01-10'); assert.deepEqual(m(' Corner  Market ').move.rule, 'Corner Market'); for (const bad of ['', 'ab', 7, 'x'.repeat(81)]) assert.equal(m(bad), null); assert.equal(wants({ move: { id: 5, to: null, rule: 'Corner' } }, '2027-01-10'), null) }
/* recipes */
{ const m = new Function(js_('words.js') + js_('shops.js') + js_('meals.js') + ';return{addUp,fromLines,toLines,needs,search,SHOPS,SECTIONS}')();
  assert.deepEqual([['500g', '250 g'], ['1 tbsp', '2 tbsp'], ['1', ''], ['½ cup', '1 1/2 cups'], ['2', '400g'], ['1 tin', '2 tins'], ['a handful', '1'], ['1kg', '500g'], ['600ml', '400ml']].map(x => m.addUp(...x)), ['750g', '3 tbsp', '1', '2 cups', '2 + 400g', '3 tins', 'a handful + 1', '1.5kg', '1L']);
  const l = [{ name: 'Mince', amount: '500g', shop: 'Aldi', section: 'Dairy', staple: false }, { name: 'Salt', amount: '', shop: '', section: '', staple: true }];
  assert.deepEqual(m.fromLines(m.toLines(l), l), l, 'changing nothing changes nothing'); assert.deepEqual(m.fromLines('- 2 onions\n\nEggs, 6\neggs').map(i => i.name + '|' + i.amount), ['Onions|2', 'Eggs|6']);
  const n = m.needs([{ name: 'A', ingredients: l }, { name: 'B', ingredients: [{ ...l[0], amount: '250g' }, { name: 'Rice', amount: '1 cup' }] }]); assert.deepEqual(n.map(i => [i.name, i.amount, i.from.length]), [['Mince', '750g', 2], ['Rice', '1 cup', 1], ['Salt', '', 1]]);
  const book = [['Lentil soup', 'Carrots', 'Chicken stock'], ['Chicken and leek pie', 'Leeks'], ['Crème brûlée', 'Eggs']].map(([name, ...i]) => ({ name, ingredients: i.map(name => ({ name })) })), look = t => m.search(book, t).map(r => r.name[0] + r.name.at(-1));
  assert.deepEqual(['chicken', 'pie chick', 'carrot', 'tomatoes', 'creme', ' ', 'arrot', 'egg'].map(look), [['Ce', 'Lp'], ['Ce'], ['Lp'], [], ['Ce'], ['Lp', 'Ce', 'Ce'], [], ['Ce']]);
  assert.deepEqual([[...rec.SHOPS].sort(), rec.SECTIONS], [[...m.SHOPS].sort(), m.SECTIONS], 'the same lists as shops.js') }
const dish = rec.clean({ name: ' Tacos ', ingredients: [{ name: 'mince, lean', amount: '500g', shop: 'Nowhere', section: 'x', staple: 'yes' }, { name: 'Mince lean' }, { name: '' }], method: ['Fry.', ''] });
assert.deepEqual(dish, { name: 'Tacos', serves: '', ingredients: [{ name: 'Mince lean', amount: '500g', shop: '', section: '', staple: false }], method: 'Fry.', note: '' }); assert.equal(rec.clean(null).ingredients.length, 0);
assert(rec.pictures(['/9j/AAAA'])); for (const bad of [[], 'x', ['iVBORw0KGgo'], Array(9).fill('/9j/AAAA')]) assert.equal(rec.pictures(bad), null);
await assert.rejects(rec.ask({ images: ['/9j/AAAA'], shops: {}, key: 'k' }, async () => new Response('{"stop_reason":"max_tokens"}')), e => e.reason === 'busy');
/* receipts: which payment one belongs to, adding up what was bought, and what Claude read */
{ const m = new Function(js_('words.js') + js_('shops.js') + js_('meals.js') + js_('money.js') + js_('receipts.js') + ';return{pairUp,bought,offBy,isTwin,TYPES}')(), I = (name, amount, type = 'Pantry', qty = 1) => ({ name, amount, type, qty, size: '' });
  const R = (id, shop, bought_on, total, x = {}) => ({ id, shop, bought_on, total, items: [], payment: null, payee: '', paid: null, ...x }), P = (id, payee, date, amount) => ({ id, payee, date, amount }), pairs = (r, p) => [...m.pairUp(r, p)].map(([k, v]) => k + v.id);
  assert.deepEqual(pairs([R('a', 'Corner Market', '2027-01-04', 20), R('b', 'Corner Market', '2027-01-04', 20)], [P(1, 'CORNER MARKET 12', '2027-01-06', 20), P(2, 'Corner Market', '2027-01-04', 20), P(3, 'Corner Market', '2027-01-05', 20)]), ['1a', '2b'], 'each receipt is used once');
  for (const p of [P(1, 'Toy Shop', '2027-01-04', 20), P(1, 'Corner Market', '2027-01-04', 20.01), P(1, 'Corner Market', '2027-01-16', 20), P(1, 'Corner Market', '2026-12-30', 20), P(1, 'Corner Market', '2027-01-04', -20)]) assert.deepEqual(pairs([R('a', 'Corner Market', '2027-01-04', 20)], [p]), [], JSON.stringify(p));
  const from = R('a', 'Market', '2027-01-04', 18, { payment: 9, payee: 'CNR MKT 12', paid: 20 }); assert.deepEqual([pairs([from], [P(9, 'Renamed', '2027-01-04', 20)]), pairs([from], [P(10, 'Cnr Mkt 12', '2027-01-05', 20)])], [['9a'], ['10a']], 'found again after the bank gives it a new number');
  const rs = [R('a', 'Market', '2027-01-04', 0, { items: [I('Rice', 4), I('Crème', 3, 'Dairy and eggs'), I('Voucher', -2, 'Other')] }), R('b', 'Big Shop', '2027-01-09', 0, { items: [I('rice', 9.1, 'Pantry', 2)] }), R('c', 'Market', '2026-12-01', 0, { items: [I('Rice', 99)] })], b = m.bought(rs, '2027-01-01');
  assert.deepEqual([b.total, b.types.map(t => [t.type, t.total]), b.types[0].items.map(i => [i.name, i.total, i.buys.map(x => x.date)])], [14.1, [['Pantry', 13.1], ['Dairy and eggs', 3], ['Other', -2]], [['Rice', 13.1, ['2027-01-09', '2027-01-04']]]]);
  assert.deepEqual(['creme', 'big rice', 'dairy', 'nope'].map(q => m.bought(rs, '2027-01-01', q).total), [3, 9.1, 3, 0]);
  const sum = total => m.offBy({ total, items: [I('A', .1), I('B', .2)] }); assert.equal(sum(.3), ''); assert(sum(1).includes('$0.70 less')); assert(sum(.1).includes('$0.20 more'));
  assert(m.isTwin(R('n', 'market', '2027-01-04', 0), rs)); assert(!m.isTwin(rs[0], rs)); assert.deepEqual(till.TYPES, m.TYPES, 'the same list in both places') }
{ const T = '2027-01-10', c = till.clean({ shop: ' Market ', date: '2027-01-09', total: 12.345, items: [{ name: 'oats', size: '1kg', qty: 0, amount: 4.499, type: 'x' }, { name: '' }, { name: 'Voucher', size: '', qty: 1, amount: -2, type: 'Other' }, { name: 'Odd', qty: 1.5, amount: 'free', type: 'Pantry' }], note: '' }, T);
  assert.deepEqual(c, { shop: 'Market', date: '2027-01-09', total: 12.35, note: '', items: [{ name: 'Oats', size: '1kg', qty: 1, amount: 4.5, type: 'Other' }, { name: 'Voucher', size: '', qty: 1, amount: -2, type: 'Other' }, { name: 'Odd', size: '', qty: 1, amount: 0, type: 'Pantry' }] });
  assert.deepEqual(['2027-01-11', '2027-02-30', '2019-01-01', '9/1/27', null].map(date => till.clean({ date }, T).date), Array(5).fill(''), 'not a day it could have been'); assert.deepEqual(till.clean(null, T), { shop: '', date: '', total: 0, items: [], note: '' });
  assert.deepEqual(till.clean({ items: [{ name: 'Oats', amount: 9.1, type: 'Pantry' }, { name: 'Special', amount: -2, saving: true }, { name: 'Extra', amount: -.1, saving: true }, { name: 'Voucher', amount: -5, saving: false }] }, T).items.map(i => [i.name, i.amount]), [['Oats', 7], ['Voucher', -5]], 'a saving comes off the item above'); assert.equal(till.clean({ items: [{ name: 'Special', amount: -2, saving: true }] }, T).items.length, 1);
  assert.deepEqual(till.names(['Milk', ' Milk', 5, '', 'x\ny']), ['Milk', 'x y']); assert.deepEqual(till.names('no'), []);
  const sent = []; await till.ask({ images: ['/9j/AAAA'], known: ['Halva'], today: T, key: 'k' }, async (u, o) => { sent.push(JSON.parse(o.body)); return new Response(JSON.stringify({ stop_reason: 'end_turn', content: [{ type: 'text', text: '{}' }] })) }); assert(sent[0].system.includes('Halva') && sent[0].system.includes(T) && sent[0].messages[0].content[0].source.data === '/9j/AAAA');
  await assert.rejects(till.ask({ images: ['/9j/AAAA'], today: T, key: 'k' }, async () => new Response('{"stop_reason":"max_tokens"}')), e => e.reason === 'busy') }
/* Siri: the back-and-forth */
assert.deepEqual(['', 'No', 'no thanks.', 'That’s all, thank you', 'nope, all good', 'Yes that’s right'].map(short), Array(6).fill('end'));
assert.deepEqual(['yes', 'Yes please'].map(short), ['more', 'more']); assert.deepEqual(['No, make it four', 'no milk', 'that’s not right', 'dentist Friday', 'done the bins'].map(short), Array(5).fill(''));
{ const js = new Function(js_('shops.js') + ';return same')(); for (const x of ['Eggs', 'berries', 'Tomatoes', 'Glass', "Panetta's"]) assert.equal(same(x), js(x), 'the same rule as shops.js') }
let id = 0; const newId = () => 'n' + ++id, turn = (x, more = {}, text = 'at 3') => clean({ items: x, reply: '', remove: [], finished: false, ...more }, T, text), n = (k, x) => it({ n: k, ...x }), buyIt = (title, x = {}) => n(0, { type: 'shopping', title, shop: 'Aldi', section: 'Dairy', shop_named: false, ...x });
const store = [{ id: 's1', name: 'Eggs', amount: '', shop: "Panetta's", section: 'Bakery', needed: false, chosen: false }];
const p1 = plan(turn([buyIt('egg'), buyIt('halva'), n(0)]), [], store, newId);
assert.deepEqual(p1.shopping.map(s => [s.id, s.shop, s.needed]), [['s1', "Panetta's", true], ['n1', 'Aldi', true]], 'a thing bought before keeps its shop'); assert.equal(p1.items[0].start_time, '15:00');
assert.equal(speech(p1, { today: T }), `On the shopping list: Eggs and Halva. On the calendar: Dentist, Tuesday 5 January at 3 pm. ${MORE}`);
const now = p => p.made.map(m => ({ ...m, row: p.items.find(i => i.id === m.id) || p.shopping.find(i => i.id === m.id) })), made = now(p1), have = [{ ...store[0], needed: true }, p1.shopping[1]];
assert.deepEqual(listed(made).map(m => [m.n, m.title]), [[1, 'Eggs'], [2, 'Halva'], [3, 'Dentist']]);
const p2 = plan(turn([n(3, { start: '16:00' })]), made, have, newId); assert.deepEqual([p2.items.length, p2.items[0].id, p2.items[0].start_time, p2.shopping.length, p2.drop.length], [1, p1.items[0].id, '16:00', 0, 0], 'a correction changes the same event');
assert.match(speech(p2, { today: T }), /^Changed to: Dentist, Tuesday 5 January at 4 pm\./);
const p3 = plan(turn([], { remove: [1, 2, 9] }), made, have, newId); assert.deepEqual([p3.shopping[0].needed, p3.drop, p3.made.length], [false, ['n1'], 1], 'taking off a thing that was there before puts it back, never deletes it');
const p4 = plan(turn([n(2, { type: 'shopping', title: 'Tahini', shop: 'Aldi', section: '' })]), made, have, newId); assert.deepEqual([p4.drop, p4.shopping.at(-1).name, p4.changed.length], [['n1'], 'Tahini', 1]);
assert.equal(plan(turn([n(3)]), made, have, newId).items.length, 0, 'nothing changed, nothing saved'); assert.match(speech(plan(turn([]), [], [], newId), { today: T }), /say it again/);
assert.match(speech(p1, { today: T, finished: true }), /All done\.$/); assert.equal(plan(asTheyAre('buy the thing'), [], [], newId).items[0].title, 'Buy the thing');
assert(!/spoken conversation/.test(system(T, '', '', '')) && /spoken conversation/.test(system(T, '', '', '', null, [])));
{ let sent; await ask({ text: 'x', today: T, key: 'k', made: listed(made), shops: { rules: '', bought: [] } }, async (u, o) => { sent = JSON.parse(o.body); return new Response(JSON.stringify({ stop_reason: 'end_turn', content: [{ type: 'text', text: '{"items":[],"reply":"","remove":[2],"finished":true}' }] })) }).then(a => assert.deepEqual([a.remove, a.finished], [[2], true]));
  assert(sent.system.includes('"title":"Halva"') && sent.output_config.format.schema.required.includes('finished')) }
/* shops.js: working out the usuals */
{ const { isUsual } = new Function(js_('words.js') + js_('shops.js') + ';return{isUsual}')(), u = (days, x = {}) => isUsual({ usual: false, days, ...x }, T);
  assert(u(['2026-12-05', '2026-12-12', '2026-12-26']) && !u(['2026-12-12', '2026-12-26']) && !u(['2026-12-24', '2026-12-26', '2026-12-28']), 'three times, over two weeks');
  assert(!u(['2026-10-01', '2026-10-08', '2026-10-15']) && u(['2026-08-20', '2026-09-25', '2026-11-01']), 'weekly things drop off sooner than monthly ones');
  assert(!u(['2026-12-05', '2026-12-12', '2026-12-26'], { notUsual: true }) && u([], { usual: true }) && !isUsual({}, T), 'what a person says wins') }
/* kids.js: Mother's Day and Father's Day, in the UK and Australia */
{ const { otherDays, easter } = new Function(js_('words.js') + js_('kids.js') + ';return{otherDays,easter}')(), on = t => Object.fromEntries(otherDays(t).map(x => [x.name.replace('’s Day', ''), x.next]));
  assert.deepEqual([2024, 2025, 2026, 2027, 2038].map(easter), ['2024-03-31', '2025-04-20', '2026-04-05', '2027-03-28', '2038-04-25']);
  assert.deepEqual(on('2025-01-01'), { 'UK Mother': '2025-03-30', 'Australian Mother': '2025-05-11', 'UK Father': '2025-06-15', 'Australian Father': '2025-09-07' });
  assert.equal(on('2026-03-15')['UK Mother'], '2026-03-15', 'still there on the day'); assert.equal(on('2026-03-16')['UK Mother'], '2027-03-07', 'then on to next year'); assert.equal(otherDays('2026-06-22')[0].name, 'Australian Father’s Day', 'soonest first') }
/* kids.js: events they've added */
{ const { occasions } = new Function(js_('words.js') + js_('kids.js') + ';return{occasions}')(), r = (id, name, on_date, yearly = false, ideas = '', only_for = null) => ({ id, name, on_date, yearly, ideas, only_for });
  const l = occasions([r('a', 'Wedding', '2027-04-18', false, 'Vase'), r('a:Ben', '', null, false, 'Trip', 'Ben'), r('b', 'Gone', '2026-12-28'), r('c', 'Anniversary', '2019-12-28', true), r('d', 'Today', T), r('e', 'Someday', null), r('uk-fathers', '', null, false, 'Socks')], 'Ben', T), one = id => l.find(x => x.id === id);
  assert.deepEqual(l.map(x => x.id), ['d', 'uk-mothers', 'a', 'au-mothers', 'uk-fathers', 'au-fathers', 'c', 'e']); assert.deepEqual([one('a').ideas, one('a').secret, one('uk-fathers').ideas, one('c').next], ['Vase', 'Trip', 'Socks', '2027-12-28']);
  assert.equal(occasions([r('a:Ben', '', null, false, 'Trip', 'Ben')], 'Ben', T).length, 4, 'secret ideas alone never make an event') }
/* kids.js: the birthdays list */
{ const { people, bornOn } = new Function(js_('words.js') + js_('kids.js') + ';return{people,bornOn}')();
  assert.deepEqual([bornOn('', '', ''), bornOn('31', '2', ''), bornOn('5', '', ''), bornOn('29', '2', ''), bornOn('29', '2', '2001'), bornOn('7', '3', '1950')], [null, '', '', '2000-02-29', '', '1950-03-07']);
  const l = people([{ id: 'a', name: 'Robin', born: '2020-02-14', facts: [{ s: 'Good to know', k: 'Present ideas', v: 'Kite' }, { s: 'Sizes', k: 'Shoes', v: '30' }] }, { id: 'b', name: 'Pip', born: null, facts: [] }], [{ id: 'c', name: 'Sam', born: '2000-12-29', year_known: false, ideas: '' }, { id: 'd', name: 'Nana', born: '1950-12-28', year_known: true, ideas: 'Hat' }], T);
  assert.deepEqual(l.map(p => [p.name, p.next, p.turns, p.ideas]), [['Sam', '2026-12-29', 0, ''], ['Robin', '2027-02-14', 7, 'Kite'], ['Nana', '2027-12-28', 77, 'Hat'], ['Pip', '', 0, '']], 'today first, yesterday goes to next year, no date last') }
console.log('ok   words, shops, children, birthdays, reader, calendar copy, money, siri, recipes, receipts');
