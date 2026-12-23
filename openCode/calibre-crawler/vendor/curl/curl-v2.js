/*
 * Flippy page curl v2 — WebGL1 renderer  (v4.5)
 * =============================================
 * window.CurlV2 — used by the reader (index.html, feature flag `flippy_curl_v2`)
 * and by the standalone lab (curl-lab.html, which aliases it as CurlLab).
 *
 * Two looks:
 *   "apple"  Apple Books style single page: the finger grabs the page wherever
 *            it lands on the free edge (corner -> diagonal cone/cylinder curl,
 *            mid-edge -> straight vertical fold); the BACK of the page shows the
 *            same print mirrored + dimmed with a specular band; a soft shadow
 *            moves over the destination page. One quad, fragment-shader curl.
 *   "naver"  Naver Series style hinged leaf: rotates about the spine with
 *            perspective and a slight cylindrical bend; verso on its back; dark
 *            wedge at the spine; cast shadow on the page it lands on. Mesh.
 *   Spread   Two pages, spine in the centre: BOTH looks use the hinged leaf
 *            (Apple = near-orthographic sheet with the curl at the free edge,
 *            Naver = perspective + linear bend); the leaf crosses the spine and
 *            lands on the facing page verso-up.
 *
 * Two ways to drive it:
 *   1. Lab / self-contained gesture model: setPages(), drag(), release(),
 *      turn(), setIdle() — the module owns progress, gain, snap timing.
 *   2. Reader: drawFrame(spec) / drawStatic(progress, dir, opts) draw ONE frame
 *      from state the caller owns (Flippy's pageCurl: progress 0..1, direction,
 *      page rects, page images). No timing lives here on that path — the
 *      reader's thresholds, easing buckets and snap logic are untouched.
 *
 * WebGL1 only, no extensions. Textures come from <canvas>/<img> elements.
 * The cylinder maths (signed distance to the fold axis, arc length asin(d/r),
 * mirrored back sample) is the public-domain Xerox PARC / Andrew Hung "page
 * curl shader breakdown" construction, re-implemented from the published maths.
 * No Shadertoy code is vendored. MIT, (c) 2026 Flippy.
 */
window.CurlV2 = (function () {
  'use strict';

  var PI = Math.PI;
  var L_END = 1.15;          // Apple: fold-line distance from the grab edge at which the page is fully off
  // Flutter (scrubber fan): Classic's fold sits at pageW*(1-progress) and only leaves the page at
  // progress 1, so every fan curl stays visible for its whole ~600 ms life and the staggered curls
  // overlap into a riffle. Match that cadence: fold at 1 - L_FAN*p (a 1-2% sliver remains until p=1).
  var L_FAN = 1.06;

  /* ---- tunables ---------------------------------------------------- */
  var params = {
    // tracking (lab gesture model only)
    // drag feel (reader drawFrame and the lab gesture model share this)
    lift:     0,      // owner 9/12: full curl from the edge — the finger-room mapping is what made it feel right (lab slider still exists)   // the page is "picked up": this much of the turn the instant the drag is recognised
    liftMs:   80,     // ...animated in over this long rather than popping
    finish:   0.92,   // fully over when the finger has used this fraction of its REMAINING room
                      // (forward: from the grab x to the left edge; back: to the right edge)
    settleMs: 500,    // release / tap settle (ease-out), shortened when little travel is left
    snapMs:   500,    // lab: release animation duration (ease-out); a tap-to-turn plays at 1.4x this
    threshold: 0.3,   // lab: finger travel (page widths) needed to complete a turn on release
    dragFull: 0.92,   // legacy callers without startX/fingerX: finger travel (page widths) to fully cross
    spreadDragFull: 1.8, // legacy spread equivalent
    // Apple
    radius:   0.13,   // max cylinder radius, page widths (tightens to 50% by the end)
    cone:     0.60,   // cone amount for a corner grab (radius shrinks along the axis away from the finger)
    shadowW:  0.06,   // shadow width ahead of the curl, page widths
    shadowA:  0.22,   // shadow opacity (owner 9/19: lighter — was 0.32)
    backDim:  0.50,   // how much of the front print bleeds through the back (0 = blank paper)
    specA:    0.22,   // specular band strength on the back of the cylinder
    fanRadius: 0.22,  // scrubber flutter: looser roll that never tightens, so each fan curl reads as a page sweeping by
    // Naver
    bend:     0.45,   // cylindrical bend of the leaf, radians at 90 degrees
    persp:    6.0,    // camera distance in page widths (smaller = stronger perspective)
    wedgeA:   0.34,   // dark wedge at the spine (owner 9/19: lighter — was 0.50)
    softA:    0.20,   // soft shadow the leaf casts on the page beneath / lands on (was 0.30)
    edgeA:    0.14,   // highlight/shadow pair along the free edge (was 0.18)
    // Shadow fade-in (v4.7 PREVIEW, owner 9/27: "the shadow is too present as you begin to flip" -
    // a new user sees a dark smudge before the curl explains it). The turn's darkening fades in
    // with turn progress (smoothstep over 0..shadowIn) and is the 4.6 look from there on.
    // Scaled: the cast shadow, the soft/wedge shadows on the pages beneath, and the fold's own
    // darkening that dominates the first ~15% (phone: the front-arc 0.76 floor; spread: the
    // leaf's root darkening). Reader turns only - the scrubber riffle is unchanged.
    // Geometry, timing, easing and cadence are untouched: this only scales darkness.
    shadowIn:   0.38, // fraction of the turn over which the shadow fades in (0 = off: the 4.6 look)
    shadowGain: 0.85, // owner chose B (2026-09-27): shadows fade in with the turn AND are 15% lighter at full strength (was 1.00)
    // Apple in a spread: hinged sheet, near-orthographic, curl concentrated at the free edge
    edgeBend: 1.15    // radians of curl at the free edge at 90 degrees (owner: "a bit more curl", was 0.9)
  };

  var M = { params: params, onDone: null, ok: false };
  // reader settle: v2's own ease-out from the last drawn pose to the landed pose
  var settle = null;        // { front, dir, to, from, t0, dur, spec, ang0 }
  var lastPose = null;      // { front, dir, value, ang } of the last drawn reader frame
  var lastSpec = null;      // the last reader spec (so hide() can settle from it)
  var hidePending = false, settleRaf = 0;
  // reader drag: the lift ramp is keyed on the drag (page + direction + grab x)
  var dragKey = null, dragT0 = 0, liftRaf = 0;

  var canvas, gl, W = 0, H = 0, dpr = 1;
  var spread = false;
  var alphaMode = false;     // reader: transparent overlay; lab: opaque dark ground
  // layout: sp.w = ONE page width in CSS px; page units: x in [0, cols + gap], y in [0, aspect]
  var sp = { x: 0, y: 0, w: 1, h: 1, aspect: 1.294, cols: 1, gap: 0 };
  var texAspect = 792 / 612;
  var progs = {};
  var quadBuf, leafBuf, leafIdx, leafCount;
  var mode = 'apple';
  var lost = false;
  var texCache = [];         // [{src, tex, w, h}]
  var MAX_TEX = 12;
  var whiteSrc = null, spineSrc = null;
  var night = false, blackSrc = null, spineNightSrc = null;   // 5.1 Night pages: dark paper. Off = the golden values, untouched.
  function blank() { return night ? blackSrc : whiteSrc; }
  var tp = { front: null, back: null, under: null, stay: null };   // canvases for the current lab turn
  var idle = [null, null];

  /* gesture / animation state (lab gesture model) */
  var st = {
    active: false, dir: 0, rev: false, dirx: 1, startX: 0, startY: 0, curX: 0, curY: 0,
    anim: null,
    K: { x: 1, y: 0 }, L: 0, ang: 0, c: 0,
    phi: 0,
    roomPx: 1, t0: 0                 // lab drag: finger's remaining room (px) and recognition time
  };
  var dirty = false, raf = 0;

  /* ---- shaders ---------------------------------------------------- */
  var PREC = '#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n';

  // Page-local quad: a_p = page coords (x 0..1, y 0..aspect). u_m maps page -> clip.
  var VS_PAGE = [
    'attribute vec2 a_p;',
    'uniform vec4 u_m;            // clip = a_p * u_m.xy + u_m.zw',
    'varying vec2 v_p;',
    'void main(){ v_p = a_p; gl_Position = vec4(a_p * u_m.xy + u_m.zw, 0.0, 1.0); }'
  ].join('\n');

  // ----- Apple: analytic cylinder curl in the fragment shader -----
  //
  // Model (top-down view, distances in page widths):
  //   * u_T is a point on the fold (tangent) line, u_n the unit normal pointing
  //     toward the grabbed edge. d = signed distance of the pixel to that line.
  //   * d < 0  : page still flat. On top of it may lie the folded-over flap,
  //              which is the paper that went all the way round the cylinder
  //              (arc length PI*r) and now heads back toward the spine.
  //   * 0<d<r  : the cylinder. Two paper layers project here: the front arc at
  //              arc length theta*r (theta = asin(d/r)) and the back arc at
  //              (PI-theta)*r. The back arc is on top, so it wins if the paper
  //              actually extends that far (sample inside the page).
  //   * d > r  : nothing left of the current page — the destination shows,
  //              with a soft shadow that hugs the curl. u_underMode: 0 = the
  //              destination texture, 1 = transparent (the live page beneath
  //              the overlay shows through; only the shadow is drawn).
  //   * The back of the paper = same print, seen from behind (so mirrored),
  //     dimmed and blended toward paper colour, with a specular band.
  //   * Cone: r shrinks along the axis away from the finger (u_cone), so early
  //     in a corner grab the curl is wide at the finger and narrows to nothing.
  // Output is premultiplied alpha (opaque page pixels, or black * shadow alpha).
  var FS_APPLE = PREC + [
    'varying vec2 v_p;',
    'uniform sampler2D u_front, u_back;',
    'uniform vec2 u_T, u_n, u_a;',
    'uniform float u_r, u_cone, u_coneLen, u_aspect, u_px, u_underMode;',
    'uniform float u_shadowW, u_shadowA, u_backDim, u_specA, u_foldK;',
    'uniform vec3 u_paper;',
    'const float PI = 3.14159265;',
    'vec3 pageTex(sampler2D s, vec2 p){ return texture2D(s, vec2(p.x, p.y / u_aspect)).rgb; }',
    'float inside(vec2 p){',
    '  float e = min(min(p.x, 1.0 - p.x), min(p.y, u_aspect - p.y));',
    '  return smoothstep(-u_px, u_px, e);',
    '}',
    'vec3 backSide(vec2 q){ return mix(u_paper, pageTex(u_front, q), u_backDim); }',
    'void main(){',
    '  vec2 p = v_p;',
    '  float along = dot(p - u_T, u_a);',
    '  float r = max(u_r * (1.0 - u_cone * smoothstep(0.0, u_coneLen, along)), 0.003);',
    '  float d = dot(p - u_T, u_n);',
    '  vec2 A = p - u_n * d;                      // foot of p on the fold line',
    '  vec3 dest = pageTex(u_back, p);',
    '  vec4 col;',
    '  if (d >= r) {',
    '    float sh = u_shadowA * (1.0 - smoothstep(0.0, u_shadowW, d - r));',
    '    col = mix(vec4(dest * (1.0 - sh), 1.0), vec4(0.0, 0.0, 0.0, sh), u_underMode);',
    '  } else if (d >= 0.0) {',
    '    float theta = asin(clamp(d / r, 0.0, 1.0));',
    '    vec2 pF = A + u_n * (theta * r);          // front arc paper point',
    '    vec2 pB = A + u_n * ((PI - theta) * r);   // back arc paper point (on top)',
    '    float inF = inside(pF), inB = inside(pB);',
    '    vec3 frontCol = pageTex(u_front, pF) * mix(1.0, 0.76 + 0.24 * sin(theta), u_foldK);',
    '    float tb = PI - theta;',
    '    float spec = u_specA * exp(-pow((tb - 0.70 * PI) / (0.13 * PI), 2.0));',
    '    float lit = 0.80 + 0.20 * smoothstep(0.5 * PI, 0.95 * PI, tb) + spec;',
    '    vec3 backCol = backSide(pB) * lit;',
    '    vec4 destSh = mix(vec4(dest * (1.0 - u_shadowA), 1.0), vec4(0.0, 0.0, 0.0, u_shadowA), u_underMode);',
    '    col = mix(destSh, vec4(frontCol, 1.0), inF);',
    '    col = mix(col, vec4(backCol, 1.0), inB);',
    '  } else {',
    '    vec2 pFl = A + u_n * (PI * r - d);',
    '    float inFl = inside(pFl);',
    '    float outD = max(max(-pFl.x, pFl.x - 1.0), max(-pFl.y, pFl.y - u_aspect));',
    '    float sh = 0.7 * u_shadowA * (1.0 - smoothstep(0.0, 0.7 * u_shadowW, outD));',
    '    vec3 flat_ = pageTex(u_front, p) * (1.0 - sh * (1.0 - inFl));',
    '    vec3 flapCol = backSide(pFl) * (1.0 - 0.08 * (1.0 - smoothstep(-0.06, 0.0, d)));',
    '    col = vec4(mix(flat_, flapCol, inFl), 1.0);',
    '  }',
    '  gl_FragColor = col;',
    '}'
  ].join('\n');

  // ----- flat page (idle, the page beneath the leaf, the page it lands on) -----
  // u_flip = 1 when the spine is at this page's RIGHT edge (left page of a spread).
  var FS_BASE = PREC + [
    'varying vec2 v_p;',
    'uniform sampler2D u_tex;',
    'uniform float u_aspect, u_phi, u_foot, u_wedgeA, u_softA, u_flip;',
    'void main(){',
    '  vec3 c = texture2D(u_tex, vec2(v_p.x, v_p.y / u_aspect)).rgb;',
    '  float dist = mix(v_p.x, 1.0 - v_p.x, u_flip);       // distance from the spine',
    '  float s = sin(u_phi);',
    '  float wedge = u_wedgeA * s * (1.0 - smoothstep(0.0, 0.14, dist));',
    '  float soft = u_softA * s * (1.0 - smoothstep(u_foot, u_foot + 0.22, dist))',
    '             * (1.0 - 0.5 * smoothstep(0.0, u_foot + 0.001, dist)) * smoothstep(0.0, 0.04, u_foot);',
    '  c *= 1.0 - clamp(wedge + soft, 0.0, 0.62);',
    '  gl_FragColor = vec4(c, 1.0);',
    '}'
  ].join('\n');

  // ----- hinged, slightly bent leaf with perspective -----
  //
  // Leaf param (u across from the spine, v down). Local hinge angle
  //   ang(u) = phi - b*w(u), b = bend*sin(phi)   (free edge lags the spine)
  //   w(u) = mix(u, u^3, u_prof): linear bend (Naver) or curl concentrated at the
  //   free edge (Apple sheet). Integrating cos/sin of ang along u keeps the paper
  //   length constant (24-step midpoint rule, constant loop bound for WebGL1).
  // World x = u_spine + u_dirx * x(u)  (page units; u_dirx = -1 when the LEFT
  // page turns). Perspective: camera at (u_cam, D) looking down; w = (D - z)/D.
  var VS_LEAF = [
    'attribute vec2 a_uv;',
    'uniform vec4 u_m;',
    'uniform vec2 u_cam;',
    'uniform float u_phi, u_bend, u_aspect, u_D, u_spine, u_dirx, u_prof;',
    'varying vec2 v_uv;',
    'varying float v_ang;',
    'float wgt(float s){ return mix(s, s * s * s, u_prof); }',
    'void main(){',
    '  v_uv = a_uv;',
    '  float b = u_bend * sin(u_phi);',
    '  float x = 0.0, z = 0.0, h = a_uv.x / 24.0;',
    '  for (int i = 0; i < 24; i++) {',
    '    float an = u_phi - b * wgt((float(i) + 0.5) * h);',
    '    x += cos(an) * h; z += sin(an) * h;',
    '  }',
    '  float ang = u_phi - b * wgt(a_uv.x);',
    '  v_ang = ang;',
    '  vec2 P = vec2(u_spine + u_dirx * x, a_uv.y * u_aspect);',
    '  float w = (u_D - z) / u_D;',
    '  vec2 c0 = u_cam * u_m.xy + u_m.zw;                 // projection centre in clip',
    '  vec2 xy = c0 * w + (P - u_cam) * u_m.xy;            // perspective-correct (divide by w later)',
    '  gl_Position = vec4(xy, -z * 0.05 * w, w);',
    '}'
  ].join('\n');

  var FS_LEAF = PREC + [
    'varying vec2 v_uv;',
    'varying float v_ang;',
    'uniform sampler2D u_front, u_back;',
    'uniform float u_phi, u_edgeA, u_dirx, u_amb, u_dif, u_rootK, u_lift;',
    'void main(){',
    '  vec3 n = vec3(-sin(v_ang) * u_dirx, 0.0, cos(v_ang));',
    '  bool front = gl_FrontFacing == (u_dirx > 0.0);          // mirrored winding when the left page turns',
    '  float fu = u_dirx > 0.0 ? v_uv.x : 1.0 - v_uv.x;        // u along the leaf -> texture x of its front',
    '  vec3 tex;',
    '  if (front) { tex = texture2D(u_front, vec2(fu, v_uv.y)).rgb; }',
    '  else { tex = texture2D(u_back, vec2(1.0 - fu, v_uv.y)).rgb; n = -n; }   // verso, right-reading once landed',
    '  vec3 L = normalize(vec3(-0.20, -0.20, 1.0));',
    '  float light = u_amb + u_dif * max(0.0, dot(n, L));',
    '  float s = sin(u_phi);',
    '  light += u_edgeA * s * (smoothstep(0.78, 0.96, v_uv.x) - 1.6 * smoothstep(0.975, 1.0, v_uv.x));',
    '  light -= 0.20 * s * (1.0 - smoothstep(0.0, 0.12, v_uv.x)) * u_rootK;',
    '  gl_FragColor = vec4(tex * light + u_lift * s * max(light, 0.0), 1.0);',   // u_lift: Night pages sheen, 0 by day
    '}'
  ].join('\n');

  var FS_SOLID = PREC + 'uniform vec4 u_color; void main(){ gl_FragColor = u_color; }';

  /* ---- GL helpers ------------------------------------------------- */
  function compile(type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('shader: ' + gl.getShaderInfoLog(s));
    return s;
  }
  function program(vs, fs, attrs, unis) {
    var p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('link: ' + gl.getProgramInfoLog(p));
    var o = { p: p, a: {}, u: {} };
    attrs.forEach(function (n) { o.a[n] = gl.getAttribLocation(p, n); });
    unis.forEach(function (n) { o.u[n] = gl.getUniformLocation(p, n); });
    return o;
  }
  function srcSize(src) {
    return { w: src.naturalWidth || src.width || 0, h: src.naturalHeight || src.height || 0 };
  }
  // one texture per source canvas/image, re-used across frames; LRU-capped
  function texFor(src) {
    if (!src) return null;
    var sz = srcSize(src);
    for (var i = 0; i < texCache.length; i++) {
      var e = texCache[i];
      if (e.src === src) {
        if (e.w !== sz.w || e.h !== sz.h) {           // re-rendered in place (flutter slot upgrade)
          gl.bindTexture(gl.TEXTURE_2D, e.tex);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
          e.w = sz.w; e.h = sz.h;
        }
        texCache.splice(i, 1); texCache.push(e);      // most recently used last
        return e.tex;
      }
    }
    if (sz.w <= 0 || sz.h <= 0) throw new Error('empty page image');
    var max = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    if (sz.w > max || sz.h > max) throw new Error('page image exceeds MAX_TEXTURE_SIZE');
    var t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    texCache.push({ src: src, tex: t, w: sz.w, h: sz.h });
    while (texCache.length > MAX_TEX) { var old = texCache.shift(); gl.deleteTexture(old.tex); }
    return t;
  }
  function releaseTextures(keepList) {
    var keep = keepList || [];
    texCache = texCache.filter(function (e) {
      if (keep.indexOf(e.src) >= 0) return true;
      gl.deleteTexture(e.tex); return false;
    });
  }
  function makeCanvas(w, h, paint) {
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    paint(c.getContext('2d')); return c;
  }

  function buildLeafMesh(cols, rows) {
    var verts = [], idx = [];
    for (var j = 0; j <= rows; j++) for (var i = 0; i <= cols; i++) verts.push(i / cols, j / rows);
    for (j = 0; j < rows; j++) for (i = 0; i < cols; i++) {
      var a = j * (cols + 1) + i, b = a + 1, c = a + cols + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);      // counter-clockwise when the leaf lies flat (front face)
    }
    leafBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, leafBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
    leafIdx = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, leafIdx);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    leafCount = idx.length;
  }

  /* ---- layout ----------------------------------------------------- */
  function ensureSize() {
    var r = canvas.getBoundingClientRect();
    var w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
    var d = Math.min(window.devicePixelRatio || 1, 2);
    if (w !== W || h !== H || d !== dpr || canvas.width !== Math.round(w * d)) {
      W = w; H = h; dpr = d;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    }
    gl.viewport(0, 0, canvas.width, canvas.height);
  }
  // lab layout: fit the page(s) into the canvas
  function layout() {
    ensureSize();
    var cols = spread ? 2 : 1;
    var w = Math.min(W / cols, H / texAspect);
    sp.cols = cols; sp.gap = 0; sp.w = w; sp.h = w * texAspect; sp.aspect = texAspect;
    sp.x = (W - w * cols) / 2; sp.y = (H - sp.h) / 2;
    requestRender();
  }
  // reader layout: one page at its on-screen rect
  function layoutRect(rect) {
    sp.cols = 1; sp.gap = 0; sp.w = rect.width; sp.h = rect.height; sp.aspect = rect.height / rect.width;
    sp.x = rect.left; sp.y = rect.top;
  }
  // reader layout: two pages either side of spineX with a gapPx-wide spine between them
  function layoutSpread(rect, spineX, gapPx) {
    sp.cols = 2; sp.w = rect.width; sp.h = rect.height; sp.aspect = rect.height / rect.width;
    sp.gap = gapPx / rect.width;
    sp.x = spineX - gapPx / 2 - rect.width; sp.y = rect.top;
  }
  // page-local units of the page whose left edge sits `off` page widths from sp.x -> clip
  function mat(off) {
    return [2 * sp.w / W, -2 * sp.w / H, (sp.x + off * sp.w) / W * 2 - 1, 1 - sp.y / H * 2];
  }
  function rightOff() { return 1 + sp.gap; }
  function toSpread(x, y) { return { x: (x - sp.x) / sp.w, y: (y - sp.y) / sp.w }; }
  function smooth(e0, e1, x) { var k = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return k * k * (3 - 2 * k); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  /* ---- Apple-mode geometry ---------------------------------------- */
  // K = grab point on the free edge, L = fold-line distance from K along the normal,
  // ang = tilt of the normal, c = cornerness, dirx = +1 right edge free / -1 left edge free.
  function appleGeom(K, L, ang, c, dirx, radius) {
    var n = { x: dirx * Math.cos(ang), y: Math.sin(ang) };
    var r = radius != null ? radius * smooth(0, 0.08, L)                             // fan: constant roll
                           : params.radius * smooth(0, 0.08, L) * (1 - 0.5 * smooth(0, 0.7, L));
    var cone = params.cone * c * (1 - smooth(0, 0.6, L));
    var T = { x: K.x - n.x * L, y: K.y - n.y * L };
    var a = { x: -n.y, y: n.x };
    if ((K.y > sp.aspect / 2 && a.y > 0) || (K.y <= sp.aspect / 2 && a.y < 0)) { a.x = -a.x; a.y = -a.y; }
    return { n: n, T: T, a: a, r: r, cone: cone };
  }
  // grab point from where the finger touched the free edge (yl in page units)
  function appleGrab(yl, dirx) {
    // Grab point follows the finger's start y: corners give the diagonal corner
    // curl, the middle of the edge gives a straight lift. (Owner tried
    // corner-only on 9/12 and asked for the mid-edge grab back.)
    var cn = Math.abs(yl - sp.aspect / 2) / (sp.aspect / 2);
    var c = smooth(0.30, 0.85, cn);
    var cornerY = yl > sp.aspect / 2 ? sp.aspect : 0;
    return { K: { x: dirx > 0 ? 1 : 0, y: yl + (cornerY - yl) * c }, c: c };
  }
  // tilt for a corner grab: the corner is pulled toward the finger's y (capped ~42 deg),
  // relaxing toward vertical as the fold travels
  function appleTilt(fingerY, L, K, c) {
    if (L < 1e-4 || c <= 0) return 0;
    var f = smooth(0, 0.05, L) * (0.9 - 0.6 * smooth(0, 0.7, L)) * c;
    var dy = (fingerY - K.y) * f;
    var cap = 2 * L * 0.9;
    dy = clamp(dy, -cap, cap);
    return clamp(Math.atan2(-dy, 2 * L), -0.75, 0.75);
  }

  /* ---- leaf geometry ------------------------------------------------ */
  function leafLook(m) {
    return m === 'naver'
      ? { D: params.persp, bend: params.bend, prof: 0, amb: 0.68, dif: 0.32 }
      : { D: 40, bend: params.edgeBend, prof: 1, amb: 0.86, dif: 0.14 };
  }
  // ground extent of the leaf on the side it lifts from (near) and lands on (far), page widths
  function leafFeet(phi, look) {
    var b = look.bend * Math.sin(phi), mx = 0, mn = 0, x = 0, h = 1 / 24;
    for (var i = 0; i < 24; i++) {
      var sm = (i + 0.5) * h, w = sm + (sm * sm * sm - sm) * look.prof;
      x += Math.cos(phi - b * w) * h;
      if (x > mx) mx = x; if (x < mn) mn = x;
    }
    return { near: mx, far: -mn };
  }

  /* ---- draw primitives ---------------------------------------------- */
  function beginDraw() {
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    if (alphaMode) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }   // premultiplied
    else gl.disable(gl.BLEND);
  }
  function clearAll() {
    ensureSize();
    if (alphaMode) gl.clearColor(0, 0, 0, 0); else gl.clearColor(0.067, 0.067, 0.067, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  }
  function bindQuad(P, x0, x1) {
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([x0, 0, x1, 0, x0, sp.aspect, x1, sp.aspect]), gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(P.a.a_p);
    gl.vertexAttribPointer(P.a.a_p, 2, gl.FLOAT, false, 0, 0);
  }
  function drawFlat(src, off, phi, foot, flip, shScale) {
    var P = progs.base;
    gl.useProgram(P.p);
    bindQuad(P, 0, 1);
    gl.uniform4fv(P.u.u_m, mat(off));
    gl.uniform1f(P.u.u_aspect, sp.aspect);
    gl.uniform1f(P.u.u_phi, phi || 0);
    gl.uniform1f(P.u.u_foot, foot || 0);
    gl.uniform1f(P.u.u_flip, flip || 0);
    var ks = shScale == null ? 1 : shScale;               // shadow fade-in (1 = the 4.6 strength)
    gl.uniform1f(P.u.u_wedgeA, params.wedgeA * ks);
    gl.uniform1f(P.u.u_softA, params.softA * ks);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texFor(src)); gl.uniform1i(P.u.u_tex, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  // spine: 2 px line (lab, gap 0) or Flippy's 6 px gradient across the gap (reader spread)
  // part: 'strip' = the dark gutter strip, 'glow' = the soft shading on the pages beside it, undefined = both.
  // v4.6 (#66): in a spread turn the strip is drawn AFTER the leaf, so the seam keeps its
  // full width no matter where the sheet's root sits - the root vanishes into the gutter.
  function drawSpine(part) {
    if (sp.gap > 0) {
      var P = progs.base;
      if (part !== 'glow') {
      gl.useProgram(P.p);
      if (night) {
        // 5.1 Night pages (owner's iPad 11/4: the seam vanished on every turn). The day strip below samples the
        // texture at x 1..1+gap, past its right edge, so it is one flat near-black tone (5/255): a seam on white
        // paper, nothing on black. At night, stretch the quad's 0..1 across the gap so the gradient itself shows,
        // the same tones as the resting DOM spine (its gradient over black, 5-35/255).
        bindQuad(P, 0, 1);
        var m = mat(1); m[0] *= sp.gap;
        gl.uniform4fv(P.u.u_m, m);
      } else {
      bindQuad(P, 1, 1 + sp.gap);
      gl.uniform4fv(P.u.u_m, mat(0));
      }
      gl.uniform1f(P.u.u_aspect, sp.aspect);
      gl.uniform1f(P.u.u_phi, 0); gl.uniform1f(P.u.u_foot, 0); gl.uniform1f(P.u.u_flip, 0);
      gl.uniform1f(P.u.u_wedgeA, 0); gl.uniform1f(P.u.u_softA, 0);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texFor(night ? spineNightSrc : spineSrc)); gl.uniform1i(P.u.u_tex, 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      if (part === 'strip') { beginDraw(); return; }
      // v4.6 (#66, owner's iPad note): the DOM spine also has a 15 px glow
      // (box-shadow 0 0 15px rgba(0,0,0,.4)) that this overlay was covering with
      // flat page texture, so the seam read thinner for the WHOLE turn and widened
      // back when the DOM returned. Paint the same glow here: soft bands fading
      // out over 15 CSS px on each side of the strip.
      // 5.2: the glow is 2.5 x the spine's width (15 px beside the reader's 6 px), so it grows with the spine when the
      // reader is zoomed (full screen's 120%): same 15 px at 100%.
      var L = progs.line, glowW = 2.5 * sp.gap, steps = 8;
      gl.useProgram(L.p);
      gl.uniform4fv(L.u.u_m, mat(0));
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      for (var i = 0; i < steps; i++) {
        var k = 1 - i / steps, a = 0.08 * k * k;           // quadratic falloff; 0.08 peak measured against the DOM box-shadow (harness profile 9/19: 235-249 of 255 over 15 px)
        var w0 = glowW * i / steps, w1 = glowW * (i + 1) / steps;
        gl.uniform4f(L.u.u_color, 0, 0, 0, a);
        bindQuad(L, 1 - w1, 1 - w0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        bindQuad(L, 1 + sp.gap + w0, 1 + sp.gap + w1); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      beginDraw();
      return;
    }
    var L = progs.line, wpx = 2 / sp.w;
    gl.useProgram(L.p);
    bindQuad(L, 1 - wpx / 2, 1 + wpx / 2);
    gl.uniform4fv(L.u.u_m, mat(0));
    gl.uniform4f(L.u.u_color, 0, 0, 0, 0.5);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    beginDraw();
  }

  // fr = { K, L, ang, c, dirx, off, front, under, underMode ('tex'|'clear'), shadowK (fade-in 0..1; omitted = 4.6 strength) }
  function renderApple(fr) {
    var g = appleGeom(fr.K, fr.L, fr.ang, fr.c, fr.dirx, fr.radius), P = progs.apple;
    var shK = fr.shadowK == null ? 1 : fr.shadowK, shA = fr.shadowK == null ? 1 : params.shadowGain * shK;
    gl.useProgram(P.p);
    bindQuad(P, 0, 1);
    gl.uniform4fv(P.u.u_m, mat(fr.off || 0));
    gl.uniform2f(P.u.u_T, g.T.x, g.T.y);
    gl.uniform2f(P.u.u_n, g.n.x, g.n.y);
    gl.uniform2f(P.u.u_a, g.a.x, g.a.y);
    gl.uniform1f(P.u.u_r, g.r);
    gl.uniform1f(P.u.u_cone, g.cone);
    gl.uniform1f(P.u.u_coneLen, sp.aspect * 0.9);
    gl.uniform1f(P.u.u_aspect, sp.aspect);
    gl.uniform1f(P.u.u_px, 1 / (sp.w * dpr));
    gl.uniform1f(P.u.u_underMode, fr.underMode === 'clear' ? 1 : 0);
    gl.uniform1f(P.u.u_shadowW, params.shadowW);
    gl.uniform1f(P.u.u_shadowA, params.shadowA * shA);
    gl.uniform1f(P.u.u_foldK, shK);
    gl.uniform1f(P.u.u_backDim, params.backDim);
    gl.uniform1f(P.u.u_specA, params.specA);
    if (night) gl.uniform3f(P.u.u_paper, 0.10, 0.10, 0.11);
    else gl.uniform3f(P.u.u_paper, 0.93, 0.92, 0.90);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texFor(fr.front)); gl.uniform1i(P.u.u_front, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texFor(fr.under || blank())); gl.uniform1i(P.u.u_back, 1);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  // fr = { phi, dirx, look, front, back, under, stay, spread, leftEmpty, rightEmpty, base (draw the flat pages), spine,
  //        shadowK (fade-in 0..1; omitted = 4.6 strength) }
  function renderLeaf(fr) {
    var phi = fr.phi, look = fr.look, feet = leafFeet(phi, look);
    var shK = fr.shadowK == null ? 1 : fr.shadowK, shA = fr.shadowK == null ? 1 : params.shadowGain * shK;
    var spine, cam;
    if (fr.spread) {
      if (fr.base) {
        var leftSrc = fr.dirx > 0 ? fr.stay : fr.under, rightSrc = fr.dirx > 0 ? fr.under : fr.stay;
        if (leftSrc || !fr.leftEmpty) drawFlat(leftSrc || blank(), 0, phi, fr.dirx > 0 ? feet.far : feet.near, 1, shA);
        if (rightSrc || !fr.rightEmpty) drawFlat(rightSrc || blank(), rightOff(), phi, fr.dirx > 0 ? feet.near : feet.far, 0, shA);
      }
      if (fr.spine) drawSpine('glow');
      // v4.6 (#66, root cause): the leaf's hinge sat at the CENTRE of the gutter, so the
      // sheet's texture began gap/2 inside the strip at phi=0 and landed gap/2 inside it at
      // phi=PI - the seam read half as wide for the whole turn and snapped back when the DOM
      // spread returned. Hinge the leaf at the page's own inner edge instead and let the
      // root slide across the gutter with phi: the sheet starts exactly on the turning
      // page's rect and lands exactly on the destination page's rect. Camera stays centred.
      var hp = Math.min(1, Math.max(0, phi / PI));
      spine = 1 + sp.gap * (fr.dirx > 0 ? 1 - hp : hp); cam = [1 + sp.gap / 2, sp.aspect / 2];
    } else {
      if (fr.base) drawFlat(fr.under || blank(), 0, phi, feet.near, 0, shA);
      spine = 0; cam = [0.35, sp.aspect / 2];
    }
    var P = progs.leaf;
    gl.useProgram(P.p);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    gl.bindBuffer(gl.ARRAY_BUFFER, leafBuf);
    gl.enableVertexAttribArray(P.a.a_uv);
    gl.vertexAttribPointer(P.a.a_uv, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, leafIdx);
    gl.uniform4fv(P.u.u_m, mat(0));
    gl.uniform2f(P.u.u_cam, cam[0], cam[1]);
    gl.uniform1f(P.u.u_phi, phi);
    gl.uniform1f(P.u.u_bend, look.bend);
    gl.uniform1f(P.u.u_aspect, sp.aspect);
    gl.uniform1f(P.u.u_D, look.D);
    gl.uniform1f(P.u.u_spine, spine);
    gl.uniform1f(P.u.u_dirx, fr.dirx);
    gl.uniform1f(P.u.u_prof, look.prof);
    gl.uniform1f(P.u.u_edgeA, params.edgeA);
    gl.uniform1f(P.u.u_rootK, shK);
    gl.uniform1f(P.u.u_lift, night ? 0.13 : 0.0);   // a black leaf on black paper needs something to catch the light
    gl.uniform1f(P.u.u_amb, look.amb);
    gl.uniform1f(P.u.u_dif, look.dif);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texFor(fr.front)); gl.uniform1i(P.u.u_front, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texFor(fr.back || blank())); gl.uniform1i(P.u.u_back, 1);
    gl.drawElements(gl.TRIANGLES, leafCount, gl.UNSIGNED_SHORT, 0);
    gl.disable(gl.DEPTH_TEST);
    if (fr.spread && fr.spine) drawSpine('strip');   // v4.6 (#66): gutter strip on top of the sheet's root
  }

  /* =================================================================
   *  READER API — one frame from caller-owned state
   * ================================================================= */
  // spec: { spread, mode, progress (0..1), dir ('next' = right side turns left, 'prev' = left side turns right),
  //         mirror (phone only: right-to-left reading — the identical turn mirrored, free edge on the left),
  //         rect (turning page's on-screen rect: left/top/width/height, CSS px),
  //         front, back (verso), under (revealed beneath), stay (static facing page),
  //         underMode 'tex'|'white'|'clear' (phone), leftEmpty/rightEmpty (spread: draw nothing there),
  //         spineX, gapPx (spread), grabY (0..1 down the page), fingerY (CSS px, optional) }
  //   Drag feel:  spec.finger = |finger x - grab x| in page widths, spec.phase = 'drag' | 'anim'
  //   (Classic's release/tap animation running), spec.target = 'complete' | 'back'.
  //   During 'drag' the fold follows the FINGER (dragFull / spreadDragFull); during 'anim' v2
  //   runs its own settleMs ease-out to the landed pose and defers hide() until it lands, so
  //   the turn breathes even though Classic's progress saturates at 45% of the screen.
  //   Without spec.finger (older callers) the fold follows spec.progress directly.
  function easeOut(k) { return 1 - Math.pow(1 - k, 3); }
  // Fraction of the finger's remaining room used (0..1): forward drags have the room from the
  // grab x to the LEFT screen edge, backward drags to the RIGHT edge — so a swipe that starts
  // mid-screen still completes at the edge. Legacy callers (no startX) use page-width travel.
  function roomFrac(spec) {
    if (spec.startX != null && spec.fingerX != null && spec.screenW) {
      var fwd = spec.dir !== 'prev';
      // v4.5.1: spec.mirror (RTL) flips the whole turn, so a forward drag travels
      // to the RIGHT edge there and a backward one to the left.
      var toLeft = fwd !== !!spec.mirror;
      var room = toLeft ? spec.startX : spec.screenW - spec.startX;
      var moved = toLeft ? spec.startX - spec.fingerX : spec.fingerX - spec.startX;
      return room > 1 ? clamp(moved / room, 0, 1) : 1;
    }
    if (spec.finger == null) return null;
    return clamp(spec.finger / (spec.spread ? params.spreadDragFull : params.dragFull), 0, 1);
  }
  // lift ramp 0..1 for the current drag (80 ms from recognition); keeps frames coming while ramping
  function liftRamp(spec) {
    var key = spec.dir + '|' + Math.round(spec.startX || 0);
    if (dragKey !== key || (spec.front !== (lastSpec && lastSpec.front))) { dragKey = key; dragT0 = performance.now(); }
    var k = clamp((performance.now() - dragT0) / params.liftMs, 0, 1);
    if (k < 1 && !liftRaf) liftRaf = requestAnimationFrame(function () { liftRaf = 0; if (lastSpec && lastSpec.phase !== 'anim') renderReaderFrame(lastSpec); });
    return k;
  }
  // phone fold travel 0..1 and spread hinge angle for a drag pose (u = room fraction, ramp = lift ramp)
  function poseT(u, ramp) { return params.lift * ramp + (1 - params.lift) * clamp(u / params.finish, 0, 1); }
  function posePhi(u, ramp) {
    var lc = (1 - Math.cos(params.lift * PI * ramp)) / 2;              // lift in the free-edge (cos) domain
    return Math.acos(1 - 2 * (lc + (1 - lc) * clamp(u / params.finish, 0, 1)));
  }
  // Shadow fade-in 0..1 from turn progress t (0 = the turn's start, 1 = landed). Phone: fold travel
  // L / L_END (forward) or 1 - L / L_END (backward); spread: the free edge's travel (1 - cos phi) / 2.
  // Both are linear in the finger's travel, so the fade tracks the finger.
  function shadowRamp(t) { return params.shadowIn > 0 ? smooth(0, params.shadowIn, t) : 1; }
  function settleValue(spec, fromDefault, to, full) {
    if (!(settle && settle.front === spec.front && settle.dir === spec.dir && settle.to === to)) {
      var same = lastPose && lastPose.front === spec.front && lastPose.dir === spec.dir;
      var from = same ? lastPose.value : fromDefault;
      settle = { front: spec.front, dir: spec.dir, to: to, from: from, t0: performance.now(),
        // settleMs for a long glide; shorter when little travel is left (floor 30%) so a page
        // released near the far edge does not crawl the last few percent
        dur: params.settleMs * clamp(2 * Math.abs(to - from) / full, 0.3, 1), ang0: same ? lastPose.ang : 0 };
      if (!settleRaf) settleRaf = requestAnimationFrame(settleTick);
    }
    settle.spec = spec;
    var k = clamp((performance.now() - settle.t0) / settle.dur, 0, 1);
    settle.k = k;
    return settle.from + (settle.to - settle.from) * easeOut(k);
  }
  function settleTick() {
    settleRaf = 0;
    if (!settle) return;
    renderReaderFrame(settle.spec);
    if (settle && settle.k >= 1) { settle = null; if (hidePending) hide(); return; }
    if (settle) settleRaf = requestAnimationFrame(settleTick);
  }
  function cancelSettle() { settle = null; if (settleRaf) { cancelAnimationFrame(settleRaf); settleRaf = 0; } }

  function drawFrame(spec) {              // reader entry: a fresh frame cancels any pending hide
    hidePending = false;
    return renderReaderFrame(spec);
  }
  function renderReaderFrame(spec) {
    if (!gl || lost) return false;
    show();
    clearAll();
    beginDraw();
    var p = clamp(spec.progress, 0, 1);
    var anim = spec.phase === 'anim';
    if (!anim) cancelSettle();
    lastSpec = spec;
    // v4.6 (#66): frames drawn AFTER the reader has already switched its DOM to the
    // destination (hide() called, settle still landing) draw ONLY the moving sheet on a
    // transparent ground — no base pages, no GL spine. The DOM spread (with its own
    // spine + shadows) shows through, so the seam never changes width or position
    // while the leaf lands, and nothing "snaps" when the overlay finally goes. The
    // first tail frame keeps the base: the reader restores its DOM one rAF later.
    var tailClear = !!(spec.tail && (spec._tailFrames = (spec._tailFrames || 0) + 1) > 1);
    if (spec.spread) {
      layoutSpread(spec.rect, spec.spineX, spec.gapPx || 0);
      var dirx = spec.dir === 'prev' ? -1 : 1;
      var u = roomFrac(spec);
      var phiDrag = u == null ? PI * (1 - Math.pow(1 - p, 2)) : posePhi(u, anim ? 1 : liftRamp(spec));
      var phi = anim ? settleValue(spec, u == null ? phiDrag : posePhi(0, 1), spec.target === 'back' ? 0 : PI, PI) : phiDrag;
      lastPose = { front: spec.front, dir: spec.dir, value: phi, ang: 0 };
      renderLeaf({
        phi: phi, dirx: dirx, look: leafLook(spec.mode || 'naver'),
        front: spec.front, back: spec.back, under: spec.under, stay: spec.stay,
        spread: true, leftEmpty: !!spec.leftEmpty, rightEmpty: !!spec.rightEmpty, base: !tailClear, spine: !tailClear,
        shadowK: shadowRamp((1 - Math.cos(phi)) / 2)
      });
      return true;
    }
    layoutRect(spec.rect);
    var rev = spec.dir === 'prev';                          // previous page un-turning from the left
    // v4.5.1: spec.mirror = right-to-left reading. The SAME turn, mirrored: the free
    // edge is the left one (dirx -1), so a forward turn lifts the page from the left
    // and carries it right, and a backward turn un-turns from the right. Nothing
    // else changes — grab, tilt, shadow and cadence are the LTR ones, mirrored.
    var dirx = spec.mirror ? -1 : 1;
    var uf = roomFrac(spec);
    var T = uf == null ? p : poseT(uf, anim ? 1 : liftRamp(spec));
    var LDrag = rev ? L_END * (1 - T) : L_END * T;
    var L, ang = 0;
    var grab = appleGrab(clamp((spec.grabY == null ? 0.5 : spec.grabY) * sp.aspect, 0, sp.aspect), dirx);
    if (anim) {
      var Lto = (spec.target === 'back') === rev ? L_END : 0;
      var T0 = uf == null ? p : poseT(0, 1);                // a tap plays lift -> full
      L = settleValue(spec, rev ? L_END * (1 - T0) : L_END * T0, Lto, L_END);
      ang = settle ? settle.ang0 * (1 - easeOut(settle.k)) : 0;
    } else {
      L = LDrag;
      if (spec.fingerY != null) ang = appleTilt(clamp(toSpread(0, spec.fingerY).y, 0, sp.aspect), L, grab.K, grab.c);
    }
    lastPose = { front: spec.front, dir: spec.dir, value: L, ang: ang };
    renderApple({
      K: grab.K, L: L, ang: ang, c: grab.c, dirx: dirx, off: 0,
      front: spec.front || blank(),                       // sheet not captured yet: blank paper
      under: (tailClear || spec.underMode === 'clear') ? null : (spec.under || blank()),
      underMode: (tailClear || spec.underMode === 'clear') ? 'clear' : 'tex',
      shadowK: shadowRamp(rev ? 1 - L / L_END : L / L_END)
    });
    return true;
  }

  // One curl of a fan (scrubber flutter). Draws ONLY the turning page on a transparent
  // ground — the live page beneath the overlay shows through. Call clear() first, then
  // drawStatic once per curl, oldest first.
  function drawStatic(progress, dir, o) {
    if (!gl || lost) return false;
    cancelSettle(); hidePending = false;
    show();
    beginDraw();
    var p = clamp(progress, 0, 1);
    if (o.spread) {
      layoutSpread(o.rect, o.spineX, o.gapPx || 0);
      renderLeaf({
        phi: PI * (1 - Math.pow(1 - p, 2)), dirx: dir === 'prev' ? -1 : 1, look: leafLook(o.mode || 'naver'),
        front: o.img, back: o.back || o.img, spread: true, base: false, spine: true
      });
      return true;
    }
    layoutRect(o.rect);
    // Phone fan (owner's call): both directions are flat sheets LANDING on top of one another —
    // no page lifts. Backward lands from the left edge rightward; forward is its exact mirror:
    // the same geometry with the free edge on the LEFT, so the sheet comes in from the right and
    // lands leftward. Same cadence (L_FAN, see above). The drag curl keeps its own mapping.
    var dirx = dir === 'prev' ? 1 : -1;
    var L = L_FAN * (1 - p);
    var grab = appleGrab(sp.aspect / 2, dirx);
    renderApple({ K: grab.K, L: L, ang: 0, c: grab.c, dirx: dirx, off: 0, front: o.img, under: null, underMode: 'clear', radius: params.fanRadius });
    return true;
  }
  function clear() { if (!gl || lost) return; cancelSettle(); hidePending = false; show(); clearAll(); }
  function show() { if (canvas && !canvas.classList.contains('active')) canvas.classList.add('active'); ensureSize(); }
  // hide(): deferred while a release settle is still landing (the reader's Classic timers may
  // finish before v2's settleMs); hide(true) forces it.
  function hide(force, opts) {
    if (!canvas) return;
    if (settle && !force) { hidePending = true; return; }
    // Classic completes instantly when its progress already saturated (drag past 45% of the
    // screen), so no animation frame ever reaches us: settle from the last drawn pose now.
    if (!force && lastPose && lastSpec) {
      var target = (opts && opts.target) || 'complete';
      var rev = lastSpec.dir === 'prev';
      var to = lastSpec.spread ? (target === 'back' ? 0 : PI) : ((target === 'back') === rev ? L_END : 0);
      if (Math.abs(lastPose.value - to) > 0.02) {
        var sp2 = {}; for (var k in lastSpec) sp2[k] = lastSpec[k];
        sp2.phase = 'anim'; sp2.target = target; sp2.tail = true; sp2._tailFrames = 0;
        renderReaderFrame(sp2);
        hidePending = true;
        return;
      }
    }
    cancelSettle(); hidePending = false; lastPose = null; lastSpec = null; dragKey = null;
    if (gl && !lost) { try { clearAll(); releaseTextures([whiteSrc, blackSrc, spineSrc, spineNightSrc]); } catch (e) {} }
    canvas.classList.remove('active');
  }

  /* =================================================================
   *  LAB gesture model (self-driven progress)
   * ================================================================= */
  function requestRender() {
    dirty = true;
    if (!raf) raf = requestAnimationFrame(frame);
  }
  function frame(now) {
    raf = 0;
    if (st.anim) stepAnim(now);
    var lifting = st.active && (now - st.t0) < params.liftMs;
    if (lifting) applyDrag();
    if (dirty) { dirty = false; render(); }
    if (st.anim || lifting) raf = requestAnimationFrame(frame);
  }
  function leafMode() { return spread || mode === 'naver'; }

  function render() {
    if (!gl || lost) return;
    clearAll();
    beginDraw();
    var turning = (st.active || !!st.anim) && tp.front && tp.back;
    if (!turning) {
      var a = idle[0] || tp.front, b = idle[1] || tp.back;
      if (a) drawFlat(a, 0);
      if (spread && b) drawFlat(b, rightOff());
      if (spread) drawSpine();
      return;
    }
    if (leafMode()) {
      renderLeaf({ phi: st.phi, dirx: st.dirx, look: leafLook(mode), front: tp.front, back: tp.back, under: tp.under,
        stay: tp.stay, spread: spread, leftEmpty: false, rightEmpty: false, base: true, spine: spread,
        shadowK: shadowRamp((1 - Math.cos(st.phi)) / 2) });
    } else {
      renderApple({ K: st.K, L: st.L, ang: st.ang, c: st.c, dirx: 1, off: 0, front: tp.front, under: tp.under, underMode: 'tex',
        shadowK: shadowRamp(st.rev ? 1 - st.L / L_END : st.L / L_END) });
    }
  }

  function easeOutCubic(x) { return 1 - Math.pow(1 - x, 3); }
  function stepAnim(now) {
    var a = st.anim, k = Math.min(1, (now - a.t0) / a.dur), e = easeOutCubic(k);
    if (a.kind === 'curl') {
      st.L = a.from + (a.to - a.from) * e;
      st.ang = a.angFrom * (1 - e);
    } else {
      st.phi = a.from + (a.to - a.from) * e;
    }
    dirty = true;
    if (k >= 1) {
      st.anim = null;
      if (typeof M.onDone === 'function') M.onDone(a.result, st.dir);
    }
  }

  function begin(x, y, dir) {
    var p = toSpread(x, y);
    var yl = clamp(p.y, 0, sp.aspect);
    st.active = true;
    st.dir = dir || (x > W / 2 ? 1 : -1);
    st.rev = !spread && st.dir < 0;
    st.dirx = (spread && st.dir < 0) ? -1 : 1;
    st.startX = x; st.startY = y; st.curX = x; st.curY = y;
    st.roomPx = Math.max(1, st.dir > 0 ? x : W - x);
    st.t0 = performance.now();
    var g = appleGrab(yl, st.dirx);
    st.c = g.c; st.K = g.K;
    st.L = st.rev ? L_END : 0; st.ang = 0;
    st.phi = st.rev ? PI : 0;
  }
  function drag(x, y, dir) {
    if (st.anim) return;
    if (!st.active) begin(x, y, dir);
    st.curX = x; st.curY = y;
    applyDrag();
    requestRender();
  }
  // lab pose from the finger: lift ramp + fraction of the remaining room (same maths as the reader)
  function applyDrag() {
    var yl = clamp(toSpread(st.curX, st.curY).y, 0, sp.aspect);
    var u = clamp(st.dir * (st.startX - st.curX) / st.roomPx, 0, 1);
    var ramp = clamp((performance.now() - st.t0) / params.liftMs, 0, 1);
    if (!leafMode()) {
      var T = poseT(u, ramp);
      st.L = st.rev ? L_END * (1 - T) : L_END * T;
      st.ang = appleTilt(yl, st.L, st.K, st.c);
    } else {
      st.phi = st.rev ? PI - posePhi(u, ramp) : posePhi(u, ramp);
    }
    dirty = true;
  }
  function release() {
    if (!st.active) return;
    st.active = false;
    var travel = Math.max(0, st.dir * (st.startX - st.curX) / sp.w);
    var complete = travel >= params.threshold;
    var a = { t0: performance.now(), dur: params.snapMs, result: complete ? 'turned' : 'back' };
    if (!leafMode()) { a.kind = 'curl'; a.from = st.L; a.to = (complete !== st.rev) ? L_END : 0; a.angFrom = st.ang; }
    else { a.kind = 'leaf'; a.from = st.phi; a.to = (complete !== st.rev) ? PI : 0; }
    st.anim = a;
    requestRender();
  }
  function turn(dir) {
    if (st.anim) return;
    dir = dir < 0 ? -1 : 1;
    var ex = dir > 0 ? sp.x + sp.w * (sp.cols + sp.gap) - 1 : sp.x + 1;
    begin(ex, sp.y + sp.h / 2, dir);
    st.active = false;
    st.t0 -= params.liftMs; applyDrag();                     // start from the lift pose, play lift -> full
    var a = { t0: performance.now(), dur: params.snapMs * 1.4, result: 'turned' };
    if (!leafMode()) { a.kind = 'curl'; a.from = st.L; a.to = st.rev ? 0 : L_END; a.angFrom = 0; }
    else { a.kind = 'leaf'; a.from = st.phi; a.to = st.rev ? 0 : PI; }
    st.anim = a;
    requestRender();
  }
  function reset() {
    st.active = false; st.anim = null; st.dir = 1; st.rev = false; st.dirx = 1; st.L = 0; st.ang = 0; st.phi = 0;
    requestRender();
  }
  function setPages(front, back, under, stay) {
    tp.front = front; tp.back = back; tp.under = under || back; tp.stay = stay || null;
    if (front) texAspect = front.height / front.width;
    if (!gl || lost) return;
    releaseTextures([tp.front, tp.back, tp.under, tp.stay, idle[0], idle[1], whiteSrc, blackSrc, spineSrc, spineNightSrc]);
    layout();
  }
  function setIdle(a, b) {
    idle[0] = a || null; idle[1] = b || null;
    if (a) texAspect = a.height / a.width;
    if (!gl || lost) return;
    releaseTextures([tp.front, tp.back, tp.under, tp.stay, idle[0], idle[1], whiteSrc, blackSrc, spineSrc, spineNightSrc]);
    layout();
  }

  /* ---- init --------------------------------------------------------- */
  function setup() {
    progs.apple = program(VS_PAGE, FS_APPLE, ['a_p'],
      ['u_m', 'u_front', 'u_back', 'u_T', 'u_n', 'u_a', 'u_r', 'u_cone', 'u_coneLen', 'u_aspect', 'u_px', 'u_underMode',
       'u_shadowW', 'u_shadowA', 'u_backDim', 'u_specA', 'u_paper', 'u_foldK']);
    progs.base = program(VS_PAGE, FS_BASE, ['a_p'], ['u_m', 'u_tex', 'u_aspect', 'u_phi', 'u_foot', 'u_wedgeA', 'u_softA', 'u_flip']);
    progs.leaf = program(VS_LEAF, FS_LEAF, ['a_uv'],
      ['u_m', 'u_cam', 'u_phi', 'u_bend', 'u_aspect', 'u_D', 'u_spine', 'u_dirx', 'u_prof', 'u_front', 'u_back', 'u_edgeA', 'u_amb', 'u_dif', 'u_rootK', 'u_lift']);
    progs.line = program(VS_PAGE, FS_SOLID, ['a_p'], ['u_m', 'u_color']);
    quadBuf = gl.createBuffer();
    buildLeafMesh(64, 4);
    texCache = [];
    whiteSrc = makeCanvas(2, 2, function (g) { g.fillStyle = '#fff'; g.fillRect(0, 0, 2, 2); });
    blackSrc = makeCanvas(2, 2, function (g) { g.fillStyle = '#000'; g.fillRect(0, 0, 2, 2); });
    // Flippy's 6 px spine gradient (renderSpreadPageCurl), as a 6x2 strip
    spineSrc = makeCanvas(6, 2, function (g) {
      var gr = g.createLinearGradient(0, 0, 6, 0);
      gr.addColorStop(0, 'rgba(0,0,0,0.4)'); gr.addColorStop(0.3, 'rgba(40,40,40,0.8)'); gr.addColorStop(0.5, 'rgba(60,60,60,0.6)');
      gr.addColorStop(0.7, 'rgba(40,40,40,0.8)'); gr.addColorStop(1, 'rgba(0,0,0,0.4)');
      g.fillStyle = '#000'; g.fillRect(0, 0, 6, 2);        // over black so the alpha stops become the on-screen tones
      g.fillStyle = gr; g.fillRect(0, 0, 6, 2);
    });
    // Night: the same CSS gradient over black (what .spread-spine shows on black paper), 24 texels wide so the
    // stretched strip stays smooth at any DPR. Its glow stays black, like the DOM's box-shadow (invisible on black).
    spineNightSrc = makeCanvas(24, 2, function (g) {
      var gr = g.createLinearGradient(0, 0, 24, 0);
      gr.addColorStop(0, 'rgba(0,0,0,0.4)'); gr.addColorStop(0.3, 'rgba(40,40,40,0.8)'); gr.addColorStop(0.5, 'rgba(60,60,60,0.6)');
      gr.addColorStop(0.7, 'rgba(40,40,40,0.8)'); gr.addColorStop(1, 'rgba(0,0,0,0.4)');
      g.fillStyle = '#000'; g.fillRect(0, 0, 24, 2);
      g.fillStyle = gr; g.fillRect(0, 0, 24, 2);
    });
  }
  function init(cv, opts) {
    opts = opts || {};
    canvas = cv;
    mode = opts.mode || 'apple';
    alphaMode = !!opts.alpha;
    gl = canvas.getContext('webgl', { alpha: alphaMode, antialias: true, depth: true, premultipliedAlpha: true,
      preserveDrawingBuffer: false, powerPreference: 'high-performance' })
      || canvas.getContext('experimental-webgl');
    if (!gl) throw new Error('WebGL1 unavailable');
    canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); lost = true; M.ok = false; }, false);
    canvas.addEventListener('webglcontextrestored', function () { lost = false; M.ok = true; setup(); requestRender(); }, false);
    setup();
    M.ok = true;
    if (!alphaMode) {
      window.addEventListener('resize', layout);
      var r = canvas.getBoundingClientRect();
      spread = (typeof opts.spread === 'boolean') ? opts.spread : r.width >= 700;
      layout();
    } else {
      spread = !!opts.spread;
    }
    return M;
  }

  M.init = init; M.setPages = setPages; M.setIdle = setIdle; M.drag = drag; M.release = release; M.turn = turn; M.reset = reset;
  M.drawFrame = drawFrame; M.drawStatic = drawStatic; M.clear = clear; M.show = show; M.hide = hide;
  M._dbg = function () { return { settle: settle ? { to: settle.to, from: settle.from, k: settle.k } : null, lastPose: lastPose ? { value: lastPose.value, dir: lastPose.dir } : null, lastSpec: lastSpec ? { spread: lastSpec.spread, dir: lastSpec.dir, phase: lastSpec.phase } : null, hidePending: hidePending, dragKey: dragKey, sinceLift: Math.round(performance.now() - dragT0), lift: params.lift }; };
  M.isTurning = function () { return st.active || !!st.anim; };
  M.setNight = function (on) { night = !!on; };
  M.state = st;
  Object.defineProperty(M, 'mode', {
    get: function () { return mode; },
    set: function (v) { mode = v === 'naver' ? 'naver' : 'apple'; reset(); }
  });
  Object.defineProperty(M, 'spread', {
    get: function () { return spread; },
    set: function (v) { spread = !!v; reset(); if (!alphaMode) layout(); }
  });
  return M;
})();
