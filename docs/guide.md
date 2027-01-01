# Using Fournal

[Back to the README](../README.md)

*Born out of vacation boredom and access to far too many AI tokens. No productivity was harmed in the making of this journal, mostly because there wasn't any to begin with.*

## Why

Fournal was born out of necessity. As a graduate student I needed a place for uninterrupted, focused writing: no feeds, no pings, no streaks. Just a quiet page that opens on today and saves by itself. Questions, ideas or bugs: [hello@fournal.net](mailto:hello@fournal.net).

## Use

Everything has a link of its own, shown in the address bar while you look at it:
`fournal.net/#/you/scratch/golden-island`, `.../journal/2027-01-01`,
`.../board/opening-week/14` (a card). It opens only in your own journal, and keeps
working after a rename. Browsers do not send what follows the `#` to the server,
so page names stay private. To show a page to somebody, use **Share**.

On Home, choose **Customize Home** beside the date to show or hide Journal,
Scratch, T0D0, Boards and Time capsule. Hover over a heading and choose **×**
to hide that section without deleting its contents. Drag a section by
its heading and drop it on another section to put it below that one, at the
side of a column to give it a column of its own, or on a heading in another
column to swap the two. A line shows where it will land. Clicking or tapping
the heading opens a menu with the same moves. **Restore default layout** brings back Journal and Scratch.

- First visit: Continue with Google (synced, no password: a recovery key is in Settings > Account), or type `NEW` (account, synced) or `OFFLINE` (this device only, with an email and password that never leave it), then choose a password. After that: `PASSWORD:` → Enter → today's entry. An empty password switches back to the first screen.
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
| `CONFIG` / `/config` | Every setting in one window (also Settings on the home screen): Themes, Fonts, Writing, Sharing, Connectivity, Auto-lock and more; a change takes at once, Undo changes puts back what you changed since opening it, and Done closes it. In `THEME DOS`, one text page like a DOS `CONFIG.SYS`: `COLOR`, `SIZE`, `WIDTH`, `CURSOR`, `FOCUS`, `SOUND`, `SAVER`, `AUTOLOCK`, plus `REMEMBER` and `BACKUP` for this device. Each has a dim `REM` note with its allowed values; change one and press ESC to save (Ctrl+S saves and stays). Lines it doesn't understand are underlined and skipped. Your settings are kept per journal and, for cloud accounts, in the account, so they follow you to other devices |
| `COPY` | Copy the entry to the clipboard |
| `COLOR GREEN` | Screen colour: `GREEN`, `BRIGHTGREEN`, `AMBER`, `GREY`, `WHITE`, `CRT` (soft blue-grey with a faint phosphor glow, like an old monitor) (or DOS codes `02 0A 0E 07 0F`) |
| `LOCK` | Lock the journal |
| `AUTOLOCK 10` | Lock after 10 quiet minutes, with the screen saver (also Settings > Auto-lock). Off by default: once logged in, Fournal never locks by itself. `AUTOLOCK OFF` turns it off again. With `REMEMBER OFF` it starts at 10 minutes |
| `/pom` / `/pomodoro` | Pomodoro: 25 min work, then a quiet see-through "take a 5 min break" note, on repeat (`/pom 50 10` for your own lengths). `/pomoff` stops it. Nothing ticks on screen; `/timers` shows the time left |
| `/remindme call mum` | A reminder: a calendar opens to pick its day, its time and how long before to be told. It lands in your inbox and in T0D0 |
| `/remindme 10 tea` | A quiet note after 10 minutes. On the lock screen it only says a reminder is waiting |
| `/stopwatch` | Start, and again to stop, a stopwatch |
| `/timeme` | Time spent writing (counts while you type, pauses after a quiet minute) and on screen: today, this session, last 7 days. Kept in this browser only. `/timeme off` stops counting |
| `/timers` | What is running; `/timers off` stops everything. Timers survive a reload. A soft chime plays only if `SOUND ON` |
| `SAVER BIRDS` | Screen saver when the journal locks: `BIRDS` (default), `STARS`, `MATRIX`, `LOGO` or `OFF`. Slow and dim, never shows your writing; any key brings back the password, and it returns after a quiet minute |
| `CAL` | Month calendar with the days you wrote marked; type a day number to open it (`CAL 11`, `CAL PREV`, `CAL NEXT`) |
| `STATS` | Your writing as charts: a column for each of the last 30 days, or for the days or words of each month, a month × day grid of words written each day (the stronger the tile, the more you wrote; five steps based on your own days, click one to open it, arrows for other years), days of the week, top tags and moods, plus a few plain numbers (words, average, longest day, busiest month). `STATS 2025` opens that year's grid. Only when you ask for it. |
| `MOOD` | Your year of moods: a month-by-day grid of coloured squares (click a day to open it), a smoothed line of lighter and heavier days through the year, the moods you note most, month by month (which way each month moved), by day of the week, words written on lighter and heavier days, how moods line up with your `#labels`, moods that come together, and the last 30 days next to the 30 before. `MOOD 2025` another year, `MOOD calm` the days you felt calm, `MOOD LOW` a whole kind. Only when you type it |
| `SIZE 24` | Font size in pixels; `SIZE +` / `SIZE -` change it by 1, `SIZE AUTO` fits the screen again. A picked size follows your account; the automatic one depends on the width of the window |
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
| `BUG` | Report something that is broken |
| `DEMO` | A journal full of made-up things to show someone, in a tab of its own (also at the first screen, or `/?demo`). It lives in that tab's memory (`demo.js`), never touches your journal, and starts fresh each time. New features get sample content there |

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

## AI apps (MCP)

Fournal is an [MCP](https://modelcontextprotocol.io) server, so any AI app that can add a remote MCP server (a "custom connector") can use it: Claude, ChatGPT, Gemini, Cursor, VS Code and others. Add `https://www.fournal.net/mcp` in the app. It sends you to `/connect`, where you continue with Google or type your Fournal password; that unlocks your journal key in your browser, which wraps it with a fresh random secret for that app alone (only the wrapped copy and the secret's hash are stored, in `mcp_grants`). The app gets the secret back as its OAuth token, and on each request the server (`api/mcp.js`, a Vercel function) unwraps the key in memory, answers, and forgets it. Tools: `search`, `list_journal_days`, `read_journal`, `list_scratch_pages`, `read_scratch_page`, `list_todos`, and, if you allow it when connecting, `add_todo` and `create_scratch_page` (they never change or delete anything). `MCP` in Fournal lists connected apps; `MCP REMOVE n` cuts one off at once; `MCP TOKEN` makes a pasted token for apps without sign-in. OAuth: Dynamic Client Registration and Client ID Metadata Documents, PKCE (S256), refresh tokens that rotate. OFFLINE journals cannot connect.

## Package Manager

Open **Package Manager** at the bottom left of Home or enter `PACKAGES`.
Install Alarm Clock, open it from **Installed Plugins**, select a time and choose **Set alarm**. Keep Fournal
open and unlocked for delivery. Packages and alarm messages stay in this
browser in unencrypted storage. Use **Tools → Installed Plugins** to reopen a tool.
Follow a GitHub collection under **Manage update sites**. GitHub requests
only happen when reviewing an import, following a site or checking for updates. See the [package project](../packages/README.md) for
the JSON format, Python example and publishing rules.

To run the browser test, serve the repository on 127.0.0.1 port 3000
and run `python tests/packages.py` with Playwright and Chromium installed.
