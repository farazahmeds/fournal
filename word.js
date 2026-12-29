/* ---------- WORD FILES ----------
   Turns a Word file into the text of a Fournal page. Loaded only when one is opened (File > Open) or dropped.
     Word.read(bytes, api) -> {text, left} or {err}
   .docx .docm .dotx .dotm: headings, bold, italic, underline, strikethrough, colours, highlights, links, lists,
   tables, pictures, footnotes. .rtf: the same without footnotes and highlights. .doc (Word 97 to 2003): the
   words, paragraphs, tables. What the file holds decides, not its ending: many a .doc is really one of the others.
   left: how many pictures could not come along. api: what index.html hands over
     {Sty, Web, picText, pic: async blob => id of the small picture, or ''}
   Everything happens on this device. Page size, margins, fonts, headers and footers are not kept. */
const Word = (() => {
  const MAX_OUT = 120e6, MAX_PICS = 40, WIDE = 76;
  const td = (b, enc = 'utf-8') => new TextDecoder(enc).decode(b);

  /* ---- zip ---- */
  async function inflate(b) {
    const rd = new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), out = []; let n = 0;
    for (;;) { const {done, value} = await rd.read(); if (done) break; n += value.length; if (n > MAX_OUT) { rd.cancel(); throw new Error('too big'); } out.push(value); }
    const r = new Uint8Array(n); let at = 0; for (const x of out) { r.set(x, at); at += x.length; } return r;
  }
  function unzip(u8) {
    const v = new DataView(u8.buffer, u8.byteOffset, u8.length), m = new Map(); let e = u8.length - 22;
    while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error('not a zip');
    let p = v.getUint32(e + 16, true);
    for (let i = v.getUint16(e + 10, true); i > 0 && p + 46 <= u8.length && v.getUint32(p, true) === 0x02014b50; i--) {
      const nl = v.getUint16(p + 28, true);
      m.set(td(u8.subarray(p + 46, p + 46 + nl)), {how:v.getUint16(p + 10, true), n:v.getUint32(p + 20, true), at:v.getUint32(p + 42, true)});
      p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    }
    return {has:n => m.has(n), names:() => [...m.keys()], get:async n => {
      const f = m.get(n); if (!f) return null;
      const s = f.at + 30 + v.getUint16(f.at + 26, true) + v.getUint16(f.at + 28, true), b = u8.subarray(s, s + f.n);
      return f.how === 8 ? inflate(b) : b;
    }};
  }

  /* ---- small helpers for the XML ---- */
  const kids = (e, n) => e ? [...e.children].filter(x => !n || x.localName === n) : [];
  const kid = (e, n) => e ? [...e.children].find(x => x.localName === n) || null : null;
  const at = (e, n) => { if (e) for (const a of e.attributes) if (a.localName === n) return a.value; return ''; };
  const val = (e, n) => at(kid(e, n), 'val');
  /* <w:b/> is on, <w:b w:val="0"/> is off, nothing says nothing */
  const flag = (e, n) => { const k = kid(e, n); return k ? !/^(0|false|none|off)$/.test(at(k, 'val')) : undefined; };
  const HL = {yellow:'yellow', darkYellow:'yellow', green:'green', darkGreen:'green', cyan:'blue', darkCyan:'blue', blue:'blue', darkBlue:'blue', magenta:'pink', darkMagenta:'purple', red:'red', darkRed:'red', lightGray:'gray', darkGray:'gray'};
  const MIME = {png:'image/png', jpg:'image/jpeg', jpeg:'image/jpeg', gif:'image/gif', bmp:'image/bmp', webp:'image/webp', svg:'image/svg+xml'};
  /* the colour of a word; black, white and greys are left to the look of the page */
  const colour = h => { if (!/^[0-9a-f]{6}$/i.test(h || '')) return ''; const c = [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16)); return Math.max(...c) - Math.min(...c) < 50 ? '' : h.toLowerCase(); };

  /* a background colour as the nearest of the highlights a page has */
  const mark = h => { const c = colour(h); if (!c) return ''; const [r, g, b] = [0, 2, 4].map(i => parseInt(c.substr(i, 2), 16)), M = Math.max(r, g, b), d = M - Math.min(r, g, b), u = (M === r ? (g - b) / d + 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4) % 6 * 60;
    return u < 20 || u >= 340 ? 'red' : u < 75 ? 'yellow' : u < 165 ? 'green' : u < 255 ? 'blue' : u < 290 ? 'purple' : 'pink'; };

  function number(n, f) {
    if (/Letter$/.test(f)) { const s = String.fromCharCode((n - 1) % 26 + 97).repeat(Math.ceil(n / 26)); return f[0] === 'u' ? s.toUpperCase() : s; }
    if (/Roman$/.test(f)) { let s = ''; for (const [v, r] of [[1000,'m'],[900,'cm'],[500,'d'],[400,'cd'],[100,'c'],[90,'xc'],[50,'l'],[40,'xl'],[10,'x'],[9,'ix'],[5,'v'],[4,'iv'],[1,'i']]) while (n >= v) { s += r; n -= v; } return f[0] === 'u' ? s.toUpperCase() : s; }
    return f === 'decimalZero' && n < 10 ? '0' + n : String(n);
  }

  /* ---------- .docx. Blocks: {runs, h, list, gap} a paragraph, {rows} a table, {pic} a picture ---------- */
  async function docx(zip) {
    const xml = async n => { const b = await zip.get(n); if (!b) return null; const d = new DOMParser().parseFromString(td(b), 'application/xml'); return d.getElementsByTagName('parsererror').length ? null : d.documentElement; };
    const rels = async part => { const i = part.lastIndexOf('/'), dir = part.slice(0, i + 1), m = new Map();
      for (const r of kids(await xml(dir + '_rels/' + part.slice(i + 1) + '.rels'))) { const t = at(r, 'Target'), ext = at(r, 'TargetMode') === 'External';
        m.set(at(r, 'Id'), {type:at(r, 'Type').split('/').pop(), t:ext ? t : t[0] === '/' ? t.slice(1) : (dir + t).replace(/[^\/]+\/\.\.\//g, ''), ext}); }
      return m; };
    const main = ([...(await rels('/')).values()].find(r => r.type === 'officeDocument') || {t:'word/document.xml'}).t.replace(/^\//, '');
    const doc = await xml(main); if (!doc) return null;
    const R = await rels(main), part = t => [...R.values()].find(r => r.type === t && !r.ext), load = async t => part(t) ? xml(part(t).t) : null;

    /* styles: what a paragraph or a word gets from its style, and the style that one is based on */
    const S = new Map(), st = await load('styles'); let dflt = '';
    for (const s of kids(st, 'style')) { S.set(at(s, 'styleId'), s); if (at(s, 'type') === 'paragraph' && /^(1|true)$/.test(at(s, 'default'))) dflt = at(s, 'styleId'); }
    const defs = kid(st, 'docDefaults'), dP = kid(kid(defs, 'pPrDefault'), 'pPr');
    const chain = id => { const L = []; for (let s = S.get(id); s && !L.includes(s); s = S.get(val(s, 'basedOn'))) L.push(s); return L; };
    const first = (L, f) => { for (const x of L) { const v = f(x); if (v !== undefined && v !== '' && v !== null) return v; } };
    const heads = new Map();
    const heading = id => { if (!heads.has(id)) heads.set(id, first(chain(id), s => { const n = val(s, 'name').toLowerCase(), m = /^heading (\d)/.exec(n); if (n === 'title') return 1; if (m) return Math.min(3, +m[1]); const o = val(kid(s, 'pPr'), 'outlineLvl'); return o !== '' && +o < 9 ? Math.min(3, +o + 1) : undefined; }) || 0); return heads.get(id); };

    /* lists */
    const N = new Map(), AB = new Map(), count = new Map(), nm = await load('numbering');
    for (const a of kids(nm, 'abstractNum')) AB.set(at(a, 'abstractNumId'), a);
    for (const n of kids(nm, 'num')) { const a = val(n, 'abstractNumId'), lv = new Map();
      for (const l of [...kids(AB.get(a), 'lvl'), ...kids(n, 'lvlOverride').map(o => kid(o, 'lvl')).filter(Boolean)]) lv.set(+at(l, 'ilvl'), {f:val(l, 'numFmt'), x:val(l, 'lvlText'), s:val(l, 'start') === '' ? 1 : +val(l, 'start')});
      const over = new Map(kids(n, 'lvlOverride').filter(o => kid(o, 'startOverride')).map(o => [+at(o, 'ilvl'), +val(o, 'startOverride')]));
      N.set(at(n, 'numId'), {a, lv, over}); }
    function listOf(pPrs, name) {
      const id = first(pPrs, p => val(kid(p, 'numPr'), 'numId')), n = N.get(id); if (!n) return null;
      const i = +(first(pPrs, p => val(kid(p, 'numPr'), 'ilvl')) || 0), l = n.lv.get(i); if (!l || l.f === 'none') return null;
      const key = n.over.size ? id : 'a' + n.a, c = count.get(key) || []; count.set(key, c);
      const from = k => n.over.has(k) ? n.over.get(k) : (n.lv.get(k) || {s:1}).s;
      c[i] = c[i] === undefined ? from(i) : c[i] + 1; c.length = i + 1;
      const deep = i || (+(/^list (?:bullet|number) (\d)/.exec(name) || [])[1] || 1) - 1; /* Word's own "List Bullet 2" is a list of its own, further in */
      if (l.f === 'bullet') return {i:deep, m:'•'};
      return {i:deep, m:l.x.replace(/%(\d)/g, (_, d) => number(c[d - 1] === undefined ? from(d - 1) : c[d - 1], (n.lv.get(d - 1) || l).f)).trim() || '•'};
    }

    const notes = {footnotes:await load('footnotes'), endnotes:await load('endnotes')}, asked = [];
    let left = 0, pics = 0;
    /* one paragraph's pieces: words with their looks. extra: pictures and text boxes found in it, which go after it */
    function pieces(p, extra, base, RL) {
      const runs = []; let field = [], link = '';
      const add = (t, o) => { if (t) runs.push({t, ...o, ...(link ? {l:link} : {})}); };
      const pic = id => { const r = RL.get(id), m = r && !r.ext && MIME[(r.t.split('.').pop() || '').toLowerCase()]; if (m && zip.has(r.t) && pics < MAX_PICS) { pics++; extra.push({pic:r.t, mime:m}); } else left++; };
      const drawing = e => { for (const x of e.getElementsByTagName('*')) { if (x.localName === 'blip') { const id = at(x, 'embed') || at(x, 'link'); if (id) pic(id); } else if (x.localName === 'imagedata') pic(at(x, 'id')); else if (x.localName === 'txbxContent' && !(x.parentNode.closest && [...ancestors(x, e)].some(y => y.localName === 'txbxContent'))) extra.push(...body(x, RL)); } };
      const run = r => {
        const pr = kid(r, 'rPr'), rs = val(pr, 'rStyle'), L = [pr, ...chain(rs).map(s => kid(s, 'rPr')), ...base].filter(Boolean), o = {};
        for (const [k, n] of [['b','b'],['i','i'],['s','strike']]) if (first(L, x => flag(x, n))) o[k] = 1;
        const u = first(L, x => val(x, 'u')); if (u && u !== 'none') o.u = 1;
        const c = colour(first(L, x => val(x, 'color'))); if (c) o.c = c;
        const g = HL[first(L, x => val(x, 'highlight'))] || mark(first(L, x => at(kid(x, 'shd'), 'fill'))); if (g) o.g = g;
        if (first(L, x => flag(x, 'vanish'))) return;
        for (const x of r.children) {
          const n = x.localName;
          if (n === 'fldChar') { const t = at(x, 'fldCharType'); if (t === 'begin') field.push({i:'', on:0}); else if (t === 'separate' && field.length) { const f = field[field.length - 1]; f.on = 1; const m = /HYPERLINK\s+"([^"]+)"/i.exec(f.i); if (m && !/\\l\s*$/i.test(f.i.slice(0, m.index + 11))) { f.l = link; link = m[1]; } } else if (t === 'end') { const f = field.pop(); if (f && f.l !== undefined) link = f.l; } continue; }
          if (n === 'instrText') { if (field.length) field[field.length - 1].i += x.textContent; continue; }
          if (field.some(f => !f.on)) continue;
          if (n === 't') add(x.textContent.replace(/[\r\n]+/g, ' '), o);
          else if (n === 'tab' || n === 'ptab') add('    ', o);
          else if (n === 'br' || n === 'cr') add('\n', {});
          else if (n === 'noBreakHyphen') add('-', o);
          else if (n === 'sym') { const c = parseInt(at(x, 'char'), 16) & 0xff; add(({0xa8:'☐', 0xfe:'☑', 0xfd:'☒', 0xfc:'✓', 0xfb:'✗', 0xb7:'•', 0xe0:'→', 0xdf:'←'})[c] || '•', o); }
          else if (n === 'footnoteReference' || n === 'endnoteReference') { asked.push([n === 'endnoteReference' ? 'endnotes' : 'footnotes', at(x, 'id')]); add('[' + asked.length + ']', o); }
          else if (n === 'drawing' || n === 'pict' || n === 'object') drawing(x);
          else if (n === 'AlternateContent') drawing(kid(x, 'Choice') || x);
        }
      };
      const walk = e => { for (const x of e.children) { const n = x.localName;
        if (n === 'r') run(x);
        else if (n === 'hyperlink') { const was = link, r = RL.get(at(x, 'id')); link = r && r.ext ? r.t : ''; walk(x); link = was; }
        else if (n === 'fldSimple') { const m = /HYPERLINK\s+"([^"]+)"/i.exec(at(x, 'instr')), was = link; if (m) link = m[1]; walk(x); link = was; }
        else if (n === 'sdt') walk(kid(x, 'sdtContent') || x);
        else if (n === 'oMath' || n === 'oMathPara') add([...x.getElementsByTagName('*')].filter(y => y.localName === 't').map(y => y.textContent).join(''), {});
        else if (/^(ins|smartTag|moveTo|customXml|dir|bdo)$/.test(n)) walk(x); } };
      walk(p); return runs;
    }
    function* ancestors(x, top) { for (let p = x.parentNode; p && p !== top; p = p.parentNode) yield p; }
    function para(p, RL) {
      const pr = kid(p, 'pPr'), id = val(pr, 'pStyle') || dflt, ch = chain(id), pPrs = [pr, ...ch.map(s => kid(s, 'pPr')), dP].filter(Boolean), extra = [];
      const o = first(pPrs.slice(0, 1), x => val(x, 'outlineLvl')), h = o !== undefined && +o < 9 ? Math.min(3, +o + 1) : heading(id);
      const runs = pieces(p, extra, h ? [] : ch.map(s => kid(s, 'rPr')), RL);
      const sp = n => { const v = first(pPrs, x => at(kid(x, 'spacing'), n + 'Autospacing') === '1' ? 200 : at(kid(x, 'spacing'), n)); return +v || 0; };
      return [{runs, h, list:runs.some(r => r.t.trim()) ? listOf(pPrs, val(ch[0], 'name').toLowerCase()) : null, before:sp('before'), after:sp('after')}, ...extra];
    }
    function table(t, RL) {
      const rows = [], after = [];
      const each = (e, n, f) => { for (const x of e.children) if (x.localName === n) f(x); else if (/^(sdt|sdtContent|ins|customXml)$/.test(x.localName)) each(x, n, f); };
      each(t, 'tr', tr => { const row = []; for (let i = +val(kid(tr, 'trPr'), 'gridBefore') || 0; i > 0; i--) row.push([]);
        each(tr, 'tc', tc => { const pr = kid(tc, 'tcPr'), vm = kid(pr, 'vMerge'), B = vm && at(vm, 'val') !== 'restart' ? [] : body(tc, RL);
          after.push(...B.filter(b => b.pic)); row.push(B.filter(b => !b.pic)); for (let i = (+val(pr, 'gridSpan') || 1) - 1; i > 0; i--) row.push([]); });
        if (row.length) rows.push(row); });
      return [{rows}, ...after];
    }
    function body(e, RL) {
      const out = [];
      for (const x of e.children) { const n = x.localName;
        if (n === 'p') out.push(...para(x, RL)); else if (n === 'tbl') out.push(...table(x, RL));
        else if (n === 'sdt') out.push(...body(kid(x, 'sdtContent') || x, RL)); else if (/^(ins|moveTo|customXml|sdtContent)$/.test(n)) out.push(...body(x, RL)); }
      return out;
    }
    const B = body(kid(doc, 'body') || doc, R);
    if (asked.length) {
      B.push({runs:[], after:1});
      for (let i = 0; i < asked.length && i < 2000; i++) { const [kind, id] = asked[i], n = kids(notes[kind]).find(x => at(x, 'id') === id), RL = part(kind) ? await rels(part(kind).t) : R; if (!n) continue;
        const T = body(n, RL).filter(b => b.runs); if (!T.length) continue; T[0].runs.unshift({t:'[' + (i + 1) + '] '}); if (T[0].runs[1]) T[0].runs[1].t = T[0].runs[1].t.trimStart(); B.push(...T.map(b => ({...b, before:0, after:0}))); }
    }
    for (const b of B) if (b.pic) b.pic = new Blob([await zip.get(b.pic)], {type:b.mime});
    return {B, left};
  }

  /* ---------- .rtf ---------- */
  function rtf(u8) {
    const s = td(u8, 'latin1'), B = []; let enc = 'windows-1252', bytes = [], hi = 0, left = 0, mk = '', inst = '', shot = null, pics = 0;
    const CT = (/\{\\colortbl([^}]*)\}/.exec(s) || ['', ''])[1].split(';').map(c => { const m = ['red', 'green', 'blue'].map(k => new RegExp('\\\\' + k + '(\\d+)').exec(c)); return m.every(Boolean) ? colour(m.map(x => (+x[1]).toString(16).padStart(2, '0')).join('')) : ''; });
    const SKIP = /^(fonttbl|colortbl|stylesheet|info|object|header[lrf]?|footer[lrf]?|footnote|sp|listtable|listoverridetable|revtbl|rsidtbl|generator|themedata|colorschememapping|latentstyles|datastore|xmlnstbl|mmathPr|filetbl|pgdsctbl|nonshppict|annotation|atnid|atnauthor|bkmkstart|bkmkend)$/;
    const CH = {emdash:'—', endash:'–', bullet:'•', lquote:'‘', rquote:'’', ldblquote:'“', rdblquote:'”', tab:'    ', line:'\n', emspace:' ', enspace:' '};
    let st = {uc:1}, stack = [], runs = [], cell = [], row = [], rows = null, inTbl = false;
    const flush = () => { if (!bytes.length) return; let t = ''; try { t = new TextDecoder(enc).decode(new Uint8Array(bytes)); } catch (e) { t = td(new Uint8Array(bytes), 'windows-1252'); } bytes = []; put(t); };
    const LOOK = ['b', 'i', 'u', 's', 'c', 'l'];
    const put = t => { if (st.skip || st.v || !t) return; if (st.fi) { inst += t; return; } if (st.lt) { mk += t; return; } const o = {}; for (const k of LOOK) if (st[k]) o[k] = st[k]; const l = runs[runs.length - 1]; if (l && LOOK.every(k => l[k] === o[k])) l.t += t; else runs.push({t, ...o}); };
    const endP = () => { const m = mk.trim(), p = {runs, h:st.h || 0, before:st.sb || 0, after:st.sa || 0, list:m ? {i:st.lv || 0, m:/[a-z0-9]/i.test(m) ? m : '•'} : null}; runs = []; mk = ''; if (inTbl) cell.push(p); else { if (rows) { B.push({rows}); rows = null; } B.push(p); } };
    const R = /\\([a-zA-Z]+)(-?\d+)? ?|\\'([0-9a-fA-F]{2})|\\([^a-zA-Z])|([{}])|[\r\n]+|([^\\{}\r\n]+)/g; let m, eat = 0;
    while ((m = R.exec(s))) {
      if (m[3] !== undefined) { if (eat) { eat--; continue; } if (!st.skip) bytes.push(parseInt(m[3], 16)); continue; }
      if (m[6] !== undefined) { let t = m[6]; if (st.pic) { if (shot && !st.skip) shot.x += t; continue; } if (eat) { const n = Math.min(eat, t.length); t = t.slice(n); eat -= n; } if (!t) continue; if (!st.skip) for (let i = 0; i < t.length; i++) bytes.push(t.charCodeAt(i)); continue; }
      flush();
      if (m[5] === '{') { stack.push({...st}); eat = 0; continue; }
      if (m[5] === '}') { if (st.pic && shot && !(stack[stack.length - 1] || {}).pic) { if (shot.t && pics < MAX_PICS) { pics++; const h = shot.x.replace(/[^0-9a-f]/gi, ''), b = new Uint8Array(h.length >> 1); for (let i = 0; i < b.length; i++) b[i] = parseInt(h.substr(i * 2, 2), 16); if (runs.length) endP(); if (!inTbl) B.push({pic:new Blob([b], {type:shot.t})}); else left++; } else left++; shot = null; }
        st = stack.pop() || {uc:1}; eat = 0; continue; }
      if (m[4] !== undefined) { const c = m[4]; if (c === '*') st.skip = true; else if (c === '~') put('\u00a0'); else if (c === '_') put('-'); else if (/[\\{}]/.test(c)) put(c); else if (/[\r\n]/.test(c)) endP(); continue; }
      if (!m[1]) continue;
      const w = m[1], n = m[2] === undefined ? null : +m[2], on = n !== 0;
      if (w === 'bin') { R.lastIndex += Math.max(0, n || 0); continue; }
      if (SKIP.test(w)) { st.skip = true; continue; }
      if (w === 'shppict' || w === 'fldinst') { st.skip = (stack[stack.length - 1] || {}).skip; if (w === 'fldinst') { st.fi = 1; inst = ''; } continue; }
      if (st.skip) continue;
      if (w === 'pict') { st.pic = 1; shot = {t:'', x:''}; continue; }
      if (st.pic) { if (w === 'pngblip') shot.t = 'image/png'; else if (w === 'jpegblip') shot.t = 'image/jpeg'; continue; }
      if (w === 'fldrslt') { const h = /HYPERLINK\s+"([^"]+)"/i.exec(inst); if (h) st.l = h[1]; continue; }
      if (w === 'listtext' || w === 'pntext') { st.lt = 1; mk = ''; continue; }
      if (w === 'ilvl') st.lv = n; else if (w === 'outlinelevel') st.h = n < 9 ? Math.min(3, n + 1) : 0; else if (w === 'cf') st.c = CT[n || 0] || '';
      else if (w === 'ansicpg') { if (n) enc = n === 65001 ? 'utf-8' : n === 932 ? 'shift_jis' : n === 936 ? 'gbk' : n === 949 ? 'euc-kr' : n === 950 ? 'big5' : 'windows-' + n; }
      else if (w === 'uc') st.uc = n || 0;
      else if (w === 'u') { const c = (n + 65536) % 65536; if (c >= 0xd800 && c < 0xdc00) hi = c; else { put(hi && c >= 0xdc00 && c < 0xe000 ? String.fromCharCode(hi, c) : String.fromCharCode(c)); hi = 0; } eat = st.uc; }
      else if (w === 'b' || w === 'i') st[w] = on; else if (w === 'strike') st.s = on; else if (w === 'ul') st.u = on; else if (w === 'ulnone') st.u = false; else if (w === 'v') st.v = on;
      else if (w === 'plain') { st.b = st.i = st.u = st.s = st.v = false; st.c = ''; }
      else if (w === 'pard') { inTbl = false; st.sa = st.sb = st.h = st.lv = 0; } else if (w === 'intbl') inTbl = true; else if (w === 'sa') st.sa = n; else if (w === 'sb') st.sb = n;
      else if (w === 'par' || w === 'sect' || w === 'page') endP();
      else if (w === 'cell') { inTbl = true; endP(); row.push(cell); cell = []; }
      else if (w === 'row') { (rows = rows || []).push(row); row = []; }
      else if (CH[w]) put(CH[w]);
    }
    flush(); if (runs.length) { inTbl = false; endP(); } if (rows) B.push({rows});
    return {B, left};
  }

  /* ---------- .doc: a small file system (CFB) with the words in pieces ---------- */
  function cfb(u8) {
    const v = new DataView(u8.buffer, u8.byteOffset, u8.length), sz = 1 << v.getUint16(30, true), ms = 1 << v.getUint16(32, true), END = 0xfffffff0;
    const sec = i => u8.subarray((i + 1) * sz, (i + 2) * sz), u32 = (b, i) => b[i] | b[i + 1] << 8 | b[i + 2] << 16 | b[i + 3] * 16777216;
    const dif = []; for (let i = 0; i < 109; i++) dif.push(v.getUint32(76 + i * 4, true));
    for (let d = v.getUint32(68, true), n = 0; d < END && n < 1000; n++) { const b = sec(d); for (let i = 0; i < sz / 4 - 1; i++) dif.push(u32(b, i * 4)); d = u32(b, sz - 4); }
    const fat = []; for (const d of dif) if (d < END) { const b = sec(d); for (let i = 0; i + 4 <= b.length; i += 4) fat.push(u32(b, i)); }
    const join = (get, F, i, size) => { const L = []; let n = 0; const seen = new Set(); while (i < END && !seen.has(i) && (size === undefined || n < size)) { seen.add(i); const b = get(i); L.push(b); n += b.length; i = F[i]; if (i === undefined) break; } const r = new Uint8Array(n); let a = 0; for (const b of L) { r.set(b, a); a += b.length; } return size === undefined ? r : r.subarray(0, size); };
    const dir = join(sec, fat, v.getUint32(48, true)), D = new Map(); let root = null;
    for (let i = 0; i + 128 <= dir.length; i += 128) { const nl = dir[i + 64] | dir[i + 65] << 8, e = {t:dir[i + 66], s:u32(dir, i + 116), n:u32(dir, i + 120)}; if (!e.t || nl < 2) continue; const name = td(dir.subarray(i, i + nl - 2), 'utf-16le'); if (e.t === 5) root = e; else if (!D.has(name)) D.set(name, e); }
    const mini = root ? join(sec, fat, root.s, root.n) : new Uint8Array(0), mf = []; { const b = join(sec, fat, v.getUint32(60, true)); for (let i = 0; i + 4 <= b.length; i += 4) mf.push(u32(b, i)); }
    return {has:n => D.has(n), get:n => { const e = D.get(n); return !e ? null : e.n < v.getUint32(56, true) ? join(i => mini.subarray(i * ms, (i + 1) * ms), mf, e.s, e.n) : join(sec, fat, e.s, e.n); }};
  }
  function doc(fs) {
    const w = fs.get('WordDocument'), v = new DataView(w.buffer, w.byteOffset, w.length), fl = v.getUint16(10, true);
    if (![0xa5ec, 0xa5dc].includes(v.getUint16(0, true))) return null;
    if (fl & 0x100) return {locked:1};
    const old = v.getUint16(2, true) < 0xc0; let s = ''; /* Word 6 and 95: the words lie in one piece */
    if (old) { if (fl & 4) return null; s = td(w.subarray(v.getUint32(0x18, true), v.getUint32(0x1c, true)), 'windows-1252').slice(0, v.getUint32(0x34, true)); }
    else {
    const T = fs.get(fl & 0x200 ? '1Table' : '0Table'); if (!T) return null;
    const t = new DataView(T.buffer, T.byteOffset, T.length), total = v.getUint32(0x4c, true); let p = v.getUint32(0x1a2, true); const end = p + v.getUint32(0x1a6, true);
    while (p < end && t.getUint8(p) === 1) p += 3 + t.getUint16(p + 1, true);
    if (t.getUint8(p) !== 2) return null;
    const n = (t.getUint32(p + 1, true) - 4) / 12; p += 5;
    for (let i = 0; i < n && s.length < total; i++) { const c = t.getUint32(p + i * 4, true), len = t.getUint32(p + i * 4 + 4, true) - c, f = t.getUint32(p + (n + 1) * 4 + i * 8 + 2, true), one = f & 0x40000000, o = one ? (f & 0x3fffffff) / 2 : f; s += td(w.subarray(o, o + len * (one ? 1 : 2)), one ? 'windows-1252' : 'utf-16le'); }
    s = s.slice(0, total); }
    let left = 0, out = '', L = [];
    for (const ch of s) { /* fields: what they show, not what makes them */
      if (ch === '\x13') L.push(0); else if (ch === '\x14') { if (L.length) L[L.length - 1] = 1; } else if (ch === '\x15') L.pop();
      else if (L.includes(0)) continue; else if (ch === '\x01' || ch === '\x08') { left++; out += '\x01'; } else out += ch; }
    out = out.replace(/\x0b/g, '\n').replace(/\x0c/g, '\r').replace(/\x1e/g, '-').replace(/[\x1f\x02\x05]/g, '').replace(/\t/g, '    ');
    const B = [], P = t => { const w = t.replace(/\x01/g, ''); return {runs:w ? [{t:w}] : [], shot:w !== t, before:0, after:0, list:null}; };
    /* a cell ends with \x07 and so does a row, with nothing before it: the row length is the one that fits everywhere */
    const seg = out.split('\x07'); const cells = [];
    const table = () => { if (!cells.length) return; const N = cells.length; let c = 0;
      for (let k = 1; k < N && k <= 63 && !c; k++) if (N % (k + 1) === 0) { let ok = true; for (let i = k; i < N && ok; i += k + 1) ok = !cells[i]; if (ok) c = k; }
      if (c) { const rows = []; for (let i = 0; i < N; i += c + 1) rows.push(cells.slice(i, i + c).map(x => x.split('\r').map(P))); B.push({rows}); } else for (const x of cells) if (x.trim()) B.push(P(x.replace(/\r/g, ' '))); cells.length = 0; };
    seg.forEach((x, i) => { const last = i === seg.length - 1; if (last) { table(); x.split('\r').forEach(y => B.push(P(y))); return; }
      /* words before a table end with a paragraph mark of their own; its first cell comes after that */
      const cut = cells.length ? -1 : x.lastIndexOf('\r'), tail = cells.length && cells[cells.length - 1] === '' && x.includes('\r');
      if (cut >= 0) { x.slice(0, cut).split('\r').forEach(y => B.push(P(y))); cells.push(x.slice(cut + 1)); }
      else if (tail) { const k = x.lastIndexOf('\r'); table(); x.slice(0, k).split('\r').forEach(y => B.push(P(y))); cells.push(x.slice(k + 1)); }
      else cells.push(x); });
    while (B.length && B[B.length - 1].runs && !B[B.length - 1].runs.length) B.pop();
    /* no empty lines anywhere: the space was in the style, so whole paragraphs get one (short lines are a list or an address) */
    if (!B.some(b => b.runs && !b.runs.length && !b.shot)) B.forEach((b, i) => { const long = x => x && x.runs && x.runs[0] && x.runs[0].t.length > 60; if (long(b) || long(B[i + 1])) b.after = 1; });
    return {B, left};
  }

  /* ---------- blocks into the text of a page ---------- */
  async function write({B, left}, {Sty, Web, picText, pic}) {
    /* a page has one mark for a word at a time, on one line, hugging it */
    const MK = [['b', '**', /[*]/], ['i', '*', /[*]/], ['u', '__', /_/], ['s', '~~', /~/]];
    const words = (runs, plain) => {
      const L = []; for (const r of runs) { const k = MK.find(([k]) => r[k] && !r.l), x = {t:r.t, m:plain || !k ? '' : k[0], c:r.l ? '' : r.c || '', g:r.g || '', l:r.l && Web.norm(r.l) || ''}, p = L[L.length - 1]; if (p && ['m', 'c', 'g', 'l'].every(q => p[q] === x[q])) p.t += x.t; else L.push(x); }
      return L.map(x => x.t.split('\n').map(t => {
        const a = /^\s*/.exec(t)[0], w = t.trim(), z = t.slice(a.length + w.length); if (!w) return t;
        const k = MK.find(k => k[0] === x.m); let s = k && !k[2].test(w) ? k[1] + w + k[1] : w;
        if (x.c) s = Sty.open('c', x.c) + s + Sty.close('c'); if (x.g) s = Sty.open('g', x.g) + s + Sty.close('g'); if (x.l) s = Sty.open('l', encodeURIComponent(x.l)) + s + Sty.close('l');
        return a + s + z; }).join('\n')).join('');
    };
    const cellText = c => c.map(b => b.rows ? b.rows.map(r => r.map(cellText).join(' ')).join(' ') : (b.list ? b.list.m + ' ' : '') + b.runs.map(r => r.t).join('')).map(t => t.replace(/\s+/g, ' ').trim()).filter(Boolean).join(' / ').replace(/[│┃]/g, '|');
    /* a table as Fournal draws it; words that do not fit a column go on in the next row */
    function table(rows) {
      const T = rows.map(r => r.map(cellText)), n = Math.max(...T.map(r => r.length)); for (const r of T) while (r.length < n) r.push('');
      const keep = [...Array(n).keys()].filter(c => T.some(r => r[c])); if (!keep.length) return '';
      const X = T.map(r => keep.map(c => r[c])).filter(r => r.some(Boolean)), w = keep.map((_, c) => Math.max(3, ...X.map(r => r[c].length)));
      if (w.length === 1 || w.length > 18) return X.map(r => r.filter(Boolean).join('  ')).join('\n');
      const room = Math.max(w.length * 3, WIDE - w.length * 3 - 1); while (w.reduce((a, b) => a + b, 0) > room) w[w.indexOf(Math.max(...w))]--;
      const wrap = (t, k) => { const L = []; let l = ''; for (let x of t.split(' ')) { while (x.length > k) { if (l) { L.push(l); l = ''; } L.push(x.slice(0, k)); x = x.slice(k); } if (l && l.length + 1 + x.length > k) { L.push(l); l = x; } else l = l ? l + ' ' + x : x; } if (l || !L.length) L.push(l); return L; };
      const edge = (a, b, c) => a + w.map(k => '─'.repeat(k + 2)).join(b) + c, out = [edge('┌', '┬', '┐')];
      X.forEach((r, i) => { const C = r.map((t, c) => wrap(t, w[c])); for (let k = 0; k < Math.max(...C.map(c => c.length)); k++) out.push('│' + C.map((c, j) => ' ' + (c[k] || '').padEnd(w[j]) + ' ').join('│') + '│'); if (!i && X.length > 1) out.push(edge('├', '┼', '┤')); });
      return out.concat(edge('└', '┴', '┘')).join('\n');
    }
    let out = '', prev = null;
    for (const b of B) {
      let t = '', solo = false;
      if (b.pic) { const id = await pic(b.pic).catch(() => ''); if (!id) { left++; continue; } t = picText(id); solo = true; }
      else if (b.rows) { t = table(b.rows); solo = true; if (!t) continue; }
      else { t = words(b.runs, !!b.h).replace(/[ \u00a0]+$/gm, ''); if (b.h && t.trim()) { t = t.replace(/\n+/g, ' ').trim(); t = Sty.open('h', String(b.h)) + t; solo = true; } else if (b.list) t = '  '.repeat(b.list.i) + b.list.m + ' ' + t.trimStart(); }
      if (!t.trim()) { if (prev) prev.gap = true; continue; }
      if (prev) out += solo || prev.solo || prev.gap || !!prev.list !== !!b.list || b.list && !b.list.i && !prev.list.i && (b.list.m === '•') !== (prev.list.m === '•') || !b.list && prev.after + (b.before || 0) > 0 ? '\n\n' : '\n';
      out += t; prev = {solo, list:b.list, after:b.after || 0, gap:false};
    }
    return {text:out, left};
  }

  async function read(u8, api) {
    const bad = {err:'it could not be read as a Word file.'}; let r = null;
    try {
      const h = td(u8.subarray(0, 8), 'latin1');
      if (h.startsWith('PK')) { const z = unzip(u8); if (!z.names().some(n => /^word\//i.test(n)) && !z.has('[Content_Types].xml')) return bad; r = await docx(z); }
      else if (/^\s*{\\rtf/.test(h)) r = rtf(u8);
      else if (h.startsWith('\xd0\xcf\x11\xe0')) { const f = cfb(u8); if (f.has('EncryptedPackage')) return {err:'it has a password. Open it in Word and save a copy without one.'}; if (!f.has('WordDocument')) return bad; r = doc(f); if (r && r.locked) return {err:'it has a password. Open it in Word and save a copy without one.'}; if (!r) return {err:'it is from a very old Word, in a form this cannot read. Open it in Word and save it as .docx.'}; }
      if (!r) return bad;
      return await write(r, api);
    } catch (e) { console.error('word file:', e); return bad; }
  }
  return {read};
})();
