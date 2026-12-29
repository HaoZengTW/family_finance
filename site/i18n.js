// 多語系：繁體中文（zh-TW）、英文（en）、越南文（vi）
const storageKey = 'family-lang';

export const languages = { 'zh-TW': '繁體中文', en: 'English', vi: 'Tiếng Việt' };

const dict = {
  'zh-TW': {
    title: '兩人的理財簿', language: '語言', logout: '登出',
    loginEyebrow: '我們的家庭帳簿', loginTitle: '一起記帳，一起掌握資產。', loginIntro: '用你自己的帳號登入，記錄現金與投資。',
    email: '電子郵件', password: '密碼', login: '登入', clearSession: '清除登入狀態',
    nav: '主要頁面', tabLedger: '交易紀錄', tabDashboard: '持有總覽',
    ledgerEyebrow: '01 / 交易紀錄', ledgerTitle: '登錄交易', ledgerIntro: '選好日期與歸屬後，可一次記錄多筆明細。',
    tradeDate: '交易日期', owner: '資產歸屬', addItem: '＋ 新增明細', save: '儲存交易',
    historyTitle: '交易歷史', reload: '重新整理', prev: '上一頁', next: '下一頁', page: '第 {n} 頁',
    dashEyebrow: '02 / 持有總覽', dashTitle: '目前持有資產', dashIntro: '從現金餘額、持股與參考行情查看你們的資產。',
    all: '全家', refresh: '更新帳簿與行情', holdingsTitle: '持股明細',
    thStock: '股票', thOwner: '歸屬', thShares: '股數', thCost: '每股成本', thTotalCost: '總成本', thPrice: '參考價',
    thValue: '估計市值', thProfit: '未實現損益', thSource: '行情來源與時間',
    footer: '台幣帳簿 · 台灣時間',
    kind: '交易類型', remove: '移除此明細', amount: '金額（TWD）', market: '市場', twse: '上市 TWSE', tpex: '上櫃 TPEx',
    symbol: '股票代號', symbolHint: '如 2330、0050', unit: '輸入單位', unitShare: '零股／按股輸入', unitLot: '整股／按張輸入',
    shares: '股數', lots: '張數', lotSize: '每張股數', price: '每股成交價', openingPrice: '期初每股成本',
    fee: '手續費', tax: '交易稅', funding: '交割現金', fundingLedger: '同歸屬的帳內現金', fundingExternal: '外部資金',
    note: '備註', optional: '選填', item: '明細 {n}',
    deposit: '現金存入', withdraw: '現金提領', buy: '股票買進', sell: '股票賣出', opening_cash: '期初現金', opening_stock: '期初持股',
    me: '曾顥', wife: '老婆', joint: '共同',
    sessionExpired: '登入已過期，請重新登入。', serviceDown: '服務暫時無法使用', signingIn: '登入中…',
    loginFailed: '登入失敗，請確認 Email、密碼和帳號狀態。', logoutUnconfirmed: '已清除這個分頁的登入狀態，伺服器登出未確認。',
    identity: '登入身分 · {name}', maxShares: '換算後最多可輸入 100,000,000 股',
    previewOpening: '{shares} 股 · 期初成本 {gross}', previewTrade: '{shares} 股 · 成交 {gross} · {funding} {net}',
    settleExternal: '外部交割', settleLedger: '帳內交割',
    saving: '儲存中…', saved: '已儲存交易 #{id}', saveUnconfirmed: '儲存結果未確認。保留明細並再按一次儲存，或先查交易歷史。',
    descStock: '{market} {symbol} · {shares} 股 × {price} 元', descFee: '手續費 {v}', descTax: '交易稅 {v}',
    loading: '載入中…', emptyPage: '這一頁沒有交易。',
    historyHead: '{date} · {owner} · {by}登錄', voidedBy: '已由{by}作廢', void: '作廢',
    confirmVoid: '作廢這批交易後，現金與持股會重新計算。確定作廢？',
    intraday: '富果盤中 · {time}', misLive: '證交所即時 · {time}', closeTWSE: '證交所收盤 · {date}', closeTPEX: '櫃買中心收盤 · {date}',
    noDate: '日期未提供', noQuote: '報價暫缺',
    mCash: '現金餘額', mCost: '持股總成本', mValue: '股票估計市值', mTotal: '現金＋股票', mUnrealized: '未實現損益', mRealized: '已實現損益',
    partial: '{v}（部分）', incomplete: '估值不完整',
    noHoldings: '目前沒有持股。', missingQuotes: '{n} 檔持倉缺少報價，已排除在估值之外。', negativeCash: '帳內現金為負，請核對期初金額與交割來源。',
    updating: '更新中…', updateFailed: '更新失敗。',
    notConfigured: '請先依部署指南填寫 Supabase Project URL 和 Publishable Key。', checkingSession: '確認登入狀態…',
    // 後端錯誤訊息
    errLogin: '請先登入', errSessionChanged: '登入已變更', errNotMember: '此帳號尚未加入家庭帳簿', errSessionInvalid: '登入已失效',
    errLedger: '無法讀取家庭帳簿', errQuotes: '行情服務暫時無法查詢', errRequestUsed: '送出識別碼已使用，請重新填寫',
    errFormat: '日期、資產歸屬或明細格式有誤', errItemCount: '每次可儲存 1 至 25 筆', errKindNote: '交易類型或備註有誤',
    errCash: '現金金額須為正數，最多兩位小數', errStock: '請檢查股票代號、股數、單價及費用',
    errShares: '持股不足：{owner} {symbol}，可賣 {held} 股',
    errHistory: '股價走勢暫時無法查詢', errHistoryParams: '查詢參數有誤',
    // 連線燈號
    healthChecking: '正在檢查 Supabase 連線…', healthOk: 'Supabase 連線正常', healthSlow: 'Supabase 回應較慢',
    healthDown: '無法連線到 Supabase', healthRetry: '重新檢查', healthDashboard: '前往 Supabase Dashboard 排查', healthStatusPage: 'Supabase 服務狀態',
    // 走勢圖
    chartRanges: '走勢期間', range_day: '當日', range_week: '當週', range_month: '當月',
    chartLast: '最新 {v}', chartChange: '期間漲跌 {v}', chartCost: '每股成本 {v}',
    srcTWSE: '證交所每日收盤', srcTPEX: '櫃買中心每日收盤', srcFugle: '富果盤中 5 分線',
    chartEmpty: '這段期間的資料不足，無法畫出走勢。', chartNoIntraday: '今日尚無盤中走勢資料，可改看當週或當月。',
    chartAria: '{from} 至 {to} 股價走勢，從 {first} 到 {last}，漲跌 {change}',
    // 通知設定
    tabAlerts: '通知設定', alertsEyebrow: '03 / 通知設定', alertsTitle: 'LINE 股票通知',
    alertsIntro: '台股交易時間（平日 09:00–13:30）每 5 分鐘檢查一次報酬率。進入提醒區間時通知一次，離開區間前不重複；達到目標時再發一次達標通知。',
    botsTitle: 'LINE Bot', botsHint: '到 LINE Developers 的 Messaging API channel 取得 Channel access token（long-lived）與 Channel secret。儲存後無法再讀回，只會顯示末 4 碼。',
    botName: 'Bot 名稱', addBot: '新增 Bot', recipientsTitle: '通知對象', testAlert: '傳送測試通知',
    recipientsHint: '在 LINE 把使用中的 Bot 加為好友後傳任意訊息，Bot 會回覆你的 LINE ID；把 Bot 加入群組則會回覆群組 ID。',
    recipientLabel: '名稱', recipientLabelHint: '如：曾顥、全家群組', addRecipient: '新增通知對象',
    rulesTitle: '通知條件', rulesHint: '報酬率 ＝（現價 × 股數 − 總成本）÷ 總成本。提醒線低於目標代表等上漲（停利），例如提醒 +8%、目標 +10%；提醒線高於目標代表等下跌（停損），例如提醒 −5%、目標 −10%。',
    ruleHolding: '持股', ruleRemind: '提醒報酬率（%）', ruleTarget: '目標報酬率（%）', ruleEnabled: '啟用', saveRule: '儲存條件',
    botActive: '使用中', webhookUrl: 'Webhook URL（貼到 LINE Developers）', botUse: '設為使用中', delete: '刪除', edit: '編輯',
    confirmDeleteBot: '刪除 Bot「{name}」以及它的通知對象？', confirmDeleteRecipient: '刪除通知對象「{name}」？', confirmDeleteRule: '刪除 {name} 的通知條件？',
    botSwitched: '已切換使用中的 Bot。', deleted: '已刪除。', botSaved: '已新增 Bot。', recipientSaved: '已儲存通知對象。', ruleSaved: '已儲存通知條件。', testSent: '已送出測試通知，請查看 LINE。',
    noBots: '尚未設定 Bot。', needBot: '請先新增 Bot。', noRecipients: '尚未設定通知對象。', noRules: '尚未設定通知條件。',
    ruleOff: '已停用', state_idle: '未觸發', state_zone: '提醒區間內', state_target: '已達目標',
    ruleLine: '提醒 {remind} → 目標 {target}', ruleLast: '最近檢查：報酬率 {ret} · 現價 {price} · {time}', ruleSame: '提醒與目標不能相同',
    errBotFormat: 'Bot 名稱、Channel access token 或 Channel secret 格式有誤', errBotMissing: '找不到這個 Bot', errRecipientFormat: '名稱或 LINE ID 格式有誤',
    errRuleFormat: '提醒與目標報酬率格式有誤', errNoActiveBot: '尚未設定使用中的 Bot', errNoRecipients: '尚未設定通知對象',
    errPushFailed: 'LINE 通知傳送失敗，請確認 Bot 設定', errAlertService: '通知服務暫時無法使用',
    // 觀察清單
    tabWatch: '觀察清單', watchEyebrow: '04 / 觀察清單', watchTitle: '待觀察股票', watchIntro: '追蹤還沒持有、想觀察的股票。點一下股票可以展開走勢圖。',
    watchRefresh: '更新行情', watchListTitle: '觀察股票', watchAdd: '加入觀察', range_quarter: '3 個月',
    thLast: '現價', thChange: '漲跌', thChangePct: '漲跌幅', thWatchRules: '趨勢通知', thActions: '操作',
    watchRulesTitle: '趨勢通知條件', watchRulesHint: '每個交易日收盤後（約 13:40）用每日收盤價檢查一次，通知會送到「通知設定」中使用中的 Bot 與通知對象。同一波走勢只通知一次，條件不成立後才會重新判斷。',
    watchRuleStock: '觀察股票', watchRuleType: '條件類型', watchRuleDays: '天數 N（交易日）', watchRulePct: '幅度 X（%）', watchRuleAdd: '新增條件', cancelEdit: '取消編輯',
    watchType_streak_down: '連續 N 日下跌', watchType_streak_up: '連續 N 日上漲', watchType_window_down: 'N 日內累計下跌',
    watchType_window_up: 'N 日內累計上漲', watchType_window_either: 'N 日內累計漲跌（任一方向）',
    watchDesc_streak_down: '連續 {n} 日下跌，累計跌幅 ≥ {x}%', watchDesc_streak_up: '連續 {n} 日上漲，累計漲幅 ≥ {x}%',
    watchDesc_window_down: '{n} 日內累計跌幅 ≥ {x}%', watchDesc_window_up: '{n} 日內累計漲幅 ≥ {x}%', watchDesc_window_either: '{n} 日內累計漲跌幅 ≥ {x}%',
    watchEmpty: '還沒有觀察股票，輸入代號加入。', watchRuleCount: '{n} 條', watchTriggeredCount: '{n} 條已觸發', watchNoRule: '未設定',
    watchNoRules: '尚未設定趨勢通知條件。', watchTriggered: '已觸發', watchLast: '最近檢查 {date}：{n} 日累計 {change} · 收盤 {close}',
    confirmDeleteWatch: '從觀察清單移除 {name}？它的趨勢通知條件也會一併刪除。', confirmDeleteWatchRule: '刪除 {name} 的這條趨勢通知條件？',
    watchLooking: '查詢股票中…', watchNotFound: '查不到 {symbol} 的報價，請確認代號與市場。', watchAdded: '已加入觀察：{name}',
    errWatchFormat: '請檢查股票代號與市場', errWatchMax: '觀察清單最多 50 檔', errWatchMissing: '找不到這檔觀察股票',
    errWatchRuleFormat: '趨勢通知條件格式有誤', errWatchRuleMax: '每檔最多 10 條趨勢通知條件', errWatchRuleMissing: '找不到這條趨勢通知條件',
  },
  en: {
    title: 'Our Finance Book', language: 'Language', logout: 'Log out',
    loginEyebrow: 'Our family ledger', loginTitle: 'Track our money and assets together.', loginIntro: 'Sign in with your own account to record cash and investments.',
    email: 'Email', password: 'Password', login: 'Sign in', clearSession: 'Clear sign-in',
    nav: 'Main pages', tabLedger: 'Transactions', tabDashboard: 'Holdings',
    ledgerEyebrow: '01 / TRANSACTIONS', ledgerTitle: 'Record transactions', ledgerIntro: 'Choose a date and owner, then record several items at once.',
    tradeDate: 'Trade date', owner: 'Owner', addItem: '+ Add item', save: 'Save transactions',
    historyTitle: 'History', reload: 'Reload', prev: 'Previous', next: 'Next', page: 'Page {n}',
    dashEyebrow: '02 / HOLDINGS', dashTitle: 'Current holdings', dashIntro: 'Review your cash balance, stocks and reference prices.',
    all: 'Whole family', refresh: 'Refresh ledger & quotes', holdingsTitle: 'Stock holdings',
    thStock: 'Stock', thOwner: 'Owner', thShares: 'Shares', thCost: 'Cost / share', thTotalCost: 'Total cost', thPrice: 'Ref. price',
    thValue: 'Est. value', thProfit: 'Unrealized P/L', thSource: 'Quote source & time',
    footer: 'TWD ledger · Taiwan time',
    kind: 'Type', remove: 'Remove item', amount: 'Amount (TWD)', market: 'Market', twse: 'Listed (TWSE)', tpex: 'OTC (TPEx)',
    symbol: 'Symbol', symbolHint: 'e.g. 2330, 0050', unit: 'Unit', unitShare: 'By share (odd lot)', unitLot: 'By lot (board lot)',
    shares: 'Shares', lots: 'Lots', lotSize: 'Shares per lot', price: 'Price per share', openingPrice: 'Opening cost per share',
    fee: 'Fee', tax: 'Transaction tax', funding: 'Settlement cash', fundingLedger: "Same owner's ledger cash", fundingExternal: 'External funds',
    note: 'Note', optional: 'Optional', item: 'Item {n}',
    deposit: 'Cash deposit', withdraw: 'Cash withdrawal', buy: 'Buy stock', sell: 'Sell stock', opening_cash: 'Opening cash', opening_stock: 'Opening stock',
    me: '曾顥', wife: 'Amy Thong', joint: 'Joint',
    sessionExpired: 'Your session has expired. Please sign in again.', serviceDown: 'Service temporarily unavailable', signingIn: 'Signing in…',
    loginFailed: 'Sign-in failed. Please check your email, password and account status.', logoutUnconfirmed: 'Signed out in this tab; server sign-out not confirmed.',
    identity: 'Signed in as {name}', maxShares: 'At most 100,000,000 shares after conversion',
    previewOpening: '{shares} shares · opening cost {gross}', previewTrade: '{shares} shares · trade {gross} · {funding} {net}',
    settleExternal: 'external settlement', settleLedger: 'ledger settlement',
    saving: 'Saving…', saved: 'Saved transaction #{id}', saveUnconfirmed: 'Save not confirmed. Keep these items and press Save again, or check the history first.',
    descStock: '{market} {symbol} · {shares} shares × NT${price}', descFee: 'fee {v}', descTax: 'tax {v}',
    loading: 'Loading…', emptyPage: 'No transactions on this page.',
    historyHead: '{date} · {owner} · recorded by {by}', voidedBy: 'voided by {by}', void: 'Void',
    confirmVoid: 'Voiding this batch will recalculate cash and holdings. Void it?',
    intraday: 'Fugle intraday · {time}', misLive: 'TWSE real-time · {time}', closeTWSE: 'TWSE close · {date}', closeTPEX: 'TPEx close · {date}',
    noDate: 'date not provided', noQuote: 'No quote',
    mCash: 'Cash balance', mCost: 'Total cost', mValue: 'Est. stock value', mTotal: 'Cash + stocks', mUnrealized: 'Unrealized P/L', mRealized: 'Realized P/L',
    partial: '{v} (partial)', incomplete: 'Incomplete valuation',
    noHoldings: 'No stock holdings.', missingQuotes: '{n} holding(s) have no quote and are excluded from the valuation.', negativeCash: 'Ledger cash is negative. Please check opening balances and settlement sources.',
    updating: 'Updating…', updateFailed: 'Update failed. ',
    notConfigured: 'Please fill in the Supabase Project URL and Publishable Key as described in the deployment guide.', checkingSession: 'Checking sign-in…',
    errLogin: 'Please sign in first', errSessionChanged: 'Sign-in changed', errNotMember: 'This account has not joined the family ledger', errSessionInvalid: 'Sign-in is no longer valid',
    errLedger: 'Unable to read the family ledger', errQuotes: 'Quote service temporarily unavailable', errRequestUsed: 'This submission ID was already used. Please fill in the form again.',
    errFormat: 'Invalid date, owner or item format', errItemCount: 'You can save 1 to 25 items at a time', errKindNote: 'Invalid transaction type or note',
    errCash: 'Cash amount must be positive, with at most two decimals', errStock: 'Please check the symbol, shares, price and fees',
    errShares: 'Not enough shares: {owner} {symbol}, {held} shares available to sell',
    errHistory: 'Price history temporarily unavailable', errHistoryParams: 'Invalid query parameters',
    healthChecking: 'Checking Supabase connection…', healthOk: 'Supabase connection OK', healthSlow: 'Supabase is responding slowly',
    healthDown: 'Cannot reach Supabase', healthRetry: 'Check again', healthDashboard: 'Open Supabase Dashboard to troubleshoot', healthStatusPage: 'Supabase status',
    chartRanges: 'Chart period', range_day: 'Today', range_week: 'This week', range_month: 'This month',
    chartLast: 'Latest {v}', chartChange: 'Change {v}', chartCost: 'Cost/share {v}',
    srcTWSE: 'TWSE daily close', srcTPEX: 'TPEx daily close', srcFugle: 'Fugle intraday 5-min',
    chartEmpty: 'Not enough data for this period to draw a chart.', chartNoIntraday: 'No intraday data for today yet. Try this week or this month.',
    chartAria: 'Price trend from {from} to {to}, {first} to {last}, change {change}',
    tabAlerts: 'Alerts', alertsEyebrow: '03 / ALERTS', alertsTitle: 'LINE stock alerts',
    alertsIntro: 'During Taiwan market hours (weekdays 09:00–13:30) returns are checked every 5 minutes. You get one alert when a holding enters the reminder zone (no repeats until it leaves), and another when it reaches the target.',
    botsTitle: 'LINE bots', botsHint: 'Get the Channel access token (long-lived) and Channel secret from your Messaging API channel in LINE Developers. They cannot be read back after saving; only the last 4 characters are shown.',
    botName: 'Bot name', addBot: 'Add bot', recipientsTitle: 'Recipients', testAlert: 'Send test alert',
    recipientsHint: 'Add the active bot as a LINE friend and send it any message; it replies with your LINE ID. Add the bot to a group to get the group ID.',
    recipientLabel: 'Name', recipientLabelHint: 'e.g. me, family group', addRecipient: 'Add recipient',
    rulesTitle: 'Alert rules', rulesHint: 'Return = (price × shares − total cost) ÷ total cost. A reminder below the target waits for a rise (take profit), e.g. +8% → +10%; a reminder above the target waits for a fall (stop loss), e.g. −5% → −10%.',
    ruleHolding: 'Holding', ruleRemind: 'Reminder return (%)', ruleTarget: 'Target return (%)', ruleEnabled: 'Enabled', saveRule: 'Save rule',
    botActive: 'Active', webhookUrl: 'Webhook URL (paste into LINE Developers)', botUse: 'Make active', delete: 'Delete', edit: 'Edit',
    confirmDeleteBot: 'Delete bot "{name}" and its recipients?', confirmDeleteRecipient: 'Delete recipient "{name}"?', confirmDeleteRule: 'Delete the rule for {name}?',
    botSwitched: 'Active bot switched.', deleted: 'Deleted.', botSaved: 'Bot added.', recipientSaved: 'Recipient saved.', ruleSaved: 'Rule saved.', testSent: 'Test alert sent. Check LINE.',
    noBots: 'No bots yet.', needBot: 'Add a bot first.', noRecipients: 'No recipients yet.', noRules: 'No alert rules yet.',
    ruleOff: 'Disabled', state_idle: 'Not triggered', state_zone: 'In reminder zone', state_target: 'Target reached',
    ruleLine: 'Reminder {remind} → target {target}', ruleLast: 'Last check: return {ret} · price {price} · {time}', ruleSame: 'Reminder and target must differ',
    errBotFormat: 'Invalid bot name, Channel access token or Channel secret', errBotMissing: 'Bot not found', errRecipientFormat: 'Invalid name or LINE ID',
    errRuleFormat: 'Invalid reminder or target return', errNoActiveBot: 'No active bot set', errNoRecipients: 'No recipients set',
    errPushFailed: 'LINE alert failed. Please check the bot settings.', errAlertService: 'Alert service temporarily unavailable',
    tabWatch: 'Watchlist', watchEyebrow: '04 / WATCHLIST', watchTitle: 'Stocks to watch', watchIntro: "Track stocks you don't hold yet. Click a stock to open its price chart.",
    watchRefresh: 'Refresh quotes', watchListTitle: 'Watched stocks', watchAdd: 'Add to watchlist', range_quarter: '3 months',
    thLast: 'Price', thChange: 'Change', thChangePct: 'Change %', thWatchRules: 'Trend alerts', thActions: 'Actions',
    watchRulesTitle: 'Trend alert rules', watchRulesHint: 'Checked once per trading day after the close (around 13:40) using daily closing prices. Alerts go to the active bot and recipients in Alerts. Each trend is alerted once; the rule re-arms after the condition stops holding.',
    watchRuleStock: 'Stock', watchRuleType: 'Rule type', watchRuleDays: 'Days N (trading days)', watchRulePct: 'Size X (%)', watchRuleAdd: 'Add rule', cancelEdit: 'Cancel editing',
    watchType_streak_down: 'Down N days in a row', watchType_streak_up: 'Up N days in a row', watchType_window_down: 'Total drop over N days',
    watchType_window_up: 'Total rise over N days', watchType_window_either: 'Total move over N days (either way)',
    watchDesc_streak_down: 'Down {n} days in a row, total drop ≥ {x}%', watchDesc_streak_up: 'Up {n} days in a row, total rise ≥ {x}%',
    watchDesc_window_down: 'Drop over {n} days ≥ {x}%', watchDesc_window_up: 'Rise over {n} days ≥ {x}%', watchDesc_window_either: 'Move over {n} days ≥ {x}%',
    watchEmpty: 'No watched stocks yet. Enter a symbol to add one.', watchRuleCount: '{n} rule(s)', watchTriggeredCount: '{n} triggered', watchNoRule: 'None',
    watchNoRules: 'No trend alert rules yet.', watchTriggered: 'Triggered', watchLast: 'Last check {date}: {n}-day change {change} · close {close}',
    confirmDeleteWatch: 'Remove {name} from the watchlist? Its trend alert rules will also be deleted.', confirmDeleteWatchRule: 'Delete this trend alert rule for {name}?',
    watchLooking: 'Looking up stock…', watchNotFound: 'No quote found for {symbol}. Please check the symbol and market.', watchAdded: 'Added to watchlist: {name}',
    errWatchFormat: 'Please check the symbol and market', errWatchMax: 'The watchlist holds at most 50 stocks', errWatchMissing: 'Watched stock not found',
    errWatchRuleFormat: 'Invalid trend alert rule', errWatchRuleMax: 'At most 10 trend alert rules per stock', errWatchRuleMissing: 'Trend alert rule not found',
  },
  vi: {
    title: 'Sổ tài chính của hai ta', language: 'Ngôn ngữ', logout: 'Đăng xuất',
    loginEyebrow: 'Sổ sách gia đình chúng ta', loginTitle: 'Cùng ghi chép, cùng nắm rõ tài sản.', loginIntro: 'Đăng nhập bằng tài khoản của bạn để ghi lại tiền mặt và đầu tư.',
    email: 'Email', password: 'Mật khẩu', login: 'Đăng nhập', clearSession: 'Xóa trạng thái đăng nhập',
    nav: 'Trang chính', tabLedger: 'Giao dịch', tabDashboard: 'Tài sản',
    ledgerEyebrow: '01 / GIAO DỊCH', ledgerTitle: 'Ghi giao dịch', ledgerIntro: 'Chọn ngày và chủ sở hữu, sau đó có thể ghi nhiều mục cùng lúc.',
    tradeDate: 'Ngày giao dịch', owner: 'Chủ sở hữu', addItem: '+ Thêm mục', save: 'Lưu giao dịch',
    historyTitle: 'Lịch sử giao dịch', reload: 'Tải lại', prev: 'Trang trước', next: 'Trang sau', page: 'Trang {n}',
    dashEyebrow: '02 / TÀI SẢN', dashTitle: 'Tài sản hiện có', dashIntro: 'Xem số dư tiền mặt, cổ phiếu và giá tham khảo.',
    all: 'Cả nhà', refresh: 'Cập nhật sổ và giá', holdingsTitle: 'Chi tiết cổ phiếu',
    thStock: 'Cổ phiếu', thOwner: 'Chủ sở hữu', thShares: 'Số cổ phiếu', thCost: 'Giá vốn / cp', thTotalCost: 'Tổng giá vốn', thPrice: 'Giá tham khảo',
    thValue: 'Giá trị ước tính', thProfit: 'Lãi/lỗ chưa thực hiện', thSource: 'Nguồn & thời gian giá',
    footer: 'Sổ TWD · Giờ Đài Loan',
    kind: 'Loại giao dịch', remove: 'Xóa mục này', amount: 'Số tiền (TWD)', market: 'Thị trường', twse: 'Niêm yết (TWSE)', tpex: 'OTC (TPEx)',
    symbol: 'Mã cổ phiếu', symbolHint: 'VD: 2330, 0050', unit: 'Đơn vị nhập', unitShare: 'Theo cổ phiếu (lô lẻ)', unitLot: 'Theo lô (lô chẵn)',
    shares: 'Số cổ phiếu', lots: 'Số lô', lotSize: 'Số cổ phiếu mỗi lô', price: 'Giá khớp mỗi cổ phiếu', openingPrice: 'Giá vốn đầu kỳ mỗi cổ phiếu',
    fee: 'Phí giao dịch', tax: 'Thuế giao dịch', funding: 'Tiền thanh toán', fundingLedger: 'Tiền mặt trong sổ của cùng chủ sở hữu', fundingExternal: 'Tiền bên ngoài',
    note: 'Ghi chú', optional: 'Không bắt buộc', item: 'Mục {n}',
    deposit: 'Nạp tiền mặt', withdraw: 'Rút tiền mặt', buy: 'Mua cổ phiếu', sell: 'Bán cổ phiếu', opening_cash: 'Tiền mặt đầu kỳ', opening_stock: 'Cổ phiếu đầu kỳ',
    me: '曾顥', wife: 'Amy Thong', joint: 'Chung',
    sessionExpired: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.', serviceDown: 'Dịch vụ tạm thời không khả dụng', signingIn: 'Đang đăng nhập…',
    loginFailed: 'Đăng nhập thất bại, vui lòng kiểm tra email, mật khẩu và trạng thái tài khoản.', logoutUnconfirmed: 'Đã xóa đăng nhập ở tab này; chưa xác nhận đăng xuất trên máy chủ.',
    identity: 'Đăng nhập: {name}', maxShares: 'Tối đa 100.000.000 cổ phiếu sau khi quy đổi',
    previewOpening: '{shares} cổ phiếu · giá vốn đầu kỳ {gross}', previewTrade: '{shares} cổ phiếu · khớp {gross} · {funding} {net}',
    settleExternal: 'thanh toán ngoài', settleLedger: 'thanh toán trong sổ',
    saving: 'Đang lưu…', saved: 'Đã lưu giao dịch #{id}', saveUnconfirmed: 'Chưa xác nhận lưu. Giữ nguyên các mục và bấm Lưu lại, hoặc kiểm tra lịch sử trước.',
    descStock: '{market} {symbol} · {shares} cổ phiếu × {price} TWD', descFee: 'phí {v}', descTax: 'thuế {v}',
    loading: 'Đang tải…', emptyPage: 'Trang này không có giao dịch.',
    historyHead: '{date} · {owner} · {by} ghi', voidedBy: 'đã bị {by} hủy', void: 'Hủy',
    confirmVoid: 'Sau khi hủy lô giao dịch này, tiền mặt và cổ phiếu sẽ được tính lại. Bạn chắc chắn muốn hủy?',
    intraday: 'Fugle trong phiên · {time}', misLive: 'TWSE thời gian thực · {time}', closeTWSE: 'Giá đóng cửa TWSE · {date}', closeTPEX: 'Giá đóng cửa TPEx · {date}',
    noDate: 'không có ngày', noQuote: 'Chưa có giá',
    mCash: 'Số dư tiền mặt', mCost: 'Tổng giá vốn', mValue: 'Giá trị cổ phiếu ước tính', mTotal: 'Tiền mặt + cổ phiếu', mUnrealized: 'Lãi/lỗ chưa thực hiện', mRealized: 'Lãi/lỗ đã thực hiện',
    partial: '{v} (một phần)', incomplete: 'Định giá chưa đầy đủ',
    noHoldings: 'Hiện không có cổ phiếu.', missingQuotes: '{n} mã chưa có giá, không được tính vào định giá.', negativeCash: 'Tiền mặt trong sổ đang âm, vui lòng kiểm tra số dư đầu kỳ và nguồn thanh toán.',
    updating: 'Đang cập nhật…', updateFailed: 'Cập nhật thất bại. ',
    notConfigured: 'Vui lòng điền Supabase Project URL và Publishable Key theo hướng dẫn triển khai.', checkingSession: 'Đang kiểm tra đăng nhập…',
    errLogin: 'Vui lòng đăng nhập trước', errSessionChanged: 'Thông tin đăng nhập đã thay đổi', errNotMember: 'Tài khoản này chưa tham gia sổ gia đình', errSessionInvalid: 'Phiên đăng nhập không còn hiệu lực',
    errLedger: 'Không thể đọc sổ gia đình', errQuotes: 'Dịch vụ báo giá tạm thời không khả dụng', errRequestUsed: 'Mã gửi này đã được dùng, vui lòng nhập lại.',
    errFormat: 'Ngày, chủ sở hữu hoặc định dạng mục không hợp lệ', errItemCount: 'Mỗi lần có thể lưu từ 1 đến 25 mục', errKindNote: 'Loại giao dịch hoặc ghi chú không hợp lệ',
    errCash: 'Số tiền phải là số dương, tối đa hai chữ số thập phân', errStock: 'Vui lòng kiểm tra mã cổ phiếu, số lượng, giá và phí',
    errShares: 'Không đủ cổ phiếu: {owner} {symbol}, có thể bán {held} cổ phiếu',
    errHistory: 'Tạm thời không thể xem diễn biến giá', errHistoryParams: 'Tham số truy vấn không hợp lệ',
    healthChecking: 'Đang kiểm tra kết nối Supabase…', healthOk: 'Kết nối Supabase bình thường', healthSlow: 'Supabase phản hồi chậm',
    healthDown: 'Không thể kết nối Supabase', healthRetry: 'Kiểm tra lại', healthDashboard: 'Mở Supabase Dashboard để kiểm tra', healthStatusPage: 'Trạng thái dịch vụ Supabase',
    chartRanges: 'Khoảng thời gian', range_day: 'Hôm nay', range_week: 'Tuần này', range_month: 'Tháng này',
    chartLast: 'Mới nhất {v}', chartChange: 'Thay đổi {v}', chartCost: 'Giá vốn/cp {v}',
    srcTWSE: 'Giá đóng cửa TWSE', srcTPEX: 'Giá đóng cửa TPEx', srcFugle: 'Fugle trong phiên 5 phút',
    chartEmpty: 'Không đủ dữ liệu trong khoảng này để vẽ biểu đồ.', chartNoIntraday: 'Hôm nay chưa có dữ liệu trong phiên. Hãy xem tuần này hoặc tháng này.',
    chartAria: 'Diễn biến giá từ {from} đến {to}, từ {first} đến {last}, thay đổi {change}',
    tabAlerts: 'Thông báo', alertsEyebrow: '03 / THÔNG BÁO', alertsTitle: 'Thông báo cổ phiếu qua LINE',
    alertsIntro: 'Trong giờ giao dịch Đài Loan (ngày thường 09:00–13:30), tỷ suất lợi nhuận được kiểm tra mỗi 5 phút. Khi vào vùng nhắc sẽ báo một lần, không lặp lại cho đến khi rời vùng; khi đạt mục tiêu sẽ báo thêm một lần.',
    botsTitle: 'LINE Bot', botsHint: 'Lấy Channel access token (long-lived) và Channel secret từ Messaging API channel trên LINE Developers. Sau khi lưu sẽ không thể đọc lại, chỉ hiển thị 4 ký tự cuối.',
    botName: 'Tên bot', addBot: 'Thêm bot', recipientsTitle: 'Người nhận', testAlert: 'Gửi thông báo thử',
    recipientsHint: 'Kết bạn với bot đang dùng trên LINE rồi gửi bất kỳ tin nhắn nào, bot sẽ trả lời LINE ID của bạn; thêm bot vào nhóm để lấy ID nhóm.',
    recipientLabel: 'Tên', recipientLabelHint: 'VD: tôi, nhóm gia đình', addRecipient: 'Thêm người nhận',
    rulesTitle: 'Điều kiện thông báo', rulesHint: 'Tỷ suất = (giá × số cổ phiếu − tổng giá vốn) ÷ tổng giá vốn. Mức nhắc thấp hơn mục tiêu là chờ tăng (chốt lời), VD +8% → +10%; mức nhắc cao hơn mục tiêu là chờ giảm (cắt lỗ), VD −5% → −10%.',
    ruleHolding: 'Cổ phiếu', ruleRemind: 'Tỷ suất nhắc (%)', ruleTarget: 'Tỷ suất mục tiêu (%)', ruleEnabled: 'Bật', saveRule: 'Lưu điều kiện',
    botActive: 'Đang dùng', webhookUrl: 'Webhook URL (dán vào LINE Developers)', botUse: 'Dùng bot này', delete: 'Xóa', edit: 'Sửa',
    confirmDeleteBot: 'Xóa bot "{name}" và người nhận của nó?', confirmDeleteRecipient: 'Xóa người nhận "{name}"?', confirmDeleteRule: 'Xóa điều kiện của {name}?',
    botSwitched: 'Đã đổi bot đang dùng.', deleted: 'Đã xóa.', botSaved: 'Đã thêm bot.', recipientSaved: 'Đã lưu người nhận.', ruleSaved: 'Đã lưu điều kiện.', testSent: 'Đã gửi thông báo thử, hãy kiểm tra LINE.',
    noBots: 'Chưa có bot.', needBot: 'Hãy thêm bot trước.', noRecipients: 'Chưa có người nhận.', noRules: 'Chưa có điều kiện thông báo.',
    ruleOff: 'Đã tắt', state_idle: 'Chưa kích hoạt', state_zone: 'Trong vùng nhắc', state_target: 'Đã đạt mục tiêu',
    ruleLine: 'Nhắc {remind} → mục tiêu {target}', ruleLast: 'Kiểm tra gần nhất: tỷ suất {ret} · giá {price} · {time}', ruleSame: 'Mức nhắc và mục tiêu phải khác nhau',
    errBotFormat: 'Tên bot, Channel access token hoặc Channel secret không hợp lệ', errBotMissing: 'Không tìm thấy bot', errRecipientFormat: 'Tên hoặc LINE ID không hợp lệ',
    errRuleFormat: 'Tỷ suất nhắc hoặc mục tiêu không hợp lệ', errNoActiveBot: 'Chưa chọn bot đang dùng', errNoRecipients: 'Chưa có người nhận',
    errPushFailed: 'Gửi thông báo LINE thất bại, vui lòng kiểm tra cài đặt bot', errAlertService: 'Dịch vụ thông báo tạm thời không khả dụng',
    tabWatch: 'Theo dõi', watchEyebrow: '04 / THEO DÕI', watchTitle: 'Cổ phiếu theo dõi', watchIntro: 'Theo dõi các cổ phiếu chưa nắm giữ. Bấm vào cổ phiếu để mở biểu đồ giá.',
    watchRefresh: 'Cập nhật giá', watchListTitle: 'Danh sách theo dõi', watchAdd: 'Thêm vào theo dõi', range_quarter: '3 tháng',
    thLast: 'Giá', thChange: 'Thay đổi', thChangePct: '% thay đổi', thWatchRules: 'Thông báo xu hướng', thActions: 'Thao tác',
    watchRulesTitle: 'Điều kiện thông báo xu hướng', watchRulesHint: 'Kiểm tra một lần mỗi ngày giao dịch sau khi đóng cửa (khoảng 13:40) theo giá đóng cửa. Thông báo gửi đến bot đang dùng và người nhận trong mục Thông báo. Mỗi đợt xu hướng chỉ báo một lần; khi điều kiện không còn đúng sẽ xét lại từ đầu.',
    watchRuleStock: 'Cổ phiếu', watchRuleType: 'Loại điều kiện', watchRuleDays: 'Số ngày N (ngày giao dịch)', watchRulePct: 'Mức X (%)', watchRuleAdd: 'Thêm điều kiện', cancelEdit: 'Hủy sửa',
    watchType_streak_down: 'Giảm N ngày liên tiếp', watchType_streak_up: 'Tăng N ngày liên tiếp', watchType_window_down: 'Tổng mức giảm trong N ngày',
    watchType_window_up: 'Tổng mức tăng trong N ngày', watchType_window_either: 'Tổng biến động trong N ngày (cả hai chiều)',
    watchDesc_streak_down: 'Giảm {n} ngày liên tiếp, tổng giảm ≥ {x}%', watchDesc_streak_up: 'Tăng {n} ngày liên tiếp, tổng tăng ≥ {x}%',
    watchDesc_window_down: 'Giảm trong {n} ngày ≥ {x}%', watchDesc_window_up: 'Tăng trong {n} ngày ≥ {x}%', watchDesc_window_either: 'Biến động trong {n} ngày ≥ {x}%',
    watchEmpty: 'Chưa có cổ phiếu theo dõi. Nhập mã để thêm.', watchRuleCount: '{n} điều kiện', watchTriggeredCount: '{n} đã kích hoạt', watchNoRule: 'Chưa đặt',
    watchNoRules: 'Chưa có điều kiện thông báo xu hướng.', watchTriggered: 'Đã kích hoạt', watchLast: 'Kiểm tra gần nhất {date}: thay đổi {n} ngày {change} · đóng cửa {close}',
    confirmDeleteWatch: 'Xóa {name} khỏi danh sách theo dõi? Các điều kiện thông báo của nó cũng sẽ bị xóa.', confirmDeleteWatchRule: 'Xóa điều kiện thông báo này của {name}?',
    watchLooking: 'Đang tra cứu cổ phiếu…', watchNotFound: 'Không tìm thấy giá của {symbol}, vui lòng kiểm tra mã và thị trường.', watchAdded: 'Đã thêm vào theo dõi: {name}',
    errWatchFormat: 'Vui lòng kiểm tra mã cổ phiếu và thị trường', errWatchMax: 'Danh sách theo dõi tối đa 50 mã', errWatchMissing: 'Không tìm thấy cổ phiếu theo dõi',
    errWatchRuleFormat: 'Điều kiện thông báo xu hướng không hợp lệ', errWatchRuleMax: 'Mỗi mã tối đa 10 điều kiện', errWatchRuleMissing: 'Không tìm thấy điều kiện thông báo',
  },
};

function detect() {
  try {
    const saved = localStorage.getItem(storageKey);
    if (dict[saved]) return saved;
  } catch { /* 無法使用 localStorage 時改用瀏覽器語言 */ }
  for (const code of navigator.languages ?? [navigator.language]) {
    const lower = String(code).toLowerCase();
    if (lower.startsWith('vi')) return 'vi';
    if (lower.startsWith('en')) return 'en';
    if (lower.startsWith('zh')) return 'zh-TW';
  }
  return 'zh-TW';
}

export let lang = detect();

export function setLang(code) {
  if (!dict[code]) return;
  lang = code;
  try { localStorage.setItem(storageKey, code); } catch { /* 僅本次有效 */ }
  applyStatic();
}

export function t(key, params = {}) {
  const text = dict[lang][key] ?? dict['zh-TW'][key] ?? key;
  return text.replace(/\{(\w+)\}/g, (_, name) => params[name] ?? '');
}

// 套用 HTML 上的 data-i18n（文字）、data-i18n-placeholder、data-i18n-aria
export function applyStatic(root = document) {
  document.documentElement.lang = lang === 'zh-TW' ? 'zh-Hant' : lang;
  document.title = t('title');
  const scopes = [root, ...[...root.querySelectorAll('template')].map(tpl => tpl.content)];
  for (const scope of scopes) {
    for (const node of scope.querySelectorAll('[data-i18n]')) node.textContent = t(node.dataset.i18n);
    for (const node of scope.querySelectorAll('[data-i18n-placeholder]')) node.placeholder = t(node.dataset.i18nPlaceholder);
    for (const node of scope.querySelectorAll('[data-i18n-aria]')) node.setAttribute('aria-label', t(node.dataset.i18nAria));
  }
}

// 後端回傳的中文錯誤訊息對照
const serverErrors = {
  '服務暫時無法使用': 'serviceDown', '請先登入': 'errLogin', '登入已變更': 'errSessionChanged',
  '此帳號尚未加入家庭帳簿': 'errNotMember', '登入已失效': 'errSessionInvalid', '無法讀取家庭帳簿': 'errLedger',
  '行情服務暫時無法查詢': 'errQuotes', '送出識別碼已使用，請重新填寫': 'errRequestUsed',
  '日期、資產歸屬或明細格式有誤': 'errFormat', '每次可儲存 1 至 25 筆': 'errItemCount', '交易類型或備註有誤': 'errKindNote',
  '現金金額須為正數，最多兩位小數': 'errCash', '請檢查股票代號、股數、單價及費用': 'errStock',
  '股價走勢暫時無法查詢': 'errHistory', '查詢參數有誤': 'errHistoryParams',
  'Bot 名稱、Channel access token 或 Channel secret 格式有誤': 'errBotFormat', '找不到這個 Bot': 'errBotMissing',
  '名稱或 LINE ID 格式有誤': 'errRecipientFormat', '提醒與目標報酬率格式有誤': 'errRuleFormat',
  '尚未設定使用中的 Bot': 'errNoActiveBot', '尚未設定通知對象': 'errNoRecipients',
  'LINE 通知傳送失敗，請確認 Bot 設定': 'errPushFailed', '通知服務暫時無法使用': 'errAlertService',
  '請檢查股票代號與市場': 'errWatchFormat', '觀察清單最多 50 檔': 'errWatchMax', '找不到這檔觀察股票': 'errWatchMissing',
  '趨勢通知條件格式有誤': 'errWatchRuleFormat', '每檔最多 10 條趨勢通知條件': 'errWatchRuleMax', '找不到這條趨勢通知條件': 'errWatchRuleMissing',
};

export function translateError(message) {
  if (!message) return t('serviceDown');
  if (serverErrors[message]) return t(serverErrors[message]);
  const shares = /^持股不足：(\S+) (\S+)，可賣 (\S+) 股$/.exec(message);
  if (shares) return t('errShares', { owner: t(shares[1]), symbol: shares[2], held: shares[3] });
  return message;
}
