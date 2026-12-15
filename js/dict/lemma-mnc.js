/* 满文动词变化形 → 原形（-mbi 形）。
   查 kadalara 时，词典把 kadalambi 排在前面，并标明“kadalara 的原形”。
   这里只按词尾推出可能的原形，词库里有没有这个词，由查询程序（js/dict/core.js）去核对，
   推错了也不要紧：词库里没有的原形不会显示。

   规则只认归并后的写法：ū 写作 u，ž 写作 r，š 仍写作 š（与 translit-mnc.js 的归并一致），
   所以下面的表里 ū 一律写 u，如 -rakū 写作 raku。

   要补规则：
     不规则动词加在 IRREGULAR 里，写成 变化形: '原形'。
     规则的词尾加在 ENDINGS 里，接在词干后面的写法，长短不拘，程序自己按长的先试。
     派生的词干（-bu-、-nu- 等）加在 DERIVED 里，见下面的说明。 */
(function (root) {
  // 不规则动词：变化形 → 原形
  var IRREGULAR = {
    bi: 'bimbi', bihe: 'bimbi', bihebi: 'bimbi', bisire: 'bimbi', bisirengge: 'bimbi', bisirele: 'bimbi',
    bici: 'bimbi', bicibe: 'bimbi', bifi: 'bimbi', bime: 'bimbi', bisu: 'bimbi', bikini: 'bimbi', bihengge: 'bimbi',
    oho: 'ombi', ohobi: 'ombi', ohode: 'ombi', ohongge: 'ombi', ojoro: 'ombi', ojorongge: 'ombi', ojoroo: 'ombi',
    ojoraku: 'ombi', ojorakungge: 'ombi', oci: 'ombi', ocibe: 'ombi', ofi: 'ombi', ome: 'ombi', okini: 'ombi', osori: 'ombi',
    jihe: 'jimbi', jihebi: 'jimbi', jidere: 'jimbi', jiderengge: 'jimbi', jideraku: 'jimbi', jio: 'jimbi', jikini: 'jimbi',
    genehe: 'genembi', genehebi: 'genembi', genere: 'genembi', gene: 'genembi', generaku: 'genembi',
    jeke: 'jembi', jekebi: 'jembi', jetere: 'jembi', jeterengge: 'jembi', jeteraku: 'jembi',
    tehe: 'tembi', tehebi: 'tembi', tere: 'tembi', teraku: 'tembi',
    baha: 'bahambi', bahabi: 'bahambi', bahara: 'bahambi', bahaci: 'bahambi', bahafi: 'bahambi', bahame: 'bahambi', bahaku: 'bahambi'
  };

  /* 规则的词尾，接在词干后面。
     形动词 -ra/-re/-ro、-ha/-he/-ho、-ka/-ke/-ko 后面还能再接 -bi、-ngge、-o 等，见下面的 PART_TAIL */
  var PART = ['ra', 're', 'ro', 'ha', 'he', 'ho', 'ka', 'ke', 'ko'];
  var PART_TAIL = ['', 'bi', 'ngge', 'nggeo', 'de', 'o', 'ku', 'kungge', 'kubi', 'kuci', 'kun', 'ci', 'bici', 'le', 'ni'];
  var ENDINGS = [
    'mbi', 'mbihe', 'mbihebi', 'mbihengge', 'mbime', 'mbifi', 'mbici', 'mbikai', 'mbini', 'mbiheni',
    'me', 'fi', 'pi', 'ci', 'cibe', 'cun',
    'hai', 'hei', 'hoi', 'tala', 'tele', 'tolo', 'nggala', 'nggele', 'nggolo',
    'ki', 'kini', 'cina', 'su', 'rahu', 'rehu', 'rohu'
  ];
  PART.forEach(function (p) { PART_TAIL.forEach(function (t) { ENDINGS.push(p + t); }); });
  ENDINGS.sort(function (a, b) { return b.length - a.length; });

  /* 派生的词干：-bu-（使动、被动）、-nu-/-ndu-（互动）、-na-/-ne-/-no-（去做）、-nji-（来做）、-ca-/-ce-/-co-（共同）。
     这些派生动词多半自己就是词头（如 kadalabumbi），所以先找派生动词本身；
     词库里没有时，才去掉派生词尾再找，如 gaibume 找不到 gaibumbi，就找 gaimbi */
  var DERIVED = ['bu', 'ndu', 'nu', 'na', 'ne', 'no', 'nji', 'ca', 'ce', 'co'];

  function push(list, w, from) { if (w !== from && list.indexOf(w) < 0) list.push(w); }

  /* 输入一个归并后的词，返回可能的原形，分三样：
       first    去掉词尾推出的原形，如 kadalara → kadalambi
       imper    把输入当作命令式（词干本身）推出的原形，如 kadala → kadalambi
       derived  去掉派生词尾后的原形，如 gaibume → gaimbi
     查询程序先用 first 和 imper，这两样在词库里一个也没有，才用 derived。
     输入本身就是词头时，不用 imper：de、juwe、ba 这类词不该推出 dembi、juwembi、bambi */
  function lemmas(w) {
    w = String(w || '').trim();
    var out = { first: [], imper: [], derived: [] };
    if (!w || w.indexOf(' ') >= 0 || /[^a-zš]/.test(w)) return out;
    if (IRREGULAR[w]) { out.first.push(IRREGULAR[w]); return out; }
    var stems = [];
    ENDINGS.forEach(function (end) {
      // 词干至少留两个字母
      if (w.length - end.length >= 2 && w.slice(-end.length) === end) stems.push(w.slice(0, -end.length));
    });
    stems.forEach(function (s) { push(out.first, s + 'mbi', w); });
    if (out.first.indexOf(w + 'mbi') < 0) push(out.imper, w + 'mbi', w);
    stems.concat([w]).forEach(function (s) {
      DERIVED.forEach(function (d) {
        var r = s.slice(0, -d.length) + 'mbi';
        if (s.length - d.length >= 2 && s.slice(-d.length) === d && out.first.indexOf(r) < 0 && out.imper.indexOf(r) < 0) push(out.derived, r, w);
      });
    });
    return out;
  }

  if (root.MNC) root.MNC.lemmas = lemmas;
  if (typeof module !== 'undefined') module.exports = { lemmas: lemmas };
})(typeof window !== 'undefined' ? window : globalThis);
