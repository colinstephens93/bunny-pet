"""Diagnostic: per-region UV texel density of the Stage 1 body.

Run:
  blender --background --factory-startup tools/blender/work/stage1_body.blend \
      --python tools/blender/analyze_density.py
"""
import json
import math
import os

import bpy
from mathutils import Vector

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
RES = 1024


def tri_area_3d(a, b, c):
    return 0.5 * ((b - a).cross(c - a)).length


def tri_area_uv(a, b, c):
    return 0.5 * abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]))


def main():
    body = next(o for o in bpy.data.objects if o.type == "MESH" and o.name.startswith("BunnyBody"))
    me = body.data
    uv = me.uv_layers["UVMap"]
    me.calc_loop_triangles()
    stats = {}

    for lt in me.loop_triangles:
        idx = list(lt.vertices)
        p = [me.vertices[i].co for i in idx]
        uvpts = [tuple(uv.data[li].uv) for li in lt.loops]
        a3 = tri_area_3d(p[0], p[1], p[2])
        auv = tri_area_uv(uvpts[0], uvpts[1], uvpts[2])
        if a3 <= 1e-12:
            continue
        centre = (p[0] + p[1] + p[2]) / 3.0
        # region buckets: ear if far from the midline and outside the head box;
        # face if front of the head; body otherwise.
        if abs(centre.x) > 0.205 and centre.z < 0.60:
            region = "ear"
        elif centre.z > 0.33 and centre.z < 0.53 and centre.y > 0.10:
            region = "face"
        else:
            region = "body"
        # texels per metre: sqrt(uv_area * res^2 / 3d_area)
        density = math.sqrt(auv * RES * RES / a3)
        rec = stats.setdefault(region, {"area": 0.0, "uv": 0.0, "density_sum": 0.0, "tris": 0})
        rec["area"] += a3
        rec["uv"] += auv
        rec["density_sum"] += density * a3
        rec["tris"] += 1

    out = {}
    for region, rec in sorted(stats.items()):
        out[region] = {
            "tris": rec["tris"],
            "area_m2": round(rec["area"], 6),
            "uv_area": round(rec["uv"], 6),
            "mean_texels_per_m": round(rec["density_sum"] / max(rec["area"], 1e-12), 1),
            "mean_texel_mm": round(1000.0 / max(rec["density_sum"] / max(rec["area"], 1e-12), 1e-9), 3),
        }
    print("[density] " + json.dumps(out, indent=2))

    # also report each UV island's bbox and area share by flood fill
    islands = []
    face_island = [-1] * len(me.polygons)
    parent = {}

    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a

    def union(a, b):
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[rb] = ra

    # union polygons that share a UV-space edge (within epsilon)
    edge_map = {}
    for poly in me.polygons:
        li = list(poly.loop_indices)
        for k in range(len(li)):
            uv_a = tuple(round(v, 5) for v in uv.data[li[k]].uv)
            uv_b = tuple(round(v, 5) for v in uv.data[li[(k + 1) % len(li)]].uv)
            key = tuple(sorted((uv_a, uv_b)))
            edge_map.setdefault(key, []).append(poly.index)
    for poly in me.polygons:
        parent.setdefault(poly.index, poly.index)
    for key, polys in edge_map.items():
        for q in polys[1:]:
            union(polys[0], q)
    groups = {}
    for poly in me.polygons:
        groups.setdefault(find(poly.index), []).append(poly.index)
    for root, polys in groups.items():
        uv_area = 0.0
        a3 = 0.0
        minx = miny = 1e9
        maxx = maxy = -1e9
        for pi in polys:
            poly = me.polygons[pi]
            li = list(poly.loop_indices)
            pts = [tuple(uv.data[x].uv) for x in li]
            for pt in pts:
                minx = min(minx, pt[0]); maxx = max(maxx, pt[0])
                miny = min(miny, pt[1]); maxy = max(maxy, pt[1])
            uv_area += abs(0.5 * sum(pts[i][0] * pts[(i + 1) % len(pts)][1] - pts[(i + 1) % len(pts)][0] * pts[i][1] for i in range(len(pts))))
            a3 += poly.area
        islands.append({
            "faces": len(polys),
            "uv_bbox": [round(minx, 4), round(miny, 4), round(maxx, 4), round(maxy, 4)],
            "uv_area": round(uv_area, 6),
            "area3d": round(a3, 6),
            "density": round(math.sqrt(uv_area * RES * RES / max(a3, 1e-12)), 1) if a3 else None,
        })
    islands.sort(key=lambda d: -d["uv_area"])
    print("[islands] " + json.dumps(islands, indent=2))


if __name__ == "__main__":
    main()
