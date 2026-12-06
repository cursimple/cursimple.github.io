const test = require('node:test');
const assert = require('node:assert/strict');
const { CHANNEL_METADATA, selectChannels, downloadUrl } = require('../releases.js');
const feed = (tagName, prerelease, versionCode, assets = []) => ({ tagName, prerelease, versionCode, assets });
const api = (tag_name, prerelease, extra = {}) => ({ tag_name, prerelease, ...extra });
const STABLE_TAG = CHANNEL_METADATA.stable.tagName;
const BETA_TAG = CHANNEL_METADATA.beta.tagName;

test('无正式版时使用 beta feed 的无后缀版本', () => {
  const result = selectChannels({ stable: { noRelease: true }, beta: feed('v0.8.2', true, 43) });
  assert.equal(result.stable, null);
  assert.equal(result.beta.code, 43);
  assert.equal(result.recommended.tag, 'v0.8.2');
  assert.equal(result.recommended.prerelease, true);
});

test('旧 stable feed 与 GitHub 误标的 0.7.4 不会覆盖正式版', () => {
  const result = selectChannels({ stable: feed('v0.7.4', false, 30) }, [api('v0.7.4', false)]);
  assert.equal(result.stable.tag, STABLE_TAG);
  assert.equal(result.recommended, result.stable);
});

test('旧 v0.7.5 仍纠正为测试版，不影响默认正式版', () => {
  const channels = selectChannels({}, [api('v0.7.5', false)]);
  assert.equal(channels.stable.tag, STABLE_TAG);
  assert.equal(channels.beta.tag, BETA_TAG);
  assert.equal(channels.recommended, channels.stable);
});

test('断网或 stable feed 无效时默认回退内置正式版', () => {
  for (const feeds of [{}, { beta: feed('v9.0.0', undefined, 99) }, { stable: null }]) {
    const result = selectChannels(feeds);
    assert.equal(result.recommended.tag, STABLE_TAG);
    assert.equal(result.recommended.prerelease, false);
    assert.equal(result.stable.tag, STABLE_TAG);
    assert.equal(downloadUrl(result.recommended.tag, 'arm64-v8a'), 'https://github.com/cursimple/cursimple-app/releases/download/v1.0.1/CurSimple-arm64-v8a.apk');
  }
});

test('正式版被撤回（noRelease）时回退内置测试版，不再使用内置正式版', () => {
  const result = selectChannels({ stable: { noRelease: true }, beta: null });
  assert.equal(result.stable, null);
  assert.equal(result.recommended.tag, BETA_TAG);
  assert.equal(downloadUrl(result.recommended.tag, 'arm64-v8a'), 'https://github.com/cursimple/cursimple-app/releases/download/v0.8.2/CurSimple-arm64-v8a.apk');
});

test('feed 中的正式版优先于内置版本', () => {
  const result = selectChannels({ stable: feed('v1.0.2', false, 48) });
  assert.equal(result.stable.tag, 'v1.0.2');
  assert.equal(result.recommended, result.stable);
});

test('测试版版本号更高时，主下载仍推荐正式版并保留两个渠道', () => {
  const result = selectChannels({ stable: feed('v1.0.1', false, 47), beta: feed('v1.1.0', true, 50) });
  assert.equal(result.stable.tag, 'v1.0.1');
  assert.equal(result.beta.tag, 'v1.1.0');
  assert.equal(result.recommended, result.stable);
});

test('旧 stable feed 不会把下载入口降回较早的版本', () => {
  const result = selectChannels({ stable: feed('v0.8.0', false, 40), beta: feed('v0.8.2', true, 41) });
  assert.equal(result.stable.tag, STABLE_TAG);
  assert.equal(result.beta.tag, 'v0.8.2');
  assert.equal(result.recommended, result.stable);
});

test('beta feed 也可能是正式发布；带连字符的 tag 不能推断为测试版', () => {
  const result = selectChannels({ stable: { noRelease: true }, beta: feed('v0.8.3-preview', false, 44) });
  assert.equal(result.stable.tag, 'v0.8.3-preview');
  assert.equal(result.recommended, result.stable);
});

test('API 列表过滤 draft，显式 prerelease 无需标签后缀', () => {
  const result = selectChannels({}, [api('v0.8.2', true), api('v9.0.0', false, { draft: true })]);
  assert.equal(result.stable.tag, STABLE_TAG);
  assert.equal(result.beta.tag, BETA_TAG);
  assert.equal(result.recommended, result.stable);
});

test('只为相同 tag 合并 URL、校验值、大小、日期和公告', () => {
  const result = selectChannels({ beta: feed('v0.8.2', true, 32, [{ abi: 'arm64-v8a', downloadUrl: downloadUrl('v0.8.2', 'arm64-v8a'), sha256: 'same-tag' }]) }, [
    api('v0.7.4', false, { published_at: '2026-09-01T00:00:00Z', body: '旧版', assets: [{ name: 'CurSimple-x86.apk', size: 123, browser_download_url: 'old.apk' }] }),
    api('v0.8.2', true, { published_at: '2026-10-04T00:00:00Z', body: '本版', assets: [{ name: 'CurSimple-arm64-v8a.apk', size: 456, browser_download_url: downloadUrl('v0.8.2', 'arm64-v8a') }] }),
  ]);
  const beta = result.beta;
  assert.equal(beta.tag, 'v0.8.2');
  assert.equal(beta.body, '本版');
  assert.equal(beta.date.toISOString(), '2026-10-04T00:00:00.000Z');
  assert.equal(beta.assets['arm64-v8a'].sha256, 'same-tag');
  assert.equal(beta.assets['arm64-v8a'].size, 456);
  assert.equal(beta.assets.x86, undefined);
});

test('旧 beta feed 不会把测试版降回 0.7.4', () => {
  assert.equal(selectChannels({ beta: feed('v0.7.4', true, 30) }).beta.tag, 'v0.8.2');
});

test('更晚的 API 测试版只使用自己的资产与公告', () => {
  const result = selectChannels({ beta: feed('v0.7.6', true, 45, [{ abi: 'arm64-v8a', sha256: 'old-sha' }]) }, [api('v0.8.9', true, { body: '下一版' })]);
  assert.equal(result.beta.tag, 'v0.8.9');
  assert.deepEqual(result.beta.assets, {});
  assert.equal(result.beta.body, '下一版');
  assert.equal(result.recommended.tag, STABLE_TAG);
});

test('过滤 pre 分支超前发布的测试包并只看 main 分支发布', () => {
  const result = selectChannels({ beta: feed('v0.8.2', true, 43) }, [
    api('v0.8.3-pre.1', true, { versionCode: 44 }),
    api('v0.8.3-pre', true, { versionCode: 44 }),
    api('v0.8.2', true, { versionCode: 43 }),
  ]);
  assert.equal(result.beta.tag, 'v0.8.2');
  assert.equal(result.recommended.tag, STABLE_TAG);
});
