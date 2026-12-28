"use strict";
// Browser tests (B) for the review, clear history, replace from JSON, the "no tag" filter and the backup reminder.
const { test, expect } = require("@playwright/test");
const { doc, task, open, quad, cardIn, addTask, connectFile, fileTasks } = require("./helpers");

const DAY = 864e5;
const ago = days => new Date(Date.now() - days * DAY).toISOString();
async function readJson(page, tasks, input = "#importInput"){
  await page.click("#menuBtn");
  await page.setInputFiles(input, { name: "in.json", mimeType: "application/json", buffer: Buffer.from(doc(tasks)) });
}

test("B31 the review shows the tasks finished in the last 14 days, grouped by day", async ({ page }) => {
  await open(page);
  await readJson(page, [
    task("t", { title: "Today", done: true, doneAt: ago(0), updatedAt: ago(0) }),
    task("y", { title: "Yesterday", done: true, doneAt: ago(1), updatedAt: ago(1) }),
    task("o", { title: "Too old", done: true, doneAt: ago(20), updatedAt: ago(20) })
  ]);
  await page.click("#archiveBtn");
  await expect(page.locator("#review")).toBeVisible();
  await expect(page.locator("#review .note")).toHaveText("2 done in the last 14 days");
  await expect(page.locator('#review .rgroup[data-offset="0"]')).toContainText("Today");
  await expect(page.locator('#review .rgroup[data-offset="1"]')).toContainText("Yesterday");
  await expect(page.locator("#review")).not.toContainText("Too old");
  await page.click("#tabAll");
  await expect(page.locator("#alist .aitem")).toHaveCount(3);
});

test("B32 clear history asks first; No keeps everything, Yes empties archive and review and keeps open tasks", async ({ page }) => {
  await open(page);
  await page.click("#menuBtn");
  await expect(page.locator("#clearBtn")).toBeDisabled();
  await page.click("#menuClose");
  await addTask(page, "q1", { title: "Open one" });
  await addTask(page, "q1", { title: "Finished" });
  await cardIn(page, "q1", "Finished").locator("[data-check]").click();
  await page.click("#menuBtn");
  await page.click("#clearBtn");
  await expect(page.locator("#confirmDlg")).toBeVisible();
  await page.click("#confirmNo");
  await expect(page.locator("#confirmDlg")).not.toBeVisible();
  await expect(page.locator("#menuDlg")).not.toBeVisible();
  await expect(page.locator("#archiveCount")).toHaveText("1");
  await page.click("#menuBtn");
  await page.click("#clearBtn");
  await page.click("#confirmYes");
  await expect(page.locator("#menuDlg")).not.toBeVisible();
  await expect(page.locator("#archiveCount")).toHaveText("0");
  await expect(cardIn(page, "q1", "Open one")).toBeVisible();
  await page.click("#archiveBtn");
  await expect(page.locator("#review .note")).toHaveText("Nothing finished in the last 14 days.");
});

test("B33 cleared tasks do not come back from the connected file", async ({ page }) => {
  await open(page, { fakeFs: true });
  const stale = [task("d", { title: "Old done", done: true, doneAt: ago(2), updatedAt: ago(2) }), task("o", { title: "Open" })];
  await connectFile(page, doc(stale));
  await page.click("#menuBtn");
  await page.click("#clearBtn");
  await page.click("#confirmYes");
  await expect.poll(async () => (await fileTasks(page)).filter(t => !t.deleted).map(t => t.title), { timeout: 5000 }).toEqual(["Open"]);
  await page.evaluate(d => { window.__file.text = d; document.dispatchEvent(new Event("visibilitychange")); }, doc(stale));
  await expect(page.locator("#status")).toContainText(/todos\.json · (saved|up to date)/);
  await expect(page.locator("#archiveCount")).toHaveText("0");
});

test("B34 replace from JSON asks, replaces the whole list and Undo brings the old list back", async ({ page }) => {
  await open(page);
  await addTask(page, "q1", { title: "Mine" });
  await page.click("#menuBtn");
  await page.setInputFiles("#replaceInput", { name: "backup.json", mimeType: "application/json", buffer: Buffer.from(doc([task("b", { title: "From backup" })])) });
  await expect(page.locator("#confirmText")).toContainText("1 tasks from backup.json");
  await page.click("#confirmYes");
  await expect(cardIn(page, "q4", "From backup")).toBeVisible();
  await expect(page.locator(".card")).toHaveCount(1);
  await page.click("#toastBtn");
  await expect(cardIn(page, "q1", "Mine")).toBeVisible();
  await expect(page.locator(".card")).toHaveCount(1);
});

test("B35 replace from JSON is not offered while a file is connected", async ({ page }) => {
  await open(page, { fakeFs: true });
  await connectFile(page, doc([]));
  await page.click("#menuBtn");
  await expect(page.locator("#replaceBtn")).toBeHidden();
  await expect(page.locator("#importBtn")).toBeVisible();
});

test("B36 the no tag chip shows the tasks without a tag and preselects nothing for a new task", async ({ page }) => {
  await open(page);
  await addTask(page, "q1", { title: "Tagged", tags: "work" });
  await addTask(page, "q1", { title: "Plain" });
  await page.click("#tags [data-notag]");
  await expect(quad(page, "q1").locator(".card .t")).toHaveText(["Plain"]);
  await quad(page, "q2").locator("[data-add]").click();
  await expect(page.locator("#fTags")).toHaveValue("");
});

test("B37 without a file the status line reminds of a backup until Download copy is used", async ({ page }) => {
  await open(page);
  await addTask(page, "q1", { title: "Precious" });
  await expect(page.locator("#status")).toContainText("no backup yet", { timeout: 5000 });
  await page.click("#menuBtn");
  await Promise.all([page.waitForEvent("download"), page.click("#exportBtn")]);
  await expect(page.locator("#status")).toHaveText("Saved in this browser");
  await page.reload();
  await expect(page.locator("#status")).toHaveText("Saved in this browser");
});
