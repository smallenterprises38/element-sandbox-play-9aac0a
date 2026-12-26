// ============================================================================
// v2.8 COMBINATIONS & REACTIONS OVERHAUL + 15 NEW UNIQUE ELEMENTS
// ============================================================================
(function () {
  const P = SandboxEngine.prototype;
  const rnd = (a) => (Math.random() * 2 - 1) * a;
  const isWater = (m) => m === EL.WATER || m === EL.SALT_WATER || m === EL.HEAVY_WATER;
  const isExplosiveTarget = (m) =>
    m === EL.C4 || m === EL.TNT || m === EL.REMOTE_C4 || m === EL.GUNPOWDER ||
    m === EL.BLACK_POWDER || m === EL.FLASH_POWDER || m === EL.NITROGLYCERIN ||
    m === EL.LANDMINE || m === EL.CRYO_BOMB || m === EL.FIREWORK || m === EL.DETCORD;

  // Helper: trigger Piezo electrical pulse into self & touching wires/machines
  P._triggerPiezo = function (cx, cy) {
    const W = this.w, H = this.h;
    const ci = cy * W + cx;
    this.charge[ci] = 5;
    this.powered[ci] = 26;
    for (let dy = -2; dy <= 2; dy++) {
      const ny = cy + dy;
      if (ny < 0 || ny >= H) continue;
      for (let dx = -2; dx <= 2; dx++) {
        const nx = cx + dx;
        if (nx < 0 || nx >= W) continue;
        const j = ny * W + nx;
        const m = this.mat[j];
        if (!m) continue;
        const mel = ELEMENTS[m];
        if (m === EL.WIRE || m === EL.BLUE_WIRE || m === EL.PIEZO || m === EL.SUPERCONDUCTOR || (mel && (mel.elec > 0.2 || mel.state === STATE_MACHINE))) {
          if (m !== EL.SWITCH || this.life[j] === 1) {
            this.charge[j] = 5;
            this.powered[j] = 24;
          }
        }
      }
    }
    if (this.fx && this.fx.length < 380) {
      this.fx.push({ x: cx + rnd(1.5), y: cy + rnd(1.5), vy: -0.35, life: 7, kind: 3 });
    }
    this.piezoPulses = (this.piezoPulses || 0) + 1;
  };

  // Helper: fast Detcord chain detonation (10x faster than Fuse: ~18 cells/step BFS)
  P._detonateDetcord = function (sx, sy) {
    const W = this.w, H = this.h;
    const q = [sy * W + sx];
    let head = 0;
    let steps = 0;
    const maxSteps = 20;
    while (head < q.length && steps < maxSteps) {
      const ci = q[head++];
      if (this.mat[ci] !== EL.DETCORD) continue;
      const cx = ci % W, cy = (ci / W) | 0;
      this.setCell(cx, cy, EL.FIRE, 0, 1400);
      this.updated[ci] = this.stamp;
      this.detcordBurned = (this.detcordBurned || 0) + 1;
      steps++;
      if (this.fx && this.fx.length < 380 && (steps & 1) === 0) {
        this.fx.push({ x: cx, y: cy, vy: -0.5, life: 6, kind: 3 });
      }
      for (let dy = -1; dy <= 1; dy++) {
        const ny = cy + dy;
        if (ny < 0 || ny >= H) continue;
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = cx + dx;
          if (nx < 0 || nx >= W) continue;
          const j = ny * W + nx;
          const m = this.mat[j];
          if (m === EL.DETCORD) {
            if (steps < maxSteps) q.push(j);
            else this.life[j] = 1; // continue next tick immediately
          } else if (m === EL.C4 || m === EL.REMOTE_C4) {
            this.explode(nx, ny, 13, 2200);
          } else if (m === EL.TNT || m === EL.NITROGLYCERIN) {
            this.explode(nx, ny, 10, 1700);
          } else if (m === EL.GUNPOWDER || m === EL.BLACK_POWDER || m === EL.FLASH_POWDER || m === EL.LANDMINE) {
            this.explode(nx, ny, 7, 1400);
          } else if (m === EL.CRYO_BOMB && this.triggerCryo) {
            this.triggerCryo(nx, ny);
          } else if (m === EL.FIREWORK) {
            this.temp[j] = 800;
          }
        }
      }
    }
    if (this.audio && this.audio.playBoom && steps > 0) this.audio.playBoom();
  };

  // ---- Wrap stepReactions for all 15 new elements + 13 reaction chains ----
  const oReact = P.stepReactions;
  P.stepReactions = function (x, y, i, id, el, ph) {
    const W = this.w, H = this.h;
    const nb = [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1];
    const openAbove = (xx, yy, m, t) => {
      if (yy > 0 && this.mat[(yy - 1) * W + xx] === 0) { this.setCell(xx, yy - 1, m, 0, t); return true; }
      return false;
    };

    // ==================== 1. WHITE PHOSPHORUS ====================
    if (id === EL.WHITE_PHOSPHORUS) {
      let touchesWater = false, touchesAirOrO2 = false, touchesSolid = false;
      for (let k = 0; k < 4; k++) {
        const j = nb[k];
        if (j < 0) continue;
        const m = this.mat[j];
        if (isWater(m)) touchesWater = true;
        else if (m === 0 || m === EL.OXYGEN) touchesAirOrO2 = true;
        else if (m !== EL.WHITE_PHOSPHORUS && ELEMENTS[m] && ELEMENTS[m].state === STATE_SOLID) touchesSolid = true;
      }
      if (touchesWater && !touchesAirOrO2) {
        // Safely submerged underwater!
        this.life[i] = 0;
        if (this.temp[i] > 35) this.temp[i] -= 8;
        return false;
      }
      if (touchesAirOrO2 || this.life[i] > 0) {
        // Spontaneously bursts into fierce warm white-gold flames + thick white smoke!
        if (this.life[i] === 0) this.life[i] = 48 + ((Math.random() * 28) | 0);
        this.life[i]--;
        this.temp[i] = Math.max(this.temp[i], 920);
        this.whitePhosIgnited = (this.whitePhosIgnited || 0) + 1;
        if (y > 0 && this.mat[i - W] === 0 && Math.random() < 0.55) {
          this.setCell(x, y - 1, Math.random() < 0.65 ? EL.FIRE : EL.SMOKE, 0, 950);
        }
        if (this.fx && this.fx.length < 360 && Math.random() < 0.35) {
          this.fx.push({ x: x + rnd(1.5), y: Math.max(0, y - 1), vy: -0.6 - Math.random() * 0.5, life: 7, kind: 3 });
        }
        if (this.life[i] <= 1) {
          this.setCell(x, y, Math.random() < 0.6 ? EL.SMOKE : EL.ASH, 0, 420);
          return true;
        }
        // Sticks to surfaces while burning
        if (touchesSolid) return true;
      }
      return false;
    }

    // ==================== 2. CAESIUM ====================
    if (id === EL.CAESIUM) {
      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= H) continue;
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = x + dx;
          if (nx < 0 || nx >= W) continue;
          const m = this.mat[ny * W + nx];
          if (isWater(m) || m === EL.ICE || m === EL.SNOW || (ELEMENTS[m] && ELEMENTS[m].isAcid)) {
            this.mat[i] = EL.HYDROGEN;
            this.phase[i] = 0;
            this.temp[i] = 1600;
            this.explode(x, y, 11, 1800);
            openAbove(x, y, EL.HYDROGEN, 200);
            this.caesiumBooms = (this.caesiumBooms || 0) + 1;
            return true;
          }
        }
      }
      return false;
    }

    // ==================== 3. PYRITE (FOOL'S GOLD) ====================
    if (id === EL.PYRITE) {
      // Vents Sulfur / Acid fumes when heated > 500°C
      if (this.temp[i] > 500 && Math.random() < 0.08) {
        if (openAbove(x, y, Math.random() < 0.5 ? EL.SULFUR : EL.ACID_GAS, 360)) {
          this.pyriteFumes = (this.pyriteFumes || 0) + 1;
        }
      }
      // Flint-and-steel sparks when struck by moving Steel/Iron
      for (let k = 0; k < 4; k++) {
        const j = nb[k];
        if (j < 0) continue;
        const m = this.mat[j];
        if ((m === EL.STEEL || m === EL.IRON || m === EL.IRON_FILINGS) && (this.phase[j] === 1 || Math.random() < 0.04)) {
          if (openAbove(x, y, EL.FIRE, 780)) {
            if (this.fx && this.fx.length < 380) this.fx.push({ x, y: Math.max(0, y - 1), vy: -0.7, life: 7, kind: 3 });
            this.pyriteSparks = (this.pyriteSparks || 0) + 1;
          }
        }
      }
      return false;
    }

    // ==================== 4. LIQUID HELIUM (SUPERFLUID) ====================
    if (id === EL.LIQ_HELIUM) {
      // Keep ultra-cold unless actively blasted with extreme heat
      if (this.temp[i] < -80) this.temp[i] = Math.min(this.temp[i], -250);
      for (let k = 0; k < 4; k++) {
        const j = nb[k];
        if (j < 0) continue;
        const m = this.mat[j];
        if (m === 0 || m === EL.LIQ_HELIUM || m === EL.HELIUM) continue;
        if (this.temp[j] > -240) this.temp[j] = Math.max(-269, this.temp[j] - 55);
        if (isWater(m) && Math.random() < 0.65) {
          this.mat[j] = EL.ICE; this.phase[j] = 0; this.temp[j] = -180;
        } else if (m === EL.FIRE || m === EL.PLASMA) {
          this.setCell(j % W, (j / W) | 0, 0, 0, -120);
        }
      }
      // Superfluid Rollin-film wall climbing: creeps UP adjacent solid walls & over rims!
      const isSolidWall = (m) => m !== 0 && m !== EL.LIQ_HELIUM && ELEMENTS[m] && (ELEMENTS[m].state === STATE_SOLID || ELEMENTS[m].state === STATE_MACHINE);
      const wallL = x > 0 && isSolidWall(this.mat[i - 1]);
      const wallR = x < W - 1 && isSolidWall(this.mat[i + 1]);
      const wallD = y < H - 1 && isSolidWall(this.mat[i + W]);
      // 1) Climb UP along a wall
      if ((wallL || wallR) && y > 1 && this.mat[i - W] === 0 && Math.random() < 0.58) {
        this.swap(i, i - W);
        this.updated[i - W] = this.stamp;
        this.heliumClimbs = (this.heliumClimbs || 0) + 1;
        return true;
      }
      // 2) Creep OVER the top rim of a wall!
      if (y < H - 1) {
        if (x > 0 && this.mat[i - 1] === 0 && isSolidWall(this.mat[i + W - 1]) && Math.random() < 0.65) {
          this.swap(i, i - 1);
          this.updated[i - 1] = this.stamp;
          this.heliumClimbs = (this.heliumClimbs || 0) + 1;
          return true;
        }
        if (x < W - 1 && this.mat[i + 1] === 0 && isSolidWall(this.mat[i + W + 1]) && Math.random() < 0.65) {
          this.swap(i, i + 1);
          this.updated[i + 1] = this.stamp;
          this.heliumClimbs = (this.heliumClimbs || 0) + 1;
          return true;
        }
      }
      // 3) Creep across the flat top of a rim toward the outer drop
      if (wallD && !wallL && !wallR && Math.random() < 0.55) {
        const dir = (this.dir[i] === 1) ? -1 : 1;
        const nx = x + dir;
        if (nx > 0 && nx < W - 1 && this.mat[i + dir] === 0) {
          this.swap(i, i + dir);
          this.updated[i + dir] = this.stamp;
          return true;
        } else {
          this.dir[i] = dir === 1 ? 1 : 0;
        }
      }
      return false;
    }

    // ==================== 5. PYKRETE (SLOW MELT) ====================
    if (id === EL.PYKRETE) {
      if (this.temp[i] > 15 && Math.random() < 0.0028 * Math.min(8, (this.temp[i] - 15) / 10)) {
        this.setCell(x, y, Math.random() < 0.85 ? EL.WATER : EL.SAWDUST, 0, 12);
        return true;
      }
      return false;
    }

    // ==================== 6. SUPERCONDUCTOR (FLUX PINNING & ZERO-LOSS) ====================
    if (id === EL.SUPERCONDUCTOR && ph === 0) {
      if (this.temp[i] <= -100) {
        // Zero-loss conduction: keep full charge propagating!
        if (this.charge[i] > 0) {
          for (let k = 0; k < 4; k++) {
            const j = nb[k];
            if (j < 0) continue;
            const m = this.mat[j];
            if (m && ELEMENTS[m] && ELEMENTS[m].elec > 0.2 && this.charge[j] < 5) {
              if (m !== EL.SWITCH || this.life[j] === 1) {
                this.charge[j] = 5;
                this.powered[j] = 20;
              }
            }
          }
        }
        // Quantum flux pinning: levitate 9-14px above Magnet / powered Electromagnet!
        let magDist = 0;
        for (let dy = 1; dy <= 18; dy++) {
          const ny = y + dy;
          if (ny >= H) break;
          const bm = this.mat[ny * W + x];
          if (bm === EL.MAGNET || (bm === EL.ELECTROMAGNET && (this.powered[ny * W + x] > 0 || this.charge[ny * W + x] > 0))) {
            magDist = dy;
            break;
          }
        }
        if (magDist > 0) {
          this.supercondLevitated = (this.supercondLevitated || 0) + 1;
          if (magDist < 10 && y > 1 && (this.mat[i - W] === 0 || ELEMENTS[this.mat[i - W]].state === STATE_GAS)) {
            this.swap(i, i - W);
            this.updated[i - W] = this.stamp;
          } else if (magDist > 14 && y < H - 1 && (this.mat[i + W] === 0 || ELEMENTS[this.mat[i + W]].state === STATE_GAS)) {
            this.swap(i, i + W);
            this.updated[i + W] = this.stamp;
          } else {
            this.updated[i] = this.stamp;
          }
          return true; // Locked in midair!
        }
      }
      return false;
    }

    // ==================== 7. DETCORD ====================
    if (id === EL.DETCORD) {
      let trig = this.life[i] > 0 || this.temp[i] >= 130 || this.charge[i] > 0;
      if (!trig) {
        for (let k = 0; k < 4; k++) {
          const j = nb[k];
          if (j >= 0 && (this.mat[j] === EL.FIRE || this.mat[j] === EL.PLASMA || this.mat[j] === EL.LAVA)) { trig = true; break; }
        }
      }
      if (trig) {
        this._detonateDetcord(x, y);
        return true;
      }
      return false;
    }

    // ==================== 8. BOUNCY GEL ====================
    if (id === EL.BOUNCY_GEL) {
      if (this.life[i] > 0) this.life[i]--;
      // Launch falling powders / liquids / debris that land on top of Bouncy Gel!
      if (y > 1) {
        const up = i - W;
        const um = this.mat[up];
        if (um && um !== EL.BOUNCY_GEL && this.isMovable(up) && ELEMENTS[um] && ELEMENTS[um].state !== STATE_GAS && Math.random() < 0.35) {
          if (this.flyingPixels && this.flyingPixels.length < 2400) {
            this._ejectPixel(x, y - 1, rnd(1.8), -3.2 - Math.random() * 2.4);
            this.bouncyLaunches = (this.bouncyLaunches || 0) + 1;
          }
        }
      }
      // Ricochet wildly off floors/walls on its own!
      if (this.life[i] === 0 && y < H - 1) {
        const dm = this.mat[i + W];
        if (dm !== 0 && dm !== EL.BOUNCY_GEL && ELEMENTS[dm] && ELEMENTS[dm].state !== STATE_GAS && Math.random() < 0.12) {
          if (this.flyingPixels && this.flyingPixels.length < 2400) {
            this.life[i] = 14;
            this._ejectPixel(x, y, rnd(2.2), -2.8 - Math.random() * 2.2);
            this.bouncyLaunches = (this.bouncyLaunches || 0) + 1;
            return true;
          }
        }
      }
      return false;
    }

    // ==================== 9. PUMICE (FLOATS ON WATER!) ====================
    if (id === EL.PUMICE && ph === 0) {
      if (y > 0 && isWater(this.mat[i - W])) {
        this.swap(i, i - W);
        this.updated[i - W] = this.stamp;
        this.pumiceFloated = (this.pumiceFloated || 0) + 1;
        return true;
      }
      if (y < H - 1 && isWater(this.mat[i + W])) {
        // Stay floating on the surface!
        this.updated[i] = this.stamp;
        this.pumiceFloated = (this.pumiceFloated || 0) + 1;
        return true;
      }
      return false;
    }

    // ==================== 10. TREE SAP -> AMBER ====================
    if (id === EL.TREE_SAP) {
      let touchesAir = false;
      for (let k = 0; k < 4; k++) {
        const j = nb[k];
        if (j < 0) continue;
        const m = this.mat[j];
        if (m === 0) { touchesAir = true; continue; }
        // Traps Ants, Termites, Fireflies & falling powders!
        if (m === EL.ANT || m === EL.TERMITE || m === EL.FIREFLY) {
          this.updated[j] = this.stamp;
        }
      }
      if (touchesAir && Math.random() < (this.temp[i] > 35 ? 0.008 : 0.0022)) {
        this.mat[i] = EL.AMBER;
        this.phase[i] = 0;
        this.amberCured = (this.amberCured || 0) + 1;
        return true;
      }
      return false;
    }

    // ==================== REACTION 1: ELECTROLYSIS (WATER / SALT WATER + ELECTRICITY) ====================
    if (id === EL.WATER || id === EL.SALT_WATER) {
      let liveElec = this.charge[i] > 0;
      if (!liveElec) {
        for (let k = 0; k < 4; k++) {
          const j = nb[k];
          if (j < 0) continue;
          const m = this.mat[j];
          if ((this.charge[j] > 0 || this.powered[j] > 8) && (m === EL.WIRE || m === EL.BLUE_WIRE || m === EL.BATTERY || m === EL.TURBINE || m === EL.SOLAR_PANEL || m === EL.SUPERCONDUCTOR || (ELEMENTS[m] && ELEMENTS[m].isMetal))) {
            liveElec = true;
            break;
          }
        }
      }
      if (liveElec && Math.random() < 0.16) {
        this.electrolysisCount = (this.electrolysisCount || 0) + 1;
        if (id === EL.WATER) {
          const gas = Math.random() < 0.66 ? EL.HYDROGEN : EL.OXYGEN;
          if (!openAbove(x, y, gas, 28)) this.setCell(x, y, gas, 0, 28);
          else if (Math.random() < 0.45) this.setCell(x, y, gas, 0, 28);
        } else {
          const r = Math.random();
          const prod = r < 0.35 ? EL.CHLORINE : (r < 0.70 ? EL.HYDROGEN : EL.LYE);
          if (prod === EL.LYE) this.setCell(x, y, EL.LYE, 0, 30);
          else if (!openAbove(x, y, prod, 30)) this.setCell(x, y, prod, 0, 30);
          else if (Math.random() < 0.45) this.setCell(x, y, prod, 0, 30);
        }
        if (this.fx && this.fx.length < 360 && Math.random() < 0.25) this.fx.push({ x, y: Math.max(0, y - 1), vy: -0.4, life: 5, kind: 3 });
        return true;
      }

      // Also check Water + Concrete Powder -> Wet Concrete, Water + Sawdust (chilled) -> Pykrete, Water + Lava -> Obsidian + Pumice
      for (let k = 0; k < 4; k++) {
        const j = nb[k];
        if (j < 0) continue;
        const m = this.mat[j];
        if (m === EL.CONCRETE_POWDER) {
          this.setCell(j % W, (j / W) | 0, EL.WET_CONCRETE, 0, 22);
          if (Math.random() < 0.65) this.setCell(x, y, EL.WET_CONCRETE, 0, 22);
          this.concreteMixed = (this.concreteMixed || 0) + 1;
          return true;
        }
        if (m === EL.SAWDUST && (this.temp[i] <= -5 || this.temp[j] <= -5)) {
          this.setCell(j % W, (j / W) | 0, EL.PYKRETE, 0, -15);
          this.setCell(x, y, EL.PYKRETE, 0, -15);
          this.pykreteCrafted = (this.pykreteCrafted || 0) + 1;
          return true;
        }
        if (m === EL.LAVA || m === EL.MAGMA) {
          this.setCell(j % W, (j / W) | 0, Math.random() < 0.5 ? EL.OBSIDIAN : EL.PUMICE, 0, 120);
          this.setCell(x, y, EL.STEAM, 0, 140);
          this.volcanicQuench = (this.volcanicQuench || 0) + 1;
          if (this.audio && Math.random() < 0.2) this.audio.playSizzle();
          return true;
        }
      }
    }

    // Volcanic Quench from Lava/Magma side too (ensures Obsidian + floating Pumice + Steam!)
    if (id === EL.LAVA || id === EL.MAGMA) {
      for (let k = 0; k < 4; k++) {
        const j = nb[k];
        if (j >= 0 && isWater(this.mat[j])) {
          this.setCell(x, y, Math.random() < 0.5 ? EL.OBSIDIAN : EL.PUMICE, 0, 90);
          this.setCell(j % W, (j / W) | 0, EL.STEAM, 0, 140);
          this.volcanicQuench = (this.volcanicQuench || 0) + 1;
          if (this.audio && Math.random() < 0.2) this.audio.playSizzle();
          return true;
        }
      }
    }

    // Pykrete crafting from Ice + Sawdust
    if (id === EL.ICE) {
      for (let k = 0; k < 4; k++) {
        const j = nb[k];
        if (j >= 0 && this.mat[j] === EL.SAWDUST && Math.random() < 0.16) {
          this.setCell(j % W, (j / W) | 0, EL.PYKRETE, 0, -15);
          this.setCell(x, y, EL.PYKRETE, 0, -15);
          this.pykreteCrafted = (this.pykreteCrafted || 0) + 1;
          return true;
        }
      }
    }

    // ==================== REACTION 2: HYPERGOLIC ROCKET FUEL (LIQUID_H2 + LIQUID_O2) ====================
    if (id === EL.LIQUID_H2 || id === EL.LIQUID_O2) {
      const partner = id === EL.LIQUID_H2 ? EL.LIQUID_O2 : EL.LIQUID_H2;
      for (let k = 0; k < 4; k++) {
        const j = nb[k];
        if (j >= 0 && this.mat[j] === partner) {
          this.setCell(x, y, EL.FIRE, 0, 2200);
          this.setCell(j % W, (j / W) | 0, Math.random() < 0.55 ? EL.FIRE : EL.STEAM, 0, 1800);
          // High-pressure directional rocket thrust jet in air.js!
          if (this._airInit) {
            this._airInit();
            const ci = this._aci ? this._aci(x, y) : -1;
            if (ci >= 0 && this.avy && this.ap) {
              this.avy[ci] += 5.5; // downward exhaust jet
              this.ap[ci] += 5.0;
              this.airActive = true;
            }
          }
          if (this.fx && this.fx.length < 380) {
            this.fx.push({ x: x + rnd(2), y: y + 1, vy: 1.4, life: 7, kind: 3 });
          }
          this.rocketIgnitions = (this.rocketIgnitions || 0) + 1;
          if (this.audio && Math.random() < 0.15) this.audio.playSizzle();
          return true;
        }
      }
    }

    // ==================== REACTION 3: ELEPHANT TOOTHPASTE (PEROXIDE + SOAP_FOAM + CATALYST) ====================
    if (id === EL.PEROXIDE) {
      let hasSoap = false, hasCat = this.temp[i] > 65 || this.life[i] > 0;
      for (let dy = -5; dy <= 5; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= H) continue;
        for (let dx = -4; dx <= 4; dx++) {
          const nx = x + dx;
          if (nx < 0 || nx >= W) continue;
          const m = this.mat[ny * W + nx];
          if (m === EL.SOAP_FOAM) hasSoap = true;
          if (m === EL.POTASSIUM || m === EL.IRON || m === EL.RUST) hasCat = true;
        }
      }
      if (hasSoap && hasCat) {
        // Propagate eruption to adjacent Peroxide
        for (let k = 0; k < 4; k++) {
          const j = nb[k];
          if (j >= 0 && this.mat[j] === EL.PEROXIDE) this.life[j] = 24;
        }
        this.setCell(x, y, EL.SOAP_FOAM, 0, 75);
        // Erupt a tall rising column of hot Soap Foam + Steam upward!
        for (let up = 1; up <= 4; up++) {
          const uy = y - up;
          if (uy < 1) break;
          const ux = Math.max(1, Math.min(W - 2, x + ((Math.random() * 3 - 1) | 0)));
          const ui = uy * W + ux;
          if (this.mat[ui] === 0) {
            this.setCell(ux, uy, Math.random() < 0.78 ? EL.SOAP_FOAM : EL.STEAM, 0, 82);
            if (up >= 3 && this.flyingPixels && this.flyingPixels.length < 2400 && Math.random() < 0.4) {
              this._ejectPixel(ux, uy, rnd(1.0), -2.4 - Math.random() * 2.0);
            }
          }
        }
        this.elephantFoam = (this.elephantFoam || 0) + 1;
        if (this.audio && Math.random() < 0.12) this.audio.playFizz();
        return true;
      }
    }

    // ==================== REACTION 4: CARBON SNAKE (SULFURIC_ACID + SUGAR) ====================
    if (id === EL.SULFURIC_ACID) {
      for (let k = 0; k < 4; k++) {
        const j = nb[k];
        if (j >= 0 && this.mat[j] === EL.SUGAR) {
          const sx = j % W, sy = (j / W) | 0;
          this.setCell(sx, sy, EL.CHARCOAL, 0, 165);
          this.setCell(x, y, EL.STEAM, 0, 140);
          // Grow a tall black Charcoal tower straight UPWARD out of the pile!
          let gx = sx, gy = sy - 1;
          for (let h = 0; h < 6 && gy > 1; h++) {
            const gi = gy * W + gx;
            if (this.mat[gi] === 0 || this.mat[gi] === EL.STEAM || this.mat[gi] === EL.SULFURIC_ACID) {
              this.setCell(gx, gy, EL.CHARCOAL, 0, 155);
              if (gx > 1 && this.mat[gy * W + gx - 1] === 0 && Math.random() < 0.5) this.setCell(gx - 1, gy, EL.CHARCOAL, 0, 150);
              if (gy > 2 && this.mat[(gy - 1) * W + gx] === 0) this.setCell(gx, gy - 1, EL.STEAM, 0, 130);
              break;
            }
            // Climb over existing Charcoal snake
            if (this.mat[gi] === EL.CHARCOAL) {
              gy--;
              if (Math.random() < 0.35) gx = Math.max(1, Math.min(W - 2, gx + (Math.random() < 0.5 ? -1 : 1)));
            } else break;
          }
          this.carbonSnake = (this.carbonSnake || 0) + 1;
          if (this.audio && Math.random() < 0.15) this.audio.playFizz();
          return true;
        }
      }
    }

    // ==================== REACTION 5: BAKING SODA + ACID VOLCANO ====================
    if (id === EL.BAKING_SODA) {
      for (let k = 0; k < 4; k++) {
        const j = nb[k];
        if (j < 0) continue;
        const m = this.mat[j];
        if (m === EL.HCL_ACID || m === EL.SULFURIC_ACID || m === EL.NITRIC_ACID || m === EL.PHOSPHORIC) {
          this.setCell(x, y, EL.CO2, 0, 32);
          this.setCell(j % W, (j / W) | 0, Math.random() < 0.55 ? EL.SOAP_FOAM : EL.CO2, 0, 32);
          openAbove(x, y, EL.CO2, 32);
          // Upward pressure burst to pop jar lids & smother fires!
          if (this._airInit) {
            this._airInit();
            const ci = this._aci ? this._aci(x, y) : -1;
            if (ci >= 0 && this.avy && this.ap) {
              this.avy[ci] -= 4.2;
              this.ap[ci] += 3.8;
              this.airActive = true;
            }
          }
          this.sodaVolcano = (this.sodaVolcano || 0) + 1;
          if (this.audio && Math.random() < 0.15) this.audio.playFizz();
          return true;
        }
      }
    }

    // ==================== REACTION 6: THERMITE SYNTHESIS (RUST + ALUMINUM) ====================
    if (id === EL.RUST) {
      for (let k = 0; k < 4; k++) {
        const j = nb[k];
        if (j >= 0 && this.mat[j] === EL.ALUMINUM && Math.random() < 0.18) {
          this.setCell(x, y, EL.THERMITE, 0, 25);
          this.setCell(j % W, (j / W) | 0, EL.THERMITE, 0, 25);
          this.thermiteSynth = (this.thermiteSynth || 0) + 1;
          return true;
        }
      }
    }

    // ==================== REACTION 7: NITRATION (NITRIC_ACID + OIL/ALCOHOL/HONEY/SUGAR -> NITROGLYCERIN) ====================
    if (id === EL.NITRIC_ACID) {
      for (let k = 0; k < 4; k++) {
        const j = nb[k];
        if (j < 0) continue;
        const m = this.mat[j];
        if ((m === EL.OIL || m === EL.ALCOHOL || m === EL.HONEY || m === EL.SUGAR) && Math.random() < 0.18) {
          this.setCell(j % W, (j / W) | 0, EL.NITROGLYCERIN, 0, 24);
          this.setCell(x, y, Math.random() < 0.5 ? EL.NITROGLYCERIN : EL.WATER, 0, 24);
          this.nitroSynth = (this.nitroSynth || 0) + 1;
          return true;
        }
      }
    }

    // ==================== REACTION 8: BLACK POWDER SYNTHESIS (CHARCOAL + SULFUR + POTASSIUM/SALT) ====================
    if (id === EL.SULFUR) {
      let charJ = -1, potJ = -1;
      for (let dy = -4; dy <= 4; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= H) continue;
        for (let dx = -4; dx <= 4; dx++) {
          const nx = x + dx;
          if (nx < 0 || nx >= W) continue;
          const j = ny * W + nx;
          const m = this.mat[j];
          if (m === EL.CHARCOAL && charJ < 0) charJ = j;
          if ((m === EL.POTASSIUM || m === EL.SALT) && potJ < 0) potJ = j;
        }
      }
      if (charJ >= 0 && potJ >= 0 && Math.random() < 0.22) {
        this.setCell(x, y, EL.BLACK_POWDER, 0, 25);
        this.setCell(charJ % W, (charJ / W) | 0, EL.BLACK_POWDER, 0, 25);
        this.setCell(potJ % W, (potJ / W) | 0, EL.BLACK_POWDER, 0, 25);
        this.blackPowderSynth = (this.blackPowderSynth || 0) + 1;
        return true;
      }
    }

    // ==================== REACTION 9: SOAP MAKING & DEGREASING ====================
    if (id === EL.LYE) {
      for (let k = 0; k < 4; k++) {
        const j = nb[k];
        if (j >= 0 && (this.mat[j] === EL.OIL || this.mat[j] === EL.BUTTER) && Math.random() < 0.20) {
          this.setCell(x, y, EL.SOAP_FOAM, 0, 28);
          this.setCell(j % W, (j / W) | 0, EL.SOAP_FOAM, 0, 28);
          this.soapMade = (this.soapMade || 0) + 1;
          return true;
        }
      }
    }
    if (id === EL.SOAP_FOAM) {
      for (let k = 0; k < 4; k++) {
        const j = nb[k];
        if (j >= 0 && (this.mat[j] === EL.TAR || this.mat[j] === EL.CRUDE_OIL || this.mat[j] === EL.SLIME) && Math.random() < 0.22) {
          this.setCell(j % W, (j / W) | 0, Math.random() < 0.6 ? EL.WATER : EL.SOAP_FOAM, 0, 24);
          this.soapDegreased = (this.soapDegreased || 0) + 1;
          return true;
        }
      }
    }

    // ==================== REACTION 11: ASPHALT (TAR + GRAVEL) ====================
    if (id === EL.TAR) {
      for (let k = 0; k < 4; k++) {
        const j = nb[k];
        if (j >= 0 && this.mat[j] === EL.GRAVEL && Math.random() < 0.18) {
          this.setCell(x, y, EL.ASPHALT, 0, 25);
          this.setCell(j % W, (j / W) | 0, EL.ASPHALT, 0, 25);
          this.asphaltMade = (this.asphaltMade || 0) + 1;
          return true;
        }
      }
    }

    // ==================== REACTION 12: AQUA REGIA + GOLD REFINING & RECOVERY ====================
    if (id === EL.AQUA_REGIA) {
      for (let k = 0; k < 4; k++) {
        const j = nb[k];
        if (j < 0) continue;
        const m = this.mat[j];
        // Dissolve Gold and store gold-bearing flag (life >= 400) on Aqua Regia cell!
        if (m === EL.GOLD && Math.random() < 0.30) {
          this.setCell(j % W, (j / W) | 0, Math.random() < 0.4 ? EL.ACID_GAS : 0, 0, 48);
          this.life[i] = 500;
          this.goldDissolved = (this.goldDissolved || 0) + 1;
          if (this.audio && Math.random() < 0.15) this.audio.playFizz();
          return true;
        }
        // Neutralize gold-bearing Aqua Regia with Baking Soda or Lye -> precipitate pure Gold!
        if (this.life[i] >= 400 && (m === EL.BAKING_SODA || m === EL.LYE)) {
          this.setCell(x, y, EL.GOLD, 0, 30);
          this.life[i] = 0;
          this.setCell(j % W, (j / W) | 0, m === EL.BAKING_SODA ? EL.CO2 : EL.SALT_WATER, 0, 30);
          for (let oy = -2; oy <= 2; oy++) {
            const ny = y + oy; if (ny < 0 || ny >= H) continue;
            for (let ox = -2; ox <= 2; ox++) {
              const nx = x + ox; if (nx < 0 || nx >= W) continue;
              const nj = ny * W + nx;
              if (this.mat[nj] === EL.AQUA_REGIA) {
                this.setCell(nx, ny, this.life[nj] >= 400 ? EL.GOLD : EL.SALT_WATER, 0, 30);
                this.life[nj] = 0;
              }
            }
          }
          this.goldRecovered = (this.goldRecovered || 0) + 1;
          if (this.audio && Math.random() < 0.15) this.audio.playFizz();
          return true;
        }
      }
    }

    return oReact.call(this, x, y, i, id, el, ph);
  };

  // ---- Wrap _projHit for Kevlar, Pykrete, Aerogel, Pumice, Pyrite, Piezo, Detcord ----
  const oHit = P._projHit;
  P._projHit = function (p, x, y, i, id) {
    const W = this.w;
    const sp = Math.hypot(p.vx, p.vy) || 1;
    const ux = p.vx / sp, uy = p.vy / sp;
    const rail = p.kind === 'railgun';

    // Kevlar: stops Rifle & Shotgun bullets dead without shattering!
    if (id === EL.KEVLAR) {
      if (!rail) {
        this.kevlarStops = (this.kevlarStops || 0) + 1;
        for (let n = 0; n < 3 && this.fx.length < 380; n++) {
          this.fx.push({ x: x - ux + rnd(2), y: y - uy + rnd(2), vy: -0.25, life: 5, kind: 3 });
        }
        return 'stop';
      }
      p.energy -= 5;
      return p.energy > 0 ? 'slow' : 'stop';
    }

    // Pykrete: bullet-resistant like Concrete
    if (id === EL.PYKRETE) {
      if (!rail) {
        p.energy -= 6;
        if (Math.random() < 0.35) this._ejectPixel(x, y, -ux * 1.2 + rnd(1.5), -1 - Math.random());
        return p.energy > 0 ? 'slow' : 'stop';
      }
    }

    // Piezo Crystal: fires live electrical pulse into touching wires/machines on bullet hit!
    if (id === EL.PIEZO) {
      this._triggerPiezo(x, y);
      if (!rail) return 'ricochet';
    }

    // Pyrite (Fool's Gold): shower of hot ignition sparks on bullet hit!
    if (id === EL.PYRITE) {
      for (let oy = -2; oy <= 2; oy++) {
        for (let ox = -2; ox <= 2; ox++) {
          const xx = x + ox, yy = y + oy;
          if (!this.inBounds(xx, yy)) continue;
          const j = yy * W + xx;
          if (this.mat[j] === 0 && Math.random() < 0.45) this.setCell(xx, yy, EL.FIRE, 0, 850);
          else this.temp[j] = Math.min(2000, this.temp[j] + 450);
        }
      }
      for (let n = 0; n < 8 && this.fx.length < 380; n++) {
        this.fx.push({ x: x - ux + rnd(3), y: y - uy + rnd(3), vy: -0.4 - Math.random() * 0.6, life: 8, kind: 3 });
      }
      this.pyriteSparks = (this.pyriteSparks || 0) + 1;
      if (this.audio && this.audio.playRicochet) this.audio.playRicochet();
      if (!rail) return 'ricochet';
    }

    // Aerogel & Pumice: shatter/crumble easily under bullets!
    if (id === EL.AEROGEL || id === EL.PUMICE) {
      const r = id === EL.AEROGEL ? 3 : 2;
      for (let oy = -r; oy <= r; oy++) {
        for (let ox = -r; ox <= r; ox++) {
          if (ox * ox + oy * oy > r * r) continue;
          const xx = x + ox, yy = y + oy;
          if (!this.inBounds(xx, yy)) continue;
          if (this.mat[yy * W + xx] === id) {
            this._ejectPixel(xx, yy, ux * 2.5 + rnd(2.2), uy * 2 - 0.8 + rnd(1.8));
          }
        }
      }
      p.energy -= 1;
      return p.energy > 0 ? 'pass' : 'stop';
    }

    // Detcord: instant chain detonation on bullet hit!
    if (id === EL.DETCORD) {
      this._detonateDetcord(x, y);
      return 'stop';
    }

    return oHit.call(this, p, x, y, i, id);
  };

  // ---- Wrap _shockDamage for Piezo trigger, Aerogel shatter, and Stone -> Gravel -> Sand crushing ----
  const oShock = P._shockDamage;
  if (oShock) {
    P._shockDamage = function (cx, cy, radius, power, opts) {
      oShock.call(this, cx, cy, radius, power, opts);
      const W = this.w, H = this.h, mat = this.mat;
      const reach = radius * 2.4;
      for (let y = Math.max(1, Math.floor(cy - reach)); y <= Math.min(H - 2, Math.ceil(cy + reach)); y++) {
        for (let x = Math.max(1, Math.floor(cx - reach)); x <= Math.min(W - 2, Math.ceil(cx + reach)); x++) {
          const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy);
          if (d > reach) continue;
          const i = y * W + x, m = mat[i];
          if (!m) continue;
          const f = power * (1 - d / reach);
          if (m === EL.PIEZO && f > 0.55) {
            this._triggerPiezo(x, y);
          } else if (m === EL.AEROGEL && f > 0.8 && !(this.trait[i] & TRAIT_HARDEN)) {
            if (Math.random() < 0.65 && this.flyingPixels && this.flyingPixels.length < 2400) {
              const l = d || 1;
              this._ejectPixel(x, y, dx / l * f + rnd(0.8), dy / l * f - 0.8 + rnd(0.8));
            }
          } else if (m === EL.STONE && f > 2.0 && !(this.trait[i] & TRAIT_HARDEN) && Math.random() < 0.35) {
            mat[i] = EL.GRAVEL;
            this.rockCrushed = (this.rockCrushed || 0) + 1;
          } else if (m === EL.GRAVEL && f > 2.2 && !(this.trait[i] & TRAIT_HARDEN) && Math.random() < 0.35) {
            mat[i] = EL.SAND;
            this.rockCrushed = (this.rockCrushed || 0) + 1;
          }
        }
      }
    };
  }

  // ---- Wrap step() to bounce Test Dummies on Bouncy Gel ----
  const oStep = P.step;
  P.step = function () {
    oStep.call(this);
    if (this.dummies && this.dummies.length) {
      const W = this.w, H = this.h;
      for (const d of this.dummies) {
        const fx = Math.round(d.x), fy = Math.round(d.y) + 1;
        if (fx >= 0 && fx < W && fy >= 0 && fy < H && this.mat[fy * W + fx] === EL.BOUNCY_GEL) {
          d.vy = -6.8;
          d.vx += rnd(1.5);
          d.ground = false;
          this.bouncyLaunches = (this.bouncyLaunches || 0) + 1;
        }
      }
    }
  };

  // ---- Wrap renderBallistics(p32) for live Thermochromic color, Golden Aqua Regia & Chilled Superconductor ----
  const oRB = P.renderBallistics;
  P.renderBallistics = function (p32) {
    if (!this.heatView) {
      const mat = this.mat, temp = this.temp, life = this.life, cv = this.colorVar;
      const n = this.n;
      const elThermo = EL.THERMO_BLOCK, elAqua = EL.AQUA_REGIA, elSuper = EL.SUPERCONDUCTOR;
      for (let i = 0; i < n; i++) {
        const m = mat[i];
        if (m === elThermo) {
          const t = temp[i];
          const g = ((cv[i] & 15) - 8);
          let r, gr, b;
          if (t < 5) {
            // Deep royal indigo (zero cyan!)
            r = 76 + g; gr = 54 + g; b = 192 + g;
          } else if (t < 15) {
            const k = (t - 5) / 10;
            r = (76 + (218 - 76) * k + g) | 0;
            gr = (54 + (154 - 54) * k + g) | 0;
            b = (192 + (50 - 192) * k + g) | 0;
          } else if (t <= 45) {
            // Warm amber
            r = 220 + g; gr = 156 + g; b = 48 + g;
          } else if (t <= 250) {
            // Fiery orange
            const k = (t - 45) / 205;
            r = (224 + (244 - 224) * k + g) | 0;
            gr = (154 + (92 - 154) * k + g) | 0;
            b = (48 + (28 - 48) * k + g) | 0;
          } else {
            // Bright crimson
            r = 234 + g; gr = 36 + g; b = 48 + g;
          }
          r = r < 0 ? 0 : r > 255 ? 255 : r;
          gr = gr < 0 ? 0 : gr > 255 ? 255 : gr;
          b = b < 0 ? 0 : b > 255 ? 255 : b;
          p32[i] = 0xFF000000 | (b << 16) | (gr << 8) | r;
        } else if (m === elAqua && life[i] >= 400) {
          // Gold-bearing Aqua Regia shimmer
          const g = ((cv[i] & 15) - 7);
          const r = Math.min(255, 246 + g), gr = Math.min(255, 188 + g), b = Math.max(0, 44 + g);
          p32[i] = 0xFF000000 | (b << 16) | (gr << 8) | r;
        } else if (m === elSuper && temp[i] <= -100) {
          // Chilled quantum indigo-violet frost sheen (zero cyan!)
          const g = ((cv[i] & 15) - 7);
          const r = Math.min(255, 128 + g), gr = Math.min(255, 108 + g), b = Math.min(255, 224 + g);
          p32[i] = 0xFF000000 | (b << 16) | (gr << 8) | r;
        }
      }
    }
    oRB.call(this, p32);
  };
})();
