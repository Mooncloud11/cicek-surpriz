(() => {
  "use strict";

  const canvas = document.getElementById("bouquet-canvas");
  const hintPill = document.getElementById("hint-pill");
  const fallbackNote = document.getElementById("fallback-note");
  const btnZoomIn = document.getElementById("btn-zoom-in");
  const btnZoomOut = document.getElementById("btn-zoom-out");
  const btnReset = document.getElementById("btn-reset");

  // ---------- Seeded RNG ----------
  let seed = 20261225;
  function rand() {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  function randRange(a, b) {
    return a + (b - a) * rand();
  }

  // ---------- Math helpers ----------
  const GOLDEN = Math.PI * (3 - Math.sqrt(5));
  const TAU = Math.PI * 2;

  function clamp(x, a, b) {
    return x < a ? a : x > b ? b : x;
  }
  function lerp(a, b, t) {
    return a + (b - a) * t;
  }
  function smoothstep(e0, e1, x) {
    const t = clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  }
  function mix3(a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  }
  function add3(a, b) {
    return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  }
  function sub3(a, b) {
    return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  }
  function scale3(a, s) {
    return [a[0] * s, a[1] * s, a[2] * s];
  }
  function dot3(a, b) {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  }
  function cross3(a, b) {
    return [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0],
    ];
  }
  function len3(a) {
    return Math.hypot(a[0], a[1], a[2]);
  }
  function norm3(a) {
    const l = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  }
  function buildFrame(dir, upHint = [0, 1, 0]) {
    const yAxis = norm3(dir);
    let hint = upHint;
    if (Math.abs(dot3(yAxis, hint)) > 0.94) hint = [0, 0, 1];
    const xAxis = norm3(cross3(hint, yAxis));
    const zAxis = norm3(cross3(xAxis, yAxis));
    return { xAxis, yAxis, zAxis };
  }
  function toWorld(origin, frame, lx, ly, lz) {
    return [
      origin[0] + frame.xAxis[0] * lx + frame.yAxis[0] * ly + frame.zAxis[0] * lz,
      origin[1] + frame.xAxis[1] * lx + frame.yAxis[1] * ly + frame.zAxis[1] * lz,
      origin[2] + frame.xAxis[2] * lx + frame.yAxis[2] * ly + frame.zAxis[2] * lz,
    ];
  }
  function dirToWorld(frame, lx, ly, lz) {
    return norm3([
      frame.xAxis[0] * lx + frame.yAxis[0] * ly + frame.zAxis[0] * lz,
      frame.xAxis[1] * lx + frame.yAxis[1] * ly + frame.zAxis[1] * lz,
      frame.xAxis[2] * lx + frame.yAxis[2] * ly + frame.zAxis[2] * lz,
    ]);
  }

  // ---------- Glyph Atlas (8×5 = 40 cells, Turkish + Symbols) ----------
  const ATLAS_COLS = 8;
  const ATLAS_ROWS = 5;
  const CELL_W = 128;
  const CELL_H = 128;
  const ATLAS_CHARS = " rose&libmpahfntcduvwgkzqxjyüöğşıç:)♡·";
  const CHAR_MAP = new Map();
  for (let i = 0; i < ATLAS_CHARS.length; i++) {
    CHAR_MAP.set(ATLAS_CHARS[i], i);
  }
  function charIndex(ch) {
    const c = (ch || " ").toLocaleLowerCase("tr-TR");
    return CHAR_MAP.has(c) ? CHAR_MAP.get(c) : 0;
  }

  function createGlyphAtlas(gl) {
    const c = document.createElement("canvas");
    c.width = ATLAS_COLS * CELL_W;
    c.height = ATLAS_ROWS * CELL_H;
    const ctx = c.getContext("2d");
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = '700 78px "JetBrains Mono", Consolas, "Courier New", monospace';

    for (let i = 0; i < ATLAS_CHARS.length; i++) {
      const ch = ATLAS_CHARS[i];
      if (ch === " ") continue;
      const col = i % ATLAS_COLS;
      const row = Math.floor(i / ATLAS_COLS);
      const cx = col * CELL_W + CELL_W * 0.5;
      const cy = row * CELL_H + CELL_H * 0.56;
      ctx.fillText(ch, cx, cy);
    }

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    return tex;
  }

  // ---------- Point Cloud Builder ----------
  const posArr = [];
  const nrmArr = [];
  const colArr = [];
  const metaArr = []; // x: charIdx, y: size, z: order, w: group (0=static, 1=left wing, 2=right wing, 3=butterfly body)

  function pushPoint(p, n, rgb, ch, size, order, group = 0) {
    posArr.push(p[0], p[1], p[2]);
    nrmArr.push(n[0], n[1], n[2]);
    colArr.push(clamp(rgb[0] / 255, 0, 1), clamp(rgb[1] / 255, 0, 1), clamp(rgb[2] / 255, 0, 1));
    metaArr.push(charIndex(ch), size, clamp(order, 0, 1), group);
  }

  function addGridSheet(rows, cols, evalFn, word, sizeFn, orderFn, group = 0) {
    const grid = new Array(rows);
    for (let r = 0; r < rows; r++) {
      const v = rows === 1 ? 0 : r / (rows - 1);
      const row = new Array(cols);
      for (let c = 0; c < cols; c++) {
        const u = cols === 1 ? 0 : c / (cols - 1);
        row[c] = evalFn(u, v, c, r);
      }
      grid[r] = row;
    }

    const wLen = word.length;
    for (let r = 0; r < rows; r++) {
      const v = rows === 1 ? 0 : r / (rows - 1);
      for (let c = 0; c < cols; c++) {
        const cell = grid[r][c];
        if (!cell || cell.skip) continue;
        const u = cols === 1 ? 0 : c / (cols - 1);

        let nrm = cell.nrm;
        if (!nrm) {
          const pL = grid[r][Math.max(0, c - 1)];
          const pR = grid[r][Math.min(cols - 1, c + 1)];
          const pD = grid[Math.max(0, r - 1)][c];
          const pU = grid[Math.min(rows - 1, r + 1)][c];
          const du =
            pR && pR.pos && pL && pL.pos
              ? sub3(pR.pos, pL.pos)
              : pR && pR.pos
                ? sub3(pR.pos, cell.pos)
                : pL && pL.pos
                  ? sub3(cell.pos, pL.pos)
                  : [1, 0, 0];
          const dv =
            pU && pU.pos && pD && pD.pos
              ? sub3(pU.pos, pD.pos)
              : pU && pU.pos
                ? sub3(pU.pos, cell.pos)
                : pD && pD.pos
                  ? sub3(cell.pos, pD.pos)
                  : [0, 1, 0];
          nrm = norm3(cross3(dv, du));
        }
        const ch = word[(c + r * 3) % wLen];
        const sz = typeof sizeFn === "function" ? sizeFn(u, v, cell) : sizeFn;
        const ord = typeof orderFn === "function" ? orderFn(u, v, cell) : orderFn;
        pushPoint(cell.pos, nrm, cell.col, ch, sz, ord, group);
      }
    }
  }

  // ---------- Bouquet Anchor Constants ----------
  const DOME_CENTER = [0, 0.85, 0];
  const BOW_Y = -1.78;
  const BOW_KNOT_ANCHOR = [0.06, BOW_Y, 0.48];
  const TAG_EYELET = [1.68, -1.86, 0.88];
  const TAG_FRAME = (() => {
    // Tilted gently (-3° around Z, -6° around Y) so it hangs cleanly beside the bow
    const zRot = (-3 * Math.PI) / 180;
    const yRot = (-6 * Math.PI) / 180;
    const cz = Math.cos(zRot), sz = Math.sin(zRot);
    const cy = Math.cos(yRot), sy = Math.sin(yRot);
    // Rotate X, Y, Z basis vectors by Rz then Ry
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
  const BUTTERFLY_PERCH = [-0.74, 1.48, 0.96];
  const BUTTERFLY_FWD = norm3([0.16, 0.24, 0.96]);
  const BUTTERFLY_UP = norm3([-0.14, 0.96, -0.22]);
  const BUTTERFLY_FRAME = (() => {
    const zAxis = BUTTERFLY_FWD;
    const xAxis = norm3(cross3(BUTTERFLY_UP, zAxis));
    const yAxis = norm3(cross3(zAxis, xAxis));
    return { xAxis, yAxis, zAxis };
  })();

  // ---------- 1. Wrapping Paper ("paper ") ----------
  function buildWrappingPaper() {
    const PAPER_DARK = [108, 56, 74];
    const PAPER_MID = [174, 108, 132];
    const PAPER_LIGHT = [226, 168, 188];
    const PAPER_RIM = [255, 232, 240];

    // Main outer florist cone — lower scalloped front so lilies & roses shine heroically!
    addGridSheet(
      76,
      220,
      (u, s) => {
        const a = (u - 0.5) * TAU; // 0 = front (+Z)
        const frontFactor = Math.cos(a); // +1 front, -1 back
        const sideFactor = Math.abs(Math.sin(a));

        // Dip low in front (-0.06), rise smoothly along sides (+0.48), fan softly in back (+0.92)
        const topY =
          -0.06 +
          0.98 * Math.pow((1 - frontFactor) * 0.5, 1.25) +
          0.42 * Math.pow(sideFactor, 1.8) +
          0.06 * Math.cos(a * 4.0) +
          0.04 * Math.sin(a * 8.0);

        const y = lerp(BOW_Y, topY, s);

        // Clean wide conical flare so flowers sit comfortably inside without poking out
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

        // Subtle overlap crease in front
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

        return {
          pos: [rr * Math.sin(a), y, rr * Math.cos(a)],
          col,
        };
      },
      "paper ",
      (u, s) => lerp(0.06, 0.068, s),
      (u, s) => 0.06 + 0.3 * s + 0.03 * rand(),
      0
    );

    // Smooth back-and-side florist paper fan (behind flowers, framing silhouette like reel)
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
          return {
            pos: [r * Math.sin(a), y, r * Math.cos(a)],
            col,
          };
        },
        "paper ",
        0.066,
        (u, s) => 0.12 + 0.26 * s,
        0
      );
    }

    // Lower crinkled skirt below the ribbon tie
    addGridSheet(
      32,
      104,
      (u, s) => {
        const a = u * TAU;
        const y = lerp(BOW_Y, -2.74, s);
        const ripple =
          0.072 * Math.sin(a * 6.0 + s * 1.1) +
          0.042 * Math.cos(a * 11.0 - s * 1.6);
        const r = lerp(0.35, 0.66, Math.pow(s, 0.78)) + ripple * s;
        const tone = 0.56 + 0.24 * Math.sin(a * 6.0) * 0.5 - 0.32 * smoothstep(0.72, 1.0, s);
        let col = mix3([96, 48, 66], [220, 158, 180], clamp(tone, 0, 1));
        col = mix3(col, [246, 204, 218], 0.45 * smoothstep(0.88, 1.0, s) * (0.5 + 0.5 * Math.sin(a * 6.0)));
        return {
          pos: [r * Math.sin(a), y, r * Math.cos(a)],
          col,
        };
      },
      "paper ",
      0.062,
      (u, s) => 0.02 + 0.2 * s,
      0
    );
  }

  // ---------- 2. White Satin Ribbon Bow ("ribbon ") ----------
  function buildRibbonBow() {
    const RIB_DARK = [182, 162, 172];
    const RIB_MID = [234, 224, 230];
    const RIB_LIGHT = [255, 251, 253];

    // Waist wrap collar
    addGridSheet(
      12,
      78,
      (u, v) => {
        const a = u * TAU;
        const vv = v * 2 - 1;
        const y = BOW_Y + vv * 0.145;
        const r = 0.382 + 0.022 * Math.cos(vv * Math.PI * 0.5) + 0.015 * Math.cos(a * 2.0);
        const sheen = 0.55 + 0.35 * Math.cos(vv * Math.PI * 0.5) + 0.1 * Math.cos(a - 0.5);
        const col = mix3(RIB_DARK, RIB_LIGHT, clamp(sheen, 0, 1));
        return {
          pos: [r * Math.sin(a), y, r * Math.cos(a)],
          col,
        };
      },
      "ribbon ",
      0.072,
      0.16,
      0
    );

    // Central front knot pillow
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
        const col = mix3(RIB_MID, RIB_LIGHT, clamp(0.35 + 0.65 * bulge, 0, 1));
        return {
          pos: [x, y, z],
          col,
        };
      },
      "ribbon ",
      0.072,
      0.2,
      0
    );

    // Left and right plump 3D bow loops
    for (const side of [-1, 1]) {
      addGridSheet(
        22,
        42,
        (u, v) => {
          const t = u * TAU; // around loop
          const w = v * 2 - 1; // width of ribbon band
          const lobe = Math.pow(Math.sin(t * 0.5), 0.72);
          const x = side * (0.1 + 0.68 * Math.sin(t * 0.5) * (0.78 + 0.22 * Math.cos(w * 0.8)));
          const y = BOW_Y + 0.06 + 0.24 * Math.sin(t) * lobe + 0.05 * w * (1 - Math.cos(t * 0.5));
          const z = 0.42 + 0.2 * Math.sin(t * 0.5) - 0.14 * Math.pow(Math.cos(t), 2) + 0.11 * w;

          // Keep a slight ribbon pinch near the knot
          const pinch = smoothstep(0.0, 0.26, Math.sin(t * 0.5));
          const bandY = y + w * 0.13 * pinch;
          const sheen = 0.38 + 0.48 * (0.5 + 0.5 * Math.sin(t + 0.4)) + 0.18 * (1 - w * w);
          const col = mix3(RIB_DARK, RIB_LIGHT, clamp(sheen, 0, 1));
          return {
            pos: [x, bandY, z],
            col,
          };
        },
        "ribbon ",
        0.074,
        (u) => 0.2 + 0.12 * Math.sin(u * Math.PI),
        0
      );

      // Draped hanging tails
      addGridSheet(
        28,
        14,
        (u, s) => {
          const w = u * 2 - 1;
          const width = lerp(0.08, 0.16, s);
          const x = side * (0.12 + 0.36 * s + 0.07 * Math.sin(s * 3.8)) + w * width;
          const y = BOW_Y - 0.08 - 0.72 * s;
          const z = 0.44 + 0.12 * Math.sin(s * 2.4) + 0.04 * s + 0.025 * Math.cos(w * 2.0);
          // V-notch tail tip
          if (s > 0.88 && Math.abs(w) < (s - 0.88) / 0.12 * 0.85) {
            return { skip: true };
          }
          const sheen = 0.45 + 0.45 * (1 - s * 0.4) - 0.14 * Math.abs(w);
          return {
            pos: [x, y, z],
            col: mix3(RIB_DARK, RIB_LIGHT, clamp(sheen, 0, 1)),
          };
        },
        "ribbon ",
        0.07,
        (u, s) => 0.22 + 0.14 * s,
        0
      );
    }
  }

  // ---------- 3. Stargazer Lilies ("lily & bloom ") ----------
  function buildStargazerLily(origin, dir, scale = 1.0, rotOffset = 0, orderBase = 0.38) {
    const frame = buildFrame(dir);
    const THROAT = [196, 212, 118];
    const DEEP_MAG = [178, 22, 86];
    const BRIGHT_PINK = [238, 86, 148];
    const WHITE_EDGE = [255, 244, 248];
    const SPECKLE = [110, 12, 48];

    // 6 graceful recurved lance petals (3 inner + 3 outer)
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
          const uu = u * 2 - 1; // -1..1 across petal width
          const widthEnv = Math.sin(Math.pow(s, 0.72) * Math.PI) * (1.0 - 0.18 * s * s);
          const halfW = pWid * widthEnv;
          const ruffle = 0.032 * scale * Math.pow(Math.abs(uu), 2.1) * Math.sin(s * 11.0 + k * 1.7);

          // Graceful arch outward then recurved tip
          const rad = (0.04 + pLen * (0.94 * s + 0.08 * Math.sin(s * 2.2))) * scale / scale;
          const height =
            (0.46 * Math.sin(s * 1.92) - 0.36 * Math.pow(smoothstep(0.55, 1.0, s), 1.55) + liftBias * s) *
              scale +
            ruffle;

          const cup = -0.065 * scale * (1.0 - Math.pow(Math.abs(uu), 1.6)) * Math.sin(s * Math.PI);
          const ca = Math.cos(baseAngle);
          const sa = Math.sin(baseAngle);
          const lx = rad * ca - (uu * halfW) * sa;
          const lz = rad * sa + (uu * halfW) * ca;
          const ly = height + cup;

          const pos = toWorld(origin, frame, lx, ly, lz);

          // Authentic Stargazer petal shading
          const edgeMask = smoothstep(0.56, 0.94, Math.abs(uu));
          const tipMask = smoothstep(0.76, 0.98, s);
          const throatMask = 1.0 - smoothstep(0.0, 0.24, s);
          const midrib = Math.exp(-Math.pow(uu / 0.12, 2)) * (1.0 - 0.55 * s);

          let col = mix3(DEEP_MAG, BRIGHT_PINK, smoothstep(0.08, 0.72, s));
          col = mix3(col, WHITE_EDGE, Math.max(edgeMask * 0.92, tipMask * 0.86));
          col = mix3(col, THROAT, throatMask * 0.85);
          col = mix3(col, [160, 16, 72], midrib * 0.45);

          // Dark crimson freckles inside lower half of petal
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

    // 6 slender curved stamens + rusty orange-amber pollen anthers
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
        const col = mix3([186, 214, 146], [250, 224, 198], s);
        pushPoint(p, n, col, "lily & bloom "[i % 13], 0.042, orderBase + 0.24, 0);
      }
      // Pollen anther capsule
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

    // Pale green central pistil stigma
    for (let i = 0; i < 8; i++) {
      const s = i / 7;
      const p = toWorld(origin, frame, 0, (0.1 + 0.58 * s) * scale, 0);
      const col = mix3([166, 206, 118], [242, 248, 224], s);
      pushPoint(p, frame.yAxis, col, "lily"[i % 4], 0.046, orderBase + 0.24, 0);
    }
  }

  // ---------- 4. Dusty Pink & Cream-Blush Roses ("rose ") ----------
  function buildRose(origin, dir, scale = 1.0, palette, orderBase = 0.44) {
    const frame = buildFrame(dir);
    const numPetals = 20;

    for (let k = 0; k < numPetals; k++) {
      const q = (k + 0.5) / numPetals; // 0 = tight center, 1 = outer skirt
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

          const lx = rad * Math.cos(a);
          const lz = rad * Math.sin(a);
          const pos = toWorld(origin, frame, lx, h, lz);

          // Outward-biased normal for soft velvety shading
          const n = dirToWorld(frame, Math.cos(a) * (0.55 + 0.35 * q), 0.72 - 0.28 * q, Math.sin(a) * (0.55 + 0.35 * q));

          const tone = clamp(0.18 * (1 - q) + 0.58 * q + 0.28 * ss, 0, 1);
          let col = mix3(palette.inner, palette.mid, smoothstep(0.0, 0.58, tone));
          col = mix3(col, palette.outer, smoothstep(0.5, 1.0, tone));
          // Slight crisp blush lip at outer rim
          col = mix3(col, palette.rim, 0.42 * smoothstep(0.84, 1.0, ss));

          const word = "rose ";
          const ch = word[(c + r * 2 + k) % word.length];
          pushPoint(pos, n, col, ch, lerp(0.052, 0.064, q), orderBase + 0.14 * q, 0);
        }
      }
    }
  }

  // ---------- 5. Dark Emerald Foliage ("leaf ") ----------
  function buildLeaf(origin, dir, length = 1.15, width = 0.32, orderBase = 0.28) {
    const frame = buildFrame(dir);
    addGridSheet(
      14,
      9,
      (u, s) => {
        const uu = u * 2 - 1;
        const env = Math.sin(Math.pow(s, 0.78) * Math.PI);
        const lx = uu * width * env;
        const ly = length * s - 0.18 * s * s;
        const lz = -0.14 * Math.pow(s, 1.6) + 0.04 * Math.abs(uu) * env;
        const pos = toWorld(origin, frame, lx, ly, lz);

        const vein = Math.exp(-Math.pow(uu / 0.16, 2));
        const baseShade = lerp(0.12, 0.88, s);
        let col = mix3([18, 52, 30], [64, 128, 76], baseShade);
        col = mix3(col, [104, 166, 108], vein * 0.42);
        return { pos, col };
      },
      "leaf ",
      0.082,
      (u, s) => orderBase + 0.12 * s,
      0
    );
  }

  // ---------- 6. Blue Morpho Butterfly ("morpho & fly ") ----------
  function buildBlueMorphoButterfly() {
    const WING_WORD = "morpho & fly ";
    const DARK_EDGE = [12, 18, 36];
    const DEEP_BLUE = [22, 92, 218];
    const CYAN_BLUE = [56, 198, 255];
    const IRID_HIGH = [176, 240, 255];
    const WHITE_DOT = [242, 248, 255];
    const SCALE = 0.92;

    for (const side of [-1, 1]) {
      const group = side < 0 ? 1 : 2; // 1=left wing, 2=right wing

      // Forewing
      addGridSheet(
        24,
        30,
        (u, v) => {
          const r = u; // 0 = thorax, 1 = wingtip
          const ang = lerp(-0.18, 1.08, v); // angled upward and out
          const edgeShape =
            0.78 +
            0.34 * Math.pow(Math.sin(clamp((v + 0.08) * 1.15, 0, 1) * Math.PI * 0.72), 0.75) +
            0.1 * Math.pow(v, 2.0);
          const span = 0.86 * edgeShape * SCALE;
          const scallop = 1.0 - 0.04 * Math.sin(v * 20.0) * smoothstep(0.75, 1.0, r);

          const lx = side * (0.04 * SCALE + r * span * Math.cos(ang * 0.68) * scallop);
          const ly = r * span * Math.sin(ang * 0.92) * 0.78 + 0.06 * SCALE;
          const lz = 0.03 * SCALE * Math.sin(r * Math.PI) * (1 - 0.4 * v);

          const pos = toWorld(BUTTERFLY_PERCH, BUTTERFLY_FRAME, lx, ly, lz);
          const n = BUTTERFLY_FRAME.zAxis;

          const border = smoothstep(0.74, 0.9, r);
          const tipDark = smoothstep(0.68, 0.92, r) * smoothstep(0.55, 0.9, v);
          const edgeMask = Math.max(border, tipDark);

          const sheen = clamp(
            0.22 + 0.62 * Math.sin(r * Math.PI * 0.9) + 0.24 * (1 - v) + 0.1 * Math.sin(r * 16.0 - v * 9.0),
            0,
            1
          );
          let col = mix3(DEEP_BLUE, CYAN_BLUE, sheen);
          col = mix3(col, IRID_HIGH, 0.48 * Math.exp(-Math.pow((r - 0.42) / 0.2, 2)) * (0.4 + 0.6 * (1 - v)));
          // Subtle dark radiating veins
          const vein = Math.pow(Math.abs(Math.sin(v * 18.0)), 14.0) * smoothstep(0.18, 0.7, r);
          col = mix3(col, [14, 34, 86], vein * 0.45);
          // Dark border
          col = mix3(col, DARK_EDGE, edgeMask);
          // Crisp tiny white marginal spots
          if (r > 0.84 && r < 0.95) {
            const dotWave = Math.sin(v * 28.0);
            if (dotWave > 0.72) col = WHITE_DOT;
          }

          return { pos, nrm: n, col };
        },
        WING_WORD,
        0.048,
        (u) => 0.74 + 0.18 * u,
        group
      );

      // Hindwing
      addGridSheet(
        20,
        24,
        (u, v) => {
          const r = u;
          const ang = lerp(-1.12, -0.04, v);
          const shape = 0.62 + 0.22 * Math.sin(v * Math.PI);
          const span = 0.64 * shape * SCALE;
          const scallop = 1.0 - 0.045 * Math.sin(v * 16.0) * smoothstep(0.72, 1.0, r);

          const lx = side * (0.03 * SCALE + r * span * Math.cos(ang * 0.72) * scallop);
          const ly = r * span * Math.sin(ang * 0.92) * 0.86 - 0.02 * SCALE;
          const lz = -0.015 * SCALE + 0.02 * SCALE * Math.sin(r * Math.PI);

          const pos = toWorld(BUTTERFLY_PERCH, BUTTERFLY_FRAME, lx, ly, lz);
          const n = BUTTERFLY_FRAME.zAxis;

          const border = smoothstep(0.75, 0.91, r);
          const sheen = clamp(0.18 + 0.65 * Math.sin(r * Math.PI * 0.85) + 0.18 * v, 0, 1);
          let col = mix3(DEEP_BLUE, CYAN_BLUE, sheen);
          col = mix3(col, IRID_HIGH, 0.36 * Math.exp(-Math.pow((r - 0.45) / 0.22, 2)));
          col = mix3(col, DARK_EDGE, border);
          if (r > 0.83 && r < 0.94 && Math.sin(v * 22.0) > 0.74) {
            col = WHITE_DOT;
          }
          return { pos, nrm: n, col };
        },
        WING_WORD,
        0.047,
        (u) => 0.76 + 0.16 * u,
        group
      );
    }

    // Slender dark body (group = 3)
    for (let i = 0; i < 24; i++) {
      const s = i / 23;
      const ly = lerp(-0.34, 0.26, s) * SCALE;
      const rad = 0.042 * SCALE * (0.55 + 0.45 * Math.sin(s * Math.PI));
      const p = toWorld(BUTTERFLY_PERCH, BUTTERFLY_FRAME, 0, ly, 0.02 * SCALE);
      pushPoint(p, BUTTERFLY_FRAME.zAxis, [24, 34, 58], "morpho"[i % 6], rad * 1.9, 0.74, 3);
    }

    // Delicate curved antennae (group = 3)
    for (const side of [-1, 1]) {
      for (let i = 0; i < 12; i++) {
        const s = i / 11;
        const lx = side * (0.025 + 0.18 * Math.pow(s, 1.35)) * SCALE;
        const ly = (0.26 + 0.32 * s - 0.03 * s * s) * SCALE;
        const lz = (0.04 + 0.08 * s) * SCALE;
        const p = toWorld(BUTTERFLY_PERCH, BUTTERFLY_FRAME, lx, ly, lz);
        pushPoint(p, BUTTERFLY_FRAME.zAxis, [120, 178, 224], "fly"[i % 3], 0.034, 0.82, 3);
      }
    }
  }

  // ---------- 7. 3D Micro-ASCII Hang-Tag & Twine ----------
  function buildAsciiGiftTag() {
    // 3D Curved ASCII Twine (bow knot -> arching gracefully above/into eyelet in open black space)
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
      // Chamfer top corners for classic florist hang-tag silhouette
      if (ly > hh - chamfer && Math.abs(lx) > hw - chamfer) {
        return Math.abs(lx) - (hw - chamfer) + (ly - (hh - chamfer)) <= chamfer;
      }
      return true;
    }

    // Dark smoky charcoal-plum ASCII backing plate (grp = 4) — occludes bouquet skirt cleanly
    const rows = 26;
    const cols = 46;
    const BG_WORD = "love · ";
    for (let r = 0; r < rows; r++) {
      const ly = lerp(-hh + 0.025, hh - 0.025, r / (rows - 1));
      for (let c = 0; c < cols; c++) {
        const lx = lerp(-hw + 0.025, hw - 0.025, c / (cols - 1));
        if (!insideTag(lx, ly)) continue;
        // Punched eyelet hole at (0, +0.46)
        if (Math.hypot(lx, ly - 0.46) < 0.058) continue;
        const pos = toWorld(TAG_CENTER, TAG_FRAME, lx, ly, 0);
        const ch = BG_WORD[(c + r * 3) % BG_WORD.length];
        pushPoint(pos, TAG_FRAME.zAxis, [26, 12, 20], ch, 0.1, 0.62, 4);
      }
    }

    // Glowing dusty-rose & blush-ivory ASCII perimeter outline (front + back faces)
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
      const grad = 0.5 + 0.5 * Math.sin(i * 0.25);
      const col = mix3([232, 154, 184], [255, 228, 240], grad);
      const ch = BORDER_WORD[i % BORDER_WORD.length];
      pushPoint(toWorld(TAG_CENTER, TAG_FRAME, lx, ly, 0.022), TAG_FRAME.zAxis, col, ch, 0.064, 0.64, 4);
      pushPoint(toWorld(TAG_CENTER, TAG_FRAME, lx, ly, -0.022), scale3(TAG_FRAME.zAxis, -1), col, ch, 0.064, 0.64, 4);
    }

    // Subtle glowing inner hairline corner dots
    const innerOff = 0.085;
    const cornerDots = [
      [-hw + innerOff, -hh + innerOff],
      [hw - innerOff, -hh + innerOff],
      [-hw + innerOff, hh - innerOff - 0.06],
      [hw - innerOff, hh - innerOff - 0.06],
    ];
    for (const [cx, cy] of cornerDots) {
      pushPoint(toWorld(TAG_CENTER, TAG_FRAME, cx, cy, 0.026), TAG_FRAME.zAxis, [246, 198, 218], "·", 0.052, 0.66, 4);
    }

    // Glowing champagne-gold eyelet hole ring around (0, +0.46)
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * TAU;
      const lx = Math.cos(a) * 0.066;
      const ly = 0.46 + Math.sin(a) * 0.066;
      const col = mix3([216, 178, 120], [254, 232, 182], 0.5 + 0.5 * Math.sin(a * 2));
      pushPoint(toWorld(TAG_CENTER, TAG_FRAME, lx, ly, 0.028), TAG_FRAME.zAxis, col, "o", 0.044, 0.66, 4);
      pushPoint(toWorld(TAG_CENTER, TAG_FRAME, lx, ly, -0.028), scale3(TAG_FRAME.zAxis, -1), col, "o", 0.044, 0.66, 4);
    }

    // Tiny glowing pink heart centered above message (front)
    pushPoint(toWorld(TAG_CENTER, TAG_FRAME, 0, 0.32, 0.036), TAG_FRAME.zAxis, [252, 114, 172], "♡", 0.115, 0.72, 4);

    // Back face decoration so rotating 180° looks finished
    pushPoint(toWorld(TAG_CENTER, TAG_FRAME, 0, 0.08, -0.036), scale3(TAG_FRAME.zAxis, -1), [244, 128, 178], "♡", 0.16, 0.72, 4);
    const backWord = "seni seviyorum";
    for (let i = 0; i < backWord.length; i++) {
      const ch = backWord[i];
      if (ch === " ") continue;
      const lx = (i - (backWord.length - 1) * 0.5) * -0.074; // mirrored along -X so reads left-to-right from back!
      pushPoint(toWorld(TAG_CENTER, TAG_FRAME, lx, -0.14, -0.036), scale3(TAG_FRAME.zAxis, -1), [244, 198, 218], ch, 0.092, 0.74, 5);
    }

    // 4-line crisp glowing ASCII message (grp = 5) — exact Turkish text!
    const lines = [
      { text: "seni seviyorum güzelim :)", y: 0.15, col: [255, 222, 236] },
      { text: "senden güzel olmasalar da", y: -0.02, col: [255, 248, 250] },
      { text: "böyle bir buket vermek", y: -0.19, col: [255, 248, 250] },
      { text: "istedim sana", y: -0.36, col: [255, 214, 232] },
    ];
    const pitchX = 0.072;
    for (const line of lines) {
      const len = line.text.length;
      for (let i = 0; i < len; i++) {
        const ch = line.text[i];
        if (ch === " ") continue;
        const lx = (i - (len - 1) * 0.5) * pitchX;
        const pos = toWorld(TAG_CENTER, TAG_FRAME, lx, line.y, 0.042);
        pushPoint(pos, TAG_FRAME.zAxis, line.col, ch, 0.114, 0.74 + i * 0.004, 5);
      }
    }
  }

  // ---------- Assemble Full Bouquet ----------
  function buildBouquet() {
    buildWrappingPaper();
    buildRibbonBow();

    // 6 lush, prominent Stargazer lilies matching reel composition + full 360° coverage
    const lilySpecs = [
      { pos: [0.02, 0.58, 1.38], dir: [0.02, 0.34, 0.94], scale: 1.08, rot: 0.22 }, // hero front-center
      { pos: [-1.1, 0.72, 0.92], dir: [-0.62, 0.42, 0.66], scale: 0.96, rot: 0.88 }, // front-left
      { pos: [1.04, 0.96, 0.78], dir: [0.56, 0.52, 0.64], scale: 0.96, rot: 0.52 }, // upper-right
      { pos: [1.04, 0.66, -0.44], dir: [0.76, 0.48, -0.44], scale: 0.88, rot: 1.25 }, // side-right-back
      { pos: [-0.46, 1.32, -0.74], dir: [-0.36, 0.68, -0.64], scale: 0.92, rot: 0.14 }, // back-upper-left
      { pos: [0.46, 0.78, -1.08], dir: [0.34, 0.48, -0.81], scale: 0.88, rot: 0.72 }, // back-center
    ];
    lilySpecs.forEach((l, i) => buildStargazerLily(l.pos, l.dir, l.scale, l.rot, 0.36 + i * 0.03));

    // Rose palettes (dusty pink, blush cream, velvet rose)
    const palettes = [
      { inner: [132, 38, 68], mid: [208, 102, 134], outer: [244, 184, 200], rim: [255, 232, 240] },
      { inner: [158, 82, 98], mid: [222, 154, 168], outer: [248, 218, 220], rim: [255, 244, 242] },
      { inner: [148, 34, 74], mid: [198, 78, 118], outer: [234, 152, 182], rim: [254, 214, 228] },
    ];

    // Raised & tucked cleanly inside the wrapping cone rim so zero petals poke through
    const roseSpecs = [
      // Front ring & tucked between lilies
      { pos: [-0.54, 0.64, 1.06], dir: [-0.42, 0.44, 0.79], scale: 0.86, pal: 1 },
      { pos: [0.64, 0.62, 1.04], dir: [0.48, 0.44, 0.76], scale: 0.86, pal: 0 },
      { pos: [-0.04, 1.24, 0.86], dir: [-0.05, 0.74, 0.67], scale: 0.96, pal: 1 },
      { pos: [0.5, 1.32, 0.42], dir: [0.38, 0.82, 0.42], scale: 0.92, pal: 0 },
      { pos: [-0.72, 1.22, 0.22], dir: [-0.6, 0.76, 0.24], scale: 0.9, pal: 2 },
      // Crown top
      { pos: [0.02, 1.56, -0.06], dir: [0.02, 0.98, -0.06], scale: 1.02, pal: 0 },
      // Sides & upper rim (safely above wrapping paper flare)
      { pos: [1.14, 0.78, 0.22], dir: [0.84, 0.52, 0.18], scale: 0.84, pal: 2 },
      { pos: [-1.14, 0.8, 0.12], dir: [-0.84, 0.52, 0.12], scale: 0.84, pal: 0 },
      { pos: [0.74, 1.18, -0.44], dir: [0.6, 0.72, -0.35], scale: 0.9, pal: 1 },
      { pos: [-0.88, 1.06, -0.52], dir: [-0.7, 0.64, -0.32], scale: 0.88, pal: 1 },
      // Back fill
      { pos: [-0.14, 0.86, -1.08], dir: [-0.12, 0.54, -0.83], scale: 0.9, pal: 0 },
      { pos: [0.84, 0.74, -0.84], dir: [0.66, 0.46, -0.59], scale: 0.82, pal: 1 },
      { pos: [-0.94, 0.72, -0.76], dir: [-0.74, 0.44, -0.51], scale: 0.84, pal: 2 },
      { pos: [0.22, 1.32, -0.76], dir: [0.18, 0.78, -0.6], scale: 0.92, pal: 2 },
      { pos: [-0.04, 0.16, 1.18], dir: [-0.04, 0.24, 0.97], scale: 0.76, pal: 2 },
    ];
    roseSpecs.forEach((r, i) => buildRose(r.pos, r.dir, r.scale, palettes[r.pal], 0.42 + i * 0.018));

    // Dark emerald leaves tucked cleanly along the upper rim & between blooms
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * TAU + randRange(-0.1, 0.1);
      const isLower = i % 2 === 0;
      const rad = isLower ? 1.18 : 0.98;
      const y = isLower ? randRange(0.42, 0.66) : randRange(0.76, 1.08);
      const origin = [rad * Math.sin(a), y, rad * Math.cos(a)];
      const dir = norm3([Math.sin(a) * 0.64, isLower ? 0.68 : 0.82, Math.cos(a) * 0.64]);
      buildLeaf(origin, dir, randRange(0.68, 0.92), randRange(0.2, 0.28), 0.24 + (i / 22) * 0.16);
    }

    // Blue Morpho butterfly perched at upper-left
    buildBlueMorphoButterfly();

    // 3D micro-ASCII hanging gift tag matching bouquet style
    buildAsciiGiftTag();
  }

  buildBouquet();

  // Compute subtle dome AO/depth shading factor folded softly into base colors
  const pointCount = posArr.length / 3;
  for (let i = 0; i < pointCount; i++) {
    const px = posArr[i * 3];
    const py = posArr[i * 3 + 1];
    const pz = posArr[i * 3 + 2];
    const grp = metaArr[i * 4 + 3];
    if (grp > 0) continue; // keep butterfly vivid
    const dx = px - DOME_CENTER[0];
    const dy = py - DOME_CENTER[1];
    const dz = pz - DOME_CENTER[2];
    const d = Math.hypot(dx, dy, dz);
    if (py > 0.0 && d < 1.35) {
      const ao = lerp(0.72, 1.0, smoothstep(0.35, 1.35, d));
      colArr[i * 3] *= ao;
      colArr[i * 3 + 1] *= ao;
      colArr[i * 3 + 2] *= ao;
    }
  }

  // ---------- WebGL Setup (WebGL2 primary, WebGL1 + ANGLE_instanced_arrays fallback) ----------
  const isGL2 = !!canvas.getContext("webgl2", { alpha: false, antialias: true, powerPreference: "high-performance" });
  const gl = isGL2
    ? canvas.getContext("webgl2", { alpha: false, antialias: true, powerPreference: "high-performance" })
    : canvas.getContext("webgl", { alpha: false, antialias: true, powerPreference: "high-performance" }) ||
      canvas.getContext("experimental-webgl");

  if (!gl) {
    fallbackNote.hidden = false;
    return;
  }

  const instExt = isGL2 ? null : gl.getExtension("ANGLE_instanced_arrays");
  if (!isGL2 && !instExt) {
    fallbackNote.hidden = false;
    return;
  }

  function compileShader(type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.error("Shader compile error:", gl.getShaderInfoLog(sh));
      return null;
    }
    return sh;
  }

  const vsSource = `
    attribute vec2 aCorner;
    attribute vec3 aPos;
    attribute vec3 aNrm;
    attribute vec3 aCol;
    attribute vec4 aMeta; // x=charIdx, y=size, z=order, w=group

    uniform mat4 uView;
    uniform mat4 uProj;
    uniform float uTime;
    uniform float uReveal;
    uniform float uCamDist;
    uniform vec3 uBfOrigin;
    uniform vec3 uBfX;
    uniform vec3 uBfY;
    uniform vec3 uBfZ;
    uniform float uFlapAngle;
    uniform vec3 uBfOffset;
    uniform vec3 uTagOrigin;
    uniform float uTagSway;

    varying vec2 vUv;
    varying vec2 vLocal;
    varying vec3 vColor;
    varying float vAlpha;
    varying float vCamDist;
    varying float vGroup;

    void main() {
      float charIdx = aMeta.x;
      float size = aMeta.y;
      float order = aMeta.z;
      float grp = aMeta.w;
      vGroup = grp;

      // Bloom reveal
      float revealT = smoothstep(order * 0.72, order * 0.72 + 0.28, uReveal);

      vec3 worldPos = aPos;
      vec3 worldNrm = normalize(aNrm);

      // Animated butterfly wing flapping & entrance glide
      if (grp > 0.5 && grp < 3.5) {
        vec3 rel = worldPos - uBfOrigin;
        float lx = dot(rel, uBfX);
        float ly = dot(rel, uBfY);
        float lz = dot(rel, uBfZ);

        if (grp < 2.5) {
          float side = grp < 1.5 ? -1.0 : 1.0;
          float hingeX = side * 0.032;
          float dx = lx - hingeX;
          float ang = side * uFlapAngle;
          float ca = cos(ang);
          float sa = sin(ang);
          float rx = dx * ca - lz * sa;
          float rz = dx * sa + lz * ca;
          lx = hingeX + rx;
          lz = rz;

          vec3 nl = vec3(dot(worldNrm, uBfX), dot(worldNrm, uBfY), dot(worldNrm, uBfZ));
          float nrx = nl.x * ca - nl.z * sa;
          float nrz = nl.x * sa + nl.z * ca;
          worldNrm = normalize(uBfX * nrx + uBfY * nl.y + uBfZ * nrz);
        }

        worldPos = uBfOrigin + uBfX * lx + uBfY * ly + uBfZ * lz + uBfOffset;
      } else if (grp >= 3.5) {
        // Gentle pendulum sway around the hanging tag eyelet
        vec3 rel = worldPos - uTagOrigin;
        float cs = cos(uTagSway);
        float ss = sin(uTagSway);
        worldPos = uTagOrigin + vec3(rel.x * cs - rel.y * ss, rel.x * ss + rel.y * cs, rel.z);
      }

      // Gentle alive sway on flowers
      if (grp < 3.5) {
        float sway = 0.018 * smoothstep(-1.5, 1.5, worldPos.y);
        worldPos.x += sin(uTime * 0.9 + worldPos.y * 1.4) * sway;
        worldPos.z += cos(uTime * 0.75 + worldPos.x * 1.1) * sway * 0.7;
      }

      // 3D velvety lighting (keep hanging tag & message crisp & unshadowed)
      float light = 1.0;
      if (grp < 3.5) {
        vec3 keyDir = normalize(vec3(0.45, 0.75, 0.78));
        vec3 fillDir = normalize(vec3(-0.7, 0.25, 0.45));
        vec3 rimDir = normalize(vec3(-0.2, 0.65, -0.85));

        float ndl = max(dot(worldNrm, keyDir), 0.0);
        float ndlBack = max(dot(-worldNrm, keyDir), 0.0) * 0.45;
        float fill = max(dot(worldNrm, fillDir), 0.0) * 0.34;
        float rim = max(dot(worldNrm, rimDir), 0.0) * 0.32;
        light = 0.48 + 0.62 * max(ndl, ndlBack) + fill + rim;
        if (grp > 0.5) {
          light = 0.86 + 0.34 * sin(uFlapAngle * 1.5 + worldPos.x * 2.0);
        }
      }

      vColor = grp < 3.5 ? min(aCol * light, vec3(1.18)) : aCol;
      vAlpha = revealT;
      vCamDist = uCamDist;

      // Scale smoothly so letters look silky-dense afar and razor-sharp up close
      float zoomScale = mix(0.82, 1.08, smoothstep(4.0, 10.5, uCamDist));
      float halfSize = grp > 4.5
        ? size * 0.52 * revealT
        : grp > 3.5
          ? size * 0.5 * revealT
          : size * 0.5 * revealT * zoomScale;

      vec4 viewPos = uView * vec4(worldPos, 1.0);
      viewPos.xy += aCorner * halfSize;
      gl_Position = uProj * viewPos;

      vLocal = aCorner;
      float col = mod(charIdx, ${ATLAS_COLS}.0);
      float row = floor(charIdx / ${ATLAS_COLS}.0);
      vec2 cellUv = aCorner * 0.5 + 0.5;
      cellUv.y = 1.0 - cellUv.y;
      cellUv = mix(vec2(0.06), vec2(0.94), cellUv);
      vUv = vec2((col + cellUv.x) / ${ATLAS_COLS}.0, (row + cellUv.y) / ${ATLAS_ROWS}.0);
    }
  `;

  const fsSource = `
    precision mediump float;

    uniform sampler2D uAtlas;

    varying vec2 vUv;
    varying vec2 vLocal;
    varying vec3 vColor;
    varying float vAlpha;
    varying float vCamDist;
    varying float vGroup;

    void main() {
      if (vAlpha < 0.05) discard;

      float glyph = texture2D(uAtlas, vUv).a;

      // Crisp glowing Turkish ASCII message text — zero backing disc
      if (vGroup > 4.5) {
        float letter = smoothstep(0.1, 0.46, glyph);
        if (letter * vAlpha < 0.12) discard;
        gl_FragColor = vec4(vColor * 1.18, 1.0);
        return;
      }

      // 3D tag dark smoky occluding backing plate vs glowing border/eyelet/heart
      if (vGroup > 3.5) {
        if (dot(vColor, vec3(1.0)) < 0.42) {
          if (vAlpha < 0.2) discard;
          float grain = smoothstep(0.2, 0.65, glyph) * 0.48;
          gl_FragColor = vec4(vColor * (0.72 + grain * 1.45), 1.0);
          return;
        }
        float letter = smoothstep(0.14, 0.56, glyph);
        if (letter * vAlpha < 0.14) discard;
        gl_FragColor = vec4(vColor * 1.12, 1.0);
        return;
      }

      float r = length(vLocal);

      // Very subtle soft backing tint ONLY when zoomed far out so silhouette stays silky,
      // never bubbly round dots; fades completely to 0 when zoomed in!
      float backStrength = smoothstep(6.2, 10.2, vCamDist);
      float disc = (1.0 - smoothstep(0.22, 0.72, r)) * backStrength;

      // Crisp bright letter contrast
      float letter = smoothstep(0.14, 0.56, glyph);
      float coverage = max(letter, disc * 0.42) * vAlpha;
      if (coverage < 0.14) discard;

      vec3 col = mix(vColor * 0.48, vColor * 1.18, letter);
      gl_FragColor = vec4(col, 1.0);
    }
  `;

  const vs = compileShader(gl.VERTEX_SHADER, vsSource);
  const fs = compileShader(gl.FRAGMENT_SHADER, fsSource);
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    console.error("Program link error:", gl.getProgramInfoLog(prog));
    fallbackNote.hidden = false;
    return;
  }
  gl.useProgram(prog);

  const atlasTex = createGlyphAtlas(gl);

  // Quad corners (triangle strip: 4 verts)
  const quadBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

  const aCorner = gl.getAttribLocation(prog, "aCorner");
  gl.enableVertexAttribArray(aCorner);
  gl.vertexAttribPointer(aCorner, 2, gl.FLOAT, false, 0, 0);

  function bindInstancedAttr(name, data, size) {
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, name);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
    if (isGL2) {
      gl.vertexAttribDivisor(loc, 1);
    } else {
      instExt.vertexAttribDivisorANGLE(loc, 1);
    }
  }

  bindInstancedAttr("aPos", posArr, 3);
  bindInstancedAttr("aNrm", nrmArr, 3);
  bindInstancedAttr("aCol", colArr, 3);
  bindInstancedAttr("aMeta", metaArr, 4);

  const uView = gl.getUniformLocation(prog, "uView");
  const uProj = gl.getUniformLocation(prog, "uProj");
  const uTime = gl.getUniformLocation(prog, "uTime");
  const uReveal = gl.getUniformLocation(prog, "uReveal");
  const uCamDist = gl.getUniformLocation(prog, "uCamDist");
  const uAtlas = gl.getUniformLocation(prog, "uAtlas");
  const uBfOrigin = gl.getUniformLocation(prog, "uBfOrigin");
  const uBfX = gl.getUniformLocation(prog, "uBfX");
  const uBfY = gl.getUniformLocation(prog, "uBfY");
  const uBfZ = gl.getUniformLocation(prog, "uBfZ");
  const uFlapAngle = gl.getUniformLocation(prog, "uFlapAngle");
  const uBfOffset = gl.getUniformLocation(prog, "uBfOffset");
  const uTagOrigin = gl.getUniformLocation(prog, "uTagOrigin");
  const uTagSway = gl.getUniformLocation(prog, "uTagSway");

  gl.uniform1i(uAtlas, 0);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, atlasTex);

  gl.uniform3fv(uBfOrigin, BUTTERFLY_PERCH);
  gl.uniform3fv(uBfX, BUTTERFLY_FRAME.xAxis);
  gl.uniform3fv(uBfY, BUTTERFLY_FRAME.yAxis);
  gl.uniform3fv(uBfZ, BUTTERFLY_FRAME.zAxis);
  gl.uniform3fv(uTagOrigin, TAG_EYELET);

  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LESS);
  gl.clearColor(0, 0, 0, 1);

  // Refresh glyph atlas once JetBrains Mono finishes loading (with 250ms cap)
  if (document.fonts && document.fonts.ready) {
    Promise.race([
      document.fonts.ready,
      new Promise((resolve) => setTimeout(resolve, 250)),
    ]).then(() => {
      const freshTex = createGlyphAtlas(gl);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, freshTex);
      gl.deleteTexture(atlasTex);
    });
  }

  // ---------- Matrix Helpers ----------
  function mat4Perspective(fovRad, aspect, near, far) {
    const f = 1 / Math.tan(fovRad * 0.5);
    const nf = 1 / (near - far);
    return new Float32Array([
      f / aspect, 0, 0, 0,
      0, f, 0, 0,
      0, 0, (far + near) * nf, -1,
      0, 0, 2 * far * near * nf, 0,
    ]);
  }

  function mat4LookAt(eye, target, up) {
    const z = norm3(sub3(eye, target));
    const x = norm3(cross3(up, z));
    const y = cross3(z, x);
    return new Float32Array([
      x[0], y[0], z[0], 0,
      x[1], y[1], z[1], 0,
      x[2], y[2], z[2], 0,
      -dot3(x, eye), -dot3(y, eye), -dot3(z, eye), 1,
    ]);
  }

  // ---------- Camera & Orbit Controls ----------
  const DEFAULT_CAM = {
    yaw: -0.02,
    pitch: 0.14,
    dist: 9.4,
    targetX: 0.42,
    targetY: -0.36,
  };
  let yaw = DEFAULT_CAM.yaw;
  let pitch = DEFAULT_CAM.pitch;
  let dist = DEFAULT_CAM.dist;
  let targetYaw = yaw;
  let targetPitch = pitch;
  let targetDist = dist;
  let targetX = DEFAULT_CAM.targetX;
  let targetTargetX = targetX;
  let targetY = DEFAULT_CAM.targetY;
  let targetTargetY = targetY;

  let isDragging = false;
  let lastX = 0;
  let lastY = 0;
  let lastInteractTime = -10;
  let hasInteracted = false;

  const MIN_DIST = 2.4;
  const MAX_DIST = 14.0;
  const MIN_PITCH = -0.58;
  const MAX_PITCH = 1.15;

  function markInteracted() {
    lastInteractTime = performance.now() * 0.001;
    if (!hasInteracted) {
      hasInteracted = true;
      hintPill.classList.add("is-faded");
    }
  }

  // Pointer & pinch tracking
  const activePointers = new Map();
  let lastPinchDist = null;

  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (activePointers.size === 1) {
      isDragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
    } else if (activePointers.size === 2) {
      const pts = Array.from(activePointers.values());
      lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    }
    markInteracted();
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!activePointers.has(e.pointerId)) return;
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointers.size === 2) {
      const pts = Array.from(activePointers.values());
      const pd = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (lastPinchDist !== null && pd > 1) {
        targetDist = clamp(targetDist * (lastPinchDist / pd), MIN_DIST, MAX_DIST);
      }
      lastPinchDist = pd;
      markInteracted();
      return;
    }

    if (isDragging && activePointers.size === 1) {
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      targetYaw -= dx * 0.0072;
      targetPitch = clamp(targetPitch + dy * 0.0058, MIN_PITCH, MAX_PITCH);
      markInteracted();
    }
  });

  function endPointer(e) {
    activePointers.delete(e.pointerId);
    if (activePointers.size < 2) lastPinchDist = null;
    if (activePointers.size === 0) isDragging = false;
  }
  canvas.addEventListener("pointerup", endPointer);
  canvas.addEventListener("pointercancel", endPointer);

  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const factor = Math.exp(e.deltaY * 0.0012);
      targetDist = clamp(targetDist * factor, MIN_DIST, MAX_DIST);
      markInteracted();
    },
    { passive: false }
  );

  // Double-click / double-tap quick zoom toggle
  canvas.addEventListener("dblclick", () => {
    if (targetDist > 5.4) {
      targetDist = 3.8;
      targetTargetX = 0.04;
      targetTargetY = 0.55;
    } else {
      targetDist = DEFAULT_CAM.dist;
      targetTargetX = DEFAULT_CAM.targetX;
      targetTargetY = DEFAULT_CAM.targetY;
    }
    markInteracted();
  });

  // Buttons
  btnZoomIn.addEventListener("click", () => {
    targetDist = clamp(targetDist * 0.76, MIN_DIST, MAX_DIST);
    if (targetDist < 5.0) {
      targetTargetX = lerp(targetTargetX, 0.04, 0.35);
      targetTargetY = lerp(targetTargetY, 0.45, 0.35);
    }
    markInteracted();
  });

  btnZoomOut.addEventListener("click", () => {
    targetDist = clamp(targetDist * 1.3, MIN_DIST, MAX_DIST);
    if (targetDist > 6.8) {
      targetTargetX = lerp(targetTargetX, DEFAULT_CAM.targetX, 0.5);
      targetTargetY = lerp(targetTargetY, DEFAULT_CAM.targetY, 0.5);
    }
    markInteracted();
  });

  btnReset.addEventListener("click", () => {
    targetYaw = DEFAULT_CAM.yaw;
    targetPitch = DEFAULT_CAM.pitch;
    targetDist = DEFAULT_CAM.dist;
    targetTargetX = DEFAULT_CAM.targetX;
    targetTargetY = DEFAULT_CAM.targetY;
    markInteracted();
  });

  // ---------- Resize ----------
  let cssW = window.innerWidth;
  let cssH = window.innerHeight;

  function resize() {
    cssW = window.innerWidth;
    cssH = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.floor(cssW * dpr));
    canvas.height = Math.max(1, Math.floor(cssH * dpr));
    gl.viewport(0, 0, canvas.width, canvas.height);
  }
  resize();
  window.addEventListener("resize", resize);

  // Responsive framing default distance
  if (window.innerWidth < 540) {
    DEFAULT_CAM.dist = 12.0;
    DEFAULT_CAM.targetX = 0.52;
    targetDist = dist = DEFAULT_CAM.dist;
    targetTargetX = targetX = DEFAULT_CAM.targetX;
  }

  // ---------- Render Loop ----------
  const startTime = performance.now() * 0.001;
  let prevTime = startTime;

  function frame() {
    const now = performance.now() * 0.001;
    const dt = Math.min(now - prevTime, 0.05);
    prevTime = now;
    const elapsed = now - startTime;

    // Bloom reveal (~2.0s)
    const reveal = smoothstep(0.05, 2.05, elapsed);

    // Gentle parallax sway around hero front view when idle so the 3D note stays readable
    if (!isDragging && now - lastInteractTime > 4.5 && elapsed > 3.6) {
      const swayYaw = DEFAULT_CAM.yaw + Math.sin((elapsed - 3.6) * 0.35) * 0.22;
      targetYaw = lerp(targetYaw, swayYaw, 1 - Math.exp(-dt * 1.4));
    }

    // Damped camera smoothing
    const damp = 1 - Math.exp(-dt * 8.0);
    yaw = lerp(yaw, targetYaw, damp);
    pitch = lerp(pitch, targetPitch, damp);
    dist = lerp(dist, targetDist, damp);
    targetX = lerp(targetX, targetTargetX, damp);
    targetY = lerp(targetY, targetTargetY, damp);

    // Butterfly entrance glide (0.7s -> 2.8s) + gentle perched flutter
    const glide = smoothstep(0.65, 2.75, elapsed);
    const invG = 1 - glide;
    const bfOffX = -2.8 * invG * invG;
    const bfOffY = 2.4 * invG + Math.sin(glide * Math.PI) * 0.42;
    const bfOffZ = 1.6 * invG;
    const flapSpeed = glide < 0.99 ? 11.0 : 2.3;
    const flapAmp = glide < 0.99 ? 0.95 : 0.34;
    const flapAngle = 0.24 + flapAmp * (0.5 + 0.5 * Math.sin(elapsed * flapSpeed));

    // Gentle pendulum sway for the 3D hanging ASCII tag
    const tagSway = Math.sin(elapsed * 1.1) * 0.028;

    // View & projection matrices
    const cp = Math.cos(pitch);
    const eye = [
      targetX + dist * Math.sin(yaw) * cp,
      targetY + dist * Math.sin(pitch),
      dist * Math.cos(yaw) * cp,
    ];
    const target = [targetX, targetY, 0];
    const view = mat4LookAt(eye, target, [0, 1, 0]);
    const proj = mat4Perspective((42 * Math.PI) / 180, cssW / Math.max(1, cssH), 0.1, 48);

    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix4fv(uView, false, view);
    gl.uniformMatrix4fv(uProj, false, proj);
    gl.uniform1f(uTime, elapsed);
    gl.uniform1f(uReveal, reveal);
    gl.uniform1f(uCamDist, dist);
    gl.uniform1f(uFlapAngle, flapAngle);
    gl.uniform3f(uBfOffset, bfOffX, bfOffY, bfOffZ);
    gl.uniform1f(uTagSway, tagSway);

    if (isGL2) {
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, pointCount);
    } else {
      instExt.drawArraysInstancedANGLE(gl.TRIANGLE_STRIP, 0, 4, pointCount);
    }

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
})();
