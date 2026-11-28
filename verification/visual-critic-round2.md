# Visual critic — round 2

**VERDICT: FAIL**
**MAX_SEVERITY: major**
**SCORES:** bunny=3/5, squish=2/5, ears=1/5, room=3/5, ui=3/5

## Findings

- **[major]** `capture-desktop-start.png` / `capture-phone-start.png` (whole hero) — no lop ears: ears read as short stiff pointy blades angled up-and-out, and in the front hero views only tips poke above/behind the skull as nubs; `capture-desktop-room.png` and `capture-phone-room.png` show one ear as a thin vertical fin detached from the head with a visible gap. **Fix:** rebuild as long, wide lop ears rooted at the top-side of the skull, drooping beside the cheeks, base sealed to the head, with hinged lag so they trail head motion.
- **[major]** `capture-phone-face.png` (centre muzzle) and `capture-desktop-room.png` (lower-left of face) — the mouth is a separate brown/orange slab floating below/left of the cream muzzle, disconnected from it (in the 3/4 room shot it is a stray hooked stroke on the cheek); the faceted cream muzzle protrudes like a beak. **Fix:** one soft rounded muzzle, nose centred on it, mouth as a crease attached to its underside.
- **[moderate]** `capture-desktop-face.png` and `capture-phone-face.png` (top-left and bottom-right of frame) — entire HUD missing in both close-up face shots: no "Bunny Melt" pill, no heart/contentment counter, no paw button, though all are present in start/room/melt shots. **Fix:** keep HUD persistent across camera states or dim it consistently.
- **[moderate]** `petting-to-melt-sheet.png` (+2.2 s vs +9.7 s tiles) — the melt never visibly happens in the clip: silhouette is essentially the same width/height at +9.7 s as +2.2 s, head top moves only a few px; the only readable change is eyes closing. No compress/bulge/spring is visible from petting; the actual squashed body exists only in `capture-desktop-melt.png`. **Fix:** make each pet visibly sink/widen the body and end the clip on the melted state (counter 87).
- **[moderate]** `capture-desktop-melt.png` (right flank mid-body and eye line) — a ragged hard-edged dark shadow blob floats on the right flank with no lighting explanation (collapsed/removed ear or stale AO), the ears have disappeared entirely at melt, and the two shut-eye slits differ in shape/size and sit detached high on the head. **Fix:** remove the artifact, re-author ear collapse and use one symmetric lid shape.
- **[moderate]** `feeding-carrot-sheet.png` (+3.0 s–+4.2 s tiles) — the carrot is unsupported and intersects the cream muzzle over the nose; no mouth opening or paws hold it, then it pops out with no bite/chew frame, reading as a sticker sliding over the face. **Fix:** anchor the carrot to a visible mouth/paws, add a bite/chew, hold a beat before removing.
- **[minor]** `capture-desktop-face.png` (eye corners) — eye highlights are small white spheres stuck on the outer rim (right one half outside the black), and the two eye polygons differ in size and shape. **Fix:** identical mirrored catchlights inside the eye at 10 o'clock.
- **[minor]** `capture-desktop-room.png` (top edge, framed carrot art) and `capture-phone-room.png` — the only wall art is clipped by the top edge of the frame (phone shows just its bottom corner), so the wide room composition reads cropped. **Fix:** reframe the room camera or reposition the art fully in frame.

## Strengths

The warm honey/cream palette, soft window light and pastel rug make a genuinely cozy low-poly stage, and the oversized glossy eyes plus round cheeky body are cute at close range. The cream UI pills and food card are soft and legible rather than scoreboard-gamified.
