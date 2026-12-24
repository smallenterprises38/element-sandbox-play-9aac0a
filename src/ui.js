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

  // ==================== ZOOM & PAN VIEWPORT ====================
  const zoomResetBtn = document.getElementById('zoom-reset');
  const view = { zoom: 1.0, panX: 0, panY: 0 };
  const MIN_ZOOM = 1.0;
  const MAX_ZOOM = 4.5;

  function clampView() {
    view.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, view.zoom));
    const sw = stage.clientWidth || 1;
    const sh = stage.clientHeight || 1;
    const minPanX = sw - sw * view.zoom;
    const minPanY = sh - sh * view.zoom;
    view.panX = Math.max(minPanX, Math.min(0, view.panX));
    view.panY = Math.max(minPanY, Math.min(0, view.panY));
  }

  function applyViewTransform() {
    clampView();
    canvas.style.transform = `translate(${view.panX.toFixed(2)}px, ${view.panY.toFixed(2)}px) scale(${view.zoom.toFixed(4)})`;
    if (zoomResetBtn) {
      if (view.zoom > 1.05) {
        zoomResetBtn.textContent = `${view.zoom.toFixed(1)}x · Reset`;
        zoomResetBtn.classList.remove('hidden');
      } else {
        zoomResetBtn.classList.add('hidden');
      }
    }
  }

  function setZoomAt(newZoom, stageX, stageY) {
    const clamped = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, newZoom));
    const cx = (stageX - view.panX) / view.zoom;
    const cy = (stageY - view.panY) / view.zoom;
    view.zoom = clamped;
    view.panX = stageX - cx * clamped;
    view.panY = stageY - cy * clamped;
    applyViewTransform();
  }

  function resetView() {
    view.zoom = 1.0;
    view.panX = 0;
    view.panY = 0;
    applyViewTransform();
  }

  if (zoomResetBtn) {
    zoomResetBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
    zoomResetBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      resetView();
    });
  }

  // Expose QA / inspection API
  window.__SANDBOX__ = {
    engine,
    state,
    view,
    EL,
    ELEMENTS,
    BASE_ELEMENT_IDS,
    TOOLS,
    PRESETS,
    setMode: (m) => setMode(m),
    selectElement: (id) => selectElement(id),
    loadPreset: (id) => loadPreset(id),
    saveSlot: (n) => saveSlot(n),
    loadSlot: (n) => loadSlot(n),
    setBrushSize: (s) => setBrushSize(s),
    setZoom: (z, px = 0, py = 0) => { view.zoom = z; view.panX = px; view.panY = py; applyViewTransform(); },
    resetView: () => resetView(),
    clientToGrid: (cx, cy) => clientToGrid(cx, cy),
    fire: (kind, x0, y0, dx, dy) => engine.fireWeapon(kind, x0, y0, dx, dy),
    undo: () => engine.undo(),
    setShape: (sh) => { state.shape = sh; },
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
    const isWiredMach = id === EL.HEATER || id === EL.ARC_FURNACE || id === EL.COOLER || id === EL.CRYO_WALL ||
                        id === EL.BURNER || id === EL.FAN || id === EL.MAGNET || id === EL.ELECTROMAGNET ||
                        id === EL.LASER || id === EL.GRAVITY_WELL || id === EL.IGNITER || id === EL.PUMP;
    const extra = id === EL.SWITCH ? (engine.life[i] === 1 ? ' · ON' : ' · OFF') :
                  id === EL.GATE ? (engine.life[i] > 0 ? ' · OPEN' : ' · CLOSED') :
                  id === EL.LAMP ? (engine.life[i] > 0 ? ' · LIT' : ' · OFF') :
                  isWiredMach ? (engine.life[i] > 0 ? ' · ON' : ' · OFF (wire to power)') : '';
    const trv = engine.trait ? engine.trait[i] : 0;
    const tnames = []; for (let b8 = 0; b8 < 8; b8++) if (trv & (1 << b8)) tnames.push(TRAIT_NAMES[b8]);
    const trs = tnames.length ? ' · ' + tnames.join(' + ') : '';
    inspectorEl.textContent = `${el.name}${trs}${extra} · ${ph} · ${t}°C`;
  }

  function updateBrushRing(clientX, clientY, visible) {
    if (!visible || !state.mode) {
      brushRing.style.display = 'none';
      return;
    }
    const stageRect = stage.getBoundingClientRect();
    const canvasRect = canvas.getBoundingClientRect();
    const scaleX = canvasRect.width / engine.w;
    const pxDiameter = Math.max(8, (state.brushSize * 2 + 1) * scaleX);
    brushRing.style.display = 'block';
    brushRing.style.width = pxDiameter + 'px';
    brushRing.style.height = pxDiameter + 'px';
    brushRing.style.left = (clientX - stageRect.left) + 'px';
    brushRing.style.top = (clientY - stageRect.top) + 'px';
    const colors = {
      paint: '#d8cfc4',
      heat:  '#f07a32',
      mix:   '#dfb05a',
      cool:  '#dce1ec',
      erase: '#9e9286',
      spark: '#f2ce52',
      blast: '#dc4e34',
      lightning: '#f4d268',
    };
    brushRing.className = 'mode-' + state.mode;
    brushRing.style.borderColor = colors[state.mode] || '#d8cfc4';
  }

  // ==================== BRESENHAM STROKE APPLICATION ====================
  function applyAt(gx, gy, vx, vy) {
    if (!state.mode) return;
    const r = state.brushSize;
    switch (state.mode) {
      case 'paint': engine.paintBrush(gx, gy, r, state.selectedEl); break;
      case 'erase': engine.paintBrush(gx, gy, r, 0); break;
      case 'heat':  engine.applyHeatBrush(gx, gy, r); break;
      case 'cool':  engine.applyCoolBrush(gx, gy, r); break;
      case 'mix':   engine.applyMoveMixBrush(gx, gy, Math.max(4, r), vx, vy); break;
      case 'spark': engine.applySparkBrush(gx, gy, r); break;
      case 'blast': engine.explode(gx, gy, Math.max(5, r + 3), 1600); break;
      case 'lightning': engine.applyLightningBrush(gx, gy, r); break;
      case 'wind':    engine.applyWindTool(gx, gy, r, vx, vy); break;
      case 'shock':   engine.shockwaveTool(gx, gy, r); break;
      case 'tornado': engine.spawnTornado(gx, gy); break;
      case 'neutron': engine.applyNeutronTool(gx, gy, r); break;
      case 'emp':     engine.triggerEMP(gx, gy); break;
      case 'flamethrower': engine.applyFlamethrower(gx, gy, r, vx, vy); break;
      case 'plasmacutter': engine.applyPlasmaCutter(gx, gy, r); break;
      case 'orbital': engine.triggerOrbitalLaser(gx, gy); break;
    }
  }

  function strokeLine(x0, y0, x1, y1) {
    engine.beginBrushFrame();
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

  // ==================== BULLETPROOF NATIVE TOUCH + MOUSE CONTROLLER ====================
  // Touch uses native touchstart/touchmove/touchend/touchcancel with e.touches.length as the
  // SINGLE source of truth so a missed pointerup on iOS WKWebView can NEVER lock pinch-zoom!
  let isPinching = false;
  let wasPinching = false;
  let isPanning = false;
  let panStartX = 0, panStartY = 0, panOrigX = 0, panOrigY = 0;
  let pinchPrevMidX = 0, pinchPrevMidY = 0, pinchPrevDist = 0;
  let activeMousePointerId = null;

  // ==================== GUN AIM / FIRE ====================
  let gunAim = null;
  function isGunMode(m) { return m === 'rifle' || m === 'shotgun' || m === 'railgun' || m === 'rpg' || m === 'meteor' || m === 'nuke' || m === 'bunkerbuster' || m === 'cluster'; }
  function cancelGun() { gunAim = null; engine.aim = null; }
  function fireGun() {
    const a = gunAim;
    cancelGun();
    if (!a || !isGunMode(state.mode)) return;
    engine.pushUndo();
    if (state.mode === 'nuke') { engine.fireWeapon('nuke', a.egx, a.egy, 0, 0); return; }
    if (state.mode === 'meteor' && Math.hypot(a.ecx - a.cx, a.ecy - a.cy) < 8) {
      const mx = Math.max(1, Math.min(engine.w - 2, a.gx + (a.gx < engine.w / 2 ? 40 : -40)));
      engine.fireWeapon('meteor', mx, 1, a.gx - mx, a.gy - 1); return;
    }
    const dpx = Math.hypot(a.ecx - a.cx, a.ecy - a.cy);
    if (dpx < 8 || (a.egx === a.gx && a.egy === a.gy)) {
      const W = engine.w;
      const mx = a.gx < W / 2 ? 1 : W - 2;
      const my = Math.max(1, Math.round(a.gy - Math.abs(a.gx - mx) * 0.06));
      engine.fireWeapon(state.mode, mx, my, a.gx - mx, a.gy - my);
    } else {
      engine.fireWeapon(state.mode, a.gx, a.gy, a.egx - a.gx, a.egy - a.gy);
    }
  }

  let shapeDrag = null;
  function finishShape() {
    const sp = engine.shapePreview;
    shapeDrag = null; engine.shapePreview = null;
    if (!sp) return;
    engine.stampShape(sp, state.mode === 'erase' ? 0 : state.selectedEl, Math.max(0, Math.min(3, state.brushSize >> 2)));
  }
  function resetAllGestures() {
    shapeDrag = null; engine.shapePreview = null;
    isPinching = false;
    wasPinching = false;
    isPanning = false;
    state.pointerDown = false;
    state.lastGX = -1;
    state.lastGY = -1;
    activeMousePointerId = null;
    cancelGun();
    updateBrushRing(0, 0, false);
  }

  function getTouchPairMetrics(t0, t1) {
    const stageRect = stage.getBoundingClientRect();
    const midX = ((t0.clientX + t1.clientX) * 0.5) - stageRect.left;
    const midY = ((t0.clientY + t1.clientY) * 0.5) - stageRect.top;
    const dist = Math.max(10, Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY));
    return { midX, midY, dist };
  }

  function beginSingleInput(clientX, clientY) {
    const { gx, gy } = clientToGrid(clientX, clientY);
    state.curGX = gx;
    state.curGY = gy;
    updateInspector(gx, gy);

    // Gun tools: touch down = muzzle, drag = aim, release = fire
    if (isGunMode(state.mode)) {
      state.pointerDown = false;
      isPanning = false;
      updateBrushRing(0, 0, false);
      gunAim = { gx, gy, cx: clientX, cy: clientY, egx: gx, egy: gy, ecx: clientX, ecy: clientY };
      engine.aim = { x0: gx, y0: gy, x1: gx, y1: gy };
      return;
    }

    // Interactive Switch tap-to-toggle in any non-erase mode
    if (state.mode !== 'erase' && engine.mat[gy * engine.w + gx] === EL.SWITCH) {
      engine.toggleSwitchCluster(gx, gy);
      engine.render(ctx);
      updateInspector(gx, gy);
      return;
    }

    // Deselected (Pan / Inspect mode): NEVER paint/heat/cool/mix/erase; pan if zoomed in!
    if (!state.mode) {
      state.pointerDown = false;
      updateBrushRing(0, 0, false);
      if (view.zoom > 1.01) {
        isPanning = true;
        panStartX = clientX;
        panStartY = clientY;
        panOrigX = view.panX;
        panOrigY = view.panY;
      }
      return;
    }

    // Armed tool/element: apply cleanly!
    isPanning = false;
    engine.pushUndo();
    if (state.shape !== 'free' && (state.mode === 'paint' || state.mode === 'erase')) {
      shapeDrag = { x0: gx, y0: gy };
      engine.shapePreview = { shape: state.shape, x0: gx, y0: gy, x1: gx, y1: gy };
      state.pointerDown = false;
      return;
    }
    state.pointerDown = true;
    state.lastGX = gx;
    state.lastGY = gy;
    engine.beginBrushFrame();
    applyAt(gx, gy, 0, 0);
    updateBrushRing(clientX, clientY, true);
  }

  function moveSingleInput(clientX, clientY) {
    const { gx, gy } = clientToGrid(clientX, clientY);
    state.curGX = gx;
    state.curGY = gy;
    updateInspector(gx, gy);

    if (gunAim) {
      gunAim.egx = gx; gunAim.egy = gy; gunAim.ecx = clientX; gunAim.ecy = clientY;
      if (Math.hypot(clientX - gunAim.cx, clientY - gunAim.cy) >= 8) engine.aim = { x0: gunAim.gx, y0: gunAim.gy, x1: gx, y1: gy };
      return;
    }

    if (shapeDrag) {
      engine.shapePreview = { shape: state.shape, x0: shapeDrag.x0, y0: shapeDrag.y0, x1: gx, y1: gy };
      return;
    }

    if (!state.mode) {
      updateBrushRing(0, 0, false);
      if (isPanning && view.zoom > 1.01) {
        view.panX = panOrigX + (clientX - panStartX);
        view.panY = panOrigY + (clientY - panStartY);
        applyViewTransform();
      }
      return;
    }

    if (!state.pointerDown) return;
    updateBrushRing(clientX, clientY, true);
    if (state.mode === 'blast' || state.mode === 'lightning' || state.mode === 'shock' || state.mode === 'tornado' || state.mode === 'emp' || state.mode === 'orbital') {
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
  }

  // ---- NATIVE TOUCH EVENTS (Single source of truth: e.touches.length) ----
  stage.addEventListener('touchstart', (e) => {
    if (e.target === zoomResetBtn) return;
    e.preventDefault();
    audio.ensure();
    const n = e.touches.length;
    if (n >= 2) {
      // Immediately cancel any draw/pan stroke and enter pinch-zoom/pan!
      state.pointerDown = false;
      isPanning = false;
      isPinching = true;
      shapeDrag = null; engine.shapePreview = null;
      wasPinching = true;
      cancelGun();
      updateBrushRing(0, 0, false);
      const m = getTouchPairMetrics(e.touches[0], e.touches[1]);
      pinchPrevMidX = m.midX;
      pinchPrevMidY = m.midY;
      pinchPrevDist = m.dist;
      return;
    }
    if (n === 1) {
      if (wasPinching) return; // Wait until all fingers lift before painting
      beginSingleInput(e.touches[0].clientX, e.touches[0].clientY);
    }
  }, { passive: false });

  stage.addEventListener('touchmove', (e) => {
    if (e.target === zoomResetBtn) return;
    e.preventDefault();
    const n = e.touches.length;
    if (n >= 2) {
      state.pointerDown = false;
      isPanning = false;
      updateBrushRing(0, 0, false);
      const m = getTouchPairMetrics(e.touches[0], e.touches[1]);
      if (!isPinching) {
        cancelGun();
        isPinching = true;
        wasPinching = true;
        pinchPrevMidX = m.midX;
        pinchPrevMidY = m.midY;
        pinchPrevDist = m.dist;
        return;
      }
      const scaleFactor = m.dist / Math.max(10, pinchPrevDist);
      const newZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, view.zoom * scaleFactor));
      const cx = (pinchPrevMidX - view.panX) / view.zoom;
      const cy = (pinchPrevMidY - view.panY) / view.zoom;
      view.zoom = newZoom;
      view.panX = m.midX - cx * newZoom;
      view.panY = m.midY - cy * newZoom;
      applyViewTransform();
      pinchPrevMidX = m.midX;
      pinchPrevMidY = m.midY;
      pinchPrevDist = m.dist;
      return;
    }
    if (n === 1) {
      if (wasPinching) return;
      moveSingleInput(e.touches[0].clientX, e.touches[0].clientY);
    }
  }, { passive: false });

  const endTouch = (e) => {
    const n = e.touches.length;
    if (n === 0) {
      if (gunAim && !wasPinching) fireGun();
      if (shapeDrag && !wasPinching) finishShape();
      resetAllGestures();
    } else if (n === 1) {
      // One finger lifted from a 2-finger pinch — stop pinching, stay quiet until 0 touches!
      isPinching = false;
      state.pointerDown = false;
      isPanning = false;
      updateBrushRing(0, 0, false);
    } else if (n >= 2) {
      const m = getTouchPairMetrics(e.touches[0], e.touches[1]);
      pinchPrevMidX = m.midX;
      pinchPrevMidY = m.midY;
      pinchPrevDist = m.dist;
    }
  };
  stage.addEventListener('touchend', endTouch, { passive: false });
  stage.addEventListener('touchcancel', () => resetAllGestures(), { passive: false });

  // ---- MOUSE / STYLUS POINTER EVENTS ONLY (never touch!) ----
  stage.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch') return;
    if (e.target === zoomResetBtn) return;
    e.preventDefault();
    audio.ensure();
    try { stage.setPointerCapture(e.pointerId); } catch (_) {}
    activeMousePointerId = e.pointerId;
    beginSingleInput(e.clientX, e.clientY);
  });

  stage.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    const { gx, gy } = clientToGrid(e.clientX, e.clientY);
    state.curGX = gx;
    state.curGY = gy;
    updateInspector(gx, gy);
    if (state.mode) updateBrushRing(e.clientX, e.clientY, true);
    else updateBrushRing(0, 0, false);
    if (e.pointerId !== activeMousePointerId) return;
    e.preventDefault();
    moveSingleInput(e.clientX, e.clientY);
  });

  const endMousePointer = (e) => {
    if (e.pointerType === 'touch') return;
    if (e.pointerId === activeMousePointerId) {
      if (gunAim) fireGun();
      if (shapeDrag) finishShape();
      state.pointerDown = false;
      isPanning = false;
      activeMousePointerId = null;
    }
  };
  stage.addEventListener('pointerup', endMousePointer);
  stage.addEventListener('pointercancel', () => resetAllGestures());
  stage.addEventListener('pointerleave', () => {
    if (!state.pointerDown && !isPanning) updateBrushRing(0, 0, false);
  });

  window.addEventListener('blur', resetAllGestures);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') resetAllGestures();
  });

  // Desktop mouse-wheel zoom around cursor
  stage.addEventListener('wheel', (e) => {
    e.preventDefault();
    const stageRect = stage.getBoundingClientRect();
    const sx = e.clientX - stageRect.left;
    const sy = e.clientY - stageRect.top;
    const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
    setZoomAt(view.zoom * factor, sx, sy);
    updateBrushRing(e.clientX, e.clientY, true);
  }, { passive: false });

  // ==================== TOP BAR CONTROLS ====================
  const btnPlay = document.getElementById('btn-play');
  const btnSpeed = document.getElementById('btn-speed');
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

  const SPEEDS = [1, 2, 3, 0.25, 0.5];
  let speedIdx = 0, speedAccum = 0, stepCount = 0;
  btnSpeed.addEventListener('click', () => {
    speedIdx = (speedIdx + 1) % SPEEDS.length;
    const s = SPEEDS[speedIdx];
    speedAccum = 0;
    btnSpeed.textContent = s + 'x';
    btnSpeed.classList.toggle('active', s !== 1);
  });
  window.__crucibleSpeed = {
    get speed() { return SPEEDS[speedIdx]; },
    get steps() { return stepCount; },
    get paused() { return engine.paused; },
  };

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

  // ==================== 3-SLOT SAVE / LOAD (localStorage) ====================
  const btnSave = document.getElementById('btn-save');
  const saveModal = document.getElementById('save-modal');
  const saveList = document.getElementById('save-list');
  const btnCloseSave = document.getElementById('btn-close-save');

  function slotKey(n) { return 'crucible_v2_slot_' + n; }

  function saveSlot(n) {
    try {
      const data = engine.serialize();
      let cells = 0;
      for (let i = 0; i < engine.n; i++) if (engine.mat[i] !== 0) cells++;
      const payload = { savedAt: Date.now(), cells, data };
      localStorage.setItem(slotKey(n), JSON.stringify(payload));
      renderSaveSlots();
      return true;
    } catch (err) {
      return false;
    }
  }

  function loadSlot(n) {
    try {
      const raw = localStorage.getItem(slotKey(n));
      if (!raw) return false;
      const payload = JSON.parse(raw);
      if (!payload || !payload.data) return false;
      const ok = engine.deserialize(payload.data);
      if (ok) {
        engine.render(ctx);
        if (saveModal) saveModal.classList.add('hidden');
      }
      return ok;
    } catch (err) {
      return false;
    }
  }

  function renderSaveSlots() {
    if (!saveList) return;
    saveList.innerHTML = '';
    for (let n = 1; n <= 3; n++) {
      let meta = null;
      try {
        const raw = localStorage.getItem(slotKey(n));
        if (raw) meta = JSON.parse(raw);
      } catch (_) {}
      const row = document.createElement('div');
      row.className = 'save-slot';
      const infoText = meta
        ? (meta.cells + ' px · ' + new Date(meta.savedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }))
        : 'Empty slot';
      row.innerHTML =
        '<div class="save-meta"><span class="save-name">Slot ' + n + '</span><span class="save-info">' + infoText + '</span></div>' +
        '<div class="save-btns">' +
          '<button class="save-action primary" data-act="save">Save</button>' +
          '<button class="save-action" data-act="load"' + (meta ? '' : ' disabled') + '>Load</button>' +
        '</div>';
      row.querySelector('[data-act="save"]').addEventListener('click', () => saveSlot(n));
      row.querySelector('[data-act="load"]').addEventListener('click', () => loadSlot(n));
      saveList.appendChild(row);
    }
  }

  if (btnSave && saveModal) {
    btnSave.addEventListener('click', () => {
      renderSaveSlots();
      saveModal.classList.remove('hidden');
    });
    btnCloseSave.addEventListener('click', () => saveModal.classList.add('hidden'));
    saveModal.addEventListener('click', (e) => {
      if (e.target === saveModal) saveModal.classList.add('hidden');
    });
  }


  // ==================== ONE-TAP MODE BAR & BRUSH SIZE ====================
  const modeButtons = document.querySelectorAll('.mode-btn');
  const activeBadge = document.getElementById('active-badge');
  const activeSwatch = document.getElementById('active-swatch');
  const activeLabel = document.getElementById('active-label');

  const infoNameEl = document.getElementById('el-info-name');
  const infoBadgesEl = document.getElementById('el-info-badges');
  const infoDescEl = document.getElementById('el-info-desc');

  function updateInfoStrip() {
    if (!infoNameEl || !infoBadgesEl || !infoDescEl) return;
    const badges = [];
    if (!state.mode) {
      infoNameEl.textContent = 'Pan / Inspect';
      infoBadgesEl.innerHTML = '<span class="info-badge">Nothing selected</span>';
      infoDescEl.textContent = 'Nothing selected — pan & pinch to zoom, or pick a tool/element';
      return;
    }
    if (state.mode === 'paint') {
      const el = ELEMENTS[state.selectedEl];
      infoNameEl.textContent = el.name;
      if (isFinite(el.mp)) badges.push({ t: `Melts ${el.mp}°C`, c: 'hot' });
      if (isFinite(el.bp)) badges.push({ t: `Boils ${el.bp}°C`, c: 'hot' });
      if (isFinite(el.fp)) badges.push({ t: `Freezes ${el.fp}°C`, c: 'cold' });
      if (el.elec > 0.2) badges.push({ t: 'Conducts', c: 'elec' });
      if (el.isAcid) badges.push({ t: 'Acid', c: 'acid' });
      if (el.isBase) badges.push({ t: 'Base', c: 'acid' });
      if (el.flammable > 0.25) badges.push({ t: 'Flammable', c: 'hot' });
      if (el.isExplosive) badges.push({ t: 'Explosive', c: 'hot' });
      if (el.radioactive > 0) badges.push({ t: 'Radioactive', c: 'acid' });
      if (el.id === EL.SWITCH) badges.push({ t: 'Tap to Toggle', c: 'elec' });
      infoDescEl.textContent = el.desc || '';
    } else {
      const toolKeyMap = { heat: 'HEAT', cool: 'FREEZE', spark: 'SPARK', blast: 'BLAST', mix: 'STIR', erase: 'ERASER', lightning: 'LIGHTNING', rifle: 'RIFLE', shotgun: 'SHOTGUN', railgun: 'RAILGUN', rpg: 'RPG', meteor: 'METEOR', nuke: 'NUKE', wind: 'WIND_TOOL', shock: 'SHOCK_TOOL', tornado: 'TORNADO', neutron: 'NEUTRON', emp: 'EMP_TOOL', bunkerbuster: 'BUNKER_BUSTER', cluster: 'CLUSTER_BOMB', flamethrower: 'FLAMETHROWER', plasmacutter: 'PLASMA_CUTTER', orbital: 'ORBITAL_LASER' };
      const tool = TOOLS.find(t => t.key === toolKeyMap[state.mode]);
      const names = { heat: 'Heat Up', mix: 'Move / Mix', cool: 'Cool Down', erase: 'Eraser', spark: 'Spark', blast: 'Blast', lightning: 'Lightning', rifle: 'Rifle', shotgun: 'Shotgun', railgun: 'Railgun', rpg: 'RPG', meteor: 'Meteor', nuke: 'Nuke', wind: 'Wind', shock: 'Shockwave', tornado: 'Tornado', neutron: 'Neutrons', emp: 'EMP', bunkerbuster: 'Bunker Buster', cluster: 'Cluster Bomb', flamethrower: 'Flamethrower', plasmacutter: 'Plasma Cutter', orbital: 'Orbital Laser' };
      infoNameEl.textContent = names[state.mode] || (tool ? tool.name : state.mode);
      if (state.mode === 'heat') badges.push({ t: '+40°C/frame', c: 'hot' });
      else if (state.mode === 'cool') badges.push({ t: '-40°C/frame', c: 'cold' });
      else if (state.mode === 'mix') badges.push({ t: 'Swirl & Alloy', c: 'elec' });
      else if (state.mode === 'lightning') badges.push({ t: 'High Voltage', c: 'elec' });
      else if (isGunMode(state.mode)) badges.push({ t: 'Drag to Aim', c: 'hot' });
      infoDescEl.textContent = tool ? tool.desc : '';
    }
    infoBadgesEl.innerHTML = badges.map(b => `<span class="info-badge ${b.c}">${b.t}</span>`).join('');
  }

  function updateActiveBadge() {
    if (!state.mode) {
      activeSwatch.style.background = '#6e6862';
      activeLabel.textContent = 'Pan / View';
      updateInfoStrip();
      return;
    }
    if (state.mode === 'paint') {
      const el = ELEMENTS[state.selectedEl];
      activeSwatch.style.background = `rgb(${el.color[0]},${el.color[1]},${el.color[2]})`;
      activeLabel.textContent = el.name;
    } else {
      const names = { heat: 'Heat Up', mix: 'Move / Mix', cool: 'Cool Down', erase: 'Eraser', spark: 'Spark', blast: 'Blast', lightning: 'Lightning', rifle: 'Rifle', shotgun: 'Shotgun', railgun: 'Railgun', rpg: 'RPG', meteor: 'Meteor', nuke: 'Nuke', wind: 'Wind', shock: 'Shockwave', tornado: 'Tornado', neutron: 'Neutrons', emp: 'EMP', bunkerbuster: 'Bunker Buster', cluster: 'Cluster Bomb', flamethrower: 'Flamethrower', plasmacutter: 'Plasma Cutter', orbital: 'Orbital Laser' };
      const cols = { heat: '#e87a32', mix: '#d8a64c', cool: '#bfc6d6', erase: '#7a7066', spark: '#f2ce52', blast: '#dc4e34', lightning: '#f4d268', rifle: '#c49648', shotgun: '#b0623a', railgun: '#e86034', rpg: '#cc7838', meteor: '#de5c28', nuke: '#e2963c', wind: '#d6dee6', shock: '#e2d6be', tornado: '#b0a08c', neutron: '#f8d876', emp: '#7e70e8', bunkerbuster: '#da7c34', cluster: '#e25e36', flamethrower: '#f4862a', plasmacutter: '#fad67e', orbital: '#f6a838' };
      activeSwatch.style.background = cols[state.mode] || '#e8963a';
      activeLabel.textContent = names[state.mode] || state.mode;
    }
    updateInfoStrip();
  }

  function setMode(m) {
    state.mode = m || null;
    modeButtons.forEach(b => b.classList.toggle('active', !!state.mode && b.dataset.mode === state.mode));
    if (!state.mode) updateBrushRing(0, 0, false);
    updateActiveBadge();
    if (typeof renderElementGrid === 'function') renderElementGrid();
  }

  modeButtons.forEach(b => {
    b.addEventListener('click', () => {
      // Tap active tool again -> deselect into Pan/Inspect mode!
      if (state.mode === b.dataset.mode) setMode(null);
      else setMode(b.dataset.mode);
    });
  });

  const sizeSlider = document.getElementById('size-slider');
  const sizeValEl = document.getElementById('size-val');
  const sizeDotEl = document.getElementById('size-dot');

  function setBrushSize(sz) {
    const clamped = Math.max(1, Math.min(30, parseInt(sz, 10) || 6));
    state.brushSize = clamped;
    if (sizeSlider) sizeSlider.value = String(clamped);
    if (sizeValEl) sizeValEl.textContent = String(clamped);
    if (sizeDotEl) {
      const dotPx = Math.round(3 + ((clamped - 1) / 29) * 11);
      sizeDotEl.style.width = dotPx + 'px';
      sizeDotEl.style.height = dotPx + 'px';
    }
  }

  const btnFill = document.getElementById('btn-fill');
  state.shape = 'free';
  const btnShape = document.getElementById('btn-shape');
  if (btnShape) btnShape.addEventListener('click', () => {
    state.shape = state.shape === 'free' ? 'line' : state.shape === 'line' ? 'box' : 'free';
    btnShape.textContent = state.shape === 'free' ? 'Free' : state.shape === 'line' ? 'Line' : 'Box';
    btnShape.classList.toggle('active', state.shape !== 'free');
  });
  const btnUndo = document.getElementById('btn-undo');
  if (btnUndo) btnUndo.addEventListener('click', () => { if (engine.undo()) engine.render(ctx); });

  state.fillOnly = false;
  if (btnFill) {
    btnFill.addEventListener('click', () => {
      state.fillOnly = !state.fillOnly;
      engine.fillOnly = state.fillOnly;
      btnFill.classList.toggle('active', state.fillOnly);
      btnFill.textContent = state.fillOnly ? 'Fill ✓' : 'Fill';
      if (infoDescEl) infoDescEl.textContent = state.fillOnly
        ? 'Fill Only ON — paints into empty space without overwriting existing blocks'
        : 'Fill Only OFF — painting overwrites existing blocks as usual';
    });
  }

  if (sizeSlider) {
    sizeSlider.addEventListener('input', () => setBrushSize(sizeSlider.value));
    setBrushSize(state.brushSize);
  }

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
        const modeMap = { HEAT: 'heat', FREEZE: 'cool', SPARK: 'spark', BLAST: 'blast', STIR: 'mix', ERASER: 'erase', LIGHTNING: 'lightning', RIFLE: 'rifle', SHOTGUN: 'shotgun', RAILGUN: 'railgun', RPG: 'rpg', METEOR: 'meteor', NUKE: 'nuke', WIND_TOOL: 'wind', SHOCK_TOOL: 'shock', TORNADO: 'tornado', NEUTRON: 'neutron', EMP_TOOL: 'emp', BUNKER_BUSTER: 'bunkerbuster', CLUSTER_BOMB: 'cluster', FLAMETHROWER: 'flamethrower', PLASMA_CUTTER: 'plasmacutter', ORBITAL_LASER: 'orbital' };
        const m = modeMap[t.key] || 'paint';
        const btn = document.createElement('button');
        btn.className = 'el-pill' + (state.mode === m ? ' selected' : '');
        btn.innerHTML = `<span class="swatch" style="background:rgb(${t.color[0]},${t.color[1]},${t.color[2]})"></span><span>${t.name}</span>`;
        btn.title = t.desc;
        btn.addEventListener('click', () => { setMode(state.mode === m ? null : m); });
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
      btn.addEventListener('click', () => {
        if (state.mode === 'paint' && state.selectedEl === id) setMode(null);
        else selectElement(id);
      });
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
    if (state.pointerDown && state.mode && state.curGX >= 0 && state.mode !== 'blast' && state.mode !== 'mix' && state.mode !== 'lightning' && state.mode !== 'shock' && state.mode !== 'tornado' && state.mode !== 'emp' && state.mode !== 'orbital' && !isGunMode(state.mode)) {
      engine.beginBrushFrame();
      applyAt(state.curGX, state.curGY, 0, 0);
    }
    if (!engine.paused) {
      speedAccum += SPEEDS[speedIdx];
      while (speedAccum >= 1) { engine.step(); stepCount++; speedAccum -= 1; }
    }
    engine.render(ctx);
    if (state.curGX >= 0) updateInspector(state.curGX, state.curGY);
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
})();
