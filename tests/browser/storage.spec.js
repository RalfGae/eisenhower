"use strict";
// Browser tests (B) for browser-only use, export/import and the connected file.
const { test, expect } = require("@playwright/test");
const { HIDDEN, doc, task, open, quad, cardIn, addTask, connectFile, fileTasks } = require("./helpers");

test("B09 without a file the tasks stay in the browser across a reload", async ({ page }) => {
  await open(page);
  await expect(page.locator("#status")).toContainText("Saved in this browser");
  await addTask(page, "q2", { title: "Survives reload" });
  await page.reload();
  await expect(cardIn(page, "q2", "Survives reload")).toBeVisible();
});

test("B10 download copy exports the list as a task document", async ({ page }) => {
  await open(page);
  await addTask(page, "q1", { title: "Exported" });
  await page.click("#menuBtn");
  const [download] = await Promise.all([page.waitForEvent("download"), page.click("#exportBtn")]);
  expect(download.suggestedFilename()).toBe("todos.json");
  const text = require("node:fs").readFileSync(await download.path(), "utf8");
  const parsed = JSON.parse(text);
  expect(parsed.schema).toBe("eisenhower-todos");
  expect(parsed.tasks.filter(t => !HIDDEN.includes(t.id)).map(t => t.title)).toEqual(["Exported"]);
});

test("B11 read JSON merges a file and refuses a broken one", async ({ page }) => {
  await open(page);
  await addTask(page, "q1", { title: "Existing" });
  await page.click("#menuBtn");
  await page.setInputFiles("#importInput", { name: "in.json", mimeType: "application/json", buffer: Buffer.from(doc([task("imp", { title: "Imported", important: true })])) });
  await expect(cardIn(page, "q2", "Imported")).toBeVisible();
  await expect(cardIn(page, "q1", "Existing")).toBeVisible();
  await page.click("#menuBtn");
  await page.setInputFiles("#importInput", { name: "bad.json", mimeType: "application/json", buffer: Buffer.from("{broken") });
  await expect(page.locator("#status")).toContainText("not valid JSON");
  await expect(page.locator("#status")).toHaveClass(/err/);
  await expect(page.locator(".card")).toHaveCount(2);
});

test("B12 a connected file receives a change shortly after it is made", async ({ page }) => {
  await open(page, { fakeFs: true });
  await connectFile(page, doc([task("a", { title: "From file" })]));
  await expect(cardIn(page, "q4", "From file")).toBeVisible();
  await addTask(page, "q1", { title: "New on phone" });
  await expect.poll(async () => (await fileTasks(page)).map(t => t.title).sort(), { timeout: 5000 }).toEqual(["From file", "New on phone"]);
});

test("B13 a change made in the file by another tool appears when the app becomes visible", async ({ page }) => {
  await open(page, { fakeFs: true });
  await connectFile(page, doc([task("a", { title: "Old title" })]));
  await page.evaluate(d => { window.__file.text = d; }, doc([task("a", { title: "Changed elsewhere", updatedAt: "2026-06-18T00:00:00.000Z" })]));
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(cardIn(page, "q4", "Changed elsewhere")).toBeVisible();
});

test("B14 saving keeps a change that another tool wrote into the file meanwhile", async ({ page }) => {
  await open(page, { fakeFs: true });
  await connectFile(page, doc([task("a", { title: "Shared" })]));
  await addTask(page, "q1", { title: "Mine" });
  await page.evaluate(d => { window.__file.text = d; }, doc([task("a", { title: "Shared" }), task("b", { title: "Theirs" })]));
  await expect.poll(async () => (await fileTasks(page)).map(t => t.title).sort(), { timeout: 5000 }).toEqual(["Mine", "Shared", "Theirs"]);
});

test("B15 an invalid connected file is never overwritten", async ({ page }) => {
  await open(page, { fakeFs: true });
  await connectFile(page, doc([]));
  await page.evaluate(() => { window.__file.text = "{broken"; });
  await addTask(page, "q1", { title: "Pending" });
  await expect(page.locator("#status")).toContainText("not valid JSON", { timeout: 5000 });
  expect(await page.evaluate(() => window.__file.text)).toBe("{broken");
});

test("B16 the file is not rewritten when nothing changed", async ({ page }) => {
  await open(page, { fakeFs: true });
  await connectFile(page, doc([task("a")]));
  await expect(page.locator("#status")).toContainText("up to date");
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await page.click("#menuBtn");
  await page.click("#reloadBtn");
  await expect(page.locator("#status")).toContainText("up to date");
  expect(await page.evaluate(() => window.__file.writes)).toBe(0);
});

test("B17 without file access in the browser the file actions are hidden", async ({ page }) => {
  await open(page, { noFs: true });
  await expect(page.locator("#status")).toHaveText("Saved in this browser");
  await page.click("#menuBtn");
  await expect(page.locator("#openFileBtn")).toBeHidden();
  await expect(page.locator("#menuInfo")).toContainText("cannot write to files");
});

test("B18 the menu shows the version", async ({ page }) => {
  await open(page);
  await page.click("#menuBtn");
  const version = require("../../core.js").APP_VERSION;
  await expect(page.locator("#versionInfo")).toHaveText(`Version ${version} · local`);
});

test("B19 a second click on Open file while the file dialog is open does not fail", async ({ page }) => {
  await open(page, { fakeFs: true });
  await page.evaluate(d => { window.__file.text = d; window.__file.pickerDelay = 800; }, doc([task("a", { title: "From file" })]));
  for(let i = 0; i < 2; i++){ await page.click("#menuBtn"); await page.click("#openFileBtn"); }
  await expect(page.locator("#status")).toContainText("already open");
  await expect(page.locator("#status")).not.toHaveClass(/err/);
  await expect(page.locator("#status")).toContainText(/todos\.json · (saved|up to date)/);
  await expect(cardIn(page, "q4", "From file")).toBeVisible();
});
