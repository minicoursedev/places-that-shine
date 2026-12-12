# 店家照片與探店

1. 在 data/stores.json 搜尋店家 ID。確認公開授權，照片去除不必要的定位與個資。放到 `public/media/library/店家ID/`，檔名用英文數字、連字號或底線。支援 webp、avif、jpg、jpeg、gif、png。用新檔名避免舊快取。
2. 以下是合併到店家物件的欄位示例。使用真實路徑和有意義的 alt。照片加入 productImages，原圖順序即相簿順序。頭像另用 shopPhoto。

```json
{
  "shopPhoto": {"status":"verified","url":"/media/library/example-bookstore/logo.webp"},
  "productImages": [
    {"url":"/media/library/example-bookstore/shelf.webp","alt":"門口的本月選書架","caption":"本月選書"}
  ]
}
```

3. 探店請把[探店範本](templates/visit.json)加入原店 visitRecords 陣列。每筆 excerpt 必填。首次收錄時間 recordedAt 使用 UTC，例如以 `node -p "new Date().toISOString()"` 取得當下時間。修正文案、補照片或連結時保留原 recordedAt 及陣列順序，舊連結 #store-record-序號 從 1 起算，新增請附加在尾端。
4. Threads 先確認原貼文，使用 HTTPS 永久網址。短連結 /share/ 不可直接存入。無法核實時省略 url，回報待補。author、source 選填。單張 photo 與多張 photos 的元素格式同上方照片，photoFirst 控制單張顯示順序。
5. 執行 `npm run validate && npm test && npm run build`，確認 build/data/store-visits.json 自動產生，最近探店依首次收錄時間排序。測試店頁與地圖卡片的相簿、左右滑動、全螢幕、關閉、原文連結。找不到圖片時檢查大小寫、public 前綴、檔名與實體檔，勿以外站圖片取代。
