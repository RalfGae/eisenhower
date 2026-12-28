"use strict";
// Browser tests (B) for the split dot that resizes the matrix rows.
const { test, expect } = require("@playwright/test");
const { doc, task, open, quad, connectFile, fileTasks } = require("./helpers");
const { SPLIT_MIN, SPLIT_MAX } = require("../../core.js");

// Share of the rows' height that the upper row has, measured on screen.
const share = async page => {
  const a = await quad(page, "q1").boundingBox(), b = await quad(page, "q3").boundingBox();
  return a.height / (a.height + b.height);
};
const rows = async page => {
  const a = await quad(page, "q1").boundingBox(), b = await quad(page, "q3").boundingBox();
  return { top: a.y, bottom: b.y + b.height };
};
async function dragDot(page, y){
  const d = await page.locator("#split").boundingBox();
  await page.mouse.move(d.x + d.width / 2, d.y + d.height / 2);
  await page.mouse.down();
  await page.mouse.move(d.x + d.width / 2, y, { steps: 10 });
  await page.mouse.up();
}
const stored = page => page.evaluate(() => JSON.parse(localStorage.getItem("eisenhower-cache")).tasks.find(t => t.id === "layout"));

test("B38 dragging the dot with the mouse resizes the rows within 20 to 80 % and keeps the split after a reload", async ({ page }) => {
  await open(page);
  expect(await share(page)).toBeCloseTo(0.5, 1);
  // The slider announces the same limits that the code enforces.
  await expect(page.locator("#split")).toHaveAttribute("aria-valuemin", String(SPLIT_MIN * 100));
  await expect(page.locator("#split")).toHaveAttribute("aria-valuemax", String(SPLIT_MAX * 100));
  const r = await rows(page);
  // The dot follows the pointer: released at 30 % of the rows' height, the upper row gets 30 %.
  await dragDot(page, r.top + (r.bottom - r.top) * 0.3);
  await expect.poll(async () => Math.abs((await stored(page))?.order - 0.3) < 0.02).toBe(true);
  expect(Math.abs(await share(page) - 0.3)).toBeLessThan(0.02);
  await dragDot(page, r.bottom + 200);
  await expect.poll(() => share(page)).toBeGreaterThan(0.77);
  expect((await stored(page)).order).toBe(0.8);
  await dragDot(page, r.top - 200);
  await expect.poll(() => share(page)).toBeLessThan(0.23);
  expect((await stored(page)).order).toBe(0.2);
  await page.reload();
  await expect.poll(() => share(page)).toBeLessThan(0.23);
});

test("B39 on a touch screen the dot moves only after a long press of half a second; it is 16.5 px across with a larger touch target", async ({ page, isMobile }) => {
  test.skip(!isMobile, "touch only");
  await open(page);
  const r = await rows(page), d = await page.locator("#split").boundingBox();
  const touchDrag = (holdMs, toY) => page.evaluate(async ({ x, y, holdMs, toY }) => {
    const ev = (type, yy, target = document) => target.dispatchEvent(new PointerEvent(type,
      { bubbles: true, cancelable: true, pointerId: 9, pointerType: "touch", isPrimary: true, clientX: x, clientY: yy }));
    ev("pointerdown", y, document.getElementById("split"));
    await new Promise(res => setTimeout(res, holdMs));
    for(let i = 1; i <= 8; i++) ev("pointermove", y + (toY - y) * i / 8);
    ev("pointerup", toY);
  }, { x: d.x + d.width / 2, y: d.y + d.height / 2, holdMs, toY });
  const target = r.top + (r.bottom - r.top) * 0.75;
  expect(Math.abs(d.width - 16.5)).toBeLessThan(0.3);
  const hit = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.id, { x: d.x + d.width / 2 + 13, y: d.y + d.height / 2 });
  expect(hit).toBe("split");
  await touchDrag(350, target);
  expect(await share(page)).toBeCloseTo(0.5, 1);
  await touchDrag(650, target);
  await expect.poll(() => share(page)).toBeGreaterThan(0.7);
});

test("B40 a double-click resets the split to 50 % and the arrow keys change it in 2 % steps", async ({ page }) => {
  await open(page);
  const r = await rows(page);
  await dragDot(page, r.top + (r.bottom - r.top) * 0.8);
  await expect.poll(() => share(page)).toBeGreaterThan(0.75);
  await page.locator("#split").dblclick();
  await expect.poll(() => share(page)).toBeCloseTo(0.5, 1);
  await page.locator("#split").focus();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  expect((await stored(page)).order).toBe(0.54);
  await expect(page.locator("#split")).toHaveAttribute("aria-valuenow", "54");
  await page.keyboard.press("ArrowUp");
  expect((await stored(page)).order).toBe(0.52);
});

test("B41 the split is saved in the connected file and applied when the file is loaded", async ({ page, browser }, info) => {
  await open(page, { fakeFs: true });
  await connectFile(page, doc([task("a")]));
  const r = await rows(page);
  await dragDot(page, r.top + (r.bottom - r.top) * 0.3);
  await expect.poll(async () => (await fileTasks(page, { hidden: true })).find(t => t.id === "layout")?.order ?? 1, { timeout: 5000 }).toBeLessThan(0.35);
  const text = await page.evaluate(() => window.__file.text);
  const other = await (await browser.newContext({ ...info.project.use, serviceWorkers: "block" })).newPage();
  await open(other, { fakeFs: true });
  await connectFile(other, text);
  await expect.poll(() => share(other)).toBeLessThan(0.35);
  await other.context().close();
});
