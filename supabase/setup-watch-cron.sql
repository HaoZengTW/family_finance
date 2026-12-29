-- 觀察清單趨勢通知排程：先把 YOUR_PROJECT_REF 換成你的專案代號，再到 SQL Editor 執行一次。
-- 台灣時間平日 13:40 與 14:40 各呼叫一次（cron 用 UTC）；第二次是備援，當天已檢查過的條件會略過。
-- 當天沒有成交資料（國定假日）時，Edge Function 會自動略過。
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule('watch-alerts', '40 5,6 * * 1-5', $$
  select net.http_post(
    url := 'https://yxeiwdyymodkqrwygmbg.supabase.co/functions/v1/alerts',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'alerts_cron_secret')),
    body := '{"job":"watch"}'::jsonb,
    timeout_milliseconds := 60000
  );
$$);

-- 停用排程：select cron.unschedule('watch-alerts');
