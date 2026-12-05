"""Build the hero bunny: upright Holland Lop posture, low cheeks, 4-toed paws, wide crown ears.

Coordinates are Blender space: +Z up, +Y is the front/face, metres, floor at z = 0,
total height HEIGHT (0.640 m, aligned to BunnyArmature's upright skeleton).

Run:
  blender --background --factory-startup --python tools/blender/build_bunny.py -- --step all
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

SRC_GLB = os.path.join(WORK, "bunny_lop_v2.glb")

HEIGHT = 0.640         # upright sitting height, floor at z=0
TARGET_TRIS = 5200     # exact body cage count (12 shells -> 62,400 tris)

# ---------------------------------------------------------------------------
# Reference-B matched upright Holland Lop proportions:
#   - Grounded plump haunches & chest (z 0.04..0.28, half_x ~0.205): ~44% of height
#     below the overhanging cheeks so the chest & 4-toed paws read clearly
#   - Soft collar waist at z ~0.295 (half_x ~0.168) tucked under the jowls
#   - Big, low, plush pear-shaped cheeks (z 0.31..0.41, peak z=0.352, half_x ~0.180)
#   - Narrower eye-socket / temple contour at z ~0.448 (half_x ~0.130) so the eyes
#     sit on the 3/4 brow contour and the lower face flares ~38% wider below them
#   - Broad, boxy-rounded Holland Lop crown (z 0.50..0.640) flowing high & wide into ears
# ---------------------------------------------------------------------------
BODY_RINGS = [
    # (z,      half_x, half_y, y_off,  exponent)
    (0.040,    0.162,  0.168, -0.014,  2.26),
    (0.072,    0.196,  0.196, -0.014,  2.32),
    (0.115,    0.206,  0.204, -0.010,  2.34),
    (0.165,    0.206,  0.202, -0.004,  2.32),
    (0.215,    0.196,  0.192,  0.004,  2.28),
    (0.258,    0.180,  0.178,  0.010,  2.22),
    (0.292,    0.166,  0.166,  0.016,  2.16),  # soft collar under overhanging cheeks
    (0.320,    0.176,  0.174,  0.024,  2.24),  # low cheek overhang begins
    (0.352,    0.182,  0.178,  0.029,  2.28),  # peak low-cheek plush mass
    (0.388,    0.168,  0.170,  0.028,  2.22),  # mid-upper cheek tapering inward
    (0.422,    0.144,  0.158,  0.026,  2.14),  # sub-orbital taper
    (0.452,    0.130,  0.150,  0.024,  2.08),  # narrower eye-socket contour
    (0.484,    0.132,  0.148,  0.022,  2.10),  # brow ridge
    (0.518,    0.136,  0.145,  0.020,  2.12),  # upper temple
    (0.552,    0.134,  0.138,  0.018,  2.10),  # smooth rounded lop crown
    (0.584,    0.124,  0.124,  0.016,  2.06),
    (0.610,    0.098,  0.100,  0.015,  2.04),
    (0.628,    0.064,  0.066,  0.014,  2.02),
    (0.637,    0.030,  0.032,  0.014,  2.00),
    (0.640,    0.008,  0.009,  0.014,  2.00),
]

# Wide lop ear drapes emerging smoothly from inside the upper crown dome (zero step!),
# hugging the temple and shoulder contour closely while staying free-hanging in 3D,
# and tapering over 4 smooth stations into a plush rounded paddle tip.
EAR_PATH = [
    # (x,     y,      z,     half_w, half_t, twist_deg)
    # Upright, long bunny ears rising from the crown (white-upright variant).
    # Rooted inside the crown dome so there is no gap, then tapering to rounded tips.
    (0.060, -0.010, 0.560, 0.050, 0.024,  0.0),
    (0.066, -0.014, 0.620, 0.052, 0.024,  2.0),
    (0.072, -0.018, 0.690, 0.050, 0.023,  4.0),
    (0.078, -0.020, 0.760, 0.047, 0.022,  6.0),
    (0.084, -0.021, 0.820, 0.042, 0.020,  8.0),
    (0.088, -0.021, 0.870, 0.034, 0.016, 10.0),
    (0.090, -0.020, 0.900, 0.020, 0.010, 10.0),
    (0.091, -0.020, 0.915, 0.010, 0.006, 10.0),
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
    pts = []
    for i in range(count):
        a = 2.0 * math.pi * i / count
        c, s = math.cos(a), math.sin(a)
        x = rx * math.copysign(abs(c) ** (2.0 / exponent), c)
        y = ry * math.copysign(abs(s) ** (2.0 / exponent), s)
        pts.append((x, y))
    return pts


def build_loft(name, rings, segments=64):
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
    bottom = len(verts)
    z0, _, _, yoff0, _ = rings[0]
    verts.append((0.0, yoff0, z0 - 0.004))
    top = len(verts)
    zt, _, _, yofft, _ = rings[-1]
    verts.append((0.0, yofft, zt + 0.002))
    for i in range(segments):
        j = (i + 1) % segments
        faces.append((ring_index[0] + j, ring_index[0] + i, bottom))
        faces.append((ring_index[-1] + i, ring_index[-1] + j, top))
    return new_mesh_obj(name, verts, faces)


def build_ear(name, path, side_sign, segments=28):
    pts = [Vector((p[0], p[1], p[2])) for p in path]
    verts = []
    faces = []
    rings = []
    fwd = Vector((0, 1, 0))
    for i, p in enumerate(pts):
        if i == 0:
            tangent = (pts[1] - pts[0]).normalized()
        elif i == len(pts) - 1:
            tangent = (pts[-1] - pts[-2]).normalized()
        else:
            tangent = (pts[i + 1] - pts[i - 1]).normalized()
        out_guess = Vector((side_sign, 0.14, 0.25)).normalized()
        width_axis = tangent.cross(out_guess)
        if width_axis.length < 1e-5:
            width_axis = fwd.copy()
        width_axis.normalize()
        if width_axis.y < 0:
            width_axis = -width_axis
        out_axis = width_axis.cross(tangent).normalized()
        if out_axis.x * side_sign < 0:
            out_axis = -out_axis

        twist = math.radians(path[i][5]) * (-side_sign)
        rot = Matrix.Rotation(twist, 3, tangent)
        w_ax = (rot @ width_axis).normalized()
        o_ax = (rot @ out_axis).normalized()

        half_w = path[i][3]
        half_t = path[i][4]
        start = len(verts)
        for k in range(segments):
            a = 2.0 * math.pi * k / segments
            c, s = math.cos(a), math.sin(a)
            sw = math.copysign(abs(c) ** 0.80, c)
            st = math.copysign(abs(s) ** 1.12, s)
            inner = st < 0
            thick = half_t * (0.46 if inner else 1.0)
            dish = -0.30 * half_t * (1.0 - sw * sw) if inner else 0.0
            offset = w_ax * (sw * half_w) + o_ax * (st * thick + dish)
            verts.append(tuple(p + offset))
        rings.append(start)

    for r in range(len(rings) - 1):
        a, b = rings[r], rings[r + 1]
        for i in range(segments):
            j = (i + 1) % segments
            faces.append((a + i, a + j, b + j, b + i))
    c0 = len(verts)
    verts.append(tuple(pts[0]))
    c1 = len(verts)
    verts.append(tuple(pts[-1] + (pts[-1] - pts[-2]).normalized() * 0.008))
    for i in range(segments):
        j = (i + 1) % segments
        faces.append((rings[0] + j, rings[0] + i, c0))
        faces.append((rings[-1] + i, rings[-1] + j, c1))

    ob = new_mesh_obj(name, verts, faces)
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(ob.data)
    bm.free()
    ob.data.update()
    return ob


def build_front_leg_and_paw(name, side_sign):
    """Chubby, tucked front paws together in front under the plush chest,
    flat-planted at z=0 with 4 soft sculpted toes (3 clear toe clefts)."""
    cx = side_sign * 0.074
    stations = [
        # (z,     y_c,   rx,    ry_back, ry_front, toe_amp)
        (0.002,  0.152, 0.060, 0.054,   0.068,    0.65),
        (0.012,  0.152, 0.065, 0.058,   0.074,    1.00),
        (0.028,  0.150, 0.064, 0.058,   0.071,    0.92),
        (0.046,  0.144, 0.060, 0.056,   0.062,    0.48),
        (0.068,  0.134, 0.058, 0.056,   0.054,    0.10),
        (0.100,  0.122, 0.060, 0.058,   0.050,    0.00),
        (0.140,  0.108, 0.066, 0.062,   0.048,    0.00),
        (0.180,  0.096, 0.062, 0.060,   0.044,    0.00),
    ]
    segs = 48
    verts = []
    faces = []
    rings = []
    for (z, yc, rx, ryb, ryf, toe_amp) in stations:
        start = len(verts)
        for k in range(segs):
            a = 2.0 * math.pi * k / segs
            c, s = math.cos(a), math.sin(a)
            ux = math.copysign(abs(c) ** 0.84, c)
            uy = math.copysign(abs(s) ** 0.90, s)
            ry = ryf if s >= 0 else ryb
            dx = ux * rx
            dy = uy * ry
            dz = 0.0
            if toe_amp > 0.0 and s > 0.10:
                front_w = ((s - 0.10) / 0.90) ** 1.25
                wave = -math.cos(2.0 * math.pi * ux / 0.48)
                envelope = max(0.0, 1.0 - (abs(ux) / 0.94) ** 4)
                lobe = wave * envelope * front_w * toe_amp
                dy += 0.0068 * lobe
                dz += 0.0030 * lobe * (1.0 if z > 0.015 else 0.2)
            verts.append((cx + dx, yc + dy, max(0.001, z + dz)))
        rings.append(start)

    for r in range(len(rings) - 1):
        a, b = rings[r], rings[r + 1]
        for i in range(segs):
            j = (i + 1) % segs
            faces.append((a + i, a + j, b + j, b + i))
    b_cap = len(verts)
    verts.append((cx, stations[0][1], 0.001))
    t_cap = len(verts)
    verts.append((cx, stations[-1][1], stations[-1][0] + 0.008))
    for i in range(segs):
        j = (i + 1) % segs
        faces.append((rings[0] + j, rings[0] + i, b_cap))
        faces.append((rings[-1] + i, rings[-1] + j, t_cap))

    ob = new_mesh_obj(name, verts, faces)
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(ob.data)
    bm.free()
    ob.data.update()
    return ob


def build_hind_foot(name, side_sign):
    """Low, tucked hind foot seamlessly emerging from under the haunch fur."""
    cx = side_sign * 0.172
    yc_base = 0.018
    yaw = math.radians(-18.0 * side_sign)
    cy_yaw, sy_yaw = math.cos(yaw), math.sin(yaw)
    stations = [
        # (z,     rx,    ry_back, ry_front, toe_amp)
        (0.002,  0.044, 0.080,   0.068,    0.55),
        (0.012,  0.048, 0.085,   0.074,    0.90),
        (0.025,  0.047, 0.088,   0.068,    0.55),
        (0.040,  0.046, 0.092,   0.054,    0.10),
        (0.058,  0.048, 0.095,   0.040,    0.00),
    ]
    segs = 32
    verts = []
    faces = []
    rings = []
    for (z, rx, ryb, ryf, toe_amp) in stations:
        start = len(verts)
        for k in range(segs):
            a = 2.0 * math.pi * k / segs
            c, s = math.cos(a), math.sin(a)
            ux = math.copysign(abs(c) ** 0.86, c)
            uy = math.copysign(abs(s) ** 0.92, s)
            ry = ryf if s >= 0 else ryb
            lx = ux * rx
            ly = uy * ry
            dz = 0.0
            if toe_amp > 0.0 and s > 0.15:
                front_w = ((s - 0.15) / 0.85) ** 1.2
                wave = math.cos(2.0 * math.pi * ux / 0.58)
                envelope = max(0.0, 1.0 - (abs(ux) / 0.92) ** 4)
                lobe = wave * envelope * front_w * toe_amp
                ly += 0.0048 * lobe
                dz += 0.0022 * lobe * (1.0 if z > 0.012 else 0.2)
            # Tuck back end inward toward hip center so it merges smoothly into the haunch
            tuck_x = -side_sign * 0.025 * max(0.0, -s)
            wx = cx + tuck_x + lx * cy_yaw - ly * sy_yaw
            wy = yc_base + lx * sy_yaw + ly * cy_yaw
            verts.append((wx, wy, max(0.001, z + dz)))
        rings.append(start)

    for r in range(len(rings) - 1):
        a, b = rings[r], rings[r + 1]
        for i in range(segs):
            j = (i + 1) % segs
            faces.append((a + i, a + j, b + j, b + i))
    b_cap = len(verts)
    verts.append((cx, yc_base, 0.001))
    t_cap = len(verts)
    verts.append((cx - side_sign * 0.035, yc_base - 0.025, stations[-1][0] + 0.010))
    for i in range(segs):
        j = (i + 1) % segs
        faces.append((rings[0] + j, rings[0] + i, b_cap))
        faces.append((rings[-1] + i, rings[-1] + j, t_cap))

    ob = new_mesh_obj(name, verts, faces)
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(ob.data)
    bm.free()
    ob.data.update()
    return ob


def build_ellipsoid(name, centre, radii, segments=28, rings=18):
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
            verts.append((cx + x * rx, cy + y * ry, cz + z * rz))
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
    if arm.animation_data:
        arm.animation_data.action = None
    for pb in arm.pose.bones:
        pb.matrix_basis = Matrix.Identity(4)
    bpy.context.view_layer.update()
    return objs, arm


def delete_body_remnants(objs):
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
    """Reference-B Holland Lop face sculpt:
      - Big, low, plush cheek cushions & whisker-pad puffs centered at z ~ 0.352
        overhanging the chest collar (z ~ 0.292) with a soft W-shaped jawline
      - Blunt, rounded forehead-to-nose profile
      - Forked Y nose & philtrum cleft
      - Eye sockets at (+-0.106, z=0.452) beneath an oblique furry brow fold
    """
    def bell(dx, dz, rx, rz, power=2.0):
        u = (dx / rx) ** 2 + (dz / rz) ** 2
        return math.exp(-(u ** (power * 0.5)))

    for v in body.data.vertices:
        x, y, z = v.co
        front = min(1.0, max(0.0, (y - 0.03) / 0.11))
        if front <= 0.0:
            continue
        bump = 0.0
        lateral = 0.0

        # 1. Plush upright chest bib fullness (z ~ 0.16..0.27)
        bump += 0.015 * bell(x, z - 0.205, 0.125, 0.075, 2.2)

        # 2. Soft W-shaped jawline / under-cheek collar tuck (z ~ 0.294)
        jaw_z = 0.294 - 0.006 * math.cos(min(1.0, abs(x) / 0.088) * math.pi)
        bump -= 0.0090 * bell(x, z - jaw_z, 0.150, 0.022, 2.0)

        # 3. Low, wide, pillowy cheek cushions (peak z ~ 0.352, x ~ +-0.102)
        for sx in (-1.0, 1.0):
            c = bell(x - sx * 0.102, z - 0.352, 0.080, 0.062, 2.2)
            bump += 0.015 * c
            lateral += 0.009 * c

        # 4. Two plush whisker-pad puffs (x ~ +-0.037, z ~ 0.350)
        for sx in (-1.0, 1.0):
            bump += 0.016 * bell(x - sx * 0.037, z - 0.350, 0.045, 0.040, 2.2)

        # 5. Blunt rounded Holland-Lop forehead & nose bridge (z ~ 0.445)
        bump += 0.018 * bell(x, z - 0.445, 0.085, 0.088, 2.0)

        # 6. Forked Y philtrum + diagonal V-nostril valleys
        bump -= 0.0052 * bell(x, z - 0.340, 0.009, 0.024, 2.0)
        ax = abs(x)
        arm_z = 0.358 + 0.50 * min(ax, 0.038)
        bump -= 0.0040 * bell(ax - 0.017, z - arm_z, 0.021, 0.0085, 2.0)

        # 7. Eye-socket seat on the 3/4 temple (+-0.106, z = 0.452) + oblique brow fold above
        for sx in (-1.0, 1.0):
            bump -= 0.0075 * bell(x - sx * 0.106, z - 0.452, 0.028, 0.025, 2.0)
            brow_z = 0.486 - 0.30 * ((sx * x - 0.075) / 0.045) * 0.018
            bump += 0.0075 * bell(x - sx * 0.102, z - brow_z, 0.046, 0.018, 2.0)

        v.co.y = y + bump * front
        v.co.x = x + math.copysign(1.0, x) * lateral * front


def build_sculpt():
    body = build_loft("Body", BODY_RINGS, segments=72)
    bpy.context.view_layer.objects.active = body
    body.select_set(True)
    sub = body.modifiers.new("FaceSub", "SUBSURF")
    sub.levels = 1
    bpy.ops.object.modifier_apply(modifier=sub.name)
    shape_face(body)
    parts = [body]

    for side, sx in (("L", -1.0), ("R", 1.0)):
        parts.append(build_front_leg_and_paw(f"Paw_{side}", sx))

    for side, sx in (("L", -1.0), ("R", 1.0)):
        parts.append(build_hind_foot(f"Foot_{side}", sx))

    parts.append(build_ellipsoid("Tail", (0.0, -0.210, 0.160), (0.048, 0.050, 0.045)))

    bpy.ops.object.select_all(action="DESELECT")
    for ob in parts:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    body = bpy.context.view_layer.objects.active
    body.name = "BunnyBody"

    # Build clean quad-lofted ear drapes separately so they sit gap-free against
    # the head/cheeks without VoxelRemesh ever welding ear paddles to the torso!
    ears = []
    for side, sx in (("L", -1.0), ("R", 1.0)):
        path = [(sx * x, y, z, w, t, tw) for (x, y, z, w, t, tw) in EAR_PATH]
        ear = build_ear(f"EarMesh_{side}", path, sx, segments=26)
        bpy.ops.object.select_all(action="DESELECT")
        bpy.context.view_layer.objects.active = ear
        ear.select_set(True)
        tri = ear.modifiers.new("TriEar", "TRIANGULATE")
        tri.min_vertices = 4
        bpy.ops.object.modifier_apply(modifier=tri.name)
        sm_e = ear.modifiers.new("SmoothEar", "SMOOTH")
        sm_e.factor = 0.22
        sm_e.iterations = 2
        bpy.ops.object.modifier_apply(modifier=sm_e.name)
        bpy.ops.object.shade_smooth()
        ears.append(ear)
        log(f"ear mesh {ear.name}: {len(ear.data.polygons)} tris")

    return body, ears


def force_exact_tri_count(body, target_tris):
    bm = bmesh.new()
    bm.from_mesh(body.data)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bm.faces.ensure_lookup_table()
    bm.edges.ensure_lookup_table()

    guard = 0
    while len(bm.faces) < target_tris and guard < 200:
        guard += 1
        if target_tris - len(bm.faces) == 1:
            break
        longest = max(bm.edges, key=lambda e: e.calc_length())
        bmesh.ops.subdivide_edges(bm, edges=[longest], cuts=1)
        bmesh.ops.triangulate(bm, faces=bm.faces[:])

    guard = 0
    while len(bm.faces) > target_tris and guard < 200:
        guard += 1
        candidates = sorted(bm.edges, key=lambda e: e.calc_length())
        collapsed = False
        for edge in candidates:
            if len(edge.link_faces) == 2:
                bmesh.ops.collapse(bm, edges=[edge])
                bmesh.ops.triangulate(bm, faces=bm.faces[:])
                collapsed = True
                break
        if not collapsed:
            break

    bm.normal_update()
    bm.to_mesh(body.data)
    bm.free()
    body.data.update()


def remesh_and_retopo(body, voxel=0.0042, smooth_iters=2, target_tris=TARGET_TRIS):
    bpy.context.view_layer.objects.active = body
    body.select_set(True)

    mod = body.modifiers.new("VoxelRemesh", "REMESH")
    mod.mode = "VOXEL"
    mod.voxel_size = voxel
    mod.use_smooth_shade = True
    mod.use_remove_disconnected = True
    bpy.ops.object.modifier_apply(modifier=mod.name)
    log(f"voxel remesh -> {len(body.data.polygons)} faces")

    sm = body.modifiers.new("Smooth", "SMOOTH")
    sm.factor = 0.36
    sm.iterations = smooth_iters
    bpy.ops.object.modifier_apply(modifier=sm.name)

    tri = body.modifiers.new("Tri", "TRIANGULATE")
    tri.min_vertices = 4
    bpy.ops.object.modifier_apply(modifier=tri.name)
    tris_before = len(body.data.polygons)

    dec = body.modifiers.new("Decimate", "DECIMATE")
    dec.decimate_type = "COLLAPSE"
    dec.ratio = min(1.0, target_tris / max(1, tris_before))
    bpy.ops.object.modifier_apply(modifier=dec.name)
    tris_mid = len(body.data.polygons)

    force_exact_tri_count(body, target_tris)
    tris = len(body.data.polygons)
    log(f"decimated {tris_before} -> {tris_mid} -> exact {tris} tris (target {target_tris})")

    sm2 = body.modifiers.new("Smooth2", "SMOOTH")
    sm2.factor = 0.24
    sm2.iterations = 2
    bpy.ops.object.modifier_apply(modifier=sm2.name)

    bpy.ops.object.shade_smooth()
    return body


def ground_and_normalise(body, ref_hi=None):
    mesh = body.data
    zs = [v.co.z for v in mesh.vertices]
    lo = min(zs)
    hi = ref_hi if ref_hi is not None else max(zs)
    scale = HEIGHT / (hi - lo)
    for v in mesh.vertices:
        z_new = (v.co.z - lo) * scale
        if z_new < 0.005:
            z_new *= 0.25
        v.co.z = z_new
        v.co.x *= scale
        v.co.y *= scale
    mesh.update()
    zs = [v.co.z for v in mesh.vertices]
    log(f"normalised: z {min(zs):.4f}..{max(zs):.4f}  height {max(zs)-min(zs):.4f}")
    return body


def retarget_ear_bones(arm, path, scale):
    """Move the Ear_* bone chains onto the upright ear centreline so the rig matches the mesh.
    Chain: base P0->P3, mid P3->P5, tip P5->P7 (indices into EAR_PATH). Left ear is -X."""
    bpy.ops.object.select_all(action="DESELECT")
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    eb = arm.data.edit_bones
    for side, sign in (("L", -1.0), ("R", 1.0)):
        pts = [Vector((sign * x * scale, y * scale, z * scale)) for (x, y, z, *_r) in path]
        chain = (("Ear_", 0, 3), ("Ear_Mid_", 3, 5), ("Ear_Tip_", 5, 7))
        for prefix, i0, i1 in chain:
            bone = eb[f"{prefix}{side}"]
            bone.head = pts[i0]
            bone.tail = pts[i1]
    bpy.ops.object.mode_set(mode="OBJECT")
    log(f"retargeted ear bones to upright path (scale {scale:.4f})")


def measure_silhouette(body):
    verts = [body.matrix_world @ v.co for v in body.data.vertices]
    hi = max(v.z for v in verts)
    rows = []
    log("new silhouette (z_pct, total_w, core_body_half_x):")
    for pct in range(0, 101, 5):
        z = (pct / 100.0) * hi
        band = [v for v in verts if abs(v.z - z) < 0.012]
        core = [v for v in band if abs(v.x) < 0.188 and v.y > -0.05]
        if band:
            w_tot = max(v.x for v in band) - min(v.x for v in band)
            hx_core = max((abs(v.x) for v in core), default=0.0)
            rows.append((pct, round(w_tot, 4), round(hx_core, 4)))
            log(f"   {pct:3d}% (z={z:.3f})  total_w={w_tot:.4f}  core_half_x={hx_core:.4f}")
    return rows


def unwrap(body):
    bpy.context.view_layer.objects.active = body
    for ob in bpy.context.selected_objects:
        ob.select_set(False)
    body.select_set(True)

    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(72), island_margin=0.010, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode="OBJECT")

    bm = bmesh.new()
    bm.from_mesh(body.data)
    bm.faces.ensure_lookup_table()
    bm.edges.ensure_lookup_table()

    seed = min(bm.faces, key=lambda f: (f.calc_center_median() - Vector((0.0, 0.18, 0.41))).length)
    front_faces = {seed}
    queue = [seed]
    while queue:
        f = queue.pop()
        for e in f.edges:
            for nf in e.link_faces:
                if nf in front_faces:
                    continue
                c = nf.calc_center_median()
                n = nf.normal
                if c.y > 0.055 and 0.14 < c.z < 0.615 and abs(c.x) < 0.176 and n.y > -0.15:
                    front_faces.add(nf)
                    queue.append(nf)

    for f in bm.faces:
        f.select = (f in front_faces)
    for e in bm.edges:
        in_count = sum(1 for lf in e.link_faces if lf in front_faces)
        if in_count == 1:
            e.seam = True
    bm.to_mesh(body.data)
    bm.free()

    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.uv.unwrap(method="CONFORMAL", margin=0.010)
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.pack_islands(rotate=True, margin=0.010)
    bpy.ops.object.mode_set(mode="OBJECT")

    coverage = uv_coverage(body)
    log(f"Hybrid front-disk + smart UV: front_faces={len(front_faces)} coverage={coverage['coverage']:.3f} face_ear={coverage['face_ear_share']:.3f} overlaps={coverage['overlap_cells']}")

    if len(body.data.uv_layers) == 1:
        body.data.uv_layers.new(name="UVMap.001")
    shell = body.data.uv_layers["UVMap.001"]
    for loop in body.data.loops:
        shell.data[loop.index].uv = (0.0, 0.0)
    log(f"UV layers: {[l.name for l in body.data.uv_layers]}")
    return coverage


def uv_coverage(body):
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
        is_face = centre.z > 0.30 and centre.z < 0.56 and centre.y > 0.0
        ear_zone = abs(centre.x) > 0.175 and centre.z < 0.62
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


def center_and_measure_mesh(ob):
    xs = [v.co.x for v in ob.data.vertices]
    ys = [v.co.y for v in ob.data.vertices]
    zs = [v.co.z for v in ob.data.vertices]
    cx = 0.5 * (max(xs) + min(xs))
    cy = 0.5 * (max(ys) + min(ys))
    cz = 0.5 * (max(zs) + min(zs))
    for v in ob.data.vertices:
        v.co.x -= cx
        v.co.y -= cy
        v.co.z -= cz
    ob.data.update()
    return (
        max(0.5 * (max(xs) - min(xs)), 1e-6),
        max(0.5 * (max(ys) - min(ys)), 1e-6),
        max(0.5 * (max(zs) - min(zs)), 1e-6),
    )


def bone_parent_matrix(arm, bone_name):
    bone = arm.data.bones[bone_name]
    return arm.matrix_world @ bone.matrix_local @ Matrix.Translation((0.0, bone.length, 0.0))


def attach_to_head(ob, arm, desired_world):
    ob.parent = arm
    ob.parent_type = "BONE"
    ob.parent_bone = "Head"
    ob.matrix_parent_inverse = Matrix.Identity(4)
    ob.matrix_basis = bone_parent_matrix(arm, "Head").inverted() @ desired_world


def place_eyes(body, eye_obs, arm, eye_x=0.106, eye_z=0.452, sink=0.0082,
               eye_radii=(0.0162, 0.0335, 0.0258)):
    """Mirror-symmetric eye placement right on the outer 3/4 brow contour (+-0.106, z=0.452)."""
    target_r = Vector((eye_x, 0.145, eye_z))
    ray_out = Vector((0.35, 1.0, 0.0)).normalized()
    origin_r = target_r + ray_out * 0.18
    hit, loc_r, normal_r, _ = body.ray_cast(origin_r, -ray_out)
    if not hit:
        hit, loc_r, normal_r, _ = body.ray_cast(Vector((eye_x, 0.6, eye_z)), Vector((0.0, -1.0, 0.0)))
    if not hit:
        raise RuntimeError("eye ray missed the body")

    placed = {}
    for ob in eye_obs:
        sx = -1.0 if ob.name.endswith("_L") else 1.0
        loc = Vector((sx * abs(loc_r.x), loc_r.y, loc_r.z))
        nrm = Vector((sx * abs(normal_r.x), normal_r.y, normal_r.z)).normalized()
        centre = loc - nrm * sink
        r0 = center_and_measure_mesh(ob)
        scale = Vector((eye_radii[0] / r0[0], eye_radii[1] / r0[1], eye_radii[2] / r0[2]))
        yaw = Matrix.Rotation(math.radians(-18.0 * sx), 4, "Z")
        tilt = Matrix.Rotation(math.radians(10.0 * sx), 4, "Y")
        attach_to_head(ob, arm, Matrix.Translation(centre) @ yaw @ tilt @ Matrix.Diagonal(scale).to_4x4())
        placed[ob.name] = centre
        log(f"eye {ob.name}: surface={tuple(round(v,4) for v in loc)} -> centre={tuple(round(v,4) for v in centre)} scale={tuple(round(v,3) for v in scale)}")
    return placed


def round_eyes(eye_obs, levels=2):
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
    mat = bpy.data.materials.new("Lid_Fur")
    mat.use_nodes = True
    mat.use_backface_culling = True
    nt = mat.node_tree
    bsdf = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if bsdf is None:
        bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
        out = next((n for n in nt.nodes if n.type == "OUTPUT_MATERIAL"), None) or nt.nodes.new("ShaderNodeOutputMaterial")
        nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    bsdf.inputs["Base Color"].default_value = (0.245, 0.096, 0.036, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.96
    bsdf.inputs["Metallic"].default_value = 0.0
    for key in ("Specular IOR Level", "Specular"):
        if key in bsdf.inputs:
            bsdf.inputs[key].default_value = 0.02
    return mat


def build_eye_lid(name, rx, ry, rz, side_sign, material, segments=44, radial=8, r_out=1.22):
    """Upper-brow fur hood sitting cleanly proud (+0.055 * ry) of the subdivided
    eyeball so there is zero z-fighting at any angle."""
    verts = []
    faces = []
    for i in range(segments):
        a = 2.0 * math.pi * i / segments
        medial_up = max(0.0, 0.88 * math.sin(a) - 0.35 * side_sign * math.cos(a))
        r_in = max(0.58, 0.94 - 0.34 * (medial_up ** 1.6))
        for j in range(radial + 1):
            t = j / radial
            r = r_in + (r_out - r_in) * t
            if r <= 1.0:
                depth = math.sqrt(max(0.0, 1.0 - r * r)) + 0.095
            else:
                depth = 0.095 - 2.55 * (r - 1.0)
            verts.append((r * math.cos(a) * rx, depth * ry, r * math.sin(a) * rz))
    strand = radial + 1
    for i in range(segments):
        i2 = (i + 1) % segments
        for j in range(radial):
            a0 = i * strand + j
            a1 = a0 + 1
            b0 = i2 * strand + j
            b1 = b0 + 1
            faces.append((a0, b0, b1, a1))
    ob = new_mesh_obj(name, verts, faces)
    ob.data.materials.append(material)
    log(f"eye lid {name}: {len(ob.data.polygons)} quads")
    return ob


def build_eye_lids(eyes, arm):
    material = lid_material()
    out = []
    for eye in eyes:
        side = eye.name.rsplit("_", 1)[-1]
        sx = -1.0 if side == "L" else 1.0
        rx = max(abs(v.co.x) for v in eye.data.vertices)
        ry = max(abs(v.co.y) for v in eye.data.vertices)
        rz = max(abs(v.co.z) for v in eye.data.vertices)
        lid = build_eye_lid(f"Eye_Lid_{side}", rx, ry, rz, sx, material)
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
    ap.parse_args(sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else [])

    clear_scene()
    objs, arm = import_v2()
    kept = delete_body_remnants(objs)
    log(f"kept: {[o.name for o in kept]}")
    for act in bpy.data.actions:
        log(f"action {act.name}")

    body, ear_meshes = build_sculpt()
    ear_tris = sum(len(e.data.polygons) for e in ear_meshes)
    body = remesh_and_retopo(body, target_tris=TARGET_TRIS - ear_tris)
    body_zs = [v.co.z for v in body.data.vertices]
    ref_lo, ref_hi = min(body_zs), max(body_zs)
    bpy.ops.object.select_all(action="DESELECT")
    body.select_set(True)
    for e in ear_meshes:
        e.select_set(True)
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.join()
    body = bpy.context.view_layer.objects.active
    body.name = "BunnyBody"
    bpy.ops.object.shade_smooth()
    log(f"joined BunnyBody + ears -> exact {len(body.data.polygons)} tris")
    body = ground_and_normalise(body, ref_hi=ref_hi)
    retarget_ear_bones(arm, EAR_PATH, HEIGHT / (ref_hi - ref_lo))
    measure_silhouette(body)

    eyes = [objs[n] for n in ("Eye_L", "Eye_R") if n in objs]
    round_eyes(eyes)
    place_eyes(body, eyes, arm)
    build_eye_lids(eyes, arm)
    unwrap(body)

    blend = os.path.join(WORK, "stage1_body.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend)
    log(f"saved {blend}")


if __name__ == "__main__":
    main()
