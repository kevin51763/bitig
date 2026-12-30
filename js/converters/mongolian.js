/* 传统蒙古文 ↔ 学术转写（输入时也可以用 sh、ch、gh 等简便写法）。
   两栏编辑器（js/editors/two-pane.js）通用的转换接口，写法见 js/converters/_template.js。 */
(function () {
  const NNBSP = ' ', MVS = '᠎';
  const mn = (() => {
    const MAP = [
      ['ng', 'ᠩ'], ['sh', 'ᠱ'], ['ch', 'ᠴ'], ['kh', 'ᠬ'], ['gh', 'ᠭ'], ['oe', 'ᠥ'], ['ue', 'ᠦ'],
      ['a', 'ᠠ'], ['e', 'ᠡ'], ['i', 'ᠢ'], ['o', 'ᠣ'], ['u', 'ᠤ'], ['ö', 'ᠥ'], ['ü', 'ᠦ'], ['v', 'ᠦ'],
      ['n', 'ᠨ'], ['b', 'ᠪ'], ['p', 'ᠫ'], ['q', 'ᠬ'], ['k', 'ᠬ'], ['h', 'ᠬ'], ['γ', 'ᠭ'], ['ɣ', 'ᠭ'], ['g', 'ᠭ'],
      ['m', 'ᠮ'], ['l', 'ᠯ'], ['s', 'ᠰ'], ['š', 'ᠱ'], ['x', 'ᠱ'], ['t', 'ᠲ'], ['d', 'ᠳ'], ['č', 'ᠴ'], ['c', 'ᠴ'],
      ['ǰ', 'ᠵ'], ['j', 'ᠵ'], ['y', 'ᠶ'], ['r', 'ᠷ'], ['w', 'ᠸ'], ['f', 'ᠹ'], ['z', 'ᠽ'], ['ē', 'ᠧ']];
    const PUNCT = { ',': '᠂', '.': '᠃', ':': '᠄', ';': '᠂' };
    function toScript(src) {
      const s = src.normalize('NFC').toLowerCase(); let out = '', i = 0;
      outer: while (i < s.length) {
        const ch = s[i];
        if (ch === "'") { i++; continue; }
        if (ch === '-') {
          const m = s.slice(i + 1).match(/^([ae])(?![a-zöüγɣčǰšē])/);
          if (m) { out += MVS + (m[1] === 'a' ? 'ᠠ' : 'ᠡ'); i += 2; continue; }
          out += NNBSP; i++; continue;
        }
        if (ch >= '0' && ch <= '9') { out += String.fromCharCode(0x1810 + (+ch)); i++; continue; }
        if (PUNCT[ch]) { out += PUNCT[ch]; i++; continue; }
        for (const [k, v] of MAP) { if (s.startsWith(k, i)) { out += v; i += k.length; continue outer; } }
        out += ch; i++;
      }
      return out;
    }
    const R = { 'ᠠ': 'a', 'ᠡ': 'e', 'ᠢ': 'i', 'ᠣ': 'o', 'ᠤ': 'u', 'ᠥ': 'ö', 'ᠦ': 'ü', 'ᠧ': 'ē',
      'ᠨ': 'n', 'ᠩ': 'ng', 'ᠪ': 'b', 'ᠫ': 'p', 'ᠮ': 'm', 'ᠯ': 'l', 'ᠰ': 's',
      'ᠱ': 'š', 'ᠲ': 't', 'ᠳ': 'd', 'ᠴ': 'č', 'ᠵ': 'ǰ', 'ᠶ': 'y', 'ᠷ': 'r',
      'ᠸ': 'w', 'ᠹ': 'f', 'ᠺ': 'k', 'ᠻ': 'kh', 'ᠼ': 'ts', 'ᠽ': 'z', 'ᠾ': 'h',
      'ᠿ': 'zr', 'ᡀ': 'lh', 'ᡁ': 'zh', 'ᡂ': 'ch' };
    const DROP = /[᠋-᠍᠏‌‍᠀]/g;
    const RPUNCT = { '᠁': '…', '᠂': ',', '᠃': '.', '᠄': ':', '᠅': '::', '᠈': ',', '᠉': '.' };
    const DIGRAPH = new Set(['ng', 'sh', 'ch', 'kh', 'gh', 'oe', 'ue']);
    const isLetter = c => c >= 'ᠠ' && c <= 'ᡂ';
    function toLatin(src) {
      const s = src.normalize('NFC').replace(DROP, ''); let out = '', i = 0;
      while (i < s.length) {
        const c = s[i];
        if (isLetter(c)) {
          let j = i; while (j < s.length && isLetter(s[j])) j++;
          const w = s.slice(i, j), back = /[ᠠᠣᠤ]/.test(w); let lw = '';
          for (const ch of w) {
            let t;
            if (ch === 'ᠬ') t = back ? 'q' : 'k';
            else if (ch === 'ᠭ') t = back ? 'γ' : 'g';
            else t = R[ch] || ch;
            if (lw && DIGRAPH.has(lw.slice(-1) + t[0])) lw += "'";
            lw += t;
          }
          out += lw; i = j; continue;
        }
        if (c === MVS || c === NNBSP) { out += '-'; i++; continue; }
        if (c >= '᠐' && c <= '᠙') { out += String(c.charCodeAt(0) - 0x1810); i++; continue; }
        if (RPUNCT[c]) { out += RPUNCT[c]; i++; continue; }
        out += c; i++;
      }
      return out;
    }
    return {
      toScript, toLatin,
      WORD: { m: /[᠐-᠙ᠠ-ᡂ᠋-᠏‌‍ ]/, l: /[0-9A-Za-zÖÜöüγɣČčǰŠšĒē'\-]/ },
      UI: {
        name: '蒙古文', lang: 'mn-Mong', eg: 'mongγol bičig'
      }
    };
  })();
  SIYI.converters.mn = mn;
})();
