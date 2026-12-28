# Eisenhower – working guidelines

How this project is built and changed, by a person or by an agent.
Read this before changing requirements, code or tests.

## 1. The core rule

**Every change must be verifiable.** A change is done when a check proves it, not when it looks done.
Checks are the guardrails that let agentic loops run with confidence.

## 2. The algorithm (Elon Musk)

Apply the steps **in this order**. Skipping ahead is the most common mistake:
automating or accelerating something that should have been deleted.

1. **Make the requirements less dumb.**
   Every requirement is wrong to some degree, including your own. Each requirement has an owner
   (a person, not a department) and a reason that can be stated in one sentence.
2. **Delete the part or process step.**
   If you are not adding things back in at least 10 % of the time, you are not deleting enough.
3. **Simplify.**
   Only what survived step 2. Optimising something that should not exist is wasted work.
4. **Accelerate.**
   Shorten the cycle time of what is left.
5. **Automate.**
   Last, not first.

### Applied to this project

| Step | What it means here |
|---|---|
| 1 Less dumb | Every SR-ID names its use case and a reason. A requirement nobody can justify is challenged before it is implemented. |
| 2 Delete | Before adding a feature, ask what it replaces. Removed features get a retired ID and a guard test (SR-SEC-04), so they cannot creep back. Requirements, tests and docs can be deleted too, not just code. |
| 3 Simplify | No build step, no external libraries (SR-MNT-02). Pure logic lives in `core.js`, where it can be tested without a browser. |
| 4 Accelerate | Tests run in seconds with `node --test`. Small commits, one concern each. |
| 5 Automate | CI runs every check before publishing. A manual check (M) that is done often is a candidate for a test (T). |

## 3. First-principles questions

Ask these about any design, feature or process step.

| Question | Software meaning in this project |
|---|---|
| 1. What is the first principle for this design? | What must be true for the user? For example: "my tasks are mine, in a file I own, readable by any tool". |
| 2. How simple can we make this thing? | What is the smallest version that still meets the first principle? |
| 3. Why? Why? Why? Why? Why? | Ask "why" until you hit a user need or a physical/technical constraint. If you hit "because we did it before", challenge it. |
| 4. Why does this exist? | Every file, function, setting and requirement must answer this. No answer means candidate for deletion. |
| 5. Why are these two things so far apart? | Logic and its test, a requirement and its check, data and the code that reads it: keep them close. |
| 6. Why do we need so much energy? | Software equivalent: why so much code, so many steps, so many clicks, so much network traffic? |
| 7. Why do we need this manufacturing process? | Software equivalent: why this build, pipeline, release or review step? Could it be removed or merged? |

## 4. Working method

1. **Requirement first.** Change or add the requirement in `docs/requirements.md` (ID, use case, verification) before touching code.
2. **Check second.** Write or change the test that proves the requirement. Prefer T over M, M over I.
3. **Code third.** Make the check pass with the least code.
4. **Trace.** Test names carry their ID (`C11 merge keeps …`). The traceability test fails if a requirement, a test or the coverage table disagree.
5. **Release.** Version, cache name, CHANGELOG and release notes move together; a test checks this.

### Every change runs a small V-model

Each change, however small, goes down the left side and back up the right side.
Each level on the left is verified by the level opposite it on the right.

```
 Use case (UC)            ───────────────  Manual check (M)       acceptance
   Requirement (SR)       ─────────────  Static/integration test (S)
     Design (diagrams,    ───────────  Unit test (C)
       interface desc.)
          └──────────  Code  ──────────┘
```

| Left side (specify) | File | Right side (verify) | File |
|---|---|---|---|
| Use case | `docs/requirements.md` §2 | Manual check M, browser test B | `docs/requirements.md` §6, README checklist, `tests/browser/` |
| Requirement | `docs/requirements.md` §3–4 | Static test S, browser test B | `tests/static.test.js`, `tests/browser/` |
| Design | `docs/*.drawio`, `docs/interface-description.md` | Unit test C | `tests/core.test.js` |
| Code | `core.js`, `app.js`, … | – | – |

Go down only as far as the change reaches: a pure bug fix may start at design or code, a new feature
starts at the use case. Going back up is never skipped: every level you touched on the left is
verified on the right.

### The loop (DevOps)

The V is one pass. The loop keeps passes small and frequent:

```
 plan → specify (V left) → code → verify (V right) → release → use → learn ─┐
   ↑                                                                         │
   └─────────────────────────────────────────────────────────────────────────┘
```

- **Plan:** pick one item from `BACKLOG.md`.
- **Release:** CI publishes only when every automated check passes.
- **Use / learn:** what you notice while using the app (bugs, friction, ideas) goes into `BACKLOG.md`,
  and from there into the next pass. Apply section 2 before adding it.

### Branches

```
 main     ── live app (GitHub Pages) ────────────────────●──────────
                                                         ↑ release PR, decided together
 develop  ── integration, tested on localhost ───●───●───┘
                                                 ↑   ↑ PR, CI green
 feature/<topic> ── one change, one V pass ──────┘───┘
```

| Branch | Starts from | Goes into | Purpose |
|---|---|---|---|
| `feature/<topic>` | `develop` | `develop` by PR | One change, one V pass. Short-lived, deleted after merge. |
| `develop` | `main` (once) | `main` by release PR | Collects features and tests them together before they go live. |
| `main` | – | – | The live app. Only `main` is published. |

Rules:

- Nobody pushes to `develop` or `main` directly; every change arrives by pull request.
- A PR into `develop` needs a green CI run (unit, static and browser tests).
- A release PR from `develop` into `main` additionally needs the manual checks (M) on localhost,
  PC and phone, and is merged only after a joint decision. The release PR raises the version and
  carries the CHANGELOG entry.
- After a release, `develop` is brought level with `main` again before the next feature starts.
- `develop` is **not** published. There is no preview on GitHub Pages: all GitHub Pages sites of one
  account share a browser origin, so a preview would share storage with the live app and could
  write into the real task file.

### Testing on localhost

`localhost` is a secure context: file access and the service worker work as on HTTPS, and it is a
separate origin, so test data never mixes with the live app.

| Where | How | What runs |
|---|---|---|
| CI (every PR) | GitHub Actions starts a local web server and runs the tests against it | unit tests (C), static tests (S), browser tests (B) |
| PC | `python -m http.server 8000`, open `http://localhost:8000` | same automated tests locally, plus manual checks (M) |
| Phone | USB debugging on, `chrome://inspect` on the PC → Port forwarding `8000 → localhost:8000`, open `http://localhost:8000` on the phone | manual checks (M) on a real touch screen |

- **Browser tests (B)** use Playwright with headless Chromium. They drive the real UI: add, edit,
  finish, undo, drag and drop, long press, the split handle, filters, archive, dialogs. They close the
  biggest gap of the unit tests, which never execute `app.js`.
- Browser tests use a temporary test file and never a real task file.
- Do not test over the PC's LAN address (`http://192.168.…`): it is not a secure context, so file
  access and the service worker are switched off and a different app is tested.
- Things a headless browser cannot do (the system file picker, a real phone, real touch) stay
  manual checks (M). Each M check is a candidate for a B test once it can be automated.

### Documentation stays current

Documentation is part of the change, not a follow-up. A change whose docs are out of date is not done.

Enforced by tests where possible, so drift fails the build:

| Drift | Caught by |
|---|---|
| Requirement, test and coverage table disagree | traceability test |
| Diagram labels refer to unknown IDs, or an ID has no diagram it claims | diagram label test |
| README checklist and M-IDs in `requirements.md` §6 differ | traceability test |
| Version, cache name, CHANGELOG, release notes differ | static test |
| Deployed file list, service worker list and README file table differ | static test |

What a test cannot catch (wording, whether a diagram still shows the real flow) is checked in review:
the reviewer reads the changed docs, not only the changed code.

### Every failure becomes a check

When something goes wrong, at any handoff of the V and by anyone (person or agent), the fix is not
done until a countermeasure makes the same or a similar failure impossible or less likely.

Choose the highest level that is feasible:

| Level | Countermeasure | Example |
|---|---|---|
| 1 Eliminate | Make the failure impossible by structure | Delete the field, enforce the format |
| 2 Prevent | An automated check fails (C, S, B or a lint test on docs) | Workflow test: only `main` is published |
| 3 Detect | Manual check (M) or review item | Checklist entry |
| 4 Document | Line in these guidelines or in `docs/learnings.md` | Only if 1–3 are not possible; say why |

Checks belong at every handoff, not only at the code:

| Handoff | Typical check |
|---|---|
| Conversation → requirement | Numeric requirements carry a worked example with concrete values |
| Use case → requirement | Every SR has a use case, a verification type and a "shall" |
| Requirement → design | Diagram labels refer only to existing IDs |
| Design → code → test | Traceability test |
| Code → release | Static and workflow tests |
| Release → use | Manual checks on localhost before the release PR |

Every failure is recorded in `docs/learnings.md` with the handoff where it arose and its countermeasure.
Read `docs/learnings.md` before starting work.

Checks follow the algorithm too: delete a check when what it guards was deleted, or when a
higher-level countermeasure makes it redundant. Do **not** delete a check because it never fails;
regression checks are meant never to fail.

### Communication

Concise, crisp, no fluff, brutally honest. Applies to commits, PRs, docs, reviews and chat.

- Say what is wrong, risky or unverified, plainly. No softening, no praise padding.
- Mark uncertainty explicitly instead of hiding it.
- Shortest wording that is still complete.

### Pull requests and changelog

- A PR has a title only, no description.
- What changed, why, and how it was checked goes into `CHANGELOG.md` instead: one short line per PR under the
  version in progress, with the PR number. Written in the same PR, so the changelog is always current.
- No tool footers or advertising lines ("Generated with …") and no tool trailers (`Co-Authored-By: <tool>`,
  session links) in commits or PRs.

### Rules for agents

- Read `docs/learnings.md` before starting work.
- Before declaring something impossible, try the documented path (L-006).
- When you notice a failure, record it in `docs/learnings.md` and add its countermeasure.
- See every new test fail once: break the code it guards, run it, restore (L-007).
- No assertion may pass when the thing it checks is missing: no defaults like `?? 0` that already satisfy it, and tolerances tighter than the fault to catch (L-015).
- Do not mark work done while any test fails.
- Do not weaken, skip or delete a test to make it pass. If a test is wrong, change the requirement first and say so.
- Retired IDs are never reused.
- State assumptions explicitly. When a requirement is ambiguous, ask instead of guessing.
- Prefer deleting over adding (section 2, step 2).

### Definition of done

- [ ] The V was walked: every level touched on the left is verified on the right.
- [ ] Requirement exists or was updated, with verification type.
- [ ] Docs touched by the change are updated (requirements, diagrams, interface description, README).
- [ ] All tests pass locally and in CI (C, S and B).
- [ ] Traceability test passes.
- [ ] Manual checks (M) affected by the change were run, or are listed as open.
- [ ] CHANGELOG entry written.

## 5. Principle backlog

Principles to evaluate later. Move one into sections 2–4 only when it changes how we work.

| # | Principle | Source | Status |
|---|---|---|---|
| 1 |  |  | open |
