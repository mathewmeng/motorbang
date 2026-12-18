# 摩托幫｜一般機車與大型重機停車地圖

[白牌地圖](https://soulmeng.com/motorbang/scooter/) 使用臺北市路邊格位圖層的 02 類一般機車格，取圖形外框中心，排除已知文字衝突、時段欄有值與重複點位。新北停車彎只提供地址。六縣市路外場採政府資料中機車格數大於零且座標通過縣市檢查的紀錄，不保證臨停或剩餘車位。授權及各資料集連結見地圖資料說明。

既有週更工作先執行 node src/scooter-data.cjs，再執行 node src/build.cjs 及 node src/test.cjs。單一來源逾時、筆數下降超過 5% 或街道圖層日期倒退，保留該來源快照並警告。離線產頁使用 node src/build.cjs --offline。

## 奶油街道與格位

兩張地圖以 Leaflet 疊加 MapLibre GL，載入 [OpenFreeMap](https://openfreemap.org/) Positron 並在瀏覽器套用摩托幫的奶油色系。圖資為 [OpenMapTiles](https://openmaptiles.org/) 與 [OpenStreetMap](https://www.openstreetmap.org/copyright)。保留署名。底圖失敗或 WebGL 2 不可用時切回國土測繪中心。可手動切換彩色、灰階及奶油街道。偏好存在 motorBang.base，不改收藏。前端套件與授權由 src/map-assets.cjs 依鎖定版本產出到 assets。

白牌地圖保留格位圖形外框中心供搜尋與導航，另從相同 SHP 讀取逐格多邊形。street.json 中 outline 依路名對應 groups 的格位順序，Base64 解碼後為有號位元組。每格開頭為頂點數，其後依序為相對中心的東向及北向偏移。正數使用 2 公分單位，負數取絕對值並使用 10 公分單位，零為僅有中心。精度是編碼解析度，無法代表現場測量精度。比例尺較小時僅顯示分區或同一路段的相鄰格數。標籤依可見範圍彙整，為避免碰撞會省略部分標籤。放大後顯示實際圖形。無逐格來源的路外場保留 P 標記。

## 大型重機
開啟 motorbang/motorparkingv3.html。底圖、Google 地圖與官方連結需要網路。商家示範只含虛構據點。

## 資料與維護
- [臺北市停管處](https://data.taipei/dataset/detail?id=d5c0656b-5250-4179-a491-c94daa56ef2c) 僅收錄 totallargemotor 大於 0 的場站。日期取自 UPDATETIME，非當下空位。
- 每次從[新北市交通局網站導覽](https://www.traffic.ntpc.gov.tw/home.jsp?id=4d3574c6b0b14630)找出日期最新的重機格位統計 PDF，解析各場並核對表尾場數和格數。汽車格優先保留原文，另計。日期、連結、名單一併寫入 parking.json。與[新北市路外公共停車場資訊](https://data.ntpc.gov.tw/datasets/b1464ef0-9c7c-4a6f-abf7-6bdf32847e68)比對同區同名（允許行政區前綴）且唯一、地址可用、座標合理的場站，其餘只列名稱。遇到格式變更、日期倒退或名單減少超過兩成，停止發布並保留上一版。
- 雙北開放資料依政府資料開放授權條款第 1 版使用。座標以 TWD97 TM2 121 轉換。使用 Leaflet 與國土測繪中心臺灣通用電子地圖灰階版 EMAP01。場址未必對應重機入口。Google 地圖僅外連，不下載評論。

## 建置
Node 22、curl、Python 3、poppler-utils（pdftotext），執行 python3 -B src/test_directory.py、npm ci --ignore-scripts，再執行 node src/build.cjs。僅改頁面可加 --offline。編輯 src/page.html，不要直接改產出的 HTML。
GitHub Actions 每週一臺灣時間 00:00（UTC 週日 16:00） 排程，需 main 允許 Actions 寫入。有異常請查 Actions。下載失敗、臺北日期倒退或筆數顯著下降會停止更新。來源沒有改版可能仍是較早資料。
正式頁會讀取 main 的 parking.json，失敗時使用內嵌版本。收藏保存在裝置。地標用預設清單，不提供完整地址轉座標。

## 定位規則
點選「找附近」、查地標或「查這一帶」會在瀏覽器以 Taiwan Atlas 2021.9.20 鄉鎮界進行點位比對。精度半徑逾 500 公尺、半徑加 60 公尺碰到區界或未命中時不推斷規則。區界已簡化，畫面不代表車格許可。瀏覽器需支援 DecompressionStream。雙北停車場資料排程獨立於人工維護的規則與區界。修改後執行 node src/build.cjs --offline 與 node src/test.cjs。

## 格種與補充來源
- 全臺路邊通則依道路交通安全規則第 112 條及標誌標線號誌設置規則第 190 條。地方公告優先。逐縣市速查見 src/rules.json，行政區例外另見 src/locate.cjs。
- [黃牌停車觀察](https://github.com/TaiwanOnline/yellow-plate-parking)與[北北桃整理](https://www.storm.mg/lifestyle/11169394)提供路外試辦線索。src/supplement.cjs 以新北開放資料 ID、名稱雙重配對，每週更新位置及聯絡方式。試辦狀態需查公告。民營候選場須有重型機車臨停費率，仍待確認紅黃牌能否入場及指定格種。不可用收費推定允許停放。
- motorbang/mb.svg 為頁首與頁籤圖示，motorbang/motorbang.png 為社群圖。

## 搜尋入口
src/guide.cjs 產生 /motorbang/、taipei/、new-taipei/ 與互動地圖的搜尋摘要。場站資料與每週建置同步，地方規則異動時同步更新指南、定位提示及地圖。根網域的 sitemap.xml 與 robots.txt 在 mathewmeng.github.io。變更網址時同步調整。

## 臺中與高雄
[臺中試辦公告](https://tcparking.taichung.gov.tw/ParkWeb/Announcement/Detail/113587)與[高雄市公告](https://smd.kcg.gov.tw/News_Content.aspx?n=1E972F3EDBD081FA&s=B77903A6F5FEC338&sms=8F868CAD9ED6B45C)人工核對日期 2026-12-17。臺中市政府[路外停車場與座標](https://data.gov.tw/dataset/84195)及高雄市政府[公有路外停車場一覽](https://data.gov.tw/dataset/46944)依政府資料開放授權條款第 1 版使用。每週以場號及地址或場名及區別核對，地址重複、資料不明者只列文字。變更政策需人工核對後同步更新 regional.py、rules.json、定位例外與測試。場址無法證明入口、辨識方式或現場營運狀況。

src/watch.py 獨立比對現有公告的相關文字、附件或 PDF 與 src/evidence.json 基準。失聯或差異使 policy 工作失敗，須檢閱原文後才更新摘要值。無法搜尋新公告或判斷法律效力。場站流程獨立運行，遇異常移位、消失或來源格式不合會停止提交。沿用 main 分支 Pages 自動部署。中、高兩市各自下載，若連線失敗則警告並沿用該市完整快照，不影響其他城市。

地圖支援 #near、#rules、#report、#lot=場站ID。首頁 #regional 包含尚未定位的試辦場。舊收藏鍵保留，沒有第二版收藏時嘗試讀取舊 ID。

臺北市 EntranceCoord 按 Xcod 緯度、Ycod 經度解析，去重並排除距場址逾 350 公尺的點。一般入口不代表大型重機可通行。payex 含明確大型重機字樣時附完整多車種費率，不據此判定停車許可。
