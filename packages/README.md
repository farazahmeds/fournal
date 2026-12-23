# Fournal packages

This local project adapts ImageJ's [plugin tiers](https://imagej.net/plugins/)
and [update sites](https://imagej.net/update-sites/) to a browser journal.
Fournal ships a reviewed catalog. You can also follow independent collections
or import individual files. Nothing is published automatically.

## Use a tool

Open **Package Manager** on Home or under **Tools**. Search by name, ID,
publisher or type. Choose Install, then click Open or use the Installed Plugins button in the status bar.
Reopen a tool from **Tools → Installed Plugins** or enter
`PACKAGES weekly-review` with its ID.

- [Alarm Clock](alarm-clock/fournal.json) schedules the next occurrence of
  a local time. Removing it cancels its alarm. Keep Fournal open and unlocked.
  Sleeping tabs delay delivery. Overdue alarms appear on return. Sound may
  require a new user gesture after a reload.
- [Writing Prompts](writing-prompts/fournal.json) draws a question at random.
- [Weekly Review](weekly-review/fournal.json) fills in today's date. Copy
  the result and paste where you want it.

Package files, subscriptions, settings and alarm messages are stored
unencrypted in this browser for the current journal. Avoid sensitive content.
No package can read entries, run scripts or request network access.

## Make a package

Choose **Edit a copy**, change the ID, edit the JSON, then choose **Review
package** and **Install**. **Export JSON** saves fournal.json. To re-import
locally, paste its contents into the editor. Python authors can adapt
[alarm-clock/build.py](alarm-clock/build.py) and run it with Python 3.
Python runs only at build time.

### API 1

Each manifest must be UTF-8 JSON (up to 8 KiB for GitHub imports). Include
these six common fields and exactly the extra fields for one action.

| Field | Requirement |
| --- | --- |
| api | Number 1 |
| id | Up to 48 lowercase ASCII letters, digits or hyphens, starting with a letter |
| name | Up to 60 characters |
| version | Three numeric parts separated by dots, up to 24 characters |
| description | Up to 240 characters |
| action | alarm, prompt or template |

| Action | Additional fields |
| --- | --- |
| alarm | time as 24-hour HH:MM and message up to 120 characters |
| prompt | choices as an array of 1–100 strings, each up to 400 characters |
| template | text up to 4,000 characters. Line feeds and the {{date}} placeholder are supported |

Strings must be nonblank without control or format characters except template
line feeds. To introduce a new capability in Fournal itself, add a trusted
handler to the actions map in packages.js with its fields, validation,
summary and controls. New packages using existing actions need no app changes.

## GitHub distribution

Use a public repository URL like `https://github.com/OWNER/REPO` (optional .git)
or a folder URL like `https://github.com/OWNER/REPO/tree/REF/tools`. Branches
containing slashes are unsupported. Use a commit SHA for a fixed snapshot.
Explicit downloads contact raw.githubusercontent.com, revealing your IP
address and requested path to GitHub.

**Single package** — Put fournal.json at the selected location and use
**Import from GitHub**. This installs a personal snapshot. Remove and
re-import it to replace it.

**Update site** — Put one fournal.json per ID-named subdirectory beside
[build.py](build.py). Run `python3 build.py` from this directory and include
the generated [fournal-site.json](fournal-site.json) in your repository.
The file contains format 1 and a packages array of complete manifests.
Limit it to 500 unique IDs and 512 KiB. One invalid manifest rejects the
refresh and retains the previous collection.

Readers choose **Manage update sites → Follow** to cache the collection.
Install individual tools, then use **Check for updates** on that site.
The Updates filter lists higher numeric versions from the same origin,
publisher and action. Review the full manifest before applying a change.
No automatic downloads or installs occur. Unfollow removes the cached
collection while retaining installed snapshots. Removing an installed tool
also clears its pending alarm.

## Reviewed catalog

Only [catalog.json](catalog.json) assigns Official or Community badges and
publisher handles. For bundled additions, regenerate the site file and add
an entry with the same ID to the catalog. Reserve Official for owner releases.
Verify the author's Fournal username before adding a Community listing.
Personal sources cannot assign these badges. There is no public submission
service. The service worker caches both indexes, so adding a package does
not require changing the service worker.
