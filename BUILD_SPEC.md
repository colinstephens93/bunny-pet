# BUILD_SPEC — Bunny Melt (working title)

A one-bunny pet game for the browser, modeled on the GameRush game
"Pet the lop-eared bunny!": one fluffy lop-eared bunny in a cozy room,
and the whole game is touching it — pet it and it squishes, its ears
sway, its eyes close, and it melts. Feed it, dress it up, and collect
its hidden reactions.

This is a NEW project. The Bunny Forest garden (repo `bunny-forest`) is
finished and live; do not modify it. Reuse its proven patterns where
this spec says so (start overlay, verification harness, Pages deploy).

## 0. The star (built — Route 2b Stage 2, 2026-11-29)

`public/bunny_lop.glb` is committed in this repo. The owner-approved v2
remodel (commit `a754a1d`, 2026-11-28) replaced the original v1 model; v2
was superseded on 2026-11-29 by the Route 2b **Stage 1** rebuild (commit
`2609c6e`), and **Stage 2** adds the merged fur-shell pass on top of it. The
2026-11-29 **fix round** then changed only the face (muzzle bake/artefact, eye
size, cheek/muzzle volume and the `Fur_Coat` soft-Y shader) without changing
topology, bones, clips or budgets. The v2 file is recoverable from git history
at `a754a1d:public/bunny_lop.glb`.
Verified facts:
- **72,848 triangles**: 5,200-triangle body cage + 62,400-triangle merged
  shell stack (12 × 5,200) + two 1,920-triangle eyes + two 704-triangle
  fur-overhang eye-lid hoods. **21 joints**, **4 materials**
  (`Fur_Coat`, `Fur_Shell`, `Eye_Black`, `Lid_Fur`),
  2,468,064 bytes, 4 embedded WebP textures (1024² albedo, 1024² normal,
  512² roughness, 512² shell tint/alpha).
- Stage 2 is the sculpt + baked-fur-map + re-skin + shell pass from
  `ASSET_RESEARCH.md` §6.1–6.8: 12 displaced copies of the skinned body are
  joined inner→outer into **one** blended primitive, with the layer coordinate
  in **`TEXCOORD_1`** (`uv1.x = layer/11`). The base body stays opaque; the
  bunny is **6 draws** (body, shell, 2 eyes, 2 lid hoods).
- The correction to the Stage 1 record: the asset was always **9,100
  triangles** (5,200 + 2×1,920 + 2×30). The 10,924 figure in the Stage 1
  report was an arithmetic error, not a different build, and is corrected
  wherever it appeared.
- SHA-256 `c1d33781d80bd7e9994f2c0508abf44503528ceca667c88c91f4061fc7673893`,
  pinned by the verification harness. Meshopt-compressed
  (`EXT_meshopt_compression`), decoded by Three's bundled `MeshoptDecoder`.
- 2026-11-29 fix round: the pale muzzle artefact is gone and the eyes measured
  3.1–3.2 % of bunny width; the round-3 critic still failed the "reads rabbit"
  goal on the black button nose/mouth, the missing eye lid/overhang and the
  illegible pad/cheek boundary.
- 2026-11-29 **round 4** (final authorised round): the nose and mouth meshes are
  replaced by a fur-coloured two-lobed muzzle pad drawn into the head sculpt,
  with a bind-pose Y philtrum + thin mouth line in the `Fur_Coat` fragment
  shader; each eye gains a fur-overhang lid hood (2 × 704 tris, one draw each)
  with a feathered alpha edge; the lower face is flared to ~5.7 % wider than
  the eye line. Runtime harness 55/55, fringe p95 5–6 px desktop / 5 px phone,
  deploys 12/12. The round-4 critic verdict is **FAIL at major, 6.5/10**: the
  muzzle rebuild passes, but the eye integration and pad/cheek legibility are
  partial. Details in `verification/visual-critic-stage2-round4.md` and
  `VERIFICATION_REPORT.md` §6.
- Art source: `art/fur/*.png`; fully reproducible from `tools/blender/`
  (`build_bunny.py` → `bake_maps.py` → `assemble.py`; `analyze_density.py`
  measures per-region texel density).

- Bones include: Root, Spine, Chest, Neck, Head, Jaw, Tail, 4 legs
  (upper+lower), and per-ear 3-bone chains: Ear_L/Ear_Mid_L/Ear_Tip_L
  and Ear_R/Ear_Mid_R/Ear_Tip_R.
- Animation clips in the file: `Idle`, `IdleBlink_Eye_L`,
  `IdleBlink_Eye_R`, `EyesClosed` (both eyes, one clip), `Sneeze`,
  `HeadTilt`, `Hop`, `Groom`, `Munch`, `Melt`.
- Eyes are separate mesh nodes (Eye_L, Eye_R + highlights) whose scale
  the blink/closed clips key. Blink in game = play the blink clips on
  a randomised 2.5–5 s timer if the mixer setup makes that awkward,
  the eye meshes may be scaled directly — visual result is the gate,
  not the mechanism.
- The bunny faces +Y in glTF space (Three.js: rotate so it faces the
  camera at start). It stands ~0.63 units tall in the file; scale the
  group so the bunny is ~0.55 m in scene units (1 unit = 1 m).

## 1. Stack and hard rules

- Three.js + TypeScript + Vite, npm, no game engine, no new runtime
  dependencies beyond `three` (and its addons via the standard
  `three/addons/` path for GLTFLoader / OrbitControls if wanted —
  camera control is custom-limited, see §4; do not import
  OrbitControls' defaults wholesale).
- No downloaded assets, no textures. All scenery is procedural
  geometry with flat/vertex colours and simple materials, in the same
  visual family as the bunny's flat materials.
- Touch-first: every interaction is Pointer Events and must work
  identically with mouse and thumb. No pointer lock anywhere.
- Performance: target 60 fps on a mid phone. DPR cap 2. Total scene
  triangles ≤ 120,000. Scene draw calls ≤ 24. One directional light
  with shadows (1024 map) + hemisphere/ambient fill.
- The existing garden verification pattern applies: a `?verify=1`
  mode that skips overlays and exposes deterministic hooks (§8).

## 2. The room (cozy corner diorama)

A small room corner, framed like a stage — the bunny is the hero,
the room is a hug around it:
- Floor: warm wood-tone plane (flat colour bands or vertex-colour
  plank stripes, no texture), ~6 m × 6 m visible area.
- Two walls (back and left) in a soft cream/plaster colour; a baseboard
  strip. A window shape on the back wall: bright warm emissive plane
  with a simple frame + cross muntins, positioned so its light rakes
  across the bunny. The key directional light shines from the window
  direction, warm colour (~#ffd9a8).
- A round rug under the bunny (flat cylinder, two-tone rings, soft
  pastel), and a plump cushion the bunny sits/loafs on (rounded box or
  squashed sphere, pastel gingham-flat colour — no texture).
- Props (keep few and chunky-cute, all procedural): a small potted
  plant, a hay/food basket, a framed picture on the wall (simple
  carrot motif made of shapes), a tiny bookshelf or stack of books,
  a teacup. Total props ≤ 8 objects. Nothing may compete with the
  bunny for the eye.
- Lighting/mood: warm late-afternoon. Soft shadows. Background beyond
  the room = the wall colour fading to a warm vignette via fog or a
  large gradient backdrop — no sky, no outdoor scene.
- Dust motes: ~40 tiny floating sprites drifting in the window light
  (cheap points), subtle.

## 3. The petting loop (the game — everything else serves this)

Pointer down + move with the ray hitting the bunny = a stroke.
Track stroke path, speed, and which body region (head / back / side /
ears — approximate by hit point relative to the bunny group).

Layered responses, all required:
1. **Squish.** While stroking, the body compresses: scale the Spine
   and Chest bones (or the bunny group above the cushion) down in Y
   by up to ~8% and out in X/Z by ~half that, proportional to stroke
   speed with a spring back to 1.0 (stiff spring, slight overshoot).
   The squish must be visible in a still frame at mid-stroke.
2. **Ear sway.** The ear bone chains get procedural spring sway:
   stroke direction pushes the ears (base → mid → tip with lag),
   plus a constant gentle idle sway. While contentment is high the
   ears progressively droop (added base rotation) until they rest
   fully draped.
3. **Head lean.** The head tilts/leans a few degrees toward the
   stroke side and dips slightly under strokes on the head.
4. **Contentment meter (0–100).** Rises while stroking at a rate
   scaled by stroke quality (smooth continuous strokes > frantic
   tapping; cap the rise rate so reaching melt takes ~15–25 s of
   petting). Decays ~1.5/s when not petted, slower while high.
   - ≥ 35: blink rate slows; EyesClosed blend begins (crossfade
     weight on the EyesClosed clip or equivalent eye scale).
   - ≥ 60: eyes fully closed while petting continues; ears fully
     drooped; occasional soft heart/sparkle particles (≤ 12 alive).
   - ≥ 75 sustained 2 s: **Melt** — play the Melt clip (blended over
     ~1 s) and hold the melted loaf while petting continues or
     contentment stays ≥ 60. Releasing back under 40 eases out of
     Melt to Idle over ~1.5 s.
5. **Sounds: none in v1.** (Parked deliberately.)

Animation plumbing: THREE.AnimationMixer. Idle always as base layer.
One-shot reactions (§5) play as full-body clips with crossfade
in/out (0.15–0.25 s) and temporarily suspend the procedural ear
layer's *additive* part if it fights the clip — the squish layer
never fully disables. EyesClosed is a blendable layer, not a
replacement for Idle.

## 4. Camera

- Perspective, fov 35. Default framing: bunny centred slightly low,
  ~1.1 m away, at bunny eye height, the window visible over its
  shoulder. The first screen must read instantly: cute bunny, cozy
  room, "pet me."
- Drag on empty room = orbit: azimuth ±0.55 rad, polar 1.05–1.45 rad,
  smooth damped. Pinch / wheel = zoom 0.7–1.8 m. Drag on the bunny =
  petting (§3) and must NOT orbit.
- Double-tap / double-click the bunny = it does a Hop (and it counts
  as a reaction sighting, §5).

## 5. Reactions and the Moments list

Hidden reactions, each a clip already in the GLB: **Sneeze,
HeadTilt, Groom, Hop.**
- Idle scheduler: every 20–45 s (randomised), if the player is not
  mid-stroke and contentment < 75, play one reaction (weighted:
  Groom and HeadTilt common, Sneeze and Hop rarer).
- Petting triggers: a very fast stroke burst has a small chance to
  trigger Hop; the first stroke after a long idle has a chance to
  trigger HeadTilt. (Exact probabilities are yours; report them.)
- **Moments:** every time a reaction plays, record it (name + count)
  in a simple panel (§6) persisted in localStorage. First-time
  sightings get a tiny toast ("New moment: Sneeze!").

## 6. Feeding and dress-up (light, but real)

- **Food:** a food button opens a small tray with 3 items: Carrot,
  Hay, Strawberry (simple procedural meshes). Drag an item: it
  follows the pointer; release within ~0.25 m of the bunny's mouth →
  the bunny plays **Munch**, the item shrinks in 3 bites and is gone,
  contentment +10. Release anywhere else → item animates back to the
  tray. Feeding has a 6 s cooldown per item type (tray greys it).
- **Dress-up:** a dress button toggles two accessories, each a simple
  procedural mesh parented to the Head bone: a **bow** (two cones +
  knot sphere, pink) sitting by the left ear base, and a **straw hat**
  (flat cylinder brim + dome, tan) tilted on top. Toggles persist in
  localStorage.

## 7. UI and start screen

- DOM overlay in the garden's proven pattern, styled soft/rounded:
  - Loading state with real progress (asset = the GLB; scene build).
  - Title state: game title **"Bunny Melt"**, subtitle "a very
    pettable bunny", one button **"Say hello"**. Under it, one line:
    "Drag on the bunny to pet · drag the room to look around".
  - No pause state needed (no pointer lock); the overlay only
    appears at load.
- In-game UI (DOM, ≥44 px targets, bottom-right round menu button
  like the reference): buttons for Food, Dress-up, Moments, and a
  small heart meter (top-left) showing contentment as a filling
  heart or bar — subtle, pastel, never gamified-looking.
- All UI text is plain and friendly; no scores, no timers, no fail
  states anywhere in the game.

## 8. Verification (the harness is part of the deliverable)

- `?verify=1`: overlay disabled, deterministic hooks on
  `window.__melt` exposing at least: contentment value, setContentment(v),
  playReaction(name), feed(item), petStroke(points) (simulate a
  stroke path), and state reads (current clips playing, eyes-closed
  weight, squish scale).
- Fixed shots (1280×800 and a phone viewport 390×844): (a) start
  framing, (b) close face, (c) room three-quarter.
- Interaction clips for the critic (scripted via the hooks, ~6 s
  each): petting-to-melt (strokes → squish visible → eyes close →
  Melt), feeding a carrot, and one forced reaction (Sneeze).
- Numeric self-checks in the report: squish Y-scale at mid-stroke
  (target ≤ 0.94), contentment after a scripted 10 s stroke
  (≥ 60), eyes-closed weight at contentment 80 (≥ 0.9), Melt active
  after the sustained-threshold script, fps/frame times on the
  capture machine, draw calls, triangles.
- **Visual critic**: independent, sees only the shots and clips,
  grades on the stylized-cute rubric: bunny appeal at close-up,
  softness/squish readability, ear life, room coziness, UI fit.
  Max 2 rounds. PASS = max severity minor.

## 9. Budgets and gates (all must be reported)

- Runtime invariants: your harness's checks, all passing.
- Avg frame ≤ 16.7 ms and p99 ≤ 25 ms on the capture machine
  (named), at 1280×800 DPR 1 and at phone viewport DPR 2.
- Draw calls ≤ 24, total triangles ≤ 120k, GLB unmodified
  (report its hash; it must match the committed file).

## 10. Deploy

Same GitHub Pages pattern as bunny-forest: Vite base
`/bunny-pet/` for builds only, `.github/workflows/deploy.yml`
(checkout → Node 20 → npm ci → build → configure-pages →
upload-pages-artifact dist → deploy-pages), README with the live
URL https://colinstephens93.github.io/bunny-pet/. Commit in two
steps like last time: (1) the game, (2) the deploy setup. Push both.

## DONE WHEN

- The game builds and deploys; the live URL serves it.
- A visitor can: load → Say hello → pet the bunny with mouse or
  thumb and watch it squish, sway its ears, close its eyes, and
  melt; feed it all 3 foods; toggle both accessories; orbit and
  zoom; see at least the scheduled reactions over a few minutes;
  and find their sightings in Moments.
- All §9 gates reported and passing, and the visual critic's max
  severity is minor — or the 2 rounds are spent and the remaining
  items are reported honestly, as always.
