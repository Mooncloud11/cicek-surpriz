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
    scale3,
    norm3,
    buildFrame,
    toWorld,
    dirToWorld,
  } = G;

  const DOME_CENTER = [0, 0.85, 0];
  const BOW_Y = -1.78;
  const BOW_KNOT_ANCHOR = [0.06, BOW_Y, 0.48];
  const TAG_EYELET = [1.68, -1.86, 0.88];
  const TAG_FRAME = (() => {
    const zRot = (-3 * Math.PI) / 180;
    const yRot = (-6 * Math.PI) / 180;
    const cz = Math.cos(zRot), sz = Math.sin(zRot);
    const cy = Math.cos(yRot), sy = Math.sin(yRot);
    const rot = (x, y, z) => {
      const x1 = x * cz - y * sz;
      const y1 = x * sz + y * cz;
      const z1 = z;
      return norm3([x1 * cy + z1 * sy, y1, -x1 * sy + z1 * cy]);
    };
    return {
      xAxis: rot(1, 0, 0),
      yAxis: rot(0, 1, 0),
      zAxis: rot(0, 0, 1),
    };
  })();
  const TAG_CENTER = toWorld(TAG_EYELET, TAG_FRAME, 0, -0.46, 0);

  let morphoMeta = null;

  function build() {
    const { randRange } = G.createRng(20261225);
    const { rand } = G.createRng(20261226);
    const builder = G.createPointBuilder();
    const { pushPoint, addGridSheet } = builder;

    // ---------- 1. Wrapping Paper ("paper ") ----------
    const PAPER_DARK = [108, 56, 74];
    const PAPER_MID = [174, 108, 132];
    const PAPER_LIGHT = [226, 168, 188];
    const PAPER_RIM = [255, 232, 240];

    addGridSheet(
      76,
      220,
      (u, s) => {
        const a = (u - 0.5) * TAU;
        const frontFactor = Math.cos(a);
        const sideFactor = Math.abs(Math.sin(a));

        const topY =
          -0.06 +
          0.98 * Math.pow((1 - frontFactor) * 0.5, 1.25) +
          0.42 * Math.pow(sideFactor, 1.8) +
          0.06 * Math.cos(a * 4.0) +
          0.04 * Math.sin(a * 8.0);

        const y = lerp(BOW_Y, topY, s);
        const baseR = lerp(0.36, 1.96, Math.pow(s, 0.96));
        const fold =
          0.5 +
          0.5 * Math.sin(a * 8.0 + s * 1.1) * 0.58 +
          0.5 * Math.cos(a * 4.0 - s * 1.4) * 0.42;
        const flareLip = 0.22 * Math.pow(smoothstep(0.68, 1.0, s), 1.65);
        const r =
          baseR * (1.0 + 0.08 * (1 - frontFactor) * 0.5) +
          (fold - 0.5) * 0.1 * smoothstep(0.08, 0.9, s) +
          flareLip * (0.35 + 0.65 * sideFactor);

        const frontOverlap = Math.exp(-Math.pow((frontFactor - 1.0) / 0.14, 2)) * 0.032 * smoothstep(0.1, 0.8, s);
        const rr = r + frontOverlap;

        const tone =
          0.56 +
          0.18 * (fold - 0.4) +
          0.24 * smoothstep(0.28, 1.0, s) -
          0.38 * Math.exp(-Math.pow((s - 0.06) / 0.08, 2)) -
          0.14 * Math.max(0, -frontFactor);

        let col = mix3(PAPER_DARK, PAPER_MID, smoothstep(0.0, 0.52, clamp(tone, 0, 1)));
        col = mix3(col, PAPER_LIGHT, smoothstep(0.42, 1.0, clamp(tone, 0, 1)));
        col = mix3(col, PAPER_RIM, 0.68 * smoothstep(0.96, 0.996, s));

        return { pos: [rr * Math.sin(a), y, rr * Math.cos(a)], col };
      },
      "paper ",
      (u, s) => lerp(0.06, 0.068, s),
      (u, s) => 0.06 + 0.3 * s + 0.03 * rand(),
      0
    );

    const wingSpecs = [
      { angle: Math.PI, span: 1.48, height: 1.44, rOff: 0.24, tint: [226, 174, 192] },
      { angle: Math.PI * 0.66, span: 0.92, height: 1.12, rOff: 0.28, tint: [216, 154, 176] },
      { angle: -Math.PI * 0.66, span: 0.92, height: 1.12, rOff: 0.28, tint: [216, 154, 176] },
    ];

    for (const w of wingSpecs) {
      addGridSheet(
        28,
        56,
        (u, s) => {
          const uu = u * 2 - 1;
          const a = w.angle + uu * w.span * (0.45 + 0.55 * s);
          const arch = 1.0 - Math.pow(uu, 2.2) * 0.45;
          const topY = lerp(0.28, w.height, arch);
          const y = lerp(BOW_Y + 0.35, topY, s);
          const pleat = Math.sin(uu * 6.0) * 0.045 * s;
          const r = lerp(0.42, 2.08 + w.rOff, Math.pow(s, 0.92)) + pleat + 0.16 * smoothstep(0.68, 1.0, s);

          const shade = 0.62 + 0.26 * s + 0.1 * Math.cos(uu * 4.5) - 0.18 * (1 - arch);
          let col = mix3([124, 68, 88], w.tint, clamp(shade, 0, 1));
          col = mix3(col, [255, 232, 240], 0.65 * smoothstep(0.93, 1.0, s));
          return { pos: [r * Math.sin(a), y, r * Math.cos(a)], col };
        },
        "paper ",
        0.066,
        (u, s) => 0.12 + 0.26 * s,
        0
      );
    }

    addGridSheet(
      32,
      104,
      (u, s) => {
        const a = u * TAU;
        const y = lerp(BOW_Y, -2.74, s);
        const ripple = 0.072 * Math.sin(a * 6.0 + s * 1.1) + 0.042 * Math.cos(a * 11.0 - s * 1.6);
        const r = lerp(0.35, 0.66, Math.pow(s, 0.78)) + ripple * s;
        const tone = 0.56 + 0.24 * Math.sin(a * 6.0) * 0.5 - 0.32 * smoothstep(0.72, 1.0, s);
        let col = mix3([96, 48, 66], [220, 158, 180], clamp(tone, 0, 1));
        col = mix3(col, [246, 204, 218], 0.45 * smoothstep(0.88, 1.0, s) * (0.5 + 0.5 * Math.sin(a * 6.0)));
        return { pos: [r * Math.sin(a), y, r * Math.cos(a)], col };
      },
      "paper ",
      0.062,
      (u, s) => 0.02 + 0.2 * s,
      0
    );

    // ---------- 2. White Satin Ribbon Bow ("ribbon ") ----------
    const RIB_DARK = [182, 162, 172];
    const RIB_MID = [234, 224, 230];
    const RIB_LIGHT = [255, 251, 253];

    addGridSheet(
      12,
      78,
      (u, v) => {
        const a = u * TAU;
        const vv = v * 2 - 1;
        const y = BOW_Y + vv * 0.145;
        const r = 0.382 + 0.022 * Math.cos(vv * Math.PI * 0.5) + 0.015 * Math.cos(a * 2.0);
        const sheen = 0.55 + 0.35 * Math.cos(vv * Math.PI * 0.5) + 0.1 * Math.cos(a - 0.5);
        return { pos: [r * Math.sin(a), y, r * Math.cos(a)], col: mix3(RIB_DARK, RIB_LIGHT, clamp(sheen, 0, 1)) };
      },
      "ribbon ",
      0.072,
      0.16,
      0
    );

    addGridSheet(
      14,
      20,
      (u, v) => {
        const uu = u * 2 - 1;
        const vv = v * 2 - 1;
        const x = uu * 0.18;
        const y = BOW_Y + vv * 0.16;
        const bulge = Math.sqrt(Math.max(0.05, 1.0 - 0.55 * uu * uu - 0.5 * vv * vv));
        const z = 0.38 + 0.15 * bulge;
        return { pos: [x, y, z], col: mix3(RIB_MID, RIB_LIGHT, clamp(0.35 + 0.65 * bulge, 0, 1)) };
      },
      "ribbon ",
      0.072,
      0.2,
      0
    );

    for (const side of [-1, 1]) {
      addGridSheet(
        22,
        42,
        (u, v) => {
          const t = u * TAU;
          const w = v * 2 - 1;
          const lobe = Math.pow(Math.sin(t * 0.5), 0.72);
          const x = side * (0.1 + 0.68 * Math.sin(t * 0.5) * (0.78 + 0.22 * Math.cos(w * 0.8)));
          const y = BOW_Y + 0.06 + 0.24 * Math.sin(t) * lobe + 0.05 * w * (1 - Math.cos(t * 0.5));
          const z = 0.42 + 0.2 * Math.sin(t * 0.5) - 0.14 * Math.pow(Math.cos(t), 2) + 0.11 * w;
          const pinch = smoothstep(0.0, 0.26, Math.sin(t * 0.5));
          const bandY = y + w * 0.13 * pinch;
          const sheen = 0.38 + 0.48 * (0.5 + 0.5 * Math.sin(t + 0.4)) + 0.18 * (1 - w * w);
          return { pos: [x, bandY, z], col: mix3(RIB_DARK, RIB_LIGHT, clamp(sheen, 0, 1)) };
        },
        "ribbon ",
        0.074,
        (u) => 0.2 + 0.12 * Math.sin(u * Math.PI),
        0
      );

      addGridSheet(
        28,
        14,
        (u, s) => {
          const w = u * 2 - 1;
          const width = lerp(0.08, 0.16, s);
          const x = side * (0.12 + 0.36 * s + 0.07 * Math.sin(s * 3.8)) + w * width;
          const y = BOW_Y - 0.08 - 0.72 * s;
          const z = 0.44 + 0.12 * Math.sin(s * 2.4) + 0.04 * s + 0.025 * Math.cos(w * 2.0);
          if (s > 0.88 && Math.abs(w) < ((s - 0.88) / 0.12) * 0.85) {
            return { skip: true };
          }
          const sheen = 0.45 + 0.45 * (1 - s * 0.4) - 0.14 * Math.abs(w);
          return { pos: [x, y, z], col: mix3(RIB_DARK, RIB_LIGHT, clamp(sheen, 0, 1)) };
        },
        "ribbon ",
        0.07,
        (u, s) => 0.22 + 0.14 * s,
        0
      );
    }

    // ---------- 3. Stargazer Lilies ("lily & bloom ") ----------
    function buildStargazerLily(origin, dir, scale = 1.0, rotOffset = 0, orderBase = 0.38) {
      const frame = buildFrame(dir);
      const THROAT = [196, 212, 118];
      const DEEP_MAG = [178, 22, 86];
      const BRIGHT_PINK = [238, 86, 148];
      const WHITE_EDGE = [255, 244, 248];
      const SPECKLE = [110, 12, 48];

      for (let k = 0; k < 6; k++) {
        const isOuter = k % 2 === 1;
        const baseAngle = rotOffset + (k / 6) * TAU;
        const pLen = (isOuter ? 1.08 : 1.02) * scale;
        const pWid = (isOuter ? 0.32 : 0.38) * scale;
        const liftBias = isOuter ? -0.05 : 0.08;

        addGridSheet(
          24,
          15,
          (u, s) => {
            const uu = u * 2 - 1;
            const widthEnv = Math.sin(Math.pow(s, 0.72) * Math.PI) * (1.0 - 0.18 * s * s);
            const halfW = pWid * widthEnv;
            const ruffle = 0.032 * scale * Math.pow(Math.abs(uu), 2.1) * Math.sin(s * 11.0 + k * 1.7);
            const rad = 0.04 + pLen * (0.94 * s + 0.08 * Math.sin(s * 2.2));
            const height =
              (0.46 * Math.sin(s * 1.92) - 0.36 * Math.pow(smoothstep(0.55, 1.0, s), 1.55) + liftBias * s) *
                scale +
              ruffle;
            const cup = -0.065 * scale * (1.0 - Math.pow(Math.abs(uu), 1.6)) * Math.sin(s * Math.PI);
            const ca = Math.cos(baseAngle);
            const sa = Math.sin(baseAngle);
            const lx = rad * ca - uu * halfW * sa;
            const lz = rad * sa + uu * halfW * ca;
            const ly = height + cup;
            const pos = toWorld(origin, frame, lx, ly, lz);

            const edgeMask = smoothstep(0.56, 0.94, Math.abs(uu));
            const tipMask = smoothstep(0.76, 0.98, s);
            const throatMask = 1.0 - smoothstep(0.0, 0.24, s);
            const midrib = Math.exp(-Math.pow(uu / 0.12, 2)) * (1.0 - 0.55 * s);

            let col = mix3(DEEP_MAG, BRIGHT_PINK, smoothstep(0.08, 0.72, s));
            col = mix3(col, WHITE_EDGE, Math.max(edgeMask * 0.92, tipMask * 0.86));
            col = mix3(col, THROAT, throatMask * 0.85);
            col = mix3(col, [160, 16, 72], midrib * 0.45);

            const spHash = Math.sin(s * 54.0 + uu * 28.0 + k * 7.3) * Math.cos(s * 39.0 - uu * 41.0);
            if (s > 0.14 && s < 0.68 && Math.abs(uu) < 0.66 && spHash > 0.76) {
              col = mix3(col, SPECKLE, 0.82);
            }
            return { pos, col };
          },
          "lily & bloom ",
          (u, s) => lerp(0.056, 0.068, Math.sin(s * Math.PI)),
          (u, s) => orderBase + 0.22 * s + 0.04 * (k / 6),
          0
        );
      }

      for (let st = 0; st < 6; st++) {
        const a = rotOffset + (st / 6) * TAU + 0.26;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const stLen = 0.62 * scale;
        for (let i = 0; i < 12; i++) {
          const s = i / 11;
          const r = (0.04 + 0.22 * Math.pow(s, 1.35)) * scale;
          const y = (0.08 + stLen * s - 0.05 * s * s) * scale;
          const p = toWorld(origin, frame, r * ca, y, r * sa);
          const n = dirToWorld(frame, ca * 0.4, 0.9, sa * 0.4);
          pushPoint(p, n, mix3([186, 214, 146], [250, 224, 198], s), "lily & bloom "[i % 13], 0.042, orderBase + 0.24, 0);
        }
        const tipR = 0.26 * scale;
        const tipY = 0.66 * scale;
        for (let j = 0; j < 8; j++) {
          const t = (j / 7) * 2 - 1;
          const p = toWorld(
            origin,
            frame,
            tipR * ca - t * 0.07 * scale * sa,
            tipY + Math.cos(t * 1.4) * 0.03 * scale,
            tipR * sa + t * 0.07 * scale * ca
          );
          const n = dirToWorld(frame, ca, 0.85, sa);
          const col = mix3([168, 62, 22], [238, 134, 46], 0.5 + 0.5 * Math.cos(t * 1.5));
          pushPoint(p, n, col, "bloom"[j % 5], 0.056, orderBase + 0.26, 0);
        }
      }

      for (let i = 0; i < 8; i++) {
        const s = i / 7;
        const p = toWorld(origin, frame, 0, (0.1 + 0.58 * s) * scale, 0);
        pushPoint(p, frame.yAxis, mix3([166, 206, 118], [242, 248, 224], s), "lily"[i % 4], 0.046, orderBase + 0.24, 0);
      }
    }

    const lilySpecs = [
      { pos: [0.02, 0.58, 1.38], dir: [0.02, 0.34, 0.94], scale: 1.08, rot: 0.22 },
      { pos: [-1.1, 0.72, 0.92], dir: [-0.62, 0.42, 0.66], scale: 0.96, rot: 0.88 },
      { pos: [1.04, 0.96, 0.78], dir: [0.56, 0.52, 0.64], scale: 0.96, rot: 0.52 },
      { pos: [1.04, 0.66, -0.44], dir: [0.76, 0.48, -0.44], scale: 0.88, rot: 1.25 },
      { pos: [-0.46, 1.32, -0.74], dir: [-0.36, 0.68, -0.64], scale: 0.92, rot: 0.14 },
      { pos: [0.46, 0.78, -1.08], dir: [0.34, 0.48, -0.81], scale: 0.88, rot: 0.72 },
    ];
    lilySpecs.forEach((l, i) => buildStargazerLily(l.pos, l.dir, l.scale, l.rot, 0.36 + i * 0.03));

    // ---------- 4. Dusty Pink & Cream-Blush Roses ("rose ") ----------
    function buildRose(origin, dir, scale, palette, orderBase) {
      const frame = buildFrame(dir);
      const numPetals = 20;
      for (let k = 0; k < numPetals; k++) {
        const q = (k + 0.5) / numPetals;
        const angle = k * GOLDEN;
        const lean = lerp(0.08, 1.18, Math.pow(q, 1.12));
        const span = lerp(1.18, 0.92, q);
        const pHeight = lerp(0.24, 0.58, Math.pow(q, 0.85)) * scale;
        const baseR = lerp(0.04, 0.36, Math.pow(q, 1.08)) * scale;
        const rows = q < 0.35 ? 6 : 8;
        const cols = q < 0.35 ? 6 : 8;

        for (let r = 0; r < rows; r++) {
          const s = r / (rows - 1);
          const curl = 0.42 * q * smoothstep(0.58, 1.0, s);
          for (let c = 0; c < cols; c++) {
            const u = (c / (cols - 1)) * 2 - 1;
            const edgeShape = 1.0 - 0.24 * Math.pow(Math.abs(u), 2.3);
            const ss = s * edgeShape;
            const a = angle + u * span * (0.68 + 0.32 * ss);
            const rad = baseR + Math.sin(lean) * pHeight * ss + curl * scale * ss * 0.48;
            const h = Math.cos(lean) * pHeight * ss - 0.08 * scale * u * u * q;
            const pos = toWorld(origin, frame, rad * Math.cos(a), h, rad * Math.sin(a));
            const n = dirToWorld(frame, Math.cos(a) * (0.55 + 0.35 * q), 0.72 - 0.28 * q, Math.sin(a) * (0.55 + 0.35 * q));

            const tone = clamp(0.18 * (1 - q) + 0.58 * q + 0.28 * ss, 0, 1);
            let col = mix3(palette.inner, palette.mid, smoothstep(0.0, 0.58, tone));
            col = mix3(col, palette.outer, smoothstep(0.5, 1.0, tone));
            col = mix3(col, palette.rim, 0.42 * smoothstep(0.84, 1.0, ss));
            pushPoint(pos, n, col, "rose "[(c + r * 2 + k) % 5], lerp(0.052, 0.064, q), orderBase + 0.14 * q, 0);
          }
        }
      }
    }

    const palettes = [
      { inner: [132, 38, 68], mid: [208, 102, 134], outer: [244, 184, 200], rim: [255, 232, 240] },
      { inner: [158, 82, 98], mid: [222, 154, 168], outer: [248, 218, 220], rim: [255, 244, 242] },
      { inner: [148, 34, 74], mid: [198, 78, 118], outer: [234, 152, 182], rim: [254, 214, 228] },
    ];

    const roseSpecs = [
      { pos: [-0.54, 0.64, 1.06], dir: [-0.42, 0.44, 0.79], scale: 0.86, pal: 1 },
      { pos: [0.64, 0.62, 1.04], dir: [0.48, 0.44, 0.76], scale: 0.86, pal: 0 },
      { pos: [-0.04, 1.24, 0.86], dir: [-0.05, 0.74, 0.67], scale: 0.96, pal: 1 },
      { pos: [0.5, 1.32, 0.42], dir: [0.38, 0.82, 0.42], scale: 0.92, pal: 0 },
      { pos: [-0.72, 1.22, 0.22], dir: [-0.6, 0.76, 0.24], scale: 0.9, pal: 2 },
      { pos: [0.02, 1.56, -0.06], dir: [0.02, 0.98, -0.06], scale: 1.02, pal: 0 },
      { pos: [1.14, 0.78, 0.22], dir: [0.84, 0.52, 0.18], scale: 0.84, pal: 2 },
      { pos: [-1.14, 0.8, 0.12], dir: [-0.84, 0.52, 0.12], scale: 0.84, pal: 0 },
      { pos: [0.74, 1.18, -0.44], dir: [0.6, 0.72, -0.35], scale: 0.9, pal: 1 },
      { pos: [-0.88, 1.06, -0.52], dir: [-0.7, 0.64, -0.32], scale: 0.88, pal: 1 },
      { pos: [-0.14, 0.86, -1.08], dir: [-0.12, 0.54, -0.83], scale: 0.9, pal: 0 },
      { pos: [0.84, 0.74, -0.84], dir: [0.66, 0.46, -0.59], scale: 0.82, pal: 1 },
      { pos: [-0.94, 0.72, -0.76], dir: [-0.74, 0.44, -0.51], scale: 0.84, pal: 2 },
      { pos: [0.22, 1.32, -0.76], dir: [0.18, 0.78, -0.6], scale: 0.92, pal: 2 },
      { pos: [-0.04, 0.16, 1.18], dir: [-0.04, 0.24, 0.97], scale: 0.76, pal: 2 },
    ];
    roseSpecs.forEach((r, i) => buildRose(r.pos, r.dir, r.scale, palettes[r.pal], 0.42 + i * 0.018));

    // ---------- 5. Dark Emerald Foliage ("leaf ") ----------
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * TAU + randRange(-0.1, 0.1);
      const isLower = i % 2 === 0;
      const rad = isLower ? 1.18 : 0.98;
      const y = isLower ? randRange(0.42, 0.66) : randRange(0.76, 1.08);
      const origin = [rad * Math.sin(a), y, rad * Math.cos(a)];
      const dir = norm3([Math.sin(a) * 0.64, isLower ? 0.68 : 0.82, Math.cos(a) * 0.64]);
      const frame = buildFrame(dir);
      const length = randRange(0.68, 0.92);
      const width = randRange(0.2, 0.28);
      const orderBase = 0.24 + (i / 22) * 0.16;

      addGridSheet(
        14,
        9,
        (u, s) => {
          const uu = u * 2 - 1;
          const env = Math.sin(Math.pow(s, 0.78) * Math.PI);
          const pos = toWorld(
            origin,
            frame,
            uu * width * env,
            length * s - 0.18 * s * s,
            -0.14 * Math.pow(s, 1.6) + 0.04 * Math.abs(uu) * env
          );
          const vein = Math.exp(-Math.pow(uu / 0.16, 2));
          let col = mix3([18, 52, 30], [64, 128, 76], lerp(0.12, 0.88, s));
          col = mix3(col, [104, 166, 108], vein * 0.42);
          return { pos, col };
        },
        "leaf ",
        0.082,
        (u, s) => orderBase + 0.12 * s,
        0
      );
    }

    // ---------- 6. Blue Morpho Butterfly (slot 0) ----------
    morphoMeta = G.addButterfly(builder, {
      slot: 0,
      perch: [-0.74, 1.48, 0.96],
      fwd: [0.16, 0.24, 0.96],
      up: [-0.14, 0.96, -0.22],
      scale: 0.92,
      word: "morpho & fly ",
      bodyWord: "morpho",
      orderBase: 0.74,
      palette: {
        darkEdge: [12, 18, 36],
        deep: [22, 92, 218],
        mid: [56, 198, 255],
        high: [176, 240, 255],
        vein: [14, 34, 86],
        dot: [242, 248, 255],
        body: [24, 34, 58],
        antenna: [120, 178, 224],
      },
    });

    // ---------- 7. 3D Micro-ASCII Hang-Tag & Twine ----------
    const p0 = BOW_KNOT_ANCHOR;
    const p1 = [0.58, -1.66, 0.86];
    const p2 = [1.34, -1.64, 0.92];
    const p3 = TAG_EYELET;
    const TWINE_WORD = "·ribbon ";
    for (let i = 0; i <= 54; i++) {
      const t = i / 54;
      const mt = 1 - t;
      const pos = [
        mt * mt * mt * p0[0] + 3 * mt * mt * t * p1[0] + 3 * mt * t * t * p2[0] + t * t * t * p3[0],
        mt * mt * mt * p0[1] + 3 * mt * mt * t * p1[1] + 3 * mt * t * t * p2[1] + t * t * t * p3[1],
        mt * mt * mt * p0[2] + 3 * mt * mt * t * p1[2] + 3 * mt * t * t * p2[2] + t * t * t * p3[2],
      ];
      const col = mix3([242, 224, 218], [255, 246, 240], Math.sin(t * Math.PI));
      pushPoint(pos, TAG_FRAME.zAxis, col, i % 2 === 0 ? "·" : TWINE_WORD[i % TWINE_WORD.length], 0.048, 0.56 + 0.1 * t, 0);
    }

    const W = 2.04;
    const H = 1.08;
    const hw = W * 0.5;
    const hh = H * 0.5;
    const chamfer = 0.15;

    function insideTag(lx, ly) {
      if (Math.abs(lx) > hw || Math.abs(ly) > hh) return false;
      if (ly > hh - chamfer && Math.abs(lx) > hw - chamfer) {
        return Math.abs(lx) - (hw - chamfer) + (ly - (hh - chamfer)) <= chamfer;
      }
      return true;
    }

    const BG_WORD = "love · ";
    for (let r = 0; r < 26; r++) {
      const ly = lerp(-hh + 0.025, hh - 0.025, r / 25);
      for (let c = 0; c < 46; c++) {
        const lx = lerp(-hw + 0.025, hw - 0.025, c / 45);
        if (!insideTag(lx, ly)) continue;
        if (Math.hypot(lx, ly - 0.46) < 0.058) continue;
        pushPoint(toWorld(TAG_CENTER, TAG_FRAME, lx, ly, 0), TAG_FRAME.zAxis, [26, 12, 20], BG_WORD[(c + r * 3) % BG_WORD.length], 0.1, 0.62, 4);
      }
    }

    const perimeter = [];
    const pushSeg = (ax, ay, bx, by, steps) => {
      for (let i = 0; i < steps; i++) {
        const t = i / steps;
        perimeter.push([lerp(ax, bx, t), lerp(ay, by, t)]);
      }
    };
    pushSeg(-hw, -hh, hw, -hh, 44);
    pushSeg(hw, -hh, hw, hh - chamfer, 22);
    pushSeg(hw, hh - chamfer, hw - chamfer, hh, 6);
    pushSeg(hw - chamfer, hh, -hw + chamfer, hh, 36);
    pushSeg(-hw + chamfer, hh, -hw, hh - chamfer, 6);
    pushSeg(-hw, hh - chamfer, -hw, -hh, 22);

    const BORDER_WORD = "love · paper · ";
    for (let i = 0; i < perimeter.length; i++) {
      const [lx, ly] = perimeter[i];
      const col = mix3([232, 154, 184], [255, 228, 240], 0.5 + 0.5 * Math.sin(i * 0.25));
      const ch = BORDER_WORD[i % BORDER_WORD.length];
      pushPoint(toWorld(TAG_CENTER, TAG_FRAME, lx, ly, 0.022), TAG_FRAME.zAxis, col, ch, 0.064, 0.64, 4);
      pushPoint(toWorld(TAG_CENTER, TAG_FRAME, lx, ly, -0.022), scale3(TAG_FRAME.zAxis, -1), col, ch, 0.064, 0.64, 4);
    }

    const innerOff = 0.085;
    for (const [cx, cy] of [
      [-hw + innerOff, -hh + innerOff],
      [hw - innerOff, -hh + innerOff],
      [-hw + innerOff, hh - innerOff - 0.06],
      [hw - innerOff, hh - innerOff - 0.06],
    ]) {
      pushPoint(toWorld(TAG_CENTER, TAG_FRAME, cx, cy, 0.026), TAG_FRAME.zAxis, [246, 198, 218], "·", 0.052, 0.66, 4);
    }

    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * TAU;
      const lx = Math.cos(a) * 0.066;
      const ly = 0.46 + Math.sin(a) * 0.066;
      const col = mix3([216, 178, 120], [254, 232, 182], 0.5 + 0.5 * Math.sin(a * 2));
      pushPoint(toWorld(TAG_CENTER, TAG_FRAME, lx, ly, 0.028), TAG_FRAME.zAxis, col, "o", 0.044, 0.66, 4);
      pushPoint(toWorld(TAG_CENTER, TAG_FRAME, lx, ly, -0.028), scale3(TAG_FRAME.zAxis, -1), col, "o", 0.044, 0.66, 4);
    }

    pushPoint(toWorld(TAG_CENTER, TAG_FRAME, 0, 0.32, 0.036), TAG_FRAME.zAxis, [252, 114, 172], "♡", 0.115, 0.72, 4);
    pushPoint(toWorld(TAG_CENTER, TAG_FRAME, 0, 0.08, -0.036), scale3(TAG_FRAME.zAxis, -1), [244, 128, 178], "♡", 0.16, 0.72, 4);

    const backWord = "seni seviyorum";
    for (let i = 0; i < backWord.length; i++) {
      const ch = backWord[i];
      if (ch === " ") continue;
      const lx = (i - (backWord.length - 1) * 0.5) * -0.074;
      pushPoint(toWorld(TAG_CENTER, TAG_FRAME, lx, -0.14, -0.036), scale3(TAG_FRAME.zAxis, -1), [244, 198, 218], ch, 0.092, 0.74, 5);
    }

    const lines = [
      { text: "seni seviyorum güzelim :)", y: 0.15, col: [255, 222, 236] },
      { text: "senden güzel olmasalar da", y: -0.02, col: [255, 248, 250] },
      { text: "böyle bir buket vermek", y: -0.19, col: [255, 248, 250] },
      { text: "istedim sana", y: -0.36, col: [255, 214, 232] },
    ];
    for (const line of lines) {
      const len = line.text.length;
      for (let i = 0; i < len; i++) {
        const ch = line.text[i];
        if (ch === " ") continue;
        const lx = (i - (len - 1) * 0.5) * 0.072;
        pushPoint(toWorld(TAG_CENTER, TAG_FRAME, lx, line.y, 0.042), TAG_FRAME.zAxis, line.col, ch, 0.114, 0.74 + i * 0.004, 5);
      }
    }

    builder.applyDomeAO(DOME_CENTER, 0.0, 1.35, 0.72);
    return {
      ...builder.finalize(),
      butterflies: [morphoMeta],
      tagOrigin: TAG_EYELET,
    };
  }

  G.register({
    id: "zambak-buketi",
    name: "Zambak Buketi",
    accent: "#ec5a96",
    bgGlow: "rgba(88, 28, 52, 0.16)",
    hasTag: true,
    camera: {
      yaw: -0.02,
      pitch: 0.14,
      dist: 9.4,
      targetX: 0.42,
      targetY: -0.36,
      mobileDist: 12.0,
      mobileTargetX: 0.52,
    },
    build,
    getButterflyStates(elapsed) {
      const glide = smoothstep(0.65, 2.75, elapsed);
      const invG = 1 - glide;
      const flapSpeed = glide < 0.99 ? 11.0 : 2.3;
      const flapAmp = glide < 0.99 ? 0.95 : 0.34;
      return [
        {
          offset: [-2.8 * invG * invG, 2.4 * invG + Math.sin(glide * Math.PI) * 0.42, 1.6 * invG],
          flapAngle: 0.24 + flapAmp * (0.5 + 0.5 * Math.sin(elapsed * flapSpeed)),
          yaw: 0,
        },
        { offset: [0, 0, 0], flapAngle: 0, yaw: 0 },
        { offset: [0, 0, 0], flapAngle: 0, yaw: 0 },
      ];
    },
    getTagSway(elapsed) {
      return Math.sin(elapsed * 1.1) * 0.028;
    },
  });
})();
