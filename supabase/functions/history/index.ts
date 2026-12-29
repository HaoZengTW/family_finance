// 股價走勢：當日（富果 5 分線）、當週／當月／3 個月（證交所／櫃買中心每日收盤）
// 黃金（GOLD:XAU）：當日、當週用每小時金價紀錄；當月、3 個月用每日金價紀錄
type Point = { t: string; p: number };
type Market = 'TWSE' | 'TPEX' | 'GOLD';
type Range = 'day' | 'week' | 'month' | 'quarter';
const cache = new Map<string, { until: number; result: Promise<Point[]> }>();
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
function json(value: unknown, status = 200) {
  return Response.json(value, { status, headers: { ...cors, 'Cache-Control': 'no-store' } });
}
const pad = (n: number) => String(n).padStart(2, '0');
// 台灣時間的日期字串 YYYY-MM-DD
const taipeiDate = (ms = Date.now()) => new Date(ms + 8 * 3600_000).toISOString().slice(0, 10);
function rocDate(value: unknown) {
  const match = /^(\d{2,3})\/(\d{2})\/(\d{2})$/.exec(String(value ?? '').trim());
  return match ? `${Number(match[1]) + 1911}-${match[2]}-${match[3]}` : null;
}
function cached(key: string, ttl: number, load: () => Promise<Point[]>) {
  const now = Date.now();
  for (const [id, entry] of cache) if (entry.until <= now) cache.delete(id);
  const previous = cache.get(key);
  if (previous) return previous.result;
  const result = load().catch(error => { cache.delete(key); throw error; });
  cache.set(key, { until: now + ttl, result });
  return result;
}
// 某個月份的每日收盤價
function monthly(market: Market, symbol: string, year: number, month: number) {
  return cached(`${market}:${symbol}:${year}-${month}`, 600_000, async () => {
    const url = market === 'TWSE'
      ? `https://www.twse.com.tw/rwd/zh/afterTrading/STOCK_DAY?date=${year}${pad(month)}01&stockNo=${symbol}&response=json`
      : `https://www.tpex.org.tw/www/zh-tw/afterTrading/tradingStock?code=${symbol}&date=${year}/${pad(month)}/01&response=json`;
    const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error(market);
    const data = await response.json();
    const rows: unknown[][] = market === 'TWSE' ? (data.stat === 'OK' ? data.data ?? [] : []) : data.tables?.[0]?.data ?? [];
    return rows.flatMap(row => {
      const t = rocDate(row[0]);
      const p = Number(String(row[6] ?? '').replaceAll(',', ''));
      return t && Number.isFinite(p) && p > 0 ? [{ t, p }] : [];
    });
  });
}
// 今日盤中 5 分線（需富果金鑰）
function intraday(symbol: string, key: string, today: string) {
  return cached(`Fugle:${symbol}:${today}`, 60_000, async () => {
    const response = await fetch(`https://api.fugle.tw/marketdata/v1.0/stock/intraday/candles/${symbol}?timeframe=5`,
      { headers: { 'X-API-KEY': key }, signal: AbortSignal.timeout(6000) });
    if (!response.ok) throw new Error('Fugle');
    const data = await response.json();
    if (data.symbol !== symbol || !Array.isArray(data.data)) return [];
    return data.data.flatMap((candle: Record<string, unknown>) => {
      const time = new Date(String(candle.date ?? ''));
      const p = Number(candle.close);
      return !Number.isNaN(time.getTime()) && taipeiDate(time.getTime()) === today && Number.isFinite(p) && p > 0
        ? [{ t: time.toISOString(), p }] : [];
    });
  });
}
async function points(market: Market, symbol: string, range: Range) {
  const today = taipeiDate();
  if (range === 'day') {
    const key = Deno.env.get('FUGLE_API_KEY');
    return { source: 'Fugle', points: key ? await intraday(symbol, key, today) : [] };
  }
  const [year, month] = today.split('-').map(Number);
  let from = `${year}-${pad(month)}-01`;
  if (range === 'week') {
    // 本週從星期一開始，可能跨到上個月
    const weekday = new Date(today + 'T00:00:00Z').getUTCDay();
    from = new Date(Date.parse(today + 'T00:00:00Z') - ((weekday + 6) % 7) * 86_400_000).toISOString().slice(0, 10);
  }
  if (range === 'quarter') {
    const start = new Date(today + 'T00:00:00Z');
    start.setUTCMonth(start.getUTCMonth() - 3);
    from = start.toISOString().slice(0, 10);
  }
  // 從期間開始的前一個月抓到本月，用期間開始前最後一個交易日的收盤當起點（漲跌的基準）
  const [fromYear, fromMonth] = from.split('-').map(Number);
  const months: number[][] = [];
  for (let index = fromYear * 12 + fromMonth - 2; index <= year * 12 + month - 1; index++) {
    months.push([Math.floor(index / 12), index % 12 + 1]);
  }
  // 依序抓取，避免短時間對官方網站送出太多請求
  const rows: Point[] = [];
  for (const [y, m] of months) rows.push(...await monthly(market, symbol, y, m));
  const base = rows.filter(row => row.t < from).at(-1);
  const inRange = rows.filter(row => row.t >= from && row.t <= today);
  return { source: market, points: base ? [base, ...inRange] : inRange };
}
// 黃金走勢：以登入者身分讀取 gold_prices／gold_daily（資料從部署後開始累積）
async function goldPoints(range: Range, url: string, headers: Record<string, string>) {
  const get = async (path: string) => {
    const response = await fetch(`${url}/rest/v1/${path}`, { headers, signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error('gold');
    return response.json() as Promise<Record<string, unknown>[]>;
  };
  const today = taipeiDate();
  if (range === 'day' || range === 'week') {
    let since = new Date(Date.now() - 86_400_000).toISOString();
    if (range === 'week') {
      const weekday = new Date(today + 'T00:00:00Z').getUTCDay();
      since = new Date(Date.parse(today + 'T00:00:00+08:00') - ((weekday + 6) % 7) * 86_400_000).toISOString();
    }
    const rows = await get(`gold_prices?select=at,twd_per_gram&at=gte.${encodeURIComponent(since)}&order=at.asc&limit=1000`);
    return { source: 'GOLD', points: rows.map(row => ({ t: new Date(String(row.at)).toISOString(), p: Number(row.twd_per_gram) })) };
  }
  const start = new Date(today + 'T00:00:00Z');
  if (range === 'quarter') start.setUTCMonth(start.getUTCMonth() - 3);
  else start.setUTCDate(1);
  const from = start.toISOString().slice(0, 10);
  const [base, rows] = await Promise.all([
    get(`gold_daily?select=day,twd_per_gram&day=lt.${from}&order=day.desc&limit=1`),
    get(`gold_daily?select=day,twd_per_gram&day=gte.${from}&order=day.asc&limit=1000`),
  ]);
  const points = [...base, ...rows].map(row => ({ t: String(row.day), p: Number(row.twd_per_gram) }));
  return { source: 'GOLD', points };
}
Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (request.method !== 'POST') return json({ message: 'POST only' }, 405);
  const token = request.headers.get('Authorization');
  if (!token?.startsWith('Bearer ')) return json({ message: '請先登入' }, 401);
  const body = await request.json().catch(() => ({}));
  const { market, symbol, range } = body ?? {};
  const stock = ['TWSE', 'TPEX'].includes(market) && /^[0-9][0-9A-Z]{3,7}$/.test(String(symbol));
  const gold = market === 'GOLD' && symbol === 'XAU';
  if ((!stock && !gold) || !['day', 'week', 'month', 'quarter'].includes(range)) return json({ message: '查詢參數有誤' }, 400);
  try {
    const url = Deno.env.get('SUPABASE_URL');
    const apikey = Deno.env.get('SUPABASE_ANON_KEY') ?? request.headers.get('apikey') ?? '';
    const headers = { Authorization: token, apikey };
    const verified = await fetch(url + '/auth/v1/user', { headers, signal: AbortSignal.timeout(5000) });
    if (!verified.ok) return json({ message: '登入已失效' }, 401);
    const members = await fetch(url + '/rest/v1/household_members?select=owner&limit=1',
      { headers, signal: AbortSignal.timeout(5000) });
    const rows = members.ok ? await members.json() : [];
    if (!rows?.length) return json({ message: '此帳號尚未加入家庭帳簿' }, 403);
    if (gold) return json({ range, ...await goldPoints(range, url!, headers) });
    return json({ range, ...await points(market, symbol, range) });
  } catch {
    return json({ message: '股價走勢暫時無法查詢' }, 502);
  }
});
