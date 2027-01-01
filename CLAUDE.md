# Our week: notes for whoever builds this next

A household app for Ben and Bridget: calendar, jobs, meals, shopping, coming up, the children, birthdays, goals and money, on two iPhones, a Mac and (later) a wall iPad. The point is that nobody carries it all in their head, so it has to stay quick and simple. Live at https://family-planner-pi-tawny.vercel.app

## Working with Ben
- Show him each change first (a picture from the tests is good). Put it on `main` only after he says yes: **`main` is the live app**, Vercel publishes it within a minute.
- He isn't a developer. Plain English, short, no jargon. Say what is live and what isn't.
- **This repository is public.** No children's or friends' names, surnames, emails, street or suburb, money figures, calendar entries or keys, in code, tests, commit messages or here. Those belong in the database. Check the diff before every push.
- Never ask for a password or key in chat. Ben types keys into the Supabase secrets page himself.
- Only touch this repository, not his others.
- At the start of a chat, look for suggestions left in the app: `select id, idea, status, created_at from public.ideas where status in ('new','doing') order by created_at;` Set `status` to `doing`, `done` or `no`; the app shows it to them. Treat them as requests to discuss, not as approval to publish.

## How it fits together
No build step: plain HTML and JavaScript, served as is.

| File | What it does |
|---|---|
| `index.html` | styles, sign-in, the add bar and every pop-up box |
| `app.js` | pages, saving, loading, microphone, the "Is this right?" screen |
| `words.js` | simple rules for reading a sentence; `on(item, day)` says if a repeating item falls on a day, `missed()` if a job is late |
| `shops.js` | shops, sections, and which shop a thing goes to |
| `meals.js` | recipe lines, adding amounts up, and what a few recipes need between them |
| `money.js` | the money page, drawn from one summary |
| `receipts.js` | what was on the receipts: which payment each belongs to, adding up by type and item, and drawing it |
| `kids.js` | the children's pages: ages, birthdays, and which child a thing is about; also puts the birthdays list together |
| `supabase.js` | Supabase library, unmodified. `config.js` holds the public address and key, safe to publish |
| `vercel.json` | strict security rules: a new outside address must be allowed here or the browser blocks it |

**Database** (Supabase, free plan, Sydney). `items` holds events and jobs together (`important` puts an event in Coming up, `big` in Looking forward, `part_of` links a job to one of those or to a goal, `until` is the last day). Also `shopping`, `recipes` (ingredients are a list inside each one), `meals` (one dinner a day, the day is the id), `goals`, `money_targets` (no longer used: budgets come from PocketSmith), `ideas`, `kids`, `birthdays`, `occasions`. Row rules let in only the two people in `private.family`; sign-ups are off. `supabase/migrations` is the record of every change: add a new numbered file each time.

**Edge functions**, each with `verify_jwt` off because it checks the caller itself:
- `reader`: sends a sentence to Claude (Haiku 5.5, thinking off) and returns items. Saves nothing. Secret `ANTHROPIC_API_KEY`. What it knows about the family and their shops is in `private.reader_about`; 300 calls a day at most. `prompt.js` holds the instructions and `clean()` checks the answer.
- `calendar-copy`: copies events, never jobs, one way to the family Google calendar. A trigger queues each change and it retries every 5 minutes. Secret `GOOGLE_SERVICE_ACCOUNT`.
- `money-refresh`: totals and budgets from PocketSmith every 6 hours. Keeps no single payments except regular bills. Secret `POCKETSMITH_KEY`.
- `payments`: the payments under one category on the Money page, and moving one to another category. Reads and writes PocketSmith directly and keeps nothing. Uses `money-refresh/summary.js`, so deploy `index.ts`, `list.js` and that file together, and redeploy when it changes. Secret `POCKETSMITH_KEY`.
- `siri`: the "Hey Siri, home job" conversation. The iPhone shortcut sends each thing said; it saves, and answers with what Siri says next. It shares `reader/prompt.js`, so deploy both files together, and redeploy `siri` when that file changes.
- `receipt`: reads a shop receipt from photos (Claude Haiku 5.5), the same way as `recipe`: saves nothing, keeps no pictures, and shares the sign-in check and daily limit.
- `recipe`: reads a recipe from screenshots (Claude Haiku 5.5) and returns it. Saves nothing and keeps no pictures. Shares the reader's sign-in check, shop notes and daily limit.

**Meals:** The recipe search looks at names and ingredients (`search` in `meals.js`), and typing when choosing a dinner narrows the list the same way. `draw()` leaves the search box alone while someone is typing in it. Add a recipe, choose screenshots, check it, Save. Pick a dinner for each of the next seven days, or type one like "Leftovers". Picking a recipe for a day, "Shop for these dinners", or ticking recipes, opens "What do you need?": nothing starts ticked, the same thing in two recipes is added up, and things probably in the cupboard go last. Only what's ticked goes on the shopping list. The app shrinks pictures before sending and cuts long scrolling screenshots into pieces so the words stay readable.

**The usuals:** work themselves out. The database notes the day each time a thing is ticked off as bought (`bought_days`, last 20, kept by a trigger so Siri and older copies of the app count too; the × doesn't count and undo takes the day off). `isUsual()` in `shops.js` shows a thing after three buys spread over at least two weeks, and drops it when it's gone three times its normal gap, or four weeks if longer. The tick "One of our usuals" still wins: ticked is `usual`, unticked is `not_usual`.

**Taking things off the list:** the × beside an item on the shopping page means "not needed": it comes off without counting as bought, and its row stays so the shop is remembered. Delete, inside the item, forgets it altogether.

**Siri:** a loop, as Ben asked: Siri repeats back what it added, asks for anything else or anything to fix, and stops at "no" or "that's all". Each turn saves straight away, so walking off loses nothing. Corrections can only touch what that conversation added (`private.siri_chats`). Exact words are kept 30 days in `private.siri_said`. If Claude can't be reached, the words go on the jobs list as they are. Each person makes their own key in the app ("Set up Siri"); only a scrambled copy is stored, and a new key turns the old one off. The shortcut stops when the answer contains `done`. To try a sentence without saving, post `{"words","today","made":[],"shopping":[]}` to `siri` with the `x-copy-token` header, as for `reader` below.

**Children:** one row each in `kids` (name, other names, birthday, and `facts`: sizes, school, health, good to know). An event or job shows on a child's page if its title has one of their names. `items.kids` is only filled when a person ticks "About" themselves or adds from that child's page, and then it wins over the title (an empty list means nobody). Jobs belonging to a child's event show too. Sizes ask "Still right?" after 120 days; saving counts as checking. Tests use invented children: keep real names out of here.

**Birthdays:** one list, soonest first, with present ideas for each person. The children come from `kids` by themselves (their ideas are the "Present ideas" detail on their page), so nothing is typed twice; everyone else is in `birthdays`. The year can be left out: `year_known` is then false and the year in `born` means nothing. The database hides an entry whose first name is Ben or Bridget from that person's own sign-in, using `private.me_name()`. That goes by who is signed in, so a shared screen shows whatever its sign-in may see. Birthdays aren't on the calendar or copied to Google. Under the list, "Other events" shows the next UK and Australian Mother's Day and Father's Day. `otherDays()` in `kids.js` works the dates out each year (UK Mother's Day is three weeks before Easter), so dates aren't stored; add another day there.

**Top of the Money page:** the balance day by day for a year, with a dot on each month's high point, then everything spent this year so far beside the same dates in the two years before (it follows the Calendar or Financial year switch).
- A high point is the most in the bank on a day pay came in: $1,000 or more in the Income category (`PAY` in `money-refresh/summary.js`). Without that rule, pay arriving late in a month makes the next month's high its 1st. A month waits for its first pay before it gets a dot.
- `daily()` walks back from today's balance. Money moved between their own accounts can land on different days, so both halves are left out.
- `soFar()` counts whole payments when they were paid, like the month totals, so a payment shared over several weeks isn't spread here. A year the records don't reach shows no figure. PocketSmith goes back to about the start of 2024.
- The page still works with a summary from before this (`days` and `sofar` missing).

**Budgets, on the Money page:** each category is shown over the period its own PocketSmith budget is set to (week, month, three months, year): spent so far, the budget, and last year's average for the same stretch up to today. `track()` in `money-refresh/summary.js` works it out; `money.js` draws it. PocketSmith's groups decide the two areas: Discretionary is discretionary; Controllable Essentials and Fixed are non-discretionary. Each budget says On track, A little ahead, Running ahead or Over budget, beside its share up to today (Ben asked for this). Categories with no budget come last in each area: this month so far, with a bar for this year above one for last year. "A little ahead" is within a tenth of the whole budget, and isn't counted at the top of the page.
- The app reads the amounts as set (PocketSmith "events"), not PocketSmith's own budget figures. Those carry in old overspending wherever rollover is on, which left the groceries budget at nothing in January 2027.
- Only budgets in `ROLLS` roll over, from the date given there, and only weekly ones. Now: Eating Out, from Monday 28 December 2026, as Ben chose. A week's leftovers add to the next; going over comes off it.
- One payment can be shared over several weeks or months: tap the payment, then "Count it", over weeks or months. Weeks start on the Monday of the week it was paid and months on the 1st, so the shares line up with the budgets. `payment_share()` keeps one row per payment in `private.money_spreads` (`017`, `019`), and `shareDays()` in `money.js` shows the same days before saving, so change both together. It counts a little each day in the budgets, the category says how much is still to count, and PocketSmith isn't touched. The month totals and bank balance still show the whole payment when it was paid. It's found by its PocketSmith id, or else by name, exact amount and date within ten days.
- Weeks start on Monday (Ben's choice, also set in PocketSmith), but a weekly budget's week really runs from the weekday its budget starts on in PocketSmith. PocketSmith can't move a budget's start date: make a new one and delete the old.

**Payments under a category:** tap a category on the Money page to see its payments for that budget's period, dearest first; tap a payment to move it. A move changes the category in PocketSmith, offers Undo, and sets off `money-refresh`, so the totals catch up within seconds (`settle()` in `app.js` looks again until they do). `paymentsIn()` in `payments/list.js` has to count the same payments as `summary()`; a test compares them. A payment shared over several weeks shows its whole amount and how much has counted, in later months too. Refunds come last, as "back". Either of them can see every payment, presents included. 
- **Always do this for this shop**, a tick when the category is changed, also makes a PocketSmith category rule for later payments; older ones stay put. The words come from the payment's name, less any numbers, and can be changed first. PocketSmith uses the first rule that fits and its API can't change or delete rules, so `payments` looks for an existing one first (`ruleFor()`). If there is one for another category it makes none, and says which rule to change in PocketSmith. Undo puts the payment back but leaves the rule.

**Receipts, on the Money page** (`020_receipts.sql`): photos of a receipt are read by `receipt`, checked on screen and saved as a list of items in `receipts`. The photos aren't kept. Add one from a payment (tap it, "Add a receipt"), or with "Add a receipt" further down the page, before the bank shows the payment. `pairUp()` in `receipts.js` ties the two together: by the payment it was added from, or else the same amount to the cent, from three days before to ten days after, and a word of the shop's name in common. The check box says when the items don't add up to the total, when the receipt and payment differ, and when it looks like one already added. "What you bought" adds the items up by type, then item, then each time it was bought, over the last 4 weeks, 3 months or 12 months, with a search for an item or shop. It only knows about receipts they've added, so it isn't compared with budgets. Earlier item names are sent along, so milk stays "milk". The list of types is in `receipts.js` and `receipt/prompt.js` and must match. Receipts load only on the Money page (the last 400 days), because they add up. Both of them see every receipt, presents included.

**Presents and events they add, under "Other events":** the `occasions` table (`016_occasions.sql`). It holds events they add, like a wedding (a day, maybe every year, or no day yet; a one-off drops off once it's past), and present ideas for the Mother's and Father's Days, whose rows have fixed ids like `uk-mothers`. Each event has two boxes: ideas both see, and "Secret present ideas". Secret ones are a separate row, id `<event>:<name>` with `only_for` set, which the database refuses to the other person. Deleting an event leaves the other person's secret row behind, out of sight, so undo brings it back. These aren't on the calendar.

**A profile only one of them sees:** a row in `kids` with `only_for` set to `Ben` or `Bridget` (`013_only_for.sql`). The database hides it from the other person's sign-in, and the app shows it ("Just for Ben", on the home page) whenever that person is signed in. Gift ideas on it are split into Birthday, Valentine's Day and Anniversary, plus any other occasion. The Birthday ones are the same list as that person's present ideas in Birthdays, where the profile shows by itself, so don't add a second entry there. It is kept in `own`, apart from `kids`, so it never appears under Children or "About", and it has no "add a job" button because events and jobs are shared unless ticked otherwise. The app can't create one: add the row in the database, after `main` is updated, or the older app lists it as a child. It isn't hidden on a device signed in as Ben, so think about that before the wall iPad.

**Only I can see this:** a tick on any job or event (`items.only_for`, `015_just_for_me.sql`). The database refuses it to the other person's sign-in; everything else shows to both, and there is no Everyone/Ben/Bridget menu any more. The app asks the database who is signed in (`who_am_i()`, kept in `me`) and hides the tick if it can't tell. Ticking sets `who` to that person and replaces the "who" button with "Only you". Private events never go to the shared Google calendar, and ticking it later takes the event off there (unticking puts it back). Making an event private makes its jobs private too; sharing it again leaves its jobs private until each is unticked. A job added from inside a private event is private. `rowFor()` leaves `only_for` out when saving something shared, so a screen that's behind can't undo the tick. Siri and the reader can't set it. Another screen already open may show the item until it next refreshes (five minutes at most).

**Coming up and Looking forward:** two lists Ben and Bridget choose themselves; nothing gets in by itself. Coming up is events ticked "Important" (a first day at school, say), added there directly or with one tap from "Also on the calendar". Looking forward is events ticked "Something to look forward to". An event can be in both, and either can wait without a date. Both are ordinary events, so ones with a date show on the calendar and copy to Google. The reader can set `big` but not `important`; people tick that on the check screen or later.

**Adding something:** known shopping goes straight on the list. Anything else goes to `reader`, then the "Is this right?" screen, then Save. If Claude can't be reached, `words.js` has a go and the screen says so. The check screen also warns when an event or job is already there (`twin()` in `words.js`: same words, same day or repeat; a different time or person counts as different). It only warns; nothing is blocked or merged. Siri doesn't check this yet.

**Event or job:** one tick box at the top of the change box, "It's a job, to tick off when it's done" (it replaced the Kind menu). Turning an event into a job keeps the day, time, person, notes and repeats, takes it out of Coming up and Looking forward and off the Google calendar, and one over several days becomes a job on its first day. Undo, or unticking, puts it back; only undo also brings back the last day and the two lists.

**Jobs that weren't done carry over:** a job not ticked on its day shows on today, first, saying "Was due Mon 28 Dec", until it's ticked. Nothing in the database changes: `missed()` and `falls()` in `words.js` work it out, so the job keeps the day it was for, and Siri and the reader aren't involved. It leaves its old day on the calendar. A one-off ticked late then sits on the day it was done. A repeating job carries its latest time only, and stops when it's ticked, skipped or comes round again, so a daily job never doubles; ticking it counts for the day it was for, so it leaves today. Events never carry over.

**Order of the shopping list:** shops in the order of `SHOPS`, then parts of the shop in the order of `SECTIONS`, both in `shops.js`. Ben wants fruit and veg first, then bakery, as you meet them walking in. That's why Panetta's, where most of them come from, leads.

**Choosing a shop:** the shop they named, then where that thing went before, then Claude (which sees past choices), then the rules in `shops.js`, then Woolworths. `chosen` marks shops a person picked.

**Chemist Warehouse:** wipes, nappy cream, children's medicine, sun lotion, skin care and vitamins go there by themselves; nappies and formula stay at Aldi, shampoo and soap at Woolworths. The list of shops is in three places that must match: `shops.js`, `reader/prompt.js` and `recipe/prompt.js`. The split Claude follows is words in `private.reader_about.shops`, so a new shop needs a line there too. Moving one cream by hand never moves the cooking kind (`shopFor()`), and "sun lotion" isn't read as Sunday.

## Testing
```
python3 tests/app.py --shots /tmp     # the real page with a pretend database, phone and wall sizes (needs playwright)
python3 tests/app.py siri shops       # just the named ones
node tests/logic.mjs                  # sentence rules, shops, reader checks, Google format, money sums, Siri
node tests/meals-database.mjs         # the same for recipes and dinners
node tests/siri-database.mjs          # the Siri database changes in a throwaway database (needs pglite, see the top of the file)
node tests/kids-database.mjs           # the same for the children and private profiles
node tests/usuals-database.mjs         # the same for the days things were bought
node tests/private-database.mjs        # the same for "Only I can see this", and that it stays off Google
node tests/birthdays-database.mjs      # the same for birthdays, and nobody sees the entry about themselves
node tests/spreads-database.mjs        # the same for payments shared over several weeks
node tests/payments-database.mjs       # the same for who may ask for payments
node tests/receipts-database.mjs       # the same for receipts
node tests/occasions-database.mjs      # the same for other events and secret present ideas
```
`tests/fake.js` is invented data; keep it that way. Add a test with each feature, and break something on purpose to see it fail.

To try the live `reader` with real sentences (saves nothing, costs a fraction of a cent, about 8 at a time or it says "busy"):
```sql
select net.http_post(url := '<project url>/functions/v1/reader',
  body := jsonb_build_object('text','...','page','','shops',true,'today','2027-01-05','opt','{"speaker":"Ben"}'::jsonb),
  headers := jsonb_build_object('Content-Type','application/json','x-copy-token',
    (select decrypted_secret from vault.decrypted_secrets where name = 'calendar_copy_token')));
-- a few seconds later
select status_code, content from net._http_response order by id desc limit 1;
```
Never print that token. To push the other two along: `select private.calendar_ping();` and `select private.money_ping();`

## Going live
Order matters: database first, then functions, then `main`. Keep each step working with the version before it. Afterwards check Vercel says success, and that the calendar queue is clear: `select count(*) from private.calendar_sync where waiting or error is not null;`

## Things that have caught us out
- **iPhone microphone:** web pages, above all Home Screen ones, can look like they're listening and never return a word. The app gives up after a few seconds and points to the keyboard's microphone.
- **iPhone keyboard:** it only appears when a tap moves *into* a box. So open boxes with `pop()`, and don't focus a field or make it read-only from code on touch screens.
- **Home Screen app:** there's no refresh button. New versions need a full close and reopen, and the icon has its own sign-in.
- **"Change password"** only shows once signed in, at the bottom of the page.
- The database refuses an `update` with no `where`, even inside a function.
- Events the app made have ids starting `fam`. Older Google events were linked in and keep their past.
- PocketSmith sends long lists a page at a time, budgets included. Reading one page gave a year-old slice with no current budgets and no error, so use `all()` in `money-refresh`.
- PocketSmith counts refunds as income; the summary takes them off the spending instead.
- The deploy tool may refuse `reader/index.ts` by reference, thinking it holds a key. It doesn't; send the text in full.
- **Doubles:** a repeating job is one row but shows on every day it falls, so two spare rows can look like eight. Count the rows before deleting. Deleting through the Supabase tool asks Ben to confirm, and times out after a minute. So does changing a table's rules. The iPhone app didn't show that question, but it went through with him in the Mac app, so wait until he's at the Mac.
- Tiles hide what overflows, so a broken layout can look fine by page width alone. The tests check each tile.

## Next, roughly in order
- **Jobs that weren't done carry over** was built 2027-01-02 and waits for Ben's yes. It needs nothing in the database or functions, only `main`.
- **Fruit and veg, then bakery, first on the shopping list** went live 2027-01-02.
- **Private jobs and events, and no menu at the top**: went live 2027-01-01. Possible next: let the reader and Siri hear "just for me", and give the wall iPad its own sign-in so it shows only shared things.
- **Chemist Warehouse** as a shop went live 2027-01-01.
- **Turning an event into a job** with a tick box went live 2027-01-01.
- **Birthdays** went live 2026-12-31, with Ben and Bridget's own entries hidden from them, as Ben chose. Next: they add people and ideas. "Other events" (Mother's and Father's Days) went live 2027-01-01. **Present ideas for those, and adding events like weddings**, went live 2027-01-01. Possible next: birthdays on the calendar, and adding a present idea from the bar or Siri.
- **Coming up and Looking forward split** went live 2026-12-30. It took out the automatic "On the way" and "To think about" lists. Possible next: let the reader and Siri hear "this is important".
- **Gift ideas on Bridget's profile** (birthday, Valentine's Day, anniversary) went live 2027-01-01.
- **Bridget's profile, for Ben only** went live 2026-12-31. Next: Ben fills it in and says what's missing.
- **Usuals that learn** went live 2027-01-01. Nothing learnt can show until about two weeks of ticking off, so check around mid-January. Possible next: put the ones probably running low first.
- **The × on shopping items** went live 2026-12-31. Taking off a whole dinner's ingredients was tried too, and Ben said not to worry about it, so don't build it again unless he asks.
0. **Children's pages** went live 2026-12-30, tested with invented children. Next: Ben and Bridget fill in birthdays and sizes, and say what's missing.
1. **"Hey Siri, home job"** went live 2026-12-30, tried with made-up sentences only. Next: Ben builds the shortcut from "Set up Siri" and tests it on the iPhone, locked and unlocked. Once it works, he can share it with Bridget, who makes their own key. Watch for a bare weekday being read as the one just gone (seen once in 8 tries; Siri does say "This day has already passed"). Afterwards: "Hey Siri, what's on".
2. **Meals** went live 2026-12-30. Recipe search went live 2026-12-31. Picking a recipe for a day opens "What do you need?" straight away (live 2027-01-02); it stays quiet for typed dinners and when the same recipe is picked again for that day. Reading was tried on one made-up screenshot, `tests/recipe-screenshot.txt` (send it to `recipe` as `{"images":["..."]}` with the `x-copy-token` header; the database can fetch it from GitHub with `net.http_get`). Next: try real screenshots on both iPhones. Ideas: recipes from a link, dinners on the calendar.
3. **Budgets** went live 2027-01-01, with each category on track or not, and against last year. All the budgets matched PocketSmith when checked. Next: Ben and Bridget may set amounts for categories with none, and say whether groceries, alcohol or clothing should roll over too. The `money_targets` table can go once nobody has the old app open.
   **Sharing a payment over several weeks** went live 2027-01-01, with one set up. Ben wanted it done in PocketSmith, but that means splitting it into future-dated payments, which PocketSmith warns can make balances wrong, and there is no un-split.
   **Payments under each category** went live 2027-01-01, for both of them and with every category open, presents too, as Ben chose. Each category checked added up to its total, and PocketSmith accepted a change from the app's key. Not tried yet: undo for a payment that had no category (there were none). 
   **Balance graph first, high points, and spending against the last two years** went live 2027-01-02. With the real records, each day's balance matched the month ends and the yearly totals matched the month totals. `money-refresh` has the new `summary.js`; `payments` still runs the one before, which is fine because nothing it uses changed.
   **Sharing a payment from the app, and rules for a shop** went live 2027-01-02, and the coffee still counted the same afterwards. Making a rule can't be tried without leaving one behind, so Ben's first real one is the test: check it in PocketSmith.
   **Receipts** go live 2027-01-02. Reading was tried on one made-up receipt, `tests/receipt-photo.txt` (send it to `receipt` the way recipes are tried above): every price, the date and the total came out right, but one shortened name was misread some of the time. Savings under an item are marked by Claude and taken off by `clean()`, because Claude kept leaving them as lines of their own. Next: real receipts, above all long supermarket ones. Possible next: price changes for one item, and Claude answering questions about what they bought.
4. **Refreshing itself:** check for a new version when opened, and overnight for the wall screen, but never mid-typing.
5. **Wall iPad.** Later ideas: sorting school notes from a photo.
