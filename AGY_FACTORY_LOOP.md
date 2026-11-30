# Bunny Melt — AGY Factory Loop

Standing instructions for iterating on Bunny Melt with Antigravity (AGY) as the
builder, the owner as product owner, and Buckley as auditor on request.
Drop this file in the repo root and tell AGY to read it at the start of every
session, or paste the master prompt (bottom) once per session.

## Roles

- **Owner** — plays the game on his phone, gives feedback, approves scope,
  is the final visual gate. His phone screenshot outranks every harness shot.
- **AGY** — the factory floor. One feedback round = one scoped edit, verified
  and deployed, with a closing summary. Never expands scope on its own.
- **Buckley** — audits closing summaries on request: verifies the live GLB,
  the arithmetic, and the comparison shots. Not in the loop unless invited.

## The feedback slip (owner fills one per round)

```
FEEDBACK ROUND
Screenshot: (attach — phone gameplay framing preferred)
What I see: (plain words — what looks wrong or off)
What I want: (plain words — the change, as specific or loose as you like)
Don't touch: (anything that's currently right; optional)
```

Rules for AGY on receiving a slip:

1. **Intake echo first.** Before editing anything, reply with: your reading of
   the feedback, the exact files/areas you will touch, and what you will NOT
   touch. The owner approves with one word ("go") or corrects you. No edits
   before the go.
2. **One slip, one edit.** If the fix reveals a second problem, note it in the
   closing summary as a candidate for the next slip — do not fix it in this
   round.
3. **Verify, deploy, summarise** (below). Then stop.

## Frozen contracts (every round)

- 21 bone names and 10 clip names unchanged — the game code depends on them.
- Runtime harness 55/55, fringe gate p95 ≥ 3 px (desktop and phone).
- Budgets: bunny ≤ 80,000 triangles, ≤ 10 draw calls; scene ≤ 120,000
  triangles, ≤ 24 draw calls worst case; GLB ≤ 2.5 MiB.
- Every triangle total reported as a breakdown that sums to the headline.
- The previous GLB stays recoverable in git history (never force-push over it).
- Deploy only through the existing GitHub Pages workflow; live checks 12/12.

## Judging standard

- Primary: the default phone gameplay framing (portrait, no accessories) —
  the new mandatory `phone-gameplay` capture — compared against the owner's
  latest phone screenshot and the GameRush reference.
- Secondary: the tight face close-up.
- A round succeeds when the owner's named complaint is measurably or visibly
  addressed at gameplay distance. Report FAIL plainly when it isn't; a
  builder-reported pass is not a pass.

## Closing summary format (every round)

- What changed, per file, in plain words.
- The slip's complaint: fixed / improved / not achieved — with the evidence
  (measurement or side-by-side shot).
- Measured numbers: harness, fringe, triangles (breakdown), draw calls,
  GLB size + SHA-256, frame times, deploy checks.
- The comparison composite: before / after / reference at phone gameplay
  framing.
- Anything noticed but not touched, as candidates for the next slip.

## Master prompt (paste once per AGY session)

```
Read AGY_FACTORY_LOOP.md in this repo root and follow it for this session.
You are the builder; I am the product owner. Work one feedback slip at a
time: echo your scope back to me and wait for my "go" before editing,
verify against the frozen contracts, deploy via the existing workflow,
and end with the closing summary in the format the loop file specifies.
My phone screenshot is the primary judging standard.
```
