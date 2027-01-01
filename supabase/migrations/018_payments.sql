-- The payments under a category on the money page. They come straight from PocketSmith each time and none are kept here.
-- This says whether the person asking is family, and hands over the payments shared over several weeks. p_again brings the totals up to date after a move.
create function public.payments_start(p_token text default null, p_again boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not (coalesce(private.is_family(), false) or coalesce(private.calendar_token_ok(p_token), false)) then return null; end if;
  if p_again then perform private.money_ping(); end if;
  return jsonb_build_object('spreads', (select coalesce(jsonb_agg(jsonb_build_object('payee', payee, 'amount', amount, 'paid', paid_on, 'start', starts_on, 'weeks', weeks) order by id), '[]') from private.money_spreads));
end $$;
revoke all on function public.payments_start(text, boolean) from public, anon, authenticated;
grant execute on function public.payments_start(text, boolean) to authenticated, service_role;
