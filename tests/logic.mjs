/* Checks everything that isn't on the page: node tests/logic.mjs */
import assert from 'node:assert/strict'; import fs from 'node:fs';
import { toEvent, firstDate, rule, send } from '../supabase/functions/calendar-copy/google.js';
import { summary, firstMonth } from '../supabase/functions/money-refresh/summary.js';
import * as rec from '../supabase/functions/recipe/prompt.js';
import { clean, almanac, system, ask } from '../supabase/functions/reader/prompt.js';
const js = f => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8').replace(/if\(typeof module.*/, ''); // the page loads these two as plain scripts
const shops = new Function(js('words.js') + js('shops.js') + ';return{read,shopping,shopFor}')(), { read } = shops, T = '2026-12-29'; // a Tuesday

/* words.js: the simple rules used when Claude can't be reached */
const w = t => { const o = read(t, T); return [o.title, o.kind, o.date, o.time, o.rep].join('|') };
assert.equal(w('Swimming every Friday at 4pm'), 'Swimming|event|2027-01-01|16:00|7');
assert.equal(w('swimming is every saturday at 0830 starting again from 09 jan').split('|').slice(1).join('|'), 'event|2027-01-09|08:30|7');
assert.equal(read('Bridget to call the dentist tomorrow', T).who, 'Bridget');

/* shops.js */
const names = l => l && l.map(x => x.name).join(), past = [{ name: 'Vanilla ice cream', shop: 'Woolworths', section: '', chosen: true }, { name: 'Milk', shop: 'Harris Farm', section: 'Dairy' }], at = n => shops.shopFor(n, past).shop;
assert.equal(names(shops.shopping('milk, eggs and bread')), 'Milk,Eggs,Bread'); assert.equal(shops.shopping('Buy nappies on Wednesday'), null); assert.equal(shops.shopping('Tea party'), null);
assert.deepEqual(['Chocolate ice cream', 'milk', 'Thickened cream', 'Birthday candles', 'Salmon'].map(at), ['Woolworths', 'Harris Farm', 'Aldi', 'Woolworths', 'Harris Farm']);

/* reader: what we accept from Claude */
const it = x => ({ type: 'event', title: 'dentist', amount: '', who: '', date: '2027-01-05', last_day: '', start: '15:00', end: '', repeats: 'never', do_first: false, big: false, notes: '', check: '', ...x }), one = (x, text) => clean({ items: [it(x)] }, T, text).items[0];
assert.equal(one({}, 'dentist at 3').time, '15:00'); assert.equal(one({}, 'dentist on tuesday').time, '', 'a time nobody said is dropped');
assert.equal(one({ date: '2027-02-31' }, '3').kind ?? one({ date: '2027-02-31' }, '3').type, 'job'); assert.equal(one({ date: '2026-12-01' }, '3').check, 'This day has already passed');
assert.deepEqual(clean({ items: [it({ type: 'shopping', title: 'milk', shop: 'Nowhere', section: 'x', shop_named: true })] }, T).items[0], { type: 'shopping', title: 'Milk', amount: '', check: '', shop: 'Woolworths', section: '', named: false });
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
/* recipes */
{ const m = new Function(js('words.js') + js('shops.js') + js('meals.js') + ';return{addUp,fromLines,toLines,needs,SHOPS,SECTIONS}')();
  assert.deepEqual([['500g', '250 g'], ['1 tbsp', '2 tbsp'], ['1', ''], ['½ cup', '1 1/2 cups'], ['2', '400g'], ['1 tin', '2 tins'], ['a handful', '1']].map(x => m.addUp(...x)), ['750g', '3 tbsp', '1', '2 cups', '2 + 400g', '3 tins', 'a handful + 1']);
  const l = [{ name: 'Mince', amount: '500g', shop: 'Aldi', section: 'Dairy', staple: false }, { name: 'Salt', amount: '', shop: '', section: '', staple: true }];
  assert.deepEqual(m.fromLines(m.toLines(l), l), l, 'changing nothing changes nothing'); assert.deepEqual(m.fromLines('- 2 onions\n\nEggs, 6\neggs').map(i => i.name + '|' + i.amount), ['Onions|2', 'Eggs|6']);
  const n = m.needs([{ name: 'A', ingredients: l }, { name: 'B', ingredients: [{ ...l[0], amount: '250g' }, { name: 'Rice', amount: '1 cup' }] }]); assert.deepEqual(n.map(i => [i.name, i.amount, i.from.length]), [['Mince', '750g', 2], ['Rice', '1 cup', 1], ['Salt', '', 1]]);
  assert.deepEqual([[...rec.SHOPS].sort(), rec.SECTIONS], [[...m.SHOPS].sort(), m.SECTIONS], 'the same lists as shops.js') }
const dish = rec.clean({ name: ' Tacos ', ingredients: [{ name: 'mince, lean', amount: '500g', shop: 'Nowhere', section: 'x', staple: 'yes' }, { name: 'Mince lean' }, { name: '' }], method: ['Fry.', ''] });
assert.deepEqual(dish, { name: 'Tacos', serves: '', ingredients: [{ name: 'Mince lean', amount: '500g', shop: '', section: '', staple: false }], method: 'Fry.', note: '' }); assert.equal(rec.clean(null).ingredients.length, 0);
assert(rec.pictures(['/9j/AAAA'])); for (const bad of [[], 'x', ['iVBORw0KGgo'], Array(9).fill('/9j/AAAA')]) assert.equal(rec.pictures(bad), null);
await assert.rejects(rec.ask({ images: ['/9j/AAAA'], shops: {}, key: 'k' }, async () => new Response('{"stop_reason":"max_tokens"}')), e => e.reason === 'busy');
console.log('ok   words, shops, reader, calendar copy, money, recipes');
