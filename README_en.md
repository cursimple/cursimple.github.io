# CurSimple website

[简体中文](README.md) · [繁體中文](README_zh-TW.md) · [English](README_en.md)

This repository contains the static [CurSimple website](https://cursimple.github.io/?lang=en). GitHub Actions verifies and deploys `main` to GitHub Pages. The Netlify workflow previews the `pre` branch using `NETLIFY_AUTH_TOKEN` and `NETLIFY_SITE_ID`. Site copy, navigation, and images can be updated independently of Android builds.

The current stable release is [v1.0.2](release-notes/v1.0.2.en.md). The notes show how to spot missing classes and open your weekly timetable from a conversation.

<img src="assets/shots/v1.0.2/en/ai-compare.webp" alt="The timetable comparison screen in CurSimple AI Import" width="225">

## Maintaining content

- `index.html` contains the markup and default Simplified Chinese copy. Keep `zh-CN`, `zh-TW`, and `en` in `i18n.js` in sync, including translation keys and placeholders. Use `data-i18n` for text, `data-i18n-alt` for image descriptions, and `data-i18n-aria-label` for accessible labels.
- Place Android screenshots in `assets/shots/<locale>/<name>.webp`. Capture the same screen in each locale with localized sample data. Use `data-shot-name` to bind images and `data-shot` on timetable preview buttons. The page labels development-build screenshots and features.
- Keep `v<version>.md`, `v<version>.zh-TW.md`, and `v<version>.en.md` together under `release-notes/`. Image paths resolve relative to each Markdown file. Missing local notes fall back to the tagged notes in the app repository. If a translation is missing, the page identifies the original-language fallback.
- Downloads and version history show only stable releases. Add each stable tag and version code to `BUNDLED_STABLE` in `releases.js`. The build script `scripts/stage-site.cjs` uses this list to package the release notes in all three languages. Visitors can choose a China mirror or direct GitHub downloads.
- School plugins and extensions maintain their catalog entries, compatibility information, and releases in their own repositories.

## Local checks

```sh
node --check i18n.js
node --check releases.js
node --check main.js
node --test tests/*.test.cjs
node check-links.cjs
python3 -m http.server 8892 --bind 127.0.0.1
```

Visit `/?lang=zh-CN`, `/?lang=zh-TW`, and `/?lang=en`. Check mobile navigation, language switching, screenshot loading, release-note paging, and APK links. First visits default to Simplified Chinese, the browser remembers manual choices, and a `?lang=` link takes precedence.
