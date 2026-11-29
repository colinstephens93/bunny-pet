"""Build the Stage 1 hero bunny: sculpt, retopo, UV, re-skin to the v2 armature.

Everything is parametric so the measured reference numbers can be re-tuned
without touching code. Coordinates are Blender space: +Z up, +Y is the face,
metres, floor at z = 0, total height HEIGHT (0.63, the v2 normalised height).

Run:
  blender --background --factory-startup --python tools/blender/build_bunny.py -- --step all
  blender --background --factory-startup --python tools/blender/build_bunny.py -- --step preview
"""
import argparse
import math
import os
import sys

import bpy
import bmesh
from mathutils import Vector, Matrix

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
WORK = os.path.join(REPO, "tools", "blender", "work")
os.makedirs(WORK, exist_ok=True)

# Pinned pristine v2 asset. NEVER read public/bunny_lop.glb here: this script
# writes that path, so reading it would feed each build its own output.
SRC_GLB = os.path.join(WORK, "bunny_lop_v2.glb")

HEIGHT = 0.63          # total height, floor at z=0 (matches the v2 normalised height)
TARGET_TRIS = 5200     # body cage, inside the plan's 5,000-5,500

# ---------------------------------------------------------------------------
# Measured target silhouette (reference-measurements.json), height fractions.
# half-width in model units at height fraction v above the floor, body only
# (ear geometry is what makes the silhouette widest lower down).
# ---------------------------------------------------------------------------
BODY_RINGS = [
    # (z,          half_x,  half_y,  y_off,  section exponent)
    # Wide, low loaf: the crown is blunt rather than pointed and the base keeps
    # its width, so the silhouette stays near-square like the reference.
    (0.038, 0.150, 0.165, 0.008, 2.30),
    (0.072, 0.176, 0.190, 0.008, 2.32),
    (0.112, 0.198, 0.210, 0.008, 2.36),
    (0.158, 0.219, 0.226, 0.010, 2.40),
    (0.205, 0.236, 0.238, 0.012, 2.40),
    (0.255, 0.251, 0.248, 0.014, 2.40),
    (0.305, 0.259, 0.253, 0.016, 2.40),
    (0.355, 0.260, 0.253, 0.018, 2.40),
    (0.400, 0.255, 0.248, 0.020, 2.38),
    (0.440, 0.246, 0.240, 0.024, 2.36),
    (0.475, 0.236, 0.230, 0.028, 2.34),
    (0.505, 0.223, 0.218, 0.032, 2.30),
    (0.532, 0.207, 0.202, 0.036, 2.28),
    (0.556, 0.188, 0.184, 0.040, 2.24),
    (0.578, 0.165, 0.162, 0.044, 2.20),
    (0.598, 0.136, 0.136, 0.048, 2.16),
    (0.614, 0.102, 0.104, 0.052, 2.10),
    (0.625, 0.062, 0.066, 0.055, 2.05),
    (0.630, 0.014, 0.018, 0.057, 2.00),
]

# One ear: centreline + per-station (half width in the drape plane, half
# thickness across it). It lies against the side of the head and flares so the
# outer edge lands at x ~ 0.31 near z ~ 0.24 - the reference's widest point -
# and the tip stops at v ~ 0.13.
EAR_PATH = [
    # (x,     y,     z,     half_w, half_t)
    # Drapes that flare immediately below the crown (critic F4: widest at ~65%
    # of body height read as a leaf hinged at the head). The widest station is
    # now ~74% of height, the taper runs to a rounded tip that curls inward, and
    # the inner face is dished deeper so the fold catches AO.
    (0.050, 0.040, 0.556, 0.070, 0.032),
    (0.120, 0.042, 0.518, 0.112, 0.040),
    (0.180, 0.048, 0.458, 0.138, 0.044),
    (0.238, 0.062, 0.372, 0.108, 0.041),
    (0.285, 0.080, 0.282, 0.082, 0.034),
    (0.300, 0.105, 0.192, 0.060, 0.026),
    (0.292, 0.130, 0.122, 0.040, 0.018),
    (0.270, 0.150, 0.078, 0.014, 0.008),
]


def log(msg):
    print(f"[build] {msg}")


# ---------------------------------------------------------------------------
# mesh primitives
# ---------------------------------------------------------------------------
def new_mesh_obj(name, verts, faces):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.validate()
    mesh.update()
    ob = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(ob)
    return ob


def superellipse_section(rx, ry, count, exponent):
    """A rounded-square cross-section; exponent 2 = ellipse, higher = boxier."""
    pts = []
    for i in range(count):
        a = 2.0 * math.pi * i / count
        c, s = math.cos(a), math.sin(a)
        x = rx * math.copysign(abs(c) ** (2.0 / exponent), c)
        y = ry * math.copysign(abs(s) ** (2.0 / exponent), s)
        pts.append((x, y))
    return pts


def build_loft(name, rings, segments=48):
    verts = []
    faces = []
    ring_index = []
    for (z, rx, ry, y_off, exponent) in rings:
        section = superellipse_section(rx, ry, segments, exponent)
        start = len(verts)
        for (x, y) in section:
            verts.append((x, y + y_off, z))
        ring_index.append(start)
    for r in range(len(ring_index) - 1):
        a, b = ring_index[r], ring_index[r + 1]
        for i in range(segments):
            j = (i + 1) % segments
            faces.append((a + i, a + j, b + j, b + i))
    # caps
    bottom = len(verts)
    z0, rx0, ry0, yoff0, _ = rings[0]
    verts.append((0.0, yoff0, z0 - 0.004))
    top = len(verts)
    zt, _, _, yofft, _ = rings[-1]
    verts.append((0.0, yofft, zt + 0.002))
    for i in range(segments):
        j = (i + 1) % segments
        faces.append((ring_index[0] + j, ring_index[0] + i, bottom))
        faces.append((ring_index[-1] + i, ring_index[-1] + j, top))
    return new_mesh_obj(name, verts, faces)


def build_ear(name, path, segments=24):
    """A flat drape lofted along a 3D path, wide across the drape, thin front-to-back."""
    pts = [Vector((p[0], p[1], p[2])) for p in path]
    verts = []
    faces = []
    rings = []
    up = Vector((0, 1, 0))
    for i, p in enumerate(pts):
        if i == 0:
            tangent = (pts[1] - pts[0]).normalized()
        elif i == len(pts) - 1:
            tangent = (pts[-1] - pts[-2]).normalized()
        else:
            tangent = (pts[i + 1] - pts[i - 1]).normalized()
        # side vector lies across the drape (roughly in the XZ plane)
        side = tangent.cross(up)
        if side.length < 1e-5:
            side = Vector((1, 0, 0))
        side.normalize()
        normal = side.cross(tangent).normalized()
        half_w = path[i][3]
        half_t = path[i][4]
        start = len(verts)
        for k in range(segments):
            a = 2.0 * math.pi * k / segments
            # rounded ellipse: wide across the drape, thin front-to-back
            c, s = math.cos(a), math.sin(a)
            sx = math.copysign(abs(c) ** 0.78, c)
            sy = math.copysign(abs(s) ** 1.30, s)
            # dish the inner (head-facing) side: thinner there and drawn in,
            # which the AO bake then darkens into a soft inner-ear fold
            inner = sy < 0
            thick = half_t * (0.38 if inner else 1.0)
            offset = side * (sx * half_w) + normal * (sy * thick - (0.34 * half_t if inner else 0.0))
            verts.append(tuple(p + offset))
        rings.append(start)
    for r in range(len(rings) - 1):
        a, b = rings[r], rings[r + 1]
        for i in range(segments):
            j = (i + 1) % segments
            faces.append((a + i, a + j, b + j, b + i))
    # cap both ends
    c0 = len(verts)
    verts.append(tuple(pts[0]))
    c1 = len(verts)
    verts.append(tuple(pts[-1]))
    for i in range(segments):
        j = (i + 1) % segments
        faces.append((rings[0] + j, rings[0] + i, c0))
        faces.append((rings[-1] + i, rings[-1] + j, c1))
    return new_mesh_obj(name, verts, faces)


def build_ellipsoid(name, centre, radii, segments=28, rings=18, squash_front=None):
    cx, cy, cz = centre
    rx, ry, rz = radii
    verts = []
    faces = []
    for r in range(1, rings):
        phi = math.pi * r / rings
        for s in range(segments):
            theta = 2.0 * math.pi * s / segments
            x = math.sin(phi) * math.cos(theta)
            y = math.sin(phi) * math.sin(theta)
            z = math.cos(phi)
            yy = y * ry
            if squash_front is not None and y > 0:
                yy *= squash_front
            verts.append((cx + x * rx, cy + yy, cz + z * rz))
    top = len(verts)
    verts.append((cx, cy, cz + rz))
    bottom = len(verts)
    verts.append((cx, cy, cz - rz))
    for r in range(rings - 2):
        a = r * segments
        b = (r + 1) * segments
        for s in range(segments):
            t = (s + 1) % segments
            faces.append((a + s, a + t, b + t, b + s))
    for s in range(segments):
        t = (s + 1) % segments
        faces.append((top, s, t))
        base = (rings - 2) * segments
        faces.append((bottom, base + t, base + s))
    return new_mesh_obj(name, verts, faces)


# ---------------------------------------------------------------------------
# the bunny
# ---------------------------------------------------------------------------
def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def import_v2():
    bpy.ops.import_scene.gltf(filepath=SRC_GLB)
    objs = {ob.name: ob for ob in bpy.data.objects}
    arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    return objs, arm


def delete_body_remnants(objs):
    """Keep the armature and the eyes only; the v2 nose/mouth/highlights are
    replaced by the Stage 2 dark nose leather and inner-mouth meshes."""
    keep = {"BunnyArmature", "Eye_L", "Eye_R"}
    removed = []
    for ob in list(bpy.data.objects):
        if ob.name in keep:
            continue
        removed.append(ob.name)
        bpy.data.objects.remove(ob, do_unlink=True)
    log(f"removed v2 objects: {removed}")
    return [objs[n] for n in keep if n in objs]


def shape_face(body):
    """Push the two-lobed muzzle pad, cheek mounds, chin and brow out of the loft.

    Separate ellipsoids unioned into the head leave a visible crease at every
    intersection (and the AO bake turns those creases into hard lines). A
    smooth displacement of the head surface itself has no union seam, so the
    same volume reads as one soft mass. The displacement is applied *before*
    the voxel remesh, which then keeps only the broad shape.

    2026-11-29 round 4: the nose/mouth are unfrozen. The single soft pad is
    replaced by two lobes with a central groove, the cheeks get a lateral
    flare (the lower face now measures ~5 % wider than the eye line), and a
    shallow pad/cheek crease is cut between them. The runtime Fur_Coat shader
    adds the crisp AO boundary and the Y philtrum; this pass only has to
    survive the 5.2k-triangle remesh.
    """
    import math as _m

    def bell(dx, dz, rx, rz, power=2.0):
        u = (dx / rx) ** 2 + (dz / rz) ** 2
        return _m.exp(-(u ** (power * 0.5)))

    for v in body.data.vertices:
        x, y, z = v.co
        # only the front half of the head, faded so the back cannot move
        front = min(1.0, max(0.0, (y - 0.08) / 0.10))
        if front <= 0.0:
            continue
        bump = 0.0
        lateral = 0.0
        # cheek mounds: the fullest, widest part of the lower face. The lateral
        # term rounds the front of the cheek without out-running the loft's
        # own widened silhouette (4-6 % wider than the eye line).
        for sx in (-1.0, 1.0):
            c = bell(x - sx * 0.100, z - 0.298, 0.085, 0.050, 3.0)
            bump += 0.030 * c
            lateral += 0.0065 * c
        # two muzzle lobes either side of the philtrum: a fur pad, not a snout.
        # Kept shallow (10.5 mm) and wide so the remesh cannot turn the outline
        # into a plate; the Y is carried by shading.
        for sx in (-1.0, 1.0):
            bump += 0.0105 * bell(x - sx * 0.030, z - 0.293, 0.038, 0.034, 2.5)
        # central philtrum groove (broad enough to survive the voxel remesh)
        bump -= 0.0020 * bell(x, z - 0.296, 0.010, 0.030, 2.0)
        # pad/cheek crease: a shallow, wide valley at the boundary
        for sx in (-1.0, 1.0):
            bump -= 0.0018 * bell(x - sx * 0.060, z - 0.292, 0.018, 0.030, 2.0)
        # lower-lip / chin shelf
        bump += 0.008 * bell(x, z - 0.258, 0.045, 0.026, 3.0)
        bump += 0.004 * bell(x, z - 0.246, 0.030, 0.018, 2.0)
        # brow: a shallow 3 mm shelf, not a horn
        for sx in (-1.0, 1.0):
            bump += 0.003 * bell(x - sx * 0.118, z - 0.458, 0.060, 0.022, 2.0)
        v.co.y = y + bump * front
        v.co.x = x + _m.copysign(1.0, x) * lateral * front


def build_sculpt():
    body = build_loft("Body", BODY_RINGS, segments=72)
    # One subdivision level gives the Gaussian face displacement enough
    # vertices to be smooth; the remesh/retopo replaces the topology anyway.
    bpy.context.view_layer.objects.active = body
    body.select_set(True)
    sub = body.modifiers.new("FaceSub", "SUBSURF")
    sub.levels = 1
    bpy.ops.object.modifier_apply(modifier=sub.name)
    shape_face(body)
    parts = [body]

    # Ears, hugging the head then flaring into the drape.
    for side, sx in (("L", -1), ("R", 1)):
        path = [(sx * x, y, z, w, t) for (x, y, z, w, t) in EAR_PATH]
        parts.append(build_ear(f"Ear_{side}", path))

    # Front paws, side by side under the chest, nearly touching.
    for side, sx in (("L", -1), ("R", 1)):
        parts.append(build_ellipsoid(f"Paw_{side}", (sx * 0.080, 0.152, 0.044), (0.079, 0.104, 0.058)))
    # Hind feet, tucked out at the sides.
    for side, sx in (("L", -1), ("R", 1)):
        parts.append(build_ellipsoid(f"Foot_{side}", (sx * 0.148, 0.005, 0.040), (0.072, 0.098, 0.050)))
    # Tail nub.
    parts.append(build_ellipsoid("Tail", (0.0, -0.200, 0.190), (0.050, 0.050, 0.045)))

    # The glTF import leaves everything selected; join() would swallow the eyes,
    # the catchlights and the armature, so clear the selection first.
    bpy.ops.object.select_all(action="DESELECT")
    for ob in parts:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    body = bpy.context.view_layer.objects.active
    body.name = "BunnyBody"
    return body


def remesh_and_retopo(body, voxel=0.0050, smooth_iters=3, target_tris=TARGET_TRIS):
    bpy.context.view_layer.objects.active = body
    body.select_set(True)

    mod = body.modifiers.new("VoxelRemesh", "REMESH")
    mod.mode = "VOXEL"
    mod.voxel_size = voxel
    mod.use_smooth_shade = True
    mod.use_remove_disconnected = False
    bpy.ops.object.modifier_apply(modifier=mod.name)
    log(f"voxel remesh -> {len(body.data.polygons)} faces")

    sm = body.modifiers.new("Smooth", "SMOOTH")
    sm.factor = 0.45
    sm.iterations = smooth_iters
    bpy.ops.object.modifier_apply(modifier=sm.name)

    # Triangulate first so the decimate ratio maps 1:1 to the exported triangle
    # count instead of to quad faces.
    tri = body.modifiers.new("Tri", "TRIANGULATE")
    tri.min_vertices = 4
    bpy.ops.object.modifier_apply(modifier=tri.name)
    tris_before = len(body.data.polygons)

    dec = body.modifiers.new("Decimate", "DECIMATE")
    dec.decimate_type = "COLLAPSE"
    dec.ratio = min(1.0, target_tris / max(1, tris_before))
    bpy.ops.object.modifier_apply(modifier=dec.name)
    tris = len(body.data.polygons)
    log(f"decimated {tris_before} -> {tris} tris (target {target_tris})")

    # a final light smoothing pass keeps the decimation facets from reading as
    # planes in the fur normal bake
    sm2 = body.modifiers.new("Smooth2", "SMOOTH")
    sm2.factor = 0.35
    sm2.iterations = 2
    bpy.ops.object.modifier_apply(modifier=sm2.name)

    bpy.ops.object.shade_smooth()
    return body


def ground_and_normalise(body):
    """Floor at z = 0 and total height exactly HEIGHT (feet planted, crown at HEIGHT)."""
    mesh = body.data
    zs = [v.co.z for v in mesh.vertices]
    lo, hi = min(zs), max(zs)
    scale = HEIGHT / (hi - lo)
    for v in mesh.vertices:
        v.co.z = (v.co.z - lo) * scale
        v.co.x *= scale
        v.co.y *= scale
    mesh.update()
    zs = [v.co.z for v in mesh.vertices]
    log(f"normalised: z {min(zs):.4f}..{max(zs):.4f}  height {max(zs)-min(zs):.4f}")
    return body


def measure_silhouette(body):
    """Width profile of the new mesh, in the same units as the reference."""
    verts = [body.matrix_world @ v.co for v in body.data.vertices]
    hi = max(v.z for v in verts)
    rows = []
    for pct in range(0, 101, 10):
        z = (pct / 100.0) * hi
        band = [v for v in verts if abs(v.z - z) < 0.01]
        if band:
            widths = [v.x for v in band]
            rows.append((pct, round(max(widths) - min(widths), 4), round(max(widths), 4)))
    log("new silhouette (v%, width, half-width):")
    for r in rows:
        log(f"   {r[0]:3d}%  w={r[1]:.4f}  halfx={r[2]:.4f}")
    return rows


def unwrap(body):
    bpy.context.view_layer.objects.active = body
    for ob in bpy.context.selected_objects:
        ob.select_set(False)
    body.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.004, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    log(f"UV layers: {[l.name for l in body.data.uv_layers]}")

    # second UV set: the Stage 2 shell coordinate. One layer in Stage 1, so the
    # base cage sits at x = 0 of the shell axis, y unused.
    if len(body.data.uv_layers) == 1:
        body.data.uv_layers.new(name="UVMap.001")
    shell = body.data.uv_layers["UVMap.001"]
    for loop in body.data.loops:
        shell.data[loop.index].uv = (0.0, 0.0)
    log(f"UV layers now: {[l.name for l in body.data.uv_layers]}")

    # UV coverage: what fraction of the atlas do the face/ear islands use?
    coverage = uv_coverage(body)
    log(f"UV atlas coverage {coverage['coverage']:.3f}  face/ear share {coverage['face_ear_share']:.3f}")
    return coverage


def uv_coverage(body):
    """Rasterise the UV triangles: total coverage + how much the face/ears own."""
    uv = body.data.uv_layers["UVMap"]
    size = 256
    grid = [[False] * size for _ in range(size)]
    face_grid = [[False] * size for _ in range(size)]
    overlaps = 0
    for poly in body.data.polygons:
        loops = list(poly.loop_indices)
        pts = [(uv.data[li].uv[0], uv.data[li].uv[1]) for li in loops]
        if len(pts) < 3:
            continue
        centre = Vector((poly.center.x, poly.center.y, poly.center.z))
        is_face = centre.z > 0.36 and centre.z < 0.52 and centre.y > 0.0
        ear_zone = abs(centre.x) > 0.19 and centre.z < 0.62
        target = face_grid if (is_face or ear_zone) else None
        minx = max(0, int(min(p[0] for p in pts) * size))
        maxx = min(size - 1, int(max(p[0] for p in pts) * size))
        miny = max(0, int(min(p[1] for p in pts) * size))
        maxy = min(size - 1, int(max(p[1] for p in pts) * size))
        for gy in range(miny, maxy + 1):
            for gx in range(minx, maxx + 1):
                if _point_in_poly((gx + 0.5) / size, (gy + 0.5) / size, pts):
                    if grid[gy][gx]:
                        overlaps += 1
                    grid[gy][gx] = True
                    if target is not None:
                        target[gy][gx] = True
    total = sum(1 for row in grid for c in row if c)
    face_total = sum(1 for row in face_grid for c in row if c)
    return {
        "coverage": total / (size * size),
        "face_ear_share": (face_total / total) if total else 0.0,
        "overlap_cells": overlaps,
    }


def _point_in_poly(px, py, pts):
    inside = False
    n = len(pts)
    j = n - 1
    for i in range(n):
        xi, yi = pts[i]
        xj, yj = pts[j]
        if (yi > py) != (yj > py):
            xint = (xj - xi) * (py - yi) / (yj - yi) + xi
            if px < xint:
                inside = not inside
        j = i
    return inside


def mesh_half_extents(ob):
    xs = [v.co.x for v in ob.data.vertices]
    ys = [v.co.y for v in ob.data.vertices]
    zs = [v.co.z for v in ob.data.vertices]
    return (
        max(0.5 * (max(xs) - min(xs)), 1e-6),
        max(0.5 * (max(ys) - min(ys)), 1e-6),
        max(0.5 * (max(zs) - min(zs)), 1e-6),
    )


def bone_parent_matrix(arm, bone_name):
    """World matrix Blender uses for an object parented to the tail of a bone."""
    bone = arm.data.bones[bone_name]
    return arm.matrix_world @ bone.matrix_local @ Matrix.Translation((0.0, bone.length, 0.0))


def attach_to_head(ob, arm, desired_world):
    """Parent to the Head bone with an identity parent-inverse so both eyes get
    the same convention. Setting matrix_world on the imported, bone-parented
    objects kept their differing v2 parent-inverses, which exported the two eyes
    at asymmetric positions (they were symmetric in Blender but not in the GLB).
    """
    ob.parent = arm
    ob.parent_type = "BONE"
    ob.parent_bone = "Head"
    ob.matrix_parent_inverse = Matrix.Identity(4)
    ob.matrix_basis = bone_parent_matrix(arm, "Head").inverted() @ desired_world


def place_eyes(body, eye_obs, highlights, arm, eye_x=0.118, eye_z=0.445, sink=0.0105,
               eye_radii=(0.0097, 0.0390, 0.0225), hl_radii=(0.0042, 0.0042, 0.0042)):
    """Drop the v2 eyeballs onto the new face: ray-cast the surface, sink them
    so only a bead shows, and shape the vertical teardrop with node scale.

    The blink path scales node Y, so the rest scale here is just the eye's
    visual aspect; no clip is touched.

    2026-11-29 fix round: the eyes were 1.9 % of bunny width (reference ≈3 %),
    so the rest scale is now 1.65x wide and 1.30x tall (critic M2). The first
    attempt used a uniform 1.5x and produced a 31x55 bead: the height overshot
    the reference's almond because the socket shadow merged with the eye. This
    aspect (visible ≈1.4:1, taller than wide) matches the reference and lands
    at about 3 % of bunny width.
    """
    placed = {}
    for ob in eye_obs:
        sx = -1.0 if ob.name.endswith("_L") else 1.0
        origin = Vector((sx * eye_x, 1.2, eye_z))
        direction = Vector((0.0, -1.0, 0.0))
        hit, loc, normal, _ = body.ray_cast(origin, direction)
        if not hit:
            raise RuntimeError(f"eye ray missed the body for {ob.name}")
        centre = loc - normal * sink
        r0 = mesh_half_extents(ob)
        scale = Vector((eye_radii[0] / r0[0], eye_radii[1] / r0[1], eye_radii[2] / r0[2]))
        # A slight per-side Y tilt turns the vertical ellipse into an almond;
        # the reference eyes are tilted, not symmetric ovals. Round 4 narrows
        # and lengthens the bead (31 x 66 px projected) so the fur hood leaves
        # a tall almond rather than a round dot.
        tilt = Matrix.Rotation(math.radians(14.0 if sx > 0 else -14.0), 4, "Y")
        attach_to_head(ob, arm, Matrix.Translation(centre) @ tilt @ Matrix.Diagonal(scale).to_4x4())
        placed[ob.name] = centre
        log(f"eye {ob.name}: surface y={loc.y:.4f} -> centre {tuple(round(v,4) for v in centre)} scale {tuple(round(v,3) for v in scale)}")

    for hl in highlights:
        # the imported highlight objects are named Sphere.00x, so decide the
        # side from the object's current world X rather than its name
        side = -1.0 if hl.matrix_world.translation.x < 0 else 1.0
        eye_name = "Eye_L" if side < 0 else "Eye_R"
        centre = placed.get(eye_name)
        if centre is None:
            continue
        r0 = mesh_half_extents(hl)
        scale = Vector((hl_radii[0] / r0[0], hl_radii[1] / r0[1], hl_radii[2] / r0[2]))
        # a hair forward of the eye centre: the reference has no catchlight, so
        # this stays a faint moisture glint rather than a specular dot
        offset = Vector((0.0, 0.018, 0.004))
        attach_to_head(hl, arm, Matrix.Translation(centre + offset) @ Matrix.Diagonal(scale).to_4x4())
        log(f"highlight {hl.name}: -> {tuple(round(v,4) for v in (centre + offset))}")
    return placed


def round_eyes(eye_obs, levels=2):
    """The v2 eyeballs are 80-triangle spheres, which read as faceted octagons
    at the mandatory close-up. Subdivide them in place; they stay separate
    objects named Eye_L / Eye_R with material Eye_Black, so the blink path is
    untouched."""
    for ob in eye_obs:
        bpy.ops.object.select_all(action="DESELECT")
        bpy.context.view_layer.objects.active = ob
        ob.select_set(True)
        mod = ob.modifiers.new("Round", "SUBSURF")
        mod.levels = levels
        mod.render_levels = levels
        bpy.ops.object.modifier_apply(modifier=mod.name)
        log(f"eye {ob.name}: {len(ob.data.polygons)} faces after subdivision")


def lid_material():
    """Under-fur lid hood: a matte, slightly darker fur colour.

    Kept as its own GLB material (one draw per eye lid) so the runtime can give
    it the feathered alpha edge without touching the coat's opaque material.
    """
    mat = bpy.data.materials.new("Lid_Fur")
    mat.use_nodes = True
    mat.use_backface_culling = True
    nt = mat.node_tree
    bsdf = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if bsdf is None:
        bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
        out = next((n for n in nt.nodes if n.type == "OUTPUT_MATERIAL"), None) or nt.nodes.new("ShaderNodeOutputMaterial")
        nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    # Warm muted tan close to the lit coat: the hood has to read as face fur
    # crossing the bead, not a dark ring around it.
    bsdf.inputs["Base Color"].default_value = (0.300, 0.150, 0.075, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.95
    bsdf.inputs["Metallic"].default_value = 0.0
    for key in ("Specular IOR Level", "Specular"):
        if key in bsdf.inputs:
            bsdf.inputs[key].default_value = 0.04
    return mat


def build_eye_lid(name, rx, ry, rz, material, segments=44, radial=8, r_out=1.16):
    """A fur hood over the upper eye plus a thin rim around the rest.

    Built in the eyeball's own *geometry* space (rx/ry/rz are the eye mesh's
    max half extents, so the lid shares the eye node's non-uniform scale). The
    hood's inner edge reaches almost to the top centre and fades out over ~0.6
    of the eye radius (the ~14 px soft top gradient); the rim band is only 0.24
    radius deep, giving the ~4 px feather around the lower edge. Vertices with
    r > 1 dive back into the face so the hood has no floating outer border.
    """
    verts = []
    faces = []
    for i in range(segments):
        a = 2.0 * math.pi * i / segments
        up = max(0.0, math.sin(a))
        r_in = max(0.02, 0.76 - 0.74 * (up ** 1.35))
        for j in range(radial + 1):
            t = j / radial
            r = r_in + (r_out - r_in) * t
            if r <= 1.0:
                # +Y is the face: the hood sits proud of the eyeball
                depth = math.sqrt(max(0.0, 1.0 - r * r)) + 0.040
            else:
                # dive back into the head: no floating outer border
                depth = 0.040 - 2.60 * (r - 1.0)
            verts.append((r * math.cos(a) * rx, depth * ry, r * math.sin(a) * rz))
    strand = radial + 1
    for i in range(segments):
        i2 = (i + 1) % segments
        for j in range(radial):
            a0 = i * strand + j
            a1 = a0 + 1
            b0 = i2 * strand + j
            b1 = b0 + 1
            # angular then radial: the sheet's normal points +Y (out of the face)
            faces.append((a0, b0, b1, a1))
    ob = new_mesh_obj(name, verts, faces)
    ob.data.materials.append(material)
    log(f"eye lid {name}: {len(ob.data.polygons)} quads")
    return ob


def build_eye_lids(eyes, arm):
    """Two fur-overhang hoods, sharing each eye's node transform exactly.

    The eye node scale is rest-space geometry scaling (the blink clips key it),
    so the lid must copy the *node transform*, not read the posed world matrix:
    the imported armature can already be posed, which would bake a head offset
    into the lid and detach it from the bead.
    """
    material = lid_material()
    out = []
    for eye in eyes:
        side = eye.name.rsplit("_", 1)[-1]
        rx = max(abs(v.co.x) for v in eye.data.vertices)
        ry = max(abs(v.co.y) for v in eye.data.vertices)
        rz = max(abs(v.co.z) for v in eye.data.vertices)
        lid = build_eye_lid(f"Eye_Lid_{side}", rx, ry, rz, material)
        lid.parent = arm
        lid.parent_type = "BONE"
        lid.parent_bone = "Head"
        lid.matrix_parent_inverse = Matrix.Identity(4)
        lid.matrix_basis = eye.matrix_basis.copy()
        bpy.ops.object.select_all(action="DESELECT")
        bpy.context.view_layer.objects.active = lid
        lid.select_set(True)
        bpy.ops.object.shade_smooth()
        out.append(lid)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--step", default="all")
    args = ap.parse_args(sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else [])

    clear_scene()
    objs, arm = import_v2()
    kept = delete_body_remnants(objs)
    log(f"kept: {[o.name for o in kept]}")
    for act in bpy.data.actions:
        log(f"action {act.name}")

    body = build_sculpt()
    body = remesh_and_retopo(body)
    body = ground_and_normalise(body)
    measure_silhouette(body)

    eyes = [objs[n] for n in ("Eye_L", "Eye_R") if n in objs]
    round_eyes(eyes)
    place_eyes(body, eyes, [], arm)
    build_eye_lids(eyes, arm)
    unwrap(body)

    blend = os.path.join(WORK, "stage1_body.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend)
    log(f"saved {blend}")


if __name__ == "__main__":
    main()
