"use strict";
// Browser tests (B) for tasks, filter and archive. Each title starts with its ID from docs/requirements.md §5.
const { test, expect } = require("@playwright/test");
const { HIDDEN, open, quad, cardIn, addTask, dragTo } = require("./helpers");

test("B01 add a task with title, notes and tags; a task without title is not saved", async ({ page }) => {
  await open(page);
  await addTask(page, "q1", { title: "Pay invoice", notes: "by Friday", tags: "Work, #home" });
  const card = cardIn(page, "q1", "Pay invoice");
  await expect(card).toContainText("Note");
  await expect(card).toContainText("#work");
  await expect(card).toContainText("#home");

  await quad(page, "q2").locator("[data-add]").click();
  await page.click("#fSave");
  await expect(page.locator("#editDlg")).toBeVisible();
  await page.click("#fCancel");
  await expect(quad(page, "q2").locator(".card")).toHaveCount(0);
});

test("B02 editing a task can move it to another quadrant", async ({ page }) => {
  await open(page);
  await addTask(page, "q1", { title: "Book flights" });
  await cardIn(page, "q1", "Book flights").locator(".t").click();
  await page.fill("#fTitle", "Book flights to Rome");
  await page.click('#fQuad [data-q="q2"]');
  await page.click("#fSave");
  await expect(quad(page, "q1").locator(".card")).toHaveCount(0);
  await expect(cardIn(page, "q2", "Book flights to Rome")).toBeVisible();
});

test("B03 the circle finishes a task and Undo restores it", async ({ page }) => {
  await open(page);
  await addTask(page, "q3", { title: "Call plumber" });
  await expect(page.locator("#toast")).toBeHidden();
  await cardIn(page, "q3", "Call plumber").locator("[data-check]").click();
  await expect(quad(page, "q3").locator(".card")).toHaveCount(0);
  await expect(page.locator("#archiveCount")).toHaveText("1");
  await expect(page.locator("#toast")).toBeVisible();
  await page.click("#toastBtn");
  await expect(cardIn(page, "q3", "Call plumber")).toBeVisible();
  await expect(page.locator("#archiveCount")).toHaveText("0");
});

test("B04 deleting in the editor marks the task deleted and Undo restores it", async ({ page }) => {
  await open(page);
  await addTask(page, "q4", { title: "Old idea" });
  await cardIn(page, "q4", "Old idea").locator(".t").click();
  await page.click("#fDelete");
  await expect(quad(page, "q4").locator(".card")).toHaveCount(0);
  const stored = (await page.evaluate(() => JSON.parse(localStorage.getItem("eisenhower-cache")).tasks)).filter(t => !HIDDEN.includes(t.id));
  expect(stored).toHaveLength(1);
  expect(stored[0].deleted).toBe(true);
  await page.click("#toastBtn");
  await expect(cardIn(page, "q4", "Old idea")).toBeVisible();
});

test("B05 dragging a card with the mouse moves it to the bottom of another quadrant", async ({ page }) => {
  await open(page);
  await addTask(page, "q2", { title: "First" });
  await addTask(page, "q1", { title: "Mover" });
  await dragTo(page, cardIn(page, "q1", "Mover"), quad(page, "q2"));
  await expect(quad(page, "q1").locator(".card")).toHaveCount(0);
  await expect(quad(page, "q2").locator(".card .t")).toHaveText(["First", "Mover"]);
});

test("B06 dropping a card on the done button finishes it", async ({ page }) => {
  await open(page);
  await addTask(page, "q1", { title: "Send report" });
  await dragTo(page, cardIn(page, "q1", "Send report"), page.locator("#archiveBtn"));
  await expect(quad(page, "q1").locator(".card")).toHaveCount(0);
  await expect(page.locator("#archiveCount")).toHaveText("1");
});

test("B07 a tag filter shows only tagged tasks and preselects the tag for a new task", async ({ page }) => {
  await open(page);
  await addTask(page, "q1", { title: "Tagged", tags: "work" });
  await addTask(page, "q1", { title: "Plain" });
  await page.click('#tags [data-tag="work"]');
  await expect(quad(page, "q1").locator(".card .t")).toHaveText(["Tagged"]);
  await quad(page, "q2").locator("[data-add]").click();
  await expect(page.locator("#fTags")).toHaveValue("work");
  await page.click("#fCancel");
  await page.click('#tags [data-tag=""]');
  await expect(quad(page, "q1").locator(".card")).toHaveCount(2);
});

test("B08 the archive restores and deletes finished tasks", async ({ page }) => {
  await open(page);
  await addTask(page, "q1", { title: "Keep" });
  await addTask(page, "q1", { title: "Remove" });
  for(const t of ["Keep", "Remove"]) await cardIn(page, "q1", t).locator("[data-check]").click();
  await page.click("#archiveBtn");
  await page.click("#tabAll");
  await expect(page.locator("#alist .aitem")).toHaveCount(2);
  await page.locator("#alist .aitem", { hasText: "Keep" }).locator("[data-restore]").click();
  await page.locator("#alist .aitem", { hasText: "Remove" }).locator("[data-purge]").click();
  await expect(page.locator("#alist .aitem")).toHaveCount(0);
  await page.click("#archiveClose");
  await expect(quad(page, "q1").locator(".card .t")).toHaveText(["Keep"]);
});
