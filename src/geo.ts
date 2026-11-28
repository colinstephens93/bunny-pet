import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export type ColorFn = (x: number, y: number, z: number, vertex: number) => THREE.Color;

const scratch = new THREE.Color();

function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Convert a primitive into a vertex-coloured, uv-less geometry ready for
 * merging. Keeping every merged part to position/normal/color means the whole
 * room can render as a single draw call.
 */
export function part(
  source: THREE.BufferGeometry,
  color: number | THREE.Color | ColorFn,
  matrix?: THREE.Matrix4,
  jitter = 0,
): THREE.BufferGeometry {
  let geo = source.index ? source.toNonIndexed() : source;
  if (geo === source) geo = source.clone();
  geo.deleteAttribute('uv');
  geo.deleteAttribute('uv1');
  geo.deleteAttribute('tangent');
  if (!geo.getAttribute('normal')) geo.computeVertexNormals();
  if (matrix) geo.applyMatrix4(matrix);

  const position = geo.getAttribute('position');
  const colors = new Float32Array(position.count * 3);
  const base =
    typeof color === 'number'
      ? new THREE.Color(color)
      : color instanceof THREE.Color
        ? color
        : null;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const c = base ? scratch.copy(base) : (color as ColorFn)(x, y, z, i);
    const j = jitter > 0 ? 1 + (hash(i + x * 13.1 + z * 7.7) - 0.5) * jitter : 1;
    colors[i * 3] = Math.max(0, c.r * j);
    colors[i * 3 + 1] = Math.max(0, c.g * j);
    colors[i * 3 + 2] = Math.max(0, c.b * j);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

export function transform(
  x = 0,
  y = 0,
  z = 0,
  rx = 0,
  ry = 0,
  rz = 0,
  sx = 1,
  sy = 1,
  sz = 1,
): THREE.Matrix4 {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(sx, sy, sz),
  );
}

export function mergeParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts, false);
  if (!merged) throw new Error('geometry merge failed');
  for (const p of parts) p.dispose();
  merged.computeBoundingSphere();
  merged.computeBoundingBox();
  return merged;
}

export function makeMesh(
  parts: THREE.BufferGeometry[],
  material: THREE.Material,
  name: string,
): THREE.Mesh {
  const mesh = new THREE.Mesh(mergeParts(parts), material);
  mesh.name = name;
  return mesh;
}

export const roomMaterial = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.96,
  metalness: 0,
});

export const propMaterial = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.9,
  metalness: 0,
});
