# VERIFICATION_REPORT — Bunny Melt (Route 2b Stage 2 hero asset)

**Runtime checks: 55/55 pass.** The fur-fringe gate passes at **p95 = 5–6 device px
on desktop (1280×800)** and **5 px on the phone viewport**, against the ≥3 px
target. The mandatory tight face close-up exists at both viewports.
**Budgets: 18 scene draw calls at rest (22 with both accessories + hearts), 6 of
them the bunny; 79,062 unique scene triangles; 71,488 bunny triangles; GLB
2,387,836 bytes.**
**Rig contract: all 21 bone names and all 10 clip names preserved, no clip re-authored.**
**Visual critic: round 2 FAIL at major, 6.2/10 — the gate did not reach PASS at
minor inside the authorised two rounds. F1 (nose/mouth) and F2 (feeding
interpenetration) are fixed; F3 (muzzle proportions) improved but still open;
two majors remain (a pale muzzle artefact and undersized eyes). Details in §6.**
**Deployed to <https://colinstephens93.github.io/bunny-pet/>.**

---

## 1. What changed in Stage 2

- `public/bunny_lop.glb` replaced with the Stage 2 build: **2,387,836 bytes**,
  SHA-256 `1f64f61a4cfe420c6122457d9ea59e0c69de84e846371ef03e7e1dc49cf72d5b`,
  meshopt-compressed (`EXT_meshopt_compression`).
- **Merged 12-layer fur-shell pass** (`tools/blender/assemble.py`): after the
  body is skinned, twelve copies are displaced along their normals by
  `h_i = 0.0085 × ((i+1)/12)^1.35` with a 15 % gravity droop, joined inner→outer
  into **one mesh**, and given `TEXCOORD_1.x = i/11`. The base body stays
  opaque. At runtime the material patch (`src/bunny.ts`) uses the `uv1`
  attribute for the layer coordinate, a per-cell strand-length taper and a
  grazing-angle mask, so the stack is a **single blended draw** at the
  silhouette rather than twelve translucent body copies.
- **LOD ladder**: 12 layers within 1.32 m of the bunny centre, 8 up to 2.15 m,
  6 beyond, with 0.1 m hysteresis and a short fade on a switch; the close-up
  shots use 12, normal play 8, the pulled-back phone start 6.
- **Crisper nose/mouth**: the Stage 1 baked normal-map "nose" rendered as a
  light funnel under the key light, so Stage 2 adds a dark flat nose-leather
  pad (24 tris), a dark inner-mouth slot (24 tris) that scales open during
  feeding, and a lower, fuller muzzle with soft cheek mounds. The raised
  mouth/philtrum normal relief was removed; the mouth is a dark albedo line plus
  the slot. The catchlight meshes were removed (the reference has no catchlight).
- **Ears**: the drape now flares just below the crown, bows outward, and the
  last 15–20 % curls forward/inward to a narrower tip; the inner face is
  darkened. Ear sway amplitudes were increased.
- **Feeding**: the carrot is held diagonally at the mouth corner, moves in on
  each bite, shrinks in three eased steps, and the mouth slot/head dip react.
  The old in-place hard scale steps and the in-muzzle anchor are gone.
- **Fringe tint**: the shell texture is the baked root→tip tint darkened to
  under-fur, so the outline is no longer lighter than the coat.
- `art/fur/*.png` is the new source art; the asset is reproducible from
  `tools/blender/` (`build_bunny.py` → `bake_maps.py` → `assemble.py`).

### The Stage 1 triangle correction

The Stage 1 report's **10,924** headline was an arithmetic error. The Stage 1
asset was always **9,100 triangles** = 5,200 body cage + 2×1,920 eyes + 2×30
catchlights. The figure has been corrected in `BUILD_SPEC.md`, `README.md`,
`verification/visual-critic-stage1-round1.md` and this report.
Stage 2 sums exactly:

| Part | Triangles |
|---|---:|
| Body cage | 5,200 |
| 12-layer merged shell | 62,400 (12 × 5,200) |
| Eye meshes | 3,840 (2 × 1,920) |
| Nose leather | 24 |
| Inner-mouth slot | 24 |
| **Total** | **71,488** |

The 2×30 catchlights were removed in Stage 2 as part of the eye correction.

## 2. Measured against the reference

Reference: `tools/measure_reference.py` / `verification/reference/reference-measurements.json`.
Rendered close-up colour was measured on `capture-desktop-facetight.png` with the
same saturated-fur mask: build median **#975E31** vs reference **#955D32** —
effectively exact. The critic independently confirmed the colour match in both
rounds.

| Property | Reference | Built |
|---|---|---|
| Fur median | #955D32 | #975E31 (rendered) |
| Silhouette fringe | 2–6 px clusters | p95 5–6 device px (desktop), 5 (phone) |
| Eye line | ~27–30 % down from the crown | 70.6 % of height (≈29 % down) |
| Eye size | ≈2.8–3.2 % of bunny width | **1.9 %** (critic M2, still open) |
| Nose height | 0.542 from the crown | 0.626 (critic: overshot) |
| Eye→nose | 0.228 of height | 0.287 (was 0.098 in Stage 1) |
| Fur grain | 2–3 px directional | 8–12 px crescent relief (critic m4, still open) |

### Budgets

| Budget | Limit | Measured |
|---|---|---|
| Bunny triangles | ≤ 80,000 | **71,488** (breakdown above) |
| Bunny draw calls | ≤ 10 | **6** (body, shell, 2 eyes, nose, mouth) |
| Scene draw calls at rest | ≤ 24 | **18** |
| Scene draw calls, both accessories + hearts | ≤ 24 | **22** |
| Scene triangles | ≤ 120,000 | **79,062** |
| Rendered triangles | — | 69,622 (includes the shadow pass) |
| GLB size | ≤ 2.5 MB | **2,387,836 B (2.277 MiB)** |
| GPU texture memory | mid phone | 10,485,760 B (10 MiB, no mips counted) |
| Frame time 1280×800 DPR1 | avg ≤ 16.7, p99 ≤ 25 | avg **16.65**, p99 **16.9** |
| Frame time 390×844 DPR2 | avg ≤ 16.7, p99 ≤ 25 | avg **16.66**, p99 **16.9** |

## 3. The fringe gate

`verification/fringe.cjs` isolates the bunny against a keyed flat background,
builds a foreground mask from the corner-sampled background colour, and for
every row measures the distance from the first foreground pixel to the start of
an 8-pixel solid run, taking the 95th percentile in device pixels.

| Viewport | p95 | median | samples | gate |
|---|---:|---:|---:|---|
| desktop 1280×800 DPR1 | **5–6 px** | 0 | 1,502 | **PASS** (≥3) |
| phone 390×844 DPR2 | **5 px** | 0 | 2,530 | recorded (not gated) |

The desktop number varies by one pixel between runs (alpha-edge coverage);
both runs pass. `verification/fringe-report.json` holds the latest standalone
run (6 desktop / 5 phone); `verification/runtime-report.json` holds the
in-process run (5 / 5).

## 4. Harness state

`npm run verify` → **55/55**. Everything from §8–9 passes: hooks, clips, rig
21/21 bones and 10/10 clips, squish ≤ 0.94, contentment ≥ 60, eyes ≥ 0.9, Melt
in/out, four reactions, feeding, dress-up, camera, persistence, both
frame-time viewports, draw-call/triangle caps, no console errors.

Stage 2-specific checks that pass:
- Fur shell is **one primitive**, 62,400 tris, carrying `TEXCOORD_1`.
- Fur shell material uses **alphaMode BLEND**.
- Bunny totals exactly **71,488** tris and **6** draws.
- Fur LOD draws **12** layers at the desktop close-up and **8** in the default
  framing (the pulled-back phone start correctly uses 6).
- `TEXCOORD_1` survives the meshopt compression (no export prune).
- Ear tips stay above the cushion through Melt; blink still closes the eyes.

`npm run capture` → 10 shots, 3 clips (+ bite sheet), 0 errors.
`node verification/fringe.cjs` → desktop PASS, phone PASS.

## 5. Phone-class frame check

**No physical handset was attached to this workstation** (no adb/USB device, no
Android SDK), so the plan's "real mid-range Android if available" condition was
not met. To avoid claiming a device run that did not happen, I ran a
phone-class proxy instead — the real game at 390×844 DPR2, a 4× CPU throttle,
and a 2.25×-pixel fill-rate stress profile, plus a forced 12-layer close-up:

| Profile | start avg / p99 | close avg / p99 | 12-layer close avg / p99 | LOD | verdict |
|---|---:|---:|---:|---|---|
| 390×844 DPR2 | 16.68 / 16.9 | 16.69 / 16.9 | 16.66 / 16.9 | 6/8/12 | PASS |
| + 4× CPU throttle | 16.70 / 16.9 | 16.64 / 16.9 | 16.64 / 16.9 | 6/8/12 | PASS |
| 585×1266 DPR2 + 4× CPU (2.25× pixels) | 16.67 / 16.8 | 16.67 / 16.9 | 16.63 / 16.8 | 6/8/12 | PASS |

Report: `verification/device-report.json` (`physicalDevice: false`). This is a
strong fill-rate/CPU proxy, **not** a certified real-device result; a true
mid-range Android run remains the only way to close that item.

## 6. Visual critic

A fresh independent critic (not the builder) reviewed the new stills, the four
clips/sheets and the reference at native resolution and 3–10× crops. It did not
read the builder's other critic reports. Max two rounds.

- **Round 1: FAIL (major).** Overall **5.6/10** (appeal 5.0, fur 6.0, ear life
  4.5, room 6.5, UI 7.5). Three majors: the nose/mouth read as a pale plastic
  funnel + engraved goblet; the carrot intersected the muzzle with no visible
  bite; the muzzle was compressed (eye→nose 0.098 of height vs 0.228).
  Report: `verification/visual-critic-stage2-round1.md`.
- **Round 2: FAIL (major).** Overall **6.2/10**, up +0.6. **No blockers.**
  Scores: appeal 5.5, fur 6.5, ear life 6.0, room 6.5, UI 7.5.
  Report: `verification/visual-critic-stage2-round2.md`.
  - **F1 nose/mouth: FIXED** — the funnel, hole vertex, philtrum bevel and
    goblet-base mouth are gone; value structure is dark-on-fur.
  - **F2 feeding: FIXED** for the interpenetration and no-bite defects — the
    carrot stays in front, the mouth slot widens, the head moves. Residual
    minor: still under-animated at gameplay distance.
  - **F3 muzzle proportions: IMPROVED, STILL OPEN** — eye→nose is now 0.287
    (reference 0.228), but the critic judges the muzzle pad/cheek volume has not
    arrived, so the head still reads as a smooth egg.
  - **Two remaining majors:** (M1) a hard-edged pale "paper fold" artefact
    between the nose and mouth, likely the hard-masked muzzle bake; (M2) eyes
    ≈1.9 % of bunny width vs the reference's ≈3 %, so the close-up reads as
    pinpricks and the face as plush-bear.
  - Minors: feeding still reads as food hovering in; nose/mouth are two
    unconnected ellipses; phone close-up crops both ears; coat interior is
    crepe/suede rather than directional fuzz; ear is a flat panel in 3/4; room
    value separation and paws unchanged.

**The gate did not reach PASS at minor, and both authorised rounds are spent.**
This is the honest endpoint: the two remaining majors are named, evidenced and
independently judged, and they are the next round's work. Per BUILD_SPEC's DONE
WHEN, the result is reported rather than claimed as a pass.

## 7. What is still not done (round 3 candidates)

1. **Remove the pale muzzle artefact** (critic M1) — the highest impact per
   hour; it is a hard-masked bake/geometry edge between nose and mouth.
2. **Restore eye scale** to ≈3 % of bunny width (≈1.45× current) and add a fur
   overhang/socket rim (M2); add the muzzle pad/philtrum volume that makes the
   face a rabbit Y rather than two holes (F3 residual).
3. **Coat frequency**: bake a finer, directional 2–3 px grain and reduce the
   shadow-side crepe relief (m4).
4. **Feeding read**: a visible jaw/cheek squash and a carrot out-and-back along
   the mouth axis (m1).
5. **Phone close-up framing**: pull back to ~1.45 m so the ear tips fit (m3).
6. **Paws/toe valleys, contact AO, room value separation** (m6/m7).

## 8. Environment

- Machine: HP OmniBook X Laptop 17-dd0xxx, Intel Core Ultra 7 256V, RTX 4050
  Laptop, 15.7 GB RAM, Windows 11 `10.0.26200`.
- Browser: Playwright Chromium 158.
- Runtime: Three.js 0.187, TypeScript 5.9, Vite 7.3.
- Asset tooling: Blender **5.2.3 LTS** headless (`tools/blender/*.py`),
  meshopt compression via the Blender glTF exporter.
- GLB hash pinned by `verification/verify-runtime.cjs` and
  `verification/deploy-check.cjs`: `1f64f61a…72d5b`.

---

*The v2/Stage 1 history remains in git. Stage 1's true total was 9,100
triangles, not the 10,924 printed in the Stage 1 report.*
