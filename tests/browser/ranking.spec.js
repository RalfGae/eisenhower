"use strict";
// Browser tests (B) for ranking tasks inside and across quadrants.
const { test, expect } = require("@playwright/test");
const { open, quad, cardIn, addTask } = require("./helpers");

const titles = (page, q) => quad(page, q).locator(".card .t");
const center = async loc => { const b = await loc.boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, b }; };
// Starts a mouse drag on a card and moves to (x, y) without releasing.
async function hold(page, card, x, y){
  const a = await center(card);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(a.x + 8, a.y + 8, { steps: 2 });
  await page.mouse.move(x, y, { steps: 8 });
}
const stored = page => page.evaluate(() => JSON.parse(localStorage.getItem("eisenhower-cache")).tasks);

test("B27 dragging a card to another slot of its own quadrant ranks it there and shows the slot while dragging", async ({ page }) => {
  await open(page);
  for(const t of ["One", "Two", "Three"]) await addTask(page, "q1", { title: t });
  const one = await center(cardIn(page, "q1", "One"));
  const three = await center(cardIn(page, "q1", "Three"));
  await hold(page, cardIn(page, "q1", "Three"), three.x, one.b.y + 2);
  await expect(quad(page, "q1").locator(".slot")).toHaveCount(1);
  await page.mouse.up();
  await expect(titles(page, "q1")).toHaveText(["Three", "One", "Two"]);
  await expect(quad(page, "q1").locator(".slot")).toHaveCount(0);
  const last = await center(cardIn(page, "q1", "Two"));
  await hold(page, cardIn(page, "q1", "Three"), last.x, last.b.y + last.b.height - 2);
  await page.mouse.up();
  await expect(titles(page, "q1")).toHaveText(["One", "Two", "Three"]);
  await page.reload();
  await expect(titles(page, "q1")).toHaveText(["One", "Two", "Three"]);
});

test("B28 dragging a card between two cards of another quadrant places it there", async ({ page }) => {
  await open(page);
  for(const t of ["Top", "Bottom"]) await addTask(page, "q2", { title: t });
  await addTask(page, "q1", { title: "Mover" });
  const top = await center(cardIn(page, "q2", "Top"));
  await hold(page, cardIn(page, "q1", "Mover"), top.x, top.b.y + top.b.height + 2);
  await page.mouse.up();
  await expect(titles(page, "q2")).toHaveText(["Top", "Mover", "Bottom"]);
  const mover = (await stored(page)).find(t => t.title === "Mover");
  expect([mover.urgent, mover.important]).toEqual([false, true]);
});

test("B29 dropping a card on its own slot changes nothing", async ({ page }) => {
  await open(page);
  for(const t of ["A", "B", "C"]) await addTask(page, "q3", { title: t });
  // Uneven gaps first, so that a needless re-placement would produce a different order value.
  const a = await center(cardIn(page, "q3", "A"));
  await hold(page, cardIn(page, "q3", "C"), a.x, a.b.y + a.b.height + 2);
  await page.mouse.up();
  await expect(titles(page, "q3")).toHaveText(["A", "C", "B"]);
  const before = await stored(page);
  const own = await center(cardIn(page, "q3", "B"));
  await hold(page, cardIn(page, "q3", "B"), own.x, own.y + 4);
  await page.mouse.up();
  await expect(titles(page, "q3")).toHaveText(["A", "C", "B"]);
  expect(await stored(page)).toEqual(before);
});

test("B30 a long list scrolls while a card is held near its bottom edge", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 640 });
  await open(page);
  for(let i = 1; i <= 14; i++) await addTask(page, "q4", { title: `Item ${String(i).padStart(2, "0")}` });
  const list = quad(page, "q4").locator(".list");
  expect(await list.evaluate(l => l.scrollHeight > l.clientHeight)).toBe(true);
  const box = await list.boundingBox();
  await hold(page, cardIn(page, "q4", "Item 01"), box.x + box.width / 2, box.y + box.height - 6);
  await expect.poll(() => list.evaluate(l => l.scrollTop), { timeout: 5000 }).toBeGreaterThan(50);
  await page.waitForTimeout(800);
  await page.mouse.up();
  const order = await titles(page, "q4").allTextContents();
  expect(order.indexOf("Item 01")).toBeGreaterThan(5);
});
