-- 股票通知（LINE）：在 schema.sql 之後，於 SQL Editor 執行一次。
-- Bot 的 Channel access token 與 Channel secret 以 Supabase Vault 加密儲存，前端只能寫入、無法讀回。
begin;
create extension if not exists supabase_vault with schema vault;

create table public.line_bots (
  id bigint generated always as identity primary key,
  household_id uuid not null references public.households(id),
  name text not null check (length(name) between 1 and 50),
  token_id uuid not null,   -- vault.secrets.id
  secret_id uuid not null,  -- vault.secrets.id
  token_hint text not null,
  active boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index line_bots_one_active on public.line_bots (household_id) where active;

create table public.line_recipients (
  id bigint generated always as identity primary key,
  bot_id bigint not null references public.line_bots(id) on delete cascade,
  label text not null check (length(label) between 1 and 50),
  line_id text not null check (line_id ~ '^[UCR][0-9a-f]{32}$'),
  unique (bot_id, line_id)
);

-- 每檔持股（歸屬＋市場＋代號）一條規則；state 記錄目前所在的區間，避免重複通知
create table public.alert_rules (
  id bigint generated always as identity primary key,
  household_id uuid not null references public.households(id),
  owner text not null check (owner in ('me', 'wife', 'joint')),
  market text not null check (market in ('TWSE', 'TPEX')),
  symbol text not null check (symbol ~ '^[0-9][0-9A-Z]{3,7}$'),
  remind_pct numeric not null,
  target_pct numeric not null,
  enabled boolean not null default true,
  state text not null default 'idle' check (state in ('idle', 'zone', 'target')),
  last_price numeric,
  last_return numeric,
  last_checked_at timestamptz,
  last_notified_at timestamptz,
  unique (household_id, owner, market, symbol),
  check (remind_pct <> target_pct)
);

alter table public.line_bots enable row level security;
alter table public.line_recipients enable row level security;
alter table public.alert_rules enable row level security;
revoke all on public.line_bots, public.line_recipients, public.alert_rules from public, anon, authenticated;

-- 排程呼叫 Edge Function 時使用的共用密鑰（自動產生，存在 Vault）
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'alerts_cron_secret') then
    perform vault.create_secret(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
      'alerts_cron_secret', '股票通知排程密鑰');
  end if;
end;
$$;

create function public.my_household() returns uuid
language sql stable security definer set search_path = '' as $$
  select household_id from public.household_members where user_id = auth.uid();
$$;

-- 後台讀取設定（不含任何密鑰）
create function public.alert_settings() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare family uuid := public.my_household();
begin
  if family is null then raise exception '此帳號尚未加入家庭帳簿'; end if;
  return jsonb_build_object(
    'bots', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'token_hint', token_hint, 'active', active) order by id)
      from public.line_bots where household_id = family), '[]'),
    'recipients', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'bot_id', r.bot_id, 'label', r.label, 'line_id', r.line_id) order by r.id)
      from public.line_recipients r join public.line_bots b on b.id = r.bot_id where b.household_id = family), '[]'),
    'rules', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'owner', owner, 'market', market, 'symbol', symbol,
        'remind_pct', remind_pct, 'target_pct', target_pct, 'enabled', enabled, 'state', state, 'last_price', last_price,
        'last_return', last_return, 'last_checked_at', last_checked_at, 'last_notified_at', last_notified_at) order by id)
      from public.alert_rules where household_id = family), '[]'));
end;
$$;

create function public.save_line_bot(p_name text, p_token text, p_secret text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  family uuid := public.my_household();
  new_id bigint;
begin
  if family is null then raise exception '此帳號尚未加入家庭帳簿'; end if;
  p_name := btrim(coalesce(p_name, ''));
  p_token := btrim(coalesce(p_token, ''));
  p_secret := lower(btrim(coalesce(p_secret, '')));
  if length(p_name) not between 1 and 50 or length(p_token) not between 20 and 1000 or p_secret !~ '^[0-9a-f]{32}$' then
    raise exception 'Bot 名稱、Channel access token 或 Channel secret 格式有誤';
  end if;
  insert into public.line_bots (household_id, name, token_id, secret_id, token_hint, active)
  values (family, p_name, vault.create_secret(p_token, null, 'LINE channel access token'),
    vault.create_secret(p_secret, null, 'LINE channel secret'), right(p_token, 4),
    not exists (select 1 from public.line_bots where household_id = family and active))
  returning id into new_id;
  return new_id;
end;
$$;

create function public.delete_line_bot(p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare bot public.line_bots%rowtype;
begin
  delete from public.line_bots where id = p_id and household_id = public.my_household() returning * into bot;
  if found then delete from vault.secrets where id in (bot.token_id, bot.secret_id); end if;
end;
$$;

create function public.set_active_bot(p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare family uuid := public.my_household();
begin
  if not exists (select 1 from public.line_bots where id = p_id and household_id = family) then
    raise exception '找不到這個 Bot';
  end if;
  update public.line_bots set active = false where household_id = family and active and id <> p_id;
  update public.line_bots set active = true where id = p_id;
end;
$$;

create function public.save_recipient(p_bot bigint, p_label text, p_line_id text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare new_id bigint;
begin
  if not exists (select 1 from public.line_bots where id = p_bot and household_id = public.my_household()) then
    raise exception '找不到這個 Bot';
  end if;
  p_label := btrim(coalesce(p_label, ''));
  p_line_id := btrim(coalesce(p_line_id, ''));
  if length(p_label) not between 1 and 50 or p_line_id !~ '^[UCR][0-9a-f]{32}$' then
    raise exception '名稱或 LINE ID 格式有誤';
  end if;
  insert into public.line_recipients (bot_id, label, line_id) values (p_bot, p_label, p_line_id)
  on conflict (bot_id, line_id) do update set label = excluded.label returning id into new_id;
  return new_id;
end;
$$;

create function public.delete_recipient(p_id bigint) returns void
language sql security definer set search_path = '' as $$
  delete from public.line_recipients r using public.line_bots b
  where r.id = p_id and b.id = r.bot_id and b.household_id = public.my_household();
$$;

create function public.save_alert_rule(p_owner text, p_market text, p_symbol text, p_remind numeric, p_target numeric, p_enabled boolean)
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  family uuid := public.my_household();
  new_id bigint;
begin
  if family is null then raise exception '此帳號尚未加入家庭帳簿'; end if;
  if coalesce(p_owner, '') not in ('me', 'wife', 'joint') or coalesce(p_market, '') not in ('TWSE', 'TPEX')
     or coalesce(p_symbol, '') !~ '^[0-9][0-9A-Z]{3,7}$'
     or p_remind is null or p_target is null or p_remind = p_target
     or p_remind not between -99.99 and 10000 or p_target not between -99.99 and 10000
     or p_remind <> round(p_remind, 2) or p_target <> round(p_target, 2) then
    raise exception '提醒與目標報酬率格式有誤';
  end if;
  insert into public.alert_rules (household_id, owner, market, symbol, remind_pct, target_pct, enabled)
  values (family, p_owner, p_market, p_symbol, p_remind, p_target, coalesce(p_enabled, true))
  on conflict (household_id, owner, market, symbol) do update set
    remind_pct = excluded.remind_pct, target_pct = excluded.target_pct, enabled = excluded.enabled,
    -- 門檻改變時重新開始判斷
    state = case when public.alert_rules.remind_pct = excluded.remind_pct and public.alert_rules.target_pct = excluded.target_pct
      then public.alert_rules.state else 'idle' end
  returning id into new_id;
  return new_id;
end;
$$;

create function public.delete_alert_rule(p_id bigint) returns void
language sql security definer set search_path = '' as $$
  delete from public.alert_rules where id = p_id and household_id = public.my_household();
$$;

-- 以下僅供 Edge Function（service role）使用
create function public.alert_cron_ok(p_secret text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select decrypted_secret = p_secret from vault.decrypted_secrets where name = 'alerts_cron_secret'), false);
$$;

create function public.line_bot_credentials(p_bot bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('household_id', b.household_id,
    'token', (select decrypted_secret from vault.decrypted_secrets where id = b.token_id),
    'secret', (select decrypted_secret from vault.decrypted_secrets where id = b.secret_id),
    'recipients', coalesce((select jsonb_agg(line_id) from public.line_recipients where bot_id = b.id), '[]'))
  from public.line_bots b where b.id = p_bot;
$$;

-- 每個有啟用規則的家庭：規則、持倉成本、使用中的 Bot
create function public.alert_job_context() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'household_id', f.household_id,
    'rules', (select jsonb_agg(to_jsonb(r)) from public.alert_rules r where r.household_id = f.household_id and r.enabled),
    'positions', public.replay_ledger(f.household_id)->'positions',
    'bot_id', (select id from public.line_bots b where b.household_id = f.household_id and b.active))), '[]')
  from (select distinct household_id from public.alert_rules where enabled) f;
$$;

create function public.alert_job_update(p_updates jsonb) returns void
language sql security definer set search_path = '' as $$
  update public.alert_rules r set
    state = u.state, last_price = u.price, last_return = u.ret, last_checked_at = now(),
    last_notified_at = case when u.notified then now() else r.last_notified_at end
  from jsonb_to_recordset(p_updates) as u(id bigint, state text, price numeric, ret numeric, notified boolean)
  where r.id = u.id;
$$;

revoke all on function public.my_household(), public.alert_settings(), public.save_line_bot(text, text, text),
  public.delete_line_bot(bigint), public.set_active_bot(bigint), public.save_recipient(bigint, text, text),
  public.delete_recipient(bigint), public.save_alert_rule(text, text, text, numeric, numeric, boolean),
  public.delete_alert_rule(bigint), public.alert_cron_ok(text), public.line_bot_credentials(bigint),
  public.alert_job_context(), public.alert_job_update(jsonb) from public, anon, authenticated;
grant execute on function public.alert_settings(), public.save_line_bot(text, text, text), public.delete_line_bot(bigint),
  public.set_active_bot(bigint), public.save_recipient(bigint, text, text), public.delete_recipient(bigint),
  public.save_alert_rule(text, text, text, numeric, numeric, boolean), public.delete_alert_rule(bigint) to authenticated;
grant execute on function public.alert_cron_ok(text), public.line_bot_credentials(bigint),
  public.alert_job_context(), public.alert_job_update(jsonb) to service_role;
commit;
