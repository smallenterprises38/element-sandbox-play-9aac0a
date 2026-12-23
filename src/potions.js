
// ============================================================================
// v2.5 POTIONS (material infusion traits) + NEW TOYS
// ============================================================================
(function () {
  const P = SandboxEngine.prototype;
  const POTION_IDS = new Set(POTION_DEFS.map(d => EL[d[0]]));
  const NO_INFUSE = new Set([0, EL.WALL, EL.CRUCIBLE, EL.VOID].filter(v => v !== undefined));
  const FOOD = new Set([EL.WOOD, EL.ALGAE, EL.FLESH, EL.POPCORN, EL.PLANT, EL.KELP].filter(Boolean));
  const rnd = (a) => (Math.random() - 0.5) * a;
  const isLiquidish = (eng, j) => { const m = eng.mat[j]; if (!m) return false; const st = ELEMENTS[m].state; return st === STATE_LIQUID || eng.phase[j] === 1; };

  function applyBit(eng, j, bit) {
    let t = eng.trait[j] | bit;
    if (bit === TRAIT_HARDEN) t &= ~TRAIT_BRITTLE;
    if (bit === TRAIT_BRITTLE) t &= ~TRAIT_HARDEN;
    eng.trait[j] = t;
  }
  P.canInfuse = function (j) {
    const m = this.mat[j];
    if (NO_INFUSE.has(m) || POTION_IDS.has(m)) return false;
    const el = ELEMENTS[m];
    return !!el && el.state !== STATE_MACHINE && el.state !== STATE_GAS && m !== EL.FIRE;
  };
  // Infuse a cell and spread through connected cells of the same material (radius ~3)
  P.infuse = function (j, bit, radius = 3, cap = 40) {
    const W = this.w, m = this.mat[j];
    const sx = j % W, sy = (j / W) | 0;
    const q = [j]; const seen = new Set([j]); let n = 0;
    while (q.length && n < cap) {
      const k = q.shift(); applyBit(this, k, bit); n++;
      const kx = k % W, ky = (k / W) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = kx + dx, ny = ky + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= this.h) continue;
        if (Math.abs(nx - sx) + Math.abs(ny - sy) > radius) continue;
        const nj = ny * W + nx;
        if (!seen.has(nj) && this.mat[nj] === m) { seen.add(nj); q.push(nj); }
      }
    }
    return n;
  };

  // ---------- Molten alloy fusion keeps (ORs) traits ----------
  const oMix = P.tryMixPair;
  P.tryMixPair = function (i, j, aggressive) {
    const ti = this.trait[i], tj = this.trait[j];
    const ok = oMix.call(this, i, j, aggressive);
    if (ok) { const t = ti | tj; this.trait[i] = t; this.trait[j] = t; }
    return ok;
  };

  // ---------- Anti-Grav movement ----------
  function floatUp(eng, x, y, i) {
    const W = eng.w;
    if (y <= 0) return true;
    const tryTo = (j) => { const m = eng.mat[j]; if (m === 0 || ELEMENTS[m].state === STATE_GAS) { eng.swap(i, j); return true; } return false; };
    if (tryTo(i - W)) return true;
    const d = Math.random() < 0.5 ? -1 : 1;
    if (x + d >= 0 && x + d < W && tryTo(i - W + d)) return true;
    if (x - d >= 0 && x - d < W && tryTo(i - W - d)) return true;
    if (isLiquidish(eng, i) && x + d >= 0 && x + d < W && Math.random() < 0.5) tryTo(i + d);
    return true;
  }
  const oPow = P.stepPowder, oLiq = P.stepLiquid;
  P.stepPowder = function (x, y, i, id, el) { if (this.trait[i] & TRAIT_ANTIGRAV) return floatUp(this, x, y, i); return oPow.call(this, x, y, i, id, el); };
  P.stepLiquid = function (x, y, i, id, el, ph) { if (this.trait[i] & TRAIT_ANTIGRAV) return floatUp(this, x, y, i); return oLiq.call(this, x, y, i, id, el, ph); };

  // ---------- Explosions: Hardened shrugs off ~85% ----------
  const oExp = P.explode;
  P.explode = function (cx, cy, radius, tempBoost, spawnMat) {
    const W = this.w, saved = [];
    const x0 = Math.max(0, cx - radius), x1 = Math.min(W - 1, cx + radius), y0 = Math.max(0, cy - radius), y1 = Math.min(this.h - 1, cy + radius);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * W + x;
      if ((this.trait[i] & TRAIT_HARDEN) && this.mat[i] && Math.random() < 0.85) saved.push([i, this.mat[i], this.phase[i], this.temp[i], this.trait[i], this.colorVar[i]]);
    }
    this._noHP = true;
    const r = oExp.call(this, cx, cy, radius, tempBoost, spawnMat);
    this._noHP = false;
    for (const s of saved) { const i = s[0]; this.mat[i] = s[1]; this.phase[i] = s[2]; this.temp[i] = Math.min(this.temp[i], s[3] + 120); this.trait[i] = s[4]; this.colorVar[i] = s[5]; this.life[i] = 0; }
    this.hardenSaved = (this.hardenSaved || 0) + saved.length;
    return r;
  };

  // ---------- Triggers for new boom toys ----------
  P.triggerMine = function (x, y) {
    const W = this.w;
    const i = y * W + x;
    if (this.mat[i] !== EL.LANDMINE) return;
    this.setCell(x, y, 0);
    this.mineBlasts = (this.mineBlasts || 0) + 1;
    if (!this.flyingPixels) this.flyingPixels = [];
    for (let dy = -1; dy >= -7; dy--) for (let dx = -3; dx <= 3; dx++) {
      if (Math.random() < 0.6) this._ejectPixel(x + dx, y + dy, dx * 0.6 + rnd(1.5), -3 - Math.random() * 4);
    }
    this.explode(x, y, 6, 1300);
    if (this.dummies) for (const d of this.dummies) { const dd = Math.hypot(d.x - x, d.y - y); if (dd < 14) { d.vy = -6 - Math.random() * 3; d.vx += Math.sign(d.x - x || 1) * 2.5; } }
  };
  P.triggerCryo = function (cx, cy) {
    const W = this.w, H = this.h, R = 18, R2 = R * R;
    if (this.mat[cy * W + cx] !== EL.CRYO_BOMB) return;
    this.setCell(cx, cy, 0, 0, -80);
    this.cryoBlasts = (this.cryoBlasts || 0) + 1;
    if (this.audio && this.audio.playFizz) this.audio.playFizz();
    for (let y = Math.max(0, cy - R); y <= Math.min(H - 1, cy + R); y++) for (let x = Math.max(0, cx - R); x <= Math.min(W - 1, cx + R); x++) {
      if ((x - cx) * (x - cx) + (y - cy) * (y - cy) > R2) continue;
      const i = y * W + x, m = this.mat[i];
      this.temp[i] = Math.min(this.temp[i], -80);
      if (m === 0) continue;
      const tr = this.trait[i];
      if (m === EL.WATER || m === EL.SALT_WATER) { this.setCell(x, y, EL.ICE, 0, -80); this.trait[i] = tr; }
      else if (m === EL.LAVA || m === EL.MAGMA) { this.setCell(x, y, EL.STONE, 0, -80); this.trait[i] = tr; }
      else if (m === EL.FIRE || m === EL.GREEK_FIRE || m === EL.PLASMA || m === EL.NAPALM) { this.setCell(x, y, 0, 0, -80); }
      else if (m === EL.CRYO_BOMB) { this.temp[i] = -80; }
      else if (this.phase[i] === 1) { this.phase[i] = 0; this.temp[i] = -80; }
      if (this.fx.length < 380 && Math.random() < 0.03) this.fx.push({ x, y, vy: -0.1, life: 6, kind: 2 });
    }
  };
  P.detonateVolatile = function (x, y) {
    const i = y * this.w + x;
    this.trait[i] &= ~TRAIT_VOLATILE;
    this.volatileBlasts = (this.volatileBlasts || 0) + 1;
    for (let n = 0; n < 6 && this.fx.length < 380; n++) this.fx.push({ x: x + rnd(4), y: y + rnd(4), vy: -0.4, life: 8, kind: 1 });
    this.explode(x, y, 6, 1400);
  };

  // ---------- Ballistics: trait & toy reactions ----------
  const oHit = P._projHit;
  P._projHit = function (p, x, y, i, id) {
    const rail = p.kind === 'railgun';
    const tr = this.trait[i];
    const el = ELEMENTS[id];
    const liquid = el.state === STATE_LIQUID || this.phase[i] === 1;
    const sparks = (n) => { for (let k = 0; k < n && this.fx.length < 380; k++) this.fx.push({ x: x + rnd(3), y: y + rnd(3), vy: -0.2 - Math.random() * 0.4, life: 5 + (Math.random() * 4 | 0), kind: 3 }); };
    if (id === EL.LANDMINE) { this.triggerMine(x, y); return 'stop'; }
    if (id === EL.CRYO_BOMB) { this.triggerCryo(x, y); return 'stop'; }
    if (id === EL.SPIDER_WEB) { this.setCell(x, y, 0); p.energy -= 3; return p.energy > 0 ? 'slow' : 'stop'; }
    if (id === EL.OOBLECK && !rail) { this.oobleckDeflects = (this.oobleckDeflects || 0) + 1; this.ricochets = (this.ricochets || 0) + 1; sparks(2); return 'ricochet'; }
    if ((id === EL.MIRROR || id === EL.SPRING_PAD) && !rail) {
      this.ricochets = (this.ricochets || 0) + 1; sparks(3);
      if (id === EL.SPRING_PAD) { p.vy = -Math.abs(p.vy) - 2; }
      return 'ricochet';
    }
    if (tr & TRAIT_VOLATILE) { this.detonateVolatile(x, y); return 'stop'; }
    if ((tr & TRAIT_HARDEN) && !liquid && el.state !== STATE_MACHINE) {
      this.hardenDeflects = (this.hardenDeflects || 0) + 1;
      sparks(rail ? 6 : 4);
      if (this.audio && this.audio.playRicochet) this.audio.playRicochet();
      if (rail) { p.energy = Math.min(p.energy, 8) - 4; return p.energy > 0 ? 'slow' : 'stop'; }
      this.ricochets = (this.ricochets || 0) + 1;
      return 'ricochet';
    }
    if ((tr & TRAIT_BRITTLE) && !liquid) {
      const W = this.w, r = rail ? 4 : 3, ux = p.vx / (Math.hypot(p.vx, p.vy) || 1);
      for (let oy = -r; oy <= r; oy++) for (let ox = -r; ox <= r; ox++) {
        if (ox * ox + oy * oy > r * r) continue;
        const xx = x + ox, yy = y + oy;
        if (!this.inBounds(xx, yy)) continue;
        const j = yy * W + xx;
        if (this.mat[j] === id && (this.trait[j] & TRAIT_BRITTLE) && this._ejectPixel(xx, yy, ux * (1.5 + Math.random() * 2.5) + rnd(2.5), -0.5 - Math.random() * 2.5)) this.brittleShards = (this.brittleShards || 0) + 1;
      }
      if (this.audio && this.audio.playGlassShatter) this.audio.playGlassShatter();
      p.energy -= 3;
      return p.energy > 0 ? 'slow' : 'stop';
    }
    return oHit.call(this, p, x, y, i, id);
  };

  // ---------- Move/Mix stirring spreads infusions faster ----------
  const oMove = P.applyMoveMixBrush;
  P.applyMoveMixBrush = function (cx, cy, radius, vx, vy) {
    const r = oMove.call(this, cx, cy, radius, vx, vy);
    const W = this.w;
    for (let y = Math.max(1, cy - radius); y <= Math.min(this.h - 2, cy + radius); y++) for (let x = Math.max(1, cx - radius); x <= Math.min(W - 2, cx + radius); x++) {
      const i = y * W + x, t = this.trait[i];
      if (!t || !isLiquidish(this, i)) continue;
      for (const j of [i - 1, i + 1, i - W, i + W]) if (this.mat[j] === this.mat[i]) this.trait[j] |= t;
    }
    return r;
  };

  // ---------- Per-frame trait & toy pass ----------
  const oStep = P.step;
  P.step = function () {
    const W = this.w, H = this.h, N = this.n, tr = this.trait, mat = this.mat;
    // Pre-clamp heatproof temps so nothing melts/boils/burns this frame
    for (let i = 0; i < N; i++) if (tr[i] & TRAIT_HEATPROOF) clampHP(this, i);
    const r = oStep.call(this);
    const f = this.frame;
    const regenTick = (f % 40) === 0;
    const heal = regenTick ? [] : null;
    if (this.dummies && this.dummies.length) dummyPass(this);
    for (let y = 1; y < H - 1; y++) {
      const row = y * W;
      for (let x = 1; x < W - 1; x++) {
        const i = row + x, m = mat[i];
        if (m === 0) {
          if (heal) {
            let best = 0, cnt = 0, btr = 0;
            for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
              if (!dx && !dy) continue;
              const j = i + dy * W + dx;
              if ((tr[j] & TRAIT_REGEN) && mat[j] && this.phase[j] === 0) {
                if (best === 0) { best = mat[j]; btr = tr[j]; }
                if (mat[j] === best) cnt++;
              }
            }
            const rg = (j) => (tr[j] & TRAIT_REGEN) && mat[j] === best;
            if (cnt >= 4 || (cnt >= 3 && ((rg(i - W) && rg(i + W)) || (rg(i - 1) && rg(i + 1))))) heal.push(i, best, btr);
          }
          continue;
        }
        const t = tr[i];
        if (t) {
          if (t & TRAIT_HEATPROOF) clampHP(this, i);
          if ((t & TRAIT_VOLATILE) && (this.temp[i] > 160 || this.charge[i] > 0) && !(t & TRAIT_HEATPROOF)) { this.detonateVolatile(x, y); continue; }
          if (isLiquidish(this, i) && Math.random() < 0.3) {
            const j = [i - 1, i + 1, i - W, i + W][(Math.random() * 4) | 0];
            if (mat[j] === m) tr[j] |= t;
          }
        }
        const pb = ELEMENTS[m].potionBit;
        if (pb) {
          const o = (Math.random() * 4) | 0;
          const nb = [i + W, i - 1, i + 1, i - W];
          for (let k = 0; k < 4; k++) {
            const j = nb[(k + o) & 3];
            if (this.canInfuse(j)) {
              this.infuse(j, pb);
              this.potionMixes = (this.potionMixes || 0) + 1;
              this.setCell(x, y, 0);
              break;
            }
          }
          continue;
        }
        toyStep(this, x, y, i, m);
      }
    }
    if (heal) for (let k = 0; k < heal.length; k += 3) {
      const i = heal[k];
      if (mat[i] !== 0) continue;
      this.setCell(i % W, (i / W) | 0, heal[k + 1], 0, 20);
      tr[i] = heal[k + 2];
      this.regenHealed = (this.regenHealed || 0) + 1;
    }
    return r;
  };

  function clampHP(eng, i) {
    const el = ELEMENTS[eng.mat[i]];
    if (!el) return;
    let cap = Infinity;
    if (eng.phase[i] === 0) cap = Math.min(cap, el.mp - 15);
    if (el.state === STATE_LIQUID) cap = Math.min(cap, el.bp - 5);
    if (el.flammable > 0) cap = Math.min(cap, el.burnTemp - 15);
    if (eng.temp[i] > cap) eng.temp[i] = cap;
  }

  function toyStep(eng, x, y, i, m) {
    const W = eng.w;
    if (m === EL.GREEK_FIRE) {
      const t = eng.temp[i];
      if (t < 0) { eng.setCell(x, y, EL.ASH, 0, t); return; }
      for (const j of [i - 1, i + 1, i - W, i + W]) {
        const n = eng.mat[j];
        if (n === EL.SAND || n === EL.SOIL || n === EL.ASH || n === EL.RED_SAND) { eng.setCell(x, y, EL.SMOKE, 0, 300); return; }
      }
      if (t < 850) eng.temp[i] = 850 + Math.random() * 100;
      if (eng.mat[i - W] === 0 && Math.random() < 0.3) eng.setCell(x, y - 1, EL.FIRE, 0, 950);
      if (Math.random() < 0.0015) eng.setCell(x, y, EL.SMOKE, 0, 400);
      return;
    }
    if (m === EL.LANDMINE) {
      const a = i - W, am = eng.mat[a];
      if (eng.temp[i] > 250 || eng.charge[i] > 0) { eng.triggerMine(x, y); return; }
      if (am && am !== EL.LANDMINE && ELEMENTS[am].state !== STATE_GAS && ELEMENTS[am].state !== STATE_LIQUID && (eng.isMovable(a) || eng.updated[a] === eng.stamp)) eng.triggerMine(x, y);
      return;
    }
    if (m === EL.CRYO_BOMB) {
      if (eng.temp[i] > 150 || eng.charge[i] > 0) eng.triggerCryo(x, y);
      return;
    }
    if (m === EL.SPIDER_WEB) {
      for (const j of [i - 1, i + 1, i - W, i + W]) if (eng.mat[j] === EL.FIRE || eng.mat[j] === EL.GREEK_FIRE) { eng.setCell(x, y, EL.FIRE, 0, 700); return; }
      return;
    }
    if (m === EL.SLIME_MOLD) {
      if (eng.temp[i] > 70) { eng.setCell(x, y, EL.ASH, 0, eng.temp[i]); return; }
      if (Math.random() > 0.035) return;
      const dx = ((Math.random() * 3) | 0) - 1, dy = ((Math.random() * 3) | 0) - 1;
      const j = i + dy * W + dx, n = eng.mat[j];
      if (FOOD.has(n)) { eng.setCell(j % W, (j / W) | 0, EL.SLIME_MOLD, 0, 22); return; }
      if (n === 0 && Math.random() < 0.25) {
        let touch = 0, slime = 0;
        for (const k of [j - 1, j + 1, j - W, j + W]) { const q = eng.mat[k]; if (q === EL.SLIME_MOLD) slime++; else if (q && ELEMENTS[q].state === STATE_SOLID) touch++; }
        if (touch > 0 && slime <= 1) eng.setCell(j % W, (j / W) | 0, EL.SLIME_MOLD, 0, 22);
      }
      return;
    }
    if (m === EL.SPRING_PAD) {
      const a = i - W;
      if (eng.mat[a] && eng.mat[a] !== EL.SPRING_PAD && eng.isMovable(a) && ELEMENTS[eng.mat[a]].state !== STATE_GAS) {
        if (!eng.flyingPixels) eng.flyingPixels = [];
        if (eng._ejectPixel(x, y - 1, rnd(1.2), -5 - Math.random() * 2)) eng.springLaunches = (eng.springLaunches || 0) + 1;
      }
      return;
    }
    if (m === EL.QUICKSAND) {
      const a = i - W, am = eng.mat[a];
      if (am && am !== EL.QUICKSAND && ELEMENTS[am].density > 2 && (eng.isMovable(a) || ELEMENTS[am].state === STATE_SOLID && ELEMENTS[am].state !== STATE_MACHINE && Math.random() < 0.02) && Math.random() < 0.12) {
        if (ELEMENTS[am].state !== STATE_MACHINE && am !== EL.WALL && am !== EL.CRUCIBLE) eng.swap(i, a);
      }
    }
  }

  function dummyPass(eng) {
    const W = eng.w, H = eng.h;
    const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H) ? 0 : eng.mat[y * W + x];
    const keep = [];
    for (const d of eng.dummies) {
      const fx = d.x | 0, fy = d.y | 0;
      let swallowed = false;
      for (let ox = -1; ox <= 1; ox++) for (let oy = 0; oy <= 2; oy++) if (at(fx + ox, fy + oy) === EL.LANDMINE) { eng.triggerMine(fx + ox, fy + oy); }
      const under = at(fx, fy + 1) || at(fx, fy + 2);
      if (under === EL.SPRING_PAD) { d.vy = -7.5; d.vx *= 1.2; d.ground = false; }
      if (under === EL.QUICKSAND || at(fx, fy) === EL.QUICKSAND) {
        d.vx *= 0.3; d.sink = (d.sink || 0) + 0.2;
        if (d.sink > 14) swallowed = true;
      } else if (d.sink) d.sink = Math.max(0, d.sink - 0.05);
      for (let oy = -8; oy <= 0; oy += 2) if (at(fx, fy + oy) === EL.SPIDER_WEB) { d.vx *= 0.55; d.vy *= 0.55; break; }
      if (!swallowed) keep.push(d); else eng.dummiesSwallowed = (eng.dummiesSwallowed || 0) + 1;
    }
    eng.dummies = keep;
  }

  // ---------- Save / Load + Undo carry traits ----------
  const oSer = P.serialize, oDes = P.deserialize;
  P.serialize = function () {
    const d = oSer.call(this);
    const tr = this.trait, N = this.n, runs = [];
    let any = false;
    for (let i = 0; i < N;) { const v = tr[i]; let len = 1; while (i + len < N && tr[i + len] === v && len < 65535) len++; if (v) any = true; runs.push(v, len); i += len; }
    if (any) d.tr = runs;
    return d;
  };
  P.deserialize = function (data) {
    const ok = oDes.call(this, data);
    if (ok && data && Array.isArray(data.tr)) {
      const sw = data.w || this.w; let s = 0;
      for (let k = 0; k < data.tr.length; k += 2) { const v = data.tr[k], len = data.tr[k + 1]; for (let c = 0; c < len; c++, s++) { if (!v) continue; const sx = s % sw, sy = (s / sw) | 0; if (sx < this.w && sy < this.h) { const di = sy * this.w + sx; if (this.mat[di]) this.trait[di] = v; } } }
    }
    return ok;
  };
  const oPush = P.pushUndo, oUndo = P.undo;
  P.pushUndo = function () { oPush.call(this); const st = this.undoStack; if (st && st.length) st[st.length - 1].trait = this.trait.slice(); };
  P.undo = function () {
    const st = this.undoStack; const top = st && st.length ? st[st.length - 1] : null;
    const ok = oUndo.call(this);
    if (ok) { if (top && top.trait) this.trait.set(top.trait); else this.trait.fill(0); }
    return ok;
  };
})();
