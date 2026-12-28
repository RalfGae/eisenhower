# Eisenhower – software requirements

Version described: **0.2.0 (in development)**. The requirements are derived from the use cases below
(diagrams: `activity-diagrams.drawio`, `sequence-diagrams.drawio`) and traced to the tests.
For the data format and browser storage see `interface-description.md`.

IDs were adopted from the GitLab version where the meaning is the same, so both versions stay comparable.
IDs that were not adopted are listed in section 8, planned ones in section 9.

## 1. Conventions

- **shall** marks a requirement. Each requirement has an ID `SR-<area>-<nn>`; functional requirements are linked to one or more use cases.
- Verification column:
  - **T** = automated test, referenced by ID: `C` unit (`tests/core.test.js`), `S` static (`tests/static.test.js`, `tests/trace.test.js`), `B` browser (`tests/browser/`). All run with `npm test` and in CI before every deployment.
  - **M** = manual check, referenced as M&lt;n&gt; (section 6).
  - **I** = inspection of the code or configuration, no test.
- Test titles start with their ID. Section 5 lists every test; `tests/trace.test.js` fails if requirements, tests and section 5 disagree.
- IDs are never reused. A requirement with a percentage carries a worked example (`Example:`).

## 2. Use cases

| ID | Use case | Actor | Diagram |
|---|---|---|---|
| UC-01 | Add, edit, finish and delete a task, with undo | User | AD-01 |
| UC-02 | Move a task between quadrants by drag and drop | User | AD-01 |
| UC-03 | Filter the matrix by tag | User | – |
| UC-04 | Use the Done archive | User | – |
| UC-05 | Use the app in the browser only, with export and import | User | – |
| UC-07 | Keep PC and phone in sync through a synced task file | User, file sync tool | SD-02 |
| UC-08 | Continue working when the file cannot be read or written | User | SD-02 |
| UC-09 | Install and start the app, also offline | User, browser | SD-01 |
| UC-10 | Release a new version | Developer, GitHub Actions | – |
| UC-11 | Resize the matrix rows with the dot on the centre point | User | – |
| UC-12 | See what is new once after an update, and get short help | User | – |
| UC-13 | Use a local task file | User | AD-02, SD-01 |

## 3. Functional requirements

### 3.1 Task management (UC-01, UC-02)

| ID | Requirement | UC | Verification |
|---|---|---|---|
| SR-TSK-01 | The app shall show four quadrants – *Do now* (urgent and important), *Schedule* (important), *Delegate* (urgent), *Drop* (neither) – and place each task by its `urgent` and `important` flags. | 01, 02 | T: C01, C43 |
| SR-TSK-02 | The user shall be able to add a task with a title (required), notes, tags and a quadrant, and edit all of these later. A task without a title shall not be saved. | 01 | T: B01, B02 |
| SR-TSK-03 | Tags shall be stored trimmed, in lower case and without a leading `#`; empty and duplicate tags shall be discarded. | 01 | T: C09 |
| SR-TSK-04 | Every change to a task shall set a new `updatedAt` that is later than the previous one, even if the previous one lies in the future. | 01 | T: C14, C15 |
| SR-TSK-05 | Finishing a task shall set `done` and `doneAt`. Finishing shall be possible with the circle on the card, by dropping the card on ✓, and in the editor. | 01, 02 | T: B03, B06; M3 |
| SR-TSK-06 | Deleting a task shall mark it as deleted (tombstone) and not remove it, so other devices learn about the deletion. | 01 | T: C12, B04 |
| SR-TSK-07 | After finishing or deleting, the app shall offer Undo for 4 seconds; Undo shall restore the previous state. | 01 | T: B03, B04 |
| SR-TSK-08 | The user shall be able to move a task to another quadrant by dragging with the mouse or by long press and drag on touch screens. The moved task shall change its `urgent` / `important` flags and be placed at the slot where it was dropped. | 02 | T: B05, B21, B28; M3 |
| SR-TSK-10 | The user shall be able to rank tasks inside a quadrant by dragging a card to another slot of its own quadrant. While dragging, a line shall mark the slot, and the list shall scroll when the card is held near its top or bottom edge. Dropping on the card's own slot shall change nothing. | 02 | T: C28, C31, B27, B29, B30; M3 |
| SR-TSK-11 | The ranking shall be stored in `order`, so it syncs like any other change, also when the whole quadrant is renumbered because no room is left between two values; every task whose `order` changes shall get a new `updatedAt`. | 02, 07 | T: C28, C29, C30, C31, C46, B27 |
| SR-TSK-09 | All user-entered text (title, notes, tags) shall be escaped before it is rendered as HTML. | 01 | T: C02 |
| SR-TSK-12 | Within a quadrant, tasks shall be shown in ascending `order`; new tasks, tasks moved with the editor and tasks restored from the archive shall go to the bottom. | 01, 02 | T: C43, C47, B05 |

### 3.2 Filter (UC-03)

| ID | Requirement | UC | Verification |
|---|---|---|---|
| SR-FLT-01 | The tag chips shall be built from the tags of open tasks only; done and deleted tasks shall not contribute. | 03 | T: C04 |
| SR-FLT-02 | The chip row shall offer a "no tag" chip only while open tasks with tags and open tasks without tags both exist. | 03 | T: C03 |
| SR-FLT-03 | The filter *All* shall show every open task, a tag filter the open tasks with that tag, and *no tag* the open tasks without any tag. | 03 | T: C05, C43, B07, B36 |
| SR-FLT-04 | A user tag that is called "no tag" shall not be confused with the "no tag" filter. | 03 | T: C06 |
| SR-FLT-05 | When no open task matches the active filter any more, the filter shall fall back to *All*. | 03 | T: C08, B26 |
| SR-FLT-06 | While a tag filter is active, a new task shall have that tag preselected; with the "no tag" filter nothing shall be preselected. | 03, 01 | T: B07, B36 |

### 3.3 Done archive (UC-04)

| ID | Requirement | UC | Verification |
|---|---|---|---|
| SR-ARC-01 | The Done archive shall list the finished, not deleted tasks, newest first, and allow restoring a task to the matrix or deleting it. | 04 | T: C44, B08 |
| SR-ARC-02 | The Review shall group the finished tasks of the last 14 local calendar days (today included), newest first, and exclude deleted and open tasks. | 04 | T: C22, B31 |
| SR-ARC-03 | The menu shall offer *Clear history*, disabled while there is nothing to clear. It shall first show a warning with Yes and No; either answer shall close the warning and the menu. Only Yes clears. | 04 | T: B32 |
| SR-ARC-04 | Clearing shall remove all done and deleted tasks, so the archive is empty and the Review is reset. Open tasks and hidden entries shall not be affected. | 04 | T: C32, C35, B32 |
| SR-ARC-05 | Cleared tasks shall not return when the list is merged with the file or another device (the clearing is stored as a hidden marker that every merge honours, IF-05). Tasks finished after the clearing shall be kept, and a second clearing shall also remove what was finished in between. Known limit: a task finished on a device whose clock lags behind the moment of clearing is cleared too. | 04, 07 | T: C33, C34, C35, C48, B33 |

### 3.4 Browser-only use, export and import (UC-05)

| ID | Requirement | UC | Verification |
|---|---|---|---|
| SR-LOC-01 | Without a connected file the app shall work completely, keeping the tasks in the browser, and say so in the status line. | 05 | T: B09 |
| SR-LOC-02 | Without a connected file, the status line shall remind the user of a backup only if the list contains tasks that are not deleted and the last backup is missing or at least 7 days old. | 05 | T: C23, B37 |
| SR-LOC-03 | *Download copy* shall export the current list as a `todos.json` task document and remember the date of this backup. | 05 | T: B10, B37 |
| SR-LOC-04 | *Replace from JSON* shall be offered only without a connected file, ask for confirmation, replace the whole list and offer Undo. | 05 | T: B34, B35 |
| SR-LOC-05 | A file that is not valid JSON or not in Eisenhower format shall be refused by *Read JSON* and by every load from the connected file, and shall never be overwritten. | 05, 13 | T: C18, B11, B15 |
| SR-LOC-07 | *Read JSON* shall merge the tasks of a file into the current list; per task the newer version shall win. | 05 | T: B11 |

### 3.5 Local task file (UC-13)

| ID | Requirement | UC | Verification |
|---|---|---|---|
| SR-FIL-01 | The user shall be able to connect an existing JSON file with *Open file*. The app shall read it, merge it with the current list, write the result back and remember the file for the next start. | 13 | T: B12, B20, B22; M6, M15 |
| SR-FIL-02 | File actions shall be offered only where the browser can write files (feature detection, no browser sniffing); otherwise the menu shall say that tasks are kept in the browser. | 13, 05 | T: B17 |
| SR-FIL-03 | After a restart, if file access is not granted, the app shall show a banner to allow access and shall not touch the file before the user allows it. | 13 | T: B20; M14 |
| SR-FIL-04 | *New file* shall be offered only where the browser supports creating files. | 13 | I (app.js: FS_SAVE); M15 |
| SR-FIL-05 | Only one file dialog shall be open at a time; a second *Open file* or *New file* while one is open shall be ignored with a hint, not an error (L-011). | 13 | T: B19 |

### 3.6 Synchronisation (UC-07, UC-08)

| ID | Requirement | UC | Verification |
|---|---|---|---|
| SR-SYN-01 | When two lists are merged, the union of all task ids shall be kept and, per id, the version with the newer `updatedAt` shall win; with equal timestamps every device shall pick the same version. | 07 | T: C11, C42 |
| SR-SYN-02 | A newer deletion shall win over an older edit. | 07 | T: C12 |
| SR-SYN-03 | Tombstones shall be kept; there shall be no automatic purge. | 07 | T: C13 |
| SR-SYN-04 | Empty stored text shall be read as an empty list. | 07 | T: C17 |
| SR-SYN-05 | The task document shall be normalised on load: missing fields get defaults, entries without `id` are dropped, a missing task list gives an empty list. | 07 | T: C09, C10 |
| SR-SYN-08 | The app shall write the file only when the merged list differs from the stored one; the order of tasks alone shall not count as a difference. | 07 | T: C16, B16 |
| SR-SYN-09 | Before every write the app shall read and merge the stored file, so changes made by other devices or tools are kept. A file has no write lock: if two writers save at the same moment, the file sync tool may keep a conflict copy. | 07 | T: B14 |
| SR-SYN-10 | A sync shall start when the app opens, when it becomes visible again and about 800 ms after a change; pending changes shall be written when the app goes to the background; *Reload* shall start one on demand. | 07 | T: B12, B13, B22; M6 |
| SR-SYN-12 | A change made while the file cannot be read or written shall stay in the local cache, marked as not yet saved, and be written at a later sync. | 08 | T: B25 |
| SR-SYN-13 | The status line shall tell the user the sync state and, on failure, the cause: access needed, file could not be read, saving failed, or invalid file. | 07, 08 | T: B25; M6; I (app.js: setStatus) |
| SR-SYN-14 | The stored file shall be pretty-printed JSON with the tasks sorted by `createdAt`, so diffs stay readable and the order is stable. | 07 | T: C45 |

### 3.7 Matrix layout (UC-11)

| ID | Requirement | UC | Verification |
|---|---|---|---|
| SR-LAY-01 | A dot on the centre point of the matrix shall let the user resize the two rows: with the mouse press and drag at once, on touch screens after a long press of about half a second. The dot shall be 16.5 px across, with a touch target of at least 28 px. Dragging down shall give the upper (*important*) row more space, dragging up the lower one. The dot shall follow the pointer and the rows shall change without jumps. | 11 | T: B38, B39; M11 |
| SR-LAY-02 | The split shall be stored as the upper row's share of the rows' height, not in pixels, limited to 0.2 … 0.8 (20 … 80 %), default 0.5, so the layout is the same on every screen size and no row gets too small to use. Example: released at 30 % of the height, the upper row gets 0.3; dragged beyond the bottom, it gets 0.8. | 11 | T: C24, B38 |
| SR-LAY-03 | The split shall be stored in the task list as a hidden entry (`id: "layout"`, deleted, IF-05), so it syncs like a task through the file and is never shown in a quadrant, the archive, the review or the tag chips, and survives *Clear history*. | 11, 07 | T: C25, C26, B41 |
| SR-LAY-04 | Files without the layout entry shall load with the default split, and versions without this feature shall read files with the entry (they see a deleted task and ignore it). | 11 | T: C27; I (interface-description.md IF-05) |
| SR-LAY-05 | A double-click or double tap on the dot shall reset the split to 50 %; the arrow keys shall change it in steps of 2 %. Example: 0.50 → two presses of ArrowDown → 0.54. | 11 | T: B40; M11 |
| SR-LAY-06 | The dot shall share the grid cell of the *Drop* quadrant, which is therefore placed explicitly. | 11 | T: S12 |

### 3.8 What's new and help (UC-12)

| ID | Requirement | UC | Verification |
|---|---|---|---|
| SR-VER-01 | When the app version is higher than the last version the user was shown, the app shall show a popup with the release notes. Versions shall be compared numerically by major, minor and patch. The popup shall close with OK, Esc or a click outside, and every way of closing shall store the current version as seen, so it appears only once. | 12 | T: C36, C37, B42, B43 |
| SR-VER-02 | The seen version shall be stored in the user's data (hidden entry `version-seen`, deleted, IF-05), so it syncs between devices like a task, is never shown as a task, and is not removed by *Clear history*. | 12 | T: C40, C41 |
| SR-VER-03 | If several versions were skipped, the popup shall list the notes of every version since the seen one, newest first. | 12 | T: C37 |
| SR-VER-04 | The popup shall not appear when the seen version is the current or a higher one, nor for a new user with an empty list or for a version without notes; in these cases the current version shall be stored silently, and a silent record shall never win a merge against an acknowledgement from another device. | 12 | T: C38, C39, C40, B44 |
| SR-VER-05 | The popup shall be shown only after the first sync has finished (or at start without a file), so that an acknowledgement from another device is known first, and not while another dialog is open. | 12 | T: B45; I (app.js: maybeShowWhatsNew) |
| SR-VER-06 | Every released version shall have release notes for the popup; a missing entry shall fail the tests. | 12, 10 | T: S13 |
| SR-VER-07 | A help button (?) shall open with a quick start for a first-time user in at most 4 steps (add, edit and finish, move, connect a file), followed by at most 2 further hints, and show version and build. | 12 | T: B46 |
| SR-VER-08 | The help shall offer *What's new*, which shows the release notes of every version up to the current one, newest first, in the popup of SR-VER-01, so notes closed once can be read again. | 12 | T: C49, B47 |

### 3.9 PWA and offline start (UC-09)

| ID | Requirement | UC | Verification |
|---|---|---|---|
| SR-PWA-01 | The app shall provide a valid web app manifest (name "Eisenhower") with icons that are part of the deployment, so it can be installed on PC and phone. | 09 | T: S03 |
| SR-PWA-02 | The service worker shall pre-cache every deployed app file, so the app starts offline. | 09 | T: S02, B23 |
| SR-PWA-03 | The service worker shall serve same-origin files network-first and use the cache only when the network fails; it shall not handle requests to other origins. | 09 | I (sw.js) |
| SR-PWA-04 | The service worker cache name shall contain the app version, so a new version drops the old cache. | 09, 10 | T: S06 |
| SR-PWA-06 | The app shall support light and dark mode and a phone in portrait orientation: no horizontal scrolling, all four quadrants on screen. | 09 | T: B24; M10 |
| SR-PWA-07 | All text shall have a contrast ratio of at least 4.5:1 against its background in light and dark mode (WCAG AA). Example: muted text #5E6B7A on #FFFFFF = 5.4:1. | 09 | T: B24 |

## 4. Non-functional requirements

| ID | Requirement | Verification |
|---|---|---|
| SR-SEC-01 | `index.html` shall contain no inline script or style, load `core.js` before `app.js` and allow scripts only from its own origin (`script-src 'self'`). | T: S04 |
| SR-SEC-02 | The Content Security Policy shall allow network connections only to the own origin (`connect-src 'self'`), with no exception, so the app cannot send task data anywhere. | T: S14 |
| SR-SEC-03 | No data file (such as `todos.json`) shall be published; only the explicit list of app files shall be deployed, and each of them shall exist. | T: S01 |
| SR-SEC-04 | Removed features (GitLab API, GraphQL, hash-based CSP) shall not reappear in the sources. | T: S05 |
| SR-REL-01 | The workflow shall publish only from `main`, so no other branch can overwrite the live app. | T: S08 |
| SR-REL-02 | The workflow shall run the tests before publishing and publish only if they pass. | T: S15 |
| SR-REL-03 | The deploy job shall stamp the short commit id into `app.js`; the menu and the help shall show version and build. | T: S07, B18, B46; M10 |
| SR-REL-04 | The app version shall be a `major.minor.patch` string that equals the service worker cache name, the `package.json` version and has an entry in `CHANGELOG.md`. | T: S06 |
| SR-REL-05 | The `todos.json` template shall be an empty, valid document. | T: S11 |
| SR-REL-06 | Every workflow job shall run on a pinned runner image, not on a moving `latest` label, so tool versions keep working (L-009). | T: S21 |
| SR-REL-08 | Task files placed in the repository root shall be ignored by git, so private tasks cannot be committed by accident; only the empty template is tracked (L-011). | T: S23 |
| SR-REL-07 | The required Node version shall be declared in `package.json`, `.nvmrc` and the workflow, and `npm install` shall refuse an older one (L-010). | T: S22 |
| SR-MNT-01 | Source code comments and texts shall be in English. | T: S10 |
| SR-MNT-02 | The shipped app shall need no build step and no libraries; development tools shall be `devDependencies` only and never be deployed. | T: S16 |
| SR-MNT-03 | Requirements, tests and the test table in section 5 shall be traced automatically, in both directions. | T: S17 |
| SR-MNT-04 | Diagrams shall be stored as uncompressed draw.io files; their labels shall refer only to existing IDs, and every diagram shall be referenced by a use case and vice versa. | T: S18 |
| SR-MNT-05 | A requirement that contains a percentage shall carry a worked example with concrete values. | T: S20 |
| SR-MNT-06 | Every requirement shall use "shall" and have a verification; every functional requirement shall name at least one use case. | T: S19 |

## 5. Automated tests and the requirements they verify

`tests/core.test.js`:

| ID | Test | Requirements |
|---|---|---|
| C01 | qOf derives the quadrant from urgent + important | SR-TSK-01 |
| C02 | esc escapes all HTML special characters | SR-TSK-09 |
| C03 | tagChips offers 'no tag' only when open tasks with and without tags exist | SR-FLT-02 |
| C04 | tagChips ignores done and deleted tasks | SR-FLT-01 |
| C05 | matchesFilter handles all, a tag and 'no tag' | SR-FLT-03 |
| C06 | a user tag called 'no tag' never equals the 'no tag' filter | SR-FLT-04 |
| C08 | validFilter falls back to all when nothing matches anymore | SR-FLT-05 |
| C09 | normalize fills defaults, lowercases tags and drops entries without id | SR-TSK-03, SR-SYN-05 |
| C10 | normalize returns an empty list for documents without tasks | SR-SYN-05 |
| C11 | merge keeps the union and the newer version per id | SR-SYN-01 |
| C12 | merge lets a newer deletion win over an older edit | SR-TSK-06, SR-SYN-02 |
| C13 | merge keeps tombstones of any age | SR-SYN-03 |
| C14 | nextStamp uses the current time, or 1 ms after a previous timestamp that lies in the future | SR-TSK-04 |
| C15 | an edit stamped with nextStamp wins against a stored version from the future | SR-TSK-04 |
| C16 | sameTasks ignores order | SR-SYN-08 |
| C17 | parseDoc accepts empty text and valid documents | SR-SYN-04 |
| C18 | parseDoc refuses broken or foreign files so they are never overwritten | SR-LOC-05 |
| C22 | reviewGroups groups the last 14 local calendar days, newest first | SR-ARC-02 |
| C23 | backupHint nudges only when tasks exist and the last backup is missing or old | SR-LOC-02 |
| C24 | getSplit defaults to 50/50 and clamps stored values to 20-80 % | SR-LAY-02 |
| C25 | withSplit stores the split as a hidden, deleted entry and updates it in place | SR-LAY-03 |
| C26 | the layout entry never reaches the matrix, tag chips or archive and survives merge, normalize and clear history | SR-LAY-03 |
| C27 | a file without the layout entry loads with the default split | SR-LAY-04 |
| C28 | placeAt puts a task at the top, between two others, at the bottom or into an empty quadrant | SR-TSK-10, SR-TSK-11 |
| C29 | placeAt changes only the moved task while there is room | SR-TSK-11 |
| C30 | placeAt renumbers the quadrant when no room is left between two tasks | SR-TSK-11 |
| C31 | repeated inserts into the same gap keep the order, also across renumbering | SR-TSK-10, SR-TSK-11 |
| C32 | clearHistory removes done and deleted tasks and keeps open tasks | SR-ARC-04 |
| C33 | a cleared task does not come back from the other side of a merge, but a newer one does | SR-ARC-05 |
| C34 | clearing twice moves the marker forward so tasks finished in between are cleared too | SR-ARC-05 |
| C35 | the clear marker is kept by merge, never counts as a task and never shows as a tag or in the archive | SR-ARC-04, SR-ARC-05 |
| C36 | cmpVersion compares major, minor and patch numerically | SR-VER-01 |
| C37 | whatsNew shows the notes once: for an existing user without a seen version, and for every version since the seen one | SR-VER-01, SR-VER-03 |
| C38 | whatsNew stays silent when the seen version is the current or a newer one | SR-VER-04 |
| C39 | whatsNew records the version silently for a new user and for a version without notes | SR-VER-04 |
| C40 | withSeenVersion stores the version in a hidden entry, updates it in place and changes nothing for the same version | SR-VER-02, SR-VER-04 |
| C41 | the seen-version entry is hidden, survives merge, clearing and normalize, and the newer one wins across devices | SR-VER-02 |
| C42 | merge picks the same winner for equal timestamps whatever the argument order | SR-SYN-01 |
| C43 | visibleIn shows the open tasks of one quadrant that match the filter, ranked by order | SR-TSK-01, SR-TSK-12, SR-FLT-03 |
| C44 | archive lists finished, not deleted tasks, newest first | SR-ARC-01 |
| C45 | docText writes a pretty-printed document sorted by createdAt that reads back unchanged | SR-SYN-14 |
| C46 | applyOrders gives every task whose order changes a newer updatedAt and leaves the others untouched | SR-TSK-11 |
| C47 | bottomOrder places below the last open task of the quadrant | SR-TSK-12 |
| C48 | a task finished on a device whose clock lags behind the clearing is cleared too (known limit) | SR-ARC-05 |
| C49 | allNotes lists the notes of every version up to the current one, newest first | SR-VER-08 |

`tests/static.test.js` and `tests/trace.test.js`:

| ID | Test | Requirements |
|---|---|---|
| S01 | every deployed file exists and no data file is published | SR-SEC-03 |
| S02 | the service worker caches every deployed app file | SR-PWA-02 |
| S03 | the manifest is valid and its icons are deployed | SR-PWA-01 |
| S04 | index.html has no inline script, loads core.js before app.js and allows only own scripts | SR-SEC-01 |
| S05 | no leftovers of removed features | SR-SEC-04 |
| S06 | version: semver in core.js, matching service worker cache and a CHANGELOG entry | SR-PWA-04, SR-REL-04 |
| S07 | the deploy job stamps the commit id into app.js | SR-REL-03 |
| S08 | only main is published, so no other branch can overwrite the live app | SR-REL-01 |
| S10 | source code comments and texts are English (no German umlauts) | SR-MNT-01 |
| S11 | the todos.json template is an empty, valid document | SR-REL-05 |
| S12 | the split dot shares the Drop quadrant's grid cell, so that quadrant is placed explicitly | SR-LAY-06 |
| S13 | every release has notes for the what's-new popup | SR-VER-06 |
| S14 | the Content Security Policy allows network connections only to the own origin | SR-SEC-02 |
| S15 | the deploy job runs only after the test job | SR-REL-02 |
| S16 | the shipped app has no dependencies; tooling is devDependencies only | SR-MNT-02 |
| S17 | requirements, tests and the test tables trace in both directions | SR-MNT-03 |
| S18 | diagrams are uncompressed and their labels refer only to existing IDs | SR-MNT-04 |
| S19 | every requirement uses shall and has a verification; functional ones name a use case | SR-MNT-06 |
| S20 | requirements with a percentage carry a worked example | SR-MNT-05 |
| S21 | every workflow job runs on a pinned runner image | SR-REL-06 |
| S22 | the required Node version is declared, enforced and the same as in CI | SR-REL-07 |
| S23 | JSON files in the repository root are ignored except package files and the template | SR-REL-08 |

`tests/browser/*.spec.js` (run on a desktop and a phone profile):

| ID | Test | Requirements |
|---|---|---|
| B01 | add a task with title, notes and tags; a task without title is not saved | SR-TSK-02 |
| B02 | editing a task can move it to another quadrant | SR-TSK-02 |
| B03 | the circle finishes a task and Undo restores it | SR-TSK-05, SR-TSK-07 |
| B04 | deleting in the editor marks the task deleted and Undo restores it | SR-TSK-06, SR-TSK-07 |
| B05 | dragging a card with the mouse moves it to the bottom of another quadrant | SR-TSK-08, SR-TSK-12 |
| B06 | dropping a card on the done button finishes it | SR-TSK-05 |
| B07 | a tag filter shows only tagged tasks and preselects the tag for a new task | SR-FLT-03, SR-FLT-06 |
| B08 | the archive restores and deletes finished tasks | SR-ARC-01 |
| B09 | without a file the tasks stay in the browser across a reload | SR-LOC-01 |
| B10 | download copy exports the list as a task document | SR-LOC-03 |
| B11 | read JSON merges a file and refuses a broken one | SR-LOC-05, SR-LOC-07 |
| B12 | a connected file receives a change shortly after it is made | SR-FIL-01, SR-SYN-10 |
| B13 | a change made in the file by another tool appears when the app becomes visible | SR-SYN-10 |
| B14 | saving keeps a change that another tool wrote into the file meanwhile | SR-SYN-09 |
| B15 | an invalid connected file is never overwritten | SR-LOC-05 |
| B16 | the file is not rewritten when nothing changed | SR-SYN-08 |
| B17 | without file access in the browser the file actions are hidden | SR-FIL-02 |
| B18 | the menu shows the version | SR-REL-03 |
| B19 | a second click on Open file while the file dialog is open does not fail | SR-FIL-05 |
| B20 | after a restart the remembered file needs Allow and then syncs again | SR-FIL-01, SR-FIL-03 |
| B21 | long press and drag on a touch screen moves a card to another quadrant | SR-TSK-08 |
| B22 | two devices connected to the same file see each other's changes | SR-FIL-01, SR-SYN-10 |
| B23 | after the first visit the app starts without network | SR-PWA-02 |
| B24 | the layout fits a portrait phone and all text is readable in light and dark mode | SR-PWA-06, SR-PWA-07 |
| B25 | a change made while the file cannot be written is kept and written later | SR-SYN-12, SR-SYN-13 |
| B26 | finishing the last task with the active tag returns the filter to All | SR-FLT-05 |
| B27 | dragging a card to another slot of its own quadrant ranks it there and shows the slot while dragging | SR-TSK-10, SR-TSK-11 |
| B28 | dragging a card between two cards of another quadrant places it there | SR-TSK-08 |
| B29 | dropping a card on its own slot changes nothing | SR-TSK-10 |
| B30 | a long list scrolls while a card is held near its bottom edge | SR-TSK-10 |
| B31 | the review shows the tasks finished in the last 14 days, grouped by day | SR-ARC-02 |
| B32 | clear history asks first; No keeps everything, Yes empties archive and review and keeps open tasks | SR-ARC-03, SR-ARC-04 |
| B33 | cleared tasks do not come back from the connected file | SR-ARC-05 |
| B34 | replace from JSON asks, replaces the whole list and Undo brings the old list back | SR-LOC-04 |
| B35 | replace from JSON is not offered while a file is connected | SR-LOC-04 |
| B36 | the no tag chip shows the tasks without a tag and preselects nothing for a new task | SR-FLT-03, SR-FLT-06 |
| B37 | without a file the status line reminds of a backup until Download copy is used | SR-LOC-02, SR-LOC-03 |
| B38 | dragging the dot with the mouse resizes the rows within 20 to 80 % and keeps the split after a reload | SR-LAY-01, SR-LAY-02 |
| B39 | on a touch screen the dot moves only after a long press of half a second; it is 16.5 px across with a larger touch target | SR-LAY-01 |
| B40 | a double-click resets the split to 50 % and the arrow keys change it in 2 % steps | SR-LAY-05 |
| B41 | the split is saved in the connected file and applied when the file is loaded | SR-LAY-03 |
| B42 | after an update the popup shows the new notes once; OK closes it and it does not return | SR-VER-01 |
| B43 | Esc and a click outside also close the popup and count as seen | SR-VER-01 |
| B44 | a new user with an empty list sees no popup; the version is recorded silently | SR-VER-04 |
| B45 | the popup waits for the first sync, so an acknowledgement from another device is known first | SR-VER-05 |
| B46 | the help opens with a quick start of 4 steps and 2 hints, together with version and build | SR-VER-07, SR-REL-03 |
| B47 | What's new in the help shows the notes of every version and records nothing new | SR-VER-08 |

## 6. Manual checks

What a browser test cannot reach: the system file dialog, the browser's own permission prompt, real phones and the real file sync tool.
Run on `localhost` (PC, and phone through USB port forwarding), see `README.md`, before every release PR.

| ID | Check | Requirements |
|---|---|---|
| M3 | On a real phone: long press and drag a card into another quadrant, to another slot of its own quadrant, and onto ✓ | SR-TSK-05, SR-TSK-08, SR-TSK-10 |
| M6 | File in a folder synced by Syncthing: a change on the PC appears on the phone after reopening, and the other way round | SR-FIL-01, SR-SYN-10, SR-SYN-13 |
| M10 | Light and dark mode and the phone in portrait look right; the menu shows version and build | SR-PWA-06, SR-REL-03 |
| M11 | On a real phone: long press the centre dot about half a second, drag it up and down, double tap to reset; on another device the same split appears | SR-LAY-01, SR-LAY-05 |
| M14 | Restart Chrome or Edge with a connected file: *Allow* in the banner brings up the browser's own permission prompt, and accepting it reconnects | SR-FIL-03 |
| M15 | Android, Chrome: *Open file* works with a downloaded `todos.json`; *New file* is hidden or works | SR-FIL-01, SR-FIL-04 |

## 7. Known gaps

- The browser tests use a simulated file system (`tests/browser/fake-fs.js`, `disk-fs.js`, `opfs-fs.js`). They verify the app's logic, not the behaviour of the system file dialog, the browser's permission prompt, Android or Syncthing; M6, M14 and M15 cover those.
- B21 synthesises touch pointer events; real touch hardware is checked in M3.
- B24 checks layout rules and contrast, not whether the design looks right; that stays M10.
- `app.js` has no unit tests; it is exercised by the browser tests.

## 8. Not adopted or retired

| ID | Reason |
|---|---|
| UC-06 | GitLab connection removed; replaced by UC-13 (local task file) |
| SR-CON-01 | GitLab connection removed |
| SR-CON-02 | GitLab connection removed |
| SR-CON-03 | GitLab connection removed |
| SR-CON-04 | GitLab connection removed |
| SR-CON-05 | GitLab connection removed |
| SR-CON-06 | GitLab connection removed |
| SR-SYN-06 | Work item storage removed |
| SR-SYN-07 | Work item storage removed |
| SR-SYN-11 | GitLab APIs removed |
| SR-LOC-06 | Only one list exists |
| SR-PWA-05 | No preview channel; previews are tested on localhost |
| C07 | Tested SR-PWA-05 |
| C19 | Tested SR-SYN-06 |
| C20 | Tested SR-SYN-06 |
| C21 | Tested SR-SYN-07 |
| S09 | Tested SR-PWA-05 |
| M7 | GitLab history mode removed |
| M8 | GitLab sign-out removed |
| M1 | Retired: automated by B01 … B04 |
| M2 | Retired: automated by B26 |
| M4 | Retired: automated by B08 |
| M5 | Retired: automated by B09 … B11 |
| M9 | Retired: automated by B23, B25 |

## 9. Planned

Nothing reserved at the moment; see `BACKLOG.md`.
