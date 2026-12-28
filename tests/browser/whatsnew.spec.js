"use strict";
// Browser tests (B) for help, version and the "What's new" popup.
const path = require("node:path");
const { test, expect } = require("@playwright/test");
const { T0, doc, task, open } = require("./helpers");
const { APP_VERSION, RELEASE_NOTES } = require("../../core.js");

const seenEntry = (version, updatedAt = T0) => ({ id: "version-seen", title: "version seen", notes: version, tags: [],
  urgent: false, important: false, done: false, doneAt: null, deleted: true, order: 0, createdAt: T0, updatedAt });
// An existing user: tasks in the browser and an older version seen. Seeded only once, so reloads keep app changes.
async function existingUser(page, seen = "0.1.0"){
  await page.addInitScript(cache => { if(!localStorage.getItem("eisenhower-cache")) localStorage.setItem("eisenhower-cache", cache); },
    JSON.stringify({ tasks: [task("a", { title: "Old task" }), ...(seen ? [seenEntry(seen)] : [])], dirty: false }));
}
const seenNow = page => page.evaluate(() => JSON.parse(localStorage.getItem("eisenhower-cache")).tasks.find(t => t.id === "version-seen")?.notes);

test("B42 after an update the popup shows the new notes once; OK closes it and it does not return", async ({ page }) => {
  await existingUser(page);
  await open(page);
  await expect(page.locator("#newsDlg")).toBeVisible();
  await expect(page.locator("#newsList h4").first()).toHaveText(APP_VERSION);
  await expect(page.locator("#newsList li")).toHaveCount(RELEASE_NOTES[APP_VERSION].length);
  await page.click("#newsOk");
  await expect(page.locator("#newsDlg")).not.toBeVisible();
  await expect.poll(() => seenNow(page)).toBe(APP_VERSION);
  await page.reload();
  await expect(page.locator("#status")).not.toHaveText("Loading …");
  await page.waitForTimeout(300);
  await expect(page.locator("#newsDlg")).not.toBeVisible();
});

test("B43 Esc and a click outside also close the popup and count as seen", async ({ page }) => {
  await existingUser(page);
  await open(page);
  await expect(page.locator("#newsDlg")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#newsDlg")).not.toBeVisible();
  await expect.poll(() => seenNow(page)).toBe(APP_VERSION);

  const other = await (await page.context().browser().newContext()).newPage();
  await existingUser(other);
  await other.goto(page.url());
  await expect(other.locator("#newsDlg")).toBeVisible();
  await other.mouse.click(5, 5);
  await expect(other.locator("#newsDlg")).not.toBeVisible();
  await expect.poll(() => seenNow(other)).toBe(APP_VERSION);
  await other.context().close();
});

test("B44 a new user with an empty list sees no popup; the version is recorded silently", async ({ page }) => {
  await open(page);
  await page.waitForTimeout(300);
  await expect(page.locator("#newsDlg")).not.toBeVisible();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("eisenhower-cache") || "{}").tasks?.find(t => t.id === "version-seen")?.notes)).toBe(APP_VERSION);
});

test("B45 the popup waits for the first sync, so an acknowledgement from another device is known first", async ({ page }) => {
  await page.addInitScript({ path: path.join(__dirname, "opfs-fs.js") });
  await open(page);
  // The connected file already carries the current version as seen, written by another device.
  await page.evaluate(async d => {
    const f = await (await navigator.storage.getDirectory()).getFileHandle("todos.json", { create: true });
    const w = await f.createWritable(); await w.write(d); await w.close();
  }, doc([task("a", { title: "Shared" }), seenEntry(APP_VERSION, "2026-12-01T00:00:00.000Z")], { seen: false }));
  await page.click("#menuBtn");
  await page.click("#openFileBtn");
  await expect(page.locator("#status")).toContainText("todos.json · ");
  // This browser still remembers an older version as seen.
  await page.evaluate(v => {
    const c = JSON.parse(localStorage.getItem("eisenhower-cache"));
    c.tasks = c.tasks.map(t => t.id === "version-seen" ? { ...t, notes: v, updatedAt: "2026-01-01T00:00:00.000Z" } : t);
    if(!c.tasks.some(t => t.id === "version-seen")) c.tasks.push({ id: "version-seen", title: "version seen", notes: v, tags: [], deleted: true, order: 0, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z" });
    localStorage.setItem("eisenhower-cache", JSON.stringify(c));
  }, "0.1.0");
  await page.reload();
  await expect(page.locator("#status")).toContainText(/todos\.json · (saved|up to date)/);
  await page.waitForTimeout(300);
  await expect(page.locator("#newsDlg")).not.toBeVisible();
});

test("B46 the help opens with a quick start of 4 steps and 2 hints, together with version and build", async ({ page }) => {
  await open(page);
  await page.click("#helpBtn");
  await expect(page.locator("#helpDlg")).toBeVisible();
  await expect(page.locator("#helpDlg h3")).toHaveText("Quick start");
  await expect(page.locator("#helpDlg ol.help li")).toHaveCount(4);
  await expect(page.locator("#helpDlg ul.help li")).toHaveCount(2);
  await expect(page.locator("#helpVersion")).toHaveText(`Version ${APP_VERSION} · local`);
  await page.click("#helpClose");
  await expect(page.locator("#helpDlg")).not.toBeVisible();
});

test("B47 What's new in the help shows the notes of every version and records nothing new", async ({ page }) => {
  await open(page);
  await page.waitForTimeout(300);
  await expect(page.locator("#newsDlg")).not.toBeVisible();
  await page.click("#helpBtn");
  await page.click("#helpNews");
  await expect(page.locator("#helpDlg")).not.toBeVisible();
  await expect(page.locator("#newsDlg")).toBeVisible();
  const versions = Object.keys(RELEASE_NOTES).sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
  await expect(page.locator("#newsList h4")).toHaveText(versions);
  await expect(page.locator("#newsList li")).toHaveCount(Object.values(RELEASE_NOTES).flat().length);
  await page.click("#newsOk");
  await expect(page.locator("#newsDlg")).not.toBeVisible();
  await expect.poll(() => seenNow(page)).toBe(APP_VERSION);
});
