"""Bake the Stage 1 fur maps for the rebuilt bunny.

Produces, from the sculpted mesh's UVs:
  bunny_albedo.png   1024  deep ginger coat, measured colour statistics
  bunny_normal.png   1024  strand-scale relief following the comb direction
  bunny_rough.png     512  coat roughness 0.55-0.72
  bunny_ao.png        512  Cycles ambient-occlusion bake
  bunny_fur_mask.png 1024  RGBA: A = strand coverage, RGB = root->tip tint
                          (consumed by the Stage 2 shell pass, not by Stage 1)

Method: rasterise UV space once (position + normal + tangent + flow), then
paint every term in 3D space so the coat is continuous across UV seams. Nothing
here is a random blob: the strand pattern is anisotropic, aligned to a comb
field, and the colour statistics are the measured ones from the reference.

Run:
  blender --background --factory-startup tools/blender/work/stage1_body.blend \
      --python tools/blender/bake_maps.py
"""
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Vector

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(REPO, "tools", "blender", "work", "tex")
os.makedirs(OUT, exist_ok=True)

RES_ALBEDO = 1024
RES_NORMAL = 1024
RES_ROUGH = 512
RES_AO = 512
RES_MASK = 1024

# measured from verification/reference/reference-measurements.json
COLOUR_MEDIAN = (0x95, 0x5D, 0x32)
COLOUR_DARK = (0x84, 0x4D, 0x26)
COLOUR_LIT = (0xA6, 0x6E, 0x44)
COLOUR_UNDER_EAR = (0x83, 0x4C, 0x26)


def log(msg):
    print(f"[bake] {msg}")


def srgb_to_linear(c):
    c = np.asarray(c, dtype=np.float64) / 255.0
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def linear_to_srgb(c):
    c = np.clip(c, 0.0, 1.0)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(c, 1.0 / 2.4) - 0.055)


def hash2(x, y, seed=0.0):
    """Deterministic value hash on a 2D grid, in [0, 1)."""
    v = np.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123
    return v - np.floor(v)


def value_noise(x, y, seed=0.0):
    """Smooth bilinear value noise."""
    xi, yi = np.floor(x), np.floor(y)
    xf, yf = x - xi, y - yi
    u = xf * xf * (3 - 2 * xf)
    v = yf * yf * (3 - 2 * yf)
    a = hash2(xi, yi, seed)
    b = hash2(xi + 1, yi, seed)
    c = hash2(xi, yi + 1, seed)
    d = hash2(xi + 1, yi + 1, seed)
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v


def smoothstep_np(edge0, edge1, x):
    """Scalar or array smoothstep; edge0 > edge1 inverts the ramp."""
    t = np.clip((x - edge0) / (edge1 - edge0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


# ---------------------------------------------------------------------------
# comb field: which way the groom lies, in 3D
# ---------------------------------------------------------------------------
def comb_direction(px, py, pz):
    """Blend a few groom directions by position (down-and-out on the ears,
    down-and-forward on the cheeks, radiating from the crown, down the flanks)."""
    x, y, z = px, py, pz
    ax = abs(x)
    # crown: radiating away from the top centre
    crown_w = np.clip((z - 0.47) / 0.13, 0.0, 1.0)
    crown = np.stack([x * 1.6, (y - 0.04) * 1.2, np.full_like(z, 0.35)], axis=-1)
    # ears: down and slightly out
    ear_w = np.clip((ax - 0.14) / 0.08, 0.0, 1.0) * np.clip((0.60 - z) / 0.10, 0.0, 1.0)
    ear = np.stack([np.sign(x) * 0.30, np.full_like(z, 0.06), -np.ones_like(z)], axis=-1)
    # cheeks / muzzle: down and forward, splaying out from the nose
    cheek_w = np.clip((y - 0.10) / 0.10, 0.0, 1.0) * np.clip((z - 0.30) / 0.08, 0.0, 1.0) * np.clip((0.46 - z) / 0.06, 0.0, 1.0)
    cheek = np.stack([x * 1.2, np.full_like(z, 0.45), np.full_like(z, -0.55)], axis=-1)
    # flanks and belly: straight down
    down = np.stack([np.full_like(z, 0.0), np.full_like(z, 0.0), -np.ones_like(z)], axis=-1)

    dirs = crown * crown_w[..., None] + ear * ear_w[..., None] + cheek * cheek_w[..., None]
    weight = crown_w + ear_w + cheek_w
    dirs = dirs + down * np.clip(1.0 - weight, 0.0, 1.0)[..., None]
    length = np.linalg.norm(dirs, axis=-1, keepdims=True)
    return dirs / np.maximum(length, 1e-6)


# ---------------------------------------------------------------------------
# UV rasterisation
# ---------------------------------------------------------------------------
def rasterise(mesh_obj, res):
    """Bake position / normal / uv-triangle coverage into image space."""
    me = mesh_obj.data
    me.calc_loop_triangles()
    uv_layer = me.uv_layers["UVMap"]
    uv = np.array([[d.uv[0], d.uv[1]] for d in uv_layer.data], dtype=np.float64)
    verts = np.array([v.co[:] for v in me.vertices], dtype=np.float64)
    normals = np.array([v.normal[:] for v in me.vertices], dtype=np.float64)

    pos = np.zeros((res, res, 3), dtype=np.float64)
    nrm = np.zeros((res, res, 3), dtype=np.float64)
    cover = np.zeros((res, res), dtype=bool)
    tri_n = np.zeros((res, res, 3), dtype=np.float64)

    for lt in me.loop_triangles:
        idx = list(lt.vertices)
        uvs = uv[[lt.loops[0], lt.loops[1], lt.loops[2]]]
        # fix winding: keep the triangle's own vertex order
        p = verts[idx]
        n = normals[idx]
        # face normal for a stable tangent frame
        fn = np.cross(p[1] - p[0], p[2] - p[0])
        nl = np.linalg.norm(fn)
        if nl < 1e-12:
            continue
        fn = fn / nl

        minx = max(0, int(np.floor(uvs[:, 0].min() * res)))
        maxx = min(res - 1, int(np.ceil(uvs[:, 0].max() * res)))
        miny = max(0, int(np.floor(uvs[:, 1].min() * res)))
        maxy = min(res - 1, int(np.ceil(uvs[:, 1].max() * res)))
        if maxx < minx or maxy < miny:
            continue
        xs = (np.arange(minx, maxx + 1) + 0.5) / res
        ys = (np.arange(miny, maxy + 1) + 0.5) / res
        gx, gy = np.meshgrid(xs, ys)
        det = (uvs[1, 0] - uvs[0, 0]) * (uvs[2, 1] - uvs[0, 1]) - (uvs[2, 0] - uvs[0, 0]) * (uvs[1, 1] - uvs[0, 1])
        if abs(det) < 1e-14:
            continue
        b1 = ((gx - uvs[0, 0]) * (uvs[2, 1] - uvs[0, 1]) - (uvs[2, 0] - uvs[0, 0]) * (gy - uvs[0, 1])) / det
        b2 = ((uvs[1, 0] - uvs[0, 0]) * (gy - uvs[0, 1]) - (gx - uvs[0, 0]) * (uvs[1, 1] - uvs[0, 1])) / det
        b0 = 1.0 - b1 - b2
        inside = (b0 >= -1e-6) & (b1 >= -1e-6) & (b2 >= -1e-6)
        if not inside.any():
            continue
        sub = np.zeros((gy.shape[0], gx.shape[1], 3))
        sub[..., 0] = b0 * p[0, 0] + b1 * p[1, 0] + b2 * p[2, 0]
        sub[..., 1] = b0 * p[0, 1] + b1 * p[1, 1] + b2 * p[2, 1]
        sub[..., 2] = b0 * p[0, 2] + b1 * p[1, 2] + b2 * p[2, 2]
        nsub = np.zeros_like(sub)
        for k in range(3):
            nsub[..., k] = b0 * n[0, k] + b1 * n[1, k] + b2 * n[2, k]
        sl = (slice(miny, maxy + 1), slice(minx, maxx + 1))
        pos[sl][inside] = sub[inside]
        nrm[sl][inside] = nsub[inside]
        tri_n[sl][inside] = fn
        cover[sl] |= inside

    # normalise interpolated normals
    ln = np.linalg.norm(nrm, axis=-1, keepdims=True)
    nrm = nrm / np.maximum(ln, 1e-9)
    return pos, nrm, cover, tri_n, uv, verts


def uv_to_3d_tangent(uv, verts, me, pos, nrm, res):
    """Project the 3D comb field into UV space using each triangle's Jacobian."""
    flow = np.zeros((res, res, 2), dtype=np.float64)
    strength = np.zeros((res, res), dtype=np.float64)
    me.calc_loop_triangles()
    uv_layer = me.uv_layers["UVMap"]
    uvl = np.array([[d.uv[0], d.uv[1]] for d in uv_layer.data])
    for lt in me.loop_triangles:
        idx = list(lt.vertices)
        uvs = uvl[[lt.loops[0], lt.loops[1], lt.loops[2]]]
        p = verts[idx]
        # Jacobian of the UV->3D map, per axis
        e1 = p[1] - p[0]
        e2 = p[2] - p[0]
        d1 = np.array([uvs[1, 0] - uvs[0, 0], uvs[1, 1] - uvs[0, 1]])
        d2 = np.array([uvs[2, 0] - uvs[0, 0], uvs[2, 1] - uvs[0, 1]])
        det = d1[0] * d2[1] - d2[0] * d1[1]
        if abs(det) < 1e-14:
            continue
        # UV direction of a 3D direction c solves  e1*a + e2*b = c  then uv = a*d1 + b*d2
        centre = (p[0] + p[1] + p[2]) / 3.0
        c = comb_direction(np.array([centre[0]]), np.array([centre[1]]), np.array([centre[2]]))[0]
        # least squares in the triangle's plane
        A = np.stack([e1, e2], axis=1)  # 3x2
        try:
            ab, *_ = np.linalg.lstsq(A, c, rcond=None)
        except np.linalg.LinAlgError:
            continue
        uv_dir = ab[0] * d1 + ab[1] * d2
        n_uv = np.linalg.norm(uv_dir)
        if n_uv < 1e-12:
            continue
        uv_dir = uv_dir / n_uv
        minx = max(0, int(np.floor(uvs[:, 0].min() * res)))
        maxx = min(res - 1, int(np.ceil(uvs[:, 0].max() * res)))
        miny = max(0, int(np.floor(uvs[:, 1].min() * res)))
        maxy = min(res - 1, int(np.ceil(uvs[:, 1].max() * res)))
        if maxx < minx or maxy < miny:
            continue
        xs = (np.arange(minx, maxx + 1) + 0.5) / res
        ys = (np.arange(miny, maxy + 1) + 0.5) / res
        gx, gy = np.meshgrid(xs, ys)
        det2 = (uvs[1, 0] - uvs[0, 0]) * (uvs[2, 1] - uvs[0, 1]) - (uvs[2, 0] - uvs[0, 0]) * (uvs[1, 1] - uvs[0, 1])
        b1 = ((gx - uvs[0, 0]) * (uvs[2, 1] - uvs[0, 1]) - (uvs[2, 0] - uvs[0, 0]) * (gy - uvs[0, 1])) / det2
        b2 = ((uvs[1, 0] - uvs[0, 0]) * (gy - uvs[0, 1]) - (gx - uvs[0, 0]) * (uvs[1, 1] - uvs[0, 1])) / det2
        b0 = 1.0 - b1 - b2
        inside = (b0 >= -1e-6) & (b1 >= -1e-6) & (b2 >= -1e-6)
        if not inside.any():
            continue
        sl = (slice(miny, maxy + 1), slice(minx, maxx + 1))
        flow[sl][inside] = uv_dir
        strength[sl][inside] = n_uv
    return flow, strength


def downsample(arr, factor):
    """Box downsample a HxWxC array by an integer factor."""
    if factor <= 1:
        return arr
    h, w = arr.shape[0] // factor, arr.shape[1] // factor
    trimmed = arr[: h * factor, : w * factor]
    return trimmed.reshape(h, factor, w, factor, -1).mean(axis=(1, 3))


def box_blur(a, k=3):
    """Coverage-weighted box blur over the first two axes."""
    pad = k // 2
    shape = ((pad, pad), (pad, pad)) + ((0, 0),) * (a.ndim - 2)
    p = np.pad(a, shape, mode="edge")
    out = np.zeros_like(a)
    for dy in range(k):
        for dx in range(k):
            out += p[dy : dy + a.shape[0], dx : dx + a.shape[1]]
    return out / float(k * k)


def smooth_flow(flow, cover, passes=3, k=3):
    """Per-triangle flow is piecewise constant, which shows up as blocky patches
    at extreme close-up. Blur it, weighted by UV coverage, and renormalise."""
    w = cover.astype(np.float64)[..., None]
    f = flow * w
    for _ in range(passes):
        f = box_blur(f, k)
        wb = box_blur(w, k)
        f = f / np.maximum(wb, 1e-6)
    length = np.linalg.norm(f, axis=-1, keepdims=True)
    out = np.where(length > 1e-6, f / np.maximum(length, 1e-6), np.array([1.0, 0.0]))
    return out


def flow_from_positions(pos, cover):
    """Per-texel UV-space direction of the 3D comb field, plus the local texel
    size in metres.

    Deriving the flow from the baked position map (rather than from each
    triangle's Jacobian) keeps it continuous across the surface: the previous
    per-triangle version was piecewise constant, which stamped a 10-20 px
    chevron repeat along the triangle edges.
    """
    P = pos.astype(np.float32)
    dPu = np.zeros_like(P)
    dPv = np.zeros_like(P)
    dPu[:, 1:-1] = P[:, 2:] - P[:, :-2]
    dPv[1:-1, :] = P[2:, :] - P[:-2, :]
    dPu[:, 0] = dPu[:, 1]
    dPu[:, -1] = dPu[:, -2]
    dPv[0, :] = dPv[1, :]
    dPv[-1, :] = dPv[-2, :]

    c = comb_direction(P[..., 0].astype(np.float64), P[..., 1].astype(np.float64), P[..., 2].astype(np.float64)).astype(np.float32)

    A = (dPu * dPu).sum(-1)
    B = (dPu * dPv).sum(-1)
    C = (dPv * dPv).sum(-1)
    D = (dPu * c).sum(-1)
    E = (dPv * c).sum(-1)
    det = A * C - B * B
    ok = (np.abs(det) > 1e-20) & cover
    det = np.where(ok, det, 1.0)
    a = (C * D - B * E) / det
    b = (A * E - B * D) / det
    uv_dir = np.stack([a, b], axis=-1)
    length = np.linalg.norm(uv_dir, axis=-1, keepdims=True)
    uv_dir = np.where(length > 1e-9, uv_dir / np.maximum(length, 1e-9), np.array([1.0, 0.0], dtype=np.float32))

    # metres per texel along each UV axis, averaged to a local texel size
    tu = np.linalg.norm(dPu, axis=-1)
    tv = np.linalg.norm(dPv, axis=-1)
    texel_m = 0.5 * (tu + tv)
    # smooth the texel size so the strand frequency changes gently
    texel_m = box_blur(texel_m[..., None], 5)[..., 0]
    texel_m = np.where(cover, np.maximum(texel_m, 1e-5), 1.0)
    return uv_dir.astype(np.float64), texel_m.astype(np.float64)


def main():
    body = next(o for o in bpy.data.objects if o.type == "MESH" and o.name.startswith("BunnyBody"))
    log(f"baking {body.name}: {len(body.data.polygons)} tris, uv {[l.name for l in body.data.uv_layers]}")

    pos, nrm, cover, tri_n, uv, verts = rasterise(body, RES_ALBEDO)
    log(f"rasterised coverage {cover.mean():.3f}")

    flow, texel_m = flow_from_positions(pos, cover)
    flow = smooth_flow(flow, cover, passes=2, k=3)
    log("flow field done (per-texel, metric)")

    # ---- strand field -----------------------------------------------------
    # Strand coordinates are in METRES (texel coordinate x local texel size), so
    # the grain has the same physical scale on the ear island as on the cheek
    # even though their texel densities differ. Each term is box-filtered over
    # the texel footprint (four sub-texel samples): at 1.5 mm/texel the across-
    # strand period is barely two texels, and point sampling turned that into an
    # isotropic pebble on the diagonally-oriented ear islands (critic F2).
    yy, xx = np.mgrid[0:RES_ALBEDO, 0:RES_ALBEDO]
    uvn = np.stack([xx / RES_ALBEDO, yy / RES_ALBEDO], axis=-1)
    d = flow
    perp = np.stack([-d[..., 1], d[..., 0]], axis=-1)
    along_tex = (uvn * d).sum(axis=-1) * RES_ALBEDO
    across_tex = (uvn * perp).sum(axis=-1) * RES_ALBEDO
    along_m = along_tex * texel_m
    across_m = across_tex * texel_m

    # metre shifts for +/- 0.25 texel along each UV axis, projected through the
    # local flow frame. Averaging the four corners is a cheap box filter.
    a_u = 0.25 * d[..., 0] * texel_m
    a_v = 0.25 * d[..., 1] * texel_m
    c_u = 0.25 * perp[..., 0] * texel_m
    c_v = 0.25 * perp[..., 1] * texel_m

    def noise_stack(along, across, fine_input):
        # anisotropic noise: slow along the comb, fast across it -> strands.
        # 1.9 mm across-strand spacing is still inside the reference's 1-3 px
        # pile at the close-up, but now resolves instead of aliasing.
        strand = (
            0.50 * value_noise(along / 0.0085, across / 0.0019, 3.7)
            + 0.30 * value_noise(along / 0.0036, across / 0.0018, 8.1)
            + 0.20 * value_noise(along / 0.0015, across / 0.0015, 13.3)
        )
        strand = np.clip((strand - 0.5) * 1.9 + 0.5, 0.0, 1.0)
        # clumps: strands group into tufts with gaps between them
        clump = value_noise(along / 0.024, across / 0.0075, 21.0)
        clump = np.clip((clump - 0.5) * 1.7 + 0.5, 0.0, 1.0)
        # a few guard hairs standing proud of the pile
        guard = np.clip((value_noise(along / 0.012, across / 0.0028, 31.0) - 0.70) / 0.30, 0.0, 1.0)
        return strand, clump, guard, fine_input

    fine_field = value_noise(xx / 1.35, yy / 1.35, 11.0) - 0.5
    accum = None
    for su, sv in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
        sample = noise_stack(
            along_m + su * a_u + sv * a_v,
            across_m + su * c_u + sv * c_v,
            fine_field,
        )
        accum = sample if accum is None else tuple(a + b for a, b in zip(accum, sample))
    strand, clump, guard, fine = tuple(a / 4.0 for a in accum)

    # ---- albedo ----------------------------------------------------------
    base = srgb_to_linear(COLOUR_MEDIAN)
    dark = srgb_to_linear(COLOUR_DARK)
    lit = srgb_to_linear(COLOUR_LIT)
    under = srgb_to_linear(COLOUR_UNDER_EAR)

    px, py, pz = pos[..., 0], pos[..., 1], pos[..., 2]
    value_term = 1.0 + 0.100 * (strand - 0.5) * 2.0
    value_term *= 1.0 + 0.050 * (clump - 0.5) * 2.0
    value_term *= 1.0 + 0.030 * (fine * 2.0) + 0.100 * guard
    strand_rand = np.clip(0.5 + 0.5 * np.sin((along_m / 0.0021) + (across_m / 0.0019) * 3.1), 0.0, 1.0)
    albedo = base[None, None, :] * value_term[..., None]

    # hue jitter +-6 degrees: mix toward a redder and a yellower variant
    redder = srgb_to_linear((0x9E, 0x55, 0x2C))
    yellower = srgb_to_linear((0x92, 0x64, 0x3A))
    mix = (strand_rand - 0.5) * 2.0  # -1..1
    hue_mix = np.clip(0.5 + 0.16 * mix, 0.0, 1.0)[..., None]
    hue_a = albedo * (1 - hue_mix) + redder[None, None, :] * (value_term[..., None]) * hue_mix
    hue_b = albedo * hue_mix + yellower[None, None, :] * (value_term[..., None]) * (1 - hue_mix)
    albedo = np.where((mix < 0)[..., None], hue_a, hue_b)

    # under-ear shadow band (measured #834C26), outside the cheek line only
    ear_band = (
        np.clip((np.abs(px) - 0.20) / 0.05, 0.0, 1.0)
        * np.clip((0.50 - pz) / 0.06, 0.0, 1.0)
        * np.clip((pz - 0.16) / 0.05, 0.0, 1.0)
        * np.clip((0.10 - np.abs(py - 0.03)) / 0.08, 0.0, 1.0)
    )[..., None]
    albedo = albedo * (1 - 0.45 * ear_band) + under[None, None, :] * (0.45 * ear_band) * 0.94

    # cooler, greyer belly/chest: desaturate slightly. Constrained to the front
    # underside so it cannot bleed onto the ear islands, which also hang low.
    belly = (
        np.clip((0.26 - pz) / 0.10, 0.0, 1.0)
        * np.clip((py - 0.06) / 0.08, 0.0, 1.0)
        * np.clip((0.15 - np.abs(px)) / 0.06, 0.0, 1.0)
    )[..., None]
    grey = albedo.mean(axis=-1, keepdims=True)
    albedo = albedo * (1 - 0.14 * belly) + (grey * 1.02 + 0.008) * (0.14 * belly)

    # inner-ear fold: the face that points back toward the head sits in shadow,
    # which is what makes the drape read as a cup rather than a flat paddle.
    inner_ear = (
        np.clip((np.abs(px) - 0.20) / 0.06, 0.0, 1.0)
        * np.clip((0.58 - pz) / 0.12, 0.0, 1.0)
        * np.clip(-nrm[..., 0] * np.sign(px), 0.0, 1.0)
    )[..., None]
    albedo = albedo * (1 - 0.08 * inner_ear)

    # ---- muzzle pad + a soft rabbit Y (2026-11-29 fix round) -------------
    # The Stage 2 bake painted the reference's muzzle Y with hard sub-2-texel
    # masks. The muzzle island is only ~21x32 texels, so those masks landed as
    # a pale "paper fold" polygon plus a wire-like X of dark lines between the
    # nose and mouth (critic M1). The pad and cheeks are geometry now
    # (build_bunny.py) and the AO bake carries their creases, so the albedo
    # only adds broad, soft shading: a fur break around the nose, a feathered
    # philtrum and a lip shadow. No lighter decal, no straight-edged mask.
    face_front = np.clip((py - 0.145) / 0.055, 0.0, 1.0)
    muzzle_ell = np.sqrt((px / 0.060) ** 2 + ((pz - 0.292) / 0.048) ** 2 + ((py - 0.245) / 0.034) ** 2)
    muzzle = np.clip(1.0 - (muzzle_ell - 0.60) / 0.40, 0.0, 1.0) * face_front

    # broad soft cheek shadow under the mound line: the reference's W reads as
    # shading, not a painted shape.
    cheek_shade = np.exp(-(((np.abs(px) - 0.060) / 0.045) ** 2 + ((pz - 0.292) / 0.038) ** 2)) * face_front
    albedo = albedo * (1 - 0.10 * cheek_shade[..., None])

    # Soft fur break under the nose leather. The dark nose itself is a mesh;
    # this is only the occlusion halo where fur meets leather.
    nose = np.exp(-(((px / 0.030) ** 2 + ((pz - 0.310) / 0.026) ** 2)) * 1.2) * face_front
    # Feathered philtrum: 8-12 mm wide, no hard centre line, so it can never
    # alias into a wire at this UV density.
    phil = (
        (1.0 - smoothstep_np(0.0030, 0.0075, np.abs(px)))
        * smoothstep_np(0.278, 0.287, pz)
        * (1.0 - smoothstep_np(0.303, 0.311, pz))
    )
    mouth_z = 0.271 + 0.010 * np.clip(np.abs(px) / 0.034, 0.0, 1.0) ** 1.7
    mouth = (
        (1.0 - smoothstep_np(0.0028, 0.0062, np.abs(pz - mouth_z)))
        * (1.0 - smoothstep_np(0.028, 0.040, np.abs(px)))
    )
    nose_col = srgb_to_linear((0x4A, 0x2C, 0x24))
    mouth_col = srgb_to_linear((0x3A, 0x1E, 0x18))
    albedo = albedo * (1 - 0.20 * nose[..., None]) + nose_col[None, None, :] * (0.20 * nose[..., None])
    albedo = albedo * (1 - 0.32 * phil[..., None]) + mouth_col[None, None, :] * (0.32 * phil[..., None])
    albedo = albedo * (1 - 0.22 * mouth[..., None]) + mouth_col[None, None, :] * (0.22 * mouth[..., None])

    # Eye rims: a soft socket shadow so the bigger bead reads as buried in fur.
    # The first pass had the top-arc term inverted (it darkened the cheek, not
    # the socket); the arc is now genuinely above the eye line, and the ring is
    # tighter than the 1.5x-eye attempt so the socket cannot read as a smudge.
    for ex in (-0.118, 0.118):
        d_eye = np.sqrt(((px - ex) / 0.036) ** 2 + ((pz - 0.445) / 0.034) ** 2)
        rim = np.clip(1.0 - (d_eye - 0.50) / 0.50, 0.0, 1.0)[..., None]
        top = np.clip((pz - 0.455) / 0.025, 0.0, 1.0)[..., None]
        albedo = albedo * (1 - (0.24 + 0.12 * top) * rim)

    # measured against the room's actual key light: without this the close-up
    # renders ~11% brighter than the reference median (#975D32).
    # per-channel calibration measured against the reference render: the room's
    # warm key lifts red and drops blue, so the coat needs a blue-weighted gain
    # to land on the measured #975D32 rather than a tan.
    albedo = albedo * np.array([1.20, 1.10, 1.55])
    albedo = np.clip(albedo, 0.0, 1.0)

    # ---- normal map from the strand height -------------------------------
    # The pad and cheek *volume* is real geometry now. The normal field only
    # adds the shallow philtrum groove and a soft lip crease on top of it: a
    # wide, low-relief Y, not the hard raised crease lines that helped make the
    # Stage 2 muzzle read as folded paper.
    nose_h = 0.0
    phil_h = -0.55 * np.exp(-((px / 0.0055) ** 2)) * (
        smoothstep_np(0.279, 0.288, pz) * (1.0 - smoothstep_np(0.300, 0.308, pz))
    )
    mouth_h = -0.24 * np.exp(-((pz - mouth_z) / 0.0042) ** 2) * (
        1.0 - smoothstep_np(0.026, 0.038, np.abs(px))
    )
    cheek_h = np.zeros_like(px)
    for sx in (-0.088, 0.088):
        cheek_h = cheek_h + np.exp(-(((px - sx) / 0.075) ** 2 + ((pz - 0.308) / 0.070) ** 2) * 0.9)
    cheek_h = 0.25 * cheek_h
    muzzle_h = 0.15 * muzzle
    # Two height fields with independent slopes. The strand field is high
    # frequency and anisotropic; the muzzle field is low frequency and must be
    # scaled harder or it disappears under the grain, but not so hard that a
    # 2-texel mask becomes a lit ridge.
    h_fur = 1.00 * strand + 0.10 * clump + 0.05 * guard
    h_face = (nose_h + phil_h + mouth_h + cheek_h + muzzle_h) * face_front
    gxf = np.gradient(h_fur, axis=1)
    gyf = np.gradient(h_fur, axis=0)
    gxf_face = np.gradient(h_face, axis=1)
    gyf_face = np.gradient(h_face, axis=0)
    gmag = np.sqrt(gxf * gxf + gyf * gyf)
    ref = np.percentile(gmag[cover], 95) if cover.any() else 1.0
    k_fur = 0.50 / max(ref, 1e-9)
    k_face = 6.5
    nx = -(gxf * k_fur + gxf_face * k_face)
    ny = -(gyf * k_fur + gyf_face * k_face)
    nz = np.ones_like(nx)
    ln = np.sqrt(nx * nx + ny * ny + nz * nz)
    normal_rgb = np.stack([nx / ln, ny / ln, nz / ln], axis=-1) * 0.5 + 0.5

    # ---- roughness -------------------------------------------------------
    rough = 0.58 + 0.14 * (strand - 0.5) * 2.0
    rough = rough * (1 - 0.10 * belly[..., 0])
    rough = rough * (1 - 0.26 * nose) - 0.05 * mouth
    rough = np.clip(rough, 0.42, 0.76)

    # ---- fur mask (RGBA) --------------------------------------------------
    # A = strand coverage cells, RGB = root->tip tint. The alpha is remapped to a
    # sparse, crisp cell mask: 12 blended shell layers of mid-grey coverage would
    # otherwise stack into a milky halo instead of isolated strands.
    cells = value_noise(along_m / 0.0028, across_m / 0.0022, 41.0)
    cov = np.clip((cells - 0.38) / 0.30, 0.0, 1.0) * (0.42 + 0.58 * strand) * (0.55 + 0.45 * clump)
    cov = smoothstep_np(0.26, 0.62, cov)
    # no shell over the nose leather / mouth line: the face detail must survive
    cov = cov * (1.0 - 0.85 * nose) * (1.0 - 0.45 * mouth)
    root = srgb_to_linear(COLOUR_DARK)
    tip = srgb_to_linear(COLOUR_LIT)
    tint_mix = np.clip(
        0.5 + 0.5 * (strand - 0.5) * 2.0 + 0.25 * (clump - 0.5) * 2.0 + 0.30 * guard,
        0.0,
        1.0,
    )[..., None]
    tint = root[None, None, :] * (1 - tint_mix) + tip[None, None, :] * tint_mix

    # ---- write images ----------------------------------------------------
    def save_rgb(name, arr, res):
        img = bpy.data.images.new(name, width=res, height=res, alpha=False)
        # Non-Color: the PNG bytes are exactly what we write (we do the sRGB
        # encode ourselves for albedo, and raw for normal/roughness).
        img.colorspace_settings.name = "Non-Color"
        rgba = np.ones((res, res, 4), dtype=np.float32)
        rgba[..., :3] = np.clip(arr, 0.0, 1.0)
        img.pixels.foreach_set(rgba.ravel())
        path = os.path.join(OUT, name)
        img.filepath_raw = path
        img.file_format = "PNG"
        img.save()
        log(f"wrote {path}")

    def save_rgba(name, rgb, alpha, res):
        img = bpy.data.images.new(name, width=res, height=res, alpha=True)
        img.colorspace_settings.name = "Non-Color"
        rgba = np.ones((res, res, 4), dtype=np.float32)
        rgba[..., :3] = np.clip(rgb, 0.0, 1.0)
        rgba[..., 3] = np.clip(alpha, 0.0, 1.0)
        img.pixels.foreach_set(rgba.ravel())
        path = os.path.join(OUT, name)
        img.filepath_raw = path
        img.file_format = "PNG"
        img.save()
        log(f"wrote {path}")

    # albedo is stored sRGB (Blender writes 8-bit sRGB PNG from linear floats
    # only when the image colourspace says so), so convert explicitly here and
    # mark the image Non-Color to stop a second conversion on save.
    save_rgb("bunny_albedo.png", linear_to_srgb(albedo), RES_ALBEDO)
    save_rgb("bunny_normal.png", normal_rgb, RES_NORMAL)
    rough_small = downsample(np.repeat(rough[..., None], 3, axis=-1), RES_ALBEDO // RES_ROUGH)
    save_rgb("bunny_rough.png", rough_small, RES_ROUGH)
    save_rgba("bunny_fur_mask.png", linear_to_srgb(tint), cov, RES_MASK)

    np.save(os.path.join(OUT, "ao_input_cover.npy"), cover)
    log("maps written; AO is baked separately with Cycles")


if __name__ == "__main__":
    main()
