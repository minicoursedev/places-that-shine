# 店家資料字典與架構

一般名冊 data/stores.json、獨立名冊 data/*-stores.json 的根物件都有 stores 陣列。以 [readStores](../src/lib/oshen-store-data.ts) 解析。正式版舊紀錄缺國碼時沿用 TW，新店明確填寫。非公開管理欄位只留在來源，Git 倉庫仍有可能公開，勿加入密碼或私人備註。

| 欄位 | 格式、用途與缺省行為 |
| --- | --- |
| id、name | 必填字串。ID 同一名冊內唯一，發布後固定 |
| category、address | 一般公開店必填字串。獨立名冊允許省略，地址待核實者可填 sourceAddress.text |
| addressCountry、addressRegion、addressLocality | 兩位大寫國碼、選填行政區與地方名稱。原始地址保持原文。JP 可填 愛知県、名古屋市。台灣地區缺值時沿用既有解析 |
| latlng | 選填物件，lat 數值 −90 至 90，lng −180 至 180。無資料就省略 |
| serviceType、verification、mapMarker | 服務站子類別、確認旗標、標記圖設定。未確認不要改既有值。自訂標記依現有 image、width、height、portraitScale 設定 |
| draft、disabled | 布林，預設皆為 false。任一 true 就不公開 |
| businessStatus、businessStatusNote | open、paused、closed、unverified。選填狀態說明優先，既有未填者維持原顯示 |
| openingHours | status 為 verified、reference、appointment 搭配 text，note 選填。舊 unknown、unverified 保留但不顯示 |
| visitNote、visitUrl、booking | 介紹文字、探店 HTTPS 網址、預約物件 label 和 url |
| social、contact | social 允許 instagram、facebook、threads、website 的 HTTPS 連結。contact.email 或 contact.line，LINE 限 lin.ee 或 line.me 及其子網域 |
| shopPhoto、productImages、visitRecords | [照片及探店](store-media.md) |
| sourceEpisodes、sourceEpisodeLabels | 獨立名冊使用的 YouTube watch 永久連結陣列和影片 ID 對標籤的物件 |
| 來源欄位 | addressSource、coordinateNote、verificationNote 等既有欄位原樣保留，勿用於公開卡片 |

## 資料流

- [公開欄位](../src/lib/store-public.mjs)將一般名冊投影成 /data/stores.json 精簡索引。舊網址維持可用，欄位集合已改變。外部若依賴原始完整 JSON，發布前需通知對方遷移。
- [店頁](../src/pages/stores/%5Bid%5D/index.astro)輸出可直接閱讀的 HTML 和經篩選的 data-store-details。地圖只讀取該頁資料區，按可見範圍載入。獨立名冊無詳情頁，沿用原網址並提供公開欄位及影片。
- [活動設定](../src/lib/store-events.js)供建置讀取。[活動規則](../src/lib/store-event-rules.mjs)處理名冊合併、模式與預設值。瀏覽器只讀頁面內當次需要的設定。
- src/features/stores.js 協調介面。store-search、store-location、store-map、store-pin、store-sheet、store-cards、store-profile 分別處理搜尋、定位、地圖、標記、面板、卡片與讀取。src/styles/stores.css 依原順序匯入四組 CSS。
