([zone]) => {
  const W = innerWidth, H = innerHeight, issues = [];
  const visible = (e) => { let o = 1; for (let n = e; n && n.nodeType === 1; n = n.parentElement) {
      const cs = getComputedStyle(n); if (cs.display === 'none' || cs.visibility === 'hidden') return false;
      if (/100%/.test(cs.clipPath)) return false;  // fully masked (mask-reveal not started yet)
      o *= +cs.opacity; }
    const b = e.getBoundingClientRect();  // entirely off-canvas = mid-animation, not a layout bug
    if (b.right <= 0 || b.left >= W || b.bottom <= 0 || b.top >= H) return false;
    return o > 0.15; };
  const glyphBox = (e) => { const r = document.createRange(); r.selectNodeContents(e);
      const rs = [...r.getClientRects()]; if (!rs.length) return e.getBoundingClientRect();
      return {left: Math.min(...rs.map(x => x.left)), right: Math.max(...rs.map(x => x.right)),
              top: Math.min(...rs.map(x => x.top)), bottom: Math.max(...rs.map(x => x.bottom)),
              get width() { return this.right - this.left; }, get height() { return this.bottom - this.top; }}; };
  document.querySelectorAll('img').forEach(i => { if (!i.complete || !i.naturalWidth)
    issues.push({severity:'high', problem:`image failed to load: ${i.getAttribute('src')}`, fix_hint:'use an available asset path'}); });
  const texts = [...document.querySelectorAll('#canvas *')].filter(e =>
    [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && !e.closest('.ex-back') && visible(e));
  texts.forEach(e => {
    const r = glyphBox(e), t = e.textContent.trim().slice(0, 30);
    const cs = getComputedStyle(e);
    if (cs.visibility === 'hidden' || +cs.opacity === 0 || r.width === 0) return;
    if (e.scrollWidth > e.clientWidth + 3 && cs.overflow !== 'visible')
      issues.push({severity:'high', problem:`text '${t}' overflows its box`, fix_hint:'shorten or reduce font-size'});
    if (r.right > W + 2 || r.bottom > H + 2 || r.left < -2 || r.top < -2)
      if (!e.closest('[data-bleed]'))
        issues.push({severity:'high', problem:`text '${t}' is cut off by the canvas edge`, fix_hint:'move inside, or mark decorative bleed text with data-bleed'});
    if (zone && !e.closest('[data-bleed]') && (r.top < zone.top*H || r.bottom > (1-zone.bottom)*H || r.right > (1-zone.right)*W || r.left < zone.left*W))
      issues.push({severity:'medium', problem:`text '${t}' is inside the platform UI safe zone`, fix_hint:'keep key text in the safe area'});
    const px = parseFloat(cs.fontSize);
    if (px < W * 0.022) issues.push({severity:'medium', problem:`text '${t}' is ${px}px - too small on a phone`, fix_hint:'enlarge or cut'});
  });
  // overlapping text blocks (a classic amateur mistake)
  const ink = (b) => { const i = b.height * 0.16; return {left: b.left, right: b.right, top: b.top + i, bottom: b.bottom - i,
      width: b.width, height: b.height - 2 * i}; };
  const blocks = texts.filter(e => !e.closest('[data-bleed]')).map(e => [e, ink(glyphBox(e))]);
  for (let i = 0; i < blocks.length; i++) for (let j = i + 1; j < blocks.length; j++) {
    const [a, ra] = blocks[i], [b, rb] = blocks[j];
    if (a.contains(b) || b.contains(a) || a.closest('.ex-front') && b.closest('.ex-front')) continue;
    const ox = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
    const oy = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
    const minArea = Math.min(ra.width * ra.height, rb.width * rb.height);
    if (ox > 6 && oy > 6 && ox * oy > 0.15 * minArea) issues.push({severity:'high',
      problem:`text '${a.textContent.trim().slice(0,20)}' overlaps '${b.textContent.trim().slice(0,20)}'`,
      fix_hint:'re-space the layout so text blocks do not collide'});
  }
  return issues;
}
