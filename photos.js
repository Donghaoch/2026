/**
 * 2026 年度照片集配置（完整 28 张原图 + 手写笔迹合成版，零白边）
 * ------------------------------------------------------------
 * 季节顺序规则：
 *   1–3   -> 冬 (winter)
 *   4–7   -> 春 (spring)
 *   8–17  -> 夏 (summer)
 *   18–23 -> 秋 (autumn)
 *   24 及以后（含后续追加照片）-> 冬 (winter)
 *
 * 视觉节奏：以纯净无边框实体相片 (raw-print) 为主，
 * 仅在少数特别契合的画面轻点胶带 / 拍立得 / 胶片 / 画框，自然松弛不死板。
 */
window.GALLERY_CONFIG = {
  title: '2026',

  // 背景音乐：薛之谦《Nothing》无损提取音轨（1.41MB）
  bgm: 'assets/audio/nothing.m4a',
  bgmStart: 0,
  autoplayOnFirstTouch: true,

  // 第 24 张及以后新增照片默认全部走冬天背景
  defaultOverflowSeason: 'winter',

  seasons: [
    { id: 'spring', bg: 'assets/seasons/spring.jpg', tone: 'light', themeColor: '#e9d8d4' },
    { id: 'summer', bg: 'assets/seasons/summer.jpg', tone: 'dark',  themeColor: '#24586a' },
    { id: 'autumn', bg: 'assets/seasons/autumn.jpg', tone: 'dark',  themeColor: '#664928' },
    { id: 'winter', bg: 'assets/seasons/winter.jpg', tone: 'dark',  themeColor: '#223044' },
    { id: 'nye',    bg: 'assets/seasons/nye.jpg',    tone: 'dark',  themeColor: '#101626' }
  ],

  photos: [
    // === 1–3：冬 ===
    { src: 'assets/photos/p01.jpg', season: 'winter', style: 'filmstrip',     angle: -2.1 },
    { src: 'assets/photos/p02.jpg', season: 'winter', style: 'raw-print',     angle:  2.4 },
    { src: 'assets/photos/p03.jpg', season: 'winter', style: 'raw-print',     angle: -2.0 },

    // === 4–7：春 ===
    { src: 'assets/photos/p04.jpg', season: 'spring', style: 'polaroid-tape', angle:  2.3 },
    { src: 'assets/photos/p05.jpg', season: 'spring', style: 'raw-print',     angle: -2.4 },
    { src: 'assets/photos/p06.jpg', season: 'spring', style: 'glossy-tape',   angle:  1.9 },
    { src: 'assets/photos/p07.jpg', season: 'spring', style: 'raw-print',     angle: -2.3 },

    // === 8–17：夏 ===
    { src: 'assets/photos/p08.jpg', season: 'summer', style: 'raw-print',     angle:  2.2 },
    { src: 'assets/photos/p09.jpg', season: 'summer', style: 'glossy-tape',   angle: -2.5 },
    { src: 'assets/photos/p10.jpg', season: 'summer', style: 'raw-print',     angle:  2.0 },
    { src: 'assets/photos/p11.jpg', season: 'summer', style: 'gallery-mat',   angle: -2.2 },
    { src: 'assets/photos/p12.jpg', season: 'summer', style: 'raw-print',     angle:  2.4 },
    { src: 'assets/photos/p13.jpg', season: 'summer', style: 'raw-print',     angle: -1.9 },
    { src: 'assets/photos/p14.jpg', season: 'summer', style: 'raw-print',     angle:  2.1 },
    { src: 'assets/photos/p15.jpg', season: 'summer', style: 'raw-print',     angle: -2.3 },
    { src: 'assets/photos/p16.jpg', season: 'summer', style: 'polaroid-tape', angle:  2.5 },
    { src: 'assets/photos/p17.jpg', season: 'summer', style: 'raw-print',     angle: -2.0 },

    // === 18–23：秋 ===
    { src: 'assets/photos/p18.jpg', season: 'autumn', style: 'polaroid-tape', angle:  2.2 },
    { src: 'assets/photos/p19.jpg', season: 'autumn', style: 'gallery-mat',   angle: -2.3 },
    { src: 'assets/photos/p20.jpg', season: 'autumn', style: 'raw-print',     angle:  2.0 },
    { src: 'assets/photos/p21.jpg', season: 'autumn', style: 'filmstrip',     angle: -2.2 },
    { src: 'assets/photos/p22.jpg', season: 'autumn', style: 'raw-print',     angle:  2.1 },
    { src: 'assets/photos/p23.jpg', season: 'autumn', style: 'deckled-clip',  angle: -2.5 },

    // === 24–36（含「照片集续」5 张 +「美食拼图」3 张）：冬 ===
    { src: 'assets/photos/p24.jpg', season: 'winter', style: 'raw-print',     angle:  2.3 },
    { src: 'assets/photos/p25.jpg', season: 'winter', style: 'raw-print',     angle: -2.0 },
    { src: 'assets/photos/p26.jpg', season: 'winter', style: 'raw-print',     angle:  2.2 },
    { src: 'assets/photos/p27.jpg', season: 'winter', style: 'glossy-tape',   angle: -2.3 },
    { src: 'assets/photos/p28.jpg', season: 'winter', style: 'glossy-tape',   angle:  2.0 },
    // 照片集续 (29–33)
    { src: 'assets/photos/p29.jpg', season: 'winter', style: 'raw-print',     angle: -2.1 },
    { src: 'assets/photos/p30.jpg', season: 'winter', style: 'raw-print',     angle:  2.2 },
    { src: 'assets/photos/p31.jpg', season: 'winter', style: 'raw-print',     angle: -1.9 },
    { src: 'assets/photos/p32.jpg', season: 'winter', style: 'raw-print',     angle:  2.1 },
    { src: 'assets/photos/p33.jpg', season: 'winter', style: 'raw-print',     angle: -2.0 },
    // 美食拼图 (34–36)
    { src: 'assets/photos/p34.jpg', season: 'winter', style: 'glossy-tape',   angle:  1.9 },
    { src: 'assets/photos/p35.jpg', season: 'winter', style: 'raw-print',     angle: -2.2 },
    { src: 'assets/photos/p36.jpg', season: 'winter', style: 'raw-print',     angle:  1.8 }
  ]
};
