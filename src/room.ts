import * as THREE from 'three';
import { makeMesh, part, propMaterial, roomMaterial, transform } from './geo';

export interface RoomRefs {
  group: THREE.Group;
  glow: THREE.Mesh;
  dust: THREE.Points;
  windowCenter: THREE.Vector3;
  update: (time: number, dt: number) => void;
}

function box(
  parts: THREE.BufferGeometry[],
  w: number,
  h: number,
  d: number,
  color: number,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
  jitter = 0,
): void {
  parts.push(part(new THREE.BoxGeometry(w, h, d), color, transform(x, y, z, rx, ry, rz), jitter));
}

function cylinder(
  parts: THREE.BufferGeometry[],
  radiusTop: number,
  radiusBottom: number,
  height: number,
  color: number,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
  segments = 20,
  jitter = 0,
): void {
  parts.push(
    part(
      new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments),
      color,
      transform(x, y, z, rx, ry, rz),
      jitter,
    ),
  );
}

function sphere(
  parts: THREE.BufferGeometry[],
  radius: number,
  color: number,
  x: number,
  y: number,
  z: number,
  sx = 1,
  sy = 1,
  sz = 1,
  rx = 0,
  ry = 0,
  rz = 0,
  segments = 14,
): void {
  parts.push(
    part(
      new THREE.SphereGeometry(radius, segments, Math.max(8, Math.round(segments * 0.7))),
      color,
      transform(x, y, z, rx, ry, rz, sx, sy, sz),
    ),
  );
}

export function createRoom(): RoomRefs {
  const group = new THREE.Group();
  group.name = 'room';

  const roomParts: THREE.BufferGeometry[] = [];
  const propParts: THREE.BufferGeometry[] = [];

  // ---- floor: warm oak planks laid along Z, crisp seams ----
  box(roomParts, 7.4, 0.05, 7.4, 0x6b4a33, 0, -0.038, 0);
  const plankColors = [0x9f7757, 0x937052, 0xa87e5d, 0x997253];
  const plankWidth = 0.42;
  const gap = 0.014;
  const count = 16;
  const startX = -((count * plankWidth + (count - 1) * gap) / 2) + plankWidth / 2;
  for (let i = 0; i < count; i++) {
    const x = startX + i * (plankWidth + gap);
    box(roomParts, plankWidth, 0.045, 7.1, plankColors[i % plankColors.length], x, -0.023, 0, 0, 0, 0, 0.16);
    // Thin darker plank edge on one side, so the seams read at grazing angles.
    box(roomParts, 0.009, 0.048, 7.1, 0x775336, x - plankWidth / 2 + 0.0045, -0.022, 0);
  }

  // ---- walls (back and left) in soft plaster ----
  box(roomParts, 7.4, 3.3, 0.13, 0xf1e2cc, 0, 1.62, -3.0);
  box(roomParts, 0.13, 3.3, 6.2, 0xecdbc1, -3.0, 1.62, 0.2);
  // Baseboards.
  box(roomParts, 7.3, 0.16, 0.06, 0xe6d2b5, 0, 0.08, -2.92);
  box(roomParts, 0.06, 0.16, 6.1, 0xe1cbad, -2.92, 0.08, 0.2);
  // A shallow picture rail on the back wall adds a little architecture.
  box(roomParts, 7.2, 0.035, 0.05, 0xdfc9aa, 0, 2.62, -2.92);

  // ---- window: warm emissive opening, chunky frame, cross muntins ----
  const winX = 1.15;
  const winY = 1.3;
  box(roomParts, 1.62, 0.085, 0.1, 0xead6b7, winX, winY + 0.62, -2.9);
  box(roomParts, 1.62, 0.085, 0.1, 0xead6b7, winX, winY - 0.62, -2.9);
  box(roomParts, 0.085, 1.32, 0.1, 0xead6b7, winX - 0.77, winY, -2.9);
  box(roomParts, 0.085, 1.32, 0.1, 0xead6b7, winX + 0.77, winY, -2.9);
  box(roomParts, 0.04, 1.2, 0.035, 0xf1e2cc, winX, winY, -2.855);
  box(roomParts, 1.5, 0.04, 0.035, 0xf1e2cc, winX, winY, -2.855);
  // Sill.
  box(roomParts, 1.8, 0.08, 0.24, 0xe8d4b5, winX, winY - 0.68, -2.83);
  // Thin reveal around the opening, slightly darker than the wall.
  box(roomParts, 1.56, 0.03, 0.02, 0xf7ead6, winX, winY + 0.575, -2.876);
  box(roomParts, 1.56, 0.03, 0.02, 0xf7ead6, winX, winY - 0.575, -2.876);

  // A soft linen curtain on each side of the window, with shallow folds.
  cylinder(roomParts, 0.022, 0.022, 2.1, 0x8f6b4e, winX, 2.02, -2.86, 0, 0, Math.PI / 2, 10);
  for (const side of [-1, 1]) {
    const curtain = new THREE.PlaneGeometry(0.34, 1.48, 10, 1);
    const curtainPos = curtain.getAttribute('position');
    for (let i = 0; i < curtainPos.count; i++) {
      const x = curtainPos.getX(i);
      curtainPos.setZ(i, Math.sin(((x + 0.17) / 0.34) * Math.PI * 2.4) * 0.032);
    }
    roomParts.push(
      part(
        curtain,
        (x) => new THREE.Color(Math.sin((x + 0.17) * 38) > 0 ? 0xf0d9cd : 0xe6c4b8),
        transform(winX + side * 0.92, winY - 0.08, -2.84, 0, side * 0.08, 0),
      ),
    );
  }

  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 1.2),
    new THREE.MeshBasicMaterial({ color: 0xffe4b6, toneMapped: false }),
  );
  glow.name = 'window-glow';
  glow.position.set(winX, winY, -2.902);
  group.add(glow);

  // ---- round rug: stacked flat discs make two-tone rings ----
  const rugParts: THREE.BufferGeometry[] = [];
  const rugRings: Array<[number, number, number]> = [
    [1.02, 0.012, 0xdcb0ad],
    [0.84, 0.02, 0xf1e1cd],
    [0.66, 0.026, 0xb7cbb1],
    [0.47, 0.032, 0xe4bdb9],
  ];
  for (const [radius, top, color] of rugRings) {
    rugParts.push(
      part(
        new THREE.CylinderGeometry(radius, radius * 1.005, 0.012, 48),
        color,
        transform(0, top - 0.006, 0),
        0.04,
      ),
    );
  }
  const rug = makeMesh(rugParts, roomMaterial, 'rug');
  rug.position.set(0, 0, 0.02);
  rug.receiveShadow = true;
  group.add(rug);

  // ---- plump cushion with a soft gingham check ----
  const cushionParts: THREE.BufferGeometry[] = [];
  const cushionGeo = new THREE.SphereGeometry(1, 40, 24);
  cushionParts.push(
    part(
      cushionGeo,
      (x, _y, z) => {
        const cell = Math.floor((x + 10) * 8.5) + Math.floor((z + 10) * 8.5);
        const col = new THREE.Color(cell % 2 === 0 ? 0xefccd5 : 0xf9e9e7);
        if (_y > 0.02) {
          const wx = x * 0.57;
          const wz = z * 0.47;
          const poleR = Math.hypot(wx, wz);
          // Smooth out the SphereGeometry pole pinwheel directly under the bunny footprint
          if (poleR < 0.24) {
            const tSmooth = 1 - Math.min(1, Math.max(0, (poleR - 0.10) / 0.14));
            col.lerp(new THREE.Color(0xf4dce0), tSmooth);
          }
          const bodyAo = Math.exp(-((wx / 0.21) ** 2 + ((wz - 0.01) / 0.20) ** 2));
          const pawL = Math.exp(-(((wx + 0.066) / 0.068) ** 2 + ((wz - 0.135) / 0.075) ** 2));
          const pawR = Math.exp(-(((wx - 0.066) / 0.068) ** 2 + ((wz - 0.135) / 0.075) ** 2));
          const cleftAo = Math.exp(-((wx / 0.048) ** 2 + ((wz - 0.095) / 0.085) ** 2));
          const shade = Math.min(0.32, 0.20 * bodyAo + 0.14 * (pawL + pawR) + 0.16 * cleftAo);
          col.setRGB(col.r * (1 - shade * 0.72), col.g * (1 - shade * 0.95), col.b * (1 - shade * 1.05));
        }
        return col;
      },
      transform(0, 0.072, 0, 0, 0, 0, 0.57, 0.108, 0.47),
    ),
  );
  // Cushion piping, a slightly deeper pink ring near the base.
  cushionParts.push(
    part(
      new THREE.TorusGeometry(0.5, 0.018, 8, 48),
      new THREE.Color(0xdfaeb8),
      transform(0, 0.045, 0, Math.PI / 2, 0, 0, 1.05, 1, 0.86),
    ),
  );
  const cushion = makeMesh(cushionParts, roomMaterial, 'cushion');
  cushion.castShadow = true;
  cushion.receiveShadow = true;
  group.add(cushion);

  // ---- props: plant, basket, wall picture, books, teacup (five) ----
  // Potted plant, back-left.
  const plantX = -1.85;
  const plantZ = -1.75;
  cylinder(propParts, 0.19, 0.15, 0.26, 0xc98c64, plantX, 0.13, plantZ, 0, 0, 0, 20, 0.05);
  cylinder(propParts, 0.205, 0.205, 0.04, 0xd59a70, plantX, 0.265, plantZ, 0, 0, 0, 20);
  cylinder(propParts, 0.17, 0.17, 0.02, 0x5d4632, plantX, 0.255, plantZ, 0, 0, 0, 18);
  const leafColors = [0x84a56d, 0x9ab77f, 0x6f9160, 0xa7bf8c];
  for (let i = 0; i < 9; i++) {
    const angle = (i / 9) * Math.PI * 2 + 0.3;
    const lean = 0.28 + (i % 3) * 0.12;
    const reach = 0.16 + (i % 2) * 0.05;
    const h = 0.4 + (i % 4) * 0.09;
    const sx = Math.cos(angle) * reach;
    const sz = Math.sin(angle) * reach;
    cylinder(propParts, 0.008, 0.011, h, 0x6f8757, plantX + sx * 0.4, 0.26 + h / 2, plantZ + sz * 0.4, Math.cos(angle) * 0.18, 0, -Math.sin(angle) * 0.18, 6);
    sphere(
      propParts,
      0.075,
      leafColors[i % leafColors.length],
      plantX + sx,
      0.3 + h,
      plantZ + sz,
      3.6,
      0.45,
      1.25,
      Math.sin(angle) * lean,
      angle,
      Math.cos(angle) * lean,
      12,
    );
  }
  // Hay basket, right-back.
  const basketX = 1.55;
  const basketZ = -1.15;
  cylinder(propParts, 0.31, 0.26, 0.24, 0xc9a46e, basketX, 0.12, basketZ, 0, 0, 0, 22, 0.05);
  cylinder(propParts, 0.27, 0.27, 0.02, 0x9f7c4e, basketX, 0.235, basketZ, 0, 0, 0, 18);
  propParts.push(
    part(new THREE.TorusGeometry(0.295, 0.032, 8, 28), new THREE.Color(0xb58c58), transform(basketX, 0.235, basketZ, Math.PI / 2, 0, 0)),
  );
  const hayColors = [0xd8b46a, 0xe3c684, 0xc9a45c];
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2;
    const r = 0.12 + (i % 3) * 0.055;
    cylinder(
      propParts,
      0.007,
      0.009,
      0.4,
      hayColors[i % 3],
      basketX + Math.cos(a) * r,
      0.32,
      basketZ + Math.sin(a) * r,
      Math.sin(a) * 0.55,
      0,
      -Math.cos(a) * 0.55,
      5,
    );
  }
  // Framed carrot picture on the back wall.
  const picX = -1.12;
  const picY = 0.9;
  box(propParts, 0.82, 0.64, 0.05, 0xd9b98d, picX, picY, -2.895, 0, 0, 0, 0.04);
  box(propParts, 0.68, 0.5, 0.02, 0xf7ecd7, picX, picY, -2.86);
  // Carrot motif: an orange root with green fronds, built from shapes only.
  propParts.push(
    part(
      new THREE.ConeGeometry(0.075, 0.26, 12),
      new THREE.Color(0xe08a45),
      transform(picX, picY - 0.02, -2.845, 0, 0, Math.PI + 0.22),
    ),
  );
  for (let i = 0; i < 3; i++) {
    const a = -0.35 + i * 0.35;
    propParts.push(
      part(
        new THREE.ConeGeometry(0.033, 0.16, 8),
        new THREE.Color(0x7fa66a),
        transform(picX + a * 0.16, picY + 0.15, -2.842, 0, 0, a * 1.1),
      ),
    );
  }
  box(propParts, 0.2, 0.012, 0.006, 0x8ea87a, picX, picY - 0.2, -2.84);
  // Stack of books, left.
  const bookColors = [0xd9a7a0, 0xa9bfa3, 0xe0c28f];
  for (let i = 0; i < 3; i++) {
    box(propParts, 0.42 - i * 0.03, 0.065, 0.29, bookColors[i], -2.4, 0.035 + i * 0.068, -0.4, 0, i * 0.12 - 0.1, 0, 0.03);
  }
  // Teacup on a saucer, front-right.
  const cupX = 1.06;
  const cupZ = 0.66;
  cylinder(propParts, 0.14, 0.145, 0.018, 0xe9d9c3, cupX, 0.012, cupZ, 0, 0, 0, 24);
  cylinder(propParts, 0.085, 0.07, 0.1, 0xf7eee0, cupX, 0.072, cupZ, 0, 0, 0, 20);
  cylinder(propParts, 0.074, 0.074, 0.012, 0xa97b58, cupX, 0.118, cupZ, 0, 0, 0, 18);
  propParts.push(
    part(
      new THREE.TorusGeometry(0.05, 0.013, 8, 18, Math.PI * 1.45),
      new THREE.Color(0xf7eee0),
      transform(cupX + 0.09, 0.073, cupZ, 0, 0.35, -0.5),
    ),
  );
  // A folded blanket on the right of the rug softens the empty floor.
  const blanketColors = [0xe0b3ae, 0xf0e0cd, 0xc5d5bb];
  for (let i = 0; i < 3; i++) {
    box(propParts, 0.48, 0.055, 0.34, blanketColors[i], 1.52, 0.038 + i * 0.057, 0.18, 0, 0.22 + i * 0.08, 0.02, 0.05);
  }

  const room = makeMesh(roomParts, roomMaterial, 'room-architecture');
  room.receiveShadow = true;
  group.add(room);

  const props = makeMesh(propParts, propMaterial, 'room-props');
  props.castShadow = true;
  props.receiveShadow = true;
  group.add(props);

  // ---- dust motes drifting in the window light ----
  const dustCount = 42;
  const dustPositions = new Float32Array(dustCount * 3);
  const dustBase = new Float32Array(dustCount * 3);
  const dustPhase = new Float32Array(dustCount);
  const dustSizes = new Float32Array(dustCount);
  for (let i = 0; i < dustCount; i++) {
    const x = -0.35 + Math.random() * 2.15;
    const y = 0.35 + Math.random() * 1.9;
    const z = -2.45 + Math.random() * 3.1;
    dustPositions[i * 3] = x;
    dustPositions[i * 3 + 1] = y;
    dustPositions[i * 3 + 2] = z;
    dustBase[i * 3] = x;
    dustBase[i * 3 + 1] = y;
    dustBase[i * 3 + 2] = z;
    dustPhase[i] = Math.random() * Math.PI * 2;
    dustSizes[i] = 0.05 + Math.random() * 0.06;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  dustGeo.setAttribute('aSize', new THREE.BufferAttribute(dustSizes, 1));
  const dust = new THREE.Points(
    dustGeo,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uColor: { value: new THREE.Color(0xffe3b4) } },
      vertexShader:
        'attribute float aSize; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize * (190.0 / max(0.1, -mv.z)); gl_Position = projectionMatrix * mv; }',
      fragmentShader:
        'uniform vec3 uColor; void main(){ vec2 c = gl_PointCoord - 0.5; float d = length(c); float a = smoothstep(0.5, 0.03, d) * 0.42; if (a < 0.01) discard; gl_FragColor = vec4(uColor, a); }',
    }),
  );
  dust.name = 'dust-motes';
  dust.frustumCulled = false;
  group.add(dust);

  // A soft pool of window light on the floor, procedural radial falloff.
  const lightPool = new THREE.Mesh(
    new THREE.CircleGeometry(1.7, 48),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {},
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader:
        'varying vec2 vUv; void main(){ float d = distance(vUv, vec2(0.46, 0.42)); float a = smoothstep(0.5, 0.08, d) * 0.2; gl_FragColor = vec4(1.0, 0.83, 0.58, a); }',
    }),
  );
  lightPool.rotation.x = -Math.PI / 2;
  lightPool.position.set(0.55, 0.003, 0.75);
  lightPool.renderOrder = 2;
  group.add(lightPool);

  // A very soft warm bounce on the back wall, so the room has a lit centre.
  // (Kept as a single mesh; the mouth line on the bunny is a higher priority
  // for the draw-call budget.)

  const update = (time: number): void => {
    const attr = dustGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < dustCount; i++) {
      const p = dustPhase[i];
      attr.setX(i, dustBase[i * 3] + Math.sin(time * 0.19 + p) * 0.07);
      attr.setY(i, dustBase[i * 3 + 1] + Math.sin(time * 0.13 + p * 1.7) * 0.09);
      attr.setZ(i, dustBase[i * 3 + 2] + Math.cos(time * 0.11 + p * 0.9) * 0.05);
    }
    attr.needsUpdate = true;
  };

  return {
    group,
    glow,
    dust,
    windowCenter: new THREE.Vector3(winX, winY, -2.9),
    update,
  };
}
