"use strict";
const path = require("node:path");
const { expect } = require("@playwright/test");

const T0 = "2026-06-17T12:00:00.000Z";
const { APP_VERSION } = require("../../core.js");
const HIDDEN = ["layout", "history-cleared", "version-seen"];
// Test documents carry the current version as seen, so the "What's new" popup does not interrupt (see B42 … B45).
const seenEntry = { id: "version-seen", title: "version seen", notes: APP_VERSION, tags: [], urgent: false, important: false,
  done: false, doneAt: null, deleted: true, order: 0, createdAt: T0, updatedAt: T0 };
const doc = (tasks, { seen = true } = {}) => JSON.stringify({ schema: "eisenhower-todos", version: 1, updatedAt: T0,
  tasks: seen ? [...tasks, seenEntry] : tasks }, null, 2);
const task = (id, extra = {}) => ({ id, title: id, notes: "", tags: [], urgent: false, important: false, done: false,
  doneAt: null, deleted: false, order: 0, createdAt: T0, updatedAt: T0, ...extra });

async function open(page, { fakeFs = false, noFs = false } = {}){
  if(fakeFs) await page.addInitScript({ path: path.join(__dirname, "fake-fs.js") });
  if(noFs) await page.addInitScript(() => { for(const k of ["showOpenFilePicker", "showSaveFilePicker"]){ delete window[k]; delete Window.prototype[k]; } });
  await page.goto("/");
  await expect(page.locator("#status")).not.toHaveText("Loading …");
}
const quad = (page, q) => page.locator(`.quad[data-drop="${q}"]`);
const cardIn = (page, q, title) => quad(page, q).locator(".card", { hasText: title });

async function addTask(page, q, { title, notes = "", tags = "" }){
  await quad(page, q).locator("[data-add]").click();
  await page.fill("#fTitle", title);
  if(notes) await page.fill("#fNotes", notes);
  if(tags) await page.fill("#fTags", tags);
  await page.click("#fSave");
}
async function connectFile(page, text){
  await page.evaluate(t => { window.__file.text = t; }, text);
  await page.click("#menuBtn");
  await page.click("#openFileBtn");
  await expect(page.locator("#status")).toContainText(/todos\.json · (saved|up to date)/);
}
const fileTasks = async (page, { hidden = false } = {}) => JSON.parse(await page.evaluate(() => window.__file.text)).tasks
  .filter(t => hidden || !HIDDEN.includes(t.id));

async function dragTo(page, source, target){
  const a = await source.boundingBox(), b = await target.boundingBox();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 10, a.y + a.height / 2 + 10, { steps: 3 });
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 });
  await page.mouse.up();
}
module.exports = { T0, HIDDEN, doc, task, open, quad, cardIn, addTask, connectFile, fileTasks, dragTo };
