-- 觀察清單與趨勢通知：在 alerts.sql 之後，於 SQL Editor 執行一次。
-- 通知沿用 alerts.sql 的 LINE Bot（使用中）與通知對象。
begin;

create table public.watchlist (
  id bigint generated always as identity primary key,
  household_id uuid not null references public.households(id),
  market text not null check (market in ('TWSE', 'TPEX')),
  symbol text not null check (symbol ~ '^[0-9][0-9A-Z]{3,7}$'),
  name text not null default '' check (length(name) <= 50),
  created_at timestamptz not null default now(),
  unique (household_id, market, symbol)
);

-- kind：streak＝連續 N 日同方向且累計 ≥ X%；window＝N 日內累計漲跌幅 ≥ X%（direction 可為 either）
-- triggered：條件目前是否成立；由 false 變 true 時才通知，條件不成立後重置
create table public.watch_rules (
  id bigint generated always as identity primary key,
  watch_id bigint not null references public.watchlist(id) on delete cascade,
  kind text not null check (kind in ('streak', 'window')),
  direction text not null check (direction in ('up', 'down', 'either')),
  days integer not null check (days between 1 and 20),
  pct numeric not null check (pct > 0 and pct <= 100 and pct = round(pct, 2)),
  enabled boolean not null default true,
  triggered boolean not null default false,
  last_change numeric,
  last_close numeric,
  last_evaluated date,
  last_notified_at timestamptz,
  check (kind = 'window' or direction <> 'either')
);

alter table public.watchlist enable row level security;
alter table public.watch_rules enable row level security;
revoke all on public.watchlist, public.watch_rules from public, anon, authenticated;

create function public.watch_settings() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare family uuid := public.my_household();
begin
  if family is null then raise exception '此帳號尚未加入家庭帳簿'; end if;
  return jsonb_build_object('items', coalesce((select jsonb_agg(jsonb_build_object(
      'id', w.id, 'market', w.market, 'symbol', w.symbol, 'name', w.name,
      'rules', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'kind', r.kind, 'direction', r.direction,
          'days', r.days, 'pct', r.pct, 'enabled', r.enabled, 'triggered', r.triggered, 'last_change', r.last_change,
          'last_close', r.last_close, 'last_evaluated', r.last_evaluated, 'last_notified_at', r.last_notified_at) order by r.id)
        from public.watch_rules r where r.watch_id = w.id), '[]')) order by w.id)
    from public.watchlist w where w.household_id = family), '[]'));
end;
$$;

create function public.add_watch(p_market text, p_symbol text, p_name text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  family uuid := public.my_household();
  new_id bigint;
begin
  if family is null then raise exception '此帳號尚未加入家庭帳簿'; end if;
  p_symbol := upper(btrim(coalesce(p_symbol, '')));
  if coalesce(p_market, '') not in ('TWSE', 'TPEX') or p_symbol !~ '^[0-9][0-9A-Z]{3,7}$' then
    raise exception '請檢查股票代號與市場';
  end if;
  if (select count(*) from public.watchlist where household_id = family) >= 50 then
    raise exception '觀察清單最多 50 檔';
  end if;
  insert into public.watchlist (household_id, market, symbol, name)
  values (family, p_market, p_symbol, left(btrim(coalesce(p_name, '')), 50))
  on conflict (household_id, market, symbol) do update set name = excluded.name
  returning id into new_id;
  return new_id;
end;
$$;

create function public.delete_watch(p_id bigint) returns void
language sql security definer set search_path = '' as $$
  delete from public.watchlist where id = p_id and household_id = public.my_household();
$$;

-- p_id 為 null 時新增；否則更新（條件改變時重置觸發狀態）
create function public.save_watch_rule(p_id bigint, p_watch bigint, p_kind text, p_direction text, p_days integer, p_pct numeric, p_enabled boolean)
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  family uuid := public.my_household();
  new_id bigint;
begin
  if not exists (select 1 from public.watchlist where id = p_watch and household_id = family) then
    raise exception '找不到這檔觀察股票';
  end if;
  if coalesce(p_kind, '') not in ('streak', 'window') or coalesce(p_direction, '') not in ('up', 'down', 'either')
     or (p_kind = 'streak' and p_direction = 'either')
     or p_days is null or p_days not between 1 and 20
     or p_pct is null or p_pct <= 0 or p_pct > 100 or p_pct <> round(p_pct, 2) then
    raise exception '趨勢通知條件格式有誤';
  end if;
  if p_id is null then
    if (select count(*) from public.watch_rules where watch_id = p_watch) >= 10 then
      raise exception '每檔最多 10 條趨勢通知條件';
    end if;
    insert into public.watch_rules (watch_id, kind, direction, days, pct, enabled)
    values (p_watch, p_kind, p_direction, p_days, p_pct, coalesce(p_enabled, true)) returning id into new_id;
  else
    update public.watch_rules r set
      watch_id = p_watch, kind = p_kind, direction = p_direction, days = p_days, pct = p_pct,
      enabled = coalesce(p_enabled, true), triggered = false, last_evaluated = null
    from public.watchlist w
    where r.id = p_id and w.id = r.watch_id and w.household_id = family
    returning r.id into new_id;
    if new_id is null then raise exception '找不到這條趨勢通知條件'; end if;
  end if;
  return new_id;
end;
$$;

create function public.delete_watch_rule(p_id bigint) returns void
language sql security definer set search_path = '' as $$
  delete from public.watch_rules r using public.watchlist w
  where r.id = p_id and w.id = r.watch_id and w.household_id = public.my_household();
$$;

-- 以下僅供 Edge Function（service role）使用
create function public.watch_job_context() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'household_id', f.household_id,
    'bot_id', (select id from public.line_bots b where b.household_id = f.household_id and b.active),
    'rules', (select jsonb_agg(jsonb_build_object('id', r.id, 'market', w.market, 'symbol', w.symbol, 'name', w.name,
        'kind', r.kind, 'direction', r.direction, 'days', r.days, 'pct', r.pct, 'triggered', r.triggered,
        'last_evaluated', r.last_evaluated))
      from public.watch_rules r join public.watchlist w on w.id = r.watch_id
      where w.household_id = f.household_id and r.enabled))), '[]')
  from (select distinct w.household_id from public.watchlist w join public.watch_rules r on r.watch_id = w.id where r.enabled) f;
$$;

create function public.watch_job_update(p_updates jsonb) returns void
language sql security definer set search_path = '' as $$
  update public.watch_rules r set
    triggered = u.triggered, last_change = u.change, last_close = u.close, last_evaluated = u.evaluated,
    last_notified_at = case when u.notified then now() else r.last_notified_at end
  from jsonb_to_recordset(p_updates) as u(id bigint, triggered boolean, change numeric, close numeric, evaluated date, notified boolean)
  where r.id = u.id;
$$;

revoke all on function public.watch_settings(), public.add_watch(text, text, text), public.delete_watch(bigint),
  public.save_watch_rule(bigint, bigint, text, text, integer, numeric, boolean), public.delete_watch_rule(bigint),
  public.watch_job_context(), public.watch_job_update(jsonb) from public, anon, authenticated;
grant execute on function public.watch_settings(), public.add_watch(text, text, text), public.delete_watch(bigint),
  public.save_watch_rule(bigint, bigint, text, text, integer, numeric, boolean), public.delete_watch_rule(bigint)
  to authenticated;
grant execute on function public.watch_job_context(), public.watch_job_update(jsonb) to service_role;
commit;
