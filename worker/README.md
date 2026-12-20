# 摩托幫即時停車位 Cloudflare Worker 部署指南

這個 Worker 用來解決臺北市停管處 `TCMSV_allavailable.json` 不支援瀏覽器跨網域（CORS）的問題，同時把 490 KB 的原始資料瘦身成約 15 KB（只保留白牌 `availablemotor` 與紅黃牌 `availableheavymotor` 有效場站），並加上 60 秒邊緣快取。

## 1. 免費部署（兩種方式任選）

### 方式 A：Cloudflare 網頁後台貼上（最簡單，免裝 CLI）
1. 登入 [Cloudflare Dashboard](https://dash.cloudflare.com/)（免費方案每日 10 萬次請求）。
2. 左側選單進入 **Workers & Pages** → 點 **Create** → **Create Worker**。
3. 名稱填入 `motorbang-live`，點 **Deploy**。
4. 點 **Edit code**，把 `worker/live-parking-worker.js` 整份複製貼上覆蓋，點 **Deploy**。
5. 複製右上角出現的網址（例如 `https://motorbang-live.<你的子網域>.workers.dev`），在瀏覽器打開 `/live` 確認看到 JSON。

### 方式 B：用 Wrangler CLI 部署
```bash
cd worker
npx wrangler login
npx wrangler deploy
```

## 2. 接回摩托幫網站
1. 打開專案裡的 `src/live-parking.js`，把第 10 行的 `LIVE_API_BASE` 換成你的 Worker 網址：
   ```js
   const LIVE_API_BASE = 'https://motorbang-live.<你的子網域>.workers.dev'
   ```
2. 重新建置並推送到 GitHub：
   ```bash
   node src/scooter-data.cjs   # 更新 scooter/lots.json 帶入臺北市官方場站 ID
   node src/build.cjs --offline
   node src/test.cjs
   ```
   *(若尚未部署前想在本機預覽，也可以在網址列加上 `?liveApi=https://你的worker網址` 測試。)*

## 3. 日後開啟「時段與商圈預估」
Worker 已經預留好 `/forecast` 介面與每小時排程收集邏輯（`scheduled`）：
1. 在 Cloudflare 建立一個免費 KV Namespace（例如 `motorbang-forecast`）。
2. 把 KV ID 填回 `worker/wrangler.toml` 並取消註解 `[triggers] crons = ["0 * * * *"]`。
3. 重新部署後，Worker 會每小時自動依「平日／假日 × 台灣時間 0–23 時」累積各場站平均剩餘車位，前端 `src/live-parking.js` 讀取 `/forecast` 就能直接顯示該時段預估。
