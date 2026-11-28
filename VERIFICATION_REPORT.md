# VERIFICATION_REPORT — Bunny Melt

**Functional + performance gates: PASS (40/40 runtime checks).**
**Visual gate: FAIL at major after the maximum two critic rounds.** The two
remaining majors are properties of the supplied, frozen hero GLB (ear shape and
muzzle/face geometry). Fixing them as the critic requests would require
remodeling or regenerating `public/bunny_lop.glb`, which §0 of the spec forbids.
Everything not bound to the hero asset was fixed; those post-round fixes are
listed separately below and were not re-critiqued because the two-round cap was
spent. This is the honest outcome permitted by the spec's DONE-WHEN clause.

The game builds and deploys; the live URL is
<https://colinstephens93.github.io/bunny-pet/>.

---

## 1. Environment

- Machine: HP OmniBook X Laptop 17-dd0xxx (`LAPTOP-AJ19TD1U`)
- CPU: Intel Core Ultra 7 256V, 8 logical cores
- GPU: NVIDIA GeForce RTX 4050 Laptop GPU via ANGLE/D3D11
- RAM: 15.7 GB
- OS: Windows 11 `10.0.26200`
- Browser: Playwright Chromium 158.0.8127.18 (headful)
- Runtime: Three.js 0.187, TypeScript 5.9, Vite 7.3, npm
- Capture: 1280×800 DPR 1 desktop; 390×844 DPR 2 phone (Chromium touch emulation)

## 2. Gate summary

| Gate | Result | Measured |
| --- | --- | --- |
| Runtime invariants | **PASS 40/40** | `verification/runtime-report.json` |
| TypeScript | **PASS** | `npx tsc --noEmit` exit 0 |
| Production build | **PASS** | `npm run build` (Vite 7.3.8) |
| GLB unmodified | **PASS** | git blob `9320bc52aea566d15021451b605534e1cfd1a36d` = `HEAD:public/bunny_lop.glb`; SHA-256 `30BB7C45453B8650F4AF3BFA7686594CF462A333AB01D7AADC442B5A2C9B7B82` |
| Squish Y at mid-stroke | **PASS** | **0.926** (target ≤ 0.94) |
| Contentment after scripted 10 s stroke | **PASS** | **63.8** (target ≥ 60) |
| Eyes-closed weight at contentment 80 | **PASS** | **0.92** (target ≥ 0.9) |
| Melt after sustained threshold | **PASS** | `meltActive: true`, `Melt` clip at weight 1 |
| Melt eases out below 40 | **PASS** | back to `Idle` weight 1 |
| Draw calls at rest | **PASS** | **19** (cap 24) |
| Draw calls, worst case (bow+hat+hearts+food) | **PASS** | **24** |
| Unique scene triangles | **PASS** | **8,962** (cap 120,000) |
| Rendered triangles incl. shadow pass | reported | 15,850 |
| Lights | **PASS** | 1 directional (1024² shadow) + 1 hemisphere + 1 ambient; 0 point/spot |
| Avg frame @ 1280×800 DPR 1 | **PASS** | **16.64 ms** (cap 16.7) |
| p99 frame @ 1280×800 DPR 1 | **PASS** | **17.0 ms** (cap 25) |
| Avg frame @ 390×844 DPR 2 | **PASS** | **16.63 ms** (cap 16.7) |
| p99 frame @ 390×844 DPR 2 | **PASS** | **16.8 ms** (cap 25) |
| DPR cap 2 | **PASS** | phone `getPixelRatio()` = 2 |
| All three foods | **PASS** | +10 each, separate 6 s cooldowns, tray grey-out |
| All four reaction clips | **PASS** | Sneeze / HeadTilt / Groom / Hop |
| Moments + first-sighting toast | **PASS** | counts recorded; "New moment: …" |
| Persistence | **PASS** | accessories and moments survive reload |
| Camera orbit / zoom / pet-vs-orbit | **PASS** | orbit changes θ; petting does not; wheel 1.34→0.98 m |
| Double-tap Hop | **PASS** | moment count increments |
| Heart particles | **PASS** | 2–3 alive in the check (cap 12) |
| No console/page errors | **PASS** | 0 |

All timings are rAF frame intervals on the machine above; the 6 s samples are
361 frames at ~60 Hz each. No frame data was fabricated or smoothed.

## 3. What was built

- A single-scene cozy room corner: 16 plank boxes, two cream walls, baseboard,
  picture rail, a warm emissive window with frame/muntins/curtains, a two-tone
  rug, a gingham cushion, a potted plant, hay basket, carrot print, teacup,
  folded blanket, 42 soft round dust motes, a procedural floor light pool, warm
  directional + hemisphere/ambient light, and soft PCF shadows.
- The supplied bunny GLB loaded unmodified: 21 joints / 10 clips / 5 materials.
  Idle is the base layer; reactions crossfade; the melt is a held clip plus a
  gentle procedural settle. Squish is a spring on Spine/Chest plus a small
  whole-body settle; ear chains get lagged spring sway and a contentment droop;
  the head leans and dips toward the stroke; eyes close by direct eye-mesh scale
  (the deterministic equivalent of the `EyesClosed` layer) with the catchlights
  pulled inward; blink timer 2.5–5 s, slowed at high contentment.
- The petting loop: pointer down on the bunny starts a stroke, path speed and
  turn rate produce a 0.32–1 quality score, contentment rises at ≤6.4/s and
  decays 1.5/s (0.75/s above 60); melt at 75 sustained 2 s, held while petted or
  ≥60, eased out under 40. Drag on the room orbits, wheel/pinch zooms, double-tap
  Hop, and pointer capture is used throughout.
- Food drag with a real 3D procedural carrot/hay/strawberry, mouth-distance
  drop test, three shrinking bites, Munch, +10 contentment and 6 s per-food
  cooldowns. Dress-up bow + straw hat parented to the Head bone with persisted
  toggles. Moments panel with persisted counts and first-sighting toast.
- DOM start/loading screen with real GLB progress, exact title/subtitle/button/
  hint copy, soft HUD heart meter, pastel paw FAB, food/dress/moments panels,
  phone layout and safe-area insets.
- `?verify=1` hooks: `getState`, `setContentment`, `playReaction`, `feed`,
  `petStroke`, `getPetPath`, `setShot`, `setCamera`, `setUI`, `setPaused`,
  `step`, `setAccessory`, `getStats`, `getSceneStats`, `measureFrames`, plus a
  debug scene dump.

## 4. Harness and evidence

- `npm run verify` → `verification/verify-runtime.cjs` → `runtime-report.json`.
- `npm run capture` → `verification/capture.cjs` → fixed shots and interaction
  clips. Contact sheets are built by extracting frames with the bundled
  Playwright ffmpeg and tiling with Python/Pillow (the bundled ffmpeg has no
  `fps`/`tile` filters, so extraction is timestamped and tiled in Python).
- Fixed shots: `verification/shots/capture-desktop-{start,face,room,melt}.png`
  and `capture-phone-{start,face,room}.png`.
- Interaction clips: `verification/clips/petting-to-melt.webm` (12 s scripted
  petting to a held melt), `feeding-carrot.webm` (tray drag → Munch), and
  `sneeze.webm` (forced Sneeze), with labelled `*-sheet.png` contact sheets.
- Runtime stills: `verification/shots/runtime-squish.png`,
  `runtime-dressed.png`, `runtime-hearts.png`.

## 5. Visual critic — two rounds, both FAIL at major

### Round 1 (`verification/visual-critic-round1.md`)

`FAIL`, max severity **major**, scores bunny 3, squish 2, ears 2, room 3, UI 3.
Majors: thin flat ears / only one visible; no readable squish in the petting
clip; lopsided nose/muzzle with no mouth; muzzle destroying itself during
Munch/Sneeze with the nose floating. Moderates: detached eye highlights,
clipped wall art, harsh navy paw FAB and tiny HUD labels, square dust motes.

Fixes applied before round 2: ear roll/pose, whole-body squash + direct
speed-driven squash target, frontal face camera, headless muzzle stabilisation
(runtime filter of the broken Jaw tracks), eye catchlight containment, lower
wall art, pastel paw FAB, larger heart labels/track, soft round dust shader,
wider petting clip. A small procedural mouth crease was tried and removed
because it floated free of the muzzle.

### Round 2 (`verification/visual-critic-round2.md`)

`FAIL`, max severity **major**, scores bunny 3, squish 2, ears 1, room 3, UI 3.
Remaining majors:
1. **Ears** still read as short stiff blades/nubs, not long lop ears.
2. **Muzzle/mouth** is a faceted cream beak with no attached mouth; the
   attempted crease read as a separate brown slab.

Moderates: HUD missing in the two close-up shots (the capture script hid the UI
for those shots); melt not readable enough in the clip; ragged flank shadow and
asymmetric shut-eye slits in the melt still; carrot intersecting the muzzle;
minor catchlight placement and clipped art.

Post-round-2 low-risk polish (not re-critiqued, cap reached): HUD kept visible in
all fixed shots; catchlights drawn inside the eye; food snapped in front of the
muzzle; wall art lowered; petting clip extended to 12 s and sampled through the
held melt; visual squash raised to ~16 % combined; floating mouth overlay
removed. The ear/muzzle geometry is unchanged because the GLB is frozen.

**Why this cannot be closed without violating §0:** the critic's requested fix
is "rebuild as long, wide lop ears ... one soft rounded muzzle". The hero asset
is a single 644-vertex fur primitive whose ear flaps, muzzle and nose are
skinned into the same low-poly head; the only way to satisfy the critic is to
remodel/regenerate the asset. The spec says the asset is final and must not be
remodeled or regenerated, and this report does not do so. If the visual gate is
non-negotiable, the correct next step is to commission a replacement GLB (or
relax §0) and re-run the same harness and critic against it.

## 6. Deploy

- Vite base `/bunny-pet/` for builds only.
- `.github/workflows/deploy.yml`: checkout → Node 20 → `npm ci` → build →
  configure-pages → upload-pages-artifact `dist` → deploy-pages.
- Two commits: `72ed858` (game), `02bfebf` (deploy setup).
- Live URL: <https://colinstephens93.github.io/bunny-pet/>.
- Workflow run `46175883492`: build 18 s, deploy 9 s, both green.
- Post-deploy checks (`verification/deploy-report.json`): **11/11 PASS** — live
  URL HTTP 200; `Bunny Melt` title; start overlay and Say hello; game ready;
  19 draw calls / 8,962 scene triangles; live GLB served with SHA-256
  `30bb7c…b82` matching the committed asset; Bun SVG served; phone DPR 2 ready;
  zero console errors. Evidence: `verification/deploy-start.png`,
  `deploy-game.png`, `deploy-mobile.png`.

## 7. Reproduce

```powershell
npm install
npm run typecheck
npm run build
npm run dev            # open the printed URL
npm run verify         # numeric gate; needs the Playwright fallback path
npm run capture        # shots + clips + contact sheets
node verification/deploy-check.cjs https://colinstephens93.github.io/bunny-pet/
```

The harness uses the workstation Playwright at
`C:\Users\colin\Documents\DeepSeek\duramaxsimulatorblender\sandboxforgamedev\node_modules\playwright`
(fallback), the Playwright ffmpeg at
`%LOCALAPPDATA%\ms-playwright\ffmpeg-1013\ffmpeg-win64.exe`, and the bundled
Python/Pillow. Override with `PLAYWRIGHT_PATH`, `FFMPEG_PATH`, `PYTHON_PATH`.

## 8. Honest closing statement

Every functional, interaction, budget, performance, hash and deployment gate
passes and is measured above. The visual gate does **not** pass: after two
independent critic rounds the maximum severity is still **major**, and the
remaining majors are the frozen hero asset's ear and muzzle geometry. No GLB
bytes were changed; no assets were downloaded; no scores, timers or fail states
were added.

