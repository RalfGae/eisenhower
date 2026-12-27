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

## IF-03 Browser storage

| Store | Key | Content |
|---|---|---|
| `localStorage` | `eisenhower-cache` | Copy of the task list plus a `dirty` flag (SR-SYN-12) |
| IndexedDB | database `eisenhower`, store `kv`, key `handle` | Handle of the connected file (SR-FIL-01) |
| Cache Storage | `eisenhower-<version>` | App files for the offline start (SR-PWA-02, SR-PWA-04) |

Task data is never sent over the network (SR-SEC-02).

## IF-04 Build stamp

`app.js` contains `const BUILD = "__BUILD__";`. The deploy job replaces it with the first 8 characters of the commit id; the menu shows it next to the version (SR-REL-03). Locally the menu shows "local".
