# 摩托幫｜重機停車地圖

維持 motorbang/motorparkingv3.html 網址。直接下載後以 Chrome 開啟即可，底圖與導航須連網。商家範例仍用原本的 parking-map.js。

## 更新方式
修改 src/page.html 或 src/build.cjs，使用 Node 22、curl、npm ci --ignore-scripts，再執行 node src/build.cjs。若只改介面可加 --offline 使用已存資料。勿直接編輯輸出 HTML。

合併到 main 後，沿用 GitHub Pages 從 main 根目錄發布。確認 Actions 已開啟且允許工作流程寫入 main，從 Actions → Refresh parking map → Run workflow 執行一次，核對紀錄與頁面。排程每天台灣時間 05:23 嘗試更新，實際時間依 GitHub 執行狀況。失敗時查 Actions 紀錄，留意來源日期，即使任務成功也可能仍為舊資料。受保護分支若拒絕推送須改走 PR 審核。
工作流程只寫入兩份輸出，不改 Pages 設定。為避免機器人提交未觸發 Pages 重建，正式站另讀 main 的 raw JSON，失敗則保留頁面內建快照。下載版為固定快照。

## 資料
- [摩托幫原圖層](https://services6.arcgis.com/gDvgvk6tNkAnOdO4/arcgis/rest/services/09111_WFL1/FeatureServer/0) 以 FID 識別。舊紀錄無查證日期，現場規定優先。回報寄到個人網站公開信箱，核實後由管理人修改 ArcGIS。未自動採信回報。
- [臺北市停管處](https://data.taipei/dataset/detail?id=d5c0656b-5250-4179-a491-c94daa56ef2c) 政府資料開放授權條款第 1 版。僅使用 totallargemotor 正數，TWD97 TM2 121 轉 WGS84。未推論汽車費率、即時剩位或實際入口。
- 比對簡化場名與經緯度差小於 0.0015 度的紀錄，合併後保留歷史資訊。異名可能重複。任一來源失敗、截斷、日期倒退、數量驟減逾兩成或座標異常，停止寫入。若來源停更但日期持平，需要人工追查。
- 地圖使用 Leaflet 與 OpenStreetMap。搜尋僅涵蓋資料內文字及預設地標，不支援完整地址轉座標。定位在裝置端排序，瀏覽底圖時圖磚服務會收到請求。

