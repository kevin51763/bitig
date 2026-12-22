/* 冬天的装饰之五：对照转写页的霜窗。
   两栏输入框当作两扇结了霜的窗玻璃：没有字的地方慢慢结满冰花；字写到哪里，那里的霜就化开。
   转写一栏下面的空白处，像有人用手指在霜上写字：刚输入的词（没有输入时，轮流取文中的词）用原文写出来，
   字迹里透出窗外的雪和滑冰的人，水珠往下淌，过一阵又冻上。鼠标划过霜面，也会擦出一道。
   霜只在文字后面，不影响输入、选字和复制。 */
(function () {
  const X = SIYI.bingxi, { clamp, mix, smooth, actor, live, M, figure, BANNERS, KINDS, noise, fern, rng } = X, TAU = Math.PI * 2;
  const CELL = 8, FPS = 30, CLEAR = 18, SOFT = 64;   // CLEAR：离字多近的地方不结霜；SOFT：再往外多远结满（像素）
  const COLD = 7;                                     // 写在霜上的字，隔几秒写下一个
  const LOOK = {   // 霜和窗外的颜色：浅色页面、深色页面
    day: { haze: ['224,235,243', '196,214,229'], fern: '255,255,255', line: '120,156,196', sky: ['#1d3054', '#3d5f8f'], snow: '#dfeaf5', far: '#6f8fb8' },
    night: { haze: ['34,50,68', '52,76,102'], fern: '176,206,236', line: '20,32,48', sky: ['#070d18', '#13233f'], snow: '#a9c0dc', far: '#2c4467' }
  };
  const rand = (a, b) => a + Math.random() * (b - a);

  /* pane：一栏的外框；inner：和输入框同样排版的那层字（用来量字在哪里）；word()：要写的词，不写字的那一栏不给 */
  function glass(pane, inner, word) {
    const cv = document.createElement('canvas'); cv.className = 'winter-glass'; cv.setAttribute('aria-hidden', 'true'); pane.prepend(cv);
    const g = cv.getContext('2d'), calm = matchMedia('(prefers-reduced-motion: reduce)'), mk = () => document.createElement('canvas');
    let W = 0, H = 0, r = 1, cw, ch, h, goal, grain, look, P, ice, wipe, buf, mask, raf = 0, last = 0, vis = false, T = 0, fade = 0, boxes = [], stale = true, drops = [], snow = [], men = [], pen = null, job = null, idle = 1.2, lastWord = '', n = 0;
    const ctx = c => { const x = c.getContext('2d'); x.setTransform(r, 0, 0, r, 0, 0); return x; };

    function layout() {
      const w = pane.clientWidth, t = pane.clientHeight; if (!w || !t) return false; W = w; H = t; r = Math.min(2, devicePixelRatio || 1); P = X.palette(); look = P.shadow === '0,0,0' ? LOOK.night : LOOK.day;
      for (const c of [cv, ice = mk(), wipe = mk(), buf = mk()]) { c.width = W * r; c.height = H * r; } cv.style.width = W + 'px'; cv.style.height = H + 'px'; g.setTransform(r, 0, 0, r, 0, 0);
      const ow = cw, oh = ch, old = h; cw = Math.ceil(W / CELL) + 1; ch = Math.ceil(H / CELL) + 1; h = new Float32Array(cw * ch); goal = new Float32Array(cw * ch); grain = new Float32Array(cw * ch); mask = mk(); mask.width = cw; mask.height = ch;
      for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { const i = y * cw + x; if (old && x < ow && y < oh) h[i] = old[y * ow + x]; grain[i] = clamp(noise(x * CELL / 46 + 7, y * CELL / 46) * .65 + noise(x * CELL / 15, y * CELL / 15 + 5) * .35); }
      paintIce(); snow = Array.from({ length: Math.round(W * H / 5200) }, () => ({ x: rand(0, W), y: rand(0, H), v: rand(16, 42), s: rand(.8, 2.1), p: rand(0, 6) }));
      men = Array.from({ length: Math.max(3, Math.round(W / 130)) }, (_, i) => { const b = BANNERS[(i * 3 + (word ? 4 : 0)) % 8], a = actor({ rail: true, ...(i % 3 ? KINDS.bow(b) : KINDS.flag(b)), k: .5, x: i * 130 + rand(0, 40), y: H - rand(16, 58), v: rand(34, 52), d: 1 }); a.gen = (function* () { for (;;) { yield* M.glide(a, rand(.6, 3)); yield* M.trick(a); } })(); return a; }); stale = true; return true;
    }
    /* 霜面：一层薄霜，加上从四边长进来的大冰花 */
    function paintIce() {
      const c = ctx(ice), q = c.createLinearGradient(0, 0, W * .7, H), R = rng(word ? 3 : 8); q.addColorStop(0, `rgba(${look.haze[0]},.86)`); q.addColorStop(1, `rgba(${look.haze[1]},.94)`); c.fillStyle = q; c.fillRect(0, 0, W, H);
      const lines = []; for (let x = 10; x < W; x += 34 + R() * 30) { fern(lines, R, x, H, -Math.PI / 2 + (R() - .5) * 1.1, 40 + R() * 90, 0); if (R() < .8) fern(lines, R, x, 0, Math.PI / 2 + (R() - .5) * 1.1, 24 + R() * 54, 0); } for (let y = 14; y < H; y += 32 + R() * 30) { fern(lines, R, W, y, Math.PI + (R() - .5) * 1.1, 40 + R() * 90, 0); fern(lines, R, 0, y, (R() - .5) * 1.1, 24 + R() * 50, 0); }
      for (let i = 0; i < W * H / 9000; i++) { const x = R() * W, y = R() * H, l = 10 + R() * 20, a = R() * TAU; for (let j = 0; j < 6; j++) fern(lines, R, x, y, a + j * TAU / 6, l, 0, 1); }
      c.lineCap = 'round'; for (const [col, dx, al, wd] of [[look.line, .9, .42, 1.5], [look.fern, 0, .9, 1.35]]) { c.strokeStyle = `rgba(${col},${al})`; for (const [a, b, x, y, lw] of lines) { c.lineWidth = lw * wd; c.beginPath(); c.moveTo(a + dx, b + dx); c.lineTo(x + dx, y + dx); c.stroke(); } }
    }
    /* 量出字在哪里，定下每一格该不该结霜 */
    function measure() {
      stale = false; const o = pane.getBoundingClientRect(), t = document.createRange(); t.selectNodeContents(inner); boxes = [...t.getClientRects()].filter(b => b.width > 1 && b.height > 1 && b.right > o.left && b.left < o.right && b.bottom > o.top && b.top < o.bottom).map(b => [b.left - o.left, b.top - o.top, b.right - o.left, b.bottom - o.top]);
      if (!inner.textContent.trim()) boxes = [[20, 20, 90, 64]];   // 还没有字：给开头留一小块干净的地方
      goal.fill(1e9); const far = CLEAR + SOFT; for (const [x0, y0, x1, y1] of boxes) for (let y = Math.max(0, (y0 - far) / CELL | 0); y < Math.min(ch, (y1 + far) / CELL + 1); y++) for (let x = Math.max(0, (x0 - far) / CELL | 0); x < Math.min(cw, (x1 + far) / CELL + 1); x++) { const px = x * CELL, py = y * CELL, d = Math.hypot(Math.max(x0 - px, 0, px - x1), Math.max(y0 - py, 0, py - y1)), i = y * cw + x; if (d < goal[i]) goal[i] = d; }
      for (let i = 0; i < goal.length; i++) goal[i] = smooth((goal[i] - CLEAR) / SOFT);
    }
    /* 能写字的空白：字的下面或右边，取大的一块 */
    function room() { let b = 0, q = 0; for (const e of boxes) { b = Math.max(b, e[3]); q = Math.max(q, e[2]); } const low = [16, b + 44, W - 32, H - b - 58], side = [q + 44, 16, W - q - 60, H - 32], best = low[2] * low[3] > side[2] * side[3] ? low : side; return best[2] > 110 && best[3] > 84 ? best : null; }

    /* 在霜上写一个词 */
    function begin(o) {
      const [x, y, w, t] = room() || []; if (!w || !o || !o.text) return; const c = wipe.getContext('2d'); c.save(); c.font = `100px ${o.font}`; const m = c.measureText(o.text), L = m.width || 100; c.restore();
      const len = o.vertical ? t : w, wide = o.vertical ? w : t, size = Math.min(o.vertical ? 104 : 92, (len - 26) / L * 100, wide / 1.7); if (size < 22) return;
      const span = L * size / 100, across = size * .75, at = [.5, .24, .76, .38, .64][n++ % 5]; job = { ...o, size, span, up: m.actualBoundingBoxAscent * size / 100, dn: m.actualBoundingBoxDescent * size / 100, cx: o.vertical ? clamp(x + w * at, x + across, x + w - across) : clamp(x + w * at, x + span / 2 + 8, x + w - span / 2 - 8), cy: o.vertical ? y + 8 + span / 2 + Math.max(0, t - span - 16) * .3 : y + t * .5, p: 0, T: clamp(o.text.length * .16, .7, 2.6) }; lastWord = o.text;
    }
    function write(dt) {
      if (!job) return; const o = job, p0 = o.p; o.p = Math.min(1, o.p + dt / o.T); const c = ctx(wipe), rtl = o.dir === 'rtl'; c.save(); c.translate(o.cx, o.cy); if (o.vertical) c.rotate(o.vertical === 'rotated' ? -Math.PI / 2 : Math.PI / 2);
      const a = -o.span / 2 - 6 + (o.span + 12) * p0, b = -o.span / 2 - 6 + (o.span + 12) * o.p + 1; c.beginPath(); rtl ? c.rect(-b, -o.size * 1.5, b - a, o.size * 3) : c.rect(a, -o.size * 1.5, b - a, o.size * 3); c.clip();
      c.font = `${o.size}px ${o.font}`; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.direction = o.dir || 'ltr'; const by = (o.up - o.dn) / 2; c.lineJoin = 'round'; c.strokeStyle = 'rgba(0,0,0,.5)'; c.lineWidth = o.vertical === 'rotated' ? 4 : Math.max(5, o.size * .1); c.strokeText(o.text, 0, by); c.strokeStyle = '#000'; c.lineWidth = o.vertical === 'rotated' ? .6 : Math.max(1.6, o.size * .035); c.strokeText(o.text, 0, by); c.fillStyle = '#000'; c.fillText(o.text, 0, by); c.restore();
      if (o.p >= 1) { for (let i = 0; i < 4; i++) drops.push({ x: o.cx + (o.vertical ? rand(-.32, .3) * o.size : rand(-.45, .45) * o.span), y: o.vertical ? o.cy + rand(.1, .5) * o.span : o.cy + rand(0, .3) * o.size, v: 0, wait: rand(0, 1.8), r: rand(1.6, 2.6), end: rand(40, 130) }); job = null; idle = COLD; }
    }

    function frame(dt) {
      T += dt; if (stale) measure();
      let d = mask.getContext('2d').createImageData(cw, ch); for (let i = 0; i < h.length; i++) { const e = goal[i] - h[i]; h[i] += e > 0 ? Math.min(e, dt * .42) : Math.max(e, -dt * 1.7); d.data[i * 4 + 3] = 255 * smooth((h[i] * 1.95 - grain[i] * .95 - .08) / .46); } mask.getContext('2d').putImageData(d, 0, 0);
      const w = ctx(wipe); if ((fade += dt) > .14) { fade = 0; w.globalCompositeOperation = 'destination-out'; w.fillStyle = 'rgba(0,0,0,.02)'; w.fillRect(0, 0, W, H); w.globalCompositeOperation = 'source-over'; }   // 擦开的地方慢慢冻上
      if (word) { write(dt); if (!job && (idle -= dt) <= 0) { idle = 2; const o = word(lastWord); if (o) begin(o); } }
      for (const o of drops) { if ((o.wait -= dt) > 0) continue; o.v = Math.min(70, o.v + 60 * dt) * (Math.sin(T * 5 + o.x) > .55 ? .5 : 1); const y0 = o.y; o.y += o.v * dt; o.end -= o.v * dt; w.strokeStyle = 'rgba(0,0,0,.8)'; w.lineWidth = o.r * 1.5; w.lineCap = 'round'; w.beginPath(); w.moveTo(o.x, y0); w.lineTo(o.x + Math.sin(o.y * .1) * .4, o.y); w.stroke(); } drops = drops.filter(o => o.end > 0 && o.y < H);
      // 窗外：暮色、雪、远处滑冰的人。只从擦开的地方看得见
      const c = ctx(buf); c.globalCompositeOperation = 'copy'; const q = c.createLinearGradient(0, 0, 0, H); q.addColorStop(0, look.sky[0]); q.addColorStop(1, look.sky[1]); c.fillStyle = q; c.fillRect(0, 0, W, H); c.globalCompositeOperation = 'source-over'; c.fillStyle = look.far; c.globalAlpha = .5; c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= W; x += 20) c.lineTo(x, H - 66 - noise(x / 90, 3) * 16); c.lineTo(W, H); c.fill(); c.globalAlpha = 1;
      for (const a of men) { a.vx = a.v; a.x += a.v * dt; if (a.x > W + 50) a.x = -50; live(a, dt); } [...men].sort((a, b) => a.y - b.y).forEach(a => figure(c, P, a)); c.fillStyle = look.snow; for (const s of snow) { s.y += s.v * dt; s.x += Math.sin(T + s.p) * 8 * dt; if (s.y > H + 3) { s.y = -3; s.x = rand(0, W); } c.beginPath(); c.arc(s.x, s.y, s.s, 0, TAU); c.fill(); }
      const cut = (src, op) => { c.globalCompositeOperation = op; c.drawImage(src, 0, 0, W, H); }, thin = () => { c.globalCompositeOperation = 'destination-in'; c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.drawImage(mask, -CELL / 2, -CELL / 2, cw * CELL, ch * CELL); };
      cut(wipe, 'destination-in'); thin(); g.clearRect(0, 0, W, H); g.drawImage(buf, 0, 0, W, H); c.globalCompositeOperation = 'copy'; c.drawImage(ice, 0, 0, W, H); cut(wipe, 'destination-out'); thin(); g.drawImage(buf, 0, 0, W, H);
      for (const o of drops) if (o.wait <= 0) { g.fillStyle = look.snow; g.beginPath(); g.ellipse(o.x, o.y, o.r, o.r * 1.35, 0, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.arc(o.x - o.r * .3, o.y - o.r * .4, o.r * .32, 0, TAU); g.fill(); }
    }
    function step(now) { raf = 0; if (!vis) return; if (now - last >= 1000 / FPS - 3) { const dt = Math.min(.06, (now - last) / 1000); last = now; frame(dt); } raf = requestAnimationFrame(step); }
    const run = () => { if (!vis || raf) return; if (Math.abs(W - pane.clientWidth) > 1 || Math.abs(H - pane.clientHeight) > 1 || X.palette() !== P) if (!layout()) return; if (calm.matches) { measure(); h.set(goal); if (word) { const o = word(''); if (o) { begin(o); while (job) write(.1); } } frame(0); return; } last = performance.now(); raf = requestAnimationFrame(step); };
    const again = () => { stale = true; if (calm.matches && vis) { raf = 0; run(); } };
    new IntersectionObserver(e => { vis = e[e.length - 1].isIntersecting; run(); }).observe(pane); new ResizeObserver(() => { if (vis && pane.clientWidth) { layout(); if (!raf) run(); } }).observe(pane); new MutationObserver(again).observe(inner, { childList: true, subtree: true, characterData: true });
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (vis) layout(); }); for (const e of ['scroll', 'input']) pane.addEventListener(e, again, { capture: true, passive: true });
    pane.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || !wipe) return; const o = pane.getBoundingClientRect(), x = e.clientX - o.left, y = e.clientY - o.top; if (pen && T - pen.t < .3) { const c = ctx(wipe); c.lineCap = 'round'; for (const [wd, al] of [[30, .28], [22, .5], [15, 1]]) { c.strokeStyle = `rgba(0,0,0,${al})`; c.lineWidth = wd; c.beginPath(); c.moveTo(pen.x, pen.y); c.lineTo(x, y); c.stroke(); } } pen = { x, y, t: T }; }, { passive: true }); pane.addEventListener('pointerleave', () => { pen = null; });
    return { write(o) { if (o && o.text !== lastWord) { idle = COLD; begin(o); } }, _run(s) { cancelAnimationFrame(raf); raf = 1; for (let i = 0; i < s * 20; i++) frame(.05); } };
  }

  /* 从原文里取词：读者刚改过的那个词优先，否则按次序轮流 */
  const wordsOf = s => s.split(/[\s᠈᠉᠂᠃᠄᠅.,:;!?()།༎༔،؛·‧/]+/).filter(x => [...x].length > 1 && [...x].length < 22);
  function tool(src, dst, srcInner, dstInner, lang, more) {   // more：三栏编辑器中间那一栏的字，也结霜
    let at = 0, timer = 0, before = src.value; const pack = t => { const l = lang(), v = getComputedStyle(src); return t && l ? { text: t, font: v.fontFamily, vertical: l.vertical, dir: l.dir } : null; };
    const pane = dst.parentNode, w = glass(pane, dstInner, () => { const a = wordsOf(src.value); return a.length ? pack(a[at++ % a.length]) : null; }), v = glass(src.parentNode, srcInner); if (more) glass(more.closest('.field'), more);
    const typed = () => { clearTimeout(timer); timer = setTimeout(() => { const now = src.value; let i = 0; while (i < now.length && now[i] === before[i]) i++; before = now; const a = wordsOf(now.slice(0, i + 1)), all = wordsOf(now); if (all.length) w.write(pack(all[clamp(a.length - 1, 0, all.length - 1)])); }, 420); };
    for (const t of [src, dst]) t.addEventListener('input', typed); return [w, v];
  }
  Object.assign(X, { glass: tool });
})();
