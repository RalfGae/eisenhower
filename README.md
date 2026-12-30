# Eisenhower

Eisenhower matrix for your todos, as an installable web app (PWA). Your tasks live in **one JSON file
you own** – for example in a folder that Syncthing keeps in sync between PC and phone. The app sends
no data anywhere (its Content Security Policy allows no outside connections).

## Use it

1. Open the app in **Chrome** (PC or Android 132+). Edge on Android cannot write files.
2. Install it: Chrome menu → *Install app* / *Add to home screen*.
3. Menu ⋯ → **Open file** → pick your `todos.json` (copy the empty template from this repo the first time).
   On Android pick an existing file; creating one from the app may not work there.
4. Without a file the app keeps the tasks in the browser; back them up with *Download copy*.

| Action | How |
|---|---|
| Add | **+** in a quadrant |
| Edit | Tap a card |
| Move or rank | Drag (mouse) or long press and drag (touch) to any slot, in the same or another quadrant |
| Finish | Tap the circle, or drop the card on **✓** |
| Review and archive | **✓** top right: what you finished in the last 14 days; restore or delete finished tasks |
| Filter | Tag chips under the header, including *no tag* |
| Resize rows | Drag the centre dot (touch: hold half a second first), 20 … 80 %; double-click or double-tap resets |
| Clean up | Menu ⋯ → *Clear history* removes done and deleted tasks for good |
| Restore a backup | Menu ⋯ → *Replace from JSON* (only without a connected file) |
| Help | **?** top right: quick start, *What's new*, version |

Data format and rules for scripts and n8n: [`docs/interface-description.md`](docs/interface-description.md).

## Develop

How we work – algorithm, V-model, branches, checks: [`docs/guidelines.md`](docs/guidelines.md).
Read [`docs/learnings.md`](docs/learnings.md) before starting.

```
main      live app (GitHub Pages), changes only by release PR
develop   integration, tested on localhost, not published
feature/* one change, PR into develop
```

### Testing locally

One-time setup – needs **Node 22 or newer** (`node --version`; with nvm: `nvm install` reads `.nvmrc`):

```
npm install
npx playwright install chromium
```

| Command | What it does |
|---|---|
| `npm test` | All automated tests: unit (C), static and traceability (S), browser (B) – the same as CI |
| `npm run test:unit` | Only C and S tests, no browser |
| `npm run test:browser` | Only the Playwright browser tests (desktop and phone profile) |
| `npm run serve` | App on http://localhost:8000 for manual checks |

In VS Code the same commands are available as tasks (*Terminal → Run Task*).

To test a branch: `git fetch`, `git checkout feature/<name>`, `npm test`, then `npm run serve` for the manual checks.

**On the phone:** enable USB debugging, connect the cable, set the phone's USB mode to *File transfer* and
accept *Allow USB debugging*. Then either:

- open `chrome://inspect` (or `edge://inspect`) on the PC, *Port forwarding* `8000 → localhost:8000`, keep the tab open; or
- use `adb` ([Android platform tools](https://developer.android.com/tools/releases/platform-tools)):
  `adb devices` (must say `device`, not `unauthorized`), then `adb reverse tcp:8000 tcp:8000`.
  Untick *Discover USB devices* in `chrome://inspect` first; both fight over the phone. Repeat `adb reverse` after replugging.

Then open `http://localhost:8000` on the phone.
With the server in **WSL** behind VS Code, the forwarding reaches the Windows side of the port: check that
`http://127.0.0.1:8000` loads in a Windows browser. If the phone shows `ERR_EMPTY_RESPONSE`, start the server on a
free port (`node tools/serve.js 8010`), read its *Forwarded Address* in VS Code's *Ports* tab and run
`adb reverse tcp:8000 tcp:<that port>` (L-016). From WSL, call adb as `adb.exe` from the Windows folder it was unzipped to.
Do not use the PC's LAN address (`http://192.168.…`): it is not a secure context, so file access and the
service worker are off and you would test a different app.

Manual checks before a release – only what a test cannot reach (system file dialog, permission prompt, real phone, Syncthing): [`docs/requirements.md` §6](docs/requirements.md#6-manual-checks).

### Files

| File | Purpose |
|---|---|
| `index.html`, `styles.css` | Page structure and styles |
| `core.js` | Pure logic without DOM: data model, merge, filter, archive |
| `app.js` | UI, browser storage and file access |
| `sw.js`, `manifest.webmanifest`, `icon-*.png` | PWA: offline start and installation |
| `todos.json` | Empty template – never published |
| `tests/` | Unit, static, traceability and browser tests |
| `tools/serve.js` | Local web server for tests and manual checks |
| `.github/workflows/ci.yml` | Tests on every push and PR; publishes only `main`, only the app files |
| `docs/` | Requirements, interface description, diagrams (draw.io, uncompressed), guidelines, learnings |
| `CHANGELOG.md`, `BACKLOG.md` | Release notes and planned work – not published |
