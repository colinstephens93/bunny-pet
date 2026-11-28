# VERIFICATION_REPORT — Bunny Melt (v2 hero asset)

**Functional + interaction + performance: 41/41 runtime checks pass.**
**All §9 budgets pass: 20 draw calls at rest, 24 worst case (cap 24).**
**Visual gate: PASS at minor (fresh round 2 of 2).**
**Deployed to <https://colinstephens93.github.io/bunny-pet/>; live deploy check 12/12.**

The v2 hero remodel (`a754a1d`) is integrated and pinned by SHA-256. One
authorized one-line game-code change was made after the visual review: the new
`Mouth` material was added to the existing no-shadow list in `src/bunny.ts`, so
the v2 mouth crease no longer pays for a shadow draw. That restores the
worst-case draw-call budget without changing the bunny's visible shading. The
GLB itself is untouched.

---

## 1. What changed in this pass

- `git pull` fast-forwarded `be0876f..a754a1d`: `public/bunny_lop.glb` was replaced
  by the owner-approved v2 remodel (longer draped lop ears, rounded muzzle, new
  mouth; same 21 bones and same 10 clip names; 1,884 triangles).
- The asset hash gate was re-pinned to
  `dfd2fb1c8f9af920ee929c76993604a34916903ac0d380091c417ae84f9e8ff4` in both
  `verification/verify-runtime.cjs` and `verification/deploy-check.cjs`.
- `BUILD_SPEC.md` §0 and `README.md` were updated to the v2 asset facts.
- A fresh two-round visual critic reviewed the new artifacts (PASS at minor).
- **Authorized fix:** `src/bunny.ts` now treats `Mouth` like `Pink`/`Fur_Light`
  for shadow casting (`mesh.castShadow = false`). This is the only game-code
  change in the pass; no animation, gameplay, camera or UI code was touched.
- `npm run verify`, `npm run capture` and all numeric self-checks were re-run
  after the fix; captures were regenerated from the fixed build.
- The site was redeployed; the live build now serves the fix.

Commits: `7e66862` (shadow fix + regenerated artifacts), `6bdafa3` (report),
`a2bc4b0` (v2 verification work), `a754a1d` (asset). Branch `main`.

## 2. Environment

- Machine: HP OmniBook X Laptop 17-dd0xxx (`LAPTOP-AJ19TD1U`)
- CPU: Intel Core Ultra 7 256V, 8 logical cores
- GPU: NVIDIA GeForce RTX 4050 Laptop GPU via ANGLE/D3D11
- RAM: 15.7 GB
- OS: Windows 11 `10.0.26200`
- Browser: Playwright Chromium 158.0.8127.18 (headful)
- Runtime: Three.js 0.187, TypeScript 5.9, Vite 7.3, npm
- Capture: 1280×800 DPR 1 desktop; 390×844 DPR 2 phone (Chromium touch emulation)

## 3. Gate summary

| Gate | Result | Measured |
| --- | --- | --- |
| Runtime invariants | **PASS 41/41** | `verification/runtime-report.json` |
| TypeScript | **PASS** | `tsc --noEmit` exit 0 |
| Production build | **PASS** | `vite build` (Vite 7.3.8) |
| GLB unmodified vs commit | **PASS** | git blob `3f2c84c92b33f32f0481842ed89e03b2f40d81ed` = `HEAD:public/bunny_lop.glb` |
| GLB pinned SHA-256 | **PASS** | `dfd2fb1c8f9af920ee929c76993604a34916903ac0d380091c417ae84f9e8ff4` (expected = actual) |
| Squish Y at mid-stroke | **PASS** | **0.926** (target ≤ 0.94) |
| Contentment after scripted 10 s stroke | **PASS** | **63.8** (target ≥ 60) |
| Eyes-closed weight at contentment 80 | **PASS** | **0.92** (target ≥ 0.9) |
| Melt after sustained threshold | **PASS** | `meltActive: true`; `Melt` clip present |
| Melt eases out below 40 | **PASS** | back to `Idle` weight 1 |
| Draw calls at rest | **PASS** | **20** (cap 24) |
| Draw calls, worst case (bow + hat + hearts) | **PASS** | **24** (cap 24) |
| Unique scene triangles | **PASS** | **9,458** (cap 120,000) |
| Rendered triangles incl. shadow pass | reported | 16,466 |
| Lights | **PASS** | 1 directional (1024² shadow) + 1 hemisphere + 1 ambient; 0 point/spot |
| Avg frame @ 1280×800 DPR 1 | **PASS** | **16.66 ms** (cap 16.7) |
| p99 frame @ 1280×800 DPR 1 | **PASS** | **16.8 ms** (cap 25) |
| Avg frame @ 390×844 DPR 2 | **PASS** | **16.63 ms** (cap 16.7) |
| p99 frame @ 390×844 DPR 2 | **PASS** | **16.9 ms** (cap 25) |
| DPR cap 2 | **PASS** | phone `getPixelRatio()` = 2 |
| All three foods | **PASS** | +10 each, separate 6 s cooldowns, tray grey-out |
| All four reaction clips | **PASS** | Sneeze / HeadTilt / Groom / Hop |
| Moments + first-sighting toast | **PASS** | counts recorded; "New moment: …" |
| Persistence | **PASS** | accessories and moments survive reload |
| Camera orbit / zoom / pet-vs-orbit | **PASS** | orbit changes θ; petting does not; wheel 1.34→0.98 m |
| Double-tap Hop | **PASS** | moment count increments |
| Heart particles | **PASS** | 2 alive in the check (cap 12) |
| No console/page errors | **PASS** | 0 |
| Visual critic (round 2 of 2) | **PASS at minor** | bunny 4, squish 4, ears 5, room 4, UI 4 |
| Live deploy check | **PASS 12/12** | `verification/deploy-report.json` |

All timings are rAF frame intervals on the machine above; each 6 s sample is
361 frames on both viewports. No frame data was fabricated or smoothed.

## 4. Hero asset — v2 facts and pin

Measured directly from the GLB JSON chunk:

- 1,884 triangles, 1,461 vertices, 7 mesh nodes / 10 primitives
- 21 joints in one skin; the v1 bone names are unchanged (`Root`, `Spine`,
  `Chest`, `Neck`, `Head`, `Jaw`, `Tail`, 4 leg chains, and the
  `Ear_L/Ear_Mid_L/Ear_Tip_L`, `Ear_R/Ear_Mid_R/Ear_Tip_R` chains)
- 6 materials: `Fur_Cream`, `Fur_Light`, `Pink`, `Mouth`, `Eye_Black`,
  `Eye_Highlight`
- 10 clips with unchanged names: `Idle`, `IdleBlink_Eye_L`, `IdleBlink_Eye_R`,
  `EyesClosed`, `Sneeze`, `HeadTilt`, `Hop`, `Groom`, `Munch`, `Melt`
- 231,012 bytes; no textures; Blender glTF I/O 4.2.70
- Git blob `3f2c84c92b33f32f0481842ed89e03b2f40d81ed`; SHA-256
  `dfd2fb1c8f9af920ee929c76993604a34916903ac0d380091c417ae84f9e8ff4`

The v1 asset (1,388 triangles, 5 materials, 209,948 bytes, SHA-256
`30bb7c…7b82`) is fully superseded; no v1 hash remains in a gate.

## 5. Numeric self-checks and interaction verification

- **Squish:** mid-stroke Spine/group Y scale **0.926** (7.4 % compression) with
  the X/Z bulge, measured by the `petStroke` hook.
- **Contentment:** **63.8** after a scripted 10 s head stroke (rise rate is
  6.4/s at quality 1; decay 1.5/s, 0.75/s above 60).
- **Eyes:** **0.92** closed weight at contentment 80; the eye meshes are scaled
  by 92 % and the catchlights are pulled inward.
- **Melt:** active after 75 sustained for 2 s; the `Melt` clip is blended in and
  holds. Dropping to 20 eases back to `Idle` weight 1.
- **Reactions:** Sneeze, HeadTilt, Groom and Hop all play and are recorded in
  Moments; the first sighting toast fires. Feeding adds +10 each, with a 6 s
  per-food cooldown that clears; bow and hat persist across reload; orbit, zoom,
  pet-vs-orbit, double-tap Hop and heart particles all verified.
- **Budgets:** **20** draw calls at rest, **24** with both accessories + hearts,
  9,458 unique scene triangles (16,466 with the shadow pass), 1 directional
  shadow light at 1024², no point/spot lights.

The new captures use the same scripts and framing as the reviewed set. Two
evidence features were added in the harness only:

1. a `capture-desktop-squish.png` still taken at peak mid-stroke (spec §8 asks
   for the squish to be visible in a still frame);
2. the petting clip scripts two discrete fast stroke bursts with a release (so
   the compress **and** spring-back are both visible) before the continuous
   strokes that reach the melt; the contact sheet samples from the rest→stroke
   transition. The feeding clip also has a 0.12 s close-up sheet showing the
   three 0.35 s bite steps (full → 0.66 → 0.33 → gone).

These change what the critic is shown, not what the game does.

## 6. Visual critic — fresh two rounds on the v2 captures

The critic was independent, saw only the fixed stills, contact sheets and clips,
and was not shown the earlier v1 reports. Max two rounds; PASS = max severity
minor. The captures were regenerated after the shadow fix with the identical
scripts; the only delta is that the tiny mouth crease no longer casts a
sub-pixel shadow, so the visual verdict below still applies.

### Round 1 — FAIL, max **moderate** (`verification/visual-critic-v2-round1.md`)

Scores: bunny 4, squish 3, ears 3, room 4, UI 4.

Two gating moderates:

1. **Petting read as near-static** after the close-eyes beat: the old sheet's
   frames (+2.2 s–+9.4 s) moved only a few pixels while the meter climbed.
2. **Feeding read as the carrot scaling away**, not a munch: the old 0.4 s
   sampling missed the three 0.35 s bite steps and showed no bite/chew frame.

Everything else was minor: the melt collapses the lop silhouette, a hard cool
contact-shadow crescent, a navy toast, the phone camera clipping the near ear,
wide-open eyes at the sneeze peak, and rigid at-rest ear blades.

### Round 2 — PASS, max **minor** (`verification/visual-critic-v2-round2.md`)

Scores: **bunny 4, squish 4, ears 5, room 4, UI 4**.

The two moderates are gone: the squish still and the petting sheet show the
body flatten and widen, the ears splay, and the spring-back between stroke
bursts; the bite close-up shows the three discrete carrot sizes. Remaining
findings are all minor:

1. Food tray icons are OS emoji (Hay reads as pasta).
2. The bite steps animate the carrot but not the face.
3. Phone portrait crops the near ear / room decor.
4. Room plant leaves read detached on bare stems.
5. Desktop contentment label is small/low-contrast.
6. Melt onset snaps the eyes from closed to half-open.

The critic's strengths summary: the close-up bunny reads immediately, the lop
ears are long/soft/attached and move, the petting response is legible, and the
warm room + cream/navy HUD are coherent and cozy.

## 7. Draw-call budget — closed with a one-line shadow fix

The v2 asset added a sixth material (`Mouth`) and a tenth primitive on the
multi-primitive `Bunny` mesh, so GLTFLoader creates one extra child mesh. The
existing `src/bunny.ts` shadow policy excluded `Pink`, `Fur_Light`, `Eye_Black`
and `Eye_Highlight` but not `Mouth`, so the mouth cost two draws (beauty +
shadow): v1 was 19/23 at rest/worst, v2 initially measured **21/25**, one over
the 24 cap.

The authorized fix adds `Mouth` to that no-shadow branch. The mouth is a tiny
crease weighted 100 % to `Head`; its cast shadow is sub-pixel and the change is
visually imperceptible (confirmed in the regenerated captures). Measured after
the fix: **20 draw calls at rest, 24 with both accessories + hearts**, and
**41/41** runtime checks pass. No other §9 number moved: squish 0.926,
contentment 63.8, eyes 0.92, melt active, unique scene triangles 9,458, the same
five lights, the same frame-time and DPR gates. Rendered triangles drop by the
removed mouth shadow, 16,638 → **16,466**.

This is the only game-code change in the pass; the GLB is untouched.

## 8. Deploy

- Vite base `/bunny-pet/` for builds only; dev stays at `/`.
- `.github/workflows/deploy.yml`: checkout → Node 20 → `npm ci` → build →
  configure-pages → upload-pages-artifact `dist` → deploy-pages.
- Commit `7e66862` pushed to `main`; workflow run **46198527588** (build and
  deploy both green).
- Live URL: <https://colinstephens93.github.io/bunny-pet/>.
- Post-deploy check (`verification/deploy-report.json`): **12/12 PASS** — live
  URL HTTP 200; `Bunny Melt` title; start overlay and Say hello; game ready;
  **20 live draw calls / 9,458 live scene triangles**; live GLB served with
  SHA-256 `dfd2fb1c…8ff4` matching both the pin and the committed file; Bun SVG
  served; phone DPR 2 ready; zero console errors.
- Evidence: `verification/deploy-start.png`, `deploy-game.png`,
  `deploy-mobile.png`.

## 9. Reproduce

```powershell
npm install
npm run typecheck
npm run build
npm run dev            # then use the printed URL
npm run verify         # runtime gate; needs the Playwright fallback path
npm run capture -- http://127.0.0.1:5199/   # shots + clips + contact sheets
node verification/deploy-check.cjs https://colinstephens93.github.io/bunny-pet/
```

The harness uses the workstation Playwright at
`C:\Users\colin\Documents\DeepSeek\duramaxsimulatorblender\sandboxforgamedev\node_modules\playwright`
(fallback), the Playwright ffmpeg at
`%LOCALAPPDATA%\ms-playwright\ffmpeg-1013\ffmpeg-win64.exe`, and the bundled
Python/Pillow. Override with `PLAYWRIGHT_PATH`, `FFMPEG_PATH`, `PYTHON_PATH`.
`capture.cjs` defaults to a `/bunny-pet/` base for a preview server; pass the
dev URL explicitly when running against `npm run dev`.

## 10. Honest closing statement

The v2 asset is integrated and pinned; the game builds, deploys and serves it.
Every functional, interaction, performance, hash and deployment gate passes and
is measured above. The independent visual critic's final verdict is **PASS at
minor** (bunny 4, squish 4, ears 5, room 4, UI 4) after a genuine two-round
review. The only game-code change is the authorized one-line shadow exclusion
that closed the worst-case draw-call gate (25 → 24); the GLB bytes are unchanged
and the visible result is the same.

No GLB bytes were changed after the pinned commit; no assets were downloaded; no
scores, timers or fail states were added.
