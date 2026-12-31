/**
 * ============================================================
 *  四季实景 + 实体叠放相片画廊 + 电影感新年收尾引擎 (app.js)
 *  极速流畅重构版：
 *  - 5 套四季/跨年实景各自独立常驻图层，切页瞬间精准响应、零竞态延迟
 *  - 视窗化图层管理（仅渲染当前叠放的 4 张 + 正在飞出项），彻底杜绝手机显存卡死
 *  - 优先级后台顺序预加载队列 + 3 次弱网自动重试，确保 36 张一路丝滑不断档
 * ============================================================
 */

(function () {
  'use strict';

  var cfg = window.GALLERY_CONFIG || {};
  var rawPhotos = Array.isArray(cfg.photos) ? cfg.photos : [];
  if (!rawPhotos.length) return;

  var DEFAULT_SEASONS = [
    { id: 'spring', bg: 'assets/seasons/spring.webp', tone: 'light', themeColor: '#e9d8d4' },
    { id: 'summer', bg: 'assets/seasons/summer.webp', tone: 'dark',  themeColor: '#24586a' },
    { id: 'autumn', bg: 'assets/seasons/autumn.webp', tone: 'dark',  themeColor: '#664928' },
    { id: 'winter', bg: 'assets/seasons/winter.webp', tone: 'dark',  themeColor: '#223044' },
    { id: 'nye',    bg: 'assets/seasons/nye.webp',    tone: 'dark',  themeColor: '#101626' }
  ];

  var seasons = Array.isArray(cfg.seasons) && cfg.seasons.length ? cfg.seasons : DEFAULT_SEASONS;
  var seasonMap = {};
  for (var s = 0; s < seasons.length; s++) {
    seasonMap[seasons[s].id] = seasons[s];
  }
  var nyeSeason = seasonMap.nye || DEFAULT_SEASONS[4];

  var PRESET_STYLES = [
    { style: 'polaroid-tape',  angle: -2.6, restX: -3, restY: -4 },
    { style: 'filmstrip',      angle:  2.3, restX:  3, restY:  3 },
    { style: 'darkroom-proof', angle: -2.0, restX: -3, restY:  4 },
    { style: 'deckled-clip',   angle:  2.6, restX:  2, restY: -4 },
    { style: 'gallery-mat',    angle: -2.2, restX: -2, restY:  3 },
    { style: 'glossy-tape',    angle:  2.1, restX:  3, restY: -3 }
  ];

  // 叠放层级几何：仅保留最顶层 + 底下 3 张可见
  var STACK_SLOTS = [
    { x:   0, y:   0, scale: 1.00, extraRot:  0.0, opacity: 1.00, z: 30 },
    { x:  12, y:  11, scale: 0.94, extraRot:  3.4, opacity: 0.96, z: 22 },
    { x: -13, y:  18, scale: 0.89, extraRot: -4.1, opacity: 0.88, z: 16 },
    { x:   8, y:  25, scale: 0.84, extraRot:  4.8, opacity: 0.72, z: 10 }
  ];

  function resolveSeasonForIndex(idx, total, explicitSeason) {
    if (explicitSeason && seasonMap[explicitSeason]) {
      return seasonMap[explicitSeason];
    }
    var overflow = cfg.defaultOverflowSeason && seasonMap[cfg.defaultOverflowSeason];
    if (overflow) return overflow;
    if (total <= 1) return seasons[0];
    var ratio = idx / (total - 1);
    var seasonIdx = Math.min(seasons.length - 1, Math.floor(ratio * seasons.length));
    return seasons[seasonIdx];
  }

  var items = rawPhotos.map(function (entry, idx) {
    var preset = PRESET_STYLES[idx % PRESET_STYLES.length];
    var src = typeof entry === 'string' ? entry : entry.src;
    var explicitSeason = typeof entry === 'object' ? entry.season : null;
    var seasonObj = resolveSeasonForIndex(idx, rawPhotos.length, explicitSeason);

    return {
      src: src,
      style: (typeof entry === 'object' && entry.style) || preset.style,
      season: seasonObj,
      angle: (typeof entry === 'object' && typeof entry.angle === 'number') ? entry.angle : preset.angle,
      restX: (typeof entry === 'object' && typeof entry.restX === 'number') ? entry.restX : preset.restX,
      restY: (typeof entry === 'object' && typeof entry.restY === 'number') ? entry.restY : preset.restY,
      w: (typeof entry === 'object' && typeof entry.w === 'number') ? entry.w : 0,
      h: (typeof entry === 'object' && typeof entry.h === 'number') ? entry.h : 0,
      lqip: (typeof entry === 'object' && entry.lqip) ? entry.lqip : ''
    };
  });

  var FINALE_INDEX = items.length;

  var tabletop = document.getElementById('tabletop');
  var sceneParallax = document.getElementById('scene-parallax');
  var deckStage = document.getElementById('deck-stage');
  var vinylBtn = document.getElementById('vinyl-btn');
  var navPrev = document.getElementById('nav-prev');
  var navNext = document.getElementById('nav-next');
  var metaThemeColor = document.getElementById('meta-theme-color');
  var finaleCanvas = document.getElementById('finale-canvas');
  var finaleStage = document.getElementById('finale-stage');
  var finaleReplay = document.getElementById('finale-replay');

  var currentIndex = 0;
  var wheelLockUntil = 0;
  var userToggledBgm = false;
  var exitingTimers = {};
  var exitingSet = {};

  var fireworks = new window.FinaleFireworks(finaleCanvas);

  function syncViewportHeight() {
    document.documentElement.style.setProperty('--vh', (window.innerHeight * 0.01) + 'px');
  }
  syncViewportHeight();
  window.addEventListener('resize', syncViewportHeight, { passive: true });
  window.addEventListener('orientationchange', function () {
    setTimeout(syncViewportHeight, 150);
  });

  if (cfg.title) {
    document.title = cfg.title;
  }

  // 黑胶音乐引擎（首屏阶段暂不挂 src，绝不与第一张照片抢带宽；首图就绪或首次触碰立即预热/播放）
  var bgm = new window.BgmEngine({
    src: cfg.bgm || '',
    startTime: typeof cfg.bgmStart === 'number' ? cfg.bgmStart : 0
  });
  if (bgm.ensureCustomAudio) bgm.ensureCustomAudio(false);
  var audioWarmed = false;
  function warmAudioOnce() {
    if (audioWarmed) return;
    audioWarmed = true;
    if (bgm.warmCustomAudio) bgm.warmCustomAudio();
  }
  bgm.onStateChange(function (playing) {
    vinylBtn.classList.toggle('is-playing', playing);
    vinylBtn.setAttribute('aria-pressed', playing ? 'true' : 'false');
  });

  function tryAutoStartBgm() {
    if (!cfg.autoplayOnFirstTouch || userToggledBgm || bgm.isPlaying) {
      return;
    }
    bgm.play().catch(function () {});
  }

  document.addEventListener('WeixinJSBridgeReady', function () {
    if (cfg.autoplayOnFirstTouch && !userToggledBgm && !bgm.isPlaying) {
      bgm.play().catch(function () {});
    }
  }, false);

  vinylBtn.addEventListener('click', function (e) {
    e.stopPropagation();
    userToggledBgm = true;
    bgm.toggle().catch(function () {});
  });

  // ============================================================
  // 1. 5 套独立常驻四季实景图层（0ms 微缩秒现 + 8s 超时看门狗自动重试，无 decode 死锁）
  // ============================================================
  var TRANSPARENT_PX = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  var sceneLayerMap = {};
  var sceneStateMap = {};
  var sceneInflight = {};
  var activeSeasonId = null;
  var seasonsPrefetched = false;

  function ensureSeasonLoaded(id, onDone) {
    if (!id) { if (onDone) onDone(); return; }
    if (sceneStateMap[id] === 'loaded') { if (onDone) onDone(); return; }
    if (sceneStateMap[id] === 'loading') return;
    var sObj = seasonMap[id];
    var im = sceneLayerMap[id];
    if (!sObj || !im) { if (onDone) onDone(); return; }

    sceneStateMap[id] = 'loading';
    var retries = (sceneInflight[id] && sceneInflight[id].retries) || 0;
    var url = retries > 0 ? (sObj.bg + '?r=' + retries) : sObj.bg;
    var settled = false;
    var loader = new Image();
    var timer = setTimeout(function () {
      if (settled) return;
      settled = true;
      loader.onload = loader.onerror = null;
      loader.src = '';
      sceneStateMap[id] = 'idle';
      var nextRetry = retries + 1;
      sceneInflight[id] = { retries: nextRetry };
      if (nextRetry <= 6) {
        setTimeout(function () { ensureSeasonLoaded(id, onDone); }, Math.min(2500, 700 * nextRetry));
      } else if (onDone) {
        onDone();
      }
    }, 8000);

    sceneInflight[id] = { loader: loader, timer: timer, retries: retries };

    loader.onload = function () {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      delete sceneInflight[id];
      im.src = url;
      sceneStateMap[id] = 'loaded';
      if (onDone) onDone();
    };
    loader.onerror = function () {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      sceneStateMap[id] = 'idle';
      var nextRetry = retries + 1;
      sceneInflight[id] = { retries: nextRetry };
      if (nextRetry <= 6) {
        setTimeout(function () { ensureSeasonLoaded(id, onDone); }, Math.min(2500, 800 * nextRetry));
      } else if (onDone) {
        onDone();
      }
    };
    loader.src = url;
  }

  function preloadRemainingSeasons() {
    if (seasonsPrefetched) return;
    seasonsPrefetched = true;
    var order = ['spring', 'summer', 'autumn', 'nye', 'winter'];
    var idx = 0;
    function step() {
      while (idx < order.length && (sceneStateMap[order[idx]] === 'loaded' || sceneStateMap[order[idx]] === 'loading')) {
        idx++;
      }
      if (idx >= order.length) return;
      var id = order[idx++];
      ensureSeasonLoaded(id, step);
    }
    step();
    step();
  }

  function buildSeasonLayers() {
    sceneParallax.innerHTML = '';
    var firstId = (items[0].season || seasons[0]).id;

    // 所有 5 个背景层首帧先用 0ms 内联微缩图 + 透明像素占位，绝不阻塞微信顶部进度条 window.onload
    for (var i = 0; i < seasons.length; i++) {
      var sObj = seasons[i];
      var im = document.createElement('img');
      im.className = 'scene-layer' + (sObj.id === firstId ? ' is-visible' : '');
      im.alt = '';
      im.decoding = 'async';
      if (sObj.lqip) {
        im.style.backgroundImage = 'url("' + sObj.lqip + '")';
      }
      im.src = TRANSPARENT_PX;
      sceneStateMap[sObj.id] = 'idle';
      sceneParallax.appendChild(im);
      sceneLayerMap[sObj.id] = im;
    }
    activeSeasonId = firstId;
  }

  function applySeasonBackdrop(idx) {
    var seasonObj = idx >= FINALE_INDEX ? nyeSeason : (items[idx].season || seasons[0]);
    var targetId = seasonObj.id;
    var tone = seasonObj.tone === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-tone', tone);
    if (metaThemeColor && seasonObj.themeColor) {
      metaThemeColor.setAttribute('content', seasonObj.themeColor);
    }

    if (networkStarted) {
      ensureSeasonLoaded(targetId);
    }

    if (activeSeasonId === targetId) return;
    activeSeasonId = targetId;

    var keys = Object.keys(sceneLayerMap);
    for (var k = 0; k < keys.length; k++) {
      var id = keys[k];
      sceneLayerMap[id].classList.toggle('is-visible', id === targetId);
    }
  }

  // ============================================================
  // 2. 抗丢包零死锁图片引擎：
  //    - 活跃视窗直接走原生 DOM <img> + 6s 看门狗无限自愈重试（杜绝 iOS 微信永远停在模糊态）
  //    - 远离视窗自动释放显存位图（手机内存恒定低位，翻到第 36 张绝不爆显存）
  //    - 后台 fetch() 纯字节预热磁盘缓存（不解码占位图内存，翻到哪张都秒出）
  // ============================================================
  var itemEls = [];
  var imgEntries = [];
  var networkStarted = false;
  var firstPhotoReady = false;
  var loadedPhotosCount = 0;
  var prefetchedMap = {};
  var prefetchingMap = {};
  var activePrefetches = 0;
  var MAX_BYTE_PREFETCH = 3;

  function makeRatioSvg(w, h) {
    return "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='" + w + "' height='" + h + "' viewBox='0 0 " + w + " " + h + "'/%3E";
  }

  function clearEntryTimers(entry) {
    if (entry.watchdog) {
      clearTimeout(entry.watchdog);
      entry.watchdog = null;
    }
    if (entry.retryTimer) {
      clearTimeout(entry.retryTimer);
      entry.retryTimer = null;
    }
  }

  function isInActiveWindow(idx) {
    return idx >= currentIndex - 1 && idx <= currentIndex + STACK_SLOTS.length;
  }

  function markFirstPhotoReady() {
    if (firstPhotoReady) return;
    firstPhotoReady = true;
    preloadRemainingSeasons();
    syncActivePhotos();
    pumpBytePrefetch();
  }

  // 直接驱动活跃 DOM <img> 加载（浏览器最高优先级，绝不被后台队列阻塞、不被 GC 回收）
  function loadActivePhoto(idx, forceRetry) {
    if (!networkStarted || idx < 0 || idx >= items.length) return;
    var entry = imgEntries[idx];
    if (!entry) return;

    if (!forceRetry) {
      if (entry.domLoaded && entry.img.dataset.realSrc === '1' && entry.img.complete && entry.img.naturalWidth > 0) {
        entry.shell.classList.add('is-loaded');
        return;
      }
      if (entry.domLoading) return;
    }

    clearEntryTimers(entry);
    entry.domLoading = true;
    entry.domLoaded = false;

    var baseSrc = items[idx].src;
    var useRetry = forceRetry || entry.retries > 0;
    var reqSrc = useRetry ? (baseSrc + '?r=' + Math.max(1, entry.retries)) : baseSrc;

    var isCurrent = idx === currentIndex;
    try {
      entry.img.fetchPriority = isCurrent ? 'high' : 'auto';
    } catch (e) {}

    entry.img.dataset.realSrc = '1';
    entry.img.src = reqSrc;

    // 已经命中本地磁盘/内存缓存时瞬间完成
    if (entry.img.complete && entry.img.naturalWidth > 0) {
      onActivePhotoLoaded(idx);
      return;
    }

    // 超时看门狗：国内连海外偶发 TCP 卡死时主动断开重连，绝不永久停在模糊占位
    var timeoutMs = isCurrent ? 6000 : 10000;
    entry.watchdog = setTimeout(function () {
      if (entry.domLoaded || !entry.domLoading) return;
      entry.domLoading = false;
      if (!isInActiveWindow(idx) && !exitingSet[idx]) return;
      entry.retries++;
      if (isCurrent || entry.retries <= 6) {
        // 先清空触发中止旧连接，下一帧重新拉取
        entry.img.dataset.realSrc = '0';
        entry.img.src = entry.placeholderSrc;
        entry.retryTimer = setTimeout(function () {
          if (isInActiveWindow(idx)) loadActivePhoto(idx, true);
        }, isCurrent ? 250 : Math.min(2000, 500 * entry.retries));
      }
    }, timeoutMs);
  }

  function onActivePhotoLoaded(idx) {
    var entry = imgEntries[idx];
    if (!entry || entry.img.dataset.realSrc !== '1') return;
    if (entry.img.naturalWidth <= 0) return;

    clearEntryTimers(entry);
    entry.domLoading = false;
    entry.domLoaded = true;
    entry.retries = 0;
    prefetchedMap[idx] = true;

    var ratio = entry.img.naturalWidth / Math.max(1, entry.img.naturalHeight);
    if (ratio > 1.08) entry.shell.classList.add('is-landscape');
    else if (ratio < 0.66) entry.shell.classList.add('is-tall');
    entry.shell.classList.add('is-loaded');

    if (!entry.counted) {
      entry.counted = true;
      loadedPhotosCount++;
    }
    if (idx === 0) markFirstPhotoReady();
    if (loadedPhotosCount >= 3) warmAudioOnce();
    if (firstPhotoReady) pumpBytePrefetch();
  }

  function onActivePhotoError(idx) {
    var entry = imgEntries[idx];
    if (!entry || entry.img.dataset.realSrc !== '1') return;
    clearEntryTimers(entry);
    entry.domLoading = false;
    entry.domLoaded = false;

    if (!isInActiveWindow(idx)) return;
    entry.retries++;
    var isCurrent = idx === currentIndex;
    if (isCurrent || entry.retries <= 6) {
      var delay = isCurrent ? Math.min(2500, 550 * entry.retries) : Math.min(3500, 900 * entry.retries);
      entry.retryTimer = setTimeout(function () {
        if (isInActiveWindow(idx)) loadActivePhoto(idx, true);
      }, delay);
    }
  }

  // 远离当前视窗时回收解码位图，保持手机内存恒定在 6–7 张以内，绝不触发 iOS 显存限流
  function recycleFarPhoto(idx) {
    var entry = imgEntries[idx];
    if (!entry || exitingSet[idx]) return;
    if (entry.img.dataset.realSrc !== '1' && !entry.domLoading) return;
    clearEntryTimers(entry);
    entry.domLoading = false;
    entry.domLoaded = false;
    entry.img.dataset.realSrc = '0';
    entry.shell.classList.remove('is-loaded');
    entry.img.src = entry.placeholderSrc;
  }

  function syncActivePhotos() {
    if (!networkStarted) return;

    // 阶段 0：首图就绪前只全力加载当前首张，零分流
    if (!firstPhotoReady && currentIndex === 0) {
      loadActivePhoto(0, false);
      return;
    }

    // 当前页永远最优先、无条件立即加载
    if (currentIndex < items.length) {
      loadActivePhoto(currentIndex, false);
    }
    // 接着加载紧邻可见堆叠与上一张
    var near = [currentIndex + 1, currentIndex + 2, currentIndex + 3, currentIndex + 4, currentIndex - 1];
    for (var n = 0; n < near.length; n++) {
      var idx = near[n];
      if (idx >= 0 && idx < items.length) {
        loadActivePhoto(idx, false);
      }
    }
    // 回收远离当前视窗的已解码位图
    for (var i = 0; i < items.length; i++) {
      if (i < currentIndex - 2 || i > currentIndex + STACK_SLOTS.length + 1) {
        recycleFarPhoto(i);
      }
    }
  }

  // 后台纯字节预热：用 fetch() 把压缩态 ~50KB WebP 写入磁盘/SW 缓存，不占用 GPU 解码内存
  function prefetchBytes(idx) {
    if (idx < 0 || idx >= items.length || prefetchedMap[idx] || prefetchingMap[idx]) return;
    if (typeof window.fetch !== 'function') return;

    prefetchingMap[idx] = true;
    activePrefetches++;

    var controller = typeof window.AbortController === 'function' ? new AbortController() : null;
    var timer = setTimeout(function () {
      if (controller) {
        try { controller.abort(); } catch (e) {}
      }
    }, 10000);

    var opts = { credentials: 'same-origin' };
    if (controller) opts.signal = controller.signal;

    fetch(items[idx].src, opts)
      .then(function (res) {
        if (res && res.ok) {
          return res.arrayBuffer().then(function () {
            prefetchedMap[idx] = true;
          });
        }
      })
      .catch(function () {})
      .then(function () {
        clearTimeout(timer);
        delete prefetchingMap[idx];
        activePrefetches = Math.max(0, activePrefetches - 1);
        pumpBytePrefetch();
      });
  }

  function pumpBytePrefetch() {
    if (!networkStarted || !firstPhotoReady) return;
    while (activePrefetches < MAX_BYTE_PREFETCH) {
      var target = -1;
      for (var j = currentIndex + 1; j < items.length; j++) {
        if (!prefetchedMap[j] && !prefetchingMap[j]) {
          target = j;
          break;
        }
      }
      if (target === -1) {
        for (var k = 0; k < currentIndex; k++) {
          if (!prefetchedMap[k] && !prefetchingMap[k]) {
            target = k;
            break;
          }
        }
      }
      if (target === -1) break;
      prefetchBytes(target);
    }
  }

  function createDecorations(style) {
    if (style === 'polaroid-tape' || style === 'glossy-tape') {
      return '<span class="washi-tape" aria-hidden="true"></span>';
    }
    if (style === 'filmstrip') {
      return (
        '<span class="film-sprockets film-sprockets-a" aria-hidden="true"></span>' +
        '<span class="film-sprockets film-sprockets-b" aria-hidden="true"></span>'
      );
    }
    if (style === 'deckled-clip') {
      return (
        '<span class="kraft-scrap" aria-hidden="true"></span>' +
        '<svg class="paperclip-svg" viewBox="0 0 24 46" fill="none" aria-hidden="true">' +
          '<path d="M16.5 14V31.5C16.5 36.2 12.8 40 8.2 40C3.8 40 2 36.6 2 32.2V11.5C2 6.2 6.2 2 11.4 2C16.6 2 20.6 6.2 20.6 11.5V29.5" ' +
          'stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"/>' +
        '</svg>'
      );
    }
    return '';
  }

  function buildDeck() {
    deckStage.innerHTML = '';
    itemEls = [];
    imgEntries = [];

    for (var i = 0; i < items.length; i++) {
      (function (idx) {
        var item = items[idx];

        var el = document.createElement('div');
        el.className = 'deck-item style-' + item.style;
        el.dataset.index = String(idx);

        var shell = document.createElement('div');
        shell.className = 'print-shell';
        shell.innerHTML = createDecorations(item.style);

        var wrap = document.createElement('div');
        wrap.className = 'print-photo-wrap';
        if (item.lqip) {
          wrap.style.backgroundImage = 'url("' + item.lqip + '")';
        }

        var img = document.createElement('img');
        img.className = 'print-img';
        img.alt = '';
        img.draggable = false;
        img.decoding = 'async';
        img.dataset.realSrc = '0';

        var placeholderSrc = TRANSPARENT_PX;
        if (item.w && item.h) {
          var initRatio = item.w / Math.max(1, item.h);
          if (initRatio > 1.08) shell.classList.add('is-landscape');
          else if (initRatio < 0.66) shell.classList.add('is-tall');
          img.width = item.w;
          img.height = item.h;
          img.style.aspectRatio = item.w + ' / ' + item.h;
          placeholderSrc = makeRatioSvg(item.w, item.h);
          img.src = placeholderSrc;
        }

        var entry = {
          img: img,
          shell: shell,
          placeholderSrc: placeholderSrc,
          domLoading: false,
          domLoaded: false,
          counted: false,
          retries: 0,
          watchdog: null,
          retryTimer: null
        };

        img.addEventListener('load', function () {
          onActivePhotoLoaded(idx);
        });
        img.addEventListener('error', function () {
          onActivePhotoError(idx);
        });

        wrap.appendChild(img);

        if (item.style === 'darkroom-proof' || item.style === 'glossy-tape' || item.style === 'raw-print') {
          var gloss = document.createElement('span');
          gloss.className = 'print-gloss';
          gloss.setAttribute('aria-hidden', 'true');
          wrap.appendChild(gloss);
        }

        var dim = document.createElement('span');
        dim.className = 'print-dim';
        dim.setAttribute('aria-hidden', 'true');
        wrap.appendChild(dim);

        shell.appendChild(wrap);
        el.appendChild(shell);
        deckStage.appendChild(el);
        itemEls.push(el);
        imgEntries.push(entry);
      })(i);
    }
  }

  // ============================================================
  // 3. 视窗化叠放布局（仅当前 4 张可见卡占用 GPU 图层）
  // ============================================================
  function getStackTransform(idx, stackPos) {
    var item = items[idx];
    var slot = STACK_SLOTS[Math.min(stackPos, STACK_SLOTS.length - 1)];
    var tx = stackPos === 0 ? item.restX : slot.x;
    var ty = stackPos === 0 ? item.restY : slot.y;
    var rot = stackPos === 0 ? item.angle : item.angle + slot.extraRot;
    return 'translate3d(' + tx + 'px, ' + ty + 'px, 0) rotate(' + rot.toFixed(2) + 'deg) scale(' + slot.scale + ')';
  }

  function resetParallax() {
    if (!sceneParallax) return;
    sceneParallax.classList.remove('is-dragging');
    sceneParallax.style.transform = 'translate3d(0, 0, 0)';
  }

  function syncFinaleState() {
    var isFinale = currentIndex >= FINALE_INDEX;
    finaleStage.classList.toggle('is-visible', isFinale);
    finaleStage.setAttribute('aria-hidden', isFinale ? 'false' : 'true');
    finaleCanvas.classList.toggle('is-visible', isFinale);

    if (isFinale) {
      fireworks.start();
    } else {
      fireworks.stop();
    }

    if (navPrev) navPrev.classList.toggle('is-disabled', currentIndex <= 0);
    if (navNext) navNext.classList.toggle('is-disabled', currentIndex >= FINALE_INDEX);
  }

  function layoutStack(skipIndex) {
    for (var i = 0; i < items.length; i++) {
      if (i === skipIndex || exitingSet[i]) continue;

      var el = itemEls[i];
      el.classList.remove('is-dragging', 'is-top', 'is-under-1', 'is-under-2', 'is-under-3');

      var stackPos = i - currentIndex;
      if (stackPos >= 0 && stackPos < STACK_SLOTS.length) {
        var slot = STACK_SLOTS[stackPos];
        el.classList.add('is-mounted');
        if (stackPos === 0) el.classList.add('is-top');
        else el.classList.add('is-under-' + stackPos);

        el.style.zIndex = String(slot.z);
        el.style.opacity = String(slot.opacity);
        el.style.transform = getStackTransform(i, stackPos);
      } else if (stackPos === STACK_SLOTS.length) {
        // 预热底部的下一张缓冲卡（透明就位，滑入时动画零跳变）
        el.classList.add('is-mounted');
        el.style.zIndex = '5';
        el.style.opacity = '0';
        el.style.transform = 'translate3d(0px, 32px, 0) rotate(' + items[i].angle + 'deg) scale(0.81)';
      } else {
        // 其余 30+ 张移出 GPU 合成树，极大降低手机显存占用
        el.classList.remove('is-mounted');
        el.style.zIndex = '1';
        el.style.opacity = '0';
      }
    }

    resetParallax();
    applySeasonBackdrop(currentIndex);
    syncFinaleState();
    syncActivePhotos();
    pumpBytePrefetch();
  }

  function flingNext(vx, vy) {
    if (currentIndex >= FINALE_INDEX) return;
    markFirstPhotoReady();

    var oldIdx = currentIndex;
    var outgoingEl = itemEls[oldIdx];
    clearTimeout(exitingTimers[oldIdx]);
    exitingSet[oldIdx] = true;

    var flyX = typeof vx === 'number' ? vx : -Math.min(window.innerWidth * 0.72, 420);
    var flyY = typeof vy === 'number' ? vy : -Math.min(window.innerHeight * 0.36, 240);
    var flyRot = items[oldIdx].angle + (flyX >= 0 ? 14 : -14);

    outgoingEl.classList.remove('is-dragging', 'is-top', 'is-under-1', 'is-under-2', 'is-under-3');
    outgoingEl.classList.add('is-mounted');
    outgoingEl.style.zIndex = '42';
    outgoingEl.style.transform = 'translate3d(' + flyX.toFixed(0) + 'px, ' + flyY.toFixed(0) + 'px, 0) rotate(' + flyRot.toFixed(1) + 'deg) scale(0.92)';
    outgoingEl.style.opacity = '0';

    currentIndex = oldIdx + 1;
    layoutStack(oldIdx);

    exitingTimers[oldIdx] = setTimeout(function () {
      delete exitingSet[oldIdx];
      if (oldIdx < currentIndex) {
        outgoingEl.classList.remove('is-mounted');
        outgoingEl.style.zIndex = '1';
        if (oldIdx < currentIndex - 2) {
          recycleFarPhoto(oldIdx);
        }
      }
    }, 480);
  }

  function pullPrev() {
    if (currentIndex <= 0) return;

    var prevIdx = currentIndex - 1;
    var incomingEl = itemEls[prevIdx];
    clearTimeout(exitingTimers[prevIdx]);
    delete exitingSet[prevIdx];

    incomingEl.classList.add('no-transition', 'is-mounted');
    incomingEl.style.zIndex = '42';
    incomingEl.style.opacity = '0';
    incomingEl.style.transform = 'translate3d(-110px, -140px, 0) rotate(' + (items[prevIdx].angle - 12) + 'deg) scale(0.95)';
    incomingEl.offsetWidth;
    incomingEl.classList.remove('no-transition');

    currentIndex = prevIdx;
    layoutStack(-1);
  }

  function replayFromStart() {
    Object.keys(exitingTimers).forEach(function (k) {
      clearTimeout(exitingTimers[k]);
    });
    exitingSet = {};
    currentIndex = 0;
    layoutStack(-1);
  }

  if (finaleReplay) {
    finaleReplay.addEventListener('click', function (e) {
      e.stopPropagation();
      tryAutoStartBgm();
      replayFromStart();
    });
  }

  // ============================================================
  // 4. 2D 实体相片拎起拖拽 + 跨年夜空轻触放烟花
  // ============================================================
  var dragging = false;
  var startX = 0;
  var startY = 0;
  var startTime = 0;
  var curDx = 0;
  var curDy = 0;

  function isControl(target) {
    return Boolean(target.closest('button'));
  }

  function onStart(x, y, target) {
    if (isControl(target)) return;
    dragging = true;
    startX = x;
    startY = y;
    startTime = Date.now();
    curDx = 0;
    curDy = 0;
  }

  function onMove(x, y) {
    if (!dragging) return;
    curDx = x - startX;
    curDy = y - startY;

    if (currentIndex >= FINALE_INDEX) return;

    var dist = Math.sqrt(curDx * curDx + curDy * curDy);
    if (dist < 6) return;

    var topItem = items[currentIndex];
    var topEl = itemEls[currentIndex];

    var isStartBack = currentIndex === 0 && (
      (curDx > 0 && Math.abs(curDx) > Math.abs(curDy) * 1.15) ||
      (curDy > 0 && Math.abs(curDy) > Math.abs(curDx) * 1.25)
    );
    var effDx = isStartBack ? curDx * 0.25 : curDx;
    var effDy = isStartBack ? curDy * 0.25 : curDy;

    var dragRot = topItem.angle + Math.max(-16, Math.min(16, effDx * 0.048));
    var liftScale = 1 + Math.min(0.025, dist * 0.00018);
    var tx = topItem.restX + effDx;
    var ty = topItem.restY + effDy;

    topEl.classList.add('is-dragging');
    topEl.style.zIndex = '40';
    topEl.style.transform = 'translate3d(' + tx.toFixed(1) + 'px, ' + ty.toFixed(1) + 'px, 0) rotate(' + dragRot.toFixed(2) + 'deg) scale(' + liftScale.toFixed(4) + ')';

    if (sceneParallax) {
      var px = Math.max(-14, Math.min(14, -effDx * 0.038));
      var py = Math.max(-14, Math.min(14, -effDy * 0.038));
      sceneParallax.classList.add('is-dragging');
      sceneParallax.style.transform = 'translate3d(' + px.toFixed(1) + 'px, ' + py.toFixed(1) + 'px, 0)';
    }

    if (!isStartBack && currentIndex + 1 < items.length) {
      var nextIdx = currentIndex + 1;
      var nextItem = items[nextIdx];
      var nextEl = itemEls[nextIdx];
      var p = Math.min(1, dist / 180);
      var s1 = STACK_SLOTS[1];
      var nx = s1.x + (nextItem.restX - s1.x) * p;
      var ny = s1.y + (nextItem.restY - s1.y) * p;
      var ns = s1.scale + (1 - s1.scale) * p;
      var nr = nextItem.angle + s1.extraRot * (1 - p);
      nextEl.classList.add('is-dragging');
      nextEl.style.transform = 'translate3d(' + nx.toFixed(1) + 'px, ' + ny.toFixed(1) + 'px, 0) rotate(' + nr.toFixed(2) + 'deg) scale(' + ns.toFixed(4) + ')';
    }
  }

  function onEnd(x, y, cancelled) {
    if (!dragging) return;
    dragging = false;

    if (cancelled) {
      layoutStack(-1);
      return;
    }

    var dx = x - startX;
    var dy = y - startY;
    var elapsed = Math.max(1, Date.now() - startTime);
    var dist = Math.sqrt(dx * dx + dy * dy);
    var velocity = dist / elapsed;

    tryAutoStartBgm();

    if (currentIndex >= FINALE_INDEX) {
      if (dist < 14 && elapsed < 450) {
        var fRect = tabletop.getBoundingClientRect();
        fireworks.burst(x - fRect.left, y - fRect.top, 0.95 + Math.random() * 0.25);
        return;
      }
      var backFromFinale =
        (dx > 55 && Math.abs(dx) > Math.abs(dy) * 1.1) ||
        (dy > 68 && Math.abs(dy) > Math.abs(dx) * 1.15);
      if (backFromFinale) {
        pullPrev();
      }
      return;
    }

    if (dist < 12 && elapsed < 420) {
      var rect = tabletop.getBoundingClientRect();
      var relX = (x - rect.left) / rect.width;
      if (relX < 0.3) {
        if (currentIndex > 0) pullPrev();
      } else {
        flingNext();
      }
      return;
    }

    var passedThreshold = dist > 68 || (dist > 28 && velocity > 0.38);
    if (!passedThreshold) {
      layoutStack(-1);
      return;
    }

    var isBackGesture =
      (dx > 50 && Math.abs(dx) > Math.abs(dy) * 1.15) ||
      (dy > 62 && Math.abs(dy) > Math.abs(dx) * 1.25);

    if (isBackGesture) {
      if (currentIndex > 0) {
        pullPrev();
      } else {
        layoutStack(-1);
      }
    } else {
      var scaleOut = Math.max(window.innerWidth, window.innerHeight) * 0.78 / Math.max(1, dist);
      flingNext(dx * scaleOut, dy * scaleOut);
    }
  }

  if (window.PointerEvent) {
    tabletop.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      onStart(e.clientX, e.clientY, e.target);
    });
    tabletop.addEventListener('pointermove', function (e) {
      onMove(e.clientX, e.clientY);
    });
    tabletop.addEventListener('pointerup', function (e) {
      onEnd(e.clientX, e.clientY, false);
    });
    tabletop.addEventListener('pointercancel', function (e) {
      onEnd(e.clientX, e.clientY, true);
    });
  } else {
    tabletop.addEventListener('touchstart', function (e) {
      if (!e.touches.length) return;
      onStart(e.touches[0].clientX, e.touches[0].clientY, e.target);
    }, { passive: true });
    tabletop.addEventListener('touchmove', function (e) {
      if (!e.touches.length) return;
      onMove(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: true });
    tabletop.addEventListener('touchend', function (e) {
      var t = e.changedTouches[0];
      onEnd(t ? t.clientX : startX, t ? t.clientY : startY, false);
    });
    tabletop.addEventListener('touchcancel', function () {
      onEnd(startX, startY, true);
    });
  }

  window.addEventListener('wheel', function (e) {
    var now = Date.now();
    if (now < wheelLockUntil) return;
    var primary = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    if (Math.abs(primary) < 24) return;
    wheelLockUntil = now + 560;
    tryAutoStartBgm();
    if (primary > 0) flingNext();
    else pullPrev();
  }, { passive: true });

  window.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight' || e.key === ' ') {
      e.preventDefault();
      tryAutoStartBgm();
      flingNext();
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      e.preventDefault();
      tryAutoStartBgm();
      pullPrev();
    } else if (e.key === 'm' || e.key === 'M') {
      userToggledBgm = true;
      bgm.toggle().catch(function () {});
    }
  });

  if (navPrev) {
    navPrev.addEventListener('click', function (e) {
      e.stopPropagation();
      tryAutoStartBgm();
      pullPrev();
    });
  }

  if (navNext) {
    navNext.addEventListener('click', function (e) {
      e.stopPropagation();
      tryAutoStartBgm();
      flingNext();
    });
  }

  // 启动：0ms 立即挂载首帧内联占位与结构，让微信顶部进度条在 window.onload 瞬间走完
  buildSeasonLayers();
  buildDeck();
  layoutStack(-1);

  function startNetworkPipeline() {
    if (networkStarted) return;
    networkStarted = true;
    var firstSeasonId = (items[0].season || seasons[0]).id;
    ensureSeasonLoaded(firstSeasonId);
    syncActivePhotos();
    // 弱网兜底定时器：确保即便首图较慢，后续背景与音频也不会停摆
    setTimeout(markFirstPhotoReady, 1000);
    setTimeout(warmAudioOnce, 2200);
  }

  // 在 window.onload 完成后的下一帧启动图片网络拉取，避免任何外链图片拖慢微信加载进度条
  if (document.readyState === 'complete') {
    setTimeout(startNetworkPipeline, 0);
  } else {
    window.addEventListener('load', function () {
      setTimeout(startNetworkPipeline, 0);
    }, { once: true });
    // 极端兜底：防止某些 WebView 延迟触发 load
    setTimeout(startNetworkPipeline, 250);
  }

  // 网络恢复或微信切回前台时，自动唤醒尚未清晰显示的当前相片与季节背景
  function healVisibleSlide() {
    if (!networkStarted) return;
    ensureSeasonLoaded(activeSeasonId);
    if (currentIndex < items.length) {
      var cur = imgEntries[currentIndex];
      if (cur && !cur.domLoaded) {
        loadActivePhoto(currentIndex, true);
      }
    }
    syncActivePhotos();
    pumpBytePrefetch();
  }
  window.addEventListener('online', healVisibleSlide);
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) healVisibleSlide();
  });

  // 二次打开 0ms 秒开：首屏稳定后再静默注册 Service Worker 离线缓存
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    window.addEventListener('load', function () {
      setTimeout(function () {
        navigator.serviceWorker.register('./sw.js').catch(function () {});
      }, 1800);
    });
  }
})();
