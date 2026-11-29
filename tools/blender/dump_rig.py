"""Dump the v2 armature rest pose, mesh bounds and action list from the GLB.

Run:  blender --background --python tools/blender/dump_rig.py
"""
import json
import os
import sys

import bpy
from mathutils import Vector

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
GLB = os.path.join(REPO, "public", "bunny_lop.glb")


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=GLB)

    print("\n=== OBJECTS ===")
    for ob in bpy.data.objects:
        print(f"  {ob.name:<22} type={ob.type:<9} parent={ob.parent.name if ob.parent else '-'} loc={tuple(round(v,4) for v in ob.location)}")

    arm = next((o for o in bpy.data.objects if o.type == "ARMATURE"), None)
    if arm is None:
        raise SystemExit("no armature imported")
    print(f"\n=== ARMATURE {arm.name} ===")
    print(f"  matrix_world scale {tuple(round(v,5) for v in arm.matrix_world.to_scale())}")
    print(f"  bones {len(arm.data.bones)}")
    print(f"  {'name':<14} {'parent':<14} {'head':<28} {'tail':<28} roll")
    for b in arm.data.bones:
        h = tuple(round(v, 4) for v in b.head_local)
        t = tuple(round(v, 4) for v in b.tail_local)
        print(f"  {b.name:<14} {(b.parent.name if b.parent else '-'):<14} {str(h):<28} {str(t):<28} {round(b.matrix_local.to_euler().z,3)}")

    print("\n=== ACTIONS ===")
    for act in bpy.data.actions:
        rng = act.frame_range
        print(f"  {act.name:<20} frames {rng[0]:.0f}..{rng[1]:.0f}  fcurves {len(act.fcurves)}")

    print("\n=== MESHES (bounds in world) ===")
    for ob in bpy.data.objects:
        if ob.type != "MESH":
            continue
        bb = [ob.matrix_world @ Vector(c) for c in ob.bound_box]
        lo = Vector((min(v.x for v in bb), min(v.y for v in bb), min(v.z for v in bb)))
        hi = Vector((max(v.x for v in bb), max(v.y for v in bb), max(v.z for v in bb)))
        mats = [m.name for m in ob.data.materials if m]
        mods = [m.type for m in ob.modifiers]
        vg = len(ob.vertex_groups)
        print(f"  {ob.name:<16} verts={len(ob.data.vertices):<5} tris={len(ob.data.loop_triangles) if ob.data.loop_triangles else '?':<5} mats={mats} vgroups={vg} mods={mods}")
        print(f"      min {tuple(round(v,4) for v in lo)}  max {tuple(round(v,4) for v in hi)}")

    # glTF import puts the scene in +Y up; report the up axis we will export with
    print(f"\nscene.unit_settings.scale_length = {bpy.context.scene.unit_settings.scale_length}")
    print(f"render engine = {bpy.context.scene.render.engine}")


if __name__ == "__main__":
    main()
