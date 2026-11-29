"""Assemble the Stage 1 bunny: baked material, skinning to the v2 armature, export.

Steps:
  1. load the sculpted body (already UV'd)
  2. bake ambient occlusion with Cycles, fold it into the albedo
     (a matte coat: avoids a fourth sampler and the aoMap UV-channel trap)
  3. build the Fur_Coat PBR material from the baked maps
  4. skin to the EXISTING BunnyArmature (Automatic Weights + verification)
  5. stash every one of the 10 actions on the armature
  6. export public/bunny_lop.glb and write a build report

Run:
  blender --background --factory-startup tools/blender/work/stage1_body.blend \
      --python tools/blender/assemble.py
"""
import json
import math
import os

import bpy
import numpy as np
from mathutils import Vector

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
TEX = os.path.join(REPO, "tools", "blender", "work", "tex")
OUT_GLB = os.path.join(REPO, "public", "bunny_lop.glb")
REPORT = os.path.join(REPO, "tools", "blender", "work", "assemble-report.json")

AO_RES = 512
AO_STRENGTH = 0.45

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


def bake_ao(body, res=AO_RES):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 64
    scene.cycles.use_denoising = False
    try:
        scene.world.light_settings.distance = 0.06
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
    bpy.ops.object.bake(type="AO")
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


def upsample(ao, size):
    """Nearest-neighbour upscale of the 512 AO to the 1024 albedo grid."""
    f = size // ao.shape[0]
    return np.repeat(np.repeat(ao, f, axis=0), f, axis=1)


def build_material():
    mat = bpy.data.materials.get("Fur_Coat") or bpy.data.materials.new("Fur_Coat")
    mat.use_nodes = True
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

    alb = load_tex(os.path.join(TEX, "bunny_albedo.png"), "sRGB", (-620, 260))
    nrm = load_tex(os.path.join(TEX, "bunny_normal.png"), "Non-Color", (-620, -20))
    rgh = load_tex(os.path.join(TEX, "bunny_rough.png"), "Non-Color", (-620, -320))

    nt.links.new(alb.outputs["Color"], bsdf.inputs["Base Color"])

    nmap = nt.nodes.new("ShaderNodeNormalMap")
    nmap.location = (-320, -20)
    nmap.inputs["Strength"].default_value = 0.55
    nt.links.new(nrm.outputs["Color"], nmap.inputs["Color"])
    nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])

    sep = nt.nodes.new("ShaderNodeSeparateColor")
    sep.location = (-320, -320)
    nt.links.new(rgh.outputs["Color"], sep.inputs["Color"])
    nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])

    bsdf.inputs["Metallic"].default_value = 0.0
    if "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = 0.15
        bsdf.inputs["Sheen Roughness"].default_value = 0.7
        bsdf.inputs["Sheen Tint"].default_value = (1.0, 0.86, 0.72, 1.0)
    return mat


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

    groups = {g.name: g.index for g in body.vertex_groups}
    missing = [b for b in CONTRACT_BONES if b not in groups]
    totals = {}
    for v in body.data.vertices:
        for g in v.groups:
            name = body.vertex_groups[g.group].name
            totals[name] = totals.get(name, 0.0) + g.weight
    zero = [b for b in CONTRACT_BONES if totals.get(b, 0.0) < 1e-4]
    log(f"skin method {method}; groups {len(groups)}; missing {missing}; zero-weight {zero}")
    return {"method": method, "groups": len(groups), "missing": missing, "zero_weight": zero,
            "weight_totals": {k: round(v, 2) for k, v in sorted(totals.items())}}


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
        export_image_quality=90,
        export_cameras=False,
        export_lights=False,
    )
    try:
        bpy.ops.export_scene.gltf(**kwargs)
    except TypeError as exc:
        log(f"exporter rejected some kwargs ({exc}); retrying with the core set")
        core = {k: v for k, v in kwargs.items() if k in {
            "filepath", "export_format", "use_selection", "export_yup", "export_animations",
            "export_animation_mode", "export_skins", "export_image_format"}}
        bpy.ops.export_scene.gltf(**core)
    log(f"exported {path} ({os.path.getsize(path)} bytes)")


def tune_eye_materials():
    """The reference eye is a half-buried dark bead with no catchlight; v2's
    glossy black disc plus a white specular dot is the single biggest "toy"
    tell. Keep the contract materials (found by name) but make them matte and
    warm, and dim the catchlight to a faint moisture glint."""
    wanted = {
        "Eye_Black": ((0.020, 0.017, 0.015, 1.0), 0.48),
        "Eye_Highlight": ((0.070, 0.052, 0.038, 1.0), 0.55),
    }
    for name, (colour, rough) in wanted.items():
        mat = bpy.data.materials.get(name)
        if mat is None or not mat.use_nodes:
            log(f"eye material {name} not found")
            continue
        bsdf = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if bsdf is None:
            continue
        bsdf.inputs["Base Color"].default_value = colour
        bsdf.inputs["Roughness"].default_value = rough
        bsdf.inputs["Metallic"].default_value = 0.0
        for key in ("Specular IOR Level", "Specular"):
            if key in bsdf.inputs:
                bsdf.inputs[key].default_value = 0.18
        log(f"eye material {name}: roughness {rough}")


def main():
    body = next(o for o in bpy.data.objects if o.type == "MESH" and o.name.startswith("BunnyBody"))
    arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    eyes = [o for o in bpy.data.objects if o.name in ("Eye_L", "Eye_R")]
    highlights = [o for o in bpy.data.objects if o.name.startswith("Sphere.00")]
    log(f"body {body.name} tris={len(body.data.polygons)} eyes={[e.name for e in eyes]} highlights={[h.name for h in highlights]}")

    # ---- AO folded into the albedo ---------------------------------------
    ao = bake_ao(body)
    alb, w, h = load_rgb(os.path.join(TEX, "bunny_albedo.png"))
    # albedo PNG holds sRGB-encoded bytes; work in linear, then re-encode
    alb_lin = srgb_to_linear(alb)
    ao = np.clip(ao, 0.42, 1.0)  # kill black splotches from sparse bake samples
    ao_up = upsample(ao, w)[..., None]
    albedo_ao = alb_lin * (1.0 - AO_STRENGTH + AO_STRENGTH * ao_up)
    save_rgb("bunny_albedo_ao.png", linear_to_srgb(albedo_ao))

    # ---- material --------------------------------------------------------
    mat = build_material()
    # point the albedo node at the AO-composited image
    for node in mat.node_tree.nodes:
        if node.type == "TEX_IMAGE" and node.image and "bunny_albedo" in node.image.name and "ao" not in node.image.name:
            node.image = bpy.data.images.load(os.path.join(TEX, "bunny_albedo_ao.png"), check_existing=False)
            node.image.colorspace_settings.name = "sRGB"
            log("albedo node -> bunny_albedo_ao.png")
    body.data.materials.clear()
    body.data.materials.append(mat)

    # ---- skin to the existing armature ----------------------------------
    skin_info = skin(body, arm)

    # ---- actions ---------------------------------------------------------
    stashed = stash_actions(arm)
    tune_eye_materials()

    # ---- export ----------------------------------------------------------
    bpy.ops.object.select_all(action="DESELECT")
    for ob in [body, arm, *eyes, *highlights]:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = arm
    export(OUT_GLB)

    report = {
        "body_tris": len(body.data.polygons),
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

    # keep the assembled scene for re-runs
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(REPO, "tools", "blender", "work", "stage1_assembled.blend"))


if __name__ == "__main__":
    main()
