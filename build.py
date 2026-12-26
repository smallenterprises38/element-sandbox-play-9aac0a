#!/usr/bin/env python3
"""Bundle modular src/ files into single-file /workspace/games/element-sandbox/index.html."""
from pathlib import Path

root = Path("/workspace/games/element-sandbox")
css = (root / "src/style.css").read_text(encoding="utf-8")
js_parts = [
    (root / "src/elements.js").read_text(encoding="utf-8"),
    (root / "src/audio.js").read_text(encoding="utf-8"),
    (root / "src/engine.js").read_text(encoding="utf-8"),
    (root / "src/surprise.js").read_text(encoding="utf-8"),
    (root / "src/potions.js").read_text(encoding="utf-8"),
    (root / "src/air.js").read_text(encoding="utf-8"),
    (root / "src/chem.js").read_text(encoding="utf-8"),
    (root / "src/v27.js").read_text(encoding="utf-8"),
    (root / "src/v28.js").read_text(encoding="utf-8"),
    (root / "src/presets.js").read_text(encoding="utf-8"),
    (root / "src/ui.js").read_text(encoding="utf-8"),
]
js = "\n\n".join(js_parts)

html = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<link rel="icon" href="data:,">
<title>Crucible Sandbox — Pixel Element &amp; Metallurgy Sim</title>
<style>
{css}
</style>
</head>
<body>
<div id="app">
  <header id="topbar">
    <div class="brand">CRUCIBLE</div>
    <div class="top-actions">
      <button id="btn-play" class="top-btn">Pause</button>
      <button id="btn-speed" class="top-btn" type="button">1x</button>
      <button id="btn-heatview" class="top-btn">Thermal</button>
      <button id="btn-presets" class="top-btn">Presets</button>
      <button id="btn-save" class="top-btn">Save</button>
      <button id="btn-undo" class="top-btn" type="button">Undo</button>
      <button id="btn-clear" class="top-btn">Clear</button>
      <button id="btn-sound" class="top-btn">SFX</button>
    </div>
  </header>

  <main id="stage">
    <canvas id="sim-canvas"></canvas>
    <div id="inspector">Empty · 20°C</div>
    <button id="zoom-reset" class="hidden" type="button">1.0x · Reset</button>
    <div id="brush-ring"></div>
  </main>

  <section id="dock">
    <div id="mode-bar">
      <button class="mode-btn active" data-mode="paint">Paint</button>
      <button class="mode-btn" data-mode="heat">Heat</button>
      <button class="mode-btn" data-mode="mix">Move/Mix</button>
      <button class="mode-btn" data-mode="cool">Cool</button>
      <button class="mode-btn" data-mode="erase">Erase</button>
    </div>

    <div id="util-row">
      <div id="active-badge">
        <span id="active-swatch"></span>
        <span id="active-label">Gold</span>
      </div>
      <div id="size-control">
        <span class="size-lbl">Size</span>
        <span id="size-dot-wrap"><span id="size-dot"></span></span>
        <input id="size-slider" type="range" min="1" max="30" value="6" aria-label="Brush size">
        <span id="size-val">6</span>
      </div>
      <button id="btn-fill" class="fill-btn" type="button" title="Paint only into empty space without erasing existing materials">Fill</button>
      <button id="btn-shape" class="fill-btn" type="button" title="Shape: Free / Line / Box">Free</button>
      <input id="el-search" type="search" placeholder="Search 235+..." autocomplete="off">
    </div>

    <div id="cat-tabs"></div>
    <div id="el-info">
      <div id="el-info-head">
        <span id="el-info-name">Gold</span>
        <span id="el-info-badges"></span>
      </div>
      <div id="el-info-desc"></div>
    </div>
    <div id="el-grid"></div>
  </section>
</div>

<div id="save-modal" class="modal hidden">
  <div class="modal-card">
    <div class="modal-head">
      <span>Save / Load Slots</span>
      <button id="btn-close-save" class="top-btn">Close</button>
    </div>
    <div id="save-list"></div>
  </div>
</div>

<div id="preset-modal" class="modal hidden">
  <div class="modal-card">
    <div class="modal-head">
      <span>Scene Presets</span>
      <button id="btn-close-presets" class="top-btn">Close</button>
    </div>
    <div id="preset-list"></div>
  </div>
</div>

<script>
{js}
</script>
</body>
</html>
"""

out = root / "index.html"
out.write_text(html, encoding="utf-8")
print(f"Built {out} ({len(html):,} bytes)")
