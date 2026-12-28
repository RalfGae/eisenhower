"use strict";
// Traceability and documentation lint (S17–S20): requirements, tests, manual checks and diagrams must agree.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");
const req = read("docs/requirements.md").replace(/\r\n/g, "\n");

// Split the document into numbered sections: "## 3. Functional requirements" -> key "3".
const sections = {};
for(const part of req.split(/\n(?=## \d+\. )/)){
  const m = part.match(/^## (\d+)\. /);
  if(m) sections[m[1]] = part;
}
const rows = text => text.split("\n").filter(l => /^\| [A-Z]/.test(l) && !/^\| (ID|Verification) \|/.test(l))
  .map(l => l.slice(1, -1).split("|").map(c => c.trim()));

const useCases = new Map(rows(sections["2"]).map(r => [r[0], { text: r[1], diagrams: r[3] }]));
const functional = rows(sections["3"]).map(([id, text, uc, ver]) => ({ id, text, uc, ver, functional: true }));
const nonFunctional = rows(sections["4"]).map(([id, text, ver]) => ({ id, text, ver, functional: false }));
const reqs = [...functional, ...nonFunctional];
const reqIds = new Set(reqs.map(r => r.id));
const testTable = rows(sections["5"]).map(([id, title, refs]) => ({ id, title, refs: refs.split(",").map(s => s.trim()) }));
const manual = rows(sections["6"]).map(([id, check, refs]) => ({ id, check, refs: refs.split(",").map(s => s.trim()) }));
const notAdopted = rows(sections["8"]).map(r => r[0]);
const planned = rows(sections["9"]).map(r => r[0]);

const testIdsIn = ver => [...ver.matchAll(/\b([CSB]\d{2})\b/g)].map(m => m[1]);
const manualIdsIn = ver => [...ver.matchAll(/\b(M\d+)\b/g)].map(m => m[1]);

// Tests found in the test files: a call of test() whose title starts with its ID.
const testFiles = [
  ...fs.readdirSync(path.join(root, "tests")).filter(f => f.endsWith(".test.js")).map(f => "tests/" + f),
  ...fs.readdirSync(path.join(root, "tests/browser")).filter(f => f.endsWith(".spec.js")).map(f => "tests/browser/" + f)
];
const codeTests = testFiles.flatMap(f => [...read(f).matchAll(/\btest\(\s*(["'`])([CSB]\d{2}) (.+?)\1/g)]
  .map(m => ({ id: m[2], title: m[3], file: f })));

test("S17 requirements, tests and the test tables trace in both directions", () => {
  // Unique IDs everywhere.
  const all = [...reqs.map(r => r.id), ...testTable.map(t => t.id), ...manual.map(m => m.id), ...useCases.keys()];
  assert.deepEqual(all.filter((x, i) => all.indexOf(x) !== i), [], "duplicate IDs");
  const codeIds = codeTests.map(t => t.id);
  assert.deepEqual(codeIds.filter((x, i) => codeIds.indexOf(x) !== i), [], "duplicate test IDs in code");

  // Section 5 equals the tests in the code, with identical titles.
  const table = new Map(testTable.map(t => [t.id, t]));
  for(const t of codeTests){
    assert.ok(table.has(t.id), `${t.id} (${t.file}) is missing in requirements.md §5`);
    assert.equal(table.get(t.id).title, t.title, `${t.id}: title differs between ${t.file} and §5`);
  }
  for(const t of testTable) assert.ok(codeIds.includes(t.id), `${t.id} in §5 has no test in the code`);

  // Test -> requirement and requirement -> test agree.
  const byReq = new Map(reqs.map(r => [r.id, r]));
  for(const t of testTable) for(const ref of t.refs){
    assert.ok(byReq.has(ref), `${t.id} refers to unknown ${ref}`);
    assert.ok(testIdsIn(byReq.get(ref).ver).includes(t.id), `${ref} does not list ${t.id} in its verification`);
  }
  for(const r of reqs) for(const id of testIdsIn(r.ver)){
    assert.ok(table.has(id), `${r.id} lists unknown test ${id}`);
    assert.ok(table.get(id).refs.includes(r.id), `${id} in §5 does not list ${r.id}`);
  }

  // Manual checks agree in both directions too.
  const checks = new Map(manual.map(m => [m.id, m]));
  for(const m of manual) for(const ref of m.refs){
    assert.ok(byReq.has(ref), `${m.id} refers to unknown ${ref}`);
    assert.ok(manualIdsIn(byReq.get(ref).ver).includes(m.id), `${ref} does not list ${m.id}`);
  }
  for(const r of reqs) for(const id of manualIdsIn(r.ver)){
    assert.ok(checks.has(id), `${r.id} lists unknown manual check ${id}`);
    assert.ok(checks.get(id).refs.includes(r.id), `${id} in §6 does not list ${r.id}`);
  }

  // Not adopted and planned IDs are not in use; functional requirements point to existing use cases.
  for(const id of [...notAdopted, ...planned]){
    assert.ok(!reqIds.has(id) && !useCases.has(id) && !table.has(id) && !checks.has(id), `${id} is listed as not adopted or planned but in use`);
  }
  for(const r of functional) for(const n of r.uc.split(",").map(s => s.trim())){
    assert.ok(useCases.has("UC-" + n), `${r.id} refers to unknown UC-${n}`);
  }
});

test("S18 diagrams are uncompressed and their labels refer only to existing IDs", () => {
  const files = fs.readdirSync(path.join(root, "docs")).filter(f => f.endsWith(".drawio"));
  assert.ok(files.length > 0, "no diagrams found");
  const ifIds = new Set([...read("docs/interface-description.md").matchAll(/^## (IF-\d{2}) /gm)].map(m => m[1]));
  const known = new Set([...reqIds, ...useCases.keys(), ...ifIds]);
  const diagrams = new Set();
  for(const f of files){
    const xml = read("docs/" + f);
    const pages = [...xml.matchAll(/<diagram\b[^>]*\bname="([^"]+)"[^>]*>([\s\S]*?)<\/diagram>/g)];
    assert.ok(pages.length > 0, `${f} has no diagram page`);
    for(const [, name, body] of pages){
      assert.match(body.trim(), /^<mxGraphModel\b/, `${f} / ${name} is compressed; save it uncompressed`);
      const id = name.match(/^((?:AD|SD)-\d{2}) /)?.[1];
      assert.ok(id, `${f}: page name "${name}" must start with AD-nn or SD-nn`);
      diagrams.add(id);
      const labels = [...body.matchAll(/\bvalue="([^"]*)"/g)].map(m => m[1]).join(" ");
      for(const ref of new Set([...`${name} ${labels}`.matchAll(/\b(UC-\d{2}|SR-[A-Z]{3}-\d{2}|IF-\d{2})\b/g)].map(m => m[1]))){
        assert.ok(known.has(ref), `${f} / ${name} refers to unknown ${ref}`);
      }
    }
  }
  const referenced = new Set([...useCases.values()].flatMap(u => u.diagrams.split(",").map(s => s.trim()).filter(s => /^(AD|SD)-\d{2}$/.test(s))));
  for(const d of referenced) assert.ok(diagrams.has(d), `use case table refers to missing diagram ${d}`);
  for(const d of diagrams) assert.ok(referenced.has(d), `diagram ${d} is not referenced by any use case`);
});

test("S19 every requirement uses shall and has a verification; functional ones name a use case", () => {
  assert.ok(reqs.length > 0);
  for(const r of reqs){
    assert.match(r.text, /\bshall\b/, `${r.id} has no "shall"`);
    assert.match(r.ver, /^(T: |M\d|I\b)/, `${r.id} has no verification`);
    if(r.functional) assert.match(r.uc, /^\d{2}(, \d{2})*$/, `${r.id} names no use case`);
  }
});

test("S20 requirements with a percentage carry a worked example", () => {
  for(const r of reqs) if(/%/.test(r.text)) assert.match(r.text, /Example:/, `${r.id} has a percentage but no worked example`);
});
