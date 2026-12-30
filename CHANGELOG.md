# Changelog

One entry per merged PR: what changed, why, how it was checked. Kept short.

## 0.2.0 - 2026-12-30

Released without the manual checks M6 (Syncthing), M14 (restart with a file) and M15 (Open file on Android); M3, M10, M11 passed on a real phone. Run the open ones before relying on the file sync.

- **#12 Release date** – date set to the release day, open manual checks noted. Why: release. Check: S06.
- **#10 Release 0.2.0 docs** – docs checked against the code: README feature table and phone setup (USB mode, adb, WSL), guidelines test table, interface description, requirements header; slider aria limits now set from the code (were still 10 … 90 %); release notes final; obsolete backlog item removed. Why: release. Check: CI green, B38 seen failing with a wrong limit (L-016).
- **#9 Quick start, What's new in help, split dot tuned** – ? opens with a 4-step quick start plus 2 hints; *What's new* there shows the notes of every version; split limited to 20 … 80 % so a row never shrinks to its heading; dot 25 % smaller (16.5 px, touch target 28.5 px), long press 0.5 s instead of 1 s. Why: manual checks M10, M11. Check: C24, C25, C49, B38, B39, B46, B47, each seen failing against broken code.
- **#8 What's new and help** – popup with release notes once per user after an update (synced via hidden entry `version-seen`, shown only after the first sync); help (?) with gestures, version and build; release notes for 0.2.0. Why: backlog. Check: C36 … C41, S13, B42 … B46, each seen failing against broken code.
- **#7 Split handle** – dot on the matrix centre resizes the rows (10 … 90 %, later 20 … 80 %, #9): mouse drag, long press on touch, double-click/tap resets, arrow keys in 2 % steps; stored in the file as hidden entry `layout`, same on every device. Why: backlog. Check: C24 … C27, S12, B38 … B41, each seen failing against broken code (L-015).
- **#6 Archive and review** – Review of the last 14 days in the archive; *Clear history* with confirmation, kept cleared across devices by a hidden marker; *Replace from JSON* with Undo (browser only); "no tag" chip; backup reminder without a file. Why: backlog. Check: C03 … C48, B31 … B37, each seen failing against broken code.
- **#5 Ranking** – drag a card to any slot, in its own or another quadrant; a line marks the slot; long lists scroll at the edge; renumbering stamps every moved task so the order syncs. New, edited-across and restored tasks go to the bottom. Why: backlog. Check: C28 … C31, C46, C47, B27 … B30, each seen failing against broken code (L-014).
- **#4 Backlog** – OpenSSF Scorecard noted as a research item. Why: decide later. Check: docs only.
- **#3 Automate former manual checks** – B20 … B26: restart + Allow, long press, two devices on one file, offline start, contrast, save after failure, filter fallback. Manual checks 10 → 5. *Delegate* colour darkened (contrast 3.65 → 5.3:1, L-012). Why: fewer manual steps per release. Check: CI green; each new test seen failing against broken code (found L-013).
- **#2 Foundation** – `core.js` / `app.js` split, English UI, strict CSP, C/S/B tests with traceability, CI publishing only `main`, docs. Merge ties resolved the same on every device; tombstones kept; file written only on change; Node 22 enforced; JSON task files kept out of git. Why: guardrails before features. Check: CI green; manual on PC (Edge): file connect and save (L-007 … L-011).
- **#1 Guidelines** – algorithm, first principles, V-model loop, branches, localhost testing, every failure becomes a check, learnings log.

## 0.1.0 - 2026-10-06

First version: matrix, drag and drop, archive, notes and tags, local JSON file.
