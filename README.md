# 摩托幫｜重機停車地圖
開啟 motorbang/motorparkingv3.html。底圖、Google 地圖與官方連結需要網路。商家示範只含虛構據點。

## 資料與維護
- [臺北市停管處](https://data.taipei/dataset/detail?id=d5c0656b-5250-4179-a491-c94daa56ef2c) 僅收錄 totallargemotor 大於 0 的場站。日期取自 UPDATETIME，非當下空位。
- 每次從[新北市交通局網站導覽](https://www.traffic.ntpc.gov.tw/home.jsp?id=4d3574c6b0b14630)找出日期最新的重機格位統計 PDF，解析各場並核對表尾場數和格數。汽車格優先保留原文，另計。日期、連結、名單一併寫入 parking.json。與[新北市路外公共停車場資訊](https://data.ntpc.gov.tw/datasets/b1464ef0-9c7c-4a6f-abf7-6bdf32847e68)比對同區同名且唯一、地址可用、座標合理的場站，其餘只列名稱。遇到格式變更、日期倒退或名單減少超過兩成，停止發布並保留上一版。
- 雙北開放資料依政府資料開放授權條款第 1 版使用。座標以 TWD97 TM2 121 轉換。使用 Leaflet 與 OpenStreetMap。場址未必對應重機入口。Google 地圖僅外連，不下載評論。

## 建置
Node 22、curl、Python 3、poppler-utils（pdftotext），執行 python3 -B src/test_directory.py、npm ci --ignore-scripts，再執行 node src/build.cjs。僅改頁面可加 --offline。編輯 src/page.html，不要直接改產出的 HTML。
GitHub Actions 每日臺灣時間 05:23 排程，需 main 允許 Actions 寫入。有異常請查 Actions。下載失敗、臺北日期倒退或筆數顯著下降會停止更新。來源沒有改版可能仍是較早資料。
正式頁會讀取 main 的 parking.json，失敗時使用內嵌版本。收藏保存在裝置。地標用預設清單，不提供完整地址轉座標。

## 定位規則
點選「找附近」、查地標或「查這一帶」會在瀏覽器以 Taiwan Atlas 2021.9.20 鄉鎮界進行點位比對。精度半徑逾 500 公尺、半徑加 60 公尺碰到區界或未命中時不推斷規則。區界已簡化，畫面不代表車格許可。瀏覽器需支援 DecompressionStream。雙北停車場資料排程獨立於人工維護的規則與區界。修改後執行 node src/build.cjs --offline 與 node src/test.cjs。
