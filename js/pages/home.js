/* 首页：标题和“试一试”、名句条、查词、各语言的编辑器入口、新近文章，最底下一行是开发中的编辑器。文字来自 config/ 和 content/。 */
(function () {
  const $ = SIYI.$, esc = SIYI.esc;
  let built = false;
  const BOOK = '<svg viewBox="0 0 16 16" width="30" height="30" aria-hidden="true"><path d="M2.5 3.2c1.9-.6 3.8-.4 5.5.8 1.7-1.2 3.6-1.4 5.5-.8v9.3c-1.9-.6-3.8-.4-5.5.8-1.7-1.2-3.6-1.4-5.5-.8zM8 4v9.3" fill="none" stroke="currentColor" stroke-width="1" stroke-linejoin="round"/></svg>';

  /* “试一试”：选一种文字，输入转写，右边随即写出原文；按回车或点“查词典”，到那种文字的词典里查这个词。
     新来的人不用读说明，试一下就知道这个网站是做什么的。
     每种文字一行：语言简写 → [查词用哪部词典, 那部词典的输入方式, 输入框里提示的例词, 空着时右边轮流写出的词]。
     轮流写出的词用转写来写，网站自己转成原文；词组中间可以有空格，如 'möngke tngri'。
     只列出 config/languages.js 里有、且有转换规则（js/converters/）的文字 */
  const TRY = {
    mnc: ['manhan', 'mnc', 'abka', ['baturu', 'mergen', 'janggin', 'niyalma', 'enduringge']],
    mn: ['menghan', 'mn', 'bičig', ['mongγol', 'baγatur', 'činggis', 'sečen', 'möngke tngri']],
    bo: ['tibetan', 'bo', 'bkra shis', ['bkra shis bde legs', 'thugs rje che', 'snying rje', 'dkon mchog', 'bod yig']]
  };
  function buildTry() {
    const langs = SIYI.languages.filter(l => TRY[l.id] && SIYI.converters[l.id] && !l.hidden && !l.wip);
    $('home-try').hidden = $('home-try-script').hidden = !langs.length;
    if (!langs.length) return;
    let cur = langs.find(l => l.id === SIYI.store.get('home-try-lang')) || langs[0];
    const qEl = $('home-try-q'), out = $('home-try-script');
    out.innerHTML = '<span class="hero-word"><span class="hero-text"></span></span>';
    const word = out.querySelector('.hero-word'), text = out.querySelector('.hero-text');
    const script = t => { try { return SIYI.converters[cur.id].toScript(t); } catch (e) { return ''; } };

    /* 输入框空着时，右边像打字一样一笔一笔写出 TRY 里的词，词尾跟着一条光标，写完光标一闪一闪，
       停一会儿再擦掉，换下一个。
       读者一输入就停下，改写他输入的内容；清空后接着写。系统设置了“减少动态效果”的，只换词，不做动画 */
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const again = (el, c) => { el.classList.remove(c); void el.offsetWidth; el.classList.add(c); };   // 重新播一次动画
    // 一个词拆成一笔一笔：藏文按字丛（上下叠在一起的算一个），满文、蒙古文按字母
    const seg = window.Intl && Intl.Segmenter ? new Intl.Segmenter('bo', { granularity: 'grapheme' }) : null;
    const pieces = s => cur.id === 'bo' && seg ? Array.from(seg.segment(s), x => x.segment) : Array.from(s);
    let run = 0, playing = false, shown = TRY[cur.id][2];   // shown：正在写的词，空着按回车就查它
    async function play() {
      const me = ++run; playing = true;
      for (let i = 0; me === run; i++) {
        if (!out.offsetParent) { await sleep(1000); i--; continue; }   // 不在首页时等着
        const words = (SIYI.winter && SIYI.winter.words(cur.id)) || TRY[cur.id][3] || [TRY[cur.id][2]];   // 冬天换成冬天的词，见 config/site.js 的 winter
        shown = words[i % words.length];
        const p = pieces(script(shown));
        // 词太长、右边这一块放不下时，把字缩小一些（竖写量高度，横写量宽度）
        text.textContent = p.join(''); word.style.fontSize = '';
        const v = out.classList.contains('v'), room = (v ? out.clientHeight : out.clientWidth) * .85, len = v ? word.offsetHeight : word.offsetWidth;
        if (len > room) word.style.fontSize = (room / len).toFixed(3) + 'em';
        text.textContent = '';
        if (calm.matches) { text.textContent = p.join(''); await sleep(3500); continue; }
        word.classList.remove('blink');
        for (let n = 1; n <= p.length; n++) {
          if (me !== run) return;
          text.textContent = p.slice(0, n).join('');
          again(word, 'pop');
          await sleep(170);
        }
        if (me !== run) return;
        word.classList.add('blink');   // 写完，光标开始闪
        await sleep(2600);
        if (me !== run) return;
        word.classList.remove('blink');
        for (let n = p.length - 1; n >= 0 && me === run; n--) { text.textContent = p.slice(0, n).join(''); await sleep(50); }
        await sleep(380);
      }
    }
    function stop() { run++; playing = false; word.classList.remove('blink'); }

    function draw() {
      const q = qEl.value.trim();
      const cjk = /[㐀-鿿]/.test(q);   // 输入的是汉字：不转写，按回车在释义里反查
      const typing = q && !cjk;
      out.className = 'hero-script' + SIYI.vertClass(cur, 'v') + (typing ? '' : ' eg');   // 空着时写的是例词，颜色淡一些
      out.style.fontFamily = cur.font || '';
      out.dir = cur.dir || 'ltr'; out.lang = cur.id;
      out.setAttribute('aria-live', typing ? 'polite' : 'off');   // 例词一笔一笔地变，不念给读屏软件
      if (typing) { stop(); word.style.fontSize = ''; text.textContent = script(q); }
      else if (!playing) { text.textContent = ''; play(); }
    }

    /* 右边写出的词，中线对齐左边输入框的中线：量输入框中线离左边这一栏顶上多远。字体载入、窗口变宽变窄后位置会变，所以随时重新量 */
    const hero = $('home-hero'), main = hero.querySelector('.hero-main');
    const align = () => {
      const a = main.getBoundingClientRect(), b = qEl.getBoundingClientRect();
      if (b.height) hero.style.setProperty('--try-mid', (b.top - a.top + b.height / 2) + 'px');
    };
    if (window.ResizeObserver) new ResizeObserver(align).observe(main);
    if (document.fonts) document.fonts.ready.then(align);

    function pick(l) {
      cur = l; SIYI.store.set('home-try-lang', l.id);
      stop();
      $('home-try-langs').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === l.id)));
      qEl.placeholder = `输入${l.name}转写，如 ${TRY[l.id][2]}；也可输入汉字`;
      $('home-try-note').innerHTML = `整段文字的转写在<a href="${esc(SIYI.href('tool-' + l.id))}">${esc(l.name)}对照转写</a>里做。`;
      draw();
    }
    $('home-try-langs').innerHTML = langs.map(l => `<button type="button" class="btn" data-v="${esc(l.id)}">${esc(l.short || l.name)}</button>`).join('');
    $('home-try-langs').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (b) { pick(langs.find(l => l.id === b.dataset.v)); qEl.focus(); }
    });
    qEl.addEventListener('input', draw);
    $('home-try').addEventListener('submit', e => {
      e.preventDefault();
      const q = qEl.value.trim() || shown;   // 空着就查右边正在写的词
      SIYI.pages.dict.open(TRY[cur.id][0], q, TRY[cur.id][1]);
    });
    pick(cur);
  }

  function build() {
    const site = SIYI.config.site, D = SIYI.dictionaries;
    // 标题按小句分成几段，换行只落在“——”“，”“。”这些地方，不把一个小句拆到两行。
    // 开头的网站名（如 bitig.ink，到第一个空格或破折号为止的拉丁字母）换成无衬线字，见 css/layout.css 的 .hero-title .name。
    // 先换成当前界面语言（英文时整句换掉），再分段
    const lead = SIYI.t(site.lead || '');
    $('home-lead').innerHTML = (lead.match(/[^，。；：！？、]*?(?:——|[，。；：！？、]|$)/g) || []).filter(Boolean)
      .map((s, i) => `<span>${i ? esc(s) : esc(s).replace(/^[A-Za-z0-9.\-]+/, m => `<span class="name">${m}</span>`)}</span>`).join('');
    $('home-lead').hidden = !site.lead;
    $('home-origin').textContent = site.origin || '';
    $('home-origin').hidden = !site.origin;
    buildTry();

    const list = D.list || [];
    $('home-dicts').hidden = !list.length && !D.intro;
    $('home-dict-intro').textContent = D.intro || '';
    $('home-dict-intro').hidden = !D.intro;
    // 词典卡片和下面“对照转写”的卡片同一个样子：左边是该词典所收文字的示例字（config/dictionaries.js 的 glyph），
    // 字体、竖排照那种语言的设置；没写 glyph 的用书本图标
    const glyphHtml = d => !(d.glyph && d.glyph.length) ? BOOK : d.glyph.map(([text, id]) => {
      const l = SIYI.lang(id) || {};
      return `<span class="g${SIYI.vertClass(l, 'v')}" style="font-family:${esc(l.font || 'inherit')}" dir="${l.dir || 'ltr'}">${esc(text)}</span>`;
    }).join('');
    $('home-dict-links').innerHTML = list.map(d => {
      const out = SIYI.isExternal(d.url);
      return `<a class="tool-card" href="${esc(SIYI.link(d.url))}"${out ? ' target="_blank" rel="noopener"' : ''}>
        <span class="glyph dglyph${d.glyph && d.glyph.length > 1 ? ' pair' : ''}">${glyphHtml(d)}</span><b>${esc(d.name)}${out ? ' ↗' : ''}</b></a>`;
    }).join('');

    const card = l => {
      const c = l.card || {};
      return `<a class="tool-card" href="${esc(SIYI.href('tool-' + l.id))}">
        <span class="glyph${SIYI.vertClass(l, 'v')}" style="font-family:${esc(l.font || 'inherit')}" dir="${l.dir || 'ltr'}">${esc(c.glyph || '')}</span>
        <b>${esc(l.name)}</b></a>`;
    };
    const tools = SIYI.languages.filter(l => l.editor && !l.hidden);
    const ready = tools.filter(l => !l.wip), wip = tools.filter(l => l.wip);
    $('home-tools-sec').hidden = !ready.length;
    $('home-tools').innerHTML = ready.map(card).join('');
    // 最底下的“开发中”：config/languages.js 里写了 wip 的编辑器，只列一行小字
    $('home-wip-sec').hidden = !wip.length;
    $('home-wip-sec').innerHTML = '开发中，结果可能不准确：' + wip.map(l => `<a href="${esc(SIYI.href('tool-' + l.id))}">${esc(l.name)}</a>`).join('、');

    $('say-next').addEventListener('click', SIYI.pages.sayings.next);
    SIYI.pages.sayings.next();
  }

  function render() {
    if (!built) { built = true; build(); }
    const n = SIYI.config.site.recentTexts || 6;
    const items = SIYI.texts.slice(-n).reverse();
    $('home-texts').innerHTML = items.length
      ? SIYI.pages.texts.listHtml(items) + (SIYI.texts.length > items.length ? `<p class="small"><a href="${esc(SIYI.href('texts'))}">查看全部 ${SIYI.texts.length} 篇 →</a></p>` : '')
      : '<div class="empty-box">还没有文章。</div>';
  }

  SIYI.pages.home = { render };
})();
