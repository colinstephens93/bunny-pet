import './style.css';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { BunnyRig, type ClipState, type StrokeRegion } from './bunny';
import { CameraRig, type ShotName } from './camera';
import { createBow, createCarrot, createHat, createHay, createStrawberry } from './dress';
import { HeartMotes } from './hearts';
import { createRoom, type RoomRefs } from './room';
import { UI, type FoodType } from './ui';

const MOMENTS = ['Sneeze', 'HeadTilt', 'Groom', 'Hop'] as const;
type MomentName = (typeof MOMENTS)[number];
const MOMENT_PROBABILITY: Record<MomentName, number> = {
  Groom: 0.34,
  HeadTilt: 0.3,
  Sneeze: 0.18,
  Hop: 0.18,
};
const MOMENT_LABEL: Record<MomentName, string> = {
  Sneeze: 'Sneeze',
  HeadTilt: 'Head tilt',
  Groom: 'Groom',
  Hop: 'Hop',
};
const FOODS: FoodType[] = ['carrot', 'hay', 'strawberry'];
const FEED_COOLDOWN = 6;
const CONTENT_RISE = 6.4;
const CONTENT_REST = 25;
const CONTENT_DECAY = 0.25;
const MELT_THRESHOLD = 75;
const MELT_HOLD = 2;
const IDLE_REACTION_MIN = 8;
const IDLE_REACTION_MAX = 15;
const PET_REACTION_MIN = 8;
const PET_REACTION_MAX = 12;
const MIN_REACTION_GAP = 5;
const STORAGE_MOMENTS = 'bunnyMelt.moments.v1';
const STORAGE_DRESS = 'bunnyMelt.dress.v1';

const CUSHION_TOP = 0.18;

interface StrokeState {
  pointerId: number;
  active: boolean;
  synthetic: boolean;
  lastX: number;
  lastY: number;
  lastTime: number;
  lastDirX: number;
  lastDirY: number;
  hasDir: boolean;
  local: THREE.Vector3;
  speed: number;
  dirX: number;
  dirY: number;
  region: StrokeRegion;
  quality: number;
  burst: number;
  burstCooldown: number;
}

interface FoodDrag {
  type: FoodType;
  mesh: THREE.Mesh;
}

interface Feeding {
  type: FoodType;
  mesh: THREE.Mesh;
  elapsed: number;
  /** Camera-forward at the moment the food was dropped (out of the face). */
  dir: THREE.Vector3;
}

interface FoodReturn {
  mesh: THREE.Mesh;
  elapsed: number;
  from: THREE.Vector3;
}

interface FpsSample {
  resolve: (value: { avg: number; p95: number; p99: number; max: number; frames: number }) => void;
  start: number;
  duration: number;
  times: number[];
  last: number;
}

type PointInput = [number, number] | [number, number, number] | { x: number; y: number; z?: number };

interface MeltState {
  ready: boolean;
  started: boolean;
  paused: boolean;
  time: number;
  contentment: number;
  meltActive: boolean;
  meltCharge: number;
  eyesClosedWeight: number;
  earDroop: number;
  squishScaleY: number;
  squishScaleX: number;
  clips: ClipState[];
  reaction: string | null;
  region: StrokeRegion;
  petting: boolean;
  moments: Record<string, number>;
  accessories: { bow: boolean; hat: boolean };
  heartsAlive: number;
  camera: { target: [number, number, number]; radius: number; theta: number; phi: number };
  render: { calls: number; triangles: number };
  /** Fur-shell layers currently drawn (12 / 8 / 6). */
  shellLod: number;
}

interface MeltHooks {
  ready: boolean;
  getState: () => MeltState;
  setContentment: (value: number) => void;
  playReaction: (name: string) => boolean;
  feed: (item: FoodType) => boolean;
  petStroke: (points: PointInput[]) => MeltState;
  getPetPath: (kind?: 'head' | 'back' | 'ear') => [number, number, number][];
  setShot: (name: ShotName) => void;
  setCamera: (pose: { target?: [number, number, number]; radius?: number; theta?: number; phi?: number }) => void;
  setUI: (visible: boolean) => void;
  setPaused: (paused: boolean) => void;
  step: (seconds: number) => void;
  setAccessory: (name: 'bow' | 'hat', on: boolean) => void;
  /** Flat colour behind the bunny, for the silhouette/fringe measurement. */
  setBackground: (hex: string | null) => void;
  /** Hide every room mesh (walls, rug, cushion, props) but keep the bunny. */
  setRoomVisible: (visible: boolean) => void;
  /** Bone, clip and node names actually present in the loaded GLB. */
  getRig: () => { bones: string[]; clips: string[]; nodes: string[]; materials: string[] };
  /** World-space position of each ear tip bone (floor-intersection checks). */
  getEarTips: () => [number, number, number][];
  /** Per-mesh triangle/draw cost of the hero bunny. */
  getBunnyStats: () => { triangles: number; draws: number; meshes: number; materials: string[]; textureBytes: number };
  getStats: () => { calls: number; triangles: number; dpr: number; size: [number, number] };
  getSceneStats: () => {
    triangles: number;
    meshes: number;
    lights: { directional: number; hemisphere: number; ambient: number; point: number; spot: number };
    shadowMapSize: number;
    drawCalls: number;
    renderTriangles: number;
  };
  measureFrames: (durationMs?: number) => Promise<{ avg: number; p95: number; p99: number; max: number; frames: number }>;
  resetMoments: () => void;
  debug: () => Record<string, unknown>;
}

declare global {
  interface Window {
    __melt?: MeltHooks;
  }
}

function readStore<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return { ...fallback, ...(JSON.parse(raw) as object) } as T;
  } catch {
    return fallback;
  }
}

function writeStore(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private mode or full storage - persistence is best effort */
  }
}

function smoothstep(a: number, b: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

class Game {
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly cameraRig: CameraRig;
  private readonly ui: UI;
  private room: RoomRefs | null = null;
  private bunny: BunnyRig | null = null;
  private bowMesh: THREE.Mesh | null = null;
  private hatMesh: THREE.Mesh | null = null;
  private baseBackground: THREE.Color | THREE.Texture | null = null;
  private readonly foodMeshes = new Map<FoodType, THREE.Mesh>();
  private readonly raycaster = new THREE.Raycaster();
  private readonly time = { value: 0 };
  private readonly hearts = new HeartMotes();
  private readonly heartOrigin = new THREE.Vector3(0, 0.54, 0.24);
  private readonly bunnyCenter = new THREE.Vector3();

  private ready = false;
  private started = false;
  private paused = false;
  private contentment = CONTENT_REST;
  private displayedContentment = -1;
  private meltActive = false;
  private meltCharge = 0;
  private eyesClosed = 0;
  private blinkTimer = 3;
  private blinkAge = -1;
  private earDroop = 0;
  private headLean = 0;
  private headLeanTarget = 0;
  private headDip = 0;
  private headDipTarget = 0;
  private squishTarget = 0;
  private lastStrokeAt = -100;
  private stroke: StrokeState | null = null;
  private idleReactionElapsed = 0;
  private idleReactionTarget = IDLE_REACTION_MIN + Math.random() * (IDLE_REACTION_MAX - IDLE_REACTION_MIN);
  private petReactionElapsed = 0;
  private petReactionTarget = PET_REACTION_MIN + Math.random() * (PET_REACTION_MAX - PET_REACTION_MIN);
  private lastReactionEndedAt = -MIN_REACTION_GAP;

  private moments: Record<string, number> = {};
  private dress = { bow: false, hat: false };
  private cooldowns: Record<FoodType, number> = { carrot: 0, hay: 0, strawberry: 0 };
  private foodDrag: FoodDrag | null = null;
  private feeding: Feeding | null = null;
  private foodReturn: FoodReturn | null = null;
  private munchOpen = 0;

  private pointerId: number | null = null;
  private readonly activePointers = new Map<number, { x: number; y: number }>();
  private orbitPointer: number | null = null;
  private orbitX = 0;
  private orbitY = 0;
  private pinch: { ids: [number, number]; distance: number } | null = null;
  private lastTapAt = 0;
  private lastTapX = 0;
  private lastTapY = 0;
  private burstHopCooldown = 0;

  private fpsSample: FpsSample | null = null;
  private lastFrame = 0;
  private hooks: MeltHooks;

  constructor() {
    this.canvas = document.getElementById('scene') as HTMLCanvasElement;
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene.background = new THREE.Color(0xe8d6bf);
    this.scene.fog = new THREE.FogExp2(0xe8d6bf, 0.03);
    this.baseBackground = this.scene.background;

    this.cameraRig = new CameraRig(window.innerWidth / window.innerHeight);
    this.cameraRig.snap();

    this.scene.add(this.hearts.mesh);
    this.setupLights();

    this.moments = readStore<Record<string, number>>(STORAGE_MOMENTS, {});
    this.dress = readStore<{ bow: boolean; hat: boolean }>(STORAGE_DRESS, { bow: false, hat: false });

    this.ui = new UI({
      start: () => {
        this.started = true;
        this.resetReactionTimers();
      },
      foodDragStart: (type, x, y) => this.foodDragStart(type, x, y),
      foodDragMove: (x, y) => this.foodDragMove(x, y),
      foodDragEnd: () => this.foodDragEnd(),
      toggleBow: (on) => this.setAccessory('bow', on),
      toggleHat: (on) => this.setAccessory('hat', on),
      getMoments: () => this.moments,
    });

    this.bindInput();
    this.bindResize();
    this.hooks = this.createHooks();
    window.__melt = this.hooks;
  }

  private setupLights(): void {
    const hemi = new THREE.HemisphereLight(0xfff1da, 0x6b5140, 1.05);
    this.scene.add(hemi);
    const ambient = new THREE.AmbientLight(0xffe7cc, 0.16);
    this.scene.add(ambient);

    const sun = new THREE.DirectionalLight(0xffd9a8, 3.0);
    sun.position.set(2.0, 3.0, 1.2);
    sun.target.position.set(-0.1, 0.35, -0.1);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -2.3;
    sun.shadow.camera.right = 2.3;
    sun.shadow.camera.top = 2.4;
    sun.shadow.camera.bottom = -2.4;
    sun.shadow.camera.near = 0.5;
    sun.shadow.camera.far = 9;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.022;
    this.scene.add(sun);
    this.scene.add(sun.target);
  }

  async boot(): Promise<void> {
    this.ui.setProgress(0.04, 'Finding a cozy corner…');

    const room = createRoom();
    this.room = room;
    this.scene.add(room.group);
    this.ui.setProgress(0.18, 'Rolling out the rug…');

    await this.loadBunny();

    this.ui.setProgress(0.9, 'Fluffing the cushion…');
    this.attachFood();
    this.applyDress();
    this.ui.setDressState(this.dress.bow, this.dress.hat);
    this.ui.renderMoments(this.moments);

    // Two warm-up frames make the first visible frame coherent.
    this.renderer.compile(this.scene, this.cameraRig.camera);
    this.renderer.render(this.scene, this.cameraRig.camera);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    this.renderer.render(this.scene, this.cameraRig.camera);

    this.ui.setProgress(1, 'Ready.');
    this.ready = true;
    this.hooks.ready = true;

    const verify = new URLSearchParams(location.search).get('verify') === '1';
    if (verify) {
      this.started = true;
      this.ui.showHud();
      this.ui.hideOverlay();
      this.resetReactionTimers();
    } else {
      this.ui.showStart();
    }

    this.lastFrame = performance.now();
    requestAnimationFrame(this.animate);
  }

  private loadBunny(): Promise<void> {
    return new Promise((resolve, reject) => {
      const loader = new GLTFLoader();
      loader.setMeshoptDecoder(MeshoptDecoder);
      const url = `${import.meta.env.BASE_URL}bunny_lop.glb`;
      loader.load(
        url,
        (gltf) => {
          try {
            const bunny = new BunnyRig(gltf.scene, gltf.animations);
            this.bunny = bunny;
            // Seat the flat-planted paw soles 11 mm into the curved cushion top so
            // the outer paws and hind feet sit flush on the cushion without floating.
            bunny.group.position.y = CUSHION_TOP - 0.011 - Math.max(0, bunny.bounds.min.y) * 0.887;
            this.scene.add(bunny.group);

            this.bowMesh = createBow();
            this.hatMesh = createHat();
            this.bowMesh.userData.accessory = true;
            this.hatMesh.userData.accessory = true;
            bunny.head.add(this.bowMesh, this.hatMesh);
            this.bowMesh.visible = false;
            this.hatMesh.visible = false;

            this.ui.setProgress(0.72, 'Brushing the ears…');
            resolve();
          } catch (error) {
            reject(error);
          }
        },
        (event) => {
          const ratio = event.total > 0 ? event.loaded / event.total : 0.4;
          this.ui.setProgress(0.2 + ratio * 0.5, 'Waking the bunny…');
        },
        (error) => reject(error),
      );
    });
  }

  private attachFood(): void {
    const creators: Record<FoodType, () => THREE.Mesh> = {
      carrot: createCarrot,
      hay: createHay,
      strawberry: createStrawberry,
    };
    for (const type of FOODS) {
      const mesh = creators[type]();
      mesh.visible = false;
      mesh.castShadow = false;
      mesh.userData.food = type;
      this.scene.add(mesh);
      this.foodMeshes.set(type, mesh);
    }
  }

  private applyDress(): void {
    if (this.bowMesh) this.bowMesh.visible = this.dress.bow;
    if (this.hatMesh) this.hatMesh.visible = this.dress.hat;
  }

  private setAccessory(name: 'bow' | 'hat', on: boolean): void {
    this.dress[name] = on;
    writeStore(STORAGE_DRESS, this.dress);
    this.ui.setDressState(this.dress.bow, this.dress.hat);
    this.applyDress();
  }

  // ---------------------------------------------------------------- input

  private bindInput(): void {
    this.canvas.addEventListener('pointerdown', (event) => this.onPointerDown(event));
    this.canvas.addEventListener('pointermove', (event) => this.onPointerMove(event));
    this.canvas.addEventListener('pointerup', (event) => this.onPointerUp(event));
    this.canvas.addEventListener('pointercancel', (event) => this.onPointerUp(event));
    this.canvas.addEventListener(
      'wheel',
      (event) => {
        if (!this.started) return;
        event.preventDefault();
        this.cameraRig.zoomBy(Math.exp(event.deltaY * 0.0012));
      },
      { passive: false },
    );
    this.canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  private bindResize(): void {
    window.addEventListener('resize', () => {
      const width = window.innerWidth;
      const height = window.innerHeight;
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.setSize(width, height, false);
      this.cameraRig.resize(width, height);
      if (!this.started) {
        this.cameraRig.setShot('start');
        this.cameraRig.snap();
      }
    });
  }

  private toNdc(clientX: number, clientY: number): THREE.Vector2 {
    const rect = this.canvas.getBoundingClientRect();
    return new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
  }

  private hitBunny(clientX: number, clientY: number): { point: THREE.Vector3; local: THREE.Vector3 } | null {
    if (!this.bunny) return null;
    this.raycaster.setFromCamera(this.toNdc(clientX, clientY), this.cameraRig.camera);
    const hits = this.raycaster.intersectObject(this.bunny.model, true);
    if (!hits.length) return null;
    const hit = hits[0];
    const local = this.bunny.model.worldToLocal(hit.point.clone());
    return { point: hit.point.clone(), local };
  }

  private regionFor(local: THREE.Vector3): StrokeRegion {
    if (!this.bunny) return 'none';
    const b = this.bunny.bounds;
    const u = (local.y - b.min.y) / (b.max.y - b.min.y);
    const x = Math.abs(local.x);
    const z = local.z;
    if (u > 0.6 && x > 0.115) return 'ears';
    if (u > 0.66) return 'head';
    if (z > 0.045) return 'back';
    if (z < -0.08) return 'front';
    return 'side';
  }

  private onPointerDown(event: PointerEvent): void {
    if (!this.started || this.paused) return;
    this.activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (this.activePointers.size === 2) {
      this.beginPinch();
      return;
    }
    if (this.activePointers.size > 2 || this.pinch) return;

    const hit = this.hitBunny(event.clientX, event.clientY);
    const now = performance.now();
    if (hit) {
      const tapDist = Math.hypot(event.clientX - this.lastTapX, event.clientY - this.lastTapY);
      if (now - this.lastTapAt < 330 && tapDist < 34) {
        this.lastTapAt = 0;
        this.playMoment('Hop');
      } else {
        this.lastTapAt = now;
        this.lastTapX = event.clientX;
        this.lastTapY = event.clientY;
      }
      this.beginStroke(event.pointerId, event.clientX, event.clientY, hit.local);
      this.ui.setMenu(false);
      this.canvas.classList.add('petting');
    } else {
      this.orbitPointer = event.pointerId;
      this.orbitX = event.clientX;
      this.orbitY = event.clientY;
      this.canvas.style.cursor = 'grabbing';
    }
    this.pointerId = event.pointerId;
    try {
      this.canvas.setPointerCapture(event.pointerId);
    } catch {
      /* pointer capture is best effort */
    }
  }

  private beginPinch(): void {
    const entries = [...this.activePointers.entries()];
    if (entries.length < 2) return;
    const [a, b] = entries;
    this.pinch = {
      ids: [a[0], b[0]],
      distance: Math.hypot(a[1].x - b[1].x, a[1].y - b[1].y),
    };
    this.endStroke();
    this.orbitPointer = null;
    this.pointerId = null;
    this.canvas.style.cursor = '';
  }

  private onPointerMove(event: PointerEvent): void {
    if (!this.started) return;
    if (this.activePointers.has(event.pointerId)) {
      this.activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    }
    if (this.pinch && this.pinch.ids.includes(event.pointerId)) {
      const a = this.activePointers.get(this.pinch.ids[0]);
      const b = this.activePointers.get(this.pinch.ids[1]);
      if (a && b) {
        const distance = Math.hypot(a.x - b.x, a.y - b.y);
        if (distance > 8 && this.pinch.distance > 8) {
          this.cameraRig.zoomBy(this.pinch.distance / distance);
        }
        this.pinch.distance = distance;
      }
      return;
    }
    if (this.paused) return;
    if (this.stroke && this.stroke.pointerId === event.pointerId) {
      const hit = this.hitBunny(event.clientX, event.clientY);
      if (hit) this.extendStroke(event.clientX, event.clientY, hit.local);
      return;
    }
    if (this.orbitPointer === event.pointerId) {
      const dx = event.clientX - this.orbitX;
      const dy = event.clientY - this.orbitY;
      this.orbitX = event.clientX;
      this.orbitY = event.clientY;
      this.cameraRig.orbit(dx, dy);
    }
  }

  private onPointerUp(event: PointerEvent): void {
    this.activePointers.delete(event.pointerId);
    if (this.pinch && this.pinch.ids.includes(event.pointerId)) this.pinch = null;
    if (this.stroke && this.stroke.pointerId === event.pointerId) this.endStroke();
    if (this.orbitPointer === event.pointerId) {
      this.orbitPointer = null;
      this.canvas.style.cursor = '';
    }
    if (this.pointerId === event.pointerId) this.pointerId = null;
  }

  private beginStroke(pointerId: number, x: number, y: number, local: THREE.Vector3): void {
    const idleFor = this.time.value - this.lastStrokeAt;
    this.stroke = {
      pointerId,
      active: true,
      synthetic: false,
      lastX: x,
      lastY: y,
      lastTime: performance.now(),
      lastDirX: 0,
      lastDirY: 0,
      hasDir: false,
      local,
      speed: 0,
      dirX: 0,
      dirY: 0,
      region: this.regionFor(local),
      quality: 0,
      burst: 0,
      burstCooldown: 0,
    };
    this.lastStrokeAt = this.time.value;
    if (idleFor > 12 && Math.random() < 0.25 && this.canTriggerAutoReaction()) {
      this.playMoment('HeadTilt');
    }
  }

  private extendStroke(x: number, y: number, local: THREE.Vector3): void {
    const stroke = this.stroke;
    if (!stroke) return;
    const now = performance.now();
    const dt = Math.max(0.008, Math.min(0.08, (now - stroke.lastTime) / 1000));
    const dx = x - stroke.lastX;
    const dy = y - stroke.lastY;
    const distance = Math.hypot(dx, dy);
    if (distance < 0.5) return;
    const speed = distance / dt;
    const dirX = dx / distance;
    const dirY = dy / distance;
    let turn = 0;
    if (stroke.hasDir) {
      turn = Math.acos(THREE.MathUtils.clamp(dirX * stroke.lastDirX + dirY * stroke.lastDirY, -1, 1));
    }
    const turnRate = turn / dt;
    const quality =
      THREE.MathUtils.clamp(1 - turnRate / 8, 0.32, 1) * THREE.MathUtils.clamp(speed / 160, 0, 1);

    stroke.lastX = x;
    stroke.lastY = y;
    stroke.lastTime = now;
    stroke.lastDirX = dirX;
    stroke.lastDirY = dirY;
    stroke.hasDir = true;
    stroke.local.copy(local);
    stroke.speed = speed;
    stroke.dirX = dirX;
    stroke.dirY = dirY;
    stroke.region = this.regionFor(local);
    stroke.quality = quality;

    this.applyPet(dt, speed, dirX, dirY, quality, local);
  }

  private applyPet(
    dt: number,
    speed: number,
    dirX: number,
    dirY: number,
    quality: number,
    local: THREE.Vector3,
  ): void {
    const gain = CONTENT_RISE * quality * dt;
    this.contentment = Math.min(100, this.contentment + gain);
    this.lastStrokeAt = this.time.value;

    const speed01 = THREE.MathUtils.clamp(speed / 1100, 0, 1);
    this.squishTarget = 0.18 + speed01 * 0.82;
    this.headLeanTarget = THREE.MathUtils.clamp(local.x / 0.14, -1, 1);
    this.headDipTarget =
      this.stroke && (this.stroke.region === 'head' || this.stroke.region === 'ears') ? 1 : 0;

    if (this.stroke) {
      this.stroke.speed = speed;
      this.stroke.dirX = dirX;
      this.stroke.dirY = dirY;
      if (!this.stroke.synthetic) {
        this.stroke.burst += speed * dt;
        if (speed > 1500 && this.stroke.burst > 650 && this.time.value > this.burstHopCooldown) {
          this.stroke.burst = 0;
          this.burstHopCooldown = this.time.value + 3;
          if (Math.random() < 0.1 && this.canTriggerAutoReaction()) this.playMoment('Hop');
        }
      }
    }
  }

  private endStroke(): void {
    this.stroke = null;
    this.canvas.classList.remove('petting');
    this.headDipTarget = 0;
    this.headLeanTarget = 0;
  }

  // ------------------------------------------------------------- simulation

  private isPetting(): boolean {
    return Boolean(this.stroke?.active) || this.time.value - this.lastStrokeAt < 0.35;
  }

  private updateEyes(dt: number): void {
    const c = this.contentment;
    const petting = this.isPetting();
    let target = 0;
    if (c >= 60) target = petting ? 1 : 0.92;
    else if (c >= 35) target = ((c - 35) / 25) * 0.8;

    if (c < 55) {
      this.blinkTimer -= dt;
      if (this.blinkTimer <= 0) {
        this.blinkAge = 0;
        const slow = c >= 35 ? 1.55 : 1;
        this.blinkTimer = (2.5 + Math.random() * 2.5) * slow;
      }
    }
    let blink = 0;
    if (this.blinkAge >= 0) {
      this.blinkAge += dt;
      const u = this.blinkAge / 0.18;
      if (u >= 1) this.blinkAge = -1;
      else blink = Math.sin(Math.PI * u);
    }
    const goal = Math.max(target, blink * 0.97);
    const k = 1 - Math.exp(-Math.min(dt, 0.05) * 9);
    this.eyesClosed += (goal - this.eyesClosed) * k;
  }

  private simulate(dt: number): void {
    if (!this.ready || !this.bunny) return;
    this.time.value += dt;

    const petting = this.isPetting();
    if (!petting && this.contentment > CONTENT_REST) {
      this.contentment = Math.max(CONTENT_REST, this.contentment - CONTENT_DECAY * dt);
    }

    this.updateEyes(dt);

    const droopTarget = smoothstep(42, 82, this.contentment);
    this.earDroop += (droopTarget - this.earDroop) * Math.min(1, dt * 1.8);

    if (!petting) {
      this.squishTarget *= Math.exp(-dt * 4.5);
      this.headLeanTarget *= Math.exp(-dt * 3.2);
      this.headDipTarget *= Math.exp(-dt * 3.2);
    }
    this.headLean += (this.headLeanTarget - this.headLean) * Math.min(1, dt * 7);
    this.headDip += (this.headDipTarget - this.headDip) * Math.min(1, dt * 7);

    let headLean = this.headLean;
    if (this.stroke?.region === 'ears') headLean *= 0.35;

    this.bunny.update(dt, {
      petting,
      strokeSpeed: this.stroke?.speed ?? 0,
      strokeDirX: this.stroke?.dirX ?? 0,
      strokeDirY: this.stroke?.dirY ?? 0,
      strokeSide: this.stroke ? THREE.MathUtils.clamp(this.stroke.local.x / 0.14, -1, 1) : 0,
      region: this.stroke?.region ?? 'none',
      squish: this.squishTarget,
      eyesClosed: this.eyesClosed,
      earDroop: this.earDroop,
      headLean,
      headDip: this.headDip,
      munch: this.munchOpen,
      time: this.time.value,
    });
    // Fur LOD ladder: 12 layers in the close-up, 8 in normal play, 6 far away.
    // Measure to the bunny's visual centre, not the group origin at the floor,
    // or the 1.32 m rung effectively moves out by the 0.3 m torso offset.
    this.bunnyCenter.copy(this.bunny.group.position);
    this.bunnyCenter.y += 0.3;
    this.bunny.setShellLod(this.cameraRig.camera.position.distanceTo(this.bunnyCenter));

    // Melt: >=75 sustained for 2 s. It holds while petted or still >=60, and
    // eases out below 40.
    if (!this.meltActive) {
      if (this.contentment >= MELT_THRESHOLD) this.meltCharge += dt;
      else this.meltCharge = 0;
      if (this.meltCharge >= MELT_HOLD) {
        this.meltActive = true;
        this.bunny.enterMelt(1);
      }
    } else if (this.contentment < 40 || (!petting && this.contentment < 60)) {
      this.meltActive = false;
      this.bunny.exitMelt(1.5);
    }

    if (this.meltActive || this.feeding || this.foodDrag || this.bunny.reaction) {
      this.lastReactionEndedAt = this.time.value;
      if (this.meltActive) {
        this.idleReactionElapsed = 0;
        this.petReactionElapsed = 0;
      }
    } else if (this.started && this.contentment < MELT_THRESHOLD) {
      if (petting) {
        this.petReactionElapsed += dt;
        if (this.petReactionElapsed >= this.petReactionTarget && this.canTriggerAutoReaction()) {
          this.playScheduledMoment();
        }
      } else {
        this.idleReactionElapsed += dt;
        if (this.idleReactionElapsed >= this.idleReactionTarget && this.canTriggerAutoReaction()) {
          this.playScheduledMoment();
        }
      }
    }

    this.updateFood(dt);
    this.room?.update(this.time.value, dt);
    this.hearts.update(
      dt,
      petting && this.contentment >= 60,
      this.heartOrigin,
      this.cameraRig.camera,
    );
  }

  private updateFood(dt: number): void {
    // Three bites at 0.35 / 0.7 / 1.05 s. The carrot is held in front of the
    // lips, moves in on each bite, and shrinks with eased steps while the jaw,
    // cheeks and inner-mouth slot open.
    let bite = 0;
    if (this.feeding) {
      const t = this.feeding.elapsed;
      for (const at of [0.35, 0.7, 1.05]) {
        const dtb = t - at;
        if (dtb >= 0 && dtb < 0.24) bite = Math.max(bite, Math.sin((Math.PI * dtb) / 0.24));
      }
    }
    this.munchOpen += (bite - this.munchOpen) * Math.min(1, dt * 20);
    if (this.feeding) {
      const feeding = this.feeding;
      feeding.elapsed += dt;
      const t = feeding.elapsed;
      const mouth = this.mouthWorld();
      const outward = feeding.dir.clone().multiplyScalar(-0.075);
      feeding.mesh.position
        .copy(mouth)
        .add(outward)
        .add(new THREE.Vector3(0.025, 0.030, 0))
        .addScaledVector(feeding.dir, 0.025 * bite);
      // Held diagonally at the corner of the mouth so the nose and eyes stay
      // visible while it is eaten.
      feeding.mesh.rotation.z = 0.55;
      feeding.mesh.rotation.y += dt * 0.7;
      // Three eased bites rather than three hard scale steps.
      let eaten = 0;
      for (const at of [0.35, 0.7, 1.05]) eaten += smoothstep(at, at + 0.20, t);
      feeding.mesh.scale.setScalar(0.5 * Math.max(0.01, 1 - 0.32 * eaten));
      if (t >= 1.35) {
        feeding.mesh.visible = false;
        this.feeding = null;
      }
    }
    if (this.foodReturn) {
      const ret = this.foodReturn;
      ret.elapsed += dt;
      const u = Math.min(1, ret.elapsed / 0.3);
      ret.mesh.position.lerpVectors(ret.from, this.getFoodRestPosition(), u);
      ret.mesh.scale.setScalar(1 - 0.3 * u);
      if (u >= 1) {
        ret.mesh.visible = false;
        this.foodReturn = null;
      }
    }
  }

  private rollIdleReactionDelay(): number {
    return IDLE_REACTION_MIN + Math.random() * (IDLE_REACTION_MAX - IDLE_REACTION_MIN);
  }

  private rollPetReactionDelay(): number {
    return PET_REACTION_MIN + Math.random() * (PET_REACTION_MAX - PET_REACTION_MIN);
  }

  private resetReactionTimers(): void {
    this.idleReactionElapsed = 0;
    this.idleReactionTarget = this.rollIdleReactionDelay();
    this.petReactionElapsed = 0;
    this.petReactionTarget = this.rollPetReactionDelay();
  }

  private canTriggerAutoReaction(): boolean {
    return (
      this.started &&
      Boolean(this.bunny) &&
      !this.meltActive &&
      !this.feeding &&
      !this.foodDrag &&
      !this.bunny!.reaction &&
      this.contentment < MELT_THRESHOLD &&
      this.time.value - this.lastReactionEndedAt >= MIN_REACTION_GAP
    );
  }

  private playScheduledMoment(): void {
    const roll = Math.random();
    let acc = 0;
    for (const name of MOMENTS) {
      acc += MOMENT_PROBABILITY[name];
      if (roll <= acc) {
        this.playMoment(name);
        return;
      }
    }
    this.playMoment('Groom');
  }

  private playMoment(name: string): boolean {
    if (!this.bunny) return false;
    if (!MOMENTS.includes(name as MomentName)) {
      return this.bunny.playReaction(name);
    }
    const ok = this.bunny.playReaction(name, name === 'Sneeze' ? 0.16 : 0.2);
    if (!ok) return false;
    this.lastReactionEndedAt = this.time.value;
    this.resetReactionTimers();
    const moment = name as MomentName;
    const first = !this.moments[moment];
    this.moments[moment] = (this.moments[moment] ?? 0) + 1;
    writeStore(STORAGE_MOMENTS, this.moments);
    this.ui.renderMoments(this.moments);
    if (first) this.ui.showToast(`New moment: ${MOMENT_LABEL[moment]}!`);
    return true;
  }

  // ------------------------------------------------------------------ food

  private foodDragStart(type: FoodType, clientX: number, clientY: number): void {
    if (!this.started) return;
    if (this.time.value < this.cooldowns[type]) return;
    const mesh = this.foodMeshes.get(type);
    if (!mesh) return;
    if (this.foodDrag) this.cancelFoodDrag();
    this.foodDrag = { type, mesh };
    mesh.visible = true;
    mesh.scale.setScalar(1);
    mesh.position.copy(this.pointerWorld(clientX, clientY));
    this.ui.setMenu(false);
  }

  private pointerWorld(clientX: number, clientY: number): THREE.Vector3 {
    const mouth = this.mouthWorld();
    const normal = new THREE.Vector3();
    this.cameraRig.camera.getWorldDirection(normal);
    normal.negate();
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, mouth);
    this.raycaster.setFromCamera(this.toNdc(clientX, clientY), this.cameraRig.camera);
    const point = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(plane, point)) return mouth.clone();
    return point;
  }

  private foodDragMove(clientX: number, clientY: number): void {
    if (!this.foodDrag) return;
    this.foodDrag.mesh.position.copy(this.pointerWorld(clientX, clientY));
    this.foodDrag.mesh.rotation.y += 0.04;
  }

  private foodDragEnd(): void {
    if (!this.foodDrag) return;
    const drag = this.foodDrag;
    this.foodDrag = null;
    const mouth = this.mouthWorld();
    const distance = drag.mesh.position.distanceTo(mouth);
    if (distance <= 0.26) {
      this.completeFeed(drag.type, drag.mesh);
    } else {
      this.foodReturn = { mesh: drag.mesh, elapsed: 0, from: drag.mesh.position.clone() };
    }
  }

  private cancelFoodDrag(): void {
    if (!this.foodDrag) return;
    this.foodDrag.mesh.visible = false;
    this.foodDrag = null;
  }

  private mouthWorld(): THREE.Vector3 {
    if (!this.bunny) return new THREE.Vector3(0, 0.35, 0.2);
    // The muzzle is fur/shader now; the rig returns a Head-bone-local anchor.
    const fromMesh = this.bunny.getMouthWorld();
    if (fromMesh) return fromMesh;
    return this.bunny.model.localToWorld(new THREE.Vector3(0, 0.278, -0.245));
  }

  private getFoodRestPosition(): THREE.Vector3 {
    const mouth = this.mouthWorld();
    return mouth.clone().add(new THREE.Vector3(0, -0.35, 0.3));
  }

  private completeFeed(type: FoodType, mesh: THREE.Mesh): void {
    if (!this.bunny) return;
    mesh.visible = true;
    const cameraDir = new THREE.Vector3();
    this.cameraRig.camera.getWorldDirection(cameraDir);
    // Held in front of the lips, not inside the muzzle: the carrot's tip is
    // at mouth height and the body is 7.5 cm out toward the camera.
    mesh.position.copy(this.mouthWorld()).addScaledVector(cameraDir, -0.075);
    mesh.position.y += 0.045;
    mesh.scale.setScalar(0.5);
    this.feeding = { type, mesh, elapsed: 0, dir: cameraDir.clone() };
    this.contentment = Math.min(100, this.contentment + 10);
    this.lastStrokeAt = this.time.value;
    this.bunny.playReaction('Munch', 0.18);
    this.cooldowns[type] = this.time.value + FEED_COOLDOWN;
    this.ui.setCooldown(type, FEED_COOLDOWN);
  }

  // ------------------------------------------------------------- verify API

  private createHooks(): MeltHooks {
    const hooks: MeltHooks = {
      ready: false,
      getState: () => this.state(),
      setContentment: (value: number) => {
        this.contentment = THREE.MathUtils.clamp(value, 0, 100);
        this.meltCharge = 0;
        if (this.contentment >= 60) {
          this.eyesClosed = Math.max(this.eyesClosed, this.isPetting() ? 1 : 0.92);
        } else {
          this.eyesClosed = Math.min(this.eyesClosed, 0.92);
        }
        if (this.contentment < 40 && this.meltActive) {
          this.meltActive = false;
          this.bunny?.exitMelt(1.5);
        }
        this.syncUI();
      },
      playReaction: (name: string) => this.playMoment(name),
      feed: (item: FoodType) => {
        if (!this.bunny || !FOODS.includes(item)) return false;
        let mesh = this.foodMeshes.get(item);
        if (!mesh) return false;
        if (this.foodDrag?.mesh === mesh) this.foodDrag = null;
        if (this.feeding) this.feeding.mesh.visible = false;
        this.completeFeed(item, mesh);
        return true;
      },
      petStroke: (points: PointInput[]) => {
        if (!this.bunny || !points.length) return this.state();
        const locals: THREE.Vector3[] = [];
        for (const point of points) {
          locals.push(this.pointToLocal(point));
        }
        const first = locals[0];
        this.stroke = {
          pointerId: -1,
          active: true,
          synthetic: true,
          lastX: 0,
          lastY: 0,
          lastTime: 0,
          lastDirX: 0,
          lastDirY: 0,
          hasDir: false,
          local: first,
          speed: 0,
          dirX: 0,
          dirY: 0,
          region: this.regionFor(first),
          quality: 1,
          burst: 0,
          burstCooldown: 0,
        };
        this.lastStrokeAt = this.time.value;
        const dt = 1 / 60;
        for (let i = 1; i < locals.length; i++) {
          const a = locals[i - 1];
          const b = locals[i];
          const spatial = a.distanceTo(b);
          const speed = Math.max(1000, Math.min(1400, (spatial / dt) * 6000));
          const dir = b.clone().sub(a).normalize();
          this.stroke.local.copy(b);
          this.stroke.region = this.regionFor(b);
          this.stroke.speed = speed;
          this.stroke.dirX = dir.x;
          this.stroke.dirY = dir.y;
          this.applyPet(dt, speed, dir.x, dir.y, 1, b);
          this.simulate(dt);
        }
        this.stroke.active = false;
        this.stroke = null;
        this.syncUI();
        this.render();
        return this.state();
      },
      getPetPath: (kind = 'head') => {
        if (!this.bunny) return [];
        const points: [number, number, number][] = [];
        const count = 9;
        for (let i = 0; i < count; i++) {
          const u = i / (count - 1);
          let local: THREE.Vector3;
          if (kind === 'back') {
            local = new THREE.Vector3(-0.16 + u * 0.32, 0.36, 0.16);
          } else if (kind === 'ear') {
            local = new THREE.Vector3(-0.2 + u * 0.4, 0.47, 0.02);
          } else {
            local = new THREE.Vector3(-0.14 + u * 0.28, 0.53, -0.23);
          }
          const world = this.bunny.model.localToWorld(local);
          points.push([world.x, world.y, world.z]);
        }
        return points;
      },
      setShot: (name: ShotName) => {
        this.cameraRig.setShot(name);
        this.cameraRig.snap();
        this.render();
      },
      setCamera: (pose) => {
        this.cameraRig.setCamera(pose);
        this.cameraRig.snap();
        this.render();
      },
      setUI: (visible: boolean) => this.ui.setUI(visible),
      setPaused: (paused: boolean) => {
        this.paused = paused;
      },
      step: (seconds: number) => {
        const dt = 1 / 60;
        const steps = Math.max(1, Math.round(seconds / dt));
        for (let i = 0; i < steps; i++) this.simulate(dt);
        this.syncUI();
        this.render();
      },
      setAccessory: (name: 'bow' | 'hat', on: boolean) => this.setAccessory(name, on),
      setBackground: (hex: string | null) => {
        if (hex === null) {
          this.scene.background = this.baseBackground;
        } else {
          this.scene.background = new THREE.Color(hex);
        }
        this.render();
      },
      setRoomVisible: (visible: boolean) => {
        const bunnyGroup = this.bunny?.group ?? null;
        for (const child of this.scene.children) {
          if (child === bunnyGroup) continue;
          if ((child as THREE.Light).isLight) continue;
          child.visible = visible;
        }
        this.render();
      },
      getRig: () => ({
        bones: this.bunny?.getBoneNames() ?? [],
        clips: this.bunny?.getClipNames() ?? [],
        nodes: this.bunny?.getNodeNames() ?? [],
        materials: this.bunny?.getMaterialNames() ?? [],
      }),
      getEarTips: () => this.bunny?.getEarTipWorld() ?? [],
      getBunnyStats: () => this.bunny?.getStats() ?? { triangles: 0, draws: 0, meshes: 0, materials: [], textureBytes: 0 },
      getStats: () => ({
        calls: this.renderer.info.render.calls,
        triangles: this.renderer.info.render.triangles,
        dpr: this.renderer.getPixelRatio(),
        size: [this.renderer.domElement.width, this.renderer.domElement.height],
      }),
      getSceneStats: () => {
        const lights = { directional: 0, hemisphere: 0, ambient: 0, point: 0, spot: 0 };
        let triangles = 0;
        let meshes = 0;
        let shadowMapSize = 0;
        this.scene.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (mesh.isMesh && mesh.visible) {
            meshes++;
            const geometry = mesh.geometry;
            const count = geometry.index ? geometry.index.count : geometry.getAttribute('position').count;
            const instances = (mesh as THREE.InstancedMesh).isInstancedMesh
              ? (mesh as THREE.InstancedMesh).count
              : 1;
            triangles += (count / 3) * instances;
          }
          if (obj instanceof THREE.DirectionalLight) {
            lights.directional++;
            shadowMapSize = Math.max(shadowMapSize, obj.shadow.mapSize.x);
          }
          if (obj instanceof THREE.HemisphereLight) lights.hemisphere++;
          if (obj instanceof THREE.AmbientLight) lights.ambient++;
          if (obj instanceof THREE.PointLight) lights.point++;
          if (obj instanceof THREE.SpotLight) lights.spot++;
        });
        return {
          triangles,
          meshes,
          lights,
          shadowMapSize,
          drawCalls: this.renderer.info.render.calls,
          renderTriangles: this.renderer.info.render.triangles,
        };
      },
      measureFrames: (durationMs = 6000) => this.measureFrames(durationMs),
      resetMoments: () => {
        this.moments = {};
        writeStore(STORAGE_MOMENTS, this.moments);
        this.ui.renderMoments(this.moments);
      },
      debug: () => {
        const info: Record<string, unknown> = {};
        this.scene.traverse((obj) => {
          if (obj.name && ['bunny', 'rug', 'cushion', 'room-props', 'room-architecture', 'room', 'dust-motes'].includes(obj.name)) {
            const box = new THREE.Box3().setFromObject(obj);
            info[obj.name] = {
              pos: obj.position.toArray().map((v) => +v.toFixed(3)),
              scale: obj.scale.toArray().map((v) => +v.toFixed(3)),
              visible: obj.visible,
              boxMin: box.min.toArray().map((v) => +v.toFixed(3)),
              boxMax: box.max.toArray().map((v) => +v.toFixed(3)),
            };
          }
        });
        const spine = this.bunny?.bones.get('Spine');
        const chest = this.bunny?.bones.get('Chest');
        info.spineScale = spine?.scale.toArray();
        info.chestScale = chest?.scale.toArray();
        info.camera = this.cameraRig.camera.position.toArray().map((v) => +v.toFixed(3));
        info.cameraLook = this.cameraRig.getPose();
        if (this.bunny) {
          const mouthWorld = this.mouthWorld();
          info.mouthWorld = mouthWorld.toArray().map((v) => +v.toFixed(3));
          info.mouthLocal = this.bunny.head
            .worldToLocal(mouthWorld.clone())
            .toArray()
            .map((v) => +v.toFixed(3));
        }
        return info;
      },
    };
    return hooks;
  }

  private pointToLocal(point: PointInput): THREE.Vector3 {
    if (!this.bunny) return new THREE.Vector3();
    if (Array.isArray(point)) {
      if (point.length === 3) {
        return this.bunny.model.worldToLocal(new THREE.Vector3(point[0], point[1], point[2]));
      }
      this.raycaster.setFromCamera(new THREE.Vector2(point[0], point[1]), this.cameraRig.camera);
      const hits = this.raycaster.intersectObject(this.bunny.model, true);
      if (hits.length) return this.bunny.model.worldToLocal(hits[0].point.clone());
      const fallback = this.raycaster.ray.at(1.1, new THREE.Vector3());
      return this.bunny.model.worldToLocal(fallback);
    }
    if (point.z !== undefined) {
      return this.bunny.model.worldToLocal(new THREE.Vector3(point.x, point.y, point.z));
    }
    this.raycaster.setFromCamera(new THREE.Vector2(point.x, point.y), this.cameraRig.camera);
    const hits = this.raycaster.intersectObject(this.bunny.model, true);
    if (hits.length) return this.bunny.model.worldToLocal(hits[0].point.clone());
    const fallback = this.raycaster.ray.at(1.1, new THREE.Vector3());
    return this.bunny.model.worldToLocal(fallback);
  }

  private state(): MeltState {
    const bunny = this.bunny;
    const squish = bunny?.getSquish() ?? { x: 1, y: 1 };
    return {
      ready: this.ready,
      started: this.started,
      paused: this.paused,
      time: Math.round(this.time.value * 1000) / 1000,
      contentment: Math.round(this.contentment * 10) / 10,
      meltActive: this.meltActive,
      meltCharge: Math.round(this.meltCharge * 100) / 100,
      eyesClosedWeight: Math.round(this.eyesClosed * 1000) / 1000,
      earDroop: Math.round(this.earDroop * 1000) / 1000,
      squishScaleY: squish.y,
      squishScaleX: squish.x,
      clips: bunny?.getClipState() ?? [],
      reaction: bunny?.reaction ?? null,
      region: this.stroke?.region ?? 'none',
      petting: this.isPetting(),
      moments: { ...this.moments },
      accessories: { ...this.dress },
      heartsAlive: this.hearts.alive,
      camera: this.cameraRig.getPose(),
      render: {
        calls: this.renderer.info.render.calls,
        triangles: this.renderer.info.render.triangles,
      },
      shellLod: bunny?.getShellLod() ?? 0,
    };
  }

  private syncUI(): void {
    const rounded = Math.round(this.contentment);
    if (rounded !== this.displayedContentment) {
      this.displayedContentment = rounded;
      this.ui.setContentment(this.contentment);
    }
    for (const type of FOODS) {
      const remaining = Math.max(0, this.cooldowns[type] - this.time.value);
      this.ui.setCooldown(type, remaining);
    }
  }

  private measureFrames(durationMs: number): Promise<{ avg: number; p95: number; p99: number; max: number; frames: number }> {
    return new Promise((resolve) => {
      this.fpsSample = {
        resolve,
        start: performance.now(),
        duration: durationMs,
        times: [],
        last: performance.now(),
      };
    });
  }

  // ------------------------------------------------------------------ loop

  private animate = (now: number): void => {
    const raw = (now - this.lastFrame) / 1000;
    this.lastFrame = now;
    const dt = Math.min(0.05, Math.max(0, raw));

    this.cameraRig.update(dt);
    if (!this.paused) this.simulate(dt);
    if (this.started) this.syncUI();
    this.render();

    if (this.fpsSample) {
      const sample = this.fpsSample;
      const frameMs = now - sample.last;
      sample.last = now;
      if (frameMs > 0 && frameMs < 1000) sample.times.push(frameMs);
      if (now - sample.start >= sample.duration && sample.times.length > 20) {
        const sorted = [...sample.times].sort((a, b) => a - b);
        const pick = (p: number): number => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
        const avg = sorted.reduce((sum, value) => sum + value, 0) / sorted.length;
        const result = {
          avg: Math.round(avg * 100) / 100,
          p95: Math.round(pick(0.95) * 100) / 100,
          p99: Math.round(pick(0.99) * 100) / 100,
          max: Math.round(sorted[sorted.length - 1] * 100) / 100,
          frames: sorted.length,
        };
        this.fpsSample = null;
        sample.resolve(result);
      }
    }

    requestAnimationFrame(this.animate);
  };

  private render(): void {
    this.renderer.render(this.scene, this.cameraRig.camera);
  }
}

const game = new Game();
game.boot().catch((error) => {
  console.error(error);
  const stage = document.getElementById('overlay-stage');
  if (stage) stage.textContent = 'The bunny could not wake up. Please reload.';
});
