/* Turns one of our events into Google's format and sends it. No database access here, so it can be tested alone. */
const p2 = n => String(n).padStart(2, '0');
export const addDays = (k, n) => { const d = new Date(k + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) };
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

export function rule(rep, date) {
  if (rep === '1') return 'RRULE:FREQ=DAILY';
  if (rep === '7') return 'RRULE:FREQ=WEEKLY';
  if (rep === '14') return 'RRULE:FREQ=WEEKLY;INTERVAL=2';
  if (rep === 'y') return 'RRULE:FREQ=YEARLY';
  if (rep === 'm') { // the 31st falls on the last day of shorter months, as it does in the app
    const d = Number(date.slice(8)); if (d < 29) return 'RRULE:FREQ=MONTHLY';
    return `RRULE:FREQ=MONTHLY;BYMONTHDAY=${[28, 29, 30, 31].filter(x => x <= d).join(',')};BYSETPOS=-1`;
  }
  return '';
}

export function toEvent(item, tz, startDate = item.on_date) {
  const t = (item.start_time || '').slice(0, 5); let e = (item.end_time || '').slice(0, 5), endDate = startDate;
  if (t && !e) { const [h, m] = t.split(':').map(Number); e = p2((h + 1) % 24) + ':' + p2(m) } // no end given: one hour
  const last = !item.repeats && item.until > item.on_date ? item.until : '';                 // more than one day
  if (last) endDate = last; else if (t && e <= t) endDate = addDays(startDate, 1);           // or runs past midnight
  const r = rule(item.repeats, item.on_date), compact = k => k.replaceAll('-', '');
  const skips = r ? (item.skips || []).map(k => t ? `EXDATE;TZID=${tz}:${compact(k)}T${t.replace(':', '')}00` : `EXDATE;VALUE=DATE:${compact(k)}`) : [];
  return {
    status: 'confirmed', summary: item.title,
    description: [item.notes, item.who && 'Who: ' + (item.who === 'Both' ? 'Ben and Bridget' : item.who)].filter(Boolean).join('\n\n'),
    start: t ? { dateTime: `${startDate}T${t}:00`, timeZone: tz, date: null } : { date: startDate, dateTime: null, timeZone: null },
    end: t ? { dateTime: `${endDate}T${e}:00`, timeZone: tz, date: null } : { date: addDays(last || startDate, 1), dateTime: null, timeZone: null },
    recurrence: r ? [r, ...skips] : [],
    extendedProperties: { private: { ourWeek: item.id } },
  };
}

/* A repeating event that started in Google before it reached the app keeps its first date there, so its past isn't wiped */
export function firstDate(item, theirs) {
  const s = theirs?.start?.date || theirs?.start?.dateTime?.slice(0, 10);
  const step = Number(item.repeats);
  return s && theirs.recurrence?.length && step && s < item.on_date && daysBetween(s, item.on_date) % step === 0 ? s : item.on_date;
}

const b64 = x => btoa(typeof x === 'string' ? x : String.fromCharCode(...new Uint8Array(x))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export async function signIn(key, http = fetch, now = Date.now()) {
  const iat = Math.floor(now / 1000), url = 'https://oauth2.googleapis.com/token';
  const head = b64(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: key.private_key_id }));
  const claim = b64(JSON.stringify({ iss: key.client_email, scope: 'https://www.googleapis.com/auth/calendar.events', aud: url, iat, exp: iat + 3600 }));
  const der = Uint8Array.from(atob(key.private_key.replace(/-----[^-]+-----|\s/g, '')), c => c.charCodeAt(0));
  const k = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = b64(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', k, new TextEncoder().encode(head + '.' + claim)));
  const r = await http(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${head}.${claim}.${sig}` }) });
  if (!r.ok) throw new Error('Google didn’t accept the key.');
  return (await r.json()).access_token;
}

export async function send(row, { calendar, timezone, token, email }, http = fetch) {
  const base = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendar)}/events`, one = `${base}/${row.event_id}`;
  const call = (method, url, body) => http(url + '?sendUpdates=none', { method, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  const check = async r => {
    if (r.ok) return; const text = await r.text().catch(() => '');
    if (/accessNotConfigured|SERVICE_DISABLED/.test(text)) throw new Error('The Google Calendar API isn’t switched on yet.');
    if (r.status === 404 || r.status === 403 && !/rateLimit/i.test(text)) throw new Error(`The family calendar isn’t shared with ${email} yet, or only for viewing.`);
    throw new Error(`Google said no (${r.status}). It will try again.`);
  };
  if (row.removed || !row.item) { const r = await call('DELETE', one); if (r.status !== 404 && r.status !== 410) await check(r); return 'removed' }
  const got = await call('GET', one);
  if (got.status === 404) {
    const r = await call('POST', base, { id: row.event_id, ...clean(toEvent(row.item, timezone)) });
    if (r.status !== 409) { await check(r); return 'added' }
  } else await check(got);
  const theirs = got.ok ? await got.json() : null;
  const began = row.event_id.startsWith('fam') ? null : theirs; // events the app made follow the app's own start date
  await check(await call('PATCH', one, toEvent(row.item, timezone, firstDate(row.item, began))));
  return 'changed';
}
/* A new event has nothing to clear, so leave the empty fields out */
const clean = e => ({ ...e, start: strip(e.start), end: strip(e.end) });
const strip = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null));
