import * as THREE from 'three';
import {
  clearance,
  DIRS,
  type Dir,
  isBlocked,
  Level,
  type State,
  type StepResult,
} from '../../shared/engine';
import {
  boardItem,
  fit,
  instance,
  itemObject,
  ownMaterials,
  skinnedInstance,
} from './assets';
import { disposeSprite, flatLabel, labelSprite } from './labels';

export type Carrier = 'truck' | 'forklift' | 'porter' | 'robot';
const CARRIERS: readonly Carrier[] = ['truck', 'forklift', 'porter', 'robot'];
const carrierFromUrl = (): Carrier => {
  const q = new URLSearchParams(window.location.search).get('carrier');
  return CARRIERS.find((c) => c === q) ?? 'truck';
};
const TRUCK_BED = 0.42;
const TRUCK_BED_Z = -0.2;
import { ease, Tweens } from './tween';
import { buzz, sfx } from './audio';

export const SLOT = 0.36;
const GROUND_H = 0.5;
const WATER_Y = -0.16;

const C = {
  grass: 0x9ccb5b,
  grassAlt: 0x93c253,
  dirt: 0xb47a4a,
  dirtDark: 0x8c5a35,
  water: 0x6ec3e6,
  waterDeep: 0x3fa2cf,
  wood: 0xa8693a,
  woodDark: 0x7a4a26,
  mud: 0x8c6a4f,
  mudDark: 0x6b4e38,
  danger: 0xe5484d,
};

type Callbacks = {
  onTap: (x: number, y: number) => void;
  onSwipe: (d: Dir) => void;
};

type Particle = {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  max: number;
  spin: THREE.Vector3;
  gravity: number;
  fade: boolean;
};

const reducedMotion = () =>
  typeof matchMedia !== 'undefined' &&
  matchMedia('(prefers-reduced-motion: reduce)').matches;

const rand = (seed: number) => {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
};

export class VillageScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  private aspect = 1;
  private badge: THREE.Sprite | null = null;
  private badgeN = 0;
  private camTarget = new THREE.Vector3();
  private shake = 0;
  private tweens = new Tweens();
  private clock = new THREE.Clock();
  private raf = 0;
  private board = new THREE.Group();
  private lv: Level | null = null;
  private donkey = new THREE.Group();
  private donkeyMixer: THREE.AnimationMixer | null = null;
  private donkeyActions = new Map<string, THREE.AnimationAction>();
  private currentAction: THREE.AnimationAction | null = null;
  private back = 0.45;
  private backZ = 0;
  private carrier: Carrier = carrierFromUrl();
  private animAlias: Record<string, string> = {};
  private stackRoot = new THREE.Group();
  private markers: { g: THREE.Group; arrow: THREE.MeshBasicMaterial }[] = [];
  private markersOn = true;
  private gateBeams = new Map<string, THREE.MeshStandardMaterial>();
  private riskyGates = new Set<string>();
  private markerCost: THREE.Sprite[] = [];
  private lastHint: State | null = null;
  private ring = new THREE.Mesh(
    new THREE.RingGeometry(0.34, 0.46, 40),
    new THREE.MeshBasicMaterial({
      color: 0xffc94a,
      transparent: true,
      opacity: 0.9,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    })
  );
  private stackObjs: THREE.Group[] = [];
  private itemObjs = new Map<number, THREE.Group>();
  private birdObjs = new Map<
    number,
    { g: THREE.Group; mixer: THREE.AnimationMixer | null }
  >();
  private honkTags = new Map<number, THREE.Sprite>();
  private mixers: THREE.AnimationMixer[] = [];
  private water: THREE.Mesh[] = [];
  private bobbers: { o: THREE.Object3D; base: number; phase: number }[] = [];
  private particles: Particle[] = [];
  private danger = new Set<number>();
  private gateSigns = new Map<string, THREE.Sprite>();
  private lean = 0;
  private leanVel = 0;
  private sun: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private pointer: { x: number; y: number; id: number } | null = null;
  private cb: Callbacks;
  private canvas: HTMLCanvasElement;
  private ro: ResizeObserver;
  private disposed = false;
  private stackPeak = 0;

  constructor(canvas: HTMLCanvasElement, cb: Callbacks) {
    this.canvas = canvas;
    this.cb = cb;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.hemi = new THREE.HemisphereLight(0xfff6e5, 0x7fae4e, 1.6);
    this.sun = new THREE.DirectionalLight(0xfff0d0, 2.4);
    this.sun.position.set(-4, 10, 6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.02;
    this.sun.shadow.radius = 3;
    this.scene.add(
      this.hemi,
      this.sun,
      this.sun.target,
      this.board,
      this.donkey,
      this.stackRoot
    );
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.renderOrder = 5;
    this.scene.add(this.ring);
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.3);
    shape.lineTo(0.2, 0.06);
    shape.lineTo(0.08, 0.06);
    shape.lineTo(0.08, -0.22);
    shape.lineTo(-0.08, -0.22);
    shape.lineTo(-0.08, 0.06);
    shape.lineTo(-0.2, 0.06);
    shape.closePath();
    const arrowGeo = new THREE.ShapeGeometry(shape);
    const discGeo = new THREE.CircleGeometry(0.3, 32);
    for (let i = 0; i < 4; i++) {
      const g = new THREE.Group();
      const disc = new THREE.Mesh(
        discGeo,
        new THREE.MeshBasicMaterial({
          color: 0xfff6e5,
          transparent: true,
          opacity: 0.85,
        })
      );
      const arrow = new THREE.MeshBasicMaterial({
        color: 0x2f7d32,
        transparent: true,
      });
      const a = new THREE.Mesh(arrowGeo, arrow);
      a.position.z = 0.005;
      a.scale.setScalar(0.85);
      disc.renderOrder = 6;
      a.renderOrder = 7;
      const flat = new THREE.Group();
      flat.rotation.x = -Math.PI / 2;
      flat.add(disc, a);
      g.add(flat);
      const cost = labelSprite('-2 steps', 0.2, {
        bg: '#8A5A2B',
        fg: '#FFF6E5',
        font: 56,
      });
      cost.position.set(0, 0.32, 0);
      cost.renderOrder = 12;
      g.add(cost);
      this.markerCost.push(cost);
      g.visible = false;
      this.scene.add(g);
      this.markers.push({ g, arrow });
    }
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas);
    canvas.addEventListener('pointerdown', this.onDown);
    canvas.addEventListener('pointerup', this.onUp);
    canvas.addEventListener('pointercancel', this.onCancel);
    this.resize();
    this.loop();
  }

  // ---------- input ----------
  private onDown = (e: PointerEvent) => {
    this.pointer = { x: e.clientX, y: e.clientY, id: e.pointerId };
  };
  private onCancel = () => {
    this.pointer = null;
  };
  private onUp = (e: PointerEvent) => {
    const p = this.pointer;
    this.pointer = null;
    if (!p || p.id !== e.pointerId) return;
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) >= 24) {
      this.cb.onSwipe(
        Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'R' : 'L') : dy > 0 ? 'D' : 'U'
      );
      return;
    }
    const r = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - r.left) / r.width) * 2 - 1,
      -((e.clientY - r.top) / r.height) * 2 + 1
    );
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    const hit = new THREE.Vector3();
    if (
      ray.ray.intersectPlane(
        new THREE.Plane(new THREE.Vector3(0, 1, 0), 0),
        hit
      ) &&
      this.lv
    ) {
      const t = this.toTile(hit);
      if (t) this.cb.onTap(t[0], t[1]);
    }
  };

  // ---------- coordinates ----------
  private wx(x: number) {
    return x - ((this.lv?.W ?? 1) - 1) / 2;
  }
  private wz(y: number) {
    return y - ((this.lv?.H ?? 1) - 1) / 2;
  }
  private toTile(v: THREE.Vector3): [number, number] | null {
    if (!this.lv) return null;
    const x = Math.round(v.x + (this.lv.W - 1) / 2);
    const y = Math.round(v.z + (this.lv.H - 1) / 2);
    return x >= 0 && y >= 0 && x < this.lv.W && y < this.lv.H ? [x, y] : null;
  }

  // ---------- layout ----------
  private resize() {
    const w = this.canvas.clientWidth || 1;
    const h = this.canvas.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.aspect = w / h;
    this.frame();
  }

  private frame() {
    const lv = this.lv;
    const hw = (lv?.W ?? 5) / 2 + 0.12;
    const hd = (lv?.H ?? 5) / 2 + 0.12;
    const top = Math.max(3, this.stackPeak + 1) * SLOT + this.back + 0.3;
    const pts: THREE.Vector3[] = [];
    for (const x of [-hw, hw])
      for (const z of [-hd, hd])
        for (const y of [-GROUND_H, z < 0 ? top : 0.4])
          pts.push(new THREE.Vector3(x, y, z));
    const cam = this.camera;
    // semi-3D: a fixed tilt with no perspective, so every tile is the same size
    const dir = new THREE.Vector3(0, 1.7, 1).normalize();
    const dist = 30;
    cam.position.copy(dir).multiplyScalar(dist);
    cam.lookAt(0, 0, 0);
    cam.updateMatrixWorld(true);
    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = Infinity;
    let y1 = -Infinity;
    const p = new THREE.Vector3();
    for (const q of pts) {
      p.copy(q).applyMatrix4(cam.matrixWorldInverse);
      x0 = Math.min(x0, p.x);
      x1 = Math.max(x1, p.x);
      y0 = Math.min(y0, p.y);
      y1 = Math.max(y1, p.y);
    }
    let halfW = (x1 - x0) / 2 / 0.98;
    let halfH = (y1 - y0) / 2 / 0.97;
    if (halfW / halfH > this.aspect) halfH = halfW / this.aspect;
    else halfW = halfH * this.aspect;
    const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
    const target = new THREE.Vector3()
      .addScaledVector(right, (x0 + x1) / 2)
      .addScaledVector(up, (y0 + y1) / 2);
    this.camTarget.copy(target);
    cam.position.copy(target).addScaledVector(dir, dist);
    cam.lookAt(target);
    cam.left = -halfW;
    cam.right = halfW;
    cam.top = halfH;
    cam.bottom = -halfH;
    cam.updateProjectionMatrix();
  }

  // ---------- level build ----------
  async setLevel(lv: Level, state: State): Promise<void> {
    this.clearBoard();
    this.lv = lv;
    this.stackPeak = 0;
    const tasks: Promise<unknown>[] = [];
    const r = rand(
      lv.spec.id.split('').reduce((a, c) => a * 31 + c.charCodeAt(0), 7)
    );
    const grassTop = (alt: boolean) =>
      new THREE.MeshStandardMaterial({
        color: alt ? C.grassAlt : C.grass,
        roughness: 1,
      });
    const side = new THREE.MeshStandardMaterial({
      color: C.dirt,
      roughness: 1,
    });
    const bottom = new THREE.MeshStandardMaterial({
      color: C.dirtDark,
      roughness: 1,
    });
    const tops = [grassTop(false), grassTop(true)];
    const fieldTop = new THREE.MeshStandardMaterial({
      color: 0x7fa84c,
      roughness: 1,
    });
    const M = 4;
    for (let y = -M - 6; y < lv.H + M + 4; y++) {
      for (let x = -M; x < lv.W + M; x++) {
        const inside = x >= 0 && y >= 0 && x < lv.W && y < lv.H;
        const t = inside ? lv.tile(x, y) : 'edge';
        const river = t === '~' || /^B\d$/.test(t);
        const h = river ? GROUND_H - 0.28 : GROUND_H;
        const geo = new THREE.BoxGeometry(1, h, 1);
        const top = inside ? (tops[(x + y) & 1] ?? side) : fieldTop;
        const mesh = new THREE.Mesh(geo, [
          side,
          side,
          river ? bottom : top,
          bottom,
          side,
          side,
        ]);
        mesh.position.set(this.wx(x), -GROUND_H + h / 2, this.wz(y));
        mesh.receiveShadow = true;
        if (!inside) mesh.position.y -= 0.14;
        this.board.add(mesh);
        if (river) this.addWater(x, y);
        if (inside) tasks.push(this.addTile(x, y, t, lv, r));
      }
    }
    tasks.push(this.buildDonkey());
    await Promise.all(tasks);
    await this.snap(state);
    this.frame();
  }

  private clearBoard() {
    this.tweens.finishAll();
    for (const p of this.particles) this.scene.remove(p.mesh);
    this.particles = [];
    this.board.traverse((o) => {
      if (o instanceof THREE.Sprite) disposeSprite(o);
    });
    this.board.clear();
    this.stackRoot.clear();
    this.stackObjs = [];
    this.itemObjs.clear();
    this.birdObjs.clear();
    this.honkTags.clear();
    this.gateSigns.clear();
    this.gateBeams.clear();
    this.riskyGates.clear();
    this.mixers = [];
    this.water = [];
    this.bobbers = [];
  }

  private addWater(x: number, y: number) {
    const geo = new THREE.PlaneGeometry(1.001, 1.001, 4, 4);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({
      color: C.water,
      roughness: 0.25,
      metalness: 0.05,
      transparent: true,
      opacity: 0.92,
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(this.wx(x), WATER_Y, this.wz(y));
    m.receiveShadow = true;
    m.userData.base = Float32Array.from(geo.attributes.position?.array ?? []);
    this.board.add(m);
    this.water.push(m);
  }

  private walkable(x: number, y: number) {
    const lv = this.lv;
    if (!lv || x < 0 || y < 0 || x >= lv.W || y >= lv.H) return false;
    return !isBlocked(lv.tile(x, y));
  }

  private async addTile(
    x: number,
    y: number,
    t: string,
    lv: Level,
    r: () => number
  ) {
    const px = this.wx(x);
    const pz = this.wz(y);
    if (t === '#') return this.addHouse(px, pz, r);
    if (t === 'H') return this.addHome(px, pz);
    if (t === 'M') return this.addMud(px, pz, r);
    if (t === 'K') return this.addBird(x, y, px, pz, lv);
    const c = clearance(t);
    if (c !== null) return this.addGate(x, y, px, pz, t, c);
    const it = lv.itemAt.get(`${x},${y}`);
    if (it) {
      const value = lv.value(it.id);
      const star = value >= 4;
      const pedestal = new THREE.Mesh(
        new THREE.CylinderGeometry(0.4, 0.44, 0.06, 28),
        new THREE.MeshStandardMaterial({
          color: star ? 0xffd66b : 0xf1e2bf,
          roughness: 0.9,
        })
      );
      pedestal.position.set(0, -0.03, 0);
      pedestal.receiveShadow = true;
      const g = new THREE.Group();
      g.add(pedestal);
      const obj = await boardItem(it.id, value);
      obj.userData.mats = ownMaterials(obj);
      g.add(obj);
      g.position.set(px, 0.06, pz);
      g.userData.spin = (r() - 0.5) * 0.6;
      const top = obj.userData.top;
      const itemTop = typeof top === 'number' ? top : 0.6;
      const coin = labelSprite(String(value), star ? 0.36 : 0.28, {
        bg: star ? '#FFC94A' : '#FFF6E5',
        border: star ? '#7A4B00' : '#3B2F2A',
        round: true,
        font: 70,
      });
      coin.position.set(0, itemTop + 0.2, 0);
      g.add(coin);
      g.userData.coin = coin;
      if (lv.spec.rules.gooseOnTop && it.id !== 'goose') {
        const tag = labelSprite('honk!', 0.2, { bg: '#FFF6E5', font: 56 });
        tag.position.set(0.25, itemTop + 0.44, 0);
        tag.visible = false;
        g.add(tag);
        this.honkTags.set(it.bit, tag);
      }
      this.board.add(g);
      this.itemObjs.set(it.bit, g);
      this.bobbers.push({ o: g, base: 0.05, phase: r() * 6 });
      return;
    }
  }

  private async addHouse(px: number, pz: number, r: () => number) {
    const house = new THREE.Group();
    const wallName = r() < 0.5 ? 'town-wall-wood' : 'town-wall';
    const walls = await Promise.all([0, 1, 2, 3].map(() => instance(wallName)));
    walls.forEach((w, i) => {
      w.rotation.y = (i * Math.PI) / 2;
      house.add(w);
    });
    const roof = await instance(
      r() < 0.6 ? 'town-roof-gable' : 'town-roof-point'
    );
    roof.position.y = 1;
    if (r() < 0.5) roof.rotation.y = Math.PI / 2;
    house.add(roof);
    if (r() < 0.6) {
      const ch = await instance('town-chimney');
      ch.position.set(-0.55, 0.9, 0);
      ch.scale.setScalar(0.8);
      house.add(ch);
    }
    house.scale.setScalar(0.82);
    house.position.set(px, 0, pz);
    house.rotation.y = Math.floor(r() * 4) * (Math.PI / 2);
    this.board.add(house);
  }

  private addHome(px: number, pz: number) {
    const mat = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.04, 0.9),
      new THREE.MeshStandardMaterial({ color: 0xf3d27a, roughness: 1 })
    );
    mat.position.set(px, 0.02, pz);
    mat.receiveShadow = true;
    this.board.add(mat);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.38, 0.45, 4, 1),
      new THREE.MeshStandardMaterial({ color: 0xd9534f, roughness: 0.8 })
    );
    ring.rotation.set(-Math.PI / 2, 0, Math.PI / 4);
    ring.position.set(px, 0.045, pz);
    this.board.add(ring);
    const word = flatLabel('HOME', 0.24, { bg: '#FFF6E5', font: 64 });
    word.position.set(px, 0.05, pz + 0.24);
    this.board.add(word);
    // a low red gate at the back edge of the home tile: walk through it to get home
    const gateMat = new THREE.MeshStandardMaterial({
      color: 0xc8453f,
      roughness: 0.8,
    });
    const gate = new THREE.Group();
    const postGeo = new THREE.BoxGeometry(0.08, 0.5, 0.08);
    for (const sx of [-1, 1]) {
      const post = new THREE.Mesh(postGeo, gateMat);
      post.position.set(sx * 0.4, 0.25, 0);
      post.castShadow = true;
      gate.add(post);
    }
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.08, 0.1), gateMat);
    top.position.y = 0.52;
    top.castShadow = true;
    gate.add(top);
    const roofGeo = new THREE.CylinderGeometry(0.07, 0.07, 1.04, 3);
    roofGeo.rotateZ(Math.PI / 2);
    const cap = new THREE.Mesh(
      roofGeo,
      new THREE.MeshStandardMaterial({ color: 0x7a3b2a, roughness: 0.8 })
    );
    cap.position.y = 0.6;
    gate.add(cap);
    gate.position.set(px, 0, pz - 0.4);
    this.board.add(gate);
  }

  private async addMud(px: number, pz: number, r: () => number) {
    const g = new THREE.Group();
    const shape = new THREE.Mesh(
      new THREE.CircleGeometry(0.44, 18),
      new THREE.MeshStandardMaterial({ color: C.mud, roughness: 0.6 })
    );
    shape.rotation.x = -Math.PI / 2;
    shape.scale.set(1, 0.85 + r() * 0.15, 1);
    shape.position.y = 0.012;
    shape.receiveShadow = true;
    g.add(shape);
    for (let i = 0; i < 4; i++) {
      const blob = new THREE.Mesh(
        new THREE.SphereGeometry(0.07 + r() * 0.06, 10, 6),
        new THREE.MeshStandardMaterial({ color: C.mudDark, roughness: 0.4 })
      );
      blob.scale.y = 0.35;
      blob.position.set((r() - 0.5) * 0.55, 0.02, (r() - 0.5) * 0.55);
      g.add(blob);
    }
    const cost = flatLabel('x2', 0.3, {
      bg: '#FFF6E5',
      border: '#5A3B22',
      fg: '#5A3B22',
      font: 64,
    });
    cost.position.set(0, 0.07, 0.18);
    g.add(cost);
    g.position.set(px, 0, pz);
    this.board.add(g);
  }

  private async addBird(
    x: number,
    y: number,
    px: number,
    pz: number,
    lv: Level
  ) {
    const stump = fit(await instance('stump_round'), {});
    stump.scale.setScalar(1.3);
    stump.position.set(px, 0, pz - 0.18);
    this.board.add(stump);
    const bird = await skinnedInstance('pigeon');
    const g = fit(bird.root, { height: 0.34 });
    g.position.set(px, 0.27, pz - 0.18);
    g.rotation.y = 0.4;
    const mixer = new THREE.AnimationMixer(bird.root);
    const idle = bird.animations.find((a) => a.name.endsWith('|Idle'));
    if (idle) mixer.clipAction(idle).play();
    this.mixers.push(mixer);
    g.userData.clips = bird.animations;
    g.userData.home = g.position.clone();
    this.board.add(g);
    const b = lv.birdAt.get(`${x},${y}`);
    if (b !== undefined) this.birdObjs.set(b, { g, mixer });
  }

  private async addGate(
    x: number,
    y: number,
    px: number,
    pz: number,
    t: string,
    c: number
  ) {
    const bridge = t.startsWith('B');
    const travelX =
      this.walkable(x - 1, y) &&
      this.walkable(x + 1, y) &&
      !(this.walkable(x, y - 1) && this.walkable(x, y + 1));
    const g = new THREE.Group();
    if (bridge) {
      const plank = new THREE.BoxGeometry(0.86, 0.06, 0.15);
      const tones = [0xb7814f, 0xa87346, 0xc28c58];
      for (let i = 0; i < 6; i++) {
        const m = new THREE.Mesh(
          plank,
          new THREE.MeshStandardMaterial({
            color: tones[i % 3] ?? C.wood,
            roughness: 0.9,
          })
        );
        m.position.set((i % 2) * 0.03 - 0.015, -0.03, -0.425 + i * 0.17);
        m.castShadow = true;
        m.receiveShadow = true;
        g.add(m);
      }
      const railMat = new THREE.MeshStandardMaterial({
        color: 0x7a5232,
        roughness: 0.9,
      });
      for (const sx of [-1, 1]) {
        const rail = new THREE.Mesh(
          new THREE.BoxGeometry(0.06, 0.08, 1.02),
          railMat
        );
        rail.position.set(sx * 0.4, -0.08, 0);
        g.add(rail);
      }
    } else {
      const path = new THREE.Mesh(
        new THREE.CircleGeometry(0.42, 20),
        new THREE.MeshStandardMaterial({ color: 0xe8d3a2, roughness: 1 })
      );
      path.rotation.x = -Math.PI / 2;
      path.position.y = 0.01;
      g.add(path);
    }
    const beamY = this.back + c * SLOT + (bridge ? 0 : 0);
    const woodMat = new THREE.MeshStandardMaterial({
      color: bridge ? C.wood : 0x6d4a2e,
      roughness: 0.9,
    });
    const base = bridge ? WATER_Y : 0;
    const postGeo = new THREE.BoxGeometry(0.1, beamY + 0.12 - base, 0.1);
    for (const s of [-1, 1]) {
      const post = new THREE.Mesh(postGeo, woodMat);
      post.position.set(s * 0.47, base + (beamY + 0.12 - base) / 2, 0);
      post.castShadow = true;
      g.add(post);
    }
    const beamMat = woodMat.clone();
    this.gateBeams.set(`${x},${y}`, beamMat);
    const beam = new THREE.Mesh(
      new THREE.BoxGeometry(1.08, 0.12, 0.16),
      beamMat
    );
    beam.position.set(0, beamY + 0.06, 0);
    beam.castShadow = true;
    g.add(beam);
    g.userData.beam = beam;
    if (!bridge) {
      const leaves = fit(await instance('plant_bush'), {});
      leaves.scale.set(2.2, 1.2, 1.6);
      leaves.position.set(0.15, beamY + 0.1, 0);
      g.add(leaves);
    }
    const sign = labelSprite(`max ${c} tall`, 0.3, { bg: '#FFF6E5', font: 64 });
    sign.position.set(0, beamY + 0.32, 0);
    g.add(sign);
    this.gateSigns.set(`${x},${y}`, sign);
    g.position.set(px, 0, pz);
    if (travelX) g.rotation.y = Math.PI / 2;
    this.board.add(g);
  }

  private async buildDonkey() {
    this.donkey.clear();
    this.donkeyMixer = null;
    this.donkeyActions.clear();
    this.currentAction = null;
    this.animAlias = {};
    this.backZ = 0;
    const kind = this.carrier;
    if (kind === 'truck') return this.buildTruck();
    if (kind === 'forklift') return this.buildForklift();
    if (kind === 'porter' || kind === 'robot') return this.buildWalker(kind);
    const d = await skinnedInstance('donkey');
    const coat: Record<string, number> = {
      Main: 0x9a8574,
      Main_Light: 0xeadfce,
      Main_Dark: 0x5a4334,
      Hair: 0x4a3426,
      Muzzle: 0xd8c2ad,
      Hooves: 0x3b2f2a,
    };
    d.root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const list = Array.isArray(o.material) ? o.material : [o.material];
      const mats = list.map((m) => {
        const c = m.clone();
        const hex = coat[c.name];
        if (hex !== undefined && c instanceof THREE.MeshStandardMaterial) {
          c.color.setHex(hex);
          c.roughness = 0.85;
        }
        return c;
      });
      o.material = Array.isArray(o.material) ? mats : (mats[0] ?? o.material);
    });
    const f = fit(d.root, { depth: 1.1 });
    const size = f.userData.size;
    const h = size instanceof THREE.Vector3 ? size.y : 0.7;
    this.back = h * 0.62;
    this.donkey.add(f);
    const blanket = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.03, 0.3),
      new THREE.MeshStandardMaterial({ color: 0xd9534f, roughness: 0.9 })
    );
    blanket.position.set(0, this.back - 0.01, -0.02);
    blanket.castShadow = true;
    this.donkey.add(blanket);
    this.donkeyMixer = new THREE.AnimationMixer(d.root);
    this.donkeyActions.clear();
    for (const clip of d.animations) {
      if (clip.name.includes('|')) continue;
      this.donkeyActions.set(clip.name, this.donkeyMixer.clipAction(clip));
    }
    this.playAnim('Idle');
  }

  private async buildTruck() {
    const t = fit(await instance('truck'), { depth: 1.12 });
    const size = t.userData.size;
    const h = size instanceof THREE.Vector3 ? size.y : 0.5;
    this.donkey.add(t);
    this.back = h * TRUCK_BED;
    this.backZ = TRUCK_BED_Z;
  }

  private buildForklift() {
    const mat = (color: number) =>
      new THREE.MeshStandardMaterial({ color, roughness: 0.8 });
    const yellow = mat(0xf2b632);
    const dark = mat(0x3d3a40);
    const steel = mat(0xa7adb5);
    const g = new THREE.Group();
    const box = (
      m: THREE.Material,
      w: number,
      h: number,
      d: number,
      x: number,
      y: number,
      z: number
    ) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      b.position.set(x, y, z);
      b.castShadow = true;
      b.receiveShadow = true;
      g.add(b);
    };
    box(yellow, 0.46, 0.24, 0.5, 0, 0.2, -0.06);
    box(dark, 0.48, 0.2, 0.14, 0, 0.18, -0.36);
    box(dark, 0.2, 0.08, 0.18, 0, 0.36, -0.1);
    box(dark, 0.18, 0.2, 0.05, 0, 0.46, -0.2);
    for (const x of [-0.2, 0.2])
      for (const z of [0.1, -0.28]) box(dark, 0.03, 0.36, 0.03, x, 0.5, z);
    box(yellow, 0.46, 0.04, 0.44, 0, 0.69, -0.09);
    for (const x of [-0.15, 0.15]) box(dark, 0.045, 0.95, 0.05, x, 0.5, 0.22);
    box(dark, 0.36, 0.04, 0.05, 0, 0.96, 0.22);
    box(steel, 0.36, 0.16, 0.03, 0, 0.14, 0.26);
    for (const x of [-0.11, 0.11]) box(steel, 0.06, 0.03, 0.4, x, 0.05, 0.46);
    const wheel = new THREE.CylinderGeometry(0.1, 0.1, 0.08, 18);
    wheel.rotateZ(Math.PI / 2);
    for (const x of [-0.25, 0.25])
      for (const z of [0.1, -0.26]) {
        const w = new THREE.Mesh(wheel, mat(0x242326));
        w.position.set(x, 0.1, z);
        w.castShadow = true;
        g.add(w);
      }
    this.donkey.add(g);
    this.back = 0.07;
    this.backZ = 0.46;
  }

  private async buildWalker(kind: 'porter' | 'robot') {
    const d = await skinnedInstance(kind);
    const f = fit(d.root, { height: 0.8 });
    const size = f.userData.size;
    const h = size instanceof THREE.Vector3 ? size.y : 0.8;
    this.donkey.add(f);
    if (kind === 'porter') {
      // a wooden carrying frame on his back, crates ride on its shelf above his head
      const wood = new THREE.MeshStandardMaterial({
        color: 0x9a6a3c,
        roughness: 0.9,
      });
      for (const x of [-0.13, 0.13]) {
        const pole = new THREE.Mesh(
          new THREE.BoxGeometry(0.035, h * 0.75, 0.035),
          wood
        );
        pole.position.set(x, h * 0.6, -0.17);
        pole.castShadow = true;
        this.donkey.add(pole);
      }
      const shelf = new THREE.Mesh(
        new THREE.BoxGeometry(0.4, 0.035, 0.36),
        wood
      );
      shelf.position.set(0, h * 0.98, -0.1);
      shelf.castShadow = true;
      this.donkey.add(shelf);
      this.back = h * 0.98 + 0.02;
      this.backZ = -0.1;
    } else {
      const tray = new THREE.Mesh(
        new THREE.CylinderGeometry(0.2, 0.2, 0.03, 24),
        new THREE.MeshStandardMaterial({ color: 0x5c6b7a, roughness: 0.6 })
      );
      tray.position.y = h + 0.015;
      tray.castShadow = true;
      this.donkey.add(tray);
      this.back = h + 0.03;
    }
    this.donkeyMixer = new THREE.AnimationMixer(d.root);
    for (const clip of d.animations)
      this.donkeyActions.set(clip.name, this.donkeyMixer.clipAction(clip));
    this.animAlias = {
      Idle: 'idle',
      Walk: 'walk',
      Idle_Headlow: 'idle',
      Idle_HitReact_Left: 'emote-no',
      Jump_toIdle: 'jump',
    };
    this.playAnim('Idle');
  }

  private playAnim(name: string, once = false, fade = 0.15) {
    const a = this.donkeyActions.get(this.animAlias[name] ?? name);
    if (!a || a === this.currentAction) return;
    a.reset();
    a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
    a.clampWhenFinished = once;
    a.fadeIn(fade).play();
    this.currentAction?.fadeOut(fade);
    this.currentAction = a;
  }

  // ---------- state sync ----------
  async snap(s: State) {
    const lv = this.lv;
    if (!lv) return;
    this.tweens.finishAll();
    this.donkey.position.set(this.wx(s.x), 0, this.wz(s.y));
    for (const [bit, g] of this.itemObjs) {
      const here = ((s.itemsLeft >> bit) & 1) === 1;
      g.visible = here;
      g.scale.setScalar(1);
    }
    for (const [b, o] of this.birdObjs) {
      o.g.visible = ((s.birdsLeft >> b) & 1) === 1;
      const home = o.g.userData.home;
      if (home instanceof THREE.Vector3) o.g.position.copy(home);
    }
    await this.rebuildStack(s.stack);
    this.playAnim(s.over === 'sunset' ? 'Idle_Headlow' : 'Idle');
    this.updateHints(s);
  }

  private async rebuildStack(stack: readonly string[]) {
    this.stackRoot.clear();
    this.stackObjs = await Promise.all(
      stack.map((id) => this.makeStackItem(id))
    );
    this.stackObjs.forEach((o) => this.stackRoot.add(o));
    this.layoutStack();
    this.stackPeak = Math.max(this.stackPeak, stack.length);
  }

  private async makeStackItem(id: string): Promise<THREE.Group> {
    const g = new THREE.Group();
    const obj = await itemObject(id, SLOT * 0.97, this.lv?.value(id));
    const mats = ownMaterials(obj);
    g.add(obj);
    g.userData.id = id;
    g.userData.mats = mats;
    let seed = 0;
    for (const ch of id) seed = seed * 31 + ch.charCodeAt(0);
    g.userData.jx = ((seed % 7) - 3) * 0.008;
    g.userData.tilt = (((seed >> 3) % 9) - 4) * 0.012;
    return g;
  }

  private layoutStack() {
    this.stackObjs.forEach((o, i) => {
      const jx = typeof o.userData.jx === 'number' ? o.userData.jx : 0;
      const tilt = typeof o.userData.tilt === 'number' ? o.userData.tilt : 0;
      const sway = this.lean * (i + 1);
      o.position.set(
        jx + Math.sin(sway) * SLOT * i * 0.5,
        this.back + i * SLOT,
        this.backZ
      );
      o.rotation.set(0, tilt * 4, tilt + sway * 0.6);
    });
  }

  private stackTopY() {
    return this.back + this.stackObjs.length * SLOT;
  }

  /** Red outline on items a neighbouring clearance would knock off, honk tags on Goose Day. */
  /** Show or hide the tappable move arrows (hidden during tutorials, cards and animations). */
  setMarkers(on: boolean) {
    this.markersOn = on;
    if (this.lastHint) this.updateHints(this.lastHint);
    else for (const m of this.markers) m.g.visible = false;
  }

  updateHints(s: State) {
    const lv = this.lv;
    if (!lv) return;
    this.lastHint = s;
    const n = s.over ? 0 : s.stack.length;
    if (n !== this.badgeN || !this.badge !== !n) {
      if (this.badge) {
        this.scene.remove(this.badge);
        disposeSprite(this.badge);
      }
      this.badge = n
        ? labelSprite(`${n} tall`, 0.3, {
            bg: '#3B2F2A',
            fg: '#FFF6E5',
            border: '#3B2F2A',
            font: 60,
          })
        : null;
      if (this.badge) {
        this.badge.renderOrder = 10;
        this.scene.add(this.badge);
      }
      this.badgeN = n;
    }
    this.riskyGates.clear();
    if (!s.over)
      for (const [dx, dy] of Object.values(DIRS)) {
        const c = clearance(lv.tile(s.x + dx, s.y + dy));
        if (c !== null && s.stack.length > c)
          this.riskyGates.add(`${s.x + dx},${s.y + dy}`);
      }
    const dirs: [Dir, number][] = [
      ['U', 0],
      ['L', Math.PI / 2],
      ['D', Math.PI],
      ['R', -Math.PI / 2],
    ];
    dirs.forEach(([d, rot], i) => {
      const m = this.markers[i];
      if (!m) return;
      const [dx, dy] = DIRS[d];
      const nx = s.x + dx;
      const ny = s.y + dy;
      const t = lv.tile(nx, ny);
      const inside = nx >= 0 && ny >= 0 && nx < lv.W && ny < lv.H;
      const cost = t === 'M' ? 2 : 1;
      const ok =
        this.markersOn &&
        inside &&
        !s.over &&
        !isBlocked(t) &&
        s.daylight >= cost;
      m.g.visible = ok;
      if (!ok) return;
      const c = clearance(t);
      const bird = lv.birdAt.get(`${nx},${ny}`);
      const risky =
        (c !== null && s.stack.length > c) ||
        (bird !== undefined &&
          ((s.birdsLeft >> bird) & 1) === 1 &&
          s.stack.length > 0);
      m.arrow.color.setHex(risky ? C.danger : t === 'M' ? 0x8a5a2b : 0x2f7d32);
      m.g.position.set(
        this.wx(nx),
        /^B\d$/.test(t) ? WATER_Y + 0.2 : 0.07,
        this.wz(ny)
      );
      m.g.rotation.y = rot;
      const tag = this.markerCost[i];
      if (tag) tag.visible = t === 'M';
    });
    this.danger.clear();
    for (const sign of this.gateSigns.values())
      sign.material.color.set(0xffffff);
    for (const d of Object.keys(DIRS)) {
      const v =
        d === 'U' || d === 'D' || d === 'L' || d === 'R' ? DIRS[d] : null;
      if (!v) continue;
      const nx = s.x + v[0];
      const ny = s.y + v[1];
      if (nx < 0 || ny < 0 || nx >= lv.W || ny >= lv.H) continue;
      const c = clearance(lv.tile(nx, ny));
      if (c !== null && s.stack.length > c && !s.over) {
        for (let i = c; i < s.stack.length; i++) this.danger.add(i);
        this.gateSigns.get(`${nx},${ny}`)?.material.color.set(0xff8a8a);
      }
    }
    const gooseTop =
      lv.spec.rules.gooseOnTop && s.stack[s.stack.length - 1] === 'goose';
    for (const [bit, tag] of this.honkTags)
      tag.visible = gooseTop && ((s.itemsLeft >> bit) & 1) === 1;
  }

  // ---------- animation of one step ----------
  async play(prev: State, res: StepResult): Promise<void> {
    for (const m of this.markers) m.g.visible = false;
    const lv = this.lv;
    if (!lv) return;
    this.tweens.finishAll();
    const s = res.state;
    const from = new THREE.Vector3(this.wx(prev.x), 0, this.wz(prev.y));
    const to = new THREE.Vector3(this.wx(s.x), 0, this.wz(s.y));
    const mud = res.events.some((e) => e.t === 'mud');
    const dur = mud ? 260 : 150;
    const dx = s.x - prev.x;
    const dz = s.y - prev.y;
    const targetYaw = Math.atan2(dx, dz);
    const startYaw = this.donkey.rotation.y;
    let dy = targetYaw - startYaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    this.playAnim('Walk', false, 0.08);
    sfx.step();
    this.puff(from, 0xf3ead8, 4);
    this.leanVel -= 2.2;
    const bonk = res.events.find((e) => e.t === 'bonk');
    const hop = this.tweens.add(dur, (t) => {
      this.donkey.position.lerpVectors(from, to, t);
      this.donkey.position.y =
        Math.sin(t * Math.PI) * (mud ? 0.03 : 0.08) - (mud ? t * 0.03 : 0);
      this.donkey.rotation.y = startYaw + dy * Math.min(1, t * 2);
    });
    if (bonk && bonk.t === 'bonk') {
      await this.tweens.wait(dur * 0.45);
      await this.knockOff(
        bonk.clearance,
        to,
        lv.tile(s.x, s.y).startsWith('B')
      );
    }
    await hop;
    if (mud) {
      sfx.mud();
      this.puff(to, C.mudDark, 8, 0.6);
    }
    for (const e of res.events) {
      if (e.t === 'bird') await this.birdSteal(e.bird);
      else if (e.t === 'pick') await this.pickup(prev, s, e.item);
      else if (e.t === 'honk') await this.honk(s);
    }
    this.stackPeak = Math.max(this.stackPeak, s.stack.length);
    const home = res.events.find((e) => e.t === 'home');
    if (home) {
      this.playAnim('Jump_toIdle', true);
      sfx.home();
      buzz([20, 40, 20]);
      await this.celebrate();
    } else if (s.over === 'sunset') {
      this.playAnim('Idle_Headlow');
      sfx.sunset();
    } else this.playAnim('Idle', false, 0.2);
    this.updateHints(s);
  }

  bump(d: Dir) {
    const [dx, dz] = DIRS[d];
    const base = this.donkey.position.clone();
    sfx.thunk();
    void this.tweens.add(150, (t) => {
      const k = Math.sin(t * Math.PI) * 0.12;
      this.donkey.position.set(base.x + dx * k, base.y, base.z + dz * k);
    });
  }

  private async knockOff(c: number, at: THREE.Vector3, overWater: boolean) {
    const lost = this.stackObjs.splice(c);
    if (!lost.length) return;
    sfx.bonk();
    buzz(30);
    if (!reducedMotion()) this.shake = 0.12;
    this.playAnim('Idle_HitReact_Left', true, 0.05);
    const back = new THREE.Vector3()
      .subVectors(this.donkey.position, at)
      .normalize();
    await Promise.all(
      lost.map((o, i) => {
        const start = new THREE.Vector3();
        o.getWorldPosition(start);
        this.stackRoot.remove(o);
        this.scene.add(o);
        o.position.copy(start);
        const end = start
          .clone()
          .add(
            new THREE.Vector3(
              back.x * 0.9 + (i - 0.5) * 0.4,
              0,
              back.z * 0.9 + 0.5 + i * 0.2
            )
          );
        end.y = overWater ? WATER_Y : 0;
        const spin =
          (Math.random() < 0.5 ? -1 : 1) *
          (Math.PI * 2 + Math.random() * Math.PI * 2);
        return this.tweens
          .add(
            620 + i * 80,
            (t) => {
              o.position.lerpVectors(start, end, t);
              o.position.y += Math.sin(t * Math.PI) * 0.9;
              o.rotation.z = spin * t;
              o.rotation.x = spin * 0.4 * t;
              if (t > 0.85) o.scale.setScalar(Math.max(0.01, (1 - t) / 0.15));
            },
            ease.linear
          )
          .then(() => {
            this.scene.remove(o);
            if (overWater) {
              sfx.splash();
              this.puff(end, 0xdff4ff, 10, 0.9);
            } else this.puff(end, 0xf3ead8, 6);
          });
      })
    );
  }

  private async pickup(prev: State, s: State, id: string) {
    const lv = this.lv;
    if (!lv) return;
    const it = lv.itemAt.get(`${s.x},${s.y}`);
    const tileObj = it ? this.itemObjs.get(it.bit) : undefined;
    if (tileObj) tileObj.visible = false;
    void prev;
    const obj = await this.makeStackItem(id);
    const idx = this.stackObjs.length;
    this.stackObjs.push(obj);
    this.stackRoot.add(obj);
    sfx.pickup(idx);
    buzz(10);
    const startY = 0.1;
    const endY = this.back + idx * SLOT;
    this.floatText(
      `+${lv.value(id)}`,
      new THREE.Vector3(
        this.donkey.position.x,
        endY + 0.5,
        this.donkey.position.z
      )
    );
    await this.tweens.add(220, (t) => {
      obj.position.y =
        startY + (endY - startY) * t + Math.sin(t * Math.PI) * 0.35;
      obj.scale.setScalar(0.6 + 0.4 * t);
    });
    await this.tweens.add(140, (t) => {
      const sq = Math.sin(t * Math.PI) * 0.18;
      obj.scale.set(1 + sq * 0.5, 1 - sq, 1 + sq * 0.5);
    });
    this.leanVel += 1.4;
    this.frame();
  }

  private async honk(s: State) {
    const lv = this.lv;
    if (!lv) return;
    const it = lv.itemAt.get(`${s.x},${s.y}`);
    const tileObj = it ? this.itemObjs.get(it.bit) : undefined;
    const goose = this.stackObjs[this.stackObjs.length - 1];
    sfx.honk();
    const bubble = labelSprite('HONK!', 0.3, { bg: '#FFFFFF', font: 64 });
    bubble.position.set(
      this.donkey.position.x + 0.3,
      this.stackTopY() + 0.35,
      this.donkey.position.z
    );
    this.scene.add(bubble);
    const gs = goose?.scale.clone() ?? new THREE.Vector3(1, 1, 1);
    const neck = this.tweens.add(
      500,
      (t) => {
        if (goose)
          goose.scale.set(
            gs.x,
            gs.y * (1 + Math.sin(t * Math.PI) * 0.35),
            gs.z
          );
        bubble.scale.multiplyScalar(1);
      },
      ease.linear
    );
    if (tileObj && it) {
      const start = tileObj.position.clone();
      const end = start.clone().add(new THREE.Vector3(0.8, 0, 0.9));
      await this.tweens.add(
        520,
        (t) => {
          tileObj.position.lerpVectors(start, end, t);
          tileObj.position.y = start.y + Math.sin(t * Math.PI) * 1.0;
          tileObj.rotation.z = t * Math.PI * 3;
          if (t > 0.8) tileObj.scale.setScalar(Math.max(0.01, (1 - t) / 0.2));
        },
        ease.linear
      );
      tileObj.visible = false;
      tileObj.position.copy(start);
      tileObj.rotation.z = 0;
      tileObj.scale.setScalar(1);
    }
    await neck;
    this.scene.remove(bubble);
    disposeSprite(bubble);
  }

  private async birdSteal(b: number) {
    const bird = this.birdObjs.get(b);
    const top = this.stackObjs.pop();
    if (!bird) return;
    sfx.bird();
    const clips = bird.g.userData.clips;
    if (Array.isArray(clips)) {
      const jump = clips.find(
        (c) => c instanceof THREE.AnimationClip && c.name.endsWith('|Jump')
      );
      if (jump instanceof THREE.AnimationClip && bird.mixer) {
        bird.mixer.stopAllAction();
        bird.mixer.clipAction(jump).play();
      }
    }
    const start = bird.g.position.clone();
    const grab = new THREE.Vector3(
      this.donkey.position.x,
      this.stackTopY() + 0.25,
      this.donkey.position.z
    );
    await this.tweens.add(300, (t) => {
      bird.g.position.lerpVectors(start, grab, t);
      bird.g.position.y += Math.sin(t * Math.PI) * 0.4;
    });
    let topStart = new THREE.Vector3();
    if (top) {
      top.getWorldPosition(topStart);
      this.stackRoot.remove(top);
      this.scene.add(top);
      top.position.copy(topStart);
    }
    const away = grab.clone().add(new THREE.Vector3(4, 3, -4));
    await this.tweens.add(
      700,
      (t) => {
        bird.g.position.lerpVectors(grab, away, t);
        if (top)
          top.position
            .copy(bird.g.position)
            .add(new THREE.Vector3(0, -0.28, 0));
      },
      ease.inOutQuad
    );
    bird.g.visible = false;
    if (top) this.scene.remove(top);
    topStart = new THREE.Vector3();
    void topStart;
  }

  private async celebrate() {
    const lv = this.lv;
    for (let i = 0; i < this.stackObjs.length; i++) {
      const o = this.stackObjs[i];
      if (!o) continue;
      const y0 = o.position.y;
      void this.tweens.add(
        260,
        (t) => {
          o.position.y = y0 + Math.sin(t * Math.PI) * 0.15;
        },
        ease.linear,
        i * 60
      );
    }
    const farmer = this.board.userData.farmer;
    if (
      farmer &&
      typeof farmer === 'object' &&
      'mixer' in farmer &&
      farmer.mixer instanceof THREE.AnimationMixer &&
      Array.isArray(farmer.clips)
    ) {
      const wave = farmer.clips.find(
        (c: unknown) =>
          c instanceof THREE.AnimationClip && c.name.endsWith('|Wave')
      );
      if (wave instanceof THREE.AnimationClip) {
        farmer.mixer.stopAllAction();
        farmer.mixer.clipAction(wave).play();
      }
    }
    if (lv && !reducedMotion())
      this.confetti(this.donkey.position.clone().setY(this.stackTopY()));
    await this.tweens.wait(500);
  }

  // ---------- effects ----------
  private puff(at: THREE.Vector3, color: number, n: number, spread = 0.35) {
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(0.05 + Math.random() * 0.04, 6, 4),
        new THREE.MeshStandardMaterial({
          color,
          transparent: true,
          opacity: 0.9,
          roughness: 1,
        })
      );
      m.position.copy(at).add(new THREE.Vector3(0, 0.05, 0));
      const a = Math.random() * Math.PI * 2;
      this.particles.push({
        mesh: m,
        vel: new THREE.Vector3(
          Math.cos(a) * spread,
          0.6 + Math.random() * 0.6,
          Math.sin(a) * spread
        ),
        life: 0,
        max: 0.5 + Math.random() * 0.2,
        spin: new THREE.Vector3(),
        gravity: 2.5,
        fade: true,
      });
      this.scene.add(m);
    }
  }

  private confetti(at: THREE.Vector3) {
    const colors = [0xffc94a, 0xd9534f, 0x6ec3e6, 0x9ccb5b, 0xff9f1c, 0xffffff];
    for (let i = 0; i < 60; i++) {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(0.06, 0.1),
        new THREE.MeshStandardMaterial({
          color: colors[i % colors.length] ?? 0xffffff,
          side: THREE.DoubleSide,
          transparent: true,
        })
      );
      m.position.copy(at);
      const a = Math.random() * Math.PI * 2;
      const sp = 0.8 + Math.random() * 1.6;
      this.particles.push({
        mesh: m,
        vel: new THREE.Vector3(
          Math.cos(a) * sp,
          2.4 + Math.random() * 2,
          Math.sin(a) * sp
        ),
        life: 0,
        max: 1.8 + Math.random() * 0.8,
        spin: new THREE.Vector3(
          Math.random() * 10,
          Math.random() * 10,
          Math.random() * 10
        ),
        gravity: 3.2,
        fade: true,
      });
      this.scene.add(m);
    }
  }

  private floatText(text: string, at: THREE.Vector3) {
    const s = labelSprite(text, 0.32, { fg: '#FFC94A', font: 80 });
    s.position.copy(at);
    this.scene.add(s);
    const y0 = at.y;
    void this.tweens
      .add(700, (t) => {
        s.position.y = y0 + t * 0.45;
        s.material.opacity = 1 - Math.max(0, t - 0.5) * 2;
      })
      .then(() => {
        this.scene.remove(s);
        disposeSprite(s);
      });
  }

  /** 1 = full daylight, 0 = sunset. */
  setDaylight(f: number) {
    const day = new THREE.Color(0xfff0d0);
    const dusk = new THREE.Color(0xff9a5a);
    const night = new THREE.Color(0x7c86c8);
    const c =
      f > 0.25
        ? day.clone().lerp(dusk, (1 - f) * 0.45)
        : dusk.clone().lerp(night, (1 - f / 0.25) * 0.6);
    this.sun.color.copy(c);
    this.sun.intensity = 1.8 + f * 0.6;
    this.hemi.intensity = 1.15 + f * 0.45;
    const a = f * Math.PI * 0.5 + Math.PI * 0.25;
    this.sun.position.set(-Math.cos(a) * 6, 9 + Math.sin(a) * 3, 6);
  }

  // ---------- loop ----------
  private loop = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const now = performance.now();
    const time = now / 1000;
    this.tweens.update(now);
    this.donkeyMixer?.update(dt);
    for (const m of this.mixers) m.update(dt);
    for (const b of this.birdObjs.values()) b.mixer?.update(dt);
    // stack spring
    const still = reducedMotion();
    const k = 180;
    const damp = 12;
    this.leanVel += (-k * this.lean - damp * this.leanVel) * dt;
    this.lean += this.leanVel * dt * 0.06;
    if (still) this.lean = 0;
    else this.lean += Math.sin(time * 1.7) * 0.0004 * this.stackObjs.length;
    this.stackRoot.position.copy(this.donkey.position);
    this.badge?.position.set(
      this.donkey.position.x,
      this.donkey.position.y + this.stackTopY() + 0.3,
      this.donkey.position.z
    );
    this.ring.position.set(
      this.donkey.position.x,
      0.04,
      this.donkey.position.z
    );
    this.ring.visible = !!this.lv;
    const beat = still ? 1 : 1 + Math.sin(time * 5) * 0.07;
    for (const m of this.markers) m.g.scale.setScalar(beat);
    const glow = 0.45 + Math.sin(time * 8) * 0.35;
    for (const [k, mat] of this.gateBeams) {
      const on = this.riskyGates.has(k);
      mat.emissive.setHex(on ? C.danger : 0x000000);
      mat.emissiveIntensity = on ? glow : 0;
    }
    this.stackRoot.rotation.y = this.donkey.rotation.y;
    this.layoutStack();
    const pulse = 0.35 + Math.sin(time * 9) * 0.3;
    this.stackObjs.forEach((o, i) => {
      const mats = o.userData.mats;
      if (!Array.isArray(mats)) return;
      const on = this.danger.has(i);
      for (const m of mats) {
        if (m instanceof THREE.MeshStandardMaterial) {
          m.emissive.setHex(on ? C.danger : 0x000000);
          m.emissiveIntensity = on ? pulse : 0;
        }
      }
      if (on && !still) o.position.x += Math.sin(time * 40) * 0.01;
    });
    for (const w of this.water) {
      const pos = w.geometry.attributes.position;
      const base = w.userData.base;
      if (!pos || !(base instanceof Float32Array)) continue;
      for (let i = 0; i < pos.count; i++) {
        const x = (base[i * 3] ?? 0) + w.position.x;
        const z = (base[i * 3 + 2] ?? 0) + w.position.z;
        pos.setY(
          i,
          Math.sin(time * 2 + x * 2.3 + z * 1.7) * 0.012 +
            Math.cos(time * 1.3 + z * 3) * 0.008
        );
      }
      pos.needsUpdate = true;
      w.geometry.computeVertexNormals();
    }
    for (const b of this.bobbers) {
      if (!still) b.o.position.y = b.base + Math.sin(time * 2 + b.phase) * 0.02;
      if (typeof b.o.userData.spin === 'number')
        b.o.rotation.y =
          b.o.userData.spin + Math.sin(time * 0.8 + b.phase) * 0.35;
    }
    this.particles = this.particles.filter((p) => {
      p.life += dt;
      p.vel.y -= p.gravity * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += p.spin.x * dt;
      p.mesh.rotation.y += p.spin.y * dt;
      const mat = p.mesh.material;
      if (p.fade && mat instanceof THREE.MeshStandardMaterial)
        mat.opacity = Math.max(0, 1 - p.life / p.max);
      if (p.life >= p.max) {
        this.scene.remove(p.mesh);
        p.mesh.geometry.dispose();
        if (mat instanceof THREE.Material) mat.dispose();
        return false;
      }
      return true;
    });
    const cam = this.camera.position;
    const saved = cam.clone();
    if (this.shake > 0) {
      cam.x += (Math.random() - 0.5) * this.shake;
      cam.y += (Math.random() - 0.5) * this.shake;
      this.shake = Math.max(0, this.shake - dt * 1.2);
    }
    this.renderer.render(this.scene, this.camera);
    cam.copy(saved);
  };

  refit() {
    this.frame();
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.canvas.removeEventListener('pointerdown', this.onDown);
    this.canvas.removeEventListener('pointerup', this.onUp);
    this.canvas.removeEventListener('pointercancel', this.onCancel);
    this.clearBoard();
    this.renderer.dispose();
  }
}
