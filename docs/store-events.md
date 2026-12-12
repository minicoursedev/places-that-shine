# 發光的店家活動維護

在專案根目錄操作，使用 Node.js 24。每次先讀 AGENTS.md。編輯活動時只改對應的 `public/data/store-events/<id>.json` 和必要的名冊、圖片。不要直接修改 build/。維護舊活動時保留檔名與 id，兩者決定既有連結能否繼續使用。

## 選擇範本

|預期體驗|type|detailMode|參考檔名|
|---|---|---|---|
|依道路座標連線，顯示一般卡片|route|standard|tainan-anping-day-trip.json|
|依站點順序連線，附走讀紀錄|route|itinerary|datong-winter-walk.json|
|自由探索，只提供搜尋，獲准定位後可自動定位|map|video|xian-zai-tainan.json|
|分組瀏覽，保留篩選器|collection|standard|taiwan-souvenirs.json|

1. 新增時選用小寫英數和連字號組成的唯一 id。搜尋既有檔名和 id，避免覆蓋。複製範本後清除範例專屬的日期、人物、網址、遊戲、標記與分享圖設定。
2. 填寫 id、name、type、detailMode、groups。每一組填 name 和 storeIds。店家 ID 從名冊核對，不要從店名推測。route 預設依群組順序連線，connectMarkers 可覆寫。mapRoute 至少兩點時優先，格式為緯度、經度。
3. detailMode 可獨立選擇。itinerary 依 itinerary 陣列的 storeId、description 和順序顯示走讀內容。舊欄位 itineraryFormat 保留給既有資料，切換模式請改 detailMode。video 只會為有 sourceEpisodes 的獨立名冊店家產生播放器。plainTitleStoreIds 可列出地圖詳情標題不連到一般店家頁的 ID。
4. 一般活動沿用 data/stores.json。獨立活動用 storeFeed 指向 /data/<名稱>-stores.json，在 data/ 放置同名檔案。要加入主名冊店家，需同時列入 sharedStoreIds 與對應群組的 storeIds。相同 ID 以獨立名冊優先。
5. showInTrips 未指定時，在有效期間預設列入文創之旅。tripHeading 只改清單抬頭。series 只填已確認系列。設定 startsAt 或 endsAt 時使用含時區的日期時間，過期活動依下方規則保留。
6. 填寫 seo.title、seo.description、shareImageAlt。依範本提供 src/assets/store-events/<id>.png 或設定 generatedShareImage、shareImageHeader 與 shareImageCaption。確認標題沒有重複系列名稱。

## 驗證

- 首次安裝或鎖定檔改動後執行 `npm ci`。執行 `node --test tests/*.test.mjs`，有失敗時先修正。測試無法代替逐筆檢查店家資料來源。
- 執行 `npm run dev`，在桌機和手機寬度檢查 /stores/events/<id>/、分組、搜尋、地圖、清單與店家詳情。檢查分享連結片段 #map/<店家ID>。影音活動另確認實際播放與原始連結。
- 執行 `npm run build`。確認 build/stores/events/<id>/index.html 的標題、描述、canonical、OG、Twitter 和 og.png。確認 build/sitemap.xml 含有效活動網址。活動設定或獨立名冊異動可使用增量建置。
- 純重構時，保留變更前後兩份建置目錄，執行 `node scripts/compare-store-seo.mjs <舊目錄> <新目錄>`。目錄各自需包含 stores/ 與 sitemap.xml。比對 HTML 路徑、店家 sitemap 項目、標頭、H1、JSON-LD 和靜態連結。請在相同活動有效期間比對，並確認頁數與預期相符。新增活動或刻意調整內容時應逐項審查差異。此工具不驗證圖片內容或瀏覽器執行結果。
- 未獲部署授權時不要推送 production。正式上線後核對公開活動頁、分享圖及 sitemap。

## 複製範本

依任務只選一個 [行程](templates/route.json)、[集合](templates/collection.json) 或 [影音地圖](templates/map.json)。影音地圖另複製[影片名冊](templates/video-stores.json)到 data/。取代所有 example 值、範例文案和示意 ID，確認店家存在。影片來源使用 https://www.youtube.com/watch?v= 加上 11 碼影片 ID。sourceEpisodeLabels 的鍵須與影片 ID 相同。編輯影片時用 ID 查重，同店多集共用一筆店家記錄。未確認地址只填 sourceAddress.text。驗證店家與影片索引、播放器、集數及原片連結。

活動到期時保留活動頁與原網址，頁面標示已結束，從目前行程選單移除。已發布的歷史活動仍列在 sitemap。建置以當下時間判定 startsAt，跨時間點需要重新建置才能更新靜態內容。
