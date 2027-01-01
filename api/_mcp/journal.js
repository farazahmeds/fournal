/* Fournal MCP: reading and writing a person's pages, the same way the app stores them.
   Journal days: table entries (day, body). Scratch pages: table shorts, id 'x<time36>-<slug>'.
   zfolders (in shorts) = folders + hand-given names; ztodo (in shorts) = T0D0. All bodies are
   'enc1:' AES-GCM with the person's DEK. */
'use strict';
const { enc, dec } = require('./crypto');
const { rpc, rows } = require('./db');

const td = new TextDecoder();
const ZA = 0xF0000;
/* folded code blocks keep their code as bytes in U+F0000-F00FF on the ``` line; open them out */
const unfold = v => !/[\u{F0000}-\u{F00FF}]/u.test(v) ? v : v.replace(/^```([\w+#.-]*)[ \t]*([\u{F0000}-\u{F00FF}]+)$/gmu,
  (m, l, z) => { const b = []; for (const ch of z) b.push(ch.codePointAt(0) - ZA); return '```' + l + '\n' + td.decode(new Uint8Array(b)) + '\n```'; });
/* a link to a website is an invisible mark, {l:address}words{/l}, in tag characters: the address goes after the words */
const tag = s => [...s].map(c => '\\u{' + (0xE0000 + c.charCodeAt(0)).toString(16) + '}').join('');
const LINK = new RegExp('\\u{F0100}' + tag('{l:') + '([\\u{E0020}-\\u{E007A}\\u{E007C}\\u{E007E}]*)' + tag('}') + '([^\\n]*?)(?=\\u{F0100}' + tag('{/l}') + '|\\n|$)', 'gu');
const linkText = (m, v, w) => {
  let u = ''; try { u = decodeURIComponent(String.fromCharCode(...[...v].map(c => c.codePointAt(0) - 0xE0000))); } catch (e) {}
  const seen = w.replace(/[\u{F0100}\u{E0000}-\u{E007F}]/gu, '').trim();
  return /^(https?|mailto):/.test(u) && seen && u.replace(/\/$/, '') !== seen.replace(/\/$/, '') ? w + ' (' + u + ')' : w;
};
/* bold, italic, underline and strike through are invisible marks too, {b}words{/b}: Markdown for the AI app (they end with their line) */
const SIGN = { b: '**', i: '*', u: '__', s: '~~' };
const EMPH = new RegExp('\\u{F0100}' + tag('{') + '(' + tag('/') + ')?([' + tag('bius') + '])' + tag('}') + '|\\n|$', 'gu');
function emphasis(t) {
  let on = [];
  return t.replace(EMPH, (m, c, k) => {
    if (!k) { const s = on.reverse().join(''); on = []; return s + m; }
    const s = SIGN[String.fromCharCode(k.codePointAt(0) - 0xE0000)], was = on.includes(s);
    if (!!c !== was) return ''; on = c ? on.filter(x => x !== s) : [...on, s]; return s;
  }).replace(/(\*\*|__|~~)\1/g, '');
}
/* what a person reads: no invisible style marks, pictures as [picture]; links: also where web links go */
function clean(t, links) {
  t = unfold(String(t || ''));
  if (links) t = emphasis(t.replace(LINK, linkText));
  t = t.replace(/[\u{F0100}\u{E0000}-\u{E007F}\uE001]/gu, '');
  const out = [];
  for (const l of t.split('\n')) {
    if (/^\[img [A-Za-z0-9_-]{12}(?: [a-z]+(?: \d{1,2})?)?\]$/.test(l)) { out.push('[picture]'); continue; }
    if (l.includes('\u2800')) { const s = l.replace(/\u2800+/g, '').trim(); if (s) out.push(s); continue; }
    out.push(l);
  }
  return out.join('\n');
}
/* the app's word count (pictures, stamps, moods and box lines do not count) */
const words = s => (String(s || '').replace(/[\u{F0000}-\u{F00FF}]+/gu, '').replace(/^\[img [A-Za-z0-9_-]{12}(?: (?:center|right|left)(?: \d{1,2})?)?\]$|\u2800/gm, '').replace(/^── \d\d:\d\d ──$|^\[mood\] .*$/gm, '').replace(/[┌┐└┘├┤┬┴┼─│]+/g, ' ').match(/\S+/g) || []).length;
const slugOf = s => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 40);
const xTime = k => parseInt(k.slice(1).split('-')[0], 36) || 0;
const autoName = k => { const s = k.slice(1).split('-').slice(1).join(' '); return s ? s[0].toUpperCase() + s.slice(1) : 'Scratch'; };
const longDay = k => { const [y, m, d] = k.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }); };
const firstLine = t => { for (const l of clean(t).split('\n')) { const s = l.replace(/^#+\s*/, '').trim(); if (s) return s.length > 80 ? s.slice(0, 80) + '…' : s; } return ''; };

class Journal {
  constructor(tok, dek, canWrite) { this.tok = tok; this.dek = dek; this.canWrite = canWrite; this._days = null; this._shorts = null; }
  async decRows(list) {
    const out = [];
    for (const r of list) { let text = null; try { text = await dec(this.dek, r.body); } catch (e) {} if (text != null) out.push({ k: r.k, text, at: r.updated_at }); }
    return out;
  }
  /* journal days that have text, oldest first */
  async days(from, to) {
    if (!this._days || from || to) {
      const d = (await this.decRows(await rows(this.tok, 'entries', { from, to }))).filter(r => r.text.trim());
      if (from || to) return d;
      this._days = d;
    }
    return this._days;
  }
  async shorts() {
    if (!this._shorts) this._shorts = await this.decRows(await rows(this.tok, 'shorts'));
    return this._shorts;
  }
  async meta(k) { const r = (await this.shorts()).find(x => x.k === k); let v = null; try { v = r ? JSON.parse(r.text) : null; } catch (e) {} return { v, at: r ? r.at : null }; }
  async folders() {
    const { v } = await this.meta('zfolders');
    const d = v && v.f && v.in ? v : { f: { S: [], X: [] }, in: {}, names: {} };
    d.f.X = d.f.X || []; d.names = d.names || {};
    return d;
  }
  static folderPath(F, id) {
    const L = []; const seen = new Set();
    for (let q = id; q && !seen.has(q); ) { seen.add(q); const f = F.f.X.find(x => x.id === q); if (!f) break; L.unshift(f.name); q = f.p; }
    return L.join('/');
  }
  /* scratch pages, newest first, with their name and folder path */
  async scratch() {
    const F = await this.folders();
    return (await this.shorts()).filter(r => r.k[0] === 'x').map(r => ({
      k: r.k, text: r.text, at: r.at, made: xTime(r.k),
      name: F.names[r.k] || autoName(r.k),
      folder: F.in[r.k] && F.f.X.some(f => f.id === F.in[r.k]) ? Journal.folderPath(F, F.in[r.k]) : '',
    })).sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0));
  }
  async todo() { const { v } = await this.meta('ztodo'); return v && v.T && v.S ? v : null; }

  /* change a meta row (ztodo/zfolders) on the newest copy; retried when the app saved meanwhile */
  async change(k, f, blank) {
    for (let n = 0; n < 4; n++) {
      if (n) this._shorts = null;
      const { v, at } = await this.meta(k);
      const d = v || blank();
      const res = f(d);
      const ok = await this.put(k, JSON.stringify(d), at, 0);
      if (ok) { this._shorts = null; return res; }
    }
    throw new Error('Fournal was saving the same list at the same moment; try again.');
  }
  async put(k, text, prev, nWords) {
    return rpc('mcp_put', { p_id: this.tok.id, p_token_hash: this.tok.hash, p_key: k, p_body: await enc(this.dek, text),
      p_words: nWords, p_created: k[0] === 'x' ? new Date(xTime(k)).toISOString() : new Date().toISOString(), p_prev: prev || null });
  }
}

module.exports = { Journal, clean, words, slugOf, xTime, autoName, longDay, firstLine };
