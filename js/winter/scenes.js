/* 冬天的装饰之三：首页和词典页的冰面。仿《冰嬉图》的“转龙射球”，众人沿滑道排成长队，首尾相接，走个不停。
   首页：滑道绕着右边那个词转一圈，八旗的旗手、弓手依次滑过。
   词典页：滑道盘成一条龙，从左边盘进去，再盘出来；队里添了耍刀、弄幡、打鼓、倒立的人。
   人的大小、快慢、疏密在 SET 里改。 */
(function () {
  const X = SIYI.bingxi, { actor, live, M, clamp, mix, smooth, figure, BANNERS, rng } = X;
  const SET = {
    home: { height: 46, speed: 48, gap: 104 },   // 身高、每秒滑多远、前后两人的距离，单位都是像素；地方窄时一起缩小
    dict: { height: 44, speed: 42, gap: 82 }
  };
  const rand = (a, b) => a + Math.random() * (b - a);
  const edgeOf = b => b.edge || (b.c === 'white' ? 'blue' : b.c === 'yellow' ? 'robe' : 'gold');
  /* 各种人的衣着和手里的东西。b 是哪一旗 */
  const KINDS = {
    flag: b => ({ flag: b, dress: { robe: 'robe', vest: b.c, trim: edgeOf(b) } }),
    bow: b => ({ bow: true, quiver: true, dress: { robe: b.c, trim: edgeOf(b) } }),
    blades: b => ({ swords: true, dress: { robe: b.c, vest: 'robe', trim: 'gold' } }),
    banner: b => ({ fan: { len: 78 }, dress: { robe: 'robe2', vest: b.c, trim: edgeOf(b) } }),
    drumming: b => ({ drum: true, dress: { robe: b.c, vest: 'white', trim: edgeOf(b) } }),
    handstand: b => ({ dress: { robe: b.c, trim: edgeOf(b) } })
  };

  /* 冰面的底色和裂纹。上下两头渐隐 */
  function ice(c, P, W, H, y0, y1, solid, n) {
    const r = rng(11), q = c.createLinearGradient(0, y0, 0, H), at = y => clamp((y - y0) / (H - y0)); q.addColorStop(0, `rgba(${P.ice},0)`); q.addColorStop(at(y0 + (y1 - y0) * .3), `rgba(${P.ice},.75)`); q.addColorStop(at(y1), `rgba(${P.ice},.95)`); q.addColorStop(1, `rgba(${P.ice},${solid ? .95 : 0})`);
    c.fillStyle = q; c.fillRect(0, y0, W, H - y0); c.lineCap = c.lineJoin = 'round'; c.strokeStyle = `rgba(${P.crack},.34)`; c.lineWidth = .9;
    for (let j = 0; j < n; j++) { let x = r() * W, y = mix(y0 + (y1 - y0) * .4, y1, r()), a = (r() - .5) * .9 + (r() < .5 ? Math.PI : 0); c.beginPath(); c.moveTo(x, y); for (let i = 0; i < 7; i++) { a += (r() - .5) * .9; x += Math.cos(a) * 30; y += Math.sin(a) * 9; c.lineTo(x, y); if (i === 3 && r() < .6) { const b = a + 1; c.moveTo(x, y); c.lineTo(x + Math.cos(b) * 26, y + Math.sin(b) * 9); c.moveTo(x, y); } } c.stroke(); }
  }
  /* 把几个点连成圆滑的滑道，再按长度取样 */
  function route(pts, sub = 40) {
    const s = [], len = [0], at = i => pts[clamp(i, 0, pts.length - 1)];
    for (let i = 0; i < pts.length - 1; i++) { const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; for (let j = 0; j < sub; j++) { const t = j / sub, q = n => .5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t * t * t); s.push([q(0), q(1)]); } }
    s.push(at(pts.length - 1)); for (let i = 1; i < s.length; i++) len.push(len[i - 1] + Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]));
    const total = len[len.length - 1], end = s[s.length - 1], pos = l => { if (l < 0) return [s[0][0] + l, s[0][1]]; if (l >= total) return [end[0] + l - total, end[1]]; let lo = 0, hi = len.length - 1; while (hi - lo > 1) { const m = lo + hi >> 1; len[m] <= l ? lo = m : hi = m; } const u = (l - len[lo]) / (len[hi] - len[lo] || 1); return [mix(s[lo][0], s[hi][0], u), mix(s[lo][1], s[hi][1], u)]; };
    return { s, len, total, pos };
  }

  /* 一队人沿滑道走。kinds(i) 是第 i 个人的种类；gates 是旌门在滑道上的位置，cross 是滑道自己交叉的地方 */
  function march({ W, H, k, path, gap, speed, kinds, gates, cross = [], top, bottom, solid, cracks }) {
    const u = k / .434, slots = Math.max(1, Math.ceil((path.total + 40) / gap)), cycle = slots * gap, size = y => k * mix(.88, 1.06, clamp((y - top) / (bottom - top)));
    const G = gates.map(l => { const p = path.pos(l); return { l, x: p[0], y: p[1], k: size(p[1]) * .98, swing: 0, v: 0 }; });
    const men = Array.from({ length: slots }, (_, i) => {
      const [kind, b] = kinds(i), a = actor(Object.assign({ rail: true, seed: i * 1.7, ph: i * 2.3, i, kind }, KINDS[kind](BANNERS[b % 8])));
      a.gen = (function* () { yield* M.glide(a, rand(.2, 3.5)); for (;;) { while (a.busy) yield; if (M[kind]) { yield* M[kind](a, kind === 'handstand' ? rand(2, 3.4) : rand(3, 7)); if (kind === 'blades' && Math.random() < .5) yield* M.jump(a); } else yield* M.trick(a); yield* M.glide(a, kind === 'banner' ? .01 : rand(.5, 2.8)); } })(); return a;
    });
    let D = path.total + 60, shots = {}, arrows = [], silk = [], rush = 1;   // 一开始滑道上就站满了人，随冰面一起显出来
    return {
      men,
      ground(c, P) {
        ice(c, P, W, H, Math.max(0, top - 96 * u), bottom + 12, solid, cracks);
        const ln = (wd, st) => { c.beginPath(); path.s.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.lineWidth = wd; c.strokeStyle = st; c.stroke(); }; ln(18 * u, `rgba(${P.trackEdge},.2)`); ln(15 * u, `rgba(${P.track},.82)`); ln(1, `rgba(${P.trackEdge},.28)`);
      },
      update(dt, t, st) {
        rush += ((st.leaving ? 2.4 : 1) - rush) * Math.min(1, dt * 4); D += speed * dt * u * rush;
        for (const o of G) { o.v += (-o.swing * 60 - o.v * 1.6) * dt; o.swing += o.v * dt; }
        for (const a of men) {
          const l0 = D - a.i * gap; a.on = l0 > -60; if (!a.on) continue; const lap = Math.floor((l0 + 60) / cycle), l = l0 - lap * cycle + (8 * Math.sin(t * .55 + a.seed) + 4 * Math.sin(t * 1.27 + a.seed * 2)) * u;
          if (l > path.total + 60) { a.on = false; continue; }
          const p = path.pos(l), q = path.pos(l + 10), m = path.pos(l - 10), dx = q[0] - m[0], dy = q[1] - m[1], h = Math.hypot(dx, dy) || 1, side = 5 * u * Math.sin(t * .8 + a.seed * 3), near = G.reduce((x, o) => Math.abs(l - o.l) < Math.abs(l - x.l) ? o : x, G[0] || { l: 1e9 }), gq = (l - near.l) / u;
          a.x = p[0] - dy / h * side * .6; a.y = p[1] + dx / h * side * .6; a.k = size(a.y); a.vx = dx / h * speed * u; a.vy = dy / h * speed * u; a.busy = !!a.bow && gq > -150 && gq < 85 || cross.some(c => l > c - 190 * u && l < c + 40 * u);   // 射箭前后、过交叉口时不做花样
          live(a, dt); a.l = l; a.aim = a.holdL = a.holdR = null;
          if (a.bow && !a.z && G.length) {   // 弓手过了旌门，回身射天球
            const o = near, dd = smooth((gq - 2) / 26) * (1 - smooth((gq - 54) / 26)), bx = o.x, by = o.y - 104 * o.k; if (dd <= 0) continue;
            const sx = a.x, sy = a.y - 74 * a.k, ax = bx - sx + (a.i % 4 === 1 ? 7 : -7), ay = by - sy, n = Math.hypot(ax, ay), right = ax >= 0; a.aim = { d: dd, ang: Math.atan2(ay, ax), loose: gq > 40 }; a.bowHand = right ? 1 : 0;
            const far = { x: sx + ax / n * 40 * a.k, y: sy + ay / n * 40 * a.k, w: dd }, back = { x: sx - ax / n * 9 * a.k, y: sy - ay / n * 6 * a.k, w: dd }; a.holdR = right ? far : back; a.holdL = right ? back : far; a.yaw = a.head * (1 - dd) + 1.57 * dd;
            const key = lap + '-' + a.i + '-' + o.l; if (gq > 40 && !shots[key]) { shots[key] = 1; arrows.push({ o, x: far.x, y: far.y, vx: ax / n * 420, vy: ay / n * 420, hit: Math.hypot(bx - far.x, by - far.y) / 420, age: 0 }); }
          }
        }
        for (const a of arrows) { a.age += dt; a.x += a.vx * dt; a.y += a.vy * dt; if (!a.done && a.age >= a.hit) { a.done = 1; a.o.v += a.vx < 0 ? -5 : 5; for (let i = 0; i < 16; i++) silk.push({ x: a.o.x, y: a.o.y - 104 * a.o.k, vx: rand(-45, 45), vy: rand(-90, -40), c: ['red', 'yellow', 'blue', 'white'][i % 4], life: 1, a: rand(0, 6) }); } }
        arrows = arrows.filter(a => a.age < a.hit + .3); for (const s of silk) { s.life -= dt * .8; s.vy += 110 * dt; s.vx *= .985; s.x += s.vx * dt; s.y += s.vy * dt; } silk = silk.filter(s => s.life > 0);
      },
      draw(push, g, P, t) {
        for (const o of G) { push(o.y - 10 * o.k, () => X.gate(g, P, o, 'back', t), o.x, o.y); push(o.y + 6 * o.k, () => X.gate(g, P, o, 'front', t), o.x, o.y); }
        for (const a of men) if (a.on) push(a.y, () => { if (!a.z) { g.strokeStyle = `rgba(${P.trackEdge},.5)`; g.lineWidth = 1; g.beginPath(); for (let j = 0; j <= 6; j++) { const q = path.pos(a.l - j * 7); j ? g.lineTo(q[0], q[1] + 1) : g.moveTo(a.x, a.y + 1); } g.stroke(); } figure(g, P, a); }, a.x, a.y);
      },
      over(g, P, t) {
        for (const a of arrows) { const m = Math.hypot(a.vx, a.vy); g.globalAlpha = clamp(1.4 - Math.max(0, a.age - a.hit) * 5); g.strokeStyle = P.ink; g.lineWidth = 1.2; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(a.x - a.vx / m * 11, a.y - a.vy / m * 11); g.stroke(); g.globalAlpha = 1; }
        for (const s of silk) { g.save(); g.globalAlpha = clamp(s.life * 1.6); g.translate(s.x, s.y); g.rotate(s.a + t * 4); g.fillStyle = P[s.c]; g.fillRect(-2.2, -1, 4.4, 2); g.restore(); }
      }
    };
  }
  /* 滑道上最靠近某处的一点。ok(x, y, 长度) 用来排除不该算的地方 */
  const spot = (path, x, y, ok = () => true) => { let best = 1e9, at = 0; path.s.forEach((p, i) => { const q = Math.hypot(p[0] - x, p[1] - y); if (q < best && ok(p[0], p[1], path.len[i])) { best = q; at = path.len[i]; } }); return at; };

  /* ================= 首页 ================= */
  function home() {
    const $ = SIYI.$, hero = $('home-hero'), input = $('home-try-q'), word = $('home-try-script'), title = $('home-lead'), band = document.querySelector('.saying-band');
    const box = () => {
      const h = hero.getBoundingClientRect(), b = band.getBoundingClientRect(), w = word.getBoundingClientRect(), i = input.getBoundingClientRect(), W = document.documentElement.clientWidth; if (!h.width) return null;
      const phone = w.top > i.bottom - 4, k = (phone ? 33 : clamp(W / 1280, .82, 1.12) * SET.home.height) / 106;
      return { left: -h.left, top: 0, W, H: Math.round(b.top - h.top + 90), sx: i.left + i.width / 2, sy: i.top - h.top + i.height / 2, phone, k, w, base: b.top - h.top - 13, T: phone ? w.top - h.top + 150 * k * .86 - 8 : $('home-lead').getBoundingClientRect().bottom - h.top + 150 * k * .86 + 6 };
    };
    const build = B => {
      const { W, H, k, phone, w, T, base: by } = B, L = phone ? 84 : w.left - 40, R = Math.min(W - 14, phone ? W : w.right + 76), xx = u => L + (R - L) * u, Y = v => T + (by - T) * v, off = 60;
      const path = route([[-off, Y(.99)], ...(phone ? [[xx(-.08), Y(1)]] : [[L * .33, Y(1)], [L * .68, Y(1.01)], [L - 10, Y(1)]]), [xx(.14), Y(.95)], [xx(.36), Y(.86)], [xx(.62), Y(.72)], [xx(.87), Y(.5)], [xx(.95), Y(.26)], [xx(.83), Y(.06)], [xx(.6), Y(0)], [xx(.34), Y(.01)], [xx(.13), Y(.12)], [xx(.045), Y(.34)], [xx(.045), Y(.58)], [xx(.14), Y(.8)], [xx(.36), Y(.95)], [xx(.64), Y(1)], [xx(.9), Y(1)], [W + off, Y(.97)]]);
      // 滑道在一处交叉。调好间距，使两股人流在那里一个隔一个地穿过
      let best = 1e9, c1 = 0, c2 = 0; for (let a = 0; a < path.s.length; a += 2) if (path.s[a][0] > L && path.s[a][1] > Y(.6)) for (let z = a + 200; z < path.s.length; z += 2) { const q = Math.hypot(path.s[a][0] - path.s[z][0], path.s[a][1] - path.s[z][1]); if (q < best) { best = q; c1 = path.len[a]; c2 = path.len[z]; } }
      const loop = c2 - c1, gap = loop / (Math.max(1, Math.round(loop / (SET.home.gap * k / .434) - .5)) + .5);
      return march({ W, H, k, path, gap, speed: SET.home.speed, kinds: i => [i % 2 ? 'bow' : 'flag', i >> 1], gates: [spot(path, xx(.045), Y(.56), (x, y, l) => l > c1 + 100)], cross: [c1, c2], top: T, bottom: by, solid: false, cracks: phone ? 3 : 9 });
    };
    const s = X.stage({ host: hero, box, input, build });
    input.addEventListener('input', () => s.thaw(!!input.value));   // 打字时输入框上的霜化开，清空后再结上
    return s;
  }

  /* ================= 词典页 =================
     panel 是一部词典的外框（.dx-panel）。没有查词时，说明和查询历史下面的空白结冰；一查词就化冰，让位给结果 */
  function dict(panel) {
    const main = panel.querySelector('.dx-main'), res = panel.querySelector('.dx-results'), list = panel.querySelector('.dx-list'), input = panel.querySelector('.dx-q');
    const idle = () => !input.value.trim() && list.querySelector('.dx-note');
    const box = () => {
      const m = main.getBoundingClientRect(), r = res.getBoundingClientRect(), last = list.lastElementChild; if (!r.width || !last) return null;
      const page = getComputedStyle(main).overflowY === 'visible';   // 手机上整页滚动，冰面一直铺到屏幕底
      const from = Math.max(r.top, last.getBoundingClientRect().bottom + 4), H = Math.floor(page ? innerHeight - from - scrollY : Math.min(r.bottom, innerHeight) - from), i = input.getBoundingClientRect(); if (H < 118 || res.scrollTop > 2) return null;
      return { left: r.left - m.left - main.clientLeft, top: from - m.top - main.clientTop, W: res.clientWidth, H, sx: clamp(i.left + i.width / 2 - r.left, 0, r.width), sy: 0, radius: 2, freeze: 4.5, melt: 1.2 };
    };
    const build = ({ W, H }) => {
      const k = Math.min(SET.dict.height, H / (H < 190 ? 2.5 : H < 250 ? 4 : 7.1), Math.max(33, W / 14)) / 106, u = k / .434, top = 64 * u + 4, bot = H - 11, C = W / 2, my = (top + bot) / 2, ry = (bot - top) / 2; let path, gates = [];
      if (H >= 250 && W >= 620) {   // 盘龙：盘进去一圈，在中间转身，再盘出来
        const rx = Math.min(W * .43, ry * 3.5), arm = []; for (let i = 0; i <= 16; i++) { const v = i / 16, a = Math.PI / 2 - v * Math.PI * 2, r = 1 - v; arm.push([rx * r * Math.cos(a), ry * r * Math.sin(a)]); }
        arm.pop(); const inn = arm.map(p => [C + p[0], my + p[1]]), out = arm.map(p => [C - p[0], my - p[1]]).reverse();
        path = route([[-60, bot], [C - rx * .95, bot], [C - rx * .45, bot], ...inn, [C, my], ...out, [C + rx * .45, top], [C + rx * .95, top], [W + 60, top]], 16);
        const half = path.total / 2; gates = [spot(path, C - rx * .25, my, (x, y, l) => l < half - 20), spot(path, C + rx * .25, my, (x, y, l) => l > half + 20)];
      } else if (H >= 190) {   // 两折
        const m = 30 * u, a = Math.min(ry * .8, W * .16), bend = (x, y0, y1, d) => [-90, -60, -30, 0, 30, 60, 90].map(v => { const t = v * Math.PI / 180; return [x + d * a * Math.cos(t), mix(y0, y1, (1 + Math.sin(t)) / 2)]; });
        path = route([[-60, bot], [W * .25, bot], [W * .6, bot], ...bend(W - m - a, bot, my, 1), [W * .6, my], [W * .4, my], ...bend(m + a, my, top, -1), [W * .4, top], [W * .75, top], [W + 60, top]], 20);
      } else path = route([[-60, bot], [W * .22, bot - 4], [W * .5, mix(top, bot, .35)], [W * .78, mix(top, bot, .72)], [W + 60, mix(top, bot, .5)]]);
      const shows = ['blades', 'banner', 'drumming', 'handstand'];
      return march({ W, H, k, path, gap: SET.dict.gap * u, speed: SET.dict.speed, kinds: i => { const n = i / 3 | 0; return [i % 3 === 0 ? 'flag' : i % 3 === 1 ? 'bow' : shows[n % 4], n]; }, gates, top, bottom: bot, solid: true, cracks: W < 620 ? 4 : 12 });
    };
    const s = X.stage({ host: main, box, input, build }); let was = null;
    s.check = () => { if (!panel.offsetParent || panel.hidden) return; if (idle()) s.freeze(); else s.melt(); };
    new MutationObserver(() => { clearTimeout(was); was = setTimeout(s.check, 60); }).observe(list, { childList: true }); input.addEventListener('input', () => { if (input.value.trim()) s.melt(); });
    res.addEventListener('scroll', () => { clearTimeout(was); was = setTimeout(s.check, 250); }, { passive: true });
    return s;
  }

  Object.assign(X, { home, dict, KINDS });
})();
