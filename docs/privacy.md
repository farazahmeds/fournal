# Privacy FAQ

[Back to the README](../README.md)

**Can the person who runs Fournal read my journal?**
No. Your entries are encrypted in your own browser (AES-256-GCM) before they are sent anywhere. The database only ever receives scrambled ciphertext, and the key to unscramble it is locked with your password, or with a secret in your own Google account, and the site owner has neither.

**How does that work, in short?**
When you make an account, your browser creates a random secret key. That key is locked with a second key made from your password (PBKDF2-SHA256, 310,000 rounds, a random salt per person), and only the locked version is stored. When you log in, your browser unlocks the key and uses it to encrypt and decrypt your entries. On your own device it stays unlocked between visits: the opened key is kept in the browser's IndexedDB as a non-exportable key (usable, never readable), and your password is never stored. Typing `LOCK` forgets it, `SIGNOUT` also forgets your email on that device, `AUTOLOCK 15` locks by itself after 15 quiet minutes (`AUTOLOCK OFF`: only when you type LOCK), and `REMEMBER OFF` makes the device ask every time, for shared computers.

**Can I skip the account and the server altogether?**
Yes. Type `OFFLINE` on the first screen and choose an email and password. They exist only on that device (the email is just a name for your journal, never sent or checked), and the journal is encrypted with your password and kept in this browser only. Several people can each keep one on the same device. Nothing is sent to any server, and you can confirm it in the Network tab. The catch: it doesn't sync between devices, and clearing the browser's data erases it, so use `EXPORT` now and then to keep a backup.

**How does the encryption work?**
When you make an account, your browser creates a random 256-bit key that encrypts your entries with AES-256-GCM, a fresh random nonce for every save. Your password is stretched with PBKDF2 (SHA-256, 310,000 rounds, random salt) into a second key that locks the first; only that locked copy is stored with your account. On login your browser unlocks it and keeps it as a non-exportable CryptoKey in IndexedDB until you type `LOCK` (with `REMEMBER OFF`, in memory only). OFFLINE mode uses the same scheme with the locked key kept in the browser; the password itself is never stored, not even as a hash.

**What does the site owner see?**
An owner-only `USERS` command shows counts (accounts, sign-ups, recent logins and writing). Like any site with logins, the owner can see account emails in Supabase. Never your words.

**What is not encrypted?**
Your email address, which days you wrote on and when you last saved, the word count of each day, and your colour setting. The words you write, including titles and #tags, are encrypted.

**Does my password leave my computer?**
Yes, once, to log you in, like on any website. It travels over HTTPS to Supabase (the login service), which stores only a hash of it. The encryption key is derived from it separately, in your browser. This means you are trusting that the site's code does what this page says, which is why the code is public: you can read [`index.html`](../index.html) (search for `wrapDek` and `enc(`) to check.

**How does Google open my journal without a password?**
The journal key is locked with a random secret, and that secret is kept in a hidden app folder in your own Google Drive (the `drive.appdata` permission, which reaches nothing else there). Fournal's database has the locked key but not the secret; Google has the secret but not your entries. On sign-in, Google gives your browser an access token that lasts about an hour, and your browser reads the secret from Google with it. Only if Supabase does not accept that sign-in is it done through Supabase instead, which then passes the token on. Fournal does not store the token. Whoever can get into your Google account can open your journal. The code is in [`gkey.js`](../gkey.js).

**What if I remove Fournal from my Google account?**
Google then deletes the hidden folder. Your recovery key (Settings > Account), or your journal password if it ever had one, opens the journal and puts a new secret there. Keep a copy of the recovery key outside Fournal: without either, nobody can open the journal.

**What if I forget my password?**
If Google opens your journal, you don't need it. Otherwise your entries can't be recovered. Nobody holds a spare key, which is the point. Pick a password you will remember.

**Is anything stored on my device?**
A copy of your entries is kept in your browser so you can write offline. That copy is encrypted too.

**Can I install it and use it offline?**
Yes. Type `INSTALL` for the steps (Chrome or Edge: the install icon in the address bar; Android: menu, Install app; iPhone: Share, Add to Home Screen). Installed, it opens with no connection after one online login. Writing done offline is saved on the device, encrypted, and sent up when the connection is back. If the same day also changed elsewhere meanwhile, the newer version is kept and the other is in that day's History (a scratch page's other version is saved as a scratch page beside it). The service worker (`sw.js`) always fetches the newest version first, so every update to the site reaches installed apps on their next open; a window left open loads it at its next lock.

**Can I check what the server sees?**
Yes. Open your browser's developer tools, go to the Network tab, and write a few words. The saved `body` starts with `enc1:` followed by unreadable text.

Full policy: [www.fournal.net/privacy](https://www.fournal.net/privacy) · Terms: [www.fournal.net/terms](https://www.fournal.net/terms)
