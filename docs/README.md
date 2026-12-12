# 發光的店家維護入口

在專案根目錄操作，Node.js 24。先執行 `git status -sb`，確認所在工作分支及既有修改。第一次安裝或 lockfile 更新時執行 `npm ci`。維護資料只改下表列出的來源及授權媒體，保留其他人的修改。所有範例均為示意，請勿原封發布。

| 任務 | 操作說明 | 主要來源 |
| --- | --- | --- |
| 新增、更新、搬家、改分類 | [一般店家](stores.md) | data/stores.json |
| 暫停、歇業、隱藏、刪除、復原 | [狀態與移除](store-removal.md) | 主名冊與引用此 ID 的活動 |
| 照片、Threads 探店 | [媒體及紀錄](store-media.md) | 主名冊、public/media/library/ |
| 行程、地圖、集合、影片 | [活動](store-events.md) | public/data/store-events/、data/*-stores.json |
| 欄位及模組 | [資料字典](store-schema.md) | src/lib/、src/features/ |
| 測試、SEO、建置、部署、復原 | [交付流程](store-release.md) | scripts/、.github/workflows/pages.yml |

每次改完執行 `npm run validate && npm test && git diff --check`，三項都須結束碼 0。接著按交付流程檢查畫面和建置。回報修改的 ID、網址、檔案、驗證結果、尚缺證據及是否已部署。無法確認地址、系列、授權或相同店名是否同一店時保留舊值，列出待確認項目。

本次遷移結果與測試限制見 [1212 驗收紀錄](1212-verification.md)。
