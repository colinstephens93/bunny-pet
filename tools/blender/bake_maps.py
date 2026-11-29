"""Bake the hero fur maps using pure 3D Line Integral Convolution (3D LIC).

Computing combed strands directly in 3D space (advecting 3D value noise along
the smooth 3D comb vector field C(P)) makes the coat 100% continuous across
BOTH triangle edges AND UV island seams—eliminating triangle-Jacobian phase jumps!

Run:
  blender --background --factory-startup tools/blender/work/stage1_body.blend \
      --python tools/blender/bake_maps.py
"""
import math
import os
import sys

import bpy
import numpy as np

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(REPO, "tools", "blender", "work", "tex")
os.makedirs(OUT, exist_ok=True)

RES_ALBEDO = 1024
RES_NORMAL = 1024
RES_ROUGH = 512
RES_MASK = 1024

# Calibrated directly against Reference B (GameRush lop bunny):
# Warm, velvety russet-ginger orange-brown coat (rich warmth without neon blotches),
# distinctly lighter warm cream-apricot chest/belly & paws, and soft inner-ear blush.
COLOUR_MEDIAN = (0xA6, 0x5B, 0x27)      # warm ginger-sienna core
COLOUR_DARK = (0x7E, 0x3F, 0x18)        # toasted sienna fur root
COLOUR_LIT = (0xBF, 0x73, 0x39)         # golden-ginger combed tip
COLOUR_CHEST = (0xDC, 0xA8, 0x78)       # lighter warm cream-apricot chest & belly
COLOUR_PAW = (0xE3, 0xB4, 0x86)         # warm buff-cream front paws & toes
COLOUR_BLUSH = (0xDC, 0x82, 0x6C)       # soft rosy-peach inner-ear blush
COLOUR_UNDER_EAR = (0x7B, 0x3F, 0x1A)   # warm umber ear-fold shadow


def log(msg):
    print(f"[bake] {msg}")


def srgb_to_linear(c):
    c = np.asarray(c, dtype=np.float64) / 255.0
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def linear_to_srgb(c):
    c = np.clip(c, 0.0, 1.0)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(c, 1.0 / 2.4) - 0.055)


def hash3(ix, iy, iz, seed=0.0):
    v = np.sin(ix * 127.1 + iy * 311.7 + iz * 191.9 + seed * 74.7) * 43758.5453123
    return v - np.floor(v)


def value_noise_3d(x, y, z, seed=0.0):
    """Smooth trilinear 3D value noise: 100% C^1 continuous across triangles & UV seams."""
    ix = np.floor(x)
    iy = np.floor(y)
    iz = np.floor(z)
    fx = x - ix
    fy = y - iy
    fz = z - iz
    ux = fx * fx * (3.0 - 2.0 * fx)
    uy = fy * fy * (3.0 - 2.0 * fy)
    uz = fz * fz * (3.0 - 2.0 * fz)

    c000 = hash3(ix, iy, iz, seed)
    c100 = hash3(ix + 1.0, iy, iz, seed)
    c010 = hash3(ix, iy + 1.0, iz, seed)
    c110 = hash3(ix + 1.0, iy + 1.0, iz, seed)
    c001 = hash3(ix, iy, iz + 1.0, seed)
    c101 = hash3(ix + 1.0, iy, iz + 1.0, seed)
    c011 = hash3(ix, iy + 1.0, iz + 1.0, seed)
    c111 = hash3(ix + 1.0, iy + 1.0, iz + 1.0, seed)

    x00 = c000 + ux * (c100 - c000)
    x10 = c010 + ux * (c110 - c010)
    x01 = c001 + ux * (c101 - c001)
    x11 = c011 + ux * (c111 - c011)

    y0 = x00 + uy * (x10 - x00)
    y1 = x01 + uy * (x11 - x01)
    return y0 + uz * (y1 - y0)


def lic_3d(pos, comb, cross_scale, step_along, taps=3, seed=0.0):
    """3D Line Integral Convolution: averages 3D noise along `comb` over (-taps..+taps)
    to create silky, seam-free, triangle-free combed fur strands in 3D space."""
    acc = np.zeros(pos.shape[:2], dtype=np.float64)
    w_tot = 0.0
    inv_s = 1.0 / cross_scale
    px, py, pz = pos[..., 0], pos[..., 1], pos[..., 2]
    cx, cy, cz = comb[..., 0], comb[..., 1], comb[..., 2]
    for k in range(-taps, taps + 1):
        w = 1.0 - 0.12 * abs(k)
        s = k * step_along
        val = value_noise_3d(
            (px + s * cx) * inv_s,
            (py + s * cy) * inv_s,
            (pz + s * cz) * inv_s,
            seed,
        )
        acc += w * val
        w_tot += w
    return acc / w_tot


def smoothstep_np(edge0, edge1, x):
    t = np.clip((x - edge0) / (edge1 - edge0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def dilate_uv(arr, cover, steps=10):
    out = arr.copy()
    mask = cover.copy()
    is_vec = out.ndim == 3
    for _ in range(steps):
        empty = ~mask
        if not empty.any():
            break
        acc = np.zeros_like(out)
        cnt = np.zeros(mask.shape, dtype=np.float64)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                if dx == 0 and dy == 0:
                    continue
                m_shift = np.roll(np.roll(mask, dy, axis=0), dx, axis=1)
                v_shift = np.roll(np.roll(out, dy, axis=0), dx, axis=1)
                if is_vec:
                    acc += v_shift * m_shift[..., None]
                else:
                    acc += v_shift * m_shift
                cnt += m_shift
        fill = empty & (cnt > 0)
        if not fill.any():
            break
        if is_vec:
            out[fill] = acc[fill] / cnt[fill][..., None]
        else:
            out[fill] = acc[fill] / cnt[fill]
        mask |= fill
    return out


def comb_direction(px, py, pz):
    x, y, z = px, py, pz
    ax = np.abs(x)
    crown_w = np.clip((z - 0.49) / 0.11, 0.0, 1.0)
    crown = np.stack([x * 1.4, (y - 0.06) * 1.1, np.full_like(z, -0.45)], axis=-1)

    ear_w = np.clip((ax - 0.145) / 0.055, 0.0, 1.0) * np.clip((0.59 - z) / 0.09, 0.0, 1.0) * np.clip((0.10 - y) / 0.08, 0.0, 1.0)
    ear = np.stack([np.sign(x) * 0.22, np.full_like(z, 0.06), -np.ones_like(z)], axis=-1)

    cheek_w = np.clip((y - 0.08) / 0.08, 0.0, 1.0) * np.clip((z - 0.28) / 0.05, 0.0, 1.0) * np.clip((0.50 - z) / 0.06, 0.0, 1.0)
    cheek = np.stack([x * 1.35, np.full_like(z, 0.22), np.full_like(z, -0.78)], axis=-1)

    paw_w = np.clip((0.085 - z) / 0.045, 0.0, 1.0) * np.clip((y - 0.09) / 0.05, 0.0, 1.0)
    paw = np.stack([(x - np.sign(x) * 0.074) * 0.7, np.full_like(z, 0.85), np.full_like(z, -0.55)], axis=-1)

    down = np.stack([x * 0.16, np.full_like(z, 0.04), -np.ones_like(z)], axis=-1)

    dirs = (
        crown * crown_w[..., None]
        + ear * ear_w[..., None]
        + cheek * cheek_w[..., None]
        + paw * paw_w[..., None]
    )
    weight = crown_w + ear_w + cheek_w + paw_w
    dirs = dirs + down * np.clip(1.0 - weight, 0.0, 1.0)[..., None]
    length = np.linalg.norm(dirs, axis=-1, keepdims=True)
    return dirs / np.maximum(length, 1e-6)


def rasterise(mesh_obj, res):
    me = mesh_obj.data
    me.calc_loop_triangles()
    uv_layer = me.uv_layers["UVMap"]
    uv = np.array([[d.uv[0], d.uv[1]] for d in uv_layer.data], dtype=np.float64)
    verts = np.array([v.co[:] for v in me.vertices], dtype=np.float64)
    normals = np.array([v.normal[:] for v in me.vertices], dtype=np.float64)

    pos = np.zeros((res, res, 3), dtype=np.float64)
    nrm = np.zeros((res, res, 3), dtype=np.float64)
    cover = np.zeros((res, res), dtype=bool)

    for lt in me.loop_triangles:
        idx = list(lt.vertices)
        uvs = uv[[lt.loops[0], lt.loops[1], lt.loops[2]]]
        p = verts[idx]
        n = normals[idx]
        if np.linalg.norm(np.cross(p[1] - p[0], p[2] - p[0])) < 1e-12:
            continue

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
        inside = (b0 >= -1e-5) & (b1 >= -1e-5) & (b2 >= -1e-5)
        if not inside.any():
            continue
        sub = np.zeros((gy.shape[0], gx.shape[1], 3))
        nsub = np.zeros_like(sub)
        for k in range(3):
            sub[..., k] = b0 * p[0, k] + b1 * p[1, k] + b2 * p[2, k]
            nsub[..., k] = b0 * n[0, k] + b1 * n[1, k] + b2 * n[2, k]
        sl = (slice(miny, maxy + 1), slice(minx, maxx + 1))
        pos[sl][inside] = sub[inside]
        nrm[sl][inside] = nsub[inside]
        cover[sl] |= inside

    pos = dilate_uv(pos, cover, steps=10)
    nrm = dilate_uv(nrm, cover, steps=10)
    ln = np.linalg.norm(nrm, axis=-1, keepdims=True)
    nrm = nrm / np.maximum(ln, 1e-9)
    return pos, nrm, cover


def downsample(arr, factor):
    if factor <= 1:
        return arr
    h, w = arr.shape[0] // factor, arr.shape[1] // factor
    trimmed = arr[: h * factor, : w * factor]
    return trimmed.reshape(h, factor, w, factor, -1).mean(axis=(1, 3))


def main():
    body = next(o for o in bpy.data.objects if o.type == "MESH" and o.name.startswith("BunnyBody"))
    log(f"baking {body.name}: {len(body.data.polygons)} tris, uv {[l.name for l in body.data.uv_layers]}")

    pos, nrm, cover = rasterise(body, RES_ALBEDO)
    log(f"rasterised coverage {cover.mean():.3f} (with 10px UV gutter dilation)")

    comb = comb_direction(pos[..., 0], pos[..., 1], pos[..., 2])

    # ---- Pure 3D LIC multi-scale combed fur (zero triangle/UV artifacts!) ----
    # 1. Fine combed strands (~2.1 mm wide, ~14 mm long) for close-up crispness
    fine_s = lic_3d(pos, comb, cross_scale=0.0021, step_along=0.0024, taps=3, seed=3.7)
    fine_s = np.clip((fine_s - 0.5) * 2.5 + 0.5, 0.0, 1.0)
    # 2. Medium combed fur tufts (~4.2 mm wide, ~26 mm long) — survives phone gameplay zoom!
    mid_t = lic_3d(pos, comb, cross_scale=0.0042, step_along=0.0044, taps=3, seed=15.3)
    mid_t = np.clip((mid_t - 0.5) * 2.3 + 0.5, 0.0, 1.0)
    # 3. Gentle combed locks (~7.5 mm wide, ~42 mm long) — directional flow on ears/forehead/chest
    macro_l = lic_3d(pos, comb, cross_scale=0.0075, step_along=0.0070, taps=3, seed=27.4)
    macro_l = np.clip((macro_l - 0.5) * 2.0 + 0.5, 0.0, 1.0)
    # 4. Crisp guard-hair highlights along combed strands
    guard_raw = lic_3d(pos, comb, cross_scale=0.0028, step_along=0.0036, taps=3, seed=39.1)
    guard = np.clip((guard_raw - 0.62) / 0.30, 0.0, 1.0)
    log("3D LIC multi-scale fur field done")

    strand = np.clip(0.42 * fine_s + 0.38 * mid_t + 0.20 * macro_l, 0.0, 1.0)

    # ---- Regional colour palette (Reference B) ---------------------------
    base = srgb_to_linear(COLOUR_MEDIAN)
    dark = srgb_to_linear(COLOUR_DARK)
    lit = srgb_to_linear(COLOUR_LIT)
    chest_col = srgb_to_linear(COLOUR_CHEST)
    paw_col = srgb_to_linear(COLOUR_PAW)
    blush_col = srgb_to_linear(COLOUR_BLUSH)
    under_ear = srgb_to_linear(COLOUR_UNDER_EAR)

    px, py, pz = pos[..., 0], pos[..., 1], pos[..., 2]
    ax = np.abs(px)

    coat_mix = np.clip(0.50 + 0.56 * (strand - 0.5) + 0.16 * (macro_l - 0.5) + 0.18 * guard, 0.0, 1.0)[..., None]
    albedo = np.where(
        coat_mix < 0.5,
        dark[None, None, :] * (1.0 - coat_mix * 2.0) + base[None, None, :] * (coat_mix * 2.0),
        base[None, None, :] * (2.0 - coat_mix * 2.0) + lit[None, None, :] * (coat_mix * 2.0 - 1.0),
    )

    # Warm rufous richness on crown, forehead bridge, and upper ears
    rufous_zone = np.clip(
        smoothstep_np(0.38, 0.54, pz) * smoothstep_np(-0.04, 0.08, py),
        0.0,
        1.0,
    )[..., None]
    rufous_tint = srgb_to_linear((0xB6, 0x5E, 0x24))[None, None, :]
    albedo = albedo * (1.0 - 0.22 * rufous_zone) + rufous_tint * (0.22 * rufous_zone) * (0.76 + 0.48 * coat_mix)

    # Distinctly lighter warm cream-apricot chest & belly bib (Priority 3: clearly visible at distance!)
    chest_bib = (
        smoothstep_np(0.305, 0.235, pz)
        * smoothstep_np(0.015, 0.110, py)
        * smoothstep_np(0.185, 0.080, ax)
    )[..., None]
    albedo = albedo * (1.0 - 0.66 * chest_bib) + chest_col[None, None, :] * (0.66 * chest_bib) * (0.82 + 0.36 * coat_mix)

    # Warm cream-buff front paws & hind toes (Priority 4)
    front_paws = (
        smoothstep_np(0.105, 0.035, pz)
        * smoothstep_np(0.090, 0.145, py)
        * smoothstep_np(0.158, 0.112, ax)
    )
    hind_toes = (
        smoothstep_np(0.064, 0.020, pz)
        * smoothstep_np(0.135, 0.165, ax)
        * smoothstep_np(-0.015, 0.045, py)
    )
    paw_zone = np.clip(front_paws + hind_toes, 0.0, 1.0)[..., None]
    albedo = albedo * (1.0 - 0.68 * paw_zone) + paw_col[None, None, :] * (0.68 * paw_zone) * (0.84 + 0.32 * coat_mix)

    # Crisp warm AO in the 3 toe valleys of each front paw + between-paws chest shadow + sole rim
    toe_ao = np.zeros_like(px)
    for cleft_x in (0.043, 0.074, 0.105):
        d_cleft = (ax - cleft_x) / 0.0068
        toe_ao += np.exp(-(d_cleft * d_cleft))
    toe_ao *= smoothstep_np(0.165, 0.195, py) * smoothstep_np(0.062, 0.028, pz) * smoothstep_np(0.002, 0.010, pz)
    between_paws = np.exp(-((px / 0.024) ** 2)) * smoothstep_np(0.085, 0.140, py) * smoothstep_np(0.088, 0.048, pz)
    sole_ao = smoothstep_np(0.014, 0.002, pz) * 0.24
    albedo *= (1.0 - np.clip(0.30 * toe_ao + 0.36 * between_paws + sole_ao, 0.0, 0.48))[..., None]

    # Hint of inner-ear blush (Priority 5): soft rosy-peach inside the forward-cupped concave ear dish
    ear_inward = np.clip(-nrm[..., 0] * np.sign(px) * 0.68 + nrm[..., 1] * 0.58, 0.0, 1.0)
    inner_ear_blush = (
        smoothstep_np(0.180, 0.220, ax)
        * smoothstep_np(0.510, 0.415, pz)
        * smoothstep_np(0.118, 0.175, pz)
        * smoothstep_np(0.12, 0.52, ear_inward)
    )[..., None]
    albedo = albedo * (1.0 - 0.50 * inner_ear_blush) + blush_col[None, None, :] * (0.50 * inner_ear_blush) * (0.88 + 0.24 * coat_mix)

    # Under-ear fold shadow on the cheek/shoulder side
    ear_crease = (
        smoothstep_np(0.150, 0.195, ax)
        * smoothstep_np(0.515, 0.435, pz)
        * smoothstep_np(0.150, 0.220, pz)
        * smoothstep_np(0.110, 0.045, py)
    )[..., None]
    albedo = albedo * (1.0 - 0.30 * ear_crease) + under_ear[None, None, :] * (0.30 * ear_crease)

    # ---- Soft Holland Lop face lifts & W-jawline -------------------------
    face_front = smoothstep_np(0.085, 0.145, py)

    # Warm buff lift on the lower whisker pads, lower cheek margin, and oblique brow fold
    pad_lift = np.exp(-(((ax - 0.044) / 0.052) ** 2 + ((pz - 0.334) / 0.036) ** 2)) * face_front
    brow_z = 0.486 - 0.30 * ((ax - 0.075) / 0.045) * 0.018
    brow_lift = np.exp(-(((ax - 0.098) / 0.040) ** 2 + ((pz - brow_z) / 0.018) ** 2)) * face_front
    lift_w = np.clip(0.32 * pad_lift + 0.22 * brow_lift, 0.0, 0.38)[..., None]
    albedo = albedo * (1.0 - lift_w) + chest_col[None, None, :] * lift_w * (0.88 + 0.24 * coat_mix)

    # Soft W-shaped under-cheek & under-chin collar shadow
    jaw_z = 0.294 - 0.006 * np.cos(np.minimum(1.0, ax / 0.088) * np.pi)
    jaw_ao = np.exp(-(((pz - jaw_z) / 0.018) ** 2)) * smoothstep_np(0.165, 0.030, ax) * face_front
    albedo *= (1.0 - 0.18 * jaw_ao[..., None])

    # Eye socket warm shading
    for ex in (-0.100, 0.100):
        d_eye = np.sqrt(((px - ex) / 0.032) ** 2 + ((pz - 0.452) / 0.032) ** 2)
        rim = np.clip(1.0 - (d_eye - 0.45) / 0.55, 0.0, 1.0)[..., None]
        top = np.clip((pz - 0.458) / 0.024, 0.0, 1.0)[..., None]
        albedo *= (1.0 - (0.20 + 0.12 * top) * rim)

    albedo = np.clip(albedo * np.array([1.10, 1.04, 0.98]), 0.0, 1.0)

    # ---- Normal map from smooth 3D LIC height field ----------------------
    h_fur = 0.46 * fine_s + 0.36 * mid_t + 0.18 * macro_l + 0.08 * guard
    h_detail = -0.16 * toe_ao - 0.10 * jaw_ao
    gxf = np.gradient(h_fur, axis=1)
    gyf = np.gradient(h_fur, axis=0)
    gxd = np.gradient(h_detail, axis=1)
    gyd = np.gradient(h_detail, axis=0)
    gmag = np.sqrt(gxf * gxf + gyf * gyf)
    ref = np.percentile(gmag[cover], 95) if cover.any() else 1.0
    k_fur = 0.58 / max(ref, 1e-9)
    nx = -(gxf * k_fur + gxd * 3.2)
    ny = -(gyf * k_fur + gyd * 3.2)
    nz = np.ones_like(nx)
    ln = np.sqrt(nx * nx + ny * ny + nz * nz)
    normal_rgb = np.stack([nx / ln, ny / ln, nz / ln], axis=-1) * 0.5 + 0.5

    # ---- Roughness -------------------------------------------------------
    rough = 0.65 + 0.12 * (strand - 0.5) * 2.0
    rough = np.clip(rough - 0.05 * chest_bib[..., 0] - 0.05 * guard, 0.50, 0.80)

    # ---- Fur shell mask (3D LIC tufted cells + matching regional tint) ----
    cells_fine = lic_3d(pos, comb, cross_scale=0.0025, step_along=0.0022, taps=2, seed=47.1)
    cells_tuft = lic_3d(pos, comb, cross_scale=0.0048, step_along=0.0045, taps=2, seed=61.3)
    cells = 0.50 * cells_fine + 0.50 * cells_tuft
    cov = np.clip((cells - 0.34) / 0.30, 0.0, 1.0) * (0.45 + 0.55 * strand)
    cov = smoothstep_np(0.20, 0.58, cov)

    # Smooth warm under-coat tint for shells (no bright guard spikes that stipple on grazing slopes!)
    smooth_mix = np.clip(0.45 + 0.30 * (mid_t - 0.5), 0.0, 1.0)[..., None]
    shell_tint = np.clip(albedo * (0.82 + 0.10 * smooth_mix), 0.0, 1.0)

    def save_rgb(name, arr, res):
        img = bpy.data.images.new(name, width=res, height=res, alpha=False)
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

    save_rgb("bunny_albedo.png", linear_to_srgb(albedo), RES_ALBEDO)
    save_rgb("bunny_normal.png", normal_rgb, RES_NORMAL)
    rough_small = downsample(np.repeat(rough[..., None], 3, axis=-1), RES_ALBEDO // RES_ROUGH)
    save_rgb("bunny_rough.png", rough_small, RES_ROUGH)
    save_rgba("bunny_fur_mask.png", linear_to_srgb(shell_tint), cov, RES_MASK)

    np.save(os.path.join(OUT, "ao_input_cover.npy"), cover)
    log("maps written; AO is baked separately with Cycles")


if __name__ == "__main__":
    main()
