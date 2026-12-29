-- 黃金買賣與金價紀錄：在 schema.sql、alerts.sql、watchlist.sql 之後，於 SQL Editor 執行一次。
-- 黃金持倉一律以公克計（台錢 = 3.75 公克），成本與現金帳務規則與股票相同（移動加權平均）。
-- 交易明細存「數量＋單位＋每單位價格」，成交金額 = round(數量 × 單價, 2)，避免換算造成尾差。
begin;

-- ── 帳簿重算：加入黃金分支（其餘與 schema.sql 相同）──
create or replace function public.replay_ledger(family uuid) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  b record;
  item jsonb;
  positions jsonb := '{}'::jsonb;
  cash jsonb := '{"me":0,"wife":0,"joint":0}'::jsonb;
  realized jsonb := cash;
  k text;
  p jsonb;
  kind text;
  movement numeric;
  qty integer;
  held bigint;
  grams numeric;
  held_grams numeric;
  cost numeric;
  gross numeric;
  fees numeric;
  released numeric;
begin
  for b in select owner, items from public.ledger_batches
    where household_id = family and voided_at is null order by trade_date, id
  loop
    for item in select value from jsonb_array_elements(b.items) loop
      kind := item->>'kind';
      movement := 0;
      if kind in ('deposit', 'withdraw', 'opening_cash') then
        movement := (item->>'amount')::numeric * case when kind = 'withdraw' then -1 else 1 end;
      elsif kind in ('gold_buy', 'gold_sell', 'opening_gold') then
        k := b.owner || ':GOLD:XAU';
        p := positions->k;
        held_grams := coalesce((p->>'shares')::numeric, 0);
        cost := coalesce((p->>'cost')::numeric, 0);
        grams := (item->>'quantity')::numeric * case when item->>'unit' = 'qian' then 3.75 else 1 end;
        gross := round((item->>'quantity')::numeric * (item->>'price')::numeric, 2);
        fees := coalesce((item->>'fee')::numeric, 0);
        if kind = 'gold_sell' then
          if grams > held_grams then
            raise exception '黃金不足：%，可賣 % 公克', b.owner, trim_scale(held_grams);
          end if;
          released := case when grams = held_grams then cost else round(cost * grams / held_grams, 10) end;
          cost := cost - released;
          held_grams := held_grams - grams;
          movement := gross - fees;
          realized := jsonb_set(realized, array[b.owner], to_jsonb((realized->>b.owner)::numeric + movement - released));
        else
          cost := cost + gross + fees;
          held_grams := held_grams + grams;
          if kind = 'gold_buy' then movement := -(gross + fees); end if;
        end if;
        positions := jsonb_set(positions, array[k], jsonb_build_object(
          'owner', b.owner, 'market', 'GOLD', 'symbol', 'XAU', 'shares', held_grams, 'cost', cost
        ));
        if item->>'funding' = 'external' then movement := 0; end if;
      else
        k := b.owner || ':' || (item->>'market') || ':' || (item->>'symbol');
        p := positions->k;
        held := coalesce((p->>'shares')::bigint, 0);
        cost := coalesce((p->>'cost')::numeric, 0);
        qty := (item->>'shares')::integer;
        gross := round(qty * (item->>'price')::numeric, 2);
        fees := coalesce((item->>'fee')::numeric, 0) + coalesce((item->>'tax')::numeric, 0);
        if kind = 'sell' then
          if qty > held then
            raise exception '持股不足：% %，可賣 % 股', b.owner, item->>'symbol', held;
          end if;
          released := case when qty = held then cost else round(cost * qty / held, 10) end;
          cost := cost - released;
          held := held - qty;
          movement := gross - fees;
          realized := jsonb_set(realized, array[b.owner], to_jsonb((realized->>b.owner)::numeric + movement - released));
        else
          cost := cost + gross + fees;
          held := held + qty;
          if kind = 'buy' then movement := -(gross + fees); end if;
        end if;
        positions := jsonb_set(positions, array[k], jsonb_build_object(
          'owner', b.owner, 'market', item->>'market', 'symbol', item->>'symbol',
          'shares', held, 'cost', cost
        ));
        if item->>'funding' = 'external' then movement := 0; end if;
      end if;
      cash := jsonb_set(cash, array[b.owner], to_jsonb((cash->>b.owner)::numeric + movement));
    end loop;
  end loop;
  return jsonb_build_object('cash', cash, 'realized', realized, 'positions', positions);
end;
$$;

-- ── 儲存交易：加入黃金明細的檢查（其餘與 schema.sql 相同）──
create or replace function public.save_batch(p_request uuid, p_owner text, p_date date, p_items jsonb)
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  member public.household_members%rowtype;
  previous public.ledger_batches%rowtype;
  item jsonb;
  kind text;
  qty numeric;
  price numeric;
  fee numeric;
  tax numeric;
  amount numeric;
  new_id bigint;
begin
  select * into member from public.household_members where user_id = auth.uid();
  if not found then raise exception '此帳號尚未加入家庭帳簿'; end if;
  perform 1 from public.households where id = member.household_id for update;

  select * into previous from public.ledger_batches
    where household_id = member.household_id and request_id = p_request;
  if found then
    if previous.owner = p_owner and previous.trade_date = p_date and previous.items = p_items
      and previous.recorded_by = member.owner and previous.voided_at is null then return previous.id; end if;
    raise exception '送出識別碼已使用，請重新填寫';
  end if;
  if p_request is null or p_owner is null or p_owner not in ('me','wife','joint')
     or p_date is null or p_date < date '1900-01-01' or p_date > (now() at time zone 'Asia/Taipei')::date
     or jsonb_typeof(p_items) is distinct from 'array' or octet_length(p_items::text) > 40000 then
    raise exception '日期、資產歸屬或明細格式有誤';
  end if;
  if jsonb_array_length(p_items) not between 1 and 25 then raise exception '每次可儲存 1 至 25 筆'; end if;

  for item in select value from jsonb_array_elements(p_items) loop
    kind := item->>'kind';
    if jsonb_typeof(item) is distinct from 'object' or kind is null
      or kind not in ('deposit','withdraw','opening_cash','buy','sell','opening_stock','gold_buy','gold_sell','opening_gold')
      or length(coalesce(item->>'note','')) > 300 then raise exception '交易類型或備註有誤'; end if;
    if kind in ('deposit','withdraw','opening_cash') then
      amount := (item->>'amount')::numeric;
      if amount is null or amount not between 0.01 and 100000000000 or amount <> round(amount, 2) then
        raise exception '現金金額須為正數，最多兩位小數';
      end if;
    elsif kind in ('gold_buy','gold_sell','opening_gold') then
      qty := (item->>'quantity')::numeric;
      price := (item->>'price')::numeric;
      fee := coalesce((item->>'fee')::numeric, 0);
      if coalesce(item->>'unit','') not in ('gram','qian')
        or qty is null or qty <= 0 or qty > 1000000 or qty <> round(qty, 4)
        or price is null or price not between (case when kind = 'opening_gold' then 0 else 0.0001 end) and 100000000
        or price <> round(price, 4)
        or fee not between 0 and 100000000 or fee <> round(fee, 2)
        or (kind = 'opening_gold' and fee <> 0)
        or (kind <> 'opening_gold' and coalesce(item->>'funding','') not in ('ledger','external'))
        or (kind = 'gold_sell' and fee > round(qty * price, 2))
        or (kind <> 'opening_gold' and round(qty * price, 2) = 0) then
        raise exception '請檢查黃金數量、單價及費用';
      end if;
    else
      qty := (item->>'shares')::numeric;
      price := (item->>'price')::numeric;
      fee := coalesce((item->>'fee')::numeric, 0);
      tax := coalesce((item->>'tax')::numeric, 0);
      if coalesce(item->>'market','') not in ('TWSE','TPEX') or coalesce(item->>'symbol','') !~ '^[0-9][0-9A-Z]{3,7}$'
        or qty is null or qty not between 1 and 100000000 or qty <> trunc(qty)
        or price is null or price not between (case when kind = 'opening_stock' then 0 else 0.0001 end) and 10000000
        or price <> round(price, 4)
        or fee not between 0 and 100000000 or fee <> round(fee, 2)
        or tax not between 0 and 100000000 or tax <> round(tax, 2)
        or (kind <> 'sell' and tax <> 0)
        or (kind = 'opening_stock' and fee <> 0)
        or (kind <> 'opening_stock' and coalesce(item->>'funding','') not in ('ledger','external'))
        or (kind = 'sell' and fee + tax > round(qty * price, 2))
        or (kind <> 'opening_stock' and round(qty * price, 2) = 0) then
        raise exception '請檢查股票代號、股數、單價及費用';
      end if;
    end if;
  end loop;
  insert into public.ledger_batches (household_id, request_id, recorded_by, owner, trade_date, items)
  values (member.household_id, p_request, member.owner, p_owner, p_date, p_items) returning id into new_id;
  perform public.replay_ledger(member.household_id);
  return new_id;
end;
$$;

-- create or replace 會保留原本的權限；這裡再明確設定一次
revoke all on function public.replay_ledger(uuid), public.save_batch(uuid,text,date,jsonb) from public, anon, authenticated;
grant execute on function public.save_batch(uuid,text,date,jsonb) to authenticated;

-- ── 金價紀錄（國際金價 × 美元匯率，換算成台幣／公克）──
create table public.gold_prices (
  at timestamptz primary key,
  usd_per_oz numeric not null,
  usd_twd numeric not null,
  twd_per_gram numeric not null
);
-- 每個平日一筆日價（約下午收盤後記錄），用於當月／3 個月走勢與趨勢通知
create table public.gold_daily (
  day date primary key,
  twd_per_gram numeric not null,
  at timestamptz not null
);
alter table public.gold_prices enable row level security;
alter table public.gold_daily enable row level security;
revoke all on public.gold_prices, public.gold_daily from public, anon, authenticated;
-- 金價是公開市場資料，登入的家庭成員都可讀取
grant select on public.gold_prices, public.gold_daily to authenticated, service_role;
create policy gold_prices_read on public.gold_prices for select to authenticated using (true);
create policy gold_daily_read on public.gold_daily for select to authenticated using (true);

-- 僅供 Edge Function（service role）記錄金價
create function public.record_gold_price(p_usd numeric, p_rate numeric, p_daily boolean) returns numeric
language plpgsql security definer set search_path = '' as $$
declare twd numeric;
begin
  if p_usd is null or p_usd not between 100 and 100000 or p_rate is null or p_rate not between 1 and 1000 then
    raise exception '金價資料異常';
  end if;
  twd := round(p_usd * p_rate / 31.1034768, 2);
  insert into public.gold_prices (at, usd_per_oz, usd_twd, twd_per_gram)
  values (date_trunc('minute', now()), p_usd, p_rate, twd) on conflict (at) do nothing;
  if p_daily then
    insert into public.gold_daily (day, twd_per_gram, at)
    values ((now() at time zone 'Asia/Taipei')::date, twd, now()) on conflict (day) do nothing;
  end if;
  return twd;
end;
$$;
revoke all on function public.record_gold_price(numeric, numeric, boolean) from public, anon, authenticated;
grant execute on function public.record_gold_price(numeric, numeric, boolean) to service_role;

-- ── 觀察清單可加入黃金（market = GOLD、symbol = XAU）──
alter table public.watchlist drop constraint watchlist_market_check;
alter table public.watchlist drop constraint watchlist_symbol_check;
alter table public.watchlist add constraint watchlist_target_check check (
  (market in ('TWSE', 'TPEX') and symbol ~ '^[0-9][0-9A-Z]{3,7}$') or (market = 'GOLD' and symbol = 'XAU'));

create or replace function public.add_watch(p_market text, p_symbol text, p_name text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  family uuid := public.my_household();
  new_id bigint;
begin
  if family is null then raise exception '此帳號尚未加入家庭帳簿'; end if;
  p_symbol := upper(btrim(coalesce(p_symbol, '')));
  if not ((coalesce(p_market, '') in ('TWSE', 'TPEX') and p_symbol ~ '^[0-9][0-9A-Z]{3,7}$')
          or (p_market = 'GOLD' and p_symbol = 'XAU')) then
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
revoke all on function public.add_watch(text, text, text) from public, anon, authenticated;
grant execute on function public.add_watch(text, text, text) to authenticated;
commit;
