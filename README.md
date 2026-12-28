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

No build step. Vercel serves the files as they are.

## How changes go live
1. Claude puts a change on its own branch and opens a pull request.
2. Ben reads it and presses **Squash and merge**.
3. Vercel puts the merged version online by itself.
