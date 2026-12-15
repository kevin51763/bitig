/* 蒙古文：栗林均词典的转写 ↔ 传统蒙古文，以及通行的学术转写。
   词典数据用栗林均的写法：G = γ，c = č，j = ǰ，S = š，O = ö，U = ü，E = ē，
   _ = 词末 a/e 前的分隔符（MVS），- = 附加成分前的窄空格（NNBSP），= 是词素分界（不写出），
   ' 是变体选择符（q' 表示写作 ᠭ 的 q），D、T 是带变体符的 d、t。
   输入时学术写法（γ č ǰ š ö ü ē，-a/-e）和栗林均写法都可以用。 */
(function (root) {
  var NNBSP = ' ', MVS = '᠎', FVS1 = '᠋', FVS2 = '᠌', FVS3 = '᠍';
  var ONE = {
    a: 'ᠠ', e: 'ᠡ', i: 'ᠢ', o: 'ᠣ', u: 'ᠤ', O: 'ᠥ', U: 'ᠦ', E: 'ᠧ',
    n: 'ᠨ', b: 'ᠪ', p: 'ᠫ', q: 'ᠬ', k: 'ᠬ', G: 'ᠭ', g: 'ᠭ',
    m: 'ᠮ', l: 'ᠯ', s: 'ᠰ', S: 'ᠱ', t: 'ᠲ', d: 'ᠳ', c: 'ᠴ', j: 'ᠵ',
    y: 'ᠶ', r: 'ᠷ', w: 'ᠸ', f: 'ᠹ', K: 'ᠺ', x: 'ᠻ', C: 'ᠼ', z: 'ᠽ',
    h: 'ᠾ', H: 'ᠾ', Q: 'ᡂ', N: 'ᠩ', A: 'ᢇ',
    D: 'ᠳ' + FVS1, T: 'ᠲ' + FVS1,
    // 学术写法
    'γ': 'ᠭ', 'ɣ': 'ᠭ', 'č': 'ᠴ', 'ǰ': 'ᠵ', 'š': 'ᠱ',
    'ö': 'ᠥ', 'ü': 'ᠦ', 'ē': 'ᠧ', v: 'ᠦ',
    '*': '‍', '+': '', '=': '',
    ',': '᠂', '.': '᠃', '!': '︕', '?': '︖'
  };
  var isLat = function (c) { return !!c && /[A-Za-zγɣčǰšöüē]/.test(c); };

  // classical 为真时按清代辞书的写法：元音后的 yi 写作 ᠢ᠋（不写 ᠶ）
  function toMongolian(src, classical) {
    var s = src.normalize('NFC'), out = '', i = 0;
    while (i < s.length) {
      var ch = s[i], nx = s[i + 1];
      if (classical && ch === 'y' && nx === 'i' && /[aeiouOUE\u00F6\u00FC\u0113]/.test(s[i - 1] || '')) {
        out += '\u1822' + FVS1; i += 2; continue;
      }
      if (s.substr(i, 3) === '(n)') { out += '(᠊ᠨ)'; i += 3; continue; }
      if (ch === 'n' && nx === 'g') { out += 'ᠩ'; i += 2; continue; }
      if (ch === '=' && nx === '_') { out += NNBSP; i += 2; continue; }
      if (ch === '_') { out += MVS; i++; continue; }
      if (ch === '-') {
        // 学术写法：词末 -a / -e 为 MVS，其余为附加成分前的窄空格
        if ((nx === 'a' || nx === 'e') && !isLat(s[i + 2]) && isLat(s[i - 1])) { out += MVS; i++; continue; }
        out += NNBSP; i++; continue;
      }
      if (ch === "'" || ch === '`') {
        var n = 1; while (s[i + n] === "'") n++;
        out += n >= 3 ? FVS3 : n === 2 ? FVS2 : FVS1; i += n; continue;
      }
      if ((ch === 'q' || ch === 'k') && nx === "'") { out += 'ᠭ'; i += 2; continue; }
      out += ONE[ch] !== undefined ? ONE[ch] : ch;
      i++;
    }
    return out;
  }

  // 栗林均写法 → 学术转写（用于显示）
  var ACAD = { G: 'γ', c: 'č', j: 'ǰ', S: 'š', O: 'ö', U: 'ü', E: 'ē',
    D: 'd', T: 't', K: 'k', x: 'kh', C: 'ts', H: 'h', Q: 'ch', N: 'ng', A: 'a' };
  function academic(s) {
    return s
      .replace(/q'/g, 'γ').replace(/k'/g, 'g')
      .replace(/=_/g, '-').replace(/_/g, '-').replace(/[=+*`]/g, '')
      .replace(/'/g, '')
      .replace(/[GcjSOUEDTKxCHQNA]/g, function (c) { return ACAD[c]; });
  }

  /* 查询用的逐字归并：学术写法与栗林均写法、q 与 k、γ 与 g、ö 与 o、ü 与 u 视为相同，去掉标点。
     š 不并入 s：栗林均写法的大写 S 和学术写法的 š 都当作 š，与小写 s 分开。
     大写的 S 要单独写在表里，并且先查原字母，否则会先变成小写 s */
  var FOLD = { '\u03B3': 'g', '\u0263': 'g', '\u010D': 'c', '\u01F0': 'j', '\u0161': '\u0161', S: '\u0161',
    '\u00F6': 'o', '\u00FC': 'u', '\u0113': 'e', q: 'k', v: 'u', x: 'k' };
  function foldChar(c) {
    var l = c.toLowerCase();
    if (FOLD[c]) return FOLD[c];
    if (FOLD[l]) return FOLD[l];
    return /[a-z ]/.test(l) ? l : '';
  }
  // 输入里的简便写法先改成学术写法：sh→š，ch→č，gh→γ
  function normInput(s) {
    return academic(s.normalize('NFC').replace(/sh/g, '\u0161').replace(/ch/g, '\u010D').replace(/gh/g, '\u03B3'));
  }

  /* 只输辅音的查询（查询程序在 js/dict/core.js）：读者分不清元音时，可以只打辅音，
     如 uračud 打 rcd，mongγol 打 mngγl。只要以元音开头的词，就打一个元音占位，打哪个都行，如 aimaγ 打 amγ。
     vowels 是归并后（foldChar 之后）的元音字母。
     skeleton 把归并后的写法变成只留辅音的写法，词头和输入都这样变过再比：
       元音之间的 y 去掉，ayimaγ 和 aimaγ 就算同一个词；
       每个词开头的元音，不论是哪个、有几个，都记作一个 V；
       其余元音全部去掉。如 aimaγ → Vmg，mongγol → mnggl。 */
  var VOWELS = 'aeiou';
  // 去掉元音之间的 y。输入带元音却查不到、改按辅音查时，排序也先这样处理（见 core.js 的 consonantFallback）
  function noY(s) { return s.replace(/([aeiou])y(?=[aeiou])/g, '$1'); }
  function skeleton(s) {
    return noY(s).replace(/(^| )[aeiou]+/g, '$1V').replace(/[aeiou]/g, '');
  }

  /* 模糊查询（词典顶栏的“模糊查询”按钮）：只比辅音，元音一概不计，词首元音可有可无，t 和 d 不分。
     fuzzyKey 把归并后的写法变成模糊查询用的写法，词头和输入都这样变过再比。如 uračud、orocut、rcud → rcd。
     nearPair：排序时哪两个辅音的差别只算半个（元音之间的差别本来就只算半个）。
     以后发现别的辅音也常弄混，照 t、d 的样子在这两处加上即可 */
  function fuzzyKey(s) { return skeleton(s).replace(/V/g, '').replace(/t/g, 'd'); }
  function nearPair(x, y) { return (x === 't' && y === 'd') || (x === 'd' && y === 't'); }

  root.MN = { toScript: toMongolian, display: academic, foldChar: foldChar, normInput: normInput, vowels: VOWELS, skeleton: skeleton, noY: noY,
    fuzzyKey: fuzzyKey, nearPair: nearPair };
  if (typeof module !== 'undefined') module.exports = { toMongolian: toMongolian, academic: academic };
})(typeof window !== 'undefined' ? window : globalThis);
