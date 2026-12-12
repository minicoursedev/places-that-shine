# 驗證、建置、部署與復原

在根目錄使用 Node.js 24。先執行 `git status -sb`，操作前記下 `git rev-parse HEAD` 與 `git ls-remote origin refs/heads/production` 的結果。保留本機未提交的變更。

## 本機檢查

```sh
npm ci
npm run validate
npm test
npm run build
npm run validate:output
git diff --check
```

每步應成功。validate 會列出原始及公開筆數，核對是否符合本次增減。檢查工作區新增檔案，切勿提交 build/、.astro/ 或 node_modules/。開發時可用 `npm run dev`，建置後可使用 `npm run preview`，埠號依終端輸出。若缺 maplibre 或 canvas，先核對 Node 版本及 npm ci 結果。Astro 移動資源需要同一檔案系統，遇到 EXDEV 使用預設 build/。

選用的瀏覽器測試在已安裝 Python Playwright 與 Chromium 的環境執行 `python tests/store-browser.py`。外站連線被隔離，權限與座標使用測試值。另在有網路的真機測試地圖底圖、定位拒絕與同意、分享、手機滑動、影片播放與外部連結。變更或下架測試中的店家前先更新測試資料。

## SEO 驗收

保留上一版完整建置在另一個目錄，執行 `node scripts/compare-store-seo.mjs /path/to/previous build`。這是嚴格一致性檢查，新增頁面、改名、補行政區、改活動連結等預期差異也會使它失敗。應逐項檢視差異。核對 sitemap.xml、robots.txt、canonical 的正式網域及尾斜線，抽查手機與桌機的標題、簡介、JSON-LD、分享圖片可讀性。測試舊分享連結及活動到期狀態。確認 build/data/stores.json 只含公開索引，禁止複製原始 data/ 進 build/。

## 增量與完整建置

GitHub Actions 從上次成功且環境相容的 production 建置下載完整網站，保留期限設定為七天，受儲存政策影響。只有主名冊、獨立名冊、活動 JSON、活動海報與符合路徑規則的店家圖片等變更可增量更新。共用版型、程式、工作流程或無法確認基準時完整建置。最終均上傳完整 build/。

若要本機重現，使用乾淨且已提交所有變更的工作區。準備同一執行環境下乾淨的祖先版本完整輸出，目錄須獨立於 build/。將以下值換成實際路徑和完整提交號。

```sh
export STORE_BUILD_BASE_DIR=/path/to/previous
export STORE_BUILD_BASE_SHA=填入基準版本的40碼提交號
node scripts/build-store-site.mjs --eligible "$STORE_BUILD_BASE_SHA"
npm run build:incremental
unset STORE_BUILD_BASE_DIR STORE_BUILD_BASE_SHA
```

確認日誌包含 Incremental、重建及移除筆數。看到 Building the full site 時查上一行原因，常見為舊版本不相容、環境不同或變動超過支援範圍。驗證增量結果時把本次 build/ 移至新建的暫存目錄，再執行 `npm run build`，以 `diff -qr 暫存目錄/build build` 檢查兩份完整輸出。無差異才通過。不可將測試名冊發布。

## 發布與復原

1. 明確獲准後才將審核通過的提交合入 production。檢查與目前 production 的差異及是否有未涵蓋的線上新提交。不要強制推送。
2. 在 GitHub Actions 查看 Deploy production to GitHub Pages 的 build 與 deploy。若建置失敗，先修正來源或回退變更。勿手動上傳局部輸出。
3. 發布後檢查 https://minicourse.dev/stores/ 、受影響店家、活動、分享圖片、公開索引與 https://minicourse.dev/sitemap.xml 。在 Search Console 檢查索引與搜尋表現。
4. 需要復原時，在修正分支以 `git revert 提交號` 反向套用單一普通提交。多筆提交由新到舊處理，合併提交先核對主線父提交。保留之後的他人修改，遇衝突停下核對。重新驗證資料、執行完整建置及網址比對，經授權再走同一發布流程。
