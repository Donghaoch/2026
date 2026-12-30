/**
 * ============================================================
 *  跨年电影感「香槟金垂柳烟花」光学粒子引擎 (fireworks.js)
 *  - 严格克制的暖香槟金 / 月光象牙配色（拒绝廉价霓虹彩虹）
 *  - 3D 球形舒展 + 柔和垂柳尾迹 + 浅景深柔光光晕
 *  - 仅在进入新年收尾页时运行，其余时间零功耗休眠
 * ============================================================
 */

(function () {
  'use strict';

  var PALETTE = [
    [255, 247, 228], // 月光暖白
    [247, 224, 178], // 浅香槟金
    [234, 192, 126], // 暖金琥珀
    [245, 214, 196], // 柔玫瑰象牙
    [222, 168, 96]   // 垂柳余烬金
  ];

  function FinaleFireworks(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = 0;
    this.height = 0;
    this.dpr = 1;
    this.active = false;
    this.rafId = null;

    this.sparks = [];
    this.flashes = [];
    this.bokeh = [];
    this.nextAutoAt = 0;

    var self = this;
    this.resize();
    window.addEventListener('resize', function () {
      self.resize();
      if (self.active) self.seedBokeh();
    }, { passive: true });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden && self.rafId) {
        cancelAnimationFrame(self.rafId);
        self.rafId = null;
      } else if (!document.hidden && self.active && !self.rafId) {
        self.loop(performance.now());
      }
    });
  }

  FinaleFireworks.prototype.resize = function () {
    var rect = this.canvas.parentElement.getBoundingClientRect();
    this.width = Math.max(1, rect.width);
    this.height = Math.max(1, rect.height);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  };

  FinaleFireworks.prototype.seedBokeh = function () {
    this.bokeh = [];
    var count = 20;
    for (var i = 0; i < count; i++) {
      var col = PALETTE[i % PALETTE.length];
      this.bokeh.push({
        x: Math.random() * this.width,
        y: Math.random() * this.height,
        r: 1.4 + Math.random() * 4.2,
        vy: -(0.06 + Math.random() * 0.14),
        vx: (Math.random() - 0.5) * 0.08,
        phase: Math.random() * Math.PI * 2,
        speed: 0.008 + Math.random() * 0.014,
        alpha: 0.08 + Math.random() * 0.22,
        col: col
      });
    }
  };

  FinaleFireworks.prototype.start = function () {
    if (this.active) return;
    this.active = true;
    this.resize();
    this.sparks = [];
    this.flashes = [];
    this.seedBokeh();

    var now = performance.now();
    this.nextAutoAt = now + 2600;

    // 优雅的开场双束垂柳金烟花（错落高低、克制舒缓）
    var self = this;
    setTimeout(function () {
      if (self.active) self.burst(self.width * 0.28, self.height * 0.26, 1.05);
    }, 320);
    setTimeout(function () {
      if (self.active) self.burst(self.width * 0.72, self.height * 0.22, 0.95);
    }, 1150);

    if (!this.rafId) {
      this.loop(now);
    }
  };

  FinaleFireworks.prototype.stop = function () {
    this.active = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.sparks = [];
    this.flashes = [];
    this.ctx.clearRect(0, 0, this.width, this.height);
  };

  // 绽放一束 35mm 电影感香槟金垂柳烟花
  FinaleFireworks.prototype.burst = function (x, y, scale) {
    if (!this.active) return;
    var s = scale || 1;
    var baseColor = PALETTE[Math.floor(Math.random() * 3)];
    var count = Math.floor(46 * s);

    // 中心柔焦微光晕
    this.flashes.push({
      x: x,
      y: y,
      r: 8,
      maxR: 84 * s,
      alpha: 0.28,
      col: baseColor
    });

    // 体积感球面星火（不同径向初速模拟三维纵深，拖出柔顺垂柳轨迹）
    for (var i = 0; i < count; i++) {
      var angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.24;
      // 球面投影分布：部分星火靠近中心、部分舒展外缘，告别呆板单圆环
      var depth = 0.42 + Math.pow(Math.random(), 0.65) * 0.72;
      var speed = (2.1 + Math.random() * 2.5) * depth * s;
      var col = Math.random() > 0.35 ? baseColor : PALETTE[Math.floor(Math.random() * PALETTE.length)];

      this.sparks.push({
        x: x,
        y: y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.35,
        drag: 0.946 + Math.random() * 0.016,
        gravity: 0.028 + Math.random() * 0.016,
        alpha: 0.85 + Math.random() * 0.15,
        decay: 0.0075 + Math.random() * 0.0065,
        width: (0.9 + Math.random() * 1.15) * s,
        twinkleOffset: Math.random() * 100,
        col: col,
        trail: [{ x: x, y: y }]
      });
    }
  };

  FinaleFireworks.prototype.frame = function (now) {
    var ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    // 1. 远景浅景深暖金光斑缓缓浮升
    for (var b = 0; b < this.bokeh.length; b++) {
      var m = this.bokeh[b];
      m.x += m.vx;
      m.y += m.vy;
      m.phase += m.speed;
      if (m.y < -16) m.y = this.height + 16;
      if (m.x < -16) m.x = this.width + 16;
      if (m.x > this.width + 16) m.x = -16;

      var a = m.alpha * (0.55 + 0.45 * Math.sin(m.phase));
      var g = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, m.r * 2.4);
      g.addColorStop(0, 'rgba(' + m.col[0] + ',' + m.col[1] + ',' + m.col[2] + ',' + a.toFixed(3) + ')');
      g.addColorStop(1, 'rgba(' + m.col[0] + ',' + m.col[1] + ',' + m.col[2] + ',0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r * 2.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. 自动节奏绽放（舒缓克制，留白给夜空呼吸）
    if (now >= this.nextAutoAt) {
      this.nextAutoAt = now + 2400 + Math.random() * 1500;
      var fx = this.width * (0.18 + Math.random() * 0.64);
      var fy = this.height * (0.14 + Math.random() * 0.28);
      this.burst(fx, fy, 0.8 + Math.random() * 0.32);
    }

    ctx.globalCompositeOperation = 'lighter';

    // 3. 绘制绽放柔光晕
    for (var f = this.flashes.length - 1; f >= 0; f--) {
      var fl = this.flashes[f];
      fl.r += (fl.maxR - fl.r) * 0.11;
      fl.alpha *= 0.92;
      if (fl.alpha < 0.008) {
        this.flashes.splice(f, 1);
        continue;
      }
      var fg = ctx.createRadialGradient(fl.x, fl.y, 0, fl.x, fl.y, fl.r);
      fg.addColorStop(0, 'rgba(' + fl.col[0] + ',' + fl.col[1] + ',' + fl.col[2] + ',' + fl.alpha.toFixed(3) + ')');
      fg.addColorStop(1, 'rgba(' + fl.col[0] + ',' + fl.col[1] + ',' + fl.col[2] + ',0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(fl.x, fl.y, fl.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. 绘制香槟金垂柳细丝轨迹
    for (var i = this.sparks.length - 1; i >= 0; i--) {
      var p = this.sparks[i];
      p.vx *= p.drag;
      p.vy = p.vy * p.drag + p.gravity;
      p.x += p.vx;
      p.y += p.vy;
      p.alpha -= p.decay;

      p.trail.push({ x: p.x, y: p.y });
      if (p.trail.length > 8) p.trail.shift();

      if (p.alpha <= 0.015) {
        this.sparks.splice(i, 1);
        continue;
      }

      var flicker = p.alpha < 0.42
        ? (0.52 + 0.48 * Math.sin(now * 0.025 + p.twinkleOffset))
        : 1;
      var curA = Math.max(0, p.alpha * flicker);

      if (p.trail.length > 1) {
        for (var t = 1; t < p.trail.length; t++) {
          var ratio = t / (p.trail.length - 1);
          var segA = curA * ratio * 0.72;
          ctx.strokeStyle = 'rgba(' + p.col[0] + ',' + p.col[1] + ',' + p.col[2] + ',' + segA.toFixed(3) + ')';
          ctx.lineWidth = p.width * (0.45 + 0.55 * ratio);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(p.trail[t - 1].x, p.trail[t - 1].y);
          ctx.lineTo(p.trail[t].x, p.trail[t].y);
          ctx.stroke();
        }
      }

      // 细微星尖余烬微光
      ctx.fillStyle = 'rgba(255, 250, 236, ' + Math.min(1, curA * 1.15).toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.width * 0.75, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalCompositeOperation = 'source-over';
  };

  FinaleFireworks.prototype.loop = function (now) {
    if (!this.active) {
      this.rafId = null;
      return;
    }
    this.frame(now);
    var self = this;
    this.rafId = requestAnimationFrame(function (t) {
      self.loop(t);
    });
  };

  window.FinaleFireworks = FinaleFireworks;
})();
