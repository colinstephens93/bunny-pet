# VERIFICATION_REPORT — Bunny Melt (Route 2b Stage 2 hero asset)

**Runtime checks: 55/55 pass.** The fur-fringe gate passes at **p95 = 5 device px
on desktop** (1280×800; the in-harness run recorded 6) and **5 px on the phone
viewport**, against the ≥3 px floor. The mandatory tight face close-up exists at
both viewports. **Budgets: 18 scene draw calls at rest (22 with both accessories +
hearts), 6 of them the bunny; 80,422 unique scene triangles (74,774 rendered);
72,848 bunny triangles; GLB 2,468,064 bytes.** **Rig contract: all 21 bone names
and all 10 clip names preserved, no clip re-authored.** **Visual critic: round 4
(the final authorised round) FAIL at major, 6.5/10** — the fur muzzle rebuild
passes (M2), but eye integration (M1) and pad/cheek legibility (M3) are partial.
**Deployed to <https://colinstephens93.github.io/bunny-pet/>; live deploy check
12/12.** Full critic report: `verification/visual-critic-stage2-round4.md`.

---

## 1. What round 4 changed

Round 4 was authorised to touch exactly three things: eye integration, the
nose/mouth rebuild, and pad/cheek legibility. The shell stack, LOD, budgets, the
21-bone / 10-clip contract and all gameplay were frozen.

- `public/bunny_lop.glb` is the Stage 2 build, refreshed by round 4:
  **2,468,064 bytes**, SHA-256
  `c1d33781d80bd7e9994f2c0508abf44503528ceca667c88c91f4061fc7673893`,
  meshopt-compressed (`EXT_meshopt_compression`).
- **Eyes.** The two 1,920-triangle beads are unchanged as separate `Eye_L` /
  `Eye_R` nodes; the blink and `EyesClosed` clips still key only their scale.
  Round 4 narrows/lengthens the bead (`eye_radii` 0.0100 × 0.0390 × 0.0225 m;
  14° almond tilt) and adds **two 704-triangle fur-overhang lid hoods**
  (`Eye_Lid_L` / `Eye_Lid_R`, material `Lid_Fur`) sharing each eye's node
  transform. The hood is a real curved sheet: wide over the top, a thin rim at
  the sides/bottom, diving back into the face at its outer edge. A runtime
  `onBeforeCompile` patch feathers the hood alpha from an eye-local radius
  (wide top ramp, narrow side ramp), and a second patch feathers the bead's
  silhouette alpha over ~0.2 of its radius. The lid has no blink channels, so
  it stays put when the eye closes (see §6, M1 partial).
- **Nose/mouth.** The 24-triangle `Nose_Leather` button and the 24-triangle
  `Mouth_Inner` ellipse are deleted; there is no nose or mouth mesh. The fix is
  real geometry plus shading:
  - the head sculpt (`build_bunny.py`) now has **two shallow ellipsoidal muzzle
    lobes** (±30 mm, +10.5 mm proud) with a broad central philtrum groove and a
    shallow pad/cheek valley, plus a lateral cheek flare;
  - the `Fur_Coat` fragment shader (`src/bunny.ts`) draws a bind-pose **Y
    philtrum**, a **thin mouth line** (σ 1.7 mm, dark brown, 2–3 px) and a soft
    nose cleft — resolution-independent, no extra texture or draw;
  - the old baked pale muzzle mask / black nose / mouth paint is removed from
    `bake_maps.py`; the bake only adds broad, darkening-only pad/cheek AO.
  - Feeding still works: the mouth anchor is a Head-bone-local point, and the
    mouth line opens/thickens with the `uFaceMunch` uniform during Munch.
- **Pad/cheek and lower face.** `BODY_RINGS` was widened from the eye line down:
  half-width 0.246 m at the eye line (z 0.440) → **0.260 m** at the cheek line
  (z 0.355), a **+5.69 %** mesh flare; z 0.305 is 0.259 m. The cheek displacement
  adds a lateral term, and a broad pad/cheek valley + shader AO ring are added
  at the boundary.
- The asset is reproducible from `tools/blender/`
  (`build_bunny.py` → `bake_maps.py` → `assemble.py`).

### Triangle / draw breakdown

| Part | Triangles |
|---|---:|
| Body cage | 5,200 |
| 12-layer merged shell | 62,400 (12 × 5,200) |
| Eye meshes | 3,840 (2 × 1,920) |
| Fur lid hoods | 1,408 (2 × 704) |
| **Total** | **72,848** |

The bunny is **6 draws** (body, merged shell, 2 eyes, 2 lid hoods) and
**4 materials** (`Fur_Coat`, `Fur_Shell`, `Eye_Black`, `Lid_Fur`). The old
`Nose_Leather` / `Mouth_Inner` materials are gone.

## 2. Measured against the reference

Reference: `verification/reference/reference-bunny.jpg` at native 1179×2556.
The critic re-measured the visible reference dark eye directly at **≈31 × 71 px**
(2.9 % of the 1060 px head) because the `w_px: 383` entry in
`reference-measurements.json` is not the dark eye (it is a socket region).

| Property | Reference | Round 4 built |
|---|---|---|
| Fur median | #955D32 | #975E31 (rendered) |
| Silhouette fringe | 2–6 px clusters | p95 **5** desktop (in-harness 6), **5** phone |
| Eye dark core | ≈31 × 71 px | **31 × 56 px** both eyes (builder threshold: 32 × 66 right / 32 × 76 left incl. shadowed lid band) |
| Eye width / silhouette | ≈2.9–3.0 % | **3.10 %** (31 / 1002 px) |
| Eye aspect | 2.29 | 1.81 (front view; the reference is a 3/4 foreshortened sliver) |
| Eye top transition | ≈20 px soft gradient | **6–8 px** left / **12–20 px** right (10–90 % luminance) |
| Eye bottom/side feather | 4–5 px, 30–38 lum/px | **2 px** bottom-left (42 lum/px), **4 px** bottom-right; **1 px** outer sides (62–77 lum/px), 4 px inner sides |
| Fur overhang | fur crosses the eye | real lid hoods, 2 × 704 tris; pale rim 117–120 lum vs face ≈100; top overhang reads, side/lower edge still hard |
| Muzzle | fur-coloured two-lobed pad + forked Y + thin line | two fur lobes (86.5 / 75.4 lum vs philtrum 55.6), vertical philtrum slot, mouth line bbox 86 × 9 px (line 2–3 px, min 25.9), **no black nose/ellipse**; forked Y arms absent |
| Pad/cheek flare | 4–6 % wider at cheek line | **+5.69 % in the mesh** (0.246 → 0.260 m); **−2.2 % on screen** (650 → 636 px between ear seams); no local AO dip |
| Pad/cheek crease | local AO trough | monotonic 40–45 lum form gradient over 35–40 px; philtrum groove real, pad/cheek crease not legible |
| Eye→nose | 0.228 of height | 0.287 (0.132 / 0.46 head height); nose 0.503 from the crown |

### Budgets

| Budget | Limit | Measured |
|---|---|---|
| Bunny triangles | ≤ 80,000 | **72,848** |
| Bunny draw calls | ≤ 10 | **6** (body, shell, 2 eyes, 2 lid hoods) |
| Scene draw calls at rest | ≤ 24 | **18** |
| Scene draw calls, both accessories + hearts | ≤ 24 | **22** |
| Scene triangles | ≤ 120,000 | **80,422** unique / 74,774 rendered |
| GLB size | ≤ 2.5 MB | **2,468,064 B (2.354 MiB)** |
| GPU texture memory | mid phone | 10,485,760 B (10 MiB, no mips counted) |
| Frame time 1280×800 DPR1 | avg ≤ 16.7, p99 ≤ 25 | avg **16.67**, p99 **16.9** |
| Frame time 390×844 DPR2 | avg ≤ 16.7, p99 ≤ 25 | avg **16.63**, p99 **16.9** |

## 3. The fringe gate

`verification/fringe.cjs` isolates the bunny against a keyed flat background,
builds a foreground mask from the corner-sampled background colour, and for
every row measures the distance from the first foreground pixel to the start of
an 8-pixel solid run, taking the 95th percentile in device pixels.

| Viewport | p95 | median | samples | gate |
|---|---:|---:|---:|---|
| desktop 1280×800 DPR1 | **5 px** (in-harness run 6) | 0 | 1,498 | **PASS** (≥3) |
| phone 390×844 DPR2 | **5 px** | 0 | 2,530 | recorded (not gated) |

`verification/fringe-report.json` holds the standalone run; the in-process run
inside `runtime-report.json` recorded 6 / 5. Both clear the floor.

## 4. Harness state

`npm run verify` → **55/55**. Everything from §8–9 passes: hooks, clips, rig
21/21 bones and 10/10 clips, squish ≤ 0.94, contentment ≥ 60, eyes ≥ 0.9, Melt
in/out, four reactions, feeding, dress-up, camera, persistence, both
frame-time viewports, draw-call/triangle caps, no console errors.

Stage 2-specific checks that pass:
- Fur shell is **one primitive**, 62,400 tris, carrying `TEXCOORD_1`, `BLEND`.
- Bunny totals exactly **72,848** tris and **6** draws, 4 materials.
- `TEXCOORD_1` survives the meshopt compression.
- Fur LOD draws **12** layers at the desktop close-up, **8** in the default
  framing, **6** on the phone start.
- Eye nodes `Eye_L` / `Eye_R` and `Eye_Black` are present; `Eye_Lid_L/R` are
  present as separate lid meshes.
- Ear tips stay above the cushion through Melt; blink still closes the eyes
  (the harness gates `eyesClosedWeight >= 0.9`; measured 0.92 at contentment 80).

`npm run capture` → 10 shots, 3 clips (+ bite sheet), 0 errors.
`node verification/fringe.cjs` → desktop PASS, phone PASS.
`node verification/phone-check.cjs` → 3/3 profiles PASS (fresh run for round 4).

## 5. Phone-class frame check

**No physical handset was attached to this workstation** (no adb/USB device, no
Android SDK), so the plan's "real mid-range Android if available" condition was
not met. The phone-class proxy was re-run on the round-4 asset — the real game at
390×844 DPR2, a 4× CPU throttle and a 2.25×-pixel fill-rate stress profile, plus
a forced 12-layer close-up:

| Profile | start avg / p99 | close avg / p99 | 12-layer close avg / p99 | LOD | verdict |
|---|---:|---:|---:|---|---|
| 390×844 DPR2 | 16.64 / 16.9 | 16.66 / 16.9 | 16.66 / 16.9 | 6/8/12 | PASS |
| + 4× CPU throttle | 16.67 / 16.9 | 16.64 / 16.9 | 16.68 / 16.9 | 6/8/12 | PASS |
| 585×1266 DPR2 + 4× CPU (2.25× pixels) | 16.67 / 16.9 | 16.65 / 16.8 | 16.64 / 16.8 | 6/8/12 | PASS |

Report: `verification/device-report.json` (`physicalDevice: false`). This is a
strong fill-rate/CPU proxy, **not** a certified real-device result; a true
mid-range Android run remains the only way to close that item.

## 6. Visual critic

A fresh independent critic (not the builder) reviewed the round-4 stills, the
four clips/sheets and the reference at native resolution and 3–16× crops. It did
not read any prior `visual-critic-*` report. Report:
`verification/visual-critic-stage2-round4.md`.

- **Round 1: FAIL (major).** Overall **5.6/10**. Three majors: nose/mouth read as
  a pale plastic funnel + engraved goblet; the carrot intersected the muzzle with
  no visible bite; the muzzle was compressed (eye→nose 0.098 vs 0.228).
- **Round 2: FAIL (major).** Overall **6.2/10**. F1 nose/mouth fixed, F2 feeding
  fixed; F3 proportions improved but still open; M1 pale "paper fold" on the
  muzzle; M2 eyes 1.9 % of width. Minors: unconnected nose/mouth ellipses, phone
  close-up crops both ears, flat ear in 3/4.
- **Round 3: FAIL (major).** Overall **6.1/10**. M1 paper fold fixed (edge ratio
  2.72 → 1.53, grain continuous); eye size met (31–32 px / 3.1–3.2 %). Not met:
  button nose + detached mouth ellipse, no eye lid/fur overhang, pad/cheek
  volume not legible. This was the round that authorised round 4.
- **Round 4 (final authorised round): FAIL (major). Overall 6.5/10.**
  Scores: appeal **6.0**, fur/softness **5.5**, ear life **7.5**, room **8.0**,
  UI **8.0** (weighted 6.48 → 6.5), up from 6.1.
  - **M2 nose/mouth: PASS.** The black button and detached ellipse are gone;
    four materials, no nose/mouth meshes; two-lobed fur pad (86.5 / 75.4 lum vs
    philtrum 55.6), thin mouth line (86 × 9 px bbox, line 2–3 px, min 25.9). The
    philtrum is a vertical slot, not the reference's forked Y (note, not fail).
  - **M1 eye integration: PARTIAL.** Real lid hoods (2 × 704 tris) and a soft
    top gradient (6–8 px left / 12–20 px right) are delivered. The dark core is
    31 × 56 px = **3.10 %** of the 1002 px silhouette (inside 2.8–3.2 %). But the
    lower/outer edge is still a hard **1–2 px** cut (42–77 lum/px, vs the 46.5
    lum/px the round was meant to remove); the pale lid rim is 117–120 lum vs
    face ≈100; and because the lid has no blink channels it stays as a ~32–36 px
    oval around the closed slit (the petting clip reaches a clean 19 × 7 px slit
    at +15.4 s; the Melt still shows a 17 × 13 px socket bead inside the ring).
  - **M3 pad/cheek legibility: PARTIAL.** The mesh flare is **+5.69 %**
    (0.246 → 0.260 m, inside the 4–6 % target), but it does not read on screen:
    the visible face between the ear seams is **−2.2 %** (650 → 636 px) and the
    +14.6 % row-silhouette widening is ear splay. There is no local AO dip at
    the pad/cheek boundary — only a monotonic 40–45 lum form gradient over
    35–40 px. The philtrum groove is real; the pad/cheek crease is not.
  - Remaining findings: hard polygonal cheek seam on both cheeks (right
    ~795–845 × 560–620; left step ~420–500 × 500–600; phone ~100–260 ×
    900–1000); fixed lid ring around a closing eye; pale lid rim tone;
    featureless eye/no catchlight and eye 5.6 % vs reference 6.7 % of head width.
  - **Frozen contracts all green:** 55/55, fringe 5/5 (embedded 6/5), 18/22
    draws, 80,422 / 74,774 tris, 72,848 bunny tris / 6 draws / 4 materials,
    21 bones / 10 clips, GLB 2,468,064 B + hash, live deploy 12/12, no console
    errors.
  - **Owner answer:** it now reads rabbit rather than plush-bear, but the
    mandatory desktop face-tight is **not yet postable as the hero close-up**;
    the phone close-up is closer. One focused eye + cheek pass would get there.
    No further round is authorised, so this is the final recorded state.

## 7. What is still not done (next candidates)

1. **Eye edge + close (M1 residual, highest impact).** Feather the lower/outer
   silhouette to ~4 px; reduce the pale lid rim's specularity; key/hide the lid
   inner edge during a blink so the Melt/closed pose is a slit, not a bead
   inside a fixed oval. A tiny catchlight/iris hint is the optional appeal step.
2. **Pad/cheek legibility (M3).** Add a real 2–4 px, 8–12 lum AO dip at the
   pad↔cheek boundary, and make the 4–6 % lower-face flare visible at the
   mandatory framing (the mesh has +5.69 %, but the ears hide it). Fix the hard
   polygonal cheek seam at the same time.
3. **M2 Y (minor).** If the reference's forked Y is still wanted, add the two
   short diagonal arms at the nose; otherwise accept the vertical philtrum as a
   stylised version and update the claim.
4. **Coat frequency.** Bake a finer directional 2–3 px grain and reduce the
   shadow-side crepe relief (round-2 m4).
5. **Inner ear + ear-root seam.** A darker inner-ear surface and a softened root.
6. **Phone close-up framing.** Pull back to ~1.45 m so the ear tips fit (m3).
7. **Paws/toe valleys, contact AO, room value separation** (m6/m7).

## 8. Environment

- Machine: HP OmniBook X Laptop 17-dd0xxx, Intel Core Ultra 7 256V, RTX 4050
  Laptop, 15.7 GB RAM, Windows 11 `10.0.26200`.
- Browser: Playwright Chromium 158.
- Runtime: Three.js 0.187, TypeScript 5.9, Vite 7.3.
- Asset tooling: Blender **5.2.3 LTS** headless (`tools/blender/*.py`),
  meshopt compression via the Blender glTF exporter.
- GLB hash pinned by `verification/verify-runtime.cjs` and
  `verification/deploy-check.cjs`: `c1d33781…3893`.
- Live deploy: 12/12 at 2026-11-29T20:28:40Z, pinned/local/live GLB identical.

---

*The v2/Stage 1 history remains in git. Stage 1's true total was 9,100
triangles, not the 10,924 printed in the Stage 1 report.*
