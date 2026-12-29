# MEMORY

## 2026-11-10 — 推送至 GitHub
- **決定：** 專案以 `main` 分支推送至 https://github.com/HaoZengTW/family_finance.git，`site/config.js` 內的 Supabase publishable key 照原樣提交。
- **原因：** publishable key（`sb_publishable_...`）本就設計給前端公開使用，部署後瀏覽器即可看到，安全性仰賴 RLS；照原樣提交可直接 clone 部署。
- **考慮過但未採用：** 改為 `config.example.js` 範本並把 `config.js` 加入 `.gitignore`（較符合規則 12，但多一步部署設定）；設為 private repo（需使用者自行在 GitHub 設定）。

## 2026-11-10 — 前端介面更新（損益顏色、成本、名稱）
- **決定：** 損益採台股慣例「紅賺綠賠」（新增 `.gain`／`.loss` class，0 或無報價不上色）；持股表新增「總成本」欄，指標區新增「持股總成本」卡片；成員 `me` 的顯示名稱改為「曾顥」。
- **原因：** 使用者選擇台股慣例；成本同時看單檔與合計最直觀。
- **考慮過但未採用：** 綠賺紅賠的國際慣例；只加欄位或只加卡片；連同 README 範例文字與「我們的家庭帳簿」一起改。

## 2026-11-10 — 手機版 RWD
- **決定：** 螢幕 ≤640px 時持股表改為「一檔一張卡片」（純 CSS，欄名由 JS 寫入 `td` 的 `data-label`）；同時調整分頁按鈕、指標卡片（固定兩欄）、篩選列；≤480px 時日期／歸屬改單欄、表單按鈕滿版。
- **原因：** 9 欄表格在手機上需左右滑動，不易閱讀；卡片排版不需改 HTML 結構。
- **考慮過但未採用：** 保留表格左右滑並固定首欄；精簡卡片點開展開（需較多 JS）。

## 2026-11-11 — 多語系（繁中／英文／越南文）
- **決定：** 新增 `site/i18n.js` 字典；HTML 以 `data-i18n` 屬性標記靜態文字；頁首加語言選單，選擇存在 localStorage，首次依瀏覽器語言自動選（其他語言預設繁中）。後端中文錯誤訊息由前端 `translateError` 對照翻譯。成員名稱：「曾顥」各語言不變；「老婆」在英文／越南文顯示為「Amy Thong」，繁中仍為「老婆」；「共同」為 Joint／Chung。
- **原因：** 不需重新部署 Supabase；純前端即可完成。
- **考慮過但未採用：** 後端改回傳錯誤代碼（需改 schema 與函式並重新部署）；後端訊息維持中文；預設一律繁中。
- **注意：** 後端若新增或修改錯誤訊息，需同步更新 `i18n.js` 的 `serverErrors` 對照表。

## 2026-12-29 — 登入頁連線燈號、預設持有總覽、收益百分比與走勢圖
- **決定：**
  - 登入頁加單一連線燈號，呼叫 `/auth/v1/health`（綠＝正常、黃＝超過 2 秒、紅＝連不上），附「重新檢查」按鈕；異常時只顯示 Supabase Dashboard 專案頁與 status.supabase.com 連結，不顯示錯誤代碼（規則 12）。
  - 登入後預設開啟「持有總覽」。
  - 未實現損益欄位加上收益百分比（損益 ÷ 總成本），總成本為 0 時不顯示。
  - 點持股列在下方展開走勢圖（當日／當週／當月），新增 Edge Function `history`：當週／當月用證交所 `rwd/zh/afterTrading/STOCK_DAY`、櫃買 `www/zh-tw/afterTrading/tradingStock` 每日收盤，並以期間前一個交易日收盤當起點；當日用富果 intraday candles（5 分線），需 `FUGLE_API_KEY`。
  - 圖表以原生 SVG 手繪（CSP `default-src 'self'` 且不用 npm），漲紅跌綠、虛線為每股成本、有十字線提示框。
- **原因：** 使用者選擇建議方案；官方資料免金鑰且穩定。
- **考慮過但未採用：** 燈號同時檢查 Edge Function；畫面顯示 HTTP 狀態碼與延遲（違反規則 12）；Yahoo Finance 非官方 API；K 線或持股市值走勢。
- **注意：** `history` Function 需使用者自行部署（README 第 2 節）；富果 candles 回應格式未在實機驗證。
