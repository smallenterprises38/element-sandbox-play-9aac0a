// ============================================================================
// MOBILE-FIRST SANDBOX UI, TOUCH CONTROLLER & BRUSH ENGINE
// ============================================================================

(function () {
  const canvas = document.getElementById('sim-canvas');
  const ctx = canvas.getContext('2d', { alpha: false });
  const stage = document.getElementById('stage');
  const inspectorEl = document.getElementById('inspector');
  const brushRing = document.getElementById('brush-ring');

  const audio = new SandboxAudio();

  // Compute crisp pixel grid matching viewport aspect ratio (~220-260 short axis)
  function computeGridSize() {
    const rect = stage.getBoundingClientRect();
    const cw = Math.max(240, rect.width || window.innerWidth);
    const ch = Math.max(180, rect.height || (window.innerHeight - 210));
    const aspect = cw / ch;
    let gw, gh;
    if (aspect >= 1) {
      gh = 190;
      gw = Math.min(340, Math.max(220, Math.round(gh * aspect)));
    } else {
      gw = 210;
      gh = Math.min(320, Math.max(210, Math.round(gw / aspect)));
    }
    return { gw, gh };
  }

  const { gw, gh } = computeGridSize();
  canvas.width = gw;
  canvas.height = gh;
  const engine = new SandboxEngine(gw, gh, audio);

  // App state
  const state = {
    mode: 'paint',         // 'paint' | 'heat' | 'mix' | 'cool' | 'erase' | 'spark' | 'blast'
    selectedEl: EL.GOLD,
    activeCat: 'metals',
    brushSize: 6,
    searchQuery: '',
    pointerDown: false,
    lastGX: -1,
    lastGY: -1,
    curGX: -1,
    curGY: -1,
  };

  // Expose QA / inspection API
  window.__SANDBOX__ = {
    engine,
    state,
    EL,
    ELEMENTS,
    BASE_ELEMENT_IDS,
    TOOLS,
    PRESETS,
    setMode: (m) => setMode(m),
    selectElement: (id) => selectElement(id),
    loadPreset: (id) => loadPreset(id),
  };

  // ==================== COORDINATE MAPPING ====================
  function clientToGrid(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const gx = Math.floor(((clientX - rect.left) / rect.width) * engine.w);
    const gy = Math.floor(((clientY - rect.top) / rect.height) * engine.h);
    return {
      gx: Math.max(0, Math.min(engine.w - 1, gx)),
      gy: Math.max(0, Math.min(engine.h - 1, gy)),
    };
  }

  function updateInspector(gx, gy) {
    if (gx < 0 || gy < 0 || gx >= engine.w || gy >= engine.h) return;
    const i = gy * engine.w + gx;
    const id = engine.mat[i];
    const t = Math.round(engine.temp[i]);
    if (id === 0) {
      inspectorEl.textContent = `Empty · ${t}°C`;
      return;
    }
    const el = ELEMENTS[id];
    const ph = engine.phase[i] === 1 ? 'Molten' :
               el.state === STATE_LIQUID ? 'Liquid' :
               el.state === STATE_GAS ? 'Gas' :
               el.state === STATE_POWDER ? 'Powder' : 'Solid';
    inspectorEl.textContent = `${el.name} · ${ph} · ${t}°C`;
  }

  function updateBrushRing(clientX, clientY, visible) {
    if (!visible) {
      brushRing.style.display = 'none';
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const scaleX = rect.width / engine.w;
    const pxDiameter = Math.max(8, (state.brushSize * 2 + 1) * scaleX);
    brushRing.style.display = 'block';
    brushRing.style.width = pxDiameter + 'px';
    brushRing.style.height = pxDiameter + 'px';
    brushRing.style.left = (clientX - rect.left) + 'px';
    brushRing.style.top = (clientY - rect.top) + 'px';
    const colors = {
      paint: '#e8963a',
      heat:  '#f07a32',
      mix:   '#dfb05a',
      cool:  '#cfd4df',
      erase: '#9a8e82',
      spark: '#f2ce52',
      blast: '#dc4e34',
    };
    brushRing.style.borderColor = colors[state.mode] || '#e8963a';
  }

  // ==================== BRESENHAM STROKE APPLICATION ====================
  function applyAt(gx, gy, vx, vy) {
    const r = state.brushSize;
    switch (state.mode) {
      case 'paint': engine.paintBrush(gx, gy, r, state.selectedEl); break;
      case 'erase': engine.paintBrush(gx, gy, r, 0); break;
      case 'heat':  engine.applyHeatBrush(gx, gy, r); break;
      case 'cool':  engine.applyCoolBrush(gx, gy, r); break;
      case 'mix':   engine.applyMoveMixBrush(gx, gy, Math.max(4, r), vx, vy); break;
      case 'spark': engine.applySparkBrush(gx, gy, r); break;
      case 'blast': engine.explode(gx, gy, Math.max(5, r + 3), 1600); break;
    }
  }

  function strokeLine(x0, y0, x1, y1) {
    const vx = x1 - x0;
    const vy = y1 - y0;
    let dx = Math.abs(x1 - x0), sx = x0 < x1 ? 1 : -1;
    let dy = -Math.abs(y1 - y0), sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    let steps = 0;
    while (true) {
      applyAt(x0, y0, vx, vy);
      if (x0 === x1 && y0 === y1) break;
      if (++steps > 400) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    audio.ensure();
    canvas.setPointerCapture(e.pointerId);
    const { gx, gy } = clientToGrid(e.clientX, e.clientY);
    state.pointerDown = true;
    state.lastGX = gx;
    state.lastGY = gy;
    state.curGX = gx;
    state.curGY = gy;
    applyAt(gx, gy, 0, 0);
    updateInspector(gx, gy);
    updateBrushRing(e.clientX, e.clientY, true);
  });

  canvas.addEventListener('pointermove', (e) => {
    const { gx, gy } = clientToGrid(e.clientX, e.clientY);
    state.curGX = gx;
    state.curGY = gy;
    updateInspector(gx, gy);
    if (e.pointerType === 'mouse' || state.pointerDown) {
      updateBrushRing(e.clientX, e.clientY, true);
    }
    if (!state.pointerDown) return;
    e.preventDefault();
    if (state.mode === 'blast') {
      if (Math.hypot(gx - state.lastGX, gy - state.lastGY) >= 6) {
        applyAt(gx, gy, 0, 0);
        state.lastGX = gx;
        state.lastGY = gy;
      }
    } else {
      strokeLine(state.lastGX, state.lastGY, gx, gy);
      state.lastGX = gx;
      state.lastGY = gy;
    }
  });

  const endPointer = () => {
    state.pointerDown = false;
    updateBrushRing(0, 0, false);
  };
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('pointerleave', () => { if (!state.pointerDown) updateBrushRing(0, 0, false); });

  // ==================== TOP BAR CONTROLS ====================
  const btnPlay = document.getElementById('btn-play');
  const btnStep = document.getElementById('btn-step');
  const btnHeatView = document.getElementById('btn-heatview');
  const btnPresets = document.getElementById('btn-presets');
  const btnClear = document.getElementById('btn-clear');
  const btnSound = document.getElementById('btn-sound');
  const presetModal = document.getElementById('preset-modal');
  const presetList = document.getElementById('preset-list');
  const btnClosePresets = document.getElementById('btn-close-presets');

  btnPlay.addEventListener('click', () => {
    engine.paused = !engine.paused;
    btnPlay.textContent = engine.paused ? 'Play' : 'Pause';
    btnPlay.classList.toggle('active', engine.paused);
  });

  btnStep.addEventListener('click', () => {
    engine.paused = true;
    btnPlay.textContent = 'Play';
    btnPlay.classList.add('active');
    engine.step();
    engine.render(ctx);
  });

  btnHeatView.addEventListener('click', () => {
    engine.heatView = !engine.heatView;
    btnHeatView.classList.toggle('active', engine.heatView);
    engine.render(ctx);
  });

  btnClear.addEventListener('click', () => {
    engine.clear();
    engine.render(ctx);
  });

  btnSound.addEventListener('click', () => {
    audio.muted = !audio.muted;
    btnSound.textContent = audio.muted ? 'Muted' : 'SFX';
    btnSound.classList.toggle('active', audio.muted);
  });

  function loadPreset(id) {
    const p = PRESETS.find(x => x.id === id) || PRESETS[0];
    p.build(engine);
    engine.render(ctx);
    presetModal.classList.add('hidden');
  }

  PRESETS.forEach(p => {
    const card = document.createElement('button');
    card.className = 'preset-card';
    card.innerHTML = `<div class="preset-title">${p.name}</div><div class="preset-desc">${p.desc}</div>`;
    card.addEventListener('click', () => loadPreset(p.id));
    presetList.appendChild(card);
  });

  btnPresets.addEventListener('click', () => presetModal.classList.remove('hidden'));
  btnClosePresets.addEventListener('click', () => presetModal.classList.add('hidden'));
  presetModal.addEventListener('click', (e) => {
    if (e.target === presetModal) presetModal.classList.add('hidden');
  });

  // ==================== ONE-TAP MODE BAR & BRUSH SIZE ====================
  const modeButtons = document.querySelectorAll('.mode-btn');
  const activeBadge = document.getElementById('active-badge');
  const activeSwatch = document.getElementById('active-swatch');
  const activeLabel = document.getElementById('active-label');

  function updateActiveBadge() {
    if (state.mode === 'paint') {
      const el = ELEMENTS[state.selectedEl];
      activeSwatch.style.background = `rgb(${el.color[0]},${el.color[1]},${el.color[2]})`;
      activeLabel.textContent = el.name;
    } else {
      const names = { heat: 'Heat Up', mix: 'Move / Mix', cool: 'Cool Down', erase: 'Eraser', spark: 'Spark', blast: 'Blast' };
      const cols = { heat: '#e87a32', mix: '#d8a64c', cool: '#bfc6d6', erase: '#7a7066', spark: '#f2ce52', blast: '#dc4e34' };
      activeSwatch.style.background = cols[state.mode] || '#e8963a';
      activeLabel.textContent = names[state.mode] || state.mode;
    }
  }

  function setMode(m) {
    state.mode = m;
    modeButtons.forEach(b => b.classList.toggle('active', b.dataset.mode === m));
    updateActiveBadge();
  }

  modeButtons.forEach(b => {
    b.addEventListener('click', () => setMode(b.dataset.mode));
  });

  const sizeButtons = document.querySelectorAll('.size-btn');
  sizeButtons.forEach(b => {
    b.addEventListener('click', () => {
      state.brushSize = parseInt(b.dataset.size, 10);
      sizeButtons.forEach(x => x.classList.toggle('active', x === b));
    });
  });

  // ==================== CATEGORY TABS, SEARCH & ELEMENT PALETTE ====================
  const catTabsEl = document.getElementById('cat-tabs');
  const elGridEl = document.getElementById('el-grid');
  const searchInput = document.getElementById('el-search');

  function selectElement(id) {
    state.selectedEl = id;
    setMode('paint');
    renderElementGrid();
  }

  function renderCatTabs() {
    catTabsEl.innerHTML = '';
    CATEGORIES.forEach(c => {
      const btn = document.createElement('button');
      btn.className = 'cat-tab' + (state.activeCat === c.id && !state.searchQuery ? ' active' : '');
      btn.textContent = c.label;
      btn.addEventListener('click', () => {
        state.activeCat = c.id;
        state.searchQuery = '';
        searchInput.value = '';
        renderCatTabs();
        renderElementGrid();
      });
      catTabsEl.appendChild(btn);
    });
  }

  function renderElementGrid() {
    elGridEl.innerHTML = '';
    const q = state.searchQuery.trim().toLowerCase();

    if (!q && state.activeCat === 'tools') {
      TOOLS.forEach(t => {
        const modeMap = { HEAT: 'heat', FREEZE: 'cool', SPARK: 'spark', BLAST: 'blast', STIR: 'mix', ERASER: 'erase' };
        const m = modeMap[t.key] || 'paint';
        const btn = document.createElement('button');
        btn.className = 'el-pill' + (state.mode === m ? ' selected' : '');
        btn.innerHTML = `<span class="swatch" style="background:rgb(${t.color[0]},${t.color[1]},${t.color[2]})"></span><span>${t.name}</span>`;
        btn.title = t.desc;
        btn.addEventListener('click', () => { setMode(m); renderElementGrid(); });
        elGridEl.appendChild(btn);
      });
      return;
    }

    const list = BASE_ELEMENT_IDS.filter(id => {
      const el = ELEMENTS[id];
      if (!el) return false;
      if (q) return el.name.toLowerCase().includes(q) || el.cat.toLowerCase().includes(q);
      return el.cat === state.activeCat;
    });

    list.forEach(id => {
      const el = ELEMENTS[id];
      const btn = document.createElement('button');
      btn.className = 'el-pill' + (state.mode === 'paint' && state.selectedEl === id ? ' selected' : '');
      btn.innerHTML = `<span class="swatch" style="background:rgb(${el.color[0]},${el.color[1]},${el.color[2]})"></span><span>${el.short}</span>`;
      btn.title = el.desc;
      btn.addEventListener('click', () => selectElement(id));
      elGridEl.appendChild(btn);
    });
  }

  searchInput.addEventListener('input', () => {
    state.searchQuery = searchInput.value;
    renderCatTabs();
    renderElementGrid();
  });

  // Initialize UI & default Gold & Iron Smelter preset
  renderCatTabs();
  renderElementGrid();
  setMode('paint');
  loadPreset('smelter');

  // ==================== 60FPS ANIMATION LOOP ====================
  function tick() {
    // Continuous hold-to-apply for Heat / Cool / Paint / Erase while finger stays held down
    if (state.pointerDown && state.curGX >= 0 && state.mode !== 'blast' && state.mode !== 'mix') {
      applyAt(state.curGX, state.curGY, 0, 0);
    }
    if (!engine.paused) {
      engine.step();
    }
    engine.render(ctx);
    if (state.curGX >= 0) updateInspector(state.curGX, state.curGY);
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
})();
