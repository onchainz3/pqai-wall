/* PQAI27 wall (index.html): an endless wall of finished cards.
   Scroll / trackpad, drag + fling, arrow keys; idle drift; hover brakes and lifts a card; tap opens it.
   Movement follows the "Poster feed prototype" artifact (virtualised columns that repeat forever). */
(() => {
  const SHARE_URL = 'https://pq.ethereum.org/';
  const P = { drift: 40, speed: 0.8, settle: 0.8, friction: 2.4, flick: 1.1 };
  const MAX_V = 6500;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = s => document.querySelector(s);
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const R = PQCard.H / PQCard.W; // card height / width
  // optional tilted wall (a page can set window.WALL_TILT = { rx, rz, scale, persp, pad }); persp 0 = flat (isometric)
  const TILT = window.WALL_TILT || null;
  const deg = Math.PI / 180;
  const tc = TILT ? Math.cos(-TILT.rz * deg) : 1, ts = TILT ? Math.sin(-TILT.rz * deg) : 0;
  const tx = TILT ? Math.cos((TILT.rx || 0) * deg) : 1, tsc = TILT ? TILT.scale || 1 : 1;
  const unrot = (dx, dy) => { // screen movement → wall movement (undo scale, the tilt's squash, then the turn)
    dx /= tsc; dy /= tsc * tx;
    return [dx * tc - dy * ts, dx * ts + dy * tc];
  };

  /* ---------- placeholder cards (until real submissions exist) ---------- */
  let seed = 27;
  const rnd = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 };
  const pick = a => a[Math.floor(rnd() * a.length)];
  const NAMES = ['nori.eth', 'kai_builds', 'mika.eth', 'juno', 'ren.base.eth', 'sol_runner', 'haru.eth', 'pixelmonk', 'ayaka.eth',
    'zk_zoe', 'lattice_lou', 'quantum_qi', 'emi.eth', 'node_runner_42', 'yuki.eth', 'otto.eth', 'staker_sam', 'bea.eth',
    'kenji', 'mira.lens', 'falcon_fen', 'dao_dani', 'sora.eth', 'leo_validates', 'ivy.eth', 'tomo_fan', 'blob_bunny', 'nao.eth',
    'pqc_pete', 'luna.eth', 'gwei_gus', 'aki.eth', 'rollup_rae', 'finn.eth', 'ether_ema', 'shard_shin'];
  const ART = window.CARD_ART;
  const CARDS = NAMES.map((name, i) => {
    const cat = rnd() < .2 ? 'patches' : 'believe-in-ethereum';
    const a = pick(ART[cat]);
    return { i, name, cat, src: a.src, thumb: a.thumb, art: a.name, url: null, big: null };
  });

  // cards made in this browser (make.html → Submit to the wall); ?new=<id> means one was just submitted
  let MINE = [];
  try { MINE = JSON.parse(localStorage.getItem('pqai27-mine')) || [] } catch (_) {}
  const NEW_ID = Number(new URLSearchParams(location.search).get('new')) || 0;
  const mineIds = MINE.filter(m => m && m.src && m.cat).map(m => {
    const i = CARDS.length;
    CARDS.push({ i, name: m.name, cat: m.cat, src: m.src, thumb: m.thumb || m.src,
      art: m.cat === 'upload' ? 'your image' : (m.src.split('/').pop() || '').replace(/\.\w+$/, ''),
      url: null, big: null, mine: true, fresh: m.id === NEW_ID });
    return i;
  });
  if (NEW_ID) history.replaceState(null, '', location.pathname); // a reload shows the wall without the glow
  // the finished card handed over by make.html (picture + screen position) for the fly-in
  let FLY = null;
  try { FLY = JSON.parse(sessionStorage.getItem('pqai27-fly')); sessionStorage.removeItem('pqai27-fly') } catch (_) {}
  if (!FLY || FLY.id !== NEW_ID || !FLY.img) FLY = null;
  const freshCard = CARDS.find(c => c.fresh);
  if (FLY && freshCard) freshCard.url = FLY.img; // use the same picture on the wall (no redraw)

  // small card images for the wall: drawn once from the thumbnails, a few at a time
  const TILE_SCALE = .45; // 486 × 608 px, sharp at 2× on the widest columns
  (async () => {
    await document.fonts.load('500 64px Figtree');
    let next = 0;
    const queue = [...CARDS].sort((a, b) => (b.mine ? 1 : 0) - (a.mine ? 1 : 0)); // the visitor's cards first
    const worker = async () => {
      while (next < queue.length) {
        const c = queue[next++];
        if (c.url) continue; // already has its picture (the card that just flew in)
        const cv = await PQCard.draw({ cat: c.cat, src: c.thumb, name: c.name }, TILE_SCALE);
        c.url = URL.createObjectURL(await new Promise(ok => cv.toBlob(ok, 'image/webp', .88)));
        for (const el of live.values()) if (el.c === c) setImg(el);
      }
    };
    await Promise.all([worker(), worker(), worker()]);
  })();
  // full-size card (original artwork) for the open view and download
  function bigCard(c) {
    if (!c.big) c.big = PQCard.draw({ cat: c.cat, src: c.src, name: c.name })
      .then(cv => new Promise(ok => cv.toBlob(ok, 'image/png')));
    return c.big;
  }

  // deal the cards into columns; each column shows distinct cards and repeats forever
  const order = [...CARDS.keys()];
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]] }
  const NCOL = 9, PER = 8;
  const COLS = Array.from({ length: NCOL }, (_, c) => ({
    ids: Array.from({ length: PER }, (_, j) => order[(c * PER + j + (c >= NCOL / 2 ? 13 : 0)) % order.length]),
    off: rnd(), items: [], H: 1, offPx: 0
  }));

  /* ---------- state ---------- */
  const stage = $('#stage'), layer = $('#layer'), veil = $('#veil'), modal = $('#modal'), hint = $('#hint');
  let vw = 0, vh = 0, colW = 0, gap = 0, pitch = 0;
  let camX = 0, camY = 0, vx = 0, vy = P.drift, resume = 1;
  let drag = null, open = null, busy = false, hovEl = null, used = false, hush = null;
  let lastHover = -1e9, lastInput = -1e9, last = performance.now(), vis = [];
  const live = new Map(), pool = [];
  const mouse = { x: 0, y: 0, on: false, stage: false };
  const wheel = { x: 0, y: 0, px: 0, py: 0, vx: 0, vy: 0, t: -1e9 };

  /* ---------- zoom (grid size) ---------- */
  const ZOOM_MIN = .5, ZOOM_MAX = 2;
  let zoom = 1;
  function zoomTo(z) {
    const nz = clamp(z, ZOOM_MIN, ZOOM_MAX);
    if (nz === zoom) return;
    zoom = nz;
    layout();
  }
  function zoomBy(factor) { zoomTo(zoom * factor); }

  function layout() {
    const oldPitch = pitch, oldW = colW;
    vw = innerWidth; vh = innerHeight;
    const base = vw < 700 ? vw / 3.4 : clamp(vw / 8.5, 120, 190);
    colW = Math.round(base * zoom);
    gap = Math.round(clamp(colW * .12, 12, 26) * .7); // 30% tighter than the first version
    pitch = colW + gap;
    const h = Math.round(colW * R);
    for (const c of COLS) {
      c.items = c.ids.map((id, i) => ({ i, c: CARDS[id], y: i * (h + gap), h }));
      c.H = PER * (h + gap); c.offPx = c.off * h * .9;
    }
    if (oldPitch) { camX *= pitch / oldPitch; camY *= colW / oldW }
    for (const el of live.values()) release(el);
    live.clear(); hovEl = null;
  }

  /* ---------- virtualised infinite wall ---------- */
  function getEl() {
    let el = pool.pop();
    if (el) { el.style.display = ''; return el }
    el = document.createElement('div');
    el.className = 'slot';
    el.innerHTML = '<button class="tile" type="button"><img alt="" decoding="async" draggable="false"></button>';
    el.p = el.firstChild; el.t = el.p.firstChild;
    el.t.onload = () => el.classList.add('in'); // the whole card fades in once its picture is ready
    layer.appendChild(el);
    return el;
  }
  function setImg(el) {
    if (!el.c.url) return;
    if (el.t.getAttribute('src') !== el.c.url) { el.classList.remove('in'); el.t.src = el.c.url }
    if (el.t.complete && el.t.naturalWidth) el.classList.add('in');
  }
  function release(el) {
    el.style.display = 'none';
    el.classList.remove('hov'); el.p.classList.remove('hov'); el.p.style.visibility = '';
    pool.push(el);
  }
  function render() {
    // a tilted wall shows more than the screen, so draw a wider margin around it
    const pad = TILT ? Math.max(vw, vh) * (TILT.pad || .75) : 80, seen = new Set(), yTop = camY - pad, yBot = camY + vh + pad;
    vis = [];
    const g0 = Math.floor((camX - pad) / pitch), g1 = Math.floor((camX + vw + pad) / pitch);
    for (let gi = g0; gi <= g1; gi++) {
      const col = COLS[((gi % NCOL) + NCOL) % NCOL], sx = gi * pitch - camX;
      const k0 = Math.floor((yTop - col.offPx) / col.H) - 1, k1 = Math.floor((yBot - col.offPx) / col.H);
      for (let k = k0; k <= k1; k++) {
        const base = col.offPx + k * col.H;
        for (const it of col.items) {
          const wy = base + it.y;
          if (wy > yBot || wy + it.h < yTop) continue;
          const key = gi + ':' + k + ':' + it.i;
          let el = live.get(key);
          if (!el) {
            el = getEl(); live.set(key, el);
            el.key = key; el.c = it.c;
            el.style.width = colW + 'px'; el.style.height = it.h + 'px';
            el.classList.toggle('fresh', !!it.c.fresh); // the card just submitted glows
            el.t.removeAttribute('src'); el.classList.remove('in');
            setImg(el);
            el.p.setAttribute('aria-label', `Open ${it.c.name}'s card`);
            if (open && open.key === key) el.p.style.visibility = 'hidden';
          }
          seen.add(key);
          const sy = wy - camY;
          el.style.transform = `translate3d(${sx}px,${sy}px,0)`;
          el.r = { x: sx, y: sy, w: colW, h: it.h };
          vis.push(el);
        }
      }
    }
    for (const [key, el] of live) if (!seen.has(key)) { release(el); live.delete(key) }
  }

  /* ---------- hover: brake to a stop, then lift the card ---------- */
  function hoverStep(now, speed) {
    let hit = null;
    if (!open && !busy && !drag && mouse.on && mouse.stage) {
      if (TILT) { const t = document.elementFromPoint(mouse.x, mouse.y); const el = t && t.closest && t.closest('.slot'); if (el && live.get(el.key) === el) hit = el }
      else for (const el of vis) { const r = el.r; if (mouse.x >= r.x && mouse.x <= r.x + r.w && mouse.y >= r.y && mouse.y <= r.y + r.h) { hit = el; break } }
    }
    stage.classList.toggle('on-card', !!hit);
    const brake = !!hit && now - lastInput > 260 && speed < 560;
    if (brake) lastHover = now;
    const show = brake && speed < 160 && !hush ? hit : null;
    if (show !== hovEl) {
      if (hovEl) { hovEl.classList.remove('hov'); hovEl.p.classList.remove('hov') }
      hovEl = show;
      if (show) { show.classList.add('hov'); show.p.classList.add('hov') }
    }
    return brake || (mouse.on && mouse.stage && !open && now - lastHover < 380);
  }

  /* ---------- main loop: velocity eases toward the idle drift ---------- */
  function frame(now) {
    const dt = Math.min(.033, Math.max(0, (now - last) / 1000)); last = now;
    let mx = wheel.x, my = wheel.y; wheel.x = 0; wheel.y = 0;
    const fp = 1 - Math.exp(-dt / .07); // mouse-wheel notches ease out over ~0.2 s
    mx += wheel.px * fp; my += wheel.py * fp; wheel.px -= wheel.px * fp; wheel.py -= wheel.py * fp;
    const wheeling = !drag && !open && !busy && (now - wheel.t < 90 || Math.abs(wheel.px) + Math.abs(wheel.py) > .5);
    const hoverHold = hoverStep(now, Math.hypot(vx, vy));
    if (open || drag || busy || wheeling) resume = 0;
    else if (hoverHold) resume *= Math.exp(-dt * 2.5 / P.settle);
    else resume += (1 - resume) * (1 - Math.exp(-dt * 1.2));
    if (wheeling) {
      camX += mx; camY += my;
      if (dt > 0) { wheel.vx += (mx / dt - wheel.vx) * .35; wheel.vy += (my / dt - wheel.vy) * .35 }
      vx = clamp(wheel.vx, -MAX_V, MAX_V); vy = clamp(wheel.vy, -MAX_V, MAX_V);
    } else if (!drag) {
      const k = open || busy ? 10 : hoverHold ? 3 / P.settle : P.friction;
      const f = 1 - Math.exp(-k * dt);
      vx += -vx * f;
      vy += ((reduced ? 0 : P.drift * resume) - vy) * f;
      camX += vx * dt; camY += vy * dt;
      wheel.vx = vx; wheel.vy = vy;
    }
    render();
    requestAnimationFrame(frame);
  }

  /* ---------- input: wheel / trackpad ---------- */
  addEventListener('wheel', e => {
    e.preventDefault();
    if (open || busy) return;
    if (e.ctrlKey) { zoomBy(1 - e.deltaY * .01); return } // trackpad pinch (or ctrl+wheel)
    let dx = e.deltaX, dy = e.deltaY;
    if (e.deltaMode === 1) { dx *= 16; dy *= 16 } else if (e.deltaMode === 2) { dx *= vw; dy *= vh }
    const notch = e.deltaMode !== 0 || (e.deltaX === 0 && Math.abs(e.deltaY) >= 50);
    if (e.shiftKey && !dx) { dx = dy; dy = 0 }
    if (TILT) [dx, dy] = unrot(dx, dy);
    if (notch) { wheel.px += dx * P.speed; wheel.py += dy * P.speed }
    else { wheel.x += dx * P.speed; wheel.y += dy * P.speed }
    wheel.t = lastInput = performance.now(); firstUse();
  }, { passive: false });

  /* ---------- input: grab and fling ---------- */
  stage.addEventListener('pointerdown', e => {
    if (open || busy || (e.pointerType === 'mouse' && e.button !== 0)) return;
    drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, lx: e.clientX, ly: e.clientY, moved: false,
      caught: Math.hypot(vx, vy) > 280, el: e.target.closest('.slot'), s: [[e.timeStamp, e.clientX, e.clientY]] };
    vx = 0; vy = 0;
    try { stage.setPointerCapture(e.pointerId) } catch (err) { }
    firstUse();
  });
  stage.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const x = e.clientX, y = e.clientY;
    if (!drag.moved) {
      if (Math.hypot(x - drag.x0, y - drag.y0) < 7) return;
      drag.moved = true; document.body.classList.add('dragging');
      drag.lx = drag.x0; drag.ly = drag.y0;
    }
    const [mx, my] = unrot(x - drag.lx, y - drag.ly);
    camX -= mx; camY -= my; drag.lx = x; drag.ly = y;
    drag.s.push([e.timeStamp, x, y]);
    while (drag.s.length > 2 && e.timeStamp - drag.s[0][0] > 120) drag.s.shift();
  });
  const endDrag = e => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null; document.body.classList.remove('dragging');
    if (d.moved) {
      const s = d.s, a = s[0], b = s[s.length - 1], t = (b[0] - a[0]) / 1000;
      if (s.length > 1 && t > .008 && e.timeStamp - b[0] < 70) {
        const [fx, fy] = unrot(b[1] - a[1], b[2] - a[2]);
        vx = clamp(-fx / t * P.flick, -MAX_V, MAX_V);
        vy = clamp(-fy / t * P.flick, -MAX_V, MAX_V);
      }
      lastInput = performance.now();
    } else if (e.type === 'pointerup' && !d.caught && d.el && live.get(d.el.key) === d.el) openCard(d.el);
  };
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);
  addEventListener('pointermove', e => {
    mouse.on = e.pointerType !== 'touch'; mouse.x = e.clientX; mouse.y = e.clientY;
    mouse.stage = e.target === stage || stage.contains(e.target);
    if (hush && Math.hypot(e.clientX - hush.x, e.clientY - hush.y) > 4) hush = null;
  }, { passive: true });
  document.addEventListener('mouseout', e => { if (!e.relatedTarget) mouse.on = false });
  addEventListener('blur', () => { mouse.on = false });

  const NUDGE = { ArrowDown: [0, 1], ArrowUp: [0, -1], ArrowRight: [1, 0], ArrowLeft: [-1, 0], PageDown: [0, 3], PageUp: [0, -3] };
  addEventListener('keydown', e => {
    if (e.key === 'Escape') { closeCard(); return }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (!open && !busy && (e.key === '+' || e.key === '=')) { zoomBy(1.15); return }
    if (!open && !busy && e.key === '-') { zoomBy(1 / 1.15); return }
    const n = NUDGE[e.key];
    if (n && !open && !busy) {
      e.preventDefault();
      vx = clamp(vx + n[0] * 900, -MAX_V, MAX_V); vy = clamp(vy + n[1] * 900, -MAX_V, MAX_V);
      lastInput = performance.now(); firstUse();
    }
  });
  $('#zoomIn').addEventListener('click', () => { if (!open && !busy) zoomBy(1.25) });
  $('#zoomOut').addEventListener('click', () => { if (!open && !busy) zoomBy(1 / 1.25) });
  layer.addEventListener('click', e => { // keyboard activation only; pointer taps go through endDrag
    if (e.detail !== 0) return;
    const el = e.target.closest('.slot');
    if (el && !open && !busy) openCard(el);
  });

  /* ---------- open / close: the card flies from the wall to the middle ---------- */
  const mWrap = $('#mWrap'), mImg = $('#mCard');
  PQCard.tilt3d(mWrap, $('#mTilt')); // same 3D as the card in make.html
  function sizeModal() {
    const small = vw <= 560;
    const maxH = vh - (small ? 64 : 64) - 32 - 18 * 2 - 24 - 50; // top pad, bottom pad, gaps, name, buttons
    mWrap.style.setProperty('--mw', Math.max(160, Math.min(vw - 48, 520, maxH / R)) + 'px');
  }
  function fly(fromRect, toRect, dur, done) {
    const sx = fromRect.width / toRect.width;
    mWrap.style.transition = 'none';
    mWrap.style.transform = `translate(${fromRect.left - toRect.left}px,${fromRect.top - toRect.top}px) scale(${sx})`;
    mWrap.getBoundingClientRect();
    mWrap.style.transition = `transform ${dur}ms cubic-bezier(.16,1,.3,1)`;
    mWrap.style.transform = '';
    setTimeout(done, dur);
  }
  function openCard(el) {
    busy = true; vx = 0; vy = 0; firstUse();
    const c = el.c;
    open = { key: el.key, c };
    if (hovEl) { hovEl.classList.remove('hov'); hovEl.p.classList.remove('hov'); hovEl = null }
    mImg.src = c.url || ''; mImg.alt = `${c.name}'s PQAI27 card`;
    $('#mName').textContent = `${c.name} · ${c.art}`;
    $('#mX').href = `https://x.com/intent/post?text=${encodeURIComponent(`${c.name}'s Mission PQAI27 card. Make yours:`)}&url=${encodeURIComponent(SHARE_URL)}`;
    bigCard(c).then(b => { if (open && open.c === c) mImg.src = URL.createObjectURL(b) });
    sizeModal();
    modal.classList.add('on'); veil.classList.add('on');
    const S = el.p.getBoundingClientRect(), D = mWrap.getBoundingClientRect();
    el.p.style.visibility = 'hidden';
    const finish = () => { modal.classList.add('in'); busy = false; $('#close').focus({ preventScroll: true }) };
    if (reduced) return finish();
    fly(S, D, 520, finish);
  }
  function closeCard() {
    if (!open || busy) return;
    busy = true;
    modal.classList.remove('in'); veil.classList.remove('on');
    const el = live.get(open.key);
    const done = () => {
      if (el) el.p.style.visibility = '';
      modal.classList.remove('on'); mWrap.style.transform = ''; mWrap.style.transition = '';
      open = null; busy = false; lastInput = performance.now(); hush = { x: mouse.x, y: mouse.y };
    };
    if (reduced || !el) return done();
    const D = mWrap.getBoundingClientRect(), S = el.p.getBoundingClientRect();
    mWrap.style.transition = 'transform 380ms cubic-bezier(.5,0,.2,1)';
    mWrap.style.transform = `translate(${S.left - D.left}px,${S.top - D.top}px) scale(${S.width / D.width})`;
    setTimeout(done, 380);
  }
  modal.addEventListener('click', e => { if (e.target === modal) closeCard() });
  $('#close').addEventListener('click', closeCard);
  $('#mDl').addEventListener('click', async () => {
    if (!open) return;
    const c = open.c, a = document.createElement('a');
    a.href = URL.createObjectURL(await bigCard(c));
    a.download = `pqai27-card-${c.name.replace(/[^\w.-]+/g, '-')}.png`;
    document.body.appendChild(a); a.click(); a.remove();
  });

  function firstUse() { if (used) return; used = true; setTimeout(() => hint.classList.add('gone'), 2200) }
  setTimeout(() => hint.classList.add('gone'), 12000);

  if (TILT) {
    layer.style.transformOrigin = '50% 50%';
    layer.style.transform = `${TILT.persp ? `perspective(${TILT.persp}px) ` : ''}rotateX(${TILT.rx || 0}deg) rotateZ(${TILT.rz || 0}deg) scale(${tsc})`;
  }
  addEventListener('resize', () => { layout(); if (open && !busy) sizeModal() });
  layout();
  camX = pitch * .3; camY = colW * .4;
  // put the visitor's cards on the wall: the newest in the middle of the first screen, older ones nearby
  if (mineIds.length) {
    const gi = Math.floor((camX + vw / 2) / pitch), h = Math.round(colW * R);
    mineIds.forEach((id, n) => {
      const g = gi + n * 2, col = COLS[((g % NCOL) + NCOL) % NCOL];
      const y = camY + vh / 2 - h / 2 - col.offPx + n * (h + gap) * 3;
      const j = ((Math.round(y / (h + gap)) % PER) + PER) % PER;
      col.ids[j] = id;
    });
    layout(); // rebuild the columns with the new ids (camera unchanged)
  }
  if (freshCard) {
    hint.textContent = 'Your card is on the wall';
    vy = 0; resume = 0; // hold still for a moment so the new card can be seen, then drift as usual
    if (FLY && !reduced) flyIn();
  }
  // the card from make.html starts where it was on that page, the wall fades in around it, then it settles into its slot
  function flyIn() {
    busy = true; // holds the wall still and ignores taps until it lands
    layer.classList.add('landing');
    document.body.classList.add('arriving');
    const k = Math.min(innerWidth / (FLY.vw || innerWidth), 1), r = FLY.rect;
    const img = new Image();
    img.src = FLY.img; img.className = 'fly'; img.alt = '';
    Object.assign(img.style, { left: r.x * k + 'px', top: r.y * k + 'px', width: r.w * k + 'px', height: r.h * k + 'px' });
    document.body.appendChild(img);
    requestAnimationFrame(() => document.body.classList.remove('arriving'));
    setTimeout(() => {
      // the copy of the new card nearest the middle of the screen
      let best = null, bd = Infinity;
      for (const el of live.values()) if (el.c.fresh && el.r) {
        const d = Math.hypot(el.r.x + el.r.w / 2 - vw / 2, el.r.y + el.r.h / 2 - vh / 2);
        if (d < bd) { bd = d; best = el }
      }
      const done = () => { layer.classList.remove('landing'); img.remove(); busy = false; lastInput = performance.now() };
      if (!best) return done();
      const a = img.getBoundingClientRect(), t = best.r;
      img.animate([
        { transform: 'none' },
        { transform: `translate(${t.x - a.left}px,${t.y - a.top}px) scale(${t.w / a.width},${t.h / a.height})` }
      ], { duration: 900, easing: 'cubic-bezier(.65,0,.25,1)', fill: 'forwards' }).finished.then(done, done);
    }, 650);
  }
  requestAnimationFrame(t => { last = t; frame(t) });
})();
