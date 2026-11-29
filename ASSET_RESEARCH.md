# ASSET_RESEARCH.md — the hero bunny: can we buy the reference look, or do we have to make it?

**Prepared for:** the owner, and Buckley for review
**Date:** 28 November 2026
**Scope:** RESEARCH ONLY. Nothing was purchased, downloaded, subscribed to, or changed in the game.
The only file written is this report.
**Judged against:** the attached reference screenshot, `EE34C0D7-…-photo-EDEC123C-3CB8-430D-8E5C-7AA12EC7112B.jpg`
(1179 × 2556 iPhone capture of gamerush.jp, sha256 `48d27a39…a1e19`).
**Current hero asset:** `public/bunny_lop.glb` (v2), SHA-256 `dfd2fb1c8f9af920ee929c76993604a34916903ac0d380091c417ae84f9e8ff4`.

---

## 0. TL;DR

1. **No buyable asset solves this.** I checked 40+ candidates across Sketchfab, CGTrader, TurboSquid,
   Fab, Unity Asset Store, Superhive (ex-Blender Market), BlenderKit/Blendkit, itch.io, Gumroad and one
   purpose-built three.js catalogue. **Zero** are a realistic, fluffy, **lop-eared**, rigged, phone-ready
   bunny. The only lop-eared full-body models I found are a 1.5 M-poly AI scan, a 3D-print bust and a
   flat-shaded 2 k-tri three.js rabbit with a "lop" toggle — none of them usable as the hero.
2. **The licence wall is worse than the art wall.** Our bunny is a `.glb` fetched by the browser, so it is
   publicly downloadable by anyone. Most marketplace licences forbid exactly that ("may not redistribute",
   "must not be easily pulled out", "not on a standalone basis"). Verified examples in §3.4. Only CC0/CC-BY
   assets, or an asset we make ourselves, are clean.
3. **The reference is a real-time fur render, not a textured toy.** The tell is the silhouette: it breaks
   into 2–6 px clusters of hair with gaps (§1). A baked texture cannot do that — the outline stays a polygon
   edge. Any route that skips geometry-level fuzz caps out around 60%.
4. **Recommendation: Route 2b — rebuild in Blender + baked fur maps + one merged fur-shell pass, re-skinned
   to the existing 21-bone armature so all 10 clips survive.** Free (Blender only), ~3–4 builder-days,
   ~65 k triangles and 3–4 draw calls for the bunny (inside every budget), and an honest **~78% match to
   the reference at the mandatory close-up** (range 72–84%), versus ~38% for the current model.
5. **Do not use AI image-to-3D for this.** Every tool produces one smooth textured surface, no tool except
   Rodin can name bones at all, and none of them can make a fur silhouette (§5). It is at best a
   sculpt starting point — which is more work than sculpting from the reference.

---

## 1. What the reference actually is (measured, not adjectives)

I measured the screenshot directly (Python/Pillow, mask on saturated orange fur) and cropped it 2–5× to
read the surface. Numbers below are in screenshot pixels unless stated.

| Property | Measurement | What it means for us |
|---|---|---|
| Bunny bounding box | **1,058 × 1,049 px** (≈ 90% of frame width) | Nearly **square silhouette**; it fills the frame. Camera is close, near-orthographic, bunny at eye level. *(Hue-mask measurement; the left ear is partly behind the UI, so treat as ±3%.)* |
| Eye line | **27% down** from the crown | Eyes sit high because the skull dome above them is big. |
| Eye size / shape | ~**40 × 55 px**, ~6.5% of head width, vertical teardrop, **no catchlight** | Small bead eyes, half-buried; fur overlaps the inner corner. The current model's big black discs with a white specular dot are the single biggest "toy" tell. |
| Ear tips | **85–90%** of body height (floor = 100%) | Ears drape to *almost* the floor, ~10–15% of total height above it. |
| Widest point | **35–45%** of height (ears + cheeks) | The ears are the widest thing, not the hips. |
| Fur colour | median **#975D32**; shadow p10 **#834C24**; lit p90 **#AB7150**; under-ear **#864B21** | A **deep ginger sienna**, much richer than the current `Fur_Cream` **#E6B780** (≈1.5–2.5× too bright per channel, and less saturated). |
| Fur grain | fine speckle at **1–2 px** at 1179 px wide, plus **directional streaks** on the ears (down-and-out) | Grain is high-frequency *and* anisotropic — combed, not noise. |
| Silhouette | ragged **2–6 px** fringe of isolated dot clusters **with gaps**, most visible on the ear outline, back and crown | This is the signature. It is consistent with an alpha-tested **shell/card fur pass** (the dots are strand cells clipped per layer), not a normal map. |
| Shading | soft warm key from upper-front-left, contact shadow under the body, AO under the chin and in the ear fold, almost no specular | Soft, low-contrast, warm. No rim light. |
| Face | eyes half-buried; nose a barely-visible warm triangle; mouth a **faint crease**; two big cheek mounds making a shallow **W**; no cream muzzle patch | The muzzle is the *same fur colour* as the face. No pink nose ball, no cream mask, no mouth line mesh. |

**Mechanical consequence.** The reference bunny's fuzz is geometry: there is no way to reproduce hair
that breaks the outline using albedo/normal maps on a smooth mesh. That single fact decides the route
comparison in §5 and disqualifies the "make it prettier with textures" shortcut.

---

## 2. The contract a replacement must meet (verified against the repo, not the brief)

### 2.1 The asset, as it actually is

| Fact | Value | How verified |
|---|---|---|
| Triangles | **1,884** | parsed the GLB JSON chunk |
| File | **231,012 bytes**, SHA-256 `dfd2fb1c…9e8ff4` | GLB parse + `verification/runtime-report.json` |
| Joints | **21**, skin `BunnyArmature` | GLB parse |
| Materials | **6**: `Fur_Cream`, `Fur_Light`, `Pink`, `Mouth`, `Eye_Black`, `Eye_Highlight` | GLB parse |
| Textures / images | **0 / 0** | GLB parse |
| Clips (10) | `Idle`, `IdleBlink_Eye_L`, `IdleBlink_Eye_R`, `EyesClosed`, `Sneeze`, `HeadTilt`, `Hop`, `Groom`, `Munch`, `Melt` | GLB parse |
| Blink mechanism | **node-scale channels on nodes named `Eye_L` and `Eye_R`** (`EyesClosed` keys both, blink clips key one each) | GLB parse |
| Geometry nodes | `Eye_L`, `Eye_R` (material `Eye_Black`), 2 highlight nodes (`Eye_Highlight`), 2 small `Pink` meshes, body `Bunny` (4 materials → **4 primitives**, 10 primitives total) | GLB parse |
| Bones | exactly the 21 names in the brief; verified chain `Root → Spine → Chest → Neck → Head → Jaw`, ears and eyes parented under `Head`, `Tail` under `Spine`, leg uppers under `Chest` | GLB hierarchy parse |
| Generator | `Khronos glTF Blender I/O v4.2.70` (Blender 4.2) | GLB asset metadata |

### 2.2 What the code assumes (these are the real coupling points)

Read in `src/bunny.ts` and `src/main.ts`:

- **Bones are found by name and the load throws if any is missing** (`findBone`, lines 76–103). The 13 names it
  looks up explicitly are `Root, Spine, Chest, Neck, Head, Jaw, Tail, Ear_L, Ear_Mid_L, Ear_Tip_L, Ear_R,
  Ear_Mid_R, Ear_Tip_R`; the legs are animated only by clips.
- **Eyes are found by material name**, not node name: `Eye_Black` → the meshes whose Y-scale is driven for
  blinking; `Eye_Highlight` → the catchlights paired to the nearest eye (lines 116–158). A replacement with
  painted-on eyes breaks the blink layer outright.
- **`Jaw` tracks are stripped from every clip** because the supplied jaw animation folded the muzzle into the
  head (lines 163–165). If the new rig's jaw is correct, this filter can stay or go — the safe choice is to
  leave it and keep the muzzle rigid.
- **The ear code contains a model-specific hack**: `ear.rotation.y += sign * 1.15` (line 369) exists to un-fold
  v2's odd ear flaps. A new, properly draped ear needs this block retuned or removed, and the sway
  amplitudes re-derived (lines 356–376).
- **Squish scales `Spine` and `Chest` in Y** and widens X/Z (lines 313–322), then applies a whole-body scale.
  The new rig must keep those two bones as meaningful body-spine bones, not leaf bones.
- **Scale/placement**: `group.scale = 0.887` and the group is sat on the cushion using
  `bunny.bounds.min.y * 0.887` (`main.ts` line 340). A model of a different height needs the constant changed
  or the export normalised to the same 0.63-unit height.
- **Bunny faces +Y in glTF space** and the group is rotated π to face the camera.

### 2.3 Budgets, measured (not quoted)

From `verification/runtime-report.json` (capture machine: LAPTOP-AJ19TD1U, Intel Ultra 7 256V + RTX 4050
Laptop, Chromium 158, 1280×800 DPR1):

| Budget | Limit (BUILD_SPEC §1/§9) | Current measured | Headroom for the bunny |
|---|---|---|---|
| Scene triangles | 120,000 | 16,466 rendered / **9,458 room geometry** | ~110 k (brief suggests capping the bunny at ~80 k) |
| Draw calls, at rest | 24 | **20** | 4 |
| Draw calls, with bow + hat + hearts | 24 | **24** | **0** |
| Frame time (laptop, not a phone) | avg ≤16.7 ms, p99 ≤25 ms | avg 16.66, p99 16.8 (both viewports) | at the vsync cap — no room for a big regression |

**Correction to the brief:** the brief allows "~6 draw calls" for the bunny. The measured truth is tighter —
the scene already sits at the 24-call ceiling once both accessories and heart particles are alive. The
current bunny is **10 primitives** (4 materials on the body, 6 other meshes) and is therefore a large share of
the 20 at-rest calls — some room props are simply frustum-culled on the default framing, which is why 16 room
meshes + 10 bunny primitives do not report as 26 calls. A replacement must be **≤10 calls, ideally 3–4** —
and 3–4 is easy, which is one more argument for a purpose-built asset.

---

## 3. Part 1 — the candidate table

**How I judged:** opened the product page, read price/licence/specs as rendered, and compared the asset's
*own* screenshots to the reference at face framing. A cute cartoon bunny is a reject. "Fur" only counts if
it is something the .glb can carry (baked maps, shells, cards) — particle hair dies on export.
`UNVERIFIED` = I could not see that field on a page (blocked/JS-only); I never guessed a number.

### 3.1 Ranked by visual match (closest first)

| # | Asset (store) | Price USD | Formats | Tris | Fur: where it comes from | Rig / ear bones | Licence, in plain words | Verdict |
|---|---|---|---|---|---|---|---|---|
| 1 | **Cute Chubby Bunny** — [Fab](https://www.fab.com/listings/2e45d00b-c633-4b52-8eb0-45a9087b2e76) | **$9.99** (sale price as shown) | UE, Blender, FBX, **GLB/glTF/USDZ** | **5,444** (2,835 v) | 2K base colour + normal; fuzz is sculpted silhouette + normal map, no shells | Rigged, **18 bones**; separate ear bones not stated | Fab EULA: commercial use OK incl. free games, but **may not resell or redistribute on a standalone basis** → a public `.glb` breaches it | **needs re-rig** — right chubby loaf, bead eyes and warm coat, but tagged Toon/Stylized: it reads as plush, and the ears are upright stubs |
| 2 | **Animalia — European Rabbit** — [Fab](https://www.fab.com/listings/0bca0ffe-e6ba-4c9b-82b3-8939229998ba) | **$59.99** | UE, Unity | not stated (LODs) | 2K maps + **gFur** shells/cards (a UE plugin — the fur is a shader/plugin feature, not in the mesh) | Maya + 3ds Max rigs; ear bones not stated | Fab EULA — no standalone redistribution | **needs re-rig** — the most photoreal fur in the sweep, but a wild European rabbit: tall upright ears, not cute |
| 3 | **Realistic Rabbit 3D Model 2.0** — WildMesh 3D, [Sketchfab](https://sketchfab.com/3d-models/realistic-rabbit-3d-model-20-fbde3edd6fde4fc5a9f202dfd120b32e) | price not shown (Patreon/Fab download) | FBX, OBJ, BLEND | **9.2k** | PBR textures, realistic anatomy; fur source not stated | **Rigged + 30 animations**; ear bones not stated | ⚠️ Page text: *"This version is for personal use only. Commercial use is allowed only for versions purchased on Fab or Patreon"* | **needs ear remodel + licence purchase** — best triangles/rig package anywhere, but upright wild-rabbit ears and a personal-use trap |
| 4 | **White Rabbit Rigged** — [Fab](https://www.fab.com/listings/b239be0e-3f74-45c1-8973-956143e13ee8) | **$199.99** | UE5, Unity 6, FBX, **GLB (skinned)**, 3ds Max, OBJ | **3,910 polys** | 10×4096 + 3×1024 maps; **V-Ray Fur groom** in 3ds Max — dies on glTF export, the GLB gets textured skin | **81 bones incl. ears**, no animations | Fab EULA — no standalone redistribution | **needs ear remodel + recolour** — the best rig and the best fur, white and upright, $200, zero clips |
| 5 | **Mrs White Bunny in an outfit** — tochechka, [Sketchfab](https://sketchfab.com/3d-models/mrs-white-bunny-in-an-outfit-0c797b6c13a444148cde5a9e5ed97eb0) | **free** | .blend + .fbx | **48.3k** | 2K + 4K maps; **a separate fur mesh** — the only genuine fuzz geometry in the whole sweep | no rig stated | **CC-BY 4.0** — commercial *and* redistributable with credit to **tochechka** | **needs re-rig + restyle** — white, upright, wears an Easter dress; but legally clean and it proves fur-mesh bunnies exist |
| 6 | **Peach Lop Rabbit** — alexokov, [CGTrader](https://www.cgtrader.com/3d-models/animal/other/peach-lop-rabbit) | **$1.50** (list $2.99, −50%) | FBX (24.3 MB) | **~1.5 M polys** (AI-generated, Hunyuan badge) | PBR textures incl. normal; fur is **baked only** | **not rigged**, no animations | CGTrader Royalty Free (no AI) **but the page carries an "AI GENERATED" badge**; RF permits in-game use, not public distribution of the file | **needs retopology + re-rig** — the only *photoreal* lop-eared full body I found on a marketplace, and it is a 1.5 M-poly scan |
| 7 | **Hare** — RabbitMacht, [Superhive](https://superhivemarket.com/products/hare) | **$31.85** (sale; $49) | not stated (Blender 2.79/Cycles); no glTF mentioned | **1,334 polys** realtime | particle hair for renders; realtime mesh uses PBR + "Diffuse, Fresnel, SSS, Hair, Normal" **maps** | rigged + hop cycle; ear bones not stated | Superhive RF: *"You may not resell, redistribute, or repackage the purchased product"* | **needs re-shape + re-export** — genuinely furry and rigged, but a hare with upright ears and no GLB |
| 8 | **Rabbit** — alltoai, [CGTrader](https://www.cgtrader.com/3d-models/animal/mammal/rabbit-c325c9dc-a445-4609-8cb4-3434df1e38bf) | **$4.50** (list $15) | **BLEND 5.3 only** + PNG | **38,224** | 2048² baked; "realistic fur details" = texture | rigged/weighted **but bendy bones** (Blender-only; dead on glTF export) | CGTrader RF (no AI), commercial, no attribution | **needs re-rig** — closest to a game-ready poly count and still unshippable because of the rig format |
| 9 | **Rabbit Family** — [Fab](https://www.fab.com/listings/804e5dd2-fd29-4305-a995-8f4804359590) | **$14.99** (sale; $29.99) | UE, Blender, FBX, OBJ, **GLB/glTF/USDZ** | **7,800** (mobile 1,800) + 4 LODs | 4K albedo+alpha/AO/rough/normal | **41 bones**, 50+ anims; ear bones not stated | Fab EULA — no standalone redistribution | **needs ear remodel** — solid mobile game asset, semi-realistic, upright ears, toy-ish face |
| 10 | **Bunny Rabbit (Game Ready)** — [Fab](https://www.fab.com/listings/35155e12-be4f-485b-a649-9264a2cad736) | **$19.99** (sale; $39.99) | UE, Blender, FBX, OBJ, **GLB/glTF/USDZ** | **5,274** | 4K PBR, 15 textures; smooth painted fur, no fuzz silhouette | rigged, 44 anims; ear bones not stated | Fab EULA — no standalone redistribution | **needs re-rig** — upright domestic rabbit, reads smooth/plastic |
| 11 | **Rabbit / Bunny + LOD** — [Unity Asset Store](https://assetstore.unity.com/packages/3d/characters/animals/rabbit-bunny-lod-281865) | **$9.99** | Unity package (no glTF) | 5,410 / 514 / 124 (LODs) | not stated; preview shows fuzzy texture, bead eyes | rigged not stated; upright ears | Unity EULA: commercial use OK but the asset must be **embedded** so it is not "a substantial portion"; per-seat (2 computers); no standalone redistribution | **needs re-rig + ear remodel** — surprisingly good fuzzy sculpt, Unity-only |
| 12 | **Realistic Rabbit Fur model pack** — vfxcgartist, [CGTrader](https://www.cgtrader.com/3d-models/animal/mammal/realistic-rabbit-fur-model-pack) | **$16.50** (list $55, −70%) | FBX, OBJ, BLEND, **glTF**, Unity, ABC, C4D, MAX, Marmoset | **1 k / 10 k / 100 k LODs** | **4096²** PBR set incl. normal, non-overlapping UVs | **not rigged**, upright ears | CGTrader RF, but **"AI GENERATED"** badge | **needs re-rig** — best delivery format anywhere (glTF + a 1 k-tri mobile LOD), still a static wild rabbit |
| 13 | **Realistic White Rabbit Bunny** — ali3dexpress, [CGTrader](https://www.cgtrader.com/3d-models/animal/mammal/realistic-white-rabbit-bunny) | **$6.30** (list $9) | BLEND 5.1 (Eevee), OBJ, FBX, **glTF**, PNG | **31,200** | PNG set, "fur surface appearance" baked | **not rigged**, upright, white | CGTrader RF (no AI) | **needs re-rig** — glTF-ready and cheap, wrong colour and wrong ear carriage |
| 14 | **Rabbit** — Gaitkit (three.js-native) — [asset](https://gaitkit.com/asset/rabbit) | **$3** one-off | **GLB 467 KB**, OBJ, .mjs | **2,144** | **one vertex-colour material, no textures**; a "fluffy" knob adds angora *silhouette geometry* only — flat-shaded, not fuzzy | **explicit `ear_L`/`ear_R` bones**, `Hop` + `Alert` clips; has a `lop` ear knob and a `cream` coat | *"No selling, sharing or giving away specimens or their files … in packs, templates, asset stores, libraries or **repositories**"*; distribution only if *"people cannot easily pull it out"* ([licence](https://gaitkit.com/license)) | **unusable** — conceptually our exact bunny (lop + cream + 1 draw call) and the visual opposite of soft: a public `.glb` is precisely what its licence forbids |
| 15 | **Stylized Bunny Character, 4 modular ears** — [itch.io](https://lunie3d.itch.io/stylized-bunny-character-rigged-animated-4-modular-ears) | **$10.50** (sale; $15) | .blend + .fbx + PNG — **no GLB** | **10,832** | base colour only (512/1024/2048) | fully rigged, **4 ear styles, ears rigged to jiggle** | not stated on the page | **needs glTF conversion + restyle** — cheapest rigged bunny with swappable ears, cartoon |
| 16 | **Cute Standing Lop-Eared Bunny** — [CGTrader](https://www.cgtrader.com/3d-print-models/art/sculpture/cute-standing-lop-eared-bunny) | **$9.00** | STL (print) | not stated | none | none | print-model licence | **unusable** — it is a 3D-print sculpture |

### 3.2 Rejected without a table row (one line each)

- **Bunny Rabbit** (Courtney_B, Sketchfab) — 1.9 M tris, **NoAI** badge, **no price, no licence block, no download** → not acquirable.
- **Low poly rabbit** (Tin3D, Sketchfab) — free, CC-BY, 502 tris, 3 anims: cleanest licence in the sweep, flat-shaded, zero fuzz.
- **Cute bunny** (Sod's Low, Sketchfab) / **Kenney Cube Bunny** (CC0) — voxel/blocky; licence perfect, look impossible.
- **Barnaby**, **Bonny**, **Cute Stylized Rabbit**, **White Rabbit** (Niwashi, Unity free), **LowPoly Rabbits**, **Poly Art: Rabbit**, **Cartoon Rabbit** (3DDisco, $11.70) — cartoon/toy/low-poly: the brief's explicit reject category.
- **Nanachi**, **Lola Bunny**, **Big Chungus**, **Lopunny**, **Bunny DVA**, **Jax** (itch, $36, anthropomorphic fan character) — licensed IP / anthro avatars, unusable in a shipped game.
- **Rabbit BW ANIMATED RIGGED FUR** (TurboSquid 1930578) — photoreal, but **6 particle-fur systems**: bald on glTF export, upright ears; TurboSquid price/licence **UNVERIFIED** (site returns HTTP 403 to this environment).
- **Lop-Eared Rabbit Head Sculpture + hat/bow-tie/top-hat** (TurboSquid 1978669 / 1978977 / 1984961 / 1984988) — the *only* genuine lop files on TurboSquid: 500 k–1 M-poly ZBrush **print busts**, head only. **UNVERIFIED** pricing.
- **Rabbit base 2.0**, **The Shia Bunnia** (Gumroad), **Alexa Anthro Rabbit** (ArtStation), **Knitted Toy Bunny** / **Banny** (BlenderKit) — anthro avatars, knitted toys, or particle-hair-only; Gumroad and BlenderKit pages are client-rendered so price/licence are **UNVERIFIED**.
- **Quaternius LowPoly Animated Animals** — FBX/OBJ/Blend, flat-shaded, no GLB.

### 3.3 Search coverage (so you know what "no" means)

| Source | What I searched | Result |
|---|---|---|
| Sketchfab | lop bunny, lop-eared rabbit, holland lop, fluffy bunny rigged, realistic rabbit | Only realistic rigged rabbits are **upright-eared**; one lop result total and it was a girl wearing ears |
| CGTrader | lop rabbit, lop-eared bunny, realistic rabbit rigged, holland lop | 2 lop hits: a 1.5 M AI scan and a print statue; everything else upright or cartoon |
| TurboSquid | lop rabbit, lop-eared bunny, holland lop, realistic rabbit rigged | **HTTP 403 to every page** — existence/descriptions only from search snippets; all prices **UNVERIFIED**; only "lop" files are print busts |
| Fab | lop, holland lop, floppy ears rabbit, bunny, rabbit | **nothing** for "lop"; realistic fur exists but upright-eared; prices from listing pages |
| Unity Asset Store | bunny, rabbit, lop | 5 unrelated results for "lop rabbit"; the good fuzzy one is upright and Unity-only |
| Superhive (ex-Blender Market) | lop rabbit, bunny rigged, fur rabbit | Hares and cartoon bunnies; the furry ones are particle-hair renders |
| BlenderKit → **Blendkit** | rabbit, bunny | renaming broke every URL; asset pages are client-rendered, so **all prices/polycounts UNVERIFIED** |
| itch.io | bunny asset pack, rabbit 3D rigged, lop rabbit | 17 tag results + 33 "lop rabbit" hits, all stylized/pixel |
| Gumroad | lop bunny 3D, rabbit fur Blender | fully client-rendered → **no verifiable price or licence**; only anthro avatars |

### 3.4 The licence wall (this matters more than the art)

Our deployment is a static GitHub Pages site that loads `bunny_lop.glb` over HTTP. **Anyone can download the
asset.** Verified terms that conflict with that:

- **Superhive (ex-Blender Market) Royalty Free** — *"You may not resell, redistribute, or repackage the purchased product
  without explicit permission from the original creator"*
  ([terms](https://superhivemarket.com/page/royalty-free-license)).
- **Gaitkit** — no sharing the files *"in packs, templates, asset stores, libraries or repositories"*; shipping is
  fine only *"as long as people cannot easily pull it out to use it as an asset of their own"*
  ([licence](https://gaitkit.com/license)).
- **Fab EULA (per listing)** — *"may not resell or redistribute the asset for free on a standalone basis"*.
- **Unity EULA** — the asset must be embedded so it is not *"a substantial portion"* of the product; per-seat.
- **WildMesh** — the free Sketchfab version is *"for personal use only"*.

Some stock licences (TurboSquid RF, CGTrader RF) do permit use inside a game even when the game is
downloadable — but a raw `.glb` in a public repo is at best a grey area, and at worst exactly the "standalone
redistribution" the others explicitly ban. **This is not a box I can tick.** Practical rule: **only CC0, CC-BY
(with credit), or an asset we own is safe in this architecture.**

The Fab and Unity phrasings above are as summarised on the listing pages; I did **not** fetch the full EULA
documents, so treat those two as **UNVERIFIED quotations**, not legal advice.

### 3.5 What "buying" would actually cost, if we bought

Best bases, and the work left on each:

- **Cute Chubby Bunny ($9.99, 5,444 tris, rigged)** — closest feel; would need the ears re-sculpted into drapes,
  the face made realism-adjacent, fur rebuilt as shells, and a licence permission email. ~2 builder-days on top
  of the price, and the result is still toon.
- **Realistic Rabbit 2.0 (WildMesh, 9.2k, rigged, 30 anims)** — the only realistically *rigged* rabbit; needs
  a commercial Fab purchase, ear rebuild, and its fur is texture-only. Then still a wild rabbit, not a loaf.
- **Mrs White Bunny (free, CC-BY, separate fur mesh)** — the only asset with real fuzz geometry and a clean
  licence; but white, upright, dressed, unrigged. A rebuild wearing someone else's mesh.

None of those is less work than sculpting from the reference, and all of them end at a worse place.

---

## 4. Verdict: does a buyable asset solve this?

**No.** Not one candidate is simultaneously lop-eared, realistically fuzzy, rigged to a nameable skeleton,
within 80 k triangles, and legally redistributable as a public `.glb`. The best-looking candidates are upright
wild rabbits whose fur is a **render-time** effect (particle hair, V-Ray fur, gFUR) that does not exist in a
`.glb`; the only photoreal lop-eared bodies are an unrigged 1.5 M-poly AI scan and a print bust; and the
licences on everything else forbid publishing the file. Buying would get us a base mesh, a licence email and
a week of clean-up for a look we would still have to rebuild. **The bunny has to be made.**

---

## 5. Part 2 — the routes, compared

Costs are builder-days for someone comfortable in Blender; ceilings are my judged match to the reference at
the mandatory close-up (method in §7).

| Route | What it gives | Tris / draws for the bunny | Time | Cash | Ceiling | Main risk | Verdict |
|---|---|---|---|---|---|---|---|
| **1. Baked textures only** (rebuild + baked fur grain + fresnel rim) | Correct colour, grain and form; soft velvet edge glow | ~8 k / 2 | 2 d | $0 | **~60%** | **The silhouette stays a hard polygon edge** — the one thing the reference is defined by. Fails at the close-up shot. | Not enough alone |
| **2. Shells / cards** (rebuild + layered alpha shells) | Real fringe, parallax, self-shadow gradient | 12 shells × 5 k = 60 k + body / 2–3 | 3.5–4 d | $0 | **~78%** | Mobile fill rate (12 layers of overdraw); skinning shells correctly | **Recommended (as 2b)** |
| **3. AI image-to-3D** (Meshy / Tripo / Rodin → retopo → re-rig → 10 clips) | One smooth textured mesh; good base-colour guess | 5–50 k / 1–2 | 3–4 d + retopo | $5–120/mo | **~45%** | Fur is painted on; **no tool except Rodin can name bones**; every asset still needs the same rig + clips + shells work — so you pay twice | Wasteful |
| **4. Commission a purpose-built fuzzy bunny** | Everything, done by a specialist | whatever we spec | 2–4 weeks calendar | **$300–900 est. (UNVERIFIED — no quotes obtained)** | ~80–85% | Money, calendar, and we still own integration + verification | Best if time > money |
| **2b. Hybrid (recommended): rebuild + baked maps + merged shell pass** | Baked grain *and* geometric fringe in one skinned draw pair | ~65 k / 3–4 | 3.5–4 d | $0 | **~78%** | same as 2, mitigated in §6.10 | **Do this** |

**Why not route 3.** Verified limits: **Meshy** cannot name bones (Humanoid / "Quadruped Dog" / Smart Rig
templates only; its own FAQ says no facial or tail rigging —
[docs](https://docs.meshy.ai/en/webapp/guides/3d-model/rigging)), and its texture set has **no opacity map**
([glossary](https://www.meshy.ai/3d-glossary/opacity-map)), so you cannot even cut cards from it. **Tripo**
says outright *"Hair is static — AI-generated hair geometry cannot simulate; treat it as a static mesh or
replace with hand-modeled hair cards"* ([rigging doc](https://www.tripo3d.ai/product-doc/module-post-processing/rigging-animation));
its rig presets are all humanoid. **Rodin** is the one tool that accepts a **custom bone hierarchy** (1–256
arbitrary names, `geometry_file_format=glb`, `skinning_method=shell`) —
[API spec](https://docs.hyper3d.ai/en/api-specification/rigging) — but it is API-only, its pricing is
client-rendered and therefore **UNVERIFIED** ($30–120/mo per third-party sources), and custom-rigging a
fuzzy quadruped's ear weights is untested. AI gets ~60% of the *photo* on its own render, ~45% as a game bunny
without a fur rebuild — and with the rebuild you are doing route 2b from a worse base mesh.

**The paywall/friction details that matter if anyone still wants to try it** (all read from vendor docs):

- **Meshy** — free tier is 100 credits/month and **cannot download textured models at all** (untextured
  "Meshy 6 Lite" only, 10/month). Paid: Pro **$20/mo**, Premium $40, Ultra $100
  ([free plan](https://help.meshy.ai/en/articles/15696428-what-is-included-on-the-free-plan),
  [plans](https://docs.meshy.ai/en/webapp/pricing)). Image-to-3D 20 credits per generation.
- **Tripo** — free tier 200 credits, but **exports are limited to the older H2.5 model**; paid Starter **$5/mo**
  (750 credits), Professional **$13/mo annual / $20 monthly**, Max $45 annual
  ([pricing](https://www.tripo3d.ai/product-doc/getting-started/pricing-credits)). Rigging 20 credits.
- **Rodin** — API-only for custom rigs, trial 7 days; USD plans **UNVERIFIED** (third-party: Creator $30/mo,
  Business $120/mo with commercial licence).
- **Baked-texture fur in motion:** the maps are glued to the skin, so under the game's squish the grain
  *stretches with the belly* (a visible tell at 8% compression) and nothing combs under the hand. Real fur
  shells at least parallax; texture-only cannot. That is another reason route 1 cannot carry the close-up.

---

## 6. Recommended route — full build plan (2b)

**Goal:** a bunny that reads as the reference at close-up: deep ginger fuzzy coat, fringe silhouette, merged
loaf body, draped lop ears, buried bead eyes — while keeping the existing 21-bone skeleton and all 10 clips,
staying at ~65 k triangles and 3–4 draw calls.

**Tools and versions**

- **Blender 4.2 LTS or newer** (the current GLB was exported by Blender 4.2's exporter, `v4.2.70`; 4.5 LTS is
  fine if installing fresh). No paid addons are required. Optional: **Hair Tool for Blender ($52+)** if the
  builder wants hair-card authoring rather than shells — [Gumroad](https://bartoszstyperek.gumroad.com/l/hairtool).
- **Node 20 + the repo's `three@0.187`** for integration and verification; `npx @gltf-transform/cli` for
  optimising the export.
- Photoshop/Krita/GIMP only if retouching baked maps by hand.

### 6.0 Read this before touching the model

Three facts drive every decision below:

1. **Particle hair does not survive glTF.** The exporter keeps meshes and skinning; curves and particles must
   be converted to meshes first ([Blender manual, glTF 2.0](https://docs.blender.org/manual/en/latest/addons/scene_gltf2.html)).
2. **`SkinnedMesh` cannot be instanced in three.js**, so the "32 instanced shells" demos cannot animate the
   bunny ([forum](https://discourse.threejs.org/t/instancing-fbx-models/24494/5)). All shells must be **baked
   into one merged, skinned geometry**, with the layer height carried per-vertex.
3. **glTF has no custom vertex attributes**, so the shell layer rides in **`TEXCOORD_1`** (three.js exposes it
   as `geometry.attributes.uv1`). `UVMap.001.x = shellIndex / (N-1)`; `UVMap.001.y` unused (0).

### 6.1 Sculpt the loaf (1 day)

Target proportions, from the §1 measurements: total height ≈ width (square silhouette); crown dome is ~27% of
height above the eye line; ears widest at 35–45% height, tips at 85–90%; front paws side by side under the
chest; head and body **one continuous mass** (no neck crease visible front-on); muzzle is *fur*, not a patch.

- Start from a subdivided cube/sphere, use **Sculpt mode** with Voxel Remesh (voxel size ≈ 0.008 of body
  height) until the masses read; then **Quad Remesh** or a hand retopo.
- Face: big cheek mounds that form a shallow **W** around the nose; nose = a 3 mm soft bump only; mouth = a
  faint crease *shaded*, not modelled; eyes set **sunken** 1–2 mm so fur can overlap the inner corner.
- Ears: root at the crown behind the eye line, width tapering, **tips 10–15% of body height above the floor**,
  inner ear a slight concave dish (no pink plastic tube).
- Do **not** model the fuzz. That is §6.4.

### 6.2 Retopo, UVs, density (0.5 day)

- Target **5,000–5,500 triangles** for the body cage (quads, all-triangulated on export). Ears and face get
  the density; the rump can be coarse because shells hide it.
- One UV set (`UVMap`), 0–1, non-overlapping, **~35% of the atlas allotted to the face/ears**.
- Add `UVMap.001` as a plain 2D UV layer; every vertex gets `x = layer/(N-1)`, `y = 0`. This is the shell
  coordinate (see §6.4). Blender's exporter writes it as `TEXCOORD_1`; confirm it survives import.
- Eyes stay **separate meshes named `Eye_L` / `Eye_R`**, each with its own material `Eye_Black`, pivot at the
  eye centre, plus the two catchlight meshes with material `Eye_Highlight` — the game finds eyes by material
  name and blinks by scaling the node's Y (§2.2). Do not merge them into the body.

### 6.3 Bake the fur look (1 day)

Groom with **hair curves** (Geometry Nodes hair, not legacy particles) in the combed directions visible in the
reference: down-and-out on the ears, down-and-slightly-forward on the cheeks, radiating from the crown, down
the flanks.

Bake with **Cycles**, 1024² for albedo/normal, 512² for roughness/AO and 1024² for the fur mask:

| Map | Resolution | What it must contain |
|---|---|---|
| Base colour | 1024², PNG (WebP via gltf-transform if size is a problem) | Deep ginger base **#975D32** median, per-strand variation ±8% value and ±6° hue, darker under-ear **#864B21**, slightly cooler/greyer belly, **no cream mask** |
| Normal | 1024² | Strand-scale relief and the comb direction; this is what sells grain at medium distance |
| Roughness | 512² | 0.55–0.72 across the coat, glossier nose/eye rim |
| Occlusion (AO) | 512² | Under the chin, ear fold, between paws, under the belly overhang |
| **Fur mask** | 1024², RGBA | **A = strand coverage** (bake the groom's density, or author speckle cells), **RGB = root→tip tint**. This is the map the shell shader clips with; without it the shells are just translucent copies. Tiling 6–10× across UV0. |

Why 1024 and not 2048: at 1024 the texel density is ≈0.7 mm on a 0.55 m bunny, which is ~1 device pixel in the
phone close-up — already at the limit of the reference's own 1–2 px grain — and it keeps texture memory around
15 MB. Pair it with a cheap procedural grain term in the shader (§6.4) so the close-up stays crisp. If a real
mid-range phone passes at 1024, a 2048 albedo/normal build is the upgrade (it roughly triples texture memory;
verify on device).

Bake settings that matter: Cycles **Bake → Diffuse (colour only)** for albedo, **Normal** with tangent space
+Y, **Roughness**, **Ambient Occlusion**; samples 64–128; margin 8 px; *Selected to Active* off (we are baking
a groom, not a high-poly). The exporter's own texture handling will pack these into the GLB.

Optional but recommended if the builder has it: **Fur Normals to RGBA** (Blender 4.3+, free tier exists) bakes
combed strand normals and a root→tip mask into channel-packed maps —
[vendor docs](https://3dcinetv.com/fur-normals-to-rgba-v1-0-technical-documentation/). It requires the mesh to
be rigged *before* the groom, which fits this plan (rig first, groom second, re-bake at the end).

### 6.4 Build the shell stack (1 day) — the part that makes it fur

In Blender:

1. Duplicate the body cage **12 times**: the original stays as the opaque base body, and the 12 copies become
   the shells (12 × 5,000 = 60,000 tris; 16 shells would be 80,000 alone, before the base).
2. For layer `i` = 0…11, **Shrink/Fatten along normals** by `h_i = (i/11)^1.35 × L`, where `L` ≈ **8–10 mm**
   in scene units (0.008–0.010, i.e. ~1.5% of body height). The coat lies flat: real lop fur is 15–25 mm long
   but only its tips break the silhouette — the reference's visible fringe is only ~0.2–0.6% of body height —
   so L is deliberately short of the true hair length. The power curve packs layers near the root, where the
   density is highest.
3. Slight gravity droop: translate layer `i` down by `0.15 × h_i` so the tips lag the root.
4. Set `UVMap.001.x = i/11` on each layer (V = 0).
5. Join the **12 shell layers only** into one mesh, inner → outer, preserving index order (that order is the
   blend order). Keep the **base cage as a separate mesh** so it can stay opaque — a blended body would tint
   the whole bunny. Then the bunny is two draws: base (opaque) + shells (blended).

At runtime the shell mesh needs **one patch, not a new material stack** — `onBeforeCompile` on a
`MeshStandardMaterial` (or `MeshPhysicalMaterial` with sheen). The geometry is already displaced in Blender;
the only vertex work is passing the layer coordinate through, so all the real work is one fragment term:

```glsl
// vertex patch:  varying float vLayer;  vLayer = uv1.x;
// fragment patch, injected after #include <map_fragment>:
float layer = vLayer;                       // 0 at the skin, 1 at the tip
vec4  m     = texture2D(uFurMask, vUv * uFurTiling);
float alpha = smoothstep(0.28, 0.62, m.a) * (1.0 - 0.28 * layer);  // tips thin out
diffuseColor.a *= alpha;
diffuseColor.rgb *= mix(1.0, uRootDarken, layer) * mix(0.94, 1.04, layer); // depth, not milkiness
// optional procedural grain so the coat stays crisp beyond the 1024 map:
float g = hash(gl_FragCoord.xy * 0.5);      // derivative-aware hash, ~1-2 device px
diffuseColor.rgb *= 0.965 + 0.07 * g;
```

- **Two draws, not twelve:** one opaque body draw (baked maps, `transparent:false`) + one shell draw
  (`transparent:true`, `depthWrite:false`, `depthTest:true`, all 12 layers inner→outer in one geometry). One
  draw call each. Because all layers live in one geometry, the index order *is* the blend order.
- **Mobile note:** the PowerVR guidance is to avoid `discard` on TBDR and prefer blending
  ([Imagination](https://docs.imgtec.com/starter-guides/powervr-architecture/html/topics/rules/do-not-use-discard.html)).
  That is why this patch **blends**, it does not `discard`. If a variant ever needs `alphaTest` (e.g. a
  no-blend fallback for a weak GPU), set `material.alphaToCoverage = true` for clean strand edges on the MSAA
  canvas, and expect the TBDR cost described there.
- **Colour by layer:** the `mix` terms above plus a root-darkening AO term are what make stacked shells read
  as depth rather than a milky shell. Tune `uRootDarken` to ~0.72.
- **Cards for hero tufts (optional, +1 draw):** 6–10 hand-placed hair cards on the ear edges and cheeks using
  the same mask. Only if round 1 of the critic says the ear fringe is too even.

### 6.5 Keep the skeleton and all 10 clips (0.5 day)

**Do not re-rig from scratch.** Import `public/bunny_lop.glb` into Blender; it brings the `BunnyArmature`
with all 21 bones and all 10 actions. Then:

1. Delete the old body mesh; **keep the armature, its rest pose and the actions**.
2. Parent the new body (and its shell layers, already joined) to the armature with **Automatic Weights**, then
   hand-fix: ear chain (each ear bone must own its third of the ear), cheeks, the spine/chest weights that the
   squish layer scales, and the paw contact.
3. Confirm every bone name matches the contract **exactly** — write a 10-line check that loads the GLB with
   `GLTFLoader` and asserts the 21 names, the 10 clip names and the `Eye_L`/`Eye_R` nodes. Fail the build on a
   mismatch.
4. Re-time/adjust only what the new proportions break: `Munch` and `Sneeze` (muzzle), `Groom` (paw reach),
   `Melt` (loaf). The rest — `Idle`, `HeadTilt`, `Hop`, `EyesClosed`, both blinks — can pass through unchanged.
5. Keep the `Jaw` filter in `bunny.ts` for v1 of the rebuild (muzzle rigid); revisit only if the new jaw is
   correct.

Rigging before grooming (per the Fur Normals guidance) also means the groom lands on the final weights.

### 6.6 Export (0.5 day)

- Blender glTF exporter: **+Y up**; Animation mode **Actions**, with each of the 10 actions stashed in its own
  **NLA track** (otherwise only the active action exports); export selected objects only (armature + body +
  eyes + highlights); skins on, morphs off, images **PNG (or WebP)**.
- Then `npx @gltf-transform/cli optimize in.glb out.glb --compress false --texture-compress webp`
  to shave texture weight. **Two warnings:** (a) `optimize` runs `prune`, which drops vertex attributes no
  material references — our shell layer lives in `TEXCOORD_1`, which no glTF material references, so run with
  `--prune false` (or dif the output) and confirm the attribute survived; (b) verify `GLTFLoader` still loads
  the WebP-compressed file in Chrome and Safari (WebP needs no extra loader in current browsers).
- Sanity gate: file ≤ ~2.5 MB; `TEXCOORD_1` present on the body primitive; 21 joints; 10 clips by exact name.

### 6.7 Integration changes (0.5 day)

Small but non-optional:

- `src/bunny.ts` lines 356–376: **remove/retune the `ear.rotation.y += sign * 1.15` fold-out hack** and
  re-derive sway amplitudes for the new ear. Keep the base→mid→tip lag.
- `src/bunny.ts` line 70: `group.scale.setScalar(0.887)` — either export the model at the old 0.63-unit height
  or update the constant and the `bounds.min.y` placement in `main.ts` line 340.
- `src/bunny.ts` shadow flags: the **shell draw must not cast shadows** (only the base body); the current
  material-name switch (lines 116–138) needs a branch for the fur material.
- Add a fur **quality LOD**: shells at 12 layers ≤ 1.2 m, 8 at ≤ 2.2 m, 6 beyond, cross-faded over 0.2 m. This
  is the frame-time insurance policy.
- `verification/` hooks: add `setBackground(hex)` and `setRoomVisible(bool)` so the fringe test (§6.8) can
  render the bunny against a flat colour.

### 6.8 Verification — the gate that decides whether this worked

Run existing:

1. `npm run build && npm run preview` then `npm run verify` — all §8/§9 checks must still pass
   (`window.__melt` hooks, squish ≤0.94, contentment ≥60, eyes ≥0.9, Melt, 4 reactions, feeding, dress-up,
   camera, persistence, frame times at 1280×800 DPR1 and 390×844 DPR2, draw calls ≤24, scene ≤120 k).
2. `npm run capture` for the standard shots and the three 6 s clips.

Add (the brief's "close-up face framing mandatory"):

3. **Two new fixed shots**, desktop 1280×800 and phone 390×844 DPR2: face fill, camera radius **0.45 m**,
   height at the eye line, fov 35, bunny centred. Save as `verification/shots/face-tight-*.png`.
4. **A fringe measurement** (objective, pass/fail ≥3 device px): hide the room, set the background to solid
   `#FF00FF`, capture the face-tight shot, build a foreground mask (pixels not within 8/255 of magenta), then
   for each silhouette normal measure the distance from the solid-coverage contour to the outermost
   non-background pixel and take the 95th percentile. The current model will score ~1 px (a hard edge); the
   target is **≥3 px at 1280×800**. This prevents "it looks soft" from being an opinion.
5. **A fresh visual critic** (must not be the builder): sees only the new shots, the 6 s clips and the
   reference JPEG; grades bunny appeal at close-up, fur/softness, ear life, room coziness, UI fit; max 2
   rounds; **PASS = max severity minor**. Mandate that the first finding list includes an explicit
   "fur vs reference" line, because that is the only thing this work is for.
6. **Regression checks specific to this change:** blink still closes the eyes (node-scale path), the squish
   still reads at mid-stroke, ear tips do not intersect the floor during `Melt`, and the fur does not stretch
   visibly at the shoulder in the petting clip.

### 6.9 Budget and cost

| Item | Budget | Planned | Headroom |
|---|---|---|---|
| Bunny triangles | ≤80,000 | **~65,000** (5,000 × 12 shells + 5,000 body + ~600 eyes/nose) | 15 k |
| Bunny draw calls | ≤10 (real limit, §2.3) | **3–4** (body, shells, eyes) | large |
| Scene triangles | ≤120,000 | ~65,000 + 9,458 room | 45 k |
| Scene draw calls | ≤24 with accessories | ~13–17 | 7+ |
| GLB size | — (current 231 KB) | **≤2.5 MB** (WebP) | load-time risk only |
| GPU texture memory | mid phone | ~15–19 MB with mips (1024 albedo/normal, 512 rough/AO, 1024 mask) | acceptable |
| Frame time | avg ≤16.7, p99 ≤25 ms | measured, not promised — see §6.10 | risk |
| Effort | — | **3.5–4 builder-days**, $0 cash | — |

### 6.10 Performance plan, fallbacks, stop conditions

- The single real risk is **fill rate**: 12 blended layers over the bunny's screen area on a mid phone. The
  LOD (§6.7) is the mitigation; the fallback ladder is **12 → 8 → 6 → baked-only**. Baked-only still passes the
  gameplay shots and only softens the close-up — it never breaks the game.
- Cut the shell count before cutting the fur length; short dense fur reads better than long sparse shells.
- The harness measures frame time on the owner's laptop (RTX 4050), which is **not a mid phone**. Treat the
  phone viewport DPR2 run as a proxy only; if a real mid-range Android is available, test it before shipping.
- **Stop and re-plan if:** the GLB exceeds 4 MB, the scene exceeds 24 draw calls, p99 frame time on the stated
  viewports exceeds 25 ms after the LOD, or the visual critic's first round reports the fur as "still plastic"
  at close-up — that last one means the shell alpha mask is wrong, not that the route is wrong.

---

## 7. Honest visual ceiling: **~78%, range 72–84%**

Method: score each property that defines the look, weight it by how much it drives perceived similarity at
the mandated close-up, and multiply. The weights are my judgement; the reasoning is stated so it can be
argued with.

| Property | Weight | Reference | Planned result | Score | Why |
|---|---|---|---|---|---|
| Silhouette fuzz | 30% | ragged 2–6 px hair clusters | 12 blended shells with a sparse tip mask | **68** | Real parallax and a broken outline, but at extreme close-up you see slice terracing and no free-standing hairs |
| Fur grain + colour variation | 20% | 1–2 px anisotropic speckle, #975D32 | 2048 normal/albedo bake + procedural detail noise | **88** | Texture is the strongest part; a bake plus shader grain can genuinely match this |
| Anatomy / proportion / face | 25% | merged loaf, buried bead eyes, W cheeks | hand-sculpted from the measurements | **86** | One reference photo at 3/4 leaves the far side guessed; the eye/brow intersection is the fiddliest bit |
| Light response | 15% | soft warm key, AO in folds, no specular | baked AO + sheen + the room's existing key | **82** | The room's single directional light is not the reference's softbox; close but not identical |
| Motion behaviour | 10% | fur moves with the body | skinned shells, no sim | **66** | Shells stretch at the shoulder and ear root; they do not settle or comb under the hand |
| **Weighted total** | | | | **≈78** | 0.30·68 + 0.20·88 + 0.25·86 + 0.15·82 + 0.10·66 = **78.4** |

- At **gameplay framing** (bunny assumed ~40% of the screen) the same asset scores **~85%**, because fringe
  detail matters less and grain/colour/form dominate.
- The **current model**, scored on the same five properties, is **~38%**: silhouette 25, grain/colour 40,
  anatomy/face 35 (big black disc eyes, cream muzzle mask, pink nose ball), light 60, motion 45
  → 0.30·25 + 0.20·40 + 0.25·35 + 0.15·60 + 0.10·45 = **37.6**.
- **What would move it to 85%+:** 16–20 shells with a per-layer Poisson alpha (≈100 k tris, breaks the
  budget), or a commissioned strand groom retopologised to ~12 k cards with a hero face groom. Neither is
  affordable inside 80 k triangles; that is the honest ceiling of this route, and it is still a
  transformation from where we are.

---

## 8. What I could not verify

- **TurboSquid**: returns HTTP 403 to this environment on every page. All TurboSquid prices and licences are
  **UNVERIFIED**; only titles/descriptions from search snippets are used, and its candidates are unusable for
  other reasons anyway.
- **BlenderKit/Blendkit** and **Gumroad**: client-rendered pages — no price, polycount or licence could be read.
  Nothing usable was found there regardless.
- **Fab/Unity listing detail**: Fab shows price on listing pages but the licence is the boilerplate EULA;
  Unity's Description panels are JS-collapsed, so polycounts there are from search snippets (**UNVERIFIED**).
- **Rodin pricing** ($30–120/mo, credits) is third-party sourced; its official pricing page did not render.
  **Meshy** and **Tripo** plan prices were read from official docs and are reliable.
- **GameRush's actual tech**: I did not reverse-engineer gamerush.jp. The "shell/card fur" reading of the
  reference is an inference from the fringe pattern, labelled as such.
- **Sketchfab/CGTrader licence blocks** were read through a text-rendering proxy (their pages return HTTP 202 to
  a plain fetch); quotes match what rendered, but I did not independently re-open every product page.
- **Commission pricing** ($300–900) is an estimate; no quotes were obtained.
- The harness's frame-time numbers come from a laptop with an RTX 4050, not a mid-range phone.

---

## 9. Decision for the owner (and Buckley)

Three options, in the order I would take them:

1. **Authorise route 2b** (Blender rebuild + baked maps + shells, reusing the existing armature and clips).
   Free, ~4 builder-days, ~78% of the reference at close-up, stays inside every budget. This is my
   recommendation.
2. **Authorise route 2b but stage it:** build the sculpt + baked-texture version first (route 1, ~60%), judge
   it in-game for a day, then add the shells. Lower risk, one extra round of verification, same end point.
3. **Buy time instead:** commission a specialist for a fur-card bunny (needs redistribution rights in writing,
   a .glb export spec and the 21-bone list). Best ceiling, costs money and calendar.

What I would not do: buy a marketplace rabbit, or run it through an AI 3D tool, expecting either to solve the
fur. Both end with a smooth toy bunny and a licence question.

**No purchases, downloads, sign-ups or game changes were made. This report is the deliverable.**
