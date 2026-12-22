/* 冬天的装饰之一：人物和器物的画法。没有图片，全部由程序画出，衣着仿故宫博物院藏《冰嬉图》。
   开关和日期在 config/site.js 的 winter 里；整套装饰由哪些文件组成，见 js/winter/main.js 开头。
   人物有一副简单的骨架，能朝任何方向转身。姿势由一组数字描述（见 pose），
   从一个姿势换到另一个时逐渐过渡，所以动作是连贯的。
   颜色在 DAY、NIGHT 里改；八旗的次序、旗名、颜色在 BANNERS 里改。 */
(function () {
  const BANNERS = [  // 旗名、满文名的转写、旗面颜色、镶边颜色（正旗不镶边）
    { zh: '镶黄', mnc: 'kubuhe suwayan', c: 'yellow', edge: 'red' },
    { zh: '正黄', mnc: 'gulu suwayan', c: 'yellow' },
    { zh: '正白', mnc: 'gulu šanyan', c: 'white' },
    { zh: '正红', mnc: 'gulu fulgiyan', c: 'red' },
    { zh: '镶白', mnc: 'kubuhe šanyan', c: 'white', edge: 'red' },
    { zh: '镶红', mnc: 'kubuhe fulgiyan', c: 'red', edge: 'white' },
    { zh: '正蓝', mnc: 'gulu lamun', c: 'blue' },
    { zh: '镶蓝', mnc: 'kubuhe lamun', c: 'blue', edge: 'red' }
  ];
  // 颜料：石青、朱砂、藤黄、铅白、墨、赭石。DAY 用在浅色页面，NIGHT 用在深色页面
  const DAY = { ink: '#2a211c', robe: '#2d4576', robe2: '#3f5d96', yellow: '#dda62f', white: '#f6f0e2', red: '#b83a28', blue: '#3a64a8', green: '#5f8f7a', ochre: '#a9713c', plum: '#6d3f4a',
    skin: '#efcfae', black: '#211d1f', pants: '#f3eee2', steel: '#5f6d78', wood: '#a8412d', gold: '#c8963a', twig: '#8b7350', leather: '#7a5233', paper: '#e9dcc0', water: '#3f627c', fish: '#7f95a3',
    ice: '213,226,235', track: '250,253,255', trackEdge: '132,158,180', crack: '120,146,168', shadow: '62,86,112', frost: '108,146,190', rim: '255,255,255', smoke: '110,110,115' };
  const NIGHT = { ink: '#0c0f14', robe: '#4a68a6', robe2: '#5f80bf', yellow: '#e0b044', white: '#efe8d8', red: '#c94c38', blue: '#5b86cc', green: '#72a68f', ochre: '#c08a52', plum: '#8f5a67',
    skin: '#ecc9a6', black: '#12141a', pants: '#e9e3d5', steel: '#a9b7c4', wood: '#b9503a', gold: '#d3a549', twig: '#8c7a5e', leather: '#93694a', paper: '#e3d6b8', water: '#0c1722', fish: '#9fb4c2',
    ice: '40,58,80', track: '74,98,126', trackEdge: '18,28,42', crack: '120,146,172', shadow: '0,0,0', frost: '168,200,236', rim: '190,215,240', smoke: '200,205,215' };

  const TAU = Math.PI * 2, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t;
  const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };
  const rng = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  /* 页面现在是浅色还是深色：看底色的明暗 */
  function palette() {
    const m = getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g) || [255, 255, 255];
    return (+m[0] + +m[1] + +m[2]) / 3 < 110 ? NIGHT : DAY;
  }

  /* ---------- 姿势 ----------
     H 胯的高度；p 上身前倾，r 上身侧倾；L、R 两只脚的位置 [往前, 往外, 高, 靴子的俯仰]；
     l、r2 两只手相对肩膀的位置 [往前, 往外, 往上]；hp 低头抬头，hy 扭头。 */
  const pose = (o = {}) => [o.H ?? 44, o.p ?? .1, o.r ?? 0, ...(o.L || [2, 4, 9, 0]), ...(o.R || [2, 4, 9, 0]), ...(o.l || [0, 27, -4]), ...(o.r2 || o.l || [0, 27, -4]), o.hp ?? 0, o.hy ?? 0];
  const skate = (ph, v = 1) => {   // 滑行：两腿轮流蹬冰
    const s = Math.sin(ph), a = Math.pow(Math.max(0, s), .75) * v, b = Math.pow(Math.max(0, -s), .75) * v;
    const foot = q => [2 - 28 * q, 3 + 9 * q, 9 + 17 * q, -1.05 * q];
    return pose({ H: 43.5 - Math.abs(s) * 1.5, p: .1 + .1 * v, r: -.09 * s * v, L: foot(a), R: foot(b), l: [-9 * s * v, 27, -4 + 6 * s], r2: [9 * s * v, 27, -4 - 6 * s], hp: -.08 });
  };
  const stand = t => pose({ H: 45.5 + Math.sin(t * 2) * .4, p: .03, L: [1, 5, 9, 0], R: [1, 5, 9, 0], l: [6, 8, -22], r2: [7, 7, -21] });

  /* ---------- 画一个小人 ----------
     a.x、a.y 是脚下的位置，a.k 是大小，a.z 是离开冰面的高度；a.yaw 是朝向（0 朝右，π/2 正对读者，π 朝左，3π/2 背对读者）；
     a.pose 是姿势；a.dress 是衣着；a.wind 是飘带和旗子飘动的方向；a.flag、a.bow、a.stick、a.line…… 是手里和身上的东西 */
  function figure(g, P, a) {
    const q = a.pose, c = Math.cos(a.yaw), sn = Math.sin(a.yaw), t = a.t, k = a.k, D = a.dress;
    const col = n => P[n] || n, robe = col(D.robe), vest = D.vest && col(D.vest), trim = col(D.trim || 'gold'), sleeve = col(D.sleeve || D.robe);
    const lw = Math.max(1.1, .55 / k), wind = clamp(a.wind || 0, -1, 1);
    const main2 = d => col(d.vest || d.robe);
    const pj = (f, s, u) => [f * c - s * sn, -u + (f * sn + s * c) * .14, f * sn + s * c];
    const S = (fill, line = P.ink, w = lw) => { if (fill) { g.fillStyle = fill; g.fill(); } if (line) { g.strokeStyle = line; g.lineWidth = w; g.stroke(); } };
    const line = (p, w, s) => { g.beginPath(); p.forEach((e, i) => i ? g.lineTo(e[0], e[1]) : g.moveTo(e[0], e[1])); g.strokeStyle = s; g.lineWidth = w; g.stroke(); };
    const poly = p => { g.beginPath(); p.forEach((e, i) => i ? g.lineTo(e[0], e[1]) : g.moveTo(e[0], e[1])); g.closePath(); };
    const z = a.z || 0;
    g.save(); g.translate(a.x, a.y); g.scale(k, k); g.lineJoin = g.lineCap = 'round';
    if (!a.noshadow) { const e = 1 - clamp(z / 90); g.fillStyle = `rgba(${P.shadow},${.17 * e})`; g.beginPath(); g.ellipse(0, 1, (q[0] < 26 ? 27 : 19) * (.6 + .4 * e), 4.2 * e, 0, 0, TAU); g.fill(); }
    g.translate(0, -z);

    // 骨架
    const H = q[0], pt = q[1], hip = pj(0, 0, H), cf = 26 * Math.sin(pt), cs = 26 * Math.sin(q[2]), cu = H + 26 * Math.cos(pt) * Math.cos(q[2]), chest = pj(cf, cs, cu);
    const rot = (f, u) => [f * Math.cos(pt) + u * Math.sin(pt), -f * Math.sin(pt) + u * Math.cos(pt)];
    const phi = Math.atan2(chest[0] - hip[0], hip[1] - chest[1]);
    const legs = [0, 1].map(i => {
      const sd = i ? 1 : -1, [f, s, u, b] = q.slice(3 + i * 4, 7 + i * 4), df = f, du = u - (H - 1), D0 = Math.max(1, Math.hypot(df, du)), h = Math.sqrt(Math.max(0, 380 - D0 * D0 / 4));
      const kn = pj(df / 2 - du / D0 * h, sd * (4 + s) / 2, H - 1 + du / 2 + df / D0 * h), an = pj(f, sd * s, u);
      return { hp: pj(0, sd * 4, H - 1), kn, an, b, d: an[2] + kn[2] };
    });
    const arms = [0, 1].map(i => {
      const sd = i ? 1 : -1, sh = pj(cf, cs + sd * 7.6, cu - 2), [f, s, u] = q.slice(11 + i * 3, 14 + i * 3), [rf, ru] = rot(f, u);
      let hd = pj(cf + rf, cs + sd * (7.6 + s), cu - 2 + ru); const hold = i ? a.holdR : a.holdL;
      if (hold) { let hx = (hold.x - a.x) / k - sh[0], hy = (hold.y - a.y) / k + z - sh[1]; const m = Math.hypot(hx, hy), e = m > 36 ? 36 / m : 1, w = hold.w ?? 1; hd = [mix(hd[0], sh[0] + hx * e, w), mix(hd[1], sh[1] + hy * e, w), hd[2]]; }
      return { sh, hd, d: hd[2], i };
    });

    // 身后的东西：旗、箭囊、辫子。正面时最先画，背面时最后画
    const behind = () => {
      if (a.flag) drawFlag(); if (a.quiver) drawQuiver();
      const n = pj(cf + rot(-6, 9)[0], cs, cu + rot(-6, 9)[1]), w = Math.sin(t * 5 + (a.seed || 0)) * 3, dr = wind * 13;
      g.beginPath(); g.moveTo(n[0], n[1]); g.quadraticCurveTo(n[0] - c * 5 + dr * .3, n[1] + 9, n[0] - c * 5 + dr + w * .5, n[1] + 21 - Math.abs(dr) * .5); S(null, P.black, 2.1);
    };
    const drawQuiver = () => {
      const e = pj(cf * .6 - 8, cs + 3, H + 14); g.save(); g.translate(e[0], e[1]); g.rotate(phi - .4 * (c || .1) - (sn < 0 ? .25 : 0));
      for (let i = -1; i <= 1; i++) { line([[i * 2.6, 0], [i * 4.2, -25]], 1.3, P.twig); g.beginPath(); g.ellipse(i * 4.2, -26, 2, 6, i * .1, 0, TAU); S(i ? P.white : P.black, P.ink, lw * .8); }
      poly([[-5, -4], [5, -4], [3.4, 15], [-3.4, 15]]); S(P.red); poly([[-5, -4], [5, -4], [4.6, 0], [-4.6, 0]]); S(P.gold); g.restore();
    };
    const drawFlag = () => {
      const b = a.flag, main = P[b.c], edge = P[b.edge || b.c], bs = pj(-5, cs * .2, H + 2), fp = Math.abs(pt) < 1.6 ? pt * .42 : pt, tf = -9 * Math.cos(fp) + 98 * Math.sin(fp), tu = 9 * Math.sin(fp) + 98 * Math.cos(fp), tp = pj(tf, cs * 2.6, H + 2 + tu);
      line([bs, tp], 2.7, P.ink); line([bs, tp], 1.5, P.wood);
      const ux = (bs[0] - tp[0]) / 98, uy = (bs[1] - tp[1]) / 98, dir = wind || .3, L = 44 * (.45 + .55 * Math.abs(dir)) * Math.sign(dir), dn = 11 * (1 - Math.abs(dir));
      const at = (s, v) => { const h = 3 + mix(27 * v, 12 + 5 * v, s); return [tp[0] + ux * h + L * s, tp[1] + uy * h + dn * s + Math.sin(t * 7 - s * 5 + (a.seed || 0)) * 4.4 * s]; };
      const face = (ins, sc) => { g.beginPath(); const n = 24; for (let j = 0; j <= 2 * n + 1; j++) { const up = j <= n, s = (up ? j : 2 * n + 1 - j) / n * (1 - ins * 2.2), p = at(s, up ? ins : 1 - ins), w = sc * Math.abs(Math.sin(s * Math.PI * 4)) * (1 - s * .4) * (up ? -1 : 1); j ? g.lineTo(p[0], p[1] + w) : g.moveTo(p[0], p[1]); } g.closePath(); };
      face(0, 4.2); S(edge); if (b.edge) { face(.14, 2.6); S(main, null); }
      g.beginPath(); for (let i = 0; i <= 14; i++) { const s = .1 + i / 14 * .52, p = at(s, .5 + Math.sin(i * .95) * .2 * (1 - s * .5)); i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]); } S(null, b.c === 'yellow' ? P.robe : b.c === 'white' ? P.blue : P.gold, 1.7);
      const rb = [tp]; for (let i = 1; i <= 8; i++) rb.push([tp[0] + Math.sign(dir) * i * 4.4 * (.4 + .6 * Math.abs(dir)), tp[1] - 2 + Math.sin(t * 7 - i * .9) * i * .55 - i * .5 + dn * i * .1]); line(rb, 2.6, P.ink); line(rb, 1.5, P.white);
      g.beginPath(); g.ellipse(tp[0], tp[1] - 2, 2.6, 5, phi, 0, TAU); S(P.black);
    };

    const leg = l => {
      line([l.hp, l.kn, l.an], 9.4 + lw, P.ink); line([l.hp, l.kn, l.an], 9.4, P.pants);
      const sg = c < 0 ? -1 : 1, ac = Math.abs(c), sx = l.an[0] - l.kn[0], sy = l.an[1] - l.kn[1], base = Math.atan2(-sx, sy) * .75;
      g.save(); g.translate(l.an[0], l.an[1]); g.rotate(mix(base, -sg * ac * l.b, l.b ? .6 : 0) * (l.b || H < 30 ? 1 : .5)); const toe = sg * (3.5 + 6.5 * ac);
      g.beginPath(); g.moveTo(-4.3, -4); g.lineTo(4.3, -4); g.lineTo(3.9, 3); g.quadraticCurveTo(toe * .8, 3.6, toe + sg * 1.4, 4.6); g.lineTo(toe, 7.6); g.lineTo(-sg * 4, 7.6); g.lineTo(-3.9, 3); g.closePath(); S(P.black);
      if (!a.boots) { g.beginPath(); g.moveTo(-sg * 6 * (.4 + .6 * ac), 9); g.lineTo(toe + sg, 9); g.quadraticCurveTo(toe + sg * 5, 8.6, toe + sg * 4, 5); S(null, P.steel, 1.6); }
      g.restore();
    };
    const arm = e => {
      const { sh, hd } = e, an = Math.atan2(hd[1] - sh[1], hd[0] - sh[0]), nx = -Math.sin(an), ny = Math.cos(an), L = Math.hypot(hd[0] - sh[0], hd[1] - sh[1]), bend = clamp((34 - L) * .32, 0, 9), mx = (sh[0] + hd[0]) / 2, my = (sh[1] + hd[1]) / 2 + bend + 1;
      g.beginPath(); g.arc(hd[0] + Math.cos(an) * 2, hd[1] + Math.sin(an) * 2, 2.7, 0, TAU); S(P.skin);
      g.beginPath(); g.moveTo(sh[0] - nx * 4.6, sh[1] - ny * 4.6); g.quadraticCurveTo(mx - nx * 4, my - ny * 4, hd[0] - nx * 3, hd[1] - ny * 3); g.lineTo(hd[0] + nx * 4.2, hd[1] + ny * 4.2); g.quadraticCurveTo(mx + nx * 5.6, my + ny * 5.6, sh[0] + nx * 5, sh[1] + ny * 5); g.closePath(); S(sleeve);
      const cx = Math.cos(an) * 3.6, cy = Math.sin(an) * 3.6; poly([[hd[0] - nx * 3.4, hd[1] - ny * 3.4], [hd[0] + nx * 4.6, hd[1] + ny * 4.6], [hd[0] - cx + nx * 4.6, hd[1] - cy + ny * 4.6], [hd[0] - cx - nx * 3.4, hd[1] - cy - ny * 3.4]]); S(vest || trim, P.ink, lw * .7);
      line([[sh[0] + nx * 2, sh[1] + ny * 2], [mx + nx * 2.5, my + ny * 2.5]], lw * .55, P.ink);
    };

    if (sn > -.12) behind();
    const far = arms.filter(e => e.d < -7), near = arms.filter(e => e.d >= -7).sort((m, n) => m.d - n.d);
    far.forEach(arm); legs.sort((m, n) => m.d - n.d).forEach(leg);

    // 袍子的下摆：罩住两膝，往后扬起。取各点的外包线，什么姿势都合身
    const w = 7.6 * Math.abs(sn) + 6.4 * Math.abs(c), hr = (x, y) => [hip[0] + x * Math.cos(phi) - y * Math.sin(phi), hip[1] + x * Math.sin(phi) + y * Math.cos(phi)];
    const fly = Math.sin(t * 6 + (a.seed || 0)) * 2, tl = pj(-10, 0, Math.max(4, H - 27)), whirl = a.whirl || 0;
    const pts = [hr(-w, -3), hr(w, -3)]; for (const l of legs) { const o = l.kn[1] > hip[1] - 4 ? 7 : 3; pts.push([l.kn[0] - 8.6 - whirl * 7, l.kn[1] + o - whirl * 4], [l.kn[0] + 8.6 + whirl * 7, l.kn[1] + o - whirl * 4]); if (o < 7) pts.push([l.kn[0] - 5, l.kn[1] - 6.4], [l.kn[0] + 5, l.kn[1] - 6.4]); }
    pts.push([tl[0] + wind * 9 + fly * .5 * Math.sign(wind || 1), tl[1] - Math.abs(wind) * 4 - fly * .4]);
    const hull = p => { p = [...p].sort((m, n) => m[0] - n[0] || m[1] - n[1]); const h = r => { const o = []; for (const e of r) { while (o.length > 1 && (o[o.length - 1][0] - o[o.length - 2][0]) * (e[1] - o[o.length - 2][1]) - (o[o.length - 1][1] - o[o.length - 2][1]) * (e[0] - o[o.length - 2][0]) <= 0) o.pop(); o.push(e); } o.pop(); return o; }; return h(p).concat(h(p.reverse())); };
    const hu = hull(pts); poly(hu); S(robe);
    g.save(); poly(hu); g.clip(); for (let i = 0; i < hu.length; i++) { const m = hu[i], n = hu[(i + 1) % hu.length], lowest = Math.max(...hu.map(e => e[1])); if (m[1] > lowest - 11 && n[1] > lowest - 11 && H > 26) line([[m[0], m[1] - 2.4], [n[0], n[1] - 2.4]], 1.9, trim); } g.restore();
    const md = [(legs[0].kn[0] + legs[1].kn[0]) / 2, (legs[0].kn[1] + legs[1].kn[1]) / 2]; line([hr(-1, 2), [md[0] - 3, md[1]]], lw * .6, P.ink); line([hr(3, 3), [mix(md[0], tl[0], .5), mix(md[1], tl[1], .5)]], lw * .6, P.ink);

    // 上身；外罩马褂的，颜色另设
    g.save(); g.translate(hip[0], hip[1]); g.rotate(phi); const tw = w + .8, th = -Math.max(20, Math.hypot(chest[0] - hip[0], chest[1] - hip[1]));
    g.beginPath(); g.moveTo(-tw, th + 1); g.quadraticCurveTo(0, th - 3.5, tw, th + 1); g.lineTo(w + 1, -11); g.lineTo(w, 0); g.lineTo(-w, 0); g.lineTo(-w - 1, -11); g.closePath(); S(robe);
    if (vest) { poly([[-tw - .4, th + .6], [tw + .4, th + .6], [w + 1.8, -5], [-w - 1.8, -5]]); S(vest); poly([[-w - 1.6, -8], [w + 1.6, -8], [w + 1.8, -5], [-w - 1.8, -5]]); S(trim, null); if (sn > .1) line([[c * 4, th + 1], [c * 4, -5]], 1.5, trim); }
    else if (sn > .1) { g.beginPath(); g.moveTo(c * 3 - 3, th); g.quadraticCurveTo(c * 3 + 4, th + 5, c * 3 + 5, -10); S(null, trim, 1.5); }
    poly([[-w - .3, -3.4], [w + .3, -3.4], [w, 0], [-w, 0]]); S(vest ? P.gold : P.black, P.ink, lw * .7); g.restore();
    const bt = hr(-Math.sign(c || 1) * w * .7, 0); g.beginPath(); g.moveTo(bt[0], bt[1]); g.quadraticCurveTo(bt[0] + wind * 6, bt[1] + Math.min(8, H * .3), bt[0] + wind * 11 + fly * .5, bt[1] + Math.min(16, H - 5) - Math.abs(wind) * 5); S(null, P.white, 1.7);

    // 头：暖帽，帽檐上翻，红缨
    const hf = pt + q[17], head = pj(cf + 12.5 * Math.sin(hf), cs * 1.35, cu + 12.5 * Math.cos(hf)), yw = a.yaw + q[18], hc = Math.cos(yw), hs = Math.sin(yw);
    const drawHead = () => {
      g.save(); g.translate(head[0], head[1]); g.rotate(Math.abs(phi) > 1.6 ? phi : phi * .75 + q[17] * c * .9);
      g.beginPath(); g.ellipse(0, 1, 6.6, 7.2, 0, 0, TAU); S(hs < -.3 ? P.black : P.skin);
      if (hs >= -.3) {
        if (Math.abs(hc) > .45) { g.beginPath(); g.ellipse(-hc * 5.2, 1, 2.6, 6.2, 0, 0, TAU); g.fillStyle = P.black; g.fill(); }
        g.fillStyle = P.ink; const fx = hc * 4, sp = 2.5 * Math.abs(hs) + .3, blink = Math.sin(t * .9 + (a.seed || 0) * 7) > .985 ? .2 : 1;
        for (const e of [-1, 1]) { g.beginPath(); g.ellipse(fx + e * sp, 1.2, .85, .98 * blink, 0, 0, TAU); g.fill(); }
        g.beginPath(); if (a.mood === 'oh') { g.ellipse(fx, 5, 1.2, 1.5, 0, 0, TAU); S(P.wood, null); } else { g.moveTo(fx - 1.3, 4.6); g.quadraticCurveTo(fx, a.mood === 'joy' ? 6.6 : 5.5, fx + 1.3, 4.6); S(null, P.wood, .9); }
      }
      g.beginPath(); g.moveTo(-6.2, -6.5); g.quadraticCurveTo(-5, -15, 0, -15.5); g.quadraticCurveTo(5, -15, 6.2, -6.5); g.closePath(); S(P.red);
      g.beginPath(); g.moveTo(-7, -2.2); g.quadraticCurveTo(0, -.2, 7, -2.2); g.lineTo(9.2, -8.6); g.quadraticCurveTo(0, -5.3, -9.2, -8.6); g.closePath(); S(P.black);
      g.beginPath(); g.arc(0, -16.5, 1.7, 0, TAU); S(P.gold, P.ink, lw * .7); g.restore();
    };
    const tuck = pt > .7 ? near.splice(0) : [];   // 俯身时头在手臂前面
    tuck.forEach(arm); if (sn > -.12) { drawHead(); near.forEach(arm); } else { near.forEach(arm); drawHead(); }

    // 手里的东西
    const R = arms[1], Lh = arms[0], loc = o => [(o.x - a.x) / k, (o.y - a.y) / k + z];
    if (a.bow) {
      const d = a.aim ? a.aim.d : 0, h = a.bowHand === 0 ? Lh : R; let an = Math.atan2(h.hd[1] - h.sh[1], h.hd[0] - h.sh[0]); if (d) { let df = a.aim.ang - an; df = Math.atan2(Math.sin(df), Math.cos(df)); an += df * d; }
      g.save(); g.translate(h.hd[0], h.hd[1]); g.rotate(an); const pull = a.aim && a.aim.loose ? 0 : 17 * d;
      g.beginPath(); g.moveTo(-6, -19); g.quadraticCurveTo(2, -15, 4, -4); g.lineTo(4, 4); g.quadraticCurveTo(2, 15, -6, 19); S(null, P.ink, 3); S(null, P.wood, 1.7);
      line([[-6, -19], [-6 - pull, 0], [-6, 19]], Math.max(.7, lw * .6), P.ink); if (d > .3 && pull) line([[-6 - pull, 0], [13, 0]], 1.5, P.ink); g.restore();
    }
    if (a.stick) {   // 球杖
      const sw = a.stick.sw || 0, tip = pj(21 + sw * 22, 4, 3 + Math.max(0, -sw) * 16 + Math.max(0, sw) * 5), mid = R.hd, top = [mid[0] + (mid[0] - tip[0]) * .16, mid[1] + (mid[1] - tip[1]) * .16], hook = [tip[0] + (c < 0 ? -1 : 1) * 9 * Math.abs(c) + 2, tip[1] - 1.5];
      line([top, tip, hook], 4, P.ink); line([top, tip, hook], 2.5, P.ochre);
    }
    if (a.pole) { const m = [(R.hd[0] + Lh.hd[0]) / 2, (R.hd[1] + Lh.hd[1]) / 2], b = [m[0] + c * 5, m[1] + 32], u = [m[0] - c * 5, m[1] - 24]; line([u, b], 3.6, P.ink); line([u, b], 2.2, P.ochre); line([[m[0] + c * 3.8, m[1] + 24], b], 3, P.steel); }   // 冰镩
    if (a.wood) { const m = [(R.hd[0] + Lh.hd[0]) / 2, (R.hd[1] + Lh.hd[1]) / 2]; for (let i = 0; i < 3; i++) { line([[m[0] - 12, m[1] - 2 - i * 3.4], [m[0] + 12, m[1] - i * 3.4]], 4.4, P.ink); line([[m[0] - 12, m[1] - 2 - i * 3.4], [m[0] + 12, m[1] - i * 3.4]], 3, P.ochre); } }
    if (a.line) {   // 钓竿和钓线
      const h = R.hd, e = loc(a.line), sg = c < 0 ? -1 : 1, up = a.line.up || 0, tip = [h[0] + sg * mix(30, 22, up), h[1] - mix(15, 34, up)];
      g.beginPath(); g.moveTo(h[0] - sg * 7, h[1] + 4); g.quadraticCurveTo(h[0] + sg * 14, h[1] - 10 - up * 9, tip[0], tip[1]); S(null, P.ink, 2.4); S(null, P.ochre, 1.3); line([tip, e], .7, P.ink);
      if (a.line.fish) drawFish(g, P, e[0], e[1] + 6, 1, Math.PI / 2 + Math.sin(t * 22) * .5); else if (!up) { g.beginPath(); g.arc(e[0], e[1] - 2 + Math.sin(t * 3) * .8, 1.7, 0, TAU); S(P.red, P.ink, .7); }
    }
    if (a.swords) for (const e of arms) {   // 双刀，在手里转
      const w = t * 8 * (e.i ? 1 : -1) + e.i * 1.6; g.save(); g.translate(e.hd[0], e.hd[1]); g.rotate(w); line([[-7, 0], [0, 0]], 3.2, P.ink); line([[-7, 0], [0, 0]], 1.9, P.red);
      g.beginPath(); g.moveTo(1, -2); g.quadraticCurveTo(17, -5.5, 29, -7); g.quadraticCurveTo(25, 1, 1, 2.4); g.closePath(); S('#dfe6ea'); g.beginPath(); g.moveTo(-7, 0); g.quadraticCurveTo(-12, 3, -14, 9); S(null, P.red, 2); g.restore();
    }
    if (a.fan) {   // 中幡：一根长竿，挂着长幅，竿顶有小伞和小旗
      const h = R.hd, L = a.fan.len || 88, sway = Math.sin(t * 2.4 + (a.seed || 0)) * .07, tx = h[0] + Math.sin(sway) * L, ty = h[1] - Math.cos(sway) * L, on = (u, d) => [mix(h[0], tx, u) + d * Math.cos(sway), mix(h[1], ty, u) + d * Math.sin(sway)], dir = c < -.2 ? -1 : 1;
      line([[h[0] - Math.sin(sway) * 9, h[1] + 9], [tx, ty]], 3.2, P.ink); line([[h[0] - Math.sin(sway) * 9, h[1] + 9], [tx, ty]], 1.9, P.ochre);
      g.beginPath(); const wv = u => Math.sin(t * 5 - u * 5) * 2.4 * (1 - u); g.moveTo(...on(.9, 0)); for (let i = 0; i <= 8; i++) { const u = .9 - i / 8 * .62; g.lineTo(...on(u, dir * (15 + wv(u)))); } g.lineTo(...on(.21, dir * 8)); g.lineTo(...on(.28, 0)); g.closePath(); S(main2(D)); line([on(.86, dir * 3.4), on(.34, dir * 3.4)], 1.2, trim); line([on(.86, dir * 11), on(.34, dir * 11)], 1.2, trim);
      g.beginPath(); g.moveTo(...on(.93, -9)); g.quadraticCurveTo(...on(1.04, 0), ...on(.93, 9)); g.closePath(); S(P.red); for (const d of [-7, 0, 7]) line([on(.93, d), on(.89, d)], 1.4, P.gold); line([on(1, 0), on(1.09, 0)], 1.4, P.ink); const f = on(1.09, 0); g.beginPath(); g.moveTo(f[0], f[1]); g.lineTo(f[0] + wind * 13, f[1] + 3); g.lineTo(f[0], f[1] + 7); g.closePath(); S(P.yellow, P.ink, lw * .7);
    }
    if (a.drum) {   // 腰鼓
      const m = pj(11, 0, H + 7); g.beginPath(); g.ellipse(m[0], m[1], 9.5, 7.5, 0, 0, TAU); S(P.red); g.beginPath(); g.ellipse(m[0], m[1], 6.6, 5, 0, 0, TAU); S(P.paper, P.gold, 1.4); for (const e of arms) { const dx = m[0] - e.hd[0], dy = m[1] - 5 - e.hd[1], n = Math.hypot(dx, dy) || 1; line([e.hd, [e.hd[0] + dx / n * 13, e.hd[1] + dy / n * 13]], 1.8, P.ink); }
    }
    if (a.ball) { const h = [(R.hd[0] + Lh.hd[0]) / 2, (R.hd[1] + Lh.hd[1]) / 2]; silkBall(g, P, h[0], h[1] - 3, 7, t * 2); }
    if (a.fish) { const h = R.hd; line([h, [h[0], h[1] + 6]], .8, P.ink); drawFish(g, P, h[0], h[1] + 13, 1, Math.PI / 2 + Math.sin(t * 5) * .15); }
    if (sn <= -.12) behind();
    a.hands = arms.sort((m, n) => m.i - n.i).map(e => ({ x: a.x + e.hd[0] * k, y: a.y + (e.hd[1] - z) * k }));
    g.restore();
  }

  function drawFish(g, P, x, y, s, r) {
    g.save(); g.translate(x, y); g.rotate(r); g.scale(s, s); g.beginPath(); g.moveTo(-8, 0); g.quadraticCurveTo(-2, -5, 5, -1.4); g.lineTo(9, -4); g.lineTo(9, 4); g.lineTo(5, 1.4); g.quadraticCurveTo(-2, 5, -8, 0); g.closePath();
    g.fillStyle = P.fish; g.fill(); g.strokeStyle = P.ink; g.lineWidth = 1; g.stroke(); g.fillStyle = P.ink; g.beginPath(); g.arc(-5, -.8, .8, 0, TAU); g.fill(); g.restore();
  }

  /* ---------- 器物 ---------- */
  const pen = (g, P) => ({
    ln: (p, w, s) => { g.beginPath(); p.forEach((e, i) => i ? g.lineTo(e[0], e[1]) : g.moveTo(e[0], e[1])); g.strokeStyle = s; g.lineWidth = w; g.stroke(); },
    pole(a, b, c, d, w = 3, s = P.wood) { this.ln([[a, b], [c, d]], w + 1.3, P.ink); this.ln([[a, b], [c, d]], w, s); }
  });
  const at = (g, o, fn) => { g.save(); g.translate(o.x, o.y); g.scale(o.k, o.k); g.lineCap = g.lineJoin = 'round'; fn(); g.restore(); };
  const small = (g, P, x, y, l, c, t) => { g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l * .5, y + 1 + Math.sin(t * 5 + x) * 3, x + l, y + 8 + Math.sin(t * 5 + x + 1) * 3); g.lineTo(x, y + 13); g.closePath(); g.fillStyle = P[c]; g.fill(); g.strokeStyle = P.ink; g.lineWidth = .9; g.stroke(); };
  /* 旌门：两边各一组三脚木架，架在石墩上；上有两道横木、五面小旗，中间悬一个天球 */
  function gate(g, P, G, part, t) {
    const w = 50, top = -138, p = pen(g, P);
    at(g, G, () => {
      const stone = (a, b) => { g.beginPath(); g.ellipse(a, b, 5, 3, 0, 0, TAU); g.fillStyle = P.white; g.fill(); g.strokeStyle = P.ink; g.lineWidth = .9; g.stroke(); };
      if (part === 'back') { for (const s of [-1, 1]) { stone(s * w - 2, -9); p.pole(s * w - 2, -10, s * w, top); } return; }
      for (const s of [-1, 1]) for (const e of [-9, 8]) { stone(s * w + e, e > 0 ? 7 : 3); p.pole(s * w + e, e > 0 ? 5 : 1, s * w, top); }
      p.pole(-w - 7, top + 5, w + 7, top + 5, 2.6); p.pole(-w - 5, top + 15, w + 5, top + 15, 2);
      ['red', 'yellow', 'blue', 'white', 'red'].forEach((c, i) => { const x = (i - 2) * w / 2; p.ln([[x, top + 5], [x, top - 20]], 1.2, P.ink); small(g, P, x, top - 20, i % 4 ? 17 : 20, c, t); });
      g.translate(0, top + 15); g.rotate(G.swing); p.ln([[0, 0], [0, 12]], 1.1, P.ink); silkBall(g, P, 0, 19, 7.5, 0); for (const e of [-2.5, 0, 2.5]) { g.beginPath(); g.moveTo(e * .5, 26); g.quadraticCurveTo(e, 31, e * 1.3 - G.swing * 6, 36); g.strokeStyle = e ? P.red : P.gold; g.lineWidth = 1.5; g.stroke(); }
    });
  }
  function silkBall(g, P, x, y, r, a) { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fillStyle = P.red; g.fill(); g.strokeStyle = P.ink; g.lineWidth = r * .15; g.stroke(); g.beginPath(); g.ellipse(0, 0, r * .4, r, 0, 0, TAU); g.moveTo(-r, 0); g.lineTo(r, 0); g.strokeStyle = P.gold; g.lineWidth = r * .19; g.stroke(); g.restore(); }
  /* 冰洞：o.r 是凿开的程度 */
  function hole(g, P, o, t) {
    if (o.r <= 0) return; at(g, o, () => { const r = o.r;
      g.beginPath(); g.ellipse(0, 0, 21 * r, 8 * r, 0, 0, TAU); g.fillStyle = `rgb(${P.track})`; g.fill(); g.strokeStyle = `rgba(${P.trackEdge},.8)`; g.lineWidth = 1; g.stroke();
      g.beginPath(); g.ellipse(0, .8, 16 * r, 5.6 * r, 0, 0, TAU); g.fillStyle = P.water; g.fill(); g.strokeStyle = P.ink; g.lineWidth = .9; g.stroke();
      g.save(); g.clip(); g.strokeStyle = 'rgba(255,255,255,.4)'; const q = t * .5 % 1; g.globalAlpha *= 1 - q; g.beginPath(); g.ellipse(0, 1, 13 * q, 4.6 * q, 0, 0, TAU); g.stroke(); g.restore();
      for (const [a, b, c] of [[-25, 3, 4], [24, -4, 3], [22, 6, 4.4], [-20, -7, 3]]) { g.beginPath(); g.moveTo(a * r - c, b); g.lineTo(a * r, b - c * .8); g.lineTo(a * r + c, b + .6); g.lineTo(a * r + 1, b + c * .5); g.closePath(); g.fillStyle = `rgb(${P.track})`; g.fill(); g.strokeStyle = `rgba(${P.trackEdge},.9)`; g.lineWidth = .8; g.stroke(); } });
  }
  function stool(g, P, o) { at(g, o, () => { const p = pen(g, P); p.pole(-9, 0, 8, -13, 1.8, P.ochre); p.pole(9, 0, -8, -13, 1.8, P.ochre); p.pole(-10, -14, 10, -14, 3, P.red); }); }
  function basket(g, P, o, n) { at(g, o, () => { for (let i = 0; i < Math.min(n, 3); i++) drawFish(g, P, (i - 1) * 4.5, -17, .8, Math.PI / 2 + (i - 1) * .3 + Math.PI); g.beginPath(); g.moveTo(-9, -13); g.quadraticCurveTo(-13, -4, -8, 1); g.lineTo(8, 1); g.quadraticCurveTo(13, -4, 9, -13); g.closePath(); g.fillStyle = P.ochre; g.fill(); g.strokeStyle = P.ink; g.lineWidth = 1.1; g.stroke(); g.lineWidth = .6; g.beginPath(); for (const y of [-9, -5, -1]) { g.moveTo(-11, y); g.lineTo(11, y); } for (const x of [-5, 0, 5]) { g.moveTo(x, -13); g.lineTo(x, 1); } g.stroke(); }); }
  /* 火堆：o.lv 是火势；上面用三根木棍吊一把壶，旁边插着烤的鱼 */
  function fire(g, P, o, t) {
    at(g, o, () => { const p = pen(g, P), L = o.lv;
      if (L > 0) { const q = g.createRadialGradient(0, -8, 2, 0, -4, 74); q.addColorStop(0, `rgba(255,170,70,${.42 * L})`); q.addColorStop(1, 'rgba(255,170,70,0)'); g.save(); const gl = o.glow || 1; g.scale(gl, gl * .55); g.fillStyle = q; g.fillRect(-80, -80, 160, 160); g.restore(); }
      if (o.wood) { p.pole(-15, 2, 11, -6, 3.6, P.ochre); p.pole(15, 2, -11, -6, 3.6, P.ochre); p.pole(-13, -2, 14, -1, 3.4, P.twig); }
      if (L > 0) for (const [c, s, w] of [[P.red, 1, 10], ['#e8842c', .74, 7.4], ['#f8d568', .44, 4.6]]) { g.beginPath(); g.moveTo(-w, -4); for (let i = 0; i <= 10; i++) { const u = i / 10, e = 1 - Math.abs(u - .5) * 2, x = mix(-w, w, u), y = -5 - 30 * s * L * Math.pow(e, .8) * (.72 + .28 * Math.sin(t * 9 + i * 2.1 + s * 5)); g.lineTo(x + Math.sin(t * 7 + i) * 1.6 * e, y); } g.lineTo(w, -4); g.closePath(); g.fillStyle = c; g.fill(); if (s === 1) { g.strokeStyle = P.ink; g.lineWidth = .9; g.stroke(); } }
      if (o.pot > 0) { g.globalAlpha *= o.pot; p.pole(-21, 5, 0, -58, 2.2); p.pole(21, 5, 0, -58, 2.2); p.ln([[0, -57], [0, -46]], 1, P.ink); g.beginPath(); g.arc(0, -46, 6, Math.PI, 0); g.strokeStyle = P.ink; g.lineWidth = 1.3; g.stroke(); g.beginPath(); g.moveTo(-8, -46); g.quadraticCurveTo(-11, -34, -5, -32); g.lineTo(5, -32); g.quadraticCurveTo(11, -34, 8, -46); g.closePath(); g.fillStyle = P.steel; g.fill(); g.lineWidth = 1.1; g.stroke(); p.ln([[8, -42], [13, -46]], 2.2, P.ink); }
      for (let i = 0; i < (o.fish || 0); i++) { const x = i ? 25 : -25; p.ln([[x * 1.1, 6], [x * .62, -20]], 1.4, P.ink); drawFish(g, P, x * .68, -16, .85, i ? -1.1 : -2.05); }
      if (L > .5 && o.smoke !== false) for (let i = 0; i < 4; i++) { const u = (t * .22 + i / 4) % 1; g.beginPath(); const y = -40 - u * 66, x = Math.sin(t * .8 + i * 2 + u * 4) * 5 + u * 15; g.moveTo(x, y); g.bezierCurveTo(x - 7, y - 6, x + 9, y - 10, x + 1, y - 17); g.strokeStyle = `rgba(${P.smoke},${.42 * Math.sin(u * Math.PI)})`; g.lineWidth = 1.6 + u * 2.4; g.stroke(); } });
  }
  function goal(g, P, o, t) { at(g, o, () => { const p = pen(g, P); for (const [x, y] of [[-3 * o.d, -13], [3 * o.d, 13]]) { p.pole(x, y, x, y - 54, 2.4); small(g, P, x, y - 55, 17, o.c, t); } }); }
  /* 冰床：木板下装两条铁，前面系绳 */
  function sled(g, P, o) { at(g, o, () => { const d = o.d; g.fillStyle = `rgba(${P.shadow},.16)`; g.beginPath(); g.ellipse(0, 1, 34, 4.5, 0, 0, TAU); g.fill(); const p = pen(g, P); p.ln([[-28 * d, 0], [26 * d, 0], [33 * d, -6]], 2, P.steel); for (const x of [-20, 18]) p.pole(x, 0, x, -7, 2.2, P.ochre); g.beginPath(); g.rect(-29, -12, 58, 5); g.fillStyle = P.red; g.fill(); g.strokeStyle = P.ink; g.lineWidth = 1.1; g.stroke(); g.beginPath(); g.rect(-24, -14.5, 44, 3); g.fillStyle = P.yellow; g.fill(); g.stroke(); }); }

  /* ---------- 冰上用品 ---------- 趣味栏目里画的大件，o.x、o.y 是底边的中点 */
  const shape = (g, P, fn, fill, w = 1.3) => { g.beginPath(); fn(); g.closePath(); g.fillStyle = fill; g.fill(); g.strokeStyle = P.ink; g.lineWidth = w; g.stroke(); };
  const ground = (g, P, w) => { g.fillStyle = `rgba(${P.shadow},.16)`; g.beginPath(); g.ellipse(0, 1, w, w * .11 + 2, 0, 0, TAU); g.fill(); };
  const THINGS = {
    /* 冰鞋：木板底下嵌一条铁，皮条绑在靴子上 */
    skate(g, P, t) {
      ground(g, P, 58); g.save(); g.translate(0, -3); g.rotate(Math.sin(t * 1.1) * .035); const p = pen(g, P);
      g.beginPath(); g.moveTo(-46, -6); g.lineTo(40, -6); g.quadraticCurveTo(60, -6, 60, -24); g.strokeStyle = P.ink; g.lineWidth = 6.4; g.stroke(); g.strokeStyle = P.steel; g.lineWidth = 4; g.stroke();
      shape(g, P, () => { g.moveTo(-50, -20); g.lineTo(46, -20); g.quadraticCurveTo(56, -20, 59, -28); g.lineTo(54, -11); g.quadraticCurveTo(50, -9, 42, -9); g.lineTo(-48, -9); }, P.ochre); for (const x of [-34, -6, 24]) p.ln([[x, -18], [x + 9, -11]], .7, P.ink);
      shape(g, P, () => { g.moveTo(-40, -21); g.lineTo(-37, -74); g.quadraticCurveTo(-24, -79, -10, -74); g.quadraticCurveTo(-11, -52, -2, -46); g.quadraticCurveTo(24, -42, 42, -36); g.quadraticCurveTo(53, -32, 50, -21); }, P.black); shape(g, P, () => { g.moveTo(-40, -21); g.lineTo(50, -21); g.lineTo(50, -27); g.lineTo(-39.6, -27); }, P.white, 1); g.beginPath(); g.moveTo(-20, -50); g.quadraticCurveTo(-14, -38, 6, -36); g.strokeStyle = P.gold; g.lineWidth = 1.6; g.stroke();
      for (const [a, b, c, d] of [[-34, -20, -14, -44], [-12, -20, -34, -44], [14, -20, 24, -41], [30, -20, 12, -43]]) p.pole(a, b, c, d, 2.6, P.leather); p.pole(-35, -45, -12, -45, 2.8, P.leather); g.restore();
    },
    /* 拖床：木床装两条铁，铺着毡垫 */
    sled(g, P, t) {
      ground(g, P, 72); const p = pen(g, P), s = Math.sin(t * 1.4) * 1.5; g.save(); g.translate(s, 0);
      g.beginPath(); g.moveTo(-60, -2); g.lineTo(50, -2); g.quadraticCurveTo(68, -2, 70, -20); g.strokeStyle = P.ink; g.lineWidth = 6; g.stroke(); g.strokeStyle = P.steel; g.lineWidth = 3.6; g.stroke(); for (const x of [-46, -8, 34]) p.pole(x, -4, x, -22, 4.4, P.ochre);
      shape(g, P, () => { g.rect(-62, -32, 116, 10); }, P.red); shape(g, P, () => { g.moveTo(-56, -44); g.quadraticCurveTo(-4, -49, 44, -44); g.lineTo(48, -32); g.lineTo(-58, -32); }, P.yellow); for (let x = -48; x < 44; x += 13) p.ln([[x, -43], [x + 1, -34]], .8, P.wood);
      p.pole(-58, -34, -58, -66, 4, P.red); p.pole(-34, -36, -34, -62, 3.4, P.red); p.pole(-60, -64, -32, -62, 3.4, P.red); g.beginPath(); g.moveTo(54, -28); g.quadraticCurveTo(76, -20 + s * 2, 96, -46 + s); g.strokeStyle = P.leather; g.lineWidth = 2; g.stroke(); g.restore();
    },
    /* 冰镩：铁头木柄，立在凿开的冰上 */
    pick(g, P, t) {
      const p = pen(g, P), d = Math.max(0, Math.sin(t * 3)) * 9; hole(g, P, { x: 0, y: -8, k: 2.3, r: 1 }, t); g.save(); g.translate(2, -6 - d); g.rotate(.1); p.pole(0, -40, 0, -134, 6, P.ochre); p.pole(-13, -126, 13, -126, 5, P.ochre); shape(g, P, () => { g.moveTo(-5, -46); g.lineTo(5, -46); g.lineTo(4.4, -14); g.lineTo(0, 2); g.lineTo(-4.4, -14); }, P.steel); p.ln([[0, -44], [0, -10]], 1, '#ffffff88'); p.pole(-5.5, -46, 5.5, -46, 4, P.black); g.restore();
      if (d < 2) for (const x of [-20, 16, 26]) { g.fillStyle = `rgb(${P.track})`; g.strokeStyle = `rgba(${P.trackEdge},.9)`; g.lineWidth = .8; g.beginPath(); g.rect(x, -24 - Math.abs(x) * .3 * Math.sin(t * 3), 4, 3); g.fill(); g.stroke(); }
    },
    /* 钓竿：钓起一条鱼 */
    rod(g, P, t) {
      ground(g, P, 40); const u = Math.sin(t * 1.2) * 4, tip = [44, -124 + u]; for (const [w, c] of [[5.4, P.ink], [3.4, P.ochre]]) { g.beginPath(); g.moveTo(-54, -10); g.quadraticCurveTo(0, -84, tip[0], tip[1]); g.strokeStyle = c; g.lineWidth = w; g.stroke(); } for (const v of [.15, .3, .45, .62]) { const x = (1 - v) * (1 - v) * -54 + v * v * tip[0], y = (1 - v) * (1 - v) * -10 + 2 * v * (1 - v) * -84 + v * v * tip[1]; g.beginPath(); g.arc(x, y, 2.6, 0, TAU); g.fillStyle = P.leather; g.fill(); }
      const f = [46 + Math.sin(t * 2.2) * 5, -54 + u]; pen(g, P).ln([tip, f], 1, P.ink); drawFish(g, P, f[0], f[1] + 18, 2.2, Math.PI / 2 + Math.sin(t * 9) * .18);
    },
    /* 鱼笼：荆条编的，口小肚大 */
    creel(g, P, t) {
      ground(g, P, 46); for (let i = 0; i < 3; i++) drawFish(g, P, (i - 1) * 13, -84 - Math.abs(Math.sin(t * 5 + i * 2)) * (i === 1 ? 7 : 3), 1.7, Math.PI * 1.5 + (i - 1) * .28 + Math.sin(t * 7 + i) * .1);
      const w = y => 24 + 20 * Math.sin((y + 78) / 78 * 2.5); shape(g, P, () => { g.moveTo(-w(-78), -78); for (let y = -78; y <= 0; y += 6) g.lineTo(-w(y), y); for (let y = 0; y >= -78; y -= 6) g.lineTo(w(y), y); }, P.ochre, 1.6);
      g.strokeStyle = P.ink; g.lineWidth = .8; for (let j = 0; j < 9; j++) { const y = -70 + j * 8.4; g.beginPath(); for (let i = 0; i <= 16; i++) { const x = mix(-w(y), w(y), i / 16); g.lineTo(x, y + (i + j & 1 ? 1.7 : -1.7) + 3 * Math.sin(i / 16 * Math.PI)); } g.stroke(); } for (const u of [-.66, -.33, 0, .33, .66]) { g.beginPath(); for (let y = -78; y <= 0; y += 6) g.lineTo(u * w(y), y); g.stroke(); }
      g.beginPath(); g.ellipse(0, -78, w(-78) + 2, 5, 0, 0, Math.PI); g.strokeStyle = P.ink; g.lineWidth = 5; g.stroke(); g.strokeStyle = P.leather; g.lineWidth = 3; g.stroke();
    },
    /* 吊锅：三根木头支着，底下生火 */
    pot(g, P, t) { fire(g, P, { x: 0, y: -4, k: 1.9, lv: 1, wood: true, pot: 1, fish: 0, glow: .5, smoke: false }, t); },
    /* 行头：皮球 */
    ball(g, P, t) { const b = Math.abs(Math.sin(t * 2.6)), y = -28 - b * 52; g.fillStyle = `rgba(${P.shadow},${.2 - b * .1})`; g.beginPath(); g.ellipse(0, 1, 30 - b * 9, 5 - b, 0, 0, TAU); g.fill(); g.save(); g.translate(0, y); g.scale(1 + (.1 - b * .1), 1 - (.1 - b * .1)); g.rotate(t * 1.6); g.beginPath(); g.arc(0, 0, 27, 0, TAU); g.fillStyle = P.leather; g.fill(); g.strokeStyle = P.ink; g.lineWidth = 1.8; g.stroke(); g.strokeStyle = P.gold; g.lineWidth = 2; for (let i = 0; i < 3; i++) { g.save(); g.rotate(i * Math.PI / 3); g.beginPath(); g.ellipse(0, 0, 10, 27, 0, 0, TAU); g.stroke(); g.restore(); } g.beginPath(); g.arc(0, 0, 6, 0, TAU); g.fillStyle = P.red; g.fill(); g.strokeStyle = P.ink; g.lineWidth = 1.3; g.stroke(); g.restore(); },
    /* 暖帽：黑绒檐上翻，红缨覆顶 */
    hat(g, P, t) {
      ground(g, P, 50); g.save(); g.translate(0, -6); g.rotate(Math.sin(t * 1.3) * .03); shape(g, P, () => { g.moveTo(-36, -32); g.quadraticCurveTo(-32, -78, 0, -82); g.quadraticCurveTo(32, -78, 36, -32); }, P.robe, 1.6);
      for (let i = -9; i <= 9; i++) { const x = i * 3.9, sw = Math.sin(t * 2 + i) * 1.4; g.beginPath(); g.moveTo(0, -82); g.quadraticCurveTo(x * .8, -80, x + sw, -46 + Math.abs(i) * .7); g.strokeStyle = i & 1 ? '#8f2a1c' : P.red; g.lineWidth = 4.6; g.stroke(); }
      shape(g, P, () => { g.moveTo(-40, -6); g.quadraticCurveTo(0, 5, 40, -6); g.lineTo(52, -44); g.quadraticCurveTo(0, -24, -52, -44); }, P.black, 1.6); g.strokeStyle = P.steel; g.lineWidth = .7; g.globalAlpha *= .7; for (let i = -10; i <= 10; i++) { g.beginPath(); g.moveTo(i * 4, -6 - Math.abs(i) * .3); g.lineTo(i * 4.7, -14 - Math.abs(i) * 1.3); g.stroke(); } g.globalAlpha /= .7;
      g.beginPath(); g.ellipse(0, -84, 7, 3.4, 0, 0, TAU); g.fillStyle = P.gold; g.fill(); g.strokeStyle = P.ink; g.lineWidth = 1.3; g.stroke(); g.beginPath(); g.arc(0, -92, 6.4, 0, TAU); g.fillStyle = P.blue; g.fill(); g.stroke(); g.restore();
    }
  };

  SIYI.bingxi = { figure, palette, BANNERS, pose, skate, stand, gate, silkBall, hole, stool, basket, fire, goal, sled, drawFish, THINGS, TAU, clamp, mix, smooth, rng };
})();
