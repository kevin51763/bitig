/* 最后载入：生成页头导航和页脚，按网址切换栏目。
   栏目的名字：
     home 首页   texts 文章   text-简写 单篇文章   materials 资料   sayings 全部名句   contact 问题反馈
     dict 词典（上次看的那部）   dict-词典名 某一部词典，词典名见 js/dict/dictionaries.js
     tool-语言简写 该语言的编辑器
   网址有两种写法：没有服务器的地方是 # 加名字（#dict-manhan）；bitig.ink 上不带 #（/dict/manhan）。
   名字和两种网址怎样对应见 js/routes.js，用哪一种由 SIYI.clean 决定（js/siyi.js）。
   访问计数在 js/counter.js，不在这里。 */
(function () {
  const $ = SIYI.$, esc = SIYI.esc;
  const site = SIYI.config.site;
  const tools = SIYI.languages.filter(l => l.editor);
  const shown = tools.filter(l => !l.hidden && !l.wip);   // 开发中的（wip）只在首页最底下列出

  /* 页头与页脚 */
  document.title = site.title;
  $('brand-name').textContent = site.title;
  $('brand-seal').textContent = site.seal || '';
  $('brand-seal').parentNode.hidden = !site.seal;
  const links = list => list.map(([h, t]) => `<a href="${esc(SIYI.href(h))}" data-nav="${esc(h)}">${esc(t)}</a>`).join('');
  $('nav').innerHTML = links(shown.map(l => ['tool-' + l.id, l.short || l.name]));
  // 资料库不放在页头：入口在留言管理页（admin.html）里，只告诉内部的人。网址照旧是 /materials（#materials）
  $('nav-right').innerHTML = links([['dict', '词典'], ['texts', '文章']]);
  $('foot-name').textContent = site.title;
  // 管理页的暗门：两秒内连点页脚的网站名 5 下，转到 admin.html（查看留言，要密码）。页面上没有任何提示
  let taps = 0, tapTimer = 0;
  $('foot-name').addEventListener('click', () => {
    clearTimeout(tapTimer);
    if (++taps >= 5) { taps = 0; location.href = new URL('admin.html', document.baseURI).href; return; }
    tapTimer = setTimeout(() => { taps = 0; }, 2000);
  });
  // 页脚的联系方式：问题反馈（要有服务器，见 js/pages/contact.js）和邮箱，config/site.js 里各有开关
  $('foot-meta').innerHTML = [
    site.contact !== false && SIYI.clean ? `<a href="${esc(SIYI.href('contact'))}">问题反馈</a>` : '',
    site.email ? `联系邮箱：<a href="mailto:${esc(site.email)}">${esc(site.email)}</a>` : '',
  ].filter(Boolean).join(' · ');

  /* 页头只占一行。放不下时可以左右滑动：右边缘淡出作提示，当前栏目自动滑到看得见的地方 */
  const head = document.querySelector('.site-head'), bar = head.querySelector('.in');
  function edge() {
    head.classList.toggle('scrolls', bar.scrollWidth > bar.clientWidth + 1);
    head.classList.toggle('at-end', bar.scrollLeft + bar.clientWidth >= bar.scrollWidth - 2);
  }
  function revealNav() {
    const a = bar.querySelector('a[aria-current="page"][data-nav]');
    if (a && bar.scrollWidth > bar.clientWidth) {
      const r = a.getBoundingClientRect(), b = bar.getBoundingClientRect(), brand = $('brand').getBoundingClientRect();
      const left = r.left - brand.right - 8, right = r.right - b.right + 32;
      if (left < 0) bar.scrollLeft += left; else if (right > 0) bar.scrollLeft += right;
    } else if (!a) bar.scrollLeft = 0;
    edge();
  }
  bar.addEventListener('scroll', edge, { passive: true });
  window.addEventListener('resize', edge);

  /* 名字 h 对应哪个栏目。返回：
       view  显示 index.html 里的哪一块（<main id="v-…">）
       nav   页头导航里哪一项标成当前栏目（不写就都不标）
       open  显示之前要做的事
     加新栏目：在 index.html 里加一块 <main class="view" id="v-xxx" hidden>，把 id 写进 VIEWS，再在这里加一行。
     新栏目的名字还要写进 js/routes.js，不带 # 的网址才认得它。
     这些名字公开后就是别人收藏的链接，不要改。 */
  const VIEWS = ['v-home', 'v-texts', 'v-mats', 'v-tri', 'v-mm', 'v-text', 'v-says', 'v-dict', 'v-contact'];
  function resolve(h) {
    const P = SIYI.pages;
    const tool = h.startsWith('tool-') ? SIYI.lang(h.slice(5)) : null;
    if (tool && tool.editor === 'three-pane') return { view: 'v-tri', nav: h, open() {
      $('tri-h1').textContent = tool.name + '对照转写';
      SIYI.dictLine($('tri-dicts'), tool.id);
      SIYI.wipLine($('tri-wip'), tool.id);
      SIYI.threePane.show(tool.id);
    } };
    if (tool && tool.editor === 'two-pane' && SIYI.converters[tool.id]) return { view: 'v-mm', nav: h, open: () => SIYI.twoPane.show(tool.id) };
    if (h === 'texts') return { view: 'v-texts', nav: 'texts', open: P.texts.renderList };
    if (h.startsWith('text-')) return { view: 'v-text', nav: 'texts', open: () => P.texts.renderReader(h.slice(5)) };
    if (h === 'materials') return { view: 'v-mats', nav: 'materials', open: P.materials.renderList };
    if (h === 'sayings') return { view: 'v-says', open: P.sayings.renderPage };
    if (h === 'contact') return { view: 'v-contact', open: () => P.contact.render() };
    if (h === 'dict' || h.startsWith('dict-')) {
      // dict-词典名，或 dict-词典名/词头（词典里的一个词条）
      const k = h.indexOf('/'), id = (k < 0 ? h : h.slice(0, k)).slice(5), key = k < 0 ? '' : h.slice(k + 1);
      return { view: 'v-dict', nav: 'dict', open: () => P.dict.show(id, key) };
    }
    return { view: 'v-home', nav: 'home', open: P.home.render };   // 认不出的网址都回首页
  }

  /* 一个网页只该有一个 h1（最大的标题），搜索引擎按这个检查。
     各栏目都在同一个网页里，各有自己的标题，所以每次换栏目时整理一遍：
     正在显示的栏目，标题用 h1；没显示的栏目，标题换成 div（带 data-h1 记号，下次显示时再换回来）。
     新栏目的标题照常写 <h1>，或写成 <div data-h1>，这里都认。 */
  function oneH1(view) {
    VIEWS.forEach(id => $(id).querySelectorAll('h1, [data-h1]').forEach(el => {
      const want = id === view ? 'H1' : 'DIV';
      if (el.tagName === want) return;
      const n = document.createElement(want);
      for (const a of Array.from(el.attributes)) n.setAttribute(a.name, a.value);
      n.setAttribute('data-h1', '');
      while (el.firstChild) n.appendChild(el.firstChild);
      el.replaceWith(n);
    }));
  }

  function route() {
    window.dispatchEvent(new Event('siyi-route'));   // 告诉各栏目：要换栏目了（词典、编辑器在听）
    const { view, nav, open } = resolve(SIYI.route());
    // 首页的标题：网站名 — 一句说明（config/site.js 的 tagline）
    document.title = view === 'v-home' && site.tagline ? site.title + ' — ' + site.tagline : site.title;
    VIEWS.forEach(id => { $(id).hidden = id !== view; });
    document.body.classList.toggle('in-dict', view === 'v-dict');   // 词典占满窗口，版式不同（css/dict.css）
    document.querySelectorAll('[data-nav]').forEach(a => {
      if (a.dataset.nav === nav) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    revealNav();
    window.scrollTo(0, 0);   // 先回顶部再显示栏目；单篇文章会在 open 里再滚到上次读到的地方（js/pages/texts.js）
    open();
    oneH1(view);
    // 页头的“文章”：在别的栏目时，指向上次在文章栏目看的地方（某篇文章，或目录）；正在文章栏目里时，指向目录
    const textsLink = document.querySelector('a[data-nav="texts"]');
    if (textsLink) textsLink.setAttribute('href', SIYI.href(view === 'v-text' || view === 'v-texts' ? 'texts' : SIYI.pages.texts.lastPlace()));
    // 浏览器标签上的标题：栏目名 · 网站名。首页的在上面写好了；单篇文章的标题由 js/pages/texts.js 自己写
    if (view !== 'v-home' && view !== 'v-text') {
      const t = $(view).querySelector('h1');
      if (t && t.textContent) document.title = t.textContent + ' · ' + site.title;
    }
  }
  // 后退、前进时不让浏览器自己恢复滚动位置：各栏目的滚动位置由上面的 route 决定
  try { history.scrollRestoration = 'manual'; } catch (e) {}

  /* 检查语言配置：两栏编辑器要有对应的转换规则 */
  tools.forEach(l => {
    if (l.editor === 'two-pane' && !SIYI.converters[l.id]) SIYI.problem(`config/languages.js 里「${l.name}」设了 editor: 'two-pane'，但 js/converters/ 里没有简写为 ${l.id} 的转换规则（或 index.html 没有载入它）`);
    if (l.slug && (!/^[a-z0-9-]+$/.test(l.slug) || SIYI.languages.some(o => o !== l && (o.slug === l.slug || o.id === l.slug)))) SIYI.problem(`config/languages.js 里「${l.name}」的 slug: '${l.slug}' 不能用：只能用小写英文字母、数字和连字符，也不能和别的语言的 slug 或简写相同`);
    if (l.editor === 'three-pane' && !(SIYI.turkic && SIYI.turkic.MODES[l.id])) SIYI.problem(`config/languages.js 里「${l.name}」设了 editor: 'three-pane'，但三栏编辑器只支持回鹘文（ug）和如尼文（rn）`);
  });

  /* 转到某个栏目，name 是栏目的名字，如 SIYI.go('dict-manhan') */
  SIYI.go = name => {
    if (!SIYI.clean) { location.hash = SIYI.routes.toHash(name); return; }
    const p = SIYI.routes.toPath(name, SIYI.languages);
    if (!p || name === SIYI.route()) return;
    history.pushState(null, '', p);
    route();
  };
  /* 只把地址栏换成某个栏目的网址，页面不动，默认也不留浏览记录。
     词典用它：按词条的网址打开后，读者改查别的词，地址栏就换回词典本身的网址 */
  SIYI.replace = (name, keep) => {
    const u = SIYI.clean ? SIYI.routes.toPath(name, SIYI.languages) : SIYI.routes.toHash(name);
    if (u) history[keep ? 'pushState' : 'replaceState'](null, '', u);   // keep 为 true 时留一条浏览记录，按“后退”能回到词卡
  };

  if (SIYI.clean) {
    /* 不带 # 的网址（bitig.ink） */
    // 页面骨架和配置里按老写法写的链接（href="#texts"），换成不带 # 的
    document.querySelectorAll('a[href^="#"]').forEach(a => a.setAttribute('href', SIYI.href(SIYI.routes.fromHash(a.getAttribute('href')))));
    // 以前公开的带 # 的旧链接（bitig.ink/#dict-manhan）照样能用：换成新网址，不留在浏览记录里
    const adoptHash = () => {
      const p = location.hash.length > 1 && SIYI.routes.toPath(SIYI.routes.fromHash(location.hash), SIYI.languages);
      if (p) history.replaceState(null, '', p);
      return !!p;
    };
    adoptHash();
    window.addEventListener('hashchange', () => { if (adoptHash()) route(); });
    window.addEventListener('popstate', route);   // 浏览器的后退、前进
    // 点站内链接：只换栏目，不重新载入整页。按着 Ctrl 等键点（在新标签页打开）的不管
    document.addEventListener('click', e => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target.closest && e.target.closest('a[href]');
      if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
      const name = SIYI.routeOfLink(a);
      if (name === null) return;
      e.preventDefault();
      SIYI.go(name);
    });
  } else {
    /* 带 # 的网址（没有服务器的地方） */
    window.addEventListener('hashchange', route);
  }
  route();
  if (document.fonts) document.fonts.ready.then(revealNav);   // 字体载入后导航宽度会变
})();
