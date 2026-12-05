"""Assemble the hero bunny: Cycles AO bake, regional fur shells, clean skinning, GLB export.

Run:
  blender --background --factory-startup tools/blender/work/stage1_body.blend \
      --python tools/blender/assemble.py
"""
import json
import math
import os
import struct

import bpy
import numpy as np
from mathutils import Vector

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
TEX = os.path.join(REPO, "tools", "blender", "work", "tex")
OUT_GLB = os.path.join(REPO, "public", "bunny_lop.glb")
REPORT = os.path.join(REPO, "tools", "blender", "work", "assemble-report.json")

AO_RES = 512
AO_STRENGTH = 0.38

CONTRACT_BONES = [
    "Root", "Spine", "Chest", "Neck", "Head", "Jaw",
    "Ear_L", "Ear_Mid_L", "Ear_Tip_L", "Ear_R", "Ear_Mid_R", "Ear_Tip_R",
    "Leg_FL", "Leg_FL_Upper", "Leg_FR", "Leg_FR_Upper",
    "Leg_BL", "Leg_BL_Upper", "Leg_BR", "Leg_BR_Upper", "Tail",
]
CONTRACT_CLIPS = [
    "Idle", "IdleBlink_Eye_L", "IdleBlink_Eye_R", "EyesClosed", "Sneeze",
    "HeadTilt", "Hop", "Groom", "Munch", "Melt",
]


def log(msg):
    print(f"[assemble] {msg}")


def dilate_2d(arr, cover, steps=8):
    out = arr.copy()
    mask = cover.copy()
    for _ in range(steps):
        empty = ~mask
        if not empty.any():
            break
        acc = np.zeros_like(out)
        cnt = np.zeros_like(out)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                if dx == 0 and dy == 0:
                    continue
                m_s = np.roll(np.roll(mask, dy, axis=0), dx, axis=1)
                v_s = np.roll(np.roll(out, dy, axis=0), dx, axis=1)
                acc += v_s * m_s
                cnt += m_s
        fill = empty & (cnt > 0)
        if not fill.any():
            break
        out[fill] = acc[fill] / cnt[fill]
        mask |= fill
    return out


def bilinear_upsample_2x(arr):
    """Smooth 2x upsample (replaces blocky nearest-neighbour AO upsampling)."""
    h, w = arr.shape
    up = np.repeat(np.repeat(arr, 2, axis=0), 2, axis=1)
    # 3x3 box smooth on the 2x grid == tent/bilinear filter
    p = np.pad(up, ((1, 1), (1, 1)), mode="edge")
    acc = np.zeros_like(up)
    for dy in range(3):
        for dx in range(3):
            acc += p[dy : dy + h * 2, dx : dx + w * 2]
    return acc / 9.0


def bake_ao(body, res=AO_RES):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 64
    scene.cycles.use_denoising = False
    try:
        scene.world.light_settings.distance = 0.065
    except Exception:
        pass

    img = bpy.data.images.new("AO_Bake", width=res, height=res, alpha=False)
    img.colorspace_settings.name = "Non-Color"
    mat = bpy.data.materials.new("AO_Temp")
    mat.use_nodes = True
    nt = mat.node_tree
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    nt.nodes.active = tex
    tex.select = True
    body.data.materials.clear()
    body.data.materials.append(mat)

    bpy.ops.object.select_all(action="DESELECT")
    body.select_set(True)
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.bake(type="AO", margin=8)
    px = np.array(img.pixels[:], dtype=np.float64).reshape(res, res, 4)
    ao = px[..., 0]
    log(f"AO baked: min {ao.min():.3f} mean {ao.mean():.3f} max {ao.max():.3f}")
    img.filepath_raw = os.path.join(TEX, "bunny_ao.png")
    img.file_format = "PNG"
    img.save()
    return ao


def srgb_to_linear(c):
    c = np.asarray(c, dtype=np.float64)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def linear_to_srgb(c):
    c = np.clip(np.asarray(c, dtype=np.float64), 0.0, 1.0)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(c, 1.0 / 2.4) - 0.055)


def load_rgb(path):
    img = bpy.data.images.load(path, check_existing=False)
    img.colorspace_settings.name = "Non-Color"
    w, h = img.size
    px = np.array(img.pixels[:], dtype=np.float64).reshape(h, w, 4)
    return px[..., :3], w, h


def load_rgba(path):
    img = bpy.data.images.load(path, check_existing=False)
    img.colorspace_settings.name = "Non-Color"
    w, h = img.size
    px = np.array(img.pixels[:], dtype=np.float64).reshape(h, w, 4)
    return px, w, h


def save_rgb(name, arr):
    h, w = arr.shape[:2]
    img = bpy.data.images.new(name, width=w, height=h, alpha=False)
    img.colorspace_settings.name = "Non-Color"
    rgba = np.ones((h, w, 4), dtype=np.float32)
    rgba[..., :3] = np.clip(arr, 0.0, 1.0)
    img.pixels.foreach_set(rgba.ravel())
    path = os.path.join(TEX, name)
    img.filepath_raw = path
    img.file_format = "PNG"
    img.save()
    log(f"wrote {path}")
    return path


def save_rgba(name, rgb, alpha):
    h, w = rgb.shape[:2]
    img = bpy.data.images.new(name, width=w, height=h, alpha=True)
    img.colorspace_settings.name = "Non-Color"
    rgba = np.ones((h, w, 4), dtype=np.float32)
    rgba[..., :3] = np.clip(rgb, 0.0, 1.0)
    rgba[..., 3] = np.clip(alpha, 0.0, 1.0)
    img.pixels.foreach_set(rgba.ravel())
    path = os.path.join(TEX, name)
    img.filepath_raw = path
    img.file_format = "PNG"
    img.save()
    log(f"wrote {path}")
    return path


def box_downsample(arr, factor):
    if factor <= 1:
        return arr
    h, w = (arr.shape[0] // factor) * factor, (arr.shape[1] // factor) * factor
    a = arr[:h, :w]
    if a.ndim == 2:
        return a.reshape(h // factor, factor, w // factor, factor).mean(axis=(1, 3))
    return a.reshape(h // factor, factor, w // factor, factor, a.shape[2]).mean(axis=(1, 3))


def build_material():
    mat = bpy.data.materials.get("Fur_Coat") or bpy.data.materials.new("Fur_Coat")
    mat.use_nodes = True
    mat.use_backface_culling = True
    nt = mat.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (600, 0)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (280, 0)
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    def load_tex(path, colorspace, loc):
        img = bpy.data.images.load(path, check_existing=False)
        img.colorspace_settings.name = colorspace
        node = nt.nodes.new("ShaderNodeTexImage")
        node.image = img
        node.location = loc
        node.interpolation = "Linear"
        return node

    alb = load_tex(os.path.join(TEX, "bunny_albedo_ao.png"), "sRGB", (-620, 260))
    nrm = load_tex(os.path.join(TEX, "bunny_normal.png"), "Non-Color", (-620, -20))
    rgh = load_tex(os.path.join(TEX, "bunny_rough.png"), "Non-Color", (-620, -320))

    nt.links.new(alb.outputs["Color"], bsdf.inputs["Base Color"])

    nmap = nt.nodes.new("ShaderNodeNormalMap")
    nmap.location = (-320, -20)
    # Stronger combed fur relief so directional locks read clearly at phone gameplay zoom
    nmap.inputs["Strength"].default_value = 0.62
    nt.links.new(nrm.outputs["Color"], nmap.inputs["Color"])
    nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])

    sep = nt.nodes.new("ShaderNodeSeparateColor")
    sep.location = (-320, -320)
    nt.links.new(rgh.outputs["Color"], sep.inputs["Color"])
    nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])

    bsdf.inputs["Metallic"].default_value = 0.0
    if "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = 0.14
        bsdf.inputs["Sheen Roughness"].default_value = 0.80
        bsdf.inputs["Sheen Tint"].default_value = (1.0, 0.84, 0.66, 1.0)
    return mat


def build_shell_material():
    mat = bpy.data.materials.get("Fur_Shell") or bpy.data.materials.new("Fur_Shell")
    mat.use_nodes = True
    mat.use_backface_culling = True
    if hasattr(mat, "surface_render_method"):
        mat.surface_render_method = "BLENDED"
    if hasattr(mat, "blend_method"):
        mat.blend_method = "BLEND"
    nt = mat.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (600, 0)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (280, 0)
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    img = bpy.data.images.load(os.path.join(TEX, "bunny_shell.png"), check_existing=False)
    img.colorspace_settings.name = "sRGB"
    mask = nt.nodes.new("ShaderNodeTexImage")
    mask.image = img
    mask.location = (-620, 260)
    mask.interpolation = "Linear"

    nt.links.new(mask.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(mask.outputs["Alpha"], bsdf.inputs["Alpha"])
    bsdf.inputs["Roughness"].default_value = 0.92
    bsdf.inputs["Metallic"].default_value = 0.0
    return mat


def make_shells(body, mat, count=12, length=0.0114, droop=0.14):
    """Twelve skinned copies of the body displaced along normals with regional
    fur length: lush ~11.5-13 mm fringe on the crown, ears, cheeks and chest,
    trimmed shorter around the eye sockets, Y-nose cleft, and flat paw soles so
    features stay crisp and paws stay grounded."""
    layers = []
    for i in range(count):
        dup = body.copy()
        dup.data = body.data.copy()
        dup.name = f"FurShell_{i:02d}"
        bpy.context.collection.objects.link(dup)
        dup.data.materials.clear()
        dup.data.materials.append(mat)
        base_h = length * ((i + 1) / count) ** 1.30
        for v in dup.data.vertices:
            x, y, z = v.co.x, v.co.y, v.co.z
            ax = abs(x)
            # Trim fur length slightly right inside eye sockets and Y-cleft so shells never veil them
            eye_d = min(
                math.hypot(x + 0.100, z - 0.450),
                math.hypot(x - 0.100, z - 0.450),
            )
            eye_trim = 0.42 + 0.58 * min(1.0, max(0.0, (eye_d - 0.022) / 0.028))
            muzzle_d = math.hypot(x / 1.3, z - 0.352)
            muzzle_trim = 0.62 + 0.38 * min(1.0, max(0.0, (muzzle_d - 0.024) / 0.030))
            # Extra plushness on ear edges, crown, and low cheeks
            plush = 1.0 + 0.14 * min(1.0, max(0.0, (ax - 0.165) / 0.050))
            # Never push sole vertices downward below z=0
            sole_trim = min(1.0, max(0.15, z / 0.018))
            h = base_h * eye_trim * muzzle_trim * plush * sole_trim
            n = v.normal
            v.co.x += n.x * h
            v.co.y += n.y * h
            v.co.z = max(0.0, v.co.z + n.z * h - droop * h * sole_trim)
        uv1 = dup.data.uv_layers.get("UVMap.001")
        if uv1 is None:
            uv1 = dup.data.uv_layers.new(name="UVMap.001")
        value = i / (count - 1)
        for loop in dup.data.loops:
            uv1.data[loop.index].uv = (value, 0.0)
        layers.append(dup)

    bpy.ops.object.select_all(action="DESELECT")
    for dup in layers:
        dup.select_set(True)
    bpy.context.view_layer.objects.active = layers[0]
    bpy.ops.object.join()
    fur = bpy.context.view_layer.objects.active
    fur.name = "BunnyFur"
    fur.data.name = "BunnyFurMesh"
    log(f"shells: {count} layers, {len(fur.data.polygons)} tris, uv {[l.name for l in fur.data.uv_layers]}")
    return fur


def clean_skin_weights(body):
    """Ensure clean topological separation between the free-hanging ear paddles,
    the head/cheeks, and the hind feet so Idle, Groom, Hop, and Melt deform smoothly
    without stretching ear margins or hind-foot tips."""
    import bmesh as _bm

    groups = {g.name: g.index for g in body.vertex_groups}
    ear_names = {"Ear_L", "Ear_Mid_L", "Ear_Tip_L", "Ear_R", "Ear_Mid_R", "Ear_Tip_R"}
    ear_indices = {groups[n] for n in ear_names if n in groups}
    head_idx = groups.get("Head")
    chest_idx = groups.get("Chest")
    spine_idx = groups.get("Spine")
    if head_idx is None or chest_idx is None or spine_idx is None:
        return

    # Each ear is a separate topological shell inside BunnyBody, so full connected-component
    # flood-fill from the ear tip visits 100% of that ear and 0% of the cheek/torso!
    bm = _bm.new()
    bm.from_mesh(body.data)
    bm.verts.ensure_lookup_table()
    ear_verts = {"L": set(), "R": set()}
    for side, sx in (("L", -1.0), ("R", 1.0)):
        seeds = [v.index for v in bm.verts if v.co.x * sx > 0.22 and 0.11 < v.co.z < 0.24]
        visited = set(seeds)
        queue = list(seeds)
        while queue:
            vi = queue.pop()
            mv = bm.verts[vi]
            for e in mv.link_edges:
                nv = e.other_vert(mv)
                if nv.index not in visited:
                    visited.add(nv.index)
                    queue.append(nv.index)
        ear_verts[side] = visited
    bm.free()
    log(f"clean_skin_weights: ear_L={len(ear_verts['L'])} verts, ear_R={len(ear_verts['R'])} verts")

    all_ear_verts = ear_verts["L"] | ear_verts["R"]

    for v in body.data.vertices:
        vi = v.index
        x, y, z = v.co.x, v.co.y, v.co.z
        ax = abs(x)

        if vi in all_ear_verts:
            # 1. Free-hanging ear paddle: pure smooth chain Ear -> Ear_Mid -> Ear_Tip (zero Chest/Spine pull!)
            side = "L" if vi in ear_verts["L"] else "R"
            b_base = groups[f"Ear_{side}"]
            b_mid = groups[f"Ear_Mid_{side}"]
            b_tip = groups[f"Ear_Tip_{side}"]
            for g in list(v.groups):
                body.vertex_groups[g.group].remove([vi])
            if z >= 0.42:
                t = min(1.0, max(0.0, (0.54 - z) / 0.12))
                w_head = max(0.0, (z - 0.50) / 0.05) * 0.35
                rem = 1.0 - w_head
                if w_head > 1e-4:
                    body.vertex_groups[head_idx].add([vi], w_head, "REPLACE")
                body.vertex_groups[b_base].add([vi], rem * (1.0 - t * 0.65), "REPLACE")
                body.vertex_groups[b_mid].add([vi], rem * (t * 0.65), "REPLACE")
            elif z >= 0.26:
                t = min(1.0, max(0.0, (0.42 - z) / 0.16))
                body.vertex_groups[b_base].add([vi], (1.0 - t) * 0.30, "REPLACE")
                body.vertex_groups[b_mid].add([vi], (1.0 - t) * 0.70 + t * 0.45, "REPLACE")
                body.vertex_groups[b_tip].add([vi], t * 0.55, "REPLACE")
            else:
                t = min(1.0, max(0.0, (0.26 - z) / 0.12))
                body.vertex_groups[b_mid].add([vi], (1.0 - t) * 0.45, "REPLACE")
                body.vertex_groups[b_tip].add([vi], 0.55 + t * 0.45, "REPLACE")
            continue

        # 2. Non-ear body/head vertices: remove any stray Ear_Mid / Ear_Tip weights
        removed_w = 0.0
        for g in list(v.groups):
            if g.group in ear_indices:
                bname = body.vertex_groups[g.group].name
                if "Mid" in bname or "Tip" in bname or z < 0.49:
                    removed_w += g.weight
                    body.vertex_groups[g.group].remove([vi])
        if removed_w > 1e-5:
            target = head_idx if z > 0.295 else chest_idx
            cur = sum(g.weight for g in v.groups if g.group == target)
            body.vertex_groups[target].add([vi], min(1.0, cur + removed_w), "REPLACE")

        # 3. Hind feet (z < 0.068, ax > 0.130, y < 0.095): keep unified with Leg_BL/BR
        #    so Melt's leg/spine pose never stretches half the foot outward!
        if z < 0.068 and ax > 0.130 and y < 0.095:
            side = "L" if x < 0 else "R"
            leg_b = groups.get(f"Leg_B{side}")
            leg_bu = groups.get(f"Leg_B{side}_Upper")
            if leg_b is not None and leg_bu is not None:
                for g in list(v.groups):
                    body.vertex_groups[g.group].remove([vi])
                body.vertex_groups[spine_idx].add([vi], 0.55, "REPLACE")
                body.vertex_groups[leg_bu].add([vi], 0.25, "REPLACE")
                body.vertex_groups[leg_b].add([vi], 0.20, "REPLACE")
            continue

        # 4. Low front cheeks & whisker pads: move cohesively with Head
        if z > 0.300 and y > 0.090 and ax < 0.182:
            blend = min(1.0, (z - 0.300) / 0.055) * min(1.0, (y - 0.090) / 0.045)
            if blend > 0.05:
                cw = sum(g.weight for g in v.groups if g.group == chest_idx)
                hw = sum(g.weight for g in v.groups if g.group == head_idx)
                if cw > 1e-4:
                    transfer = cw * 0.78 * blend
                    body.vertex_groups[chest_idx].add([vi], cw - transfer, "REPLACE")
                    body.vertex_groups[head_idx].add([vi], min(1.0, hw + transfer), "REPLACE")


def skin(body, arm):
    bpy.ops.object.select_all(action="DESELECT")
    body.select_set(True)
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    try:
        bpy.ops.object.parent_set(type="ARMATURE_AUTO")
        method = "ARMATURE_AUTO"
    except RuntimeError as exc:
        log(f"automatic weights failed ({exc}); falling back to envelopes")
        bpy.ops.object.parent_set(type="ARMATURE_ENVELOPE")
        method = "ARMATURE_ENVELOPE"

    clean_skin_weights(body)

    groups = {g.name: g.index for g in body.vertex_groups}
    missing = [b for b in CONTRACT_BONES if b not in groups]
    totals = {}
    for v in body.data.vertices:
        for g in v.groups:
            name = body.vertex_groups[g.group].name
            totals[name] = totals.get(name, 0.0) + g.weight
    zero = [b for b in CONTRACT_BONES if totals.get(b, 0.0) < 1e-4]
    log(f"skin method {method}; groups {len(groups)}; missing {missing}; zero-weight {zero}")
    return {
        "method": method,
        "groups": len(groups),
        "missing": missing,
        "zero_weight": zero,
        "weight_totals": {k: round(v, 2) for k, v in sorted(totals.items())},
    }


def stash_actions(arm):
    ad = arm.animation_data or arm.animation_data_create()
    ad.action = None
    for track in list(ad.nla_tracks):
        ad.nla_tracks.remove(track)
    names = []
    for name in CONTRACT_CLIPS:
        act = bpy.data.actions.get(name)
        if act is None:
            log(f"missing action {name}")
            continue
        track = ad.nla_tracks.new()
        track.name = name
        start = int(act.frame_range[0])
        strip = track.strips.new(name, start, act)
        strip.name = name
        names.append(name)
    log(f"stashed {len(names)} actions on NLA tracks")
    return names


def export(path):
    kwargs = dict(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=False,
        export_animations=True,
        export_animation_mode="ACTIONS",
        export_bake_animation=False,
        export_skins=True,
        export_morph=False,
        export_materials="EXPORT",
        export_image_format="WEBP",
        export_image_quality=68,
        export_meshopt_compression_enable=True,
        export_meshopt_extension="EXT_meshopt_compression",
        export_cameras=False,
        export_lights=False,
    )
    try:
        bpy.ops.export_scene.gltf(**kwargs)
    except TypeError as exc:
        log(f"exporter rejected some kwargs ({exc}); retrying with the core set")
        core = {
            k: v
            for k, v in kwargs.items()
            if k in {
                "filepath",
                "export_format",
                "use_selection",
                "export_yup",
                "export_animations",
                "export_animation_mode",
                "export_skins",
                "export_image_format",
            }
        }
        bpy.ops.export_scene.gltf(**core)
    log(f"exported {path} ({os.path.getsize(path)} bytes)")


def tune_eye_materials():
    """Rich, glossy, wet deep-espresso rabbit eyes (Priority 2: dark, glossy, present!)."""
    wanted = {
        "Eye_Black": ((0.008, 0.005, 0.004, 1.0), 0.14),
        "Eye_Highlight": ((0.95, 0.92, 0.88, 1.0), 0.10),
    }
    for name, (colour, rough) in wanted.items():
        mat = bpy.data.materials.get(name)
        if mat is None or not mat.use_nodes:
            continue
        bsdf = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if bsdf is None:
            continue
        bsdf.inputs["Base Color"].default_value = colour
        bsdf.inputs["Roughness"].default_value = rough
        bsdf.inputs["Metallic"].default_value = 0.0
        for key in ("Specular IOR Level", "Specular"):
            if key in bsdf.inputs:
                bsdf.inputs[key].default_value = 0.55
        log(f"eye material {name}: roughness {rough}")


def strip_clip_suffix(path, suffix="_BunnyArmature"):
    """Blender 4.2's glTF exporter appends the armature name to NLA clip names.
    The game looks clips up by their contract names, so strip the suffix after export."""
    with open(path, "rb") as fh:
        data = fh.read()
    magic, version, _length = struct.unpack("<4sII", data[:12])
    json_len, json_type = struct.unpack("<II", data[12:20])
    doc = json.loads(data[20:20 + json_len].decode("utf-8"))
    renamed = 0
    for anim in doc.get("animations", []):
        if anim.get("name", "").endswith(suffix):
            anim["name"] = anim["name"][: -len(suffix)]
            renamed += 1
    body = json.dumps(doc, separators=(",", ":")).encode("utf-8")
    body += b" " * ((-len(body)) % 4)
    rest = data[20 + json_len:]
    out = struct.pack("<4sII", magic, version, 12 + 8 + len(body) + len(rest))
    out += struct.pack("<II", len(body), json_type) + body + rest
    with open(path, "wb") as fh:
        fh.write(out)
    log(f"renamed {renamed} clips in {os.path.basename(path)}")


def main():
    body = next(o for o in bpy.data.objects if o.type == "MESH" and o.name.startswith("BunnyBody"))
    arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    eyes = [o for o in bpy.data.objects if o.name in ("Eye_L", "Eye_R")]
    lids = [o for o in bpy.data.objects if o.name.startswith("Eye_Lid")]
    log(f"body {body.name} tris={len(body.data.polygons)} eyes={[e.name for e in eyes]} lids={[l.name for l in lids]}")

    # ---- Cycles AO folded cleanly into dilated albedo --------------------
    ao = bake_ao(body)
    cover_1024_path = os.path.join(TEX, "ao_input_cover.npy")
    if os.path.exists(cover_1024_path):
        cov_1024 = np.load(cover_1024_path)
        cov_512 = cov_1024.reshape(AO_RES, 2, AO_RES, 2).any(axis=(1, 3))
        ao = dilate_2d(ao, cov_512, steps=8)

    alb, w, h = load_rgb(os.path.join(TEX, "bunny_albedo.png"))
    alb_lin = srgb_to_linear(alb)
    ao = np.clip(ao, 0.46, 1.0)
    ao_up = bilinear_upsample_2x(ao)[..., None]
    # Warm-tinted AO (real fur self-shadows warm sienna rather than cold black!)
    ao_factor = (1.0 - AO_STRENGTH) + AO_STRENGTH * ao_up
    ao_warm = np.concatenate(
        [
            np.power(ao_factor, 0.88),
            np.power(ao_factor, 1.02),
            np.power(ao_factor, 1.18),
        ],
        axis=-1,
    )
    albedo_ao = np.clip(alb_lin * ao_warm, 0.0, 1.0)
    save_rgb("bunny_albedo_ao.png", linear_to_srgb(albedo_ao))

    # ---- Shell texture (regional warm tint, no dark soot multiplier!) ----
    mask_px, mw, mh = load_rgba(os.path.join(TEX, "bunny_fur_mask.png"))
    mask_lin = srgb_to_linear(mask_px[..., :3]) * ao_warm
    save_rgba(
        "bunny_shell.png",
        box_downsample(linear_to_srgb(np.clip(mask_lin, 0.0, 1.0)), 2),
        box_downsample(mask_px[..., 3], 2),
    )

    mat = build_material()
    body.data.materials.clear()
    body.data.materials.append(mat)

    skin_info = skin(body, arm)

    shell_mat = build_shell_material()
    fur = make_shells(body, shell_mat)

    stashed = stash_actions(arm)
    tune_eye_materials()

    bpy.ops.object.select_all(action="DESELECT")
    for ob in [body, fur, arm, *eyes, *lids]:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = arm
    export(OUT_GLB)
    strip_clip_suffix(OUT_GLB)

    total_tris = 0
    for ob in [body, fur, *eyes, *lids]:
        ob.data.calc_loop_triangles()
        total_tris += len(ob.data.loop_triangles)
    report = {
        "body_tris": len(body.data.polygons),
        "shell_layers": 12,
        "shell_tris": len(fur.data.loop_triangles),
        "eye_tris": sum(len(e.data.loop_triangles) for e in eyes),
        "lid_tris": sum(len(l.data.loop_triangles) for l in lids),
        "total_tris": total_tris,
        "skin": skin_info,
        "actions_stashed": stashed,
        "glb_bytes": os.path.getsize(OUT_GLB),
        "textures": {
            n: os.path.getsize(os.path.join(TEX, n))
            for n in sorted(os.listdir(TEX))
            if n.endswith(".png")
        },
    }
    with open(REPORT, "w") as fh:
        json.dump(report, fh, indent=2)
    log(f"report -> {REPORT}")

    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(REPO, "tools", "blender", "work", "stage1_assembled.blend"))


if __name__ == "__main__":
    main()
