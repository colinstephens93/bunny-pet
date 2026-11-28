import * as THREE from 'three';

export type StrokeRegion = 'ears' | 'head' | 'back' | 'side' | 'front' | 'none';

export interface BunnyUpdateState {
  petting: boolean;
  strokeSpeed: number;
  strokeDirX: number;
  strokeDirY: number;
  strokeSide: number;
  region: StrokeRegion;
  squish: number;
  eyesClosed: number;
  earDroop: number;
  headLean: number;
  headDip: number;
  time: number;
}

export interface ClipState {
  name: string;
  weight: number;
  time: number;
}

const SIDES = ['L', 'R'] as const;

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

export class BunnyRig {
  readonly group = new THREE.Group();
  readonly model: THREE.Object3D;
  readonly head: THREE.Bone;
  readonly bones = new Map<string, THREE.Bone>();
  readonly mixer: THREE.AnimationMixer;
  readonly clips: THREE.AnimationClip[];
  readonly bounds = new THREE.Box3();

  private readonly idle: THREE.AnimationAction;
  private readonly actions = new Map<string, THREE.AnimationAction>();
  private readonly meltAction: THREE.AnimationAction;
  private reactionAction: THREE.AnimationAction | null = null;
  private reactionName: string | null = null;
  private melted = false;
  private readonly eyeBlacks: THREE.Mesh[] = [];
  private readonly eyeBlackBase: THREE.Vector3[] = [];
  private readonly highlights: { mesh: THREE.Mesh; eye: THREE.Mesh; offset: THREE.Vector3; base: THREE.Vector3 }[] = [];
  private readonly earBones: Record<string, THREE.Bone> = {};
  private readonly touched: THREE.Bone[] = [];
  private readonly basePose = new Map<THREE.Bone, { q: THREE.Quaternion; s: THREE.Vector3 }>();

  private squishY = 1;
  private squishVel = 0;
  private squishX = 1;
  private squishAmount = 0;
  private earPushX = 0;
  private earPushZ = 0;
  private swayWeight = 1;
  private meltAmount = 0;
  private baseY = Number.NaN;

  constructor(scene: THREE.Object3D, animations: THREE.AnimationClip[]) {
    this.model = scene;
    this.clips = animations;
    const highlightMeshes: THREE.Mesh[] = [];
    this.group.name = 'bunny';
    this.group.rotation.y = Math.PI;
    this.group.scale.setScalar(0.887);
    this.group.add(scene);

    scene.updateMatrixWorld(true);
    this.bounds.setFromObject(scene);

    const findBone = (name: string): THREE.Bone => {
      let found: THREE.Bone | null = null;
      scene.traverse((obj) => {
        if (!found && (obj as THREE.Bone).isBone && obj.name === name) found = obj as THREE.Bone;
      });
      if (!found) throw new Error(`missing bone: ${name}`);
      return found;
    };

    for (const name of [
      'Root',
      'Spine',
      'Chest',
      'Neck',
      'Head',
      'Jaw',
      'Tail',
      'Ear_L',
      'Ear_Mid_L',
      'Ear_Tip_L',
      'Ear_R',
      'Ear_Mid_R',
      'Ear_Tip_R',
    ]) {
      const bone = findBone(name);
      this.bones.set(name, bone);
      if (name.startsWith('Ear')) this.earBones[name] = bone;
    }
    this.head = this.bones.get('Head')!;

    this.touched.push(
      this.bones.get('Spine')!,
      this.bones.get('Chest')!,
      this.head,
      ...Object.values(this.earBones),
    );
    for (const bone of this.touched) {
      this.basePose.set(bone, { q: bone.quaternion.clone(), s: bone.scale.clone() });
    }

    scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
      const name = material?.name ?? '';
      if (name === 'Eye_Black') {
        this.eyeBlacks.push(mesh);
        this.eyeBlackBase.push(mesh.scale.clone());
        mesh.castShadow = false;
      } else if (name === 'Eye_Highlight') {
        highlightMeshes.push(mesh);
        mesh.castShadow = false;
      } else if (name === 'Pink' || name === 'Fur_Light' || name === 'Mouth') {
        // The pink ear inners, nose and belly plus the tiny mouth crease do not
        // need to cast; this keeps the shadow pass (and the total draw-call
        // budget) small.
        mesh.castShadow = false;
      } else {
        mesh.castShadow = true;
      }
    });

    // Pair each catchlight with its eyeball so the highlight can follow the
    // eye inward as the lid closes instead of floating outside the slit.
    for (const mesh of highlightMeshes) {
      let eye = this.eyeBlacks[0];
      for (const candidate of this.eyeBlacks) {
        if (
          Math.abs(candidate.position.x - mesh.position.x) <
          Math.abs(eye.position.x - mesh.position.x)
        ) {
          eye = candidate;
        }
      }
      this.highlights.push({
        mesh,
        eye,
        offset: mesh.position.clone().sub(eye.position),
        base: mesh.scale.clone(),
      });
    }

    // The supplied Jaw track folds the muzzle and nose into the head during
    // Munch/Sneeze, which reads as a floating nose. Keep the muzzle rigid to
    // the head; the rest of every clip is untouched.
    for (const clip of animations) {
      clip.tracks = clip.tracks.filter((track) => !track.name.startsWith('Jaw.'));
    }

    this.mixer = new THREE.AnimationMixer(scene);
    const byName = new Map(animations.map((clip) => [clip.name, clip]));
    const idleClip = byName.get('Idle');
    if (!idleClip) throw new Error('missing Idle clip');
    this.idle = this.mixer.clipAction(idleClip);
    this.idle.setLoop(THREE.LoopRepeat, Infinity);
    this.idle.play();
    this.idle.setEffectiveWeight(1);

    for (const [name, clip] of byName) {
      if (name === 'Idle') continue;
      const action = this.mixer.clipAction(clip);
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
      action.enabled = false;
      this.actions.set(name, action);
    }
    this.meltAction = this.actions.get('Melt')!;

    this.mixer.addEventListener('finished', (event) => {
      if (this.reactionAction && event.action === this.reactionAction) {
        const finished = this.reactionAction;
        this.reactionAction = null;
        const previousName = this.reactionName;
        this.reactionName = null;
        const base = this.melted ? this.meltAction : this.idle;
        base.enabled = true;
        base.play();
        base.crossFadeFrom(finished, previousName === 'Hop' ? 0.18 : 0.24, false);
        this.swayWeight = 1;
      }
    });
  }

  get reaction(): string | null {
    return this.reactionName;
  }

  get isMelted(): boolean {
    return this.melted;
  }

  getClipNames(): string[] {
    return this.clips.map((clip) => clip.name);
  }

  getClipState(): ClipState[] {
    const out: ClipState[] = [];
    for (const action of [this.idle, ...this.actions.values()]) {
      const weight = action.getEffectiveWeight();
      if (action.enabled && weight > 0.02) {
        out.push({
          name: (action.getClip() as THREE.AnimationClip).name,
          weight: Math.round(weight * 1000) / 1000,
          time: Math.round(action.time * 1000) / 1000,
        });
      }
    }
    return out;
  }

  playReaction(name: string, fade = 0.2): boolean {
    const action = this.actions.get(name);
    if (!action) return false;
    if (this.reactionName === name && action.isRunning()) return false;

    const previous = this.reactionAction;
    const base = previous ?? (this.melted ? this.meltAction : this.idle);
    action.reset();
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
    action.enabled = true;
    action.setEffectiveTimeScale(1);
    action.setEffectiveWeight(1);
    action.play();
    action.crossFadeFrom(base, fade, false);
    this.reactionAction = action;
    this.reactionName = name;
    this.swayWeight = 0.18;
    return true;
  }

  enterMelt(fade = 1): void {
    if (this.melted) return;
    const base = this.reactionAction ?? this.idle;
    if (this.reactionAction) this.reactionAction = null;
    this.reactionName = null;
    this.meltAction.reset();
    this.meltAction.setLoop(THREE.LoopOnce, 1);
    this.meltAction.clampWhenFinished = true;
    this.meltAction.enabled = true;
    this.meltAction.setEffectiveTimeScale(1);
    this.meltAction.setEffectiveWeight(1);
    this.meltAction.play();
    this.meltAction.crossFadeFrom(base, fade, false);
    this.melted = true;
  }

  exitMelt(fade = 1.5): void {
    if (!this.melted) return;
    this.idle.enabled = true;
    this.idle.play();
    this.idle.crossFadeFrom(this.meltAction, fade, false);
    this.melted = false;
    this.swayWeight = 1;
  }

  /** Called every frame after the mixer so procedural layers add on top of clips. */
  update(dt: number, state: BunnyUpdateState): void {
    // Restore the animation-authored pose before the mixer runs. Without this
    // the additive layers and the squish would compound frame after frame.
    for (const bone of this.touched) {
      const base = this.basePose.get(bone);
      if (!base) continue;
      bone.quaternion.copy(base.q);
      bone.scale.copy(base.s);
    }

    this.mixer.update(dt);

    for (const bone of this.touched) {
      const base = this.basePose.get(bone);
      if (!base) continue;
      base.q.copy(bone.quaternion);
      base.s.copy(bone.scale);
    }

    // The Melt clip is a gentle loaf; a little extra procedural settle makes
    // the melt read clearly in a still without touching the GLB.
    const meltTarget = this.melted ? 1 : 0;
    this.meltAmount += (meltTarget - this.meltAmount) * Math.min(1, dt * 3.4);
    if (Number.isNaN(this.baseY)) this.baseY = this.group.position.y;
    const melt = this.meltAmount;
    this.group.scale.set(0.887 * (1 + 0.07 * melt), 0.887 * (1 - 0.14 * melt), 0.887 * (1 + 0.07 * melt));
    this.group.scale.y *= 1 + Math.sin(state.time * 1.7) * 0.004;
    this.group.position.y = this.baseY - 0.022 * melt;

    // Springy squish: compressed in Y, fuller in X/Z, slight overshoot.
    const squishTargetAmount = THREE.MathUtils.clamp(state.squish, 0, 1);
    this.squishAmount += (squishTargetAmount - this.squishAmount) * Math.min(1, dt * 14);
    const targetY = 1 - 0.08 * this.squishAmount;
    this.squishVel += ((targetY - this.squishY) * 210 - this.squishVel * 19) * dt;
    this.squishY += this.squishVel * dt;
    this.squishY = THREE.MathUtils.clamp(this.squishY, 0.86, 1.06);
    this.squishX = 1 + (1 - this.squishY) * 0.52;

    const spine = this.bones.get('Spine')!;
    const chest = this.bones.get('Chest')!;
    const spineBase = this.basePose.get(spine)!.s;
    const chestBase = this.basePose.get(chest)!.s;
    spine.scale.set(spineBase.x * this.squishX, spineBase.y * this.squishY, spineBase.z * this.squishX);
    chest.scale.set(
      chestBase.x * (1 + (this.squishX - 1) * 0.5),
      chestBase.y * (1 - (1 - this.squishY) * 0.35),
      chestBase.z * (1 + (this.squishX - 1) * 0.5),
    );

    // A little whole-body settle on top of the bone squash, so the compression
    // reads at a glance in a still frame.
    const squash = this.squishAmount;
    this.group.scale.y *= 1 - 0.08 * squash;
    this.group.scale.x *= 1 + 0.042 * squash;
    this.group.scale.z *= 1 + 0.042 * squash;

    // Eyes: direct scale is the deterministic equivalent of the EyesClosed layer.
    const closed = THREE.MathUtils.clamp(state.eyesClosed, 0, 1);
    for (let i = 0; i < this.eyeBlacks.length; i++) {
      const base = this.eyeBlackBase[i];
      this.eyeBlacks[i].scale.set(base.x, base.y * (1 - 0.92 * closed), base.z);
    }
    for (const highlight of this.highlights) {
      // Keep the catchlight inside the eyeball even when the eye is open; the
      // supplied highlight nodes sit on the outer rim.
      const inward = 0.52 * (1 - closed) + 0.04;
      highlight.mesh.position.copy(highlight.eye.position).addScaledVector(highlight.offset, inward);
      const s = 0.8 * Math.max(0.02, 1 - 0.98 * closed);
      highlight.mesh.scale.set(highlight.base.x * s, highlight.base.y * s, highlight.base.z * s);
    }

    // Ear springs: push from the stroke direction with base -> mid -> tip lag.
    const targetPushX = THREE.MathUtils.clamp(-state.strokeDirY * state.strokeSpeed * 0.0016, -0.3, 0.3);
    const targetPushZ = THREE.MathUtils.clamp(state.strokeDirX * state.strokeSpeed * 0.0012, -0.3, 0.3);
    const follow = Math.min(1, dt * 9);
    this.earPushX += (targetPushX - this.earPushX) * follow;
    this.earPushZ += (targetPushZ - this.earPushZ) * follow;
    this.swayWeight += ((this.reactionAction ? 0.18 : 1) - this.swayWeight) * Math.min(1, dt * 6);

    const droop = THREE.MathUtils.clamp(state.earDroop, 0, 1);
    const t = state.time;
    for (const side of SIDES) {
      const ear = this.earBones[`Ear_${side}`];
      const mid = this.earBones[`Ear_Mid_${side}`];
      const tip = this.earBones[`Ear_Tip_${side}`];
      if (!ear || !mid || !tip) continue;
      const phase = side === 'L' ? 0 : 1.7;
      const sign = side === 'L' ? 1 : -1;
      const idleX = Math.sin(t * 1.15 + phase) * 0.045 + Math.sin(t * 0.41 + phase * 2) * 0.02;
      const idleZ = Math.sin(t * 0.83 + phase * 1.3) * 0.035;
      const w = this.swayWeight;
      // The GLB's ear bones drive large folded flaps that sit over the head.
      // A gentle outward roll (Y) opens them into readable lop ears; the
      // life then comes from the mid/tip chain, which keeps the silhouette clean.
      ear.rotation.y += sign * (1.15 + droop * 0.08 + this.earPushZ * 0.1) * w;
      ear.rotation.z += sign * (0.24 + droop * 0.1) * w;
      ear.rotation.x += this.earPushX * 0.12 * w;
      mid.rotation.x += (idleX + this.earPushX * 0.4) * w;
      mid.rotation.z += (idleZ + this.earPushZ * 0.25 - droop * 0.07) * w;
      tip.rotation.x += (Math.sin(t * 1.15 + phase - 0.9) * 0.05 + this.earPushX * 0.25) * w;
      tip.rotation.z += (Math.sin(t * 0.83 + phase * 1.3 - 0.8) * 0.04 + this.earPushZ * 0.2 - droop * 0.1) * w;
    }

    // Head lean toward the stroke side, plus a dip when petted on the head.
    const head = this.head;
    head.rotation.z += THREE.MathUtils.clamp(state.headLean, -1, 1) * 0.085;
    head.rotation.x += THREE.MathUtils.clamp(state.headDip, 0, 1) * 0.055;
    head.rotation.y += THREE.MathUtils.clamp(state.strokeSide, -1, 1) * 0.03 * (state.region === 'head' || state.region === 'ears' ? 1 : 0);
  }

  getSquish(): { y: number; x: number } {
    return {
      y: Math.round(this.squishY * 10000) / 10000,
      x: Math.round(this.squishX * 10000) / 10000,
    };
  }

  getActualSpineScaleY(): number {
    return this.bones.get('Spine')!.scale.y;
  }

  /** Eases a numeric spring for use by the verification harness. */
  static stepSpring(value: number, target: number, velocity: number, stiffness: number, damping: number, dt: number): [number, number] {
    const nextVel = velocity + ((target - value) * stiffness - velocity * damping) * dt;
    return [value + nextVel * dt, nextVel];
  }
}

export { easeOutCubic };
