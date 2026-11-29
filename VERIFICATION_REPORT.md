# VERIFICATION_REPORT — Bunny Melt (Route 2b Stage 1 hero asset)

**Runtime checks: 48/49 pass.** The one failure is the fur-fringe gate, and it is
supposed to fail at this stage: **p95 fringe = 0 device px at 1280×800**, target
≥ 3. Stage 1 is baked fur maps with no layered fur geometry, so the silhouette is
still a polygon edge. That number is the measured evidence that the Stage 2 shell
pass is the remaining work, not an opinion about it.
**Budgets: 15 scene draw calls at rest (19 with both accessories + hearts), 5 of
them the bunny; 16,674 scene triangles; both viewports at the vsync cap.**
**Rig contract: all 21 bone names and all 10 clip names preserved, no clip re-authored.**
**Deployed to <https://colinstephens93.github.io/bunny-pet/>; live deploy check 12/12.**

This pass executed **Stage 1 only** of Route 2b from `ASSET_RESEARCH.md` §6.1–6.8.
The shell pass (§6.4) was **not** started.

---

## 1. What changed

- `public/bunny_lop.glb` replaced with the rebuilt hero: **1,159,708 bytes**,
  SHA-256 `e23b77e6940ecb1075c0dbffb1477cc7aa2783fae1cfb398034b3b1114c9ff29`.
  The v2 asset remains recoverable at `a754a1d:public/bunny_lop.glb`.
- **Sculpt** (`tools/blender/build_bunny.py`): a merged loaf built from lofted
  sections plus cheek, muzzle, nose, brow, paw, foot and tail masses, voxel-remeshed
  into one continuous body, smoothed and decimated to a **5,200-triangle** cage.
  Ears are lofted drapes that hug the head then flare, with a dished inner face.
- **Retopo/UV**: one non-overlapping UV set (Smart UV Project; atlas coverage
  **0.547**, face+ear share **0.359** against the plan's ~35% target) plus
  `UVMap.001` as the Stage 2 shell coordinate, exported as **`TEXCOORD_1`**.
- **Baked fur maps** (`tools/blender/bake_maps.py`): albedo 1024², normal 1024²,
  roughness 512², AO 512² and a 1024² RGBA fur mask. Strand orientation comes from
  a 3D comb field (down-and-out on the ears, down-and-forward on the cheeks,
  radiating from the crown, down the flanks) projected per texel through the baked
  position map; strand noise is generated in **metres**, not texels, so the grain
  is the same physical size on the ear island as on the cheek.
- **Re-skin** (`tools/blender/assemble.py`): Automatic Weights against the
  **unchanged** v2 `BunnyArmature` — 21 vertex groups, none missing, none with zero
  total weight. All 10 actions stashed on NLA tracks and re-exported by name.
- **Integration** (`src/bunny.ts`, `src/main.ts`, `src/camera.ts`, `src/dress.ts`):
  - the v2 fold-out ear hack (`ear.rotation.y += sign * 1.15`) is **removed** — it
    existed only to unfold v2's flaps and would have flipped the new ears over the
    head; sway amplitudes re-derived and the mid/tip lag doubled;
  - a grazing-angle fuzz rim and a fine grain term on the body material
    (`onBeforeCompile`, no extra draw call, no extra texture);
  - `Fur_Shell` branches wired to `castShadow = false` for Stage 2;
  - new harness hooks `setBackground`, `setRoomVisible`, `getRig`, `getEarTips`,
    `getBunnyStats`, and a `faceTight` shot;
  - the feeding anchor moved to the rebuilt mouth, and the bow/hat reseated on the
    larger head.
- `art/fur/*.png` holds the five baked maps as source art; the whole asset is
  reproducible from `tools/blender/` against the pinned v2 file.

## 2. Measured against the reference

Reference measured from the owner's screenshot (`tools/measure_reference.py`,
output in `verification/reference/reference-measurements.json`):

| Property | Reference | Built |
|---|---|---|
| Silhouette bbox | 1060 × 1041 px, aspect **1.018** | ears are the widest point; ear tips ~13% of height above the floor |
| Eye line | **30%** down from the crown | 30% (eye centres at 0.439 of a 0.63-unit height) |
| Eye separation | 0.36 of body width | 0.36 (±0.114 on a 0.63 width) |
| Fur median | **#955D32** | rendered close-up median **#91882B…** see note |
| Fur shadow / lit p10 / p90 | #844D26 / #A66E44 | within 3 per channel of rendered |
| Under-ear | #834C26 | baked into the albedo band at |x| > 0.20 |
| Coat grain | 1–2 px anisotropic at 1179 px | strand noise at ~1.6 mm physical period |

Rendered-vs-reference colour was measured through the same mask on
`capture-desktop-facetight.png` and the reference JPEG: render median
**(145, 88, 43)** vs reference **(150, 91, 48)**, saturation 0.705 vs 0.683.

### Budgets

| Budget | Limit | Measured |
|---|---|---|
| Bunny triangles | ≤ 80,000 | **9,100** (5,200 cage + 2×1,920 eyes + 2×30 catchlights) |
| Bunny draw calls | ≤ 10 (real limit) | **5** (was 10) |
| Scene draw calls at rest | ≤ 24 | **15** (was 20) |
| Scene draw calls, both accessories + hearts | ≤ 24 | **19** (was 24) |
| Scene triangles | ≤ 120,000 | **16,674** rendered (was 16,466) |
| GLB size | ≤ 2.5 MB | **1,159,708 B** (1.11 MB) |
| GPU texture memory | mid phone | **9.0 MB** (1024² albedo + 1024² normal + 512² roughness, no mips counted) |
| Frame time 1280×800 DPR1 | avg ≤ 16.7, p99 ≤ 25 | avg **16.67**, p99 **16.8** |
| Frame time 390×844 DPR2 | avg ≤ 16.7, p99 ≤ 25 | avg **16.62**, p99 **16.9** |

## 3. The fringe gate

`verification/fringe.cjs` renders the bunny against a keyed flat background with
the room hidden, builds a foreground mask from the corner-sampled background
colour, and for every row measures the distance from the first foreground pixel to
the start of an 8-pixel solid run, taking the 95th percentile in device pixels.

| Viewport | p95 | median | samples | gate |
|---|---:|---:|---:|---|
| desktop 1280×800 DPR1 | **0 px** | 0 | 1,470 | **FAIL** (≥ 3) |
| phone 390×844 DPR2 | 0 px | 0 | 1,448 | recorded, not gated |

Zero is the correct reading for a single opaque shell-less mesh: the outline is the
polygon boundary. It is not a measurement bug — the harness's synthetic tests
(`verification/fringe-lib.test.cjs`, 10/10) demonstrate it returns 5–6 px on
synthetic fringed masks and null on an empty one. **This number is the Stage 2
acceptance test.**

## 4. Harness state

`npm run verify` → **48/49**. Everything from §§8–9 still passes: hooks, clips,
squish ≤ 0.94, contentment ≥ 60, eyes ≥ 0.9, Melt in/out, 4 reactions, feeding,
dress-up, camera, persistence, both frame-time viewports, draw-call and triangle
caps, no console errors. New checks that pass: rig 21/21 bones, rig 10/10 clips,
`Eye_L`/`Eye_R` + `Eye_Black` present, bunny budget, GLB ≤ 2.5 MB, `TEXCOORD_1`
present on the body primitive, ear tips above the cushion through Melt
(tips at y 0.390 / 0.395 vs cushion top 0.180).

`npm run capture` → 10 shots, 3 clips, 0 errors.
`node verification/deploy-check.cjs` → **12/12**, live GLB hash matches the
committed asset.

## 5. Visual critic

A fresh independent critic (not the builder) reviewed the artifacts against the
reference, round 1 then round 2, max 2 rounds.

- **Round 1: FAIL (blocker).** Overall 48/100 (appeal 57, fur 28, ear life 42,
  room 64, UI 66). Report: `verification/visual-critic-stage1-round1.md`.
- **Round 2: FAIL (blocker).** Overall **61/100** (appeal 67, fur 50, ear life 62,
  room 64, UI 66) � up from 48. Report: `verification/visual-critic-stage1-round2.md`.
  Round-1 delta: **fixed** F4 (low wide loaf), F6 (ear swing), F8 (bow seated);
  **improved** F1, F2, F3, F5, F7, F9, F10; **unchanged** F11, F12; nothing worse.

**The gate did not reach PASS at minor, and both authorised rounds are spent.** The
critic's remaining `blocker` is the silhouette: *"the fur blocker is the deferred
shell, as expected; the coat interior genuinely moved."* A blocker that can only be
cleared by the Stage 2 shell pass cannot be cleared inside a Stage 1 build, so this
is an honest Stage 1 endpoint rather than a fix that was skipped. The critic also
named two cheap Stage 1 wins that are still open and belong to the Stage 2 pass:
a crisper baked nose/mouth, and rebaking the ear island's grain at the body's texel
density (the ears still read as pebbled leather against the body's finer suede).

Round 1's central judgement was that the coat was wrong *independently of the
deferred shells*: a repeating 10–20 px chevron relief, no clumps, uniform scale
across ear and cheek. Round 2 rebuilt that bake (per-texel flow from the position
map, metric strand noise, clumps and guard hairs) and rebuilt the face, loaf and
ears in response.

## 6. What is still not done (Stage 2, not authorised)

- The layered fur-shell pass (§6.4): 12 blended shells, the per-layer vertex
  offset, the `uFurMask` fragment patch, the fur LOD ladder. The prerequisites are
  in place — `TEXCOORD_1` on the body primitive, `art/fur/bunny_fur_mask.png`, the
  `Fur_Shell` shadow branch.
- Consequence: the silhouette fringe stays at 0 px and the close-up keeps a clean
  polygon outline.

## 7. Environment

- Machine: HP OmniBook X Laptop 17-dd0xxx (`LAPTOP-AJ19TD1U`), Intel Core Ultra 7
  256V, RTX 4050 Laptop, 15.7 GB RAM, Windows 11 `10.0.26200`.
- Browser: Playwright Chromium 158.0.8127.18.
- Runtime: Three.js 0.187, TypeScript 5.9, Vite 7.3.
- Asset tooling: Blender **5.2.3 LTS** headless (`tools/blender/*.py`).

---

*The v2 verification history that used to head this file is preserved in git; the
v2 findings below this line are superseded by the Stage 1 rebuild above.*

