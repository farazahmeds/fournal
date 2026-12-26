/* Opening a journal with Google alone.
   The journal key (DEK) is locked with a random secret that is kept only in the hidden app
   folder of the person's own Google Drive (the drive.appdata permission: Fournal sees nothing
   else there). The account in Supabase holds the locked key (user_metadata.fk_g) but never the
   secret, so neither the database nor Google can open a journal by itself. The browser reads the
   secret straight from Google with the access token (the "pass") that comes back from the sign-in.
   Used by index.html and connect/index.html.

   The recovery key is the way back in when that secret is gone (Fournal removed from the Google
   account, or its hidden data deleted). It is a random code that locks the same DEK, the way a
   password does. */
window.GKey = (() => {
  const SCOPE = 'https://www.googleapis.com/auth/drive.appdata', FILES = 'https://www.googleapis.com/drive/v3/files';
  const te = new TextEncoder();
  const b64 = u8 => btoa(String.fromCharCode(...u8)), unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const rand = n => crypto.getRandomValues(new Uint8Array(n));
  const fileName = uid => 'fournal-key-' + uid + '.json';
  /* why: 'refused' = no permission for the hidden folder, 'gone' = no key in it that opens this
     journal, 'net' = Google could not be reached (try again) */
  const fail = (why, msg) => Object.assign(new Error(msg || why), { why });

  async function call(tok, url, opt) {
    if (!tok) throw fail('refused');
    let r;
    try { r = await fetch(url, { ...opt, cache: 'no-store', headers: { Authorization: 'Bearer ' + tok } }); } catch (e) { throw fail('net'); }
    if (r.ok) return r;
    const t = await r.text().catch(() => '');
    if (r.status === 401 || (r.status === 403 && !/rate ?limit|quota|backendError/i.test(t))) throw fail('refused', 'Google Drive said no (' + r.status + ').');
    throw fail('net', 'Google Drive error ' + r.status + '.');
  }
  /* every secret kept for this account, oldest first (normally one) */
  async function secrets(tok, uid) {
    const q = encodeURIComponent("name='" + fileName(uid) + "' and trashed=false");
    const j = await (await call(tok, FILES + '?spaces=appDataFolder&q=' + q + '&fields=files(id)&orderBy=createdTime&pageSize=20')).json();
    const out = [];
    for (const f of j.files || []) { const s = await read(tok, f.id); if (s) out.push(s); }
    return out;
  }
  async function read(tok, id) {
    const r = await call(tok, FILES + '/' + id + '?alt=media');
    try { const s = (await r.json()).secret; return unb64(s).length === 32 ? s : null; } catch (e) { return null; }
  }
  async function write(tok, uid, secret) {
    const fd = new FormData();
    fd.append('metadata', new Blob([JSON.stringify({ name: fileName(uid), parents: ['appDataFolder'], mimeType: 'application/json' })], { type: 'application/json' }));
    fd.append('file', new Blob([JSON.stringify({ app: 'fournal', v: 1, secret })], { type: 'application/json' }));
    const { id } = await (await call(tok, 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', { method: 'POST', body: fd })).json();
    if (await read(tok, id) !== secret) throw fail('net', 'Google Drive did not keep the key.');
  }
  async function lockKey(secret, uid) {
    const base = await crypto.subtle.importKey('raw', unb64(secret), 'HKDF', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: te.encode('fournal-google-v1'), info: te.encode(uid) }, base, { name: 'AES-GCM', length: 256 }, false, ['wrapKey', 'unwrapKey']);
  }

  /* is the hidden folder open to us? (the person can leave that box unticked at Google) */
  async function allowed(tok) { await call(tok, FILES + '?spaces=appDataFolder&fields=files(id)&pageSize=1'); return true; }

  /* the journal key, opened with the secret in the person's Drive */
  async function open(tok, uid, g, extractable) {
    const d = unb64(g.w);
    for (const s of await secrets(tok, uid)) {
      try { return await crypto.subtle.unwrapKey('raw', d.subarray(12), await lockKey(s, uid), { name: 'AES-GCM', iv: d.subarray(0, 12) }, { name: 'AES-GCM' }, !!extractable, ['encrypt', 'decrypt']); } catch (e) {}
    }
    throw fail('gone');
  }
  /* locks an extractable journal key with a secret in the person's Drive (one already there is
     used again, so another device never loses its way in) and answers what the account keeps */
  async function save(tok, uid, key) {
    let s = (await secrets(tok, uid))[0];
    if (!s) { s = b64(rand(32)); await write(tok, uid, s); }
    const iv = rand(12), w = new Uint8Array(await crypto.subtle.wrapKey('raw', key, await lockKey(s, uid), { name: 'AES-GCM', iv }));
    const out = new Uint8Array(12 + w.length); out.set(iv); out.set(w, 12);
    return { v: 1, w: b64(out) };
  }

  /* recovery keys: 24 letters and digits (120 random bits), without I, L, O and U */
  const ABC = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  const newCode = () => [...rand(24)].map((x, i) => (i && i % 4 === 0 ? '-' : '') + ABC[x & 31]).join('');
  /* a typed one, however it was typed; null when it cannot be one */
  const asCode = v => { const s = String(v || '').toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1'); return /^[0-9A-HJKMNP-TV-Z]{24}$/.test(s) ? s.match(/.{4}/g).join('-') : null; };
  /* what may open this journal with typed text: [text, salt, locked key, rounds], in the order to try */
  function ways(v, md) {
    const code = asCode(v), r = md.fk_rec, L = [];
    if (md.fk_wrapped && !md.fk_nopw) L.push([v, md.fk_salt, md.fk_wrapped, md.fk_iter || 310000]);
    if (code && md.fk_wrapped && md.fk_nopw) L.push([code, md.fk_salt, md.fk_wrapped, md.fk_iter || 310000]);
    if (code && r && r.w) L.push([code, r.s, r.w, r.i]);
    return L;
  }
  /* ---------- the sign-in itself ----------
     Straight from this page to Google and back (config.js: googleDirect), so Google's screen names this
     site instead of the login service's address, and Google's pass for the hidden folder comes to this
     browser only. Google answers in the address, after the #: an ID token (who you are, which Supabase
     turns into a session) and the pass. The address of this page must be an authorised redirect URI of
     the OAuth client. */
  const FLOW = 'fournal:gflow';
  const b64u = u8 => b64(u8).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  async function go(client, path, { hint, consent } = {}) {
    const st = b64u(rand(24)), nonce = b64u(rand(24)); /* Google gets the nonce hashed, Supabase checks it against the plain one */
    const hashed = [...new Uint8Array(await crypto.subtle.digest('SHA-256', te.encode(nonce)))].map(x => x.toString(16).padStart(2, '0')).join('');
    sessionStorage.setItem(FLOW, JSON.stringify({ st, nonce, t: Date.now() }));
    location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: client, redirect_uri: location.origin + path, response_type: 'id_token token',
      scope: 'openid email profile ' + SCOPE, state: st, nonce: hashed, ...(hint ? { login_hint: hint } : {}), ...(consent ? { prompt: 'consent' } : {}) }));
  }
  /* back from Google? null when the address holds no answer of this kind. An answer nobody here asked for is refused. */
  function back() {
    const q = new URLSearchParams(location.hash.slice(1));
    if (!q.get('id_token') && !(q.get('state') && q.get('error'))) return null;
    let f = null; try { f = JSON.parse(sessionStorage.getItem(FLOW)); sessionStorage.removeItem(FLOW); } catch (e) {}
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    if (!f || f.st !== q.get('state') || Date.now() - f.t > 36e5) return { ok: false, why: 'state' };
    return q.get('error') ? { ok: false, why: q.get('error') } : { ok: true, idt: q.get('id_token'), nonce: f.nonce, pass: q.get('access_token') || '' };
  }
  /* the session. The pass is not sent along: Supabase does not need it (it only notes that it is missing). */
  async function session(sb, b) {
    let r; try { r = await sb.auth.signInWithIdToken({ provider: 'google', token: b.idt, nonce: b.nonce }); } catch (e) { r = { error: e }; }
    if (!r.error && r.data && r.data.user) return { user: r.data.user };
    const m = String((r.error && r.error.message) || '');
    return { user: null, net: !r.error || !r.error.status || r.error.status >= 500, msg: m };
  }
  return { go, back, session, SCOPE, allowed, open, save, newCode, asCode, ways };
})();
