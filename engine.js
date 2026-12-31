(() => {
  "use strict";

  const G = window.FlowerGarden;
  if (!G || !G.flowers || G.flowers.length === 0) {
    console.error("No flowers registered in window.FlowerGarden");
    return;
  }

  const flowers = G.flowers;
  const { clamp, lerp, smoothstep, norm3, sub3, dot3, cross3, ATLAS_COLS, ATLAS_ROWS, createGlyphAtlas } = G;

  const SEEN_KEY = "cicek_seen_ids_v1";
  const LAST_KEY = "cicek_last_id_v1";

  // ---------- DOM Elements ----------
  const stage = document.querySelector(".stage");
  const canvas = document.getElementById("bouquet-canvas");
  const hintPill = document.getElementById("hint-pill");
  const fallbackNote = document.getElementById("fallback-note");
  const btnZoomIn = document.getElementById("btn-zoom-in");
  const btnZoomOut = document.getElementById("btn-zoom-out");
  const btnReset = document.getElementById("btn-reset");
  const flowerDock = document.getElementById("flower-dock");
  const dockToggle = document.getElementById("dock-toggle");
  const dockActiveDot = document.getElementById("dock-active-dot");
  const dockActiveName = document.getElementById("dock-active-name");
  const dockUnseenDot = document.getElementById("dock-unseen-dot");
  const dockDrawer = document.getElementById("dock-drawer");
  const dockList = document.getElementById("dock-list");

  // ---------- Persistence ----------
  function readSeenIds() {
    try {
      const raw = localStorage.getItem(SEEN_KEY);
      if (!raw) return new Set();
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? new Set(arr) : new Set();
    } catch {
      return new Set();
    }
  }
  function saveSeenIds(set) {
    try {
      localStorage.setItem(SEEN_KEY, JSON.stringify(Array.from(set)));
    } catch {}
  }
  function readLastId() {
    try {
      return localStorage.getItem(LAST_KEY) || "";
    } catch {
      return "";
    }
  }
  function saveLastId(id) {
    try {
      localStorage.setItem(LAST_KEY, id);
    } catch {}
  }

  const seenIds = readSeenIds();

  function chooseInitialFlower() {
    const params = new URLSearchParams(window.location.search);
    const qId = params.get("cicek");
    if (qId) {
      const match = flowers.find((f) => f.id === qId);
      if (match) return match;
    }

    const newest = flowers[flowers.length - 1];
    if (!seenIds.has(newest.id)) {
      return newest;
    }

    const lastId = readLastId();
    if (lastId) {
      const match = flowers.find((f) => f.id === lastId);
      if (match) return match;
    }

    return newest;
  }

  // ---------- Build Cache ----------
  const builtCache = new Map();
  function getBuiltFlower(flower) {
    if (!builtCache.has(flower.id)) {
      builtCache.set(flower.id, flower.build());
    }
    return builtCache.get(flower.id);
  }

  // ---------- WebGL Setup ----------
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
    uniform float uDissolve;
    uniform float uCamDist;

    uniform vec3 uBf0Origin;
    uniform vec3 uBf0X;
    uniform vec3 uBf0Y;
    uniform vec3 uBf0Z;
    uniform vec3 uBf0Offset;
    uniform float uBf0Flap;
    uniform float uBf0Yaw;

    uniform vec3 uBf1Origin;
    uniform vec3 uBf1X;
    uniform vec3 uBf1Y;
    uniform vec3 uBf1Z;
    uniform vec3 uBf1Offset;
    uniform float uBf1Flap;
    uniform float uBf1Yaw;

    uniform vec3 uBf2Origin;
    uniform vec3 uBf2X;
    uniform vec3 uBf2Y;
    uniform vec3 uBf2Z;
    uniform vec3 uBf2Offset;
    uniform float uBf2Flap;
    uniform float uBf2Yaw;

    uniform vec3 uTagOrigin;
    uniform float uTagSway;

    varying vec2 vUv;
    varying vec2 vLocal;
    varying vec3 vColor;
    varying float vAlpha;
    varying float vCamDist;
    varying float vGroup;

    void applyButterfly(
      inout vec3 worldPos,
      inout vec3 worldNrm,
      float localGrp,
      vec3 origin,
      vec3 bx,
      vec3 by,
      vec3 bz,
      vec3 offset,
      float flapAng,
      float yawAng
    ) {
      vec3 rel = worldPos - origin;
      float lx = dot(rel, bx);
      float ly = dot(rel, by);
      float lz = dot(rel, bz);

      if (localGrp < 2.5) {
        float side = localGrp < 1.5 ? -1.0 : 1.0;
        float hingeX = side * 0.032;
        float dx = lx - hingeX;
        float ang = side * flapAng;
        float ca = cos(ang);
        float sa = sin(ang);
        lx = hingeX + dx * ca - lz * sa;
        lz = dx * sa + lz * ca;

        vec3 nl = vec3(dot(worldNrm, bx), dot(worldNrm, by), dot(worldNrm, bz));
        float nrx = nl.x * ca - nl.z * sa;
        float nrz = nl.x * sa + nl.z * ca;
        worldNrm = normalize(bx * nrx + by * nl.y + bz * nrz);
      }

      vec3 localOff = bx * lx + by * ly + bz * lz;
      float cy = cos(yawAng);
      float sy = sin(yawAng);
      localOff = vec3(
        localOff.x * cy + localOff.z * sy,
        localOff.y,
        -localOff.x * sy + localOff.z * cy
      );
      worldNrm = normalize(vec3(
        worldNrm.x * cy + worldNrm.z * sy,
        worldNrm.y,
        -worldNrm.x * sy + worldNrm.z * cy
      ));

      worldPos = origin + localOff + offset;
    }

    void main() {
      float charIdx = aMeta.x;
      float size = aMeta.y;
      float order = aMeta.z;
      float grp = aMeta.w;

      // Normalize tag group (4-5), butterfly slots (1-3, 11-13, 21-23),
      // drifting petals/snow (30), twinkling lights/stardust (31),
      // background moon (32), and distant firework starbursts (33)
      float isTag = step(3.5, grp) * step(grp, 5.5);
      float isBf = step(0.5, grp) * step(grp, 25.0) * (1.0 - isTag);
      float isPetal = step(29.5, grp) * step(grp, 30.5);
      float isSparkle = step(30.5, grp) * step(grp, 31.5);
      float isMoon = step(31.5, grp) * step(grp, 32.5);
      float isFirework = step(32.5, grp) * step(grp, 33.5);
      vGroup = grp;

      float revealT = smoothstep(order * 0.72, order * 0.72 + 0.28, uReveal);
      float dissolveT = clamp(uDissolve, 0.0, 1.0);
      float visT = revealT * (1.0 - dissolveT);

      vec3 worldPos = aPos;
      vec3 worldNrm = (isPetal + isSparkle + isFirework) > 0.5 ? vec3(0.0, 0.0, 1.0) : normalize(aNrm);
      float ambientLight = 1.0;

      if (isBf > 0.5) {
        if (grp < 3.5) {
          applyButterfly(worldPos, worldNrm, grp, uBf0Origin, uBf0X, uBf0Y, uBf0Z, uBf0Offset, uBf0Flap, uBf0Yaw);
        } else if (grp < 13.5) {
          applyButterfly(worldPos, worldNrm, grp - 10.0, uBf1Origin, uBf1X, uBf1Y, uBf1Z, uBf1Offset, uBf1Flap, uBf1Yaw);
        } else {
          applyButterfly(worldPos, worldNrm, grp - 20.0, uBf2Origin, uBf2X, uBf2Y, uBf2Z, uBf2Offset, uBf2Flap, uBf2Yaw);
        }
      } else if (isTag > 0.5) {
        vec3 rel = worldPos - uTagOrigin;
        float cs = cos(uTagSway);
        float ss = sin(uTagSway);
        worldPos = uTagOrigin + vec3(rel.x * cs - rel.y * ss, rel.x * ss + rel.y * cs, rel.z);
      } else if (isPetal > 0.5) {
        // Drifting 3D sakura petals / snow (aNrm: x=fallSpeed, y=phase, z=swayAmp)
        float fallY = mod(aPos.y - uTime * aNrm.x + 2.6, 5.4) - 2.6;
        float ph = uTime * (0.85 + aNrm.x * 1.4) + aNrm.y;
        worldPos.x = aPos.x + sin(ph) * aNrm.z + cos(ph * 0.42) * aNrm.z * 0.35;
        worldPos.y = fallY;
        worldPos.z = aPos.z + cos(ph * 0.78) * aNrm.z * 0.6;
        float edgeFade = smoothstep(-2.6, -1.8, fallY) * (1.0 - smoothstep(2.0, 2.8, fallY));
        visT *= edgeFade;
        ambientLight = 0.84 + 0.34 * sin(ph * 2.1);
      } else if (isSparkle > 0.5) {
        // Twinkling stardust / fairy lights (aNrm: x=twinkleSpeed, y=phase, z=driftAmp)
        float sp = uTime * aNrm.x + aNrm.y;
        worldPos.x = aPos.x + sin(sp * 0.48) * aNrm.z;
        worldPos.y = aPos.y + cos(sp * 0.36) * aNrm.z * 0.9;
        worldPos.z = aPos.z + sin(sp * 0.32 + 1.4) * aNrm.z * 0.5;
        float tw = 0.22 + 0.78 * pow(0.5 + 0.5 * sin(sp), 2.2);
        visT *= tw;
        ambientLight = 0.95 + 0.55 * tw;
      } else if (isFirework > 0.5) {
        // Distant New Year firework starbursts (aPos=center, aNrm=velocity vector)
        float burstSeed = fract(sin(dot(aPos.xy, vec2(12.9898, 78.233))) * 43758.5453);
        float cycle = mod(uTime * 0.26 + burstSeed * 4.0, 1.0);
        float bt = clamp(cycle / 0.58, 0.0, 1.0);
        float expand = 1.0 - pow(1.0 - bt, 2.4);
        worldPos = aPos + aNrm * expand + vec3(0.0, -0.22 * bt * bt, 0.0);
        float fwFade = smoothstep(0.0, 0.14, bt) * (1.0 - smoothstep(0.45, 1.0, bt)) * step(cycle, 0.58);
        float shimmer = 0.72 + 0.28 * sin(uTime * 11.0 + charIdx * 2.1);
        visT *= fwFade * shimmer;
        ambientLight = 1.25;
      }

      // Gentle alive sway on flowers & branches (not on tag, butterflies, petals, sparkles, moon, or fireworks)
      if (isTag < 0.5 && isBf < 0.5 && isPetal < 0.5 && isSparkle < 0.5 && isMoon < 0.5 && isFirework < 0.5) {
        float sway = 0.018 * smoothstep(-1.5, 1.5, worldPos.y);
        worldPos.x += sin(uTime * 0.9 + worldPos.y * 1.4) * sway;
        worldPos.z += cos(uTime * 0.75 + worldPos.x * 1.1) * sway * 0.7;
      }

      // Smooth dissolve scatter when switching bouquets
      if (dissolveT > 0.001) {
        float h = fract(sin(dot(aPos.xy + vec2(order * 13.7, charIdx * 0.37), vec2(12.9898, 78.233))) * 43758.5453);
        vec3 outDir = normalize(worldPos + vec3((h - 0.5) * 0.8, 0.55 + h * 0.4, (fract(h * 17.3) - 0.5) * 0.8) + vec3(0.001));
        float burst = dissolveT * dissolveT * (1.1 + h * 1.5);
        worldPos += outDir * burst;
      }

      // 3D velvety lighting
      float light = ambientLight;
      if (isTag < 0.5 && isPetal < 0.5 && isSparkle < 0.5 && isMoon < 0.5 && isFirework < 0.5) {
        vec3 keyDir = normalize(vec3(0.45, 0.75, 0.78));
        vec3 fillDir = normalize(vec3(-0.7, 0.25, 0.45));
        vec3 rimDir = normalize(vec3(-0.2, 0.65, -0.85));

        float ndl = max(dot(worldNrm, keyDir), 0.0);
        float ndlBack = max(dot(-worldNrm, keyDir), 0.0) * 0.45;
        float fill = max(dot(worldNrm, fillDir), 0.0) * 0.34;
        float rim = max(dot(worldNrm, rimDir), 0.0) * 0.32;
        light = 0.48 + 0.62 * max(ndl, ndlBack) + fill + rim;
        if (isBf > 0.5) {
          float flapLit = grp < 3.5 ? uBf0Flap : (grp < 13.5 ? uBf1Flap : uBf2Flap);
          light = 0.88 + 0.32 * sin(flapLit * 1.5 + worldPos.x * 2.0);
        }
      } else if (isMoon > 0.5) {
        light = 0.94;
      }

      vColor = isTag < 0.5 ? min(aCol * light, vec3(1.24)) : aCol;
      vAlpha = visT;
      vCamDist = uCamDist;

      float zoomScale = mix(0.82, 1.08, smoothstep(4.0, 10.5, uCamDist));
      float dissolveShrink = 1.0 - 0.48 * dissolveT;
      float halfSize = (grp > 4.5 && grp < 5.5)
        ? size * 0.52 * revealT * dissolveShrink
        : (isTag > 0.5 || isMoon > 0.5 || isSparkle > 0.5 || isFirework > 0.5)
          ? size * 0.5 * revealT * dissolveShrink
          : size * 0.5 * revealT * dissolveShrink * zoomScale;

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
      float isMsg = step(4.5, vGroup) * step(vGroup, 5.5);
      float isTagBg = step(3.5, vGroup) * (1.0 - isMsg) * step(vGroup, 4.5);

      // Crisp glowing Turkish ASCII message text — zero backing disc
      if (isMsg > 0.5) {
        float letter = smoothstep(0.1, 0.46, glyph);
        if (letter * vAlpha < 0.12) discard;
        gl_FragColor = vec4(vColor * 1.18, 1.0);
        return;
      }

      // 3D tag dark smoky occluding backing plate vs glowing border/eyelet/heart
      if (isTagBg > 0.5) {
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

      // Soft twinkling stardust / firefly motes (grp = 31)
      if (vGroup > 30.5 && vGroup < 31.5) {
        float letter = smoothstep(0.12, 0.5, glyph);
        float halo = (1.0 - smoothstep(0.0, 0.78, r)) * 0.68;
        float cov = max(letter, halo) * vAlpha;
        if (cov < 0.14) discard;
        gl_FragColor = vec4(vColor * (0.9 + 0.38 * letter), 1.0);
        return;
      }

      // Distant New Year firework starbursts (grp = 33)
      if (vGroup > 32.5) {
        float letter = smoothstep(0.12, 0.48, glyph);
        float halo = (1.0 - smoothstep(0.0, 0.74, r)) * 0.72;
        float cov = max(letter, halo) * vAlpha;
        if (cov < 0.14) discard;
        gl_FragColor = vec4(vColor * (0.95 + 0.35 * letter), 1.0);
        return;
      }

      // Ethereal background crescent moon micro-ASCII (grp = 32)
      if (vGroup > 31.5 && vGroup < 32.5) {
        float letter = smoothstep(0.16, 0.54, glyph);
        if (letter * vAlpha < 0.14) discard;
        gl_FragColor = vec4(vColor * (0.78 + 0.32 * letter), 1.0);
        return;
      }

      // Drifting 3D sakura petals (grp = 30)
      if (vGroup > 29.5 && vGroup < 30.5) {
        float letter = smoothstep(0.14, 0.52, glyph);
        float centerFill = (1.0 - smoothstep(0.08, 0.68, r)) * 0.36;
        if (max(letter, centerFill) * vAlpha < 0.14) discard;
        gl_FragColor = vec4(mix(vColor * 0.78, vColor * 1.16, letter), 1.0);
        return;
      }

      float backStrength = smoothstep(6.2, 10.2, vCamDist);
      float disc = (1.0 - smoothstep(0.22, 0.72, r)) * backStrength;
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

  // Static quad corners
  const quadBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const aCorner = gl.getAttribLocation(prog, "aCorner");
  gl.enableVertexAttribArray(aCorner);
  gl.vertexAttribPointer(aCorner, 2, gl.FLOAT, false, 0, 0);

  function createInstancedAttr(name, size) {
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    const loc = gl.getAttribLocation(prog, name);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
    if (isGL2) {
      gl.vertexAttribDivisor(loc, 1);
    } else {
      instExt.vertexAttribDivisorANGLE(loc, 1);
    }
    return buf;
  }

  const bufPos = createInstancedAttr("aPos", 3);
  const bufNrm = createInstancedAttr("aNrm", 3);
  const bufCol = createInstancedAttr("aCol", 3);
  const bufMeta = createInstancedAttr("aMeta", 4);

  const uView = gl.getUniformLocation(prog, "uView");
  const uProj = gl.getUniformLocation(prog, "uProj");
  const uTime = gl.getUniformLocation(prog, "uTime");
  const uReveal = gl.getUniformLocation(prog, "uReveal");
  const uDissolve = gl.getUniformLocation(prog, "uDissolve");
  const uCamDist = gl.getUniformLocation(prog, "uCamDist");
  const uAtlas = gl.getUniformLocation(prog, "uAtlas");
  const uTagOrigin = gl.getUniformLocation(prog, "uTagOrigin");
  const uTagSway = gl.getUniformLocation(prog, "uTagSway");

  const bfLocs = [0, 1, 2].map((i) => ({
    origin: gl.getUniformLocation(prog, `uBf${i}Origin`),
    x: gl.getUniformLocation(prog, `uBf${i}X`),
    y: gl.getUniformLocation(prog, `uBf${i}Y`),
    z: gl.getUniformLocation(prog, `uBf${i}Z`),
    offset: gl.getUniformLocation(prog, `uBf${i}Offset`),
    flap: gl.getUniformLocation(prog, `uBf${i}Flap`),
    yaw: gl.getUniformLocation(prog, `uBf${i}Yaw`),
  }));

  gl.uniform1i(uAtlas, 0);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, atlasTex);

  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LESS);
  gl.clearColor(0, 0, 0, 1);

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

  // ---------- Camera State ----------
  function getFlowerCamDefaults(flower) {
    const isNarrow = window.innerWidth < 540;
    const c = flower.camera || {};
    return {
      yaw: c.yaw !== undefined ? c.yaw : 0.0,
      pitch: c.pitch !== undefined ? c.pitch : 0.14,
      dist: isNarrow && c.mobileDist ? c.mobileDist : (c.dist || 9.0),
      targetX: isNarrow && c.mobileTargetX !== undefined ? c.mobileTargetX : (c.targetX || 0.0),
      targetY: c.targetY !== undefined ? c.targetY : -0.25,
    };
  }

  let activeFlower = chooseInitialFlower();
  let pendingFlower = null;
  let pointCount = 0;
  let flowerStartTime = performance.now() * 0.001;
  let dissolveStartTime = null;
  let dissolveVal = 0;
  let markSeenTimer = null;

  let camDefaults = getFlowerCamDefaults(activeFlower);
  let yaw = camDefaults.yaw;
  let pitch = camDefaults.pitch;
  let dist = camDefaults.dist;
  let targetYaw = yaw;
  let targetPitch = pitch;
  let targetDist = dist;
  let targetX = camDefaults.targetX;
  let targetTargetX = targetX;
  let targetY = camDefaults.targetY;
  let targetTargetY = targetY;

  function uploadFlower(flower, snapCamera = false) {
    const data = getBuiltFlower(flower);
    pointCount = data.pointCount;

    gl.bindBuffer(gl.ARRAY_BUFFER, bufPos);
    gl.bufferData(gl.ARRAY_BUFFER, data.positions, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, bufNrm);
    gl.bufferData(gl.ARRAY_BUFFER, data.normals, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, bufCol);
    gl.bufferData(gl.ARRAY_BUFFER, data.colors, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, bufMeta);
    gl.bufferData(gl.ARRAY_BUFFER, data.meta, gl.DYNAMIC_DRAW);

    gl.uniform3fv(uTagOrigin, data.tagOrigin || [0, 0, 0]);

    for (let i = 0; i < 3; i++) {
      const meta = data.butterflies && data.butterflies[i];
      if (meta) {
        gl.uniform3fv(bfLocs[i].origin, meta.origin);
        gl.uniform3fv(bfLocs[i].x, meta.frame.xAxis);
        gl.uniform3fv(bfLocs[i].y, meta.frame.yAxis);
        gl.uniform3fv(bfLocs[i].z, meta.frame.zAxis);
      } else {
        gl.uniform3f(bfLocs[i].origin, 0, 0, 0);
        gl.uniform3f(bfLocs[i].x, 1, 0, 0);
        gl.uniform3f(bfLocs[i].y, 0, 1, 0);
        gl.uniform3f(bfLocs[i].z, 0, 0, 1);
      }
      gl.uniform3f(bfLocs[i].offset, 0, 0, 0);
      gl.uniform1f(bfLocs[i].flap, 0);
      gl.uniform1f(bfLocs[i].yaw, 0);
    }

    camDefaults = getFlowerCamDefaults(flower);
    targetYaw = camDefaults.yaw;
    targetPitch = camDefaults.pitch;
    targetDist = camDefaults.dist;
    targetTargetX = camDefaults.targetX;
    targetTargetY = camDefaults.targetY;
    if (snapCamera) {
      yaw = targetYaw;
      pitch = targetPitch;
      dist = targetDist;
      targetX = targetTargetX;
      targetY = targetTargetY;
    }

    stage.style.setProperty("--stage-glow", flower.bgGlow || "rgba(88, 28, 52, 0.16)");
    stage.style.setProperty("--accent", flower.accent || "#ec5a96");
    document.title = `${flower.name} · seni seviyorum güzelim`;
    saveLastId(flower.id);
    updateDockUI();
  }

  function scheduleMarkSeen(flowerId) {
    if (markSeenTimer) clearTimeout(markSeenTimer);
    markSeenTimer = setTimeout(() => {
      if (!seenIds.has(flowerId)) {
        seenIds.add(flowerId);
        saveSeenIds(seenIds);
        updateDockUI();
      }
    }, 2000);
  }

  function switchFlower(flower, immediate = false) {
    if (!flower || (flower.id === activeFlower.id && !pendingFlower)) return;
    seenIds.add(flower.id);
    saveSeenIds(seenIds);
    lastInteractTime = performance.now() * 0.001;
    hintPill.classList.add("is-faded");

    if (immediate) {
      pendingFlower = null;
      dissolveStartTime = null;
      dissolveVal = 0;
      activeFlower = flower;
      flowerStartTime = performance.now() * 0.001;
      uploadFlower(flower, false);
      return;
    }

    pendingFlower = flower;
    if (dissolveStartTime === null) {
      dissolveStartTime = performance.now() * 0.001;
    }
  }

  // ---------- Collapsible Bottom Dock Panel ----------
  let dockOpen = false;
  function setDockOpen(next) {
    dockOpen = next;
    flowerDock.classList.toggle("is-open", dockOpen);
    dockToggle.setAttribute("aria-expanded", String(dockOpen));
    dockDrawer.setAttribute("aria-hidden", String(!dockOpen));
    if (dockOpen) {
      hintPill.classList.add("is-faded");
      const activeCard = dockList.querySelector(".flower-card.is-active");
      if (activeCard && activeCard.scrollIntoView) {
        activeCard.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
      }
    }
  }

  function updateDockUI() {
    dockActiveDot.style.background = activeFlower.accent || "#ec5a96";
    dockActiveDot.style.boxShadow = `0 0 10px ${activeFlower.accent || "#ec5a96"}`;
    dockActiveName.textContent = activeFlower.name;

    const hasUnseen = flowers.some((f) => !seenIds.has(f.id));
    dockUnseenDot.hidden = !hasUnseen;

    dockList.innerHTML = "";
    flowers.forEach((f) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "flower-card";
      if (f.id === activeFlower.id) btn.classList.add("is-active");
      btn.style.setProperty("--card-accent", f.accent || "#ec5a96");
      btn.setAttribute("role", "option");
      btn.setAttribute("aria-selected", String(f.id === activeFlower.id));

      const dot = document.createElement("span");
      dot.className = "card-dot";
      btn.appendChild(dot);

      const label = document.createElement("span");
      label.className = "card-name";
      label.textContent = f.name;
      btn.appendChild(label);

      if (!seenIds.has(f.id)) {
        const badge = document.createElement("span");
        badge.className = "badge-new";
        badge.textContent = "yeni";
        btn.appendChild(badge);
      }

      btn.addEventListener("click", () => {
        setDockOpen(false);
        switchFlower(f);
      });

      dockList.appendChild(btn);
    });
  }

  dockToggle.addEventListener("click", (e) => {
    e.stopPropagation();
    setDockOpen(!dockOpen);
  });

  // Close dock when tapping canvas or pressing Escape; Arrow keys cycle flowers
  canvas.addEventListener("pointerdown", () => {
    if (dockOpen) setDockOpen(false);
  });

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && dockOpen) {
      setDockOpen(false);
    } else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      const idx = flowers.findIndex((f) => f.id === activeFlower.id);
      const step = e.key === "ArrowRight" ? 1 : -1;
      const next = flowers[(idx + step + flowers.length) % flowers.length];
      switchFlower(next);
    }
  });

  // ---------- Orbit & Pinch Controls ----------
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
      targetDist = clamp(targetDist * Math.exp(e.deltaY * 0.0012), MIN_DIST, MAX_DIST);
      markInteracted();
    },
    { passive: false }
  );

  canvas.addEventListener("dblclick", () => {
    if (targetDist > 5.4) {
      targetDist = 3.6;
      targetTargetX = 0.0;
      targetTargetY = activeFlower.hasTag ? 0.55 : 0.72;
    } else {
      targetDist = camDefaults.dist;
      targetTargetX = camDefaults.targetX;
      targetTargetY = camDefaults.targetY;
    }
    markInteracted();
  });

  btnZoomIn.addEventListener("click", () => {
    targetDist = clamp(targetDist * 0.76, MIN_DIST, MAX_DIST);
    if (targetDist < 5.0) {
      targetTargetX = lerp(targetTargetX, 0.0, 0.35);
      targetTargetY = lerp(targetTargetY, activeFlower.hasTag ? 0.45 : 0.65, 0.35);
    }
    markInteracted();
  });

  btnZoomOut.addEventListener("click", () => {
    targetDist = clamp(targetDist * 1.3, MIN_DIST, MAX_DIST);
    if (targetDist > 6.8) {
      targetTargetX = lerp(targetTargetX, camDefaults.targetX, 0.5);
      targetTargetY = lerp(targetTargetY, camDefaults.targetY, 0.5);
    }
    markInteracted();
  });

  btnReset.addEventListener("click", () => {
    targetYaw = camDefaults.yaw;
    targetPitch = camDefaults.pitch;
    targetDist = camDefaults.dist;
    targetTargetX = camDefaults.targetX;
    targetTargetY = camDefaults.targetY;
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
    camDefaults = getFlowerCamDefaults(activeFlower);
  }
  resize();
  window.addEventListener("resize", resize);

  // ---------- Initial Load ----------
  uploadFlower(activeFlower, true);
  scheduleMarkSeen(activeFlower.id);

  // ---------- Render Loop ----------
  let prevTime = performance.now() * 0.001;

  function frame() {
    const now = performance.now() * 0.001;
    const dt = Math.min(now - prevTime, 0.05);
    prevTime = now;

    // Handle smooth dissolve -> buffer swap -> bloom reveal transition
    if (pendingFlower && dissolveStartTime !== null) {
      const p = clamp((now - dissolveStartTime) / 0.46, 0, 1);
      dissolveVal = p * p;
      if (p >= 1) {
        activeFlower = pendingFlower;
        pendingFlower = null;
        dissolveStartTime = null;
        dissolveVal = 0;
        flowerStartTime = now;
        uploadFlower(activeFlower, false);
        scheduleMarkSeen(activeFlower.id);
      }
    } else {
      dissolveVal = 0;
    }

    const elapsed = Math.max(0, now - flowerStartTime);
    const revealDur = activeFlower.revealDuration || 2.05;
    const reveal = smoothstep(0.04, revealDur, elapsed);

    // Gentle parallax sway around hero front view when idle
    if (!isDragging && !dockOpen && now - lastInteractTime > 4.5 && elapsed > 3.6) {
      const swayYaw = camDefaults.yaw + Math.sin((elapsed - 3.6) * 0.35) * 0.22;
      targetYaw = lerp(targetYaw, swayYaw, 1 - Math.exp(-dt * 1.4));
    }

    const damp = 1 - Math.exp(-dt * 8.0);
    yaw = lerp(yaw, targetYaw, damp);
    pitch = lerp(pitch, targetPitch, damp);
    dist = lerp(dist, targetDist, damp);
    targetX = lerp(targetX, targetTargetX, damp);
    targetY = lerp(targetY, targetTargetY, damp);

    // Update up to 3 independent butterflies
    const bfStates = activeFlower.getButterflyStates ? activeFlower.getButterflyStates(elapsed) : [];
    for (let i = 0; i < 3; i++) {
      const st = bfStates[i];
      if (st) {
        gl.uniform3f(bfLocs[i].offset, st.offset[0], st.offset[1], st.offset[2]);
        gl.uniform1f(bfLocs[i].flap, st.flapAngle || 0);
        gl.uniform1f(bfLocs[i].yaw, st.yaw || 0);
      } else {
        gl.uniform3f(bfLocs[i].offset, 0, 0, 0);
        gl.uniform1f(bfLocs[i].flap, 0);
        gl.uniform1f(bfLocs[i].yaw, 0);
      }
    }

    const tagSway = activeFlower.getTagSway ? activeFlower.getTagSway(elapsed) : 0;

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
    gl.uniform1f(uTime, now);
    gl.uniform1f(uReveal, reveal);
    gl.uniform1f(uDissolve, dissolveVal);
    gl.uniform1f(uCamDist, dist);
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
