# Bunny Melt

**Live:** <https://colinstephens93.github.io/bunny-pet/>

A cozy one-bunny petting game for the browser. One fluffy lop-eared bunny in a
warm room corner, and the whole game is touching it: pet the bunny and it
squishes, its ears sway, its eyes close and it melts. Feed it, dress it up, and
collect its hidden reactions.

Built with Three.js + TypeScript + Vite. The hero asset is
`public/bunny_lop.glb` (Route 2b **Stage 2** rebuild: **71,488 triangles** —
5,200-triangle body cage + 62,400-triangle merged 12-layer fur shell stack +
2×1,920 eye meshes + a 24-triangle nose leather + a 24-triangle inner-mouth
slot — 21 joints, 5 materials, baked fur maps and a single-draw shell pass
layered by `TEXCOORD_1`; see `ASSET_RESEARCH.md` §6 and BUILD_SPEC §0). Every
piece of scenery is procedural geometry with flat/vertex colours; the hero's
textures are one 1024² albedo, one 1024² normal, a 512² roughness map and a
512² shell tint/alpha map. No sound in v1.

```bash
npm install
npm run dev
```

Open the printed URL, press **Say hello**, then:

- **Drag on the bunny** with a mouse or thumb to pet. The body squishes, the
  ears sway and the contentment heart fills.
- **Drag the room** to orbit (a limited ±0.55 rad azimuth, 1.05–1.45 rad
  polar); **wheel / pinch** to zoom (0.7–1.8 m).
- **Double-tap / double-click** the bunny for a Hop.
- **Food** (carrot, hay, strawberry): drag a snack to the bunny's mouth. Each
  food has a 6 s cooldown and gives +10 contentment.
- **Dress-up**: a pink bow and a small straw hat, each persisted.
- **Moments**: every Sneeze, HeadTilt, Groom and Hop is recorded with a count
  in `localStorage`; first sightings get a tiny toast.

There are no scores, timers or fail states.

## Verification

`?verify=1` disables the overlay and exposes deterministic hooks on
`window.__melt`:

| Hook | Purpose |
| --- | --- |
| `getState()` | contentment, clips, eyes-closed weight, squish, moments, camera, render stats |
| `setContentment(v)` | set the 0–100 meter |
| `playReaction(name)` | play Sneeze / HeadTilt / Groom / Hop / Munch |
| `feed(item)` | direct-feed carrot / hay / strawberry |
| `petStroke(points)` | simulate a stroke path; points are NDC `{x,y}` or world `[x,y,z]` |
| `getPetPath(kind)` | world-space head/back/ear stroke path |
| `setShot('start'\|'face'\|'room')` | fixed framing |
| `setCamera({target,radius,theta,phi})` | arbitrary framing |
| `setUI(bool)` / `setPaused(bool)`, `step(seconds)` | capture control |
| `setAccessory('bow'\|'hat', on)` | dress-up state |
| `getStats()` / `getSceneStats()` / `measureFrames(ms)` | draw calls, triangles, lights, rAF frame times |

Run the runtime gate:

```bash
npm run verify
```

The harness needs the Playwright install used by this workstation. It falls
back to
`C:\Users\colin\Documents\DeepSeek\duramaxsimulatorblender\sandboxforgamedev\node_modules\playwright`
or set `PLAYWRIGHT_PATH`. It writes `verification/runtime-report.json` and
captures `verification/shots/runtime-*.png`.

Re-capture the fixed shots and interaction clips:

```bash
npm run capture
```

This writes `verification/shots/capture-*.png`,
`verification/clips/*.webm` and labelled contact sheets
`verification/clips/*-sheet.png`. The bundled Playwright ffmpeg is used for
frame extraction, and the bundled Python/Pillow for the contact sheets; set
`FFMPEG_PATH` / `PYTHON_PATH` to override.

The full measured gate table and the independent visual critic reports are in
`VERIFICATION_REPORT.md`.

## At a glance

- 60 fps target; DPR cap 2; 18 draw calls at rest (22 max with both accessories
  and hearts), 79,062 unique scene triangles (69,622 rendered including the
  shadow pass), 71,488-triangle hero asset in 6 draws.
- One directional light with a 1024² shadow map, plus hemisphere and ambient
  fill; a soft procedural window pool and wall glow.
- Contentment rises at up to 6.4/s while stroking (scaled by smoothness), decays
  1.5/s (0.75/s above 60), and melts at 75 sustained for 2 s.
- Idle reactions every 20–45 s: Groom 34%, HeadTilt 30%, Sneeze 18%, Hop 18%.
  The first stroke after 12 s of no petting has a 25% chance of a HeadTilt; a
  fast stroke burst has a 10% chance of a Hop (3 s cooldown).
