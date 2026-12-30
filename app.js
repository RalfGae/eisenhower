"use strict";
// UI, browser caches and file access. Pure logic lives in core.js.

const BUILD = "__BUILD__"; // replaced with the commit id by the deploy job (SR-REL-03)
const KEYS = { cache: "eisenhower-cache", backup: "eisenhower-last-backup", idb: "eisenhower", handle: "handle" };
const SAVE_DELAY_MS = 800;
const UNDO_MS = 4000;
const LONG_PRESS_MS = 280, SLOP = 8;
const SPLIT_PRESS_MS = 500, SPLIT_KEY_STEP = 0.02, DOUBLE_TAP_MS = 350;
const FS_OPEN = "showOpenFilePicker" in window;
const FS_SAVE = "showSaveFilePicker" in window;

const $ = s => document.querySelector(s);
const uid = () => crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2);
const now = () => new Date().toISOString();
const hhmm = () => new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

const state = { tasks: [], filter: null };
let fileHandle = null, mode = "local", dirty = false, saveTimer = null, saving = Promise.resolve();

/* ---------- Browser storage: IndexedDB for the file handle, localStorage as cache ---------- */
function idb(){
  return new Promise((res, rej) => {
    const r = indexedDB.open(KEYS.idb, 1);
    r.onupgradeneeded = () => r.result.createObjectStore("kv");
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function kv(op, k, v){
  const db = await idb();
  return new Promise((res, rej) => {
    const st = db.transaction("kv", op === "get" ? "readonly" : "readwrite").objectStore("kv");
    const r = op === "get" ? st.get(k) : st.put(v, k);
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
function cacheLocal(){ try{ localStorage.setItem(KEYS.cache, JSON.stringify({ tasks: state.tasks, dirty })); }catch(e){} }
function loadCache(){
  try{
    const c = JSON.parse(localStorage.getItem(KEYS.cache) || "null");
    if(c){ state.tasks = normalize(c); dirty = !!c.dirty; }
  }catch(e){}
}

const lastBackup = () => { try{ return localStorage.getItem(KEYS.backup); }catch(e){ return null; } };
const localStatus = () => backupHint(state.tasks, lastBackup());

/* ---------- Status line ---------- */
function setStatus(msg, err = false){ const s = $("#status"); s.textContent = msg; s.classList.toggle("err", err); }
const fileLabel = () => fileHandle ? fileHandle.name : "no file";

/* ---------- File sync: read, merge, write only on difference ---------- */
async function readFileTasks(){
  const txt = await (await fileHandle.getFile()).text();
  return normalize(parseDoc(txt));
}
function schedule(){
  dirty = true; cacheLocal();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, SAVE_DELAY_MS);
  if(mode === "file") setStatus(fileLabel() + " · unsaved");
}
function flush(){
  clearTimeout(saveTimer);
  saving = saving.then(doFlush).catch(e => setStatus(e.message, true));
  return saving;
}
async function doFlush(){
  if(mode !== "file"){ cacheLocal(); setStatus(localStatus()); return; }
  setStatus(fileLabel() + " · saving …");
  let remote;
  try{ remote = await readFileTasks(); }
  catch(e){ if(/not overwritten/.test(e.message)) throw e; throw new Error(fileLabel() + " · file could not be read – will retry"); }
  const merged = merge(state.tasks, remote);
  state.tasks = merged;
  if(!sameTasks(merged, remote)){
    try{
      const w = await fileHandle.createWritable();
      await w.write(docText(merged));
      await w.close();
    }catch(e){ cacheLocal(); throw new Error(fileLabel() + " · saving failed – will retry"); }
    dirty = false; cacheLocal(); render();
    setStatus(fileLabel() + " · saved " + hhmm());
  } else {
    dirty = false; cacheLocal(); render();
    setStatus(fileLabel() + " · up to date " + hhmm());
  }
}
async function pull(){
  if(mode !== "file") return;
  try{
    state.tasks = merge(state.tasks, await readFileTasks());
    cacheLocal(); render();
    if(dirty) await flush(); else setStatus(fileLabel() + " · up to date " + hhmm());
  }catch(e){ setStatus(/not overwritten/.test(e.message) ? e.message : fileLabel() + " · file could not be read – will retry", true); }
}
async function connectHandle(h){
  fileHandle = h;
  try{ await kv("put", KEYS.handle, h); }catch(e){ /* handle not storable: works until reload */ }
  const p = await h.requestPermission({ mode: "readwrite" });
  if(p !== "granted"){ setStatus("Write access denied", true); return; }
  mode = "file"; $("#connect").hidden = true;
  dirty = true; await flush();
}
const jsonTypes = [{ description: "JSON", accept: { "application/json": [".json"] } }];
// Only one file picker at a time: a second click while the dialog is open is ignored (L-011).
let pickerOpen = false;
async function withPicker(open){
  if(pickerOpen){ setStatus("The file dialog is already open – finish or cancel it first"); return; }
  pickerOpen = true;
  try{ await connectHandle(await open()); }
  catch(e){ if(e.name !== "AbortError") setStatus("Could not open the file: " + e.message, true); }
  finally{ pickerOpen = false; }
}
const openFile = () => withPicker(async () => (await showOpenFilePicker({ types: jsonTypes }))[0]);
const newFile = () => withPicker(() => showSaveFilePicker({ suggestedName: "todos.json", types: jsonTypes }));

/* ---------- Changes ---------- */
const find = id => state.tasks.find(t => t.id === id);
function update(id, patch){
  const t = find(id); if(!t) return;
  Object.assign(t, patch, { updatedAt: nextStamp(t.updatedAt) });
  schedule(); render();
}
function complete(id){
  const t = find(id); if(!t) return;
  const prev = { done: t.done, doneAt: t.doneAt };
  update(id, { done: true, doneAt: now() });
  toast("Done", () => update(id, prev));
}
function removeTask(id){
  if(!find(id)) return;
  update(id, { deleted: true });
  toast("Deleted", () => update(id, { deleted: false }));
}

/* ---------- Rendering ---------- */
// The slider announces the limits the code enforces; they are not repeated in the markup.
$("#split").setAttribute("aria-valuemin", Math.round(SPLIT_MIN * 100));
$("#split").setAttribute("aria-valuemax", Math.round(SPLIT_MAX * 100));
function applySplit(r = getSplit(state.tasks)){
  $("#matrix").style.gridTemplateRows = `18px ${r}fr ${1 - r}fr`;
  $("#split").setAttribute("aria-valuenow", Math.round(r * 100));
}
function render(){
  state.filter = validFilter(state.filter, state.tasks);
  if(!split) applySplit();
  for(const q of Object.keys(Q)){
    const items = visibleIn(state.tasks, q, state.filter);
    const sec = document.querySelector(`.quad[data-drop="${q}"]`);
    sec.innerHTML = `
      <div class="qhead"><h2>${Q[q].name}</h2><span class="qcount">${items.length || ""}</span>
        <button class="qadd" data-add="${q}" aria-label="Add task to ${Q[q].name}">+</button></div>
      <div class="list">${items.length ? items.map(card).join("") : `<div class="empty">Empty</div>`}</div>`;
  }
  $("#archiveCount").textContent = archive(state.tasks).length;
  const { tags, hasNoTag } = tagChips(state.tasks);
  $("#tags").innerHTML = tags.length ? [`<button class="chip" data-tag="" aria-pressed="${!state.filter}">All</button>`,
    ...tags.map(g => `<button class="chip" data-tag="${esc(g)}" aria-pressed="${state.filter === g}">#${esc(g)}</button>`),
    ...(hasNoTag ? [`<button class="chip" data-notag="1" aria-pressed="${state.filter === NO_TAG}">no tag</button>`] : [])].join("") : "";
  if($("#archiveDlg").open) renderArchive();
}
function card(t){
  const meta = [...(t.notes.trim() ? ["Note"] : []), ...t.tags.map(g => "#" + g)];
  return `<div class="card" data-id="${esc(t.id)}">
    <button class="check" data-check="${esc(t.id)}" aria-label="Mark as done"></button>
    <div class="body"><div class="t">${esc(t.title)}</div>
    ${meta.length ? `<div class="m">${meta.map(x => `<span>${esc(x)}</span>`).join("")}</div>` : ""}</div></div>`;
}
const dayLabel = g => g.offset === 0 ? "Today" : g.offset === 1 ? "Yesterday"
  : g.date.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" });
function renderArchive(){
  const { groups, total } = reviewGroups(state.tasks);
  $("#review").innerHTML = total
    ? `<p class="note">${total} done in the last ${REVIEW_DAYS} days</p>` + groups.filter(g => g.items.length).map(g => `
      <div class="rgroup" data-offset="${g.offset}"><h4>${dayLabel(g)} · ${g.items.length}</h4>
        ${g.items.map(t => `<div class="aitem"><div class="body"><div class="t">${esc(t.title)}</div><small>${Q[qOf(t)].name}</small></div></div>`).join("")}</div>`).join("")
    : `<p class="note">Nothing finished in the last ${REVIEW_DAYS} days.</p>`;
  const done = archive(state.tasks);
  $("#alist").innerHTML = done.length ? done.map(t => `
    <div class="aitem" data-id="${esc(t.id)}"><div class="body"><div class="t">${esc(t.title)}</div>
      <small>${t.doneAt ? new Date(t.doneAt).toLocaleDateString() : ""} · ${Q[qOf(t)].name}${t.tags.length ? " · " + t.tags.map(g => "#" + esc(g)).join(" ") : ""}</small></div>
      <button data-restore="${esc(t.id)}">Restore</button>
      <button data-purge="${esc(t.id)}">Delete</button></div>`).join("")
    : `<p class="note">Nothing done yet. Tick a task or drop it on ✓.</p>`;
}
function showTab(review){
  $("#tabReview").setAttribute("aria-selected", review); $("#tabAll").setAttribute("aria-selected", !review);
  $("#review").hidden = !review; $("#alist").hidden = review;
}
$("#tabReview").onclick = () => showTab(true);
$("#tabAll").onclick = () => showTab(false);

/* ---------- Editor ---------- */
let editing = null, pickQ = "q2";
function renderPick(){
  $("#fQuad").innerHTML = Object.entries(Q).map(([k, v]) =>
    `<button type="button" data-q="${k}" aria-pressed="${k === pickQ}">${v.name}<small>${v.hint}</small></button>`).join("");
}
function openEditor(id, q){
  editing = id ? find(id) : null;
  pickQ = editing ? qOf(editing) : q;
  $("#editTitle").textContent = editing ? "Edit task" : "New task";
  $("#fTitle").value = editing ? editing.title : "";
  $("#fNotes").value = editing ? editing.notes : "";
  $("#fTags").value = editing ? editing.tags.join(", ") : (typeof state.filter === "string" ? state.filter : "");
  $("#fDelete").hidden = $("#fDone").hidden = !editing;
  renderPick(); $("#editDlg").showModal();
  if(!editing) $("#fTitle").focus();
}
$("#fQuad").addEventListener("click", e => { const b = e.target.closest("[data-q]"); if(b){ pickQ = b.dataset.q; renderPick(); } });
$("#editForm").addEventListener("submit", e => {
  e.preventDefault();
  const title = $("#fTitle").value.trim();
  if(!title){ $("#fTitle").focus(); return; }
  const data = { title, notes: $("#fNotes").value, tags: normTags($("#fTags").value.split(",")),
    urgent: Q[pickQ].urgent, important: Q[pickQ].important };
  if(editing){
    if(qOf(editing) !== pickQ) data.order = bottomOrder(state.tasks, pickQ);
    update(editing.id, data);
  } else {
    const t = now();
    state.tasks.push({ id: uid(), ...data, done: false, doneAt: null, deleted: false, order: bottomOrder(state.tasks, pickQ), createdAt: t, updatedAt: t });
    schedule(); render();
  }
  $("#editDlg").close();
});
$("#fCancel").onclick = () => $("#editDlg").close();
$("#fDone").onclick = () => { const id = editing.id; $("#editDlg").close(); complete(id); };
$("#fDelete").onclick = () => { const id = editing.id; $("#editDlg").close(); removeTask(id); };

/* ---------- Clicks ---------- */
$("#matrix").addEventListener("click", e => {
  const add = e.target.closest("[data-add]"); if(add) return openEditor(null, add.dataset.add);
  const chk = e.target.closest("[data-check]"); if(chk) return complete(chk.dataset.check);
});
$("#tags").addEventListener("click", e => {
  if(e.target.closest("[data-notag]")){ state.filter = NO_TAG; render(); return; }
  const c = e.target.closest("[data-tag]"); if(!c) return;
  state.filter = c.dataset.tag || null; render();
});
$("#archiveBtn").onclick = () => { renderArchive(); showTab(true); $("#archiveDlg").showModal(); };
$("#archiveClose").onclick = () => $("#archiveDlg").close();
$("#alist").addEventListener("click", e => {
  const r = e.target.closest("[data-restore]");
  if(r){ const t = find(r.dataset.restore); return update(t.id, { done: false, doneAt: null, order: bottomOrder(state.tasks, qOf(t)) }); }
  const p = e.target.closest("[data-purge]"); if(p) return removeTask(p.dataset.purge);
});
for(const d of document.querySelectorAll("dialog"))
  d.addEventListener("click", e => { if(e.target === d) d.close(); });

/* ---------- Menu ---------- */
$("#menuBtn").onclick = () => {
  $("#menuInfo").textContent = !FS_OPEN
    ? "This browser cannot write to files. Tasks are kept in this browser; use Download copy and Read JSON."
    : mode === "file" ? `Connected to ${fileLabel()}. Changes are saved automatically.`
    : "No file connected. Open your todos.json, e.g. in a synced folder.";
  $("#fileRow").hidden = !FS_OPEN;
  $("#newFileBtn").hidden = !FS_SAVE;
  $("#reloadBtn").hidden = mode !== "file";
  $("#replaceBtn").hidden = mode === "file";
  $("#clearBtn").disabled = historyCount(state.tasks) === 0;
  $("#versionInfo").textContent = versionText();
  $("#menuDlg").showModal();
};
$("#menuClose").onclick = () => $("#menuDlg").close();
$("#openFileBtn").onclick = () => { $("#menuDlg").close(); openFile(); };
$("#newFileBtn").onclick = () => { $("#menuDlg").close(); newFile(); };
$("#reloadBtn").onclick = () => { $("#menuDlg").close(); pull(); };
$("#exportBtn").onclick = () => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([docText(state.tasks)], { type: "application/json" }));
  a.download = "todos.json"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  try{ localStorage.setItem(KEYS.backup, now()); }catch(e){}
  if(mode !== "file") setStatus(localStatus());
};

/* ---------- Confirmation, clear history, replace ---------- */
function ask(text){
  return new Promise(resolve => {
    $("#confirmText").textContent = text;
    const done = answer => { $("#confirmDlg").close(); $("#menuDlg").close(); resolve(answer); };
    $("#confirmYes").onclick = () => done(true);
    $("#confirmNo").onclick = () => done(false);
    $("#confirmDlg").onclose = () => resolve(false);
    $("#confirmDlg").showModal();
  });
}
$("#clearBtn").onclick = async () => {
  const n = historyCount(state.tasks);
  if(!await ask(`Clear the history? ${n} done and deleted tasks are removed for good; open tasks stay. This cannot be undone.`)) return;
  state.tasks = clearHistory(state.tasks); schedule(); render();
  toast("History cleared");
};
$("#replaceBtn").onclick = () => $("#replaceInput").click();
$("#replaceInput").onchange = async e => {
  const f = e.target.files[0]; e.target.value = ""; if(!f) return;
  let incoming;
  try{ incoming = normalize(parseDoc(await f.text())); }
  catch(err){ $("#menuDlg").close(); setStatus("Read failed: " + err.message.replace(/^Stored file/, "file"), true); return; }
  if(!await ask(`Replace all tasks in this browser with the ${incoming.filter(t => !t.deleted).length} tasks from ${f.name}?`)) return;
  const prev = state.tasks;
  state.tasks = incoming; schedule(); render();
  toast("List replaced", () => { state.tasks = prev; schedule(); render(); });
};
$("#importBtn").onclick = () => $("#importInput").click();
$("#importInput").onchange = async e => {
  const f = e.target.files[0]; if(!f) return;
  try{
    const n = normalize(parseDoc(await f.text()));
    state.tasks = merge(state.tasks, n); schedule(); render();
    toast(`${n.length} tasks read`);
  }catch(err){ setStatus("Read failed: " + err.message.replace(/^Stored file/, "file"), true); }
  e.target.value = ""; $("#menuDlg").close();
};

/* ---------- Help and "What's new" ---------- */
const versionText = () => `Version ${APP_VERSION} · ${BUILD.startsWith("__") ? "local" : BUILD}`;
$("#helpBtn").onclick = () => { $("#helpVersion").textContent = versionText(); $("#helpDlg").showModal(); };
// Shown once a sync has finished (or at start without a file), so an acknowledgement from another device is
// known first, and never on top of another dialog.
let syncReady = false, newsChecked = false;
function ready(){ syncReady = true; maybeShowWhatsNew(); }
function maybeShowWhatsNew(){
  if(!syncReady || newsChecked || document.querySelector("dialog[open]")) return;
  newsChecked = true;
  const r = whatsNew(state.tasks);
  if(r.record){ state.tasks = withSeenVersion(state.tasks, APP_VERSION, Date.now(), { silent: true }); schedule(); }
  if(r.show) showNews(r.notes);
}
function showNews(notes){
  $("#newsList").innerHTML = notes.map(n => `<h4>${esc(n.version)}</h4><ul>${n.items.map(i => `<li>${esc(i)}</li>`).join("")}</ul>`).join("");
  $("#newsDlg").showModal();
}
// From the help: the notes of every version, newest first.
$("#helpNews").onclick = () => { $("#helpDlg").close(); showNews(allNotes()); };
// Every way of closing (OK, Esc, click outside) counts as seen.
$("#newsDlg").addEventListener("close", () => { state.tasks = withSeenVersion(state.tasks, APP_VERSION); schedule(); });
for(const d of document.querySelectorAll("dialog")) d.addEventListener("close", () => setTimeout(maybeShowWhatsNew));

/* ---------- Toast ---------- */
let toastTimer;
function toast(msg, undo){
  $("#toastText").textContent = msg;
  const b = $("#toastBtn"); b.hidden = !undo;
  b.onclick = () => { if(undo) undo(); $("#toast").classList.remove("show"); };
  $("#toast").classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => $("#toast").classList.remove("show"), UNDO_MS);
}

/* ---------- Drag & drop (long press on touch, drag with the mouse) ---------- */
let drag = null;
$("#matrix").addEventListener("pointerdown", e => {
  const c = e.target.closest(".card");
  if(!c || e.target.closest("[data-check]") || e.button > 0) return;
  drag = { id: c.dataset.id, el: c, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, active: false, mouse: e.pointerType === "mouse", hot: null };
  if(!drag.mouse) drag.timer = setTimeout(startDrag, LONG_PRESS_MS);
});
document.addEventListener("pointermove", e => {
  if(!drag) return;
  drag.x = e.clientX; drag.y = e.clientY;
  const dist = Math.hypot(drag.x - drag.x0, drag.y - drag.y0);
  if(!drag.active){
    if(drag.mouse && dist > 6) startDrag();
    else if(!drag.mouse && dist > SLOP){ clearTimeout(drag.timer); drag = null; }
    return;
  }
  drag.ghost.style.left = (drag.x - drag.ox) + "px";
  drag.ghost.style.top = (drag.y - drag.oy) + "px";
  const hit = document.elementFromPoint(drag.x, drag.y)?.closest("[data-drop]") || null;
  if(hit !== drag.hot){ drag.hot?.classList.remove("drop-hot"); hit?.classList.add("drop-hot"); drag.hot = hit; }
  showSlot();
});
// Slot under the pointer inside the hovered quadrant: the card the dragged one would be placed before (null = end).
function showSlot(){
  drag.line?.remove(); drag.line = null; drag.before = undefined;
  const list = drag.hot?.querySelector(".list"); if(!list) return;
  const cards = [...list.querySelectorAll(".card")].filter(c => c.dataset.id !== drag.id);
  const next = cards.find(c => { const r = c.getBoundingClientRect(); return drag.y < r.top + r.height / 2; });
  drag.before = next ? next.dataset.id : null;
  drag.lastVisible = cards.length ? cards[cards.length - 1].dataset.id : null;
  drag.line = document.createElement("div"); drag.line.className = "slot";
  list.insertBefore(drag.line, next || null);
}
// Scrolls a long list while the card is held near its top or bottom edge.
function autoScroll(){
  if(!drag?.active) return;
  const list = drag.hot?.querySelector(".list");
  if(list){
    const r = list.getBoundingClientRect(), edge = 32;
    const dy = drag.y < r.top + edge ? -8 : drag.y > r.bottom - edge ? 8 : 0;
    if(dy && list.scrollHeight > list.clientHeight){ list.scrollTop += dy; showSlot(); }
  }
  drag.raf = requestAnimationFrame(autoScroll);
}
function dropAt(id, target, before, lastVisible){
  const t = find(id); if(!t) return;
  const full = visibleIn(state.tasks, target, null);
  const others = full.filter(x => x.id !== id);
  let index = others.length;
  if(before) index = others.findIndex(x => x.id === before);
  else if(lastVisible) index = others.findIndex(x => x.id === lastVisible) + 1;
  if(qOf(t) === target && full.findIndex(x => x.id === id) === index) return; // own slot: nothing changes
  const patch = qOf(t) === target ? {} : { [id]: { urgent: Q[target].urgent, important: Q[target].important } };
  state.tasks = applyOrders(state.tasks, placeAt(others, index, id), patch);
  schedule(); render();
}
document.addEventListener("pointerup", () => {
  if(!drag) return;
  clearTimeout(drag.timer);
  const d = drag; endDrag();
  if(d.active){
    const target = d.hot?.dataset.drop;
    if(target === "done") complete(d.id);
    else if(target && Q[target]) dropAt(d.id, target, d.before, d.lastVisible);
  } else if(Math.hypot(d.x - d.x0, d.y - d.y0) < SLOP) openEditor(d.id);
});
document.addEventListener("pointercancel", () => { if(drag){ clearTimeout(drag.timer); endDrag(); } });
document.addEventListener("touchmove", e => { if(drag?.active) e.preventDefault(); }, { passive: false });
document.addEventListener("contextmenu", e => { if(e.target.closest(".card")) e.preventDefault(); });
function startDrag(){
  if(!drag) return;
  const r = drag.el.getBoundingClientRect();
  drag.ox = drag.x - r.left; drag.oy = drag.y - r.top;
  const g = drag.el.cloneNode(true);
  g.classList.add("ghost"); g.style.width = r.width + "px";
  g.style.left = r.left + "px"; g.style.top = r.top + "px";
  g.style.setProperty("--qc", getComputedStyle(drag.el).getPropertyValue("--qc"));
  document.body.appendChild(g);
  drag.ghost = g; drag.active = true;
  drag.el.classList.add("dragging"); document.body.classList.add("is-dragging");
  navigator.vibrate?.(15);
  drag.raf = requestAnimationFrame(autoScroll);
}
function endDrag(){
  if(drag?.ghost) drag.ghost.remove();
  if(drag?.raf) cancelAnimationFrame(drag.raf);
  drag?.line?.remove();
  drag?.el.classList.remove("dragging"); drag?.hot?.classList.remove("drop-hot");
  document.body.classList.remove("is-dragging"); drag = null;
}

/* ---------- Split dot: drag to resize the rows (mouse at once, touch after a long press) ---------- */
let split = null, lastTap = 0;
function setSplit(r){ state.tasks = withSplit(state.tasks, r); schedule(); applySplit(); }
function splitRatio(y){
  const top = document.querySelector('.quad[data-drop="q1"]').getBoundingClientRect().top;
  const bottom = document.querySelector('.quad[data-drop="q3"]').getBoundingClientRect().bottom;
  return clampSplit((y - top) / (bottom - top));
}
$("#split").addEventListener("pointerdown", e => {
  e.preventDefault(); e.stopPropagation();
  split = { mouse: e.pointerType === "mouse", active: false, x0: e.clientX, y0: e.clientY, r: getSplit(state.tasks) };
  const start = () => { if(!split) return; split.active = true; $("#split").classList.add("active"); navigator.vibrate?.(15); };
  if(split.mouse) start(); else split.timer = setTimeout(start, SPLIT_PRESS_MS);
});
document.addEventListener("pointermove", e => {
  if(!split) return;
  if(!split.active){
    if(Math.hypot(e.clientX - split.x0, e.clientY - split.y0) > SLOP){ clearTimeout(split.timer); split = null; }
    return;
  }
  split.r = splitRatio(e.clientY); applySplit(split.r);
});
document.addEventListener("pointerup", e => {
  if(!split) return;
  clearTimeout(split.timer);
  const s = split; split = null; $("#split").classList.remove("active");
  if(s.active && s.r !== getSplit(state.tasks)){ setSplit(s.r); return; }
  if(!s.mouse && !s.active){ // double tap resets
    if(e.timeStamp - lastTap < DOUBLE_TAP_MS){ lastTap = 0; setSplit(SPLIT_DEFAULT); } else lastTap = e.timeStamp;
  }
  applySplit();
});
$("#split").addEventListener("dblclick", () => setSplit(SPLIT_DEFAULT));
$("#split").addEventListener("keydown", e => {
  const d = e.key === "ArrowUp" ? -SPLIT_KEY_STEP : e.key === "ArrowDown" ? SPLIT_KEY_STEP : 0;
  if(!d) return;
  e.preventDefault();
  setSplit(Math.round((getSplit(state.tasks) + d) * 100) / 100);
});

/* ---------- Start ---------- */
document.addEventListener("visibilitychange", () => {
  if(document.visibilityState === "visible") pull();
  else if(dirty) flush();
});
(async function init(){
  loadCache(); render();
  if(!FS_OPEN){ setStatus(localStatus()); ready(); return; }
  let h = null; try{ h = await kv("get", KEYS.handle); }catch(e){}
  if(!h){ setStatus(localStatus()); ready(); return; }
  fileHandle = h;
  const p = await h.queryPermission({ mode: "readwrite" });
  if(p === "granted"){ mode = "file"; await pull(); ready(); return; }
  setStatus(fileLabel() + " · access needed");
  $("#connectText").textContent = `Allow access to ${h.name}`;
  $("#connect").hidden = false;
  $("#connectBtn").onclick = async () => {
    if(await h.requestPermission({ mode: "readwrite" }) === "granted"){
      mode = "file"; $("#connect").hidden = true; await pull(); ready();
    }
  };
})();
if("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
