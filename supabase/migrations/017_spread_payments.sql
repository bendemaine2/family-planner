-- One payment shared over several weeks in the budgets, such as a bulk shop. The bank's own record isn't touched.
create table private.money_spreads (
  id bigint generated always as identity primary key,
  payee text not null check (char_length(payee) between 3 and 80), -- words in the payment's name
  amount numeric not null check (amount > 0),
  paid_on date not null,
  starts_on date not null,
  weeks int not null check (weeks between 1 and 104),
  created_at timestamptz not null default now()
);
alter table private.money_spreads enable row level security;
revoke all on private.money_spreads from public, anon, authenticated;

create function public.money_spreads(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.calendar_token_ok(p_token) then return null; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('payee', payee, 'amount', amount, 'paid', paid_on, 'start', starts_on, 'weeks', weeks) order by id), '[]') from private.money_spreads);
end $$;
revoke all on function public.money_spreads(text) from public, anon, authenticated;
grant execute on function public.money_spreads(text) to service_role;
