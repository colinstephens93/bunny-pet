# VERIFICATION_REPORT — Bunny Melt (Final Gameplay-Distance & Close-Up Visual Pass)

**Runtime checks: 55/55 pass.** The fur-fringe gate passes at **p95 = 4 device px
on desktop** (1280×800) and **5 px on the phone viewport** (in-harness 4 / 4),
clearing the ≥3 px floor. Both mandatory views — the new **default phone gameplay
framing** (`verification/shots/capture-phone-gameplay.png`, portrait Safari
393×630 DPR 2, HUD visible, no accessories) and the **tight face close-up** at
both viewports (`capture-desktop-facetight.png`, `capture-phone-facetight.png`) —
are captured and compared side-by-side against Reference B
(`comparison-phone-gameplay.png`, `comparison-face-closeup.png`).
**Budgets: 18 scene draw calls at rest (22 with both accessories + hearts), 6 of
them the bunny; 80,422 unique scene triangles (74,774 rendered); 72,848 bunny
triangles; GLB 2,207,176 bytes (2.105 MiB).** **Rig contract: all 21 bone names
and all 10 clip names preserved, no clip re-authored.** **Deployed to
<https://colinstephens93.github.io/bunny-pet/>; live deploy check 12/12.**

---

## 1. What the final visual pass changed

Prior rounds (1–4) fixed shell count, fringe metrics, button-nose removal and
raw eye pixel count in close-up, but at default phone gameplay distance
(Screenshot A) the bunny still read as a small squat grey-tan sphere loaf with
slit eyes, an upside-down `┴` bracket mouth, round floating pebble paws, and
6-layer LOD drop-off. This final pass closed that gameplay-distance gap across
geometry, 3D fur bake, shaders, cushion seating, and portrait camera framing
without touching any frozen contract:

- **`public/bunny_lop.glb`** rebuilt via `tools/blender/`
  (`build_bunny.py` → `bake_maps.py` → `assemble.py`):
  **2,207,176 bytes (2.105 MiB)**, SHA-256
  `3c1e6be0b1bc2bf58e03ec2be81dcf759838746c0d83d62061e5b4cabb3921c3`,
  meshopt-compressed (`EXT_meshopt_compression`). Prior Round 4 GLB remains
  intact in git history (`a77da76`).
- **1. Upright Holland Lop posture & proportions (`build_bunny.py`).**
  Replaced the wide `0.52 m` potato loaf with a three-tier upright sitting
  Holland Lop (`HEIGHT = 0.640 m`): rounded crown flowing into a narrower
  brow/eye-socket contour (`half_x = 0.130 m` at `z = 0.455`), flaring into low
  plush cheeks (`half_x = 0.182 m` at `z = 0.340`, **+40 % mesh flare**,
  **+32.2 % screen-space face flare** from 342 px at the eye line to 452 px at
  the cheek line) overhanging a tucked collar (`z = 0.292`) and a pear-shaped
  upright chest/belly.
- **2. Visibly alive eyes & soft forked-`Y` muzzle (`build_bunny.py`, `src/bunny.ts`).**
  Symmetrically seated glossy dark eyes (`eye_radii` 0.0162 × 0.0335 × 0.0258 m,
  **34 × 55 px** on both left and right in `desktop-facetight`) with a ~4–5 px
  feathered outer/bottom edge, deep espresso core, subtle warm lower-iris
  crescent, and crisp upper-front wet catchlight (peak luma 216) that survives
  phone gameplay zoom. `Eye_Lid_L/R` now track `eyesClosed` scale + fade so
  blinks and `Melt` close into clean sleepy slits with zero leftover oval ring.
  The upside-down `┴` + dark parenthesis ring was replaced by a soft parted-fur
  forked `Y` nose/philtrum with subtle rosy nostril warmth over two proud
  whisker pads; `mouthWorld` sits cleanly at the outer lip (`(0, 0.324, -0.238)`)
  so carrot bites never clip the muzzle.
- **3. Warm orange-brown 3D LIC coat & lighter chest (`bake_maps.py`, `assemble.py`, `src/bunny.ts`).**
  Removed Round 4's `[1.20, 1.10, 1.55]` blue-channel boost and UV-Jacobian
  triangle-seam noise, replacing them with **pure 3D Line Integral Convolution
  (3D LIC)** multi-scale combed fur (`2.1 mm` strands, `4.2 mm` tufts, `7.5 mm`
  locks) + seamless conformal front-face/chest UV parameterization (`coverage =
  0.627`). Baked a rich warm russet-ginger crown/cheek coat (`#B4682E` /
  `#C06D32` rendered) transitioning into a lighter warm cream-apricot chest and
  belly (`#B9773C` rendered). Disabled self-shadow map mismatch between
  `Fur_Shell` and `Fur_Coat` while keeping full bunny shadow casting onto the
  cushion and room.
- **4. Four-toed front paws & cushion seating (`build_bunny.py`, `src/main.ts`, `src/room.ts`).**
  Sculpted flat-planted front legs and 4-toed front paws (3 distinct toe clefts
  in geometry, bake AO, and shader) together in front (`x = ±0.066 m`), flanked
  by low tucked 3-toed hind feet (`x = ±0.160 m`). Seated soles 11 mm into the
  curved cushion surface with warm per-vertex contact AO under body, paws, and
  inter-leg cleft (smoothing out the sphere-pole gingham pinwheel, 0 extra draw
  calls).
- **5. Wide crown-draped ears & isolated Melt skinning (`build_bunny.py`, `assemble.py`).**
  Topologically separate quad-lofted wide lop ears (`2 × 520` tris joined with
  the `4,160`-tri body for the exact `5,200`-tri `BunnyBody` cage) drape cleanly
  from the crown with a rosy-peach inner-ear blush (`#DC826C`) visible along the
  inner edge and during `Melt`, with isolated `Ear → Ear_Mid → Ear_Tip` skin
  weights so `Melt` splays the ears with zero flank stretching.
- **6. Adaptive portrait phone framing (`src/camera.ts`, `verification/capture.cjs`).**
  Adapted portrait `start` radius smoothly to `camera.aspect`
  (`clamp(0.312 / tanHalfH, 1.64, 2.10)`) so full-bleed `390×844` keeps `radius
  = 2.10 m` (`≥ 1.7 m` gate and `< 2.15 m` → **8 fur shell layers** instead of
  dropping to 6!) and mobile Safari with browser bars (`393×630`, `aspect =
  0.624`) frames at `radius = 1.64 m` (**61.3 %** vertical fill, matching
  Reference B). Added `capture-phone-gameplay.png` to `verification/capture.cjs`.

### Triangle / draw breakdown

| Part | Triangles |
|---|---:|
| Body + wide lop ears cage (`4,160 + 2 × 520`) | 5,200 |
| 12-layer merged shell (`12 × 5,200`) | 62,400 |
| Eye meshes (`2 × 1,920`) | 3,840 |
| Fur lid hoods (`2 × 704`) | 1,408 |
| **Total** | **72,848** |

The bunny remains **6 draws** (body, merged shell, 2 eyes, 2 lid hoods) and
**4 materials** (`Fur_Coat`, `Fur_Shell`, `Eye_Black`, `Lid_Fur`).

---

## 2. Measured against Reference B & Screenshot A

 Side-by-side composites:
- `verification/shots/comparison-phone-gameplay.png` (Before A vs After Phone Gameplay vs Reference B)
- `verification/shots/comparison-face-closeup.png` (Desktop & Phone Tight Face Close-Ups vs Reference B)

| Property | Before (Screenshot A) | Reference B (GameRush) | Final Pass (Measured) |
|---|---|---|---|
| Phone gameplay posture (H / torso W) | ~0.96 (wide squat sphere loaf) | ~1.51 (upright sit) | **1.54** (`773 / 503 px`, upright 3-tier sit) |
| Phone gameplay height fill | ~39 % of viewport H | ~60 % of viewport H | **61.3 %** (`773 / 1260 px` at 393×630 DPR 2) |
| Phone start shell LOD | 6 layers (distance 2.50 m) | — | **8 layers** (`r = 2.10 m` at 390×844, `1.64 m` Safari) |
| Screen-space cheek flare (eye → cheek) | −2.2 % (narrowed downward) | Wider low plush cheeks | **+32.2 %** (`342 px → 452 px` between ear creases) |
| Crown / cheek coat median | Washed grey-tan (blue-boosted) | `#9A5727` warm orange-brown | **`#B4682E` phone / `#B26830` crown / `#C06D32` cheek** |
| Chest / belly coat median | Same dark mud-brown as head | Lighter warm buff-cream | **`#B9773C` phone / `#B9763A` desktop** (distinctly lighter than russet flanks) |
| Silhouette fur fringe | p95 5 px | 2–6 px soft clusters | **p95 = 4 px desktop, 5 px phone** (in-harness 4 / 4; ≥3 PASS) |
| Eyes (desktop `faceTight`) | Featureless matte slits + lid ring on blink | Dark glossy almond + catchlight | **34 × 55 px** both eyes, catchlight luma **216**, feathered rim, clean slit close |
| Nose / mouth | Upside-down `┴` + dark parenthesis ring | Soft parted-fur forked `Y` | **Forked `Y` parted fur + rosy nostril warmth** over twin whisker pads |
| Front paws & seating | 4 round pebbles floating above white dots | 4-toed paws together, planted | **4-toed flat-planted front paws** (3 clefts) + tucked hind feet + cushion contact AO |
| Ears | Narrow stiff paddles, flank-stretched in Melt | Wide crown drapes + inner blush | **Wide crown drapes**, rosy-peach inner blush, zero Melt flank stretch |

### Honest trade-offs within frozen constraints

1. **Shell-fur silhouette vs hair-card tips**: Within the frozen `72,848`-triangle /
   `6`-draw merged 12-shell architecture (`BunnyFurMesh`), individual protruding
   multi-millimetre guard hairs on ear tips are represented as soft `4–5 px`
   multi-scale shell clusters rather than true alpha-card hair strands (adding
   dedicated hair-card passes would break the frozen primitive/draw contract).
2. **Phone `faceTight` ear-tip crop (`390×844`)**: Keeping `shellLod = 12`
   close-up detail on the ultra-narrow `0.462` aspect viewport frames the head,
   cheeks, chest, and paws tightly (`r = 1.40 m`) so the outermost ear tips
   lightly graze the side borders, whereas both `phone-gameplay` (`393×630`) and
   `desktop-facetight` (`1280×800`) keep both ear drapes inside the frame.

### Budgets

| Budget | Limit | Measured |
|---|---|---|
| Bunny triangles | ≤ 80,000 | **72,848** |
| Bunny draw calls | ≤ 10 | **6** (body, shell, 2 eyes, 2 lid hoods) |
| Scene draw calls at rest | ≤ 24 | **18** |
| Scene draw calls, both accessories + hearts | ≤ 24 | **22** |
| Scene triangles | ≤ 120,000 | **80,422** unique / **74,774** rendered |
| GLB size | ≤ 2.5 MiB (2,621,440 B) | **2,207,176 B (2.105 MiB)** |
| GPU texture memory | mid phone | 10,485,760 B (10 MiB, no mips counted) |
| Frame time 1280×800 DPR1 | avg ≤ 16.7, p99 ≤ 25 | avg **16.63 ms**, p99 **16.9 ms** |
| Frame time 390×844 DPR2 | avg ≤ 16.7, p99 ≤ 25 | avg **16.62 ms**, p99 **16.9 ms** |

---

## 3. The fringe gate

`verification/fringe.cjs` isolates the bunny against a keyed flat background and
measures the 95th-percentile silhouette fringe thickness in device pixels:

| Viewport | p95 | median | samples | gate |
|---|---:|---:|---:|---|
| desktop 1280×800 DPR1 | **4 px** | 0 | 1,568 | **PASS** (≥3) |
| phone 390×844 DPR2 | **5 px** (in-harness 4) | 0 | 2,356 | recorded (not gated) |

---

## 4. Harness & capture state

- `node verification/verify-runtime.cjs` → **55/55 PASS** (`verification/runtime-report.json`).
- `node verification/fringe.cjs` → desktop **PASS** (`p95 = 4 px`), phone **PASS** (`p95 = 5 px`).
- `node verification/capture.cjs` → **11 shots** (10 standard + mandatory `capture-phone-gameplay.png`), **3 clips** (+ carrot bite sheet), **0 errors**.
- `node verification/phone-check.cjs` → **3/3 profiles PASS** with **8-layer** start LOD (`lod 8/8/12`):

| Profile | start avg / p99 | close avg / p99 | 12-layer close avg / p99 | LOD | verdict |
|---|---:|---:|---:|---|---|
| 390×844 DPR2 | 16.65 / 16.9 | 16.66 / 16.8 | 16.66 / 16.8 | 8/8/12 | PASS |
| + 4× CPU throttle | 16.67 / 16.8 | 16.63 / 16.8 | 16.64 / 16.8 | 8/8/12 | PASS |
| 585×1266 DPR2 + 4× CPU (2.25× pixels) | 16.67 / 16.8 | 16.67 / 16.9 | 16.65 / 16.9 | 8/8/12 | PASS |

---

## 5. Environment & Deploy

- Machine: HP OmniBook X Laptop 17-dd0xxx, Intel Core Ultra 7 256V, RTX 4050 Laptop, 15.7 GB RAM, Windows 11 `10.0.26200`.
- Browser: Playwright Chromium 158.
- Runtime: Three.js 0.187, TypeScript 5.9, Vite 7.3.
- Asset tooling: Blender **5.2.3 LTS** headless (`tools/blender/*.py`), meshopt compression.
- Pinned GLB SHA-256: `3c1e6be0b1bc2bf58e03ec2be81dcf759838746c0d83d62061e5b4cabb3921c3`.
- Live URL: <https://colinstephens93.github.io/bunny-pet/> (`node verification/deploy-check.cjs` → **12/12 PASS**).
