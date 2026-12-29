import * as api from './api.js';
import * as i18n from './i18n.js';

const { t, translateError } = i18n;
const $ = id => document.getElementById(id);
const owners = ['me', 'wife', 'joint'];
const locales = { 'zh-TW': 'zh-TW', en: 'en-US', vi: 'vi-VN' };
let money;
let number;
let quoteTime;
let percent;
let clock;
function makeFormatters() {
  const locale = locales[i18n.lang];
  money = new Intl.NumberFormat(locale, { style: 'currency', currency: 'TWD', maximumFractionDigits: 2 });
  number = new Intl.NumberFormat(locale, { maximumFractionDigits: 4 });
  quoteTime = new Intl.DateTimeFormat(locale, { timeZone: 'Asia/Taipei', dateStyle: 'short', timeStyle: 'medium', hourCycle: 'h23' });
  percent = new Intl.NumberFormat(locale, { style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: 'exceptZero' });
  clock = new Intl.DateTimeFormat(locale, { timeZone: 'Asia/Taipei', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
}
makeFormatters();
const taipeiToday = () => new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10);
const isStock = kind => ['buy', 'sell', 'opening_stock'].includes(kind);
const isGold = kind => ['gold_buy', 'gold_sell', 'opening_gold'].includes(kind);
const QIAN_GRAMS = 3.75; // 一台錢 = 3.75 公克

let member;
let requestId;
let offset = 0;
let historyVersion = 0;
let dashboardVersion = 0;
let snapshot;
let prices = {};
let historyRows;
let expanded; // 展開走勢圖的持股（歸屬:市場:代號）
let chartRange = 'day';
const chartCache = new Map();
let healthState = 'checking';
let alertData;
let alertsVersion = 0;
let watchData;
let watchVersion = 0;
let watchExpanded; // 展開走勢圖的觀察股票（市場:代號）

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function feedback(id, message = '', error = false) {
  const node = $(id);
  node.textContent = message;
  node.toggleAttribute('data-error', error);
}

function errorFeedback(id, error, prefix = '') {
  if (!api.hasSession() && member) {
    showLogin(t('sessionExpired'));
    return;
  }
  feedback(id, prefix + translateError(error.message), true);
}

function showLogin(message = '') {
  member = undefined;
  snapshot = undefined;
  prices = {};
  historyRows = undefined;
  expanded = undefined;
  alertData = undefined;
  alertsVersion++;
  watchData = undefined;
  watchExpanded = undefined;
  watchVersion++;
  historyVersion++;
  dashboardVersion++;
  $('workspace').hidden = true;
  $('user-bar').hidden = true;
  $('login-panel').hidden = false;
  $('switch-account').hidden = !api.hasSession();
  $('history-list').replaceChildren();
  $('holdings-body').replaceChildren();
  $('metrics').replaceChildren();
  $('holdings-note').textContent = '';
  for (const id of ['bot-list', 'recipient-list', 'rule-list', 'watch-body', 'watch-rule-list']) $(id).replaceChildren();
  $('items').replaceChildren();
  $('login-form').reset();
  feedback('login-status', message, Boolean(message));
  checkHealth();
}

// 登入頁的 Supabase 連線燈號：綠＝正常、黃＝回應慢、紅＝無法連線
function renderHealth() {
  $('health-light').dataset.state = healthState;
  $('health-text').textContent = t({ checking: 'healthChecking', ok: 'healthOk', slow: 'healthSlow', down: 'healthDown' }[healthState]);
  $('health-links').hidden = !['slow', 'down'].includes(healthState);
  $('health-retry').disabled = healthState === 'checking';
}

async function checkHealth() {
  if (healthState === 'checking' && $('health-retry').dataset.busy) return;
  healthState = 'checking';
  $('health-retry').dataset.busy = '1';
  renderHealth();
  const result = api.configured ? await api.health() : { ok: false, ms: 0 };
  delete $('health-retry').dataset.busy;
  healthState = !result.ok ? 'down' : result.ms > 2000 ? 'slow' : 'ok';
  renderHealth();
}
$('health-dashboard').href = api.dashboardUrl;
$('health-retry').addEventListener('click', checkHealth);

async function enter() {
  member = await api.member();
  $('login-panel').hidden = true;
  $('switch-account').hidden = true;
  $('workspace').hidden = false;
  $('user-bar').hidden = false;
  $('identity').textContent = t('identity', { name: t(member.owner) });
  $('filter').value = 'all';
  $('owner').value = member.owner;
  $('trade-date').value = taipeiToday();
  $('trade-date').min = '1900-01-01';
  $('trade-date').max = taipeiToday();
  offset = 0;
  resetItems();
  feedback('save-status');
  openTab('dashboard');
}

$('login-form').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  $('login-button').disabled = true;
  feedback('login-status', t('signingIn'));
  try {
    await api.login(form.elements.email.value.trim(), form.elements.password.value);
    await enter();
  } catch (error) {
    showLogin(error.status === 400 ? t('loginFailed') : translateError(error.message));
  } finally {
    form.elements.password.value = '';
    $('login-button').disabled = !api.configured;
  }
});

async function signOut() {
  $('logout').disabled = true;
  $('switch-account').disabled = true;
  $('login-button').disabled = true;
  try {
    await api.logout();
    showLogin();
  } catch {
    showLogin(t('logoutUnconfirmed'));
  } finally {
    $('logout').disabled = false;
    $('switch-account').disabled = false;
    $('login-button').disabled = !api.configured;
  }
}
$('logout').addEventListener('click', signOut);
$('switch-account').addEventListener('click', signOut);

function openTab(tab) {
  for (const name of ['ledger', 'dashboard', 'alerts', 'watch']) {
    $(name).hidden = tab !== name;
    $(name + '-tab').setAttribute('aria-pressed', String(tab === name));
  }
  if (tab === 'ledger') loadHistory();
  else if (tab === 'dashboard') loadDashboard();
  else if (tab === 'alerts') loadAlerts();
  else loadWatch();
}
$('ledger-tab').addEventListener('click', () => openTab('ledger'));
$('dashboard-tab').addEventListener('click', () => openTab('dashboard'));
$('alerts-tab').addEventListener('click', () => openTab('alerts'));
$('watch-tab').addEventListener('click', () => openTab('watch'));

function setFields(wrapper, show) {
  wrapper.hidden = !show;
  for (const field of wrapper.querySelectorAll('input, select')) field.disabled = !show;
}

function fields(row) {
  return Object.fromEntries([...row.querySelectorAll('input, select')].map(input => [input.name, input]));
}

function readItem(row) {
  const f = fields(row);
  const kind = f.kind.value;
  const base = { kind, note: f.note.value.trim() };
  if (isGold(kind)) {
    // 存「數量＋單位＋每單位價格」，持有量由資料庫換算成公克
    return {
      ...base, unit: f.goldUnit.value, quantity: Number(f.goldQty.value), price: Number(f.goldPrice.value),
      fee: kind === 'opening_gold' ? 0 : Number(f.goldFee.value),
      funding: kind === 'opening_gold' ? 'external' : f.goldFunding.value,
    };
  }
  if (!isStock(kind)) return { ...base, amount: Number(f.amount.value) };
  const shares = Number(f.quantity.value) * (f.unit.value === 'lot' ? Number(f.lotSize.value) : 1);
  return {
    ...base, market: f.market.value, symbol: f.symbol.value.trim().toUpperCase(), shares,
    unit: f.unit.value, lot_size: f.unit.value === 'lot' ? Number(f.lotSize.value) : null,
    price: Number(f.price.value), fee: kind === 'opening_stock' ? 0 : Number(f.fee.value),
    tax: kind === 'sell' ? Number(f.tax.value) : 0,
    funding: kind === 'opening_stock' ? 'external' : f.funding.value,
  };
}

function updateFields(row) {
  const f = fields(row);
  const kind = f.kind.value;
  const stock = isStock(kind);
  const gold = isGold(kind);
  const opening = kind === 'opening_stock';
  setFields(row.querySelector('.cash-fields'), !stock && !gold);
  setFields(row.querySelector('.stock-fields'), stock);
  setFields(row.querySelector('.gold-fields'), gold);
  if (gold) {
    updateGoldFields(row, f, kind);
    return;
  }
  setFields(row.querySelector('.lot-size'), stock && f.unit.value === 'lot');
  setFields(row.querySelector('.fee'), stock && !opening);
  setFields(row.querySelector('.tax'), kind === 'sell');
  setFields(row.querySelector('.funding'), stock && !opening);
  row.querySelector('.qty-label').textContent = t(f.unit.value === 'lot' ? 'lots' : 'shares');
  row.querySelector('.price-label').textContent = t(opening ? 'openingPrice' : 'price');
  f.price.min = opening ? '0' : '.0001';
  const item = readItem(row);
  const gross = Math.round(item.shares * item.price * 100 + 1e-8) / 100;
  const net = kind === 'sell' ? gross - item.fee - item.tax : gross + item.fee;
  const preview = row.querySelector('.preview');
  preview.hidden = !stock || !item.shares || !f.price.value;
  preview.textContent = opening
    ? t('previewOpening', { shares: number.format(item.shares), gross: money.format(gross) })
    : t('previewTrade', {
      shares: number.format(item.shares), gross: money.format(gross),
      funding: t(item.funding === 'external' ? 'settleExternal' : 'settleLedger'), net: money.format(net),
    });
  f.quantity.setCustomValidity(stock && item.shares > 100_000_000 ? t('maxShares') : '');
}

function updateGoldFields(row, f, kind) {
  const opening = kind === 'opening_gold';
  const qian = f.goldUnit.value === 'qian';
  setFields(row.querySelector('.gold-fee'), !opening);
  setFields(row.querySelector('.gold-funding'), !opening);
  row.querySelector('.gold-qty-label').textContent = t(qian ? 'goldQtyQian' : 'goldQtyGram');
  row.querySelector('.gold-price-label').textContent = t(opening ? (qian ? 'goldOpeningPriceQian' : 'goldOpeningPriceGram') : (qian ? 'goldPriceQian' : 'goldPriceGram'));
  f.goldPrice.min = opening ? '0' : '.0001';
  const item = readItem(row);
  const grams = item.quantity * (qian ? QIAN_GRAMS : 1);
  const gross = Math.round(item.quantity * item.price * 100 + 1e-8) / 100;
  const net = kind === 'gold_sell' ? gross - item.fee : gross + item.fee;
  const preview = row.querySelector('.preview');
  preview.hidden = !item.quantity || !f.goldPrice.value;
  preview.textContent = opening
    ? t('previewGoldOpening', { grams: number.format(grams), gross: money.format(gross) })
    : t('previewGold', {
      grams: number.format(grams), gross: money.format(gross),
      funding: t(item.funding === 'external' ? 'settleExternal' : 'settleLedger'), net: money.format(net),
    });
}

function updateItemCount() {
  const rows = [...$('items').children];
  for (const [index, row] of rows.entries()) {
    row.querySelector('legend').textContent = t('item', { n: index + 1 });
    row.querySelector('.remove').disabled = rows.length === 1;
  }
  $('add-item').disabled = rows.length >= 25;
}

function addItem(focus = false) {
  if ($('items').children.length >= 25) return;
  const row = $('item-template').content.firstElementChild.cloneNode(true);
  $('items').append(row);
  updateFields(row);
  updateItemCount();
  row.addEventListener('input', () => updateFields(row));
  row.querySelector('.remove').addEventListener('click', () => {
    row.remove();
    updateItemCount();
    $('add-item').focus();
  });
  if (focus) fields(row).kind.focus();
}

function resetItems() {
  $('items').replaceChildren();
  requestId = crypto.randomUUID();
  addItem();
}
$('add-item').addEventListener('click', () => addItem(true));

$('ledger-form').addEventListener('submit', async event => {
  event.preventDefault();
  const current = member;
  const payload = {
    p_request: requestId, p_owner: $('owner').value, p_date: $('trade-date').value,
    p_items: [...$('items').children].map(readItem),
  };
  const controls = [...event.currentTarget.querySelectorAll('input,select,button')].filter(input => !input.disabled);
  controls.forEach(input => { input.disabled = true; });
  $('logout').disabled = true;
  feedback('save-status', t('saving'));
  try {
    const id = await api.save(payload);
    if (member !== current) return;
    resetItems();
    feedback('save-status', t('saved', { id }));
    offset = 0;
    await loadHistory();
  } catch (error) {
    const prefix = !error.status || error.status >= 500 ? t('saveUnconfirmed') : '';
    errorFeedback('save-status', error, prefix ? prefix + ' ' : '');
  } finally {
    controls.forEach(input => { input.disabled = false; });
    updateItemCount();
    $('logout').disabled = false;
  }
});

function describe(item) {
  let detail = t(item.kind) + ' · ';
  if (isStock(item.kind)) {
    const funding = item.kind === 'opening_stock' ? '' : ' · ' + t(item.funding === 'external' ? 'fundingExternal' : 'settleLedger');
    const fees = item.fee ? ' · ' + t('descFee', { v: money.format(item.fee) }) : '';
    const tax = item.tax ? ' · ' + t('descTax', { v: money.format(item.tax) }) : '';
    detail += t('descStock', { market: item.market, symbol: item.symbol, shares: number.format(item.shares), price: number.format(item.price) }) + fees + tax + funding;
  } else if (isGold(item.kind)) {
    const funding = item.kind === 'opening_gold' ? '' : ' · ' + t(item.funding === 'external' ? 'fundingExternal' : 'settleLedger');
    const fees = item.fee ? ' · ' + t('descFee', { v: money.format(item.fee) }) : '';
    const unit = t(item.unit === 'qian' ? 'unitQianShort' : 'unitGramShort');
    detail += t('descGold', { qty: number.format(item.quantity), unit, price: number.format(item.price) }) + fees + funding;
  } else detail += money.format(item.amount);
  return detail + (item.note ? ' · ' + item.note : '');
}

async function loadHistory() {
  const version = ++historyVersion;
  $('history-list').replaceChildren();
  $('pager').hidden = true;
  feedback('history-status', t('loading'));
  try {
    const rows = await api.history(offset);
    if (version !== historyVersion) return;
    feedback('history-status', rows.length ? '' : t('emptyPage'));
    historyRows = rows;
    renderHistory();
  } catch (error) {
    if (version === historyVersion) errorFeedback('history-status', error);
  }
}

function renderHistory() {
  if (!historyRows) return;
  const rows = historyRows;
  $('history-list').replaceChildren();
  {
    for (const batch of rows.slice(0, 20)) {
      const item = element('article', undefined, 'history-row');
      const top = element('div', undefined, 'section-head');
      const status = batch.voided_at ? ' · ' + t('voidedBy', { by: t(batch.voided_by) }) : '';
      top.append(element('strong', t('historyHead', { date: batch.trade_date, owner: t(batch.owner), by: t(batch.recorded_by) }) + status));
      if (!batch.voided_at) {
        const button = element('button', t('void'), 'quiet');
        button.addEventListener('click', async () => {
          if (!confirm(t('confirmVoid'))) return;
          button.disabled = true;
          try {
            await api.voidBatch(batch.id);
            if (member) await loadHistory();
          } catch (error) {
            errorFeedback('history-status', error);
            button.disabled = false;
          }
        });
        top.append(button);
      }
      const list = element('ul');
      for (const line of batch.items) list.append(element('li', describe(line)));
      item.append(top, list);
      $('history-list').append(item);
    }
    $('pager').hidden = !(offset || rows.length > 20);
    $('page').textContent = t('page', { n: offset / 20 + 1 });
    $('prev').disabled = offset === 0;
    $('next').disabled = rows.length <= 20;
  }
}
$('reload-history').addEventListener('click', loadHistory);
$('prev').addEventListener('click', () => { offset -= 20; loadHistory(); });
$('next').addEventListener('click', () => { offset += 20; loadHistory(); });

// 行情來源與時間（持股明細與觀察清單共用）
function quoteSource(q) {
  if (q?.source === 'GOLD') return t('goldSource', { time: quoteTime.format(new Date(q.tradedAt)) });
  if (q?.tradedAt) return t(q.source === 'MIS' ? 'misLive' : 'intraday', { time: quoteTime.format(new Date(q.tradedAt)) });
  return q ? t(q.source === 'TWSE' ? 'closeTWSE' : 'closeTPEX', { date: q.date ?? t('noDate') }) : t('noQuote');
}

// 台股慣例：獲利紅色、虧損綠色，0 或無資料不上色
function profitClass(value) {
  if (value === null || value === undefined) return undefined;
  if (value > 0.005) return 'gain';
  if (value < -0.005) return 'loss';
  return undefined;
}

function renderDashboard() {
  if (!snapshot) return;
  const filter = $('filter').value;
  const selected = filter === 'all' ? owners : [filter];
  const headers = [...document.querySelectorAll('.holdings th')].map(th => th.textContent);
  const holdings = Object.values(snapshot.positions).filter(p => p.shares > 0 && selected.includes(p.owner));
  const cash = selected.reduce((sum, owner) => sum + Number(snapshot.cash[owner]), 0);
  const realized = selected.reduce((sum, owner) => sum + Number(snapshot.realized[owner]), 0);
  let valued = 0;
  let totalCost = 0;
  let marketValue = 0;
  let unrealized = 0;
  $('holdings-body').replaceChildren();
  for (const p of holdings) {
    const q = prices[p.market + ':' + p.symbol];
    const value = q ? Math.round(q.price * p.shares * 100) / 100 : null;
    const profit = value === null ? null : value - p.cost;
    totalCost += Number(p.cost);
    if (value !== null) {
      valued++;
      marketValue += value;
      unrealized += profit;
    }
    const source = quoteSource(q);
    const gold = p.market === 'GOLD';
    const values = [
      gold ? t('goldName') : `${p.symbol} ${q?.name ?? ''} · ${p.market}`.trim(), t(p.owner),
      gold ? `${number.format(p.shares)} ${t('unitGramShort')}` : number.format(p.shares),
      number.format(p.cost / p.shares), money.format(p.cost), q ? number.format(q.price) : '—',
      value === null ? '—' : money.format(value), profitText(profit, p.cost), source,
    ];
    const key = `${p.owner}:${p.market}:${p.symbol}`;
    const row = element('tr', undefined, 'holding-row');
    row.dataset.key = key;
    values.forEach((value, index) => {
      const cell = element('td', index === 0 ? undefined : value, index === 7 ? profitClass(profit) : undefined);
      // 手機版卡片排版用：以 data-label 顯示欄位名稱
      cell.dataset.label = headers[index];
      if (index === 0) {
        // 股票名稱做成按鈕，可用鍵盤展開／收合走勢圖
        const toggle = element('button', value, 'stock-toggle');
        toggle.type = 'button';
        toggle.setAttribute('aria-expanded', String(expanded === key));
        cell.append(toggle);
      }
      row.append(cell);
    });
    row.addEventListener('click', () => toggleChart(key));
    $('holdings-body').append(row);
    if (expanded === key) $('holdings-body').append(chartRow(p));
  }
  const missing = holdings.length - valued;
  const estimate = value => missing ? (valued ? t('partial', { v: money.format(value) }) : '—') : money.format(value);
  const metrics = [
    [t('mCash'), money.format(cash)], [t('mCost'), money.format(totalCost)], [t('mValue'), estimate(marketValue)],
    [t('mTotal'), missing ? t('incomplete') : money.format(cash + marketValue)],
    [t('mUnrealized'), estimate(unrealized), valued ? unrealized : null], [t('mRealized'), money.format(realized), realized],
  ];
  $('metrics').replaceChildren(...metrics.map(([label, value, profit]) => {
    const card = element('div', undefined, 'card metric');
    card.append(element('p', label), element('strong', value, profitClass(profit)));
    return card;
  }));
  const note = holdings.length === 0 ? t('noHoldings') : missing ? t('missingQuotes', { n: missing }) : '';
  $('holdings-note').textContent = [note, cash < 0 ? t('negativeCash') : ''].filter(Boolean).join(' ');
}

// 未實現損益加上收益百分比（損益 ÷ 總成本）
function profitText(profit, cost) {
  if (profit === null) return '—';
  return Number(cost) > 0 ? `${money.format(profit)} (${percent.format(profit / cost)})` : money.format(profit);
}

function toggleChart(key) {
  expanded = expanded === key ? undefined : key;
  renderDashboard();
  $('holdings-body').querySelector(`[data-key="${CSS.escape(key)}"] .stock-toggle`)?.focus();
}

// p 需有 market、symbol；有 cost／shares 時畫每股成本線
function chartRow(p, columns = 9) {
  const row = element('tr', undefined, 'chart-row');
  const cell = element('td');
  cell.colSpan = columns;
  const tabs = element('div', undefined, 'range-tabs');
  tabs.setAttribute('role', 'group');
  tabs.setAttribute('aria-label', t('chartRanges'));
  const body = element('div', undefined, 'chart');
  for (const range of ['day', 'week', 'month', 'quarter']) {
    const button = element('button', t('range_' + range), 'quiet small');
    button.type = 'button';
    button.setAttribute('aria-pressed', String(range === chartRange));
    button.addEventListener('click', () => {
      chartRange = range;
      for (const other of tabs.children) other.setAttribute('aria-pressed', String(other === button));
      loadChart(p, body);
    });
    tabs.append(button);
  }
  cell.append(tabs, body);
  row.append(cell);
  // 等列加入頁面後再畫，才量得到寬度
  requestAnimationFrame(() => loadChart(p, body));
  return row;
}

// 前端快取：當日 1 分鐘、當週／當月 5 分鐘
function fetchHistory(market, symbol, range) {
  const id = `${market}:${symbol}:${range}`;
  const hit = chartCache.get(id);
  if (hit && hit.until > Date.now()) return hit.result;
  const result = api.priceHistory(market, symbol, range).catch(error => { chartCache.delete(id); throw error; });
  chartCache.set(id, { until: Date.now() + (range === 'day' ? 60_000 : 300_000), result });
  return result;
}

async function loadChart(p, body) {
  const range = chartRange;
  body.replaceChildren(element('p', t('loading'), 'muted'));
  try {
    const data = await fetchHistory(p.market, p.symbol, range);
    if (!body.isConnected || range !== chartRange) return;
    drawChart(body, data, p.cost / p.shares);
  } catch (error) {
    if (!body.isConnected || range !== chartRange) return;
    const status = element('p', undefined, 'feedback');
    status.id = 'chart-status';
    status.setAttribute('role', 'status');
    body.replaceChildren(status);
    errorFeedback('chart-status', error);
  }
}

const svgNS = 'http://www.w3.org/2000/svg';
function svg(tag, attrs = {}, text) {
  const node = document.createElementNS(svgNS, tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  if (text !== undefined) node.textContent = text;
  return node;
}

function drawChart(body, data, cost) {
  const points = data.points ?? [];
  if (points.length < 2) {
    const empty = data.source === 'GOLD' ? 'chartGoldEmpty' : data.range === 'day' ? 'chartNoIntraday' : 'chartEmpty';
    body.replaceChildren(element('p', t(empty), 'muted'));
    return;
  }
  // 日期（YYYY-MM-DD）顯示 MM/DD；時間點（ISO）在當日顯示時:分，其他期間顯示 MM/DD 時:分（台灣時間）
  const taipeiDay = iso => new Date(Date.parse(iso) + 8 * 3600_000).toISOString().slice(5, 10).replace('-', '/');
  const label = point => point.t.length <= 10 ? point.t.slice(5).replace('-', '/')
    : data.range === 'day' ? clock.format(new Date(point.t)) : `${taipeiDay(point.t)} ${clock.format(new Date(point.t))}`;
  const first = points[0].p;
  const last = points.at(-1).p;
  const change = (last - first) / first;
  const tone = profitClass(last - first) ?? 'flat';
  const source = t({ TWSE: 'srcTWSE', TPEX: 'srcTPEX', Fugle: 'srcFugle', GOLD: 'srcGold' }[data.source] ?? 'srcTWSE');
  const head = element('p', undefined, 'chart-head');
  head.append(
    element('strong', t('chartLast', { v: number.format(last) })), ' · ',
    element('span', t('chartChange', { v: percent.format(change) }), profitClass(last - first)),
    element('span', ' · ' + source, 'muted'),
  );

  // 尺寸依容器寬度計算，文字不會因縮放變形
  const width = Math.max(280, body.clientWidth || 600);
  const height = 220;
  const pad = { left: 60, right: 14, top: 14, bottom: 28 };
  const prices = points.map(point => point.p);
  const showCost = Number.isFinite(cost) && cost > 0;
  let min = Math.min(...prices, ...(showCost ? [cost] : []));
  let max = Math.max(...prices, ...(showCost ? [cost] : []));
  const span = max - min || max * 0.02 || 1;
  min -= span * 0.08;
  max += span * 0.08;
  const x = index => pad.left + index * (width - pad.left - pad.right) / (points.length - 1);
  const y = price => pad.top + (max - price) * (height - pad.top - pad.bottom) / (max - min);

  const chart = svg('svg', {
    width, height, viewBox: `0 0 ${width} ${height}`, role: 'img', class: 'chart-svg ' + tone,
    'aria-label': t('chartAria', { from: label(points[0]), to: label(points.at(-1)), first: number.format(first), last: number.format(last), change: percent.format(change) }),
  });
  // 淡色格線與 Y 軸刻度
  for (const value of [min + (max - min) * 0.1, (min + max) / 2, max - (max - min) * 0.1]) {
    chart.append(svg('line', { x1: pad.left, x2: width - pad.right, y1: y(value), y2: y(value), class: 'grid' }));
    chart.append(svg('text', { x: pad.left - 8, y: y(value) + 4, 'text-anchor': 'end', class: 'axis' }, number.format(Math.round(value * 100) / 100)));
  }
  // X 軸：頭、中、尾三個標籤
  const ticks = [...new Set([0, Math.floor((points.length - 1) / 2), points.length - 1])];
  for (const [n, index] of ticks.entries()) {
    const anchor = n === 0 ? 'start' : index === points.length - 1 ? 'end' : 'middle';
    chart.append(svg('text', { x: x(index), y: height - 8, 'text-anchor': anchor, class: 'axis' }, label(points[index])));
  }
  if (showCost) {
    chart.append(svg('line', { x1: pad.left, x2: width - pad.right, y1: y(cost), y2: y(cost), class: 'cost-line' }));
    chart.append(svg('text', { x: width - pad.right, y: y(cost) - 5, 'text-anchor': 'end', class: 'axis' }, t('chartCost', { v: number.format(cost) })));
  }
  chart.append(svg('path', { d: points.map((point, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(point.p).toFixed(1)}`).join(''), class: 'price-line' }));

  // 滑鼠／觸控十字線與提示框
  const cross = svg('line', { y1: pad.top, y2: height - pad.bottom, class: 'crosshair', visibility: 'hidden' });
  const dot = svg('circle', { r: 4.5, class: 'hover-dot', visibility: 'hidden' });
  const hit = svg('rect', { x: pad.left, y: 0, width: width - pad.left - pad.right, height, fill: 'transparent' });
  chart.append(cross, dot, hit);
  const tip = element('div', undefined, 'chart-tip');
  tip.hidden = true;
  const show = event => {
    const box = chart.getBoundingClientRect();
    const px = (event.clientX - box.left) * width / box.width;
    const index = Math.max(0, Math.min(points.length - 1, Math.round((px - pad.left) * (points.length - 1) / (width - pad.left - pad.right))));
    const point = points[index];
    for (const [name, value] of [['x1', x(index)], ['x2', x(index)]]) cross.setAttribute(name, value);
    dot.setAttribute('cx', x(index));
    dot.setAttribute('cy', y(point.p));
    cross.setAttribute('visibility', 'visible');
    dot.setAttribute('visibility', 'visible');
    tip.textContent = `${label(point)} · ${number.format(point.p)}`;
    tip.hidden = false;
    const left = x(index) * box.width / width;
    tip.style.left = Math.max(0, Math.min(box.width - tip.offsetWidth, left - tip.offsetWidth / 2)) + 'px';
  };
  const hide = () => {
    cross.setAttribute('visibility', 'hidden');
    dot.setAttribute('visibility', 'hidden');
    tip.hidden = true;
  };
  hit.addEventListener('pointermove', show);
  hit.addEventListener('pointerdown', show);
  hit.addEventListener('pointerleave', hide);
  const frame = element('div', undefined, 'chart-frame');
  frame.append(chart, tip);
  // 點圖表本身不觸發收合
  frame.addEventListener('click', event => event.stopPropagation());
  body.replaceChildren(head, frame);
}

async function loadDashboard() {
  const version = ++dashboardVersion;
  $('refresh').disabled = true;
  feedback('dashboard-status', t('updating'));
  try {
    const data = await api.summary();
    if (version !== dashboardVersion) return;
    snapshot = data;
    prices = {};
    renderDashboard();
    if (Object.values(data.positions).some(p => p.shares > 0)) {
      const quotes = await api.quotes();
      if (version !== dashboardVersion) return;
      prices = quotes.quotes;
      renderDashboard();
    }
    feedback('dashboard-status');
  } catch (error) {
    if (version === dashboardVersion) errorFeedback('dashboard-status', error, t('updateFailed'));
  } finally {
    if (version === dashboardVersion) $('refresh').disabled = false;
  }
}
$('refresh').addEventListener('click', loadDashboard);

// ── 通知設定（LINE） ──
async function loadAlerts() {
  const version = ++alertsVersion;
  feedback('alerts-status', t('loading'));
  try {
    const [settings, summary] = await Promise.all([api.alertSettings(), snapshot ? snapshot : api.summary()]);
    if (version !== alertsVersion) return;
    snapshot ??= summary;
    alertData = settings;
    renderAlerts();
    feedback('alerts-status');
  } catch (error) {
    if (version === alertsVersion) errorFeedback('alerts-status', error);
  }
}

// 執行一個設定動作，成功後重新載入
async function alertAction(button, run, success) {
  if (button) button.disabled = true;
  feedback('alerts-status', t('saving'));
  try {
    await run();
    if (!member) return;
    await loadAlerts();
    feedback('alerts-status', success);
    return true;
  } catch (error) {
    errorFeedback('alerts-status', error);
  } finally {
    if (button) button.disabled = false;
  }
}

function actionButton(label, onClick, className = 'quiet small') {
  const button = element('button', label, className);
  button.type = 'button';
  button.addEventListener('click', () => onClick(button));
  return button;
}

const signedPercent = value => (value > 0 ? '+' : '') + number.format(value) + '%';
const holdingKey = item => `${item.owner}:${item.market}:${item.symbol}`;
function holdingName(item) {
  const name = prices[item.market + ':' + item.symbol]?.name;
  return `${item.symbol}${name ? ' ' + name : ''} · ${item.market} · ${t(item.owner)}`;
}

function renderAlerts() {
  if (!alertData) return;
  const { bots, recipients, rules } = alertData;
  const active = bots.find(bot => bot.active);

  $('bot-list').replaceChildren(...(bots.length ? bots.map(bot => {
    const row = element('article', undefined, 'alert-row');
    const info = element('div', undefined, 'alert-info');
    info.append(element('strong', bot.name), element('span', ` · token ••••${bot.token_hint}`, 'muted'));
    if (bot.active) info.append(' ', element('span', t('botActive'), 'badge on'));
    const hook = element('label', undefined, 'webhook');
    const input = element('input');
    input.readOnly = true;
    input.value = api.webhookUrl(bot.id);
    input.addEventListener('focus', () => input.select());
    hook.append(element('span', t('webhookUrl')), input);
    const actions = element('div', undefined, 'alert-actions');
    if (!bot.active) actions.append(actionButton(t('botUse'), button => alertAction(button, () => api.activateBot(bot.id), t('botSwitched'))));
    actions.append(actionButton(t('delete'), button => {
      if (confirm(t('confirmDeleteBot', { name: bot.name }))) alertAction(button, () => api.deleteBot(bot.id), t('deleted'));
    }));
    row.append(info, hook, actions);
    return row;
  }) : [element('p', t('noBots'), 'muted')]));

  const mine = active ? recipients.filter(r => r.bot_id === active.id) : [];
  $('recipient-list').replaceChildren(...(!active ? [element('p', t('needBot'), 'muted')]
    : mine.length ? mine.map(r => {
      const row = element('article', undefined, 'alert-row');
      const info = element('div', undefined, 'alert-info');
      info.append(element('strong', r.label), element('span', ' · ' + r.line_id, 'muted mono'));
      const actions = element('div', undefined, 'alert-actions');
      actions.append(actionButton(t('delete'), button => {
        if (confirm(t('confirmDeleteRecipient', { name: r.label }))) alertAction(button, () => api.deleteRecipient(r.id), t('deleted'));
      }));
      row.append(info, actions);
      return row;
    }) : [element('p', t('noRecipients'), 'muted')]));
  for (const control of $('recipient-form').elements) control.disabled = !active;
  $('test-alert').disabled = !mine.length;

  const stateText = rule => !rule.enabled ? t('ruleOff') : t('state_' + rule.state);
  $('rule-list').replaceChildren(...(rules.length ? rules.map(rule => {
    const row = element('article', undefined, 'alert-row');
    const info = element('div', undefined, 'alert-info');
    info.append(element('strong', holdingName(rule)), ' ',
      element('span', stateText(rule), 'badge ' + (rule.enabled ? rule.state : 'off')));
    info.append(element('p', t('ruleLine', { remind: signedPercent(Number(rule.remind_pct)), target: signedPercent(Number(rule.target_pct)) }), 'muted'));
    if (rule.last_checked_at) {
      info.append(element('p', t('ruleLast', { ret: signedPercent(Number(rule.last_return)), price: number.format(rule.last_price), time: quoteTime.format(new Date(rule.last_checked_at)) }), 'muted'));
    }
    const actions = element('div', undefined, 'alert-actions');
    actions.append(actionButton(t('edit'), () => editRule(rule)), actionButton(t('delete'), button => {
      if (confirm(t('confirmDeleteRule', { name: holdingName(rule) }))) alertAction(button, () => api.deleteRule(rule.id), t('deleted'));
    }));
    row.append(info, actions);
    return row;
  }) : [element('p', t('noRules'), 'muted')]));

  // 持股選單：目前持有的股票，加上已有規則但已出清的
  const select = $('rule-form').elements.holding;
  const previous = select.value;
  // 報酬率通知目前只支援股票
  const held = Object.values(snapshot?.positions ?? {}).filter(p => p.shares > 0 && p.market !== 'GOLD');
  const options = new Map([...held, ...rules].map(item => [holdingKey(item), item]));
  select.replaceChildren(...[...options.values()].map(item => {
    const option = element('option', holdingName(item));
    option.value = holdingKey(item);
    return option;
  }));
  if (options.has(previous)) select.value = previous;
  $('rule-form').querySelector('button').disabled = !options.size;
}

function editRule(rule) {
  const form = $('rule-form');
  form.elements.holding.value = holdingKey(rule);
  form.elements.remind.value = rule.remind_pct;
  form.elements.target.value = rule.target_pct;
  form.elements.enabled.checked = rule.enabled;
  form.elements.remind.focus();
}

$('bot-form').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const f = form.elements;
  const ok = await alertAction(form.querySelector('button'), () => api.saveBot(f.name.value.trim(), f.token.value.trim(), f.secret.value.trim()), t('botSaved'));
  // 金鑰欄位送出後一律清空，不留在頁面上
  f.token.value = '';
  f.secret.value = '';
  if (ok) form.reset();
});

$('recipient-form').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const active = alertData?.bots.find(bot => bot.active);
  if (!active) return;
  const ok = await alertAction(form.querySelector('button'),
    () => api.saveRecipient(active.id, form.elements.label.value.trim(), form.elements.lineId.value.trim()), t('recipientSaved'));
  if (ok) form.reset();
});

$('rule-form').addEventListener('input', event => {
  const f = event.currentTarget.elements;
  f.target.setCustomValidity(f.remind.value !== '' && Number(f.remind.value) === Number(f.target.value) ? t('ruleSame') : '');
});

$('rule-form').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const f = form.elements;
  const [owner, market, symbol] = f.holding.value.split(':');
  const ok = await alertAction(form.querySelector('button'), () => api.saveRule({
    p_owner: owner, p_market: market, p_symbol: symbol,
    p_remind: Number(f.remind.value), p_target: Number(f.target.value), p_enabled: f.enabled.checked,
  }), t('ruleSaved'));
  if (ok) {
    f.remind.value = '';
    f.target.value = '';
    f.enabled.checked = true;
  }
});

// ── 觀察清單 ──
async function loadWatch() {
  const version = ++watchVersion;
  $('watch-refresh').disabled = true;
  feedback('watch-status', t('updating'));
  try {
    watchData = await api.watchSettings();
    if (version !== watchVersion) return;
    renderWatch();
    if (watchData.items.length) {
      // 行情失敗不影響清單顯示
      const result = await api.quotes().catch(error => ({ error }));
      if (version !== watchVersion) return;
      if (result.error) {
        errorFeedback('watch-status', result.error, t('updateFailed'));
        return;
      }
      prices = { ...prices, ...result.quotes };
      renderWatch();
    }
    feedback('watch-status');
  } catch (error) {
    if (version === watchVersion) errorFeedback('watch-status', error);
  } finally {
    if (version === watchVersion) $('watch-refresh').disabled = false;
  }
}

async function watchAction(button, run, success) {
  if (button) button.disabled = true;
  feedback('watch-status', t('saving'));
  try {
    await run();
    if (!member) return;
    await loadWatch();
    feedback('watch-status', success);
    return true;
  } catch (error) {
    errorFeedback('watch-status', error);
  } finally {
    if (button) button.disabled = false;
  }
}

const watchKey = item => `${item.market}:${item.symbol}`;
const watchName = item => item.market === 'GOLD' ? t('goldName') : `${item.symbol}${(prices[watchKey(item)]?.name || item.name) ? ' ' + (prices[watchKey(item)]?.name || item.name) : ''} · ${item.market}`;
const watchRuleText = rule => t(`watchDesc_${rule.kind}_${rule.direction}`, { n: rule.days, x: number.format(Number(rule.pct)) });

function renderWatch() {
  if (!watchData) return;
  const items = watchData.items;
  const headers = [...document.querySelectorAll('.watch-table th')].map(th => th.textContent);
  $('watch-note').textContent = items.length ? '' : t('watchEmpty');
  $('watch-body').replaceChildren();
  for (const item of items) {
    const key = watchKey(item);
    const q = prices[key];
    const change = q?.prev ? q.price - q.prev : null;
    const tone = profitClass(change);
    const triggered = item.rules.filter(rule => rule.enabled && rule.triggered).length;
    const values = [
      watchName(item), q ? number.format(q.price) : '—',
      change === null ? '—' : (change > 0 ? '+' : '') + number.format(Math.round(change * 100) / 100),
      change === null ? '—' : percent.format(change / q.prev), quoteSource(q),
      item.rules.length ? t('watchRuleCount', { n: item.rules.length }) + (triggered ? ' · ' + t('watchTriggeredCount', { n: triggered }) : '') : t('watchNoRule'),
    ];
    const row = element('tr', undefined, 'holding-row');
    row.dataset.key = key;
    values.forEach((value, index) => {
      const cell = element('td', index === 0 ? undefined : value, index === 2 || index === 3 ? tone : undefined);
      cell.dataset.label = headers[index];
      if (index === 0) {
        const toggle = element('button', value, 'stock-toggle');
        toggle.type = 'button';
        toggle.setAttribute('aria-expanded', String(watchExpanded === key));
        cell.append(toggle);
      }
      row.append(cell);
    });
    const actions = element('td');
    actions.dataset.label = headers[6];
    const remove = actionButton(t('delete'), button => {
      if (confirm(t('confirmDeleteWatch', { name: watchName(item) }))) watchAction(button, () => api.deleteWatch(item.id), t('deleted'));
    });
    // 刪除按鈕不觸發展開
    remove.addEventListener('click', event => event.stopPropagation());
    actions.append(remove);
    row.append(actions);
    row.addEventListener('click', () => {
      watchExpanded = watchExpanded === key ? undefined : key;
      renderWatch();
      $('watch-body').querySelector(`[data-key="${CSS.escape(key)}"] .stock-toggle`)?.focus();
    });
    $('watch-body').append(row);
    if (watchExpanded === key) $('watch-body').append(chartRow({ market: item.market, symbol: item.symbol }, 7));
  }

  // 趨勢通知條件列表
  const rules = items.flatMap(item => item.rules.map(rule => ({ item, rule })));
  $('watch-rule-list').replaceChildren(...(rules.length ? rules.map(({ item, rule }) => {
    const row = element('article', undefined, 'alert-row');
    const info = element('div', undefined, 'alert-info');
    const state = !rule.enabled ? 'off' : rule.triggered ? 'target' : 'idle';
    info.append(element('strong', watchName(item)), ' ',
      element('span', t(!rule.enabled ? 'ruleOff' : rule.triggered ? 'watchTriggered' : 'state_idle'), 'badge ' + state));
    info.append(element('p', watchRuleText(rule), 'muted'));
    if (rule.last_evaluated) {
      info.append(element('p', t('watchLast', { date: rule.last_evaluated, n: rule.days,
        change: signedPercent(Number(rule.last_change)), close: number.format(rule.last_close) }), 'muted'));
    }
    const actions = element('div', undefined, 'alert-actions');
    actions.append(actionButton(t('edit'), () => editWatchRule(item, rule)), actionButton(t('delete'), button => {
      if (confirm(t('confirmDeleteWatchRule', { name: watchName(item) }))) watchAction(button, () => api.deleteWatchRule(rule.id), t('deleted'));
    }));
    row.append(info, actions);
    return row;
  }) : [element('p', t('watchNoRules'), 'muted')]));

  const select = $('watch-rule-form').elements.watch;
  const previous = select.value;
  select.replaceChildren(...items.map(item => {
    const option = element('option', watchName(item));
    option.value = item.id;
    return option;
  }));
  if (items.some(item => String(item.id) === previous)) select.value = previous;
  $('watch-rule-save').disabled = !items.length;
}

function resetWatchRuleForm() {
  const f = $('watch-rule-form').elements;
  f.id.value = '';
  f.days.value = 3;
  f.pct.value = '';
  f.enabled.checked = true;
  $('watch-rule-save').textContent = t('watchRuleAdd');
  $('watch-rule-cancel').hidden = true;
}

function editWatchRule(item, rule) {
  const f = $('watch-rule-form').elements;
  f.id.value = rule.id;
  f.watch.value = item.id;
  f.type.value = `${rule.kind}:${rule.direction}`;
  f.days.value = rule.days;
  f.pct.value = rule.pct;
  f.enabled.checked = rule.enabled;
  $('watch-rule-save').textContent = t('saveRule');
  $('watch-rule-cancel').hidden = false;
  f.pct.focus();
}

$('watch-refresh').addEventListener('click', loadWatch);
// 選黃金時不需要股票代號
$('watch-form').elements.market.addEventListener('change', event => {
  const gold = event.currentTarget.value === 'GOLD';
  setFields($('watch-form').querySelector('.watch-symbol'), !gold);
});
$('watch-rule-cancel').addEventListener('click', resetWatchRuleForm);

$('watch-form').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const market = form.elements.market.value;
  const symbol = market === 'GOLD' ? 'XAU' : form.elements.symbol.value.trim().toUpperCase();
  const button = form.querySelector('button');
  button.disabled = true;
  feedback('watch-status', t('watchLooking'));
  try {
    // 先查報價確認代號存在，並取得股票名稱
    const { quote } = await api.lookupQuote(market, symbol);
    if (!quote) {
      feedback('watch-status', market === 'GOLD' ? t('goldUnavailable') : t('watchNotFound', { symbol }), true);
      return;
    }
    const label = market === 'GOLD' ? t('goldName') : `${symbol} ${quote.name}`.trim();
    const ok = await watchAction(null, () => api.addWatch(market, symbol, quote.name), t('watchAdded', { name: label }));
    if (ok) form.elements.symbol.value = '';
  } catch (error) {
    errorFeedback('watch-status', error);
  } finally {
    button.disabled = false;
  }
});

$('watch-rule-form').addEventListener('submit', async event => {
  event.preventDefault();
  const f = event.currentTarget.elements;
  const [kind, direction] = f.type.value.split(':');
  const ok = await watchAction($('watch-rule-save'), () => api.saveWatchRule({
    p_id: f.id.value ? Number(f.id.value) : null, p_watch: Number(f.watch.value), p_kind: kind, p_direction: direction,
    p_days: Number(f.days.value), p_pct: Number(f.pct.value), p_enabled: f.enabled.checked,
  }), t('ruleSaved'));
  if (ok) resetWatchRuleForm();
});

$('test-alert').addEventListener('click', event => alertAction(event.currentTarget, api.testAlert, t('testSent')));
$('filter').addEventListener('change', renderDashboard);

// 語言切換：重新套用靜態文字並重繪動態內容
for (const [code, label] of Object.entries(i18n.languages)) {
  const option = element('option', label);
  option.value = code;
  $('lang').append(option);
}
$('lang').value = i18n.lang;
i18n.applyStatic();
$('lang').addEventListener('change', () => {
  i18n.setLang($('lang').value);
  makeFormatters();
  if (member) $('identity').textContent = t('identity', { name: t(member.owner) });
  for (const row of $('items').children) updateFields(row);
  updateItemCount();
  renderHealth();
  renderHistory();
  renderDashboard();
  renderAlerts();
  renderWatch();
});

checkHealth();
if (!api.configured) {
  $('login-button').disabled = true;
  feedback('login-status', t('notConfigured'));
} else if (api.hasSession()) {
  $('login-button').disabled = true;
  feedback('login-status', t('checkingSession'));
  enter().catch(error => showLogin(translateError(error.message))).finally(() => { $('login-button').disabled = false; });
}
