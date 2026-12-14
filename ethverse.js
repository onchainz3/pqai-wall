/* PQAI27 · Ethverse
   Our poster/patch thumbnails float in a depth field and settle into the Ethereum
   diamond — a dense, sharp "core" mosaic tracing the shape, plus a much larger,
   smaller, blurrier "dust" layer that fades outward into the black, for the kind
   of depth-of-field feel in vadimcarazan.com's floating-image portrait (rebuilt
   here on a single <canvas>, no WebGL, since DOM nodes don't scale to this count).
*/
(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = s => document.querySelector(s);
  const cv = $('#ethverseCanvas'), ctx = cv.getContext('2d');
  const hint = $('#hint');
  const dpr = Math.min(2, devicePixelRatio || 1);

  /* ---------- 1. the Ethereum diamond as 6 shaded facets, in ONE continuous silhouette —
     apex, out to the corners, tapering down to a single bottom tip (no separate second
     diamond: proportions below are measured off the real multi-facet mark, apex-to-apex
     corner at 53.8%, facet seam at 69.1%) — so it reads as a faceted gem, not a flat shape. */
  const SW = 600, SH = 960; // silhouette raster size
  const A = [300, 30], LC = [24, 515], RC = [576, 515], CC = [300, 515];
  const FL = [115, 652], FR = [485, 652], FC = [300, 652], B = [300, 930];
  const FACETS = [
    { pts: [A, LC, CC], bright: 1.15, nx: -.7, ny: -.7 },      // top-left
    { pts: [A, CC, RC], bright: .95, nx: .7, ny: -.7 },      // top-right
    { pts: [LC, CC, FC, FL], bright: .80, nx: -.8, ny: .5 },      // bottom-left (big diamond)
    { pts: [CC, RC, FR, FC], bright: .55, nx: .8, ny: .5 },      // bottom-right (big diamond, darkest)
    { pts: [FL, FC, B], bright: .90, nx: -.6, ny: .8 },      // lower facet, left
    { pts: [FR, FC, B], bright: .65, nx: .6, ny: .8 },      // lower facet, right
  ];
  const silhouette = (() => {
    const c = document.createElement('canvas'); c.width = SW; c.height = SH;
    const sc = c.getContext('2d');
    FACETS.forEach((f, i) => {
      sc.fillStyle = `rgb(${i + 1},0,0)`; // facet id baked into the red channel
      sc.beginPath(); sc.moveTo(f.pts[0][0], f.pts[0][1]);
      for (let j = 1; j < f.pts.length; j++) sc.lineTo(f.pts[j][0], f.pts[j][1]);
      sc.closePath(); sc.fill();
    });
    return sc.getImageData(0, 0, SW, SH).data;
  })();
  const ratio = SW / SH;
  const inside = (nx, ny) => {
    const x = nx * SW | 0, y = ny * SH | 0;
    if (x < 0 || y < 0 || x >= SW || y >= SH) return false;
    return silhouette[(y * SW + x) * 4 + 3] > 128;
  };
  const facetAt = (nx, ny) => {
    const x = nx * SW | 0, y = ny * SH | 0;
    if (x < 0 || y < 0 || x >= SW || y >= SH) return -1;
    return silhouette[(y * SW + x) * 4] - 1; // -1 = outside every facet
  };

  /* ---------- 2. core points: dense jittered-grid sample inside the silhouette ---------- */
  function corePoints(target) {
    let opaque = 0;
    for (let i = 3; i < silhouette.length; i += 4) if (silhouette[i] > 128) opaque++;
    const cell = Math.sqrt(opaque / target);
    const pts = [];
    for (let y = 0; y < SH; y += cell) {
      for (let x = 0; x < SW; x += cell) {
        const jx = x + Math.random() * cell, jy = y + Math.random() * cell;
        const nx = jx / SW, ny = jy / SH;
        if (inside(nx, ny)) pts.push([nx, ny, facetAt(nx, ny)]);
      }
    }
    return pts;
  }

  /* ---------- 3. dust points: spread across the whole browser window (not just the
     glyph's own narrow box), a little denser toward the center, so a wide monitor
     doesn't leave big empty margins on either side. nx/ny are viewport fractions. */
  function dustPoints(target) {
    const pts = [];
    let tries = 0;
    while (pts.length < target && tries < target * 14) {
      tries++;
      const nx = -0.12 + Math.random() * 1.24, ny = -0.12 + Math.random() * 1.24; // the whole window + a little bleed past the edges
      const d = Math.hypot((nx - 0.5) * 2, (ny - 0.5) * 2); // 0 at center, ~1 at the nearest edge, more at the corners
      if (Math.random() < Math.exp(-d * 0.55)) pts.push([nx, ny, d]);
    }
    return pts;
  }

  /* ---------- 4. our artwork, baked once per blur bucket (so no per-frame filter cost) ---------- */
  const ART = window.CARD_ART;
  const SOURCES = [...ART['believe-in-ethereum'], ...ART.patches].map(a => a.thumb);
  const BLURS = [0, 0.8, 1.8, 3.2];
  const BAKE = 96; // px, baked once at a fixed size; drawImage scales it down at render time

  function loadImg(src) {
    return new Promise(ok => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src });
  }
  function bake(img, blurPx) {
    const c = document.createElement('canvas'); c.width = BAKE; c.height = BAKE;
    const bctx = c.getContext('2d');
    bctx.save();
    bctx.beginPath(); bctx.roundRect(0, 0, BAKE, BAKE, BAKE * .14); bctx.clip();
    if (blurPx) bctx.filter = `blur(${blurPx}px)`;
    if (img) bctx.drawImage(img, 0, 0, BAKE, BAKE);
    else { bctx.fillStyle = '#2B2B2E'; bctx.fillRect(0, 0, BAKE, BAKE) }
    bctx.restore();
    return c;
  }

  /* ---------- 5. build the tile list (core = shape, dust = depth field around it) ---------- */
  const rnd = (a, b) => a + Math.random() * (b - a);
  function makeTile(nx, ny, layer, depth, facet) {
    const ang = Math.random() * Math.PI * 2, r = layer === 'core' ? rnd(260, 520) : rnd(80, 260);
    const f = facet >= 0 ? FACETS[facet] : null;
    return {
      layer, nx, ny, depth,
      facetBright: f ? f.bright : 1, normal: f ? { x: f.nx, y: f.ny } : null,
      sizeRel: layer === 'core' ? rnd(.75, 1.3) : rnd(.4, .9),
      rot: layer === 'core' ? rnd(-8, 8) : 0,
      phase: Math.random() * Math.PI * 2,
      speed: rnd(.35, .85),
      amp: rnd(2, 7) * (1 - depth * .5),
      delay: layer === 'core' ? rnd(0, 900) : rnd(500, 2200),
      sx: Math.cos(ang) * r, sy: Math.sin(ang) * r,
      srcIndex: Math.floor(Math.random() * SOURCES.length),
      // dust slowly drifts in toward the glyph, then loops back out to its far resting
      // spot (phase staggers each tile so they don't all cycle together)
      driftDur: layer === 'dust' ? rnd(24000, 46000) : 0,
      driftPhase: Math.random(),
      // independent of depth-of-field/facet: each tile's actual distance from the
      // camera, picked fully at random so scrolling reveals a real scattered universe
      // of thumbnails rather than whole facets arriving at once — the perspective math
      // still reconstructs the exact glyph at rest no matter what distance we pick here.
      zr: Math.random(),
    };
  }

  const CORE_TARGET = 1700, DUST_TARGET = 1950;
  // core depth is biased by its facet: the darker, further-turned facets (bottom-right)
  // also sit further "back" — sharp focus up front, softer the further the facet recedes.
  const core = corePoints(CORE_TARGET).map(([nx, ny, facet]) => {
    const bright = facet >= 0 ? FACETS[facet].bright : 1;
    const depth = Math.min(.85, Math.max(0, rnd(0, .2) + (1 - bright) * .5));
    return makeTile(nx, ny, 'core', depth, facet);
  });
  const dust = dustPoints(DUST_TARGET).map(([nx, ny, d]) => makeTile(nx, ny, 'dust', Math.min(1, .15 + d * .5), -1));
  const tiles = [...core, ...dust];

  let bakes = []; // bakes[srcIndex][blurLevel] -> canvas
  const bakesReady = Promise.all(SOURCES.map(loadImg)).then(imgs => {
    bakes = imgs.map(img => BLURS.map(b => bake(img, b)));
  });

  /* ---------- 6. responsive box the glyph sits in (plenty of margin for the dust field) ---------- */
  const FOCAL = 820;      // perspective focal length — bigger = gentler zoom per scroll px
  const NEAR = 50;        // a tile this close to the camera is considered "passed"
  const FADE_RANGE = 220; // it fades out over this much distance before reaching NEAR
  const MAX_SCROLL = 4800; // a long flight forward — plenty of room to feel like entering the glyph
  let boxW = 0, boxH = 0, boxX = 0, boxY = 0, vw = 0, vh = 0;
  function layout() {
    vw = innerWidth; vh = innerHeight;
    cv.width = vw * dpr; cv.height = vh * dpr;
    cv.style.width = vw + 'px'; cv.style.height = vh + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    boxH = Math.min(vh * .58, 720);
    boxW = boxH * ratio;
    if (boxW > vw * .5) { boxW = vw * .5; boxH = boxW / ratio }
    boxX = (vw - boxW) / 2; boxY = (vh - boxH) / 2;
    const coreBase = boxW / 48, dustBase = Math.min(vw, vh) / 60;
    for (const t of tiles) {
      const base = t.layer === 'core' ? coreBase : dustBase;
      t.size = base * t.sizeRel;
      // core traces the glyph (box-relative); dust spans the whole browser window
      // (viewport-relative) so it isn't squeezed into the glyph's own narrow box
      if (t.layer === 'core') { t.tx = boxX + t.nx * boxW; t.ty = boxY + t.ny * boxH }
      else { t.tx = t.nx * vw; t.ty = t.ny * vh }
      // each tile gets its own independent distance from the camera (decoupled from
      // depth-of-field/facet — see zr above), then we back-project its world x/y so
      // that, at scroll 0, every one of them still reprojects to exactly the glyph
      // position above, no matter how far out it actually sits in the universe.
      t.z0 = t.layer === 'core' ? 500 + t.zr * 4800 : 900 + t.zr * 7600;
      t.wx = (t.tx - vw / 2) * t.z0 / FOCAL; t.wy = (t.ty - vh / 2) * t.z0 / FOCAL;
    }
  }
  addEventListener('resize', layout);
  layout();

  /* ---------- 6b. continuous joiners: small thumbnails always streaming in from the
     edges/corners of the screen and settling into the shape — looping forever, each
     with a fresh random thumbnail and its own speed, from all around the browser. */
  const JOIN_COUNT = 78;
  function spawnJoiner(j) {
    const pad = 50;
    const side = Math.floor(Math.random() * 8); // 4 edges + 4 corners
    let sx, sy;
    if (side === 0) { sx = Math.random() * vw; sy = -pad }        // top edge
    else if (side === 1) { sx = vw + pad; sy = Math.random() * vh }   // right edge
    else if (side === 2) { sx = Math.random() * vw; sy = vh + pad }   // bottom edge
    else if (side === 3) { sx = -pad; sy = Math.random() * vh }       // left edge
    else if (side === 4) { sx = -pad; sy = -pad }                     // top-left corner
    else if (side === 5) { sx = vw + pad; sy = -pad }                 // top-right corner
    else if (side === 6) { sx = -pad; sy = vh + pad }                 // bottom-left corner
    else { sx = vw + pad; sy = vh + pad }                             // bottom-right corner
    const dock = core[Math.floor(Math.random() * core.length)];
    j.sx = sx; j.sy = sy; j.tx = dock.tx; j.ty = dock.ty;
    j.srcIndex = Math.floor(Math.random() * SOURCES.length);
    j.size = (boxW / 30) * rnd(.45, 1.7);   // different sizes...
    j.rot = rnd(-14, 14);
    j.start = performance.now();
    j.dur = rnd(7500, 19000);               // ...at different (slower) speeds
    return j;
  }
  const joiners = Array.from({ length: JOIN_COUNT }, () => {
    const j = spawnJoiner({});
    j.start = performance.now() - Math.random() * j.dur; // stagger so they don't all arrive together
    return j;
  });
  function drawJoiners(now) {
    for (const j of joiners) {
      const k = (now - j.start) / j.dur;
      if (k >= 1) { spawnJoiner(j); continue }
      const e = 1 - Math.pow(1 - k, 3);
      const x = j.sx + (j.tx - j.sx) * e, y = j.sy + (j.ty - j.sy) * e;
      const fade = Math.min(1, k * 6) * Math.min(1, (1 - k) * 6); // fades in, then fades as it merges in
      if (fade <= 0) continue;
      const s = j.size, rot = j.rot * (1 - e);
      ctx.globalAlpha = fade;
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot * Math.PI / 180);
      ctx.drawImage(bakes[j.srcIndex][0], -s / 2, -s / 2, s, s);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  /* ---------- 7. mouse parallax — bigger separation between near (core) and far (dust) ---------- */
  const mouse = { x: 0, y: 0 };
  let px = 0, py = 0;
  if (!reduced) addEventListener('pointermove', e => {
    mouse.x = (e.clientX / innerWidth - .5) * 2;
    mouse.y = (e.clientY / innerHeight - .5) * 2;
  }, { passive: true });

  /* ---------- 8. scroll = fly forward through the depth field, passing the thumbnails ---------- */
  let scrollTarget = 0, scrollZ = 0;
  if (!reduced) addEventListener('wheel', e => {
    e.preventDefault();
    scrollTarget = Math.max(0, Math.min(MAX_SCROLL, scrollTarget + e.deltaY * 1.4));
  }, { passive: false });

  const t0 = performance.now();

  function drawTile(tl, t, lightX, lightY, parallaxX, parallaxY, cam) {
    const k = Math.max(0, Math.min(1, tl._since / 1000));
    const ease = reduced ? 1 : 1 - Math.pow(1 - k, 3);
    if (ease <= 0) return;
    // perspective: as the camera moves forward (cam grows) a tile's distance shrinks,
    // so it grows and slides outward from center — the "flying past it" sensation —
    // then fades out right before it would reach/pass the camera.
    const distance = Math.max(NEAR, tl.z0 - cam);
    const relScale = tl.z0 / distance; // 1 at rest, grows as the camera approaches it
    // posters stay full color right up until they pass the camera (short fade window);
    // dust is already meant to look atmospheric, so it keeps its longer, softer fade
    const fadeRange = tl.layer === 'core' ? 70 : FADE_RANGE;
    const nearFade = Math.max(0, Math.min(1, (tl.z0 - cam - NEAR) / fadeRange));
    if (nearFade <= 0) return;
    // dust slowly drifts in toward the glyph (shrinking its offset from screen center
    // toward 0), then loops back out to its far resting spot — fade masks the reset
    let driftScale = 1, driftFade = 1;
    if (tl.driftDur) {
      const cyc = ((t * 1000 + tl.driftPhase * tl.driftDur) % tl.driftDur) / tl.driftDur;
      driftScale = 1 - cyc;
      driftFade = Math.min(1, cyc * 10) * Math.min(1, (1 - cyc) * 3);
    }
    if (driftFade <= 0) return;
    const projX = vw / 2 + tl.wx * driftScale * (FOCAL / distance), projY = vh / 2 + tl.wy * driftScale * (FOCAL / distance);
    const bx = projX + tl.sx * (1 - ease), by = projY + tl.sy * (1 - ease);
    const bob = reduced ? 0 : Math.sin(t * tl.speed + tl.phase) * tl.amp * ease;
    const nearness = 1 - tl.depth;              // 1 = closest/sharpest, 0 = farthest
    const par = (10 + nearness * 46);            // bigger spread = bigger depth of field
    // facets tilt toward/away from the light independently — the actual "3D gem" cue
    const align = tl.normal ? tl.normal.x * lightX + tl.normal.y * lightY : 0;
    const extraX = tl.normal ? tl.normal.x * align * 14 : 0, extraY = tl.normal ? tl.normal.y * align * 14 : 0;
    const x = bx + parallaxX * par + extraX, y = by + parallaxY * par + extraY + bob;
    const s = tl.size * (1.15 - tl.depth * .55) * relScale;  // depth of field + scroll-zoom combined
    const level = Math.min(BLURS.length - 1, Math.round(tl.depth * (BLURS.length - 1)));
    const bmp = bakes[tl.srcIndex][level];
    // posters render at full color (no depth-based dimming); only the background
    // dust fades with depth, since it's meant to recede
    const alpha = tl.layer === 'core' ? ease * nearFade : ease * (1 - tl.depth * .25) * nearFade * driftFade;
    ctx.globalAlpha = alpha;
    if (tl.rot) {
      ctx.save(); ctx.translate(x + s / 2, y + s / 2); ctx.rotate((tl.rot + parallaxX * 3) * Math.PI / 180);
      ctx.drawImage(bmp, -s / 2, -s / 2, s, s); ctx.restore();
    } else ctx.drawImage(bmp, x - s / 2, y - s / 2, s, s);
    if (tl.layer === 'dust' && tl.depth > .6) { // dust recedes into the dark the farther out it is
      ctx.globalAlpha = alpha * (tl.depth - .6) * .5;
      ctx.fillStyle = '#000'; ctx.fillRect(x - s / 2, y - s / 2, s, s);
    }
    ctx.globalAlpha = 1;
  }

  function draw(now, parallaxX, parallaxY, cam) {
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, vw, vh);
    if (!bakes.length) return;
    const t = now / 1000;
    // a slow, independent light sweep so the facets keep catching/losing light even
    // with the mouse at rest — otherwise the gem reads flat until you move it.
    const autoX = Math.cos(t * .15) * .4, autoY = Math.sin(t * .15) * .4;
    const lightX = parallaxX + autoX, lightY = parallaxY + autoY;

    for (const tl of tiles) tl._since = now - t0 - tl.delay;

    // 1. dust — far background atmosphere, drawn first so it sits behind everything
    for (const tl of dust) drawTile(tl, t, lightX, lightY, parallaxX, parallaxY, cam);

    // 2. the poster mosaic — no shape drawn behind it, just the tiles themselves,
    // each still carrying its own facet depth-of-field + light-catch position shift
    for (const tl of core) drawTile(tl, t, lightX, lightY, parallaxX, parallaxY, cam);

    // 3. the continuous stream of small thumbnails joining in from the edges
    if (!reduced) drawJoiners(now);
  }

  if (reduced) {
    bakesReady.then(() => requestAnimationFrame(now => draw(now, 0, 0, 0)));
    return;
  }

  function frame(now) {
    px += (mouse.x - px) * .06; py += (mouse.y - py) * .06;
    scrollZ += (scrollTarget - scrollZ) * .08;
    draw(now, px, py, scrollZ);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  if (hint) setTimeout(() => hint.classList.add('gone'), 5000);
})();
