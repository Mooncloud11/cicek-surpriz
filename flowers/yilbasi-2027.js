(() => {
  "use strict";

  const G = window.FlowerGarden;
  const {
    TAU,
    clamp,
    lerp,
    smoothstep,
    mix3,
    norm3,
    buildFrame,
    toWorld,
    dirToWorld,
  } = G;

  function build() {
    const { rand, randRange } = G.createRng(20270101);
    const builder = G.createPointBuilder();
    const { pushPoint, addGridSheet } = builder;

    // ---------- 1. Organic Snowy Ground Blanket ("snow ", order: 0.0 -> 0.12) ----------
    const SNOW_SHADOW = [156, 186, 218];
    const SNOW_LIGHT = [246, 250, 255];
    const snowCount = 1380;
    for (let i = 0; i < snowCount; i++) {
      const f = Math.sqrt((i + 0.5) / snowCount);
      const a = i * G.GOLDEN + randRange(-0.08, 0.08);
      const drift = 1.0 + 0.07 * Math.sin(a * 3.0 + 0.4) + 0.04 * Math.cos(a * 5.0 - 0.8);
      const r = f * 1.88 * drift;
      const y = -2.14 + 0.15 * Math.cos(f * Math.PI * 0.48) + 0.03 * Math.sin(a * 4.0) * f;
      const tone = clamp(0.28 + 0.62 * (1.0 - f * 0.55) + 0.14 * Math.sin(a * 3.0 + 0.6), 0, 1);
      pushPoint(
        [r * Math.sin(a), y, r * Math.cos(a)],
        [Math.sin(a) * 0.12 * f, 0.99, Math.cos(a) * 0.12 * f],
        mix3(SNOW_SHADOW, SNOW_LIGHT, tone),
        "snow "[i % 5],
        lerp(0.068, 0.056, f),
        0.02 + 0.09 * f,
        0
      );
    }

    // ---------- 2. Pine Trunk ("wood ", order: 0.04 -> 0.16) ----------
    addGridSheet(
      18,
      18,
      (u, s) => {
        const a = u * TAU;
        const y = lerp(-2.14, -1.32, s);
        const r = lerp(0.24, 0.18, s) * (1.0 + 0.04 * Math.sin(a * 6.0));
        const shade = 0.4 + 0.5 * (0.5 + 0.5 * Math.cos(a - 0.6));
        return {
          pos: [r * Math.sin(a), y, r * Math.cos(a)],
          col: mix3([58, 34, 20], [118, 74, 48], clamp(shade, 0, 1)),
        };
      },
      "wood ",
      0.06,
      (u, s) => 0.05 + 0.1 * s,
      0
    );

    // ---------- 3. 7-Tier Sculpted 3D Pine Tree ("pine & tree ", order: 0.08 -> 0.48) ----------
    const PINE_DEEP = [12, 52, 28];
    const PINE_MID = [26, 98, 52];
    const PINE_LIGHT = [54, 152, 82];
    const FROST_TIP = [218, 244, 240];

    const tiers = [
      { yTop: -0.66, yBot: -1.56, rTop: 0.44, rBot: 1.62, lobes: 14, rows: 22, cols: 96, ord: 0.08 },
      { yTop: -0.14, yBot: -1.04, rTop: 0.36, rBot: 1.4, lobes: 13, rows: 20, cols: 88, ord: 0.14 },
      { yTop: 0.36, yBot: -0.5, rTop: 0.3, rBot: 1.18, lobes: 12, rows: 19, cols: 80, ord: 0.2 },
      { yTop: 0.84, yBot: 0.04, rTop: 0.24, rBot: 0.96, lobes: 11, rows: 17, cols: 72, ord: 0.26 },
      { yTop: 1.3, yBot: 0.56, rTop: 0.18, rBot: 0.74, lobes: 10, rows: 16, cols: 64, ord: 0.32 },
      { yTop: 1.72, yBot: 1.06, rTop: 0.12, rBot: 0.52, lobes: 9, rows: 14, cols: 54, ord: 0.37 },
      { yTop: 2.12, yBot: 1.54, rTop: 0.04, rBot: 0.32, lobes: 8, rows: 12, cols: 42, ord: 0.42 },
    ];

    // Helper returning exterior tree radius at a given height y (used for garland, ornaments & lights)
    function treeOuterRadius(y) {
      const t = clamp((y - -1.52) / (2.06 - -1.52), 0, 1);
      return lerp(1.56, 0.12, Math.pow(t, 0.96));
    }

    tiers.forEach((tier, ti) => {
      const phase = ti * 0.47;
      addGridSheet(
        tier.rows,
        tier.cols,
        (u, s) => {
          const a = u * TAU;
          const lobe = 0.5 + 0.5 * Math.cos(a * tier.lobes + phase);
          const subLobe = 0.5 + 0.5 * Math.sin(a * tier.lobes * 2.0 - s * 2.6 + ti);
          const flare = lerp(tier.rTop, tier.rBot, Math.pow(s, 0.88));
          const r = flare * (0.86 + 0.18 * lobe * smoothstep(0.18, 1.0, s)) + 0.04 * (subLobe - 0.5) * s;
          const droop = -0.1 * lobe * Math.pow(s, 1.4);
          const y = lerp(tier.yTop, tier.yBot, s) + droop;

          const tone = clamp(0.2 + 0.5 * s * (0.55 + 0.45 * lobe) + 0.24 * subLobe, 0, 1);
          let col = mix3(PINE_DEEP, PINE_MID, smoothstep(0.0, 0.55, tone));
          col = mix3(col, PINE_LIGHT, smoothstep(0.45, 1.0, tone));
          // Delicate frosted snow dusting along outer upper needle tips
          const frostMask = smoothstep(0.76, 0.98, s) * smoothstep(0.42, 0.9, lobe);
          col = mix3(col, FROST_TIP, frostMask * 0.62);

          return { pos: [r * Math.sin(a), y, r * Math.cos(a)], col };
        },
        "pine & tree ",
        (u, s) => lerp(0.056, 0.064, s),
        (u, s) => tier.ord + 0.07 * s,
        0
      );
    });

    // ---------- 4. Spiral Golden Garland ("gold ", order: 0.50 -> 0.72) ----------
    const garlandTurns = 4.6;
    const garlandSteps = 340;
    for (let i = 0; i <= garlandSteps; i++) {
      const t = i / garlandSteps;
      const yBase = lerp(-1.38, 1.84, t);
      const a = t * garlandTurns * TAU + 0.35;
      const drape = -0.11 * Math.abs(Math.sin(t * garlandTurns * 6.0));
      const r = treeOuterRadius(yBase) + 0.085;
      const px = r * Math.sin(a);
      const py = yBase + drape;
      const pz = r * Math.cos(a);
      const n = norm3([Math.sin(a), 0.35, Math.cos(a)]);
      const shimmer = 0.5 + 0.5 * Math.sin(i * 0.45);
      const col = mix3([212, 152, 34], [255, 236, 142], shimmer);
      pushPoint([px, py, pz], n, col, "gold "[i % 5], 0.064, 0.5 + 0.2 * t, 0);
      // Thin companion strand right beneath for extra plush tinsel body
      if (i % 2 === 0) {
        pushPoint([px, py - 0.045, pz], n, mix3([186, 128, 28], [248, 218, 114], shimmer), "gold "[(i + 2) % 5], 0.052, 0.51 + 0.2 * t, 0);
      }
    }

    // ---------- 5. 3D Ornament Baubles ("ornament ", order: 0.54 -> 0.78) ----------
    function buildBauble(center, radius, isRuby, orderBase) {
      const word = "ornament ";
      const cDark = isRuby ? [132, 10, 30] : [178, 118, 18];
      const cMid = isRuby ? [228, 28, 56] : [242, 192, 56];
      const cHigh = isRuby ? [255, 168, 182] : [255, 246, 196];
      const rows = 8;
      const cols = 10;
      for (let r = 0; r < rows; r++) {
        const phi = lerp(0.18, Math.PI - 0.18, r / (rows - 1));
        const sp = Math.sin(phi);
        const cp = Math.cos(phi);
        for (let c = 0; c < cols; c++) {
          const theta = (c / cols) * TAU;
          const nx = sp * Math.sin(theta);
          const ny = cp;
          const nz = sp * Math.cos(theta);
          const spec = Math.pow(Math.max(0, nx * 0.45 + ny * 0.6 + nz * 0.66), 4.0);
          let col = mix3(cDark, cMid, clamp(0.35 + 0.55 * (ny * 0.5 + 0.5), 0, 1));
          col = mix3(col, cHigh, spec * 0.9);
          pushPoint(
            [center[0] + nx * radius, center[1] + ny * radius, center[2] + nz * radius],
            [nx, ny, nz],
            col,
            word[(c + r * 3) % word.length],
            0.056,
            orderBase,
            0
          );
        }
      }
    }

    const ornamentRings = [
      { y: -1.16, count: 7, rOff: 0.08, rad: 0.125 },
      { y: -0.62, count: 6, rOff: 0.08, rad: 0.118 },
      { y: -0.08, count: 5, rOff: 0.08, rad: 0.112 },
      { y: 0.48, count: 4, rOff: 0.08, rad: 0.102 },
      { y: 1.0, count: 3, rOff: 0.08, rad: 0.095 },
      { y: 1.48, count: 3, rOff: 0.07, rad: 0.086 },
    ];
    let orbIdx = 0;
    ornamentRings.forEach((ring, ri) => {
      for (let k = 0; k < ring.count; k++) {
        const a = (k / ring.count) * TAU + ri * 0.52;
        const r = treeOuterRadius(ring.y) + ring.rOff;
        const isRuby = (k + ri) % 2 === 0;
        buildBauble([r * Math.sin(a), ring.y + randRange(-0.06, 0.06), r * Math.cos(a)], ring.rad, isRuby, 0.54 + orbIdx * 0.008);
        orbIdx++;
      }
    });

    // ---------- 6. Twinkling Warm Fairy Lights ("glow ", grp = 31 stationary!) ----------
    const lightCount = 120;
    for (let i = 0; i < lightCount; i++) {
      const t = Math.pow(i / lightCount, 0.85);
      const y = lerp(-1.46, 1.94, t);
      const a = i * 2.39996 + randRange(-0.18, 0.18);
      const r = treeOuterRadius(y) + randRange(0.03, 0.12);
      const kind = i % 5;
      const col =
        kind === 0
          ? [255, 102, 128] // soft ruby
          : kind === 1
            ? [255, 192, 82] // warm amber
            : [255, 236, 152]; // champagne gold
      pushPoint(
        [r * Math.sin(a), y, r * Math.cos(a)],
        [randRange(1.8, 3.8), randRange(0, TAU), 0.0], // driftAmp=0 -> stays right on branch!
        col,
        "glow "[i % 5],
        randRange(0.075, 0.112),
        0.58 + 0.24 * t,
        31
      );
    }

    // ---------- 7. Glowing 3D Faceted 5-Pointed Golden Topper Star ("star ") ----------
    const starY = 2.32;
    const starOuter = 0.36;
    const starInner = 0.145;
    const starDepth = 0.11;
    const STAR_CORE = [255, 248, 196];
    const STAR_GOLD = [255, 206, 62];
    const STAR_EDGE = [224, 152, 24];

    for (const side of [-1, 1]) {
      for (let p = 0; p < 5; p++) {
        const a0 = Math.PI * 0.5 + (p / 5) * TAU;
        const aL = a0 - Math.PI / 5;
        const aR = a0 + Math.PI / 5;
        const tip = [Math.cos(a0) * starOuter, starY + Math.sin(a0) * starOuter, 0];
        const vL = [Math.cos(aL) * starInner, starY + Math.sin(aL) * starInner, 0];
        const vR = [Math.cos(aR) * starInner, starY + Math.sin(aR) * starInner, 0];
        const apex = [0, starY, side * starDepth];

        for (const baseV of [vL, vR]) {
          for (let r = 0; r <= 7; r++) {
            const s = r / 7;
            const stepsC = Math.max(1, Math.round(s * 6));
            for (let c = 0; c <= stepsC; c++) {
              const w = c / stepsC;
              const edgePt = [lerp(tip[0], baseV[0], w), lerp(tip[1], baseV[1], w), 0];
              const pt = [lerp(apex[0], edgePt[0], s), lerp(apex[1], edgePt[1], s), lerp(apex[2], edgePt[2], s)];
              const col = mix3(STAR_CORE, mix3(STAR_GOLD, STAR_EDGE, w * 0.6), s);
              pushPoint(pt, [0, 0, side], col, "star "[(r + c + p) % 5], 0.056, 0.78 + 0.06 * s, 0);
            }
          }
        }
      }
    }

    // Soft golden twinkle halo radiating around topper star
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU;
      const rad = randRange(0.32, 0.52);
      pushPoint(
        [Math.cos(a) * rad, starY + Math.sin(a) * rad, randRange(-0.14, 0.14)],
        [randRange(2.0, 3.6), randRange(0, TAU), 0.025],
        [255, 236, 158],
        "star "[i % 5],
        randRange(0.065, 0.095),
        0.82,
        31
      );
    }

    // ---------- 8. Prominent Red Kokina Bouquet at Front-Left Base ("kokina ") ----------
    function buildKokinaCluster(center, radius = 0.095, orderBase = 0.52) {
      const offsets = [
        [0, 0.04, 0.06],
        [-0.06, 0.01, 0.05],
        [0.06, 0.01, 0.05],
        [-0.03, -0.05, 0.05],
        [0.04, -0.05, 0.04],
        [0.0, 0.08, 0.01],
        [-0.07, 0.06, 0.0],
        [0.07, 0.06, 0.0],
      ];
      offsets.forEach((off, bi) => {
        const bx = center[0] + off[0] * (radius / 0.095);
        const by = center[1] + off[1] * (radius / 0.095);
        const bz = center[2] + off[2] * (radius / 0.095);
        for (let r = 0; r < 5; r++) {
          const phi = lerp(0.25, Math.PI - 0.25, r / 4);
          const sp = Math.sin(phi);
          const cp = Math.cos(phi);
          for (let c = 0; c < 6; c++) {
            const th = (c / 6) * TAU;
            const nx = sp * Math.sin(th);
            const ny = cp;
            const nz = sp * Math.cos(th);
            const spec = Math.pow(Math.max(0, nx * 0.4 + ny * 0.6 + nz * 0.68), 5.0);
            let col = mix3([152, 8, 28], [244, 34, 58], clamp(0.4 + 0.55 * (ny * 0.5 + 0.5), 0, 1));
            col = mix3(col, [255, 224, 232], spec * 0.92);
            pushPoint(
              [bx + nx * 0.044, by + ny * 0.044, bz + nz * 0.044],
              [nx, ny, nz],
              col,
              "kokina "[(c + r + bi) % 7],
              0.046,
              orderBase,
              0
            );
          }
        }
      });
    }

    const kokinaBase = [-1.02, -1.94, 0.96];
    // 14 prickly emerald ruscus stems & pointed leaves fanning out from base
    for (let i = 0; i < 14; i++) {
      const spreadA = lerp(-1.1, 1.1, i / 13);
      const tilt = randRange(0.25, 0.72);
      const dir = norm3([Math.sin(spreadA) * 0.65 - 0.16, 0.85 - tilt * 0.35, Math.cos(spreadA) * 0.48 + 0.18]);
      const f = buildFrame(dir);
      const len = randRange(0.56, 0.88);
      addGridSheet(
        11,
        5,
        (u, s) => {
          const uu = u * 2 - 1;
          const env = Math.sin(Math.pow(s, 0.6) * Math.PI) * (1.0 - 0.25 * s);
          const pos = toWorld(kokinaBase, f, uu * 0.14 * env, len * s, -0.05 * s * s);
          const col = mix3([14, 60, 32], [62, 146, 78], s);
          return { pos, col };
        },
        "kokina ",
        0.05,
        (u, s) => 0.42 + 0.16 * s,
        0
      );
      // Crimson kokina berry cluster crowning 9 of the ruscus sprigs
      if (i % 3 !== 2) {
        const tipPos = toWorld(kokinaBase, f, 0, len * 0.92, 0.04);
        buildKokinaCluster(tipPos, 0.095, 0.56 + (i / 14) * 0.1);
      }
    }

    // Small festive crimson-gold ribbon tie wrapping the kokina bouquet waist
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU;
      pushPoint(
        [kokinaBase[0] + Math.sin(a) * 0.13, kokinaBase[1] + 0.12, kokinaBase[2] + Math.cos(a) * 0.13],
        [Math.sin(a), 0.2, Math.cos(a)],
        mix3([198, 22, 48], [255, 208, 92], 0.5 + 0.5 * Math.cos(a * 2)),
        "ribbon "[i % 7],
        0.05,
        0.48,
        0
      );
    }

    // 6 extra kokina berry sprigs tucked into lower pine boughs around the tree
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.28;
      const y = randRange(-1.32, -0.82);
      const r = treeOuterRadius(y) + 0.1;
      buildKokinaCluster([r * Math.sin(a), y, r * Math.cos(a)], 0.078, 0.58 + i * 0.015);
    }

    // ---------- 9. 3 Wrapped Mini Gift Boxes ("gift " / "ribbon ") ----------
    function buildGiftBox(center, size, yawRad, boxColDark, boxColLight, ribColDark, ribColLight, orderBase) {
      const [hw, hh, hd] = size;
      const cy = Math.cos(yawRad);
      const sy = Math.sin(yawRad);
      const toBoxWorld = (lx, ly, lz) => [
        center[0] + lx * cy + lz * sy,
        center[1] + ly,
        center[2] - lx * sy + lz * cy,
      ];
      const nRot = (nx, ny, nz) => norm3([nx * cy + nz * sy, ny, -nx * sy + nz * cy]);

      function pushFace(uSteps, vSteps, evalFace, nLocal) {
        const wn = nRot(nLocal[0], nLocal[1], nLocal[2]);
        for (let u = 0; u < uSteps; u++) {
          const fu = u / (uSteps - 1);
          for (let v = 0; v < vSteps; v++) {
            const fv = v / (vSteps - 1);
            const [lx, ly, lz, isRib] = evalFace(fu, fv);
            const tone = 0.35 + 0.65 * (0.5 + 0.5 * (nLocal[1] + 0.4 * fv));
            const col = isRib
              ? mix3(ribColDark, ribColLight, clamp(tone, 0, 1))
              : mix3(boxColDark, boxColLight, clamp(tone, 0, 1));
            const word = isRib ? "ribbon " : "gift ";
            pushPoint(toBoxWorld(lx, ly, lz), wn, col, word[(u + v * 2) % word.length], 0.052, orderBase + 0.08 * fv, 0);
          }
        }
      }

      const ribW = 0.055;
      // Front & Back
      for (const s of [-1, 1]) {
        pushFace(11, 10, (fu, fv) => {
          const x = lerp(-hw, hw, fu);
          const y = lerp(-hh, hh, fv);
          return [x, y, s * hd, Math.abs(x) < ribW];
        }, [0, 0, s]);
      }
      // Left & Right
      for (const s of [-1, 1]) {
        pushFace(11, 10, (fu, fv) => {
          const z = lerp(-hd, hd, fu);
          const y = lerp(-hh, hh, fv);
          return [s * hw, y, z, Math.abs(z) < ribW];
        }, [s, 0, 0]);
      }
      // Top lid with cross ribbon
      pushFace(11, 11, (fu, fv) => {
        const x = lerp(-hw, hw, fu);
        const z = lerp(-hd, hd, fv);
        return [x, hh, z, Math.abs(x) < ribW || Math.abs(z) < ribW];
      }, [0, 1, 0]);

      // Small sculpted ribbon bow on top of box
      for (let i = 0; i < 20; i++) {
        const t = (i / 19) * TAU;
        const bx = Math.sin(t) * hw * 0.56;
        const by = hh + 0.06 + Math.abs(Math.sin(t)) * 0.09;
        const bz = Math.sin(t * 2.0) * 0.05;
        pushPoint(toBoxWorld(bx, by, bz), [0, 1, 0], ribColLight, "ribbon "[i % 7], 0.048, orderBase + 0.1, 0);
      }
    }

    // Box 1: Ruby-red wrapped box + golden ribbon (front-right, cleanly separated)
    buildGiftBox([0.62, -1.84, 1.04], [0.27, 0.23, 0.27], -0.26, [132, 12, 32], [236, 38, 62], [202, 148, 32], [255, 232, 128], 0.44);
    // Box 2: Warm satin-gold box + crimson ribbon (outer right)
    buildGiftBox([1.4, -1.94, 0.34], [0.23, 0.19, 0.23], 0.48, [172, 118, 22], [252, 206, 76], [148, 14, 34], [244, 48, 72], 0.48);
    // Box 3: Pearl-ivory box + ruby-red ribbon (left-center behind kokina)
    buildGiftBox([-0.68, -1.9, -0.82], [0.26, 0.22, 0.26], 0.58, [178, 174, 182], [250, 246, 252], [156, 12, 34], [248, 52, 76], 0.52);

    // ---------- 10. Falling 3D ASCII Snowflakes ("snow ", grp = 30) ----------
    for (let i = 0; i < 195; i++) {
      const px = randRange(-3.1, 3.1);
      const py = randRange(-2.6, 2.8);
      const pz = randRange(-1.6, 1.7);
      const fallSpeed = randRange(0.24, 0.52);
      const phase = randRange(0, TAU);
      const swayAmp = randRange(0.18, 0.44);
      const col = mix3([206, 228, 252], [255, 255, 255], rand());
      const ch = "snow "[i % 5];
      pushPoint(
        [px, py, pz],
        [fallSpeed, phase, swayAmp],
        col,
        ch === " " ? "·" : ch,
        randRange(0.056, 0.094),
        randRange(0.68, 0.94),
        30
      );
    }

    // ---------- 11. 4 Distant New Year Firework Starbursts ("star " / "glow ", grp = 33) ----------
    const fwCenters = [
      { pos: [-2.18, 1.92, -2.35], colA: [255, 214, 96], colB: [255, 118, 148] },
      { pos: [2.18, 2.02, -2.25], colA: [255, 232, 138], colB: [255, 248, 236] },
      { pos: [-1.62, 2.52, -2.55], colA: [255, 92, 118], colB: [255, 216, 128] },
      { pos: [1.82, 1.18, -2.42], colA: [255, 224, 122], colB: [232, 244, 255] },
    ];
    fwCenters.forEach((fw, fi) => {
      const count = 48;
      for (let i = 0; i < count; i++) {
        // Uniform-ish spherical radial burst
        const u = rand() * 2 - 1;
        const th = rand() * TAU;
        const su = Math.sqrt(Math.max(0, 1 - u * u));
        const speed = randRange(0.45, 0.92);
        const vx = su * Math.cos(th) * speed;
        const vy = u * speed;
        const vz = su * Math.sin(th) * speed * 0.45;
        const col = mix3(fw.colA, fw.colB, rand());
        const word = i % 2 === 0 ? "star " : "glow ";
        pushPoint(
          fw.pos,
          [vx, vy, vz], // packed radial velocity for grp = 33
          col,
          word[i % 5] === " " ? "·" : word[i % 5],
          randRange(0.068, 0.105),
          0.74 + fi * 0.03,
          33
        );
      }
    });

    return {
      ...builder.finalize(),
      butterflies: [],
      tagOrigin: [0, 0, 0],
    };
  }

  G.register({
    id: "yilbasi-2027",
    name: "Yılbaşı 2027",
    accent: "#e63946",
    bgGlow: "rgba(28, 72, 48, 0.18)",
    hasTag: false,
    revealDuration: 3.1,
    camera: {
      yaw: 0.0,
      pitch: 0.1,
      dist: 9.6,
      targetX: 0.0,
      targetY: -0.04,
      mobileDist: 12.2,
      mobileTargetX: 0.0,
    },
    build,
    getButterflyStates() {
      return [];
    },
    getTagSway() {
      return 0;
    },
  });
})();
