# Roadmap

## Milestone: v2, a complete journal

**Goal:** Fournal does what you would expect from a serious journaling app (it works offline and installs like an app, offers writing prompts, can keep a mood, holds photos, and imports from other journals) while staying a quiet DOS screen.

v2 is done when every feature below is shipped, works on a phone and on a 2560 px wide screen, is in `HELP`, the FAQ and `WHATSNEW`, and keeps everything end-to-end encrypted.

Each feature is tracked as an issue in the [v2 milestone](https://github.com/farazahmeds/fournal/milestone/1).

### Ground rules for every feature

- Every feature is a typed command. Nothing new appears on screen until you ask for it.
- No streaks, goals to hit, reminders, nudges or live counters.
- Everything you write (text, moods, photos) is encrypted in the browser before it is stored anywhere. Nothing readable reaches the server.
- Settings remember themselves. No config files.
- Each feature gets a line in `HELP`, an FAQ answer where it raises a question, and a `NEWS` entry so returning users see the one fading line.

### Already shipped

- [x] **On this day:** `THEN` (or `ONTHISDAY`) lists what you wrote on this date in earlier months and years; `OPEN n` reads one.

---

## 1. Offline and installable

Issue: #32

**Goal:** Fournal opens and saves with no connection at all, can be installed to a phone's home screen or a desktop like an app, and syncs by itself when the connection comes back, without ever losing a word.

Today the encrypted browser cache already lets you write offline after an offline login, and it syncs at the next login. What's missing is loading the page itself offline, installing it, and syncing mid-session.

- [ ] Add `manifest.webmanifest` (name, icons from the logo, black background, `display: standalone`) and link it from `index.html`
- [ ] Add a service worker that caches the app shell (`index.html`, `config.js`, fonts, `vendor/`) and serves it when offline; new versions update on the next load
- [ ] Keep offline writes in the existing encrypted cache and mark them as waiting to sync
- [ ] Sync waiting entries and shorts automatically when the browser comes back online (`online` event), not only at the next login
- [ ] Conflict rule: if a day changed on two devices, keep the newer text and save the other as a copy below a `── other device ──` line, so nothing is lost
- [ ] Status line shows `OFFLINE` while offline and `SAVED` once synced (no counters)
- [ ] `INSTALL` command explains how to add Fournal to the home screen or desktop
- [ ] Test: load offline, write, reconnect, check the server has the text; edit the same day on two devices and check the copy
- [ ] HELP, FAQ ("Does it work offline?") and NEWS entry

## 2. Import from other journals

Issue: #33

**Goal:** Moving to Fournal from another journal takes one command and keeps every entry on its right date.

`IMPORT` already reads files made by `EXPORT`. This extends it to other sources.

- [ ] `IMPORT` recognises a Day One JSON export (`.json`, or `.zip` containing it) and maps each entry to its day, keeping the time as a `── hh:mm ──` stamp
- [ ] Day One tags become `#labels`; starred entries get `#star`
- [ ] Plain text and Markdown: one file per day (dates read from the file name or first line), or one file with dated headings
- [ ] Days that already have text get the imported text below the existing `── imported ──` line (same merge as today)
- [ ] Show a summary before writing anything: how many days, first and last date, and ask to confirm
- [ ] Everything is encrypted before saving, like any other entry
- [ ] Test with a sample Day One export and a folder of text files
- [ ] HELP, FAQ ("Can I bring my old journal?") and NEWS entry

## 3. Writing prompts and templates

Issue: #34

**Goal:** When you don't know what to write, a prompt or a template is one command away, and it never appears unless you ask.

- [ ] `/prompt` inserts one question at the cursor, picked at random from a built-in list (no repeats until the list is used up)
- [ ] `/prompt` followed by a theme narrows it, e.g. `/prompt gratitude`, `/prompt reflect`
- [ ] Built-in templates: `/template gratitude` (three things), `/template weekly` (weekly review: what went well, what didn't, what next), `/template day` (morning or evening page)
- [ ] `/template` alone lists the templates
- [ ] Your own templates: `/template save name` saves the current entry's text as a template, `/template name` uses it (stored encrypted, synced like entries)
- [ ] Prompts and templates are plain text in the entry; nothing stays on screen
- [ ] HELP and NEWS entry

## 4. Mood (optional)

Issue: #35

**Goal:** Anyone who wants to can note a mood in one command and later see it next to their writing in `STATS`. Nobody is ever asked for one.

- [ ] `/mood` followed by a word or a number 1 to 5 (e.g. `/mood 4`, `/mood tired`) adds a mood line to today's entry
- [ ] Moods are stored inside the entry text, so they are encrypted and travel with `EXPORT`
- [ ] `/mood` alone lists the scale and the words it understands
- [ ] `STATS` adds a mood plot per month, only when at least one mood exists
- [ ] `FIND mood:low` (or similar) finds the days with that mood
- [ ] No prompts, reminders or empty slots: if you never type `/mood`, nothing changes
- [ ] HELP and NEWS entry

## 5. Encrypted photos

Issue: #36

**Goal:** You can put a photo in an entry. It is encrypted on your device before upload, so only you can ever see it.

- [ ] Storage: a private Supabase Storage bucket with row-level security (one folder per user), set up by a SQL file in `supabase/`, run once by the owner
- [ ] `/photo` opens a file picker (camera on a phone); the image is resized, encrypted with the entry key (AES-256-GCM) and uploaded
- [ ] The entry text gets a short `[photo n]` marker; the photo shows below it as a dithered, DOS-style preview, full image on click
- [ ] LOCAL mode keeps photos encrypted in the browser (IndexedDB); TRY mode keeps them in memory
- [ ] Deleting the marker deletes the photo
- [ ] `EXPORT` includes photos (zip); `IMPORT` brings them back
- [ ] A size limit per photo and a note in `SIZE` of how much space photos use
- [ ] Privacy FAQ and policy updated: what is stored, and that it is encrypted
- [ ] HELP and NEWS entry

## Suggested order

1. Offline and installable (makes Fournal usable everywhere)
2. Import (lets people move their old journals in)
3. Writing prompts and templates
4. Mood
5. Encrypted photos (needs the most storage work)
