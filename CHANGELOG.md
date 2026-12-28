# Changelog

## 0.2.0 - unreleased

Foundation for development with checks (feature/foundation):

- Logic split into `core.js` (pure, unit-tested) and `app.js` (UI, file access).
- English UI.
- Unit, static, traceability and browser tests; `npm test` runs all of them.
- GitHub Actions: tests on every push and PR; only `main` is published, from an explicit file list.
- Content Security Policy: no inline code, network access only to the own origin.
- Merge: equal timestamps resolve the same way on every device; tombstones are no longer purged.
- The file is written only when its content changes.
- Docs: requirements with traceability, interface description, diagrams, guidelines, learnings.

Automated former manual checks (feature/automate-checks):

- Browser tests for restart with a remembered file, long press on touch, two devices on one file, offline start, layout and contrast, saving after a failure, filter fallback (B20 … B26).
- Manual checks reduced from 10 to 5: only what needs a real dialog, a real phone or Syncthing.
- *Delegate* colour darkened for readable contrast (WCAG AA).

## 0.1.0 - 2026-10-06

First version: matrix, drag and drop, archive, notes and tags, local JSON file.
