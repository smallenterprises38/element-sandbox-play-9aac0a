// ============================================================================
// v2.7 MEGA-PACK: Nuclear Reactors & Neutrons, Turbines & Solar Panels,
// Nanobots (Grey Goo, Repair Bots, EMP), Exotic Matter (Antimatter, Strange
// Matter, Mercury, Sponge), Heavy Weapons, Laser Optics, Alchemy & Wax
// STRICT VISUAL RULE: ZERO cyan/teal, ZERO full-screen flashes, 60fps mobile!
// ============================================================================
(function () {
  const P = SandboxEngine.prototype;
  const rnd = (a) => (Math.random() * 2 - 1) * a;
  const pack = (r, g, b) => (255 << 24) | (b << 16) | (g << 8) | r;

  // Element sets (built lazily once EL is populated)
  let SETS = null;
  function getSets() {
    if (SETS) return SETS;
    const S = (keys) => new Set(keys.map(k => EL[k]).filter(v => v !== undefined));
    const POTION_SET = new Set((typeof POTION_DEFS !== 'undefined' ? POTION_DEFS : []).map(d => EL[d[0]]).filter(Boolean));
    SETS = {
      WATER: S(['WATER', 'SALT_WATER', 'HEAVY_WATER']),
      CORIUM_EAT: S([
        'CONCRETE', 'STEEL', 'STAINLESS_STEEL', 'DAMASCUS_STEEL', 'IRON', 'BRICK', 'STONE',
        'GRANITE', 'BASALT', 'LIMESTONE', 'MARBLE', 'SAND', 'RED_SAND', 'SOIL', 'DIRT', 'MUD',
        'CLAY', 'GLASS', 'WOOD', 'BAMBOO', 'ASPHALT', 'GRAVEL', 'COPPER', 'LEAD', 'ALUMINUM', 'GOLD'
      ]),
      EMP_MACHINES: S([
        'BATTERY', 'TURBINE', 'SOLAR_PANEL', 'FAN', 'VACUUM', 'LASER', 'TURRET', 'PUMP',
        'LAMP', 'WIRE', 'BLUE_WIRE', 'ELECTROMAGNET', 'GRAVITY_WELL', 'IGNITER', 'BURNER',
        'HEATER', 'ARC_FURNACE', 'COOLER', 'GATE', 'TEMP_SENSOR'
      ]),
      GOO_PROTECT: S([
        'WALL', 'VOID', 'CRUCIBLE', 'INSULATOR', 'GRAPHITE', 'GREY_GOO', 'ANTIMATTER',
        'STRANGE_MATTER', 'PHILOSOPHER_STONE', 'CORIUM', 'DUMMY', 'CLONE'
      ]),
      REPAIR_MAT: S([
        'BRICK', 'CONCRETE', 'STEEL', 'STAINLESS_STEEL', 'IRON', 'WOOD', 'GLASS',
        'STONE', 'MARBLE', 'GRANITE', 'OBSIDIAN', 'COPPER', 'GOLD'
      ]),
      STRANGE_IMMUNE: S([
        'WALL', 'VOID', 'CRUCIBLE', 'STRANGE_MATTER', 'ANTIMATTER', 'ICE', 'LIQUID_N2',
        'DRY_ICE', 'SNOW', 'PERMAFROST', 'N2_MIST'
      ]),
      SPONGE_LIQ: new Set([
        ...S(['WATER', 'SALT_WATER', 'HEAVY_WATER', 'OIL', 'CRUDE_OIL', 'PETROL', 'ALCOHOL',
              'HCL_ACID', 'SULFURIC_ACID', 'NITRIC_ACID', 'AQUA_REGIA', 'HF_ACID', 'PHOSPHORIC',
              'BLEACH', 'PEROXIDE', 'LIQ_AMMONIA', 'SLIME', 'HONEY']),
        ...POTION_SET
      ]),
      ALCHEMY_SRC: S(['LEAD', 'IRON', 'STEEL', 'STONE', 'BRICK', 'COPPER', 'TIN', 'IRON_FILINGS', 'RUST']),
      LIGHT_SRC: S(['PLASMA', 'FIRE', 'LAVA', 'SPARKLER', 'MAG_RIBBON', 'GREEK_FIRE']),
    };
    return SETS;
  }

  // ==================== STATE INIT / RESET ====================
  P._v27Init = function () {
    if (this._v27Ready) return;
    this._v27Ready = true;
    this.neutrons = [];        // { x, y, vx, vy, life }
    this.empRings = [];        // { x, y, r, max, life }
    this.orbitalBeams = [];    // { x, life, maxLife, r }
    this.laserBeams = [];      // { x0, y0, x1, y1, color, power }
    this.v27Projectiles = [];  // Bunker Buster, Cluster Bomb, Sub-munitions
    this.empDisable = new Uint16Array(this.n);
    this._empActive = [];
    this.solarHit = new Uint8Array(this.n);
    this._solarActive = [];
    this._airTmp = { vx: 0, vy: 0 };
  };

  P._v27Reset = function () {
    if (!this._v27Ready) return;
    this.neutrons.length = 0;
    this.empRings.length = 0;
    this.orbitalBeams.length = 0;
    this.laserBeams.length = 0;
    this.v27Projectiles.length = 0;
    this.empDisable.fill(0);
    this._empActive.length = 0;
    this.solarHit.fill(0);
    this._solarActive.length = 0;
  };

  const oClear = P.clear;
  P.clear = function () { oClear.call(this); this._v27Reset(); };
  const oUndo = P.undo;
  if (oUndo) P.undo = function () { const r = oUndo.call(this); this._v27Reset(); return r; };

  // ==================== PACK 1: NEUTRONS & NUCLEAR REACTORS ====================
  P.spawnNeutron = function (x, y, vx, vy, life = 110) {
    this._v27Init();
    if (this.neutrons.length >= 400) return;
    if (vx === undefined || vy === undefined) {
      const a = Math.random() * Math.PI * 2;
      const spd = 2.2 + Math.random() * 0.9;
      vx = Math.cos(a) * spd;
      vy = Math.sin(a) * spd;
    }
    this.neutrons.push({ x, y, vx, vy, life });
  };

  P.applyNeutronTool = function (gx, gy, radius) {
    this._v27Init();
    const count = Math.min(14, 6 + (radius >> 1));
    for (let k = 0; k < count; k++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 2.3 + Math.random() * 1.1;
      this.spawnNeutron(gx + rnd(Math.min(3, radius * 0.4)), gy + rnd(Math.min(3, radius * 0.4)), Math.cos(a) * spd, Math.sin(a) * spd, 120);
    }
    if (this.audio && Math.random() < 0.25) this.audio.playZap();
  };

  P._stepNeutrons = function () {
    const ns = this.neutrons;
    if (!ns.length) return;
    const W = this.w, H = this.h, mat = this.mat, temp = this.temp;
    const S = getSets();
    for (let k = ns.length - 1; k >= 0; k--) {
      const n = ns[k];
      n.life--;
      if (n.life <= 0) { ns.splice(k, 1); continue; }
      let alive = true;
      for (let sub = 0; sub < 3 && alive; sub++) {
        n.x += n.vx * 0.34;
        n.y += n.vy * 0.34;
        const ix = n.x | 0, iy = n.y | 0;
        if (ix < 1 || ix >= W - 1 || iy < 1 || iy >= H - 1) { alive = false; break; }
        const idx = iy * W + ix;
        const m = mat[idx];
        if (m === 0) continue;

        if (m === EL.GRAPHITE) {
          // Control rod safely absorbs neutron into gentle heat!
          temp[idx] = Math.min(3200, temp[idx] + 28);
          alive = false;
          break;
        }
        if (m === EL.URANIUM || m === EL.PLUTONIUM) {
          const isPu = m === EL.PLUTONIUM;
          const heatAdd = isPu ? 420 : 260;
          temp[idx] = Math.min(3600, temp[idx] + heatAdd);
          // Warm immediate neighbors too
          if (ix > 1) temp[idx - 1] = Math.min(3400, temp[idx - 1] + heatAdd * 0.35);
          if (ix < W - 2) temp[idx + 1] = Math.min(3400, temp[idx + 1] + heatAdd * 0.35);
          if (iy > 1) temp[idx - W] = Math.min(3400, temp[idx - W] + heatAdd * 0.35);
          if (iy < H - 2) temp[idx + W] = Math.min(3400, temp[idx + W] + heatAdd * 0.35);
          // Spawn 2 (or 3 for Plutonium) new fission neutrons
          const kids = isPu ? (Math.random() < 0.45 ? 3 : 2) : 2;
          for (let c = 0; c < kids; c++) {
            const a = Math.random() * Math.PI * 2;
            const spd = 2.2 + Math.random() * 1.0;
            this.spawnNeutron(ix + Math.cos(a) * 1.5, iy + Math.sin(a) * 1.5, Math.cos(a) * spd, Math.sin(a) * spd, 100);
          }
          if (this.fx.length < 380) this.fx.push({ x: ix, y: iy, vy: -0.2, life: 5, kind: 3 });
          // Meltdown into Corium above 1800C!
          if (temp[idx] > 1800 && !(this.trait && (this.trait[idx] & 16))) {
            this.setCell(ix, iy, EL.CORIUM, 0, Math.max(2500, temp[idx]));
          }
          alive = false;
          break;
        }
        if (m === EL.LEAD && Math.random() < 0.35) {
          temp[idx] = Math.min(1200, temp[idx] + 10);
          alive = false;
          break;
        }
        if (m === EL.WALL || m === EL.CRUCIBLE) {
          n.vx = -n.vx; n.vy = -n.vy;
          n.x += n.vx * 0.5; n.y += n.vy * 0.5;
          n.life -= 12;
          break;
        }
        if (S.WATER.has(m)) {
          // Water moderates/absorbs heat from fast neutrons
          temp[idx] = Math.min(180, temp[idx] + 10);
          n.vx *= 0.94; n.vy *= 0.94;
        }
      }
      if (!alive) ns.splice(k, 1);
    }
  };

  // ==================== PACK 2: POWER INJECTION HELPER ====================
  function injectPower(eng, x, y, i) {
    const W = eng.w, H = eng.h;
    eng.powered[i] = 14;
    eng.charge[i] = 5;
    const nbs = [
      x > 0 ? i - 1 : -1,
      x < W - 1 ? i + 1 : -1,
      y > 0 ? i - W : -1,
      y < H - 1 ? i + W : -1,
    ];
    for (let k = 0; k < 4; k++) {
      const j = nbs[k];
      if (j < 0) continue;
      const jm = eng.mat[j];
      if (jm === 0 || eng.empDisable[j] > 0) continue;
      const jel = ELEMENTS[jm];
      if ((jel.elec > 0.2 || (eng.trait && (eng.trait[j] & 32))) && eng.charge[j] === 0 && (jm !== EL.SWITCH || eng.life[j] === 1)) {
        eng.charge[j] = 5;
        eng.powered[j] = Math.max(eng.powered[j], 12);
      }
    }
  }

  // ==================== PACK 3: EMP TOOL ====================
  P.triggerEMP = function (gx, gy) {
    this._v27Init();
    const W = this.w, H = this.h, R = 48, R2 = R * R;
    const S = getSets();
    this.empRings.push({ x: gx, y: gy, r: 2, max: R, life: 22 });
    const x0 = Math.max(0, (gx - R) | 0), x1 = Math.min(W - 1, (gx + R) | 0);
    const y0 = Math.max(0, (gy - R) | 0), y1 = Math.min(H - 1, (gy + R) | 0);
    for (let y = y0; y <= y1; y++) {
      const dy = y - gy, dy2 = dy * dy, row = y * W;
      for (let x = x0; x <= x1; x++) {
        const dx = x - gx;
        if (dx * dx + dy2 > R2) continue;
        const idx = row + x;
        const m = this.mat[idx];
        if (m === 0) continue;
        if (m === EL.GREY_GOO || m === EL.REPAIR_BOT) {
          this.setCell(x, y, Math.random() < 0.55 ? EL.ASH : EL.IRON_FILINGS, 0, 140);
          if (this.fx.length < 380 && Math.random() < 0.25) this.fx.push({ x, y, vy: -0.4, life: 7, kind: 3 });
        } else if (S.EMP_MACHINES.has(m)) {
          if (this.empDisable[idx] === 0) this._empActive.push(idx);
          this.empDisable[idx] = 180; // ~3 seconds at 60fps
          this.charge[idx] = 0;
          this.powered[idx] = 0;
          if (m !== EL.SWITCH && m !== EL.REMOTE_C4) this.life[idx] = 0;
        }
      }
    }
    if (this.audio) this.audio.playZap();
  };

  // ==================== PACK 5: HEAVY WEAPONS ====================
  P.applyFlamethrower = function (gx, gy, radius, vx, vy) {
    this._v27Init();
    const W = this.w, H = this.h;
    let dx = vx || 0, dy = vy || 0;
    const len = Math.hypot(dx, dy);
    if (len < 0.5) { dx = 1; dy = -0.15; } else { dx /= len; dy /= len; }
    const count = Math.min(18, 8 + radius);
    for (let k = 0; k < count; k++) {
      const dist = 1 + Math.random() * (6 + radius * 1.4);
      const spread = (Math.random() - 0.5) * (0.45 + dist * 0.08);
      const px = Math.round(gx + dx * dist - dy * spread * dist * 0.25 + rnd(1.5));
      const py = Math.round(gy + dy * dist + dx * spread * dist * 0.25 + rnd(1.5));
      if (px < 1 || px >= W - 1 || py < 1 || py >= H - 1) continue;
      const idx = py * W + px;
      if (this.mat[idx] === 0) {
        if (Math.random() < 0.42) {
          this.setCell(px, py, EL.NAPALM, 0, 820);
        } else {
          this.setCell(px, py, EL.FIRE, 0, 980);
        }
      } else {
        this.temp[idx] = Math.min(1600, this.temp[idx] + 120);
      }
    }
    // Push real air wind in spray direction
    if (this._airInit) {
      this._airInit();
      const c = this._aci(gx, gy);
      if (c >= 0 && !this.asolid[c]) {
        this.avx[c] += dx * 2.2;
        this.avy[c] += dy * 2.2;
      }
    }
    if (this.audio && Math.random() < 0.2) this.audio.playFizz();
  };

  P.applyPlasmaCutter = function (gx, gy, radius) {
    const W = this.w, H = this.h;
    const r = Math.max(1, Math.min(3, (radius >> 2) + 1)); // razor-thin precision cut!
    for (let dy = -r - 1; dy <= r + 1; dy++) {
      const py = gy + dy;
      if (py < 1 || py >= H - 1) continue;
      for (let dx = -r - 1; dx <= r + 1; dx++) {
        const px = gx + dx;
        if (px < 1 || px >= W - 1) continue;
        const d2 = dx * dx + dy * dy;
        const idx = py * W + px;
        const m = this.mat[idx];
        if (m === EL.WALL || m === EL.VOID) continue;
        if (d2 <= r * r) {
          if (m !== 0) {
            if (this.trait) this.trait[idx] = 0; // cuts right through Hardened vaults!
            this.mat[idx] = 0;
            this.phase[idx] = 0;
            this.temp[idx] = 2400;
            if (this.fx.length < 380 && Math.random() < 0.65) {
              this.fx.push({ x: px + rnd(1), y: py + rnd(1), vy: -0.6 + rnd(0.5), life: 6, kind: 5 });
            }
          }
        } else if (d2 <= (r + 1.5) * (r + 1.5) && m !== 0) {
          this.temp[idx] = Math.min(2800, this.temp[idx] + 450);
          const el = ELEMENTS[m];
          if (el && el.isExplosive) this.explode(px, py, 8, 1600);
        }
      }
    }
    if (this.audio && Math.random() < 0.18) this.audio.playZap();
  };

  P.triggerOrbitalLaser = function (gx, gy) {
    this._v27Init();
    const x = Math.max(4, Math.min(this.w - 5, gx | 0));
    this.orbitalBeams.push({ x, life: 72, maxLife: 72, r: 3 });
    if (this.airBlast) this.airBlast(x, Math.min(this.h - 10, gy | 0), 22, 6.5, {});
    if (this.audio) this.audio.playBoom(1.0);
  };

  P._stepOrbitalBeams = function () {
    const obs = this.orbitalBeams;
    if (!obs.length) return;
    const W = this.w, H = this.h, mat = this.mat, temp = this.temp;
    for (let k = obs.length - 1; k >= 0; k--) {
      const b = obs[k];
      b.life--;
      if (b.life <= 0) { obs.splice(k, 1); continue; }
      const r = b.r;
      const x0 = Math.max(1, b.x - r), x1 = Math.min(W - 2, b.x + r);
      const yMax = Math.min(H - 2, Math.floor(((b.maxLife - b.life) / 8) * H));
      for (let y = 1; y <= yMax; y++) {
        const row = y * W;
        for (let x = x0; x <= x1; x++) {
          const idx = row + x;
          const m = mat[idx];
          if (m === EL.WALL || m === EL.VOID) continue;
          if (m !== 0) {
            if (this.trait) this.trait[idx] = 0;
            const el = ELEMENTS[m];
            if (el && el.isExplosive) {
              this.explode(x, y, 9, 1800);
            } else if (m === EL.WATER || m === EL.SALT_WATER || m === EL.HEAVY_WATER) {
              this.setCell(x, y, EL.STEAM, 0, 260);
            } else if (Math.abs(x - b.x) < r) {
              mat[idx] = 0;
              this.phase[idx] = 0;
              temp[idx] = 2800;
              if (this.fx.length < 380 && Math.random() < 0.06) {
                this.fx.push({ x: x + rnd(2), y, vy: -0.8, life: 7, kind: 1 });
              }
            } else {
              temp[idx] = Math.min(3200, temp[idx] + 380);
            }
          }
        }
        // Superheat shaft edges
        if (x0 > 1 && mat[row + x0 - 1]) temp[row + x0 - 1] = Math.min(2800, temp[row + x0 - 1] + 220);
        if (x1 < W - 2 && mat[row + x1 + 1]) temp[row + x1 + 1] = Math.min(2800, temp[row + x1 + 1] + 220);
      }
      if (this.airBlast && (b.life % 10 === 0)) {
        const pulseY = Math.min(H - 12, Math.max(12, ((b.maxLife - b.life) * 4) % (H - 20)));
        this.airBlast(b.x, pulseY, 16, 4.2, {});
      }
    }
  };

  // Wrap fireWeapon for Bunker Buster & Cluster Bomb
  const oFireWeapon = P.fireWeapon;
  P.fireWeapon = function (kind, x0, y0, dx, dy) {
    if (kind === 'bunkerbuster' || kind === 'cluster') {
      this._v27Init();
      
      let len = Math.hypot(dx, dy);
      if (len < 0.5) { dx = 0; dy = 1; len = 1; }
      const ux = dx / len, uy = dy / len;
      if (kind === 'bunkerbuster') {
        const spd = 5.6;
        this.v27Projectiles.push({
          x: x0 + 0.5, y: y0 + 0.5, vx: ux * spd, vy: uy * spd,
          kind: 'bunkerbuster', energy: 999, life: 220, bounces: 0,
          px: x0 + 0.5, py: y0 + 0.5, penLeft: 32, drilling: false
        });
        if (this.audio) this.audio.playBoom(0.6);
        return;
      }
      if (kind === 'cluster') {
        const spd = 4.6;
        this.v27Projectiles.push({
          x: x0 + 0.5, y: y0 + 0.5, vx: ux * spd, vy: uy * spd - 1.2,
          kind: 'cluster', energy: 100, life: 160, bounces: 0,
          px: x0 + 0.5, py: y0 + 0.5, age: 0
        });
        if (this.audio) this.audio.playBoom(0.5);
        return;
      }
    }
    return oFireWeapon.call(this, kind, x0, y0, dx, dy);
  };

  // Step custom v2.7 projectiles BEFORE engine's stepBallistics so they don't get treated as normal bullets
  P._stepV27Projectiles = function () {
    if (!this.v27Projectiles || !this.v27Projectiles.length) return;
    const W = this.w, H = this.h, mat = this.mat, temp = this.temp;
    for (let k = this.v27Projectiles.length - 1; k >= 0; k--) {
      const p = this.v27Projectiles[k];
      if (p.kind !== 'bunkerbuster' && p.kind !== 'cluster' && p.kind !== 'submunition') continue;
      p.px = p.x; p.py = p.y;
      p.life--;
      if (p.life <= 0) { this.v27Projectiles.splice(k, 1); continue; }

      if (p.kind === 'bunkerbuster') {
        let alive = true;
        const steps = 4;
        for (let s = 0; s < steps && alive; s++) {
          p.x += p.vx / steps;
          p.y += p.vy / steps;
          const ix = p.x | 0, iy = p.y | 0;
          if (ix < 2 || ix >= W - 2 || iy < 2 || iy >= H - 2) {
            this.explode(Math.max(2, Math.min(W - 3, ix)), Math.max(2, Math.min(H - 3, iy)), 16, 2200);
            if (this.airBlast) this.airBlast(ix, iy, 22, 8.0, {});
            alive = false;
            break;
          }
          const idx = iy * W + ix;
          const m = mat[idx];
          if (m !== 0 && ELEMENTS[m].state !== STATE_GAS && m !== EL.FIRE) {
            if (m === EL.WALL || m === EL.VOID) {
              this.explode(ix, iy, 16, 2200);
              if (this.airBlast) this.airBlast(ix, iy, 22, 8.0, {});
              alive = false;
              break;
            }
            p.drilling = true;
            p.penLeft--;
            // Bore a crisp 3px molten tunnel straight through Concrete, Steel, Brick, Hardened!
            for (let dy = -1; dy <= 1; dy++) {
              for (let dx = -1; dx <= 1; dx++) {
                const bx = ix + dx, by = iy + dy;
                if (bx < 1 || bx >= W - 1 || by < 1 || by >= H - 1) continue;
                const bi = by * W + bx;
                if (mat[bi] === EL.WALL || mat[bi] === EL.VOID) continue;
                if (this.trait) this.trait[bi] = 0;
                if (dx === 0 || dy === 0) {
                  mat[bi] = 0; this.phase[bi] = 0; temp[bi] = 1800;
                } else if (mat[bi]) {
                  temp[bi] = Math.min(2400, temp[bi] + 600);
                }
              }
            }
            if (this.fx.length < 380) this.fx.push({ x: ix - p.vx * 0.3, y: iy - p.vy * 0.3, vy: -0.5, life: 7, kind: 1 });
            if (p.penLeft <= 0) {
              this.explode(ix, iy, 17, 2300);
              if (this.airBlast) this.airBlast(ix, iy, 24, 8.5, {});
              alive = false;
              break;
            }
          } else if (p.drilling) {
            // Exited into an underground cavern/room -> detonate inside the bunker!
            p.penLeft -= 2;
            if (p.penLeft <= 0) {
              this.explode(ix, iy, 17, 2300);
              if (this.airBlast) this.airBlast(ix, iy, 24, 8.5, {});
              alive = false;
              break;
            }
          }
        }
        if (!alive) this.v27Projectiles.splice(k, 1);
      } else if (p.kind === 'cluster') {
        p.age = (p.age || 0) + 1;
        p.vy += 0.14;
        p.x += p.vx;
        p.y += p.vy;
        const ix = p.x | 0, iy = p.y | 0;
        const hit = (ix < 2 || ix >= W - 2 || iy < 2 || iy >= H - 2) ||
          (mat[iy * W + ix] !== 0 && ELEMENTS[mat[iy * W + ix]].state !== STATE_GAS);
        if (hit || p.age >= 18 || p.vy > 0.8) {
          // Split midair into 11 sub-munitions!
          const cx = Math.max(3, Math.min(W - 4, ix)), cy = Math.max(3, Math.min(H - 4, iy));
          if (this.airBlast) this.airBlast(cx, cy, 10, 2.5, {});
          for (let s = 0; s < 11; s++) {
            const frac = (s / 10) * 2 - 1; // -1..+1
            this.v27Projectiles.push({
              x: cx, y: cy,
              vx: p.vx * 0.45 + frac * 3.1 + rnd(0.35),
              vy: Math.max(0.4, p.vy * 0.4) + 0.8 + Math.random() * 1.4,
              kind: 'submunition', energy: 50, life: 120, bounces: 0,
              px: cx, py: cy, fuse: 6 + ((Math.random() * 10) | 0)
            });
          }
          if (this.audio) this.audio.playBoom(0.7);
          this.v27Projectiles.splice(k, 1);
        }
      } else if (p.kind === 'submunition') {
        p.vy += 0.16;
        p.x += p.vx;
        p.y += p.vy;
        const ix = p.x | 0, iy = p.y | 0;
        const oob = ix < 2 || ix >= W - 2 || iy < 2 || iy >= H - 2;
        const hit = !oob && mat[iy * W + ix] !== 0 && ELEMENTS[mat[iy * W + ix]].state !== STATE_GAS;
        if (oob || hit) {
          const bx = Math.max(2, Math.min(W - 3, ix)), by = Math.max(2, Math.min(H - 3, iy));
          this.explode(bx, by, 7, 1550);
          if (this.airBlast) this.airBlast(bx, by, 12, 4.2, {});
          this.v27Projectiles.splice(k, 1);
        }
      }
    }
  };

  // ==================== PACK 6: LASER OPTICS (Mirror, Prism, Lens, Beam Splitter, Solar) ====================
  P._fireLaserOptics = function (sx, sy) {
    this._v27Init();
    const W = this.w, H = this.h, mat = this.mat, temp = this.temp;
    const queue = [{ x: sx, y: sy, dx: 1, dy: 0, color: 0, power: 1.0, depth: 0 }];
    let segCount = 0;

    while (queue.length > 0 && segCount < 16) {
      const ray = queue.shift();
      if (ray.depth > 6) continue;
      segCount++;

      let fx = ray.x + 0.5, fy = ray.y + 0.5;
      const startX = fx, startY = fy;
      let endX = fx, endY = fy;
      let lastOpticIdx = -1;

      for (let d = 1; d <= 120; d++) {
        fx += ray.dx;
        fy += ray.dy;
        const tx = fx | 0, ty = fy | 0;
        if (tx < 1 || tx >= W - 1 || ty < 1 || ty >= H - 1) { endX = fx; endY = fy; break; }
        const ti = ty * W + tx;
        const tid = mat[ti];

        if (tid === 0 || tid === EL.GLASS || tid === EL.STEAM || tid === EL.SMOKE) {
          endX = fx; endY = fy;
          if (tid === EL.GLASS) temp[ti] = Math.min(2200, temp[ti] + 12 * ray.power);
          continue;
        }
        if (ti === lastOpticIdx) { endX = fx; endY = fy; continue; }

        if (tid === EL.MIRROR) {
          endX = fx; endY = fy;
          const ndx = -ray.dy, ndy = -ray.dx;
          queue.push({ x: tx, y: ty, dx: ndx, dy: ndy, color: ray.color, power: ray.power, depth: ray.depth + 1 });
          break;
        }
        if (tid === EL.PRISM) {
          endX = fx; endY = fy;
          // Exit prism on far side and fan into 3 warm/violet colored beams (ZERO cyan/teal!)
          const ex = tx + Math.round(ray.dx * 2), ey = ty + Math.round(ray.dy * 2);
          const ang = Math.atan2(ray.dy, ray.dx);
          const fan = [
            { a: ang - 0.42, c: 0 }, // Warm crimson-red
            { a: ang,        c: 1 }, // Bright gold
            { a: ang + 0.42, c: 2 }, // Royal violet
          ];
          for (const f of fan) {
            queue.push({ x: ex, y: ey, dx: Math.cos(f.a), dy: Math.sin(f.a), color: f.c, power: ray.power * 0.85, depth: ray.depth + 1 });
          }
          break;
        }
        if (tid === EL.LENS) {
          endX = fx; endY = fy;
          // Focus & amplify into super-hot amber-white cutting ray!
          let ox = fx, oy = fy, skip = 0;
          while (skip < 10) {
            ox += ray.dx; oy += ray.dy;
            const nx = ox | 0, ny = oy | 0;
            if (nx < 1 || nx >= W - 1 || ny < 1 || ny >= H - 1) break;
            if (mat[ny * W + nx] !== EL.LENS) break;
            skip++;
          }
          queue.push({ x: ox | 0, y: oy | 0, dx: ray.dx, dy: ray.dy, color: 3, power: Math.min(3.8, ray.power * 2.8), depth: ray.depth + 1 });
          break;
        }
        if (tid === EL.BEAM_SPLITTER) {
          endX = fx; endY = fy;
          // 50/50 split: straight through + 90-degree reflection!
          let ox = fx, oy = fy, skip = 0;
          while (skip < 8) {
            ox += ray.dx; oy += ray.dy;
            const nx = ox | 0, ny = oy | 0;
            if (nx < 1 || nx >= W - 1 || ny < 1 || ny >= H - 1) break;
            if (mat[ny * W + nx] !== EL.BEAM_SPLITTER) break;
            skip++;
          }
          queue.push({ x: ox | 0, y: oy | 0, dx: ray.dx, dy: ray.dy, color: ray.color, power: ray.power * 0.75, depth: ray.depth + 1 });
          const rdx = -ray.dy, rdy = ray.dx;
          queue.push({ x: tx + Math.round(rdx * 2), y: ty + Math.round(rdy * 2), dx: rdx, dy: rdy, color: ray.color, power: ray.power * 0.75, depth: ray.depth + 1 });
          break;
        }
        if (tid === EL.SOLAR_PANEL) {
          endX = fx; endY = fy;
          if (this.solarHit[ti] === 0) this._solarActive.push(ti);
          this.solarHit[ti] = 16;
          // Energize adjacent solar panel pixels in the same panel too
          for (let oy = -2; oy <= 2; oy++) {
            for (let ox = -2; ox <= 2; ox++) {
              const nx = tx + ox, ny = ty + oy;
              if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
              const ni = ny * W + nx;
              if (mat[ni] === EL.SOLAR_PANEL) {
                if (this.solarHit[ni] === 0) this._solarActive.push(ni);
                this.solarHit[ni] = 16;
              }
            }
          }
          break;
        }

        // Hit an ordinary material -> heat / cut / melt!
        endX = fx; endY = fy;
        if (this.fx.length < 380) this.fx.push({ x: tx, y: ty, vy: -0.2, life: 3, kind: ray.power >= 2 ? 5 : 1 });
        if (tid === EL.WALL || tid === EL.INSULATOR || tid === EL.CRUCIBLE || tid === EL.LASER) break;

        const tel = ELEMENTS[tid];
        temp[ti] = Math.min(3800, temp[ti] + 220 * ray.power);
        if (tel.isExplosive) {
          this.explode(tx, ty, 8, 1600);
        } else if (tel.flammable > 0.3) {
          temp[ti] = Math.max(temp[ti], tel.burnTemp + 220);
          if (Math.random() < 0.28 * ray.power) this.setCell(tx, ty, EL.FIRE, 0, 1100);
        } else if (ray.power >= 2.2 && temp[ti] >= Math.min(tel.mp, 1600)) {
          // Focused Lens cutting ray melts/slices even Steel, Concrete, Brick & Hardened!
          if (this.trait) this.trait[ti] = 0;
          if (tel.state === STATE_SOLID && (tid === EL.CONCRETE || tid === EL.BRICK || tid === EL.STONE)) {
            if (Math.random() < 0.35) { mat[ti] = 0; this.phase[ti] = 0; }
            else this.setCell(tx, ty, EL.LAVA, 0, 1800);
          } else if (tel.meltTo) {
            const target = EL[tel.meltTo];
            mat[ti] = target; this.phase[ti] = target === EL.GLASS ? 1 : 0;
          } else if (tel.state === STATE_SOLID || tel.state === STATE_POWDER) {
            this.phase[ti] = 1;
          }
        } else if (this.phase[ti] === 0 && temp[ti] >= tel.mp) {
          if (tel.meltTo) {
            const target = EL[tel.meltTo];
            mat[ti] = target; this.phase[ti] = target === EL.GLASS ? 1 : 0;
          } else if (tel.state === STATE_SOLID || tel.state === STATE_POWDER) {
            this.phase[ti] = 1;
          }
        }
        break;
      }

      if (this.laserBeams.length < 180) {
        this.laserBeams.push({ x0: startX, y0: startY, x1: endX, y1: endY, color: ray.color, power: ray.power });
      }
    }
  };

  // Intercept stepMachine for EMP disabling, upgraded Laser Optics, Turbine, Solar Panel, and upgraded Sponge!
  const oStepMachine = P.stepMachine;
  P.stepMachine = function (x, y, i, id) {
    this._v27Init();
    // If EMP-disabled, machine is shorted out!
    if (this.empDisable[i] > 0) {
      this.charge[i] = 0;
      this.powered[i] = 0;
      if (id !== EL.SWITCH && id !== EL.REMOTE_C4) this.life[i] = 0;
      return;
    }

    const W = this.w, H = this.h;
    const S = getSets();

    if (id === EL.LASER) {
      // Upgraded Laser with full Optics support (Mirror, Prism, Lens, Beam Splitter, Solar Panel)
      if (this.charge[i] > 0) this.life[i] = 10;
      else if (this.life[i] > 0) this.life[i]--;
      if (this.life[i] > 0) {
        this.powered[i] = Math.max(this.powered[i], 10);
        this._fireLaserOptics(x, y);
      }
      return;
    }

    if (id === EL.TURBINE) {
      let spin = false;
      // Check fast wind from air.js
      if (this.airW && this._airAt) {
        this._airAt(x, y, this._airTmp);
        if (this._airTmp.vx * this._airTmp.vx + this._airTmp.vy * this._airTmp.vy > 0.14) spin = true;
      }
      // Check adjacent Steam or Water
      if (!spin) {
        for (let dy = -1; dy <= 1 && !spin; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= H) continue;
          const row = ny * W;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx;
            if (nx < 0 || nx >= W) continue;
            const nm = this.mat[row + nx];
            if (nm === EL.STEAM || S.WATER.has(nm)) { spin = true; break; }
          }
        }
      }
      if (spin) injectPower(this, x, y, i);
      return;
    }

    if (id === EL.SOLAR_PANEL) {
      let lit = this.solarHit[i] > 0;
      if (!lit && ((this.frame + x + y) & 3) === 0) {
        // Scan small radius 3 for Plasma / Fire / Lava
        for (let dy = -3; dy <= 3 && !lit; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= H) continue;
          const row = ny * W;
          for (let dx = -3; dx <= 3; dx++) {
            const nx = x + dx;
            if (nx < 0 || nx >= W) continue;
            if (S.LIGHT_SRC.has(this.mat[row + nx])) { lit = true; break; }
          }
        }
      }
      if (lit) injectPower(this, x, y, i);
      return;
    }

    return oStepMachine.call(this, x, y, i, id);
  };

  // ==================== CELL REACTIONS: Nuclear, Corium, Grey Goo, Repair Bots, Antimatter, Strange Matter, Alchemy, Wax & Wick ====================
  const oStepReactions = P.stepReactions;
  P.stepReactions = function (x, y, i, id, el, ph) {
    this._v27Init();
    const W = this.w, H = this.h, mat = this.mat, temp = this.temp;
    const S = getSets();
    const nb = [
      x > 0 ? i - 1 : -1,
      x < W - 1 ? i + 1 : -1,
      y > 0 ? i - W : -1,
      y < H - 1 ? i + W : -1,
    ];

    // ---- 1. URANIUM & PLUTONIUM spontaneous neutrons + meltdown into CORIUM ----
    if (id === EL.URANIUM || id === EL.PLUTONIUM) {
      const isPu = id === EL.PLUTONIUM;
      if (Math.random() < (isPu ? 0.0065 : 0.0018)) {
        this.spawnNeutron(x, y);
      }
      if (temp[i] > 1800 && !(this.trait && (this.trait[i] & 16))) {
        this.setCell(x, y, EL.CORIUM, 0, Math.max(2500, temp[i]));
        return true;
      }
    }

    // ---- 2. CORIUM meltdown slag ----
    if (id === EL.CORIUM) {
      temp[i] = Math.max(temp[i], 2450);
      if (Math.random() < 0.009) this.spawnNeutron(x, y);
      if (this.fx.length < 380 && Math.random() < 0.04) {
        this.fx.push({ x: x + rnd(1), y: y - 1, vy: -0.4, life: 6, kind: 1 });
      }
      // Boil touching Water violently into Steam, and slowly eat down through Concrete/Steel/Brick/Stone!
      const down = nb[3];
      if (down >= 0) {
        const dm = mat[down];
        if (S.WATER.has(dm)) {
          this.setCell(x, y + 1, EL.STEAM, 0, 260);
        } else if (S.CORIUM_EAT.has(dm) && Math.random() < 0.045) {
          temp[down] = Math.max(temp[down], 2200);
          mat[down] = 0; this.phase[down] = 0;
          if (this.trait) this.trait[down] = 0;
        }
      }
      for (let k = 0; k < 3; k++) {
        const j = nb[k];
        if (j < 0) continue;
        const jm = mat[j];
        if (S.WATER.has(jm)) {
          this.setCell(j % W, (j / W) | 0, EL.STEAM, 0, 240);
        } else if (S.CORIUM_EAT.has(jm) && Math.random() < 0.015) {
          temp[j] = Math.max(temp[j], 2000);
          mat[j] = 0; this.phase[j] = 0;
          if (this.trait) this.trait[j] = 0;
        }
      }
      return false;
    }

    // ---- 3. Water cooling of Uranium / Plutonium / Graphite -> rising Steam! ----
    if (S.WATER.has(id)) {
      for (let k = 0; k < 4; k++) {
        const j = nb[k];
        if (j < 0) continue;
        const jm = mat[j];
        if ((jm === EL.URANIUM || jm === EL.PLUTONIUM || jm === EL.GRAPHITE || jm === EL.CORIUM) && temp[j] > 95) {
          temp[i] += 28;
          temp[j] = Math.max(40, temp[j] - 20);
          if (temp[i] >= 100) {
            this.setCell(x, y, EL.STEAM, 0, 130);
            return true;
          }
        }
      }
    }

    // ---- 4. GREY GOO self-replicating nanobots ----
    if (id === EL.GREY_GOO) {
      if (temp[i] >= 1500) {
        this.setCell(x, y, EL.ASH, 0, 1500);
        return true;
      }
      if (temp[i] > -40 && this.empDisable[i] === 0 && Math.random() < 0.045) {
        const j = nb[(Math.random() * 4) | 0];
        if (j >= 0) {
          const jm = mat[j];
          if (jm !== 0 && !S.GOO_PROTECT.has(jm)) {
            const jel = ELEMENTS[jm];
            if (jel && (jel.state === STATE_SOLID || jel.state === STATE_POWDER)) {
              this.setCell(j % W, (j / W) | 0, EL.GREY_GOO, 0, Math.max(20, temp[j]));
              return false;
            }
          }
        }
      }
      return false;
    }

    // ---- 5. REPAIR BOTS ----
    if (id === EL.REPAIR_BOT) {
      if (this.empDisable[i] > 0) return false;
      if (this.life[i] === 0) this.life[i] = 6;
      // Count structural neighbors
      let bestMat = 0, bestCount = 0;
      const counts = {};
      for (let k = 0; k < 4; k++) {
        const j = nb[k];
        if (j < 0) continue;
        const jm = mat[j];
        if (S.REPAIR_MAT.has(jm)) {
          counts[jm] = (counts[jm] || 0) + 1;
          if (counts[jm] > bestCount) { bestCount = counts[jm]; bestMat = jm; }
        }
      }
      // If sitting inside a hole/notch (2+ matching structural neighbors), patch it!
      if (bestMat && bestCount >= 2 && Math.random() < 0.14) {
        if (this.life[i] <= 1) {
          this.setCell(x, y, bestMat, 0, 20);
          return true;
        }
        // Patch an adjacent empty gap that also touches bestMat, or move & leave bestMat behind
        const openNb = nb.filter(j => j >= 0 && mat[j] === 0);
        if (openNb.length > 0) {
          const dest = openNb[(Math.random() * openNb.length) | 0];
          const rem = this.life[i] - 1;
          this.setCell(x, y, bestMat, 0, 20);
          this.setCell(dest % W, (dest / W) | 0, EL.REPAIR_BOT, 0, 20);
          this.life[dest] = rem;
          return true;
        } else {
          this.setCell(x, y, bestMat, 0, 20);
          return true;
        }
      }
      // Crawl along structural edges looking for holes
      if (bestMat && Math.random() < 0.35) {
        const openNb = nb.filter(j => j >= 0 && mat[j] === 0);
        if (openNb.length > 0) {
          const dest = openNb[(Math.random() * openNb.length) | 0];
          this.swap(i, dest);
          return true;
        }
      }
      return false;
    }

    // ---- 6. ANTIMATTER (annihilates ANY non-empty pixel, even Steel/Hardened/Wall!) ----
    if (id === EL.ANTIMATTER) {
      for (let k = 0; k < 4; k++) {
        const j = nb[k];
        if (j < 0) continue;
        const jm = mat[j];
        if (jm !== 0 && jm !== EL.ANTIMATTER) {
          mat[i] = 0; this.phase[i] = 0;
          mat[j] = 0; this.phase[j] = 0;
          if (this.trait) { this.trait[i] = 0; this.trait[j] = 0; }
          this.explode(x, y, 13, 2400);
          if (this.airBlast) this.airBlast(x, y, 18, 7.0, {});
          return true;
        }
      }
      return false;
    }

    // ---- 7. STRANGE MATTER (slowly converts touching solids/liquids; halted <-60C) ----
    if (id === EL.STRANGE_MATTER) {
      if (temp[i] > -60 && Math.random() < 0.028) {
        const j = nb[(Math.random() * 4) | 0];
        if (j >= 0) {
          const jm = mat[j];
          if (jm !== 0 && !S.STRANGE_IMMUNE.has(jm)) {
            const jel = ELEMENTS[jm];
            if (jel && jel.state !== STATE_GAS && jm !== EL.FIRE && jm !== EL.PLASMA) {
              this.setCell(j % W, (j / W) | 0, EL.STRANGE_MATTER, 0, Math.max(20, temp[j]));
              return false;
            }
          }
        }
      }
      return false;
    }

    if (id === EL.SPONGE) {
      // Upgraded Sponge: absorbs Water, Acid, Oil, Bleach, Ammonia, Potions; squeezes out when heated >90C OR electrified!
      const nbs = [
        x > 0 ? i - 1 : -1,
        x < W - 1 ? i + 1 : -1,
        y > 0 ? i - W : -1,
        y < H - 1 ? i + W : -1,
      ];
      const squeeze = this.temp[i] > 90 || this.powered[i] > 0 || this.charge[i] > 0;
      if (squeeze && this.cloneMat[i] > 0) {
        const stored = this.pipeCargo[i] || EL.WATER;
        // Try releasing below first, then random open neighbor
        const order = [nbs[3], nbs[0], nbs[1], nbs[2]];
        for (const j of order) {
          if (j >= 0 && this.mat[j] === 0) {
            const outId = (this.temp[i] > 115 && S.WATER.has(stored)) ? EL.STEAM : stored;
            this.setCell(j % W, (j / W) | 0, outId, 0, Math.max(25, this.temp[i]));
            this.cloneMat[i]--;
            if (this.cloneMat[i] === 0) this.pipeCargo[i] = 0;
            break;
          }
        }
      } else if (!squeeze && this.cloneMat[i] < 18) {
        for (let k = 0; k < 4; k++) {
          const j = nbs[k];
          if (j < 0) continue;
          const jm = this.mat[j];
          if (jm !== 0 && S.SPONGE_LIQ.has(jm)) {
            this.pipeCargo[i] = jm;
            this.mat[j] = 0;
            this.phase[j] = 0;
            this.cloneMat[i]++;
            break;
          }
        }
      }
      return false;
    }


    // ---- 8. PHILOSOPHER'S STONE (transmutes Lead, Iron, Steel, Stone, Brick, Copper, Tin -> GOLD!) ----
    if (id === EL.PHILOSOPHER_STONE) {
      if (Math.random() < 0.04) {
        const j = nb[(Math.random() * 4) | 0];
        if (j >= 0 && S.ALCHEMY_SRC.has(mat[j])) {
          const tx = j % W, ty = (j / W) | 0;
          this.setCell(tx, ty, EL.GOLD, 0, Math.min(400, temp[j]));
          if (this.fx.length < 380) this.fx.push({ x: tx, y: ty, vy: -0.35, life: 7, kind: 3 });
        }
      }
      return false;
    }

    // ---- 9. WICK & WAX candle physics ----
    if (id === EL.WICK) {
      if (this.life[i] === 0) {
        // Check ignition from heat or adjacent fire/lava/plasma
        let ignite = temp[i] >= 170;
        if (!ignite) {
          for (let k = 0; k < 4; k++) {
            const j = nb[k];
            if (j >= 0 && (mat[j] === EL.FIRE || mat[j] === EL.LAVA || mat[j] === EL.PLASMA)) { ignite = true; break; }
          }
        }
        if (ignite) {
          let nearWax = false;
          for (let k = 0; k < 4; k++) if (nb[k] >= 0 && mat[nb[k]] === EL.WAX) { nearWax = true; break; }
          this.life[i] = nearWax ? 420 : 220;
        }
      } else {
        // Burning slowly!
        this.life[i]--;
        temp[i] = Math.max(temp[i], 320);
        // Spawn steady little candle flame above
        if (y > 1 && mat[i - W] === 0 && Math.random() < 0.35) {
          this.setCell(x, y - 1, EL.FIRE, 0, 620);
        }
        // Gently melt adjacent Wax & spread flame slowly to adjacent Wick
        for (let k = 0; k < 4; k++) {
          const j = nb[k];
          if (j < 0) continue;
          if (mat[j] === EL.WAX) {
            temp[j] = Math.min(82, temp[j] + 4);
            if (temp[j] >= 62 && this.phase[j] === 0) this.phase[j] = 1;
            if (Math.random() < 0.35) this.life[i] = Math.min(440, this.life[i] + 1); // Wax feeds the wick!
          } else if (mat[j] === EL.WICK && this.life[j] === 0 && Math.random() < 0.03) {
            temp[j] = 200;
          }
        }
        if (this.life[i] <= 1) {
          this.setCell(x, y, EL.ASH, 0, 200);
          return true;
        }
      }
      return false;
    }

    // Molten Wax slowly cools & re-solidifies into stalactites/puddles below 58C
    if (id === EL.WAX && ph === 1) {
      temp[i] = Math.max(20, temp[i] - 0.35);
      if (temp[i] < 58) {
        this.phase[i] = 0;
      }
      return false;
    }

    return oStepReactions.call(this, x, y, i, id, el, ph);
  };

  // ==================== MAIN STEP HOOK ====================
  const oStep = P.step;
  P.step = function () {
    this._v27Init();
    // Clear laser segments for fresh frame
    this.laserBeams.length = 0;

    // Step EMP disable timers & Solar Panel hit timers (sparse active lists -> O(active)!)
    for (let k = this._empActive.length - 1; k >= 0; k--) {
      const idx = this._empActive[k];
      if (this.empDisable[idx] > 0) {
        this.empDisable[idx]--;
        this.charge[idx] = 0;
        this.powered[idx] = 0;
      }
      if (this.empDisable[idx] === 0) this._empActive.splice(k, 1);
    }
    for (let k = this._solarActive.length - 1; k >= 0; k--) {
      const idx = this._solarActive[k];
      if (this.solarHit[idx] > 0) this.solarHit[idx]--;
      if (this.solarHit[idx] === 0) this._solarActive.splice(k, 1);
    }

    // Step v2.7 projectiles BEFORE engine ballistics
    this._stepV27Projectiles();

    // Run core engine + air + chem step
    oStep.call(this);

    // Step Neutrons, Orbital Beams, and EMP rings
    this._stepNeutrons();
    this._stepOrbitalBeams();
    for (let k = this.empRings.length - 1; k >= 0; k--) {
      const r = this.empRings[k];
      r.r += (r.max - r.r) * 0.24 + 1.2;
      r.life--;
      if (r.life <= 0 || r.r >= r.max + 2) this.empRings.splice(k, 1);
    }
  };

  // ==================== RENDER OVERLAYS (ZERO cyan/teal, ZERO full-screen flashes!) ====================
  const oRB = P.renderBallistics;
  P.renderBallistics = function (p32) {
    oRB.call(this, p32);
    if (!this._v27Ready) return;
    const W = this.w, H = this.h, mat = this.mat;
    const put = (x, y, c) => { x |= 0; y |= 0; if (x >= 0 && x < W && y >= 0 && y < H) p32[y * W + x] = c; };
    const blend = (x, y, r, g, b, a) => {
      x |= 0; y |= 0; if (x < 0 || y < 0 || x >= W || y >= H) return;
      const idx = y * W + x, c = p32[idx];
      const cr = c & 255, cg = (c >> 8) & 255, cb = (c >> 16) & 255;
      p32[idx] = pack((cr + (r - cr) * a) | 0, (cg + (g - cg) * a) | 0, (cb + (b - cb) * a) | 0);
    };

    // 1. Visual polish for energized Turbines, Solar Panels, filled Sponge, and EMP-shorted sparks
    if (!this.heatView) {
      // Darken filled Sponge cells subtly & steady warm-amber/indigo glow for active Turbines/Solar Panels
      for (let i = 0; i < this.n; i++) {
        const m = mat[i];
        if (m === EL.TURBINE && this.powered[i] > 0) {
          p32[i] = pack(242, 186, 72); // steady warm-amber glow
        } else if (m === EL.SOLAR_PANEL && this.powered[i] > 0) {
          p32[i] = pack(132, 108, 224); // steady royal-indigo glow (R > G, zero cyan!)
        } else if (m === EL.SPONGE && this.cloneMat[i] > 0) {
          const fill = Math.min(1, this.cloneMat[i] / 18);
          p32[i] = pack((196 - fill * 68) | 0, (168 - fill * 62) | 0, (72 - fill * 22) | 0);
        } else if (m === EL.ANTIMATTER && ((i + this.frame) & 7) === 0) {
          p32[i] = pack(238, 218, 255); // violet-white shimmer
        } else if (m === EL.CORIUM) {
          const g = 112 + (((i * 13 + this.frame) & 15) * 3);
          p32[i] = pack(250, Math.min(186, g), 38);
        }
      }
    }

    // 2. Render Neutrons (crisp warm gold-white 1-2px sparks)
    const cNeutronCore = pack(255, 246, 208);
    const cNeutronTail = pack(246, 198, 86);
    for (let k = 0; k < this.neutrons.length; k++) {
      const n = this.neutrons[k];
      put(n.x, n.y, cNeutronCore);
      put(n.x - n.vx * 0.45, n.y - n.vy * 0.45, cNeutronTail);
    }

    // 3. Render Laser Optics Beams (warm red, gold, royal violet, focused amber-white — ZERO cyan/teal!)
    const beamCols = [
      [244, 78, 56],   // 0: warm crimson-red
      [248, 202, 72],  // 1: bright gold
      [166, 98, 248],  // 2: royal violet
      [255, 238, 178], // 3: focused lens amber-white
    ];
    for (let k = 0; k < this.laserBeams.length; k++) {
      const b = this.laserBeams[k];
      const col = beamCols[b.color] || beamCols[0];
      const dx = b.x1 - b.x0, dy = b.y1 - b.y0;
      const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy)));
      const focused = b.power >= 2.0;
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const bx = b.x0 + dx * t, by = b.y0 + dy * t;
        blend(bx, by, col[0], col[1], col[2], 0.92);
        if (focused) {
          blend(bx, by - 1, 244, 154, 56, 0.45);
          blend(bx, by + 1, 244, 154, 56, 0.45);
        }
      }
    }

    // 4. Render EMP Rings (crisp expanding indigo-silver ring — NO cyan/teal, NO full-screen flash!)
    for (let k = 0; k < this.empRings.length; k++) {
      const r = this.empRings[k];
      const fade = Math.min(1, r.life / 10);
      const n = Math.ceil(r.r * 6.3);
      for (let s = 0; s < n; s++) {
        const a = (s / n) * Math.PI * 2;
        const px = r.x + Math.cos(a) * r.r;
        const py = r.y + Math.sin(a) * r.r;
        blend(px, py, 162, 138, 248, 0.85 * fade);
        blend(px - Math.cos(a), py - Math.sin(a), 220, 212, 244, 0.45 * fade);
      }
    }

    // 5. Render Orbital Laser Sky Beams (fierce molten gold-white core + crimson-orange aura — ZERO cyan/teal!)
    for (let k = 0; k < this.orbitalBeams.length; k++) {
      const b = this.orbitalBeams[k];
      const fade = Math.min(1, b.life / 14);
      const yMax = Math.min(H - 1, Math.floor(((b.maxLife - b.life) / 8) * H));
      const r = b.r;
      for (let y = 0; y <= yMax; y++) {
        for (let dx = -(r + 3); dx <= (r + 3); dx++) {
          const px = b.x + dx;
          if (px < 0 || px >= W) continue;
          const ad = Math.abs(dx);
          if (ad <= 1) {
            blend(px, y, 255, 246, 210, 0.95 * fade); // molten gold-white core
          } else if (ad <= r) {
            blend(px, y, 250, 174, 58, 0.78 * fade);  // fierce amber-gold inner
          } else {
            const a = (1 - (ad - r) / 4) * 0.48 * fade;
            blend(px, y, 234, 78, 38, a);             // crimson-orange outer aura
          }
        }
      }
    }

    // 6. Render Bunker Buster & Cluster Bomb / Sub-munition projectiles
    if (this.v27Projectiles) {
      for (let k = 0; k < this.v27Projectiles.length; k++) {
        const p = this.v27Projectiles[k];
        if (p.kind === 'bunkerbuster') {
          put(p.x, p.y, pack(255, 232, 168));
          put(p.x - p.vx * 0.25, p.y - p.vy * 0.25, pack(236, 128, 46));
          put(p.x + 1, p.y, pack(196, 188, 176));
          put(p.x - 1, p.y, pack(196, 188, 176));
        } else if (p.kind === 'cluster') {
          put(p.x, p.y, pack(244, 148, 56));
          put(p.x + 1, p.y, pack(212, 86, 48));
          put(p.x, p.y - 1, pack(212, 86, 48));
        } else if (p.kind === 'submunition') {
          put(p.x, p.y, pack(252, 206, 98));
          put(p.x, p.y - 1, pack(232, 92, 46));
        }
      }
    }
  };
})();
