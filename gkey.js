/* Opening a journal with Google alone.
   The journal key (DEK) is locked with a random secret that is kept only in the hidden app
   folder of the person's own Google Drive (the drive.appdata permission: Fournal sees nothing
   else there). The account in Supabase holds the locked key (user_metadata.fk_g) but never the
   secret, so neither the database nor Google can open a journal by itself. The browser reads the
   secret straight from Google with the access token that comes back from the sign-in.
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
  return { SCOPE, allowed, open, save, newCode, asCode, ways };
})();
