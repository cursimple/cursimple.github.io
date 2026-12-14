((root, factory) => {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SiteReleases = factory();
})(globalThis, () => {
  const REPO = 'cursimple/cursimple-app';
  const BUNDLED_STABLE = [
    { tagName: 'v1.0.2', versionCode: 48, prerelease: false },
    { tagName: 'v1.0.1', versionCode: 47, prerelease: false },
    { tagName: 'v1.0.0', versionCode: 46, prerelease: false },
  ];

  function normalize(data, fromApi = false) {
    if (data?.prerelease !== false) return null;
    const tag = fromApi ? data.tag_name : data.tagName;
    if (typeof tag !== 'string' || !/^v[1-9]\d*\.\d+\.\d+$/.test(tag)) return null;
    const result = { tag, assets: {} };
    if (Number.isInteger(data.versionCode) && data.versionCode > 0) result.code = data.versionCode;
    if (data.published_at && Number.isFinite(Date.parse(data.published_at))) result.date = new Date(data.published_at);
    if (typeof data.body === 'string') result.body = data.body;
    for (const asset of Array.isArray(data.assets) ? data.assets : []) {
      const abi = fromApi ? /^CurSimple-(.+)\.apk$/.exec(asset?.name || '')?.[1] : asset?.abi;
      if (!abi) continue;
      const value = {};
      const url = fromApi ? asset.browser_download_url : asset.downloadUrl;
      if (url && url !== downloadUrl(tag, abi)) continue;
      if (asset.sha256) value.sha256 = asset.sha256;
      if (asset.size > 0) value.size = asset.size;
      result.assets[abi] = value;
    }
    return result;
  }

  function newestFirst(left, right) {
    if (left.code && right.code && left.code !== right.code) return right.code - left.code;
    return right.tag.localeCompare(left.tag, 'en', { numeric: true });
  }

  function selectStableReleases(feed, apiReleases = []) {
    if (feed?.noRelease === true) return [];
    const byTag = new Map();
    const blocked = new Set();
    const add = (entry, fromApi = false) => {
      if (entry?.prerelease === true || entry?.draft || entry?.target_commitish === 'pre' || entry?.noRelease) {
        blocked.add(fromApi ? entry.tag_name : entry.tagName);
        return;
      }
      const candidate = normalize(entry, fromApi);
      if (!candidate) return;
      const old = byTag.get(candidate.tag);
      const mergedAssets = { ...old?.assets };
      for (const [abi, asset] of Object.entries(candidate.assets)) mergedAssets[abi] = { ...mergedAssets[abi], ...asset };
      byTag.set(candidate.tag, { ...old, ...candidate, assets: mergedAssets });
    };
    for (const entry of BUNDLED_STABLE) add(entry);
    add(feed);
    for (const entry of Array.isArray(apiReleases) ? apiReleases : []) add(entry, true);
    for (const tag of blocked) byTag.delete(tag);
    return [...byTag.values()].sort(newestFirst);
  }

  const releaseUrl = (tag) => `https://github.com/${REPO}/releases/tag/${encodeURIComponent(tag)}`;
  const downloadUrl = (tag, abi) => `https://github.com/${REPO}/releases/download/${encodeURIComponent(tag)}/CurSimple-${abi}.apk`;
  return { REPO, BUNDLED_STABLE, selectStableReleases, releaseUrl, downloadUrl };
});
