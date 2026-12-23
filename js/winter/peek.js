/* 冬天的装饰之五：页头网站名旁边偷看的小人。
   读者在首页以外的栏目时，隔一阵就有一个小人从页头的底边后面探出头来，张望、招手、举着旗子走过，再缩回去。
   画布放在网站名的链接里面，所以点小人就是点网站名，会回到首页；鼠标移到网站名上，小人也会出来招手。
   正在打字时不出来。读者设了“减少动态效果”的，一直不出来。
   隔多久出来一次在 WAIT 里改，单位是秒；有哪些动作在 ACTS 里改。 */
(function () {
  const X = SIYI.bingxi, { actor, live, M, KINDS, BANNERS, figure, smooth } = X;
  const WAIT = { first: [4, 6], next: [16, 30], typing: 4 };   // 换到一个栏目后第一次；以后每次；停止打字多久以后才可以出来
  const SIZE = .78;   // 小人的大小
  const rand = (a, b) => a + Math.random() * (b - a), TOP = 102;   // TOP 是脚底到帽顶的高度

  /* 动作。up 是露出多高（0 刚好看不见，24 露出眼睛，34 露出整张脸，55 露出胸口），to 让它在 T 秒里变到某个高度，
     look 是朝哪边看（-1 左，0 正对读者，1 右） */
  function* to(a, up, T) { const u0 = a.up; yield* M.span(a, T, u => { a.up = u0 + (up - u0) * smooth(u); }); }
  const look = (a, d) => { a.face = 1.45 - d * .85; };
  const away = function* (a) { a.mood = null; yield* to(a, a.flag ? -50 : -4, .28); };
  const ACTS = {
    /* 先露出眼睛，左右看看，再笑一笑 */
    *peep(a) { a.grip = 1; yield* to(a, 25, .8); look(a, -1); yield* M.glide(a, .9); look(a, 1); yield* M.glide(a, .9); look(a, 0); a.mood = 'joy'; yield* to(a, 37, .4); yield* M.glide(a, 1.3); yield* away(a); },
    /* 从印章后面探出身子招手。手机上没有印章，就只露出头 */
    *wave(a) { a.x = a.at(1); a.mood = 'joy'; look(a, 0); yield* to(a, a.seal ? 50 : 36, .4); yield* M.span(a, 2.2, (u, t) => { a.mood = 'joy'; a.tp = X.pose({ p: 0, L: [1, 5, 9, 0], l: [3, 1 + Math.sin(t * 13) * 6, 27], r2: [4, 9, -21] }); }); yield* away(a); },
    /* 看不见，跳起来看，一次换一个地方 */
    *hop(a) { for (const d of [0, 1, 2]) { a.x = a.at([.05, .45, 1][d]); look(a, d - 1); a.mood = 'joy'; yield* M.span(a, .62, u => { a.rate = 30; a.up = -4 + 66 * 4 * u * (1 - u); a.tp = X.pose({ H: 45, p: -.05, l: [2, 13, 24] }); }); yield* M.glide(a, .35); } },
    /* 只见一面旗子走过来，停下，才露出人 */
    *flag(a) { const x0 = a.at(0), x1 = a.at(.48); a.up = -50; a.x = x0; yield* to(a, -12, .4); yield* M.span(a, 2.2, (u, t) => { a.x = x0 + (x1 - x0) * u; a.up = -12 + Math.abs(Math.sin(t * 5)) * 3; }); look(a, -.4); yield* M.glide(a, .3); a.mood = 'joy'; yield* to(a, 32, .4); yield* M.glide(a, 1.7); yield* away(a); }
  };

  function peek() {
    const brand = SIYI.$('brand'), bar = brand.parentNode, calm = matchMedia('(prefers-reduced-motion: reduce)'), cv = document.createElement('canvas'), g = cv.getContext('2d');
    cv.className = 'winter-peek'; cv.setAttribute('aria-hidden', 'true'); cv.hidden = true; brand.append(cv);   // 没有小人的时候画布要藏起来，不然会挡住旁边的按钮
    let men = [], raf = 0, last = 0, timer = 0, typed = -1e9, W = 0, H = 0, seal = 0, P, prev = '';
    const idle = () => calm.matches || !SIYI.$('v-home').hidden;   // 这些时候不出来

    function layout() {   // 画布的底边就是页头的底边，右边到导航为止；导航要左右滑动时（手机），不超出网站名。seal 是印章的左边，没有印章是 0
      const b = brand.getBoundingClientRect(), h = bar.getBoundingClientRect(), nav = SIYI.$('nav').getBoundingClientRect(), r = Math.min(2, devicePixelRatio || 1); W = Math.round(b.width + (bar.scrollWidth > bar.clientWidth ? 0 : Math.min(12, Math.max(0, nav.left - b.right)))); H = Math.round(h.height); const s = brand.querySelector('.seal').getBoundingClientRect(); seal = s.width ? s.left - b.left : 0; P = X.palette();
      cv.width = W * r; cv.height = H * r; cv.style.cssText = `left:0;top:${h.top - b.top}px;width:${W}px;height:${H}px`; g.setTransform(r, 0, 0, r, 0, 0); cv.hidden = false;
    }
    function man(act, o) {
      const b = BANNERS[Math.random() * 8 | 0], a = actor(Object.assign({ rail: true, noshadow: true, k: SIZE, up: -4, head: 1.45, face: 1.45 }, KINDS[act === 'flag' ? 'flag' : 'bow'](b), { bow: false, quiver: false, seal: seal > 0 }, o));
      // at：0 是最左边，1 是最右边。不写 x 的随便站，但不站在印章正后面
      a.at = f => 13 + (W - 28) * f; if (!a.x) a.x = rand(14, (seal || W) - 12);
      a.gen = ACTS[act](a); return a;
    }
    function show(act) {
      if (men.length) return; layout();
      if (!act) { const all = [...Object.keys(ACTS), 'pair'].filter(n => n !== prev); act = all[Math.random() * all.length | 0]; } prev = act;
      if (act === 'pair') { men = [man('peep', { x: W * .22 }), man('wave')]; const g2 = men[1].gen; men[1].gen = (function* () { yield* M.glide(men[1], 1.5); yield* g2; })(); }
      else men = [man(act)];
      last = performance.now(); raf = requestAnimationFrame(step);
    }
    function step(now) {
      const dt = Math.min(.05, (now - last) / 1000 || 0); last = now; g.clearRect(0, 0, W, H);
      for (const a of men) { a.holdL = a.holdR = null; live(a, dt); a.y = H + (TOP - a.up) * a.k; if (a.grip && a.up > 14) { const y = H - 1.5; a.holdL = { x: a.x + 11, y }; a.holdR = { x: a.x - 11, y }; } figure(g, P, a); }
      men = men.filter(a => a.gen); if (men.length && !idle()) raf = requestAnimationFrame(step); else { men = []; cv.hidden = true; plan(WAIT.next); }
    }
    function plan(w) {
      clearTimeout(timer); if (idle()) return;
      timer = setTimeout(() => { if (idle()) return; if (document.hidden || performance.now() - typed < WAIT.typing * 1000) return plan([WAIT.typing, WAIT.typing + 3]); show(); }, rand(...w) * 1000);
    }
    document.addEventListener('input', () => { typed = performance.now(); }); brand.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse' && !idle()) show('wave'); });
    return { arrive: () => { if (!men.length) plan(WAIT.first); }, show };
  }
  Object.assign(X, { peek });
})();
