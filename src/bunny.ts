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
  /** 0..1 jaw/cheek open on a feeding bite (procedural, on top of Munch). */
  munch: number;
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

/**
 * Stage 1 "route 1" finish: baked PBR maps plus a grazing-angle fuzz rim.
 *
 * The baked maps carry the strand grain, colour variation and occlusion; the
 * rim term is what stops the outline reading as a cut polyline. It is a single
 * fragment addition on the existing material - no extra draw call, no extra
 * texture. (Geometric fringe is the Stage 2 shell pass and is deliberately not
 * present here.)
 *
 * Round 4 moves the muzzle's crisp detail here: the reference's Y philtrum and
 * thin mouth line are drawn in bind-pose space, so they resolve at any zoom
 * without a fourth texture (the muzzle's UV island is only ~21x32 texels).
 */
function applyFurFinish(material: THREE.MeshStandardMaterial): Record<string, THREE.IUniform> {
  const uniforms: Record<string, THREE.IUniform> = {
    uFaceMunch: { value: 0 },
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.uniforms.uFurRimColor = { value: new THREE.Color(0xffd2a4) };
    shader.uniforms.uFurRimStrength = { value: 0.06 };
    shader.uniforms.uFurGrain = { value: 0.055 };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vFacePos;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vFacePos = position;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform vec3 uFurRimColor;
uniform float uFurRimStrength;
uniform float uFurGrain;
uniform float uFaceMunch;
varying vec3 vFacePos;`,
      )
      .replace(
        '#include <dithering_fragment>',
        `float furRim = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 2.2);
float g1 = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
float g2 = fract(sin(dot(floor(gl_FragCoord.xy * 0.5), vec2(39.346, 11.135))) * 24634.6345);
float furGrain = mix(g1, g2, 0.35);
gl_FragColor.rgb += uFurRimColor * furRim * uFurRimStrength;
gl_FragColor.rgb *= 1.0 - uFurGrain * 0.5 + uFurGrain * furGrain;

// ---------------------------------------------------------------- muzzle
// The nose and mouth are fur now: no black button, no detached ellipse. Two
// pad lobes are real geometry; the crisp part of the Y lives here, feathered
// over 2-3 px so it can never read as an engraved line at 1:1.
float faceFront = smoothstep(0.13, 0.21, -vFacePos.z);
float fx = vFacePos.x;
float fy = vFacePos.y;

// pad/cheek AO boundary: a soft trough around the two lobes, kept off the
// philtrum so the Y stays clean.
float padRing = length(vec2(fx / 0.068, (fy - 0.296) / 0.052));
float creaseDist = (padRing - 1.0) / 0.20;
float crease = exp(-(creaseDist * creaseDist));
crease *= smoothstep(0.262, 0.278, fy) * (1.0 - smoothstep(0.330, 0.346, fy));
crease *= smoothstep(0.013, 0.033, abs(fx));

// Y philtrum: vertical groove from the nose cleft down to the mouth line
float phBand = smoothstep(0.276, 0.288, fy) * (1.0 - smoothstep(0.306, 0.322, fy));
float phd = fx / 0.0044;
float philtrum = exp(-(phd * phd)) * phBand;

// nose cleft: a soft V at the top of the Y (fur-coloured, no leather button)
float nvd = fx / 0.0075;
float noseV = exp(-(nvd * nvd)) * smoothstep(0.303, 0.312, fy) * (1.0 - smoothstep(0.318, 0.328, fy));
float nostd = (abs(fx) - 0.013) / 0.006;
float nostril = exp(-(nostd * nostd)) * smoothstep(0.302, 0.310, fy) * (1.0 - smoothstep(0.316, 0.326, fy));

// thin mouth line: curves up at the corners; opens and widens on Munch
float mrx = clamp(abs(fx) / 0.028, 0.0, 1.0);
float mouthY = 0.2695 + 0.0050 * pow(mrx, 1.7) - 0.007 * uFaceMunch;
float mouthSigma = 0.0017 + 0.0024 * uFaceMunch;
float mdy = (fy - mouthY) / mouthSigma;
float mouth = exp(-(mdy * mdy)) * (1.0 - smoothstep(0.023, 0.032, abs(fx)));
float lipd = (fy - (mouthY - 0.006)) / 0.0045;
float lip = exp(-(lipd * lipd)) * (1.0 - smoothstep(0.024, 0.036, abs(fx)));
float noseHd = length(vec2(fx / 0.022, (fy - 0.313) / 0.018));
float noseHalo = exp(-(noseHd * noseHd));

float shade = (0.20 * crease + 0.40 * philtrum + 0.16 * noseV + 0.10 * nostril + 0.10 * lip + 0.06 * noseHalo) * faceFront;
gl_FragColor.rgb *= 1.0 - shade;
float lineMask = clamp(0.90 * mouth + 0.10 * philtrum, 0.0, 1.0) * faceFront;
gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.105, 0.048, 0.026), lineMask);
float lobeD = length(vec2((abs(fx) - 0.030) / 0.021, (fy - 0.293) / 0.019));
float lobes = exp(-(lobeD * lobeD)) * faceFront;
gl_FragColor.rgb *= 1.0 + 0.038 * lobes;

// lower-lid shadow: seats each bead in its socket
float exL = (fx + 0.118) / 0.030;
float eyL = (fy - 0.444) / 0.024;
float exR = (fx - 0.118) / 0.030;
float eyR = (fy - 0.444) / 0.024;
float socket = exp(-((exL * exL + eyL * eyL) * 1.4)) + exp(-((exR * exR + eyR * eyR) * 1.4));
gl_FragColor.rgb *= 1.0 - 0.07 * socket * faceFront;
#include <dithering_fragment>`,
      );
  };
  material.needsUpdate = true;
  return uniforms;
}

/**
 * Eye bead edge: a ~4 px feathered rim (in eye-local radius, which is ~0.2 of
 * the bead radius) instead of the old 2 px hard oval. The upper hood itself is
 * separate fur geometry (Eye_Lid_L/R); this only softens the bead into it.
 */
function setupEyeMaterial(material: THREE.MeshStandardMaterial, radius: number): void {
  const uniforms: Record<string, THREE.IUniform> = {
    uEyeRadius: { value: Math.max(radius, 1e-4) },
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vEyePos;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vEyePos = position;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uEyeRadius;
varying vec3 vEyePos;`,
      )
      .replace(
        '#include <dithering_fragment>',
        `float eyeR = length(vEyePos.xy) / uEyeRadius;
gl_FragColor.a *= 1.0 - smoothstep(0.78, 1.0, eyeR);
float lidShade = smoothstep(0.30, 0.95, vEyePos.y / uEyeRadius) * 0.28;
gl_FragColor.rgb *= 1.0 - lidShade;
#include <dithering_fragment>`,
      );
  };
  material.transparent = true;
  material.depthWrite = true;
  material.alphaTest = 0;
  material.needsUpdate = true;
}

/**
 * Fur-overhang lid hood. The geometry is built in eye geometry space, so the
 * local radius (normalised by the eye's own radius) drives a soft alpha edge:
 * wide on top (~0.6 of the eye radius, the reference's soft top gradient),
 * narrow at the sides and bottom (~0.13, the ~4 px feather). The band is
 * darkened toward its inner edge so it reads as an upper-lid shadow rather
 * than a pasted-on rim.
 */
function setupLidMaterial(material: THREE.MeshStandardMaterial, radius: number): void {
  const uniforms: Record<string, THREE.IUniform> = {
    uLidRadius: { value: Math.max(radius, 1e-4) },
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vLidPos;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vLidPos = position;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uLidRadius;
varying vec3 vLidPos;`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
vec2 lidXY = vLidPos.xy / uLidRadius;
float lidR = length(lidXY);
float lidUp = lidR > 1e-4 ? clamp(lidXY.y / lidR, 0.0, 1.0) : 1.0;
float lidStart = mix(0.80, 0.55, lidUp);
float lidEnd = mix(0.99, 0.82, lidUp);
float lidFeather = smoothstep(lidStart, lidEnd, lidR);
diffuseColor.a *= lidFeather;
diffuseColor.rgb *= mix(0.68, 1.0, smoothstep(0.20, 0.90, lidFeather));
float lidGrain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
diffuseColor.rgb *= 0.94 + 0.12 * lidGrain;`,
      );
  };
  material.transparent = true;
  material.depthWrite = false;
  material.depthTest = true;
  material.alphaTest = 0;
  material.side = THREE.FrontSide;
  material.needsUpdate = true;
}


/**
 * Stage 2 fur shells: one blended draw containing all twelve layers.
 *
 * The layer coordinate is the TEXCOORD_1 attribute (uv1) that the GLB carries
 * for exactly this pass; it is renamed to `shellUv` at load so the attribute
 * cannot collide with the standard material's own `uv1` handling. The mask's
 * alpha is the strand coverage; per-cell strand lengths taper the stack so the
 * fringe breaks into clumps rather than a uniform halo.
 */
function applyShellFinish(material: THREE.MeshStandardMaterial): Record<string, THREE.IUniform> {
  const uniforms: Record<string, THREE.IUniform> = {
    uLayerSpan: { value: 1 },
    uShellFade: { value: 1 },
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uLayerSpan;
attribute vec2 shellUv;
varying float vLayer;
varying vec2 vShellUv;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vLayer = clamp(shellUv.x / max(uLayerSpan, 0.0001), 0.0, 1.0);
vShellUv = shellUv;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uShellFade;
varying float vLayer;
varying vec2 vShellUv;`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
float layer = clamp(vLayer, 0.0, 1.0);
// Per-cell strand length: most cells stop near the root, the longest guard
// hairs survive to the outer layer. This is what makes the silhouette ragged
// instead of a uniformly inflated copy.
vec2 cellUv = floor(vMapUv * 640.0);
float cell = fract(sin(dot(cellUv, vec2(12.9898, 78.233))) * 43758.5453);
float endLayer = 0.18 + 0.82 * pow(cell, 3.0);
float taper = 1.0 - smoothstep(endLayer - 0.12, endLayer + 0.10, layer);
diffuseColor.a *= taper * (1.0 - 0.30 * layer) * uShellFade;
// root-to-tip depth: the root sits in shadow, the tip catches the light
diffuseColor.rgb *= mix(0.80, 0.94, layer);
float shellGrain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
diffuseColor.rgb *= 0.97 + 0.06 * shellGrain;`,
      )
      .replace(
        '#include <normal_fragment_begin>',
        `#include <normal_fragment_begin>
// Keep the fur where fur belongs: the silhouette and the grazing rim. Front-
// facing shell cells are faded so eight to twelve layers do not turn the coat
// interior into a stipple; the baked grain already carries the surface.
float shellNdv = clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0);
float shellEdge = smoothstep(0.45, 0.90, 1.0 - shellNdv);
diffuseColor.a *= mix(0.0, 1.0, shellEdge);`,
      );
  };
  material.needsUpdate = true;
  return uniforms;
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
  private readonly shellMeshes: THREE.Mesh[] = [];
  private furMesh: THREE.Mesh | null = null;
  private furLayerStarts: number[] = [];
  private shellUniforms: Record<string, THREE.IUniform> | null = null;
  private faceUniforms: Record<string, THREE.IUniform> | null = null;
  private shellLod = 12;
  private shellFade = 1;
  private jawRest: THREE.Quaternion | null = null;
  private mouthAnchorLocal: THREE.Vector3 | null = null;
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
    this.jawRest = this.bones.get('Jaw')!.quaternion.clone();
    // The muzzle is shader-drawn now, so the feeding anchor is a point in the
    // head bone's rest-local space (it tracks Head lean/dip/scale).
    this.group.updateMatrixWorld(true);
    const mouthWorld = this.model.localToWorld(new THREE.Vector3(0, 0.278, -0.243));
    this.mouthAnchorLocal = this.head.worldToLocal(mouthWorld.clone());

    this.touched.push(
      this.bones.get('Spine')!,
      this.bones.get('Chest')!,
      this.head,
      ...Object.values(this.earBones),
    );
    for (const bone of this.touched) {
      this.basePose.set(bone, { q: bone.quaternion.clone(), s: bone.scale.clone() });
    }

    const seenMaterials = new Set<THREE.Material>();
    // One shared radius for the eye bead and its lid: both are authored in the
    // eyeball's geometry space, so the shaders normalise by it.
    let eyeLocalRadius = 0;
    scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
      if ((material as THREE.Material | undefined)?.name !== 'Eye_Black') return;
      mesh.geometry.computeBoundingSphere();
      eyeLocalRadius = Math.max(eyeLocalRadius, mesh.geometry.boundingSphere?.radius ?? 0);
    });
    if (eyeLocalRadius <= 0) eyeLocalRadius = 0.0352;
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
        mesh.renderOrder = 1; // before the lid hood, after the opaque body
        if (!seenMaterials.has(material)) {
          setupEyeMaterial(material as THREE.MeshStandardMaterial, eyeLocalRadius);
          seenMaterials.add(material);
        }
      } else if (name === 'Eye_Highlight') {
        highlightMeshes.push(mesh);
        mesh.castShadow = false;
      } else if (name === 'Lid_Fur') {
        // Fur-overhang hood: a real mesh (so the rim catches light) with a
        // transparent feathered inner edge; never in the shadow pass.
        mesh.castShadow = false;
        mesh.receiveShadow = true;
        mesh.renderOrder = 3;
        if (!seenMaterials.has(material)) {
          setupLidMaterial(material as THREE.MeshStandardMaterial, eyeLocalRadius);
          seenMaterials.add(material);
        }
      } else if (name === 'Fur_Shell') {
        // Stage 2's blended shell pass must never enter the shadow map; only
        // the opaque base body casts. Wired now so the flag is already right.
        mesh.castShadow = false;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        mesh.renderOrder = 2;
        this.shellMeshes.push(mesh);
        this.setupFurShell(mesh, material as THREE.MeshStandardMaterial);
      } else if (name === 'Pink' || name === 'Fur_Light' || name === 'Mouth') {
        // The pink ear inners, nose and belly plus the tiny mouth crease do not
        // need to cast; this keeps the shadow pass (and the total draw-call
        // budget) small.
        mesh.castShadow = false;
      } else {
        mesh.castShadow = true;
        if (name === 'Fur_Coat') this.faceUniforms = applyFurFinish(material as THREE.MeshStandardMaterial);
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

  /** Every bone name the loaded GLB actually carries (sorted). */
  getBoneNames(): string[] {
    const names: string[] = [];
    this.model.traverse((obj) => {
      if ((obj as THREE.Bone).isBone) names.push(obj.name);
    });
    return names.sort();
  }

  /** Every named node in the GLB (bones included) - used by the contract gate. */
  getNodeNames(): string[] {
    const names: string[] = [];
    this.model.traverse((obj) => {
      if (obj.name) names.push(obj.name);
    });
    return names.sort();
  }

  /** Material names on the bunny meshes, de-duplicated and sorted. */
  getMaterialNames(): string[] {
    const names = new Set<string>();
    this.model.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const material of mats) if (material?.name) names.add(material.name);
    });
    return [...names].sort();
  }

  /** World-space position of each ear tip bone (floor-intersection checks). */
  getEarTipWorld(): [number, number, number][] {
    const out: [number, number, number][] = [];
    for (const side of SIDES) {
      const bone = this.earBones[`Ear_Tip_${side}`];
      if (!bone) continue;
      bone.updateWorldMatrix(true, false);
      const world = new THREE.Vector3().setFromMatrixPosition(bone.matrixWorld);
      out.push([
        Math.round(world.x * 10000) / 10000,
        Math.round(world.y * 10000) / 10000,
        Math.round(world.z * 10000) / 10000,
      ]);
    }
    return out;
  }

  /** Triangle, draw-call and texture cost of the hero bunny only. */
  getStats(): { triangles: number; draws: number; meshes: number; materials: string[]; textureBytes: number } {
    let triangles = 0;
    let meshes = 0;
    const textures = new Map<string, number>();
    this.model.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      // The bow and hat are parented to the Head bone (inside the model), but
      // they are dressing, not asset cost; the budget gate is the GLB only.
      if (mesh.userData.accessory) return;
      meshes++;
      const geometry = mesh.geometry;
      const count = geometry.index ? geometry.index.count : geometry.getAttribute('position').count;
      triangles += Math.round(count / 3);
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const material of mats as THREE.MeshStandardMaterial[]) {
        for (const key of ['map', 'normalMap', 'roughnessMap', 'aoMap', 'alphaMap'] as const) {
          const tex = material?.[key] as THREE.Texture | null | undefined;
          const image = tex?.image as { width?: number; height?: number } | undefined;
          if (tex && image?.width && image?.height) {
            textures.set(tex.uuid, image.width * image.height * 4);
          }
        }
      }
    });
    let textureBytes = 0;
    for (const bytes of textures.values()) textureBytes += bytes;
    return {
      triangles,
      // One draw per mesh-primitive group in this asset; count the material
      // groups the renderer will issue.
      draws: meshes,
      meshes,
      materials: this.getMaterialNames(),
      textureBytes,
    };
  }

  /**
   * Sort the merged shell triangles by their layer coordinate and patch the
   * material. One mesh, one draw call; the layer order inside the index buffer
   * is the blend order. `shellUv` is the renamed TEXCOORD_1 attribute, so the
   * stock material's own uv1 plumbing cannot claim it.
   */
  private setupFurShell(mesh: THREE.Mesh, material: THREE.MeshStandardMaterial): void {
    const geometry = mesh.geometry as THREE.BufferGeometry;
    const shellUv = geometry.getAttribute('uv1') as THREE.BufferAttribute | undefined;
    const index = geometry.getIndex();
    if (!shellUv || !index) {
      console.warn('Fur_Shell mesh has no TEXCOORD_1/index; shell pass disabled');
      mesh.visible = false;
      return;
    }
    const triCount = index.count / 3;
    const buckets: number[][] = Array.from({ length: 12 }, () => []);
    for (let t = 0; t < triCount; t++) {
      const i0 = index.getX(t * 3);
      const layer = THREE.MathUtils.clamp(Math.round(shellUv.getX(i0) * 11), 0, 11);
      buckets[layer].push(t * 3);
    }
    const sorted = new Uint32Array(index.count);
    const starts: number[] = [];
    let cursor = 0;
    for (let layer = 0; layer < 12; layer++) {
      starts.push(cursor);
      for (const tri of buckets[layer]) {
        sorted[cursor++] = index.getX(tri);
        sorted[cursor++] = index.getX(tri + 1);
        sorted[cursor++] = index.getX(tri + 2);
      }
    }
    starts.push(cursor);
    geometry.setIndex(new THREE.BufferAttribute(sorted, 1));
    geometry.setAttribute('shellUv', shellUv);
    geometry.deleteAttribute('uv1');

    this.furMesh = mesh;
    this.furLayerStarts = starts;
    this.shellUniforms = applyShellFinish(material);
    material.transparent = true;
    material.depthWrite = false;
    material.depthTest = true;
    material.alphaTest = 0;
    material.side = THREE.FrontSide;
    material.blending = THREE.NormalBlending;
    material.premultipliedAlpha = false;
    // Under-fur sits a touch darker than the lit coat; without this the
    // outward-displaced shells catch the key light and read as cream dust.
    material.color.setScalar(0.95);
    material.needsUpdate = true;
    this.applyShellLod(12);
  }

  private applyShellLod(layers: number): void {
    if (!this.furMesh) return;
    const geometry = this.furMesh.geometry as THREE.BufferGeometry;
    const end = this.furLayerStarts[layers] ?? geometry.getIndex()?.count ?? 0;
    geometry.setDrawRange(0, end);
    this.shellLod = layers;
    if (this.shellUniforms) this.shellUniforms.uLayerSpan.value = (layers - 1) / 11;
    // A short fade hides the layer-count pop; the geometry switch is instant.
    this.shellFade = 0.55;
  }

  /**
   * Fur LOD ladder from ASSET_RESEARCH section 6.7: 12 layers at close range,
   * 8 in normal play, 6 beyond 2.15 m, with 0.1 m of hysteresis so the stack
   * cannot flicker on the threshold.
   */
  setShellLod(distance: number): void {
    if (!this.furMesh) return;
    let target = this.shellLod;
    if (this.shellLod === 12) {
      if (distance > 1.32) target = 8;
    } else if (this.shellLod === 8) {
      if (distance < 1.18) target = 12;
      else if (distance > 2.15) target = 6;
    } else if (distance < 2.05) {
      target = 8;
    }
    if (target !== this.shellLod) this.applyShellLod(target);
  }

  /** Number of shell layers currently drawn (verification hook). */
  getShellLod(): number {
    return this.shellLod;
  }

  /** World position of the muzzle centre, for the feeding anchor. */
  getMouthWorld(): THREE.Vector3 | null {
    if (!this.mouthAnchorLocal) return null;
    this.head.updateWorldMatrix(true, false);
    return this.head.localToWorld(this.mouthAnchorLocal.clone());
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

    // Shell fade after an LOD switch: 0.55 -> 1 over ~0.2 s. Never a pop.
    if (this.shellUniforms) {
      this.shellFade += (1 - this.shellFade) * Math.min(1, dt * 10);
      this.shellUniforms.uShellFade.value = this.shellFade;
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
      // The rebuilt ears are modelled already draped, so the old v2 fold-out
      // hack (`sign * 1.15`) is gone: it existed only to unfold v2's flaps and
      // would now flip the new ears up over the head. What is left is a gentle
      // outward roll plus the base -> mid -> tip lag that gives the drape life.
      ear.rotation.y += sign * (0.08 + droop * 0.08 + this.earPushZ * 0.10) * w;
      ear.rotation.z += sign * (0.05 + droop * 0.10) * w;
      ear.rotation.x += this.earPushX * 0.12 * w;
      // Wider, heavier drapes: the mid and tip carry roughly double the old
      // sway so the ear reads as a weighted flag rather than a rigid flap.
      mid.rotation.x += (idleX * 1.9 + this.earPushX * 0.85) * w;
      mid.rotation.z += (idleZ * 1.9 + this.earPushZ * 0.55 - droop * 0.12) * w;
      tip.rotation.x += (Math.sin(t * 1.15 + phase - 0.9) * 0.085 + this.earPushX * 0.5) * w;
      tip.rotation.z += (Math.sin(t * 0.83 + phase * 1.3 - 0.8) * 0.07 + this.earPushZ * 0.4 - droop * 0.16) * w;
    }

    // Feeding: a real jaw/cheek bite on top of the Munch clip. The supplied Jaw
    // track folds the muzzle into the head, so the clip's jaw track stays
    // stripped and this procedural open/close is small and rest-relative.
    const munch = THREE.MathUtils.clamp(state.munch, 0, 1);
    if (this.faceUniforms) this.faceUniforms.uFaceMunch.value = munch;
    const jaw = this.bones.get('Jaw');
    if (jaw && this.jawRest) {
      jaw.quaternion.copy(this.jawRest);
      jaw.rotation.x += munch * 0.22;
    }

    // Head lean toward the stroke side, plus a dip when petted on the head.
    const head = this.head;
    head.scale.y *= 1 - 0.070 * munch;
    head.scale.x *= 1 + 0.030 * munch;
    head.scale.z *= 1 + 0.030 * munch;
    head.rotation.x += munch * 0.14;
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
