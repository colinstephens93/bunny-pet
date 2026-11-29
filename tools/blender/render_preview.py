"""Render turnaround + face previews of the current Stage 1 body.

Run:
  blender --background --factory-startup tools/blender/work/stage1_body.blend \
      --python tools/blender/render_preview.py -- --tag v1
"""
import math
import os
import sys

import bpy
from mathutils import Vector

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(REPO, "tools", "blender", "work")


def tag_arg():
    if "--" in sys.argv:
        rest = sys.argv[sys.argv.index("--") + 1 :]
        for i, a in enumerate(rest):
            if a == "--tag" and i + 1 < len(rest):
                return rest[i + 1]
    return "v1"


def setup_render(engine="EEVEE"):
    scene = bpy.context.scene
    try:
        scene.render.engine = "BLENDER_EEVEE_NEXT"
    except TypeError:
        scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 640
    scene.render.resolution_y = 640
    scene.render.film_transparent = False
    scene.view_settings.view_transform = "Standard"
    world = bpy.data.worlds.new("W")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs[0].default_value = (0.62, 0.60, 0.58, 1.0)
    bg.inputs[1].default_value = 1.0


def add_lights():
    key = bpy.data.objects.new("Key", bpy.data.lights.new("Key", "AREA"))
    key.data.energy = 260
    key.data.size = 2.2
    key.location = (-1.1, 1.5, 1.5)
    key.rotation_euler = (math.radians(48), 0, math.radians(-35))
    bpy.context.collection.objects.link(key)

    fill = bpy.data.objects.new("Fill", bpy.data.lights.new("Fill", "AREA"))
    fill.data.energy = 80
    fill.data.size = 3.0
    fill.location = (1.6, 1.1, 0.7)
    fill.rotation_euler = (math.radians(75), 0, math.radians(50))
    bpy.context.collection.objects.link(fill)


def add_floor():
    bpy.ops.mesh.primitive_plane_add(size=6, location=(0, 0, 0))
    plane = bpy.context.active_object
    mat = bpy.data.materials.new("Floor")
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (0.72, 0.66, 0.58, 1)
    bsdf.inputs["Roughness"].default_value = 0.9
    plane.data.materials.append(mat)


def paint_body():
    mat = bpy.data.materials.get("Fur_Coat")
    if mat is None:
        mat = bpy.data.materials.new("Fur_Coat")
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    # reference median #975D32 in linear space
    bsdf.inputs["Base Color"].default_value = (0.31, 0.115, 0.038, 1)
    bsdf.inputs["Roughness"].default_value = 0.78
    if "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = 0.35
        bsdf.inputs["Sheen Roughness"].default_value = 0.6
    for ob in bpy.data.objects:
        if ob.type == "MESH" and ob.name.startswith("BunnyBody"):
            ob.data.materials.clear()
            ob.data.materials.append(mat)


def look_at(cam, target):
    direction = target - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def add_camera():
    cam_data = bpy.data.cameras.new("Cam")
    cam_data.lens = 60
    cam = bpy.data.objects.new("Cam", cam_data)
    bpy.context.collection.objects.link(cam)
    bpy.context.scene.camera = cam
    return cam


VIEWS = {
    # name: (camera location, look-at target, lens)
    "front": ((0.0, 1.35, 0.33), (0, 0, 0.315), 62),
    "three_quarter": ((-0.85, 1.05, 0.46), (0, 0.02, 0.32), 62),
    "side": ((1.30, 0.06, 0.34), (0, 0.02, 0.315), 62),
    "face": ((0.0, 0.72, 0.445), (0, 0.10, 0.425), 85),
    "top": ((0.0, 0.02, 1.30), (0, 0.02, 0.30), 62),
}


def main():
    tag = tag_arg()
    setup_render()
    add_lights()
    add_floor()
    paint_body()
    cam = add_camera()

    for name, (loc, target, lens) in VIEWS.items():
        cam.location = Vector(loc)
        cam.data.lens = lens
        look_at(cam, Vector(target))
        path = os.path.join(OUT, f"preview-{tag}-{name}.png")
        bpy.context.scene.render.filepath = path
        bpy.ops.render.render(write_still=True)
        print(f"[preview] {path}")


if __name__ == "__main__":
    main()
