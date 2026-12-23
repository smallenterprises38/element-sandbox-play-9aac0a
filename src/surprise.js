
// ============================================================================
// v2.4 SURPRISE PACK: Dummies, Turret, Remote C4, RPG / Meteor / Nuke, Undo
// ============================================================================
(function () {
  const P = SandboxEngine.prototype;
  const ACIDS = Object.keys(EL).filter(k => k.endsWith('ACID')).map(k => EL[k]);
  const DANGER = new Set([EL.FIRE, EL.LAVA, EL.MAGMA, EL.SHARK, ...ACIDS].filter(Boolean));
  const pack = (r, g, b) => (255 << 24) | (b << 16) | (g << 8) | r;

  const oClear = P.clear;
  P.clear = function () { oClear.call(this); this.dummies = []; this.rockets = []; this.shocks = []; this.shapePreview = null; this._turretOn = []; };

  // ---------- Dummies ----------
  P.spawnDummy = function (x, y) {
    if (!this.dummies) this.dummies = [];
    if (this.dummies.length >= 24) return false;
    for (const d of this.dummies) if (Math.hypot(d.x - x, d.y - y) < 12) return false;
    this.dummies.push({ x: x + 0.5, y: y + 0.5, vx: 0, vy: 0, dir: Math.random() < 0.5 ? 1 : -1, hp: 100, anim: Math.random() * 6, panic: 0, ground: false, swim: false });
    return true;
  };
  P.eraseDummies = function (x, y, r) {
    if (!this.dummies) return;
    this.dummies = this.dummies.filter(d => Math.hypot(d.x - x, (d.y - 6) - y) > r + 4);
  };
  P._cellKind = function (x, y) { // 0 air/gas, 1 liquid, 2 solid
    x |= 0; y |= 0;
    if (x < 0 || x >= this.w) return 2;
    if (y < 0) return 0;
    if (y >= this.h) return 2;
    const id = this.mat[y * this.w + x];
    if (!id) return 0;
    const st = ELEMENTS[id].state;
    if (st === STATE_GAS) return 0;
    if (st === STATE_LIQUID || this.phase[y * this.w + x] === 1) return 1;
    return 2;
  };
  P.pushDummies = function (cx, cy, radius, power) {
    if (!this.dummies) return;
    for (const d of this.dummies) {
      const dx = d.x - cx, dy = (d.y - 6) - cy, dist = Math.hypot(dx, dy);
      if (dist > radius) continue;
      const f = power * (1 - dist / radius) + 0.5;
      const l = dist || 1;
      d.vx += dx / l * f; d.vy += dy / l * f - f * 0.5;
      d.hp -= f * 9; d.ground = false;
    }
  };
  P._killDummy = function (d) {
    const W = this.w;
    for (let k = 0; k < 14 && this.fx.length < 380; k++) this.fx.push({ x: d.x + (Math.random() - 0.5) * 6, y: d.y - Math.random() * 12, vy: -0.3 - Math.random() * 0.4, life: 10, kind: 1 });
    for (let k = 0; k < 10 && this.flyingPixels.length < 2600; k++) {
      this.flyingPixels.push({ x: d.x + (Math.random() - 0.5) * 4, y: d.y - Math.random() * 12, vx: (Math.random() - 0.5) * 3 + d.vx * 0.3, vy: -1.5 - Math.random() * 2, elem: EL.FLESH, phase: 0, temp: 30, cv: (Math.random() * 256) | 0, life: 0 });
    }
    d.dead = true;
  };
  P.stepDummies = function () {
    const ds = this.dummies; if (!ds || !ds.length) return;
    const W = this.w, H = this.h;
    for (const d of ds) {
      if (d.dead) continue;
      const fx = d.x | 0, fy = d.y | 0;
      // Sense surroundings (sampled)
      let dangerX = 0, dangerN = 0, heat = 0, acid = false, fanP = 0, wellX = 0, wellY = 0, well = false;
      for (let s = 0; s < 18; s++) {
        const sx = fx + ((Math.random() * 29) | 0) - 14, sy = fy - 6 + ((Math.random() * 25) | 0) - 12;
        if (sx < 0 || sy < 0 || sx >= W || sy >= H) continue;
        const id = this.mat[sy * W + sx];
        if (DANGER.has(id) || (id && this.phase[sy * W + sx] === 1)) { dangerX += sx - fx; dangerN++; }
      }
      for (let by = fy - 12; by <= fy; by += 3) for (let bx = fx - 2; bx <= fx + 2; bx += 2) {
        if (bx < 0 || by < 0 || bx >= W || by >= H) continue;
        const j = by * W + bx; heat = Math.max(heat, this.temp[j]);
        if (ACIDS.includes(this.mat[j])) acid = true;
        if (this.mat[j] === EL.SHARK) d.hp -= 4;
      }
      // Fans (blow +x) & gravity wells within reach
      for (let s = 0; s < 10; s++) {
        const sx = fx - ((Math.random() * 18) | 0), sy = fy - ((Math.random() * 13) | 0);
        if (sx >= 0 && sy >= 0 && sy < H && this.mat[sy * W + sx] === EL.FAN && this.life[sy * W + sx] > 0) fanP++;
        const gx = fx + ((Math.random() * 61) | 0) - 30, gy = fy + ((Math.random() * 61) | 0) - 30;
        if (gx >= 0 && gy >= 0 && gx < W && gy < H && this.mat[gy * W + gx] === EL.GRAVITY_WELL && this.life[gy * W + gx] > 0) { well = true; wellX = gx; wellY = gy; }
      }
      if (fanP) { d.vx += 0.25 * fanP; d.vy -= 0.05 * fanP; d.ground = false; }
      if (well) { const dx = wellX - d.x, dy = wellY - d.y, l = Math.hypot(dx, dy) || 1; d.vx += dx / l * 0.35; d.vy += dy / l * 0.35; d.ground = false; }
      if (heat > 70) d.hp -= (heat - 70) * 0.02 + 0.4;
      if (acid) d.hp -= 2.5;
      if (dangerN) { d.panic = 50; d.dir = dangerX > 0 ? -1 : 1; }
      if (d.panic > 0) d.panic--;

      const body = this._cellKind(d.x, d.y - 4);
      d.swim = body === 1 || this._cellKind(d.x, d.y) === 1;
      const below = this._cellKind(d.x, d.y + 1);
      d.ground = below === 2;
      const speed = d.panic > 0 ? 0.75 : 0.32;
      if (d.swim) {
        d.vy = d.vy * 0.85 - 0.12 + (this._cellKind(d.x, d.y - 9) === 1 ? -0.05 : 0.08);
        d.vx = d.vx * 0.9 + d.dir * speed * 0.15;
      } else if (d.ground && Math.abs(d.vx) < 1.2 && d.vy >= 0) {
        if (d.vy > 4.5) d.hp -= (d.vy - 4.5) * 14;
        d.vy = 0; d.vx = d.dir * speed;
        // edge check: big drop ahead -> turn (unless panicking)
        const ax = d.x + d.dir * 3;
        let drop = 0; while (drop < 10 && this._cellKind(ax, d.y + 1 + drop) !== 2) drop++;
        if (drop >= 10 && d.panic <= 0) d.dir = -d.dir;
      } else {
        d.vy += 0.2; d.vx *= 0.99;
        if (d.ground && d.vy > 0) { if (d.vy > 4.5) d.hp -= (d.vy - 4.5) * 14; d.vy = 0; d.vx *= 0.6; }
      }
      // integrate with sub-steps
      const st = Math.max(1, Math.ceil(Math.max(Math.abs(d.vx), Math.abs(d.vy))));
      for (let s = 0; s < st; s++) {
        const nx = d.x + d.vx / st;
        if (this._cellKind(nx, d.y) === 2 || this._cellKind(nx, d.y - 6) === 2) {
          let climbed = false;
          if (d.ground || d.swim) for (let c = 1; c <= 3; c++) if (this._cellKind(nx, d.y - c) !== 2 && this._cellKind(nx, d.y - c - 8) !== 2) { d.y -= c; d.x = nx; climbed = true; break; }
          if (!climbed) { if (Math.abs(d.vx) > 3) d.hp -= Math.abs(d.vx) * 4; d.vx = -d.vx * 0.3; d.dir = -d.dir; break; }
        } else d.x = nx;
      }
      for (let s = 0; s < st; s++) {
        const ny = d.y + d.vy / st;
        if (d.vy > 0 && this._cellKind(d.x, ny) === 2) { if (d.vy > 4.5) d.hp -= (d.vy - 4.5) * 14; d.vy = 0; break; }
        if (d.vy < 0 && this._cellKind(d.x, ny - 12) === 2) { d.vy = 0; break; }
        d.y = ny;
      }
      // unstick if buried
      let up = 0; while (this._cellKind(d.x, d.y) === 2 && up < 6) { d.y -= 1; up++; }
      if (d.x < 2) { d.x = 2; d.dir = 1; } if (d.x > W - 3) { d.x = W - 3; d.dir = -1; }
      if (d.y > H + 4) d.dead = true;
      d.anim += d.swim ? 0.15 : Math.abs(d.vx) * 0.5 + (d.ground ? 0 : 0.2);
      if (d.hp <= 0) this._killDummy(d);
    }
    this.dummies = ds.filter(d => !d.dead);
  };
  // Bullet hits on dummies (sample this frame's fresh tracers)
  P._tracerHits = function () {
    if (!this.dummies || !this.dummies.length || !this.tracers) return;
    for (const t of this.tracers) {
      if (t._chk) continue; t._chk = 1;
      const dx = t.x1 - t.x0, dy = t.y1 - t.y0, n = Math.max(1, Math.ceil(Math.hypot(dx, dy)));
      for (const d of this.dummies) {
        for (let s = 0; s <= n; s++) {
          const x = t.x0 + dx * s / n, y = t.y0 + dy * s / n;
          if (Math.abs(x - d.x) <= 3 && y <= d.y + 0.5 && y >= d.y - 13) {
            const l = n || 1, pw = t.kind === 'railgun' ? 3 : t.kind === 'shotgun' ? 0.8 : 1.4;
            d.vx += dx / l * pw; d.vy += dy / l * pw - 0.8; d.ground = false;
            d.hp -= t.kind === 'railgun' ? 120 : t.kind === 'shotgun' ? 22 : 45;
            break;
          }
        }
      }
    }
  };

  // ---------- Explosions: chain Remote C4 + knock dummies + debris ----------
  const oExplode = P.explode;
  P.explode = function (cx, cy, radius, tempBoost = 1400, spawnMat = 0) {
    this.pushDummies(cx, cy, radius * 2.4, radius * 0.45);
    const W = this.w, H = this.h, r2 = radius * radius;
    const rc = [];
    for (let y = Math.max(0, cy - radius); y <= Math.min(H - 1, cy + radius); y++)
      for (let x = Math.max(0, cx - radius); x <= Math.min(W - 1, cx + radius); x++)
        if ((x - cx) ** 2 + (y - cy) ** 2 <= r2 && this.mat[y * W + x] === EL.REMOTE_C4) rc.push(y * W + x);
    oExplode.call(this, cx, cy, radius, tempBoost, spawnMat);
    for (const i of rc) this.detonateRemoteC4(i % W, (i / W) | 0);
  };
  P.blastDebris = function (cx, cy, rIn, rOut, power, chance = 0.5) {
    const W = this.w, H = this.h;
    for (let y = Math.max(1, cy - rOut); y <= Math.min(H - 2, cy + rOut); y++)
      for (let x = Math.max(1, cx - rOut); x <= Math.min(W - 2, cx + rOut); x++) {
        const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy);
        if (d > rOut || d < rIn * 0.6) continue;
        const id = this.mat[y * W + x];
        if (!id || id === EL.WALL || id === EL.CRUCIBLE || id === EL.VOID || ELEMENTS[id].state === STATE_GAS) continue;
        if (Math.random() > chance) continue;
        const l = d || 1, f = power * (0.6 + Math.random() * 0.6) * (1.15 - d / rOut);
        this._ejectPixel(x, y, dx / l * f, dy / l * f - power * 0.45 - Math.random());
      }
  };
  P.detonateRemoteC4 = function (gx, gy) {
    const W = this.w, H = this.h, s = gy * W + gx;
    if (this.mat[s] !== EL.REMOTE_C4) return;
    const seen = new Set([s]), q = [s], cells = [];
    while (q.length) {
      const i = q.pop(); cells.push(i);
      const x = i % W, y = (i / W) | 0;
      for (const [ox, oy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        const nx = x + ox, ny = y + oy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const j = ny * W + nx; if (!seen.has(j) && this.mat[j] === EL.REMOTE_C4) { seen.add(j); q.push(j); }
      }
    }
    let sx = 0, sy = 0;
    for (const i of cells) { sx += i % W; sy += (i / W) | 0; this.mat[i] = 0; }
    const cx = Math.round(sx / cells.length), cy = Math.round(sy / cells.length);
    const R = Math.min(30, 12 + Math.sqrt(cells.length) * 1.6) | 0;
    if (this.audio && this.audio.playExplosion) this.audio.playExplosion(true);
    this.blastDebris(cx, cy, R * 0.7, R + 6, 4.5, 0.55);
    this.shocks.push({ x: cx, y: cy, r: 2, max: R + 8, life: 16 });
    this.explode(cx, cy, R, 2200);
  };

  // ---------- Machines ----------
  const oMachine = P.stepMachine;
  P.stepMachine = function (x, y, i, id) {
    if (id === EL.REMOTE_C4) {
      if (this.charge[i] > 0 || this.temp[i] > 420) this.detonateRemoteC4(x, y);
      return;
    }
    if (id === EL.TURRET) {
      if (this.charge[i] > 0 || this.powered[i] > 0) this.life[i] = 18; else if (this.life[i] > 0) this.life[i]--;
      if (this.life[i] > 0) {
        this._turretOn.push(i);
        if ((this.frame + i) % 18 === 0 && this._shotsThisFrame < 4) {
          const W = this.w;
          // open sides
          const dirs = [[1,0],[-1,0]].filter(([ox, oy]) => this._cellKind(x + ox, y + oy) === 0 && this.mat[(y + oy) * W + x + ox] !== EL.TURRET);
          if (dirs.length) {
            let [ax, ay] = dirs[0];
            let best = null, bd = 1e9;
            for (const d of (this.dummies || [])) { const dd = Math.hypot(d.x - x, d.y - 6 - y); if (dd < bd) { bd = dd; best = d; } }
            if (best) {
              const tx = best.x - x, ty = best.y - 6 - y;
              const ok = dirs.find(([ox, oy]) => ox * tx + oy * ty > 0);
              if (ok) { ax = tx; ay = ty; }
            }
            const l = Math.hypot(ax, ay) || 1;
            this.projectiles.push({ x: x + ax / l * 1.6 + 0.5, y: y + ay / l * 1.6 + 0.5, vx: ax / l * 10, vy: ay / l * 10, kind: 'rifle', energy: 14, life: 260, bounces: 0, turret: 1 });
            this._shotsThisFrame++; this.turretShots = (this.turretShots || 0) + 1;
            if (this.audio && this.audio.playRifle) this.audio.playRifle();
          }
        }
      }
      return;
    }
    return oMachine.call(this, x, y, i, id);
  };

  // ---------- Rockets / Meteor / Nuke ----------
  const oFire = P.fireWeapon;
  P.fireWeapon = function (kind, x0, y0, dx, dy) {
    if (kind === 'nuke') return this.detonateNuke(x0 + dx, y0 + dy);
    if (kind === 'rpg' || kind === 'meteor') {
      let l = Math.hypot(dx, dy); if (l < 0.001) { dx = 1; dy = 0; l = 1; }
      const sp = kind === 'rpg' ? 4.5 : 3.6;
      this.rockets.push({ x: x0 + 0.5, y: y0 + 0.5, vx: dx / l * sp, vy: dy / l * sp, kind, energy: kind === 'meteor' ? 90 : 0, life: 400, age: 0 });
      if (this.audio && this.audio.playRocketLaunch) this.audio.playRocketLaunch();
      return;
    }
    return oFire.call(this, kind, x0, y0, dx, dy);
  };
  P.rocketBlast = function (x, y, R, big) {
    if (this.audio && this.audio.playExplosion) this.audio.playExplosion(big);
    this.blastDebris(x, y, R * 0.6, R + 5, big ? 5 : 3.8, 0.6);
    this.shocks.push({ x, y, r: 2, max: R + 6, life: 14 });
    this.explode(x, y, R, 1700);
  };
  P.detonateNuke = function (cx, cy) {
    cx = Math.max(2, Math.min(this.w - 3, cx | 0)); cy = Math.max(2, Math.min(this.h - 3, cy | 0));
    if (this.audio && this.audio.playExplosion) this.audio.playExplosion(true);
    this.pushDummies(cx, cy, 110, 9);
    this.blastDebris(cx, cy, 22, 46, 7, 0.75);
    this.shocks.push({ x: cx, y: cy, r: 3, max: 58, life: 34, nuke: 1 });
    this.explode(cx, cy, 26, 2600);
    this.mushroom = { x: cx, y: cy, t: 0 };
    this.nukeCount = (this.nukeCount || 0) + 1;
  };
  P.stepRockets = function () {
    const W = this.w, H = this.h;
    this._shotsThisFrame = 0;
    const rs = this.rockets;
    for (let k = rs.length - 1; k >= 0; k--) {
      const r = rs[k]; r.age++;
      r.vy += r.kind === 'meteor' ? 0.06 : 0.015;
      if (r.kind === 'rpg' && r.age < 40) { r.vx *= 1.02; r.vy *= 1.02; }
      const st = Math.ceil(Math.max(Math.abs(r.vx), Math.abs(r.vy))) || 1;
      let boom = false;
      for (let s = 0; s < st && !boom; s++) {
        const px = r.x, py = r.y;
        r.x += r.vx / st; r.y += r.vy / st;
        const ix = r.x | 0, iy = r.y | 0;
        if (ix < 0 || ix >= W || iy >= H) { if (iy >= H) boom = true; else { rs.splice(k, 1); boom = 'gone'; } break; }
        if (iy < 0) continue;
        const kind = this._cellKind(ix, iy);
        // trail
        const tx = px | 0, ty = py | 0;
        if (tx >= 0 && ty >= 0 && tx < W && ty < H && this.mat[ty * W + tx] === 0 && Math.random() < 0.7) this.setCell(tx, ty, Math.random() < (r.kind === 'meteor' ? 0.55 : 0.3) ? EL.FIRE : EL.SMOKE, 0, r.kind === 'meteor' ? 900 : 500);
        if (!kind) {
          // also detonate on dummy
          if (this.dummies) for (const d of this.dummies) if (Math.abs(d.x - r.x) < 3 && r.y < d.y + 1 && r.y > d.y - 13) { boom = true; break; }
          continue;
        }
        if (r.kind === 'meteor' && r.energy > 0 && iy < H - 3) {
          // smash through, scattering debris
          for (let oy = -2; oy <= 2; oy++) for (let ox = -2; ox <= 2; ox++) {
            const xx = ix + ox, yy = iy + oy;
            if (this._cellKind(xx, yy) && yy < H - 1 && xx > 0 && xx < W - 1) this._ejectPixel(xx, yy, ox * 0.8 + (Math.random() - 0.5) * 3, -2 - Math.random() * 3);
          }
          r.energy -= kind === 1 ? 2 : 5; r.vx *= 0.97; r.vy *= 0.97;
          continue;
        }
        boom = true;
      }
      if (boom === 'gone') continue;
      if (boom || --r.life <= 0) {
        rs.splice(k, 1);
        const x = Math.max(1, Math.min(W - 2, r.x | 0)), y = Math.max(1, Math.min(H - 2, r.y | 0));
        if (r.kind === 'meteor') {
          this.rocketBlast(x, y, 17, true);
          for (let n = 0; n < 60 && this.flyingPixels.length < 2600; n++) {
            const a = -Math.PI * Math.random();
            this.flyingPixels.push({ x: x + 0.5, y: y - 2, vx: Math.cos(a) * (2 + Math.random() * 4), vy: Math.sin(a) * (2 + Math.random() * 4), elem: EL.LAVA, phase: 0, temp: 1300, cv: (Math.random() * 256) | 0, life: 0 });
          }
        } else this.rocketBlast(x, y, 10, false);
        this.rocketHits = (this.rocketHits || 0) + 1;
      }
    }
    // shockwave rings
    for (let k = this.shocks.length - 1; k >= 0; k--) { const s = this.shocks[k]; s.r += (s.max - s.r) * 0.22; if (--s.life <= 0) this.shocks.splice(k, 1); }
    // mushroom cloud
    const m = this.mushroom;
    if (m) {
      m.t++;
      const top = m.y - Math.min(60, m.t * 1.4);
      const stemW = 3;
      for (let n = 0; n < 14; n++) {
        const sx = m.x + ((Math.random() * (stemW * 2 + 1)) | 0) - stemW;
        const sy = top + ((Math.random() * (m.y - top + 1)) | 0);
        if (sx > 0 && sx < W && sy > 0 && sy < H && this.mat[sy * W + sx] === 0) this.setCell(sx, sy, Math.random() < 0.3 ? EL.FIRE : EL.SMOKE, 0, 600);
      }
      const capR = Math.min(20, 4 + m.t * 0.5);
      for (let n = 0; n < 26; n++) {
        const a = Math.random() * Math.PI * 2, rr = Math.random() * capR;
        const sx = (m.x + Math.cos(a) * rr * 1.4) | 0, sy = (top + Math.sin(a) * rr * 0.6) | 0;
        if (sx > 0 && sx < W && sy > 0 && sy < H && this.mat[sy * W + sx] === 0) this.setCell(sx, sy, Math.random() < 0.35 ? EL.FIRE : EL.SMOKE, 0, 700);
      }
      if (m.t > 70) this.mushroom = null;
    }
  };

  const oStep = P.step;
  P.step = function () {
    if (!this.dummies) { this.dummies = []; this.rockets = []; this.shocks = []; }
    this._turretOn = [];
    this.stepRockets();
    oStep.call(this);
    this._tracerHits();
    this.stepDummies();
  };

  // ---------- Rendering ----------
  const HEAD = pack(214, 164, 64), VISOR = pack(58, 46, 36), TORSO = pack(52, 50, 54), LIMB = pack(84, 80, 86), HL = pack(240, 200, 110);
  const oRB = P.renderBallistics;
  P.renderBallistics = function (p32) {
    oRB.call(this, p32);
    const W = this.w, H = this.h;
    const put = (x, y, c) => { x |= 0; y |= 0; if (x >= 0 && x < W && y >= 0 && y < H) p32[y * W + x] = c; };
    // Turret ON indicator (steady amber) + Remote C4 detail handled by base color
    for (const i of (this._turretOn || [])) p32[i] = pack(232, 160, 60);
    // shockwave rings (warm crimson->amber->gold, ring only, no full-screen flash)
    for (const s of (this.shocks || [])) {
      const col = s.life > (s.nuke ? 22 : 9) ? pack(250, 206, 110) : s.life > (s.nuke ? 10 : 4) ? pack(236, 140, 56) : pack(184, 58, 40);
      const n = Math.ceil(s.r * 6.3);
      for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2; put(s.x + Math.cos(a) * s.r, s.y + Math.sin(a) * s.r, col); if (s.nuke) put(s.x + Math.cos(a) * (s.r - 1), s.y + Math.sin(a) * (s.r - 1), col); }
      if (s.nuke && s.life > 12) { const fr = Math.min(s.r * 0.5, 16); for (let y = -fr; y <= fr; y++) for (let x = -fr; x <= fr; x++) if (x * x + y * y <= fr * fr) put(s.x + x, s.y + y, (x * x + y * y) < fr * fr * 0.3 ? pack(248, 196, 92) : pack(222, 110, 46)); }
    }
    // rockets
    for (const r of (this.rockets || [])) {
      if (r.kind === 'meteor') { for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) if (x * x + y * y <= 5) put(r.x + x, r.y + y, (x * x + y * y) <= 1 ? pack(255, 200, 90) : pack(170, 60, 30)); }
      else { put(r.x, r.y, pack(214, 208, 196)); put(r.x - r.vx * 0.3, r.y - r.vy * 0.3, pack(110, 116, 90)); put(r.x - r.vx * 0.6, r.y - r.vy * 0.6, pack(250, 170, 70)); }
    }
    // shape preview
    const sp = this.shapePreview;
    if (sp) {
      const c = pack(232, 176, 92);
      const line = (x0, y0, x1, y1) => { const n = Math.max(1, Math.abs(x1 - x0), Math.abs(y1 - y0)); for (let s = 0; s <= n; s += 1) if ((s & 1) === 0) put(x0 + (x1 - x0) * s / n, y0 + (y1 - y0) * s / n, c); };
      if (sp.shape === 'line') line(sp.x0, sp.y0, sp.x1, sp.y1);
      else { line(sp.x0, sp.y0, sp.x1, sp.y0); line(sp.x1, sp.y0, sp.x1, sp.y1); line(sp.x1, sp.y1, sp.x0, sp.y1); line(sp.x0, sp.y1, sp.x0, sp.y0); }
    }
    // dummies (~7x13)
    for (const d of (this.dummies || [])) {
      const x = Math.round(d.x), y = Math.round(d.y);
      const sw = Math.sin(d.anim) * 2;
      const fl = d.dir < 0;
      const X = (ox) => x + (fl ? -ox : ox);
      // legs
      put(X(-1 + sw * 0.5), y, LIMB); put(X(-1 + sw * 0.25), y - 1, LIMB); put(X(-1), y - 2, LIMB);
      put(X(1 - sw * 0.5), y, LIMB); put(X(1 - sw * 0.25), y - 1, LIMB); put(X(1), y - 2, LIMB);
      // torso
      for (let ty = 3; ty <= 7; ty++) { put(X(-1), y - ty, TORSO); put(X(0), y - ty, TORSO); put(X(1), y - ty, TORSO); }
      // arms (swing, raised when swimming/flying/panic)
      const up = d.swim || !d.ground || d.panic > 0;
      put(X(-2), y - 7, LIMB); put(X(2), y - 7, LIMB);
      put(X(-3 - (up ? 0 : sw * 0.4)), y - (up ? 9 : 6), LIMB); put(X(3 + (up ? 0 : sw * 0.4)), y - (up ? 9 : 6), LIMB);
      // helmet head
      for (let hy = 8; hy <= 12; hy++) for (let hx = -2; hx <= 2; hx++) { if ((hy === 12 || hy === 8) && Math.abs(hx) === 2) continue; put(X(hx), y - hy, HEAD); }
      put(X(-1), y - 12, HL); put(X(1), y - 10, VISOR); put(X(2), y - 10, VISOR); put(X(1), y - 9, VISOR);
    }
  };

  // ---------- Save / load dummies ----------
  const oSer = P.serialize, oDes = P.deserialize;
  P.serialize = function () { const d = oSer.call(this); d.dummies = (this.dummies || []).map(q => [Math.round(q.x * 10) / 10, Math.round(q.y * 10) / 10, q.dir]); return d; };
  P.deserialize = function (data) { const ok = oDes.call(this, data); if (ok && Array.isArray(data.dummies)) for (const q of data.dummies) this.dummies.push({ x: q[0], y: q[1], vx: 0, vy: 0, dir: q[2] || 1, hp: 100, anim: 0, panic: 0, ground: false, swim: false }); return ok; };

  // ---------- Undo snapshots ----------
  const KEYS = ['mat', 'phase', 'temp', 'life', 'colorVar', 'charge', 'powered', 'dir', 'pipeCargo', 'pipePhase', 'pipeTemp'];
  P.pushUndo = function () {
    if (!this.undoStack) this.undoStack = [];
    const snap = { dummies: (this.dummies || []).map(d => ({ ...d })) };
    for (const k of KEYS) snap[k] = this[k].slice();
    this.undoStack.push(snap);
    if (this.undoStack.length > 10) this.undoStack.shift();
  };
  P.undo = function () {
    const s = this.undoStack && this.undoStack.pop();
    if (!s) return false;
    for (const k of KEYS) this[k].set(s[k]);
    this.dummies = s.dummies; this.projectiles = []; this.flyingPixels = []; this.tracers = []; this.rockets = []; this.shocks = []; this.mushroom = null;
    return true;
  };
  P.stampShape = function (sp, matId, r) {
    const pts = [];
    const line = (x0, y0, x1, y1) => { const n = Math.max(1, Math.abs(x1 - x0), Math.abs(y1 - y0)); for (let s = 0; s <= n; s++) pts.push([Math.round(x0 + (x1 - x0) * s / n), Math.round(y0 + (y1 - y0) * s / n)]); };
    if (sp.shape === 'line') line(sp.x0, sp.y0, sp.x1, sp.y1);
    else { line(sp.x0, sp.y0, sp.x1, sp.y0); line(sp.x1, sp.y0, sp.x1, sp.y1); line(sp.x1, sp.y1, sp.x0, sp.y1); line(sp.x0, sp.y1, sp.x0, sp.y0); }
    this.beginBrushFrame();
    for (const [x, y] of pts) this.paintBrush(x, y, r, matId);
  };
})();
(function () {
  const P = SandboxEngine.prototype;
  const oPaint = P.paintBrush;
  P.paintBrush = function (cx, cy, radius, matId) {
    if (matId === EL.DUMMY) { this.spawnDummy(cx, cy); return; }
    if (matId === 0) this.eraseDummies(cx, cy, radius);
    return oPaint.call(this, cx, cy, radius, matId);
  };
})();
