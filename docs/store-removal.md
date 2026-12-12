# 暫停、歇業、下架與刪除

在根目錄以 ID 找到 data/stores.json 的原物件。先備存目前提交號及要保留的網址。用 `git grep -n -F '實際ID' -- data public/data src` 找引用，核對活動分組、共用店、行程、說明連結、特殊標記、遊戲、媒體與歷史文章。

| 需求 | 操作 | 公開結果 |
| --- | --- | --- |
| 暫停營業 | businessStatus 設為 paused，更新過期時間及預約資訊 | 保留網址與地圖，顯示暫停 |
| 恢復 | 改為 open，清除過期 businessStatusNote，核實時間及座標 | 保留原 ID |
| 永久歇業 | 改為 closed，移除已失效時間、預約連結，保留可公開的歷史紀錄 | 保留頁面、地圖和 sitemap |
| 新草稿 | draft 設為 true | 不產生公開店頁 |
| 停止收錄 | disabled 設為 true | 排除公開名冊、店頁、分享圖及 sitemap |
| 永久刪除 | 確認移除範圍後刪除整個物件 | 和停止收錄一樣，來源也移除 |

**下架與刪除可能造成 404。** 只要求歇業或要求保留網址時使用 closed。若要求既移除內容又保留網址，先建立合適的替代頁並測試，不可直接刪除。若要在地圖留下歇業說明，可填 businessStatusNote，會取代預設文字。

確認允許撤除網址後，同一變更清理失效的活動引用，重排站點並核對連線。只刪除無其他引用且確定應撤回的圖片。不要重新使用舊 ID。刪除記錄不會清除 Git 歷史、舊快取或他人存檔。

執行 `npm run validate && npm test && npm run build`。確認保留者能開啟原網址，撤除者不再出現在 build/data/stores.json、build/data/store-visits.json、build/sitemap.xml 與 build/stores/ 下，其他店家及活動可用。驗證失敗時依[復原流程](store-release.md)還原紀錄及引用，再重建。
