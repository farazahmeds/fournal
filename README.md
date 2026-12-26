<p align="center"><img src="docs/banner.png" alt="FOURNAL" width="600"></p>

# Fournal

A journal that looks and feels like a DOS screen. Open it, type your password, and you're straight into today's entry with the cursor blinking. Everything saves as you type.

*Born out of vacation boredom and access to far too many AI tokens. No productivity was harmed in the making of this journal, mostly because there wasn't any to begin with.*

**Try it at [www.fournal.net](https://www.fournal.net).** On the first screen, type `NEW` to make an account, or `OFFLINE` to keep your journal on your device only: you pick an email and password, and they never leave the device.

## Why

Fournal was born out of necessity. As a graduate student I needed a place for uninterrupted, focused writing: no feeds, no pings, no streaks. Just a quiet page that opens on today and saves by itself. Questions, ideas or bugs: [hello@fournal.net](mailto:hello@fournal.net).

## Privacy FAQ

**Can the person who runs Fournal read my journal?**
No. Your entries are encrypted in your own browser (AES-256-GCM) before they are sent anywhere. The database only ever receives scrambled ciphertext, and the key to unscramble it is locked with your password, which the site owner doesn't have.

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
Yes, once, to log you in, like on any website. It travels over HTTPS to Supabase (the login service), which stores only a hash of it. The encryption key is derived from it separately, in your browser. This means you are trusting that the site's code does what this page says, which is why the code is public: you can read [`index.html`](index.html) (search for `wrapDek` and `enc(`) to check.

**What if I forget my password?**
Your entries can't be recovered. Nobody holds a spare key, which is the point. Pick a password you will remember.

**Is anything stored on my device?**
A copy of your entries is kept in your browser so you can write offline. That copy is encrypted too.

**Can I install it and use it offline?**
Yes. Type `INSTALL` for the steps (Chrome or Edge: the install icon in the address bar; Android: menu, Install app; iPhone: Share, Add to Home Screen). Installed, it opens with no connection after one online login. Writing done offline is saved on the device, encrypted, and sent up when the connection is back. If the same day also changed elsewhere meanwhile, the newer version is kept and the other is in that day's History (a scratch page's other version is saved as a scratch page beside it). The service worker (`sw.js`) always fetches the newest version first, so every update to the site reaches installed apps on their next open; a window left open loads it at its next lock.

**Can I check what the server sees?**
Yes. Open your browser's developer tools, go to the Network tab, and write a few words. The saved `body` starts with `enc1:` followed by unreadable text.

Full policy: [www.fournal.net/privacy](https://www.fournal.net/privacy) · Terms: [www.fournal.net/terms](https://www.fournal.net/terms)

## Use

On Home, choose **Customize Home** beside the date to show or hide Journal,
Scratch, T0D0, Boards and Time capsule. Hover over a heading and choose **×**
to hide that section without deleting its contents. Drag a section by
its heading and drop it on another section to put it below that one, at the
side of a column to give it a column of its own, or on a heading in another
column to swap the two. A line shows where it will land. Clicking or tapping
the heading opens a menu with the same moves. **Restore default layout** brings back Journal and Scratch.

- First visit: type `NEW` (account, synced) or `OFFLINE` (this device only, with an email and password that never leave it), then choose a password. After that: `PASSWORD:` → Enter → today's entry. An empty password switches back to the first screen.
- **F1** or `/help` shows help any time. New accounts see a short welcome the first time.
- **Esc** opens the command line (on a phone, tap `[ ESC ]` at the bottom of the screen):

| Command | What it does |
|---|---|
| `DIR` (`TREE`) | Two trees side by side (stacked on a phone): journal (year > month > day) and scratch pages. Click/tap or arrow keys + Enter to open and close, Tab for the next tree. Click selects and double-click opens on a computer (tap opens on a phone). `[+] new scratch` makes one right there, named on the command line; F2 or `rename` renames a page (its `# ` title). Scratch pages can go in folders (folder icon `new folder`), drag a page onto a folder (hold, then tap, on a phone), tap a folder for rename/remove (F2 renames). Folders nest as deep as you like: right-click a folder for `New subfolder`, or `Move to folder` to put a whole folder inside another (a folder's `p` is the folder it sits in). `Pin to top` (right-click) keeps a folder or scratch page above the rest, with a small pin on its icon; a folder with anything pinned inside it counts as pinned (`pin` map in `zfolders`). Folders are saved encrypted as one `zfolders` row in the shorts table (named after the shorts Fournal once had; they are scratch pages now) |
| `SCRATCH` / `/scratch` | A new blank page with no date: random name unless it has a `# ` title, saves like the rest, `/end` goes back. Scratch-only `/commands` are plugins (`Scratch.use`) |
| `DIR /N` (`LIST`) | Table of your entries: number, date, day, words and title |
| `FIND words` / `FIND #label` | Search every entry (titles, text and labels). Every word must appear, in any order. `FIND #work` (or `LABEL work`) shows just the paragraphs labelled `#work`, with their dates. `SEARCH` works too, and **Ctrl+F** opens it |
| `LABELS` / `TAGS` | List your labels with counts |
| `TODAY` / `YESTERDAY` | Open that day's entry |
| `OPEN 12-01` / `OPEN 3` | Open an entry by date or by its number in `DIR /N`/`FIND` |
| `CONFIG` / `/config` | Every setting in one window (also Settings on the home screen): Themes, Fonts, Writing, Sharing, Connectivity, Auto-lock and more; a change takes at once. In `THEME DOS`, one text page like a DOS `CONFIG.SYS`: `COLOR`, `SIZE`, `WIDTH`, `CURSOR`, `FOCUS`, `SOUND`, `SAVER`, `AUTOLOCK`, plus `REMEMBER` and `BACKUP` for this device. Each has a dim `REM` note with its allowed values; change one and press ESC to save (Ctrl+S saves and stays). Lines it doesn't understand are underlined and skipped. Your settings are kept per journal and, for cloud accounts, in the account, so they follow you to other devices |
| `COPY` | Copy the entry to the clipboard |
| `COLOR GREEN` | Screen colour: `GREEN`, `BRIGHTGREEN`, `AMBER`, `GREY`, `WHITE`, `CRT` (soft blue-grey with a faint phosphor glow, like an old monitor) (or DOS codes `02 0A 0E 07 0F`) |
| `LOCK` | Lock the journal |
| `AUTOLOCK 10` | Lock after 10 quiet minutes, with the screen saver (also Settings > Auto-lock). Off by default: once logged in, Fournal never locks by itself. `AUTOLOCK OFF` turns it off again. With `REMEMBER OFF` it starts at 10 minutes |
| `/pom` / `/pomodoro` | Pomodoro: 25 min work, then a quiet see-through "take a 5 min break" note, on repeat (`/pom 50 10` for your own lengths). `/pomoff` stops it. Nothing ticks on screen; `/timers` shows the time left |
| `/remindme 10 tea` | A quiet note after 10 minutes. On the lock screen it only says a reminder is waiting |
| `/stopwatch` | Start, and again to stop, a stopwatch |
| `/timeme` | Time spent writing (counts while you type, pauses after a quiet minute) and on screen: today, this session, last 7 days. Kept in this browser only. `/timeme off` stops counting |
| `/timers` | What is running; `/timers off` stops everything. Timers survive a reload. A soft chime plays only if `SOUND ON` |
| `SAVER BIRDS` | Screen saver when the journal locks: `BIRDS` (default), `STARS`, `LOGO` or `OFF`. Slow and dim, never shows your writing; any key brings back the password, and it returns after a quiet minute |
| `CAL` | Month calendar with the days you wrote marked; type a day number to open it (`CAL 11`, `CAL PREV`, `CAL NEXT`) |
| `STATS` | Your writing as charts: a column for each of the last 30 days, or for the days or words of each month, a month × day grid of words written each day (the stronger the tile, the more you wrote; five steps based on your own days, click one to open it, arrows for other years), days of the week, top tags and moods, plus a few plain numbers (words, average, longest day, busiest month). `STATS 2025` opens that year's grid. Only when you ask for it. |
| `MOOD` | Your year of moods: a month-by-day grid of coloured squares (click a day to open it), a smoothed line of lighter and heavier days through the year, the moods you note most, month by month (which way each month moved), by day of the week, words written on lighter and heavier days, how moods line up with your `#labels`, moods that come together, and the last 30 days next to the 30 before. `MOOD 2025` another year, `MOOD calm` the days you felt calm, `MOOD LOW` a whole kind. Only when you type it |
| `SIZE 24` | Font size in pixels; `SIZE +` / `SIZE -` change it by 1, `SIZE AUTO` fits the screen again. Remembered in this browser |
| `THEN` | What you wrote on this date in past months and years |
| `STAR` / `STARS` | Star the open day (adds a `#star` tag, so it stays encrypted) / list starred days. `UNSTAR` removes it |
| `FOCUS` | Keeps the line you're on in the middle of the screen and dims the other paragraphs. `FOCUS` again turns it off |
| `WIDTH 60` | Narrower text column; `WIDTH AUTO` for full width |
| `SOUND ON` | Typewriter clicks while you type (off by default); `SOUND OFF` |
| `IMPORT` | Bring entries back from an `EXPORT` file. New days are added; a day with different text gets the imported text below a `── imported ──` line |
| `BACKUP` | Back up every entry to your Google Drive, still encrypted, as `fournal-backup.json`. The first time turns on a daily backup at login; `BACKUP OFF` stops it, `BACKUP STATUS` shows the last one |
| `RESTORE` | Bring entries back from the Drive backup (same merge rules as `IMPORT`) |
| `CLS` / `CLEAR` | A fresh, empty screen to write on. Nothing is deleted: it's the same entry, and scrolling up shows what you wrote before |
| `CURSOR BLOCK` | Block cursor `█` instead of the default underscore `_`; `CURSOR LINE` brings the underscore back |
| `TITLE My day` | Set the open day's title |
| `EXPORT` | Download all entries as one `.txt` file (not encrypted, so keep it safe) |
| `FAQ` | How your privacy works (also works at the login screen) |
| `HELP` | Show commands |

### While writing

- `**text**` shows as bright text (DOS high intensity). `/bold` or Ctrl+B inserts it, wrapping any selection.
- `*text*` shows in italics (`/italic` or Ctrl+I) `~~text~~` is struck through (`/strike` or Ctrl+Shift+X) and `__text__` is underlined (`/underline` or Ctrl+U). The same command again, right where the style ends, steps out of it; `/endstrike` also ends a strike. Pressing Space then Backspace at the end of a style, or Enter, also ends it. The markers stay in the text (dim, or blank for underline), so EXPORT and FIND see plain text.
- Labels: `#work` (or `/label work` then Enter, or `\label work`) labels the paragraph it sits in. A line of nothing but labels labels the whole day. Each label shows as a coloured chip, the same colour everywhere, and is stored as plain `#work` text.
- `/mood calm` notes a mood for the day: a dim list of moods shows under the line as you type (Tab picks the first, Enter saves). `/mood calm tired` notes two; any word of your own works (`/mood over the moon` is one). It becomes a dim `[mood] calm, tired` line in the day's own text, so it is encrypted, synced, exported and found by `FIND` like everything else, with no extra table. Delete the line to remove it.
- `/time`, `/date`, `/line` insert the time, the date or a divider.
- `/table(2,3)` inserts an empty table with 2 rows and 3 columns (`/table 2,3` and `/table 2x3` work too; plain `/table` is 2×2), drawn with DOS box lines. Type in a cell and the table lines itself up; Tab goes to the next cell (and adds a row at the end), Enter adds a row, Enter on an empty last row leaves the table, `/col` adds a column and `/row` a row. It's saved as plain text, so FIND, EXPORT and backups see it as normal text.
- `/bullet` starts a `•` list. Enter starts the next point; Enter on an empty point ends the list.
- `/numbers` starts a `1.` list. Enter adds the next number; Enter on an empty item ends the list. Any line starting `1. `, `2. ` ... carries on the same way.
- `/center` and `/right` move the cursor to the middle or the right of a fresh line, like a typewriter tab; what you type then flows normally from there. `/left` goes back to the start of the line. It's just spaces, so it stays plain text.
- `/cls` or `/clear` gives you a fresh screen, same as `CLS`; the text stays above.
- Type `/` and the status bar lists matching commands; Enter (or Tab) runs one.

- `/title` gives the day a title (it adds a `# ` line at the top, or jumps to the one that's there). A line starting with `# ` is a heading; the first one is the day's title in `DIR`.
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
- **Offline mode** (type `OFFLINE` at the first screen, `LOCAL` also works, or automatically when the keys are empty): an email and password that exist only in this browser, no server. A journal made before offline emails opens the first time you type an email and its old password. Entries are encrypted with the same AES-256-GCM scheme, and the wrapped key is kept in the browser. Nothing leaves the device, nothing syncs, and there is no password reset. Back up with `EXPORT`.

### Encryption (cloud mode)

Entries are encrypted in the browser with AES-256-GCM before they are saved anywhere, both in Supabase and in the browser's own copy. Each account has a random key, stored only in encrypted form (wrapped with a PBKDF2 key from the person's password, 310k iterations) in their login's metadata. The database owner sees only ciphertext. Word counts and dates are not encrypted.

There is no password recovery: a forgotten password means the entries can't be decrypted. Entries saved before encryption existed are encrypted on the next login.

In both modes every keystroke is cached in the browser first. If you have logged in on a device before, you can still unlock and write there with no connection; it syncs when you next log in online. An OFFLINE journal stays separate from any account on the same browser.

### Setting up Supabase

1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor**, paste in [`supabase/schema.sql`](supabase/schema.sql) and click **Run**.
3. Open **Project Settings > API** (or **API Keys**) and copy the Project URL and the publishable (anon) key into `config.js`.
4. For `SHARE` (one page by link, and writing together): also run [`supabase/share.sql`](supabase/share.sql). The shared copy is encrypted with a key that lives only in the link's `#` part, so the database cannot read it. Live updates use Supabase Realtime broadcast (on by default).
5. For `BOARDS` (task boards, alone or shared): also run [`supabase/boards.sql`](supabase/boards.sql). Every list, card and comment is encrypted with the board's own key, which travels only in the invite link's `#` part and, for each person on the board, sealed with their own journal key. The database sees who is on which board and, for cards with a reminder, the due time. Without it, boards stay on the device and go up once it is run.
6. For board emails (reminders, finished tasks, new tasks and @mentions): make a [Resend](https://resend.com) account, verify your domain there, put its API key in the Supabase vault (`select vault.create_secret('re_...', 'resend_key');`, never in the repo), then run [`supabase/boards-email.sql`](supabase/boards-email.sql). It turns on pg_cron and pg_net and sends a batch every minute. Emails carry no task text unless a board's owner turns on "Task names in emails".
7. For `MCP` (connecting AI apps such as Claude, ChatGPT, Gemini or Cursor): run [`supabase/mcp.sql`](supabase/mcp.sql). See [AI apps (MCP)](#ai-apps-mcp).
8. Optional: in **Authentication > Sign In / Providers > Email**, turn off "Confirm email" if you don't want the confirmation email step.

The Supabase client is kept in `vendor/supabase.js` (supabase-js 2.119.2, MIT, see `vendor/SUPABASE-LICENSE`) and only loads in cloud mode.

## AI apps (MCP)

Fournal is an [MCP](https://modelcontextprotocol.io) server, so any AI app that can add a remote MCP server (a "custom connector") can use it: Claude, ChatGPT, Gemini, Cursor, VS Code and others. Add `https://www.fournal.net/mcp` in the app. It sends you to `/connect`, where you sign in and type your Fournal password; that unlocks your journal key in your browser, which wraps it with a fresh random secret for that app alone (only the wrapped copy and the secret's hash are stored, in `mcp_grants`). The app gets the secret back as its OAuth token, and on each request the server (`api/mcp.js`, a Vercel function) unwraps the key in memory, answers, and forgets it. Tools: `search`, `list_journal_days`, `read_journal`, `list_scratch_pages`, `read_scratch_page`, `list_todos`, and, if you allow it when connecting, `add_todo` and `create_scratch_page` (they never change or delete anything). `MCP` in Fournal lists connected apps; `MCP REMOVE n` cuts one off at once; `MCP TOKEN` makes a pasted token for apps without sign-in. OAuth: Dynamic Client Registration and Client ID Metadata Documents, PKCE (S256), refresh tokens that rotate. OFFLINE journals cannot connect.

## Owner view

`USERS` shows the site owner how many people use Fournal: accounts, new sign-ups, who logged in or wrote in the last 7 and 30 days, and sign-ups per month. It returns counts only, never emails or entries. To turn it on, open `supabase/owner.sql`, put your email on the marked line, and run it in Supabase > SQL Editor. The database checks every call against a private `owners` table, so for anyone else the command is just "Bad command".

## Roadmap

1. Host the static page (Vercel or Cloudflare Pages, both deploy from a private repo).
2. ~~Real accounts and storage~~ done: Supabase Auth + Postgres with row-level security.
3. Optional Google Drive backup: Google OAuth + a scheduled export of entries as `.txt` files.
4. ~~Self-hosted IBM VGA font~~ done.

## Credits

- Font: "Px437 IBM VGA 8x16" (WebPlus build) from [The Ultimate Oldschool PC Font Pack](https://int10h.org/oldschool-pc-fonts/) by VileR, licensed [CC BY-SA 4.0](fonts/oldschool-pc-fonts-LICENSE.txt).
- [supabase-js](https://github.com/supabase/supabase-js), MIT.

## Package Manager

Open **Package Manager** at the bottom left of Home or enter `PACKAGES`.
Install Alarm Clock, open it from **Installed Plugins**, select a time and choose **Set alarm**. Keep Fournal
open and unlocked for delivery. Packages and alarm messages stay in this
browser in unencrypted storage. Use **Tools → Installed Plugins** to reopen a tool.
Follow a GitHub collection under **Manage update sites**. GitHub requests
only happen when reviewing an import, following a site or checking for updates. See the [package project](packages/README.md) for
the JSON format, Python example and publishing rules.

To run the browser test, serve the repository on 127.0.0.1 port 3000
and run `python tests/packages.py` with Playwright and Chromium installed.
