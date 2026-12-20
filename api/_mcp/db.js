/* Fournal MCP: the database, only through the mcp_* functions in supabase/mcp.sql.
   They run with the public (anon) key: each one checks the token's hash itself and
   touches only the rows of the person the token belongs to. */
'use strict';
/* same public values as config.js (safe to publish); env vars win, for tests and other projects */
const URL_ = () => (process.env.FOURNAL_SUPABASE_URL || 'https://wjuvnvjrfwarsiczbsfq.supabase.co').replace(/\/+$/, '');
const KEY = () => process.env.FOURNAL_SUPABASE_KEY || 'sb_publishable_MmY5qAORfy4zyM4XHmBKPw_QjUR6VHr';

class DbError extends Error {}

async function rpc(name, args) {
  const r = await fetch(URL_() + '/rest/v1/rpc/' + name, {
    method: 'POST',
    headers: { apikey: KEY(), Authorization: 'Bearer ' + KEY(), 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(args || {}),
    signal: AbortSignal.timeout(15000),
  });
  const text = await r.text();
  let j = null; try { j = text ? JSON.parse(text) : null; } catch (e) {}
  if (!r.ok) {
    const msg = (j && (j.message || j.hint)) || text || ('HTTP ' + r.status);
    const e = new DbError(msg); e.status = r.status; e.code = j && j.code; throw e;
  }
  return j;
}

/* all rows of one kind, 500 at a time */
async function rows(tok, what, opt) {
  opt = opt || {};
  const out = []; let after = '';
  for (let n = 0; n < 200; n++) {
    const page = await rpc('mcp_rows', { p_id: tok.id, p_token_hash: tok.hash, p_what: what, p_after: after,
      p_from: opt.from || null, p_to: opt.to || null, p_keys: opt.keys || null });
    for (const r of page || []) out.push(r);
    if (!page || page.length < 500) break;
    after = page[page.length - 1].k;
  }
  return out;
}

module.exports = { rpc, rows, DbError };
