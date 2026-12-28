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
  assert.equal(C.tagChips([tagged, task("b", { done: true }), task("c", { deleted: true })]).hasNoTag, false);
  assert.deepEqual(C.tagChips([task("d", { tags: ["old"], done: true }), task("e")]), { tags: [], hasNoTag: false });
  assert.deepEqual(C.tagChips([tagged, task("g", { tags: ["gone"], deleted: true })]), { tags: ["work"], hasNoTag: false });
});

test("C03 tagChips offers 'no tag' only when open tasks with and without tags exist", () => {
  const tagged = task("a", { tags: ["work"] }), plain = task("b");
  assert.deepEqual(C.tagChips([tagged, plain]), { tags: ["work"], hasNoTag: true });
  assert.equal(C.tagChips([plain]).hasNoTag, false);
  assert.equal(C.tagChips([tagged]).hasNoTag, false);
  assert.equal(C.tagChips([]).hasNoTag, false);
});

test("C05 matchesFilter handles all, a tag and 'no tag'", () => {
  const tagged = task("a", { tags: ["work"] }), plain = task("b");
  assert.ok(C.matchesFilter(tagged, null) && C.matchesFilter(plain, null));
  assert.ok(C.matchesFilter(tagged, "work") && !C.matchesFilter(plain, "work"));
  assert.ok(!C.matchesFilter(tagged, C.NO_TAG) && C.matchesFilter(plain, C.NO_TAG));
});

test("C06 a user tag called 'no tag' never equals the 'no tag' filter", () => {
  const odd = task("a", { tags: ["no tag"] });
  assert.ok(C.matchesFilter(odd, "no tag"));
  assert.ok(!C.matchesFilter(odd, C.NO_TAG));
});

test("C08 validFilter falls back to all when nothing matches anymore", () => {
  const tagged = task("a", { tags: ["work"] }), plain = task("b");
  assert.equal(C.validFilter("work", [tagged, plain]), "work");
  assert.equal(C.validFilter("work", [plain]), null);
  assert.equal(C.validFilter("work", [task("a", { tags: ["work"], done: true })]), null);
  assert.equal(C.validFilter(null, [tagged]), null);
  assert.equal(C.validFilter(C.NO_TAG, [tagged, plain]), C.NO_TAG);
  assert.equal(C.validFilter(C.NO_TAG, [tagged, task("b", { done: true })]), null);
  assert.equal(C.validFilter(C.NO_TAG, [plain]), null);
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

test("C22 reviewGroups groups the last 14 local calendar days, newest first", () => {
  const now = new Date(2026, 5, 17, 10, 0);
  const at = (d, h, m = 0) => new Date(2026, 5, d, h, m).toISOString();
  const list = [
    task("today-early", { done: true, doneAt: at(17, 8) }),
    task("today-late", { done: true, doneAt: at(17, 9) }),
    task("yesterday-late", { done: true, doneAt: at(16, 23, 30) }),
    task("thirteen-days-ago", { done: true, doneAt: at(4, 12) }),
    task("fourteen-days-ago", { done: true, doneAt: at(3, 12) }),
    task("deleted", { done: true, deleted: true, doneAt: at(17, 7) }),
    task("open")
  ];
  const { groups, total } = C.reviewGroups(list, now);
  assert.equal(groups.length, 14);
  assert.deepEqual(groups[0].items.map(t => t.id), ["today-late", "today-early"]);
  assert.deepEqual(groups[1].items.map(t => t.id), ["yesterday-late"]);
  assert.deepEqual(groups[13].items.map(t => t.id), ["thirteen-days-ago"]);
  assert.equal(total, 4);
});

test("C23 backupHint nudges only when tasks exist and the last backup is missing or old", () => {
  const list = [task("a")];
  assert.equal(C.backupHint([], null, T0), "Saved in this browser");
  assert.equal(C.backupHint([task("x", { deleted: true })], null, T0), "Saved in this browser");
  assert.equal(C.backupHint(list, null, T0), "Saved in this browser · no backup yet");
  assert.equal(C.backupHint(list, iso(T0 - 6 * C.DAY), T0), "Saved in this browser");
  assert.equal(C.backupHint(list, iso(T0 - 8 * C.DAY), T0), "Saved in this browser · last backup 8 days ago");
});

test("C32 clearHistory removes done and deleted tasks and keeps open tasks", () => {
  const list = [task("open"), task("done", { done: true, doneAt: iso(T0) }), task("gone", { deleted: true })];
  const out = C.clearHistory(list, T0 + 1000);
  assert.equal(ids(out.filter(t => t.id !== C.CLEARED_ID)), "open");
  assert.equal(C.historyCount(list), 2);
  assert.equal(C.historyCount(out), 0);
});

test("C33 a cleared task does not come back from the other side of a merge, but a newer one does", () => {
  const stale = [task("done", { done: true, doneAt: iso(T0), updatedAt: iso(T0) }), task("open", { updatedAt: iso(T0) })];
  const cleared = C.clearHistory(stale, T0 + 5000);
  assert.equal(ids(C.merge(cleared, stale)), ["history-cleared", "open"].join(","));
  assert.equal(ids(C.merge(stale, cleared)), ["history-cleared", "open"].join(","));
  const later = task("later", { done: true, doneAt: iso(T0 + 9000), updatedAt: iso(T0 + 9000) });
  assert.ok(C.merge(cleared, [later]).some(t => t.id === "later"));
});

test("C34 clearing twice moves the marker forward so tasks finished in between are cleared too", () => {
  const first = C.clearHistory([task("a")], T0);
  const withDone = [...first, task("b", { done: true, updatedAt: iso(T0 + 1000) })];
  const second = C.clearHistory(withDone, T0 + 2000);
  assert.equal(second.filter(t => t.id === C.CLEARED_ID).length, 1);
  assert.equal(ids(second), ["a", "history-cleared"].join(","));
});

test("C35 the clear marker is kept by merge, never counts as a task and never shows as a tag or in the archive", () => {
  const marker = C.clearHistory([], T0 - 400 * C.DAY);
  assert.ok(C.merge(marker, []).some(t => t.id === C.CLEARED_ID));
  assert.equal(C.historyCount(marker), 0);
  assert.deepEqual(C.tagChips(marker), { tags: [], hasNoTag: false });
  assert.deepEqual(C.archive(marker), []);
  assert.deepEqual(C.visibleIn(marker, "q4", null), []);
});

test("C48 a task finished on a device whose clock lags behind the clearing is cleared too (known limit)", () => {
  const cleared = C.clearHistory([], T0);
  const lagging = task("lag", { done: true, doneAt: iso(T0 - 60e3), updatedAt: iso(T0 - 60e3) });
  assert.ok(!C.merge(cleared, [lagging]).some(t => t.id === "lag"));
});

test("C24 getSplit defaults to 50/50 and clamps stored values to 20-80 %", () => {
  assert.equal(C.getSplit([]), 0.5);
  assert.equal(C.getSplit([task("a")]), 0.5);
  assert.equal(C.getSplit([task(C.LAYOUT_ID, { order: 0.3 })]), 0.3);
  assert.equal(C.getSplit([task(C.LAYOUT_ID, { order: 0.99 })]), 0.8);
  assert.equal(C.getSplit([task(C.LAYOUT_ID, { order: 0.01 })]), 0.2);
  assert.equal(C.getSplit([task(C.LAYOUT_ID, { order: 0 })]), 0.5);
  assert.equal(C.clampSplit(NaN), 0.5);
});

test("C25 withSplit stores the split as a hidden, deleted entry and updates it in place", () => {
  const first = C.withSplit([task("a")], 0.7, T0);
  const e = first.find(t => t.id === C.LAYOUT_ID);
  assert.deepEqual([first.length, e.deleted, e.done, e.order], [2, true, false, 0.7]);
  const second = C.withSplit(first, 0.2, T0 + 5000);
  assert.equal(second.length, 2);
  const e2 = second.find(t => t.id === C.LAYOUT_ID);
  assert.equal(e2.order, 0.2);
  assert.ok(C.ts(e2.updatedAt) > C.ts(e.updatedAt));
  assert.equal(C.withSplit([], 5, T0)[0].order, 0.8);
  assert.equal(C.withSplit([], 0.15, T0)[0].order, 0.2);
  assert.equal(C.withSplit(second, 0.2, T0 + 9000), second, "same split, no change");
});

test("C26 the layout entry never reaches the matrix, tag chips or archive and survives merge, normalize and clear history", () => {
  const tasks = C.withSplit([task("a", { tags: ["work"] })], 0.4, T0 - 400 * C.DAY);
  assert.deepEqual(C.tagChips(tasks), { tags: ["work"], hasNoTag: false });
  assert.deepEqual(C.visibleIn(tasks, "q4", null).map(t => t.id), ["a"]);
  assert.deepEqual(C.archive(tasks), []);
  assert.equal(C.historyCount(tasks), 0);
  assert.equal(C.getSplit(C.merge(tasks, [])), 0.4);
  assert.equal(C.getSplit(C.normalize({ tasks: JSON.parse(JSON.stringify(tasks)) })), 0.4);
  assert.equal(C.getSplit(C.clearHistory(tasks, T0)), 0.4);
  const newer = C.withSplit(tasks, 0.8, T0);
  assert.equal(C.getSplit(C.merge(tasks, newer)), 0.8);
  assert.equal(C.getSplit(C.merge(newer, tasks)), 0.8);
});

test("C27 a file without the layout entry loads with the default split", () => {
  assert.equal(C.getSplit(C.normalize({ tasks: [{ id: "a", title: "A" }] })), 0.5);
});

test("C36 cmpVersion compares major, minor and patch numerically", () => {
  assert.equal(C.cmpVersion("0.2.0", "0.1.1"), 1);
  assert.equal(C.cmpVersion("0.1.1", "0.2.0"), -1);
  assert.equal(C.cmpVersion("0.10.0", "0.9.5"), 1);
  assert.equal(C.cmpVersion("1.0.0", "0.99.99"), 1);
  assert.equal(C.cmpVersion("0.2.0", "0.2.0"), 0);
});

const NOTES = { "0.1.0": ["a"], "0.2.0": ["b"], "0.3.0": ["c"], "0.4.0": ["d"] };
const seen = v => C.withSeenVersion([task("t")], v, T0);

test("C37 whatsNew shows the notes once: for an existing user without a seen version, and for every version since the seen one", () => {
  const first = C.whatsNew([task("t")], "0.2.0", NOTES);
  assert.deepEqual([first.show, first.notes.map(n => n.version)], [true, ["0.2.0", "0.1.0"]]);
  const skipped = C.whatsNew(seen("0.1.0"), "0.3.0", NOTES);
  assert.deepEqual([skipped.show, skipped.notes.map(n => n.version)], [true, ["0.3.0", "0.2.0"]]);
  assert.deepEqual(skipped.notes[0].items, ["c"]);
});

test("C38 whatsNew stays silent when the seen version is the current or a newer one", () => {
  assert.deepEqual(C.whatsNew(seen("0.2.0"), "0.2.0", NOTES), { show: false, record: false });
  assert.deepEqual(C.whatsNew(seen("0.3.0"), "0.2.0", NOTES), { show: false, record: false });
});

test("C49 allNotes lists the notes of every version up to the current one, newest first", () => {
  assert.deepEqual(C.allNotes("0.3.0", NOTES).map(n => n.version), ["0.3.0", "0.2.0", "0.1.0"]);
  assert.deepEqual(C.allNotes("0.3.0", NOTES)[1].items, ["b"]);
  assert.ok(C.allNotes().length >= 1);
  assert.equal(C.allNotes()[0].version, C.APP_VERSION);
});

test("C39 whatsNew records the version silently for a new user and for a version without notes", () => {
  assert.deepEqual(C.whatsNew([], "0.2.0", NOTES), { show: false, record: true });
  assert.deepEqual(C.whatsNew(C.withSplit([], 0.4, T0), "0.2.0", NOTES), { show: false, record: true });
  assert.deepEqual(C.whatsNew([task("t")], "0.2.1", {}), { show: false, record: true });
  assert.deepEqual(C.whatsNew(seen("0.2.0"), "0.2.1", NOTES), { show: false, record: true });
});

test("C40 withSeenVersion stores the version in a hidden entry, updates it in place and changes nothing for the same version", () => {
  const first = C.withSeenVersion([task("t")], "0.2.0", T0);
  const e = first.find(t => t.id === C.SEEN_ID);
  assert.deepEqual([first.length, e.deleted, e.notes, C.getSeenVersion(first)], [2, true, "0.2.0", "0.2.0"]);
  assert.equal(C.withSeenVersion(first, "0.2.0", T0 + 5000), first);
  const next = C.withSeenVersion(first, "0.3.0", T0 + 5000);
  assert.deepEqual([next.length, C.getSeenVersion(next)], [2, "0.3.0"]);
  assert.ok(C.ts(next.find(t => t.id === C.SEEN_ID).updatedAt) > C.ts(e.updatedAt));
  assert.equal(C.getSeenVersion([]), null);
  const silent = C.withSeenVersion([], "0.2.0", T0, { silent: true });
  assert.equal(C.getSeenVersion(C.merge(silent, C.withSeenVersion([], "0.1.0", T0 - 1))), "0.1.0", "a silent record never wins");
});

test("C41 the seen-version entry is hidden, survives merge, clearing and normalize, and the newer one wins across devices", () => {
  const old = C.withSeenVersion([task("t")], "0.1.0", T0 - 90 * C.DAY);
  assert.equal(C.getSeenVersion(C.merge(old, [])), "0.1.0");
  assert.equal(C.getSeenVersion(C.clearHistory(old, T0)), "0.1.0");
  assert.equal(C.getSeenVersion(C.normalize({ tasks: JSON.parse(JSON.stringify(old)) })), "0.1.0");
  assert.equal(C.historyCount(old), 0);
  assert.deepEqual(C.tagChips(old.filter(t => t.id !== "t")), { tags: [], hasNoTag: false });
  assert.deepEqual(C.archive(old), []);
  const newer = C.withSeenVersion(old, "0.2.0", T0);
  assert.equal(C.getSeenVersion(C.merge(old, newer)), "0.2.0");
  assert.equal(C.getSeenVersion(C.merge(newer, old)), "0.2.0");
});
