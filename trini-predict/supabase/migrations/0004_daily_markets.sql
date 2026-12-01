-- Daily markets: new Yes/No questions open automatically every day.
--   * Rain at Piarco (every day)            Weather — TTMS daily observation
--   * 32 °C or hotter at Piarco (every day) Weather — TTMS daily maximum
--   * Brent up on the day (weekdays)        Energy  — EIA Europe Brent spot (RBRTE)
--   * Henry Hub up on the day (weekdays)    Energy  — EIA Henry Hub spot (RNGWHHD)
-- Each market for day D opens about two days ahead and closes at 11:59 PM the night
-- before D. An hourly job creates upcoming markets and marks past-deadline markets
-- as closed. Admin still resolves each one from the named source with a note.

alter table public.markets add column if not exists series text;
create index if not exists markets_series on public.markets (series, closes_at);

create or replace function public.create_daily_markets(p_day date)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_words text := trim(to_char(p_day, 'FMDay FMDD FMMonth YYYY'));
  v_short text := trim(to_char(p_day, 'Dy FMDD Mon'));
  v_close timestamptz := ((p_day - 1)::text || ' 23:59:00-04')::timestamptz;
  v_month integer := extract(month from p_day);
  v_weekday boolean := extract(isodow from p_day) between 1 and 5;
  v_rain numeric := case when v_month between 1 and 5 then 30 when v_month = 12 then 55 else 65 end;
  v_hot numeric := case when v_month in (12, 1, 2) then 25 when v_month between 4 and 10 then 55 else 40 end;
  v_note text := 'Prototype market maker: every 10 shares bought moves the price 1c. Play points only.';
  v_station text := 'Piarco International Airport synoptic station (Trinidad and Tobago Meteorological Service)';
  n integer := 0;
  r record;
begin
  if v_close <= now() then return 0; end if;

  for r in
    select * from (values
      ('rain-piarco-' || p_day, 'daily-rain', 'Weather', '🌧️', v_rain,
       'Will it rain at Piarco on ' || v_words || '?',
       'Daily rain question for ' || v_short || '. Measurable rain only.',
       'Trinidad and Tobago Meteorological Service (MET Office) daily observation — ' || v_station || '.',
       'Resolves Yes if 0.2 mm or more of rain is recorded at the named station for ' || v_words || ' (00:00–23:59 local time). Resolves No if less than 0.2 mm is recorded. Admin records the exact rainfall reading in the resolution note. Trading closes at 11:59 PM the night before.',
       jsonb_build_array(jsonb_build_object('label','Day','value',v_words), jsonb_build_object('label','Station','value','Piarco (TTMS)'), jsonb_build_object('label','Threshold','value','0.2 mm or more of rain')),
       true),
      ('hot-piarco-' || p_day, 'daily-heat', 'Weather', '☀️', v_hot,
       'Will Piarco reach 32 °C or hotter on ' || v_words || '?',
       'Daily heat question for ' || v_short || ', using the day''s official maximum temperature.',
       'Trinidad and Tobago Meteorological Service (MET Office) daily maximum temperature — ' || v_station || '.',
       'Resolves Yes if the official maximum air temperature recorded at the named station for ' || v_words || ' is 32.0 °C or higher. Resolves No if it is 31.9 °C or lower. Admin records the exact maximum in the resolution note. Trading closes at 11:59 PM the night before.',
       jsonb_build_array(jsonb_build_object('label','Day','value',v_words), jsonb_build_object('label','Station','value','Piarco (TTMS)'), jsonb_build_object('label','Threshold','value','Daily maximum of 32.0 °C or higher')),
       true),
      ('brent-up-' || p_day, 'daily-brent', 'Energy', '🛢️', 50,
       'Will Brent crude be higher on ' || v_words || ' than on the previous trading day?',
       'Daily Brent question for ' || v_short || ', using the free EIA daily spot price.',
       'U.S. Energy Information Administration (EIA) — Europe Brent Spot Price FOB, daily, series RBRTE (eia.gov/dnav/pet/hist/RBRTED.htm).',
       'Compare the EIA Europe Brent Spot Price FOB (series RBRTE) for ' || v_words || ' with the value for the previous date EIA publishes. Resolves Yes if the price on ' || v_words || ' is higher. Resolves No if it is equal or lower, or if EIA publishes no price for that date (for example a market holiday). EIA posts prices with a short delay, so this resolves once the value appears. Trading closes at 11:59 PM the night before.',
       jsonb_build_array(jsonb_build_object('label','Day','value',v_words), jsonb_build_object('label','Benchmark','value','EIA Brent spot (RBRTE)'), jsonb_build_object('label','No price that day','value','Resolves No')),
       v_weekday),
      ('gas-up-' || p_day, 'daily-gas', 'Energy', '🔥', 50,
       'Will Henry Hub natural gas be higher on ' || v_words || ' than on the previous trading day?',
       'Daily natural gas question for ' || v_short || ', using the free EIA daily spot price.',
       'U.S. Energy Information Administration (EIA) — Henry Hub Natural Gas Spot Price, daily, series RNGWHHD (eia.gov/dnav/ng/hist/rngwhhdD.htm).',
       'Compare the EIA Henry Hub Natural Gas Spot Price (series RNGWHHD) for ' || v_words || ' with the value for the previous date EIA publishes. Resolves Yes if the price on ' || v_words || ' is higher. Resolves No if it is equal or lower, or if EIA publishes no price for that date. EIA posts prices with a short delay, so this resolves once the value appears. Trading closes at 11:59 PM the night before.',
       jsonb_build_array(jsonb_build_object('label','Day','value',v_words), jsonb_build_object('label','Benchmark','value','EIA Henry Hub spot (RNGWHHD)'), jsonb_build_object('label','No price that day','value','Resolves No')),
       v_weekday)
    ) as t(id, series, category, emoji, price, question, descr, source, criteria, facts, wanted)
  loop
    continue when not r.wanted;
    insert into public.markets (id, slug, question, category, description, current_yes_price, liquidity_note, opens_at,
        closes_at, resolution_date, resolution_source, resolution_criteria, image_emoji, key_facts, series)
    values (r.id, r.id, r.question, r.category, r.descr, r.price, v_note, now(), v_close,
        p_day + case when r.series in ('daily-brent','daily-gas') then 7 else 1 end,
        r.source, r.criteria, r.emoji, r.facts, r.series)
    on conflict (id) do nothing;
    if found then
      insert into public.price_history (market_id, p) values (r.id, r.price);
      n := n + 1;
    end if;
  end loop;
  return n;
end;
$$;

-- Hourly: close markets whose trading deadline has passed, and open the next two days.
create or replace function public.daily_maintenance()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := public.tt_today();
  n integer := 0;
begin
  update public.markets set status = 'closed' where status = 'open' and closes_at <= now();
  n := n + public.create_daily_markets(v_today + 1);
  n := n + public.create_daily_markets(v_today + 2);
  return n;
end;
$$;

revoke execute on function public.create_daily_markets(date) from public, anon, authenticated;
revoke execute on function public.daily_maintenance() from public, anon, authenticated;

create extension if not exists pg_cron;
select cron.schedule('trini-predict-daily-markets', '2 * * * *', $$select public.daily_maintenance()$$);

-- Open the first batch now.
select public.daily_maintenance();
