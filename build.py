#!/usr/bin/env python3
"""Bundle modular src/ files into single-file /workspace/games/element-sandbox/index.html."""
from pathlib import Path

root = Path("/workspace/games/element-sandbox")
css = (root / "src/style.css").read_text(encoding="utf-8")
js_parts = [
    (root / "src/elements.js").read_text(encoding="utf-8"),
    (root / "src/audio.js").read_text(encoding="utf-8"),
    (root / "src/engine.js").read_text(encoding="utf-8"),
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
      <button id="btn-step" class="top-btn">+1</button>
      <button id="btn-heatview" class="top-btn">Thermal</button>
      <button id="btn-presets" class="top-btn">Presets</button>
      <button id="btn-clear" class="top-btn">Clear</button>
      <button id="btn-sound" class="top-btn">SFX</button>
    </div>
  </header>

  <main id="stage">
    <canvas id="sim-canvas"></canvas>
    <div id="inspector">Empty · 20°C</div>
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
      <div id="size-group">
        <button class="size-btn" data-size="1">1</button>
        <button class="size-btn" data-size="3">3</button>
        <button class="size-btn active" data-size="6">6</button>
        <button class="size-btn" data-size="12">12</button>
        <button class="size-btn" data-size="20">20</button>
      </div>
      <input id="el-search" type="search" placeholder="Search 150+..." autocomplete="off">
    </div>

    <div id="cat-tabs"></div>
    <div id="el-grid"></div>
  </section>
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
