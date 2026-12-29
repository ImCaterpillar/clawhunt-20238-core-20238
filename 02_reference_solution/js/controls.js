// controls.js — UI bindings, localStorage persistence, preset management, bookmarks
import { DEFAULT_CONFIG, PRESETS, STORAGE_KEY, formatTime, clamp } from './data.js';

export class ControlPanel {
  constructor({ config, engine, renderer, exporter, features }) {
    this.config = config;
    this.engine = engine;
    this.renderer = renderer;
    this.exporter = exporter;
    this.features = features;
    this.listeners = new Set();
    this.saveTimer = null;
    this.bindElements();
    this.bindEvents();
    this.syncUIFromConfig();
  }

  onChange(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }

  notifyConfig(reason = 'input') {
    this.renderer.updateConfig(this.config);
    this.engine.setRate(this.config.playbackRate);
    this.engine.setLoop(this.config.loop);
    this.saveLocalStorage();
    this.syncUIFromConfig();
    this.listeners.forEach(fn => fn(this.config, reason));
    if (!this.engine.playing) this.engine.emit('config');
  }

  bindElements() {
    this.el = {
      playBtn: document.getElementById('playBtn'),
      prevFrameBtn: document.getElementById('prevFrameBtn'),
      nextFrameBtn: document.getElementById('nextFrameBtn'),
      loopBtn: document.getElementById('loopBtn'),
      slider: document.getElementById('timelineSlider'),
      timeLabel: document.getElementById('timeLabel'),
      rateBtns: [...document.querySelectorAll('[data-rate]')],
      presetBtns: [...document.querySelectorAll('[data-preset]')],
      chapterBtns: [...document.querySelectorAll('[data-chapter-ms]')],
      density: document.getElementById('densityInput'),
      gain: document.getElementById('gainInput'),
      glow: document.getElementById('glowInput'),
      speed: document.getElementById('speedInput'),
      primary: document.getElementById('primaryColor'),
      secondary: document.getElementById('secondaryColor'),
      title: document.getElementById('titleInput'),
      subtitle: document.getElementById('subtitleInput'),
      tag: document.getElementById('tagInput'),
      resetBtn: document.getElementById('resetBtn'),
      exportJsonBtn: document.getElementById('exportJsonBtn'),
      exportPngBtn: document.getElementById('exportPngBtn'),
      exportVideoBtn: document.getElementById('exportVideoBtn'),
      exportStatus: document.getElementById('exportStatus'),
      bmList: document.getElementById('bookmarkList'),
      addBmBtn: document.getElementById('addBookmarkBtn'),
      audioBtn: document.getElementById('audioToggleBtn')
    };
  }

  bindEvents() {
    const E = this.el;
    E.playBtn.addEventListener('click', () => this.engine.toggle());
    E.prevFrameBtn.addEventListener('click', () => this.engine.stepFrames(-1));
    E.nextFrameBtn.addEventListener('click', () => this.engine.stepFrames(1));
    E.loopBtn.addEventListener('click', () => {
      this.config.loop = !this.config.loop;
      E.loopBtn.classList.toggle('active', this.config.loop);
      this.notifyConfig('loop');
    });

    // Timeline slider drag + click seeking
    const onSlider = () => {
      this.engine.seek(Number(E.slider.value), { manual: true });
      this.updateTimeLabel();
    };
    E.slider.addEventListener('input', onSlider);
    E.slider.addEventListener('change', onSlider);

    E.rateBtns.forEach(btn => btn.addEventListener('click', () => {
      this.config.playbackRate = Number(btn.dataset.rate);
      this.notifyConfig('rate');
    }));

    E.presetBtns.forEach(btn => btn.addEventListener('click', () => this.applyPreset(btn.dataset.preset)));
    E.chapterBtns.forEach(btn => btn.addEventListener('click', () => {
      this.engine.seek(Number(btn.dataset.chapterMs), { manual: true });
      this.updateTimeLabel();
    }));

    const numBind = (input, key) => input.addEventListener('input', () => {
      this.config[key] = clamp(Number(input.value), Number(input.min), Number(input.max));
      document.getElementById(key + 'Val').textContent = this.config[key].toFixed(2);
      this.notifyConfig(key);
    });
    numBind(E.density, 'density');
    numBind(E.gain, 'gain');
    numBind(E.glow, 'glow');
    numBind(E.speed, 'speed');

    E.primary.addEventListener('input', () => { this.config.primary = E.primary.value; this.notifyConfig('color'); });
    E.secondary.addEventListener('input', () => { this.config.secondary = E.secondary.value; this.notifyConfig('color'); });

    const textBind = (input, key) => input.addEventListener('input', () => { this.config[key] = input.value; this.notifyConfig('text'); });
    textBind(E.title, 'title');
    textBind(E.subtitle, 'subtitle');
    textBind(E.tag, 'tag');

    E.resetBtn.addEventListener('click', () => {
      Object.assign(this.config, structuredClone(DEFAULT_CONFIG));
      this.notifyConfig('reset');
    });

    E.exportJsonBtn.addEventListener('click', () => {
      const name = this.exporter.exportParamsJSON({ bookmarks: this.engine.bookmarks, currentTimeMs: this.engine.timeMs });
      this.flashStatus(`已导出参数 JSON: ${name}`);
    });
    E.exportPngBtn.addEventListener('click', async () => {
      const name = await this.exporter.exportCanvasPNG();
      this.flashStatus(`已导出当前画面 PNG: ${name}`);
    });
    E.exportVideoBtn.addEventListener('click', async () => {
      if (this._exporting) return;
      this._exporting = true;
      E.exportVideoBtn.disabled = true;
      try {
        const res = await this.exporter.exportDeterministicVideo({
          engine: this.engine,
          renderFn: ms => (this.onRenderFrame ? this.onRenderFrame(ms) : null),
          fps: 24,
          durationMs: 12000,
          startMs: 0,
          onProgress: (p, done, total) => {
            E.exportStatus.textContent = `逐帧渲染导出中 ${Math.round(p * 100)}% (${done}/${total})`;
          }
        });
        this.flashStatus(`WebM 导出完成 (${(res.size / 1024).toFixed(0)} KB, ${res.frames} 帧)`);
      } catch (err) {
        E.exportStatus.textContent = '导出失败: ' + err.message;
      } finally {
        this._exporting = false;
        E.exportVideoBtn.disabled = false;
      }
    });

    E.addBmBtn.addEventListener('click', () => {
      this.engine.addBookmark(this.engine.timeMs, `自定义 ${formatTime(this.engine.timeMs)}`);
      this.renderBookmarks();
    });
  }

  flashStatus(msg) {
    this.el.exportStatus.textContent = msg;
  }

  applyPreset(key) {
    const p = PRESETS[key];
    if (!p) return;
    this.config.preset = key;
    this.config.primary = p.primary;
    this.config.secondary = p.secondary;
    this.config.accent = p.accent;
    this.config.bgInner = p.bgInner;
    this.config.bgOuter = p.bgOuter;
    this.notifyConfig('preset');
  }

  renderBookmarks() {
    const list = this.el.bmList;
    list.innerHTML = '';
    this.engine.bookmarks.forEach(bm => {
      const row = document.createElement('div');
      row.className = 'bm-item';
      const btn = document.createElement('button');
      btn.className = 'bm-jump';
      btn.dataset.bmMs = bm.ms;
      btn.textContent = `${bm.label} · ${formatTime(bm.ms)}`;
      btn.addEventListener('click', () => {
        this.engine.seek(bm.ms, { manual: true });
        this.updateTimeLabel();
      });
      const del = document.createElement('button');
      del.className = 'bm-del';
      del.textContent = '×';
      del.title = '删除书签';
      del.addEventListener('click', () => { this.engine.removeBookmark(bm.id); this.renderBookmarks(); });
      row.appendChild(btn);
      row.appendChild(del);
      list.appendChild(row);
    });
  }

  syncUIFromConfig() {
    const E = this.el, c = this.config;
    E.density.value = c.density; document.getElementById('densityVal').textContent = c.density.toFixed(2);
    E.gain.value = c.gain; document.getElementById('gainVal').textContent = c.gain.toFixed(2);
    E.glow.value = c.glow; document.getElementById('glowVal').textContent = c.glow.toFixed(2);
    E.speed.value = c.speed; document.getElementById('speedVal').textContent = c.speed.toFixed(2);
    E.primary.value = c.primary;
    E.secondary.value = c.secondary;
    E.title.value = c.title;
    E.subtitle.value = c.subtitle;
    E.tag.value = c.tag;
    E.loopBtn.classList.toggle('active', c.loop);
    E.rateBtns.forEach(b => b.classList.toggle('active', Number(b.dataset.rate) === Number(c.playbackRate)));
    E.presetBtns.forEach(b => b.classList.toggle('active', b.dataset.preset === c.preset));
  }

  updateTimeLabel() {
    const ms = this.engine.timeMs;
    this.el.slider.value = ms;
    this.el.timeLabel.textContent = `${formatTime(ms)} / 00:24.00`;
    this.el.playBtn.textContent = this.engine.playing ? '⏸ 暂停' : '▶ 播放';
    this.el.chapterBtns.forEach(b => b.classList.toggle('active-ch', Number(b.dataset.chapterMs) <= ms && ms < Number(b.dataset.chapterMs) + 6000));
  }

  saveLocalStorage() {
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.config));
      } catch (_) { /* ignore quota */ }
    }, 80);
  }
}
