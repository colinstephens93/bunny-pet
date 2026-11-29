import * as THREE from 'three';

export type ShotName = 'start' | 'face' | 'faceTight' | 'room';

interface Pose {
  target: THREE.Vector3;
  radius: number;
  theta: number;
  phi: number;
}

const SHOTS: Record<ShotName, Pose> = {
  start: { target: new THREE.Vector3(0, 0.45, 0), radius: 1.34, theta: 0.04, phi: 1.35 },
  face: { target: new THREE.Vector3(0, 0.47, 0), radius: 1.02, theta: 0.04, phi: 1.38 },
  faceTight: { target: new THREE.Vector3(0, 0.46, 0.05), radius: 0.88, theta: 0.04, phi: 1.41 },
  room: { target: new THREE.Vector3(0, 0.54, 0), radius: 1.78, theta: 0.52, phi: 1.29 },
};

export class CameraRig {
  readonly camera: THREE.PerspectiveCamera;
  private readonly target = new THREE.Vector3();
  private readonly goalTarget = new THREE.Vector3();
  private radius = 1.34;
  private goalRadius = 1.34;
  private theta = 0.14;
  private goalTheta = 0.14;
  private phi = 1.44;
  private goalPhi = 1.44;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(35, aspect, 0.05, 40);
    this.camera.position.set(0, 0.68, 1.15);
    this.setShot('start');
    this.snap();
  }

  private applyPose(pose: Pose): void {
    this.goalTarget.copy(pose.target);
    this.goalRadius = pose.radius;
    this.goalTheta = pose.theta;
    this.goalPhi = pose.phi;
  }

  setShot(name: ShotName): void {
    const shot = SHOTS[name];
    // Portrait phones need a little more room: the bunny is wider than the
    // narrow horizontal field at the desktop distance.
    if (this.camera.aspect < 0.8 && name === 'start') {
      // Adapt radius to portrait aspect ratio so the bunny fills ~90% of width
      // like Reference B on BOTH full-screen 390x844 (r ~2.04 m, >= 1.7 m gate,
      // < 2.15 m so shellLod stays at 8 layers) AND mobile Safari with browser
      // chrome (~0.62 aspect, r ~1.55 m, matching Reference B's phone framing).
      const tanHalfV = Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5));
      const tanHalfH = Math.max(0.10, tanHalfV * this.camera.aspect);
      const portraitRadius = THREE.MathUtils.clamp(0.312 / tanHalfH, 1.64, 2.10);
      this.applyPose({ target: new THREE.Vector3(0, 0.435, 0), radius: portraitRadius, theta: 0.035, phi: 1.34 });
      return;
    }
    if (this.camera.aspect < 0.8 && name === 'face') {
      this.applyPose({ target: new THREE.Vector3(0, 0.46, 0.02), radius: 1.72, theta: 0.035, phi: 1.37 });
      return;
    }
    if (this.camera.aspect < 0.8 && name === 'faceTight') {
      // Pull back slightly to 1.40 m on portrait so both wide ear drapes fit inside the frame.
      this.applyPose({ target: new THREE.Vector3(0, 0.455, 0.05), radius: 1.40, theta: 0.035, phi: 1.41 });
      return;
    }
    this.applyPose(shot);
  }

  setCamera(pose: Partial<{ target: [number, number, number]; radius: number; theta: number; phi: number }>): void {
    if (pose.target) this.goalTarget.set(pose.target[0], pose.target[1], pose.target[2]);
    if (pose.radius !== undefined) this.goalRadius = THREE.MathUtils.clamp(pose.radius, 0.7, 1.8);
    if (pose.theta !== undefined) this.goalTheta = THREE.MathUtils.clamp(pose.theta, -0.55, 0.55);
    if (pose.phi !== undefined) this.goalPhi = THREE.MathUtils.clamp(pose.phi, 1.05, 1.45);
  }

  orbit(dxPixels: number, dyPixels: number): void {
    this.goalTheta = THREE.MathUtils.clamp(this.goalTheta - dxPixels * 0.005, -0.55, 0.55);
    this.goalPhi = THREE.MathUtils.clamp(this.goalPhi - dyPixels * 0.004, 1.05, 1.45);
  }

  zoomBy(factor: number): void {
    const maxR = this.camera.aspect < 0.8 ? 2.15 : 1.8;
    this.goalRadius = THREE.MathUtils.clamp(this.goalRadius * factor, 0.7, maxR);
  }

  update(dt: number): void {
    const k = 1 - Math.exp(-Math.min(dt, 0.05) * 11);
    this.target.lerp(this.goalTarget, k);
    this.radius += (this.goalRadius - this.radius) * k;
    this.theta += (this.goalTheta - this.theta) * k;
    this.phi += (this.goalPhi - this.phi) * k;
    this.place();
  }

  snap(): void {
    this.target.copy(this.goalTarget);
    this.radius = this.goalRadius;
    this.theta = this.goalTheta;
    this.phi = this.goalPhi;
    this.place();
  }

  private place(): void {
    const sinPhi = Math.sin(this.phi);
    const position = new THREE.Vector3(
      this.target.x + sinPhi * Math.sin(this.theta) * this.radius,
      this.target.y + Math.cos(this.phi) * this.radius,
      this.target.z + sinPhi * Math.cos(this.theta) * this.radius,
    );
    this.camera.position.copy(position);
    this.camera.lookAt(this.target.x, this.target.y + 0.015, this.target.z);
  }

  resize(width: number, height: number): void {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  getPose(): { target: [number, number, number]; radius: number; theta: number; phi: number } {
    return {
      target: [this.target.x, this.target.y, this.target.z],
      radius: this.radius,
      theta: this.theta,
      phi: this.phi,
    };
  }
}


