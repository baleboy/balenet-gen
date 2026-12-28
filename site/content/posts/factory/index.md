---
title:  Late to the party: how I built a tiny software factory
date:  2026-12-20
topics: ai, devlog
draft: true
---

"Late to the party" could be the title of this blog, or at least its own subsection. Everyone and their mother are creating (or at least talking about) software factories right now, and I am no exception.

Any article about software factories will tell you that it's not a new idea, and I can testify: back in the early 2000s I was working for Nokia and the software teams were renamed "software factories". Considering how Nokia ended up, someone might rething whether this is a good idea or not, but time will tell.

In short, a software factory is a system (an "agentic loop") where requirements enter one end, and shippable software comes out of the other. The "human in the loop" is only involved in answering questions and checking the finished product, but doesn't look at code or anything else related to it. How is it different from vibe coding, you may ask? In vibe coding you start from a vague idea and iterate delegating all the decision to the agent. A software factory is more structured (in fact its input looks like a software project from the 80s), with well defined functional and non-functional requirements upfront as well as architectural principles, coding guidelines and anything else that describe the finished product on a functional and technincal level.

To test this concept, I decided to use it to create the "ultimate pizza app", something I've tried to do for many years but never managed.

## Phase 1: Discovery

A software factory needs a detailed spec, so the first step is getting one. This is actually the hardest part, and frankly once you have the spec everything else becomes easy, whether you are using a software factory or just prompting the agent one change at a time. This is something I've noticed at work as well, where we can now build anything in a fraction of the time it used to take, but figuring out what to build is still slow.

This discovery step doesn't seem to be considered part of a software factory, but it is the one I was most interested about so I tried to automate it as well. I'm not an experienced product manager nor a designer, but in my experience during discovery you try to figure out the right problem to solve, see whether that problem is solved already by someone else, do some design exploration and finally define what to build. 

Eventually this resulted in three skills that turn an idea into something a factory can build:

1. **discovery-brief.** An interview with the user, plus background research on similar apps. The output is a one-page `brief.md`
2. **discovery-variants.** Parallel agents each build a different rough, clickable prototype, a separate critic agent reviews them, and the user picks and mixes. This took three rounds (`rounds/01–03`, variants a to d, each with a `critique.md`).
3. **discovery-handoff.** The chosen variants are merged into one reference prototype, and the build documents are extracted from it:
   - `spec.md`: the behaviour, about 140 KB. Every user change is marked "(changed by the user, date)", and guesses are marked "(assumption)".
   - `build.md`: the stack, the test hooks the app must expose, the slice order, and what "done" means.
   - `design/`: `design.md` and `tokens.json`.
   - `prototype.html`: the visual reference.
   - **`scenarios/`: 39 end-to-end user stories that the builder never sees.** These are the holdout set.

## Factories are expensive

## Factories are "slow"

## The idea

AI agents build an iOS app ("Pizza planner") in a loop. A human sets the direction and settles disputes, but writes no code and doesn't review any. The app is judged only by what it does when it runs: it gets built, tested and driven on a simulator. Nobody reads the code to decide whether it's good.

It runs in two phases: **discovery**, which decides what to build, and **the factory**, which builds it in slices.

## Phase 1: Discovery (`discovery/pizza-planner/`)

Three skills turn an idea into something a factory can build:

1. **discovery-brief.** An interview with the user, plus background research on similar apps. The output is a one-page `brief.md` (started 2026-11-14).
2. **discovery-variants.** Parallel agents each build a different rough, clickable prototype, a separate critic agent reviews them, and the user picks and mixes. This took three rounds (`rounds/01–03`, variants a to d, each with a `critique.md`).
3. **discovery-handoff.** The chosen variants are merged into one reference prototype, and the build documents are extracted from it:
   - `spec.md`: the behaviour, about 140 KB. Every user change is marked "(changed by the user, date)", and guesses are marked "(assumption)".
   - `build.md`: the stack, the test hooks the app must expose, the slice order, and what "done" means.
   - `design/`: `design.md` and `tokens.json`.
   - `prototype.html`: the visual reference.
   - **`scenarios/`: 39 end-to-end user stories that the builder never sees.** These are the holdout set.

## Phase 2: The factory (`factory/`)

### The roles

| Role | Model | Can see | Job |
|---|---|---|---|
| **Orchestrator** | the main session | everything except the product code | Follows `orchestrator.md`, a runbook. Fills in prompts, runs the loop, keeps state, talks to the user. |
| **Builder** | Fable (the most capable model) | only its repo and its copy of the inputs | Writes the code, its unit tests, `NOTES.md` (its memory between runs) and `INTERFACE.md` (the contract with the judges). |
| **Scorer** | Sonnet | scenarios, spec, `INTERFACE.md`, never the code | Writes XCUITests from the scenarios and drives the real app on a wiped simulator. |
| **UX reviewer** | Opus | design, prototype, the running app | Compares screenshots with the design, measuring pixel margins in Python. |
| **Usability reviewer** | | the running app only | Tries to get real tasks done, as someone who has never seen the app. |

The models are tiered on purpose: the strongest model goes where quality matters most (the code), and cheaper ones go where the judgement is narrow.

### The loop, one slice at a time

1. **Build.** The builder gets a prompt made from `roles/builder.md`, holding the slice and any findings from the last attempt.
2. **Gate** (`gate.sh`). Build plus unit tests, with no model involved. Pass or fail is decided by the build tools, not by an agent's opinion.
3. **Score** (`run-scorer.sh`). Wipe the simulator, build in Debug (the test hooks exist only there), install, then run the scorer's UI tests.
4. **Pass:** stop and wait for the user to try the app. **Fail:** feed the findings back and retry, up to 3 attempts before escalating to the user.

Two kinds of scoring run:

- **Fix pass:** only the scenarios that touch the area that changed.
- **Full run:** every scenario of every slice built so far, as a regression check. It's required on a slice's first attempt, on any change to the dough maths, the schedule or stored data, and before a slice is closed.

All of the loop's state is in `state.json`, so a fresh session can say "run the factory" and pick up exactly where the last one stopped.

### Keeping the holdout secret

This is the core of the design. If the builder could see the tests, it would build to the tests.

- The scorer writes two files. `scorer-private.md`, for the user and orchestrator, names scenarios. `feedback.md`, for the builder, describes only what was observed and the **spec section** it breaks. It never names a scenario or copies its steps.
- The orchestrator runs a **leak check** on `feedback.md` before it goes to the builder.
- The scorer's tests live in `factory/scorer/Tests/`, outside the product repo, so the builder can't stumble on them.
- If a scenario and the spec disagree, the case goes to the user and never to the builder.

### Other rules in the runbook

- **The orchestrator never reads or fixes the product code.** Fixing it would hide what the builder can't do.
- **Departures must be declared.** When design, spec and constraints conflict (say, a sticky header at the largest text size), the builder may depart only in the smallest way and must list it. Even a declared departure stays a defect until the user accepts it.
- **The gate beats the report.** A builder's report says what it believes; the gate says what's true.
- **Disk is a real constraint.** Result bundles are hundreds of MB, so every run cleans up after itself.

### The monitor (`factory/monitor/`)

A small Python server (`python3 factory/monitor/monitor.py`, at http://127.0.0.1:8765) with an isometric "factory floor" view. It polls `state.json`, the run folders and the agents' transcripts. It shows the builder's actions live but reduces the scorer's to generic words, so the monitor can't leak the holdout either. The orchestrator starts it automatically if it isn't running.

## Where it stands

- **Slices built:** 1 to 4e (dough maths, sessions, rating, my pizzas and doughs, extra ingredients, pre-ferments, the dough editor), then 7 (Plan a bake, done before 5 and 6 at the user's request), and now 8 (drafts, moving steps, common steps).
- **Size:** about 30 run folders, 27 product commits, about 21,500 lines of Swift, 37 scorer test files.

## Lessons for the post

**The human's job changed.** The user is now:

- a product tester on a real iPhone
- a tie-breaker for disputes
- the source of spec changes, each dated and marked in the spec

They're not a code reviewer. Most attempts after the first in a slice are fix passes driven by the user's testing, not by failed scenarios.

**Tests can be lenient without anyone noticing.** The schedule was showing "until Sat 15:13" under a Saturday heading. Scenarios 01 and 16 expect the time without the day, yet the scorer passed them because its tests never checked that line exactly. A holdout is only as strict as the tests written from it.

**Isolation is by instruction, not enforcement.** The agents could technically read any file. The design depends on prompts and on keeping files apart, which is worth saying honestly.

**Looks need their own judge.** Accessibility frames can't see a squiggle that's too short or a label with uneven padding. That's why there's a UX reviewer that measures pixels, and it was itself calibrated against bugs the user had found by eye.

**Spec drift is managed in the open.** The spec is a living document with dated user changes, and there's a separate `ideas.md` for "later" so ideas don't creep into the current slice.

## References

Here are some articles I read while writing this post:

https://addyosmani.com/blog/software-factories/
https://jonathannen.com/principles-of-loop-engineering/