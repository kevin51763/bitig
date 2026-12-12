/* 文章：按语言分类的目录，以及单篇的阅读页。目录在 content/texts.js，正文是 content/texts/ 里的 HTML 文件。 */
(function () {
  const $ = SIYI.$, esc = SIYI.esc;

  /* 只在本标签页里记住的事（sessionStorage）：刷新后还在，关掉标签页就忘了。
     记两件：texts-last 是上次在文章栏目看的地方（目录 texts，或某篇 text-简写），页头的“文章”指向它（js/router.js）；
     texts-pos 是每篇文章读到了哪里，回到这篇时滚回原处。 */
  const session = {
    get(k) { try { return JSON.parse(sessionStorage.getItem(k)); } catch (e) { return null; } },
    set(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };
  function lastPlace() {
    const v = session.get('texts-last');
    return typeof v === 'string' && v.indexOf('text-') === 0 && SIYI.texts.some(t => 'text-' + t.id === v) ? v : 'texts';
  }

  let shown = null;   // 正在显示或刚离开的那篇：{ id, frame }。回到同一篇时不重新载入，直接用这个框

  /* 离开文章时（换栏目、刷新、关页）记下读到哪里：整页滚到哪里（page），文章框里滚到哪里（inner）。
     'siyi-route' 在换栏目之前发出（js/router.js），这时文章还显示着，读得到位置 */
  function savePos() {
    if (!shown || $('v-text').hidden) return;
    let inner = 0;
    try { inner = shown.frame.contentWindow.scrollY || 0; } catch (e) {}
    const all = session.get('texts-pos') || {};
    all[shown.id] = { page: Math.round(window.scrollY), inner: Math.round(inner) };
    session.set('texts-pos', all);
  }
  window.addEventListener('siyi-route', savePos);
  window.addEventListener('pagehide', savePos);

  /* 滚回记下的位置。新载入的框高度要过一会儿才定（字体、图片陆续载入），所以隔几次再滚一遍；
     读者自己动了（滚轮、触摸、按键、点击），就不再替他滚 */
  function restorePos(f, pos, reused) {
    if (!pos) return;
    let win = null;
    try { win = f.contentWindow; } catch (e) {}
    const to = (w, y) => { try { w.scrollTo({ top: y, behavior: 'instant' }); } catch (e) { w.scrollTo(0, y); } };
    let stop = false;
    const quit = () => { stop = true; };
    [window, win].forEach(w => w && ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach(type =>
      w.addEventListener(type, quit, { once: true, passive: true })));
    const apply = () => {
      if (stop || !f.isConnected) return;
      if (win && pos.inner) to(win, pos.inner);
      to(window, pos.page || 0);
    };
    apply();
    if (!reused) [300, 900, 2600].forEach(t => setTimeout(apply, t));
  }

  function listHtml(items) {
    return `<ul class="tlist">${items.map(d => `<li><a href="${esc(SIYI.href('text-' + d.id))}"><span class="t">${esc(d.title || '未命名')}</span><span class="s">${esc(d.subtitle || '')}</span>
      ${SIYI.chips(d)}</a></li>`).join('')}</ul>`;
  }

  function renderList() {
    session.set('texts-last', 'texts');
    const all = SIYI.texts;
    $('texts-count').textContent = all.length ? `共 ${all.length} 篇` : '';
    $('texts-groups').innerHTML = all.length
      ? SIYI.groupByLang(all, '未分类').map(g => `<div class="group"><h3>${esc(g.name)} <span class="n">${g.items.length} 篇</span></h3>${listHtml(g.items)}</div>`).join('')
      : '<div class="empty-box">还没有文章。文章的登记方法见 content/texts.js 开头的说明。</div>';
  }

  /* 正文放在框里显示；网站和文章同在一个网址下时，框的高度随正文自动调整。
     文章 <head> 里写了 <meta name="bitig-frame" content="scroll"> 的，框只有一屏高，文章在框里自己滚动，
     自带目录的长文用这种：目录靠 CSS 的 sticky 停在屏幕上，框撑满全文时 sticky 不起作用。
     去了别的栏目时框还留着，只是看不见；这时量不出高度，不调整。回来时用 f.refit 重新量一次。 */
  function fitFrame(f) {
    let doc;
    try { doc = f.contentDocument; } catch (e) { return; }
    if (!doc || !doc.documentElement) return;
    if (doc.querySelector('meta[name="bitig-frame"][content="scroll"]')) { fitScreen(f); return; }
    const set = () => {
      if (!f.getClientRects().length) return;
      f.style.height = Math.min(Math.max(doc.documentElement.scrollHeight + 4, 300), 60000) + 'px';
    };
    f.refit = set;
    set();
    try { new ResizeObserver(set).observe(doc.documentElement); } catch (e) {}
    setTimeout(set, 800); setTimeout(set, 2500);
  }

  /* 框的下沿对齐屏幕底边：刚打开时整个框都在屏幕里，文章在框里滚动。离开这篇文章后不再调整 */
  function fitScreen(f) {
    const set = () => {
      if (!f.isConnected) { window.removeEventListener('resize', set); return; }
      if (!f.getClientRects().length) return;
      const top = f.getBoundingClientRect().top + window.scrollY;
      f.style.height = Math.max(window.innerHeight - top - 12, 360) + 'px';
    };
    f.refit = set;
    set();
    window.addEventListener('resize', set);
  }

  /* 显示一篇文章。js/router.js 先把页面滚回顶部再调用这里，这里再滚到上次读到的地方 */
  function renderReader(id) {
    const v = $('v-text');
    const d = SIYI.texts.find(t => t.id === id);
    if (!d) { shown = null; v.innerHTML = `<a class="btn backbtn" href="${esc(SIYI.href('texts'))}">← 全部文章</a><div class="empty-box">找不到这篇文章。</div>`; return; }
    session.set('texts-last', 'text-' + id);
    document.title = d.title + ' · ' + SIYI.config.site.title;
    const pos = (session.get('texts-pos') || {})[id];
    // 回到刚才那篇：框还在，不重新载入，量一下高度就滚回原处
    if (shown && shown.id === id && shown.frame.isConnected) {
      if (shown.frame.refit) shown.frame.refit();
      restorePos(shown.frame, pos, true);
      return;
    }
    // 标题、副标题已写在文章 HTML 里，这里不再显示；只留一个看不见的 h1，给搜索引擎和读屏软件用
    v.innerHTML = `<a class="btn backbtn" href="${esc(SIYI.href('texts'))}">← 全部文章</a>
      <h1 class="sr-only">${esc(d.title || '文章')}</h1>
      <div id="reader-frame"></div>`;
    const f = document.createElement('iframe');
    f.className = 'tframe';
    f.title = d.title || '文章';
    f.addEventListener('load', () => fitFrame(f));
    f.addEventListener('load', () => restorePos(f, pos, false), { once: true });
    f.src = d.file;
    $('reader-frame').appendChild(f);
    shown = { id, frame: f };
  }

  SIYI.checkList(SIYI.texts, 'content/texts.js', ['id', 'title', 'file']);
  SIYI.pages.texts = { listHtml, renderList, renderReader, lastPlace };
})();
