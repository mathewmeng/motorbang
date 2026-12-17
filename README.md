# 摩托幫｜重機停車地圖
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
- 全臺路邊通則依道路交通安全規則第 112 條及標誌標線號誌設置規則第 190 條。地方公告優先。逐縣市速查見 src/page.html，定位提示見 src/locate.cjs。同步維護這兩處。
- [黃牌停車觀察](https://github.com/TaiwanOnline/yellow-plate-parking)與[北北桃整理](https://www.storm.mg/lifestyle/11169394)提供路外試辦線索。src/supplement.cjs 以新北開放資料 ID、名稱雙重配對，每週更新位置及聯絡方式。試辦狀態需查公告。民營候選場須有重型機車臨停費率，仍待確認紅黃牌能否入場及指定格種。不可用收費推定允許停放。
- motorbang/mb.svg 為頁首與頁籤圖示，motorbang/motorbang.png 為社群圖。

## 搜尋入口
src/guide.cjs 產生 /motorbang/、taipei/、new-taipei/ 與互動地圖的搜尋摘要。場站資料與每週建置同步，地方規則異動時同步更新指南、定位提示及地圖。根網域的 sitemap.xml 與 robots.txt 在 mathewmeng.github.io。變更網址時同步調整。
