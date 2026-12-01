-- 1. Hide test data without deleting it (deleting needs owner approval; hiding is reversible).
alter table public.markets add column if not exists hidden boolean not null default false;
alter table public.profiles add column if not exists hidden boolean not null default false;
update public.markets set hidden = true where id like 'will-trinbago-knight-riders-beat-e2e-test-xi%';
update public.profiles set hidden = true where display_name in ('E2E Player', 'E2E Admin');

-- Leaderboards skip hidden accounts.
create or replace function public.get_leaderboard(p_limit integer default 50)
returns table (user_id uuid, display_name text, is_demo boolean, net_worth numeric, profit numeric, trades bigint)
language sql stable security definer set search_path = ''
as $$
  with pv as (
    select p.user_id,
           sum(case when m.status in ('open','closed')
                    then (p.yes_shares * m.current_yes_price + p.no_shares * (100 - m.current_yes_price)) / 100
                    else 0 end) as value
      from public.positions p join public.markets m on m.id = p.market_id
     group by p.user_id
  ), tc as (select user_id, count(*) as n from public.trades group by user_id)
  select u.id, u.display_name, u.is_demo,
         round(u.play_balance + coalesce(pv.value, 0), 2),
         round(u.play_balance + coalesce(pv.value, 0) - u.total_funded, 2),
         coalesce(tc.n, 0)
    from public.profiles u
    left join pv on pv.user_id = u.id
    left join tc on tc.user_id = u.id
   where (coalesce(tc.n, 0) > 0 or u.is_demo) and not u.hidden
   order by 5 desc
   limit greatest(1, least(p_limit, 200));
$$;

create or replace function public.get_season_leaderboard(p_month date default null, p_limit integer default 100)
returns table (user_id uuid, display_name text, is_demo boolean, calls bigint, correct bigint, skill numeric, best numeric)
language sql stable security definer set search_path = ''
as $$
  with bounds as (select date_trunc('month', coalesce(p_month, public.tt_today()))::date as m0)
  select u.id, u.display_name, u.is_demo, count(*), count(*) filter (where c.correct),
         round(sum(c.score), 2), max(c.score)
    from public.call_results c
    join public.profiles u on u.id = c.user_id
    join public.markets m on m.id = c.market_id
    cross join bounds b
   where (c.resolved_at at time zone 'America/Port_of_Spain')::date >= b.m0
     and (c.resolved_at at time zone 'America/Port_of_Spain')::date < (b.m0 + interval '1 month')::date
     and not u.hidden and not m.hidden
   group by u.id, u.display_name, u.is_demo
   order by sum(c.score) desc, count(*) filter (where c.correct) desc
   limit greatest(1, least(p_limit, 200));
$$;

-- 2. Linked prices for grouped events: after a trade on one outcome, the other open
--    outcomes are rescaled so the event's Yes prices add up to 100%.
create or replace function public.rebalance_event(p_event_id text, p_anchor text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_anchor numeric;
  v_rest numeric;
  v_target numeric;
begin
  if p_event_id is null then return; end if;
  select current_yes_price into v_anchor from public.markets where id = p_anchor;
  select sum(current_yes_price) into v_rest from public.markets
   where event_id = p_event_id and id <> p_anchor and status = 'open';
  if v_rest is null or v_rest <= 0 then return; end if;
  v_target := greatest(0, 100 - v_anchor);
  with upd as (
    update public.markets
       set current_yes_price = greatest(1, least(99, round(current_yes_price * v_target / v_rest, 1)))
     where event_id = p_event_id and id <> p_anchor and status = 'open'
    returning id, current_yes_price
  )
  insert into public.price_history (market_id, p) select id, current_yes_price from upd;
end;
$$;
revoke execute on function public.rebalance_event(text, text) from public, anon, authenticated;

create or replace function public.after_trade_rebalance()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare v_event text;
begin
  select event_id into v_event from public.markets where id = new.market_id;
  if v_event is not null then perform public.rebalance_event(v_event, new.market_id); end if;
  return new;
end;
$$;
revoke execute on function public.after_trade_rebalance() from public, anon, authenticated;
drop trigger if exists trades_rebalance_event on public.trades;
create trigger trades_rebalance_event after insert on public.trades
  for each row execute function public.after_trade_rebalance();

-- Normalise Road March 2027 to exactly 100% now: Machel 35, Voice 26, Bunji 11, Kes 7, Other 21.
update public.markets m set current_yes_price = v.p
  from (values ('road-march-song-a',35),('road-march-song-b',26),('road-march-song-c',11),('road-march-song-d',7),('road-march-song-e',21)) v(id,p)
 where m.id = v.id;
insert into public.price_history (market_id, p)
select id, current_yes_price from public.markets where event_id = 'road-march-2027';

-- 3. CPL next match: accurate wording instead of "TBC".
update public.markets set
  question = 'Will Trinbago Knight Riders win their opening match of CPL 2027?',
  key_facts = '[{"label":"Team","value":"Trinbago Knight Riders"},{"label":"Match","value":"TKR''s first CPL 2027 match — whoever and wherever it is"},{"label":"Schedule","value":"CPL usually publishes fixtures in March–April"},{"label":"Tie / no-result / abandoned","value":"Resolves No"}]'::jsonb,
  resolution_criteria = 'Resolves Yes if Trinbago Knight Riders win their first CPL 2027 match, per the official CPL match result. Resolves No if they lose. A tie, no-result, or abandoned match also resolves No (a match decided by a Super Over counts as a win for the Super Over winner). If that match is postponed, the market follows the rescheduled match. Trading closes at the scheduled first ball; until fixtures are published, the closing time shown is an estimate and will be moved to the real start time.'
where id = 'tkr-next-match';
