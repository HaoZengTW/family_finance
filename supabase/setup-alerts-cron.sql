-- 股票通知排程：先把 YOUR_PROJECT_REF 換成你的專案代號，再到 SQL Editor 執行一次。
-- 台灣時間平日 09:00–13:55 每 5 分鐘呼叫一次（cron 用 UTC，台灣時間 = UTC+8）；
-- Edge Function 只會在 09:00–13:30 且當天有成交資料時檢查，所以國定假日會自動略過。
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule('stock-alerts', '*/5 1-5 * * 1-5', $$
  select net.http_post(
    url := 'https://YOUR_PROJECT_REF.supabase.co/functions/v1/alerts',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'alerts_cron_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
$$);

-- 停用排程：select cron.unschedule('stock-alerts');
