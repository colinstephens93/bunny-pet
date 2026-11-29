"""Measure the reference screenshot: silhouette proportions, eye line, fur colour.

Emits the numbers the Stage 1 sculpt is built to, as a width profile normalised
to the bunny's own height, plus an annotated overlay so the numbers can be
checked against the picture by eye.

Run with the bundled python (numpy + Pillow):
  python tools/measure_reference.py
"""
import json
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from collections import deque

REF = "verification/reference/reference-bunny.jpg"
OUT_DIR = "verification/reference"


def largest_component(mask, step=4):
    h, w = mask.shape
    small = mask[::step, ::step]
    seen = np.zeros_like(small, dtype=bool)
    sh, sw = small.shape
    best = []
    for y in range(sh):
        for x in range(sw):
            if not small[y, x] or seen[y, x]:
                continue
            q = deque([(y, x)])
            seen[y, x] = True
            comp = []
            while q:
                cy, cx = q.popleft()
                comp.append((cy, cx))
                for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    ny, nx = cy + dy, cx + dx
                    if 0 <= ny < sh and 0 <= nx < sw and small[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True
                        q.append((ny, nx))
            if len(comp) > len(best):
                best = comp
    keep = np.zeros_like(mask)
    for cy, cx in best:
        keep[cy * step : (cy + 1) * step, cx * step : (cx + 1) * step] = True
    return keep & mask


def main():
    img = Image.open(REF).convert("RGB")
    rgb = np.asarray(img).astype(np.float32) / 255.0
    H, W = rgb.shape[:2]
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
    yy, xx = np.mgrid[0:H, 0:W]

    # Game canvas only: excludes the phone status bar, browser chrome and the
    # "next game" banner. The bunny is a red-dominant brown (G/R ~ 0.67,
    # B/R ~ 0.40); the pink wall (0.84 / 0.77) and cream rug (0.80 / 0.65)
    # are both far less red-dominant, so channel ratios separate them where
    # luminance and hue do not.
    roi = (yy > 370) & (yy < 2100) & (xx > 10) & (xx < 1168)
    gr = np.where(r > 1e-3, g / np.maximum(r, 1e-3), 0.0)
    br = np.where(r > 1e-3, b / np.maximum(r, 1e-3), 0.0)
    mask = roi & (gr < 0.74) & (br < 0.55) & (lum < 0.62) & (lum > 0.10)

    m = Image.fromarray((mask * 255).astype(np.uint8))
    m = m.filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.MinFilter(7))
    mask = np.asarray(m) > 127
    mask = largest_component(mask)
    frac = mask.sum() / float(roi.sum())
    if not (0.05 < frac < 0.70):
        raise SystemExit(f"segmentation failed: mask is {frac:.1%} of the canvas")

    ys, xs = np.where(mask)
    x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
    bw, bh = x1 - x0 + 1, y1 - y0 + 1
    print(f"image              {W}x{H}")
    print(f"bunny bbox px      x [{x0}, {x1}]  y [{y0}, {y1}]   {bw} x {bh}")
    print(f"aspect w/h         {bw / bh:.3f}")

    def to_u(x):
        return (x - x0) / (bw - 1)

    def to_v(y):
        return (y1 - y) / (bh - 1)  # 0 at the floor, 1 at the crown

    # Width profile: 5% steps down from the crown.
    prof = []
    for pct in range(0, 101, 5):
        y = int(round(y1 - (pct / 100.0) * (bh - 1)))
        row = np.where(mask[y])[0]
        if len(row) == 0:
            prof.append({"v": round(pct / 100.0, 3), "width_rel_h": 0.0, "left": 0.0, "right": 0.0})
            continue
        prof.append(
            {
                "v": round(pct / 100.0, 3),
                "width_rel_h": round((row.max() - row.min() + 1) / (bh - 1), 4),
                "left": round(to_u(row.min()), 4),
                "right": round(to_u(row.max()), 4),
                "centre": round(((row.max() + row.min()) / 2 - x0) / (bw - 1), 4),
            }
        )
    print("\ncrown%   floor_rel   width/H")
    for p in prof:
        if p["width_rel_h"] > 0:
            print(f"  {int((1-p['v'])*100):3d}%      {p['v']:.2f}      {p['width_rel_h']:.3f}")

    widest = max(prof, key=lambda p: p["width_rel_h"])
    print(f"\nwidest             {widest['width_rel_h']:.3f} H at {widest['v']*100:.0f}% of height above the floor")

    # Ear tips: the lowest bunny pixels on each side, well outboard of the body.
    for label, sel in (("left", xs < x0 + bw * 0.25), ("right", xs > x0 + bw * 0.78)):
        if sel.sum():
            tip_y = ys[sel].max()
            tip_x = xs[sel][ys[sel] == tip_y]
            print(
                f"ear tip {label:6s}   y={tip_y}  ({(y1-tip_y)/(bh-1)*100:.0f}% of height above the floor)"
                f"  x={int(tip_x.mean())}  u={to_u(tip_x.mean()):.2f}"
            )

    # Eyes: near-black holes in the head. Restrict to the upper 45% of the body.
    eye_band = np.zeros_like(mask)
    eye_band[y0 : int(y0 + 0.45 * bh), :] = True
    dark = (lum < 0.22) & eye_band & roi
    # keep only dark pixels inside the bunny's x range and near the silhouette
    dark &= (xx > x0) & (xx < x1)
    dy, dx = np.where(dark)
    eyes = []
    if len(dx) > 20:
        med = np.median(dx)
        for side, sel in (("image_left", dx <= med), ("image_right", dx > med)):
            sx, sy = dx[sel], dy[sel]
            if len(sx) < 20:
                continue
            eyes.append(
                {
                    "side_image": side,
                    "cx_px": int(sx.mean()),
                    "cy_px": int(sy.mean()),
                    "u": round(to_u(sx.mean()), 4),
                    "v": round(to_v(sy.mean()), 4),
                    "down_from_crown": round((sy.mean() - y0) / (bh - 1), 4),
                    "w_px": int(sx.max() - sx.min() + 1),
                    "h_px": int(sy.max() - sy.min() + 1),
                    "w_frac_of_head": round((sx.max() - sx.min() + 1) / bw, 4),
                }
            )
            print(
                f"eye {side:11s} centre u={to_u(sx.mean()):.3f} v={to_v(sy.mean()):.3f}"
                f"  {(sy.mean()-y0)/(bh-1)*100:.0f}% down from crown"
                f"  {sx.max()-sx.min()+1}x{sy.max()-sy.min()+1}px"
                f" = {(sx.max()-sx.min()+1)/bw*100:.1f}% of body width"
            )
    eye_gap = None
    if len(eyes) == 2:
        eye_gap = round(abs(eyes[1]["cx_px"] - eyes[0]["cx_px"]) / bw, 4)
        print(f"eye separation     {eye_gap:.3f} of body width")

    # Fur colour on the interior (erode so edge anti-aliasing cannot pollute).
    inner = np.asarray(Image.fromarray((mask * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(25))) > 127
    inner &= ~(lum < 0.30)
    vals = rgb[inner]
    colour = {}
    if len(vals):
        med = np.median(vals, axis=0)
        lv = vals @ np.array([0.2126, 0.7152, 0.0722])
        sel10 = np.abs(lv - np.percentile(lv, 10)) < 0.008
        sel90 = np.abs(lv - np.percentile(lv, 90)) < 0.008
        def hexs(v):
            return "#%02X%02X%02X" % tuple(np.round(v * 255).astype(int))
        colour = {
            "median": hexs(med),
            "p10_shadow": hexs(np.median(vals[sel10], axis=0)),
            "p90_lit": hexs(np.median(vals[sel90], axis=0)),
        }
        print(f"\nfur median         {hexs(med)}  RGB {np.round(med*255).astype(int)}")
        print(f"  p10 (shadow)     {colour['p10_shadow']}")
        print(f"  p90 (lit)        {colour['p90_lit']}")

    # Under-ear: the shadowed band where the ear meets the cheek (left side).
    patch = inner.copy()
    sel = np.zeros_like(patch)
    sel[int(y0 + 0.45 * bh) : int(y0 + 0.62 * bh), int(x0 + 0.04 * bw) : int(x0 + 0.20 * bw)] = True
    patch &= sel
    if patch.sum() > 200:
        um = np.median(rgb[patch], axis=0)
        colour["under_ear"] = "#%02X%02X%02X" % tuple(np.round(um * 255).astype(int))
        print(f"  under-ear        {colour['under_ear']}")

    # Annotated overlay + mask for eyeballing.
    over = img.copy()
    d = ImageDraw.Draw(over)
    d.rectangle([x0, y0, x1, y1], outline=(0, 255, 0), width=4)
    for p in prof:
        if p["width_rel_h"] <= 0:
            continue
        y = int(round(y1 - (1 - 0.0) * 0))  # placeholder, replaced below
    for p in prof:
        if p["width_rel_h"] <= 0:
            continue
        yy_px = int(round(y1 - p["v"] * (bh - 1)))
        d.line(
            [x0 + p["left"] * (bw - 1), yy_px, x0 + p["right"] * (bw - 1), yy_px],
            fill=(0, 200, 255),
            width=2,
        )
    for e in eyes:
        d.ellipse([e["cx_px"] - 8, e["cy_px"] - 8, e["cx_px"] + 8, e["cy_px"] + 8], outline=(255, 0, 255), width=3)
    mg = 60
    box = (max(0, x0 - mg), max(0, y0 - mg), min(W, x1 + mg), min(H, y1 + mg))
    over.crop(box).save(os.path.join(OUT_DIR, "reference-measured.png"))
    Image.fromarray((mask * 255).astype(np.uint8)).crop(box).save(os.path.join(OUT_DIR, "reference-mask.png"))

    data = {
        "bbox_px": [int(x0), int(y0), int(x1), int(y1)],
        "bbox_wh": [int(bw), int(bh)],
        "aspect_wh": round(bw / bh, 4),
        "profile": prof,
        "widest": widest,
        "eyes": eyes,
        "eye_separation": eye_gap,
        "colour": colour,
    }
    with open(os.path.join(OUT_DIR, "reference-measurements.json"), "w") as fh:
        json.dump(data, fh, indent=2)
    print("\nwrote reference-measured.png, reference-mask.png, reference-measurements.json")


if __name__ == "__main__":
    main()
