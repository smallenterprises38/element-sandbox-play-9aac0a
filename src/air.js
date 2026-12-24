// ============================================================================
// v2.6 AIR PRESSURE / SHOCKWAVE / WIND SIMULATION + NEW CHEMISTRY
// Coarse grid (AIR_SCALE px per cell): fast enough for 60fps on iPhone.
// ============================================================================
(function () {
  const P = SandboxEngine.prototype;
  const AS = 4;
  const rnd = (a) => (Math.random() * 2 - 1) * a;

  // ---------- element sets ----------
  const BLOCK = new Set();   // solids that block & reflect airflow
  const WEAK = new Set();    // weak / brittle solids blown out by strong shockwaves
  const LIGHT_POWDER = new Set();
  const DUST = new Set();
  const rebuildSets = () => {
    BLOCK.clear(); WEAK.clear(); LIGHT_POWDER.clear(); DUST.clear();
    for (const el of ELEMENTS) {
      if (!el || !el.key) continue;
      if ((el.state === STATE_SOLID || el.state === STATE_MACHINE) && el.id !== EL.DUMMY && el.id !== EL.SPIDER_WEB) BLOCK.add(el.id);
    }
    for (const k of ['RUST', 'CHALK', 'CHARCOAL', 'SNOW', 'SPIDER_WEB', 'ASH']) if (EL[k] !== undefined) WEAK.add(EL[k]);
    for (const k of ['SNOW', 'ASH', 'SAWDUST', 'FLOUR', 'COAL_DUST', 'IRON_FILINGS', 'GLASS_POWDER']) if (EL[k] !== undefined) LIGHT_POWDER.add(EL[k]);
    for (const k of ['FLOUR', 'SAWDUST', 'COAL_DUST']) if (EL[k] !== undefined) DUST.add(EL[k]);
  };
  rebuildSets();

  // ---------- field allocation ----------
  P._airInit = function () {
    if (this.airW && this._airSrcW === this.w && this._airSrcH === this.h) return;
    rebuildSets();
    this._airSrcW = this.w; this._airSrcH = this.h;
    this.airW = Math.ceil(this.w / AS); this.airH = Math.ceil(this.h / AS);
    const n = this.airW * this.airH;
    this.avx = new Float32Array(n); this.avy = new Float32Array(n);
    this.ap = new Float32Array(n); this.adiv = new Float32Array(n);
    this.aTmp = new Float32Array(n); this.aTmp2 = new Float32Array(n);
    this.asolid = new Uint8Array(n); this.ascount = new Uint8Array(n);
    this.apvx = new Float32Array(n); this.apvy = new Float32Array(n);
    this.tornadoes = []; this.airRings = []; this.airParts = []; this.fans = [];
    this.airActive = false; this.airPeak = 0;
    this._airFrame = 0;
  };
  P._airReset = function () { if (this.avx) { this.avx.fill(0); this.avy.fill(0); this.ap.fill(0); this.tornadoes = []; this.airRings = []; this.airParts = []; this.airActive = false; } };
  const oClear = P.clear;
  P.clear = function () { oClear.call(this); this._airReset(); };

  P._aci = function (x, y) {
    let cx = (x / AS) | 0, cy = (y / AS) | 0;
    if (cx < 0) cx = 0; else if (cx >= this.airW) cx = this.airW - 1;
    if (cy < 0) cy = 0; else if (cy >= this.airH) cy = this.airH - 1;
    return cy * this.airW + cx;
  };

  // Bilinear sample of the velocity field at pixel coords
  P._airAt = function (x, y, out) {
    const AW = this.airW, AH = this.airH;
    let fx = x / AS - 0.5, fy = y / AS - 0.5;
    if (fx < 0) fx = 0; if (fy < 0) fy = 0;
    if (fx > AW - 1) fx = AW - 1; if (fy > AH - 1) fy = AH - 1;
    const x0 = fx | 0, y0 = fy | 0, x1 = Math.min(AW - 1, x0 + 1), y1 = Math.min(AH - 1, y0 + 1);
    const tx = fx - x0, ty = fy - y0;
    const i00 = y0 * AW + x0, i10 = y0 * AW + x1, i01 = y1 * AW + x0, i11 = y1 * AW + x1;
    const vx = this.avx, vy = this.avy;
    out[0] = (vx[i00] * (1 - tx) + vx[i10] * tx) * (1 - ty) + (vx[i01] * (1 - tx) + vx[i11] * tx) * ty;
    out[1] = (vy[i00] * (1 - tx) + vy[i10] * tx) * (1 - ty) + (vy[i01] * (1 - tx) + vy[i11] * tx) * ty;
    return out;
  };

  P._airBuildSolid = function () {
    const W = this.w, H = this.h, AW = this.airW, AH = this.airH, mat = this.mat, sc = this.ascount, so = this.asolid, ph = this.phase;
    sc.fill(0);
    for (let y = 0; y < H; y++) {
      const row = y * W, arow = ((y / AS) | 0) * AW;
      for (let x = 0; x < W; x++) {
        const m = mat[row + x];
        if (m && ph[row + x] === 0 && BLOCK.has(m)) sc[arow + ((x / AS) | 0)]++;
      }
    }
    for (let c = 0; c < AW * AH; c++) so[c] = sc[c] >= 7 ? 1 : 0;
  };

  // Semi-Lagrangian advection of a coarse scalar field (solids -> 0)
  const advect = (src, dst, vx, vy, so, AW, AH, decay) => {
    for (let y = 0; y < AH; y++) for (let x = 0; x < AW; x++) {
      const i = y * AW + x;
      if (so[i]) { dst[i] = 0; continue; }
      let px = x - vx[i] / AS, py = y - vy[i] / AS;
      if (px < 0) px = 0; if (py < 0) py = 0; if (px > AW - 1) px = AW - 1; if (py > AH - 1) py = AH - 1;
      const x0 = px | 0, y0 = py | 0, x1 = Math.min(AW - 1, x0 + 1), y1 = Math.min(AH - 1, y0 + 1);
      const tx = px - x0, ty = py - y0;
      const a = so[y0 * AW + x0] ? src[i] : src[y0 * AW + x0], b = so[y0 * AW + x1] ? src[i] : src[y0 * AW + x1];
      const c = so[y1 * AW + x0] ? src[i] : src[y1 * AW + x0], d = so[y1 * AW + x1] ? src[i] : src[y1 * AW + x1];
      dst[i] = ((a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty) * decay;
    }
  };

  P.stepAir = function () {
    this._airInit();
    const AW = this.airW, AH = this.airH, N = AW * AH;
    const vx = this.avx, vy = this.avy, p = this.ap, so = this.asolid;
    this._airBuildSolid();
    this.fans = [];
    // ---- sources: powered fans & vacuums ----
    const W = this.w, H = this.h, mat = this.mat;
    let anySource = false;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, m = mat[i];
      if (m !== EL.FAN && m !== EL.VACUUM) continue;
      const on = this.life[i] > 0;
      if (m === EL.FAN) {
        const d = this._fanDir(x, y);
        this.fans.push([x, y, d[0], d[1], on]);
        if (!on) continue;
        anySource = true;
        // push air outward from the open face, up to ~64px, in a widening jet
        for (let k = 1; k <= 16; k++) {
          const tx = x + d[0] * k, ty = y + d[1] * k;
          if (tx < 0 || ty < 0 || tx >= W || ty >= H) break;
          const c = this._aci(tx, ty);
          if (so[c]) break;
          const f = 1.05 * (1 - k / 20);
          vx[c] += d[0] * f; vy[c] += d[1] * f;
          // spread sideways
          for (const s of [-1, 1]) {
            const sx = tx + (d[0] ? 0 : s * (1 + (k >> 2))), sy = ty + (d[1] ? 0 : s * (1 + (k >> 2)));
            if (sx < 0 || sy < 0 || sx >= W || sy >= H) continue;
            const c2 = this._aci(sx, sy); if (so[c2]) continue;
            vx[c2] += d[0] * f * 0.45; vy[c2] += d[1] * f * 0.45;
          }
        }
      } else {
        this.fans.push([x, y, 0, 0, on, 1]);
        if (!on) continue;
        anySource = true;
        const R = 44;
        for (let ty = Math.max(0, y - R); ty <= Math.min(H - 1, y + R); ty += 2) for (let tx = Math.max(0, x - R); tx <= Math.min(W - 1, x + R); tx += 2) {
          const dx = x - tx, dy = y - ty, dd = Math.hypot(dx, dy);
          if (dd > R || dd < 1) continue;
          const c = this._aci(tx, ty); if (so[c]) continue;
          const f = 0.42 * (1 - dd / R) + 0.04;
          vx[c] += dx / dd * f; vy[c] += dy / dd * f;
        }
      }
    }
    // ---- tornadoes ----
    const tor = this.tornadoes;
    for (let k = tor.length - 1; k >= 0; k--) {
      const t = tor[k];
      t.age++;
      t.x += t.vx;
      if (t.x < 6) { t.x = 6; t.vx = Math.abs(t.vx); } if (t.x > W - 7) { t.x = W - 7; t.vx = -Math.abs(t.vx); }
      // wander vertically a little but stay near lower half
      const fade = t.age > t.life - 60 ? Math.max(0, (t.life - t.age) / 60) : Math.min(1, t.age / 20);
      t.fade = fade;
      if (t.age >= t.life) { tor.splice(k, 1); continue; }
      anySource = true;
      const R = 34, top = Math.max(0, t.y - 110);
      for (let ty = top; ty <= Math.min(H - 1, t.y + 6); ty += 2) for (let tx = Math.max(0, t.x - R * 1.6); tx <= Math.min(W - 1, t.x + R * 1.6); tx += 2) {
        const dx = tx - t.x, dy = ty - t.y;
        const width = R * (0.45 + 0.55 * Math.min(1, (t.y - ty) / 90 + 0.2));
        const dd = Math.abs(dx);
        if (dd > width * 1.5) continue;
        const c = this._aci(tx, ty); if (so[c]) continue;
        const fall = Math.max(0, 1 - dd / (width * 1.5)) * fade;
        // tangential swirl + inward pull + strong updraft in the core
        const sgn = dx >= 0 ? 1 : -1;
        vx[c] += (-sgn * t.spin * 2.2 - dx * 0.05) * fall * 0.5;
        vy[c] += (-2.4 * (1 - Math.min(1, dd / width)) - 0.3) * fall * 0.5 + rnd(0.3) * fall;
        vx[c] += t.vx * 0.3 * fall;
      }
    }
    // ---- check activity ----
    let peak = 0;
    for (let i = 0; i < N; i++) { const s = Math.abs(vx[i]) + Math.abs(vy[i]); if (s > peak) peak = s; const q = Math.abs(p[i]); if (q > peak) peak = q; }
    this.airPeak = peak;
    if (!anySource && peak < 0.02 && !tor.length) { this.airActive = false; if (this.airRings.length) this._stepRings(); if (this.airParts.length) this._stepAirParts(); return; }
    this.airActive = true;

    // ---- advect velocity ----
    const tmp = this.aTmp, tmp2 = this.aTmp2;
    advect(vx, tmp, vx, vy, so, AW, AH, 1);
    advect(vy, tmp2, vx, vy, so, AW, AH, 1);
    vx.set(tmp); vy.set(tmp2);

    // ---- diffuse + damp ----
    for (let pass = 0; pass < 2; pass++) {
      tmp.set(vx); tmp2.set(vy);
      for (let y = 0; y < AH; y++) for (let x = 0; x < AW; x++) {
        const i = y * AW + x;
        if (so[i]) { vx[i] = 0; vy[i] = 0; continue; }
        let sx = tmp[i] * 4, sy = tmp2[i] * 4, wsum = 4;
        if (x > 0 && !so[i - 1]) { sx += tmp[i - 1]; sy += tmp2[i - 1]; wsum++; }
        if (x < AW - 1 && !so[i + 1]) { sx += tmp[i + 1]; sy += tmp2[i + 1]; wsum++; }
        if (y > 0 && !so[i - AW]) { sx += tmp[i - AW]; sy += tmp2[i - AW]; wsum++; }
        if (y < AH - 1 && !so[i + AW]) { sx += tmp[i + AW]; sy += tmp2[i + AW]; wsum++; }
        vx[i] = sx / wsum; vy[i] = sy / wsum;
      }
    }

    // ---- pressure projection (walls = zero normal velocity) ----
    const div = this.adiv;
    for (let y = 0; y < AH; y++) for (let x = 0; x < AW; x++) {
      const i = y * AW + x;
      if (so[i]) { div[i] = 0; p[i] *= 0.5; continue; }
      const vxl = x > 0 ? (so[i - 1] ? 0 : vx[i - 1]) : 0;
      const vxr = x < AW - 1 ? (so[i + 1] ? 0 : vx[i + 1]) : 0;
      const vyu = y > 0 ? (so[i - AW] ? 0 : vy[i - AW]) : 0;
      const vyd = y < AH - 1 ? (so[i + AW] ? 0 : vy[i + AW]) : 0;
      div[i] = -0.5 * ((vxr - vxl) + (vyd - vyu));
      p[i] *= 0.7;
    }
    for (let it = 0; it < 10; it++) {
      for (let y = 0; y < AH; y++) for (let x = 0; x < AW; x++) {
        const i = y * AW + x;
        if (so[i]) continue;
        let sum = 0, cnt = 0;
        if (x > 0 && !so[i - 1]) { sum += p[i - 1]; cnt++; }
        if (x < AW - 1 && !so[i + 1]) { sum += p[i + 1]; cnt++; }
        if (y > 0 && !so[i - AW]) { sum += p[i - AW]; cnt++; }
        if (y < AH - 1 && !so[i + AW]) { sum += p[i + AW]; cnt++; }
        // open outer boundary: pressure escapes (p = 0 outside)
        if (x === 0 || y === 0 || x === AW - 1 || y === AH - 1) cnt++;
        p[i] = cnt ? (sum + div[i]) / cnt : 0;
      }
    }
    for (let y = 0; y < AH; y++) for (let x = 0; x < AW; x++) {
      const i = y * AW + x;
      if (so[i]) { vx[i] = 0; vy[i] = 0; continue; }
      const pl = x > 0 ? (so[i - 1] ? p[i] : p[i - 1]) : 0;
      const pr = x < AW - 1 ? (so[i + 1] ? p[i] : p[i + 1]) : 0;
      const pu = y > 0 ? (so[i - AW] ? p[i] : p[i - AW]) : 0;
      const pd = y < AH - 1 ? (so[i + AW] ? p[i] : p[i + AW]) : 0;
      vx[i] = (vx[i] - 0.5 * (pr - pl)) * 0.975;
      vy[i] = (vy[i] - 0.5 * (pd - pu)) * 0.975;
      if (vx[i] > 14) vx[i] = 14; else if (vx[i] < -14) vx[i] = -14;
      if (vy[i] > 14) vy[i] = 14; else if (vy[i] < -14) vy[i] = -14;
      if (Math.abs(vx[i]) < 0.01) vx[i] = 0;
      if (Math.abs(vy[i]) < 0.01) vy[i] = 0;
    }
    this._stepRings();
    this._stepAirParts();
  };

  P._stepRings = function () {
    const rs = this.airRings;
    for (let k = rs.length - 1; k >= 0; k--) { const r = rs[k]; r.r += r.sp; r.sp *= 0.96; if (--r.life <= 0 || r.r > r.max) rs.splice(k, 1); }
  };

  // ---------- explosion / shockwave injection ----------
  P.airBlast = function (cx, cy, radius, power, opts) {
    this._airInit();
    opts = opts || {};
    const AW = this.airW, AH = this.airH;
    if (!this.asolid) return;
    this._airBuildSolid();
    const so = this.asolid, vx = this.avx, vy = this.avy, p = this.ap;
    const reach = radius * (opts.far ? 3.2 : 2.6);
    const ccx = (cx / AS) | 0, ccy = (cy / AS) | 0;
    const rc = Math.ceil(reach / AS);
    const seen = new Uint8Array(AW * AH);
    // BFS through open coarse cells so walls contain the blast (pressure goes around corners only through openings)
    const q = [ccy * AW + ccx]; seen[q[0]] = 1;
    const dist = new Float32Array(AW * AH);
    let head = 0;
    while (head < q.length) {
      const c = q[head++];
      const x = c % AW, y = (c / AW) | 0;
      for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + ox, ny = y + oy;
        if (nx < 0 || ny < 0 || nx >= AW || ny >= AH) continue;
        const j = ny * AW + nx;
        if (seen[j] || so[j]) continue;
        seen[j] = 1; dist[j] = dist[c] + 1; q.push(j);
      }
    }
    for (const c of q) {
      const x = c % AW, y = (c / AW) | 0;
      const dpx = Math.hypot(x * AS + AS / 2 - cx, y * AS + AS / 2 - cy);
      const pathPx = dist[c] * AS;
      if (pathPx > reach) continue;
      const fall = Math.pow(1 - pathPx / reach, 1.3);
      // direction: away from centre (use path direction blend)
      let dx = x * AS + AS / 2 - cx, dy = y * AS + AS / 2 - cy;
      const l = Math.hypot(dx, dy) || 1;
      dx /= l; dy /= l;
      if (so[c]) continue;
      const f = power * fall;
      vx[c] += dx * f; vy[c] += dy * f;
      p[c] += f * 0.8;
      void dpx;
    }
    // centre cell itself (may be solid after explosion turns things to fire — still fine)
    this.airActive = true;
    if (this.airRings.length < 24) this.airRings.push({ x: cx, y: cy, r: Math.max(2, radius * 0.4), max: reach, sp: Math.max(2.2, radius * 0.28), life: Math.round(10 + radius * 0.5), cold: !!opts.cold });
    this._shockDamage(cx, cy, radius, power, opts);
  };

  // Direct shockwave damage: glass shatter, weak walls, loose material launch, fire blow-out, dummy knockback
  P._shockDamage = function (cx, cy, radius, power, opts) {
    const W = this.w, H = this.h, mat = this.mat;
    if (!this.flyingPixels) this.flyingPixels = [];
    const reach = radius * 2.4;
    const strong = power >= 3;
    let shattered = 0;
    for (let y = Math.max(1, Math.floor(cy - reach)); y <= Math.min(H - 2, Math.ceil(cy + reach)); y++) {
      for (let x = Math.max(1, Math.floor(cx - reach)); x <= Math.min(W - 2, Math.ceil(cx + reach)); x++) {
        const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy);
        if (d > reach) continue;
        const i = y * W + x, m = mat[i];
        if (!m) continue;
        // wall shadow: if a solid wall sits between the blast and this cell, the wave is mostly blocked
        const l = d || 1;
        const f = power * (1 - d / reach);
        if (f < 0.35) continue;
        const tr = this.trait[i];
        const hard = tr & TRAIT_HARDEN;
        const brittle = tr & TRAIT_BRITTLE;
        const el = ELEMENTS[m];
        if (this._shockOccluded(cx, cy, x, y)) continue;
        if (m === EL.GLASS && !hard && f > 1.1) {
          if (Math.random() < Math.min(0.95, f * 0.28)) { this._ejectPixel(x, y, dx / l * f * 0.9 + rnd(0.6), dy / l * f * 0.9 - 0.8 + rnd(0.6)); shattered++; }
          continue;
        }
        if ((brittle || WEAK.has(m)) && !hard && f > 1.4 && el.state !== STATE_GAS) {
          if (Math.random() < Math.min(0.85, f * 0.2)) { this._ejectPixel(x, y, dx / l * f * 0.8 + rnd(0.5), dy / l * f * 0.8 - 1 + rnd(0.5)); shattered++; }
          continue;
        }
        if (m === EL.GLASS && brittle && f > 0.8) { this._ejectPixel(x, y, dx / l * f + rnd(0.5), dy / l * f - 0.5); shattered++; continue; }
        if (el.state === STATE_SOLID && !hard && brittle && f > 1.2 && Math.random() < 0.4) { this._ejectPixel(x, y, dx / l * f * 0.7, dy / l * f * 0.7 - 0.6); shattered++; continue; }
        if (opts && opts.cold) continue;
        // blow out fires
        if ((m === EL.FIRE || m === EL.PLASMA) && f > 1.6 && Math.random() < 0.55) { this.setCell(x, y, Math.random() < 0.5 ? EL.SMOKE : 0, 0, 150); continue; }
        // launch loose material (surface cells with open air beside them)
        if ((el.state === STATE_POWDER || el.state === STATE_LIQUID || el.state === STATE_GAS || this.phase[i] === 1) && f > 2.2 && this.flyingPixels.length < 2400) {
          let open = false;
          for (const [ox, oy] of [[1, 0], [-1, 0], [0, -1], [0, 1]]) { const nx = x + ox, ny = y + oy; if (nx >= 0 && ny >= 0 && nx < W && ny < H && mat[ny * W + nx] === 0) { open = true; break; } }
          const light = el.state === STATE_GAS || LIGHT_POWDER.has(m);
          if (open && Math.random() < Math.min(0.6, f * (light ? 0.16 : 0.07))) {
            this._ejectPixel(x, y, dx / l * f * 0.75 + rnd(0.6), dy / l * f * 0.75 - f * 0.25 + rnd(0.5));
          }
        }
      }
    }
    this.shockShattered = (this.shockShattered || 0) + shattered;
    if (strong && this.pushDummies) this.pushDummies(cx, cy, reach * 1.1, Math.min(9, power * 1.15));
  };

  P._shockOccluded = function (cx, cy, x, y) {
    const W = this.w, mat = this.mat, ph = this.phase;
    const dx = x - cx, dy = y - cy, n = Math.ceil(Math.hypot(dx, dy));
    if (n < 3) return false;
    let blocked = 0;
    for (let s = 2; s < n - 1; s++) {
      const sx = Math.round(cx + dx * s / n), sy = Math.round(cy + dy * s / n);
      const j = sy * W + sx, m = mat[j];
      if (m && ph[j] === 0 && BLOCK.has(m) && m !== EL.GLASS) { blocked++; if (blocked >= 2) return true; }
    }
    return false;
  };

  // Hook every explosion (TNT, C4, Nuke, RPG, Landmine, Cryo, Gunpowder, Sodium+Water, Nitro, volatile potions, meteor...)
  const oExplode = P.explode;
  P.explode = function (cx, cy, radius, tempBoost = 1400, spawnMat = 0) {
    const cold = tempBoost <= 0;
    oExplode.call(this, cx, cy, radius, tempBoost, spawnMat);
    this.airBlast(cx, cy, radius, Math.min(11, 2.2 + radius * 0.34), { cold });
  };
  const oCryo = P.triggerCryo;
  if (oCryo) P.triggerCryo = function (cx, cy) { const had = this.mat[cy * this.w + cx] === EL.CRYO_BOMB; oCryo.call(this, cx, cy); if (had) this.airBlast(cx, cy, 12, 3.4, { cold: true }); };

  // ---------- Fan direction: blow away from a solid backing, else right ----------
  P._fanDir = function (x, y) {
    const W = this.w, H = this.h;
    const solidNear = (ox, oy) => {
      for (let k = 1; k <= 2; k++) {
        const nx = x + ox * k, ny = y + oy * k;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) return true;
        const m = this.mat[ny * W + nx];
        if (m && m !== EL.FAN && m !== EL.VACUUM && this.phase[ny * W + nx] === 0 && BLOCK.has(m)) return true;
      }
      return false;
    };
    const L = solidNear(-1, 0), R = solidNear(1, 0), U = solidNear(0, -1), D = solidNear(0, 1);
    if (L && !R) return [1, 0];
    if (R && !L) return [-1, 0];
    if (D && !U) return [0, -1];
    if (U && !D) return [0, 1];
    return [1, 0];
  };

  // Machines: replace the old push-right Fan with a real wind jet; Vacuum handled by the field.
  const oMachine = P.stepMachine;
  P.stepMachine = function (x, y, i, id) {
    if (id === EL.FAN || id === EL.VACUUM) {
      if (this.charge[i] > 0 || this.powered[i] > 0) this.life[i] = 18;
      else if (this.life[i] > 0) this.life[i]--;
      if (id === EL.FAN && this.life[i] > 0) {
        // keep the classic close-range push so powders right at the fan mouth still move, along the smart direction
        const W = this.w, d = this._fanDir(x, y);
        for (let k = 1; k <= 6; k++) {
          const tx = x + d[0] * k, ty = y + d[1] * k;
          if (tx < 1 || ty < 1 || tx >= this.w - 1 || ty >= this.h - 1) break;
          const ti = ty * W + tx;
          if (this.mat[ti] === 0) continue;
          if (!this.isMovable(ti)) break;
          const nx = tx + d[0], ny = ty + d[1], ni = ny * W + nx;
          if (this.mat[ni] === 0 && Math.random() < 0.6) this.swap(ti, ni);
        }
      }
      return;
    }
    return oMachine.call(this, x, y, i, id);
  };

  // ---------- wind advection of particles ----------
  const SV = [0, 0];
  P._windCarry = function () {
    if (!this.airActive) return;
    const W = this.w, H = this.h, mat = this.mat;
    const ltr = (this.frame & 1) === 0;
    for (let y = H - 2; y >= 1; y--) {
      for (let xi = 1; xi < W - 1; xi++) {
        const x = ltr ? xi : W - 1 - xi;
        const i = y * W + x, m = mat[i];
        if (!m) continue;
        const el = ELEMENTS[m];
        const st = el.state, molten = this.phase[i] === 1;
        let k = 0;
        if (st === STATE_GAS) k = 0.62;
        else if (st === STATE_POWDER) k = LIGHT_POWDER.has(m) ? 0.42 : 0.2;
        else if (st === STATE_LIQUID && el.density < 1.3) k = 0.08;
        else if (m === EL.DUMMY) k = 0;
        if (!k && !molten) continue;
        if (molten) k = 0.04;
        this._airAt(x, y, SV);
        const wx = SV[0], wy = SV[1];
        const sp = Math.abs(wx) + Math.abs(wy);
        if (sp < 0.45) continue;
        // horizontal / vertical chances
        const steps = Math.min(3, 1 + (sp * k > 1.2 ? 1 : 0));
        for (let s = 0; s < steps; s++) {
          const ci = this._findCell(m, x, y, i);
          if (ci < 0) break;
          const cx = ci % W, cy = (ci / W) | 0;
          let mx = 0, my = 0;
          if (Math.random() < Math.min(0.95, Math.abs(wx) * k)) mx = Math.sign(wx);
          if (Math.random() < Math.min(0.95, Math.abs(wy) * k)) my = Math.sign(wy);
          // strong updrafts lift powders
          if (!mx && !my) break;
          const nx = cx + mx, ny = cy + my;
          if (nx < 1 || ny < 1 || nx >= W - 1 || ny >= H - 1) break;
          const j = ny * W + nx, t = mat[j];
          if (t === 0) { this.swap(ci, j); continue; }
          const ts = ELEMENTS[t].state;
          if (ts === STATE_GAS && t !== m && st !== STATE_SOLID) { this.swap(ci, j); continue; }
          break;
        }
      }
    }
    // tornado & wind lift: strong upward wind lofts surface powders/liquids into flying debris
    if (this.tornadoes.length && this.flyingPixels) {
      for (const t of this.tornadoes) {
        for (let n = 0; n < 10; n++) {
          const x = Math.round(t.x + rnd(26)), y = Math.round(t.y + rnd(4) - 2);
          if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) continue;
          const i = y * W + x, m = mat[i];
          if (!m) continue;
          const st = ELEMENTS[m].state;
          if ((st === STATE_POWDER || st === STATE_LIQUID) && Math.random() < 0.5 * (t.fade || 1) && this.flyingPixels.length < 2400) {
            this._ejectPixel(x, y, (t.x - x) * 0.05 + rnd(1.2), -2.5 - Math.random() * 3);
          }
        }
      }
    }
    // flying debris rides the wind
    if (this.flyingPixels) for (const q of this.flyingPixels) {
      this._airAt(q.x, q.y, SV);
      q.vx += SV[0] * 0.08; q.vy += SV[1] * 0.08;
    }
    // dummies get pushed by wind
    if (this.dummies) for (const d of this.dummies) {
      this._airAt(d.x, d.y - 6, SV);
      const sp = Math.abs(SV[0]) + Math.abs(SV[1]);
      if (sp > 1.2) { d.vx += SV[0] * 0.09; d.vy += SV[1] * 0.09; if (sp > 3) d.ground = false; }
      for (const t of this.tornadoes) {
        const dx = t.x - d.x;
        if (Math.abs(dx) < 30 && d.y > t.y - 110 && d.y < t.y + 14) { d.vy -= 0.55 * (t.fade || 1); d.vx += dx * 0.03 + (dx > 0 ? -0.4 : 0.4); d.ground = false; }
      }
    }
  };
  P._findCell = function (m, x, y, i) {
    if (this.mat[i] === m) return i;
    const W = this.w;
    for (const j of [i - 1, i + 1, i - W, i + W]) if (j >= 0 && j < this.n && this.mat[j] === m) return j;
    return -1;
  };

  // ---------- visual wind streaks (advected tracer particles) ----------
  P._stepAirParts = function () {
    const parts = this.airParts;
    const W = this.w, H = this.h;
    if (this.airActive && parts.length < 420) {
      for (let n = 0; n < 14; n++) {
        const x = Math.random() * W, y = Math.random() * H;
        this._airAt(x, y, SV);
        if (Math.abs(SV[0]) + Math.abs(SV[1]) > 1.3) parts.push({ x, y, px: x, py: y, life: 14 + Math.random() * 14 });
      }
    }
    for (let k = parts.length - 1; k >= 0; k--) {
      const q = parts[k];
      this._airAt(q.x, q.y, SV);
      q.px = q.x; q.py = q.y;
      q.x += SV[0] * 0.9; q.y += SV[1] * 0.9;
      q.sp = Math.hypot(SV[0], SV[1]);
      if (--q.life <= 0 || q.x < 0 || q.y < 0 || q.x >= W || q.y >= H || q.sp < 0.5) parts.splice(k, 1);
    }
  };

  // ---------- Tools ----------
  P.applyWindTool = function (gx, gy, radius, dx, dy) {
    this._airInit();
    let l = Math.hypot(dx, dy);
    if (l < 0.5) { dx = this._lastWindDx || 1; dy = this._lastWindDy || 0; l = Math.hypot(dx, dy) || 1; }
    this._lastWindDx = dx; this._lastWindDy = dy;
    dx /= l; dy /= l;
    const r = Math.max(8, radius * 2 + 6);
    const W = this.w, H = this.h;
    const strength = Math.min(3.2, 1.2 + l * 0.12);
    for (let y = Math.max(0, gy - r); y <= Math.min(H - 1, gy + r); y++) for (let x = Math.max(0, gx - r); x <= Math.min(W - 1, gx + r); x++) {
      const d = Math.hypot(x - gx, y - gy);
      if (d > r) continue;
      const m = this.mat[y * W + x];
      if (m && this.phase[y * W + x] === 0 && BLOCK.has(m)) continue;
      const c = this._aci(x, y);
      const f = strength * (1 - d / r) * 0.5;
      this.avx[c] += dx * f; this.avy[c] += dy * f;
    }
    this.airActive = true;
    for (let n = 0; n < 3 && this.airParts.length < 420; n++) { const x = gx + rnd(r * 0.6), y = gy + rnd(r * 0.6); this.airParts.push({ x, y, px: x - dx * 3, py: y - dy * 3, life: 16 }); }
  };

  P.shockwaveTool = function (gx, gy, radius) {
    this._airInit();
    const R = Math.max(16, radius + 12);
    if (this.audio && this.audio.playBoom) this.audio.playBoom(R);
    // cool the air locally? no — pure pressure: launch + damage, no fire, no heat
    this.airBlast(gx, gy, R, Math.min(10, 4.5 + R * 0.25), { far: true });
    this.shockToolUses = (this.shockToolUses || 0) + 1;
  };

  P.spawnTornado = function (gx, gy) {
    this._airInit();
    if (this.tornadoes.length >= 3) this.tornadoes.shift();
    const W = this.w, H = this.h;
    // base sits on the ground below the tap if there is one, else at tap
    let by = Math.max(10, Math.min(H - 2, gy));
    for (let y = by; y < H - 1; y++) { const m = this.mat[y * W + gx]; if (m && BLOCK.has(m)) { by = y; break; } if (y > by + 60) break; }
    this.tornadoes.push({ x: Math.max(6, Math.min(W - 7, gx)), y: by, vx: (gx < W / 2 ? 1 : -1) * 0.55, age: 0, life: 60 * 7, spin: 1, fade: 0 });
    this.airActive = true;
    this.tornadoSpawns = (this.tornadoSpawns || 0) + 1;
  };

  // ---------- step integration ----------
  const oStep = P.step;
  P.step = function () {
    oStep.call(this);
    this._airInit();
    this.stepAir();
    this._windCarry();
    if (this._chemPass) this._chemPass();
  };

  // ---------- rendering: shockwave rings, wind streaks, fan arrows, tornado funnel ----------
  const oRB = P.renderBallistics;
  P.renderBallistics = function (p32) {
    oRB.call(this, p32);
    if (!this.airW) return;
    const W = this.w, H = this.h, mat = this.mat;
    const put = (x, y, c) => { x |= 0; y |= 0; if (x >= 0 && x < W && y >= 0 && y < H) p32[y * W + x] = c; };
    const pack = (r, g, b) => (255 << 24) | (b << 16) | (g << 8) | r;
    const blend = (x, y, r, g, b, a) => {
      x |= 0; y |= 0; if (x < 0 || y < 0 || x >= W || y >= H) return;
      const i = y * W + x, c = p32[i];
      const cr = c & 255, cg = (c >> 8) & 255, cb = (c >> 16) & 255;
      p32[i] = pack((cr + (r - cr) * a) | 0, (cg + (g - cg) * a) | 0, (cb + (b - cb) * a) | 0);
    };
    // wind streaks — faint pale silver-white, only in open air
    for (const q of this.airParts) {
      const ix = q.x | 0, iy = q.y | 0;
      if (ix < 0 || iy < 0 || ix >= W || iy >= H || mat[iy * W + ix] !== 0) continue;
      const a = Math.min(0.55, 0.18 + (q.sp || 1) * 0.07) * Math.min(1, q.life / 6);
      blend(ix, iy, 216, 226, 238, a);
      const mx = ((q.x + q.px) / 2) | 0, my = ((q.y + q.py) / 2) | 0;
      if (mx >= 0 && my >= 0 && mx < W && my < H && mat[my * W + mx] === 0) blend(mx, my, 216, 226, 238, a * 0.6);
    }
    // tornado funnel: swirling pale dust bands
    for (const t of this.tornadoes) {
      const fade = t.fade || 0;
      const top = Math.max(0, t.y - 110 * Math.min(1, t.age / 25));
      for (let y = t.y; y >= top; y--) {
        const hfrac = (t.y - y) / 110;
        const width = 4 + hfrac * 22;
        const ph = this.frame * 0.35 + y * 0.22;
        for (let k = 0; k < 3; k++) {
          const xx = t.x + Math.sin(ph + k * 2.1) * width;
          const depth = Math.cos(ph + k * 2.1);
          const col = depth > 0 ? [206, 196, 180] : [132, 122, 110];
          blend(xx, y, col[0], col[1], col[2], (depth > 0 ? 0.7 : 0.45) * fade);
          blend(xx + 1, y, col[0], col[1], col[2], (depth > 0 ? 0.4 : 0.25) * fade);
        }
        if ((y & 3) === 0) for (let xx = -width; xx <= width; xx += 2) blend(t.x + xx + Math.sin(ph) * 2, y, 170, 160, 146, 0.12 * fade);
      }
    }
    // fan / vacuum direction indicators (steady, no flashing)
    for (const f of (this.fans || [])) {
      const [x, y, dx, dy, on, vac] = f;
      if (!on) continue;
      if (vac) { put(x, y, pack(236, 170, 110)); continue; }
      put(x + dx * 2, y + dy * 2, pack(240, 214, 150));
      put(x + dx, y + dy, pack(226, 190, 120));
    }
    // shockwave rings: crisp pale ice-white / silver-blue ring, fades as it expands; no full-screen flash
    for (const r of this.airRings) {
      const fade = Math.min(1, r.life / 8) * Math.min(1, 0.35 + (1 - r.r / r.max) * 0.9);
      const n = Math.ceil(r.r * 6.3);
      for (let k = 0; k < n; k++) {
        const a = k / n * Math.PI * 2;
        const x = r.x + Math.cos(a) * r.r, y = r.y + Math.sin(a) * r.r;
        const ix = x | 0, iy = y | 0;
        if (ix < 0 || iy < 0 || ix >= W || iy >= H) continue;
        const m = mat[iy * W + ix];
        if (m && BLOCK.has(m)) continue; // ring is hidden inside walls — shows the wave being contained
        blend(ix, iy, 216, 230, 242, 0.75 * fade);
        if (!r.cold && r.r > 6) blend(ix - Math.cos(a), iy - Math.sin(a), 200, 206, 214, 0.28 * fade);
      }
    }
  };

  // undo also restores a calm air field
  const oUndo = P.undo;
  if (oUndo) P.undo = function () { const r = oUndo.call(this); this._airReset(); return r; };
})();
