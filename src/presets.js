// ============================================================================
// BUILT-IN SANDBOX SCENE PRESETS
// ============================================================================

const PRESETS = [
  {
    id: 'smelter',
    name: 'Gold & Iron Smelter',
    desc: 'Crucible furnace melting Gold & Iron into Auric Iron + hand-mix bowl.',
    build(eng) {
      eng.clear();
      const W = eng.w, H = eng.h;
      const rect = (x0, y0, x1, y1, id, ph = 0, t = null) => {
        for (let y = Math.max(0, y0 | 0); y <= Math.min(H - 1, y1 | 0); y++)
          for (let x = Math.max(0, x0 | 0); x <= Math.min(W - 1, x1 | 0); x++)
            eng.setCell(x, y, id, ph, t);
      };

      // Left bowl: Crucible pot with Gold & Iron ingots ready to Heat / Move-Mix / Cool by hand!
      const bx = (W * 0.25) | 0, by = (H * 0.62) | 0, bw = Math.min(46, (W * 0.22) | 0), bh = 36;
      rect(bx - bw, by, bx + bw, by + 5, EL.CRUCIBLE);
      rect(bx - bw, by - bh, bx - bw + 5, by + 5, EL.CRUCIBLE);
      rect(bx + bw - 5, by - bh, bx + bw, by + 5, EL.CRUCIBLE);
      // Gold on left, Iron on right inside the bowl
      rect(bx - bw + 7, by - 18, bx - 1, by - 1, EL.GOLD);
      rect(bx + 1, by - 18, bx + bw - 7, by - 1, EL.IRON);

      // Right furnace: Live automated Heater smelting Gold + Iron -> Auric Iron pouring onto Cooler!
      const fx = (W * 0.72) | 0, fy = (H * 0.48) | 0, fw = Math.min(40, (W * 0.19) | 0);
      rect(fx - fw, fy, fx + fw, fy + 4, EL.HEATER);
      rect(fx - fw - 4, fy - 34, fx - fw, fy + 5, EL.INSULATOR);
      rect(fx + fw, fy - 34, fx + fw + 4, fy + 5, EL.INSULATOR);
      // Leave a small drip spout in center of furnace
      rect(fx - 2, fy, fx + 2, fy + 4, 0);
      // Molten & heating Gold + Iron inside furnace
      rect(fx - fw + 2, fy - 20, fx - 1, fy - 2, EL.GOLD, 1, 1650);
      rect(fx + 1, fy - 20, fx + fw - 2, fy - 2, EL.IRON, 1, 1680);

      // Wire Battery -> Switch (ON) -> Heater so the automated smelter runs & can be toggled!
      const swX = Math.min(W - 8, fx + fw + 9);
      rect(fx + fw + 1, fy + 1, swX - 2, fy + 3, EL.WIRE);
      rect(swX - 1, fy + 1, swX + 2, fy + 4, EL.SWITCH);
      for (let sy = fy + 1; sy <= fy + 4; sy++)
        for (let sx = swX - 1; sx <= swX + 2; sx++)
          if (eng.inBounds(sx, sy) && eng.mat[sy * W + sx] === EL.SWITCH) eng.life[sy * W + sx] = 1;
      rect(swX + 3, fy + 1, Math.min(W - 2, swX + 6), fy + 4, EL.BATTERY);
      // Bridge wire across the Heater spout so both halves of Heater stay powered
      rect(fx - 3, fy + 5, fx + 3, fy + 6, EL.WIRE);
      rect(fx - 4, fy + 4, fx - 3, fy + 6, EL.WIRE);
      rect(fx + 3, fy + 4, fx + 4, fy + 6, EL.WIRE);

      // Cooler ingot mold below the spout (wired to its own Battery + Switch ON)
      const my = Math.min(H - 12, fy + 48);
      rect(fx - 34, my, fx + 34, my + 5, EL.COOLER);
      rect(fx - 34, my - 18, fx - 30, my + 5, EL.CRUCIBLE);
      rect(fx + 30, my - 18, fx + 34, my + 5, EL.CRUCIBLE);
      const cSwX = Math.min(W - 8, fx + 39);
      rect(fx + 35, my + 1, cSwX - 2, my + 3, EL.WIRE);
      rect(cSwX - 1, my + 1, cSwX + 2, my + 4, EL.SWITCH);
      for (let sy = my + 1; sy <= my + 4; sy++)
        for (let sx = cSwX - 1; sx <= cSwX + 2; sx++)
          if (eng.inBounds(sx, sy) && eng.mat[sy * W + sx] === EL.SWITCH) eng.life[sy * W + sx] = 1;
      rect(cSwX + 3, my + 1, Math.min(W - 2, cSwX + 6), my + 4, EL.BATTERY);
    }
  },
  {
    id: 'volcano',
    name: 'Volcano & Ocean',
    desc: 'Erupting Magma & Lava pouring into a deep Water ocean.',
    build(eng) {
      eng.clear();
      const W = eng.w, H = eng.h;
      const vx = (W * 0.30) | 0;
      const baseH = (H * 0.86) | 0;
      // Seabed & floor
      for (let x = 0; x < W; x++) {
        for (let y = baseH; y < H; y++) eng.setCell(x, y, EL.STONE);
      }
      // Ocean on right
      for (let x = (W * 0.45) | 0; x < W; x++) {
        for (let y = (H * 0.62) | 0; y < baseH; y++) eng.setCell(x, y, EL.WATER);
      }
      // Volcano cone on left
      for (let y = (H * 0.28) | 0; y < baseH; y++) {
        const progress = (y - (H * 0.28)) / (baseH - (H * 0.28));
        const halfW = (10 + progress * (W * 0.26)) | 0;
        for (let x = Math.max(0, vx - halfW); x <= Math.min(W - 1, vx + halfW); x++) {
          const dist = Math.abs(x - vx);
          if (dist < 6 + progress * 5) {
            eng.setCell(x, y, y < H * 0.45 ? EL.LAVA : EL.MAGMA);
          } else {
            eng.setCell(x, y, Math.random() < 0.7 ? EL.BASALT : EL.STONE);
          }
        }
      }
      // Lava clone at base of caldera for continuous eruption
      for (let x = vx - 4; x <= vx + 4; x++) {
        eng.setCell(x, baseH - 2, EL.CLONE);
        eng.cloneMat[(baseH - 2) * W + x] = EL.LAVA;
      }
      // Clouds overhead
      for (let x = (W * 0.52) | 0; x < (W * 0.88) | 0; x++) {
        for (let y = 10; y < 18; y++) if (Math.random() < 0.6) eng.setCell(x, y, EL.CLOUD);
      }
    }
  },
  {
    id: 'acidlab',
    name: 'Acid Chemistry Lab',
    desc: 'Aqua Regia over Gold, HF Acid over Glass, and HCl over Limestone.',
    build(eng) {
      eng.clear();
      const W = eng.w, H = eng.h;
      const rect = (x0, y0, x1, y1, id) => {
        for (let y = Math.max(0, y0 | 0); y <= Math.min(H - 1, y1 | 0); y++)
          for (let x = Math.max(0, x0 | 0); x <= Math.min(W - 1, x1 | 0); x++)
            eng.setCell(x, y, id);
      };

      const shelfY = (H * 0.44) | 0;
      const floorY = (H * 0.82) | 0;
      rect(0, floorY, W - 1, H - 1, EL.WALL);

      // 3 Beakers
      const xs = [(W * 0.20) | 0, (W * 0.50) | 0, (W * 0.80) | 0];
      const bw = Math.min(26, (W * 0.12) | 0);

      // Beaker 1: Glass holding Aqua Regia above a Gold ingot
      rect(xs[0] - bw, shelfY - 32, xs[0] - bw + 3, shelfY, EL.GLASS);
      rect(xs[0] + bw - 3, shelfY - 32, xs[0] + bw, shelfY, EL.GLASS);
      rect(xs[0] - bw, shelfY, xs[0] + bw, shelfY + 3, EL.GLASS);
      rect(xs[0] - bw + 4, shelfY - 24, xs[0] + bw - 4, shelfY - 1, EL.AQUA_REGIA);
      rect(xs[0] - bw, floorY - 16, xs[0] + bw, floorY - 1, EL.GOLD);

      // Beaker 2: Wall holding HF Acid above a Glass slab!
      rect(xs[1] - bw, shelfY - 32, xs[1] - bw + 3, shelfY, EL.WALL);
      rect(xs[1] + bw - 3, shelfY - 32, xs[1] + bw, shelfY, EL.WALL);
      rect(xs[1] - bw, shelfY, xs[1] + bw, shelfY + 3, EL.GLASS);
      rect(xs[1] - bw + 4, shelfY - 24, xs[1] + bw - 4, shelfY - 1, EL.HF_ACID);
      rect(xs[1] - bw, floorY - 16, xs[1] + bw, floorY - 1, EL.QUARTZ);

      // Beaker 3: Glass holding HCl Acid above Limestone & Iron
      rect(xs[2] - bw, shelfY - 32, xs[2] - bw + 3, shelfY, EL.GLASS);
      rect(xs[2] + bw - 3, shelfY - 32, xs[2] + bw, shelfY, EL.GLASS);
      rect(xs[2] - bw, shelfY, xs[2] + bw, shelfY + 3, EL.GLASS);
      rect(xs[2] - bw + 4, shelfY - 24, xs[2] + bw - 4, shelfY - 1, EL.HCL_ACID);
      rect(xs[2] - bw, floorY - 16, xs[2] - 1, floorY - 1, EL.LIMESTONE);
      rect(xs[2] + 1, floorY - 16, xs[2] + bw, floorY - 1, EL.IRON);
    }
  },
  {
    id: 'vault',
    name: 'Fuse & TNT Vault',
    desc: 'Concrete bunker packed with TNT, Gunpowder & a lit Fuse racing in!',
    build(eng) {
      eng.clear();
      const W = eng.w, H = eng.h;
      const rect = (x0, y0, x1, y1, id) => {
        for (let y = Math.max(0, y0 | 0); y <= Math.min(H - 1, y1 | 0); y++)
          for (let x = Math.max(0, x0 | 0); x <= Math.min(W - 1, x1 | 0); x++)
            eng.setCell(x, y, id);
      };
      const fy = (H * 0.80) | 0;
      rect(0, fy, W - 1, H - 1, EL.STONE);

      const vx = (W * 0.62) | 0, vw = Math.min(48, (W * 0.24) | 0), vh = 54;
      rect(vx - vw, fy - vh, vx + vw, fy - vh + 5, EL.CONCRETE);
      rect(vx - vw, fy - vh, vx - vw + 5, fy, EL.CONCRETE);
      rect(vx + vw - 5, fy - vh, vx + vw, fy, EL.CONCRETE);
      // Glass window on top
      rect(vx - 16, fy - vh, vx + 16, fy - vh + 5, EL.GLASS);

      // Inside: TNT + Gunpowder + Nitroglycerin
      rect(vx - vw + 8, fy - 24, vx - 4, fy - 1, EL.TNT);
      rect(vx + 4, fy - 24, vx + vw - 8, fy - 1, EL.GUNPOWDER);
      rect(vx - 12, fy - 38, vx + 12, fy - 26, EL.NITROGLYCERIN);

      // Fuse leading from left through a hole into the vault
      const fuseY = fy - 12;
      rect(vx - vw, fuseY - 2, vx - vw + 6, fuseY + 2, 0);
      for (let x = (W * 0.14) | 0; x <= vx - vw + 12; x++) {
        eng.setCell(x, fuseY, EL.FUSE);
        eng.setCell(x, fuseY + 1, EL.FUSE);
      }
      // Light the left end of the fuse!
      eng.setCell((W * 0.14) | 0, fuseY - 1, EL.FIRE, 0, 950);
      eng.temp[fuseY * W + ((W * 0.14) | 0)] = 600;
    }
  },
  {
    id: 'terrarium',
    name: 'Living Terrarium',
    desc: 'Soil, Water pool, sprouting Seeds, rain Clouds & busy Ants.',
    build(eng) {
      eng.clear();
      const W = eng.w, H = eng.h;
      const groundY = (H * 0.72) | 0;
      for (let x = 0; x < W; x++) {
        const wave = Math.round(Math.sin(x * 0.04) * 6);
        const gy = groundY + wave;
        for (let y = gy; y < H; y++) {
          eng.setCell(x, y, y > gy + 18 ? EL.STONE : EL.SOIL);
        }
      }
      // Water pond in the middle
      for (let x = (W * 0.36) | 0; x < (W * 0.64) | 0; x++) {
        for (let y = groundY - 4; y < groundY + 14; y++) {
          if (y < H - 4) eng.setCell(x, y, EL.WATER);
        }
      }
      // Seeds along the banks
      for (let k = 0; k < 10; k++) {
        const sx = ((W * (0.14 + k * 0.08)) | 0);
        if (sx < W * 0.35 || sx > W * 0.65) eng.setCell(sx, groundY - 12, EL.SEED);
      }
      // Rain clouds
      for (let x = (W * 0.15) | 0; x < (W * 0.85) | 0; x++) {
        for (let y = 12; y < 20; y++) if (Math.random() < 0.55) eng.setCell(x, y, EL.CLOUD);
      }
      // Ants & Sugar pile
      for (let k = 0; k < 12; k++) eng.setCell((W * 0.22 + k) | 0, groundY - 16, EL.ANT);
      for (let k = 0; k < 14; k++) eng.setCell((W * 0.78 + (k % 5)) | 0, groundY - 14 - (k / 5 | 0), EL.SUGAR);
    }
  },
  {
    id: 'circuit',
    name: 'Electric C4 & Bronze',
    desc: 'Copper wire circuit ready to spark C4 + Nichrome Bronze smelter.',
    build(eng) {
      eng.clear();
      const W = eng.w, H = eng.h;
      const rect = (x0, y0, x1, y1, id) => {
        for (let y = Math.max(0, y0 | 0); y <= Math.min(H - 1, y1 | 0); y++)
          for (let x = Math.max(0, x0 | 0); x <= Math.min(W - 1, x1 | 0); x++)
            eng.setCell(x, y, id);
      };
      const midY = (H * 0.60) | 0;
      // Left: Battery -> Nichrome coil under a Crucible with Copper & Tin -> Bronze!
      const lx = (W * 0.28) | 0;
      rect(lx - 26, midY + 4, lx + 26, midY + 9, EL.NICHROME);
      rect(lx - 32, midY + 4, lx - 27, midY + 9, EL.BATTERY);
      rect(lx - 28, midY - 26, lx - 24, midY + 4, EL.CRUCIBLE);
      rect(lx + 24, midY - 26, lx + 28, midY + 4, EL.CRUCIBLE);
      rect(lx - 23, midY - 14, lx - 1, midY + 3, EL.COPPER);
      rect(lx + 1, midY - 14, lx + 23, midY + 3, EL.TIN);

      // Right: Copper wire bridge leading into C4 + Methane chamber (tap Spark tool on left end!)
      const rx = (W * 0.72) | 0;
      rect(rx - 26, midY - 24, rx + 26, midY - 20, EL.WALL);
      rect(rx - 26, midY + 12, rx + 26, midY + 16, EL.WALL);
      rect(rx + 22, midY - 24, rx + 26, midY + 16, EL.WALL);
      rect(rx - 8, midY - 10, rx + 14, midY + 11, EL.C4);
      rect(rx - 22, midY - 18, rx - 10, midY + 10, EL.METHANE);
      // Copper trigger wire sticking out to the left
      rect(rx - 44, midY, rx - 8, midY + 2, EL.COPPER);
    }
  },
  {
    id: 'aquarium',
    name: 'Aquarium Ecosystem',
    desc: 'Glass tank with Sand & Gravel bed, Salt Water, Kelp, Coral, Algae, Plankton, scuttling Shrimp, swimming Fish & a hunting Shark!',
    build(eng) {
      eng.clear();
      const W = eng.w, H = eng.h;
      const x1 = Math.floor(W * 0.08), x2 = Math.floor(W * 0.92);
      const y1 = Math.floor(H * 0.22), y2 = Math.floor(H * 0.88);

      // Thick Glass aquarium tank
      for (let x = x1; x <= x2; x++) {
        for (let t = 0; t < 4; t++) eng.setCell(x, y2 - t, EL.GLASS);
      }
      for (let y = y1; y <= y2; y++) {
        for (let t = 0; t < 4; t++) {
          eng.setCell(x1 + t, y, EL.GLASS);
          eng.setCell(x2 - t, y, EL.GLASS);
        }
      }

      // Sand & Gravel substrate bed + decorative Stone reef rock
      const bedTop = y2 - 14;
      for (let x = x1 + 4; x <= x2 - 4; x++) {
        const hOff = Math.round(Math.sin(x * 0.09) * 2);
        for (let y = bedTop + hOff; y < y2 - 4; y++) {
          eng.setCell(x, y, (y > bedTop + hOff + 4 || (x + y) % 5 === 0) ? EL.GRAVEL : EL.SAND);
        }
      }
      // Small Stone mound on right for Coral
      const rx = Math.floor(W * 0.72);
      for (let dy = -6; dy <= 4; dy++) {
        for (let dx = -10; dx <= 10; dx++) {
          if (dx * dx * 0.35 + dy * dy <= 28) eng.setCell(rx + dx, bedTop + dy, EL.STONE);
        }
      }

      // Fill tank with Salt Water up to y1 + 8
      for (let y = y1 + 8; y < bedTop + 3; y++) {
        for (let x = x1 + 4; x <= x2 - 4; x++) {
          if (eng.mat[y * W + x] === 0) eng.setCell(x, y, EL.SALT_WATER);
        }
      }

      // Plant Kelp stalks on the left/center substrate
      const kelpXs = [Math.floor(W * 0.20), Math.floor(W * 0.27), Math.floor(W * 0.43), Math.floor(W * 0.56)];
      for (const kx of kelpXs) {
        for (let dy = 0; dy < 20; dy++) {
          const sway = Math.round(Math.sin(dy * 0.35) * 1.2);
          eng.setCell(kx + sway, bedTop - 2 - dy, EL.KELP);
        }
      }

      // Seed Coral on the Stone reef
      for (let dx = -5; dx <= 5; dx += 3) {
        for (let dy = 0; dy < 7; dy++) eng.setCell(rx + dx, bedTop - 7 - dy, EL.CORAL);
      }

      // Seed Algae tufts & drifting Plankton
      for (let k = 0; k < 22; k++) {
        const ax = x1 + 8 + ((Math.random() * (x2 - x1 - 16)) | 0);
        const ay = bedTop - 3 - ((Math.random() * 10) | 0);
        if (eng.mat[ay * W + ax] === EL.SALT_WATER) eng.setCell(ax, ay, EL.ALGAE);
      }
      for (let k = 0; k < 26; k++) {
        const px = x1 + 10 + ((Math.random() * (x2 - x1 - 20)) | 0);
        const py = y1 + 16 + ((Math.random() * (bedTop - y1 - 30)) | 0);
        if (eng.mat[py * W + px] === EL.SALT_WATER) eng.setCell(px, py, EL.PLANKTON);
      }

      // Add 5 well-spaced bottom-dwelling Shrimp along the seabed
      const tankSpan = (x2 - x1) - 24;
      for (let k = 0; k < 5; k++) {
        const sx = x1 + 12 + Math.floor(((k + 0.5) / 5) * tankSpan);
        const sy = bedTop - 5;
        eng.setCell(sx, sy, EL.SHRIMP);
        eng.dir[sy * W + sx] = k & 1;
      }

      // Add 9 well-spaced multi-pixel swimming Fish across mid/lower tank
      const fishPositions = [
        [0.18, 0.42], [0.30, 0.56], [0.42, 0.46],
        [0.54, 0.62], [0.66, 0.50], [0.78, 0.44],
        [0.26, 0.68], [0.48, 0.72], [0.74, 0.64],
      ];
      const waterTop = y1 + 14;
      const waterSpan = Math.max(24, (bedTop - 8) - waterTop);
      for (let k = 0; k < fishPositions.length; k++) {
        const fx = x1 + 10 + Math.floor(fishPositions[k][0] * (x2 - x1 - 20));
        const fy = waterTop + Math.floor(fishPositions[k][1] * waterSpan);
        eng.setCell(fx, fy, EL.FISH);
        eng.dir[fy * W + fx] = k & 1;
      }

      // Add 1 apex Shark cruising the upper-mid tank!
      const sharkX = Math.floor((x1 + x2) * 0.45);
      const sharkY = waterTop + Math.floor(waterSpan * 0.22);
      eng.setCell(sharkX, sharkY, EL.SHARK);
      eng.dir[sharkY * W + sharkX] = 0;
    }
  },
];

// ==================== v2.4 PRESETS: Testing Range & Mini City ====================
PRESETS.push(
  {
    id: 'range',
    name: 'Testing Range',
    desc: 'Wired Auto-Turret & Remote C4 on Switches (tap to unleash!), glass tank, brick bunker & 3 Dummies.',
    build(eng) {
      eng.clear();
      const W = eng.w, H = eng.h;
      const rect = (x0, y0, x1, y1, id) => {
        for (let y = Math.max(0, y0 | 0); y <= Math.min(H - 1, y1 | 0); y++)
          for (let x = Math.max(0, x0 | 0); x <= Math.min(W - 1, x1 | 0); x++) eng.setCell(x, y, id);
      };
      const g = H - 14;
      rect(0, g, W - 1, H - 1, EL.STONE);
      rect(0, g - 2, W - 1, g - 1, EL.SAND);
      // Turret circuit: Battery -> Red Wire -> Switch -> Red Wire -> Turret (on a brick stand)
      const ty = g - 26;
      rect(2, ty - 3, 6, ty + 3, EL.BATTERY);
      rect(7, ty - 1, 12, ty, EL.WIRE);
      rect(13, ty - 3, 18, ty + 3, EL.SWITCH);
      rect(19, ty - 1, 22, ty, EL.WIRE);
      rect(23, ty - 3, 27, ty + 2, EL.TURRET);
      rect(2, ty + 4, 27, g - 3, EL.BRICK);
      // Glass water tank
      const gx0 = (W * 0.30) | 0, gx1 = (W * 0.44) | 0;
      rect(gx0, g - 30, gx0 + 1, g - 3, EL.GLASS);
      rect(gx1 - 1, g - 30, gx1, g - 3, EL.GLASS);
      rect(gx0, g - 4, gx1, g - 3, EL.GLASS);
      rect(gx0 + 2, g - 24, gx1 - 2, g - 5, EL.WATER);
      // Brick bunker
      const bx0 = (W * 0.52) | 0, bx1 = (W * 0.86) | 0, by0 = g - 44;
      rect(bx0, by0, bx1, g - 3, EL.BRICK);
      rect(bx0 + 4, by0 + 5, bx1 - 4, g - 3, 0);
      // Remote C4 against the back wall, Blue Wire out through the roof to Switch 2 + Battery 2
      rect(bx1 - 12, g - 10, bx1 - 5, g - 3, EL.REMOTE_C4);
      rect(bx1 - 9, by0 + 5, bx1 - 8, g - 11, EL.BLUE_WIRE);
      rect(bx1 - 9, by0 - 1, bx1 - 8, by0 + 4, EL.BLUE_WIRE);
      rect(bx1 - 9, by0 - 3, W - 12, by0 - 2, EL.BLUE_WIRE);
      rect(W - 11, by0 - 6, W - 7, by0 + 1, EL.SWITCH);
      rect(W - 6, by0 - 3, W - 5, by0 - 2, EL.BLUE_WIRE);
      rect(W - 4, by0 - 6, W - 2, by0 + 1, EL.BATTERY);
      rect(W - 11, by0 + 2, W - 2, g - 3, EL.STONE);
      // 3 Dummies: two inside, one on the roof
      eng.spawnDummy(bx0 + 10, g - 4);
      eng.spawnDummy(bx0 + 26, g - 4);
      eng.spawnDummy(bx0 + 14, by0 - 1);
    }
  },
  {
    id: 'city',
    name: 'Mini City',
    desc: 'Destructible pixel skyline: towers, fuel depot, bridge over a harbor & 6 Dummies. Bring the Meteor & Nuke!',
    build(eng) {
      eng.clear();
      const W = eng.w, H = eng.h;
      const rect = (x0, y0, x1, y1, id, t = null) => {
        for (let y = Math.max(0, y0 | 0); y <= Math.min(H - 1, y1 | 0); y++)
          for (let x = Math.max(0, x0 | 0); x <= Math.min(W - 1, x1 | 0); x++) eng.setCell(x, y, id, 0, t);
      };
      const g = H - 16;
      rect(0, g, W - 1, H - 1, EL.STONE);
      rect(0, g, W - 1, g + 2, EL.ASPHALT);
      // Harbor / river
      const rx0 = (W * 0.42) | 0, rx1 = (W * 0.58) | 0;
      rect(rx0, g, rx1, H - 4, 0);
      rect(rx0, H - 6, rx1, H - 4, EL.SAND);
      rect(rx0, g + 4, rx1, H - 7, EL.WATER);
      for (let k = 0; k < 4; k++) { const fx = rx0 + 5 + k * (((rx1 - rx0 - 10) / 3) | 0); eng.setCell(fx, g + 7 + (k % 2) * 3, EL.FISH); }
      // Steel bridge with arch supports
      rect(rx0 - 2, g - 2, rx1 + 2, g - 1, EL.STEEL);
      for (let x = rx0 + 4; x <= rx1 - 4; x += 6) rect(x, g, x, g + 3, EL.STEEL);
      // Buildings
      const tower = (x0, w, h, kind) => {
        const top = g - h;
        if (kind === 'glass') {
          rect(x0, top, x0 + w - 1, g - 1, EL.GLASS);
          for (let y = top; y < g; y += 6) rect(x0, y, x0 + w - 1, y, EL.STEEL);
          rect(x0, top, x0, g - 1, EL.STEEL); rect(x0 + w - 1, top, x0 + w - 1, g - 1, EL.STEEL);
          rect(x0 + (w >> 1), top - 6, x0 + (w >> 1), top - 1, EL.STEEL);
        } else {
          const m = kind === 'stone' ? EL.STONE : EL.BRICK;
          rect(x0, top, x0 + w - 1, g - 1, m);
          // lit amber lamp windows (wired from a hidden battery in the basement)
          let lampRows = [];
          for (let y = top + 3; y < g - 4; y += 5) { lampRows.push(y); for (let x = x0 + 2; x < x0 + w - 2; x += 3) rect(x, y, x + 1, y + 1, EL.LAMP); rect(x0 + 2, y, x0 + w - 3, y, EL.LAMP); }
          rect(x0 + 1, top + 3, x0 + 1, g - 3, EL.WIRE);
          rect(x0 + 1, g - 2, x0 + 2, g - 1, EL.BATTERY);
        }
      };
      const L = [
        [2, 16, 46, 'brick'], [20, 14, 74, 'glass'], [36, 12, 34, 'stone'], [50, 14, 58, 'brick'],
      ];
      const scale = (rx0 - 4) / 66;
      for (const [x, w, h, k] of L) tower((x * scale) | 0, Math.max(9, (w * scale) | 0), Math.min(g - 30, h), k);
      const R = [[2, 14, 66, 'glass'], [18, 12, 40, 'brick'], [32, 16, 86, 'glass']];
      const scaleR = (W - rx1 - 30) / 50;
      for (const [x, w, h, k] of R) tower(rx1 + 4 + ((x * scaleR) | 0), Math.max(9, (w * scaleR) | 0), Math.min(g - 30, h), k);
      // Fuel depot: steel tank with Oil + Propane at the far right
      const fx0 = W - 24, fx1 = W - 3;
      rect(fx0, g - 22, fx1, g - 1, EL.STEEL);
      rect(fx0 + 2, g - 20, fx1 - 2, g - 2, EL.OIL);
      rect(fx0 + 2, g - 20, fx1 - 2, g - 15, EL.PROPANE);
      // 6 Dummies: street, bridge & rooftops
      const dx = [(rx0 * 0.3) | 0, (rx0 * 0.75) | 0, (rx0 + rx1) >> 1, rx1 + 8];
      eng.spawnDummy(4 + ((L[0][0] * scale) | 0) + 6, g - 47);
      eng.spawnDummy((rx0 + rx1) >> 1, g - 3);
      eng.spawnDummy(rx0 + 3, g - 3);
      eng.spawnDummy(fx0 - 4, g - 1);
      eng.spawnDummy(rx1 + 10 + ((18 * scaleR) | 0), g - 41);
      eng.spawnDummy(((36 * scale) | 0) + 5, g - 35);
    }
  }
);


// ==================== v2.6 PRESET: Wind & Chem Lab ====================
PRESETS.push({
  id: 'windlab',
  name: 'Wind & Chem Lab',
  desc: 'Wired Fan wind tunnel with a glass target wall, Thermite over Steel, Sodium over Water, Bleach + Ammonia tanks & a Wet Concrete mold. Flip the Switch!',
  build(eng) {
    eng.clear();
    const W = eng.w, H = eng.h;
    const rect = (x0, y0, x1, y1, id, t = null) => {
      for (let y = Math.max(0, Math.round(y0)); y <= Math.min(H - 1, Math.round(y1)); y++)
        for (let x = Math.max(0, Math.round(x0)); x <= Math.min(W - 1, Math.round(x1)); x++) eng.setCell(x, y, id, 0, t);
    };
    const box = (x0, y0, x1, y1, id) => { rect(x0, y0, x1, y0, id); rect(x0, y1, x1, y1, id); rect(x0, y0, x0, y1, id); rect(x1, y0, x1, y1, id); };
    const g = H - 8;
    rect(0, g, W - 1, H - 1, EL.STONE);
    // ---- Wind tunnel (upper half): fan backed by wall, glass target wall, switch + battery ----
    const ty0 = Math.round(H * 0.12), ty1 = Math.round(H * 0.40);
    rect(2, ty0, W - 3, ty0, EL.STEEL);          // tunnel ceiling
    rect(2, ty1, W - 3, ty1, EL.STEEL);          // tunnel floor
    rect(2, ty0, 2, ty1, EL.STEEL);              // back wall
    rect(3, ty0 + 1, 4, ty1 - 1, EL.FAN);        // fan bank against back wall -> blows right
    const gx = Math.round(W * 0.62);
    rect(gx, ty0 + 1, gx, ty1 - 1, EL.GLASS);    // glass target wall
    rect(gx + 1, ty1 - 3, Math.round(W * 0.85), ty1 - 1, EL.SAND);
    if (eng.spawnDummy) { eng.spawnDummy(Math.round(W * 0.40), ty1 - 1); eng.spawnDummy(Math.round(W * 0.48), ty1 - 1); }
    // wiring under the tunnel floor: battery -> switch -> fan
    rect(3, ty1 + 1, 3, ty1 + 3, EL.WIRE);
    eng.setCell(4, ty1 + 3, EL.BATTERY);
    eng.setCell(5, ty1 + 3, EL.SWITCH);
    rect(6, ty1 + 3, 9, ty1 + 3, EL.WIRE);
    rect(9, ty1 + 1, 9, ty1 + 3, EL.WIRE);
    eng.setCell(9, ty1 + 1, EL.VACUUM);
    // ---- Chemistry bench (lower half) ----
    const by = g - 1;
    const cw = Math.round(W / 5);
    // Thermite over steel plate
    rect(4, by - 1, cw - 3, by, EL.STEEL);
    rect(6, by - 4, cw - 5, by - 2, EL.THERMITE);
    // Sodium on a stand above a water tank
    const s0 = cw + 2, s1 = cw * 2 - 2;
    box(s0, by - 12, s1, by, EL.GLASS);
    rect(s0 + 1, by - 6, s1 - 1, by - 1, EL.WATER);
    rect(s0 + 3, by - 11, s1 - 3, by - 10, EL.SODIUM);
    // Bleach | Ammonia tanks side by side with a thin glass divider
    const b0 = cw * 2 + 2, b1 = cw * 3 - 2, mid = Math.round((b0 + b1) / 2);
    box(b0, by - 14, b1, by, EL.GLASS);
    rect(mid, by - 13, mid, by - 1, EL.GLASS);
    rect(b0 + 1, by - 9, mid - 1, by - 1, EL.BLEACH);
    rect(mid + 1, by - 9, b1 - 1, by - 1, EL.LIQ_AMMONIA);
    // Liquid nitrogen + dry ice over water
    const n0 = cw * 3 + 2, n1 = cw * 4 - 2;
    box(n0, by - 12, n1, by, EL.GLASS);
    rect(n0 + 1, by - 5, n1 - 1, by - 1, EL.WATER);
    rect(n0 + 2, by - 11, n1 - 2, by - 9, EL.LIQUID_N2);
    rect(n0 + 2, by - 7, n0 + 4, by - 6, EL.DRY_ICE);
    // Wet concrete mold
    const c0 = cw * 4 + 2, c1 = W - 4;
    box(c0, by - 12, c1, by, EL.BRICK);
    rect(c0 + 1, by - 7, c1 - 1, by - 1, EL.WET_CONCRETE);
    rect(c1 - 3, by - 11, c1 - 1, by - 9, EL.MAGNESIUM);
  }
});

// ==================== v2.7 DESTRUCTIBLE BLUEPRINTS ====================
PRESETS.push(
  {
    id: 'nuclearplant',
    name: 'Nuclear Power Plant',
    desc: 'Working Uranium reactor with Graphite control rods, Water cooling, Steam chimney & Turbines wired to Lamps. Erase the Graphite rods for a real Corium meltdown!',
    build(eng) {
      eng.clear();
      const W = eng.w, H = eng.h;
      const rect = (x0, y0, x1, y1, id, t = null) => {
        for (let y = Math.max(0, Math.round(y0)); y <= Math.min(H - 1, Math.round(y1)); y++)
          for (let x = Math.max(0, Math.round(x0)); x <= Math.min(W - 1, Math.round(x1)); x++) eng.setCell(x, y, id, 0, t);
      };
      const g = H - 8;
      rect(0, g, W - 1, H - 1, EL.STONE);
      // Containment foundation
      const cx = Math.round(W * 0.44);
      const rw = Math.min(34, Math.round(W * 0.22));
      const rx0 = cx - rw, rx1 = cx + rw;
      const ry0 = Math.max(24, g - 56), ry1 = g - 1;
      // Thick Concrete outer dome & Steel inner vessel
      rect(rx0 - 4, ry0 - 6, rx1 + 4, ry1, EL.CONCRETE);
      rect(rx0 - 1, ry0 - 3, rx1 + 1, ry1 - 2, EL.STEEL);
      // Hollow interior
      rect(rx0 + 1, ry0 - 1, rx1 - 1, ry1 - 4, 0);
      // Steam chimney opening at top center
      const ch0 = cx - 8, ch1 = cx + 8;
      rect(ch0, ry0 - 18, ch1, ry0 - 1, 0);
      rect(ch0 - 2, ry0 - 22, ch0 - 1, ry0 - 2, EL.STEEL);
      rect(ch1 + 1, ry0 - 22, ch1 + 2, ry0 - 2, EL.STEEL);
      // Water cooling chamber filling lower 65% of vessel
      const waterTop = ry0 + 18;
      rect(rx0 + 1, waterTop, rx1 - 1, ry1 - 4, EL.WATER, 55);
      // Alternating Uranium fuel rods & Graphite control rods
      const fuelTop = waterTop + 5, fuelBot = ry1 - 6;
      for (let rx = rx0 + 6; rx <= rx1 - 6; rx += 7) {
        rect(rx, fuelTop, rx + 2, fuelBot, EL.URANIUM, 320);
        if (rx + 4 <= rx1 - 6) {
          rect(rx + 4, fuelTop - 4, rx + 5, fuelBot, EL.GRAPHITE, 80);
        }
      }
      // Turbine bank across the steam chimney
      rect(ch0, ry0 - 16, ch1, ry0 - 14, EL.TURBINE);
      // Control tower to the right with Red Wire & Lamps powered by the Turbines!
      const tx0 = rx1 + 10, tx1 = Math.min(W - 6, tx0 + 28);
      rect(tx0, g - 28, tx1, g - 1, EL.CONCRETE);
      rect(tx0 + 2, g - 26, tx1 - 2, g - 3, 0);
      rect(tx0 + 4, g - 18, tx1 - 4, g - 16, EL.GLASS);
      // Wire from Turbine bank -> control tower Lamps
      rect(ch1 + 1, ry0 - 15, tx0 + 4, ry0 - 15, EL.WIRE);
      rect(tx0 + 4, ry0 - 15, tx0 + 4, g - 29, EL.WIRE);
      rect(tx0 + 4, g - 29, tx1 - 4, g - 29, EL.WIRE);
      rect(tx0 + 4, g - 31, tx1 - 4, g - 30, EL.LAMP);
      // Pre-seed steam + initial neutrons so the reactor & turbines come alive immediately
      rect(ch0 + 1, ry0 - 12, ch1 - 1, ry0 - 3, EL.STEAM, 145);
      if (eng.spawnNeutron) {
        for (let k = 0; k < 18; k++) eng.spawnNeutron(cx + (Math.random() - 0.5) * rw, fuelTop + 6);
      }
      if (eng.spawnDummy) {
        eng.spawnDummy(tx0 + 8, g - 4);
        eng.spawnDummy(tx1 - 6, g - 4);
      }
    }
  },
  {
    id: 'bankvault',
    name: 'Bank Vault',
    desc: 'Multi-layered Concrete, thick Steel & Hardened vault packed with Gold bars, Laser + Prism/Mirror security grid & guards. Crack it with Thermite, Bunker Buster or Plasma Cutter!',
    build(eng) {
      eng.clear();
      const W = eng.w, H = eng.h;
      const rect = (x0, y0, x1, y1, id, t = null) => {
        for (let y = Math.max(0, Math.round(y0)); y <= Math.min(H - 1, Math.round(y1)); y++)
          for (let x = Math.max(0, Math.round(x0)); x <= Math.min(W - 1, Math.round(x1)); x++) eng.setCell(x, y, id, 0, t);
      };
      const g = H - 8;
      rect(0, g, W - 1, H - 1, EL.STONE);
      const vx0 = Math.round(W * 0.34), vx1 = Math.round(W * 0.86);
      const vy0 = Math.max(20, g - 62), vy1 = g - 1;
      // Outer Concrete shell
      rect(vx0, vy0, vx1, vy1, EL.CONCRETE);
      // Middle thick Steel layer
      rect(vx0 + 4, vy0 + 4, vx1 - 4, vy1 - 3, EL.STEEL);
      // Inner Hardened Steel armor ring
      rect(vx0 + 8, vy0 + 8, vx1 - 8, vy1 - 6, EL.STEEL);
      if (eng.trait) {
        for (let y = vy0 + 8; y <= vy1 - 6; y++)
          for (let x = vx0 + 8; x <= vx1 - 8; x++) eng.trait[y * W + x] = TRAIT_HARDEN;
      }
      // Hollow vault room
      rect(vx0 + 11, vy0 + 11, vx1 - 11, vy1 - 9, 0);
      // Stacked Gold & Silver bullion bars inside
      const floorY = vy1 - 9;
      for (let bx = vx0 + 15; bx <= vx1 - 21; bx += 10) {
        rect(bx, floorY - 5, bx + 7, floorY - 1, EL.GOLD);
        rect(bx + 1, floorY - 10, bx + 6, floorY - 6, EL.GOLD);
        rect(bx + 2, floorY - 14, bx + 5, floorY - 11, EL.SILVER);
      }
      // Laser Optics security grid outside the vault (Battery -> Switch -> Laser -> Prism -> Solar Panel -> Lamps)
      const lx = Math.max(8, vx0 - 38), ly = vy0 + 18;
      eng.setCell(lx - 2, ly, EL.BATTERY);
      eng.setCell(lx - 1, ly, EL.WIRE);
      eng.setCell(lx, ly, EL.LASER);
      // Prism in the beam path splits into 3 colored security beams!
      rect(lx + 14, ly - 1, lx + 16, ly + 1, EL.PRISM);
      // Solar Panel + Lamp receiver on the outer vault wall
      rect(vx0 - 2, ly - 3, vx0 - 1, ly + 3, EL.SOLAR_PANEL);
      rect(vx0 - 2, ly - 6, vx0 - 1, ly - 4, EL.LAMP);
      // Lens turret on top
      const topY = vy0 - 6;
      if (topY > 6) {
        eng.setCell(vx0 + 2, topY, EL.BATTERY);
        eng.setCell(vx0 + 3, topY, EL.WIRE);
        eng.setCell(vx0 + 4, topY, EL.LASER);
        rect(vx0 + 14, topY - 1, vx0 + 16, topY + 1, EL.LENS);
      }
      if (eng.spawnDummy) {
        eng.spawnDummy(Math.max(10, vx0 - 14), g - 2);
        eng.spawnDummy(vx0 + 18, floorY - 16);
      }
    }
  },
  {
    id: 'hydrodam',
    name: 'Hydro Dam',
    desc: 'Giant deep Water reservoir held back by a tall Concrete dam with Turbines wired to Lamps & a downstream village. Generate clean hydro power — or blow the dam for a massive flood!',
    build(eng) {
      eng.clear();
      const W = eng.w, H = eng.h;
      const rect = (x0, y0, x1, y1, id, t = null) => {
        for (let y = Math.max(0, Math.round(y0)); y <= Math.min(H - 1, Math.round(y1)); y++)
          for (let x = Math.max(0, Math.round(x0)); x <= Math.min(W - 1, Math.round(x1)); x++) eng.setCell(x, y, id, 0, t);
      };
      const g = H - 8;
      rect(0, g, W - 1, H - 1, EL.STONE);
      const damX = Math.round(W * 0.48);
      const damTop = Math.max(16, Math.round(H * 0.22));
      // Left retaining wall & deep Water reservoir
      rect(0, damTop - 4, 3, g - 1, EL.STONE);
      // Sloped Concrete dam wall (wider at the base)
      for (let y = damTop; y < g; y++) {
        const frac = (y - damTop) / Math.max(1, g - damTop);
        const thick = 6 + Math.round(frac * 14);
        rect(damX, y, damX + thick, y, EL.CONCRETE);
      }
      // Fill deep reservoir with Water
      rect(4, damTop + 4, damX - 1, g - 1, EL.WATER);
      // Sluice tunnel through the base of the dam with Turbines directly in the flow!
      const slY0 = g - 10, slY1 = g - 6;
      rect(damX, slY0, damX + 20, slY1, EL.WATER);
      rect(damX + 8, slY0, damX + 12, slY1, EL.TURBINE);
      // Blue Wire up the dam face to a powerhouse Lamp strip on top of the dam!
      rect(damX + 10, damTop - 2, damX + 10, slY0 - 1, EL.BLUE_WIRE);
      rect(damX + 2, damTop - 4, damX + 12, damTop - 2, EL.LAMP);
      // Downstream village: 2 cozy Wood & Brick houses + Test Dummies
      const h1 = Math.min(W - 34, damX + 34);
      const buildHouse = (hx, hw, hh) => {
        if (hx + hw >= W - 2) return;
        rect(hx, g - hh, hx + hw, g - 1, EL.BRICK);
        rect(hx + 2, g - hh + 2, hx + hw - 2, g - 2, 0);
        rect(hx + 4, g - hh + 4, hx + 7, g - hh + 7, EL.GLASS);
        rect(hx - 1, g - hh - 2, hx + hw + 1, g - hh - 1, EL.WOOD);
      };
      buildHouse(h1, 18, 16);
      buildHouse(h1 + 24, 20, 20);
      if (eng.spawnDummy) {
        eng.spawnDummy(h1 + 8, g - 3);
        eng.spawnDummy(h1 + 22, g - 2);
        eng.spawnDummy(Math.min(W - 10, h1 + 34), g - 3);
      }
    }
  },
  {
    id: 'castlesiege',
    name: 'Castle Siege',
    desc: 'Medieval Stone castle with battlements, Wooden gate, hanging Oil cauldrons, lit Wax/Wick torches, Gunpowder cellar & defenders. Test Cluster Bombs, Bunker Busters or Grey Goo!',
    build(eng) {
      eng.clear();
      const W = eng.w, H = eng.h;
      const rect = (x0, y0, x1, y1, id, t = null) => {
        for (let y = Math.max(0, Math.round(y0)); y <= Math.min(H - 1, Math.round(y1)); y++)
          for (let x = Math.max(0, Math.round(x0)); x <= Math.min(W - 1, Math.round(x1)); x++) eng.setCell(x, y, id, 0, t);
      };
      const g = H - 8;
      rect(0, g, W - 1, H - 1, EL.SOIL);
      rect(0, g + 3, W - 1, H - 1, EL.STONE);
      const cx0 = Math.round(W * 0.24), cx1 = Math.round(W * 0.86);
      const wallH = Math.min(48, Math.round(H * 0.34));
      const topY = g - wallH;
      // Outer castle walls (left gatehouse + right keep)
      rect(cx0, topY, cx0 + 10, g - 1, EL.STONE);
      // Wooden drawbridge gate arch
      rect(cx0 + 2, g - 18, cx0 + 8, g - 1, EL.WOOD);
      // Crenellations on left wall
      for (let x = cx0; x <= cx0 + 10; x += 4) rect(x, topY - 4, x + 1, topY - 1, EL.STONE);
      // Hanging Oil cauldron on outer parapet
      rect(cx0 - 4, topY + 2, cx0 - 1, topY + 6, EL.IRON);
      rect(cx0 - 3, topY + 2, cx0 - 2, topY + 4, EL.OIL);
      // Courtyard floor & Gunpowder cellar underneath
      rect(cx0 + 11, g - 1, cx1 - 1, g - 1, EL.BRICK);
      rect(cx0 + 20, g + 1, cx0 + 36, g + 4, EL.GUNPOWDER);
      // Tall medieval Keep on the right
      const kx0 = Math.round((cx0 + cx1) * 0.52), kx1 = cx1;
      const kTop = Math.max(12, topY - 22);
      rect(kx0, kTop, kx1, g - 1, EL.STONE);
      rect(kx0 + 4, kTop + 4, kx1 - 4, g - 2, 0);
      // Wooden floors inside keep
      const midY = Math.round((kTop + g) * 0.5);
      rect(kx0 + 4, midY, kx1 - 4, midY + 1, EL.WOOD);
      // Battlements on keep
      for (let x = kx0; x <= kx1; x += 5) rect(x, kTop - 4, x + 2, kTop - 1, EL.STONE);
      // Lit Wax + Wick candle torches on battlements & courtyard!
      const placeTorch = (tx, ty) => {
        rect(tx - 1, ty - 4, tx + 1, ty, EL.WAX);
        rect(tx, ty - 7, tx, ty - 4, EL.WICK);
        eng.setCell(tx, ty - 8, EL.FIRE, 0, 620);
      };
      placeTorch(cx0 + 5, topY - 1);
      placeTorch(kx0 + 6, kTop - 1);
      placeTorch(kx1 - 6, kTop - 1);
      // Defenders
      if (eng.spawnDummy) {
        eng.spawnDummy(cx0 + 5, topY - 2);
        eng.spawnDummy(cx0 + 26, g - 3);
        eng.spawnDummy(kx0 + 12, midY - 2);
        eng.spawnDummy(kx0 + 14, kTop - 2);
      }
    }
  },
  {
    id: 'alchemylab',
    name: 'Alchemy & Reactions Lab',
    desc: '7 ready-to-play chemistry & physics bays: Electrolysis tank (flip Switch!), Elephant Toothpaste, Carbon Snake, underwater White Phosphorus, levitating Superconductor, climbing Liquid Helium & Thermochromic heat wall!',
    build(eng) {
      eng.clear();
      const W = eng.w, H = eng.h;
      const rect = (x0, y0, x1, y1, id, t = null) => {
        for (let y = Math.max(0, Math.round(y0)); y <= Math.min(H - 1, Math.round(y1)); y++)
          for (let x = Math.max(0, Math.round(x0)); x <= Math.min(W - 1, Math.round(x1)); x++) eng.setCell(x, y, id, 0, t);
      };
      const glassCup = (x0, y0, x1, y1) => {
        rect(x0, y0, x0 + 1, y1, EL.GLASS);
        rect(x1 - 1, y0, x1, y1, EL.GLASS);
        rect(x0, y1 - 1, x1, y1, EL.GLASS);
      };

      const floorY = H - 6;
      const midY = Math.round(H * 0.50);
      // Lab floor & upper shelf
      rect(0, floorY, W - 1, H - 1, EL.WALL);
      rect(4, midY, W - 5, midY + 2, EL.CONCRETE);

      // ---- TOP ROW (above midY): 4 Bays ----
      const bw = Math.floor((W - 24) / 4);
      // Bay 1: Electrolysis Chamber (Water + Battery + Switch + Red/Blue Wire electrodes!)
      const b1x = 6;
      glassCup(b1x, midY - 28, b1x + bw - 4, midY - 1);
      rect(b1x + 2, midY - 16, b1x + bw - 6, midY - 3, EL.WATER);
      rect(b1x + 4, midY - 24, b1x + 4, midY - 6, EL.WIRE);
      rect(b1x + bw - 8, midY - 24, b1x + bw - 8, midY - 6, EL.BLUE_WIRE);
      rect(b1x + 3, midY - 32, b1x + 6, midY - 29, EL.BATTERY);
      rect(b1x + 4, midY - 28, b1x + 4, midY - 25, EL.SWITCH);
      // Turn the switch ON initially so electrolysis bubbles immediately!
      for (let sy = midY - 28; sy <= midY - 25; sy++) eng.life[sy * W + (b1x + 4)] = 1;

      // Bay 2: Elephant Toothpaste Beaker (Peroxide + Soap Foam + Potassium catalyst!)
      const b2x = b1x + bw + 4;
      glassCup(b2x, midY - 26, b2x + bw - 4, midY - 1);
      rect(b2x + 2, midY - 12, b2x + bw - 6, midY - 3, EL.PEROXIDE);
      rect(b2x + 2, midY - 16, b2x + bw - 6, midY - 13, EL.SOAP_FOAM);
      rect(b2x + Math.floor(bw / 2) - 3, midY - 20, b2x + Math.floor(bw / 2), midY - 18, EL.POTASSIUM);

      // Bay 3: Carbon Snake Beaker (Sugar + Sulfuric Acid!)
      const b3x = b2x + bw + 4;
      glassCup(b3x, midY - 26, b3x + bw - 4, midY - 1);
      rect(b3x + 2, midY - 10, b3x + bw - 6, midY - 3, EL.SUGAR);
      rect(b3x + 4, midY - 15, b3x + bw - 8, midY - 11, EL.SULFURIC_ACID);

      // Bay 4: White Phosphorus safely submerged underwater!
      const b4x = b3x + bw + 4;
      glassCup(b4x, midY - 26, Math.min(W - 6, b4x + bw - 4), midY - 1);
      const b4r = Math.min(W - 8, b4x + bw - 6);
      rect(b4x + 2, midY - 20, b4r, midY - 3, EL.WATER);
      rect(b4x + 5, midY - 8, Math.max(b4x + 7, b4r - 3), midY - 3, EL.WHITE_PHOSPHORUS);

      // ---- BOTTOM ROW (above floorY): 3 Bays ----
      const bbW = Math.floor((W - 20) / 3);
      // Bay 5: Quantum Superconductor levitating over a Magnet (chilled at -180°C)!
      const b5x = 8;
      rect(b5x + 6, floorY - 6, b5x + bbW - 10, floorY - 1, EL.MAGNET);
      rect(b5x + 8, floorY - 19, b5x + bbW - 12, floorY - 16, EL.SUPERCONDUCTOR, -180);
      // Small Liquid N2 reserve beside it
      glassCup(b5x, floorY - 14, b5x + 5, floorY - 1);
      rect(b5x + 2, floorY - 10, b5x + 3, floorY - 3, EL.LIQUID_N2, -196);

      // Bay 6: Liquid Helium Superfluid Cup (watch it creep up walls & over the rim!)
      const b6x = b5x + bbW + 4;
      glassCup(b6x + 6, floorY - 22, b6x + bbW - 10, floorY - 1);
      rect(b6x + 8, floorY - 16, b6x + bbW - 12, floorY - 3, EL.LIQ_HELIUM, -269);

      // Bay 7: Thermochromic Heat-Gauge Wall between Cooler & Heater!
      const b7x = b6x + bbW + 4;
      const b7r = Math.min(W - 6, b7x + bbW - 4);
      const tTop = floorY - 28;
      // Left Cooler, middle Thermochromic Wall, right Heater
      rect(b7x, tTop, b7x + 3, floorY - 1, EL.COOLER, -80);
      rect(b7x + 4, tTop, b7r - 4, floorY - 1, EL.THERMO_BLOCK, 22);
      rect(b7r - 3, tTop, b7r, floorY - 1, EL.HEATER, 650);
    }
  }

);
