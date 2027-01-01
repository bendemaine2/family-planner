-- What was on each receipt, so spending can be looked at item by item. The photos themselves aren't kept.
create table public.receipts (
  id text primary key default gen_random_uuid()::text,
  shop text not null check (char_length(shop) between 1 and 80),
  bought_on date not null,
  total numeric(10,2) not null check (total between 0 and 100000),
  -- a list of {name, size, qty, amount, type}. amount is what was paid for that line, after any discount.
  items jsonb not null default '[]' check (jsonb_typeof(items) = 'array' and octet_length(items::text) <= 60000),
  -- the PocketSmith payment it belongs to, if it was added from one. Its name and amount are kept too,
  -- because a payment can get a new number once the bank finalises it.
  payment bigint,
  payee text not null default '' check (char_length(payee) <= 200),
  paid numeric(10,2),
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index receipts_created_by on public.receipts (created_by);
create index receipts_bought_on on public.receipts (bought_on);
create trigger receipts_touch before update on public.receipts for each row execute function private.touch();
alter table public.receipts enable row level security;
revoke all on public.receipts from public, anon, authenticated;
grant select, insert, update, delete on public.receipts to authenticated;
grant all on public.receipts to service_role;
create policy "family only" on public.receipts for all to authenticated
  using ((select private.is_family())) with check ((select private.is_family()));
alter publication supabase_realtime add table public.receipts;
