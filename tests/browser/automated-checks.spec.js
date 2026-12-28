"use strict";
// Browser tests (B) that replace former manual checks: restart, long press, two devices, offline start,
// layout and contrast, saving after a failure, filter fallback.
const { test, expect, devices } = require("@playwright/test");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { HIDDEN, doc, task, open, quad, cardIn, addTask, connectFile, fileTasks } = require("./helpers");
const { APP_VERSION } = require("../../core.js");

test("B20 after a restart the remembered file needs Allow and then syncs again", async ({ page }) => {
  await page.addInitScript({ path: path.join(__dirname, "opfs-fs.js") });
  await open(page);
  await page.evaluate(async d => {
    const f = await (await navigator.storage.getDirectory()).getFileHandle("todos.json", { create: true });
    const w = await f.createWritable(); await w.write(d); await w.close();
  }, doc([task("a", { title: "Kept in file" })]));
  await page.click("#menuBtn");
  await page.click("#openFileBtn");
  await expect(page.locator("#status")).toContainText("todos.json · ");
  await page.evaluate(() => sessionStorage.setItem("__promptAfterReload", "1"));
  await page.reload();
  await expect(page.locator("#connect")).toBeVisible();
  await expect(page.locator("#connectText")).toHaveText("Allow access to todos.json");
  await expect(page.locator("#status")).toContainText("access needed");
  expect(await page.evaluate(() => !!window.__permissionAsked)).toBe(false);
  await page.click("#connectBtn");
  await expect(page.locator("#connect")).toBeHidden();
  await expect(page.locator("#status")).toContainText(/todos\.json · (saved|up to date)/);
  await expect(cardIn(page, "q4", "Kept in file")).toBeVisible();
});

test("B21 long press and drag on a touch screen moves a card to another quadrant", async ({ page, isMobile }) => {
  test.skip(!isMobile, "touch only");
  await open(page);
  await addTask(page, "q1", { title: "Touch me" });
  const a = await cardIn(page, "q1", "Touch me").boundingBox(), b = await quad(page, "q3").boundingBox();
  await page.evaluate(async ({ a, b }) => {
    const ev = (type, x, y, target = document) => target.dispatchEvent(new PointerEvent(type,
      { bubbles: true, cancelable: true, pointerId: 7, pointerType: "touch", isPrimary: true, clientX: x, clientY: y }));
    const x0 = a.x + a.width / 2, y0 = a.y + a.height / 2, x1 = b.x + b.width / 2, y1 = b.y + b.height / 2;
    ev("pointerdown", x0, y0, document.elementFromPoint(x0, y0));
    await new Promise(r => setTimeout(r, 450));
    for(let i = 1; i <= 8; i++) ev("pointermove", x0 + (x1 - x0) * i / 8, y0 + (y1 - y0) * i / 8);
    ev("pointerup", x1, y1);
  }, { a, b });
  await expect(quad(page, "q1").locator(".card")).toHaveCount(0);
  await expect(cardIn(page, "q3", "Touch me")).toBeVisible();
  await expect(page.locator("#editDlg")).not.toBeVisible();
});

test("B22 two devices connected to the same file see each other's changes", async ({ browser }, info) => {
  test.skip(info.project.name !== "desktop", "creates its own PC and phone contexts");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "eisenhower-"));
  const file = path.join(dir, "todos.json");
  fs.writeFileSync(file, doc([]));
  const device = async opts => {
    const ctx = await browser.newContext({ ...opts, baseURL: info.project.use.baseURL, serviceWorkers: "block" });
    const page = await ctx.newPage();
    await page.exposeFunction("__readFile", () => fs.readFileSync(file, "utf8"));
    await page.exposeFunction("__writeFile", t => fs.writeFileSync(file, t));
    await page.addInitScript({ path: path.join(__dirname, "disk-fs.js") });
    await open(page);
    await page.click("#menuBtn");
    await page.click("#openFileBtn");
    await expect(page.locator("#status")).toContainText(/todos\.json · (saved|up to date)/);
    return { ctx, page };
  };
  const titles = () => JSON.parse(fs.readFileSync(file, "utf8")).tasks.filter(t => !HIDDEN.includes(t.id)).map(t => t.title).sort();
  const pc = await device(devices["Desktop Chrome"]);
  await addTask(pc.page, "q1", { title: "From PC" });
  await expect.poll(titles, { timeout: 5000 }).toEqual(["From PC"]);
  const phone = await device(devices["Pixel 7"]);
  await expect(cardIn(phone.page, "q1", "From PC")).toBeVisible();
  await addTask(phone.page, "q2", { title: "From phone" });
  await expect.poll(titles, { timeout: 5000 }).toEqual(["From PC", "From phone"]);
  await pc.page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(cardIn(pc.page, "q2", "From phone")).toBeVisible();
  await pc.ctx.close(); await phone.ctx.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

test.describe("offline", () => {
  test.use({ serviceWorkers: "allow" });
  test("B23 after the first visit the app starts without network", async ({ page }, info) => {
    // Own server that the test can stop: route() and setOffline() do not reach requests the
    // service worker makes, so only a server that is really gone proves the offline start (L-013).
    const port = 8200 + info.parallelIndex + (info.project.name === "phone" ? 50 : 0);
    const server = spawn(process.execPath, [path.join(__dirname, "../../tools/serve.js"), String(port)], { stdio: "ignore" });
    try{
      const url = `http://localhost:${port}/`;
      await expect.poll(() => fetch(url).then(r => r.ok, () => false)).toBe(true);
      await page.goto(url);
      await expect.poll(() => page.evaluate(v => caches.open("eisenhower-" + v).then(c => c.match("index.html")).then(Boolean), APP_VERSION), { timeout: 10000 }).toBe(true);
      await addTask(page, "q2", { title: "Offline ok" });
      server.kill();
      await expect.poll(() => fetch(url).then(() => "up", () => "down")).toBe("down");
      await page.reload();
      await expect(page.locator("h1")).toHaveText("Eisenhower");
      await expect(cardIn(page, "q2", "Offline ok")).toBeVisible();
      expect(await page.evaluate(() => fetch("tools/serve.js").then(r => r.ok ? "loaded" : "failed", () => "failed"))).toBe("failed");
    } finally { server.kill(); }
  });
});

// WCAG contrast ratio of an element's text against the first opaque background behind it.
const contrastOf = (page, selector) => page.evaluate(sel => {
  const rgb = s => s.match(/[\d.]+/g).map(Number);
  const lum = ([r, g, b]) => [r, g, b].map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; })
    .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  return [...document.querySelectorAll(sel)].map(el => {
    let bg = el, c;
    while(bg && ((c = getComputedStyle(bg).backgroundColor) === "transparent" || rgb(c)[3] === 0)) bg = bg.parentElement;
    const L1 = lum(rgb(getComputedStyle(el).color)), L2 = lum(rgb(c || getComputedStyle(document.body).backgroundColor));
    return { text: el.textContent.trim().slice(0, 20), ratio: Math.round((Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05) * 100) / 100 };
  });
}, selector);

test("B24 the layout fits a portrait phone and all text is readable in light and dark mode", async ({ page, isMobile }) => {
  test.skip(!isMobile, "portrait phone only");
  await open(page);
  await addTask(page, "q3", { title: "Sample", tags: "work" });
  for(const scheme of ["light", "dark"]){
    await page.emulateMedia({ colorScheme: scheme });
    const vp = page.viewportSize();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(vp.width);
    for(const q of ["q1", "q2", "q3", "q4"]){
      const box = await quad(page, q).boundingBox();
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(vp.width + 0.5);
      expect(box.y + box.height).toBeLessThanOrEqual(vp.height + 0.5);
      expect(box.height).toBeGreaterThan(100);
    }
    await expect(page.locator("#toast")).toBeHidden();
    for(const sel of ["h1", "#status", ".axis", ".qhead h2", ".card .t", ".card .m span", ".empty", ".chip"]){
      for(const r of await contrastOf(page, sel)) expect(r.ratio, `${scheme}: "${r.text}" (${sel})`).toBeGreaterThanOrEqual(4.5);
    }
  }
});

test("B25 a change made while the file cannot be written is kept and written later", async ({ page }) => {
  await open(page, { fakeFs: true });
  await connectFile(page, doc([]));
  await page.evaluate(() => { window.__file.fail = true; });
  await addTask(page, "q1", { title: "Not lost" });
  await expect(page.locator("#status")).toContainText("saving failed – will retry", { timeout: 5000 });
  await expect(page.locator("#status")).toHaveClass(/err/);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("eisenhower-cache")).dirty)).toBe(true);
  await page.evaluate(() => { window.__file.fail = false; document.dispatchEvent(new Event("visibilitychange")); });
  await expect(page.locator("#status")).toContainText("saved", { timeout: 5000 });
  expect((await fileTasks(page)).map(t => t.title)).toEqual(["Not lost"]);
});

test("B26 finishing the last task with the active tag returns the filter to All", async ({ page }) => {
  await open(page);
  await addTask(page, "q1", { title: "Plain" });
  await addTask(page, "q1", { title: "Tagged", tags: "trip" });
  await page.click('#tags [data-tag="trip"]');
  await expect(quad(page, "q1").locator(".card .t")).toHaveText(["Tagged"]);
  await cardIn(page, "q1", "Tagged").locator("[data-check]").click();
  await expect(quad(page, "q1").locator(".card .t")).toHaveText(["Plain"]);
  await expect(page.locator("#tags")).toBeEmpty();
});
