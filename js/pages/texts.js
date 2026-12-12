/* 文章：按语言分类的目录，以及单篇的阅读页。目录在 content/texts.js，正文是 content/texts/ 里的 HTML 文件。 */
(function () {
  const $ = SIYI.$, esc = SIYI.esc;

  function listHtml(items) {
    return `<ul class="tlist">${items.map(d => `<li><a href="${esc(SIYI.href('text-' + d.id))}"><span class="t">${esc(d.title || '未命名')}</span><span class="s">${esc(d.subtitle || '')}</span>
      ${SIYI.chips(d)}</a></li>`).join('')}</ul>`;
  }

  function renderList() {
    const all = SIYI.texts;
    $('texts-count').textContent = all.length ? `共 ${all.length} 篇` : '';
    $('texts-groups').innerHTML = all.length
      ? SIYI.groupByLang(all, '未分类').map(g => `<div class="group"><h3>${esc(g.name)} <span class="n">${g.items.length} 篇</span></h3>${listHtml(g.items)}</div>`).join('')
      : '<div class="empty-box">还没有文章。文章的登记方法见 content/texts.js 开头的说明。</div>';
  }

  /* 正文放在框里显示；网站和文章同在一个网址下时，框的高度随正文自动调整。
     文章 <head> 里写了 <meta name="bitig-frame" content="scroll"> 的，框只有一屏高，文章在框里自己滚动，
     自带目录的长文用这种：目录靠 CSS 的 sticky 停在屏幕上，框撑满全文时 sticky 不起作用。 */
  function fitFrame(f) {
    let doc;
    try { doc = f.contentDocument; } catch (e) { return; }
    if (!doc || !doc.documentElement) return;
    if (doc.querySelector('meta[name="bitig-frame"][content="scroll"]')) { fitScreen(f); return; }
    const set = () => { f.style.height = Math.min(Math.max(doc.documentElement.scrollHeight + 4, 300), 60000) + 'px'; };
    set();
    try { new ResizeObserver(set).observe(doc.documentElement); } catch (e) {}
    setTimeout(set, 800); setTimeout(set, 2500);
  }

  /* 框的下沿对齐屏幕底边：刚打开时整个框都在屏幕里，文章在框里滚动。离开这篇文章后不再调整 */
  function fitScreen(f) {
    const set = () => {
      if (!f.isConnected) { window.removeEventListener('resize', set); return; }
      const top = f.getBoundingClientRect().top + window.scrollY;
      f.style.height = Math.max(window.innerHeight - top - 12, 360) + 'px';
    };
    set();
    window.addEventListener('resize', set);
  }

  function renderReader(id) {
    const v = $('v-text');
    const d = SIYI.texts.find(t => t.id === id);
    if (!d) { v.innerHTML = `<a class="backlink" href="${esc(SIYI.href('texts'))}">← 全部文章</a><div class="empty-box">找不到这篇文章。</div>`; return; }
    document.title = d.title + ' · ' + SIYI.config.site.title;
    // 标题、副标题已写在文章 HTML 里，这里不再显示；只留一个看不见的 h1，给搜索引擎和读屏软件用
    v.innerHTML = `<a class="backlink" href="${esc(SIYI.href('texts'))}">← 全部文章</a>
      <h1 class="sr-only">${esc(d.title || '文章')}</h1>
      <div id="reader-frame"></div>`;
    const f = document.createElement('iframe');
    f.className = 'tframe';
    f.title = d.title || '文章';
    f.addEventListener('load', () => fitFrame(f));
    f.src = d.file;
    $('reader-frame').appendChild(f);
  }

  SIYI.checkList(SIYI.texts, 'content/texts.js', ['id', 'title', 'file']);
  SIYI.pages.texts = { listHtml, renderList, renderReader };
})();
