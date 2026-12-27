# Running your own Fournal

[Back to the README](../README.md)

## Run locally

It is a single static file. Open `index.html` in a browser, or serve the folder:

```sh
npx serve .
```

## Logins and storage

Fournal runs in one of two modes, chosen by `config.js`:

- **Cloud mode** (Supabase keys filled in): log in with email and password. Entries live in Supabase Postgres, and row-level security means each account can only read its own rows. The password is checked by Supabase's server. Your email is remembered, so after the first time you only type the password. Press Enter on an empty password to switch user, and type `NEW` at the email prompt to create an account.
- **Offline mode** (type `OFFLINE` at the first screen, `LOCAL` also works, or automatically when the keys are empty): an email and password that exist only in this browser, no server. A journal made before offline emails opens the first time you type an email and its old password. Entries are encrypted with the same AES-256-GCM scheme, and the wrapped key is kept in the browser. Nothing leaves the device, nothing syncs, and there is no password reset. Back up with `EXPORT`.

### Encryption (cloud mode)

Entries are encrypted in the browser with AES-256-GCM before they are saved anywhere, both in Supabase and in the browser's own copy. Each account has a random key, stored only in encrypted form (wrapped with a PBKDF2 key from the person's password, 310k iterations) in their login's metadata. The database owner sees only ciphertext. Word counts and dates are not encrypted.

With Google sign-in no password is needed: the same key is locked with a random secret kept in the hidden app folder of the person's own Google Drive ([`gkey.js`](../gkey.js)), and a recovery key is the backup. See [Google sign-in](#google-sign-in).

For email accounts there is no password recovery: a forgotten password means the entries can't be decrypted. Entries saved before encryption existed are encrypted on the next login.

In both modes every keystroke is cached in the browser first. If you have logged in on a device before, you can still unlock and write there with no connection; it syncs when you next log in online. An OFFLINE journal stays separate from any account on the same browser.

### Setting up Supabase

1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor**, paste in [`supabase/schema.sql`](../supabase/schema.sql) and click **Run**.
3. Open **Project Settings > API** (or **API Keys**) and copy the Project URL and the publishable (anon) key into `config.js`.
4. For `SHARE` (one page by link, and writing together): also run [`supabase/share.sql`](../supabase/share.sql). The shared copy is encrypted with a key that lives only in the link's `#` part, so the database cannot read it. Live updates use Supabase Realtime broadcast (on by default).
5. For `BOARDS` (task boards, alone or shared): also run [`supabase/boards.sql`](../supabase/boards.sql). Every list, card and comment is encrypted with the board's own key, which travels only in the invite link's `#` part and, for each person on the board, sealed with their own journal key. The database sees who is on which board and, for cards with a reminder, the due time. Without it, boards stay on the device and go up once it is run.
6. For board emails (reminders, finished tasks, new tasks and @mentions): make a [Resend](https://resend.com) account, verify your domain there, put its API key in the Supabase vault (`select vault.create_secret('re_...', 'resend_key');`, never in the repo), then run [`supabase/boards-email.sql`](../supabase/boards-email.sql). It turns on pg_cron and pg_net and sends a batch every minute. Emails carry no task text unless a board's owner turns on "Task names in emails".
7. For `MCP` (connecting AI apps such as Claude, ChatGPT, Gemini or Cursor): run [`supabase/mcp.sql`](../supabase/mcp.sql). See [AI apps (MCP)](guide.md#ai-apps-mcp).
8. For **Help > Report a bug**: run [`supabase/bugs.sql`](../supabase/bugs.sql). Reports land in the `bug_reports` table; if you have also run `owner.sql` and set up the Resend key from step 6, each one is emailed to the owner account too. Change the sender to your own domain: `update public.bug_cfg set from_addr = 'Bugs <bugs@your-domain>';`. The email link the form offers when it cannot send uses the address in `index.html` (search for `hello@`).
9. For **Settings > Storage** (how much room each person has left): run [`supabase/storage.sql`](../supabase/storage.sql). Everyone's share is the space you have divided by the people you plan for, 450 MB for 45 people (10 MB each) unless you change it: `update public.storage_plan set space_mb = 7500, people = 300;`. At the limit new files cannot be added to that person's boards; writing always saves.
10. Optional: in **Authentication > Sign In / Providers > Email**, turn off "Confirm email" if you don't want the confirmation email step.

### Google sign-in

1. In [Google Cloud](https://console.cloud.google.com), turn on the **Google Drive API** and make an OAuth client (web application) with the redirect URI `https://<your-project>.supabase.co/auth/v1/callback`.
2. Under **Google Auth Platform > Data Access**, add the scope `https://www.googleapis.com/auth/drive.appdata` (non-sensitive). Under **Audience**, publish the app.
3. Optional: put the client ID in `config.js` as `googleClientId`, set `googleDirect: true`, and add `https://<your-site>/` and `https://<your-site>/connect/` to the client's redirect URIs. Google's screen then names your site instead of `<your-project>.supabase.co`. After **Verify branding** in Google Cloud it shows the app's name.
4. In Supabase, **Authentication > Sign In / Providers > Google**: turn it on with that client's ID and secret. Under **URL Configuration**, allow `https://<your-site>/` and `https://<your-site>/connect/`.

If the Drive permission is missing or refused, Fournal asks for a journal password instead.

### Google Calendar

Settings > Calendar can show someone's Google events on the Fournal calendar (read only), and write to-dos, reminders and board cards to a calendar of its own in their Google account. It uses the same OAuth client (`googleClientId`), with your site under **Authorized JavaScript origins**.

1. In Google Cloud, turn on the **Google Calendar API**.
2. Under **Google Auth Platform > Data Access**, add the scopes `https://www.googleapis.com/auth/calendar.events.owned.readonly` (showing events) and `https://www.googleapis.com/auth/calendar.app.created` (writing, only to calendars Fournal made). The page shows which ones Google counts as sensitive. Until it has [verified those](https://developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification), people see a warning screen and at most 100 can connect, ever.
3. Try it by opening `https://<your-site>/?gcal=1`, which shows the switches in that browser only (`?gcal=0` hides it).
4. Once Google has approved them, set `googleCalendar: true` in `config.js`.

The Supabase client is kept in `vendor/supabase.js` (supabase-js 2.119.2, MIT, see `vendor/SUPABASE-LICENSE`) and only loads in cloud mode.

## Owner view

`USERS` shows the site owner how many people use Fournal: accounts, new sign-ups, who logged in or wrote in the last 7 and 30 days, and sign-ups per month. It returns counts only, never emails or entries. To turn it on, open `supabase/owner.sql`, put your email on the marked line, and run it in Supabase > SQL Editor. The database checks every call against a private `owners` table, so for anyone else the command is just "Bad command".

## Credits

- Font: "Px437 IBM VGA 8x16" (WebPlus build) from [The Ultimate Oldschool PC Font Pack](https://int10h.org/oldschool-pc-fonts/) by VileR, licensed [CC BY-SA 4.0](../fonts/oldschool-pc-fonts-LICENSE.txt).
- [supabase-js](https://github.com/supabase/supabase-js), MIT.
