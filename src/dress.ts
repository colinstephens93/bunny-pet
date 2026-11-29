import * as THREE from 'three';
import { makeMesh, part, transform } from './geo';

const accessoryMaterial = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.82,
  metalness: 0,
  side: THREE.DoubleSide,
});

function earLoop(x: number): THREE.BufferGeometry {
  return part(
    new THREE.SphereGeometry(0.045, 16, 12),
    (_, py) => new THREE.Color(py > 0.012 ? 0xf0b7bc : 0xe7a6ad),
    transform(x, 0, 0.0, 0, 0, 0, 1.55, 0.9, 0.42),
  );
}

export function createBow(): THREE.Mesh {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(earLoop(-0.062));
  parts.push(earLoop(0.062));
  // Knot.
  parts.push(
    part(new THREE.SphereGeometry(0.03, 14, 10), new THREE.Color(0xf6cdd1), transform(0, 0.002, 0.004, 0, 0, 0, 1, 1, 0.8)),
  );
  const mesh = makeMesh(parts, accessoryMaterial, 'bow');
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.position.set(-0.104, 0.163, 0.056);
  mesh.rotation.set(0.1, -0.2, 0.55);
  mesh.scale.setScalar(0.58);
  return mesh;
}

export function createHat(): THREE.Mesh {
  const parts: THREE.BufferGeometry[] = [];
  // Brim.
  parts.push(
    part(new THREE.CylinderGeometry(0.086, 0.092, 0.01, 24), new THREE.Color(0xd9b98a), transform(0, 0, 0)),
  );
  // Crown: a short cone-ish dome.
  parts.push(
    part(new THREE.CylinderGeometry(0.048, 0.064, 0.055, 20), new THREE.Color(0xe4c79b), transform(0, 0.032, 0)),
  );
  parts.push(
    part(new THREE.SphereGeometry(0.05, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.Color(0xe8cea4), transform(0, 0.057, 0, 0, 0, 0, 1, 0.58, 1)),
  );
  // Hat band.
  parts.push(
    part(new THREE.TorusGeometry(0.056, 0.008, 6, 24), new THREE.Color(0xb08f61), transform(0, 0.016, 0, Math.PI / 2, 0, 0)),
  );
  // A tiny sprig of straw tucked in the band.
  parts.push(
    part(new THREE.ConeGeometry(0.006, 0.055, 6), new THREE.Color(0xd8b46a), transform(0.052, 0.042, 0.012, 0.2, 0, -0.9)),
  );
  parts.push(
    part(new THREE.ConeGeometry(0.005, 0.045, 6), new THREE.Color(0xe3c684), transform(0.055, 0.048, 0.018, 0.1, 0, -0.55)),
  );
  const mesh = makeMesh(parts, accessoryMaterial, 'hat');
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.position.set(0.048, 0.183, -0.004);
  mesh.rotation.set(-0.28, 0.08, 0.15);
  return mesh;
}

const foodMaterial = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.78,
  metalness: 0,
  side: THREE.DoubleSide,
});

export function createCarrot(): THREE.Mesh {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(
    part(
      new THREE.ConeGeometry(0.038, 0.15, 12),
      (_x, y) => new THREE.Color(y < -0.02 ? 0xd9762f : 0xe88a44),
      transform(0, 0, 0, 0, 0, Math.PI),
    ),
  );
  for (let i = 0; i < 3; i++) {
    const a = -0.5 + i * 0.5;
    parts.push(
      part(
        new THREE.ConeGeometry(0.02, 0.09, 8),
        new THREE.Color(i === 1 ? 0x8fb77a : 0x7fa66a),
        transform(Math.sin(a) * 0.02, 0.11, Math.cos(a) * 0.02, Math.sin(a) * 0.6, 0, Math.cos(a) * 0.6),
      ),
    );
  }
  const mesh = makeMesh(parts, foodMaterial, 'food-carrot');
  mesh.scale.setScalar(0.45);
  return mesh;
}

export function createHay(): THREE.Mesh {
  const parts: THREE.BufferGeometry[] = [];
  const colors = [0xd8b46a, 0xe3c684, 0xc9a45c];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const r = 0.018 + (i % 3) * 0.008;
    parts.push(
      part(
        new THREE.CylinderGeometry(0.006, 0.008, 0.17, 5),
        new THREE.Color(colors[i % 3]),
        transform(Math.cos(a) * r, 0, Math.sin(a) * r, Math.sin(a) * 0.24, 0, -Math.cos(a) * 0.24),
      ),
    );
  }
  parts.push(
    part(new THREE.TorusGeometry(0.035, 0.009, 6, 14), new THREE.Color(0xb98a4f), transform(0, 0.005, 0, Math.PI / 2, 0, 0)),
  );
  return makeMesh(parts, foodMaterial, 'food-hay');
}export function createStrawberry(): THREE.Mesh {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(
    part(new THREE.SphereGeometry(0.048, 18, 14), new THREE.Color(0xe05f66), transform(0, 0, 0, 0, 0, 0, 1, 1.12, 1)),
  );
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    parts.push(
      part(
        new THREE.ConeGeometry(0.018, 0.055, 6),
        new THREE.Color(0x7fa66a),
        transform(Math.cos(a) * 0.025, 0.05, Math.sin(a) * 0.025, Math.cos(a) * 0.55, 0, -Math.sin(a) * 0.55),
      ),
    );
  }
  for (let i = 0; i < 6; i++) {
    const a = i * 2.3;
    parts.push(
      part(
        new THREE.SphereGeometry(0.0045, 5, 4),
        new THREE.Color(0xf7dfb0),
        transform(Math.cos(a) * 0.032, Math.sin(a * 1.7) * 0.035, Math.sin(a) * 0.032),
      ),
    );
  }
  return makeMesh(parts, foodMaterial, 'food-strawberry');
}
