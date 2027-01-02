/* ---------- POWERPOINT FILES ----------
   Turns a Fournal page into a PowerPoint file (.pptx). Loaded only when one is exported (File > Export > PowerPoint).
     Slides.page(text, o) -> {blob, n}   one slide a page: words, tables, lists and signatures stay things one can edit there
     Slides.pdf(doc, o)   -> {blob, n}   an opened PDF (a pdf.js document): a picture of each page, since a PDF keeps no paragraphs
   Everything happens on this device. What index.html hands over is listed at each of the two.
   Sizes are in points (1/72 inch); PowerPoint counts 12700 to a point (E below). */
const Slides = (() => {
  const E = pt => Math.round(pt * 12700), MIN = 72, MAX = 4032; /* the smallest and largest side PowerPoint takes */
  const x = s => String(s).replace(/[^\t\n\r\u{20}-\u{D7FF}\u{E000}-\u{FFFD}\u{10000}-\u{10FFFF}]/gu, '').replace(/[&<>"]/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;'})[c]);
  const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
  const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/';

  /* ---- zip ---- */
  const CRC = (() => { const T = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; T[i] = c; } return T; })();
  const crc = b => { let c = -1; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
  async function deflate(b) {
    try { return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()); } catch (e) { return null; } /* an older browser: kept as it is */
  }
  async function zip(files) {
    const te = new TextEncoder(), out = [], dir = []; let at = 0;
    for (const [name, data] of files) {
      const n = te.encode(name), text = typeof data === 'string', raw = text ? te.encode(data) : data, small = text ? await deflate(raw) : null, b = small || raw;
      const h = new DataView(new ArrayBuffer(26)); /* what both headers of a file share, then how long its name is */
      [[0, 20], [2, 0x800], [4, small ? 8 : 0], [6, 0], [8, 0x21]].forEach(([o, v]) => h.setUint16(o, v, true));
      [[10, crc(raw)], [14, b.length], [18, raw.length]].forEach(([o, v]) => h.setUint32(o, v, true)); h.setUint16(22, n.length, true);
      const H = new Uint8Array(h.buffer), tail = new DataView(new ArrayBuffer(14)); tail.setUint32(10, at, true);
      out.push(new Uint8Array([80, 75, 3, 4]), H, n, b); dir.push(new Uint8Array([80, 75, 1, 2, 20, 0]), H, new Uint8Array(tail.buffer).subarray(0, 14), n); at += 30 + n.length + b.length;
    }
    const size = dir.reduce((s, b) => s + b.length, 0), e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, at, true);
    return new Blob([...out, ...dir, e], {type:'application/vnd.openxmlformats-officedocument.presentationml.presentation'});
  }

  /* ---- the parts every presentation has ---- */
  const rels = L => HEAD + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + L.map(([id, type, to, out]) => '<Relationship Id="' + id + '" Type="' + (/^http/.test(type) ? type : REL + type) + '" Target="' + x(to) + '"' + (out ? ' TargetMode="External"' : '') + '/>').join('') + '</Relationships>';
  const GROUP = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
  const xfrm = (X, Y, W, H, t = 'a') => '<' + t + ':xfrm><a:off x="' + E(X) + '" y="' + E(Y) + '"/><a:ext cx="' + E(W) + '" cy="' + E(H) + '"/></' + t + ':xfrm>';
  const solid = c => '<a:solidFill><a:srgbClr val="' + c.replace('#', '').toUpperCase() + '"/></a:solidFill>';
  const titleAt = (w, h) => '<p:sp><p:nvSpPr><p:cNvPr id="2" name="Title"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:spPr>' + xfrm(w * .07, h * .07, w * .86, h * .12) + '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr anchor="t"/><a:lstStyle/><a:p><a:r><a:rPr lang="en-GB"/><a:t>Title</a:t></a:r></a:p></p:txBody></p:sp>';
  function theme() {
    const ph = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>', c = (n, v) => '<a:' + n + '><a:srgbClr val="' + v + '"/></a:' + n + '>', f = n => '<a:' + n + '><a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/></a:' + n + '>', ln = w => '<a:ln w="' + w + '">' + ph + '<a:prstDash val="solid"/></a:ln>', none = '<a:effectStyle><a:effectLst/></a:effectStyle>';
    return HEAD + '<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Fournal"><a:themeElements><a:clrScheme name="Fournal">' + c('dk1', '121212') + c('lt1', 'FFFFFF') + c('dk2', '3A3A3A') + c('lt2', 'EEEDEB')
      + ['337EA9', 'D9730D', '448361', '9065B0', 'D44C47', 'B8862B'].map((v, i) => c('accent' + (i + 1), v)).join('') + c('hlink', '337EA9') + c('folHlink', '9065B0') + '</a:clrScheme><a:fontScheme name="Fournal">' + f('majorFont') + f('minorFont')
      + '</a:fontScheme><a:fmtScheme name="Fournal"><a:fillStyleLst>' + ph.repeat(3) + '</a:fillStyleLst><a:lnStyleLst>' + ln(6350) + ln(12700) + ln(19050) + '</a:lnStyleLst><a:effectStyleLst>' + none.repeat(3) + '</a:effectStyleLst><a:bgFillStyleLst>' + ph.repeat(3) + '</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>';
  }
  function master(w, h) {
    const lv = (i, sz) => '<a:lvl' + i + 'pPr marL="0" indent="0" algn="l"><a:buNone/><a:defRPr sz="' + sz + '"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mn-lt"/><a:ea typeface="+mn-ea"/><a:cs typeface="+mn-cs"/></a:defRPr></a:lvl' + i + 'pPr>', all = sz => [1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => lv(i, sz)).join('');
    return HEAD + '<p:sldMaster ' + NS + '><p:cSld><p:bg><p:bgPr><a:solidFill><a:schemeClr val="bg1"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree>' + GROUP + titleAt(w, h) + '</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle>' + lv(1, 2400) + '</p:titleStyle><p:bodyStyle>' + all(1400) + '</p:bodyStyle><p:otherStyle>' + all(1400) + '</p:otherStyle></p:txStyles></p:sldMaster>';
  }
  /* S: for each slide {xml, rels: [[id, type, target, outside]]}; media: [[file name, bytes]] */
  function pack(w, h, S, media, title) {
    const T = 'application/vnd.openxmlformats-officedocument.', now = new Date().toISOString().slice(0, 19) + 'Z', P = 'http://schemas.openxmlformats.org/package/2006/';
    return zip([
      ['[Content_Types].xml', HEAD + '<Types xmlns="' + P + 'content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpg" ContentType="image/jpeg"/>'
        + [['ppt/presentation', 'presentationml.presentation.main'], ['ppt/slideMasters/slideMaster1', 'presentationml.slideMaster'], ['ppt/slideLayouts/slideLayout1', 'presentationml.slideLayout'], ['ppt/theme/theme1', 'theme'], ...S.map((_, i) => ['ppt/slides/slide' + (i + 1), 'presentationml.slide']), ['docProps/app', 'extended-properties']].map(([p, t]) => '<Override PartName="/' + p + '.xml" ContentType="' + T + t + '+xml"/>').join('')
        + '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>'],
      ['_rels/.rels', rels([['rId1', 'officeDocument', 'ppt/presentation.xml'], ['rId2', P + 'relationships/metadata/core-properties', 'docProps/core.xml'], ['rId3', 'extended-properties', 'docProps/app.xml']])],
      ['docProps/core.xml', HEAD + '<cp:coreProperties xmlns:cp="' + P + 'metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>' + x(title) + '</dc:title><dcterms:created xsi:type="dcterms:W3CDTF">' + now + '</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">' + now + '</dcterms:modified></cp:coreProperties>'],
      ['docProps/app.xml', HEAD + '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Fournal</Application><Slides>' + S.length + '</Slides></Properties>'],
      ['ppt/presentation.xml', HEAD + '<p:presentation ' + NS + '><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>' + S.map((_, i) => '<p:sldId id="' + (256 + i) + '" r:id="rId' + (i + 3) + '"/>').join('') + '</p:sldIdLst><p:sldSz cx="' + E(w) + '" cy="' + E(h) + '"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>'],
      ['ppt/_rels/presentation.xml.rels', rels([['rId1', 'slideMaster', 'slideMasters/slideMaster1.xml'], ['rId2', 'theme', 'theme/theme1.xml'], ...S.map((_, i) => ['rId' + (i + 3), 'slide', 'slides/slide' + (i + 1) + '.xml'])])],
      ['ppt/theme/theme1.xml', theme()],
      ['ppt/slideMasters/slideMaster1.xml', master(w, h)],
      ['ppt/slideMasters/_rels/slideMaster1.xml.rels', rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ['rId2', 'theme', '../theme/theme1.xml']])],
      ['ppt/slideLayouts/slideLayout1.xml', HEAD + '<p:sldLayout ' + NS + ' type="titleOnly" preserve="1"><p:cSld name="Title Only"><p:spTree>' + GROUP + titleAt(w, h) + '</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>'],
      ['ppt/slideLayouts/_rels/slideLayout1.xml.rels', rels([['rId1', 'slideMaster', '../slideMasters/slideMaster1.xml']])],
      ...S.flatMap((s, i) => [
        ['ppt/slides/slide' + (i + 1) + '.xml', HEAD + '<p:sld ' + NS + '><p:cSld><p:spTree>' + GROUP + s.xml + '</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>'],
        ['ppt/slides/_rels/slide' + (i + 1) + '.xml.rels', rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ...s.rels])]]),
      ...media.map(([n, b]) => ['ppt/media/' + n, b])]);
  }
  /* what is put on a slide. id: a number of its own there */
  const picture = (id, rid, X, Y, W, H, say) => '<p:pic><p:nvPicPr><p:cNvPr id="' + id + '" name="Picture ' + id + '" descr="' + x(say) + '"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="' + rid + '"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>' + xfrm(X, Y, W, H) + '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>';
  const textBox = (id, X, Y, W, H, paras, {title, fill, pad = 0} = {}) => '<p:sp><p:nvSpPr><p:cNvPr id="' + id + '" name="' + (title ? 'Title' : 'Text') + ' ' + id + '"/>' + (title ? '<p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="title"/></p:nvPr>' : '<p:cNvSpPr txBox="1"/><p:nvPr/>') + '</p:nvSpPr><p:spPr>' + xfrm(X, Y, W, H) + '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>' + (fill ? solid(fill) : '<a:noFill/>') + '</p:spPr><p:txBody><a:bodyPr wrap="square" ' + ['l', 't', 'r', 'b'].map(s => s + 'Ins="' + E(pad) + '"').join(' ') + ' anchor="t"><a:noAutofit/></a:bodyPr><a:lstStyle/>' + paras + '</p:txBody></p:sp>';

  /* ---------- a page ----------
     o: {name, head (a day's date, small at the top of each slide, or ''), breaks (where each page starts, or null: worked out here), signs (signatures), code (a code page),
         grid: {w, h, mx, my, fs, rows, cols} the slide, its margins, the size of the writing and how much a page of it holds,
         parts (the text in pieces with their styles), blocks (code blocks), pics (pictures: {s, e, pos, K, wrap, h}), pic: async id => {w, h, data: JPEG} or null,
         Sty, chip (a label's colour), ops, signColor, fonts: {s, sb} (how wide the letters of Arial are)} */
  const MONO = 'Courier New', FONT = {sans:'Arial', serif:'Georgia', display:'Georgia', round:'Trebuchet MS', hand:'Comic Sans MS', mono:MONO, type:MONO, dos:MONO};
  const LH = 1.32, BIG = [1, 1.55, 1.3, 1.13], BOX = /[┌┐└┘├┤┬┴┼─│]/, GAP = '⠀', DIM = '8C8C8C';
  const str = L => L.map(c => c.ch).join(''), isBold = st => /\bb\b|\bsh[1-3]\b/.test(st);

  /* the text as lines of characters, each with its style, link and place in the text */
  function linesOf(text, o) {
    const lines = []; let L = {a:0, c:[]}, at = 0, url = '';
    for (const [t, c0] of o.parts) {
      if (t === o.Sty.BRK) L.brk = true; /* the next line starts a page */
      const st = c0 || '', to = /\blnk\b/.test(st) ? url : '', hid = /\bzm\b/.test(st); url = o.Sty.href(t, url);
      for (const ch of t) {
        if (ch === '\n') { lines.push(L); L = {a:at + 1, c:[]}; }
        else if (!hid) for (const q of ch === '\t' ? '    ' : ch) L.c.push({ch:ch === '\t' ? q : ch, st, to, o:at});
        at += ch.length;
      }
    }
    lines.push(L); let pi = 0, bi = 0;
    for (const l of lines) {
      while (pi < o.pics.length && o.pics[pi].e < l.a) pi++; while (bi < o.blocks.length && o.blocks[bi].e < l.a) bi++;
      const p = o.pics[pi], b = o.blocks[bi];
      if (p && l.a >= p.s) l.pic = p; else if (o.code) l.code = o; else if (b && l.a >= b.s) { l.code = b; l.fence = l.a === b.s || l.a >= b.cs; }
      else if (l.c.length && /[┌│├└]/.test(l.c[0].ch)) l.table = true;
      else { const h = /\bsh([1-3])\b/.exec(l.c.length ? l.c[0].st : ''); if (h) l.h = +h[1]; else if (/^# \S/.test(str(l.c.slice(0, 3)))) { l.h = 1; l.c = l.c.slice(2); } }
    }
    return lines;
  }
  /* where the pages start, when the page is not laid out on screen: as it would be there, counted in columns and rows */
  function breaksOf(lines, {rows:k, cols}) {
    const R = []; let g = 0, was = null, brk = false;
    for (const l of lines) {
      const own = l.pic || l.code || (l.table ? 'table' : null); if (own !== was) { g++; was = own; } const id = own ? g : 0;
      let i = 0; const n = l.c.length;
      do { let e = Math.min(n, i + cols); if (e < n && l.c[e].ch !== ' ') { let j = e; while (j > i && l.c[j - 1].ch !== ' ') j--; if (j > i) e = j; } while (e < n && l.c[e].ch === ' ') e++;
        R.push({o:i ? l.c[i].o : l.a, g:id, h:l.h, brk}); brk = false; i = e; } while (i < n);
      brk = l.brk;
    }
    const out = [0];
    for (let at = 0;;) {
      let e = at + 1; while (e < R.length && !R[e].brk && e - at <= k) e++;
      if (e < R.length && R[e].brk && e - at <= k) { out.push(R[e].o); at = e; continue; }
      if (R.length - at <= k) break;
      e = at + k; const id = R[e].g;
      if (id && R[e - 1].g === id) { let s = e; while (s > at && R[s - 1].g === id) s--; let z = e; while (z < R.length && R[z].g === id) z++; if (s > at && z - s <= k) e = s; }
      if (R[e - 1].h && e - 1 > at) e--;
      out.push(R[e].o); at = e;
    }
    return out;
  }

  async function page(text, o) {
    const {grid:G, Sty} = o, W = G.w - 2 * G.mx, H = G.h - 2 * G.my, lines = linesOf(text, o);
    /* how wide a letter is, in parts of its size */
    const em = (c, mono, bold) => { const f = Sty.info(c.st) || {}, F = f.k || mono ? MONO : FONT[f.f] || 'Arial'; if (F === MONO) return .6;
      const T = bold ? o.fonts.sb : o.fonts.s, cp = c.ch.codePointAt(0), g = T.map.get(cp); return (g ? T.adv(g) : cp > 0x2E7F ? 1 : .6) * (F === 'Arial' ? 1 : 1.08); };
    /* how many rows a paragraph takes */
    function rowsIn(L, size, w, mono) {
      let n = 1, at = 0, word = 0;
      for (const c of L) { const d = em(c, mono, isBold(c.st)) * size; if (c.ch === ' ') { at += word + d; word = 0; continue; } word += d; if (at + word > w && at) { n++; at = 0; } while (word > w) { n++; word -= w; } }
      return n;
    }
    /* words -> the runs of a paragraph */
    function runs(L, size, R, {mono, bold} = {}) {
      let s = '';
      for (let i = 0; i < L.length;) {
        let j = i; while (j < L.length && L[j].st === L[i].st && L[j].to === L[i].to) j++;
        const {st, to} = L[i], f = Sty.info(st) || {}, tag = /\btag\b/.test(st), t = str(L.slice(i, j)); i = j;
        const col = (tag ? '#000000' : f.c ? Sty.color(f.c, false, true) : f.k ? '#c4443d' : '') || (/\blnk\b/.test(st) ? '#337ea9' : /\bmk\b|\bccom\b/.test(st) ? DIM : '121212'), hl = tag ? o.chip(t) : f.g ? Sty.color(f.g, true, true) : f.k ? '#eeedeb' : '', F = mono || f.k ? MONO : FONT[f.f] || 'Arial';
        let rid = ''; if (to) { const k = R.find(r => r[1] === 'hyperlink' && r[2] === to); rid = k ? k[0] : 'rId' + (R.length + 2); if (!k) R.push([rid, 'hyperlink', to, 1]); }
        s += '<a:r><a:rPr lang="en-GB" sz="' + Math.max(100, Math.round(size * 100)) + '"' + (bold || isBold(st) ? ' b="1"' : ' b="0"') + (/\bi\b/.test(st) ? ' i="1"' : '') + (/\bu\b/.test(st) ? ' u="sng"' : '') + (/\bs\b/.test(st) ? ' strike="sngStrike"' : '') + ' dirty="0">' + solid(col) + (hl ? '<a:highlight><a:srgbClr val="' + hl.slice(1).toUpperCase() + '"/></a:highlight>' : '') + '<a:latin typeface="' + F + '"/><a:cs typeface="' + F + '"/>' + (rid ? '<a:hlinkClick r:id="' + rid + '"/>' : '') + '</a:rPr><a:t>' + x(t) + '</a:t></a:r>';
      }
      return s;
    }
    const para = (inner, size, pPr = '', bu = '') => '<a:p><a:pPr' + pPr + '><a:lnSpc><a:spcPts val="' + Math.round(size * LH * 100) + '"/></a:lnSpc><a:spcBef><a:spcPts val="0"/></a:spcBef>' + (bu || '<a:buNone/>') + '</a:pPr>' + inner + (inner ? '' : '<a:endParaRPr lang="en-GB" sz="' + Math.round(size * 100) + '" dirty="0"/>') + '</a:p>';
    /* a line of writing: {n rows, size, xml}; its bullet or number becomes one PowerPoint knows */
    function line(l, fs, w, R) {
      const size = fs * (BIG[l.h] || 1), mono = l.c.some(c => BOX.test(c.ch)), m = mono || l.h ? null : /^( *)(• |(\d{1,3})\. )(?=\S)/.exec(str(l.c));
      if (!m) return {n:rowsIn(l.c, size, w, mono), size, xml:para(runs(l.c, size, R, {mono}), size)};
      const hang = (m[3] ? 1.6 + .5 * (m[3].length - 1) : 1.2) * size, left = hang + m[1].length * .6 * size, L = l.c.slice(m[0].length);
      return {n:rowsIn(L, size, w - left, false), size, xml:para(runs(L, size, R), size, ' marL="' + E(left) + '" indent="' + -E(hang) + '"', m[3] ? '<a:buFont typeface="+mj-lt"/><a:buAutoNum type="arabicPeriod" startAt="' + Math.max(1, +m[3]) + '"/>' : '<a:buFont typeface="Arial"/><a:buChar char="•"/>')};
    }
    const cellsOf = L => { const out = [[]]; for (const c of L.slice(1)) if (c.ch === '│') out.push([]); else out[out.length - 1].push(c); if (!str(out[out.length - 1]).trim()) out.pop();
      return out.map(C => { let a = 0, b = C.length; while (a < b && C[a].ch === ' ') a++; while (b > a && C[b - 1].ch === ' ') b--; return C.slice(a, b); }); };
    function table(id, T, head, fs, Y, R) {
      const n = Math.max(1, ...T.map(r => r.length)), px = fs * .5, py = fs * .28, bold = i => head && !i;
      let w = [...Array(n)].map((_, c) => Math.max(fs * 2, ...T.map((r, i) => (r[c] || []).reduce((s, q) => s + em(q, false, bold(i) || isBold(q.st)) * fs, 0))) * 1.05 + 2 * px); const all = w.reduce((a, b) => a + b, 0);
      if (all > W) { /* too wide: the wide columns give way */ let cap = W / n; for (let i = 0; i < 20; i++) { const thin = w.filter(v => v <= cap), nc = (W - thin.reduce((a, b) => a + b, 0)) / Math.max(1, n - thin.length); if (Math.abs(nc - cap) < .1) break; cap = nc; } w = w.map(v => Math.min(v, cap)); }
      const edge = ['L', 'R', 'T', 'B'].map(s => '<a:ln' + s + ' w="6350">' + solid('BFBFBF') + '</a:ln' + s + '>').join(''); let h = 0;
      const rows = T.map((r, i) => { const rh = Math.max(...w.map((v, c) => rowsIn(r[c] || [], fs, v - 2 * px, false))) * fs * LH + 2 * py; h += rh;
        return '<a:tr h="' + E(rh) + '">' + w.map((_, c) => '<a:tc><a:txBody><a:bodyPr/><a:lstStyle/>' + para(runs(r[c] || [], fs, R, {bold:bold(i)}), fs) + '</a:txBody><a:tcPr marL="' + E(px) + '" marR="' + E(px) + '" marT="' + E(py) + '" marB="' + E(py) + '">' + edge + (bold(i) ? solid('F1F1EF') : '<a:noFill/>') + '</a:tcPr></a:tc>').join('') + '</a:tr>'; });
      return {h, xml:'<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="' + id + '" name="Table ' + id + '"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr>' + xfrm(G.mx, Y, w.reduce((a, b) => a + b, 0), h, 'p') + '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr' + (head ? ' firstRow="1"' : '') + '/><a:tblGrid>' + w.map(v => '<a:gridCol w="' + E(v) + '"/>').join('') + '</a:tblGrid>' + rows.join('') + '</a:tbl></a:graphicData></a:graphic></p:graphicFrame>'};
    }
    /* a signature, as a line one can recolour */
    function signature(id, [c, pw, d, q], fs, Y) {
      const w = Math.min(W, q.z * fs), k = w / q.w, h = q.h * k, X = G.mx + Math.max(0, Math.min(q.x * fs, W - w)), top = Math.max(G.my, Math.min(Y, G.h - h - 4)), pt = (a, b) => '<a:pt x="' + E(a * k) + '" y="' + E(b * k) + '"/>';
      return '<p:sp><p:nvSpPr><p:cNvPr id="' + id + '" name="Signature ' + id + '"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>' + xfrm(X, top, w, h) + '<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="0" t="0" r="r" b="b"/><a:pathLst><a:path w="' + E(w) + '" h="' + E(h) + '" fill="none">' + o.ops(d).map(([t, n]) => t === 'Q' ? '<a:quadBezTo>' + pt(n[0], n[1]) + pt(n[2], n[3]) + '</a:quadBezTo>' : t === 'M' ? '<a:moveTo>' + pt(n[0], n[1]) + '</a:moveTo>' : '<a:lnTo>' + pt(n[0], n[1]) + '</a:lnTo>').join('') + '</a:path></a:pathLst></a:custGeom><a:noFill/><a:ln w="' + E(pw * k) + '" cap="rnd">' + solid(o.signColor(c)) + '<a:round/></a:ln></p:spPr></p:sp>';
    }

    /* each picture once, however often it is on the page */
    const media = [], M = new Map();
    for (const b of o.pics) if (!M.has(b.h)) { const im = await o.pic(b.h); if (im) { im.file = 'image' + (media.length + 1) + '.jpg'; media.push([im.file, im.data]); } M.set(b.h, im); }

    /* one slide with its writing at size fs: {h, how far down it goes, xml, rels} */
    function lay(L, signs, fs) {
      const R = [], lh = fs * LH, Ys = []; let id = 2, xml = '', y = G.my, low = y;
      if (o.head) xml += textBox(id++, G.mx, Math.max(4, G.my - 20), W, 12, '<a:p><a:pPr algn="r"><a:buNone/></a:pPr><a:r><a:rPr lang="en-GB" sz="800" dirty="0">' + solid(DIM) + '<a:latin typeface="Arial"/></a:rPr><a:t>' + x(o.head) + '</a:t></a:r></a:p>');
      const put = h => { y += h; low = y; };
      for (let i = 0; i < L.length;) {
        const l = L[i]; let j = i + 1;
        if (l.pic) { while (j < L.length && L[j].pic === l.pic) j++;
          const b = l.pic, im = M.get(b.h), box = 10 * lh, most = b.wrap ? Math.min(W * .7, (b.K - 1) / 80 * W) : W, k = im ? Math.min(box / im.h, most / im.w) : 0, w = im ? im.w * k : 0;
          for (let q = i; q < j; q++) Ys.push([L[q].a, y + (q - i) * lh]);
          if (im) { let r = R.find(r => r[2] === '../media/' + im.file); if (!r) R.push(r = ['rId' + (R.length + 2), 'image', '../media/' + im.file]); xml += picture(id++, r[0], G.mx + (b.pos === 'center' ? (W - w) / 2 : b.pos === 'right' ? W - w : 0), y, w, im.h * k, 'Picture'); }
          if (b.wrap) { const side = L.slice(i, j).map(s => ({c:s.c.filter((c, q) => c.ch !== GAP && !(s.a === b.s))})), full = side.slice(1); while (full.length && !str(full[full.length - 1].c).trim()) full.pop();
            const gw = W - most - fs; if (full.length) xml += textBox(id++, G.mx + (b.pos === 'left' ? W - gw : 0), y + lh, gw, full.length * lh, full.map(s => line(s, fs, gw, R).xml).join('')); }
          put(box); i = j; continue; }
        if (l.code) { while (j < L.length && L[j].code === l.code) j++;
          const C = L.slice(i, j).filter(s => !s.fence), pad = fs * .6, cs = fs * .92; for (const s of L.slice(i, j)) Ys.push([s.a, y]);
          if (o.code) while (C.length && !C[C.length - 1].c.length) C.pop();
          if (C.length) { const n = C.reduce((s, q) => s + rowsIn(q.c, cs, W - 2 * pad, true), 0), h = n * cs * LH + 2 * pad; xml += textBox(id++, G.mx, y, W, h, C.map(s => para(runs(s.c, cs, R, {mono:true}), cs)).join(''), {fill:'F7F6F3', pad}); put(h); }
          i = j; continue; }
        if (l.table) { while (j < L.length && L[j].table) j++;
          const all = L.slice(i, j), T = all.filter(s => s.c[0].ch === '│').map(s => cellsOf(s.c)); for (const s of all) Ys.push([s.a, y]);
          if (T.length) { const t = table(id++, T, all[0].c[0].ch === '┌' && T.length > 1, fs, y + lh * .2, R); xml += t.xml; put(t.h + lh * .4); }
          i = j; continue; }
        /* the first heading is the slide's title; other writing stays together in one box, empty lines around it only take room */
        const title = l.h && !xml.includes('type="title"') && L.slice(0, i).every(s => !s.c.length); if (!title) while (j < L.length && !L[j].pic && !L[j].code && !L[j].table) j++;
        let box = '', h = 0, top = y, wait = '', gap = 0;
        for (const s of L.slice(i, j)) { Ys.push([s.a, y]); const p = line(s, fs, W, R), ph = p.n * p.size * LH; if (!str(s.c).trim()) { if (box) { wait += p.xml; gap += ph; } else if (Ys.length > 1) top += ph; if (box || top > y) y += ph; continue; } box += wait + p.xml; h += gap + ph; wait = ''; gap = 0; y += ph; low = y; }
        if (box) xml += textBox(id++, G.mx, top, W, h, box, {title});
        i = j;
      }
      for (const s of signs) { const q = s[3], at = (Ys.filter(([a]) => a <= q.i).pop() || [0, G.my])[1] + q.y * lh, h = Math.min(W, q.z * fs) * q.h / q.w; xml += signature(id++, s, fs, at); low = Math.max(low, at + h); }
      return {h:low - G.my, xml, rels:R};
    }
    const B = o.breaks || breaksOf(lines, G), S = [];
    const on = B.map((a, i) => {
      const b = i + 1 < B.length ? B[i + 1] : Infinity, L = [];
      for (const l of lines) { if (l.a >= b) break; if (!l.c.length) { if (l.a >= a) L.push(l); continue; }
        const last = l.c[l.c.length - 1].o; if (last < a) continue; if (l.a >= a && last < b) { L.push(l); continue; }
        const c = l.c.filter(c => c.o >= a && c.o < b); while (l.a < a && c.length && c[0].ch === ' ') c.shift(); if (c.length) L.push({...l, a:Math.max(a, l.a), c}); }
      const signs = o.signs.filter(s => s[3].i >= a && s[3].i < b); while (L.length && !L[0].c.length && !signs.length) L.shift();
      return {L, signs, empty:!signs.length && L.every(l => !str(l.c).trim())};
    });
    /* pages with room to spare are written larger, all of them alike; full ones stay as they are. One that still does not fit is made smaller by itself */
    let size = G.fs * 1.8; while (size > G.fs && !on.every(s => lay(s.L, s.signs, size).h <= H)) size -= G.fs * .1; size = Math.max(size, G.fs);
    for (const {L, signs, empty} of on) {
      let fs = size, r = lay(L, signs, fs); for (let t = 0; r.h > H + 1 && t < 15; t++) { fs *= Math.max(.8, Math.min(.98, H / r.h)); r = lay(L, signs, fs); }
      S.push({...r, empty});
    }
    while (S.length > 1 && S[S.length - 1].empty) S.pop();
    return {blob:await pack(G.w, G.h, S, media, o.name), n:S.length};
  }

  /* ---------- an opened PDF ----------
     o: {name, step(i, n) called before each page}. The slides have the size of its first page; another size sits in the middle */
  async function pdf(doc, o) {
    const n = doc.numPages, S = [], media = []; let w = 0, h = 0;
    for (let i = 1; i <= n; i++) {
      o.step(i, n); const p = await doc.getPage(i), v0 = p.getViewport({scale:1});
      if (i === 1) { const k = Math.max(MIN / Math.min(v0.width, v0.height), Math.min(1, MAX / Math.max(v0.width, v0.height))); w = Math.min(MAX, v0.width * k); h = Math.min(MAX, v0.height * k); }
      const v = p.getViewport({scale:Math.min(4, 2200 / Math.max(v0.width, v0.height))}), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(v.width)); c.height = Math.max(1, Math.round(v.height));
      await p.render({canvas:c, canvasContext:c.getContext('2d', {alpha:false}), viewport:v, background:'#ffffff'}).promise;
      const b = await new Promise(r => c.toBlob(r, 'image/jpeg', .9)); if (!b) throw new Error('page ' + i + ' could not be drawn');
      media.push(['image' + i + '.jpg', new Uint8Array(await b.arrayBuffer())]); c.width = c.height = 0; p.cleanup();
      const k = Math.min(w / v0.width, h / v0.height), W = v0.width * k, H = v0.height * k;
      S.push({xml:picture(2, 'rId2', (w - W) / 2, (h - H) / 2, W, H, 'Page ' + i), rels:[['rId2', 'image', '../media/image' + i + '.jpg']]});
    }
    return {blob:await pack(w, h, S, media, o.name), n};
  }
  return {page, pdf};
})();
