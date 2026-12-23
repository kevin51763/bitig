/* 冬天的装饰：总开关。开不开、哪天到哪天、首页轮流写哪些词，都在 config/site.js 的 winter 里改。
   这几天以内才下载同一文件夹里的其他文件：
     figure.js  人物和器物的画法          ice.js     人物的动作，结冰，输入框上的薄冰
     scenes.js  首页的冰面、滑道    fun.js     首页的趣味栏目“冰嬉”
     peek.js    页头网站名旁边偷看的小人
   样式在 css/winter.css。这个文件要排在 js/pages/home.js 之前。 */
(function () {
  const W = SIYI.config.site.winter || {}, FILES = ['figure', 'ice', 'scenes', 'fun'].concat(W.peek ? 'peek' : []);
  const day = d => /^\d\d-\d\d$/.test(d || '');
  if (W.on && !(day(W.from) && day(W.to))) SIYI.problem("config/site.js 里 winter 的 from、to 要写成 '12-22' 这样的“月-日”");
  /* 今天在不在 from 和 to 之间。可以跨年，如 12-22 到 02-04 */
  function season() {
    if (!W.on || !day(W.from) || !day(W.to)) return false;
    const n = new Date(), t = String(n.getMonth() + 1).padStart(2, '0') + '-' + String(n.getDate()).padStart(2, '0');
    return W.from <= W.to ? t >= W.from && t <= W.to : t >= W.from || t <= W.to;
  }
  const on = season();
  /* 首页右边轮流写出的词：这几天换成冬天的词（js/pages/home.js 用） */
  SIYI.winter = { on, words: id => on && W.words && W.words[id] && W.words[id].length ? W.words[id] : null };
  if (!on) return;

  const ver = (document.currentScript && /\?v=\d+/.exec(document.currentScript.src) || [''])[0], $ = SIYI.$;
  document.documentElement.classList.add('winter');
  const load = FILES.map(f => new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'js/winter/' + f + '.js' + ver; s.async = false; s.onload = ok; s.onerror = no; document.head.append(s); }));

  let home = null, fun = null; const dicts = new Map(), shown = id => $(id) && !$(id).hidden;
  /* 换到哪个栏目，就布置哪里 */
  function dress() {
    const X = SIYI.bingxi;
    if (shown('v-home')) { home = home || X.home(); home.freeze(); if (!fun) { $('home-fun').hidden = false; fun = X.fun($('home-fun')); } }
    // 词典页只有输入框结冰。查词的字不一定是打进去的（点例词、点历史），所以结果一换就再看一眼
    if (shown('v-dict')) document.querySelectorAll('#v-dict .dx-panel').forEach(p => { const q = p.querySelector('.dx-q'), list = p.querySelector('.dx-list'); if (!q || !list || !p.offsetParent || dicts.has(p)) return; const f = X.rime(q, 2); dicts.set(p, f); new MutationObserver(f.sync).observe(list, { childList: true }); });
  }
  Promise.all(load).then(() => {
    if (W.peek) { const peek = SIYI.bingxi.peek(); window.addEventListener('siyi-route', () => requestAnimationFrame(peek.arrive)); requestAnimationFrame(peek.arrive); }
    const later = () => { requestAnimationFrame(dress); setTimeout(dress, 700); };   // 词典要等词库读完才排好版，过一会儿再看一次
    window.addEventListener('siyi-route', later); later(); if (document.fonts) document.fonts.ready.then(dress);
  }).catch(() => {});   // 没下载下来就不装饰，不影响正常使用
})();
