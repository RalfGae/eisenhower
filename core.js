"use strict";
// Pure logic shared by the app (app.js) and the unit tests: no DOM, no storage, no network.

// Raise on every release together with CACHE in sw.js, package.json, a CHANGELOG.md entry and RELEASE_NOTES
// (checked by tests/static.test.js).
const APP_VERSION = "0.2.0";

// User-facing notes per version for the "What's new" popup; a test requires an entry for APP_VERSION.
const RELEASE_NOTES = {
  "0.2.0": [
    "Drag a card to any slot to rank it, in its own quadrant or between two cards of another one.",
    "Drag the dot in the middle of the matrix up or down to give one row more room; on a phone, hold it for half a second first. Double-click or double-tap resets it.",
    "The ✓ archive opens with a Review of what you finished in the last 14 days.",
    "Clear history in the ⋯ menu removes done and deleted tasks for good.",
    "New filter chip \"no tag\" shows the tasks without a tag.",
    "Without a file: Replace from JSON restores a backup, and the status line reminds you to make one.",
    "The ? help starts with a quick start and shows these notes again under What's new."
  ]
};
const DAY = 864e5;
const REVIEW_DAYS = 14;
const BACKUP_REMINDER_DAYS = 7;
const SCHEMA = "eisenhower-todos";

const Q = {
  q1: { urgent: true,  important: true,  name: "Do now",   hint: "urgent & important" },
  q2: { urgent: false, important: true,  name: "Schedule", hint: "important, not urgent" },
  q3: { urgent: true,  important: false, name: "Delegate", hint: "urgent, not important" },
  q4: { urgent: false, important: false, name: "Drop",     hint: "neither" }
};
const qOf = t => t.important ? (t.urgent ? "q1" : "q2") : (t.urgent ? "q3" : "q4");
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ts = s => Date.parse(s) || 0;
const EPOCH = "1970-01-01T00:00:00.000Z";

const normTags = list => [...new Set((Array.isArray(list) ? list : [])
  .map(x => String(x).trim().toLowerCase().replace(/^#/, "")).filter(Boolean))];

function normalize(doc){
  if(!doc || !Array.isArray(doc.tasks)) return [];
  return doc.tasks.filter(t => t && t.id).map(t => ({
    id: String(t.id), title: String(t.title ?? ""), notes: String(t.notes ?? ""),
    tags: normTags(t.tags),
    urgent: !!t.urgent, important: !!t.important,
    done: !!t.done, doneAt: t.doneAt || null, deleted: !!t.deleted,
    order: Number(t.order) || 0,
    createdAt: t.createdAt || EPOCH,
    updatedAt: t.updatedAt || t.createdAt || EPOCH
  }));
}

// Deterministic tie-break when two versions of a task carry the same updatedAt:
// the JSON text decides, so every device picks the same winner whatever the argument order.
const canon = t => JSON.stringify(t, Object.keys(t).sort());
function newer(a, b){
  const d = ts(a.updatedAt) - ts(b.updatedAt);
  if(d) return d > 0 ? a : b;
  return canon(a) >= canon(b) ? a : b;
}

// Per task id the newer version wins. Deleted tasks stay as tombstones, so other devices learn about
// the deletion; there is no automatic purge, only Clear history.
function merge(a, b){
  const m = new Map();
  for(const t of [...a, ...b]){
    const e = m.get(t.id);
    m.set(t.id, e ? newer(e, t) : t);
  }
  return applyCleared([...m.values()]);
}

// "Clear history" is stored as a hidden, deleted entry whose updatedAt is the moment of clearing. Every merge
// drops done and deleted tasks last changed at or before that moment, so cleared tasks do not come back from
// another device. Older app versions see a deleted task and ignore it.
const CLEARED_ID = "history-cleared";
const LAYOUT_ID = "layout";
const SEEN_ID = "version-seen";
const isMeta = t => t.id === CLEARED_ID || t.id === LAYOUT_ID || t.id === SEEN_ID;
function applyCleared(tasks){
  const m = tasks.find(t => t.id === CLEARED_ID);
  if(!m) return tasks;
  const cutoff = ts(m.updatedAt);
  return tasks.filter(t => isMeta(t) || !((t.done || t.deleted) && ts(t.updatedAt) <= cutoff));
}
const historyCount = tasks => tasks.filter(t => !isMeta(t) && (t.done || t.deleted)).length;
function clearHistory(tasks, nowMs = Date.now()){
  const e = tasks.find(t => t.id === CLEARED_ID);
  const at = e ? nextStamp(e.updatedAt, nowMs) : new Date(nowMs).toISOString();
  const marker = { id: CLEARED_ID, title: "history cleared", notes: "", tags: [], urgent: false, important: false,
    done: false, doneAt: null, deleted: true, order: 0, createdAt: e ? e.createdAt : at, updatedAt: at };
  return applyCleared([...tasks.filter(t => t !== e), marker]);
}

const sorted = list => [...list].sort((x, y) => ts(x.createdAt) - ts(y.createdAt) || (x.id < y.id ? -1 : x.id > y.id ? 1 : 0));
const sameTasks = (a, b) => JSON.stringify(sorted(a).map(canon)) === JSON.stringify(sorted(b).map(canon));

// An edit must always win over the version it changes, even if that version's timestamp lies in the future.
const nextStamp = (prevIso, nowMs = Date.now()) => new Date(Math.max(nowMs, ts(prevIso) + 1)).toISOString();

// Throws instead of returning empty so a broken file is never overwritten.
function parseDoc(txt){
  if(!String(txt ?? "").trim()) return { tasks: [] };
  let d;
  try{ d = JSON.parse(txt); }
  catch(e){ throw new Error("Stored file is not valid JSON - not overwritten"); }
  if(!d || !Array.isArray(d.tasks)) throw new Error("Stored file is not in Eisenhower format - not overwritten");
  return d;
}

function toDoc(tasks, nowMs = Date.now()){
  return { schema: SCHEMA, version: 1, updatedAt: new Date(nowMs).toISOString(), tasks: sorted(tasks) };
}
const docText = (tasks, nowMs) => JSON.stringify(toDoc(tasks, nowMs), null, 2) + "\n";

// Tag filter: null = all, a tag string, or NO_TAG (an object, so it can never equal a user's tag).
const NO_TAG = Object.freeze({ none: true });
const isOpen = t => !t.deleted && !t.done;
const matchesFilter = (t, filter) => !filter || (filter === NO_TAG ? !t.tags.length : t.tags.includes(filter));
// "no tag" is only offered while open tasks with and without tags exist side by side.
function tagChips(tasks){
  const open = tasks.filter(isOpen);
  const tags = [...new Set(open.flatMap(t => t.tags))].sort();
  return { tags, hasNoTag: tags.length > 0 && open.some(t => !t.tags.length) };
}
// A filter whose last matching open task is gone falls back to "all", or the matrix stays empty.
function validFilter(filter, tasks){
  const { tags, hasNoTag } = tagChips(tasks);
  if(filter === NO_TAG) return hasNoTag ? filter : null;
  return filter && tags.includes(filter) ? filter : null;
}

const visibleIn = (tasks, q, filter) => tasks
  .filter(t => isOpen(t) && qOf(t) === q && matchesFilter(t, filter))
  .sort((a, b) => a.order - b.order || ts(a.createdAt) - ts(b.createdAt));
// Ranking inside a quadrant: "order" sorts ascending. A task moved between two others gets the value
// in the middle; when no room is left, the whole quadrant is renumbered. Returns { taskId: newOrder }.
const RANK_STEP = 1000;
function placeAt(others, index, id, nowMs = Date.now()){
  const i = Math.max(0, Math.min(index, others.length));
  const a = i > 0 ? others[i - 1].order : null, b = i < others.length ? others[i].order : null;
  if(a === null && b === null) return { [id]: nowMs };
  if(a === null) return { [id]: b - RANK_STEP };
  if(b === null) return { [id]: a + RANK_STEP };
  if(b - a >= 2) return { [id]: (a + b) / 2 };
  const base = others[0].order, out = {};
  [...others.slice(0, i), { id }, ...others.slice(i)].forEach((t, k) => { out[t.id] = base + k * RANK_STEP; });
  return out;
}
// Applies placeAt's result. Every task whose order changes gets a new updatedAt, so a renumbering
// reaches other devices like any other change.
function applyOrders(tasks, orders, patch = {}, nowMs = Date.now()){
  return tasks.map(t => {
    if(!(t.id in orders)) return t;
    const next = { ...t, order: orders[t.id], ...(t.id in patch ? patch[t.id] : {}) };
    return canon(next) === canon(t) ? t : { ...next, updatedAt: nextStamp(t.updatedAt, nowMs) };
  });
}
// Order value for the bottom of a quadrant: new tasks, tasks moved with the editor, restored tasks.
function bottomOrder(tasks, q, nowMs = Date.now()){
  const orders = tasks.filter(t => isOpen(t) && qOf(t) === q).map(t => t.order);
  return orders.length ? Math.max(...orders) + RANK_STEP : nowMs;
}

// The matrix split (share of the rows' height for the upper row) lives in the task list as a hidden,
// deleted entry, so it syncs like a task and older app versions ignore it. The share is kept in "order".
const SPLIT_DEFAULT = 0.5, SPLIT_MIN = 0.2, SPLIT_MAX = 0.8;
const clampSplit = r => Number.isFinite(r) ? Math.min(SPLIT_MAX, Math.max(SPLIT_MIN, r)) : SPLIT_DEFAULT;
function getSplit(tasks){
  const e = tasks.find(t => t.id === LAYOUT_ID);
  return e && e.order > 0 ? clampSplit(e.order) : SPLIT_DEFAULT;
}
function withSplit(tasks, ratio, nowMs = Date.now()){
  const order = clampSplit(ratio), e = tasks.find(t => t.id === LAYOUT_ID);
  if(e) return e.order === order ? tasks : tasks.map(t => t === e ? { ...e, order, updatedAt: nextStamp(e.updatedAt, nowMs) } : t);
  const at = new Date(nowMs).toISOString();
  return [...tasks, { id: LAYOUT_ID, title: "layout", notes: "", tags: [], urgent: false, important: false,
    done: false, doneAt: null, deleted: true, order, createdAt: at, updatedAt: at }];
}

// "What's new": the last version the user was shown is kept in the hidden "version-seen" entry (version in
// "notes"), so the popup appears once per user and not once per device.
const cmpVersion = (a, b) => {
  const x = String(a).split(".").map(Number), y = String(b).split(".").map(Number);
  for(let i = 0; i < 3; i++){ const d = (x[i] || 0) - (y[i] || 0); if(d) return d < 0 ? -1 : 1; }
  return 0;
};
const getSeenVersion = tasks => { const e = tasks.find(t => t.id === SEEN_ID); return e && e.notes ? e.notes : null; };
// silent: a version recorded without showing anything gets the oldest possible timestamp, so it never wins a
// merge against an acknowledgement from another device and causes no write on its own.
function withSeenVersion(tasks, version, nowMs = Date.now(), { silent = false } = {}){
  const e = tasks.find(t => t.id === SEEN_ID);
  if(e && e.notes === version) return tasks;
  if(e) return tasks.map(t => t === e ? { ...e, notes: version, updatedAt: nextStamp(e.updatedAt, nowMs) } : t);
  const at = silent ? EPOCH : new Date(nowMs).toISOString();
  return [...tasks, { id: SEEN_ID, title: "version seen", notes: version, tags: [], urgent: false, important: false,
    done: false, doneAt: null, deleted: true, order: 0, createdAt: at, updatedAt: at }];
}
// { show, notes }: show the popup with the notes of every version newer than the seen one up to the current one.
// { record }: nothing to show, but remember the current version (new user with an empty list, or a version
// without notes).
// The notes of every version up to the current one, newest first (help: "What's new").
function allNotes(current = APP_VERSION, notes = RELEASE_NOTES){
  return Object.keys(notes).filter(v => cmpVersion(v, current) <= 0)
    .sort((a, b) => cmpVersion(b, a)).map(v => ({ version: v, items: notes[v] }));
}
function whatsNew(tasks, current = APP_VERSION, notes = RELEASE_NOTES){
  const seen = getSeenVersion(tasks);
  if(seen && cmpVersion(current, seen) <= 0) return { show: false, record: false };
  const list = allNotes(current, notes).filter(n => !seen || cmpVersion(n.version, seen) > 0);
  const newcomer = !seen && !tasks.some(t => !isMeta(t));
  return list.length && !newcomer ? { show: true, notes: list } : { show: false, record: true };
}

// The last REVIEW_DAYS local calendar days including today; offset 0 = today, 1 = yesterday.
function reviewGroups(tasks, now = new Date()){
  const days = [...Array(REVIEW_DAYS)].map((_, i) => { const d = new Date(now); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - i); return d; });
  const done = tasks.filter(t => t.done && !t.deleted && t.doneAt);
  const groups = days.map((date, offset) => ({ date, offset,
    items: done.filter(t => new Date(t.doneAt).toDateString() === date.toDateString()).sort((a, b) => ts(b.doneAt) - ts(a.doneAt)) }));
  return { groups, total: groups.reduce((n, g) => n + g.items.length, 0) };
}

// Without a connected file the browser holds the only copy, so nudge for a backup.
function backupHint(tasks, lastBackupIso, nowMs = Date.now()){
  const last = ts(lastBackupIso), days = Math.floor((nowMs - last) / DAY);
  if(!tasks.some(t => !t.deleted) || (last && days < BACKUP_REMINDER_DAYS)) return "Saved in this browser";
  return "Saved in this browser · " + (last ? `last backup ${days} days ago` : "no backup yet");
}

const archive = tasks => tasks.filter(t => t.done && !t.deleted).sort((a, b) => ts(b.doneAt) - ts(a.doneAt));

if(typeof module !== "undefined") module.exports = {
  APP_VERSION, RELEASE_NOTES, DAY, REVIEW_DAYS, BACKUP_REMINDER_DAYS, SCHEMA, Q, qOf, esc, ts, normTags,
  normalize, merge, sorted, sameTasks, nextStamp, parseDoc, toDoc, docText,
  isOpen, matchesFilter, tagChips, validFilter, visibleIn, archive,
  RANK_STEP, placeAt, applyOrders, bottomOrder,
  NO_TAG, CLEARED_ID, LAYOUT_ID, SEEN_ID, isMeta, cmpVersion, getSeenVersion, withSeenVersion, whatsNew, allNotes, SPLIT_DEFAULT, SPLIT_MIN, SPLIT_MAX, clampSplit, getSplit, withSplit, applyCleared, historyCount, clearHistory, reviewGroups, backupHint
};
