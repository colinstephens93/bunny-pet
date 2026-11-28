import * as THREE from 'three';

const MAX_HEARTS = 12;

interface Mote {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  age: number;
  life: number;
  scale: number;
  phase: number;
}

function heartGeometry(): THREE.ShapeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.35);
  shape.bezierCurveTo(-0.5, 0.8, -0.92, 0.1, 0, -0.52);
  shape.bezierCurveTo(0.92, 0.1, 0.5, 0.8, 0, 0.35);
  return new THREE.ShapeGeometry(shape, 7);
}

/** Soft hearts that drift up while the bunny is deeply content. One draw call. */
export class HeartMotes {
  readonly mesh: THREE.InstancedMesh;
  private readonly motes: Mote[] = [];
  private spawnTimer = 0;
  private readonly dummy = new THREE.Object3D();
  private readonly color = new THREE.Color();

  constructor() {
    const geometry = heartGeometry();
    geometry.scale(0.075, 0.075, 0.075);
    const material = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    this.mesh = new THREE.InstancedMesh(geometry, material, MAX_HEARTS);
    this.mesh.name = 'heart-motes';
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.visible = false;
    for (let i = 0; i < MAX_HEARTS; i++) {
      this.motes.push({
        position: new THREE.Vector3(),
        velocity: new THREE.Vector3(),
        age: 0,
        life: 0,
        scale: 0,
        phase: Math.random() * Math.PI * 2,
      });
      this.dummy.position.set(0, -10, 0);
      this.dummy.scale.setScalar(0);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
      this.color.setHex(i % 2 === 0 ? 0xe98f9d : 0xf3bcc4);
      this.mesh.setColorAt(i, this.color);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  get alive(): number {
    let count = 0;
    for (const mote of this.motes) if (mote.age < mote.life) count++;
    return count;
  }

  update(dt: number, spawn: boolean, origin: THREE.Vector3, camera: THREE.Camera): void {
    if (spawn) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0 && this.alive < MAX_HEARTS) {
        this.spawn(origin);
        this.spawnTimer = 0.55 + Math.random() * 0.65;
      }
    } else {
      this.spawnTimer = 0;
    }

    for (let i = 0; i < MAX_HEARTS; i++) {
      const mote = this.motes[i];
      if (mote.age < mote.life) {
        mote.age += dt;
        mote.position.addScaledVector(mote.velocity, dt);
        mote.position.x += Math.sin(mote.age * 2.2 + mote.phase) * 0.0009;
        mote.position.z += Math.cos(mote.age * 1.7 + mote.phase) * 0.0007;
        const u = Math.min(1, mote.age / mote.life);
        const grow = Math.min(1, u * 5);
        const fade = u > 0.65 ? 1 - (u - 0.65) / 0.35 : 1;
        const scale = mote.scale * grow * Math.max(0, fade);
        this.dummy.position.copy(mote.position);
        this.dummy.quaternion.copy(camera.quaternion);
        this.dummy.scale.setScalar(scale);
        this.dummy.updateMatrix();
        this.mesh.setMatrixAt(i, this.dummy.matrix);
      } else {
        this.dummy.position.set(0, -10, 0);
        this.dummy.scale.setScalar(0);
        this.dummy.updateMatrix();
        this.mesh.setMatrixAt(i, this.dummy.matrix);
      }
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.visible = this.alive > 0;
  }

  private spawn(origin: THREE.Vector3): void {
    let slot = this.motes.findIndex((mote) => mote.age >= mote.life);
    if (slot < 0) slot = 0;
    const mote = this.motes[slot];
    mote.position.set(
      origin.x + (Math.random() - 0.5) * 0.42,
      origin.y + 0.1 + Math.random() * 0.16,
      origin.z + (Math.random() - 0.5) * 0.28,
    );
    mote.velocity.set((Math.random() - 0.5) * 0.035, 0.09 + Math.random() * 0.05, (Math.random() - 0.5) * 0.02);
    mote.age = 0;
    mote.life = 1.7 + Math.random() * 0.8;
    mote.scale = 0.75 + Math.random() * 0.5;
    mote.phase = Math.random() * Math.PI * 2;
  }
}
