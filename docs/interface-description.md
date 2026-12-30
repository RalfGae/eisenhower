# Eisenhower – interface description

Technical interfaces of the app. Requirements: `requirements.md`.

## IF-01 Task document (`todos.json`)

The connected file and every *Download copy* use this format (SR-SYN-14: pretty-printed, tasks sorted by `createdAt`).

```json
{
  "schema": "eisenhower-todos",
  "version": 1,
  "updatedAt": "2026-12-28T09:00:00.000Z",
  "tasks": [{
    "id": "uuid", "title": "…", "notes": "…", "tags": ["work"],
    "urgent": true, "important": true,
    "done": false, "doneAt": null, "deleted": false,
    "order": 1766912400000,
    "createdAt": "2026-12-28T09:00:00.000Z",
    "updatedAt": "2026-12-28T09:00:00.000Z"
  }]
}
```

| Field | Meaning |
|---|---|
| `urgent`, `important` | Define the quadrant (SR-TSK-01); the quadrant itself is not stored. |
| `order` | Rank inside the quadrant, ascending (SR-TSK-12). |
| `done`, `doneAt` | Finished, and when (SR-TSK-05). |
| `deleted` | Tombstone (SR-TSK-06); never removed automatically (SR-SYN-03). |
| `updatedAt` | Decides the merge per task (SR-SYN-01). |

A document without `tasks` array, or text that is not JSON, is refused and never overwritten (SR-LOC-05).

## IF-02 Rules for external writers (n8n, scripts, other tools)

- Give every changed task a new `updatedAt` (ISO 8601, UTC) later than its previous one (SR-TSK-04); otherwise the older version wins at the next merge.
- New tasks need a unique `id`.
- Delete by setting `"deleted": true`, never by removing the entry; a removed entry comes back from any device that still has it.
- Keep the file valid JSON at all times; write to a temporary file and rename if the tool allows it.
- Keep hidden entries (IF-05) unchanged; skip them like any deleted task.

## IF-03 Browser storage

| Store | Key | Content |
|---|---|---|
| `localStorage` | `eisenhower-cache` | Copy of the task list plus a `dirty` flag (SR-SYN-12) |
| `localStorage` | `eisenhower-last-backup` | Time of the last *Download copy* (SR-LOC-02, SR-LOC-03) |
| IndexedDB | database `eisenhower`, store `kv`, key `handle` | Handle of the connected file (SR-FIL-01) |
| Cache Storage | `eisenhower-<version>` | App files for the offline start (SR-PWA-02, SR-PWA-04) |

Task data is never sent over the network (SR-SEC-02).

## IF-04 Build stamp

`app.js` contains `const BUILD = "__BUILD__";`. The deploy job replaces it with the first 8 characters of the commit id; the menu and the help show it next to the version (SR-REL-03). Locally they show "local".

## IF-05 Hidden entries

Some settings live in `tasks` as entries with `"deleted": true`, so they sync like a task and older app versions
ignore them. They never show as a task, tag or archive item.

| `id` | Meaning |
|---|---|
| `history-cleared` | Moment of the last *Clear history* in `updatedAt`; every merge drops done and deleted tasks changed at or before it (SR-ARC-05). |
| `layout` | Matrix split in `order`: share of the rows' height for the upper row, 0.2 … 0.8 (SR-LAY-02, SR-LAY-03). |
| `version-seen` | Last app version whose release notes the user has seen, in `notes` (SR-VER-02). |
