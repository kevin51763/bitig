/* 冬天的装饰之二：动作，以及结冰、化冰。
   前半是人物的动作：跳跃、旋转、燕式、蹲滑、倒立……每个动作是一段小程序，一步一步往下走。
   后半是冰面：结冰时冰花从输入框向外铺开，化冰时处处化出水洼，连成一片后消失，人物随脚下的冰一起隐去。
   首页的快慢在 TIME 里改（单位是秒）；词典页的写在 scenes.js 里 dict 的 box，freeze 是结冰，melt 是化冰。 */
(function () {
  const X = SIYI.bingxi, { pose, skate, stand, clamp, mix, smooth, TAU } = X;
  const TIME = { freeze: 2.3, melt: 2.0 };

  /* ---------- 人物 ---------- */
  const actor = o => Object.assign({ x: 0, y: 0, vx: 0, vy: 0, k: .45, z: 0, yo: 0, head: 1.2, yaw: 1.2, t: Math.random() * 9, ph: Math.random() * 6, seed: Math.random() * 6, wind: -.3, whirl: 0, pose: stand(0), rate: 13, dress: { robe: 'robe', trim: 'robe2' } }, o);
  const DEPTH = .5;   // 冰面是斜着看的，前后的距离缩短一半
  /* 每一帧：先走一步动作，再算位置、朝向，最后把姿势往目标姿势靠近 */
  function live(a, dt) {
    a.dt = dt; a.t += dt; a.tp = null; a.want = null; a.rate = 13;
    if (a.gen && a.gen.next().done) a.gen = null;
    if (!a.rail) {
      if (a.want) { const q = 1 - Math.exp(-dt * (a.want.q || 2.8)); a.vx += (a.want.x - a.vx) * q; a.vy += (a.want.y - a.vy) * q; }
      else { const q = Math.exp(-dt * (a.coast ? .25 : 4)); a.vx *= q; a.vy *= q; }
      a.x += a.vx * dt; a.y += a.vy * dt * DEPTH;
    }
    const v = Math.hypot(a.vx, a.vy), u = a.k / .45; a.ph += v * dt / (27 * u);
    let aim = a.face; if (v > 9 * u && !a.lock) { const h = Math.atan2(a.vy, a.vx); aim = h + .45 * Math.cos(h); }
    if (aim != null) { const d = Math.atan2(Math.sin(aim - a.head), Math.cos(aim - a.head)); a.head += d * (1 - Math.exp(-dt * 6)); }
    a.yaw = a.head + a.yo;
    const tp = a.tp || (v > 12 * u ? skate(a.ph, clamp(v / (62 * u), .3, 1)) : stand(a.t)), q = 1 - Math.exp(-dt * a.rate);
    for (let i = 0; i < tp.length; i++) a.pose[i] += (tp[i] - a.pose[i]) * q;
    a.wind += (clamp(-a.vx / (58 * u) + Math.sin(a.t * .7 + a.seed) * .18 - .1, -1, 1) - a.wind) * (1 - Math.exp(-dt * 4));
  }

  /* ---------- 动作 ---------- */
  function* span(a, T, fn) { let t = 0; while (t < T) { t += a.dt; fn(Math.min(1, t / T), t); yield; } }
  const M = {
    span,
    *glide(a, T) { a.coast = true; yield* span(a, T, () => {}); },
    /* 跳：先下蹲，腾空时转身或劈腿，落地屈膝 */
    *jump(a, o = {}) {
      const turns = o.turns ?? 1, d = o.dir || (Math.random() < .5 ? 1 : -1), h = o.h || 34; a.coast = true;
      yield* span(a, .2, u => { a.rate = 24; a.tp = pose({ H: 44 - 14 * u, p: .4, L: [5, 5, 9, 0], R: [-3, 5, 9, 0], l: [-16, 12, -20] }); });
      a.mood = 'joy';
      yield* span(a, .4 + h / 130, u => {
        a.rate = 26; a.z = h * 4 * u * (1 - u); a.yo = d * TAU * turns * smooth(u); a.whirl = turns ? .8 * Math.sin(u * Math.PI) : 0;
        a.tp = turns ? pose({ H: 45, p: 0, L: [5, 2, 13, -.6], R: [-8, 2, 19, -.9], l: [6, 4, 25], hp: -.1 }) : pose({ H: 42, p: .12, L: [30, 3, 27, .5], R: [-31, 3, 27, -1.3], l: [2, 27, 13], hp: -.15 });
      });
      a.z = a.yo = a.whirl = 0;
      yield* span(a, .3, u => { a.rate = 22; a.tp = pose({ H: 32 + 10 * u, p: .35, L: [4, 4, 9, 0], R: [-20 * u, 6, 9 + 9 * u, -.7], l: [4, 28, 2] }); });
      a.mood = null;
    },
    /* 旋转：立转、蹲转、燕式转 */
    *spin(a, o = {}) {
      const n = o.n || 3, d = o.dir || (Math.random() < .5 ? 1 : -1), kind = o.kind ?? (Math.random() * 3 | 0); a.coast = false;
      yield* span(a, .5 + n * .36, u => {
        a.rate = 15; const e = u < .5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u), m = Math.sin(u * Math.PI); a.yo = d * TAU * n * e; a.whirl = m;
        const open = u < .16 || u > .86;
        a.tp = open ? pose({ p: .05, R: [-10, 8, 14, -.4], l: [4, 28, 0] })
          : kind === 1 ? pose({ H: 23, p: .3, L: [1, 1, 9, 0], R: [30, 3, 15, .3], l: [25, -2, 2] })
          : kind === 2 ? pose({ H: 42, p: 1, hp: -.7, L: [2, 1, 9, 0], R: [-35, 2, 45, -1.45], l: [0, 28, 3] })
          : pose({ H: 46, p: -.06, L: [0, 1, 9, 0], R: [9, 2, 25, -.3], l: u < .5 ? [13, -4, -7] : [3, 4, 28], hp: -.2 });
      });
      a.yo = a.whirl = 0;
    },
    /* 燕式：俯身展臂，一腿后抬 */
    *swallow(a, T = 1.7) { a.coast = true; yield* span(a, T, (u, t) => { a.rate = 8; a.tp = pose({ H: 42, p: .98, hp: -.75, r: Math.sin(t * 3) * .05, L: [3, 1, 9, 0], R: [-34, 2, 47, -1.45], l: [0, 30, 2 + Math.sin(t * 4) * 3] }); }); },
    /* 蹲滑：一腿前伸 */
    *crouch(a, T = 1.6) { a.coast = true; yield* span(a, T, () => { a.rate = 9; a.tp = pose({ H: 20, p: .34, L: [1, 3, 9, 0], R: [31, 3, 14, .35], l: [24, 7, 3] }); }); },
    /* 金鸡独立 */
    *crane(a, T = 1.5) { a.coast = true; yield* span(a, T, (u, t) => { a.rate = 9; a.tp = pose({ H: 46, p: -.05, r: Math.sin(t * 5) * .06, L: [0, 1, 9, 0], R: [15, 4, 33, -.5], l: [2, 22, 20], r2: [6, 26, 6] }); }); },
    /* 倒滑：转身背着滑一段，再转回来 */
    *back(a, T = 2) { const d = Math.random() < .5 ? 1 : -1; a.coast = true; yield* span(a, T, u => { a.yo = d * Math.PI * smooth(Math.min(u, 1 - u) * 4); a.tp = skate(a.ph, .55); }); a.yo = 0; },
    *wave(a, T = 1.4) { yield* span(a, T, (u, t) => { a.mood = 'joy'; a.tp = pose({ p: 0, L: [1, 5, 9, 0], l: [4, 9, -21], r2: [3, 9 + Math.sin(t * 13) * 8, 25] }); }); a.mood = null; },
    *cheer(a, n = 2) { for (let i = 0; i < n; i++) yield* span(a, .46, u => { a.rate = 20; a.mood = 'joy'; a.z = 15 * 4 * u * (1 - u); a.tp = pose({ H: 44, p: -.05, L: [4, 7, 11, 0], R: [-5, 7, 13, -.4], l: [2, 11, 26] }); }); a.z = 0; a.mood = null; },
    /* 打趔趄：晃几晃又站稳 */
    *wobble(a, T = 1) { a.coast = true; yield* span(a, T, (u, t) => { a.rate = 20; const s = Math.sin(t * 13) * (1 - u); a.mood = 'oh'; a.tp = pose({ H: 40, p: .1 - s * .3, r: s * .4, L: [9 + 9 * s, 6, 9, 0], R: [-9 + 7 * s, 8, 11, 0], l: [14 * s, 22, 16 * s + 4], r2: [-14 * s, 22, 4 - 18 * s] }); }); a.mood = null; },
    /* 摔倒：脚下一滑，坐在冰上，还要往前溜一段 */
    *fall(a) {
      a.coast = true; a.mood = 'oh';
      yield* span(a, .5, (u, t) => { a.rate = 22; const s = Math.sin(t * 19); a.tp = pose({ H: 42 - 5 * u, p: .15 - .7 * u, r: s * .28, L: [8 + 22 * u, 6, 9 + 12 * u, .5], R: [2 + 12 * u, 7, 9, .3], l: [12 * s, 20, 18 * s + 6], r2: [-12 * s, 20, 6 - 18 * s] }); });
      a.down = true;
      yield* span(a, .55, u => { a.rate = 20; a.z = 5 * Math.sin(Math.min(1, u * 1.6) * Math.PI) * (u < .62 ? 1 : 0); a.tp = M.SIT(8 + 14 * (1 - u)); }); a.z = 0; a.coast = false;
    },
    SIT: (u = 8) => pose({ H: 11.5, p: -.3, L: [33, 7, u, .5], R: [29, 9, u, .5], l: [-15, 8, -20], hp: .15 }),
    *rise(a) {
      yield* span(a, .55, () => { a.rate = 9; a.tp = pose({ H: 25, p: .5, L: [12, 5, 9, 0], R: [-13, 6, 7, -1.2], l: [15, 9, -17] }); }); a.down = false; a.mood = null;
      yield* span(a, .7, (u, t) => { a.rate = 9; a.tp = pose({ p: .25, r: .12, l: [6, 12, -14], r2: [-7, 3, -24 + Math.sin(t * 24) * 3] }); });   // 拍拍袍子
    },
    /* 往某处滑去；o.thru 为真时经过那里不停 */
    *go(a, x, y, o = {}) {
      const u = a.k / .45, v = (o.v || 60) * u; a.coast = false;
      for (let n = 0; n < 1500; n++) { const p = typeof x === 'function' ? x() : [x, y], dx = p[0] - a.x, dy = (p[1] - a.y) / DEPTH, d = Math.hypot(dx, dy); if (d < (o.r || 7)) break; const s = o.thru ? v : Math.min(v, 10 + d * 1.7); a.want = { x: dx / d * s, y: dy / d * s }; if (o.tp) a.tp = o.tp(); yield; }
    },
    face(a, x, y) { const h = Math.atan2((y - a.y) / DEPTH, x - a.x); a.face = h + .5 * Math.cos(h); },
    /* 倒立：先俯身撑冰，再把两腿举起来 */
    *handstand(a, T = 2.6) {
      a.coast = true; yield* span(a, .35, () => { a.rate = 12; a.tp = pose({ H: 34, p: 1.5, L: [2, 5, 9, 0], R: [-8, 5, 10, -.5], l: [4, 6, 22] }); });
      yield* span(a, T, (u, t) => { a.rate = 11; const k = Math.sin(t * 3) * 7; a.tp = pose({ H: 63, p: Math.PI * .985, L: [k, 5, 98, 0], R: [-k, 5, 96, 0], l: [0, 6, 27], hp: -.35 }); });
      yield* span(a, .4, () => { a.rate = 12; a.tp = pose({ H: 34, p: 1.2, L: [6, 5, 9, 0], R: [-10, 5, 10, -.5], l: [8, 8, 10] }); });
    },
    /* 舞双刀 */
    *blades(a, T = 3) { a.coast = true; yield* span(a, T, (u, t) => { a.rate = 14; const s = Math.sin(t * 4), c = Math.cos(t * 4), m = skate(a.ph, .7); a.tp = m; m[11] = 12 + 8 * s; m[12] = 10 + 9 * c; m[13] = 6 + 16 * s; m[14] = 12 - 8 * s; m[15] = 10 - 9 * c; m[16] = 6 - 16 * s; }); },
    /* 弄幡：长幡立在手上，另一手平衡 */
    *banner(a, T = 3) { a.coast = true; yield* span(a, T, (u, t) => { const m = skate(a.ph, .7); a.tp = m; m[1] = 0; m[14] = 19; m[15] = 12; m[16] = -5 + Math.sin(t * 2.4) * 3; m[11] = -4; m[12] = 25; m[13] = 6; m[17] = -.25; }); },
    /* 打腰鼓 */
    *drumming(a, T = 3) { a.coast = true; yield* span(a, T, (u, t) => { const m = skate(a.ph, .8), s = Math.sin(t * 11); a.tp = m; a.rate = 20; m[11] = 15; m[12] = 3; m[13] = -6 + 15 * Math.max(0, s); m[14] = 15; m[15] = 3; m[16] = -6 + 15 * Math.max(0, -s); }); },
    /* 随便来一个动作 */
    *trick(a) {
      const r = Math.random();
      if (r < .2) yield* M.jump(a, { turns: Math.random() < .3 ? 2 : 1, h: 30 + Math.random() * 14 }); else if (r < .34) yield* M.jump(a, { turns: 0, h: 30 });
      else if (r < .54) yield* M.spin(a, { n: 2 + (Math.random() * 3 | 0) }); else if (r < .68) yield* M.swallow(a); else if (r < .78) yield* M.crouch(a); else if (r < .88) yield* M.crane(a); else if (r < .96) yield* M.back(a); else yield* M.wobble(a);
    }
  };

  /* ---------- 冰面 ---------- */
  const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = smooth(x - i), v = smooth(y - j); return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v); };

  /* 一处冰面。
     host   放画布的元素
     box()  画布的位置（left、top）、大小（W、H），冰花从哪一点（sx、sy）铺开；放不下时返回 null
     input  要结霜的输入框（可不写）
     build(B)  布置场景，返回 { ground 画冰面, update 走一步, draw 画人物, over 画最上面一层 }
     返回 { freeze 结冰, melt 化冰, fit 版面变了重新量, thaw(是否) 只化输入框上的霜 } */
  function stage({ host, box, input, build }) {
    const cv = document.createElement('canvas'), fr = document.createElement('canvas'), N = 4, FPS = 40;
    cv.className = 'winter-ice'; fr.className = 'winter-frost'; for (const c of [cv, fr]) c.setAttribute('aria-hidden', 'true');
    host.prepend(cv); if (input) input.parentNode.append(fr);
    const g = cv.getContext('2d'), fg = fr.getContext('2d'), calm = matchMedia('(prefers-reduced-motion: reduce)');
    let mode = 'off', raf = 0, last = 0, T = 0, fz = 0, ml = 0, B, P, sc, F, Mf, A, fw, fh, mask, rim, bg, buf, iw = 0, ih = 0, seen = true, ferns = [], drops = [], fq = 0, thawed = false;

    function layout() {
      const b = box(); if (!b || b.W < 60 || b.H < 60) return false;
      B = b; P = X.palette(); const dpr = Math.min(2, devicePixelRatio || 1);
      const size = (c, l, t, w, h) => { c.width = w * dpr; c.height = h * dpr; c.style.cssText = `left:${l}px;top:${t}px;width:${w}px;height:${h}px`; c.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0); };
      size(cv, B.left, B.top, B.W, B.H);
      if (input) { const i = input.getBoundingClientRect(), pr = input.parentNode.getBoundingClientRect(), bw = input.parentNode.clientLeft; iw = i.width; ih = i.height; size(fr, i.left - pr.left - bw, i.top - pr.top - bw, iw, ih + 26); ferns = X.ferns(iw, ih, 5); }
      sc = build(B, P);
      // 结冰、化冰的先后：每一小格何时冻上、何时化开
      fw = Math.ceil(B.W / N); fh = Math.ceil(B.H / N); F = new Float32Array(fw * fh); Mf = new Float32Array(fw * fh); A = new Float32Array(fw * fh);
      const far = Math.max(B.sx, B.W - B.sx, (B.H - B.sy) * 1.7);
      for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) {
        const px = x * N, py = y * N, dx = px - B.sx, dy = (py - B.sy) * 1.7, d = Math.hypot(dx, dy) / far, an = Math.atan2(dy, dx), spike = Math.abs(noise(an * 9 + 20, d * 2) - .5) * 1.2 + Math.abs(noise(an * 31, d * 7) - .5) * .5;
        F[y * fw + x] = clamp(d * .74 + spike * .26); Mf[y * fw + x] = clamp((noise(px / 105 + 3, py / 48) * .72 + noise(px / 34, py / 17 + 9) * .28 - .18) / .64);
      }
      const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
      mask = mk(fw, fh); rim = mk(fw, fh); bg = mk(cv.width, cv.height); buf = mk(cv.width, cv.height); const c = bg.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); sc.ground(c, P); return true;
    }

    /* 输入框上的霜。q 是霜的多少；化霜时水珠从框沿滴下来 */
    function frost(q, wet, dt) {
      if (!input) return; const w = iw, h = ih, c = P.frost; fg.clearRect(0, 0, w, h + 26);
      if (q > 0) {
        fg.save(); fg.beginPath(); fg.roundRect ? fg.roundRect(0, 0, w, h, B.radius ?? 6) : fg.rect(0, 0, w, h); fg.clip(); const e = 12 * q;
        for (const [x0, y0, x1, y1] of [[0, 0, 0, e], [0, h, 0, h - e], [0, 0, e, 0], [w, 0, w - e * 3, 0]]) { const s = fg.createLinearGradient(x0, y0, x1, y1); s.addColorStop(0, `rgba(${c},${.34 * q})`); s.addColorStop(1, `rgba(${c},0)`); fg.fillStyle = s; fg.fillRect(0, 0, w, h); }
        fg.lineCap = 'round'; fg.strokeStyle = `rgba(${c},.62)`; for (const [a, b, x, y, lw, at] of ferns) { if (at > q * 1.35) continue; fg.lineWidth = lw; fg.beginPath(); fg.moveTo(a, b); fg.lineTo(x, y); fg.stroke(); }
        fg.restore();
      }
      if (wet && Math.random() < dt * 16) drops.push({ x: 8 + Math.random() * (w - 16), y: h + 1, v: 0, r: 1.4 + Math.random() * 1.3, hang: .16 });
      for (const d of drops) { if ((d.hang -= dt) < 0) { d.v += 230 * dt; d.y += d.v * dt; } const s = Math.min(1, d.v / 60); fg.globalAlpha = clamp((h + 26 - d.y) / 12); fg.fillStyle = `rgba(${c},.75)`; fg.beginPath(); fg.ellipse(d.x, d.y, d.r * (1 - s * .25), d.r * (1 + s * .7), 0, 0, TAU); fg.fill(); fg.globalAlpha = 1; }
      drops = drops.filter(d => d.y < h + 26);
    }

    function field() {   // 眼下每一格的冰有多厚
      const a = mask.getContext('2d').createImageData(fw, fh), b = rim.getContext('2d').createImageData(fw, fh), f = fz * 1.16, m = ml * 1.24, col = (ml > 0 ? P.frost : P.rim).split(',');
      for (let i = 0; i < A.length; i++) {
        const u = fz >= 1 ? 1 : clamp((f - F[i]) / .1), v = ml <= 0 ? 1 : smooth((Mf[i] + .1 - m) / .17 + .5), q = A[i] = Math.min(u, v), e = 4 * q * (1 - q); a.data[i * 4 + 3] = q * 255;
        b.data[i * 4] = +col[0]; b.data[i * 4 + 1] = +col[1]; b.data[i * 4 + 2] = +col[2]; b.data[i * 4 + 3] = e * (ml > 0 ? 95 : 200);
      }
      mask.getContext('2d').putImageData(a, 0, 0); rim.getContext('2d').putImageData(b, 0, 0);
    }
    const solid = () => fz >= 1 && ml <= 0, thick = (x, y) => solid() ? 1 : A[clamp(Math.floor(y / N), 0, fh - 1) * fw + clamp(Math.floor(x / N), 0, fw - 1)];

    function paint() {
      const { W, H } = B; g.clearRect(0, 0, W, H);
      if (solid()) g.drawImage(bg, 0, 0, W, H);
      else {
        field(); const c = buf.getContext('2d'), q = buf.width / W; c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
        for (const [top, under] of [[bg, mask], [rim, bg]]) { c.globalCompositeOperation = 'copy'; top === bg ? c.drawImage(bg, 0, 0) : c.drawImage(top, 0, 0, fw * N * q, fh * N * q); c.globalCompositeOperation = 'destination-in'; under === bg ? c.drawImage(bg, 0, 0) : c.drawImage(under, 0, 0, fw * N * q, fh * N * q); g.drawImage(buf, 0, 0, W, H); }
      }
      const list = []; sc.draw((y, fn, x, own) => list.push([y, fn, x, own]), g, P, T);
      for (const [, fn, x, own] of list.sort((a, b) => a[0] - b[0])) { const q = thick(x, own); if (q <= .02) continue; g.globalAlpha = q; fn(); g.globalAlpha = 1; }
      if (sc.over) sc.over(g, P, T);
    }
    function advance(dt) {
      T += dt; if (fz < 1 && mode === 'on') fz = Math.min(1, fz + dt / (B.freeze || TIME.freeze)); if (mode === 'melt') ml = Math.min(1, ml + dt / (B.melt || TIME.melt));
      sc.update(dt, T, { leaving: mode === 'melt' });
      const want = mode === 'on' && !thawed ? smooth(fz * 1.25) : 0, was = fq; fq += clamp(want - fq, -dt / .9, dt / 1.4); if (fq !== was || drops.length || want < was) frost(fq, fq < was, dt);
    }
    function step(now) {
      raf = 0; if (now - last < 1000 / FPS - 3) { raf = requestAnimationFrame(step); return; }
      const dt = Math.min(.05, (now - last) / 1000 || 0); last = now; advance(dt); paint();
      if (mode === 'melt' && ml >= 1 && !drops.length) { mode = 'off'; g.clearRect(0, 0, B.W, B.H); if (input) fg.clearRect(0, 0, iw, ih + 26); return; }
      if (seen) raf = requestAnimationFrame(step);
    }
    const run = () => { if (!raf && seen && mode !== 'off' && !calm.matches) { last = performance.now(); raf = requestAnimationFrame(step); } };
    const still = () => { fz = 1; for (let i = 0; i < 90; i++) sc.update(.03, i * .03, {}); paint(); frost(thawed ? 0 : 1, false, 0); };   // 读者设了“减少动态效果”：只画一幅静止的画
    function freeze() { if (mode === 'on') return fit(); if (!layout()) return; mode = 'on'; fz = ml = T = fq = 0; drops = []; calm.matches ? still() : run(); }
    function melt() { if (mode !== 'on') return; if (calm.matches) { mode = 'off'; g.clearRect(0, 0, B.W, B.H); if (input) fg.clearRect(0, 0, iw, ih + 26); return; } mode = 'melt'; run(); }
    function fit() { if (mode !== 'on') return; const b = box(); if (!b) return melt(); if (['left', 'top', 'W', 'H'].every(k => Math.abs(b[k] - B[k]) < 2) && X.palette() === P) return; if (layout()) { fz = 1; calm.matches ? still() : (frost(fq, false, 0), paint(), run()); } }
    let rw = 0; const later = () => { clearTimeout(rw); rw = setTimeout(fit, 160); }; addEventListener('resize', later); matchMedia('(prefers-color-scheme: dark)').addEventListener('change', later); new ResizeObserver(later).observe(host);
    new IntersectionObserver(e => { seen = e[e.length - 1].isIntersecting; run(); }).observe(cv);
    return { freeze, melt, fit, thaw(on) { if (thawed === on) return; thawed = on; if (calm.matches && mode === 'on') frost(on ? 0 : 1, false, 0); }, get mode() { return mode; }, get scene() { return sc; }, _sim(s) { cancelAnimationFrame(raf); raf = 1; fz = 1; fq = 1; for (let i = 0; i < s / .033; i++) advance(.033); paint(); frost(thawed ? 0 : 1, false, 0); } };
  }

  /* 霜花：从四边往里长，主枝两侧斜出小枝。返回一条条短线 [x0, y0, x1, y1, 粗细, 先后] */
  function ferns(w, h, seed) {
    const r = X.rng(seed), out = [];
    for (let x = 6; x < w; x += 13 + r() * 17) { const e = Math.min(x, w - x) / w; for (const top of [1, 0]) fern(out, r, x + r() * 8, top ? 0 : h, (top ? 1 : -1) * Math.PI / 2 + (r() - .5) * 1.5, 4 + r() * r() * 15 + (e < .05 ? 4 : 0), r() * .3 + e * .7); }
    for (const [x, d] of [[0, 1], [w, -1]]) for (const y of [0, h]) fern(out, r, x, y, Math.atan2(y ? -1 : 1, d * (d > 0 ? 1.1 : 1.9)), d > 0 ? 17 : 34, 0);
    fern(out, r, w, h * .5, Math.PI + .12, 27, .05); return out;
  }
  function fern(out, r, x, y, a, len, at, dep = 0) {
    const n = Math.max(4, len / 2.4 | 0), curl = (r() - .5) * 1.1; let px = x, py = y;
    for (let i = 0; i < n; i++) {
      a += curl / n; const u = i / n, qx = px + Math.cos(a) * len / n, qy = py + Math.sin(a) * len / n; out.push([px, py, qx, qy, (dep ? .55 : .95) * (1 - u * .5), at + u * .4]); px = qx; py = qy;
      const l = len * (dep ? .26 : .4) * Math.sin((1 - u) * 1.5) * (.7 + r() * .6);
      if (l > 1.4 && (!dep || i % 2) && !(len > 24 && i % 3)) for (const s of [-1, 1]) dep || l < 4 ? out.push([px, py, px + Math.cos(a + s * .95) * l, py + Math.sin(a + s * .95) * l, .5, at + u * .4 + .06]) : fern(out, r, px, py, a + s * .95, l, at + u * .4 + .05, 1);
    }
  }
  Object.assign(X, { actor, live, M, DEPTH, stage, ferns });
})();
