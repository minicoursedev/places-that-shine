# 新增及更新一般店家

1. 在根目錄開啟 [data/stores.json](../data/stores.json)。先用店名、地址及社群帳號搜尋是否已有紀錄，包括 draft 和 disabled。更新既有店家時只改原本物件。不同分店各用自己的 ID。
2. 新增時複製 [單店範本](templates/store.json) 為頂層 stores 陣列的一個元素。保留 copyright，元素間加逗號，最後一筆不加尾逗號。ID 使用不重複的小寫英文、數字與單一連字號，避開 report、categories、events 和曾使用的 ID。
3. 填入已確認的 name、addressCountry、address、category。沿用既有分類文字。確認後才移除 draft。若缺資料，保留 draft 並回報，勿編造門牌、營業時間或座標。其他欄位參考[資料字典](store-schema.md)。
4. 搬家時原地更新 address，逐項核對 addressCountry、addressRegion、addressLocality 和 latlng。新址座標無法確認時移除舊 latlng，無座標仍可從清單開啟。改名不改 ID。變更最後一家所屬分類可能使舊分類網址消失，先檢查影響並保留舊分類或另立相容頁。
5. 更新營業時間使用物件，例如 `"openingHours": {"status":"verified","text":"週二至週六 10:00–18:00","note":"週日、一休息"}`。簡介填 visitNote。照片與探店請看 [媒體](store-media.md)。
6. 在根目錄執行 `npm run validate && npm test`。執行 `npm run dev`，開啟終端顯示的站點。查店名、地址，在 /stores/ 和該分類找到店家。有座標者測試 /stores/#map/店家ID、/stores/#locate/店家ID。驗證 /stores/店家ID/ 與卡片的簡介、時間和照片一致。完成[建置驗收](store-release.md)。

若新增後只看到舊內容，先查 JSON 階層、重複 ID、draft、disabled、空白分類和開發服務是否重新載入。不要編輯 build/ 或新增 public/data/stores.json。
