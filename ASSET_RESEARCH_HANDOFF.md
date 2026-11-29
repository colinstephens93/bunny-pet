# HANDOFF — Hero bunny visual upgrade: asset search, then a production plan

**For:** DeepSeek (local session, owner's laptop)
**Project:** Bunny Melt — `C:\Users\colin\Documents\DeepSeek\bunny-pet`
(live: https://colinstephens93.github.io/bunny-pet/)
**Type:** RESEARCH ONLY. Do not buy anything, do not sign up for anything,
do not build or modify the game. Your deliverable is one report file,
`ASSET_RESEARCH.md`, written into the repo root, plus a closing summary.

## The goal

The game's hero bunny looks like a smooth flat-coloured toy. The owner
wants it to look like the reference: the bunny from GameRush's
"Pet the lop-eared bunny!" (gamerush.jp). **The owner will attach the
reference screenshot to this session** — judge everything against it.
In words, the reference bunny is:

- Soft, fuzzy, warm orange-brown fur with visible fine grain; the
  silhouette edges break up into fuzz rather than ending in a hard line
- One merged chubby mass: head and body flow together, sitting upright,
  front paws side by side on the ground
- Lop ears that start at the crown and drape all the way to the floor
- An understated face: small dark bead eyes half-buried in fur, a tiny
  nose, a faint mouth line, big soft cheek mounds
- Warm, soft lighting; the bunny fills the frame

## The current asset and the contract any replacement must meet

Current: `public/bunny_lop.glb` (v2) — 1,884 triangles, flat materials,
no textures, 21 joints. Bone names (must match exactly, or the plan must
include re-rigging to them): Root, Spine, Chest, Neck, Head, Jaw,
Ear_L, Ear_Mid_L, Ear_Tip_L, Ear_R, Ear_Mid_R, Ear_Tip_R, Leg_FL,
Leg_FL_Upper, Leg_FR, Leg_FR_Upper, Leg_BL, Leg_BL_Upper, Leg_BR,
Leg_BR_Upper, Tail.

Animation clips the game plays (must exist, or be re-created):
Idle, IdleBlink_Eye_L, IdleBlink_Eye_R, EyesClosed, Sneeze, HeadTilt,
Hop, Groom, Munch, Melt. Note the eyes are separate meshes whose scale
the blink/closed clips key — a replacement with painted-on eyes cannot
blink that way, and your evaluation must say how blinking would work.

Hard constraints from the game (Three.js, browser, phones):
- Whole-scene budget 120,000 triangles and 24 draw calls; the current
  room uses ~9,500 triangles, so the bunny (including any fur shells
  or cards) must stay under ~80,000 triangles and ~6 draw calls.
- Must ship as a single .glb on GitHub Pages (public — anyone can
  download the file; license terms must allow that distribution).
- 60 fps on a mid phone: no particle hair, no per-frame fur simulation.

## Part 1 — Search for an existing asset

Search asset marketplaces and model libraries for a lop-eared bunny
that matches the reference. Cover at least: Sketchfab, CGTrader,
TurboSquid, Fab, Unity Asset Store, Blender Market / BlenderKit,
itch.io, Gumroad — plus any better source you find. Useful search
terms: "lop bunny", "lop-eared rabbit", "holland lop", "fluffy bunny
rigged", "realistic rabbit game ready".

For EVERY serious candidate, record in a table:
name, link, price (USD), format(s), triangle count, texture size and
type (does the fur look come from textures, shells, or geometry?),
rigged or not (and whether it has separate ear bones), license in
plain words (commercial use in a free web game? redistribution as an
embedded game file? any "editorial only" or no-games traps?), and a
verdict: **drop-in / needs re-rig / needs retopology / unusable**, with
one sentence why. Judge the visual match against the screenshot
honestly — "cute cartoon bunny" is not a match; the bar is the soft
fuzzy animal in the reference.

If a marketplace page can't be verified (price, license, or specs not
visible), say so in the table instead of guessing.

## Part 2 — If nothing clears the bar, determine how to make it

If no candidate is a genuine match within the constraints, evaluate
these production routes and recommend ONE, with a step-by-step plan:

1. **Blender rebuild + baked fur texture**: sculpt the merged-loaf
   proportions, generate the fur look as baked textures (fine noise
   grain, colour variation, roughness variation) from Blender, plus a
   fresnel fuzz rim in the Three.js material for the fuzzy edge.
2. **Blender rebuild + fur shells/cards**: layered shell texturing or
   alpha fur cards for real silhouette fuzz — include the triangle and
   draw-call cost against the budgets above.
3. **AI image-to-3D** (Meshy, Tripo, Rodin, or similar): generate from
   a bunny photo, then retopologise, re-rig to the contract skeleton,
   and re-create the 10 clips. Include realistic costs (credits,
   subscriptions), the known export/paywall friction, and how the
   baked-texture fur behaves in motion.
4. Any better route you find (e.g. a fur shader approach for Three.js
   with published examples) — with links.

For the recommended route, write the plan as numbered steps a builder
could execute without further research: tools and versions, settings
that matter, how the skeleton/clip contract is preserved, how the
result gets verified (the game's existing §8 harness plus a fresh
visual critic judged against the reference screenshot, close-up face
framing mandatory), and an honest estimate of the visual ceiling —
how close to the reference it plausibly gets, stated as a percentage
with reasoning, not adjectives.

## Report format (`ASSET_RESEARCH.md`)

1. The candidate table from Part 1, ranked by visual match.
2. A one-paragraph verdict: does a buyable asset solve this, yes/no.
3. If no: the route comparison (short) and the recommended route's
   full step-by-step plan from Part 2.
4. Every claim that matters (price, license, triangle count) gets its
   source URL next to it. Anything you could not verify is labelled
   UNVERIFIED.

Stop after the report. No purchases, no downloads of paid assets, no
game changes. The owner and Buckley will review the report and decide
the route before any build is authorised.
