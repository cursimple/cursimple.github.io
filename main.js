(() => {
  const { REPO, selectStableReleases, releaseUrl, downloadUrl } = SiteReleases;
  const { t, formatDate } = SiteI18n;
  SiteI18n.init();
  const CDN = `https://cdn.jsdelivr.net/gh/${REPO}`;
  const FEED_STABLE = `${CDN}@update-feed/stable.json`;
  const API = `https://api.github.com/repos/${REPO}/releases`;
  // Mirrors measured for APK downloads that also allow cross-origin probes; the first is the default before probing.
  const MIRRORS = [
    'https://gh-proxy.com/',
    'https://gh-proxy.org/',
    'https://gh.llkk.cc/',
    'https://fastgit.cc/',
    'https://gh.wglee.org/',
    'https://gh.monlor.com/',
  ];
  // New key: the old one stored GitHub as the default for visitors outside mainland time zones.
  const ROUTE_KEY = 'dl-route-v2';

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => (typeof el?.querySelectorAll === 'function' ? [...el.querySelectorAll(s)] : []);
  const modal = $('#changelog');
  const background = $$('#nav, main, footer.foot');
  const setBackgroundInert = (inert) => background.forEach((element) => { element.inert = inert; });
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch {   } },
  };
  const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const nav = $('#nav');
  const onScroll = () => nav.classList.toggle('scrolled', scrollY > 8 || !menu.hidden);
  addEventListener('scroll', onScroll, { passive: true });

  const menu = $('#mMenu');
  const menuBtn = $('#menuBtn');
  const setMenu = (open) => {
    menu.hidden = !open;
    menuBtn.setAttribute('aria-expanded', open);
    $('use', menuBtn).setAttribute('href', open ? '#i-close' : '#i-menu');
    onScroll();
  };
  menuBtn.addEventListener('click', () => setMenu(menu.hidden));
  menu.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
  document.addEventListener('click', (e) => { if (!menu.hidden && !nav.contains(e.target)) setMenu(false); });
  onScroll();

  const langSelect = $('#langSelect');
  const langTrigger = $('#langTrigger');
  const langMenu = $('#langMenu');
  if (langTrigger && langMenu) {
    const toggleLangMenu = (open) => {
      const willOpen = open !== undefined ? open : langMenu.hidden;
      langMenu.hidden = !willOpen;
      langTrigger.setAttribute('aria-expanded', String(willOpen));
      langTrigger.classList.toggle('open', willOpen);
    };
    langTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleLangMenu();
    });
    $$('.lang-option').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const lang = btn.dataset.lang;
        SiteI18n.setLanguage(lang);
        toggleLangMenu(false);
      });
    });
    document.addEventListener('click', (e) => {
      if (!langMenu.hidden && !langSelect?.contains(e.target)) {
        toggleLangMenu(false);
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !langMenu.hidden) {
        toggleLangMenu(false);
        langTrigger.focus();
      }
    });
  }

  const spyLinks = $$('.nav-links a[href^="#"]:not([data-changelog])');
  const spyTargets = spyLinks.map((a) => $(a.getAttribute('href'))).filter(Boolean);
  if ('IntersectionObserver' in window && spyTargets.length) {
    const spy = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        spyLinks.forEach((a) => a.classList.toggle('on', a.getAttribute('href') === `#${e.target.id}`));
      }
    }, { rootMargin: '-45% 0px -50% 0px' });
    spyTargets.forEach((t) => spy.observe(t));
  }

  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
      }
    }, { rootMargin: '0px 0px -8% 0px' });
    $$('.reveal').forEach((el) => io.observe(el));
  } else {
    $$('.reveal').forEach((el) => el.classList.add('in'));
  }

  // Site images ship with the page. When one fails to load (GitHub Pages is unreliable in some regions),
  // retry through jsDelivr mirrors of this site's repository, one mirror per failure.
  const SITE_REPO = 'cursimple/cursimple.github.io';
  const IMAGE_MIRRORS = ['cdn.jsdelivr.net', 'fastly.jsdelivr.net', 'gcore.jsdelivr.net'].map((host) => `https://${host}/gh/${SITE_REPO}@main/`);
  const sitePath = (src) => {
    try {
      const abs = new URL(src, document.baseURI).href;
      const base = new URL('./', document.baseURI).href;
      const rel = abs.startsWith(base) ? abs.slice(base.length) : IMAGE_MIRRORS.map((m) => abs.startsWith(m) && abs.slice(m.length)).find(Boolean);
      const path = rel && rel.split(/[?#]/)[0];
      return /^assets\//.test(path || '') ? path : null;
    } catch { return null; }
  };
  function retryImage(img) {
    const tried = Number(img.dataset.mirror || 0);
    const path = sitePath(img.currentSrc || img.src);
    if (!path || tried >= IMAGE_MIRRORS.length) return false;
    img.dataset.mirror = String(tried + 1);
    img.src = IMAGE_MIRRORS[tried] + path;
    return true;
  }
  // A request that neither errors nor finishes within stallMs moves on to the next mirror.
  const imageGuard = { stallMs: 8000 };
  window.SiteImages = imageGuard;
  const imageTimers = new WeakMap();
  // Same rule for page images, which never fire an error when the connection just hangs.
  function watchImage(img) {
    clearTimeout(imageTimers.get(img));
    // The deferred script can run after an image has already failed, so its error event was missed.
    if (img.complete && img.src && img.naturalWidth === 0) retryImage(img);
    const check = () => {
      imageTimers.delete(img);
      if (img.complete) return;
      if (retryImage(img)) imageTimers.set(img, setTimeout(check, imageGuard.stallMs));
    };
    imageTimers.set(img, setTimeout(check, imageGuard.stallMs));
  }
  imageGuard.watch = watchImage;
  const shot = $('#scheduleShot');
  const shotButtons = $$('.tabs button[data-shot]');
  const refreshPictures = () => {
    const active = shotButtons.find((button) => button.classList.contains('on'));
    if (shot && active) {
      shot.dataset.shotName = active.dataset.shot;
      shot.alt = active.textContent;
    }
    $$('img[data-shot-name]').forEach((image) => {
      const path = `assets/shots/${SiteI18n.language}/${image.dataset.shotName}.webp`;
      if (image.dataset.shotPath === path) return;
      clearTimeout(imageTimers.get(image));
      image.dataset.shotPath = path;
      delete image.dataset.mirror;
      image.src = path;
      if (image.getBoundingClientRect().top < innerHeight + 200) watchImage(image);
    });
  };
  refreshPictures();
  // Lazy images only start loading near the viewport, so their clock starts when they get there.
  if ('IntersectionObserver' in window) {
    const lazy = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { lazy.unobserve(e.target); watchImage(e.target); }
    }, { rootMargin: '200px 0px' });
    $$('img').forEach((img) => (img.loading === 'lazy' ? lazy.observe(img) : watchImage(img)));
  } else {
    $$('img').forEach(watchImage);
  }
  document.addEventListener('error', (e) => { if (e.target && e.target.tagName === 'IMG') retryImage(e.target); }, true);

  shotButtons.forEach((button) => button.addEventListener('click', () => {
    for (const choice of shotButtons) {
      choice.classList.toggle('on', choice === button);
      choice.setAttribute('aria-pressed', String(choice === button));
    }
    refreshPictures();
  }));

  const lightbox = $('#lightbox');
  const lbImg = $('img', lightbox);
  let lightboxTrigger = null;
  function enableZoom(image) {
    image.dataset.zoom = '';
    image.tabIndex = 0;
    image.setAttribute('role', 'button');
    image.setAttribute('aria-haspopup', 'dialog');
  }
  $$('.phone img, .card-img img, .t-wide img, .desktop .w, .f-widget img').forEach(enableZoom);
  function openLightbox(img) {
    lightboxTrigger = img;
    delete lbImg.dataset.mirror;
    lbImg.src = img.currentSrc || img.src;
    lbImg.alt = img.alt;
    lightbox.hidden = false;
    modal.inert = true;
    setBackgroundInert(true);
    document.body.classList.add('lock');
    $('[data-close]', lightbox).focus();
  }
  document.addEventListener('click', (e) => {
    const image = e.target.closest('[data-zoom]');
    if (image) openLightbox(image);
  });
  const closeLightbox = () => {
    lightbox.hidden = true;
    modal.inert = false;
    if (modal.hidden) {
      setBackgroundInert(false);
      document.body.classList.remove('lock');
    }
    lightboxTrigger?.focus?.({ preventScroll: true });
  };
  lightbox.addEventListener('click', closeLightbox);

  if (/MicroMessenger|QQ\/|\bQQBrowser\/.*MQQBrowser|WeiBo/i.test(navigator.userAgent)) {
    $('#wxTip').hidden = false;
  }

  let stableFeed;
  let apiReleases = [];
  let [release, ...olderReleases] = selectStableReleases();
  let route = 'mirror';
  let mirror = MIRRORS[0];
  let mirrorCheck = 0;

  const fmtSize = (bytes) => `${(bytes / 1048576).toFixed(1)}\u00a0MB`;
  const withRoute = (url) => (route === 'mirror' ? mirror + url : url);

  function applyLinks() {
    const assets = release?.assets || {};
    $$('[data-dl]').forEach((link) => {
      const abi = link.dataset.dl;
      if (release) link.href = withRoute(downloadUrl(release.tag, abi));
      else link.removeAttribute('href');
      link.title = assets[abi]?.sha256 ? `SHA-256: ${assets[abi].sha256}` : '';
    });
    $$('[data-size]').forEach((el) => {
      const size = assets[el.dataset.size]?.size;
      el.textContent = size ? fmtSize(size) : t('download.sizePending');
    });
    const arm = assets['arm64-v8a'];
    $$('[data-dl-meta]').forEach((el, index) => {
      const base = t(index === 0 ? 'hero.downloadMeta' : 'download.arm64Meta');
      el.textContent = arm?.size ? `${base} (${fmtSize(arm.size)})` : base;
    });
  }

  function applyVersion() {
    const label = t(release ? 'channel.stable' : 'channel.noStable');
    const published = release?.date ? t('channel.published', { date: formatDate(release.date) }) : '';
    document.body.classList.toggle('no-stable', !release);
    $$('[data-ver]').forEach((el) => { el.textContent = release?.tag || ''; });
    $$('[data-channel-label]').forEach((el) => { el.textContent = label; });
    $('[data-date]').textContent = published;
    $$('[data-release-link]').forEach((link) => {
      if (release) link.href = releaseUrl(release.tag);
      else link.removeAttribute('href');
    });
    $('#clMeta').textContent = [label, published].filter(Boolean).join('  ');
    $('#releaseHistory').hidden = !olderReleases.length;
    $('#historyLinks').innerHTML = olderReleases.map(({ tag }) =>
      `<a href="${esc(releaseUrl(tag))}" target="_blank" rel="noopener">${esc(tag)}</a>`).join('');
    if (!modal.hidden && release) store.set('seen-ver', release.tag);
    const unseen = release && store.get('seen-ver') !== release.tag;
    $$('.dot').forEach((d) => { d.hidden = !unseen; });
  }

  async function getJson(url, ms = 6000) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), ms);
    try {
      const r = await fetch(url, { signal: ctl.signal, cache: 'no-cache' });
      if (!r.ok) throw new Error(r.status);
      return await r.json();
    } finally { clearTimeout(t); }
  }

  async function getText(url, ms = 8000) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), ms);
    try {
      const r = await fetch(url, { signal: ctl.signal });
      if (!r.ok) throw new Error(r.status);
      return await r.text();
    } finally { clearTimeout(t); }
  }

  function refreshReleases() {
    const previousTag = release?.tag;
    [release, ...olderReleases] = selectStableReleases(stableFeed, apiReleases);
    applyVersion();
    applyLinks();
    ensureNotes();
    if (route === 'mirror' && release?.tag !== previousTag) pickMirror();
  }

  // Only a mirror that returns the real file counts; rate-limited or failing mirrors answer fast with errors.
  async function pickMirror() {
    const check = ++mirrorCheck;
    if (!release) return;
    const tag = release.tag;
    const probe = `https://github.com/${REPO}/releases/download/${encodeURIComponent(tag)}/update.json`;
    const race = MIRRORS.map(async (m) => {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 5000);
      try {
        const r = await fetch(m + probe, { cache: 'no-store', signal: ctl.signal });
        if (!r.ok) throw new Error(r.status);
        const metadata = await r.json();
        if (metadata?.tagName !== tag || metadata.prerelease === true) throw new Error('Unexpected release');
        return m;
      } finally { clearTimeout(timer); }
    });
    let selected;
    try { selected = await Promise.any(race); } catch { selected = MIRRORS[0]; }
    if (check !== mirrorCheck || route !== 'mirror') return;
    mirror = selected;
    applyLinks();
  }

  function setRoute(next, save = true) {
    route = next;
    $$('.route button').forEach((button) => {
      const active = button.dataset.route === next;
      button.classList.toggle('on', active);
      button.setAttribute('aria-pressed', String(active));
    });
    if (save) store.set(ROUTE_KEY, next);
    if (next === 'mirror') pickMirror();
    applyLinks();
  }

  $$('.route button').forEach((b) => b.addEventListener('click', () => setRoute(b.dataset.route)));

  setRoute(store.get(ROUTE_KEY) === 'github' ? 'github' : 'mirror', false);

  let notesBase = document.baseURI;
  // Rewrite repository raw image URLs through jsDelivr.
  function assetUrl(url) {
    try {
      const resolved = new URL(url, notesBase);
      if (!['https:', 'http:'].includes(resolved.protocol)) return null;
      if (resolved.username || resolved.password) return null;
      const raw = /^https:\/\/raw\.githubusercontent\.com\/([^/]+\/[^/]+)\/([^/]+)\/(.+)$/.exec(resolved.href);
      return raw ? `https://cdn.jsdelivr.net/gh/${raw[1]}@${raw[2]}/${raw[3]}` : resolved.href;
    } catch { return null; }
  }

  function inline(t) {
    const tokens = [];
    const token = (html) => `\u0000${tokens.push(html) - 1}\u0000`;
    // Parse raw URLs before escaping, then keep generated attributes out of Markdown rules.
    t = t.replace(/\u0000/g, '').replace(/`([^`]+)`|(!?)\[([^\]]*)\]\(([^)\s]+)\)/g, (_, code, image, label, url) => {
      if (code !== undefined) return token(`<code>${esc(code)}</code>`);
      const safe = assetUrl(url);
      if (!safe) return token(esc(label));
      return token(image
        ? `<img src="${esc(safe)}" alt="${esc(label)}" loading="lazy">`
        : `<a href="${esc(safe)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`);
    });
    t = esc(t)
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
    return t.replace(/\u0000(\d+)\u0000/g, (_, i) => tokens[i]);
  }

  const CJK = /[　-鿿＀-￯]/;
  const joinLine = (a, b) => (CJK.test(a.slice(-1)) || CJK.test(b[0]) ? a + b : `${a} ${b}`);

  function parseNotes(md) {
    md = md.replace(/\r/g, '').split(/\n##\s+What's Changed|\n\*\*Full Changelog\*\*/)[0];
    const doc = { intro: [], sections: [] };
    let cur = null;
    let list = null;         // { tag, items }
    let para = null;
    let fence = null;
    const out = () => (cur ? cur.blocks : doc.intro);
    const flush = () => {
      if (para) { out().push(`<p>${inline(para)}</p>`); para = null; }
      if (list) { out().push(`<${list.tag}>${list.items.map((i) => `<li>${inline(i)}</li>`).join('')}</${list.tag}>`); list = null; }
    };
    for (const raw of md.split('\n')) {
      const line = raw.trimEnd();
      if (fence !== null) {
        if (/^```/.test(line)) { out().push(`<pre><code>${esc(fence)}</code></pre>`); fence = null; } else fence += `${raw}\n`;
        continue;
      }
      if (/^```/.test(line)) { flush(); fence = ''; continue; }
      let m;
      if (!line.trim()) { flush(); continue; }
      if ((m = /^#\s+(.+)/.exec(line))) { flush(); doc.title = m[1]; continue; }
      if ((m = /^##\s+(.+)/.exec(line))) { flush(); cur = { title: m[1], blocks: [] }; doc.sections.push(cur); continue; }
      if ((m = /^#{3,6}\s+(.+)/.exec(line))) { flush(); out().push(`<h5>${inline(m[1])}</h5>`); continue; }
      if ((m = /^\s*!\[([^\]]*)\]\(([^)\s]+)\)\s*$/.exec(line))) {
        flush();
        const url = assetUrl(m[2]);
        out().push(url ? `<figure><img src="${esc(url)}" alt="${esc(m[1])}" loading="lazy" data-zoom></figure>` : `<p>${esc(m[1])}</p>`);
        continue;
      }
      if ((m = /^\s*([-*+]|\d+\.)\s+(.+)/.exec(line))) {
        const tag = /\d/.test(m[1]) ? 'ol' : 'ul';
        if (para) flush();
        if (list && list.tag !== tag) flush();
        list = list || { tag, items: [] };
        list.items.push(m[2]);
        continue;
      }
      if ((m = /^>\s?(.*)/.exec(line))) { flush(); out().push(`<p class="quote">${inline(m[1])}</p>`); continue; }
      if (list) { list.items[list.items.length - 1] = joinLine(list.items[list.items.length - 1], line.trim()); continue; }
      para = para ? joinLine(para, line.trim()) : line.trim();
    }
    flush();
    return doc;
  }

  let notes = null;
  let notesOriginal = false;
  let notesLoading = false;
  let notesKey = '';
  let notesGeneration = 0;
  const notesCache = new Map();

  async function fetchNotes(tag, language) {
    const suffix = language === 'zh-CN' ? '' : `.${language}`;
    const local = `release-notes/${encodeURIComponent(tag)}${suffix}.md`;
    try {
      const md = await getText(local, 3000);
      if (!/^#\s/m.test(md)) throw new Error('invalid notes');
      return { md, base: new URL(local, document.baseURI).href, original: false };
    } catch {   }
    const path = `docs/release-notes/${encodeURIComponent(tag)}${suffix}.md`;
    for (const url of [`${CDN}@${encodeURIComponent(tag)}/${path}`, `https://raw.githubusercontent.com/${REPO}/${encodeURIComponent(tag)}/${path}`]) {
      try {
        const md = await getText(url, 4000);
        if (!/^#\s/m.test(md)) throw new Error('invalid notes');
        return { md, base: url, original: false };
      } catch {   }
    }
    if (language !== 'zh-CN') {
      const original = await cachedNotes(tag, 'zh-CN');
      return { ...original, original: true };
    }
    if (release?.tag === tag && release.body) return { md: release.body, base: `${CDN}@${encodeURIComponent(tag)}/docs/release-notes/`, original: true };
    throw new Error('no notes');
  }

  function cachedNotes(tag, language) {
    const key = `${tag}:${language}`;
    if (!notesCache.has(key)) {
      const request = fetchNotes(tag, language).catch((error) => { notesCache.delete(key); throw error; });
      notesCache.set(key, request);
    }
    return notesCache.get(key);
  }

  function ensureNotes() {
    const language = SiteI18n.language;
    const key = `${release?.tag || ''}:${language}`;
    if (notesKey === key) return;
    notesKey = key;
    const generation = ++notesGeneration;
    notes = null;
    notesLoading = Boolean(release);
    $('[data-highlights]').textContent = t('hero.highlights');
    if (!release) {
      renderError();
      return;
    }
    if (!modal.hidden) renderLoading();
    cachedNotes(release.tag, language).then((result) => {
      if (generation !== notesGeneration) return;
      notesBase = result.base;
      notesOriginal = result.original && language !== 'zh-CN';
      notes = parseNotes(result.md);
      notesLoading = false;
      if (notes.sections.length && !notesOriginal) $('[data-highlights]').textContent = notes.sections.slice(0, 3).map((section) => section.title).join(language === 'en' ? ', ' : '、');
      if (!modal.hidden) renderNotes();
    }).catch(() => {
      if (generation !== notesGeneration) return;
      notesLoading = false;
      notesKey = '';
      if (!modal.hidden) renderError();
    });
  }

  const slides = $('#clSlides');
  const dots = $('#clDots');
  const prev = $('#clPrev');
  const next = $('#clNext');
  let page = 0;
  let pushed = false;
  let lastFocus = null;

  function renderNotes() {
    const intro = notes.intro.join('') || `<p>${esc(t('notes.intro'))}</p>`;
    const toc = notes.sections.map((s, i) => `<button data-go="${i + 1}">${inline(s.title)}</button>`).join('');
    slides.innerHTML = `
      <section class="slide intro">
        <div class="big">${esc(release.tag || '')}</div>
        ${notesOriginal ? `<p class="quote">${esc(t('notes.original'))}</p>` : ''}
        <div class="lead2">${intro}</div>
        ${toc ? `<div class="toc">${toc}</div><p class="swipe">${esc(t('notes.swipe'))}</p>` : ''}
      </section>
      ${notes.sections.map((s, i) => `
        <section class="slide">
          <span class="no">${String(i + 1).padStart(2, '0')} / ${String(notes.sections.length).padStart(2, '0')}</span>
          <h4>${inline(s.title)}</h4>
          ${s.blocks.join('')}
        </section>`).join('')}`;
    dots.innerHTML = [...slides.children].map((_, i) => `<button aria-label="${esc(t('notes.page', { page: i + 1 }))}" data-go="${i}"></button>`).join('');
    $$('img[data-zoom]', slides).forEach(enableZoom);
    go(0);
  }

  function renderLoading() {
    slides.innerHTML = `<div class="slide cl-loading"><i class="spin"></i><p>${esc(t('notes.loading'))}</p></div>`;
    dots.innerHTML = '';
    page = 0;
    updateArrows();
  }

  function renderError() {
    slides.innerHTML = release
      ? `<div class="slide cl-loading"><p>${esc(t('notes.error'))}</p>
        <a class="btn btn-ghost btn-md" href="${esc(releaseUrl(release.tag))}" target="_blank" rel="noopener">${esc(t('notes.github'))}<svg><use href="#i-ext"/></svg></a></div>`
      : `<div class="slide cl-loading"><p>${esc(t('channel.noStable'))}</p></div>`;
    dots.innerHTML = '';
    page = 0;
    updateArrows();
  }

  function updateArrows() {
    const n = slides.children.length;
    prev.disabled = page <= 0;
    next.disabled = page >= n - 1;
    [...dots.children].forEach((d, i) => d.classList.toggle('on', i === page));
  }

  function go(i) {
    const n = slides.children.length;
    page = Math.max(0, Math.min(n - 1, i));
    slides.scrollTo({ left: page * slides.clientWidth, behavior: 'instant' });
    updateArrows();
  }

  slides.addEventListener('scroll', () => {
    if (!slides.clientWidth) return;
    const i = Math.max(0, Math.min(slides.children.length - 1, Math.round(slides.scrollLeft / slides.clientWidth)));
    if (i !== page) { page = i; updateArrows(); }
  }, { passive: true });
  addEventListener('resize', () => { if (!modal.hidden) go(page); });

  modal.addEventListener('click', (e) => {
    const t = e.target.closest('[data-go]');
    if (t) go(+t.dataset.go);
    if (e.target.closest('[data-close]')) close();
  });
  prev.addEventListener('click', () => go(page - 1));
  next.addEventListener('click', () => go(page + 1));

  function open(fromHash = false) {
    if (!modal.hidden) return;
    lastFocus = document.activeElement;
    modal.hidden = false;
    modal.classList.remove('closing');
    setBackgroundInert(true);
    document.body.classList.add('lock');
    if (notes) renderNotes();
    else if (notesLoading) renderLoading();
    else renderError();
    if (release) { store.set('seen-ver', release.tag); $$('.dot').forEach((d) => { d.hidden = true; }); }
    if (!fromHash) { history.pushState({ changelog: true }, '', '#changelog'); pushed = true; }
    $('.sheet', modal).focus({ preventScroll: true });
  }

  function close(fromPop = false) {
    if (modal.hidden || modal.classList.contains('closing')) return;
    modal.classList.add('closing');
    setTimeout(() => {
      modal.hidden = true;
      modal.classList.remove('closing');
      if (lightbox.hidden) {
        setBackgroundInert(false);
        document.body.classList.remove('lock');
      }
      lastFocus?.focus?.({ preventScroll: true });
    }, 200);
    if (fromPop) return;
    if (pushed) { pushed = false; history.back(); } else history.replaceState(null, '', location.pathname + location.search);
  }

  document.addEventListener('click', (e) => {
    const a = e.target.closest('[data-changelog]');
    if (!a) return;
    e.preventDefault();
    open();
  });
  addEventListener('popstate', () => {
    if (location.hash === '#changelog') open(true);
    else { pushed = false; close(true); }
  });
  document.addEventListener('keydown', (e) => {
    const activeDialog = !lightbox.hidden ? lightbox : !modal.hidden ? modal : null;
    if (e.key === 'Tab' && activeDialog) {
      const tabbable = $$('a[href], button:not([disabled]), img[data-zoom]', activeDialog).filter((element) => {
        const slide = element.closest('.slide');
        return element.getClientRects().length > 0 && (!slide || slide === slides.children[page]);
      });
      if (tabbable.length) {
        const index = tabbable.indexOf(document.activeElement);
        const nextIndex = index < 0
          ? (e.shiftKey ? tabbable.length - 1 : 0)
          : (index + (e.shiftKey ? -1 : 1) + tabbable.length) % tabbable.length;
        e.preventDefault();
        tabbable[nextIndex].focus({ preventScroll: true });
      }
    }
    if (e.key === 'Enter' || e.key === ' ') {
      const image = e.target.closest?.('img[data-zoom]');
      if (image) {
        e.preventDefault();
        openLightbox(image);
      }
    }
    if (e.key === 'Escape') {
      if (!lightbox.hidden) closeLightbox();
      else if (!modal.hidden) close();
      else if (!menu.hidden) setMenu(false);
    }
    if (modal.hidden || !lightbox.hidden) return;
    if (e.key === 'ArrowLeft') go(page - 1);
    if (e.key === 'ArrowRight') go(page + 1);
  });

  document.addEventListener('site-language-change', () => {
    applyVersion();
    applyLinks();
    if (!lightbox.hidden) closeLightbox();
    refreshPictures();
    ensureNotes();
  });
  applyVersion();
  ensureNotes();
  if (location.hash === '#changelog') open(true);
  getJson(FEED_STABLE).then((feed) => {
    stableFeed = feed;
    refreshReleases();
  }, () => {});
  getJson(`${API}?per_page=100`, 10000).then((releases) => {
    apiReleases = releases;
    refreshReleases();
  }, () => {});
})();
