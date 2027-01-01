-- Sharing a payment over several weeks or months, from the app. tx is the payment's id in PocketSmith, so it still fits once the bank settles the name or amount.
alter table private.money_spreads alter column weeks drop not null, add column months int check (months between 1 and 24), add column tx bigint unique,
  drop constraint money_spreads_payee_check, add constraint money_spreads_payee_check check (char_length(payee) between 1 and 80),
  add constraint money_spreads_one_length check (num_nonnulls(weeks, months) = 1);

create function private.spreads_list() returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'tx', tx, 'payee', payee, 'amount', amount, 'paid', paid_on, 'start', starts_on, 'weeks', weeks, 'months', months,
    'end', case when months is null then starts_on + weeks * 7 else (starts_on + make_interval(months => months))::date end - 1) order by id), '[]') from private.money_spreads;
$$;
revoke all on function private.spreads_list() from public, anon, authenticated;

create or replace function public.money_spreads(p_token text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.calendar_token_ok(p_token) then return null; end if;
  return private.spreads_list();
end $$;
create or replace function public.payments_start(p_token text default null, p_again boolean default false) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not (coalesce(private.is_family(), false) or coalesce(private.calendar_token_ok(p_token), false)) then return null; end if;
  if p_again then perform private.money_ping(); end if;
  return jsonb_build_object('spreads', private.spreads_list());
end $$;

-- Weeks start on the Monday of the week it was paid, months on the 1st, so the shares line up with the budgets. No p_n means count it all at once again.
create function public.payment_share(p_tx bigint, p_payee text, p_amount numeric, p_paid date, p_n int default null, p_unit text default null, p_id bigint default null) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(private.is_family(), false) then return false; end if;
  if p_tx is null or p_n is not null and coalesce(p_unit, '') not in ('week', 'month') then raise exception 'not a share'; end if;
  delete from private.money_spreads where tx = p_tx or id = p_id;
  if p_n is not null then
    insert into private.money_spreads (tx, payee, amount, paid_on, starts_on, weeks, months)
      values (p_tx, left(p_payee, 80), p_amount, p_paid, date_trunc(p_unit, p_paid::timestamp)::date, case when p_unit = 'week' then p_n end, case when p_unit = 'month' then p_n end);
  end if;
  perform private.money_ping();
  return true;
end $$;
revoke all on function public.payment_share(bigint, text, numeric, date, int, text, bigint) from public, anon, authenticated;
grant execute on function public.payment_share(bigint, text, numeric, date, int, text, bigint) to authenticated;
