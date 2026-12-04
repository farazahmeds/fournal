# Fournal

A journal that looks and feels like a DOS screen. Open it, type your password, and you're straight into today's entry with the cursor blinking. Everything saves as you type.

## Use

- First visit: choose a password. After that: `PASSWORD:` → Enter → today's entry.
- **F1** or `/help` shows help any time. New accounts see a short welcome the first time.
- **Esc** opens the command line:

| Command | What it does |
|---|---|
| `DIR` | List your entries (numbered) |
| `FIND word` / `FIND #tag` | Search all entries |
| `TAGS` | List your tags with counts |
| `TODAY` / `YESTERDAY` | Open that day's entry |
| `OPEN 12-01` / `OPEN 3` | Open an entry by date or by its number in `DIR`/`FIND` |
| `COPY` | Copy the entry to the clipboard |
| `COLOR GREEN` | Screen colour: `GREEN`, `BRIGHTGREEN`, `AMBER`, `GREY`, `WHITE` (or DOS codes `02 0A 0E 07 0F`) |
| `LOCK` | Lock the journal |
| `AUTOLOCK 10` | Lock after 10 quiet minutes (the default); `AUTOLOCK 0` turns it off |
| `HELP` | Show commands |

### While writing

- `**text**` shows as bright text (DOS high intensity). `/bold` or Ctrl+B inserts it, wrapping any selection.
- `#tag` is highlighted and searchable. `/tag` starts one.
- `/time`, `/date`, `/line` insert the time, the date or a divider.
- Type `/` and the status bar lists matching commands; Enter (or Tab) runs one.

- A line starting with `# ` is a heading; the first one becomes the day's title in `DIR`.
- Coming back to today's page after 30+ quiet minutes adds a dim `── 14:32 ──` line, so one day can hold several sittings.

Entries stay plain text, so they read fine anywhere (exports, Google Drive later).

## Run locally

It is a single static file. Open `index.html` in a browser, or serve the folder:

```sh
npx serve .
```

## Logins and storage

Fournal runs in one of two modes, chosen by `config.js`:

- **Cloud mode** (Supabase keys filled in): log in with email and password. Entries live in Supabase Postgres, and row-level security means each account can only read its own rows. The password is checked by Supabase's server. Your email is remembered, so after the first time you only type the password. Press Enter on an empty password to switch user, and type `NEW` at the email prompt to create an account.
- **Local mode** (keys empty): one password, entries kept in this browser only. The password check happens in the browser, so it is a lock screen, not real security.

### Encryption (cloud mode)

Entries are encrypted in the browser with AES-256-GCM before they are saved anywhere, both in Supabase and in the browser's own copy. Each account has a random key, stored only in encrypted form (wrapped with a PBKDF2 key from the person's password, 310k iterations) in their login's metadata. The database owner sees only ciphertext. Word counts and dates are not encrypted.

There is no password recovery: a forgotten password means the entries can't be decrypted. Entries saved before encryption existed are encrypted on the next login.

In both modes every keystroke is cached in the browser first. If you have logged in on a device before, you can still unlock and write there with no connection; it syncs when you next log in online. Entries written in local mode move into your account the first time you log in.

### Setting up Supabase

1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor**, paste in [`supabase/schema.sql`](supabase/schema.sql) and click **Run**.
3. Open **Project Settings > API** (or **API Keys**) and copy the Project URL and the publishable (anon) key into `config.js`.
4. Optional: in **Authentication > Sign In / Providers > Email**, turn off "Confirm email" if you don't want the confirmation email step.

The Supabase client is kept in `vendor/supabase.js` (supabase-js 2.119.2, MIT, see `vendor/SUPABASE-LICENSE`) and only loads in cloud mode.

## Roadmap

1. Host the static page (Vercel or Cloudflare Pages, both deploy from a private repo).
2. ~~Real accounts and storage~~ done: Supabase Auth + Postgres with row-level security.
3. Optional Google Drive backup: Google OAuth + a scheduled export of entries as `.txt` files.
4. ~~Self-hosted IBM VGA font~~ done.

## Credits

- Font: "Px437 IBM VGA 8x16" (WebPlus build) from [The Ultimate Oldschool PC Font Pack](https://int10h.org/oldschool-pc-fonts/) by VileR, licensed [CC BY-SA 4.0](fonts/oldschool-pc-fonts-LICENSE.txt).
- [supabase-js](https://github.com/supabase/supabase-js), MIT.
