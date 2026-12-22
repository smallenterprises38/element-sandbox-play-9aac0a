// ============================================================================
// HIGH-PERFORMANCE 60FPS FALLING-SAND & METALLURGY SIMULATION ENGINE
// ============================================================================

class SandboxEngine {
  constructor(w, h, audio) {
    this.w = w;
    this.h = h;
    this.n = w * h;
    this.audio = audio || null;

    this.mat = new Uint16Array(this.n);
    this.phase = new Uint8Array(this.n);     // 0 = solid/normal, 1 = molten
    this.temp = new Float32Array(this.n);
    this.life = new Uint16Array(this.n);
    this.colorVar = new Uint8Array(this.n);
    this.updated = new Uint8Array(this.n);
    this.charge = new Uint8Array(this.n);
    this.cloneMat = new Uint16Array(this.n);
    this.brushMark = new Uint32Array(this.n);
    this.brushTick = 1;

    this.frame = 0;
    this.stamp = 1;
    this.paused = false;
    this.heatView = false;

    this.imgData = new ImageData(w, h);
    this.pixels32 = new Uint32Array(this.imgData.data.buffer);

    // Subtle visual particles for brush feedback (Heat embers / Cool frost / Sparks)
    this.fx = [];

    this.clear();
  }

  clear() {
    this.mat.fill(0);
    this.phase.fill(0);
    this.temp.fill(20);
    this.life.fill(0);
    this.charge.fill(0);
    this.cloneMat.fill(0);
    this.updated.fill(0);
    this.brushMark.fill(0);
    this.fx.length = 0;
  }


  // Flood-fill toggle a connected Switch cluster ON (life=1) <-> OFF (life=0)
  toggleSwitchCluster(gx, gy) {
    if (gx < 0 || gx >= this.w || gy < 0 || gy >= this.h) return null;
    const startIdx = gy * this.w + gx;
    if (this.mat[startIdx] !== EL.SWITCH) return null;
    const newState = this.life[startIdx] === 1 ? 0 : 1;
    const W = this.w, H = this.h;
    const queue = [startIdx];
    const visited = new Set([startIdx]);
    let count = 0;
    while (queue.length > 0 && count < 800) {
      const idx = queue.pop();
      this.life[idx] = newState;
      if (newState === 0) this.charge[idx] = 0;
      count++;
      const x = idx % W, y = (idx / W) | 0;
      const nbs = [
        x > 0 ? idx - 1 : -1,
        x < W - 1 ? idx + 1 : -1,
        y > 0 ? idx - W : -1,
        y < H - 1 ? idx + W : -1,
      ];
      for (let k = 0; k < 4; k++) {
        const j = nbs[k];
        if (j >= 0 && !visited.has(j) && this.mat[j] === EL.SWITCH) {
          visited.add(j);
          queue.push(j);
        }
      }
    }
    if (this.audio) this.audio.playZap();
    return newState;
  }

  idx(x, y) {
    return y * this.w + x;
  }

  inBounds(x, y) {
    return x >= 0 && x < this.w && y >= 0 && y < this.h;
  }

  setCell(x, y, id, forcedPhase = 0, forcedTemp = null) {
    if (x < 0 || x >= this.w || y < 0 || y >= this.h) return;
    const i = y * this.w + x;
    const el = ELEMENTS[id];
    if (!el) return;
    this.mat[i] = id;
    this.phase[i] = forcedPhase;
    this.temp[i] = forcedTemp !== null ? forcedTemp : el.defaultTemp;
    this.colorVar[i] = (Math.random() * 256) | 0;
    this.charge[i] = 0;
    this.cloneMat[i] = 0;
    if (id === EL.FIRE) this.life[i] = 28 + ((Math.random() * 36) | 0);
    else if (id === EL.PLASMA) this.life[i] = 24 + ((Math.random() * 28) | 0);
    else if (id === EL.SMOKE) this.life[i] = 110 + ((Math.random() * 140) | 0);
    else if (id === EL.STEAM) this.life[i] = 180 + ((Math.random() * 180) | 0);
    else if (id === EL.ACID_GAS) this.life[i] = 120 + ((Math.random() * 120) | 0);
    else this.life[i] = 0;
  }

  swap(i, j) {
    let t;
    t = this.mat[i];      this.mat[i] = this.mat[j];           this.mat[j] = t;
    t = this.phase[i];    this.phase[i] = this.phase[j];       this.phase[j] = t;
    t = this.temp[i];     this.temp[i] = this.temp[j];         this.temp[j] = t;
    t = this.life[i];     this.life[i] = this.life[j];         this.life[j] = t;
    t = this.colorVar[i]; this.colorVar[i] = this.colorVar[j]; this.colorVar[j] = t;
    t = this.charge[i];   this.charge[i] = this.charge[j];     this.charge[j] = t;
    t = this.cloneMat[i]; this.cloneMat[i] = this.cloneMat[j]; this.cloneMat[j] = t;
    this.updated[i] = this.stamp;
    this.updated[j] = this.stamp;
  }

  isMovable(i) {
    const id = this.mat[i];
    if (id === 0) return false;
    if (this.phase[i] === 1) return true; // Molten!
    const st = ELEMENTS[id].state;
    return st === STATE_POWDER || st === STATE_LIQUID || st === STATE_GAS;
  }

  // ==================== UNIVERSAL MOLTEN MIXING ====================
  // Converts BOTH cells into a single unified alloy/blend material ID so they
  // share one density & melting point and NEVER re-layer when cooling!
  tryMixPair(i, j, aggressive = false) {
    const a = this.mat[i];
    const b = this.mat[j];
    if (a === 0 || b === 0 || a === b) return false;

    const elA = ELEMENTS[a];
    const elB = ELEMENTS[b];
    if (!elA || !elB) return false;

    const moltenA = this.phase[i] === 1 || a === EL.MERCURY;
    const moltenB = this.phase[j] === 1 || b === EL.MERCURY;

    // 1. Molten Iron/Steel + Coal/Charcoal -> Steel
    if (moltenA && (a === EL.IRON) && (b === EL.COAL || b === EL.CHARCOAL)) {
      const avgT = Math.max(this.temp[i], 1460);
      this.mat[i] = EL.STEEL; this.phase[i] = 1; this.temp[i] = avgT;
      this.mat[j] = EL.STEEL; this.phase[j] = 1; this.temp[j] = avgT;
      return true;
    }
    if (moltenB && (b === EL.IRON) && (a === EL.COAL || a === EL.CHARCOAL)) {
      const avgT = Math.max(this.temp[j], 1460);
      this.mat[i] = EL.STEEL; this.phase[i] = 1; this.temp[i] = avgT;
      this.mat[j] = EL.STEEL; this.phase[j] = 1; this.temp[j] = avgT;
      return true;
    }

    // 2. Mercury + Solid Gold/Silver -> Amalgam
    if ((a === EL.MERCURY && (b === EL.GOLD || b === EL.SILVER)) ||
        (b === EL.MERCURY && (a === EL.GOLD || a === EL.SILVER))) {
      const mixId = getOrCreateMix(a, b);
      if (mixId) {
        const avgT = (this.temp[i] + this.temp[j]) * 0.5;
        const ph = avgT >= ELEMENTS[mixId].mp ? 1 : 0;
        this.mat[i] = mixId; this.phase[i] = ph; this.temp[i] = avgT;
        this.mat[j] = mixId; this.phase[j] = ph; this.temp[j] = avgT;
        return true;
      }
    }

    // 3. Any two molten metals/alloys (or molten glass + molten metal) -> Unified Alloy!
    if (moltenA && moltenB) {
      if (!aggressive && Math.random() > 0.16) return false;
      const mixId = getOrCreateMix(a, b);
      if (mixId) {
        const avgT = (this.temp[i] + this.temp[j]) * 0.5;
        const mixEl = ELEMENTS[mixId];
        // Keep molten while above its blended melting point (or slightly warm during stirring)
        const ph = avgT >= mixEl.mp - 20 ? 1 : 0;
        this.mat[i] = mixId; this.phase[i] = ph; this.temp[i] = avgT;
        this.mat[j] = mixId; this.phase[j] = ph; this.temp[j] = avgT;
        return true;
      }
    }

    return false;
  }

  // ==================== EXPLOSION ====================
  explode(cx, cy, radius, tempBoost = 1400, spawnMat = 0) {
    if (this.audio) this.audio.playBoom(radius);
    const r2 = radius * radius;
    const x0 = Math.max(1, cx - radius);
    const x1 = Math.min(this.w - 2, cx + radius);
    const y0 = Math.max(1, cy - radius);
    const y1 = Math.min(this.h - 2, cy + radius);

    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = x - cx, dy = y - cy;
        const d2 = dx * dx + dy * dy;
        if (d2 > r2) continue;
        const i = y * this.w + x;
        const id = this.mat[i];
        if (id === EL.WALL || id === EL.CRUCIBLE || id === EL.VOID) continue;
        const el = ELEMENTS[id];
        // Tough metals & machines resist outer edge of blast
        const distNorm = Math.sqrt(d2) / radius;
        if (id !== 0 && el.state === STATE_MACHINE && distNorm > 0.45) continue;
        if (id === EL.TUNGSTEN && distNorm > 0.35) continue;

        this.temp[i] = Math.min(3800, this.temp[i] + tempBoost * (1 - distNorm * 0.6));

        // Chain detonation of nearby explosives!
        if (id === EL.TNT || id === EL.C4 || id === EL.GUNPOWDER || id === EL.BLACK_POWDER ||
            id === EL.NITROGLYCERIN || id === EL.FLASH_POWDER || id === EL.NAPALM_BOMB) {
          if (distNorm < 0.85 && Math.random() < 0.65) {
            this.mat[i] = EL.FIRE;
            this.phase[i] = 0;
            this.life[i] = 35;
            if (id === EL.NAPALM_BOMB) this.setCell(x, y, EL.NAPALM, 0, 600);
            continue;
          }
        }

        if (distNorm < 0.72 || id === EL.GLASS || el.state !== STATE_SOLID || Math.random() < 0.55) {
          if (spawnMat && Math.random() < 0.35) {
            this.setCell(x, y, spawnMat, 0, 650);
          } else if (Math.random() < 0.65) {
            this.setCell(x, y, EL.FIRE, 0, 950 + Math.random() * 400);
          } else {
            this.setCell(x, y, EL.SMOKE, 0, 220);
          }
        }
      }
    }
  }

  // ==================== FINGER-DRAG BRUSH TOOLS ====================
  paintBrush(cx, cy, radius, matId) {
    const r = Math.max(0, radius | 0);
    const r2 = r * r;
    const isErase = matId === 0;
    const el = ELEMENTS[matId];
    const isSolidish = el && (el.state === STATE_SOLID || el.state === STATE_MACHINE);

    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (r > 0 && dx * dx + dy * dy > r2 + 0.5) continue;
        const x = cx + dx, y = cy + dy;
        if (x < 0 || x >= this.w || y < 0 || y >= this.h) continue;
        const i = y * this.w + x;
        if (isErase) {
          this.mat[i] = 0;
          this.phase[i] = 0;
          this.temp[i] = 20;
          this.life[i] = 0;
          this.charge[i] = 0;
          this.cloneMat[i] = 0;
        } else {
          // Don't overwrite solid/machine walls with loose powders/liquids unless empty
          const cur = this.mat[i];
          if (cur === 0 || isSolidish || cur === EL.FIRE || cur === EL.SMOKE || cur === EL.STEAM) {
            // Slight organic scatter for gases/powders when radius > 2
            if (!isSolidish && r > 2 && el.state !== STATE_LIQUID && Math.random() < 0.25) continue;
            this.setCell(x, y, matId);
          }
        }
      }
    }
  }

  beginBrushFrame() {
    this.brushTick = (this.brushTick + 1) >>> 0;
    if (this.brushTick === 0) { this.brushMark.fill(0); this.brushTick = 1; }
  }

  // Heat-up finger-drag brush: smooth, controllable +40°C/tick per pixel regardless of brush size
  applyHeatBrush(cx, cy, radius) {
    const r = Math.max(1, radius | 0);
    const r2 = r * r;
    const mark = this.brushMark;
    const tick = this.brushTick;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > r2 + 0.25) continue;
        const x = cx + dx, y = cy + dy;
        if (x < 0 || x >= this.w || y < 0 || y >= this.h) continue;
        const i = y * this.w + x;
        if (mark[i] === tick) continue;
        mark[i] = tick;
        const id = this.mat[i];
        if (id === EL.INSULATOR || id === EL.WALL) {
          this.temp[i] = Math.min(600, this.temp[i] + 20);
          continue;
        }
        if (id === EL.CRUCIBLE) {
          this.temp[i] = Math.min(900, this.temp[i] + 15);
          continue;
        }
        this.temp[i] = Math.min(4000, this.temp[i] + 40);
        // Immediate melt check so user sees instant responsiveness under finger!
        if (id !== 0 && this.phase[i] === 0) {
          const el = ELEMENTS[id];
          if (this.temp[i] >= el.mp) {
            if (el.meltTo) {
              const target = EL[el.meltTo];
              this.mat[i] = target;
              this.phase[i] = (target === EL.GLASS) ? 1 : 0;
            } else {
              this.phase[i] = 1;
            }
          }
        }
      }
    }
    // Subtle warm ember fx
    if (this.fx.length < 160) {
      for (let k = 0; k < 3; k++) {
        const a = Math.random() * 6.283;
        const d = Math.random() * r;
        this.fx.push({ x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d, vy: -0.35 - Math.random() * 0.4, life: 12, kind: 1 });
      }
    }
  }

  // Cool-down finger-drag brush: smooth, controllable -40°C/tick per pixel regardless of brush size
  applyCoolBrush(cx, cy, radius) {
    const r = Math.max(1, radius | 0);
    const r2 = r * r;
    const mark = this.brushMark;
    const tick = this.brushTick;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > r2 + 0.25) continue;
        const x = cx + dx, y = cy + dy;
        if (x < 0 || x >= this.w || y < 0 || y >= this.h) continue;
        const i = y * this.w + x;
        if (mark[i] === tick) continue;
        mark[i] = tick;
        this.temp[i] = Math.max(-200, this.temp[i] - 40);
        const id = this.mat[i];
        if (id === EL.FIRE || id === EL.PLASMA) {
          this.mat[i] = EL.SMOKE;
          this.life[i] = 30;
          continue;
        }
        // Immediate solidification check under finger!
        if (id !== 0 && this.phase[i] === 1) {
          const el = ELEMENTS[id];
          if (this.temp[i] < el.mp - 5) {
            this.phase[i] = 0;
          }
        } else if (id === EL.LAVA || id === EL.MAGMA) {
          if (this.temp[i] < 700) this.mat[i] = EL.OBSIDIAN;
        } else if (id === EL.WATER && this.temp[i] < 0) {
          this.mat[i] = EL.ICE;
        }
      }
    }
    // Subtle pale silver frost fx (no cyan/teal!)
    if (this.fx.length < 160) {
      for (let k = 0; k < 3; k++) {
        const a = Math.random() * 6.283;
        const d = Math.random() * r;
        this.fx.push({ x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d, vy: 0.2 + Math.random() * 0.3, life: 12, kind: 2 });
      }
    }
  }

  // Move / Mix finger-drag brush: physically pushes/drags/swirls movable pixels
  // along finger velocity (vx, vy) AND aggressively alloys/mixes molten materials!
  applyMoveMixBrush(cx, cy, radius, vx, vy) {
    const r = Math.max(4, radius | 0);
    const r2 = r * r;
    const speed = Math.hypot(vx, vy);
    const dirX = speed > 0.2 ? Math.max(-3, Math.min(3, Math.round(vx * 0.8))) : 0;
    const dirY = speed > 0.2 ? Math.max(-3, Math.min(3, Math.round(vy * 0.8))) : 0;

    // Step 1: Aggressively mix any different molten/liquid pairs inside the brush!
    // Even across 2px reach so dragging through molten Gold + Iron homogenizes them completely!
    const offsets = [[1,0],[0,1],[-1,0],[0,-1],[2,0],[0,2],[1,1],[-1,1]];
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > r2) continue;
        const x = cx + dx, y = cy + dy;
        if (x < 1 || x >= this.w - 1 || y < 1 || y >= this.h - 1) continue;
        const i = y * this.w + x;
        if (this.mat[i] === 0) continue;
        if (this.phase[i] === 1 || this.mat[i] === EL.MERCURY) {
          for (let k = 0; k < offsets.length; k++) {
            const nx = x + offsets[k][0], ny = y + offsets[k][1];
            if (nx < 1 || nx >= this.w - 1 || ny < 1 || ny >= this.h - 1) continue;
            const j = ny * this.w + nx;
            if (this.mat[j] !== 0 && this.mat[j] !== this.mat[i]) {
              this.tryMixPair(i, j, true);
            }
          }
        }
      }
    }

    // Step 2: Physically push & swirl movable pixels along finger drag vector (vx, vy)
    // Iterate opposite to drag direction to avoid overwriting moved pixels
    const xStart = dirX > 0 ? r : -r;
    const xEnd   = dirX > 0 ? -r - 1 : r + 1;
    const xStep  = dirX > 0 ? -1 : 1;
    const yStart = dirY > 0 ? r : -r;
    const yEnd   = dirY > 0 ? -r - 1 : r + 1;
    const yStep  = dirY > 0 ? -1 : 1;

    for (let dy = yStart; dy !== yEnd; dy += yStep) {
      for (let dx = xStart; dx !== xEnd; dx += xStep) {
        if (dx * dx + dy * dy > r2) continue;
        const x = cx + dx, y = cy + dy;
        if (x < 1 || x >= this.w - 1 || y < 1 || y >= this.h - 1) continue;
        const i = y * this.w + x;
        if (!this.isMovable(i)) continue;

        // Combine finger velocity with subtle vortex swirl
        const swirlX = Math.round(-dy * 0.25);
        const swirlY = Math.round(dx * 0.25);
        const tx = x + (dirX !== 0 ? dirX : swirlX) + ((Math.random() * 3 - 1) | 0);
        const ty = y + (dirY !== 0 ? dirY : swirlY) + ((Math.random() * 3 - 1) | 0);
        if (tx < 1 || tx >= this.w - 1 || ty < 1 || ty >= this.h - 1) continue;
        const j = ty * this.w + tx;
        if (this.mat[j] === 0 || this.isMovable(j)) {
          this.swap(i, j);
          // Re-check mix at destination!
          if (this.phase[j] === 1) {
            const adj = j + (Math.random() < 0.5 ? 1 : this.w);
            if (adj < this.n && this.mat[adj] !== this.mat[j]) this.tryMixPair(j, adj, true);
          }
        }
      }
    }
  }

  applySparkBrush(cx, cy, radius) {
    const r = Math.max(2, radius | 0);
    const r2 = r * r;
    if (this.audio) this.audio.playZap();
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > r2) continue;
        const x = cx + dx, y = cy + dy;
        if (x < 0 || x >= this.w || y < 0 || y >= this.h) continue;
        const i = y * this.w + x;
        const id = this.mat[i];
        if (id === 0) {
          if (Math.random() < 0.12) this.setCell(x, y, EL.FIRE, 0, 900);
          continue;
        }
        const el = ELEMENTS[id];
        if (el.elec > 0.15) {
          this.charge[i] = 5;
          this.temp[i] = Math.min(3500, this.temp[i] + 40);
        } else if (id === EL.C4) {
          this.explode(x, y, 13, 2000);
        } else if (id === EL.TNT || id === EL.NITROGLYCERIN) {
          this.explode(x, y, 10, 1600);
        } else if (id === EL.GUNPOWDER || id === EL.BLACK_POWDER || id === EL.FLASH_POWDER) {
          this.explode(x, y, 6, 1300);
        } else if (el.flammable > 0.3) {
          this.temp[i] = Math.max(this.temp[i], el.burnTemp + 200);
        }
      }
    }
  }


  // Lightning finger-tap/drag tool: jagged high-voltage bolt that superheats, arcs through metals & ignites explosives
  applyLightningBrush(cx, cy, radius) {
    const W = this.w, H = this.h;
    if (this.audio) this.audio.playZap();
    let x = Math.max(2, Math.min(W - 3, cx + ((Math.random() * 14 - 7) | 0)));
    let y = Math.max(1, cy - Math.min(58, Math.max(22, radius * 5)));
    const targetY = Math.min(H - 2, cy + 4);
    let steps = 0;

    while (y <= targetY && steps++ < 120) {
      // Steer jaggedly toward (cx, cy), homing tightly near impact
      const dx = cx - x;
      const distY = Math.max(1, cy - y);
      const stepX = distY <= 6 ? Math.sign(dx) : ((Math.random() < 0.72 ? Math.sign(dx) : 0) + ((Math.random() * 3 - 1) | 0));
      x = Math.max(1, Math.min(W - 2, x + stepX));
      y = Math.min(H - 2, y + 1 + (Math.random() < 0.35 ? 1 : 0));

      const i = y * W + x;
      const id = this.mat[i];
      if (this.fx.length < 320) {
        this.fx.push({ x, y, vy: 0, life: 5, kind: 3 });
        if (x + 1 < W && Math.random() < 0.4) this.fx.push({ x: x + 1, y, vy: 0, life: 3, kind: 3 });
      }
      this.temp[i] = Math.min(3600, this.temp[i] + 550);

      if (id !== 0) {
        const el = ELEMENTS[id];
        if (el.elec > 0.15) {
          this.charge[i] = 5;
          this.temp[i] = Math.min(3600, this.temp[i] + 450);
          // Branch small arc to neighbors
          for (let oy = -2; oy <= 2; oy++) {
            for (let ox = -2; ox <= 2; ox++) {
              const nx = x + ox, ny = y + oy;
              if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
              const ni = ny * W + nx;
              if (this.mat[ni] !== 0 && ELEMENTS[this.mat[ni]].elec > 0.15) this.charge[ni] = 5;
            }
          }
        } else if (id === EL.C4) {
          this.explode(x, y, 13, 2200);
          break;
        } else if (id === EL.TNT || id === EL.NITROGLYCERIN) {
          this.explode(x, y, 10, 1700);
          break;
        } else if (id === EL.GUNPOWDER || id === EL.BLACK_POWDER || id === EL.FLASH_POWDER) {
          this.explode(x, y, 7, 1400);
          break;
        } else if (el.flammable > 0.25) {
          this.temp[i] = Math.max(this.temp[i], el.burnTemp + 350);
          if (y > 0 && this.mat[i - W] === 0) this.setCell(x, y - 1, EL.FIRE, 0, 1200);
        } else if (el.state === STATE_SOLID || el.state === STATE_POWDER) {
          if (this.temp[i] >= el.mp && !el.meltTo) this.phase[i] = 1;
          else if (id === EL.SAND && this.temp[i] >= 1650) { this.mat[i] = EL.GLASS; this.phase[i] = 1; }
          if (y >= cy - 2) break;
        }
      }
    }
    // Guaranteed impact arc around (cx, cy)
    for (let oy = -3; oy <= 3; oy++) {
      for (let ox = -3; ox <= 3; ox++) {
        if (ox * ox + oy * oy > 9) continue;
        const ix = cx + ox, iy = cy + oy;
        if (ix < 0 || ix >= W || iy < 0 || iy >= H) continue;
        const ii = iy * W + ix;
        this.temp[ii] = Math.min(3600, this.temp[ii] + 650);
        const iid = this.mat[ii];
        if (iid !== 0) {
          const iel = ELEMENTS[iid];
          if (iel.elec > 0.15) this.charge[ii] = 5;
          else if (iid === EL.C4) this.explode(ix, iy, 13, 2200);
          else if (iid === EL.TNT || iid === EL.NITROGLYCERIN) this.explode(ix, iy, 10, 1700);
          else if (iid === EL.GUNPOWDER || iid === EL.BLACK_POWDER || iid === EL.FLASH_POWDER) this.explode(ix, iy, 7, 1400);
          else if (iel.flammable > 0.25) this.temp[ii] = Math.max(this.temp[ii], iel.burnTemp + 350);
        }
      }
    }
  }

  // ==================== MAIN SIMULATION STEP ====================
  step() {
    this.frame++;
    this.stamp = (this.stamp % 250) + 1;
    const W = this.w, H = this.h;
    const leftToRight = (this.frame & 1) === 0;
    const s = this.stamp;

    // Update subtle FX particles
    for (let k = this.fx.length - 1; k >= 0; k--) {
      const p = this.fx[k];
      p.y += p.vy;
      p.life--;
      if (p.life <= 0) this.fx.splice(k, 1);
    }

    // Bottom-to-top scan, alternating horizontal direction for symmetric piles
    for (let y = H - 1; y >= 0; y--) {
      const row = y * W;
      for (let xi = 0; xi < W; xi++) {
        const x = leftToRight ? xi : (W - 1 - xi);
        const i = row + x;
        if (this.updated[i] === s) continue;
        const id = this.mat[i];

        // Empty air slowly relaxes toward room temp (20°C)
        if (id === 0) {
          const t = this.temp[i];
          if (t > 20.5 || t < 19.5) this.temp[i] = t + (20 - t) * 0.006;
          continue;
        }

        const el = ELEMENTS[id];
        if (!el) continue;

        // ---- 1. HEAT CONDUCTION ----
        let curT = this.temp[i];
        if (el.cond > 0.005) {
          const c = el.cond * 0.22;
          if (x > 0)     { const j = i - 1; const mj = this.mat[j]; const cj = mj ? Math.min(c, ELEMENTS[mj].cond * 0.22) : c * 0.003; const d = (this.temp[j] - curT) * cj; curT += d; this.temp[j] -= d; }
          if (x < W - 1) { const j = i + 1; const mj = this.mat[j]; const cj = mj ? Math.min(c, ELEMENTS[mj].cond * 0.22) : c * 0.003; const d = (this.temp[j] - curT) * cj; curT += d; this.temp[j] -= d; }
          if (y > 0)     { const j = i - W; const mj = this.mat[j]; const cj = mj ? Math.min(c, ELEMENTS[mj].cond * 0.22) : c * 0.003; const d = (this.temp[j] - curT) * cj; curT += d; this.temp[j] -= d; }
          if (y < H - 1) { const j = i + W; const mj = this.mat[j]; const cj = mj ? Math.min(c, ELEMENTS[mj].cond * 0.22) : c * 0.003; const d = (this.temp[j] - curT) * cj; curT += d; this.temp[j] -= d; }
          this.temp[i] = curT;
        }

        // ---- 2. RADIOACTIVITY ----
        if (el.radioactive > 0) {
          const targetT = el.radioactive === 2 ? 920 : 420;
          if (curT < targetT) { curT += el.radioactive * 1.6; this.temp[i] = curT; }
          if (Math.random() < 0.004 * el.radioactive && y > 0 && this.mat[i - W] === 0) {
            this.setCell(x, y - 1, EL.FIRE, 0, 500);
          }
        }

        // ---- 3. ELECTRICITY PROPAGATION (unlimited-distance conductive spark wave) ----
        const ch = this.charge[i];
        if (ch > 0) {
          if (id === EL.NICHROME) { curT = Math.min(1300, curT + 65); this.temp[i] = curT; }
          else if (el.isMetal) { curT = Math.min(2000, curT + 3); this.temp[i] = curT; }

          if (ch >= 4) {
            const nbs = [
              x > 0 ? i - 1 : -1,
              x < W - 1 ? i + 1 : -1,
              y > 0 ? i - W : -1,
              y < H - 1 ? i + W : -1
            ];
            for (let k = 0; k < 4; k++) {
              const j = nbs[k];
              if (j < 0) continue;
              const nid = this.mat[j];
              if (nid === 0) continue;
              const nel = ELEMENTS[nid];
              if (nel.elec > 0.2 && this.charge[j] === 0) {
                if (nid !== EL.SWITCH || this.life[j] === 1) {
                  this.charge[j] = 5;
                }
              } else if (nid === EL.C4) {
                this.explode(j % W, (j / W) | 0, 13, 2200);
              } else if (nid === EL.TNT || nid === EL.NITROGLYCERIN) {
                this.explode(j % W, (j / W) | 0, 10, 1600);
              } else if (nid === EL.GUNPOWDER || nid === EL.BLACK_POWDER || nid === EL.FLASH_POWDER) {
                this.explode(j % W, (j / W) | 0, 6, 1300);
              } else if (nid === EL.METHANE || nid === EL.HYDROGEN || nid === EL.PROPANE) {
                this.explode(j % W, (j / W) | 0, 5, 1100);
              } else if (nid === EL.FUSE || nel.flammable > 0.6) {
                this.temp[j] = Math.max(this.temp[j], nel.burnTemp + 150);
              }
            }
          }
          this.charge[i] = ch - 1;
        }

        // ---- 4. MACHINES ----
        if (el.state === STATE_MACHINE) {
          this.stepMachine(x, y, i, id);
          continue;
        }

        // ---- 5. PHASE TRANSITIONS & THERMAL REACTIONS ----
        let ph = this.phase[i];
        if (ph === 0) {
          if (curT >= el.mp) {
            if (el.meltTo) {
              const target = EL[el.meltTo];
              this.mat[i] = target;
              this.phase[i] = (target === EL.GLASS) ? 1 : 0;
              continue;
            } else if (el.state === STATE_SOLID || el.state === STATE_POWDER) {
              this.phase[i] = 1;
              ph = 1;
            }
          }
          // Special solid/powder thermal reactions
          if (id === EL.CLAY && curT > 600) { this.mat[i] = EL.BRICK; continue; }
          if (id === EL.MUD && curT > 110) {
            this.mat[i] = EL.SOIL;
            if (y > 0 && this.mat[i - W] === 0) this.setCell(x, y - 1, EL.STEAM, 0, 120);
            continue;
          }
          if (id === EL.DRY_ICE && curT > -70 && Math.random() < 0.08) {
            this.setCell(x, y, EL.CO2, 0, -40);
            continue;
          }
          if (id === EL.CHOCOLATE && curT > 260 && Math.random() < 0.12) {
            this.mat[i] = EL.CHARCOAL;
            this.phase[i] = 0;
            if (y > 0 && this.mat[i - W] === 0) this.setCell(x, y - 1, EL.SMOKE, 0, 180);
            continue;
          }
          if (id === EL.RUBBER && curT >= el.burnTemp && Math.random() < 0.14) {
            if (y > 0 && this.mat[i - W] === 0) this.setCell(x, y - 1, EL.SMOKE, 0, 260);
            if (Math.random() < 0.08) this.setCell(x, y, EL.FIRE, 0, 750);
          }
          if (id === EL.MAG_RIBBON && curT >= el.burnTemp) {
            this.temp[i] = Math.min(2800, curT + 220);
            if (y > 0 && this.mat[i - W] === 0 && Math.random() < 0.55) this.setCell(x, y - 1, EL.FIRE, 0, 2200);
            if (this.fx.length < 260 && Math.random() < 0.35) this.fx.push({ x, y: Math.max(0, y - 1), vy: -0.6, life: 8, kind: 3 });
            if (Math.random() < 0.09) { this.setCell(x, y, EL.ASH, 0, 1400); continue; }
          }
          if (id === EL.SUGAR && curT > 180 && Math.random() < 0.15) {
            this.mat[i] = EL.CHARCOAL;
            if (y > 0 && this.mat[i - W] === 0) this.setCell(x, y - 1, EL.STEAM, 0, 140);
            continue;
          }
          if (id === EL.LIMESTONE && curT > 850 && Math.random() < 0.04) {
            this.mat[i] = EL.CHALK;
            if (y > 0 && this.mat[i - W] === 0) this.setCell(x, y - 1, EL.CO2, 0, 300);
            continue;
          }
          // Liquid boiling / freezing
          if (el.state === STATE_LIQUID) {
            if (curT >= el.bp && el.boilTo) {
              if (id === EL.SALT_WATER && Math.random() < 0.25) {
                this.mat[i] = EL.SALT;
              } else {
                this.setCell(x, y, EL[el.boilTo], 0, curT);
              }
              continue;
            }
            if (curT <= el.fp && el.freezeTo) {
              this.mat[i] = EL[el.freezeTo];
              this.phase[i] = 0;
              continue;
            }
          }
        } else {
          // Molten solidifies when cooled below melting point
          if (curT < el.mp - 12) {
            this.phase[i] = 0;
            ph = 0;
          }
        }

        // ---- 6. COMBUSTION & EXPLOSIVES ----
        if (el.flammable > 0 && curT >= el.burnTemp) {
          if (id === EL.TNT || id === EL.NITROGLYCERIN) {
            this.explode(x, y, 10, 1700);
            continue;
          }
          if (id === EL.NAPALM_BOMB) {
            this.explode(x, y, 9, 1500, EL.NAPALM);
            continue;
          }
          if (id === EL.GUNPOWDER || id === EL.BLACK_POWDER || id === EL.FLASH_POWDER) {
            this.explode(x, y, id === EL.FLASH_POWDER ? 7 : 5, 1300);
            continue;
          }
          if (id === EL.METHANE || id === EL.HYDROGEN || id === EL.PROPANE || id === EL.LIQUID_H2) {
            this.explode(x, y, 4, 1100);
            continue;
          }
          if (id === EL.THERMITE) {
            this.temp[i] = 2600;
            // Thermite melts straight through adjacent metals & stone!
            if (y < H - 1) {
              const below = i + W;
              const bid = this.mat[below];
              if (bid !== 0 && bid !== EL.WALL && bid !== EL.CRUCIBLE && bid !== EL.TUNGSTEN) {
                this.temp[below] = Math.min(3000, this.temp[below] + 450);
              }
            }
            if (y > 0 && this.mat[i - W] === 0 && Math.random() < 0.5) {
              this.setCell(x, y - 1, EL.FIRE, 0, 1800);
            }
            if (Math.random() < 0.04) { this.mat[i] = EL.SLAG; this.temp[i] = 1500; continue; }
          } else if (id === EL.FUSE) {
            if (this.life[i] === 0) this.life[i] = 8;
            this.life[i]--;
            if (y > 0 && this.mat[i - W] === 0) this.setCell(x, y - 1, EL.FIRE, 0, 750);
            // Ignite adjacent fuse/explosives cleanly
            if (this.life[i] <= 1) {
              const nbs = [x>0?i-1:-1, x<W-1?i+1:-1, y>0?i-W:-1, y<H-1?i+W:-1];
              for (let k = 0; k < 4; k++) {
                const j = nbs[k];
                if (j >= 0 && this.mat[j] !== 0) this.temp[j] = Math.max(this.temp[j], 450);
              }
              this.setCell(x, y, EL.SMOKE, 0, 220);
              continue;
            }
          } else if (id === EL.FIREWORK) {
            // Launch upward then burst!
            if (this.life[i] === 0) this.life[i] = 28 + ((Math.random() * 24) | 0);
            this.life[i]--;
            if (this.life[i] <= 1 || y <= 6) {
              this.explode(x, y, 7, 1100);
              continue;
            }
            if (y > 1 && this.mat[i - W] === 0) {
              this.swap(i, i - W);
              this.setCell(x, y, EL.FIRE, 0, 700);
              continue;
            }
          } else if (id === EL.MAGNESIUM) {
            this.temp[i] = 2200;
            if (y > 0 && this.mat[i - W] === 0 && Math.random() < 0.7) {
              this.setCell(x, y - 1, EL.PLASMA, 0, 2400);
            }
            if (Math.random() < 0.08) { this.mat[i] = EL.ASH; continue; }
          } else {
            // General flammable burn
            if (Math.random() < el.flammable * 0.14) {
              const prod = (id === EL.WOOD || id === EL.BAMBOO) ? (Math.random() < 0.4 ? EL.CHARCOAL : EL.FIRE) :
                           (id === EL.SULFUR) ? EL.ACID_GAS :
                           (id === EL.OIL || id === EL.CRUDE_OIL || id === EL.TAR) ? (Math.random() < 0.45 ? EL.SMOKE : EL.FIRE) :
                           EL.FIRE;
              this.setCell(x, y, prod, 0, Math.max(curT, 850));
              if (y > 0 && this.mat[i - W] === 0 && Math.random() < 0.5) {
                this.setCell(x, y - 1, EL.FIRE, 0, 820);
              }
              continue;
            } else {
              this.temp[i] = Math.min(1400, curT + 18);
              if (y > 0 && this.mat[i - W] === 0 && Math.random() < 0.25) {
                this.setCell(x, y - 1, EL.FIRE, 0, 780);
              }
            }
          }
        }

        // ---- 7. NEIGHBOR CHEMICAL & METALLURGICAL REACTIONS ----
        // ---- AQUARIUM ECOSYSTEM ----
        if (id === EL.ALGAE || id === EL.KELP || id === EL.PLANKTON || id === EL.FISH || id === EL.SHRIMP || id === EL.CORAL) {
          if (this.stepAquarium(x, y, i, id)) continue;
        }
        if (this.stepReactions(x, y, i, id, el, ph)) continue;

        // ---- 8. ELEMENT-SPECIFIC BEHAVIORS (GASES, LIFE, MOVEMENT) ----
        if (id === EL.ANTIMATTER) {
          this.stepAntimatter(x, y, i);
          continue;
        }
        if (id === EL.TERMITE || id === EL.ANT) {
          this.stepBug(x, y, i, id);
          continue;
        }
        if (id === EL.SEED || id === EL.PLANT || id === EL.VINE || id === EL.GRASS || id === EL.MOSS || id === EL.VIRUS || id === EL.MOLD || id === EL.FUNGUS) {
          if (this.stepLife(x, y, i, id)) continue;
        }
        if (el.state === STATE_GAS) {
          this.stepGas(x, y, i, id, el);
          continue;
        }

        // ---- 9. GRAVITY & FLUID MOVEMENT ----
        if (ph === 1 || el.state === STATE_LIQUID) {
          this.stepLiquid(x, y, i, id, el, ph);
        } else if (el.state === STATE_POWDER) {
          this.stepPowder(x, y, i, id, el);
        }
      }
    }
  }

  stepMachine(x, y, i, id) {
    const W = this.w, H = this.h;
    const nbs = [
      x > 0 ? i - 1 : -1,
      x < W - 1 ? i + 1 : -1,
      y > 0 ? i - W : -1,
      y < H - 1 ? i + W : -1
    ];

    if (id === EL.HEATER) {
      this.temp[i] = 2000;
      for (let k = 0; k < 4; k++) {
        const j = nbs[k];
        if (j >= 0 && this.mat[j] !== EL.INSULATOR && this.mat[j] !== EL.WALL) {
          this.temp[j] = Math.min(2000, this.temp[j] + 75);
        }
      }
    } else if (id === EL.ARC_FURNACE) {
      this.temp[i] = 3800;
      for (let k = 0; k < 4; k++) {
        const j = nbs[k];
        if (j >= 0 && this.mat[j] !== EL.INSULATOR && this.mat[j] !== EL.WALL) {
          this.temp[j] = Math.min(3800, this.temp[j] + 180);
        }
      }
      if (y > 0 && this.mat[i - W] === 0 && Math.random() < 0.08) {
        this.setCell(x, y - 1, EL.PLASMA, 0, 3600);
      }
    } else if (id === EL.COOLER) {
      this.temp[i] = -196;
      for (let k = 0; k < 4; k++) {
        const j = nbs[k];
        if (j >= 0 && this.mat[j] !== EL.INSULATOR) {
          this.temp[j] = Math.max(-196, this.temp[j] - 90);
        }
      }
    } else if (id === EL.CRYO_WALL) {
      this.temp[i] = -255;
      for (let k = 0; k < 4; k++) {
        const j = nbs[k];
        if (j >= 0 && this.mat[j] !== EL.INSULATOR) {
          this.temp[j] = Math.max(-255, this.temp[j] - 130);
        }
      }
    } else if (id === EL.BATTERY) {
      for (let k = 0; k < 4; k++) {
        const j = nbs[k];
        if (j >= 0 && this.mat[j] !== 0 && ELEMENTS[this.mat[j]].elec > 0.2 && this.charge[j] === 0 && (this.mat[j] !== EL.SWITCH || this.life[j] === 1)) {
          this.charge[j] = 5;
        }
      }
    } else if (id === EL.BURNER) {
      if (y > 0 && this.mat[i - W] === 0 && Math.random() < 0.45) {
        this.setCell(x, y - 1, EL.FIRE, 0, 920);
      }
    } else if (id === EL.FAN) {
      // Blow movable cells to the right up to 16 pixels
      for (let d = 1; d <= 16; d++) {
        const tx = x + d;
        if (tx >= W - 1) break;
        const ti = y * W + tx;
        const tid = this.mat[ti];
        if (tid === 0) continue;
        if (!this.isMovable(ti)) break;
        if (this.mat[ti + 1] === 0 && Math.random() < 0.65) {
          this.swap(ti, ti + 1);
        }
      }
    } else if (id === EL.CLONE) {
      let target = this.cloneMat[i];
      if (!target) {
        for (let k = 0; k < 4; k++) {
          const j = nbs[k];
          if (j >= 0 && this.mat[j] !== 0 && this.mat[j] !== EL.CLONE && this.mat[j] !== EL.VOID && this.mat[j] !== EL.WALL) {
            target = this.mat[j];
            this.cloneMat[i] = target;
            break;
          }
        }
      } else if (Math.random() < 0.25) {
        const j = nbs[(Math.random() * 4) | 0];
        if (j >= 0 && this.mat[j] === 0) {
          this.setCell(j % W, (j / W) | 0, target);
        }
      }
    } else if (id === EL.VOID) {
      for (let k = 0; k < 4; k++) {
        const j = nbs[k];
        if (j >= 0 && this.mat[j] !== 0 && this.mat[j] !== EL.VOID && this.mat[j] !== EL.WALL) {
          this.mat[j] = 0;
          this.phase[j] = 0;
          this.temp[j] = 20;
        }
      }
    } else if (id === EL.MAGNET) {
      // Strong magnetic field: pulls ferromagnetic powders & molten drops inward within 16px, defying gravity
      const R = 16;
      const s = this.stamp;
      for (let dy = -R; dy <= R; dy++) {
        const ty = y + dy;
        if (ty < 1 || ty >= H - 1) continue;
        for (let dx = -R; dx <= R; dx++) {
          if ((dx === 0 && dy === 0) || dx * dx + dy * dy > R * R) continue;
          const tx = x + dx;
          if (tx < 1 || tx >= W - 1) continue;
          const ti = ty * W + tx;
          const tid = this.mat[ti];
          if (tid === 0) continue;
          const isFerro = tid === EL.IRON || tid === EL.IRON_FILINGS || tid === EL.STEEL ||
                          tid === EL.NICKEL || tid === EL.COBALT || tid === EL.AURIC_IRON ||
                          tid === EL.STAINLESS_STEEL || tid === EL.DAMASCUS_STEEL || tid === EL.RUST;
          if (!isFerro || !this.isMovable(ti)) continue;
          // Hold particles already touching magnet, or pull closer!
          if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1) {
            this.updated[ti] = s;
            continue;
          }
          if (Math.random() > 0.45) { this.updated[ti] = s; continue; }
          const nx = tx - Math.sign(dx);
          const ny = ty - Math.sign(dy);
          const ni = ny * W + nx;
          const nid = this.mat[ni];
          if (nid === 0 || (ELEMENTS[nid].state === STATE_GAS)) {
            this.swap(ti, ni);
            this.updated[ni] = s;
          } else {
            this.updated[ti] = s;
          }
        }
      }
    } else if (id === EL.LASER) {
      // Emit a warm-red thermal beam to the right up to 64px
      for (let d = 1; d <= 64; d++) {
        const tx = x + d;
        if (tx >= W - 1) break;
        const ti = y * W + tx;
        const tid = this.mat[ti];
        if (tid === 0 || tid === EL.GLASS) {
          if (this.fx.length < 380 && (d & 1) === (this.frame & 1)) {
            this.fx.push({ x: tx, y, vy: 0, life: 2, kind: 4 });
          }
          if (tid === EL.GLASS) this.temp[ti] = Math.min(2200, this.temp[ti] + 18);
          continue;
        }
        // Hit a target pixel!
        if (this.fx.length < 380) this.fx.push({ x: tx, y, vy: 0, life: 3, kind: 1 });
        if (tid === EL.WALL || tid === EL.INSULATOR || tid === EL.CRUCIBLE || tid === EL.LASER) break;
        const tel = ELEMENTS[tid];
        this.temp[ti] = Math.min(3600, this.temp[ti] + 220);
        if (tel.isExplosive) {
          this.explode(tx, y, 8, 1600);
        } else if (tel.flammable > 0.3) {
          this.temp[ti] = Math.max(this.temp[ti], tel.burnTemp + 200);
          if (Math.random() < 0.25) this.setCell(tx, y, EL.FIRE, 0, 1100);
        } else if (this.phase[ti] === 0 && this.temp[ti] >= tel.mp) {
          if (tel.meltTo) {
            const target = EL[tel.meltTo];
            this.mat[ti] = target;
            this.phase[ti] = (target === EL.GLASS) ? 1 : 0;
          } else if (tel.state === STATE_SOLID || tel.state === STATE_POWDER) {
            this.phase[ti] = 1;
          }
        }
        break;
      }
    } else if (id === EL.GRAVITY_WELL) {
      // Gentle vortex pulling movable particles inward within 14px radius
      const R = 14;
      for (let tries = 0; tries < 16; tries++) {
        const dx = ((Math.random() * (R * 2 + 1)) | 0) - R;
        const dy = ((Math.random() * (R * 2 + 1)) | 0) - R;
        const d2 = dx * dx + dy * dy;
        if (d2 < 4 || d2 > R * R) continue;
        const tx = x + dx, ty = y + dy;
        if (tx < 1 || tx >= W - 1 || ty < 1 || ty >= H - 1) continue;
        const ti = ty * W + tx;
        if (this.mat[ti] === 0 || !this.isMovable(ti)) continue;
        // Pull inward + slight swirl
        const pullX = -Math.sign(dx) + (Math.random() < 0.35 ? -Math.sign(dy) : 0);
        const pullY = -Math.sign(dy) + (Math.random() < 0.35 ? Math.sign(dx) : 0);
        const nx = Math.max(1, Math.min(W - 2, tx + Math.max(-1, Math.min(1, pullX))));
        const ny = Math.max(1, Math.min(H - 2, ty + Math.max(-1, Math.min(1, pullY))));
        const ni = ny * W + nx;
        if (this.mat[ni] === 0) {
          this.swap(ti, ni);
        }
      }
    } else if (id === EL.SWITCH) {
      // life[i] === 1 means ON (conducts electricity); 0 means OFF (blocks)
      if (this.life[i] === 0) this.charge[i] = 0;
    } else if (id === EL.LAMP) {
      if (this.charge[i] > 0) this.life[i] = 12;
      else if (this.life[i] > 0) this.life[i]--;
    } else if (id === EL.GATE) {
      if (this.charge[i] > 0) this.life[i] = 12;
      else if (this.life[i] > 0) this.life[i]--;
      // When powered OPEN (life > 0), let movable powders/liquids/molten drops above pass straight through!
      if (this.life[i] > 0 && y > 0 && y < H - 1) {
        const above = i - W;
        if (this.mat[above] !== 0 && this.isMovable(above)) {
          // Find first non-GATE cell below (up to 12px thick hatch)
          let by = y + 1;
          while (by < H - 1 && this.mat[by * W + x] === EL.GATE && this.life[by * W + x] > 0 && by - y < 12) {
            by++;
          }
          const below = by * W + x;
          if (by < H && this.mat[below] === 0) {
            this.swap(above, below);
            this.updated[below] = this.stamp;
          }
        }
      }
    } else if (id === EL.ELECTROMAGNET) {
      if (this.charge[i] > 0) this.life[i] = 12;
      else if (this.life[i] > 0) this.life[i]--;
      if (this.life[i] > 0) {
        const R = 16;
        const s = this.stamp;
        for (let dy = -R; dy <= R; dy++) {
          const ty = y + dy;
          if (ty < 1 || ty >= H - 1) continue;
          for (let dx = -R; dx <= R; dx++) {
            if ((dx === 0 && dy === 0) || dx * dx + dy * dy > R * R) continue;
            const tx = x + dx;
            if (tx < 1 || tx >= W - 1) continue;
            const ti = ty * W + tx;
            const tid = this.mat[ti];
            if (tid === 0) continue;
            const isFerro = tid === EL.IRON || tid === EL.IRON_FILINGS || tid === EL.STEEL ||
                            tid === EL.NICKEL || tid === EL.COBALT || tid === EL.AURIC_IRON ||
                            tid === EL.STAINLESS_STEEL || tid === EL.DAMASCUS_STEEL || tid === EL.RUST;
            if (!isFerro || !this.isMovable(ti)) continue;
            if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1) { this.updated[ti] = s; continue; }
            if (Math.random() > 0.45) { this.updated[ti] = s; continue; }
            const nx = tx - Math.sign(dx);
            const ny = ty - Math.sign(dy);
            const ni = ny * W + nx;
            const nid = this.mat[ni];
            if (nid === 0 || ELEMENTS[nid].state === STATE_GAS) {
              this.swap(ti, ni);
              this.updated[ni] = s;
            } else {
              this.updated[ti] = s;
            }
          }
        }
      }
    } else if (id === EL.IGNITER) {
      if (this.charge[i] > 0) this.life[i] = 10;
      else if (this.life[i] > 0) this.life[i]--;
      if (this.life[i] > 0) {
        for (let k = 0; k < 4; k++) {
          const j = nbs[k];
          if (j < 0) continue;
          const nid = this.mat[j];
          if (nid === 0 && Math.random() < 0.25) {
            this.setCell(j % W, (j / W) | 0, EL.FIRE, 0, 1050);
          } else if (nid !== 0) {
            const nel = ELEMENTS[nid];
            this.temp[j] = Math.min(1800, this.temp[j] + 180);
            if (nid === EL.C4) this.explode(j % W, (j / W) | 0, 13, 2200);
            else if (nid === EL.TNT || nid === EL.NITROGLYCERIN) this.explode(j % W, (j / W) | 0, 10, 1600);
            else if (nid === EL.GUNPOWDER || nid === EL.BLACK_POWDER || nid === EL.FLASH_POWDER) this.explode(j % W, (j / W) | 0, 6, 1300);
            else if (nel.flammable > 0.2) this.temp[j] = Math.max(this.temp[j], nel.burnTemp + 200);
          }
        }
      }
    } else if (id === EL.TEMP_SENSOR) {
      let hot = this.temp[i] > 300;
      if (!hot) {
        for (let k = 0; k < 4; k++) {
          const j = nbs[k];
          if (j >= 0 && this.temp[j] > 300) { hot = true; break; }
        }
      }
      if (hot) {
        this.life[i] = 10;
        for (let k = 0; k < 4; k++) {
          const j = nbs[k];
          if (j >= 0 && this.mat[j] !== 0 && ELEMENTS[this.mat[j]].elec > 0.2 && this.charge[j] === 0 && (this.mat[j] !== EL.SWITCH || this.life[j] === 1)) {
            this.charge[j] = 5;
          }
        }
      } else if (this.life[i] > 0) {
        this.life[i]--;
      }
    } else if (id === EL.SPONGE) {
      if (this.temp[i] > 95 && this.cloneMat[i] > 0) {
        // Release liquid as steam/droplet when heated
        const j = nbs[(Math.random() * 4) | 0];
        if (j >= 0 && this.mat[j] === 0) {
          this.setCell(j % W, (j / W) | 0, EL.STEAM, 0, 120);
          this.cloneMat[i]--;
        }
      } else if (this.cloneMat[i] < 12) {
        for (let k = 0; k < 4; k++) {
          const j = nbs[k];
          if (j >= 0 && this.mat[j] !== 0 && ELEMENTS[this.mat[j]].state === STATE_LIQUID && this.mat[j] !== EL.LAVA && this.mat[j] !== EL.MAGMA) {
            this.mat[j] = 0;
            this.cloneMat[i]++;
            break;
          }
        }
      }
    }
  }


  stepAquarium(x, y, i, id) {
    const W = this.w, H = this.h;
    const isWater = (m) => m === EL.WATER || m === EL.SALT_WATER;
    const isPolluted = (m) => m !== 0 && (ELEMENTS[m].isAcid || m === EL.OIL || m === EL.CRUDE_OIL || m === EL.BLEACH || m === EL.PETROL);
    const nbs = [
      x > 0 ? i - 1 : -1,
      x < W - 1 ? i + 1 : -1,
      y > 0 ? i - W : -1,
      y < H - 1 ? i + W : -1,
    ];

    if (id === EL.ALGAE) {
      if (this.temp[i] > 55 || this.temp[i] < -2) { this.mat[i] = EL.ASH; return true; }
      if (Math.random() < 0.008) {
        const j = nbs[(Math.random() * 4) | 0];
        if (j >= 0 && isWater(this.mat[j])) {
          this.setCell(j % W, (j / W) | 0, EL.ALGAE, 0, this.temp[j]);
        }
      } else if (Math.random() < 0.004 && y > 1 && isWater(this.mat[i - W])) {
        this.setCell(x, y - 1, EL.OXYGEN, 0, 20);
      }
      return false;
    }

    if (id === EL.KELP) {
      if (this.temp[i] > 55) { this.mat[i] = EL.ASH; return true; }
      if (Math.random() < 0.005 && y > 4) {
        const up = i - W + ((Math.random() < 0.3) ? (Math.random() < 0.5 ? -1 : 1) : 0);
        if (up >= 0 && up < this.n && isWater(this.mat[up])) {
          const below = y < H - 1 ? this.mat[i + W] : 0;
          if (below === EL.KELP || below === EL.SAND || below === EL.GRAVEL || below === EL.SOIL) {
            this.setCell(up % W, (up / W) | 0, EL.KELP, 0, this.temp[up]);
          }
        }
      }
      return true;
    }

    if (id === EL.CORAL) {
      if (Math.random() < 0.003 && y > 4) {
        const dx = ((Math.random() * 3) | 0) - 1;
        const nx = x + dx, ny = y - 1;
        if (nx > 0 && nx < W - 1 && ny > 0 && this.mat[ny * W + nx] === EL.SALT_WATER) {
          this.setCell(nx, ny, EL.CORAL, 0, this.temp[i]);
        }
      }
      return true;
    }

    if (id === EL.PLANKTON) {
      let inWater = false;
      for (let k = 0; k < 4; k++) if (nbs[k] >= 0 && isWater(this.mat[nbs[k]])) { inWater = true; break; }
      if (inWater) {
        if (Math.random() < 0.25) {
          const j = nbs[(Math.random() * 4) | 0];
          if (j >= 0 && isWater(this.mat[j])) {
            this.swap(i, j);
            this.updated[j] = this.stamp;
            return true;
          }
        }
        if (Math.random() < 0.004) {
          const j = nbs[(Math.random() * 4) | 0];
          if (j >= 0 && isWater(this.mat[j])) this.setCell(j % W, (j / W) | 0, EL.PLANKTON, 0, this.temp[j]);
        }
        return true;
      }
      return false;
    }

    if (id === EL.FISH) {
      if (this.temp[i] > 55 || this.temp[i] < 0) {
        this.setCell(x, y, EL.FLESH, 0, this.temp[i]);
        return true;
      }
      let inWater = false;
      let foodIdx = -1;
      for (let k = 0; k < 4; k++) {
        const j = nbs[k];
        if (j < 0) continue;
        const m = this.mat[j];
        if (isPolluted(m)) { this.setCell(x, y, EL.FLESH, 0, this.temp[i]); return true; }
        if (isWater(m)) inWater = true;
        if (m === EL.ALGAE || m === EL.PLANKTON) foodIdx = j;
      }
      if (!inWater) {
        this.life[i]++;
        if (this.life[i] > 180) { this.setCell(x, y, EL.FLESH, 0, this.temp[i]); return true; }
        return false;
      }
      this.life[i] = 0;
      if (foodIdx >= 0) {
        this.mat[foodIdx] = EL.WATER;
        this.temp[foodIdx] = this.temp[i];
        if (Math.random() < 0.08) {
          for (let k = 0; k < 4; k++) {
            const j = nbs[k];
            if (j >= 0 && isWater(this.mat[j])) {
              this.setCell(j % W, (j / W) | 0, EL.FISH, 0, this.temp[j]);
              break;
            }
          }
        }
      }
      if (Math.random() < 0.55) {
        let dirX = ((this.colorVar[i] & 1) === 0) ? 1 : -1;
        if (Math.random() < 0.08) { this.colorVar[i] ^= 1; dirX = -dirX; }
        const dy = Math.random() < 0.35 ? (Math.random() < 0.5 ? -1 : 1) : 0;
        let nx = x + dirX, ny = y + dy;
        if (nx <= 0 || nx >= W - 1 || ny <= 0 || ny >= H - 1 || !isWater(this.mat[ny * W + nx])) {
          this.colorVar[i] ^= 1;
          nx = x - dirX;
          ny = y;
        }
        if (nx > 0 && nx < W - 1 && ny > 0 && ny < H - 1 && isWater(this.mat[ny * W + nx])) {
          const ni = ny * W + nx;
          this.swap(i, ni);
          this.updated[ni] = this.stamp;
        }
      }
      return true;
    }

    if (id === EL.SHRIMP) {
      if (this.temp[i] > 55 || this.temp[i] < 0) { this.setCell(x, y, EL.FLESH, 0, this.temp[i]); return true; }
      for (let k = 0; k < 4; k++) {
        const j = nbs[k];
        if (j < 0) continue;
        const m = this.mat[j];
        if (isPolluted(m)) { this.setCell(x, y, EL.FLESH, 0, this.temp[i]); return true; }
        if (m === EL.ALGAE || m === EL.FLESH) { this.mat[j] = EL.WATER; break; }
      }
      if (y < H - 1 && isWater(this.mat[i + W])) {
        this.swap(i, i + W);
        this.updated[i + W] = this.stamp;
        return true;
      }
      if (Math.random() < 0.3) {
        const dir = Math.random() < 0.5 ? -1 : 1;
        const nx = x + dir;
        if (nx > 0 && nx < W - 1 && isWater(this.mat[y * W + nx])) {
          this.swap(i, y * W + nx);
          this.updated[y * W + nx] = this.stamp;
          return true;
        }
      }
      return true;
    }
    return false;
  }

  stepReactions(x, y, i, id, el, ph) {
    const W = this.w, H = this.h;
    // Check 1-2 random cardinal neighbors per tick (fast & symmetric!)
    const dirs = [
      x > 0 ? i - 1 : -1,
      x < W - 1 ? i + 1 : -1,
      y > 0 ? i - W : -1,
      y < H - 1 ? i + W : -1
    ];
    const start = (Math.random() * 4) | 0;

    for (let step = 0; step < 2; step++) {
      const j = dirs[(start + step) & 3];
      if (j < 0) continue;
      const nid = this.mat[j];
      if (nid === 0 || nid === id) continue;
      const nel = ELEMENTS[nid];
      if (!nel) continue;

      // 1. Universal Molten Mixing / Alloying
      if (ph === 1 || id === EL.MERCURY) {
        if (this.tryMixPair(i, j, false)) return true;
      }

      // 2. Water / Salt Water / Heavy Water reactions
      if (id === EL.WATER || id === EL.SALT_WATER || id === EL.HEAVY_WATER) {
        if (nid === EL.LAVA || nid === EL.MAGMA) {
          this.mat[j] = (nid === EL.MAGMA || Math.random() < 0.5) ? EL.OBSIDIAN : EL.BASALT;
          this.temp[j] = 280;
          this.setCell(x, y, EL.STEAM, 0, 140);
          if (this.audio) this.audio.playSizzle();
          return true;
        }
        if (nid === EL.FIRE) {
          this.setCell(j % W, (j / W) | 0, EL.STEAM, 0, 110);
          return false;
        }
        if (nid === EL.POTASSIUM) {
          this.mat[j] = EL.HYDROGEN;
          this.explode(j % W, (j / W) | 0, 8, 1500);
          return true;
        }
        if (nid === EL.SODIUM) {
          this.mat[j] = EL.HYDROGEN;
          this.explode(j % W, (j / W) | 0, 6, 1300);
          return true;
        }
        if (nid === EL.LITHIUM) {
          this.setCell(j % W, (j / W) | 0, EL.FIRE, 0, 900);
          this.setCell(x, y, EL.HYDROGEN, 0, 300);
          if (this.audio) this.audio.playSizzle();
          return true;
        }
        if (nid === EL.CALCIUM && Math.random() < 0.12) {
          this.setCell(x, y, EL.HYDROGEN, 0, 140);
          this.temp[j] += 40;
          return true;
        }
        if (nid === EL.SOIL && Math.random() < 0.25) {
          this.mat[j] = EL.MUD;
          if (Math.random() < 0.4) { this.mat[i] = 0; return true; }
        }
        if (nid === EL.CONCRETE_POWDER) {
          this.mat[j] = EL.CONCRETE;
          this.mat[i] = 0;
          return true;
        }
        if (id === EL.WATER && nid === EL.SALT && Math.random() < 0.3) {
          this.mat[i] = EL.SALT_WATER;
          this.mat[j] = 0;
          return true;
        }
        if (nid === EL.SUGAR && Math.random() < 0.18) {
          this.mat[j] = 0;
          return false;
        }
        if (id === EL.SALT_WATER && nid === EL.IRON && Math.random() < 0.004) {
          this.mat[j] = EL.RUST;
          return false;
        }
        if (id === EL.HEAVY_WATER && (nid === EL.URANIUM || nid === EL.PLUTONIUM)) {
          this.temp[j] = Math.max(40, this.temp[j] - 25);
          return false;
        }
      }

      // 3. Acids & Bases
      if (el.isAcid) {
        // Acid + Base Neutralization!
        if (nid === EL.LYE) {
          this.setCell(x, y, Math.random() < 0.45 ? EL.SALT : EL.WATER, 0, 95);
          this.setCell(j % W, (j / W) | 0, EL.STEAM, 0, 120);
          if (this.audio) this.audio.playFizz();
          return true;
        }
        if (nid === EL.BAKING_SODA || nid === EL.LIMESTONE || nid === EL.CHALK) {
          if (Math.random() < 0.35) {
            this.setCell(j % W, (j / W) | 0, EL.CO2, 0, 45);
            this.setCell(x, y, Math.random() < 0.35 ? EL.SALT : EL.WATER, 0, 50);
            if (this.audio) this.audio.playFizz();
            return true;
          }
        }
        if (nid === EL.WALL || nid === EL.CRUCIBLE || nid === EL.TUNGSTEN || nel.state === STATE_MACHINE || nel.isAcid || nel.state === STATE_GAS) continue;

        // Phosphoric acid converts Rust -> Iron!
        if (id === EL.PHOSPHORIC && nid === EL.RUST) {
          this.mat[j] = EL.IRON;
          this.mat[i] = EL.WATER;
          return true;
        }

        // Determine corrosion compatibility
        let canDissolve = false;
        if (id === EL.AQUA_REGIA) {
          // Dissolves Gold, Platinum, Titanium, and everything except Glass/Quartz/Crystal/Wall/Tungsten!
          canDissolve = (nid !== EL.GLASS && nid !== EL.QUARTZ && nid !== EL.CRYSTAL && nel.acidRes <= 2);
        } else if (id === EL.HF_ACID) {
          // Dissolves Glass, Quartz, Sand, Red Sand, Crystal, and metals!
          canDissolve = (nid === EL.GLASS || nid === EL.QUARTZ || nid === EL.SAND || nid === EL.RED_SAND || nid === EL.CRYSTAL || nel.acidRes <= 1);
        } else if (id === EL.SULFURIC_ACID) {
          // Chars organics into Charcoal + Steam!
          if (nel.isOrganic && Math.random() < 0.25) {
            this.mat[j] = EL.CHARCOAL;
            this.setCell(x, y, EL.STEAM, 0, 125);
            if (this.audio) this.audio.playFizz();
            return true;
          }
          canDissolve = (nid !== EL.GLASS && nel.acidRes <= 1);
        } else if (id === EL.NITRIC_ACID) {
          canDissolve = (nid === EL.COPPER || nid === EL.SILVER || nel.acidRes === 0);
        } else if (id === EL.HCL_ACID) {
          canDissolve = (nel.acidRes === 0 || nid === EL.CONCRETE || nid === EL.MARBLE);
        } else if (id === EL.ACID_GAS) {
          canDissolve = (nel.acidRes === 0 && Math.random() < 0.15);
        }

        if (canDissolve && Math.random() < 0.22) {
          this.setCell(j % W, (j / W) | 0, Math.random() < 0.55 ? EL.ACID_GAS : 0, 0, 55);
          if (Math.random() < 0.55) { this.mat[i] = 0; }
          if (this.audio) this.audio.playFizz();
          return true;
        }
      }

      // 4. Oxidizers & Bleach / Peroxide
      if (id === EL.LIQUID_O2 || id === EL.OXYGEN) {
        if (nid === EL.FIRE || (nel.flammable > 0.5 && this.temp[j] > 180)) {
          this.explode(x, y, id === EL.LIQUID_O2 ? 6 : 3, 1400);
          return true;
        }
      }
      if (id === EL.BLEACH) {
        if (nid === EL.AMMONIA) {
          this.setCell(x, y, EL.CHLORINE, 0, 35);
          this.setCell(j % W, (j / W) | 0, EL.SMOKE, 0, 40);
          return true;
        }
        if ((nid === EL.VIRUS || nid === EL.MOLD || nid === EL.PLANT) && Math.random() < 0.3) {
          this.mat[j] = 0;
          return false;
        }
      }
      if (id === EL.PEROXIDE && (nel.isMetal || this.temp[i] > 80) && Math.random() < 0.12) {
        this.setCell(x, y, Math.random() < 0.5 ? EL.OXYGEN : EL.STEAM, 0, 120);
        return true;
      }

      // 5. CO2 & Soap Foam smother Fire!
      if ((id === EL.CO2 || id === EL.SOAP_FOAM) && nid === EL.FIRE) {
        this.mat[j] = EL.SMOKE;
        this.life[j] = 25;
        return false;
      }

      // 6. Crystal growth in Salt Water
      if (id === EL.CRYSTAL && nid === EL.SALT_WATER && Math.random() < 0.006) {
        this.mat[j] = EL.CRYSTAL;
        this.colorVar[j] = (Math.random() * 256) | 0;
        return false;
      }
    }
    return false;
  }

  stepAntimatter(x, y, i) {
    const W = this.w, H = this.h;
    const nbs = [x>0?i-1:-1, x<W-1?i+1:-1, y>0?i-W:-1, y<H-1?i+W:-1];
    for (let k = 0; k < 4; k++) {
      const j = nbs[k];
      if (j >= 0 && this.mat[j] !== 0 && this.mat[j] !== EL.ANTIMATTER && this.mat[j] !== EL.WALL && this.mat[j] !== EL.VOID) {
        this.mat[i] = 0;
        this.explode(x, y, 7, 2600);
        return;
      }
    }
    this.stepPowder(x, y, i, EL.ANTIMATTER, ELEMENTS[EL.ANTIMATTER]);
  }

  stepBug(x, y, i, id) {
    const W = this.w, H = this.h;
    if (this.temp[i] > 80 || this.temp[i] < -15) { this.mat[i] = EL.ASH; return; }
    // Crawl randomly, eating preferred material
    const dx = ((Math.random() * 3) | 0) - 1;
    const dy = ((Math.random() * 3) | 0) - 1;
    const nx = x + dx, ny = y + dy;
    if (nx < 1 || nx >= W - 1 || ny < 1 || ny >= H - 1) return;
    const j = ny * W + nx;
    const nid = this.mat[j];
    if (id === EL.TERMITE && (nid === EL.WOOD || nid === EL.BAMBOO || nid === EL.SOIL)) {
      if (Math.random() < 0.35) {
        this.mat[j] = 0;
        this.swap(i, j);
        return;
      }
    }
    if (id === EL.ANT && (nid === EL.SUGAR || nid === EL.HONEY)) {
      if (Math.random() < 0.35) {
        this.mat[j] = 0;
        this.swap(i, j);
        return;
      }
    }
    // Gravity if falling in air
    if (y < H - 1 && this.mat[i + W] === 0 && Math.random() < 0.75) {
      this.swap(i, i + W);
    } else if (nid === 0 && Math.random() < 0.4) {
      this.swap(i, j);
    }
  }

  stepLife(x, y, i, id) {
    const W = this.w, H = this.h;
    if (id === EL.SEED) {
      // If resting on Mud or wet Soil, sprout upward into a branching tree!
      if (y < H - 1) {
        const below = this.mat[i + W];
        if (below === EL.MUD || (below === EL.SOIL && (
          (x > 0 && this.mat[i - 1] === EL.WATER) ||
          (x < W - 1 && this.mat[i + 1] === EL.WATER) ||
          (y > 0 && this.mat[i - W] === EL.WATER)
        ))) {
          // Grow a crisp branching pixel tree
          const height = 10 + ((Math.random() * 14) | 0);
          let cx = x, cy = y;
          for (let h = 0; h < height && cy > 2; h++) {
            this.setCell(cx, cy, h < height - 3 ? EL.WOOD : EL.PLANT);
            if (h > 4 && Math.random() < 0.35) cx += Math.random() < 0.5 ? -1 : 1;
            cy--;
          }
          // Leafy canopy
          for (let dy = -4; dy <= 2; dy++) {
            for (let dx = -5; dx <= 5; dx++) {
              if (dx * dx + dy * dy <= 20 && Math.random() < 0.72) {
                const lx = cx + dx, ly = cy + dy;
                if (this.inBounds(lx, ly) && this.mat[ly * W + lx] === 0) {
                  this.setCell(lx, ly, Math.random() < 0.12 ? EL.FLOWER : EL.PLANT);
                }
              }
            }
          }
          return true;
        }
      }
      return false; // Let powder physics handle falling Seed
    }

    if (id === EL.VIRUS) {
      if (this.temp[i] < -35 || this.temp[i] > 110) { this.mat[i] = EL.ASH; return true; }
      if (Math.random() < 0.08) {
        const dx = ((Math.random() * 3) | 0) - 1, dy = ((Math.random() * 3) | 0) - 1;
        const nx = x + dx, ny = y + dy;
        if (this.inBounds(nx, ny)) {
          const j = ny * W + nx;
          const nid = this.mat[j];
          if (nid === EL.PLANT || nid === EL.WOOD || nid === EL.SOIL || nid === EL.MUD || nid === EL.SLIME || nid === EL.FLESH || nid === EL.GRASS || nid === EL.VINE) {
            this.mat[j] = EL.VIRUS;
            this.colorVar[j] = (Math.random() * 256) | 0;
          }
        }
      }
      return false;
    }

    // Plant / Vine / Grass / Moss / Fungus / Mold growth near Water
    if (Math.random() < 0.03) {
      const nbs = [x>0?i-1:-1, x<W-1?i+1:-1, y>0?i-W:-1, y<H-1?i+W:-1];
      let hasWater = false;
      for (let k = 0; k < 4; k++) {
        const j = nbs[k];
        if (j >= 0 && (this.mat[j] === EL.WATER || this.mat[j] === EL.MUD)) {
          hasWater = true;
          if (this.mat[j] === EL.WATER && Math.random() < 0.4) this.mat[j] = 0;
          break;
        }
      }
      if (hasWater) {
        const gx = x + (((Math.random() * 3) | 0) - 1);
        const gy = id === EL.VINE ? y + 1 : y - 1;
        if (this.inBounds(gx, gy) && this.mat[gy * W + gx] === 0) {
          this.setCell(gx, gy, (id === EL.PLANT && Math.random() < 0.08) ? EL.FLOWER : id);
        }
      }
    }
    return false;
  }

  stepGas(x, y, i, id, el) {
    const W = this.w, H = this.h;

    if (id === EL.FIRE || id === EL.PLASMA) {
      if (this.life[i] <= 1) {
        this.setCell(x, y, id === EL.FIRE && Math.random() < 0.25 ? EL.SMOKE : 0, 0, 120);
        return;
      }
      this.life[i]--;
      this.temp[i] = Math.max(this.temp[i], id === EL.PLASMA ? 3400 : 750);
    } else if (id === EL.SMOKE || id === EL.ACID_GAS) {
      if (this.life[i] <= 1) { this.mat[i] = 0; return; }
      this.life[i]--;
    } else if (id === EL.STEAM) {
      if (this.life[i] <= 1 || this.temp[i] < 65 || (y < 6 && Math.random() < 0.06)) {
        if (Math.random() < 0.35) this.setCell(x, y, EL.WATER, 0, 60);
        else this.mat[i] = 0;
        return;
      }
      this.life[i]--;
    } else if (id === EL.CLOUD) {
      // Drift horizontally & rain!
      const dx = Math.random() < 0.65 ? 1 : -1;
      if (this.inBounds(x + dx, y) && this.mat[i + dx] === 0 && Math.random() < 0.2) {
        this.swap(i, i + dx);
      }
      if (y < H - 2 && this.mat[i + W] === 0 && Math.random() < 0.012) {
        this.setCell(x, y + 1, this.temp[i] < 2 ? EL.SNOW : EL.WATER);
      }
      return;
    }

    // Buoyancy movement
    const rises = el.density < 0;
    const dy = rises ? -1 : 1;
    const ny = y + dy;
    const dx = ((Math.random() * 3) | 0) - 1;
    const nx = x + dx;
    if (this.inBounds(nx, ny)) {
      const j = ny * W + nx;
      if (this.mat[j] === 0) { this.swap(i, j); return; }
      if (ELEMENTS[this.mat[j]].state === STATE_GAS && ((rises && ELEMENTS[this.mat[j]].density > el.density) || (!rises && ELEMENTS[this.mat[j]].density < el.density))) {
        this.swap(i, j); return;
      }
    }
    const sx = x + (Math.random() < 0.5 ? -1 : 1);
    if (this.inBounds(sx, y) && this.mat[y * W + sx] === 0) {
      this.swap(i, y * W + sx);
    }
  }

  stepPowder(x, y, i, id, el) {
    const W = this.w, H = this.h;
    if (y >= H - 1) return;
    const below = i + W;
    const bid = this.mat[below];
    if (bid === 0 || (ELEMENTS[bid].state === STATE_GAS) ||
        ((ELEMENTS[bid].state === STATE_LIQUID || this.phase[below] === 1) && el.density > ELEMENTS[bid].density)) {
      this.swap(i, below);
      return;
    }
    const dir = Math.random() < 0.5 ? -1 : 1;
    for (let k = 0; k < 2; k++) {
      const nx = x + (k === 0 ? dir : -dir);
      if (nx < 0 || nx >= W) continue;
      const diag = below + (nx - x);
      const did = this.mat[diag];
      if (did === 0 || ELEMENTS[did].state === STATE_GAS ||
          ((ELEMENTS[did].state === STATE_LIQUID || this.phase[diag] === 1) && el.density > ELEMENTS[did].density)) {
        this.swap(i, diag);
        return;
      }
    }
  }

  stepLiquid(x, y, i, id, el, ph) {
    const W = this.w, H = this.h;
    if (el.viscosity > 0 && Math.random() < el.viscosity) return;

    // 1. Fall straight down or sink through lighter liquids/gases
    if (y < H - 1) {
      const below = i + W;
      const bid = this.mat[below];
      if (bid === 0 || ELEMENTS[bid].state === STATE_GAS) {
        this.swap(i, below);
        return;
      }
      if ((ELEMENTS[bid].state === STATE_LIQUID || this.phase[below] === 1) && el.density > ELEMENTS[bid].density + 0.05) {
        if (Math.random() < 0.45) { this.swap(i, below); return; }
      }
      // Diagonal down
      const dir = Math.random() < 0.5 ? -1 : 1;
      for (let k = 0; k < 2; k++) {
        const nx = x + (k === 0 ? dir : -dir);
        if (nx < 0 || nx >= W) continue;
        const diag = below + (nx - x);
        const did = this.mat[diag];
        if (did === 0 || ELEMENTS[did].state === STATE_GAS) {
          this.swap(i, diag);
          return;
        }
      }
    }

    // 2. Flow sideways (dispersion 2-4 pixels for smooth level pools!)
    const dir = Math.random() < 0.5 ? -1 : 1;
    const disp = ph === 1 ? 2 : (el.viscosity > 0.3 ? 1 : 4);
    for (let step = 1; step <= disp; step++) {
      const nx = x + dir * step;
      if (nx < 0 || nx >= W) break;
      const si = y * W + nx;
      const sid = this.mat[si];
      if (sid === 0 || ELEMENTS[sid].state === STATE_GAS) {
        this.swap(i, si);
        return;
      }
      if ((ELEMENTS[sid].state === STATE_LIQUID || this.phase[si] === 1) && el.density > ELEMENTS[sid].density + 0.1 && Math.random() < 0.25) {
        this.swap(i, si);
        return;
      }
      break;
    }
  }


  // ==================== FAST RLE SAVE / LOAD SERIALIZATION ====================
  serialize() {
    const N = this.n;
    const runs = [];
    const usedDyn = {};
    let i = 0;
    while (i < N) {
      const m = this.mat[i];
      const p = this.phase[i];
      const t = Math.round(this.temp[i] / 5) * 5;
      if (m >= DYNAMIC_START_ID && ELEMENTS[m] && !usedDyn[m]) {
        usedDyn[m] = ELEMENTS[m];
      }
      let len = 1;
      while (i + len < N && len < 4095 &&
             this.mat[i + len] === m &&
             this.phase[i + len] === p &&
             Math.round(this.temp[i + len] / 5) * 5 === t) {
        len++;
      }
      runs.push(m, p, t, len);
      i += len;
    }
    return { w: this.w, h: this.h, runs, dyn: usedDyn };
  }

  deserialize(data) {
    if (!data || !Array.isArray(data.runs)) return false;
    this.clear();
    // Restore any custom dynamic alloys referenced in this save
    if (data.dyn) {
      for (const idStr of Object.keys(data.dyn)) {
        const id = parseInt(idStr, 10);
        if (id >= DYNAMIC_START_ID && !ELEMENTS[id]) {
          ELEMENTS[id] = data.dyn[idStr];
          if (id >= nextDynamicId) nextDynamicId = id + 1;
        }
      }
    }
    const sw = data.w || this.w;
    const sh = data.h || this.h;
    const runs = data.runs;
    let srcIdx = 0;
    for (let k = 0; k < runs.length; k += 4) {
      const m = runs[k], p = runs[k + 1], t = runs[k + 2], len = runs[k + 3];
      for (let c = 0; c < len; c++, srcIdx++) {
        const sx = srcIdx % sw;
        const sy = (srcIdx / sw) | 0;
        if (sx < this.w && sy < this.h) {
          const di = sy * this.w + sx;
          if (m !== 0 && ELEMENTS[m]) {
            this.mat[di] = m;
            this.phase[di] = p;
            this.temp[di] = t;
            this.colorVar[di] = (Math.random() * 256) | 0;
          } else {
            this.temp[di] = t;
          }
        }
      }
    }
    return true;
  }

  // ==================== CRISP PIXEL RENDERER ====================
  render(ctx) {
    const W = this.w, H = this.h, N = this.n;
    const p32 = this.pixels32;
    const mat = this.mat, phase = this.phase, temp = this.temp, cv = this.colorVar, ch = this.charge;
    const heatMode = this.heatView;

    for (let i = 0; i < N; i++) {
      const id = mat[i];
      const t = temp[i];

      if (heatMode) {
        // Warm thermal camera view (indigo-slate -> charcoal -> rust -> amber -> molten gold-white, NO cyan/teal!)
        let r, g, b;
        if (t < 20) {
          const k = Math.min(1, (20 - t) / 220);
          r = (26 + k * 54) | 0;
          g = (24 + k * 66) | 0;
          b = (28 + k * 148) | 0;
        } else if (t < 500) {
          const k = (t - 20) / 480;
          r = (26 + k * 165) | 0;
          g = (24 + k * 40) | 0;
          b = (26 - k * 10) | 0;
        } else if (t < 1500) {
          const k = (t - 500) / 1000;
          r = (191 + k * 60) | 0;
          g = (64 + k * 116) | 0;
          b = (16 + k * 24) | 0;
        } else {
          const k = Math.min(1, (t - 1500) / 2000);
          r = 252;
          g = (180 + k * 70) | 0;
          b = (40 + k * 185) | 0;
        }
        if (id !== 0) { r = Math.min(255, r + 14); g = Math.min(255, g + 10); b = Math.min(255, b + 8); }
        p32[i] = (255 << 24) | (b << 16) | (g << 8) | r;
        continue;
      }

      if (id === 0) {
        p32[i] = 0xFF0E1012; // Warm deep charcoal #12100e
        continue;
      }

      const el = ELEMENTS[id];
      const v = cv[i];
      let r = el.color[0], g = el.color[1], b = el.color[2];

      // Subtle per-pixel grain & material pattern shading (never flat solid blocks!)
      const gAmt = el.grain;
      if (gAmt > 0) {
        const delta = (((v * gAmt) >> 7) - gAmt);
        r += delta; g += delta; b += delta;
      }

      if (el.pattern === 1) {
        // Brick / Crucible mortar pattern
        const x = i % W, y = (i / W) | 0;
        if ((y & 3) === 0 || (((x + ((y >> 2) & 1) * 4) & 7) === 0)) {
          r -= 22; g -= 20; b -= 18;
        }
      } else if (el.pattern === 2) {
        // Wood horizontal grain
        const y = (i / W) | 0;
        const stripe = ((y + (v & 3)) & 3) === 0 ? -14 : 6;
        r += stripe; g += (stripe * 0.8) | 0; b += (stripe * 0.6) | 0;
      } else if (el.pattern === 3) {
        // Crystalline / Bismuth warm iridescent facets
        if ((v & 15) === 0) { r += 26; g += 18; b += 22; }
      } else if (el.pattern === 4) {
        // Subtle metallic specular grain
        if (v > 235) { r += 20; g += 18; b += 14; }
        else if (v < 24) { r -= 16; g -= 16; b -= 14; }
      }

      // Molten & high-temperature forge glow (warm red -> orange -> molten gold, NO blinding flash)
      if (phase[i] === 1) {
        const heat = Math.min(1, Math.max(0.22, (t - 200) / 1400));
        r = r * (1 - heat * 0.45) + 252 * (heat * 0.45) + 24;
        g = g * (1 - heat * 0.45) + (110 + heat * 105) * (heat * 0.45);
        b = b * (1 - heat * 0.55) + (28 + heat * 60) * (heat * 0.35);
      } else if (t > 380 && id !== EL.FIRE && id !== EL.PLASMA && id !== EL.LAVA && id !== EL.MAGMA) {
        const glow = Math.min(0.75, (t - 380) / 1400);
        r = r + (248 - r) * glow;
        g = g + (115 - g) * glow * 0.7;
        b = b * (1 - glow * 0.5);
      }

      // Interactive electronics visual states (ON/OFF Switch, glowing Lamp, open Gate, active Electromagnet/TempSensor)
      if (id === EL.SWITCH) {
        if (this.life[i] === 1) { r = 242; g = 166; b = 52; }
        else { r = 64; g = 60; b = 58; }
      } else if (id === EL.LAMP && this.life[i] > 0) {
        r = 252; g = 216; b = 96;
      } else if (id === EL.GATE && this.life[i] > 0) {
        const gx = i % W, gy = (i / W) | 0;
        if (((gx + gy) & 3) === 0) { r = 92; g = 74; b = 52; }
        else { r = 26; g = 22; b = 18; }
      } else if (id === EL.ELECTROMAGNET && this.life[i] > 0) {
        r = 224; g = 92; b = 64;
      } else if (id === EL.TEMP_SENSOR && this.life[i] > 0) {
        r = 238; g = 124; b = 56;
      }

      // Electrical spark highlight (warm golden-white, no cyan!)
      if (ch[i] > 2) {
        r = 252; g = 224; b = 112;
      }

      r = r < 0 ? 0 : (r > 255 ? 255 : r | 0);
      g = g < 0 ? 0 : (g > 255 ? 255 : g | 0);
      b = b < 0 ? 0 : (b > 255 ? 255 : b | 0);
      p32[i] = (255 << 24) | (b << 16) | (g << 8) | r;
    }

    // Draw subtle Heat/Cool fx pixels
    for (let k = 0; k < this.fx.length; k++) {
      const p = this.fx[k];
      const px = p.x | 0, py = p.y | 0;
      if (px >= 0 && px < W && py >= 0 && py < H) {
        p32[py * W + px] = p.kind === 1 ? 0xFF429EF4 : p.kind === 2 ? 0xFFDDD8D0 : p.kind === 3 ? 0xFF7AE4FC : 0xFF344CF2; // Amber ember / silver frost / golden lightning / warm-red laser
      }
    }

    ctx.putImageData(this.imgData, 0, 0);
  }
}
