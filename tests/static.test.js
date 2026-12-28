"use strict";
// Static tests (S) on the shipped files and the workflow. Each title starts with its ID from docs/requirements.md §5.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { parseDoc, normalize, APP_VERSION } = require("../core.js");

const root = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");
const ci = read(".github/workflows/ci.yml").replace(/\r\n/g, "\n");
const deployed = ci.match(/cp (.+) _site\//)[1].trim().split(/\s+/);
const sources = ["index.html", "styles.css", "core.js", "app.js", "sw.js"];
const csp = read("index.html").match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
const directive = name => (csp.split(";").map(s => s.trim()).find(s => s.startsWith(name + " ")) || "").slice(name.length + 1).trim();
const job = name => ci.split(/\n  (?=\w[\w-]*:\n)/).find(b => b.startsWith(name + ":")) || "";

test("S01 every deployed file exists and no data file is published", () => {
  for(const f of deployed) assert.ok(fs.existsSync(path.join(root, f)), `${f} is missing`);
  for(const f of deployed) assert.doesNotMatch(f, /\.json$|^docs|^tests/, `${f} must not be published`);
});

test("S02 the service worker caches every deployed app file", () => {
  const shell = [...read("sw.js").match(/const SHELL = \[(.*?)\]/)[1].matchAll(/"([^"]+)"/g)].map(m => m[1]);
  for(const f of deployed.filter(f => f !== "sw.js")) assert.ok(shell.includes(f), `${f} missing in sw.js SHELL`);
  for(const f of shell.filter(f => f !== "./")) assert.ok(deployed.includes(f), `${f} in SHELL is not deployed`);
});

test("S03 the manifest is valid and its icons are deployed", () => {
  const m = JSON.parse(read("manifest.webmanifest"));
  assert.equal(m.name, "Eisenhower");
  for(const icon of m.icons) assert.ok(deployed.includes(icon.src), `${icon.src} is not deployed`);
});

test("S04 index.html has no inline script, loads core.js before app.js and allows only own scripts", () => {
  const html = read("index.html");
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)];
  assert.deepEqual(scripts.map(s => s[1].match(/src="([^"]+)"/)?.[1]), ["core.js", "app.js"]);
  for(const s of scripts) assert.equal(s[2].trim(), "", "inline script code found");
  assert.equal(directive("script-src"), "'self'");
  assert.doesNotMatch(html, /<style\b|\sstyle="/, "inline styles are blocked by style-src 'self'");
});

test("S05 no leftovers of removed features", () => {
  const banned = ["/api/v4", "graphql", "gitlab", "sha256-", "eisenhower-backend"];
  for(const f of sources) for(const b of banned) assert.ok(!read(f).toLowerCase().includes(b), `"${b}" found in ${f}`);
});

test("S06 version: semver in core.js, matching service worker cache and a CHANGELOG entry", () => {
  assert.match(APP_VERSION, /^\d+\.\d+\.\d+$/);
  assert.equal(read("sw.js").match(/const CACHE = "([^"]+)"/)[1], `eisenhower-${APP_VERSION}`);
  assert.ok(read("CHANGELOG.md").includes(`## ${APP_VERSION} `), `CHANGELOG.md has no entry for ${APP_VERSION}`);
  assert.equal(JSON.parse(read("package.json")).version, APP_VERSION);
});

test("S07 the deploy job stamps the commit id into app.js", () => {
  assert.ok(read("app.js").includes('const BUILD = "__BUILD__";'));
  assert.ok(job("deploy").includes('sed -i "s/__BUILD__/${GITHUB_SHA::8}/" _site/app.js'));
});

test("S08 only main is published, so no other branch can overwrite the live app", () => {
  assert.match(job("deploy"), /\n    if: github\.event_name == 'push' && github\.ref == 'refs\/heads\/main'\n/);
  assert.equal((ci.match(/upload-pages-artifact/g) || []).length, 1, "pages are uploaded in exactly one place");
  assert.equal((ci.match(/cp .+ _site\//g) || []).length, 1, "the file list exists once");
});

test("S10 source code comments and texts are English (no German umlauts)", () => {
  for(const f of sources) assert.ok(!/[äöüÄÖÜß]/.test(read(f)), `German characters in ${f}`);
});

test("S11 the todos.json template is an empty, valid document", () => {
  const doc = parseDoc(read("todos.json"));
  assert.equal(doc.schema, "eisenhower-todos");
  assert.deepEqual(normalize(doc), []);
});

test("S14 the Content Security Policy allows network connections only to the own origin", () => {
  assert.equal(directive("connect-src"), "'self'");
  assert.equal(directive("default-src"), "'self'");
});

test("S15 the deploy job runs only after the test job", () => {
  assert.match(job("deploy"), /\n    needs: test\n/);
  assert.match(job("test"), /- run: npm test\n/);
});

test("S16 the shipped app has no dependencies; tooling is devDependencies only", () => {
  const pkg = JSON.parse(read("package.json"));
  assert.deepEqual(Object.keys(pkg.dependencies || {}), []);
  for(const f of sources) assert.doesNotMatch(read(f), /node_modules|require\(\s*["']@|\bimport\s.+\sfrom\s/, `${f} pulls in a library`);
  for(const f of deployed) assert.doesNotMatch(f, /node_modules|package/, `${f} must not be published`);
});

test("S21 every workflow job runs on a pinned runner image", () => {
  const images = [...ci.matchAll(/runs-on: (\S+)/g)].map(m => m[1]);
  assert.ok(images.length > 0);
  for(const i of images) assert.doesNotMatch(i, /latest/, `runs-on: ${i} moves under our feet`);
});

test("S22 the required Node version is declared, enforced and the same as in CI", () => {
  const pkg = JSON.parse(read("package.json"));
  const major = Number(pkg.engines.node.match(/^>=(\d+)$/)[1]);
  assert.equal(read(".nvmrc").trim(), String(major));
  assert.match(read(".npmrc"), /^engine-strict=true$/m);
  assert.equal(Number(ci.match(/node-version: (\d+)/)[1]), major);
});

test("S23 JSON files in the repository root are ignored except package files and the template", () => {
  const lines = read(".gitignore").split(/\r?\n/);
  for(const l of ["/*.json", "!/package.json", "!/package-lock.json", "!/todos.json"]) assert.ok(lines.includes(l), `.gitignore lacks ${l}`);
});

test("S12 the split dot shares the Drop quadrant's grid cell, so that quadrant is placed explicitly", () => {
  const css = read("styles.css");
  assert.match(css, /\.quad\[data-drop="q4"\]\{grid-column:3;grid-row:3\}/);
  assert.match(css, /#split\{grid-column:3;grid-row:3;/);
  assert.match(read("index.html"), /<button id="split" role="slider"/);
});

test("S13 every release has notes for the what's-new popup", () => {
  const notes = require("../core.js").RELEASE_NOTES[APP_VERSION];
  assert.ok(Array.isArray(notes) && notes.length > 0, `RELEASE_NOTES in core.js has no entry for ${APP_VERSION}`);
  assert.ok(notes.every(n => typeof n === "string" && n.trim()));
});
