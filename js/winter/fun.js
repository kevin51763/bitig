/* 冬天的装饰之四：首页的趣味栏目“冰嬉”。几组小画轮流出现，每组八幅；点一幅带满文词的，到满汉词典里查这个词。
   GROUPS 里每组写 name（组名）和 items（八幅）。每幅写：
     zh    名字
     w     满文转写，要在满汉词典里查得到；没有就不写
     draw  画什么：thing('…') 是 figure.js 里 THINGS 的一件用品；act(…) 是一个人反复做的动作；别的见下面各个函数
   换组的快慢改 EVERY（秒）。鼠标停在画上时不换；读者自己点了组名，就停在那一组。 */
(function () {
  const X = SIYI.bingxi, { actor, live, M, pose, skate, stand, figure, clamp, mix, smooth, KINDS, BANNERS, THINGS } = X, { span } = M;
  const EVERY = 14, PIC = 184;   // PIC 是每幅画的高度（像素）
  const rand = (a, b) => a + Math.random() * (b - a);
  const GAIN = .96;   // 小人的大小

  /* 每幅画是一个函数：给它格子的宽度 w，返回 (g, P, dt, t) => 画一帧。原点在格子底边的中点 */
  const thing = n => w => { const k = Math.min(1.12, w / 190); return (g, P, dt, t) => { g.save(); g.translate(0, -8); g.scale(k, k); THINGS[n](g, P, t); g.restore(); }; };
  const man = (o, script) => { const a = actor(Object.assign({ rail: true, y: -8, seed: rand(0, 6), v: 34, d: 1, dress: { robe: 'robe', trim: 'robe2' } }, o)); a.home = a.x; a.k = (o.s || 1); a.gen = script && script(a); return a; };
  const step = (a, dt, k, roam = 0) => { const s = a.scale0 ?? (a.scale0 = a.k); a.k = s * k; a.vx = a.d * a.v * a.k / .45; a.x = a.home * k / GAIN + Math.sin(a.t * .8 + a.seed) * roam; live(a, dt); };
  /* 一个或几个人，各自反复做动作 */
  const act = (...list) => w => { const k = Math.min(GAIN, w / 232), men = list.map(f => f()); return (g, P, dt) => { for (const a of men) step(a, dt, k, a.roam || 0); for (const a of [...men].sort((m, n) => m.y - n.y)) figure(g, P, a); }; };
  const loop = fn => function* (a) { yield* span(a, rand(.1, 1.2), () => {}); for (;;) { yield* fn(a); yield* M.glide(a, rand(.4, 1.3)); } };
  const D = { red: { robe: 'red', trim: 'gold' }, blue: { robe: 'robe', vest: 'red', trim: 'gold' }, ochre: { robe: 'ochre', trim: 'gold' }, white: { robe: 'white', trim: 'red' }, green: { robe: 'green', trim: 'white' }, plum: { robe: 'plum', trim: 'gold' }, vest: { robe: 'robe', vest: 'ochre', trim: 'gold' }, yellow: { robe: 'yellow', trim: 'robe' }, azure: { robe: 'blue', vest: 'white', trim: 'blue' } };

  /* 八旗：一名旗手，一名弓手，隔开站，各做各的 */
  const banner = i => w => {
    const k = Math.min(GAIN, w / 232), b = BANNERS[i], men = [man({ ...KINDS.flag(b), x: -64 }, function* (a) { yield* M.glide(a, rand(.1, 2)); for (;;) { const r = Math.random(); if (r < .3) yield* M.jump(a, { turns: Math.random() < .6 ? 1 : 0, h: 24 }); else if (r < .62) yield* M.spin(a, { kind: Math.random() < .6 ? 0 : 1 }); else if (r < .8) yield* M.crouch(a); else yield* M.crane(a); yield* M.glide(a, rand(.6, 2)); } }),
      man({ ...KINDS.bow(b), x: 68, d: -1, y: -4 }, function* (a) { yield* M.glide(a, rand(.1, 2)); for (;;) { const r = Math.random(); if (r < .4) yield* shoot(a); else if (r < .7) yield* M.spin(a, { kind: 0 }); else if (r < .85) yield* M.jump(a, { h: 26 }); else yield* M.crane(a); yield* M.glide(a, rand(.5, 1.8)); } })];
    return (g, P, dt) => { for (const a of men) { step(a, dt, k, 4); if (a.shot) aim(g, P, a, dt); else a.aim = a.holdL = a.holdR = null; } men.forEach(a => figure(g, P, a)); };
  };
  function* shoot(a) { a.shot = { t: 0 }; yield* span(a, 1.7, (u, t) => { a.shot.t = t; }); a.shot = null; }
  function aim(g, P, a) {   // 朝斜上方拉弓，放一箭
    const t = a.shot.t, d = smooth(t / .5) * (1 - smooth((t - 1.2) / .5)), an = -Math.PI * .27, ux = Math.cos(an), uy = Math.sin(an), sx = a.x, sy = a.y - 74 * a.k; a.aim = { d, ang: an, loose: t > .95 }; a.bowHand = 1; a.holdR = { x: sx + ux * 40 * a.k, y: sy + uy * 40 * a.k, w: d }; a.holdL = { x: sx - ux * 9 * a.k, y: sy - uy * 6 * a.k, w: d }; a.yaw = mix(a.yaw, 1.2, d);
    if (t > .95 && t < 1.35) { const q = (t - .95) * 420, x = sx + ux * (40 * a.k + q), y = sy + uy * (40 * a.k + q); g.globalAlpha = clamp(1 - (t - 1.1) * 4); g.strokeStyle = P.ink; g.lineWidth = 1.4; g.beginPath(); g.moveTo(x, y); g.lineTo(x - ux * 20, y - uy * 20); g.stroke(); g.globalAlpha = 1; }
  }

  /* 镩冰：双手举起冰镩往下凿，冰屑四溅 */
  const chop = w => { const k = Math.min(GAIN, w / 232), a = man({ x: -34, dress: D.vest, face: .5, head: .5, v: 0, pole: true }, function* (a) { for (;;) { yield; } }), bits = [];
    return (g, P, dt, t) => { step(a, dt, k); const s = Math.sin(t * 7); a.rate = 22; a.tp2 = pose({ H: 41 - 2 * s, p: .3 - .08 * s, L: [9, 6, 9, 0], R: [-7, 7, 9, 0], l: [18, -3, -8 + 10 * s], r2: [18, -3, -13 + 10 * s] }); for (let i = 0; i < 19; i++) a.pose[i] += (a.tp2[i] - a.pose[i]) * Math.min(1, dt * 24);
      const hx = 22 * k; X.hole(g, P, { x: hx, y: -11, k: k * 1.25, r: .85 }, t); figure(g, P, a); if (s < -.9) for (let i = 0; i < 2; i++) bits.push({ x: hx, y: -8, vx: rand(-60, 60) * k, vy: rand(-150, -60) * k, l: 1 });
      for (const b of bits) { b.l -= dt * 1.6; b.vy += 420 * dt; b.x += b.vx * dt; b.y = Math.min(0, b.y + b.vy * dt); g.globalAlpha = clamp(b.l * 2); g.fillStyle = `rgb(${P.track})`; g.strokeStyle = `rgba(${P.trackEdge},.9)`; g.lineWidth = .8; g.beginPath(); g.rect(b.x - 2, b.y - 2, 4, 3); g.fill(); g.stroke(); g.globalAlpha = 1; } while (bits.length && bits[0].l <= 0) bits.shift(); }; };
  /* 钓鱼：坐在冰洞边，隔一会儿提起一条 */
  const fishing = w => { const k = Math.min(GAIN, w / 232), a = man({ x: -40, dress: D.vest, face: .3, head: .3, v: 0 }, function* (a) { for (;;) yield; }), T = 7; let n = 1, was = 0;
    return (g, P, dt, t) => { step(a, dt, k); const u = t % T, up = u > 4.4 ? smooth((u - 4.4) / .5) * (1 - smooth((u - 6.2) / .5)) : 0, nib = u > 3.7 && u < 4.4, hx = 34 * k; if (u < was) n = n % 3 + 1; was = u; const tp = pose({ H: 23, p: .16 - .4 * up + (nib ? .12 : 0), L: [19, 6, 9, 0], R: [16, 8, 9, 0], l: [17, 4, -9], r2: [21, 1, -6 + 18 * up], hp: .1 }); for (let i = 0; i < 19; i++) a.pose[i] += (tp[i] - a.pose[i]) * Math.min(1, dt * 12); a.mood = up > .3 ? 'joy' : null; a.line = { x: hx - 6 * k * (1 - up), y: -5 + (nib ? Math.abs(Math.sin(t * 14)) * 3 : 0) - 62 * k * up, up, fish: up > .05 };
      X.stool(g, P, { x: a.x, y: a.y, k: k * 1.12 }); X.hole(g, P, { x: hx, y: -11, k: k * 1.25, r: 1 }, t); X.basket(g, P, { x: -82 * k, y: -6, k: k * 1.25 }, n); figure(g, P, a); }; };
  /* 点火：蹲在柴堆边打火，火苗窜起来，烤一阵手 */
  const kindle = w => { const k = Math.min(GAIN, w / 232), a = man({ x: -46, dress: D.ochre, face: .4, head: .4, v: 0 }, function* (a) { for (;;) yield; }), T = 11;
    return (g, P, dt, t) => { step(a, dt, k); const u = t % T, lv = smooth((u - 2.4) / 1.4) * (1 - smooth((u - 10) / 1)), hit = u < 2.4, tp = hit ? pose({ H: 20, p: .55, L: [7, 8, 9, 0], R: [-3, 8, 9, -.3], l: [19, -3, -11 + Math.sin(t * 22) * 2], r2: [19 + Math.sin(t * 22) * 3, -3, -8] }) : pose({ H: 20, p: .34, L: [7, 8, 9, 0], R: [-3, 8, 9, -.3], l: [19, 1, -3 + Math.sin(t * 3)], r2: [21, 1, -5 + Math.sin(t * 3 + 1)] }); for (let i = 0; i < 19; i++) a.pose[i] += (tp[i] - a.pose[i]) * Math.min(1, dt * 12);
      X.fire(g, P, { x: 22 * k, y: -8, k: k * 1.35, lv, wood: true, pot: 1, fish: 0, glow: .62 }, t); if (hit && Math.sin(t * 22) > .8) { g.strokeStyle = '#f0a83c'; g.lineWidth = 1.4; for (let i = 0; i < 4; i++) { const an = rand(-2.6, -.4); g.beginPath(); g.moveTo(12 * k, -16 * k); g.lineTo(12 * k + Math.cos(an) * 11 * k, -16 * k + Math.sin(an) * 11 * k); g.stroke(); } } figure(g, P, a); }; };
  /* 抢行头：两人隔着抛球 */
  const toss = w => { const k = Math.min(GAIN, w / 232), a = man({ x: -66, dress: D.blue, face: .35, head: .35, v: 0 }), b = man({ x: 66, dress: { robe: 'robe', vest: 'yellow', trim: 'robe' }, face: Math.PI - .35, head: Math.PI - .35, v: 0 }), T = 1.5;
    return (g, P, dt, t) => { const n = Math.floor(t / T), u = t / T - n, from = n % 2 ? b : a, to = n % 2 ? a : b; for (const m of [a, b]) { step(m, dt, k); const r = m === from ? 1 - smooth(u * 3) : smooth((u - .45) * 2), tp = pose({ H: 43 - 5 * Math.sin(r * Math.PI), p: .1 + .12 * r, L: [7, 6, 9, 0], R: [-7, 7, 9, 0], l: [mix(12, 18, r), 1, mix(-10, 17, r)] }); m.z = m === to ? Math.max(0, Math.sin((u - .55) / .4 * Math.PI)) * (u > .55 && u < .95 ? 9 : 0) : 0; for (let i = 0; i < 19; i++) m.pose[i] += (tp[i] - m.pose[i]) * Math.min(1, dt * 16); figure(g, P, m); }
      const x0 = from.x + (from === a ? 20 : -20) * k, x1 = to.x + (to === a ? 20 : -20) * k, y0 = -100 * k; X.silkBall(g, P, mix(x0, x1, u), y0 - Math.sin(u * Math.PI) * 44 * k, 9 * k, t * 6); }; };
  /* 踢行头：一脚一脚往上踢 */
  const kick = w => { const k = Math.min(GAIN, w / 232), a = man({ x: 0, dress: D.green, face: .6, head: .6, v: 0 }), T = .9; return (g, P, dt, t) => { step(a, dt, k); const n = Math.floor(t / T), u = t / T - n, r = 1 - smooth(Math.min(u, 1 - u) * 5), f = [22 * r + 2, 3, 9 + 22 * r, .3 * r], o = [-2, 4, 9, 0], tp = pose({ H: 44, p: -.05, L: n % 2 === (u > .5 ? 1 : 0) ? f : o, R: n % 2 === (u > .5 ? 1 : 0) ? o : f, l: [2, 25, 2 + 6 * r], hp: -.15 }); for (let i = 0; i < 19; i++) a.pose[i] += (tp[i] - a.pose[i]) * Math.min(1, dt * 20); figure(g, P, a); X.silkBall(g, P, a.x + 25 * k, a.y - (40 + 74 * 4 * u * (1 - u)) * k, 8 * k, t * 5); }; };
  /* 搀扶：孩子跌坐在冰上，大人伸手拉他起来 */
  const helpUp = w => { const k = Math.min(GAIN, w / 232), a = man({ x: -40, dress: D.plum, face: .4, head: .4, v: 0 }), c = man({ x: 34, s: .76, dress: D.red, face: Math.PI - .4, head: Math.PI - .4, v: 0 }), T = 6.4;
    return (g, P, dt, t) => { const u = t % T, up = smooth((u - 1.9) / 1.2) * (1 - smooth((u - 5.2) / .45)), reach = smooth((u - .9) / .8) * (1 - smooth((u - 3.6) / .6)); step(a, dt, k); step(c, dt, k); const ta = pose({ H: 44 - 7 * reach * (1 - up), p: .06 + .5 * reach * (1 - up), L: [8, 6, 9, 0], R: [-8, 7, 9, 0], l: [mix(6, 22, reach), 3, mix(-20, -2, reach)] }), sit = M.SIT(8), wave = Math.sin(t * 9) * 5 * smooth((u - 3.7) * 2), st = pose({ H: 44, p: .02, L: [2, 5, 9, 0], l: [4, 10, -20], r2: [mix(5, 3, up), 9, u > 3.8 ? 20 + wave : -20] }), tc = sit.map((v, i) => mix(v, st[i], up)); for (let i = 0; i < 19; i++) { a.pose[i] += (ta[i] - a.pose[i]) * Math.min(1, dt * 10); c.pose[i] += (tc[i] - c.pose[i]) * Math.min(1, dt * 12); } c.mood = up > .8 ? 'joy' : up < .1 ? 'oh' : null;
      const m = { x: (a.x + c.x) / 2 + 2, y: a.y - mix(44, 62, up) * k, w: reach }; a.holdR = m; a.holdL = { ...m, w: reach * .8 }; c.holdL = m; c.holdR = { ...m, w: reach * .8 }; figure(g, P, c); figure(g, P, a); }; };

  const GROUPS = [
    { name: '八旗', items: BANNERS.map((b, i) => ({ zh: b.zh + '旗', w: b.mnc, draw: banner(i) })) },
    { name: '冰上用品', items: [
      { zh: '冰鞋', w: 'nisukū', draw: thing('skate') }, { zh: '拖床', w: 'huncu', draw: thing('sled') }, { zh: '冰镩', w: 'bon', draw: thing('pick') }, { zh: '行头', w: 'mumuhu', draw: thing('ball') },
      { zh: '钓竿', w: 'welmiyeku', draw: thing('rod') }, { zh: '鱼笼', w: 'uku', draw: thing('creel') }, { zh: '吊锅', w: 'lakiyakū hacuhan', draw: thing('pot') }, { zh: '暖帽', w: 'mahala', draw: thing('hat') }] },
    { name: '花样', items: [   // 名目见《冰嬉图》的介绍；动作是照名字编的
      { zh: '双飞燕', draw: act(() => man({ x: -34, y: -16, dress: D.azure, ph: 0 }, function* (a) { for (;;) { yield* M.swallow(a, 3); yield* M.glide(a, .8); } }), () => man({ x: 30, y: -4, dress: D.white, ph: 0 }, function* (a) { for (;;) { yield* M.swallow(a, 3); yield* M.glide(a, .8); } })) },
      { zh: '金鸡独立', draw: act(() => man({ dress: D.yellow, x: 0 }, loop(a => M.crane(a, 2.6)))) },
      { zh: '鹞子翻身', draw: act(() => man({ dress: D.green, x: 0 }, loop(a => M.jump(a, { turns: 2, h: 42 })))) },
      { zh: '童子拜观音', draw: act(() => man({ dress: D.red, x: 0, s: .9, v: 0, face: 1, head: 1 }, loop(function* (a) { a.coast = true; yield* span(a, 2.8, (u, t) => { a.rate = 9; const n = Math.max(0, Math.sin(t * 3)) * .25; a.tp = pose({ H: 24, p: .1 + n, L: [2, 3, 9, 0], R: [-16, 4, 9, -1.3], l: [13, -7, -1], hp: n }); }); }))) },
      { zh: '哪吒闹海', draw: act(() => man({ dress: D.blue, x: 0 }, loop(a => M.spin(a, { n: 4, kind: 2, dir: 1 })))) },
      { zh: '倒立', draw: act(() => man({ dress: D.azure, x: 0 }, loop(a => M.handstand(a, 2.4)))) },
      { zh: '耍刀', draw: act(() => man({ ...KINDS.blades(BANNERS[3]), x: 0 }, function* (a) { for (;;) { yield* M.blades(a, 3); yield* M.jump(a, { h: 26 }); yield* M.blades(a, 1.4); yield* M.spin(a, { kind: 0 }); } })) },
      { zh: '弄幡', draw: act(() => man({ ...KINDS.banner(BANNERS[0]), fan: { len: 92 }, x: 0 }, function* (a) { for (;;) yield* M.banner(a, 9); })) }] },
    { name: '冰上百态', items: [
      { zh: '滑冰', w: 'nisumbi', draw: act(() => man({ x: 0, dress: D.blue, roam: 16 }, loop(a => M.trick(a)))) }, { zh: '镩冰', w: 'bombi', draw: chop }, { zh: '钓鱼', w: 'welmiyembi', draw: fishing }, { zh: '点火', w: 'dabumbi', draw: kindle },
      { zh: '抢行头', w: 'dengniyembi', draw: toss }, { zh: '踢行头', w: 'dangniyambi', draw: kick }, { zh: '跌倒', w: 'tuhembi', draw: act(() => man({ x: -10, dress: D.yellow }, loop(function* (a) { yield* M.wobble(a, .8); yield* M.fall(a); yield* span(a, 1, () => { a.tp = M.SIT(8); }); yield* M.rise(a); }))) }, { zh: '搀扶', w: 'wehiyembi', draw: helpUp }] }
  ];

  function mount(sec) {
    const esc = SIYI.esc, calm = matchMedia('(prefers-reduced-motion: reduce)');
    sec.innerHTML = `<div class="sec-head"><h2>冰嬉</h2><div class="fun-tabs" role="group" aria-label="冰嬉">${GROUPS.map((g, i) => `<button type="button" data-i="${i}">${esc(g.name)}</button>`).join('')}</div></div><div class="fun-stage"><div class="fun-grid"></div><canvas aria-hidden="true"></canvas></div>`;
    const stage = sec.querySelector('.fun-stage'), grid = sec.querySelector('.fun-grid'), cv = sec.querySelector('canvas'), g = cv.getContext('2d'), tabs = [...sec.querySelectorAll('.fun-tabs button')], PAD = 34;
    let cur = -1, cells = [], raf = 0, last = 0, T = 0, vis = false, left = EVERY, hold = false, pinned = false, W = 0, H = 0, P;
    function measure() {
      const s = stage.getBoundingClientRect(), r = Math.min(2, devicePixelRatio || 1); if (!s.width) return; const pad = Math.min(PAD, s.left); W = s.width + pad * 2; H = s.height + PAD; P = X.palette(); cv.width = W * r; cv.height = H * r; cv.style.cssText = `left:${-pad}px;top:${-PAD}px;width:${W}px;height:${H}px`; g.setTransform(r, 0, 0, r, 0, 0);
      cells = [...grid.children].map((el, i) => { const c = el.firstElementChild.getBoundingClientRect(), old = cells[i]; return { x: c.left - s.left + c.width / 2 + pad, y: c.bottom - s.top + PAD, w: c.width, fn: old && Math.abs(old.w - c.width) < 1 ? old.fn : GROUPS[cur].items[i].draw(c.width) }; });
    }
    function show(i) {
      cur = i; left = EVERY; cells = []; tabs.forEach((b, j) => b.setAttribute('aria-pressed', String(j === i)));
      grid.innerHTML = GROUPS[i].items.map(o => `<${o.w ? 'button type="button"' : 'div'} class="fun-item"${o.w ? ` data-w="${esc(o.w)}" title="查词典"` : ''}><span class="fun-pic" style="height:${PIC}px"></span><b>${esc(o.zh)}</b><i lang="mnc-Latn">${o.w ? esc(o.w) : '&nbsp;'}</i></${o.w ? 'button' : 'div'}>`).join('');
      measure(); if (calm.matches) paint(.03, 40); else paint(.016);
    }
    function paint(dt, times = 1) { for (let n = 0; n < times; n++) { T += dt; g.clearRect(0, 0, W, H); for (const c of cells) { g.save(); g.translate(c.x, c.y); c.fn(g, P, dt, T); g.restore(); } } }
    function step(now) { raf = 0; if (!vis) return; if (now - last >= 22) { const dt = Math.min(.05, (now - last) / 1000); last = now; paint(dt); if (!pinned && !hold && (left -= dt) <= 0) show((cur + 1) % GROUPS.length); } raf = requestAnimationFrame(step); }
    const run = () => { if (vis && !raf && !calm.matches) { last = performance.now(); raf = requestAnimationFrame(step); } };
    sec.querySelector('.fun-tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { pinned = true; show(+b.dataset.i); } });
    grid.addEventListener('click', e => { const b = e.target.closest('[data-w]'); if (b) SIYI.pages.dict.open('manhan', b.dataset.w, 'mnc'); });
    stage.addEventListener('pointerenter', () => { hold = true; }); stage.addEventListener('pointerleave', () => { hold = false; });
    new IntersectionObserver(e => { vis = e[e.length - 1].isIntersecting; if (vis) { if (!cells.length) measure(); run(); } }).observe(stage); new ResizeObserver(() => { if (cur >= 0) { measure(); paint(0); } }).observe(stage);
    show(0); return { show, _paint: paint };
  }
  Object.assign(X, { fun: mount });
})();
