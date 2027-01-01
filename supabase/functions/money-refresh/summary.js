/* Boils PocketSmith's transactions down to the totals the money page shows. No single payment leaves here,
   apart from the names and amounts of regular bills. No network access, so it can be tested alone. */
const p2 = n => String(n).padStart(2, '0');
const utc = k => new Date(k + 'T00:00:00Z'), iso = d => d.toISOString().slice(0, 10);
export const plusDays = (k, n) => { const d = utc(k); d.setUTCDate(d.getUTCDate() + n); return iso(d) };
const plusMonths = (m, n) => { const t = +m.slice(0, 4) * 12 + (+m.slice(5, 7) - 1) + n; return Math.floor(t / 12) + '-' + p2(t % 12 + 1) };

/* January last year, or the July before last if that's earlier, so both kinds of year can be compared */
export function firstMonth(asof) {
  const y = +asof.slice(0, 4), m = +asof.slice(5, 7), jul = (m >= 7 ? y - 1 : y - 2) + '-07', jan = (y - 1) + '-01';
  return jan < jul ? jan : jul;
}

/* Budgets that roll over, and the first day of the first week they did. Nothing from before that day counts. */
export const ROLLS = { 'Eating Out': '2026-12-28' };
const firstRoll = Object.values(ROLLS).sort()[0];
/* the first day of this year, last year and the year before, for a year that starts in January (or July) */
const yearStarts = (asof, mo) => { const y = +asof.slice(0, 4) - (asof.slice(5, 7) < mo); return [0, 1, 2].map(n => `${y - n}-${mo}-01`) };
export const payFrom = asof => [yearStarts(asof, '07')[2], yearStarts(asof, '01')[2], firstRoll].sort()[0]; // payments needed
export const planFrom = asof => [plusDays(asof, -366), firstRoll].sort()[0];          // budgets needed: a yearly one may have started a year ago

const GROUP = { 'Fixed': 'Fixed', 'Controllable Essentials': 'Essentials', 'Discretionary': 'Discretionary' };
const LOOSE = { name: 'Not sorted yet', group: 'Discretionary' };
export function sorter(cats) {
  const map = new Map();
  const walk = (list, top, child) => { for (const c of list) {
    const t = top || c.title, name = child || c.title;
    const kind = c.is_transfer ? 'skip' : GROUP[t] ? 'out' : /^income/i.test(c.title) && t !== c.title ? 'in' : 'other';
    map.set(c.id, { kind, name: top ? name.replace(/\s*\/\s*/g, ' and ') : t, group: GROUP[t] });
    walk(c.children || [], t, top ? name : undefined);
  } };
  walk(cats); return map;
}

/* A payment Ben or Bridget want shared over several weeks or months counts a little each day instead of all at once.
   It's found by its id, or else by name, amount and rough date, so it still matches once the bank finalises it. Each one is used once. */
export const endOf = x => x.end || plusDays(x.start, x.weeks * 7 - 1); // the database didn't send the last day before 019
export function shareOut(spend, spreads) {
  const mine = new Map(), fits = (s, x) => (s.payee || '').toLowerCase().includes(x.payee.toLowerCase()) && Math.abs(s.out - x.amount) < .005 && Math.abs(utc(s.date) - utc(x.paid)) <= 10 * 864e5;
  for (const x of spreads) { const s = x.tx && spend.find(s => s.id === x.tx); if (s) mine.set(s, x) }
  const used = new Set(mine.values());
  for (const x of spreads) { const s = !used.has(x) && spend.find(s => !mine.has(s) && fits(s, x)); if (s) mine.set(s, x) }
  return spend.flatMap(s => {
    const x = mine.get(s); if (!x) return [s];
    const days = (utc(endOf(x)) - utc(x.start)) / 864e5 + 1;
    return Array.from({ length: days }, (_, d) => ({ ...s, date: plusDays(x.start, d), out: s.out / days, shared: x }));
  });
}

/* How each category is going over the period its PocketSmith budget is set to (a month if it has none):
   spent so far, the budget, and the average of last year's periods up to this same point.
   The set amounts are used, not PocketSmith's own carry-over, which drags in overspending from before the budgets were agreed. */
const EVERY = { weekly: ['week', 1], fortnightly: ['week', 2], monthly: ['month', 1], yearly: ['month', 12] };
const step = (k, unit, n) => { if (unit === 'week') return plusDays(k, 7 * n); const m = plusMonths(k.slice(0, 7), n), last = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).getUTCDate(); return m + '-' + p2(Math.min(+k.slice(8), last)) };
export function track({ spend, events, sort, asof, rolls = ROLLS }) {
  const rows = new Map(), lastYear = String(+asof.slice(0, 4) - 1), r = Math.round;
  const row = c => { const k = c.group + '|' + c.name; if (!rows.has(k)) rows.set(k, { name: c.name, group: c.group, pays: [], plans: [] }); return rows.get(k) };
  for (const s of spend) row(s).pays.push(s);
  for (const e of events) {
    const c = sort.get(e.category?.id), [unit, n] = EVERY[e.repeat_type] || [];
    if (c?.kind === 'out' && unit) row(c).plans.push({ date: e.date, amount: -(e.amount_in_base_currency ?? e.amount), unit, n: n * (e.repeat_interval || 1) });
  }
  return [...rows.values()].map(({ name, group, pays, plans }) => {
    const paid = (a, b) => pays.reduce((s, t) => t.date >= a && t.date <= b ? s + t.out : s, 0);
    plans.sort((a, b) => a.date < b.date ? -1 : 1);
    const set = plans.filter(x => x.date <= asof && step(x.date, x.unit, x.n) > asof).at(-1), { unit, n } = set || { unit: 'month', n: 1 };
    const start = set ? set.date : asof.slice(0, 8) + '01', end = plusDays(step(start, unit, n), -1), gone = (utc(asof) - utc(start)) / 864e5;
    const toHere = s => paid(s, [plusDays(s, gone), plusDays(step(s, unit, n), -1)].sort()[0]), before = [];
    for (let i = 1, s; (s = step(start, unit, -n * i)) >= lastYear + '-01-01'; i++) if (s.startsWith(lastYear)) before.push(toHere(s));
    const o = { name, group, unit, n, start, end, spent: r(paid(start, asof)), then: before.length ? r(before.reduce((a, b) => a + b, 0) / before.length) : null };
    const rest = pays.filter(t => t.shared && t.date > asof); if (rest.length) { o.later = r(rest.reduce((s, t) => s + t.out, 0)); o.until = rest.map(t => t.date).sort().at(-1) }
    if (!set) return o;
    /* what was set less what was spent, for each week since the rollover began */
    const from = rolls[name], amount = (a, b) => plans.reduce((s, x) => x.date >= a && x.date <= b ? s + x.amount : s, 0);
    o.set = amount(start, start); o.carry = 0;
    if (from && unit === 'week') for (let k = from, to; k < start; k = plusDays(to, 1)) { to = [plusDays(step(k, unit, n), -1), plusDays(start, -1)].sort()[0]; o.carry += amount(k, to) - paid(k, to) }
    return { ...o, set: r(o.set), carry: r(o.carry), budget: r(o.set + o.carry), rolls: !!from };
  }).filter(o => o.set || o.spent || o.then).sort((a, b) => a.name.localeCompare(b.name));
}

const median = a => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const tidy = p => { const s = p.replace(/^purchase at /i, '').replace(/\s*[-\/#*].*$/, '').replace(/\b\d{3,}\b.*$/, '').replace(/\s+/g, ' ').trim() || p.trim(); return (s === s.toUpperCase() ? s.toLowerCase().replace(/\b[a-z]/g, c => c.toUpperCase()) : s).slice(0, 32) };
/* A bill is the same payee, about the same amount, at a steady interval, at least three times */
export function bills(spend, asof) {
  const by = new Map();
  for (const t of spend) { const k = tidy(t.payee).toLowerCase(); by.has(k) ? by.get(k).push(t) : by.set(k, [t]) }
  const out = [];
  for (const list of by.values()) {
    const days = [...new Set(list.map(t => t.date))].sort(); if (days.length < 3) continue;
    const last = days.slice(-5), gaps = last.slice(1).map((d, i) => (utc(d) - utc(last[i])) / 864e5), g = median(gaps);
    const steady = [[6, 8], [13, 15], [27, 34], [85, 97]].find(([a, b]) => g >= a && g <= b); if (!steady) continue;
    if (gaps.some(x => Math.abs(x - g) > Math.max(2, g * .2))) continue;
    const sums = last.map(d => list.filter(t => t.date === d).reduce((n, t) => n + t.out, 0)), amt = median(sums);
    if (amt < 5 || sums.some(x => Math.abs(x - amt) > amt * .3)) continue;
    let next = last.at(-1); do { next = plusDays(next, g) } while (next < asof && (utc(asof) - utc(last.at(-1))) / 864e5 < g * 1.4);
    if (next < asof) continue;
    for (let k = next; k <= plusDays(asof, 30); k = plusDays(k, g)) out.push({ name: tidy(list[0].payee), date: k, amount: Math.round(sums.at(-1)) });
  }
  return out.sort((a, b) => a.date < b.date ? -1 : 1).slice(0, 12);
}

/* All spending so far this year, and by the same date in the two years before. null where the records don't reach back that far. */
export function soFar(spend, asof, first) {
  const of = mo => yearStarts(asof, mo).map((a, n) => { if (n && plusDays(a, 14) < first) return null; const over = a.slice(5) > asof.slice(5), b = +a.slice(0, 4) + over + asof.slice(4); return Math.round(spend.reduce((s, t) => t.date >= a && t.date <= b ? s + t.out : s, 0)) });
  return { jan: of('01'), jul: of('07') };
}

/* The balance at the end of each day for the last twelve months and this one, walked back from today's, and which days pay came in.
   Money moved between their own accounts can leave one a day or two before it reaches the other, so both halves are left out. */
export function daily({ txs, mine, today, asof, pays }) {
  const ids = new Set(mine.map(a => a.id)), change = new Map(), from = plusMonths(asof.slice(0, 7), -12) + '-01', gone = new Set();
  const own = txs.filter(t => ids.has(t.transaction_account?.id)), amt = t => t.amount_in_base_currency ?? t.amount, moved = own.filter(t => t.moved);
  for (const a of moved.filter(t => amt(t) > 0)) { const b = moved.find(t => !gone.has(t) && amt(t) < 0 && Math.abs(amt(t) + amt(a)) < .005 && t.transaction_account.id !== a.transaction_account.id && Math.abs(utc(t.date) - utc(a.date)) <= 5 * 864e5); if (b) { gone.add(a); gone.add(b) } }
  for (const t of own) if (!gone.has(t)) change.set(t.date, (change.get(t.date) || 0) + amt(t));
  const v = []; for (let k = asof, b = today; k >= from; k = plusDays(k, -1)) { v.unshift(Math.round(b)); b -= change.get(k) || 0 }
  return { from, v, pay: [...new Set(pays)].filter(k => k >= from).sort().map(k => (utc(k) - utc(from)) / 864e5) };
}
const PAY = 1000; // smaller amounts coming in aren't a pay day

export function summary({ txs, cats, accounts, asof, events = [], spreads = [] }) {
  const sort = sorter(cats), start = firstMonth(asof), now = asof.slice(0, 7), months = [];
  for (let m = start; m <= now; m = plusMonths(m, 1)) months.push(m);
  const n = months.length, at = new Map(months.map((m, i) => [m, i])), blank = () => ({ m: Array(n).fill(0), p: 0 });
  const lastYear = plusMonths(now, -12), dom = +asof.slice(8), out = new Map(), inn = blank(), fixed = [], spend = [], pays = [], moved = new Set();
  for (const t of txs) {
    if (t.date > asof) continue; const i = at.get(t.date.slice(0, 7));
    const c = t.category ? sort.get(t.category.id) : null, amount = t.amount_in_base_currency ?? t.amount;
    if (t.is_transfer || c?.kind === 'skip') moved.add(t);
    if (c?.kind === 'in' && amount >= PAY) pays.push(t.date);
    if (t.is_transfer || c?.kind === 'skip' || c?.kind === 'other') continue;
    const early = t.date.slice(0, 7) === lastYear && +t.date.slice(8) <= dom;
    if (c?.kind === 'in' || !c && amount > 0) { if (i === undefined) continue; inn.m[i] += amount; if (early) inn.p += amount; continue }
    const w = c || LOOSE; spend.push({ id: t.id, name: w.name, group: w.group, date: t.date, out: -amount, payee: t.payee }); if (i === undefined) continue;
    const key = w.group + '|' + w.name;
    if (!out.has(key)) out.set(key, { name: w.name, group: w.group, ...blank() });
    const o = out.get(key); o.m[i] -= amount; if (early) o.p -= amount;
    if (amount < 0 && (w.group === 'Fixed' || /subscription/i.test(w.name)) && t.date >= plusDays(asof, -400)) fixed.push({ payee: /transfer|direct debit|^payment/i.test(t.payee) ? w.name : t.payee, date: t.date, out: -amount });
  }
  /* balances: today's, then walked back by undoing each payment */
  const mine = accounts.filter(a => a.include_in_net_worth !== false), ids = new Set(mine.map(a => a.id));
  const today = mine.reduce((s, a) => s + (a.current_balance_in_base_currency ?? a.current_balance), 0);
  const after = new Map(); for (const t of txs) if (ids.has(t.transaction_account?.id)) { const m = t.date.slice(0, 7); after.set(m, (after.get(m) || 0) + (t.amount_in_base_currency ?? t.amount)) }
  const cash = [{ k: now, v: today }];
  for (let i = 0, m = now, v = today; i < 12; i++) { v -= after.get(m) || 0; m = plusMonths(m, -1); cash.unshift({ k: m, v }) }
  const days = daily({ txs: txs.map(t => ({ ...t, moved: moved.has(t) })), mine, today, asof, pays }), first = txs.reduce((a, t) => t.date < a ? t.date : a, asof);
  const r = Math.round, tidyRow = o => ({ ...o, m: o.m.map(r), p: r(o.p) });
  return { asof, months, cash: cash.map(c => ({ ...c, v: r(c.v) })), days, sofar: soFar(spend, asof, first), in: tidyRow(inn), bills: bills(fixed, asof), track: track({ spend: shareOut(spend, spreads), events, sort, asof }),
    out: [...out.values()].map(tidyRow).filter(o => o.m.some(Boolean)).sort((a, b) => a.name.localeCompare(b.name)) };
}
