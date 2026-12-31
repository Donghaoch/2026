/**
 * ============================================================
 *  2026 · 拾光纪 — 黑胶唱片 BGM 音频引擎 (audio.js)
 * ============================================================
 *  双模式支持：
 *  1. 若 memories.js 中配置了自定义 mp3 (bgm.src)，则无缝播放你的歌曲
 *  2. 若未配置 mp3，自动运行内置的 Web Audio「跨年星夜钢琴 + 暖调黑胶」
 *     氛围作曲引擎（柔音毡钢琴 + 温暖弦乐底噪 + 极轻黑胶暖意）
 * ============================================================
 */

(function () {
  'use strict';

  class BgmEngine {
    constructor(config) {
      this.config = config || {};
      this.isPlaying = false;
      this.mode = this.config.src ? 'custom' : 'ambient';
      this.ctx = null;
      this.masterGain = null;
      this.reverbNode = null;
      this.vinylNode = null;
      this.audioEl = null;
      this.schedulerTimer = null;
      this.stepIndex = 0;
      this.listeners = [];
      this.fadeTimer = null;

      // 8 小节温暖怀旧跨年和声进行 (DbMaj9 -> Eb6/9 -> Fm9 -> AbMaj7/C -> DbMaj9 -> Cm7 -> Bbm9 -> Eb9sus4)
      this.progression = [
        { bass: 49, pad: [61, 65, 68, 72, 75], melody: [80, null, 77, 75, 72, null, 75, 77] },
        { bass: 51, pad: [63, 67, 70, 72, 77], melody: [79, null, 75, 72, 70, null, 72, 75] },
        { bass: 53, pad: [60, 65, 68, 72, 75], melody: [77, null, 75, 72, 68, null, 72, 75] },
        { bass: 48, pad: [60, 63, 68, 72, 75], melody: [80, null, 79, 75, 72, null, 75, null] },
        { bass: 49, pad: [61, 65, 68, 72, 75], melody: [82, null, 80, 77, 75, null, 72, 75] },
        { bass: 48, pad: [60, 63, 67, 70, 74], melody: [79, null, 77, 75, 72, null, 70, 72] },
        { bass: 46, pad: [58, 61, 65, 68, 72], melody: [75, null, 72, 70, 68, null, 70, 72] },
        { bass: 51, pad: [58, 63, 68, 70, 75], melody: [75, null, 77, 75, 72, null, 70, null] }
      ];
    }

    onStateChange(cb) {
      this.listeners.push(cb);
    }

    emitState() {
      this.listeners.forEach((cb) => cb(this.isPlaying));
    }

    midiToFreq(midi) {
      return 440 * Math.pow(2, (midi - 69) / 12);
    }

    initContext() {
      if (this.ctx) return true;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return false;

      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.0001;
      this.masterGain.connect(this.ctx.destination);

      // 算法生成温暖的立体声音乐厅脉冲混响 (2.6 秒柔和衰减)
      this.reverbNode = this.ctx.createConvolver();
      this.reverbNode.buffer = this.createReverbImpulse(2.6, 2.8);

      const reverbGain = this.ctx.createGain();
      reverbGain.gain.value = 0.42;
      this.reverbNode.connect(reverbGain);
      reverbGain.connect(this.masterGain);

      // 极轻暖调黑胶底噪层，增强“旋转黑胶唱片”的临场温暖感
      this.startVinylWarmth();

      return true;
    }

    createReverbImpulse(duration, decay) {
      const rate = this.ctx.sampleRate;
      const length = Math.floor(rate * duration);
      const impulse = this.ctx.createBuffer(2, length, rate);

      for (let ch = 0; ch < 2; ch++) {
        const data = impulse.getChannelData(ch);
        let lp = 0;
        for (let i = 0; i < length; i++) {
          const env = Math.pow(1 - i / length, decay);
          const white = Math.random() * 2 - 1;
          // 柔化高频使混响如丝绒般温润
          lp = lp * 0.72 + white * 0.28;
          data[i] = lp * env;
        }
      }
      return impulse;
    }

    startVinylWarmth() {
      const rate = this.ctx.sampleRate;
      const length = rate * 4;
      const buf = this.ctx.createBuffer(1, length, rate);
      const data = buf.getChannelData(0);

      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        let sample = (b0 + b1 + b2) * 0.12;
        // 极低概率轻微黑胶微尘爆点
        if (Math.random() < 0.00018) {
          sample += (Math.random() - 0.5) * 0.42;
        }
        data[i] = sample;
      }

      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1150;
      filter.Q.value = 0.7;

      const gain = this.ctx.createGain();
      gain.gain.value = 0.032;

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start();
      this.vinylNode = src;
    }

    // 柔音毡钢琴单音 (Felt Piano)
    playFeltNote(midi, startTime, duration, velocity) {
      if (!this.ctx || !this.masterGain) return;
      const freq = this.midiToFreq(midi);

      const osc1 = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      osc1.type = 'sine';
      osc2.type = 'triangle';
      osc1.frequency.setValueAtTime(freq, startTime);
      osc2.frequency.setValueAtTime(freq * 2, startTime);
      osc2.detune.setValueAtTime(2.5, startTime);

      const osc2Gain = this.ctx.createGain();
      osc2Gain.gain.value = 0.11;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.min(2200, freq * 4.2), startTime);
      filter.frequency.exponentialRampToValueAtTime(Math.max(360, freq * 1.45), startTime + duration * 0.85);
      filter.Q.value = 0.6;

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.0001, startTime);
      env.gain.linearRampToValueAtTime(velocity, startTime + 0.028);
      env.gain.exponentialRampToValueAtTime(velocity * 0.36, startTime + duration * 0.45);
      env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

      osc1.connect(filter);
      osc2.connect(osc2Gain);
      osc2Gain.connect(filter);
      filter.connect(env);

      // 干声 + 丝绒混响
      env.connect(this.masterGain);
      if (this.reverbNode) env.connect(this.reverbNode);

      osc1.start(startTime);
      osc2.start(startTime);
      osc1.stop(startTime + duration + 0.08);
      osc2.stop(startTime + duration + 0.08);
    }

    // 温暖氛围弦乐铺底 (Warm Ambient Pad)
    playPadChord(notes, startTime, duration) {
      if (!this.ctx || !this.masterGain) return;

      const chordFilter = this.ctx.createBiquadFilter();
      chordFilter.type = 'lowpass';
      chordFilter.frequency.setValueAtTime(620, startTime);
      chordFilter.Q.value = 0.45;

      const chordEnv = this.ctx.createGain();
      chordEnv.gain.setValueAtTime(0.0001, startTime);
      chordEnv.gain.linearRampToValueAtTime(0.055, startTime + 1.15);
      chordEnv.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

      chordFilter.connect(chordEnv);
      chordEnv.connect(this.masterGain);
      if (this.reverbNode) chordEnv.connect(this.reverbNode);

      notes.forEach((midi, idx) => {
        const osc = this.ctx.createOscillator();
        osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(this.midiToFreq(midi), startTime);
        osc.detune.setValueAtTime((idx - 2) * 3.2, startTime);
        osc.connect(chordFilter);
        osc.start(startTime);
        osc.stop(startTime + duration + 0.12);
      });
    }

    // 星光高音清脆点缀 (Starlight Sparkle)
    playSparkle(midi, startTime) {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(this.midiToFreq(midi), startTime);

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.0001, startTime);
      env.gain.linearRampToValueAtTime(0.036, startTime + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0001, startTime + 2.4);

      osc.connect(env);
      env.connect(this.masterGain);
      if (this.reverbNode) env.connect(this.reverbNode);

      osc.start(startTime);
      osc.stop(startTime + 2.5);
    }

    scheduleNextStep() {
      if (!this.isPlaying || !this.ctx) return;

      const barIndex = Math.floor(this.stepIndex / 8) % this.progression.length;
      const beatInBar = this.stepIndex % 8;
      const bar = this.progression[barIndex];
      const now = this.ctx.currentTime + 0.06;
      const humanize = (Math.random() - 0.5) * 0.018;
      const stepSec = 0.47; // 柔缓 64 BPM 呼吸感

      // 每小节第一拍：温暖和弦铺底 + 深沉低音
      if (beatInBar === 0) {
        this.playPadChord(bar.pad.slice(0, 4), now, stepSec * 8.4);
        this.playFeltNote(bar.bass, now, stepSec * 7.5, 0.14);
      }

      // 分解和弦流动感
      if (beatInBar === 1 || beatInBar === 3 || beatInBar === 5) {
        const arpNote = bar.pad[beatInBar % bar.pad.length];
        this.playFeltNote(arpNote, now + humanize, stepSec * 3.8, 0.055);
      }

      // 主旋律柔音毡钢琴
      const mel = bar.melody[beatInBar];
      if (mel) {
        const vel = beatInBar === 0 ? 0.115 : 0.088;
        this.playFeltNote(mel, now + humanize, stepSec * 3.4, vel);
        // 偶尔在句尾轻轻缀一颗星光泛音
        if (beatInBar === 0 && Math.random() > 0.35) {
          this.playSparkle(mel + 12, now + 0.12);
        }
      }

      this.stepIndex++;
      this.schedulerTimer = setTimeout(() => this.scheduleNextStep(), stepSec * 1000);
    }

    ensureCustomAudio(attachSrc) {
      if (!this.config.src) return;
      if (!this.audioEl) {
        this.audioEl = new Audio();
        this.audioEl.loop = true;
        this.audioEl.preload = 'metadata';
        this.audioEl.setAttribute('playsinline', '');
        this.audioEl.setAttribute('webkit-playsinline', '');
        this.audioEl.addEventListener('error', () => {
          // 仅在文件本身无法加载/解码时才降级到内置钢琴曲，不因浏览器自动播放限制误判
          if (this.audioSrcAttached) {
            this.customBroken = true;
          }
        });
        this.hasSeekedStart = false;
        this.audioSrcAttached = false;
      }
      if (attachSrc !== false && !this.audioSrcAttached) {
        this.audioSrcAttached = true;
        this.audioEl.src = this.config.src;
      }
    }

    warmCustomAudio() {
      this.ensureCustomAudio(true);
    }

    async playCustomAudio() {
      this.ensureCustomAudio(true);
      if (!this.audioEl || this.customBroken) {
        this.mode = 'ambient';
        await this.playAmbient();
        return;
      }

      try {
        clearInterval(this.fadeTimer);
        if (!this.hasSeekedStart && this.config.startTime > 0) {
          this.hasSeekedStart = true;
          try {
            this.audioEl.currentTime = this.config.startTime;
          } catch (e) {}
        }

        // 先尝试设置柔和淡入（iOS 上 volume 只读会保持系统音量，不影响播放）
        this.audioEl.volume = 0.05;
        await this.audioEl.play();
        this.isPlaying = true;
        this.emitState();
        this.fadeCustomVolume(0.88, 700);
      } catch (err) {
        // 如果是自动播放策略拦截（NotAllowedError），保持 custom 模式等待下一次手势触发
        if (err && (err.name === 'NotAllowedError' || err.name === 'AbortError')) {
          this.isPlaying = false;
          this.emitState();
          return;
        }
        // 仅在真实不支持或音频损坏时才降级
        this.customBroken = true;
        this.mode = 'ambient';
        await this.playAmbient();
      }
    }

    fadeCustomVolume(target, durationMs) {
      if (!this.audioEl) return;
      clearInterval(this.fadeTimer);
      const startVol = this.audioEl.volume;
      const steps = 16;
      let current = 0;
      this.fadeTimer = setInterval(() => {
        current++;
        const ratio = current / steps;
        const val = startVol + (target - startVol) * ratio;
        try {
          this.audioEl.volume = Math.max(0, Math.min(1, val));
        } catch (e) {}
        if (current >= steps) {
          clearInterval(this.fadeTimer);
          if (target === 0 && !this.isPlaying) {
            this.audioEl.pause();
          }
        }
      }, durationMs / steps);
    }

    async playAmbient() {
      if (!this.initContext()) return;
      if (this.ctx.state === 'suspended') {
        await this.ctx.resume();
      }
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
      this.masterGain.gain.linearRampToValueAtTime(0.85, now + 1.1);

      this.isPlaying = true;
      this.emitState();

      clearTimeout(this.schedulerTimer);
      this.scheduleNextStep();
    }

    async play() {
      if (this.isPlaying) return;
      if (this.mode === 'custom') {
        await this.playCustomAudio();
      } else {
        await this.playAmbient();
      }
    }

    pause() {
      if (!this.isPlaying) return;
      this.isPlaying = false;
      this.emitState();

      if (this.mode === 'custom' && this.audioEl) {
        clearInterval(this.fadeTimer);
        this.audioEl.pause();
      } else if (this.ctx && this.masterGain) {
        clearTimeout(this.schedulerTimer);
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
        this.masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.55);
      }
    }

    async toggle() {
      if (this.isPlaying) {
        this.pause();
      } else {
        await this.play();
      }
    }
  }

  window.BgmEngine = BgmEngine;
})();
