// 股票通知：pg_cron 每 5 分鐘呼叫（x-cron-secret）檢查持股報酬率；收盤後以 { job: 'watch' } 呼叫檢查觀察清單趨勢；
// 每小時以 { job: 'gold' } 呼叫記錄金價；或由後台登入使用者送測試通知（{ test: true }）。

// ── service role RPC 與 LINE Messaging API（每支 Function 單檔，方便部署）──
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
function json(value: unknown, status = 200) {
  return Response.json(value, { status, headers: { ...cors, 'Cache-Control': 'no-store' } });
}

// 以 service role 呼叫只開放給 service_role 的 RPC
async function serviceRpc<T>(name: string, body: Record<string, unknown> = {}): Promise<T> {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: 'POST', body: JSON.stringify(body), signal: AbortSignal.timeout(10_000),
    headers: { apikey: SERVICE_KEY, Authorization: 'Bearer ' + SERVICE_KEY, 'Content-Type': 'application/json' },
  });
  if (!response.ok) throw new Error('rpc ' + name + ' ' + response.status);
  // 回傳 void 的 RPC 可能是 204 無內容
  const raw = await response.text();
  return (raw ? JSON.parse(raw) : null) as T;
}

type Credentials = { household_id: string; token: string; secret: string; recipients: string[] } | null;
const credentials = (bot: number) => serviceRpc<Credentials>('line_bot_credentials', { p_bot: bot });

type Message = { type: 'text'; text: string };
const text = (value: string): Message => ({ type: 'text', text: value.slice(0, 5000) });

// 推播給每個通知對象（一次最多 5 則）；至少一位收到即視為成功
async function push(token: string, recipients: string[], messages: Message[]) {
  let delivered = false;
  for (const to of recipients) {
    let ok = true;
    for (let i = 0; i < messages.length; i += 5) {
      const response = await fetch('https://api.line.me/v2/bot/message/push', {
        method: 'POST', signal: AbortSignal.timeout(10_000),
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', 'X-Line-Retry-Key': crypto.randomUUID() },
        body: JSON.stringify({ to, messages: messages.slice(i, i + 5) }),
      }).catch(() => null);
      if (!response?.ok) ok = false;
    }
    delivered ||= ok;
  }
  return delivered;
}
// ── 以上 ──

type State = 'idle' | 'zone' | 'target';
type Rule = { id: number; owner: string; market: string; symbol: string; remind_pct: number; target_pct: number; state: State };
type Position = { owner: string; market: string; symbol: string; shares: number; cost: number };
type Context = { household_id: string; rules: Rule[] | null; positions: Record<string, Position> | null; bot_id: number | null };
type Quote = { price: number; name: string };
type Update = { id: number; state: State; price: number; ret: number; notified: boolean };

const ownerNames: Record<string, string> = { me: '曾顥', wife: '老婆', joint: '共同' };
const taipeiDate = (ms = Date.now()) => new Date(ms + 8 * 3600_000).toISOString().slice(0, 10);
const positive = (value: unknown) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
};
const signed = (value: number) => (value > 0 ? '+' : '') + value.toFixed(2).replace(/\.?0+$/, '') + '%';

// 台灣時間平日 09:00–13:30
function marketOpen() {
  const now = new Date(Date.now() + 8 * 3600_000);
  const minute = now.getUTCHours() * 60 + now.getUTCMinutes();
  const weekday = now.getUTCDay();
  return weekday >= 1 && weekday <= 5 && minute >= 540 && minute <= 812;
}

// 富果盤中最新成交（有金鑰時優先）
async function fugle(market: string, symbol: string, key: string, today: string): Promise<Quote | null> {
  try {
    const response = await fetch('https://api.fugle.tw/marketdata/v1.0/stock/intraday/quote/' + symbol,
      { headers: { 'X-API-KEY': key }, signal: AbortSignal.timeout(4500) });
    if (!response.ok) return null;
    const data = await response.json();
    const exchanges = market === 'TPEX' ? ['OTC', 'TPEX'] : ['TWSE'];
    const price = positive(data.lastTrade?.price);
    if (data.symbol !== symbol || !exchanges.includes(String(data.exchange).toUpperCase()) || data.date !== today || !price) return null;
    return { price, name: String(data.name ?? '') };
  } catch {
    return null;
  }
}

// 證交所 MIS 即時行情（上市 tse、上櫃 otc）；只採用今天的成交價，假日自然沒有資料
async function mis(list: { market: string; symbol: string }[], today: string) {
  const quotes = new Map<string, Quote>();
  for (let i = 0; i < list.length; i += 40) {
    const channels = list.slice(i, i + 40).map(p => `${p.market === 'TWSE' ? 'tse' : 'otc'}_${p.symbol}.tw`).join('|');
    try {
      const response = await fetch(`https://mis.twse.com.tw/stock/api/getStockInfo.jsp?ex_ch=${encodeURIComponent(channels)}&json=1&delay=0`,
        { signal: AbortSignal.timeout(6000) });
      if (!response.ok) continue;
      const data = await response.json();
      for (const row of data.msgArray ?? []) {
        if (row.d !== today.replaceAll('-', '')) continue;
        const price = positive(row.z) ?? positive(row.trade?.z);
        if (price) quotes.set(`${row.ex === 'otc' ? 'TPEX' : 'TWSE'}:${row.c}`, { price, name: String(row.n ?? '') });
      }
    } catch { /* 改下一批 */ }
  }
  return quotes;
}

async function prices(list: { market: string; symbol: string }[]) {
  const today = taipeiDate();
  const key = Deno.env.get('FUGLE_API_KEY');
  const result = new Map<string, Quote>();
  if (key) {
    const found = await Promise.all(list.slice(0, 20).map(async p => [p, await fugle(p.market, p.symbol, key, today)] as const));
    for (const [p, quote] of found) if (quote) result.set(`${p.market}:${p.symbol}`, quote);
  }
  const missing = list.filter(p => !result.has(`${p.market}:${p.symbol}`));
  if (missing.length) for (const [id, quote] of await mis(missing, today)) result.set(id, quote);
  return result;
}

// 狀態機：進入提醒區間通知一次；達標再通知一次（不同等級）；跌回提醒線以外才重置
function evaluate(rule: Rule, ret: number): { state: State; notify?: 'zone' | 'target' } {
  const remind = Number(rule.remind_pct);
  const target = Number(rule.target_pct);
  const reached = (line: number) => (target > remind ? ret >= line : ret <= line);
  if (reached(target)) return rule.state === 'target' ? { state: 'target' } : { state: 'target', notify: 'target' };
  if (reached(remind)) return rule.state === 'idle' ? { state: 'zone', notify: 'zone' } : { state: rule.state };
  return { state: 'idle' };
}

function message(level: 'zone' | 'target', rule: Rule, quote: Quote, ret: number) {
  const head = `${rule.symbol} ${quote.name}（${ownerNames[rule.owner] ?? rule.owner}）`.replace(/\s+（/, '（');
  const lines = level === 'target'
    ? [`🎯【達成目標】${head}`, `報酬率 ${signed(ret)}，已達目標 ${signed(Number(rule.target_pct))}`]
    : [`🔔【進入提醒區間】${head}`, `報酬率 ${signed(ret)}，已到提醒線 ${signed(Number(rule.remind_pct))}（目標 ${signed(Number(rule.target_pct))}）`];
  return text([...lines, `現價 ${quote.price}`].join('\n'));
}

async function runJob() {
  const contexts = await serviceRpc<Context[]>('alert_job_context');
  const updates: Update[] = [];
  let sent = 0;
  for (const ctx of contexts) {
    const positions = ctx.positions ?? {};
    const held = (ctx.rules ?? []).flatMap(rule => {
      const position = positions[`${rule.owner}:${rule.market}:${rule.symbol}`];
      return position && position.shares > 0 && Number(position.cost) > 0 ? [{ rule, position }] : [];
    });
    const unique = [...new Map(held.map(({ rule }) => [`${rule.market}:${rule.symbol}`, { market: rule.market, symbol: rule.symbol }])).values()];
    const quotes = await prices(unique);
    const pending: { update: Update; previous: State }[] = [];
    const messages = [];
    for (const { rule, position } of held) {
      const quote = quotes.get(`${rule.market}:${rule.symbol}`);
      if (!quote) continue;
      const cost = Number(position.cost);
      const ret = Math.round((quote.price * position.shares - cost) / cost * 10_000) / 100;
      const next = evaluate(rule, ret);
      const update = { id: rule.id, state: next.state, price: quote.price, ret, notified: false };
      if (next.notify) {
        messages.push(message(next.notify, rule, quote, ret));
        pending.push({ update, previous: rule.state });
      } else updates.push(update);
    }
    if (messages.length) {
      const creds = ctx.bot_id ? await credentials(ctx.bot_id) : null;
      const ok = creds ? await push(creds.token, creds.recipients, messages) : false;
      if (ok) sent += messages.length;
      // 傳送失敗時保留原狀態，下次檢查會再試
      for (const { update, previous } of pending) updates.push(ok ? { ...update, notified: true } : { ...update, state: previous });
    }
  }
  if (updates.length) await serviceRpc('alert_job_update', { p_updates: updates });
  return { checked: updates.length, sent };
}

// ── 金價：國際金價（美元／盎司）× 美元匯率 → 台幣／公克，由資料庫換算並記錄 ──
async function goldNow() {
  const [gold, fx] = await Promise.all([
    fetch('https://api.gold-api.com/price/XAU', { signal: AbortSignal.timeout(8000) }).then(r => r.json()),
    fetch('https://open.er-api.com/v6/latest/USD', { signal: AbortSignal.timeout(8000) }).then(r => r.json()),
  ]);
  const usd = positive(gold?.price);
  const rate = fx?.result === 'success' ? positive(fx?.rates?.TWD) : null;
  if (gold?.symbol !== 'XAU' || !usd || !rate) throw new Error('gold');
  return { usd, rate };
}

// daily：是否同時記錄今天的日價（已有就略過）
async function recordGold(daily: boolean) {
  const { usd, rate } = await goldNow();
  return serviceRpc<number>('record_gold_price', { p_usd: usd, p_rate: rate, p_daily: daily });
}

// 以 service role 讀取資料表
async function serviceGet<T>(path: string): Promise<T> {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    signal: AbortSignal.timeout(10_000), headers: { apikey: SERVICE_KEY, Authorization: 'Bearer ' + SERVICE_KEY },
  });
  if (!response.ok) throw new Error('read ' + response.status);
  return response.json() as Promise<T>;
}

// ── 觀察清單趨勢通知（每日收盤後） ──
type WatchRule = { id: number; market: string; symbol: string; name: string; kind: 'streak' | 'window';
  direction: 'up' | 'down' | 'either'; days: number; pct: number; triggered: boolean; last_evaluated: string | null };
type WatchContext = { household_id: string; bot_id: number | null; rules: WatchRule[] | null };
type Close = { t: string; p: number };
const pad = (n: number) => String(n).padStart(2, '0');

// 台灣時間平日 13:35 之後（收盤價已確定）
function afterClose() {
  const now = new Date(Date.now() + 8 * 3600_000);
  const weekday = now.getUTCDay();
  return weekday >= 1 && weekday <= 5 && now.getUTCHours() * 60 + now.getUTCMinutes() >= 815;
}

// 某個月份的每日收盤價（證交所／櫃買中心）
async function monthly(market: string, symbol: string, year: number, month: number): Promise<Close[]> {
  const url = market === 'TWSE'
    ? `https://www.twse.com.tw/rwd/zh/afterTrading/STOCK_DAY?date=${year}${pad(month)}01&stockNo=${symbol}&response=json`
    : `https://www.tpex.org.tw/www/zh-tw/afterTrading/tradingStock?code=${symbol}&date=${year}/${pad(month)}/01&response=json`;
  const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(market);
  const data = await response.json();
  const rows: unknown[][] = market === 'TWSE' ? (data.stat === 'OK' ? data.data ?? [] : []) : data.tables?.[0]?.data ?? [];
  return rows.flatMap(row => {
    const match = /^(\d{2,3})\/(\d{2})\/(\d{2})$/.exec(String(row[0] ?? '').trim());
    const p = positive(String(row[6] ?? '').replaceAll(',', ''));
    return match && p ? [{ t: `${Number(match[1]) + 1911}-${match[2]}-${match[3]}`, p }] : [];
  });
}

// 最近約 3 個月的每日收盤，若官方資料還沒有今天，補上 MIS 的今日收盤
async function dailyCloses(market: string, symbol: string, today: string, todayClose: number | undefined) {
  const [year, month] = today.split('-').map(Number);
  const months = [0, 1, 2].map(back => {
    const index = year * 12 + (month - 1) - back;
    return [Math.floor(index / 12), index % 12 + 1];
  }).reverse();
  const rows: Close[] = [];
  for (const [y, m] of months) rows.push(...await monthly(market, symbol, y, m)); // 依序抓，避免對官方網站過度請求
  if (rows.at(-1)?.t !== today && todayClose) rows.push({ t: today, p: todayClose });
  return rows;
}

// 回傳條件是否成立，以及 N 日累計漲跌幅（%）
function evaluateWatch(rule: WatchRule, closes: Close[]) {
  const n = Number(rule.days);
  const c = closes.map(row => row.p);
  const last = c.length - 1;
  if (last < n) return null;
  const change = Math.round((c[last] - c[last - n]) / c[last - n] * 10_000) / 100;
  const pct = Number(rule.pct);
  if (rule.kind === 'streak') {
    const sign = rule.direction === 'down' ? -1 : 1;
    let streak = true;
    for (let i = 0; i < n; i++) if (sign * (c[last - i] - c[last - i - 1]) <= 0) streak = false;
    return { hit: streak && sign * change >= pct, change, close: c[last] };
  }
  const hit = rule.direction === 'down' ? change <= -pct : rule.direction === 'up' ? change >= pct : Math.abs(change) >= pct;
  return { hit, change, close: c[last] };
}

function watchMessage(rule: WatchRule, change: number, close: number) {
  const head = rule.market === 'GOLD' ? '黃金（台幣／公克）' : `${rule.symbol}${rule.name ? ' ' + rule.name : ''}`;
  const icon = change < 0 ? '📉' : '📈';
  const word = { up: '漲', down: '跌', either: '漲跌' }[rule.direction];
  const condition = rule.kind === 'streak'
    ? `連續 ${rule.days} 日${word}，累計${word}幅 ≥ ${Number(rule.pct)}%`
    : `${rule.days} 日內累計${word}幅 ≥ ${Number(rule.pct)}%`;
  return text([`${icon}【觀察股票】${head}`, `${rule.days} 日累計 ${signed(change)}（條件：${condition}）`, `收盤 ${close}`].join('\n'));
}

async function runWatchJob() {
  const today = taipeiDate();
  // 先記錄今天的金價日價（不論有沒有黃金的通知條件，都要累積走勢資料）
  const goldRecorded = await recordGold(true).then(() => true).catch(() => false);
  const contexts = await serviceRpc<WatchContext[]>('watch_job_context');
  const all = contexts.flatMap(ctx => ctx.rules ?? []).filter(rule => rule.last_evaluated !== today);
  const symbols = [...new Map(all.map(rule => [`${rule.market}:${rule.symbol}`, { market: rule.market, symbol: rule.symbol }])).values()];
  if (!symbols.length) return { checked: 0, sent: 0, goldRecorded };
  const series = new Map<string, Close[]>();
  // 股票：今天沒有任何成交資料，視為非交易日，不檢查股票
  const stocks = symbols.filter(s => s.market !== 'GOLD');
  const todayQuotes = stocks.length ? await mis(stocks, today) : new Map<string, Quote>();
  if (todayQuotes.size) {
    for (const s of stocks) {
      const id = `${s.market}:${s.symbol}`;
      const closes = await dailyCloses(s.market, s.symbol, today, todayQuotes.get(id)?.price).catch(() => null);
      if (closes?.at(-1)?.t === today) series.set(id, closes);
    }
  }
  // 黃金：用每日金價紀錄（約 4 個月）
  if (symbols.some(s => s.market === 'GOLD')) {
    const since = taipeiDate(Date.now() - 120 * 86_400_000);
    const rows = await serviceGet<{ day: string; twd_per_gram: number }[]>(
      `gold_daily?select=day,twd_per_gram&day=gte.${since}&order=day.asc`).catch(() => []);
    const closes = rows.map(row => ({ t: row.day, p: Number(row.twd_per_gram) }));
    if (closes.at(-1)?.t === today) series.set('GOLD:XAU', closes);
  }
  const updates: Record<string, unknown>[] = [];
  let sent = 0;
  for (const ctx of contexts) {
    const pending: { rule: WatchRule; result: { hit: boolean; change: number; close: number } }[] = [];
    const messages = [];
    for (const rule of ctx.rules ?? []) {
      if (rule.last_evaluated === today) continue;
      const closes = series.get(`${rule.market}:${rule.symbol}`);
      const result = closes && evaluateWatch(rule, closes);
      if (!result) continue;
      if (result.hit && !rule.triggered) {
        messages.push(watchMessage(rule, result.change, result.close));
        pending.push({ rule, result });
      } else {
        updates.push({ id: rule.id, triggered: result.hit, change: result.change, close: result.close, evaluated: today, notified: false });
      }
    }
    if (messages.length) {
      const creds = ctx.bot_id ? await credentials(ctx.bot_id) : null;
      const ok = creds ? await push(creds.token, creds.recipients, messages) : false;
      if (ok) sent += messages.length;
      // 傳送失敗時不記錄今天已檢查，14:40 的備援排程會再試
      for (const { rule, result } of pending) {
        updates.push(ok
          ? { id: rule.id, triggered: true, change: result.change, close: result.close, evaluated: today, notified: true }
          : { id: rule.id, triggered: false, change: result.change, close: result.close, evaluated: null, notified: false });
      }
    }
  }
  if (updates.length) await serviceRpc('watch_job_update', { p_updates: updates });
  return { checked: updates.length, sent, goldRecorded };
}

// 後台「傳送測試通知」：以使用者身分確認家庭成員資格與使用中的 Bot
async function sendTest(token: string, apikey: string) {
  const response = await fetch(SUPABASE_URL + '/rest/v1/rpc/alert_settings', {
    method: 'POST', body: '{}', signal: AbortSignal.timeout(8000),
    headers: { Authorization: token, apikey, 'Content-Type': 'application/json' },
  });
  if (response.status === 401) return json({ message: '登入已失效' }, 401);
  if (!response.ok) return json({ message: '此帳號尚未加入家庭帳簿' }, 403);
  const settings = await response.json() as { bots: { id: number; active: boolean }[] };
  const bot = settings.bots.find(b => b.active);
  if (!bot) return json({ message: '尚未設定使用中的 Bot' }, 400);
  const creds = await credentials(bot.id);
  if (!creds?.recipients.length) return json({ message: '尚未設定通知對象' }, 400);
  const ok = await push(creds.token, creds.recipients, [text('✅ 理財簿測試通知：LINE 通知設定成功。')]);
  return ok ? json({ ok: true }) : json({ message: 'LINE 通知傳送失敗，請確認 Bot 設定' }, 502);
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (request.method !== 'POST') return json({ message: 'POST only' }, 405);
  try {
    const cronSecret = request.headers.get('x-cron-secret');
    if (cronSecret) {
      if (!await serviceRpc<boolean>('alert_cron_ok', { p_secret: cronSecret })) return json({ message: 'unauthorized' }, 401);
      const job = (await request.json().catch(() => ({})))?.job;
      if (job === 'watch') return json(afterClose() ? await runWatchJob() : { skipped: 'before close' });
      if (job === 'gold') {
        // 每小時一筆金價；平日 14:00 之後若今天還沒有日價就一併補上
        const now = new Date(Date.now() + 8 * 3600_000);
        const daily = now.getUTCDay() >= 1 && now.getUTCDay() <= 5 && now.getUTCHours() >= 14;
        return json({ twdPerGram: await recordGold(daily) });
      }
      if (!marketOpen()) return json({ skipped: 'market closed' });
      return json(await runJob());
    }
    const token = request.headers.get('Authorization');
    if (!token?.startsWith('Bearer ')) return json({ message: '請先登入' }, 401);
    const body = await request.json().catch(() => ({}));
    if (body?.test !== true) return json({ message: '查詢參數有誤' }, 400);
    return await sendTest(token, Deno.env.get('SUPABASE_ANON_KEY') ?? request.headers.get('apikey') ?? '');
  } catch {
    return json({ message: '通知服務暫時無法使用' }, 502);
  }
});
