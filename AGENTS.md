# 專案指引

1. 所有「文創之旅」皆屬於「台派兇派」系列。
2. 製作或更新文創之旅時，完善搜尋及社群分享 SEO，包括系列與行程標題、描述、canonical、OG／Twitter 中繼資料、對應分享圖片及 sitemap；發布後核對正式頁面、分享圖片和 sitemap。
3. 在 `public/data/stores.json` 新增探店紀錄（`visitRecords`）時，請將該筆首次收錄的時間寫入 `recordedAt`，使用 UTC 格式，例如 `2026-12-02T08:46:02Z`。修訂內文、補照片或補原文連結時，保留原收錄時間；建置時會從名冊產生依收錄時間排序的 /data/store-visits.json，供店家地圖顯示，無須另行維護。
4. 收錄 Threads 探店時，請在 `visitRecords[].url` 填入原貼文的永久連結。若收到 `/share/` 短連結，請先開啟並確認貼文，再填入永久連結，供讀者閱讀原文。
