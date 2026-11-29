# Visual critic — Stage 2, round 2 (independent, final round)

Reviewer: same independent critic as round 1; did not build the asset, and did not read any other `visual-critic-*.md`. All stills and clips were re-opened from disk (mtime 10:20–10:21 today) and judged on their own; the change list in the briefing was used only as a map of where to look, not as evidence.

Sources: `verification/reference/reference-bunny.jpg` at native 1179×2556; `shots/capture-desktop-start|face|facetight|squish|melt|room.png`; `shots/face-tight-desktop.png`; `shots/capture-phone-start|face|facetight.png`; `shots/face-tight-phone.png`; `clips/petting-to-melt-sheet.png`, `clips/feeding-carrot-sheet.png`, `clips/feeding-carrot-bites-sheet.png`, `clips/sneeze-sheet.png`, plus full-res frames in `.video-tmp/`; `runtime-report.json` (fresh, 15:21Z); `reference-measurements.json`. Method: 1:1 inspection, 5–10× crops (nearest and Lanczos) of the muzzle, each eye, the ear root, the ear tip, the crown fringe and the cheeks, and a matched-scale side-by-side of the reference head against the build head.

---

## 1. VERDICT

**FAIL. Highest severity: major.** Two majors: a new hard-edged artefact sitting on the muzzle (the nose "fur break"), and eyes that measure roughly 60 % of the reference's width (about 40 % of its area) at the graded close-up. No blockers. Everything else is minor, and several round-1 findings are genuinely fixed.

---

## 2. SCORES

Scale 0–10, weights from the owner's brief.

| Axis | Weight | Round 2 | Round 1 | Δ |
|---|---|---|---|---|
| Bunny appeal at close-up | 35 % | **5.5** | 5.0 | +0.5 |
| Fur / softness | 30 % | **6.5** | 6.0 | +0.5 |
| Ear life | 15 % | **6.0** | 4.5 | +1.5 |
| Room coziness | 10 % | **6.5** | 6.5 | 0.0 |
| UI fit | 10 % | **7.5** | 7.5 | 0.0 |
| **Overall** | 100 % | **6.2** | **5.6** | **+0.6** |

Reading: the silhouette, the ears and the muzzle *value structure* all moved forward; the face's *structure and scale* did not. The close-up is still the weak axis and it is still where the grade lives, so the gain is smaller than the sum of the individual fixes.

---

## 3. FINDINGS

### Status of the round-1 majors

**F1 — nose/mouth (round 1 major): the original defect is FIXED; a new artefact replaces it.**
- Fixed, with evidence: the pale flat-shaded trapezoid ("funnel") with the dark vertex/"hole", the thin raised philtrum stem with the bevel highlight, and the beige "goblet base" mouth are all gone. `capture-desktop-facetight.png` now shows a dark nose pad at x 586–662, y 495–543 and a dark mouth slot at x 568–663, y 560–593. Value structure is now dark-on-fur, matching the reference's convention. At gameplay distance (`capture-desktop-start.png`, nose ≈ x 595–660, y 425–470) it reads as a nose and a mouth, not as glassware.
- Still open (new, major): the intended "soft fur break" around the nose renders as a **hard-edged pale polygon** — see M1.
- Still open (minor): the nose is a featureless filled ellipse (no nostril slits, no philtrum linking it to the mouth) and the mouth is a second filled ellipse, so at close-up the muzzle reads as two dark holes rather than a rabbit's Y.

**F2 — feeding (round 1 major): FIXED for the thing that made it look broken; still under-animated.**
- Fixed, with evidence: no interpenetration anywhere in `clips/feeding-carrot-bites-sheet.png` (+3.5 → +4.9 s) or in `.video-tmp/feeding-carrot-bites/f-00…f-11.png`. The carrot stays in front of the muzzle, is held diagonally at the mouth corner (f-09, f-10), and the nose no longer draws over it. The dark mouth slot visibly widens during the bite, and the head moves (nose centroid 201.0–204.1 px, eye centroid 112.0–117.8 px across the 12 bite frames — a real but small dip).
- Residual (minor, see m1): at gameplay distance the sequence still reads as a carrot floating onto the nose and shrinking in place (`feeding-carrot-sheet.png` +3.4 s shows the carrot tip touching the nose from above), because the head dip is ~1–2 % of the frame and there is no jaw/cheek deformation.

**F3 — muzzle proportions (round 1 major): IMPROVED but STILL OPEN.**
- Improved, with evidence: eye→nose is now **0.287** of the bunny's height (round 1: 0.098; reference 0.228) and the nose sits at 0.626 from the crown (reference 0.542). The spacing is now in the reference's range instead of less than half of it.
- Still open: (a) it overshot by ~26 % and the nose now sits *below* the reference's relative height; (b) more importantly the **volume** never arrived — there is still no muzzle pad under the nose and no cheek mounds either side, so the head remains a smooth egg and the features read as decals on it. At matched scale (see below) this is the main reason the build reads plush-bear rather than bunny.

### MAJOR

**M1 (new) — A hard-edged pale "paper fold" artefact sits on the muzzle between the nose and the mouth.**
*Axis: appeal at close-up.*
- Evidence: `face-tight-phone.png` (DPR 2, the phone gate shot) at ≈x 405–478, y 945–1015 — at 1× it reads as a folded paper aeroplane / crumpled ribbon stuck to the muzzle, with a straight diagonal edge and two sharp vertices. Same shape in `capture-phone-facetight.png` (≈x 408–472, y 948–1012), `capture-desktop-facetight.png` (≈x 650–700, y 525–582) and `capture-desktop-face.png` (≈x 640–690, y 495–560). At the 1:1 scale of `face-tight-phone.png` the shape is ~70×65 px, i.e. unmissable.
- Measured: the region's 3-px high-pass edge energy is 3.24 sd vs 1.19 on the forehead control (~2.7×), and it is flat-shaded (no fur grain across it) while everything around it is textured.
- Likely cause: the "baked soft fur break" around the nose was baked with a hard mask / left as flat geometry, so instead of a soft fur-to-leather gradient it renders as a faceted light patch. It may also be surviving geometry from the old philtrum cards. Either way it is new since round 1 and it sits at the exact point the eye lands.

**M2 — At the graded close-up the eyes are about half the reference's size, and the face has no cheek or muzzle mass; the head reads as a plush bear, not the reference rabbit.**
*Axis: appeal at close-up.*
- Evidence: measured on the `face-tight-desktop.png` silhouette (bbox 1010×752 device px per `runtime-report.json`): each eye is **19×24 px** (x 437–455 and x 801–819, both y 292–315). On the reference at native (bunny ≈ 1060 px wide) the visible dark eye is **≈30–34 × 45–50 px**. Normalised to bunny width, that is 1.9 % vs ≈3.0 % — the build's eye is roughly 60 % of the reference's width and half its height (≈40 % of the area). In `capture-desktop-face.png` the same measurement gives 18×33 and 17×34 px.
- Supporting: above each eye there is a broad soft shadow that reads as a smudged brow (`capture-phone-facetight.png` x 60–210, y 545–625 and x 590–710, y 520–590), and the eye edge itself is a 2–3 px soft gradient with no lid line and no fur strands crossing it (10× crop of `capture-desktop-facetight.png` x 425–475, y 280–330). Combined with the small size, the eyes read as pinpricks and the face as vacant.
- Context, not a separate finding: the matched-scale stack (reference head vs build head, both normalised to 900 px wide) shows the reference's face carried by (i) large dark almond eyes, (ii) cheek pads bulging past the eye line, (iii) a wide low muzzle with two pads and a soft Y. The build has none of the three at close-up.
- Likely cause: eye mesh scale in the GLB (deliberately or incidentally reduced while the tilt/brow work was done), and the muzzle/cheek volumes were never modelled — the head is one smooth mass.

### MINOR

**m1 — Feeding still reads as a carrot shrinking on the nose at gameplay distance.**
*Axis: appeal / interaction.* `feeding-carrot-sheet.png`: at +3.4 s the carrot is vertical with its tip touching the nose from above; +3.8 s it is at the mouth corner, smaller; +4.2 s smaller again; +4.6 s gone. No clipping (fixed), but nothing in the pose says "bite": the measured head motion is a few pixels, and the slot widening is invisible at that scale. Suggested: bring the carrot in from the side along the mouth axis, add a 2-frame jaw/cheek squash and a visible head thrust, and move the carrot *out* on each bite instead of only scaling it.

**m2 — The nose/mouth are two filled dark ellipses with no nostrils and no philtrum.**
*Axis: appeal.* `capture-desktop-facetight.png` x 586–662 / y 495–543 (nose) and x 568–663 / y 560–593 (mouth). The reference's nose is a soft *Y*: pad + philtrum crease running into the mouth. Here the two shapes are unconnected, which is what makes the close-up read as a bear's snout. The 5× crop shows a perfectly uniform dark fill with a hard edge — no nostril slits, no leather grain, no fur overhang.

**m3 — The phone "face-tight" now crops the head at both frame edges.**
*Axis: framing / verification.* `face-tight-phone.png` / `capture-phone-facetight.png`: `runtime-report.json` reports the silhouette bbox as x 0, w 780 in a 780-wide image, i.e. the head touches both edges and both ears are cut off; the close-up no longer shows the ear tips at all. The desktop `face-tight-desktop.png` is well framed (bbox x 153, w 1010 of 1280). This is a framing regression, not a model one — pull the phone camera back ~15 %.

**m4 — The coat's interior still reads as brushed/creped suede, not fur, at close-up.**
*Axis: fur / softness.* `face-tight-phone.png` cheek at x 560–700, y 720–980 (5× crop): long lumpy drag marks with no strand direction and no individual hairs; the reference at the same scale is a fine, crisp fuzz. Unchanged from round 1 aside from the fringe (see §4).

**m5 — The ear still reads as a flat panel in three-quarter view.**
*Axis: ear life.* `capture-desktop-room.png` left ear x 390–460, y 350–580: a straight upper edge and an almost flat inner face; the new curl helps at the tip but the ear has no dish depth off-axis. In the front views the tip curl and taper now read correctly (`capture-desktop-face.png` x 930–1060, y 560–760) — this is a residual, not the round-1 problem.

**m6 — Bunny/room value separation unchanged.**
*Axis: room coziness.* `capture-desktop-start.png`: wall `#B78354`, floor `#956129`, coat `#975E31` — coat and floor are within ~2 luminance levels of each other; the reference separates the bunny from the wall by ~1.8×. Held over from round 1, unchanged as briefed.

**m7 — Paws unchanged: smooth beans, no toe valleys, no contact shadow.**
*Axis: appeal.* `capture-desktop-start.png` x 430–850, y 590–730: two glossy smooth blobs with a single hard crease, visibly smoother than the coat, and no contact darkening where they meet the rug. Unchanged as briefed.

---

## 4. FUR VS REFERENCE

**Fur vs reference.** Coat colour is still an almost exact match (build median `#975E31` (151,94,49) vs reference `#955D32` (149,93,50)), and the *silhouette* is much closer than in round 1: the shell tint is now under-fur dark instead of cream, so the crown and ear edges show ragged, varying-length hairs over a 3–5 px soft band rather than a bright comb — at 1× it reads as fur, and at 8× the crown still reads as fuzz with clumps rather than as a halo. The measured fringe is p95 **5** device px on desktop and **5** on phone (`runtime-report.json`; note the standalone `fringe-report.json` was not regenerated and still holds the 09:48 round-1 numbers of 6 / 3 — don't read that file for the current state). What has *not* changed is the interior: the coat is still a baked map with ~8–12 px crescent/crepe relief and no directional flow, so at the phone DPR-2 close-up the cheek and forehead read as rubbed/brushed suede with long drag marks, where the reference at the same scale is a 2–3 px fuzz whose hairs lie downhill and shear around the cheek. The shell is still deliberately a silhouette/grazing band (`bunny.ts:129-134`), so the fuzzy edge and the smooth interior are still two different materials and you can see the handover a few pixels inside the outline. Net: the outline now reads as fur at all sizes I inspected; the body still reads as soft felt at close range, and the strong key light still crushes the shadow side where the grain would sell it.

---

## 5. FIX ORDER (impact per unit of work)

1. **Kill the pale fold artefact** (hours). Either delete those vertices or replace the hard-masked "fur break" with a soft radial alpha ramp; it is the one thing on the face that reads as a bug, and it is the cheapest fix in the list.
2. **Scale the eyes up ~1.4–1.5×** and give them a little more height than width (0.5 day). Match the reference's ≈3 % of bunny width; add a 1–2 px fur overhang across the top edge and a slightly darker socket rim. This single change does more for close-up appeal than anything else left.
3. **Muzzle volume + philtrum** (1–2 days, modelling). A subtle pad under the nose, two soft cheek mounds either side of it, and a shallow crease linking nose to mouth so the face has the reference's Y instead of two holes.
4. **Feeding read** (0.5 day). Bring the carrot in from the side along the mouth axis, take it out on each bite, add a jaw/cheek squash on the bite frames, and give the head a visible thrust (the current dip is ~1 % of frame).
5. **Coat frequency** (~1 day). Raise the grain frequency, drop the relief on the shadow side, and bias the grain direction so it flows down the cheek and along the ear; that is the difference between "felt" and "fur" at close range.
6. **Phone close-up framing** (minutes). Pull back to ~1.45 m so the head and both ear tips fit with margin.

---

## 6. FOR THE OWNER

It is much better than the version I saw before: the wine-glass nose is gone, the ears now curl and move, and the fuzzy outline finally looks like fur rather than a fuzzy sticker. Would you post a close-up? Not yet — and it is two things, not the whole face: there is a pale folded-paper-looking patch sitting between the nose and the mouth that reads as a modelling slip, and the eyes are so small at close range that the face looks blank and a bit sad. Would you post a feeding clip? Closer, but not yet: the carrot hovers in from above and shrinks at the mouth instead of being bitten, and you can't see the mouth open at gameplay size. What remains, in one sentence: give the eyes their size back and give the muzzle some mass and a soft fur break, and the close-up goes from "cute plush bear" to "my bunny".

---

### Appendix — measurements this round

- Fringe p95 (fresh `runtime-report.json`, 15:21Z): desktop **5**, phone **5** (threshold 3). Stale `fringe-report.json` still shows 6 / 3 from the round-1 run.
- Coat median: build `#975E31` vs reference `#955D32`.
- Eye→nose as a fraction of bunny height: build **0.287**, round 1 0.098, reference 0.228. Nose height from crown: build 0.626, reference 0.542.
- Eye size normalised to bunny width: build 19 px / 1010 px = **1.9 %**; reference ≈30–34 px / 1060 px = **2.8–3.2 %**.
- Muzzle artefact edge energy: 3.24 sd (3-px high-pass) vs 1.19 on the forehead control; flat-shaded (no grain).
- Feeding head motion across the 12 bite frames: nose centroid y 201.0 → 204.1 px, eye centroid 112.0 → 117.8 px (frame is 300 px tall).
