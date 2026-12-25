# 摩托幫｜LINE 查停車費 Cloudflare Worker 部署指南

這個 Worker 提供 **免金流、免 TDX 點數、不吃 LINE 每月推播額度（使用免費 Reply Token）** 的 21 縣市路邊停車費查詢服務。

## 1. 部署 Worker（免費方案每日 10 萬次請求）
```bash
cd worker
npx wrangler deploy -c parking-fee.wrangler.toml
```
部署完成會取得網址，例如：`https://motorbang-parking-fee.<你的子網域>.workers.dev`

先開 `/health` 確認回傳 `{"ok":true,"cities":21}`。

## 2. 設定 LINE Secrets（金鑰只存在 Cloudflare，不進 Git）
```bash
npx wrangler secret put LINE_CHANNEL_SECRET -c parking-fee.wrangler.toml
npx wrangler secret put LINE_CHANNEL_ACCESS_TOKEN -c parking-fee.wrangler.toml
```
這兩組值從 [LINE Developers Console](https://developers.line.biz/console/) → 你的 `@195fsoug` Messaging API Channel 取得：
- **Basic settings** → `Channel secret`
- **Messaging API** → `Channel access token (long-lived)`

## 3. 設定 LINE Webhook
1. 在 LINE Developers Console → **Messaging API** 分頁 → **Webhook URL** 填入：
   ```
   https://motorbang-parking-fee.<你的子網域>.workers.dev/line/webhook
   ```
2. 開啟 **Use webhook**，按 **Verify** 確認成功。
3. **保留** LINE Official Account Manager 原本的關鍵字自動回覆（地圖／規則／回報）！Worker 只會回應開頭是 `查停車費` / `停車費` / `繳停車費` / `查費` 的訊息，其餘訊息不會干擾原本設定。

## 4. 使用者指令範例
- `查停車費 ABC-1234`（預設查六都機車，速度最快）
- `查停車費 ABC-1234 全台`（查 21 縣市，無連江縣）
- `查停車費 ABC-1234 台北`（只查指定縣市）
- `查停車費 ABC-1234 汽車`（改查汽車）
