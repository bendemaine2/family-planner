# Our week
One shared list of events and jobs for the family.

- `index.html` page and styles, `app.js` behaviour, `words.js` turns a sentence into a day, time and person
- `shops.js` sorts shopping by shop, and spots shopping in a sentence
- `money.js` the money page, drawn from one summary of totals
- `config.js` database address and public key (safe to publish; database rules control access)
- `supabase.js` Supabase library 2.121.0, unmodified
- `supabase/functions/calendar-copy` copies events (never jobs) to the family Google calendar. Needs the secret `GOOGLE_SERVICE_ACCOUNT`.
- `supabase/functions/money-refresh` adds up PocketSmith four times a day. Keeps totals and regular bills only. Needs the secret `POCKETSMITH_KEY`.
- `supabase/migrations` how the database is built. The two allowed emails live only in the database.

- `supabase/functions/reader` sends a sentence to Claude and returns events, jobs and shopping. Needs the secret `ANTHROPIC_API_KEY`.
- `tests` checks the app with made-up data
- `CLAUDE.md` how it all fits together, for whoever builds it next

No build step. Vercel serves the files as they are.

## How changes go live
1. Claude shows Ben a change and asks him.
2. Once he says yes, Claude puts it on `main`.
3. Vercel puts that version online by itself.

This repository is public. Keep names, emails, dates, money figures and keys out of it: they belong in the database.
