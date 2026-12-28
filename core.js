"use strict";
// Pure logic shared by the app (app.js) and the unit tests: no DOM, no storage, no network.

// Raise on every release together with CACHE in sw.js and a CHANGELOG.md entry (checked by tests/static.test.js).
const APP_VERSION = "0.2.0";
const DAY = 864e5;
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
// the deletion; there is no automatic purge.
function merge(a, b){
  const m = new Map();
  for(const t of [...a, ...b]){
    const e = m.get(t.id);
    m.set(t.id, e ? newer(e, t) : t);
  }
  return [...m.values()];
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

// Tag filter: null = all, or a tag string.
const isOpen = t => !t.deleted && !t.done;
const matchesFilter = (t, filter) => !filter || t.tags.includes(filter);
function tagChips(tasks){
  return { tags: [...new Set(tasks.filter(isOpen).flatMap(t => t.tags))].sort() };
}
// A filter whose last matching open task is gone falls back to "all", or the matrix stays empty.
function validFilter(filter, tasks){
  return filter && tagChips(tasks).tags.includes(filter) ? filter : null;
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

const archive = tasks => tasks.filter(t => t.done && !t.deleted).sort((a, b) => ts(b.doneAt) - ts(a.doneAt));

if(typeof module !== "undefined") module.exports = {
  APP_VERSION, DAY, SCHEMA, Q, qOf, esc, ts, normTags,
  normalize, merge, sorted, sameTasks, nextStamp, parseDoc, toDoc, docText,
  isOpen, matchesFilter, tagChips, validFilter, visibleIn, archive,
  RANK_STEP, placeAt, applyOrders, bottomOrder
};
