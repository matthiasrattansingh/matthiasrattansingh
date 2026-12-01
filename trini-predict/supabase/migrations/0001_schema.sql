-- Trini Predict — shared multi-user schema.
-- All money-moving logic runs in SECURITY DEFINER functions so the browser can
-- only READ tables; every write goes through a checked function.
-- Units: play points; prices in cents (1–99); a winning share pays 100c = 1 point.

create extension if not exists pgcrypto;

-- ------------------------------------------------------------------ tables

create table public.profiles (
  id uuid primary key,                         -- = auth.users.id for real users; random for demo users
  display_name text not null,
  play_balance numeric(12,2) not null default 1000,
  total_funded numeric(12,2) not null default 1000,
  is_18_confirmed boolean not null default false,
  is_admin boolean not null default false,
  is_demo boolean not null default false,
  last_reset_date date,
  created_at timestamptz not null default now(),
  constraint display_name_len check (char_length(display_name) between 2 and 24),
  constraint balance_nonneg check (play_balance >= 0)
);
create unique index profiles_display_name_ci on public.profiles (lower(display_name));

create table public.market_events (
  id text primary key,
  title text not null,
  category text not null,
  description text not null default '',
  resolution_criteria text not null,
  resolution_source text not null,
  resolution_date date not null,
  closes_at timestamptz not null,
  image_emoji text not null default '🎶',
  note text,
  placeholders text[] not null default '{}'
);

create table public.markets (
  id text primary key,
  slug text not null,
  question text not null,
  category text not null check (category in ('CPL Cricket','Weather','Soca & Carnival','Food & Prices','Culture','Energy','Government & Public Life')),
  description text not null default '',
  current_yes_price numeric(5,1) not null check (current_yes_price between 0 and 100),
  volume integer not null default 0,
  liquidity_note text not null default '',
  opens_at timestamptz not null default now(),
  closes_at timestamptz not null,
  resolution_date date not null,
  resolution_source text not null check (char_length(trim(resolution_source)) > 0),
  resolution_criteria text not null check (char_length(trim(resolution_criteria)) > 0),
  status text not null default 'open' check (status in ('open','closed','resolved-yes','resolved-no')),
  resolution_note text,
  resolved_at timestamptz,
  image_emoji text not null default '❓',
  featured boolean not null default false,
  event_id text references public.market_events(id),
  outcome_label text,
  key_facts jsonb not null default '[]',
  price_check jsonb,
  price_evidence jsonb,
  placeholders text[] not null default '{}',
  admin_note text,
  created_at timestamptz not null default now()
);

create table public.positions (
  user_id uuid not null references public.profiles(id) on delete cascade,
  market_id text not null references public.markets(id) on delete cascade,
  yes_shares integer not null default 0 check (yes_shares >= 0),
  no_shares integer not null default 0 check (no_shares >= 0),
  avg_yes numeric(6,2) not null default 0,
  avg_no numeric(6,2) not null default 0,
  primary key (user_id, market_id),
  constraint position_limit check (yes_shares + no_shares <= 200)
);
create index positions_market on public.positions (market_id);

create table public.trades (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  market_id text not null references public.markets(id) on delete cascade,
  side text not null check (side in ('yes','no')),
  action text not null check (action in ('buy','sell')),
  shares integer not null check (shares > 0),
  price_at_trade numeric(6,2) not null,
  total_cost numeric(12,2) not null,
  created_at timestamptz not null default now()
);
create index trades_market_time on public.trades (market_id, created_at desc);
create index trades_user_time on public.trades (user_id, created_at desc);

create table public.payouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  market_id text not null references public.markets(id) on delete cascade,
  winning_side text not null,
  shares integer not null,
  amount numeric(12,2) not null,
  created_at timestamptz not null default now()
);
create index payouts_user on public.payouts (user_id);

create table public.price_history (
  id bigserial primary key,
  market_id text not null references public.markets(id) on delete cascade,
  t timestamptz not null default now(),
  p numeric(5,1) not null
);
create index price_history_market_t on public.price_history (market_id, t);

-- ------------------------------------------------------------------ RLS: public read, no direct writes

alter table public.profiles enable row level security;
alter table public.market_events enable row level security;
alter table public.markets enable row level security;
alter table public.positions enable row level security;
alter table public.trades enable row level security;
alter table public.payouts enable row level security;
alter table public.price_history enable row level security;

create policy "read profiles" on public.profiles for select to anon, authenticated using (true);
create policy "read events" on public.market_events for select to anon, authenticated using (true);
create policy "read markets" on public.markets for select to anon, authenticated using (true);
create policy "read positions" on public.positions for select to anon, authenticated using (true);
create policy "read trades" on public.trades for select to anon, authenticated using (true);
create policy "read payouts" on public.payouts for select to anon, authenticated using (true);
create policy "read price history" on public.price_history for select to anon, authenticated using (true);

-- Live updates for prices and trades.
alter publication supabase_realtime add table public.markets, public.trades;

-- ------------------------------------------------------------------ sign-up: profile from auth metadata

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := trim(coalesce(new.raw_user_meta_data->>'display_name', ''));
  v_18 boolean := coalesce((new.raw_user_meta_data->>'is_18_confirmed')::boolean, false);
begin
  if not v_18 then
    raise exception 'You must confirm you are 18 or older to join.';
  end if;
  if char_length(v_name) < 2 or char_length(v_name) > 24 then
    raise exception 'Choose a display name of 2–24 characters.';
  end if;
  insert into public.profiles (id, display_name, is_18_confirmed)
  values (new.id, v_name, true);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.display_name_available(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (select 1 from public.profiles where lower(display_name) = lower(trim(p_name)));
$$;

-- ------------------------------------------------------------------ helpers

create or replace function public.tt_today()
returns date
language sql
stable
set search_path = ''
as $$ select (now() at time zone 'America/Port_of_Spain')::date $$;

create or replace function public.require_admin()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and is_admin) then
    raise exception 'Admin only.';
  end if;
end;
$$;

-- ------------------------------------------------------------------ trading

-- Pricing rule (same as lib/markets.ts): every 10 shares bought on a side moves
-- that side's price up 1c (selling moves it down 1c); a fill is charged the
-- average of the before/after price; prices stay within 1c–99c.
create or replace function public.place_trade(p_market_id text, p_side text, p_action text, p_shares integer)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_user public.profiles;
  v_m public.markets;
  v_pos public.positions;
  p0 numeric; p1 numeric; v_avg numeric; v_total numeric; v_new_yes numeric;
  v_held integer; v_side_held integer;
begin
  if v_uid is null then raise exception 'Join Trini Predict first to start trading.'; end if;
  if p_side not in ('yes','no') or p_action not in ('buy','sell') then raise exception 'Invalid trade.'; end if;
  if p_shares is null or p_shares <= 0 then raise exception 'Enter a whole number of shares (1 or more).'; end if;

  select * into v_user from public.profiles where id = v_uid for update;
  if not found then raise exception 'Profile not found.'; end if;
  if not v_user.is_18_confirmed then raise exception 'Please confirm you are 18 or older before trading.'; end if;

  select * into v_m from public.markets where id = p_market_id for update;
  if not found then raise exception 'Market not found.'; end if;
  if v_m.status <> 'open' or v_m.closes_at <= now() then raise exception 'This market is no longer open for trading.'; end if;

  select * into v_pos from public.positions where user_id = v_uid and market_id = p_market_id for update;
  if not found then
    v_pos := row(v_uid, p_market_id, 0, 0, 0, 0)::public.positions;
  end if;
  v_held := v_pos.yes_shares + v_pos.no_shares;
  v_side_held := case when p_side = 'yes' then v_pos.yes_shares else v_pos.no_shares end;

  p0 := case when p_side = 'yes' then v_m.current_yes_price else round(100 - v_m.current_yes_price, 1) end;
  p1 := round(greatest(1, least(99, case when p_action = 'buy' then p0 + p_shares / 10.0 else p0 - p_shares / 10.0 end)), 1);
  v_avg := round((p0 + p1) / 2, 2);
  v_total := round(p_shares * v_avg / 100, 2);
  v_new_yes := case when p_side = 'yes' then p1 else round(100 - p1, 1) end;

  if p_action = 'buy' then
    if v_held + p_shares > 200 then
      raise exception 'Position limit reached: you can hold at most 200 shares in one market. You hold %, so you can buy % more here.', v_held, greatest(0, 200 - v_held);
    end if;
    if v_total > v_user.play_balance then
      raise exception 'Not enough play points: this costs % pts and you have % pts.', v_total, v_user.play_balance;
    end if;
    if p_side = 'yes' then
      v_pos.avg_yes := round((v_pos.yes_shares * v_pos.avg_yes + p_shares * v_avg) / (v_pos.yes_shares + p_shares), 2);
      v_pos.yes_shares := v_pos.yes_shares + p_shares;
    else
      v_pos.avg_no := round((v_pos.no_shares * v_pos.avg_no + p_shares * v_avg) / (v_pos.no_shares + p_shares), 2);
      v_pos.no_shares := v_pos.no_shares + p_shares;
    end if;
    update public.profiles set play_balance = play_balance - v_total where id = v_uid;
  else
    if p_shares > v_side_held then
      raise exception 'You only hold % % shares in this market.', v_side_held, upper(p_side);
    end if;
    if p_side = 'yes' then
      v_pos.yes_shares := v_pos.yes_shares - p_shares;
      if v_pos.yes_shares = 0 then v_pos.avg_yes := 0; end if;
    else
      v_pos.no_shares := v_pos.no_shares - p_shares;
      if v_pos.no_shares = 0 then v_pos.avg_no := 0; end if;
    end if;
    update public.profiles set play_balance = play_balance + v_total where id = v_uid;
  end if;

  insert into public.positions as p (user_id, market_id, yes_shares, no_shares, avg_yes, avg_no)
  values (v_uid, p_market_id, v_pos.yes_shares, v_pos.no_shares, v_pos.avg_yes, v_pos.avg_no)
  on conflict (user_id, market_id) do update
    set yes_shares = excluded.yes_shares, no_shares = excluded.no_shares,
        avg_yes = excluded.avg_yes, avg_no = excluded.avg_no;

  update public.markets set current_yes_price = v_new_yes, volume = volume + p_shares where id = p_market_id;
  insert into public.trades (user_id, market_id, side, action, shares, price_at_trade, total_cost)
  values (v_uid, p_market_id, p_side, p_action, p_shares, v_avg, v_total);
  insert into public.price_history (market_id, p) values (p_market_id, v_new_yes);

  return json_build_object(
    'new_balance', (select play_balance from public.profiles where id = v_uid),
    'avg_price', v_avg, 'total', v_total, 'new_yes_price', v_new_yes);
end;
$$;

create or replace function public.daily_reset()
returns numeric
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user public.profiles;
begin
  select * into v_user from public.profiles where id = auth.uid() for update;
  if not found then raise exception 'Join first.'; end if;
  if v_user.play_balance >= 10 then
    raise exception 'Reset is available when your balance drops below 10 pts.';
  end if;
  if v_user.last_reset_date = public.tt_today() then
    raise exception 'You have already reset today. Come back tomorrow — there is no rush.';
  end if;
  update public.profiles
     set total_funded = total_funded + (1000 - play_balance),
         play_balance = 1000,
         last_reset_date = public.tt_today()
   where id = v_user.id;
  return 1000;
end;
$$;

-- ------------------------------------------------------------------ leaderboard

create or replace function public.get_leaderboard(p_limit integer default 50)
returns table (user_id uuid, display_name text, is_demo boolean, net_worth numeric, profit numeric, trades bigint)
language sql
stable
security definer
set search_path = ''
as $$
  with pv as (
    select p.user_id,
           sum(case when m.status in ('open','closed')
                    then (p.yes_shares * m.current_yes_price + p.no_shares * (100 - m.current_yes_price)) / 100
                    else 0 end) as value
      from public.positions p join public.markets m on m.id = p.market_id
     group by p.user_id
  ), tc as (
    select user_id, count(*) as n from public.trades group by user_id
  )
  select u.id, u.display_name, u.is_demo,
         round(u.play_balance + coalesce(pv.value, 0), 2) as net_worth,
         round(u.play_balance + coalesce(pv.value, 0) - u.total_funded, 2) as profit,
         coalesce(tc.n, 0) as trades
    from public.profiles u
    left join pv on pv.user_id = u.id
    left join tc on tc.user_id = u.id
   where coalesce(tc.n, 0) > 0 or u.is_demo
   order by profit desc
   limit greatest(1, least(p_limit, 200));
$$;

-- ------------------------------------------------------------------ admin

create or replace function public.admin_create_market(p jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id text := coalesce(nullif(p->>'id', ''), 'market-' || substr(gen_random_uuid()::text, 1, 8));
  v_base text;
  n integer := 2;
begin
  perform public.require_admin();
  if coalesce(trim(p->>'question'), '') = '' or coalesce(trim(p->>'resolution_criteria'), '') = ''
     or coalesce(trim(p->>'resolution_source'), '') = '' or coalesce(p->>'resolution_date', '') = ''
     or coalesce(p->>'closes_at', '') = '' then
    raise exception 'Question, criteria, source, resolution date and closing date are all required.';
  end if;
  v_base := v_id;
  while exists (select 1 from public.markets where id = v_id) loop
    v_id := v_base || '-' || n; n := n + 1;
  end loop;
  insert into public.markets (id, slug, question, category, description, current_yes_price, liquidity_note,
      closes_at, resolution_date, resolution_source, resolution_criteria, image_emoji, key_facts, price_check, event_id, outcome_label)
  values (v_id, v_id, p->>'question', p->>'category', coalesce(p->>'description', ''),
      greatest(1, least(99, coalesce((p->>'current_yes_price')::numeric, 50))),
      'Prototype market maker: every 10 shares bought moves the price 1c. Play points only.',
      (p->>'closes_at')::timestamptz, (p->>'resolution_date')::date, p->>'resolution_source', p->>'resolution_criteria',
      coalesce(p->>'image_emoji', '❓'), coalesce(p->'key_facts', '[]'::jsonb),
      case when jsonb_typeof(p->'price_check') = 'object' then p->'price_check' else null end,
      nullif(p->>'event_id', ''), nullif(p->>'outcome_label', ''));
  insert into public.price_history (market_id, p) select v_id, current_yes_price from public.markets where id = v_id;
  return v_id;
end;
$$;

create or replace function public.admin_update_market(p_id text, p jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_admin();
  update public.markets set
    question = coalesce(p->>'question', question),
    outcome_label = case when p ? 'outcome_label' then p->>'outcome_label' else outcome_label end,
    description = coalesce(p->>'description', description),
    resolution_criteria = coalesce(nullif(p->>'resolution_criteria', ''), resolution_criteria),
    resolution_source = coalesce(nullif(p->>'resolution_source', ''), resolution_source),
    closes_at = coalesce((p->>'closes_at')::timestamptz, closes_at),
    resolution_date = coalesce((p->>'resolution_date')::date, resolution_date),
    featured = coalesce((p->>'featured')::boolean, featured),
    price_check = case when p ? 'price_check' then p->'price_check' else price_check end,
    placeholders = case when p ? 'placeholders' then array(select jsonb_array_elements_text(p->'placeholders')) else placeholders end,
    admin_note = case when p ? 'admin_note' then p->>'admin_note' else admin_note end
  where id = p_id and status in ('open','closed');
  if not found then raise exception 'Market not found or already resolved.'; end if;
end;
$$;

create or replace function public.admin_close_market(p_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_admin();
  update public.markets set status = 'closed' where id = p_id and status = 'open';
  if not found then raise exception 'Only open markets can be closed.'; end if;
end;
$$;

-- Internal: resolve one market and pay winners (no admin check; callers check).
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
  return v_paid;
end;
$$;
revoke all on function public.resolve_market_internal(text, text, text, jsonb) from public, anon, authenticated;

create or replace function public.admin_resolve_market(p_id text, p_outcome text, p_note text, p_evidence jsonb default null)
returns numeric
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_admin();
  return public.resolve_market_internal(p_id, p_outcome, p_note, p_evidence);
end;
$$;

create or replace function public.admin_resolve_event(p_event_id text, p_winner text, p_note text)
returns numeric
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_paid numeric := 0;
  r record;
begin
  perform public.require_admin();
  if not exists (select 1 from public.markets where event_id = p_event_id and status not like 'resolved-%') then
    raise exception 'No unresolved markets in this event.';
  end if;
  for r in select id from public.markets where event_id = p_event_id and status not like 'resolved-%' loop
    v_paid := v_paid + public.resolve_market_internal(r.id, case when r.id = p_winner then 'yes' else 'no' end, p_note, null);
  end loop;
  return v_paid;
end;
$$;

-- Only expose what the app needs.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.require_admin() from public, anon;
revoke execute on function public.place_trade(text, text, text, integer) from public, anon;
revoke execute on function public.daily_reset() from public, anon;
revoke execute on function public.admin_create_market(jsonb) from public, anon;
revoke execute on function public.admin_update_market(text, jsonb) from public, anon;
revoke execute on function public.admin_close_market(text) from public, anon;
revoke execute on function public.admin_resolve_market(text, text, text, jsonb) from public, anon;
revoke execute on function public.admin_resolve_event(text, text, text) from public, anon;
grant execute on function public.place_trade(text, text, text, integer) to authenticated;
grant execute on function public.daily_reset() to authenticated;
grant execute on function public.admin_create_market(jsonb) to authenticated;
grant execute on function public.admin_update_market(text, jsonb) to authenticated;
grant execute on function public.admin_close_market(text) to authenticated;
grant execute on function public.admin_resolve_market(text, text, text, jsonb) to authenticated;
grant execute on function public.admin_resolve_event(text, text, text) to authenticated;
grant execute on function public.get_leaderboard(integer) to anon, authenticated;
grant execute on function public.display_name_available(text) to anon, authenticated;
