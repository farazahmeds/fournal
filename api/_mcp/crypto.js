/* Fournal MCP: keys and tokens.
   A token is "<prefix>_<grant id>_<secret>". The secret is 32 random bytes and is never stored:
   the database keeps its SHA-256 hash (to find and check the grant) and the person's journal
   key (DEK) wrapped with AES-GCM under HKDF(secret). So the key is only ever unwrapped in
   memory, for one request, by someone holding the token. The connect page (/connect) does the
   same in the browser for the first wrap. */
'use strict';
const { webcrypto } = require('node:crypto');
const subtle = webcrypto.subtle;
const te = new TextEncoder(), td = new TextDecoder();

const b64 = u8 => Buffer.from(u8).toString('base64');
const unb64 = s => new Uint8Array(Buffer.from(String(s || ''), 'base64'));
const b64u = u8 => Buffer.from(u8).toString('base64url');
const unb64u = s => new Uint8Array(Buffer.from(String(s || ''), 'base64url'));
const rand = n => webcrypto.getRandomValues(new Uint8Array(n));

async function sha256hex(s) {
  const h = new Uint8Array(await subtle.digest('SHA-256', typeof s === 'string' ? te.encode(s) : s));
  return Buffer.from(h).toString('hex');
}
/* PKCE S256: base64url(sha256(verifier)) */
async function s256(verifier) {
  return b64u(new Uint8Array(await subtle.digest('SHA-256', te.encode(String(verifier || '')))));
}

const SALT = te.encode('fournal-mcp-v1'), INFO = te.encode('dek-wrap');
async function wrapKeyOf(secret) {
  const base = await subtle.importKey('raw', secret, 'HKDF', false, ['deriveKey']);
  return subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: SALT, info: INFO }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
/* raw DEK bytes <-> wrapped text (base64 of iv + ciphertext) */
async function wrapRaw(raw, secret) {
  const iv = rand(12), c = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv }, await wrapKeyOf(secret), raw));
  const out = new Uint8Array(12 + c.length); out.set(iv); out.set(c, 12); return b64(out);
}
async function unwrapRaw(wrapped, secret) {
  const d = unb64(wrapped);
  return new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: d.subarray(0, 12) }, await wrapKeyOf(secret), d.subarray(12)));
}
const dekOf = raw => subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);

/* the app's own page format: "enc1:" + base64(iv + AES-GCM ciphertext), no extra data */
async function enc(dek, text) {
  const iv = rand(12), c = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv }, dek, te.encode(text)));
  const out = new Uint8Array(12 + c.length); out.set(iv); out.set(c, 12); return 'enc1:' + b64(out);
}
async function dec(dek, s) {
  s = String(s || ''); if (!s.startsWith('enc1:')) return s;
  const d = unb64(s.slice(5));
  return td.decode(await subtle.decrypt({ name: 'AES-GCM', iv: d.subarray(0, 12) }, dek, d.subarray(12)));
}

/* tokens: fc1 = one-time code, fa1 = access token, fr1 = refresh token, fp1 = pasted personal token */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
function makeToken(prefix, id) {
  const secret = rand(32);
  return { token: prefix + '_' + id.replace(/-/g, '') + '_' + b64u(secret), secret };
}
function parseToken(t, prefixes) {
  const m = /^(f[carp]1)_([0-9a-f]{32})_([A-Za-z0-9_-]{43})$/.exec(String(t || '').trim());
  if (!m || (prefixes && !prefixes.includes(m[1]))) return null;
  const h = m[2], id = h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  if (!UUID.test(id)) return null;
  const secret = unb64u(m[3]); if (secret.length !== 32) return null;
  return { prefix: m[1], id, secret };
}

module.exports = { b64, unb64, b64u, unb64u, rand, sha256hex, s256, wrapRaw, unwrapRaw, dekOf, enc, dec, makeToken, parseToken };
