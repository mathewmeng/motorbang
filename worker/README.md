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

## 3. 已啟用「時段與商圈預估」
Worker 已綁定免費 KV Namespace `motorbang-forecast`（`PARKING_KV`）並啟用每小時排程 `[triggers] crons = ["0 * * * *"]`，持續依「平日／假日 × 台灣時間 0–23 時」累積臺北市路外機車與重機平均剩餘車位。

- 離線校正腳本：`python3 scripts/build-taipei-heat-profile.py`，會整合 Worker `/forecast`、臺北捷運分時進出量 OD CSV，以及路邊潮汐權重，輸出 `scooter/taipei-heat-profile.json`（< 80 KB）。
- **TDX 路邊停車降級說明**：若環境未設定 `TDX_CLIENT_ID` / `TDX_CLIENT_SECRET`，腳本會自動略過 `--tdx` 並改採臺北市路外停車場靜態費率與格數密度（`roadside_proxy`）作為區域潮汐權重。
