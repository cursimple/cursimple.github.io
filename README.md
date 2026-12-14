# 课简官网

[简体中文](README.md) · [繁體中文](README_zh-TW.md) · [English](README_en.md)

这是 [课简官网](https://cursimple.github.io/?lang=zh-CN) 的静态站点。`main` 分支经 GitHub Actions 校验并部署到 GitHub Pages。`pre` 分支可通过 Netlify 预览，相关工作流读取 `NETLIFY_AUTH_TOKEN` 与 `NETLIFY_SITE_ID`。路由、文案和图片更新可独立于 Android 构建进行。

当前正式版为 [v1.0.2](release-notes/v1.0.2.md)。公告展示 AI 导入核对漏课，以及在对话中打开本周课表。

<img src="assets/shots/v1.0.2/zh-CN/ai-compare.webp" alt="课简 AI 导入的课表核对界面" width="225">

## 内容维护

- `index.html` 保存页面结构及简体中文默认文案。同步修改 `i18n.js` 中的 `zh-CN`、`zh-TW` 和 `en`，让翻译键与占位符保持一致。文字、图片替代文字和读屏标签分别用 `data-i18n`、`data-i18n-alt` 和 `data-i18n-aria-label`。
- Android 实拍图放在 `assets/shots/<语言>/<名称>.webp`。三种语言分别拍摄同一界面，使用对应语言的示例数据。页面通过 `data-shot-name` 绑定图片，课表预览按钮通过 `data-shot` 选择界面。开发版截图和功能在页面上有说明。
- `release-notes/` 每个版本同步维护 `v<版本>.md`、`v<版本>.zh-TW.md` 和 `v<版本>.en.md`。配图相对于各自的 Markdown 解析。缺少本地文件时尝试读取应用仓库对应标签下的公告。翻译缺失时页面会提示正在显示原文。
- 下载区和历史版本只展示正式版。发布新版时，把标签和版本码加入 `releases.js` 的 `BUNDLED_STABLE`，`scripts/stage-site.cjs` 会按这份清单打包三种语言的公告。下载支持国内加速和 GitHub 直连。
- 学校插件和扩展组件的收录、兼容性与版本由各自仓库维护。

## 本地验证

```sh
node --check i18n.js
node --check releases.js
node --check main.js
node --test tests/*.test.cjs
node check-links.cjs
python3 -m http.server 8892 --bind 127.0.0.1
```

本地打开 `/?lang=zh-CN`、`/?lang=zh-TW` 和 `/?lang=en`。检查手机导航、语言切换、配图、公告翻页和安装包链接。首次访问默认简体中文，手动选择会保留，链接中的 `?lang=` 优先。
