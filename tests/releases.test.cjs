const test = require('node:test');
const assert = require('node:assert/strict');
const { selectStableReleases, downloadUrl } = require('../releases.js');
const feed = (tagName, prerelease, versionCode, assets = []) => ({ tagName, prerelease, versionCode, assets });
const api = (tag_name, prerelease, extra = {}) => ({ tag_name, prerelease, ...extra });
const bundled = ['v1.0.2', 'v1.0.1', 'v1.0.0'];
const tags = (...sources) => selectStableReleases(...sources).map((release) => release.tag);

test('断网或更新源返回无效信息时，下载和历史列表只使用内置正式版', () => {
  for (const source of [undefined, null, {}, feed('v9.0.0', undefined, 99), feed('v9.0.0', 'false', 99)]) {
    assert.deepEqual(tags(source, null), bundled);
  }
  assert.equal(downloadUrl(tags()[0], 'arm64-v8a'), 'https://github.com/cursimple/cursimple-app/releases/download/v1.0.2/CurSimple-arm64-v8a.apk');
});

test('已知的早期测试版本被误标时也不纳入历史列表', () => {
  for (const tag of ['v0.7.4', 'v0.7.5', 'v0.7.11', 'v0.8.1', 'v0.8.2']) {
    assert.deepEqual(tags(feed(tag, false, 43), [api(tag, false)]), bundled);
  }
});

test('正式版明确撤回时不再使用任何缓存的下载地址', () => {
  assert.deepEqual(tags({ noRelease: true }, [api('v1.0.1', false), api('v1.0.2', true)]), []);
});

test('正式版更新源可独立提供新版本', () => {
  assert.deepEqual(tags(feed('v1.0.3', false, 49)), ['v1.0.3', ...bundled]);
});

test('没有标签后缀的测试包也不能覆盖正式版', () => {
  assert.deepEqual(tags(feed('v1.1.0', true, 50), [api('v2.0.0', true)]), bundled);
});

test('过期的更新源不会导致降级或重复展示', () => {
  assert.deepEqual(tags(feed('v1.0.0', false, 46), [api('v1.0.0', false)]), bundled);
});

test('过滤后缀版本、开发分支、草稿和缺少发布状态的记录', () => {
  const entries = ['pre.1', 'pre', 'alpha', 'beta.1', 'rc1', 'preview', 'debug'].map((suffix) => api(`v2.0.0-${suffix}`, false));
  entries.push(api('v3.0.0', false, { target_commitish: 'pre' }), api('v4.0.0', false, { draft: true }),
    api('v5.0.0'), api('v5.0.1', 'false'), null);
  assert.deepEqual(tags(feed('v6.0.0-rc.1', false, 60), entries), bundled);
});

test('GitHub 改为预发布后，旧更新源与内置版本都不能继续推荐同一标签', () => {
  assert.deepEqual(tags(feed('v1.0.1', false, 47), [api('v1.0.1', true)]), ['v1.0.2', 'v1.0.0']);
  assert.deepEqual(tags(feed('v1.0.1', true, 47), [api('v1.0.1', false)]), ['v1.0.2', 'v1.0.0']);
  assert.deepEqual(tags(undefined, [api('v1.0.1', true), api('v1.0.1', false)]), ['v1.0.2', 'v1.0.0']);
  assert.deepEqual(tags(undefined, bundled.map((tag) => api(tag, true))), []);
});

test('历史版本按数字比较并排除中间的测试版本', () => {
  const versions = [api('v1.3.0', false), api('v1.10.0', false), api('v1.9.0', true), api('v1.3.1', false)];
  assert.deepEqual(tags(undefined, versions), ['v1.10.0', 'v1.3.1', 'v1.3.0', ...bundled]);
});

test('仅同一正式版合并校验值、大小、日期和公告', () => {
  const tag = 'v1.0.2';
  const url = downloadUrl(tag, 'arm64-v8a');
  const [release] = selectStableReleases(feed(tag, false, 48, [
    { abi: 'arm64-v8a', downloadUrl: url, sha256: 'same-tag' },
  ]), [
    api('v1.0.1', false, { body: '旧版', assets: [{ name: 'CurSimple-x86.apk', size: 123 }] }),
    api('v1.1.0', true, { body: '预览', assets: [{ name: 'CurSimple-arm64-v8a.apk', size: 789 }] }),
    api(tag, false, { published_at: '2026-10-04T00:00:00Z', body: '本版', assets: [
      { name: 'CurSimple-arm64-v8a.apk', size: 456, browser_download_url: url },
    ] }),
  ]);
  assert.equal(release.tag, tag);
  assert.equal(release.body, '本版');
  assert.equal(release.date.toISOString(), '2026-10-04T00:00:00.000Z');
  assert.deepEqual(release.assets, { 'arm64-v8a': { sha256: 'same-tag', size: 456 } });
});

test('正式版记录里指向其他版本的安装包不能混入下载信息', () => {
  const other = downloadUrl('v1.1.0-pre.1', 'arm64-v8a');
  const release = selectStableReleases(feed('v1.0.1', false, 47, [
    { abi: 'arm64-v8a', downloadUrl: other, sha256: 'other' },
  ]), [api('v1.0.1', false, { assets: [{ name: 'CurSimple-arm64-v8a.apk', size: 123, browser_download_url: other }] })]).find((item) => item.tag === 'v1.0.1');
  assert.deepEqual(release.assets, {});
});
