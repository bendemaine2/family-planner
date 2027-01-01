/* The payments behind one category on the money page, and the categories one can be moved to. No network access, so it can be tested alone.
   Which payments count, and where, has to match summary() in money-refresh, so the sorting comes from there. */
import { endOf, plusDays, shareOut, sorter } from '../money-refresh/summary.js';

/* A payment shared over several weeks can count now though it was paid before this period began, so look back far enough to find it */
export const lookFrom = (start, spreads) => spreads.filter(x => x.start <= start && endOf(x) >= start).map(x => plusDays(x.paid, -10)).concat(start).sort()[0];

export function paymentsIn({ txs, cats, name, group, start, asof, spreads = [] }) {
  const sort = sorter(cats), all = [];
  for (const t of txs) {
    const c = t.category ? sort.get(t.category.id) : null, amount = t.amount_in_base_currency ?? t.amount;
    if (t.is_transfer || c && c.kind !== 'out' || !c && amount > 0) continue;
    const w = c || { name: 'Not sorted yet', group: 'Discretionary' };
    if (w.name === name && w.group === group) all.push({ id: t.id, payee: t.payee || 'No name', date: t.date, out: -amount, paid: t.date, whole: -amount, cat: t.category?.id ?? null });
  }
  const by = new Map();
  for (const s of shareOut(all, spreads)) {
    if (s.date < start || s.date > asof) continue;
    if (!by.has(s.id)) by.set(s.id, { id: s.id, payee: s.payee, date: s.paid, amount: s.whole, cat: s.cat, ...(s.shared ? { counted: 0, over: { id: s.shared.id, n: s.shared.weeks || s.shared.months, unit: s.shared.weeks ? 'week' : 'month' } } : {}) });
    if (s.shared) by.get(s.id).counted += s.out;
  }
  const cents = n => Math.round(n * 100) / 100;
  return [...by.values()].map(p => ({ ...p, amount: cents(p.amount), ...('counted' in p ? { counted: cents(p.counted) } : {}) })).sort((a, b) => b.amount - a.amount || (a.date < b.date ? 1 : -1));
}

/* Where a payment can go: every spending category, not the three headings, and not income or transfers */
export function places(cats) {
  const sort = sorter(cats), out = [];
  const walk = (list, inside) => { for (const c of list) { const s = sort.get(c.id); if (s?.kind !== 'out') continue; out.push({ id: c.id, name: inside ? `${c.title} (${inside})` : s.name, group: s.group }); walk(c.children || [], s.name) } };
  for (const top of cats) if (sort.get(top.id)?.kind === 'out') walk(top.children || [], '');
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

/* PocketSmith goes by the first rule that fits, so a new one does nothing for a shop that has one already. How it compares words isn't written down, so this takes every word being there, in any order. */
const bits = s => String(s || '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
export const fitsRule = (words, payee) => { const p = bits(payee).join(' '), w = bits(words); return w.length > 0 && w.every(x => p.includes(x)) };
export const ruleFor = (rules, payee) => rules.find(r => fitsRule(r.payee_matches, payee)) || null;

/* What the app asked for, or null if it makes no sense */
const isDay = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && !isNaN(new Date(d + 'T00:00:00Z'));
export function wants(b, asof) {
  if (b?.move) { const { id, to, rule } = b.move, words = typeof rule === 'string' ? rule.replace(/\s+/g, ' ').trim() : '';
    return Number.isSafeInteger(id) && id > 0 && (to === null || Number.isSafeInteger(to) && to > 0) && (rule === undefined || to && words.length > 2 && words.length <= 80) ? { move: { id, to, ...(words ? { rule: words } : {}) } } : null }
  return typeof b?.name === 'string' && typeof b.group === 'string' && isDay(b.start) && b.start <= asof && b.start >= plusDays(asof, -370) ? { name: b.name, group: b.group, start: b.start } : null;
}
