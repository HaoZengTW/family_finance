-- 金價紀錄排程：在 gold.sql 之後，到 SQL Editor 執行一次（已填入本專案代號 yxeiwdyymodkqrwygmbg）。
-- 每小時第 5 分記錄一筆金價（國際金價 × 美元匯率 → 台幣／公克）；平日 14:00 之後順便補上當天的日價。
-- 觀察清單的收盤後排程（setup-watch-cron.sql）也會在 13:40 先記錄當天日價。
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule('gold-prices', '5 * * * *', $$
  select net.http_post(
    url := 'https://yxeiwdyymodkqrwygmbg.supabase.co/functions/v1/alerts',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'alerts_cron_secret')),
    body := '{"job":"gold"}'::jsonb,
    timeout_milliseconds := 30000
  );
$$);

-- 停用排程：select cron.unschedule('gold-prices');
