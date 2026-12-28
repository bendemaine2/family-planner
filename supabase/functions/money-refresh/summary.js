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

export function summary({ txs, cats, accounts, asof }) {
  const sort = sorter(cats), start = firstMonth(asof), now = asof.slice(0, 7), months = [];
  for (let m = start; m <= now; m = plusMonths(m, 1)) months.push(m);
  const n = months.length, at = new Map(months.map((m, i) => [m, i])), blank = () => ({ m: Array(n).fill(0), p: 0 });
  const lastYear = plusMonths(now, -12), dom = +asof.slice(8), out = new Map(), inn = blank(), fixed = [];
  for (const t of txs) {
    const i = at.get(t.date.slice(0, 7)); if (i === undefined || t.date > asof) continue;
    const c = t.category ? sort.get(t.category.id) : null, amount = t.amount_in_base_currency ?? t.amount;
    if (t.is_transfer || c?.kind === 'skip' || c?.kind === 'other') continue;
    const early = t.date.slice(0, 7) === lastYear && +t.date.slice(8) <= dom;
    if (c?.kind === 'in' || !c && amount > 0) { inn.m[i] += amount; if (early) inn.p += amount; continue }
    const w = c || LOOSE, key = w.group + '|' + w.name;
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
  const r = Math.round, tidyRow = o => ({ ...o, m: o.m.map(r), p: r(o.p) });
  return { asof, months, cash: cash.map(c => ({ ...c, v: r(c.v) })), in: tidyRow(inn), bills: bills(fixed, asof),
    out: [...out.values()].map(tidyRow).filter(o => o.m.some(Boolean)).sort((a, b) => a.name.localeCompare(b.name)) };
}
