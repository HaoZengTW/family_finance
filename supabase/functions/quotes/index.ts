type Row = Record<string, unknown>;
// prev：前一交易日收盤（計算當日漲跌用）
type Quote = { price: number; date: string | null; name: string; source: string; tradedAt?: string; prev?: number };
type Position = { market: string; symbol: string; shares: number };
type Feed = { loaded: number; quotes: Record<string, Quote> };
const feeds = {
  TWSE: { url: 'https://openapi.twse.com.tw/v1/exchangeReport/STOCK_DAY_ALL', code: 'Code', name: 'Name', price: 'ClosingPrice', change: 'Change' },
  TPEX: { url: 'https://www.tpex.org.tw/openapi/v1/tpex_mainboard_daily_close_quotes', code: 'SecuritiesCompanyCode', name: 'CompanyName', price: 'Close', change: 'Change' },
};
type Market = keyof typeof feeds;
const closeCache = new Map<Market, Promise<Feed>>();
const liveCache = new Map<string, { until: number; result: Promise<Quote | null> }>();
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
function json(value: unknown, status = 200) {
  return Response.json(value, { status, headers: { ...cors, 'Cache-Control': 'no-store' } });
}
function dateOnly(value: unknown) {
  const raw = String(value ?? '').trim().replace(/[-/]/g, '');
  if (/^\d{7}$/.test(raw)) return `${Number(raw.slice(0, 3)) + 1911}-${raw.slice(3, 5)}-${raw.slice(5)}`;
  if (/^\d{8}$/.test(raw)) return `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6)}`;
  return null;
}
async function closeRows(market: Market): Promise<Row[]> {
  if (market === 'TWSE') {
    try {
      const response = await fetch('https://www.twse.com.tw/exchangeReport/STOCK_DAY_ALL?response=open_data',
        { signal: AbortSignal.timeout(5000) });
      if (!response.ok) throw new Error('TWSE CSV');
      const csv = await response.text();
      const rows = csv.split(/\r?\n/).flatMap(line => {
        const cells = line.match(/"(?:[^"]|"")*"/g)?.map(cell => cell.slice(1, -1).replaceAll('""', '"'));
        if (!cells || cells.length !== 11) return [];
        return [{ Date: cells[0], Code: cells[1], Name: cells[2], ClosingPrice: cells[8], Change: cells[9] }];
      });
      if (!rows.length) throw new Error('TWSE CSV');
      return rows;
    } catch {
      // Use the official JSON feed if the newer CSV snapshot is unavailable.
    }
  }
  const response = await fetch(feeds[market].url, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(market);
  return response.json() as Promise<Row[]>;
}
async function closes(market: Market): Promise<Feed> {
  const previous = await closeCache.get(market)?.catch(() => undefined);
  if (previous && Date.now() - previous.loaded < 300_000) return previous;
  const pending = (async () => {
    const feed = feeds[market];
    const rows = await closeRows(market);
    const quotes: Record<string, Quote> = {};
    for (const row of rows) {
      const symbol = String(row[feed.code] ?? '').trim();
      const price = Number(String(row[feed.price] ?? '').replaceAll(',', ''));
      if (!/^[0-9][0-9A-Z]{3,7}$/.test(symbol) || !Number.isFinite(price) || price <= 0) continue;
      // 漲跌價差如 "+5.00"、"-3.5"、" 0.00"；解析不了就不提供前一日收盤
      const change = /[-+]?\d+(?:\.\d+)?/.exec(String(row[feed.change] ?? '').replaceAll(',', ''))?.[0];
      const prev = change === undefined ? undefined : Math.round((price - Number(change)) * 10_000) / 10_000;
      quotes[symbol] = { price, date: dateOnly(row.Date), name: String(row[feed.name] ?? '').trim(), source: market,
        prev: prev && prev > 0 ? prev : undefined };
    }
    if (!Object.keys(quotes).length) throw new Error(market);
    return { loaded: Date.now(), quotes };
  })().catch((error) => {
    if (previous) return { ...previous, loaded: Date.now() - 270_000 };
    throw error;
  });
  closeCache.set(market, pending);
  return pending;
}
function live(position: Position, key: string): Promise<Quote | null> {
  const id = position.market + ':' + position.symbol;
  const previous = liveCache.get(id);
  const now = Date.now();
  if (previous && previous.until > now) return previous.result;
  for (const [symbol, cached] of liveCache) {
    if (cached.until <= now) liveCache.delete(symbol);
  }
  if (liveCache.size >= 30) return Promise.resolve(null);
  const result = (async () => {
    const res = await fetch('https://api.fugle.tw/marketdata/v1.0/stock/intraday/quote/' + position.symbol,
      { headers: { 'X-API-KEY': key }, signal: AbortSignal.timeout(4500) });
    if (!res.ok) return null;
    const data = await res.json();
    const price = Number(data.lastTrade?.price);
    const rawTime = Number(data.lastTrade?.time);
    const date = dateOnly(data.date);
    const markets = position.market === 'TPEX' ? ['OTC', 'TPEX'] : ['TWSE'];
    if (data.symbol !== position.symbol || !markets.includes(String(data.exchange).toUpperCase())
      || !Number.isFinite(price) || price <= 0 || !Number.isFinite(rawTime) || rawTime < 1e15 || rawTime > 9e15
      || !date) return null;
    const tradedAt = new Date(rawTime / 1000);
    if (new Date(tradedAt.getTime() + 8 * 3600_000).toISOString().slice(0, 10) !== date) return null;
    return { price, date, name: String(data.name ?? ''), source: 'Fugle', tradedAt: tradedAt.toISOString() };
  })().catch(() => null);
  liveCache.set(id, { until: now + 60_000, result });
  return result;
}
// 證交所 MIS 即時行情：盤中為最新成交，收盤後保留當日最後成交價，可補上官方日資料尚未更新的空檔
async function mis(positions: Position[]): Promise<Map<string, Quote>> {
  const quotes = new Map<string, Quote>();
  for (let i = 0; i < positions.length; i += 40) {
    const channels = positions.slice(i, i + 40).map(p => `${p.market === 'TWSE' ? 'tse' : 'otc'}_${p.symbol}.tw`).join('|');
    try {
      const response = await fetch(`https://mis.twse.com.tw/stock/api/getStockInfo.jsp?ex_ch=${encodeURIComponent(channels)}&json=1&delay=0`,
        { signal: AbortSignal.timeout(5000) });
      if (!response.ok) continue;
      const data = await response.json();
      for (const row of data.msgArray ?? []) {
        const date = dateOnly(row.d);
        const time = String(row.trade?.t ?? row.t ?? '');
        const price = [row.z, row.trade?.z].map(v => Number(v)).find(v => Number.isFinite(v) && v > 0);
        if (!date || !price || !/^\d{2}:\d{2}:\d{2}$/.test(time)) continue;
        const prev = Number(row.y);
        quotes.set(`${row.ex === 'otc' ? 'TPEX' : 'TWSE'}:${row.c}`, {
          price, date, name: String(row.n ?? ''), source: 'MIS', tradedAt: new Date(`${date}T${time}+08:00`).toISOString(),
          prev: Number.isFinite(prev) && prev > 0 ? prev : undefined,
        });
      }
    } catch { /* MIS 無法使用時改用其他來源 */ }
  }
  return quotes;
}
// 黃金：國際金價（美元／盎司）× 美元匯率 → 台幣／公克；快取 5 分鐘
let goldCache: { until: number; result: Promise<{ price: number; tradedAt: string } | null> } | undefined;
function goldNow() {
  if (goldCache && goldCache.until > Date.now()) return goldCache.result;
  const result = (async () => {
    const [gold, fx] = await Promise.all([
      fetch('https://api.gold-api.com/price/XAU', { signal: AbortSignal.timeout(6000) }).then(r => r.json()),
      fetch('https://open.er-api.com/v6/latest/USD', { signal: AbortSignal.timeout(6000) }).then(r => r.json()),
    ]);
    const usd = Number(gold?.price);
    const rate = fx?.result === 'success' ? Number(fx?.rates?.TWD) : NaN;
    if (gold?.symbol !== 'XAU' || !(usd > 0) || !(rate > 0)) return null;
    const at = new Date(String(gold.updatedAt ?? ''));
    return { price: Math.round(usd * rate / 31.1034768 * 100) / 100, tradedAt: (Number.isNaN(at.getTime()) ? new Date() : at).toISOString() };
  })().catch(() => null);
  goldCache = { until: Date.now() + 300_000, result };
  return result;
}
Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (request.method !== 'POST') return json({ message: 'POST only' }, 405);
  const token = request.headers.get('Authorization');
  if (!token?.startsWith('Bearer ')) return json({ message: '請先登入' }, 401);
  try {
    const url = Deno.env.get('SUPABASE_URL');
    const apikey = Deno.env.get('SUPABASE_ANON_KEY') ?? request.headers.get('apikey') ?? '';
    const headers = { Authorization: token, apikey, 'Content-Type': 'application/json' };
    const verified = await fetch(url + '/auth/v1/user', { headers, signal: AbortSignal.timeout(5000) });
    if (!verified.ok) return json({ message: '登入已失效' }, 401);
    const response = await fetch(url + '/rest/v1/rpc/ledger_summary',
      { method: 'POST', headers, body: '{}', signal: AbortSignal.timeout(8000) });
    if (!response.ok) return json({ message: '無法讀取家庭帳簿' }, response.status >= 500 ? 502 : 403);
    const valid = (p: { market: string; symbol: string }) =>
      (['TWSE', 'TPEX'].includes(p.market) && /^[0-9][0-9A-Z]{3,7}$/.test(p.symbol)) || (p.market === 'GOLD' && p.symbol === 'XAU');
    const unique = new Map<string, Position>();
    // { lookup: { market, symbol } }：新增觀察股票前查單一代號（確認存在並取得名稱）
    const lookup = (await request.json().catch(() => ({})))?.lookup;
    if (lookup) {
      const target = { market: String(lookup.market ?? ''), symbol: String(lookup.symbol ?? '').toUpperCase(), shares: 0 };
      if (!valid(target)) return json({ message: '請檢查股票代號與市場' }, 400);
      unique.set(target.market + ':' + target.symbol, target);
    } else {
      const summary = await response.json() as { positions: Record<string, Position> };
      for (const position of Object.values(summary.positions)) {
        if (position.shares > 0 && valid(position)) unique.set(position.market + ':' + position.symbol, position);
      }
      // 觀察清單（尚未執行 watchlist.sql 時略過）
      const watch = await fetch(url + '/rest/v1/rpc/watch_settings',
        { method: 'POST', headers, body: '{}', signal: AbortSignal.timeout(8000) }).catch(() => null);
      const items = watch?.ok ? ((await watch.json()) as { items: { market: string; symbol: string }[] }).items : [];
      for (const item of items ?? []) {
        const id = item.market + ':' + item.symbol;
        if (valid(item) && !unique.has(id)) unique.set(id, { market: item.market, symbol: item.symbol, shares: 0 });
      }
    }
    const positions = [...unique.values()].filter(p => p.market !== 'GOLD');
    const markets = [...new Set(positions.map(p => p.market as Market))];
    const taipei = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', dateStyle: 'short', timeStyle: 'short', hourCycle: 'h23' });
    const clock = Object.fromEntries(taipei.formatToParts(new Date()).map(p => [p.type, p.value]));
    const minute = Number(clock.hour) * 60 + Number(clock.minute);
    const today = new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10);
    const weekday = new Date(today + 'T00:00:00Z').getUTCDay();
    const key = weekday >= 1 && weekday <= 5 && minute >= 540 && minute < 810
      ? Deno.env.get('FUGLE_API_KEY') : undefined;
    const [official, intraday, realtime] = await Promise.all([
      Promise.all(markets.map(async market => [market, await closes(market).catch(() => null)] as const)),
      Promise.all(key ? positions.slice(0, 20).map(async p => [p.market + ':' + p.symbol, await live(p, key)] as const) : []),
      mis(positions),
    ]);
    const byMarket = new Map(official);
    const bySymbol = new Map(intraday);
    const quotes: Record<string, Quote> = {};
    for (const [id, position] of unique) {
      const recent = bySymbol.get(id);
      const close = byMarket.get(position.market as Market)?.quotes[position.symbol];
      // 盤中優先富果，其次 MIS；官方收盤日期不比即時資料舊時（已更新到當日）改用官方收盤
      const current = recent?.date === today ? recent : realtime.get(id);
      const quote = close && (!current || (close.date ?? '') >= (current.date ?? '')) ? close : current;
      if (!quote) continue;
      // 富果報價沒有前一日收盤：同日的 MIS 有就用它，否則用日期較舊的官方收盤
      const sameDayMis = realtime.get(id)?.date === quote.date ? realtime.get(id) : undefined;
      const prev = quote.prev ?? sameDayMis?.prev ?? (close && (close.date ?? '') < (quote.date ?? '') ? close.price : undefined);
      quotes[id] = { ...quote, name: quote.name || close?.name || '', prev };
    }
    if (unique.has('GOLD:XAU')) {
      const gold = await goldNow();
      if (gold) {
        // 前一日價：最近一筆早於今天的每日金價
        const previous = await fetch(url + `/rest/v1/gold_daily?select=twd_per_gram&day=lt.${today}&order=day.desc&limit=1`,
          { headers, signal: AbortSignal.timeout(5000) }).then(r => r.ok ? r.json() : []).catch(() => []);
        const prev = Number(previous?.[0]?.twd_per_gram);
        quotes['GOLD:XAU'] = { price: gold.price, date: today, name: '黃金', source: 'GOLD', tradedAt: gold.tradedAt,
          prev: prev > 0 ? prev : undefined };
      }
    }
    if (lookup) return json({ quote: Object.values(quotes)[0] ?? null });
    return json({ quotes });
  } catch {
    return json({ message: '行情服務暫時無法查詢' }, 502);
  }
});
