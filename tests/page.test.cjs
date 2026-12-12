const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const SiteReleases = require('../releases.js');

// Minimal DOM fixture tests data assembly; browser checks cover layout.
function element(dataset = {}) {
  const classes = new Set();
  const attributes = new Map();
  const handlers = new Map();
  return {
    dataset, hidden: true, children: [], clientWidth: 400, scrollLeft: 0,
    classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c), contains: (c) => classes.has(c), toggle(c, on) { if (on) classes.add(c); else classes.delete(c); } },
    addEventListener(name, callback) { handlers.set(name, callback); },
    emit(name, event = {}) { handlers.get(name)?.(event); },
    setAttribute(k, v) { attributes.set(k, v); }, getAttribute(k) { return attributes.get(k); },
    removeAttribute(key) { attributes.delete(key); delete this[key]; }, focus() {},
    scrollTo(options) { this.lastScroll = options; if (options.behavior === 'instant') this.scrollLeft = options.left; },
    contains() { return false; },
    querySelector() { return element(); },
  };
}

async function runPage({ stable, api, order = ['stable', 'api'], language = 'zh-CN', notesFetch, mirrorFetch, saved = {}, timers = { setTimeout, clearTimeout } }) {
  const singles = new Map();
  const get = (selector) => {
    if (!singles.has(selector)) singles.set(selector, element());
    return singles.get(selector);
  };
  const lists = {
    '[data-ver]': [element()], '[data-channel-label]': [element()],
    '[data-release-link]': [element()], '[data-dl-meta]': [element(), element()],
    '[data-dl]': ['arm64-v8a', 'universal', 'armeabi-v7a', 'x86_64', 'x86'].map((dl) => element({ dl })),
    '[data-size]': [element({ size: 'arm64-v8a' })],
    '.route button': [element({ route: 'mirror' }), element({ route: 'github' })],
  };
  const pending = new Map();
  const requests = [];
  const handlers = new Map();
  const document = {
    baseURI: 'http://localhost/', documentElement: element(), body: element(),
    querySelector: get, querySelectorAll: (s) => lists[s] || [],
    addEventListener(name, callback) { handlers.set(name, callback); },
    dispatchEvent(event) { handlers.get(event.type)?.(event); },
  };
  const mockFetch = (url) => {
    requests.push(url);
    if (notesFetch && /release-notes\//.test(url)) return notesFetch(url);
    if (mirrorFetch && /\/update\.json$/.test(url)) return mirrorFetch(url);
    if (/^release-notes\/v1\.0\.[01](?:\.en|\.zh-TW)?\.md$/.test(url)) return Promise.resolve({ ok: true, text: async () => fs.readFileSync(path.join(__dirname, '..', url), 'utf8') });
    const key = url.includes('stable.json') ? 'stable' : url.startsWith('https://api.github.com/') ? 'api' : null;
    if (!key) return Promise.reject(new Error('offline'));
    return new Promise((resolve, reject) => pending.set(key, () => {
      const data = { stable, api }[key];
      if (data === undefined) reject(new Error('offline'));
      else resolve({ ok: true, json: async () => data });
    }));
  };
  const location = { href: `http://localhost/?lang=${language}#changelog`, hash: '#changelog' };
  const context = vm.createContext({
    SiteReleases, document, window: {}, navigator: { userAgent: 'Node', languages: ['zh-CN'] },
    localStorage: { getItem: (k) => saved[k] ?? null, setItem: (k, v) => { saved[k] = String(v); } },
    location, history: { replaceState(state, _, url) { location.href = String(url); } }, scrollY: 0, addEventListener() {},
    fetch: mockFetch, AbortController, ...timers, URL, CustomEvent: class { constructor(type, init) { this.type = type; Object.assign(this, init); } },
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../i18n.js'), 'utf8'), context);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../main.js'), 'utf8'), context);
  for (const key of order) {
    pending.get(key)();
    await new Promise(setImmediate);
  }
  await new Promise(setImmediate);
  return { get, lists, requests, i18n: context.SiteI18n, document, saved, window: context.window };
}

test('真实页面脚本在 feed/API 断网时仍默认下载内置正式版并加载本地公告图', async () => {
  const page = await runPage({});
  assert.equal(page.lists['[data-ver]'][0].textContent, 'v1.0.1');
  assert.equal(page.lists['[data-channel-label]'][0].textContent, '最新正式版');
  assert.match(page.get('#historyLinks').innerHTML, /\/tag\/v1\.0\.0"/);
  assert.ok(!page.requests.some((url) => url.includes('beta.json')));
  assert.equal(page.get('[data-date]').textContent, '');
  for (const link of page.lists['[data-dl]']) assert.ok(link.href.includes('/releases/download/v1.0.1/'));
  const slides = page.get('#clSlides').innerHTML;
  assert.ok(slides.includes('备忘录提醒与双向确认'));
  assert.equal((slides.match(/\/assets\/shots\/v1\.0\.1\/zh-CN\/[^" ]+\.webp/g) || []).length, 7);
  assert.ok(!page.requests.some((url) => url.includes('/releases/latest')));
});

test('API 与 feed 不同到达顺序都不混用 0.7.4 的日期、包大小和公告', async () => {
  for (const order of [['api', 'stable'], ['stable', 'api']]) {
    const page = await runPage({
      stable: { tagName: 'v0.7.4', versionCode: 30, prerelease: false },
      api: [{ tag_name: 'v0.7.4', prerelease: false, published_at: '2026-09-01T00:00:00Z', body: '这是旧公告', assets: [{ name: 'CurSimple-arm64-v8a.apk', size: 1000000, browser_download_url: 'old.apk' }] }],
      order,
    });
    assert.equal(page.lists['[data-ver]'][0].textContent, 'v1.0.1');
    assert.equal(page.lists['[data-channel-label]'][0].textContent, '最新正式版');
    assert.equal(page.get('[data-date]').textContent, '');
    assert.equal(page.lists['[data-size]'][0].textContent, '大小待获取');
    assert.ok(!page.get('#clSlides').innerHTML.includes('这是旧公告'));
    for (const link of page.lists['[data-dl]']) assert.ok(link.href.includes('/releases/download/v1.0.1/'));
  }
});

test('新测试版不会显示在下载、更新公告或历史版本中', async () => {
  const page = await runPage({
    stable: { tagName: 'v1.0.1', prerelease: false },
    api: [
      { tag_name: 'v2.0.0', prerelease: true, body: '未发布内容' },
      { tag_name: 'v2.0.0-pre.1', prerelease: false },
      { tag_name: 'v1.1.0', prerelease: false, body: '# 正式版\n\n新功能' },
    ],
  });
  for (const language of ['zh-CN', 'en', 'zh-TW']) {
    page.i18n.setLanguage(language);
    await new Promise(setImmediate);
    assert.equal(page.lists['[data-ver]'][0].textContent, 'v1.1.0');
    assert.match(page.get('#historyLinks').innerHTML, /\/tag\/v1\.0\.1".*\/tag\/v1\.0\.0"/);
    assert.doesNotMatch(page.get('#historyLinks').innerHTML, /v2\.0\.0/);
    assert.doesNotMatch(page.get('#clSlides').innerHTML, /未发布内容/);
    for (const link of page.lists['[data-dl]']) assert.match(link.href, /\/download\/v1\.1\.0\//);
  }
  assert.ok(!page.requests.some((url) => /beta\.json|v2\.0\.0/.test(url)));
});

test('正式版撤回会清空下载和公告，切换语言与线路也不会恢复旧链接', async () => {
  for (const order of [['api', 'stable'], ['stable', 'api']]) {
    const page = await runPage({
      stable: { noRelease: true },
      api: [{ tag_name: 'v1.0.1', prerelease: false }, { tag_name: 'v2.0.0', prerelease: true }],
      order,
    });
    assert.ok(page.document.body.classList.contains('no-stable'));
    assert.equal(page.lists['[data-channel-label]'][0].textContent, '暂无正式版');
    assert.equal(page.get('#releaseHistory').hidden, true);
    assert.equal(page.get('#historyLinks').innerHTML, '');
    page.i18n.setLanguage('en');
    for (const button of page.lists['.route button']) button.emit('click');
    assert.equal(page.lists['[data-ver]'][0].textContent, '');
    assert.match(page.get('#clSlides').innerHTML, /No stable release yet/);
    for (const link of [...page.lists['[data-dl]'], ...page.lists['[data-release-link]']]) assert.equal(link.href, undefined);
  }
});

test('英文和繁体公告离线仍能加载，日期与下载文案使用所选语言', async () => {
  for (const language of ['en', 'zh-TW']) {
    const page = await runPage({
      language,
      api: [{ tag_name: 'v1.0.1', prerelease: false, published_at: '2026-11-01T12:00:00Z', assets: [] }],
    });
    assert.equal(page.document.documentElement.lang, language);
    assert.equal(page.lists['[data-channel-label]'][0].textContent, language === 'en' ? 'Latest stable' : '最新正式版');
    assert.ok(page.get('[data-date]').textContent.includes(language === 'en' ? 'November' : '11月'));
    const slides = page.get('#clSlides').innerHTML;
    assert.ok(slides.includes(language === 'en' ? 'Note reminders and completion confirmation' : '備忘錄提醒與雙向確認'));
    const pictures = [...slides.matchAll(/\/assets\/shots\/v1\.0\.1\/([^/]+)\/[^" ]+\.webp/g)];
    assert.deepEqual(pictures.map((picture) => picture[1]), Array(7).fill(language));
    assert.equal(page.lists['[data-size]'][0].textContent, language === 'en' ? 'Size unavailable' : '大小待取得');
  }
});

test('快速切换语言时，迟到的英文公告不会覆盖繁体公告', async () => {
  let resolveEnglish;
  const page = await runPage({ notesFetch: (url) => {
    if (url === 'release-notes/v1.0.1.en.md') return new Promise((resolve) => { resolveEnglish = resolve; });
    return Promise.resolve({ ok: true, text: async () => fs.readFileSync(path.join(__dirname, '..', url), 'utf8') });
  } });
  page.i18n.setLanguage('en');
  assert.ok(page.get('#clSlides').innerHTML.includes('Loading release notes'));
  page.i18n.setLanguage('zh-TW');
  await new Promise(setImmediate);
  const traditional = page.get('#clSlides').innerHTML;
  assert.ok(traditional.includes('備忘錄提醒與雙向確認'));
  resolveEnglish({ ok: true, text: async () => '# Beta\n\nLate English text' });
  await new Promise(setImmediate);
  assert.equal(page.get('#clSlides').innerHTML, traditional);
});

test('公告缺少翻译时显示原文提示，语言切回中文后提示消失', async () => {
  const page = await runPage({ language: 'en', notesFetch: (url) => {
    if (url === 'release-notes/v1.0.1.md') return Promise.resolve({ ok: true, text: async () => fs.readFileSync(path.join(__dirname, '../release-notes/v1.0.1.md'), 'utf8') });
    return Promise.reject(new Error('missing translation'));
  } });
  assert.ok(page.get('#clSlides').innerHTML.includes('The original text is shown below.'));
  page.i18n.setLanguage('zh-CN');
  await new Promise(setImmediate);
  assert.ok(!page.get('#clSlides').innerHTML.includes('The original text is shown below.'));
});

test('公告连续点击三次，每次立即翻一页并同步底部指示，反向点击和边界也正确', async () => {
  const page = await runPage({});
  const slides = page.get('#clSlides');
  const dots = page.get('#clDots');
  slides.children = Array.from({ length: 5 }, () => element());
  dots.children = Array.from({ length: 5 }, () => element());
  const activeDot = () => dots.children.findIndex((dot) => dot.classList.contains('on'));
  for (let i = 1; i <= 3; i++) {
    page.get('#clNext').emit('click');
    assert.equal(slides.scrollLeft, i * slides.clientWidth, `第 ${i} 次点击已完成翻页`);
    assert.equal(activeDot(), i, `第 ${i} 次点击的底部指示立即同步`);
    slides.emit('scroll');
  }
  page.get('#clPrev').emit('click');
  assert.equal(slides.scrollLeft, 2 * slides.clientWidth);
  assert.equal(activeDot(), 2);
  for (let i = 0; i < 3; i++) page.get('#clPrev').emit('click');
  assert.equal(slides.scrollLeft, 0);
  assert.equal(activeDot(), 0);
  assert.equal(page.get('#clPrev').disabled, true);
});

test('手势滚动到下一页的过程中，底部指示立即同步，无需等待停止滚动', async () => {
  const page = await runPage({});
  const slides = page.get('#clSlides');
  const dots = page.get('#clDots');
  slides.children = Array.from({ length: 5 }, () => element());
  dots.children = Array.from({ length: 5 }, () => element());
  slides.scrollLeft = 1.6 * slides.clientWidth;
  slides.emit('scroll');
  assert.equal(dots.children.findIndex((dot) => dot.classList.contains('on')), 2);
  page.get('#clNext').emit('click');
  assert.equal(slides.scrollLeft, 3 * slides.clientWidth);
  assert.equal(dots.children.findIndex((dot) => dot.classList.contains('on')), 3);
});

const APK = 'https://github.com/cursimple/cursimple-app/releases/download/v1.0.1/CurSimple-arm64-v8a.apk';

test('不分地区默认走国内加速直链，旧版保存的 GitHub 线路不再沿用', async () => {
  for (const saved of [{}, { 'dl-route': 'github' }]) {
    const page = await runPage({ saved });
    const arm = page.lists['[data-dl]'][0];
    assert.match(arm.href, /^https:\/\/[^/]+\/https:\/\/github\.com\//);
    assert.ok(arm.href.endsWith(APK));
    assert.ok(!arm.href.startsWith('https://github.com/'));
  }
});

test('测速只接受当前版本，限流或返回旧版本的镜像不会被选中', async () => {
  const page = await runPage({ mirrorFetch: (url) => {
    if (url.startsWith('https://gh-proxy.com/')) return Promise.resolve({ ok: false, status: 429, json: async () => ({}) });
    if (url.startsWith('https://gh-proxy.org/')) return Promise.resolve({ ok: true, json: async () => ({ tagName: 'v0.8.2' }) });
    if (url.startsWith('https://gh.llkk.cc/')) return Promise.resolve({ ok: true, json: async () => ({ tagName: 'v1.0.1' }) });
    return new Promise(() => {});
  } });
  await new Promise(setImmediate);
  await new Promise(setImmediate);
  assert.equal(page.lists['[data-dl]'][0].href, `https://gh.llkk.cc/${APK}`);
});

test('手动选择 GitHub 直连会被记住，下次打开仍是直连', async () => {
  const saved = {};
  const page = await runPage({ saved });
  const github = page.lists['.route button'].find((b) => b.dataset.route === 'github');
  github.emit('click');
  assert.equal(page.lists['[data-dl]'][0].href, APK);
  const again = await runPage({ saved });
  assert.equal(again.lists['[data-dl]'][0].href, APK);
});

test('公告拒绝可执行协议、凭证 URL 和 HTML 注入，代码示例保持纯文本', async () => {
  const md = '# 安全公告\n\n' + [
    '[run](javascript:alert%281%29)',
    '[encoded](java&#x73;cript:alert%281%29)',
    '[vb](vbscript:msgbox%281%29)',
    '[credential](https://user:password@example.com/)',
    '![inline](data:image/svg+xml,evil)',
    '<img src=x onerror=alert(1)>',
    '`[example](javascript:alert%281%29)`',
    '',
    '![standalone](javascript:alert%281%29)',
  ].join('\n');
  const page = await runPage({ notesFetch: async () => ({ ok: true, text: async () => md }) });
  const html = page.get('#clSlides').innerHTML;
  assert.doesNotMatch(html, /(?:href|src)="(?:javascript:|vbscript:|data:|https:\/\/user:)/i);
  assert.doesNotMatch(html, /<img\b/);
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
  assert.ok(html.includes('<code>[example](javascript:alert%281%29)</code>'));
  assert.ok(html.includes('standalone'));
});

test('公告安全 URL 保留相对路径、查询参数和图片，Markdown 不修改生成的属性', async () => {
  const md = '# 公告\n\n[download](https://example.com/a?x=1&y=2)\n' +
    '[relative](../help.html)\n[stars](https://example.com/**safe**)\n' +
    '![quote\"alt](https://example.com/inline.png?x=1&y=2)\n\n' +
    '![standalone](https://raw.githubusercontent.com/owner/repo/main/shot.png)';
  const page = await runPage({ notesFetch: async () => ({ ok: true, text: async () => md }) });
  const html = page.get('#clSlides').innerHTML;
  assert.ok(html.includes('href="https://example.com/a?x=1&amp;y=2"'));
  assert.ok(html.includes('href="http://localhost/help.html"'));
  assert.ok(html.includes('href="https://example.com/**safe**"'));
  assert.ok(html.includes('src="https://example.com/inline.png?x=1&amp;y=2" alt="quote&quot;alt"'));
  assert.ok(html.includes('src="https://cdn.jsdelivr.net/gh/owner/repo@main/shot.png"'));
  assert.doesNotMatch(html, /amp;amp;|href="[^"\n]*<strong>/);
});

test('图片加载失败时依次改走 jsDelivr 镜像，镜像用尽后不再重试，站外图片不改写', async () => {
  const page = await runPage({});
  const img = { tagName: 'IMG', dataset: {}, src: 'http://localhost/assets/shots/week.webp' };
  const fail = () => page.document.dispatchEvent({ type: 'error', target: img });
  fail();
  assert.equal(img.src, 'https://cdn.jsdelivr.net/gh/cursimple/cursimple.github.io@main/assets/shots/week.webp');
  fail();
  assert.equal(img.src, 'https://fastly.jsdelivr.net/gh/cursimple/cursimple.github.io@main/assets/shots/week.webp');
  fail();
  assert.equal(img.src, 'https://gcore.jsdelivr.net/gh/cursimple/cursimple.github.io@main/assets/shots/week.webp');
  fail();
  assert.equal(img.src, 'https://gcore.jsdelivr.net/gh/cursimple/cursimple.github.io@main/assets/shots/week.webp');
  const external = { tagName: 'IMG', dataset: {}, src: 'https://example.com/a.png' };
  page.document.dispatchEvent({ type: 'error', target: external });
  assert.equal(external.src, 'https://example.com/a.png');
  const notImage = { tagName: 'DIV', dataset: {}, src: 'http://localhost/assets/x.png' };
  page.document.dispatchEvent({ type: 'error', target: notImage });
  assert.equal(notImage.src, 'http://localhost/assets/x.png');
});

function manualTimers() {
  const pending = new Map();
  let id = 0;
  return {
    setTimeout(callback) { pending.set(++id, callback); return id; },
    clearTimeout(timer) { pending.delete(timer); },
    tick() {
      const list = [...pending.values()];
      pending.clear();
      list.forEach((callback) => callback());
    },
  };
}

test('请求卡住既不成功也不报错的图片，超时后同样依次改走镜像，加载完成后停止', async () => {
  const timers = manualTimers();
  const page = await runPage({ timers });
  page.window.SiteImages.stallMs = 20;
  const img = { tagName: 'IMG', dataset: {}, complete: false, src: 'http://localhost/assets/shots/day.webp' };
  page.window.SiteImages.watch(img);
  timers.tick();
  assert.equal(img.src, 'https://cdn.jsdelivr.net/gh/cursimple/cursimple.github.io@main/assets/shots/day.webp');
  timers.tick();
  assert.equal(img.src, 'https://fastly.jsdelivr.net/gh/cursimple/cursimple.github.io@main/assets/shots/day.webp');
  img.complete = true;
  timers.tick();
  assert.equal(img.src, 'https://fastly.jsdelivr.net/gh/cursimple/cursimple.github.io@main/assets/shots/day.webp');
});

test('脚本启动前就已加载失败的图片（错过 error 事件）会立刻改走镜像，加载成功的不动', async () => {
  const page = await runPage({});
  const failed = { tagName: 'IMG', dataset: {}, complete: true, naturalWidth: 0, src: 'http://localhost/assets/shots/zoom.webp' };
  page.window.SiteImages.watch(failed);
  assert.equal(failed.src, 'https://cdn.jsdelivr.net/gh/cursimple/cursimple.github.io@main/assets/shots/zoom.webp');
  const ok = { tagName: 'IMG', dataset: {}, complete: true, naturalWidth: 540, src: 'http://localhost/assets/shots/zoom.webp' };
  page.window.SiteImages.watch(ok);
  assert.equal(ok.src, 'http://localhost/assets/shots/zoom.webp');
});

test('同一张图片重复加入监测时，每次超时只切换一个镜像', async () => {
  const timers = manualTimers();
  const page = await runPage({ timers });
  const guard = page.window.SiteImages;
  guard.stallMs = 20;
  const image = { dataset: {}, complete: false, src: 'http://localhost/assets/shots/en/day.webp' };
  guard.watch(image);
  guard.watch(image);
  timers.tick();
  assert.equal(image.dataset.mirror, '1');
  assert.match(image.src, /cdn\.jsdelivr\.net.+\/en\/day\.webp$/);
  image.complete = true;
});
