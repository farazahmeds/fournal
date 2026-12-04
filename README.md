# Fournal

A journal that looks and feels like a DOS screen. Open it, type your password, and you're straight into today's entry with the cursor blinking. Everything saves as you type.

## Use

- First visit: choose a password. After that: `PASSWORD:` → Enter → today's entry.
- **Esc** opens the command line:

| Command | What it does |
|---|---|
| `DIR` | List your entries |
| `TODAY` / `YESTERDAY` | Open that day's entry |
| `OPEN 2026-12-01` | Open an entry by date |
| `COPY` | Copy the entry to the clipboard |
| `COLOR GREEN` | Screen colour: `GREEN`, `BRIGHTGREEN`, `AMBER`, `GREY`, `WHITE` (or DOS codes `02 0A 0E 07 0F`) |
| `LOCK` | Lock the journal |
| `HELP` | Show commands |

## Run locally

It is a single static file. Open `index.html` in a browser, or serve the folder:

```sh
npx serve .
```

## Storage today

- Outside claude.ai (any normal web host), entries are kept in the browser's `localStorage`.
- Inside a claude.ai artifact, entries also sync to a per-person private store.
- The password is hashed (PBKDF2) and checked in the browser. That is a lock screen, **not** real security: anyone with access to the browser can read `localStorage`.

## Roadmap

1. Host the static page (Vercel or Cloudflare Pages, both deploy from a private repo).
2. Real accounts and storage: Supabase (Postgres + Auth) with row-level security, so each user only reads their own entries and the password is checked server-side.
3. Optional Google Drive backup: Google OAuth + a scheduled export of entries as `.txt` files.
4. Self-hosted IBM VGA font for a more exact DOS look.
