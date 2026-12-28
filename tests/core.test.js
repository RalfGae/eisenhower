"use strict";
// Unit tests (C) for the pure logic in core.js. Each title starts with its ID from docs/requirements.md §5.
const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("../core.js");

const T0 = Date.parse("2026-06-17T12:00:00.000Z");
const iso = ms => new Date(ms).toISOString();
const task = (id, extra = {}) => ({ id, title: id, notes: "", tags: [], urgent: false, important: false, done: false, doneAt: null,
  deleted: false, order: 0, createdAt: iso(T0), updatedAt: iso(T0), ...extra });
const ids = list => list.map(t => t.id).sort().join(",");

test("C01 qOf derives the quadrant from urgent + important", () => {
  assert.equal(C.qOf({ urgent: true, important: true }), "q1");
  assert.equal(C.qOf({ urgent: false, important: true }), "q2");
  assert.equal(C.qOf({ urgent: true, important: false }), "q3");
  assert.equal(C.qOf({ urgent: false, important: false }), "q4");
});

test("C02 esc escapes all HTML special characters", () => {
  assert.equal(C.esc(`<b a="x">'&'</b>`), "&lt;b a=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/b&gt;");
});

test("C04 tagChips ignores done and deleted tasks", () => {
  const tagged = task("a", { tags: ["work"] });
  assert.deepEqual(C.tagChips([tagged, task("b", { tags: ["old"], done: true }), task("c", { tags: ["gone"], deleted: true })]), { tags: ["work"] });
  assert.deepEqual(C.tagChips([]), { tags: [] });
});

test("C05 matchesFilter handles all and a tag", () => {
  const tagged = task("a", { tags: ["work"] }), plain = task("b");
  assert.ok(C.matchesFilter(tagged, null) && C.matchesFilter(plain, null));
  assert.ok(C.matchesFilter(tagged, "work") && !C.matchesFilter(plain, "work"));
});

test("C08 validFilter falls back to all when nothing matches anymore", () => {
  const tagged = task("a", { tags: ["work"] }), plain = task("b");
  assert.equal(C.validFilter("work", [tagged, plain]), "work");
  assert.equal(C.validFilter("work", [plain]), null);
  assert.equal(C.validFilter("work", [task("a", { tags: ["work"], done: true })]), null);
  assert.equal(C.validFilter(null, [tagged]), null);
});

test("C09 normalize fills defaults, lowercases tags and drops entries without id", () => {
  const out = C.normalize({ tasks: [{ id: 1, title: "A", tags: [" Work ", "", "HOME", "#home"], urgent: 1 }, { title: "no id" }] });
  assert.deepEqual(out, [{ id: "1", title: "A", notes: "", tags: ["work", "home"], urgent: true, important: false,
    done: false, doneAt: null, deleted: false, order: 0, createdAt: "1970-01-01T00:00:00.000Z", updatedAt: "1970-01-01T00:00:00.000Z" }]);
});

test("C10 normalize returns an empty list for documents without tasks", () => {
  assert.deepEqual(C.normalize(null), []);
  assert.deepEqual(C.normalize({}), []);
});

test("C11 merge keeps the union and the newer version per id", () => {
  const older = task("a", { title: "old" }), newer = task("a", { title: "new", updatedAt: iso(T0 + 1000) });
  const out = C.merge([older, task("b")], [newer, task("c")]);
  assert.equal(ids(out), "a,b,c");
  assert.equal(out.find(t => t.id === "a").title, "new");
  assert.equal(C.merge([newer], [older])[0].title, "new");
});

test("C12 merge lets a newer deletion win over an older edit", () => {
  const out = C.merge([task("a", { title: "edited" })], [task("a", { deleted: true, updatedAt: iso(T0 + 1) })]);
  assert.equal(out[0].deleted, true);
});

test("C13 merge keeps tombstones of any age", () => {
  const old = task("old", { deleted: true, updatedAt: iso(T0 - 400 * C.DAY) });
  assert.equal(ids(C.merge([old], [])), "old");
  assert.equal(ids(C.merge([], [old])), "old");
});

test("C14 nextStamp uses the current time, or 1 ms after a previous timestamp that lies in the future", () => {
  assert.equal(C.nextStamp(iso(T0 - 1000), T0), iso(T0));
  assert.equal(C.nextStamp(iso(T0 + 3600e3), T0), iso(T0 + 3600e3 + 1));
  assert.equal(C.nextStamp(null, T0), iso(T0));
});

test("C15 an edit stamped with nextStamp wins against a stored version from the future", () => {
  const stored = task("a", { updatedAt: iso(T0 + 3600e3) });
  const edited = { ...stored, done: true, doneAt: iso(T0), updatedAt: C.nextStamp(stored.updatedAt, T0) };
  assert.equal(C.merge([edited], [stored])[0].done, true);
  assert.equal(C.merge([stored], [edited])[0].done, true);
});

test("C16 sameTasks ignores order", () => {
  assert.equal(C.sameTasks([task("a"), task("b")], [task("b"), task("a")]), true);
  assert.equal(C.sameTasks([task("a")], [task("a", { title: "x" })]), false);
});

test("C17 parseDoc accepts empty text and valid documents", () => {
  assert.deepEqual(C.parseDoc(""), { tasks: [] });
  assert.deepEqual(C.parseDoc("  \n"), { tasks: [] });
  assert.equal(C.parseDoc(JSON.stringify({ tasks: [task("a")] })).tasks.length, 1);
});

test("C18 parseDoc refuses broken or foreign files so they are never overwritten", () => {
  assert.throws(() => C.parseDoc("{not json"), /not valid JSON/);
  assert.throws(() => C.parseDoc("{}"), /Eisenhower format/);
  assert.throws(() => C.parseDoc("[]"), /Eisenhower format/);
});

test("C42 merge picks the same winner for equal timestamps whatever the argument order", () => {
  const x = task("a", { title: "x" }), y = task("a", { title: "y" });
  assert.deepEqual(C.merge([x], [y]), C.merge([y], [x]));
});

test("C43 visibleIn shows the open tasks of one quadrant that match the filter, ranked by order", () => {
  const list = [task("late", { order: 2, tags: ["w"] }), task("early", { order: 1, tags: ["w"] }), task("plain", { order: 0 }),
    task("done", { done: true, tags: ["w"] }), task("other", { urgent: true, tags: ["w"] })];
  assert.deepEqual(C.visibleIn(list, "q4", null).map(t => t.id), ["plain", "early", "late"]);
  assert.deepEqual(C.visibleIn(list, "q4", "w").map(t => t.id), ["early", "late"]);
});

test("C44 archive lists finished, not deleted tasks, newest first", () => {
  const list = [task("old", { done: true, doneAt: iso(T0) }), task("new", { done: true, doneAt: iso(T0 + 1) }),
    task("gone", { done: true, deleted: true, doneAt: iso(T0 + 2) }), task("open")];
  assert.deepEqual(C.archive(list).map(t => t.id), ["new", "old"]);
});

test("C45 docText writes a pretty-printed document sorted by createdAt that reads back unchanged", () => {
  const list = [task("b", { createdAt: iso(T0 + 1) }), task("a")];
  const txt = C.docText(list, T0);
  assert.match(txt, /^\{\n  "schema": "eisenhower-todos",\n  "version": 1,/);
  assert.ok(txt.endsWith("\n"));
  assert.deepEqual(C.normalize(C.parseDoc(txt)).map(t => t.id), ["a", "b"]);
});

const ranked = (...orders) => orders.map((order, i) => task("t" + i, { order }));
// Applies the result of placeAt and returns the resulting id order of the quadrant.
const after = (others, index, id = "x") => {
  const o = C.placeAt(others, index, id, 5000);
  return [...others, task(id)].map(t => ({ id: t.id, order: id === t.id || t.id in o ? o[t.id] : t.order }))
    .sort((a, b) => a.order - b.order).map(t => t.id).join(",");
};

test("C28 placeAt puts a task at the top, between two others, at the bottom or into an empty quadrant", () => {
  const others = ranked(1000, 2000, 3000);
  assert.equal(after(others, 0), "x,t0,t1,t2");
  assert.equal(after(others, 1), "t0,x,t1,t2");
  assert.equal(after(others, 2), "t0,t1,x,t2");
  assert.equal(after(others, 3), "t0,t1,t2,x");
  assert.deepEqual(C.placeAt([], 0, "x", 5000), { x: 5000 });
  assert.equal(after(others, -4), "x,t0,t1,t2");
  assert.equal(after(others, 99), "t0,t1,t2,x");
});

test("C29 placeAt changes only the moved task while there is room", () => {
  assert.deepEqual(Object.keys(C.placeAt(ranked(1000, 2000), 1, "x")), ["x"]);
});

test("C30 placeAt renumbers the quadrant when no room is left between two tasks", () => {
  const others = ranked(1000, 1001, 1002);
  assert.equal(Object.keys(C.placeAt(others, 1, "x")).length, 4);
  assert.equal(after(others, 1), "t0,x,t1,t2");
  assert.equal(after(ranked(7, 7, 7), 2), "t0,t1,x,t2");
});

test("C31 repeated inserts into the same gap keep the order, also across renumbering", () => {
  let list = ranked(1000, 2000);
  for(let n = 0; n < 40; n++){
    const id = "m" + n, o = C.placeAt(list, 1, id);
    list = [...list, task(id)].map(t => t.id in o ? { ...t, order: o[t.id] } : t).sort((a, b) => a.order - b.order);
    assert.equal(list[1].id, id, `insert ${n} is not at slot 1`);
  }
  assert.deepEqual([list[0].id, list.at(-1).id], ["t0", "t1"]);
});

test("C46 applyOrders gives every task whose order changes a newer updatedAt and leaves the others untouched", () => {
  const list = ranked(1000, 1001, 1002);
  const out = C.applyOrders(list, C.placeAt(list.slice(1), 1, "t0", T0 + 9), { t0: { urgent: true } }, T0 + 9);
  const byId = Object.fromEntries(out.map(t => [t.id, t]));
  assert.equal(byId.t0.urgent, true);
  for(const t of out) if(t.order !== list.find(x => x.id === t.id).order) assert.ok(C.ts(t.updatedAt) > T0, `${t.id} not stamped`);
  const same = C.applyOrders(list, { t1: 1001 }, {}, T0 + 9);
  assert.equal(same[1], list[1], "an unchanged task keeps its object and timestamp");
});

test("C47 bottomOrder places below the last open task of the quadrant", () => {
  const list = [task("a", { order: 5 }), task("b", { order: 9 }), task("c", { order: 50, done: true }), task("d", { order: 70, urgent: true })];
  assert.equal(C.bottomOrder(list, "q4", T0), 9 + C.RANK_STEP);
  assert.equal(C.bottomOrder([], "q4", T0), T0);
});
