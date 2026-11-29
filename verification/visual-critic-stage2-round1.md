# Visual critic — Stage 2, round 1 (independent)

Reviewer: fresh critic, did not build this asset. I did **not** open any `visual-critic-*.md` file. Sources used: `verification/reference/reference-bunny.jpg`, `reference/reference-measurements.json`, all stills in `verification/shots/`, the four `.webm` clips and their contact sheets, `fringe-report.json` / `runtime-report.json` / `capture-report.json`, `fringe-lib.cjs` (to understand what the p95 gate actually measures), and the game source (`src/bunny.ts`, `src/main.ts`) for likely causes.

Method: 1:1 inspection of every still, plus 3× / 6× / 8× crops (nearest and Lanczos) of the face, nose-mouth, each eye, ear edge, ear tip, crown silhouette, cheek and paws; side-by-side crops of reference vs build at matched bunny scale (both bunnies are ≈1000–1060 px wide in their native images, so 1:1 comparison is fair). Reference was examined at native 1179×2556.

---

## 1. VERDICT

**FAIL. Highest severity: major.** No blockers. Three majors (face read at close-up, feeding, face layout) plus ten minors. The gate (`max severity = minor`) is missed because the close-up face — 35 % of the rubric — still has two elements that read as broken geometry rather than bunny.

What is genuinely good and should be protected: the coat colour is an almost exact match (build median `#955E31` vs reference `#955D32`), the plush body mass and crown read as a lop at gameplay distance, the petting→melt arc is charming in motion, and the fringe gate passes on both viewports.

---

## 2. SCORES

Scale 0–10 (10 = indistinguishable from the reference at that axis). Weights from the owner's brief.

| Axis | Weight | Score | Weighted |
|---|---|---|---|
| Bunny appeal at close-up | 35 % | **5.0** | 1.75 |
| Fur / softness | 30 % | **6.0** | 1.80 |
| Ear life | 15 % | **4.5** | 0.68 |
| Room coziness | 10 % | **6.5** | 0.65 |
| UI fit | 10 % | **7.5** | 0.75 |
| **Overall** | 100 % | | **5.6** |

Why the numbers: the body/crown silhouette and the palette carry the appeal at gameplay distance, but every feature on the face (nose, mouth, eyes, muzzle) degrades as you zoom, and the close-up is the graded view. Fur is the strongest axis: the lit front of the face is genuinely close to the reference; the shadow side and the silhouette let it down. Ear life is the weakest: correct drape, wrong tip, no fold, rigid motion. Room and UI are competent but not the point of the piece.

---

## 3. FINDINGS

Severity: **blocker / major / minor**. Coordinates are in the named PNG's own pixels at native size.

### MAJOR

**F1 — The nose and mouth read as a pale plastic funnel and an engraved goblet.**
*Axis: appeal at close-up.*
- Evidence: `capture-desktop-facetight.png`, nose at x 600–648, y 362–410; philtrum stem x 620–630, y 408–445; mouth V from x 565 to x 690 at y 435–455. In a 6× crop of x 555–700, y 355–470 the nose is a flat-shaded trapezoid with a bright top edge, a neutral-grey front face and a hard dark side — it reads as a small funnel or wine glass, with a dark vertex at (627, 408) that looks like a hole. Below it a thin raised stem with a bright left highlight, then a wide V groove with a hard bevel that catches the key light so the mouth reads as the goblet's base. Also legible at 1× in `capture-desktop-start.png` (nose ≈ x 600–640, y 355–400).
- Reference: the nose is a *dark* soft Y — a small sienna pad plus a shallow philtrum crease that disappears into fur; the mouth is barely visible. The reference's value structure is dark-on-fur at the nose; the build inverts it (lightest thing on the face is the nose).
- Likely cause: the nose is hard-surface geometry (the `Fur_Light` mesh) laid on top of the muzzle with no fur break at its base and no ambient occlusion term, with flat-shaded edges sharp enough to read as a cone; the mouth is a separate "Mouth" crease mesh whose bevel highlight points at the key light. Both sit too high on the face and are too crisp for a furred muzzle.

**F2 — Feeding: the carrot intersects the muzzle and the bunny never visibly bites.**
*Axis: appeal / interaction.*
- Evidence: `clips/feeding-carrot-bites-sheet.png`, cells +4.5 s / +4.6 s / +4.8 s (row 3, cols 1–3); full-res `.video-tmp/feeding-carrot-bites/f-09.png` at x 155–185, y 60–95. The orange carrot body passes *behind* the light-grey nose and the mouth V is drawn straight across the carrot — the carrot is inside the face, with the nose rendered on top of it. From +1.4 s to +5.8 s in `feeding-carrot-sheet.png` the only motion in frame is the carrot: no visible change in the eyes, ears, mouth or head pose between +1.4 s and +5.8 s at the sampled rate (the sampled state does report the `Munch` clip at weight 1, so the intent is there — it just does not reach the face).
- Likely cause: `main.ts:780-806` scales the carrot **in place** (1 → 0.66 → 0.33 → 0.01, three hard steps at 0.35/0.7/1.05 s) at a mouth anchor that sits inside the muzzle; the "bite" is `jaw.rotation.x += munch * 0.14` (8°) in `bunny.ts:693-698` on a muzzle whose mouth is a crease line, and every `Jaw.*` animation track was stripped (`bunny.ts:290-292`). Net: a carrot shrinking on the nose, exactly the failure mode the comment claims to avoid.

**F3 — The muzzle is compressed to about half the reference's eye-to-nose distance, so the head reads hamster-ish with a blank chin.**
*Axis: appeal at close-up.*
- Evidence: measured from the bunny's own silhouette in both images. Reference: crown y 736, eyes y ≈ 1070, nose y ≈ 1305, feet y 1776 → eye→nose = **0.23** of body height, nose at **0.55** down from the crown. Build (`capture-desktop-start.png`): crown y 140, eyes y 315, nose y 372, feet y 720 → eye→nose = **0.098**, nose at **0.40**. In `capture-desktop-facetight.png` the result is a smooth dome with the nose sitting only ~50 px below the eye line and a featureless cheek/chin filling y 480–800. There is no muzzle pad bulge under the nose and no cheek mound either side — the reference's face is built from a big lower-face mass with two cheek pads and a distinct muzzle, which is what makes it read rabbit rather than generic plush.
- Likely cause: model proportions in the GLB; features were placed high on the skull. Not a bug — a shape target.

### MINOR

**F4 — Eyes are floating flat ellipses, not recessed dark beads.**
*Axis: appeal.* `capture-desktop-face.png`, right eye x 765–815, y 335–388 (8× crop): a symmetric vertical ellipse with a ~2 px feathered edge and a dull olive crescent inside it (max luminance 123/255) — the `Eye_Highlight` mesh reads as a smudge, not a glint. No socket shadow, no lid, no fur strands crossing the boundary. Reference (`reference-bunny.jpg`, x 770–820, y 1040–1110, 8× crop): an irregular tilted almond, crisp dark edge, hairs overhanging the top. At 1× both read as "dot eyes"; at 3× they read as decals.

**F5 — Ear tips have no curl and no inner dish; the ears read as paddles.**
*Axis: ear life.* `capture-desktop-facetight.png` ears x 170–380 and x 900–1120, tips y 620–760; `capture-desktop-face.png` right ear x 880–1070. The outer edge is close to a straight line from crown to tip and the tip terminates in a blunt wedge; the inner face is a flat plane at almost the same value as the outer face, so there is no fold or cup. Reference: the ear bows outward, the tip curls under and forward, and the inner edge sits in shadow — the ear reads as a folded cloth, not a panel. The ear/head junction also has a hard rim highlight (a thin bright line at x ≈ 320–360, y 300–700 in `capture-desktop-start.png`) that makes the ear look like a separate layer.

**F6 — Ear motion is rigid splay; no tip lag, no secondary motion.**
*Axis: ear life.* `clips/petting-to-melt-sheet.png` over 15 s: the ears rotate from vertical to horizontal but keep their exact shape, and both do the same thing symmetrically. Through `feeding-carrot-sheet.png` and `sneeze-sheet.png` the ears hold their pose (the sneeze at +2.3 s does squeeze the eyes and produce a puff, which is good). The code has base→mid→tip lag (`bunny.ts:679-687`) but the amplitudes are small enough that at 1 fps sampling the ear is a rigid flag.

**F7 — The ear's cast shadow onto the head is a chunky stair-stepped band with no penumbra.**
*Axis: fur / softness (edge quality).* `capture-desktop-facetight.png` x 948–982, y 140–340 (8× nearest crop): a 6–10 px dark band made of 4–8 px blocks that follows the ear contour; at 1× it reads as a seam or a dirt line. Likely cause: 1024 shadow map + hard PCF on a contact this tight. The reference's ear/head junction has no line at all — fur blurs across it.

**F8 — The silhouette fringe is a uniform bright bristle comb over a soft alpha band; it reads as fur at 1× but as a halo at 3×.**
*Axis: fur / softness.* `face-tight-desktop.png` crown x 480–800, y 40–90 (6× crop): 1 px hairs of near-constant length sticking out perpendicular, over a 3–5 px semi-transparent band, and the whole fringe is **lighter** than the coat underneath (a cream ribbon follows the whole outline). Gate numbers: p95 5–6 device px desktop (`runtime-report.json` says 5, `fringe-report.json` says 6), p95 3 phone — the phone number is exactly at the 3 px threshold because `shellLod` drops to 6 on phone (`runtime-report.json → mobile.state.shellLod`). Note that the metric measures the *width of a partially-covered band*, so a soft blur satisfies it without any strands; the substantive question ("does it read as fur?") is answered by the crop: short, uniform, lighter-than-coat.

**F9 — Fur grain smears lengthwise when the ears stretch (melt).**
*Axis: fur / softness.* `capture-desktop-melt.png`, left ear x 180–360, y 320–520 and right ear x 900–1030: the fine grain becomes long smeared streaks and the fringe thins to nothing along the stretched edge. Real fur keeps its grain scale under deformation.

**F10 — A stray bright filament lies on the right cheek in every shot.**
*Axis: appeal.* `capture-desktop-facetight.png` x 815–848, y 393–478; same relative spot in `capture-desktop-face.png` (x 800–840, y 455–520) and in every frame of both feeding sheets. A 1 px cream squiggle ~70 px long with a specular sheen — it reads as a hair or a scratch lying on the surface. Likely a stray strand baked into the coat texture.

**F11 — Paws are smooth beans with one crease and no contact shadow.**
*Axis: appeal.* `capture-desktop-start.png` x 430–850, y 590–730 (3× crop): two large, noticeably *smoother* and shinier blobs than the body, one hard crease dividing the left paw, no toe valleys. Reference (`reference-bunny.jpg` x 240–760, y 1500–1800): four soft toe valleys bridged by fur, grain carried over the toes, and a contact shadow where the paws sink into the carpet. The build's paws do not sit — the only shadow is a soft blob offset behind them.

**F12 — The phone "face-tight" shot is not tight, so the close-up is not actually verified on phone.**
*Axis: framing / verification.* `capture-phone-facetight.png`: the bunny bbox is 702×617 device px in a 780×1688 frame (`fringe-report.json`) — 36 % of the frame height. Desktop `face-tight-desktop.png` bbox is 985×753 in 800 px — 94 %. The phone close-up is barely wider than the start framing (compare `capture-phone-start.png`), i.e. it is not a close-up at all. Framing itself is fine: `capture-phone-facetight.png` has the bbox at x 47, w 702 of 780, so the ear tips sit ~6 % inside the frame, and the melt-state ear tips stay above the cushion (`runtime-report.json`), but no phone squish/melt still exists to prove the wider ear splay stays in frame.

**F13 — The bunny has almost no value separation from the room.**
*Axis: room coziness.* `capture-desktop-start.png` / `capture-desktop-room.png`: wall `#B78354` (mean luminance 142), floor planks `#956129` (108), bunny `#955E31` (**108**) — the coat and the floor have *the same* luminance, and the wall is only 1.31× brighter. Reference: wall `#BCA49C` (186), carpet `#CDA789` (172), bunny (103) — a 1.8× separation, and the wall is pinker/cooler so the sienna bunny sits forward. Here the silhouette is held together mostly by its own bright fringe, and on the floor side it dissolves. Also, the build's key light falls off hard (bunny luminance p10 58.7 / p90 134.6, ratio 2.29; reference 84.5 / 161.4, ratio 1.91) — the left ear and left cheek go flat-dark, which is where the fur reads worst (see §4).

---

## 4. FUR VS REFERENCE

**Fur vs reference (explicit).** At matched scale (reference bunny ≈ 1060 px wide in a 1179 px image; build bunny ≈ 985 px wide in a 1280 px image) the coat colour is essentially identical, and on the *lit* front of the face the build is close: the 1:1 crop of the build's right cheek (`capture-desktop-facetight.png` x 820–948, y 430–558) and the reference's lit cheek (`reference-bunny.jpg` x 690–818, y 1120–1248) both read as a soft, low-contrast fuzz. The divergences are: **(1) grain scale and relief.** The reference's coat is a ~2–3 px, very low-relief fuzz with visible directional flow (hairs lie downhill and shear around the cheek); the build's is an ~8–12 px crescent/scale relief (clearly visible in a 3× crop of `capture-desktop-facetight.png` x 400–900, y 240–520: the whole face looks like pressed suede or crumpled paper, and in a 1:1 crop of the shadowed left cheek x 430–558, y 420–548 it reads as fish-scale). Same texture, but 3–4× too coarse and isotropic — no strand direction, so it does not flow. **(2) Where the fur lives.** The reference is fur *everywhere*, with the same grain at the silhouette as on the cheek. The build fades the shell away from the silhouette on purpose (`bunny.ts:129-134`: front-facing shell cells are faded so the interior does not stipple), so the interior is a baked map and the outline is a separate fringe band — a fuzzy edge stuck on a felt body. That is why the outline reads as slightly inflated at 3×: there is a visible transition between "fuzzy band" and "smooth surface" about 6 px inside the edge. **(3) Fringe tone and length.** The reference's silhouette hairs are ragged clumps 8–20 px long, mixed light and dark, roughly coat-coloured. The build's are 1 px, nearly constant length, perpendicular, and *lighter* than the coat — a cream comb, which is the "inflated halo" read. **(4) Falloff.** Because the key light is strong, the shadowed ear and cheek lose the grain entirely and go to a flat dark mass; the reference is flat-lit so fur detail survives everywhere. Verdict on the specific question: **the fringe reads as fur at 1× and as an inflated, brightened halo at 3×**; the interior reads as **fine pile on the lit side and as felt/scale on the shadow side**.

---

## 5. HIGHEST-VALUE FIXES (impact per unit of work)

1. **Rebuild the nose + mouth as soft tissue, not hardware** (~1 day). Darker sienna nose pad, low and wide, with a fur break at its base; philtrum as a shallow crease with no bevel highlight; mouth as a dark *inner-mouth slot* that can open (see 3), not an engraved V. Kills F1, the single worst close-up element, and takes most of the "goblet" read with it.
2. **Give the muzzle volume and lower the features** (~1–2 days, modelling + re-bake). Add a muzzle pad bulge and two cheek mounds, drop the nose ~8–10 % of body height and the eyes ~2 %, so the eye→nose distance goes from 0.10 to ≈0.18–0.20 of body height. Fixes F3 and does more for "does this look like the reference" than any shader work.
3. **Make feeding read** (~0.5–1 day). Open a real mouth (inner-mouth slot scaling, or a jaw that pulls the lower muzzle down 3–4° *with* a shape change), move the carrot out-and-back per bite instead of shrinking it in place, occlude the carrot at the lips, ease the 1 → 0.66 → 0.33 steps, and add a head dip toward the food. Fixes F2.
4. **Eye pass** (~0.5 day): almond shape with a slight tilt, a fur overhang across the top edge, a shallow socket shadow, and a real 2–3 px emissive catchlight. Fixes F4 and lifts the whole close-up.
5. **Ear silhouette** (~1 day): bow the outer edge, curl the last 15–20 % forward, round the tip, darken the inner face so the fold reads, and soften the ear-root shadow (bigger shadow map or a baked AO term). Fixes F5 and F7.
6. **Fringe pass** (~0.5 day): tint the fringe to the coat, use 2–3 length classes so it breaks into clumps, let the shell survive to mid-grazing angles so the cheek edge shows strands, and raise the phone LOD from 6 to 8. Fixes most of F8.
7. **Cleanups** (hours): remove the stray cheek filament (F10), scale-compensate or triplanar the coat UV so melt does not smear it (F9), add contact AO under the paws and four soft toe valleys (F11), and either cool the wall or warm the floor to separate the bunny (F13).

---

## 6. FOR THE OWNER

It is a cute plush and the colour is spot-on — if you glanced at the desktop start shot you would think "yes, that's my bunny". The problem is what happens when you lean in, which is exactly what people do with a pet game. The nose is a little grey wine glass and the mouth is the base of the glass, the eyes are black stickers with no socket, and the ears are stiff panels that end in a blunt edge instead of a curl. Feeding is the worst of it: the carrot slides into the muzzle and gets drawn *through* the nose while the bunny's face does not move at all, so it looks like the food is being absorbed rather than eaten. Would he post it? He would post a petting-to-melt clip — that sequence is warm and it sells — but he would not post a close-up, and he would not post a feeding clip. The one thing still stopping it is the nose-and-mouth assembly: fix that and the close-up goes from "someone else's toy" to "my bunny", then the muzzle volume and one feeding pass get it to postable.

---

### Appendix — measurement notes

- Fringe p95: desktop **5** (`runtime-report.json`, latest run) / **6** (`fringe-report.json`, earlier run), phone **3**; threshold 3. Both pass. Note the metric is the width of the partially-covered band between the first foreground pixel and the first 8-px solid run — a soft alpha edge scores without any visible strands.
- Coat colour median: build `#955E31` (149, 94, 49) vs reference `#955D32` (149, 93, 50). Near-exact.
- Luminance spread on the bunny: build p10/p50/p90 = 58.7 / 102.2 / 134.6; reference 84.5 / 109.4 / 161.4. The build's shadow side is crushed relative to the reference.
- Eye→nose distance as a fraction of bunny height: reference 0.226, build 0.098. Nose height from crown: reference 0.547, build 0.400.
- Local high-pass detail (sd of luminance minus a 9 px box blur) on the left cheek: reference 1.9, build 4.7 — the build's coat carries roughly 2.4× more per-pixel relief at the same scale. Caveat: the build's left cheek is the shadowed side, so part of that gap is the stronger key light, not only the texture.
