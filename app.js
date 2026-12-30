/**
 * ============================================================
 *  四季实景 + 实体叠放相片画廊 + 电影感新年收尾引擎 (app.js)
 *  - 非循环：翻到最后几张时底层相片堆自然变薄
 *  - 全部翻完后平滑溶入跨年夜空、绽放香槟金垂柳烟花与「2027 · 新年快乐」
 *  - 支持轻触夜空随手点亮烟花、右滑/左键返回最后一张、轻点底标重温
 * ============================================================
 */

(function () {
  'use strict';

  var cfg = window.GALLERY_CONFIG || {};
  var rawPhotos = Array.isArray(cfg.photos) ? cfg.photos : [];
  if (!rawPhotos.length) return;

  var DEFAULT_SEASONS = [
    { id: 'spring', bg: 'assets/seasons/spring.jpg', tone: 'light', themeColor: '#e9d8d4' },
    { id: 'summer', bg: 'assets/seasons/summer.jpg', tone: 'dark',  themeColor: '#24586a' },
    { id: 'autumn', bg: 'assets/seasons/autumn.jpg', tone: 'dark',  themeColor: '#664928' },
    { id: 'winter', bg: 'assets/seasons/winter.jpg', tone: 'dark',  themeColor: '#223044' },
    { id: 'nye',    bg: 'assets/seasons/nye.jpg',    tone: 'dark',  themeColor: '#101626' }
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

  // 叠放层级几何：底层露出后续未翻看的最多 3 张相片
  var STACK_SLOTS = [
    { x:   0, y:   0, scale: 1.00, extraRot:  0.0, opacity: 1.00, brightness: 1.00, z: 30 },
    { x:  12, y:  11, scale: 0.94, extraRot:  3.4, opacity: 0.95, brightness: 0.92, z: 22 },
    { x: -13, y:  18, scale: 0.89, extraRot: -4.1, opacity: 0.86, brightness: 0.84, z: 16 },
    { x:   8, y:  25, scale: 0.84, extraRot:  4.8, opacity: 0.70, brightness: 0.76, z: 10 }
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
      restY: (typeof entry === 'object' && typeof entry.restY === 'number') ? entry.restY : preset.restY
    };
  });

  var FINALE_INDEX = items.length; // 非循环：翻完最后一张进入新年快乐收尾页

  var tabletop = document.getElementById('tabletop');
  var sceneParallax = document.getElementById('scene-parallax');
  var sceneA = document.getElementById('scene-a');
  var sceneB = document.getElementById('scene-b');
  var deckStage = document.getElementById('deck-stage');
  var vinylBtn = document.getElementById('vinyl-btn');
  var navPrev = document.getElementById('nav-prev');
  var navNext = document.getElementById('nav-next');
  var metaThemeColor = document.getElementById('meta-theme-color');
  var finaleCanvas = document.getElementById('finale-canvas');
  var finaleStage = document.getElementById('finale-stage');
  var finaleReplay = document.getElementById('finale-replay');

  var currentIndex = 0;
  var activeSceneSlot = 'a';
  var wheelLockUntil = 0;
  var userToggledBgm = false;
  var exitingTimers = {};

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

  // 黑胶音乐引擎
  var bgm = new window.BgmEngine({
    src: cfg.bgm || '',
    startTime: typeof cfg.bgmStart === 'number' ? cfg.bgmStart : 0
  });
  if (bgm.ensureCustomAudio) bgm.ensureCustomAudio();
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
  // 1. 四季实景背景预加载与无缝交叉溶解
  // ============================================================
  var preloadedScenes = {};
  function preloadSeasonBg(url) {
    if (!url || preloadedScenes[url]) return;
    preloadedScenes[url] = true;
    var im = new Image();
    im.src = url;
  }

  function applySeasonBackdrop(idx) {
    var seasonObj = idx >= FINALE_INDEX ? nyeSeason : (items[idx].season || seasons[0]);
    var tone = seasonObj.tone === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-tone', tone);
    if (metaThemeColor && seasonObj.themeColor) {
      metaThemeColor.setAttribute('content', seasonObj.themeColor);
    }

    // 预加载下一张对应季节背景（翻到倒数几张时提前预热跨年夜空背景）
    if (idx + 1 < items.length) {
      preloadSeasonBg(items[idx + 1].season.bg);
    } else if (idx >= items.length - 3) {
      preloadSeasonBg(nyeSeason.bg);
    }

    var targetBg = seasonObj.bg;
    var outgoing = activeSceneSlot === 'a' ? sceneA : sceneB;
    var incoming = activeSceneSlot === 'a' ? sceneB : sceneA;

    if (outgoing.getAttribute('data-src') === targetBg) return;

    function reveal() {
      incoming.classList.add('is-visible');
      outgoing.classList.remove('is-visible');
      activeSceneSlot = activeSceneSlot === 'a' ? 'b' : 'a';
    }

    incoming.setAttribute('data-src', targetBg);
    incoming.onload = reveal;
    incoming.src = targetBg;
    if (incoming.complete && incoming.naturalWidth > 0) {
      reveal();
    }
  }

  // ============================================================
  // 2. 构建相片堆 DOM（含弱网渐进按需加载）
  // ============================================================
  var itemEls = [];
  var imgRefs = [];

  function hydratePhoto(idx) {
    if (idx < 0 || idx >= items.length) return;
    var entry = imgRefs[idx];
    if (!entry || entry.hydrated) return;
    entry.hydrated = true;
    entry.img.src = items[idx].src;
    if (entry.img.complete && entry.img.naturalWidth > 0) {
      entry.markLoaded();
    }
  }

  function hydrateAround(centerIdx) {
    var start = Math.max(0, centerIdx - 1);
    var end = Math.min(items.length - 1, centerIdx + 4);
    for (var k = start; k <= end; k++) {
      hydratePhoto(k);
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
    imgRefs = [];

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

        var img = document.createElement('img');
        img.className = 'print-img';
        img.alt = '';
        img.draggable = false;
        img.decoding = idx === 0 ? 'sync' : 'async';
        if (idx === 0) img.setAttribute('fetchpriority', 'high');

        function markLoaded() {
          var ratio = img.naturalWidth / Math.max(1, img.naturalHeight);
          if (ratio > 1.08) {
            shell.classList.add('is-landscape');
          } else if (ratio < 0.66) {
            shell.classList.add('is-tall');
          }
          shell.classList.add('is-loaded');
        }
        img.addEventListener('load', markLoaded);

        wrap.appendChild(img);

        if (item.style === 'darkroom-proof' || item.style === 'glossy-tape' || item.style === 'raw-print') {
          var gloss = document.createElement('span');
          gloss.className = 'print-gloss';
          gloss.setAttribute('aria-hidden', 'true');
          wrap.appendChild(gloss);
        }

        shell.appendChild(wrap);
        el.appendChild(shell);
        deckStage.appendChild(el);
        itemEls.push(el);
        imgRefs.push({ img: img, markLoaded: markLoaded, hydrated: false });
      })(i);
    }
  }

  // ============================================================
  // 3. 非循环叠放布局 & 新年快乐收尾状态同步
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
      if (i === skipIndex) continue;

      var el = itemEls[i];
      el.classList.remove('is-dragging', 'is-top');

      if (i < currentIndex) {
        // 已经翻过的照片静静收起，不再循环回到牌底
        el.style.zIndex = '1';
        el.style.opacity = '0';
        el.style.filter = 'none';
        el.style.transform = 'translate3d(-140px, -180px, 0) rotate(' + (items[i].angle - 12) + 'deg) scale(0.9)';
        continue;
      }

      var stackPos = i - currentIndex;
      if (stackPos < STACK_SLOTS.length) {
        var slot = STACK_SLOTS[stackPos];
        if (stackPos === 0) el.classList.add('is-top');
        el.style.zIndex = String(slot.z);
        el.style.opacity = String(slot.opacity);
        el.style.filter = slot.brightness < 1 ? 'brightness(' + slot.brightness + ')' : 'none';
        el.style.transform = getStackTransform(i, stackPos);
      } else {
        el.style.zIndex = '2';
        el.style.opacity = '0';
        el.style.filter = 'brightness(0.75)';
        el.style.transform = 'translate3d(0px, 34px, 0) rotate(' + items[i].angle + 'deg) scale(0.82)';
      }
    }

    resetParallax();
    hydrateAround(currentIndex);
    applySeasonBackdrop(currentIndex);
    syncFinaleState();
  }

  function flingNext(vx, vy) {
    if (currentIndex >= FINALE_INDEX) return;

    var oldIdx = currentIndex;
    var outgoingEl = itemEls[oldIdx];
    clearTimeout(exitingTimers[oldIdx]);

    var flyX = typeof vx === 'number' ? vx : -Math.min(window.innerWidth * 0.72, 420);
    var flyY = typeof vy === 'number' ? vy : -Math.min(window.innerHeight * 0.38, 260);
    var flyRot = items[oldIdx].angle + (flyX >= 0 ? 15 : -15);

    outgoingEl.classList.remove('is-dragging', 'is-top');
    outgoingEl.style.zIndex = '42';
    outgoingEl.style.filter = 'none';
    outgoingEl.style.transform = 'translate3d(' + flyX.toFixed(0) + 'px, ' + flyY.toFixed(0) + 'px, 0) rotate(' + flyRot.toFixed(1) + 'deg) scale(0.92)';
    outgoingEl.style.opacity = '0';

    currentIndex = oldIdx + 1;
    layoutStack(oldIdx);

    exitingTimers[oldIdx] = setTimeout(function () {
      if (oldIdx < currentIndex) {
        outgoingEl.style.zIndex = '1';
      }
    }, 520);
  }

  function pullPrev() {
    if (currentIndex <= 0) return;

    var prevIdx = currentIndex - 1;
    var incomingEl = itemEls[prevIdx];
    clearTimeout(exitingTimers[prevIdx]);

    incomingEl.classList.add('no-transition');
    incomingEl.style.zIndex = '42';
    incomingEl.style.opacity = '0';
    incomingEl.style.filter = 'none';
    incomingEl.style.transform = 'translate3d(-120px, -160px, 0) rotate(' + (items[prevIdx].angle - 13) + 'deg) scale(0.95)';
    incomingEl.offsetWidth;
    incomingEl.classList.remove('no-transition');

    currentIndex = prevIdx;
    layoutStack(-1);
  }

  function replayFromStart() {
    Object.keys(exitingTimers).forEach(function (k) {
      clearTimeout(exitingTimers[k]);
    });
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

    // 收尾页不拖拽相片，仅等待释放判断（向右/向下滑回第 28 张，轻触放烟花）
    if (currentIndex >= FINALE_INDEX) return;

    var dist = Math.sqrt(curDx * curDx + curDy * curDy);
    if (dist < 6) return;

    var topItem = items[currentIndex];
    var topEl = itemEls[currentIndex];

    // 第一张向右/向下拉动时增加柔和边界阻尼（提示已是第一张）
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
      var px = Math.max(-16, Math.min(16, -effDx * 0.045));
      var py = Math.max(-16, Math.min(16, -effDy * 0.045));
      sceneParallax.classList.add('is-dragging');
      sceneParallax.style.transform = 'translate3d(' + px.toFixed(1) + 'px, ' + py.toFixed(1) + 'px, 0)';
    }

    // 若还有下一张实体照片，随拖拽轻轻上浮预备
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
      nextEl.style.filter = 'brightness(' + (s1.brightness + (1 - s1.brightness) * p).toFixed(3) + ')';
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

    // 收尾页交互：轻触夜空绽放香槟金烟花；向右/向下滑动可抽回最后一张照片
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

    // 轻触切页（左 30% 上一张，右 70% 下一张）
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
    wheelLockUntil = now + 620;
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

  // 启动并初始化首张季节实景背景
  buildDeck();
  var firstSeason = items[0].season || seasons[0];
  sceneA.setAttribute('data-src', firstSeason.bg);
  sceneA.src = firstSeason.bg;
  layoutStack(-1);
})();
