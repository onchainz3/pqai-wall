/* PQAI27 card customizer (make.html)
   Card = flat container background + artwork + name (card-render.js draws the PNG the same way).
   Artwork boxes follow card-example-1 (poster) and card-example-2 (patch). */
(() => {
  const W = PQCard.W, H = PQCard.H;
  const SHARE_URL = 'https://pq.ethereum.org/';
  const SHARE_TEXT = {
    'believe-in-ethereum': 'I believe in Ethereum. Here is my Mission PQAI27 card: futureproofing Ethereum for the quantum + AI era.',
    'patches': 'I joined Mission PQAI27: futureproofing Ethereum for the quantum + AI era. Get your patch.',
    'upload': 'I believe in Ethereum. Here is my Mission PQAI27 card: futureproofing Ethereum for the quantum + AI era.'
  };
  const { BOX, NAME, BG, fitSize } = PQCard;

  const ART = window.CARD_ART;
  ART.upload = []; // filled with the visitor's own images (kept in this tab only)
  const $ = s => document.querySelector(s);
  const stage = $('#stage'), rail = $('#rail'), cardSvg = $('#cardSvg'), nameEl = $('#name');
  const state = { cat: 'believe-in-ethereum', idx: 0 };

  /* name size: shrink as the name gets longer (same rule as the PNG, see card-render.js) */
  function sizeName() {
    nameEl.style.fontSize = `calc(${fitSize(nameEl.value.trim()).toFixed(2)} / 1080 * 100cqw)`;
  }
  nameEl.addEventListener('input', sizeName);
  document.fonts.load(`500 ${NAME.size}px Figtree`).then(sizeName);

  const art = () => ART[state.cat][state.idx];

  /* ---------- card SVG ---------- */
  function cardMarkup(href) {
    const b = BOX[state.cat];
    return `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="PQAI27 card preview">
      <defs><clipPath id="artClip"><rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="${b.r}"/></clipPath></defs>
      <rect class="bg" width="${W}" height="${H}" rx="75" fill="${BG}"/>
      <image href="${href}" x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" preserveAspectRatio="xMidYMid slice" clip-path="url(#artClip)"/>
    </svg>`;
  }
  /* full image (max 1080px): show the thumb first, swap in the full one once it has loaded */
  const loaded = new Set();
  function loadFull(a) {
    if (!a || loaded.has(a.src)) return Promise.resolve();
    if (!a._p) a._p = new Promise(res => {
      const im = new Image();
      im.onload = () => { loaded.add(a.src); res(); };
      im.onerror = () => { a._p = null; res(); };
      im.src = a.src;
    });
    return a._p;
  }
  function renderCard() {
    const a = art();
    const full = !a || a.src === a.thumb || loaded.has(a.src);
    cardSvg.innerHTML = cardMarkup(a ? (full ? a.src : a.thumb) : '');
    if (a && !full) loadFull(a).then(() => {
      const img = cardSvg.querySelector('image');
      if (art() === a && img && loaded.has(a.src)) img.setAttribute('href', a.src);
    });
    // also fetch the neighbours so the next pick is sharp right away
    const list = ART[state.cat] || [];
    if (list.length > 1) [1, -1].forEach(d => loadFull(list[(state.idx + d + list.length) % list.length]));
    const drop = $('#artDrop');
    drop.hidden = state.cat !== 'upload';
    drop.classList.toggle('has-img', !!a);
    drop.querySelector('span').textContent = a ? 'Change image' : '+ Upload your image';
  }

  /* ---------- carousel ---------- */
  function buildRail() {
    rail.innerHTML = ART[state.cat].map((a, i) =>
      `<button class="item" data-i="${i}" aria-label="${a.name}"><img src="${a.thumb}" alt="" loading="lazy"></button>`).join('');
    layout();
  }
  function layout() {
    const cw = $('#card').offsetWidth; // layout width (ignores the 3D tilt/float)
    const iw = cw * .62, n = ART[state.cat].length, VIS = 5, GAP = 15; // GAP: px between card and nearest artwork
    rail.querySelectorAll('.item').forEach(el => {
      let k = +el.dataset.i - state.idx;
      if (k > n / 2) k -= n; else if (k < -n / 2) k += n; // wrap around
      const a = Math.abs(k), s = Math.sign(k) || 1;
      // an item that wraps from one end to the other jumps without animating across the card
      const prev = el.dataset.k === undefined ? k : +el.dataset.k;
      el.style.transition = Math.abs(k - prev) > VIS + 1 ? 'none' : '';
      el.dataset.k = k;
      const hidden = a === 0 || a > VIS;
      el.classList.toggle('off', hidden);
      el.tabIndex = a === 1 ? 0 : -1;
      const pos = a === 0 ? 0 : Math.min(a, VIS + 1);   // hidden ones wait just past the last visible slot
      const x = a === 0 ? 0 : s * (cw / 2 + GAP + cw * .025 + iw * .42 + (pos - 1) * iw * .5); // .025cw = tilted edge overhang
      const sc = a === 0 ? .8 : 1 - (pos - 1) * .09;
      el.style.transform = `translateX(${x}px) translateZ(${-pos * 40}px) rotateY(${a === 0 ? 0 : -s * 42}deg) scale(${sc})`;
      el.style.zIndex = 20 - pos;
      el.style.opacity = hidden ? 0 : a === VIS ? .35 : 1;
    });
  }
  function select(i) {
    const n = ART[state.cat].length;
    if (!n) return;
    state.idx = (i + n) % n;
    renderCard();
    layout();
  }

  rail.addEventListener('click', e => {
    const it = e.target.closest('.item');
    if (it) select(+it.dataset.i);
  });
  stage.addEventListener('keydown', e => {
    if (e.target === nameEl) return;
    if (e.key === 'ArrowRight') { select(state.idx + 1); e.preventDefault() }
    if (e.key === 'ArrowLeft') { select(state.idx - 1); e.preventDefault() }
  });
  // swipe / drag
  let sx = null;
  stage.addEventListener('pointerdown', e => { if (e.target !== nameEl) sx = e.clientX });
  stage.addEventListener('pointerup', e => {
    if (sx === null) return;
    const dx = e.clientX - sx; sx = null;
    if (Math.abs(dx) > 40) select(state.idx + (dx < 0 ? 1 : -1));
  });
  addEventListener('resize', layout);

  /* ---------- mouse tilt (card-render.js, same on the wall) ---------- */
  PQCard.tilt3d($('#card'), $('#tilt'));

  /* ---------- category ---------- */
  const fileEl = $('#file');
  document.querySelectorAll('.cat').forEach(b => b.addEventListener('click', () => {
    const cat = b.dataset.cat;
    // first time on "Upload your image" (or clicking it again): open the file picker
    if (cat === 'upload' && (state.cat === 'upload' || !ART.upload.length)) fileEl.click();
    if (cat === state.cat) return;
    state.cat = cat; state.idx = cat === 'upload' ? Math.max(0, ART.upload.length - 1) : 0;
    document.querySelectorAll('.cat').forEach(x => x.setAttribute('aria-selected', x === b));
    renderCard(); buildRail();
  }));

  /* ---------- upload your image ---------- */
  function addFiles(files) {
    const imgs = [...files].filter(f => f.type.startsWith('image/'));
    if (!imgs.length) return;
    imgs.forEach(f => {
      const url = URL.createObjectURL(f);
      ART.upload.push({ name: f.name, src: url, thumb: url });
    });
    if (state.cat !== 'upload') {
      state.cat = 'upload';
      document.querySelectorAll('.cat').forEach(x => x.setAttribute('aria-selected', x.dataset.cat === 'upload'));
    }
    state.idx = ART.upload.length - 1;
    renderCard(); buildRail();
    $('#hint').textContent = '';
  }
  fileEl.addEventListener('change', () => { addFiles(fileEl.files); fileEl.value = '' });
  $('#artDrop').addEventListener('click', () => fileEl.click());
  // drag & drop an image onto the card
  const cardEl = $('#card');
  cardEl.addEventListener('dragover', e => { e.preventDefault(); cardEl.classList.add('drag') });
  cardEl.addEventListener('dragleave', () => cardEl.classList.remove('drag'));
  cardEl.addEventListener('drop', e => { e.preventDefault(); cardEl.classList.remove('drag'); addFiles(e.dataTransfer.files) });

  /* ---------- export ---------- */
  async function renderPNG() {
    const cv = await PQCard.draw({ cat: state.cat, src: art().src, name: nameEl.value });
    return new Promise(ok => cv.toBlob(ok, 'image/png'));
  }
  function fileName() {
    const n = nameEl.value.trim().replace(/[^\w.-]+/g, '-').replace(/^-|-$/g, '');
    return `pqai27-card${n ? '-' + n : ''}.png`;
  }
  async function download() {
    const blob = await renderPNG();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = fileName();
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  async function busy(btn, fn) {
    if (!art()) { $('#hint').textContent = 'Upload an image first.'; return }
    btn.disabled = true;
    try { await fn() } catch (e) { console.error(e); $('#hint').textContent = 'Could not create the image. Please try again.' }
    btn.disabled = false;
  }

  $('#dl').addEventListener('click', e => busy(e.currentTarget, async () => {
    await download(); $('#hint').textContent = 'Card saved.';
  }));
  // Submit to the wall. No backend yet: the card is kept in this browser (localStorage 'pqai27-mine'),
  // and the wall page (index.html) places it in the middle of the screen and makes it glow.
  const MINE_KEY = 'pqai27-mine';
  async function portableArt(a) { // an uploaded image is a blob: URL that dies with this page, so keep a small copy
    if (state.cat !== 'upload') return { src: a.src, thumb: a.thumb };
    const im = new Image(); im.src = a.src; await im.decode();
    const k = Math.min(1, 1080 / Math.max(im.naturalWidth, im.naturalHeight));
    const cv = document.createElement('canvas');
    cv.width = Math.round(im.naturalWidth * k); cv.height = Math.round(im.naturalHeight * k);
    cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
    const url = cv.toDataURL('image/webp', .85);
    return { src: url, thumb: url };
  }
  $('#wall').addEventListener('click', e => {
    if (!art()) { $('#hint').textContent = 'Upload an image first.'; return }
    if (!nameEl.value.trim()) { $('#hint').textContent = 'Type your name first.'; nameEl.focus(); return }
    busy(e.currentTarget, async () => {
      const card = { id: Date.now(), cat: state.cat, name: nameEl.value.trim(), ...(await portableArt(art())) };
      let list = [];
      try { list = JSON.parse(localStorage.getItem(MINE_KEY)) || [] } catch (_) {}
      list = [card, ...list].slice(0, 6);
      for (;;) { // drop the oldest if the browser runs out of room
        try { localStorage.setItem(MINE_KEY, JSON.stringify(list)); break }
        catch (_) { if (list.length <= 1) { $('#hint').textContent = 'Could not save the card.'; return } list.pop() }
      }
      // hand the finished card to the wall: its picture and where it sits on screen, so it can fly into its place
      nameEl.blur();
      try {
        const cv = await PQCard.draw({ cat: card.cat, src: art().src, name: card.name }, .75);
        const r = $('#card').getBoundingClientRect();
        sessionStorage.setItem('pqai27-fly', JSON.stringify({ id: card.id, img: cv.toDataURL('image/webp', .9),
          rect: { x: r.left, y: r.top, w: r.width, h: r.height }, vw: innerWidth, vh: innerHeight }));
      } catch (_) {}
      document.body.classList.add('leaving'); // everything but the card fades away
      setTimeout(() => { location.href = './?new=' + card.id }, matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 480);
    });
  });
  $('#share').addEventListener('click', e => {
    if (!art()) { $('#hint').textContent = 'Upload an image first.'; return }
    // open the X window synchronously (popup blockers), then save the image to attach
    const url = `https://x.com/intent/post?text=${encodeURIComponent(SHARE_TEXT[state.cat])}&url=${encodeURIComponent(SHARE_URL)}`;
    window.open(url, '_blank', 'noopener');
    busy(e.currentTarget, async () => {
      await download();
      $('#hint').textContent = 'Card saved. Attach the image to your post on X.';
    });
  });

  /* ---------- init ---------- */
  renderCard(); buildRail();
})();
