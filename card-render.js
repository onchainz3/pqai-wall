/* PQAI27 card renderer, shared by make.html (customizer) and index.html (the wall).
   Card = artwork + name on a flat container background, drawn to a canvas (no logo mark). */
window.PQCard = (() => {
  const W = 1080, H = 1200;
  // artwork box per category (from card-example-1 / card-example-2)
  const BOX = {
    'believe-in-ethereum': { x: 30, y: 30, w: 1020, h: 1020, r: 50 },
    'patches': { x: 60, y: 54, w: 960, h: 960, r: 0 },
    'upload': { x: 30, y: 30, w: 1020, h: 1020, r: 50 } // same frame as the posters
  };
  const NAME = { y: 1136, size: 64, min: 22, maxW: 780 }; // card units; text shrinks past maxW
  const BG = '#2B2B2E';  // lighter-dark shade than the page background, so the card reads as a container
  const INK = '#C9C9CE'; // soft light gray for the signed name

  const mctx = document.createElement('canvas').getContext('2d');
  function fitSize(name) {
    if (!name) return NAME.size;
    mctx.font = `500 ${NAME.size}px Figtree`;
    const w = mctx.measureText(name).width + name.length * NAME.size * .02; // + letter-spacing
    return Math.max(NAME.min, Math.min(NAME.size, NAME.size * NAME.maxW / w));
  }

  const loadImg = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src });
  const imgCache = new Map();
  const cachedImg = src => { if (!imgCache.has(src)) imgCache.set(src, loadImg(src)); return imgCache.get(src) };

  /** Draw a card. o = { cat, src, name? }; scale 1 = 1080×1200. Returns a canvas. */
  async function draw(o, scale = 1) {
    const cv = document.createElement('canvas');
    cv.width = Math.round(W * scale); cv.height = Math.round(H * scale);
    const ctx = cv.getContext('2d'), b = BOX[o.cat];
    ctx.scale(scale, scale);
    ctx.beginPath(); ctx.roundRect(0, 0, W, H, 75); ctx.fillStyle = BG; ctx.fill();
    const img = await cachedImg(o.src); // artwork, cover-fit
    const s = Math.max(b.w / img.width, b.h / img.height), iw = img.width * s, ih = img.height * s;
    ctx.save(); ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, b.r); ctx.clip();
    ctx.drawImage(img, b.x + (b.w - iw) / 2, b.y + (b.h - ih) / 2, iw, ih); ctx.restore();
    const name = (o.name || '').trim();
    if (name) {
      await document.fonts.load(`500 ${NAME.size}px Figtree`);
      const size = fitSize(name);
      ctx.font = `500 ${size}px Figtree`;
      ctx.fillStyle = INK; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      if ('letterSpacing' in ctx) ctx.letterSpacing = `${size * .02}px`;
      ctx.fillText(name, W / 2, NAME.y);
    }
    return cv;
  }

  /** Mouse tilt for a .c3d card (fine pointers only, off for reduced motion). */
  function tilt3d(box, tilt, MAX = 3.4) { // max tilt in degrees, kept subtle on purpose
    if (!matchMedia('(hover:hover) and (pointer:fine)').matches || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
    box.addEventListener('pointermove', e => {
      const b = box.getBoundingClientRect();
      const x = Math.max(-1, Math.min(1, (e.clientX - (b.left + b.width / 2)) / (b.width / 2)));
      const y = Math.max(-1, Math.min(1, (e.clientY - (b.top + b.height / 2)) / (b.height / 2)));
      box.classList.add('hover');
      tilt.style.setProperty('--ry', `${(x * MAX).toFixed(2)}deg`);
      tilt.style.setProperty('--rx', `${(-y * MAX).toFixed(2)}deg`);
      tilt.style.setProperty('--hs', '1.01');
    });
    box.addEventListener('pointerleave', () => {
      box.classList.remove('hover');
      ['--rx', '--ry', '--hs'].forEach(k => tilt.style.removeProperty(k));
    });
  }

  return { W, H, BOX, NAME, BG, INK, fitSize, draw, tilt3d };
})();
