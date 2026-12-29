(() => {
  "use strict";

  const G = window.FlowerGarden;
  const {
    TAU,
    clamp,
    lerp,
    smoothstep,
    mix3,
    sub3,
    norm3,
    buildFrame,
    toWorld,
    dirToWorld,
  } = G;

  const SAKURA_WORD = "iyi ki varsın ";

  function evalCubic(p0, p1, p2, p3, t) {
    const mt = 1 - t;
    return [
      mt * mt * mt * p0[0] + 3 * mt * mt * t * p1[0] + 3 * mt * t * t * p2[0] + t * t * t * p3[0],
      mt * mt * mt * p0[1] + 3 * mt * mt * t * p1[1] + 3 * mt * t * t * p2[1] + t * t * t * p3[1],
      mt * mt * mt * p0[2] + 3 * mt * mt * t * p1[2] + 3 * mt * t * t * p2[2] + t * t * t * p3[2],
    ];
  }

  function build() {
    const { rand, randRange } = G.createRng(20261230);
    const builder = G.createPointBuilder();
    const { pushPoint, addGridSheet } = builder;

    // ---------- 1. Gnarled Sculptural Cherry Blossom Branch (order: 0.0 -> 0.42) ----------
    const BARK_DARK = [66, 38, 42];
    const BARK_MID = [118, 74, 78];
    const BARK_LIGHT = [164, 114, 118];
    const BARK_RIM = [202, 162, 174];

    function buildBranch(curvePts, rStart, rEnd, rows, cols, ordStart, ordEnd) {
      const [p0, p1, p2, p3] = curvePts;
      addGridSheet(
        rows,
        cols,
        (u, s) => {
          const center = evalCubic(p0, p1, p2, p3, s);
          const next = evalCubic(p0, p1, p2, p3, Math.min(1, s + 0.02));
          const prev = evalCubic(p0, p1, p2, p3, Math.max(0, s - 0.02));
          const tangent = norm3(sub3(next, prev));
          const f = buildFrame(tangent);
          const a = u * TAU;
          // Subtle gnarled cherry-wood knots & bark ridges
          const knot = 1.0 + 0.14 * Math.sin(s * 17.0 + a * 2.0) * (1.0 - 0.35 * s) + 0.06 * Math.cos(s * 29.0 - a * 3.0);
          const r = lerp(rStart, rEnd, Math.pow(s, 0.85)) * knot;
          const pos = toWorld(center, f, r * Math.cos(a), 0, r * Math.sin(a));

          const topLight = 0.5 + 0.5 * Math.cos(a - 1.15);
          const ridge = 0.5 + 0.5 * Math.sin(s * 34.0 + a * 4.0);
          let col = mix3(BARK_DARK, BARK_MID, clamp(0.28 + 0.56 * topLight, 0, 1));
          col = mix3(col, BARK_LIGHT, clamp(ridge * 0.28 + topLight * 0.36, 0, 1));
          // Faint cool moonlight graze on upper bark
          col = mix3(col, BARK_RIM, smoothstep(0.76, 1.0, topLight) * 0.42);

          return { pos, col };
        },
        SAKURA_WORD,
        (u, s) => lerp(0.066, 0.052, s),
        (u, s) => lerp(ordStart, ordEnd, s),
        0
      );
    }

    const mainPts = [
      [-2.42, -1.48, -0.22],
      [-0.95, -0.18, 0.16],
      [0.48, 0.34, 0.26],
      [2.12, 1.06, 0.04],
    ];
    const twigLeftPts = [
      evalCubic(...mainPts, 0.32),
      [-0.92, 0.56, 0.06],
      [-0.58, 1.14, -0.1],
      [-0.22, 1.62, -0.16],
    ];
    const twigRightLowPts = [
      evalCubic(...mainPts, 0.56),
      [0.64, -0.02, 0.34],
      [1.08, -0.44, 0.38],
      [1.56, -0.82, 0.34],
    ];
    const twigRightUpPts = [
      evalCubic(...mainPts, 0.68),
      [0.98, 0.92, 0.22],
      [1.22, 1.32, 0.04],
      [1.46, 1.68, -0.1],
    ];

    buildBranch(mainPts, 0.165, 0.03, 96, 14, 0.0, 0.36);
    buildBranch(twigLeftPts, 0.072, 0.022, 42, 10, 0.14, 0.4);
    buildBranch(twigRightLowPts, 0.068, 0.02, 38, 10, 0.22, 0.42);
    buildBranch(twigRightUpPts, 0.056, 0.018, 32, 9, 0.26, 0.42);

    // ---------- 2. Classic 5-Petal Notched Sakura Blossoms ("iyi ki varsın ") ----------
    const HEART_DEEP = [196, 52, 108];
    const PETAL_PINK = [255, 178, 208];
    const PETAL_SNOW = [255, 248, 252];
    const POLLEN_GOLD = [255, 214, 96];

    function buildSakuraFlower(origin, dir, scale = 0.85, rotOffset = 0, stemAnchor = null, orderBase = 0.45) {
      const frame = buildFrame(dir);

      // Tiny slender pedicel stem connecting flower directly to its twig
      if (stemAnchor) {
        const mid = [
          (stemAnchor[0] + origin[0]) * 0.5,
          (stemAnchor[1] + origin[1]) * 0.5 - 0.04,
          (stemAnchor[2] + origin[2]) * 0.5,
        ];
        for (let i = 0; i < 6; i++) {
          const t = i / 5;
          const mt = 1 - t;
          const p = [
            mt * mt * stemAnchor[0] + 2 * mt * t * mid[0] + t * t * origin[0],
            mt * mt * stemAnchor[1] + 2 * mt * t * mid[1] + t * t * origin[1],
            mt * mt * stemAnchor[2] + 2 * mt * t * mid[2] + t * t * origin[2],
          ];
          pushPoint(p, frame.yAxis, mix3([96, 46, 54], [148, 66, 86], t), SAKURA_WORD[i % SAKURA_WORD.length], 0.044, orderBase - 0.03, 0);
        }
      }

      // 5 wide cupped petals with signature sakura tip notch
      for (let k = 0; k < 5; k++) {
        const baseAngle = rotOffset + (k / 5) * TAU;
        const ca = Math.cos(baseAngle);
        const sa = Math.sin(baseAngle);
        const pLen = 0.48 * scale;
        const pWid = 0.25 * scale;

        addGridSheet(
          14,
          9,
          (u, s) => {
            const uu = u * 2 - 1;
            // Broad rounded cherry petal with delicate V-notch cleft at outer tip
            const widthEnv = Math.pow(Math.sin(Math.pow(s, 0.58) * Math.PI * 0.94), 0.72);
            const tipNotch = 1.0 - 0.16 * Math.exp(-Math.pow(uu / 0.24, 2)) * smoothstep(0.66, 1.0, s);
            const rad = (0.04 + pLen * s) * tipNotch;
            const halfW = pWid * widthEnv;
            const cup = (0.14 * Math.sin(s * Math.PI * 0.76) + 0.04 * uu * uu * s) * scale;

            const lx = rad * ca - uu * halfW * sa;
            const lz = rad * sa + uu * halfW * ca;
            const pos = toWorld(origin, frame, lx, cup, lz);

            const throat = 1.0 - smoothstep(0.0, 0.34, s);
            const edgeGlow = smoothstep(0.54, 0.98, s);
            const vein = Math.exp(-Math.pow(uu / 0.16, 2)) * (1.0 - 0.55 * s);

            let col = mix3(PETAL_PINK, PETAL_SNOW, edgeGlow * 0.86);
            col = mix3(col, HEART_DEEP, Math.max(throat * 0.86, vein * 0.28));

            return { pos, col };
          },
          SAKURA_WORD,
          (u, s) => lerp(0.048, 0.056, Math.sin(s * Math.PI)),
          (u, s) => orderBase + 0.06 * s + 0.015 * (k / 5),
          0
        );
      }

      // 14 delicate stamen filaments with golden pollen anthers
      for (let st = 0; st < 14; st++) {
        const a = rotOffset + (st / 14) * TAU + (st % 2) * 0.12;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const len = (st % 2 === 0 ? 0.22 : 0.17) * scale;
        const tipR = len * 0.68;
        const tipY = len * 0.86;
        for (let i = 0; i < 4; i++) {
          const t = i / 3;
          const p = toWorld(origin, frame, tipR * t * ca, 0.03 * scale + tipY * t, tipR * t * sa);
          const col = i < 3 ? mix3([226, 102, 148], [255, 224, 236], t) : POLLEN_GOLD;
          const sz = i < 3 ? 0.034 : 0.046;
          pushPoint(p, dirToWorld(frame, ca * 0.3, 0.95, sa * 0.3), col, SAKURA_WORD[(st + i) % SAKURA_WORD.length], sz, orderBase + 0.08, 0);
        }
      }
    }

    // ---------- 3. Plump Rose-Pink Sakura Buds ("iyi ki varsın ") ----------
    function buildSakuraBud(origin, dir, scale = 0.6, orderBase = 0.52) {
      const frame = buildFrame(dir);
      addGridSheet(
        9,
        8,
        (u, s) => {
          const a = u * TAU;
          const r = 0.1 * scale * Math.sin(Math.pow(s, 0.62) * Math.PI);
          const y = 0.24 * scale * s;
          const pos = toWorld(origin, frame, r * Math.cos(a), y, r * Math.sin(a));
          let col = mix3([126, 46, 58], [218, 86, 134], smoothstep(0.0, 0.4, s));
          col = mix3(col, [255, 206, 226], smoothstep(0.45, 1.0, s));
          return { pos, col };
        },
        SAKURA_WORD,
        0.046,
        (u, s) => orderBase + 0.05 * s,
        0
      );
    }

    // ---------- 4. Tender Spring Cherry Leaves ("iyi ki varsın ") ----------
    function buildSpringLeaf(origin, dir, length = 0.56, width = 0.18, orderBase = 0.48) {
      const frame = buildFrame(dir);
      addGridSheet(
        11,
        7,
        (u, s) => {
          const uu = u * 2 - 1;
          const env = Math.sin(Math.pow(s, 0.68) * Math.PI);
          const lx = uu * width * env;
          const ly = length * s - 0.06 * s * s;
          const lz = -0.08 * s * s + 0.025 * Math.abs(uu) * env;
          const pos = toWorld(origin, frame, lx, ly, lz);
          let col = mix3([42, 86, 46], [122, 162, 82], s);
          // Subtle spring copper-rose blush on leaf edge
          col = mix3(col, [186, 118, 124], smoothstep(0.68, 1.0, Math.abs(uu)) * 0.42);
          return { pos, col };
        },
        SAKURA_WORD,
        0.048,
        (u, s) => orderBase + 0.06 * s,
        0
      );
    }

    // Organic Japanese floral cluster placement along main limb + 3 twigs
    const blossomSpecs = [
      // Lower-left cluster
      { anchor: evalCubic(...mainPts, 0.2), off: [-0.08, 0.24, 0.22], dir: [-0.28, 0.42, 0.86], s: 0.78, rot: 0.2, ord: 0.38 },
      { anchor: evalCubic(...mainPts, 0.24), off: [0.18, -0.22, 0.28], dir: [0.16, -0.18, 0.97], s: 0.68, rot: 0.9, ord: 0.42 },
      // Mid-left & hero center clusters
      { anchor: evalCubic(...mainPts, 0.38), off: [-0.22, 0.22, 0.32], dir: [-0.24, 0.28, 0.93], s: 0.92, rot: 0.45, ord: 0.46 },
      { anchor: evalCubic(...mainPts, 0.44), off: [0.12, -0.2, 0.34], dir: [0.12, -0.06, 0.99], s: 0.84, rot: 1.15, ord: 0.5 },
      { anchor: evalCubic(...mainPts, 0.52), off: [0.04, 0.26, 0.32], dir: [0.06, 0.32, 0.94], s: 0.96, rot: 0.12, ord: 0.52 },
      { anchor: evalCubic(...mainPts, 0.62), off: [0.18, 0.24, 0.3], dir: [0.22, 0.28, 0.93], s: 0.86, rot: 0.72, ord: 0.58 },
      // Right main limb cluster
      { anchor: evalCubic(...mainPts, 0.76), off: [-0.06, -0.24, 0.28], dir: [0.08, -0.12, 0.99], s: 0.8, rot: 1.4, ord: 0.64 },
      { anchor: evalCubic(...mainPts, 0.84), off: [0.1, 0.24, 0.26], dir: [0.26, 0.36, 0.89], s: 0.82, rot: 0.36, ord: 0.68 },
      { anchor: evalCubic(...mainPts, 0.94), off: [0.18, 0.08, 0.22], dir: [0.42, 0.22, 0.88], s: 0.72, rot: 1.0, ord: 0.74 },
      // Upper-left twig blossoms
      { anchor: evalCubic(...twigLeftPts, 0.36), off: [-0.22, 0.16, 0.22], dir: [-0.36, 0.32, 0.88], s: 0.76, rot: 0.6, ord: 0.54 },
      { anchor: evalCubic(...twigLeftPts, 0.62), off: [0.18, 0.18, 0.22], dir: [0.18, 0.36, 0.92], s: 0.84, rot: 0.05, ord: 0.6 },
      { anchor: evalCubic(...twigLeftPts, 0.86), off: [-0.14, 0.22, 0.18], dir: [-0.22, 0.44, 0.87], s: 0.72, rot: 1.1, ord: 0.66 },
      // Lower-right trailing twig blossoms
      { anchor: evalCubic(...twigRightLowPts, 0.38), off: [0.12, -0.22, 0.26], dir: [0.18, -0.22, 0.96], s: 0.78, rot: 0.3, ord: 0.62 },
      { anchor: evalCubic(...twigRightLowPts, 0.68), off: [0.22, -0.1, 0.24], dir: [0.3, 0.06, 0.95], s: 0.74, rot: 0.95, ord: 0.7 },
      { anchor: evalCubic(...twigRightLowPts, 0.92), off: [0.12, -0.18, 0.18], dir: [0.32, -0.16, 0.93], s: 0.64, rot: 1.5, ord: 0.76 },
      // Upper-right fine twig blossoms
      { anchor: evalCubic(...twigRightUpPts, 0.45), off: [-0.16, 0.2, 0.2], dir: [-0.12, 0.38, 0.92], s: 0.74, rot: 0.5, ord: 0.66 },
      { anchor: evalCubic(...twigRightUpPts, 0.76), off: [0.18, 0.18, 0.18], dir: [0.28, 0.34, 0.9], s: 0.68, rot: 1.2, ord: 0.72 },
      { anchor: evalCubic(...twigRightUpPts, 0.96), off: [0.08, 0.22, 0.16], dir: [0.16, 0.46, 0.87], s: 0.62, rot: 0.22, ord: 0.78 },
    ];

    blossomSpecs.forEach((b) => {
      const origin = [b.anchor[0] + b.off[0], b.anchor[1] + b.off[1], b.anchor[2] + b.off[2]];
      buildSakuraFlower(origin, b.dir, b.s, b.rot, b.anchor, b.ord);
    });

    // Plump rose-pink buds nestled near twig tips & clusters
    const budSpecs = [
      { pt: evalCubic(...mainPts, 0.14), dir: [-0.5, 0.6, 0.6], s: 0.82, ord: 0.4 },
      { pt: evalCubic(...mainPts, 0.3), dir: [-0.2, -0.6, 0.7], s: 0.72, ord: 0.46 },
      { pt: evalCubic(...mainPts, 0.48), dir: [0.15, 0.75, 0.6], s: 0.78, ord: 0.54 },
      { pt: evalCubic(...mainPts, 0.7), dir: [0.3, -0.5, 0.7], s: 0.7, ord: 0.62 },
      { pt: evalCubic(...mainPts, 0.98), dir: [0.82, 0.45, 0.32], s: 0.76, ord: 0.76 },
      { pt: evalCubic(...twigLeftPts, 0.24), dir: [-0.65, 0.55, 0.5], s: 0.7, ord: 0.52 },
      { pt: evalCubic(...twigLeftPts, 0.72), dir: [0.5, 0.65, 0.55], s: 0.68, ord: 0.64 },
      { pt: evalCubic(...twigLeftPts, 0.98), dir: [0.25, 0.88, 0.35], s: 0.78, ord: 0.7 },
      { pt: evalCubic(...twigRightLowPts, 0.25), dir: [-0.3, -0.75, 0.55], s: 0.66, ord: 0.6 },
      { pt: evalCubic(...twigRightLowPts, 0.84), dir: [0.65, -0.45, 0.6], s: 0.72, ord: 0.74 },
      { pt: evalCubic(...twigRightUpPts, 0.3), dir: [-0.45, 0.7, 0.5], s: 0.64, ord: 0.64 },
      { pt: evalCubic(...twigRightUpPts, 0.88), dir: [0.55, 0.72, 0.4], s: 0.66, ord: 0.76 },
    ];
    budSpecs.forEach((b) => buildSakuraBud(b.pt, b.dir, b.s, b.ord));

    // Small tender spring leaves tucked sparingly around clusters
    const leafAnchors = [
      { pt: evalCubic(...mainPts, 0.18), dir: [-0.72, -0.45, 0.52], l: 0.52, w: 0.16, ord: 0.42 },
      { pt: evalCubic(...mainPts, 0.28), dir: [-0.48, 0.72, 0.42], l: 0.48, w: 0.15, ord: 0.46 },
      { pt: evalCubic(...mainPts, 0.4), dir: [0.32, -0.68, 0.62], l: 0.54, w: 0.17, ord: 0.5 },
      { pt: evalCubic(...mainPts, 0.54), dir: [-0.35, -0.62, 0.66], l: 0.5, w: 0.16, ord: 0.56 },
      { pt: evalCubic(...mainPts, 0.64), dir: [0.42, 0.74, 0.46], l: 0.48, w: 0.15, ord: 0.6 },
      { pt: evalCubic(...mainPts, 0.8), dir: [0.68, -0.5, 0.5], l: 0.5, w: 0.16, ord: 0.66 },
      { pt: evalCubic(...mainPts, 0.9), dir: [0.76, 0.42, 0.42], l: 0.44, w: 0.14, ord: 0.72 },
      { pt: evalCubic(...twigLeftPts, 0.44), dir: [-0.78, 0.35, 0.42], l: 0.46, w: 0.15, ord: 0.56 },
      { pt: evalCubic(...twigLeftPts, 0.78), dir: [-0.62, 0.62, 0.42], l: 0.42, w: 0.14, ord: 0.66 },
      { pt: evalCubic(...twigRightLowPts, 0.52), dir: [0.76, -0.25, 0.56], l: 0.46, w: 0.15, ord: 0.66 },
      { pt: evalCubic(...twigRightLowPts, 0.8), dir: [-0.3, -0.78, 0.5], l: 0.42, w: 0.14, ord: 0.72 },
      { pt: evalCubic(...twigRightUpPts, 0.6), dir: [0.72, 0.55, 0.36], l: 0.42, w: 0.14, ord: 0.7 },
    ];
    leafAnchors.forEach((lf) => buildSpringLeaf(lf.pt, lf.dir, lf.l, lf.w, lf.ord));

    // ---------- 5. Subtle Background ASCII Crescent Moon (hilal, grp = 32) ----------
    // Placed cleanly in open upper-left sky so the entire crescent frames the sakura branch!
    const moonCX = -1.68;
    const moonCY = 1.88;
    const moonZ = -1.85;
    const outerR = 0.92;
    const innerOffX = 0.36;
    const innerOffY = 0.14;
    const innerR = 0.78;

    const moonCols = 40;
    const moonRows = 40;
    let mIdx = 0;
    for (let r = 0; r < moonRows; r++) {
      const y = lerp(-outerR, outerR, r / (moonRows - 1));
      for (let c = 0; c < moonCols; c++) {
        const x = lerp(-outerR, outerR, c / (moonCols - 1));
        const dOut = Math.hypot(x, y);
        const dIn = Math.hypot(x - innerOffX, y - innerOffY);
        if (dOut > outerR || dIn < innerR) continue;
        // Soft ethereal crescent glow — brighter along outer rim, softly fading inside
        const rimT = smoothstep(outerR * 0.5, outerR, dOut);
        const innerFade = smoothstep(innerR, innerR + 0.18, dIn);
        const tone = clamp(0.32 + 0.48 * rimT + 0.2 * innerFade, 0, 1);
        const col = mix3([156, 148, 178], [246, 240, 255], tone);
        const ch = SAKURA_WORD[mIdx % SAKURA_WORD.length];
        mIdx++;
        pushPoint(
          [moonCX + x, moonCY + y, moonZ],
          [0, 0, 1],
          col,
          ch,
          0.068,
          0.16 + 0.24 * ((y + outerR) / (outerR * 2)),
          32
        );
      }
    }

    // ---------- 6. Continuous Drifting 3D Sakura Petals (hanafubuki, grp = 30) ----------
    for (let i = 0; i < 165; i++) {
      const px = randRange(-2.9, 2.9);
      const py = randRange(-2.6, 2.8);
      const pz = randRange(-1.4, 1.5);
      const fallSpeed = randRange(0.22, 0.44);
      const phase = randRange(0, TAU);
      const swayAmp = randRange(0.25, 0.58);
      const col = mix3([255, 174, 210], [255, 240, 248], rand());
      const ch = SAKURA_WORD[i % SAKURA_WORD.length];
      pushPoint(
        [px, py, pz],
        [fallSpeed, phase, swayAmp],
        col,
        ch === " " ? "·" : ch,
        randRange(0.072, 0.105),
        randRange(0.56, 0.9),
        30
      );
    }

    // ---------- 7. Twinkling Stardust / Firefly Motes (grp = 31) ----------
    for (let i = 0; i < 75; i++) {
      const px = randRange(-2.9, 2.9);
      const py = randRange(-1.9, 2.7);
      const pz = randRange(-1.7, 1.2);
      const twinkleSpeed = randRange(1.2, 3.0);
      const phase = randRange(0, TAU);
      const driftAmp = randRange(0.06, 0.14);
      const isGold = rand() < 0.62;
      const col = isGold
        ? mix3([246, 206, 128], [255, 244, 204], rand())
        : mix3([255, 192, 220], [255, 232, 244], rand());
      const ch = rand() < 0.72 ? "·" : rand() < 0.18 ? "♡" : SAKURA_WORD[i % SAKURA_WORD.length];
      pushPoint(
        [px, py, pz],
        [twinkleSpeed, phase, driftAmp],
        col,
        ch === " " ? "·" : ch,
        randRange(0.048, 0.082),
        randRange(0.62, 0.96),
        31
      );
    }

    return {
      ...builder.finalize(),
      butterflies: [],
      tagOrigin: [0, 0, 0],
    };
  }

  G.register({
    id: "sakura-dali",
    name: "Sakura Dalı",
    accent: "#ffb3cc",
    bgGlow: "rgba(96, 42, 68, 0.16)",
    hasTag: false,
    revealDuration: 2.8,
    camera: {
      yaw: 0.0,
      pitch: 0.06,
      dist: 9.2,
      targetX: 0.0,
      targetY: 0.12,
      mobileDist: 11.8,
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
