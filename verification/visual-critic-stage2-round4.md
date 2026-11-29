# Visual Critic — Stage 2, Round 4 (independent)

**Reviewer:** round-4 critic (separate from the builder)
**Date:** 2026-11-29 (America/New_York)
**Project:** `C:\Users\colin\Documents\DeepSeek\bunny-pet`
**Evidence:** the final round-4 shots, clips, contact sheets, reference, and the five numeric reports listed in the brief. No prior `visual-critic-*` report was read.
**Method:** native-resolution inspection plus Pillow crops at 3–16×; luminance = Rec.709 (0.2126R + 0.7152G + 0.0722B); magenta background removed (`R>180, G<45, B>180`); edge span = 10–90 % luminance transition on a 1-D profile through the eye centre; silhouette/row widths from the fringe mask; pad/cheek cross-sections from horizontal luminance profiles. Reference eye profiles were re-measured directly from `reference-bunny.jpg` because the `w_px: 383` eye entry in `reference-measurements.json` is not the dark eye (the visible reference eye is ≈31 × 71 px on a 1060 px head, i.e. 2.9 %).

---

## 1. VERDICT

**FAIL — highest severity: major.**

The round's nose/mouth rebuild is real and evidence-backed: the black leather button and detached black mouth ellipse are gone from the asset (four materials, 48 nose/mouth triangles removed), and the face now carries a fur-coloured two-lobed pad, a philtrum groove and a genuinely thin mouth line. The eye work also added real lid geometry and a soft top gradient, so this is not the round-3 face. But the round does **not** deliver its own three-item bar. The eye is only partially integrated: the lower/outer edge is still a hard 1–2 px cut (42–77 lum/px — the same hardness as the 46.5 lum/px the round was meant to remove), and the fixed lid rim remains as a thin oval around the eye (around the closed slit in the petting/Melt frames, and around the open eye at 1:1 in the feeding close-up and phone shot), reading as a drawn/floating ring. The pad/cheek item is also only partial: the builder's own mesh measurement reports a **+5.69 %** half-width flare (0.246 → 0.260 m), so the flare exists in the asset, but the mandatory close-up does not make it legible — the visible face is **2.2 % narrower** at the cheek line, and the +14.6 % row-silhouette widening is entirely ear splay; there is also no local AO dip at the pad–cheek boundary (only a 40–45 lum monotonic form gradient). With M1 partial and M3 only partial, the three items are not genuinely delivered and PASS is not supported.

---

## 2. SCORES

| Criterion | Weight | Score (0–10) | Weighted |
|---|---:|---:|---:|
| Bunny appeal at close-up | 35 % | 6.0 | 2.10 |
| Fur / softness | 30 % | 5.5 | 1.65 |
| Ear life | 15 % | 7.5 | 1.13 |
| Room coziness | 10 % | 8.0 | 0.80 |
| UI fit | 10 % | 8.0 | 0.80 |
| **Overall** | **100 %** | | **6.48 → 6.5** |

The muzzle rebuild is the improvement that carries the score. The eye ring/hard edge and the hard cheek seam are what hold fur/softness at 5.5. Ear life, room and UI are unchanged and remain strengths.

---

## 3. FINDINGS

### 3.1 M1 — Eye integration: PARTIAL

**What was asked:** fur-overhang rim / lid ring, soft upper-lid shadow, a ~4 px feathered eye edge, and blink/Melt closes that stay clean.

**Geometry / mechanism (asset facts).** `Eye_Lid_L` and `Eye_Lid_R` are real meshes (704 triangles each, `Lid_Fur`, parented to `Head`), so the lid is not merely painted. Their local bounds extend ~16 % beyond the eye globe (0.0408 vs 0.0352 local units), producing the 2–5 px pale ridge visible above/right of each eye (lum 117–120 vs face ≈100). `EyesClosed` keys **only** `Eye_L` and `Eye_R` scale (Y → 0.0801, X/Z = 1.0); `IdleBlink_Eye_L` / `IdleBlink_Eye_R` each key one eye's scale (Y → 0.0996). The lid nodes have no blink channels. Eye nodes remain separate `Eye_L` / `Eye_R` children of `Head`; mechanism PASS.

**Measured eye metrics (mandatory desktop close-up, 1280×800, silhouette width 1002 px from `fringe-report.json`):**

| Metric | Left eye | Right eye |
|---|---|---|
| Dark bbox (L<55) | 431–461 × 281–336 → **31 × 56 px** | 794–824 × 282–337 → **31 × 56 px** |
| Width / silhouette | **3.10 %** | **3.10 %** |
| Aspect (h/w) | 1.81 | 1.81 |
| Top transition (10–90 %) | **6–8 px**, max grad 12 lum/px | **12–20 px**, max grad 10 lum/px |
| Bottom transition | **2 px**, max grad **42 lum/px** | **4 px**, max grad 28 lum/px |
| Outer side | **1 px**, max grad **77 lum/px** | **1 px**, max grad **62 lum/px** |
| Inner side | **4 px**, max grad 18 lum/px | **4 px**, max grad 34 lum/px |
| Reference (same method) | — | ≈31 × 71 px, 3.0 % wide / 6.7 % tall; top ≈20 px; sides 4–5 px, 30–38 lum/px |

![Left eye at 10× — lid ridge at the top, but a hard lower-left edge](critic-frames-round4/r4-eye-left-10x.png)
![Left eye at 14× — the pale lid overhangs and catches light; the lower edge is a clean cut](critic-frames-round4/r4-eye-left-overhang-14x.png)
![Bilateral eye band at 4×](critic-frames-round4/r4-eye-band-4x.png)

**Assessment.** (The builder's `round4-metrics.json` quotes 32 × 76 for the left eye and 32 × 66 for the right because it includes the shadowed lid band; the 31 × 56 figures above are the dark-eye core, which is what the edge profiles are measured against.)
- **Soft upper-lid shadow:** PASS. The 6–20 px top gradient plus the lit lid ridge is a real overhang shadow, not a painted arc.
- **Fur-overhang rim / lid ring:** PASS geometrically. It is raised, catches light, and occludes the top of the eye. It does read as a *rim*, not a thick fluffy overhang; at 1:1 the pale 2–5 px ridge is slightly plastic.
- **~4 px feathered edge:** PARTIAL. The top is feathered, but the bottom-left (2 px, 42 lum/px) and both outer sides (1 px, 62–77 lum/px) are as hard as the 46.5 lum/px round-3 edge. The average improved; the specific failure did not go away.
- **Clean close:** PARTIAL. The blink mechanism works and the petting clip gives a clean 19×7 px slit at +15.4 s, with no z-fighting. However, the fixed lid rim is not keyed, so it stays as a ~32–36 px oval around a 19 px slit; the Melt still closes to a 17×13 px dark socket bead rather than a slit. At 4–10× the ring reads as a floating wire outline; at 1:1 it is a faint dark halo (visible in `feeding-carrot-bites-sheet.png` and the phone close-up).

![Closed eye, petting clip +15.4 s, 10× — slit is clean, fixed lid ring remains around it](critic-frames-round4/r4-pet-15.4-left-eye-10x.png)
![Melt still, 14× — the closed eye reads as a dark socket bead inside a thin oval ring](critic-frames-round4/r4-melt-eye-left-14x.png)
![Phone close-up eye at 8× — the ring is visible at device-pixel 1:1](critic-frames-round4/r4-phone-eye-left-8x.png)

**M1 grade: PARTIAL.** The overhang and top shadow are genuinely delivered; the feathered edge and the clean-close gate are not.

---

### 3.2 M2 — Nose/mouth rebuild: PASS

**Source evidence.** The rebuild is real, not a repaint. Bunny triangle count went 71,488 → 72,848, which is exactly **−48** (24-tri nose + 24-tri mouth removed) **+ 1,408** (two 704-tri lid hoods). The GLB now has four materials (`Fur_Coat`, `Fur_Shell`, `Eye_Black`, `Lid_Fur`) and no `Nose_Leather` / `Mouth_Inner`; no nose or mouth mesh exists. There is no black button and no detached black ellipse anywhere on the muzzle.

**Measured muzzle structure (desktop, 1280×800):**
- **Two-lobed pad:** at y = 560 the left lobe is **86.5** lum, the philtrum **55.6**, the right lobe **75.4** — a 20–31 lum central groove about 8–12 px wide. The pad top highlights at 90–96 vs cheek 45–50.
- **Y / philtrum:** the vertical groove is clear at 4–10× and meets the mouth line. It is a vertical slot with a widened nose top, not the reference's forked Y (the two diagonal upper arms are absent); at 1:1 it reads as a vertical philtrum + smile, not a bold Y. This is the one place M2 is weaker than the reference.
- **Mouth line:** dark core (L<35) bbox **581–666 × 582–590 = 86 × 9 px** (the line itself is 2–3 px thick, curved), min **25.9**, mean **30.2**, against pad/cheek ≈48–55. It is thin, dark-brown, continuous, and sits on the pad rather than floating in front of it. Width = 13.5 % of the 637 px face at that row.
- **No black button:** darkest muzzle pixel is the mouth line at 25.9; there is no black material or geometry in the muzzle.

![Muzzle at 6× — fur pad, philtrum and thin mouth line; no black nose](critic-frames-round4/r4-muzzle-6x.png)
![Phone muzzle at 4× — the two lobes and the thin smile read clearly](critic-frames-round4/r4-phone-muzzle-4x.png)
![Reference muzzle at 4× — the target's bold forked Y; the build has the vertical stem but not the arms](critic-frames-round4/r4-ref-muzzle-4x.png)

**M2 grade: PASS** (core replacement delivered; Y sub-feature is shallow and reads as a slot rather than the reference's forked marking — a note, not a fail).

---

### 3.3 M3 — Pad/cheek legibility: PARTIAL

**Crease / AO boundary (measured cross-sections).**
- y = 560: pad 86.5 (x 595) → pad edge 82.7 (x 560) → cheek 62.0 (x 520) → 43.1 (x 520, y 565). This is a **monotonic 40–45 lum form gradient over ~35–40 px**, not a crease. The only local minimum on the left side is x = 534 (3 lum deep vs its immediate neighbour) — below any credible AO line.
- y = 600: the entire lower face is 48–50 lum from x 520 to 736; no dip at the pad edge.
- The pad's *top* edge does have a form shadow, and the **philtrum** is a real 20–31 lum groove, but neither is the requested pad↔cheek crease. A real AO boundary would be a 2–4 px, 8–12 lum local dip; it is not present.

**Lower-face flare (measured, mandatory close-up).**
- Builder's mesh measurement (`verification/round4-metrics.json`): `eye_line_half_x` 0.246 m, `cheek_line_half_x` 0.260 m → **+5.69 %**; this is inside the 4–6 % target **in the mesh**.
- Silhouette row width (ears included): **867 px at y = 308** (eye line) → **994 px at y = 600** = **+14.6 %**.
- Visible face width between the ear–face seams: **650 px** (x 316–966) at y = 308 → **636 px** (x 329–965) at y = 600 = **−2.2 %**; at the mouth row y = 585 it is 639 px (**−1.7 %**).
- The +14.6 % is entirely ear splay (left outer edge 214 → 160; right 1080 → 1153); the face itself does not widen. The mesh does contain the +5.69 % flare, but it is hidden by the ear overlap/foreshortening and is **not legible** in the mandatory close-up: the target is 4–6 % wider, and the visible face is ≈2 % narrower.

![Flare overlay: green = eye line (y 308), cyan = cheek line (y 600); the face between the ear seams does not widen](critic-frames-round4/r4-flare-overlay-1.5x.png)
![Pad/cheek boundary at 7× — a soft form gradient, no AO cut line](critic-frames-round4/r4-pad-cheek-left-7x.png)
![Phone muzzle at 4× — the pad is legible from the philtrum/mouth, not from a pad–cheek crease](critic-frames-round4/r4-phone-muzzle-4x.png)

**M3 grade: PARTIAL.** The flare exists in the mesh (+5.69 %), but the round's own word is *legibility*: in the mandatory close-up the visible face is narrower at the cheek line, and the pad–cheek crease is not a real AO dip. One of the two M3 sub-items (the crease) is not delivered, and the other is not legible in the image that has to sell it.

---

## 4. NEW / REMAINING FINDINGS, FROZEN CONTRACTS

### 4.1 New / remaining findings

1. **Hard polygonal cheek seam (remaining/regression-risk).** A bowtie/“Z” normal–AO discontinuity sits at ≈(795–845, 560–620) on the right cheek, and a square/rectangular step/notch on the left (≈x 420–500, y 500–600 in the desktop close-up; the same defect is clear at ≈(100–260, 900–1000) in the phone shot). It is a 1–2 px hard edge, not fur. At 1:1 it is a faint line; at 4–6× it is glaring. This is consistent with a fur-shell/UV seam where the new cheek volume was pushed; it must be fixed before any hero crop.
2. **Fixed lid ring around the closing eye (M1 residual).** `EyesClosed` does not key `Eye_Lid_L/R`; the rim therefore remains a ~32–36 px oval while the eye collapses to a 19 px slit. Visually it is a thin floating outline (no z-fighting, no gaping hole). Minor at 1:1, major at 4–10× and in the feeding close-up.
3. **Pale lid rim tone.** Lum 117–120 against face ≈100; it reads as a lit cream/plastic ridge rather than fur. Same palette family, so not a palette break — a specularity/tone note.
4. **Eye appeal.** The dark eye is a featureless void (no catchlight/iris) and is 16 % shorter relative to head width than the reference (5.6 % vs 6.7 % of head width); at 1:1 it reads as a bead. This is the main reason the desktop close-up still leans plush-toy.
5. **Deploy is current.** `deploy-report.json` (checked 2026-11-29T20:28:40Z) is 12/12 PASS with pinned/local/live GLB `c1d33781…`; my independent fetch of the live `bunny_lop.glb` also hashed `c1d33781…` (2,468,064 bytes). No deploy issue.
6. **Reference eye metadata is unreliable.** `reference-measurements.json` lists the left eye as 383 × 76 px (36 % of head width), which is a socket/cheek region, not the dark eye; the visible dark eyes are ≈31 × 71 px (2.9 %). I measured the reference directly rather than inheriting that number.
7. **No other regressions found.** No z-fighting, no eye clipping, no floating geometry beyond the fixed lid ring; fringe still passes; palette is coherent; the ear silhouette, room and UI are unchanged.

### 4.2 Frozen-contract verification

| Contract | Evidence | Value | Status |
|---|---|---|---|
| 12-layer merged fur shell | `runtime-report.json`; `assemble-report.json` | `BunnyFurMesh` 62,400 tris, one primitive, TEXCOORD_1, BLEND; 12 layers at face close-up | PASS |
| LOD ladder 12 / 8 / 6 | runtime checks; mobile state | 12 at face close, 8 default, `shellLod: 6` on phone | PASS |
| Bunny tris / draws / materials | runtime | **72,848 tris**, 6 draws, 6 meshes, 4 materials (≤ 80k, ≤ 10) | PASS |
| Scene draws at rest / max | runtime | **18** at rest, **22** with accessories + hearts (≤ 24) | PASS |
| Scene triangles | runtime | 80,422 unique / 74,774 rendered at rest; 64,374 phone (≤ 120k) | PASS |
| GLB bytes + hash | runtime; live fetch | 2,468,064 bytes; `c1d33781d80bd7e9994f2c0508abf44503528ceca667c88c91f4061fc7673893`; matches working/head blob; live hash identical | PASS |
| Bones / clips | runtime; GLB | 21 bones, 10 clips (incl. `EyesClosed`, `IdleBlink_Eye_L/R`); `Eye_L`/`Eye_R` separate nodes; `Eye_Lid_L/R` present | PASS |
| Blink mechanism | GLB animation accessors | `EyesClosed` keys only `Eye_L`/`Eye_R` scale, Y 1 → 0.0801; blinks Y 1 → 0.0996 | PASS |
| Runtime harness | runtime | **55/55** checks, `pass: true` | PASS |
| Fringe gate | `fringe-report.json` | desktop p95 **5** (runtime embedded 6), phone p95 **5**, threshold 3 | PASS |
| Console / page errors | runtime, capture, deploy | none (`[]`) | PASS |
| Deploy | `deploy-report.json` + live fetch | 12/12 at 20:28:40; pinned/local/live GLB `c1d337…`; independent live fetch matches | PASS |

---

## 5. FIX ORDER / WHAT REMAINS

1. **M3 flare + cheek seam (blocking).** The mesh flare is 5.69 %, but it does not read; adjust the ear occlusion/cheek silhouette so the visible face at the cheek line is 4–6 % wider than the eye line by the same measurement, or explicitly document that the 5.69 % target is mesh-only. While doing it, clean the hard shell/UV bowtie and rectangular step on both cheeks — widening the cheek without fixing the seam will make it worse.
2. **M3 crease.** Add a real 2–4 px, 8–12 lum AO dip at the pad–cheek boundary. Keep the philtrum (it already works); the pad needs a boundary, not more volume.
3. **M1 edges and close.** Feather the lower/outer eye edge to ≈4 px (soft alpha/AO ring rather than a 1 px silhouette), reduce the pale rim's specularity, and key or hide the lid rim's inner edge during a blink so the closed eye is a slit, not a bead inside a fixed oval. Re-check the Melt still specifically — it currently shows the worst close.
4. **M2 Y (minor).** If the reference's forked Y is still wanted, add the two short diagonal creases at the nose; otherwise accept the vertical philtrum as the stylised version and update the claim.
5. **Re-shoot and re-report.** Re-run the 55-check harness and fringe gate, refresh the deploy check if anything changed (the live asset is already `c1d337…`), and regenerate the mandatory crops.
6. **Optional appeal.** A tiny catchlight / iris hint and a slightly taller lower lid would stop the eye reading as a bead.

---

## 6. FOR THE OWNER

**“Does the tight face close-up now read rabbit rather than plush-bear, and would you post it as the hero close-up?”**

**It reads much more rabbit than it did — but not yet as the hero close-up.** The muzzle is now a rabbit muzzle: two soft fur lobes, a philtrum and a thin smile, and no black leather button. The lop ears and the fur pass still carry the character. The phone close-up in particular is close to postable.

What stops the mandatory desktop close-up is the eye and the cheek. The eyes still read as dark beads with a thin ring outline around them (very visible in the feeding close-up and in the phone shot), and the ring stays around the eye when it closes, so the blink looks like a bead inside a drawn oval rather than a clean furry lid. The lower face also does not *read* wider than the eye line: the builder's mesh measurement is 5.7 %, but the close-up measures about 2 % narrower and the apparent widening is the ears. And both cheeks have hard angular seam lines that show at 4–6×.

So: **yes to “rabbit rather than plush-bear”, no to “post it as the hero close-up” today.** One focused pass on the eye edge/ring, the cheek seam and a *legible* 4–6 % lower-face width should get it there.

---

### Evidence index (all under `verification/critic-frames-round4/`)

`r4-eye-left-10x.png`, `r4-eye-left-overhang-14x.png`, `r4-eye-band-4x.png`, `r4-phone-eye-left-8x.png`,
`r4-pet-15.4-left-eye-10x.png`, `r4-melt-eye-left-14x.png`, `r4-melt-eyes-band-6x.png`,
`r4-muzzle-6x.png`, `r4-phone-muzzle-4x.png`, `r4-philtrum-top-10x.png`, `r4-ref-muzzle-4x.png`,
`r4-flare-overlay-1.5x.png`, `r4-pad-cheek-left-7x.png`, `r4-pad-cheek-right-7x.png`,
`r4-right-cheek-seam-6x.png`, `r4-left-cheek-seam-6x.png`, `r4-phone-cheek-left-6x.png`,
`r4-face-1x.png`, `r4-lowerface-1x.png`, `r4-reference-face-2x.png`,
plus the measurement helpers `measure_face2.py`, `measure_detail.py`, `read_blink_keys.cjs`, and `frames/pet-15.4.png`.
