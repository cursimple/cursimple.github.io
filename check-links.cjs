const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const site = __dirname;
const failures = [];
let checked = 0;

function checkLink(file, reference, ids) {
  const ref = reference.replace(/&amp;/g, '&');
  if (!ref || /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(ref)) return;
  const [pathname, fragment] = ref.split(/[?#]/);
  if (!pathname) {
    if (ref.startsWith('#') && ids && !ids.has(fragment)) failures.push(`${path.relative(site, file)}: 缺少锚点 ${ref}`);
    checked++;
    return;
  }
  const target = path.resolve(path.dirname(file), decodeURIComponent(pathname));
  if (!target.startsWith(site + path.sep) || !fs.existsSync(target)) failures.push(`${path.relative(site, file)}: 本地链接不存在 ${ref}`);
  checked++;
}

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) { walk(file); continue; }
    if (!/\.(?:html|css|md)$/.test(file)) continue;
    const source = fs.readFileSync(file, 'utf8');
    if (file.endsWith('.html')) {
      const ids = new Set([...source.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
      for (const m of source.matchAll(/\b(?:src|href)="([^"]+)"/g)) checkLink(file, m[1], ids);
      for (const [, name] of source.matchAll(/\bdata-shot(?:-name)?="([a-z0-9-]+)"/g)) {
        for (const language of ['zh-CN', 'zh-TW', 'en']) {
          checkLink(file, `assets/shots/${language}/${name}.webp`, ids);
        }
      }
    } else if (file.endsWith('.md')) {
      for (const m of source.matchAll(/!?\[[^\]]*\]\(([^)\s]+)\)/g)) checkLink(file, m[1]);
      for (const m of source.matchAll(/<img\b[^>]*\bsrc="([^"]+)"/g)) checkLink(file, m[1]);
    } else {
      for (const m of source.matchAll(/url\(\s*['"]?([^)'"\s]+)['"]?\s*\)/g)) checkLink(file, m[1]);
    }
  }
}

walk(site);
for (const name of ['index.html', 'main.js', 'releases.js']) {
  if (fs.readFileSync(path.join(site, name), 'utf8').includes('/releases/latest')) failures.push(`${name}: 不应使用 /releases/latest`);
}
const html = fs.readFileSync(path.join(site, 'index.html'), 'utf8');
assert.ok(html.indexOf('src="releases.js"') < html.indexOf('src="main.js"'), '渠道模块须先于页面脚本加载');
const { BUNDLED_STABLE, selectStableReleases } = require('./releases.js');
const releases = selectStableReleases();
assert.equal(releases.length, BUNDLED_STABLE.length);
assert.ok(html.includes('最新正式版'));
assert.doesNotMatch(html, /cursimple-app\/releases["?#]/);
for (const [, kind, tag] of html.matchAll(/cursimple-app\/releases\/(download|tag)\/([^/"]+)/g)) {
  assert.ok(releases.some((release) => release.tag === tag), `未知的正式版 ${tag}`);
  if (kind === 'download') assert.equal(tag, releases[0].tag);
}
const publicCopy = [html, fs.readFileSync(path.join(site, 'i18n.js'), 'utf8')];
for (const { tag } of releases) {
  for (const suffix of ['', '.zh-TW', '.en']) {
    publicCopy.push(fs.readFileSync(path.join(site, `release-notes/${tag}${suffix}.md`), 'utf8'));
  }
}
for (const text of publicCopy) assert.doesNotMatch(text, /测试版|測試版|\bbetas?\b|preview builds?/i);
assert.equal(failures.length, 0, failures.join('\n'));
console.log(`静态链接校验通过：${checked} 个本地资源与锚点；下载回退固定 tag。`);
