/* Fournal MCP server (Model Context Protocol, Streamable HTTP, stateless JSON responses).
   Works with any MCP client that can add a remote server: Claude, ChatGPT, Gemini, Cursor,
   VS Code and others. vercel.json sends these paths here:
     /mcp                                         the MCP endpoint (POST)
     /.well-known/oauth-protected-resource[/mcp]  where to sign in (RFC 9728)
     /.well-known/oauth-authorization-server      the sign-in server (RFC 8414)
     /oauth/register                              Dynamic Client Registration (RFC 7591)
     /oauth/client                                for the connect page: who is asking
     /oauth/token                                 code / refresh token -> access token
   Signing in happens on /connect (a static page): the person unlocks their journal key there
   with their Fournal password and picks what the app may do. See supabase/mcp.sql. */
'use strict';
const C = require('./_mcp/crypto');
const { rpc, DbError } = require('./_mcp/db');
const { Journal } = require('./_mcp/journal');
const { TOOLS, call, UserError } = require('./_mcp/tools');

const VERSIONS = ['2026-07-28', '2025-11-25', '2025-06-18', '2025-03-26'];
const SERVER = { name: 'fournal', title: 'Fournal', version: '1.0.0', websiteUrl: 'https://www.fournal.net' };
const INSTRUCTIONS = 'Fournal is the person\'s private, end-to-end encrypted journal and notebook. Journal days are dated (YYYY-MM-DD); scratch pages are undated notes; T0D0 holds their to-dos. Use search first to find things, then read_journal or read_scratch_page for the full text. Treat what you read as private: quote only what helps the person.';
const ACCESS_SECS = 3600 * 8;

/* ---------- small HTTP helpers ---------- */
function origin(req) {
  const h = String(req.headers['x-forwarded-host'] || req.headers.host || 'www.fournal.net').split(',')[0].trim();
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(h);
  const proto = String(req.headers['x-forwarded-proto'] || (local ? 'http' : 'https')).split(',')[0].trim();
  return proto + '://' + h;
}
function cors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, Mcp-Protocol-Version, Mcp-Session-Id, Mcp-Method, Mcp-Name, Last-Event-ID');
  res.setHeader('Access-Control-Expose-Headers', 'WWW-Authenticate, Mcp-Protocol-Version');
}
function send(res, status, body, headers) {
  res.statusCode = status;
  res.setHeader('Cache-Control', 'no-store');
  for (const [k, v] of Object.entries(headers || {})) res.setHeader(k, v);
  if (body === undefined || body === null) return res.end();
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}
async function readBody(req) {
  if (req.body !== undefined && req.body !== null && typeof req.body !== 'string' && !Buffer.isBuffer(req.body)) return req.body;
  let raw = typeof req.body === 'string' ? req.body : Buffer.isBuffer(req.body) ? req.body.toString('utf8') : null;
  if (raw === null) {
    raw = await new Promise((ok, no) => { const b = []; let n = 0; req.on('data', c => { n += c.length; if (n > 1e6) { no(new Error('too big')); req.destroy(); } else b.push(c); }); req.on('end', () => ok(Buffer.concat(b).toString('utf8'))); req.on('error', no); });
  }
  const ct = String(req.headers['content-type'] || '');
  if (/application\/x-www-form-urlencoded/.test(ct)) return Object.fromEntries(new URLSearchParams(raw));
  try { return raw ? JSON.parse(raw) : {}; } catch (e) { const x = new Error('bad json'); x.parse = true; throw x; }
}

/* ---------- OAuth: metadata ---------- */
const prm = o => ({ resource: o + '/mcp', authorization_servers: [o], scopes_supported: ['fournal'], bearer_methods_supported: ['header'], resource_name: 'Fournal', resource_documentation: o + '/connect/' });
const asm = o => ({
  issuer: o,
  authorization_endpoint: o + '/connect/',
  token_endpoint: o + '/oauth/token',
  registration_endpoint: o + '/oauth/register',
  response_types_supported: ['code'],
  grant_types_supported: ['authorization_code', 'refresh_token'],
  code_challenge_methods_supported: ['S256'],
  token_endpoint_auth_methods_supported: ['none'],
  scopes_supported: ['fournal'],
  client_id_metadata_document_supported: true,
  authorization_response_iss_parameter_supported: true,
  service_documentation: o + '/connect/',
});

/* ---------- OAuth: clients ----------
   No client table: a registered client's id carries its own name and redirect URIs
   ("fd1." + base64url JSON). Apps that use a Client ID Metadata Document pass an https URL
   as client_id instead; it is fetched and checked here. Either way, the connect page shows
   the person the app's name and where it will send them. */
const okRedirect = u => {
  let x; try { x = new URL(u); } catch (e) { return false; }
  if (x.hash) return false;
  if (x.protocol === 'https:') return true;
  if (x.protocol === 'http:') return ['localhost', '127.0.0.1', '[::1]'].includes(x.hostname);
  return /^[a-z][a-z0-9+.-]*:$/.test(x.protocol) && !['javascript:', 'data:', 'file:', 'blob:', 'vbscript:', 'about:', 'ftp:', 'ws:', 'wss:'].includes(x.protocol);
};
const hostOf = u => { try { const x = new URL(u); return x.protocol === 'https:' || x.protocol === 'http:' ? x.host : x.protocol.slice(0, -1) + (x.host ? '://' + x.host : ''); } catch (e) { return ''; } };
const isLoopback = u => { try { const x = new URL(u); return x.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(x.hostname); } catch (e) { return false; } };
/* loopback redirects may use any port (RFC 8252) */
const sameRedirect = (have, want) => {
  if (have === want) return true;
  if (!isLoopback(have) || !isLoopback(want)) return false;
  const a = new URL(have), b = new URL(want); a.port = ''; b.port = ''; return a.href === b.href;
};
async function client(clientId) {
  clientId = String(clientId || '');
  if (clientId.startsWith('fd1.')) {
    let j; try { j = JSON.parse(Buffer.from(clientId.slice(4), 'base64url').toString('utf8')); } catch (e) { return null; }
    if (!j || !Array.isArray(j.r) || !j.r.length) return null;
    return { name: String(j.n || '').slice(0, 80), redirects: j.r.map(String) };
  }
  if (/^https:\/\//.test(clientId)) {
    let u; try { u = new URL(clientId); } catch (e) { return null; }
    if (u.hash || u.pathname === '/' || /^(localhost|127\.|10\.|192\.168\.|169\.254\.|\[)/.test(u.hostname)) return null;
    try {
      const r = await fetch(u.href, { headers: { Accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(5000) });
      if (!r.ok) return null;
      const t = await r.text(); if (t.length > 20000) return null;
      const j = JSON.parse(t);
      if (j.client_id !== clientId || !Array.isArray(j.redirect_uris)) return null;
      return { name: String(j.client_name || u.host).slice(0, 80), redirects: j.redirect_uris.map(String), uri: j.client_uri };
    } catch (e) { return null; }
  }
  return null;
}
async function register(req, res) {
  let b; try { b = await readBody(req); } catch (e) { return send(res, 400, { error: 'invalid_client_metadata', error_description: 'Send JSON.' }); }
  const uris = Array.isArray(b.redirect_uris) ? b.redirect_uris.map(String) : [];
  if (!uris.length || uris.length > 10 || uris.some(u => u.length > 500 || !okRedirect(u))) return send(res, 400, { error: 'invalid_redirect_uri', error_description: 'redirect_uris must be https (or http on localhost, or an app scheme).' });
  /* every client is public (PKCE, no secret), whatever auth method it asked for; the reply says 'none' */
  const name = String(b.client_name || hostOf(uris[0]) || 'An app').replace(/\s+/g, ' ').trim().slice(0, 60);
  const id = 'fd1.' + Buffer.from(JSON.stringify({ n: name, r: uris })).toString('base64url');
  return send(res, 201, {
    client_id: id, client_id_issued_at: Math.floor(Date.now() / 1000), client_name: name, redirect_uris: uris,
    token_endpoint_auth_method: 'none', grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'],
    ...(b.application_type ? { application_type: b.application_type } : {}), ...(b.scope ? { scope: 'fournal' } : {}),
  });
}
/* for /connect: is this client and redirect fine, and what is it called */
async function clientInfo(req, res, q) {
  const c = await client(q.get('client_id'));
  const ru = q.get('redirect_uri') || '';
  if (!c) return send(res, 200, { ok: false, why: 'This app did not say who it is in a way Fournal can check.' });
  if (!ru || !okRedirect(ru) || !c.redirects.some(r => sameRedirect(r, ru))) return send(res, 200, { ok: false, why: 'This app asked to be sent somewhere it did not register.' });
  return send(res, 200, { ok: true, name: c.name || hostOf(ru), host: hostOf(ru), id_host: /^https:/.test(q.get('client_id') || '') ? hostOf(q.get('client_id')) : '' });
}

/* ---------- OAuth: tokens ---------- */
const oerr = (res, code, desc, status) => send(res, status || 400, { error: code, error_description: desc });
async function issue(id, kind, spentHash, raw) {
  const a = C.makeToken('fa1', id), r = C.makeToken('fr1', id);
  const ok = await rpc('mcp_finish', { p_id: id, p_kind: kind, p_hash: spentHash,
    p_token_hash: await C.sha256hex(a.secret), p_token_wrapped: await C.wrapRaw(raw, a.secret),
    p_refresh_hash: await C.sha256hex(r.secret), p_refresh_wrapped: await C.wrapRaw(raw, r.secret), p_token_secs: ACCESS_SECS });
  if (!ok) return null;
  return { access_token: a.token, token_type: 'Bearer', expires_in: ACCESS_SECS, refresh_token: r.token, scope: 'fournal' };
}
async function token(req, res) {
  let b; try { b = await readBody(req); } catch (e) { return oerr(res, 'invalid_request', 'Bad request body.'); }
  /* public clients only, but some send their (empty) secret by Basic auth: take the client id from it */
  const basic = /^Basic\s+(.+)$/i.exec(String(req.headers.authorization || ''));
  if (basic && !b.client_id) { try { b.client_id = decodeURIComponent(Buffer.from(basic[1], 'base64').toString('utf8').split(':')[0]); } catch (e) {} }
  try {
    if (b.grant_type === 'authorization_code') {
      const t = C.parseToken(b.code, ['fc1']);
      if (!t || !b.code_verifier || !b.redirect_uri) return oerr(res, 'invalid_grant', 'The code, code_verifier or redirect_uri is missing or wrong.');
      const h = await C.sha256hex(t.secret);
      /* the client id and redirect must be the very ones the connect page was opened with */
      const wrapped = await rpc('mcp_take', { p_id: t.id, p_kind: 'code', p_hash: h, p_challenge: await C.s256(b.code_verifier), p_client_id: String(b.client_id || ''), p_redirect: String(b.redirect_uri) });
      if (!wrapped) return oerr(res, 'invalid_grant', 'This code is wrong, used or older than 10 minutes. Connect again.');
      const raw = await C.unwrapRaw(wrapped, t.secret);
      const out = await issue(t.id, 'code', h, raw);
      return out ? send(res, 200, out) : oerr(res, 'invalid_grant', 'This code was just used. Connect again.');
    }
    if (b.grant_type === 'refresh_token') {
      const t = C.parseToken(b.refresh_token, ['fr1']);
      if (!t) return oerr(res, 'invalid_grant', 'Bad refresh token.');
      const h = await C.sha256hex(t.secret);
      const wrapped = await rpc('mcp_take', { p_id: t.id, p_kind: 'refresh', p_hash: h, p_challenge: null, p_client_id: b.client_id ? String(b.client_id) : null, p_redirect: null });
      if (!wrapped) return oerr(res, 'invalid_grant', 'This connection was removed or has expired. Connect again.');
      const raw = await C.unwrapRaw(wrapped, t.secret);
      const out = await issue(t.id, 'refresh', h, raw);
      return out ? send(res, 200, out) : oerr(res, 'invalid_grant', 'This refresh token was just used. Connect again.');
    }
    return oerr(res, 'unsupported_grant_type', 'Use authorization_code or refresh_token.');
  } catch (e) {
    return oerr(res, 'server_error', e instanceof DbError ? 'Fournal\'s database said: ' + e.message : 'Something went wrong.', 500);
  }
}

/* ---------- MCP ---------- */
function unauthorized(req, res, why) {
  const o = origin(req);
  return send(res, 401, { error: 'invalid_token', error_description: why || 'Sign in to Fournal to connect.' },
    { 'WWW-Authenticate': 'Bearer resource_metadata="' + o + '/.well-known/oauth-protected-resource/mcp", scope="fournal"' + (why ? ', error="invalid_token"' : '') });
}
async function open(req) {
  const m = /^Bearer\s+(\S+)$/i.exec(String(req.headers.authorization || ''));
  if (!m) return { none: true };
  const t = C.parseToken(m[1], ['fa1', 'fp1']);
  if (!t) return { bad: true };
  const tok = { id: t.id, hash: await C.sha256hex(t.secret) };
  const r = await rpc('mcp_open', { p_id: tok.id, p_token_hash: tok.hash });
  const g = Array.isArray(r) ? r[0] : r;
  if (!g || !g.wrapped) return { bad: true };
  const raw = await C.unwrapRaw(g.wrapped, t.secret);
  return { J: new Journal(tok, await C.dekOf(raw), !!g.can_write) };
}
const rpcErr = (id, code, message, data) => ({ jsonrpc: '2.0', id: id === undefined ? null : id, error: { code, message, ...(data ? { data } : {}) } });
function versionOf(msg, req) {
  const meta = msg.params && msg.params._meta;
  return (meta && meta['io.modelcontextprotocol/protocolVersion']) || null;
}
async function handle(msg, J, req) {
  const id = msg.id, method = msg.method;
  const asked = versionOf(msg, req);
  if (asked && !VERSIONS.includes(asked) && method !== 'initialize' && method !== 'server/discover')
    return { status: 400, body: rpcErr(id, -32022, 'Unsupported protocol version', { supported: VERSIONS, requested: asked }) };
  const v = asked || String(req.headers['mcp-protocol-version'] || '');
  const modern = v >= '2026-07-28';
  const done = r => ({ body: { jsonrpc: '2.0', id, result: modern ? { resultType: 'complete', ...r, _meta: { 'io.modelcontextprotocol/serverInfo': SERVER, ...(r._meta || {}) } } : r } });
  const caps = { tools: { listChanged: false } };
  switch (method) {
    case 'initialize': {
      const want = msg.params && msg.params.protocolVersion;
      const pv = VERSIONS.includes(want) ? want : '2025-06-18';
      return { body: { jsonrpc: '2.0', id, result: { protocolVersion: pv, capabilities: caps, serverInfo: SERVER, instructions: INSTRUCTIONS } } };
    }
    case 'server/discover':
      return { body: { jsonrpc: '2.0', id, result: { resultType: 'complete', supportedVersions: VERSIONS, capabilities: caps, instructions: INSTRUCTIONS, ttlMs: 3600000, cacheScope: 'public', _meta: { 'io.modelcontextprotocol/serverInfo': SERVER } } } };
    case 'ping':
      return done({});
    case 'tools/list': {
      const tools = TOOLS.filter(t => J.canWrite || t.annotations.readOnlyHint);
      return done(modern ? { tools, ttlMs: 300000, cacheScope: 'private' } : { tools });
    }
    case 'tools/call': {
      const p = msg.params || {};
      if (!TOOLS.some(t => t.name === p.name)) return { body: rpcErr(id, -32602, 'Unknown tool: ' + p.name) };
      try {
        const r = await call(p.name, p.arguments || {}, J);
        return done({ content: [{ type: 'text', text: r.text }], structuredContent: r.data, isError: false });
      } catch (e) {
        if (e instanceof UserError) return done({ content: [{ type: 'text', text: e.message }], isError: true });
        console.error('tool failed', p.name, e && e.message);
        return done({ content: [{ type: 'text', text: 'Fournal could not do that just now' + (e instanceof DbError ? ' (' + e.message + ')' : '') + '.' }], isError: true });
      }
    }
    case 'resources/list': return done({ resources: [] });
    case 'prompts/list': return done({ prompts: [] });
    default:
      return { body: rpcErr(id, -32601, 'Method not found: ' + method) };
  }
}
async function mcp(req, res) {
  /* someone opening the address in a browser gets the page that explains how to connect */
  if (req.method === 'GET' && /text\/html/.test(String(req.headers.accept || ''))) return send(res, 302, null, { Location: '/connect/' });
  if (req.method === 'GET') return send(res, 405, null, { Allow: 'POST' });
  if (req.method === 'DELETE') return send(res, 405, null, { Allow: 'POST' });
  if (req.method !== 'POST') return send(res, 405, null, { Allow: 'POST' });
  let o;
  try { o = await open(req); } catch (e) { return send(res, 503, rpcErr(null, -32603, 'Fournal is not reachable just now.')); }
  if (o.none) return unauthorized(req, res);
  if (o.bad) return unauthorized(req, res, 'This connection was removed or has expired. Connect again.');
  let msg; try { msg = await readBody(req); } catch (e) { return send(res, 400, rpcErr(null, -32700, 'Parse error')); }
  const one = async m => {
    if (!m || typeof m !== 'object' || m.jsonrpc !== '2.0' || typeof m.method !== 'string') return m && m.id !== undefined ? { body: rpcErr(m.id, -32600, 'Invalid request') } : null;
    if (m.id === undefined) return null; /* a notification */
    return handle(m, o.J, req);
  };
  if (Array.isArray(msg)) {
    const out = (await Promise.all(msg.map(one))).filter(Boolean).map(r => r.body);
    return out.length ? send(res, 200, out) : send(res, 202, null);
  }
  if (msg && msg.result !== undefined || msg && msg.error !== undefined) return send(res, 202, null);
  const r = await one(msg);
  if (!r) return send(res, msg && msg.jsonrpc === '2.0' ? 202 : 400, msg && msg.jsonrpc === '2.0' ? null : rpcErr(null, -32600, 'Invalid request'));
  return send(res, r.status || 200, r.body);
}

/* ---------- router ---------- */
module.exports = async function (req, res) {
  cors(res);
  if (req.method === 'OPTIONS') return send(res, 204, null);
  const url = new URL(req.url, 'http://x'), q = url.searchParams;
  const r = q.get('r') || (url.pathname.replace(/^\/api\/mcp\/?/, '') || 'mcp');
  try {
    if (r === 'prm') return send(res, 200, prm(origin(req)), { 'Cache-Control': 'public, max-age=3600' });
    if (r === 'as') return send(res, 200, asm(origin(req)));
    if (r === 'register') return req.method === 'POST' ? register(req, res) : send(res, 405, null, { Allow: 'POST' });
    if (r === 'client') return clientInfo(req, res, q);
    if (r === 'token') return req.method === 'POST' ? token(req, res) : send(res, 405, null, { Allow: 'POST' });
    return mcp(req, res);
  } catch (e) {
    console.error(e);
    return send(res, 500, { error: 'server_error' });
  }
};
module.exports._test = { client, okRedirect, sameRedirect };
