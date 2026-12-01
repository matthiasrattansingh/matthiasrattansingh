-- Credit for being right: a per-call skill score, monthly seasons and a personal record.
--
-- When a market resolves, every user still holding it gets one "call" on their net side
-- (the side with more shares), priced at their average entry price p (cents):
--   right -> score = 100 - p      wrong -> score = -p
-- Following a fair crowd price scores zero on average, so a positive score means you
-- beat the crowd. One call per market regardless of size: accuracy, not volume.

create table if not exists public.call_results (
  user_id uuid not null references public.profiles(id) on delete cascade,
  market_id text not null references public.markets(id) on delete cascade,
  side text not null check (side in ('yes','no')),
  entry_price numeric(6,2) not null,
  correct boolean not null,
  score numeric(6,2) not null,
  series text,
  resolved_at timestamptz not null default now(),
  primary key (user_id, market_id)
);
create index if not exists call_results_resolved on public.call_results (resolved_at);
alter table public.call_results enable row level security;
drop policy if exists "read call results" on public.call_results;
create policy "read call results" on public.call_results for select to anon, authenticated using (true);

create or replace function public.record_calls(p_market_id text, p_outcome text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.call_results (user_id, market_id, side, entry_price, correct, score, series, resolved_at)
  select p.user_id, p.market_id, s.side, s.entry, s.side = p_outcome,
         case when s.side = p_outcome then 100 - s.entry else -s.entry end,
         m.series, coalesce(m.resolved_at, now())
    from public.positions p
    join public.markets m on m.id = p.market_id
    cross join lateral (select case when p.yes_shares > p.no_shares then 'yes' else 'no' end as side,
                               case when p.yes_shares > p.no_shares then p.avg_yes else p.avg_no end as entry) s
   where p.market_id = p_market_id and p.yes_shares <> p.no_shares
  on conflict (user_id, market_id) do nothing;
$$;
revoke execute on function public.record_calls(text, text) from public, anon, authenticated;

-- Resolution now also records everyone's call.
create or replace function public.resolve_market_internal(p_id text, p_outcome text, p_note text, p_evidence jsonb)
returns numeric
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_m public.markets;
  v_paid numeric := 0;
  r record;
  v_shares integer;
begin
  if p_outcome not in ('yes','no') then raise exception 'Outcome must be yes or no.'; end if;
  if char_length(trim(coalesce(p_note, ''))) < 30 then
    raise exception 'A resolution note is required (at least 30 characters): say what was checked, when, and what the result was.';
  end if;
  select * into v_m from public.markets where id = p_id for update;
  if not found then raise exception 'Market not found.'; end if;
  if v_m.status like 'resolved-%' then raise exception 'Market is already resolved.'; end if;

  for r in select * from public.positions where market_id = p_id for update loop
    v_shares := case when p_outcome = 'yes' then r.yes_shares else r.no_shares end;
    if v_shares > 0 then
      update public.profiles set play_balance = play_balance + v_shares where id = r.user_id;
      insert into public.payouts (user_id, market_id, winning_side, shares, amount)
      values (r.user_id, p_id, p_outcome, v_shares, v_shares);
      v_paid := v_paid + v_shares;
    end if;
  end loop;

  update public.markets set
    status = 'resolved-' || p_outcome,
    resolution_note = trim(p_note),
    resolved_at = now(),
    current_yes_price = case when p_outcome = 'yes' then 100 else 0 end,
    price_evidence = coalesce(p_evidence, price_evidence)
  where id = p_id;
  insert into public.price_history (market_id, p) values (p_id, case when p_outcome = 'yes' then 100 else 0 end);
  perform public.record_calls(p_id, p_outcome);
  return v_paid;
end;
$$;
revoke all on function public.resolve_market_internal(text, text, text, jsonb) from public, anon, authenticated;

-- Backfill markets already resolved.
select public.record_calls(id, replace(status, 'resolved-', '')) from public.markets where status like 'resolved-%';

-- Season (calendar month, Trinidad time) skill leaderboard.
create or replace function public.get_season_leaderboard(p_month date default null, p_limit integer default 100)
returns table (user_id uuid, display_name text, is_demo boolean, calls bigint, correct bigint, skill numeric, best numeric)
language sql
stable
security definer
set search_path = ''
as $$
  with bounds as (
    select date_trunc('month', coalesce(p_month, public.tt_today()))::date as m0
  )
  select u.id, u.display_name, u.is_demo, count(*), count(*) filter (where c.correct),
         round(sum(c.score), 2), max(c.score)
    from public.call_results c
    join public.profiles u on u.id = c.user_id
    cross join bounds b
   where (c.resolved_at at time zone 'America/Port_of_Spain')::date >= b.m0
     and (c.resolved_at at time zone 'America/Port_of_Spain')::date < (b.m0 + interval '1 month')::date
   group by u.id, u.display_name, u.is_demo
   order by sum(c.score) desc, count(*) filter (where c.correct) desc
   limit greatest(1, least(p_limit, 200));
$$;
grant execute on function public.get_season_leaderboard(date, integer) to anon, authenticated;

-- One user's record (all time + this season) for the portfolio page.
create or replace function public.get_user_record(p_user uuid)
returns json
language sql
stable
security definer
set search_path = ''
as $$
  with c as (
    select cr.*, m.question,
           (cr.resolved_at at time zone 'America/Port_of_Spain')::date >= date_trunc('month', public.tt_today())::date as this_season
      from public.call_results cr join public.markets m on m.id = cr.market_id
     where cr.user_id = p_user
  )
  select json_build_object(
    'calls', count(*),
    'correct', count(*) filter (where correct),
    'skill', coalesce(round(sum(score), 2), 0),
    'season_calls', count(*) filter (where this_season),
    'season_correct', count(*) filter (where this_season and correct),
    'season_skill', coalesce(round(sum(score) filter (where this_season), 2), 0),
    'underdog_wins', count(*) filter (where correct and entry_price <= 25),
    'daily_correct', count(*) filter (where correct and series is not null),
    'best_score', max(score),
    'best_question', (select question from c order by score desc limit 1),
    'best_entry', (select entry_price from c order by score desc limit 1),
    'best_side', (select side from c order by score desc limit 1)
  ) from c;
$$;
grant execute on function public.get_user_record(uuid) to anon, authenticated;
