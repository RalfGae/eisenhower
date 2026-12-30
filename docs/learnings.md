# Learnings

Failures and surprises, and the countermeasure each one led to. See `guidelines.md`,
"Every failure becomes a check". Read this before starting work.

Format:

```
## L-<nnn> – <date> – <title>
What:           what happened
Cause:          why it happened
Handoff:        where in the V it arose
Countermeasure: level 1–4 and the check / requirement / guideline it led to
Status:         open | absorbed (fully covered by requirement, test or guideline)
```

Level 4 (document only) needs a reason why 1–3 are not possible.
Entries are reviewed at every release; absorbed entries stay as history.

---

## L-001 – 2026-12-27 – Edge on Android has no file picker
What:           File access worked on PC; in the GitLab version it failed on the phone in Edge, and the feature was removed.
Cause:          `showOpenFilePicker` is not shipped in Edge for Android; Chrome for Android has it since version 132.
Handoff:        Design → use (platform assumption not checked)
Countermeasure: Level 2 – feature detection hides file mode where unsupported (SR-FIL-02, planned v0.2). Level 4 – guidelines: test phones in Chrome.
Status:         open

## L-002 – 2026-12-27 – Develop preview overwrote the live app
What:           In the GitLab version, a first `develop` preview build replaced the live site instead of using its own path.
Cause:          Pages publishes one site per project; the pipeline rule did not restrict publishing to the default branch.
Handoff:        Code → release
Countermeasure: Level 2 – workflow test: only `main` is published (SR-REL-01). Level 1 – `develop` is not published at all (guidelines, Branches).
Status:         open

## L-003 – 2026-12-27 – All github.io sites of an account share storage
What:           A preview under the same account would share localStorage, IndexedDB and the stored file handle with the live app and could write into the real task file.
Cause:          The browser origin is `https://<account>.github.io`, regardless of path or repository.
Handoff:        Design → release
Countermeasure: Level 1 – no preview on GitHub Pages; changes are tested on `localhost`, a separate origin (guidelines, Testing on localhost).
Status:         absorbed

## L-004 – 2026-12-27 – An extra top-level field would be dropped by older versions
What:           Proposal to move layout and markers into a `meta` field.
Cause:          v0.1 writes back only `schema`, `version`, `updatedAt`, `tasks`; any other field is lost when an older cached version saves.
Handoff:        Conversation → design
Countermeasure: Level 1 – keep hidden entries in `tasks` (SR-LAY-03, SR-VER-02); older versions see a deleted task and ignore it (SR-LAY-04).
Status:         absorbed

## L-005 – 2026-12-27 – Split limit misunderstood
What:           Claude specified the split limit as 10–90 % of the matrix height; the user meant 10 % of the original quadrant height (5–95 %). Clarified, then 10–90 % chosen.
Cause:          A percentage without a reference value and no worked example.
Handoff:        Conversation → requirement
Countermeasure: Level 2 – lint test on `requirements.md`: every requirement with a percentage or limit carries a worked example with concrete values (planned v0.2).
Status:         open

## L-006 – 2026-12-27 – "Cannot create pull requests" was wrong
What:           Claude told the user it could not create pull requests, because `gh pr create` failed.
Cause:          Only the GraphQL path is blocked in this environment; the REST API works. The documented alternative was not tried before declaring it impossible.
Handoff:        Assumption → statement to the user
Countermeasure: Level 4 – guidelines, rules for agents: try the documented path before declaring something impossible. Not automatable: it is a judgement step.
Status:         absorbed

## L-007 – 2026-12-28 – A browser test passed with the behaviour it guards removed
What:           B16 ("file is not rewritten when nothing changed") still passed after the guard against needless writes was deleted from `app.js`.
Cause:          The test counted writes only after connecting, and none of its later steps triggered a save; it never exercised the guarded path.
Handoff:        Requirement → test
Countermeasure: Level 3 – rule for agents: break the guarded code once and see every new test fail before trusting it (guidelines). B16 now counts from zero. Level 2 (mutation testing in CI) is possible later; not worth the tooling yet.
Status:         absorbed

## L-008 – 2026-12-28 – Hidden undo toast showed at the bottom edge
What:           The undo toast, when hidden, still peeked out at the bottom of the phone screen (seen in a screenshot, present since v0.1).
Cause:          It was hidden only by moving it down by its own height; with the safe-area offset part of it stayed on screen.
Handoff:        Design → code
Countermeasure: Level 2 – B03 now asserts the toast is hidden before and visible after finishing a task; the toast is hidden with `visibility`, not only moved.
Status:         absorbed

## L-009 – 2026-12-28 – First CI run failed: runner image moved
What:           The first GitHub Actions run failed at `playwright install`: "Playwright does not support chromium on ubuntu26.04-x64". Locally everything was green.
Cause:          `runs-on: ubuntu-latest` had moved to Ubuntu 26.04, which the pinned Playwright 1.56.1 does not support. A pinned tool on a moving platform.
Handoff:        Code → release (CI)
Countermeasure: Level 1 – jobs run on `ubuntu-24.04`. Level 2 – S21 fails if any job uses a `latest` image (SR-REL-06).
Status:         absorbed

## L-010 – 2026-12-28 – Local setup had Node 18; nothing said Node 22 was needed
What:           The first local test run was about to happen on Node 18.19.1 (Ubuntu's `apt` package). `npm test` needs Node 22 (glob patterns in `node --test`); the README did not say so.
Cause:          The required version was only implicit in the CI file.
Handoff:        Code → use (developer setup)
Countermeasure: Level 1 – `engines` + `.npmrc engine-strict=true`: `npm install` refuses an old Node with a clear message. `.nvmrc` for `nvm install`. Level 2 – S22 keeps package.json, .nvmrc and CI on the same version (SR-REL-07).
Status:         absorbed

## L-011 – 2026-12-28 – Manual test: "File picker already active", test file inside the repo
What:           During the first manual check, clicking *Open file* a second time showed the raw browser error "Failed to execute 'showOpenFilePicker' on 'Window': File picker already active." The test task file lay untracked in the repository folder, one `git add .` away from being committed.
Cause:          The app did not guard against a second picker call while the first dialog was still open, and showed browser errors unfiltered. Nothing kept task files out of git.
Handoff:        Code → use (manual check); developer setup
Countermeasure: Level 2 – SR-FIL-05 / B19: a second click is ignored with a hint (the fake file system now rejects concurrent pickers like Chrome). Level 1 – `.gitignore` ignores every JSON file in the root except package files and the template; S23 guards the rule (SR-REL-08).
Status:         absorbed

## L-012 – 2026-12-28 – "Delegate" heading had too little contrast in light mode
What:           The new contrast check (B24) failed on its first run: the amber *Delegate* heading (#B7790B on white) had a contrast ratio of 3.65:1; WCAG AA needs 4.5:1 for text of this size. Present since v0.1, unnoticed by eye.
Cause:          Colours were chosen by look; nothing measured them.
Handoff:        Design → code
Countermeasure: Level 2 – B24 measures the contrast of all text in light and dark mode (SR-PWA-07). Colour changed to #94600A (5.3:1).
Status:         absorbed

## L-013 – 2026-12-28 – The offline test passed with the offline fallback removed
What:           The first version of B23 (offline start) passed even after the service worker's cache fallback was deleted. A second version with `route().abort()` did not cut the network either.
Cause:          In Playwright, `context.setOffline()` and `context.route()` do not reach requests that the service worker makes itself; the "offline" test still loaded everything from the server.
Handoff:        Requirement → test
Countermeasure: Level 2 – B23 starts its own server, stops it and proves the network is gone (an uncached file cannot be loaded) before it checks the app. Found only because of the rule "see every new test fail once" (L-007) – evidence that the rule pays off.
Status:         absorbed

## L-014 – 2026-12-28 – "Own slot changes nothing" passed with the guard removed
What:           B29 still passed after the guard that ignores a drop on the card's own slot was deleted.
Cause:          The test cards had evenly spaced `order` values; re-placing a card between evenly spaced neighbours yields its old value again, so the missing guard changed nothing.
Handoff:        Requirement → test
Countermeasure: Level 2 – B29 first creates uneven gaps, so a needless re-placement changes the stored order. Seen failing without the guard. Same lesson as L-007: test data must be able to reveal the fault.
Status:         absorbed

## L-015 – 2026-12-28 – Two split tests passed for the wrong reason
What:           B41 first failed in an unexpected place: its wait for "the layout entry is in the file" passed before the entry was written, because `?.order ?? 0` turned a missing entry into 0, which is "< 0.35". B38 passed with a wrongly computed split, because its tolerance (0.66 … 0.74) was wider than the error.
Cause:          A default value in an assertion that already satisfies it, and a tolerance chosen without asking which fault it must catch.
Handoff:        Requirement → test
Countermeasure: Level 3 – rule for agents: no defaults that satisfy the assertion, tolerances tighter than the fault (guidelines). B41 uses `?? 1`, B38 checks 0.3 ± 0.02; both seen failing against broken code.
Status:         absorbed

## L-016 – 2026-12-28 – Phone testing over USB cost an hour; the slider kept announcing 10 … 90 %
What:           1) `edge://inspect` showed the phone "Offline · Pending authentication" because the phone was in *Charge only*; after switching to *File transfer*, port forwarding still gave `ERR_CONNECTION_REFUSED`. `adb reverse tcp:8000 tcp:8000` then reached the PC but gave `ERR_EMPTY_RESPONSE`; a server on port 8010, forwarded to VS Code's port for it, worked. Root cause of the empty response on 8000 not verified (likely two listeners on Windows port 8000: WSL relay and VS Code). 2) After #9 changed the split to 20 … 80 %, `index.html` still declared `aria-valuemin="10"` and `aria-valuemax="90"`; found in the release doc review.
Cause:          1) The README described only the happy path for a Linux/Windows host, not WSL behind VS Code, and not the USB mode. 2) The limits existed twice (core.js and the markup) and no test compared them.
Handoff:        1) Code → use (developer setup). 2) Design → code.
Countermeasure: 1) Level 4 – README: USB mode, adb path, WSL check and the alternative-port workaround; cannot be automated. 2) Level 1 – app.js sets the slider's aria limits from SPLIT_MIN and SPLIT_MAX; the markup no longer repeats them. Level 2 – B38 checks them.
Status:         absorbed
