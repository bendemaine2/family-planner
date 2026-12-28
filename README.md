# Our week
One shared list of events and jobs for the family.

- `index.html` page and styles, `app.js` behaviour, `words.js` turns a sentence into a day, time and person
- `config.js` database address and public key (safe to publish; database rules control access)
- `supabase.js` Supabase library 2.121.0, unmodified
- `supabase/migrations` how the database is built. The two allowed emails live only in the database.

No build step. Vercel serves the files as they are.
