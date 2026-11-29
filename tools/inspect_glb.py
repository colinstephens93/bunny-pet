"""Read a .glb without Blender: JSON chunk + accessor bounds.

Used to pin the v2 contract (bones, clips, eye nodes, bbox) before and after the
Stage 1 rebuild.
"""
import json
import struct
import sys
import hashlib


def load_glb(path):
    with open(path, "rb") as fh:
        data = fh.read()
    magic, version, length = struct.unpack_from("<III", data, 0)
    assert magic == 0x46546C67, "not a glb"
    offset = 12
    chunks = {}
    while offset < length:
        clen, ctype = struct.unpack_from("<II", data, offset)
        body = data[offset + 8 : offset + 8 + clen]
        chunks[ctype] = body
        offset += 8 + clen
    gltf = json.loads(chunks[0x4E4F534A].decode("utf-8"))
    return gltf, data, chunks


def component_size(component_type):
    return {5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4}[component_type]


def read_accessor(gltf, data, chunks, index):
    """Return a list of tuples for a (non-sparse, bufferView-backed) accessor."""
    acc = gltf["accessors"][index]
    ncomp = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}[acc["type"]]
    if "bufferView" not in acc:
        return [tuple([0] * ncomp) for _ in range(acc["count"])]
    bv = gltf["bufferViews"][acc["bufferView"]]
    bin_chunk = chunks[0x004E4942]
    start = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
    csize = component_size(acc["componentType"])
    stride = bv.get("byteStride") or csize * ncomp
    fmt = {5120: "b", 5121: "B", 5122: "h", 5123: "H", 5125: "I", 5126: "f"}[acc["componentType"]]
    out = []
    for i in range(acc["count"]):
        base = start + i * stride
        vals = struct.unpack_from("<" + fmt * ncomp, bin_chunk, base)
        out.append(vals if ncomp > 1 else vals[0])
    return out


def main(path):
    gltf, data, chunks = load_glb(path)
    sha = hashlib.sha256(data).hexdigest()
    print(f"file              {path}")
    print(f"bytes             {len(data)}")
    print(f"sha256            {sha}")
    print(f"generator         {gltf.get('asset', {}).get('generator')}")

    nodes = gltf.get("nodes", [])
    name_of = {i: n.get("name", f"node{i}") for i, n in enumerate(nodes)}
    parent = {}
    for i, n in enumerate(nodes):
        for c in n.get("children", []):
            parent[c] = i

    print(f"nodes             {len(nodes)}")
    print(f"meshes            {len(gltf.get('meshes', []))}")
    print(f"materials         {[m.get('name') for m in gltf.get('materials', [])]}")
    print(f"textures          {len(gltf.get('textures', []))}  images {len(gltf.get('images', []))}")

    for skin in gltf.get("skins", []):
        print(f"skin '{skin.get('name')}' joints {len(skin['joints'])}")
        print("  " + ", ".join(name_of[j] for j in skin["joints"]))

    tris = 0
    prim_info = []
    for mi, mesh in enumerate(gltf.get("meshes", [])):
        for prim in mesh["primitives"]:
            if "indices" in prim:
                count = gltf["accessors"][prim["indices"]]["count"]
            else:
                count = gltf["accessors"][prim["attributes"]["POSITION"]]["count"]
            tris += count // 3
            prim_info.append(
                (
                    mesh.get("name", f"mesh{mi}"),
                    gltf["materials"][prim["material"]].get("name") if "material" in prim else None,
                    count // 3,
                    sorted(prim["attributes"].keys()),
                )
            )
    print(f"triangles         {tris}")
    for name, mat, t, attrs in prim_info:
        print(f"  prim {name:<12} mat={mat:<14} tris={t:<7} attrs={attrs}")

    print(f"animations        {len(gltf.get('animations', []))}")
    for anim in gltf.get("animations", []):
        chans = anim["channels"]
        targets = set()
        for c in chans:
            t = c["target"]
            targets.add((name_of.get(t.get("node"), "?"), t["path"]))
        dur = 0.0
        for s in anim["samplers"]:
            acc = gltf["accessors"][s["input"]]
            if "max" in acc:
                dur = max(dur, acc["max"][0])
        print(f"  {anim.get('name'):<18} dur={dur:5.2f}s channels={len(chans)}")
        nodes_animated = sorted({t[0] for t in targets})
        print(f"      nodes: {', '.join(nodes_animated)}")

    print("\n-- node transforms --")
    for i, n in enumerate(nodes):
        if "mesh" in n or "skin" in n or n.get("name", "").startswith("Eye"):
            row = [
                name_of[i],
                f"parent={name_of.get(parent[i]) if i in parent else 'root'}",
                f"T={[round(v, 4) for v in n.get('translation', [0, 0, 0])]}",
                f"S={[round(v, 4) for v in n.get('scale', [1, 1, 1])]}",
                f"mesh={n.get('mesh')}",
                f"skin={n.get('skin')}",
            ]
            print("  " + "  ".join(row))

    print("\n-- world bbox of all POSITION accessors (mesh space) --")
    lo = [1e9] * 3
    hi = [-1e9] * 3
    for mesh in gltf.get("meshes", []):
        for prim in mesh["primitives"]:
            acc = gltf["accessors"][prim["attributes"]["POSITION"]]
            if "min" in acc:
                for k in range(3):
                    lo[k] = min(lo[k], acc["min"][k])
                    hi[k] = max(hi[k], acc["max"][k])
    print(f"  min {[round(v,4) for v in lo]}")
    print(f"  max {[round(v,4) for v in hi]}")
    print(f"  size {[round(hi[k]-lo[k],4) for k in range(3)]}")

    return gltf


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "public/bunny_lop.glb")
