# ERRORS

## 2026-12-29 — 本機驗證 Edge Function 與手機版畫面
- **沒成功的做法：**
  - `node --experimental-strip-types` 執行 TS：本機 Node 20 不支援這個選項。
  - Claude in Chrome 擴充功能中途斷線，無法互動測試。
  - headless Chrome `--window-size=390`：實際視窗最小 500px，截圖被裁切，看起來像排版溢出（其實不是）。
- **最後可行：**
  - 用 `npx esbuild --bundle` 把 Function 轉成 ESM，再以 Node 搭配模擬的 `Deno` 與 `fetch` 執行。
  - 手機寬度：用 500px 的 headless Chrome 載入內含 375px iframe 的頁面再截圖；用 `innerWidth`／`scrollWidth` 確認沒有溢出。
  - SQL：用本機 Docker 的 `postgres:17-alpine`，自行 stub `auth`、`vault` schema 與 Supabase 角色後執行。
- **下次記得：** 量 RWD 要先確認實際 viewport，不要只看截圖。

## 2026-12-29 — Edge Function 部署失敗：找不到 `_shared/line.ts`
- **沒成功的做法：** `alerts`、`line-webhook` 以 `import ... from '../_shared/line.ts'` 共用程式；部署時伺服器端打包只收到 Function 自己目錄內的檔案，回報 `Module not found .../_shared/line.ts`。
- **最後可行：** 把共用程式直接內嵌到各 Function 的 `index.ts`，每支 Function 都是單一檔案、沒有 import，並刪除 `_shared/`。
- **下次記得：** 這個專案的 Edge Function 一律寫成單檔，不要跨目錄 import（`--use-api` 或 Dashboard 部署都適用）；可用 `esbuild index.ts`（不加 `--bundle`）加上 `grep '^import'` 確認。

## 2026-12-29 — Edge Function 部署後前端回 404／401
- **沒成功的做法：**
  - 在 Dashboard 建立 `history`：名稱是 history，但系統自動產生的 slug 是 `hyper-task`，網址對不上，前端回 404（Safari 顯示「Load failed」）。
  - `line-webhook`、`alerts` 沒關閉 JWT 驗證就部署：Supabase 閘道回 `UNAUTHORIZED_NO_AUTH_HEADER`，LINE Verify 和 pg_cron 都被擋下。
  - 在 agent 模式下執行 `supabase functions deploy`：CLI 要求額外確認，沒有 `--yes` 就不會做任何變更。
- **最後可行：** 用 CLI `npx supabase functions deploy <名稱> --no-verify-jwt --use-api --yes --remote=<ref>` 部署（slug 會等於資料夾名稱），再用 `functions delete hyper-task` 刪掉錯誤的那支。
- **下次記得：** 部署後用 `supabase functions list` 確認 slug、`verify_jwt` 和更新時間；看到 401 先看回應內容：`UNAUTHORIZED_NO_AUTH_HEADER` 是閘道擋的，`unauthorized` 是程式自己的檢查。
