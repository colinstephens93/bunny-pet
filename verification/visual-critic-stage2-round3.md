# Visual critic — stage 2, round 3 (final, two-item fix round)

**Scope of this round:** verification of exactly two authorised fixes — (M1) remove the pale "paper fold"
on the muzzle, and (M2) scale the eyes ~1.45× plus add muzzle-pad/cheek volume so the close-up reads rabbit.
Everything else was frozen. I re-measured every number below from the source images; I did not read any
prior `verification/visual-critic-*.md` report and I did not use the builder's debug crops as evidence.

Artifact freshness was checked: `public/bunny_lop.glb` (29 Nov 13:51:13), all stills (13:52:57–13:54:42),
all clip sheets (13:53:38–13:53:57), `runtime-report.json` (13:52:45), `fringe-report.json` (13:54:42),
`fix-round-metrics.json` (13:54:50) — all regenerated for this round. GLB SHA-256 independently re-hashed:
`2D82D1ED…11B5`, 2,423,272 bytes — matches the pinned hash.

---

## 1. VERDICT

**FAIL — highest severity: major.**

One of the two fixes is fully done and one is half done. **M1 passes**: the pale paper fold between nose and
mouth is gone at 1:1 and at 5–12×, there is no straight step edge left, and the fur grain is measurably
continuous across the pad (3-px high-pass sd 2.171 inside the pad vs 2.153 left / 2.173 right — a 0.9 %
difference; muzzle/forehead edge ratio has fallen from round 2's 2.72 to **1.53**). **M2 is met only on its
measurable half**: the eyes are now 31–32 px wide at the dark core (33–34 px to the soft rim) on
`face-tight-desktop`, i.e. **3.11–3.21 % of the 998 px silhouette** (round 2: 1.9 %; target 2.8–3.2 %), and
their projected area is now ~86 % of the reference's, so the size complaint is closed. But the round's stated purpose — "so the close-up reads rabbit rather than
plush-bear" — is not achieved. The muzzle pad and cheeks do not read as volumes: the desk close-up shows a
diffuse +8 % luminance swell and no pad/cheek boundary, while the face is still dominated by a
**black oval leather-button nose and a detached black mouth ellipse** (bear cues), eyes with **no lid, socket
rim or fur overhang** (hard 1–2 px decal edge, 46–84 lum/px, vs the reference's 4 px feathered edge and ~10 px
soft top gradient), flat ears with no inner-ear cavity, and an egg-shaped head that is widest at the eyes
instead of flaring at the cheeks. A matched-scale comparison makes the gap obvious: the reference at the same
eye separation has a fur-coloured, two-lobed muzzle with a Y philtrum, cheeks that outrun the skull, and fur
crossing the eye; the build has a smooth dome, a button nose and two dots. This is a **major** finding for a
close-up acceptance test, not a blocker: at gameplay framing the character is coherent, soft and appealing,
and every frozen contract number passes.

---

## 2. SCORES (0–10, weighted)

| Category | Weight | Score | Notes |
|---|---|---|---|
| Bunny appeal at close-up | 35 % | **5.0** | Size of eyes now right; still a plush puppy/bear: button nose, mouth dot, no muzzle lobes, no fur overhang on the eyes. |
| Fur / softness | 30 % | **6.0** | Warm, dense, soft silhouette fringe; but coarse smear/pepper normal detail at 1:1 and blocky 3–6 px shell teeth on the crown. |
| Ear life | 15 % | **6.5** | Heavy, good splay in Melt and a clean flick in Sneeze; flat straps, no inner ear, straight ear-root seam. |
| Room coziness | 10 % | **7.5** | Warm window light, plant, framed carrot, soft shadows; rug still reads as a pink cake/donut. |
| UI fit | 10 % | **8.0** | Clean pills, good contrast, thumb-reachable paw button; phone layout holds at 390×844 DPR2. |
| **Overall (weighted)** | | **6.1** | FAIL on the round's acceptance criterion; PASS on M1. |

Round-2 comparison: I could not compare scores because prior critic reports were off-limits by method. The
like-for-like numeric comparison is: eyes 19×24 px / 1.9 % → **31–32×46–50 px / 3.1–3.2 %** (33–34 px to the
soft rim); muzzle edge ratio **2.72 → 1.53**. Both moved in the right direction; only the first reaches its
target zone.

---

## 3. FINDINGS

### M1 — pale paper fold on the muzzle: **PASS**

Measured on `face-tight-desktop.png` at native 1280×800, silver/grey luminance, residual after a 3-px
`BoxBlur(1)` (same statistic as round 2):

| Patch | 3-px high-pass sd | mean lum |
|---|---|---|
| Muzzle pad between nose and mouth (596,553)–(650,575) | **2.181** | 68.1 |
| Forehead control (560,150)–(700,260) | **1.422** | 119.8 |
| **ratio** | **1.53** | (round 2: 3.24 / 1.19 = **2.72**) |

- **No straight edge remains.** Per-row mean |dx| across the pad y=540–576 is flat at 2.2–3.3 (a fold line
  would spike); the only strong row transition in the region is the mouth's own decal edge at y=577
  (step 22.5 lum). Inside the pad the largest row-to-row step is **3.3 lum (4.3 % of pad luminance)** — no
  step edge. Largest column-to-column step is 5.02 lum at x=618, the soft philtrum shoulder (mean 1.28).
- **Fur grain is continuous across the pad.** Local 3-px high-pass sd: inside the old mask 2.171, just left
  2.153, just right 2.173 — a 0.9 % spread. The 16-px grain-energy map shows no suppressed or rectangular
  region anywhere around the muzzle; energy is uniform interior except at silhouettes and the ear-root crease.
- **No replacement hard mask/beak.** What remains at the same spot is a *soft dark philtrum smear*: front view
  y=552–558 gives a 20-px-wide dip to 48–49 lum against a pad of 82–88 (≈39 lum, shoulders spread over
  ~8 px each side); at 3/4 (room shot) the same area is a 10-px pale gap between the nose and mouth decals
  (y=529–538 at 80 lum vs nose 26 / mouth 19). It is diffuse everywhere — no 3-px hard edge, no flat-shaded
  plane. **Residual, minor:** at 7–12× the philtrum reads as an airbrushed shadow rather than a crisp V-groove.
  It is shading, not the old light-albedo fur break: an RGB check finds no desaturated/pale patch anywhere in
  the region (saturation 0.68–0.73 vs pad 0.72–0.75; the philtrum is simply darker — phone (76,49,24) vs pad
  (107–111,66–69)).

### M2 — eyes 1.45× + muzzle pad / cheek volume so the close-up reads rabbit: **PARTIAL**

**Eye size: met.** Dark bbox at native on `face-tight-desktop` (silhouette bbox measured 156,51–1153,799 =
998×749; `fringe-report` says 155,50,1002×750 — agreement within 4 px):

| Eye | dark bbox | w×h | aspect (h/w) | half-threshold bbox |
|---|---|---|---|---|
| left | (430,289)–(461,328) | 32×40 | 1.25 | 34×49 (1.44) |
| right | (792,283)–(822,328) | 31×46 | 1.48 | 33×50 (1.52) |

Width / silhouette = **3.21 %** and **3.11 %** (3.19/3.09 % against the 1002 px fringe bbox) versus the
2.8–3.2 % target and round 2's 1.9 %. Measured to the soft outer rim (half-threshold) the same eyes are
34×49 / 33×50 px = **3.41 % / 3.31 %**, i.e. at or a whisker above the top of the band — either way the size
target is met, not missed; I am reporting both so the number isn't cherry-picked. Projected eye area = 1,257 px / 747,502 px bbox = **0.168 %**, against
the reference's 2,154 / 1,101,360 = **0.196 %** (whose left eye is fur-occluded) — i.e. ~86 % of reference,
despite the build camera being more frontal. Size is no longer the problem.

**Aspect: cannot be scored against the brief as written.** The brief says the reference eye is "~1.4:1 tall,
30–34×45–50 px". I measured the native 1179×2556 reference: the clear (bunny's left) eye is **33×76 px,
aspect 2.30**; the far eye is an 18×52 sliver behind fur. Width 33 px / 1059 px bunny width = 3.12 % matches
the brief, but **the 45–50 px height is not in the file** — the reference eye is ~76 px tall. (The eye entries
in `reference-measurements.json` — 383×76 and 19×81 — are clearly bad detections; I did not use them.) Because
the reference is a 3/4 view, its eye is foreshortened into a tall sliver, so a frontal build eye *should* be
rounder than 2.3:1; I therefore do not fail on aspect. The build's 1.44–1.52 is plausible for its camera.

**Socket rim / fur overhang: absent, and this is the real M2 failure.** Edge profiles at native:

- Build, right eye bottom edge (x=807, y→): `21 → 67 → 113` — a **2-px** transition, 46.5 lum/px.
- Build, right eye top edge: `109 → 75 → 37` — 34 lum/px.
- Reference, bottom edge: `14 → 29 → 60 → 91 → 107` — 4 px, 31 lum/px max.
- Reference, top edge: `99 → 97 → 96 → 95 → … → 25` over ~20 px — a long soft gradient where fur overlaps
  the eye.

So the build eye is a clean, hard-edged oval sitting on a smooth surface: **no eyelid, no socket rim, no fur
strand crossing the rim, no upper-lid shadow**. At 8–10× it reads as a plastic bead / felt dot, not an eye in
a face. This is the single largest remaining reason the head reads plush.

**Muzzle pad / cheek volume: present in the mesh, not legible on screen.**
- Phone close-up (780×1688) across the pad, y=1005–1035: baseline 73.5 → specular shoulder **83.7** at
  x=351–354 (+14 %) → philtrum dip **51.4** at x=366–369 → back to 73.4 at x=390. A pad lobe highlight exists.
- Desktop, low-frequency luminance down the centre line: 101.8 (y=400) → **110.0** (y=450–460, +8 %) →
  99.8 (y=490) → nose. A diffuse swell, but **no pad/cheek boundary, no crease, no lobe separation**; the
  face is one dome from brow to chin.
- Cheek volume shows as a broad, smooth *specular* band on the left cheek, but I checked it is not a bake
  seam: grain sd 1.50 in the band vs 1.47 just above and 1.55 on the right cheek. So it is a sheen on a
  bulge, not a texture break — good to know, but at 1:1 it reads as a highlight patch, not a cheek mound.
- At 3/4 (room shot, 4×) the pad's added form shows a straight-edged, slightly *planar* shading patch beside
  the nose and the nose presents visible side thickness like a stuck-on button. Report as **minor** (the pads
  are only 21/16 mm proud; they do not create a silhouette).

**Does the face read rabbit or plush-bear? — Plush-bear / puppy, plainly.** In the matched-scale comparison
(`critic-frames-round3/matched-ref-vs-build.png`, both at 361 px eye separation) the reference has: fur-coloured
two-lobed muzzle with a Y philtrum and no black nose; cheek masses wider than the skull; fur crossing the eye;
narrow tall eyes. The build has: a smooth egg dome, two black ovals on the surface, a black leather button
nose with a pale 10-px stalk of pad beneath it, no inner ears, and no lid geometry. Bigger eyes fixed the
"beady" complaint but not the species read.

### New findings

- **minor — philtrum smear (residual, M1-adjacent):** 20-px-wide, 39-lum-deep soft dark column under the nose
  (front view); at 7–12× it reads as airbrush shadow, not anatomy. Not the old fold; no hard edge.
- **minor — planar pad shading at 3/4:** straight-edged shading facet beside the nose in the room shot; the
  nose mesh's side thickness is visible as a rim. Visible only when zoomed; acceptable at gameplay scale.
- **minor — eye-rim discontinuity (M2-adjacent):** the hard oval edge with no lid shadow means the eyes look
  applied rather than seated; at 10× the left eye's dark core is also clipped by a highlight (40 px tall vs
  the right's 46 px), which is invisible at 1:1.
- **cleared — no bake seam on the cheek:** the smooth diagonal band on the left cheek is specular, not a
  grain/normal break (sd 1.50 vs 1.47).
- **no z-fighting** in any of the 12 stills (10 captures + the 2 mandatory tight shots); **no eye clipping** in
  open, closed (petting frames 8/11/14) or Melt states; no new spikes or folds.

### Carried-over minors (frozen — not scored against this round)

- Black oval `Nose_Leather` button + separate `Mouth_Inner` ellipse, disconnected: the strongest bear cue.
- Flat ear straps, no inner-ear cavity/colour.
- Blocky 3–6 px fur-shell "teeth" along the crown silhouette (fringe p95 passes its ≥3 px floor by design).
- Straight shading seam where each ear root meets the head.
- Rug reads as a layered pink cake; framed-carrot art is flat.
- Fringe p95 run variance: `fringe-report.json` desktop **5**, but the earlier `runtime-report.json` run
  recorded desktop **6** (phone 4 both runs). Both clear the ≥3 px floor; note the "5" is not bit-reproducible.

### Frozen contracts — all verified

18 draw calls at rest / 22 with accessories+hearts (limit 24) · scene 79,062 tris · bunny 71,488 tris ·
6 bunny draws / 6 meshes / 5 materials · GLB 2,423,272 bytes (≤2.5 MB), SHA matches · 21 bones / 10 clips ·
55/55 runtime checks pass · fringe p95 desktop 5 (alt run 6) / phone 4 vs floor 3 · console error lists empty.

---

## 4. FIX ORDER (impact per unit of work)

1. **Eye integration — high impact, M effort.** Add a fur-overhang rim (2–4 shell cards or a lid-ring normal
   patch), a soft upper-lid shadow and a 1-px feather on the eye edge; keep the new size. This alone moves the
   "applied bead" read more than anything else still in reach.
2. **Rabbit muzzle — highest impact, L effort.** Replace the black leather button + floating mouth ellipse
   with a fur-coloured two-lobed pad, a Y philtrum and a thin mouth line (reference-style). This is the actual
   species fix and needs an explicit unfreeze of nose/mouth.
3. **Pad/cheek legibility — high impact, M effort.** Put a real crease/AO where the pad meets the cheeks and
   flare the lower face ~4–6 % wider than the eye line; the current 21/16 mm pads do not survive shading.
4. **Fur detail — medium impact, M effort.** Cut the pepper/smear normal-map contrast, add directional strand
   streaks, and dither or feather the shell silhouette teeth.
5. **Inner ear + ear-root seam — medium/low impact, S–M effort.** A darker inner-ear surface and a softened
   root transition buy two rabbit cues cheaply.

---

## 5. FOR THE OWNER

**Did the fix round achieve its two goals?** One fully, one halfway. The pale "paper fold" is genuinely gone:
I measured it three ways (edge energy, step profile, grain continuity) and it no longer exists at 1:1 or at
5–12×, and no hard mask or replacement fold was left behind. The eyes are now the right *size* — 3.2 % of the
bunny's width, exactly the reference zone, up from 1.9 %. But the stated reason for enlarging them — so the
close-up reads rabbit instead of plush-bear — has not happened. The face is still built around a black oval
button nose and a separate black mouth dot, the eyes have no lids or fur crossing them, the ears have no inner
surface, and the muzzle pad is measurable in the mesh but invisible as a form on screen.

**Would I post a close-up now?** No — not a tight face close-up used as the app's hero/marketing image. It
still reads "cute plush puppy" to a stranger, and next to the reference the difference is obvious: the
reference's muzzle is fur with a Y-groove, the build's is a black button that visually hangs over a narrow
pale neck of pad. I
*would* post the full-body desktop/phone start view, the room shot, and the petting/Melt clip — those are
charming, coherent and on-brand, and the bigger eyes genuinely help there.

**What I'd authorise next (small, bounded):** one more two-item round — (a) nose + mouth rebuilt as a
fur-coloured rabbit pad with a Y philtrum and a thin mouth line, and (b) an eyelid/fur-overhang rim around the
existing correctly-sized eyes. Those two changes are the whole difference between "plush bear" and "rabbit";
adding cheek flare/crease is a cheap third if you can afford it. Everything measured in this round (draw
calls, tris, GLB, bones, clips, fringe floor, gameplay clips, UI) is green and did not regress.

---

## Appendix — raw measurements

**Silhouette / framing**
- `face-tight-desktop.png` 1280×800, DPR1, magenta bg `#FF00FF`: foreground bbox x156 y51 → x1153 y799
  (998×749). `fringe-report` bbox 155,50,1002×750. Foreground pixels ~606–608 k.
- `face-tight-phone.png` 780×1688 (390×844 @ DPR2): fg bbox 0,299 → 779,1565 (780×1267).

**Eyes (desktop, native px)**
| | bbox | w×h | aspect | centre | width/silhouette |
|---|---|---|---|---|---|
| L (dark core) | 430,289–461,328 | 32×40 | 1.25 | 443,315 | 3.21 % |
| R (dark core) | 792,283–822,328 | 31×46 | 1.48 | 804,309 | 3.11 % |
| L (half-threshold) | — | 34×49 | 1.44 | 446,304 | 3.41 % |
| R (half-threshold) | — | 33×50 | 1.52 | 808,304 | 3.31 % |
- Phone: L 43×63, R 44×64 (device px) — phone framing is tighter, so not normalised.
- Eye edge: build 21→67→113 over 2 px (46.5/px); ref 14→29→60→91→107 over 4 px (31.1/px), ref top edge
  ~20-px soft gradient.

**Reference (native 1179×2556)**
- Bunny bbox 64,736–1123,1776 (1059×1040). Clear eye dark core **33×76** @ (768,1016)–(800,1091), aspect 2.30,
  centre (785,1059); far eye 18×52 @ (399,1034)–(416,1085). Width/bunny = 33/1059 = **3.12 %**.

**M1 high-pass (3-px BoxBlur residual, desktop)**
| patch | sd | p95 \|hp\| | mean lum |
|---|---|---|---|
| muzzle gap 596,553–650,575 | 2.181 | 4.68 | 68.1 |
| pad left of philtrum 560,530–600,570 | 3.016 | 5.52 | 74.1 |
| pad right of philtrum 646,530–686,570 | 3.031 | 4.50 | 78.7 |
| forehead control 560,150–700,260 | 1.422 | 2.95 | 119.8 |
| crown 560,60–760,130 | 2.573 | 5.26 | 145.8 |
| cheek L 420,400–520,500 | 1.844 | 3.51 | 106.9 |
| chin 590,600–660,640 | 1.747 | 3.79 | 52.0 |
- Grain continuity: 2.171 inside / 2.153 left / 2.173 right (0.9 % spread).
- Pad vertical profile y=551→576: 76.9, 75.6, 75.6, 75.2, 75.1, 74.0, 74.3, 73.3, 72.1, 68.8, 66.2, 63.7,
  63.7, 65.1, 67.2, 67.8, 67.0, 65.5, 64.9, 64.6, 65.4, 62.4, 61.6, 59.5, 57.5, 54.4 — max step 3.3.
- Philtrum (front) y=552–558 mean across x: pad 82–88 → **48–49** at x=620–626 → 82; width ~20 px.
- Philtrum (3/4 room shot) at x=536–541: nose 26 (y≤527) → pad **80** (y=529–538) → mouth 19 (y=539–543);
  i.e. a 10-px pale gap, not a bright crease.

**M2 form**
- Phone pad scan y=1005–1035: 73.5 (x330) → **83.7** (x351) → **51.4** (x366) → 73.4 (x390).
- Desktop centre-line low-frequency lum: 101.8 (y400) → **110.0** (y450–460) → 99.8 (y490).
- Cheek sheen band vs speckle: sd **1.50 vs 1.47** (no grain suppression).

**Contracts re-checked from `runtime-report.json` + re-hash**
- draws 18 at rest (22 with hearts/accessory) · scene tris 79,062 · bunny 71,488 tris / 6 draws / 6 meshes /
  5 materials · GLB 2,423,272 B, SHA-256 `2d82d1ed87eae83a006e5cdda3cfb3197027c08614d61d4f80081b120fef11b5`
  (independently re-hashed) · 21 bones / 10 clips · 55/55 checks ok · fringe p95 5 desktop / 4 phone vs floor 3
  (alternative run: desktop 6) · consoleErrors empty.

**Crops written to `verification/critic-frames-round3/`** (gitignored)
`matched-ref-vs-build.png` (matched 361-px eye separation), `face-tight`/`ref` eye 8–10× crops,
`build-muzzle-7x.png`, `pad-contraststretch-10x.png`, `pad-highpass-amp12x7.png`, `grain-energy-map.png`,
`face-formmap-lowfreq.png`, `room-muzzle-3q-4x.png`, `ridge-3q-12x.png`, `face-left-seam-6x.png`,
ear root/tip and crown crops, `petting-frame{08,11,14}-face-4x.png`, plus the measurement scripts and JSON dumps.
