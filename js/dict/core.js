/* “词典”栏目的查询程序，各部词典共用。各词典的设置在 js/dict/dictionaries.js。
   一般不需要改动这个文件。

   载入顺序：先读较小的检索文件（*.idx.txt），读完即可查询；释义文件（*.def.txt）随后在后台读入，
   读完后结果自动补上释义。读过的词库留在内存里，切换栏目、切换词典都不必重读。
   特别大的词典（藏文）设 shard：释义分成许多小份，只读当前这一页结果用得到的几份；
   设 reverse 时，“释义反查”改查另备的反查索引（如英文 → 藏文）。

   在 bitig.ink 上，其余几部词典的释义不必整份下载：服务器有接口 /api/dict/…（程序在 server/dict.js），
   浏览器只向它要当前这一页词条的释义，释义反查也交给它做。接口不通或词库版本对不上时
   （GitHub Pages 上的副本、本地预览都没有服务器），自动退回上面的老办法，下载整份释义文件。 */
(function () {
  'use strict';
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var CJK = /[぀-ヿ㐀-鿿豈-﫿]/;
  var PAGE = 50;   // 每页条数
  /* 查询结果按分数排，小的在前：完全相同 0–1 万多，满文动词的原形 1.5 万多，词首相同 2 万多，按辅音查到的 2.5 万多，
     词中包含 3 万、4 万多，拼写相近 5 万以上（数字后几位是词头长短，短的在前） */
  var CONS = 25000, LEM = 15000;
  // 服务器的接口通不通。有一次不通（没有服务器、断网），这次打开网站就不再试，各部词典都走老办法
  var apiDown = !/^https?:$/.test(location.protocol);
  var idle = window.requestIdleCallback || function (f) { return setTimeout(function () { f({ timeRemaining: function () { return 8; } }); }, 1); };

  // 逐字归并；每个字母的归并结果记在表里，免得反复计算
  function foldTable(lang) { return lang._fold || (lang._fold = Object.create(null)); }
  function foldWith(lang, s) {
    var out = '', T = foldTable(lang);
    for (var i = 0; i < s.length; i++) {
      var c = s[i], f = T[c];
      if (f === undefined) f = T[c] = lang.foldChar(c);
      out += f;
    }
    return out.replace(/\s+/g, ' ').trim();
  }
  // 逐字归并，同时记下每个归并后字母在原串中的位置，用于高亮
  function foldMap(lang, s) {
    var f = '', idx = [], prevSpace = true;
    for (var i = 0; i < s.length; i++) {
      var c = lang.foldChar(s[i]);
      for (var j = 0; j < c.length; j++) {
        if (c[j] === ' ') { if (prevSpace) continue; prevSpace = true; } else prevSpace = false;
        f += c[j]; idx.push(i);
      }
    }
    return { f: f, idx: idx };
  }
  // 带相邻换位的编辑距离（OSA），超过 max 提前返回
  function lev(a, b, max) {
    var la = a.length, lb = b.length;
    if (Math.abs(la - lb) > max) return max + 1;
    var pp = new Array(lb + 1), prev = new Array(lb + 1), cur = new Array(lb + 1), j;
    for (j = 0; j <= lb; j++) prev[j] = j;
    for (var i = 1; i <= la; i++) {
      cur[0] = i; var rowMin = i, ca = a.charCodeAt(i - 1);
      for (j = 1; j <= lb; j++) {
        var cb = b.charCodeAt(j - 1);
        var c = prev[j - 1] + (ca === cb ? 0 : 1);
        if (prev[j] + 1 < c) c = prev[j] + 1;
        if (cur[j - 1] + 1 < c) c = cur[j - 1] + 1;
        if (i > 1 && j > 1 && ca === b.charCodeAt(j - 2) && a.charCodeAt(i - 2) === cb && pp[j - 2] + 1 < c) c = pp[j - 2] + 1;
        cur[j] = c; if (c < rowMin) rowMin = c;
      }
      if (rowMin > max) return max + 1;
      var t = pp; pp = prev; prev = cur; cur = t;
    }
    return prev[lb];
  }
  /* 只输辅音的查询：读者分不清元音时，可以只打辅音。不打词首元音时，以元音开头的词排在后面一并列出；
     打了一个元音占位的（打哪个都行），只找以元音开头的词。
     要用这个办法，这种文字的转写程序要提供 vowels（归并后的元音字母）和 skeleton（归并后的写法 → 只留辅音的写法），
     目前只有蒙古文有，见 js/dict/translit-mn.js。
     fq 是归并后的输入。除了每个词的开头，其余都是辅音，并且至少有两个辅音时，返回它只留辅音的写法；否则返回 null。
     只打一个辅音时不算（边打边查，打出第一个字母时仍按原来的办法列出以它开头的词） */
  function consonantQuery(lang, fq) {
    if (!lang.skeleton || !fq) return null;
    var n = 0, words = fq.split(' ');
    for (var w = 0; w < words.length; w++) {
      var s = words[w], j = 0;
      while (j < s.length && lang.vowels.indexOf(s[j]) >= 0) j++;
      for (; j < s.length; j++) {
        if (lang.vowels.indexOf(s[j]) >= 0) return null;
        n++;
      }
    }
    return n >= 2 ? lang.skeleton(fq) : null;
  }
  /* 编辑距离，但元音的差别只算半个：元音换成元音、多一个或少一个元音，各算 0.5；其余各算 1。
     按辅音查到的词用它排序：元音打错的词排在辅音打错的词前面。vowels 是归并后的元音字母；
     near(x, y) 可不给，给了的话，它认可的两个辅音互换也只算 0.5（模糊查询里的 t、d） */
  function vowelLev(a, b, vowels, near) {
    var isV = function (c) { return vowels.indexOf(c) >= 0; };
    var cost = function (c) { return isV(c) ? 0.5 : 1; };
    var prev = [0], cur, i, j;
    for (j = 1; j <= b.length; j++) prev[j] = prev[j - 1] + cost(b[j - 1]);
    for (i = 1; i <= a.length; i++) {
      cur = [prev[0] + cost(a[i - 1])];
      for (j = 1; j <= b.length; j++) {
        var x = a[i - 1], y = b[j - 1];
        var sub = x === y ? 0 : (isV(x) && isV(y)) || (near && near(x, y)) ? 0.5 : 1;
        cur[j] = Math.min(prev[j - 1] + sub, prev[j] + cost(x), cur[j - 1] + cost(y));
      }
      prev = cur;
    }
    return prev[b.length];
  }
  async function fetchText(url) {
    var res = await fetch(url);
    if (!res.ok) throw new Error('词库文件读取失败（' + res.status + '）');
    return res.text();
  }
  // 向服务器的接口要数据。出错时 err.status 是服务器回的状态码，连不上则没有
  async function fetchApi(url) {
    var res = await fetch(url);
    if (!res.ok) { var err = new Error('接口不通（' + res.status + '）'); err.status = res.status; throw err; }
    return res.json();
  }

  /* 一部词典。C 是设置（见 dictionaries.js），root 是放这部词典的元素；headLeft 是顶栏左侧的 HTML（切换词典的链接）。 */
  // 上次是否收起了左栏
  try { if (localStorage.getItem('dict-spine') === 'off') document.documentElement.classList.add('dx-nospine'); } catch (e) {}
  /* 每个词条左边那一列竖写的原文（满文、蒙古文词典才有）要不要显示。
     读者选过就照读者的；没选过时，电脑上显示，手机上（窗口宽度不到 760）不显示，省地方 */
  (function () {
    var v = null;
    try { v = localStorage.getItem('dict-col'); } catch (e) {}
    var hide = v === null ? !!(window.matchMedia && window.matchMedia('(max-width: 760px)').matches) : v === 'off';
    if (hide) document.documentElement.classList.add('dx-nocol');
  })();

  function DictApp(C, root, headLeft) {
    var store = {
      get: function (k, d) { try { var v = localStorage.getItem('dict-' + C.id + '-' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
      set: function (k, v) { try { localStorage.setItem('dict-' + C.id + '-' + k, JSON.stringify(v)); } catch (e) {} }
    };
    var enabled = store.get('dicts', null);
    if (!Array.isArray(enabled) || enabled.length !== C.dicts.length) enabled = C.dicts.map(function () { return true; });
    var inputId = store.get('input', C.defaultInput || C.inputs[0].id);
    if (!C.inputs.some(function (x) { return x.id === inputId; })) inputId = C.inputs[0].id;
    var input = function () { return C.inputs.filter(function (x) { return x.id === inputId; })[0]; };

    // ---------- 页面骨架 ----------
    root.innerHTML =
      '<div class="dx-head">' +
        '<div class="dx-left">' + headLeft + '</div>' +
        '<form class="dx-search" role="search"><span class="dx-qwrap"><input class="dx-q" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="转写或释义">' +
          '<button type="button" class="dx-clear" aria-label="清空输入" title="清空输入" hidden>' +
          '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button></span>' +
          '<select class="dx-mode" aria-label="查询方式"><option value="smart">综合</option><option value="prefix">词首</option>' +
          '<option value="contain">包含</option><option value="fuzzy">近似拼写</option><option value="def">' + esc(C.defLabel || '释义反查') + '</option></select></form>' +
        '<div class="dx-filters"></div>' +
        '<div class="dx-dictpanel" hidden></div>' +
        // 词典来源（上面那个）和转写规则：点按钮后浮在结果区上方，不挤动页面；再点按钮、点框外或按 Esc 关上
        '<div class="dx-legend" role="dialog" aria-label="转写规则">' + C.legend + '</div>' +
      '</div>' +
      '<div class="dx-main' + (C.twoPanes ? ' two' : '') + '"><aside class="dx-spine" aria-label="原文"></aside>' +
        '<section class="dx-results" aria-live="polite"><div class="dx-status">正在载入词库…</div><div class="dx-list"></div></section></div>' +
      // 词卡：按词条的固定网址打开时，只显示这一个词条（见下面的 drawCard）
      '<div class="dx-cardwrap" hidden></div>';
    var q$ = function (sel) { return root.querySelector(sel); };
    var qEl = q$('.dx-q'), modeEl = q$('.dx-mode'), listEl = q$('.dx-list'), statusEl = q$('.dx-status');
    var spineEl = q$('.dx-spine'), resultsEl = q$('.dx-results'), clearBtn = q$('.dx-clear'), cardEl = q$('.dx-cardwrap');

    // ---------- 数据 ----------
    var E = [];            // 词头 { i, key, script, mask, alt, raw（释义原文，读入后才有）, senses }
    var LOOSE = {};        // 输入方式 → { list, done }：每个词头用来匹配的归并转写
    var state = 'none';    // none → index（可以查询）→ full（释义也已读入）
    var pendingDef = false;
    var remote = false;    // 释义是否向服务器要（见 probe）。为真时不下载整份释义文件

    function senses(e) {
      if (e.raw == null) return [];
      if (!e.senses) e.senses = e.raw.split('\x1e').map(function (s) { var o = C.sense(s.split('\x1f')); o.d = +o.d || 0; return o; });
      return e.senses;
    }
    function alts(e) {
      if (!e.altList) e.altList = e.alt ? e.alt.split('\x1e').map(function (s) { var k = s.indexOf(':'); return { d: +s.slice(0, k), r: s.slice(k + 1) }; }) : [];
      return e.altList;
    }

    var loadingIdx = null, loadingDef = null;
    function failed(err) {
      statusEl.textContent = '词库载入失败：' + err.message + '。' +
        (location.protocol === 'file:' ? '直接双击打开时浏览器不允许读取词库，请按 README 里“本地预览”的方法打开。' : '请刷新页面重试。');
    }
    function loadIndex() {
      if (loadingIdx) return loadingIdx;
      loadingIdx = fetchText(C.data + '.idx.txt' + C.ver).then(function (text) {
        var lines = text.split('\n'), counts = C.dicts.map(function () { return 0; });
        for (var i = 0; i < lines.length; i++) {
          var f = lines[i].split('\t');
          var e = { i: E.length, key: f[0] || '', script: f[1] || '', mask: 0, alt: f[3] || '' };
          if (C.listDicts) {
            // 第三栏是收此词的词典序号，逗号分隔
            e.dl = f[2] ? f[2].split(',').map(Number) : [];
            for (var k = 0; k < e.dl.length; k++) counts[e.dl[k]]++;
          } else {
            e.mask = +f[2] || 0;
            for (var d = 0; d < C.dicts.length; d++) if (e.mask & (1 << d)) counts[d]++;
          }
          E.push(e);
        }
        state = 'index';
        if (C.loaded) C.loaded(E);
        buildFilters(counts);
        idleLoose(inputId);
        run(true);
      }, function (err) { loadingIdx = null; failed(err); throw err; });
      return loadingIdx;
    }
    function loadDefs() {
      if (C.shard) return loadIndex();   // 分份的释义按需读取，见 ensureRaw
      if (loadingDef) return loadingDef;
      loadingDef = loadIndex().then(function () { return fetchText(C.data + '.def.txt' + C.ver); }).then(function (text) {
        var lines = text.split('\n'), n = Math.min(lines.length, E.length);
        for (var i = 0; i < n; i++) E[i].raw = lines[i];
        state = 'full';
        if (pendingDef || lastHits.length) run(true);   // 停在当前页，补上释义
        pendingDef = false;
      }, function (err) { loadingDef = null; failed(err); });
      return loadingDef;
    }

    // ---------- 向服务器要释义 ----------
    var API = '/api/dict/' + C.id, VQ = '?v=' + String(C.ver || '').replace(/\D/g, '');
    /* 问服务器：有没有这部词典，词库和这里读到的检索文件是不是同一版（版本号、词条数都相同）。
       是，以后释义就向服务器要；不是，或者没有服务器，就下载整份释义文件 */
    var probing = null;
    function probe() {
      if (probing) return probing;
      if (C.shard || apiDown || state === 'full') return Promise.resolve(false);
      probing = fetchApi(API + '/info' + VQ).then(function (d) {
        remote = !!d && d.n === E.length && state !== 'full';
        if (remote && (pendingDef || lastHits.length)) { pendingDef = false; run(true); }   // 已经在等释义的，现在去要
        return remote;
      }, function (err) {
        if (err.status !== 409) apiDown = true;   // 409 只是这一部的版本不同，别的词典照常试
        return false;
      });
      return probing;
    }
    // 接口中途出了错：改回老办法，下载整份释义文件；读完后结果自动补上
    function giveUp(err) {
      if (!err || err.status !== 409) apiDown = true;
      remote = false;
      loadDefs();
    }
    // 向服务器要一批词条的释义，要到后调用 done
    function remoteRaw(list, done) {
      var need = [];
      list.forEach(function (e) { if (e.raw == null) need.push(e.i); });
      if (!need.length) return false;
      fetchApi(API + '/defs' + VQ + '&i=' + need.join(',')).then(function (d) {
        need.forEach(function (i, k) { E[i].raw = typeof d.defs[k] === 'string' ? d.defs[k] : ''; });
        done();
      }, giveUp);
      return true;
    }
    /* 释义反查交给服务器。服务器回的是按相符程度分成四组的词条序号，这里再按词头长短排好。
       上一次的结果留着：翻页、补释义时重画，不必再问一遍 */
    var RS = { key: '', hits: null, ms: 0 }, runId = 0;
    function remoteSearch(q, keepScroll) {
      var on = [];
      enabled.forEach(function (v, i) { if (v) on.push(i); });
      var key = on.join(',') + '|' + q;
      if (RS.key === key) { showHits(RS.hits, q, RS.ms, keepScroll); return; }
      var my = runId, t0 = performance.now();
      statusEl.textContent = '正在查询…';
      fetchApi(API + '/search' + VQ + '&f=' + C.textFields.join(',') + '&d=' + on.join(',') + '&q=' + encodeURIComponent(q)).then(function (d) {
        var out = [];
        d.hits.forEach(function (group, sc) {
          group.forEach(function (i) { if (E[i]) out.push({ i: i, score: sc * 1000 + Math.min(E[i].key.length, 999) }); });
        });
        RS = { key: key, hits: sortOut(out), ms: Math.round(performance.now() - t0) };
        if (my === runId) showHits(RS.hits, q, RS.ms, keepScroll);   // 期间读者又改了输入，这次的结果就不显示了
      }, function (err) {
        giveUp(err);
        if (my !== runId) return;
        pendingDef = true; lastHits = []; lastQ = q;
        statusEl.textContent = '释义还在载入，载入后自动显示反查结果…';
        listEl.innerHTML = ''; drawSpine();
      });
    }

    // 分份的释义：读入一批词条所在的那几份，读完后调用 done
    var SHARDS = {};
    function ensureRaw(list, done) {
      if (!C.shard) return remote && remoteRaw(list, done);
      var need = {};
      list.forEach(function (e) { if (e.raw == null) need[Math.floor(e.i / C.shard)] = 1; });
      var ns = Object.keys(need);
      if (!ns.length) return false;
      Promise.all(ns.map(function (n) {
        if (!SHARDS[n]) SHARDS[n] = fetchText(C.data + '/' + ('000' + n).slice(-4) + '.txt' + C.ver).then(function (text) {
          var lines = text.split('\n'), base = n * C.shard;
          for (var j = 0; j < lines.length && base + j < E.length; j++) E[base + j].raw = lines[j];
        }, function (err) { delete SHARDS[n]; throw err; });
        return SHARDS[n];
      })).then(done, function (err) { failed(err); });
      return true;
    }

    // 反查索引（如英文 → 藏文词头）：第一次反查时读入
    var REV = null, loadingRev = null;
    function loadRev() {
      if (loadingRev) return loadingRev;
      loadingRev = fetchText(C.reverse + C.ver).then(function (text) {
        REV = text.split('\n').map(function (l) { var t = l.indexOf('\t'); return [l.slice(0, t), l.slice(t + 1)]; });
        run(true);
      }, function (err) { loadingRev = null; failed(err); });
      return loadingRev;
    }
    function searchRev(q) {
      var fq = q.toLowerCase().replace(/\s+/g, ' ').trim(), best = {}, out = [];
      if (!fq) return out;
      for (var r = 0; r < REV.length; r++) {
        var t = REV[r][0], sc;
        if (t === fq) sc = 0;
        else if (t.indexOf(fq) === 0) sc = 1;
        else if (t.indexOf(' ' + fq) >= 0) sc = 2;
        else if (fq.length >= 3 && t.indexOf(fq) >= 0) sc = 3;
        else continue;
        sc = sc * 1000 + Math.min(t.length, 999);
        REV[r][1].split(',').forEach(function (id) { if (!(id in best) || sc < best[id]) best[id] = sc; });
      }
      for (var id in best) if (on(E[id], maskOn())) out.push({ i: +id, score: best[id] });
      return sortOut(out);
    }

    // 归并转写：词库读入后趁空闲分批算好，免得第一次查询时卡一下
    function looseItems(e, id) {
      var lang = C.inputs.filter(function (x) { return x.id === id; })[0].lang;
      return C.looseOf(e, id, alts).map(function (x) {
        var s = foldWith(lang, lang.display(x.r));
        // k：只留辅音的写法，供只输辅音的查询用（见 consonantQuery）；k0：再去掉词首元音的记号 V；z：模糊查询用的写法
        var k = lang.skeleton ? lang.skeleton(s) : '';
        return { s: s, k: k, k0: k.replace(/(^| )V/g, '$1'), z: lang.fuzzyKey ? lang.fuzzyKey(s) : '', r: x.r, d: x.d == null ? -1 : x.d };
      });
    }
    function looseState(id) { return LOOSE[id] || (LOOSE[id] = { list: new Array(E.length), done: 0 }); }
    function idleLoose(id) {
      var L = looseState(id);
      if (L.scheduled) return;
      L.scheduled = true;
      idle(function step(dl) {
        while (L.done < E.length && dl.timeRemaining() > 2) {
          var end = Math.min(L.done + 500, E.length);
          for (; L.done < end; L.done++) L.list[L.done] = looseItems(E[L.done], id);
        }
        if (L.done < E.length) idle(step);
      });
    }
    function looseList(id) {
      var L = looseState(id);
      for (; L.done < E.length; L.done++) L.list[L.done] = looseItems(E[L.done], id);
      return L.list;
    }

    // ---------- 匹配 ----------
    function maskOn() { var m = 0; enabled.forEach(function (on, i) { if (on) m |= 1 << i; }); return m; }
    // 这个词头是否收在已勾选的词典里
    function on(e, mask) {
      if (!e.dl) return e.mask & mask;
      for (var k = 0; k < e.dl.length; k++) if (enabled[e.dl[k]]) return true;
      return false;
    }

    // 在已读入的释义里反查。匹配规则在 js/dict/def-match.js，服务器上的反查用的是同一份
    function searchDefs(q) {
      var out = [], mask = maskOn(), M = SIYI.defMatch, terms = M.terms(q);
      var isOn = function (d) { return enabled[d]; };
      for (var i = 0; i < E.length; i++) {
        var e = E[i];
        if (!on(e, mask) || e.raw == null) continue;
        var best = M.score(e.raw, terms, C.textFields, isOn);
        if (best >= 0) out.push({ i: i, score: best * 1000 + Math.min(e.key.length, 999) });
      }
      return out;
    }

    function search(q, mode) {
      if (mode === 'def' || CJK.test(q)) return C.reverse ? searchRev(q) : sortOut(searchDefs(q));
      var lang = input().lang, nq = lang.normInput ? lang.normInput(q) : q;
      var fq = foldWith(lang, nq), out = [], mask = maskOn();
      if (!fq) return out;
      if (fuzzyActive()) return fuzzySearch(lang, fq, mask);
      var LL = looseList(inputId), wild = /[*?]/.test(q), re = null;
      // 只输辅音（见 consonantQuery）：cq 是输入只留辅音的写法，只在“综合”方式下用
      var cq = mode === 'smart' ? consonantQuery(lang, fq) : null, cre = null;
      var cq0 = cq && cq.indexOf('V') < 0;   // 输入里没打词首元音
      /* 通配符两侧的文字分别归并（只输辅音时再只留辅音），再拼成正则。
         要先按通配符切开再 normInput：蒙古文的 normInput 会把 * 当作栗林均写法里的记号删掉 */
      var wildRe = function (conv) {
        return new RegExp('^' + q.split(/([*?])/).map(function (p) {
          if (p === '*') return '.*';
          if (p === '?') return '.';
          return conv(foldWith(lang, lang.normInput ? lang.normInput(p) : p)).replace(/[.+^${}()|[\]\\]/g, '\\$&');
        }).join('') + '$');
      };
      if (wild) {
        re = wildRe(function (s) { return s; });
        if (cq) cre = wildRe(lang.skeleton);
      }
      var maxD = fq.length <= 2 ? 0 : fq.length <= 4 ? 1 : 2;
      /* 满文动词变化形的原形（规则在 js/dict/lemma-mnc.js）：只在“综合”方式下、输入一个词时找。
         lemAt：可能的原形 → { t: 哪一样（0 去掉词尾推出，1 当作命令式，2 去掉派生词尾），r: 先后 }；
         lemFound：词库里查到的原形，查完后由 addLemmas 排进结果 */
      var lem = mode === 'smart' && !wild && !cq && lang.lemmas ? lang.lemmas(fq) : null, lemAt = null, lemFound = [];
      if (lem) {
        lemAt = Object.create(null);
        [lem.first, lem.imper, lem.derived].forEach(function (list, t) {
          list.forEach(function (w) { if (!(w in lemAt)) lemAt[w] = { t: t, r: Object.keys(lemAt).length }; });
        });
      }
      for (var i = 0; i < E.length; i++) {
        if (!on(E[i], mask)) continue;
        var items = LL[i], best = Infinity;
        for (var k = 0; k < items.length; k++) {
          var it = items[k];
          if (it.d >= 0 && !enabled[it.d]) continue;
          var lk = it.s, s = Infinity;
          if (wild) { if (re.test(lk)) s = lk.length; }
          else if (mode !== 'fuzzy') {
            if (lk === fq) s = (it.r === q || lang.display(it.r) === q) ? 0 : 10000;
            else if (lk.indexOf(fq) === 0) s = 20000;
            else if (mode !== 'prefix') {
              var pos = lk.indexOf(fq);
              if (pos > 0) s = lk.charAt(pos - 1) === ' ' ? 30000 : 40000;
            }
            if (s < Infinity) s += lk.length;
          }
          /* 辅音相同的词排在完全相同、词首相同之后，词中包含之前：只打辅音时，词中包含这几个字母的词
             往往成百上千（如 lk、ng），排在前面会把要找的词埋掉 */
          if (cq && s >= CONS) {
            if (wild ? cre.test(it.k) : it.k === cq) s = CONS + lk.length;
            /* 输入没打词首元音的，以元音开头的词也算，排在以辅音开头的词后面。
               如 rcd 能查到 uračud；要只看以元音开头的词，就打一个元音占位：urcd */
            else if (cq0 && (wild ? cre.test(it.k0) : it.k0 === cq)) s = CONS + 2000 + lk.length;
          }
          // 只输辅音时不再找拼写相近的词：拿辅音去和整个词比编辑距离，没有意义
          if (s === Infinity && !wild && !cq && (mode === 'smart' || mode === 'fuzzy') && maxD > 0) {
            var dd = lev(fq, lk, maxD);
            if (dd > maxD && lk.indexOf(' ') > 0 && fq.indexOf(' ') < 0) {
              var ws = lk.split(' ');
              for (var w = 0; w < ws.length && dd > maxD; w++) dd = Math.min(dd, lev(fq, ws[w], maxD) + 0.5);
            }
            if (dd <= maxD) s = (5 + dd) * 10000 + lk.length;
          }
          if (s < best) best = s;
          if (lemAt && lk in lemAt) lemFound.push({ i: i, t: lemAt[lk].t, r: lemAt[lk].r, len: lk.length });
        }
        // c：这一条是按辅音查到的（状态行据此说明）
        if (best < Infinity) out.push(cq && best >= CONS && best < CONS + 5000 ? { i: i, score: best, c: true } : { i: i, score: best });
      }
      if (lemFound.length) out = addLemmas(out, lemFound, lang.display(nq.trim()));
      if (mode === 'smart' && !cq && !wild) out = consonantFallback(lang, fq, out, LL, mask);
      return sortOut(out);
    }
    /* 把查到的原形排进结果：输入本身是词头的（完全相同），原形排在它后面，否则排在第一。
       输入本身是词头时，不用“当作命令式”推出的原形（de 不该推出 dembi）；
       去掉派生词尾的原形，只在前两样一个也没查到时才用。
       lem 记下输入的写法，词条上据此标出“kadalara 的原形” */
    function addLemmas(out, found, typed) {
      var exact = out.some(function (h) { return h.score < 20000; });
      if (exact) found = found.filter(function (f) { return f.t !== 1; });
      var direct = found.filter(function (f) { return f.t < 2; });
      if (direct.length) found = direct;
      var at = {};
      out.forEach(function (h, k) { at[h.i] = k; });
      found.forEach(function (f) {
        var h = { i: f.i, score: LEM + Math.min(f.r, 9) * 500 + Math.min(f.len, 499), lem: typed };
        if (!(f.i in at)) { at[f.i] = out.length; out.push(h); }
        else if (out[at[f.i]].score > h.score) out[at[f.i]] = h;
      });
      return out;
    }
    /* 输入带元音，却没有相符的词（完全相同、词首相同、词中包含都没有）时，去掉元音按辅音再查一遍，
       照顾元音打错的情况：如 orocud、rucd 都能查到 uračud。辅音仍要打对，t 和 d 也不相通。
       查到的词和拼写相近的词合在一起，按和输入差多少排（vowelLev，元音的差别只算半个），差得少的在前；
       差得一样多的，辅音相同的词在前，再短词在前。
       out 是原来的结果（这时只有拼写相近的词），返回新的结果 */
    function consonantFallback(lang, fq, out, LL, mask) {
      if (!lang.skeleton || out.some(function (h) { return h.score < 50000; })) return out;
      var sq = lang.skeleton(fq), sq0 = sq.indexOf('V') < 0;   // sq0：输入没打词首元音
      if (sq.replace(/[V ]/g, '').length < 2) return out;      // 和只输辅音一样，至少要有两个辅音
      // 分数都落在 CONS 到 CONS + 5000 之间（状态行靠这个区间认出按辅音查到的词）
      // 比差多少之前，先照转写程序的规定统一写法（蒙古文：去掉元音之间的 y，ayimaγ 和 aimaγ 算一样）
      var pre = lang.noY || function (s) { return s; }, pq = pre(fq);
      var score = function (it, same) {
        var d = Math.min(Math.round(vowelLev(pq, pre(it.s), lang.vowels) * 2), 10);
        return CONS + d * 400 + (same ? 0 : 200) + Math.min(it.s.length, 199);
      };
      var hit = Object.create(null), found = false;
      out.forEach(function (h) { hit[h.i] = 1; });   // 拼写相近的词
      var res = [];
      for (var i = 0; i < E.length; i++) {
        if (!on(E[i], mask)) continue;
        var items = LL[i], best = Infinity;
        for (var k = 0; k < items.length; k++) {
          var it = items[k];
          if (it.d >= 0 && !enabled[it.d]) continue;
          var same = it.k === sq || (sq0 && it.k0 === sq);
          if (same) found = true;
          else if (!hit[i]) continue;
          var s = score(it, same);
          if (s < best) best = s;
        }
        if (best < Infinity) res.push({ i: i, score: best, c: 2 });
      }
      // 按辅音一个也没查到，就照旧只列拼写相近的词
      return found ? res : out;
    }
    /* 模糊查询：按下“模糊查询”按钮时，不管上面选的查询方式，只比模糊查询用的写法（见 translit-mn.js 的 fuzzyKey）。
       结果按和输入差多少排（vowelLev），差得少的在前；一样多的，短词在前 */
    var fuzzyOn = false;   // 按钮是否按下。不记在浏览器里，每次打开网站都是不按下
    function fuzzyActive() { return fuzzyOn && !!input().lang.fuzzyKey; }
    function fuzzySearch(lang, fq, mask) {
      var zq = lang.fuzzyKey(fq), out = [], LL = looseList(inputId);
      if (!zq.replace(/ /g, '')) return out;   // 输入里一个辅音也没有
      var pre = lang.noY || function (s) { return s; }, pq = pre(fq);
      for (var i = 0; i < E.length; i++) {
        if (!on(E[i], mask)) continue;
        var items = LL[i], best = Infinity;
        for (var k = 0; k < items.length; k++) {
          var it = items[k];
          if ((it.d >= 0 && !enabled[it.d]) || it.z !== zq) continue;
          var d = Math.min(vowelLev(pq, pre(it.s), lang.vowels, lang.nearPair), 20);
          var s = Math.round(d * 2) * 1000 + Math.min(it.s.length, 999);
          if (s < best) best = s;
        }
        if (best < Infinity) out.push({ i: i, score: best });
      }
      return sortOut(out);
    }
    function sortOut(out) { return out.sort(function (a, b) { return a.score - b.score || a.i - b.i; }); }

    // ---------- 显示用的小工具（交给各词典的设置使用） ----------
    var lastHits = [], page = 0, lastQ = '', lastTerms = [], defMode = false, selected = -1, lastMs = 0;
    var H = {
      esc: esc,
      // 在显示用的转写里标出与查询相符的部分
      markDisplay: function (lang, disp, q) {
        if (!q || defMode) return esc(disp);
        var fq = foldWith(lang, lang.normInput ? lang.normInput(q) : q);
        if (!fq || /[*?]/.test(q)) return esc(disp);
        var m = foldMap(lang, disp), p = m.f.indexOf(fq);
        if (p < 0) return esc(disp);
        var a = m.idx[p], b = m.idx[p + fq.length - 1] + 1;
        return esc(disp.slice(0, a)) + '<mark>' + esc(disp.slice(a, b)) + '</mark>' + esc(disp.slice(b));
      },
      // 释义反查时标出关键词
      markTerms: function (text) {
        var h = esc(text);
        if (!defMode) return h;
        lastTerms.forEach(function (t) {
          if (!t) return;
          h = h.replace(new RegExp(esc(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), '<mark>$&</mark>');
        });
        return h;
      },
      // 释义中的拉丁字母转写词：显示正式写法，点一下即查
      linkWords: function (html, lang, inId) {
        return html.split(/(<[^>]+>|&[a-z]+;)/).map(function (part) {
          if (part.charAt(0) === '<' || part.charAt(0) === '&') return part;
          return part.replace(/[A-Za-z@][A-Za-z@'_=\-]*[A-Za-z@]|[A-Za-z@]/g, function (w) {
            var d = lang.display(w);
            if (w.length < 2) return esc(d);
            return '<span class="dx-w" data-q="' + esc(d) + '" data-in="' + inId + '">' + esc(d) + '</span>';
          });
        }).join('');
      },
      seal: function (d) {
        var D = C.dicts[d];
        // 有简称（藏文词典）时印简称章，章下可带一行小字；点章可显示全名
        if (D.abbr) return '<button type="button" class="dx-seal dx-tag d' + sealColor(d) + '" title="' + esc(D.name + (D.zh ? '：' + D.zh : '')) + '">' +
          '<b>' + esc(D.abbr) + '</b>' + (D.sub ? '<small>' + esc(D.sub) + '</small>' : '') + '</button>';
        return '<span class="dx-seal d' + sealColor(d) + '" title="' + esc(D.name) + '">' + esc(D.seal) + '</span>';
      },
      // 左栏的一栏：标题、竖排原文、底部转写与复制按钮
      pane: function (o) {
        var h = '<div class="dx-pane">' + (o.lbl ? '<div class="dx-lbl">' + esc(o.lbl) + '</div>' : '') + '<div class="dx-script">';
        if (!o.script) return h + '<span class="dx-empty">' + esc(o.empty || '原文随输入显示') + '</span></div></div>';
        return h + '<div class="dx-v' + (o.horizontal ? ' h' : '') + '" lang="' + (o.lang || '') + '">' + esc(o.script) + '</div></div>' +
          '<div class="dx-foot"><div class="dx-tl">' + esc(o.tl || '') + '</div>' + (o.from ? '<div class="dx-from">' + esc(o.from) + '</div>' : '') +
          '<button type="button" class="dx-copy" data-copy="' + esc(o.script) + '" data-label="复制' + esc(o.lbl || '原文') + '">复制' + esc(o.lbl || '原文') + '</button></div></div>';
      },
      enabled: function (d) { return enabled[d]; },
      senses: senses,
      alts: alts,
      full: function () { return state === 'full'; }
    };
    // 一个词条里的义项按语种分段（C.groups 的次序），段内按各词典的 rank（常用的在前），每段前加一行段名
    function groupSenses(ss) {
      var out = [];
      C.groups.forEach(function (g) {
        var part = ss.filter(function (s) { return C.dicts[s.d].group === g.id; });
        if (!part.length) return;
        part.sort(function (a, b) { return (C.dicts[a.d].rank || 0) - (C.dicts[b.d].rank || 0); });
        var n = {}; part.forEach(function (s) { n[s.d] = 1; });
        out.push({ heading: g.label, count: Object.keys(n).length });
        out.push.apply(out, part);
      });
      return out;
    }
    function sealColor(d) { return C.dicts[d].color != null ? C.dicts[d].color : d; }
    function ctx(extra) {
      var o = { q: lastQ, inputId: inputId, input: input(), defMode: defMode, H: H };
      for (var k in extra) o[k] = extra[k];
      return o;
    }

    // ---------- 显示 ----------
    /* 一个词条的各个义项。all 为真时不管读者勾选了哪几部词典，全部列出（词卡用） */
    function sensesHtml(e, c, all) {
      if (e.raw == null) return '<div class="dx-wait">释义载入中…</div>';
      // 只显示读者勾选的那几部词典的释义。词卡上（all 为 true）若勾选的几部都没收这个词，就全部显示，免得卡片是空的
      var every = senses(e), ss = every.filter(function (s) { return enabled[s.d]; });
      if (all && !ss.length) ss = every;
      if (C.groupSenses) ss = groupSenses(ss);
      return ss.map(function (s) {
        if (s.heading) return '<div class="dx-sgroup">' + esc(s.heading) + '<span>' + s.count + ' 部</span></div>';
        return '<div class="dx-sense' + (C.dicts[s.d].abbr ? ' tagged' : '') + '">' + H.seal(s.d) + '<div>' + C.senseHtml(s, c) + '</div></div>';
      }).join('');
    }
    function renderEntries(from, to) {
      var html = '';
      for (var r = from; r < to; r++) {
        var h = lastHits[r], e = E[h.i], c = ctx({ e: e });
        html += '<article class="dx-entry' + (C.noCol ? ' nocol' : '') + (e.i === selected ? ' sel' : '') + '" data-i="' + e.i + '">' +
          (C.noCol ? '' : '<div class="dx-col" lang="' + C.colLang + '">' + esc(C.col(e)) + '</div>') + '<div class="dx-body">' +
          '<div class="dx-headline">' + C.head(e, c) +
          // 按变化形查到的原形，标明是哪个词的原形（见 search 里的 addLemmas）
          (h.lem ? '<span class="dx-lem">' + esc(h.lem) + ' 的原形</span>' : '') + permalink(e) + '</div>' +
          sensesHtml(e, c, false) +
          '</div></article>';
      }
      return html;
    }
    // 回到结果列表顶部：电脑上结果区自己滚动；手机上是整页滚动，回到结果数一行
    function toTop() {
      if (getComputedStyle(resultsEl).overflowY !== 'visible') { resultsEl.scrollTop = 0; return; }
      var y = resultsEl.getBoundingClientRect().top + window.scrollY - (parseFloat(getComputedStyle(statusEl).top) || 0);
      if (window.scrollY > y) window.scrollTo(0, Math.max(0, y));
    }

    // ---------- 翻页 ----------
    function pages() { return Math.max(1, Math.ceil(lastHits.length / PAGE)); }
    // 页码：首页、末页、当前页前后两页，其余用省略号
    function pager() {
      var n = pages();
      if (n < 2) return '';
      var nums = [], h = '<nav class="dx-pager" aria-label="翻页">' +
        '<button type="button" data-pg="' + (page - 1) + '"' + (page === 0 ? ' disabled' : '') + '>上一页</button>';
      for (var i = 0; i < n; i++) if (i === 0 || i === n - 1 || Math.abs(i - page) <= 2) nums.push(i);
      nums.forEach(function (i, k) {
        if (k && i - nums[k - 1] > 1) h += '<span class="dx-gap">…</span>';
        h += '<button type="button" class="dx-num" data-pg="' + i + '"' + (i === page ? ' aria-current="page"' : '') + '>' + (i + 1) + '</button>';
      });
      return h + '<button type="button" data-pg="' + (page + 1) + '"' + (page >= n - 1 ? ' disabled' : '') + '>下一页</button></nav>';
    }
    function drawStatus() {
      var n = pages(), fuzzyOnly = lastHits.length && lastHits[0].score >= 50000 && !defMode;
      var consOnly = lastHits.length && lastHits[0].c && !defMode;   // c 为 2：输入带元音，没有相符的词，改按辅音查到的
      statusEl.innerHTML = '<span>' + (defMode ? (C.defPrefix || '释义中含') + '“' + esc(lastQ) + '”的词头 ' : '') +
        '<b>' + lastHits.length.toLocaleString() + '</b> 条结果' +
        (!defMode && fuzzyActive() ? '，模糊查询：只比辅音，t、d 不分' : fuzzyOnly ? '，未见完全相符者，以下为拼写相近的词' : consOnly ? '，未见完全相符者，以下为辅音相同' + (lastHits[0].c === 2 ? '或拼写相近' : '') + '的词' : '') +
        ' <span class="dx-ms">（' + lastMs + ' 毫秒）</span></span>' +
        (n > 1 ? '<span class="dx-pg-mini"><button type="button" data-pg="' + (page - 1) + '" aria-label="上一页"' + (page === 0 ? ' disabled' : '') + '>‹</button>' +
          '<span>第 ' + (page + 1) + ' / ' + n + ' 页</span>' +
          '<button type="button" data-pg="' + (page + 1) + '" aria-label="下一页"' + (page >= n - 1 ? ' disabled' : '') + '>›</button></span>' : '');
    }
    // 长释义折叠：.dx-defbox 超过 C.fold 行的，先只显示这么多行，下面加“展开”
    function foldLong() {
      if (!C.fold) return;
      listEl.querySelectorAll('.dx-defbox:not(.checked)').forEach(function (box) {
        box.classList.add('checked');
        var lh = parseFloat(getComputedStyle(box).lineHeight) || 26;
        if (box.scrollHeight > lh * (C.fold + 1.5)) {
          box.classList.add('folded');
          box.style.setProperty('--fold-h', Math.round(lh * C.fold) + 'px');
          box.insertAdjacentHTML('afterend', '<button type="button" class="dx-fold">展开</button>');
        }
      });
    }
    function drawList() {
      var from = page * PAGE, to = Math.min(from + PAGE, lastHits.length);
      listEl.innerHTML = renderEntries(from, to) + pager();
      foldLong();
      drawCard();   // 词卡开着时跟着重画（比如释义刚读到）
      if (C.shard || remote) {
        // 这一页还缺释义的，读入所在的几份（或向服务器要）后重画（期间若已换页、换词就不管了）
        var hits = lastHits, pg = page;
        ensureRaw(hits.slice(from, to).map(function (h) { return E[h.i]; }), function () {
          if (hits === lastHits && pg === page) { var st = resultsEl.scrollTop; drawList(); resultsEl.scrollTop = st; }
        });
      }
    }
    function goPage(n) {
      n = Math.max(0, Math.min(pages() - 1, n));
      if (n === page) return;
      page = n; selected = -1;
      drawStatus(); drawList(); drawSpine();
      toTop();
    }

    function drawSpine() {
      var q = qEl.value.trim();
      var top = selected >= 0 ? E[selected] : (lastHits.length && q === lastQ ? E[lastHits[0].i] : null);
      // 释义反查、只输辅音和模糊查询时，左栏不照输入写原文（写出来也不成词），改显示首条结果
      var lang = input().lang, cons = q && (fuzzyActive() || modeEl.value === 'smart' && !!consonantQuery(lang, foldWith(lang, lang.normInput ? lang.normInput(q) : q)));
      spineEl.innerHTML = C.spine(ctx({ q: q, top: top, selectedEntry: selected >= 0, def: q && (modeEl.value === 'def' || CJK.test(q) || cons) }));
    }

    /* 按词条的固定网址（/dict/manhan/abka）打开的那个词条：pinQ 是替读者填进输入框的写法，pinI 是词条的序号。
       这时词典不显示输入框和结果列表，只显示一张词卡（drawCard），上面是这一个词条。
       读者点“在词典里查这个词”、点释义里的词，或者输入框里的内容变了，就回到平常的样子（unpin），
       并通知 js/pages/dict.js 把地址栏换回词典本身的网址 */
    var pinQ = null, pinI = -1, KEYS = null;
    function unpin(quiet) {
      if (pinQ === null) return;
      pinQ = null; pinI = -1;
      root.classList.remove('dx-card-on');
      cardEl.hidden = true; cardEl.innerHTML = '';
      if (!quiet) root.dispatchEvent(new CustomEvent('dx-unpin', { bubbles: true }));
    }
    /* 词卡：左边（藏文在上边）是大字的原文，右边是词典名、词头、各部词典的释义，底下两个按钮。
       释义还没读到时先写“释义载入中…”，读到后 drawList 会再画一遍 */
    function drawCard() {
      if (pinQ === null) return;
      var e = E[pinI], c = ctx({ e: e });
      var script = C.noCol ? (C.script ? C.script(e) : '') : C.col(e);
      var lang = C.noCol ? (C.scriptLang || '') : C.colLang;
      var url = new URL(SIYI.href('dict-' + C.id + '/' + e.key), document.baseURI).href;
      cardEl.innerHTML = '<article class="dx-card' + (script ? '' : ' noscript') + (lang === 'bo' ? ' across' : '') + '">' +
        (script ? '<div class="dx-card-script' + (script.length > 24 ? ' long' : '') + '" lang="' + esc(lang) + '">' + esc(script) + '</div>' : '') +
        '<div class="dx-card-body">' +
          '<div class="dx-card-dict">' + esc(C.title) + '</div>' +
          '<div class="dx-headline">' + C.head(e, c) + '</div>' +
          sensesHtml(e, c, true) +
          '<div class="dx-card-foot"><button type="button" class="dx-card-save">保存为图片</button>' +
            '<button type="button" class="dx-copy" data-copy="' + esc(url) + '" data-label="复制链接">复制链接</button>' +
            '<button type="button" class="dx-card-back">在词典里查这个词</button></div>' +
        '</div></article>';
      cardEl.hidden = false;
      root.classList.add('dx-card-on');
    }
    // 按词头找词条。词头是检索文件每行的第一栏，在一部词典里不重复
    function byKey(key) {
      if (!KEYS) { KEYS = Object.create(null); for (var i = 0; i < E.length; i++) KEYS[E[i].key] = E[i]; }
      return KEYS[key];
    }
    // 词头后面的“分享”二字：点一下打开这个词条的词卡（是个普通链接，由 js/router.js 转过去）
    function permalink(e) {
      return '<a class="dx-permalink" href="' + esc(SIYI.href('dict-' + C.id + '/' + e.key)) + '" title="打开这个词的词卡，可以复制链接或保存为图片">分享</a>';
    }
    // 词卡存成图片（js/dict/card-image.js 画）。电脑上直接下载；手机上把图片摆出来，长按保存，微信里也能用
    function saveCard(btn) {
      var card = cardEl.querySelector('.dx-card'), e = E[pinI];
      if (!card || !e || !SIYI.cardImage) return;
      var url = new URL(SIYI.href('dict-' + C.id + '/' + e.key), document.baseURI);
      var done = function (t) { btn.textContent = t; setTimeout(function () { btn.textContent = '保存为图片'; }, 1500); };
      var canvas;
      try { canvas = SIYI.cardImage(card, { skip: '.dx-card-foot', note: decodeURI(url.host + url.pathname + url.hash) }); }
      catch (err) { done('无法生成图片'); return; }
      canvas.toBlob(function (blob) {
        if (!blob) { done('无法生成图片'); return; }
        var src = URL.createObjectURL(blob);
        if (window.matchMedia('(pointer: coarse)').matches) {
          var box = document.createElement('div');
          box.className = 'dx-shot';
          box.innerHTML = '<p>长按图片保存</p><img alt="词卡图片"><button type="button">关闭</button>';
          box.querySelector('img').src = src;
          box.addEventListener('click', function (ev) { if (ev.target.tagName !== 'IMG') { box.remove(); URL.revokeObjectURL(src); } });
          document.body.appendChild(box);
          return;
        }
        var a = document.createElement('a');
        a.href = src; a.download = 'bitig-' + C.title + '-' + (C.show ? C.show(e.key) : e.key).replace(/[\\/:*?"<>|]/g, '_') + '.png';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(src); }, 5000);
        done('已保存');
      }, 'image/png');
    }

    function run(keepScroll) {
      var q = qEl.value.trim();
      if (pinQ !== null && q !== pinQ) unpin();
      runId++;   // 每查一次加一：服务器的反查结果回来时，若已不是这一次，就不显示
      clearBtn.hidden = !qEl.value;
      if (!keepScroll) selected = -1;
      if (!q) {
        lastHits = []; lastQ = '';
        statusEl.innerHTML = '<span>' + (state !== 'none' ? '词库共 <b>' + E.length.toLocaleString() + '</b> 个词头' : '正在载入词库…' + (C.loadingNote ? '（' + esc(C.loadingNote) + '）' : '')) + '</span>';
        listEl.innerHTML = '<div class="dx-note">' + C.intro + '</div>' + histHtml();
        drawSpine(); return;
      }
      var mode = modeEl.value;
      defMode = mode === 'def' || CJK.test(q);
      if (state === 'none') { drawSpine(); return; }
      if (!enabled.some(Boolean)) { statusEl.textContent = '未选择词典。请在上方至少勾选一部。'; listEl.innerHTML = ''; drawSpine(); return; }
      if (defMode && C.reverse && !REV) {
        lastHits = []; lastQ = q; loadRev();
        statusEl.textContent = '正在载入反查索引…';
        listEl.innerHTML = ''; drawSpine(); return;
      }
      if (defMode && !C.reverse && state !== 'full' && remote) { remoteSearch(q, keepScroll); return; }
      if (defMode && !C.reverse && state !== 'full') {
        pendingDef = true; lastHits = []; lastQ = q;
        statusEl.textContent = '释义还在载入，载入后自动显示反查结果…';
        listEl.innerHTML = ''; drawSpine(); return;
      }
      var t0 = performance.now(), hits = search(q, mode);
      showHits(hits, q, Math.round(performance.now() - t0), keepScroll);
    }
    // 显示一次查询的结果。hits 是排好的结果，ms 是用了多少毫秒
    function showHits(hits, q, ms, keepScroll) {
      // 按固定网址打开的词条排在最前面（查询方式、所选词典不同，它未必本来就在最前）
      if (pinQ !== null && q === pinQ && (!hits.length || hits[0].i !== pinI)) {
        hits = [{ i: pinI, score: -1 }].concat(hits.filter(function (h) { return h.i !== pinI; }));
      }
      lastHits = hits; lastQ = q;
      lastTerms = q.split(/\s+/).filter(Boolean);
      lastMs = ms;
      // 新的查询回到第一页；补释义等重画时停在原页
      page = keepScroll ? Math.min(page, pages() - 1) : 0;
      drawStatus();
      drawSpine();
      if (!lastHits.length) {
        listEl.innerHTML = '<div class="dx-note"><h2>没有找到“' + esc(q) + '”</h2><p>' +
          (defMode ? '换个说法，或减少关键词。' : fuzzyActive() ? '模糊查询只比辅音，请检查辅音是否打对。也可以再按一次“模糊查询”，回到平常的查法。' :
            '可以改用“近似拼写”，或用 * 代替不确定的部分，例如 ' + esc(q.slice(0, 3)) + '*。也请检查输入方式、所选词典与转写规则。') + '</p></div>';
        return;
      }
      drawList();
      if (!keepScroll) toTop();
    }

    var timer = 0;
    function schedule() { clearTimeout(timer); timer = setTimeout(run, 80); }
    function setInput(id) {
      if (!id || id === inputId || !C.inputs.some(function (x) { return x.id === id; })) return;
      inputId = id; store.set('input', id);
      root.querySelectorAll('[data-input]').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-input') === id); });
      qEl.placeholder = input().placeholder;
      if (state !== 'none') idleLoose(id);
      // “模糊查询”只有蒙古文输入有：换成满文输入时隐藏，并取消
      var fz = q$('.dx-fz-btn');
      if (fz) { fz.hidden = !input().lang.fuzzyKey; if (fz.hidden) setFuzzy(false); }
    }
    function setFuzzy(v) {
      fuzzyOn = v;
      var fz = q$('.dx-fz-btn');
      if (fz) fz.setAttribute('aria-pressed', v);
    }
    function setQuery(v, inId) {
      setInput(inId);
      qEl.value = v;
      if (modeEl.value === 'def' && !CJK.test(v)) modeEl.value = 'smart';
      run(); qEl.focus();
      remember(false);
    }

    // ---------- 查询历史 ----------
    // 查过的词记在浏览器里，每部词典各记各的，新的在前，最多 HISTORY_MAX 条。输入框空着时显示在结果区。
    // 何时记下：按回车、点示例词或释义里的词、点历史里的词，或者打完字停下 1.5 秒且有结果。
    var HISTORY_MAX = 30;
    var hist = store.get('history', []), histEditing = false, histTimer = 0, histAutoAt = 0;
    if (!Array.isArray(hist)) hist = [];
    function remember(auto) {
      clearTimeout(histTimer);
      var q = qEl.value.trim();
      if (!q) return;
      var item = { q: q, in: inputId }, first = hist[0], now = Date.now();
      if (modeEl.value === 'def' && !CJK.test(q)) item.m = 'def';
      // 边打边停时会先记下半截的词；半分钟内接着打成完整的词，就用完整的替换那半截
      if (first && histAutoAt && now - histAutoAt < 30000 && first.in === item.in && q.indexOf(first.q) === 0) hist.shift();
      hist = hist.filter(function (h) { return !(h.q === item.q && h.in === item.in); });
      hist.unshift(item);
      if (hist.length > HISTORY_MAX) hist.length = HISTORY_MAX;
      histAutoAt = auto ? now : 0;
      store.set('history', hist);
    }
    function histHtml() {
      var tag = function (h) {
        if (h.m === 'def') return '<small>反查</small>';
        if (C.inputs.length > 1 && !CJK.test(h.q)) {
          var x = C.inputs.filter(function (i) { return i.id === h.in; })[0];
          return x ? '<small>' + esc(x.label.charAt(0)) + '</small>' : '';
        }
        return '';
      };
      return '<section class="dx-hist' + (histEditing ? ' editing' : '') + '" aria-label="查询历史"><div class="dx-hhead"><h3>查询历史</h3>' +
        (hist.length ? '<span class="dx-hn">' + hist.length + ' 条</span>' : '') +
        (!hist.length ? '' : histEditing
          ? '<button type="button" class="dx-hbtn" data-hist="clear">全部删除</button><button type="button" class="dx-hbtn on" data-hist="done">完成</button>'
          : '<button type="button" class="dx-hbtn" data-hist="edit">删除</button>') + '</div>' +
        (hist.length
          ? '<ul class="dx-hlist">' + hist.map(function (h, k) {
              return '<li><button type="button" class="dx-hq" data-hi="' + k + '"' + (histEditing ? ' title="删除这一条" aria-label="删除 ' + esc(h.q) + '"' : '') + '>' +
                '<span>' + esc(h.q) + '</span>' + tag(h) + (histEditing ? '<i aria-hidden="true">×</i>' : '') + '</button></li>';
            }).join('') + '</ul>'
          : '<p class="dx-hempty">查过的词会记在这里，最多保留 ' + HISTORY_MAX + ' 条。</p>') + '</section>';
    }
    function drawHist() {
      var box = listEl.querySelector('.dx-hist');
      if (box) box.outerHTML = histHtml();
    }
    // 点历史区里的按钮或词；处理了就返回 true
    function histClick(ev) {
      var b = ev.target.closest('[data-hist]');
      if (b) {
        var act = b.getAttribute('data-hist');
        if (act === 'edit') histEditing = true;
        else if (act === 'done') histEditing = false;
        else if (act === 'clear') { hist = []; histEditing = false; store.set('history', hist); }
        drawHist();
        var f = listEl.querySelector('[data-hist]'); if (f) f.focus();
        return true;
      }
      var it = ev.target.closest('[data-hi]');
      if (!it) return false;
      var h = hist[+it.getAttribute('data-hi')];
      if (!h) return true;
      if (histEditing) {
        hist.splice(+it.getAttribute('data-hi'), 1);
        if (!hist.length) histEditing = false;
        store.set('history', hist); drawHist();
        return true;
      }
      setInput(h.in);
      qEl.value = h.q;
      if (h.m === 'def') modeEl.value = 'def';
      else if (modeEl.value === 'def') modeEl.value = 'smart';
      store.set('mode', modeEl.value);
      run(); qEl.focus();
      remember(false);
      return true;
    }

    qEl.addEventListener('input', function () {
      clearBtn.hidden = !qEl.value; selected = -1; drawSpine(); schedule();
      clearTimeout(histTimer);
      histTimer = setTimeout(function () { if (qEl.value.trim() && lastHits.length) remember(true); }, 1500);
    });
    modeEl.addEventListener('change', function () { store.set('mode', modeEl.value); run(); });
    q$('.dx-search').addEventListener('submit', function (e) { e.preventDefault(); run(); remember(false); });

    root.addEventListener('click', function (ev) {
      if (histClick(ev)) return;
      var t = ev.target.closest('[data-q]');
      if (t) { setQuery(t.getAttribute('data-q'), t.getAttribute('data-in')); return; }
      var b = ev.target.closest('[data-input]');
      if (b) { setInput(b.getAttribute('data-input')); run(); qEl.focus(); return; }
      var tag = ev.target.closest('.dx-tag');
      if (tag) { tag.closest('.dx-sense').classList.toggle('showfn'); return; }
      var fold = ev.target.closest('.dx-fold');
      if (fold) {
        var box = fold.previousElementSibling, open = box.classList.toggle('folded') === false;
        fold.textContent = open ? '收起' : '展开';
        return;
      }
      var pg = ev.target.closest('[data-pg]');
      if (pg) { if (!pg.disabled) goPage(+pg.getAttribute('data-pg')); return; }
      if (ev.target.closest('.dx-clear')) { qEl.value = ''; run(); qEl.focus(); return; }
      if (ev.target.closest('.dx-spine-btn')) { setSpine(!spineHidden()); return; }
      if (ev.target.closest('.dx-col-btn')) { setCol(!colHidden()); return; }
      if (ev.target.closest('.dx-fz-btn')) { setFuzzy(!fuzzyOn); run(); qEl.focus(); return; }
      var pk = ev.target.closest('.dx-pick');
      if (pk) { setLegend(false); setPanel(panelEl.hidden); return; }   // 两个下拉框一次只开一个
      if (ev.target.closest('.dx-legend-btn')) { setPanel(false); setLegend(!q$('.dx-legend').classList.contains('open')); return; }
      if (ev.target.closest('.dx-legend') || ev.target.closest('.dx-dictpanel')) return;
      var cp = ev.target.closest('.dx-copy');
      if (cp) {
        navigator.clipboard.writeText(cp.getAttribute('data-copy')).then(function () { cp.textContent = '已复制'; }, function () { cp.textContent = '无法复制'; });
        setTimeout(function () { cp.textContent = cp.getAttribute('data-label'); }, 1500);
        return;
      }
      // 词卡上的“在词典里查这个词”：收起词卡，回到平常的样子，结果里仍是这个词
      if (ev.target.closest('.dx-card-back')) { unpin(); run(true); qEl.focus(); return; }
      var sv = ev.target.closest('.dx-card-save');
      if (sv) { saveCard(sv); return; }
      if (ev.target.closest('.dx-permalink')) return;   // “分享”是普通链接，路由会转到词卡
      // 点词条空白处：左栏改显示这个词条
      var art = ev.target.closest('.dx-entry');
      if (art && !window.getSelection().toString()) {
        var prev = listEl.querySelector('.dx-entry.sel'); if (prev) prev.classList.remove('sel');
        var i = +art.getAttribute('data-i');
        if (selected === i) selected = -1; else { selected = i; art.classList.add('sel'); }
        drawSpine();
      }
    });

    // ---------- 顶栏 ----------
    function setLegend(open) {
      var box = q$('.dx-legend'), b = q$('.dx-legend-btn');
      if (!box) return;
      box.classList.toggle('open', open);
      if (b) b.setAttribute('aria-expanded', open);
    }
    function setPanel(open) {
      panelEl.hidden = !open;
      var b = q$('.dx-pick');
      if (b) b.setAttribute('aria-expanded', open);
    }
    // 转写规则、词典来源开着时，点它以外的地方或按 Esc 就关上
    document.addEventListener('click', function (ev) {
      if (q$('.dx-legend.open') && !(ev.target.closest && (ev.target.closest('.dx-legend') || ev.target.closest('.dx-legend-btn')))) setLegend(false);
      // 词典来源：点“全选”“全不选”时框里的内容会重画，被点的按钮已不在页面上，所以按点击经过的路径来判断
      if (!panelEl.hidden) {
        var path = ev.composedPath ? ev.composedPath() : [], pick = q$('.dx-pick');
        if (path.indexOf(panelEl) < 0 && path.indexOf(pick) < 0) setPanel(false);
      }
    });
    document.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Escape') return;
      var b;
      if (q$('.dx-legend.open')) { setLegend(false); b = q$('.dx-legend-btn'); if (b) b.focus(); }
      else if (!panelEl.hidden) { setPanel(false); b = q$('.dx-pick'); if (b) b.focus(); }
    });
    // 左栏（原文与复制按钮）可以收起，各部词典共用这一设置，记在浏览器里
    function spineHidden() { return document.documentElement.classList.contains('dx-nospine'); }
    function setSpine(hide) {
      document.documentElement.classList.toggle('dx-nospine', hide);
      try { localStorage.setItem('dict-spine', hide ? 'off' : 'on'); } catch (e) {}
      document.querySelectorAll('.dx-spine-btn').forEach(function (b) {
        b.setAttribute('aria-pressed', hide); b.textContent = hide ? '显示原文' : '收起原文';
      });
    }
    // 词条左边的原文一列可以隐藏，各部词典共用这一设置，记在浏览器里。按钮按下（深色）表示正在显示
    var COL_NAME = { mnc: '满文词条', mn: '蒙古文词条' };
    function colHidden() { return document.documentElement.classList.contains('dx-nocol'); }
    function setCol(hide) {
      document.documentElement.classList.toggle('dx-nocol', hide);
      try { localStorage.setItem('dict-col', hide ? 'off' : 'on'); } catch (e) {}
      document.querySelectorAll('.dx-col-btn').forEach(function (b) { b.setAttribute('aria-pressed', !hide); });
    }
    function buildFilters(counts) {
      var html = '';
      if (C.inputs.length > 1) {
        html += '<span class="dx-grp" role="group" aria-label="输入方式"><span>输入</span>' + C.inputs.map(function (x) {
          return '<button type="button" class="dx-segbtn" data-input="' + x.id + '" aria-pressed="' + (x.id === inputId) + '">' + esc(x.label) + '</button>';
        }).join('') + '</span>';
      }
      if (groups) {
        html += '<span class="dx-grp"><span>词典来源</span><button type="button" class="dx-pick" aria-expanded="' + !panelEl.hidden + '">' + pickLabel() + '</button></span>';
      } else {
        html += '<span class="dx-grp"><span>词典来源</span><span class="dx-one">' + H.seal(0) + '<span class="dx-name">' + esc(C.dicts[0].name) + '</span>' +
          (counts ? '<span class="dx-n">' + E.length.toLocaleString() + ' 个词头</span>' : '') + '</span></span>';
      }
      html += '<span class="dx-tools">' +
        (C.noCol ? '' : '<button type="button" class="dx-col-btn" aria-pressed="' + !colHidden() + '" title="每个词条左边的原文，显示或隐藏">' + (COL_NAME[C.colLang] || '原文词条') + '</button>') +
        // 模糊查询：有一种输入方式的转写程序提供 fuzzyKey（目前只有蒙古文）才有这个按钮
        (C.inputs.some(function (x) { return x.lang.fuzzyKey; }) ? '<button type="button" class="dx-fz-btn" aria-pressed="' + fuzzyOn + '"' +
          (input().lang.fuzzyKey ? '' : ' hidden') + ' title="只比辅音，元音一概不计，t 和 d 不分">模糊查询</button>' : '') +
        '<button type="button" class="dx-spine-btn" aria-pressed="' + spineHidden() + '">' + (spineHidden() ? '显示原文' : '收起原文') + '</button>' +
        '<button type="button" class="dx-legend-btn" aria-expanded="false">转写规则</button></span>';
      var f = q$('.dx-filters');
      f.innerHTML = html;
      if (groups) buildPanel(counts);
    }
    /* 词典来源放在下拉框里，点“已选 x / y 部”打开，样子和“转写规则”的下拉框一样。
       藏文词典很多，按语种分组（设置里的 groups），每组可全选、全不选；
       其余词典没有分组，面板里就是一组。只有一部来源的词典不用面板。 */
    var panelEl = q$('.dx-dictpanel'), lastCounts = null;
    var groups = C.groups || (C.dicts.length > 1 ? [{ id: '', label: '全部' }] : null);
    function groupIds(gid) {
      return C.dicts.map(function (d, i) { return (d.group || '') === gid ? i : -1; }).filter(function (i) { return i >= 0; });
    }
    function pickLabel() { return '已选 ' + enabled.filter(Boolean).length + ' / ' + C.dicts.length + ' 部'; }
    function buildPanel(counts) {
      lastCounts = counts || lastCounts;
      panelEl.innerHTML = groups.map(function (g) {
        var ids = groupIds(g.id);
        ids.sort(function (a, b) { return (C.dicts[a].rank || 0) - (C.dicts[b].rank || 0); });   // 与词条里的次序一致
        return '<section class="dx-pgroup"><h4>' + esc(g.label) + '<button type="button" data-all="' + g.id + '">全选</button>' +
          '<button type="button" data-none="' + g.id + '">全不选</button></h4><div class="dx-pgrid">' +
          ids.map(function (i) {
            var d = C.dicts[i];
            return '<label class="dx-toggle" title="' + esc((d.about || []).join('\n')) + '"><input type="checkbox" data-pd="' + i + '"' + (enabled[i] ? ' checked' : '') + '>' +
              (d.abbr ? H.seal(i).replace('<button type="button"', '<span').replace('</button>', '</span>') : '<span class="dx-seal d' + sealColor(i) + '">' + esc(d.seal) + '</span>') +
              '<span class="dx-name">' + esc(d.name) +
              (d.zh ? '<small>' + esc(d.zh) + '</small>' : d.about && d.about[0] && d.about[0] !== d.name ? '<small>' + esc(d.about[0]) + '</small>' : '') + '</span>' +
              (lastCounts ? '<span class="dx-n">' + lastCounts[i].toLocaleString() + '</span>' : '') + '</label>';
          }).join('') + '</div></section>';
      }).join('') + (C.panelNote ? '<p class="dx-pnote">' + C.panelNote + '</p>' : '');
    }
    function setEnabled(ids, v) {
      ids.forEach(function (i) { enabled[i] = v; });
      store.set('dicts', enabled);
      buildPanel(); var b = q$('.dx-pick'); if (b) b.textContent = pickLabel();
      run(true);
    }
    panelEl.addEventListener('change', function (ev) {
      var cb = ev.target.closest('[data-pd]');
      if (cb) setEnabled([+cb.getAttribute('data-pd')], cb.checked);
    });
    panelEl.addEventListener('click', function (ev) {
      var a = ev.target.closest('[data-all],[data-none]');
      if (!a) return;
      setEnabled(groupIds(a.getAttribute(a.hasAttribute('data-all') ? 'data-all' : 'data-none')), a.hasAttribute('data-all'));
    });

    modeEl.value = store.get('mode', 'smart');
    // 输入框每次打开网站都是空的；以前的版本把输入的词记在浏览器里，这里顺手删掉
    try { localStorage.removeItem('dict-' + C.id + '-q'); } catch (e) {}
    clearBtn.hidden = true;
    qEl.placeholder = input().placeholder;
    buildFilters(null);
    run();

    return {
      // 栏目显示这部词典时调用：读词库（只读一次），把光标放进输入框
      show: function () {
        // 先读检索文件，再问服务器能不能按需要释义；不能，才下载整份释义文件
        loadIndex().then(probe).then(function (ok) { if (!ok) loadDefs(); }, function () {});
        if (!window.matchMedia || !window.matchMedia('(pointer: coarse)').matches) qEl.focus();
      },
      // 预先读入检索文件，切换过来时不用等
      prefetch: function () { loadIndex().catch(function () {}); },
      // 替读者填好要查的词并查询（从编辑器里双击一个词过来时用）。inId 是输入方式，如 'mnc'
      query: function (q, inId) { setQuery(q, inId); },
      // 收起词卡（从词条的网址转到词典本身的网址时用）。地址栏已经换过了，所以不再通知
      closeEntry: function () { if (pinQ !== null) { unpin(true); run(true); } },
      /* 按词头直接显示一个词条（按词条的固定网址打开时用），显示成一张词卡。key 是词库里的写法。
         等检索文件读完才能找，所以返回一个 Promise：找到了给出填进输入框的写法（正式转写），没找到给出 '' */
      openKey: function (key) {
        return loadIndex().then(function () {
          var e = byKey(key);
          if (!e) { pinQ = null; pinI = -1; qEl.value = key; run(); return ''; }   // 没有这个词头：照普通查询，显示“没有找到”
          // 词头的正式写法和输入方式，取自各词典 head() 画出的那个按钮（data-q、data-in）
          var t = document.createElement('div');
          t.innerHTML = C.head(e, ctx({ e: e }));
          var b = t.querySelector('[data-q]'), q = b ? b.getAttribute('data-q') : key;
          if (b && b.getAttribute('data-in')) setInput(b.getAttribute('data-in'));
          if (modeEl.value === 'def') modeEl.value = 'smart';
          pinQ = q; pinI = e.i;
          qEl.value = q;
          run();
          drawCard();
          return q;
        }, function () { return ''; });
      },
      // 从别的栏目回到词典时调用：清空输入框，结果区回到说明和查询历史
      reset: function () {
        clearTimeout(histTimer); histEditing = false;
        qEl.value = ''; selected = -1; run();
      }
    };
  }

  window.SIYI = window.SIYI || {};
  SIYI.DictApp = DictApp;
})();
