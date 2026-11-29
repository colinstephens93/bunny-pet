import * as THREE from 'three';

export type ShotName = 'start' | 'face' | 'faceTight' | 'room';

interface Pose {
  target: THREE.Vector3;
  radius: number;
  theta: number;
  phi: number;
}

const SHOTS: Record<ShotName, Pose> = {
  start: { target: new THREE.Vector3(0, 0.47, 0), radius: 1.34, theta: 0.05, phi: 1.44 },
  face: { target: new THREE.Vector3(0, 0.5, 0), radius: 1.02, theta: 0.05, phi: 1.4 },
  // Verification-only framing for the mandatory fur close-up (ASSET_RESEARCH
  // section 6.8). The plan's 0.45 m radius turns out to frame a single eye on
  // this rebuilt head (0.29 m of head height at 0.887 world scale); 0.58 m is
  // the distance at which the face itself fills the frame, which is the stated
  // intent. Deliberately closer than the user-reachable zoom floor of 0.7 m, so
  // it is a fixed shot and never a play-mode camera.
  faceTight: { target: new THREE.Vector3(0, 0.50, 0.07), radius: 0.86, theta: 0.05, phi: 1.46 },
  room: { target: new THREE.Vector3(0, 0.55, 0), radius: 1.78, theta: 0.52, phi: 1.29 },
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
      // Wider 12-layer ear drapes: 2.5 m keeps both ear tips inside ~9% side
      // margins at 390x844 (critic F6 / finding 6).
      this.applyPose({ target: new THREE.Vector3(0, 0.42, 0), radius: 2.5, theta: 0.05, phi: 1.4 });
      return;
    }
    if (this.camera.aspect < 0.8 && name === 'face') {
      this.applyPose({ target: new THREE.Vector3(0, 0.50, 0.02), radius: 2.14, theta: 0.05, phi: 1.39 });
      return;
    }
    if (this.camera.aspect < 0.8 && name === 'faceTight') {
      // Portrait: a real head close-up (the old 2.1-2.5 m pull-back made the
      // "face-tight" shot a second full-body shot). At 1.25 m the face fills
      // the narrow axis and the shell LOD stays on the 12-layer rung.
      this.applyPose({ target: new THREE.Vector3(0, 0.48, 0.06), radius: 1.25, theta: 0.05, phi: 1.46 });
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
    this.goalRadius = THREE.MathUtils.clamp(this.goalRadius * factor, 0.7, 1.8);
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


