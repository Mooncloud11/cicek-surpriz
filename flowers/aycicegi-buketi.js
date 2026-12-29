(() => {
  "use strict";

  const G = window.FlowerGarden;
  const {
    GOLDEN,
    TAU,
    clamp,
    lerp,
    smoothstep,
    mix3,
    sub3,
    add3,
    scale3,
    norm3,
    buildFrame,
    toWorld,
    dirToWorld,
  } = G;

  const LOVE_WORD = "seni seviyorum ";
  const BOW_Y = -1.62;
  let bfMeta = [];

  function build() {
    const { randRange } = G.createRng(20261229);
    const builder = G.createPointBuilder();
    const { pushPoint, addGridSheet } = builder;

    // ---------- 1. Individual 3D ASCII Sunflower ----------
    function buildSunflower(origin, dir, scale = 1.0, rotOffset = 0, orderBase = 0.32) {
      const frame = buildFrame(dir);

      const SEED_CORE = [32, 14, 8];
      const SEED_COCOA = [104, 48, 16];
      const SEED_AMBER = [178, 96, 20];
      const SEED_POLLEN = [248, 184, 38];

      const PETAL_BASE = [208, 94, 8];
      const PETAL_MID = [255, 198, 22];
      const PETAL_TIP = [255, 240, 108];

      // 1a. Rich Domed Vogel / Fibonacci Phyllotaxis Seed Disk (640 points)
      const seedCount = 640;
      const diskRadius = 0.46 * scale;
      for (let i = 0; i < seedCount; i++) {
        const f = Math.sqrt((i + 0.5) / seedCount);
        const ang = i * GOLDEN + rotOffset;
        const r = f * diskRadius;
        const domeH = 0.16 * scale * Math.cos(f * Math.PI * 0.46) + 0.012 * scale * Math.sin(ang * 5.0) * f;

        const lx = r * Math.cos(ang);
        const lz = r * Math.sin(ang);
        const pos = toWorld(origin, frame, lx, domeH, lz);
        const n = dirToWorld(frame, Math.cos(ang) * f * 0.5, 1.0 - f * 0.22, Math.sin(ang) * f * 0.5);

        let col = mix3(SEED_CORE, SEED_COCOA, smoothstep(0.12, 0.62, f));
        col = mix3(col, SEED_AMBER, smoothstep(0.6, 0.88, f));
        const pollenPulse = smoothstep(0.8, 0.99, f) * (0.7 + 0.3 * Math.sin(ang * 8.0 + i * 0.4));
        col = mix3(col, SEED_POLLEN, pollenPulse * 0.92);

        const ch = LOVE_WORD[i % LOVE_WORD.length];
        pushPoint(pos, n, col, ch, lerp(0.056, 0.068, f), orderBase + 0.04 + 0.12 * f, 0);
      }

      // 1b. Two crisp staggered rings of golden ray petals (22 inner + 22 outer)
      const rings = [
        { count: 22, pLen: 0.56, pWid: 0.135, offset: 0, lift: 0.065, droop: 0.11, tintBias: 0.15, ord: 0.12 },
        { count: 22, pLen: 0.66, pWid: 0.15, offset: Math.PI / 22, lift: 0.015, droop: 0.2, tintBias: -0.08, ord: 0.18 },
      ];

      rings.forEach((ring, ri) => {
        for (let k = 0; k < ring.count; k++) {
          const baseAngle = rotOffset + ring.offset + (k / ring.count) * TAU + Math.sin(k * 3.1 + ri) * 0.02;
          const ca = Math.cos(baseAngle);
          const sa = Math.sin(baseAngle);
          const lenVar = ring.pLen * scale * (0.94 + 0.11 * Math.sin(k * 2.7 + ri * 1.4));
          const widVar = ring.pWid * scale;
          const twist = 0.045 * Math.sin(k * 4.3 + ri);

          addGridSheet(
            12,
            5,
            (u, s) => {
              const uu = u * 2 - 1;
              const widthEnv = Math.sin(Math.pow(s, 0.62) * Math.PI) * (1.0 - 0.16 * s * s);
              const halfW = widVar * widthEnv;
              const rad = diskRadius * 0.94 + lenVar * s;
              const arch =
                (ring.lift * Math.sin(s * Math.PI) - ring.droop * Math.pow(s, 1.75)) * scale +
                0.022 * scale * (1.0 - uu * uu) * Math.sin(s * Math.PI) +
                twist * uu * s * scale;

              const lx = rad * ca - uu * halfW * sa;
              const lz = rad * sa + uu * halfW * ca;
              const pos = toWorld(origin, frame, lx, arch, lz);

              const ridge = Math.exp(-Math.pow(uu / 0.28, 2));
              const t = clamp(s + ring.tintBias, 0, 1);
              let col = mix3(PETAL_BASE, PETAL_MID, smoothstep(0.0, 0.48, t));
              col = mix3(col, PETAL_TIP, smoothstep(0.45, 1.0, t));
              col = mix3(col, [255, 248, 156], ridge * 0.28 * smoothstep(0.25, 0.9, s));
              const petShade = 0.92 + 0.1 * Math.sin(k * 5.2 + ri * 2.1);
              col = [col[0] * petShade, col[1] * petShade, col[2] * petShade];

              return { pos, col };
            },
            LOVE_WORD,
            (u, s) => lerp(0.052, 0.062, Math.sin(s * Math.PI)),
            (u, s) => orderBase + ring.ord + 0.12 * s,
            0
          );
        }
      });

      // 1c. Layered green sepal calyx cup behind every head (full 360° back view)
      const CALYX_DARK = [26, 68, 28];
      const CALYX_MID = [54, 118, 46];
      const CALYX_LIGHT = [88, 152, 64];

      addGridSheet(
        9,
        24,
        (u, s) => {
          const a = u * TAU;
          const r = lerp(0.11, diskRadius * 0.9, Math.pow(s, 0.72));
          const y = lerp(-0.3, -0.05, Math.pow(s, 0.85)) * scale;
          return { pos: toWorld(origin, frame, r * Math.cos(a), y, r * Math.sin(a)), col: mix3(CALYX_DARK, CALYX_MID, s) };
        },
        LOVE_WORD,
        0.06,
        (u, s) => orderBase + 0.04 + 0.08 * s,
        0
      );

      for (let k = 0; k < 14; k++) {
        const a = rotOffset + (k / 14) * TAU;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        addGridSheet(
          8,
          4,
          (u, s) => {
            const uu = u * 2 - 1;
            const widthEnv = Math.sin(Math.pow(s, 0.7) * Math.PI);
            const rad = diskRadius * 0.84 + 0.25 * scale * s;
            const y = (-0.1 + 0.05 * Math.sin(s * Math.PI) - 0.15 * s * s) * scale;
            const lx = rad * ca - uu * 0.095 * scale * widthEnv * sa;
            const lz = rad * sa + uu * 0.095 * scale * widthEnv * ca;
            return { pos: toWorld(origin, frame, lx, y, lz), col: mix3(CALYX_DARK, CALYX_LIGHT, s) };
          },
          LOVE_WORD,
          0.054,
          (u, s) => orderBase + 0.08 + 0.06 * s,
          0
        );
      }
    }

    // ---------- 2. Curved Green Stems ("seni seviyorum ") ----------
    function buildStem(headPos, headDir, waistOffset, baseOffset, orderBase = 0.06) {
      const p0 = add3(headPos, scale3(norm3(headDir), -0.26));
      const p1 = [waistOffset[0] * 1.4, lerp(BOW_Y, p0[1], 0.56), waistOffset[2] * 1.4];
      const p2 = [waistOffset[0], BOW_Y, waistOffset[2]];
      const p3 = [baseOffset[0], -2.74, baseOffset[2]];

      const evalStem = (t) => {
        const mt = 1 - t;
        return [
          mt * mt * mt * p0[0] + 3 * mt * mt * t * p1[0] + 3 * mt * t * t * p2[0] + t * t * t * p3[0],
          mt * mt * mt * p0[1] + 3 * mt * mt * t * p1[1] + 3 * mt * t * t * p2[1] + t * t * t * p3[1],
          mt * mt * mt * p0[2] + 3 * mt * mt * t * p1[2] + 3 * mt * t * t * p2[2] + t * t * t * p3[2],
        ];
      };

      const STEM_DARK = [24, 62, 26];
      const STEM_LIGHT = [84, 152, 62];

      addGridSheet(
        46,
        10,
        (u, s) => {
          const center = evalStem(s);
          const next = evalStem(Math.min(1, s + 0.02));
          const prev = evalStem(Math.max(0, s - 0.02));
          const tangent = norm3(sub3(next, prev));
          const f = buildFrame(tangent);
          const a = u * TAU;
          const r = lerp(0.088, 0.072, s);
          const pos = toWorld(center, f, r * Math.cos(a), 0, r * Math.sin(a));
          const shade = 0.35 + 0.55 * (0.5 + 0.5 * Math.cos(a - 0.6)) + 0.1 * (1 - s);
          return { pos, col: mix3(STEM_DARK, STEM_LIGHT, clamp(shade, 0, 1)) };
        },
        LOVE_WORD,
        0.06,
        (u, s) => orderBase + 0.18 * (1 - s),
        0
      );
    }

    // ---------- 3. Broad Heart / Ovate Sunflower Leaves ("seni seviyorum ") ----------
    function buildBroadLeaf(origin, dir, length = 1.0, width = 0.44, orderBase = 0.22) {
      const frame = buildFrame(dir);
      const LEAF_DARK = [20, 62, 28];
      const LEAF_MID = [56, 126, 48];
      const LEAF_LIGHT = [98, 168, 72];
      const LEAF_VEIN = [142, 202, 96];

      addGridSheet(
        18,
        13,
        (u, s) => {
          const uu = u * 2 - 1;
          // Smooth broad heart-ovate leaf with very gentle edge wave
          const serration = 1.0 + 0.025 * Math.sin(s * 18.0) * smoothstep(0.18, 0.85, s);
          const env = Math.sin(Math.pow(s, 0.54) * Math.PI) * (1.1 - 0.18 * s) * serration;
          const lx = uu * width * env;
          const ly = length * s - 0.12 * s * s;
          const droop = -0.18 * Math.pow(s, 1.55) + 0.055 * Math.abs(uu) * env;
          const pos = toWorld(origin, frame, lx, ly, droop);

          const midrib = Math.exp(-Math.pow(uu / 0.12, 2));
          const sideVein =
            Math.pow(Math.abs(Math.sin((s * 6.5 - Math.abs(uu) * 2.0) * Math.PI)), 10.0) *
            smoothstep(0.12, 0.85, Math.abs(uu));
          let col = mix3(LEAF_DARK, LEAF_MID, smoothstep(0.0, 0.55, s));
          col = mix3(col, LEAF_LIGHT, smoothstep(0.45, 1.0, s) * (0.65 + 0.35 * (1 - Math.abs(uu))));
          col = mix3(col, LEAF_VEIN, Math.max(midrib * 0.52, sideVein * 0.24));

          return { pos, col };
        },
        LOVE_WORD,
        (u, s) => lerp(0.056, 0.066, Math.sin(s * Math.PI)),
        (u, s) => orderBase + 0.12 * s,
        0
      );
    }

    // ---------- 4. Warm Cream-Linen Ribbon Bow ("seni seviyorum ") ----------
    function buildLinenBow() {
      const RIB_DARK = [176, 146, 108];
      const RIB_MID = [226, 202, 166];
      const RIB_LIGHT = [254, 242, 218];

      addGridSheet(
        13,
        82,
        (u, v) => {
          const a = u * TAU;
          const vv = v * 2 - 1;
          const y = BOW_Y + vv * 0.15;
          const r = 0.34 + 0.02 * Math.cos(vv * Math.PI * 0.5) + 0.014 * Math.cos(a * 2.0);
          const sheen = 0.5 + 0.38 * Math.cos(vv * Math.PI * 0.5) + 0.12 * Math.cos(a - 0.5);
          return { pos: [r * Math.sin(a), y, r * Math.cos(a)], col: mix3(RIB_DARK, RIB_LIGHT, clamp(sheen, 0, 1)) };
        },
        LOVE_WORD,
        0.062,
        0.14,
        0
      );

      addGridSheet(
        13,
        18,
        (u, v) => {
          const uu = u * 2 - 1;
          const vv = v * 2 - 1;
          const bulge = Math.sqrt(Math.max(0.06, 1.0 - 0.55 * uu * uu - 0.5 * vv * vv));
          return {
            pos: [uu * 0.16, BOW_Y + vv * 0.14, 0.34 + 0.14 * bulge],
            col: mix3(RIB_MID, RIB_LIGHT, clamp(0.35 + 0.65 * bulge, 0, 1)),
          };
        },
        LOVE_WORD,
        0.062,
        0.16,
        0
      );

      for (const side of [-1, 1]) {
        addGridSheet(
          20,
          38,
          (u, v) => {
            const t = u * TAU;
            const w = v * 2 - 1;
            const lobe = Math.pow(Math.sin(t * 0.5), 0.72);
            const x = side * (0.09 + 0.62 * Math.sin(t * 0.5) * (0.8 + 0.2 * Math.cos(w * 0.8)));
            const y = BOW_Y + 0.05 + 0.22 * Math.sin(t) * lobe + 0.04 * w * (1 - Math.cos(t * 0.5));
            const z = 0.38 + 0.18 * Math.sin(t * 0.5) - 0.12 * Math.pow(Math.cos(t), 2) + 0.1 * w;
            const pinch = smoothstep(0.0, 0.26, Math.sin(t * 0.5));
            const sheen = 0.36 + 0.48 * (0.5 + 0.5 * Math.sin(t + 0.4)) + 0.18 * (1 - w * w);
            return { pos: [x, y + w * 0.12 * pinch, z], col: mix3(RIB_DARK, RIB_LIGHT, clamp(sheen, 0, 1)) };
          },
          LOVE_WORD,
          0.064,
          (u) => 0.18 + 0.1 * Math.sin(u * Math.PI),
          0
        );

        addGridSheet(
          26,
          13,
          (u, s) => {
            const w = u * 2 - 1;
            const width = lerp(0.075, 0.145, s);
            const x = side * (0.1 + 0.32 * s + 0.06 * Math.sin(s * 3.8)) + w * width;
            const y = BOW_Y - 0.07 - 0.66 * s;
            const z = 0.39 + 0.1 * Math.sin(s * 2.4) + 0.03 * s + 0.02 * Math.cos(w * 2.0);
            if (s > 0.88 && Math.abs(w) < ((s - 0.88) / 0.12) * 0.85) {
              return { skip: true };
            }
            const sheen = 0.42 + 0.46 * (1 - s * 0.4) - 0.14 * Math.abs(w);
            return { pos: [x, y, z], col: mix3(RIB_DARK, RIB_LIGHT, clamp(sheen, 0, 1)) };
          },
          LOVE_WORD,
          0.06,
          (u, s) => 0.2 + 0.12 * s,
          0
        );
      }
    }

    // ---------- 5. Assemble 5 Well-Separated Sunflowers ----------
    const sunflowerSpecs = [
      {
        pos: [0.0, 0.72, 0.96],
        dir: [0.02, 0.22, 0.98],
        scale: 1.06,
        rot: 0.15,
        waist: [0.0, -1.62, 0.12],
        base: [0.02, -2.74, 0.2],
      },
      {
        pos: [-1.36, 0.56, 0.34],
        dir: [-0.62, 0.24, 0.75],
        scale: 0.92,
        rot: 0.65,
        waist: [-0.14, -1.62, 0.04],
        base: [-0.32, -2.74, 0.12],
      },
      {
        pos: [1.34, 0.64, 0.3],
        dir: [0.6, 0.28, 0.75],
        scale: 0.92,
        rot: 1.1,
        waist: [0.14, -1.62, 0.04],
        base: [0.3, -2.74, 0.12],
      },
      {
        pos: [-0.72, 1.76, -0.22],
        dir: [-0.36, 0.52, 0.77],
        scale: 0.88,
        rot: 0.4,
        waist: [-0.08, -1.62, -0.08],
        base: [-0.16, -2.74, -0.18],
      },
      {
        pos: [0.74, 1.66, -0.34],
        dir: [0.38, 0.48, 0.79],
        scale: 0.86,
        rot: 0.92,
        waist: [0.08, -1.62, -0.1],
        base: [0.18, -2.74, -0.22],
      },
    ];

    sunflowerSpecs.forEach((sf, i) => {
      buildStem(sf.pos, sf.dir, sf.waist, sf.base, 0.04 + i * 0.01);
      buildSunflower(sf.pos, sf.dir, sf.scale, sf.rot, 0.28 + i * 0.045);
    });

    // Broad sunflower leaves cleanly BELOW & BEHIND flower disks (zero poke-through!)
    const leafSpecs = [
      // Lower collar leaves gracefully cradling the blooms
      { origin: [0.0, -0.28, 0.26], dir: [0.04, -0.14, 0.98], len: 1.04, wid: 0.42 },
      { origin: [-0.42, -0.26, 0.16], dir: [-0.84, 0.12, 0.52], len: 1.12, wid: 0.45 },
      { origin: [0.44, -0.24, 0.14], dir: [0.84, 0.1, 0.52], len: 1.12, wid: 0.45 },
      { origin: [-0.28, -0.34, -0.26], dir: [-0.68, 0.18, -0.71], len: 1.14, wid: 0.46 },
      { origin: [0.3, -0.32, -0.24], dir: [0.7, 0.2, -0.68], len: 1.12, wid: 0.45 },
      { origin: [0.0, -0.24, -0.38], dir: [0.0, 0.3, -0.95], len: 1.08, wid: 0.44 },
      // Mid-stem leaves draping naturally downward & forward
      { origin: [-0.36, -0.68, 0.16], dir: [-0.78, -0.34, 0.52], len: 0.98, wid: 0.4 },
      { origin: [0.38, -0.66, 0.14], dir: [0.78, -0.32, 0.52], len: 0.96, wid: 0.4 },
      { origin: [-0.22, -0.88, -0.2], dir: [-0.72, -0.24, -0.65], len: 0.92, wid: 0.38 },
      { origin: [0.22, -0.86, -0.2], dir: [0.74, -0.26, -0.62], len: 0.92, wid: 0.38 },
      // Upper back filler leaves strictly behind the heads (z <= -0.36)
      { origin: [-0.52, 0.88, -0.44], dir: [-0.62, 0.56, -0.55], len: 0.98, wid: 0.42 },
      { origin: [0.54, 0.9, -0.46], dir: [0.64, 0.54, -0.55], len: 0.96, wid: 0.42 },
      { origin: [-0.94, 0.34, -0.28], dir: [-0.88, 0.22, -0.42], len: 0.94, wid: 0.38 },
      { origin: [0.92, 0.36, -0.3], dir: [0.88, 0.2, -0.42], len: 0.94, wid: 0.38 },
      { origin: [-0.14, 0.58, -0.54], dir: [-0.22, 0.58, -0.78], len: 0.98, wid: 0.42 },
      { origin: [0.2, 0.54, -0.56], dir: [0.32, 0.56, -0.76], len: 0.96, wid: 0.4 },
      { origin: [0.0, 1.06, -0.52], dir: [0.02, 0.84, -0.54], len: 0.96, wid: 0.4 },
    ];
    leafSpecs.forEach((lf, i) => {
      buildBroadLeaf(lf.origin, lf.dir, lf.len + randRange(-0.04, 0.04), lf.wid, 0.2 + (i / leafSpecs.length) * 0.14);
    });

    // Warm cream-linen ribbon bow tying the stems together
    buildLinenBow();

    // ---------- 6. Three Animated Butterflies ("seni seviyorum ") ----------
    bfMeta = [
      // Slot 0: Golden-Orange Monarch perched on upper-left sunflower rim
      G.addButterfly(builder, {
        slot: 0,
        perch: [-1.08, 1.38, 0.86],
        fwd: [0.22, 0.26, 0.94],
        up: [-0.14, 0.96, -0.22],
        scale: 0.78,
        word: LOVE_WORD,
        bodyWord: "seniseviyorum",
        orderBase: 0.72,
        sizeScale: 0.96,
        palette: {
          darkEdge: [22, 14, 10],
          deep: [198, 72, 10],
          mid: [248, 142, 24],
          high: [255, 212, 86],
          vein: [42, 20, 10],
          dot: [255, 248, 224],
          body: [32, 20, 14],
          antenna: [188, 134, 62],
        },
      }),
      // Slot 1: Smaller Golden-Orange Monarch orbiting above right sunflowers
      G.addButterfly(builder, {
        slot: 1,
        perch: [1.56, 1.72, 0.58],
        fwd: [-0.28, 0.22, 0.93],
        up: [0.1, 0.97, -0.2],
        scale: 0.58,
        word: LOVE_WORD,
        bodyWord: "seniseviyorum",
        orderBase: 0.76,
        sizeScale: 0.92,
        rowsF: 18,
        colsF: 22,
        rowsH: 15,
        colsH: 18,
        palette: {
          darkEdge: [26, 14, 8],
          deep: [212, 84, 12],
          mid: [255, 168, 36],
          high: [255, 228, 118],
          vein: [48, 22, 10],
          dot: [255, 250, 232],
          body: [34, 22, 14],
          antenna: [208, 154, 78],
        },
      }),
      // Slot 2: Warm Cream-Gold Butterfly floating dreamily above crown
      G.addButterfly(builder, {
        slot: 2,
        perch: [0.02, 2.48, 0.28],
        fwd: [0.12, 0.2, 0.97],
        up: [-0.08, 0.98, -0.18],
        scale: 0.52,
        word: LOVE_WORD,
        bodyWord: "seniseviyorum",
        orderBase: 0.8,
        sizeScale: 0.92,
        rowsF: 18,
        colsF: 22,
        rowsH: 15,
        colsH: 18,
        palette: {
          darkEdge: [92, 62, 24],
          deep: [218, 174, 96],
          mid: [250, 228, 164],
          high: [255, 250, 230],
          vein: [148, 102, 42],
          dot: [255, 255, 245],
          body: [88, 60, 32],
          antenna: [218, 186, 124],
        },
      }),
    ];

    builder.applyDomeAO([0, 0.95, 0.05], -0.25, 1.5, 0.82);
    return {
      ...builder.finalize(),
      butterflies: bfMeta,
      tagOrigin: [0, 0, 0],
    };
  }

  G.register({
    id: "aycicegi-buketi",
    name: "Ayçiçeği Buketi",
    accent: "#f5b82e",
    bgGlow: "rgba(92, 62, 14, 0.18)",
    hasTag: false,
    camera: {
      yaw: 0.0,
      pitch: 0.12,
      dist: 9.3,
      targetX: 0.0,
      targetY: -0.12,
      mobileDist: 11.8,
      mobileTargetX: 0.0,
    },
    build,
    getButterflyStates(elapsed) {
      const g0 = smoothstep(0.6, 2.7, elapsed);
      const inv0 = 1 - g0;
      const flap0 = 0.24 + (g0 < 0.99 ? 0.95 : 0.36) * (0.5 + 0.5 * Math.sin(elapsed * (g0 < 0.99 ? 11.0 : 2.4)));

      const g1 = smoothstep(0.8, 2.85, elapsed);
      const inv1 = 1 - g1;
      const t1 = elapsed * 0.72;
      const flap1 = 0.18 + 0.88 * (0.5 + 0.5 * Math.sin(elapsed * 8.8 + 1.2));

      const g2 = smoothstep(1.0, 3.0, elapsed);
      const inv2 = 1 - g2;
      const t2 = elapsed * 0.56 + 1.8;
      const flap2 = 0.2 + 0.82 * (0.5 + 0.5 * Math.sin(elapsed * 7.6 + 2.5));

      return [
        {
          offset: [-2.6 * inv0 * inv0, 2.3 * inv0 + Math.sin(g0 * Math.PI) * 0.4, 1.5 * inv0],
          flapAngle: flap0,
          yaw: 0,
        },
        {
          offset: [
            2.6 * inv1 * inv1 + Math.cos(t1) * 0.42 * g1,
            2.2 * inv1 + Math.sin(g1 * Math.PI) * 0.36 + Math.sin(t1 * 1.6) * 0.2 * g1,
            1.2 * inv1 + Math.sin(t1) * 0.36 * g1,
          ],
          flapAngle: flap1,
          yaw: Math.sin(t1) * 0.38 * g1,
        },
        {
          offset: [
            -1.4 * inv2 * inv2 + Math.sin(t2) * 0.54 * g2,
            2.5 * inv2 + Math.sin(g2 * Math.PI) * 0.38 + Math.cos(t2 * 1.4) * 0.2 * g2,
            1.3 * inv2 + Math.cos(t2) * 0.32 * g2,
          ],
          flapAngle: flap2,
          yaw: Math.cos(t2) * 0.32 * g2,
        },
      ];
    },
    getTagSway() {
      return 0;
    },
  });
})();
