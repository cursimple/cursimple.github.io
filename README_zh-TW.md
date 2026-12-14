# 課簡官網

[简体中文](README.md) · [繁體中文](README_zh-TW.md) · [English](README_en.md)

這是 [課簡官網](https://cursimple.github.io/?lang=zh-TW) 的靜態網站。`main` 分支通過 GitHub Actions 檢查後部署到 GitHub Pages。`pre` 分支可透過 Netlify 預覽，相關工作流程使用 `NETLIFY_AUTH_TOKEN` 與 `NETLIFY_SITE_ID`。路由、文案與圖片可獨立於 Android 建置更新。

目前正式版是 [v1.0.2](release-notes/v1.0.2.zh-TW.md)。公告示範 AI 匯入如何核對漏課，以及如何從對話開啟本週課表。

<img src="assets/shots/v1.0.2/zh-TW/ai-compare.webp" alt="課簡 AI 匯入的課表核對畫面" width="225">

## 內容維護

- `index.html` 保存頁面結構與預設簡體中文文字。同步更新 `i18n.js` 中的 `zh-CN`、`zh-TW` 和 `en`，維持翻譯鍵與預留字串一致。文字、圖片替代文字及螢幕閱讀器標籤分別透過 `data-i18n`、`data-i18n-alt` 和 `data-i18n-aria-label` 綁定。
- Android 實拍截圖放在 `assets/shots/<語言>/<名稱>.webp`。三種語言分別拍攝相同介面，使用對應語言的示例資料。頁面透過 `data-shot-name` 綁定圖片，課表預覽按鈕透過 `data-shot` 選擇介面。開發版截圖與功能均在頁面標示。
- `release-notes/` 每個版本同步維護 `v<版本>.md`、`v<版本>.zh-TW.md` 和 `v<版本>.en.md`。各張圖片以所在 Markdown 檔案的位置解析。缺少本機檔案時會嘗試讀取應用程式儲存庫對應標籤下的公告。缺少翻譯時會提示正在顯示原文。
- 下載區和歷史版本只顯示正式版。發佈新版時，把標籤和版本碼加入 `releases.js` 的 `BUNDLED_STABLE`，`scripts/stage-site.cjs` 會依這份清單打包三種語言的公告。下載支援中國大陸加速和 GitHub 直連。
- 學校外掛和擴充元件各自維護收錄清單、相容性與版本。

## 本機驗證

```sh
node --check i18n.js
node --check releases.js
node --check main.js
node --test tests/*.test.cjs
node check-links.cjs
python3 -m http.server 8892 --bind 127.0.0.1
```

在本機開啟 `/?lang=zh-CN`、`/?lang=zh-TW` 和 `/?lang=en`，檢查手機選單、語言切換、截圖、公告翻頁與安裝檔連結。首次造訪預設使用簡體中文，手動選擇會保留，連結內的 `?lang=` 優先。
