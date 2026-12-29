(() => {
  "use strict";

  const GOLDEN = Math.PI * (3 - Math.sqrt(5));
  const TAU = Math.PI * 2;

  // ---------- Seeded RNG ----------
  function createRng(initialSeed = 20261225) {
    let seed = initialSeed >>> 0;
    function rand() {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    function randRange(a, b) {
      return a + (b - a) * rand();
    }
    return { rand, randRange };
  }

  // ---------- Math Helpers ----------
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

  // ---------- Reusable Point Cloud Builder ----------
  function createPointBuilder() {
    const posArr = [];
    const nrmArr = [];
    const colArr = [];
    const metaArr = []; // x: charIdx, y: size, z: order, w: group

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

    function applyDomeAO(center, minY = 0.0, maxDist = 1.35, minAO = 0.72) {
      const count = posArr.length / 3;
      for (let i = 0; i < count; i++) {
        const px = posArr[i * 3];
        const py = posArr[i * 3 + 1];
        const pz = posArr[i * 3 + 2];
        const grp = metaArr[i * 4 + 3];
        if (grp > 0) continue;
        const d = Math.hypot(px - center[0], py - center[1], pz - center[2]);
        if (py > minY && d < maxDist) {
          const ao = lerp(minAO, 1.0, smoothstep(0.35, maxDist, d));
          colArr[i * 3] *= ao;
          colArr[i * 3 + 1] *= ao;
          colArr[i * 3 + 2] *= ao;
        }
      }
    }

    function finalize() {
      return {
        positions: new Float32Array(posArr),
        normals: new Float32Array(nrmArr),
        colors: new Float32Array(colArr),
        meta: new Float32Array(metaArr),
        pointCount: posArr.length / 3,
      };
    }

    return {
      posArr,
      nrmArr,
      colArr,
      metaArr,
      pushPoint,
      addGridSheet,
      applyDomeAO,
      finalize,
    };
  }

  // ---------- Reusable Butterfly Builder (slot 0, 1, or 2) ----------
  function addButterfly(builder, opts) {
    const slot = opts.slot || 0;
    const baseGrp = slot * 10; // slot 0 -> 1/2/3, slot 1 -> 11/12/13, slot 2 -> 21/22/23
    const origin = opts.perch;
    const zAxis = norm3(opts.fwd);
    const upHint = norm3(opts.up || [0, 1, 0]);
    const xAxis = norm3(cross3(upHint, zAxis));
    const yAxis = norm3(cross3(zAxis, xAxis));
    const frame = { xAxis, yAxis, zAxis };

    const SCALE = opts.scale || 0.92;
    const WING_WORD = opts.word || "morpho & fly ";
    const BODY_WORD = opts.bodyWord || WING_WORD.replace(/\s+/g, "") || "fly";
    const orderBase = opts.orderBase !== undefined ? opts.orderBase : 0.74;
    const sizeScale = opts.sizeScale || 1.0;

    const pal = opts.palette || {
      darkEdge: [12, 18, 36],
      deep: [22, 92, 218],
      mid: [56, 198, 255],
      high: [176, 240, 255],
      vein: [14, 34, 86],
      dot: [242, 248, 255],
      body: [24, 34, 58],
      antenna: [120, 178, 224],
    };

    const rowsF = opts.rowsF || 24;
    const colsF = opts.colsF || 30;
    const rowsH = opts.rowsH || 20;
    const colsH = opts.colsH || 24;

    for (const side of [-1, 1]) {
      const group = baseGrp + (side < 0 ? 1 : 2);

      // Forewing
      builder.addGridSheet(
        rowsF,
        colsF,
        (u, v) => {
          const r = u;
          const ang = lerp(-0.18, 1.08, v);
          const edgeShape =
            0.78 +
            0.34 * Math.pow(Math.sin(clamp((v + 0.08) * 1.15, 0, 1) * Math.PI * 0.72), 0.75) +
            0.1 * Math.pow(v, 2.0);
          const span = 0.86 * edgeShape * SCALE;
          const scallop = 1.0 - 0.04 * Math.sin(v * 20.0) * smoothstep(0.75, 1.0, r);

          const lx = side * (0.04 * SCALE + r * span * Math.cos(ang * 0.68) * scallop);
          const ly = r * span * Math.sin(ang * 0.92) * 0.78 + 0.06 * SCALE;
          const lz = 0.03 * SCALE * Math.sin(r * Math.PI) * (1 - 0.4 * v);

          const pos = toWorld(origin, frame, lx, ly, lz);
          const n = frame.zAxis;

          const border = smoothstep(0.74, 0.9, r);
          const tipDark = smoothstep(0.68, 0.92, r) * smoothstep(0.55, 0.9, v);
          const edgeMask = Math.max(border, tipDark);

          const sheen = clamp(
            0.22 + 0.62 * Math.sin(r * Math.PI * 0.9) + 0.24 * (1 - v) + 0.1 * Math.sin(r * 16.0 - v * 9.0),
            0,
            1
          );
          let col = mix3(pal.deep, pal.mid, sheen);
          col = mix3(col, pal.high, 0.48 * Math.exp(-Math.pow((r - 0.42) / 0.2, 2)) * (0.4 + 0.6 * (1 - v)));
          const vein = Math.pow(Math.abs(Math.sin(v * 18.0)), 14.0) * smoothstep(0.18, 0.7, r);
          col = mix3(col, pal.vein, vein * 0.45);
          col = mix3(col, pal.darkEdge, edgeMask);
          if (r > 0.84 && r < 0.95 && Math.sin(v * 28.0) > 0.72) {
            col = pal.dot;
          }

          return { pos, nrm: n, col };
        },
        WING_WORD,
        0.048 * sizeScale,
        (u) => orderBase + 0.18 * u,
        group
      );

      // Hindwing
      builder.addGridSheet(
        rowsH,
        colsH,
        (u, v) => {
          const r = u;
          const ang = lerp(-1.12, -0.04, v);
          const shape = 0.62 + 0.22 * Math.sin(v * Math.PI);
          const span = 0.64 * shape * SCALE;
          const scallop = 1.0 - 0.045 * Math.sin(v * 16.0) * smoothstep(0.72, 1.0, r);

          const lx = side * (0.03 * SCALE + r * span * Math.cos(ang * 0.72) * scallop);
          const ly = r * span * Math.sin(ang * 0.92) * 0.86 - 0.02 * SCALE;
          const lz = -0.015 * SCALE + 0.02 * SCALE * Math.sin(r * Math.PI);

          const pos = toWorld(origin, frame, lx, ly, lz);
          const n = frame.zAxis;

          const border = smoothstep(0.75, 0.91, r);
          const sheen = clamp(0.18 + 0.65 * Math.sin(r * Math.PI * 0.85) + 0.18 * v, 0, 1);
          let col = mix3(pal.deep, pal.mid, sheen);
          col = mix3(col, pal.high, 0.36 * Math.exp(-Math.pow((r - 0.45) / 0.22, 2)));
          col = mix3(col, pal.darkEdge, border);
          if (r > 0.83 && r < 0.94 && Math.sin(v * 22.0) > 0.74) {
            col = pal.dot;
          }
          return { pos, nrm: n, col };
        },
        WING_WORD,
        0.047 * sizeScale,
        (u) => orderBase + 0.02 + 0.16 * u,
        group
      );
    }

    // Slender body (baseGrp + 3)
    const bodyGrp = baseGrp + 3;
    for (let i = 0; i < 22; i++) {
      const s = i / 21;
      const ly = lerp(-0.34, 0.26, s) * SCALE;
      const rad = 0.042 * SCALE * (0.55 + 0.45 * Math.sin(s * Math.PI));
      const p = toWorld(origin, frame, 0, ly, 0.02 * SCALE);
      builder.pushPoint(p, frame.zAxis, pal.body, BODY_WORD[i % BODY_WORD.length], rad * 1.9, orderBase, bodyGrp);
    }

    // Delicate curved antennae
    for (const side of [-1, 1]) {
      for (let i = 0; i < 11; i++) {
        const s = i / 10;
        const lx = side * (0.025 + 0.18 * Math.pow(s, 1.35)) * SCALE;
        const ly = (0.26 + 0.32 * s - 0.03 * s * s) * SCALE;
        const lz = (0.04 + 0.08 * s) * SCALE;
        const p = toWorld(origin, frame, lx, ly, lz);
        builder.pushPoint(p, frame.zAxis, pal.antenna, BODY_WORD[i % BODY_WORD.length], 0.034 * sizeScale, orderBase + 0.08, bodyGrp);
      }
    }

    return { origin, frame };
  }

  // ---------- Flower Garden Registry ----------
  const flowers = [];
  function register(flower) {
    flowers.push(flower);
  }

  window.FlowerGarden = {
    flowers,
    register,
    GOLDEN,
    TAU,
    ATLAS_COLS,
    ATLAS_ROWS,
    CELL_W,
    CELL_H,
    ATLAS_CHARS,
    charIndex,
    createGlyphAtlas,
    createRng,
    clamp,
    lerp,
    smoothstep,
    mix3,
    add3,
    sub3,
    scale3,
    dot3,
    cross3,
    len3,
    norm3,
    buildFrame,
    toWorld,
    dirToWorld,
    createPointBuilder,
    addButterfly,
  };
})();
