import { KineticEngine, clamp } from './engine.js';

async function boot() {
  const specRes = await fetch('./motion_spec.json');
  const spec = await specRes.json();
  const canvas = document.getElementById('stage-canvas');
  const engine = new KineticEngine(canvas, spec);
  window.__ENGINE__ = engine;

  const $ = (id) => document.getElementById(id);
  const els = {
    fps: $('metric-fps'),
    ptcl: $('metric-particles'),
    links: $('metric-links'),
    clock: $('metric-clock'),
    formName: $('current-form-name'),
    bloomReadout: $('bloom-readout'),
    playTop: $('btn-play-top'),
    play: $('btn-play'),
    restart: $('btn-restart'),
    resetTop: $('btn-reset-top'),
    pulse: $('btn-pulse'),
    timeCurrent: $('time-current'),
    trackFill: $('track-fill'),
    playhead: $('track-playhead'),
    scrub: $('timeline-scrub'),
    markers: $('kf-markers'),
    caption: $('kf-caption'),
    sliderLink: $('slider-link'),
    sliderGlow: $('slider-glow'),
    sliderSize: $('slider-size'),
    sliderRadius: $('slider-radius'),
    valLink: $('val-link'),
    valGlow: $('val-glow'),
    valSize: $('val-size'),
    valRadius: $('val-radius'),
    toggleLinks: $('toggle-links'),
    toggleCam: $('toggle-cam'),
    collapse: $('btn-collapse'),
    consoleEl: $('stage-console'),
    reducedBadge: $('reduced-motion-badge'),
  };

  // Build keyframe markers on timeline
  const markerBtns = [];
  for (let i = 0; i < spec.keyframeMarkers.length; i++) {
    const kf = spec.keyframeMarkers[i];
    const btn = document.createElement('button');
    btn.className = 'kf-marker';
    btn.id = kf.id;
    btn.style.left = `${(kf.time / spec.duration) * 100}%`;
    btn.title = `${kf.label} @ ${kf.time.toFixed(1)}s`;
    btn.innerHTML = `<span class="lbl">${kf.label}</span><span class="pin"></span><span class="tstamp">${kf.time.toFixed(1)}s</span>`;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      clearOverrideUI();
      engine.glowOverride = null;
      engine.seek(kf.time);
      syncUI();
    });
    els.markers.appendChild(btn);
    markerBtns.push(btn);
  }

  function syncPlayButtons() {
    const label = engine.playing ? '❚❚' : '▶';
    els.play.textContent = label;
    els.playTop.textContent = engine.playing ? '❚❚ Pause' : '▶ Play';
  }

  function clearOverrideUI() {
    // Timeline-driven mode indicator cleanup handled in syncUI via active state
  }

  function syncSlidersFromState(s) {
    els.sliderLink.value = String(s.linkDistance);
    els.valLink.textContent = String(Math.round(s.linkDistance));
    if (engine.glowOverride === null) {
      els.sliderGlow.value = String(s.bloom.toFixed(2));
      els.valGlow.textContent = s.bloom.toFixed(2);
    }
    els.sliderSize.value = String(s.particleSize);
    els.valSize.textContent = s.particleSize.toFixed(2);
    els.sliderRadius.value = String(s.pointerRadius);
    els.valRadius.textContent = String(Math.round(s.pointerRadius));
  }

  function syncUI() {
    const s = engine.getState();
    els.fps.textContent = String(s.fps);
    els.ptcl.textContent = String(s.particleCount);
    els.links.textContent = String(s.links ? s.activeLinks : 0);
    els.clock.textContent = s.clock.toFixed(2).padStart(5, '0');
    els.timeCurrent.textContent = s.clock.toFixed(2).padStart(5, '0');

    const pct = (s.clock / s.duration) * 100;
    els.trackFill.style.width = `${pct}%`;
    els.playhead.style.left = `${pct}%`;
    els.scrub.value = s.clock.toFixed(2);

    els.formName.textContent = s.form.toUpperCase();
    els.formName.dataset.form = s.form;
    els.bloomReadout.textContent = `BLOOM ${s.bloom.toFixed(2)} · ZOOM ${s.zoom.toFixed(2)}`;

    // Form buttons active state reflects override OR dominant timeline form
    document.querySelectorAll('.form-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.targetForm === s.form);
    });
    // Active keyframe marker: latest marker <= clock, or preview override
    const seg = engine.segmentAt(s.clock);
    markerBtns.forEach((m, idx) => m.classList.toggle('active', idx === seg.idx && !engine.overrideForm));
    const activeLabel = engine.overrideForm
      ? `OVERRIDE · ${engine.overrideForm.toUpperCase()} FORMATION LOCKED`
      : `KF 0${seg.idx + 1} · ${seg.kfA.label} → ${seg.kfB.label} · MORPH ENGINE READY`;
    els.caption.innerHTML = `<span class="kf-dot"></span> ${activeLabel}`;

    syncPlayButtons();
  }

  // Transport buttons
  const togglePlay = () => { engine.setPlaying(!engine.playing); syncPlayButtons(); syncUI(); };
  els.play.addEventListener('click', togglePlay);
  els.playTop.addEventListener('click', togglePlay);
  const doReset = () => {
    engine.reset();
    syncControlsFromSettings();
    syncUI();
  };
  els.restart.addEventListener('click', doReset);
  els.resetTop.addEventListener('click', doReset);
  els.pulse.addEventListener('click', () => { engine.triggerPulse(); });

  // Scrubbing
  els.scrub.addEventListener('input', () => {
    engine.seek(parseFloat(els.scrub.value));
    syncUI();
  });

  // Speed buttons
  document.querySelectorAll('[data-speed]').forEach(btn => {
    btn.addEventListener('click', () => {
      engine.speed = parseFloat(btn.dataset.speed);
      document.querySelectorAll('[data-speed]').forEach(b => b.classList.toggle('active', b === btn));
    });
  });

  // Form override buttons
  document.querySelectorAll('.form-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      engine.setForm(btn.dataset.targetForm);
      syncUI();
    });
  });

  // Sliders
  els.sliderLink.addEventListener('input', () => {
    engine.setSetting('linkDistance', Number(els.sliderLink.value));
    els.valLink.textContent = els.sliderLink.value;
    engine.render();
  });
  els.sliderGlow.addEventListener('input', () => {
    engine.setSetting('glow', Number(els.sliderGlow.value));
    els.valGlow.textContent = Number(els.sliderGlow.value).toFixed(2);
    engine.render();
  });
  els.sliderSize.addEventListener('input', () => {
    engine.setSetting('particleSize', Number(els.sliderSize.value));
    els.valSize.textContent = Number(els.sliderSize.value).toFixed(2);
    engine.render();
  });
  els.sliderRadius.addEventListener('input', () => {
    engine.setSetting('pointerRadius', Number(els.sliderRadius.value));
    els.valRadius.textContent = els.sliderRadius.value;
    engine.render();
  });

  // Toggles & segments
  els.toggleLinks.addEventListener('change', () => {
    engine.setSetting('links', els.toggleLinks.checked);
    engine.render();
  });
  els.toggleCam.addEventListener('change', () => {
    engine.setSetting('autoCam', els.toggleCam.checked);
    engine.render();
  });
  document.querySelectorAll('[data-pointer]').forEach(btn => {
    btn.addEventListener('click', () => {
      engine.setSetting('pointerMode', btn.dataset.pointer);
      document.querySelectorAll('[data-pointer]').forEach(b => b.classList.toggle('active', b === btn));
      engine.render();
    });
  });
  document.querySelectorAll('[data-theme]').forEach(btn => {
    btn.addEventListener('click', () => {
      engine.setSetting('theme', btn.dataset.theme);
      document.querySelectorAll('[data-theme]').forEach(b => b.classList.toggle('active', b === btn));
      engine.render();
    });
  });
  els.collapse.addEventListener('click', () => {
    els.consoleEl.classList.toggle('collapsed');
    els.collapse.textContent = els.consoleEl.classList.contains('collapsed') ? '+' : '—';
  });

  function syncControlsFromSettings() {
    const st = engine.settings;
    els.toggleLinks.checked = st.links;
    els.toggleCam.checked = st.autoCam;
    document.querySelectorAll('[data-pointer]').forEach(b => b.classList.toggle('active', b.dataset.pointer === st.pointerMode));
    document.querySelectorAll('[data-theme]').forEach(b => b.classList.toggle('active', b.dataset.theme === st.theme));
    document.querySelectorAll('[data-speed]').forEach(b => b.classList.toggle('active', parseFloat(b.dataset.speed) === engine.speed));
    syncSlidersFromState(engine.getState());
  }

  // Pointer interaction on canvas
  canvas.addEventListener('pointermove', (e) => {
    const rect = canvas.getBoundingClientRect();
    engine.pointer.x = e.clientX - rect.left;
    engine.pointer.y = e.clientY - rect.top;
    engine.pointer.active = true;
  });
  canvas.addEventListener('pointerleave', () => {
    engine.pointer.active = false;
    engine.pointer.x = -9999;
    engine.pointer.y = -9999;
  });
  canvas.addEventListener('pointerdown', (e) => {
    engine.triggerPulse();
    engine.pointer.x = e.clientX;
    engine.pointer.y = e.clientY;
    engine.pointer.active = true;
  });

  // Keyboard shortcuts (ignore when typing into inputs other than range)
  window.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' && e.target.type !== 'range') return;
    const key = e.key;
    if (e.code === 'Space') {
      e.preventDefault();
      togglePlay();
    } else if (key === 'r' || key === 'R') {
      doReset();
    } else if (['1', '2', '3', '4'].includes(key)) {
      const f = spec.forms[parseInt(key, 10) - 1];
      engine.setForm(f);
      syncUI();
    } else if (key === 'ArrowLeft' || key === 'ArrowRight') {
      e.preventDefault();
      const step = e.shiftKey ? spec.keyboard.shiftStepSeconds : spec.keyboard.stepSeconds;
      const dir = key === 'ArrowRight' ? 1 : -1;
      const next = (engine.clock + dir * step + engine.duration) % engine.duration;
      engine.seek(next);
      syncUI();
    }
  });

  window.addEventListener('resize', () => {
    engine.resize();
    engine.render();
  });

  // Persist console settings in localStorage (survives reload; reset restores defaults)
  const STORAGE_KEY = 'aurelia_stage_05360_settings_v1';
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (saved && typeof saved === 'object') {
      for (const k of ['linkDistance', 'glow', 'particleSize', 'pointerRadius', 'pointerMode', 'links', 'autoCam', 'theme']) {
        if (k in saved) engine.setSetting(k, saved[k]);
      }
      if (saved.speed) engine.speed = Number(saved.speed);
    }
  } catch (_) {}
  function saveSettings() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...engine.settings, speed: engine.speed }));
    } catch (_) {}
  }
  document.addEventListener('input', saveSettings);
  document.addEventListener('change', saveSettings);
  document.addEventListener('click', (e) => {
    if (e.target && e.target.closest && e.target.closest('[data-theme],[data-pointer],[data-speed]')) setTimeout(saveSettings, 0);
  });
  const origReset = els.restart.onclick;

  // Reduced motion support: default paused + visible badge
  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced) {
    engine.setPlaying(false);
    els.reducedBadge.hidden = false;
  }
  syncPlayButtons();
  syncControlsFromSettings();

  // Public test & automation API
  window.__STAGE__ = {
    seek: (t) => { engine.seek(t); syncUI(); },
    setPlaying: (p) => { engine.setPlaying(p); syncPlayButtons(); syncUI(); },
    setForm: (f) => { engine.setForm(f); syncUI(); },
    getState: () => engine.getState(),
    triggerPulse: () => { engine.triggerPulse(); },
    reset: () => { doReset(); try { localStorage.removeItem(STORAGE_KEY); } catch (_) {} },
    setSpeed: (sp) => {
      engine.speed = Number(sp);
      document.querySelectorAll('[data-speed]').forEach(b => b.classList.toggle('active', parseFloat(b.dataset.speed) === engine.speed));
    },
    setSetting: (k, v) => { engine.setSetting(k, v); syncControlsFromSettings(); engine.render(); syncUI(); },
    version: '1.0.0-order-14372',
  };

  // Main animation loop
  let last = performance.now();
  let uiAccum = 0;
  function frame(now) {
    const dt = (now - last) / 1000;
    last = now;
    engine.step(dt);
    uiAccum += dt;
    if (uiAccum >= 0.06) {
      syncUI();
      uiAccum = 0;
    }
    requestAnimationFrame(frame);
  }
  engine.seek(0);
  engine.setPlaying(!reduced);
  syncUI();
  window.__STAGE_READY__ = true;
  requestAnimationFrame(frame);
}

boot().catch(err => {
  console.error('STAGE BOOT FAILURE', err);
});
