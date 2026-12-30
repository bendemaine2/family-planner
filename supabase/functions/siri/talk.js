/* The conversation with Siri: what to save after each thing said, and what Siri says back. No network or database here, so it can be tested alone. */
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const utc = k => new Date(k + 'T00:00:00Z'), gap = (a, b) => Math.round((utc(b) - utc(a)) / 864e5);
export const MORE = 'Anything else, or anything to fix?';

/* "No", "that's all, thanks" and the like end it without asking Claude. "No, it's at 4" doesn't match, so it's treated as a correction. */
const END = /^(?:(?:no|nope|nah|yes|yep|yeah|ok|okay|thanks|thank you|thankyou|cheers|siri|please|(?:that s|thats|that is|that ll be|it s|its) (?:all|it|everything|right|correct|good|great|perfect|fine)|all (?:good|done|right)|nothing(?: else| more)?|no more|done|finished|(?:i m|im|we re|i am) (?:done|good|finished)|(?:looks|sounds) good|perfect|great|good|correct|stop|goodbye|bye|for now|for today)(?: |$))+$/;
export function short(words) {
  const w = String(words).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  if (!w) return 'end';
  if (/^(?:yes|yep|yeah|ok|okay)(?: please)?$/.test(w)) return 'more';
  return END.test(w) ? 'end' : '';
}

/* The same rule as shops.js, so "egg" finds "Eggs" */
export const same = n => n.toLowerCase().replace(/[’']/g, '').replace(/ies$/, 'y').replace(/(o|ch|sh)es$/, '$1').replace(/([^s])s$/, '$1');

const COLS = ['title', 'kind', 'who', 'on_date', 'start_time', 'end_time', 'repeats', 'do_first', 'notes', 'big', 'until'];
const hm = t => (t || '').slice(0, 5) || null;
const toRow = (i, id) => ({ id, title: i.title, kind: i.type, who: i.who, on_date: i.date || null, start_time: i.time || null, end_time: i.end || null, repeats: i.rep, do_first: i.first, notes: i.notes, big: i.big, until: i.until || null });
const alike = (a, b) => COLS.every(c => (/_time$/.test(c) ? hm(a[c]) === hm(b[c]) : (a[c] ?? null) === (b[c] ?? null)));
const REP = { 1: 'daily', 7: 'weekly', 14: 'fortnightly', m: 'monthly', y: 'yearly' };
/* What this conversation has added, as Claude sees it */
export const listed = made => made.map(({ t, row: r }, i) => t === 'shopping' ? { n: i + 1, type: 'shopping', title: r.name, amount: r.amount, shop: r.shop }
  : { n: i + 1, type: r.kind, title: r.title, who: r.who, date: r.on_date || '', last_day: r.until || '', start: hm(r.start_time) || '', end: hm(r.end_time) || '', repeats: REP[r.repeats] || 'never', do_first: r.do_first, big: r.big, notes: r.notes });

/* Turns Claude's answer into what to save. Corrections change what this conversation added and nothing else. */
export function plan({ items, remove = [] }, made, shopping, newId = () => crypto.randomUUID()) {
  const list = new Map(shopping.map(s => [s.id, s])), save = new Map(), buy = new Map(), drop = new Set(), added = [], changed = [], gone = [];
  let next = made.map(m => ({ ...m }));
  const undo = m => {
    next = next.filter(x => x.id !== m.id);
    if (m.t === 'shopping' && m.was) { const s = { ...list.get(m.id), ...m.was }; list.set(m.id, s); buy.set(m.id, s) } // it was there before we started, so put it back how it was
    else { drop.add(m.id); list.delete(m.id); buy.delete(m.id) }
  };
  for (const i of items) {
    const old = i.n > 0 ? made[i.n - 1] : null, live = old && next.find(x => x.id === old.id);
    if (i.type !== 'shopping') {
      if (live?.t === 'items') { const r = toRow(i, live.id); if (!alike(r, old.row)) { save.set(r.id, r); changed.push(i) } continue }
      if (live) undo(live);
      const r = toRow(i, newId()); save.set(r.id, r); next.push({ t: 'items', id: r.id }); (old ? changed : added).push(i); continue;
    }
    if (live && !(live.t === 'shopping' && same(old.row.name) === same(i.title))) undo(live);
    const had = [...list.values()].find(s => same(s.name) === same(i.title));
    const s = had ? { ...had, needed: true, amount: i.amount || (had.needed ? had.amount : ''), ...(i.named || !had.shop ? { shop: i.shop, section: i.section || had.section, chosen: had.chosen || i.named } : {}) }
      : { id: newId(), name: i.title, amount: i.amount, shop: i.shop, section: i.section, needed: true, chosen: i.named };
    if (old && had && ['needed', 'amount', 'shop'].every(k => had[k] === s[k])) { if (!live || next.some(x => x.id === live.id)) continue }
    list.set(s.id, s); buy.set(s.id, s);
    if (!next.some(x => x.id === s.id)) next.push({ t: 'shopping', id: s.id, ...(had ? { was: { needed: had.needed, amount: had.amount, shop: had.shop, section: had.section, chosen: had.chosen } } : {}) });
    (old ? changed : added).push({ ...i, title: s.name, amount: s.amount, shop: s.shop });
  }
  for (const n of new Set(remove)) {
    const m = made[n - 1]; if (!m || items.some(i => i.n === n) || !next.some(x => x.id === m.id)) continue;
    undo(m); gone.push(m.row.title || m.row.name);
  }
  return { items: [...save.values()], shopping: [...buy.values()].map(({ id, name, amount, shop, section, needed, chosen }) => ({ id, name, amount, shop, section, needed, chosen })), drop: [...drop], made: next.map(({ row, ...m }) => m), added, changed, gone };
}

export function day(k, today) {
  const n = gap(today, k), d = utc(k), name = `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
  return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n < 0 || n > 330 ? `${name} ${d.getUTCFullYear()}` : name;
}
const clock = t => { const [h, m] = t.split(':').map(Number); return t === '12:00' ? 'midday' : `${h % 12 || 12}${m ? ':' + String(m).padStart(2, '0') : ''} ${h < 12 ? 'am' : 'pm'}` };
const and = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1);
const EVERY = { 1: 'every day', 7: 'every week', 14: 'every fortnight', m: 'every month', y: 'every year' };
const buyWords = i => `${i.title}${i.amount ? `, ${i.amount},` : ''} from ${i.shop}`;
function words(i, today) {
  if (i.type === 'shopping') return buyWords(i);
  const when = [i.date && day(i.date, today) + (i.until ? ' to ' + day(i.until, today) : ''), i.time && 'at ' + clock(i.time) + (i.end ? ' to ' + clock(i.end) : '')].filter(Boolean).join(' ');
  return [i.title, i.who && 'for ' + (i.who === 'Both' ? 'both of you' : i.who), when && (i.type === 'job' ? 'due ' : '') + when, i.rep && EVERY[i.rep], i.first && 'do first'].filter(Boolean).join(', ');
}
const stop = s => /[.?!]$/.test(s) ? s : s + '.';

/* What Siri reads out */
export function speech({ added, changed, gone }, { reply = '', finished = false, today }) {
  const out = [], put = (label, l) => l.length && out.push(stop(`${label}: ${l.map(i => words(i, today)).join('; ')}`)), buys = added.filter(i => i.type === 'shopping');
  if (buys.length) out.push(stop('On the shopping list: ' + and(buys.map(i => (i.amount ? i.amount + ' ' : '') + i.title))));
  put('On the calendar', added.filter(i => i.type === 'event')); put('On the jobs list', added.filter(i => i.type === 'job')); put('Changed to', changed);
  if (gone.length) out.push(stop('Taken off: ' + and(gone)));
  for (const i of [...added, ...changed]) if (i.check) out.push(stop(i.check));
  if (reply) out.push(stop(reply));
  if (finished) return [...out, 'All done.'].join(' ');
  return out.length ? [...out, MORE].join(' ') : 'I didn’t catch anything to add. Could you say it again?';
}

/* When Claude can't be reached, the words themselves go on the jobs list rather than vanish */
export const asTheyAre = w => ({ items: [{ n: 0, type: 'job', title: w[0].toUpperCase() + w.slice(1, 200), who: '', date: '', until: '', time: '', end: '', rep: '', first: false, big: false, notes: 'Said to Siri, but not sorted yet.' + (w.length > 200 ? '\n' + w.slice(0, 1900) : ''), check: '' }], reply: '', finished: false });
