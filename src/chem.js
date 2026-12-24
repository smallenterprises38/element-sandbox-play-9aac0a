// ============================================================================
// v2.6 CHEMISTRY: Thermite, Sodium, Liquid Nitrogen, Wet Concrete, Bleach +
// Ammonia, Magnesium, Dry Ice, Rust, Hydrogen & cross-reactions
// ============================================================================
(function () {
  const P = SandboxEngine.prototype;
  const rnd = (a) => (Math.random() * 2 - 1) * a;

  const oReact = P.stepReactions;
  P.stepReactions = function (x, y, i, id, el, ph) {
    const W = this.w, H = this.h;
    const nb = [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1];
    const isWater = (m) => m === EL.WATER || m === EL.SALT_WATER || m === EL.HEAVY_WATER;
    const jx = (j) => j % W, jy = (j) => (j / W) | 0;
    const openAbove = (xx, yy, m, t) => { if (yy > 0 && this.mat[(yy - 1) * W + xx] === 0) { this.setCell(xx, yy - 1, m, 0, t); return true; } return false; };

    // ---- Sodium / Potassium fizz & skitter on water, explode on acid ----
    if ((id === EL.SODIUM || id === EL.POTASSIUM) && ph === 0) {
      for (const j of nb) {
        if (j < 0) continue;
        const m = this.mat[j];
        if (isWater(m)) {
          if (this.life[i] === 0) this.life[i] = 10 + ((Math.random() * 14) | 0);
          this.life[i]--;
          this.temp[i] = Math.min(700, this.temp[i] + 30);
          if (Math.random() < 0.5) openAbove(x, y, EL.HYDROGEN, 60) || (Math.random() < 0.3 && openAbove(x, y, EL.STEAM, 110));
          if (this.fx.length < 360 && Math.random() < 0.5) this.fx.push({ x: x + rnd(2), y: y - 1, vy: -0.5, life: 6, kind: 3 });
          // skitter across the water surface
          const sx = x + (Math.random() < 0.5 ? -1 : 1);
          if (sx > 0 && sx < W - 1 && this.mat[y * W + sx] === 0 && Math.random() < 0.6) this.swap(i, y * W + sx);
          if (this.audio && Math.random() < 0.1) this.audio.playFizz();
          if (this.life[i] <= 1) {
            this.mat[i] = EL.HYDROGEN; this.life[i] = 0;
            this.explode(x, y, id === EL.POTASSIUM ? 7 : 5, 1300);
            this.sodiumBooms = (this.sodiumBooms || 0) + 1;
          }
          return true;
        }
        if (ELEMENTS[m] && ELEMENTS[m].isAcid) {
          this.mat[i] = EL.HYDROGEN; this.life[i] = 0;
          this.explode(x, y, 5, 1200);
          return true;
        }
      }
    }

    // ---- Liquid Nitrogen ----
    if (id === EL.LIQUID_N2) {
      this.temp[i] = Math.min(this.temp[i], -150);
      let warm = false;
      for (const j of nb) {
        if (j < 0) continue;
        const m = this.mat[j];
        if (m === 0) { if (this.temp[j] > -40) warm = true; continue; }
        if (m === EL.LIQUID_N2 || m === EL.N2_MIST) continue;
        if (this.temp[j] > -150) { this.temp[j] = Math.max(-196, this.temp[j] - 45); warm = true; }
        const tr = this.trait[j];
        if (isWater(m)) { if (Math.random() < 0.6) { this.mat[j] = EL.ICE; this.phase[j] = 0; this.temp[j] = -120; } continue; }
        if (m === EL.LAVA || m === EL.MAGMA) { this.mat[j] = Math.random() < 0.5 ? EL.OBSIDIAN : EL.BASALT; this.phase[j] = 0; this.temp[j] = -20; if (Math.random() < 0.5 && this.flyingPixels && this.flyingPixels.length < 2400) this._ejectPixel(jx(j), jy(j), rnd(1.5), -1 - Math.random()); if (this.audio && Math.random() < 0.2) this.audio.playSizzle(); continue; }
        if (m === EL.FIRE || m === EL.PLASMA || m === EL.GREEK_FIRE || m === EL.NAPALM) { this.setCell(jx(j), jy(j), m === EL.GREEK_FIRE || m === EL.NAPALM ? EL.SMOKE : 0, 0, -80); this.ln2Snuffed = (this.ln2Snuffed || 0) + 1; continue; }
        if (m === EL.STEAM) { this.setCell(jx(j), jy(j), EL.SNOW, 0, -40); continue; }
        if ((m === EL.PLANT || m === EL.GRASS || m === EL.VINE || m === EL.FLOWER || m === EL.MOSS || m === EL.KELP || m === EL.ALGAE || m === EL.FLESH) && !(tr & TRAIT_HEATPROOF)) {
          if (Math.random() < 0.25) { this.mat[j] = EL.ICE; this.temp[j] = -100; }
          continue;
        }
        if (this.phase[j] === 1 && Math.random() < 0.5) { this.phase[j] = 0; }
      }
      // boil off into heavy cold mist on warm surfaces / in warm air
      if ((warm || this.temp[i] > -170) && Math.random() < 0.05) {
        if (!openAbove(x, y, EL.N2_MIST, -120)) { this.setCell(x, y, EL.N2_MIST, 0, -120); return true; }
      }
      if (Math.random() < 0.004) { this.setCell(x, y, EL.N2_MIST, 0, -120); return true; }
    }
    // Nitrogen mist chills & snuffs
    if (id === EL.N2_MIST) {
      if (this.life[i] === 0) this.life[i] = 160 + ((Math.random() * 120) | 0);
      if (--this.life[i] <= 1) { this.mat[i] = 0; return true; }
      for (const j of nb) {
        if (j < 0) continue;
        const m = this.mat[j];
        if (m === 0) { if (this.temp[j] > -100) this.temp[j] -= 3; continue; }
        if (m === EL.N2_MIST || m === EL.LIQUID_N2) continue;
        this.temp[j] = Math.max(-150, this.temp[j] - 6);
        if (m === EL.FIRE || m === EL.GREEK_FIRE || m === EL.PLASMA) { this.setCell(jx(j), jy(j), 0, 0, -60); continue; }
        if (isWater(m) && this.temp[j] < 0) { this.mat[j] = EL.ICE; this.phase[j] = 0; }
      }
    }

    // ---- Bleach + Ammonia (liquid or gas) -> Chlorine; cleaning ----
    if (id === EL.BLEACH || id === EL.LIQ_AMMONIA || id === EL.AMMONIA) {
      for (const j of nb) {
        if (j < 0) continue;
        const m = this.mat[j];
        const ammHere = id === EL.LIQ_AMMONIA || id === EL.AMMONIA;
        if ((id === EL.BLEACH && (m === EL.LIQ_AMMONIA || m === EL.AMMONIA)) || (ammHere && m === EL.BLEACH)) {
          this.setCell(x, y, EL.CHLORINE, 0, 35);
          if (Math.random() < 0.7) this.setCell(jx(j), jy(j), EL.CHLORINE, 0, 35); else this.setCell(jx(j), jy(j), 0);
          if (this.audio && Math.random() < 0.15) this.audio.playFizz();
          this.chlorineMade = (this.chlorineMade || 0) + 1;
          return true;
        }
        if ((id === EL.BLEACH || id === EL.LIQ_AMMONIA) && (m === EL.SLIME || m === EL.MOSS || m === EL.SLIME_MOLD || m === EL.MOLD || m === EL.VIRUS || m === EL.FUNGUS) && Math.random() < 0.12) {
          this.mat[j] = 0; this.trait[j] = 0;
          if (Math.random() < 0.3) { this.mat[i] = 0; return true; }
        }
      }
    }

    // ---- Chlorine gas: toxic to life & critters, corrodes iron/steel/copper into rust ----
    if (id === EL.CHLORINE) {
      for (const j of nb) {
        if (j < 0) continue;
        const m = this.mat[j];
        if ((m === EL.TERMITE || m === EL.ANT || m === EL.FISH || m === EL.SHRIMP) && Math.random() < 0.08) { this.mat[j] = 0; continue; }
        if ((m === EL.PLANT || m === EL.GRASS || m === EL.VINE || m === EL.FLOWER || m === EL.MOSS || m === EL.KELP || m === EL.ALGAE) && Math.random() < 0.03) { this.mat[j] = EL.ASH; continue; }
        if ((m === EL.IRON || m === EL.STEEL) && !(this.trait[j] & TRAIT_ACIDPROOF) && Math.random() < 0.02) { this.mat[j] = EL.RUST; this.phase[j] = 0; continue; }
        if (m === EL.COPPER && !(this.trait[j] & TRAIT_ACIDPROOF) && Math.random() < 0.012) { this.mat[j] = EL.RUST; this.phase[j] = 0; continue; }
      }
      if (this.dummies && this.dummies.length) {
        for (const d of this.dummies) if (Math.abs(d.x - x) < 4 && y <= d.y + 1 && y >= d.y - 13) d.hp -= 0.6;
      }
    }

    // ---- Wet Concrete cures ----
    if (id === EL.WET_CONCRETE) {
      let air = 0;
      for (const j of nb) if (j >= 0 && this.mat[j] === 0) air++;
      let inc = 1 + air + (this.temp[i] > 60 ? Math.min(8, (this.temp[i] - 60) / 40) : 0);
      if (this.temp[i] < 0) inc *= 0.3;
      this.life[i] += Math.max(1, Math.round(inc));
      if (this.life[i] > 520) {
        this.mat[i] = EL.CONCRETE; this.phase[i] = 0; this.life[i] = 0;
        this.concreteCured = (this.concreteCured || 0) + 1;
        return true;
      }
    }

    // ---- Dry Ice in water sublimates furiously into fog ----
    if (id === EL.DRY_ICE) {
      for (const j of nb) {
        if (j < 0) continue;
        if (isWater(this.mat[j]) && Math.random() < 0.22) {
          this.temp[j] = Math.max(-20, this.temp[j] - 8);
          if (Math.random() < 0.5) this.setCell(jx(j), jy(j), EL.CO2, 0, -30);
          if (Math.random() < 0.3) { this.setCell(x, y, EL.CO2, 0, -30); return true; }
        }
      }
    }

    // ---- Rusting: iron / steel + water (slow), salt water / acid (fast) ----
    if ((id === EL.IRON || id === EL.STEEL) && ph === 0 && !(this.trait[i] & TRAIT_ACIDPROOF) && this.temp[i] < 400) {
      for (const j of nb) {
        if (j < 0) continue;
        const m = this.mat[j];
        let p = 0;
        if (m === EL.SALT_WATER) p = 0.006;
        else if (m === EL.WATER || m === EL.HEAVY_WATER) p = 0.0009;
        if (p && Math.random() < p) { this.mat[i] = EL.RUST; this.rusted = (this.rusted || 0) + 1; return true; }
      }
    }

    // ---- Salt + Ice -> melts into Salt Water ----
    if (id === EL.SALT) {
      for (const j of nb) if (j >= 0 && this.mat[j] === EL.ICE && Math.random() < 0.2) {
        this.mat[j] = EL.SALT_WATER; this.temp[j] = -2;
        if (Math.random() < 0.5) { this.mat[i] = 0; return true; }
        break;
      }
    }
    if (id === EL.ICE) {
      for (const j of nb) if (j >= 0 && this.mat[j] === EL.SALT && Math.random() < 0.2) {
        this.mat[i] = EL.SALT_WATER; this.temp[i] = -2;
        if (Math.random() < 0.5) this.mat[j] = 0;
        return true;
      }
      // salt water melts ice it touches
      for (const j of nb) if (j >= 0 && this.mat[j] === EL.SALT_WATER && this.temp[j] > -8 && Math.random() < 0.02) { this.mat[i] = EL.SALT_WATER; return true; }
    }

    // ---- Water + molten metal -> violent steam pressure burst ----
    if (isWater(id)) {
      for (const j of nb) {
        if (j < 0) continue;
        if (this.phase[j] === 1 && this.mat[j] !== 0 && ELEMENTS[this.mat[j]].isMetal) {
          const mt = this.temp[j];
          this.temp[j] = Math.max(ELEMENTS[this.mat[j]].mp - 200, mt - 260);
          if (this.temp[j] < ELEMENTS[this.mat[j]].mp - 12) this.phase[j] = 0;
          this.setCell(x, y, EL.STEAM, 0, 160);
          if (this.audio && Math.random() < 0.3) this.audio.playSizzle();
          if (mt > 700 && Math.random() < 0.35) {
            this.airBlast && this.airBlast(x, y, 4, 2.6, {});
            if (this.flyingPixels && this.flyingPixels.length < 2400) for (let k = 0; k < 3; k++) {
              const sx = x + ((Math.random() * 5) | 0) - 2, sy = y + ((Math.random() * 3) | 0) - 2;
              if (sx > 0 && sy > 0 && sx < W - 1 && sy < H - 1 && isWater(this.mat[sy * W + sx])) this._ejectPixel(sx, sy, rnd(2), -2 - Math.random() * 2);
            }
          }
          this.steamBursts = (this.steamBursts || 0) + 1;
          return true;
        }
      }
    }

    // ---- Acid + reactive metals -> Hydrogen bubbles + heat (unless Acid-Proof) ----
    if (el.isAcid) {
      for (const j of nb) {
        if (j < 0) continue;
        const m = this.mat[j];
        if ((m === EL.IRON || m === EL.STEEL || m === EL.COPPER || m === EL.ZINC || m === EL.TIN || m === EL.ALUMINUM || m === EL.MAGNESIUM || m === EL.NICKEL) && !(this.trait[j] & TRAIT_ACIDPROOF)) {
          if (m === EL.COPPER && !(id === EL.NITRIC_ACID || id === EL.AQUA_REGIA || id === EL.SULFURIC_ACID)) continue;
          if (Math.random() < 0.08) {
            this.temp[j] = Math.min(300, this.temp[j] + 12);
            if (!openAbove(x, y, EL.HYDROGEN, 40)) { if (Math.random() < 0.3) { this.setCell(x, y, EL.HYDROGEN, 0, 40); return true; } }
            if (this.fx.length < 360 && Math.random() < 0.4) this.fx.push({ x, y: y - 1, vy: -0.4, life: 6, kind: 2 });
          }
        }
      }
    }

    // ---- Magnesium burning underwater keeps burning: Hydrogen bubbles + steam ----
    if (id === EL.MAGNESIUM && this.life[i] > 0) {
      for (const j of nb) {
        if (j < 0) continue;
        if (isWater(this.mat[j])) {
          if (Math.random() < 0.3) this.setCell(jx(j), jy(j), Math.random() < 0.5 ? EL.HYDROGEN : EL.STEAM, 0, 200);
        }
      }
    }

    return oReact.call(this, x, y, i, id, el, ph);
  };

  // Magnesium: once ignited it keeps burning even underwater (life marks "lit")
  // handled in chem pass below.

  P._chemPass = function () {
    const W = this.w, H = this.h, mat = this.mat;
    const nbOf = (x, y) => { const i = y * W + x; return [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1]; };
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        const i = y * W + x, m = mat[i];
        if (!m) continue;
        // Thermite burning: extreme heat, amber sparks, melts through steel/iron/brick/concrete/hardened -> molten iron
        if (m === EL.THERMITE && this.temp[i] >= 420) {
          this.temp[i] = 2700;
          if (this.fx.length < 380 && Math.random() < 0.5) this.fx.push({ x: x + rnd(2), y: y - 1 - Math.random() * 2, vy: -0.3 - Math.random() * 0.8, life: 6 + (Math.random() * 6 | 0), kind: 3 });
          for (const j of nbOf(x, y)) {
            if (j < 0) continue;
            const t = mat[j];
            if (!t || t === EL.WALL || t === EL.CRUCIBLE || t === EL.VOID || t === EL.TUNGSTEN || t === EL.THERMITE) continue;
            const hard = this.trait[j] & TRAIT_HARDEN;
            this.temp[j] = Math.min(3000, Math.max(this.temp[j], 0) + 380);
            const meltTarget = (t === EL.STEEL || t === EL.IRON || t === EL.STAINLESS_STEEL || t === EL.RUST) ? EL.IRON :
                               (t === EL.BRICK || t === EL.CONCRETE || t === EL.STONE || t === EL.GRANITE) ? EL.LAVA : 0;
            if (meltTarget && Math.random() < (hard ? 0.12 : 0.22)) {
              const tr = this.trait[j];
              this.mat[j] = meltTarget; this.phase[j] = meltTarget === EL.IRON ? 1 : 0; this.temp[j] = meltTarget === EL.IRON ? 1900 : 1500;
              this.trait[j] = tr & ~TRAIT_HARDEN;
              this.thermiteMelted = (this.thermiteMelted || 0) + 1;
            } else if (hard && this.temp[j] > 1800 && Math.random() < 0.03 && ELEMENTS[t].state === STATE_SOLID) {
              this.phase[j] = 1;
            }
          }
          // keep the molten pool as iron: molten Steel touching the fresh Molten Iron turns into Iron too
          for (let yy = Math.max(1, y - 2); yy <= Math.min(H - 2, y + 12); yy++) for (let xx = Math.max(1, x - 3); xx <= Math.min(W - 2, x + 3); xx++) {
            const j = yy * W + xx;
            if (mat[j] === EL.IRON && this.phase[j] === 1) {
              for (const q of nbOf(xx, yy)) if (q >= 0 && (mat[q] === EL.STEEL || mat[q] === EL.STAINLESS_STEEL) && this.phase[q] === 1 && Math.random() < 0.5) { mat[q] = EL.IRON; }
            }
          }
          if (Math.random() < 0.025) { this.mat[i] = EL.IRON; this.phase[i] = 1; this.temp[i] = 2000; this.trait[i] = 0; }
          continue;
        }
        // Magnesium: ignites >470°C (or touching fire), burns warm white-gold even underwater
        if (m === EL.MAGNESIUM) {
          let lit = this.life[i] > 0;
          if (!lit) {
            if (this.temp[i] >= 470) lit = true;
            else for (const j of nbOf(x, y)) if (j >= 0 && (mat[j] === EL.FIRE || mat[j] === EL.PLASMA || mat[j] === EL.LAVA)) { lit = true; break; }
            if (lit) { this.life[i] = 90 + ((Math.random() * 60) | 0); this.magnesiumLit = (this.magnesiumLit || 0) + 1; }
          }
          if (lit) {
            this.temp[i] = 2400;
            this.life[i]--;
            if (this.fx.length < 380 && Math.random() < 0.7) this.fx.push({ x: x + rnd(3), y: y - Math.random() * 3, vy: -0.4 - Math.random() * 0.7, life: 5 + (Math.random() * 5 | 0), kind: 5 });
            for (const j of nbOf(x, y)) {
              if (j < 0) continue;
              const t = mat[j];
              if (t === EL.WATER || t === EL.SALT_WATER) { if (Math.random() < 0.25) this.setCell(j % W, (j / W) | 0, Math.random() < 0.5 ? EL.HYDROGEN : EL.STEAM, 0, 220); }
              else if (t !== 0) this.temp[j] = Math.min(2600, this.temp[j] + 60);
              else if (Math.random() < 0.08) this.setCell(j % W, (j / W) | 0, EL.FIRE, 0, 1600);
            }
            if (this.life[i] <= 1) { this.mat[i] = EL.ASH; this.life[i] = 0; this.temp[i] = 600; }
          }
          continue;
        }
        // Dust explosions: flour / sawdust / coal dust cloud touching fire or spark -> fuel-air burst
        if (DUSTSET.has(m)) {
          let air = 0, fire = false;
          for (const j of nbOf(x, y)) { if (j < 0) continue; if (mat[j] === 0) air++; if (mat[j] === EL.FIRE || mat[j] === EL.PLASMA || this.charge[j] > 0 || mat[j] === EL.LAVA) fire = true; }
          let windy = false;
          if (this.airActive && this._airAt) { this._airAt(x, y, TMPV); windy = Math.abs(TMPV[0]) + Math.abs(TMPV[1]) > 2.5; }
          const suspended = air >= 2 || windy || (this.updated[i] === this.stamp && air >= 1);
          if (fire && suspended && Math.random() < 0.5) {
            this.dustBursts = (this.dustBursts || 0) + 1;
            this.explode(x, y, 6, 1200);
            continue;
          }
        }
        // Hydrogen: big fast blast
        // (handled by radius bump below)
      }
    }
  };
  const DUSTSET = new Set([EL.FLOUR, EL.SAWDUST, EL.COAL_DUST]);
  const TMPV = [0, 0];

  // Hydrogen detonations are bigger & faster
  const oExplode = P.explode;
  P.explode = function (cx, cy, radius, tempBoost = 1400, spawnMat = 0) {
    const m = (cx >= 0 && cy >= 0 && cx < this.w && cy < this.h) ? this.mat[cy * this.w + cx] : 0;
    if (m === EL.HYDROGEN || m === EL.LIQUID_H2) { radius = Math.max(radius, 8); tempBoost = Math.max(tempBoost, 1300); this.hydrogenBooms = (this.hydrogenBooms || 0) + 1; }
    return oExplode.call(this, cx, cy, radius, tempBoost, spawnMat);
  };

  // CO2 smothers oil / gas / greek fires too
  // (base CO2 only handles FIRE — extend via reaction wrapper)
  const oReact2 = P.stepReactions;
  P.stepReactions = function (x, y, i, id, el, ph) {
    if (id === EL.CO2) {
      const W = this.w;
      const nb = [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < W * this.h - W ? i + W : -1];
      for (const j of nb) {
        if (j < 0) continue;
        const t = this.mat[j];
        if (t === EL.GREEK_FIRE || t === EL.NAPALM || t === EL.PLASMA) { if (Math.random() < 0.5) { this.setCell(j % W, (j / W) | 0, EL.SMOKE, 0, 120); this.co2Smothered = (this.co2Smothered || 0) + 1; } }
        else if (t === EL.FIRE && Math.random() < 0.6) { this.mat[j] = EL.SMOKE; this.life[j] = 25; this.co2Smothered = (this.co2Smothered || 0) + 1; }
        else if ((t === EL.OIL || t === EL.PETROL) && this.temp[j] > 250) this.temp[j] -= 30;
      }
      if (this.life[i] === 0) this.life[i] = 900 + ((Math.random() * 600) | 0);
      if (--this.life[i] <= 1) { this.mat[i] = 0; return true; }
    }
    if (id === EL.CHLORINE) {
      if (this.life[i] === 0) this.life[i] = 1400 + ((Math.random() * 600) | 0);
      if (--this.life[i] <= 1) { this.mat[i] = 0; return true; }
    }
    return oReact2.call(this, x, y, i, id, el, ph);
  };

  // Liquid nitrogen colour: pale silver-white icy
  if (ELEMENTS[EL.SODIUM]) { ELEMENTS[EL.SODIUM].state = STATE_POWDER; }
  if (ELEMENTS[EL.LIQUID_N2]) ELEMENTS[EL.LIQUID_N2].color = [206, 216, 228];
  if (ELEMENTS[EL.BLEACH]) ELEMENTS[EL.BLEACH].color = [232, 224, 168];
  if (ELEMENTS[EL.FAN]) ELEMENTS[EL.FAN].desc = 'Starts OFF — wire to Battery/Switch to power ON! Blows a strong wind jet away from any wall behind it (otherwise to the right), pushing gases, smoke, powders, splashes & debris. Build wind tunnels!';
  if (ELEMENTS[EL.THERMITE]) ELEMENTS[EL.THERMITE].desc = 'Rusty-red iron-oxide powder. Ignite with Fire, Laser, Sparks or electricity: burns at 2500°C+ with amber-gold sparks, melting straight through Steel, Iron, Brick, Concrete & Hardened materials into Molten Iron.';
  if (ELEMENTS[EL.SODIUM]) ELEMENTS[EL.SODIUM].desc = 'Soft silvery metal. Fizzes, skitters and then explodes violently on Water, Salt Water or Acid, releasing Hydrogen, fire and a shockwave!';
  if (ELEMENTS[EL.MAGNESIUM]) ELEMENTS[EL.MAGNESIUM].desc = 'Bright silver-white metal. Ignites above 470°C into intense warm white-gold sparks and keeps burning even underwater, giving off Hydrogen bubbles & steam.';
  if (ELEMENTS[EL.RUST]) ELEMENTS[EL.RUST].desc = 'Flaky burnt-orange corroded iron. Forms when Iron/Steel touch Water (slowly) or Salt Water, Chlorine or Acid (fast). Brittle — crumbles under bullets, shockwaves or weight.';
})();
