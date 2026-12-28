/* Fournal MCP: the tools an AI app sees. Kept in a fixed order (clients cache the list). */
'use strict';
const { Journal, clean, words, slugOf, autoName, longDay, firstLine } = require('./journal');

const DATE = { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$', description: 'A date as YYYY-MM-DD' };
const isDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + 'T00:00:00Z'));
const fold = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const ago = at => { const t = Date.parse(at); return t ? new Date(t).toISOString().slice(0, 16).replace('T', ' ') + ' UTC' : ''; };

class UserError extends Error {}
const need = (ok, msg) => { if (!ok) throw new UserError(msg); };

const TOOLS = [
  {
    name: 'search',
    title: 'Search Fournal',
    description: 'Search the person\'s Fournal: journal days, scratch pages and to-dos. Every word of the query must appear (case and accents ignored). Returns matching pages with short excerpts; read a page in full with read_journal or read_scratch_page.',
    inputSchema: { type: 'object', properties: {
      query: { type: 'string', description: 'Words to look for' },
      where: { type: 'string', enum: ['all', 'journal', 'scratch', 'todo'], description: 'Where to look (default all)' },
      from: { ...DATE, description: 'Only journal days on or after this date (YYYY-MM-DD)' },
      to: { ...DATE, description: 'Only journal days on or before this date (YYYY-MM-DD)' },
      limit: { type: 'integer', minimum: 1, maximum: 50, description: 'Most results (default 20)' },
    }, required: ['query'], additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'list_journal_days',
    title: 'List journal days',
    description: 'List the days the person wrote in their journal, newest first, with the word count and first line of each.',
    inputSchema: { type: 'object', properties: {
      from: { ...DATE, description: 'First date (YYYY-MM-DD)' }, to: { ...DATE, description: 'Last date (YYYY-MM-DD)' },
      limit: { type: 'integer', minimum: 1, maximum: 400, description: 'Most days (default 60)' },
    }, additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'read_journal',
    title: 'Read journal days',
    description: 'Read the full text of journal days: one date, or a range of up to 31 days. With no date, reads the most recent day written.',
    inputSchema: { type: 'object', properties: {
      date: { ...DATE, description: 'One day (YYYY-MM-DD)' },
      from: { ...DATE, description: 'Start of a range (YYYY-MM-DD)' }, to: { ...DATE, description: 'End of a range (YYYY-MM-DD)' },
    }, additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'list_scratch_pages',
    title: 'List scratch pages',
    description: 'List the person\'s scratch pages (undated notes, drafts and code), last edited first, with name, folder and id.',
    inputSchema: { type: 'object', properties: {
      folder: { type: 'string', description: 'Only pages in this folder (path like "Work/Ideas"), including its subfolders' },
    }, additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'read_scratch_page',
    title: 'Read a scratch page',
    description: 'Read the full text of one scratch page, by its id (from list_scratch_pages or search) or its name.',
    inputSchema: { type: 'object', properties: { page: { type: 'string', description: 'The page id (starts with x) or its name' } }, required: ['page'], additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'list_todos',
    title: 'List to-dos',
    description: 'List the person\'s T0D0 to-dos with their stack (group) or the scratch folder they belong to, due date and whether they are urgent; open ones first, soonest due first.',
    inputSchema: { type: 'object', properties: {
      include_finished: { type: 'boolean', description: 'Also list finished to-dos (default false)' },
      stack: { type: 'string', description: 'Only this stack, by name' },
    }, additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'add_todo',
    title: 'Add a to-do',
    description: 'Add a to-do to the person\'s T0D0 list. Only works if they allowed adding when they connected.',
    inputSchema: { type: 'object', properties: {
      text: { type: 'string', description: 'What to do (up to 300 characters)' },
      due_date: { ...DATE, description: 'Due date (YYYY-MM-DD), in the person\'s own time zone' },
      due_time: { type: 'string', pattern: '^\\d{2}:\\d{2}$', description: 'Due time HH:MM (24 hour), needs due_date' },
      stack: { type: 'string', description: 'Stack (group) name, such as Home or Work; made if it does not exist' },
      urgent: { type: 'boolean', description: 'Mark it urgent' },
      remind: { type: 'boolean', description: 'Send a reminder to the Fournal inbox when it is due (needs due_date)' },
    }, required: ['text'], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  },
  {
    name: 'create_scratch_page',
    title: 'Create a scratch page',
    description: 'Make a new scratch page in the person\'s Fournal. Only works if they allowed adding when they connected. It never changes existing pages.',
    inputSchema: { type: 'object', properties: {
      name: { type: 'string', description: 'The page name (up to 80 characters)' },
      text: { type: 'string', description: 'The page text (plain text or Markdown)' },
      folder: { type: 'string', description: 'Folder path like "Work/Ideas"; folders that do not exist are made' },
    }, required: ['name', 'text'], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  },
];

/* a short excerpt around each line that has a hit */
function excerpts(text, terms, max) {
  const out = [];
  for (const l of clean(text).split('\n')) {
    const f = fold(l);
    if (!terms.some(t => f.includes(t))) continue;
    const i = Math.max(0, Math.min(...terms.map(t => { const p = f.indexOf(t); return p < 0 ? 1e9 : p; })) - 80);
    let s = l.slice(i, i + 220).trim(); if (i > 0) s = '…' + s; if (i + 220 < l.length) s += '…';
    out.push(s); if (out.length >= max) break;
  }
  return out;
}
const due = it => it.day ? it.day + (it.time ? ' ' + it.time : '') : '';
const dueMs = it => it.day ? Date.parse(it.day + 'T' + (it.time || '23:59') + ':00Z') : Infinity;

async function call(name, a, J) {
  a = a || {};
  if (name === 'search') {
    const terms = fold(a.query).split(/\s+/).filter(Boolean);
    need(terms.length, 'Give some words to search for.');
    need(!a.from || isDate(a.from), 'from must be YYYY-MM-DD.'); need(!a.to || isDate(a.to), 'to must be YYYY-MM-DD.');
    const where = a.where || 'all', limit = Math.min(50, Math.max(1, a.limit | 0 || 20));
    const has = t => { const f = fold(clean(t)); return terms.every(x => f.includes(x)); };
    const hits = [];
    if (where === 'all' || where === 'journal')
      for (const d of (await J.days()).slice().reverse())
        if ((!a.from || d.k >= a.from) && (!a.to || d.k <= a.to) && has(d.text)) hits.push({ kind: 'journal', id: d.k, title: longDay(d.k), at: d.at, excerpts: excerpts(d.text, terms, 3) });
    if ((where === 'all' || where === 'scratch') && !(a.from || a.to) || where === 'scratch')
      for (const p of await J.scratch())
        if (has(p.name + '\n' + p.text)) hits.push({ kind: 'scratch', id: p.k, title: p.name, folder: p.folder, at: p.at, excerpts: excerpts(p.text, terms, 3) });
    if (where === 'all' || where === 'todo') {
      const T = await J.todo();
      if (T) for (const it of Object.values(T.T)) if (it && !it.gone && it.t && terms.every(x => fold(it.t).includes(x)))
        hits.push({ kind: 'todo', id: it.id, title: it.t, due: due(it), done: !!it.done, stack: ((T.S.find(s => s.id === it.s) || {}).n) || '' });
    }
    const shown = hits.slice(0, limit);
    const text = !hits.length ? 'Nothing found for "' + a.query + '".' :
      'Found ' + hits.length + (hits.length > shown.length ? ' (showing ' + shown.length + ')' : '') + ':\n\n' + shown.map(h =>
        h.kind === 'journal' ? '• Journal ' + h.id + ' (' + h.title + ')\n' + h.excerpts.map(e => '    ' + e).join('\n') :
        h.kind === 'scratch' ? '• Scratch page "' + h.title + '"' + (h.folder ? ' in ' + h.folder : '') + ' [id ' + h.id + ']\n' + h.excerpts.map(e => '    ' + e).join('\n') :
        '• To-do' + (h.done ? ' (finished)' : '') + ': ' + h.title + (h.due ? ' (due ' + h.due + ')' : '') + (h.stack ? ' [' + h.stack + ']' : '')).join('\n');
    return { text, data: { total: hits.length, results: shown } };
  }
  if (name === 'list_journal_days') {
    need(!a.from || isDate(a.from), 'from must be YYYY-MM-DD.'); need(!a.to || isDate(a.to), 'to must be YYYY-MM-DD.');
    const limit = Math.min(400, Math.max(1, a.limit | 0 || 60));
    const all = (await J.days(a.from, a.to)).slice().reverse();
    const L = all.slice(0, limit).map(d => ({ date: d.k, words: words(d.text), first_line: firstLine(d.text) }));
    const text = !L.length ? 'No journal days' + (a.from || a.to ? ' in that range.' : ' yet.') :
      all.length + ' day' + (all.length === 1 ? '' : 's') + ' written' + (all.length > L.length ? ' (newest ' + L.length + ' shown)' : '') + ':\n' + L.map(d => d.date + '  ' + d.words + ' words  ' + d.first_line).join('\n');
    return { text, data: { total: all.length, days: L } };
  }
  if (name === 'read_journal') {
    let from = a.date || a.from, to = a.date || a.to || a.from;
    need(!from || isDate(from), 'Dates must be YYYY-MM-DD.'); need(!to || isDate(to), 'Dates must be YYYY-MM-DD.');
    if (!from) { const all = await J.days(); need(all.length, 'No journal days written yet.'); from = to = all[all.length - 1].k; }
    if (from > to) [from, to] = [to, from];
    need((Date.parse(to) - Date.parse(from)) / 864e5 <= 31, 'Read at most 31 days at a time.');
    const L = await J.days(from, to);
    if (!L.length) return { text: 'Nothing written ' + (from === to ? 'on ' + from : 'from ' + from + ' to ' + to) + '.', data: { days: [] } };
    return { text: L.map(d => '=== ' + longDay(d.k) + ' (' + d.k + ') ===\n' + clean(d.text).trim()).join('\n\n'), data: { days: L.map(d => ({ date: d.k, text: clean(d.text) })) } };
  }
  if (name === 'list_scratch_pages') {
    let L = await J.scratch();
    if (a.folder) { const f = fold(String(a.folder).replace(/^\/+|\/+$/g, '')); L = L.filter(p => fold(p.folder) === f || fold(p.folder).startsWith(f + '/')); }
    const text = !L.length ? 'No scratch pages' + (a.folder ? ' in that folder.' : ' yet.') :
      L.length + ' scratch page' + (L.length === 1 ? '' : 's') + ':\n' + L.map(p => '• ' + p.name + (p.folder ? '  (in ' + p.folder + ')' : '') + '  ' + words(p.text) + ' words, edited ' + ago(p.at) + '  [id ' + p.k + ']').join('\n');
    return { text, data: { pages: L.map(p => ({ id: p.k, name: p.name, folder: p.folder, words: words(p.text), edited: p.at })) } };
  }
  if (name === 'read_scratch_page') {
    const q = String(a.page || '').trim(); need(q, 'Say which page.');
    const L = await J.scratch(), f = fold(q);
    const p = L.find(x => x.k === q) || L.find(x => fold(x.name) === f) || L.find(x => fold(x.name).includes(f));
    need(p, 'No scratch page called "' + q + '". Use list_scratch_pages to see them.');
    return { text: '=== ' + p.name + (p.folder ? ' (in ' + p.folder + ')' : '') + ' ===\n' + clean(p.text), data: { id: p.k, name: p.name, folder: p.folder, text: clean(p.text) } };
  }
  if (name === 'list_todos') {
    const T = await J.todo();
    if (!T) return { text: 'No to-dos yet.', data: { todos: [] } };
    const sn = id => ((T.S.find(s => s.id === id) || {}).n) || '';
    const F = await J.folders(), fn = it => it.f ? Journal.folderPath(F, it.f) : ''; /* a scratch folder's own to-dos */
    let L = Object.values(T.T).filter(it => it && !it.gone && it.t && (a.include_finished || !it.done));
    if (a.stack) L = L.filter(it => fold(sn(it.s)) === fold(a.stack));
    /* no date: the order T0D0 shows, newest or highest dragged first; a folder's own run the other way */
    const rank = it => it.o != null ? it.o : it.made || 0, nd = (x, y) => (fn(x) ? 1 : 0) - (fn(y) ? 1 : 0) || (fn(x) ? rank(x) - rank(y) : rank(y) - rank(x));
    L.sort((x, y) => (x.done ? 1 : 0) - (y.done ? 1 : 0) || dueMs(x) - dueMs(y) || (y.urg ? 1 : 0) - (x.urg ? 1 : 0) || (x.day ? (x.made || 0) - (y.made || 0) : nd(x, y)));
    const text = !L.length ? 'No ' + (a.include_finished ? '' : 'open ') + 'to-dos' + (a.stack ? ' in ' + a.stack : '') + '.' :
      L.map(it => (it.done ? '[x] ' : '[ ] ') + it.t + (it.day ? '  (due ' + due(it) + ')' : '') + (it.urg ? '  !urgent' : '') + (fn(it) ? '  [folder ' + fn(it) + ']' : sn(it.s) ? '  [' + sn(it.s) + ']' : '')).join('\n');
    return { text, data: { todos: L.map(it => ({ id: it.id, text: it.t, done: !!it.done, due_date: it.day || null, due_time: it.time || null, urgent: !!it.urg, stack: sn(it.s), folder: fn(it) })) } };
  }
  if (name === 'add_todo') {
    need(J.canWrite, 'This connection can only read. Reconnect and tick "add to-dos and scratch pages" to let it add.');
    const t = String(a.text || '').replace(/\s+/g, ' ').trim().slice(0, 300); need(t, 'Say what the to-do is.');
    need(!a.due_date || isDate(a.due_date), 'due_date must be YYYY-MM-DD.');
    need(!a.due_time || (/^([01]\d|2[0-3]):[0-5]\d$/.test(a.due_time) && a.due_date), 'due_time must be HH:MM and needs due_date.');
    const SCOL = ['#6897bb', '#7fa66f', '#c9a95c', '#b8796a', '#9a83b8', '#5f9ea0', '#b07aa1', '#8c8f91'];
    const id8 = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const blank = () => ({ v: 1, made: Date.now(), S: [{ id: 'home', n: 'Home', c: SCOL[1] }, { id: 'work', n: 'Work', c: SCOL[0] }], T: {}, kb: 0 });
    const it = await J.change('ztodo', D => {
      D.S = D.S || []; D.T = D.T || {};
      let sid = '';
      const sname = String(a.stack || '').trim().replace(/\s+/g, ' ').slice(0, 40);
      if (sname) {
        const q = sname.toLowerCase();
        let s = D.S.find(x => x.n.toLowerCase() === q) || D.S.find(x => x.n.toLowerCase().replace(/\s+/g, '') === q.replace(/\s+/g, ''));
        if (!s) { s = { id: id8(), n: sname[0].toUpperCase() + sname.slice(1), c: SCOL[D.S.length % SCOL.length] }; D.S.push(s); }
        sid = s.id;
      }
      const x = { id: id8(), t, s: sid, day: a.due_date || '', time: a.due_date ? a.due_time || '' : '', rem: !!(a.remind && a.due_date), urg: !!a.urgent, done: 0, made: Date.now() };
      D.T[x.id] = x; return { x, stack: sid ? D.S.find(s => s.id === sid).n : '' };
    }, blank);
    return { text: 'Added to T0D0: ' + t + (it.x.day ? ' (due ' + due(it.x) + ')' : '') + (it.stack ? ' [' + it.stack + ']' : '') + '.', data: { id: it.x.id, stack: it.stack } };
  }
  if (name === 'create_scratch_page') {
    need(J.canWrite, 'This connection can only read. Reconnect and tick "add to-dos and scratch pages" to let it add.');
    const nm = String(a.name || '').replace(/\s+/g, ' ').trim().slice(0, 80); need(nm, 'Give the page a name.');
    const text = String(a.text == null ? '' : a.text); need(text.length <= 500000, 'That page is too long (500,000 characters at most).');
    const slug = slugOf(nm) || 'page';
    let key = null;
    for (let n = 0; n < 5 && !key; n++) {
      const k = 'x' + (Date.now() + n).toString(36) + '-' + slug;
      if (await J.put(k, text, null, words(text))) key = k;
    }
    need(key, 'Could not make the page; try again.');
    const path = String(a.folder || '').split('/').map(s => s.replace(/\s+/g, ' ').trim().slice(0, 60)).filter(Boolean);
    let where = '';
    if (path.length || nm !== autoName(key)) {
      where = await J.change('zfolders', F => {
        F.f = F.f || { S: [], X: [] }; F.f.X = F.f.X || []; F.f.S = F.f.S || []; F.in = F.in || {}; F.names = F.names || {};
        if (nm !== autoName(key)) F.names[key] = nm;
        let p = null;
        for (const part of path) {
          let f = F.f.X.find(x => (x.p || null) === p && x.name.toLowerCase() === part.toLowerCase());
          if (!f) { let id = Date.now().toString(36); while (F.f.X.some(x => x.id === id)) id += 'x'; f = { id, name: part, ...(p ? { p } : {}) }; F.f.X.push(f); }
          p = f.id;
        }
        if (p) F.in[key] = p;
        return path.join('/');
      }, () => ({ f: { S: [], X: [] }, in: {}, names: {} }));
    }
    return { text: 'Made the scratch page "' + nm + '"' + (where ? ' in ' + where : '') + ' [id ' + key + '].', data: { id: key, name: nm, folder: where } };
  }
  throw new UserError('Unknown tool: ' + name);
}

module.exports = { TOOLS, call, UserError };
